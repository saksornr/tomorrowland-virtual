import {assert,createWorld} from './harness.mjs';
import {systems} from '../../dist/systems.js';

{
  // Leave for a concert, return to Free Roam, and draw the visitor again.
  // The water toy pose lives for the whole session. Security and jobs add
  // their own layers for each visit.
  const {world,journey}=createWorld({only:[]});
  world.leave();
  let calls=0;
  journey.act=()=>calls++;
  for(const system of systems)world.add(system);
  const basePose=journey.act;
  for(let visit=1;visit<=3;visit++){
    world.enter();
    journey.act([],()=>{},journey,0);
    assert.equal(calls,visit,'Exactly one pose chain per visit');
    world.leave();
    assert.equal(journey.act,basePose,'Restore the original pose between visits');
  }
}
{
  const {world,journey,events,store,run}=createWorld();
  assert.equal(world.systems.length,systems.length);
  const x=journey.x,z=journey.z;
  journey.move(0,1);run(1);
  assert(Math.hypot(journey.x-x,journey.z-z)>.12,'The visitor still walks');
  const cash=world.cash;
  world.pay(40,'test');
  assert.equal(world.cash,cash+40);
  assert(!world.spend(1e9));
  assert(world.spend(40));
  assert.equal(events.filter(e=>e.type==='cash').length,2);
  assert.equal(store.get('sandbox').cash,cash);
  world.leave();
  assert(!world.enabled);
}
{
  // A saved wallet is restored, and damaged data is ignored.
  assert.equal(createWorld({saved:{cash:77}}).world.cash,77);
  assert.equal(createWorld({saved:'broken'}).world.cash,250);
  assert.equal(createWorld({saved:{cash:-5}}).world.cash,0);
}
{
  // Puppets collide with the island and keep their feet on the ground.
  const {world,run}=createWorld({only:[]});
  const p=world.puppets.spawn({seed:3}).place(0,9);
  let distance=0;
  run(2,60,()=>{distance+=p.move(0,-1,.222,1/60)});
  assert(distance>.3&&distance<.46,'Walked '+distance);
  assert(Math.abs(p.y-world.field.floor(p.x,p.z))<.01);
  world.puppets.remove(p);
  assert.equal(world.puppets.list.size,0);
}
console.log('Sandbox core passed.');
