// Start the large scene files while the rest of the module graph loads.
// A fetch preload can be discarded before the renderer asks for it. Keep
// the actual responses so the decoder uses the same network streams.
import {media} from './media.js';

export const sceneFiles=['reliefs.bin','island.walk','visibility.bin','bounce.bin','people.bin'];
const pending=new Map();
let started=false;

export function preloadScene(){
  if(started)return;
  started=true;
  for(const name of sceneFiles){
    const priority=name==='bounce.bin'||name==='people.bin'?'low':'auto';
    const controller=new AbortController();
    // A fetch can fail before the renderer has attached its error handlers.
    const response=fetch(media(name),{priority,signal:controller.signal}).catch(()=>null);
    pending.set(name,{controller,response});
  }
}

export function discardSceneFiles(){
  started=true;
  for(const {controller} of pending.values())controller.abort();
  pending.clear();
}

export async function asset(name){
  started=true;
  const early=pending.get(name);
  pending.delete(name);
  // Each body has one consumer. A replacement renderer needs a fresh one.
  const response=await (early?.response??fetch(media(name)));
  if(!response?.ok)throw Error(name+' could not load');
  return response;
}
