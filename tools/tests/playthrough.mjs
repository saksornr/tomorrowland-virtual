// Full simulation, no substitutions. SHARD=i/6 plays one thread order.
// BALANCE=style3/average (or finale/careless etc.) runs the longer fight study.
import {readFileSync,writeFileSync} from 'node:fs';
import {assert,createWorld} from './harness.mjs';
import {story} from '../../dist/missions.js';
import {decodeStory,encodeStory} from '../../dist/story-file.js';
import {play} from '../finale-play.mjs';

let seed=7;
Math.random=()=>{seed=seed*16807%2147483647;return seed/2147483647};
const [shard,count]=(process.env.SHARD??'0/1').split('/').map(Number);
const orders=['sound style street','sound street style','style sound street','style street sound','street sound style','street style sound'];
const listeners=w=>[...w.listeners].filter(([,set])=>set.size).map(([key,set])=>[key,...set]);
const temporary=w=>[...w.puppets.list].filter(p=>p.decoy||p.cast&&!['noi','bex'].includes(p.cast));

// Seed 47. One row per job, one entry per step. To accept a deliberate
// change, run SHARD=0/6 WRITE_STORY_TRACE=1 node tools/tests/playthrough.mjs
// and review the diff before committing.
function record(world){
  const path=new URL('./golden/playthrough.json',import.meta.url),rows=[];
  let step,since;
  const off=world.on('job',e=>{
    assert.notEqual(e.state,'failed',e.reason);
    const a=world.byId.jobs.active;
    if(e.state==='started')rows.push([e.id,0,[]]);
    if(step&&a?.step===step.instance)return; // intermediate delivery stop
    const row=rows.at(-1);
    if(step){
      const entry=[step.id,+(world.time-since).toFixed(1)];
      if(step.flag)entry.push(step.flag+'='+step.flags[step.flag]);
      row[2].push(entry);
    }
    if(e.state==='done')row[1]=e.reward;
    step=a&&{instance:a.step,id:a.data.checkpoint,flag:a.data.flag,flags:a.flags};
    since=world.time;
  });
  return ()=>{
    off();
    if(process.env.WRITE_STORY_TRACE==='1'){
      writeFileSync(path,'[\n'+rows.map(r=>'  '+JSON.stringify(r)).join(',\n')+'\n]\n');
      return;
    }
    const expected=JSON.parse(readFileSync(path));
    assert.equal(rows.length,expected.length);
    for(const [i,[id,pay,steps]] of rows.entries()){
      const [job,reward,route]=expected[i];
      assert.deepEqual([id,pay,steps.length],[job,reward,route.length]);
      for(const [k,[key,time,answer]] of steps.entries()){
        const [name,seconds,choice]=route[k];
        assert.deepEqual([key,answer],[name,choice],id+' step '+(k+1));
        assert(Math.abs(time-seconds)<=Math.max(.5,seconds*.05),id+'/'+key+' took '+time+'s, expected '+seconds+'s');
      }
    }
  };
}
function audit(w,baseline=listeners(w.world)){
  // A nearby incident can borrow the very same props later in the tick.
  // Check the campaign at job completion, before those actors appear.
  const {world,events}=w,j=world.byId.jobs;
  const actors=new Set(),props=new Set(),runs=new Set();
  let finished=false;
  const check=e=>{
    if(e.state==='done'){
      const snapshot=listeners(world);
      // The observer in play() records cues through credits.
      const all=snapshot.find(([key])=>key==='*');
      assert.equal(all.length,baseline.find(([key])=>key==='*').length+1);
      all.pop();
      const onJob=snapshot.find(([key])=>key==='job');
      onJob.splice(onJob.indexOf(check),1);
      assert.deepEqual(snapshot,baseline);
      assert.equal(temporary(world).length,0);
      finished=true;
    }
    const a=j.active;
    if(!a)return;
    runs.add(a);
    for(const c of a.crew)actors.add(c.puppet);
    for(const t of a.things)props.add(t.mesh);
    if(a.load)props.add(a.load);
  };
  const watch=world.on('job',check);
  return ()=>{
    assert.equal(j.active,null);
    assert(finished);
    watch();
    if(!world.byId.incidents?.active)assert.deepEqual(listeners(world),baseline);
    for(const p of actors){
      assert(!world.puppets.list.has(p),p.cast);
      assert(!p.fighter,'Orphan fighter '+p.cast);
      assert.equal(p.props.length,0,p.cast);
    }
    for(const m of props)assert(!m.parent,'Prop still attached');
    for(const a of runs){
      assert(!a.load&&!a.crew.size&&!a.cast.size&&!a.things.size&&!a.off.length);
    }
    assert(!events.some(e=>e.type==='crime'&&e.victim?.decoy),'Water target reported a crime');
  };
}
async function campaign(i){
  seed=47+i;
  const w=createWorld(),{world,store,events}=w,{jobs,island}=world.byId;
  const backup=['crowd','guards','solo'][i%3];
  const choices={cable:i%2?'drum':'spare',gems:i%2?'steady':'race',soup:i%2?'walk':'scooter',
    drum:['pursuit','badge','diversion'][i%3],floor:i%2?'dance':'fight',paint:['disguise','dance','lane'][i%3],
    vance:backup==='guards'?'security':'poster',generator:['road','crew','waterfront','road','crew','waterfront'][i],
    backup,end:i%2?'fight':'tape'};
  for(const [flag,pair] of Object.entries({feed:['live','local'],debt:['tips','duel'],source:['cover','witness'],
    valve:['archive','band'],pattern:['sky','sea'],garden:['roots','cuttings'],class:['rain','new'],colour:['show','wear'],
    fare:['bait','line'],broadcast:['raw','edit'],load:['cart','flags']}))choices[flag]=pair[i%2];
  const compare=i===0?record(world):null;
  const times={},baseline=listeners(world);
  let earned=0,lost=0;
  for(const thread of [...orders[i].split(' '),'finale'])for(const job of story.filter(j=>j.thread===thread)){
    const check=audit(w,baseline),start=world.time,from=events.length;
    const result=await play(w,{id:job.id,choices,trace:!!process.env.TRACE});
    lost+=result.failedTime;
    times[job.id]=+(world.time-start-result.failedTime).toFixed(1);
    check();
    const during=events.slice(from),done=during.filter(e=>e.type==='job'&&e.state==='done');
    assert.deepEqual(done.map(e=>[e.id,e.first,e.reward]),[[job.id,true,job.reward]]);
    assert.deepEqual(during.filter(e=>e.type==='payout').map(e=>[e.job,e.first,e.amount]),[[job.id,true,job.reward]]);
    assert.deepEqual(during.filter(e=>e.type==='cash'&&e.reason===job.title).map(e=>e.amount),[job.reward]);
    assert(during.filter(e=>e.type==='job'&&e.state==='failed').length<3);
    assert.equal(store.get('sandbox').jobs.stats.earned,earned+=job.reward);
    assert.equal(store.get('sandbox').jobs.checkpoint,null);
    assert.equal(store.get('sandbox').jobs.stats.skipped,0);
    const saved=world.snapshot();
    assert.deepEqual(decodeStory(encodeStory(saved),world.field),JSON.parse(JSON.stringify(saved)),
      'Story file after '+job.id+' in '+orders[i]);
    if(job.id==='sound4'||job.id==='street1'&&choices.soup==='scooter'){
      const mount=during.find(e=>e.type==='mount'),exit=during.find(e=>e.type==='dismount');
      assert.equal(mount.kind,job.id==='sound4'?'cart':'scooter');
      assert(Math.hypot(mount.x-exit.x,mount.z-exit.z)>.5);
    }
    if(job.id==='style3'&&choices.floor==='fight'||job.id==='finale'&&choices.end==='fight'){
      assert(during.some(e=>e.type==='punch'&&e.by===w.journey));
      assert(during.some(e=>e.type==='punch'&&e.by?.cast));
    }
    if(job.id==='style4'&&choices.paint!=='lane')assert(during.some(e=>e.type==='soak'&&e.target.decoy));
    if(job.id==='street3'&&choices.generator==='waterfront')assert(result.sailed);
  }
  assert.equal(jobs.count,12);
  assert.equal(jobs.ledger().story.done,12);
  assert.equal(jobs.ledger().contracts.done,0);
  assert.equal(jobs.ledger().routes.done,Object.keys(choices).length);
  assert.equal(jobs.ledger().routes.total,58);
  assert.equal(jobs.crewRoom,true);
  assert.deepEqual(events.filter(e=>e.type==='crew').map(e=>e.open),[true]);
  for(const key of ['thread_style','thread_sound','thread_street'])assert(jobs.unlocks.includes(key));
  assert.equal(jobs.running,false);
  for(const [key,value] of Object.entries(choices))assert.equal(jobs.flags[key],value,key);
  assert.equal(jobs.ending,backup);
  assert.equal(store.get('sandbox').jobs.ending,backup);
  assert.deepEqual(events.filter(e=>e.type==='ending').map(e=>e.id),[backup]);
  assert.deepEqual(events.filter(e=>e.type==='cue'&&e.id==='credits').map(e=>e.ending),[backup]);
  assert.equal(island.power,'main');
  assert.deepEqual(island.venues.map(v=>v.control),Array(5).fill('free'));
  console.log(i,orders[i],times,(world.time-lost).toFixed(1),'seconds, retries',lost.toFixed(1),events.filter(e=>e.type==='job'&&e.state==='failed').map(e=>e.reason));
  assert(world.time-lost>=90*60,'The story fell below 90 minutes');
  compare?.();
  w.run(37,10);assert(!island.busy);
  world.leave();assert.equal(world.puppets.list.size,0);
}

if(!process.env.BALANCE)for(let i=shard;i<6;i+=count)await campaign(i);

// The only injected stimulus is an alarm at the player's actual position.
// Guards must find, grab, fine and release them. No fabricated custody events.
async function arrests(id,until,choices,cash){
  seed=103;
  const done=story.filter(j=>j.id!==id&&j.id!=='finale').map(j=>j.id);
  const w=createWorld({saved:{cash,jobs:{done,flags:{vance:'poster'}}}});
  const {world,events,journey:p}=w,{jobs:j,heat,island}=world.byId;
  const check=audit(w);
  await play(w,{id,until,choices});
  const a=j.active;
  const waitFor=test=>{
    for(let i=0;i<600&&!test();i++)w.run(.1,10);
    assert(test(),id+' '+a.state+' '+a.current.objective+' '+heat.stars+' '+heat.custody.phase);
  };
  for(let arrest=1;arrest<=3;arrest++){
    waitFor(()=>!heat.custody.immune);
    if(id==='finale'){assert.equal(island.power,'dark');assert(island.busy)}
    const step=a.index,load=a.load,before=a.things.size,crew=a.crew.size;
    heat.add(3,'Security drill');
    waitFor(()=>heat.custody.active);
    p.use();
    waitFor(()=>events.filter(e=>e.type==='busted').length===arrest);
    assert.equal(a.current.reason,'Security stopped the job');
    assert(!a.load&&!a.crew.size&&!a.off.length);
    assert.equal(temporary(world).length,0);
    waitFor(()=>!heat.custody.active);
    assert.equal(events.filter(e=>e.type==='busted').length,arrest);
    assert.equal(events.filter(e=>e.type==='released').length,arrest);
    assert.equal(a.fails,arrest);
    if(load)assert(!load.parent);
    if(arrest===3){assert.equal(a.current.options.length,2);assert(j.choose(0))}
    waitFor(()=>a.state==='active');
    assert.equal(a.index,step);
    assert.equal(a.things.size,before);
    assert.equal(a.crew.size,crew);
    assert.equal(world.cash,0);
  }
  await play(w,{id,choices});
  check();
  assert(j.isDone(id));
  assert.equal(j.save().stats.skipped,0);
  assert.equal(events.filter(e=>e.type==='job'&&e.state==='done').length,1);
  assert.equal(island.power,'main');
  w.run(37,10);assert(!island.busy);
  world.leave();assert.equal(world.puppets.list.size,0);
}
if(!process.env.BALANCE){
  if(shard===0)await arrests('sound1','deliver',{cable:'drum',feed:'live'},30);
  if(1%count===shard)await arrests('style4','wash',{paint:'disguise',colour:'wear'},0);
  if(2%count===shard)await arrests('finale','cool',{backup:'crowd',end:'tape'},0);
}

// Exercise a second choice and a moving scene with an occupied loan and
// the real vehicle, guard and crew systems. A fresh process only gets JSON.
async function recovery(){
  seed=501;
  const id='street3',choices={generator:'crew',load:'cart'};
  const done=story.filter(d=>d.id!==id&&d.id!=='finale').map(d=>d.id);
  let w=createWorld({saved:{cash:0,jobs:{done}}});
  const checkLoan=()=>{
    const horn=w.events.find(e=>e.type==='horn'&&e.vehicle===w.world.byId.jobs.active.lent);
    assert(horn?.kind==='cart');
    assert(w.events.some(e=>e.type==='dismount'&&e.vehicle===horn.vehicle));
  };
  for(const abandon of [true,false]){
    const {world,events,store}=w,j=world.byId.jobs;
    await play(w,{id,choices,until:'battery'});
    checkLoan();
    const a=j.active;
    w.run(1,10);
    assert(a.step.progress>0);
    assert(j.running);
    assert(!events.some(e=>e.type==='payout'));
    if(abandon){
      const loan=a.lent;
      assert(j.abandon());
      assert.equal(j.save().checkpoint,null);
      assert.equal(j.save().stats.failed,1);
      assert(!j.running&&!j.isDone(id));
      assert(!world.byId.vehicles.list().includes(loan));
      assert.equal(temporary(world).length,0);
    }
    world.leave();
    assert.equal(world.puppets.list.size,0);
    assert(!a.crew.size&&!a.off.length&&!a.things.size&&!a.load);
    w=createWorld({saved:JSON.parse(JSON.stringify(store.get('sandbox')))});
    const next=w.world.byId.jobs;
    assert.equal(next.running,!abandon);
    if(!abandon){
      assert.equal(next.active.data.checkpoint,'battery');
      assert.equal(next.active.flags.generator,'crew');
      assert.equal(next.active.step.progress,0);
    }
  }
  await play(w,{id,choices,until:'parallel'});
  const cp=w.store.get('sandbox');
  assert.equal(cp.jobs.checkpoint.choices.load,'cart');
  w.world.leave();
  w=createWorld({saved:cp});
  const j=w.world.byId.jobs;
  assert.equal(j.active.flags.load,'cart');
  await play(w,{id,choices});
  assert(j.isDone(id));
  assert.equal(j.flags.load,'cart');
  assert.equal(j.save().stats.earned,370);
  assert.equal(j.save().checkpoint,null);
  assert.deepEqual(w.events.filter(e=>e.type==='payout').map(e=>[e.job,e.amount,e.first]),[[id,370,true]]);
  w.world.leave();
  assert.equal(w.world.puppets.list.size,0);
}
if(!process.env.BALANCE&&4%count===shard)await recovery();

// Each sample starts in a fresh world. Reach Eight Counts on foot and
// reload the game's own pre-fight save for the longer finale.
if(process.env.BALANCE){
  const [id,profile]=process.env.BALANCE.split('/');
  assert(['style3','finale'].includes(id)&&['careless','average','careful'].includes(profile));
  const done=story.filter(j=>j.id!==id&&j.id!=='finale').map(j=>j.id);
  const saved={jobs:{done,flags:{vance:'poster'}}};
  if(id==='finale'){
    const w=createWorld({saved});
    await play(w,{ending:'crowd',end:'fight',until:'fight'});
    saved.jobs.checkpoint=w.store.get('sandbox').jobs.checkpoint;
    w.world.leave();
  }
  const outcomes=[0,0,0,0];
  for(let i=0;i<100;i++){
    seed=7001+7919*i;
    const w=createWorld({saved});
    if(id==='style3')await play(w,{id,choices:{floor:'fight'},until:'brawl'});
    assert.equal(w.world.byId.jobs.active.data.do,'brawl');
    const {failures}=await play(w,{id,profile,fightOnly:true});
    outcomes[failures]++;
    w.world.leave();
  }
  console.log(id,profile,'won first, second, third, offered skip',outcomes);
}
