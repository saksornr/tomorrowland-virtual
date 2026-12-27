// Festival security. Guards stroll between posts, notice trouble, tell each
// other about it by radio, then chase, flank, search and give up like
// people do. heat.js decides how many of them care.
import {PI,TAU,clamp,cos,sin,mix,random} from './model.js';
import {ports} from './routes.js';
import {Gesture,topple} from './heat-poses.js';
import {line} from './heat-lines.js';
import {uniform,recruit,chiefLook} from './heat-kit.js';

const wrap=a=>Math.atan2(sin(a),cos(a));
const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export const eyes=.2;
// Everything taller than the line of sight hides what is behind it.
export function sightline(field,x0,y0,z0,x1,y1,z1){
  const dx=x1-x0,dy=y1-y0,dz=z1-z0,d=Math.hypot(dx,dz);
  const skip=.055/Math.max(.11,d);
  for(let f=skip;f<1-skip;f+=.042/Math.max(.042,d))
    if(field.top(x0+dx*f,z0+dz*f)>y0+dy*f)return false;
  return true;
}

// Where they stand when nothing happens. A second point makes it a beat.
const posts=[
  {id:'gate',x:.42,z:11.72,yaw:PI+.25},
  {id:'market',x:-3.84,z:9.42,yaw:-.4,to:{x:-1.62,z:7.9}},
  {id:'stage',x:-2.6,z:-1.0,yaw:PI*.92,to:{x:2.62,z:-1.0}},
  {id:'bloom',x:-7.72,z:8.86,yaw:.5},
  {id:'afterglow',x:6.35,z:9.72,yaw:-.35,to:{x:4.15,z:8.9}},
  {id:'grove',x:-11.35,z:.98,yaw:.12,to:{x:-14.1,z:1.35}},
  {id:'tidal',x:14.75,z:3.42,yaw:.5,to:{x:17.35,z:2.55}},
  {id:'pier',x:-.32,z:14.35,yaw:PI}
];
const walk=.196,brisk=.31,sprint=[0,.45,.575,.6,.618,.632];

// Blink, smile and brow.
const stern=[.05,.02,-.4],spent=[.3,.5,.3],hit=[.6,.12,.5];

class Guard{
  constructor(squad,index,post,chief=false){
    this.squad=squad;this.index=index;this.post=post;this.chief=chief;
    const {world}=squad;
    this.puppet=world.puppets.spawn(chief?chiefLook:recruit(index));
    this.gesture=new Gesture();
    this.puppet.act=this.gesture.act;
    this.gear=uniform(this.puppet,world.material,chief);
    this.puppet.guard=this;
    this.mode='post';this.time=0;this.wait=2+squad.rand(0,5);this.leg=0;
    this.sees=false;this.look=squad.rand(0,.12);this.spotted=0;this.breath=0;this.cool=0;
    this.slow=0;this.spot=null;this.role=0;this.greeted=0;this.idle=0;this.snag=0;
    this.fighting=false;
  }
  get x(){return this.puppet.x}
  get y(){return this.puppet.y}
  get z(){return this.puppet.z}
  // Out of action, or doing something that must not be interrupted.
  get out(){return this.mode==='down'||this.mode==='wet'||this.mode==='ride'}
  get chasing(){return this.mode==='chase'||this.mode==='block'}
  set(mode){
    if(this.mode===mode)return;
    this.mode=mode;this.time=0;this.spot=null;
    if(mode!=='ride')this.gesture.set(null);
  }
  say(kind,seconds=2.1,force=false){this.squad.say(this,kind,seconds,force)}
}

export function squad(world,nav,{signs,hooks}){
  const {field,journey}=world;
  const rand=random(8821);
  const guards=[],byPuppet=new Map();
  // What the first pair of eyes knows, and what the radio has passed on.
  const live={x:0,y:0,z:0,vx:0,vz:0,time:-99},shared={x:0,y:0,z:0,vx:0,vz:0,time:-99};
  const target={x:journey.x,y:journey.y,z:journey.z,vx:0,vz:0,speed:0,foot:true,ashore:true,land:true};
  let clock=0,seen=false,seenFor=0,unseen=0,plan=0,chatter=0,stars=0,cover=0,shore=null,landCheck=0;
  // Written over and over, so nothing is allocated while they run.
  const point={x:0,z:0},moves={pace:0,target:null,arrive:.02,spacing:undefined};
  function steer(g,dt,pace,target=null,arrive=.02,spacing=undefined){
    moves.pace=pace;moves.target=target;moves.arrive=arrive;moves.spacing=spacing;
    return nav.steer(g.puppet,dt,moves);
  }
  const api={guards,live,shared,target,world,nav,rand:(a,b)=>rand(a,b),
    get seen(){return seen},get unseen(){return unseen},get clock(){return clock},get stars(){return stars}};

  function add(post,chief=false){
    const g=new Guard(api,chief?90:guards.length,post,chief);
    guards.push(g);byPuppet.set(g.puppet,g);
    return g;
  }
  function remove(g){
    const i=guards.indexOf(g);
    if(i<0)return;
    guards.splice(i,1);byPuppet.delete(g.puppet);
    nav.release(g.puppet);signs.clear(g.puppet);
    hooks.dismiss?.(g);
    world.puppets.remove(g.puppet);
  }
  const ending=()=>world.byId.jobs?.ending;
  // Use the simulation roster even before the first frame or on Lite.
  const rosterSize=()=>7-(ending()==='crowd'?2:ending()==='solo'?1:0);
  api.cap=()=>9;
  function muster(){
    for(const post of posts.slice(0,rosterSize())){
      const at=field.nearest(post.x,post.z,1.4);
      if(!at)continue;
      const g=add({...post,...at,to:post.to&&field.nearest(post.to.x,post.to.z,1.2)});
      g.puppet.place(at.x,at.z,post.yaw);
    }
  }
  function disband(){while(guards.length)remove(guards.at(-1));live.time=shared.time=-99;seen=false;stars=0}

  // Would the player see somebody appear here?
  function viewed(x,z){
    const d=Math.hypot(x-journey.x,z-journey.z);
    if(d<.9)return true;
    if(d>9)return false;
    const facing=(-(x-journey.x)*sin(journey.yaw)-(z-journey.z)*cos(journey.yaw))/d;
    if(facing<.36)return false;
    return sightline(field,journey.x,journey.y+.24,journey.z,x,field.floor(x,z)+.13,z);
  }
  api.viewed=viewed;
  // A place off camera, close by foot. Look farther out each time.
  function backstage(near,far){
    for(let i=0;i<14;i++){
      const p=nav.somewhere(target.x,target.z,near,far+i*.16,rand);
      if(!p||viewed(p.x,p.z))continue;
      const d=nav.distance(p.x,p.z);
      if(d<far*2.2||d===Infinity&&i>8)return p;
    }
    return null;
  }
  function relocate(g,near=1.7,far=3.2){
    const p=backstage(near,far);
    if(!p)return false;
    nav.release(g.puppet);
    g.puppet.place(p.x,p.z,Math.atan2(p.x-target.x,p.z-target.z));
    return true;
  }

  // ---- Talking
  function say(g,kind,seconds,force){
    if(!force&&chatter>0||gap(g,journey)>(g.chief?5:2.8))return;
    chatter=force?1.1:2.7+rand(0,1.4);
    const text=line(kind,()=>rand());
    signs.say(g.puppet,text,seconds,g.chief);
    world.emit('bark',{x:g.x,y:g.y,z:g.z,kind,text,by:g.puppet,loud:!!g.chief});
  }
  api.say=say;

  // ---- Senses
  function watch(dt){
    const f=1-Math.exp(-6*dt),moved=Math.hypot(journey.x-target.x,journey.z-target.z);
    if(moved>1.2&&moved/dt>6){target.vx=target.vz=0}
    else{target.vx+=((journey.x-target.x)/dt-target.vx)*f;target.vz+=((journey.z-target.z)/dt-target.vz)*f}
    target.x=journey.x;target.y=journey.y;target.z=journey.z;
    target.speed=Math.hypot(target.vx,target.vz);
    target.foot=journey.mode==='walk';
    landCheck-=dt;
    if(landCheck<=0){
      landCheck=.3;
      target.ashore=field.floor(journey.x,journey.z)>0;
      target.land=target.ashore&&nav.connected(journey,{x:0,z:8.4});
      shore=null;
      if(!target.land)for(const p of ports.slice(0,3))if(!shore||gap(p,journey)<gap(shore,journey))shore=p;
    }
  }
  const alert=()=>stars>0;
  // One guard's view of the player: distance, cone, cover and walls.
  function perceives(g){
    if(g.out&&g.mode!=='ride')return false;
    const dx=target.x-g.x,dz=target.z-g.z,d=Math.hypot(dx,dz)||.001;
    if(journey.mode==='wheel'||journey.mode==='light')return false;
    const running=target.speed>.4;
    const range=(alert()?3.1:1.9)*(running?1.12:1)*mix(1,.15,cover);
    if(d>range||Math.abs(target.y-g.y)>1.9)return false;
    const facing=(-dx*sin(g.puppet.heading)-dz*cos(g.puppet.heading))/d;
    // People notice a runner beside them, not somebody who stands still.
    const cone=g.sees?-.35:d<.42?(running?-.8:0):alert()?.12:.38;
    if(facing<cone)return false;
    return sightline(field,g.x,g.y+eyes,g.z,target.x,target.y+.15+(journey.air||0),target.z);
  }
  function senses(dt){
    let any=hooks.sees?.()||false;
    for(const g of guards){
      g.look-=dt;
      if(g.look<=0){
        g.look=.11+rand(0,.04);
        const before=g.sees;
        g.sees=perceives(g);
        if(g.sees&&!before&&alert()){
          g.spotted=clock;
          if(unseen>1.4){signs.mark(g.puppet,'!',1.1);if(g.mode!=='talk')g.say('spotted',1.6)}
        }
      }
      if(g.sees)any=true;
    }
    seen=any;
    if(seen){
      seenFor+=dt;unseen=0;
      live.x=target.x;live.y=target.y;live.z=target.z;live.vx=target.vx;live.vz=target.vz;live.time=clock;
      // The first call takes a moment. After that the channel stays open.
      if(seenFor>.75){shared.x=live.x;shared.y=live.y;shared.z=live.z;shared.vx=live.vx;shared.vz=live.vz;shared.time=clock}
    }else{
      if(!unseen&&stars&&seenFor>.4){
        const g=closest(guards,target,x=>!x.out);
        g?.say('lost',1.8);
      }
      seenFor=0;unseen+=dt;
    }
  }
  // A report puts everybody on the same page about one place.
  function tip(x,z,y=field.floor(x,z)){
    for(const p of [live,shared]){p.x=x;p.y=y;p.z=z;p.vx=p.vz=0;p.time=clock}
  }
  const knows=g=>g.sees||hooks.sees?.()?live:live.time-shared.time>.4&&gap(g,closestSeer(g)||g)<.8&&closestSeer(g)?live:shared;
  function closestSeer(g){return closest(guards,g,x=>x.sees&&x!==g)}
  function closest(list,p,ok=()=>true){
    let best=null,least=Infinity;
    for(const g of list){
      if(!ok(g))continue;
      const d=gap(g,p);
      if(d<least){least=d;best=g}
    }
    return best;
  }
  // Who would have noticed this?
  function witness(x,z,loud=1){
    const y=field.floor(x,z);
    const result=ending();
    const reach=result==='guards'?.76:result==='crowd'?.85:result==='solo'?.92:1;
    return closest(guards,{x,z},g=>{
      if(g.out)return false;
      const dx=x-g.x,dz=z-g.z,d=Math.hypot(dx,dz)||.001;
      if(d>3*loud*reach||gap(g,journey)>3.5*loud)return false;
      const facing=(-dx*sin(g.puppet.heading)-dz*cos(g.puppet.heading))/d;
      return (facing>.1||d<1.15*loud)&&sightline(field,g.x,g.y+eyes,g.z,x,y+.14,z)&&
        sightline(field,g.x,g.y+eyes,g.z,journey.x,journey.y+.15,journey.z);
    });
  }
  // A noise. Calm guards wander over to have a look.
  function hear(x,z,radius){
    for(const g of guards){
      if(g.mode!=='post'&&g.mode!=='return'&&g.mode!=='search'||gap(g,{x,z})>radius)continue;
      if(g.mode==='search'){g.spot={x,z};continue}
      const at=field.nearest(x,z,.6);
      if(!at||!nav.connected(g,at))continue;
      signs.mark(g.puppet,'?',1.5);g.say('notice',1.6);
      g.set('curious');g.spot=at;
    }
  }

  // ---- Who does what
  // At sea, a few wave from the pier while the jet skis do the work.
  const wantedCount=()=>Math.min(api.cap(),[0,1,3,5,7,8][stars],target.land?99:3);
  function assign(){
    if(!stars||hooks.custody()){return}
    const active=guards.filter(g=>g.responding&&g.mode!=='ride');
    const need=wantedCount();
    if(active.length<need){
      const free=guards.filter(g=>!g.responding&&!g.out);
      const reach=g=>{const d=nav.distance(g.x,g.z);return d===Infinity?gap(g,target)*1.4+4:d};
      free.sort((a,b)=>reach(a)-reach(b));
      while(active.length<need){
        let g=free.shift();
        const far=g&&reach(g)>(stars>2?5.5:8);
        if(!g&&guards.length<api.cap()&&stars>2){
          g=add(null);
          if(!relocate(g,1.9,3.4)){remove(g);break}
        }else if(!g)break;
        else if(far&&target.land&&!viewed(g.x,g.z)&&!relocate(g,2.1,3.8)&&stars<2){free.length=0;break}
        g.responding=true;g.breath=0;
        g.set(stars===1?'warn':'chase');
        active.push(g);
      }
    }
    // Stand down whoever is too many, farthest first.
    if(active.length>need){
      active.sort((a,b)=>gap(a,target)-gap(b,target));
      for(const g of active.splice(need))release(g);
    }
    if(stars>1)for(const g of active)if(g.mode==='warn'||g.mode==='talk')g.set('chase');
    // The closest one follows. The rest go round either side or ahead.
    const pack=active.filter(g=>g.mode==='chase'||g.mode==='search').sort((a,b)=>gap(a,target)-gap(b,target));
    pack.forEach((g,i)=>{g.role=i});
    if(stars===5&&!guards.some(g=>g.chief)){
      const spot=backstage(2,3.4);
      if(spot){
        const g=add(null,true);
        g.puppet.place(spot.x,spot.z,Math.atan2(spot.x-target.x,spot.z-target.z));
        g.responding=true;g.set('chase');g.megaphone=1.5;
      }
    }
  }
  function release(g){
    g.responding=false;
    if(!g.out)g.set('return');
    else g.after='return';
  }
  // Everybody goes back to work.
  function standDown(tired){
    for(const g of guards){
      const ran=g.breath>4;
      g.responding=false;signs.clear(g.puppet,'mark');
      if(g.out){g.after='return';continue}
      if(g.mode==='post')continue;
      g.set('return');
      if(tired&&ran&&g.role<4){g.set('puffed')}
    }
  }

  // ---- Moving about
  function goTo(g,p,pace,dt,arrive=.06){
    const left=steer(g,dt,pace,p,arrive);
    const s=nav.state(g.puppet);
    if(s?.stuck>2.6&&!viewed(g.x,g.z)||s?.stuck>7){
      const at=nav.somewhere(g.x,g.z,.12,.5,rand)||field.nearest(p.x,p.z,.5);
      if(at){nav.release(g.puppet);g.puppet.place(at.x,at.z)}
    }
    return left;
  }
  const still=(g,dt)=>g.puppet.move(0,0,0,dt);
  function catchUp(g,dt){
    const {puppet}=g,know=knows(g),age=clock-know.time;
    g.breath+=dt;
    // Tired legs slow down. A sprinting visitor can win a long race.
    const legs=1-.17*clamp((g.breath-13)/16)-(g.slow>0?.38:0);
    const pace=(g.chief?.56:sprint[Math.max(2,stars)])*legs*(1+.018*((g.index*7)%5-2));
    if(g.breath>27&&g.role>0&&gap(g,target)>1.3){g.breath=6;g.set('puffed');g.after='chase';return}
    if(age>1.5&&unseen>1.5&&gap(g,know)<.5||unseen>5){g.set('search');return}
    if(!target.land&&!(nav.connected(g,target)&&target.foot)){lineShore(g,dt,pace);return}
    const d=gap(g,know);
    const lead=clamp(d/(pace+.24),0,1.35);
    const px=know.x+know.vx*lead,pz=know.z+know.vz*lead;
    if(g.sees&&d<.62&&Math.abs(target.y-g.y)<.12){
      close(g,dt,pace,d);
      return;
    }
    if(g.role===0||g.chief||d<.8){steer(g,dt,pace);shake(g);return}
    // Flank: a point beside the predicted path, or well ahead on it.
    g.think=(g.think||0)-dt;
    if(!g.spot||g.think<=0){
      g.think=.5+rand(0,.25);
      const v=Math.hypot(know.vx,know.vz),side=g.role%2?1:-1,row=Math.ceil(g.role/2);
      let ux=v>.08?know.vx/v:sin(g.role*2.1),uz=v>.08?know.vz/v:cos(g.role*2.1);
      const ahead=v>.08?.35+row*.75:0,beside=(v>.08?.42:.5)+.16*row;
      const p=field.nearest(px+ux*ahead-uz*side*beside,pz+uz*ahead+ux*side*beside,.5);
      g.spot=p&&nav.connected(p,{x:know.x,z:know.z})?p:null;
      if(g.time<1.2&&g.role===1)g.say('flank',1.7);
    }
    if(g.spot&&gap(g,g.spot)>.22)goTo(g,g.spot,pace,dt,.1);
    else steer(g,dt,pace);
    shake(g);
  }
  // Free somebody who has run into a corner of the scenery.
  function shake(g){
    const s=nav.state(g.puppet);
    if(s&&s.stuck>2.6&&(!viewed(g.x,g.z)||s.stuck>7)){
      const at=nav.somewhere(g.x,g.z,.12,.6,rand);
      if(at){nav.release(g.puppet);g.puppet.place(at.x,at.z)}
    }
  }
  // The last few metres: run at where the player will be, then lunge.
  function close(g,dt,pace,d){
    const {puppet}=g;
    g.cool-=dt;
    if(!target.foot){
      // Out of the way of anything on wheels. Walk up once it has stopped.
      const v=target.speed,ahead=((g.x-target.x)*target.vx+(g.z-target.z)*target.vz)/Math.max(.001,v*d);
      if(v>.3&&ahead>.55&&d<.3+v*.45){
        const side=(g.x-target.x)*target.vz-(g.z-target.z)*target.vx<0?-1:1;
        puppet.move(target.vz*side,-target.vx*side,.62,dt);
        g.gesture.set('halt');
        return;
      }
      g.gesture.set(d<.3?'reach':null);
      if(d<.17){still(g,dt);puppet.face(target,dt,12)}
      else steer(g,dt,pace,target,.15,.07);
      return;
    }
    const lunge=g.lunge>0;
    if(lunge){g.lunge-=dt;if(g.lunge<=0){g.cool=.9+rand(0,.5);g.gesture.set(null)}}
    else if(d<.21&&g.cool<=0&&!g.fighting){g.lunge=.42;g.gesture.set('reach')}
    const lead=clamp(d/.7,0,.42);
    const at=point;
    at.x=target.x+target.vx*lead;at.z=target.z+target.vz*lead;
    if(g.role>0&&target.speed<.12&&d>.16){
      // Close in from different sides instead of queueing.
      const a=Math.atan2(g.x-target.x,g.z-target.z)+(g.role%2?.5:-.5);
      at.x+=sin(a)*.09;at.z+=cos(a)*.09;
    }
    const stop=.062;
    if(d<stop){still(g,dt);puppet.face(target,dt,12)}
    else steer(g,dt,pace*(lunge?1.2:1)*(target.speed<.1?.8:1),nav.straightWalk(g.x,g.z,at.x,at.z)?at:target,.03,.07);
    g.breath-=dt*.5;
  }
  function lineShore(g,dt,pace){
    const p=shore||ports[0];
    if(!g.spot||g.shore!==p){
      g.shore=p;
      const a=p.angle+PI/2,off=(g.role-1.5)*.13;
      g.spot=field.nearest(p.x+sin(a)*off,p.z+cos(a)*off,.5)||{x:p.x,z:p.z};
    }
    if(goTo(g,g.spot,pace*.9,dt,.07)<.1){
      g.puppet.face(target,dt,4);
      g.gesture.set(g.role%2?'point':g.chief?'megaphone':'radio');
      if(gap(g,target)<5)g.say('boat',2);
    }else g.gesture.set(null);
  }
  function seek(g,dt){
    const area=hooks.area();
    if(seen&&(g.sees||clock-shared.time<.3)){g.set('chase');return}
    if(!target.land){lineShore(g,dt,.42);return}
    if(g.wait>0){
      still(g,dt);g.wait-=dt;
      if(g.wait<=0)g.gesture.set(null);
      return;
    }
    if(!g.spot){
      // Fan out from the last known position. Each guard keeps to a sector
      // and looks farther out every time.
      const n=Math.max(1,guards.filter(x=>x.mode==='search').length);
      g.round=(g.round||0)+1;
      const base=Math.atan2(shared.vx,shared.vz);
      const drift=clamp(clock-shared.time,0,9)*.1;
      for(let i=0;i<8&&!g.spot;i++){
        const a=base+(g.role+.5)/n*TAU+rand(-.55,.55),r=Math.min(area.r*1.05,.35+.32*g.round+drift+rand(0,.4));
        const p=field.nearest(shared.x+sin(a)*r,shared.z+cos(a)*r,.4);
        if(p&&nav.connected(p,g))g.spot=p;
      }
      if(!g.spot){g.wait=1;return}
    }
    if(goTo(g,g.spot,g.time<4?.42:brisk*.86,dt,.1)<.13||(g.legs=(g.legs||0)+dt)>9){
      g.legs=0;g.spot=null;g.wait=1.3+rand(0,1.4);
      g.gesture.set('look');
      if(rand()<.4)g.say('search',2);
    }
  }
  function atPost(g,dt){
    const {puppet,post}=g;
    if(!post){
      // Reinforcements leave as soon as nobody is looking.
      if(!viewed(g.x,g.z)||g.time>(g.landed?9:25)){g.gone=true;return}
      const p=g.spot||=nav.somewhere(g.x,g.z,1.5,3.5,rand);
      if(!p)still(g,dt);
      else if(goTo(g,p,walk,dt)<.1)g.spot=null;
      return;
    }
    const goal=g.leg&&post.to?post.to:post;
    const left=gap(g,goal);
    if(left>.09){
      if(left>2&&!viewed(g.x,g.z)&&!viewed(goal.x,goal.z)&&gap(g,journey)>2){
        nav.release(puppet);puppet.place(goal.x,goal.z,post.yaw);
      }
      g.gesture.set(null);
      goTo(g,goal,walk,dt,.07);
      return;
    }
    if(g.mode==='return'){g.set('post');g.wait=3}
    still(g,dt);
    const d=gap(g,journey);
    g.greeted-=dt;
    if(target.foot&&d<(ending()==='guards'?.85:.4)&&!stars){
      puppet.face(journey,dt,3.4);
      if(g.greeted<=0&&target.speed<.3){g.greeted=26;g.salute=1.5;g.say('greet',2.2)}
    }else{
      const turn=wrap(post.yaw+(g.leg?PI*.9:0)+.5*sin(clock*.17+g.index*2.1)-puppet.heading);
      puppet.heading=puppet.yaw=wrap(puppet.heading+clamp(turn,-1.4*dt,1.4*dt));
    }
    g.salute=(g.salute||0)-dt;
    g.gesture.set(g.salute>0?'salute':g.index%3===1?'folded':'ease');
    g.wait-=dt;
    if(post.to&&g.wait<=0){g.leg=1-g.leg;g.wait=8+rand(0,9)}
  }

  function step(g,dt){
    const {puppet,gesture}=g;
    g.time+=dt;g.slow=Math.max(0,g.slow-dt);g.snag=Math.max(0,g.snag-dt);
    // The brawl system throws people over and walks whoever is in a fight.
    if(puppet.down>0&&g.mode!=='down')knock(g,true);
    g.fighting=!!puppet.fighter?.hostile&&g.mode!=='down';
    if(g.fighting){
      g.gesture.set(null);g.lunge=0;gesture.update(dt,2);
      if(g.mode==='post'||g.mode==='return')g.set(stars?'chase':'return');
      return;
    }
    switch(g.mode){
      case 'post':case 'return':g.breath=0;atPost(g,dt);break;
      case 'curious':{
        const d=g.spot?gap(g,g.spot):0;
        if(g.time<.7||!g.spot){still(g,dt);if(g.spot)puppet.face(g.spot,dt,5)}
        else if(d>.3&&g.time<9)goTo(g,g.spot,walk*1.15,dt,.28);
        else{
          still(g,dt);gesture.set('look');
          g.idle+=dt;
          if(g.idle>2.6){g.idle=0;g.say('clear',1.9);g.set('return')}
        }
        break;
      }
      case 'report':
        // Reaching for the radio, eyes on the player.
        still(g,dt);puppet.face(g.sees?target:g.spot||target,dt,7);gesture.set('radio');
        if(g.time>g.wait)g.set(stars>1?'chase':stars?'warn':'return');
        break;
      case 'warn':{
        const know=knows(g),d=gap(g,know);
        if(!target.land&&!nav.connected(g,target)){lineShore(g,dt,brisk);break}
        if(unseen>3&&d<.4){g.set('search');break}
        if(g.time<.3)g.say('approach',2,true);
        if(d<.31&&g.sees&&target.foot){g.set('talk');break}
        steer(g,dt,d>1.3?.46:d>.6?brisk*1.12:brisk*.86,d<1.6?know:null,.26);
        gesture.set(d<.75&&g.sees?'halt':null);
        shake(g);
        break;
      }
      case 'talk':
        still(g,dt);puppet.face(target,dt,6);
        if(!g.sees&&unseen>1.2||gap(g,target)>.62){g.set('warn');break}
        gesture.set(hooks.sorry()?'folded':g.time<.9?'halt':'scold');
        break;
      case 'chase':catchUp(g,dt);break;
      case 'search':seek(g,dt);break;
      case 'puffed':
        still(g,dt);
        gesture.set(g.time<2.8?'puffed':'shrug');
        if(g.time<.1)g.say('clear',2);
        if(g.time>(g.after?2.8:4)){const next=g.after||'return';g.after=null;g.breath=0;g.set(next)}
        break;
      case 'block':{
        still(g,dt);puppet.face(target,dt,6);
        const d=gap(g,target);
        gesture.set(d<1.6?'halt':g.index%2?'radio':'folded');
        if(d<1.1)g.say('roadblock',2);
        if(target.foot&&d<.5&&g.sees)g.set('chase');
        break;
      }
      case 'wet':
        still(g,dt);gesture.set('drenched');
        if(g.time>1.25){g.set(g.after||(stars?'chase':'return'));g.after=null}
        break;
      case 'down':{
        if(!g.tumbles)puppet.move(0,0,0,dt);
        const lying=g.tumbles?hooks.lying(g)&&g.time<8:topple(puppet,g.time,3.6);
        if(!g.tumbles)gesture.set(g.time<1.9?'sprawl':'dazed');
        if(!lying){
          if(!field.valid(g.x,g.z)){const at=field.nearest(g.x,g.z,1);if(at)puppet.place(at.x,at.z)}
          g.slow=2;g.tumbles=false;
          g.set(g.after||(stars?'chase':'return'));g.after=null;
        }
        break;
      }
      case 'salute':
        still(g,dt);puppet.face(journey,dt,5);gesture.set('salute');
        if(g.time>1.7)g.set('return');
        break;
      // Holding and escorting: heat-custody.js places them.
    }
    if(g.chief&&g.responding&&!g.out&&g.mode!=='hold'){
      g.megaphone=(g.megaphone??3)-dt;
      if(g.megaphone<=0&&gap(g,target)<4.5){g.megaphone=5.2+rand(0,2.4);g.shout=1.9;g.say('chief',2.6,true);hooks.shout?.(g)}
      if(g.shout>0){g.shout-=dt;if(g.mode!=='down')gesture.set('megaphone');if(g.shout<=0)gesture.set(null)}
    }
    const dark=hooks.dark();
    const needs=dark&&(g.mode==='search'||g.mode==='curious'||g.mode==='chase'&&!g.sees);
    g.gear.torch.visible=needs&&!g.shout;
    if(needs&&!g.shout&&g.mode==='search'&&(gesture.now===null||gesture.now==='look'))gesture.set('torch');
    puppet.grip=needs||g.chief?.92:gesture.now==='halt'?.04:gesture.now==='reach'?.2:.36;
    puppet.expression=g.mode==='chase'||g.mode==='talk'?stern:g.mode==='puffed'?spent:g.mode==='down'||g.mode==='wet'?hit:null;
    gesture.update(dt,g.mode==='chase'?1.6:1);
  }

  // ---- Accidents. Another system may already animate the fall.
  function knock(g,tumbles=false){
    if(g.mode==='down')return false;
    nav.release(g.puppet);
    g.after=g.responding?null:'return';
    g.set('down');g.tumbles=tumbles;g.lunge=0;g.sees=false;
    signs.mark(g.puppet,'*',2.2);g.say('knocked',2,true);
    return true;
  }
  function soak(g){
    if(g.out)return false;
    g.after=g.responding?null:g.mode==='post'?'return':g.mode;
    g.set('wet');g.slow=2.6;g.lunge=0;
    g.say('wet',1.6);
    return true;
  }
  function react(g,x,z,wait=.8){
    if(g.out)return;
    signs.mark(g.puppet,'!',1.2);
    g.spot=null;
    if(g.mode==='post'||g.mode==='return'||g.mode==='curious'||g.mode==='search'){
      g.set('report');g.wait=wait;g.spot={x,z};
    }
  }

  function update(dt,order){
    clock+=dt;chatter-=dt;
    stars=order.stars;cover=order.cover;
    watch(dt);senses(dt);
    if(stars||order.busy){
      const know=clock-live.time<.5?live:shared;
      if(target.land||!target.foot)nav.chase(know.x+know.vx*.2,know.z+know.vz*.2,null,searchReach());
    }
    plan-=dt;
    if(plan<=0){plan=.4;assign()}
    nav.update(dt);
    for(let i=guards.length-1;i>=0;i--){
      const g=guards[i];
      // Somebody far away in a quiet moment needs no more than a few steps
      // per second.
      if(!stars&&gap(g,journey)>8){
        g.saved=(g.saved||0)+dt;
        if(g.saved<.22)continue;
        step(g,Math.min(.34,g.saved));g.saved=0;
      }else step(g,dt);
      if(g.gone)remove(g);
    }
  }
  function searchReach(){
    let far=3;
    for(const g of guards)if(g.responding)far=Math.max(far,gap(g,target)*1.6+1.5);
    return far;
  }
  return Object.assign(api,{muster,disband,add,remove,update,witness,hear,tip,knock,soak,react,standDown,release,assign,
    relocate,backstage,closest,of:p=>byPuppet.get(p)||p?.guard||null,wrap,gap});
}
