import {posix} from 'node:path';

// Keep actual ES module boundaries and import.meta.url for the radio worker.
// Order the local, acyclic graph so each import can refer to a single URL.
export function portableGraph(source){
  const entries=new Map(),visiting=new Set(),bundle=[];
  function visit(file){
    if(entries.has(file))return entries.get(file);
    if(visiting.has(file))throw Error('Circular reference in '+file);
    visiting.add(file);
    const code=source(file);
    const pieces=[];
    let start=0;
    for(const match of code.matchAll(/['"](\.\.?\/[a-zA-Z0-9_./-]+\.js)['"]/g)){
      pieces.push(code.slice(start,match.index+1),visit(posix.join(posix.dirname(file),match[1])));
      start=match.index+match[0].length-1;
    }
    pieces.push(code.slice(start));
    const index=bundle.push(pieces)-1;
    entries.set(file,index);
    visiting.delete(file);
    return index;
  }
  const main=visit('app.js');
  return {bundle,main,entries};
}
