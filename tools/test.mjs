// Run every suite in its own process, a few at a time, and report each result.
// `node tools/test.mjs` runs all of them. `node tools/test.mjs play heat` runs a selection.
import {spawn} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import {fileURLToPath} from 'node:url';

const here=fileURLToPath(new URL('.',import.meta.url));
// Longest first, so that the remaining suites fill in around them.
const shards=6;
const split=name=>Array.from({length:shards},(_,i)=>name+':'+i);
const suites=[...split('steps'),...split('tests/playthrough'),'people','check','play','social','concert',
  ...readdirSync(here+'tests').filter(f=>f.endsWith('.mjs')&&!['harness.mjs','playthrough.mjs'].includes(f)).map(f=>'tests/'+f.slice(0,-4))];
const matches=(s,w)=>s===w||s==='tests/'+w||s.split(':')[0]===w||s.split(':')[0]==='tests/'+w;
const wanted=process.argv.slice(2);
const list=wanted.length?suites.filter(s=>wanted.some(w=>matches(s,w))):suites;
for(const w of wanted)if(!suites.some(s=>matches(s,w)))throw Error('Unknown suite '+w);
let failed=0;
const run=name=>new Promise(resolve=>{
  const start=Date.now(),out=[];
  const [file,shard]=name.split(':');
  const env={...process.env,CORE_ONLY:'1'};
  if(shard)env.SHARD=shard+'/'+shards;
  const child=spawn(process.execPath,[here+file+'.mjs'],{env});
  child.stdout.on('data',d=>out.push(d));child.stderr.on('data',d=>out.push(d));
  child.on('close',(code,signal)=>{
    // A child killed by a signal has a null exit code.
    if(code!==0)failed++;
    console.log((code!==0?'FAIL ':'pass ')+name+' '+((Date.now()-start)/1000).toFixed(1)+'s'+(signal?' '+signal:''));
    if(code!==0)console.log(Buffer.concat(out).toString().slice(-4000));
    resolve();
  });
});
const queue=[...list];
await Promise.all(Array.from({length:Math.max(1,Math.min(4,availableParallelism()))},async()=>{
  while(queue.length)await run(queue.shift());
}));
console.log(failed?failed+' of '+list.length+' suites failed':'All '+list.length+' suites passed');
process.exitCode=failed?1:0;
