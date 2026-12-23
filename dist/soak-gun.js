// A water toy in somebody's hands: tank, pressure, trigger and recoil. The
// player and everyone else who is armed share this class. A Toy is the
// visible model, borrowed from a pool while its owner is on screen.
import {T,clamp,cos,mix,sin} from './model.js';
import {arsenal,model,upgrades,waters} from './arsenal.js';
import {elevation} from './soak-streams.js';
import {bodyMatrix,hold,place,toWorld} from './soak-hold.js';
import {hoseGeometry,toolMaterial} from './soak-material.js';
import {stature} from './gait.js';

const decay=(v,to,k,dt)=>mix(v,to,1-Math.exp(-k*dt));
const wrap=a=>Math.atan2(sin(a),cos(a));
const flight=1.85,strokeTime=.27;
const point=new T.Vector3();
const stock={tank:0,tap:0,nozzle:0};

export class Gun{
  // kit    {world,streams,targets,balls,upgrades?}
  // owner  the journey or a puppet
  constructor(kit,owner,id='hands'){
    this.kit=kit;this.owner=owner;
    this.player=owner===kit.world.journey;
    this.scale=this.player?stature:owner.look.height;
    this.upgrades=this.player?kit.upgrades:stock;
    // What is left in the tank of every toy this person carries.
    this.tanks=Object.create(null);
    this.local=new T.Matrix4();
    this.yaw=owner.heading||0;this.lift=0;
    this.trigger=false;this.aiming=false;this.filling=false;
    // able: may shoot. stowed: put away for a moment, but not swapped.
    this.able=true;this.stowed=false;
    // Someone to follow with the nozzle. For puppets only.
    this.target=null;this.miss=0;
    this.drawn=this.aim=this.sprint=this.fill=this.pump=this.recoil=0;
    this.clock=owner.look?.seed||0;this.posed=false;this.slosh=0;
    this.muzzle=new Float32Array(3);this.last=new Float32Array(3);this.settled=false;
    this.wanted=id;
    this.change(id);
  }
  get id(){return this.wanted}
  tank(id){return this.tanks[id]??={level:1,pressure:.4,water:'plain'}}
  get level(){return this.tank(this.tool.id).level}
  get pressure(){return this.tool.pressure?this.tank(this.tool.id).pressure:null}
  get water(){return waters[this.tank(this.tool.id).water]}
  get capacity(){return 1+upgrades.tank.step*this.upgrades.tank}
  get speed(){
    const t=this.tool,p=t.pressure;
    return t.speed*(1+upgrades.nozzle.step*this.upgrades.nozzle)*this.water.power*
      (p?mix(p.least,1,this.pressure):1)*(t.ramp?mix(.5,1,this.spool):1);
  }
  equip(id){
    if(!arsenal[id]||this.wanted===id)return false;
    this.wanted=id;this.trigger=false;
    return true;
  }
  change(id){
    this.hush();
    const t=this.tool=arsenal[id];
    this.shape=t.kind==='none'?null:model(id);
    this.keys=t.jets?.map((_,i)=>id+i);
    this.spool=this.burst=this.wait=this.owed=this.stroke=this.sputter=this.quiet=0;
    this.settled=false;this.pressed=false;
  }
  // Pour in a share of a full tank. A different water replaces the old one.
  pour(share,water=null,id=this.tool.id){
    const k=this.tank(id);
    if(water&&k.water!==water)k.water=water;
    k.level=clamp(k.level+share);
    return k.level;
  }
  // One stroke of the pump.
  squeeze(){
    const p=this.tool.pressure;
    if(!p||this.stroke>0||this.wanted!==this.tool.id||this.drawn<.8)return false;
    const k=this.tank(this.tool.id);
    if(k.pressure>.999)return false;
    this.stroke=1;
    k.pressure=Math.min(1,k.pressure+1/p.pumps);
    this.kit.world.emit('pump',{...this.where(),weapon:this.tool.id,pressure:k.pressure,by:this.owner});
    return true;
  }
  where(){return {x:this.muzzle[0],y:this.muzzle[1],z:this.muzzle[2]}}
  hush(){
    if(this.flowing){this.flowing=false;this.announce(false)}
    if(this.keys)for(const key of this.keys)for(const l of this.kit.streams.lanes)if(l.owner===this.owner&&l.key===key)l.on=false;
  }
  announce(on){
    this.told=.24;
    this.kit.world.emit('spray',{...this.where(),weapon:this.tool.id,on,by:this.owner,power:this.tool.pressure?this.pressure:1});
  }
  // Keep the nozzle on somebody, ahead of where they are going.
  follow(target,dt){
    const [x,y,z]=this.muzzle,tall=target.look?.height??target.height??stature,feet=target.y+(target.lift||0)+(target.air||0);
    let dx=target.x-x,dz=target.z-z,d=Math.hypot(dx,dz);
    const time=d/Math.max(.3,this.speed*.86);
    dx+=(target.vx||0)*time*.8;dz+=(target.vz||0)*time*.8;d=Math.hypot(dx,dz);
    const sway=this.miss*(sin(this.clock*1.7)+.6*sin(this.clock*4.1+1));
    const yaw=Math.atan2(-dx,-dz)+sway*.6,lift=elevation(this.speed,this.tool.drag,d,feet+tall*.66-y)+sway*.3;
    this.yaw=wrap(this.yaw+wrap(yaw-this.yaw)*(1-Math.exp(-9*dt)));
    this.lift=decay(this.lift,lift,9,dt);
    return d;
  }
  update(dt){
    const {owner,kit}=this,{world}=kit;
    this.clock+=dt;
    if(this.wanted!==this.tool.id){
      this.drawn=this.tool.kind==='none'?0:this.drawn-dt*6.4;
      if(this.drawn<=0){this.drawn=0;this.change(this.wanted)}
    }else if(this.stowed)this.drawn=Math.max(0,this.drawn-dt*5);
    else if(this.drawn<1)this.drawn=Math.min(1,this.drawn+dt*4.2);
    const t=this.tool;
    if(t.kind==='none'){this.aim=this.fill=this.sprint=0;return}
    const tank=this.tank(t.id);
    if(this.target)this.follow(this.target,dt);
    const want=this.able&&this.trigger&&this.drawn>.8&&this.wanted===t.id;
    const raised=want||this.burst>0||this.aiming&&this.able;
    this.aim=decay(this.aim,Number(raised),want?26:11,dt);
    if(this.aim<.002)this.aim=0;
    this.sprint=decay(this.sprint,Number(!raised&&(owner.speed||0)>.42),8,dt);
    this.fill=decay(this.fill,Number(this.filling&&!raised),8,dt);
    this.recoil*=Math.exp(-dt*11);
    if(this.stroke>0)this.stroke=Math.max(0,this.stroke-dt/strokeTime);
    this.pump=this.stroke;
    this.slosh=decay(this.slosh,clamp((owner.speed||0)*1.3+this.recoil*.5+.12*this.fill,.04,1),3,dt);
    this.last.set(this.muzzle);
    const first=!!owner.first&&owner.walking;
    place(this,owner,first);
    this.at(this.shape.muzzle,first);
    if(!this.settled){this.last.set(this.muzzle);this.settled=true}
    if(this.told>0)this.told-=dt;
    if(this.quiet>0)this.quiet-=dt;
    if(this.wait>0)this.wait-=dt;
    // Puppets look after their own pump.
    if(!this.player&&t.pressure&&!want&&this.pressure<.85)this.squeeze();
    let on=false;
    if(want&&tank.level<=0)this.gasp(dt);
    else if(t.kind==='stream')on=this.spray(dt,want,tank);
    else if(want&&this.wait<=0&&this.aim>.5)this.launch(tank,first);
    if(t.kind==='bubble')on=want&&tank.level>0;
    if(on!==!!this.flowing){this.flowing=on;this.announce(on)}
    else if(on&&this.told<=0)this.announce(true);
    if(!on&&t.ramp)this.spool=decay(this.spool,0,6,dt);
    this.pressed=want;
  }
  // World position of a point on the toy.
  at(p,first,out=this.muzzle){
    toWorld(this.owner,this.scale,first,point.set(p[0],p[1],p[2]).applyMatrix4(this.local),point);
    out[0]=point.x;out[1]=point.y;out[2]=point.z;
  }
  spray(dt,want,tank){
    const t=this.tool,{streams}=this.kit,{owner}=this;
    if(t.pulse){
      if(want&&this.wait<=0){this.burst=t.burst;this.wait=t.pulse;this.recoil=Math.min(1,this.recoil+.5);this.jolt(1)}
      else this.burst=Math.max(0,this.burst-dt);
    }else this.burst=want?1:0;
    const on=this.burst>0&&this.aim>.35;
    if(!on){
      for(const key of this.keys)for(const l of streams.lanes)if(l.owner===owner&&l.key===key)l.on=false;
      this.owed=1;
      return false;
    }
    const used=Math.min(tank.level,t.flow*dt/this.capacity);
    tank.level=Math.max(0,tank.level-used);
    if(tank.level<1e-5)tank.level=0;
    if(t.pressure)tank.pressure=Math.max(0,tank.pressure-t.pressure.drain*dt);
    if(t.ramp)this.spool=Math.min(1,this.spool+dt/t.ramp);
    this.recoil=decay(this.recoil,.2+.06*sin(this.clock*47),16,dt);
    if(!t.pulse)this.jolt(dt);
    const {water,speed}=this,load=t.soak*water.soak/t.rate,first=!!owner.first&&owner.walking;
    this.owed+=dt*t.rate;
    const n=Math.min(6,Math.floor(this.owed));
    this.owed-=n;
    for(let j=0;j<t.jets.length;j++){
      const angle=t.jets[j],lane=streams.lane(owner,this.keys[j]);
      if(!lane)continue;
      const joined=lane.on;
      lane.on=true;lane.drag=t.drag;lane.radius=t.radius;lane.weapon=t.id;lane.gun=this;
      lane.water=water;lane.tint=water.tint;lane.glow=water.glow;lane.foam=water.foam?1:0;
      let mx=this.muzzle[0],my=this.muzzle[1],mz=this.muzzle[2];
      let lx=this.last[0],ly=this.last[1],lz=this.last[2];
      if(this.shape.muzzles){
        // The outer heads sit beside the middle one. Offset both ends.
        this.at(this.shape.muzzles[j],first,side);
        lx+=side[0]-mx;ly+=side[1]-my;lz+=side[2]-mz;
        mx=side[0];my=side[1];mz=side[2];
      }
      lane.mx=mx;lane.my=my;lane.mz=mz;
      // A slow waver keeps the jet alive without breaking its line.
      const w=this.clock,yaw=this.yaw-angle+t.wobble*(sin(w*8.3+j*2)+.6*sin(w*21+j));
      const lift=this.lift+t.wobble*(sin(w*11.7+j)+.5*sin(w*27+2));
      const v=speed*(1+.012*sin(w*33+j)),c=cos(lift)*v,vx=-sin(yaw)*c,vy=sin(lift)*v,vz=-cos(yaw)*c;
      for(let i=n-1;i>=0;i--){
        const early=(this.owed+i)/t.rate,u=clamp(1-early/dt);
        streams.emit(lane,mix(lx,mx,u),mix(ly,my,u),mix(lz,mz,u),vx,vy,vz,flight,load,joined||i<n-1,early);
      }
    }
    return true;
  }
  launch(tank,first){
    const t=this.tool,{balls}=this.kit,balloon=t.kind==='balloon';
    this.wait=t.every;
    tank.level=Math.max(0,tank.level-(balloon?t.flow:t.flow*t.every)/this.capacity);
    if(tank.level<1e-4)tank.level=0;
    const loose=balloon?.012:.13,w=this.clock*57;
    const yaw=this.yaw+loose*sin(w),lift=this.lift+loose*(balloon?.6:1)*sin(w*1.37+1);
    const v=this.speed*(balloon?1:.75+.3*sin(w*2.3)),c=cos(lift)*v;
    balls.launch(this,this.muzzle[0],this.muzzle[1],this.muzzle[2],-sin(yaw)*c,sin(lift)*v,-cos(yaw)*c);
    this.recoil=balloon?1:Math.min(.3,this.recoil+.06);
    this.jolt(balloon?1:t.every);
    if(balloon){
      this.kit.world.emit('spray',{...this.where(),weapon:t.id,on:true,shot:true,by:this.owner,power:1});
      this.kit.particles?.({kind:'mist',x:this.muzzle[0],y:this.muzzle[1],z:this.muzzle[2],vx:-sin(yaw)*.2,vz:-cos(yaw)*.2,count:4,size:.018});
    }
  }
  // Recoil for the player: a nudge to the view and a shove to the feet.
  jolt(share){
    if(!this.player)return;
    const t=this.tool,{lens,journey}=this.kit.world,shot=t.kind==='balloon'||t.pulse;
    if(shot)lens.kick=Math.max(lens.kick,t.kick);
    else lens.kick=Math.max(lens.kick,t.kick*(.8+.2*sin(this.clock*31)));
    if(!t.push)return;
    // journey.push fades at 5.2 per second, so this holds it at t.push.
    const p=shot?t.push:t.push*5.2*share*(t.ramp?this.spool:1);
    journey.push.x+=sin(this.yaw)*p;journey.push.z+=cos(this.yaw)*p;
  }
  // An empty tank coughs a few last drops.
  gasp(dt){
    const t=this.tool,{streams,world}=this.kit,[x,y,z]=this.muzzle;
    if(!this.pressed)this.quiet=0;
    this.sputter-=dt;
    if(this.sputter<=0&&this.aim>.35){
      this.sputter=.05+.09*(.5+.5*sin(this.clock*61));
      const lane=t.kind==='stream'&&streams.lane(this.owner,this.keys[0]);
      if(lane){
        lane.on=false;lane.drag=.8;lane.radius=t.radius*.6;lane.weapon=t.id;lane.gun=this;
        const w=this.water;lane.water=w;lane.tint=w.tint;lane.glow=w.glow;lane.foam=0;
        const v=.22+.12*sin(this.clock*83);
        streams.emit(lane,x,y,z,-sin(this.yaw)*v,.06,-cos(this.yaw)*v,flight,t.soak*.1/t.rate,false);
      }else this.kit.particles?.({kind:'mist',x,y,z,count:1,size:.01});
    }
    if(this.quiet<=0){this.quiet=.75;world.emit('dry',{...this.where(),weapon:t.id,by:this.owner})}
  }
}
const side=new Float32Array(3);

// Meshes for one toy. Uniforms are per toy, programs are shared.
const packAt=new T.Matrix4().makeTranslation(0,.655,.082);
const frame=new T.Matrix4(),turned=new T.Matrix4(),shift=new T.Matrix4(),chest=new T.Matrix4();
let hoseShape=null;
class Toy{
  constructor(world,id){
    this.id=id;
    const shape=this.shape=model(id),{U}=world;
    this.material=toolMaterial(U,shape.tank);
    const mesh=(g,m)=>{
      const o=new T.Mesh(g,m);
      o.matrixAutoUpdate=false;o.frustumCulled=false;o.visible=false;
      world.parent.add(o);
      return o;
    };
    this.meshes=[this.body=mesh(shape.body,this.material)];
    if(shape.part)this.meshes.push(this.part=mesh(shape.part,this.material));
    this.materials=[this.material];
    if(arsenal[id].pack){
      this.packShape=model('pack');
      this.packMaterial=toolMaterial(U,this.packShape.tank);
      this.hoseMaterial=toolMaterial(U,null,true);
      this.meshes.push(this.pack=mesh(this.packShape.body,this.packMaterial),
        this.hose=mesh(hoseShape??=hoseGeometry(),this.hoseMaterial));
      this.materials.push(this.packMaterial,this.hoseMaterial);
    }
    this.spin=0;this.time=0;
  }
  show(on){for(const m of this.meshes)m.visible=on}
  // Called with the finished pose, from the owner's act hook.
  set(gun,matrices,body,first,world){
    bodyMatrix(body,gun.scale,first,frame);
    this.body.matrix.multiplyMatrices(frame,gun.local);
    if(this.part){
      const {turn,slide}=this.shape,m=this.part.matrix.copy(this.body.matrix),stroke=sin(Math.PI*clamp(gun.pump));
      if(slide)m.multiply(shift.makeTranslation(slide[0]*stroke,slide[1]*stroke,slide[2]*stroke));
      if(turn){
        const d=clamp(world.time-this.time,0,.1);
        this.speed=decay(this.speed||0,gun.flowing?1:0,5,d);
        this.spin=(this.spin+d*this.speed*(this.id==='bubbles'?31:7))%(Math.PI*2);
        m.multiply(shift.makeTranslation(...turn)).multiply(turned.makeRotationZ(this.spin)).multiply(shift.makeTranslation(-turn[0],-turn[1],-turn[2]));
      }
    }
    if(this.pack){
      chest.multiplyMatrices(matrices[1],packAt);
      this.pack.matrix.multiplyMatrices(frame,chest);
      this.hose.matrix.copy(frame);
      const u=this.hoseMaterial.uniforms,a=u.hoseA.value,b=u.hoseB.value,c=u.hoseC.value,d=u.hoseD.value;
      a.fromArray(this.packShape.hose).applyMatrix4(chest);
      d.fromArray(this.shape.feed).applyMatrix4(gun.local);
      b.set(a.x+.09,a.y-.13,a.z+.03);
      const [x,y,z]=this.shape.feed;
      c.set(x,y-.05,z+.12).applyMatrix4(gun.local);
    }
    this.time=world.time;
    const c=world.lights.at(body.x,body.y+.13,body.z),{water}=gun;
    for(const m of this.materials){
      const u=m.uniforms;
      u.lamps.value.fromArray(c);
      u.level.value=gun.level;u.slosh.value=gun.slosh;
      u.pressure.value=gun.pressure??gun.level;
      u.waterTint.value.fromArray(water.tint);u.waterGlow.value=water.glow;
      u.wetness.value=gun.wet||0;
    }
    for(const m of this.meshes){m.matrixWorldNeedsUpdate=true;m.visible=true}
  }
}
export class Toys{
  constructor(world){this.world=world;this.spare=Object.create(null);this.out=new Map()}
  // The act hook of an armed person calls this with the walking pose.
  pose(gun,matrices,body){
    if(gun.tool.kind==='none'||gun.hidden||gun.drawn<.02)return;
    const first=!!body.first&&!!body.walking;
    hold(gun,matrices,body,first);
    let toy=this.out.get(gun);
    if(toy&&toy.id!==gun.tool.id){this.free(gun);toy=null}
    if(!toy){
      toy=(this.spare[gun.tool.id]??=[]).pop()??new Toy(this.world,gun.tool.id);
      this.out.set(gun,toy);
    }
    toy.set(gun,matrices,body,first,this.world);
    toy.fresh=true;
  }
  free(gun){
    const toy=this.out.get(gun);
    if(!toy)return;
    toy.show(false);
    this.out.delete(gun);
    this.spare[toy.id].push(toy);
  }
  // Anything that was not posed since the last frame leaves the picture.
  sweep(){
    for(const [gun,toy] of this.out){
      if(toy.fresh)toy.fresh=false;
      else this.free(gun);
    }
  }
  clear(){for(const gun of [...this.out.keys()])this.free(gun)}
}
