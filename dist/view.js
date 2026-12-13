import {T,PI,sin,cos,clamp,mix} from './model.js';
import {landscape} from './island.js';
import {awning} from './consciencia.js';
import {venue} from './venues.js';
import {reliefs} from './reliefs.js';
import {landmarks,movement} from './rides.js';
import {audience} from './crowd.js';
import {volumes,decodeVolume,setField} from './tracing.js';
import {ocean} from './ocean.js';
import {worldUniforms,lightField,setVisibility,sceneMaterial,glints,beams} from './lighting.js';
import {stages} from './data.js';
import {addArchitecture,sceneryCache} from './cache.js';
import {bowl,procession} from './arena.js';
import {terrace} from './terrace.js';
import {effects} from './effects.js';
import {buildPrecision,preciseUniforms} from './precision.js';
import {lens} from './lens.js';
import {transport} from './radio.js';

const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const vector=(x,y,z)=>new T.Vector3(x,y,z);
const markerPoints=stages.map((s,i)=>{
  const inset=i?3.21:4.51;
  return vector(s.x+inset*sin(s.angle),s.y+.18,s.z+inset*cos(s.angle));
});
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

async function asset(name){
  const response=await fetch('assets/'+name);
  if(!response.ok)throw Error(name+' could not load');
  return response;
}
async function unpack(name){
  const file=await asset(name);
  return await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export async function mount(canvas,options){
  const {pins=()=>{},player,ready=()=>{}}=options;
  const renderer=new T.WebGLRenderer({canvas,context:options.context,alpha:false,antialias:true,powerPreference:'high-performance'});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.04,310);
  const U=Object.assign(worldUniforms(),preciseUniforms());
  const loader=new T.TextureLoader();
  const loadImages=Promise.all(['dusk','day','fragment','sculptures','limestone','visions','botanical'].map(n=>loader.loadAsync('assets/'+n+'.webp')));
  const depth=asset('reliefs.bin').then(r=>r.arrayBuffer()).then(a=>new Uint8Array(a));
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
  const [sky,day,ceramic,statues,limestone,visions,botanical]=await loadImages;
  limestone.wrapS=limestone.wrapT=visions.wrapS=visions.wrapT=T.RepeatWrapping;
  for(const img of [limestone,ceramic,statues,visions])img.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  Object.assign(U,{botanical:{value:botanical},ceramic:{value:ceramic},statues:{value:statues},limestone:{value:limestone},visions:{value:visions}});
  const horizon=ocean(scene,U,sky,day);
  const materials=[sceneMaterial(U),sceneMaterial(U,{THEATER:1}),sceneMaterial(U,{THEATER:1,SCULPTED:1})];
  const batches=[...landscape(),landmarks()];
  await tick();
  for(let i=0;i<stages.length;i++)batches.push(venue(i));
  batches.push(reliefs(await depth),bowl());
  const park=new T.Group(),arena=new T.Group();
  scene.add(park,arena,awning(U));
  const zones=new Map([[park,[]],[arena,[]],[scene,[]]]);
  const lights=lightField(batches.flatMap(b=>b.lights));
  await tick();
  for(const b of batches){
    lights.illuminate(b);
    const material=materials[b.relief?2:b.venue===0||b.concert?1:0];
    const parent=b.concert?arena:b.venue===0||b.relief?scene:park;
    addArchitecture(parent,b,material);
    zones.get(parent).push(b);
  }
  setVisibility(batches,await baked);
  // Let the world finish loading even on a congested connection. Populate
  // shared vertex buffers in place when the optional detail arrives late.
  let transportReady=false,refreshDetail=()=>{};
  const deliver=indirect.then(data=>{
    if(!data)return;
    setVisibility(batches,data,'transfer');
    transportReady=true;refreshDetail();
  });
  if(tracing)loading[firstGrid].then(()=>refreshDetail());
  await Promise.race([Promise.all([deliver,loading[firstGrid]]),
    new Promise(resolve=>setTimeout(resolve,850))]);
  for(const [parent,list] of zones){
    const flares=list.flatMap(b=>b.flashes),cones=list.flatMap(b=>b.beams);
    if(flares.length)parent.add(glints(flares,U));
    if(cones.length)parent.add(beams(cones,U));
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
  let refreshBoats;
  const flagShow=procession();
  lights.illuminate(flagShow);
  const display=new T.Mesh(flagShow.geometry,materials[1]);arena.add(display);
  const trees=terrace(U);arena.add(trees);
  const guests=audience(scene,lights,U);
  effects(scene,U,park);
  const render=sceneryCache(renderer,scene,camera,U);
  const develop=lens(renderer,camera,U);
  const gl=renderer.getContext(),card=gl.getExtension('WEBGL_debug_renderer_info');
  const software=card&&/swiftshader|llvmpipe|software|lavapipe/i.test(gl.getParameter(card.UNMASKED_RENDERER_WEBGL));
  let w=0,h=0,current,target,base,drag=false,magnification=1;
  let stage=options.stage??-1,shot=options.shot||0,side=false;
  let followMusic=options.sync??true;
  let reduced=!!options.reduced,quality=1,setting=options.quality??'auto',dusk=Number(options.dusk??true),cue='music';
  let dirty=true,pending=0,clock=0,prev=0,first=true,settled=false,fence=null;
  let lost=false;
  canvas.addEventListener('webglcontextlost',()=>{lost=true;cancelAnimationFrame(pending);observer.disconnect()},{once:true});
  const project=vector(0,0,0);
  U.night.value=dusk;
  function request(){
    dirty=true;
    if(!lost&&!pending)pending=requestAnimationFrame(draw);
  }
  refreshDetail=request;
  let ceiling=2,lateFrames=0,regularFrames=0;
  function applyQuality(){
    quality=setting==='auto'?Math.min(ceiling,software||navigator.deviceMemory<4?0:w<812?1:2):Number(setting);
    lateFrames=regularFrames=0;
    const budget=[1050000,2090000,4250000][quality];
    const dpr=Math.min([1,1.5,2.25][quality],Math.max(quality===2?1.34:1,devicePixelRatio||1),Math.sqrt(budget/(w*h)));
    renderer.setPixelRatio(dpr);
    renderer.setSize(w,h,false);
    U.fx.value=[.42,.75,1][quality];
    request();
  }
  function fit(instant=false){
    magnification=1;
    base=frame(w,h,stage,shot,side,cue==='blue');
    if(current)base.angle=current.angle+shortest(base.angle-current.angle);
    target={...base};
    if(instant||!current)current={...base};
    request();
  }
  function resize(){
    const W=Math.max(1,canvas.clientWidth),H=Math.max(1,canvas.clientHeight);
    if(w===W&&h===H)return;
    w=W;h=H;
    applyQuality();
    fit(true);
  }
  function projection(){
    const {x,y,z,dist,angle,tilt,fov,map,cut,shift,lift}=current;
    camera.aspect=w/h;
    camera.fov=fov;
    const bottom=Math.max(.01,sin(tilt)+Math.tan(fov*PI/360)*(1-lift)*cos(tilt));
    const safePlane=(y+dist*sin(tilt)-(stage===0?2.419:stage===1?1.392:1.031))/bottom;
    // Rejoin the surrounding island on the climb into an aerial view.
    const scenic=current.room*(1.-smooth((tilt-.293)/.156));
    const concert=scenic>.563;
    camera.near=concert?.134:
      Math.max(.045,Math.min(dist-cut-(stage>0?1.428:0),safePlane*(stage>0?.715:.973))*smooth((.284-map)*3.53));
    arena.visible=concert;park.visible=!concert;
    camera.far=Math.max(190,dist+112);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]=shift;
    camera.projectionMatrix.elements[9]=lift;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const d=dist*cos(tilt);
    const eye=y+dist*sin(tilt);
    camera.position.set(x+d*sin(angle),concert?Math.max(eye,2.4+clearance(dist)):eye,z+d*cos(angle));
    camera.lookAt(x,y,z);
    camera.updateMatrixWorld();
    const panorama=map*smooth((dist-14)/26);
    horizon.value=mix(Math.min(tilt,.211),.143+Math.max(tilt-(.584+clamp((1.14-w/h)*1.46)*.199),0)*.86,panorama);
    U.pixels.value=canvas.height*.5*camera.projectionMatrix.elements[5];
    U.viewDepth.value=dist;
    U.mapView.value=panorama;
    U.theater.value=scenic;
    U.fan.value=current.fan;
    // Move clear of the near branches when leaving the terrace camera.
    const margin=Math.max(Math.abs(shortest(angle-.155))/.091,Math.abs(tilt+.066)/.081,
      Math.abs(x+.071)/1.57,Math.abs(y-5.382)/.76,Math.abs(z+7.6)/.772);
    const leaves=current.fan*smooth((dist-17.71)/.352)*(1-smooth((margin-.08)/.84));
    trees.visible=concert&&leaves>.001;
    trees.material.uniforms.coverage.value=leaves;
    U.haze.value=(1-panorama)*(stage===4?1.405:stage>0?1.046:.079);
    guests(camera,quality,concert);
    if(stage<0)pins(markerPoints.map(m=>{
      project.copy(m).project(camera);
      return [(1+project.x)*w*.5,(1-project.y)*h*.5,project.z<1&&project.z>0];
    }),angle,base.dist/dist);
  }
  function updateTracing(){
    const index=arena.visible?1:0;
    if(tracing&&!loading[index])streamGrid(index).then(()=>{if(!lost)request()});
    const selected=tracing&&grids[index];
    setField(U,selected);
    U.gi.value=Number(transportReady);
    if(canvas.dataset.bounce!==(transportReady?'on':'off'))canvas.dataset.bounce=transportReady?'on':'off';
    const state=!tracing?'off':selected?'on':selected===false?'unavailable':'loading';
    if(canvas.dataset.tracing!==state){
      canvas.dataset.tracing=state;
      options.traceStatus?.(state);
    }
  }
  function score(){
    const sync=followMusic?transport(player):null;
    U.playing.value=sync?1:0;
    U.track.value=sync?.track??-1;
    U.motion.value=reduced?0:1;
    U.t.value=clock;
    U.phase.value=reduced?0:sync?.phase??clock*1.24;
    U.beat.value=U.phase.value%1;
    U.thump.value=reduced?.29:sync?.thump??(.31+.153*cos(U.phase.value*6.283));
    U.energy.value=reduced?.47:sync?.energy??.36;
    U.cue.value=(cue==='blue'?1:cue==='gold'||reduced?0:sync?.blue??0)*U.night.value;
  }
  function draw(now){
    pending=0;
    if(lost||document.hidden)return;
    if(fence){
      if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
        pending=requestAnimationFrame(draw);return;
      }
      gl.deleteSync(fence);fence=null;
    }
    const dt=prev?Math.max(0,(now-prev)*.001):0;
    const moving=Object.keys(target).some(k=>Math.abs(target[k]-current[k])>.000035)||Math.abs(dusk-U.night.value)>.001;
    const frameLimit=software?10:quality===0?24:quality===1?36:60;
    if(!dirty&&!moving&&(reduced||dt<.955/frameLimit)){
      if(!reduced)pending=requestAnimationFrame(draw);
      return;
    }
    // Ignore shader warmup and isolated stalls. In Auto only, ease the
    // pixel cost when a full window of animation misses its frame budget.
    // A selected preset always takes precedence over the governor.
    if(setting==='auto'&&quality>0&&!dirty&&!moving&&!reduced&&dt>0&&dt<.6){
      regularFrames++;
      if(dt>.055)lateFrames++;
      if(regularFrames>=54){
        if(lateFrames>32){
          ceiling=quality-1;
          applyQuality();
        }
        regularFrames=lateFrames=0;
      }
    }
    if(!reduced)clock+=Math.min(.419,dt);
    const k=reduced||first||software?1:1-Math.exp(-(drag?38:7.64)*Math.max(.012,dt));
    if(moving||dirty||!settled){
      for(const prop in current){
        const delta=target[prop]-current[prop];
        current[prop]=Math.abs(delta)<.000035?target[prop]:current[prop]+k*delta;
      }
      const difference=dusk-U.night.value;
      U.night.value+=Math.abs(difference)<.001?difference:k*difference;
      projection();
    }
    updateTracing();
    score();
    display.visible=(shot!==1&&U.night.value>.5&&U.cue.value<.5);
    ride(clock);
    if(U.rt.value){
      refreshBoats??=buildPrecision(U,batches,boats);
      if(park.visible)refreshBoats();
    }
    develop(()=>render(!reduced&&quality===0,dirty||moving||!settled),quality>0);
    const lensMode=U.hdr.value?'hdr':'standard';
    if(canvas.dataset.lens!==lensMode)canvas.dataset.lens=lensMode;
    if(!reduced&&software){fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()}
    dirty=false;
    prev=now;
    settled=!moving||k===1;
    if(first){first=false;ready()}
    if(!reduced)pending=requestAnimationFrame(draw);
  }
  const ray=new T.Raycaster(),hit=vector(0,0,0);
  // Let the audience camera descend to eye level. Cameras farther back
  // must clear the raked lawn and the people in the last few rows.
  function clearance(d){
    return .236+.773*smooth((d-9.25)/6.77)+Math.max(0,d-16.2)*.0725;
  }
  const api={
    rotate(dx,dy=0){
      target.angle+=dx;
      if(stage>=0)target.angle=clamp(target.angle,base.angle-.685,base.angle+.685);
      target.tilt=stage<0?clamp(target.tilt+dy,.231,1.292):
        clamp(target.tilt+dy,Math.asin(clamp((stages[stage].y+(target.room?clearance(target.dist):.239)-target.y)/target.dist,-.92,.9)),.89);
      request();
    },
    zoom(factor){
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
    pan(dx,dy){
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
    tracing(on){
      tracing=on;
      if(on)for(let i=0;i<grids.length;i++){
        if(grids[i]===false){grids[i]=undefined;loading[i]=null}
      }
      request();
    },
    sync(on){followMusic=on;request()},
    touch(v){drag=v},
    focus(i=-1,preset=0,panel=false){
      stage=i;shot=preset;side=panel;
      fit();
    },
    reset(){fit()},
    north(){target.angle=Math.round(target.angle/(2*PI))*2*PI;request()},
    dusk(v){dusk=Number(v);request()},
    motion(v){reduced=!v;request()},
    quality(v){setting=v;ceiling=2;applyQuality()},
    cue(v){const reframe=stage===0&&shot===0&&((cue==='blue')!==(v==='blue'));cue=v;if(reframe)fit();else request()}
  };
  const observer=new ResizeObserver(resize);
  resize();
  observer.observe(canvas);
  document.addEventListener('visibilitychange',()=>{prev=0;request()});
  return api;
}
