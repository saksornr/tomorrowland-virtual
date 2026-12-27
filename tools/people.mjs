// Inspect the shipping cast, movement and local crowd simulation. This
// does not need a canvas and exercises the same typed arrays as WebGL.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {T,PI,TAU,sides} from '../dist/model.js';
import {decodePeople,participant} from '../dist/ensemble.js';
import {react} from '../dist/acting.js';
import {accessories} from '../dist/accessories.js';
import {dre,toni} from '../dist/cj.js';
import {leads} from '../dist/leads.js';
import {foldingFan} from '../dist/details.js';
import {faces} from '../dist/faces.js';
import {perform,sampleClip,danceClock} from '../dist/choreography.js';
import {transport} from '../dist/radio.js';
import {footTarget} from '../dist/gait.js';
import {turnYaw,turnFoot,plant,yieldStep,slopeFeet} from '../dist/footwork.js';
import {rake} from '../dist/geography.js';
import {stages} from '../dist/data.js';
import {solve} from '../dist/skeleton.js';
import {handFrame} from '../dist/palms.js';
import {audience,crowdDetail} from '../dist/crowd.js';
import {castLayer,castShadows} from '../dist/castlight.js';
import {worldUniforms} from '../dist/lighting.js';
import {startingSpot,eyes} from '../dist/attendee.js';
import {passages,walkingStep,walkDistance} from '../dist/passages.js';
import {terrain} from '../dist/terrain.js';
import {checkSteps} from './steps.mjs';

const read=key=>readFileSync(new URL('../dist/assets/'+key,import.meta.url));
const unpack=key=>Uint8Array.from(gunzipSync(read(key))).buffer;
const close=(a,b,tolerance=1.e-5)=>assert(Math.abs(a-b)<tolerance,`${a} differs from ${b}`);
const data=unpack('people.bin'),actors=decodePeople(data);
assert.equal(actors.length,10);
for(const {id} of leads)assert(read(id+'-portrait.webp').length>20000);
assert.throws(()=>decodePeople(data.slice(0,-8)),/Incomplete/);
for(const key of ['faces','faces2','mali','cj','visitors','prints','prints-woven','monitors'])assert(read(key+'.webp').length>65536);
assert.equal(new Set(faces.map(f=>f.eye.join(','))).size,37);
assert.equal(new Set(faces.map(f=>f.build)).size,10);
// The parallel runner covers this in separate processes.
if(!process.env.CORE_ONLY)checkSteps(terrain(unpack('island.walk')),actors);

function geometry(g){
  const {position,bone,chart,strength}=g.attributes;
  const n=position.count;
  assert(chart.count===n&&bone.count===n&&n>50);
  assert(g.index.count%3===0&&g.index.array.every(i=>i<n));
  assert(position.array.every(Number.isFinite)&&chart.array.every(Number.isFinite));
  for(let i=0;i<n;i++){
    assert(bone.getX(i)<19&&bone.getY(i)<19&&bone.getZ(i)<19);
    if(strength)close(strength.getX(i)+strength.getY(i)+strength.getZ(i),1,.0041);
  }
}
const actor=participant({});
for(const person of actors){
  const [fine,regular,back]=person.shapes.map(get=>get());
  const wrist=new T.Vector3(...person.joints.hand).applyMatrix4(handFrame(person));
  close(wrist.length(),0);
  const {chart}=fine.attributes;
  let web=0,nails=0;
  for(let v=0;v<chart.count;v++)if(chart.getX(v)===0){
    const influence=chart.getZ(v);
    if(influence<-.001&&influence>-.999)web++;
    if(influence<-1.5||influence>.5)nails++;
  }
  assert(web>4&&nails>30);
  assert(fine.index.count>regular.index.count*2);
  geometry(back);
  assert(back.index.count<regular.index.count*.25);
  for(const g of [fine,regular]){
    geometry(g);
    const {chart,grin,voice,blink,position,normal}=g.attributes;
    const boundary=new Map();
    let seam=0,eyes=0,smiles=0,curls=0,collar=0;
    for(let i=0;i<position.count;i++){
      const kind=chart.getX(i),y=position.getY(i);
      if(y>.841&&y<.857&&(kind===0||kind===1)){
        const key=new T.Vector3().fromBufferAttribute(position,i).toArray().join(',');
        const n=new T.Vector3().fromBufferAttribute(normal,i);
        if(boundary.has(key)){assert(n.equals(boundary.get(key)));seam++}
        else boundary.set(key,n);
      }
      if(person.cut===9&&kind===9&&Math.abs(position.getX(i))<.065&&y>.79&&y<.837){
        // The inner collar is sewn to the clavicle. With only three
        // slots an arm weight displaces the neck and kinks this edge.
        const {bone,strength}=g.attributes;
        for(const coord of ['getX','getY','getZ']){
          if([6,13].includes(bone[coord](i)))assert(strength[coord](i)<.04);
        }
        collar++;
      }
      if(kind===4&&blink.getY(i))eyes++;
      if(kind===1&&grin.getX(i)&&voice.getY(i))smiles++;
      if(kind===0&&grin.getZ(i))curls++;
    }
    assert(seam>20&&eyes>20&&smiles>30&&curls>120);
    if(person.cut===9)assert(collar>48);
    assert.equal(g,person.shapes[Number(g===regular)]());
  }
}
const fan=foldingFan(actors[8]);
geometry(fan);
assert(fan.attributes.bone.array.every(b=>b===15));
for(const f of faces){
  const person=actors[f.build];
  actor.select(person,f.index,f.index%2,[0,1,2,3,4,5,6,7,8,9][f.index%10],false,f.index*.133,f.index%6);
  actor.record(person,f.index%3===0?0:-1);
  for(const mesh of actor.mesh.children)if(mesh.visible)geometry(mesh.geometry);
  const {along,chart}=actor.trim.geometry.attributes;
  const tangent=new T.Vector3();
  assert(along.normalized&&along.count===chart.count);
  for(let v=0;v<along.count;v++){
    if(chart.getX(v)===17||person.cut===9)close(tangent.fromBufferAttribute(along,v).length(),1,.009);
  }
}
// Check both the close-up rig and the simplified shadow/crowd mesh.
// Reselecting a standard guest with the same body must remove the prop.
for(const guest of [dre,toni]){
  const person=actors[guest.build];
  assert.equal(guest.build,faces[guest.face].build);
  for(const lod of [0,1]){
    const prop=accessories(person,lod,guest.accessory);
    geometry(prop);
    actor.select(person,guest.face,lod,guest.hair,false,guest.seed,guest.accessory);
    assert(actor.mesh.children.some(part=>part.visible&&part.geometry===prop));
    const {position,bone,chart}=prop.attributes;
    const parts=new Set();
    let left=0,right=0,nape=0;
    for(let i=0;i<position.count;i++){
      if(bone.getX(i)!==2)continue;
      parts.add(chart.getX(i));
      const x=position.getX(i),y=position.getY(i);
      assert(y>.62&&y<.88&&Math.abs(x)<.105);
      if(Math.abs(x)<.01&&y>.827&&position.getZ(i)>.029)nape++;
      if(x<-.025)left++;
      if(x>.025)right++;
    }
    assert(left>40&&right>40&&nape>0&&parts.has(22)&&parts.has(37));
    assert.equal(parts.has(52),guest===toni); // woven shoulder straps
    assert.equal(parts.has(53),guest===toni); // glass lens
    actor.select(person,guest.face,lod,guest.hair);
    assert(!actor.mesh.children.some(part=>part.geometry===prop));
  }
}
// The film back follows the finder. The wrists meet the sides of the
// camera without changing the arm lengths. A reused rig releases it.
{
  const person=actors[toni.build];
  actor.source={featured:toni};
  actor.select(person,toni.face,0,toni.hair,false,toni.seed,toni.accessory);
  actor.record(person,-1);
  let last=0;
  for(let n=0;n<141;n++){
    const age=n/60,args={seed:toni.seed,street:true,time:age,walk:0,beats:age*2,
      step:.417,join:0,look:.039,tilt:.073,notice:.9};
    perform(actor,person,actors.curves,args,true);
    react(actor,args,{weight:1,dance:0,hands:0,time:age,pivot:1,turn:0,
      reply:{key:'portrait',age,duration:2.7,active:true}});
    solve(actor,person,actor.posture);
    const d=actor.cameraLift;
    assert(d.w>=last&&d.w<=1&&d.w-last<.036);
    last=d.w;
    if(age>.58)for(const [m,sign] of sides.entries()){
      const limb=person.bind.sides[m],j=actor.joints;
      const shoulder=limb.shoulder.clone().applyMatrix4(j[5+7*m]);
      const elbow=limb.elbow.clone().applyMatrix4(j[6+7*m]);
      const wrist=limb.wrist.clone().applyMatrix4(j[8+7*m]);
      close(shoulder.distanceTo(elbow),limb.arm);
      close(elbow.distanceTo(wrist),limb.forearm);
      const goal=sign<0?new T.Vector3(-.058,.668,person.cameraBack+.007-.005*d.w):
        new T.Vector3(.052,.647,person.cameraBack+.013);
      goal.add(d).applyMatrix4(j[2]);
      close(wrist.distanceTo(goal),0);
    }
    if(age>1.4){
      const finder=new T.Vector3(d.x,.691+d.y,person.cameraBack+d.z).applyMatrix4(actor.joints[2]);
      const goal=new T.Vector3(.002,.913,-.089).applyMatrix4(actor.joints[4]);
      close(finder.distanceTo(goal),0);
    }
  }
  actor.source=null;
  perform(actor,person,actors.curves,{seed:.143,time:4.1,beats:8,street:true});
  assert.equal(actor.cameraLift.length(),0);
}
actor.record(actors[0],-1);

// Every walk loop crosses the wrap and changes speed. A shoe in stance
// must cancel the root's forward displacement regardless of stature.
for(let i=0;i<10;i++){
  const sample=t=>sampleClip(new Float32Array(31),actors.curves,i,t);
  assert.deepEqual(sample(.132),sample(-.868));
  const a=sample(.99999),b=sample(.00001);
  assert(a.every((v,j)=>Math.abs(v-b[j])<.005));
}
let holds=0,lifts=0;
for(const person of actors){
  const seed=person.cut*.173+.181,step=walkingStep(seed%1);
  for(const walk of [1,0]){
    const last=[null,null];
    for(let frame=0;frame<360;frame++){
      const time=frame/60,stride=time*5.53-TAU;
      perform(actor,person,actors.curves,{time,beats:time*124/60,seed,walk,street:!!walk,step,stride,lift:3});
      for(const [i,side] of sides.entries()){
        const {ankle,roll}=actor.posture.sides[i];
        const pos=ankle.clone();
        const contact=walk?footTarget(stride,0,side).stance:
          Math.abs(roll)<1.e-7&&Math.abs(ankle.y-person.joints.ankle[1])<1.e-6;
        if(walk)pos.z-=step*stride/PI;
        if(contact&&last[i]){
          close(last[i].x,pos.x);
          close(last[i].z,pos.z);
          holds++;
        }
        if(ankle.y>person.joints.ankle[1]+.014)lifts++;
        last[i]=contact?pos:null;
      }
    }
  }
}
assert(holds>4500&&lifts>1100);
for(const t of [.04,.11,.31,.531,1,2.7,2.85,2.96])close(walkDistance(t,3)+walkDistance(3-t,3),3-.531);

// Pivot both ways on a non-uniform scale. Check the actual landing in
// world coordinates, including orientation, and the five heel events.
let turns=0;
for(const person of actors)for(const direction of sides){
  const seed=person.cut*.372+.18;
  actor.history={};
  actor.mesh.scale.set(.209,.221,.216);
  actor.mesh.position.set(.45,.91,.68);
  const last=[null,null];
  let changes=0,heel=0;
  for(let n=0;n<=90;n++){
    const phase=direction*n/90;
    const args={walk:0,street:true,seed,time:n/60};
    actor.mesh.rotation.y=turnYaw(phase);
    actor.mesh.updateMatrixWorld();
    perform(actor,person,actors.curves,args,true);
    plant(actor,null,args,phase);
    solve(actor,person,actor.posture,actor.history,args.time);
    const step=turnFoot(phase);
    if(heel*step<0)changes++;
    heel=step;
    const feet=actor.posture.sides;
    assert(feet.every(f=>Number.isFinite(f.ankle.y)));
    assert(feet[0].ankle.distanceTo(feet[1].ankle)>.064);
    for(let m=0;m<2;m++){
      const f=feet[m];
      const standing=Math.abs(f.roll)<1.e-8;
      const at=f.ankle.clone().applyMatrix4(actor.mesh.matrixWorld);
      const yaw=f.heading+actor.mesh.rotation.y;
      if(standing&&last[m]){
        close(last[m].at.distanceTo(at),0);
        close(last[m].yaw,yaw);
      }
      last[m]=standing?{at,yaw}:null;
    }
  }
  assert.equal(changes,5);
  turns++;
}

// On the beat, even when the torso twists, opposite wrists converge
// within palm width and separate again over the following half beat.
for(const person of actors){
  for(const [seed,beats,high] of [[.29,9.07560144560527,0],[.57,15.08781213973661,1]]){
    const distance=offset=>{
      perform(actor,person,actors.curves,{seed,beats:beats+offset,time:2.4});
      const {posture,joints}=actor;
      close(posture.clap,1);close(posture.high,high);
      const [a,b]=sides.map((s,i)=>{
        const [x,y,z]=person.joints.hand;
        return new T.Vector3(s*x,y,z).applyMatrix4(joints[i?15:8]);
      });
      return a.distanceTo(b);
    };
    close(distance(0),.0276,.002);
    assert(distance(.5)>.24);
  }
}

// A seek in the radio or a loop boundary may cut the lights but the
// dancers should maintain their momentum and reconnect with the beat.
{
  const clock=worldUniforms();
  clock.playing.value=1;
  let last;
  for(let i=0;i<360;i++){
    clock.t.value=i/60;
    clock.phase.value=(158+i*124/3600)%160+(i<135?0:20.35);
    clock.energy.value=Number(i>=135);
    const current=danceClock(clock);
    if(i){
      assert(current.beats>last.beats&&current.beats-last.beats<.043);
      assert(Math.abs(current.energy-last.energy)<.1);
    }
    last={...current};
  }
  close(last.phase-last.beats,Math.round(last.phase-last.beats));
  clock.motion.value=0;
  close(danceClock(clock).beats,clock.phase.value);
}

// Two approaching walkers and a stationary group on the actual plaza.
// Feet and all seven vertices of each contact shadow move together.
{
  const field=terrain(unpack('island.walk'));
  const rows=[[-.19,8.97,-PI*.5,.83],[.19,8.968,PI*.5,.72],[.09,8.88,0,.1],[-.07,9.036,0,.2]];
  const street=new Float32Array(rows.length*36);
  const dots=new T.BufferAttribute(new Float32Array(rows.length*21),3);
  for(const [i,[x,z,angle,seed]] of rows.entries()){
    assert(field.valid(x,z));
    const k=i*36;
    street.set([x,field.floor(x,z)+.0006,z,.22,Math.cos(angle),Math.sin(angle),1,1],k);
    street.set([seed,1.74+i*.418],k+18);
    for(let j=0;j<7;j++)dots.setXYZ(7*i+j,x,0,z);
  }
  const scatter=passages([[],[],[],[],[],street],36,
    Array.from({length:6},()=>({geometry:{attributes:{position:dots}}})),field);
  const owner={mode:'walk',x:.02,z:8.523,y:field.floor(.02,8.523)};
  for(let f=0;f<303;f++){
    scatter(owner,owner,false,f/60);
    for(let i=0;i<rows.length;i++){
      const k=i*36,x=street[k],z=street[k+2];
      assert(field.valid(x,z,street[k+1]));
      close(dots.getX(i*7),x,.0001);close(dots.getZ(i*7+6),z,.0001);
      for(let j=0;j<i;j++)assert(Math.hypot(x-street[j*36],z-street[j*36+2])>.075);
    }
  }
  assert(street[0]>street[36]);
  scatter(null,owner,true,0);
  for(const [i,[x,z]] of rows.entries()){
    close(street[i*36],x);close(street[i*36+2],z);
  }
}

// On the diagonal path to Lantern Row, the blocked corner is much shorter
// than the spacing between turn points. Keep even the in-between poses
// clear of the obstacle without taking the walker off the path.
{
  const field=terrain(unpack('island.walk'));
  const street=new Float32Array(36),dots=new T.BufferAttribute(new Float32Array(21),3);
  const x=3.589775,z=6.141371;
  street.set([x,field.floor(x,z)+.0006,z,.23,-.820448,.571722,.79,1]);
  street.set([.74548,2.06627],18);
  const move=passages([[],[],[],[],[],street],36,
    Array.from({length:6},()=>({geometry:{attributes:{position:dots}}})),field);
  const owner={mode:'walk',x:4.23,z:4.962,y:field.floor(4.23,4.962)};
  let near=z,far=z;
  for(let f=0;f<1380;f++){
    move(owner,owner,false,f/60);
    assert(field.valid(street[0],street[2],street[1]));
    near=Math.min(near,street[2]);
    far=Math.max(far,street[2]);
  }
  assert(z-near>.6&&far-z>.04);
}

// Walk straight at a guest, then reverse through the same row on the
// MainStage slope. No one can teleport back at the edge of the group.
// Check the horizontal support foot and the floor below both shoes.
for(const fps of [24,60]){
  const stage=stages[0],floor=(x,z)=>stage.y+.013+rake(x,z-stage.z);
  const lawn=new Float32Array(9*9*36),dots=new T.BufferAttribute(new Float32Array(9*9*21),3);
  const owner={x:0,z:stage.z+9.15};
  for(let i=0;i<81;i++){
    const x=(i%9-4)*.109,z=stage.z+9.42+Math.floor(i/9)*.103;
    lawn.set([x,floor(x,z),z,.22,1,0],i*36);
    for(let j=0;j<7;j++)dots.setXYZ(i*7+j,x,floor(x,z)+.004,z);
  }
  const move=passages([[],[],[],[],[],[],lawn],36,
    Array.from({length:7},(_,i)=>({geometry:{attributes:{position:i===6?dots:dots.clone()}}})));
  const guest=participant({}),k=40*36;
  guest.mesh.scale.setScalar(.22);guest.history={};
  let slip=0,contacts=0,from=[],aside=0;
  const prev=lawn.slice();
  for(let f=0;f<=14*fps;f++){
    const time=f/fps;
    owner.z=stage.z+9.15+.208*Math.max(0,6-Math.abs(6-time));
    owner.y=floor(owner.x,owner.z)+.2075;
    move(owner,owner,true,time);
    for(let j=0;j<lawn.length;j+=36){
      const x=lawn[j],z=lawn[j+2];
      close(lawn[j+1],floor(x,z),.00002);
      assert(Math.hypot(x-owner.x,z-owner.z)>.165);
      if(f)assert(Math.hypot(x-prev[j],z-prev[j+2])*fps<.356);
    }
    prev.set(lawn);
    assert.equal(dots.updateRanges.length,1);
    const pos=guest.mesh.position.fromArray(lawn,k);
    aside=Math.max(aside,Math.abs(pos.x));
    const args={seed:2.438,time,beats:124*time/60,energy:.72};
    perform(guest,actors[3],actors.curves,args,true);
    yieldStep(guest,args,1,0);
    slopeFeet(guest,stage,1,0);
    from=guest.posture.sides.map(({ankle},i)=>{
      const foot=ankle.clone().multiplyScalar(.22).add(pos);
      const height=foot.y-floor(foot.x,foot.z);
      assert(height>-.0001);
      if(height>.00038)return null;
      if(from[i]){
        slip+=Math.hypot(foot.x-from[i].x,foot.z-from[i].z)*fps*8;
        contacts++;
      }
      return foot;
    });
    solve(guest,actors[3],guest.posture,guest.history,time);
  }
  assert(aside>.162&&contacts>fps*6&&slip/contacts<.1);
  assert.equal(guest.history.shuffle.index,-1);
}

// Draw once, then keep the eye camera completely still while the music,
// expressions, wrist positions, phone grips and a guest-led wave advance.
const scene=new T.Scene(),u=worldUniforms();
u.monitors={value:true};u.pixels.value=529;u.motion.value=1;
const draw=audience(scene,{at:()=>[0,0,0]},u,null,[]);
const spot=startingSpot(0),camera=new T.PerspectiveCamera(69,1.61,.01,92);
const point=eyes(0,spot);
camera.position.copy(point);camera.rotation.y=PI;camera.updateMatrixWorld(true);
const total=()=>scene.children.reduce((n,m)=>n+(m.visible?m.geometry?.instanceCount||0:0),0);
draw(camera,1,true,spot);
const baseline=total();
draw.join(actors);
const group=scene.getObjectByName('Nearby festival guests');
const rowGroup=scene.getObjectByName('Festival audience in middle distance');
for(const [tier,max] of [[0,32],[2,73],[1,51]]){
  draw(camera,tier,true,spot);
  const n=group.children.filter(o=>o.visible).length;
  const more=rowGroup.children.reduce((n,m)=>n+m.geometry.instanceCount,0);
  assert(n>24&&n<=max);
  assert(more>5);
  assert.equal(total()+n+more,baseline);
}
const active=group.children.filter(o=>o.visible);
const list=active.map(o=>o.material.uniforms);
assert(new Set(list.slice(0,12).map(o=>o.mouthMap.value.w)).size>=10);
assert(active.some(m=>m.children[2].visible));
const prev=list.map(o=>o.joints.value.map(()=>new T.Quaternion()));
const q=new T.Quaternion();
let worst=0,blinks=0,open=0,high=0;
const events=[],listener={contact:(...args)=>events.push(args)};
u.playing.value=1;
for(let i=0;i<720;i++){
  u.t.value=i/60;
  const music=transport({index:0,active:true,bpm:124,position:12*60/124+u.t.value});
  u.phase.value=music.phase;u.energy.value=music.energy;u.cue.value=music.blue;
  if(i===375)draw.cheer(point,u.t.value);
  draw.animate(camera,listener);
  for(const [j,o] of list.entries()){
    const exp=o.expression.value;
    if(exp.z>.92)blinks++;
    if(exp.y>.36)open++;
    if(o.point.value.length()>.34)high++;
    for(const [k,m] of o.joints.value.entries()){
      q.setFromRotationMatrix(m);
      if(i)worst=Math.max(worst,q.angleTo(prev[j][k]));
      prev[j][k].copy(q);
    }
  }
}
assert(worst<.395,'Abrupt joint change '+worst);
assert(blinks>20&&open>200&&high>50);
assert(events.length>20);
assert(events.some(event=>event[4]>.79)&&events.some(event=>event[4]===0));
// Put the same dancers through a colour and depth pass. Check the
// drawing list, the smaller shadow geometry, the application of the
// animated bounds and recovery from an interrupted pass.
{
  const casters=new Map();
  scene.traverseVisible(m=>{
    if(m.isMesh&&m.layers.isEnabled(castLayer))casters.set(m,{geometry:m.geometry,material:m.material});
  });
  assert(casters.size>3*active.length);
  let current=null,pass=0,compact=0;
  const project=castShadows({
    capabilities:{maxTextureSize:2048},
    getRenderTarget:()=>current,
    setRenderTarget:m=>{current=m},
    render:(stage,lens)=>{
      pass++;
      assert.equal(stage,scene);
      assert.equal(current.depthTexture.compareFunction,T.GreaterEqualCompare);
      assert(current.depthTexture===u.castDepth.value);
      assert(lens.layers.isEnabled(castLayer));
      const frustum=new T.Frustum().setFromProjectionMatrix(u.castMatrix.value);
      for(const [m,saved] of casters){
        assert(m.frustumCulled&&m.boundingSphere.radius>0);
        assert(Number.isFinite(m.boundingSphere.center.lengthSq()));
        if(!frustum.intersectsObject(m)){
          assert.equal(m.material,saved.material);
          assert.equal(m.geometry,saved.geometry);
          continue;
        }
        assert.equal(m.material.colorWrite,false);
        if(m.geometry!==saved.geometry){
          assert(m.geometry.index.count<saved.geometry.index.count);
          compact++;
        }
      }
      if(pass===2)throw Error('Interrupted pass');
    }
  },scene,u);
  assert.equal(u.castDepth.value.compareFunction,T.GreaterEqualCompare);
  u.pov.value=1;
  project(camera,0,null,true);
  assert.equal(pass,0);
  project(camera,1,null,false);
  const first=compact;
  assert(first>0);
  assert.throws(()=>project(camera,0,null,false),/Interrupted pass/);
  project(camera,2,null,false);
  assert.equal(compact,first*2);
  assert.equal(current,null);
  for(const [m,saved] of casters){
    assert.equal(m.material,saved.material);
    assert.equal(m.geometry,saved.geometry);
  }
  u.pov.value=0;
}
for(const [event,pan,d,surface,behind] of events){
  assert.equal(event,'clap');assert(Math.abs(pan)<=1&&d>0&&d<.735&&surface===0);
  assert(behind>=0&&behind<=1);
}
u.motion.value=0;
const heard=events.length;
for(let i=0;i<45;i++){
  u.t.value+=1/60;u.phase.value+=.023;
  draw.animate(camera,listener);
}
assert.equal(events.length,heard);
draw(camera,1,false,null);
assert(!group.visible&&!rowGroup.visible);

// Repeat the same promenade pass looking in the opposite direction.
// Every audible heel strike must happen at the same time and distance.
function pass(yaw){
  const field=terrain(unpack('island.walk'));
  const lens=new T.PerspectiveCamera(66,1.45,.01,91);
  const player={x:-.094,z:1.355,mode:'walk',walking:true};
  player.y=field.floor(player.x,player.z);
  lens.position.set(player.x,player.y+.2075,player.z);lens.rotation.y=yaw;lens.updateMatrixWorld();
  const u=worldUniforms(),scene=new T.Scene(),events=[];
  u.pixels.value=312;
  const draw=audience(scene,{at:()=>[0,0,0]},u,field,[],actors);
  for(let i=0;i<171;i++){
    u.t.value=i/30;u.phase.value=i/24;
    draw(lens,0,false,player);
    draw.animate(lens,{contact(type,pan,d,surface,behind){
      if(type==='step')events.push({i,pan,d,surface,behind});
    }});
  }
  return events;
}
const forward=pass(0),reverse=pass(PI);
assert(forward.length>6);
assert.equal(forward.length,reverse.length);
for(const [i,a] of forward.entries()){
  const b=reverse[i];
  assert.equal(a.i,b.i);assert.equal(a.surface,b.surface);
  close(a.d,b.d);close(a.pan,-b.pan);
  close(a.behind*b.behind,0);
  close(a.pan*a.pan+(a.behind+b.behind)**2,1);
}
// A camera bob at a boundary must not swap the guest's mesh every frame.
for(const [boundary,low,high] of [[14,4,0],[23,0,1],[46,1,2],[101,2,3]]){
  const choose=(scale,last)=>crowdDetail(boundary*scale,last,23,46,101,true,false);
  assert.equal(choose(.99,-1),low);
  assert.equal(choose(1,-1),high);
  for(const start of [low,high]){
    let level=start;
    for(let frame=0;frame<60;frame++)level=choose(1+.05*Math.sin(frame),level);
    assert.equal(level,start);
  }
  assert.equal(choose(1.07,low),high);
  assert.equal(choose(.93,high),low);
}
assert.equal(crowdDetail(200,4,23,46,101,false,false),3);
assert.equal(crowdDetail(200,3,23,46,101,true,true),2);
assert.equal(crowdDetail(8,4,23,46,101,false,false),0);

console.log('Character meshes, facial poses, foot contacts, crossing paths and crowd response passed.',{
  holds,turns,guests:active.length,claps:heard,steps:forward.length,maxDegreesPerFrame:Math.round(worst*1800/PI)/10
});
