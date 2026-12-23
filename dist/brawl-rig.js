// The 16-bone travel rig as joint rotations. Fighting poses are written as
// goals (where the fists, feet and hips are), solved here with two-bone
// limbs, and mixed with whatever pose the rig already has.
import {T,clamp,sin,cos} from './model.js';

// Bind-space joint of each bone and its parent. Rotations are relative to
// the parent, so the bind pose is the identity everywhere.
export const parents=[-1,0,1,1,3,4,0,6,7,1,9,10,0,12,13,1];
export const pivots=[[0,.508,0],[0,.503,0],[0,.819,0],
  [-.129,.749,0],[-.131,.59,0],[-.131,.419,-.017],[-.055,.508,0],[-.055,.278,0],[-.055,.052,0],
  [.129,.749,0],[.131,.59,0],[.131,.419,-.017],[.055,.508,0],[.055,.278,0],[.055,.052,0],
  [-.006,.663,.092]].map(p=>new T.Vector3(...p));
export const bones=16;

// One number per channel, so that a keyframe is a plain array. Hands are
// wrist goals in bind coordinates. Their frame is the chest (0) or the
// ground under the person (1). Feet are ankle goals from the ground.
const names=['hx','hy','hz','hp','hw','hr','cp','cw','cr','np','nw','nr',
  'lx','ly','lz','lf','le','lt','lb','rx','ry','rz','rf','re','rt','rb',
  'ax','ay','az','ap','aw','bx','by','bz','bp','bw','plant','look','grip','bob'];
export const channel=Object.fromEntries(names.map((n,i)=>[n,i]));
export const channels=names.length;
const C=channel;
export function pose(base,changes={}){
  const out=Float32Array.from(base||new Float32Array(channels));
  for(const [name,value] of Object.entries(changes)){
    if(!(name in C))throw Error('Unknown pose channel '+name);
    out[C[name]]=value;
  }
  return out;
}
export function blend(out,a,b,f){
  for(let i=0;i<channels;i++)out[i]=a[i]+(b[i]-a[i])*f;
  return out;
}
// Swap left and right, for southpaws and for hits from the other side.
export function mirror(a,out=new Float32Array(channels)){
  const l=C.lx,r=C.rx,f=C.ax,g=C.bx;
  for(let i=0;i<l;i++)out[i]=a[i];
  for(const i of [C.hx,C.hw,C.hr,C.cw,C.cr,C.nw,C.nr])out[i]=-a[i];
  for(let i=0;i<7;i++){
    const p=a[l+i],q=a[r+i],s=i?1:-1;
    out[l+i]=s*q;out[r+i]=s*p;
  }
  for(let i=0;i<5;i++){
    const p=a[f+i],q=a[g+i],s=i===0||i===4?-1:1;
    out[f+i]=s*q;out[g+i]=s*p;
  }
  for(let i=C.plant;i<channels;i++)out[i]=a[i];
  return out;
}

const vector=(...p)=>new T.Vector3(...p);
const euler=new T.Euler(),quat=new T.Quaternion();
const V=vector(),W=vector(),P=vector(),Q=vector(),goal=vector(),axis=vector(),hinge=vector();
const upperDir=vector(),lowerDir=vector(),third=vector();
const basisMatrix=new T.Matrix4();
export const turn=(out,x,y,z)=>out.setFromEuler(euler.set(x,y,z,'YXZ'));

// Rotation that carries bind-space down to `down` and right to `right`.
function basis(out,down,right){
  third.crossVectors(down,right).normalize();
  right.crossVectors(third,down).normalize();
  // Columns are the images of x, y and z. y is the opposite of down.
  basisMatrix.set(right.x,-down.x,third.x,0,right.y,-down.y,third.y,0,right.z,-down.z,third.z,0,0,0,0,1);
  return out.setFromRotationMatrix(basisMatrix);
}
// The forearm leans forward by a few degrees in the bind pose.
const foreBind=Math.atan2(.017,.171),foreFix=new T.Quaternion().setFromAxisAngle(vector(1,0,0),-foreBind);
const upperArm=.15901,lowerArm=.17184,thigh=.23,shin=.226;

// Directions of both segments so that a limb of length a+b meets `goal`
// (relative to its root), bending towards `pole`.
function limb(a,b,pole){
  let d=goal.length();
  const reach=clamp(d,Math.abs(a-b)+.004,a+b-.0006);
  axis.copy(goal).multiplyScalar(1/Math.max(d,1e-5));
  const along=(a*a-b*b+reach*reach)/(2*reach),side=Math.sqrt(Math.max(0,a*a-along*along));
  pole.addScaledVector(axis,-pole.dot(axis));
  if(pole.lengthSq()<1e-8)pole.set(axis.y,-axis.x,.01);
  pole.normalize();
  upperDir.copy(axis).multiplyScalar(along).addScaledVector(pole,side).normalize();
  lowerDir.copy(axis).multiplyScalar(reach).addScaledVector(upperDir,-a).normalize();
}

export class Pose{
  constructor(){
    this.hip=vector(0,.508,0);
    this.local=Array.from({length:bones},()=>new T.Quaternion());
    this.world=Array.from({length:bones},()=>new T.Quaternion());
    this.at=Array.from({length:bones},()=>vector());
  }
  copy(p){
    this.hip.copy(p.hip);
    for(let i=0;i<bones;i++)this.local[i].copy(p.local[i]);
    return this;
  }
  // Take the joint rotations out of a set of bone matrices.
  read(matrices){
    this.hip.copy(pivots[0]).applyMatrix4(matrices[0]);
    for(let i=0;i<bones;i++){
      this.world[i].setFromRotationMatrix(matrices[i]);
      const p=parents[i];
      if(p<0)this.local[i].copy(this.world[i]);
      else this.local[i].copy(this.world[p]).conjugate().multiply(this.world[i]);
    }
    return this;
  }
  // Rebuild world rotations and joint positions from the local rotations.
  chain(){
    for(let i=0;i<bones;i++){
      const p=parents[i];
      if(p<0){this.world[0].copy(this.local[0]);this.at[0].copy(this.hip);continue}
      this.world[i].copy(this.world[p]).multiply(this.local[i]);
      this.at[i].subVectors(pivots[i],pivots[p]).applyQuaternion(this.world[p]).add(this.at[p]);
    }
    return this;
  }
  write(matrices){
    this.chain();
    for(let i=0;i<bones;i++){
      matrices[i].makeRotationFromQuaternion(this.world[i]);
      V.copy(pivots[i]).applyQuaternion(this.world[i]);
      W.subVectors(this.at[i],V);
      matrices[i].setPosition(W);
    }
  }
  // Move towards another pose. Bones 3 to 5 and 9 to 11, the chest and the
  // head follow `upper`, the hips and legs follow `lower`.
  toward(p,upper,lower=upper){
    this.hip.lerp(p.hip,lower);
    for(let i=0;i<bones;i++){
      const f=i===0||i>=6&&i<=8||i>=12&&i<=14?lower:upper;
      if(f>=1)this.local[i].copy(p.local[i]);
      else if(f>0)this.local[i].slerp(p.local[i],f);
    }
    return this;
  }
  // Solve a channel pose. `feet` optionally holds two ankle goals in the
  // person's own frame ({x,y,z,yaw,pitch}) used by the share `plant`.
  solve(c,feet=null,first=false){
    const {hip,local,world,at}=this;
    const plant=feet?c[C.plant]:0;
    hip.set(c[C.hx],.508+c[C.hy]+c[C.bob],c[C.hz]);
    turn(world[0],c[C.hp],c[C.hw],c[C.hr]);
    // Lower the hips until both shoes can stay where they are.
    for(let m=0;m<2;m++){
      const o=m?C.bx:C.ax,s=m?1:-1,foot=feet?.[m];
      const spot=this.at[8+6*m];
      spot.set(c[o]+s*.055,c[o+1]+.052,c[o+2]);
      if(foot){
        // A planted shoe keeps its place. The channels lift or turn it there.
        V.set(foot.x,foot.y+.052+c[o+1],foot.z);
        spot.lerp(V,plant);
      }
      P.set(s*.055,0,0).applyQuaternion(world[0]).add(hip);
      const flat=(P.x-spot.x)**2+(P.z-spot.z)**2,span=thigh+shin-.002;
      const most=Math.sqrt(Math.max(.0004,span*span-flat));
      if(P.y-spot.y>most)hip.y-=P.y-spot.y-most;
    }
    at[0].copy(hip);
    local[0].copy(world[0]);
    turn(local[1],c[C.cp],c[C.cw],c[C.cr]);
    world[1].copy(world[0]).multiply(local[1]);
    at[1].set(0,-.005,0).applyQuaternion(world[0]).add(hip);
    // Keep the eyes on the opponent while the torso winds up and turns.
    const look=c[C.look],lean=c[C.hp]+c[C.cp],twist=c[C.hw]+c[C.cw];
    turn(local[2],c[C.np]-clamp(lean,-.9,.9)*.72*look,c[C.nw]-clamp(twist,-1.15,1.15)*.9*look,
      c[C.nr]-(c[C.hr]+c[C.cr])*.55*look);
    for(let m=0;m<2;m++){
      const s=m?1:-1,o=m?C.rx:C.lx,k=3+6*m;
      // Bind-space goal, carried by the chest and by the ground frame.
      goal.set(c[o],c[o+1],c[o+2]);
      if(first){
        // Bring the guard up into the lower edge of the view.
        const share=1-c[o+3];
        goal.y+=.034*share;goal.z-=.062*share;goal.x+=s*.012*share;
      }
      V.copy(goal).sub(pivots[1]).applyQuaternion(world[1]).add(at[1]);
      goal.lerpVectors(V,goal,c[o+3]);
      at[k].subVectors(pivots[k],pivots[1]).applyQuaternion(world[1]).add(at[1]);
      goal.sub(at[k]);
      const out=c[o+4];
      Q.set(s*(.32+.68*out),-1+1.08*out,.3-.16*out).applyQuaternion(world[1]);
      limb(upperArm,lowerArm,Q);
      hinge.crossVectors(upperDir,lowerDir);
      // A straight arm has no bend plane. Use the shoulder's own axis.
      if(hinge.lengthSq()<.0025)hinge.set(1,0,0).applyQuaternion(world[1]);
      hinge.normalize();
      P.copy(hinge);
      basis(world[k],upperDir,P);
      P.copy(hinge);
      basis(world[k+1],lowerDir,P).multiply(foreFix);
      local[k].copy(world[1]).conjugate().multiply(world[k]);
      local[k+1].copy(world[k]).conjugate().multiply(world[k+1]);
      turn(local[k+2],c[o+6],s*c[o+5],0);
    }
    for(let m=0;m<2;m++){
      const s=m?1:-1,o=m?C.bx:C.ax,k=6+6*m,foot=feet?.[m];
      at[k].set(s*.055,0,0).applyQuaternion(world[0]).add(hip);
      goal.subVectors(at[k+2],at[k]);
      const yaw=c[o+4]+(foot?foot.yaw*plant:0),pitch=c[o+3]+(foot?foot.pitch*plant:0);
      // Knees follow the toes and the hips, and part a little.
      const way=yaw*.6+c[C.hw]*.4;
      Q.set(-sin(way)+s*.16*cos(way),.12,-cos(way)-s*.16*sin(way));
      // Lying down, the knees point where the front of the pelvis does.
      V.set(0,0,-1).applyQuaternion(world[0]);
      const flat=clamp(1.6*(Math.abs(c[C.hp])-.6));
      Q.lerp(V,flat);
      limb(thigh,shin,Q);
      hinge.crossVectors(lowerDir,upperDir);
      if(hinge.lengthSq()<.0025)hinge.set(cos(way),0,-sin(way));
      hinge.normalize();
      P.copy(hinge);
      basis(world[k],upperDir,P);
      P.copy(hinge);
      basis(world[k+1],lowerDir,P);
      local[k].copy(world[0]).conjugate().multiply(world[k]);
      local[k+1].copy(world[k]).conjugate().multiply(world[k+1]);
      turn(quat,pitch,yaw,0);
      local[k+2].copy(world[k+1]).conjugate().multiply(quat);
    }
    local[15].identity();
    return this;
  }
}
