// A falling person: eleven rigid parts held together by positional
// constraints and solved in many small steps, which stays stable at any
// frame rate. Every bind-pose joint rotation is the identity, so the parts
// map straight onto the bones of the travel rig.
import {T,clamp,random} from './model.js';
import {pivots} from './brawl-rig.js';

// Somewhat more than on Earth (1.226), which reads better at this pace.
export const gravity=1.7;
const pace=1/240,friction=.9;

// Bone, centre and half extents in body heights, share of the weight.
const parts=[
  [0,[0,.5,0],[.1,.07,.065],11],[1,[0,.665,0],[.115,.15,.07],30],[2,[0,.9,-.004],[.06,.085,.075],6],
  [3,[-.13,.67,0],[.04,.085,.04],3],[4,[-.131,.48,-.01],[.035,.12,.035],2.4],
  [9,[.13,.67,0],[.04,.085,.04],3],[10,[.131,.48,-.01],[.035,.12,.035],2.4],
  [6,[-.055,.393,0],[.05,.12,.05],9],[7,[-.055,.15,-.01],[.045,.13,.05],5],
  [12,[.055,.393,0],[.05,.12,.05],9],[13,[.055,.15,-.01],[.045,.13,.05],5]];
const N=parts.length;

// Parent, child and the ranges of bending forward (x), sideways (z, away
// from the body) and turning about the bone (y).
const joints=[
  [0,1,[-.95,.42],[-.42,.42],[-.55,.55]],
  [1,2,[-.62,.6],[-.5,.5],[-.85,.85]],
  [1,3,[-.85,2.7],[-.25,2.3],[-1,1]],[3,4,[.04,2.35],[-.05,.05],[-.3,.3]],
  [1,5,[-.85,2.7],[-.25,2.3],[-1,1]],[5,6,[.04,2.35],[-.05,.05],[-.3,.3]],
  [0,7,[-.42,1.95],[-.16,.75],[-.45,.45]],[7,8,[-2.3,-.04],[-.05,.05],[-.12,.12]],
  [0,9,[-.42,1.95],[-.16,.75],[-.45,.45]],[9,10,[-2.3,-.04],[-.05,.05],[-.12,.12]]
].map(([a,b,x,z,y])=>{
  const at=pivots[parts[b][0]],side=at.x<0?-1:1;
  return {a,b,x,z,y,side,at:[at.x,at.y,at.z]};
});

// Round contact points: part, position, radius.
const points=[
  [0,-.062,.49,.012,.058],[0,.062,.49,.012,.058],[0,0,.53,.02,.062],
  [1,-.07,.73,.01,.062],[1,.07,.73,.01,.062],[1,0,.68,-.022,.062],[1,-.055,.6,0,.062],[1,.055,.6,0,.062],
  [2,0,.93,.012,.066],[2,0,.9,-.042,.046],
  [3,-.131,.6,0,.03],[4,-.131,.42,-.016,.022],[4,-.131,.36,-.02,.018],
  [5,.131,.6,0,.03],[6,.131,.42,-.016,.022],[6,.131,.36,-.02,.018],
  [7,-.055,.285,-.006,.045],[8,-.055,.034,.03,.03],[8,-.055,.024,-.075,.021],
  [9,.055,.285,-.006,.045],[10,.055,.034,.03,.03],[10,.055,.024,-.075,.021]
];

// Shared registers for vector results.
let X=0,Y=0,Z=0;
function spin(q,i,x,y,z){
  const a=q[i],b=q[i+1],c=q[i+2],w=q[i+3];
  const u=2*(b*z-c*y),v=2*(c*x-a*z),t=2*(a*y-b*x);
  X=x+w*u+b*t-c*v;Y=y+w*v+c*u-a*t;Z=z+w*t+a*v-b*u;
}
function unspin(q,i,x,y,z){
  const a=-q[i],b=-q[i+1],c=-q[i+2],w=q[i+3];
  const u=2*(b*z-c*y),v=2*(c*x-a*z),t=2*(a*y-b*x);
  X=x+w*u+b*t-c*v;Y=y+w*v+c*u-a*t;Z=z+w*t+a*v-b*u;
}
const Rel=new T.Quaternion(),Want=new T.Quaternion(),Twist=new T.Quaternion(),Swing=new T.Quaternion();
const Qa=new T.Quaternion(),Qb=new T.Quaternion(),yawed=new T.Quaternion(),up=new T.Vector3(0,1,0),spot=new T.Vector3();
const relaxedHand=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.25);
const relaxedFoot=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-.42);

export class Ragdoll{
  constructor(field){
    this.field=field;
    this.x=new Float64Array(3*N);this.q=new Float64Array(4*N);
    this.px=new Float64Array(3*N);this.pq=new Float64Array(4*N);
    this.v=new Float64Array(3*N);this.w=new Float64Array(3*N);
    this.im=new Float64Array(N);this.ii=new Float64Array(3*N);
    this.local=new Float64Array(3*points.length);
    this.pins=new Float64Array(6*joints.length);
    this.ends=Array.from({length:4},()=>new T.Quaternion());
    this.active=false;
  }
  // matrices   bone matrices of the person at this moment
  // frame      {x,y,z,yaw,scale} of the figure
  // velocity   {x,y,z} before the blow
  // blow       {x,z,up,spin}: direction times speed, lift and turn
  start(matrices,frame,velocity,blow,seed=1){
    const {scale}=frame,rand=random(Math.floor(seed*7919)+17);
    this.scale=scale;
    yawed.setFromAxisAngle(up,frame.yaw);
    const speed=Math.hypot(blow.x,blow.z),dx=speed?blow.x/speed:0,dz=speed?blow.z/speed:0;
    // A blow turns the body over its feet. Every part starts with the
    // same rigid motion, so no joint has to absorb it.
    const lean=speed*1.25/scale,twist=blow.spin||0;
    for(let i=0;i<N;i++){
      const [bone,c,half,mass]=parts[i],k=3*i,o=4*i;
      Qa.setFromRotationMatrix(matrices[bone]).premultiply(yawed).normalize();
      this.q[o]=Qa.x;this.q[o+1]=Qa.y;this.q[o+2]=Qa.z;this.q[o+3]=Qa.w;
      spot.set(c[0],c[1],c[2]).applyMatrix4(matrices[bone]).applyQuaternion(yawed).multiplyScalar(scale);
      this.x[k]=frame.x+spot.x;this.x[k+1]=frame.y+spot.y;this.x[k+2]=frame.z+spot.z;
      const high=.2+1.25*spot.y/scale;
      this.v[k]=velocity.x+dx*speed*high+twist*spot.z;
      this.v[k+1]=(velocity.y||0)+(blow.up||0)-lean*(dx*spot.x+dz*spot.z);
      this.v[k+2]=velocity.z+dz*speed*high-twist*spot.x;
      this.w[k]=dz*lean+rand(-.5,.5);this.w[k+1]=twist+rand(-.5,.5);this.w[k+2]=-dx*lean+rand(-.5,.5);
      const m=mass/82;
      this.im[i]=1/m;
      // Thin limbs get some extra inertia. That keeps them from whirling.
      const [a,b,d]=half.map(h=>h*scale);
      this.ii[k]=1/(m*(b*b+d*d)*.55);this.ii[k+1]=1/(m*(a*a+d*d)*1.1);this.ii[k+2]=1/(m*(a*a+b*b)*.55);
    }
    for(let j=0;j<joints.length;j++){
      const {a,b,at}=joints[j],k=6*j;
      for(let e=0;e<3;e++){
        this.pins[k+e]=(at[e]-parts[a][1][e])*scale;
        this.pins[k+3+e]=(at[e]-parts[b][1][e])*scale;
      }
    }
    for(let j=0;j<points.length;j++){
      const p=points[j],c=parts[p[0]][1];
      for(let e=0;e<3;e++)this.local[3*j+e]=(p[e+1]-c[e])*scale;
    }
    // Hands and feet relax from where they were.
    for(let m=0;m<2;m++){
      Qa.setFromRotationMatrix(matrices[4+6*m]).conjugate();
      Qb.setFromRotationMatrix(matrices[5+6*m]);this.ends[m].multiplyQuaternions(Qa,Qb);
      Qa.setFromRotationMatrix(matrices[7+6*m]).conjugate();
      Qb.setFromRotationMatrix(matrices[8+6*m]);this.ends[2+m].multiplyQuaternions(Qa,Qb);
    }
    this.px.set(this.x);this.pq.set(this.q);
    this.age=this.quiet=this.left=0;
    this.asleep=false;this.active=true;
    this.touched=0;this.impact=0;
    const safe=this.field.valid(this.x[0],this.x[2])?null:this.field.nearest(this.x[0],this.x[2],1);
    this.homeX=safe?safe.x:this.x[0];this.homeZ=safe?safe.z:this.x[2];
    return this;
  }
  stop(){this.active=false;this.asleep=true}
  get down(){return this.touched>.05}
  // World position of the hips.
  hips(out){
    spin(this.q,0,0,.008*this.scale,0);
    out.x=this.x[0]+X;out.y=this.x[1]+Y;out.z=this.x[2]+Z;
    return out;
  }
  // Does the chest point at the sky, and which way do the feet lie?
  rest(){
    spin(this.q,4,0,0,-1);const face=Y,fx=X,fz=Z;
    let dx=this.x[6]-.5*(this.x[24]+this.x[30]),dz=this.x[8]-.5*(this.x[26]+this.x[32]);
    if(Math.hypot(dx,dz)<.05*this.scale){dx=face>0?-fx:fx;dz=face>0?-fz:fz}
    // Lying on the back the head is behind the person, otherwise in front.
    const back=face>=0;
    return {back,heading:back?Math.atan2(dx,dz):Math.atan2(-dx,-dz)};
  }
  // Add speed to somebody who is already falling.
  shove(x,z,lift=0){
    for(let i=0;i<N;i++){this.v[3*i]+=x;this.v[3*i+1]+=lift;this.v[3*i+2]+=z}
    this.asleep=false;this.quiet=0;this.age=Math.min(this.age,1);
  }
  step(dt){
    if(!this.active||this.asleep)return;
    this.left+=dt;
    let n=Math.floor(this.left/pace+1e-6);
    if(!n)return;
    this.left=Math.max(0,this.left-n*pace);
    n=Math.min(n,90);
    while(n--)this.advance(pace);
    this.age+=dt;
    let fast=0,turning=0;
    for(let i=0;i<N;i++){
      const k=3*i,s=Math.hypot(this.v[k],this.v[k+1],this.v[k+2]);
      fast=Math.max(fast,s);
      turning=Math.max(turning,Math.hypot(this.w[k],this.w[k+1],this.w[k+2]));
    }
    if(!Number.isFinite(fast+turning)){this.recover();return}
    this.quiet=fast<.026&&turning<.7?this.quiet+dt:0;
    if(this.quiet>.12||this.age>3.2)this.asleep=true;
  }
  // Numbers went wrong. Lay the person down where they last stood.
  recover(){
    this.q.fill(0);this.v.fill(0);this.w.fill(0);
    const y=this.field.floor(this.homeX,this.homeZ);
    for(let i=0;i<N;i++){
      const c=parts[i][1];
      this.q[4*i]=Math.SQRT1_2;this.q[4*i+3]=Math.SQRT1_2;
      this.x[3*i]=this.homeX+c[0]*this.scale;this.x[3*i+1]=y+(.075-c[2])*this.scale;
      this.x[3*i+2]=this.homeZ+(c[1]-.5)*this.scale;
    }
    this.asleep=true;
  }
  // Effective inverse mass of part i against a push n at the offset r.
  yields(i,rx,ry,rz,nx,ny,nz){
    unspin(this.q,4*i,ry*nz-rz*ny,rz*nx-rx*nz,rx*ny-ry*nx);
    const k=3*i,{ii}=this;
    return this.im[i]+X*X*ii[k]+Y*Y*ii[k+1]+Z*Z*ii[k+2];
  }
  // Move part i by the impulse p at the offset r.
  push(i,rx,ry,rz,px,py,pz){
    const k=3*i,{x,im}=this;
    x[k]+=px*im[i];x[k+1]+=py*im[i];x[k+2]+=pz*im[i];
    this.twist(i,ry*pz-rz*py,rz*px-rx*pz,rx*py-ry*px);
  }
  twist(i,tx,ty,tz){
    const o=4*i,k=3*i,{q,ii}=this;
    unspin(q,o,tx,ty,tz);
    spin(q,o,X*ii[k],Y*ii[k+1],Z*ii[k+2]);
    this.rotate(i,X,Y,Z,.5);
  }
  rotate(i,x,y,z,half){
    // Bound a single correction. One step never turns a part far.
    const o=4*i,{q}=this,size=Math.hypot(x,y,z)*half,f=size>.3?half*.3/size:half;
    x*=f;y*=f;z*=f;
    const a=q[o],b=q[o+1],c=q[o+2],w=q[o+3];
    q[o]=a+x*w+y*c-z*b;q[o+1]=b+y*w+z*a-x*c;q[o+2]=c+z*w+x*b-y*a;q[o+3]=w-x*a-y*b-z*c;
    const inv=1/Math.hypot(q[o],q[o+1],q[o+2],q[o+3]);
    q[o]*=inv;q[o+1]*=inv;q[o+2]*=inv;q[o+3]*=inv;
  }
  pin(j){
    const {a,b}=joints[j],k=6*j,{x,q,pins}=this;
    spin(q,4*a,pins[k],pins[k+1],pins[k+2]);const ax=X,ay=Y,az=Z;
    spin(q,4*b,pins[k+3],pins[k+4],pins[k+5]);const bx=X,by=Y,bz=Z;
    let cx=x[3*b]+bx-x[3*a]-ax,cy=x[3*b+1]+by-x[3*a+1]-ay,cz=x[3*b+2]+bz-x[3*a+2]-az;
    const d=Math.hypot(cx,cy,cz);
    if(d<1e-9)return;
    cx/=d;cy/=d;cz/=d;
    const f=d/(this.yields(a,ax,ay,az,cx,cy,cz)+this.yields(b,bx,by,bz,cx,cy,cz));
    this.push(a,ax,ay,az,cx*f,cy*f,cz*f);
    this.push(b,bx,by,bz,-cx*f,-cy*f,-cz*f);
  }
  limit(j){
    const {a,b,x:[x0,x1],y:[y0,y1],z:[z0,z1],side}=joints[j],{q}=this;
    Qa.set(q[4*a],q[4*a+1],q[4*a+2],q[4*a+3]);
    Qb.set(q[4*b],q[4*b+1],q[4*b+2],q[4*b+3]);
    Rel.copy(Qa).conjugate().multiply(Qb);
    if(Rel.w<0)Rel.set(-Rel.x,-Rel.y,-Rel.z,-Rel.w);
    const flat=Math.hypot(Rel.y,Rel.w);
    if(flat<1e-6)return;
    // Separate the turn about the bone from the swing of the bone.
    Twist.set(0,Rel.y/flat,0,Rel.w/flat);
    const turn=2*Math.atan2(Twist.y,Twist.w);
    Swing.copy(Rel).multiply(Qb.copy(Twist).conjugate());
    const s=Math.hypot(Swing.x,Swing.z),angle=2*Math.atan2(s,Swing.w),f=s>1e-7?angle/s:2;
    const sx=Swing.x*f,sz=Swing.z*f*side;
    const tx=clamp(sx,x0,x1),tz=clamp(sz,z0,z1),ty=clamp(turn,y0,y1);
    if(tx===sx&&tz===sz&&ty===turn)return;
    const size=Math.hypot(tx,tz),h=size>1e-7?Math.sin(size/2)/size:.5;
    Want.set(tx*h,0,tz*side*h,Math.cos(size/2)).multiply(Twist.set(0,Math.sin(ty/2),0,Math.cos(ty/2)));
    Want.multiply(Rel.conjugate());
    if(Want.w<0)Want.set(-Want.x,-Want.y,-Want.z,-Want.w);
    spin(q,4*a,Want.x*2,Want.y*2,Want.z*2);
    let x=X,y=Y,z=Z;
    const d=Math.hypot(x,y,z);
    if(d<1e-7)return;
    x/=d;y/=d;z/=d;
    const ka=3*a,kb=3*b,{ii}=this;
    unspin(q,4*a,x,y,z);const wa=X*X*ii[ka]+Y*Y*ii[ka+1]+Z*Z*ii[ka+2];
    unspin(q,4*b,x,y,z);const wb=X*X*ii[kb]+Y*Y*ii[kb+1]+Z*Z*ii[kb+2];
    const p=.62*d/(wa+wb);
    this.twist(a,-x*p,-y*p,-z*p);
    this.twist(b,x*p,y*p,z*p);
  }
  // Ground, steps, walls and the edge of the island.
  touch(j){
    const [i,,,,radius]=points[j],r=radius*this.scale,k=3*i,l=3*j,{x,q,px,pq,local,field}=this;
    spin(q,4*i,local[l],local[l+1],local[l+2]);const rx=X,ry=Y,rz=Z;
    const wx=x[k]+rx,wy=x[k+1]+ry,wz=x[k+2]+rz;
    spin(pq,4*i,local[l],local[l+1],local[l+2]);
    const mx=wx-px[k]-X,my=wy-px[k+1]-Y,mz=wz-px[k+2]-Z;
    const top=field.top(wx,wz),depth=top+r-wy;
    if(depth<=0)return;
    const span=.09*this.scale;
    if(depth>r+span){
      // Too deep for a step: this is the side of something. Undo the move
      // and lean back towards the middle of the body.
      const ex=x[0]-wx,ez=x[2]-wz,e=Math.hypot(ex,ez)||1,back=.0012;
      const cx=-mx+back*ex/e,cz=-mz+back*ez/e,d=Math.hypot(cx,cz);
      if(d>1e-9){
        const nx=cx/d,nz=cz/d,f=d/this.yields(i,rx,0,rz,nx,0,nz);
        this.push(i,rx,0,rz,nx*f,0,nz*f);
      }
      return;
    }
    const bite=Math.min(depth,.02),f=bite/this.yields(i,rx,ry,rz,0,1,0);
    this.push(i,rx,ry,rz,0,f,0);
    this.impact=Math.max(this.impact,-my/pace);
    this.contact=true;
    const d=Math.hypot(mx,mz);
    if(d>1e-9){
      const nx=mx/d,nz=mz/d,g=Math.min(d/this.yields(i,rx,ry,rz,nx,0,nz),friction*f);
      this.push(i,rx,ry,rz,-nx*g,0,-nz*g);
    }
  }
  // Keep the hips where a person could stand up again.
  confine(){
    const {x,field}=this;
    let dx=0,dy=0,dz=0;
    if(field.valid(x[0],x[2])&&field.floor(x[0],x[2])<x[1]+.12*this.scale){this.homeX=x[0];this.homeZ=x[2]}
    else{
      dx=clamp(this.homeX-x[0],-.013,.013);dz=clamp(this.homeZ-x[2],-.013,.013);
    }
    const low=field.floor(this.homeX,this.homeZ)+.03*this.scale-x[1];
    if(low>0)dy=Math.min(low,.004);
    // Move every part along, so the joints do not feel a wall.
    if(dx||dy||dz)for(let i=0;i<N;i++){x[3*i]+=dx;x[3*i+1]+=dy;x[3*i+2]+=dz}
  }
  advance(h){
    const {x,q,px,pq,v,w}=this;
    px.set(x);pq.set(q);
    for(let i=0;i<N;i++){
      const k=3*i;
      v[k+1]-=gravity*h;
      x[k]+=v[k]*h;x[k+1]+=v[k+1]*h;x[k+2]+=v[k+2]*h;
      this.rotate(i,w[k],w[k+1],w[k+2],.5*h);
    }
    // Go limp first, then come to rest.
    const tired=Math.max(0,this.age-.95);
    this.contact=false;
    for(let j=0;j<joints.length;j++){this.limit(j);this.pin(j)}
    for(let j=0;j<points.length;j++)this.touch(j);
    this.confine();
    if(this.contact)this.touched+=h;
    const air=1-.35*h,calm=1-(this.contact?1+5*tired:.35)*h;
    for(let i=0;i<N;i++){
      const k=3*i,o=4*i;
      let vx=(x[k]-px[k])/h,vy=(x[k+1]-px[k+1])/h,vz=(x[k+2]-px[k+2])/h;
      const s=Math.hypot(vx,vy,vz),m=s>3?3/s:1;
      v[k]=vx*m*air;v[k+1]=vy*m*air;v[k+2]=vz*m*air;
      // Rotation from the previous to the new orientation.
      const a=-pq[o],b=-pq[o+1],c=-pq[o+2],d=pq[o+3],e=q[o],f=q[o+1],g=q[o+2],r=q[o+3];
      const sign=r*d-e*a-f*b-g*c<0?-2/h:2/h;
      vx=sign*(r*a+e*d+f*c-g*b);vy=sign*(r*b-e*c+f*d+g*a);vz=sign*(r*c+e*b-f*a+g*d);
      const turn=Math.hypot(vx,vy,vz),n=turn>34?34/turn:1;
      w[k]=vx*n*calm;w[k+1]=vy*n*calm;w[k+2]=vz*n*calm;
    }
    // Muscles resist. Without this the limbs flap like cloth.
    const share=Math.min(1,(3.4+14*tired)*h);
    for(let j=0;j<joints.length;j++){
      const {a,b}=joints[j],ka=3*a,kb=3*b,f=share*this.im[a]/(this.im[a]+this.im[b]),g=share-f;
      for(let e=0;e<3;e++){
        const d=w[kb+e]-w[ka+e];
        w[ka+e]+=d*f;w[kb+e]-=d*g;
      }
    }
  }
  // Joint rotations for the rig, relative to a figure at x,y,z.
  pose(out,x,y,z,yaw,scale){
    const {q}=this;
    yawed.setFromAxisAngle(up,-yaw);
    for(let i=0;i<N;i++)out.world[parts[i][0]].set(q[4*i],q[4*i+1],q[4*i+2],q[4*i+3]).premultiply(yawed);
    for(let i=0;i<N;i++){
      const bone=parts[i][0],parent=i?parts[joints[i-1].a][0]:-1;
      if(parent<0)out.local[bone].copy(out.world[bone]);
      else out.local[bone].copy(out.world[parent]).conjugate().multiply(out.world[bone]);
    }
    const f=clamp(this.age*2.4);
    for(let m=0;m<2;m++){
      out.local[5+6*m].copy(this.ends[m]).slerp(relaxedHand,f);
      out.local[8+6*m].copy(this.ends[2+m]).slerp(relaxedFoot,f*.8);
    }
    out.local[15].identity();
    this.hips(spot);
    spot.x-=x;spot.y-=y;spot.z-=z;
    out.hip.copy(spot.applyQuaternion(yawed)).multiplyScalar(1/scale);
    return out;
  }
  // Lowest point of the body above the ground under it. Negative is below.
  clearance(){
    let low=Infinity;
    for(let j=0;j<points.length;j++){
      const [i,,,,r]=points[j],k=3*i;
      spin(this.q,4*i,this.local[3*j],this.local[3*j+1],this.local[3*j+2]);
      const px=this.x[k]+X,py=this.x[k+1]+Y,pz=this.x[k+2]+Z;
      low=Math.min(low,py-r*this.scale-this.field.floor(px,pz));
    }
    return low;
  }
  // The largest gap in any joint, in body heights.
  slack(){
    let most=0;
    for(let j=0;j<joints.length;j++){
      const {a,b}=joints[j],k=6*j;
      spin(this.q,4*a,this.pins[k],this.pins[k+1],this.pins[k+2]);
      const ax=this.x[3*a]+X,ay=this.x[3*a+1]+Y,az=this.x[3*a+2]+Z;
      spin(this.q,4*b,this.pins[k+3],this.pins[k+4],this.pins[k+5]);
      most=Math.max(most,Math.hypot(this.x[3*b]+X-ax,this.x[3*b+1]+Y-ay,this.x[3*b+2]+Z-az));
    }
    return most/this.scale;
  }
}
