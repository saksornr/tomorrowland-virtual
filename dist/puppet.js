// Extra people in Free Roam: drivers, security, rivals and anyone who has
// been pulled out of the crowd. They use the visitor's own 16 bone rig, so
// a pose written for the player also works for them.
import {T,PI,clamp,mix,sin,cos,rgb} from './model.js';
import {obstruction,veil} from './camera-visibility.js';
import {participant} from './ensemble.js';
import {fitTraveller} from './skeleton.js';
import {visitorRig} from './visitor.js';
import {deliver,jobDelivery} from './acting.js';
import {faces} from './faces.js';
import {travelStep,flightAt,running,stature} from './gait.js';

const wrap=a=>Math.atan2(sin(a),cos(a));
const color=c=>Array.isArray(c)?c:rgb(c);
const decay=(value,target,k,dt)=>mix(value,target,1-Math.exp(-k*dt));

const byDistance=(a,b)=>a.depth-b.depth;
const relaxed=[.04,.2,.05];

// Returning a borrowed guest to the crowd is a simulation decision. Allow
// room for the follow camera behind the player, even between rendered frames.
export function behindPlayer(j,p){
  return (p.x-j.x)*sin(j.yaw)+(p.z-j.z)*cos(j.yaw)>(j.first?.32:1.4);
}

export class Puppet{
  constructor(world,look={}){
    this.world=world;this.field=world.field;
    this.look={face:1,hair:3,seed:1,shades:false,jewels:0,height:.222,shirt:0x24424d,
      trousers:0x2b3548,accent:0xe98a34,print:-1,...look};
    this.x=this.y=this.z=0;
    this.heading=this.yaw=this.pitch=0;
    this.vx=this.vz=this.speed=this.stride=this.air=this.up=this.lean=0;
    this.dance=0;this.dancing=false;
    this.mode='walk';this.walking=true;this.first=false;
    this.time=this.look.seed*7.31;
    this.running=false;
    this.visible=true;
    // Optional pose layered over walking: (matrices,pivot,body,phase) => {}
    this.act=null;
    // Fights and falls, see stances.js. Applied after act.
    this.stance=null;
    // A shove that fades out, as journey.push does for the visitor.
    this.push={x:0,z:0};
    // Optional full orientation, used when lying down or riding.
    this.orientation=null;
    this.lift=0;
    this.expression=null;
    // [{mesh,bone}] follows a bone of the travel rig.
    this.props=[];
  }
  place(x,z,heading=this.heading){
    this.x=x;this.z=z;this.y=this.field.floor(x,z);
    this.heading=this.yaw=heading;
    this.vx=this.vz=this.speed=0;
    return this;
  }
  // Walk or run with the player's acceleration, collision and stair
  // spacing. Returns the distance covered, so a caller can detect a wall.
  move(dx,dz,pace,dt){
    this.time+=dt;
    const n=Math.hypot(dx,dz),{push}=this;
    const gain=n?9.4:14;
    this.vx=decay(this.vx,n?dx/n*pace:0,gain,dt);
    this.vz=decay(this.vz,n?dz/n*pace:0,gain,dt);
    if(Math.hypot(this.vx,this.vz)<.002)this.vx=this.vz=0;
    const moved=this.advance(dt);
    // A shove moves the person without turning them.
    if(moved>.00001&&(n||!push.x&&!push.z)){
      const turn=wrap(Math.atan2(-this.vx,-this.vz)-this.heading);
      this.heading=wrap(this.heading+clamp(turn,-11*dt,11*dt));
      this.running=running(this.speed)>.4;
      this.stride+=moved*PI/travelStep(flightAt(this.x,this.z),this.heading,running(this.speed),this.running);
    }
    this.yaw=this.heading;
    this.y=decay(this.y,this.field.floor(this.x,this.z),33,dt);
    return moved;
  }
  advance(dt){
    const {push}=this,fade=Math.exp(-5.2*dt);
    const moved=this.field.advance(this,(this.vx+push.x)*dt,(this.vz+push.z)*dt);
    push.x*=fade;push.z*=fade;
    if(Math.abs(push.x)+Math.abs(push.z)<.002)push.x=push.z=0;
    this.speed=decay(this.speed,moved/Math.max(dt,.0001),17,dt);
    if(this.speed<.0007)this.speed=0;
    return moved;
  }
  // Move without turning, as in a fight. A stance supplies the steps.
  strafe(dx,dz,pace,dt){
    this.time+=dt;
    const n=Math.hypot(dx,dz),gain=n?11:15;
    this.vx=decay(this.vx,n?dx/n*pace:0,gain,dt);
    this.vz=decay(this.vz,n?dz/n*pace:0,gain,dt);
    if(Math.hypot(this.vx,this.vz)<.002)this.vx=this.vz=0;
    const moved=this.advance(dt);
    this.yaw=this.heading;
    this.y=decay(this.y,this.field.floor(this.x,this.z),33,dt);
    return moved;
  }
  face(target,dt=1,rate=9){
    const turn=wrap(Math.atan2(this.x-target.x,this.z-target.z)-this.heading);
    this.heading=this.yaw=wrap(this.heading+clamp(turn,-rate*dt,rate*dt));
    return Math.abs(turn);
  }
}

// Soft contact shade under each figure and vehicle.
const shadeGeometry=new T.CircleGeometry(1,24).rotateX(-PI/2);
export function contactShade(width=.075,length=width,strength=.62){
  const mesh=new T.Mesh(shadeGeometry,new T.ShaderMaterial({
    uniforms:{strength:{value:strength}},transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    vertexShader:'varying vec2 at;void main(){at=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float strength;varying vec2 at;void main(){float d=length(at);float a=strength*smoothstep(1.,.12,d);
      #ifdef GPU
      a=a*(2.-a);
      #endif
      gl_FragColor=vec4(.024,.014,.045,a);}`
  }));
  mesh.scale.set(width,1,length);
  mesh.renderOrder=1;
  return mesh;
}

export class Puppets{
  constructor(world){
    this.world=world;
    this.list=new Set();
    this.pool=[];
    this.budget=22;this.near=[];this.frameIndex=0;
    this.point=new T.Vector3();
    this.frustum=new T.Frustum();this.clip=new T.Matrix4();this.bound=new T.Sphere();
  }
  spawn(look){
    const p=new Puppet(this.world,look);
    this.list.add(p);
    return p;
  }
  remove(p){
    this.list.delete(p);
    this.free(p);
  }
  free(p){
    if(!p.slot)return;
    for(const {mesh} of p.props)mesh.parent?.remove(mesh);
    p.slot.actor.mesh.visible=p.slot.shade.visible=false;
    p.slot.owner=null;p.slot=null;
  }
  acquire(p,people){
    let slot=this.pool.find(s=>!s.owner);
    if(!slot){
      if(this.pool.length>=this.budget)return null;
      const pose=Array.from({length:16},()=>new T.Matrix4());
      slot={actor:participant(this.world.U),pose,animate:visitorRig(pose),shade:contactShade()};
      this.world.parent.add(slot.actor.mesh,slot.shade);
      this.pool.push(slot);
    }
    slot.owner=p;p.slot=slot;
    const {actor}=slot,look=p.look,person=people[look.build??faces[look.face].build];
    p.person=person;
    slot.lod=-1;slot.lastPose=-Infinity;
    this.dress(p,1);
    person.fit??=fitTraveller(person);
    return slot;
  }
  dress(p,lod){
    const {slot,look,person}=p,{actor}=slot;
    if(slot.lod===lod)return;
    slot.lod=lod;
    actor.select(person,look.face,lod,look.hair,look.shades,look.seed,look.jewels);
    actor.record(person,-1);
    if(look.tone)actor.tone.fromArray(look.tone);
    if(look.roots)actor.hair.fromArray(look.roots);
    actor.tee.fromArray(color(look.shirt));
    actor.accent.fromArray(color(look.accent));
    actor.trousers.fromArray(color(look.trousers));
    actor.dye.set(look.print,look.woven??-1,look.seed,look.side??0);
  }
  frame(camera,quality){
    const people=this.world.people();
    if(!people)return;
    const eye=camera.position,near=this.near,limit=[7,10,14][quality];
    const fine=[.6,.9,1.3][quality];
    near.length=0;this.frameIndex++;
    this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const p of this.list){
      p.depth=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
      this.bound.center.set(p.x,p.y+.12+p.lift,p.z);this.bound.radius=.24;
      if(p.visible&&p.depth<limit&&this.frustum.intersectsSphere(this.bound))near.push(p);
      else this.free(p);
    }
    if(near.length>this.budget)near.sort(byDistance);
    for(let i=this.budget;i<near.length;i++)this.free(near[i]);
    const {U,lights}=this.world;
    const cue=jobDelivery(this.world);
    for(let i=0;i<near.length&&i<this.budget;i++){
      const p=near[i];
      const slot=p.slot??this.acquire(p,people);
      if(!slot)continue;
      this.dress(p,p.depth<fine?0:1);
      const {actor,pose,shade}=slot,{mesh}=actor;
      const phase=U.motion.value?U.phase.value+p.look.seed:0;
      // At under ten pixels only reuse a plain idle pose for one fast
      // frame. Always track feet, props, gestures and the world transform.
      const idle=U.motion.value&&!p.speed&&!p.act&&!p.stance&&!p.dance&&!p.air&&!p.props.length&&!p.cast&&
        U.pixels.value*p.look.height<10*p.depth;
      const reuse=idle&&slot.idle&&((this.frameIndex+mesh.id)&1)&&U.t.value>=slot.lastPose&&U.t.value-slot.lastPose<.035;
      slot.idle=idle;
      if(!reuse){
        slot.animate(p,phase,U.motion.value,0,people.curves);
        p.person.fit(actor.joints,pose,0,phase);
        actor.measure(p.person.bind);
        slot.lastPose=U.t.value;
      }
      // At a patrol crossing the first-person lens can briefly be
      // inside a guard's head or cap. Keep the rig and its shadow alive.
      const eyeHeight=eye.y-p.y-p.lift-p.air;
      const j=this.world.journey;
      const inside=j.first&&eyeHeight>0&&eyeHeight<p.look.height+.035&&(p.x-eye.x)**2+(p.z-eye.z)**2<.052**2;
      veil(actor,inside?1:obstruction(eye,j,p.x,p.y+p.lift+p.air,p.z,p.look.height,p.cast));
      mesh.position.set(p.x,p.y+p.air+p.lift,p.z);
      if(p.orientation)mesh.quaternion.copy(p.orientation);
      else mesh.rotation.set(0,p.heading,0);
      mesh.scale.setScalar(p.look.height);
      const grip=mix(p.grip??.35,1,p.fist||0);
      actor.curl.set(grip,grip);
      actor.point.set(0,0);
      actor.trailing.set(0,0,0);
      const [blink,smile,brow]=p.expression??relaxed;
      actor.expression.set(smile,brow,Math.max(blink,Number(sin(p.time*.71+p.look.seed)>.994)));
      actor.articulation.set(0,0,0);
      actor.gaze.set(0,0);
      if(p.cast&&p.cast===cue?.speaker)deliver(actor,cue);
      actor.show.set(.693,.627,.55);
      actor.key.set(-.31,.78,-.55).normalize();
      actor.spill.fromArray(lights.at(p.x,p.y+.14,p.z)).multiplyScalar(.46);
      actor.shelter.set(0,0,1,1);
      for(const {mesh:prop,bone,matrix,grip} of p.props){
        if(!p.fist)grip?.curl(actor.curl);
        if(prop.parent!==mesh)mesh.add(prop);
        prop.matrixAutoUpdate=false;
        prop.matrix.copy(pose[bone]);
        if(matrix)prop.matrix.multiply(matrix);
      }
      const ground=this.world.field.floor(p.x,p.z);
      const height=p.y+p.air+p.lift-ground;
      shade.visible=height<.4&&ground>0;
      shade.position.set(p.x,ground+.003,p.z);
      const flat=p.flat||0;
      shade.scale.set(mix(.062,.074,flat),1,mix(.062,.13,flat));
      shade.rotation.y=p.heading;
      shade.material.uniforms.strength.value=.62*clamp(1-height*3.2);
    }
  }
}
export {stature};
