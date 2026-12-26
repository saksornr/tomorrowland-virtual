// The page behind rays.html: draws the island or a set of test props into the
// G-buffer of docs/gpu.md with a few dozen lines of WGSL, then runs the
// reflection pass of the game on it. rays.mjs drives it.
import {T,Batch,random} from '../../dist/model.js';
import {FrameBlock,formats,jitterAt} from '../../dist/gpu/frame.js';
import {createRays} from '../../dist/gpu/rays.js';
import {common,skyWGSL,lobe,traversal,shading,responseWGSL} from '../../dist/gpu/rays.wgsl.js';
import {worldUniforms,lightField} from '../../dist/lighting.js';
import {eyes,startingSpot} from '../../dist/attendee.js';
import {island} from './island.js';

// What the page needs from its surroundings. rays-node.mjs passes its own.
const base=new URL('../../dist/assets/',import.meta.url);
const web={
  async read(name){
    const r=await fetch(base+name),a=new Uint8Array(await r.arrayBuffer());
    if(a[0]!==0x1f||a[1]!==0x8b)return a;
    return new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  },
  // Pixels with the bottom row first, as three.js uploads them.
  async pixels(name){
    const image=await createImageBitmap(await (await fetch(base+name+'.webp')).blob(),{imageOrientation:'flipY'});
    const c=new OffscreenCanvas(image.width,image.height).getContext('2d');
    c.drawImage(image,0,0);
    return c.getImageData(0,0,image.width,image.height);
  }
};
const scene=common+skyWGSL+lobe+traversal+shading;
const draw=scene+/* wgsl */`
struct Probe{kind:vec4f,walker:vec4f,before:vec4f}   // kind: 1 for the props, rain
@group(1) @binding(0) var<uniform> probe:Probe;
struct Out{@location(0) color:vec4f,@location(1) normal:vec4f,@location(2) specular:vec4f,@location(3) velocity:vec2f}
struct V{@builtin(position) at:vec4f,@location(0) p:vec3f,@location(1) uv:vec2f,@location(2) @interpolate(flat) tri:u32,@location(3) @interpolate(flat) tree:u32,@location(4) before:vec3f,@location(5) n:vec3f}
@vertex fn corner(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32)->V{
  let tree=treeOf(id);let k=i%3u;let tri=tree.base.y+i/3u;
  var v:V;
  v.p=cornerAt(tris[3u*tri+k],tree.frame);v.before=v.p;
  v.at=frame.jitteredViewProjection*vec4f(v.p,1.);
  v.uv=select(select(vec2f(0.),vec2f(1.,0.),k==1u),vec2f(0.,1.),k==2u);
  v.tri=tri;v.tree=id;v.n=vec3f(0.,1.,0.);
  return v;
}
// A walking person, reduced to a box. It is not in the tree.
@vertex fn walker(@builtin(vertex_index) i:u32)->V{
  let face=i/6u;let q=array<vec2f,6>(vec2f(-1.),vec2f(1.,-1.),vec2f(1.),vec2f(-1.),vec2f(1.),vec2f(-1.,1.))[i%6u];
  let s=select(-1.,1.,(face&1u)==1u);
  var p=vec3f(q,s);var n=vec3f(0.,0.,s);
  if(face/2u==1u){p=p.zxy;n=n.zxy;}else if(face/2u==2u){p=p.yzx;n=n.yzx;}
  let size=vec3f(.04,.111,.025);
  var v:V;
  v.p=probe.walker.xyz+(p+vec3f(0.,1.,0.))*size;v.before=probe.before.xyz+(p+vec3f(0.,1.,0.))*size;
  v.at=frame.jitteredViewProjection*vec4f(v.p,1.);
  if(probe.walker.w<.5){v.at=vec4f(0.,0.,-1.,1.);}
  v.n=n;v.tree=99u;
  return v;
}
@vertex fn cover(@builtin(vertex_index) i:u32)->V{
  var v:V;v.uv=vec2f(f32(i&1u)*2.,f32(i>>1u)*2.);
  v.at=vec4f(v.uv.x*2.-1.,1.-v.uv.y*2.,1.,1.);
  return v;
}
fn motion(at:vec4f,before:vec3f)->vec2f{
  let c=frame.previousViewProjection*vec4f(before,1.);
  return at.xy*frame.size.zw-frame.jitter.xy-vec2f(.5+.5*c.x/c.w,.5-.5*c.y/c.w);
}
fn wave(p:vec2f,k:vec2f,amp:f32,offset:f32,print:f32)->vec3f{
  let f=length(k);let phase=dot(k,p)+offset-frame.time.x*sqrt(1.21*f);let a=amp*(1.-smoothstep(.61,3.24,print*f));
  return a*vec3f(sin(phase),cos(phase)*k);
}
@fragment fn sea(v:V)->Out{
  let look=normalize(sightAt(v.at.xy*frame.size.zw));
  var o:Out;
  if(look.y>-.002){o.color=vec4f(linear(skyColor(look,0.)),1.);return o;}
  let t=-frame.eye.y/look.y;let p=frame.eye.xz+look.xz*t;let print=t/(frame.size.y*.5*frame.projection[1][1]);
  var a=wave(p,vec2f(.81,2.17),.024,.37,print)+wave(p,vec2f(-1.83,3.17),.014,4.74,print)+wave(p,vec2f(3.97,4.36),.008,2.9,print)+wave(p,vec2f(-3.16,8.54),.005,1.94,print);
  a+=wave(p,vec2f(6.71,12.89),.0029,5.12,print)+wave(p,vec2f(-11.24,18.97),.0017,2.41,print)+wave(p,vec2f(4.73,27.69),.0011,4.74,print);
  let r=noise4((p*vec2f(3.1,8.3)+vec2f(.37,-.65)*frame.time.x));
  let fine=1.-smoothstep(.01,.08,print);
  let slope=a.yz+(r.xy-.5)*vec2f(.06,.1)*fine;
  o.normal=vec4f(encodeNormal(normalize(vec3f(-slope.x,1.,-slope.y))),.07+.2*smoothstep(.01,.1,print),2./3.);
  o.specular=vec4f(vec3f(.02),1.);
  o.color=vec4f(linear(mix(vec3f(.05,.33,.40),vec3f(.018,.085,.15),night())),1.);
  o.velocity=motion(v.at,vec3f(p.x,0.,p.y));
  return o;
}
@fragment fn solid(v:V)->Out{
  var o:Out;
  let look=normalize(v.p-frame.eye.xyz);
  let s=surfaceOf(Hit(1.,v.uv,v.tri,v.tree),v.p,look);
  if(isLeaf(s.kind)&&textureSampleLevel(botanical,smoothly,leafUV(s.kind,s.props/255.),0.).a<.431){discard;}
  if(v.p.y<0.&&probe.kind.x<.5){discard;}
  var m=matterOf(s);
  var n=s.n;
  if(s.kind==30u){m.rough=clamp((s.p.x+2.)*.25,0.,1.)*.75;}
  if(s.kind==31u){m.rough=.05;m.metal=1.;}
  // After rain, paving and grounds hold puddles.
  if(probe.kind.y>0.&&n.y>.9&&!isLeaf(s.kind)){
    let deep=smoothstep(.45,.6,noise(v.p.xz*2.3)*.6+noise(v.p.xz*7.1)*.4)*probe.kind.y;
    m.wet=max(m.wet,deep);m.rough=mix(m.rough,.06,deep);m.base*=1.-.45*deep;
  }
  let grain=noise4(v.p.xz*vec2f(90.,110.))-.5;
  if(m.wet>.1){n=normalize(n+vec3f(grain.x,0.,grain.y)*.03*(1.-smoothstep(.0,.1,.3-m.rough))*(1.-smoothstep(.002,.01,length(v.p-frame.eye.xyz)*frame.size.w)));}
  let f0=mix(vec3f(.04),m.base*m.base,m.metal);
  let c=linear(shade(s,m,-look,s.access.y));
  o.color=vec4f(c,1.);
  let paint=s.kind==13u||s.kind==8u;
  o.normal=vec4f(encodeNormal(n),m.rough,select(1./3.,1.,isLeaf(s.kind)));
  o.specular=vec4f(f0,select(1.,0.,paint||isLeaf(s.kind)));
  o.velocity=motion(v.at,v.before);
  return o;
}
@fragment fn person(v:V)->Out{
  var o:Out;
  o.color=vec4f(vec3f(.9,.12,.08)*(.35+.4*max(0.,v.n.y+v.n.x*.5)),1.);
  o.normal=vec4f(encodeNormal(v.n),.8,1.);
  o.velocity=motion(v.at,v.before);
  return o;
}
`;
// Ground truth: full-length rays through the tree with every light evaluated.
const truth=scene+/* wgsl */`
struct Setup{count:u32,first:u32}
@group(1) @binding(0) var depths:texture_depth_2d;
@group(1) @binding(1) var normals:texture_2d<f32>;
@group(1) @binding(2) var specular:texture_2d<f32>;
@group(1) @binding(3) var<uniform> setup:Setup;
@group(1) @binding(4) var<storage,read_write> sums:array<vec4f>;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=R.full.xy)){return;}
  let i=id.x+id.y*R.full.x;
  if(setup.first==0u){sums[i]=vec4f(0.);}
  let g=textureLoad(normals,id.xy,0);let kind=u32(g.a*3.+.5);
  let sight=sightAt((vec2f(id.xy)+.5)*frame.size.zw);
  let depth=textureLoad(depths,id.xy,0);
  var z=linearZ(depth);
  if(depth>=1.){z=-frame.eye.y/sight.y;}
  let q=Pixel(kind,decodeNormal(g.xy),max(g.b,.03),frame.eye.xyz+sight*z,z,-normalize(sight));
  if(!wantsRay(q,textureLoad(specular,id.xy,0).a)){return;}
  let B=basis(q.n);let alpha=q.rough*q.rough;
  var v=q.v*B;v.z=max(v.z,.02);v=normalize(v);
  let offset=vec2f(hash(vec2f(id.xy)),hash(vec2f(id.yx)+91.3));
  for(var k=0u;k<setup.count;k++){
    let u=fract(offset+f32(setup.first+k)*vec2f(.75487766,.56984029));
    let h=visibleNormal(vec2f(u.x,u.y*mix(.985,.9,q.rough)),v,alpha);
    var l=reflect(-v,h);
    let chance=distribution(h.z,alpha)*masking(v.z,alpha)/(4.*v.z);
    l.z=max(abs(l.z),.004);
    var d=normalize(B*l);
    if(kind==2u&&q.n.y>.7){d=normalize(vec3f(d.x,max(abs(d.y),.003),d.z));}
    let o=q.p+(q.n+q.v*.5)*(.0004+.00003*z*z+.0002*z);
    var c=sky(d,q.rough);
    if(trace(o,d,90.,false)&&!(d.y<0.&&-o.y/d.y<hit.t)){
      let p=o+d*hit.t;let far=hit.t;let s=surfaceOf(hit,p,d);
      var sun=s.access.y;
      c=linear(haze(shade(s,matterOf(s),-d,sun),far,p.y,q.p.y));
    }
    sums[i]+=vec4f(min(c,vec3f(16.)),1.)*min(response(q.n,q.v,d,max(alpha,.0045))/max(chance,.02),8.);
  }
}
`;
const show=common+lobe+responseWGSL+/* wgsl */`
@group(1) @binding(0) var color:texture_2d<f32>;
@group(1) @binding(1) var reflection:texture_2d<f32>;
@group(1) @binding(2) var normals:texture_2d<f32>;
@group(1) @binding(3) var specular:texture_2d<f32>;
@group(1) @binding(4) var<storage,read> sums:array<vec4f>;
@group(1) @binding(5) var<uniform> mode:vec4f;
@vertex fn cover(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{return vec4f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.,0.,1.);}
@fragment fn main(@builtin(position) at:vec4f)->@location(0) vec4f{
  let p=vec2u(at.xy);
  var c=textureLoad(color,p,0).rgb;
  if(mode.x==1.){let r=textureLoad(reflection,p,0);c=r.rgb*r.a;}
  if(mode.x==2.){let s=sums[p.x+p.y*R.full.x];c=s.rgb/max(1.,s.a);}
  if(mode.x==3.){c=decodeNormal(textureLoad(normals,p,0).xy)*.5+.5;return vec4f(c,1.);}
  if(mode.x==4.){return vec4f(vec3f(textureLoad(normals,p,0).b),1.);}
  if(mode.x==5.){return textureLoad(specular,p,0);}
  c*=.85;
  return vec4f(sqrt(clamp(c*(2.51*c+.075)/(c*(2.43*c+.59)+.14),vec3f(0.),vec3f(1.))),1.);
}
`;

function props(){
  const b=new Batch(),r=b.root,rand=random(4);
  r.box([0x202020,30,0,0],0,-.03,0,8,.1,8);
  r.box([0xb0b0b8,0,0,0],0,.8,-3,8,1.6,.1);
  for(let i=0;i<7;i++){
    const x=-2.7+i*.9;
    r.box([[0xff4030,0x40ff60,0x4080ff,0xffc040,0xff50c0,0x50ffff,0xffffff][i],1,2.5,0],x,.25+.18*(i%3),-1.6-.25*(i%2),.16,.5+.36*(i%3),.16);
    r.orb([0xe0d8c8,i%2?31:0,0,0],x+.4,.16,-.6,.16,.16,.16,28);
  }
  for(let i=0;i<30;i++)r.box([0x806040+i*2313,0,0,0],rand(-3.6,3.6),.03,rand(-1.2,1.6),.03,.12,.03);
  b.lights.push([0,2,1,1,.9,.8,8,1.4]);
  lightField(b.lights).illuminate(b.finish());
  b.geometry.attributes.access.array.fill(230);
  return [b];
}

export async function start(canvas,{width=320,height=180,quality='1',scene:kind='island'},host=web){
  width=Number(width);height=Number(height);
  canvas.width=width;canvas.height=height;
  const adapter=await navigator.gpu.requestAdapter();
  const device=await adapter.requestDevice({requiredFeatures:['timestamp-query'].filter(f=>adapter.features.has(f))});
  const problems=[];
  device.addEventListener('uncapturederror',e=>problems.push(e.error.message));
  device.lost.then(i=>problems.push('lost: '+i.message));
  const context=canvas.getContext?.('webgpu');
  const format=context?navigator.gpu.getPreferredCanvasFormat():'rgba8unorm';
  context?.configure({device,format,alphaMode:'opaque'});
  const U=worldUniforms();
  Object.assign(U.roam,{value:1});U.gi.value=1;U.viewDepth.value=7.8;
  const times={start:performance.now()};
  device.pushErrorScope('validation');
  const rays=await createRays(device,{width,height,quality:Number(quality),uniforms:U});
  times.create=performance.now()-times.start;
  const batches=kind==='island'?(await island(host.read)).batches:props();
  const load=async name=>{
    let {width:w,height:h,data}=await host.pixels(name);
    const levels=1+Math.floor(Math.log2(Math.max(w,h)));
    const t=device.createTexture({size:[w,h],format:'rgba8unorm',mipLevelCount:levels,usage:6});
    for(let i=0;;i++){
      device.queue.writeTexture({texture:t,mipLevel:i},data,{bytesPerRow:4*w},[w,h]);
      if(i===levels-1)return t.createView();
      const W=Math.max(1,w>>1),H=Math.max(1,h>>1),small=new Uint8Array(4*W*H);
      for(let y=0;y<H;y++)for(let x=0;x<W;x++)for(let k=0;k<4;k++){
        const x0=2*x,x1=Math.min(w-1,x0+1),y0=2*y*w,y1=Math.min(h-1,2*y+1)*w;
        small[4*(y*W+x)+k]=(data[4*(y0+x0)+k]+data[4*(y0+x1)+k]+data[4*(y1+x0)+k]+data[4*(y1+x1)+k]+2)>>2;
      }
      w=W;h=H;data=small;
    }
  };
  const [day,dusk,visions,botanical]=await Promise.all(['day','dusk','visions','botanical'].map(n=>load(n)));
  const noise=(()=>{
    const t=device.createTexture({size:[256,256],format:'rgba8unorm',usage:6});
    device.queue.writeTexture({texture:t},U.noiseMap.value.image.data,{bytesPerRow:1024},[256,256]);
    return t.createView();
  })();
  const t0=performance.now();
  await rays.setScene({batches});
  times.scene=performance.now()-t0;
  if(rays.status.state!=='ready')problems.push(rays.status.state+' '+rays.status.error);

  const target=(format,usage=4|16|1|2)=>device.createTexture({size:[width,height],format,usage});
  const g={color:target(formats.color),normal:target(formats.normal),specular:target(formats.specular),velocity:target(formats.velocity),depth:target(formats.depth)};
  const base_color=target(formats.color);
  const previous=target(formats.color,4|2),screen=device.createTexture({size:[width,height],format,usage:16|1});
  const v=Object.fromEntries(Object.entries({...g,previous,base:base_color}).map(([k,t])=>[k,t.createView()]));
  const frame=new FrameBlock(device);
  const probe=device.createBuffer({size:48,usage:64|8}),setup=device.createBuffer({size:16,usage:64|8}),mode=device.createBuffer({size:16,usage:64|8});
  const sums=device.createBuffer({size:width*height*16,usage:128|4});
  const land=rays.land;
  const own=device.createBindGroupLayout({entries:[{binding:0,visibility:3,buffer:{type:'uniform'}}]});
  const layout=device.createPipelineLayout({bindGroupLayouts:[land.layouts[0],own,land.layouts[1]]});
  const drawModule=device.createShaderModule({code:draw});
  const pipeline=(vs,fs,depthWriteEnabled=true)=>device.createRenderPipelineAsync({layout,vertex:{module:drawModule,entryPoint:vs},
    fragment:{module:drawModule,entryPoint:fs,targets:['color','normal','specular','velocity'].map(k=>({format:formats[k]}))},
    primitive:{topology:'triangle-list'},depthStencil:{format:formats.depth,depthWriteEnabled,depthCompare:depthWriteEnabled?'less':'less-equal'}});
  const [solid,person,sea]=await Promise.all([pipeline('corner','solid'),pipeline('walker','person'),pipeline('cover','sea',false)]);
  const truthPipe=await device.createComputePipelineAsync({layout:'auto',compute:{module:device.createShaderModule({code:truth}),entryPoint:'main'}}).catch(e=>{problems.push(e.message);return null});
  const showModule=device.createShaderModule({code:show});
  const showPipe=await device.createRenderPipelineAsync({layout:'auto',vertex:{module:showModule,entryPoint:'cover'},fragment:{module:showModule,entryPoint:'main',targets:[{format}]},primitive:{topology:'triangle-list'}});
  const problem=await device.popErrorScope();
  if(problem)problems.push(problem.message);

  const camera=new T.PerspectiveCamera(66,width/height,.008,191);
  const state={drawn:'',time:12,walker:null,before:null,first:true,jitter:false,n:0,room:0,rain:0,cut:true};
  const names=()=>[frame.buffer,land.block,...land.samplers,day,dusk,noise,land.panorama,visions,botanical];
  const light={
    day:{night:0,nightfall:0,cue:0},gold:{night:1,nightfall:0,cue:0},blue:{night:1,nightfall:1,cue:1}
  };
  function look(eye,at,fov=66){
    camera.fov=fov;camera.position.set(...eye);camera.lookAt(...at);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    state.drawn='';
  }
  function setLight(name){for(const [k,x] of Object.entries(light[name]))U[k].value=x;state.drawn=''}
  function draws(e){
    device.queue.writeBuffer(probe,0,new Float32Array([kind==='island'?0:1,state.rain,0,0,...(state.walker||[0,0,0]),state.walker?1:0,...(state.before||state.walker||[0,0,0]),0]));
    const groups=[...land.groups(names())];
    const pass=e.beginRenderPass({colorAttachments:[v.base,v.normal,v.specular,v.velocity].map(view=>({view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]})),
      depthStencilAttachment:{view:v.depth,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
    pass.setBindGroup(0,groups[0]);pass.setBindGroup(2,groups[1]);
    pass.setBindGroup(1,device.createBindGroup({layout:own,entries:[{binding:0,resource:{buffer:probe}}]}));
    pass.setPipeline(solid);
    land.trees.forEach((t,i)=>{if(t&&(i===1||i===(state.room?2:0)))pass.draw(3*rays.status.stats.find(s=>s.zone===t.zone).triangles,1,0,i)});
    if(state.walker){pass.setPipeline(person);pass.draw(36)}
    pass.setPipeline(sea);pass.draw(3);
    pass.end();
  }
  // One frame. A still view keeps its G-buffer, which is the slow part here.
  async function step({jitter=state.jitter,clear=false}={}){
    U.t.value=state.time;U.theater.value=state.room;U.roam.value=1-state.room;U.viewDepth.value=state.room?12:7.8;
    const j=jitter?jitterAt(state.n):[0,0];
    const f={width,height,jitter:j,sun:U.sunKey.value,time:state.time,dt:1/60,night:U.night.value,haze:.084,cue:U.cue.value,nightfall:U.nightfall.value,concert:state.room,quality:Number(quality),cut:state.cut||clear};
    frame.update(camera,f);
    const key=[...camera.matrixWorld.elements,...j,state.walker,state.before,state.time,state.rain,state.room,U.night.value,U.cue.value].join();
    const e=device.createCommandEncoder();
    rays.setMoving(state.moving||[]);
    land.write({eye:camera.position,previousColor:!state.first},rays.status.state==='ready');
    if(key!==state.drawn){draws(e);state.drawn=key}
    e.copyTextureToTexture({texture:base_color},{texture:g.color},[width,height]);
    rays.encode(e,{frame:frame.buffer,color:v.color,normal:v.normal,specular:v.specular,velocity:v.velocity,depth:v.depth,
      previousColor:state.first||state.cut||clear?null:v.previous,sky:{day,dusk},noise,textures:{visions,botanical},eye:camera.position});
    e.copyTextureToTexture({texture:g.color},{texture:previous},[width,height]);
    const t=performance.now();
    device.queue.submit([e.finish()]);
    await device.queue.onSubmittedWorkDone();
    state.first=state.cut=false;state.n++;
    return performance.now()-t;
  }
  function paint(which=0){
    device.queue.writeBuffer(mode,0,new Float32Array([which,0,0,0]));
    const e=device.createCommandEncoder(),pass=e.beginRenderPass({colorAttachments:[{view:(context?context.getCurrentTexture():screen).createView(),loadOp:'clear',storeOp:'store'}]});
    pass.setPipeline(showPipe);
    const all=names();
    pass.setBindGroup(0,device.createBindGroup({layout:showPipe.getBindGroupLayout(0),entries:[{binding:1,resource:{buffer:all[1]}}]}));
    pass.setBindGroup(1,device.createBindGroup({layout:showPipe.getBindGroupLayout(1),entries:[v.color,rays.output,v.normal,v.specular,{buffer:sums},{buffer:mode}].map((resource,binding)=>({binding,resource}))}));
    pass.draw(3);pass.end();
    device.queue.submit([e.finish()]);
  }
  async function reference(samples=32,batch=4){
    const groups=()=>[0,1,2].map(i=>{
      const all=i===0?names():i===1?[v.depth,v.normal,v.specular,setup,sums]:null;
      if(i<2)return all;
    });
    const [zero,one]=groups();
    const used={0:[0,1,2,3,4,5,6,7,8,9]};
    const g0=device.createBindGroup({layout:truthPipe.getBindGroupLayout(0),entries:used[0].map(b=>({binding:b,resource:zero[b] instanceof GPUBuffer?{buffer:zero[b]}:zero[b]}))});
    const g1=device.createBindGroup({layout:truthPipe.getBindGroupLayout(1),entries:one.map((r,binding)=>({binding,resource:r instanceof GPUBuffer?{buffer:r}:r}))});
    const g2=device.createBindGroup({layout:truthPipe.getBindGroupLayout(2),entries:land.buffers.map((buffer,binding)=>({binding,resource:{buffer}}))});
    for(let i=0;i<samples;i+=batch){
      device.queue.writeBuffer(setup,0,new Uint32Array([batch,i]));
      const e=device.createCommandEncoder(),pass=e.beginComputePass();
      pass.setPipeline(truthPipe);pass.setBindGroup(0,g0);pass.setBindGroup(1,g1);pass.setBindGroup(2,g2);
      pass.dispatchWorkgroups(Math.ceil(width/8),Math.ceil(height/8));pass.end();
      device.queue.submit([e.finish()]);
      await device.queue.onSubmittedWorkDone();
    }
  }
  async function floats(what){
    if(what==='truth'){
      const b=device.createBuffer({size:width*height*16,usage:1|8}),e=device.createCommandEncoder();
      e.copyBufferToBuffer(sums,0,b,0,width*height*16);device.queue.submit([e.finish()]);
      await b.mapAsync(1);
      const a=new Float32Array(b.getMappedRange().slice(0));b.destroy();
      for(let i=0;i<a.length;i+=4){const n=a[i+3]||1;a[i]/=n;a[i+1]/=n;a[i+2]/=n}
      return a;
    }
    // Half floats of the reflection texture, through a small shader-free copy.
    const t=what==='color'?g.color:rays.texture,row=Math.ceil(width*8/256)*256;
    const b=device.createBuffer({size:row*height,usage:1|8}),e=device.createCommandEncoder();
    e.copyTextureToBuffer({texture:t},{buffer:b,bytesPerRow:row},[width,height]);device.queue.submit([e.finish()]);
    await b.mapAsync(1);
    const h=new Uint16Array(b.getMappedRange()),a=new Float32Array(width*height*4);
    const half=x=>{const s=x>>15?-1:1,m=x&1023,k=x>>10&31;return k?s*2**(k-15)*(1+m/1024):s*m*2**-24};
    for(let y=0;y<height;y++)for(let i=0;i<width*4;i++)a[y*width*4+i]=half(h[y*row/2+i]);
    b.destroy();
    return a;
  }
  // The picture that paint() made, as bytes. Only where there is no canvas.
  async function picture(which){
    paint(which);
    const row=Math.ceil(width*4/256)*256,b=device.createBuffer({size:row*height,usage:1|8}),e=device.createCommandEncoder();
    e.copyTextureToBuffer({texture:screen},{buffer:b,bytesPerRow:row},[width,height]);device.queue.submit([e.finish()]);
    await b.mapAsync(1);
    const from=new Uint8Array(b.getMappedRange()),out=new Uint8Array(4*width*height);
    for(let y=0;y<height;y++)out.set(from.subarray(y*row,y*row+4*width),4*y*width);
    b.destroy();
    return {width,height,data:out};
  }
  const places={
    gate:[[-.443,.93+.2075,11.52],[-.6,1.05,4]],
    square:[[-.3,1.15,6.2],[-.2,1.6,-4]],
    tidal:[[15.74,1.252,2.9],[13.16,1.84,.39]],
    props:[[0,.55,2.6],[0,.12,-1]]
  };
  // Compare the pass with the reference, over the pixels that trace.
  async function compare(breakdown=false){
    const [a,b]=[await floats('reflection'),await floats('truth')];
    const buckets=[0,.05,.25,1].map(min=>({min,pixels:0,sum:0,reference:0}));
    let n=0,sumA=0,sumB=0,error=0;
    for(let i=0;i<a.length;i+=4){
      if(!(b[i+3]>0)||a[i+3]<.99)continue;
      const y=(c,i)=>.2126*c[i]+.7152*c[i+1]+.0722*c[i+2],p=y(a,i),q=y(b,i);
      if(breakdown){
        const bucket=buckets[q<.05?0:q<.25?1:q<1?2:3];
        bucket.pixels++;bucket.sum+=p;bucket.reference+=q;
      }
      n++;sumA+=p;sumB+=q;error+=Math.abs(p-q)/(q+.02+.1*Math.max(p,q));
    }
    return {pixels:n,mean:sumA/n,truth:sumB/n,error:error/n,...(breakdown?{buckets}:{})};
  }
  // How much a still picture moves from one frame to the next.
  async function flicker(frames=6){
    let last=null,sum=0,n=0;
    for(let k=0;k<frames;k++){
      await step();
      const a=await floats('reflection');
      if(last)for(let i=0;i<a.length;i+=4)if(a[i+3]>.9){
        const p=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2],q=.2126*last[i]+.7152*last[i+1]+.0722*last[i+2];
        sum+=Math.abs(p-q)/(Math.max(p,q)+.02);n++;
      }
      last=a;
    }
    return sum/n;
  }
  const e=eyes(0,startingSpot(0));
  places.stage=[[e.x,e.y,e.z],[e.x,e.y+.1,e.z-6]];
  return {device,rays,U,state,camera,look,setLight,step,paint,picture,reference,compare,flicker,floats,places,times,problems,batches,
    status:()=>({...rays.status,times,problems:problems.slice(0,8)}),
    still(){state.cut=true;state.drawn=''}};
}
