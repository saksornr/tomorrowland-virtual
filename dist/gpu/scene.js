// Traced WebGPU frame orchestrator: G-buffer, GTAO/contact shadows, ray-traced
// reflections, half-resolution light beams, transparent overlay, and post chain.
import {T,clamp,mix} from '../model.js';
import {FrameBlock,formats,jitterAt} from './frame.js';
import {createRays} from './rays.js';
import {createPost,stopwatch} from './post.js';

const smoothstep=(a,b,x)=>{
  const t=clamp((x-a)/(b-a));
  return t*t*(3-2*t);
};

// Linear sun and sky colours for noon, sunset, and midnight.
const noonSun=[1.02,.78,.5],duskSun=[.42,.13,.035],moonSun=[.035,.06,.12];
const noonSky=[.36,.45,.6],duskSky=[.05,.055,.11],moonSky=[.007,.011,.03];

export async function createScene({renderer,scene,camera,U,rig,batches,boats,world,textures,onReady}){
  const device=renderer.device,canvas=renderer.domElement;
  const w0=Math.max(1,canvas.width),h0=Math.max(1,canvas.height);
  const frame=new FrameBlock(device);
  const [rays,post]=await Promise.all([
    createRays(device,{width:w0,height:h0,quality:1,uniforms:U}),
    createPost(device,{width:w0,height:h0,outputFormat:renderer.format,quality:1})
  ]);
  rays.setScene({batches}).then(()=>onReady?.()).catch(()=>onReady?.());

  const depthSampler=renderer.sampler({min:'nearest',mag:'nearest'});
  let gW=0,gH=0,gQuality=-1,targets=null,views=null,beamsTex=null,beamsView=null,depthRecord=null,depthSeq=0;
  let forceCut=true,destroyed=false;

  const lastEye=new T.Vector3(),lastForward=new T.Vector3();
  let lastScale=0,lastPortrait=false;
  let lastConcert=-1,lastNight=-1,lastCue=-1,lastNightfall=-1;
  const vpNow=new T.Matrix4(),vpLast=new T.Matrix4();
  const sunDir=new T.Vector3(),forward=new T.Vector3();
  const sunColor=[1,.8,.5],sky=[.3,.4,.6];
  const movers=[];
  let sceneClock=null;

  function destroyTargets(){
    if(targets){
      for(const t of Object.values(targets))t.destroy();
      targets=null;views=null;
    }
    if(beamsTex){beamsTex.destroy();beamsTex=null;beamsView=null}
    depthRecord=null;
  }

  function ensureTargets(w,h,q){
    const resized=w!==gW||h!==gH;
    if(resized){
      destroyTargets();
      const usage=GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING;
      const make=(label,format,width=w,height=h,extra=0)=>device.createTexture({label,size:[width,height],format,usage:usage|extra});
      targets={
        color:make('G-color',formats.color,w,h,GPUTextureUsage.COPY_SRC),
        normal:make('G-normal',formats.normal),
        specular:make('G-specular',formats.specular),
        velocity:make('G-velocity',formats.velocity),
        depth:make('G-depth',formats.depth)
      };
      views=Object.fromEntries(Object.entries(targets).map(([k,t])=>[k,t.createView()]));
      const halfW=Math.ceil(w/2),halfH=Math.ceil(h/2);
      beamsTex=make('Beams',formats.color,halfW,halfH);
      beamsView=beamsTex.createView();
      depthRecord={isGPURecord:true,id:-(++depthSeq),texture:targets.depth,view:views.depth,sampler:depthSampler,filter:false,depth:true};
      gW=w;gH=h;
    }
    if(resized||q!==gQuality){
      gQuality=q;
      rays.resize(w,h,q);
      post.resize({width:w,height:h,outputWidth:w,outputHeight:h,quality:q});
      // post.resize() recreates resolved history on quality changes as well as resizes.
      forceCut=true;
    }
  }

  function collectVehicles(node){
    if(!node?.visible)return;
    if(node.isMesh&&node.userData?.shape&&node.geometry?.attributes?.position&&
      !node.geometry.attributes.position.isInterleavedBufferAttribute&&
      node.geometry.attributes.position.count>=3){
      const g=node.geometry;
      if(!g.boundingSphere)g.computeBoundingSphere();
      if(g.boundingSphere?.radius>.08)movers.push({geometry:g,matrix:node.matrixWorld});
    }
    if(node.children)for(const c of node.children)collectVehicles(c);
  }

  function collectMovers(parkVisible){
    movers.length=0;
    if(parkVisible){
      if(boats){
        for(const b of boats){
          if(b?.group?.visible&&b.batch?.geometry)movers.push({geometry:b.batch.geometry,matrix:b.group.matrixWorld});
        }
      }
      collectVehicles(world?.parent);
    }
    rays.setMoving(movers);
  }

  function draw({quality,tracing,reduced,dt,clock,focus,parkVisible}){
    if(destroyed||renderer.lost)return;
    const w=Math.max(1,canvas.width),h=Math.max(1,canvas.height);
    ensureTargets(w,h,quality);
    U.hdr.value=1;

    camera.layers.enable(0);
    camera.layers.enable(1);
    camera.layers.disable(2);

    const night=U.night.value,concert=U.theater.value,cue=U.cue.value,nightfall=U.nightfall.value;
    const moon=nightfall*(1-concert);
    camera.getWorldDirection(forward);
    const scale=camera.projectionMatrix.elements[5];
    const cut=forceCut||frame.index===0||camera.position.distanceToSquared(lastEye)>4||
      reduced&&!!focus!==lastPortrait||scale>lastScale*1.36||lastScale>scale*1.36||
      forward.dot(lastForward)<.5||concert!==lastConcert||Math.abs(night-lastNight)>.35||
      Math.abs(cue-lastCue)>.5||Math.abs(nightfall-lastNightfall)>.35;
    forceCut=false;

    sunDir.copy(U.sunKey.value).lerp(U.sunsetSun.value,night);
    if(moon>.001)sunDir.lerp(U.moonDirection.value,moon);
    if(sunDir.lengthSq()>1e-6)sunDir.normalize();else sunDir.set(0,1,0);
    const sunIntensity=smoothstep(-.02,.06,sunDir.y)*(1-.5*moon);
    for(let i=0;i<3;i++){
      sunColor[i]=mix(mix(noonSun[i],duskSun[i],night),moonSun[i],moon);
      sky[i]=mix(mix(noonSky[i],duskSky[i],night),moonSky[i],moon);
    }

    vpNow.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const jitter=reduced||cut?[0,0]:jitterAt(frame.index,post.phases);
    const ride=world?.byId?.vehicles?.current;
    const speed=ride?Math.min(1,Math.abs(ride.speed||0)/3):0;
    const moment=frame.index;

    frame.update(camera,{
      width:w,height:h,jitter,sun:sunDir,sunIntensity,sunColor,sky,night,
      time:clock,dt,haze:U.haze.value,cue,nightfall,concert,quality,
      focus:focus?.distance||0,focusStrength:focus?.weight||0,speed,cut
    });

    const last=cut?vpNow:vpLast;
    const encoder=device.createCommandEncoder({label:'Frame'});
    if(rays.profile&&device.features.has('timestamp-query')){
      sceneClock??=stopwatch(device);
      sceneClock.begin();
      renderer.timing=name=>({timestampWrites:sceneClock.time(name)});
    }
    // Assign the cones to layer 2 before collecting the transparent list.
    // Otherwise the first overlay draws them again while writing their depth input.
    const halfW=Math.ceil(w/2),halfH=Math.ceil(h/2);
    rig.prepare(depthRecord,{width:halfW,height:halfH});
    const lists=renderer.renderSurface(encoder,scene,camera,views,{width:w,height:h,jitter,moment,linear:true,now:vpNow,last});
    const shade=post.ambient(encoder,{frame,depth:views.depth,normal:views.normal});

    if(tracing){
      collectMovers(parkVisible);
      const dayView=renderer.texture(textures.day).view;
      const duskView=renderer.texture(textures.dusk).view;
      const noiseView=renderer.texture(U.noiseMap.value).view;
      const visionsView=renderer.texture(textures.visions).view;
      const botanicalView=renderer.texture(textures.botanical).view;
      // Read post.history fresh every frame because post ping-pongs its resolved targets.
      rays.encode(encoder,{
        frame:frame.buffer,color:views.color,normal:views.normal,specular:views.specular,
        velocity:views.velocity,depth:views.depth,previousColor:cut?null:post.history,
        sky:{day:dayView,dusk:duskView},noise:noiseView,
        textures:{visions:visionsView,botanical:botanicalView},
        eye:camera.position,uniforms:U
      });
    }

    renderer.renderBeams(encoder,scene,camera,beamsView,{width:halfW,height:halfH,jitter:[jitter[0]*halfW/w,jitter[1]*halfH/h],moment});

    renderer.renderOver(encoder,lists.transparent,camera,views,{width:w,height:h,jitter,moment,linear:true,now:vpNow,last});

    if(renderer.timing){
      renderer.timing=null;
      sceneClock.end(encoder);
    }
    const output=renderer.context.getCurrentTexture().createView();
    post.encode(encoder,{
      frame,color:views.color,depth:views.depth,normal:views.normal,velocity:views.velocity,
      ambient:shade,beams:beamsView,output,
      state:{
        night,cue,theater:concert,pov:U.pov.value,mapView:U.mapView.value,
        focus,viewDepth:U.viewDepth.value,
        haze:U.haze.value,nightfall,time:clock,reduced,cut,atmosphere:false
      }
    });

    renderer.submit(encoder);
    vpLast.copy(vpNow);
    lastEye.copy(camera.position);
    lastForward.copy(forward);
    lastScale=scale;lastPortrait=!!focus;
    lastConcert=concert;lastNight=night;lastCue=cue;lastNightfall=nightfall;
  }

  return {
    draw,
    resetCut(){forceCut=true},
    rays,post,frame,
    get timings(){return sceneClock?.results??null},
    destroy(){
      if(destroyed)return;
      destroyed=true;
      destroyTargets();
      sceneClock?.destroy();
      rays.destroy();
      post.destroy();
      frame.buffer.destroy();
    }
  };
}
