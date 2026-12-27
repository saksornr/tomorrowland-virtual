// The camera is a spectator. Test real dialogue and movement on the shipped mesh.
import {assert,createWorld,field,T} from './harness.mjs';
import {jobs} from '../../dist/jobs.js';
import {story as campaign,contracts} from '../../dist/missions.js';
import {Dialogue,readTime} from '../../dist/job-cast.js';
import {deliver} from '../../dist/acting.js';
import {Journey} from '../../dist/journey.js';
import {canMeet} from '../../dist/encounter.js';
import {bark,index} from '../../dist/terrain.js';
import {markets} from '../../dist/geography.js';
import {obstruction,signClearance,veil} from '../../dist/camera-visibility.js';
import {participant} from '../../dist/ensemble.js';
import {stalls} from '../../dist/game-stalls.js';
import {stature} from '../../dist/gait.js';
import {prop,model,metre} from '../../dist/props.js';
import {aidTents} from '../../dist/brawl-tents.js';
import {securityTent} from '../../dist/heat-camp.js';
import {games} from '../../dist/games.js';
import {translate} from '../../dist/gpu/glsl.js';
import {cj,dre,toni} from '../../dist/cj.js';
import {atGate,leads} from '../../dist/leads.js';
import {visitorRig} from '../../dist/visitor.js';
import {bodyShadow,nearbyBases} from '../../dist/grounding.js';
import {Stance} from '../../dist/stances.js';
import {pivots} from '../../dist/brawl-rig.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const finite=p=>assert([p.x,p.y,p.z,p.yaw,p.tilt,p.fov].every(Number.isFinite));
const aspect=16/9;
// A speaker can turn towards another actor without changing the heading
// used by movement. Both feet follow the mesh, including on cached frames.
{
  const {world,journey:j}=createWorld({only:[]}),{U}=world;
  j.reset({x:-1,z:10,yaw:0});
  const renders=[],mesh=new T.Mesh(),pose=Array.from({length:16},()=>new T.Matrix4());
  mesh.scale.setScalar(.224);
  const project=bodyShadow({
    getRenderTarget(){return null},setRenderTarget(){},render(caster){renders.push(caster.rotation.y)}
  },mesh,U,pose);
  U.fx.value=.42;
  project(j,0);
  const planted=U.soles.value.map(sole=>sole.clone());
  project(j,Math.PI/2);
  for(const [i,sole] of U.soles.value.entries()){
    assert(Math.abs(sole.x-planted[i].z)<1e-6&&Math.abs(sole.z+planted[i].x)<1e-6);
  }
  assert.deepEqual(renders,[0],'Lite does not add a shadow pass for a turn in place');
  U.fx.value=.75;
  project(j,Math.PI/2);project(j,Math.PI/2);
  assert.deepEqual(renders,[0,Math.PI/2],'High updates the silhouette once, then reuses it');
  assert.equal(j.heading,0);
}
// Sample the actual caption clock, including a playable character's
// stand-in, punctuation, a rapid skip, a radio call and reduced motion.
{
  const {world,journey:j}=createWorld({only:[]});
  j.character(cj);
  const talk=new Dialogue(world),actor={expression:new T.Vector3(0,0,.43),
    articulation:new T.Vector3(),gaze:new T.Vector2()};
  const text='Blue, or gold?';
  talk.say([['cj','{cj:'+text+'|Red.}'],['me','Gold.']]);
  assert.equal(talk.left,readTime(text));
  assert.equal(talk.delivery.speaker,'dre');
  let peak=0,round=0,rests=0,nod=0;
  while(talk.left>.03){
    talk.update(.02);
    const cue=talk.delivery;
    deliver(actor,cue);
    assert.equal(actor.expression.z,.43,'Blink animation stays independent');
    assert(actor.expression.y>=0&&actor.expression.y<=1);
    peak=Math.max(peak,actor.expression.y);
    round=Math.max(round,actor.articulation.x);
    if(peak>.4&&actor.expression.y<.05)rests++;
    nod=Math.max(nod,cue.nod);
  }
  assert(peak>.4&&round>.5&&rests>2&&nod>.8);
  talk.skip();
  assert.equal(talk.delivery.speaker,'me');
  assert.equal(talk.delivery.open,0);
  talk.clear();
  assert.equal(talk.delivery,null);
  talk.say([['cj',text]],{radio:true});
  assert.equal(talk.delivery,null);
  talk.skip();world.reduced=true;
  talk.say([['cj',text]]);
  const still={...talk.delivery};
  for(let i=0;i<12;i++){
    talk.update(.1);
    assert.deepEqual({...talk.delivery},still);
  }
  world.leave();
}
// The guest under the reticle must never interrupt an existing action.
for(const first of [true,false]){
  const {world,journey:j}=createWorld({only:[]});
  j.first=first;
  assert(canMeet(j));
  for(const [key,value] of Object.entries({
    heat:{stars:1},brawl:{fighting:true},incidents:{active:true},
    soakers:{match:{running:true}},games:{current:{}},jobs:{current:{}}
  })){
    world.byId[key]=value;assert(!canMeet(j),key);delete world.byId[key];
  }
  for(const action of ['attack','block','aim']){
    world.held[action]=true;assert(!canMeet(j));world.held[action]=false;
  }
  assert(canMeet(j));
  world.leave();
}
function scene(setup=()=>{}){
  const ctx=createWorld({only:[jobs]}),{world,journey:j}=ctx;
  j.character(cj);
  j.reset({x:dre.x,z:dre.z+.32,yaw:0});
  const story=world.byId.jobs;
  const original=j.viewpoint(aspect);
  setup(world,j);
  story.offer(j).use();
  return {...ctx,story,talk:story.active.talk,original};
}
// Approach a resident and the first job giver with their face directly
// behind the player's head. No field of view, look or movement input changes.
for(const [x,z,yaw,id] of [[-1.13,11.02,.92,'kit'],[-.979,10.74,.55,'dre']]){
  const {world,journey:j}=createWorld({only:[jobs]});
  const p=atGate(id);
  j.character(cj);
  for(const ratio of [390/844,16/9,844/390]){
    j.reset({x,z,yaw});j.pitch=-.02;
    const start=[j.x,j.z,j.yaw,j.pitch,j.zoom];
    const pose=j.viewpoint(ratio);
    const camera=new T.PerspectiveCamera(pose.fov,ratio,.008,191);
    camera.position.set(pose.x,pose.y,pose.z);
    camera.rotation.set(-pose.tilt,pose.yaw,0,'YXZ');
    camera.updateMatrixWorld();
    const face=new T.Vector3(p.x,field.floor(p.x,p.z)+p.height*.918,p.z).project(camera);
    const crown=new T.Vector3(j.x,j.y+.231,j.z).project(camera);
    assert(face.y>crown.y+.05&&face.y<.7,id+' above the player');
    assert.deepEqual([j.x,j.z,j.yaw,j.pitch,j.zoom],start);
    j.reduced=true;
    world.held.attack=true;
    assert(j.viewpoint(ratio).y<pose.y-.075,'No lift during combat');
    world.held.attack=false;
  }
  world.leave();
}
const exits={
  answer:({run,story})=>{run(10,20);story.choose(0);run(.05)},
  clear:({talk})=>talk.clear(),
  jump:({journey:j})=>j.jump(),
  dance:({journey:j})=>j.groove(),
  zoom:({journey:j})=>j.lens(1.1),
  carry:({story})=>story.active.carry('cable'),
  abandon:({story})=>story.abandon(),
  arrest:({world})=>world.emit('confiscate'),
  busted:({world})=>world.emit('busted'),
  knockout:({world})=>world.emit('down'),
  travel:({journey:j})=>j.travel({type:'fountain'}),
  leave:({world})=>world.leave(),
  turn:({journey:j})=>j.rotate(.21,.1),
  walk:({journey:j})=>j.move(.4,1),
  perspective:({journey:j})=>j.perspective()
};
for(const [reason,exit] of Object.entries(exits)){
  const ctx=scene(),{world}=ctx;
  assert(world.lens.focus,'Frame Dre on the first line');
  assert.deepEqual(Object.keys(world.lens.focus).sort(),['x','y','z']);
  exit(ctx);
  assert.equal(world.lens.focus,null,reason);
  ctx.run(.1);
  assert.equal(world.lens.focus,null,reason+' held');
  world.leave();
}
{
  const {world}=scene();
  world.save();
  const reload=createWorld({only:[jobs],saved:world.saved});
  assert(reload.world.byId.jobs.current);
  assert.equal(reload.world.lens.focus,null);
  reload.world.leave();world.leave();
}

// Pressing Talk in the same frame as letting go of a sprint starts
// dialogue immediately. The shot can wait until the actual stopping point.
for(const fast of [false,true])for(const cancel of [null,'turn','walk','leave','skip']){
  const {world:w,journey:j,run}=createWorld({only:[jobs]});
  j.reset({x:dre.x,z:dre.z+.68});
  j.move(0,1,fast);
  for(let i=0;i<120&&!w.offer?.label.startsWith('Start');i++)run(1/60);
  assert(j.speed>.2&&w.offer?.label.startsWith('Start'));
  j.stop();j.use();
  const mission=w.byId.jobs.active;
  assert(mission.talk.active&&!w.lens.focus);
  if(cancel==='turn')j.rotate(.08,0);
  if(cancel==='walk'){j.move(0,1);j.stop()}
  if(cancel==='leave')w.byId.jobs.abandon();
  if(cancel==='skip')mission.talk.clear();
  run(.6);
  assert.equal(!!w.lens.focus,!cancel,'On release '+cancel);
  if(!cancel){
    assert(Math.hypot(w.conversation.people[0].x-j.x,w.conversation.people[0].z-j.z)<.004);
    assert.equal(j.yaw,0);
  }
  w.leave();
}

// The person who asks stays in the picture while the answers are up. Looking
// away during the briefing is respected, and so is looking away later.
for(const reduced of [false,true])for(const away of ['never','before','after']){
  const ctx=scene(w=>{w.reduced=reduced}),{world,story,talk,journey:j,run}=ctx;
  run(1);
  const held=j.viewpoint(aspect);
  if(away==='before')j.rotate(.2,0);
  talk.skip();talk.skip();run(.1);
  assert(story.current.options?.length===2);
  assert.equal(!!world.lens.focus,away!=='before');
  if(away!=='before')assert(distance(held,j.viewpoint(aspect))<.002,'No jump between the briefing and the question');
  if(away==='after'){j.rotate(.2,0);run(.2);assert.equal(world.lens.focus,null)}
  if(away==='never'){story.choose(0);run(.05);assert.equal(world.lens.focus,null)}
  world.leave();
}

// Both the giver and the restored talk step are usable at the outer rim.
for(const contract of [false,true]){
  const {journey:j,world,events}=createWorld({only:[jobs],saved:{jobs:{done:contract?['sound1']:[]}}});
  j.character(cj);
  const story=world.byId.jobs,id=contract?'sound5':'sound1';
  const {title,at}=story.list().find(d=>d.id===id),yaw=contract?5.35:0;
  story.prefer(title);
  j.reset({x:at.x+.45*Math.sin(yaw),z:at.z+.45*Math.cos(yaw),yaw});
  const offer=story.offer(j);
  assert(offer.distance>.43&&offer.distance<.47);
  assert(offer.label.includes(title));
  j.use();
  assert.equal(story.current.id,id);
  assert.equal(events.filter(e=>e.type==='say').length,1);
  assert(story.active.talk.active&&world.lens.focus);
  world.save();
  const reloaded=createWorld({only:[jobs],saved:world.saved});
  const next=reloaded.world.byId.jobs;
  assert(!next.active.talk.active&&!reloaded.world.lens.focus);
  assert.match(next.offer(reloaded.journey).label,/^Talk to /);
  reloaded.run(.05);reloaded.journey.use();
  assert(next.active.talk.active&&reloaded.world.lens.focus);
  reloaded.world.leave();world.leave();
}
{
  const {world,journey:j,run}=createWorld({only:[jobs]});
  j.character(cj);j.reset({x:-9.6,z:8.6});
  const story=world.byId.jobs;
  assert(story.start('sound1'));
  run(.25);
  assert(!story.active.talk.active&&!world.lens.focus);
  assert.equal(story.current.target.x,dre.x);
  j.reset({x:dre.x,z:dre.z+.45});j.use();
  assert(story.active.talk.active&&world.lens.focus);
  world.leave();
}

// Check projected faces, not just the coordinates of the camera.
function faces(ctx,aspect){
  const p=ctx.journey.viewpoint(aspect);
  finite(p);assert(p.hero);
  const camera=new T.PerspectiveCamera(p.fov,aspect,.005,20);
  camera.position.set(p.x,p.y,p.z);
  camera.rotation.set(-p.tilt,p.yaw,0,'YXZ');
  camera.updateMatrixWorld();
  const focus=ctx.world.conversation.portrait(camera);
  assert(focus.weight>.8&&focus.weight<=1);
  const seen=[];
  for(const {x,y,z} of ctx.world.conversation.people){
    const depth=-new T.Vector3(x,y+.195,z).applyMatrix4(camera.matrixWorldInverse).z;
    assert(depth>focus.near&&depth<focus.distance,'Keep both faces sharp');
    const head=new T.Vector3(x,y+.195,z).project(camera);
    assert(Math.abs(head.x)<.94&&head.y>.04&&head.y<.87&&head.z<1);
    assert(seen.every(u=>Math.abs(head.x-u)>.21));
    seen.push(head.x);
  }
}
for(const reduced of [true,false]){
  const ctx=scene(w=>w.reduced=reduced);
  ctx.run(.68);
  for(const ratio of [16/9,390/844,844/390,9/16,16/9])faces(ctx,ratio);
  ctx.story.abandon();
  ctx.run(.45);
  assert.equal(ctx.world.conversation.portrait(null),null);
  ctx.world.leave();
}
// At the end of the gate path, Toni can appear in the gap as if she
// were a third speaker. An equally clear reverse angle keeps the pair.
{
  const ctx=scene((world,j)=>{
    j.reset({x:-.975,z:10.72,yaw:.57});
    world.reduced=true;
    world.guests={around:()=>[toni,atGate('kit')]};
  });
  faces(ctx,aspect);
  const p=ctx.journey.viewpoint(aspect);
  const bearing=person=>Math.atan2(p.x-person.x,p.z-person.z);
  const speakers=ctx.world.conversation.people.map(bearing);
  assert(bearing(toni)<Math.min(...speakers)||bearing(toni)>Math.max(...speakers));
  ctx.world.leave();
}
for(const ratio of [16/9,844/390,9/16]){
  const ctx=scene((w,j)=>{w.reduced=true;j.viewpoint(ratio)});
  const shot=ctx.journey.viewpoint(ratio);
  faces(ctx,ratio);
  ctx.run(.5);
  assert.equal(distance(shot,ctx.journey.viewpoint(ratio)),0);
  ctx.story.abandon();
  assert.deepEqual(ctx.journey.viewpoint(ratio),ctx.journey.standpoint(ratio));
  ctx.world.leave();
}
{
  const ctx=scene(),{journey:j,original,run,world,story}=ctx;
  const eye=()=>j.viewpoint(aspect);
  assert.equal(distance(eye(),original),0);
  run(.24);const entering=eye();
  run(.6);const held=eye();
  assert(distance(entering,original)>.02&&distance(entering,held)>.02);
  story.abandon();
  assert.equal(distance(eye(),held),0);
  run(.45);
  assert(distance(eye(),original)<.003);
  world.leave();
}
{
  // A wall to either side, then a dead end with neither shoulder clear.
  for(const blocked of [1,-1,0]){
    const ctx=scene(w=>{
      w.reduced=true;
      w.field={...field,boom:(x,y,z,yaw,tilt,d)=>Math.sin(yaw)*blocked>=0?.035:d};
    });
    const p=ctx.journey.viewpoint(aspect);
    finite(p);
    if(blocked)assert((p.x-dre.x)*blocked<0);
    else assert(!ctx.world.lens.focus);
    ctx.world.leave();
  }
  const first=scene(w=>w.reduced=true),eye=first.journey.viewpoint(aspect);
  first.world.leave();
  const next=scene(w=>{w.reduced=true;w.guests={around:()=>[eye]}});
  assert((eye.x-dre.x)*(next.journey.viewpoint(aspect).x-dre.x)<0);
  next.world.leave();
}
{
  const ctx=createWorld({only:[jobs]}),{world,journey:j,run}=ctx;
  j.reset({x:-11.6,z:1.216,yaw:-.136});
  const story=world.byId.jobs;
  story.start('style1');
  const r=story.active;
  r.exit();r.index=r.def.steps.findIndex(s=>s.lines?.some(([who])=>who==='bo')&&s.lines.some(([who])=>who==='vera'));
  r.enter();r.step.begin();run(.8);
  assert.equal(world.conversation.people.length,3);
  const p=j.viewpoint(aspect);
  faces(ctx,aspect);r.talk.skip();
  assert.equal(distance(p,j.viewpoint(aspect)),0);
  run(.5);
  const q=j.viewpoint(aspect);
  assert.equal(distance(p,q),0);
  assert(Math.abs(p.yaw-q.yaw)>.01&&Math.abs(p.yaw-q.yaw)<.13);
  faces(ctx,aspect);world.leave();
}
for(const change of [
  ({journey:j})=>j.move(0,1),
  ({journey:j})=>j.rotate(.6,.05),
  ({journey:j})=>j.mode='ride',
  ({world})=>world.byId.heat={stars:1},
  ({story})=>story.active.carry('cable'),
  ({talk})=>talk.queue[0].radio=true
]){
  const ctx=scene();
  change(ctx);ctx.talk.skip();
  assert.equal(ctx.world.lens.focus,null);
  ctx.world.leave();
}
{
  const {world,journey:j,run}=scene();
  run(.75);
  const before=j.viewpoint(aspect);
  j.rotate(.21,.04);
  const after=j.viewpoint(aspect);
  assert(Math.abs(after.yaw-before.yaw-.21)<.0001);
  assert(Math.abs(after.tilt-before.tilt-.04)<.0001);
  const plain=new Journey(field);
  plain.reset({x:j.x,z:j.z,yaw:j.yaw});plain.heading=j.heading;plain.pitch=j.pitch;
  for(const [r,f] of [[0,1],[1,0],[0,0]]){
    for(const body of [j,plain]){body.rotate(.1,.05);body.move(r,f,true)}
    for(let i=0;i<12;i++){
      run(1/60);plain.update(1/60);
      for(const key of ['yaw','pitch','x','z','speed','heading','stride'])assert.equal(j[key],plain[key],key);
      if(f&&!i)assert(j.speed>0);
      finite(j.viewpoint(aspect));
    }
  }
  world.leave();
}
{
  let wall=false;
  const j=new Journey({...field,boom:(x,y,z,yaw,tilt,d)=>wall?.055:d});
  j.reset({x:0,z:6.9});
  let prev=j.viewpoint(aspect);
  for(let i=0;i<75;i++){
    wall=i<20;j.update(1/60);
    const p=j.viewpoint(aspect);
    finite(p);assert(p.hero);
    assert(distance(prev,p)<.064,'Bound boom travel on entry and exit');
    if(i===19)assert(p.z-j.z<.06&&p.y-j.y>.29);
    prev=p;
  }
  assert(prev.z-j.z>.42);
}

// Two real approaches to the wheel microphone used to pitch straight
// down into a market roof. Keep the full collision height for other rays.
{
  const j=new Journey(field);
  j.reduced=true;
  for(const [x,z] of [[9.64324,-5.35643],[9.56492,-5.45110]]){
    assert(field.valid(x,z));
    Object.assign(j,{x,z,y:field.floor(x,z),yaw:-.034});
    assert(field.boom(x,j.y+.176,z,j.yaw,.1,.452)<.1);
    const p=j.viewpoint(aspect);
    assert(j.boom.arm>.44&&Math.abs(p.tilt)<.08);
  }
  let clear=0,valid=0;
  for(const [x,z,s] of markets)for(let i=0;i<24;i++){
    const yaw=i*Math.PI/12;
    for(const d of [.85*s+.05,.963*s+.06,.963*s+.15,.963*s+.29,.963*s+.43]){
      const px=x-d*Math.sin(yaw),pz=z-d*Math.cos(yaw);
      if(!field.valid(px,pz))continue;
      valid++;
      Object.assign(j,{x:px,z:pz,y:field.floor(px,pz),yaw});
      finite(j.viewpoint(aspect));
      if(j.boom.arm>=.451)clear++;
    }
  }
  assert(valid>2700&&clear/valid>.96,'Camera should clear canopies from the paths');
}

// A palm beside the gate remains solid for feet, thrown objects and
// eyelines. The follow camera crosses it without jumping over a shoulder.
{
  const j=new Journey(field);
  j.reset({x:2.26,z:10.97,yaw:0});
  const x=2.293,z=11.237;
  assert(field.grid[index(x,z)]&bark);
  assert(!field.valid(x,z));
  assert(field.top(x,z)>j.y+.21);
  assert(field.boom(j.x,j.y+.176,j.z,0,.1,.452)<.2);
  const p=j.viewpoint(aspect);
  assert(p.z-j.z>.44);
  const {world}=createWorld({only:[]});
  const boards=signClearance(world.U.playerLine);
  boards.update(j);
  assert(world.U.playerLine.value.w>0);
  j.perspective();boards.update(j);
  assert.equal(world.U.playerLine.value.w,0);
  world.leave();
}

// Only the path to the player can mask a bystander. Both parts of a
// pooled rig need the same dither and must return to their original shader.
{
  const eye={x:0,y:.22,z:.5},j={x:0,y:0,z:0};
  const fade=(x,z,y=0)=>obstruction(eye,j,x,y,z,.23);
  assert.equal(fade(0,.28),1);
  const edge=fade(.059,.25);
  assert(edge>0&&edge<1);
  assert.equal(fade(.084,.42),0);
  assert.equal(fade(0,-.008),0);
  assert.equal(fade(0,.57),0);
  assert.equal(fade(.02,.51),1,'Keep shoulders out of the near plane');
  assert.equal(fade(0,.2,-.32),0);
  j.riding=true;
  assert(fade(.084,.23)>0);
  j.first=true;
  assert.equal(fade(0,.29),0);
  const {world}=createWorld({only:[]}),actor=participant(world.U);
  const {mesh,trim}=actor,skin=mesh.material,hair=trim.material;
  veil(actor,edge);
  assert.equal(mesh.material.uniforms.guestFade,trim.material.uniforms.guestFade);
  const sign=prop(world,'signpost'),cable=prop(world,'cable');
  const boards=signClearance();
  boards.prepare(sign);boards.prepare(cable);
  assert.equal(cable.material,world.material);
  assert(sign.material.uniforms.sightline);
  const clinic=aidTents(world);
  clinic.show(true);
  for(const m of [prop(world,'merch'),securityTent(world).children[0],...clinic.meshes]){
    boards.prepare(m);
    assert.equal(m.material,sign.material,'Cover shares one sightline shader');
  }
  for(const m of [prop(world,'can'),prop(world,'star')]){
    boards.prepare(m);
    assert.equal(m.material,world.material,'An item carried away from the stall stays visible');
  }
  for(const {material} of [mesh,trim,sign]){
    const {vertexShader:vertex,fragmentShader:fragment,defines}=material;
    assert(translate({vertex,fragment,defines}).discards);
    assert(!material.transparent&&material.depthWrite);
  }
  veil(actor,1);assert(!mesh.visible);
  veil(actor,0);assert(mesh.visible);
  assert.equal(mesh.material,skin);assert.equal(trim.material,hair);
  world.leave();
}

// Walk up to every switch with the handle directly behind the player.
// Cast back from the knob and check the height where that line passes
// over the player, including approaches with a wall behind the camera.
{
  const {world,journey:j}=createWorld({only:[]});
  const camera=new T.PerspectiveCamera(),point=new T.Vector3();
  let samples=0;
  for(const job of [...campaign,...contracts])for(const s of job.steps)if(s.do==='circuit')
    for(const [x,z] of s.items){
      const y=field.floor(x,z),knob=y+.171;
      world.offer={switchPost:{x,y,z}};
      for(let k=0;k<24;k++)for(const r of [.12,.16,.2,.24,.28,.32,.36,.375]){
        const yaw=k*Math.PI/12,px=x+r*Math.sin(yaw),pz=z+r*Math.cos(yaw);
        if(!field.valid(px,pz))continue;
        for(const pitch of [-.036,.121])for(const ratio of [aspect,390/844]){
          Object.assign(j,{x:px,y:field.floor(px,pz),z:pz,yaw,heading:yaw,pitch,boom:{},reduced:true});
          const v=j.viewpoint(ratio),dx=v.x-x,dz=v.z-z;
          const t=((px-x)*dx+(pz-z)*dz)/(dx*dx+dz*dz);
          const offset=Math.hypot(x+t*dx-px,z+t*dz-pz);
          assert(offset>.057||knob+(v.y-knob)*t>=j.y+.246,job.title+' handle hidden');
          camera.fov=v.fov;camera.aspect=ratio;camera.updateProjectionMatrix();
          camera.position.set(v.x,v.y,v.z);
          camera.rotation.set(-v.tilt,v.yaw,0,'YXZ');camera.updateMatrixWorld();
          point.set(x,knob,z).project(camera);
          assert(Math.abs(point.x)<.9&&Math.abs(point.y)<.5,job.title+' handle outside playfield');
          point.set(px,j.y+.12,pz).project(camera);
          assert(Math.abs(point.x)<.9&&Math.abs(point.y)<.9,job.title+' player cropped');
          samples++;
        }
      }
    }
  assert(samples>21000);
  console.log(samples,'switch approaches');
  world.leave();
}

// Manual look releases the adjustment for this post. Leaving and coming
// back restores it. The crowd must respect both views of the handle.
{
  const {world,journey:j}=createWorld({only:[]});
  const p={x:12.25,y:field.floor(12.25,3.1),z:3.1};
  j.reset({x:p.x,z:p.z+.335,yaw:0});j.pitch=.125;
  const base=j.viewpoint(aspect);
  const settle=()=>{
    let v=j.viewpoint(aspect);
    for(let i=0;i<60;i++){
      j.time+=1/60;
      const next=j.viewpoint(aspect);
      assert(distance(v,next)<.027,'Gradual switch framing');
      v=next;
    }
    return v;
  };
  world.offer={switchPost:p};
  assert(settle().y>base.y+.15);
  j.rotate(.01,0);
  assert(Math.abs(settle().y-base.y)<.001);
  world.offer=null;j.viewpoint(aspect);world.offer={switchPost:p};
  assert(settle().y>base.y+.15);
  j.reset({x:11.892,z:3.093,yaw:-.034});
  world.offer={switchPost:p};
  for(const first of [false,true]){
    j.first=first;
    const eye=j.viewpoint(aspect);
    const fade=()=>obstruction(eye,j,(eye.x+p.x)/2,p.y,(eye.z+p.z)/2,.23);
    assert.equal(fade(),1);
    world.offer=null;assert.equal(fade(),0);world.offer={switchPost:p};
  }
  world.leave();
}

// The very same small props can be part of a booth. Protect the
// player's sightline there, including in the first-person gallery.
{
  const {world,journey:j}=createWorld({only:[games]});
  const boards=signClearance(world.U.playerLine);
  world.parent.traverse(boards.prepare);
  for(const [id,n] of [['booth',2],['can',6],['duck',4],['hoop',1]]){
    const meshes=world.parent.children.filter(m=>m.geometry===model(id).geometry);
    assert.equal(meshes.length,n);
    for(const mesh of meshes)assert.equal(mesh.material.uniforms.sightline,world.U.playerLine);
  }
  j.perspective();
  const g=world.byId.games;
  assert(g.start('ducks'));
  const eye=j.viewpoint(aspect),lane=g.stalls.lane;
  const x=(eye.x+lane.x)/2,z=(eye.z+lane.z)/2;
  assert.equal(obstruction(eye,j,x,j.y,z,.23),1);
  assert.equal(obstruction(eye,j,x,j.y,z+.4,.23),0);
  assert(g.stop());
  assert.equal(obstruction(eye,j,x,j.y,z,.23),0);
  world.leave();
}

// Include the sign and the outer edges of the moving targets at both
// camera heights, including a narrow phone held upright.
{
  const {world,journey:j,run}=createWorld({only:[games]});
  const g=world.byId.games,targets={
    bell:[[0,6.15,-.19],[0,6.62,0]],hoops:[[0,3.05,.2]],cans:[[0,1.3,-.35]],
    ducks:[[-1.23,1.3,-.55],[1.23,1.3,-.55]],
    danceoff:[[-1.4,2.4,-2.25],[1.4,2.4,-2.25]]
  };
  for(const s of stalls)for(const first of [false,true]){
    j.first=first;
    assert(g.start(s.id));
    run(.1);
    const sn=Math.sin(s.angle),cs=Math.cos(s.angle);
    for(const ratio of [390/844,320/568,16/9,844/390]){
      const p=j.viewpoint(ratio),cam=new T.PerspectiveCamera(p.fov,ratio,.008,191);
      cam.position.set(p.x,p.y,p.z);
      cam.rotation.set(-p.tilt,p.yaw,0,'YXZ');
      cam.updateMatrixWorld();
      for(const [x,y,z] of targets[s.id]){
        const point=new T.Vector3(s.x+(cs*x+sn*z)*metre,field.floor(s.x,s.z)+y*metre,s.z+(cs*z-sn*x)*metre).project(cam);
        if(s.id==='bell')assert(point.y<(ratio<1?.31:.38),'Bell entered the timing meter');
        assert(Math.abs(point.x)<.96&&Math.abs(point.y)<.75&&Math.abs(point.z)<1,
          s.id+' '+first+' '+ratio+' '+point.toArray());
      }
    }
    assert(g.stop());
  }
  world.leave();
}

// The recorder responds to a source on either side without an audio
// context. A pause or end of take must extinguish the light even if a
// second input arrives before the next meter sample.
{
  const {world,journey:j}=createWorld({only:[jobs]});
  const story=world.byId.jobs;
  assert(story.start('sound1'));
  const run=story.active;
  j.reset({x:-3.2,z:1,yaw:0});j.first=true;
  world.reduced=true;
  run.carry('recorder');run.frame();
  const {geometry,display:{left,right,lamp,end}}=model('recorder');
  const {position:p}=run.load.geometry.attributes,base=geometry.attributes.position;
  assert.notEqual(p,base);
  const width=(a,b)=>Math.max(...Array.from({length:b-a},(_,i)=>p.getX(a+i)));
  const l=width(left,right),r=width(right,end);
  assert(l>r&&r>base.getX(right));
  assert.equal(p.getZ(lamp),base.getZ(lamp));
  j.yaw+=Math.PI;j.time+=.1;run.frame();
  assert.equal(width(left,right),r);assert.equal(width(right,end),l);
  const at=p.version;
  run.frame();assert.equal(p.version,at);
  const take=run.current.recording={left:6,rolling:true};
  run.frame();assert(p.getZ(lamp)>base.getZ(lamp));
  take.rolling=false;run.frame();assert.equal(p.getZ(lamp),base.getZ(lamp));
  take.rolling=true;take.left=0;run.frame();assert.equal(p.getZ(lamp),base.getZ(lamp));
  let freed=0;
  run.load.geometry.addEventListener('dispose',()=>freed++);
  run.carry(null);assert.equal(freed,1);
  world.leave();
}

// A fist closes 4.3% of a body length in front of its wrist and 1.9%
// toward the palm. Check the rendered grip in world space at both speeds.
{
  const {world,journey:j}=createWorld({only:[jobs]});
  const story=world.byId.jobs;
  assert(story.start('sound1'));
  const run=story.active,up=new T.Vector3(0,1,0),hand=new T.Vector3(),grip=new T.Vector3();
  const bones=pivots.map(()=>new T.Matrix4()),animate=visitorRig(bones);
  const reach=Math.hypot(.043,.019)*stature;
  j.reset({x:0,z:6.9,yaw:0});
  let last;
  for(const [id,x,y,z=0] of [['recorder',0,.084],['cable',.14,.22],['bowl',.104,.059],['generator',.235,1.07,.66],
    ['speaker',.32,.717],['amp',.25,.135],['drum',.19,.167],['fuse',0,.09],['gem',0,.021],['duck',0,-.147]]){
    run.carry(id);
    if(last)assert(!last.parent);
    const load=last=run.load;
    assert.equal(load.geometry,model(id==='fuse'?'cartridge':id).geometry);
    for(const first of [false,true])for(const pitch of [-.17,.4])for(let n=0;n<12;n++){
      j.first=first;j.pitch=pitch;j.stride=n*.63;j.time=n*.12;j.speed=n/17;j.heading=-1;j.yaw=.2;
      animate(j,n*.1,true,0);run.frame();
      assert(load.visible);
      if(id==='generator')assert.equal(load.position.y,field.floor(load.position.x,load.position.z));
      for(const s of x?[-1,1]:[1]){
        const k=s>0?11:5;
        hand.copy(pivots[k]).applyMatrix4(bones[k]).multiplyScalar(stature).applyAxisAngle(up,first?j.yaw:j.heading);
        hand.x+=j.x;hand.y+=j.y;hand.z+=j.z;
        grip.set(s*x,y,z).multiplyScalar(metre).applyQuaternion(load.quaternion).add(load.position);
        assert(Math.abs(grip.distanceTo(hand)-reach)<.00012,id+' hand slipped');
      }
    }
  }
  run.carry('generator');last=run.load;
  const under=()=>{
    run.frame();nearbyBases(world.U,j,run);
    return world.U.sheets.value.find(s=>s.x===last.position.x&&s.y===last.position.z);
  };
  j.first=false;j.heading=0;
  const straight=under().clone();
  assert(straight.z>straight.w);
  j.heading=Math.PI/2;
  const turned=under();
  assert(Math.abs(turned.w-straight.z)<1e-6&&Math.abs(turned.z-straight.w)<1e-6);
  world.lens.aim=.7;assert(!under());assert(!last.visible&&!run.carrying);
  world.lens.aim=0;run.frame();assert(last.visible&&run.carrying);
  run.carry(null);assert(!last.parent&&!run.carrying);
  const a=run.spawn('tam',1,7);
  a.carry('bowl');
  const {puppet,carried}=a;
  animate(puppet,2,true,0);
  const transform=bones[carried.bone].clone().multiply(carried.matrix);
  for(const s of [-1,1]){
    const k=s>0?11:5;
    hand.copy(pivots[k]).applyMatrix4(bones[k]);
    grip.set(.104*s,.059,0).multiplyScalar(metre).applyMatrix4(transform);
    assert(Math.abs(hand.distanceTo(grip)-reach/stature)<.001);
  }
  a.drop();assert(!puppet.props.length);
  world.leave();
}

// Changing a visible reaction must not change the pose that seeds a fall.
{
  const j=new Journey(field),bones=pivots.map(()=>new T.Matrix4()),animate=visitorRig(bones);
  const point=i=>pivots[i].clone().applyMatrix4(bones[i]);
  for(const lead of [null,...leads]){
    j.character(lead);j.time=0;animate(j,0,true,0);
    assert(point(11).x-point(5).x<.31,'Wrists close to hips');
    const hip=point(0).x;
    j.time=3;animate(j,0,true,0);
    assert(Math.abs(point(0).x-hip)>.019);
  }
  for(const name of ['headBack','headTurn','headTurnRight','headUp','broken','reel']){
    const stance=j.stance=new Stance(j);
    stance.play(name);
    for(let i=0;i<13;i++)stance.update(.012);
    const before=stance.matrices().map(m=>m.clone());
    animate(j,0,true,0);
    assert(bones.every(m=>m.elements.every(Number.isFinite)));
    assert(Math.abs(point(11).y-point(5).y)>.06,name);
    assert.deepEqual(stance.matrices(),before);
  }
}
