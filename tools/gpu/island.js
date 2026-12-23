// The shipped island as mesh batches with their baked light, in Node or in a page.
import {stages} from '../../dist/data.js';
import {landscape} from '../../dist/island.js';
import {landmarks} from '../../dist/rides.js';
import {venue} from '../../dist/venues.js';
import {bowl} from '../../dist/arena.js';
import {reliefs} from '../../dist/reliefs.js';
import {lightField,setVisibility} from '../../dist/lighting.js';
import {zoneOf} from '../../dist/gpu/bvh.js';

// read: (name) => a promise of the unpacked asset as a Uint8Array
export async function island(read){
  const batches=[...landscape(),landmarks(),...stages.map((s,i)=>venue(i)),reliefs(await read('reliefs.bin')),bowl()];
  const lights=lightField(batches.flatMap(b=>b.lights));
  for(const b of batches)lights.illuminate(b);
  for(const [name,attribute] of [['visibility.bin','access'],['bounce.bin','transfer']]){
    const a=await read(name);
    setVisibility(batches,a.buffer.slice(a.byteOffset,a.byteOffset+a.length),attribute);
  }
  const zones={park:[],stage:[],bowl:[]};
  for(const b of batches)zones[zoneOf(b)].push(b);
  return {batches,zones,lights};
}
export async function readAsset(name){
  const {readFileSync}=await import('node:fs'),{gunzipSync}=await import('node:zlib');
  const data=readFileSync(new URL('../../dist/assets/'+name,import.meta.url));
  return data[0]===0x1f&&data[1]===0x8b?gunzipSync(data):data;
}
