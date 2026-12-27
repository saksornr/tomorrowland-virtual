// What happens inside a real lens and shutter: depth of field and motion blur.
import {commonWGSL} from './post-common.wgsl.js';

const circleWGSL=/* wgsl */`
// Radius of the circle of confusion in output pixels, negative in front.
fn circle(z:f32)->f32{
  let h=post.output.y;let close=post.lens.w;
  // Thin lens: the blur of a point grows with 1-focus/z.
  let portrait=1.-clamp(z,post.valid.z,post.lens.x)/z;
  let sharp=sign(portrait)*min(max(abs(portrait)-.11,0.)*.0172,.0134)*h;
  // Outside of conversations only a hint, and none within reach of the player.
  let wide=1.-post.lens.z/z;
  let some=max(abs(wide)-mix(.173,9.,close),0.)*mix(1.,.12,close);
  let hint=sign(wide)*min(some*1.1,mix(2.4,1.6,close))*clamp(h*.00131,.5,2.6);
  return mix(hint,sharp,post.lens.y)*(1.-post.mood.w);
}`;
export const apertureWGSL=commonWGSL+circleWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@group(1) @binding(1) var depths:texture_2d<f32>;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let size=vec2i(textureDimensions(source));
  let p=vec2i(s.at.xy)*2;
  let grid=textureDimensions(depths);
  var sum=vec3f(0.);var total=0.;var near=0.;var far=1e4;
  for(var i=0;i<4;i++){
    let q=min(p+vec2i(i&1,i>>1),size-1);
    let c=textureLoad(source,q,0).rgb;
    let uv=(vec2f(q)+.5)*post.output.zw+frame.jitter.xy;
    let r=circle(textureLoad(depths,texel(uv,grid),0).r);
    // Prefer the samples that are out of focus. A sharp edge must not smear.
    let w=(.04+min(abs(r),4.))/(1.+.12*max(c.r,max(c.g,c.b)));
    sum+=c*w;total+=w;near=min(near,r);far=min(far,r);
  }
  let r=select(far,near,near<-far);
  return vec4f(min(sum/total,vec3f(60.)),r*.5);
}`;
export const bokehWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
override taps:i32=40;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let texel_=1./vec2f(textureDimensions(source));
  let here=textureSampleLevel(source,bilinear,s.uv,0.);
  let reach=max(.0068*post.output.y,1.);
  var back=vec4f(here.rgb,1.)*.6;var front=vec4f(0.);
  for(var i=0;i<taps;i++){
    let f=(f32(i)+.5)/f32(taps);
    let a=f32(i)*2.39996323;let r=sqrt(f)*reach;
    let c=textureSampleLevel(source,bilinear,s.uv+vec2f(cos(a),sin(a))*r*texel_,0.);
    // A disc covers this pixel if its radius reaches here. Light from behind
    // an object in focus stays behind it.
    let behind=max(min(here.a,c.a),0.);
    let wb=sat(behind-r+1.);
    let wf=sat(-c.a-r+1.)*step(.4,-c.a);
    back+=vec4f(c.rgb,1.)*wb;front+=vec4f(c.rgb,1.)*wf;
  }
  let far=back.rgb/back.a;
  let near=front.rgb/max(front.a,1e-4);
  // The share of the disc that foreground fills.
  let own=clamp(-here.a/reach,0.,1.);
  let cover=sat(front.a/f32(taps)*mix(2.4,1./max(own*own,.08),step(.01,own)));
  return vec4f(mix(far,near,cover),cover);
}`;
export const softenWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let o=.5/vec2f(textureDimensions(source));
  return .25*(textureSampleLevel(source,bilinear,s.uv+o,0.)+textureSampleLevel(source,bilinear,s.uv-o,0.)+
    textureSampleLevel(source,bilinear,s.uv+vec2f(o.x,-o.y),0.)+textureSampleLevel(source,bilinear,s.uv+vec2f(-o.x,o.y),0.));
}`;
export const focusWGSL=commonWGSL+circleWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@group(1) @binding(1) var depths:texture_2d<f32>;
@group(1) @binding(2) var blurred:texture_2d<f32>;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let c=textureLoad(source,vec2i(s.at.xy),0).rgb;
  let size=textureDimensions(depths);
  // Interpolate the blur, not the depth, so silhouettes keep their smooth edge
  // while the depth buffer jitters below them.
  let at=(s.uv+frame.jitter.xy)*vec2f(size)-.5;
  let base=vec2i(floor(at));let f=at-floor(at);
  var amount=0.;
  for(var i=0;i<4;i++){
    let o=vec2i(i&1,i>>1);let b=mix(1.-f,f,vec2f(o));
    let z=textureLoad(depths,clamp(base+o,vec2i(0),vec2i(size)-1),0).r;
    amount+=smoothstep(.45,1.7,abs(circle(z)))*b.x*b.y;
  }
  let soft=textureSampleLevel(blurred,bilinear,s.uv,0.);
  return vec4f(mix(c,soft.rgb,amount+soft.a-amount*soft.a),1.);
}`;

// Motion in output pixels during the exposure.
const shutterWGSL=/* wgsl */`
fn exposed(velocity:vec2f,at:vec2i,z:f32)->vec2f{
  let v=motionAt(velocity,(vec2f(at)+.5)*frame.size.zw-frame.jitter.xy,z);
  // A short exposure on foot and a long one at speed, whatever the frame rate.
  let open=mix(.0038,.0145,sat(frame.options.w))*post.look.w;
  let m=v*post.output.xy*min(open/max(frame.time.y,.001),1.);
  let limit=max(post.output.y*.026,1.);let l=length(m);
  return m*min(1.,limit/max(l,1e-4));
}`;
export const tileSize=16;
export const tilesWGSL=commonWGSL+shutterWGSL+/* wgsl */`
@group(1) @binding(0) var velocity:texture_2d<f32>;
@group(1) @binding(1) var depths:texture_2d<f32>;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let limit=vec2i(textureDimensions(velocity))-1;
  let p=vec2i(s.at.xy)*${tileSize};
  var best=vec2f(0.);var most=0.;
  for(var y=0;y<${tileSize};y+=2){for(var x=0;x<${tileSize};x+=2){
    // Every other pixel in a checkerboard finds all but the finest wires.
    let q=min(p+vec2i(x+((y>>1)&1),y),limit);
    let v=exposed(textureLoad(velocity,q,0).xy,q,textureLoad(depths,q,0).r);
    let l=dot(v,v);
    if(l>most){most=l;best=v;}
  }}
  return vec4f(best,0.,1.);
}`;
export const spreadWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var tiles:texture_2d<f32>;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let limit=vec2i(textureDimensions(tiles))-1;
  var best=vec2f(0.);var most=0.;
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let v=textureLoad(tiles,clamp(vec2i(s.at.xy)+vec2i(x,y),vec2i(0),limit),0).xy;
    let l=dot(v,v);
    if(l>most){most=l;best=v;}
  }}
  return vec4f(best,0.,1.);
}`;
export const smearWGSL=commonWGSL+shutterWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@group(1) @binding(1) var depths:texture_2d<f32>;
@group(1) @binding(2) var velocity:texture_2d<f32>;
@group(1) @binding(3) var tiles:texture_2d<f32>;
override taps:i32=11;
fn cone(d:f32,v:f32)->f32{return sat(1.-d/max(v,.001));}
fn tube(d:f32,v:f32)->f32{return 1.-smoothstep(.95*v,1.05*v+.01,d);}
@fragment fn main(s:Screen)->@location(0) vec4f{
  let c=textureLoad(source,vec2i(s.at.xy),0).rgb;
  let noise=ign(s.at.xy+5.588238*(post.valid.w%16.));
  // Break up the edges of the tiles.
  let grid=vec2f(textureDimensions(tiles));
  let t=vec2i(s.uv*frame.size.xy/${tileSize}.+(vec2f(noise,fract(noise*7.31))-.5)*.5);
  let main_=textureLoad(tiles,clamp(t,vec2i(0),vec2i(grid)-1),0).xy;
  let reach=length(main_)*.5;
  if(reach<.6){return vec4f(c,1.);}
  let size=textureDimensions(depths);
  let own=texel(s.uv+frame.jitter.xy,size);
  let z=textureLoad(depths,own,0).r;
  let v=length(exposed(textureLoad(velocity,own,0).xy,own,z))*.5;
  var total=1./max(v,.6);
  var sum=c*total;
  for(var i=0;i<taps;i++){
    let f=((f32(i)+.5+(noise-.5)*.96)/f32(taps))*2.-1.;
    let uv=s.uv+main_*.5*f*post.output.zw;
    if(!within(uv)){continue;}
    let q=texel(uv+frame.jitter.xy,size);
    let zq=textureLoad(depths,q,0).r;
    let vq=length(exposed(textureLoad(velocity,q,0).xy,q,zq))*.5;
    let d=abs(f)*reach;
    let nearer=sat(1.-(zq-z)/(.05*min(z,zq)));
    let farther=sat(1.-(z-zq)/(.05*min(z,zq)));
    let w=nearer*cone(d,vq)+farther*cone(d,v)+tube(d,vq)*tube(d,v)*2.;
    sum+=textureSampleLevel(source,bilinear,uv,0.).rgb*w;total+=w;
  }
  return vec4f(sum/total,1.);
}`;
