import {assert,createWorld,field} from './harness.mjs';
import {incidents} from '../../dist/incidents.js';
import {sites} from '../../dist/incident-scenes.js';
import {random} from '../../dist/model.js';
import {heat} from '../../dist/heat.js';
import {jobs} from '../../dist/jobs.js';
import {soakers} from '../../dist/soakers.js';

Math.random=random(8118);
const counts=w=>[w.puppets.list.size,w.parent.children.length,
  [...w.listeners.values()].reduce((n,set)=>n+set.size,0)];
const at=(g,p,dx=0,dz=.09)=>{
  assert(g.journey.reset({x:p.x+dx,z:p.z+dz,yaw:0}));
  assert(field.valid(g.journey.x,g.journey.z));
};
const signals=g=>g.events.filter(e=>e.type==='incident');
function press(g,re){
  g.journey.refresh();
  assert.match(g.journey.prompt,re);
  assert(g.journey.use());
}
function walk(g,target){
  const {journey:j,world:w}=g;
  for(let i=0;w.distance(target)>.03&&i<450;i++){
    const d=w.distance(target);
    j.move((target.x-j.x)/d,(j.z-target.z)/d);
    g.run(.05,20);
  }
  j.stop();
  assert(w.distance(target)<.04,'Walk to '+JSON.stringify(target));
}
function audience(w){
  const loans=new Set();
  const people=[1.8,2.87].map((z,id)=>({x:-10.46,z,id,y:field.floor(-10.46,z),heading:0}));
  w.guests={
    around(x,z,r){return people.filter(p=>Math.hypot(p.x-x,p.z-z)<r&&!loans.has(p.id))},
    borrow(id){assert(!loans.has(id));loans.add(id);return {...people[id],face:5}},
    giveBack(id){assert(loans.delete(id))}
  };
  return loans;
}
function solve(g,id){
  const {world:w,journey:j}=g,s=w.byId.incidents;
  switch(id){
    case 'cart':
      press(g,/Release brake/);
      g.run(1,20);assert(s.active);
      walk(g,s.active);
      break;
    case 'soundcheck':
      for(let k=0;k<2;k++){
        for(let i=0;i<65&&!j.prompt.includes('Quiet');i++)g.run(.05,20);
        press(g,/Quiet/);
      }
      break;
    case 'dancer':
      press(g,/dance card/);
      walk(g,s.active);g.run(2,20);assert(s.active);
      j.groove();g.run(1.8,20);j.groove();
      break;
    case 'mural':
      for(let i=0;i<3;i++){
        walk(g,{x:s.active.x,z:s.active.z+.09});
        press(g,/Wipe/);
      }
      break;
    case 'generator':{
      const need=Number(s.active.objective.match(/\d+/)[0]);
      for(const n of [4,2,1])if(need&n){
        walk(g,{x:s.active.x+Math.log2(n)*.26-.26,z:s.active.z+.08});
        press(g,new RegExp('Add '+n));
      }
      break;
    }
    case 'ferry':
      press(g,/passengers/);
      walk(g,s.active);g.run(.8,20);
      break;
    default:assert.fail(id);
  }
  assert.equal(s.active,null);
}

assert.equal(new Set(sites.map(s=>s.id)).size,6);
for(const site of sites)for(const outcome of ['done','failed','gone','arrest','job','leave','reload']){
  const {id}=site;
  const only=outcome==='arrest'?[heat,incidents]:outcome==='job'?[jobs,incidents]:[incidents];
  const g=createWorld({only}),{world:w,journey:j}=g,s=w.byId.incidents;
  w.reduced=true;w.cash=0;
  const loans=audience(w),before=counts(w),act=j.act,initial=new Set(w.puppets.list),meshes=new Set(w.parent.children);
  const audio=[];w.sounds={contact:(...a)=>audio.push(a)};
  at(g,site);
  g.run(12.5,10);
  assert.equal(s.active?.id,id);
  assert.equal(signals(g)[0].state,'started');
  assert(s.active.objective&&audio.length);
  assert.equal(s.blips().length,1);
  assert.equal(loans.size,Number(id==='dancer'));
  const actors=[...w.puppets.list].filter(p=>!initial.has(p));
  const props=w.parent.children.filter(p=>!meshes.has(p));
  assert(actors.length&&props.length>=2);
  const old=w.offers(j);
  if(outcome==='done')solve(g,id);
  if(outcome==='failed')g.run(site.seconds+.5,10);
  if(outcome==='gone'){at(g,{x:5,z:8});g.run(.1,10)}
  if(outcome==='arrest')assert(w.byId.heat.custody.start(w.byId.heat.guards[0]));
  if(outcome==='job'){
    assert(w.byId.jobs.start('sound1'));
    assert(!s.active);
    w.byId.jobs.abandon();
  }
  if(outcome==='leave')w.leave();
  if(outcome==='reload'){
    const saved=g.store.get('sandbox');
    s.load(saved.incidents);
    const copy=createWorld({only:[incidents],saved});
    at(copy,sites[(sites.indexOf(site)+1)%sites.length]);copy.run(59,10);
    assert.equal(copy.world.byId.incidents.active,null);
  }
  old?.use();
  assert.equal(s.active,null);
  assert.equal(s.blips().length,0);
  assert.equal(loans.size,0);
  for(const p of actors)assert(!w.puppets.list.has(p)&&!p.slot&&!p.fighter);
  for(const m of props)assert(!m.parent);
  assert.deepEqual(counts(w),before,id+' '+outcome);
  assert.equal(j.act,act);
  const last=signals(g).at(-1),won=outcome==='done';
  assert.equal(last.state,won?'done':['failed','arrest'].includes(outcome)?'failed':'gone');
  assert.equal(w.cash,won?site.reward:0);
  assert.equal(s.ledger().total,+won);
  if(won){
    assert.equal(last.reward,w.cash);
    assert.equal(g.store.get('sandbox').incidents.finished[id],1);
  }
  w.leave();
}

// Wrong timing, wrong circuit and leaving the passengers all end early.
for(const id of ['soundcheck','generator','ferry']){
  const g=createWorld({only:[incidents]}),site=sites.find(s=>s.id===id);
  at(g,site);g.run(12.5,10);
  if(id==='soundcheck'){
    while(!g.journey.prompt.includes('Loud'))g.run(.1,10);
    press(g,/Loud/);
  }else if(id==='generator'){
    const n=+g.world.byId.incidents.active.objective.match(/\d+/)[0];
    at(g,site,n===3?.26:0);press(g,/Add/);
  }else{
    press(g,/passengers/);at(g,{x:0,z:16.6});g.run(2.3,10);
  }
  assert.equal(signals(g).at(-1).state,'failed');
  assert.equal(g.world.cash,250);
}

// Clean the mural by soaking the actual targets. A bystander cannot win it.
{
  const g=createWorld({only:[soakers,incidents]}),{world:w}=g;
  at(g,sites.find(s=>s.id==='mural'));g.run(12.5,10);
  const targets=[...w.puppets.list].filter(p=>p.decoy);
  assert.equal(targets.length,3);
  for(const p of targets)w.byId.soakers.soak(p,.3,{by:targets[1]});
  assert.equal(signals(g).length,1);
  g.run(.6,10);
  for(const p of targets)w.byId.soakers.soak(p,.6,{by:g.journey});
  assert.equal(signals(g).at(-1).state,'done');
  w.leave();
}

// No offers while occupied, including a job that has just been accepted.
{
  const g=createWorld({only:[incidents]}),{world:w,journey:j}=g,s=w.byId.incidents;
  s.load({finished:{cart:2,mural:-2,bogus:100},seed:NaN,cool:-1,last:'bad'});
  assert.deepEqual(s.ledger(),{finished:{cart:2},total:2});
  at(g,sites[0]);w.byId.jobs={running:true};g.run(15,10);
  w.byId.heat={stars:3};w.byId.jobs.running=false;g.run(2,10);
  w.byId.heat={stars:0,custody:{active:true}};g.run(2,10);
  j.mode='boat';w.byId.heat.custody.active=false;
  for(let i=0;i<20;i++)w.update(.1);
  assert.equal(signals(g).length,0);
  at(g,sites[0]);g.run(1,10);
  assert.equal(s.active.id,'cart');
  w.byId.jobs.running=true;g.run(.2,10);
  assert.equal(signals(g).at(-1).state,'gone');
  w.byId.jobs.running=false;at(g,sites[1]);g.run(59,10);
  assert(!s.active);g.run(1.5,10);
  assert.equal(s.active.id,'soundcheck');
}

// Rotate the six locations for over two hours. Every end must return to
// the same population, scene graph and event registry before the next call.
function soak(){
  const g=createWorld({only:[incidents]}),{world:w}=g,s=w.byId.incidents;
  const before=counts(w),loans=audience(w),roll=random(8118),history=[];
  for(let i=0;i<120;i++){
    const site=sites[i%sites.length];
    w.U.nightfall.value=Number(roll()>.5);w.reduced=roll()<.5;
    w.byId.island={control:()=>['nimbus','contested','free'][i%3]};
    at(g,site);g.run(i?61:13,5);
    assert.equal(s.active?.id,site.id);
    assert(w.parent.children.some(m=>m.isGroup&&m.children.some(c=>c.isGroup&&c.visible)),'Visible beacon on repeat '+i);
    history.push(s.active.objective);
    if(roll()<.75)solve(g,site.id);
    else {at(g,{x:5,z:8});g.run(.2,5)}
    assert.deepEqual(counts(w),before);
    assert.equal(loans.size,0);
  }
  assert(w.time>7200);
  const starts=signals(g).filter(e=>e.state==='started');
  assert.equal(starts.length,120);
  assert(s.ledger().total>75);
  for(const site of sites)assert(s.ledger().finished[site.id]>5);
  return {history,ledger:s.ledger(),seconds:w.time};
}
const first=soak();assert.deepEqual(soak(),first);
console.log('Six incidents, seven exits each. Seeded soak',Math.round(first.seconds),'seconds',first.ledger);
