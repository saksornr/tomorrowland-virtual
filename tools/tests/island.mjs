import {assert,createWorld,field,T} from './harness.mjs';
import {createHash} from 'node:crypto';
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
import {landscape} from '../../dist/island.js';
import {addArchitecture,travelDetail} from '../../dist/cache.js';
import {signClearance} from '../../dist/camera-visibility.js';
import {worldUniforms,sceneMaterial,distantMaterial} from '../../dist/lighting.js';
import {translate} from '../../dist/gpu/glsl.js';
import {bark} from '../../dist/terrain.js';
import {cascadePoint,fallTime,fallWidth,poolLevel} from '../../dist/swell.js';

// Follow the same strips as the two meshes. The splash line has to be
// inside the pool, with the last ring submerged even at either edge.
for(const side of [-1,1])for(let i=0;i<=54;i++){
  const u=i/27-1,x=u*fallWidth+.018*Math.sin(8*u)*(1-u*u);
  const lip=cascadePoint(side,x,0),impact=cascadePoint(side,x,1);
  assert(Math.hypot(impact[0]-side*5.033,(impact[2]+.67)/1.087)<1.48*.897);
  assert.equal(impact[1],poolLevel);
  assert(cascadePoint(side,x,1.019)[1]<impact[1]);
  for(let j=1;j<=22;j++){
    const v=j/22,point=cascadePoint(side,x,v);
    assert(Math.abs(lip[1]-point[1]-.5*1.21*(fallTime*v)**2)<1e-6);
    for(const k of [0,2])assert(Math.abs(point[k]-lip[k]-(impact[k]-lip[k])*v)<1e-6);
  }
}

{
  // Pin the camera flags separately. Removing just the bark bit from
  // blocked cells must reproduce the original physical grid byte for byte.
  const hulls=landscape({collision:true}),scene=landscape();
  assert.equal(createHash('sha256').update(field.grid).digest('hex'),
    'a5f1d5eb396ca10a33ab15633524d3a861cbe7b7dff1881b15d437e44801dba7','Camera clearance grid changed');
  const physical=field.grid.map(cell=>cell&1024?cell&~bark:cell);
  const hash=createHash('sha256').update(physical);
  const bins=b=>{
    const group=new T.Group();
    if(b!==scene[0])return addArchitecture(group,b,new T.MeshBasicMaterial()).length;
    const U=worldUniforms(),near=sceneMaterial(U),far=distantMaterial(U),solid=sceneMaterial(U,{SOLID:1});
    const boards=signClearance(U.playerLine),cover={near:boards.panel(near),far:boards.panel(far)};
    const entries=addArchitecture(group,b,near,solid,cover);
    const roofs=entries.filter(e=>e.travel);
    assert.equal(roofs.length,18,'Only market batches need cutaways');
    for(const {vertexShader:vertex,fragmentShader:fragment,defines} of Object.values(cover))
      assert(translate({vertex,fragment,defines}).discards);
    const camera=new T.PerspectiveCamera();
    // Use the travel shader without building extra detail levels for the test.
    travelDetail(entries,camera,1e6,far);
    for(const e of entries)assert.equal(e.mesh.material,e.travel?cover.far:e.simplify?far:e.material);
    travelDetail(entries,camera,1e6,null);
    for(const e of roofs)assert.equal(e.mesh.material,cover.near);
    return entries.length;
  };
  // Fronds and shrubs follow the trunks and stones in the random stream.
  const foliage=b=>{
    const {position,surface}=b.geometry.attributes;
    return position.array.filter((v,i)=>{
      const type=surface.array[i-i%3];
      return type>=16&&type<=19;
    });
  };
  // Only the three clumps on each lowered bank change size. Every leaf
  // keeps its shape, orientation and seeded position around the root.
  function bankPlants(before,after){
    assert.equal(before.length,after.length);
    const beds=[];
    for(const side of [-1,1])for(const i of [4,7,10]){
      const a=i*2*Math.PI/26,f=Math.min(1,(Math.sin(a)-.44)/.397);
      const root=[side*5.033+1.48*Math.cos(a),1.257,-.67+1.48*1.087*Math.sin(a)];
      beds.push({root,scale:1-f*.228/.326,drop:.143*f,count:0});
    }
    for(let i=0;i<before.length;i+=3){
      if(before[i]===after[i]&&before[i+1]===after[i+1]&&before[i+2]===after[i+2])continue;
      const bed=beds.find(({root,scale,drop})=>root.every((r,k)=>
        Math.abs(after[i+k]-(r+(before[i+k]-r)*scale-(k===1?drop:0)))<2e-6));
      assert(bed,'Only pool-edge plants move');
      bed.count++;
    }
    for(const bed of beds)assert.equal(bed.count,6*16);
  }
  let extra=0,vertices=0;
  for(const [i,b] of scene.entries()){
    const old=hulls[i],g=old.geometry;
    hash.update(g.attributes.position.array).update(g.attributes.surface.array);
    hash.update(g.index.array).update(JSON.stringify(old.walkable||[]));
    for(const key of ['lights','flashes','posts','shops','counters'])assert.deepEqual(b[key],old[key]);
    if(b.environment==='ground')bankPlants(foliage(old),foliage(b));
    else assert.deepEqual(foliage(b),foliage(old),b.environment+' planting');
    assert.equal(bins(b),bins(old),b.environment+' draw groups');
    extra+=(b.indexCount-old.indexCount)/3;
    vertices+=b.count-old.count;
  }
  assert.equal(hash.digest('hex'),'8be1e9a05bb28490c231166065591f359466c06119ffc9c42ae8c7b76309fce4','Collision hulls or walk grid changed');
  assert(extra<=12500&&vertices<=0,'Landscape geometry budget');
  // Look through the foreground stones and leaf cards from a visitor's
  // actual eye level. Check the recording job as well as both paths.
  const bank=scene[0].geometry,faces=[],wall=[],{surface,position}=bank.attributes;
  for(let i=0;i<bank.index.count;i+=3){
    const k=bank.index.getX(i),type=surface.getX(k);
    const coping=type===7&&surface.getZ(k)===4;
    if(coping)wall.push(k,bank.index.getX(i+1),bank.index.getX(i+2));
    if(coping||type===7&&surface.getZ(k)===1||type>=16&&type<=19){
      faces.push(k,bank.index.getX(i+1),bank.index.getX(i+2));
    }
  }
  const front=new T.BufferGeometry().setAttribute('position',position).setIndex(faces);
  const rim=new T.Mesh(front,new T.MeshBasicMaterial({side:T.DoubleSide}));
  const ray=new T.Raycaster(),aim=new T.Vector3();
  // The water used to be a raised cylinder with an exposed blue edge.
  // Every perimeter vertex must now tuck under the inside bevel.
  const curb=new T.Mesh(new T.BufferGeometry().setAttribute('position',position).setIndex(wall),rim.material);
  const down=new T.Vector3(0,-1,0),point=new T.Vector3();
  let tucked=0;
  for(let i=0;i<position.count;i++){
    if(surface.getX(i)!==9||surface.getZ(i)!==0)continue;
    point.fromBufferAttribute(position,i);
    const side=Math.sign(point.x),level=cascadePoint(side,0,1)[1];
    assert(Math.abs(point.y-level)<1e-6,'Pool surface meets the spray');
    if(Math.abs(point.x-side*5.033)<1e-5&&Math.abs(point.z+.67)<1e-5)continue;
    point.y+=.05;
    ray.set(point,down);
    assert(ray.intersectObject(curb,false)[0]?.point.y>level+.002,'Water outside a retaining wall');
    tucked++;
  }
  assert.equal(tucked,2*43);
  for(const [x,z,min] of [[5.07,1.38,81],[-5.07,1.38,81],[4.2,1.14,81],[-3.2,1,72]]){
    const p=field.nearest(x,z),eye=new T.Vector3(p.x,field.floor(p.x,p.z)+.207,p.z);
    let visible=0;
    for(let i=-4;i<=4;i++)for(let j=1;j<=9;j++){
      aim.fromArray(cascadePoint(Math.sign(x),i*.23*fallWidth,j/10)).sub(eye);
      ray.far=aim.length()-.008;
      ray.set(eye,aim.normalize());
      if(!ray.intersectObject(rim,false).length)visible++;
    }
    assert(visible>=min,'Keep the waterfall visible from '+x+', '+z+' ('+visible+'/81)');
  }
  // The coast and the rear cliffs use the same faces in the same order
  // as the old collision hulls. Welding must not change the shoreline
  // or the foot of a column. Only high shoulders can move inwards.
  for(const i of [1,2]){
    const g=scene[i].geometry,h=hulls[i].geometry;
    assert.equal(g.index.count,h.index.count);
    assert(g.attributes.position.count<h.attributes.position.count);
    const {position,normal,surface}=g.attributes;
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3();
    let stones=0,changed=0;
    for(let k=0;k<g.index.count;k+=3){
      const first=g.index.getX(k);
      if(surface.getX(first)!==7||surface.getZ(first)!==2)continue;
      stones++;
      let moved=false;
      for(const [j,p] of [a,b,c].entries()){
        const u=g.index.getX(k+j),v=h.index.getX(k+j);
        p.fromBufferAttribute(position,u);
        assert(Math.abs(n.fromBufferAttribute(normal,u).length()-1)<1e-5);
        n.fromBufferAttribute(h.attributes.position,v);
        assert.equal(p.y,n.y,'Retain planted heights');
        if(!p.equals(n))moved=true;
      }
      if(moved){
        assert(i===1&&Math.min(a.y,b.y,c.y)>1.28,'Leave the full height of a walker clear');
        changed++;
      }
      b.sub(a).cross(c.sub(a));
      for(let j=0;j<3;j++)assert(b.dot(n.fromBufferAttribute(normal,g.index.getX(k+j)))>0);
    }
    assert(stones>12000);
    assert.equal(changed>0,i===1);
  }
  // A pool stone shares its 42 vertices. Palm rings meet at the same
  // point and normal on both sides of the longitudinal seam.
  for(const [batch,type,size,total] of [[scene[0],7,42,52],[scene[3],21,88,23]]){
    const {surface,position,normal}=batch.geometry.attributes;
    const at=(a,i)=>new T.Vector3().fromBufferAttribute(a,i);
    let count=0;
    for(let i=0;i<batch.count;i++){
      if(surface.getX(i)!==type||surface.getZ(i)!==1)continue;
      assert(Math.abs(at(normal,i).length()-1)<1e-5);
      if(type===21&&count%11===0){
        for(const a of [position,normal])assert(at(a,i).distanceTo(at(a,i+10))<1e-5);
      }
      count++;
    }
    assert.equal(count,size*total);
  }
}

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
  // Sample an entire minute of passing traffic across the throwing lines.
  const {guestSpace}=await import('../../dist/routes.js');
  const walkers=new Set();
  for(let i=0;i<=360;i++){
    u.t.value=i/6;
    draw(camera,0,false,{x:0,z:9,y:1.047,mode:'walk'});
    for(const p of draw.around(0,5,13))if(p.id>>20===5){
      walkers.add(p.id);
      assert(guestSpace(p.x,p.z),'Crowd entered a stand or crossed a throwing line');
    }
  }
  assert(walkers.size>300,'Traffic on the promenade disappeared');
  // Start beside someone on the promenade with motion reduced. The
  // cart changes the required clearance even if the clock never moves.
  const {world,journey:j}=createWorld({only:[jobs]});
  world.byId.jobs.start('sound1');
  const job=world.byId.jobs.active;
  j.reset({x:0,z:6.9,yaw:0});u.t.value=0;u.motion.value=0;
  const nearby=()=>{
    draw(camera,0,false,j,true);
    return draw.around(j.x,j.z,.4,j.y);
  };
  const beside=nearby().find(p=>Math.hypot(p.x-j.x,p.z-j.z+.075)<.12);
  assert(beside);
  job.carry('generator');
  for(const first of [false,true])for(let i=0;i<48;i++){
    const h=Math.PI*i/24;
    j.first=first;
    if(first)j.yaw=h;else j.heading=h;
    const people=nearby();
    assert(people.some(p=>p.id===beside.id));
    for(const p of people)assert(Math.hypot(p.x-j.x+.075*Math.sin(h),p.z-j.z+.075*Math.cos(h))>.21);
  }
  job.carry(null);
  const back=nearby().find(p=>p.id===beside.id);
  assert(Math.hypot(back.x-beside.x,back.z-beside.z)<.001);

  // Setting up a circuit must make space even when the player and
  // simulation clock are stationary. Orbit the busiest ring at 48 Hz
  // to catch a dancer jumping between the visitor and a post.
  const {story,contracts}=await import('../../dist/missions.js');
  const {steps}=await import('../../dist/job-steps.js');
  let tested=0;
  for(const puzzle of [...story,...contracts].flatMap(m=>m.steps)){
    if(puzzle.do!=='circuit')continue;
    job.exit();
    job.step=steps.circuit(job,puzzle);
    job.step.enter();
    for(const post of job.step.posts){
      tested++;
      j.reset({x:post.x+.35,z:post.z,yaw:0});
      draw(camera,0,false,j,true);
      for(const p of job.step.posts)assert.equal(draw.around(p.x,p.z,.11,p.y).length,0,puzzle.checkpoint);
    }
    if(puzzle.checkpoint!=='parallel')continue;
    const p=job.step.posts[0],last=new Map();
    for(let i=0;i<300;i++){
      const t=i/48,h=1.25*t,r=.302+.145*Math.sin(1.762*t);
      j.x=p.x+r*Math.cos(h);j.z=p.z+r*Math.sin(h);j.y=field.floor(j.x,j.z);
      u.t.value=t+7;u.motion.value=1;
      draw(camera,0,false,j,true);
      for(const v of draw.around(p.x,p.z,.36,p.y)){
        const prior=last.get(v.id);
        assert(v.distance>.11&&Math.hypot(v.x-j.x,v.z-j.z)>.12);
        if(prior?.frame===i-1)assert(Math.hypot(v.x-prior.x,v.z-prior.z)<.028,'Guest jumped beside switch');
        v.frame=i;last.set(v.id,v);
      }
    }
    u.motion.value=0;
  }
  assert(tested>=30);
  world.leave();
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
