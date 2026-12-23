// Water in flight. A jet is a chain of parcels that each keep their own
// speed, so it arcs, bends when the nozzle swings, and runs along a wall.
// Everything lives in typed arrays that are reused.
import {clamp,cos,sin} from './model.js';

// 9.81 m/s² in units of 8 m.
export const gravity=1.226;
const slots=18,capacity=96,step=.021;
const free=0,flying=1,landed=2;

// Height reached at a horizontal distance, with drag proportional to speed.
// Uses the same exponential as the integrator, so the marker never lies.
function heightAt(speed,drag,tilt,d){
  const vh=speed*cos(tilt),q=1-d*drag/vh;
  if(q<=.012)return -Infinity;
  const time=-Math.log(q)/drag;
  return (speed*sin(tilt)+gravity/drag)*(1-q)/drag-gravity*time/drag;
}
// The lower of the two arcs that pass through a point d away and dy above
// the nozzle. Out of reach, it returns the angle that comes closest.
export function elevation(speed,drag,d,dy){
  if(d<.02)return clamp(Math.atan2(dy,Math.max(d,.001)),-1.35,1.35);
  let tilt=Math.atan2(dy,d),best=tilt,miss=Infinity;
  for(let i=0;i<9;i++){
    const error=dy-heightAt(speed,drag,tilt,d);
    if(Math.abs(error)<miss){miss=Math.abs(error);best=tilt}
    if(miss<.0015)break;
    if(!Number.isFinite(error)){tilt=clamp(tilt*.5+.31,-1.2,.66);continue}
    tilt=clamp(tilt+Math.atan2(error*.92,d),-1.35,.66);
  }
  const far=Math.atan2(dy,d);
  return miss<.03?best:clamp(Math.max(far,.58),-1.35,.95);
}

// Everyone who can get wet. Guests are kept in a small hash grid that is
// refreshed a few times a second. Puppets and the player are read live.
const cell=.125,buckets=1024,most=1400;
const bucket=(i,k)=>(Math.imul(i,73856093)^Math.imul(k,19349663))&(buckets-1);
export class Targets{
  constructor(world){
    this.world=world;
    this.guests=[];this.people=[];
    this.first=new Int32Array(buckets).fill(-1);
    this.next=new Int32Array(most);
    this.x=this.z=1e9;this.radius=0;this.age=9;
  }
  // Look up the crowd around a point again if it is old or has moved on.
  survey(x,z,radius,dt){
    this.age+=dt;
    if(this.age<.3&&Math.hypot(x-this.x,z-this.z)<.22&&radius<=this.radius+.01)return;
    this.x=x;this.z=z;this.radius=radius;this.age=0;
    this.first.fill(-1);
    const list=this.world.guests?.around?.(x,z,radius,null,this.guests);
    if(!list){this.guests.length=0;return}
    if(list!==this.guests)this.guests=list;
    for(let n=0;n<Math.min(most,list.length);n++){
      const g=list[n],b=bucket(Math.floor(g.x/cell),Math.floor(g.z/cell));
      this.next[n]=this.first[b];this.first[b]=n;
    }
  }
  drop(id){
    const g=this.guests.find(g=>g.id===id);
    if(g)g.gone=true;
  }
  refresh(){
    this.people.length=0;
    for(const p of this.world.puppets.list)this.people.push(p);
  }
  // Who is at this point? Ignores the person holding the nozzle.
  at(x,y,z,owner,grow=0){
    const j=this.world.journey,r=.041+grow;
    if(owner!==j&&(j.mode==='walk'||j.mode==='ride')){
      const dx=x-j.x,dz=z-j.z,feet=j.y+j.air;
      if(dx*dx+dz*dz<r*r&&y>feet-grow&&y<feet+.222+grow)return j;
    }
    for(let i=0;i<this.people.length;i++){
      const p=this.people[i];
      if(p===owner||!p.visible)continue;
      const dx=x-p.x,dz=z-p.z,feet=p.y+p.lift,tall=p.look.height;
      if(dx*dx+dz*dz<r*r&&y>feet-grow&&y<feet+tall+grow)return p;
    }
    if(!this.guests.length)return null;
    const i0=Math.floor((x-r)/cell),i1=Math.floor((x+r)/cell);
    const k0=Math.floor((z-r)/cell),k1=Math.floor((z+r)/cell);
    for(let i=i0;i<=i1;i++)for(let k=k0;k<=k1;k++){
      for(let n=this.first[bucket(i,k)];n>=0;n=this.next[n]){
        const g=this.guests[n];
        if(!g||g.gone)continue;
        const dx=x-g.x,dz=z-g.z;
        if(dx*dx+dz*dz<r*r&&y>g.y-grow&&y<g.y+g.height+grow)return g;
      }
    }
    return null;
  }
  // The person nearest to a line from the eye. Used for the marker and for
  // the gentle pull on pads and touch screens.
  along(ox,oy,oz,dx,dy,dz,near,far,cone,owner){
    let best=null,score=cone;
    const test=(p,feet,tall)=>{
      const X=p.x-ox,Y=feet+tall*.62-oy,Z=p.z-oz,t=X*dx+Y*dy+Z*dz;
      if(t<near||t>far)return;
      const ex=X-t*dx,ey=Math.max(0,Math.abs(Y-t*dy)-tall*.36),ez=Z-t*dz;
      const off=Math.sqrt(ex*ex+ey*ey+ez*ez);
      const angle=Math.max(0,off-.03)/t+t*.004;
      if(angle<score){score=angle;best=p}
    };
    for(const p of this.people)if(p!==owner&&p.visible&&!p.ally)test(p,p.y+p.lift,p.look.height);
    for(let i=0;i<Math.min(most,this.guests.length);i++)if(!this.guests[i].gone)test(this.guests[i],this.guests[i].y,this.guests[i].height);
    return best;
  }
}

export class Streams{
  constructor(field,targets){
    this.field=field;this.targets=targets;
    const n=slots*capacity,f=()=>new Float32Array(n);
    this.x=f();this.y=f();this.z=f();
    this.vx=f();this.vy=f();this.vz=f();
    this.age=f();this.life=f();this.load=f();this.mark=f();
    this.state=new Uint8Array(n);this.joined=new Uint8Array(n);
    this.lanes=Array.from({length:slots},(_,index)=>({index,first:0,count:0,owner:null,key:null,
      drag:.3,radius:.003,tint:null,glow:0,foam:0,travel:0,on:false,mx:0,my:0,mz:0,shared:null}));
    this.capacity=capacity;
    this.active=0;
    this.contact={x:0,y:0,z:0,vx:0,vy:0,vz:0,nx:0,ny:1,nz:0,kind:'ground',target:null,load:0,lane:null};
  }
  // One lane per nozzle. It stays with its owner until the last drop lands.
  lane(owner,key){
    let spare=null;
    for(const l of this.lanes){
      if(l.owner===owner&&l.key===key)return l;
      if(!spare&&!l.owner)spare=l;
    }
    if(!spare)return null;
    spare.owner=owner;spare.key=key;
    spare.first=spare.count=0;spare.travel=0;spare.on=false;
    return spare;
  }
  slot(lane,i){return lane.index*capacity+(lane.first+i)%capacity}
  emit(lane,x,y,z,vx,vy,vz,life,load,joined,early=0){
    if(lane.count===capacity){
      this.state[this.slot(lane,0)]=free;
      lane.first=(lane.first+1)%capacity;lane.count--;
    }
    const n=this.slot(lane,lane.count++);
    this.x[n]=x;this.y[n]=y;this.z[n]=z;
    this.vx[n]=vx;this.vy[n]=vy;this.vz[n]=vz;
    this.age[n]=0;this.life[n]=life;this.load[n]=load;
    this.state[n]=flying;this.joined[n]=joined?1:0;
    lane.travel+=Math.hypot(vx,vy,vz)*.02;
    this.mark[n]=lane.travel;
    if(early>0)this.advance(lane,n,early,null);
  }
  // hit(contact) is called when a parcel reaches a person, the ground, a
  // wall or the sea.
  update(dt,hit){
    this.active=0;
    for(const lane of this.lanes){
      if(!lane.owner)continue;
      const steps=Math.ceil(dt/step);
      for(let i=0;i<lane.count;i++){
        const n=this.slot(lane,i);
        if(this.state[n]===landed){this.age[n]+=dt;if(this.age[n]>.05)this.state[n]=free}
        else if(this.state[n]===flying)for(let k=0;k<steps&&this.state[n]===flying;k++)this.advance(lane,n,dt/steps,hit);
      }
      while(lane.count&&this.state[this.slot(lane,0)]===free){lane.first=(lane.first+1)%capacity;lane.count--}
      this.active+=lane.count;
      if(!lane.count&&!lane.on)lane.owner=lane.key=null;
    }
  }
  advance(lane,n,h,hit){
    const {field}=this,k=lane.drag,e=Math.exp(-k*h),f=(1-e)/k,fall=gravity/k;
    const x=this.x[n],y=this.y[n],z=this.z[n];
    const X=x+this.vx[n]*f,Z=z+this.vz[n]*f,Y=y+(this.vy[n]+fall)*f-fall*h;
    this.vx[n]*=e;this.vz[n]*=e;this.vy[n]=(this.vy[n]+fall)*e-fall;
    this.age[n]+=h;
    if(!hit){this.x[n]=X;this.y[n]=Y;this.z[n]=Z;return}
    // Half steps keep a fast jet from passing through a thin person.
    for(let j=1;j<=2;j++){
      const u=j/2,px=x+(X-x)*u,py=y+(Y-y)*u,pz=z+(Z-z)*u;
      const target=this.age[n]>.02?this.targets.at(px,py,pz,lane.owner):null;
      if(target)return this.land(lane,n,px,py,pz,'person',target,hit);
      const top=field.top(px,pz);
      if(top>0){
        if(py<=top){
          const floor=field.floor(px,pz);
          const back=u-.5,bx=x+(X-x)*back,by=y+(Y-y)*back,bz=z+(Z-z)*back;
          if(py<=floor+.012)return this.land(lane,n,px,floor,pz,'ground',null,hit);
          if(field.top(bx,bz)<by-.0001&&top-by<.02)return this.land(lane,n,px,top,pz,'ground',null,hit);
          return this.land(lane,n,bx,by,bz,'wall',null,hit);
        }
      }else if(py<=.02)return this.land(lane,n,px,.02,pz,'sea',null,hit);
    }
    this.x[n]=X;this.y[n]=Y;this.z[n]=Z;
    if(this.age[n]>this.life[n])this.state[n]=free;
  }
  land(lane,n,x,y,z,kind,target,hit){
    const c=this.contact;
    c.x=x;c.y=y;c.z=z;c.vx=this.vx[n];c.vy=this.vy[n];c.vz=this.vz[n];
    c.kind=kind;c.target=target;c.load=this.load[n];c.lane=lane;c.age=this.age[n];
    if(kind==='wall')normal(this.field,x,y,z,c);
    else{c.nx=c.nz=0;c.ny=1}
    this.x[n]=x;this.y[n]=y;this.z[n]=z;
    this.state[n]=landed;this.age[n]=0;
    hit(c);
  }
  clear(owner=null){
    for(const l of this.lanes)if(!owner||l.owner===owner){
      for(let i=0;i<l.count;i++)this.state[this.slot(l,i)]=free;
      l.count=0;l.owner=l.key=null;l.on=false;
    }
  }
}
// Which way a wall faces, from the solid cells around the point.
export function normal(field,x,y,z,out){
  let nx=0,nz=0;
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,c=cos(a),s=sin(a);
    for(const r of [.03,.06])if(field.top(x+c*r,z+s*r)>y){nx-=c;nz-=s}
  }
  const l=Math.hypot(nx,nz);
  out.nx=l>.1?nx/l:0;out.nz=l>.1?nz/l:0;out.ny=l>.1?0:1;
  return out;
}
// Follow one parcel to where it lands, without side effects.
export function predict(field,targets,owner,x,y,z,vx,vy,vz,drag,out,life=3,path=null){
  const h=.022,e=Math.exp(-drag*h),f=(1-e)/drag,fall=gravity/drag;
  out.target=null;out.kind='air';out.nx=out.nz=0;out.ny=1;
  let count=0;
  for(let t=0;t<life;t+=h){
    const px=x,py=y,pz=z;
    x+=vx*f;z+=vz*f;y+=(vy+fall)*f-fall*h;
    vx*=e;vz*=e;vy=(vy+fall)*e-fall;
    if(path&&count<path.length/3&&(t/h|0)%3===2){path[count*3]=x;path[count*3+1]=y;path[count*3+2]=z;count++}
    out.x=x;out.y=y;out.z=z;
    const target=t>.02?targets?.at(x,y,z,owner):null;
    if(target){out.kind='person';out.target=target;break}
    const top=field.top(x,z);
    if(top>0&&y<=top){
      const floor=field.floor(x,z);
      if(y<=floor+.012||top-py<.02){out.y=y<=floor+.012?floor:top;out.kind='ground'}
      else{out.x=px;out.y=py;out.z=pz;out.kind='wall';normal(field,px,py,pz,out)}
      break;
    }
    if(top===0&&y<=.02){out.y=.02;out.kind='sea';break}
  }
  out.dots=count;
  return out;
}
