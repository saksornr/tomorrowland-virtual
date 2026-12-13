// Run after bake.mjs. No dependencies beyond the compiler and Node 22+.
// The two scenes share static stage geometry but have different grounds.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir,availableParallelism} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {gzipSync,gunzipSync} from 'node:zlib';
import {landscape} from '../dist/island.js';
import {landmarks} from '../dist/rides.js';
import {reliefs} from '../dist/reliefs.js';
import {bowl} from '../dist/arena.js';
import {venue} from '../dist/venues.js';
import {stages} from '../dist/data.js';
import {geometryHash,lightField,setVisibility} from '../dist/lighting.js';
const dist=fileURLToPath(new URL('../dist/assets/',import.meta.url));
const src=fileURLToPath(new URL('bounce.cpp',import.meta.url));
const test=process.argv[2]==='--test';
const samples=test?512:Number(process.argv[2]||512);
if(!Number.isInteger(samples)||samples<8)throw Error('Pass at least 8 samples');
const dir=mkdtempSync(join(tmpdir(),'island-bounce-'));
const bin=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
function bake(scene,skip=0){
  const chunks=[];
  for(const b of scene){
    const {position,normal,surface,pigment,spill,access}=b.geometry.attributes;
    if(!access.array.some(x=>x<245))throw Error('Stale geometry. Run bake.mjs before bounce.mjs');
    const raw=b.geometry.index.array,filtered=new Uint32Array(raw.length);
    let length=0;
    for(let i=0;i<raw.length;i+=3){
      const type=surface.array[raw[i]*3];
      // Match porous canopy coverage in the sky visibility pass.
      if(type>=16&&type<=19&&((i*4727)%13)>4)continue;
      filtered[length++]=raw[i];filtered[length++]=raw[i+1];filtered[length++]=raw[i+2];
    }
    const header=new Uint32Array([b.count,length,geometryHash(b.geometry)]);
    chunks.push(...[header,position.array,normal.array,filtered.subarray(0,length),pigment.array,
      surface.array,access.array,spill.array].map(bin));
  }
  writeFileSync(join(dir,'scene'),Buffer.concat(chunks));
  const workers=String(Math.min(availableParallelism(),20));
  execFileSync(join(dir,'bounce'),[String(samples),String(skip)],{cwd:dir,stdio:'inherit',
    env:{...process.env,OMP_NUM_THREADS:workers}});
  return readFileSync(join(dir,'output'));
}
// Isolate direct emission, occlusion and interreflection on patches with
// known intensity bounds. Run quickly with node tools/bounce.mjs --test.
async function check(){
  const {default:assert}=await import('node:assert/strict');
  const {Batch,paint,lit}=await import('../dist/model.js');
  const black=0x000000;
  function plane(y,size,pigment,sign=1){
    const b=new Batch();
    b.root.patch(pigment,1,1,(u,v)=>[(2*u-1)*size,y,(1-2*v)*sign*size]);
    b.finish();
    lightField([]).illuminate(b);
    b.geometry.attributes.access.array.fill(0);
    return b;
  }
  const receiver=plane(0,.001,0xffffff);
  const detect=(...objects)=>Array.from(bake([receiver,...objects]).subarray(8,12));
  const emitter=paint(black,13,1,1);
  const panel=plane(1,4,emitter,-1),red=plane(1,4,lit(0xff0000,1),-1);
  const cover=plane(.2,6,black,-1),behind=plane(-1,20,emitter);
  const zero=[0,0,0,0];
  assert.deepEqual(detect(),zero);
  const [r,g,b,a]=detect(red);
  assert.deepEqual([g,b,a],[0,0,0]);
  assert(r>200);
  assert(detect(panel)[3]>240);
  assert.deepEqual(detect(panel,cover),zero);
  assert.deepEqual(detect(cover,red),zero);
  // Force a BVH split. The nearest surface wins regardless of input order.
  const distant=plane(2,4,lit(0x00ff00,1),-1);
  assert.deepEqual(detect(red,panel,distant,cover),zero);
  assert.deepEqual(detect(distant,panel,behind),detect(panel));
  assert.deepEqual(detect(behind),zero);
  assert(detect(behind,plane(.5,1,0xffffff,-1))[3]>160);
  console.log('Verified lamp colour, panel exposure, occlusion and indirect illumination.');
}

function render(){
  const island=[...landscape(),landmarks(),...stages.map((_,i)=>venue(i)),reliefs(readFileSync(join(dist,'reliefs.bin')))];
  const main=island.filter(b=>b.venue===0||b.relief),arena=bowl(),scene=[...island,arena];
  const field=lightField(scene.flatMap(b=>b.lights));
  for(const b of scene)field.illuminate(b);
  const sun=gunzipSync(readFileSync(join(dist,'visibility.bin')));
  setVisibility(scene,sun.buffer.slice(sun.byteOffset,sun.byteOffset+sun.byteLength));
  const raw=Buffer.concat([bake(island),bake([...main,arena],main.length)]);
  const packed=gzipSync(raw,{level:9});
  console.log(raw.length,'bytes packaged as',packed.length);
  writeFileSync(join(dist,'bounce.bin'),packed);
}
try{
  execFileSync('g++',['-O3','-ffast-math','-std=c++17','-march=native','-fopenmp',src,'-o',join(dir,'bounce')]);
  if(test)await check();
  else render();
}finally{
  rmSync(dir,{recursive:true,force:true});
}
