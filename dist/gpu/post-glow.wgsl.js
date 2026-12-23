// Light that scatters in the lens, and the meter that sets the exposure.
import {commonWGSL} from './post-common.wgsl.js';

// Highlights pass gradually without a visible threshold, and the curve can be
// inverted, so that the meter reads the same small images.
const passWGSL=/* wgsl */`
const veil=.9;
fn bright(c:vec3f)->vec3f{let y=luminance(c);return c*y/(y+veil);}
fn unveiled(y:f32)->f32{return .5*(y+sqrt(y*y+4.*veil*y));}
`;
export const gatherWGSL=commonWGSL+passWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
override first:i32=0;
fn tap(uv:vec2f)->vec3f{return textureSampleLevel(source,bilinear,uv,0.).rgb;}
// A mean that a single pixel cannot dominate.
fn box(a:vec3f,b:vec3f,c:vec3f,d:vec3f)->vec4f{
  let m=(a+b+c+d)*.25;
  if(first==0){return vec4f(m,1.);}
  return vec4f(m,1.)/(1.+luminance(m));
}
@fragment fn main(s:Screen)->@location(0) vec4f{
  let o=1./vec2f(textureDimensions(source));
  let a=tap(s.uv+o*vec2f(-2.,-2.));let b=tap(s.uv+o*vec2f(0.,-2.));let c=tap(s.uv+o*vec2f(2.,-2.));
  let d=tap(s.uv+o*vec2f(-2.,0.));let e=tap(s.uv);let f=tap(s.uv+o*vec2f(2.,0.));
  let g=tap(s.uv+o*vec2f(-2.,2.));let h=tap(s.uv+o*vec2f(0.,2.));let i=tap(s.uv+o*vec2f(2.,2.));
  let j=tap(s.uv-o);let k=tap(s.uv+vec2f(o.x,-o.y));let l=tap(s.uv+vec2f(-o.x,o.y));let m=tap(s.uv+o);
  let sum=box(j,k,l,m)*.5+(box(a,b,d,e)+box(b,c,e,f)+box(d,e,g,h)+box(e,f,h,i))*.125;
  let mean=sum.rgb/sum.a;
  if(first==0){return vec4f(mean,1.);}
  return vec4f(min(bright(mean),vec3f(48.)),1.);
}`;
// Blend each level into the next finer one. The weights of all levels add up
// to one, so the glow neither gains nor loses light.
export const scatterWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let o=1./vec2f(textureDimensions(source));
  var c=vec3f(0.);
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let w=f32((2-abs(x))*(2-abs(y)))/16.;
    c+=textureSampleLevel(source,bilinear,s.uv+vec2f(f32(x),f32(y))*o,0.).rgb*w;
  }}
  return vec4f(c,.66);
}`;
// Three passes of eight reads give a streak hundreds of pixels long.
export const streakWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
override stage:i32=0;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let o=1./vec2f(textureDimensions(source));
  let step_=pow(4.,f32(stage));
  var sum=vec3f(0.);var total=0.;
  for(var i=0;i<8;i++){
    let x=f32(i)-3.5;
    let w=exp(-abs(x)*.31);
    var c=textureSampleLevel(source,bilinear,s.uv+vec2f(x*step_*o.x,0.),0.).rgb;
    if(stage==0){
      // Only lamps and lasers are strong enough to flare.
      let y=luminance(c);let p=max(c.r,max(c.g,c.b));
      c*=smoothstep(1.4,7.,max(y,p*.6));
    }
    sum+=c*w;total+=w;
  }
  return vec4f(sum/total,1.);
}`;
const meterWGSL=/* wgsl */`
struct Meter{exposure:f32,level:f32,goal:f32,spare:f32}
`;
export const bins=64;
export const countWGSL=commonWGSL+passWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@group(1) @binding(1) var<storage,read_write> bins:array<atomic<u32>,${bins}>;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(source);
  if(any(id.xy>=size)){return;}
  let c=textureLoad(source,id.xy,0).rgb;
  if(broken(c)){return;}
  let y=unveiled(luminance(c));
  // The subject is near the middle, a little below the horizon.
  let p=((vec2f(id.xy)+.5)/vec2f(size)-vec2f(.5,.54))*vec2f(1.5,1.9);
  let w=u32(2.+30.*exp(-dot(p,p)*2.6));
  let bin=u32(clamp((log2(max(y,1e-5))+12.)/18.*${bins}.,0.,${bins-1}.));
  atomicAdd(&bins[bin],w);
}`;
export const adaptWGSL=commonWGSL+meterWGSL+/* wgsl */`
@group(1) @binding(0) var<storage,read_write> bins:array<u32,${bins}>;
@group(1) @binding(1) var<storage,read_write> meter:Meter;
@compute @workgroup_size(1) fn main(){
  var count=0.;
  for(var i=0;i<${bins};i++){count+=f32(bins[i]);}
  // Ignore the darkest corners and the lamps themselves.
  var skip=count*.18;var left=count*.76;var sum=0.;var used=0.;
  for(var i=0;i<${bins};i++){
    var n=f32(bins[i]);bins[i]=0u;
    let cut=min(n,skip);n-=cut;skip-=cut;
    n=min(n,left);left-=n;
    sum+=n*((f32(i)+.5)/${bins}.*18.-12.);used+=n;
  }
  let level=select(meter.level,sum/max(used,1.),used>0.);
  // The level that each authored light is painted for. The eye only makes up
  // for part of the difference, so midnight stays dark and noon stays bright.
  let usual=mix(mix(-1.85,mix(-2.75,-3.1,post.mood.z),post.mood.x),-4.9,post.air.y*(1.-post.mood.z));
  let gap=usual-level;
  let goal=clamp(sign(gap)*max(abs(gap)-.3,0.)*.36,-.62,.5);
  let first=!imageKept()||meter.spare<.5;
  // Eyes adjust to light faster than to the dark.
  let rate=select(.55,1.25,goal<log2(max(meter.exposure,.01)));
  let k=select(1.-exp(-min(frame.time.y,.1)*rate),1.,first);
  let now=select(log2(max(meter.exposure,.01)),goal,first);
  meter=Meter(exp2(mix(now,goal,k)),level,goal,1.);
}`;
export const meterStruct=meterWGSL;
