// A free roam world without a renderer, on the walk mesh that ships.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {T} from '../../dist/model.js';
import {terrain} from '../../dist/terrain.js';
import {Journey} from '../../dist/journey.js';
import {Sandbox} from '../../dist/sandbox.js';
import {systems} from '../../dist/systems.js';
import {lightField,sceneMaterial,worldUniforms} from '../../dist/lighting.js';

const data=gunzipSync(readFileSync(new URL('../../dist/assets/island.walk',import.meta.url)));
export const field=terrain(data.buffer.slice(data.byteOffset,data.byteOffset+data.length));
export {assert,T};
// only: factories to load in place of every system
export function createWorld({only=systems,saved=null}={}){
  const U=worldUniforms(),notes=[],store=new Map(saved?[['sandbox',saved]]:[]);
  const journey=new Journey(field,()=>{},{});
  const world=new Sandbox({journey,field,parent:new T.Group(),scene:new T.Scene(),U,
    lights:lightField([]),material:sceneMaterial(U),boats:[],
    storage:{get:k=>store.get(k)??null,set:(k,v)=>store.set(k,structuredClone(v))},toast:t=>notes.push(t)});
  for(const s of only)world.add(s);
  world.enter();
  const events=[];
  world.on('*',e=>events.push({...e}));
  // Advance everything the way view.js does.
  const run=(seconds,hz=60,each)=>{
    for(let i=0;i<Math.round(seconds*hz);i++){
      journey.update(1/hz);world.update(1/hz,world.time);
      each?.(i);
    }
  };
  return {world,journey,events,notes,store,run};
}
