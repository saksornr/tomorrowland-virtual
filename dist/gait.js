import {PI,TAU,clamp,cos,sin,mix} from './model.js';
import {stairs} from './routes.js';

export const stature=.224,walkSpeed=.222,runSpeed=.652;
export const running=speed=>clamp((speed-walkSpeed)/(runSpeed-walkSpeed));
export const stepLength=run=>.095*(1+.581*run);
const contact=run=>.498-.198*run;
export function footfall(stride,speed){
  // Touchdown moves later in the stride as the airborne interval grows.
  return Math.floor(stride/PI-.5+contact(running(speed))+.00001);
}

export function tread(field,x,z){
  // The body moves up an invisible incline, while a shoe rests on the
  // horizontal surface of a particular step.
  for(const a of stairs){
    const dx=x-a.x,dz=z-a.z;
    if(Math.abs(dx)>3||Math.abs(dz)>3)continue;
    const u=dx*cos(a.angle)-dz*sin(a.angle),v=dx*sin(a.angle)+dz*cos(a.angle);
    if(Math.abs(u)<a.w*.5&&v>=0&&v<a.len){
      return a.y-a.h/a.n*(Math.floor(v*a.n/a.len)-.02);
    }
  }
  return field.floor(x,z);
}

// Ease onto a flight from either landing. The flat-ground stride is
// longer than three treads. Slow the approach and take one at a time,
// or two at a run, preserving the same stride clock through the change.
export function flightAt(x,z){
  for(const a of stairs){
    const dx=x-a.x,dz=z-a.z;
    if(Math.abs(dx)>3||Math.abs(dz)>3)continue;
    const u=dx*cos(a.angle)-dz*sin(a.angle),v=dx*sin(a.angle)+dz*cos(a.angle);
    if(Math.abs(u)>=a.w*.5||v<-.214||v>a.len+.214)continue;
    const blend=smooth((Math.min(v,a.len-v)+.214)/.14);
    return {a,v,blend,depth:a.len/a.n};
  }
}
export function stairPace(flight,heading,run){
  const base=run?runSpeed:walkSpeed;
  if(!flight)return base;
  const along=Math.abs(cos(heading-flight.a.angle));
  const slope=(run?5.946:2.618)*flight.depth;
  return mix(base,mix(base*.81,slope,smooth(along/.873)),flight.blend);
}
export function travelStep(flight,heading,run,sprint){
  const step=stepLength(run);
  if(!flight)return step;
  const along=Math.abs(cos(heading-flight.a.angle));
  const d=(sprint?2:1)*flight.depth/Math.max(.67,along);
  return mix(step,d,smooth(along/.64)*flight.blend);
}

// Locate the supporting shoe relative to the nearest riser. The whole
// sole has to clear it. The heel may overhang the tread on the way up.
function stairFoot(body,flight,yaw,turn,back,s,gait){
  const {a,v,depth}=flight,angle=yaw+turn-a.angle;
  const c=cos(angle),lateral=sin(angle);
  const center=v-stature*s*.055*sin(yaw-a.angle);
  const contact=stature*(Math.max(.108*c,-.044*c)+.034*Math.abs(lateral))+.00252;
  const step=travelStep(flight,body.heading,0,body.running);
  const t=((body.stride/PI+(s<0?1:0))%2+2)%2;
  const phase=t-.5;
  const moving=body.speed==null?gait:smooth(body.speed/.051)*clamp(gait*2);
  const distance=-phase*step*back;
  function place(reach){
    const pos=center-c*reach;
    const target=(pos-contact)/depth;
    const snap=smooth((Math.abs(c)-.56)/.33);
    let i=Math.floor(target);
    if(snap>.999)i=Math.round(target);
    if(i<0||i>=a.n){
      const top=i<0;
      if(!top&&snap>0&&pos-contact<a.len)reach+=(pos-contact-a.len)/c;
      // The marble landing and the timber pier can sit a few centimetres
      // above the bottom riser. Sample the actual walking surface there.
      const base=top?a.y:a.y-a.h;
      const x=body.x+stature*s*.055*cos(yaw)-reach*sin(yaw+turn);
      const z=body.z-stature*s*.055*sin(yaw)-reach*cos(yaw+turn);
      const h=body.field.floor(x,z);
      return {reach,h:Math.abs(h-base)<.036?Math.max(base,h):base};
    }
    if(snap>0)reach+=(pos-contact-i*depth)*snap/c;
    return {reach,h:a.y-a.h/a.n*(i-.02)};
  }
  const from=place(distance);
  const to=place(distance+2*step*back);
  const u=clamp(t-1.),goingUp=to.h>from.h;
  // Lift before clearing the next riser, transfer weight and then
  // place the foot. Reverse the order on the way down.
  const travel=goingUp?smooth((u-.19)/.81):smooth(u/.81);
  const span=body.running?.796:.706;
  const rise=goingUp?smooth(u/span):smooth((u+span-1)/span);
  const lift=sin(PI*u)**2*moving;
  const stand=u<.5?from:to;
  return {
    reach:mix(stand.reach,mix(from.reach,to.reach,travel),moving)/stature,
    roll:(goingUp?.091:-.107)*lift,
    lift:(mix(stand.h,mix(from.h,to.h,rise),moving)-body.y)/stature+lift*.085
  };
}

// At a landing the toe may already be on a step while the ankle is
// still above the plaza. Test the whole sole, including its rolled edge.
function support(body,yaw,turn,s,reach,roll){
  const c=cos(yaw+turn),a=sin(yaw+turn);
  const x=body.x+stature*(s*.055*cos(yaw)-reach*a);
  const z=body.z-stature*(s*.055*sin(yaw)+reach*c);
  const rise=sin(roll),level=cos(roll);
  function sample(across,along){
    const d=along*level-.052*rise;
    const h=tread(body.field,x+stature*(c*across-a*d),z-stature*(a*across+c*d));
    const delta=h-body.y;
    return Math.abs(delta)<.091?delta/stature-along*rise-.052*(1-level):-1;
  }
  // Include the trailing edge of the round heel pad. The hip and
  // ankle rotate on different axes when placing a foot at low speed.
  return Math.max(sample(-.013,.113),sample(.013,.113),sample(0,-.053),
    sample(-.034,.055),sample(.034,.055),sample(-.029,-.032),sample(.029,-.032));
}

// In stance the ankle travels backwards at exactly the ground speed.
// A cubic return meets the same velocity at toe-off and heel strike.
export function footTarget(stride,run,s){
  const t=(((stride+(s<0?PI:0))%TAU+TAU)%TAU)/PI;
  const half=contact(run),step=stepLength(run)/stature;
  let phase=t-.5;
  if(phase< -half)phase+=2;
  if(phase<=half){
    const roll=.143*smooth((.058-half-phase)/.058)-.257*smooth((phase-half+.092)/.092);
    return {reach:-step*phase,lift:0,roll,stance:true};
  }
  const span=2-2*half,u=clamp((phase-half)/span);
  const reach=mix(-half,half,smooth(u))-span*u*(u-1)*(2*u-1);
  const lift=(.084+.153*run)*sin(PI*u)**2;
  return {reach:step*reach,lift,roll:mix(-.257,.143,smooth(u))-.259*sin(PI*u),stance:false};
}
const smooth=u=>clamp(u)**2*(3-2*clamp(u));

// Lengths match the hip, knee and ankle bind positions in visitor.js.
const thigh=.23,shin=.226;
export function legs(body,gait,idle,jump,dance,run,beat=0){
  const angle=body.first?body.heading-body.yaw:0;
  const back=cos(angle)<0?-1:1;
  const turn=Math.atan2(back*sin(angle),back*cos(angle))*gait;
  const yaw=body.first?body.yaw:body.heading;
  const step=cos(body.stride);
  const flight=body.field&&!body.air&&flightAt(body.x,body.z);
  let height=mix(.45,mix(.448-.052*step*step,.371+.061*step*step,run),gait)-dance;
  const feet=[];
  for(const s of [-1,1]){
    const f=footTarget(body.stride,run,s);
    const timing=beat*.5+(s<0?.5:0);
    const phase=timing-Math.floor(timing);
    const u=smooth((phase-.032)/.413);
    const tap=(Math.floor(timing)&1)?u:1.-u;
    const playing=(body.dance||0)*(1.-gait)*(1.-jump);
    const raise=playing*sin(PI*u);
    let reach=f.reach*gait*back+s*playing*(.082*tap-.031)+s*idle*.044;
    let roll=f.roll*gait*back-.25*jump-.121*raise;
    const sole=(roll>=0?.031:-.078)*sin(roll);
    let floor=0;
    if(body.field&&!body.air){
      const x=body.x+stature*(s*.055*cos(yaw)-reach*sin(yaw+turn));
      const z=body.z-stature*(s*.055*sin(yaw)+reach*cos(yaw+turn));
      const diff=tread(body.field,x,z)-body.y;
      if(Math.abs(diff)<.042)floor=clamp(diff/stature,-.077,.139);
    }
    let lift=floor+sole+f.lift*gait+jump*(.112+.038*s)+raise*.035;
    if(flight){
      const stair=stairFoot(body,flight,yaw,turn,back,s,gait);
      reach=mix(reach,stair.reach,flight.blend);
      roll=mix(roll,stair.roll,flight.blend);
      lift=mix(lift,stair.lift+raise*.035,flight.blend);
      lift=Math.max(lift,support(body,yaw,turn,s,reach,roll));
    }
    const maxH=Math.sqrt(Math.max(0,(thigh+shin-.0002)**2-reach*reach));
    height=Math.min(height,maxH+lift);
    feet.push({reach,lift,roll});
  }
  for(const foot of feet){
    const h=height-foot.lift,r=foot.reach;
    const knee=Math.acos(clamp((h*h+r*r-thigh*thigh-shin*shin)/(2*thigh*shin),-.998,1));
    const hip=Math.atan2(r,h)+Math.atan2(shin*sin(knee),thigh+shin*cos(knee));
    foot.hip=hip;foot.knee=-knee;foot.ankle=knee-hip+foot.roll;
  }
  const climbing=flight?flight.blend*cos(body.heading-flight.a.angle):0;
  return {feet,pelvis:height-thigh-shin,turn,climbing};
}

// Place the mark at the centre of the sole on the same side and stride
// as the rig. This is called at touchdown, even between rendered frames.
export function stepMark(body,side){
  const gait=clamp(body.speed/.139);
  const {feet,turn}=legs(body,gait,1-gait,0,0,running(body.speed));
  const yaw=body.first?body.yaw:body.heading;
  const angle=yaw+turn;
  const reach=feet[side>0?1:0].reach+.024;
  const x=body.x+stature*(side*.055*cos(yaw)-reach*sin(angle));
  const z=body.z-stature*(side*.055*sin(yaw)+reach*cos(angle));
  const surface=body.field.surface(x,z);
  if(surface<2||Math.abs(body.field.floor(x,z)-body.y)>.034)return;
  return {x,z,angle,side,surface,time:body.time};
}
