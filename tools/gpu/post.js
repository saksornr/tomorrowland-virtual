// A small stage with a known answer for the post-processing chain. It draws
// columns, people, lamps, screens, foliage and a wet floor into the G-buffer of
// docs/gpu.md. Open tools/gpu/post.html from a server at the repository root to
// watch it, or drive `lab` from tools/tests/post.mjs.
import {T} from '../../dist/model.js';
import {FrameBlock,formats,frameWGSL,helpersWGSL,jitterAt} from '../../dist/gpu/frame.js';
import {createPost} from '../../dist/gpu/post.js';

const errors=[],problem=e=>errors.push(String(e?.message||e));
addEventListener('error',e=>problem(e.error||e.message));
addEventListener('unhandledrejection',e=>problem(e.reason));

const sceneWGSL=frameWGSL+helpersWGSL+/* wgsl */`
struct Thing{model:mat4x4f,before:mat4x4f,color:vec4f,look:vec4f}
@group(0) @binding(0) var<uniform> frame:Frame;
@group(0) @binding(1) var<storage,read> things:array<Thing>;
struct V{@builtin(position) at:vec4f,@location(0) world:vec3f,@location(1) normal:vec3f,@location(2) now:vec3f,
  @location(3) then:vec3f,@location(4) local:vec3f,@location(5) @interpolate(flat) id:u32}
@vertex fn vertex(@location(0) p:vec3f,@location(1) n:vec3f,@builtin(instance_index) id:u32)->V{
  let t=things[id];
  let w=t.model*vec4f(p,1.);
  let a=frame.viewProjection*w;let b=frame.previousViewProjection*(t.before*vec4f(p,1.));
  // The scales are uniform enough for the normal of a test scene.
  let s=vec3f(dot(t.model[0].xyz,t.model[0].xyz),dot(t.model[1].xyz,t.model[1].xyz),dot(t.model[2].xyz,t.model[2].xyz));
  return V(frame.jitteredViewProjection*w,w.xyz,(t.model*vec4f(n/s,0.)).xyz,a.xyw,b.xyw,p,id);
}
struct G{@location(0) color:vec4f,@location(1) normal:vec4f,@location(2) velocity:vec4f}
fn hash(p:vec2f)->f32{var q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
fn noise(p:vec2f)->f32{
  let i=floor(p);let f=fract(p);let u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2f(1.,0.)),u.x),mix(hash(i+vec2f(0.,1.)),hash(i+1.),u.x),u.y);
}
fn sky(d:vec3f)->vec3f{
  let night=frame.sky.w;let up=max(d.y,0.);
  let day=mix(vec3f(.62,.7,.78),vec3f(.13,.3,.62),pow(up,.6));
  let dusk=mix(vec3f(.42,.17,.09),vec3f(.018,.022,.075),pow(up,.45));
  let deep=mix(vec3f(.013,.02,.05),vec3f(.002,.004,.013),pow(up,.5));
  var c=mix(day,mix(dusk,deep,frame.scene.z),night);
  c+=frame.sunColor.rgb*mix(26.,1.2,frame.scene.z)*smoothstep(.9995,.9998,dot(d,frame.sun.xyz));
  return c;
}
fn panel(p:vec2f,seed:f32)->vec3f{
  let t=frame.time.x;
  let wave=.5+.5*sin(p.x*9.+seed*3.+sin(p.y*7.+t*1.3)*1.7+t);
  let grid=smoothstep(.04,.2,abs(fract(p.x*64.)-.5))*smoothstep(.04,.2,abs(fract(p.y*40.)-.5));
  return mix(vec3f(.12,.02,.5),vec3f(1.4,.42,.05),wave)*(.4+2.6*pow(wave,5.))*mix(.35,1.,grid);
}
@fragment fn shade(v:V,@builtin(front_facing) front:bool)->G{
  let t=things[v.id];
  var N=normalize(v.normal)*select(-1.,1.,front);
  let kind=i32(t.look.x+.5);
  let V_=normalize(frame.eye.xyz-v.world);
  var base=t.color.rgb;var rough=t.color.a;var class_=1.;var glow=vec3f(0.);
  if(kind==1||kind==2){
    // Paving with thin joints that shrink below a pixel in the distance.
    let q=v.world.xz*vec2f(7.,9.);let row=floor(q.y);
    let cell=vec2f(q.x+fract(row*.5),q.y);
    let e=min(fract(cell),1.-fract(cell));
    let joint=1.-smoothstep(.01,.035,min(e.x*.8,e.y));
    let grain=noise(v.world.xz*90.)*.5+noise(v.world.xz*23.)*.5;
    base*=(.72+.36*hash(floor(cell)))*(.8+.4*grain)*(1.-.55*joint);
    if(kind==2){
      let wet=smoothstep(.42,.6,noise(v.world.xz*2.1+3.));
      rough=mix(.75,.07,wet);base*=mix(1.,.55,wet);
      class_=select(1.,2.,wet>.5);
    }
  }else if(kind==3){class_=0.;glow=panel(v.local.xy,t.look.z);}
  else if(kind==4){class_=0.;glow=t.color.rgb*t.look.y;}
  else if(kind==5){
    // Strands thinner than a pixel, cut by hashed alpha as hair and leaves are.
    let s=v.local.xy*vec2f(34.,5.)+vec2f(sin(v.local.y*9.)*1.3,0.);
    let strand=1.-smoothstep(.12,.3,abs(fract(s.x)-.5));
    let tip=smoothstep(.5,.2,abs(v.local.y));
    if(strand*tip<=hash(v.at.xy+vec2f(5.3,9.1)*(frame.time.z%64.))){discard;}
    class_=3.;N=normalize(N+vec3f(0.,.4,0.));
  }else if(kind==6){class_=3.;}
  let L=frame.sun.xyz;
  let sun=max(dot(N,L),0.)*frame.sunColor.rgb*frame.sun.w;
  let up=N.y*.5+.5;
  let fill=mix(frame.sky.rgb*.35,frame.sky.rgb,up);
  var c=base*(sun+fill);
  // Lamps along the avenue light the ground and glint in the puddles.
  for(var i=0;i<6;i++){
    let l=vec3f(select(-1.35,1.35,(i&1)==1),.72,-1.-f32(i/2)*2.3);
    let d=l-v.world;let r2=dot(d,d);let D=d/sqrt(r2);
    let warm=vec3f(1.,.56,.2)*frame.sky.w;
    c+=base*warm*max(dot(N,D),0.)*.11/(r2+.05);
    let h=max(dot(N,normalize(D+V_)),0.);let a=rough*rough;
    let q=h*h*(a*a-1.)+1.;
    c+=warm*min(a*a/(3.14*q*q),900.)*.0035/(r2+.2)*(.04+.96*pow(1.-max(dot(N,V_),0.),5.))*8.;
  }
  if(class_==2.){
    let R=reflect(-V_,normalize(N+vec3f(noise(v.world.xz*40.)-.5,0.,noise(v.world.zx*37.)-.5)*.02));
    let F=.03+.97*pow(1.-max(dot(N,V_),0.),5.);
    c=mix(c,sky(R)*1.,F);
    // The screens at the back, mirrored.
    let k=(-7.4-v.world.z)/min(R.z,-.001);let hit=v.world+R*k;
    if(R.z<0.&&abs(hit.x)<1.6&&hit.y>.35&&hit.y<1.75){c+=panel(vec2f(hit.x/3.2,(hit.y-1.05)/1.4),0.)*F*frame.sky.w;}
  }
  c+=glow;
  let velocity=(v.now.xy/v.now.z-v.then.xy/v.then.z)*vec2f(.5,-.5);
  return G(vec4f(c,1.),vec4f(encodeNormal(N),rough,class_/3.),vec4f(velocity,0.,1.));
}
struct S{@builtin(position) at:vec4f,@location(0) uv:vec2f}
@vertex fn back(@builtin(vertex_index) i:u32)->S{
  let p=vec2f(f32((i<<1u)&2u),f32(i&2u));return S(vec4f(p.x*2.-1.,1.-p.y*2.,1.,1.),p);
}
@fragment fn heaven(s:S)->G{
  let p=worldAt(s.uv,1.,frame.inverseViewProjection);
  let d=normalize(p-frame.eye.xyz);
  let q=frame.previousViewProjection*vec4f(frame.eye.xyz+d*frame.sunColor.w,1.);
  let was=vec2f(q.x,-q.y)/q.w*.5+.5;
  return G(vec4f(sky(d),1.),vec4f(.5,.5,1.,0.),vec4f(s.uv-frame.jitter.xy-was,0.,1.));
}
`;
const copyWGSL=/* wgsl */`
@group(0) @binding(0) var source:texture_2d<f32>;
@vertex fn screen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  return vec4f(f32((i<<1u)&2u)*2.-1.,1.-f32(i&2u)*2.,0.,1.);
}
@fragment fn show(@builtin(position) at:vec4f)->@location(0) vec4f{return textureLoad(source,vec2i(at.xy),0);}`;

function shapes(){
  const vertices=[],index=[],ranges={};
  const add=(name,g)=>{
    const p=g.attributes.position,n=g.attributes.normal,base=vertices.length/6,first=index.length;
    for(let i=0;i<p.count;i++)vertices.push(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i));
    for(const i of g.index.array)index.push(i+base);
    ranges[name]={first,count:index.length-first};
  };
  add('box',new T.BoxGeometry(1,1,1));
  add('column',new T.CylinderGeometry(.5,.5,1,28));
  add('person',new T.CapsuleGeometry(.5,1,6,18));
  add('ball',new T.SphereGeometry(.5,20,14));
  add('card',new T.PlaneGeometry(1,1));
  return {vertices:new Float32Array(vertices),index:new Uint32Array(index),ranges};
}
// Moods of the festival: noon, sunset and midnight.
export const moods={
  noon:{night:0,nightfall:0,sun:[-.61,.62,.49],sunIntensity:1,sunColor:[1.02,.78,.5],sky:[.36,.45,.6]},
  sunset:{night:1,nightfall:0,sun:[.18,.123,-.97],sunIntensity:1,sunColor:[.42,.13,.035],sky:[.05,.055,.11]},
  midnight:{night:1,nightfall:1,sun:[-.35,.42,-.83],sunIntensity:.5,sunColor:[.035,.06,.12],sky:[.007,.011,.03]}
};
export async function lab({width=480,height=270,outputWidth=width,outputHeight=height,quality=1,mood='sunset'}={}){
  const adapter=await navigator.gpu?.requestAdapter();
  if(!adapter)throw Error('No WebGPU adapter');
  const timed=adapter.features.has('timestamp-query');
  const device=await adapter.requestDevice({requiredFeatures:timed?['timestamp-query']:[]});
  device.addEventListener('uncapturederror',e=>problem(e.error));
  const compile=device.createShaderModule.bind(device);
  device.createShaderModule=o=>{
    const m=compile(o);
    m.getCompilationInfo().then(i=>i.messages.forEach(e=>problem(o.label+' '+e.lineNum+': '+e.message+' | '+o.code.split('\n')[e.lineNum-1])));
    return m;
  };
  const outputFormat='rgba8unorm';
  const post=await createPost(device,{width,height,outputWidth,outputHeight,outputFormat,quality});
  const block=new FrameBlock(device);
  const mesh=shapes(),U=GPUBufferUsage;
  const fill=(data,usage)=>{
    const b=device.createBuffer({size:data.byteLength,usage:usage|U.COPY_DST});device.queue.writeBuffer(b,0,data);return b;
  };
  const vertexBuffer=fill(mesh.vertices,U.VERTEX),indexBuffer=fill(mesh.index,U.INDEX);
  const things=[];
  const put=(shape,color,rough,look,pose)=>things.push({shape,color:[...color,rough],look,pose,before:null});
  const still=(x,y,z,sx,sy,sz,ry=0)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(0,ry,0)),new T.Vector3(sx,sy,sz));
  const fixed=(...a)=>{const m=still(...a);return ()=>m};
  put('box',[.42,.36,.3],.8,[2,0,0,0],fixed(0,-.05,-4,9,.1,16));
  for(let i=0;i<8;i++)put('column',[.55,.47,.4],.7,[0,0,0,0],fixed(i&1?1.7:-1.7,.6,-1.2-(i>>1)*1.55,.2,1.2,.2));
  put('box',[.3,.26,.24],.8,[0,0,0,0],fixed(0,1.05,-7.62,4.2,2.1,.2));
  put('card',[0,0,0],1,[3,0,0,0],fixed(0,1.05,-7.4,3.2,1.4,1));
  for(const x of [-2.1,2.1])put('card',[0,0,0],1,[3,0,x,0],fixed(x*1.1,.9,-6.2,.7,1.5,1,-x*.25));
  for(let i=0;i<6;i++){
    const x=i&1?1.35:-1.35,z=-1-(i>>1)*2.3;
    put('column',[.05,.05,.05],.5,[0,0,0,0],fixed(x,.36,z,.018,.72,.018));
    put('ball',[1,.6,.24],1,[4,16,0,0],fixed(x,.74,z,.05,.05,.05));
  }
  // Thin cables and railings
  for(let i=0;i<5;i++)put('box',[.02,.02,.02],.5,[0,0,0,0],fixed(0,1.3+i*.07,-3-i*.4,3.4,.004,.004,.05*i));
  for(let i=0;i<24;i++)put('box',[.6,.55,.5],.4,[0,0,0,0],fixed(-1.1+i*.045,.07,-1.7,.006,.14,.006));
  put('box',[.6,.55,.5],.4,[0,0,0,0],fixed(-.58,.142,-1.7,1.06,.008,.012));
  for(let i=0;i<7;i++)put('card',[.09,.2,.05],.8,[5,0,0,0],fixed(.95+.05*i,.2,-1.55-.05*i,.4,.4,1,i*.7));
  // People, at rest and walking
  const skins=[[.42,.23,.14],[.2,.1,.06],[.55,.34,.24]],cloth=[[.5,.05,.05],[.05,.12,.4],[.6,.6,.58],[.08,.3,.2]];
  const crowd=[[-.16,-.95,0],[.13,-1.15,0],[-.62,-2.3,.35],[.5,-2.7,-.3],[.05,-3.6,.22],[-.9,-4.4,0],[.9,-5,.1],[.3,-6,0],[-.4,-6.2,0]];
  crowd.forEach(([x,z,v],i)=>{
    const at=t=>x+v*((t+4)%8-4);
    put('person',cloth[i%4],.8,[0,0,0,0],t=>still(at(t),.095,z,.05,.085,.034));
    put('ball',skins[i%3],.5,[6,0,0,0],t=>still(at(t),.203,z,.03,.038,.034));
    put('card',[.05,.03,.02],.7,[5,0,0,0],t=>still(at(t),.215,z+.02,.045,.05,1));
  });
  // A cart that rushes across, and a turning sign
  put('box',[.7,.12,.05],.3,[0,0,0,0],t=>still(-3+(t*2.6)%6,.12,-2,.42,.16,.2));
  put('box',[.7,.6,.2],.3,[0,0,0,0],t=>still(-1.35,.5,-2.1,.3,.12,.01,t*2.4));
  const stride=40,data=new Float32Array(things.length*stride);
  const thingBuffer=device.createBuffer({size:data.byteLength,usage:U.STORAGE|U.COPY_DST});
  const module=device.createShaderModule({code:sceneWGSL});
  const targets=[formats.color,formats.normal,formats.velocity].map(format=>({format}));
  const layout=device.createBindGroupLayout({entries:[{binding:0,visibility:3,buffer:{}},{binding:1,visibility:1|2,buffer:{type:'read-only-storage'}}]});
  const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
  const solid=await device.createRenderPipelineAsync({layout:pipelineLayout,
    vertex:{module,entryPoint:'vertex',buffers:[{arrayStride:24,attributes:[
      {shaderLocation:0,offset:0,format:'float32x3'},{shaderLocation:1,offset:12,format:'float32x3'}]}]},
    fragment:{module,entryPoint:'shade',targets},depthStencil:{format:formats.depth,depthWriteEnabled:true,depthCompare:'less'}});
  const sky=await device.createRenderPipelineAsync({layout:pipelineLayout,vertex:{module,entryPoint:'back'},
    fragment:{module,entryPoint:'heaven',targets},depthStencil:{format:formats.depth,depthWriteEnabled:false,depthCompare:'less-equal'}});
  const bind=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:block.buffer}},{binding:1,resource:{buffer:thingBuffer}}]});
  const camera=new T.PerspectiveCamera(56,width/height,.008,191);
  let G={},size={width,height,outputWidth,outputHeight},count=0,last=null;
  const make=(name,w,h,format,usage=0)=>device.createTexture({label:name,size:[w,h],format,
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC|GPUTextureUsage.COPY_DST|usage});
  function allocate(){
    for(const t of Object.values(G))t.destroy();
    G={};
    for(const name of ['color','normal','velocity','depth'])G[name]=make(name,size.width,size.height,formats[name]);
    G.output=make('output',size.outputWidth,size.outputHeight,outputFormat);
  }
  allocate();
  const view=document.getElementById('view');
  const state={focus:{distance:0,weight:0},cue:0,theater:0,pov:1,mapView:0,viewDepth:7.8};
  // t: seconds, eye and look: camera, jitter: [x,y] or null for the sequence
  function step({t=0,dt=1/60,eye=[0,.26,.2],look=[0,.24,-3],fov=56,jitter,cut=false,speed=0,change={},
    encode=true,before,color,beams=null}={}){
    camera.fov=fov;camera.aspect=size.outputWidth/size.outputHeight;camera.updateProjectionMatrix();
    camera.position.set(...eye);camera.lookAt(...look);camera.updateMatrixWorld();
    const m=moods[mood];
    block.update(camera,{width:size.width,height:size.height,jitter:jitter||jitterAt(count,post.phases),
      sun:new T.Vector3(...m.sun).normalize(),sunIntensity:m.sunIntensity,sunColor:m.sunColor,sky:m.sky,
      night:m.night,nightfall:m.nightfall,time:t,dt,haze:.084,cut:cut||!last,quality,speed});
    count++;
    let o=0;
    const order=Object.keys(mesh.ranges),lists=order.map(s=>things.filter(x=>x.shape===s));
    for(const thing of lists.flat()){
      const now=thing.pose(t);
      now.toArray(data,o);(cut||!thing.before?now:thing.before).toArray(data,o+16);
      data.set(thing.color,o+32);data.set(thing.look,o+36);
      thing.before=now.clone();o+=stride;
    }
    device.queue.writeBuffer(thingBuffer,0,data);
    const encoder=device.createCommandEncoder();
    const run=encoder.beginRenderPass({colorAttachments:['color','normal','velocity'].map(n=>(
      {view:G[n].createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]})),
      depthStencilAttachment:{view:G.depth.createView(),depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1}});
    run.setBindGroup(0,bind);run.setPipeline(sky);run.draw(3);
    run.setPipeline(solid);run.setVertexBuffer(0,vertexBuffer);run.setIndexBuffer(indexBuffer,'uint32');
    let first=0;
    order.forEach((name,i)=>{
      const r=mesh.ranges[name],n=lists[i].length;
      if(n)run.drawIndexed(r.count,n,r.first,0,first);
      first+=n;
    });
    run.end();
    if(before){device.queue.submit([encoder.finish()]);before(device,G);return finish(device.createCommandEncoder())}
    return finish(encoder);
    function finish(encoder){
      last={night:m.night,nightfall:m.nightfall,haze:.084,time:t,...state,...change,cut};
      if(encode)develop(encoder,{color,beams});
      device.queue.submit([encoder.finish()]);
    }
  }
  function develop(encoder,{color,beams}){
    const frame=block,depth=G.depth.createView(),normal=G.normal.createView();
    const ambient=post.ambient(encoder,{frame,depth,normal});
    post.encode(encoder,{frame,color:color||G.color.createView(),depth,normal,velocity:G.velocity.createView(),
      ambient,beams,output:G.output.createView(),state:last});
  }
  const bytes={rgba8unorm:4,rgb10a2unorm:4,rg16float:4,rgba16float:8,r32float:4,depth32float:4};
  async function read(texture,{level=0}={}){
    texture=texture.texture||texture;
    const w=Math.max(1,texture.width>>level),h=Math.max(1,texture.height>>level),size=bytes[texture.format];
    const row=Math.ceil(w*size/256)*256;
    const buffer=device.createBuffer({size:row*h,usage:U.MAP_READ|U.COPY_DST});
    const encoder=device.createCommandEncoder();
    encoder.copyTextureToBuffer({texture,mipLevel:level,aspect:texture.format==='depth32float'?'depth-only':'all'},{buffer,bytesPerRow:row},[w,h]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const all=buffer.getMappedRange(),n=size/({rgba8unorm:1,rgba16float:2,rg16float:2}[texture.format]||4);
    const out=new Float32Array(w*h*n);
    for(let y=0;y<h;y++){
      if(texture.format==='rgba8unorm'){const a=new Uint8Array(all,y*row,w*n);for(let i=0;i<w*n;i++)out[y*w*n+i]=a[i]/255}
      else if(/16float/.test(texture.format)){const a=new Uint16Array(all,y*row,w*n);for(let i=0;i<w*n;i++)out[y*w*n+i]=T.DataUtils.fromHalfFloat(a[i])}
      else out.set(new Float32Array(all,y*row,w*n),y*w*n);
    }
    buffer.unmap();buffer.destroy();
    return {width:w,height:h,channels:n,data:out};
  }
  // Put a texture on the page. Linear textures get a quick square root.
  async function show(texture=G.output,{gain=1,channel=-1,zoom=1,level=0}={}){
    texture=texture.texture||texture;
    const a=await read(texture,{level}),image=new ImageData(a.width,a.height),linear=texture.format!=='rgba8unorm';
    for(let i=0;i<a.width*a.height;i++){
      for(let k=0;k<3;k++){
        const v=a.data[i*a.channels+(channel<0?Math.min(k,a.channels-1):channel)]*gain;
        image.data[4*i+k]=255*(linear?Math.sqrt(Math.max(0,v)):v);
      }
      image.data[4*i+3]=255;
    }
    view.width=a.width;view.height=a.height;view.style.width=a.width*zoom+'px';
    view.getContext('2d').putImageData(image,0,0);
    return view.toDataURL('image/png');
  }
  return {device,post,block,camera,state,errors,formats,moods,T,
    get buffers(){return G},get size(){return size},get frames(){return count},
    get resolved(){return post.textures.resolved.find(t=>t.view===post.history)},
    step,read,show,make,develop,
    set mood(m){mood=m},
    resize(next){size={...size,...next};post.resize(next);allocate();last=null},
    async settled(){await device.queue.onSubmittedWorkDone();return errors.splice(0)},
    destroy(){post.destroy();for(const t of Object.values(G))t.destroy();device.destroy()}
  };
}
Object.assign(globalThis,{lab,labErrors:errors});
if(new URLSearchParams(location.search).has('run')){
  const p=new URLSearchParams(location.search);
  const l=await lab({width:Number(p.get('w')||960),height:Number(p.get('h')||540),
    outputWidth:Number(p.get('W')||p.get('w')||960),outputHeight:Number(p.get('H')||p.get('h')||540),
    quality:Number(p.get('q')||2),mood:p.get('mood')||'sunset'});
  const canvas=document.getElementById('view'),context=canvas.getContext('webgpu');
  canvas.width=l.size.outputWidth;canvas.height=l.size.outputHeight;
  context.configure({device:l.device,format:'rgba8unorm'});
  const module=l.device.createShaderModule({code:copyWGSL});
  const copy=l.device.createRenderPipeline({layout:'auto',vertex:{module},fragment:{module,targets:[{format:'rgba8unorm'}]}});
  const start=performance.now();let before=start;
  const draw=now=>{
    const t=(now-start)/1000,sway=p.has('still')?0:Math.sin(t*.4)*.3;
    l.step({t,dt:Math.min(.1,(now-before)/1000),eye:[sway,.26,.2],look:[sway*.4,.24,-3]});before=now;
    const encoder=l.device.createCommandEncoder();
    const run=encoder.beginRenderPass({colorAttachments:[{view:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'}]});
    run.setPipeline(copy);
    run.setBindGroup(0,l.device.createBindGroup({layout:copy.getBindGroupLayout(0),entries:[{binding:0,resource:l.buffers.output.createView()}]}));
    run.draw(3);run.end();l.device.queue.submit([encoder.finish()]);
    const times=l.post.timings;
    document.getElementById('log').textContent=[...errors,...times?Object.entries(times).map(([k,v])=>k+' '+v.toFixed(2)+' ms'):[]].join('\n');
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
