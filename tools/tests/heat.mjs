// Heat and security on the real walk mesh: how trouble starts, grows and ends.
import {assert,createWorld,field} from './harness.mjs';
import {heat} from '../../dist/heat.js';

// A small audience. Rows of {x,z}; everybody faces the centre.
function audience(places){
  const people=places.map(([x,z],i)=>({id:i,x,z,y:field.floor(x,z),height:.222,heading:0,staff:false}));
  const away=new Set(),log=[];
  return {people,away,log,social:{current:null},
    around(x,z,r,y=null,out=[]){
      out.length=0;
      for(const p of people){
        const distance=Math.hypot(p.x-x,p.z-z);
        if(distance<r&&!away.has(p.id)&&(y==null||Math.abs(p.y-y)<.09))out.push({...p,distance});
      }
      return out;
    },
    borrow(id){if(away.has(id))return null;away.add(id);log.push(id);return {...people[id],face:1,hair:3,seed:id}},
    giveBack(id){away.delete(id)}};
}
function start({at=[0,8.6],people=[],...options}={}){
  const g=createWorld({only:[],...options});
  g.world.guests=people.length?audience(people):null;
  const system=g.world.add(heat);
  system.enter();
  const move=(x,z)=>{const p=field.nearest(x,z,1);g.journey.x=p.x;g.journey.z=p.z;g.journey.y=field.floor(p.x,p.z)};
  move(...at);
  g.run(.2);
  const count=t=>g.events.filter(e=>e.type===t).length;
  // Nobody may ever stand in a wall, in the sea or on the spot for long.
  const check=()=>{
    for(const q of system.guards)if(q.mode!=='ride'){
      assert(field.valid(q.x,q.z),'A '+q.mode+' guard left the ground at '+q.x.toFixed(2)+', '+q.z.toFixed(2));
      assert(Number.isFinite(q.y)&&Number.isFinite(q.puppet.heading));
    }
    assert(system.guards.length<=11,'Too many guards');
  };
  return {...g,system,move,count,check};
}
const suites={
  calm(){
    const g=start();
    assert.equal(g.system.stars,0);assert.equal(g.system.state,'calm');
    assert(g.system.guards.length>=6&&g.system.guards.length<=8);
    const before=g.system.guards.map(q=>[q.x,q.z]);
    g.run(40,30,g.check);
    assert(g.system.guards.some((q,i)=>Math.hypot(q.x-before[i][0],q.z-before[i][1])>.5),'Somebody walks a beat');
    assert.equal(g.count('heat'),0);
    g.system.leave();
    assert.equal(g.world.puppets.list.size,0,'Nobody is left behind');
  },
  // One star: a guard walks up. Standing still and saying sorry ends it.
  apology(){
    const g=start();
    g.system.add(1,'test');
    assert.equal(g.system.stars,1);
    let offer;
    g.run(40,60,()=>{g.check();offer=g.system.offer(g.journey);if(offer?.label==='Apologise')offer.use()});
    assert.equal(g.system.stars,0,'The guard accepts an apology');
    assert.equal(g.count('busted'),0);
    g.run(30,30);
    assert(g.system.guards.every(q=>q.mode==='post'||q.mode==='return'));
  },
  // Doing nothing at one star ends with a warning.
  warning(){
    const g=start();
    g.system.add(1,'test');
    g.run(45,30,g.check);
    assert.equal(g.system.stars,0);
    assert.equal(g.count('busted'),0);
  },
  // Two stars and no reaction: caught, walked to the tent, fined, released.
  caught(){
    const g=start();
    g.system.add(2.2,'test');
    const cash=g.world.cash;
    let when=null,longest=0;
    g.run(75,60,i=>{
      g.check();
      if(when==null&&g.count('busted'))when=i/60;
      longest=Math.max(longest,Math.hypot(g.journey.x+2.72,g.journey.z-12.06));
    });
    assert(when&&when<32,'Caught after '+when);
    assert.equal(g.system.stars,0);
    const e=g.events.find(e=>e.type==='busted');
    assert(e.fine===40&&g.world.cash===cash-40);
    assert(!g.system.custody.active,'Let go again');
    assert(g.count('released')===1);
    assert(field.valid(g.journey.x,g.journey.z));
    const x=g.journey.x,z=g.journey.z;
    g.journey.move(0,1);g.run(1.5);
    assert(Math.hypot(g.journey.x-x,g.journey.z-z)>.1,'Free to walk');
  },
  // Wriggling works a few times, then it does not.
  struggle(){
    const g=start();
    g.system.add(2.2,'test');
    let taps=0;
    g.run(120,60,i=>{
      if(g.system.custody.phase==='held'&&i%7===0){g.world.command('attack',true);g.world.command('attack',false);taps++}
    });
    assert.equal(g.count('slipped'),3);
    assert.equal(g.count('busted'),1);
    assert(taps>10);
  },
  // Out of sight for long enough, the stars go out and it pays.
  evade(){
    const g=start({at:[0,8.6]});
    g.system.add(3.2,'test');
    g.run(.5);
    assert.equal(g.system.stars,3);
    // Far away on the other shore.
    g.move(-16.6,7.2);
    const cash=g.world.cash;
    let areas=[],searching=false;
    g.run(80,30,()=>{
      g.check();
      if(g.system.state==='searching'){searching=true;areas.push(g.system.searchArea.r)}
    });
    assert(searching);
    assert.equal(g.count('evaded'),1,'Lost them');
    assert.equal(g.count('busted'),0);
    assert(areas.at(-1)<areas[0]*.6,'The search area shrinks');
    assert(g.world.cash>cash,'A bonus for three stars');
    assert.equal(g.store.get('sandbox').heat.stars,3,'The record is kept');
    g.run(40,30);
    assert(g.system.guards.length<=8,'Reinforcements go home');
  },
  // Dancing in a group hides better than standing alone.
  blending(){
    const time=people=>{
      const g=start({at:[4,12.2],people});
      g.system.add(2.1,'test');g.run(.3);
      g.move(-10.5,8.9);
      if(people.length)g.journey.dancing=true;
      let t=null;
      g.run(60,20,i=>{if(t==null&&!g.system.stars)t=i/20});
      return [t,g];
    };
    const ring=Array.from({length:12},(_,i)=>[-10.5+Math.sin(i*2.4)*.12*(1+i%3),8.9+Math.cos(i*2.4)*.12*(1+i%3)]);
    const [alone]=time([]),[together,g]=time(ring);
    assert(together<alone*.62,'Dancing '+together+' s against '+alone+' s');
    assert.equal(g.count('evaded'),1);
  },
  // No witness, no crime. A witness needs a few seconds and can be stopped.
  witnesses(){
    const place=[-16.2,6.9];
    const lonely=start({at:place});
    lonely.world.emit('crime',{kind:'prank',severity:2,x:lonely.journey.x,z:lonely.journey.z});
    lonely.run(6,30);
    assert.equal(lonely.system.stars,0,'Nobody saw it');
    const seen=start({at:place,people:[[-15.9,6.6]]});
    seen.world.emit('crime',{kind:'prank',severity:2,x:seen.journey.x,z:seen.journey.z});
    seen.run(1,30);
    assert.equal(seen.system.state,'reported');
    seen.run(5,30);
    assert.equal(seen.system.stars,1);
    for(const how of ['soak','distract']){
      const g=start({at:place,people:[[-15.9,6.6]]});
      g.world.emit('crime',{kind:'prank',severity:2,x:g.journey.x,z:g.journey.z});
      g.run(1,30);
      if(how==='soak')g.world.emit('soak',{x:-15.9,y:1,z:6.6,amount:.4});
      else{g.move(-15.95,6.75);const offer=g.system.offer(g.journey);assert.equal(offer.label,'Distract the witness');offer.use()}
      g.run(30,30);
      assert.equal(g.system.stars,0,'The call was cut off by '+how);
      assert.equal(g.world.guests.away.size,0,'The guest is back');
    }
  },
  // The same offence again and again, in front of a guard: climbs fairly
  // instead of spiking to 4-5 stars in ~15 seconds.
  escalation(){
    const g=start({at:[.2,11.3]});
    const stars=[];
    for(let i=0;i<22;i++){
      g.world.emit('crime',{kind:'splash',severity:2,x:g.journey.x,z:g.journey.z});
      g.run(1.2,60,()=>{if(g.system.custody.active)g.system.custody.reset()});
      stars.push(g.system.stars);
    }
    assert(stars[0]>=1&&stars.at(-1)>=4,'Stars '+stars);
    assert(stars[11]<=3,'Should not hit 4-5 stars within ~14s: '+stars);
    assert(stars.every((s,i)=>!i||s>=stars[i-1]));
    assert(g.system.guards.length>7);
    assert(g.system.guards.filter(q=>q.responding).length>=5);
    g.system.leave();
    assert.equal(g.world.puppets.list.size,0);
    assert.equal(g.system.guards.length,0);
    assert.equal(g.world.pace,undefined);
  },
  // Nonstop fist fighting against guests builds stars steadily rather than
  // hitting 4-5 stars in ~15 seconds.
  fightingPace(){
    const g=start({at:[.2,11.3]});
    let at15=0,peak=0;
    for(let i=0;i<40;i++){
      const sev=i%5===4?2:1;
      g.world.emit('crime',{kind:'assault',severity:sev,x:g.journey.x,z:g.journey.z});
      g.run(1,60,()=>{if(g.system.custody.active)g.system.custody.reset()});
      if(i===14)at15=g.system.stars;
      peak=Math.max(peak,g.system.stars);
    }
    assert(at15>=1&&at15<=3,'At 15s of guest fighting stars='+at15+' (want 1-3)');
    assert(peak>=3,'Sustained 40s fighting reaches at least 3 stars, got '+peak);
    g.system.leave();
  },
  // A runner on the plaza keeps ahead for a while and is never lost to a
  // guard who stands still or walks through a wall.
  chase(){
    const g=start({at:[0,9]});
    g.system.add(3.1,'test');
    const loop=[[0,9],[3.2,7.2],[5,3.6],[9,2.4],[4.6,2.7],[0,1],[-4.8,2.7],[-8.6,2],[-6.6,4.4],[-3.2,6.4]];
    let leg=0,still=new Map(),worst=0,contacts=0,spent=0,frames=0;
    g.run(60,60,()=>{
      const b=g.journey;
      if(g.system.custody.active){g.system.custody.reset();contacts++}
      const [x,z]=loop[leg];
      if(Math.hypot(x-b.x,z-b.z)<.5)leg=(leg+1)%loop.length;
      b.yaw=Math.atan2(b.x-x,b.z-z);b.move(0,1,true);
      const t=performance.now();
      g.system.pursuit.update(0);
      spent+=performance.now()-t;frames++;
      for(const q of g.system.guards)if(q.mode==='chase'){
        const last=still.get(q);
        if(!last||Math.hypot(last.x-q.x,last.z-q.z)>.06)still.set(q,{x:q.x,z:q.z,t:g.world.time});
        else if(Math.hypot(q.x-b.x,q.z-b.z)>.5)worst=Math.max(worst,g.world.time-last.t);
      }
      g.check();
    });
    assert(worst<4.5,'A guard was stuck for '+worst);
    assert(g.system.stars>=3);
    assert(g.system.guards.filter(q=>Math.hypot(q.x-g.journey.x,q.z-g.journey.z)<3).length>=3,'The pack keeps up');
  },
  // Ten agents on one field, on the real island.
  budget(){
    const g=start();
    const nav=g.system.pursuit,agents=[];
    for(let i=0;i<10;i++){const p=nav.somewhere(0,8,1,9);agents.push(g.world.puppets.spawn({seed:i}).place(p.x,p.z))}
    const goal={x:0,z:9,y:field.floor(0,9)};
    let total=0,n=0,near=0;
    for(let f=0;f<1500;f++){
      const a=f/60*.21;
      field.advance(goal,Math.sin(a)*.4/60,Math.cos(a)*.4/60);
      const t=performance.now();
      nav.chase(goal.x,goal.z,null,20);nav.update(1/60);
      for(const p of agents)nav.steer(p,1/60,{pace:.58,arrive:.2});
      if(f>200){total+=performance.now()-t;n++}
      if(f>=1000)for(const p of agents)near+=Math.hypot(p.x-goal.x,p.z-goal.z)<1.2;
    }
    assert(total/n<1.6,'Path finding takes '+(total/n).toFixed(2)+' ms per frame');
    assert(near/500>8.5,'Followed by '+near/500);
    assert.equal(nav.route({x:0,z:9},{x:19.57,z:-5.6}),null,'Nobody walks to the lighthouse');
    const stairs=nav.route({x:0,z:9},{x:0,z:-3}),pier=nav.route({x:0,z:9},{x:0,z:16});
    assert(stairs.length>11&&stairs.length<16&&pier.length<9);
  },
  // Every way out of an arrest, and every place it can happen.
  exits(){
    // Leaving Free Roam in the middle of it.
    for(const phase of ['held','walk','final','desk']){
      const g=start();
      g.system.add(2.3,'test');
      let reached=false;
      g.run(60,30,()=>{if(!reached&&g.system.custody.phase===phase){reached=true;g.system.leave()}});
      assert(reached,'Reached '+phase);
      assert.equal(g.world.pace,undefined);
      assert.equal(g.world.puppets.list.size,0);
      assert.equal(g.system.stars,0);
    }
    // Fast travel while held.
    const g=start();
    g.system.add(2.3,'test');
    let gone=false;
    g.run(40,30,()=>{if(!gone&&g.system.custody.phase==='held'){gone=true;g.journey.travel({type:'stage',x:-12,z:-1,yaw:0,id:'x'})}});
    assert(gone&&!g.system.custody.active);
    // A race, the hammock and the wheel with stars.
    for(const mode of ['wheel','beach','boat']){
      const g=start();
      g.system.add(2.3,'test');g.run(1);
      if(mode==='boat')g.journey.board(0,19,0);
      else{g.journey.returnTo={x:0,z:8,yaw:0};g.journey.beforeRide=false;g.journey.mode=mode}
      g.run(90,20,g.check);
      assert.equal(g.system.stars,0,mode+' ends');
      assert(!g.system.custody.active);
    }
  },
  // Four and five stars bring a drone, roadblocks and the chief.
  units(){
    const g=start({at:[-6.4,3.9]});
    g.system.add(6,'test');
    assert.equal(g.system.stars,5);
    const loop=[[-8.6,2],[-4.8,2.7],[0,1],[4.6,2.7],[9,2.4],[5,3.6],[3.2,7.2],[0,9],[-3.2,6.4],[-6.6,4.4]];
    let leg=0,lit=0,blocks=0;
    g.run(70,60,()=>{
      const b=g.journey,[x,z]=loop[leg];
      if(g.system.custody.active)g.system.custody.reset();
      if(Math.hypot(x-b.x,z-b.z)<.5)leg=(leg+1)%loop.length;
      b.yaw=Math.atan2(b.x-x,b.z-z);b.move(0,1,true);
      lit+=g.system.drone.sees;blocks=Math.max(blocks,g.system.blocks.length);
      for(const d of g.system.blocks)assert(field.valid(d.x,d.z));
      g.check();
    });
    assert(g.system.guards.some(q=>q.chief),'The chief turns up');
    assert(lit>240,'The searchlight finds a runner');
    assert(blocks>0,'A path is blocked');
    // A good splash grounds the drone.
    g.world.emit('soak',{target:'drone',amount:.7,x:0,y:0,z:0});
    g.run(3,30);
    assert(!g.system.drone.sees);
    g.system.leave();
    assert.equal(g.world.puppets.list.size,0);
  },
  // Jet skis hold a stopped boat, and the tent is the way home.
  sea(){
    const g=start();
    g.journey.board(4,20.5,0);
    g.system.add(2.2,'test');
    g.run(40,30,g.check);
    assert.equal(g.count('busted'),1);
    assert.equal(g.journey.mode,'walk');
    assert(Math.hypot(g.journey.x+2.6,g.journey.z-12)<1);
    g.run(30,30);
    assert.equal(g.system.seaCrews.length,0,'The patrol goes home');
  },
  // On the lighthouse island, guards arrive over the pier.
  island(){
    const g=start();
    const p=field.nearest(19.5,-5.6,1);
    g.journey.reset({x:p.x,z:p.z,yaw:0},3);
    g.system.add(2.2,'test');
    let landed=0;
    g.run(80,30,()=>{g.check();landed=Math.max(landed,g.system.guards.filter(q=>q.landed).length)});
    assert(landed>0,'A landing party');
    assert.equal(g.count('busted'),1);
    g.run(40,30);
    assert.equal(g.system.guards.filter(q=>q.landed).length,0);
  },
  memory(){
    const g=start({at:[-16.2,6.9],people:[[-15.9,6.6]]});
    const h=g.system,incident=()=>g.world.emit('crime',{kind:'prank',severity:2});
    assert.equal(h.awareness.state,'clear');
    assert(!h.conceal(NaN,'bad'));
    assert(h.conceal(100,'coat'));
    assert.equal(h.awareness.disguised,30);
    incident();
    assert.equal(h.awareness.disguised,0);
    assert.equal(h.awareness.state,'noticed');
    const first=h.witnesses.calls[0],amount=first.amount;
    // Even if the witness already has a phone out, a wall blocks the next offence.
    const top=field.top;
    try{
      field.top=()=>99;
      incident();
      assert.equal(first.amount,amount);
    }finally{field.top=top}
    incident();
    assert(first.amount>amount&&first.left<first.total);
    g.journey.outfit++;
    g.run(4,10);
    assert(h.level>0&&h.level<1,'The old description was less useful');
    g.run(10,10);h.clear();
    g.journey.outfit--;
    incident();
    const again=h.witnesses.calls[0];
    assert(again.total<first.total&&again.amount>amount);
    g.move(-13.5,7.1);g.run(4,10);
    assert(h.level<1,'Hiding weakens identification');
    g.run(56,5);h.clear();
    g.move(-16.2,6.9);incident();
    assert.equal(h.witnesses.calls[0].total,first.total);
    assert.equal(h.witnesses.calls[0].amount,amount);
    g.world.leave();
    assert.equal(g.world.guests.away.size,0);
  },
  awareness(){
    const g=start({at:[.35,11.52]}),h=g.system;
    assert(h.conceal(15,'coat'));g.run(3);
    assert.equal(h.awareness.disguised,0,'A guard nearby recognises the coat');
    h.add(2);g.run(.2);
    const a=h.awareness;
    assert.equal(a.state,'chase');
    assert(a.area.r>0&&a.suspicion<=1&&a.suspicion>0);
    assert(a.exits.length&&a.exits.length<=3);
    for(const e of a.exits){
      assert(e.label&&field.valid(e.x,e.z)&&h.route(g.journey,e));
      assert(h.pursuit.straightWalk(g.journey.x,g.journey.z,e.x,e.z));
    }
    g.move(-16.2,6.9);g.run(2);
    assert.equal(h.awareness.state,'searching');
    h.clear();assert.equal(h.awareness.area,null);
  },
  damage(){
    for(const saved of [{heat:'x'},{heat:{stars:99,time:-3,escapes:'a'}},{heat:null}]){
      const g=start({saved});
      assert(g.system.records.stars<=5&&g.system.records.time>=0&&g.system.records.escapes===0);
    }
  }
};
const only=process.argv.slice(2);
for(const [name,run] of Object.entries(suites))if(!only.length||only.includes(name)){
  const t=performance.now();
  run();
  if(only.length)console.log(name,Math.round(performance.now()-t)+' ms');
}
console.log('Heat and security passed.');
