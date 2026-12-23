// Vehicle dynamics without any rendering, so Node can drive the same cars.
//
// One unit is 8 m and masses are normalised to 1, so forces are accelerations.
// Heading grows to the left, as for the visitor. Pitch is positive with the
// nose up and roll with the right side up. That is Euler order YXZ.
//
// The planar part solves one friction impulse per axle and clamps it to what
// the tyre can hold. That is stable at any frame rate and slides on its own
// once the clamp is reached. The vertical part is a chassis on one spring per
// wheel, each resting on its own piece of the walk mesh.
import {PI,TAU,clamp,mix,sin,cos} from './model.js';
import {index,clear,ground,scale} from './terrain.js';
import {water} from './navigation.js';
import {seaHeight} from './swell.js';

export const gravity=1.226;
export const kmh=speed=>speed*28.8;
export const angle=a=>Math.atan2(sin(a),cos(a));
const {abs,sqrt,exp,hypot,sign}=Math;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};

// half: outline (width, length). base and track: distances between wheels.
// top is reached with the boost held. sag: how far the springs settle under
// the vehicle's weight, so a larger value is a softer ride. grip: friction
// front and rear. slide: share of the grip that remains once a tyre slips.
export const specs={
  cart:{name:'Golf cart',wheels:4,half:[.077,.172],base:.212,track:.122,radius:.0285,
    top:1.02,reverse:.36,accel:.52,gear:.8,brake:1.05,steer:.62,grip:[1.62,1.56],slide:.93,rough:.34,
    sag:.0062,damping:.42,travel:.017,height:.062,agility:.92,seats:4,mass:1.5},
  buggy:{name:'Dune buggy',wheels:4,half:[.104,.18],base:.246,track:.166,radius:.0425,
    top:1.86,reverse:.55,accel:1.28,brake:1.35,steer:.6,grip:[1.95,1.66],slide:.78,rough:.13,
    sag:.0125,damping:.34,travel:.034,height:.054,agility:1.2,seats:2,mass:1.2},
  quad:{name:'Quad bike',wheels:4,half:[.068,.122],base:.152,track:.1,radius:.033,
    top:1.58,reverse:.45,accel:1.3,brake:1.3,steer:.62,grip:[2,1.8],slide:.84,rough:.15,
    sag:.0098,damping:.36,travel:.027,height:.045,agility:1.12,seats:1,mass:.7,open:true},
  scooter:{name:'E-scooter',wheels:2,half:[.03,.073],base:.116,track:0,radius:.0158,
    top:1.24,reverse:.2,accel:.94,gear:.35,brake:1.15,steer:.72,grip:[2.1,2.02],slide:.88,rough:.3,
    sag:.0034,damping:.5,travel:.012,height:.1,agility:.98,seats:1,mass:.3,open:true,lean:.68,hop:.41},
  board:{name:'Hoverboard',wheels:2,half:[.032,.062],base:.084,track:0,radius:.0001,
    top:1.46,reverse:.3,accel:.8,gear:.5,brake:.86,steer:.8,grip:[1.5,1.24],slide:.94,rough:.05,
    sag:.012,damping:.42,travel:.03,height:.08,agility:1.12,seats:1,mass:.3,open:true,lean:.78,hop:.53,hover:.021},
  ski:{name:'Jet ski',wheels:0,half:[.062,.19],base:.24,track:0,radius:0,
    top:3.05,reverse:.42,accel:1.36,brake:.92,steer:1,seats:2,mass:.8,open:true,lean:.5,hop:.46,sea:true}
};

// Friction and rolling resistance of stone, timber, grass and sand.
const holds=[1,.95,.8,.66],drags=[.045,.05,.16,.3];

export class Vehicle{
  constructor(kind,field){
    const spec=specs[kind];
    if(!spec)throw Error('Unknown vehicle '+kind);
    this.kind=kind;this.spec=spec;this.field=field;
    this.x=this.y=this.z=0;
    this.vx=this.vy=this.vz=0;
    this.heading=this.yawRate=0;
    this.pitch=this.pitchRate=0;
    this.roll=this.rollRate=0;
    this.steer=0;
    // Signed forward speed, sideways slip and how hard the tyres slide.
    this.speed=0;this.drift=0;this.skid=0;this.spin=0;
    this.throttle=0;
    this.grounded=true;
    this.surface=0;
    this.air=0;
    this.wheelie=0;
    // Written by simulate(), read and cleared by whoever listens.
    this.impact=0;this.impactX=this.impactZ=0;
    this.landing=0;this.flight=0;this.turned=0;this.flipped=0;this.apex=0;
    this.stuck=0;
    // lift asks for a wheelie, trick for spins and flips in the air.
    this.controls={throttle:0,steer:0,brake:0,handbrake:false,boost:false,lift:false,trick:false};
    this.wheels=Array.from({length:spec.wheels},(_,i)=>{
      const right=spec.wheels===2?0:(i%2?1:-1)*spec.track/2;
      const ahead=(spec.wheels===2?!i:i<2)?spec.base/2:-spec.base/2;
      return {right,ahead,front:ahead>0,squash:spec.sag,last:spec.sag,floor:0,load:0,contact:true,turn:0,slip:0,drop:0};
    });
    // Solid points around the outline. The walk mesh already keeps the
    // radius of a person (.047) clear of every wall, so move them inwards.
    const inset=.043,[w,l]=[Math.max(0,spec.half[0]-inset),Math.max(.01,spec.half[1]-inset)];
    const rows=Math.max(1,Math.ceil(l/.045));
    this.outline=[[0,0]];
    for(let i=-rows;i<=rows;i++){
      const ahead=l*i/rows;
      if(w<.012){if(i)this.outline.push([0,ahead])}
      else for(const s of [-1,1])this.outline.push([s*w,ahead]);
    }
    if(w>.03)this.outline.push([0,l],[0,-l]);
    this.inertia=(spec.half[0]**2+spec.half[1]**2)/3*1.15;
    // Seconds on the ocean's clock, and whether a hull touched it last.
    this.sea=0;this.wet=true;
    // Stunt ramps: [{x,z,heading,length,width,height}], shared by everyone.
    this.ramps=null;
  }
  place(x,z,heading=this.heading){
    this.x=x;this.z=z;this.heading=heading;
    this.vx=this.vy=this.vz=this.yawRate=this.pitchRate=this.rollRate=0;
    this.speed=this.drift=this.skid=this.spin=this.steer=this.air=this.stuck=this.wheelie=0;
    this.pitch=this.roll=0;this.grounded=true;
    if(this.spec.sea){this.y=seaHeight(x,z,this.sea);return this}
    this.settleWheels();
    // Start with the springs at rest on whatever slope is under them.
    let mean=0,front=0,right=0;
    for(const w of this.wheels){
      mean+=w.floor/this.wheels.length;
      front+=w.floor*sign(w.ahead)*2/this.wheels.length;right+=w.floor*sign(w.right)*2/this.wheels.length;
    }
    this.y=mean;
    this.pitch=Math.asin(clamp(front/this.spec.base,-.9,.9));
    if(this.spec.track)this.roll=Math.asin(clamp(right/this.spec.track,-.9,.9));
    for(const w of this.wheels)w.squash=w.last=this.spec.sag;
    return this;
  }
  get kmh(){return kmh(hypot(this.vx,this.vz))}
  // World position of a point given in the vehicle's own frame, on the flat.
  aside(right,ahead,out={}){
    const s=sin(this.heading),c=cos(this.heading);
    out.x=this.x+c*right-s*ahead;out.z=this.z-s*right-c*ahead;
    return out;
  }
  // Height of a stunt ramp above the ground here. It climbs along its heading
  // and ends in a drop. x and z are its middle.
  incline(x,z){
    if(!this.ramps)return 0;
    let h=0;
    for(const r of this.ramps){
      const dx=x-r.x,dz=z-r.z,l=r.length/2,w=r.width/2;
      if(abs(dx)+abs(dz)>(l+w)*1.42)continue;
      const s=sin(r.heading),c=cos(r.heading);
      const ahead=-s*dx-c*dz;
      if(abs(ahead)<=l&&abs(c*dx-s*dz)<=w)h=Math.max(h,r.height*(ahead/r.length+.5));
    }
    return h;
  }
  // Bilinear ground height. Ignore cells across a ledge or in the sea, so
  // that a wheel beside a drop still rests on the surface it stands on.
  height(x,z){
    const {field}=this;
    const u=x*scale-.5,v=z*scale-.5,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const near=field.floor(x,z);
    let sum=0,total=0;
    for(let m=0;m<4;m++){
      const p=m&1,q=m>>1;
      const h=field.floor((i+p+.5)/scale,(j+q+.5)/scale);
      if(!h||abs(h-near)>.07)continue;
      const f=(p?a:1-a)*(q?b:1-b);
      sum+=h*f;total+=f;
    }
    return near?(total>.0001?sum/total:near)+this.incline(x,z):0;
  }
  settleWheels(){
    const s=sin(this.heading),c=cos(this.heading);
    for(const w of this.wheels){
      const x=this.x+c*w.right-s*w.ahead,z=this.z-s*w.right-c*w.ahead;
      const h=this.height(x,z);
      if(h)w.floor=h;
    }
  }
  // Can the outline stand here? On land it may drop off a ledge but not
  // climb one. Returns the point that is in the way, or null.
  blocked(x,z,heading,from=true){
    const s=sin(heading),c=cos(heading),{outline,field}=this;
    if(this.spec.sea){
      for(const p of outline){
        if(p[0])continue;
        if(!water(x-s*p[1],z-c*p[1],.058))return p;
      }
      return null;
    }
    const S=sin(this.heading),C=cos(this.heading);
    for(const p of outline){
      const X=x+c*p[0]-s*p[1],Z=z-s*p[0]-c*p[1];
      if(abs(X)>=24||abs(Z)>=20)return p;
      const cell=field.grid[index(X,Z)];
      if(!clear(cell))return p;
      if(!from)continue;
      const h=ground(cell)+this.incline(X,Z);
      const A=this.x+C*p[0]-S*p[1],B=this.z-S*p[0]-C*p[1];
      const old=field.floor(A,B)+this.incline(A,B);
      if(h-old>.047&&h>this.y+p[1]*sin(this.pitch)+.034)return p;
    }
    return null;
  }
  free(x,z,y){
    if(this.spec.sea)return water(x,z,.058);
    if(abs(x)>=24||abs(z)>=20)return false;
    const cell=this.field.grid[index(x,z)];
    return clear(cell)&&ground(cell)+this.incline(x,z)<y+.05;
  }
  // The direction away from the wall next to a point.
  normal(x,z){
    let nx=0,nz=0;
    const y=this.y;
    for(let ring=1;ring<4;ring++){
      const r=ring*(this.spec.sea?.03:.021);
      for(let k=0;k<12;k++){
        const a=k*TAU/12,u=cos(a),v=sin(a);
        if(this.free(x+r*u,z+r*v,y)){nx+=u/ring;nz+=v/ring}
      }
      if(ring>1&&nx*nx+nz*nz>1)break;
    }
    const n=hypot(nx,nz);
    if(n<.05){
      nx=this.x-x;nz=this.z-z;
      const m=hypot(nx,nz)||1;
      return [nx/m,nz/m];
    }
    return [nx/n,nz/n];
  }
  // Move with collision. The pose before the call is free, and the pose
  // after it is free too, so a vehicle can never end up inside a wall.
  travel(dt){
    let dx=this.vx*dt,dz=this.vz*dt,dh=this.yawRate*dt;
    for(let pass=0;pass<4;pass++){
      const p=this.blocked(this.x+dx,this.z+dz,this.heading+dh);
      if(!p){this.x+=dx;this.z+=dz;this.heading=angle(this.heading+dh);return true}
      const h=this.heading+dh,s=sin(h),c=cos(h);
      const X=this.x+dx+c*p[0]-s*p[1],Z=this.z+dz-s*p[0]-c*p[1];
      const [nx,nz]=this.normal(X,Z);
      const wx=-s*p[0]-c*p[1],wz=-c*p[0]+s*p[1];
      const arm=wx*nx+wz*nz;
      const cx=this.vx+this.yawRate*wx,cz=this.vz+this.yawRate*wz;
      const vn=cx*nx+cz*nz;
      if(vn<0){
        const bounce=this.spec.sea?.34:clamp(.1+.18*-vn,0,.32);
        const J=-(1+bounce)*vn/(1+arm*arm/this.inertia);
        this.vx+=J*nx;this.vz+=J*nz;
        this.yawRate=clamp(this.yawRate+J*arm/this.inertia*.62,-7,7);
        // Scraping along the wall costs some speed as well.
        const tx=-nz,tz=nx,vt=this.vx*tx+this.vz*tz;
        const rub=clamp(vt,-.16*J,.16*J);
        this.vx-=rub*tx;this.vz-=rub*tz;
        if(-vn>this.impact){this.impact=-vn;this.impactX=X;this.impactZ=Z}
      }
      dx=this.vx*dt+nx*.0035*(pass+1);dz=this.vz*dt+nz*.0035*(pass+1);
      dh=pass<2?this.yawRate*dt:0;
    }
    // Wedged in a corner. Try the parts of the movement on their own.
    const DX=this.vx*dt,DZ=this.vz*dt,DH=this.yawRate*dt;
    for(const [a,b,h] of [[DX,DZ,0],[0,0,DH],[DX,0,0],[0,DZ,0]]){
      if((a||b||h)&&!this.blocked(this.x+a,this.z+b,this.heading+h)){
        this.x+=a;this.z+=b;this.heading=angle(this.heading+h);
        this.yawRate*=h?1:.5;
        return true;
      }
    }
    this.vx*=.4;this.vz*=.4;this.yawRate*=-.3;
    return false;
  }
  // Shift the vehicle, for example away from another one. Refuses to enter
  // a wall. Returns true if it moved.
  nudge(dx,dz,turn=0){
    if(this.blocked(this.x+dx,this.z+dz,this.heading+turn))return false;
    this.x+=dx;this.z+=dz;this.heading=angle(this.heading+turn);
    return true;
  }
  // Wheels can wedge between two posts. Look for the closest pose with
  // some air around it and hop there.
  release(){
    for(let r=.012;r<.2;r+=.012)for(let k=0;k<16;k++){
      const a=this.heading+PI+k*TAU/16*(k%2?1:-1);
      for(const turn of [0,.16,-.16,.4,-.4]){
        const x=this.x-sin(a)*r,z=this.z-cos(a)*r,h=this.heading+turn;
        if(this.blocked(x,z,h))continue;
        if(this.blocked(x-sin(h)*.03,z-cos(h)*.03,h)&&this.blocked(x+sin(h)*.03,z+cos(h)*.03,h))continue;
        this.x=x;this.z=z;this.heading=angle(h);
        this.vx=this.vz=this.yawRate=0;this.stuck=0;
        return true;
      }
    }
    return false;
  }
  simulate(dt){
    const n=Math.max(1,Math.ceil(dt*118));
    for(let i=0;i<n;i++){
      if(this.spec.sea)this.sail(dt/n);
      else this.roll4(dt/n);
    }
    const s=sin(this.heading),c=cos(this.heading);
    this.speed=-s*this.vx-c*this.vz;
    this.drift=c*this.vx-s*this.vz;
  }
  hop(){
    if(!this.grounded||!this.spec.hop||this.wheelie)return false;
    this.vy=Math.max(this.vy,0)+this.spec.hop;
    this.pitchRate+=1.1;
    this.grounded=false;
    for(const w of this.wheels)w.last=w.squash=-.01;
    return true;
  }
  roll4(dt){
    const {spec,controls,wheels}=this;
    const {throttle,brake,handbrake}=controls;
    const s=sin(this.heading),c=cos(this.heading);
    const along=-s*this.vx-c*this.vz,across=c*this.vx-s*this.vz;
    const pace=abs(along);
    this.surface=this.field.surface(this.x,this.z);
    const rough=spec.hover?.25:spec.rough;
    const hold=mix(1,holds[this.surface],spec.hover?.2:.35+rough);
    const mu0=spec.grip[0]*hold,mu1=spec.grip[1]*hold;

    // Load on each axle, from the springs. An axle in the air has no grip.
    let front=0,rear=0,touching=0;
    for(const w of wheels){
      const load=w.contact?clamp(w.load/(gravity/wheels.length),0,1.7):0;
      if(w.front)front+=load;else rear+=load;
      if(w.contact)touching++;
    }
    front*=gravity/wheels.length;rear*=gravity/wheels.length;
    const drive=rear>.02?1:0;

    // Steering eases towards the lock that the tyres can still follow.
    const limit=Math.min(spec.steer,Math.atan(spec.base*spec.agility*mu0*gravity/Math.max(.004,along*along)));
    const target=controls.steer*limit*(this.wheelie?.4:1);
    this.steer=mix(this.steer,target,1-exp(-dt*(abs(target)<abs(this.steer)?13:8.6)));

    // Engine, brakes and resistance along the vehicle.
    const boost=controls.boost?1:.74;
    let push=0,brakes=0;
    if(throttle>0)push=along<-.04?(brakes=spec.brake*throttle,0):spec.accel*throttle*boost*(1-.35*smooth(pace/spec.top))*(1+(spec.gear||0)*smooth(1-pace/.42));
    else if(throttle<0){
      if(along>.04)brakes=spec.brake*-throttle;
      else push=spec.accel*.72*throttle*clamp(1-pace/spec.reverse)*1.6;
    }
    brakes=Math.max(brakes,spec.brake*brake);
    this.throttle=throttle;
    const capacity=mu1*rear;
    this.spin=0;
    if(drive&&push>capacity*.92){this.spin=clamp((push-capacity*.92)/.4);push=capacity*.92}
    // The slope under the wheels pulls the vehicle along.
    let foreHeight=0,aftHeight=0;
    for(const w of wheels)if(w.front)foreHeight+=w.floor;else aftHeight+=w.floor;
    const slope=touching?clamp((foreHeight-aftHeight)*2/wheels.length/spec.base,-1.1,1.1):0;
    const drag=spec.accel*.65/(spec.top*spec.top);
    let resist=drag*along*pace;
    if(touching)resist+=sign(along)*Math.min(pace/dt,drags[this.surface]*(spec.hover?.3:.5+rough)+(throttle?0:spec.hover?.06:.17));
    let v=along;
    if(touching){
      v+=(push*drive*clamp(touching/2)-resist-gravity*slope/(1+slope*slope))*dt;
      const stopping=Math.min(brakes,(mu0*front+mu1*rear)*.96)+(handbrake&&!this.wheelie&&pace>.02?mu1*rear*.5:0);
      if(stopping)v=abs(v)<=stopping*dt?0:v-sign(v)*stopping*dt;
      // Hold the brake for a driver who stops on the stairs.
      if(!throttle&&!controls.push&&abs(v)<.055&&abs(across)<.06)v*=exp(-26*dt);
    }else v-=resist*.35*dt;
    this.vx-=s*(v-along);this.vz-=c*(v-along);
    const accel=(v-along)/dt;

    // One friction impulse per axle across its wheels.
    let side=across,yaw=this.yawRate;
    const before=side,a=spec.base/2,b=spec.base/2,I=this.inertia;
    const used=clamp(abs(push)/Math.max(.05,capacity));
    const skidding=handbrake&&!this.wheelie;
    let slip=0;
    if(touching)for(let pass=0;pass<2;pass++){
      const cd=cos(this.steer),sd=sin(this.steer);
      const f=(side-yaw*a)*cd+v*sd;
      let grip=mu0*front*dt*(pass?.6:1);
      let J=-f/(1+a*a*cd*cd/I);
      if(abs(J)>grip){J=sign(J)*grip*spec.slide;slip=Math.max(slip,abs(f)*.6)}
      side+=J*cd;v+=J*sd*.55;yaw-=a*J*cd/I;
      const r=side+yaw*b;
      grip=mu1*rear*dt*(pass?.6:1)*sqrt(1-.55*used*used)*(skidding?.36:1);
      J=-r/(1+b*b/I);
      if(abs(J)>grip){J=sign(J)*grip*(skidding?1:spec.slide);slip=Math.max(slip,abs(r))}
      side+=J;yaw+=b*J/I;
    }
    const slipped=touching?Math.max(slip,this.spin*.34,handbrake&&pace>.12?pace*.42:0,brakes>1&&pace>.35?pace*.2:0):0;
    this.skid=mix(this.skid,slipped,1-exp(-dt*(slipped>this.skid?26:9)));
    const forward=-s*this.vx-c*this.vz;
    this.vx+=c*(side-across)-s*(v-forward);this.vz+=-s*(side-across)-c*(v-forward);
    this.yawRate=yaw;
    if(touching){
      this.yawRate*=exp(-dt*(skidding?1.1:2.1));
      // Catch the tail before a slide turns into a spin.
      const beta=Math.atan2(side,Math.max(.05,abs(v)));
      const spare=abs(beta)-(skidding?1.05:.66);
      if(spare>0&&pace>.2)this.yawRate-=sign(beta)*Math.min(spare*26,9)*dt;
      if(pace<.12&&!throttle)this.yawRate*=exp(-dt*9);
    }
    this.fly(dt,accel,(side-before)/dt,touching);
    const moved=this.x,movedZ=this.z;
    this.travel(dt);
    const covered=hypot(this.x-moved,this.z-movedZ);
    if(abs(throttle)>.3&&touching&&covered<.018*dt&&!handbrake)this.stuck+=dt;
    else if(covered>.05*dt)this.stuck=0;
    if(this.stuck>.85&&!this.release())this.stuck=0;
    for(const w of wheels){
      const rate=skidding&&!w.front?0:v+(w.front?0:this.spin*1.1*sign(push||1));
      w.turn=(w.turn+rate*dt/Math.max(.012,spec.radius))%TAU;
      w.slip=w.contact?this.skid*(w.front?.55:1):0;
    }
  }
  // Springs, landings and time in the air.
  fly(dt,accel,lateral,touching){
    const {spec,wheels,controls}=this,count=wheels.length;
    const k=gravity/(count*spec.sag),omega=sqrt(gravity/spec.sag);
    const d=2*spec.damping*omega/count;
    this.settleWheels();
    const nose=sin(this.pitch),lean=spec.lean?0:sin(this.roll);
    let lift=0,tip=0,tilt=0,contacts=0,deepest=0;
    for(const w of wheels){
      const corner=this.y+w.ahead*nose+w.right*lean;
      const squash=Math.min(spec.travel*1.8,spec.sag+w.floor-corner);
      const rate=clamp((squash-w.last)/dt,-1.6,1.6);
      w.last=squash;
      let force=0;
      if(squash>0){
        force=k*squash+d*rate;
        const over=squash-spec.travel;
        if(over>0)force+=k*7*over+(rate>0?d*2.2*rate:0);
        force=Math.max(0,force);
        contacts++;
      }
      w.contact=squash>0;w.load=force;w.squash=squash;
      w.drop=clamp(squash-spec.sag,-spec.travel,spec.travel);
      lift+=force;tip+=force*sign(w.ahead);tilt+=force*sign(w.right);
      deepest=Math.max(deepest,spec.sag+w.floor-corner-spec.travel*1.45);
    }
    const arm=spec.base/2,half=spec.track/2;
    const falling=-this.vy;
    this.vy+=(lift-gravity)*dt;
    this.y+=this.vy*dt;
    if(deepest>0){
      // The bump stops. Never let the chassis pass through the floor.
      this.y+=deepest;
      if(this.vy<0)this.vy*=-.12;
    }
    const wheelies=spec.wheels===2||this.kind==='quad';
    const raise=wheelies&&!spec.hover&&controls.handbrake&&controls.lift&&controls.throttle>.2&&this.speed>.1&&contacts&&abs(controls.steer)<.7;
    if(raise){
      this.wheelie+=dt;
      const goal=.56+.07*sin(this.wheelie*3.1);
      this.pitchRate+=((goal-this.pitch)*58-this.pitchRate*13)*dt;
    }else{
      this.wheelie=0;
      if(contacts)this.pitchRate+=(tip/arm+accel*spec.height/(arm*arm)*.8)*dt;
    }
    if(contacts){
      if(half)this.rollRate+=(tilt/half+lateral*spec.height/(half*half)*.62)*dt;
      this.pitchRate*=exp(-dt*3.2);this.rollRate*=exp(-dt*3.6);
    }else{
      // Trail the nose along the arc. Tricks add a spin or a flip.
      const run=hypot(this.vx,this.vz);
      const trick=controls.trick;
      const goal=trick?this.pitch:clamp(Math.atan2(this.vy,Math.max(.3,run))*.62,-.6,.5);
      const flip=trick&&spec.wheels&&this.kind!=='cart'?-(controls.throttle||0)*6.2:0;
      this.pitchRate+=((goal-this.pitch)*13+(flip-this.pitchRate)*(trick?4.4:3.7))*dt;
      this.rollRate+=(-this.roll*9-this.rollRate*3.5)*dt;
      if(trick)this.yawRate+=(controls.steer*5.6-this.yawRate)*(1-exp(-dt*5));
      else this.yawRate+=(controls.steer*.9-this.yawRate)*(1-exp(-dt*2.2));
    }
    this.pitchRate=clamp(this.pitchRate,-8,8);this.rollRate=clamp(this.rollRate,-8,8);
    this.pitch+=this.pitchRate*dt;
    if(spec.lean){
      // A rider leans until the resultant points through the tyres.
      const goal=contacts?clamp(Math.atan(this.speed*this.yawRate/gravity*(spec.hover?1.25:1)),-spec.lean,spec.lean):controls.steer*.35;
      this.rollRate=0;
      this.roll=mix(this.roll,goal,1-exp(-dt*9.5));
    }else this.roll+=this.rollRate*dt;
    this.airborne(dt,contacts>0,falling);
  }
  airborne(dt,contact,falling){
    if(!contact){
      this.air+=dt;
      this.turned+=this.yawRate*dt;
      this.flipped+=this.pitchRate*dt;
      this.apex=Math.max(this.apex,this.y);
      this.grounded=this.air<.05;
      return;
    }
    if(this.air>.05){
      this.flight=this.air;
      this.landing=Math.max(this.landing,falling);
      // Come out of a flip on the wheels, or fall over and get back up.
      const lap=Math.round(this.pitch/TAU);
      this.pitch-=lap*TAU;
      if(cos(this.pitch)<.42){
        this.landing=Math.max(this.landing,2.2);
        this.pitch=clamp(this.pitch,-.5,.5);this.pitchRate=0;
      }
      this.yawRate*=.35;
    }
    this.air=0;
    this.grounded=true;
  }
  // Read and clear what happened since the last call.
  flightReport(out){
    out.air=this.flight;out.spin=this.turned;out.flip=this.flipped;out.landing=this.landing;
    if(this.flight||this.grounded&&!this.air)this.turned=this.flipped=this.apex=0;
    this.flight=this.landing=0;
    return out;
  }
  // The jet ski. A planing hull rides on the same waves as the ocean shader
  // and leaves the water whenever a crest falls away faster than it does.
  sail(dt){
    const {spec,controls}=this,s=sin(this.heading),c=cos(this.heading);
    this.sea+=controls.still?0:dt;
    const along=-s*this.vx-c*this.vz,across=c*this.vx-s*this.vz,pace=abs(along);
    const reach=.13,t=this.sea;
    const surface=(right,ahead)=>{
      const x=this.x+c*right-s*ahead,z=this.z-s*right-c*ahead;
      const h=this.incline(x,z);
      return h?Math.max(h,seaHeight(x,z,t)):seaHeight(x,z,t);
    };
    const bow=surface(0,reach),stern=surface(0,-reach),mid=surface(0,0);
    const port=surface(-.05,0),starboard=surface(.05,0);
    const level=Math.max(mid,(bow+stern)*.5);
    const plane=smooth((pace-.35)/1.1);
    const float=level+.004+.013*plane;
    const depth=float-this.y;
    const wet=depth>-.011;
    const {throttle,brake}=controls;
    const boost=controls.boost?1:.72;
    this.throttle=throttle;
    let v=along,side=across;
    if(wet){
      const push=throttle>0?spec.accel*throttle*boost:throttle<0?(along>.05?-spec.brake*-throttle:spec.accel*.5*throttle*clamp(1-pace/spec.reverse)):0;
      const drag=spec.accel*.95/(spec.top*spec.top);
      v+=(push-drag*v*pace-(throttle?.05:.24)*clamp(v*4,-1,1)-spec.brake*.7*brake*clamp(v*6,-1,1))*dt;
      // The hull bites when it leans into the turn, and skates when it does not.
      const bite=controls.handbrake?1.1:2.1+2.6*abs(this.roll)/spec.lean;
      side*=exp(-bite*dt);
      if(pace<spec.top*.96)v+=abs(across-side)*.4*sign(v||1);
      this.skid=mix(this.skid,abs(across),1-exp(-12*dt));
    }else this.skid*=exp(-5*dt);
    this.steer=mix(this.steer,controls.steer,1-exp(-dt*7.5));
    const authority=(.24+.76*clamp(abs(throttle)))*clamp(pace*2.1+.16)*(along<-.02?-1:1);
    const goal=this.steer*(controls.handbrake?3.1:2.25-.34*pace)*authority;
    if(wet)this.yawRate=mix(this.yawRate,goal,1-exp(-dt*5.4));
    else this.yawRate=mix(this.yawRate,controls.steer*(controls.trick?5.4:1.1),1-exp(-dt*3));
    const slope=(bow-stern)/(2*reach);
    const accel=(v-along)/dt;
    if(wet){
      // Buoyancy only pushes upwards, so the hull can take off from a crest.
      this.vy+=(-gravity+Math.max(0,gravity+depth*(depth>0?210:112)-this.vy*(depth>0?13:5)))*dt;
      if(depth>.05&&this.vy<slope*v)this.vy=mix(this.vy,slope*v,1-exp(-dt*22));
    }else this.vy-=gravity*dt;
    const falling=-this.vy;
    this.y+=this.vy*dt;
    if(this.y<level-.06){this.y=level-.06;this.vy=Math.max(this.vy,0)}
    const nose=wet?Math.atan(slope)*.86+.05*plane+clamp(accel*.1,-.09,.15):clamp(Math.atan2(this.vy,Math.max(.4,pace))*.7,-.5,.6);
    this.pitchRate+=((nose-this.pitch)*(wet?74:15)-this.pitchRate*(wet?12:5))*dt;
    this.pitch+=this.pitchRate*dt;
    const chop=wet?Math.atan((starboard-port)/.1)*.5:0;
    this.roll=mix(this.roll,clamp(this.steer*spec.lean*clamp(pace/1.1+.1),-spec.lean,spec.lean)+chop,1-exp(-dt*6.4));
    this.vx=-s*v+c*side;this.vz=-c*v-s*side;
    this.travel(dt);
    this.airborne(dt,wet,falling);
    if(!wet){
      // Kick off the crest a little harder than the swell alone would.
      if(this.wet&&this.vy>.12)this.vy*=1.34;
      this.grounded=false;
    }
    this.wet=wet;
  }
}

// Push two vehicles apart and share their momentum. Each one counts as two
// discs along its length. Returns the closing speed, or 0 without contact.
const discs=[[0,0],[0,0]];
export function collide(p,q){
  const reach=p.spec.half[1]+q.spec.half[1];
  const dx=p.x-q.x,dz=p.z-q.z;
  if(dx*dx+dz*dz>reach*reach||abs(p.y-q.y)>.13)return 0;
  let hit=0;
  for(const a of [-1,1])for(const b of [-1,1]){
    const [A,B]=discs,rp=p.spec.half[0]*1.06,rq=q.spec.half[0]*1.06;
    const u=a*(p.spec.half[1]-rp),v=b*(q.spec.half[1]-rq);
    A[0]=p.x-sin(p.heading)*u;A[1]=p.z-cos(p.heading)*u;
    B[0]=q.x-sin(q.heading)*v;B[1]=q.z-cos(q.heading)*v;
    let nx=A[0]-B[0],nz=A[1]-B[1];
    const d=hypot(nx,nz),over=rp+rq-d;
    if(over<=0||d<.0001)continue;
    nx/=d;nz/=d;
    const m=p.spec.mass,n=q.spec.mass,share=n/(m+n);
    const moved=p.nudge(nx*over*share,nz*over*share);
    if(!q.nudge(-nx*over*(moved?1-share:1),-nz*over*(moved?1-share:1))&&!moved)p.nudge(nx*over,nz*over);
    const vn=(p.vx-q.vx)*nx+(p.vz-q.vz)*nz;
    if(vn>=0)continue;
    const J=-1.25*vn/(1/m+1/n);
    p.vx+=J*nx/m;p.vz+=J*nz/m;q.vx-=J*nx/n;q.vz-=J*nz/n;
    const twist=(body,off,f)=>{
      const wx=-cos(body.heading)*off,wz=sin(body.heading)*off;
      body.yawRate=clamp(body.yawRate+f*(wx*nx+wz*nz)/body.inertia/body.spec.mass*.5,-6,6);
    };
    twist(p,u,J);twist(q,v,-J);
    hit=Math.max(hit,-vn);
  }
  return hit;
}
