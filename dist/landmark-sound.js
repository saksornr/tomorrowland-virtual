// The handheld meters and the optional audio mix use the same sources.
import {clamp} from './model.js';
import {stops,wheel} from './routes.js';
import {cascadePoint} from './swell.js';

// Listen to the same places Kit asks us to record. Use the actual water
// impact lines and the point where a cabin passes the loading platform.
const falls=[cascadePoint(-1,0,1),cascadePoint(1,0,1)];
const fountain=stops.find(s=>s.type==='fountain');
const drive=[wheel.x+Math.sin(wheel.angle)*wheel.axle,wheel.y-wheel.r,wheel.z+Math.cos(wheel.angle)*wheel.axle];
export function landmarkLevels(ear){
  const x=ear.x,z=ear.z,y=(ear.y??1)+.207+(ear.air||0);
  const c=Math.cos(ear.yaw),s=Math.sin(ear.yaw);
  function path(px,py,pz,range){
    const dx=px-x,dz=pz-z,dy=py-y,d2=dx*dx+dz*dz+dy*dy;
    if(d2>=range*range)return [0,0];
    // A broad source pans gradually as the listener passes it. Keep a
    // little low-frequency sound behind the garden wall.
    let above=0;
    if(ear.field?.top)for(let i=1;i<8;i++){
      const u=i/8;
      above=Math.max(above,ear.field.top(x+u*dx,z+u*dz)-(y+u*dy));
    }
    const level=(1-d2/(range*range))**2*(1-.81*clamp(above*2.4));
    return [level,.78*(dx*c-dz*s)/Math.sqrt(d2+.39)];
  }
  const [a,pa]=path(...falls[0],5.5),[b,pb]=path(...falls[1],5.5);
  const [jet,pj]=path(fountain.x,1.49,fountain.z,3.63);
  const [motor,side]=path(...drive,4.97);
  const spray=jet*(ear.show?.79:.35),water=a+b+spray;
  return {water,pan:(a*pa+b*pb+spray*pj)/Math.max(.04,water),splash:a+b,motor,side};
}
