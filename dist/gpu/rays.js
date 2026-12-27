// Ray-traced reflections for the WebGPU renderer.
//
//   const rays=await createRays(device,{width,height,quality,uniforms});
//   rays.setScene({batches});                    // once, builds in a worker
//   rays.setMoving([{geometry,matrix}]);         // every frame, matrix is a T.Matrix4
//   rays.encode(encoder,{frame,color,normal,specular,velocity,depth,
//     previousColor,sky:{day,dusk},noise,textures:{visions,botanical}});
//   rays.resize(width,height,quality);
//
// Call encode() after the opaque surfaces and before anything transparent. It
// adds the reflections to `color` in a render pass of its own. With
// {compose:false} it leaves `color` alone, and the caller adds
// addReflection() from responseWGSL, or calls rays.compose() later.
//
// Inputs. All are views of the targets in docs/gpu.md, at full size.
//   frame          the GPUBuffer of a FrameBlock, updated for this frame
//   color          rgba16float, RENDER_ATTACHMENT|TEXTURE_BINDING
//   normal, specular, velocity, depth   TEXTURE_BINDING
//   previousColor  last frame's scene-linear picture in any float format and
//                  size, with or without transparent things. null on a cut:
//                  hits on the screen then use this frame's `color`.
//   sky            the panoramas `day` and `dusk`, uploaded with flipY as three.js does
//   noise          the 256 pixel noiseMap of lighting.js. Optional.
//   textures       `visions` (the show on the screens) and `botanical` (leaf
//                  cut-outs), with mips. Optional: leaves are solid cards without.
//   uniforms       worldUniforms() of lighting.js, for the sun, moon and show.
//                  Pass it here or once to createRays().
//
// A material should write its F0 and roughness to the G-buffer and leave out
// environment reflections of its own, but keep the direct highlights of the
// sun, moon and lamps: the discs of the sun and moon are not in the traced
// sky. The sea may be drawn as a backdrop without depth. Pixels of class 2 at
// depth 1 are taken to lie on the plane y=0.
//
// output is rgba16float at full size: rgb linear radiance arriving along the
// reflection, a confidence, which fades out for rough surfaces. It is valid
// from the first frame. Until the tree of the island is ready, rays that
// leave the screen see the sky.
//
// quality 0  half size, screen and sky only
//         1  half size, with the island
//         2  full size, with shadow rays at the hits
//
// The passes of a frame:
//   pyramid   nearest depth in cells of 2 to 128 pixels
//   march     choose a direction (visible GGX normals, blue noise), look on screen
//   trace     closest hit in the island for the rays that are left
//   shade     light those hits, or take the sky
//   resolve   share rays between neighbours, weighted by the lobe of each pixel
//   temporal  accumulate along the surface or along the mirrored image
//   filter    smooth what is still noisy
//   enlarge   from half size back to every pixel
import {T,random} from '../model.js';
import {builder,meshArrays,zones,zoneOf} from './bvh.js';
import * as code from './rays.wgsl.js';
export {responseWGSL} from './rays.wgsl.js';

const {max,min,ceil}=Math;
const {COMPUTE,FRAGMENT,VERTEX}=globalThis.GPUShaderStage||{};
const {STORAGE,UNIFORM,COPY_DST,COPY_SRC,INDIRECT,QUERY_RESOLVE,MAP_READ}=globalThis.GPUBufferUsage||{};
const SAMPLED=4,WRITTEN=8,UPLOAD=2; // TEXTURE_BINDING, STORAGE_BINDING, COPY_DST
const every=()=>COMPUTE|FRAGMENT|VERTEX;
const tick=()=>new Promise(done=>setTimeout(done));

// Four growing buffers hold every tree, one behind the other.
class Forest{
  constructor(device){
    this.device=device;
    this.stores=[['nodes',80,16],['tris',24,8],['refs',8,8],['verts',16,16]].map(([name,bytes])=>
      ({name,bytes,used:0,size:0,buffer:null}));
    this.version=0;this.failed=false;
    for(const s of this.stores)this.fit(s,16);
  }
  fit(s,count){
    const need=(s.used+count)*s.bytes;
    if(need<=s.size)return true;
    const limit=min(this.device.limits.maxStorageBufferBindingSize,this.device.limits.maxBufferSize);
    if(need>limit)return false;
    const size=ceil(min(limit,max(need,s.used?need*1.25:need))/256)*256;
    const buffer=this.device.createBuffer({label:'Rays '+s.name,size,usage:STORAGE|COPY_DST|COPY_SRC});
    const old=s.buffer;
    if(old&&s.used){
      const e=this.device.createCommandEncoder();
      e.copyBufferToBuffer(old,0,buffer,0,s.used*s.bytes);
      this.device.queue.submit([e.finish()]);
    }
    s.buffer=buffer;s.size=size;this.version++;
    old?.destroy();
    return true;
  }
  // Upload in slices, so that no single frame carries all of it.
  async add(tree,alive){
    const [nodes,tris,,verts]=this.stores;
    const data=[tree.nodes,tree.tris,tree.refs,tree.verts];
    const counts=[tree.nodes.length/20,tree.tris.length/6,tree.refs.length/2,tree.verts.length/4];
    for(let i=0;i<4;i++)if(!this.fit(this.stores[i],counts[i]))throw Error('The scene exceeds the storage buffer limit');
    const base=[nodes.used,tris.used,verts.used];
    const first=this.stores.map(s=>s.used);
    this.stores.forEach((s,i)=>{s.used+=counts[i]});
    for(let i=0;i<4;i++)await this.write(this.stores[i],first[i],data[i],alive);
    return {base,origin:tree.origin,scale:tree.scale,vertices:counts[3]};
  }
  async write(store,first,words,alive){
    const slice=1<<20;
    for(let at=0;at<words.length;at+=slice){
      const n=min(slice,words.length-at);
      this.device.queue.writeBuffer(store.buffer,first*store.bytes+at*4,words,at,n);
      if(words.length>slice/4){await tick();if(!alive())throw Error('stopped')}
    }
  }
  destroy(){for(const s of this.stores)s.buffer?.destroy()}
}

export async function createRays(device,{width,height,quality=1,uniforms=null,deferred=false}){
  const q=device.queue;
  const shapes=layouts(device);
  const status={state:'loading',trees:0,error:null,stats:[],timings:null,rays:0};
  const jobs=builder(),forest=new Forest(device);
  const block=new ArrayBuffer(240),F=new Float32Array(block),W=new Uint32Array(block);
  const blockBuffer=device.createBuffer({label:'Rays',size:240,usage:UNIFORM|COPY_DST});
  const moverData=new ArrayBuffer(96*code.MOVERS),MF=new Float32Array(moverData),MW=new Uint32Array(moverData);
  const moverBuffer=device.createBuffer({label:'Rays movers',size:moverData.byteLength,usage:UNIFORM|COPY_DST});
  const smoothly=device.createSampler({addressModeU:'repeat',addressModeV:'clamp-to-edge',minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
  const tiled=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
  const texel=(label,bytes)=>{
    const t=device.createTexture({label,size:[1,1],format:'rgba8unorm',usage:SAMPLED|UPLOAD});
    q.writeTexture({texture:t},new Uint8Array(bytes),{},[1,1]);
    return t.createView();
  };
  const white=texel('White',[255,255,255,255]),grey=texel('Grey',[89,54,16,255]);
  const blue=device.createTexture({label:'Blue noise',size:[64,64],format:'rgba8unorm',usage:SAMPLED|UPLOAD});
  const blueView=blue.createView();
  const scatter=a=>q.writeTexture({texture:blue},a,{bytesPerRow:256},[64,64]);
  {
    const rand=random(9),a=new Uint8Array(4*64*64);
    for(let i=0;i<a.length;i++)a[i]=rand(0,256);
    scatter(a);
  }
  let closed=false;
  jobs.noise().then(a=>{if(!closed)scatter(a)}).catch(()=>{});
  let spare=null;
  function grain(){
    if(!spare){
      const rand=random(62),a=new Uint8Array(4*256*256);
      for(let i=0;i<a.length;i++)a[i]=Math.floor(rand(0,256));
      const t=device.createTexture({label:'Noise',size:[256,256],format:'rgba8unorm',usage:SAMPLED|UPLOAD});
      q.writeTexture({texture:t},a,{bytesPerRow:1024},[256,256]);
      spare=t.createView();
    }
    return spare;
  }

  // ---------------------------------------------------------------- Pipelines
  const compute=async(name,source,groups,entryPoint='main')=>{
    const module=device.createShaderModule({label:'Rays '+name,code:source});
    return [name,await device.createComputePipelineAsync({label:'Rays '+name,layout:device.createPipelineLayout({bindGroupLayouts:groups}),
      compute:{module,entryPoint}})];
  };
  const {shared,island,own}=shapes;
  const pipes=Object.fromEntries(await Promise.all([
    compute('pyramid',code.pyramidWGSL,[own.pyramid],'fine'),
    compute('coarse',code.pyramidCoarseWGSL,[own.coarse],'coarse'),
    compute('panorama',code.panoramaWGSL,[shared,own.panorama],'bake'),
    compute('shrink',code.shrinkWGSL,[own.shrink],'shrink'),
    compute('march',code.marchWGSL,[shared,own.march]),
    compute('args',code.argsWGSL,[own.args]),
    compute('open',code.openWGSL,[shared,own.open]),
    compute('resolve',code.resolveWGSL,[shared,own.resolve]),
    compute('temporal',code.temporalWGSL,[shared,own.temporal]),
    compute('filter',code.filterWGSL,[shared,own.filter]),
    compute('enlarge',code.enlargeWGSL,[shared,own.enlarge])
  ]));
  const composeModule=device.createShaderModule({label:'Rays compose',code:code.composeWGSL});
  const over={srcFactor:'one',dstFactor:'one',operation:'add'};
  const compose=await device.createRenderPipelineAsync({label:'Rays compose',
    layout:device.createPipelineLayout({bindGroupLayouts:[own.compose]}),
    vertex:{module:composeModule,entryPoint:'cover'},
    fragment:{module:composeModule,entryPoint:'add',targets:[{format:'rgba16float',blend:{color:over,alpha:over}}]},
    primitive:{topology:'triangle-list'}});
  // The two large shaders may take a second. The first frames do without.
  Promise.all([compute('trace',code.traceWGSL,[shared,own.trace,island]),compute('shade',code.shadeWGSL,[shared,own.shade,island])])
    .then(list=>Object.assign(pipes,Object.fromEntries(list))).catch(e=>{status.error=String(e.message||e);status.state='failed'});

  // ---------------------------------------------------------------- Targets
  const PANORAMA=[512,256],panorama=device.createTexture({label:'Sky panorama',size:PANORAMA,format:'rgba16float',mipLevelCount:7,usage:SAMPLED|WRITTEN});
  const panoramaView=panorama.createView();
  const levels=Array.from({length:7},(_,i)=>panorama.createView({baseMipLevel:i,mipLevelCount:1}));
  let size=null,half=0,textures=[];
  function release(){
    for(const t of textures)t.destroy();
    size?.queue.destroy();size?.hits?.destroy();size?.args.destroy();
    textures=[];groups.clear();size=null;
  }
  function resize(w,h,wanted=quality){
    w=max(1,Math.floor(w));h=max(1,Math.floor(h));quality=wanted;
    let scale=quality>=2?1:2;
    // A hit takes 16 bytes. Fall back to half size where that is too much.
    if(scale===1&&w*h*16>min(device.limits.maxStorageBufferBindingSize,device.limits.maxBufferSize))scale=2;
    if(size&&size.w===w&&size.h===h&&size.scale===scale){
      if(!quality&&size.hits){size.hits.destroy();size.hits=null;groups.clear()}
      return;
    }
    release();
    const tw=ceil(w/scale),th=ceil(h/scale),n=tw*th;
    const make=(label,format,W=tw,H=th,mipLevelCount=1)=>{
      const t=device.createTexture({label:'Rays '+label,size:[W,H],format,mipLevelCount,usage:SAMPLED|WRITTEN|(label==='output'?COPY_SRC_TEXTURE:0)});
      textures.push(t);
      return t;
    };
    const pw=ceil(w/128)*64,ph=ceil(h/128)*64,pyramid=make('pyramid','r32float',pw,ph,code.LEVELS);
    const view=(...a)=>make(...a).createView();
    size={w,h,tw,th,scale,pw,ph,
      pyramid:pyramid.createView(),cells:Array.from({length:code.LEVELS},(_,i)=>pyramid.createView({baseMipLevel:i,mipLevelCount:1})),
      ray:view('directions','rg32uint'),light:view('light','rgba16float'),resolved:view('resolved','rgba16float'),
      history:[view('history','rgba16float'),view('history','rgba16float')],traits:[view('traits','rgba32uint'),view('traits','rgba32uint')],
      output:view('output','rgba16float'),
      queue:device.createBuffer({label:'Rays queue',size:4*n+16,usage:STORAGE|COPY_DST}),
      args:device.createBuffer({label:'Rays count',size:16,usage:STORAGE|INDIRECT|COPY_SRC})};
    if(scale===2){size.smooth=size.output;size.output=view('output','rgba16float',w,h)}
  }

  // Bind groups are kept as long as their resources stay the same. Views that
  // alternate between frames settle after two.
  const groups=new Map();
  function group(name,layout,list){
    let known=groups.get(name);
    if(!known)groups.set(name,known=[]);
    for(const g of known)if(g.list.every((r,i)=>r===list[i]))return g.group;
    const g={list,group:device.createBindGroup({label:'Rays '+name,layout,entries:list.map((r,binding)=>
      ({binding,resource:r instanceof GPUBuffer?{buffer:r}:r}))})};
    known.unshift(g);
    if(known.length>6)known.pop();
    return g.group;
  }

  // ---------------------------------------------------------------- Scene
  const trees=zones.map(()=>null);
  let current=0,meshes=null,lightVersion='';
  const versions=()=>meshes?meshes.map(b=>(b.geometry.attributes.transfer?.version||0)+'.'+(b.geometry.attributes.access?.version||0)).join():'';
  const gather=async(list,alive)=>{
    const out=[];
    for(const b of list){out.push(meshArrays(b.geometry));await tick();if(!alive())throw Error('stopped')}
    return out;
  };
  async function setScene({batches}){
    const run=++current,alive=()=>run===current&&!closed;
    meshes=batches;lightVersion=versions();
    status.state='building';
    try{
      for(const [i,zone] of zones.entries()){
        const list=batches.filter(b=>zoneOf(b)===zone);
        if(!list.length)continue;
        const attempt=async()=>jobs.build(await gather(list,alive),{sea:true});
        // A worker that cannot start fails its first job. Build here instead.
        const tree=await attempt().catch(e=>{if(e.message!=='worker')throw e;return attempt()});
        if(!alive())return;
        trees[i]=await forest.add(tree,alive);
        trees[i].zone=zone;
        status.stats.push({zone,...tree.stats});status.trees++;
        status.state='partial';
      }
      if(alive())status.state='ready';
    }catch(e){
      if(e.message==='stopped')return;
      status.state='failed';status.error=String(e.message||e);
    }
  }
  // Baked light can arrive after the tree. Refresh the vertices in place.
  let relighting=false;
  async function followLight(){
    if(relighting||status.state!=='ready')return;
    const seen=versions();
    if(seen===lightVersion)return;
    relighting=true;lightVersion=seen;
    const run=current,alive=()=>run===current&&!closed;
    try{
      for(const t of trees)if(t){
        const verts=await jobs.relight(await gather(meshes.filter(b=>zoneOf(b)===t.zone),alive));
        if(!alive())return;
        await forest.write(forest.stores[3],t.base[2],verts,alive);
      }
    }catch{}finally{relighting=false}
  }

  const known=new WeakMap(),center=new T.Vector3(),inverse=new T.Matrix4();
  const slots=Array.from({length:code.MOVERS},()=>({x:0,y:0,z:0,r:0,far:0,item:null,tree:null}));
  let moving=[],line=Promise.resolve();
  function treeFor(geometry){
    let entry=known.get(geometry);
    if(!entry){
      known.set(geometry,entry={tree:null});
      const pos=geometry.attributes.position;
      if(pos?.array?.length>=9&&!pos.isInterleavedBufferAttribute)
        line=line.then(async()=>{
          if(closed)return;
          const attempt=()=>jobs.build([meshArrays(geometry)]);
          entry.tree=await forest.add(await attempt().catch(e=>{if(e.message!=='worker')throw e;return attempt()}),()=>!closed);
        }).catch(e=>{status.error??=String(e.message||e)});
    }
    return entry.tree;
  }
  function placeMovers(eye){
    let n=0,far=0;
    for(const item of moving){
      const tree=treeFor(item.geometry);
      if(!tree)continue;
      const g=item.geometry;
      if(!g.boundingSphere)g.computeBoundingSphere();
      const {matrix}=item;
      center.copy(g.boundingSphere.center).applyMatrix4(matrix);
      const r=g.boundingSphere.radius*matrix.getMaxScaleOnAxis();
      if(!(r>0))continue;
      const d=center.distanceTo(eye)-r;
      let s;
      if(n<slots.length)s=slots[n++];
      else{
        // Full: replace the farthest if this one is closer.
        s=slots[0];
        for(const c of slots)if(c.far>s.far)s=c;
        if(s.far<=d)continue;
      }
      s.x=center.x;s.y=center.y;s.z=center.z;s.r=r*1.001+1e-4;s.far=d;s.item=item;s.tree=tree;
    }
    if(!n){F.fill(0,32,36);return 0}
    center.set(0,0,0);
    for(let i=0;i<n;i++){center.x+=slots[i].x/n;center.y+=slots[i].y/n;center.z+=slots[i].z/n}
    for(let i=0;i<n;i++){
      const s=slots[i],o=24*i,e=inverse.copy(s.item.matrix).invert().elements;
      for(let r=0;r<3;r++)for(let c=0;c<4;c++)MF[o+4*r+c]=e[4*c+r];
      MF[o+12]=s.x;MF[o+13]=s.y;MF[o+14]=s.z;MF[o+15]=s.r;
      MW[o+16]=s.tree.base[0];MW[o+17]=s.tree.base[1];MW[o+18]=s.tree.base[2];MW[o+19]=1;
      MF.set(s.tree.origin,o+20);MF[o+23]=s.tree.scale;
      far=max(far,Math.hypot(s.x-center.x,s.y-center.y,s.z-center.z)+s.r);
      s.item=null;
    }
    F[32]=center.x;F[33]=center.y;F[34]=center.z;F[35]=far;
    q.writeBuffer(moverBuffer,0,moverData,0,96*n);
    return n;
  }

  // ---------------------------------------------------------------- Frame
  let U=uniforms,index=0,skyKey='',skyAge=0;
  const value=(name,other)=>U?.[name]?.value??other;
  const sunKey=new T.Vector3(-.6106,.6191,-.4939).normalize(),dusk=new T.Vector3(-.45,.123,-.885).normalize(),
    moon=new T.Vector3(-.738,.302,-.866).normalize(),origin=new T.Vector3();
  function describe(o,traced){
    const direction=(at,v,w)=>{F[at]=v.x;F[at+1]=v.y;F[at+2]=v.z;F[at+3]=w};
    F[0]=size.tw;F[1]=size.th;F[2]=1/size.tw;F[3]=1/size.th;
    W[4]=size.w;W[5]=size.h;W[6]=size.scale;W[7]=index;
    direction(8,value('sunKey',sunKey),value('clockSky',0));
    direction(12,value('sunsetSun',dusk),value('roam',1));
    direction(16,value('moonDirection',moon),value('mapView',0));
    F[20]=value('thump',.3);F[21]=value('energy',.4);F[22]=value('phase',0);F[23]=value('playing',0);
    F[24]=value('fan',0);F[25]=value('viewDepth',7.8);F[26]=90;F[27]=Number(!!o.previousColor);
    W[28]=traced?placeMovers(o.eye||value('cameraPosition',origin)):0;
    W[29]=Number(quality>=2);W[30]=Number(traced);W[31]=Number(size.scale===1);
    for(let i=0;i<3;i++){
      const t=trees[i],a=36+8*i;
      W[a+3]=Number(!!t);
      if(!t)continue;
      W[a]=t.base[0];W[a+1]=t.base[1];W[a+2]=t.base[2];
      F.set(t.origin,a+4);F[a+7]=t.scale;
    }
    q.writeBuffer(blockBuffer,0,block);
  }
  const timer=device.features.has('timestamp-query')?clock(device,status):null;
  function encode(encoder,o){
    if(!size||closed)return output();
    if(o.uniforms)U=o.uniforms;
    if(index%30===29)followLight();
    const traced=!!(quality>0&&pipes.trace&&pipes.shade&&trees.some(Boolean));
    describe(o,traced);
    const {frame,color,normal,specular,velocity,depth}=o,previous=o.previousColor||color;
    const common=sky=>[frame,blockBuffer,smoothly,tiled,o.sky.day,o.sky.dusk,o.noise||grain(),sky,o.textures?.visions||grey,o.textures?.botanical||white];
    const main=group('shared',shared,common(panoramaView));
    const timing=rays.profile&&timer?.start();
    let pass=null;
    const stage=(name,pipeline,sets,x,y)=>{
      if(!pass||timing){pass?.end();pass=encoder.beginComputePass({label:'Rays '+name,...timing?timer.writes(name):{}})}
      pass.setPipeline(pipeline);
      sets.forEach((s,i)=>pass.setBindGroup(i,s));
      if(x instanceof GPUBuffer)pass.dispatchWorkgroupsIndirect(x,0);else pass.dispatchWorkgroups(x,y);
    };
    encoder.clearBuffer(size.queue,0,4);

    // The panorama follows the light at once and the drifting clouds lazily.
    const key=U?['night','nightfall','cue','theater','roam','mapView','haze'].map(k=>value(k,0).toFixed(2)).join()+
      value('sunKey',sunKey).x.toFixed(3)+value('sunsetSun',dusk).y.toFixed(3)+value('moonDirection',moon).y.toFixed(3):'';
    if(key!==skyKey||value('motion',1)&&++skyAge>(U?60:8)){
      skyKey=key;skyAge=0;
      stage('sky',pipes.panorama,[group('sky',shared,common(white)),group('bake',own.panorama,[levels[0]])],PANORAMA[0]/8,PANORAMA[1]/8);
      for(let i=1;i<levels.length;i++)
        stage('sky',pipes.shrink,[group('shrink'+i,own.shrink,[levels[i-1],levels[i]])],ceil((PANORAMA[0]>>i)/8),ceil((PANORAMA[1]>>i)/8));
    }
    const {cells,tw,th}=size,gx=ceil(tw/8),gy=ceil(th/8);
    stage('pyramid',pipes.pyramid,[group('pyramid',own.pyramid,[depth,...cells.slice(0,4)])],size.pw/8,size.ph/8);
    stage('pyramid',pipes.coarse,[group('coarse',own.coarse,[cells[3],...cells.slice(4)])],size.pw/64,size.ph/64);
    stage('march',pipes.march,[main,group('march',own.march,[depth,normal,specular,velocity,previous,size.pyramid,blueView,size.ray,size.light,size.queue])],gx,gy);
    stage('trace',pipes.args,[group('args',own.args,[size.queue,size.args])],1,1);
    if(traced){
      size.hits??=device.createBuffer({label:'Rays hits',size:16*tw*th,usage:STORAGE});
      const land=group('island'+forest.version,island,[...forest.stores.map(s=>s.buffer),moverBuffer]);
      stage('trace',pipes.trace,[main,group('trace',own.trace,[depth,normal,size.ray,size.queue,size.hits]),land],size.args);
      stage('shade',pipes.shade,[main,group('shade',own.shade,[depth,normal,size.ray,size.queue,size.hits,previous,velocity,blueView,size.light]),land],size.args);
    }else stage('shade',pipes.open,[main,group('open',own.open,[depth,normal,size.ray,size.queue,size.light])],size.args);
    stage('resolve',pipes.resolve,[main,group('resolve',own.resolve,[depth,normal,specular,size.ray,size.light,blueView,size.resolved])],gx,gy);
    const now=half,last=half=1-half;
    stage('temporal',pipes.temporal,[main,group('temporal',own.temporal,[depth,normal,velocity,size.resolved,size.history[last],size.traits[last],size.history[now],size.traits[now]])],gx,gy);
    stage('filter',pipes.filter,[main,group('filter',own.filter,[depth,normal,size.history[now],size.traits[now],blueView,size.smooth||size.output])],gx,gy);
    if(size.smooth)
      stage('enlarge',pipes.enlarge,[main,group('enlarge',own.enlarge,[depth,normal,specular,size.smooth,size.output])],ceil(size.w/8),ceil(size.h/8));
    pass.end();
    if(o.compose!==false)composite(encoder,o,timing);
    if(timing)timer.finish(encoder,size.args);
    index++;
    return size.output;
  }
  function composite(encoder,{frame,color,normal,specular},timing){
    const pass=encoder.beginRenderPass({label:'Rays compose',colorAttachments:[{view:color,loadOp:'load',storeOp:'store'}],...timing?timer.writes('compose'):{}});
    pass.setPipeline(compose);
    pass.setBindGroup(0,group('compose',own.compose,[frame,normal,specular,size.output]));
    pass.draw(3);pass.end();
  }
  const output=()=>size?.output??null;
  const rays={
    profile:false,status,encode,resize,release,setScene,
    setMoving(list){moving=list||[]},
    compose:composite,
    get output(){return output()},
    get texture(){return textures.at(-1)},
    // For other passes over the same trees, such as the test page.
    get land(){return {trees,layouts:[shared,island],buffers:[...forest.stores.map(s=>s.buffer),moverBuffer],
      groups:sky=>[group('shared',shared,sky),group('island'+forest.version,island,[...forest.stores.map(s=>s.buffer),moverBuffer])],
      block:blockBuffer,samplers:[smoothly,tiled],panorama:panoramaView,write:(o,traced)=>describe(o,traced)}},
    get scale(){return size?.scale},
    destroy(){
      closed=true;current++;jobs.destroy();forest.destroy();timer?.destroy();
      release();
      for(const resource of [panorama,blue,blockBuffer,moverBuffer])resource.destroy();
    }
  };
  if(!deferred)resize(width,height,quality);
  return rays;
}
const COPY_SRC_TEXTURE=1;

// Every layout is spelled out, since several shaders ignore a binding or two.
function layouts(device){
  const make=(label,visibility,list)=>device.createBindGroupLayout({label:'Rays '+label,entries:list.map((e,binding)=>({binding,visibility,...e}))});
  const uniform={buffer:{type:'uniform'}},read={buffer:{type:'read-only-storage'}},write={buffer:{type:'storage'}};
  const smooth={sampler:{type:'filtering'}},image={texture:{sampleType:'float'}},exact={texture:{sampleType:'unfilterable-float'}};
  const depth={texture:{sampleType:'depth'}},whole={texture:{sampleType:'uint'}};
  const out=format=>({storageTexture:{access:'write-only',format}}),light=out('rgba16float'),near=out('r32float'),pair=out('rg32uint'),four=out('rgba32uint');
  const c=(label,...list)=>make(label,COMPUTE,list);
  return {
    shared:make('shared',every(),[uniform,uniform,smooth,smooth,image,image,image,image,image,image]),
    island:make('island',every(),[read,read,read,read,uniform]),
    own:{
      pyramid:c('pyramid',depth,near,near,near,near),
      coarse:c('coarse',exact,near,near,near),
      panorama:c('panorama',light),
      shrink:c('shrink',image,light),
      march:c('march',depth,image,image,image,image,exact,image,pair,light,write),
      args:c('args',read,write),
      trace:c('trace',depth,image,whole,read,write),
      shade:c('shade',depth,image,whole,read,read,image,image,image,light),
      open:c('open',depth,image,whole,read,light),
      resolve:c('resolve',depth,image,image,whole,image,image,light),
      temporal:c('temporal',depth,image,image,image,image,whole,light,four),
      filter:c('filter',depth,image,image,whole,image,light),
      enlarge:c('enlarge',depth,image,image,image,light),
      compose:make('compose',FRAGMENT,[uniform,image,image,image])
    }
  };
}

// Milliseconds per stage and the number of traced rays, for rays.profile.
function clock(device,status){
  const SIZE=64,set=device.createQuerySet({type:'timestamp',count:SIZE});
  const resolve=device.createBuffer({size:8*SIZE+16,usage:QUERY_RESOLVE|COPY_SRC|COPY_DST});
  let free=[],names=null,all=[];
  return {
    start(){
      if(!free.length&&all.length>2)return false;
      names=[];
      return true;
    },
    writes(name){
      const i=2*names.length;
      if(i+2>SIZE)return {};
      names.push(name);
      return {timestampWrites:{querySet:set,beginningOfPassWriteIndex:i,endOfPassWriteIndex:i+1}};
    },
    finish(encoder,args){
      const list=names;
      let read=free.pop();
      if(!read)all.push(read=device.createBuffer({size:8*SIZE+16,usage:COPY_DST|MAP_READ}));
      encoder.resolveQuerySet(set,0,2*list.length,resolve,0);
      encoder.copyBufferToBuffer(resolve,0,read,0,8*SIZE);
      encoder.copyBufferToBuffer(args,0,read,8*SIZE,16);
      setTimeout(()=>read.mapAsync(1).then(()=>{
        const t=new BigInt64Array(read.getMappedRange(0,8*SIZE)),out={};
        list.forEach((name,i)=>{out[name]=(out[name]||0)+Number(t[2*i+1]-t[2*i])/1e6});
        status.rays=new Uint32Array(read.getMappedRange(8*SIZE,16))[3];
        status.timings=out;
        read.unmap();free.push(read);
      }).catch(()=>{}));
    },
    destroy(){set.destroy();resolve.destroy();for(const b of all)b.destroy()}
  };
}
