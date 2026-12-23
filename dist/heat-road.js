// Barriers across the paths ahead at four stars, with somebody beside each.
// They are light: jump over one, or drive through it.
import {T,PI,sin,cos,clamp} from './model.js';
import {barrier} from './heat-camp.js';
import {glints} from './lighting.js';

const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export function roadblocks(world,squad,nav){
  const {journey,field}=world,blocks=[];
  let shape=null,wait=0;
  function put(x,z,heading,i){
    let b=blocks.find(b=>!b.live);
    if(!b){
      b={};
      blocks.push(b);
      if(world.renderer){
        shape??=barrier();
        b.group=new T.Group();
        b.group.add(new T.Mesh(shape.geometry,world.material),glints(shape.flashes,world.U));
        world.parent.add(b.group);
      }
    }
    Object.assign(b,{live:true,x,z,y:field.floor(x,z),heading,fall:0,spin:0,vx:0,vz:0,up:0,h:0,age:0,crew:null,row:i});
    draw(b);
    return b;
  }
  function draw(b){
    if(!b.group)return;
    b.group.visible=b.live;
    b.group.position.set(b.x,b.y+b.h,b.z);
    b.group.rotation.set(-b.fall*PI/2,b.heading,b.spin,'YXZ');
  }
  function open(x,z,s,c,y){
    for(const u of [-.12,0,.12])if(!field.valid(x+c*u,z-s*u,y)||Math.abs(field.floor(x+c*u,z-s*u)-y)>.03)return false;
    return true;
  }
  // Ahead of a runner, out of sight, where the way is only so wide.
  function plan(){
    const {target}=squad,v=target.speed;
    if(!target.land||v<.25)return false;
    const ux=target.vx/v,uz=target.vz/v;
    let best=null,least=Infinity;
    for(let i=0;i<14;i++){
      const a=Math.atan2(ux,uz)+squad.rand(-.7,.7),r=squad.rand(1.9,3.7),x=target.x+sin(a)*r,z=target.z+cos(a)*r;
      const at=field.nearest(x,z,.3);
      if(!at||squad.viewed(at.x,at.z)||!nav.connected(at,target))continue;
      if(blocks.some(b=>b.live&&gap(b,at)<1.6))continue;
      // Face the way the flow field leads from here to the visitor.
      const heading=Math.atan2(at.x-target.x,at.z-target.z),s=sin(heading),c=cos(heading),y=field.floor(at.x,at.z);
      if(!open(at.x,at.z,s,c,y))continue;
      let width=0;
      for(const e of [-1,1])for(let u=.1;u<1.3&&field.valid(at.x+c*u*e,at.z-s*u*e);u+=.06)width+=.06;
      if(width<least){least=width;best={x:at.x,z:at.z,heading,s,c,width}}
    }
    if(!best)return false;
    const count=clamp(Math.round(best.width/.36),1,3);
    let made=0;
    for(let i=0;i<count;i++){
      const u=(i-(count-1)/2)*.335,x=best.x+best.c*u,z=best.z-best.s*u;
      if(open(x,z,best.s,best.c,field.floor(best.x,best.z))){
        const b=put(x,z,best.heading+squad.rand(-.12,.12),i);
        made++;
        if(i===Math.floor(count/2))post(b);
      }
    }
    return made>0;
  }
  // Somebody has to stand next to it.
  function post(b){
    const g=squad.closest(squad.guards,b,g=>g.responding&&g.mode==='chase'&&g.role>1&&!g.chief&&!squad.viewed(g.x,g.z));
    const at=field.nearest(b.x+sin(b.heading)*.13,b.z+cos(b.heading)*.13,.2);
    if(!g||!at)return;
    nav.release(g.puppet);
    g.puppet.place(at.x,at.z,b.heading);
    g.set('block');b.crew=g;
  }
  function drop(b){
    b.live=false;
    if(b.crew?.mode==='block')b.crew.set(squad.stars?'chase':'return');
    draw(b);
  }
  function update(dt,{stars}){
    wait-=dt;
    if(stars>3&&wait<=0){wait=plan()?11:1.2}
    for(const b of blocks){
      if(!b.live)continue;
      b.age+=dt;
      const d=gap(b,journey);
      if((b.age>45||stars<3||d>7)&&(!squad.viewed(b.x,b.z)||b.age>90)){drop(b);continue}
      if(b.up||b.h||b.vx||b.vz){
        // Knocked away. It slides, spins and lies flat.
        b.up-=1.226*dt;b.h=Math.max(0,b.h+b.up*dt);
        if(!b.h)b.up=b.up<-.12?-b.up*.32:0;
        const f=Math.exp(-(b.h?.4:3.4)*dt);
        b.vx*=f;b.vz*=f;
        if(Math.hypot(b.vx,b.vz)<.02)b.vx=b.vz=0;
        const n={x:b.x,z:b.z};
        field.advance(n,b.vx*dt,b.vz*dt);b.x=n.x;b.z=n.z;b.y=field.floor(b.x,b.z);
        b.fall=Math.min(1,b.fall+dt*3.6);b.heading+=b.turn*dt;b.turn*=f;
        draw(b);
        continue;
      }
      if(b.fall||d>.6)continue;
      const s=sin(b.heading),c=cos(b.heading),dx=journey.x-b.x,dz=journey.z-b.z;
      const across=c*dx-s*dz,along=s*dx+c*dz;
      if(journey.mode==='ride'){
        const v=squad.target.speed;
        if(Math.abs(across)<.21&&Math.abs(along)<.2&&v>.2){
          b.vx=squad.target.vx*.9;b.vz=squad.target.vz*.9;b.up=.24+.2*v;b.turn=squad.rand(-5,5);
          if(journey.ride){journey.ride.vx*=.72;journey.ride.vz*=.72}
          world.shake(.5);
          world.emit('crash',{x:b.x,z:b.z,speed:v,vehicle:journey.ride?.kind,target:'barrier'});
        }
        continue;
      }
      // On foot it is a hurdle.
      if(journey.mode!=='walk'||journey.air>.042||Math.abs(across)>.155||Math.abs(along)>.052)continue;
      const side=along<0?-1:1,push=(.052-Math.abs(along))*side;
      field.advance(journey,s*push,c*push);
    }
  }
  return {update,blocks,put,clear(){for(const b of blocks)drop(b);wait=0},get live(){return blocks.filter(b=>b.live)}};
}
