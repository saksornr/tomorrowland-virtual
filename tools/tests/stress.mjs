// Replay a failing shuffle with node tools/tests/stress.mjs <seed>.
import {assert,createWorld,field,T} from './harness.mjs';
import {random} from '../../dist/model.js';
import {audience} from '../../dist/crowd.js';
import {lightField,worldUniforms} from '../../dist/lighting.js';
import {heat} from '../../dist/heat.js';
import {vehicles} from '../../dist/vehicles.js';
import {courses} from '../../dist/game-races.js';
import {stalls} from '../../dist/game-stalls.js';
import {sites} from '../../dist/incident-scenes.js';
import {stops} from '../../dist/routes.js';

const start=8118;
Math.random=random(start);
const guests=audience(new T.Scene(),lightField([]),worldUniforms(),field);
const loans=new Set(),{borrow,giveBack}=guests;
let borrowed=0;
guests.borrow=id=>{
  const guest=borrow(id);
  if(guest){assert(!loans.has(id));loans.add(id);borrowed++}
  return guest;
};
guests.giveBack=id=>{assert(loans.delete(id),'Unknown loan '+id);giveBack(id)};
const stats=w=>({
  people:w.puppets.list.size,props:w.parent.children.length,
  visible:w.parent.children.filter(p=>p.visible).length,
  listeners:[...w.listeners.values()].reduce((n,s)=>n+s.size,0),
  vehicles:w.byId.vehicles.list().length,loans:loans.size,
  fighters:w.byId.brawl?.scene.fighters.length,targets:w.byId.brawl?.scene.attackers.size
});
const port=stops.find(s=>s.id==='port0');
function check(w){
  const {journey:j,byId:{games,brawl,soakers,jobs,incidents,vehicles}}=w;
  const {focus,...lens}=w.lens;
  assert([j.x,j.y,j.z,j.speed,w.cash,w.pace??1,...Object.values(lens)].every(Number.isFinite));
  if(focus!==null)assert([focus.x,focus.y,focus.z].every(Number.isFinite));
  assert((w.pace??1)>=0&&(w.pace??1)<=1);
  assert.equal(j.riding,!!j.ride);
  if(j.trial)assert.equal(j.mode,'boat');
  assert.equal(vehicles.list().filter(v=>v.rider==='visitor').length,+j.riding);
  if(j.riding)assert.equal(vehicles.current,j.ride);
  const active=[j.trial,jobs.current,games.stalls.active,games.races.active,brawl.ring.active,soakers.match,incidents.active];
  assert(active.filter(Boolean).length<=1,'Two activities still running');
  if(games.stalls.active?.dance)assert.equal(w.pace,0);
}
function empty(w,pose){
  const {journey:j,byId:{games,brawl,soakers,jobs,incidents,heat,vehicles}}=w;
  assert(!heat.stars&&!heat.custody.active&&!games.current&&!jobs.current&&!incidents.active);
  assert(!soakers.match&&!brawl.ring.busy&&!w.player.down&&!j.ride);
  assert(!Object.values(w.held).some(Boolean));
  assert(!vehicles.list().some(v=>v.rider||v.passengers.some(Boolean)));
  assert(!brawl.scene.pool.some(s=>s.owner));
  assert.equal(j.act,pose);
  assert.equal(w.lens.focus,null);
  assert.equal(w.pace,undefined);
  for(const k of ['aim','kick','fov'])assert.equal(w.lens[k],0,k);
}

function regression(name,test){
  const g=createWorld();
  try{test(g,g.world.byId)}
  catch(e){console.error({seed:start,actions:[name]});throw e}
  finally{g.world.leave()}
}
// An E prompt can survive until the next simulation tick.
for(const [name,place] of [['races',courses[2].gates[0]],['stalls',stalls[4]]]){
  regression('cache '+name+', accept job by phone, press E, try Coastal Run',({journey:j},{games,jobs})=>{
    assert(j.reset(place));
    const play=games[name].offer(j);
    assert(play&&jobs.start('sound1'));
    play.use();
    assert(!games.current);
    j.race();
    assert(!j.trial&&jobs.running);
  });
}
regression('block, release, dance, stop, carry cannon, block, holster',({world:w,run},{games,soakers})=>{
  w.command('block');run(.2,10);w.release();
  assert(games.start('danceoff'));run(.5,10);
  assert.equal(w.pace,0);
  assert(games.stop());run(.5,10);
  assert.equal(w.pace,undefined);
  soakers.give('cannon');run(1,10);
  w.command('block');run(.3,10);w.release();run(1,10);
  assert.equal(w.pace,.6);
  soakers.equip('hands');run(1,10);
  assert.equal(w.pace,undefined);
});
regression('drive fast, switch to dance, mount, travel, drive fast, leave',({world:w,journey:j,run},{games,vehicles})=>{
  function drive(){
    assert(games.start('race-west'));
    j.move(0,1,true);run(.75,20);
    assert(Math.abs(j.speed)>.62);
  }
  drive();assert(games.start('danceoff'));
  assert(!w.player.down&&j.walking);
  assert(!vehicles.mount(vehicles.list()[0]));
  assert(!j.travel({x:90,z:90}));assert(games.current);
  assert(j.travel(port));assert(!games.current);assert.equal(w.pace,undefined);
  drive();assert(w.lens.fov>0);w.leave();
  assert.equal(w.player.down,0);
  assert(!j.ride&&j.walking);
});
regression('aim, spray, arrest during ducks, release, leave',({world:w,run},{games,soakers,heat})=>{
  assert(games.start('ducks'));soakers.give('cannon');run(1,10);
  w.command('aim');w.command('attack');run(.3,10);
  assert(w.lens.kick>0&&soakers.gun.trigger);
  assert(heat.custody.start(heat.guards[0]));
  assert(!games.current&&!soakers.gun.trigger);
  assert(!w.held.attack&&!w.held.aim);
  w.command('attack');run(.2,10);assert(!soakers.gun.trigger);
  w.leave();assert.equal(w.lens.kick,0);
});
regression('charge a punch, get grabbed',({world:w,run,events},{heat,brawl})=>{
  w.command('attack');run(.8,10);
  assert(brawl.you.loading>0);
  assert(heat.custody.start(heat.guards[0]));run(.5,10);
  assert(brawl.you.loading<0&&!w.held.attack);
  assert.equal(events.filter(e=>e.type==='punch').length,1);
});
regression('grabbed, try phone, Coastal Run, ride, then walk after release',({world:w,journey:j,run},{heat,games,jobs,brawl,soakers,vehicles})=>{
  assert(heat.custody.start(heat.guards[0]));run(.1,10);
  assert(!games.start('danceoff')&&!jobs.start('sound1')&&!brawl.ring.start()&&!soakers.startZone());
  assert(!vehicles.mount(vehicles.list()[0]));
  j.race();assert(j.walking&&!j.trial);
  heat.custody.yield();run(18,10);
  assert(!heat.custody.active);assert.equal(w.pace,undefined);
  const {x,z}=j;
  j.move(0,1);run(.5,10);assert(Math.hypot(j.x-x,j.z-z)>.01);
});
regression('box, target opponent, forfeit, take traffic cart, try Splash Zone, exit',({world:w},{brawl,vehicles,soakers})=>{
  const {ring,scene}=brawl,n=vehicles.list().length;
  assert(ring.start());assert(scene.turn(ring.opponent,brawl.you));assert(ring.forfeit());
  assert.equal(scene.attackers.size,0);
  const cart=vehicles.list().find(v=>v.driver);
  assert(vehicles.mount(cart));assert(!soakers.startZone());
  w.leave();assert(!ring.start()&&!soakers.startZone()&&!vehicles.mount(cart));
  w.enter();assert.equal(vehicles.list().length,n);assert(!vehicles.mount(cart));
});
regression('play, get knocked out, leave, try phone',({world:w},{games,brawl})=>{
  assert(games.start('danceoff'));brawl.hurt(200);
  assert(!games.current);w.leave();assert(!games.start('danceoff'));
});
regression('remove a loaned jet ski in open water, then exit on another',({world:w,journey:j},{vehicles})=>{
  for(const exit of [false,true]){
    const ski=vehicles.spawn('ski',26,19);
    assert(vehicles.mount(ski)&&!vehicles.dismount(true));
    if(exit)w.leave();else vehicles.remove(ski);
    assert(j.walking&&!j.ride&&!vehicles.current&&!vehicles.list().includes(ski));
    assert(field.valid(j.x,j.z,j.y));
  }
});
regression('box, miss near a fan, swing past a spectator',({world:w,journey:j,run,events},{brawl})=>{
  assert(brawl.ring.start());run(1.5,10);
  const guest={x:j.x,z:j.z+.09,staff:true};
  w.guests={around:()=>[guest]};
  j.heading=j.yaw=Math.PI;
  w.command('attack');w.release();run(.32,25);
  assert(events.some(e=>e.type==='punch'&&e.by===j));
  assert(!events.some(e=>e.type==='crime'));
  const spectator=w.puppets.spawn({});
  spectator.place(j.x,j.z+.09);
  const f=brawl.fighter(spectator);
  j.heading=Math.PI;
  assert.notEqual(brawl.you.reach({reach:.14}),f);
});

// Render the jet ski and wake, leave at sea, then use them again.
{
  const {world:w,journey:j,run}=createWorld({only:[vehicles]});
  const camera=new T.PerspectiveCamera(65,16/9,.01,100);
  w.leave();const before=stats(w);
  for(let i=0;i<2;i++){
    w.enter();
    const fleet=w.byId.vehicles;
    assert(fleet.mount(fleet.list().find(v=>v.kind==='ski')));
    j.move(0,1,true);run(2,10);
    camera.position.set(j.x,j.y,j.z);
    w.frame(camera,1);assert(stats(w).visible>0);
    w.leave();assert(j.walking&&!j.ride);assert.deepEqual(stats(w),before);
  }
}
// Only the rendered patrol builds a strip of foam outside the boat.
{
  const {world:w,journey:j,run}=createWorld({only:[heat]});
  const before=w.parent.children.length;
  w.renderer={};
  j.board(0,19,0);w.byId.heat.add(3,'test');run(3,10);
  assert(w.byId.heat.seaCrews.length);
  const wake=[];
  w.parent.traverse(o=>{if(o.isPoints||o.geometry?.attributes.strip)wake.push(o)});
  assert.equal(wake.length,2);
  let disposed=0;
  for(const o of wake)for(const v of [o.geometry,o.material])v.addEventListener('dispose',()=>disposed++);
  w.leave();assert.equal(w.parent.children.length,before);assert.equal(disposed,4);
}

// Count even hidden children against a fresh world that never played.
function build(){
  const g=createWorld(),{world:w}=g;
  w.leave();w.guests=guests;
  return g;
}
const control=build(),baseline=stats(control.world);
assert.equal(baseline.people+baseline.visible+baseline.loans,0);
regression('warm, race, leave, return to the starting line',({world:w},{games})=>{
  games.warm();
  for(let i=0;i<2;i++){
    assert(games.start('race-west'));
    const visible=w.parent.children.filter(m=>m.visible&&m.material?.uniforms?.power);
    assert(visible.length>=2);
    w.leave();assert.deepEqual(stats(w),baseline);
    w.enter();
  }
});
const totals={};
function shuffle(seed){
  const actions=[],roll=random(seed),pick=list=>list[Math.floor(roll()*list.length)];
  Math.random=random(seed);
  try{
    const {world:w,journey:j,run,events}=build(),pose=j.act;
    const {games,vehicles,heat,brawl,soakers,jobs,incidents,island}=w.byId;
    const step=()=>{j.update(.1);w.update(.1);check(w)};
    const exit=()=>{
      w.leave();empty(w,pose);assert.deepEqual(stats(w),baseline);
      j.reset();w.enter();check(w);
    };
    const menu={
      pursuit:()=>heat.add(5,'test'),
      arrest:()=>{if(j.walking&&!w.player.down)heat.custody.start(heat.guards[0])},
      yield:()=>heat.custody.yield(),
      race:()=>games.start('race-west'),
      slalom:()=>games.start('slalom'),
      coastal:()=>j.race(),
      dance:()=>games.start('danceoff'),
      ducks:()=>games.start('ducks'),
      box:()=>brawl.ring.start(),
      splash:()=>soakers.startZone(),
      fight:()=>{const g=guests.around(j.x,j.z,1,j.y).find(g=>!g.staff);if(g)brawl.topple(g.id,{damage:20})},
      incident:()=>{
        if(j.walking&&!heat.custody.active&&!w.player.down){
          j.reset(sites[2]);
          run(13,5);
        }
      },
      job:()=>jobs.start('sound1'),
      cancel:()=>{games.stop();jobs.abandon();brawl.ring.forfeit()},
      travel:()=>j.travel(port),
      cart:()=>vehicles.mount(vehicles.list().find(v=>v.driver)),
      crew:()=>island.dispatch('crowd'),
      alarm:()=>{w.command('aim');w.command('attack')},
      guard:()=>w.command('block'),
      attack:()=>{w.release();w.command('attack')},
      use:()=>j.use(),
      down:()=>brawl.hurt(200),
      move:()=>j.move(0,1,true),
      exit
    };
    w.enter();
    for(let i=0;i<2;i++){
      const list=Object.keys(menu);
      while(list.length){
        const name=pick(list);
        list.splice(list.indexOf(name),1);
        const ticks=pick([1,2,5,10,23]);
        actions.push(name+' '+ticks);
        menu[name]();
        for(let t=0;t<ticks;t++)step();
      }
    }
    actions.push('exit');w.leave();empty(w,pose);assert.deepEqual(stats(w),baseline);
    for(const e of events){
      const key=e.type==='game'&&e.state==='started'?e.id:['job','incident'].includes(e.type)?e.type+' '+e.state:e.type;
      totals[key]=(totals[key]??0)+1;
    }
  }catch(e){console.error(JSON.stringify({seed,actions}));throw e}
}
const single=process.argv[2];
if(single)shuffle(Number(single));
else{
  for(let i=0;i<96;i++)shuffle(start+i);
  for(const key of ['heat','grabbed','busted','race-west','boxing','incident started','job started','down'])assert(totals[key]>0,key);
  assert(borrowed>0);
}
console.log('Stress passed',single??'8118–8213',{baseline,borrowed});
