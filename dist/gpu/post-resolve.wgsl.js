// Temporal anti-aliasing that also enlarges the image. Every frame places its
// jittered samples on the finer grid of the output. The history keeps their
// weighted mean, with the sum of weights in alpha.
import {commonWGSL} from './post-common.wgsl.js';

export const resolveWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@group(1) @binding(1) var depths:texture_2d<f32>;
@group(1) @binding(2) var velocity:texture_2d<f32>;
@group(1) @binding(3) var before:texture_2d<f32>;
@group(1) @binding(4) var depthsBefore:texture_2d<f32>;
// Catmull-Rom through five bilinear reads. Bilinear history would soften the
// image a little more with each frame of movement.
fn historyAt(uv:vec2f)->vec4f{
  let size=post.output.xy;
  let p=uv*size;let c=floor(p-.5)+.5;let f=p-c;
  let w0=f*(-.5+f*(1.-.5*f));let w1=1.+f*f*(-2.5+1.5*f);
  let w2=f*(.5+f*(2.-1.5*f));let w3=f*f*(-.5+.5*f);
  let w12=w1+w2;let o=w2/w12;
  let a=(c-1.)/size;let b=(c+o)/size;let d=(c+2.)/size;
  let mid=textureSampleLevel(before,bilinear,b,0.);
  let sum=textureSampleLevel(before,bilinear,vec2f(b.x,a.y),0.)*w12.x*w0.y
    +textureSampleLevel(before,bilinear,vec2f(a.x,b.y),0.)*w0.x*w12.y
    +mid*w12.x*w12.y
    +textureSampleLevel(before,bilinear,vec2f(d.x,b.y),0.)*w3.x*w12.y
    +textureSampleLevel(before,bilinear,vec2f(b.x,d.y),0.)*w12.x*w3.y;
  let total=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;
  return vec4f(max(sum.rgb/total,vec3f(0.)),mid.a);
}
@fragment fn main(s:Screen)->@location(0) vec4f{
  let size=frame.size.xy;let limit=vec2i(size)-1;
  // Where this output pixel fell in the jittered image.
  let at=(s.uv+frame.jitter.xy)*size;
  let centre=clamp(vec2i(floor(at)),vec2i(0),limit);
  let ratio=post.output.xy*frame.size.zw;
  var sum=vec3f(0.);var total=0.;var closest=0.;
  var soft=vec3f(0.);var softTotal=0.;
  var m1=vec3f(0.);var m2=vec3f(0.);
  var low=vec3f(1e3);var high=vec3f(-1e3);
  var front=1e9;var frontAt=centre;
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let q=clamp(centre+vec2i(x,y),vec2i(0),limit);
    let c=toYCoCg(compress(textureLoad(source,q,0).rgb));
    let o=(vec2f(q)+.5-at)*ratio;
    let d=dot(o,o);
    let w=exp(-4.4*d);
    sum+=c*w;total+=w;closest=max(closest,w);
    let v=exp(-1.1*dot(o/ratio,o/ratio));
    soft+=c*v;softTotal+=v;
    m1+=c;m2+=c*c;low=min(low,c);high=max(high,c);
    let z=textureLoad(depths,q,0).r;
    if(z<front){front=z;frontAt=q;}
  }}
  soft/=softTotal;
  let now=mix(soft,sum/max(total,1e-6),smoothstep(.0,.02,total));
  let fresh=vec4f(max(expand(fromYCoCg(soft)),vec3f(0.)),.35);
  if(!imageKept()){return fresh;}
  // The edge of a moving figure travels with the figure, not the wall behind.
  let motion=motionAt(textureLoad(velocity,frontAt,0).xy,(vec2f(frontAt)+.5)/size-frame.jitter.xy,front);
  let was=s.uv-motion;
  if(!within(was)||broken(vec3f(was,0.))){return fresh;}
  let last=historyAt(was);
  if(broken(last.rgb)||!(last.a>0.)){return fresh;}
  let speed=length(motion*post.output.xy);
  // A surface that was hidden a frame ago has no history to offer. Look for
  // something nearer at the place where this point was.
  var count=last.a;
  if(depthKept()){
    let z=textureLoad(depths,centre,0).r;
    let own=s.uv-motionAt(textureLoad(velocity,centre,0).xy,(vec2f(centre)+.5)/size-frame.jitter.xy,z);
    let P=(frame.inverseView*vec4f(viewAt(s.uv,z),1.)).xyz;
    let then=select((frame.previousViewProjection*vec4f(P,1.)).w,farPlane(),isSky(z));
    let grid=(own+frame.jitter.zw)*size-.5;
    let corner=vec2i(floor(grid));
    var seen=0.;
    for(var i=0;i<4;i++){
      let old=textureLoad(depthsBefore,clamp(corner+vec2i(i&1,i>>1),vec2i(0),limit),0).r;
      seen=max(seen,old);
    }
    let hidden=smoothstep(.03,.09,(then-seen)/max(then,.001));
    count*=1.-hidden;
    if(hidden>.95){return fresh;}
  }
  // Keep the history among the colours found around the pixel. The box is
  // wide while nothing moves, so that wires, hair and leaves do not flicker.
  let mean=m1/9.;let sigma=sqrt(max(m2/9.-mean*mean,vec3f(0.)));
  let moving=smoothstep(.02,.6,speed);
  let box=sigma*mix(2.6,1.05,moving)+vec3f(.0015);
  let old=toYCoCg(compress(last.rgb));
  let away=old-mean;
  let over=abs(away)/box;
  let reach=max(over.x,max(over.y,over.z));
  let kept=mean+away/max(reach,1.);
  // After a real change, such as a new picture on a screen, let go quickly.
  let change=sat((reach-1.)*.5)*smoothstep(.01,.08,abs(old.x-kept.x));
  let most=mix(mix(20.,7.,smoothstep(.0,3.,speed)),3.,change);
  count=min(count,most);
  let gain=clamp(closest,.0,1.);
  let share=gain/(count+gain+1e-4);
  // Weigh by brightness, so that sparkles fade in and out instead of popping.
  let calm=1.-.5*moving;
  let wn=share/(1.+calm*max(now.x-kept.x,0.)*3.);
  let c=mix(kept,now,wn);
  return vec4f(clamp(expand(fromYCoCg(c)),vec3f(0.),vec3f(900.)),count+gain);
}`;
