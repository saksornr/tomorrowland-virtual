import {assert,createWorld} from './harness.mjs';
import {jobs} from '../../dist/jobs.js';
import {ports} from '../../dist/routes.js';
import {story} from '../../dist/missions.js';

const backupKey='sandbox-before-ending';
function open(saved={cash:0},dispatch=false){
  const calls=[];
  const island=world=>{
    world.on('cue',e=>calls.push(e.id));
    return {id:'island',dispatch(kind){calls.push(kind);return dispatch},dismiss(){calls.push('dismiss')}};
  };
  const heat=()=>({id:'heat',conceal(seconds,reason){assert(seconds>0&&reason);calls.push('coat')}});
  const w=createWorld({only:[island,heat,jobs],saved:structuredClone(saved)});
  const j=w.world.byId.jobs;
  w.world.on('ending',e=>{
    const data=w.store.get('sandbox').jobs;
    assert.equal(data.ending,j.ending);
    assert(data.done.includes('finale'));
    assert.equal(data.checkpoint,null);
    assert(!w.events.some(ev=>ev.type==='cue'&&ev.id==='credits'&&ev.ending===e.id));
  });
  return {...w,j,calls};
}
function reopen(w){
  const cp=w.store.get('sandbox').jobs.checkpoint;
  const next=open(w.store.get('sandbox'),true);
  assert.equal(next.j.active?.data.checkpoint,cp.id);
  assert.equal(next.j.current.objective,w.j.current.objective);
  assert.deepEqual([...next.j.active.cast.keys()],[...w.j.active.cast.keys()]);
  assert.equal(next.world.cash,w.world.cash);
  if(w.j.active.power)assert.equal(next.calls[0],w.j.active.power);
  return next;
}

function play(w,choices){
  const {world,j,journey:p,run}=w,a=j.active,d=a.data,step=a.step;
  const tick=()=>run(1/30,30);
  const go=(t=j.current.target)=>{
    const x=t.x,z=t.z;
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.45);
    for(let i=Math.max(1,n);i>0&&a.step===step;i--){
      assert(p.reset({x:p.x+(x-p.x)/i,z:p.z+(z-p.z)/i}),d.checkpoint??d.text);
      run(.25,4);
    }
  };
  const use=()=>{
    const o=j.offer(p);
    assert(o,j.current.objective+' at '+p.x+', '+p.z);
    o.use();tick();
  };
  const lines=()=>{
    for(let i=0;i<24&&a.step===step&&a.talk.active;i++){a.talk.skip();tick()}
  };
  switch(d.do){
    case 'talk':go();use();lines();break;
    case 'say':lines();break;
    case 'choose':{
      lines();
      const i=d.options.findIndex(o=>o.value===choices[d.flag]);
      assert(i>=0,d.flag);
      assert(j.choose(i));tick();lines();break;
    }
    case 'ride':tick();break;
    case 'goto':go();break;
    case 'deliver':
      if(d.prop==='amp')assert.equal(a.time,j.isDone('street1')?65:50);
      for(let i=0;i<6&&a.step===step;i++){
        go();
        if(d.verb&&a.step===step)use();
      }
      break;
    case 'collect':
      if(d.prop==='gem')assert.equal(a.time,null);
      if(d.help)assert.equal(step.total,choices.backup==='guards'?1:4);
      for(let i=0;i<12&&a.step===step;i++){
        go();
        if(d.verb&&a.step===step)use();
      }
      break;
    case 'photo':
      for(const q of d.shots){
        go();
        const look=a.where(q.of);
        p.yaw=Math.atan2(p.x-look.x,p.z-look.z);use();
      }
      break;
    case 'hold':
      go();
      for(let i=0;i<100&&a.step===step;i++){lines();run(.2,30)}
      break;
    case 'chase':
      for(let i=0;i<20&&a.step===step;i++)go();
      break;
    case 'stunt':
      go();
      for(let i=0;i<3;i++){assert(p.jump());run(.75,30)}
      break;
    case 'lose':
      assert(p.reset({x:-7.2,z:1.9}));run(4.2,30);break;
    case 'soak':
      if(d.help)assert.equal(step.total,choices.backup==='crowd'?1:3);
      for(let i=0;i<6&&a.step===step;i++){
        go();use();use();
      }
      break;
    case 'brawl':
      for(let i=0;i<10&&a.step===step;i++){go();use()}
      break;
    case 'protect':
      for(let i=0;i<500&&a.step===step;i++){
        run(.1,30);
        for(const actor of a.crew)world.emit('soak',{target:actor.puppet,amount:1,by:p});
      }
      break;
    case 'dance':
      go();use();
      for(let i=1;i<=400&&a.step===step;i++){
        p.stop();
        if(i>=60&&i%15===0){
          const prompt=j.current.objective;
          p.forward=prompt.includes('up')?1:prompt.includes('down')?-1:0;
          p.right=prompt.includes('right')?1:prompt.includes('left')?-1:0;
        }
        tick();
      }
      break;
    case 'escort':{
      go();
      const dao=[...a.crew].find(actor=>actor.id==='dao');
      dao.puppet.place(p.x,p.z);tick();break;
    }
    default:assert.fail(d.do);
  }
  assert.notEqual(j.current?.state,'failed',a.def.id+' '+d.do+' '+j.current?.reason);
  assert(a.step!==step,a.def.id+' '+d.do+' '+d.text);
}

const orders=['sound style street','sound street style','style sound street','style street sound','street sound style','street style sound'];
const snapshots=new Map();
for(const [i,order] of orders.entries()){
  const backup=['crowd','guards','solo'][i%3];
  const choices={cable:'spare',gems:'steady',soup:'walk',drum:'badge',floor:'fight',
    vance:backup==='guards'?'security':'poster',paint:['disguise','dance','lane'][i%3],
    generator:['crew','road','waterfront','road','crew','waterfront'][i],backup,end:i%2?'fight':'tape'};
  let w=open(),earned=0;
  for(const thread of [...order.split(' '),'finale']){
    for(const job of story.filter(d=>d.thread===thread)){
      assert(w.j.start(job.id),job.id);
      while(w.j.active){
        const cp=w.j.active.data.checkpoint;
        if(cp&&job.id!=='sound2'){
          const key=job.id+'/'+cp;
          if(!snapshots.has(key))snapshots.set(key,w.store.get('sandbox'));
          if(i<3||cp==='cool'||cp==='starter')w=reopen(w);
          if(['defence','ready','cool'].includes(cp)){
            const before=w.world.puppets.list.size;
            w.world.emit('confiscate');w.world.emit('busted');
            assert.equal(w.j.active.fails,1);
            assert(w.j.retry());
            assert.equal(w.world.puppets.list.size,before);
            if(cp==='cool'&&backup!=='solo')assert(w.calls.includes(backup));
          }
          if(cp==='wash')assert(w.calls.includes('coat'));
          if(cp==='help')assert.deepEqual(w.j.active.data.options.map(o=>o.value),[choices.vance==='poster'?'crowd':'guards','solo']);
        }
        play(w,choices);
      }
      earned+=job.reward;
      assert.equal(w.world.cash,earned);
      assert.equal(w.j.save().stats.earned,earned);
      assert.equal(w.world.puppets.list.size,2);
      assert.equal(w.j.save().checkpoint,null);
    }
  }
  if(i===0||i===4)assert.equal(snapshots.has('street3/pass'),i===4);
  assert.equal(w.j.count,12);
  assert.equal(w.j.ending,backup);
  assert.equal(w.j.flags.end,choices.end);
  assert.equal(w.j.flags.paint,choices.paint);
  assert.equal(w.j.flags.generator,choices.generator);
  assert.equal(w.calls.at(-1),'credits');
  const before=w.store.get(backupKey);
  assert.equal(before.cash,earned-1000);
  assert.equal(before.jobs.ending,null);
  assert(!before.jobs.done.includes('finale'));
  assert.equal(open(before).j.active.data.checkpoint,{crowd:'chorus',guards:'salute',solo:'encore'}[backup]);
  const final=open(w.store.get('sandbox'));
  assert.equal(final.j.active,null);
  assert.equal(final.j.ending,backup);
  assert.equal(final.world.cash,earned);
  const flags=w.j.flags;
  const oldPhoto=choices.vance;
  choices.vance=oldPhoto==='poster'?'security':'poster';
  assert(w.j.start('sound3'));
  while(w.j.active)play(w,choices);
  assert.equal(w.j.flags.vance,oldPhoto);
  assert.equal(w.world.cash,earned+60);
  assert(w.j.start('finale'));
  choices.backup=backup==='solo'?'crowd':'solo';
  choices.end=choices.end==='tape'?'fight':'tape';
  while(w.j.active)play(w,choices);
  assert.deepEqual(w.j.flags,flags);
  assert.equal(w.j.ending,backup);
  assert.equal(w.world.cash,earned+60+400);
  assert.deepEqual(w.store.get(backupKey),before);
  assert.deepEqual(w.events.filter(e=>e.type==='ending').map(e=>[e.id,e.first]),[[backup,true],[choices.backup,false]]);
}

for(const [vance,ending] of [['poster','crowd'],['security','guards'],[undefined,'solo']]){
  assert.equal(open({jobs:{done:['finale'],flags:{vance}}}).j.ending,ending);
}
for(const [key,change] of [['style4/wash',{route:'dance'}],['street3/ramps',{route:'crew'}],
  ['finale/cool',{route:'guards'}],['finale/help',{route:'solo'}],['finale/tape',{end:'fight'}],
  ['finale/chorus',{route:'solo'}],['finale/show',{end:null}],['finale/show',{slot:-1}],
  ['finale/show',{skipped:99}],['finale/escort',{at:{x:0,z:0,yaw:NaN}}]]){
  const data=structuredClone(snapshots.get(key));
  Object.assign(data.jobs.checkpoint,change);
  assert.equal(open(data).j.active,null,key);
}
{
  const data=structuredClone(snapshots.get('finale/cool'));
  data.cash=0;
  const w=open(data);
  assert.deepEqual(w.calls,['dark','crowd']);
  w.world.leave();
  assert.deepEqual(w.calls.slice(-2),['dismiss','clear']);
  w.world.enter();
  assert(w.j.abandon());
  assert.deepEqual(w.calls.slice(-2),['dismiss','clear']);
  assert.equal(w.store.get('sandbox').jobs.checkpoint,null);
  assert(w.j.start('finale'));
  assert.equal(w.world.cash,0);
}
// The shipped system order subscribes Island to cues after jobs enters.
for(const [id,power] of [['cool','dark'],['breakers','backup'],['confront','backup'],['chorus','main']]){
  const saved=structuredClone(snapshots.get('finale/'+id));
  const {world}=createWorld({saved});
  const {jobs:j,island}=world.byId;
  assert.equal(island.power,power,id);
  assert(j.active.cast.has('dao'));
  if(power!=='main')assert(island.busy);
  assert(j.abandon());
  assert.equal(island.power,'main');
  world.leave();
}
{
  const saved=structuredClone(snapshots.get('street3/crossing'));
  saved.cash=0;saved.jobs.checkpoint.slot=999;
  const w=open(saved);
  assert(w.journey.walking);
  w.journey.x=23;w.journey.z=20;
  w.world.update(.1);
  assert.equal(w.j.current.state,'failed');
  assert(w.j.retry());
  assert(w.journey.field.floor(w.journey.x,w.journey.z));
  while(w.j.active)play(w,{});
  assert.equal(w.world.cash,180);
}
{
  const w=open(snapshots.get('street3/crossing'));
  const p=w.journey;
  p.refresh();assert(p.use());
  assert.equal(p.mode,'boat');
  p.board(ports[0].bx,ports[0].bz,0);
  w.run(.1);
  assert.equal(w.j.active.data.checkpoint,'crossing');
  assert(p.use());w.run(.1);
  assert.equal(w.j.active.data.checkpoint,'unload');
  assert.equal(w.j.current.state,'active');
}
{
  // No Island installed and no spray inventory. The front row still helps.
  const w=createWorld({only:[jobs],saved:structuredClone(snapshots.get('finale/cool'))});
  w.j=w.world.byId.jobs;
  const cash=w.world.cash;
  while(w.j.active)play(w,{backup:'crowd',end:'tape'});
  assert.equal(w.j.ending,'crowd');
  assert.equal(w.world.cash,cash+1000);
}
console.log('Campaign passed.');
