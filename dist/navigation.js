import {coast,contour,islets} from './geography.js';
import {moorings} from './rides.js';
import {ports} from './routes.js';
import {sin,cos,clamp} from './model.js';

const reef=contour(coast,264).map(([x,z])=>[1.043*x,1.043*z]);
export const wakeInterval=.056,wakeLength=45;

// Sample the actual stern path on the physics clock. A curve follows a
// turn, then the wake drifts out and decays even when the launch stops.
export function recordWake(boat,dt){
  const marks=boat.wash;
  for(const point of marks)point.age+=dt;
  if(marks.length&&marks.at(-1).age>wakeInterval*wakeLength)marks.pop();
  if(boat.speed<=.139||marks.length&&marks[0].age<wakeInterval)return;
  const s=sin(boat.heading),c=cos(boat.heading);
  marks.unshift({x:boat.x+.214*s,z:boat.z+.214*c,s,c,age:0,power:clamp(boat.speed/2.89)});
}
const segments=reef.map(([x,z],i)=>{
  const next=reef[(i+1)%reef.length],dx=next[0]-x,dz=next[1]-z;
  return {x,z,dx,dz,inv:1/(dx*dx+dz*dz)};
});
export function water(x,z,r=.238){
  if(Math.abs(x)>30.5||Math.abs(z)>24.6)return false;
  for(const [a,b,size] of islets)if((x-a)**2+(z-b)**2<(size*1.058+r)**2)return false;
  for(const [a,b,angle,s] of moorings){
    const u=x-a,v=z-b;
    if(u*u+v*v>4)continue;
    const along=sin(angle)*u+cos(angle)*v,across=cos(angle)*u-sin(angle)*v;
    if((along/(s*1.46+r))**2+(across/(s*.453+r))**2<1)return false;
  }
  for(const p of ports){
    const u=x-p.end[0],v=z-p.end[1];
    const along=sin(p.angle)*u+cos(p.angle)*v,across=cos(p.angle)*u-sin(p.angle)*v;
    if(along>-.164*p.planks-r&&along<.083+r&&Math.abs(across)<p.w/2+r)return false;
  }
  if(Math.abs(x)>21||Math.abs(z)>17)return true;
  let inside=false;
  for(const e of segments){
    const X=x-e.x,Z=z-e.z;
    if((e.z>z)!==(e.z+e.dz>z)&&X<Z*e.dx/e.dz)inside=!inside;
    const u=clamp((X*e.dx+Z*e.dz)*e.inv);
    if((X-e.dx*u)**2+(Z-e.dz*u)**2<r*r)return false;
  }
  return !inside;
}
export function sailing(body,dx,dz){
  const steps=Math.ceil(Math.hypot(dx,dz)/.076);
  for(let i=0;i<steps;i++){
    const X=body.x+dx/steps,Z=body.z+dz/steps;
    if(water(X,Z)){body.x=X;body.z=Z}
    else if(dx&&water(X,body.z))body.x=X;
    else if(dz&&water(body.x,Z))body.z=Z;
    else return false;
  }
  return true;
}
