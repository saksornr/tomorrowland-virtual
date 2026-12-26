// Raw sandbox writes from the four archived web games. See CAMPAIGN.md.
// Load every system. By default use the fast jobs player for the rest of
// the story. FULL_GOLDEN=1 walks all the way with every system installed.
import {readFileSync} from 'node:fs';
import {assert,createWorld} from './harness.mjs';
import {jobs} from '../../dist/jobs.js';
import {story,byId} from '../../dist/missions.js';
import {play,playStep} from '../finale-play.mjs';

let seed=47;
Math.random=()=>{seed=seed*16807%2147483647;return seed/2147483647};
const full=process.env.FULL_GOLDEN==='1';
const choices={cable:'spare',feed:'live',drum:'badge',debt:'tips',vance:'poster',source:'cover',valve:'archive',
  gems:'steady',pattern:'sky',garden:'roots',floor:'fight',class:'rain',paint:'lane',colour:'show',
  soup:'walk',fare:'bait',broadcast:'raw',generator:'crew',load:'cart',backup:'solo',end:'tape'};
const ending={tape:'crowd',fight:'guards',crowd:'crowd',guards:'guards',solo:'solo'};

async function resume(saved,name){
  seed=47;
  const old=saved.jobs,cp=old.checkpoint;
  let w=createWorld({saved:structuredClone(saved)}),j=w.world.byId.jobs;
  w.world.save();
  const next=w.store.get('sandbox');
  // Old inventory, parking slots and records may gain fields.
  assert.partialDeepStrictEqual(next,saved);
  for(const [key,value] of Object.entries(old))assert.deepEqual(next.jobs[key],value,key);
  assert.equal(j.ending,ending[name]??null);
  assert.equal(j.crewRoom,old.done.filter(id=>['sound1','style1','street1'].includes(id)).length>=2);
  assert.equal(j.isUnlocked('finale'),['sound4','style4','street3'].every(id=>old.done.includes(id)));
  // Only actual choices count. The live build also stored dance scores
  // and the condition of fragile cargo among the flags.
  const routes=old.routes??old.done.flatMap(id=>byId.get(id).steps.filter(d=>d.do==='choose'&&d.flag in old.flags)
    .map(d=>d.flag+'='+old.flags[d.flag]));
  assert.deepEqual([...next.jobs.routes].sort(),[...routes].sort());
  assert.equal(j.running,!!cp);
  if(cp){
    assert.equal(j.active.def.id+'/'+j.active.data.checkpoint,name);
    assert.equal(j.active.elapsed,cp.elapsed);
    assert.equal(j.active.skipped,cp.skipped);
    const first=j.active.def.steps.find(d=>d.do==='choose');
    if(cp.route)assert.equal(j.active.flags[first.flag],cp.route);
    for(const [key,value] of Object.entries(cp.choices??{}))assert.equal(j.active.flags[key],value);
  }

  const answers={...choices,...j.flags,...j.active?.flags};
  // A finished save earns replay pay and reaches credits again.
  const pending=story.filter(d=>d.id!==cp?.job&&(!j.isDone(d.id)||d.id==='finale')).map(d=>d.id);
  if(cp)pending.unshift(cp.job);
  let earned=old.stats.earned;
  for(const id of pending){
    earned+=j.isDone(id)?400:byId.get(id).reward;
    if(!full&&!byId.get(id).contract&&w.world.byId.heat){
      w.world.leave();
      w=createWorld({only:[jobs],saved:w.store.get('sandbox')});
      j=w.world.byId.jobs;
    }
    assert.equal(j.current?.id??id,id);
    if(w.world.byId.heat)await play(w,{id,choices:answers});
    else{
      if(!j.active)assert(j.start(id),id);
      while(j.active)playStep({...w,j},answers);
    }
    assert(j.isDone(id),id);
  }
  const final=w.store.get('sandbox').jobs;
  assert.equal(j.count,story.length);
  assert.equal(final.ending,ending[name]??answers.backup);
  for(const [key,value] of Object.entries(old.flags))assert.equal(final.flags[key],value,key);
  assert.equal(final.checkpoint,null);
  assert.equal(final.stats.skipped,old.stats.skipped);
  assert.equal(final.stats.played,old.stats.played+pending.length);
  assert.equal(final.stats.earned,earned);
  assert.deepEqual(w.events.filter(e=>e.type==='cue'&&e.id==='credits').map(e=>[e.ending,e.end]),[[answers.backup,answers.end]]);
  w.world.leave();
}

const builds=['rollback','b61fad0','9e40179','a18f9c6','46d1cac'];
for(const rev of process.argv.length>2?process.argv.slice(2):builds){
  assert(builds.includes(rev),rev);
  const saves=JSON.parse(readFileSync(new URL('./golden/'+rev+'.json',import.meta.url)));
  if(rev!=='rollback'){
    assert.deepEqual(saves.new.jobs.done,[]);
    assert.deepEqual(saves.gate.jobs.done,['sound1','style1']);
    assert.equal(saves.ready.jobs.done.length,11);
    const ends=['b61fad0','9e40179'].includes(rev)?['tape','fight']:['crowd','guards','solo'];
    for(const key of ends)assert(saves[key].jobs.done.includes('finale'));
    const mid=Object.values(saves).flatMap(s=>s.jobs.checkpoint?.job??[]);
    const expected={b61fad0:[],'9e40179':['sound2'],a18f9c6:['sound2','style4','street3','finale'],
      '46d1cac':[...byId.keys()]};
    assert.deepEqual(new Set(mid),new Set(expected[rev]));
    for(const name of Object.keys(saves).filter(key=>key.includes('/')))
      assert.equal(!!saves[name].jobs.checkpoint,rev!=='b61fad0');
  }
  for(const [name,saved] of Object.entries(saves)){
    try{await resume(saved,name)}
    catch(error){console.error(rev,name);throw error}
  }
  console.log(rev,Object.keys(saves).length,'saves through credits');
}
