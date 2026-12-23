// What every pass of the photographic chain shares: the frame, the settings of
// the shot, and the few conversions that keep all passes in agreement.
import {frameWGSL,helpersWGSL} from './frame.js';

export const settingsFloats=7*4;
export const commonWGSL=frameWGSL+helpersWGSL+/* wgsl */`
struct Settings{
  output:vec4f,  // size of the finished image, 1/size
  mood:vec4f,    // night, blue show cue, inside a concert, aerial map
  lens:vec4f,    // portrait distance, portrait weight, subject distance, close view
  look:vec4f,    // exposure, colour fringes, grain, 1 with motion blur
  air:vec4f,     // haze, nightfall, 1 to add the atmosphere here, wall clock
  tune:vec4f,    // sharpness, streaks, bloom, seed of the grain
  valid:vec4f,   // 1 if the last image exists, 1 if the last depth exists, 0, frame number
}
@group(0) @binding(0) var<uniform> frame:Frame;
@group(0) @binding(1) var<uniform> post:Settings;
@group(0) @binding(2) var bilinear:sampler;
struct Screen{@builtin(position) at:vec4f,@location(0) uv:vec2f}
@vertex fn screen(@builtin(vertex_index) i:u32)->Screen{
  let p=vec2f(f32((i<<1u)&2u),f32(i&2u));
  return Screen(vec4f(p.x*2.-1.,1.-p.y*2.,0.,1.),p);
}
const PI=3.14159265;
fn sat(x:f32)->f32{return clamp(x,0.,1.);}
fn sat3(x:vec3f)->vec3f{return clamp(x,vec3f(0.),vec3f(1.));}
fn within(p:vec2f)->bool{return all(p>vec2f(0.))&&all(p<vec2f(1.));}
fn texel(uv:vec2f,size:vec2u)->vec2i{return clamp(vec2i(floor(uv*vec2f(size))),vec2i(0),vec2i(size)-1);}
// Shader compilers may assume that a NaN never happens and drop a test such as
// x!=x. The exponent bits tell the truth.
fn broken(c:vec3f)->bool{
  return any((bitcast<vec3u>(c)&vec3u(0x7f800000u))==vec3u(0x7f800000u));
}
// Interleaved gradient noise. A different offset each frame lets the temporal
// filters see a new pattern, repeating so that a still camera settles.
fn ign(p:vec2f)->f32{return fract(52.9829189*fract(dot(p,vec2f(.06711056,.00583715))));}
fn dance(p:vec2f)->f32{return fract(ign(floor(p))+.61803399*(post.valid.w%16.));}
// Blending in this space keeps one hot sample from outshining its neighbours.
fn compress(c:vec3f)->vec3f{return c/(1.+luminance(c));}
fn expand(c:vec3f)->vec3f{return c/max(1.-luminance(c),.0005);}
fn toYCoCg(c:vec3f)->vec3f{return vec3f(dot(c,vec3f(.25,.5,.25)),dot(c,vec3f(.5,0.,-.5)),dot(c,vec3f(-.25,.5,-.25)));}
fn fromYCoCg(c:vec3f)->vec3f{return vec3f(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
// View space from a uv and the distance along the view axis. Lens shift is in
// the third column of the projection.
fn viewAt(uv:vec2f,z:f32)->vec3f{
  let ndc=vec2f(uv.x*2.-1.,1.-uv.y*2.);
  let P=frame.projection;
  return vec3f((ndc.x+P[2][0])*z/P[0][0],(ndc.y+P[2][1])*z/P[1][1],-z);
}
fn viewToUV(p:vec3f)->vec2f{
  let P=frame.projection;
  let ndc=vec2f(P[0][0]*p.x+P[2][0]*p.z,P[1][1]*p.y+P[2][1]*p.z)/max(-p.z,1e-5);
  return vec2f(ndc.x*.5+.5,.5-ndc.y*.5);
}
fn imageKept()->bool{return post.valid.x*frame.time.w>.5;}
fn depthKept()->bool{return post.valid.y*frame.time.w>.5;}
fn farPlane()->f32{return frame.sunColor.w;}
// Where a point at distance z on this unjittered uv was a frame ago, if only
// the camera moved.
fn cameraMotion(uv:vec2f,z:f32)->vec2f{
  let was=frame.previousViewProjection*(frame.inverseView*vec4f(viewAt(uv,z),1.));
  if(was.w<1e-4){return vec2f(0.);}
  return uv-vec2f(was.x,-was.y)/was.w*.5-.5;
}
// Surfaces without a motion vector of their own, such as the sky and the sea,
// store 8. Anything unusable is treated in the same way.
fn motionAt(v:vec2f,uv:vec2f,z:f32)->vec2f{
  if(broken(vec3f(v,0.))||v.x>4.){return cameraMotion(uv,z);}
  return v;
}
fn isSky(z:f32)->bool{return z>farPlane()*.985;}
`;
// The same medium as atmosphere() in lighting.js. Coverage is how much of the
// view the haze takes over, and its colour is in the square-root palette.
export const atmosphereWGSL=/* wgsl */`
fn hazeCoverage(depth:f32,height:f32)->f32{
  let falloff=.157;
  let concert=post.mood.z;let subject=max(post.lens.z,.001);
  let base=1.36+1.44*concert;
  let a=falloff*(height-frame.eye.y);
  let thickness=select((1.-exp(-a))/select(a,1.,a==0.),1.-a*.5,abs(a)<.001);
  let density=exp(falloff*(base-frame.eye.y))*thickness;
  let stage=(.049+.031*post.mood.x)*concert;
  var extinction=depth*(.0033+.0059*density)+stage*depth*density/max(1.,subject);
  let offstage=smoothstep(.989,2.591,depth/subject);
  extinction+=post.air.x*offstage*(.39+.23*density);
  return (1.-exp(-extinction))*(.54+.44*offstage);
}
fn hazeColor()->vec3f{
  let night=post.mood.x;let concert=post.mood.z;
  let sunset=mix(vec3f(.713,.409,.278),vec3f(.053,.193,.376),post.mood.y);
  let sky=mix(vec3f(.786,.833,.862),mix(vec3f(.173,.174,.324),sunset,concert),night);
  return mix(sky,vec3f(.047,.091,.219),post.air.y*(1.-concert));
}
fn heightAt(uv:vec2f,z:f32)->f32{
  let p=viewAt(uv,z);let V=frame.inverseView;
  return V[0][1]*p.x+V[1][1]*p.y+V[2][1]*p.z+V[3][1];
}
`;
