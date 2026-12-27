// Turns the G-buffer into a photograph: ambient occlusion, light in the air,
// temporal anti-aliasing, lens, exposure and film.
//
//   const post=await createPost(device,{width,height,outputFormat,quality});
//   const shade=post.ambient(encoder,{frame,depth,normal});
//   post.encode(encoder,{frame,color,depth,normal,velocity,ambient:shade,beams,output,state});
//
// All inputs are views from docs/gpu.md. `frame` is a FrameBlock or its buffer.
// `beams` is the additive layer of beams.js in the square-root palette, or null.
// `shade` stores visibility and contact shadow, at full or half resolution.
import {atmosphereWGSL,commonWGSL,settingsFloats} from './post-common.wgsl.js';
import {depthWGSL,occlusionWGSL,reduceWGSL,settleWGSL} from './post-ambient.wgsl.js';
import {airWGSL,clearAirWGSL,lightWGSL} from './post-air.wgsl.js';
import {resolveWGSL} from './post-resolve.wgsl.js';
import {apertureWGSL,bokehWGSL,focusWGSL,smearWGSL,softenWGSL,spreadWGSL,tileSize,tilesWGSL} from './post-lens.wgsl.js';
import {adaptWGSL,bins,countWGSL,gatherWGSL,scatterWGSL,streakWGSL} from './post-glow.wgsl.js';
import {filmWGSL} from './post-film.wgsl.js';

// Work per pixel at each quality. The figures are what the chain reads from
// textures at 1080p, which is what limits a laptop GPU.
const levels=[
  {base:1,slices:2,steps:2,shadow:6,air:4,bokeh:24,smear:0,streaks:false,glow:5},
  {base:1,slices:3,steps:3,shadow:10,air:7,bokeh:30,smear:7,streaks:true,glow:6},
  {base:0,slices:3,steps:3,shadow:14,air:10,bokeh:44,smear:13,streaks:true,glow:6}
];
const hdr='rgba16float',clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

export async function createPost(device,{width,height,outputWidth=width,outputHeight=height,outputFormat,quality=1,deferred=false}){
  const U=GPUTextureUsage,B=GPUBufferUsage,S=GPUShaderStage;
  const both=S.FRAGMENT|S.COMPUTE;
  const linear=device.createSampler({label:'Post linear',magFilter:'linear',minFilter:'linear',mipmapFilter:'nearest'});
  const repeat=device.createSampler({label:'Post mist',magFilter:'linear',minFilter:'linear',
    addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'});
  const shared=device.createBindGroupLayout({label:'Post shared',entries:[
    {binding:0,visibility:both,buffer:{}},{binding:1,visibility:both,buffer:{}},
    {binding:2,visibility:both,sampler:{}}]});
  const kinds={
    t:{texture:{sampleType:'float'}},            // filtered texture
    u:{texture:{sampleType:'unfilterable-float'}},
    d:{texture:{sampleType:'depth'}},
    v:{texture:{sampleType:'float',viewDimension:'3d'}},
    s:{sampler:{}},
    r:{buffer:{type:'read-only-storage'}},
    w:{buffer:{type:'storage'}}
  };
  const modules=new Map();
  // inputs: one letter per binding of group 1, from the table above.
  async function pass(name,code,inputs,format,{constants,blend}={}){
    let module=modules.get(code);
    if(!module)modules.set(code,module=device.createShaderModule({label:name,code}));
    const compute=!format;
    const layout=device.createBindGroupLayout({label:name,entries:[...inputs].map((k,binding)=>(
      {binding,visibility:compute?S.COMPUTE:S.FRAGMENT,...kinds[k]}))});
    const common={label:name,layout:device.createPipelineLayout({bindGroupLayouts:[shared,layout]})};
    const pipeline=await(compute?
      device.createComputePipelineAsync({...common,compute:{module,entryPoint:'main',constants}}):
      device.createRenderPipelineAsync({...common,vertex:{module,entryPoint:'screen'},
        fragment:{module,entryPoint:'main',constants,targets:[format].flat().map(format=>({format,blend}))},primitive:{topology:'triangle-list'}}));
    return {name,pipeline,layout,groups:[]};
  }
  const each=make=>Promise.all(levels.map(make));
  const mix={srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha',operation:'add'};
  const started=Object.entries({
    depth:pass('Depth',depthWGSL,'d','r32float'),
    reduce:pass('Depth levels',reduceWGSL,'u','r32float'),
    occlusion:each(q=>pass('Occlusion',occlusionWGSL,'ut','rg8unorm',
      {constants:{base:q.base,slices:q.slices,steps:q.steps,shadowSteps:q.shadow}})),
    settle:pass('Occlusion filter',settleWGSL,'tutu','rg16float'),
    air:each(q=>pass('Air',airWGSL,'utvs',hdr,{constants:{steps:q.air}})),
    clearAir:pass('Air filter',clearAirWGSL,'tutt',hdr),
    light:pass('Light',lightWGSL,'tutttt',hdr),
    resolve:pass('Anti-aliasing',resolveWGSL,'tuttut',[hdr,'r16float']),
    aperture:pass('Aperture',apertureWGSL,'tu',hdr),
    bokeh:each(q=>pass('Bokeh',bokehWGSL,'t',hdr,{constants:{taps:q.bokeh}})),
    soften:pass('Bokeh filter',softenWGSL,'t',hdr),
    focus:pass('Focus',focusWGSL,'tut',hdr),
    tiles:pass('Motion tiles',tilesWGSL,'tu','rg16float'),
    spread:pass('Motion spread',spreadWGSL,'t','rg16float'),
    smear:each(q=>q.smear?pass('Motion blur',smearWGSL,'tutt',hdr,{constants:{taps:q.smear}}):null),
    gather:Promise.all([1,0].map(first=>pass('Glow down',gatherWGSL,'t',hdr,{constants:{first}}))),
    scatter:pass('Glow up',scatterWGSL,'t',hdr,{blend:{color:mix,alpha:mix}}),
    streak:Promise.all([0,1,2].map(stage=>pass('Streaks',streakWGSL,'t',hdr,{constants:{stage}}))),
    count:pass('Meter',countWGSL,'tw'),
    adapt:pass('Exposure',adaptWGSL,'ww'),
    film:pass('Film',filmWGSL,'tttur',outputFormat)
  });
  const P=Object.fromEntries(await Promise.all(started.map(async([k,v])=>[k,await v])));

  const settings=new Float32Array(settingsFloats);
  const buffer=(label,size,usage)=>device.createBuffer({label,size,usage});
  const settingsBuffer=buffer('Post settings',settings.byteLength,B.UNIFORM|B.COPY_DST);
  const binsBuffer=buffer('Meter bins',bins*4,B.STORAGE);
  const meterBuffer=buffer('Meter',16,B.STORAGE|B.COPY_SRC);
  const small=(label,rgba)=>{
    const t=device.createTexture({label,size:[1,1],format:'rgba8unorm',usage:U.TEXTURE_BINDING|U.COPY_DST});
    device.queue.writeTexture({texture:t},new Uint8Array(rgba),{},[1,1]);
    return t;
  };
  const black=small('Nothing',[0,0,0,255]),white=small('No shade',[255,255,128,128]);
  const nothing=black.createView(),unshaded=white.createView();
  const mist=mistTexture(device),mistView=mist.createView();

  let size={},T={},draws=0,q=levels[quality]||levels[1];
  let index=0,imageValid=false,depthValid=false,prepared=false,shot=null,clock=0,dead=false;
  const texture=(label,w,h,format,mips=1)=>{
    const t=device.createTexture({label:'Post '+label,size:[Math.max(1,w),Math.max(1,h)],format,mipLevelCount:mips,
      usage:U.TEXTURE_BINDING|U.RENDER_ATTACHMENT|U.COPY_SRC});
    return {texture:t,view:t.createView(),width:t.width,height:t.height,
      mips:Array.from({length:mips},(_,i)=>t.createView({baseMipLevel:i,mipLevelCount:1}))};
  };
  const free=names=>{
    for(const name of names){
      for(const t of [T[name]].flat())t?.texture.destroy();
      delete T[name];
    }
  };
  const countLevels=(w,h,most)=>clamp(Math.floor(Math.log2(Math.max(w,h)))+1,1,most);
  const forget=()=>{for(const p of Object.values(P).flat())if(p)p.groups.length=0};
  const inner=['pyramid','shade','shaded','haze','air','light','tiles','spread'];
  const outer=['resolved','flicker','glow','streak','aperture','bokeh','work'];
  function resize(next){
    if(dead)return;
    const width=Math.max(1,Math.round(next.width??size.width)),height=Math.max(1,Math.round(next.height??size.height));
    const outputWidth=Math.max(1,Math.round(next.outputWidth??next.width??size.outputWidth));
    const outputHeight=Math.max(1,Math.round(next.outputHeight??next.height??size.outputHeight));
    const wanted=levels[next.quality??levels.indexOf(q)]||q;
    const scaled=width!==size.width||height!==size.height||wanted!==q;
    const fitted=outputWidth!==size.outputWidth||outputHeight!==size.outputHeight||wanted!==q;
    if(!scaled&&!fitted)return;
    q=wanted;size={width,height,outputWidth,outputHeight};
    forget();
    if(scaled){
      free(inner);
      // Always leave a second level for the passes at half resolution.
      const w=Math.max(2,width),h=Math.max(2,height),n=countLevels(w,h,4);
      const hw=Math.ceil(width/2),hh=Math.ceil(height/2);
      const aw=q.base?hw:width,ah=q.base?hh:height;
      const pair=make=>[make(0),make(1)];
      T.pyramid=pair(()=>texture('depth',w,h,'r32float',n));
      T.shade=texture('occlusion',aw,ah,'rg8unorm');
      T.shaded=pair(()=>texture('occlusion history',aw,ah,'rg16float'));
      T.haze=texture('air',hw,hh,hdr);
      T.air=pair(()=>texture('air history',hw,hh,hdr));
      T.light=texture('light',width,height,hdr);
      depthValid=prepared=false;
    }
    if(fitted){
      free(outer);
      const w=outputWidth,h=outputHeight,hw=Math.ceil(w/2),hh=Math.ceil(h/2);
      T.resolved=[texture('history',w,h,hdr),texture('history',w,h,hdr)];
      T.flicker=[texture('flicker',w,h,'r16float'),texture('flicker',w,h,'r16float')];
      T.glow=texture('glow',hw,hh,hdr,clamp(Math.floor(Math.log2(Math.min(hw,hh))),1,q.glow));
      imageValid=false;
    }
  }
  // Conversations and rides need these. Everyone else saves the memory.
  function lazy(name,make){return T[name]??=make()}

  // Timings of the last frames in milliseconds, if the device can measure.
  const watch=device.features.has('timestamp-query')?stopwatch(device):null;
  function group(p,inputs){
    let g=p.groups.find(g=>g.inputs.length===inputs.length&&g.inputs.every((r,i)=>r===inputs[i]));
    if(!g){
      if(p.groups.length>7)p.groups.shift();
      g={inputs,group:device.createBindGroup({label:p.name,layout:p.layout,
        entries:inputs.map((resource,binding)=>({binding,resource:resource instanceof GPUBuffer?{buffer:resource}:resource}))})};
      p.groups.push(g);
    }
    return g.group;
  }
  const frames=new WeakMap();
  let common;
  function begin(frame){
    const block=frame.buffer||frame;
    common=frames.get(block);
    if(!common)frames.set(block,common=device.createBindGroup({label:'Post shared',layout:shared,entries:[
      {binding:0,resource:{buffer:block}},{binding:1,resource:{buffer:settingsBuffer}},{binding:2,resource:linear}]}));
  }
  function draw(encoder,p,view,inputs,loadOp='clear'){
    draws++;
    const run=encoder.beginRenderPass({label:p.name,timestampWrites:watch?.time(p.name),
      colorAttachments:[view].flat().map(view=>({view,loadOp,storeOp:'store',clearValue:[0,0,0,0]}))});
    run.setPipeline(p.pipeline);run.setBindGroup(0,common);run.setBindGroup(1,group(p,inputs));
    run.draw(3);run.end();
  }
  function compute(encoder,p,inputs,x,y){
    const run=encoder.beginComputePass({label:p.name,timestampWrites:watch?.time(p.name)});
    run.setPipeline(p.pipeline);run.setBindGroup(0,common);run.setBindGroup(1,group(p,inputs));
    run.dispatchWorkgroups(x,y);run.end();
  }
  const level=()=>levels.indexOf(q);
  function prepare(encoder,depth){
    const now=T.pyramid[index&1];
    draw(encoder,P.depth,now.mips[0],[depth]);
    for(let i=1;i<now.mips.length;i++)draw(encoder,P.reduce,now.mips[i],[now.mips[i-1]]);
    prepared=true;
  }
  function ambient(encoder,{frame,depth,normal,state}){
    if(dead)return unshaded;
    draws=0;
    if(!state)watch?.begin();
    begin(frame);
    // The scene supplies the whole shot up front. The standalone AO
    // harness can still submit this pass without the rest of the chain.
    shot=state;
    if(state)clock=state.time??clock+1/60;
    write(state||{});
    prepare(encoder,depth);
    const now=T.pyramid[index&1],last=T.pyramid[1-(index&1)],out=T.shaded[index&1];
    draw(encoder,P.occlusion[level()],T.shade.view,[now.view,normal]);
    draw(encoder,P.settle,out.view,[T.shade.view,now.view,T.shaded[1-(index&1)].view,last.view]);
    return out.view;
  }
  function write(state){
    const f=state.focus||{},pov=state.pov||0,still=!!state.reduced;
    const night=state.night??1;
    settings.set([
      size.outputWidth,size.outputHeight,1/size.outputWidth,1/size.outputHeight,
      night,state.cue||0,state.theater||0,state.mapView||0,
      f.distance||0,f.distance?clamp(f.weight||0,0,1):0,state.viewDepth||f.distance||7.8,pov,
      state.exposure??1,state.aberration??1-pov,.012,still?0:1,
      state.haze??.084,state.nightfall||0,state.atmosphere?1:0,clock,
      Math.min(.8,.5+1.4*(1-size.width/size.outputWidth)),.0+(q.streaks?.16*night:0),1,still?0:index,
      imageValid&&!state.cut?1:0,depthValid&&!state.cut?1:0,f.near??f.distance??0,index
    ]);
    device.queue.writeBuffer(settingsBuffer,0,settings);
  }
  // state: night, cue, theater, pov, mapView, focus:{near?,distance,weight}, exposure, cut
  // and optionally viewDepth (distance to the subject), haze, nightfall, time,
  // reduced (no motion blur, still grain), aberration (colour fringes, 0 to 1),
  // atmosphere (true if the scene was drawn without the haze of lighting.js).
  function encode(encoder,{frame,color,depth,normal,velocity,ambient:shade,beams,output,state={}}){
    if(dead)return;
    if(!prepared){draws=0;watch?.begin()}
    begin(frame);
    if(!prepared||shot!==state){
      clock=state.time??clock+1/60;
      write(state);
    }
    if(!prepared)prepare(encoder,depth);
    const a=index&1,b=1-a,now=T.pyramid[a],rays=beams||nothing;
    // At full map height all three air contributions are multiplied by
    // zero. Keep the same half-size grid for joint depth/occlusion taps.
    const air=(state.mapView??0)<1;
    if(air){
      draw(encoder,P.air[level()],T.haze.view,[now.view,rays,mistView,repeat]);
      draw(encoder,P.clearAir,T.air[a].view,[T.haze.view,now.view,T.air[b].view,velocity]);
    }
    draw(encoder,P.light,T.light.view,[color,now.view,normal,shade||unshaded,air?T.air[a].view:nothing,rays]);
    let image=T.resolved[a];
    draw(encoder,P.resolve,[image.view,T.flicker[a].view],[T.light.view,now.view,velocity,T.resolved[b].view,T.pyramid[b].view,T.flicker[b].view]);
    // Every step below takes the image and returns another.
    const work=lazy('work',()=>[]);
    const canvas=()=>{
      const i=work.findIndex(t=>t!==image);
      if(i>=0)return work[i];
      const t=texture('image',size.outputWidth,size.outputHeight,hdr);work.push(t);return t;
    };
    const portrait=settings[9]>.004,wide=!state.pov&&(state.mapView||0)<.99&&level()>0;
    if(state.allowFocus!==false&&(portrait||wide)){
      const w=Math.ceil(size.outputWidth/2),h=Math.ceil(size.outputHeight/2);
      const A=lazy('aperture',()=>texture('aperture',w,h,hdr)),D=lazy('bokeh',()=>texture('bokeh',w,h,hdr));
      draw(encoder,P.aperture,A.view,[image.view,now.view]);
      draw(encoder,P.bokeh[level()],D.view,[A.view]);
      draw(encoder,P.soften,A.view,[D.view]);
      const out=canvas();
      draw(encoder,P.focus,out.view,[image.view,now.view,A.view]);
      image=out;
    }
    if(q.smear&&!state.reduced&&state.blur!==false&&!state.cut){
      lazy('tiles',()=>texture('motion tiles',Math.ceil(size.width/tileSize),Math.ceil(size.height/tileSize),'rg16float'));
      lazy('spread',()=>texture('motion spread',T.tiles.width,T.tiles.height,'rg16float'));
      draw(encoder,P.tiles,T.tiles.view,[velocity,now.view]);
      draw(encoder,P.spread,T.spread.view,[T.tiles.view]);
      const out=canvas();
      draw(encoder,P.smear[level()],out.view,[image.view,now.view,velocity,T.spread.view]);
      image=out;
    }
    const glow=T.glow.mips;
    draw(encoder,P.gather[0],glow[0],[image.view]);
    for(let i=1;i<glow.length;i++)draw(encoder,P.gather[1],glow[i],[glow[i-1]]);
    const m=Math.min(2,glow.length-1),mw=Math.max(1,T.glow.width>>m),mh=Math.max(1,T.glow.height>>m);
    compute(encoder,P.count,[glow[m],binsBuffer],Math.ceil(mw/8),Math.ceil(mh/8));
    compute(encoder,P.adapt,[binsBuffer,meterBuffer],1,1);
    let streaks=nothing;
    if(q.streaks&&settings[21]>.004){
      const s=lazy('streak',()=>[0,1].map(()=>texture('streaks',Math.ceil(size.outputWidth/4),Math.ceil(size.outputHeight/4),hdr)));
      draw(encoder,P.streak[0],s[0].view,[glow[Math.min(1,glow.length-1)]]);
      draw(encoder,P.streak[1],s[1].view,[s[0].view]);
      draw(encoder,P.streak[2],s[0].view,[s[1].view]);
      streaks=s[0].view;
    }
    for(let i=glow.length-2;i>=0;i--)draw(encoder,P.scatter,glow[i],[glow[i+1]],'load');
    draw(encoder,P.film,output,[image.view,glow[0],streaks,now.view,meterBuffer]);
    watch?.end(encoder);
    imageValid=depthValid=true;prepared=false;shot=null;
    index++;
  }
  if(!deferred)resize({width,height,outputWidth,outputHeight});
  return {
    resize,ambient,encode,
    get draws(){return draws},
    get gpuMs(){return watch?.elapsed??null},
    get geometry(){return watch?.geometry??null},
    // Use the existing post readback for the entire GPU interval. The
    // enclosing timestamps include reflections without splitting compute.
    start(){watch?.begin()},
    timing:watch?name=>({timestampWrites:watch.time(name)}):null,
    // Linear colour of the last finished frame, for reflections.
    get history(){return T.resolved[1-(index&1)].view},
    // How many different jitter offsets the anti-aliasing can use.
    get phases(){return clamp(Math.ceil(8*(size.outputWidth*size.outputHeight)/(size.width*size.height)),8,32)},
    get timings(){return watch?.results||null},
    // For debugging and for tests.
    get textures(){return {...T,meter:meterBuffer}},
    destroy(){
      if(dead)return;
      dead=true;forget();free(inner);free(outer);watch?.destroy();
      for(const t of [settingsBuffer,binsBuffer,meterBuffer,black,white,mist])t.destroy();
    }
  };
}
// A small tiling volume of smooth noise.
function mistTexture(device){
  const n=32,data=new Uint8Array(n**3);
  let seed=11;
  const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  for(const [cells,gain] of [[4,.55],[8,.3],[16,.15]]){
    const grid=Float32Array.from({length:cells**3},rand),k=cells/n;
    const at=(x,y,z)=>grid[x%cells+cells*(y%cells+cells*(z%cells))];
    const smooth=f=>f*f*(3-2*f),lerp=(a,b,f)=>a+(b-a)*f;
    for(let z=0,o=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++,o++){
      const X=Math.floor(x*k),Y=Math.floor(y*k),Z=Math.floor(z*k);
      const u=smooth(x*k-X),v=smooth(y*k-Y),w=smooth(z*k-Z);
      const side=z=>lerp(lerp(at(X,Y,z),at(X+1,Y,z),u),lerp(at(X,Y+1,z),at(X+1,Y+1,z),u),v);
      data[o]+=255*gain*lerp(side(Z),side(Z+1),w);
    }
  }
  const texture=device.createTexture({label:'Post mist',size:[n,n,n],dimension:'3d',format:'r8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  device.queue.writeTexture({texture},data,{bytesPerRow:n,rowsPerImage:n},[n,n,n]);
  return texture;
}
// Timestamps around each pass, read back a few frames later.
export function stopwatch(device){
  const most=48,B=GPUBufferUsage;
  const set=device.createQuerySet({label:'Post timing',type:'timestamp',count:most*2});
  const raw=device.createBuffer({label:'Post timing',size:most*16,usage:B.QUERY_RESOLVE|B.COPY_SRC});
  const spare=Array.from({length:3},()=>({names:[],buffer:device.createBuffer(
    {label:'Post timing',size:most*16,usage:B.MAP_READ|B.COPY_DST})}));
  const waiting=[],results={},geometry={};
  let elapsed=null;
  let names=[],dead=false;
  function read(slot){
    slot.buffer.mapAsync(GPUMapMode.READ).then(()=>{
      const t=new BigInt64Array(slot.buffer.getMappedRange()),sum={};
      slot.names.forEach((name,i)=>{sum[name]=(sum[name]||0)+Math.max(0,Number(t[2*i+1]-t[2*i]))/1e6});
      const span=Number(t[slot.names.length*2-1]-t[0])/1e6;
      if(span>0)elapsed=span;
      slot.buffer.unmap();
      geometry.total=0;
      for(const name of ['surface','beams','transparent']){
        if(name in sum){
          geometry[name]=(geometry[name]??sum[name])*.8+sum[name]*.2;
          geometry.total+=geometry[name];delete sum[name];
        }else delete geometry[name];
      }
      let total=0;
      for(const name in sum){total+=sum[name];results[name]=(results[name]??sum[name])*.8+sum[name]*.2}
      for(const name in results)if(!(name in sum)&&name!=='total')delete results[name];
      results.total=(results.total??total)*.8+total*.2;
      if(!dead)spare.push(slot);
    }).catch(()=>{});
  }
  return {
    results,geometry,
    get elapsed(){return elapsed},
    // The copies of the previous frame have been submitted by now.
    begin(){names=[];while(waiting.length)read(waiting.shift())},
    time(name){
      const i=names.length;
      if(i>=most)return undefined;
      names.push(name);
      return {querySet:set,beginningOfPassWriteIndex:2*i,endOfPassWriteIndex:2*i+1};
    },
    end(encoder){
      const slot=spare.shift();
      if(!slot||!names.length)return;
      encoder.resolveQuerySet(set,0,names.length*2,raw,0);
      encoder.copyBufferToBuffer(raw,0,slot.buffer,0,names.length*16);
      slot.names=names;waiting.push(slot);
    },
    destroy(){dead=true;set.destroy();raw.destroy();for(const s of [...spare,...waiting])s.buffer.destroy()}
  };
}
