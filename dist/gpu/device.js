// A WebGPU backend with the interface of three.js's WebGLRenderer, as far as
// the game uses it. It draws the same scenes, geometries, textures and
// ShaderMaterials. See docs/gpu.md for the frame around it.
import {T} from '../model.js';
import {translate} from './glsl.js';
import {formats} from './frame.js';

const {TEXTURE_BINDING:SAMPLED,COPY_DST,COPY_SRC,RENDER_ATTACHMENT,STORAGE_BINDING}=globalThis.GPUTextureUsage||{};
const wraps={[T.RepeatWrapping]:'repeat',[T.MirroredRepeatWrapping]:'mirror-repeat',[T.ClampToEdgeWrapping]:'clamp-to-edge'};
const compares={[T.NeverCompare]:'never',[T.LessCompare]:'less',[T.EqualCompare]:'equal',[T.LessEqualCompare]:'less-equal',
  [T.GreaterCompare]:'greater',[T.NotEqualCompare]:'not-equal',[T.GreaterEqualCompare]:'greater-equal',[T.AlwaysCompare]:'always'};
const depthCompares={[T.NeverDepth]:'never',[T.AlwaysDepth]:'always',[T.LessDepth]:'less',[T.LessEqualDepth]:'less-equal',
  [T.EqualDepth]:'equal',[T.GreaterEqualDepth]:'greater-equal',[T.GreaterDepth]:'greater',[T.NotEqualDepth]:'not-equal'};
const factors={[T.ZeroFactor]:'zero',[T.OneFactor]:'one',[T.SrcColorFactor]:'src',[T.OneMinusSrcColorFactor]:'one-minus-src',
  [T.SrcAlphaFactor]:'src-alpha',[T.OneMinusSrcAlphaFactor]:'one-minus-src-alpha',[T.DstAlphaFactor]:'dst-alpha',
  [T.OneMinusDstAlphaFactor]:'one-minus-dst-alpha',[T.DstColorFactor]:'dst',[T.OneMinusDstColorFactor]:'one-minus-dst'};
const operations={[T.AddEquation]:'add',[T.SubtractEquation]:'subtract',[T.ReverseSubtractEquation]:'reverse-subtract',[T.MinEquation]:'min',[T.MaxEquation]:'max'};
const matrix=new T.Matrix4(),normal=new T.Matrix3(),center=new T.Vector3(),frustum=new T.Frustum(),viewProjection=new T.Matrix4();
const opaqueOrder=(a,b)=>a.order-b.order||a.bucket-b.bucket||a.shader-b.shader||a.type-b.type||a.z-b.z||a.id-b.id;
const blendOrder=(a,b)=>a.order-b.order||b.z-a.z||a.id-b.id;
const align=(n,to)=>Math.ceil(n/to)*to;

export async function gpuDevice(){
  if(!navigator.gpu)return null;
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!adapter)return null;
  const L=adapter.limits,want={
    maxTextureDimension2D:Math.min(16384,L.maxTextureDimension2D),
    maxBufferSize:L.maxBufferSize,maxStorageBufferBindingSize:L.maxStorageBufferBindingSize,
    maxVertexBuffers:L.maxVertexBuffers,maxVertexAttributes:L.maxVertexAttributes,
    maxSampledTexturesPerShaderStage:L.maxSampledTexturesPerShaderStage,maxSamplersPerShaderStage:L.maxSamplersPerShaderStage,
    maxColorAttachmentBytesPerSample:L.maxColorAttachmentBytesPerSample,
    maxStorageTexturesPerShaderStage:L.maxStorageTexturesPerShaderStage,
    maxInterStageShaderVariables:L.maxInterStageShaderVariables
  };
  for(const k in want)if(want[k]===undefined)delete want[k];
  const requiredFeatures=['float32-filterable','rg11b10ufloat-renderable','timestamp-query','bgra8unorm-storage','shader-f16'].filter(f=>adapter.features.has(f));
  const device=await adapter.requestDevice({requiredLimits:want,requiredFeatures});
  const info=adapter.info||{};
  device.software=!!adapter.isFallbackAdapter||!!info.isFallbackAdapter||/swiftshader|llvmpipe|lavapipe|software|warp/i.test([info.vendor,info.architecture,info.device,info.description].join(' '));
  return device;
}

// Stands in for TextureLoader. A bitmap decodes off the main thread and keeps
// the colour of transparent pixels.
export const bitmapLoader={
  async loadAsync(url){
    const response=await fetch(url);
    if(!response.ok)throw new Error(url+' could not load');
    const image=await createImageBitmap(await response.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
    const texture=new T.Texture(image);texture.needsUpdate=true;
    return texture;
  }
};

let ids=0;
const shaderIds=new Map();
const stateLayout=[['side',2],['blending',3],['transparent',1],['depthTest',1],['depthWrite',1],['depthFunc',3],['colorWrite',1],['alphaToCoverage',1],['polygonOffset',1]];

export class GPURenderer{
  constructor({canvas,device}){
    this.isWebGPU=true;this.device=device;this.domElement=canvas;
    this.format=navigator.gpu.getPreferredCanvasFormat();
    this.context=canvas.getContext('webgpu');
    if(!this.context)throw new Error('No WebGPU canvas');
    this.context.configure({device,format:this.format,alphaMode:'opaque',usage:RENDER_ATTACHMENT|COPY_SRC|SAMPLED});
    const limit=device.limits.maxTextureDimension2D;
    this.capabilities={isWebGL2:true,maxTextureSize:limit,getMaxAnisotropy:()=>16};
    this.extensions={has:()=>true};
    this.info={render:{calls:0,triangles:0},frame:0,pipelines:0};
    // Set before the first draw once the G-buffer frame exists (docs/HANDOFF.md).
    // Until then the materials write the same picture as in WebGL.
    this.surfaces=false;
    this.renderItems=new WeakMap();
    this.vertexSlots=[];
    this.textureRecords=[];
    this.offsets=new Uint32Array(2);
    this.drawCount={};
    this.staticWorld={matrixWorld:new T.Matrix4()};
    this.filterable=device.features.has('float32-filterable');
    this.ratio=1;this.width=canvas.width;this.height=canvas.height;
    this.clear={r:0,g:0,b:0,a:1};
    this.target=null;this.frame=0;this.jitter=[0,0];
    this.programs=new Map();this.pipelines=new Map();this.layouts=new Map();this.samplers=new Map();
    this.textures=new WeakMap();this.buffers=new WeakMap();this.geometries=new WeakMap();this.materials=new WeakMap();this.targets=new WeakMap();
    this.unit=device.limits.minUniformBufferOffsetAlignment;
    this.objectLayout=device.createBindGroupLayout({label:'Object',entries:[0,1].map(binding=>({binding,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:176}}))});
    this.reserve(1<<20);
    this.empty=this.solid([0,0,0,255]);
    this.far=device.createTexture({label:'Far depth',size:[1,1],format:'depth32float',usage:SAMPLED|RENDER_ATTACHMENT});
    const e=device.createCommandEncoder();e.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:this.far.createView(),depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1}}).end();
    device.queue.submit([e.finish()]);
    this.farRecord={id:++ids,view:this.far.createView(),sampler:this.sampler({min:'nearest',mag:'nearest'}),filter:false,depth:true};
    this.lost=false;this.errors=0;this.onError=null;
    if(/[?&]debug/.test(location.search))globalThis.gpuRenderer=this;
    device.addEventListener('uncapturederror',e=>{this.errors++;this.onError?.(e.error)});
    device.lost.then(info=>{
      this.lost=true;
      // Only a shutdown initiated by this renderer is expected.
      if(this.disposed)return;
      const message=info.message||'Device lost';
      console.warn('WebGPU: '+message);
      this.onError?.(new Error(message));
      if(!this.disposed)canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
    });
  }
  getContext(){return this.context}
  setPixelRatio(ratio){if(ratio===this.ratio)return;this.ratio=ratio;this.setSize(this.width,this.height,false)}
  setSize(w,h,style=true){
    this.width=w;this.height=h;
    const c=this.domElement,x=Math.max(1,Math.floor(w*this.ratio)),y=Math.max(1,Math.floor(h*this.ratio));
    if(c.width!==x)c.width=x;if(c.height!==y)c.height=y;
    if(style){c.style.width=w+'px';c.style.height=h+'px'}
  }
  setClearColor(color,alpha=1){center.set(...new T.Color(color).toArray());this.clear={r:center.x,g:center.y,b:center.z,a:alpha}}
  getRenderTarget(){return this.target}
  setRenderTarget(target){this.target=target}
  // done becomes true when the graphics processor has caught up.
  fence(){const f={done:false};this.device.queue.onSubmittedWorkDone().then(()=>f.done=true,()=>f.done=true);return f}
  // Call once a frame, after the last render(). Uniforms of the frame before
  // stay readable for motion vectors.
  nextFrame(){this.frame++;this.info.frame=this.frame;this.half=1-this.half;this.cursor=this.flushed=this.half*this.space}

  // ---------------------------------------------------------------- Uniforms
  reserve(bytes){
    this.uniformBuffer?.destroy();
    this.space=bytes;this.half??=0;
    this.staging=new ArrayBuffer(bytes*2);this.floats=new Float32Array(this.staging);this.words=new Uint32Array(this.staging);this.ints=new Int32Array(this.staging);
    this.uniformBuffer=this.device.createBuffer({label:'Uniforms',size:bytes*2,usage:GPUBufferUsage.UNIFORM|COPY_DST_BUFFER});
    this.cursor=this.flushed=this.half*bytes;this.generation=(this.generation||0)+1;
    this.objectGroup=this.device.createBindGroup({layout:this.objectLayout,entries:[0,1].map(binding=>({binding,resource:{buffer:this.uniformBuffer,size:176}}))});
  }
  allocate(bytes){
    const at=this.cursor;
    if(at+bytes>(this.half+1)*this.space)return -1;
    this.cursor+=align(bytes,this.unit);
    return at;
  }
  flush(){
    if(this.cursor>this.flushed)this.device.queue.writeBuffer(this.uniformBuffer,this.flushed,this.staging,this.flushed,Math.min(align(this.cursor-this.flushed,4),(this.half+1)*this.space-this.flushed));
    this.flushed=this.cursor;
  }
  put(field,value,at){
    const f=this.floats,{type,size,count,stride}=field;let i=at/4+field.offset;
    if(value===undefined||value===null){f.fill(0,i,i+Math.max(size,stride*count));return}
    if(count){
      if(ArrayBuffer.isView(value)||typeof value[0]==='number'){
        const each=type.startsWith('mat')?0:size,out=type==='int'?this.ints:f;
        if(!each){f.set(value.length>stride*count?value.subarray(0,stride*count):value,i);return}
        for(let k=0;k<count;k++)for(let c=0;c<each;c++)out[i+k*stride+c]=value[k*each+c]||0;
      }else for(let k=0;k<count&&k<value.length;k++)this.one(type,value[k],i+k*stride);
    }else this.one(type,value,i);
  }
  one(type,v,i){
    const f=this.floats;
    if(typeof v==='number'){if(type==='int')this.ints[i]=v;else if(type==='uint'||type==='bool')this.words[i]=v;else f[i]=v;return}
    if(typeof v==='boolean'){if(type==='float')f[i]=Number(v);else this.words[i]=Number(v);return}
    if(v.isMatrix4){const e=v.elements;for(let k=0;k<16;k++)f[i+k]=e[k];return}
    if(v.isMatrix3){const e=v.elements;for(let c=0;c<3;c++){f[i+4*c]=e[3*c];f[i+4*c+1]=e[3*c+1];f[i+4*c+2]=e[3*c+2]}return}
    if(v.isColor){f[i]=v.r;f[i+1]=v.g;f[i+2]=v.b;return}
    if(v.x!==undefined){
      const out=type.startsWith('ivec')?this.ints:f;
      out[i]=v.x;out[i+1]=v.y;if(v.z!==undefined&&type.at(-1)>2)out[i+2]=v.z;if(v.w!==undefined&&type.at(-1)>3)out[i+3]=v.w;return;
    }
    if(type==='mat3x3'){for(let c=0;c<3;c++)for(let r=0;r<3;r++)f[i+4*c+r]=v[3*c+r];return}
    for(let k=0;k<v.length;k++)f[i+k]=v[k];
  }

  // ---------------------------------------------------------------- Textures
  sampler({min='linear',mag='linear',mip='nearest',u='clamp-to-edge',v='clamp-to-edge',anisotropy=1,compare}){
    if(min!=='linear'||mag!=='linear'||mip!=='linear')anisotropy=1;
    const key=[min,mag,mip,u,v,anisotropy,compare].join();
    let s=this.samplers.get(key);
    if(!s)this.samplers.set(key,s=this.device.createSampler({minFilter:min,magFilter:mag,mipmapFilter:mip,addressModeU:u,addressModeV:v,maxAnisotropy:anisotropy,...compare?{compare}:{}}));
    return s;
  }
  samplerFor(t,mips=true){
    const near=f=>f===T.NearestFilter||f===T.NearestMipmapNearestFilter||f===T.NearestMipmapLinearFilter;
    return this.sampler({min:near(t.minFilter)?'nearest':'linear',mag:t.magFilter===T.NearestFilter?'nearest':'linear',
      mip:mips&&(t.minFilter===T.LinearMipmapLinearFilter||t.minFilter===T.NearestMipmapLinearFilter)?'linear':'nearest',
      u:wraps[t.wrapS],v:wraps[t.wrapT],anisotropy:mips?Math.max(1,t.anisotropy|0):1,compare:t.isDepthTexture&&t.compareFunction?compares[t.compareFunction]:undefined});
  }
  solid(bytes){
    const texture=this.device.createTexture({label:'Solid',size:[1,1],format:'rgba8unorm',usage:SAMPLED|COPY_DST});
    this.device.queue.writeTexture({texture},new Uint8Array(bytes),{},[1,1]);
    return {id:++ids,texture,view:texture.createView(),sampler:this.sampler({}),filter:true};
  }
  // The GPU copy of a three.js texture. Uploads a new version when it changes.
  texture(t){
    if(!t)return this.empty;
    if(t.isGPURecord)return t;
    let r=this.textures.get(t);
    if(t.isRenderTargetTexture||t.isDepthTexture)return r||(t.isDepthTexture?this.farRecord:this.empty);
    if(r&&r.version===t.version)return r;
    const image=t.image;
    if(!image||!t.version||image.complete===false)return r||this.empty;
    const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
    if(!w||!h)return r||this.empty;
    const typed=!!image.data,format=!typed?'rgba8unorm':
      t.type===T.FloatType?(t.format===T.RedFormat?'r32float':t.format===T.RGFormat?'rg32float':'rgba32float'):
      t.type===T.HalfFloatType?(t.format===T.RedFormat?'r16float':t.format===T.RGFormat?'rg16float':'rgba16float'):
      t.format===T.RedFormat?'r8unorm':t.format===T.RGFormat?'rg8unorm':'rgba8unorm';
    const float=format.includes('32float');
    const mips=t.generateMipmaps&&t.minFilter!==T.NearestFilter&&t.minFilter!==T.LinearFilter&&!float,levels=mips?1+Math.floor(Math.log2(Math.max(w,h))):1;
    if(!r||r.width!==w||r.height!==h||r.format!==format||r.levels!==levels){
      if(r)r.texture.destroy();
      else t.addEventListener('dispose',()=>{const r=this.textures.get(t);r?.texture.destroy();this.textures.delete(t)});
      const texture=this.device.createTexture({label:t.name||'Texture',size:[w,h],format,mipLevelCount:levels,usage:SAMPLED|COPY_DST|COPY_SRC|(typed&&!mips?0:RENDER_ATTACHMENT)});
      r={id:++ids,texture,view:texture.createView(),width:w,height:h,format,levels,filter:!float||this.filterable&&t.magFilter!==T.NearestFilter};
      this.textures.set(t,r);
    }
    r.version=t.version;r.sampler=this.samplerFor(t,levels>1);
    if(typed){
      const channels=/^rgba/.test(format)?4:/^rg/.test(format)?2:1,bytes=channels*(float?4:/16/.test(format)?2:1);
      let data=image.data;
      if(t.flipY){const row=w*channels,copy=new data.constructor(data.length);for(let y=0;y<h;y++)copy.set(data.subarray(y*row,(y+1)*row),(h-1-y)*row);data=copy}
      this.device.queue.writeTexture({texture:r.texture},data,{bytesPerRow:w*bytes,rowsPerImage:h},[w,h]);
    }else this.copyImage(image,t,r.texture,w,h);
    if(levels>1)this.mipmaps(r.texture,format,levels);
    t.onUpdate?.(t);
    return r;
  }
  copyImage(image,t,texture,w,h){
    const go=source=>this.device.queue.copyExternalImageToTexture({source,flipY:!!t.flipY},{texture,premultipliedAlpha:!!t.premultiplyAlpha},[w,h]);
    try{go(image)}catch{
      // Browsers that only take bitmaps and canvases.
      const c=new OffscreenCanvas(w,h);c.getContext('2d',{willReadFrequently:false}).drawImage(image,0,0);go(c);
    }
  }
  mipmaps(texture,format,levels){
    const d=this.device;this.mipPipelines??=new Map();
    let p=this.mipPipelines.get(format);
    if(!p){
      this.mipModule??=d.createShaderModule({label:'Mipmaps',code:`
@group(0) @binding(0) var image:texture_2d<f32>;@group(0) @binding(1) var smp:sampler;
struct O{@builtin(position) at:vec4f,@location(0) uv:vec2f}
@vertex fn vs(@builtin(vertex_index) i:u32)->O{let p=vec2f(f32((i<<1u)&2u),f32(i&2u));return O(vec4f(p*2.-1.,0.,1.),vec2f(p.x,1.-p.y));}
@fragment fn fs(o:O)->@location(0) vec4f{return textureSampleLevel(image,smp,o.uv,0.);}`});
      p=d.createRenderPipeline({label:'Mipmaps',layout:'auto',vertex:{module:this.mipModule},fragment:{module:this.mipModule,targets:[{format}]}});
      this.mipPipelines.set(format,p);
    }
    const e=d.createCommandEncoder(),sampler=this.sampler({});
    for(let i=1;i<levels;i++){
      const pass=e.beginRenderPass({colorAttachments:[{view:texture.createView({baseMipLevel:i,mipLevelCount:1}),loadOp:'clear',storeOp:'store'}]});
      pass.setPipeline(p);
      pass.setBindGroup(0,d.createBindGroup({layout:p.getBindGroupLayout(0),entries:[{binding:0,resource:texture.createView({baseMipLevel:i-1,mipLevelCount:1})},{binding:1,resource:sampler}]}));
      pass.draw(3);pass.end();
    }
    d.queue.submit([e.finish()]);
  }
  // The GPU side of a WebGLRenderTarget.
  renderTarget(target){
    let r=this.targets.get(target);
    if(r&&r.width===target.width&&r.height===target.height)return r;
    if(!r)target.addEventListener('dispose',()=>{const r=this.targets.get(target);r?.color?.destroy();r?.depth?.destroy();this.targets.delete(target);this.textures.delete(target.texture);if(target.depthTexture)this.textures.delete(target.depthTexture)});
    else{r.color?.destroy();r.depth?.destroy()}
    const {width,height}=target,t=target.texture,format=t.type===T.HalfFloatType?'rgba16float':t.type===T.FloatType?'rgba32float':'rgba8unorm';
    r={width,height,format,color:this.device.createTexture({label:t.name||'Target',size:[width,height],format,usage:RENDER_ATTACHMENT|SAMPLED|COPY_SRC})};
    r.colorView=r.color.createView();
    this.textures.set(t,{id:++ids,texture:r.color,view:r.colorView,sampler:this.samplerFor(t,false),filter:format!=='rgba32float'});
    if(target.depthBuffer||target.depthTexture){
      r.depth=this.device.createTexture({label:'Target depth',size:[width,height],format:'depth32float',usage:RENDER_ATTACHMENT|SAMPLED});
      r.depthView=r.depth.createView();
      const d=target.depthTexture;
      if(d)this.textures.set(d,{id:++ids,texture:r.depth,view:r.depthView,sampler:d.compareFunction?this.samplerFor(d,false):this.sampler({min:'nearest',mag:'nearest'}),filter:false,depth:true});
    }
    this.targets.set(target,r);
    return r;
  }

  // ---------------------------------------------------------------- Geometry
  // WebGPU wants strides and offsets in steps of four bytes. Sources that
  // are packed more tightly get a padded copy.
  vertexBuffer(source,attributes){
    let r=this.buffers.get(source);
    if(r&&r.version===source.version&&attributes.every(a=>r.offsets.has(this.slotKey(a))))return r;
    const array=source.array,unit=array.BYTES_PER_ELEMENT,interleaved=source.isInterleavedBuffer,stride=(interleaved?source.stride:source.itemSize)*unit;
    if(!r){r={offsets:new Map(),uses:[],epoch:0};this.buffers.set(source,r)}
    const known=r.uses.length;
    for(const a of attributes)if(!r.offsets.has(this.slotKey(a))){r.offsets.set(this.slotKey(a),0);r.uses.push({offset:(interleaved?a.offset:0)*unit,bytes:a.itemSize*unit,key:this.slotKey(a)})}
    const tight=stride%4||r.uses.some(u=>u.offset%4||u.bytes%4&&u.offset+align(u.bytes,4)>stride);
    let bytes;
    if(tight){
      if(r.uses.length!==known||r.copy?.length!==r.stride*(array.byteLength/stride|0)){
        let at=0;for(const u of r.uses){r.offsets.set(u.key,at);u.to=at;at+=align(u.bytes,4)}
        r.stride=at;r.copy=new Uint8Array(at*(array.byteLength/stride|0));r.buffer?.destroy();r.buffer=null;r.epoch++;
      }
      const from=new Uint8Array(array.buffer,array.byteOffset,array.byteLength),to=r.copy,n=from.length/stride|0;
      for(const u of r.uses)for(let i=0,a=u.offset,b=u.to;i<n;i++,a+=stride,b+=r.stride)for(let k=0;k<u.bytes;k++)to[b+k]=from[a+k];
      bytes=to;
    }else{
      for(const u of r.uses)r.offsets.set(u.key,u.offset);
      r.stride=stride;bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    }
    const size=Math.max(4,align(bytes.byteLength,4));
    if(!r.buffer||r.size!==size){
      r.buffer?.destroy();r.size=size;r.id=++ids;
      r.buffer=this.device.createBuffer({label:'Vertices',size,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.STORAGE|COPY_DST_BUFFER});
      this.write(r.buffer,0,bytes,0,bytes.byteLength);
    }else if(r.version!==source.version){
      const ranges=source.updateRanges;
      if(ranges?.length&&!tight)for(const {start,count} of ranges){const a=start*unit&~3,b=Math.min(bytes.byteLength,align((start+count)*unit,4));if(b>a)this.write(r.buffer,a,bytes,a,b-a)}
      else this.write(r.buffer,0,bytes,0,bytes.byteLength);
      source.clearUpdateRanges?.();
    }
    if(r.version===undefined)source.onUploadCallback?.();
    r.version=source.version;
    return r;
  }
  slotKey(a){return a.isInterleavedBufferAttribute?a.offset*8+a.itemSize:a.itemSize}
  write(buffer,at,bytes,from,length){
    const whole=length&~3;
    if(whole)this.device.queue.writeBuffer(buffer,at,bytes.buffer,bytes.byteOffset+from,whole);
    if(length>whole){const end=new Uint8Array(4);end.set(bytes.subarray(from+whole,from+length));this.device.queue.writeBuffer(buffer,at+whole,end)}
  }
  indexBuffer(index){
    let r=this.buffers.get(index);
    if(r&&r.version===index.version)return r;
    let {array}=index;if(array.BYTES_PER_ELEMENT===1)array=new Uint16Array(array);
    const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength),size=align(bytes.byteLength,4)||4;
    if(!r||r.size!==size){r?.buffer.destroy();r={size,format:array.BYTES_PER_ELEMENT===4?'uint32':'uint16',buffer:this.device.createBuffer({label:'Indices',size,usage:GPUBufferUsage.INDEX|GPUBufferUsage.STORAGE|COPY_DST_BUFFER})};this.buffers.set(index,r)}
    this.write(r.buffer,0,bytes,0,bytes.byteLength);
    r.version=index.version;return r;
  }
  vertexFormat(a){
    const array=a.isInterleavedBufferAttribute?a.data.array:a.array,n=a.itemSize;
    if(array instanceof Float32Array)return 'float32'+(n>1?'x'+n:'');
    const bits=array.BYTES_PER_ELEMENT*8,signed=/^Int/.test(array.constructor.name);
    if(bits===32)return (signed?'sint32':'uint32')+(n>1?'x'+n:'');
    return (a.normalized?signed?'snorm':'unorm':signed?'sint':'uint')+bits+'x'+(bits===8?4:n>2?4:2);
  }
  integers(geometry){
    const out={};
    for(const [name,a] of Object.entries(geometry.attributes)){
      const array=a.isInterleavedBufferAttribute?a.data.array:a.array;
      if(!(array instanceof Float32Array)&&!a.normalized)out[name]=/^Int/.test(array.constructor.name)?'int':'uint';
    }
    return out;
  }

  // ---------------------------------------------------------------- Programs
  materialRecord(material){
    let m=this.materials.get(material);
    if(!m||m.version!==material.version){
      const key=JSON.stringify(material.defines||{})+material.vertexShader+'\n#'+material.fragmentShader;
      if(!shaderIds.has(key))shaderIds.set(key,shaderIds.size+1);
      m={version:material.version,shader:shaderIds.get(key),programs:new Map(),blocks:new Map()};
      this.materials.set(material,m);
    }
    return m;
  }
  program(material,mode,integers){
    const m=this.materialRecord(material);
    const id=integers.key?mode+integers.key:mode;
    let p=m.programs.get(id);
    if(p)return p;
    const key=m.shader+':'+id;
    p=this.programs.get(key);
    if(!p){
      const code=translate({vertex:material.vertexShader,fragment:material.fragmentShader,defines:{...material.defines,...this.surfaces?{GPU:1}:{}},
        points:!!(mode&1),velocity:!!(mode&2),surface:!!(mode&4),cutout:!!(mode&8),depthOnly:!!(mode&16),flat:!!(mode&32),palette:mode&64?'add':mode&128?'mix':'',integers:integers.types});
      p={...code,id:++ids,key};
      const label=(material.name||material.type)+' '+m.shader;p.label=label;
      p.vs=this.device.createShaderModule({label:label+' vertex',code:code.vertex});
      p.fs=this.device.createShaderModule({label:label+' fragment',code:code.fragment});
      p.fields=code.material.fields.slice(2); // after screen and moment
      p.velocity=!!(mode&2);
      this.programs.set(key,p);
    }
    m.programs.set(id,p);
    return p;
  }
  materialLayout(p,kinds){
    p.layouts??=new Map();
    let l=p.layouts.get(kinds);
    if(l)return l;
    const both=GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,entries=[{binding:0,visibility:both,buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:p.material.bytes}}];
    if(p.velocity)entries.push({binding:1,visibility:GPUShaderStage.VERTEX,buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:p.material.bytes}});
    p.textures.forEach((t,i)=>{
      const visibility=(t.vertex?GPUShaderStage.VERTEX:0)|(t.fragment?GPUShaderStage.FRAGMENT:0),filter=!(kinds>>i&1);
      entries.push({binding:t.binding,visibility,texture:{sampleType:t.shadow?'depth':filter?'float':'unfilterable-float'}},
        {binding:t.binding+1,visibility,sampler:{type:t.shadow?'comparison':filter?'filtering':'non-filtering'}});
    });
    const group=this.device.createBindGroupLayout({label:p.label,entries});
    l={group,pipeline:this.device.createPipelineLayout({bindGroupLayouts:[group,this.objectLayout]})};
    p.layouts.set(kinds,l);
    return l;
  }
  // Buffers and formats of a geometry, for the attributes a program reads.
  inputs(geometry,p,material){
    let g=this.geometries.get(geometry);
    if(!g){
      g={programs:new Map()};this.geometries.set(geometry,g);
      geometry.addEventListener('dispose',()=>{
        this.geometries.delete(geometry);
        for(const a of [...Object.values(geometry.attributes),geometry.index])if(a&&!a.isInterleavedBufferAttribute){this.buffers.get(a)?.buffer?.destroy();this.buffers.delete(a)}
      });
    }
    let v=g.programs.get(p.id);
    const list=p.attributes;
    if(v&&v.sources.length===list.length){
      let valid=true;
      for(const s of v.slots)if(s.record.epoch!==s.epoch||this.buffers.get(s.source)!==s.record){valid=false;break}
      for(let i=0;valid&&i<list.length;i++)valid=geometry.attributes[list[i].name]===v.sources[i];
      if(valid)return v;
    }
    const slots=[],bySource=new Map(),constants=[];
    const step=p.points?'instance':'vertex';
    v={sources:list.map(a=>geometry.attributes[a.name]),slots};
    list.forEach((a,i)=>{
      const from=v.sources[i];
      if(!from){constants.push(a);return}
      const source=from.isInterleavedBufferAttribute?from.data:from;
      let slot=bySource.get(source);
      if(!slot){bySource.set(source,slot={source,uses:[],instanced:!!(source.isInstancedBufferAttribute||source.isInstancedInterleavedBuffer)});slots.push(slot)}
      slot.uses.push({attribute:from,location:a.location,columns:a.columns});
    });
    if(constants.length){
      const data=new Float32Array(16*constants.length),attributes=[];
      constants.forEach((a,i)=>{
        const d=material.defaultAttributeValues?.[a.name]||[0,0,0,1];data.set(d,16*i);
        for(let c=0;c<a.columns;c++)attributes.push({shaderLocation:a.location+c,offset:64*i+16*c,format:'float32x4'});
      });
      const buffer=this.device.createBuffer({label:'Constants',size:data.byteLength,usage:GPUBufferUsage.VERTEX|COPY_DST_BUFFER});
      this.device.queue.writeBuffer(buffer,0,data);
      v.constant={buffer,layout:{arrayStride:0,stepMode:'vertex',attributes}};
    }
    for(const slot of slots){
      // Reserve room for every attribute in the buffer, whichever program asks first.
      slot.all=Object.values(geometry.attributes).filter(a=>(a.isInterleavedBufferAttribute?a.data:a)===slot.source);
      const r=this.vertexBuffer(slot.source,slot.all);slot.record=r;slot.epoch=r.epoch;
      slot.layout={arrayStride:r.stride,stepMode:slot.instanced?'instance':step,attributes:slot.uses.flatMap(u=>{
        const at=r.offsets.get(this.slotKey(u.attribute)),format=this.vertexFormat(u.attribute);
        if(u.columns===1)return [{shaderLocation:u.location,offset:at,format}];
        return Array.from({length:u.columns},(_,c)=>({shaderLocation:u.location+c,offset:at+16*c,format:'float32x4'}));
      })};
    }
    const layouts=[...slots.map(s=>s.layout),...v.constant?[v.constant.layout]:[]];
    if(layouts.length>this.device.limits.maxVertexBuffers)console.warn('WebGPU: '+layouts.length+' vertex buffers in '+p.label);
    const key=JSON.stringify(layouts);
    if(!this.layouts.has(key))this.layouts.set(key,this.layouts.size);
    v.layouts=layouts;v.id=this.layouts.get(key);
    g.programs.set(p.id,v);
    return v;
  }
  // The names of unscaled integer attributes select a shader variant.
  integerKey(geometry){
    let g=geometry.gpuIntegers;
    let count=0;
    for(const key in geometry.attributes)count++;
    if(!g||g.count!==count){
      const types=this.integers(geometry),names=Object.keys(types).sort();
      g={types,key:names.map(n=>','+n+types[n][0]).join(''),count};
      Object.defineProperty(geometry,'gpuIntegers',{value:g,configurable:true,writable:true,enumerable:false});
    }
    return g;
  }
  pipeline(p,v,kinds,material,object,pass,warm=false){
    let state=0;
    for(const [k,bits] of stateLayout)state=state*(1<<bits)+(Number(material[k])&(1<<bits)-1);
    const topology=object.isLineSegments?1:object.isLine?2:0,mirrored=object.matrixWorld.determinant()<0?1:0;
    const simple=!material.polygonOffset&&material.blending!==T.CustomBlending;
    const record=this.materials.get(material),recent=record.recent;
    if(simple&&recent&&recent.p===p&&recent.v===v.id&&recent.kinds===kinds&&recent.state===state&&
      recent.topology===topology&&recent.mirrored===mirrored&&recent.pass===pass.key)return recent.pipeline;
    const key=[p.id,v.id,kinds,state,topology,mirrored,pass.key,material.polygonOffset?material.polygonOffsetFactor+'/'+material.polygonOffsetUnits:'',material.blending===T.CustomBlending?[material.blendSrc,material.blendDst,material.blendEquation,material.blendSrcAlpha,material.blendDstAlpha]:''].join();
    let pipeline=this.pipelines.get(key);
    if(pipeline){
      if(simple)record.recent={p,v:v.id,kinds,state,topology,mirrored,pass:pass.key,pipeline};
      return pipeline;
    }
    const side=material.side,cull=topology||p.points||side===T.DoubleSide?'none':side===T.BackSide?'front':'back';
    // Drawing upside down, as WebGL stores images, turns every triangle over.
    const ccw=!pass.upward!==!!mirrored;
    const colour=material.colorWrite!==false;
    const targets=pass.formats.map((format,i)=>({format,writeMask:colour&&(!i||p.surfaceOut)?0xf:0,...!i&&this.blend(material)?{blend:this.blend(material)}:{}}));
    const depth=pass.depth?{format:'depth32float',depthWriteEnabled:!!(material.depthTest&&material.depthWrite&&!pass.readOnly),
      depthCompare:material.depthTest?depthCompares[material.depthFunc]:'always',
      ...material.polygonOffset&&!topology?{depthBias:Math.round(material.polygonOffsetUnits),depthBiasSlopeScale:material.polygonOffsetFactor}:{}}:undefined;
    const descriptor={
      label:p.label,layout:this.materialLayout(p,kinds).pipeline,
      vertex:{module:p.vs,entryPoint:'vs',buffers:v.layouts},
      primitive:{topology:p.points?'triangle-strip':['triangle-list','line-list','line-strip'][topology],cullMode:cull,frontFace:ccw?'ccw':'cw'},
      ...depth?{depthStencil:depth}:{},
      fragment:{module:p.fs,entryPoint:'fs',targets}
    };
    if(warm){
      // Never make a draw wait for speculative work. A synchronous miss
      // may win the race, in which case keep its pipeline.
      return this.device.createRenderPipelineAsync(descriptor).then(result=>{
        if(!this.lost&&!this.pipelines.has(key)){this.pipelines.set(key,result);this.info.pipelines++}
      });
    }
    pipeline=this.device.createRenderPipeline(descriptor);
    this.pipelines.set(key,pipeline);this.info.pipelines++;
    return pipeline;
  }
  blend(m){
    const pair=(srcFactor,dstFactor,operation='add')=>({srcFactor,dstFactor,operation});
    switch(m.blending){
      case T.NormalBlending:return m.transparent?{color:pair(m.premultipliedAlpha?'one':'src-alpha','one-minus-src-alpha'),alpha:pair('one','one-minus-src-alpha')}:null;
      case T.AdditiveBlending:return {color:pair(m.premultipliedAlpha?'one':'src-alpha','one'),alpha:pair(m.premultipliedAlpha?'one':'src-alpha','one')};
      case T.MultiplyBlending:return {color:pair('zero','src'),alpha:pair('zero','src-alpha')};
      case T.CustomBlending:{
        const color=pair(factors[m.blendSrc],factors[m.blendDst],operations[m.blendEquation]);
        return {color,alpha:pair(factors[m.blendSrcAlpha??m.blendSrc],factors[m.blendDstAlpha??m.blendDst],operations[m.blendEquationAlpha??m.blendEquation])};
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- Drawing
  collect(scene,camera){
    const opaque=[],transparent=[];
    let bucket=0;
    const visit=o=>{
      if(!o.visible)return;
      if(o.layers.test(camera.layers)&&(o.isMesh||o.isPoints||o.isLine)&&o.geometry&&o.material&&(!o.frustumCulled||frustum.intersectsObject(o))){
        const material=scene.overrideMaterial||o.material;
        if(material.visible){
          let z=0;
          if(this.sort!==false){
            const sphere=o.boundingSphere||(o.geometry.boundingSphere||(o.geometry.computeBoundingSphere(),o.geometry.boundingSphere));
            center.copy(sphere.center).applyMatrix4(o.matrixWorld).applyMatrix4(viewProjection);z=center.z;
          }
          let item=this.renderItems.get(o);
          if(!item){item={object:o,id:o.id};this.renderItems.set(o,item)}
          item.material=material;item.z=z;item.order=o.renderOrder;item.type=material.id;
          if(material.transparent)transparent.push(item);
          else{
            // Keep special depth or blend draws as barriers. Within each
            // opaque run group identical shaders across different actors.
            const ordered=!material.depthTest||!material.depthWrite||material.depthFunc!==T.LessEqualDepth||
              material.blending!==T.NormalBlending&&material.blending!==T.NoBlending;
            item.bucket=ordered?++bucket:bucket;
            if(ordered)bucket++;
            item.shader=this.materialRecord(material).shader;
            opaque.push(item);
          }
        }
      }
      for(const c of o.children)visit(c);
    };
    visit(scene);
    opaque.sort(opaqueOrder);
    transparent.sort(blendOrder);
    return {opaque,transparent};
  }
  prepare(scene,camera){
    if(scene.matrixWorldAutoUpdate!==false)scene.updateMatrixWorld();
    if(!camera.parent&&camera.matrixWorldAutoUpdate!==false)camera.updateMatrixWorld();
    scene.onBeforeRender(this,scene,camera,this.target);
    viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    return this.collect(scene,camera);
  }
  render(scene,camera){
    if(this.lost)return;
    const target=this.target,r=target&&this.renderTarget(target),color=r?r.colorView:this.context.getCurrentTexture().createView();
    const lists=this.prepare(scene,camera),width=r?r.width:this.domElement.width,height=r?r.height:this.domElement.height;
    let depth=r?.depthView;
    if(!r){
      const s=this.screenDepth;
      if(!s||s.width!==width||s.height!==height){s?.destroy();this.screenDepth=this.device.createTexture({label:'Screen depth',size:[width,height],format:'depth32float',usage:RENDER_ATTACHMENT})}
      depth=this.screenDepth.createView();
    }
    const pass={formats:[r?r.format:this.format],depth:!!depth,upward:!!r,width,height,mode:0,camera,tag:target?target.texture.id:0,jitter:[0,0]};
    pass.key=pass.formats.join()+Number(pass.depth)+Number(pass.upward);
    const encoder=this.device.createCommandEncoder();
    const e=encoder.beginRenderPass({colorAttachments:[{view:color,loadOp:'clear',storeOp:'store',clearValue:this.clear}],
      ...depth?{depthStencilAttachment:{view:depth,depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1}}:{}});
    this.draw(e,[...lists.opaque,...lists.transparent],pass);
    e.end();
    this.submit(encoder);
  }
  submit(encoder){this.flush();this.device.queue.submit([encoder.finish()])}
  // The main view. Opaque surfaces fill the G-buffer. The caller can then add
  // reflections before renderTransparent() draws over them.
  renderSurface(encoder,scene,camera,views,{width,height,jitter=[0,0],moment=0,linear=false,now=null,last=null}){
    const lists=this.prepare(scene,camera);
    const pass={formats:[formats.color,formats.normal,formats.specular,formats.velocity],depth:true,upward:false,width,height,mode:6,camera,tag:'surface',jitter:[2*jitter[0]/width,-2*jitter[1]/height],moment,linear,now,last};
    pass.key='surface';
    const clear=(view,clearValue)=>({view,loadOp:'clear',storeOp:'store',clearValue});
    const e=encoder.beginRenderPass({label:'Surfaces',colorAttachments:[clear(views.color,[0,0,0,1]),clear(views.normal,[.5,.5,1,0]),clear(views.specular,[0,0,0,0]),clear(views.velocity,[0,0,0,0])],
      depthStencilAttachment:{view:views.depth,depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1},...this.timing?.('surface')});
    this.draw(e,lists.opaque,pass);
    e.end();
    return lists;
  }
  renderOver(encoder,list,camera,views,{width,height,jitter=[0,0],moment=0,linear=false,now=null,last=null}){
    const pass={formats:[formats.color],depth:true,upward:false,width,height,mode:0,camera,tag:'over',jitter:[2*jitter[0]/width,-2*jitter[1]/height],moment,linear,now,last,key:'over'};
    const e=encoder.beginRenderPass({label:'Transparent',...this.timing?.('transparent'),colorAttachments:[{view:views.color,loadOp:'load',storeOp:'store'}],
      depthStencilAttachment:{view:views.depth,depthLoadOp:'load',depthStoreOp:'store'}});
    this.draw(e,list,pass);
    e.end();
  }
  renderBeams(encoder,scene,camera,view,{width,height,jitter=[0,0],moment=0}){
    const mask=camera.layers.mask;
    camera.layers.set(2);
    const lists=this.prepare(scene,camera);
    camera.layers.mask=mask;
    const pass={formats:[formats.color],depth:false,upward:false,width,height,mode:0,camera,tag:'beams',
      jitter:[2*jitter[0]/width,-2*jitter[1]/height],moment,linear:false,key:'beams'};
    const e=encoder.beginRenderPass({label:'Beams',...this.timing?.('beams'),colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]});
    this.draw(e,[...lists.opaque,...lists.transparent],pass);
    e.end();
  }
  variant(object,material,pass){
    const points=!!object.isPoints,cutout=material.alphaToCoverage&&!material.transparent;
    const depthOnly=material.colorWrite===false&&!pass.mode;
    let mode=pass.mode|(points?1:0)|(cutout?8:0)|(depthOnly?16:0)|(pass.depth?0:32)|(pass.linear?material.blending===T.AdditiveBlending?64:128:0);
    if(pass.mode&&material.colorWrite===false)mode&=~4;
    const p=this.program(material,mode,this.integerKey(object.geometry));
    p.points=points;p.surfaceOut=!!(mode&4);p.depthOnly=depthOnly;
    return p;
  }
  warm(object){
    const {geometry,material}=object;
    const pass=object.layers.mask===4?{key:'beams',depth:false,mode:0,linear:false,formats:[formats.color]}:
      material.transparent?{key:'over',depth:true,mode:0,linear:true,formats:[formats.color]}:
      {key:'surface',depth:true,mode:6,linear:true,formats:[formats.color,formats.normal,formats.specular,formats.velocity]};
    const p=this.variant(object,material,pass),v=this.inputs(geometry,p,material);
    let kinds=0;
    p.textures.forEach((t,i)=>{
      const texture=material.uniforms[t.name]?.value;
      const filter=this.textures.get(texture)?.filter??(texture?.type!==T.FloatType||this.filterable&&texture.magFilter!==T.NearestFilter);
      if(!t.shadow&&!filter)kinds|=1<<i;
    });
    return this.pipeline(p,v,kinds,material,object,pass,true);
  }
  draw(e,list,pass){
    const {camera}=pass,{vertexSlots:slots,textureRecords:records,offsets}=this;
    slots.length=0;
    let lastPipeline,lastGroup,lastIndex,lastInputs,lastObject,lastMaterial,lastProgram,kinds;
    for(let n=0;n<list.length;n++){
      const {object,material}=list[n],{geometry}=object;
      const p=this.variant(object,material,pass),points=p.points;
      const v=this.inputs(geometry,p,material);
      const count=this.count(geometry,v);if(!count.elements||!count.instances)continue;

      // Textures and uniforms are constant for a material within a pass.
      let block=lastGroup;
      if(material!==lastMaterial||p!==lastProgram){
        kinds=0;
        records.length=p.textures.length;
        for(let i=0;i<p.textures.length;i++){
          const t=p.textures[i],value=material.uniforms[t.name]?.value;
          const r=records[i]=t.shadow?this.depthRecord(value):this.texture(value);
          if(!t.shadow&&!r.filter)kinds|=1<<i;
        }
        block=this.block(material,p,pass,records,kinds);
      }
      const own=this.objectBlock(object,camera,pass);
      if(!block||!own){this.grow();lastMaterial=lastGroup=lastObject=null;n--;continue}
      const pipeline=this.pipeline(p,v,kinds,material,object,pass);
      if(pipeline!==lastPipeline){e.setPipeline(pipeline);lastPipeline=pipeline}
      if(lastGroup!==block){
        offsets[0]=block.at;offsets[1]=block.last;
        e.setBindGroup(0,block.group,offsets,0,p.velocity?2:1);
        lastGroup=block;lastMaterial=material;lastProgram=p;
      }
      if(lastObject!==own){
        offsets[0]=own.at;offsets[1]=own.last;
        e.setBindGroup(1,this.objectGroup,offsets,0,2);
        lastObject=own;
      }
      if(lastInputs!==v){
        let i=0;
        for(const s of v.slots){
          const r=s.record.version===s.source.version?s.record:this.vertexBuffer(s.source,s.all);
          if(slots[i]!==r.buffer)e.setVertexBuffer(i,slots[i]=r.buffer);
          i++;
        }
        if(v.constant&&slots[i]!==v.constant.buffer)e.setVertexBuffer(i,slots[i]=v.constant.buffer);
        lastInputs=v;
      }
      this.info.render.calls++;
      if(points){e.draw(4,count.elements,0,count.start);this.info.render.triangles+=2*count.elements;continue}
      if(geometry.index){
        const r=this.indexBuffer(geometry.index);
        if(lastIndex!==r){e.setIndexBuffer(r.buffer,r.format);lastIndex=r}
        e.drawIndexed(count.elements,count.instances,count.start);
      }else e.draw(count.elements,count.instances,count.start);
      if(!object.isLine)this.info.render.triangles+=Math.floor(count.elements/3)*count.instances;
    }
  }
  depthRecord(t){return t&&this.textures.get(t)||(this.farCompare??={...this.farRecord,id:++ids,sampler:this.sampler({min:'linear',mag:'linear',compare:'less-equal'})})}
  count(geometry){
    const {start,count}=geometry.drawRange,position=geometry.attributes.position;
    const total=geometry.index?geometry.index.count:position?position.count:Infinity;
    const elements=Math.max(0,Math.min(total,start+count)-start);
    let instances=1;
    if(geometry.isInstancedBufferGeometry){
      instances=geometry.instanceCount;
      if(instances===Infinity||instances===undefined){
        instances=Infinity;
        for(const a of Object.values(geometry.attributes)){const s=a.isInterleavedBufferAttribute?a.data:a;if(s.isInstancedBufferAttribute||s.isInstancedInterleavedBuffer)instances=Math.min(instances,s.count*(s.meshPerAttribute||1))}
        if(instances===Infinity)instances=1;
      }
    }
    const result=this.drawCount;
    result.start=start;result.elements=Number.isFinite(elements)?elements:0;result.instances=instances;
    return result;
  }
  // Uniforms of a material, written once for each pass.
  block(material,p,pass,records,kinds){
    const m=this.materials.get(material),key=p.id+':'+pass.tag;
    let b=m.blocks.get(key);
    if(!b)m.blocks.set(key,b={frame:-9,ids:[]});
    if(b.pass!==pass||b.generation!==this.generation){
      const at=this.allocate(p.material.bytes);if(at<0)return null;
      b.last=b.frame===this.frame-1&&b.generation===this.generation?b.at:at;b.at=at;b.frame=this.frame;
      const f=this.floats,i=at/4;
      f[i]=pass.jitter[0];f[i+1]=pass.jitter[1];f[i+2]=pass.width;f[i+3]=pass.height;
      // Some fragment stages never read the orientation. An unused pipeline
      // override is invalid on those stages, so carry it in the pass uniforms.
      f[i+4]=pass.moment||0;f[i+5]=this.frame;f[i+6]=pass.upward?1:-1;f[i+7]=0;
      const {camera}=pass;
      for(const field of p.fields){
        const u=material.uniforms[field.name];
        let value;
        if(u)value=u.value;
        else switch(field.name){
          case 'projectionMatrix':value=camera.projectionMatrix;break;
          case 'viewMatrix':value=camera.matrixWorldInverse;break;
          case 'cameraPosition':value=center.setFromMatrixPosition(camera.matrixWorld);break;
          case 'isOrthographic':value=!!camera.isOrthographicCamera;break;
          case 'screenNow':value=pass.now;break;
          case 'screenLast':value=pass.last;break;
        }
        this.put(field,value,at);
      }
    }
    let same=b.generation===this.generation&&b.kinds===kinds&&b.ids.length===records.length;
    for(let i=0;same&&i<records.length;i++)same=b.ids[i]===records[i].id&&b.samplers[i]===records[i].sampler;
    if(!same){
      const resource={buffer:this.uniformBuffer,size:p.material.bytes},entries=[{binding:0,resource}];
      if(p.velocity)entries.push({binding:1,resource});
      p.textures.forEach((t,i)=>entries.push({binding:t.binding,resource:records[i].view},{binding:t.binding+1,resource:records[i].sampler}));
      b.group=this.device.createBindGroup({label:p.label,layout:this.materialLayout(p,kinds).group,entries});
      b.ids=records.map(r=>r.id);b.samplers=records.map(r=>r.sampler);b.kinds=kinds;
    }
    b.pass=pass;b.generation=this.generation;
    return b;
  }
  objectBlock(object,camera,pass){
    // World-space scenery shares one identity transform and one previous
    // camera per pass. A temporarily stationary mover keeps its own history.
    if(!object.matrixWorldAutoUpdate&&object.matrixWorld.equals(this.staticWorld.matrixWorld))object=this.staticWorld;
    let o=object.gpuBlocks;
    if(!o)Object.defineProperty(object,'gpuBlocks',{value:o=new Map(),configurable:true,enumerable:false});
    let b=o.get(pass.tag);if(!b)o.set(pass.tag,b={frame:-9});
    if(b.pass===pass&&b.generation===this.generation)return b;
    const at=this.allocate(176);if(at<0)return null;
    b.last=b.frame===this.frame-1&&b.generation===this.generation?b.at:at;b.at=at;b.frame=this.frame;b.pass=pass;b.generation=this.generation;
    const f=this.floats,i=at/4,w=object.matrixWorld.elements;
    matrix.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld);
    const mv=matrix.elements,n=normal.getNormalMatrix(matrix).elements;
    for(let k=0;k<16;k++){f[i+k]=w[k];f[i+16+k]=mv[k]}
    for(let c=0;c<3;c++)for(let r=0;r<3;r++)f[i+32+4*c+r]=n[3*c+r];
    return b;
  }
  // The frame needs more uniform space than there is. Start its pass again.
  grow(){this.flush();this.retired=this.uniformBuffer;this.uniformBuffer=null;this.reserve(this.space*2);const old=this.retired;this.device.queue.onSubmittedWorkDone().then(()=>old.destroy())}
  dispose(){this.disposed=true;this.device.destroy()}
}
const COPY_DST_BUFFER=globalThis.GPUBufferUsage?.COPY_DST??8;
void STORAGE_BINDING;
