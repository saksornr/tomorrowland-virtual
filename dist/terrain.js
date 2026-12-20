import {clamp,cos,sin} from './model.js';

// 16.7 cm horizontal cells and 2.1 cm vertical steps. A word holds ground
// height, pedestrian clearance, obstacle height and two surface bits
// (stone, timber, grass, sand) shared by footfalls and pathfinding.
export const scale=48,unit=384,width=48*scale,height=40*scale;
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
  const top=(x,z)=>{
    const cell=get(x,z);
    return ground(cell)+((cell>>11)&7)/8;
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
  // Sweep a short boom behind the player and retract it before a solid
  // surface. Three rays give the near plane clearance at grazing angles.
  function boom(x,y,z,yaw,tilt,length){
    const s=sin(yaw),c=cos(yaw);
    for(let d=.038;d<length;d+=.019){
      const along=cos(tilt)*d,h=y+sin(tilt)*d;
      for(let j=-1;j<=1;j++){
        const ceiling=top(x+along*s+j*.021*c,z+along*c-j*.021*s);
        if(ceiling>h-.021)return Math.max(.035,d-.049);
      }
    }
    return length;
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
  return {floor,top,valid,advance,boom,nearest,grid,surface:(x,z)=>get(x,z)>>14};
}
