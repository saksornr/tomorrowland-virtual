// How people sit and stand on each vehicle. Hands and feet are solved to
// real points on the machine, so they stay on the bars while those turn
// and on the deck while the body moves. Works in the bind space of the
// 16-bone travel rig: 1 is the rider's height and they face -Z.
import {T,PI,clamp,mix,sin,cos} from './model.js';

const V=(...v)=>new T.Vector3(...v);
const hipHeight=.508,ankleHeight=.052;
const arms=[-1,1].map(s=>limb(V(.129*s,.749,0),V(.131*s,.59,0),V(.131*s,.419,-.017)));
const legs=[-1,1].map(s=>limb(V(.055*s,.508,0),V(.055*s,.278,0),V(.055*s,.052,0)));
function limb(a,b,c){
  return {a,b,c,upper:b.clone().sub(a).normalize(),lower:c.clone().sub(b).normalize(),
    l:a.distanceTo(b),r:b.distanceTo(c)};
}
const root=V(),joint=V(),end=V(),axis=V(),pole=V(),dir=V(),target=V(),thumb=V(),finger=V(),back=V(),tmp=V();
const Q=new T.Quaternion(),q=new T.Quaternion(),shift=new T.Matrix4(),turn=new T.Matrix4(),E=new T.Euler();
const still=new T.Quaternion();

function align(m,base,from,to,rest){
  Q.setFromUnitVectors(rest,dir.subVectors(to,from).normalize());
  m.makeRotationFromQuaternion(Q).setPosition(from).multiply(shift.makeTranslation(-base.x,-base.y,-base.z));
}
// Two bones from a parent to a point. The pole sets where the joint bends.
function reach(matrices,parent,first,bone,goal,bend){
  const {a,b,c,upper,lower,l,r}=bone;
  root.copy(a).applyMatrix4(matrices[parent]);
  axis.subVectors(goal,root);
  const d=clamp(axis.length(),.03,l+r-.0012);
  axis.normalize();
  end.copy(root).addScaledVector(axis,d);
  const along=(l*l-r*r+d*d)/(2*d);
  pole.copy(bend).addScaledVector(axis,-axis.dot(bend)).normalize();
  joint.copy(root).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)));
  align(matrices[first],a,root,joint,upper);
  align(matrices[first+1],b,joint,end,lower);
  return c;
}

const elbows=V(),knees=V(),bar=new T.Matrix4(),spin=new T.Matrix4();
// v is the vehicle, seat its place for this person, who their height.
// weight blends from standing beside it (0) to riding (1).
export function poseRider(matrices,pivot,v,seat,who,weight,look=0,time=0){
  const {def}=v,w=weight,driver=seat===0;
  const place=driver?def.seat:def.more[seat-1].at,facing=driver?0:def.more[seat-1].turn;
  const s=v.sway||(v.sway={throttle:0,turn:0,sink:0,sinkRate:0,rise:0});
  const surf=def.surf,stand=def.stand;
  // The pelvis floats a little: it sinks on a landing and lifts in the air.
  const sink=clamp(s.sink,-.05,.11)*(stand?1:.3)-s.rise*(stand?.02:.026);
  const crouch=surf?.05+.03*Math.abs(s.turn):stand?.012+.02*Math.max(0,s.throttle):0;
  matrices[0].makeTranslation(0,-(sink+crouch)*w,0);
  const yaw=surf?-1.12:stand&&driver?-.14:0;
  if(yaw)matrices[0].multiply(turn.makeTranslation(0,0,0).makeRotationY(yaw*w));
  const breath=.008*sin(time*2.1);
  const lean=(def.lean-(driver?.09*s.throttle:0)-(stand?.6:1)*sink*1.6+breath+(facing?.08-def.lean*1.3:0))*w-.02*(1-w);
  const twist=(surf?.62:0)*w+look*.16*w;
  // Riders of open vehicles hang into the bend, passengers in a cart sway out.
  const cant=(v.spec.open?.17:-.13)*s.turn*w*(facing?-1:1);
  pivot(1,0,0,.503,0,lean,twist,cant);
  const level=clamp(-v.pitch*.5,-.35,.35)*w;
  pivot(2,1,0,.819,0,clamp(-lean*.78+level,-.7,.6),clamp(look-twist,-1.05,1.05)*.8-(surf?-yaw*.86*w:0),-cant*.7-v.roll*.35*w);

  const height=who,hip=(x,y,z,out)=>{
    // From the vehicle's frame to this rider's.
    let X=(x-place[0])/height,Z=(z-place[2])/height;
    if(facing){X=-X;Z=-Z}
    return out.set(X,(y-place[1])/height+hipHeight,Z);
  };
  const steering=v.steer*def.ratio;
  for(let m=0;m<2;m++){
    const side=m?1:-1,arm=3+6*m,leg=arm+3,limbA=arms[m],limbL=legs[m];
    const free=!driver||surf||v.wave&&m===v.waveSide;
    if(free){
      // Out for balance, on the lap, or on the rail beside a passenger.
      if(surf)target.set(side*(.33-.05*Math.abs(s.turn)),.62+side*.08*s.turn+.05*s.rise,-.03+.05*side).applyMatrix4(matrices[0]);
      else if(v.wave&&driver)target.set(side*.2,.96+.03*sin(time*13),-.2);
      else target.set(side*.115,.545,-.2);
    }else if(def.round){
      // Slide along the rim beyond a quarter turn instead of crossing arms.
      const a=(m?.18:PI-.18)+clamp(steering,-.95,.95),r=def.round;
      bar.makeRotationX(def.tilt).setPosition(...def.at);
      tmp.set(r*cos(a),r*sin(a),0).applyMatrix4(bar);
      thumb.set(-sin(a)*side,cos(a)*side,0).transformDirection(bar);
      finger.set(-cos(a)*.32,-sin(a)*.32,-1).transformDirection(bar);
      hip(tmp.x,tmp.y,tmp.z,target);
    }else{
      const g=def.grips[m];
      bar.makeRotationX(def.tilt).multiply(spin.makeRotationY(steering)).setPosition(...def.at);
      tmp.set(...g).applyMatrix4(bar);
      thumb.set(-side,.02,-.12).transformDirection(bar);
      finger.set(0,stand?-.42:-.2,-1).transformDirection(bar);
      hip(tmp.x,tmp.y,tmp.z,target);
    }
    if(!free){
      finger.addScaledVector(thumb,-finger.dot(thumb)).normalize();
      back.crossVectors(finger,thumb);
      target.addScaledVector(finger,-.041).addScaledVector(back,side*.011);
    }
    if(w<1){
      tmp.set(side*.165,.43,-.04).applyMatrix4(matrices[1]);
      target.lerp(tmp,1-w);
    }
    elbows.set(side*(def.round?.62:stand?.7:.95),def.round||free?-1:-.62,.34);
    const wrist=reach(matrices,1,arm,limbA,target,elbows);
    if(free)matrices[arm+2].copy(matrices[arm+1]);
    else{
      turn.makeBasis(back,finger.negate(),thumb.negate());
      Q.setFromRotationMatrix(turn);
      q.copy(still).slerp(Q,w);
      matrices[arm+2].makeRotationFromQuaternion(q).setPosition(end).multiply(shift.makeTranslation(-wrist.x,-wrist.y,-wrist.z));
    }
    // Feet on the floor, the pegs or across the deck.
    const foot=driver?def.feet[m]:null;
    let toe=0,tip=0;
    if(foot){
      hip(...foot,target);toe=def.toes[m];tip=def.pitch;
      // The right foot works the pedal.
      if(def.round&&m)tip-=.2*Math.max(0,s.throttle);
    }else if(v.kind==='cart'){
      hip(place[0]+side*.012,facing?.047:.0456,place[2]+(facing?.071:-.079),target);tip=.1;
    }else hip(place[0]+side*(v.spec.sea?.043:.011),v.spec.sea?.0565:.041,place[2]-(v.spec.sea?-.006:.092),target);
    // Both feet stay planted while a standing rider sinks or crouches.
    E.set(tip*w,toe*w,0,'YXZ');
    turn.makeRotationFromEuler(E);
    tmp.set(0,ankleHeight,0).applyMatrix4(turn);
    target.add(tmp);
    if(w<1){
      tmp.set(side*.055,ankleHeight,0);
      target.lerp(tmp,1-w);
    }
    knees.set(side*(stand?.12:v.spec.open?.34:.1)+(surf?-.8:0),stand?.05:.62,-1);
    const ankle=reach(matrices,0,leg,limbL,target,knees);
    matrices[leg+2].copy(turn).setPosition(end).multiply(shift.makeTranslation(-ankle.x,-ankle.y,-ankle.z));
  }
  pivot(15,1,-.006,.663,.092,0,0,0);
}
// The rider's origin: under their hips, turned with the vehicle.
const up=V(),lift=V();
export function seatRider(v,seat,who,orientation,position,quaternion){
  const {def}=v,place=seat?def.more[seat-1]:null;
  up.set(...(place?place.at:def.seat));
  up.y-=hipHeight*who;
  up.applyQuaternion(orientation);
  position.set(v.x+up.x,v.y+(v.hover||0)+up.y,v.z+up.z);
  quaternion.copy(orientation);
  if(place?.turn)quaternion.multiply(q.setFromAxisAngle(lift.set(0,1,0),place.turn));
}
// Ease the parts of the pose that react to the ride.
export function swayRider(v,dt){
  const s=v.sway||(v.sway={throttle:0,turn:0,sink:0,sinkRate:0,rise:0});
  const ease=(a,b,k)=>mix(a,b,1-Math.exp(-k*dt));
  s.throttle=ease(s.throttle,clamp(v.throttle,-1,1),5);
  s.turn=ease(s.turn,clamp(v.speed*v.yawRate*.62,-1,1),7);
  s.rise=ease(s.rise,v.air>.08?1:0,8);
  if(v.landing)s.sinkRate+=v.landing*.62;
  s.sinkRate+=(-s.sink*190-s.sinkRate*17)*dt;
  s.sink+=s.sinkRate*dt;
}
