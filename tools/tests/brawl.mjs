// Fist fights as the visitor experiences them.
import {assert,createWorld,field,T} from './harness.mjs';
import {brawl} from '../../dist/brawl.js';
import {Ragdoll} from '../../dist/ragdoll.js';
import {Pose} from '../../dist/brawl-rig.js';
import {library,combo} from '../../dist/stances.js';
import {tents} from '../../dist/brawl-tents.js';
import {audience} from '../../dist/crowd.js';
import {lightField,worldUniforms} from '../../dist/lighting.js';

const lawn={x:-8.9,z:11.1,yaw:0};
const near=(a,b,by,text)=>assert.ok(Math.abs(a-b)<=by,`${text}: ${a} is not within ${by} of ${b}`);
function arena({distance=.2,health=60,skill=.3,...options}={}){
  const w=createWorld({only:[brawl]}),{world,journey}=w,system=world.byId.brawl;
  journey.reset(lawn);
  const puppet=world.puppets.spawn({});
  puppet.place(journey.x,journey.z-distance,Math.PI);
  const fighter=system.fighter(puppet,{health,skill,...options});
  const tap=(name,seconds=.05)=>{world.command(name,true);w.run(seconds);world.command(name,false)};
  const of=type=>w.events.filter(e=>e.type===type);
  return {...w,system,puppet,fighter,tap,of,you:system.you};
}
function hitBy(a,name='cross',options){
  a.puppet.place(a.journey.x,a.journey.z-.15,Math.PI);
  a.fighter.target=a.you;a.fighter.strike(name,options);
}

// A press throws a jab at once. Pressing in rhythm gives the whole series.
{
  const a=arena({health:500});
  a.tap('attack');
  a.run(.12);
  assert.equal(a.of('punch')[0].name,'jab');
  assert.equal(a.of('hit').length,1,'The jab lands within two tenths of a second');
  assert.equal(a.of('hit')[0].by,a.journey);assert.equal(a.of('hit')[0].target,a.puppet);
  for(let i=0;i<3;i++){a.tap('attack');a.run(.2)}
  a.run(.4);
  assert.deepEqual(a.of('punch').map(e=>e.name),combo,'Four presses make one combination');
  assert.equal(a.of('hit').length,4,'Every blow of the combination lands');
  assert.ok(a.of('hit').every((e,i,all)=>!i||e.damage>all[i-1].damage),'Later blows hit harder');
  assert.equal(a.system.combo,4);
  assert.ok(a.fighter.health<500-50);
  assert.ok(a.world.lens.shake>0,'The camera feels it');
}
// Presses that come too early are kept, and thrown in order.
{
  const a=arena({health:500});
  a.tap('attack',.02);a.run(.05);a.tap('attack',.02);
  assert.equal(a.of('punch').length,1);
  a.run(.35);
  assert.deepEqual(a.of('punch').map(e=>e.name),['jab','cross']);
}
// The visitor steps in when the opponent is just out of reach, turns to
// them, and hits nothing when nobody is there.
{
  const a=arena({distance:.25,health:500});
  a.journey.heading=.7;
  a.tap('attack');a.run(.3);
  assert.equal(a.of('hit').length,1,'The lunge closes the gap');
  const far=arena({distance:.8});
  far.tap('attack');far.run(.4);
  assert.equal(far.of('hit').length,0);
  const behind=arena({distance:-.2});
  behind.tap('attack');behind.run(.4);
  assert.equal(behind.of('hit').length,0,'Nobody is hit behind the back');
}
// Holding the button charges a haymaker. A longer charge does more.
{
  const blow=seconds=>{
    const a=arena({distance:.22,health:900});
    a.world.command('attack',true);a.run(.42);
    a.puppet.place(a.journey.x,a.journey.z-.2,Math.PI);
    a.run(seconds);
    a.world.command('attack',false);a.run(.35);
    const hit=a.of('hit').at(-1);
    assert.equal(a.of('punch').at(-1).name,'haymaker');
    return {...a,damage:hit.damage};
  };
  const quick=blow(.05),full=blow(1);
  assert.ok(full.damage>quick.damage*1.5);
  assert.ok(full.fighter.down,'A full haymaker knocks people over');
}
// Running into somebody is a shoulder charge.
{
  const a=arena({distance:.75,health:300});
  a.journey.move(0,1,true);
  let struck=false;
  a.run(1.6,60,()=>{
    if(!struck&&a.fighter.distance(a.you)<.34){struck=true;a.world.command('attack',true);a.world.command('attack',false)}
  });
  assert.equal(a.of('punch')[0].name,'ram');
  assert.equal(a.of('hit').length,1);
  assert.ok(a.of('thud').length,'They end up on the ground');
}
// A block takes the force out, but only from the front. One raised at the
// last moment turns the attack around.
{
  const open=arena();
  hitBy(open);open.run(.4);
  const lost=100-open.world.player.health;
  assert.ok(lost>5);
  const safe=arena();
  safe.world.command('block',true);safe.run(.5);
  hitBy(safe);safe.run(.4);
  assert.ok(100-safe.world.player.health<lost*.3,'A block stops most of it');
  assert.equal(safe.of('block').length,1);assert.equal(safe.of('hit').length,0);
  assert.ok(safe.system.stamina<100,'Blocking takes breath');
  const turned=arena();
  turned.world.command('block',true);turned.run(.5);
  turned.journey.heading=Math.PI;
  turned.you.receive({def:{damage:11,push:.3,stun:.3,stop:.05,spot:'head',hand:1},by:turned.fighter,x:0,z:1});
  assert.equal(turned.of('block').length,0,'A block does nothing against a blow from behind');
  const perfect=arena({health:300});
  hitBy(perfect,'cross',{slow:2});
  perfect.run(.15);perfect.world.command('block',true);perfect.run(.2);
  assert.ok(perfect.of('block')[0].perfect);
  assert.equal(perfect.world.player.health,100);
  assert.ok(perfect.fighter.stun>0,'The attacker is thrown off balance');
}
// Block and a direction is a dodge: the blow misses and the visitor moves.
{
  const a=arena();
  hitBy(a,'cross',{slow:2.4});
  a.run(.18);
  a.journey.move(1,0);
  a.world.command('block',true);
  const {x}=a.journey;
  a.run(.35);
  assert.equal(a.of('hit').length,0);assert.equal(a.of('block').length,0);
  assert.ok(a.journey.x-x>.06,'The step goes to the right');
}
// A tool in the hand comes first, as systems.js puts soakers ahead.
{
  const w=createWorld({only:[()=>({id:'soakers',armed:true,command:name=>name==='attack'}),brawl]});
  w.journey.reset(lawn);w.world.command('attack',true);w.run(.3);
  assert.ok(!w.events.some(e=>e.type==='punch'));
}
// Nobody boxes from a boat, while talking or while being down.
{
  const w=createWorld({only:[brawl]});
  w.journey.board(16,0,0);
  assert.equal(w.world.command('attack',true),false);
}

// Ragdolls come to rest on the ground, whatever hits them wherever.
{
  let seed=77;
  const random=(a,b)=>{seed=(seed*48271)%2147483647;return a+(b-a)*seed/2147483647};
  const names=['guard','stand','block','uppercut2','jab1','cross1'].filter(n=>library[n]);
  const matrices=Array.from({length:16},()=>new T.Matrix4()),pose=new Pose(),doll=new Ragdoll(field),hips=new T.Vector3();
  let tested=0,settled=0;
  while(tested<140){
    const x=random(-17,17),z=random(-15,15);
    if(!field.valid(x,z))continue;
    const y=field.floor(x,z);
    pose.solve(library[names[tested%names.length]]);pose.write(matrices);
    const a=random(-3.2,3.2),force=random(.05,1.5);
    doll.start(matrices,{x,y,z,yaw:random(-3,3),scale:random(.2,.235)},{x:random(-.5,.5),y:0,z:random(-.5,.5)},
      {x:force*Math.sin(a),z:force*Math.cos(a),up:random(0,.7),spin:random(-3,3)},random(0,9));
    let time=0;
    const hz=[60,30,10][tested%3];
    while(!doll.asleep&&time<6){doll.step(1/hz);time+=1/hz}
    if(time<4.2)settled++;
    doll.hips(hips);
    for(const v of [...doll.x])assert.ok(Number.isFinite(v),'A ragdoll never explodes');
    const ground=field.floor(doll.homeX,doll.homeZ);
    assert.ok(hips.y>ground-.02,'Nobody falls through the ground');
    assert.ok(hips.y<ground+.24,'Nobody stays in the air');
    assert.ok(Math.hypot(hips.x-x,hips.z-z)<3,'Nobody flies across the island');
    assert.ok(doll.slack()<.2,'Arms and legs stay attached');
    tested++;
  }
  assert.equal(settled,tested,'Everybody lies still after a few seconds');
}
// Any number of people can be knocked over. Only six fall at a time, and
// all of them get up.
{
  const w=createWorld({only:[brawl]}),b=w.world.byId.brawl,people=[];
  w.journey.reset({x:0,z:6.209});
  for(let i=0;i<11;i++){
    const p=w.world.puppets.spawn({seed:i});
    p.place(-9.2+.14*(i%4),11+.15*Math.floor(i/4),i);people.push(p);
    b.tumble(p,{x:-9,z:11.8,force:.7,up:.4});
    assert.ok(p.down>0||i>=6);
  }
  w.run(.2);
  assert.ok(b.scene.pool.filter(s=>s.owner).length<=6);
  w.run(9,60,()=>{for(const p of people)assert.ok(Number.isFinite(p.x+p.y+p.z))});
  assert.ok(people.every(p=>!p.down),'Everybody is standing again');
  assert.ok(b.scene.pool.every(s=>!s.owner));
  w.run(5);
  assert.ok(people.every(p=>!p.fighter),'Bystanders are left alone afterwards');
}
// The visitor can be bowled over too and is helpless until they are up.
{
  const w=createWorld({only:[brawl]});
  w.journey.reset(lawn);w.journey.first=true;
  w.world.byId.brawl.tumble(w.journey,{x:-8.5,z:11.1,force:.8,up:.5});
  w.run(.1);
  assert.ok(w.world.player.down>0);assert.equal(w.journey.first,false,'Falls are shown from outside');
  w.journey.move(0,1,true);
  w.run(4.5);
  assert.equal(w.world.player.down,0);assert.equal(w.journey.first,true);
  assert.ok(w.journey.speed>.3,'And off they go again');
}

// Losing a fight: down, a dark screen, then first aid and a small bill.
{
  const a=arena({skill:1,health:500});
  a.world.player.health=6;
  const cash=a.world.cash;
  hitBy(a);
  a.run(.5);
  const [down]=a.of('down');
  assert.ok(down&&down.cause==='fight');
  assert.equal(a.of('recovered').length,0);
  a.run(6);
  assert.equal(a.of('down').length,1);assert.equal(a.of('recovered').length,1);
  assert.equal(a.world.player.down,0);
  assert.ok(a.world.player.health>50);
  assert.ok(a.world.cash<cash&&a.world.cash>=cash-40);
  assert.ok(tents.some(t=>Math.hypot(t.x-a.journey.x,t.z-a.journey.z)<.6),'They wake up at a tent');
  assert.ok(field.valid(a.journey.x,a.journey.z));
  a.journey.move(0,1);a.run(.5);
  assert.ok(a.journey.speed>.1);
  // A broke visitor is still looked after.
  const broke=arena();
  broke.world.cash=0;broke.system.hurt(500,{x:-8.5,z:11});broke.run(8);
  assert.equal(broke.world.player.down,0);assert.equal(broke.world.cash,0);
}
// Losing a mission fight clears its whole cast during the hit event.
// The attacker and an earlier fighter can both disappear mid-step.
{
  const a=arena({distance:1});
  const p=a.world.puppets.spawn({});
  p.place(a.journey.x,a.journey.z-.15,Math.PI);
  const striker=a.system.fighter(p,{skill:1});
  a.world.on('down',()=>{
    a.system.dismiss(a.puppet);
    a.system.dismiss(p);
  });
  a.world.player.health=1;
  striker.strike('cross',{target:a.you});
  a.run(7);
  assert.equal(a.of('down').length,1);
  assert.equal(a.of('recovered').length,1);
  assert.equal(a.world.player.down,0);
  assert.deepEqual(a.you.scene.fighters,[a.you]);
}
// Health comes back after some quiet.
{
  const a=arena();
  a.system.hurt(50);
  assert.equal(a.world.player.health,50);
  a.run(3);
  assert.equal(a.world.player.health,50);
  a.run(12);
  assert.equal(a.world.player.health,100);
}
// A short flinch keeps the next opponent from immediately piling on.
// Move the fighter away so they cannot claim a fresh turn on recovery.
{
  const a=arena();
  a.system.engage(a.puppet);
  const f=a.fighter;
  f.mind.cool=-1;
  a.run(1/60);
  const turns=f.scene.attackers.get(a.you);
  assert(turns.has(f));
  f.stagger(.4,'headBack');
  a.puppet.place(a.journey.x,a.journey.z-1.5,Math.PI);
  a.run(.2);
  assert(turns.has(f)&&f.mind.plan==='recover');
  a.run(.9);
  assert(!turns.has(f)&&!f.move);
}
// These fights include a wild swing knocking down another attacker.
// Rejoining the fight must wait for a turn even after getting back up.
const fightSeeds=process.argv.includes('--study')?Array.from({length:850},(_,i)=>i+1):[278,504,774,1];
for(const seed of fightSeeds){
  const w=createWorld({only:[brawl]}),b=w.world.byId.brawl,gang=[];
  const scene=b.you.scene;
  let state=seed;
  const roll=()=>(state=state*48271%2147483647)/2147483647;
  scene.random=(a=1,b=null)=>b===null?a*roll():a+(b-a)*roll();
  scene.chance=p=>roll()<p;
  w.journey.reset(lawn);
  for(let i=0;i<5;i++){
    const p=w.world.puppets.spawn({seed:i+2});
    p.place(-8.9+.5*Math.cos(i*1.26),11.1+.5*Math.sin(i*1.26));
    b.fighter(p,{skill:.4,health:80});b.engage(p);gang.push(p.fighter);
  }
  let most=0,close=9;
  w.run(24,60,()=>{
    w.world.player.health=100;
    most=Math.max(most,gang.filter(f=>f.move&&!f.move.done).length);
    for(const f of gang){
      const turn=scene.attackers.get(b.you)?.has(f)??false;
      assert.equal(turn,f.mind.plan==='attack'||f.mind.plan==='recover','The plan must match the turn');
      if(f.move&&!f.move.done)assert.ok(turn,'Hold the turn through the wind-up');
      if(f.down)assert.ok(!turn,'A fallen opponent returns the turn');
      if(f.stun>0&&turn)assert.equal(f.mind.plan,'recover','A stagger interrupts the combination');
    }
    for(const f of gang)for(const o of gang)if(f!==o&&!f.down&&!o.down)close=Math.min(close,f.distance(o));
  });
  // Wild swings can knock out a teammate. Everyone else must still be
  // facing the visitor, even after a fall or a change in turn order.
  const out=new Set(w.events.filter(e=>e.type==='knockout').map(e=>e.target));
  const active=gang.filter(f=>!out.has(f.body));
  assert.deepEqual(b.opponents,active,'Remaining opponents after seed '+seed);
  assert.ok(most<=2,`Two at most attack together (seed ${seed}, got ${most})`);
  assert.ok(new Set(w.events.filter(e=>e.type==='punch').map(e=>e.by)).size>=4,'Nearly everyone has a go');
  assert.ok(close>.045,'They do not stand inside each other');
  const warned=w.events.filter(e=>e.type==='punch').length,hits=w.events.filter(e=>e.type==='hit'&&e.target===w.journey).length;
  assert.ok(warned>6&&hits>2);
  b.disengage(active[0].body);
  assert.deepEqual(b.opponents,active.slice(1),'Only the selected fighter should disengage');
}
console.log('Opponent turns checked across',fightSeeds.length,'seeded fights');

// Guests. A stranger who is hit reacts, and every guest who left the
// audience returns to their place.
{
  const scene=new T.Scene();
  let crimes=0,moods=new Set(),knocked=0,most=0;
  const guests=audience(scene,lightField([]),worldUniforms(),field);
  const crowd=()=>guests.around(0,0,60).length;
  const total=crowd();
  for(const [x,z] of [[-6.4,-1.2],[-4.6,-.6],[.6,8.4],[6.2,8.1],[-7,-2.4],[2.4,3.2],[-3.2,7.4]]){
    const w=createWorld({only:[brawl]}),b=w.world.byId.brawl;
    w.world.guests=guests;
    const victim=guests.around(x,z,2.2).filter(g=>!g.staff).sort((p,q)=>p.distance-q.distance)
      .find(g=>field.nearest(g.x,g.z+.17,.05)&&Math.abs(field.floor(g.x,g.z+.17)-g.y)<.03);
    if(!victim)continue;
    w.journey.reset({x:victim.x,z:victim.z+.17,yaw:0});
    w.world.on('crime',e=>{if(e.kind==='assault')crimes++});
    w.world.on('knockout',e=>{if(e.target!==w.journey)knocked++});
    w.world.on('say',e=>assert.ok(e.text));
    w.run(26,60,i=>{
      if(i%14===0)w.world.command('attack',true);
      if(i%14===4)w.world.command('attack',false);
      w.world.player.health=Math.max(w.world.player.health,40);
      for(const p of b.crowd.list)moods.add(p.mood);
      most=Math.max(most,b.opponents.length);
      assert.ok(b.crowd.list.length<=12);
    });
    w.world.command('attack',false);
    // Walk away and give them time.
    w.journey.reset({x:9.5,z:-9,yaw:0});
    w.run(110,30);
    assert.equal(b.crowd.list.length,0,'Everybody has gone home');
    assert.equal(crowd(),total,'Nobody is missing from the audience');
    // Leaving the island in the middle of a fight also puts all back.
    w.journey.reset({x:victim.x,z:victim.z+.17,yaw:0});
    for(let i=0;i<8;i++){w.world.command('attack',true);w.run(.1);w.world.command('attack',false);w.run(.2)}
    w.world.leave();
    assert.equal(crowd(),total);assert.equal(w.world.player.down,0);
    assert.equal(w.world.puppets.list.size,0);
  }
  assert.ok(crimes>3&&knocked>2);
  for(const mood of ['fight','flee','home','beaten'])assert.ok(moods.has(mood),'Somebody should '+mood);
  assert.ok(most<=5,'Five opponents at most');
}
// Hitting somebody who fights back is not a crime.
{
  const a=arena({health:900,skill:.1});
  a.system.engage(a.puppet);
  // They may dodge or block a few. Keep going until one lands.
  const landed=()=>a.of('hit').some(e=>e.by===a.journey);
  for(let i=0;i<60&&!landed();i++){a.tap('attack');a.run(.25)}
  assert.ok(landed());
  assert.equal(a.of('crime').length,0);
  const b=arena({health:900});
  b.tap('attack');b.run(.3);
  assert.equal(b.of('crime').length,1);assert.equal(b.of('crime')[0].severity,1);
}
console.log('Fist fights work.');
