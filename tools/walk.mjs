// Bake the actual unsimplified island geometry into a compact height field.
// A clearance mask is expanded by the radius of an upright visitor. A flood
// fill removes isolated triangles, rooftops and disconnected scenery.
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {landscape} from '../dist/island.js';
import {signFrames} from '../dist/signs.js';
import {landmarks} from '../dist/rides.js';
import {venue} from '../dist/venues.js';
import {sin,cos,clamp} from '../dist/model.js';
import {stages} from '../dist/data.js';
import {stairs,ports,entrance,stops} from '../dist/routes.js';
import {scale,unit,width,height,index,cellX,cellZ,clear,ground,terrain,bark} from '../dist/terrain.js';

const grid=new Uint16Array(width*height);
const solid=new Uint8Array(grid.length);
const finishes=new Uint8Array(grid.length);
const obstacles=new Uint8Array(grid.length);
const scene=[...landscape({collision:true}),landmarks(),...stages.map((_,i)=>venue(i))];
function sample(batch,walk){
  const {index,attributes:{position,surface}}=batch.geometry;
  const idx=index.array,p=position.array,labels=surface.array;
  const ranges=batch.walkable||[];
  let range=0,finish=0,kind=0;
  function write(k,value){
    const level=ground(grid[k]);
    if(walk){
      if(value>level){grid[k]=Math.round(unit*value);finishes[k]=finish}
    }else if(level){
      const dy=value-level;
      if(dy<.049||dy>1.09)return;
      obstacles[k]|=kind;
      if(dy<.257)solid[k]=1;
      if(dy<.63)grid[k]=Math.max(grid[k],(grid[k]&1023)+(Math.ceil(dy*8)<<11));
    }
  }
  // Thin vertical poles and handrails need edge coverage in addition to
  // the interior rasterizer, particularly when viewed edge-on from above.
  function edge(x,y,z,u,v,w){
    const n=Math.max(1,Math.ceil(1.23*Math.max(Math.abs(u-x),Math.abs(w-z))));
    for(let j=0;j<n;j++){
      const t=j/n;
      write(Math.floor(x+t*(u-x))+width*Math.floor(z+t*(w-z)),y+t*(v-y));
    }
  }
  for(let t=0;t<idx.length;t+=3){
    while(range<ranges.length&&ranges[range][1]<=t)range++;
    const marked=range<ranges.length&&ranges[range][0]<=t;
    if(marked!==walk)continue;
    const a=3*idx[t],b=3*idx[t+1],c=3*idx[t+2];
    const type=labels[a];
    kind=type===21?1:2;
    finish=type===4?1:type===22?2:type===23?3:0;
    if(type>=16&&type<=19||type===3)continue;
    const ya=p[a+1],yb=p[b+1],yc=p[c+1];
    if(!walk&&(Math.min(ya,yb,yc)>3.11||Math.max(ya,yb,yc)<.4))continue;
    const xa=p[a]*scale+width/2,xb=p[b]*scale+width/2,xc=p[c]*scale+width/2;
    const za=p[a+2]*scale+height/2,zb=p[b+2]*scale+height/2,zc=p[c+2]*scale+height/2;
    const A=xb-xa,B=xc-xa,C=zb-za,D=zc-za;
    const det=A*D-B*C;
    if(!walk){
      edge(xa,ya,za,xb,yb,zb);edge(xb,yb,zb,xc,yc,zc);edge(xc,yc,zc,xa,ya,za);
    }
    if(Math.abs(det)<.00001)continue;
    const right=Math.floor(Math.max(xa,xb,xc)-.5),end=Math.floor(Math.max(za,zb,zc)-.5);
    for(let j=Math.ceil(Math.min(za,zb,zc)-.5);j<=end;j++){
      const z=j+.5-za;
      for(let i=Math.ceil(Math.min(xa,xb,xc)-.5);i<=right;i++){
        const x=i+.5-xa;
        const u=(x*D-z*B)/det,v=(A*z-C*x)/det;
        if(u<-.000001||v<-.000001||u+v>1.000001)continue;
        write(i+j*width,ya+(yb-ya)*u+(yc-ya)*v);
      }
    }
  }
}
for(const b of scene)if(b.walkable)sample(b,true);
// Bridge the plank seams and use a continuous ramp beneath each flight
// for the camera. Foot placement still follows the rendered treads.
function rectangle(x,z,w,length,angle,write){
  const c=cos(angle),s=sin(angle),r=Math.ceil(scale*(w+length));
  const start=index(x,z);
  for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
    const k=start+i+j*width;
    const localX=cellX(k)-x,localZ=cellZ(k)-z;
    const u=localX*c-localZ*s,v=localZ*c+localX*s;
    if(Math.abs(u)<=w/2&&v>=-.019&&v<=length)write(k,u,v);
  }
}
for(const p of ports)rectangle(...p.base,p.w,.164*(p.planks-1)+.071,p.angle,k=>{
  grid[k]=Math.round(.372*unit);finishes[k]=1;
});
for(const a of stairs)rectangle(a.x,a.z,a.w,a.len+.016,a.angle,(k,u,v)=>{
  grid[k]=Math.round((a.y-clamp(v/a.len)*a.h)*unit);
  finishes[k]=0;
});
for(const b of scene)sample(b,false);
sample(signFrames(scene),false);
// Exclude backstage service spaces, including the gaps under high decks.
for(const [i,s] of stages.entries()){
  const back=i?2.08:6.4;
  rectangle(s.x-sin(s.angle)*back,s.z-cos(s.angle)*back,i?5.27:16,
    back+(i===0?1.891:i===2||i===4?1.877:1.684),s.angle,k=>solid[k]=1);
}
// The hidden vertical face of a plateau below a stair must not create a
// cross wall. Preserve a margin inside each of its two actual handrails.
for(const a of stairs)rectangle(a.x,a.z,a.w-.107,a.len+.057,a.angle,(k,u)=>{
  if(Math.abs(u)<a.w/2-.113){solid[k]=0;grid[k]&=1023}
});
for(let k=width+1;k<grid.length-width-1;k++){
  const v=ground(grid[k]);
  if(!v)continue;
  let blocked=false;
  for(let j=-2;j<=2&&!blocked;j++)for(let i=-2;i<=2;i++){
    const n=k+j*width+i;
    if(i*i+j*j>5)continue;
    if(solid[n]||Math.abs(v-ground(grid[n]))>.074){blocked=true;break}
  }
  if(blocked)grid[k]|=1024;
}
const field=terrain(grid.buffer);
const ids=new Uint8Array(grid.length),queue=new Int32Array(grid.length);
function flood(start,id){
  if(!clear(grid[start])||ids[start])throw Error('Inaccessible landing '+id);
  let count=1;queue[0]=start;ids[start]=id;
  for(let r=0;r<count;r++){
    const k=queue[r],y=ground(grid[k]);
    for(const d of [-1,1,-width,width]){
      const n=k+d;
      if(!ids[n]&&clear(grid[n])&&Math.abs(y-ground(grid[n]))<.063){
        ids[n]=id;queue[count++]=n;
      }
    }
  }
  return Math.round(64*count/(scale*scale));
}
console.log('Walkable square metres', [entrance,ports[3],ports[4]].map((p,i)=>flood(index(p.x,p.z),i+1)));
for(let k=0;k<grid.length;k++)if(grid[k]&&!ids[k])grid[k]|=1024;
for(const stop of stops){
  const {x,z,range}=stop,a=field.nearest(x,z,range);
  if(!a)throw Error('No route to '+stop.name);
  const id=ids[index(a.x,a.z)];
  if(id!==(stop.port===3||stop.id==='light'?2:stop.port===4||stop.id==='sunset'?3:1))throw Error('Disconnected '+stop.id);
  console.log(stop.name,id,a.x.toFixed(2),a.z.toFixed(2),field.floor(a.x,a.z).toFixed(2));
}
for(let k=0;k<grid.length;k++){
  if(clear(grid[k]))grid[k]|=finishes[k]<<14;
  // A wall, rock or railing sharing a trunk cell still stops the camera.
  else if(obstacles[k]===1&&grid[k]&1024)grid[k]|=bark;
}
const bytes=gzipSync(new Uint8Array(grid.buffer),{level:9});
console.log('Walk mesh',bytes.length,'bytes');
writeFileSync(new URL('../dist/assets/island.walk',import.meta.url),bytes);
