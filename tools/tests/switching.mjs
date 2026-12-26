// Ways to leave one activity for another that used to strand the player.
import assert from 'node:assert/strict';
import {createWorld,field} from './harness.mjs';
import {play,playStep} from '../finale-play.mjs';
import {stops} from '../../dist/routes.js';
import {story,byId} from '../../dist/missions.js';
import {jobs} from '../../dist/jobs.js';
import {directions} from '../../dist/directions.js';
import {intermission} from '../../dist/credits.js';

let seed=91;
Math.random=()=>{seed=seed*16807%2147483647;return seed/2147483647};
const port=n=>stops.find(s=>s.id==='port'+n);
const quay={x:.12,z:12.75};
const near=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);

// Pick a timed delivery by phone on an outer island, then reload or fail it.
for(const n of [3,4]){
  const a=createWorld(),jobs=a.world.byId.jobs;
  await play(a,{id:'street1',until:'plan'});
  assert(a.journey.travel(port(n)));a.run(.2,10);
  assert(jobs.choose(1));a.run(.3,10);
  const saved=a.store.get('sandbox');
  assert(near(saved.jobs.checkpoint.at,quay)<1,'Checkpoint on the main island');
  // Saves made before this fix hold the outer position.
  const old=structuredClone(saved);
  Object.assign(old.jobs.checkpoint.at,{x:port(n).x,z:port(n).z});
  for(const data of [saved,old]){
    const b=createWorld({saved:data}),q=b.world.byId.jobs;
    b.run(.1,10);
    assert.equal(b.journey.island,0);
    assert(near(b.journey,quay)<1);
    assert.equal(q.current.state,'active');
    b.world.leave();
  }
  a.journey.travel(port(0));a.run(.2,10);
  assert.equal(jobs.current.state,'failed');
  a.run(4,10);
  assert.equal(jobs.current.state,'active');
  assert(near(a.journey,quay)<1);
  a.world.leave();
}

// Make a phone decision on the other side of the island. The convoy
// reaches the first crate before a runner can get back from East Pier.
{
  const id='street5',choices={convoy:'market'};
  const w=createWorld({saved:{jobs:{done:['street1','street2']}}}),j=w.world.byId.jobs;
  await play(w,{id,until:'kitchen'});
  const lane={x:w.journey.x,z:w.journey.z};
  assert(w.journey.travel(port(2)));
  assert(j.choose(0));w.run(.2,10);
  const saved=w.store.get('sandbox');
  assert.equal(saved.jobs.checkpoint.id,'closing');
  assert(near(saved.jobs.checkpoint.at,lane)<1);
  for(let i=0;i<250&&!j.active.fails;i++)w.run(.1,10);
  assert.equal(j.current.reason,'A cart hit a crate');
  assert(j.retry());assert(near(w.journey,lane)<1);
  await play(w,{id,choices});
  assert(j.isDone(id));
  w.world.leave();
}

// Nothing starts during an arrest, and walking comes back after it.
{
  const a=createWorld(),{world:w,journey:j}=a,{heat,games,jobs}=w.byId;
  heat.add(2.2,'test');
  for(let i=0;i<600&&!(heat.custody.active&&!heat.stars);i++)a.run(.1,10);
  assert(heat.custody.active&&!heat.stars);
  assert(!games.start('danceoff'));
  assert(!jobs.start('sound1'));
  for(let i=0;i<600&&heat.custody.active;i++)a.run(.1,10);
  // The desk is tucked beside the tent, so try each way out.
  const from={x:j.x,z:j.z};
  let far=0;
  for(let i=0;i<4;i++){
    j.reset({...from,yaw:i*Math.PI/2});
    j.move(0,1,true);a.run(2,20);
    far=Math.max(far,near(j,from));
  }
  assert(far>.8,'Walked '+far+' at pace '+w.pace);
  w.leave();
}

// An arrest shakes the camera. The next visit starts steady.
{
  const {world:w}=createWorld();
  w.byId.heat.custody.start(w.byId.heat.guards[0]);
  assert(w.lens.shake>0);
  w.leave();w.enter();
  assert.equal(w.lens.shake,0);
  w.leave();
}

// Settle Dead Air by phone from far away. A retry starts beside Vera.
{
  const a=createWorld({saved:{jobs:{done:['sound1'],checkpoint:{job:'sound5',id:'seize',route:'weather',
    elapsed:0,skipped:0,at:{x:-16.7,z:1.4,yaw:0}}}}});
  a.run(.1,10);
  assert.equal(a.world.byId.jobs.active.data.checkpoint,'seize');
  assert(near(a.journey,{x:-9.6,z:8.6})<1.3);
  a.world.leave();
}

// The boat trial lets go of a ride first.
{
  const a=createWorld(),{journey:j,world:w}=a,garage=w.byId.vehicles;
  const v=garage.spawn('scooter',j.x,j.z,0,{owned:true});
  assert(garage.mount(v));a.run(.2,20);
  j.race();a.run(.2,20);
  assert.equal(j.mode,'boat');assert(j.trial);
  assert.equal(j.ride,null);assert.equal(v.rider,null);
  w.leave();
}

// The radar leads to the buoy and then the far pier, not back to the quay.
for(const [id,route,from] of [['eastbound','east',0],['homebound','sunrise',2]]){
  const a=createWorld({saved:{jobs:{done:['sound1','sound2'],
    checkpoint:{job:'sound6',id,route,elapsed:0,skipped:0,at:{x:0,z:8,yaw:0}}}}});
  const j=a.journey,jobs=a.world.byId.jobs;
  j.travel(port(from));assert(j.use());a.run(.25,20);
  assert.equal(j.mode,'boat');
  const t=jobs.current.target;
  assert(t.sea);
  const path=directions(field)(j,{...t,type:'mark',port:0,range:1.3,id:route});
  const [x,z]=path.dots.at(-1);
  assert(near({x,z},t)<1.3,'Route ends at the buoy');
  a.world.leave();
}

// One giver, two jobs. The pinned one is offered.
{
  const a=createWorld({saved:{jobs:{done:['sound1','street1']}}}),jobs=a.world.byId.jobs;
  const job=jobs.list().find(o=>o.id==='sound5');
  a.journey.reset(job.at);a.run(.25,20);
  assert.match(jobs.offer(a.journey).label,/The Long Echo/);
  jobs.prefer('Somewhere else');
  assert.match(jobs.offer(a.journey).label,/The Long Echo/);
  jobs.prefer(job.title);
  assert.match(jobs.offer(a.journey).label,/Dead Air/);
  a.run(.5,20);assert(a.journey.use());
  assert.equal(jobs.current.id,'sound5');
  a.world.leave();
}

// Paint waits for a ride that stays on the island.
{
  const a=createWorld({saved:{cash:500}}),{world:w,journey:j}=a,{games,vehicles}=w.byId;
  assert(games.buy('paint-plum'));
  const color=games.shop().find(o=>o.id==='paint-plum').color;
  const loan=vehicles.spawn('scooter',j.x,j.z,0,{owned:true});
  assert(vehicles.mount(loan));a.run(.2,20);
  assert(vehicles.paintWaiting);
  assert.notEqual(loan.colors[0],color);
  assert(vehicles.dismount(true));
  const own=vehicles.list().find(v=>v.slot!=null&&!v.rider&&!v.spec.sea);
  j.reset(own);
  assert(vehicles.mount(own));
  assert(!vehicles.paintWaiting);
  assert.equal(own.colors[0],color);
  w.leave();
}

// Credits describe the show that just ended.
{
  const section={children:[{},{},{},{}],append(node){this.children.push(node)}};
  const dialog={children:[section,{focus(){}}],setAttribute(){},showModal(){this.open=true}};
  const a=createWorld({saved:{cash:0,jobs:{done:story.map(s=>s.id),ending:'crowd',
    flags:{vance:'poster',backup:'crowd',end:'tape'},
    checkpoint:{job:'finale',id:'encore',route:'solo',end:'fight',at:{x:0,z:1.45,yaw:0},elapsed:500,skipped:0,slot:null}}}});
  const old=globalThis.document;
  globalThis.document={createElement:tag=>tag==='dialog'?dialog:{},getElementById:()=>({append(){}})};
  intermission({view:()=>({world:a.world,pause(){}}),stats:()=>({evaded:0,stunts:0}),halt(){},resume(){}}).bind(a.world);
  a.run(15,10);await Promise.resolve();
  globalThis.document=old;
  assert(dialog.open);
  assert.equal(section.children[1].textContent,'One last switch');
  assert.match(section.children[3].textContent,/Vance challenged/);
  assert.match(section.children[4].textContent,/Credits and notices.*Guide/);
  assert.equal(a.world.byId.jobs.ending,'crowd');
  a.world.leave();
}
console.log('Switching between activities passed.');

// Play the authored branches to obtain real checkpoints, including those
// gated by an earlier job's decisions. Every new step must be reached.
function open(saved){
  const custody={active:false};
  const heat=()=>({id:'heat',custody});
  const w=createWorld({only:[heat,jobs],saved});
  return {...w,j:w.world.byId.jobs,custody};
}
{
  const w=open(),{world,j}=w;
  assert(j.start('sound1'));
  for(let i=0;i<3;i++){
    world.player.down=9;world.emit('down');
    assert(!j.choose(1),'Cannot skip while knocked out');
    world.player.down=0;
    if(i<2)assert(j.retry());
  }
  assert(j.choose(1));
  assert.equal(j.current.step,2);
  world.leave();
}
function recover(saved,choices,mode){
  const w=open(structuredClone(saved)),{j,world,journey:p,custody}=w;
  const a=j.active,cp=saved.jobs.checkpoint;
  assert.equal(a?.data.checkpoint,cp.id);
  assert.equal(a.def.id,cp.job);
  const index=a.index,start={x:p.x,z:p.z,yaw:p.yaw};
  const away=p.x>0?port(1):port(2);
  if(mode==='walk'){
    p.move(0,1,true);w.run(.3,10);p.stop();
    if(a.index===index){assert(p.travel(away));w.run(.1,10)}
    if(a.state==='failed'){
      assert(j.retry());
      assert(near(p,start)<.5);
    }else if(a.index===index)assert(p.reset(start));
  }else if(mode==='reload'){
    // A phone answer or a conversation can end anywhere on the map.
    const prev=a.def.steps.slice(0,index).findLast(d=>a.wanted(d));
    const moving=['follow','chase'].includes(a.data.do)||a.data.do==='race'&&a.data.time;
    if(['convoy','procession'].includes(a.data.do)||moving&&['talk','say','choose'].includes(prev?.do)){
      const old=structuredClone(saved);
      Object.assign(old.jobs.checkpoint.at,{x:away.x,z:away.z});
      const remote=open(old);
      assert(near(remote.journey,start)<3,cp.id+' restart is too far away');
      assert(near(remote.j.save().checkpoint.at,start)<3,cp.id+' retry would return to the pier');
      playStep(remote,choices);
      remote.world.leave();
    }
    // Wrong answers must leave a useful clue and another try without
    // the dialogue that played before this checkpoint.
    if(a.data.do==='deduce'){
      assert(p.reset(a.where(a.data.at)));
      for(const [i,[,hint]] of a.data.answers.entries())if(hint){
        assert(j.choose(i));w.run(.1,10);
        assert.equal(j.current.objective,hint);
        assert(j.current.options);
        if(cp.id==='track')assert.match(hint,/last song/i);
      }
    }
  }else{
    if(['talk','dance'].includes(a.data.do)){
      assert(p.reset(j.current.target));
      j.offer(p).use();
    }
    if(mode==='abandon'){
      assert(j.abandon());
      assert.equal(w.store.get('sandbox').jobs.checkpoint,null);
      assert.equal(world.puppets.list.size,2);
      assert(!a.crew.size&&!a.things.size&&!a.off.length&&!a.talk.active&&!a.load);
      assert.deepEqual(j.flags,saved.jobs.flags);
      assert.equal(world.cash,saved.cash);
      world.leave();world.enter();
      assert(!j.running);
      assert(j.start(cp.job));
      assert.equal(j.active.index,0);
      world.leave();
      return;
    }
    if(mode==='arrest'){
      custody.active=true;
      world.emit('confiscate');world.emit('busted');
    }else{
      world.player.down=5;world.emit('down');
    }
    assert.equal(a.state,'failed');
    assert.equal(a.fails,1);
    assert(!a.off.length&&!a.load&&!a.crew.size&&!a.talk.active);
    assert(!j.retry());
    assert(p.travel(away));
    w.run(3,10);
    assert.equal(a.state,'failed');
    world.player.down=0;custody.active=false;
    world.emit(mode==='arrest'?'released':'recovered');
    w.run(.1,10);
    assert(near(p,start)<.5);
    assert.equal(a.index,index);
    assert.equal(a.state,'active');
  }
  if(a.index===index&&!a.over)playStep(w,choices);
  assert(a.index>index||j.isDone(cp.job));
  assert.equal(j.save().stats.skipped,0);
  assert.equal(world.cash,saved.cash+(j.isDone(cp.job)?a.def.reward:0));
  world.leave();
  assert.equal(world.puppets.list.size,0);
}

// Longer sweep. Start at the grab or the knockout and wait for the
// real escort, first aid and automatic restart, one fresh world each.
function interrupt(saved,arrest){
  const w=createWorld({saved:structuredClone(saved)}),{world}=w;
  const {heat,brawl,jobs:j}=world.byId,cp=saved.jobs.checkpoint;
  const label=cp.job+'/'+cp.id+(arrest?' arrest':' knockout');
  assert.equal(j.active?.data.checkpoint,cp.id,label);
  if(arrest){
    heat.add(3,'Security drill');
    assert(heat.custody.start(heat.squad.guards[0]));
    heat.custody.yield();
    w.run(.1,10);
  }else brawl.hurt(101);
  assert.equal(j.current.state,'failed',label);
  for(let i=0;i<300&&!j.running;i++)w.run(.1,10);
  assert(w.events.some(e=>e.type===(arrest?'released':'recovered')),label);
  assert(j.running,label);
  assert.equal(j.active.data.checkpoint,cp.id,label);
  assert.equal(j.active.fails,1,label);
  assert(!w.events.some(e=>e.type==='payout'),label);
  world.leave();
  assert.equal(world.puppets.list.size,0);
}

let count=0;
for(const job of byId.values()){
  const done=new Set(),seen=new Set();
  function requireJobs(def){
    for(const id of def.needs??[]){done.add(id);requireJobs(byId.get(id))}
  }
  requireJobs(job);
  const branches=job.steps.filter(d=>d.do==='choose');
  const width=Math.max(1,...branches.map(d=>d.options.length));
  for(let n=0;n<width;n++){
    const flags={},choices={};
    for(const id of done)for(const d of byId.get(id).steps)if(d.do==='choose')flags[d.flag]=d.options[n%d.options.length].value;
    for(const d of branches){
      const option=d.options[n%d.options.length];
      choices[d.flag]=option.value;
      if(option.fact)flags[option.fact[0]]=option.fact[1];
    }
    const w=open({cash:0,jobs:{done:[...done],flags}});
    assert(w.j.start(job.id));
    while(w.j.active){
      const {checkpoint}=w.j.active.data;
      if(!seen.has(checkpoint)){
        const saved=w.store.get('sandbox');
        assert(checkpoint&&saved.jobs.checkpoint.id===checkpoint);
        if(process.env.FULL_RECOVERY==='1'){
          interrupt(saved,true);
          interrupt(saved,false);
        }
        for(const mode of ['reload','arrest','walk','abandon','knockout']){
          try{recover(saved,choices,mode)}
          catch(error){console.error(job.id,checkpoint,mode);throw error}
        }
        seen.add(checkpoint);
      }
      playStep(w,choices);
    }
    assert(w.j.isDone(job.id));
    w.world.leave();
  }
  assert.equal(seen.size,job.steps.length,job.id);
  count+=seen.size;
}
console.log(count,'steps passed reload, arrest, walking off, giving up and knockout');
if(process.env.FULL_RECOVERY==='1')console.log(count,'escorts and',count,'first aid visits passed');
