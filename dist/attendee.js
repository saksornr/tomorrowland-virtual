import {sin,cos,clamp} from './model.js';
import {rake} from './geography.js';
import {stages} from './data.js';
import {stepLength,walkSpeed,running} from './gait.js';


// Stage coordinates are in 8 m units. The eye is 1.66 m above the same
// floor used by the audience, including the rake behind the mixing aisle.
export function startingSpot(stage){
  return {x:stage===0?-.41:0,z:stage===0?4.91:3.41,stride:0,speed:0,heading:stages[stage]?.angle||0};
}
export function eyes(stage,spot,motion=false){
  const s=stages[stage],c=cos(s.angle),a=sin(s.angle);
  const gait=motion?clamp(spot.speed/.208):0;
  const sway=gait*.0028*sin(spot.stride);
  const rise=gait*.0021*sin(2*spot.stride);
  const floor=stage===0?.013+rake(spot.x,spot.z):.01;
  return {
    x:s.x+(spot.x+sway)*c+spot.z*a,
    y:s.y+floor+.2075+rise,
    z:s.z+spot.z*c-(spot.x+sway)*a
  };
}

// Pivot the eyes over the collar as the visitor bends their neck.
// Stop short of solid geometry and keep the neutral sightline fixed.
export function lowerGaze(eye,tilt,yaw,speed,field){
  if(tilt<=.35)return eye;
  const f=clamp((tilt-.35)/1.018);
  const bend=1.324*f*f*(3-2*f);
  // The sprint leans the chest forward about 17 degrees. Follow that
  // shift as we look down so the eye stays in front of the collar.
  const reach=(.0164+.033*running(speed))*sin(bend);
  const drop=.0182*(1-cos(bend));
  const s=sin(yaw),c=cos(yaw);
  let k=1;
  if(field){
    for(let i=1;i<=5;i++){
      const d=reach*i/5+.009;
      if(field.top(eye.x-s*d,eye.z-c*d)>eye.y-drop-.021){k=(i-1)/5;break}
    }
  }
  eye.x-=s*reach*k;
  eye.z-=c*reach*k;
  eye.y-=drop*k;
  return eye;
}

// Move in the direction of the gaze, independent of pitch. Clamp in the
// venue's own frame so no camera can cross the apron or side barriers.
export function walk(stage,spot,yaw,right,forward,seconds=0){
  const a=yaw-stages[stage].angle;
  const dx=right*cos(a)-forward*sin(a),dz=-right*sin(a)-forward*cos(a);
  const main=stage===0;
  const length=Math.hypot(dx,dz);
  spot.speed=0;
  if(!length)return;
  const x0=spot.x,z0=spot.z;
  let distance=0;
  // Small substeps let diagonal movement slide along the staircase wall.
  const n=Math.ceil(Math.min(24,length)/.058);
  const scale=Math.min(1,24/length)/n;
  for(let i=0;i<n;i++){
    let x=clamp(spot.x+dx*scale,main?-3.83:-1.54,main?2.53:1.54);
    let z=clamp(spot.z+dz*scale,main?2.48:2.12,main?12.83:3.84);
    if(main&&x>.823&&x<1.331&&z<4.714){
      if(spot.z>=4.714)z=4.714;
      else x=spot.x<=.823?.823:1.331;
    }
    distance+=Math.hypot(x-spot.x,z-spot.z);
    spot.x=x;spot.z=z;
  }
  // Derive gait from accepted motion so the shoes follow a slide along
  // a barrier and both the limbs and step sounds stop at the rail.
  if(!distance)return;
  spot.stride+=distance*Math.PI/stepLength(0);
  spot.heading=stages[stage].angle+Math.atan2(x0-spot.x,z0-spot.z);
  if(seconds>0)spot.speed=Math.min(walkSpeed,distance/seconds);
}

// Use the usual target/distance representation for the published frame.
// Turning and zooming at head level do not translate the eye.
export function attendeeFrame(w,h,stage){
  const main=stage===0,spot=startingSpot(stage),eye=eyes(stage,spot);
  const portrait=clamp((1.24-w/h)*1.36);
  const angle=stages[stage].angle+Math.atan2(spot.x,spot.z)*.87,tilt=(main?-.284:-.326)+portrait*.078;
  const fov=(main?73:78)+portrait*13;
  const dist=spot.z/cos(tilt);
  return {x:eye.x-spot.z*sin(angle),y:eye.y-dist*sin(tilt),z:eye.z-spot.z*cos(angle),
    angle,tilt,dist,fov,lift:0,shift:0,map:0,cut:0,room:Number(main),fan:0};
}
