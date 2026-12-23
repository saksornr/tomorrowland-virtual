// Fast, local integrity checks for the static release. Run with Node 22 or newer.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cameraList,days,stages,sets} from '../dist/data.js';
import {Radio,transport} from '../dist/radio.js';
import {T} from '../dist/model.js';
import {frame} from '../dist/view.js';
import {addArchitecture,travelDetail} from '../dist/cache.js';
import {lightField,setVisibility,worldUniforms} from '../dist/lighting.js';
import {landscape} from '../dist/island.js';
import {volumes,decodeVolume} from '../dist/tracing.js';
import {preciseUniforms,buildPrecision,seaObjects,moored} from '../dist/precision.js';
import {ports} from '../dist/routes.js';
import {seaHeight} from '../dist/swell.js';
import {activities} from '../dist/activities.js';
import {landmarks,movement} from '../dist/rides.js';
import {venue} from '../dist/venues.js';
import {bowl} from '../dist/arena.js';
import {audience} from '../dist/crowd.js';
import {terrace} from '../dist/terrace.js';
import {residents,leads} from '../dist/leads.js';
import {reliefs} from '../dist/reliefs.js';
// tools/test.mjs runs these suites side by side in their own processes.
if(!process.env.CORE_ONLY)for(const suite of ['play','people','social','concert'])await import('./'+suite+'.mjs');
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
const views=['island','island-day',...residents.map(p=>p.id),...leads.map(p=>'play-'+p.id),
  'roam','roam-day','roam-blue','roam-eyes','roam-day-eyes','roam-blue-eyes'];
for(const route of routes){
  for(const l of ['day','gold','blue']){
    for(const k of cameraList(routes.indexOf(route)).keys())views.push(route+'-'+l+'-'+k);
    views.push(route+'-'+l+'-people');
  }
}
for(const format of ['wide','tall','square'])for(const v of views){
  if(format==='square'&&!v.startsWith('island'))continue;
  const asset='assets/gallery/'+format+'/'+v+'.webp';
  assert(pictures.includes(asset),'Missing '+asset);
}
const galleryCount=views.length*2+2;
assert.equal(pictures.filter(f=>f.startsWith('assets/gallery/')).length,galleryCount);
for(const name of files.filter(f=>!f.startsWith('vendor/')&&f.endsWith('.js'))){
  const code=read(name).toString();
  for(const m of code.matchAll(/(?:from |import\()['"](\.\.?\/[^'"]+)/g)){
    const path=posix.join(posix.dirname(name),m[1]);
    assert(files.includes(path),name+' imports '+path);
  }
}

const radio=new Radio();
for(const [i,s] of stages.entries()){
  for(let d=0;d<days.length;d++){
    const rows=sets.filter(row=>row.stage===i&&row.day===d);
    assert(rows.length>0,'Missing island stage '+i+' on '+days[d]);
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
  for(let shot=0;shot<cameraList(stage).length;shot++)for(const blue of [false,true]){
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
// Movement detail changes only the indices. It must not damage the
// original mesh or lose a streamed indirect-light update on restoration.
{
  const normal=new T.MeshBasicMaterial(),simple=new T.MeshBasicMaterial();
  const entries=addArchitecture(new T.Group(),set.find(b=>b.venue===0),normal);
  const lens=new T.PerspectiveCamera();
  lens.position.set(0,5,26);
  travelDetail(entries,lens,289,simple);
  let saved=0;
  for(const {geometry,mesh} of entries){
    const lod=mesh.geometry;
    assert.equal(lod.attributes.transfer,geometry.attributes.transfer);
    assert.equal(lod.index.count%3,0);
    assert(lod.index.array.every(i=>i<geometry.attributes.position.count));
    saved+=geometry.index.count-lod.index.count;
  }
  assert(saved>0,'Expected distant architecture to simplify');
  travelDetail(entries,lens,289,null);
  for(const {geometry,mesh} of entries){
    assert.equal(mesh.geometry,geometry);
    assert.equal(mesh.material,normal);
  }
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
assert.equal(boats.length,moored);
// Sweep both the visible rig and the submerged shell. A correct centre
// point alone does not prevent a rail clipping a pier as the hull rolls.
const point=new T.Vector3();
for(let i=0;i<54;i++){
  const time=i*1.3;
  move(time);
  for(const {group,batch} of boats){
    group.updateMatrix();
    const {position}=batch.geometry.attributes;
    const {x,z}=group.position;
    const piers=ports.filter(p=>Math.hypot(x-p.x,z-p.z)<4);
    let keel=Infinity;
    for(let j=0;j<position.count;j++){
      point.fromBufferAttribute(position,j).applyMatrix4(group.matrix);
      keel=Math.min(keel,point.y);
      for(const p of piers){
        const dx=point.x-p.end[0],dz=point.z-p.end[1];
        const s=Math.sin(p.angle),c=Math.cos(p.angle);
        const u=dx*s+dz*c,l=dx*c-dz*s;
        const clearance=Math.max(u-.082,-u-.164*(p.planks-.5),Math.abs(l)-p.w/2);
        assert(clearance>.043,'Rig overlaps '+p.name);
      }
    }
    assert(keel<seaHeight(x,z,time)-.04,'Sailboat above the wave');
  }
}
const trace={...worldUniforms(),...preciseUniforms()};
const sailing=activities(new T.Group(),trace,new T.MeshBasicMaterial(),boats);
assert.equal(boats.length,seaObjects);
const sync=buildPrecision(trace,set,boats);
assert.equal(new Set(trace.boatRoot.value.slice(0,moored)).size,1,'Repeated sailboat tree');
assert.equal(new Set(trace.jibColor.value.map(c=>c.toArray().join(','))).size,moored);
for(let i=0;i<moored;i++){
  const {surface,pigment}=boats[i].batch.geometry.attributes;
  const jib=surface.array.findIndex((v,k)=>k%3===0&&v===29)/3;
  assert(jib>=0&&point.fromBufferAttribute(pigment,jib).distanceTo(trace.jibColor.value[i])<1e-5,
    'Sail and reflection colours differ');
}
const packed=trace.nearTree.value.image.data;
assert(packed.every(Number.isFinite));
let facets=0;
for(const root of new Set([...trace.glassRoots.value.toArray(),...trace.boatRoot.value])){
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
assert.equal(trace.boatCount.value,7);
trace.roam.value=1;
const trial=i=>sailing({mode:'boat',x:i,y:.121,z:18.276,heading:1.2,speed:0,lean:0,steer:0,
  wash:[],trial:{index:i},time:0,show:0,beacon:0});
trial(1);sync();
assert.equal(trace.boatCount.value,seaObjects);
const first=trace.boatFrame.value.map(m=>m.clone());
move(2);trial(2);sync();
for(const [i,m] of trace.boatFrame.value.entries()){
  assert(!m.equals(first[i]),'Stale reflection pose');
  assert(trace.boatPosition.value[i].clone().applyMatrix4(m).length()<1e-5);
}
console.log('Verified light transport, two ray volumes and',facets,'near-field triangles.');
const scene=new T.Scene(),camera=new T.PerspectiveCamera();
const screen={pixels:{value:900}};
const counters=set.flatMap(b=>b.counters||[]);
assert.equal(counters.length,36);
const draw=audience(scene,light,screen,undefined,counters);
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
  draw(camera,0,!!room,null,true);
  const traveling=scene.children.reduce((sum,m)=>sum+(m.visible?m.geometry.instanceCount||0:0),0);
  assert.equal(last,traveling,'Distant animation must preserve the audience');
 }
}
const count=draw.population;
console.log({sets:sets.length,views:galleryCount,pictures:pictures.length,vertices:set.reduce((n,b)=>n+b.count,0),
  islandPeople:count(false),concertPeople:count(true)});
console.log('All camera presets, photos, lighting, geometry, schedules and beat cues passed.');
