import {assert,T,createWorld} from './harness.mjs';
import {SwitchHandle,switchHousing} from '../../dist/props.js';
import {steps} from '../../dist/job-steps.js';
import {jobs} from '../../dist/jobs.js';
import {story,contracts,places,hoardings} from '../../dist/missions.js';
import {playStep} from '../finale-play.mjs';
import {cj} from '../../dist/cj.js';

const finish=(j,world,run,until)=>{
  const choices={feed:'local',pattern:'sky',fare:'line',source:'cover',debt:'duel',backup:'solo',end:'tape'};
  for(let i=0;i<60&&j.active&&j.active.data.checkpoint!==until;i++)
    playStep({j,world,journey:world.journey,run},choices);
  assert.equal(j.active?.data.checkpoint,until);
};

const moveTo=(journey,x,z)=>{
  const p=journey.field.nearest(x,z,1.2)??{x,z};
  journey.reset({x:p.x,z:p.z,yaw:journey.yaw});
};
// Move across the island without tripping strict route anti-teleport checks.
const travelTo=(journey,run,x,z)=>{
  const dest=journey.field.nearest(x,z,1.2)??{x,z};
  const d=Math.hypot(dest.x-journey.x,dest.z-journey.z);
  const steps=Math.max(1,Math.ceil(d/.45));
  for(let i=1;i<=steps;i++){
    const f=i/steps;
    journey.reset({x:journey.x+(dest.x-journey.x)/(steps-i+1),z:journey.z+(dest.z-journey.z)/(steps-i+1),yaw:journey.yaw});
    run(1/30,30);
  }
};
const skipTalk=(j,world,run,max=24)=>{
  for(let i=0;i<max&&j.active?.talk.active;i++){
    const o=j.offer(world.journey);
    if(o&&/next/i.test(o.label))o.use();
    else j.active.talk.skip();
    run(1/30,30);
  }
};
const startTalk=(j,world,run)=>{
  const t=j.current?.target;
  if(t)moveTo(world.journey,t.x,t.z);
  const o=j.offer(world.journey);
  assert(o,'Expected talk offer: '+j.current?.objective);
  o.use();
  run(.05,30);
  skipTalk(j,world,run);
};
const collectAll=(j,world,run,coords)=>{
  for(const [x,z] of coords){
    travelTo(journeyOf(world),run,x,z);
    run(.05,30);
    const o=j.offer(world.journey);
    if(o)o.use();
    run(.05,30);
  }
};
const journeyOf=world=>world.journey;

// A witness’s clue should help with the next interaction. At East Pier
// June is still in reach when the player is one step short of Bo.
for(const job of [...story,...contracts])for(const d of job.steps.filter(s=>s.do==='identify')){
  const [who,x,z]=d.people.find(([id])=>id===d.who);
  const [,a,b]=d.people.find(([id])=>id!==d.who);
  const me={walking:true,x:a,z:b};
  if(job.id==='street3')Object.assign(me,{x:16.9573,z:2.64054});
  const run={where:([x,z])=>({x,z}),me,world:{toast(){}},spawn:name=>({name,carry(){}})};
  const s=steps.identify(run,d);
  s.enter();
  assert.equal(s.marks.length,d.people.length);
  const wrong=s.offer(me);
  assert.notEqual(wrong.label,'Ask '+who);
  wrong.use();
  assert.equal(s.objective,d.hint);
  assert.equal(s.offer(me),null);
  assert.equal(s.marks.length,1);
  assert.deepEqual([s.target.x,s.target.z,s.marks[0].x,s.marks[0].z],[x,z,x,z]);
  assert(!s.update());
  Object.assign(me,{x,z});
  const right=s.offer(me);
  assert.equal(right.label,'Ask '+who);
  right.use();
  assert(s.update());
  assert.equal(s.offer(me),null);
}

// The recorder is a readout of the existing hold timer. Walking, stepping
// out, jumping or riding must never give a false recording confirmation.
{
  const takes=story.find(d=>d.id==='street2').steps.filter(d=>d.do==='hold');
  assert.deepEqual(takes.map(d=>d.record),['Sun Fountain','west waterfall','Sky Wheel']);
  for(const d of takes){
    const [x,z]=d.at,me={x,z,speed:.3,air:0};
    const track=steps.hold({where:()=>({x,z}),me,talk:{active:false,say(){}},world:{toast(){}}},d);
    assert.equal(track.update(.1),false);
    assert.deepEqual(track.recording,{name:d.record,rolling:false,left:7});
    me.speed=0;
    track.update(2.1);
    assert.deepEqual(track.recording,{name:d.record,rolling:true,left:5});
    const before=track.progress;
    me.air=.03;track.update(.3);
    assert(!track.recording.rolling&&track.progress<before);
    me.air=0;me.riding=true;track.update(.1);
    assert.equal(track.recording,null);
    me.riding=false;me.x=x+.3;track.update(.1);
    assert.equal(track.recording,null);
    me.x=x;
    assert.equal(track.update(5),false);
    assert.equal(track.recording.left,1);
    assert.equal(track.update(1),true);
    assert.equal(track.recording.left,0);
    assert.equal(track.progress,1);
  }
}

// 1. Initial catalog, locks, locals, blips, stand-in giver for playable CJ.
{
  const {world,journey,run}=createWorld({only:[jobs]});
  const j=world.byId.jobs;
  assert.equal(j.total,12);
  assert.equal(story.length,12);
  assert.equal(j.count,0);
  assert.equal(j.completion(),0);
  assert.equal(j.locals.size,2,'Auntie Noi and Bex stand on the island');
  assert.equal(world.puppets.list.size,2);

  const list=j.list();
  assert.equal(list.filter(o=>!o.contract).length,12);
  assert.deepEqual(list.filter(o=>o.contract).map(o=>o.id),['sound5','sound6','style5','style6','street4','street5']);
  const open=list.filter(o=>!o.locked).map(o=>o.id);
  assert.deepEqual(open.sort(),['sound1','street1','style1']);
  for(const o of list){
    assert(o.title&&o.detail&&o.reward>0&&o.at,'Job metadata complete for '+o.id);
    assert.equal(o.lower,true);
    assert.equal(o.unit,'sec');
    if(o.locked)assert.equal(typeof o.locked,'string');
  }
  assert.equal(j.start('sound2'),false,'Locked job must not start');
  assert.equal(j.start('finale'),false,'Finale must start locked');
  assert.equal(j.start('does-not-exist'),false);

  const blips=j.blips();
  assert.equal(blips.length,3,'Three starter givers show blips');
  for(const b of blips)assert(Number.isFinite(b.x)&&Number.isFinite(b.z)&&b.color==='#ffc04c');

  // Playing as CJ swaps sound1 giver to Dre.
  journey.character(cj);
  const s1=j.list().find(o=>o.id==='sound1');
  assert.equal(s1.giver,'dre');
  assert.equal(s1.giverName,'Dre');
  // Stand beside Dre and verify the E offer.
  moveTo(journey,s1.at.x,s1.at.z);
  const offer=j.offer(journey);
  assert(offer&&offer.label.includes('One Two, One Two'),'Dre offers CJ job when playing as CJ');
  // Walk far away: no offer.
  moveTo(journey,0,5.5);
  assert.equal(j.offer(journey),null);
  // Frame works with null camera and real PerspectiveCamera.
  j.frame(null);
  j.frame(new T.PerspectiveCamera());
  run(.2);
  world.leave();
  assert.equal(j.locals.size,0);
  assert.equal(world.puppets.list.size,0);
}

// 2. Full scripted playthrough: sound1 (giver offer -> talk -> collect -> deliver -> hold -> say -> rewards + unlock + save).
{
  const {world,journey,events,store,run}=createWorld({only:[jobs]});
  const j=world.byId.jobs;
  const startCash=world.cash;
  const s1=j.list().find(o=>o.id==='sound1');
  moveTo(journey,s1.at.x,s1.at.z);
  const offer=j.offer(journey);
  assert(offer);
  assert(offer.use()!==false);
  assert(j.busy&&j.current?.id==='sound1');
  assert(events.some(e=>e.type==='job'&&e.id==='sound1'&&e.state==='started'));
  assert.equal(j.blips().length,0,'Hide the destination once the briefing begins');
  assert(j.active.talk.active&&events.some(e=>e.type==='say'&&e.who==='dre'));

  // Step 0: talk to CJ (stand-in Dre).
  startTalk(j,world,run);
  assert.equal(j.current.options.length,2);
  assert(j.choose(0));run(.05,30);
  // Step 1: collect cable drum near Lantern Row.
  moveTo(journey,4.4,4.9);
  run(.05,30);
  const pick=j.offer(journey);
  assert(pick&&/cable/i.test(pick.label),'Pick up cable offer');
  pick.use();
  run(.05,30);
  // Step 2: deliver cable to patch box.
  assert(j.active.carrying,'Player carries the cable prop');
  travelTo(journey,run,places.patch[0],places.patch[1]);
  run(.2,30);
  // Step 3: hold still 8s at patch box.
  for(let i=0;i<150&&j.active?.data?.do==='hold';i++){
    skipTalk(j,world,run);
    run(.2,30);
  }
  // Repair the crossed line, then return to the final radio message.
  finish(j,world,run,'payday');
  skipTalk(j,world,run);
  run(.1,30);

  assert.equal(j.current,null,'Job ended cleanly');
  assert.equal(j.busy,false);
  assert(j.isDone('sound1'));
  assert(j.isUnlocked('sound2'),'sound1 unlocks sound2');
  assert.equal(world.cash,startCash+250,'Paid sound1 reward');
  assert(j.unlocks.includes('crew_badge'),'Granted crew_badge unlock');
  assert.equal(j.completion(),1/12);
  assert.equal(world.puppets.list.size,2,'Only locals remain after job');

  const doneEvt=events.find(e=>e.type==='job'&&e.id==='sound1'&&e.state==='done');
  assert(doneEvt&&doneEvt.reward===250&&doneEvt.medal==='gold'&&doneEvt.first===true);
  assert(doneEvt.unlocks.includes('crew_badge'));

  const saved=store.get('sandbox').jobs;
  assert(saved.done.includes('sound1'));
  assert.equal(saved.medals.sound1,'gold');
  assert(saved.unlocks.includes('crew_badge'));
  assert.equal(saved.stats.earned,250);

  // Replay pays reduced reward (60%) and preserves gold medal.
  assert(j.start('sound1'));
  startTalk(j,world,run);
  assert(j.choose(1));run(.05,30);
  moveTo(journey,...places.tent);run(.05,30);j.offer(journey).use();run(.05,30);
  travelTo(journey,run,places.patch[0],places.patch[1]);run(.2,30);
  for(let i=0;i<150&&j.active?.data?.do==='hold';i++){skipTalk(j,world,run);run(.2,30)}
  finish(j,world,run,'payday');
  skipTalk(j,world,run);run(.1,30);
  assert.equal(j.flags.cable,'drum');
  assert.equal(world.cash,startCash+250+150,'Replay pays 60% of 250');
  const replayEvt=events.filter(e=>e.type==='job'&&e.id==='sound1'&&e.state==='done')[1];
  assert.equal(replayEvt.first,false);
  assert.equal(replayEvt.reward,150);
  assert.equal(j.save().medals.sound1,'gold');
}

// 3. Full scripted playthrough: style1 (8 crystals) and street1 (ride skip + fragile multi-stop delivery + local giver).
{
  const {world,journey,run}=createWorld({only:[jobs]});
  const j=world.byId.jobs;
  const startCash=world.cash;

  assert(j.start('style1'));
  startTalk(j,world,run);
  assert(j.choose(0));run(.05,30);
  assert(j.current.timer>0);
  collectAll(j,world,run,[[-.5,9.6],[.45,9.0],[-1.35,8.2],[-2.3,7.4],[-.2,7.7],[1.1,7.3],[.55,6.4],[-.9,6.15]]);
  const mali=j.list().find(o=>o.id==='style1').at;
  travelTo(journey,run,mali.x,mali.z);run(.1,30);
  skipTalk(j,world,run);run(.1,30);
  finish(j,world,run);
  assert(j.isDone('style1')&&j.isUnlocked('style2'));
  assert(j.unlocks.includes('crystal_charm'));
  assert.equal(world.cash,startCash+255);

  // street1 starts from Auntie Noi (local).
  moveTo(journey,places.noi[0],places.noi[1]);
  const noiOffer=j.offer(journey);
  assert(noiOffer&&/Auntie Noi/.test(noiOffer.label));
  noiOffer.use();
  startTalk(j,world,run);
  assert(j.choose(0));
  // ride step skips automatically with no vehicles system.
  run(.1,30);
  for(const stop of [places.crew,[4.9,2.3],[9.2,-5.0]]){
    travelTo(journey,run,stop[0],stop[1]);
    run(.2,30);
  }
  finish(j,world,run,'return');
  startTalk(j,world,run);
  run(.1,30);
  assert(j.isDone('street1')&&j.isUnlocked('street2'));
  assert(j.unlocks.includes('noodle_card'));
  assert.equal(world.cash,startCash+515);
}

// 4. Failure, retry, skip after 3 failures, and abandon.
{
  const {world,journey,events,run}=createWorld({only:[jobs],saved:{jobs:{done:['sound1']}}});
  const j=world.byId.jobs;
  assert(j.start('sound2'));
  startTalk(j,world,run);
  assert(j.choose(0));skipTalk(j,world,run);run(.05,30);
  // goto step
  moveTo(journey,-2.6,7.4);run(.1,30);
  // Fail follow step 3 times by standing right beside the trolley to get spotted.
  for(let f=1;f<=3;f++){
    assert.equal(j.current.state,'active');
    const t=j.current.target;
    moveTo(journey,t.x,t.z);
    for(let i=0;i<60&&j.current?.state==='active';i++){
      const p=j.current.target;
      if(p)journey.reset({x:p.x,z:p.z});
      run(.1,30);
    }
    assert.equal(j.current.state,'failed','Should fail follow step (attempt '+f+')');
    if(f<3){
      // Auto-retry after breather (2.6s).
      run(2.8,30);
      assert.equal(j.current.state,'active','Auto-retried after breather');
    }
  }
  // After 3 failures, phone options offer Try again and Skip this part.
  assert.equal(j.current.options?.length,2);
  assert.equal(j.current.options[0].label,'Try again');
  assert.equal(j.current.options[1].label,'Skip this part');
  assert.equal(j.choose(1),true,'Skip this part advances past follow step');
  assert.equal(j.current.state,'active');
  assert.equal(j.active.skipped,1);

  // Also verify manual abandon cleans everything up and counts a failure.
  assert(j.abandon());
  assert.equal(j.current,null);
  assert.equal(world.puppets.list.size,2,'Locals restored after abandon');
  assert(events.some(e=>e.type==='job'&&e.id==='sound2'&&e.state==='failed'&&e.reason==='Given up'));
  assert.equal(j.save().stats.failed,1);
}

// 5. Branching choice persistence (sound3 -> flags.vance).
{
  const {world,journey,run}=createWorld({only:[jobs],saved:{jobs:{done:['sound1','sound2']}}});
  const j=world.byId.jobs;
  assert(j.start('sound3'));
  startTalk(j,world,run);
  // Photo step: two posters.
  for(const [at,look] of [[[.75,8.9],[1.25,8.9]],[[2.5,4.2],[2.95,4.2]]]){
    travelTo(journey,run,at[0],at[1]);
    journey.yaw=Math.atan2(journey.x-look[0],journey.z-look[1]);
    const o=j.offer(journey);
    assert(o&&/photo/i.test(o.label));
    o.use();run(.05,30);
  }
  // Goto Vance.
  travelTo(journey,run,3.9,5.4);run(.1,30);
  // Photo Vance.
  travelTo(journey,run,4.0,5.25);
  journey.yaw=Math.atan2(journey.x-4.35,journey.z-4.75);
  j.offer(journey).use();run(.05,30);
  // Choose option 0 ('Put it on the noticeboard').
  skipTalk(j,world,run);
  assert.equal(j.current.options?.length,2);
  assert(j.choose(0));
  skipTalk(j,world,run);run(.05,30);
  // Conditional step: pin picture to noticeboard.
  moveTo(journey,places.board[0],places.board[1]);run(.05,30);
  j.offer(journey).use();run(.05,30);
  skipTalk(j,world,run);run(.1,30);
  finish(j,world,run);
  assert(j.isDone('sound3'));
  assert.equal(j.flags.vance,'poster','Choice flag persisted');
  assert.equal(j.save().flags.vance,'poster');
}

// 6. Finale (escort with keep:true no duplicate Dao, dark/show cues, soak fallback, breakers, tape ending, 1000 reward).
{
  const pre=['sound1','sound2','sound3','sound4','style1','style2','style3','style4','street1','street2','street3'];
  const {world,journey,events,run}=createWorld({only:[jobs],saved:{jobs:{done:pre}}});
  const j=world.byId.jobs;
  assert(j.isUnlocked('finale'),'Finale unlocks after all 3 threads finish');
  const startCash=world.cash;
  assert(j.start('finale'));
  startTalk(j,world,run);
  finish(j,world,run,'pier');
  // Meet Khun Dao at Sunrise Pier.
  moveTo(journey,.05,12.45);run(.1,30);
  startTalk(j,world,run);
  // Escort Dao to wings.
  travelTo(journey,run,places.wings[0],places.wings[1]);
  for(let i=0;i<160&&j.active?.data?.do==='escort';i++){
    const dao=[...j.active.crew].find(a=>a.id==='dao');
    if(dao)dao.puppet.place(places.wings[0],places.wings[1]);
    run(.1,30);
  }
  // Check dark cue and NO duplicate Dao!
  const daos=[...j.active.crew].filter(a=>a.id==='dao');
  assert.equal(daos.length,1,'Escort with keep:true must not spawn duplicate Khun Dao');
  assert(events.some(e=>e.type==='cue'&&e.id==='dark'),'Dark cue emitted');
  skipTalk(j,world,run);
  assert.equal(j.current.options.length,1);
  assert(j.choose(0));skipTalk(j,world,run);
  // Soak 3 generators using no-soakers cup fallback.
  for(const [x,z] of [[2.7,1.35],[3.25,1.6],[2.15,1.75]]){
    travelTo(journey,run,x,z);run(.05,30);
    for(let k=0;k<3;k++){
      const o=j.offer(journey);
      if(o&&/water/i.test(o.label))o.use();
      run(.05,30);
    }
  }
  // Throw 4 breakers.
  collectAll(j,world,run,[[-3.2,1.0],[0,2.9],[4.8,2.2],[2.9,5.0]]);
  finish(j,world,run,'confront');
  // Choose tape ending.
  skipTalk(j,world,run);
  assert(j.choose(0));
  skipTalk(j,world,run);run(.05,30);
  // Hold at stage front while tape plays.
  moveTo(journey,0,1.45);
  for(let i=0;i<140&&j.active?.data?.do==='hold';i++){
    skipTalk(j,world,run);
    run(.2,30);
  }
  // Main switch.
  collectAll(j,world,run,[[.45,.72]]);
  // Show cue & final speech.
  assert(events.some(e=>e.type==='cue'&&e.id==='show'),'Show cue emitted');
  skipTalk(j,world,run);run(.1,30);
  assert(j.isDone('finale'));
  assert.equal(j.count,12);
  assert.equal(j.completion(),1);
  assert.equal(world.cash,startCash+1000,'Finale pays 1000 coins');
  assert(j.unlocks.includes('island_hero'));
  assert.equal(j.flags.end,'tape');
  assert.equal(j.ending,'solo');
  assert.deepEqual(events.filter(e=>e.type==='cue').map(e=>e.id),['dark','backup','show','credits']);
  const blips=j.blips();
  assert.equal(blips.length,6,'Only the six optional givers remain');
  for(const b of blips)assert(j.list().some(o=>o.contract&&b.label.startsWith(o.title)));
}

// Every combination reachable through real switches must have a
// way out. A labelled output need not be wired to its own switch.
{
  let puzzles=0,states=0;
  for(const job of [...story,...contracts])for(const puzzle of job.steps){
    if(puzzle.do!=='circuit')continue;
    puzzles++;
    const {goal,links}=puzzle;
    const reachable=new Set([puzzle.start??0]);
    for(const link of links)for(const value of [...reachable])reachable.add(value^link);
    const lit=mask=>[...'ABCD'].filter((_,i)=>mask&1<<i).join('');
    assert(reachable.has(goal));
    for(const start of reachable){
      states++;
      const data={...puzzle,start};
      let current=start,updates=0;
      const route=steps.circuit({data,world:{emit:type=>assert.equal(type,'switch')},where:([x,z])=>({x,z}),put:(id,x,z)=>({position:{x,y:0,z}}),refresh(){updates++}},data);
      route.enter();
      const visited=new Set();
      while(!route.update()){
        assert.equal(route.circuit.lit,lit(current));
        assert.equal(route.circuit.goal,lit(goal));
        assert(!visited.has(current),'Route loop at '+data.checkpoint);
        visited.add(current);
        const target=route.target;
        assert(target);
        const i=data.items.findIndex(([x,z])=>target.x===x&&target.z===z);
        assert(i>=0);
        const offer=route.offer({...target,walking:true});
        assert.equal(offer.label,'ABCD'[i]+' · flip '+lit(links[i]).split('').join(' + '));
        offer.use();
        current^=links[i];
        assert.equal(route.circuit.lit,lit(current));
      }
      assert(updates<=links.length&&current===goal);
      assert.equal(route.target,null);
    }
  }
  assert(puzzles>=9);
  console.log(puzzles,'circuits,',states,'reachable states');
}

// The lamp can change while a handle is in flight. Check a rapid undo,
// a normal throw, a cut and release of the private buffer on exit.
for(let i=0;i<4;i++){
  const handle=new SwitchHandle(i),base=switchHousing(i,false,false);
  const snapshot=base.attributes.position.array.slice();
  handle.flip(0);
  const mid=handle.geometry(true,.08),{first,end}=mid.userData.lever;
  let freed=0;
  mid.addEventListener('dispose',()=>freed++);
  const pos=mid.attributes.position,now=pos.array.slice();
  assert.notDeepEqual(now,snapshot);
  assert.deepEqual(now.subarray(0,first*3),snapshot.subarray(0,first*3));
  assert.deepEqual(now.subarray(end*3),snapshot.subarray(end*3));
  assert.deepEqual(pos.updateRanges,[{start:first*3,count:(end-first)*3}]);
  assert.deepEqual(mid.attributes.pigment.array,switchHousing(i,true,false).attributes.pigment.array);
  handle.flip(.08);
  const undo=handle.geometry(false,.08);
  assert.deepEqual(undo.attributes.position.array,now);
  assert.equal(freed,1);
  assert.equal(handle.geometry(false,.25),base);
  handle.flip(.3);
  const swing=handle.geometry(false,.38);
  assert.equal(handle.geometry(false,.459999),swing);
  const down=handle.geometry(false,.47);
  assert.equal(down,switchHousing(i,false,true));
  for(const name of ['normal','position']){
    const a=swing.attributes[name].array,b=down.attributes[name].array;
    assert(a.every((v,k)=>Math.abs(v-b[k])<1e-6),'Handle meets the stop');
  }
  handle.flip(.6);
  const moving=handle.geometry(false,.64);
  moving.addEventListener('dispose',()=>freed++);
  assert.equal(handle.geometry(false,.66,true),base);
  assert.equal(handle.geometry(false,.67),base);
  assert.equal(freed,2);
  assert.deepEqual(base.attributes.position.array,snapshot);
  handle.flip(1);
  handle.geometry(false,1.04).addEventListener('dispose',()=>freed++);
  handle.dispose();handle.dispose();
  assert.equal(freed,3);
}

// Reenter the Tidal puzzle just inside switch A's reach. The stage
// prompt used to take the same input a few centimetres farther out.
{
  const done=story.filter(o=>o.id!=='finale').map(o=>o.id);
  const checkpoint={job:'finale',id:'invert',route:'solo',end:null,elapsed:254,skipped:0,at:{x:11.892,z:3.093,yaw:-.034}};
  const {world,journey:j,run}=createWorld({only:[jobs],saved:{jobs:{done,flags:{vance:'poster'},checkpoint}}});
  const jobsNow=world.byId.jobs;
  world.reduced=true;
  j.refresh();
  const switches=[...jobsNow.active.things].map(t=>t.mesh);
  jobsNow.active.frame();
  assert.equal(switches.length,4);
  assert.equal(switches[0].geometry,switchHousing(0,false,false));
  assert.equal(switches[3].geometry,switchHousing(3,true,false));
  assert.equal(j.prompt,'A · flip A + B');
  assert.equal(world.offer.switchPost,jobsNow.active.step.posts[0]);
  assert(j.use());jobsNow.active.frame();
  assert.equal(switches[0].geometry,switchHousing(0,true,true));
  assert.equal(switches[1].geometry,switchHousing(1,true,false));
  assert(jobsNow.current.objective.includes('lit ABD'));
  assert.equal(jobsNow.current.target.x,10.77);
  // Pressing twice before a simulation tick is a valid undo.
  assert(j.use());assert(jobsNow.current.objective.includes('lit D'));
  assert(j.use());
  const stale=world.offer;
  moveTo(j,11.76,3.22);
  assert.equal(j.near?.type,'stage');assert.equal(j.prompt,'');
  stale.use();assert(jobsNow.current.objective.includes('lit ABD'));
  assert.equal(j.use(),false);
  assert(jobsNow.active);
  moveTo(j,10.77,4.37);assert(j.use());
  assert(jobsNow.current.objective.includes('lit ACD'));
  assert.equal(jobsNow.current.target.z,7.12);
  moveTo(j,11.6,7.12);
  const last=world.offer;
  assert(j.use());last.use();
  assert(jobsNow.current.objective.includes('lit AC · want AC'));
  assert.equal(jobsNow.current.target,null);
  run(.05);assert.equal(jobsNow.active.data.checkpoint,'feedback');
  assert(switches.every(m=>!m.parent));
  jobsNow.abandon();moveTo(j,11.76,3.22);j.refresh();
  assert.equal(j.prompt,'Join the crowd');
  world.leave();
}

// 7. Save/load round-trip and damaged save sanitization.
{
  const saved={
    jobs:{
      done:['sound1','style1','street1','fake_job',42],
      best:{sound1:45.5,style1:-10,fake_job:5},
      medals:{sound1:'gold',style1:'platinum',street1:'silver'},
      unlocks:['crew_badge','hack_item'],
      flags:{vance:'security',bad:{nested:1},okNum:3,okBool:true},
      stats:{played:3,failed:-5,skipped:1,replays:0,earned:190},
      seed:9
    }
  };
  const {world}=createWorld({only:[jobs],saved});
  const j=world.byId.jobs;
  assert.deepEqual(j.completed.sort(),['sound1','street1','style1']);
  assert.equal(j.save().best.sound1,45.5);
  assert.equal(j.save().best.style1,undefined);
  assert.equal(j.save().medals.sound1,'gold');
  assert.equal(j.save().medals.style1,undefined);
  assert.equal(j.save().medals.street1,'silver');
  assert.deepEqual(j.unlocks,['crew_badge']);
  assert.equal(j.flags.vance,'security');
  assert.equal(j.flags.bad,undefined);
  assert.equal(j.flags.okNum,3);
  assert.equal(j.save().stats.failed,0);
  assert.equal(j.save().stats.earned,190);
  assert.equal(j.save().seed,9);

  // Completely broken save.
  const broken=createWorld({only:[jobs],saved:{jobs:'corrupt'}}).world.byId.jobs;
  assert.equal(broken.count,0);
  assert.equal(broken.completion(),0);
}

// 8. Full world (all systems loaded), clean leave/re-enter, stats shape.
{
  const {world,journey,run}=createWorld();
  const j=world.byId.jobs;
  assert(j,'jobs system registered in full world');
  const beforeAct=journey.act;
  const beforeChildren=world.parent.children.length;
  assert(j.start('sound1'));
  run(.5,30);
  j.frame(new T.PerspectiveCamera());
  const statsRows=j.stats();
  assert(Array.isArray(statsRows)&&statsRows.length>=4);
  world.leave();
  assert.equal(j.current,null);
  assert.equal(j.locals.size,0);
  // Re-enter works cleanly.
  world.enter();
  assert.equal(j.locals.size,2);
  assert.equal(j.current.id,'sound1');
  assert.equal(j.current.step,1);
  assert(j.abandon());
  assert.equal(j.blips().length,3);
  assert(typeof beforeAct==='function'||beforeAct==null);
  assert(beforeChildren>=0);
}

// Checkpoint tests use the same sandbox snapshot a new process would see.
// Never call leave before restoring the next process.
function drumWorld(saved={jobs:{done:['sound1']}}){
  const w=createWorld({only:[jobs],saved:structuredClone(saved)});
  return {...w,j:w.world.byId.jobs};
}
function reopen(w,id){
  assert.equal(w.j.active.data.checkpoint,id);
  const saved=w.store.get('sandbox');
  assert.equal(saved.jobs.checkpoint.id,id);
  const next=drumWorld(saved);
  assert.equal(next.j.active.data.checkpoint,id);
  assert.equal(next.j.current.objective,w.j.current.objective);
  assert.equal(next.j.active.flags.drum,w.j.active.flags.drum);
  assert.equal(next.world.puppets.list.size,w.world.puppets.list.size);
  return next;
}
function recoverDrum(choice,saved){
  let w=drumWorld(saved);
  assert(w.j.start('sound2'));
  w=reopen(w,'briefing');
  startTalk(w.j,w.world,w.run);
  w=reopen(w,'plan');
  assert.equal(w.j.current.options.length,3);
  assert(w.j.choose(choice));
  skipTalk(w.j,w.world,w.run);
  if(choice===0){
    w=reopen(w,'intercept');
    moveTo(w.journey,-2.6,7.4);w.run(.05);
    w=reopen(w,'tail');
    // Trail the trolley at a safe distance, stopping whenever it stops.
    for(let i=0;i<1200&&w.j.active.data.do==='follow';i++){
      const t=w.j.current.target,dx=w.journey.x-t.x,dz=w.journey.z-t.z;
      const d=Math.hypot(dx,dz);
      if(d>1.45)moveTo(w.journey,t.x+1.4*dx/d,t.z+1.4*dz/d);
      w.run(.1);
      assert.equal(w.j.current.state,'active',w.j.current.reason);
    }
    w=reopen(w,'theft');
  }else if(choice===1){
    w=reopen(w,'pass');
    assert(w.j.active.cast.has('steward'));
    startTalk(w.j,w.world,w.run);
    w=reopen(w,'signout');
  }else{
    w=reopen(w,'circle');
    moveTo(w.journey,...places.fountain);
    w.j.offer(w.journey).use();
    // Use the visible arrow prompts on each beat of the silent 120 BPM clock.
    for(let i=1;i<=220&&w.j.active.data.do==='dance';i++){
      w.journey.stop();
      if(i>=60&&i%15===0){
        const prompt=w.j.current.objective;
        w.journey.forward=prompt.includes('up')?1:prompt.includes('down')?-1:0;
        w.journey.right=prompt.includes('right')?1:prompt.includes('left')?-1:0;
      }
      w.run(1/30,30);
    }
    assert(w.events.filter(e=>e.type==='beat').length>=4);
    w=reopen(w,'backstage');
  }
  const target=w.j.current.target;
  moveTo(w.journey,target.x,target.z);
  w.j.offer(w.journey).use();w.run(.05);
  if(choice===0){
    w=reopen(w,'escape');
    assert(w.j.active.carrying);
    moveTo(w.journey,0,5);
    w.run(4.2);
  }
  return reopen(w,'handoff');
}

for(const [choice,route] of ['pursuit','badge','diversion'].entries()){
  let w=recoverDrum(choice);
  assert.equal(w.j.flags.drum,undefined);
  assert(w.j.active.carrying);
  w.world.emit('confiscate');w.world.emit('busted');
  assert.equal(w.j.active.fails,1);
  assert.equal(w.j.active.load,null);
  assert.equal(w.j.active.off.length,0);
  assert(w.j.retry());
  const t=w.j.current.target;
  travelTo(w.journey,w.run,t.x,t.z);
  assert.equal(w.events.filter(e=>e.type==='campaign'&&e.kind==='delivery'&&e.route===route).length,1);
  w=reopen(w,'receipt');
  skipTalk(w.j,w.world,w.run);
  finish(w.j,w.world,w.run);
  assert.equal(w.world.cash,530);
  assert.equal(w.j.flags.drum,route);
  assert.equal(w.j.flags.condition,undefined);
  assert.equal(w.j.save().checkpoint,null);
  const replay=recoverDrum(1,w.store.get('sandbox'));
  const gate=replay.j.current.target;
  travelTo(replay.journey,replay.run,gate.x,gate.z);
  skipTalk(replay.j,replay.world,replay.run);
  finish(replay.j,replay.world,replay.run);
  const final=drumWorld(replay.store.get('sandbox'));
  assert.equal(final.j.current,null);
  assert.equal(final.j.flags.drum,route);
  assert.equal(final.j.save().stats.replays,1);
  assert.equal(final.j.save().stats.earned,280);
  assert.equal(final.world.cash,530);
}


// Fleet vehicles round-trip by slot, with no new vehicle or duplicate actor.
{
  const a=createWorld({saved:{jobs:{done:['sound1']}}});
  const garage=a.world.byId.vehicles,ride=garage.call('cart');
  assert(garage.mount(ride));
  a.run(.5);
  assert(a.world.byId.jobs.start('sound2'));
  const saved=a.store.get('sandbox');
  const b=createWorld({saved});
  const j=b.world.byId.jobs;
  assert.equal(b.world.byId.vehicles.current.slot,ride.slot);
  b.world.enter();
  assert.equal(b.world.byId.vehicles.list().filter(v=>v.rider==='visitor').length,1);
  assert.equal(j.locals.size,2);
  assert(j.abandon());
  assert.equal(b.store.get('sandbox').jobs.checkpoint,null);
  assert.equal(b.world.listeners.get('confiscate').size,0);
  const cp=saved.jobs.checkpoint;
  for(const bad of [{job:'fake'},{route:'badge'},{id:'receipt'},{at:{x:100,z:0,yaw:0}},{elapsed:Infinity}]){
    const invalid=drumWorld({jobs:{done:['sound1'],checkpoint:{...cp,...bad}}});
    assert.equal(invalid.j.current,null);
    assert(invalid.j.isDone('sound1'));
  }
}

// The real security system must restore an actual alarm. Receiving custody
// events in succession must remove both the load and the job listener.
{
  const checkpoint={job:'sound2',id:'escape',route:'pursuit',at:{x:-14.2,z:1.2,yaw:0},elapsed:68,skipped:0};
  const {world,events,store}=createWorld({saved:{jobs:{done:['sound1'],checkpoint}}});
  const {jobs:j,heat}=world.byId;
  assert(heat.stars>0);
  assert(j.active.load);
  world.byId.soakers.confiscate();
  world.emit('busted');
  assert.equal(j.active.fails,1);
  assert(!j.active.load);
  assert(j.retry());
  heat.clear();
  assert(events.some(e=>e.type==='campaign'&&e.kind==='alarm'&&e.stars===0));
  assert(j.abandon());
  assert.equal(store.get('sandbox').jobs.checkpoint,null);
}

// Free loans have permission before mounting, and return when abandoned.
// Unrelated traffic can crash while the player is carrying fragile soup.
for(const id of ['sound4','street1']){
  const {world,journey,run}=createWorld({saved:{jobs:{done:['sound1','sound2','sound3']}}});
  const {jobs:j,vehicles}=world.byId;
  assert(j.start(id));
  startTalk(j,world,run);
  if(id==='street1'){assert(j.choose(0));run(.1,30)}
  const loan=j.active.lent;
  assert(loan?.owned,'A free loan must not count as theft');
  moveTo(journey,loan.x,loan.z);journey.refresh();
  assert(world.offer?.vehicle===loan,'Loan must win the E prompt');
  assert(journey.use());run(1,30);
  assert(journey.ride===loan,id+' mounted '+journey.ride?.kind+' '+journey.prompt);
  if(id==='street1'){
    const other=vehicles.list().find(v=>v!==loan);
    assert(other);
    for(const type of ['bump','crash'])world.emit(type,{vehicle:other,speed:.6});
    run(.1,30);
    assert.equal(j.current.cargo,1);
    world.emit('crash',{vehicle:loan,speed:.6});run(.1,30);
    assert(j.current.cargo<1);
  }
  assert(journey.use());run(1,30);
  assert(j.abandon());
  assert(!vehicles.list().includes(loan));
  world.leave();
}

console.log('Jobs passed.');
