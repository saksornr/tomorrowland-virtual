// Reproduce the fixed-camera reference comparison from docs/PLAN.md.
import {open} from '../browser.mjs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const software=process.argv.includes('--software');
const game=await open({native:!software,gpu:software,dir:fileURLToPath(new URL('../../',import.meta.url)),
  page:'tools/gpu/rays.html?width=320&height=180&quality=1'});
async function measure(place,light,rain){
  await game.page.waitForFunction(()=>window.harness||window.failure,null,{timeout:120000});
  const result=await game.page.evaluate(async({place,light,rain})=>{
    if(window.failure)throw Error(window.failure);
    const h=window.harness;
    if(h.problems.length)throw Error(h.problems.join('\n'));
    h.look(...h.places[place]);
    h.setLight(light);
    h.state.rain=rain;
    await h.step();
    await h.reference(48);
    for(let i=0;i<31;i++)await h.step();
    return {comparison:await h.compare(true),flicker:await h.flicker(),problems:h.problems};
  },{place,light,rain});
  assert.deepEqual(result.problems,[]);
  assert(result.comparison.pixels>0&&Number.isFinite(result.comparison.error)&&Number.isFinite(result.flicker));
  return {place,light,rain,...result};
}
try{
  const results=[];
  if(process.argv.includes('--all')){
    for(const place of ['tidal','gate','square'])for(const light of ['gold','blue'])for(const rain of [1,0]){
      // Each case starts with the same ray sequence and empty history.
      if(results.length)await game.page.reload();
      results.push(await measure(place,light,rain));
    }
  }else results.push(await measure('tidal','gold',1));
  console.log(JSON.stringify(results,null,2));
}finally{await game.close()}
