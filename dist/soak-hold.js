// How a water toy is carried, drawn, aimed, pumped and refilled. The toy is
// placed first, then both arms reach for its grips. Everything is in the
// bind space of the travel rig: one unit is the person's height, -z is
// ahead. See the table of bones in docs/sandbox.md.
import {T,clamp,cos,mix,sin} from './model.js';

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const wrap=a=>Math.atan2(sin(a),cos(a));
const ease=u=>u*u*(3-2*u);
// [x, y, z, pitch up, yaw left, roll]
const poses={
  pistol:{carry:[.152,.5,-.13,-.5,.06,.05],sprint:[.15,.585,-.12,.62,.1,.1],fill:[.055,.66,-.2,.72,.35,0],
    stow:[.155,.47,.02,-1.25,0,0],aim:[.055,.012,-.285],back:.16,
    eye:[.1,-.13,-.215,.02,.07,.05],eyeAim:[.034,-.092,-.235],eyeBack:.12},
  blaster:{carry:[.085,.575,-.155,-.4,.62,.12],sprint:[.07,.605,-.15,.78,.78,.1],fill:[.06,.62,-.17,.66,.5,0],
    stow:[.05,.7,.1,1.15,.5,0],aim:[.068,-.05,-.155],back:.46,
    eye:[.092,-.142,-.115,.02,.09,.04],eyeAim:[.044,-.118,-.105],eyeBack:.68},
  cannon:{carry:[.105,.5,-.115,-.28,.34,.04],sprint:[.1,.5,-.1,.18,.44,.08],fill:[.08,.52,-.13,.42,.4,0],
    stow:[.05,.5,.04,.7,.7,0],aim:[.1,-.225,-.135],back:.4,
    eye:[.1,-.215,-.1,.02,.08,.03],eyeAim:[.078,-.2,-.105],eyeBack:.55},
  shoulder:{carry:[.126,.745,-.105,.3,.04,0],sprint:[.126,.75,-.1,.52,.08,.04],fill:[.12,.72,-.11,.5,.2,0],
    stow:[.1,.6,.09,1.2,.2,0],aim:[.126,-.004,-.105],back:.3,
    eye:[.112,-.135,-.085,.03,.06,0],eyeAim:[.098,-.122,-.085],eyeBack:.5}
};
const shoulderY=.75,eyeY=.924,eyeZ=-.08;

// Solve an arm to a wrist position and a hand orientation. The two bones
// keep their length. A pole decides where the elbow points.
const rest=[-1,1].map(s=>({s,a:v(.129*s,.749,0),b:v(.131*s,.59,0),c:v(.131*s,.419,-.017)}));
for(const r of rest){
  r.upper=r.b.clone().sub(r.a);r.l1=r.upper.length();r.upper.normalize();
  r.lower=r.c.clone().sub(r.b);r.l2=r.lower.length();r.lower.normalize();
}
const A=v(),B=v(),C=v(),D=v(),E=v(),F=v(),G=v(),N=v();
const q=new T.Quaternion(),q2=new T.Quaternion(),m=new T.Matrix4(),m2=new T.Matrix4(),shift=new T.Matrix4();
function align(out,base,from,to,along){
  q.setFromUnitVectors(along,E.subVectors(to,from).normalize());
  out.makeRotationFromQuaternion(q).setPosition(from);
  out.multiply(shift.makeTranslation(-base.x,-base.y,-base.z));
}
// grip: centre of what is held. fingers: from the wrist to the knuckles.
// palm: the direction the open palm faces. All in body space.
export function reach(matrices,side,grip,fingers,palm,weight){
  if(weight<=.001)return;
  const r=rest[side],k=3+6*side,{s}=r;
  F.copy(fingers).normalize();
  N.copy(palm).addScaledVector(F,-palm.dot(F)).normalize();
  // The middle of a closed fist sits ahead of the wrist, on the palm side.
  C.copy(grip).addScaledVector(F,-.043).addScaledVector(N,-.019);
  D.copy(r.c).applyMatrix4(matrices[k+2]);
  C.lerpVectors(D,C,weight);
  A.copy(r.a).applyMatrix4(matrices[1]);
  B.subVectors(C,A);
  const far=B.length()||.001,d=clamp(far,Math.abs(r.l1-r.l2)+.012,r.l1+r.l2-.0012);
  B.multiplyScalar(1/far);
  C.copy(A).addScaledVector(B,d);
  const along=(r.l1*r.l1-r.l2*r.l2+d*d)/(2*d),bow=Math.sqrt(Math.max(0,r.l1*r.l1-along*along));
  G.set(.5*s,-1,.18);
  G.addScaledVector(B,-G.dot(B)).normalize();
  D.copy(A).addScaledVector(B,along).addScaledVector(G,bow);
  align(matrices[k],r.a,A,D,r.upper);
  align(matrices[k+1],r.b,D,C,r.lower);
  // Columns are the images of the bind axes: +x across, +y up the arm.
  A.copy(N).multiplyScalar(-s);B.copy(F).negate();
  D.crossVectors(A,B);
  m.makeBasis(A,B,D);
  q.setFromRotationMatrix(m);
  if(weight<.999){q2.setFromRotationMatrix(matrices[k+2]);q.copy(q2.slerp(q,weight))}
  matrices[k+2].makeRotationFromQuaternion(q).setPosition(C);
  matrices[k+2].multiply(shift.makeTranslation(-r.c.x,-r.c.y,-r.c.z));
}
// Turn the upper body about the waist and keep the head where it was.
const spin=new T.Matrix4(),back=new T.Matrix4();
export function twist(matrices,angle){
  if(Math.abs(angle)<.002)return;
  const about=(out,x,y,z,parent,a)=>{
    A.set(x,y,z).applyMatrix4(parent);
    out.makeRotationY(a).setPosition(A).multiply(shift.makeTranslation(-A.x,-A.y,-A.z));
  };
  about(spin,0,.503,0,matrices[0],angle);
  for(const i of [1,2,3,4,5,9,10,11,15])matrices[i].premultiply(spin);
  about(back,0,.819,0,matrices[1],-angle*.94);
  matrices[2].premultiply(back);
}

const out=[0,0,0,0,0,0],base=[0,0,0,0,0,0];
const blend=(to,a,b,u)=>{for(let i=0;i<6;i++)to[i]=mix(a[i],b[i],u)};
const euler=new T.Euler(),one=v(1,1,1),position=v();
// Where the toy is, relative to the body. gun holds eased weights between
// 0 and 1 (drawn, aim, sprint, fill, pump, recoil) plus yaw and lift of the
// jet in the world.
export function place(gun,body,first){
  const p=poses[gun.tool.hold],local=gun.local;
  const facing=first?body.yaw:body.heading;
  const turn=clamp(wrap(gun.yaw-facing),-1.25,1.25),lift=clamp(gun.lift,-1.15,1.15);
  const a=ease(clamp(gun.aim)),move=clamp((body.speed||0)/.22)*(1-.75*a);
  const beat=(body.stride||0);
  if(first){
    // Hung from the eyes, so the toy stays in view while looking around.
    const look=clamp(body.pitch||0,-1.2,1.2),s=sin(look),c=cos(look);
    const carry=p.eye,aim=p.eyeAim;
    const x=mix(carry[0],aim[0],a),y=mix(carry[1],aim[1],a)-.05*gun.sprint-.03*gun.fill,z=mix(carry[2],aim[2],a);
    out[0]=x-.05*gun.fill;
    out[1]=eyeY+y*c+z*s;
    out[2]=Math.min(-.15,eyeZ-y*s*.6+z*c);
    out[3]=mix(-look+carry[3]-.12*gun.sprint+.5*gun.fill,lift,a);
    out[4]=mix(carry[4]+.42*gun.sprint+.3*gun.fill,turn,a);
    out[5]=mix(carry[5]+.12*gun.sprint,0,a);
  }else{
    blend(base,p.carry,p.sprint,ease(clamp(gun.sprint)));
    blend(base,base,p.fill,ease(clamp(gun.fill)));
    // Swing the aimed pose around the shoulders with the jet.
    const [x,y,z]=p.aim,s=sin(lift),c=cos(lift),sy=sin(turn),cy=cos(turn);
    const Y=y*c-z*s,Z=y*s*.35+z*c;
    out[0]=mix(base[0],x*cy+Z*sy,a);
    out[1]=mix(base[1],shoulderY+Y,a);
    out[2]=mix(base[2],-x*sy*.6+Z*cy,a);
    out[3]=mix(base[3],lift,a);out[4]=mix(base[4],turn,a);out[5]=mix(base[5],0,a);
  }
  if(gun.drawn<1){
    const u=ease(clamp(gun.drawn));
    blend(out,first?[p.eye[0],.52,-.13,-1.1,.3,0]:p.stow,out,u);
  }
  const stroke=sin(Math.PI*clamp(gun.pump)),still=1-.7*a;
  out[0]+=(.007*sin(beat)*move+.002*sin(gun.clock*1.31))*still;
  out[1]+=(-.008*Math.abs(cos(beat))*move+.0025*sin(gun.clock*1.9))*still-.012*stroke;
  out[2]+=.034*gun.recoil+.012*stroke;
  out[3]+=.1*gun.recoil+.13*stroke;out[5]+=.12*stroke;
  local.compose(position.set(out[0],out[1],out[2]),q.setFromEuler(euler.set(out[3],out[4],out[5],'YXZ')),one);
  return local;
}

const grip=v(),fingers=v(),palm=v(),normal=new T.Matrix3();
// Called from journey.act and Puppet.act with the pose for this frame.
export function hold(gun,matrices,body,first){
  const p=poses[gun.tool.hold],{shape,local}=gun;
  const a=ease(clamp(gun.aim)),drawn=ease(clamp(gun.drawn*1.3));
  const both=gun.tool.hold!=='pistol';
  twist(matrices,-(first?mix(p.eyeBack*.8,p.eyeBack,a):p.back*mix(both?.55:.1,1,a))*drawn);
  place(gun,body,first);
  normal.setFromMatrix4(local);
  // Trigger hand around the pistol grip, palm facing across.
  grip.set(0,-.006,.0045).applyMatrix4(local);
  fingers.set(0,-.24,-.97).applyMatrix3(normal);
  palm.set(-1,0,0).applyMatrix3(normal);
  reach(matrices,1,grip,fingers,palm,drawn);
  if(shape.fore){
    const {at,palm:P,fingers:H}=shape.fore,stroke=sin(Math.PI*clamp(gun.pump));
    grip.set(at[0],at[1],at[2]+(shape.slide?.[2]||0)*stroke).applyMatrix4(local);
    fingers.set(...H).applyMatrix3(normal);
    palm.set(...P).applyMatrix3(normal);
    reach(matrices,0,grip,fingers,palm,drawn*(1-.0*a));
  }else if(gun.fill>.01||a>.4&&!first){
    // Steady the pistol with the free hand while it fills up or aims.
    grip.set(-.012,-.02,-.008).applyMatrix4(local);
    fingers.set(.62,-.1,-.78).applyMatrix3(normal);
    palm.set(.72,.4,.3).applyMatrix3(normal);
    reach(matrices,0,grip,fingers,palm,drawn*Math.max(ease(clamp(gun.fill)),.92*clamp((a-.4)*1.7)));
  }
  gun.posed=true;
}
// A point on the toy, from its own frame to the world.
export function toWorld(body,scale,first,point,target){
  const h=first?body.yaw:body.heading,c=cos(h),s=sin(h);
  const x=point.x*scale,y=point.y*scale,z=point.z*scale;
  if(body.orientation){
    target.set(x,y,z).applyQuaternion(body.orientation);
    target.x+=body.x;target.y+=body.y+(body.lift||0)+(body.air||0);target.z+=body.z;
    return target;
  }
  return target.set(body.x+x*c+z*s,body.y+(body.air||0)+(body.lift||0)+y,body.z-x*s+z*c);
}
export function bodyMatrix(body,scale,first,target){
  const h=first?body.yaw:body.heading;
  if(body.orientation)q2.copy(body.orientation);
  else q2.setFromAxisAngle(A.set(0,1,0),h);
  return target.compose(B.set(body.x,body.y+(body.air||0)+(body.lift||0),body.z),q2,C.set(scale,scale,scale));
}
export {m2 as spare};
