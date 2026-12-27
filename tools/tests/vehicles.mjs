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
{
  const {world,run,store}=createWorld(),api=world.byId.vehicles;
  const v=api.list().find(o=>o.slot===0);
  assert(api.mount(v));run(1);
  const crash=speed=>world.emit('crash',{vehicle:v,speed,x:v.x,z:v.z});
  crash(.3);assert.equal(v.damage,0);
  crash(1.7);crash(1.7);assert(v.damage>.6&&v.damage<=1);
  assert(!api.recover(v));
  assert(api.dismount(true));
  const damage=v.damage;
  run(2);assert(v.damage<damage);
  world.emit('busted');
  assert(v.impounded&&!api.mount(v)&&!api.call(v.id));
  const copy=createWorld({saved:store.get('sandbox')});
  const resumed=copy.world.byId.vehicles.list().find(o=>o.slot===0);
  assert(resumed.impounded>0&&resumed.damage>0);
  copy.world.cash=0;
  copy.run(46,4);
  assert.equal(resumed.impounded,0);
  assert.equal(copy.world.cash,0);
  assert(copy.world.byId.vehicles.mount(resumed));
  const cash=world.cash;
  assert(api.recover(v,true));
  assert.equal(cash-world.cash,12);
  assert.equal(v.damage,0);
  assert(!api.recover(v,true),'No double billing');
  assert(api.mount(v));run(1);assert(api.dismount(true));
  world.cash=0;world.emit('busted');
  assert(v.impounded&&!api.recover(v,true));
  assert(api.recover(v));
  assert.equal(world.cash,0);
  assert(api.mount(v));
}
// Nothing is parked inside a stall. Sample the whole outline, not its centre.
{
  const {world}=createWorld(),{field}=world;
  for(const v of world.byId.vehicles.list()){
    if(v.spec.sea)continue;
    const [w,l]=v.spec.half,s=Math.sin(v.heading),c=Math.cos(v.heading);
    for(let i=-4;i<=4;i++)for(let k=-4;k<=4;k++){
      const a=w*i/4,b=l*k/4,x=v.x+a*c+b*s,z=v.z-a*s+b*c,ground=field.floor(x,z);
      assert(ground&&field.top(x,z)<ground+.03,v.kind+' parked in something at '+v.x+', '+v.z);
    }
  }
}
console.log('Vehicles passed.');
