import {assert,createWorld,field} from './harness.mjs';
import {island} from '../../dist/island-control.js';
import {jobs} from '../../dist/jobs.js';
import {heat} from '../../dist/heat.js';
import {soakers} from '../../dist/soakers.js';
import {standards} from '../../dist/island-flags.js';

{
  const done=new Set();
  const g=createWorld({only:[()=>({id:'jobs',isDone:id=>done.has(id)}),island]});
  const {world,events}=g,a=world.byId.island;
  assert.deepEqual(a.venues.map(v=>v.id),['sunspire','grove','tidal','bloom','afterglow']);
  assert(a.venues.every(v=>field.valid(v.x,v.z)&&a.control(v.id)==='nimbus'));
  const art=standards(world,a.venues);
  art.enter();
  assert.equal(new Set(world.parent.children.map(m=>m.geometry)).size,1);
  const silhouettes=new Set();
  for(const control of ['nimbus','contested','free']){
    art.change('sunspire',control);
    silhouettes.add(world.parent.children[0].geometry.index.count);
  }
  assert.equal(silhouettes.size,3);
  art.leave();assert.equal(world.parent.children.length,0);
  for(const id of ['style1','street1','sound1','style2','sound2','street3','sound4','style3','style4','finale']){
    done.add(id);
    const beforeEvent=a.save();
    world.emit('job',{id,state:'done'});
    assert.deepEqual(a.save(),beforeEvent);
    world.emit('job',{id,state:'done'});
  }
  for(const {id} of a.venues){
    const changes=events.filter(e=>e.type==='venue'&&e.id===id);
    assert.deepEqual(changes.map(e=>[e.previous,e.control]),[['nimbus','contested'],['contested','free']]);
  }
  assert.equal(a.dispatch('guards'),false);
  for(const ending of ['crowd','guards','solo']){
    for(const id of ['dark','backup','show']){
      world.emit('cue',{id,ending});
      assert.equal(a.power,id==='show'?'main':id);
    }
    assert.equal(a.closing,ending);
    world.emit('cue',{id:'clear'});
    assert.equal(a.closing,null);
  }
  assert.deepEqual(events.filter(e=>e.type==='power').slice(0,3).map(e=>[e.previous,e.state]),
    [['main','dark'],['dark','backup'],['backup','main']]);
  world.emit('cue',{id:'dark'});world.leave();
  assert.equal(a.power,'main');assert.deepEqual(world.U.islandLight.value.toArray(),[0,0]);
  assert(!('power' in a.save()));
}
{
  for(const saved of [undefined,{venues:{sunspire:'free',grove:2},power:'dark'}]){
    const {world}=createWorld({only:[jobs,island],saved:{jobs:{done:['sound1','sound2']},island:saved}});
    assert.deepEqual(world.byId.island.venues.map(v=>v.control),['contested','contested','nimbus','nimbus','nimbus']);
  }
  for(const [ending,count] of [['crowd',5],['guards',7],['solo',6]]){
    const {world}=createWorld({only:[heat,jobs,island],saved:{jobs:{done:['finale'],ending}}});
    assert(world.byId.island.venues.every(v=>v.control==='free'));
    assert.equal(world.byId.heat.guards.length,count);
    world.leave();
  }
}

// One festival hour at four simulation steps per second. The audience
// tracks individual loans so returning a guest twice fails immediately.
{
  const {world,run}=createWorld({only:[heat,soakers,jobs,island]});
  const a=world.byId.island,stalls=world.byId.soakers.kit.stalls;
  const people=[-.43,0,.43].map((x,id)=>{
    const p=field.nearest(x,3.15,.5);
    return {...p,id,y:field.floor(p.x,p.z),heading:0,seed:id+1};
  });
  const away=new Set();
  world.guests={
    around(x,z,r,y,out=[]){
      out.length=0;
      for(const p of people)if(!away.has(p.id)&&Math.hypot(x-p.x,z-p.z)<r)out.push(p);
      return out;
    },
    borrow(id){assert(!away.has(id));away.add(id);return people[id]},
    giveBack(id){assert(away.delete(id))}
  };
  const listeners=()=>[...world.listeners.values()].reduce((n,s)=>n+s.size,0);
  const baseline=[listeners(),world.parent.children.length,world.blips().length],size=world.puppets.list.size;
  const check=()=>{
    for(const p of world.puppets.list)assert([p.x,p.y,p.z,p.heading].every(Number.isFinite));
  };
  for(let minute=0;minute<60;minute++){
    const before=new Set(world.puppets.list);
    assert(!a.dispatch('solo'));
    assert(a.dispatch(minute%2?'guards':'crowd'));
    assert(!a.dispatch('crowd'));
    const team=[...world.puppets.list].filter(p=>!before.has(p));
    assert.equal(team.length,3);
    assert.equal(away.size,minute%2?0:3);
    run(12,4,check);
    assert(team.every(p=>Math.hypot(p.x,p.z-.46)<.6));
    a.dismiss();a.dismiss();
    run(12,4,check);
    assert(!a.busy);
    assert.equal(away.size,0);
    for(const [night,moon,shift] of [[0,0,'day'],[1,1,'late'],[1,0,'evening']]){
      world.U.night.value=night;world.U.nightfall.value=moon;
      run(12,4,check);
      assert.equal(stalls.shift,shift);
      assert(stalls.keepers.has('shack')&&stalls.keepers.has('bar'));
    }
    assert.equal(world.puppets.list.size,size);
    assert.deepEqual([listeners(),world.parent.children.length,world.blips().length],baseline);
  }
  assert(a.dispatch('crowd'));world.leave();
  assert.equal(away.size,0);assert.equal(world.puppets.list.size,0);
  assert(!a.dispatch('crowd'));
  world.enter();
  assert.deepEqual([listeners(),world.parent.children.length,world.blips().length],baseline);
  world.leave();
}
console.log('Five venues, power, patrols and 60-minute NPC soak passed.');
