import {clamp,cos,sin} from './model.js';
import {markets} from './geography.js';

// Give the follow camera room under the market roofs. At the outer
// rim a walkable cell can have a high ceiling all the way to the player.
// Leave headroom for one grid cell at the edge of the canvas.
const roofs=markets.map(([x,z,s])=>({x,z,r2:(.963*s+.03)**2}));
function underRoof(x,z){
  for(const r of roofs){
    const dx=r.x-x,dz=r.z-z;
    if(dx*dx+dz*dz<r.r2)return true;
  }
  return false;
}

// 16.7 cm horizontal cells and 2.1 cm vertical steps. A word holds ground
// height, pedestrian clearance, obstacle height and two surface bits
// (stone, timber, grass, sand) shared by footfalls and pathfinding.
export const scale=48,unit=384,width=48*scale,height=40*scale;
// Blocked cells have no walking surface. One of those bits can mark a
// trunk for camera clearance without changing the physical height field.
export const bark=1<<14;
export const index=(x,z)=>Math.floor(x*scale+width/2)+width*Math.floor(z*scale+height/2);
export const cellX=i=>(i%width+.5-width/2)/scale;
export const cellZ=i=>(Math.floor(i/width)+.5-height/2)/scale;
export const ground=value=>(value&1023)/unit;
export const clear=value=>!!(value&1023)&&!(value&1024);

export function terrain(bytes){
  if(bytes.byteLength!==width*height*2)throw Error('Invalid island walk data');
  const grid=new Uint16Array(bytes);
  const get=(x,z)=>Math.abs(x)<24&&Math.abs(z)<20?grid[index(x,z)]:0;
  const floor=(x,z)=>ground(get(x,z));
  const top=(x,z,follow=false)=>{
    const cell=get(x,z);
    const height=(cell>>11)&7;
    if(follow&&height&&((cell&1024)&&(cell&bark)||underRoof(x,z)))return ground(cell);
    return ground(cell)+height/8;
  };
  // Reject ledges even if two walkable surfaces meet in adjacent cells.
  const valid=(x,z,y)=>{
    const cell=get(x,z);
    return clear(cell)&&(y==null||Math.abs(ground(cell)-y)<.063);
  };
  const advance=(body,dx,dz)=>{
    const steps=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))*scale*1.25);
    let moved=0;
    for(let j=0;j<steps;j++){
      const {x,z}=body,a=dx/steps,b=dz/steps;
      const y=floor(x,z);
      if(valid(x+a,z+b,y)){
        body.x+=a;body.z+=b;
      }else if(Math.abs(a)>Math.abs(b)&&valid(x+a,z,y))body.x+=a;
      else if(valid(x,z+b,y))body.z+=b;
      else if(valid(x+a,z,y))body.x+=a;
      moved+=Math.hypot(body.x-x,body.z-z);
    }
    return moved;
  };
  // The inner rays clear the near plane. The two wider pairs anticipate
  // corners before the shoulder camera itself swings into them.
  function boom(x,y,z,yaw,tilt,length,side=0,soft=false){
    const s=sin(yaw),c=cos(yaw),ct=cos(tilt),st=sin(tilt);
    const width=soft?3:1;
    let limit=length;
    for(let d=.038;d<limit+.035;d+=.018){
      const along=ct*d,h=y+st*d;
      for(let j=-width;j<=width;j++){
        const r=j*Math.abs(j)*.018;
        const edge=r+side*clamp((d-.158)/.22)*Math.min(1,d/length);
        const ceiling=top(x+along*s+edge*c,z+along*c-edge*s,soft);
        const gap=h-ceiling-.023;
        if(!soft){if(gap<0)return Math.max(.035,d-.049);continue}
        if(gap<.117)limit=Math.min(limit,Math.max(.035,d-.051)+
          Math.max(0,Math.abs(r)-.024)*3.2+Math.max(0,gap)*4);
      }
    }
    return limit;
  }
  function nearest(x,z,limit=1){
    let best=limit*limit,pos;
    const r=Math.ceil(limit*scale);
    const origin=index(clamp(x,-23.5,23.5),clamp(z,-19.5,19.5));
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      const k=origin+i+j*width;
      if(!clear(grid[k]))continue;
      const X=cellX(k),Z=cellZ(k);
      const dist=(X-x)**2+(Z-z)**2;
      if(dist<best){best=dist;pos={x:X,z:Z}}
    }
    return pos;
  }
  function surface(x,z){
    const v=get(x,z);
    return clear(v)?v>>14:0;
  }
  return {floor,top,valid,advance,boom,nearest,grid,surface};
}

// Smooth the change in length, never the yaw or the player's movement.
// Lift the eye over the shoulder when there is no room to back up.
export function followBoom(state,body,x,y,z,yaw,tilt,want,side=0){
  const limit=body.field.boom(x,y,z,yaw,tilt,want,side,true);
  const dt=body.time-state.time;
  if(body.reduced||state.time==null||dt<0||dt>.5)state.arm=limit;
  else if(limit<state.arm)state.arm=Math.max(limit,state.arm-dt*2.45);
  else state.arm+=(limit-state.arm)*(1-Math.exp(-5*dt));
  state.time=body.time;
  const t=clamp(1-state.arm/.285);
  state.rise=.208*t*t*(3-2*t);
  return state.arm;
}
