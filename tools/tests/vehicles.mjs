import {assert,createWorld} from './harness.mjs';

// Every kind can be entered, driven and left on valid ground.
for(const kind of ['cart','buggy','quad','scooter','board','ski']){
  const {world,journey,events,run}=createWorld(),api=world.byId.vehicles;
  const v=api.list().find(o=>o.kind===kind&&!o.driver);
  assert(api.mount(v),kind);
  run(.9);
  const x=v.x,z=v.z;
  journey.move(0,1,true);run(1.5);
  assert(Math.hypot(v.x-x,v.z-z)>.1,kind+' moves');
  journey.move(1,1,true);run(3);
  assert(!v.blocked(v.x,v.z,v.heading,false),kind+' stays out of walls');
  for(const n of Object.values(journey.viewpoint(1.7)))assert(typeof n!=='number'||Number.isFinite(n));
  journey.move(0,0);
  // A hard crash may have thrown the visitor off already.
  if(journey.riding)assert(api.dismount(true),kind+' lets the visitor off');
  assert.equal(journey.mode,'walk');
  assert(world.field.valid(journey.x,journey.z,journey.y),kind+' exit');
  assert(events.some(e=>e.type==='mount')&&events.some(e=>e.type==='dismount'));
}
{
  const {world}=createWorld({saved:{vehicles:{parked:[['x'],[0,NaN,1,1],null]}}}),api=world.byId.vehicles;
  const n=api.list().length,v=api.spawn('cart',0,9,0);
  assert(v&&api.list().length===n+1);
  api.remove(v);
  assert.equal(api.list().length,n);
  assert.equal(api.spawn('tank',0,9),null);
}
console.log('Vehicles passed.');
