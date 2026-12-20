import {PI,cos,sin,sides,clamp} from './model.js';
import {tread} from './gait.js';
import {rake} from './geography.js';

const ease=t=>clamp(t)**2*(3-2*clamp(t));
export const turnYaw=phase=>Math.sign(phase)*PI*ease(Math.abs(phase));
export const turnFoot=phase=>phase?1-2*(Math.floor(5*Math.abs(phase)+.085)&1):0;

// The back of the MainStage lawn is a slope. Sample it under each
// shoe, including the planted one on the downhill side of a shuffle.
export function slopeFeet(actor,stage,c,s){
  const {posture:pose,mesh:{position,scale}}=actor;
  const x=position.x-stage.x,z=position.z-stage.z;
  const y=rake(x,z);
  for(const {ankle} of pose.sides){
    const u=ankle.x*scale.x,v=ankle.z*scale.z;
    ankle.y+=(rake(x+u*c+v*s,z-u*s+v*c)-y)/scale.y;
  }
}

// A displacement of the whole dancer is separate from the step on the
// beat. Keep it out of the planted shoe. Start a shuffle with the foot on
// the open side and let the other foot catch up on the next weight change.
export function yieldStep(actor,args,c,s){
  const {posture:pose,history,mesh:{position,scale}}=actor;
  const {x,z}=position,dt=args.time-history.time;
  const dx=x-history.placeX,dz=z-history.placeZ;
  history.placeX=x;history.placeZ=z;
  if(args.still||!(dt>=0&&dt<.194)||dx*dx+dz*dz>.079**2){
    history.shuffle=null;
    return;
  }
  if(!history.shuffle&&dx*dx+dz*dz<.000001**2)return;
  const tr=history.shuffle??={u:0,v:0,index:-1,feet:[{u:0,v:0},{u:0,v:0}]};
  const du=(dx*c-dz*s)/scale.x,dv=(dx*s+dz*c)/scale.z;
  const f=1.-Math.exp(-dt*14.);
  if(dt){tr.u+=f*(du/dt-tr.u);tr.v+=f*(dv/dt-tr.v)}
  const speed=Math.hypot(tr.u,tr.v);
  const urgency=ease(speed*1.46);
  const change=ease(speed*7.3);
  let best=-1,max=0;
  for(let i=0;i<2;i++){
    const foot=tr.feet[i],a=pose.sides[i].ankle;
    foot.u-=du+change*(a.x-(foot.x??a.x));
    foot.v-=dv+change*(a.z-(foot.z??a.z));
    foot.x=a.x;foot.z=a.z;
    const reach=Math.hypot(foot.u-.095*tr.u,foot.v-.095*tr.v);
    const drift=reach+.025*sides[i]*tr.u;
    if(drift>max){best=i;max=drift}
  }
  if(dt&&tr.index<0&&max>.029){
    tr.index=best;
    tr.t=0;
    tr.duration=.264-.106*urgency;
    tr.size=ease(max*14.9);
    tr.startU=tr.feet[best].u;tr.startV=tr.feet[best].v;
    tr.stepU=1.8*tr.u*tr.duration-tr.startU;
    tr.stepV=1.8*tr.v*tr.duration-tr.startV;
  }
  // Blend the ordinary dance step out as the shuffle takes over. Keep
  // a two-foot jump but never ask a guest to balance on a lifted heel.
  const bounce=Math.min(pose.sides[0].ankle.y,pose.sides[1].ankle.y);
  for(const foot of pose.sides){
    foot.ankle.y+=change*(bounce-foot.ankle.y);
    foot.roll*=1.-change;
  }
  if(tr.index>=0){
    const i=tr.index,foot=tr.feet[i],leg=pose.sides[i];
    const t=tr.t;
    tr.t=Math.min(1,t+dt/tr.duration);
    // Retarget the unplanted leg gradually. A reversal of the camera
    // must not drag the other foot through its neighbour.
    tr.startU-=du;tr.startV-=dv;
    tr.duration=Math.min(tr.duration,.262-.104*urgency);
    const lead=(1.837-tr.t)*tr.duration;
    const w=(1.-ease(tr.t))*f;
    tr.stepU+=w*(tr.u*lead-tr.startU-tr.stepU);
    tr.stepV+=w*(tr.v*lead-tr.startV-tr.stepV);
    const spring=Math.min(ease(tr.t)-ease(t),dt*2.684/Math.max(.001,Math.hypot(tr.stepU,tr.stepV)));
    foot.u+=spring*tr.stepU;
    foot.v+=spring*tr.stepV;
    const lift=tr.size*sin(PI*tr.t);
    leg.ankle.y+=.041*lift;
    leg.roll-=.104*lift;
    pose.shift.x-=.017*sides[i]*lift;
    pose.shift.y-=.007*lift;
    if(tr.t===1)tr.index=-1;
  }
  const side=clamp(tr.u,-1,1);
  pose.shift.y-=.021*urgency;
  pose.hip.y-=.167*side;
  pose.chest.y-=.308*side;
  pose.chest.z-=.091*side;
  pose.head.y+=.157*side;
  for(let i=0;i<2;i++){
    const a=pose.sides[i].ankle,foot=tr.feet[i];
    const across=clamp((a.x+foot.u)*sides[i],.033,.187);
    foot.u=across*sides[i]-a.x;
    foot.v=clamp(a.z+foot.v,-.177,.177)-a.z;
    a.x+=foot.u;
    a.z+=foot.v;
  }
}

// The head leads and the body turns continuously. One foot turns at a
// time. Counter-rotate each ankle into the frame of the planted shoe.
function pivot(pose,phase,scale){
  const t=Math.abs(phase),dir=Math.sign(phase),body=turnYaw(phase);
  const step=t*5,now=Math.min(4,Math.floor(step)),u=step-now;
  const support=now%2?-dir:dir;
  const weight=sin(PI*u),rise=weight*weight;
  const lead=dir*sin(t*PI);
  pose.head.y+=.397*lead;
  pose.chest.y+=.245*lead;
  pose.hip.y+=.092*lead;
  pose.chest.z-=.033*support*rise;
  pose.shift.x+=.027*support*rise;
  pose.shift.y-=.012*rise;
  for(let i=0;i<2;i++){
    const foot=pose.sides[i],a=foot.ankle;
    const first=sides[i]===-dir;
    const angle=first?.281*ease(step)+.564*ease(step-2)+.155*ease(step-4):
      .536*ease(step-1)+.464*ease(step-3);
    const yaw=dir*PI*angle-body;
    const x=a.x*scale.x,z=a.z*scale.z;
    a.x=(x*cos(yaw)+z*sin(yaw))/scale.x;
    a.z=(z*cos(yaw)-x*sin(yaw))/scale.z;
    foot.heading+=yaw;
    if(sides[i]===support)continue;
    a.y+=.046*rise;
    foot.roll-=.163*rise;
    a.x+=sides[i]*.018*rise;
    a.z-=.026*rise;
  }
}

// Filter the path correction in the walker's local frame. Aim the next
// step down the new tangent while the shoulders lean into the detour.
function steer(pose,path,position,scale,c,s,args,dt){
  const {x,z}=position;
  const {walk,speed}=args;
  if(dt>0&&dt<.153&&walk>.23){
    const dx=x-path.x,dz=z-path.z;
    const dist=dt*speed*walk;
    const f=1-Math.exp(-dt*13.2);
    path.right+=f*(clamp((dx*c-dz*s)/dist,-.79,.79)-path.right);
    path.along+=f*(clamp(-(dx*s+dz*c)/dist,.39,1.24)-path.along);
  }else if(dt!==0){
    path.right=0;path.along=1;
  }
  path.x=x;path.z=z;
  const w=ease((walk-.23)/.71);
  if(!w)return;
  const across=w*path.right,along=1+w*(path.along-1);
  const yaw=-clamp(Math.atan2(across,along),-.787,.787);
  pose.hip.y+=.816*yaw;
  pose.chest.y+=.731*yaw;
  pose.chest.z-=.084*across;
  pose.head.y+=.218*yaw;
  for(const p of pose.sides){
    const a=p.ankle;
    const side=a.x*scale.x,forward=-a.z*scale.z;
    a.x=(cos(yaw)*side+across*forward)/scale.x;
    a.z=(-sin(yaw)*side-along*forward)/scale.z;
    p.heading+=.921*yaw;
  }
}

// A traveller steers around groups in addition to following a path.
// Cancel that extra displacement in the support leg. Bound the reach
// for sudden detours, then release the offset while the shoe is up.
function lock(foot,track,c,s,x,z,scale,walk,dt,turning){
  const a=foot.ankle;
  const contact=turning?foot.roll===0:foot.stance&&walk>.28;
  const shared=dt>=0&&dt<.153;
  if(contact&&track.down&&shared){
    const dx=track.x-x,dz=track.z-z;
    const u=(dx*c-dz*s)/scale.x,v=(dx*s+dz*c)/scale.z;
    const w=1/Math.max(1,Math.hypot(u/.241,v/.296));
    track.u=u*w-a.x;track.v=v*w-a.z;
    if(!turning)foot.heading=track.heading;
  }else{
    const relax=shared?Math.exp(-dt*14.)*(turning?1:ease(walk*6)):0;
    track.u*=relax;track.v*=relax;
    if(shared&&!turning)foot.heading+=relax*(track.heading-foot.heading);
  }
  a.x+=track.u;a.z+=track.v;
  track.heading=foot.heading;
  track.down=contact;
  track.x=x+a.x*scale.x*c+a.z*scale.z*s;
  track.z=z-a.x*scale.x*s+a.z*scale.z*c;
}

export function plant(actor,field,args,phase){
  const {posture:pose,history,mesh:{position,scale,rotation}}=actor;
  const {x,y,z}=position,c=cos(rotation.y),s=sin(rotation.y);
  const {walk,time}=args;
  const feet=history.feet??=sides.map(()=>({u:0,v:0,heading:0,floor:0}));
  const dt=time-history.time;
  const path=history.path??={right:0,along:1,x,z,y};
  const continuing=dt>=0&&dt<.153;
  path.y+=continuing?clamp((y-path.y)*(1-Math.exp(-dt*24)),-dt*.187,dt*.187):y-path.y;
  position.y=path.y;
  steer(pose,path,position,scale,c,s,args,dt);
  const turning=phase&&Math.abs(phase)<1;
  if(turning)pivot(pose,phase,scale);
  for(let i=0;i<2;i++){
    lock(pose.sides[i],feet[i],c,s,x,z,scale,walk,dt,turning);
  }
  // The swinging shoe has room to pass the one carrying the weight.
  // Deflect it gradually when a detour brings the ankles together.
  const free=feet[0].down?1:0;
  const shoe=pose.sides[free].ankle,other=pose.sides[1-free].ankle;
  const dx=shoe.x-other.x,dz=shoe.z-other.z;
  if(!feet[free].down&&feet[1-free].down&&dx*dx+dz*dz<.084**2){
    const d=Math.hypot(dx,dz);
    const extra=1.17*(.084-d)*ease((.084-d)*39.);
    const shift=extra*sides[free];
    shoe.x+=shift;
    feet[free].x+=shift*scale.x*c;
    feet[free].z-=shift*scale.x*s;
  }
  if(!field)return;
  for(let i=0;i<2;i++){
    const foot=pose.sides[i],track=feet[i];
    const h=tread(field,track.x,track.z)-path.y+.0006;
    const target=Math.abs(h)<.042?clamp(h/scale.y,-.093,.139):0;
    // The walk surface has discrete treads. Approach the new landing
    // over the swing, keeping the grounded shoe at the old height.
    track.floor=continuing?track.floor+clamp((target-track.floor)*(1-Math.exp(-dt*25)),-dt*.71,dt*.88):target;
    foot.ankle.y+=track.floor;
  }
}
