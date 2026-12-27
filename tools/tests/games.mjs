// Scripted player tests for games.js, game-races.js, game-stalls.js,
// game-world.js, brawl-ring.js, and brawl-tents.js.
import {assert,createWorld,field,T} from './harness.mjs';
import {games} from '../../dist/games.js';
import {random} from '../../dist/model.js';
import {courses,rampDefs} from '../../dist/game-races.js';
import {stalls} from '../../dist/game-stalls.js';
import {metre,model} from '../../dist/props.js';
import {soakers} from '../../dist/soakers.js';
import {render,rate,variants} from '../../dist/effects-audio.js';
import {murals,tokens,records as vinylRecords,rivalPosters,properties,shopItems} from '../../dist/game-world.js';
import {vehicles} from '../../dist/vehicles.js';
import {brawl} from '../../dist/brawl.js';
import {tents,aidTents} from '../../dist/brawl-tents.js';
import {ringSpot,ringHalf,boxers} from '../../dist/brawl-ring.js';
import {water} from '../../dist/navigation.js';

Math.random=random(8118);
function checkGeometry(geo,label){
  assert.ok(geo&&geo.attributes?.position,`${label}: has position attribute`);
  const pos=geo.attributes.position.array;
  const norm=geo.attributes.normal.array;
  const idx=geo.index?.array;
  assert.ok(pos.length>0&&pos.length%3===0,`${label}: non-empty positions`);
  assert.equal(norm.length,pos.length,`${label}: matching normals`);
  for(let i=0;i<pos.length;i++)assert.ok(Number.isFinite(pos[i]),`${label}: finite position`);
  for(let i=0;i<norm.length;i++)assert.ok(Number.isFinite(norm[i]),`${label}: finite normal`);
  assert.ok(idx&&idx.length>0&&idx.length%3===0,`${label}: indexed triangles`);
  const maxVert=pos.length/3;
  for(let i=0;i<idx.length;i++){
    assert.ok(idx[i]>=0&&idx[i]<maxVert,`${label}: valid index ${idx[i]}`);
  }
}

// 1. Placement validity on shipped walk mesh & ocean.
{
  assert.ok(field.valid(ringSpot.x,ringSpot.z),'Boxing ring sits on valid ground');
  for(const t of tents)assert.ok(field.valid(t.x,t.z),`First aid tent ${t.id} on valid ground`);
  for(const r of rampDefs)assert.ok(field.valid(r.x,r.z),`Ramp ${r.id} on valid ground`);
  for(const c of courses){
    for(const [i,g] of c.gates.entries()){
      if(c.kind==='sea')assert.ok(water(g.x,g.z,.35),`${c.id} gate ${i} in open water`);
      else assert.ok(field.valid(g.x,g.z),`${c.id} gate ${i} on valid land (${g.x},${g.z})`);
    }
  }
  for(const s of stalls)assert.ok(field.valid(s.x,s.z),`Stall ${s.id} on valid ground`);
  for(const m of murals)assert.ok(field.valid(m.x,m.z),`Mural ${m.id} on valid ground (${m.x},${m.z})`);
  for(const t of tokens)assert.ok(field.valid(t.x,t.z),`Token ${t.id} on valid ground (${t.x},${t.z})`);
  for(const r of vinylRecords)assert.ok(field.valid(r.x,r.z),`Record ${r.id} on valid ground (${r.x},${r.z})`);
  for(const p of rivalPosters)assert.ok(field.valid(p.x,p.z),`Poster ${p.id} on valid ground (${p.x},${p.z})`);
  for(const p of properties)assert.ok(field.valid(p.x,p.z),`Property ${p.id} on valid ground (${p.x},${p.z})`);
}

// 2. First aid tents: valid Batch geometry, nearest, blips, free heal offer.
{
  const w=createWorld({only:[brawl]});
  const b=w.world.byId.brawl;
  assert.ok(b.tents.meshes.length===tents.length,'All tent meshes built');
  checkGeometry(b.tents.geometry,'First aid tent');
  for(const [i,t] of tents.entries()){
    const near=b.tents.nearest(t.x,t.z),mesh=b.tents.meshes[i];
    assert.ok(field.valid(near.x,near.z),'Tent wake spot is valid');
    const eye=new T.Vector3(near.x,mesh.position.y+.14,near.z);
    const forward=new T.Vector3(t.x-near.x,0,t.z-near.z).normalize();
    // Sample beside the narrow slit between the two rear curtains.
    eye.x+=forward.z*.042;eye.z-=forward.x*.042;
    mesh.updateMatrixWorld();
    const ray=new T.Raycaster(eye,forward,0,.235);
    assert.equal(ray.intersectObject(mesh,false).length,0,'The entry is open from the recovery spot');
    eye.addScaledVector(forward,.68);
    forward.negate();
    ray.set(eye,forward);
    assert(ray.intersectObject(mesh,false).length,'The curtain closes the back');
  }
  assert.equal(b.tents.blips().length,tents.length);
  w.journey.reset({x:tents[0].x+.1,z:tents[0].z+.1,yaw:0});
  assert.equal(b.tents.offer(w.journey,b),null,'No heal offer at full health');
  w.world.player.health=40;
  const offer=b.tents.offer(w.journey,b);
  assert.ok(offer&&/First aid/i.test(offer.label),'Offers healing when hurt');
  offer.use();
  assert.equal(w.world.player.health,w.world.player.max,'Full health restored');
  assert.ok(aidTents(w.world).advice(.5).length>0);
}

// 3. Land race: start, hit checkpoints, finish, par medal, ghost, cash reward, save/load.
{
  const w=createWorld({only:[vehicles,games]});
  const g=w.world.byId.games;
  assert.ok(g.list().length>=9,'All races, stunts, and stalls listed');
  assert.ok(w.world.ramps.length===rampDefs.length,'Stunt ramps registered on world.ramps');
  const startCash=w.world.cash;
  const course=courses.find(c=>c.id==='race-west');
  assert.equal(g.start(course.id),true);
  assert.equal(g.current.id,course.id);
  for(const gate of course.gates){
    if(w.world.byId.vehicles.current)w.world.byId.vehicles.current.place(gate.x,gate.z,gate.yaw);
    w.journey.x=gate.x;w.journey.z=gate.z;
    w.run(.1,30);
  }
  assert.equal(g.current,null,'Race ended after final checkpoint');
  const done=w.events.find(e=>e.type==='game'&&e.id===course.id&&e.state==='finished');
  assert.ok(done,'Game finished event emitted');
  assert.equal(done.medal,'gold','Fast test run earns gold medal');
  assert.ok(w.world.cash>startCash,'Cash reward paid');
  const entry=g.list().find(i=>i.id===course.id);
  assert.ok(entry.best>0&&entry.best===done.best,'Best time recorded');

  // Re-run to ensure ghost playback runs cleanly without crashing.
  g.start(course.id);
  w.run(.5,30);
  assert.equal(g.stop(),true);
  assert.equal(g.current,null);

  // Verify persistence round-trip.
  const saved=w.store.get('sandbox');
  const w2=createWorld({only:[vehicles,games],saved});
  const entry2=w2.world.byId.games.list().find(i=>i.id===course.id);
  assert.equal(entry2.best,entry.best,'Best race time restored from save');
}

// 4. Water slalom course (jet ski over open water).
{
  const w=createWorld({only:[vehicles,games]});
  const g=w.world.byId.games;
  const slalom=courses.find(c=>c.id==='slalom');
  const cash=w.world.cash;
  assert.equal(g.start('slalom'),true);
  assert.equal(w.journey.mode,'ride','Player mounted on jet ski');
  assert.ok(w.world.byId.vehicles.current.spec.sea,'Jet ski is a sea vehicle');
  for(const gate of slalom.gates){
    w.world.byId.vehicles.current.place(gate.x,gate.z,gate.yaw);
    w.journey.x=gate.x;w.journey.z=gate.z;
    w.run(.12,30);
  }
  assert.equal(g.current,null,'Slalom completed');
  assert.ok(w.world.cash>cash,'Slalom paid reward');
}

// 5. Stunt ramps & stunt scoring event tracking.
{
  const w=createWorld({only:[vehicles,games]});
  const g=w.world.byId.games;
  assert.equal(w.world.ramps.length,6);
  const v=w.world.byId.vehicles.list().find(o=>o.kind==='buggy');
  const r=w.world.ramps[0];
  v.ramps=w.world.ramps;
  assert.ok(v.incline(r.x,r.z)>0,'Vehicle physics detects ramp incline height');
  // Emit a stunt event and confirm high-score tracking.
  w.world.emit('stunt',{title:'Big air',score:320,air:1.2,spin:0,x:r.x,z:r.z});
  assert.equal(g.races.stuntBest,320);
  assert.equal(g.races.stuntCount,1);
  assert.ok(w.events.some(e=>e.type==='game'&&e.id==='stunts'&&e.best===320));
}

// 6. Carnival mini-games: Hoops, Knock Em Down, Ring The Bell, Duck Shoot.
{
  const w=createWorld({only:[games]});
  const g=w.world.byId.games;

  // Hoops (30s timer, time shots at peak)
  assert.equal(g.start('hoops'),true);
  w.run(.5,60);
  for(let i=0;i<6;i++){
    g.stalls.active.meter=1;
    w.world.command('attack',true);w.world.command('attack',false);
  }
  assert.ok(g.current.score>=12,'Hoops scored swishes at peak');
  w.run(31,10);
  assert.equal(g.current,null,'Hoops ended when timer hit zero');
  assert.ok(g.list().find(i=>i.id==='hoops').best>=12);

  // Knock Em Down (3 balls, peak knocks 3 cans each -> 6 total wins early)
  assert.equal(g.start('cans'),true);
  g.stalls.active.meter=1;
  w.world.command('attack',true);w.world.command('attack',false);
  g.stalls.active.meter=1;
  w.world.command('attack',true);w.world.command('attack',false);
  assert.equal(g.current,null,'Knock Em Down finishes when all 6 cans fall');
  assert.equal(g.list().find(i=>i.id==='cans').best,6);

  // Ring The Bell (peak rings bell immediately)
  assert.equal(g.start('bell'),true);
  g.stalls.active.meter=.98;
  w.world.command('attack',true);w.world.command('attack',false);
  assert.equal(g.current,null,'Bell finishes on ringing the bell');
  assert.ok(w.events.some(e=>e.type==='bell'),'Bell event emitted');
  assert.ok(g.list().find(i=>i.id==='bell').best>=95);

  // Duck Shoot (accepts both direct attack and soak event)
  assert.equal(g.start('ducks'),true);
  w.world.command('attack',true);w.world.command('attack',false);
  w.world.emit('soak',{x:stalls.find(s=>s.id==='ducks').x,z:stalls.find(s=>s.id==='ducks').z,amount:1});
  assert.ok(g.current.score>=2,'Duck Shoot scores hits from attack and soak events');
  w.run(31,10);
  assert.equal(g.current,null,'Duck Shoot ended cleanly');
  assert.equal(w.world.puppets.list.size,0,'Duck decoys cleaned up');
}

// Check the drawn pieces as well as the scores. A throw finishes in
// the stand's own buffer. The shared geometry must be usable again.
{
  const {world:w,journey:j,run,events}=createWorld({only:[games]});
  const g=w.byId.games,meshes=id=>w.parent.children.filter(m=>m.geometry===model(id).geometry);
  const [basket]=meshes('hoop'),[booth]=meshes('booth'),[puck]=meshes('puck');
  const tins=meshes('can'),base=puck.position.y;
  const sounds=()=>events.filter(e=>e.type==='carnival').map(e=>e.kind);
  const hit=()=>{g.stalls.active.meter=.98;w.command('attack');w.command('attack',false)};
  const near=(a,b,eps=.00001)=>assert(Math.abs(a-b)<eps,a+' differs from '+b);
  // A start from behind the counter takes the player to the throwing line.
  const s=stalls.find(s=>s.id==='cans');
  j.reset({x:s.x,z:s.z-.47,yaw:Math.PI});
  const offer=g.stalls.offer(j);
  assert.equal(offer.label,'Play '+s.title);assert(offer.use());
  near(j.z,s.z+s.line,.011);near(j.yaw,0);
  assert.equal(tins.length,6);
  for(const [i,m] of tins.entries()){
    const row=[2,1,1,0,0,0][i];
    near((m.position.y-booth.position.y)/metre,1.009+.196*row);
    near((m.position.z-booth.position.z)/metre,-.35);
  }
  const loaded=booth.geometry;
  assert.equal(loaded.drawRange.count,model('booth').geometry.index.count+model('baseball').geometry.index.count);
  hit();assert.equal(g.current.score,3);
  run(.3);assert.deepEqual(sounds(),['throw']);
  assert(tins.every(m=>m.rotation.z===0),'Cans stay upright before impact');
  run(.22);assert.deepEqual(sounds(),['throw','tin']);
  assert(tins.slice(0,3).every(m=>Math.abs(m.rotation.z)>.1));
  assert(tins.slice(3).every(m=>m.rotation.z===0));
  hit();assert(!g.current&&g.busy);
  run(1.35);assert(!g.busy);
  assert.deepEqual(sounds(),['throw','tin','throw','tin']);
  for(const m of tins){
    near(Math.abs(m.rotation.z),Math.PI/2);
    near((m.position.y-booth.position.y)/metre,1.071);
  }
  assert.equal(booth.geometry,model('booth').geometry);
  g.start('cans');assert.equal(booth.geometry,loaded);
  assert(tins.every(m=>m.rotation.z===0));
  g.stop();
  g.start('bell');hit();
  assert(!g.current&&g.busy);
  run(.1);near(puck.position.y,base);
  run(.585);
  assert(puck.position.y-base>5.72*metre,'Puck reaches the clapper');
  assert.deepEqual(sounds().slice(-2),['strike','brass']);
  run(.7);near(puck.position.y,base);assert(!g.busy);
  g.start('hoops');hit();
  run(1.055,200);
  assert.equal(g.current.score,3);assert.equal(sounds().at(-1),'net');
  // The leading ball passes through the centre of the ring at 3.05 m.
  const a=basket.geometry.attributes.position,start=model('hoop').geometry.attributes.position.count;
  const point=new T.Vector3(),bounds=new T.Box3();
  for(let i=start;i<start+model('ball').geometry.attributes.position.count;i++)
    bounds.expandByPoint(point.fromBufferAttribute(a,i));
  bounds.getCenter(point).divideScalar(metre);
  near(point.x,0,.003);near(point.y,3.05,.003);near(point.z,.2,.003);
  assert(g.stop());assert.equal(basket.geometry,model('hoop').geometry);
  assert(!g.stalls.handsBusy);
  w.leave();
}

// Walking up with the stick held gives you time to let go. Taking a
// deliberate step away frees the hands and restores ordinary controls.
{
  const {world:w,journey:j,run,notes}=createWorld({only:[games]});
  const g=w.byId.games;
  for(const id of ['cans','hoops','bell','ducks']){
    assert(g.start(id));
    j.move(0,1,true);run(.25);
    assert(g.stalls.handsBusy&&g.current);
    j.stop();run(.32);
    assert.equal(w.pace,undefined);
    j.refresh();
    const leave=g.offer(j);
    assert.equal(leave.label,'Leave game');
    assert(j.use());assert(!g.busy);
    assert(g.start(id));
    assert(!leave.use(),'Old leave prompt cannot stop a new round');
    j.move(0,-1,true);run(.85);
    assert(!g.current&&!g.stalls.handsBusy&&!g.stalls.lane);
    assert.equal(w.pace,undefined);
    assert(!g.stalls.triggerAttack());
    assert.equal(notes.at(-1),'Left '+stalls.find(s=>s.id===id).title);
  }
  assert(g.start('danceoff'));
  for(let i=0;i<60;i++){j.move(-1,0);run(1/60)}
  assert(j.dancing&&j.dance>.95);
  j.refresh();assert(j.use());
  assert(!g.current&&!j.dancing);assert.equal(w.pace,undefined);
  w.leave();
}

// The gallery loan is local to a round. Track moving targets at the
// pins in the rendered scene, including while a target is tipped over.
{
  const {world:w,journey:j,run,events}=createWorld({only:[games,soakers]});
  const g=w.byId.games,kit=w.byId.soakers,original=kit.save();
  const meshes=w.parent.children.filter(m=>m.userData.cameraObstacle&&
    [model('duck').geometry,model('star').geometry].includes(m.geometry));
  assert(g.start('ducks'));assert(g.stalls.handsBusy);
  const targets=[...w.puppets.list].filter(p=>p.decoy);
  assert.equal(targets.length,6);assert.equal(meshes.length,6);
  const z=targets[0].z;
  run(.4);assert(Math.abs(targets[0].z-z)>.005);
  const check=()=>targets.forEach((p,i)=>{
    const v=meshes[i].position;
    assert(Math.hypot(p.x-v.x,p.y+p.lift-v.y,p.z-v.z)<.000001);
  });
  check();
  w.command('attack');w.command('attack',false);
  const used=targets.findIndex(p=>!p.visible);
  assert(used>=0);assert.equal(g.current.score,used%3===2?2:1);
  run(.15);
  const rays=[];g.stalls.spray({strand(...args){rays.push(args)}});
  assert.equal(rays.length,1);
  assert(rays[0][0]>j.x&&rays[0][3]<targets[used].x);
  assert.equal(meshes[used].rotation.x,0);
  run(.31);check();
  assert(meshes[used].rotation.x>1.5);
  assert.equal(events.filter(e=>e.type==='soak'&&e.weapon==='gallery').length,1);
  const score=g.current.score;
  w.emit('soak',{target:targets[used]});
  w.emit('soak',{target:j,x:targets[2].x,z:targets[2].z});
  assert.equal(g.current.score,score,'A downed target or bystander cannot score');
  run(2);check();assert(targets.every(p=>p.visible));
  w.emit('soak',{target:targets[5]});
  assert.equal(g.current.score,score+2);
  assert(g.stop());assert(!g.stalls.handsBusy);
  assert.deepEqual(kit.save(),original);
  assert(targets.every(p=>!w.puppets.list.has(p)));
  assert(kit.equip('pistol'));run(.5);
  assert(g.start('ducks'));assert(!g.stalls.handsBusy);
  const amount=kit.current.level;
  w.command('attack');run(.3);w.command('attack',false);
  assert(kit.current.level<amount,'A filled toy can still spray normally');
  g.stop();w.leave();
}

for(const id of ['tin','brass'])for(let i=0;i<variants(id);i++){
  const pcm=render(id,i);
  const peak=pcm.reduce((p,v)=>Math.max(p,Math.abs(v)),0);
  assert(Math.abs(peak-.92)<1e-5&&pcm.every(Number.isFinite));
  assert(pcm[0]===0&&pcm.at(-1)===0);
  assert(id==='brass'?pcm.length>rate:pcm.length<rate);
}

// 7. Dance-Off mini-game (using game-dance.js).
{
  const w=createWorld({only:[games]});
  const g=w.world.byId.games;
  assert.equal(g.start('danceoff'),true);
  const d=g.stalls.active.dance;
  assert.ok(d&&d.steps.length===24,'Dance-Off spawned 24 beat steps');
  const map=[[-1,0],[0,1],[0,-1],[1,0]];
  // Drive player arrows right on each beat.
  let stepsHit=0;
  for(let i=0;i<1600&&g.current;i++){
    const next=d.steps[d.next];
    if(next&&!next.state&&Math.abs(next.at-d.clock)<.12){
      const [rx,fy]=map[next.side];
      w.journey.right=rx;w.journey.forward=fy;
      stepsHit++;
    }else{
      w.journey.right=0;w.journey.forward=0;
    }
    w.run(1/60,60);
  }
  w.journey.right=0;w.journey.forward=0;
  assert.equal(g.current,null,'Dance-Off completed');
  assert.ok(stepsHit>10&&g.list().find(i=>i.id==='danceoff').best>0,'Dance-Off scored points and saved best');
}

// 8. Collectibles, bonus payout, shops, paint, upgrades, and property passive income.
{
  const w=createWorld({only:[vehicles,games]});
  const g=w.world.byId.games;
  w.world.cash=1000;
  // Murals, tokens, records, posters
  assert.equal(g.collect('mural',murals[0].id),true);
  assert.equal(g.collect('mural',murals[0].id),false,'Duplicate collect ignored');
  for(const p of rivalPosters)g.collect('poster',p.id);
  const cols=g.collection();
  assert.equal(cols.find(c=>c.id==='murals').count,1);
  assert.equal(cols.find(c=>c.id==='posters').count,rivalPosters.length);
  assert.ok(w.events.some(e=>e.type==='collect'&&e.kind==='poster'&&e.count===rivalPosters.length));

  // Auto-collect token on walk-by
  const tok=tokens[0];
  w.journey.x=tok.x;w.journey.z=tok.z;
  w.run(.1,30);
  assert.equal(g.collection().find(c=>c.id==='tokens').count,1,'Token auto-collected on pass');

  // Shop: merch, paint, property (water gun upgrades are sold by soakers)
  assert.ok(g.shop().length===shopItems.length);
  assert.equal(g.buy('merch-tee'),true);
  assert.equal(g.buy('merch-tee'),false,'Cannot buy owned outfit twice');
  assert.equal(g.buy('paint-gold'),true);
  assert.equal(g.buy('prop-noodles'),true);
  assert.ok(w.events.filter(e=>e.type==='buy').length===3,'Buy events emitted');

  // Passive property income every 60s
  const before=w.world.cash;
  w.run(61,10);
  assert.equal(w.world.cash,before+25,'Owned Noi’s Noodles paid passive income');

  // Persistence & damaged save resilience
  const saved=w.store.get('sandbox');
  const w2=createWorld({only:[vehicles,games],saved});
  const g2=w2.world.byId.games;
  assert.equal(g2.collection().find(c=>c.id==='posters').count,rivalPosters.length);
  assert.equal(g2.shop().find(i=>i.id==='prop-noodles').owned,true);
  assert.doesNotThrow(()=>createWorld({only:[games],saved:{games:'corrupted'}}));
}

// 9. West Gardens boxing ring: geometry, start, rounds, KO win, ring-out, down recovery, persistence.
{
  const w=createWorld({only:[brawl]});
  const b=w.world.byId.brawl;
  const ring=b.ring;
  assert.ok(ring.mesh,'Ring mesh created on enter');
  checkGeometry(ring.mesh.geometry,'Boxing ring');

  // Offer near ring
  w.journey.reset({x:ringSpot.x,z:ringSpot.z+.5,yaw:0});
  const offer=ring.offer(w.journey);
  assert.ok(offer&&/Box Noodle Sam/.test(offer.label));
  offer.use();
  assert.equal(ring.active,true);
  assert.ok(w.events.some(e=>e.type==='bell'));

  // Advance past countdown into round 1
  w.run(1.6,60);
  assert.equal(ring.state,'round');
  assert.ok(ring.opponent&&ring.opponent.sparring,'Opponent is sparring (no crimes)');
  assert.ok(ring.busy);

  // Beat opponent by KO
  const startCash=w.world.cash;
  ring.opponent.hurt(999,{x:ringSpot.x,z:ringSpot.z+.1,force:.5,up:.2});
  w.run(.2,60);
  assert.equal(ring.state,'done','KO finishes match');
  assert.equal(ring.wins,1);
  assert.equal(ring.koCount,1);
  assert.equal(ring.tier,1,'Advances to next boxer tier');
  assert.equal(w.world.cash,startCash+boxers[0].reward,'KO reward paid');
  assert.equal(w.events.filter(e=>e.type==='crime').length,0,'Ring match causes no crimes');
  w.run(2.5,30);
  assert.equal(ring.state,'idle','Ring resets cleanly after celebration');

  // Ring-out rule
  assert.equal(ring.start(1),true);
  w.run(1.6,60);
  w.journey.x=ringSpot.x+ringHalf+.3;w.journey.z=ringSpot.z;
  w.run(3.0,30);
  assert.equal(ring.state,'lost','Leaving the ropes forfeits by ring-out');
  w.run(2.5,30);
  assert.equal(ring.state,'idle');

  // Player KO recovery in the ring (no hospital bill)
  const cashBeforeKo=w.world.cash;
  assert.equal(ring.start(0),true);
  w.run(1.6,60);
  b.hurt(999,{x:ringSpot.x,z:ringSpot.z-.1,force:.4});
  w.run(2.5,30);
  assert.equal(w.world.player.down,0,'Recovered after ring KO');
  assert.equal(w.world.cash,cashBeforeKo,'No first aid bill for sparring');

  // Persistence round-trip
  const saved=w.store.get('sandbox');
  const w2=createWorld({only:[brawl],saved});
  assert.equal(w2.world.byId.brawl.ring.wins,1);
  assert.equal(w2.world.byId.brawl.ring.tier,1);

  // Leave cleans up meshes, puppets, and world.ramps
  w.world.leave();
  assert.equal(w.world.puppets.list.size,0);
}

// 10. Clean enter/leave cycle with games system.
{
  const w=createWorld({only:[games]});
  assert.ok(w.world.byId.games.blips().length>20,'Games provide radar blips');
  w.world.byId.games.start('ducks');
  w.world.leave();
  assert.equal(w.world.ramps.length,0,'Ramps cleared on leave');
  assert.equal(w.world.byId.games.current,null,'Active game cleared on leave');
  assert.equal(w.world.puppets.list.size,0,'No leaked decoy puppets');
}

// Use every system here. A stall used to lose the action button to punches,
// and selecting a race from the phone could carry a land vehicle out to sea.
{
  const {world,journey,events,run}=createWorld();
  const {games:g,vehicles:v,soakers,brawl}=world.byId;
  for(const course of [...courses,courses[0],courses[0]]){
    const [a,b]=course.gates;
    assert(g.start(course.id),course.id);
    const ride=v.current;
    assert.equal(ride.kind,course.vehicle);
    assert(Math.hypot(ride.x-a.x,ride.z-a.z)<=a.radius,'Inside the starting gate');
    const yaw=Math.atan2(a.x-b.x,a.z-b.z);
    assert(Math.cos(yaw-ride.heading)>.99&&Math.cos(yaw-journey.yaw)>.99,'Facing the next gate');
    run(.1);
    assert.equal(g.current.progress,1);
    g.stop();
  }
  assert(!events.some(e=>e.type==='crime'),'Race entries are authorized');
  for(const id of ['hands','pistol']){
    assert(g.start('hoops'));
    assert.equal(journey.mode,'walk');
    soakers.equip(id);
    g.stalls.active.meter=1;
    assert.equal(g.current.meter,1);
    world.command('attack',true);
    world.command('attack',false);
    assert.equal(g.current.score,3,'Action button shoots a basket with '+id);
    assert(!brawl.ring.start(0),'No simultaneous matches');
    g.stop();
  }
  assert(brawl.ring.start(0));
  assert(!g.start('race-grand'));
  run(.6);
  assert.equal(soakers.current.id,'hands');
}

// A fresh wallet, every shelf, and a receipt that matches the phone.
// The upgrade comes from the crew room in production.
{
  const {world:w,run,events,store}=createWorld();
  const {games:g,vehicles:v,soakers:s,heat:h,brawl:b}=w.byId;
  const base=[...g.shop(),...s.shop()];
  w.byId.crew.perk=id=>({discount:.2,repair:.5,cover:.3,firstaid:.5}[id]??0);
  for(const item of [...g.shop(),...s.shop()]){
    assert.equal(item.price,Math.round(.8*base.find(o=>o.id===item.id).price));
  }
  for(const [shelf,id] of [[g,'merch-tee'],[g,'prop-noodles'],[s,'pump'],[s,'glow'],[s,'upgrade:tank'],[g,'paint-gold']]){
    const {price}=shelf.shop().find(o=>o.id===id);
    w.cash=price-1;
    assert(!shelf.shop().find(o=>o.id===id).affordable);
    assert(!shelf.buy(id));
    w.cash++;
    assert(shelf.shop().find(o=>o.id===id).affordable);
    assert(shelf.buy(id));
    assert.equal(w.cash,0);
    assert.equal(events.findLast(e=>e.type==='buy').price,price);
  }
  assert.equal(s.tools.find(o=>o.id==='pump').price,96);
  assert(v.paintWaiting);
  const copy=createWorld({only:[vehicles],saved:store.get('sandbox')}).world.byId.vehicles;
  const ride=copy.list()[0];
  assert(copy.mount(ride));
  assert.equal(ride.colors[0],0xffb52e);
  assert(!copy.paintWaiting);
  assert(!g.collect('mural','mural-500'));
  assert(!g.collect('constructor','xxx'));
  assert(h.conceal(20,'coat'));assert.equal(h.awareness.disguised,26);
  assert(h.conceal(60,'coat'));assert.equal(h.awareness.disguised,39);
  const parked=v.list()[0];parked.damage=1;
  run(6.25,20);assert(Math.abs(parked.damage-.5)<1e-6);
  run(6.3,20);assert.equal(parked.damage,0);
  w.cash=100;b.hurt(999,{x:0,z:10});run(8,20);
  assert.equal(events.findLast(e=>e.type==='recovered').bill,13);
  assert.equal(w.cash,87);
  w.leave();
}

// A perfect player uses the phone to repeat games as soon as they finish.
// Exclude auto-collected items from their winnings. The last two minutes
// must be sustainable without an entry fee, even starting from zero.
for(const id of ['bell','cans','hoops','ducks','danceoff']){
  const {world:w,journey:j,events,run,store}=createWorld({only:[games]});
  const g=w.byId.games,hit=()=>{w.command('attack',true);w.command('attack',false)};
  w.cash=0;
  if(id==='bell'){
    assert(g.start(id));hit();hit();hit();
    assert.equal(w.cash,0,'No prize for three misses');
  }
  let won=0,played=0,start=0,last=0;
  for(let i=0;i<180*20;i++){
    if(!g.current)assert(g.start(id));
    const a=g.stalls.active,d=a.dance;
    if(d){
      const next=d.steps[d.next];
      j.move(...(next&&Math.abs(next.at-d.clock)<.11?[[-1,0],[0,1],[0,-1],[1,0]][next.side]:[0,0]));
    }else if(a.meter>=.95||id==='ducks'&&i%10===0)hit();
    run(.05,20);
    if(!g.current){
      const e=events.findLast(e=>e.type==='game');
      assert.equal(e.state,'finished');assert.equal(e.medal,'gold',id);
      if(!start)start=w.time;
      else {won+=e.reward;played++;last=w.time}
    }
  }
  const wins=events.filter(e=>e.type==='game'&&e.state==='finished'&&e.medal==='gold').length;
  assert(played>3&&wins===played+1);
  assert(won>0&&won<=(w.time-start)*1.15,id+' earned '+won);
  if(id==='bell'){
    const copy=createWorld({only:[games],saved:store.get('sandbox')});
    const s=copy.world.byId.games;
    assert(s.start('bell'));copy.run(.55,20);
    copy.world.command('attack');
    assert.equal(copy.events.findLast(e=>e.type==='game').reward,0,'No reload bonus');
  }
  console.log(id,played,won,'coins in',(last-start).toFixed(2),'s after first win');
}

{
  const {world,run,store}=createWorld({only:[games]});
  const g=world.byId.games;
  world.cash=2000;
  for(const p of properties)assert(g.buy(p.id));
  const before=world.cash;
  run(61,5);assert.equal(world.cash-before,195);
  const copy=createWorld({only:[games],saved:store.get('sandbox')});
  copy.run(479,5);assert.equal(copy.world.cash-before,195);
  copy.run(2,5);assert.equal(copy.world.cash-before,390);
}
console.log('Games, stunts, collectibles, shops, tents, and boxing ring work.');
