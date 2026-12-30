import {T,PI,sin,cos,clamp,mix} from './model.js';
import {resolveGraphics,ladder,softwareGL} from './graphics.js';
import {governor,pacer} from './governor.js';
import {media} from './media.js';
import {asset} from './scene-files.js';
import {signClearance} from './camera-visibility.js';
import {landscape} from './island.js';
import {awning} from './consciencia.js';
import {venue} from './venues.js';
import {reliefs} from './reliefs.js';
import {landmarks,movement} from './rides.js';
import {audience} from './crowd.js';
import {canMeet} from './encounter.js';
import {rows} from './rows.js';
import {particles} from './particles.js';
import {decodePeople} from './ensemble.js';
import {volumes,decodeVolume,setField} from './tracing.js';
import {ocean} from './ocean.js';
import {programmes} from './island-lights.js';
import {beamRig} from './beams.js';
import {worldUniforms,lightField,setVisibility,sceneMaterial,distantMaterial,glints} from './lighting.js';
import {stages,POV,DESK} from './data.js';
import {boothEye,consoleMesh,deskFrame} from './desk.js';
import {startingSpot,eyes,walk,attendeeFrame,lowerGaze} from './attendee.js';
import {addArchitecture,sceneryCache,travelDetail} from './cache.js';
import {bowl,procession} from './arena.js';
import {backline} from './deck.js';
import {terrace} from './terrace.js';
import {effects} from './effects.js';
import {buildPrecision,preciseUniforms,updateBoatFrames} from './precision.js';
import {lens} from './lens.js';
import {terrain} from './terrain.js';
import {Journey} from './journey.js';
import {visitor} from './visitor.js';
import {underfoot} from './underfoot.js';
import {wayfinding} from './signs.js';
import {subject} from './journal.js';
import {activities} from './activities.js';
import {fountainWater} from './fountain.js';
import {sunShadows} from './sunlight.js';
import {castShadows} from './castlight.js';
import {transport} from './radio.js';
import {Sandbox} from './sandbox.js';
import {systems} from './systems.js';
import {advanceSky,readTime,resetSky} from './daylight.js';

const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const vector=(x,y,z)=>new T.Vector3(x,y,z);
const markerPoints=stages.map((s,i)=>{
  const inset=i?3.21:4.51;
  return vector(s.x+inset*sin(s.angle),s.y+.18,s.z+inset*cos(s.angle));
});
export function projectMap(camera,w,h,project){
  return markerPoints.map(m=>{
    project.copy(m).project(camera);
    return [(1+project.x)*w*.5,(1-project.y)*h*.5,project.z<1&&project.z>0];
  });
}
const pickBoxes=stages.map(({x,y,z,height},i)=>{
  const w=i?2.49:6.1;
  return new T.Box3(vector(x-w,y,z-1.12),vector(x+w,y+height*.89,z+1.68));
});
const smallScreen=(w,h)=>w<760||w/h<1.05;
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const shortest=angle=>Math.atan2(sin(angle),cos(angle));

export function frame(w,h,stage=-1,shot=0,side=false,midnight=false){
  const aspect=w/h,small=smallScreen(w,h);
  const portrait=clamp((1.14-aspect)*1.46);
  // Turn the globe without losing sight of the main amphitheatre on narrow screens.
  if(stage<0){
    const distance=Math.max(53.45,(79.8-19.937*portrait)/aspect);
    return {x:0,y:2.45,z:0,tilt:.566+portrait*.184,angle:0,dist:distance,shift:0,lift:0,fov:32,map:1,cut:0,room:0,fan:0};
  }
  if(shot===POV)return attendeeFrame(w,h,stage);
  if(shot===DESK)return deskFrame(w,h);
  const s=stages[stage],main=stage===0;
  const panel=side&&!small?Math.min(423,w*.384)+34:0;
  const panelHeight=side&&small?Math.min(h*.478,417):0;
  const offset={shift:panel/w,lift:-panelHeight/h};
  const scale=aspect*(1-offset.shift);
  // A single perspective lens is used throughout the flight. Only the focal
  // length and point of interest change on the way to each seat.
  let [d,Y,tilt,fov,angle]=main?
    [[23.8715,2.254,-.025,17.8932,.30924],[6.2,2.413,-.35,64.04,-.154],
     [19.9,2.982,-.066,27.94,.155],[17.13,2.231,.542,38.18,.479]][shot]:
    [[stage===1?9.23:8.73,s.height*(stage===1?.314:.365),.065,40.6,stage===1?.029:0],
     [stage===1?5.43:5.193,stage===1?1.683:s.height*.378,stage===1?-.239:-.226,57.6,stage===2?-.072:.053],
     [10.72,s.height*.349,.096,38,stage===1?-.113:stage===3?-.265:.28],[10.47,s.height*.318,.547,41,stage===1?.43:-.511]][shot];
  let offsetX=main?[-.31969,-.123,-.071,0][shot]:0;
  if(main&&shot===0&&midnight){
    [d,Y,tilt,fov,angle,offsetX]=[16.6472,4.71725,-.19975,41.35221,.03068,-.07513];
  }
  if(side){
    [d,Y,tilt,fov,angle]=main?[14.12,2.23,.484,36,.142]:[8.63,s.height*.357,.368,42,.109];
  }
  const widthFit=side?main?15.9:7.35:main?[11.24,7.1,14.678,14.8][shot]:[6.35,4.9,7.35,3.91][shot];
  if(!side&&portrait>0){
    offset.lift=-.073*portrait;
    if(shot===0){
      fov+=portrait*(main?(midnight?2:6.6):11);
      tilt+=portrait*.032;
    }
    if(shot===1)fov+=portrait*13;
    if(main&&shot===2)fov+=portrait*6.5;
  }
  const rise=Math.sin(tilt)*d;
  const lens=Math.tan(fov*PI/360);
  const ideal=d/(1+offset.lift*.88);
  const compressed=widthFit/(2*lens*scale);
  d=Math.max(ideal,!side&&shot!==2?Math.min(d*(shot===3?1.64:1.117),compressed):Math.min(1.438*d,compressed));
  if(main&&!side&&shot!==3&&shot!==1){
    // A shorter lens keeps the near edge of the crowd in the frame even on
    // very tall phones. Maintain the same opening angle at the proscenium.
    const limit=shot===2?17.73:midnight?17.11:24.04;
    const dolly=shot===2?Math.min(20.26,limit+Math.max(0,aspect-.746)*3.24):limit;
    if(d>dolly){
      fov=360/PI*Math.atan(Math.tan(fov*PI/360)*d/dolly);
      d=dolly;
    }
  }
  tilt=Math.asin(clamp(rise/d,-.98,.98));
  // Keep the front row between the viewer and the stage. This excludes
  // unrelated scenery behind the audience for long telephoto views.
  const cut=stage?3.854:5.937;
  return {x:s.x+offsetX,y:s.y+Y,z:s.z,dist:d,tilt,angle:s.angle+angle,fov,...offset,map:0,cut,room:Number(main&&shot!==3&&!side),fan:Number(main&&shot===2)};
}

async function unpack(name){
  const file=await asset(name);
  return await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
// One outstanding query bounds the readback cost. Poll only on later
// frames and discard both ends of a disjoint interval.
function timer(gl){
  const ext=gl?.getExtension('EXT_disjoint_timer_query_webgl2');
  if(!ext)return null;
  const query=gl.createQuery();
  if(!query)return null;
  let pending=false,active=false,ms=null;
  return {
    get ms(){return ms},
    begin(){
      if(pending){
        if(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))return;
        const ns=gl.getQueryParameter(query,gl.QUERY_RESULT);
        ms=gl.getParameter(ext.GPU_DISJOINT_EXT)||!ns?null:ns/1e6;
        pending=false;
      }
      gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
      active=true;
    },
    end(){
      if(!active)return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      active=false;pending=true;
    },
    destroy(){gl.deleteQuery(query)}
  };
}
export async function mount(canvas,options){
  const {pins=()=>{},player,ready=()=>{}}=options;
  const gpu=options.device?await import('./gpu/device.js'):null;
  const renderer=gpu?new gpu.GPURenderer({canvas,device:options.device}):
    new T.WebGLRenderer({canvas,context:options.context,alpha:false,antialias:true,powerPreference:'high-performance'});
  if(gpu){
    renderer.surfaces=true;
    if(options.onGpuError)renderer.onError=err=>options.onGpuError(err,renderer.frame);
  }
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.04,310);
  const gl=gpu?null:renderer.getContext();
  const U=Object.assign(worldUniforms(gl),preciseUniforms());
  U.wetness.value=gpu&&options.wet?1:0;
  U.rain.value=U.wetness.value*.35;
  // WebGL ignores UNPACK_FLIP_Y_WEBGL on bitmaps. Flip at decode time.
  const loader=gpu?gpu.bitmapLoader:new T.TextureLoader();
  const bitmap=!gpu&&globalThis.createImageBitmap&&new T.ImageBitmapLoader()
    .setOptions({imageOrientation:'flipY',premultiplyAlpha:'none'});
  async function image(name){
    const url=media(name+'.webp');
    if(!bitmap)return loader.loadAsync(url);
    const texture=new T.Texture(await bitmap.loadAsync(url));
    texture.needsUpdate=true;
    return texture;
  }
  const loadImages=Promise.all(['dusk','day','fragment','sculptures','limestone','visions','botanical','expressions','terrain'].map(image));
  const depth=asset('reliefs.bin').then(r=>r.arrayBuffer()).then(a=>new Uint8Array(a));
  canvas.dataset.people='loading';
  let refreshDetail=()=>{};
  U.monitors={value:null};
  image('monitors').then(image=>{
    U.monitors.value=image;
    refreshDetail();
  }).catch(()=>{});
  const cast=Promise.all([unpack('people.bin').then(decodePeople),
    ...['faces','faces2','mali','cj','visitors','prints','prints-woven'].map(image)
  ]).then(([people,faces,faces2,mali,cj,visitors,prints,woven])=>{
    for(const image of [faces,faces2,mali,cj,visitors,prints,woven])image.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    Object.assign(U,{faces:{value:faces},faces2:{value:faces2},mali:{value:mali},cj:{value:cj},visitors:{value:visitors},prints:{value:prints},woven:{value:woven}});
    return people;
  }).catch(()=>null);
  const groundData=unpack('island.walk').then(terrain).catch(()=>null);
  const baked=unpack('visibility.bin').catch(()=>null);
  const indirect=unpack('bounce.bin').catch(()=>null);
  const grids=[],loading=[];
  let tracing=options.tracing??true;
  function streamGrid(index){
    if(renderer.capabilities.maxTextureSize<4096){
      grids[index]=false;
      return loading[index]=Promise.resolve();
    }
    if(!loading[index]){
      const grid=volumes[index];
      loading[index]=unpack(grid.name+'.rays').then(buffer=>{
        grids[index]=decodeVolume(buffer,grid);
      }).catch(()=>{grids[index]=false});
    }
    return loading[index];
  }
  // Fetch the active acceleration structure first. A slow secondary
  // request must never block navigation to another stage.
  const firstGrid=options.stage===0&&options.shot!==3?1:0;
  if(tracing)streamGrid(firstGrid);
  // Build the island while the atlases download. Keep batch order stable
  // for the baked lighting and split the heavy venues across frames.
  async function island(){
    const batches=[...landscape(),landmarks()];
    for(let i=0;i<stages.length;i++){
      await tick();
      batches.push(venue(i));
    }
    return batches;
  }
  const [images,batches,relief]=await Promise.all([loadImages,island(),depth]);
  const [sky,day,ceramic,statues,limestone,visions,botanical,expressions,surfaces]=images;
  limestone.wrapS=limestone.wrapT=visions.wrapS=visions.wrapT=T.RepeatWrapping;
  for(const img of [limestone,ceramic,statues,visions])img.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  surfaces.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  U.surfaces={value:surfaces};
  Object.assign(U,{expressions:{value:expressions},dayMap:{value:day},duskMap:{value:sky},botanical:{value:botanical},ceramic:{value:ceramic},statues:{value:statues},limestone:{value:limestone},visions:{value:visions}});
  const horizon=ocean(scene,U,sky,day);
  const materials=[sceneMaterial(U),sceneMaterial(U,{THEATER:1}),sceneMaterial(U,{THEATER:1,SCULPTED:1})];
  const solid=materials.map(m=>sceneMaterial(U,{...m.defines,SOLID:1}));
  const lodMaterial=distantMaterial(U),distant=[];
  const visibility=signClearance(U.playerLine);
  const cover={near:visibility.panel(materials[0]),far:visibility.panel(lodMaterial)};
  batches.push(reliefs(relief),bowl());
  const park=new T.Group(),arena=new T.Group();
  const fountain=fountainWater(park,U);
  scene.add(park,arena,awning(U));
  const zones=new Map([[park,[]],[arena,[]],[scene,[]]]);
  const lights=lightField(batches.flatMap(b=>b.lights));
  await tick();
  for(const b of batches){
    lights.illuminate(b);
    const material=materials[b.relief?2:b.venue===0||b.concert?1:0];
    const parent=b.concert?arena:b.venue===0||b.relief?scene:park;
    distant.push(...addArchitecture(parent,b,material,solid[materials.indexOf(material)],cover));
    zones.get(parent).push(b);
  }
  // Both lighting buffers are optional. Upload them in place when they
  // arrive, without holding the controls behind a slow download.
  let transportReady=false;
  baked.then(data=>{
    if(!data)return;
    setVisibility(batches,data);
    refreshDetail();
  });
  indirect.then(data=>{
    if(!data)return;
    setVisibility(batches,data,'transfer');
    transportReady=true;refreshDetail();
  });
  if(tracing)loading[firstGrid].then(()=>refreshDetail());
  const rig=beamRig(camera),mainBeams=[],venueLights=programmes();
  for(const [parent,list] of zones){
    const flares=list.flatMap(b=>b.flashes),cones=list.flatMap(b=>b.beams);
    if(flares.length){
      const lamps=glints(flares,U);
      parent.add(lamps);
      venueLights.add(lamps,list.flatMap(b=>b.flashes.map(()=>b.venue==null?0:b.venue+1)),false);
    }
    if(cones.length){
      rig.add(parent,cones,U);
      venueLights.add(parent.children.at(-1),cones.map(c=>c.id),true);
      if(parent!==park)mainBeams.push(parent.children.at(-1));
    }
  }
  const boats=[];
  const ride=movement(b=>{
    const group=new T.Group();
    lightField(b.lights).illuminate(b);
    group.add(new T.Mesh(b.geometry,materials[0]));
    if(b.flashes.length)group.add(glints(b.flashes,U));
    if(b.vessel)boats.push({batch:b,group});
    park.add(group);
    return group;
  });

  // These details never appear outside the MainStage audience.
  let display,trees;
  function dressArena(){
    const flagShow=procession();
    lights.illuminate(flagShow);
    display=new T.Mesh(flagShow.geometry,materials[1]);
    trees=terrace(U);
    arena.add(display,trees);
  }
  const deck=new T.Group();arena.add(deck);
  function dressBowl(){
    const b=backline();
    lightField(b.lights).illuminate(b);
    addArchitecture(deck,b,materials[0]);
    deck.add(glints(b.flashes,U));
    rig.add(deck,b.beams,U);
    mainBeams.push(deck.children.at(-1));
  }
  const paths=await groundData;
  // The direct character links show a still from their actual camera.
  // Give the detailed figure time to load before replacing that image.
  if(options.waitForGuest)await Promise.race([cast,new Promise(resolve=>setTimeout(resolve,7000))]);
  await tick();
  const guests=audience(scene,lights,U,paths,batches.flatMap(b=>b.counters||[]));
  const social=guests.social;
  const journey=paths?new Journey(paths,options.event,options.progress):null;
  const playground=new T.Group(),playerModel=new T.Group();
  park.add(playground);scene.add(playerModel);
  const props=journey?activities(playground,U,materials[0],boats):null;
  const trail=journey?underfoot(playground,U,paths,lights):null;
  const world=journey?new Sandbox({journey,signs:visibility,field:paths,parent:playground,scene,U,lights,material:materials[0],
    guests,people:()=>people,sounds:options.sounds,storage:options.storage,toast:options.toast,request,renderer,boats,venueLights}):null;
  let exploring=false,person,frozen=false,simTime=0,people;
  // A missing or slow portrait atlas leaves the instanced audience and
  // all controls usable. Upgrade in place once the character assets are ready.
  cast.then(data=>{
    if(lost)return;
    canvas.dataset.people=data?'ready':'basic';
    if(!data)return;
    guests.join(data);
    people=data;
    request();
  });
  let cheer=false,hands=0;
  // Integrate through the input timestamp before changing the held keys.
  // A delayed GPU frame may span several keyboard or touch transitions.
  function simulate(){
    if(!exploring||frozen||document.hidden)return;
    const now=performance.now();
    const dt=simTime?Math.min(.52,(now-simTime)*.001):0;
    simTime=now;
    if(social.current?.approach){
      journey.stop();
      social.approach(journey);
    }
    world.reduced=reduced;
    journey.update(dt,reduced,clock);
    world.update(dt,clock);
    options.sounds?.update(journey);
  }
  function leaveCrowd(){
    social.changeView();
    options.sounds?.hush?.();
    options.nearby?.(social);
  }
  function enter(start,first){
    if(!journey)return false;
    leaveCrowd();
    if(!signs)signs=wayfinding(playground,U,batches);
    resetCues();
    guests.cheer(null);
    person??=visitor(playerModel,U,lights,renderer,()=>people);
    if(journey.seated)journey.beforeRide=first;
    else journey.first=first;
    if(start!=null)journey.travel(start);
    exploring=true;frozen=false;simTime=0;
    if(!world.systems.length)for(const system of systems)world.add(system);
    world.enter();
    stage=-1;shot=0;side=false;
    guests.cut=true;gpuScene?.resetCut();
    fit(true);
    return true;
  }
  const skyShow=effects(scene,U,park);
  const projectSun=sunShadows(renderer,scene,U);
  const projectCast=castShadows(renderer,scene,U);
  let gpuScene=null;
  const render=gpu?null:sceneryCache(renderer,scene,camera,U);
  const develop=gpu?null:lens(renderer,scene,camera,U,rig);
  const gpuTime=timer(gl);
  const software=gpu?options.device.software:softwareGL(gl);
  const generic=!!gl&&gl.getParameter(gl.RENDERER)==='Generic Renderer';
  let w=0,h=0,current,target,base,drag=false,steering=false,magnification=1;
  let stage=options.stage??-1,shot=options.shot||0,side=false;
  let spot=startingSpot(stage);
  const attending=()=>stage>=0&&shot===POV;
  const canTalk=()=>attending()||exploring&&canMeet(journey);
  const desk=()=>stage===0&&shot===DESK;
  let consoleBoard,signs,palette=-1,flash=-9,wave=-9,pyro=-9;
  const mixPosition={x:0,z:boothEye.z+7.6,stride:0,speed:0};
  function resetCues(){
    palette=-1;flash=wave=pyro=-9;
    U.deskCue.value.set(0,0,9,9);
  }
  let followMusic=options.sync??true;
  let setting=options.graphics?.choice??options.quality??'auto',custom=options.graphics?.custom;
  let graphics=resolveGraphics(setting,custom);
  let reduced=!!options.reduced,dusk=Number(options.dusk??true),cue='music';
  let solar=null;
  let dirty=true,pending=0,clock=0,prev=0,first=true,settled=false,fence=null;
  let lost=false,capture=null;
  // Wait for first paint. Build hidden, reusable effects and submit at
  // most one new shader per idle task, without advancing the simulation.
  let warmed=false;
  function warm(){
    warmed=true;
    const queue=[],seen=new Set(),known=new Set();
    let target;
    const idle=fn=>globalThis.requestIdleCallback?requestIdleCallback(fn,{timeout:180}):setTimeout(fn,16);
    function add(o){
      const m=o.material,g=o.geometry;
      if(!m?.isShaderMaterial||!g?.attributes.position||seen.has(m))return;
      seen.add(m);
      if(gpu?renderer.materials.has(m):renderer.properties.get(m).currentProgram)return;
      // Empty crowd tiers have no instance layout until their first upload.
      if(g.isInstancedBufferGeometry&&g.instanceCount===Infinity)return;
      const key=[m.vertexShader,m.fragmentShader,JSON.stringify(m.defines),m.side,m.blending,m.transparent,o.layers.mask].join();
      if(known.has(key))return;
      known.add(key);
      queue.push(o);
    }
    function next(){
      if(lost||gl?.isContextLost())return;
      if(!exploring){target?.dispose();warmed=false;return}
      const o=queue.shift();
      if(!o)return;
      if(gpu)Promise.resolve(renderer.warm(o)).catch(e=>{if(!lost)console.warn('Shader warmup',e)});
      else{
        // Three keys programs by the target colour space. The HDR lens
        // renders the world to a linear texture, even on an sRGB canvas.
        const saved=renderer.getRenderTarget();
        if(U.hdr.value)renderer.setRenderTarget(target??=new T.WebGLRenderTarget(1,1,{depthBuffer:false}));
        try{renderer.compile(o,camera,scene)}finally{renderer.setRenderTarget(saved)}
      }
      if(queue.length)idle(next);
      else target?.dispose();
    }
    idle(()=>{
      if(lost||gl?.isContextLost())return;
      if(!exploring){warmed=false;return}
      // A quiet gate has neither mid-range guests nor particles. Use
      // detached samples so the live pools, RNG and cast stay untouched.
      const samples=new T.Group();
      if(people)rows(samples,U).take(people[0],null,0,false,false);
      const sparks=particles({U,lights,parent:samples});
      sparks.burst({kind:'star',x:0,y:0,z:0});
      sparks.frame(camera,graphics.detail);
      samples.traverse(add);
      for(const s of world.systems)s.warm?.()?.traverse(add);
      scene.traverse(add);
      idle(next);
    });
  }
  let observer;
  function visibilityChanged(){prev=simTime=0;pace.reset();auto?.reset();request()}
  function stopDrawing(){
    if(lost)return;
    lost=true;capture?.(null);capture=null;cancelAnimationFrame(pending);
    if(fence&&gl&&!gl.isContextLost())gl.deleteSync(fence);
    fence=null;
    observer?.disconnect();document.removeEventListener('visibilitychange',visibilityChanged);
    gpuTime?.destroy();gpuScene?.destroy();
  }
  canvas.addEventListener('webglcontextlost',stopDrawing,{once:true});
  const project=vector(0,0,0);
  U.night.value=dusk;
  function request(){
    dirty=true;
    if(!lost&&!pending)pending=requestAnimationFrame(draw);
  }
  refreshDetail=request;
  const pace=pacer();
  let cap=0,resolution=1,auto=null,submission=0;
  let travelLod=false,width=1,height=1,dpr=1;
  let frameMs=0,cpuMs=0,draws=0,triangles=0,resting=false;
  renderer.info.autoReset=false;
  const gpuMs=()=>gpuScene?.gpuMs??gpuTime?.ms??null;
  function stats(){
    return {paused:frozen,idle:resting,fps:frameMs?1000/frameMs:0,frameMs,cpuMs,gpuMs:gpuMs(),
      width,height,outputWidth:canvas.width,outputHeight:canvas.height,scale:width/Math.max(1,Math.floor(w*dpr)),
      preset:graphics.preset,auto:graphics.auto,draws,triangles,renderer:gpu?'webgpu':'webgl'};
  }
  function sizeFrame(){
    const travel=travelLod?Math.min(1,Math.sqrt(258000/(w*h))/dpr):1;
    const scale=resolution*(auto?.scale??1)*travel;
    // Lite draws straight to the canvas. All other paths have a resolve.
    const rebuild=gpu||graphics.effects>0&&develop.hdr;
    const ratio=rebuild?dpr:dpr*scale;
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)){
      renderer.setPixelRatio(ratio);
      renderer.setSize(w,h,false);
    }
    width=Math.max(1,Math.floor(canvas.width*(rebuild?scale:1)));
    height=Math.max(1,Math.floor(canvas.height*(rebuild?scale:1)));
    settled=false;
  }
  function detail(value){
    if(value===travelLod)return;
    travelLod=value;
    if(!value)travelDetail(distant,camera,0,null);
    sizeFrame();
  }
  function applyQuality(){
    const ceiling=software||navigator.deviceMemory<4?0:w<812?2:3;
    graphics=resolveGraphics(setting,custom,ceiling);
    const rung=ladder.indexOf(graphics.preset);
    auto=graphics.dynamic?governor(rung,resolution,graphics.auto?0:rung):null;
    applyStep();
    request();
  }
  function applyStep(){
    if(auto)graphics=resolveGraphics(graphics.auto?'auto':ladder[auto.rung],custom,auto.rung);
    const {tier}=graphics;
    const budget=[1050000,2090000,4250000][tier];
    dpr=Math.min([1,1.5,2.25][tier],Math.max(tier===2?1.34:1,devicePixelRatio||1),Math.sqrt(budget/(w*h)));
    sizeFrame();
    U.fx.value=[.42,.75,1][graphics.effects];
  }
  function fit(instant=false){
    magnification=1;
    base=frame(w,h,stage,shot,side,cue==='blue');
    if(current)base.angle=current.angle+shortest(base.angle-current.angle);
    target={...base};
    if(instant||!current){current={...base};guests.cut=true;gpuScene?.resetCut()}
    request();
  }
  function resize(){
    const W=Math.max(1,canvas.clientWidth),H=Math.max(1,canvas.clientHeight);
    if(w===W&&h===H)return;
    w=W;h=H;
    applyQuality();
    const gaze=(attending()||desk())&&target?{angle:target.angle,tilt:target.tilt}:null;
    fit(true);
    if(gaze){Object.assign(current,gaze);Object.assign(target,gaze)}
  }
  function exploreCamera(){
    const pose=journey.viewpoint(w/h);
    const {x,y,z,tilt,yaw}=pose;
    camera.near=.008;camera.far=191;camera.aspect=w/h;camera.fov=pose.fov;
    camera.updateProjectionMatrix();
    camera.position.set(x,y,z);
    camera.lookAt(x-cos(tilt)*sin(yaw),y-sin(tilt),z-cos(tilt)*cos(yaw));
    if(pose.roll)camera.rotateZ(pose.roll);
    camera.updateMatrixWorld();
    social.frame(camera,yaw,tilt,journey);
    U.theater.value=U.mapView.value=U.fan.value=0;
    U.pov.value=1;U.haze.value=.084;
    U.clearance.value=(journey.first||social.current?.embodied) ? .075 :
      Math.hypot(camera.position.x-journey.x,camera.position.z-journey.z)+.04;
    U.viewDepth.value=7.8;
    U.pixels.value=canvas.height*.5*camera.projectionMatrix.elements[5];
    horizon.value=social.current?.tilt??tilt;
    park.visible=true;arena.visible=false;
    person(journey,{...pose,aspect:w/h,session:social.current,capture:!!capture});props(journey);
    world.frame(camera,graphics.detail);
    trail(journey,camera,graphics.detail,travelLod);
    const source=stages[journey.music];
    const angle=Math.atan2(journey.x-source.x,journey.z-source.z);
    player?.listen?.((social.current?.yaw??yaw)-angle,journey.musicDistance);
    guests(camera,graphics.crowd,false,journey,travelLod);
  }
  // The same attendee steps from the island onto the dance floor. Centre
  // the torso just behind the eyes, so a downward glance shows their
  // pass and shoes without a second camera or a screen-space overlay.
  function onFloor(dt){
    person??=visitor(playerModel,U,lights,renderer,()=>people);
    const gaze=social.current?.yaw??current.angle;
    const eye=eyes(stage,spot);
    hands=reduced?Number(cheer):mix(hands,Number(cheer),1-Math.exp(-dt*10));
    if(!reduced&&graphics.effects>0&&hands>.001){
      // Gentle weight shift while dancing. Rebuild from the gaze every
      // frame so the small rotations never accumulate in the controls.
      camera.rotateX(.008*hands*sin(U.phase.value*PI*2));
      camera.rotateZ(.006*hands*sin(U.phase.value*PI));
      camera.updateMatrixWorld();
    }
    const visitorState={
      x:eye.x+.018*sin(gaze),z:eye.z+.018*cos(gaze),y:eye.y-.2075,
      heading:spot.heading,yaw:gaze,pitch:current.tilt,speed:spot.speed,stride:spot.stride,
      mode:'walk',walking:true,first:true,air:0,lean:0,time:clock,
      dancing:cheer,dance:hands,outfit:journey?.outfit??0,lead:journey?.lead,asMali:journey?.asMali,concert:true,
      near:{color:stage===0&&U.cue.value>.5?'#71ceff':stages[stage].hue}
    };
    person(visitorState,{hero:false,aspect:w/h,session:social.current,capture:!!capture});
  }
  function projection(){
    const {x,y,z,dist,angle,tilt,fov,map,cut,shift,lift}=current;
    camera.aspect=w/h;
    camera.fov=fov;
    const bottom=Math.max(.01,sin(tilt)+Math.tan(fov*PI/360)*(1-lift)*cos(tilt));
    const safePlane=(y+dist*sin(tilt)-(stage===0?2.419:stage===1?1.392:1.031))/bottom;
    // Rejoin the surrounding island on the climb into an aerial view.
    const mixing=desk(),pov=attending()||mixing;
    const listener=mixing?mixPosition:spot;
    U.pov.value=Number(pov);
    if(pov){
      const bearing=stages[stage].angle+Math.atan2(listener.x,listener.z);
      player?.listen?.((social.current?.yaw??angle)-bearing,Math.hypot(listener.x,listener.z));
    }else player?.listen?.();
    const scenic=pov?current.room:current.room*(1.-smooth((tilt-.293)/.156));
    const concert=scenic>.563;
    camera.near=pov?.012:concert?.134:
      Math.max(.045,Math.min(dist-cut-(stage>0?1.428:0),safePlane*(stage>0?.715:.973))*smooth((.284-map)*3.53));
    if(concert&&!display)dressArena();
    arena.visible=concert;park.visible=!concert;
    deck.visible=pov&&concert;
    if(deck.visible&&!deck.children.length)dressBowl();
    if(mixing&&!consoleBoard){
      consoleBoard=consoleMesh(U);
      deck.add(consoleBoard);
    }
    if(consoleBoard)consoleBoard.visible=mixing;
    camera.far=Math.max(190,dist+112);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]=shift;
    camera.projectionMatrix.elements[9]=lift;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const d=dist*cos(tilt);
    const eye=y+dist*sin(tilt);
    if(pov){
      const e=mixing?boothEye:lowerGaze(eyes(stage,spot,!reduced),tilt,angle,spot.speed);
      const bearing=stages[stage].angle+Math.atan2(listener.x,listener.z);
      options.sounds?.update(listener,true,(social.current?.yaw??angle)-bearing,stage);
      camera.position.set(e.x,e.y,e.z);
      camera.lookAt(e.x-cos(tilt)*sin(angle),e.y-sin(tilt),e.z-cos(tilt)*cos(angle));
    }else{
      camera.position.set(x+d*sin(angle),concert?Math.max(eye,2.4+clearance(dist)):eye,z+d*cos(angle));
      camera.lookAt(x,y,z);
    }
    camera.updateMatrixWorld();
    if(attending())social.frame(camera,angle,tilt);
    const panorama=map*smooth((dist-14)/26);
    horizon.value=social.current?.tilt??mix(Math.min(tilt,.211),.143+Math.max(tilt-(.584+clamp((1.14-w/h)*1.46)*.199),0)*.86,panorama);
    U.pixels.value=canvas.height*.5*camera.projectionMatrix.elements[5];
    U.viewDepth.value=pov?Math.hypot(listener.x,listener.z)/cos(base.tilt):dist;
    U.mapView.value=panorama;
    U.theater.value=scenic;
    U.fan.value=current.fan;
    // Move clear of the near branches when leaving the terrace camera.
    const margin=Math.max(Math.abs(shortest(angle-.155))/.091,Math.abs(tilt+.066)/.081,
      Math.abs(x+.071)/1.57,Math.abs(y-5.382)/.76,Math.abs(z+7.6)/.772);
    const leaves=current.fan*smooth((dist-17.71)/.352)*(1-smooth((margin-.08)/.84));
    if(trees){
      trees.visible=concert&&leaves>.001;
      trees.material.uniforms.coverage.value=leaves;
    }
    U.haze.value=(1-panorama)*(stage===4?1.405:stage>0?1.046:.079);
    if(pov)U.haze.value*=.5;
    // Part the crowd around the walker, independent of head bob or lean.
    guests(camera,graphics.crowd,concert,attending()?spot:null,travelLod,mixing,attending()?eyes(stage,spot):undefined);
    if(stage<0)pins(projectMap(camera,w,h,project),angle,base.dist/dist);
  }
  function updateTracing(){
    const index=arena.visible?1:0;
    if(tracing&&!loading[index])streamGrid(index).then(()=>{if(!lost)request()});
    const selected=tracing&&grids[index];
    setField(U,selected);
    U.gi.value=Number(transportReady);
    if(canvas.dataset.bounce!==(transportReady?'on':'off'))canvas.dataset.bounce=transportReady?'on':'off';
    const rayState=gpuScene?.rays.status.state;
    const state=!tracing?'off':gpuScene?rayState==='failed'?'unavailable':rayState==='ready'||rayState==='partial'?'on':'loading':
      selected?'on':selected===false?'unavailable':'loading';
    if(canvas.dataset.tracing!==state){
      canvas.dataset.tracing=state;
      options.traceStatus?.(state);
    }
  }
  function score(){
    const sync=followMusic?transport(player)??transport(options.sounds?.program?.()):null;
    U.playing.value=sync?1:0;
    U.track.value=sync?.track??-1;
    U.motion.value=reduced?0:1;
    U.t.value=clock;
    U.phase.value=reduced?0:sync?.phase??clock*1.24;
    U.beat.value=U.phase.value%1;
    U.thump.value=reduced?.29:sync?.thump??(.31+.153*cos(U.phase.value*6.283));
    U.energy.value=reduced?.47:sync?.energy??.36;
    if(!solar)U.nightfall.value=cue==='blue'?U.night.value:0;
    const blue=cue==='blue'?1:cue==='gold'||reduced?0:sync?.blue??0;
    U.cue.value=Math.max(blue,U.nightfall.value)*U.night.value;
    if(desk()){
      if(palette>=0)U.cue.value=palette;
      const age=(start,still)=>start<0?9:reduced?still:clock-start;
      const punch=Math.exp(-age(flash,.16)*2.2);
      U.deskCue.value.set(1,punch,age(wave,1.56),age(pyro,.889));
      U.energy.value=Math.max(U.energy.value,.728*punch);
    }
  }
  function draw(now){
    // Pipeline and resource creation can throw inside an animation callback,
    // after mount() has already returned to the app.
    try{drawFrame(now)}catch(error){
      if(!gpu||!options.onGpuError)throw error;
      options.onGpuError(error,renderer.frame);
    }
  }
  function drawFrame(now){
    pending=0;
    // The driver can invalidate shader handles before the loss event.
    if(lost||gl?.isContextLost()||document.hidden||gpu&&!gpuScene)return;
    pace.tick(now);
    if(fence){
      if(gpu?!fence.done:gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
        pending=requestAnimationFrame(draw);return;
      }
      if(gl)gl.deleteSync(fence);
      fence=null;
    }
    const dt=prev?Math.max(0,(now-prev)*.001):0;
    const session=social.current;
    const reframing=session&&(session.weight<1||session.pivot<1||session.leaving||session.duet||session.pair||
      session.touch||session.hands||['five','clap'].includes(session.speech?.mouth?.key)&&
        (!session.reply||session.reply.age<2.25));
    // The stationary camera can reuse its visibility list while actors
    // keep animating. Reduced motion also comes to rest between lines.
    const speaking=reduced&&session&&['speaking','caption','silent'].includes(session.speech?.state)&&!session.speech.mouth?.finished;
    const traveling=!!(reframing&&(!reduced||session.leaving||!session.weight)||speaking)||exploring&&!frozen&&journey.moving;
    const sunMoving=solar?.run&&!frozen;
    const moving=traveling||Object.keys(target).some(k=>Math.abs(target[k]-current[k])>.000035)||!solar&&Math.abs(dusk-U.night.value)>.001;
    // The launch can reverse or turn at the dock with zero forward speed.
    // Keep the same moving pixel budget for both directions on slow GPUs.
    const navigating=exploring&&!frozen&&
      (Math.abs(journey.speed)>.002||Math.abs(journey.steer)>.002||
        journey.turn||journey.look||journey.up||journey.mode==='wheel'||drag)||
      (attending()||desk())&&(drag||steering);
    if(travelLod&&!navigating)dirty=true;
    const idle=!dirty&&!moving;
    if(idle&&reduced&&!sunMoving){resting=true;return}
    const limit=software?10:graphics.tier===0?20:graphics.tier===1?30:60;
    const rate=idle?Math.min(cap||limit,limit):cap;
    if(!pace.due(now,rate)){
      pending=requestAnimationFrame(draw);return;
    }
    const start=performance.now();
    if(auto&&prev&&!resting&&!frozen&&!capture&&(!reduced||navigating)&&
      auto.sample(dt*1000,submission,gpuMs(),Math.min(cap||60,pace.refresh),rate)){
      applyStep();
      dirty=true;
    }
    if(gpu)renderer.info.render.calls=renderer.info.render.triangles=0;
    else renderer.info.reset();
    const quick=!!(software&&graphics.tier===0&&navigating&&!capture);
    if(quick!==travelLod){detail(quick);dirty=true}
    if(!reduced&&!frozen)clock+=Math.min(.419,dt);
    social.enabled=attending();
    social.stage=attending()?stage:-1;
    social.advance(reduced);
    const k=reduced||first||software?1:1-Math.exp(-(drag?38:7.64)*Math.max(.012,dt));
    const leaning=attending()&&!reduced&&graphics.effects>0&&(cheer||hands>.001);
    if(moving||dirty||!settled||exploring||leaning||sunMoving||guests.fading){
      for(const prop in current){
        const delta=target[prop]-current[prop];
        current[prop]=Math.abs(delta)<.000035?target[prop]:current[prop]+k*delta;
      }
      if(solar){
        const was=Math.floor(solar.minute);
        advanceSky(solar,frozen?0:dt,U);
        if(was!==Math.floor(solar.minute))options.hour?.(solar.minute);
      }else{
        const difference=dusk-U.night.value;
        U.night.value+=Math.abs(difference)<.001?difference:k*difference;
      }
      U.roam.value=Number(exploring);
      playground.visible=exploring;
      if(exploring){
        score();
        simulate();
        social.enabled=canMeet(journey);
        const closing=world.byId.island?.closing;
        if(U.islandLight.value.x>0){
          U.deskCue.value.set(1,0,9,9);
          U.cue.value=0;
        }else if(closing){
          const {closingMix:f,showTime}=world.byId.island;
          const age=reduced?1.56:showTime%5;
          const ordinary=U.cue.value;
          const palette=closing==='guards'?1:closing==='crowd'?.43:0;
          U.cue.value=ordinary+f*(palette-ordinary);
          U.deskCue.value.set(f,.35*f*U.thump.value,age,reduced?.89:age);
          U.energy.value+=f*(.92-U.energy.value);
        }else U.deskCue.value.set(0,0,9,9);
        exploreCamera();
      }else{
        U.launch.value.w=0;
        projection();
      }
    }
    if(!exploring)score();
    guests.animate(camera,options.sounds);
    options.nearby?.(social);
    // Resolve the action against this frame's guest, even if reduced
    // motion stops drawing until the next input.
    if(exploring)options.status?.(journey);
    U.reclining.value=Number(exploring&&journey.mode==='beach');
    playerModel.visible=exploring||attending();
    if(!playerModel.visible)U.bodyOrigin.value.w=-1;
    if(attending())onFloor(dt);
    if(park.visible)fountain(exploring?journey:null,camera);
    const outage=exploring&&U.islandLight.value.x>0;
    for(const mesh of mainBeams)mesh.visible=!outage;
    skyShow(exploring&&!outage?journey:null,options.sounds);
    updateTracing();
    if(display)display.visible=(!outage&&!attending()&&!desk()&&shot!==1&&U.night.value>.5&&U.cue.value<.5);
    ride(clock,exploring?journey.wheel:undefined);
    if(U.rt.value&&!U.nearTree.value)buildPrecision(U,batches,boats);
    if(park.visible)updateBoatFrames(U,boats);
    U.pixels.value=height*.5*camera.projectionMatrix.elements[5];
    if(travelLod)travelDetail(distant,camera,U.pixels.value,lodMaterial);
    gpuTime?.begin();
    const sunlightChanged=projectSun(camera,graphics.shadows,exploring||attending()||desk()||!!solar);
    projectCast(camera,graphics.shadows,attending()?stages[stage]:
      exploring&&journey.musicDistance<6?stages[journey.music]:null,travelLod);
    const focus=!graphics.focus?null:social.current?.depth?
      {distance:social.current.depth,weight:social.current.weight*(1-.62*social.current.dance)}:
      exploring&&graphics.effects>0?world.conversation.portrait(camera):null;
    if(gpuScene){
      gpuScene.draw({graphics,width,height,tracing,reduced,dt,clock,focus,parkVisible:park.visible});
    }else{
      const cache=graphics.effects===0&&!travelLod&&(!reduced||traveling||sunMoving)&&!capture;
      develop(()=>render(cache,dirty||sunlightChanged||!exploring&&(moving||!settled)),graphics.effects>0,focus,graphics.focus,width,height);
      gpuTime?.end();
    }
    if(capture){
      const done=capture;
      const frame=subject(exploring?journey:null,attending()&&stage===0&&cheer,(x,y,z)=>{
        project.set(x,y,z).project(camera);
        return Math.abs(project.x)<.96&&Math.abs(project.y)<.96&&Math.abs(project.z)<1;
      });
      canvas.toBlob(blob=>done(blob,frame),'image/png');
      capture=null;
    }
    if(gpu)renderer.nextFrame();
    const lensMode=U.hdr.value?'hdr':'standard';
    if(canvas.dataset.lens!==lensMode)canvas.dataset.lens=lensMode;
    // A fountain, a ride and the clock can animate even in reduced motion.
    // On software GPUs queue only one frame from these simulations so a
    // menu action or a photo is never stuck behind a long batch of frames.
    // Firefox can expose Softpipe under a generic label. Bound even
    // isolated updates there without lowering the player's quality preset.
    if(generic||software&&(!reduced||quick||traveling||sunMoving)){
      if(gpu)fence=renderer.fence();
      else{fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()}
    }
    draws=renderer.info.render.calls+(gpuScene?.draws||0);
    triangles=Math.round(renderer.info.render.triangles)+(gpuScene?.draws||0);
    submission=performance.now()-start;
    cpuMs=cpuMs?mix(cpuMs,submission,.12):submission;
    // A reduced-motion view may go minutes between requests. That gap
    // measures how long the user was reading, not how fast the GPU drew.
    if(dt>0&&!frozen&&!resting)frameMs=frameMs?mix(frameMs,dt*1000,.12):dt*1000;
    dirty=false;
    prev=now;
    settled=!moving||k===1;
    if(first){first=false;ready()}
    if(exploring&&!warmed)warm();
    // Menus can still request a frame for a resize, a settings change or
    // a photo. A paused world should never start its own animation loop.
    if(!pending&&!frozen&&(!reduced||sunMoving||traveling||exploring&&journey.moving))pending=requestAnimationFrame(draw);
    resting=!pending&&!frozen;
  }
  const ray=new T.Raycaster(),hit=vector(0,0,0);
  // Let the audience camera descend to eye level. Cameras farther back
  // must clear the raked lawn and the people in the last few rows.
  function clearance(d){
    return .236+.773*smooth((d-9.25)/6.77)+Math.max(0,d-16.2)*.0725;
  }
  function audienceResponse(position){
    if(!reduced)guests.cheer(position,clock);
    options.sounds?.rally?.();
  }
  const api={
    journey,world,camera,uniforms:U,
    get gpu(){return gpuScene},
    get canTalk(){return canTalk()},
    dispose(){stopDrawing();renderer.dispose?.()},
    command(name,down){
      if(!exploring||frozen&&down)return false;
      simulate();
      const used=world.command(name,down);
      request();
      return used;
    },
    social,
    portrait(mode){
      if(!social.current||social.current.leaving)return;
      social.current.portrait=mode;
      social.current.exposure=null;
      request();
    },
    invite(id){return attending()?social.invite(id,camera):null},
    talk(face,speech,seat){
      if(!face||!canTalk())return null;
      const address=seat??(exploring?
        {stage:-1,x:journey.x,z:journey.z,island:journey.island,yaw:journey.yaw}:
        {stage,x:spot.x,z:spot.z,yaw:current.angle});
      if(address.stage!==stage)return null;
      // A saved place may be gone after a map update. Validate the guest
      // and their position before moving the player or changing outfits.
      const session=social.begin(face,address,speech);
      if(!session)return null;
      if(seat){
        // A reunion is an explicit fast travel to the original spot.
        // Restore the floor position before aiming the conversation.
        if(exploring){
          if(!journey.reset(seat,seat.island)){social.end(true);return null}
        }else{
          spot={...startingSpot(stage),x:seat.x,z:seat.z,heading:seat.yaw};
          current.angle=target.angle=seat.yaw;
          current.tilt=target.tilt=.028;
        }
      }
      if(exploring){
        journey.stop();
        journey.vx=journey.vz=journey.speed=journey.lean=journey.dance=0;
        journey.dancing=false;
      }else{
        spot.speed=0;hands=0;cheer=false;
      }
      session.distance=face.distance;
      if(exploring&&journey.first&&session.i===5&&!reduced)
        session.approach=Math.hypot(session.x-journey.x,session.z-journey.z)>.299;
      request();
      return session;
    },
    farewell(instant=false){
      if(exploring&&social.current?.approach){journey.stop();social.current.approach=false}
      social.end(instant);request();
    },
    perform(mask){
      if(!desk())return;
      if(mask===0)resetCues();
      if(mask&3){palette=mask&2?1:0;flash=clock}
      if(mask&4){wave=clock;options.sounds?.rally?.()}
      if(mask&8){pyro=clock;options.sounds?.boom?.(16.4,.07,2.41)}
      request();
    },
    cheer(v){
      if(v&&!cheer&&attending())audienceResponse(eyes(stage,spot));
      cheer=v;request();
    },
    explore(start,first=false){return enter(start,first)},
    pause(v){frozen=v;if(v){journey?.stop();world?.release()}prev=simTime=0;pace.reset();auto?.reset();request()},
    input(...args){
      if(!exploring||frozen)return;
      simulate();
      const idle=!journey.moving;
      journey.move(...args);
      if(idle&&journey.moving)journey.update(.052,reduced,clock);
      request();
    },
    photo(report){
      if(lost||capture)return Promise.resolve(null);
      return new Promise(resolve=>{
        capture=(blob,frame)=>{resolve(blob);if(blob&&frame)report?.(frame,blob)};
        request();
      });
    },
    action(key){
      if(!exploring||frozen)return;
      simulate();
      if(key==='jump')journey.jump();
      else if(key==='use')journey.use();
      else if(key==='dance'){
        journey.groove();
        if(journey.dancing&&journey.musicDistance<9)audienceResponse(journey);
      }
      else if(key==='camera')journey.perspective();
      else if(key==='halt')journey.stop();
      request();
    },
    rotate(dx,dy=0){
      if(exploring){simulate();journey.rotate(dx,dy);request();return}
      target.angle+=dx;
      if(desk()){
        target.angle=clamp(target.angle,base.angle-.98,base.angle+.98);
        target.tilt=clamp(target.tilt+dy,-.541,.912);
        request();return;
      }
      if(attending()){
        target.tilt=clamp(target.tilt+dy,-1.375,1.396);
        request();return;
      }
      if(stage>=0)target.angle=clamp(target.angle,base.angle-.685,base.angle+.685);
      target.tilt=stage<0?clamp(target.tilt+dy,.231,1.292):
        clamp(target.tilt+dy,Math.asin(clamp((stages[stage].y+(target.room?clearance(target.dist):.239)-target.y)/target.dist,-.92,.9)),.89);
      request();
    },
    zoom(factor){
      if(exploring){journey.lens(factor);request();return}
      if(attending()||desk()){
        target.fov=clamp(target.fov/factor,42,base.fov+14);
        request();return;
      }
      if(target.room&&base.dist>12){
        magnification=clamp(magnification*factor,shot===2?.816:.749,1.599);
        const ratio=1/magnification;
        const distance=ratio<=1?base.dist*ratio:base.dist*(1.-(ratio-1.)*(base.dist>20?.664:.389));
        target.dist=distance;
        target.fov=360/PI*Math.atan(Math.tan(base.fov*PI/360)*ratio*base.dist/distance);
      }else{
        target.dist=clamp(target.dist/factor,stage<0?8.32:base.dist*.627,stage<0?base.dist*1.263:base.dist*1.49);
      }
      api.rotate(0);
    },
    walk(right,forward,seconds){
      if(!attending()||!right&&!forward&&!spot.speed)return;
      walk(stage,spot,target.angle,right,forward,seconds);
      request();
    },
    get facingCrowd(){
      return attending()&&cos(target.angle-stages[stage].angle-Math.atan2(spot.x,spot.z))<0;
    },
    // Change the sightline without teleporting to the entrance or
    // interrupting a cheer. Spatial audio follows the actual camera.
    faceCrowd(on,instant=false){
      if(!attending())return;
      const azimuth=Math.atan2(spot.x,spot.z);
      const yaw=stages[stage].angle+(on?PI+.151*azimuth:.87*azimuth);
      target.angle=current.angle+shortest(yaw-current.angle);
      target.tilt=on?.041:base.tilt;
      target.fov=on?base.fov*.914:base.fov;
      if(instant)current={...target};
      request();
    },
    pan(dx,dy){
      if(exploring){
        // Holding Shift for a sprint should never disable mouse look.
        const gain=1.997/Math.min(w,h);
        api.rotate(-dx*gain,dy*gain*.666);return;
      }
      if(attending()){
        const pace=1.73/Math.min(w,h);
        api.walk(dx*pace,-dy*pace);return;
      }
      const c=cos(current.angle),s=sin(current.angle),k=2*Math.tan(current.fov*PI/360)*current.dist/h;
      if(stage<0){
        target.x=clamp(target.x-k*(dx*c+dy*s/Math.sin(current.tilt)),-18,18);
        target.z=clamp(target.z-k*(-dx*s+dy*c/Math.sin(current.tilt)),-13,13);
      }else{
        const span=stage?1.39:3.691;
        target.x=clamp(target.x-k*dx*c,base.x-span,base.x+span);
        target.z=clamp(target.z+k*dx*s,base.z-span,base.z+span);
        target.y=clamp(target.y+k*dy,base.y-.541,base.y+.81);
        api.rotate(0);
      }
      request();
    },
    ground(x,y){
      if(exploring)return -1;
      ray.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera);
      let best=Infinity,selection=-1;
      pickBoxes.forEach((box,i)=>{
        if(ray.ray.intersectBox(box,hit)){
          const d=hit.distanceTo(camera.position);
          if(d<best){best=d;selection=i}
        }
      });
      return selection;
    },
    refresh(){if(reduced)request()},
    wet(on){
      U.wetness.value=gpu&&on?1:0;
      U.rain.value=U.wetness.value*.35;
      guests.cut=true;gpuScene?.resetCut();
      request();
    },
    tracing(on){
      tracing=on;
      guests.cut=true;gpuScene?.resetCut();
      if(on)for(let i=0;i<grids.length;i++){
        if(grids[i]===false){grids[i]=undefined;loading[i]=null}
      }
      request();
    },
    sync(on){followMusic=on;request()},
    steering(v){
      steering=v;
      if(!v&&(travelLod||spot.speed)){spot.speed=0;request()}
    },
    touch(v){drag=v;if(!v&&travelLod)request()},
    focus(i=-1,preset=0,panel=false){
      leaveCrowd();
      const wasAttending=attending()||exploring||desk();
      resetCues();
      if(exploring){journey.stop();world.leave();exploring=false;frozen=false}
      stage=i;shot=preset;side=panel;
      guests.cheer(null);
      cheer=false;hands=0;
      spot=startingSpot(stage);
      // Cut at eye level so the lens never travels through the audience.
      guests.cut=true;gpuScene?.resetCut();
      fit(wasAttending||attending()||desk());
    },
    reset(){
      guests.cut=true;gpuScene?.resetCut();
      if(exploring){
        journey.yaw=journey.heading;journey.pitch=0;journey.zoom=1;request();return;
      }
      spot=startingSpot(stage);fit(attending()||desk());
    },
    north(){target.angle=Math.round(target.angle/(2*PI))*2*PI;request()},
    get minute(){return solar?.minute},
    festivalTime(mode){
      if(solar?.link===mode)return;
      const next=readTime(mode);
      if(!solar&&!next)return;
      if(!next)resetSky(U);
      solar=next;
      request();
    },
    dusk(v){dusk=Number(v);request()},
    motion(v){reduced=!v;request()},
    frameLimit(fps){cap=Number.isFinite(fps)&&fps>0?Math.max(1,fps):0;pace.reset();auto?.reset();request()},
    renderScale(value){
      resolution=Number.isFinite(value)?clamp(value,.5,1):1;
      applyQuality();guests.cut=true;gpuScene?.resetCut();
    },
    stats,
    graphics(choice,values){
      setting=choice;custom=values;
      applyQuality();guests.cut=true;gpuScene?.resetCut();
    },
    quality(v){api.graphics(v)},
    cue(v){const reframe=stage===0&&shot===0&&((cue==='blue')!==(v==='blue'));cue=v;if(reframe)fit();else request()}
  };
  if(gpu){
    renderer.setSize(Math.max(1,canvas.clientWidth),Math.max(1,canvas.clientHeight),false);
    const {createScene}=await import('./gpu/scene.js');
    gpuScene=await createScene({renderer,scene,camera,U,rig,batches,boats,world,
      textures:{day,dusk:sky,visions,botanical},onReady:request});
  }
  observer=new ResizeObserver(resize);
  resize();
  observer.observe(canvas);
  document.addEventListener('visibilitychange',visibilityChanged);
  return api;
}
