// Guests who saw something call it in. It takes them a few seconds, which
// is long enough to splash them, or to make them think of something else.
import {clamp} from './model.js';
import {sightline} from './guards.js';
import {Gesture} from './heat-poses.js';
import {line} from './heat-lines.js';

const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export function witnesses(world,squad,{signs,report}){
  const {field,journey}=world;
  const calls=[],radios=[],near=[];
  let charm=0;

  // The closest person who had a clear view. Nobody reports on themselves.
  function notice({x,z,amount,kind,victim,severity}){
    if(!world.guests)return false;
    const y=field.floor(x,z);
    const open=calls.find(c=>c.left>0&&gap(c,{x,z})<1.7);
    if(open){open.amount+=amount*.7;return true}
    if(calls.filter(c=>c.left>0).length>2)return false;
    world.guests.around(x,z,1.45,null,near);
    near.sort((a,b)=>a.distance-b.distance);
    let count=0,pick=null;
    for(const g of near){
      if(g.distance<.05||g.staff||g===victim||g.id===victim?.id||Math.abs(g.y-y)>.7)continue;
      if(count>10)break;
      if(!sightline(field,g.x,g.y+.19,g.z,x,y+.13,z))continue;
      count++;pick??=g;
      // Prefer somebody with a little distance and the nerve to call.
      if(pick.distance<.2&&g.distance>.2&&g.distance<.8)pick=g;
    }
    if(!pick)return false;
    const look=world.guests.borrow?.(pick.id);
    const call={id:pick.id,x:pick.x,y:pick.y,z:pick.z,spot:{x,z},amount:amount*(1+.03*count),kind,
      total:3.7-.35*severity,left:3.7-.35*severity,delay:.45,over:0,borrowed:!!look,puppet:null,heading:look?.heading??0,look:{height:pick.height||.222}};
    if(look){
      const p=world.puppets.spawn(look).place(look.x,look.z,look.heading);
      call.gesture=new Gesture();p.act=call.gesture.act;p.witness=call;
      call.puppet=p;
    }
    calls.push(call);
    return true;
  }
  const who=c=>c.puppet??c;
  function hush(c,kind,mark=''){
    c.left=0;c.over=.01;c.quiet=true;
    signs.clear(who(c),'mark');
    if(mark)signs.mark(who(c),mark,1.6);
    signs.say(who(c),line(kind),2.2);
    c.gesture?.set(kind==='soaked'?'drenched':'shrug');
    world.emit('hushed',{x:c.x,z:c.z,kind});
  }
  function away(c){
    if(c.puppet){signs.clear(c.puppet);world.puppets.remove(c.puppet)}
    if(c.borrowed)world.guests?.giveBack(c.id);
  }
  function update(dt){
    charm=Math.max(0,charm-dt/40);
    for(let i=radios.length-1;i>=0;i--){
      const r=radios[i];
      if(r.guard.out||!squad.guards.includes(r.guard)){radios.splice(i,1);continue}
      if((r.left-=dt)>0)continue;
      radios.splice(i,1);report(r);
    }
    for(let i=calls.length-1;i>=0;i--){
      const c=calls[i],p=c.puppet;
      if(c.delay>0){
        c.delay-=dt;p?.move(0,0,0,dt);p?.face(c.spot,dt,6);
        if(c.delay<=0){signs.mark(who(c),'phone',9).ring=0;signs.say(who(c),line('witness'),2);c.gesture?.set('phone')}
      }else if(c.left>0){
        c.left-=dt;
        const m=signs.icons.find(e=>e.who===who(c)&&e.left>0);
        if(m)m.ring=clamp(1-c.left/c.total);
        if(p){p.move(0,0,0,dt);p.face(journey,dt,2.6)}
        if(c.left<=0){
          c.over=.01;signs.clear(who(c),'mark');c.gesture?.set(null);
          report({x:c.spot.x,z:c.spot.z,amount:c.amount,kind:c.kind});
        }
      }else{
        c.over+=dt;
        if(p&&!p.orientation){
          p.move(0,0,0,dt);
          if(c.over>2){c.gesture?.set(null);const turn=Math.atan2(Math.sin(c.heading-p.heading),Math.cos(c.heading-p.heading));p.heading=p.yaw=p.heading+clamp(turn,-3*dt,3*dt)}
        }
        // Swap the double back while nobody looks, or once they stand
        // exactly as before.
        if(c.over>3.4&&(!p||!squad.viewed(c.x,c.z)||c.over>7&&!p.orientation&&gap(p,c)<.01||c.over>20)){away(c);calls.splice(i,1);continue}
      }
      c.gesture?.update(dt);
    }
  }
  // An event happened to one of the callers.
  function disturb(type,e){
    const c=calls.find(c=>(c.left>0||c.delay>0)&&(e.target&&(e.target===c.puppet||e.target===c.id||e.target.id===c.id&&c.id!=null)||
      !e.target&&e.x!=null&&gap(e,c)<.13));
    if(!c)return calls.some(c=>c.puppet&&e.target===c.puppet);
    hush(c,type==='soak'?'soaked':'hushed',type==='soak'?'':'*');
    return true;
  }
  return {notice,update,disturb,calls,
    radio(guard,r){radios.push({...r,guard,left:.8})},
    get active(){return radios.length>0||calls.some(c=>c.left>0)},
    offer(body){
      if(body.mode!=='walk')return null;
      let best=null;
      for(const c of calls)if(c.left>0&&c.delay<=0&&gap(c,body)<.36&&Math.abs(c.y-body.y)<.1&&(!best||gap(c,body)<gap(best,body)))best=c;
      if(!best)return null;
      return {label:'Distract the witness',distance:gap(best,body),priority:2,use(){
        // Charm wears off when it is used again and again.
        if(charm>1.5){signs.say(who(best),'Nice try!',1.6);best.left*=.6;return}
        charm++;hush(best,'hushed');
      }};
    },
    cancel(){radios.length=0;for(const c of calls)if(c.left>0){c.left=0;c.over=.01;signs.clear(who(c),'mark');c.gesture?.set(null)}},
    clear(){radios.length=0;for(const c of calls)away(c);calls.length=0;charm=0}};
}
