// Water guns, water balloons, bubbles, wet people, shops, Splash Zone
// and the places to refill.
//
// For other systems, through world.byId.soakers:
//
//   current            {id,name,kind,level,capacity,pressure,water,filling}
//                      The toy in the player's hands. level is 0 to 1 of
//                      capacity 1. pressure is 0 to 1, or null without a pump.
//   tools              [{id,name,note,slot,owned,price,level,...}] for a menu
//   target             who the next drop would hit, or null
//   landing            {x,y,z,kind,target} of the next drop while aiming
//   equip(id)          take out a toy the player owns. 'hands' puts it away
//   give(id)           add a toy to the collection for free and take it out
//   fill(share=1,water='plain')   pour into the current tank
//   wetness(target)    0 to 1 for the journey, a puppet or a guest
//   soak(target,amount,{by,weapon,x,y,z})   get somebody wet directly
//   dry(target,amount) hand them a towel
//   arm(puppet,id,{water})   put a toy in a puppet's hands. Returns the gun:
//                      gun.target=somebody to follow with the nozzle,
//                      gun.trigger=true to shoot, gun.level, gun.pour(share)
//   disarm(puppet)     take it away again
//   nearestWater(x,z)  {place:{name,x,z},distance} for hints
//   match              Splash Zone: {running,title,objective,timer,score,total,other}
//   shop(), buy(id)    everything for sale, for the phone
//
// Events: spray and dry, refill {on,done,level,place}, soak {target,amount,
// wet,first,drenched,by}, burst, pump, float, tool {id,name}, game, crime.
// Every one of them carries x, y, z and weapon.
import {paceFactor} from './island-pace.js';
import {clamp,cos,mix,sin} from './model.js';
import {arsenal,order,upgrades,waters} from './arsenal.js';
import {elevation,predict,Streams,Targets} from './soak-streams.js';
import {Gun,Toys} from './soak-gun.js';
import {Balls} from './soak-balls.js';
import {People} from './soak-people.js';
import {SoakView} from './soak-view.js';
import {Refills} from './refill.js';
import {price,prizes} from './island-economy.js';
import {Stalls} from './soak-shop.js';
import {Zone} from './soak-zone.js';

const slots={slot1:'hands',slot2:'pistol',slot3:'pump',slot4:'triple',slot5:'cannon',slot6:'balloon',slot7:'bubbles'};
const slotOf={hands:1,pistol:2,pump:3,triple:4,cannon:5,balloon:6,bubbles:7};
const short={hands:'Hands',pistol:'Pistol',pump:'Pump',triple:'Triple',cannon:'Cannon',balloon:'Balloons',bubbles:'Bubbles'};
const metres=d=>Math.max(1,Math.round(d*8))+' m';
const wrap=a=>Math.atan2(sin(a),cos(a));
const decay=(v,to,k,dt)=>mix(v,to,1-Math.exp(-k*dt));

export const soakers=world=>{
  const {field,journey,lens}=world,targets=new Targets(world);
  const kit={world,targets,streams:new Streams(field,targets),view:null,upgrades:{tank:0,tap:0,nozzle:0},
    particles:o=>world.byId.particles?.burst?.(o)};
  const {streams}=kit,balls=kit.balls=new Balls(field,targets,{burst,touch,pop,bounce});
  const people=kit.people=new People(kit),refills=kit.refills=new Refills(kit),toys=new Toys(world);
  const armed=new Map(),owned=new Set(['hands','pistol']),found=new Set();
  kit.prizes=prizes(world,35,54);
  kit.arm=arm;kit.disarm=disarm;kit.owned=owned;kit.found=found;kit.give=give;kit.equip=equip;kit.Toys=toys;
  const gun=kit.gun=new Gun(kit,journey,'hands');
  // Used by the stalls: wait for the toy, then let the special water run.
  function treat(place,water,paid,spout=null,target=null){
    const id=target&&owned.has(target)&&target!=='hands'?target:thirst();
    if(!id)return false;
    refills.stop();
    if(gun.wanted!==id)equip(id);
    waiting={place,auto:true,water,paid,spout};
    return true;
  }
  kit.treat=treat;
  kit.thirst=thirst;
  const stalls=kit.stalls=new Stalls(kit),zone=kit.zone=new Zone(kit);
  const slow=paceFactor(world);
  let active=false,spare='pistol',hinted=-60,aspect=1.6,assisted=false,checked=0;
  const landing={x:0,y:0,z:0,nx:0,ny:1,nz:0,kind:'air',target:null,dots:0},path=new Float32Array(24*3);
  let aimed=false;

  // The player's rig calls this last, once walking has posed the body.
  const before=journey.act;
  journey.act=(m,pivot,body,phase)=>{
    before?.(m,pivot,body,phase);
    if(active&&!gun.stowed&&body.walking&&!body.portrait&&!world.byId.jobs?.active?.carrying)toys.pose(gun,m,body);
  };
  function arm(puppet,id='pistol',{water='plain'}={}){
    const held=armed.get(puppet);
    if(held){held.gun.equip(id);return held.gun}
    const g=new Gun(kit,puppet,id),was=puppet.act;
    const act=(m,pivot,body,phase)=>{was?.(m,pivot,body,phase);if(armed.get(puppet)?.gun===g)toys.pose(g,m,body)};
    puppet.act=act;
    g.tank(id).water=water;
    armed.set(puppet,{gun:g,act,was});
    return g;
  }
  function disarm(puppet){
    const held=armed.get(puppet);
    if(!held)return;
    held.gun.hush();toys.free(held.gun);
    if(puppet.act===held.act)puppet.act=held.was;
    armed.delete(puppet);
  }

  // Water arrives somewhere.
  let tick=0;
  function land(c){
    const {lane,kind}=c,{water}=lane,j=journey,close=Math.abs(c.x-j.x)<4.5&&Math.abs(c.z-j.z)<4.5;
    const big=lane.radius/.0036,speed=Math.hypot(c.vx,c.vy,c.vz);
    if(kind==='person'){
      people.soak(c.target,c.load,{by:lane.owner,weapon:lane.weapon,water,x:c.x,y:c.y,z:c.z});
      // Sprays back towards the nozzle and to both sides.
      const l=speed||1;
      c.nx=-c.vx/l;c.nz=-c.vz/l;c.ny=.25;
    }
    if(!close)return;
    tick++;
    const {view}=kit;
    if(kind==='wall')c.x+=c.nx*.004,c.z+=c.nz*.004;
    if(tick%(kind==='person'?3:2)===0)view?.crown(c.x,c.y,c.z,c.nx,c.ny,c.nz,.011*Math.min(2.2,.6+.5*big),(kind==='person'?.012:.02)*Math.min(1.7,.5+.5*big),water.tint,water.glow,kind==='person'?.2:.28);
    kit.particles({kind:'splash',x:c.x,y:c.y+.004,z:c.z,vx:c.nx*.2+c.vx*.12,vy:kind==='ground'||kind==='sea'?.17+.05*big:.09,vz:c.nz*.2+c.vz*.12,
      count:kind==='person'?2:big>1.6?3:2,spread:.13,color:water.tint,glow:water.glow});
    if(tick%4===0)kit.particles({kind:'mist',x:c.x,y:c.y+.01,z:c.z,vy:.05,count:1,size:.014+.008*big,color:water.tint,glow:water.glow*.6});
    if(water.foam&&tick%2)kit.particles({kind:'foam',x:c.x,y:c.y+.006,z:c.z,vx:c.nx*.1,vy:.1,vz:c.nz*.1,count:2,spread:.09});
    if(water.fizz&&tick%3===0)kit.particles({kind:'bubble',x:c.x,y:c.y+.01,z:c.z,vy:.08,count:1,size:.005,life:.9});
    if(kind!=='sea')view?.wet(c.x+c.nx*.02,c.z+c.nz*.02,(kind==='ground'?.026:.034)*Math.min(2,.6+.45*big),water.tint,water.glow,water.foam?.8:0,1);
  }
  const crowd=[];
  function burst(b,x,y,z,nx,ny,nz,target){
    const {water,tool:t}=b,reach=t.splash*(1+.25*(water.fizz?1:0));
    let hits=0;
    const share=(who,px,py,pz,d,k)=>{
      if(d>=reach)return;
      const near=1-d/reach;
      people.soak(who,t.soak*water.soak*k*(who===target?1:.25+.75*near)*Math.min(1,near*2.2),{by:b.owner,weapon:b.weapon,water,x:px,y:py+.12,z:pz});
      if(who!==journey)hits++;
    };
    const low=y+.1;
    for(const p of [...targets.people])if(p.visible&&p!==b.owner)share(p,p.x,p.y+p.lift,p.z,p===target?0:Math.hypot(p.x-x,(p.y+p.lift+.09-y)*.7,p.z-z),1);
    if(journey.walking)share(journey,journey.x,journey.y,journey.z,journey===target?0:Math.hypot(journey.x-x,(journey.y+.09-y)*.7,journey.z-z),journey===b.owner?.4:1);
    const around=world.guests?.around?.(x,z,reach,null,crowd)??[];
    // Those closest to the middle step out of the crowd first.
    around.sort((p,q)=>p.distance-q.distance);
    for(const g of around)if(Math.abs(g.y-y)<.32)share(g,g.x,g.y,g.z,g.id===target?.id?0:g.distance,1);
    world.guests?.cheer?.({x,z},world.U.t.value);
    world.emit('burst',{x,y,z,weapon:b.weapon,target,by:b.owner,hits,amount:t.soak});
    const {view}=kit,ground=field.floor(x,z);
    view?.crown(x,y,z,0,1,0,.085,.075,water.tint,water.glow,.42);
    view?.crown(x,y,z,.3,.9,.2,.05,.1,water.tint,water.glow,.34);
    kit.particles({kind:'splash',x,y:y+.01,z,vy:.42,count:44,spread:.52,size:.0056,color:water.tint,glow:water.glow});
    kit.particles({kind:'water',x,y:low-.08,z,vy:.62,count:26,spread:.42,color:water.tint,glow:water.glow});
    kit.particles({kind:'mist',x,y:y+.03,z,vy:.1,count:8,spread:.2,size:.034,color:water.tint,glow:water.glow*.5});
    // Shreds of rubber.
    kit.particles({kind:'confetti',x,y:y+.01,z,vy:.3,count:6,spread:.3,size:.005,color:b.color,life:2});
    if(water.foam)kit.particles({kind:'foam',x,y:y+.02,z,vy:.3,count:34,spread:.34,size:.016});
    if(ground>0){
      view?.wet(x,z,.15,water.tint,water.glow,water.foam?.9:0,2);
      for(let i=0;i<7;i++){
        const a=i*.9+b.seed*6,r=.11+.09*((i*.37)%1);
        view?.wet(x+r*cos(a),z+r*sin(a),.03+.03*((i*.61)%1),water.tint,water.glow,water.foam?.7:0,1.5);
      }
    }
    if(Math.hypot(x-journey.x,z-journey.z)<.7)world.shake?.(.24);
  }
  function touch(b,target){
    people.soak(target,b.tool.soak*.12,{by:b.owner,weapon:b.weapon,water:b.water,x:b.x,y:b.y,z:b.z});
    people.tickle(target,b.tool.giggle*(.6+b.r*40),b.owner);
  }
  function pop(b){kit.particles({kind:'splash',x:b.x,y:b.y,z:b.z,count:4,spread:.13,size:.0026,life:.35})}
  function bounce(b){world.emit('bounce',{x:b.x,y:b.y,z:b.z,weapon:b.weapon,by:b.owner})}

  function equip(id){
    if(id!=='hands'&&world.byId.brawl?.ring?.active)return false;
    if(!owned.has(id))return false;
    if(gun.wanted===id)return true;
    if(gun.wanted!=='hands')spare=gun.wanted;
    if(id!=='hands')spare=id;
    refills.stop();
    gun.equip(id);
    world.emit('tool',{id,name:arsenal[id].name,x:journey.x,y:journey.y,z:journey.z});
    return true;
  }
  function give(id){
    if(!arsenal[id])return false;
    owned.add(id);
    gun.tank(id).level=1;
    equip(id);world.save();
    return true;
  }
  const ready=()=>active&&!world.byId.heat?.custody?.active&&journey.walking&&!world.player.down&&!world.guests?.social?.current&&!journey.trial;
  function choose(id){
    if(!owned.has(id)){
      world.toast(arsenal[id].name+' is '+price(world,arsenal[id].price)+' at the Soaker Shack by the gate');
      return true;
    }
    return equip(id);
  }
  function hint(text){
    if(world.time-hinted<7)return;
    hinted=world.time;world.toast(text);
  }
  function thirsty(){
    const near=refills.nearest(journey.x,journey.z);
    if(near)hint(near.distance<.4?'Tank empty. Hold R to fill up right here':'Tank empty. '+near.place.name+' is '+metres(near.distance)+' away');
  }

  // Where the player looks, and the arc that takes the water there.
  function sight(dt){
    const t=gun.tool,pose=journey.standpoint(aspect);
    const c=cos(pose.tilt),dx=-c*sin(pose.yaw),dy=-sin(pose.tilt),dz=-c*cos(pose.yaw);
    const near=Math.hypot(pose.x-journey.x,pose.z-journey.z)+.1,far=near+t.range*1.3;
    let x=pose.x+dx*far,y=pose.y+dy*far,z=pose.z+dz*far,met=null;
    for(let d=near;d<far;d+=.022+d*.012){
      const X=pose.x+dx*d,Y=pose.y+dy*d,Z=pose.z+dz*d;
      met=targets.at(X,Y,Z,journey,.008);
      if(met||field.top(X,Z)>Y||Y<0){x=X;y=Y;z=Z;break}
    }
    if((checked-=dt)<=0){
      checked=.7;
      assisted=typeof document!=='undefined'&&(document.body.classList.contains('gamepad')||matchMedia('(pointer:coarse)').matches);
    }
    const helper=world.assist??assisted;
    if(!met&&helper){
      // Pads and thumbs get a gentle pull towards whoever is close to the line.
      const who=targets.along(pose.x,pose.y,pose.z,dx,dy,dz,near,near+t.range*1.05,.1,journey);
      if(who){
        const tall=who.look?.height??who.height;
        x=mix(x,who.x,.82);y=mix(y,who.y+(who.lift||0)+tall*.62,.82);z=mix(z,who.z,.82);
      }
    }
    const [mx,my,mz]=gun.muzzle,ax=x-mx,az=z-mz,d=Math.hypot(ax,az);
    let yaw=journey.yaw,lift=-pose.tilt;
    if(d>.1&&ax*dx+az*dz>0){
      yaw=Math.atan2(-ax,-az);
      lift=t.kind==='bubble'?Math.atan2(y-my,d):elevation(gun.speed,t.drag,d,y-my);
    }
    const k=1-Math.exp(-28*dt);
    gun.yaw=wrap(gun.yaw+wrap(yaw-gun.yaw)*k);gun.lift+=(lift-gun.lift)*k;
  }
  function foresee(){
    const t=gun.tool,v=gun.speed,c=cos(gun.lift)*v;
    predict(field,targets,journey,gun.muzzle[0],gun.muzzle[1],gun.muzzle[2],-sin(gun.yaw)*c,sin(gun.lift)*v,-cos(gun.yaw)*c,t.drag,landing,3,t.kind==='balloon'?path:null);
  }

  // Everything the player can do with one button here.
  function thirst(){
    const id=gun.wanted==='hands'?spare:gun.wanted;
    return owned.has(id)&&id!=='hands'?id:null;
  }
  function offer(body){
    if(!ready())return null;
    const special=zone.offer(body)??stalls.offer(body);
    if(special)return special;
    if(refills.job)return null;
    const place=refills.within(body);
    if(!place)return people.wetness(body)>.3?towel(body):null;
    const id=thirst(),tank=id&&gun.tank(id);
    if(!id||tank.level>.965||tank.water!=='plain'&&tank.level>.3||place.kind==='pool'&&gun.wanted==='hands')
      return people.wetness(body)>.3?towel(body):null;
    return {label:'Fill the '+arsenal[id].name,distance:refills.near.distance,priority:.4,use(){
      if(gun.wanted==='hands')equip(id);
      waiting={place,auto:true};
    }};
  }
  // A towel on the rail of a beach shower.
  function towel(body){
    for(const p of refills.places){
      if(p.kind!=='shower'||Math.hypot(p.x-body.x,p.z-body.z)>.26)continue;
      return {label:'Dry off with a towel',distance:.1,use(){
        people.dry(journey,1);journey.wet=0;
        kit.particles({kind:'mist',x:journey.x,y:journey.y+.13,z:journey.z,count:6});
        world.emit('towel',{x:journey.x,y:journey.y,z:journey.z});
      }};
    }
    return null;
  }
  // Filling starts once the toy is in the hands.
  let waiting=null;
  function command(name,down){
    if(!active)return false;
    if(name==='aim'){
      gun.aiming=down&&gun.wanted!=='hands';
      return gun.aiming;
    }
    if(name==='attack'){
      if(!down){const was=gun.trigger;gun.trigger=false;return was}
      if(gun.wanted==='hands'||!ready())return false;
      journey.dancing=false;
      if(gun.level<=0&&gun.wanted===gun.tool.id)thirsty();
      gun.trigger=true;
      return true;
    }
    if(name==='reload'){
      if(!down){if(refills.job)refills.job.held=false;return false}
      if(gun.wanted==='hands'||!ready())return false;
      const place=refills.within(journey);
      if(place&&gun.level<.995){waiting={place,auto:false};return true}
      if(gun.tool.pressure)gun.squeeze();
      else if(gun.level<.995){
        const near=refills.nearest(journey.x,journey.z);
        if(near)hint(near.place.name+' is '+metres(near.distance)+' away');
      }
      return true;
    }
    if(!down)return false;
    if(!/^(slot|next$|prev$)/.test(name)||!ready())return false;
    if(slots[name])return choose(slots[name]);
    if(name==='next'||name==='prev'){
      const all=order.filter(id=>owned.has(id)),i=all.indexOf(gun.wanted),n=all.length;
      return equip(all[(i+(name==='next'?1:n-1))%n]);
    }
    return false;
  }

  function update(dt){
    const walking=journey.walking,can=ready()&&!world.byId.games?.stalls?.handsBusy;
    gun.able=can&&!zone.resting;
    gun.stowed=!walking||world.player.down>0||!!world.guests?.social?.current||journey.dancing||
      !!world.byId.games?.stalls?.handsBusy;
    if(!can){gun.trigger=gun.aiming=false}
    const t=gun.tool,wet=t.kind!=='none'&&gun.wanted===t.id;
    const firing=gun.trigger||gun.burst>0;
    aimed=can&&wet&&(gun.aiming||firing);
    lens.aim=decay(lens.aim,aimed?gun.aiming?1:.56:0,aimed?11:8,dt);
    if(lens.aim<.002)lens.aim=0;
    // Heavy toys slow you down. The factor is shared with other systems.
    const next=wet&&walking?mix(1,t.pace,gun.drawn)*(firing&&t.ramp?.8:1):1;
    slow(next);

    targets.refresh();
    if(aimed||streams.active||balls.active||zone.running){
      const r=t.kind==='none'?1:t.range,s=sin(journey.yaw),c=cos(journey.yaw);
      targets.survey(journey.x-s*r*.48,journey.z-c*r*.48,r*.52+.35,dt);
    }
    if(aimed)sight(dt);
    else if(wet){gun.yaw=journey.yaw;gun.lift=-journey.pitch*.6}
    if(aimed&&lens.aim>.2)foresee();
    else{landing.target=null;landing.kind='air'}
    if(world.held.reload&&gun.tool.pressure&&!refills.job&&!waiting&&can)gun.squeeze();
    gun.wet=people.wetness(journey);
    gun.update(dt);
    for(const [p,{gun:g}] of armed){
      if(world.puppets.list.has(p))g.update(dt);
      else disarm(p);
    }
    streams.update(dt,land);
    balls.update(dt);
    people.update(dt);
    if(waiting&&gun.wanted===gun.tool.id&&gun.drawn>.9){
      refills.start(gun,waiting.place,{auto:waiting.auto,water:waiting.water,toys:waiting.water?null:owned,spout:waiting.spout});
      if(waiting.paid)waiting.paid();
      waiting=null;
    }
    if(refills.job&&!refills.job.auto)refills.job.held=!!world.held.reload;
    refills.update(dt);
    rinse(dt);
    stalls.update(dt);zone.update(dt);
    kit.view?.update(dt);
  }
  // Standing under a shower runs it, and washes off foam and colour.
  function rinse(dt){
    for(const p of refills.places){
      if(p.kind!=='shower')continue;
      const under=journey.walking&&Math.hypot(p.x-journey.x,p.z-journey.z)<.075;
      p.rain=decay(p.rain||0,Number(under),5,dt);
      if(under)people.soak(journey,dt*.5,{weapon:'shower'});
    }
  }

  function frame(camera,quality){
    aspect=camera.aspect||aspect;
    if(!active)return;
    kit.view??=new SoakView(world);
    const {view}=kit,time=world.time;
    toys.sweep();
    view.begin(camera);
    refills.frame(camera,quality,time);
    stalls.frame(camera,quality,time);
    zone.frame(camera,quality,time);
    world.byId.games?.stalls?.spray?.(view);
    balls.draw(view);people.frame(view);
    if(aimed&&landing.kind!=='air'&&!world.hideMarks){
      const who=landing.target,mark=who?gold:white,a=lens.aim*(gun.level>0?.8:.3);
      if(gun.tool.kind==='balloon'){
        for(let i=0;i<landing.dots;i++)view.marker(path[i*3],path[i*3+1],path[i*3+2],0,1,0,.0032,mark,a*(.35+.5*i/landing.dots),1);
        view.marker(landing.x,landing.y+.002,landing.z,landing.nx,landing.ny,landing.nz,gun.tool.splash*.8,mark,a*.8);
      }else if(who)view.marker(who.x,who.y+(who.lift||0)+.004,who.z,0,1,0,.062,gold,a);
      else view.marker(landing.x,landing.y+.002,landing.z,landing.nx,landing.ny,landing.nz,.03,white,a);
    }
    view.end(streams,quality,time);
  }

  const current={},menu=order.map(id=>({id,name:arsenal[id].name,short:short[id],note:arsenal[id].note??'',kind:arsenal[id].kind,slot:slotOf[id],
    price:arsenal[id].price,capacity:id==='hands'?0:1,level:null,owned:false}));
  return {
    id:'soakers',kit,gun,refills,people,upgrades:kit.upgrades,
    load(saved){
      if(!saved||typeof saved!=='object')return;
      const own=Array.isArray(saved.owned)?saved.owned.filter(id=>typeof id==='string'&&Object.hasOwn(arsenal,id)):[];
      for(const id of own)owned.add(id);
      for(const id of Array.isArray(saved.found)?saved.found:[])if(typeof id==='string')found.add(id);
      for(const k of Object.keys(upgrades)){
        const n=saved.upgrades?.[k];
        if(Number.isInteger(n))kit.upgrades[k]=clamp(n,0,upgrades[k].levels);
      }
      for(const id of owned){
        const [level,water]=Array.isArray(saved.tanks?.[id])?saved.tanks[id]:[];
        const k=gun.tank(id);
        if(Number.isFinite(level))k.level=clamp(level);
        if(typeof water==='string'&&Object.hasOwn(waters,water))k.water=water;
      }
      zone.load(saved.best);kit.prizes.load(saved.prizes);
      const id=typeof saved.tool==='string'&&owned.has(saved.tool)?saved.tool:'hands';
      gun.wanted=id;gun.change(id);
      if(id!=='hands')spare=id;
    },
    save(){
      const tanks={};
      for(const id of owned)if(id!=='hands'){const k=gun.tank(id);tanks[id]=[Math.round(k.level*1e3)/1e3,k.water]}
      return {tool:gun.wanted,owned:[...owned],found:[...found],tanks,upgrades:{...kit.upgrades},best:zone.best,prizes:kit.prizes.save()};
    },
    enter(){
      active=true;
      refills.enter();zone.enter();stalls.enter();
      // Never start inside something that has just been put down.
      if(journey.walking&&!field.valid(journey.x,journey.z)){
        const p=field.nearest(journey.x,journey.z,1);
        if(p){journey.x=p.x;journey.z=p.z;journey.y=field.floor(p.x,p.z)}
      }
    },
    leave(){
      zone.leave();stalls.leave();refills.leave();
      gun.hush();gun.trigger=gun.aiming=false;waiting=null;
      for(const p of [...armed.keys()])disarm(p);
      streams.clear();balls.clear();people.leave();toys.clear();kit.view?.clear();
      lens.aim=lens.kick=0;
      slow();
      active=false;
    },
    update,frame,command,offer,
    prompt(){
      if(!active||!refills.job?.auto&&!zone.running)return null;
      if(refills.job)return 'Filling up… '+Math.round(gun.level*100)+'%';
      return null;
    },
    use(){
      // A second press stops the water.
      if(active&&refills.job?.auto){refills.stop();return true}
      return false;
    },
    blips(){
      const low=gun.wanted!=='hands'&&gun.level<.2,near=low?refills.nearest(journey.x,journey.z)?.place:null;
      for(const m of refills.marks)m.size=m.place===near?1.35:m.place.shut?1.1:.8;
      return zone.mark?refills.marks.concat(zone.mark):refills.marks;
    },
    get busy(){
      return active&&(streams.active>0||balls.active>0||!!refills.job||people.actors.length>0||!!kit.view?.busy||
        gun.wanted!==gun.tool.id||gun.wanted!=='hands'&&!gun.stowed&&gun.drawn<1||lens.aim>.002||zone.running);
    },
    get current(){
      const t=arsenal[gun.wanted],k=t.kind==='none'?null:gun.tank(t.id);
      current.id=t.id;current.name=t.name;current.kind=t.kind;
      current.capacity=k?1:0;current.level=k?k.level:null;current.pressure=t.pressure?k.pressure:null;
      current.water=k?waters[k.water].name:'';current.waterId=k?k.water:'';current.filling=!!refills.job;
      return current;
    },
    get tools(){
      for(const t of menu){t.price=price(world,arsenal[t.id].price);t.owned=owned.has(t.id);t.level=t.capacity?gun.tank(t.id).level:null}
      return menu;
    },
    get target(){return aimed?landing.target:null},
    landing,
    get match(){return zone.match},
    equip,give,arm,disarm,
    fill:(share=1,water='plain')=>gun.tool.kind==='none'?gun.pour(share,water,spare):gun.pour(share,water,gun.wanted),
    wetness:t=>people.wetness(t),
    soak:(t,amount,info)=>people.soak(t,amount,info),
    dry:(t,amount=1)=>people.dry(t,amount),
    forget(p){
      people.records.delete(p);
      const i=targets.people.indexOf(p);
      if(i>=0)targets.people.splice(i,1);
      if(landing.target===p)landing.target=null;
    },
    nearestWater:(x=journey.x,z=journey.z)=>refills.nearest(x,z),
    // Called by heat-custody.js on arrest: stop spraying, empty every tank
    // and special water, and put away whatever toy was in hand.
    confiscate(){
      const taken=gun.wanted!=='hands'?gun.wanted:null;
      refills.stop();
      waiting=null;
      gun.hush();
      gun.trigger=gun.aiming=false;
      streams.clear(journey);
      for(const b of balls.list)if(b.on&&b.owner===journey)b.on=false;
      const emptied=[];
      for(const id of owned){
        if(id==='hands')continue;
        const k=gun.tank(id);
        if(k.level>0||k.water!=='plain')emptied.push(id);
        k.level=0;
        k.water='plain';
        if(arsenal[id].pressure)k.pressure=0;
      }
      gun.wanted='hands';
      gun.change('hands');
      lens.aim=lens.kick=0;
      slow();
      if(taken)world.toast('Security emptied your '+arsenal[taken].name+' at Lost & Wet');
      else if(emptied.length)world.toast('Security emptied your tanks at Lost & Wet');
      world.emit('confiscate',{x:journey.x,y:journey.y,z:journey.z,weapon:taken??'hands',emptied});
      world.emit('tool',{id:'hands',name:arsenal.hands.name,x:journey.x,y:journey.y,z:journey.z});
      world.save();
      return {weapon:taken,emptied};
    },
    treat,
    shop:()=>stalls.list(),
    buy:id=>stalls.buy(id),
    startZone:()=>zone.start(),
    stopZone:reason=>zone.stop(reason)
  };
};
const gold=[1,.8,.25],white=[.93,.98,1];
