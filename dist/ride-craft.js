// A vehicle that people can ride. Adds the visitor's controls, the way in
// and out, the seats and the cameras to the bare physics in driving.js.
import {T,PI,clamp,mix,sin,cos} from './model.js';
import {Vehicle,angle} from './driving.js';
import {catalogue} from './garage.js';
import {poseRider,seatRider,swayRider} from './ride-pose.js';
import {floatOnSea,seaHeight} from './swell.js';
import {followBoom} from './terrain.js';
import {stature} from './gait.js';

const {abs,hypot,exp}=Math;
const ease=t=>t*t*(3-2*t);
const decay=(a,b,k,dt)=>mix(a,b,1-exp(-k*dt));
const E=new T.Euler(0,0,0,'YXZ'),Q=new T.Quaternion(),q=new T.Quaternion();
const point=new T.Vector3(),head=new T.Vector3(),up=new T.Vector3(0,1,0);
let serial=0;

export class Craft extends Vehicle{
  constructor(world,kind,options={}){
    super(kind,world.field);
    this.world=world;this.damage=this.impounded=0;
    this.id=++serial;
    this.def=catalogue[kind];
    this.name=this.spec.name;
    this.colors=options.colors??this.def.liveries[(options.livery??0)%this.def.liveries.length];
    this.plate=options.plate??'';
    // Festival property needs permission. Share vehicles are for everyone.
    this.shared=kind==='scooter'||kind==='board'||kind==='ski';
    this.crew=!!options.crew;
    this.owned=false;
    this.home=null;
    this.temporary=!!options.temporary;
    // null, 'visitor' or a puppet. weight is 0 beside it and 1 on it.
    this.rider=null;
    this.passengers=[];
    this.weight=0;this.leaving=false;
    this.entry={x:0,y:0,z:0,heading:0};
    this.glance=0;
    this.hover=this.spec.hover||0;
    this.slope=this.bank=0;
    this.alarm=false;
    this.asleep=true;this.calm=0;
    this.left=0;
    this.held=0;this.pressed=false;
    this.rpm=0;
    this.cam={x:0,y:0,z:0,arm:.45,fov:0,back:0};
  }
  get top(){return this.spec.top}
  get lights(){return !!this.rider||this.kind==='board'||this.kind==='cart'&&this.world.U.night.value>.3}
  get detail(){
    if(this.impounded)return 'Impounded · free return in '+Math.ceil(this.impounded)+'s';
    if(this.damage>.05)return Math.ceil(this.damage*100)+'% damage · park to repair';
    return this.owned?'Yours':'';
  }
  get braking(){const c=this.controls;return c.brake>.1||c.handbrake||c.throttle<0&&this.speed>.04}
  get ridden(){return this.rider==='visitor'}
  wake(){this.asleep=false;this.calm=0}
  place(x,z,heading){
    super.place(x,z,heading);
    this.slope=this.pitch;this.bank=this.roll;
    this.calm=0;
    return this;
  }
  orientation(out){return out.setFromEuler(E.set(this.pitch,this.heading,this.roll,'YXZ'))}
  // How far a point is from the outline. Negative inside.
  gap(x,z){
    const s=sin(this.heading),c=cos(this.heading),dx=x-this.x,dz=z-this.z;
    const a=abs(c*dx-s*dz)-this.spec.half[0],b=abs(-s*dx-c*dz)-this.spec.half[1];
    return a>0&&b>0?hypot(a,b):Math.max(a,b);
  }
  // Control for a computer driver. All values are optional.
  drive({throttle=0,steer=0,brake=0,handbrake=false,boost=true}={}){
    const c=this.controls;
    c.throttle=clamp(throttle,-1,1);c.steer=clamp(steer,-1,1);c.brake=clamp(brake);
    c.handbrake=handbrake;c.boost=boost;c.lift=c.trick=false;
    this.wake();
    return this;
  }
  // Head for a point at a pace, slowing down for bends. The rest is up to
  // the caller: this does not look for a way around walls.
  towards(x,z,pace=this.spec.top){
    const turn=angle(Math.atan2(this.x-x,this.z-z)-this.heading);
    const goal=pace*(1-.72*clamp(abs(turn)/1.1));
    const more=goal-this.speed;
    return this.drive({steer:clamp(turn*2.1-this.yawRate*.16,-1,1),throttle:more>0?clamp(more*4+.12):0,brake:more<-.08?clamp(-more*2.4):0});
  }
  settleBody(dt){
    swayRider(this,dt);
    if(!this.air){this.slope=decay(this.slope,this.pitch,14,dt);this.bank=decay(this.bank,this.spec.lean?0:this.roll,14,dt)}
    if(this.spec.hover)this.hover=this.spec.hover+(this.world.reduced?0:.0024*sin(this.world.time*2.7+this.id));
    // Engine speed for the sound: two ratios with a gap between them.
    const pace=abs(this.speed)/this.spec.top,gear=pace<.38?pace/.38:.46+.54*(pace-.38)/.62;
    const rev=this.rider?clamp(.16+.72*gear+.3*this.spin+.1*abs(this.throttle)+(this.air?.2*abs(this.throttle):0)):0;
    this.rpm=decay(this.rpm,rev,rev>this.rpm?9:5,dt);
  }

  // The visitor drives. journey.step calls this in place of walking.
  step(journey,dt){
    const c=this.controls,{world}=this,on=this.weight>.86&&!this.leaving;
    const forward=on?journey.forward:0;
    const held=on&&!!world.held.handbrake;
    c.throttle=forward*(journey.trial?1:1-.32*this.damage);c.steer=on?-journey.right:0;c.boost=journey.running;
    c.brake=on?0:.9;c.still=journey.reduced;
    if(held&&!this.pressed){this.held=0;c.trick=!!this.air}
    if(held)this.held+=dt;
    else{
      // A tap hops. Holding brakes, or lifts the front wheel.
      if(this.pressed&&on&&this.spec.hop&&this.held<.2&&!this.air&&this.hop())this.takeoff=true;
      c.trick=false;
    }
    this.pressed=held;
    c.handbrake=held&&(!this.spec.hop||this.held>.16);
    c.lift=c.handbrake&&this.held>.14;
    if(!this.air)c.trick=false;
    const before=this.heading;
    this.simulate(dt);
    this.asleep=false;
    const turned=angle(this.heading-before);
    journey.x=this.x;journey.y=this.y;journey.z=this.z;
    journey.heading=this.heading;
    journey.speed=this.speed;journey.steer=0;
    journey.vx=journey.vz=0;
    const pace=abs(this.speed)/this.spec.top;
    if(journey.first)journey.yaw=angle(journey.yaw+turned);
    if(!journey.delay){
      // Look where the vehicle is going, a little into the bend.
      const course=pace>.12&&this.speed>0?angle(Math.atan2(-this.vx,-this.vz)-this.heading):0;
      const goal=this.heading+(journey.first?this.yawRate*.07:clamp(course,-.7,.7)*.55+clamp(this.yawRate*.11,-.22,.22));
      const rate=journey.first?5:.35+3.4*clamp(pace*2.6);
      journey.yaw=angle(journey.yaw+angle(goal-journey.yaw)*(1-exp(-rate*dt)));
      const tilt=journey.first?-.04:this.def.camera[2]-.03*pace;
      if(pace>.06)journey.pitch=decay(journey.pitch,tilt,1.5,dt);
    }
  }
  settle(journey,elapsed,seaTime){
    const {cam}=this,dt=Math.min(.34,elapsed);
    if(this.spec.sea){this.sea=seaTime;cam.dt=dt}
    this.settleBody(dt);
    const look=journey.first?0:clamp(angle(journey.yaw-this.heading),-1,1)*(journey.delay?.7:0);
    this.glance=decay(this.glance,clamp(look+this.yawRate*.12,-1,1),5,dt);
    cam.x=decay(cam.x,this.x,15,dt);cam.z=decay(cam.z,this.z,15,dt);
    cam.y=decay(cam.y,this.y+this.hover,this.spec.sea?7:this.air?10:13,dt);
    // Far behind only after a hitch or a teleport.
    const d=hypot(cam.x-this.x,cam.z-this.z);
    if(d>.34){cam.x=mix(this.x,cam.x,.34/d);cam.z=mix(this.z,cam.z,.34/d)}
    const pace=clamp(hypot(this.vx,this.vz)/this.spec.top);
    const wide=(journey.reduced?4:15)*pace**1.5+(journey.reduced?0:2.4*clamp(this.air*3));
    cam.fov=decay(cam.fov,wide,3.4,dt);
    this.world.lens.fov=cam.fov*this.weight;
  }
  // The eyes of the driver, for the camera and for others to look at.
  eyes(out=point){
    const {def}=this,h=stature,lean=def.lean-.05*(this.sway?.throttle||0),c=cos(lean),s=sin(lean);
    const y=.932-.503,z=def.surf?-.028:-.062;
    head.set(def.surf?.014:0,.503+y*c-z*s-(this.sway?clamp(this.sway.sink,-.05,.11)*(def.stand?.9:.3):0)-(def.surf?.05:0),y*s+z*c);
    if(def.surf)head.x+=.012;
    this.orientation(Q);
    seatRider(this,0,h,Q,out,q);
    return out.add(head.multiplyScalar(h).applyQuaternion(q));
  }
  viewpoint(journey,aspect){
    const w=ease(clamp(this.weight)),pose=this.ridden?this.chase(journey,aspect):null;
    if(!pose)return null;
    if(w<1){
      const from=this.standing(journey,aspect);
      for(const k of ['x','y','z','tilt','fov','roll'])pose[k]=mix(from[k]||0,pose[k],w);
    }
    return pose;
  }
  // What the visitor would see on foot, to blend from and to.
  standing(journey,aspect){
    const {entry}=this,old=[journey.mode,journey.x,journey.y,journey.z,journey.heading,journey.speed];
    journey.mode='walk';journey.x=entry.x;journey.y=entry.y;journey.z=entry.z;journey.heading=entry.heading;journey.speed=0;
    const pose=journey.standpoint(aspect);
    [journey.mode,journey.x,journey.y,journey.z,journey.heading,journey.speed]=old;
    return pose;
  }
  chase(journey,aspect){
    const {cam,def,field}=this,still=journey.reduced,portrait=clamp(1.15-aspect);
    const pitch=clamp(journey.pitch,-1.4,1.4),yaw=journey.yaw,s=sin(yaw),c=cos(yaw);
    if(journey.first){
      const eye=this.eyes();
      // The eyes level part of the pitch and roll, as a rider does.
      return {x:eye.x,y:eye.y+.002,z:eye.z,tilt:clamp(pitch-(still?0:this.pitch*.45*cos(yaw-this.heading)),-1.4,1.4),yaw,
        roll:still?0:this.roll*.42,hero:false,fov:clamp(75+portrait*13,52,92)/journey.zoom};
    }
    const pace=clamp(hypot(this.vx,this.vz)/this.spec.top);
    const [distance,rise]=def.camera;
    const centre=cam.y+rise+(def.stand?.02:.05);
    const want=(distance+.1*pace)*(1+.422*portrait)/journey.zoom;
    const tilt=clamp(pitch,-.32,1.25);
    if(this.spec.sea){
      cam.arm=want<cam.arm||!(cam.arm>0)?want:decay(cam.arm,want,3.2,cam.dt||0);
      cam.dt=0;
    }
    const length=this.spec.sea?cam.arm:followBoom(cam,journey,cam.x,centre,cam.z,yaw,tilt,want);
    const along=cos(tilt)*length,x=cam.x+s*along,z=cam.z+c*along;
    let y=centre+sin(tilt)*length+(this.spec.sea?0:cam.rise);
    if(this.spec.sea){
      y=Math.max(y,seaHeight(x,z,this.sea)+.07);
      for(let i=1;i<=9;i++){
        const f=i/9,land=field.floor(mix(cam.x,x,f),mix(cam.z,z,f));
        if(land>0)y=Math.max(y,centre+(land+.137-centre)/f);
      }
    }else y=Math.max(y,field.floor(x,z)+.068);
    return {x,y,z,tilt:Math.atan2(y-centre,along)-.02,yaw,roll:still?0:this.roll*(this.spec.lean?.14:.05),hero:false,
      fov:clamp(59+portrait*13,52,88)};
  }

  // Poses. visitorRig calls pose() for the visitor, seated() for others.
  pose(matrices,pivot,body){
    const w=ease(clamp(this.weight));
    poseRider(matrices,pivot,this,0,stature,w,body.first?clamp(angle(body.yaw-this.heading),-1,1):this.glance,this.world.time);
  }
  seat(body,mesh){
    this.orientation(Q);
    seatRider(this,0,stature,Q,mesh.position,mesh.quaternion);
    const w=ease(clamp(this.weight));
    if(w<1){
      const {entry}=this;
      point.set(entry.x,entry.y,entry.z);
      const far=hypot(entry.x-this.x,entry.z-this.z);
      mesh.position.lerp(point,1-w);
      mesh.position.y+=sin(w*PI)*(.035+.16*Math.max(0,far-.22));
      mesh.quaternion.slerp(q.setFromAxisAngle(up,entry.heading),1-w);
    }
  }
  guest(matrices,pivot,body,index){
    poseRider(matrices,pivot,this,index,body.look.height,1,index?.4*sin(body.time*.31+index*2):clamp(this.yawRate*.3,-.6,.6),body.time);
  }
  // Put a puppet on a seat. index 0 drives.
  seated(p,index,dt){
    this.orientation(Q);
    p.orientation??=new T.Quaternion();
    seatRider(this,index,p.look.height,Q,point,p.orientation);
    p.x=point.x;p.y=point.y;p.z=point.z;
    p.heading=this.heading;p.speed=0;p.air=p.lift=0;
    p.time+=dt;
  }
  settleAsleep(clock){
    // A moored ski follows the swell without any physics.
    const f=floatOnSea(this.x,this.z,clock,this.heading,.3,.12,0);
    this.sea=clock;
    this.y=f.heave+.004;this.pitch=f.pitch;this.roll=f.roll;
  }
  vacate(journey){this.world.byId.vehicles?.vacated(this,journey)}
}
