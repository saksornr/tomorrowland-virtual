import {readFileSync} from 'node:fs';
import {assert,createWorld} from './harness.mjs';
import {jobs} from '../../dist/jobs.js';
import {ports} from '../../dist/routes.js';
import {story} from '../../dist/missions.js';
import {playStep as play} from '../finale-play.mjs';

let seed=327;
Math.random=()=>{seed=seed*16807%2147483647;return seed/2147483647};
const backupKey='sandbox-before-ending';
function open(saved={cash:0},dispatch=false){
  const calls=[];
  const island=world=>{
    world.on('cue',e=>calls.push(e.id));
    return {id:'island',dispatch(kind){calls.push(kind);return dispatch},dismiss(){calls.push('dismiss')}};
  };
  const heat=()=>({id:'heat',conceal(seconds,reason){assert(seconds>0&&reason);calls.push('coat')}});
  const w=createWorld({only:[island,heat,jobs],saved:structuredClone(saved)});
  const j=w.world.byId.jobs;
  w.world.on('ending',e=>{
    const data=w.store.get('sandbox').jobs;
    assert.equal(data.ending,j.ending);
    assert(data.done.includes('finale'));
    assert.equal(data.checkpoint,null);
    assert(!w.events.some(ev=>ev.type==='cue'&&ev.id==='credits'&&ev.ending===e.id));
  });
  return {...w,j,calls};
}
function reopen(w){
  const cp=w.store.get('sandbox').jobs.checkpoint;
  const next=open(w.store.get('sandbox'),true);
  assert.equal(next.j.active?.data.checkpoint,cp.id);
  assert.equal(next.j.current.objective,w.j.current.objective);
  assert.deepEqual([...next.j.active.cast.keys()],[...w.j.active.cast.keys()]);
  assert.equal(next.world.cash,w.world.cash);
  if(w.j.active.power)assert.equal(next.calls[0],w.j.active.power);
  return next;
}


const orders=['sound style street','sound street style','style sound street','style street sound','street sound style','street style sound'];
const snapshots=new Map();
for(const [i,order] of orders.entries()){
  const backup=['crowd','guards','solo'][i%3];
  const choices={cable:'spare',gems:'steady',soup:'walk',drum:'badge',floor:'fight',
    vance:backup==='guards'?'security':'poster',paint:['disguise','dance','lane'][i%3],
    feed:i%2?'live':'local',debt:i%2?'duel':'tips',source:i%2?'cover':'witness',valve:i%2?'band':'archive',
    pattern:i%2?'sky':'sea',garden:i%2?'roots':'cuttings',class:i%2?'new':'rain',colour:i%2?'wear':'show',
    fare:i%2?'line':'bait',broadcast:i%2?'edit':'raw',load:i%2?'flags':'cart',
    generator:['crew','road','waterfront','road','crew','waterfront'][i],backup,end:i%2?'fight':'tape'};
  let w=open(),earned=0;
  for(const thread of [...order.split(' '),'finale']){
    for(const job of story.filter(d=>d.thread===thread)){
      assert(w.j.start(job.id),job.id);
      while(w.j.active){
        const cp=w.j.active.data.checkpoint;
        if(cp){
          const key=job.id+'/'+cp;
          if(!snapshots.has(key))snapshots.set(key,w.store.get('sandbox'));
          if(i<3||cp==='cool'||cp==='starter')w=reopen(w);
          if(['defence','ready','cool'].includes(cp)){
            const before=w.world.puppets.list.size;
            w.world.emit('confiscate');w.world.emit('busted');
            assert.equal(w.j.active.fails,1);
            assert(w.j.retry());
            assert.equal(w.world.puppets.list.size,before);
            if(cp==='cool'&&backup!=='solo')assert(w.calls.includes(backup));
          }
          if(job.id==='style4'&&cp==='wash')assert(w.calls.includes('coat'));
          if(job.id==='finale'&&cp==='help')assert.deepEqual(w.j.active.data.options.map(o=>o.value),[choices.vance==='poster'?'crowd':'guards','solo']);
        }
        play(w,choices);
      }
      earned+=job.reward;
      assert.equal(w.world.cash,earned);
      assert.equal(w.j.save().stats.earned,earned);
      assert.equal(w.world.puppets.list.size,2);
      assert.equal(w.j.save().checkpoint,null);
    }
  }
  if(i===0||i===4)assert.equal(snapshots.has('street3/pass'),i===4);
  assert.equal(w.j.flags.paint,choices.paint);
  assert.equal(w.j.flags.generator,choices.generator);
  checkReplay(w,choices,earned);
}

// The same six outcomes from each generation of saves. Both photos were
// earned before the finale, so no flags or unlocks need to be injected.
for(const rev of ['b61fad0','9e40179','a18f9c6','46d1cac']){
  const saves=JSON.parse(readFileSync(new URL('./golden/'+rev+'.json',import.meta.url)));
  for(const backup of ['crowd','guards','solo'])for(const end of ['tape','fight']){
    const saved=backup==='guards'?saves.readySecurity:saves.ready;
    const w=open(saved),choices={source:'cover',...w.j.flags,backup,end};
    assert(w.j.start('finale'));
    while(w.j.active)play(w,choices);
    assert.deepEqual(w.j.flags,{...saved.jobs.flags,backup,end});
    checkReplay(w,choices,saved.cash+1000);
  }
}

function checkReplay(w,choices,earned){
  const {backup,end}=choices;
  assert.equal(w.j.count,12);
  assert.equal(w.j.ending,backup);
  assert.equal(w.j.flags.backup,backup);
  assert.equal(w.j.flags.end,end);
  assert.equal(w.calls.at(-1),'credits');
  const before=w.store.get(backupKey);
  assert.equal(before.cash,earned-1000);
  assert.equal(before.jobs.ending,null);
  assert(!before.jobs.done.includes('finale'));
  const snapshot=open(before);
  assert.equal(snapshot.j.active.data.checkpoint,{crowd:'chorus',guards:'salute',solo:'encore'}[backup]);
  snapshot.world.leave();
  const final=open(w.store.get('sandbox'));
  assert.equal(final.j.active,null);
  assert.equal(final.j.ending,backup);
  assert.equal(final.world.cash,earned);
  final.world.leave();
  const flags=w.j.flags;
  const oldPhoto=choices.vance;
  choices.vance=oldPhoto==='poster'?'security':'poster';
  assert(w.j.start('sound3'));
  while(w.j.active)play(w,choices);
  assert.equal(w.j.flags.vance,oldPhoto);
  assert.equal(w.world.cash,earned+141);
  assert(w.j.start('finale'));
  choices.backup=backup==='solo'?'crowd':'solo';
  choices.end=choices.end==='tape'?'fight':'tape';
  while(w.j.active)play(w,choices);
  assert.deepEqual(w.j.flags,flags);
  assert.equal(w.j.ending,backup);
  assert.equal(w.world.cash,earned+141+400);
  assert.deepEqual(w.store.get(backupKey),before);
  assert.deepEqual(w.events.filter(e=>e.type==='ending').map(e=>[e.id,e.first]),[[backup,true],[choices.backup,false]]);
  assert.deepEqual(w.events.filter(e=>e.type==='cue'&&e.id==='credits').map(e=>[e.ending,e.end]),
    [[backup,end],[choices.backup,choices.end]]);
  assert.deepEqual(w.events.filter(e=>e.type==='payout'&&e.job==='finale').map(e=>[e.first,e.amount]),[[true,1000],[false,400]]);
  const saved=w.store.get('sandbox');
  assert.deepEqual(saved.jobs.flags,flags);
  assert.equal(saved.jobs.ending,backup);
  for(const value of [backup,choices.backup])assert(saved.jobs.routes.includes('backup='+value));
  for(const value of [end,choices.end])assert(saved.jobs.routes.includes('end='+value));
  w.world.leave();
}

for(const [vance,ending] of [['poster','crowd'],['security','guards'],[undefined,'solo']]){
  assert.equal(open({jobs:{done:['finale'],flags:{vance}}}).j.ending,ending);
}
for(const [key,change] of [['style4/wash',{route:'dance'}],['street3/ramps',{route:'crew'}],
  ['finale/cool',{route:'guards'}],['finale/help',{route:'solo'}],['finale/tape',{end:'fight'}],
  ['finale/chorus',{route:'solo'}],['finale/show',{end:null}],['finale/show',{slot:-1}],
  ['finale/show',{skipped:99}],['finale/escort',{at:{x:0,z:0,yaw:NaN}}]]){
  const data=structuredClone(snapshots.get(key));
  Object.assign(data.jobs.checkpoint,change);
  assert.equal(open(data).j.active,null,key);
}
{
  const data=structuredClone(snapshots.get('finale/cool'));
  data.cash=0;
  const w=open(data);
  assert.deepEqual(w.calls,['dark','crowd']);
  w.world.leave();
  assert.deepEqual(w.calls.slice(-2),['dismiss','clear']);
  w.world.enter();
  assert(w.j.abandon());
  assert.deepEqual(w.calls.slice(-2),['dismiss','clear']);
  assert.equal(w.store.get('sandbox').jobs.checkpoint,null);
  assert(w.j.start('finale'));
  assert.equal(w.world.cash,0);
}
// A knockout just before the last word must not pay out or open credits
// while the player is still on the ground.
{
  const w=createWorld({saved:structuredClone(snapshots.get('finale/encore'))});
  const {jobs:j,brawl}=w.world.byId;
  const talk=j.active.talk;
  while(talk.queue.length||talk.left>.25)w.run(.1,10);
  brawl.hurt(101);
  w.run(.5,20);
  assert(w.world.player.down);
  assert(!w.events.some(e=>e.type==='payout'||e.type==='ending'||e.id==='credits'));
  assert.equal(j.save().checkpoint.id,'encore');
  w.run(20,20);
  assert.equal(w.events.filter(e=>e.type==='payout').length,1);
  assert.equal(w.events.filter(e=>e.type==='cue'&&e.id==='credits').length,1);
  assert.equal(j.ending,'solo');
  w.world.leave();
}

// The shipped system order subscribes Island to cues after jobs enters.
for(const [id,power] of [['cool','dark'],['breakers','backup'],['confront','backup'],['chorus','main']]){
  const saved=structuredClone(snapshots.get('finale/'+id));
  const {world}=createWorld({saved});
  const {jobs:j,island}=world.byId;
  assert.equal(island.power,power,id);
  assert(j.active.cast.has('dao'));
  if(power!=='main')assert(island.busy);
  assert(j.abandon());
  assert.equal(island.power,'main');
  world.leave();
}
{
  const saved=structuredClone(snapshots.get('street3/crossing'));
  saved.cash=0;saved.jobs.checkpoint.slot=999;
  const w=open(saved);
  assert(w.journey.walking);
  w.journey.x=23;w.journey.z=20;
  w.world.update(.1);
  assert.equal(w.j.current.state,'failed');
  assert(w.j.retry());
  assert(w.journey.field.floor(w.journey.x,w.journey.z));
  while(w.j.active)play(w,{load:'cart'});
  assert.equal(w.world.cash,370);
}
{
  const w=open(snapshots.get('street3/crossing'));
  const p=w.journey;
  p.refresh();assert(p.use());
  assert.equal(p.mode,'boat');
  p.board(ports[0].bx,ports[0].bz,0);
  w.run(.1);
  assert.equal(w.j.active.data.checkpoint,'crossing');
  assert(p.use());w.run(.1);
  assert.equal(w.j.active.data.checkpoint,'unload');
  assert.equal(w.j.current.state,'active');
}
{
  // No Island installed and no spray inventory. The front row still helps.
  const w=createWorld({only:[jobs],saved:structuredClone(snapshots.get('finale/cool'))});
  w.j=w.world.byId.jobs;
  const cash=w.world.cash;
  while(w.j.active)play(w,{backup:'crowd',end:'tape'});
  assert.equal(w.j.ending,'crowd');
  assert.equal(w.world.cash,cash+1000);
}
// JSON fields from the shipped Sprint 2 build, a18f9c6. These predate
// the route ledger, contracts and checkpoints in the introductory jobs.
{
  const saved={cash:310,jobs:{done:['sound1'],ending:null,checkpoint:{job:'sound2',id:'theft',route:'pursuit',
    elapsed:142.69999999999618,skipped:0,at:{x:-12.621172768246295,z:1.0841831145409755,yaw:1.2513288304903327},slot:null},
    best:{sound1:99.6},medals:{sound1:'gold'},flags:{cable:'spare'},unlocks:['crew_badge'],
    stats:{played:1,failed:0,skipped:0,replays:0,earned:60},seed:3}};
  for(const removed of [false,true]){
    const data=structuredClone(saved);
    if(removed)data.jobs.checkpoint.id='retired-step';
    const {world,notes,store}=createWorld({saved:data}),j=world.byId.jobs;
    assert(j.running);
    assert.equal(j.current.id,'sound2');
    assert.equal(world.cash,310);
    assert.equal(j.active.data.checkpoint,removed?'briefing':'theft');
    assert.equal(j.active.flags.drum,removed?undefined:'pursuit');
    assert.equal(j.ledger().routes.done,1);
    assert.equal(notes.some(t=>/restarting from the briefing/i.test(t)),removed);
    world.leave();
    const {routes,...snapshot}=store.get('sandbox').jobs;
    assert.deepEqual(routes,['cable=spare']);
    if(!removed)assert.deepEqual(snapshot,saved.jobs);
    else{
      assert.equal(snapshot.checkpoint.id,'briefing');
      assert.deepEqual(snapshot.stats,saved.jobs.stats);
      assert.deepEqual(snapshot.done,saved.jobs.done);
      assert.deepEqual(snapshot.flags,saved.jobs.flags);
    }
  }
}
for(const id of ['sound4/deliver','street1/soup','style2/blossoms','sound3/sleeve']){
  const saved=structuredClone(snapshots.get(id));
  const base=open(saved).j.current.timer;
  assert(base>0);
  const w=createWorld({only:[()=>({id:'crew',perk:name=>name==='delivery'?.25:0}),jobs],saved});
  assert.equal(w.world.byId.jobs.current.timer,base*1.25);
  w.world.leave();
}
// A first ending keeps its original helper. A replay after a second
// photograph must let a single save earn every route milestone.
{
  const w=open(snapshots.get('finale/help'));
  const old=w.j.flags.vance;
  const other=old==='poster'?'security':'poster';
  assert.equal(w.j.current.options.length,2);
  const data=w.store.get('sandbox');
  data.jobs.routes.push('vance='+other);
  assert.equal(open(data).j.current.options.length,2);
  data.jobs.done.push('finale');
  data.jobs.ending='solo';
  const replay=open(data);
  assert.equal(replay.j.current.options.length,3);
  assert(replay.j.choose(other==='security'?1:0));
  while(replay.j.active.talk.active)replay.j.active.talk.skip();
  replay.run(.1,10);
  const next=reopen(replay);
  assert.equal(next.j.active.flags.backup,other==='security'?'guards':'crowd');
  assert.equal(next.j.ending,'solo');
  assert.equal(next.j.flags.vance,old);
}
console.log('Campaign passed.');
