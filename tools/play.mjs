// Run the production simulation against the shipped collision data. No
// renderer, screenshots, network access or browser input emulation required.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {clamp,cos,sin,T} from '../dist/model.js';
import {readTime,timeLink,lightAt,advanceSky,resetSky} from '../dist/daylight.js';
import {solarUniforms} from '../dist/sunlight.js';
import {stages} from '../dist/data.js';
import {rake} from '../dist/geography.js';
import {startingSpot,eyes,walk,lowerGaze} from '../dist/attendee.js';
import {terrain,scale} from '../dist/terrain.js';
import {leads,playing,atGate} from '../dist/leads.js';
import {Journey,islandOf} from '../dist/journey.js';
import {walkSpeed,runSpeed,stepLength,stature,footTarget,legs,footfall} from '../dist/gait.js';
import {ports,stairs,stops,groundSheets} from '../dist/routes.js';
import {groundingUniforms,nearbyBases} from '../dist/grounding.js';
import {directions,routeEdge} from '../dist/directions.js';
import {water,sailing} from '../dist/navigation.js';
import {gates,line,clock} from '../dist/coastal.js';
import {sticks} from '../dist/gamepad.js';
import {floatOnSea,seaHeight} from '../dist/swell.js';
import {aboard,attitude,grip,helmHeight,helmDepth,helmTilt,pilotSeat,rim} from '../dist/helm.js';
import {dialAngles} from '../dist/instruments.js';
import {CueLoop} from '../dist/show.js';
import {lawn,lawnWindow} from '../dist/underfoot.js';
import {subject} from '../dist/journal.js';

const data=gunzipSync(readFileSync(new URL('../dist/assets/island.walk',import.meta.url)));
const field=terrain(data.buffer.slice(data.byteOffset,data.byteOffset+data.length));
const close=(a,b,tol=.000001)=>assert(Math.abs(a-b)<tol,a+' differs from '+b);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const step=(player,seconds,hz=60)=>{
  for(let n=0;n<Math.round(hz*seconds);n++)player.update(1/hz);
};
const at=id=>stops.find(s=>s.id===id);
// Re-entering a patch or looking back must not rearrange the grass.
// The marks in soft ground alternate sides, stop in the air and resume
// on both feet after a jump. Paving and wood never leave an imprint.
{
  const plants=(x,z)=>{
    const roots=new Float32Array(26000*4),spill=new Uint8Array(26000*3);
    const n=lawn(field,{at:()=>[0,0,0]},x,z,1.394,roots,spill);
    assert(n<26000);
    const result=new Map();
    for(let i=0;i<n;i++){
      const [x,y,z,seed]=roots.subarray(4*i,4*i+4);
      assert(field.valid(x,z)&&field.surface(x,z)===2);
      close(y,field.floor(x,z));assert(seed>=0&&seed<1);
      result.set(x+','+z,seed);
    }
    return result;
  };
  const U=groundingUniforms();
  for(const t of groundSheets){
    nearbyBases(U,t);
    assert.deepEqual(U.sheets.value[0].toArray(),[t.x,t.z,t.w,t.d]);
    const patch=plants(Math.round(t.x*scale),Math.round(t.z*scale));
    assert(patch.size>100);
    for(const key of patch.keys()){
      const [x,z]=key.split(',').map(Number),dx=x-t.x,dz=z-t.z;
      assert(Math.abs(dx)>t.w||Math.abs(dz)>t.d,'No grass through a tent or stall');
    }
  }
  nearbyBases(U);
  assert(U.sheets.value.every(r=>!r.z),'Clear contact shading on exit');
  const a=plants(-240,492),b=plants(-228,492);
  let common=0;
  for(const [p,v] of a)if(b.has(p)){assert.equal(v,b.get(p));common++}
  assert(common>7000);
  // Test the most extreme motion allowed without a new buffer upload.
  // Every instance with a visible blade must be in the previous crop.
  const crop=lawnWindow(),lens=new T.PerspectiveCamera(59,1.6,.008,191);
  const plane=new T.Frustum(),clip=new T.Matrix4(),sphere=new T.Sphere();
  const points=[...a.keys()].map(k=>{
    const [x,z]=k.split(',').map(Number);
    return new T.Vector3(x,field.floor(x,z),z);
  });
  for(const tilt of [0,.47,1.28])for(let i=0;i<12;i++){
    lens.position.set(-5,1.241,10.25);
    lens.rotation.set(-tilt,i*Math.PI/6,0,'YXZ');
    lens.updateMatrixWorld();
    assert(crop.update(lens));
    lens.position.x+=.049;
    lens.rotateY(.049);
    lens.updateMatrixWorld();
    assert(!crop.update(lens));
    plane.setFromProjectionMatrix(clip.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse));
    let retained=0;
    for(const p of points){
      sphere.set(p,.039);
      if(crop.includes(p.x,p.y,p.z))retained++;
      else assert(!plane.intersectsSphere(sphere),'Visible grass cut off while turning');
    }
    if(!tilt)assert(retained<points.length*.65);
  }
  for(const id of ['sunset','wheel','port0']){
    const walker=new Journey(field);
    walker.travel(at(id));walker.move(0,1,true);
    step(walker,.95);
    const steps=walker.marks;
    if(id==='port0'){assert.equal(steps.length,0);continue}
    assert(steps.length>=3&&steps.every(m=>m.surface===(id==='wheel'?2:3)));
    for(let i=1;i<steps.length;i++){
      assert.equal(steps[i].side,-steps[i-1].side);
      assert(gap(steps[i],steps[i-1])>.111);
    }
    if(id==='sunset'){
      walker.stop();step(walker,.45);
      const stamp=steps.length;
      assert(walker.jump());step(walker,.56);
      assert.equal(steps.length,stamp);step(walker,.3);
      assert(Math.abs(steps.at(-1).time-walker.time)<.33);
      assert.equal(steps.at(-1).side,-steps.at(-2).side);
    }
  }
}
{
  const j=new Journey(field);
  const card=()=>subject(j,false,()=>true);
  assert.equal(subject(null,true), 'hands');
  assert.equal(subject(null,false),null);assert.equal(card(),null);
  j.travel(at('fountain'));j.use();assert.equal(card(),'jets');
  assert.equal(subject(j,false,()=>false),null);
  j.show=0;assert.equal(card(),null);
  for(const [id,key] of [['wheel','ride'],['light','signal'],['sunset','rest']]){
    j.travel(at(id));assert.equal(card(),null);
    j.use();assert.equal(card(),key);j.use();assert.equal(card(),null);
  }
  j.race();assert.equal(card(),null);j.speed=.69;assert.equal(card(),null);
  j.speed=.71;assert.equal(card(),'wake');
}
// A live hit is immediate, and the take repeats at the original beat.
// Colour changes are exclusive. One-shot effects can share the same beat.
{
  const show=new CueLoop();
  assert.equal(show.hit(2),4);
  assert.equal(show.advance(17,0),0);
  show.arm(8.791,0);
  show.hit(0);show.hit(1);show.hit(2);show.hit(3);
  assert.equal(show.steps[0],14);
  show.advance(9,0);show.hit(0);
  show.advance(10,0);show.hit(1);
  for(let i=11;i<24;i++)assert.equal(show.advance(i,0),0);
  assert.equal(show.advance(24.004,0),14);
  assert.equal(show.advance(24.991,0),0);
  assert.equal(show.advance(26.112,0),2);
  assert.equal(show.advance(139.225,0),0);
  assert.equal(show.advance(8.12,0),14);
  assert.equal(show.advance(9.9,1),1);
  assert.equal(show.advance(9.9,1),0);
  show.clear();
  assert(!show.armed&&!show.steps.some(Boolean));
}
// Reconstruct the ankle by forward kinematics, then verify a planted foot
// stays in place in world coordinates across changes of gait and side.
for(const run of [0,.25,.5,.75,1]){
  const speed=walkSpeed+(runSpeed-walkSpeed)*run;
  const body={x:0,y:1.02,z:0,air:0,heading:0};
  const step=stepLength(run);
  const previous=[{},{}];
  for(let i=0;i<=720;i++){
    const stride=body.stride=i*Math.PI/180;
    const {feet,pelvis}=legs(body,1,0,0,0,run);
    const contact=footfall(stride,speed);
    assert(Number.isInteger(contact));
    for(const [m,s] of [-1,1].entries()){
      const f=feet[m],target=footTarget(stride,run,s),prev=previous[m];
      const h=.23*cos(f.hip)+.226*cos(f.hip+f.knee);
      const r=.23*sin(f.hip)+.226*sin(f.hip+f.knee);
      close(h,.456+pelvis-f.lift);
      close(r,f.reach);
      close(f.hip+f.knee+f.ankle,f.roll);
      const pos=step*stride/Math.PI+r*stature;
      if(prev.stance&&target.stance)close(prev.pos,pos);
      if(prev.hip!=null)assert(Math.abs(f.hip-prev.hip)<.075,'Discontinuous leg pose');
      if(!prev.stance&&target.stance&&i>0)assert.notEqual(contact,prev.contact,'Missed footstep');
      Object.assign(prev,{pos,contact,stance:target.stance,hip:f.hip});
    }
  }
}
{
  const scale=.224,pose=Array.from({length:15},()=>new T.Matrix4());
  const steer=grip(scale),V=(...args)=>new T.Vector3(...args);
  const axis=V(1,0,0);
  for(let i=-100;i<=100;i++){
    const turn=i/100;
    const body={mode:'boat',steer:turn,lean:.28*turn,heading:i*.1,forward:1,x:-3,y:.118,z:19,speed:2.9};
    const w=body.swell=floatOnSea(body.x,body.z,i,body.heading,.574,.238,body.speed);
    assert(Math.abs(w.heave-seaHeight(body.x,body.z,i))<.041);
    assert(Math.abs(w.pitch)<.19&&Math.abs(w.roll)<.19);
    const helm=aboard(body,0,helmHeight,helmDepth);
    const seat=aboard(body,0,pilotSeat,0);
    const relative=helm.sub(seat).applyQuaternion(new T.Quaternion().setFromEuler(attitude(body)).invert());
    close(relative.distanceTo(V(0,helmHeight-pilotSeat,helmDepth)),0);
    close(dialAngles(body,body.speed)[2],body.heading);
    pose[1].makeTranslation(0,.497,0).multiply(new T.Matrix4().makeRotationFromEuler(
      new T.Euler(-.127,0,-body.lean*.27))).multiply(new T.Matrix4().makeTranslation(0,-.503,0));
    for(const s of [-1,1]){
      const a=s<0?3:9;
      steer(pose,body,a,s);
      const joint=V(.131*s,.419,-.017);
      close(joint.clone().applyMatrix4(pose[a+1]).distanceTo(joint.applyMatrix4(pose[a+2])),0);
      const hand=V(.131*s,.383,-.017).applyMatrix4(pose[a+2]).multiplyScalar(scale);
      hand.sub(relative).applyAxisAngle(axis,-helmTilt);
      close(Math.hypot(hand.x,hand.y),rim+.0036,.0001);
    }
  }
}
{
  const uniforms={...solarUniforms(),sunsetSun:{value:new T.Vector3()},moonDirection:{value:new T.Vector3()},night:{},nightfall:{}};
  resetSky(uniforms);
  const sun=uniforms.sunsetSun.value.clone(),moon=uniforms.moonDirection.value.clone();
  for(const bad of ['cycle-2400','time-2060','time-100','midnight','cycle-','__proto__'])assert.equal(readTime(bad),null);
  const running=readTime('cycle-0000');
  let previous=1;
  for(let t=0;t<1440;t++){
    assert.equal(running.minute,t);
    assert.equal(readTime(timeLink(t,false)).minute,t);
    advanceSky(running,0,uniforms);
    if(t===0)close(uniforms.moonDirection.value.distanceTo(moon),0);
    if(t===1080)close(uniforms.sunsetSun.value.distanceTo(sun),0);
    assert(Math.abs(previous-uniforms.night.value)<.025,'Daylight jump');
    previous=uniforms.night.value;
    assert(uniforms.night.value>=uniforms.nightfall.value);
    close(uniforms.moonDirection.value.length(),1);
    close(uniforms.sunsetSun.value.length(),1);
    close(uniforms.sunKey.value.distanceTo(uniforms.sunsetSun.value),0);
    assert.equal(uniforms.clockSky.value,1);
    advanceSky(running,.25,uniforms);
  }
  assert.equal(running.minute,0);
  const paused=readTime('time-1830');
  advanceSky(paused,150,uniforms);
  assert.equal(paused.minute,1110);
  assert.equal(lightAt(0).nearest,'blue');
  assert.equal(lightAt(720).nearest,'day');
  assert.equal(lightAt(1080).nearest,'gold');
  resetSky(uniforms);
  assert.equal(uniforms.clockSky.value,0);
  close(uniforms.sunKey.value.distanceTo(solarUniforms().sunKey.value),0);
}
const pad={axes:[-.079,.1,.03,-.045],buttons:Array.from({length:16},()=>({value:0,pressed:false}))};
assert.equal(sticks(pad,false),null,'Idle stick drift');
pad.axes=[1,-1,-1,0];
const analog=sticks(pad,false);
close(Math.hypot(analog.x,analog.z),1);close(analog.yaw,1);
pad.buttons[6].value=.8;close(sticks(pad,true).z,-.8);
pad.buttons[6].value=0;pad.buttons[7].value=1;assert(sticks(pad,false).sprint);
assert.throws(()=>terrain(new ArrayBuffer(10)));
assert(!field.valid(0,23));
for(const [i,v] of stages.entries()){
  const p=startingSpot(i);
  const a=eyes(i,p);
  close(a.y,v.y+(i?.01:.013+rake(p.x,p.z))+.2075);
  assert.deepEqual(lowerGaze({...a},-.32,v.angle,0),a);
  const down=lowerGaze({...a},1.396,v.angle,0);
  assert(gap(down,a)>.015&&gap(down,a)<.017&&a.y-down.y>.012);
  close((a.x-down.x)*cos(v.angle)-(a.z-down.z)*sin(v.angle),0);
  assert.deepEqual(lowerGaze({...a},1.396,v.angle,runSpeed,{top:()=>a.y+1}),a);
  walk(i,p,v.angle,0,.5,2.5);
  close(p.speed,.2);
  close(p.stride,.5*Math.PI/stepLength(0));
  close(cos(p.heading-v.angle),1);
  const b=eyes(i,p);
  close(a.x-b.x,.5*sin(v.angle));
  close(a.z-b.z,.5*cos(v.angle));
  walk(i,p,v.angle+Math.PI,0,.5);
  close(cos(p.heading-v.angle),-1);
  close(gap(a,eyes(i,p)),0);
  walk(i,p,v.angle,0,35);
  close(p.z,i?2.12:2.48);
  const stop=p.stride;
  walk(i,p,v.angle,0,.05,.25);
  close(p.speed,0);close(p.stride,stop);
  assert.deepEqual(eyes(i,p,true),eyes(i,p));
  walk(i,p,v.angle,2,0,10);
  close(sin(p.heading-v.angle),-1);
  if(i===0)assert(p.x<=.823,'Passed through staircase');
  walk(i,p,v.angle,0,-35);
  close(p.z,i?3.84:12.83);
  assert(eyes(i,p).y>=a.y);
}
for(const a of stairs){
  const p={x:a.x,z:a.z};
  const dx=a.len*sin(a.angle),dz=a.len*cos(a.angle);
  close(field.advance(p,dx,dz),a.len);
  close(field.floor(p.x,p.z),a.y-a.h,.012);
  close(field.advance(p,-dx,-dz),a.len);
  close(gap(p,a),0);
  const stride=Math.PI*.5;
  // On each real tread, the leg under the pelvis is in stance.
  for(let i=1;i<a.n-1;i++){
    const x=a.x+dx*(i+.63)/a.n,z=a.z+dz*(i+.63)/a.n,y=field.floor(x,z);
    const body={field,x,y,z,heading:a.angle,stride,air:0};
    const {feet}=legs(body,1,0,0,0,0);
    close(y+feet[1].lift*stature,a.y-(i-.02)*a.h/a.n,.00001);
  }
}
// Enter from a shared link, dance, change cameras and restore each
// selection with the same outfit and stamps, including shared rigs.
const wardrobe=new Journey(field,undefined,{outfit:2,seen:[stops[0].id]});
for(const role of leads){
  assert.equal(playing('play-'+role.id),role);
  assert.equal(atGate(role.id),role);
  assert(wardrobe.travel({type:role.id,play:true}));
  assert.equal(wardrobe.lead,role);
  assert(wardrobe.viewpoint(1.6).hero);
  wardrobe.perspective();
  wardrobe.groove();step(wardrobe,.34);
  assert(wardrobe.first&&wardrobe.dancing);
  const saved=new Journey(field,undefined,wardrobe.data);
  assert.equal(saved.lead,role);
  assert.equal(saved.outfit,2);
  assert(saved.seen.has(stops[0].id));
  wardrobe.perspective();
}
wardrobe.character(null);
assert.equal(new Journey(field,undefined,wardrobe.data).lead,null);
const events=[];
const player=new Journey(field,event=>events.push(event));
const initial={x:player.x,z:player.z};
const run=hz=>{
  player.reset();player.move(0,1,true);step(player,1,hz);
  assert(field.valid(player.x,player.z));
  return gap(initial,player);
};
const fast=run(30);
close(fast,run(120),.004);
assert(fast>.56&&fast<.642);
player.reset();player.move(0,1);step(player,1);
assert(gap(initial,player)<fast*.41);
player.stop();player.groove();step(player,.25);
assert(player.dancing&&player.dance>.81);
assert(player.jump());
step(player,.286);
assert(!player.dancing&&!player.jump()&&player.air>.05);
step(player,.51);assert.equal(player.air,0);
player.perspective();assert(player.first);
const gaze=player.viewpoint(1.5);
close(gap(gaze,player),.018);
player.rotate(30,100);
assert(player.pitch<Math.PI/2&&!player.viewpoint(.46).hero);
const feet=player.viewpoint(.46);
assert(feet.y<gaze.y&&gap(feet,player)>.032&&feet.tilt>1.38);
player.perspective();assert(!player.first);

assert.equal(new Set(stops.map(s=>s.id)).size,16);
for(const s of stops){
  assert(player.travel(s),s.name);
  assert.equal(player.near,s,s.name);
  assert(player.prompt&&field.valid(player.x,player.z));
  assert.equal(player.island,islandOf(s));
  const location={x:player.x,z:player.z};
  assert(player.use(),s.name);
  step(player,.18);
  for(const aspect of [.46,1,1.6,2.7]){
    const pose=player.viewpoint(aspect);
    assert([pose.x,pose.z,pose.y,pose.yaw,pose.fov,pose.tilt].every(Number.isFinite));
  }
  if(s.type==='boat'){
    assert(water(player.x,player.z),s.name);
    assert.equal(player.near,s);
    assert.equal(player.mode,'boat');
    const p=ports[s.port];
    const hull={x:p.bx,z:p.bz};
    sailing(hull,-sin(p.angle)*3,-cos(p.angle)*3);
    assert(water(hull.x,hull.z)&&gap(player,hull)<.63,'Hull went through '+s.name);
    assert(player.use()&&player.walking);
  }else if(player.seated){
    assert(player.first&&!player.jump());
    if(s.type==='wheel'){
      const height=player.y;
      step(player,17);
      assert(player.y>height+5);
      player.perspective();
    }else if(s.type==='beach'){
      const eye=player.viewpoint(1.6);
      assert(eye.y>player.y&&gap(eye,player)<.079);
      player.perspective();
      assert(!player.first&&gap(player,player.viewpoint(1.6))>.32);
      for(const aspect of [.45,1.6])for(const zoom of [.68,1.58])for(let deg=0;deg<360;deg+=3){
        player.zoom=zoom;
        player.yaw=deg*Math.PI/180;
        player.pitch=-.6;
        const camera=player.viewpoint(aspect);
        assert(camera.y>player.y+.081,'Hammock camera below fabric');
        for(const side of [-1,1]){
          const palm={x:player.x+side*.436,z:player.z};
          assert(gap(palm,camera)>.13,'Hammock camera inside palm');
        }
      }
      player.zoom=1;
      player.perspective();
      close(gap(eye,player.viewpoint(1.6)),0);
    }
    assert(player.use()&&player.walking&&!player.first);
    close(gap(location,player),0);
  }else if(s.type==='fountain')assert(player.show>15);
}
assert.equal(events.filter(e=>e.finish).length,1);
assert.equal(events.filter(e=>e.type==='concert').length,5);
assert.equal(player.outfit,4);
assert(new Journey(field,undefined,player.data).complete);
const bad=new Journey(field,undefined,{seen:['unknown'],outfit:4,best:-5});
assert(!bad.complete&&bad.outfit<4&&!bad.best);

// Every stop has a route from the entrance, from both offshore islands
// and from a boat. The first leg can end at a transfer pier.
const guide=directions(field);
for(const start of ['gate','light','sunset','boat']){
  if(start==='gate')player.reset();
  else if(start==='boat'){player.travel(at('port0'));player.use()}
  else player.travel(at(start));
  for(const goal of stops){
    const path=guide(player,goal),note=start+' to '+goal.name;
    assert(path&&Number.isFinite(path.length)&&path.length>=0,note);
    assert(path.gate===goal||path.gate.type==='boat',note);
    if(player.walking&&islandOf(goal)===player.island)assert.equal(path.gate,goal,note);
    for(const [x,z] of path.dots)assert(player.walking?field.valid(x,z):water(x,z),note);
    if(!player.walking){
      const p=ports[path.gate.port],[x,z]=path.dots.at(-1);
      assert(Math.hypot(p.bx-x,p.bz-z)<1.38,note);
    }
  }
}
{
  // The route on a jet ski follows water, including after a transfer.
  const ski={mode:'ride',ride:{spec:{sea:true}},x:player.x,z:player.z,island:0};
  const buoy={id:'buoy',type:'mark',range:1.3,sea:true,x:line.x,z:line.z};
  const shore={mode:'walk',island:0,x:-.44,z:11.53};
  const pier=guide(shore,buoy);
  assert(pier.transfer&&pier.gate.type==='boat');
  const path=guide(ski,buoy);
  assert(!path.transfer&&path.gate===buoy);
  assert(path.dots.every(([x,z])=>water(x,z)));
  const next={...buoy,x:gates[0].x,z:gates[0].z};
  assert.equal(guide(ski,next).gate,next,'Reused ID with a new position');
  const landing=at('port0');
  assert(!guide(ski,landing).transfer);
  assert(guide(ski,{...landing,type:'mark'}).transfer,'A land goal at a pier still needs a transfer');
  const narrow={...buoy,range:.00001};
  assert(guide(ski,buoy));
  assert.equal(guide(ski,narrow),null,'A smaller interaction range must recheck reachable cells');
  assert(guide(ski,at('sunset')).transfer);
  // The rim marker stays on a long segment after a bend.
  const p=routeEdge({x:2,z:3},[[2,3],[2,6],[22,6]],5);
  close(p.x,6);close(p.z,6);
}
for(const [i,g] of gates.entries()){
  const from=i?gates[i-1]:line;
  for(let t=0;t<=100;t++){
    const x=from.x+(g.x-from.x)*t/100,z=from.z+(g.z-from.z)*t/100;
    assert(water(x,z,.46),'Obstructed leg '+i);
  }
  for(const s of [-1,1])assert(water(g.x+s*g.cos*g.half,g.z-s*g.sin*g.half,.28),'Blocked buoy '+i);
}
assert.equal(clock(68.415),'1:08.41');
player.jump();
player.race();
assert.equal(player.up,0);assert.equal(player.air,0);
step(player,1);
assert.equal(player.trial.time,0);
assert(player.use()&&!player.trial&&!player.best);
// Use the same steering inertia, throttle and collision checks as a human
// driver. No teleporting to checkpoints or injecting speed.
function lap(boost){
  player.race();
  for(let n=0;n<7800&&player.trial;n++){
    const g=gates[player.trial.index];
    const f=Math.atan2(player.x-g.x,player.z-g.z)-player.heading;
    const err=Math.atan2(sin(f),cos(f));
    player.move(clamp(-4.3*err+player.steer*.36,-1,1),1,boost);
    player.update(1/60);
  }
  assert(!player.trial&&gap(player,line)<1.1);
  assert.equal(events.at(-1).type,'finish');
  return events.at(-1).record;
}
assert(lap(true));
const best=player.best;
assert(best>45&&best<65);
assert(!lap(false));
assert(player.wash.length>25&&player.wash.every(p=>Number.isFinite(p.x+p.z+p.power)));
player.stop();step(player,6);
assert(!player.wash.length,'Old wake remained after stopping');
assert.equal(new Journey(field,undefined,player.data).best,best);
assert.equal(player.best,best);
player.race();player.travel(at('grove'));assert(!player.trial);
console.log('Passed 5 attendee cameras, island movement, 16 stops, 64 routes, 23 gates and two timed laps.');
