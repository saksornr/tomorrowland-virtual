// The uniform block and encodings shared by every WebGPU pass.
import {T} from '../model.js';

export const formats={color:'rgba16float',normal:'rgb10a2unorm',specular:'rgba8unorm',velocity:'rg16float',depth:'depth32float'};

// Bind at any group and binding: @group(0) @binding(0) var<uniform> frame:Frame;
export const frameWGSL=/* wgsl */`
struct Frame{
  view:mat4x4f,
  projection:mat4x4f,          // without jitter
  viewProjection:mat4x4f,      // without jitter
  jitteredViewProjection:mat4x4f,
  inverseView:mat4x4f,
  inverseProjection:mat4x4f,   // without jitter
  inverseViewProjection:mat4x4f, // with jitter, matches the depth buffer
  previousViewProjection:mat4x4f, // without jitter
  eye:vec4f,        // xyz camera position, w near plane
  size:vec4f,       // width, height, 1/width, 1/height
  jitter:vec4f,     // xy current and zw previous offset in uv
  sun:vec4f,        // xyz direction to the sun or moon, w intensity
  sunColor:vec4f,   // linear rgb, w far plane
  sky:vec4f,        // linear ambient rgb from above, w 1 at night
  time:vec4f,       // seconds, delta, frame number, 1 if the history is valid
  scene:vec4f,      // haze, blue show cue, nightfall, 1 inside a concert
  options:vec4f,    // quality 0-2, focus distance, focus strength, vehicle speed 0-1
}
`;
export const helpersWGSL=/* wgsl */`
fn encodeNormal(n:vec3f)->vec2f{
  let p=n.xy/(abs(n.x)+abs(n.y)+abs(n.z));
  let q=select(p,(1.-abs(p.yx))*select(vec2f(-1.),vec2f(1.),p>=vec2f(0.)),n.z<0.);
  return q*.5+.5;
}
fn decodeNormal(e:vec2f)->vec3f{
  let f=e*2.-1.;
  var n=vec3f(f,1.-abs(f.x)-abs(f.y));
  let t=max(-n.z,0.);
  n=vec3f(n.xy+select(vec2f(t),vec2f(-t),n.xy>=vec2f(0.)),n.z);
  return normalize(n);
}
// uv has its origin at the top left, as in WebGPU textures.
fn worldAt(uv:vec2f,depth:f32,m:mat4x4f)->vec3f{
  let p=m*vec4f(uv.x*2.-1.,1.-uv.y*2.,depth,1.);
  return p.xyz/p.w;
}
fn linearDepth(depth:f32,near:f32,far:f32)->f32{return near*far/(far-depth*(far-near));}
fn luminance(c:vec3f)->f32{return dot(c,vec3f(.2126,.7152,.0722));}
`;
export const frameFloats=8*16+9*4;

// Clip space depth is 0 to 1 here. three.js matrices are for -1 to 1.
const remap=new T.Matrix4().set(1,0,0,0, 0,1,0,0, 0,0,.5,.5, 0,0,0,1);
const m=new T.Matrix4(),vp=new T.Matrix4();
export class FrameBlock{
  constructor(device){
    this.data=new Float32Array(frameFloats);
    this.buffer=device.createBuffer({label:'Frame',size:this.data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    this.device=device;
    this.previous=new T.Matrix4();
    this.index=0;
  }
  // state: {width,height,jitter:[x,y] in pixels,sun:Vector3,sunIntensity,sunColor,sky,night,
  //   time,dt,haze,cue,nightfall,concert,quality,focus,focusStrength,speed,cut}
  update(camera,state){
    const d=this.data,{width:w,height:h}=state,[jx,jy]=state.jitter;
    const put=(matrix,i)=>matrix.toArray(d,16*i);
    const P=m.multiplyMatrices(remap,camera.projectionMatrix).clone();
    vp.multiplyMatrices(P,camera.matrixWorldInverse);
    put(camera.matrixWorldInverse,0);put(P,1);put(vp,2);
    const J=P.clone(),e=J.elements;
    // Shift in clip space, so that both perspective and lens shift work.
    for(let c=0;c<4;c++){e[4*c]+=2*jx/w*e[4*c+3];e[4*c+1]-=2*jy/h*e[4*c+3]}
    const jittered=J.clone().multiply(camera.matrixWorldInverse);
    put(jittered,3);put(camera.matrixWorld,4);put(P.clone().invert(),5);put(jittered.clone().invert(),6);
    const valid=this.index>0&&!state.cut;
    put(valid?this.previous:vp,7);
    this.previous.copy(vp);
    const last=[d[8*16+8],d[8*16+9]];
    const c=state.sunColor||[1,.93,.82],s=state.sky||[.3,.4,.6];
    d.set([
      camera.position.x,camera.position.y,camera.position.z,camera.near,
      w,h,1/w,1/h,
      jx/w,jy/h,...last,
      state.sun.x,state.sun.y,state.sun.z,state.sunIntensity??1,
      ...c,camera.far,
      ...s,state.night??0,
      state.time||0,state.dt||0,this.index,Number(valid),
      state.haze||0,state.cue||0,state.nightfall||0,state.concert||0,
      state.quality??1,state.focus||0,state.focusStrength||0,state.speed||0
    ],8*16);
    this.index++;
    this.device.queue.writeBuffer(this.buffer,0,d);
    return jittered;
  }
}
// Low-discrepancy sub-pixel offsets, centred on the pixel.
export function jitterAt(i,length=8){
  const halton=(n,b)=>{let f=1,r=0;for(;n>0;n=Math.floor(n/b)){f/=b;r+=f*(n%b)}return r};
  const k=i%length+1;
  return [halton(k,2)-.5,halton(k,3)-.5];
}
