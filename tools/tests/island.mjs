import {assert,createWorld,field,T} from './harness.mjs';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodePeople} from '../../dist/ensemble.js';
import {random} from '../../dist/model.js';
import {island} from '../../dist/island-control.js';
import {jobs} from '../../dist/jobs.js';
import {heat} from '../../dist/heat.js';
import {soakers} from '../../dist/soakers.js';
import {vehicles} from '../../dist/vehicles.js';
import {stages} from '../../dist/data.js';
import {programmes} from '../../dist/island-lights.js';
import {standards} from '../../dist/island-flags.js';

{
  const done=new Set();
  const g=createWorld({only:[()=>({id:'jobs',isDone:id=>done.has(id)}),island]});
  const {world,events}=g,a=world.byId.island;
  assert.deepEqual(a.venues.map(v=>v.id),['sunspire','grove','tidal','bloom','afterglow']);
  assert(a.venues.every(v=>field.valid(v.x,v.z)&&a.control(v.id)==='nimbus'));
  const art=standards(world,a.venues);
  art.enter();
  for(const [i,v] of a.venues.entries()){
    const {angle}=stages[i],c=Math.cos(angle),s=Math.sin(angle),y=field.floor(v.x,v.z);
    const half=1.08*world.parent.children[i].scale.x;
    for(const d of [-half,0,half]){
      const x=v.x+c*d,z=v.z-s*d;
      assert(field.valid(x,z,y),v.id+' support');
      assert(Math.abs(field.floor(x,z)-y)<.035);
    }
    if(v.id==='grove')for(let u=0;u<2;u+=.04){
      assert(field.valid(v.x+s*u,v.z+c*u,y),'clear sightline through the market');
    }
    // A level approach keeps the header in view from the promenade.
    assert(Math.abs(field.floor(v.x+s*1.42,v.z+c*1.42)-y)<.08,v.id);
  }
  assert.equal(new Set(world.parent.children.map(m=>m.geometry)).size,1);
  const silhouettes=new Set();
  for(const control of ['nimbus','contested','free']){
    art.change('sunspire',control);
    const triangles=world.parent.children[0].geometry.index.count/3;
    assert(triangles<600,control+' entrance geometry');
    silhouettes.add(triangles);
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
    g.run(42,4);
    assert.equal(a.closing,ending,'dialogue does not spend the encore');
    world.emit('cue',{id:'credits',ending});
    for(let i=0;i<240;i++)world.update(0);
    assert.equal(a.showTime,0);
    g.run(25,4);assert.equal(a.closingMix,1);
    let refreshes=0;
    world.request=()=>refreshes++;
    g.run(2.5,4);assert.equal(a.closingMix,.5);
    assert(refreshes>1,'stationary scenery receives intermediate fade steps');
    g.run(2.5,4);assert.equal(a.closing,null);assert(!a.busy);
    assert.deepEqual(world.U.islandLight.value.toArray(),[0,0]);
    world.emit('cue',{id:'show',ending});
    assert.equal(a.closingMix,1);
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

// Each programme is local and reversible, including the original sweep.
for(const beams of [true,false]){
  const rig=programmes(),g=new T.BufferGeometry(),ids=stages.flatMap((s,i)=>Array(6).fill(i+1));
  const data=new T.InterleavedBuffer(new Float32Array(ids.flatMap(()=>[1,.2,.4,.1,1,2])),6);
  const original=data.array.slice();
  g.setAttribute(beams?'lamp':'rgb',new T.InterleavedBufferAttribute(data,3,0));
  g.setAttribute(beams?'params':'settings',new T.InterleavedBufferAttribute(data,3,3));
  rig.add({geometry:g},ids,beams);
  for(const [i,s] of stages.entries()){
    const j=i*36;
    rig.change(s.id,'nimbus');
    assert(data.array[j]<.4&&data.array[j+4]<1);
    assert.equal(data.array[j+5],0);
    assert.equal(data.array[j+10],0);
    rig.change(s.id,'contested');
    assert(data.array[j]<.4&&data.array[j+18]===1);
    assert.deepEqual(data.array.slice(j+36),original.slice(j+36));
    rig.change(s.id,'free');assert.deepEqual(data.array,original);
  }
}

// One festival hour at four simulation steps per second. The audience
// tracks individual loans so returning a guest twice fails immediately.
{
  const {world,run,journey,events}=createWorld({only:[heat,soakers,jobs,island,vehicles]});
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
    if(minute%2===0){
      assert(team.every(p=>p.look.side===3&&p.props.some(k=>k.bone===2)));
      assert(people.every(p=>p.shirt===undefined));
    }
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
      for(const {puppet} of stalls.keepers.values())assert.equal(puppet.look.side,3);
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

  // A second hour. Force an arrest beside the last borrowed cart, so
  // each cycle exercises both the booking and the automatic return.
  const {heat:security,vehicles:rides,jobs:story}=world.byId;
  const memory=security.witnesses;
  const stats=()=>{
    const geometries=new Set();
    let meshes=0;
    world.parent.traverse(m=>{if(m.isMesh){meshes++;geometries.add(m.geometry)}});
    return [listeners(),meshes,geometries.size,world.puppets.list.size,memory.memorySize,away.size];
  };
  let resting,active;
  world.renderer={};
  for(let i=0;i<30;i++){
    world.enter();
    for(const state of ['contested','free','nimbus']){
      story.isDone=id=>state==='free'||state==='contested'&&['sound1','sound2','street1','style1','style2'].includes(id);
      world.emit('job',{id:'soak',state:'done'});
      assert(a.venues.every(v=>v.control===state));
    }
    active??=stats();
    assert.deepEqual(stats(),active);
    journey.reset({x:0,z:3.15});
    assert(memory.notice({x:0,z:3.15,severity:1,amount:.2,kind:'splash'}));
    assert.equal(memory.memorySize,1);
    assert.equal(away.size,1);
    run(30,4,check);
    assert.equal(away.size,0);
    const cart=rides.list().find(v=>v.slot===0);
    assert(rides.mount(cart));run(1,4);
    assert(rides.dismount(true));
    security.add(2.2);
    assert(security.custody.start(security.guards[0]));
    run(4,4);
    assert(cart.impounded>0);
    assert(a.dispatch('crowd'));
    const volunteers=[...world.puppets.list].filter(p=>p.look.side===3&&p.props.some(k=>k.bone===2));
    assert.equal(volunteers.length,3);
    for(const p of volunteers)p.down=60;
    a.dismiss();
    run(85,4,check);
    assert(!a.busy,'a downed ally must still return its loan after the timeout');
    assert.equal(cart.impounded,0);
    assert.equal(memory.memorySize,0);
    assert(!security.custody.active);
    assert(a.dispatch('crowd'));
    world.leave();
    resting??=stats();
    assert.deepEqual(stats(),resting);
    assert.equal(away.size,0);
    assert.equal(world.puppets.list.size,0);
  }
  assert.equal(events.filter(e=>e.type==='busted').length,30);
}

// Track default submissions on the MainStage pan and Tidal walk.
{
  Math.random=random(8118);
  const {audience}=await import('../../dist/crowd.js');
  const {worldUniforms,lightField}=await import('../../dist/lighting.js');
  const cast=decodePeople(Uint8Array.from(gunzipSync(readFileSync(new URL('../../dist/assets/people.bin',import.meta.url)))).buffer);
  const scene=new T.Scene(),u=worldUniforms(),camera=new T.PerspectiveCamera(65,16/9,.01,66);
  const draw=audience(scene,lightField([]),u,field,[],cast);
  u.motion.value=1;u.pixels.value=360*camera.projectionMatrix.elements[5];
  let t=0;
  for(const quality of [0,1,2])for(const name of ['MainStage','Tidal']){
    let count=0,peak=0;
    draw.cut=true;
    for(let i=-20;i<360;i++){
      const main=name==='MainStage',f=Math.max(0,i)/359,x=main?0:11.8,z=main?2:7-f*4;
      camera.position.set(x,field.floor(x,z)+.2075,z);
      camera.rotation.y=main?-.6+f*1.2:0;
      camera.updateMatrixWorld(true);u.t.value=t;t+=1/30;
      draw(camera,quality,false,{x,z,mode:'walk'});
      assert(!draw.fading,'Default crowd duplicated a guest');
      if(i<0)continue;
      let n=0;
      for(const m of scene.children)if(m.visible&&m.geometry?.attributes.gait)n+=m.geometry.instanceCount;
      assert(n>0&&Number.isFinite(n));
      count+=n;peak=Math.max(n,peak);
    }
    console.log(name,quality,{mean:Math.round(count/36)/10,peak});
  }
  assert(!scene.children.some(m=>m.material?.defines?.CROWD_FADE));
}

// Inspect the actual instance buffers. Both copies must refer to the
// same guest and split pixel coverage exactly once for a quarter second.
{
  const {audience}=await import('../../dist/crowd.js');
  const {worldUniforms,lightField}=await import('../../dist/lighting.js');
  const scene=new T.Scene(),u=worldUniforms(),camera=new T.PerspectiveCamera(65,16/9,.01,66);
  const draw=audience(scene,lightField([]),u,field,[],null,true);
  camera.position.set(0,1.27,2);
  function sample(t,pixels,quality=1,motion=1){
    u.motion.value=motion;u.t.value=t;u.pixels.value=pixels;
    camera.updateMatrixWorld(true);
    draw(camera,quality,false);
    const pairs=new Map();
    for(const m of scene.children){
      const g=m.geometry,{gait,place}=g.attributes;
      if(!m.visible||!gait)continue;
      if(!m.material.defines.CROWD_FADE){assert.equal(gait.itemSize,2);continue}
      assert.equal(gait.itemSize,3);
      for(let k=0;k<g.instanceCount;k++){
        const a=gait.getZ(k);
        if(!a)continue;
        const id=[place.getX(k),place.getY(k),place.getZ(k)].join();
        if(!pairs.has(id))pairs.set(id,[]);
        pairs.get(id).push(a);
      }
    }
    for(const [id,pair] of pairs){
      assert.equal(pair.length,2,id);
      assert.equal(pair[0],-pair[1],id);
    }
    assert.equal(draw.fading,pairs.size>0);
    return pairs;
  }
  assert.equal(sample(1,350).size,0);
  const starts=sample(1.1,480);
  assert(starts.size>10);
  const mid=sample(1.225,480);
  assert.equal(mid.size,starts.size);
  for(const [id,pair] of mid)assert(starts.has(id)&&Math.abs(Math.abs(pair[0])-.5)<.001);
  assert.equal(sample(1.36,480).size,0);
  assert.equal(sample(1.5,350).size,0,'No immediate reversal');
  assert(sample(2.2,350).size>0);
  camera.position.z+=2.1;
  assert.equal(sample(2.25,350).size,0,'Camera cut');
  assert.equal(sample(3,500,0).size,0);
  assert.equal(sample(4,350,0).size,0);
  assert.equal(sample(5,500,1,0).size,0);
  assert.equal(sample(6,350,1,0).size,0);
}
console.log('Five venues, power, patrols and two-hour island soak passed.');
