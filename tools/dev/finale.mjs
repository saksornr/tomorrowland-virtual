// Play the whole finale in the real game, once per ending, with every
// system installed. Reload in the blackout and check that it resumes.
//   node tools/dev/finale.mjs crowd /tmp/out [--gpu]
import {open} from '../browser.mjs';
import {play} from '../finale-play.mjs';
import assert from 'node:assert/strict';
const [ending='crowd',out='/tmp']=process.argv.slice(2).filter(a=>!a.startsWith('--'));
const vance={crowd:'poster',guards:'security',solo:'poster'}[ending],end=ending==='guards'?'fight':'tape';
const done=['sound1','sound2','sound3','sound4','style1','style2','style3','style4','street1','street2','street3'];
const g=await open({hash:'#roam/sunset',size:[640,360],quality:'0',gpu:process.argv.includes('--gpu'),
  storage:{sandbox:{cash:0,jobs:{done,flags:{vance}}}}});
const go=until=>g.page.evaluate(([code,arg])=>(0,eval)('('+code+')')(globalThis.tmr,arg),[String(play),{ending,end,until}]);
try{
  let r=await go('breakers');
  console.log(ending,'to the blackout',JSON.stringify(r));
  assert.equal(r.at,'breakers');
  await g.shot(out+'/'+ending+'-blackout.png');
  await g.page.reload();
  await g.page.waitForFunction(()=>globalThis.tmr?.world?.byId.jobs?.active&&document.body.classList.contains('ready')&&
    document.getElementById('island').dataset.people==='ready',null,{timeout:75000,polling:200});
  const again=await g.run(t=>({at:t.world.byId.jobs.active.data.checkpoint,power:t.world.byId.island.power}));
  console.log(ending,'after a reload',JSON.stringify(again));
  assert.deepEqual(again,{at:'breakers',power:'backup'});
  await g.frames(4);await g.shot(out+'/'+ending+'-resumed.png');
  r=await go('show');
  console.log(ending,'to the show',JSON.stringify(r));
  assert.equal(r.at,'show');
  await g.frames(4);await g.shot(out+'/'+ending+'-show.png');
  r=await go();
  console.log(ending,'to the end',JSON.stringify(r));
  assert.equal(r.ending,ending);assert.equal(r.power,'main');assert(r.cash>=1000);
  await g.page.waitForSelector('#intermission[open]',{timeout:15000});
  await g.shot(out+'/'+ending+'-credits.png');
  await g.key('Enter');await g.frames(4);
  const after=await g.run(t=>({open:document.querySelector('#intermission').open,power:t.world.byId.island.power,closing:t.world.byId.island.closing,
    enabled:t.world.enabled,saved:JSON.parse(localStorage.getItem('tmr.sandbox')).jobs.ending,backup:!!localStorage.getItem('tmr.sandbox-before-ending')}));
  console.log(ending,'after the credits',JSON.stringify(after));
  assert.equal(after.open,false);assert.equal(after.saved,ending);assert(after.backup);
  await g.shot(out+'/'+ending+'-after.png');
}finally{console.log(ending,'browser errors',g.errors.length,g.errors.slice(0,5));await g.close()}
