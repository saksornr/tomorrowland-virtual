// Fast, local integrity checks for the static release. Run with Node 22 or newer.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {days,stages,sets} from '../dist/data.js';
import {Radio,transport} from '../dist/radio.js';
import {T} from '../dist/model.js';
import {frame} from '../dist/view.js';
import {lightField,setVisibility} from '../dist/lighting.js';
import {landscape} from '../dist/island.js';
import {volumes,decodeVolume} from '../dist/tracing.js';
import {preciseUniforms,buildPrecision} from '../dist/precision.js';
import {landmarks,movement} from '../dist/rides.js';
import {venue} from '../dist/venues.js';
import {bowl} from '../dist/arena.js';
import {audience} from '../dist/crowd.js';
import {terrace} from '../dist/terrace.js';
import {reliefs} from '../dist/reliefs.js';
const dir=fileURLToPath(new URL('../dist/',import.meta.url));
const read=path=>readFileSync(dir+path);
const files=readdirSync(dir,{recursive:true});
const pictures=files.filter(f=>f.endsWith('.webp'));
for(const name of pictures){
 const data=read(name);
 assert.equal(data.toString('ascii',0,4),'RIFF',name);
 assert.equal(data.toString('ascii',8,12),'WEBP',name);
 assert.equal(data.readUInt32LE(4)+8,data.length,name);
}
const routes=['mainstage',...stages.map(s=>s.id).slice(1)];
const views=['island','island-day'];
for(const [i,route] of routes.entries()){
  for(const l of i?['day','gold']:['day','gold','blue']){
    for(let k=0;k<4;k++)views.push(route+'-'+l+'-'+k);
  }
}
for(const format of ['wide','tall','square'])for(const v of views){
  if(format==='square'&&!v.startsWith('island'))continue;
  const asset='assets/gallery/'+format+'/'+v+'.webp';
  assert(pictures.includes(asset),'Missing '+asset);
}
assert.equal(pictures.filter(f=>f.startsWith('assets/gallery/')).length,94);
for(const name of files.filter(f=>!f.startsWith('vendor/')&&f.endsWith('.js'))){
  const code=read(name).toString();
  for(const m of code.matchAll(/(?:from |import\()['"]\.\/([^'"]+)/g))assert(files.includes(m[1]),m[1]);
}
assert.equal(new Set(sets.map(s=>s.id)).size,75);
const radio=new Radio();
for(const [i,s] of stages.entries()){
  for(let d=0;d<days.length;d++){
    const rows=sets.filter(row=>row.stage===i&&row.day===d);
    assert.equal(rows.length,5);
    assert(rows.every(({start,end},k)=>start<end&&end<=1440&&(!k||start>=rows[k-1].end)));
  }
  radio.tune(i);
  const bpm=radio.bpm;
  assert.equal(Math.round(radio.duration*bpm/60),160);
  for(let bar=0;bar<40;bar++){
    const cue=transport({active:true,position:(bar*4+.001)*60/bpm,bpm,index:i});
    assert.equal(cue.thump>.961,!(bar>=16&&bar<22||bar===39));
    const later=transport({active:true,position:(bar*4+1)*60/bpm,bpm,index:i});
    assert.equal(later.blue>.85,bar>=8&&bar<16||bar>=24&&bar<32);
  }
}
for(const [w,h] of [[320,640],[393,852],[844,390],[768,1024],[1360,820],[1440,960],[2560,1080]]){
 for(let stage=-1;stage<stages.length;stage++){
  for(let shot=0;shot<4;shot++)for(const blue of [false,true]){
    const p=frame(w,h,stage,shot,false,blue);
    assert(Object.values(p).every(Number.isFinite));
    assert(p.dist>0&&p.fov>0&&p.fov<110);
    if(stage>=0)assert(p.y+p.dist*Math.sin(p.tilt)>stages[stage].y+.2);
  }
 }
}
const set=[...landscape(),landmarks(),...stages.map((s,i)=>venue(i)),reliefs(read('assets/reliefs.bin')),bowl()];
const sun=gunzipSync(read('assets/visibility.bin'));
const light=lightField(set.flatMap(b=>b.lights));
for(const b of set){
  const geo=b.geometry;
  light.illuminate(b);
  assert.equal(geo.getAttribute('position').count,b.count);
  assert(geo.getAttribute('position').array.every(Number.isFinite));
  assert(geo.getAttribute('normal').array.every(Number.isFinite));
  assert(geo.index.array.every(i=>i>=0&&i<b.count));
}
setVisibility(set,sun.buffer.slice(sun.byteOffset,sun.byteOffset+sun.byteLength));
for(const b of set)assert(b.geometry.getAttribute('access').array.some(x=>x<245),'Rebake stale lighting');
const indirectData=gunzipSync(read('assets/bounce.bin'));
setVisibility(set,indirectData.buffer.slice(indirectData.byteOffset,indirectData.byteOffset+indirectData.length),'transfer');
for(const batch of set){
  const transfer=batch.geometry.getAttribute('transfer');
  assert.equal(transfer.count,batch.count);
  assert(transfer.array.some(v=>v>0),'Missing radiance transfer');
  if(batch.relief)assert(transfer.array.some((v,i)=>i%4===3&&v>56),'Missing LED response on masks');
}
for(const grid of volumes){
  const bytes=gunzipSync(read('assets/'+grid.name+'.rays'));
  const {field,palette}=decodeVolume(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),grid);
  const cells=field.image.data;
  assert.equal(cells.length,grid.size.reduce((a,b)=>a*b));
  assert(cells.includes(255)&&cells.includes(1)&&!cells.includes(0));
  const [w,h]=grid.size;
  for(let i=0;i<cells.length;i+=13){
    if(cells[i]>31||cells[i]<2)continue;
    for(const delta of [1,w,w*h,w*h-w-1,1+w+w*h]){
      if(i+delta>=cells.length)continue;
      const next=cells[i+delta];
      assert(next<=31&&next>=cells[i]-1,'Unsafe ray step');
    }
  }
  assert(palette.image.data.some(v=>v>240));
}
const boats=[];
const move=movement(batch=>{
  const group=new T.Group();
  if(batch.vessel){light.illuminate(batch);boats.push({batch,group})}
  return group;
});
assert.equal(boats.length,7);
const trace=preciseUniforms(),sync=buildPrecision(trace,set,boats);
const packed=trace.nearTree.value.image.data;
assert(packed.every(Number.isFinite));
let facets=0;
for(const root of [...trace.glassRoots.value.toArray(),...trace.boatRoot.value]){
  assert(root>=0);
  const end=packed[4*root+3];
  assert(end>root&&end<=packed.length/4);
  for(let i=root;i<end;){
    const exit=packed[4*i+3],n=packed[4*i+7];
    assert(exit>i&&exit<=end&&n<=6);
    if(n)assert.equal(exit,i+2+3*n);
    facets+=n;i+=2+3*n;
  }
}
move(0);sync();
const first=trace.boatFrame.value.map(m=>m.clone());
move(2);sync();
for(const [i,m] of trace.boatFrame.value.entries()){
  assert(!m.equals(first[i]),'Stale reflection pose');
  assert(trace.boatPosition.value[i].clone().applyMatrix4(m).length()<1e-5);
}
console.log('Verified light transport, two ray volumes and',facets,'near-field triangles.');
const scene=new T.Scene(),camera=new T.PerspectiveCamera();
const screen={pixels:{value:900}};
const draw=audience(scene,light,screen);
const branches=terrace({}).geometry;
assert(branches.attributes.position.array.every(Number.isFinite));
for(const [w,h] of [[393,852],[1360,820],[1440,960]]){
 for(const [stage,shot,blue] of [[-1,0],[0,1],[0,0],[0,0,true],[0,2],[0,3],[2,1],[3,0]]){
  const {x,y,z,dist,tilt,fov,angle,room,lift}=frame(w,h,stage,shot,false,!!blue);
  const span=dist*Math.cos(tilt);
  camera.fov=fov;camera.aspect=w/h;camera.near=.134;camera.far=200;
  camera.position.set(x+span*Math.sin(angle),y+dist*Math.sin(tilt),z+span*Math.cos(angle));
  camera.lookAt(x,y,z);
  camera.updateMatrixWorld();camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[9]=lift;
  screen.pixels.value=h*.5*camera.projectionMatrix.elements[5];
  let last;
  for(const mode of [0,1,2]){
   draw(camera,mode,!!room);
   let count=0,calls=0;
   for(const m of scene.children){
    if(!m.visible||!m.geometry.instanceCount)continue;
    const n=m.geometry.instanceCount;
    assert(n<=m.geometry.attributes.place.count);
    count+=n;calls++;
   }
   assert(count>0&&count<=draw.population(!!room));
   assert(calls<=8);
   if(last!=null)assert.equal(last,count,'Changing quality must preserve actors');
   last=count;
  }
 }
}
const count=draw.population;
console.log({sets:sets.length,views:94,pictures:pictures.length,vertices:set.reduce((n,b)=>n+b.count,0),
  islandPeople:count(false),concertPeople:count(true)});
console.log('All camera presets, photos, lighting, geometry, schedules and beat cues passed.');

