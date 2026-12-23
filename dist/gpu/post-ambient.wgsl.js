// Ambient occlusion, bent normals and contact shadows from the depth buffer.
import {commonWGSL} from './post-common.wgsl.js';

// Distance along the view axis, in world units.
export const depthWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_depth_2d;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let d=clamp(textureLoad(source,vec2i(s.at.xy),0),0.,1.);
  return vec4f(linearDepth(d,frame.eye.w,farPlane()),0.,0.,1.);
}`;
// Each level keeps one real sample of the four, alternating between corners. An
// average would invent surfaces between a person and the wall behind them.
export const reduceWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let p=vec2i(s.at.xy);
  let q=min(p*2+vec2i((p.y&1)^1,(p.x&1)^1),vec2i(textureDimensions(source))-1);
  return vec4f(textureLoad(source,q,0).r,0.,0.,1.);
}`;
// slices and steps are constants of the pipeline, so that loops unroll.
export const occlusionWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var depths:texture_2d<f32>;
@group(1) @binding(1) var normals:texture_2d<f32>;
override slices:i32=3;
override steps:i32=3;
override shadowSteps:i32=10;
override base:i32=1; // the depth level that matches the target
fn cosine(x:f32)->f32{ // acos, accurate to .02
  let a=abs(x);
  let r=(-.156583*a+PI*.5)*sqrt(max(0.,1.-a));
  return select(PI-r,r,x>=0.);
}
fn depthAt(uv:vec2f)->f32{return textureLoad(depths,texel(uv,textureDimensions(depths)),0).r;}
// The full resolution pixel that a reduced depth was taken from.
fn origin(p:vec2i,level:i32)->vec2i{
  var q=p;
  for(var i=0;i<level;i++){q=q*2+vec2i((q.y&1)^1,(q.x&1)^1);}
  return min(q,vec2i(textureDimensions(depths))-1);
}
// Turn the vector that points at the viewer to the actual view direction.
fn towards(v:vec3f,view:vec3f)->vec3f{
  let axis=vec3f(-view.y,view.x,0.);
  let k=1./(1.+view.z);
  return v*view.z+cross(axis,v)+axis*(dot(axis,v)*k);
}
fn contact(P:vec3f,N:vec3f,z:f32,noise:f32)->f32{
  let L=normalize((frame.view*vec4f(frame.sun.xyz,0.)).xyz);
  let facing=dot(N,L);
  if(frame.sun.w<=0.||facing<.02){return 1.;}
  // Follow the ray for about a forearm close by and a car length far away.
  let reach=clamp(z*.05,.018,.21);
  let start=P+N*(z*.0011+.0004);
  var goal=start+L*reach;
  if(goal.z>-frame.eye.w){goal=mix(start,goal,(start.z+frame.eye.w)/(start.z-goal.z)*.98);}
  let a=viewToUV(start);let b=viewToUV(goal);
  let slope=1./max(.2,abs(L.z));
  var light=1.;
  for(var i=0;i<shadowSteps;i++){
    let f=(f32(i)+.35+.65*noise)/f32(shadowSteps);
    let t=f*f;
    // Interpolate 1/z, which is linear on the screen.
    let far=mix(-1./start.z,-1./goal.z,t);
    let uv=mix(a,b,t);
    if(!within(uv)){break;}
    let ray=1./far;
    let gap=ray-depthAt(uv);
    let bias=ray*.0016+reach*.012;
    let thickness=.012+reach*.24;
    if(gap>bias&&gap<thickness+bias){light=min(light,smoothstep(.45,1.,f)*.85);break;}
  }
  let edge=min(min(a.x,1.-a.x),min(a.y,1.-a.y));
  return mix(1.,light,smoothstep(.02,.18,facing)*sat(edge*18.));
}
@fragment fn main(s:Screen)->@location(0) vec4f{
  let full=textureDimensions(depths);
  let levels=i32(textureNumLevels(depths));
  let p=min(vec2i(s.at.xy),vec2i(textureDimensions(depths,base))-1);
  let z=textureLoad(depths,p,base).r;
  let at=origin(p,base);
  let surface=textureLoad(normals,at,0);
  let kind=round(surface.a*3.);
  let none=vec4f(1.,1.,surface.rg);
  if(isSky(z)||kind<.5){return none;}
  let N=normalize((frame.view*vec4f(decodeNormal(surface.rg),0.)).xyz);
  let uv=(vec2f(at)+.5)/vec2f(full)-frame.jitter.xy;
  // Step off the surface by the error of the depth buffer.
  let P=viewAt(uv,z*.9994);
  let V=normalize(-P);
  let noise=dance(s.at.xy);
  let noise2=fract(ign(s.at.xy+vec2f(17.3,41.7))+.7548777*(post.valid.w%16.));
  // A forearm at arm's length, a few metres for a whole plaza.
  let radius=clamp(z*.05,.034,.31);
  let scale=abs(frame.projection[1][1])*.5*radius/z; // of the height of the image
  let pixels=scale*frame.size.y;
  let aspect=vec2f(frame.size.y*frame.size.z,1.);
  var light=0.;var bent=vec3f(0.);
  if(pixels>1.5){
    for(var slice=0;slice<slices;slice++){
      let phi=(f32(slice)+noise)*PI/f32(slices);
      let dir=vec2f(cos(phi),sin(phi));
      let D=vec3f(dir,0.);
      let ortho=D-dot(D,V)*V;
      let axis=normalize(cross(ortho,V));
      let projected=N-axis*dot(N,axis);
      let len=max(length(projected),1e-4);
      let sign_=select(-1.,1.,dot(ortho,projected)>=0.);
      let cosN=sat(dot(projected,V)/len);
      let n=sign_*cosine(cosN);
      let low=vec2f(cos(n+PI*.5),cos(n-PI*.5));
      var horizon=low;
      for(var j=0;j<steps;j++){
        var f=(f32(j)+fract(noise2+f32(slice+j*slices)*.61803399))/f32(steps);
        f=f*f+1.3/pixels;
        let mip=clamp(i32(log2(max(f*pixels,1.))-2.6),base,levels-1);
        let grid=textureDimensions(depths,mip);
        let offset=vec2f(dir.x,-dir.y)*f*scale*aspect;
        for(var side=0;side<2;side++){
          let q=uv+select(offset,-offset,side==1);
          let t=texel(q+frame.jitter.xy,grid);
          let exact=(vec2f(origin(t,mip))+.5)/vec2f(full)-frame.jitter.xy;
          let S=viewAt(exact,textureLoad(depths,t,mip).r)-P;
          let dist=max(length(S),1e-5);
          // Thin things such as rails and arms should not shade like walls.
          let weight=sat((1.-dist/radius)*1.63)*(1.-.35*smoothstep(.35,1.,max(S.z,0.)/radius));
          let h=mix(low[side],dot(S/dist,V),weight);
          horizon[side]=max(horizon[side],select(low[side],h,within(q)));
        }
      }
      let h0=-cosine(clamp(horizon.y,-1.,1.));
      let h1=cosine(clamp(horizon.x,-1.,1.));
      let length_=mix(len,1.,.05);
      light+=length_*.25*(cosN+2.*h0*sin(n)-cos(2.*h0-n)+cosN+2.*h1*sin(n)-cos(2.*h1-n));
      let t0=(6.*sin(h0-n)-sin(3.*h0-n)+6.*sin(h1-n)-sin(3.*h1-n)+16.*sin(n)-3.*(sin(h0+n)+sin(h1+n)))/12.;
      let t1=(-cos(3.*h0-n)-cos(3.*h1-n)+8.*cos(n)-3.*(cos(h0+n)+cos(h1+n)))/12.;
      bent+=towards(vec3f(dir*t0,t1),V)*length_;
    }
    light=sat(light/f32(slices));
    // Rejoin the unoccluded state for what is too small to sample.
    light=mix(1.,light,smoothstep(1.5,5.,pixels));
  }else{light=1.;bent=N;}
  bent=normalize(bent+N*.02);
  let world=normalize((frame.inverseView*vec4f(bent,0.)).xyz);
  var shadow=1.;
  if(kind<1.5||kind>2.5){shadow=contact(P,N,z,noise2);}
  return vec4f(max(light,.03),shadow,encodeNormal(world));
}`;
// Smooth along surfaces, then over time.
export const settleWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var raw:texture_2d<f32>;
@group(1) @binding(1) var depths:texture_2d<f32>;
@group(1) @binding(2) var before:texture_2d<f32>;
@group(1) @binding(3) var depthsBefore:texture_2d<f32>;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let size=textureDimensions(raw);
  let level=select(0,1,textureDimensions(depths).x>size.x);
  let limit=vec2i(textureDimensions(depths,level))-1;
  let p=vec2i(s.at.xy);
  let z=textureLoad(depths,min(p,limit),level).r;
  let first=textureLoad(raw,p,0);
  if(isSky(z)){return first;}
  // The plane through this pixel, so that floors at a grazing angle still blur.
  let zx=textureLoad(depths,min(p+vec2i(1,0),limit),level).r;
  let zw=textureLoad(depths,max(p-vec2i(1,0),vec2i(0)),level).r;
  let zy=textureLoad(depths,min(p+vec2i(0,1),limit),level).r;
  let zn=textureLoad(depths,max(p-vec2i(0,1),vec2i(0)),level).r;
  // Reciprocal depth is linear across a plane.
  let k=1./z;
  let gx=select(1./zx-k,k-1./zw,abs(zw-z)<abs(zx-z));
  let gy=select(1./zy-k,k-1./zn,abs(zn-z)<abs(zy-z));
  var sum=vec2f(first.rg);var bent=decodeNormal(first.ba);var total=1.;
  var low=first.rg;var high=first.rg;
  for(var y=-2;y<=2;y++){for(var x=-2;x<=2;x++){
    if((x==0&&y==0)||abs(x)+abs(y)>3){continue;}
    let q=clamp(p+vec2i(x,y),vec2i(0),vec2i(size)-1);
    let there=1./textureLoad(depths,min(q,limit),level).r;
    let expected=k+gx*f32(x)+gy*f32(y);
    let w=exp(-abs(there-expected)*z*46.)*exp(-f32(x*x+y*y)*.17);
    let c=textureLoad(raw,q,0);
    sum+=c.rg*w;bent+=decodeNormal(c.ba)*w;total+=w;
    if(w>.05){low=min(low,c.rg);high=max(high,c.rg);}
  }}
  var now=vec4f(sum/total,encodeNormal(normalize(bent)));
  let uv=(vec2f(p)+.5)/vec2f(size);
  if(!depthKept()){return now;}
  // Follow the camera. What moves by itself fails the depth test below or
  // stays within the range of its surroundings.
  let P=(frame.inverseView*vec4f(viewAt(uv-frame.jitter.xy,z),1.)).xyz;
  let clip=frame.previousViewProjection*vec4f(P,1.);
  let then=clip.w;
  let was=vec2f(clip.x,-clip.y)/max(then,1e-5)*.5+.5+frame.jitter.zw;
  if(!within(was)){return now;}
  let old=textureLoad(depthsBefore,texel(was,textureDimensions(depthsBefore,level)),level).r;
  let known=1.-smoothstep(.02,.06,abs(old-then)/max(then,.001));
  let last=textureSampleLevel(before,bilinear,was,0.);
  let slack=.04+.5*(high-low);
  let kept=vec4f(clamp(last.rg,min(low,now.rg)-slack,max(high,now.rg)+slack),last.ba);
  // A step across the fold of the octahedron must not blend through the middle.
  let fold=step(.35,distance(kept.ba,now.ba));
  let speed=length((was-uv-frame.jitter.zw+frame.jitter.xy)*frame.size.xy);
  let keep=known*mix(.93,.8,sat(speed*.2));
  return vec4f(mix(now.rg,kept.rg,keep),mix(now.ba,kept.ba,keep*(1.-fold)));
}`;
