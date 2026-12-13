// Run with a fresh Node 22+ process, from any working directory. The native
// helper only needs a C++17 compiler with OpenMP. Artifacts are deterministic.
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {landscape} from '../dist/island.js';
import {landmarks} from '../dist/rides.js';
import {reliefs} from '../dist/reliefs.js';
import {bowl} from '../dist/arena.js';
import {venue} from '../dist/venues.js';
import {stages} from '../dist/data.js';
import {geometryHash} from '../dist/lighting.js';
const dist=fileURLToPath(new URL('../dist/assets/',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'island-bake-'));
const src=fileURLToPath(new URL('light.cpp',import.meta.url));
execFileSync('g++',['-O3','-ffast-math','-std=c++17','-march=native','-fopenmp',src,'-o',join(dir,'bake')]);
const list=[...landscape(),landmarks(),...stages.map((_,i)=>venue(i)),reliefs(readFileSync(join(dist,'reliefs.bin'))),bowl()];
function bake(scene,skip=0){
const chunks=[];
const bin=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
for(const b of scene){
  const {position,normal}=b.geometry.attributes;
  const h=geometryHash(b.geometry);
  console.log('batch',b.environment??(b.relief?'faces':(b.venue??'rig')),b.count,h);
  const raw=b.geometry.index.array,surface=b.geometry.attributes.surface.array;
  // Porous canopies let shafts of sun reach both leaves and the ground.
  const filtered=new Uint32Array(raw.length);
  let length=0;
  for(let i=0;i<raw.length;i+=3){
    const type=surface[raw[i]*3];
    if(type>=16&&type<=19&&((i*4727)%13)>4)continue;
    filtered[length++]=raw[i];filtered[length++]=raw[i+1];filtered[length++]=raw[i+2];
  }
  chunks.push(bin(new Uint32Array([b.count,length,h])),bin(position.array),bin(normal.array),bin(filtered.subarray(0,length)));
}
writeFileSync(join(dir,'scene'),Buffer.concat(chunks));
console.time('lighting');
execFileSync(join(dir,'bake'),[process.argv[2]||'72'],{cwd:dir,stdio:'inherit'});
const bytes=readFileSync(join(dir,'output'));
console.timeEnd('lighting');
return bytes.slice(skip);
}
// The extended audience space and the island cannot shadow each other.
const base=list.filter(b=>!b.concert),main=base.filter(b=>b.venue===0||b.relief);
const bytes=Buffer.concat([bake(base),bake([...main,list.at(-1)],main.reduce((n,b)=>n+b.count*2+8,0))]);
const out=gzipSync(bytes,{level:9});
console.log(bytes.length,'bytes packaged as',out.length);
writeFileSync(join(dist,'visibility.bin'),out);

