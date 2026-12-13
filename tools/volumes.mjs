// Build compact world-space acceleration structures for live secondary rays.
// A voxel stores either a conservative empty-space skip or a radiance index.
// Time of day, LED cue and real camera rays are evaluated in the fragment shader.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {T,clamp} from '../dist/model.js';
import {landscape} from '../dist/island.js';
import {landmarks,movement} from '../dist/rides.js';
import {venue} from '../dist/venues.js';
import {reliefs} from '../dist/reliefs.js';
import {stages} from '../dist/data.js';
import {lightField,setVisibility} from '../dist/lighting.js';
import {volumes,table,volumeBytes} from '../dist/tracing.js';
const asset=name=>new URL('../dist/assets/'+name,import.meta.url);
const world=[...landscape(),landmarks(),...stages.map((_,i)=>venue(i)),reliefs(readFileSync(asset('reliefs.bin')))];
const base=lightField(world.flatMap(b=>b.lights));
for(const batch of world)base.illuminate(batch);
const visibility=gunzipSync(readFileSync(asset('visibility.bin')));
setVisibility(world,visibility.buffer.slice(visibility.byteOffset,visibility.byteOffset+visibility.length));
// Capture the rides at rest. Boats have moving triangle instances in the
// real-time tracer and should not leave a second static impression.
const rides=[];
movement(b=>{
  const g=new T.Group();
  lightField(b.lights).illuminate(b);
  rides.push([b,g]);
  return g;
})(0);
for(const [b,g] of rides){
  if(b.vessel)continue;
  g.updateWorldMatrix(true,false);
  b.geometry.applyMatrix4(g.matrixWorld);
  world.push(b);
}

// Recursively bisect the highest-variance radiance axis. Values 1..31 are
// reserved for Chebyshev distances and 255 is an animated proscenium screen.
function quantize(samples,out){
  const regions=[samples];
  const split=region=>{
    const sum=new Float64Array(7),squares=new Float64Array(7);
    for(const item of region)for(let c=0;c<7;c++){
      const v=item[c];
      sum[c]+=v;squares[c]+=v*v;
    }
    let weight=0,axis=0;
    for(let c=0;c<7;c++){
      const v=squares[c]-sum[c]*sum[c]/region.length;
      if(v>weight){weight=v;axis=c}
    }
    region.weight=weight;region.axis=axis;region.mean=sum[axis]/region.length;
  };
  split(samples);
  while(regions.length<223){
    regions.sort((a,b)=>a.weight-b.weight);
    const r=regions.pop(),l=[],h=[];
    for(const item of r)(item[r.axis]<r.mean?l:h).push(item);
    if(!h.length||!l.length){regions.push(r);break}
    split(l);split(h);regions.push(l,h);
  }
  for(const [i,r] of regions.entries()){
    const id=32+i,sum=new Float64Array(7);
    for(const item of r){
      for(let c=0;c<7;c++)sum[c]+=item[c];
      item[7]=id;
    }
    for(let c=0;c<3;c++)for(let t=0;t<2;t++){
      out[(256*t+id)*4+c]=Math.round(sum[t*3+c]/r.length);
      out[(256*t+id)*4+3]=Math.round(sum[6]/r.length);
    }
  }
}
function bake(grid,scene){
  console.time(grid.name);
  const [w,h,d]=grid.size,[x0,y0,z0]=grid.origin,k=grid.scale,area=w*h;
  const out=new Uint8Array(volumeBytes(grid)),cells=out.subarray(table);
  const occupied=new Uint32Array(cells.length),samples=[];
  const sq=(x,y,z)=>x*x+y*y+z*z;
  for(const b of scene){
    const g=b.geometry,idx=g.index.array,{position,normal,pigment,surface,spill,access}=g.attributes;
    const p=position.array,n=normal.array;
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i]*3,u=idx[i+1]*3,v=idx[i+2]*3,type=surface.array[a];
      if(type===9||type>=16&&type<=19&&(i/3)%5>1)continue;
      const x=(p[a]-x0)*k,y=(p[a+1]-y0)*k,z=(p[a+2]-z0)*k;
      const ax=(p[u]-p[a])*k,ay=(p[u+1]-p[a+1])*k,az=(p[u+2]-p[a+2])*k;
      const bx=(p[v]-p[a])*k,by=(p[v+1]-p[a+1])*k,bz=(p[v+2]-p[a+2])*k;
      const steps=Math.max(1,Math.ceil(Math.sqrt(Math.max(sq(ax,ay,az),sq(bx,by,bz),sq(ax-bx,ay-by,az-bz)))*1.58));
      const emit=type===13?2:type===8?1.2:type<8?Math.min(2,surface.array[a+1]*.02):0;
      const priority=1+Math.round(emit*66)+Math.floor(12*clamp(.5+.5*n[a+1]));
      let id=0;
      for(let j=0;j<=steps;j++)for(let r=0;r<=steps-j;r++){
        const X=Math.floor(x+(ax*j+bx*r)/steps),Y=Math.floor(y+(ay*j+by*r)/steps),Z=Math.floor(z+(az*j+bz*r)/steps);
        if(X<0||Y<0||Z<0||X>=w||Y>=h||Z>=d)continue;
        const cell=X+Y*w+Z*area;
        if(cells[cell]>=priority)continue;
        cells[cell]=priority;
        if(type===13){occupied[cell]=0;continue}
        if(!id){
          const item=new Uint8Array(8);
          const contact=.28+.72*access.array[idx[i]*2]/255;
          const sun=access.array[idx[i]*2+1]/255*Math.max(0,-.611*n[a]+.619*n[a+1]-.494*n[a+2]);
          const sky=.5+.5*n[a+1];
          for(let c=0;c<3;c++){
            let albedo=pigment.array[a+c]/255;
            if(type===12)albedo*=.79;
            else if(type>=16&&type<=19)albedo*=[.27,.52,.25][c];
            const local=spill.array[a+c]/118;
            const noon=albedo*(contact*(.49+.39*sky)+sun*[.66,.49,.3][c]+emit*.37+.24*local);
            const dusk=albedo*(contact*(.105+[.217,.266,.406][c]*sky)+local*1.086+emit)+.117*local;
            item[c]=Math.min(255,Math.round(noon*159));
            item[c+3]=Math.min(255,Math.round(dusk*159));
          }
          item[6]=Math.round(emit*127);
          id=samples.push(item);
        }
        occupied[cell]=id;
      }
    }
  }
  quantize(samples,out);
  let hits=0;
  for(let i=0;i<cells.length;i++){
    if(!cells[i])continue;
    hits++;
    cells[i]=occupied[i]?samples[occupied[i]-1][7]:255;
  }
  // 26-connected two-sweep distance transform. Cyclic row borders can
  // only reduce a skip, so this never steps across a populated cell.
  const offsets=[1,w-1,w,w+1];
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)offsets.push(area+w*y+x);
  for(const step of [1,-1])for(let i=step>0?0:cells.length-1;i>=0&&i<cells.length;i+=step){
    if(cells[i]>31)continue;
    let closest=cells[i]||31;
    for(let j=0;j<13;j++){
      const value=cells[i-step*offsets[j]];
      if(value>31){closest=1;break}
      if(value&&value<closest)closest=value+1;
    }
    cells[i]=closest;
  }
  const packed=gzipSync(out,{level:9});
  console.log(grid.name,hits,'occupied cells,',out.length,'bytes,',packed.length,'packed');
  writeFileSync(asset(grid.name+'.rays'),packed);
  console.timeEnd(grid.name);
}
bake(volumes[0],world);
bake(volumes[1],world.filter(b=>b.venue===0));
