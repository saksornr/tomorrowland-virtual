// Each contract starts in Free Roam. Give up, accept again, reload at
// the chosen branch and play the other route on a paid replay.
import {assert,createWorld} from './harness.mjs';
import {contracts,story} from '../../dist/missions.js';
import {play} from '../finale-play.mjs';

let seed=91;
Math.random=()=>{seed=seed*16807%2147483647;return seed/2147483647};
const ids=['sound5','sound6','style5','style6','street4','street5'];
assert.deepEqual(contracts.map(j=>j.id),ids);
const clean=(w,a)=>{
  assert(!a.crew.size&&!a.cast.size&&!a.things.size&&!a.off.length&&!a.load);
  assert(!w.world.byId.jobs.running);
  assert(![...w.world.puppets.list].some(p=>p.decoy||p.cast&&!['noi','bex'].includes(p.cast)));
  w.world.leave();
  assert.equal(w.world.puppets.list.size,0);
};
const [shard,count]=(process.env.SHARD??'0/1').split('/').map(Number);
for(const [n,job] of contracts.entries()){
  if(n%count!==shard)continue;
  const {id}=job,trace=!!process.env.TRACE;
  const d=job.steps.find(d=>d.do==='choose');
  const counts=story.filter(o=>o.thread===job.thread).map(o=>o.id);
  const partial=createWorld({saved:{jobs:{done:counts.slice(0,-1).concat(id)}}});
  const jobs=partial.world.byId.jobs;
  assert.equal(jobs.count,counts.length-1);
  assert.equal(jobs.ledger().contracts.done,1);
  assert(!jobs.crewRoom&&!jobs.isUnlocked('finale'));
  assert(!jobs.unlocks.includes('thread_'+job.thread));
  partial.world.leave();
  seed=99+n;
  const saved={cash:0,jobs:{done:story.map(j=>j.id),ending:'solo'}};
  let w=createWorld({saved}),j=w.world.byId.jobs;
  assert(j.list().find(j=>j.id===id).contract);
  assert.equal(j.completion(),1);
  assert.equal(j.ledger().contracts.done,0);
  assert(j.start(id));
  assert(j.running);
  const a=j.active;
  await play(w,{id,until:d.checkpoint,trace});
  assert(j.abandon());
  assert.equal(w.store.get('sandbox').jobs.checkpoint,null);
  assert.equal(j.flags[d.flag],undefined);
  assert.equal(j.ledger().routes.done,0);
  assert.equal(j.save().stats.earned,0);
  clean(w,a);
  for(const [i,o] of d.options.entries()){
    w=createWorld({saved:w.store.get('sandbox')});
    j=w.world.byId.jobs;
    const branch=job.steps.find(s=>s.if?.[1]===o.value),choices={[d.flag]:o.value};
    assert(j.start(id));
    const b=j.active;
    await play(w,{id,choices,until:branch.checkpoint,trace});
    const resume=w.store.get('sandbox');
    assert.equal(resume.jobs.checkpoint.route,o.value);
    assert.equal(resume.jobs.checkpoint.id,branch.checkpoint);
    assert(!w.events.some(e=>e.type==='payout'));
    w.world.leave();
    clean(w,b);
    w=createWorld({saved:resume});j=w.world.byId.jobs;
    const c=j.active;
    assert(j.running);
    assert.equal(c.data.checkpoint,branch.checkpoint);
    const amount=j.list().find(entry=>entry.id===id).reward;
    assert.equal(amount,i?Math.round(job.reward*.4):job.reward);
    // Incidents can start later in the same tick. Audit before they spawn.
    w.world.on('job',e=>{if(e.state==='done')assert(![...w.world.puppets.list].some(p=>p.decoy||p.cast&&!['noi','bex'].includes(p.cast)))});
    const result=await play(w,{id,choices,trace});
    if(id==='sound6')assert(result.sailed);
    const cleared=w.events.filter(e=>e.type==='job'&&e.state==='done');
    assert.deepEqual(cleared.map(e=>[e.id,e.first,e.reward]),[[id,!i,amount]]);
    assert.deepEqual(cleared[0].unlocks,[]);
    assert.deepEqual(w.events.filter(e=>e.type==='payout').map(e=>[e.job,e.first,e.amount]),[[id,!i,amount]]);
    assert.equal(j.flags[d.flag],d.options[0].value);
    assert.equal(j.ledger().routes.done,i+1);
    assert.equal(j.ledger().contracts.done,1);
    assert.equal(j.ledger().story.done,12);
    assert.equal(j.save().stats.earned,job.reward+(i?amount:0));
    assert.equal(j.save().stats.skipped,0);
    assert.equal(j.save().checkpoint,null);
    assert(j.list().find(entry=>entry.id===id).medal);
    assert(!w.events.some(e=>e.type==='crew'||e.type==='ending'));
    console.log(id,o.value,cleared[0].time.toFixed(1),'s',amount,'coins');
    w.world.leave();
    clean(w,c);
  }
}
