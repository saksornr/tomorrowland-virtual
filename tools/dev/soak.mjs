// node --expose-gc tools/dev/soak.mjs [seed]
// Keep one world alive. Don't retain the harness's event log or past casts.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {assert,createWorld,field,T} from '../tests/harness.mjs';
import {random} from '../../dist/model.js';
import {audience} from '../../dist/crowd.js';
import {decodePeople} from '../../dist/ensemble.js';
import {stops} from '../../dist/routes.js';
import {obstacle} from '../../dist/job-rules.js';
import {arena} from '../../dist/soak-zone.js';

const seed=Number(process.argv[2]??8118);
Math.random=random(seed);
const {world:w,journey:j,events,notes}=createWorld(),{U}=w;
const {heat,brawl,vehicles,soakers,island,jobs}=w.byId;
const cast=decodePeople(Uint8Array.from(gunzipSync(readFileSync(new URL('../../dist/assets/people.bin',import.meta.url)))).buffer);
w.people=()=>cast;
const camera=new T.PerspectiveCamera(65,16/9,.01,100);
const crowd=audience(w.scene,w.lights,U,field,[],cast);
const {borrow,giveBack}=crowd,loans=new Set();
let borrowed=0;
crowd.borrow=id=>{
  const guest=borrow(id);
  if(guest){assert(!loans.has(id));loans.add(id);borrowed++}
  return guest;
};
crowd.giveBack=id=>{assert(loans.delete(id));giveBack(id)};
const totals={},peak={},samples=[],times=[];
const ratio=n=>Math.round(n*100)/100;
const memory=()=>{
  global.gc?.();
  const {rss,heapUsed,arrayBuffers}=process.memoryUsage();
  return {heap:ratio(heapUsed/2**20),buffers:ratio(arrayBuffers/2**20),rss:ratio(rss/2**20)};
};
function counts(){
  const count={people:w.puppets.list.size,props:w.parent.children.length,
    listeners:[...w.listeners.values()].reduce((n,s)=>n+s.size,0),
    rides:vehicles.list().length,loans:loans.size,fighters:brawl.scene.fighters.length};
  for(const [k,n] of Object.entries(count))peak[k]=Math.max(peak[k]??0,n);
  return count;
}
function sample(seconds){
  const data=times.slice(-Math.min(600,seconds)).sort((a,b)=>a-b);
  const q=p=>data[Math.ceil(data.length*p)-1];
  const snap={seconds,MiB:memory(),counts:counts(),stepUs:data.length?[q(.5),q(.95)]:null};
  samples.push(snap);console.log(JSON.stringify(snap));
}
function frame(quality){
  const {x,y,z,tilt,yaw,fov}=j.viewpoint(camera.aspect);
  camera.fov=fov;camera.position.set(x,y,z);
  camera.rotation.set(-tilt,yaw,0,'YXZ');
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  U.pixels.value=360*camera.projectionMatrix.elements[5];
  w.frame(camera,quality);
  crowd(camera,quality,false,j);crowd.animate(camera);
  for(const p of [j,...w.puppets.list,...vehicles.list()]){
    assert([p.x,p.y,p.z,p.speed,p.heading].every(Number.isFinite),'Bad position at '+w.time);
  }
  const {focus,...lens}=w.lens;
  assert([w.cash,w.pace??1,w.player.health,...Object.values(lens)].every(Number.isFinite));
  assert(focus===null||[focus.x,focus.y,focus.z].every(Number.isFinite));
  assert.equal(j.riding,!!j.ride);
  assert(!j.ride||vehicles.current===j.ride);
  assert(w.cash>=0&&w.player.health>=0&&w.player.health<=w.player.max);
  counts();
  for(const {type,state,id} of events){
    const k=type==='game'||type==='incident'?id+' '+state:type;
    totals[k]=(totals[k]??0)+1;
  }
  events.length=notes.length=0;
}
const cpu=()=>{const {user,system}=process.threadCpuUsage();return user+system};
const milestones=['sound1','street1','sound2','style1','style2','street3','sound4','style3','style4','finale'];
const pier=stops.find(s=>s.id==='port0');
let boats=0;
function act(lap,t){
  if(t===0){
    w.reduced=!!(lap%2);U.motion.value=Number(!w.reduced);
    U.night.value=+(lap%3!==0);U.nightfall.value=+(lap%3===2);
    const n=Math.floor(lap/6);
    if(lap%6===0){
      jobs.load({done:milestones.slice(0,n+1)});
      w.emit('job',{id:milestones[n],state:'done'});
    }
    assert(j.reset(island.venues[lap%5]));
    assert(island.dispatch('crowd'));
    j.move(0,1);
  }else if(t===5){
    j.stop();island.dismiss();
  }else if(t===10){
    assert(j.travel(pier));assert(j.use()&&j.mode==='boat');
    boats++;j.move(.13,1,true);
  }else if(t===13){
    heat.add(4.2,'test');j.stop();
  }else if(t===18){
    assert(heat.seaCrews.length);
    if(!heat.custody.active)assert(heat.custody.start(null,true));
    heat.custody.yield();
  }else if(t===40){
    assert(!heat.custody.active&&!heat.stars);
    assert(brawl.ring.start());
  }else if(t>41&&t<56&&brawl.ring.active){
    j.move(0,.55);
    w.command('attack');w.command('attack',false);
  }else if(t===56){
    brawl.ring.forfeit();j.stop();
  }else if(t===65){
    assert(j.reset(arena));assert(soakers.startZone(),obstacle(w)||j.mode);
    w.command('aim');w.command('attack');
  }else if(t===76){
    w.release();j.reset();
  }else if(t===80){
    assert(!soakers.match);
    const v=vehicles.list().find(v=>v.kind==='scooter'&&v.slot!=null);
    assert(j.reset(v)&&vehicles.mount(v));j.move(0,1,true);
  }else if(t===84){
    if(vehicles.current)assert(vehicles.dismount(true));
    j.stop();
  }else if(t===95){
    heat.clear();j.reset({x:0,z:7.8});soakers.equip('hands');
  }
}
w.leave();
const resting=counts();
w.renderer={}; // Build the patrols and barriers without submitting GPU work.
w.guests=crowd;w.enter();
console.log(JSON.stringify({seed,hz:10,frameHz:1,gc:!!global.gc,population:crowd.population(false)}));
sample(0);
try{
  for(let seconds=0;seconds<7200;seconds++){
    const lap=Math.floor(seconds/120);
    act(lap,seconds%120);
    const before=cpu();
    for(let i=0;i<10;i++){
      U.t.value=w.time;U.phase.value=w.time*1.24;
      j.update(.1,w.reduced,w.time);w.update(.1,w.time);
    }
    times.push((cpu()-before)/10);
    frame(lap%3);
    if((seconds+1)%600===0)sample(seconds+1);
  }
  assert(Math.abs(w.time-7200)<1e-5);
  assert.equal(totals.venue,10);assert.equal(boats,60);
  assert.equal(totals['boxing started'],60);assert.equal(totals['splashZone started'],60);
  assert.equal(totals.busted,60);assert.equal(totals.released,60);
  assert(totals.punch&&totals.hit&&borrowed);
  assert.equal(samples.at(-1).counts.listeners,samples[0].counts.listeners);
  assert.equal(samples.at(-1).counts.rides,samples[0].counts.rides);
  assert(island.venues.every(v=>v.control==='free'));
  console.log(JSON.stringify({peak,boats,borrowed,totals}));
}finally{
  console.log(JSON.stringify({seed,at:w.time}));
  w.leave();
  const left=counts();console.log(JSON.stringify({left}));
  assert.equal(left.people+left.loans,0);assert.equal(left.fighters,1);
  assert.equal(left.rides,resting.rides);assert.equal(left.listeners,resting.listeners);
}
