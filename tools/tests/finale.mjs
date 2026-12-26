// Every ending from the first conversation to the credits, with all the real
// systems installed. campaign.mjs covers the branches with stand-ins.
import {assert,createWorld} from './harness.mjs';
import {play} from '../finale-play.mjs';
globalThis.requestAnimationFrame=f=>setImmediate(f);
let seed=7;
Math.random=()=>{seed=seed*16807%2147483647;return seed/2147483647};

const done=['sound1','sound2','sound3','sound4','style1','style2','style3','style4','street1','street2','street3'];
const last={crowd:'chorus',guards:'salute',solo:'encore'};
for(const [ending,vance,end] of [['crowd','poster','tape'],['guards','security','fight'],['solo','security','fight'],['solo','poster','tape']]){
  delete globalThis.finaleHeard;delete globalThis.finaleLog;
  const {world}=createWorld({saved:{cash:0,jobs:{done,flags:{vance}}}});
  if(end==='fight'){
    const at=await play({world},{ending,end,until:'fight'});
    assert.equal(at.at,'fight');
    // Vance's crew has to fight back, not wait to be hit.
    const crew=[...world.byId.jobs.active.crew].filter(a=>/nimbus|vance/.test(a.id));
    assert.equal(crew.length,3);
    for(const a of crew)assert(a.puppet.fighter?.hostile,a.id+' does not fight');
  }
  const r=await play({world},{ending,end});
  assert.equal(r.ending,ending,JSON.stringify(r));
  assert.equal(r.log.at(-1),last[ending]);
  assert.deepEqual(r.heard.filter(e=>e.startsWith('power')),['power:dark','power:backup','power:main']);
  assert.equal(r.heard.at(-1),'cue:credits');
  assert(r.cash>=1000);assert(r.venues.every(v=>v==='free'));
  world.leave();
  assert.equal([...world.puppets.list].length,0,'People left behind');
  console.log(ending,end,'passed');
}
