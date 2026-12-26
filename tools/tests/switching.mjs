// Ways to leave one activity for another that used to strand the player.
import assert from 'node:assert/strict';
import {createWorld,field} from './harness.mjs';
import {play} from '../finale-play.mjs';
import {stops} from '../../dist/routes.js';
import {story} from '../../dist/missions.js';
import {directions} from '../../dist/directions.js';
import {intermission} from '../../dist/credits.js';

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
  const section={children:[{},{},{},{}]},dialog={children:[section,{focus(){}}],setAttribute(){},showModal(){this.open=true}};
  const a=createWorld({saved:{cash:0,jobs:{done:story.map(s=>s.id),ending:'crowd',
    flags:{vance:'poster',backup:'crowd',end:'tape'},
    checkpoint:{job:'finale',id:'encore',route:'solo',end:'fight',at:{x:0,z:1.45,yaw:0},elapsed:500,skipped:0,slot:null}}}});
  const old=globalThis.document;
  globalThis.document={createElement:()=>dialog,getElementById:()=>({append(){}})};
  intermission({view:()=>({world:a.world,pause(){}}),stats:()=>({evaded:0,stunts:0}),halt(){},resume(){}}).bind(a.world);
  a.run(15,10);await Promise.resolve();
  globalThis.document=old;
  assert(dialog.open);
  assert.equal(section.children[1].textContent,'One last switch');
  assert.match(section.children[3].textContent,/Vance challenged/);
  assert.equal(a.world.byId.jobs.ending,'crowd');
  a.world.leave();
}
console.log('Switching between activities passed.');
