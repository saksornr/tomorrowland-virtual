// Water guns, shops (Soaker Shack, Fizz Bar), Splash Zone, refills,
// confiscation on arrest, 7-tool slots, and save/load on the real walk mesh.
import {assert,createWorld,field,T} from './harness.mjs';
import {soakers} from '../../dist/soakers.js';
import {random} from '../../dist/model.js';
import {heat} from '../../dist/heat.js';
import {arsenal,order,upgrades,waters} from '../../dist/arsenal.js';
import {build} from '../../dist/soak-props.js';
import {shackSpot,barSpot} from '../../dist/soak-shop.js';
import {arena,tubs} from '../../dist/soak-zone.js';
import {spots} from '../../dist/refill.js';

Math.random=random(8118);
function start({only=[soakers],cash=2000,saved=null}={}){
  const g=createWorld({only,saved});
  g.world.cash=cash;
  const sys=g.world.byId.soakers;
  const move=(x,z,yaw=0)=>{
    const p=field.nearest(x,z,1)??{x,z};
    g.journey.reset({x:p.x,z:p.z,yaw},0);
  };
  const tap=(name,seconds=.05)=>{g.world.command(name,true);g.run(seconds);g.world.command(name,false)};
  const of=type=>g.events.filter(e=>e.type===type);
  g.run(.1);
  return {...g,sys,move,tap,of};
}
const near=(a,b,eps,msg)=>assert.ok(Math.abs(a-b)<=eps,`${msg}: ${a} vs ${b}`);
const cam=(x=0,y=1.5,z=10)=>({position:new T.Vector3(x,y,z),aspect:1.6});

const suites={
  // Every refill spot, stall, and Splash Zone tub sits on valid walkable ground
  // and builds clean Batch geometry illuminated with lightField.
  placementsAndModels(){
    // Verify sites sit on valid ground before enter() stamps solid stall footprints.
    for(const p of [shackSpot,barSpot,...tubs]){
      assert.ok(field.valid(p.x,p.z),`${p.id} must be on valid ground`);
      assert.ok(field.floor(p.x,p.z)>0,`${p.id} must be above sea level`);
    }
    assert.ok(field.valid(arena.x,arena.z),'Splash Zone center must be valid');
    const g=start();
    const blips=g.sys.blips();
    assert.ok(blips.some(b=>b.id==='shack'&&b.label==='Soaker Shack'));
    assert.ok(blips.some(b=>b.id==='bar'&&b.label==='Fizz Bar'));
    assert.ok(blips.some(b=>b.label==='Splash Zone'));
    assert.ok(blips.some(b=>b.id==='tubBlue'));
    assert.ok(blips.some(b=>b.id==='tubCoral'));
    // After enter(), the player docks in front of each stall remain walkable.
    for(const p of [g.sys.kit.stalls.shack,g.sys.kit.stalls.bar,g.sys.kit.zone.blueTub,g.sys.kit.zone.coralTub]){
      assert.ok(field.valid(p.dx,p.dz),`${p.id} dock must remain walkable after stamping`);
    }
    // Build every prop kind headlessly to confirm valid non-empty Batch geometry.
    for(const [kind,x,z,yaw,opt] of [
      ['shack',shackSpot.x,shackSpot.z,shackSpot.yaw],
      ['bar',barSpot.x,barSpot.z,barSpot.yaw],
      ['tub',tubs[0].x,tubs[0].z,tubs[0].yaw,{side:0}],
      ['tub',tubs[1].x,tubs[1].z,tubs[1].yaw,{side:1}],
      ['station',spots[0].x,spots[0].z,spots[0].yaw],
      ['pump',spots[10].x,spots[10].z,spots[10].yaw],
      ['shower',spots[14].x,spots[14].z,spots[14].yaw],
      ['tower',spots[16].x,spots[16].z,spots[16].yaw],
    ]){
      const placed=build(g.world,kind,x,field.floor(x,z),z,yaw,opt);
      assert.ok(placed.group.children.length>=1,`${kind} should have meshes`);
      const mesh=placed.group.children[0];
      const pos=mesh.geometry.attributes.position.array;
      const spill=mesh.geometry.attributes.spill.array;
      assert.ok(pos.length>30,`${kind} geometry should be non-empty`);
      assert.ok(spill.length===pos.length,`${kind} should have spill attribute`);
      for(let i=0;i<pos.length;i+=97)assert.ok(Number.isFinite(pos[i]),`${kind} position finite`);
    }
    // Pump shop frames cleanly (display toys attach to shack counter).
    for(let i=0;i<24;i++)g.sys.frame(cam(shackSpot.x,1.5,shackSpot.z-1),2);
    assert.ok(g.sys.kit.stalls.shack.built,'Soaker Shack built on frame');
    assert.ok(g.sys.kit.stalls.display,'Soaker Shack counter display toys built');
    g.sys.leave();
    assert.equal(g.sys.kit.stalls.display.visible,false,'Display hidden on leave');
    assert.equal(g.world.puppets.list.size,0,'Shopkeepers removed on leave');
  },

  // Buying every water toy and upgrade at the Soaker Shack, plus cash refusals.
  soakerShack(){
    const g=start({cash:250});
    const list=g.sys.shop();
    const toys=list.filter(o=>o.kind==='toy');
    const ups=list.filter(o=>o.kind==='upgrade');
    const drinks=list.filter(o=>o.kind==='water');
    assert.equal(toys.length,5,'5 paid water toys for sale');
    assert.equal(ups.length,3,'3 upgrades for sale');
    assert.equal(drinks.length,3,'3 Fizz Bar waters for sale');
    assert.ok(toys.every(o=>!o.owned),'Only starter pistol is owned initially');

    // Walk right up to the Soaker Shack counter.
    const {dx,dz}=g.sys.kit.stalls.shack;
    g.move(dx,dz-.12,Math.PI);
    g.run(.1);
    const offer=g.sys.offer(g.journey);
    assert.ok(offer&&offer.label.includes('Pump Blaster'),'E prompt offers Pump Blaster');
    offer.use();
    assert.equal(g.world.cash,250-arsenal.pump.price,'Cash deducted');
    assert.equal(g.sys.current.id,'pump','Newly bought toy is equipped');
    assert.equal(g.sys.buy('pump'),false,'Cannot buy already-owned toy');
    assert.equal(g.of('buy').length,1);

    // Not enough coins for Cannon (480).
    const before=g.world.cash;
    assert.equal(g.sys.buy('cannon'),false,'Refuses when broke');
    assert.equal(g.world.cash,before,'Cash untouched on refusal');
    assert.equal(g.of('buy').length,1);

    // Fund and buy the rest of the arsenal + upgrades.
    g.world.cash=5000;
    for(const id of ['triple','cannon','balloon','bubbles']){
      const c=g.world.cash;
      assert.equal(g.sys.buy(id),true,`Should buy ${id}`);
      assert.equal(g.world.cash,c-arsenal[id].price,`Cash deducted for ${id}`);
      assert.equal(g.sys.current.id,id,`Equipped ${id}`);
    }
    assert.equal(g.sys.tools.filter(t=>t.owned).length,7,'All 7 tools now owned');

    // Upgrades cap cleanly at max level.
    for(const k of Object.keys(upgrades)){
      for(let lv=0;lv<upgrades[k].levels;lv++){
        const c=g.world.cash;
        assert.equal(g.sys.buy('upgrade:'+k),true,`Should buy upgrade ${k} lv${lv+1}`);
        assert.equal(g.world.cash,c-upgrades[k].price[lv]);
        assert.equal(g.sys.upgrades[k],lv+1);
      }
      assert.equal(g.sys.buy('upgrade:'+k),false,`Upgrade ${k} maxed`);
    }
    assert.ok(g.sys.gun.capacity>1.89,'Bigger tank increases capacity');
    // Offer now shows all owned.
    const doneOffer=g.sys.offer(g.journey);
    assert.ok(doneOffer&&doneOffer.label.includes('all owned'));
  },

  // Buying special waters at the Fizz Bar (in-person pour) and via the phone.
  fizzBar(){
    const g=start({cash:300});
    g.sys.equip('pistol');
    g.run(.6);
    g.sys.gun.tank('pistol').level=.2;

    const {dx,dz}=g.sys.kit.stalls.bar;
    g.move(dx,dz-.12,Math.PI);
    g.run(.1);
    const offer=g.sys.offer(g.journey);
    assert.ok(offer&&offer.label.includes('Glow Water'),'E prompt offers Glow Water');
    const c=g.world.cash;
    offer.use();
    assert.equal(g.world.cash,c-waters.glow.price,'Glow Water price deducted');
    g.run(2.2);
    assert.equal(g.sys.gun.tank('pistol').water,'glow','Tank now holds Glow Water');
    assert.ok(g.sys.gun.tank('pistol').level>.99,'Bar pour filled the tank');
    assert.equal(g.sys.current.water,'Glow Water');

    // Buy Foam Party and Super Fizz away from the bar (phone flow).
    g.move(0,6,0);
    g.run(.1);
    assert.equal(g.sys.buy('foam'),true,'Buy foam remotely');
    assert.equal(g.sys.gun.tank('pistol').water,'foam');
    assert.equal(g.sys.gun.tank('pistol').level,1);
    assert.equal(g.sys.buy('fizz'),true,'Buy fizz remotely');
    assert.equal(g.sys.gun.tank('pistol').water,'fizz');
    assert.equal(g.sys.gun.tank('pistol').level,1);
    assert.equal(g.world.cash,300-waters.glow.price-waters.foam.price-waters.fizz.price);
    // Invalid / free water refused.
    assert.equal(g.sys.buy('plain'),false);
    assert.equal(g.sys.buy('nonexistent'),false);

    // Regression: switching from a non-pistol spare tool to hands and buying at the Fizz Bar
    // must pour into and report only that spare tool (never granting water on two guns).
    g.world.cash=500;
    assert.equal(g.sys.buy('pump'),true);
    g.run(.6);
    g.sys.gun.tank('pistol').water='plain';
    g.sys.gun.tank('pump').water='plain';
    g.sys.gun.tank('pump').level=.3;
    g.sys.equip('hands');
    g.run(.5);
    g.move(dx,dz-.12,Math.PI);
    g.run(.1);
    const barOffer=g.sys.offer(g.journey);
    assert.ok(barOffer&&barOffer.label.includes('Fill with'),'Offers special water while hands equipped');
    barOffer.use();
    g.run(2.5);
    const lastBuy=g.of('buy').at(-1);
    assert.equal(lastBuy.weapon,'pump','buy event reports the spare gun');
    assert.equal(g.sys.current.id,'pump','spare gun equipped for the pour');
    assert.equal(g.sys.gun.tank('pump').water,lastBuy.id,'spare gun received special water');
    assert.equal(g.sys.gun.tank('pistol').water,'plain','pistol did not receive free special water');
  },

  // Direct 1-to-1 slots 1–7 and wrap-around cycling via next/prev.
  slotsAndCycling(){
    const g=start({cash:5000});
    // Locked slot refuses cleanly with a helpful toast.
    g.tap('slot5');
    assert.equal(g.sys.current.id,'hands','Locked cannon not equipped');
    assert.ok(g.notes.some(n=>n.includes('Soaker Shack')),'Toast points to Soaker Shack');

    // Buy everything.
    for(const id of ['pump','triple','cannon','balloon','bubbles'])assert.equal(g.sys.buy(id),true);
    for(let i=0;i<order.length;i++){
      g.tap('slot'+(i+1));
      assert.equal(g.sys.current.id,order[i],`slot${i+1} maps to ${order[i]}`);
    }
    // Cycle forward through all 7 and wrap back to hands.
    g.tap('slot1');
    const seenNext=[];
    for(let i=0;i<order.length;i++){g.tap('next');seenNext.push(g.sys.current.id)}
    assert.deepEqual(seenNext,[...order.slice(1),'hands'],'next cycles cleanly through all 7 tools');
    // Cycle backward and wrap back to bubbles.
    g.tap('prev');
    assert.equal(g.sys.current.id,'bubbles','prev wraps from hands to bubbles');
    g.tap('prev');
    assert.equal(g.sys.current.id,'balloon','prev moves from bubbles to balloon');
  },

  // Firing streams, wetting targets, pumping, balloons, bubbles, and towels.
  firingAndWetting(){
    const g=start({cash:2000});
    g.move(-4.0,3.0,0);
    g.journey.first=true;
    g.journey.pitch=.05;
    // Spawn a target straight ahead (-z) on the open plaza.
    const target=g.world.puppets.spawn({seed:5});
    target.place(g.journey.x,g.journey.z-.55,Math.PI);
    target.y=field.floor(target.x,target.z);

    g.sys.equip('pistol');
    g.run(.6);
    const before=g.sys.gun.level;
    g.world.command('attack',true);
    g.run(1.2);
    g.world.command('attack',false);
    g.run(.5);
    assert.ok(g.sys.gun.level<before,'Pistol tank drained while spraying');
    assert.ok(g.of('spray').length>0,'Spray event emitted');
    assert.ok(g.sys.wetness(target)>0,'Target got wet from pistol stream');
    assert.ok(g.of('soak').length>0,'Soak event emitted');

    // Towel dry works cleanly.
    g.sys.dry(target,1);
    assert.equal(g.sys.wetness(target),0,'Target dried completely');

    // Pump Blaster pressure mechanic.
    assert.equal(g.sys.buy('pump'),true);
    g.run(.6);
    g.sys.gun.tank('pump').pressure=.4;
    g.tap('reload');
    assert.ok(g.sys.gun.pressure>.4,'Pumping raises pressure');
    assert.ok(g.of('pump').length>0,'Pump event emitted');

    // Balloon launcher lobs and bursts, wetting targets.
    assert.equal(g.sys.buy('balloon'),true);
    g.run(.6);
    g.world.command('attack',true);
    g.run(.4);
    g.world.command('attack',false);
    g.run(3.2);
    assert.ok(g.of('burst').length>0,'Water balloon burst');

    // Bubble blaster fires harmless bubbles.
    assert.equal(g.sys.buy('bubbles'),true);
    g.run(.6);
    const bubblesBefore=g.sys.gun.level;
    g.world.command('attack',true);
    g.run(.5);
    g.world.command('attack',false);
    g.run(.6);
    assert.ok(g.sys.gun.level<bubblesBefore,'Bubble blaster uses soap solution');

    // Puppet arm/disarm API.
    const buddy=g.world.puppets.spawn({seed:9});
    buddy.place(g.journey.x+.4,g.journey.z-.3,0);
    const bg=g.sys.arm(buddy,'pistol');
    assert.ok(bg&&bg.wanted==='pistol');
    g.sys.disarm(buddy);
    g.world.puppets.remove(buddy);
    g.world.puppets.remove(target);
  },

  // Free refill station: prompt offer fills an empty tank back to 100%,
  // and nearestWater() skips shops.
  refilling(){
    const g=start();
    const nearShop=g.sys.nearestWater(shackSpot.x,shackSpot.z);
    assert.ok(nearShop&&nearShop.place.kind!=='shack'&&nearShop.place.kind!=='bar','nearestWater skips shops');
    const gate=g.sys.refills.places.find(p=>p.id==='gate');
    assert.ok(gate,'Gate taps exist');
    g.move(gate.dx,gate.dz,gate.yaw+Math.PI);
    g.sys.equip('pistol');
    g.run(.6);
    g.sys.gun.tank('pistol').level=0;
    const offer=g.sys.offer(g.journey);
    assert.ok(offer&&offer.label.includes('Fill'),'Offers to fill at gate taps');
    offer.use();
    g.run(3);
    assert.ok(g.sys.gun.level>=.99,'Tank refilled to full');
    assert.ok(g.of('refill').some(e=>e.done),'Refill done event emitted');
  },

  // Let the guest actually pick a target and sidestep before winning.
  // Finishing the arena immediately skips this branch of the water AI.
  duels(){
    const g=start({cash:0}),{journey:j,sys:s,world:w}=g,loans=new Set();
    const guest={id:1,x:j.x,y:j.y,z:j.z-.18,seed:0,heading:0};
    w.guests={
      around(){return []},
      borrow(id){assert(!loans.has(id));loans.add(id);return {...guest,face:1}},
      giveBack(id){assert(loans.delete(id))}
    };
    for(let i=0;i<18;i++){
      const p=s.soak({...guest},.4,{by:j,weapon:'pistol'});
      g.run(.7,20);
      const a=s.kit.people.actors[0];
      assert.equal(a.state,'fight');
      assert(Number.isFinite(a.brain.goal.x+a.brain.goal.z));
      s.soak(p,1,{by:j,weapon:'pistol'});g.run(.3,20);
      assert.equal(g.of('fight').filter(e=>e.won).length,i+1);
      g.run(9,20);
      assert.equal(loans.size,0);
      assert(!w.puppets.list.has(p));
    }
    assert.equal(w.cash,108);
    w.leave();
  },

  // Splash Zone arena match: start, score without crime, win/reward, cleanup.
  splashZone(){
    const g=start({cash:100});
    const puppetsBefore=g.world.puppets.list.size;
    g.move(arena.x,arena.z,0);
    g.run(.1);
    const offer=g.sys.offer(g.journey);
    assert.ok(offer&&offer.label==='Start Splash Zone','Offers Splash Zone match');
    offer.use();
    assert.ok(g.sys.match&&g.sys.match.running,'Match is running');
    assert.ok(g.of('game').some(e=>e.id==='splashZone'&&e.state==='started'));
    assert.ok(g.sys.kit.zone.team.length===1&&g.sys.kit.zone.rivals.length===2,'Blue ally and 2 Coral rivals spawned');
    // Soaking a rival inside the Splash Zone scores and emits NO crime.
    const rival=g.sys.kit.zone.rivals[0].puppet;
    g.sys.soak(rival,1.0,{by:g.journey,weapon:'pistol',x:rival.x,y:rival.y,z:rival.z});
    assert.ok(g.sys.match.score>0,'Score increased on soaking rival');
    assert.equal(g.of('crime').length,0,'No crime emitted during Splash Zone');

    // Run until time or targetScore finishes the match.
    g.sys.soak(rival,1.0,{by:g.journey,weapon:'pistol',x:rival.x,y:rival.y,z:rival.z});
    g.sys.soak(rival,1.0,{by:g.journey,weapon:'pistol',x:rival.x,y:rival.y,z:rival.z});
    g.run(46,20);
    assert.equal(g.sys.match,null,'Match finished cleanly');
    assert.equal(g.world.puppets.list.size,puppetsBefore,'All match puppets cleaned up');
    assert.ok(g.sys.kit.zone.best>0,'Personal best recorded');
    assert.ok(g.world.cash>100,'Match paid reward');
    assert.ok(g.of('game').some(e=>e.id==='splashZone'&&e.state==='done'));

    // Starting and leaving mid-match cancels cleanly with no leftover puppets.
    assert.equal(g.sys.startZone(),true);
    g.sys.leave();
    assert.equal(g.sys.match,null);
    assert.equal(g.world.puppets.list.size,0);
  },

  // confiscate() contract standalone and integrated with real heat arrest.
  confiscate(){
    // Standalone contract check.
    const g=start({cash:2000});
    assert.equal(g.sys.buy('pump'),true);
    assert.equal(g.sys.buy('glow'),true);
    g.run(.6);
    g.world.command('attack',true);
    g.run(.2);
    const res=g.sys.confiscate();
    assert.equal(res.weapon,'pump');
    assert.ok(res.emptied.includes('pump'));
    assert.equal(g.sys.current.id,'hands','Switched to hands immediately');
    assert.equal(g.sys.gun.tank('pump').level,0,'Pump tank emptied');
    assert.equal(g.sys.gun.tank('pump').water,'plain','Special water drained');
    assert.equal(g.sys.gun.tank('pump').pressure,0,'Pressure released');
    assert.equal(g.sys.gun.tank('pistol').level,0,'All tanks emptied');
    assert.equal(g.sys.gun.trigger,false,'Stopped firing');
    assert.ok(g.of('confiscate').length===1,'confiscate event emitted');

    // Real heat-custody integration check.
    const h=createWorld({only:[heat,soakers]});
    h.world.cash=1000;
    const p=field.nearest(0,8.6,1);
    h.journey.reset({x:p.x,z:p.z,yaw:0},0);
    h.run(.2);
    assert.equal(h.world.byId.soakers.buy('cannon'),true);
    assert.equal(h.world.byId.soakers.buy('fizz'),true);
    h.run(.6);
    assert.equal(h.world.byId.soakers.current.id,'cannon');
    h.world.byId.heat.add(2.2,'test');
    h.run(75,60);
    assert.equal(h.events.filter(e=>e.type==='busted').length,1,'Player was busted');
    assert.equal(h.events.filter(e=>e.type==='confiscate').length,1,'heat-custody called confiscate()');
    assert.equal(h.world.byId.soakers.current.id,'hands','Weapon stowed on arrest');
    assert.equal(h.world.byId.soakers.gun.tank('cannon').level,0,'Cannon drained on arrest');
    assert.equal(h.world.byId.soakers.gun.tank('cannon').water,'plain','Fizz water emptied on arrest');
  },

  // Save/load round-trip and resilience against corrupt saved data.
  saveAndLoad(){
    const g=start({cash:2000});
    assert.equal(g.sys.buy('triple'),true);
    assert.equal(g.sys.buy('upgrade:tank'),true);
    assert.equal(g.sys.buy('upgrade:nozzle'),true);
    assert.equal(g.sys.buy('foam'),true);
    g.sys.gun.tank('triple').level=.625;
    g.sys.kit.zone.best=77;
    g.world.save();
    const saved=g.store.get('sandbox');
    assert.ok(saved?.soakers,'soakers section saved');

    // Reload into a brand-new world.
    const r=start({saved});
    assert.ok(r.sys.tools.find(t=>t.id==='triple').owned,'triple still owned');
    assert.equal(r.sys.upgrades.tank,1,'tank upgrade restored');
    assert.equal(r.sys.upgrades.nozzle,1,'nozzle upgrade restored');
    assert.equal(r.sys.current.id,'triple','equipped tool restored');
    near(r.sys.gun.tank('triple').level,.625,.002,'tank level restored');
    assert.equal(r.sys.gun.tank('triple').water,'foam','special water restored');
    assert.equal(r.sys.kit.zone.best,77,'Splash Zone best restored');

    // Corrupt save payloads never crash or strip free starters.
    for(const bad of [
      {soakers:'garbage'},
      {soakers:null},
      {soakers:{owned:['bogus'],upgrades:{tank:99,tap:-3,nozzle:'hi'},tanks:{pistol:[NaN,'lava']},tool:'laser',best:-42}},
    ]){
      const c=start({saved:bad});
      assert.ok(c.sys.tools.find(t=>t.id==='hands').owned);
      assert.ok(c.sys.tools.find(t=>t.id==='pistol').owned);
      assert.ok(c.sys.upgrades.tank<=upgrades.tank.levels&&c.sys.upgrades.tank>=0);
      assert.ok(c.sys.upgrades.tap>=0);
      assert.ok(c.sys.kit.zone.best>=0);
      assert.equal(c.sys.current.id,'hands');
    }
  }
};

const only=process.argv.slice(2);
for(const [name,fn] of Object.entries(suites))if(!only.length||only.includes(name)){
  const t=performance.now();
  fn();
  if(only.length)console.log(name,Math.round(performance.now()-t)+' ms');
}
console.log('Soakers passed.');
