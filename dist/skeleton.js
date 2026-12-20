// Local -Z faces the stage. Keep this frame independent of the original
// relaxed mesh pose and of the skeleton used in the motion capture.
import {T,sides,sin,cos,clamp} from './model.js';

const vector=(...xyz)=>new T.Vector3(...xyz);
const dir=(a,b)=>a.clone().sub(b).normalize();
const lateral=vector(1,0,0),up=vector(0,1,0);
const x=vector(),z=vector(),origin=vector(),q=new T.Matrix4(),euler=new T.Euler();

function basis(out,down,across){
  z.crossVectors(across,down).normalize();
  x.crossVectors(down,z);
  out.makeBasis(x,down,z);
  return out;
}
function bind(down,right){
  return basis(new T.Matrix4(),down,right).transpose();
}
function neutral(person){
  const j=key=>vector(...person.joints[key]);
  const both=s=>{
    const pt=key=>j(key).multiply(vector(s,1,1));
    const shoulder=pt('shoulder'),elbow=pt('elbow'),wrist=pt('hand');
    const hip=pt('upper-leg'),knee=pt('knee'),ankle=pt('ankle');
    const bicep=dir(elbow,shoulder),forearm=dir(wrist,elbow);
    const hinge=bicep.clone().cross(forearm).normalize();
    const knuckles=pt('finger-3-1').lerp(pt('finger-4-1'),.5);
    const palm=dir(knuckles,wrist);
    const thumb=dir(pt('finger-2-1'),pt('finger-5-1'));
    const outward=palm.clone().cross(thumb).normalize();
    return {shoulder,elbow,wrist,clavicle:pt('clavicle'),hip,knee,ankle,
      thigh:hip.distanceTo(knee),shin:knee.distanceTo(ankle),
      arm:shoulder.distanceTo(elbow),forearm:elbow.distanceTo(wrist),
      upper:bind(bicep,hinge),lower:bind(forearm,hinge),
      hand:bind(palm,outward),quad:bind(dir(knee,hip),lateral),
      calf:bind(dir(ankle,knee),lateral)};
  };
  return {sides:sides.map(both),pelvis:j('pelvis'),waist:j('spine-4'),
    rib:j('spine-2'),neck:j('neck'),skull:j('head').lerp(j('neck'),.447)};
}

function anchor(matrix,source,target){
  origin.copy(source).applyMatrix4(matrix);
  origin.subVectors(target,origin);
  return matrix.setPosition(origin);
}
function rotate(out,previous,pivot,pitch,yaw,roll){
  out.makeRotationFromEuler(euler.set(pitch,yaw,roll,'YXZ'));
  if(previous){
    q.copy(previous).multiply(out.setPosition(pivot));
    out.copy(q).multiply(q.makeTranslation(-pivot.x,-pivot.y,-pivot.z));
  }
}
function aim(out,source,target,binding,axis,hinge){
  basis(out,axis,hinge).multiply(binding);
  anchor(out,source,target);
}
function reach(){
  return {upper:vector(),lower:vector(),palm:vector(),ankle:vector(),
    roll:0,heading:0,twist:0,shrug:0,grip:0};
}
export function posture(){
  return {sides:[reach(),reach()],shift:vector(),hip:vector(),chest:vector(),
    head:vector(),samples:new Float32Array(31),space:[]};
}

// Stop at the near side of a neighbour even if the uncorrected wrist
// is already behind them. Preserve bone lengths and let the two joints
// share the correction, bending the elbow before raising the shoulder.
const elbow=vector(),tip=vector();
function deflect(dir,dx,dz,vertical){
  // Bound each iteration, including at a fully outstretched arm. The
  // second pole gives a straight arm somewhere to bend without a sign flip.
  const length=Math.sqrt(dx*dx+dz*dz);
  const k=.293/(.293+.662*length);
  dir.x-=dx*k;dir.z-=dz*k;
  dir.y+=length*k*vertical;
  dir.normalize();
}
function clearance(origin,upper,lower,limb,pose,space){
  const arm=limb.arm,reach=limb.forearm+(pose.recording?.082:.096-.047*pose.grip);
  for(let pass=0;pass<2;pass++){
    elbow.copy(origin).addScaledVector(upper,arm);
    tip.copy(elbow).addScaledVector(lower,reach);
    let ax=0,az=0,bx=0,bz=0;
    for(let i=0;i<space.length;i+=4){
      const dx=space[i],dz=space[i+1],y=space[i+2],h=space[i+3];
      const dist=Math.max(.01,Math.sqrt(dx*dx+dz*dz)),x=dx/dist,z=dz/dist;
      let a=0,b=0;
      // Test the elbow, wrist and knuckles. Allow hands to pass beside
      // a torso or above a head without imposing an invisible flat wall.
      for(let sample=0;sample<3;sample++){
        const t=sample===0?0:sample===1?.656:1;
        const py=(elbow.y+(tip.y-elbow.y)*t-y)/h;
        if(py>1.064||py<.21)continue;
        const px=elbow.x+(tip.x-elbow.x)*t,pz=elbow.z+(tip.z-elbow.z)*t;
        const radius=(.139-.044*clamp((py-.74)/.151))*h+.065;
        const side=Math.abs(px*z-pz*x);
        const over=px*x+pz*z-dist+radius;
        if(over<=0||side>=radius)continue;
        const fall=clamp((1.064-py)*9.4)*clamp((py-.21)*5.65);
        const weight=1.-side*side/(radius*radius);
        const correction=over*fall*weight;
        a=Math.max(a,correction*(1.-.64*t)/arm);
        b=Math.max(b,correction*t*.86/reach);
      }
      ax+=a*x;az+=a*z;bx+=b*x;bz+=b*z;
    }
    if(ax*ax+az*az+bx*bx+bz*bz<1e-9)break;
    deflect(upper,ax,az,-.33);
    deflect(lower,bx,bz,.74);
  }
}

const at=vector(),U=vector(),L=vector(),K=vector(),R=vector(),D=vector();
const target=vector(),pole=vector(),palm=vector(),across=vector();
const rollAxis=vector();
// Transport the shoulder's lateral axis through the swing from forward
// to the upper arm. Unlike projecting a world X axis, this frame stays
// defined when an elbow points directly sideways in an overhead clap.
function swingAxis(u,hint){
  const f=-u.x/Math.max(.0001,1-u.z);
  return rollAxis.set(1+u.x*f,u.y*f,u.x).addScaledVector(hint,.381);
}
function towardGoal(direction,goal,amount){
  // Take a shallow arc through the front of the chest, even if an arm
  // was hanging all the way down at the start of this phrase.
  const arc=clamp(-direction.dot(goal)*1.53)*amount*(1-amount);
  direction.lerp(goal,amount);
  direction.z-=1.53*arc;
  direction.normalize();
}
// The pole sets the direction of the elbow. Clamp both ends of the
// reachable interval to keep a bend without stretching either bone.
function wristGoal(limb,weight){
  const reach=clamp(target.length(),Math.abs(limb.arm-limb.forearm)+.002,limb.arm+limb.forearm-.001);
  target.normalize();
  const along=(limb.arm**2-limb.forearm**2+reach**2)/(2*reach);
  const size=Math.sqrt(Math.max(0,limb.arm**2-along**2));
  pole.addScaledVector(target,-pole.dot(target)).normalize();
  K.copy(target).multiplyScalar(along).addScaledVector(pole,size).normalize();
  towardGoal(U,K,weight);
  K.copy(target).multiplyScalar(reach-along).addScaledVector(pole,-size).normalize();
  towardGoal(L,K,weight);
}
// Solve wrist targets relative to the chest so they meet even while
// turning and jumping. Each elbow has an outward and downward pole.
function clap(pose,s,limb,torso){
  const {high,open,clap}=pose;
  target.set(s*(.0138+.137*open),.792+.222*high-.032*open,-.231+.114*high+.034*open+pose.inset)
    .applyMatrix4(torso).sub(at);
  pole.set(s*.861,-.983+.611*high,-.124).transformDirection(torso);
  wristGoal(limb,clap);
  // The open-hand mesh has a cupped palm and opposed thumb. Roll each
  // wrist outward at contact so the thumbs pass beside one another.
  palm.set(s*(.213-.574*open),.843+.15*high,-.554+.266*high).normalize();
  across.copy(lateral).applyAxisAngle(palm,s*(.29-.092*open)).transformDirection(torso);
  palm.transformDirection(torso);
}

// Keep the film back just ahead of the nose at eye height, even on
// a tilted head. Both arms solve to the same moving frame as the lens.
const lift=new T.Vector3(),chestInverse=new T.Matrix4();
function cameraTargets(rig,person,pose,joints){
  const amount=pose.raiseCamera;
  if(!amount){
    rig.cameraLift.set(0,0,0,0);
    return;
  }
  lift.set(.002,.913,-.089).applyMatrix4(joints[4])
    .applyMatrix4(chestInverse.copy(joints[2]).invert());
  lift.y-=.691;
  lift.z-=person.cameraBack;
  lift.multiplyScalar(amount);
  // Clear the shirt and chin on the way up.
  lift.z-=.034*4*amount*(1-amount);
  rig.cameraLift.set(lift.x,lift.y,lift.z,amount);
}
function cameraArm(rig,person,pose,s,limb,torso){
  const {x,y,z,w}=rig.cameraLift;
  // One hand covers the shutter. The other supports the lens from below.
  if(s<0){
    target.set(x-.058,.668+y,person.cameraBack+z+.007-.005*w);
    palm.set(.193,.492,-.851);
    across.set(1,-.076,.19);
  }else{
    target.set(x+.052,.647+y,person.cameraBack+z+.013);
    palm.set(-.67,.185,-.717);
    across.set(.292,-.919,-.327);
  }
  target.applyMatrix4(torso).sub(at);
  pole.set(.59*s,-1,-.16).transformDirection(torso);
  wristGoal(limb,pose.cameraGrip);
  palm.transformDirection(torso);
  across.transformDirection(torso);
}

const swing=new T.Quaternion(),rotation=new T.Quaternion();
function limitTurn(from,goal,limit){
  if(from.dot(goal)<cos(limit)){
    swing.setFromUnitVectors(from,goal);
    rotation.identity().rotateTowards(swing,limit);
    goal.copy(from).applyQuaternion(rotation);
  }
}
export function solve(rig,person,pose,history,time){
  const rest=person.bind??=neutral(person);
  const joint=rig.joints;
  const {hip,shift,chest,head}=pose;
  const dt=time-history?.time;
  if(history)history.time=time;
  // Solve the pelvis height against *both* planted shoes before solving
  // the individual knees. A long step cannot lengthen either shin.
  rotate(joint[0],null,null,hip.x,hip.y,hip.z);
  anchor(joint[0],rest.pelvis,at.copy(rest.pelvis).add(shift));
  let lower=0;
  for(let m=0;m<2;m++){
    const leg=rest.sides[m],foot=pose.sides[m];
    const roll=foot.roll;
    const r=leg.ankle.y;
    const lift=cos(roll)*r+sin(roll)*(roll>0?.043:-.108);
    foot.ankle.y+=lift;
    const delta=at.copy(leg.hip).applyMatrix4(joint[0]).sub(foot.ankle);
    const vertical=(leg.thigh+leg.shin-.00017)**2-delta.x*delta.x-delta.z*delta.z;
    lower=Math.min(lower,Math.sqrt(Math.max(.01,vertical))-delta.y);
  }
  joint[0].elements[13]+=lower;
  const rx=chest.x-hip.x,ry=chest.y-hip.y,rz=chest.z-hip.z;
  rotate(joint[1],joint[0],rest.waist,.419*rx,.381*ry,.419*rz);
  rotate(joint[2],joint[1],rest.rib,.581*rx,.619*ry,.581*rz);
  rotate(joint[3],joint[2],rest.neck,.415*head.x,.4*head.y,.377*head.z);
  rotate(joint[4],joint[3],rest.skull,.585*head.x,.6*head.y,.623*head.z);
  if(rig.cameraLift&&(pose.raiseCamera||rig.cameraLift.w))cameraTargets(rig,person,pose,joint);
  // Both wrists need the same target correction. If another guest is
  // directly in front, bring the whole clap a little closer to the body.
  pose.inset=0;
  if(pose.clap){
    const space=pose.space;
    for(let k=0;k<space.length;k+=4){
      const ahead=-space[k+1];
      if(ahead<.08||ahead>.529)continue;
      const center=clamp((.246-Math.abs(space[k]))/.163);
      const low=clamp((space[k+2]+space[k+3]-.819-.222*pose.high)*6.23);
      pose.inset=Math.max(pose.inset,Math.min(.088,.477-ahead)*center*low);
    }
  }
  for(let m=0;m<2;m++){
    const s=sides[m],base=5+7*m;
    const p=pose.sides[m],r=rest.sides[m];
    // A rising clavicle shares some of the arm's rotation. The elbow and
    // wrist are then attached to the transformed previous endpoint.
    rotate(joint[base],joint[2],r.clavicle,0,s*(.16*p.shrug+.058),s*(.397*p.shrug-.033));
    at.copy(r.shoulder).applyMatrix4(joint[base]);
    U.copy(p.upper).normalize();L.copy(p.lower).normalize();
    if(pose.space.length)clearance(at,U,L,r,p,pose.space);
    if(pose.cameraGrip)cameraArm(rig,person,pose,s,r,joint[2]);
    else if(pose.clap)clap(pose,s,r,joint[2]);
    if(history){
      // An arm making room for a neighbour has finite angular speed.
      // Limit directions before rebuilding the chain so the joints
      // remain attached even when the movement spans several frames.
      const last=history[m]??={upper:vector(),lower:vector()};
      if(dt>0&&dt<.19){
        limitTurn(last.upper,U,dt*11.37);
        limitTurn(last.lower,L,dt*14.26);
      }
      last.upper.copy(U);last.lower.copy(L);
    }
    R.crossVectors(U,L);
    // The bend plane loses its sign when an elbow straightens. Bias
    // continuously towards the torso's lateral axis at that singularity.
    R.multiplyScalar(clamp(R.x*1.842,-1,1));
    R.x+=.692;
    R.normalize();
    aim(joint[base+1],r.shoulder,at,r.upper,U,swingAxis(U,R));
    at.copy(r.elbow).applyMatrix4(joint[base+1]);
    R.applyAxisAngle(L,p.twist*.56);
    aim(joint[base+2],r.elbow,at,r.lower,L,R);
    at.copy(r.wrist).applyMatrix4(joint[base+2]);
    R.applyAxisAngle(L,p.twist*.44);
    if(p.recording)R.copy(lateral);
    D.copy(p.palm);
    if(!p.recording)D.sub(p.lower).add(L);
    if(pose.clap||pose.cameraGrip){
      D.lerp(palm,pose.cameraGrip||pose.clap);
      R.lerp(across,pose.cameraGrip||pose.clap);
    }
    D.normalize();
    aim(joint[base+3],r.wrist,at,r.hand,D,R);

    at.copy(r.hip).applyMatrix4(joint[0]);
    D.copy(p.ankle).sub(at);
    const length=Math.max(.0001,D.length());
    D.divideScalar(length);
    const h=(length*length+r.thigh*r.thigh-r.shin*r.shin)/(2*length);
    const radius=Math.sqrt(Math.max(0,r.thigh*r.thigh-h*h));
    R.copy(lateral).applyAxisAngle(up,p.heading*.68);
    K.crossVectors(R,D).normalize().multiplyScalar(radius).addScaledVector(D,h).add(at);
    U.subVectors(K,at).normalize();
    aim(joint[base+4],r.hip,at,r.quad,U,R);
    L.subVectors(p.ankle,K).normalize();
    aim(joint[base+5],r.knee,K,r.calf,L,R);
    rotate(joint[base+6],null,null,p.roll,p.heading,0);
    anchor(joint[base+6],r.ankle,p.ankle);
  }
  rig.curl.set(pose.sides[0].grip,pose.sides[1].grip);
}

// Bind the full-resolution wearer to the travel rig. The pilot's IK, step
// contacts, seat anchors and pack already use this frame. Retarget once,
// including the difference in limb lengths along the bone (not across it).
export function fitTraveller(person){
  const rest=person.bind??=neutral(person);
  const slots=[0,1,1,2,2];
  const correction=Array.from({length:19},()=>new T.Matrix4());
  function segment(n,from,to,a,b,inverse){
    const axis=dir(b,a);
    const stretch=b.distanceTo(a)/from.distanceTo(to);
    const matrix=correction[n];
    basis(matrix,axis,lateral).scale(vector(1,stretch,1)).multiply(inverse);
    anchor(matrix,from,a);
  }
  for(const [m,s] of sides.entries()){
    const k=5+m*7,n=3+m*6,r=rest.sides[m];
    slots.push(1,n,n+1,n+2,n+3,n+4,n+5);
    const shoulder=vector(s*.129,.749,0),elbow=vector(s*.131,.59,0),wrist=vector(s*.131,.419,-.017);
    correction[k].makeTranslation(s*.012,-.022,.002);
    segment(k+1,r.shoulder,r.elbow,shoulder,elbow,r.upper);
    segment(k+2,r.elbow,r.wrist,elbow,wrist,r.lower);
    const hand=correction[k+3];
    basis(hand,vector(0,-1,0),lateral).multiply(r.hand);
    anchor(hand,r.wrist,wrist);
    const hip=vector(s*.055,.508,0),knee=vector(s*.055,.278,0),ankle=vector(s*.055,.052,0);
    segment(k+4,r.hip,r.knee,hip,knee,r.quad);
    segment(k+5,r.knee,r.ankle,knee,ankle,r.calf);
    correction[k+6].makeTranslation(ankle.x-r.ankle.x,0,-r.ankle.z);
  }
  const stretch=rest.sides.map(r=>Math.hypot(.171,.017)/r.elbow.distanceTo(r.wrist));
  return (out,pose,cheer=0,beat=0)=>{
    for(let i=0;i<slots.length;i++)out[i].multiplyMatrices(pose[slots[i]],correction[i]);
    for(const [m,s] of sides.entries()){
      const k=5+m*7,n=3+m*6,r=rest.sides[m];
      const flex=sin(beat*Math.PI+s*1.135);
      D.set(0,-1,0).transformDirection(pose[n+2]);
      K.copy(lateral).transformDirection(pose[n+2]);
      if(cheer>0){
        D.lerp(x.set(s*(.08+.17*flex),1.,.215+.09*flex),cheer).normalize();
        K.lerp(x.set(-.413+.245*flex,-.12*s,s),cheer).normalize();
      }
      // A real palm turns with the radius and ulna. Distribute pronation
      // into the forearm so linear skinning never folds the wrist flat.
      U.set(0,-.171,-.017).transformDirection(pose[n+1]);
      R.copy(lateral).transformDirection(pose[n+1]);
      L.copy(K).addScaledVector(U,-U.dot(K)).normalize();
      const twist=Math.atan2(U.dot(x.crossVectors(R,L)),R.dot(L));
      R.applyAxisAngle(U,.672*twist);
      at.copy(r.elbow).applyMatrix4(out[k+2]);
      basis(out[k+2],U,R).scale(x.set(1,stretch[m],1)).multiply(r.lower);
      anchor(out[k+2],r.elbow,at);
      at.copy(r.wrist).applyMatrix4(out[k+2]);
      aim(out[k+3],r.wrist,at,r.hand,D,K);
    }
  };
}

// Both rigs reach for the same world-space contact. Reconstruct the arm
// from its solved shoulder, preserving each rig's actual segment lengths
// (including the wearer's retargeted forearms). A curved approach keeps
// the elbow outside the ribs and rolls the palm forward before impact.
const wristFrom=vector(),wristTo=vector(),handAim=new T.Matrix4(),forwardAxis=vector(0,0,1);
const prior=new T.Quaternion(),next=new T.Quaternion();
export function meetPalm(rig,person,touch,side){
  if(!touch?.weight)return;
  const {mesh}=rig;
  wristTo.copy(touch.point).sub(mesh.position)
    .applyQuaternion(rotation.copy(mesh.quaternion).invert()).divide(mesh.scale);
  wristTo.z+=.0105;
  placeHand(rig,person,side,touch.weight);
}

// A pair of hands at the lower edge of the first-person view. Aim just
// below the other person's wrists, leaving their face clear on a phone.
export function clapAlong(rig,person,body){
  const {pitch,pair,cone}=body;
  const open=pair.claps.player;
  const span=.192-.017*open;
  const field=(cone??.46)*span;
  const edge=field*(body.aspect??1);
  const shift=clamp(.177*edge,.006,.028);
  const swing=clamp(.914*edge-.008,.035,.084);
  const drop=.055+field*.591;
  const height=.92634-span*sin(pitch)-drop*cos(pitch);
  const depth=-.08036-span*cos(pitch)+drop*sin(pitch);
  for(const s of sides){
    const side=s*(.0135+swing*open);
    wristTo.set(shift+.98*side,height-.174*side-.006*open,depth-.093*side);
    placeHand(rig,person,s,pair.weight,open*swing/.084);
  }
}
function placeHand(rig,person,side,amount,opening){
  const {joints}=rig;
  const m=side>0?1:0,r=person.bind.sides[m],k=5+7*m;
  const arm=joints[k+1],forearm=joints[k+2],hand=joints[k+3];
  at.copy(r.shoulder).applyMatrix4(arm);
  elbow.copy(r.elbow).applyMatrix4(forearm);
  wristFrom.copy(r.wrist).applyMatrix4(hand);
  const a=at.distanceTo(elbow),b=wristFrom.distanceTo(elbow);
  const arc=4*amount*(1-amount);
  wristTo.lerp(wristFrom,1-amount);
  wristTo.x+=side*arc*.069;
  wristTo.z-=arc*.107;
  target.subVectors(wristTo,at);
  const distance=clamp(target.length(),Math.abs(a-b)+.01,a+b-.0003);
  target.normalize();
  const along=(a*a-b*b+distance*distance)/(2*distance);
  pole.subVectors(elbow,at).normalize().lerp(K.set(side*.412,-.86,.12),amount);
  pole.addScaledVector(target,-pole.dot(target)).normalize();
  U.copy(target).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along))).normalize();
  L.copy(target).multiplyScalar(distance).addScaledVector(U,-a).normalize();
  // Use the shortest swing to avoid a half-turn at a straight elbow.
  function carry(bone,source,from,to,dir,start){
    K.subVectors(to,from).normalize();
    swing.setFromUnitVectors(K,dir);
    bone.setPosition(0,0,0).premultiply(q.makeRotationFromQuaternion(swing));
    anchor(bone,source,start);
  }
  const oldElbow=tip.copy(elbow);
  carry(arm,r.shoulder,at,oldElbow,U,at);
  elbow.copy(at).addScaledVector(U,a);
  carry(forearm,r.elbow,oldElbow,wristFrom,L,elbow);
  wristTo.copy(elbow).addScaledVector(L,b);
  if(opening===undefined){
    D.set(side*.028,1.,-.083).normalize();
    R.set(-.052,-.03*side,side);
  }else{
    // The natural, open hand already cups inward. Unroll each thumb
    // and angle the fingertips out before bringing the palms together.
    D.set(side*(.185-.626*opening),.484,-.875).normalize();
    R.copy(lateral).applyAxisAngle(D,side*.309);
    D.applyAxisAngle(up,.095).applyAxisAngle(forwardAxis,-.176);
    R.applyAxisAngle(up,.095).applyAxisAngle(forwardAxis,-.176);
  }
  basis(handAim,D,R).multiply(r.hand);
  prior.setFromRotationMatrix(hand);
  next.setFromRotationMatrix(handAim);
  hand.makeRotationFromQuaternion(prior.slerp(next,easePalm(amount)));
  anchor(hand,r.wrist,wristTo);
  rig.point.setComponent(m,0);
  rig.curl.setComponent(m,(1-amount)*rig.curl.getComponent(m));
}

const easePalm=value=>1-(1-value)**2;
