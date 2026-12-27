// Temporal anti-aliasing that also enlarges the image. Every frame places its
// jittered samples on the finer grid of the output. The history keeps their
// weighted mean, with the sum of weights in alpha. A second image remembers how
// much each pixel flickers with the jitter, which tells a wire that only some
// frames hit from a light that has really changed.
import {commonWGSL} from './post-common.wgsl.js';

export const resolveWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@group(1) @binding(1) var depths:texture_2d<f32>;
@group(1) @binding(2) var velocity:texture_2d<f32>;
@group(1) @binding(3) var before:texture_2d<f32>;
@group(1) @binding(4) var depthsBefore:texture_2d<f32>;
@group(1) @binding(5) var flickerBefore:texture_2d<f32>;
struct Resolved{@location(0) color:vec4f,@location(1) flicker:vec4f}
struct Past{color:vec4f,around:vec3f}
// Catmull-Rom through five bilinear reads. Bilinear history would soften the
// image a little more with each frame of movement.
fn historyAt(uv:vec2f)->Past{
  let size=post.output.xy;
  let p=uv*size;let c=floor(p-.5)+.5;let f=p-c;
  let w0=f*(-.5+f*(1.-.5*f));let w1=1.+f*f*(-2.5+1.5*f);
  let w2=f*(.5+f*(2.-1.5*f));let w3=f*f*(-.5+.5*f);
  let w12=w1+w2;let o=w2/w12;
  let a=(c-1.)/size;let b=(c+o)/size;let d=(c+2.)/size;
  let mid=textureSampleLevel(before,bilinear,b,0.);
  let up=textureSampleLevel(before,bilinear,vec2f(b.x,a.y),0.).rgb;
  let left=textureSampleLevel(before,bilinear,vec2f(a.x,b.y),0.).rgb;
  let right=textureSampleLevel(before,bilinear,vec2f(d.x,b.y),0.).rgb;
  let down=textureSampleLevel(before,bilinear,vec2f(b.x,d.y),0.).rgb;
  let sum=up*w12.x*w0.y+left*w0.x*w12.y+mid.rgb*w12.x*w12.y+right*w3.x*w12.y+down*w12.x*w3.y;
  let total=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;
  let around=compress(mid.rgb)*.28+(compress(up)+compress(left)+compress(right)+compress(down))*.18;
  return Past(vec4f(max(sum/total,vec3f(0.)),mid.a),around);
}
@fragment fn main(s:Screen)->Resolved{
  let size=frame.size.xy;let limit=vec2i(size)-1;
  // Where this output pixel fell in the jittered image.
  let at=(s.uv+frame.jitter.xy)*size;
  let centre=clamp(vec2i(floor(at)),vec2i(0),limit);
  let ratio=post.output.xy*frame.size.zw;
  let enlarge=post.output.x>size.x;
  var sum=vec3f(0.);var total=0.;var closest=0.;
  var soft=vec3f(0.);var softTotal=0.;
  var m1=vec3f(0.);var m2=vec3f(0.);
  var front=1e9;var frontAt=centre;
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let q=clamp(centre+vec2i(x,y),vec2i(0),limit);
    let c=toYCoCg(compress(textureLoad(source,q,0).rgb));
    let o=(vec2f(q)+.5-at)*ratio;
    let d=dot(o,o);
    let w=exp(-4.4*d);
    sum+=c*w;total+=w;closest=max(closest,w);
    let v=exp(-select(1.1,2.15,enlarge)*dot(o/ratio,o/ratio));
    soft+=c*v;softTotal+=v;
    m1+=c;m2+=c*c;
    let z=textureLoad(depths,q,0).r;
    if(z<front){front=z;frontAt=q;}
  }}
  soft/=softTotal;
  // The first frame after a cut has no offset. Enlarge it smoothly, since
  // the narrow filter would copy single samples into blocks.
  if(enlarge&&all(frame.jitter.xy==vec2f(0.))){
    return Resolved(vec4f(max(expand(fromYCoCg(soft)),vec3f(0.)),.35),vec4f(0.));
  }
  let now=mix(soft,sum/max(total,1e-6),smoothstep(.0,.02,total));
  // After a cut a still camera may only draw once. Keep samples that
  // already land on a pixel centre. Widen the filter to fill gaps when
  // upscaling or reconstructing from an offset sample.
  let mean=m1/9.;let sigma=sqrt(max(m2/9.-mean*mean,vec3f(0.)));
  // Only a single sample represents a thin highlight until the history
  // builds. Give it less weight than an edge supported by its neighbours.
  let lone=smoothstep(1.45,2.65,abs(now.x-mean.x)/(sigma.x+.008));
  // At reduced resolution a regular grid of output pixels falls
  // between input samples. Keep fine detail there on the first frame.
  let support=select(smoothstep(.12,.96,closest),.72+.28*closest,enlarge);
  let initial=mix(soft,now,mix(.84,.22,lone)*support);
  let fresh=Resolved(vec4f(max(expand(fromYCoCg(initial)),vec3f(0.)),.35),vec4f(0.));
  if(!imageKept()){return fresh;}
  // The edge of a moving figure travels with the figure, not the wall behind.
  let motion=motionAt(textureLoad(velocity,frontAt,0).xy,(vec2f(frontAt)+.5)/size-frame.jitter.xy,front);
  let was=s.uv-motion;
  if(!within(was)||broken(vec3f(was,0.))){return fresh;}
  let past=historyAt(was);let last=past.color;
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
  let moving=smoothstep(.02,.6,speed);
  let old=toYCoCg(compress(last.rgb));
  let flicker=textureSampleLevel(flickerBefore,bilinear,was,0.).r;
  // Jitter moves detail in and out of the neighbourhood but leaves its mean
  // about the same. A mean that has moved is news: let go of the history.
  let drift=abs(mean-toYCoCg(past.around));
  let noise=max(sigma*.8,vec3f(flicker,flicker*.5,flicker*.5))+.004;
  let news=drift/noise;
  let change=smoothstep(.95,2.1,max(news.x,max(news.y,news.z)));
  // Keep the history among the colours found around the pixel, more loosely
  // while nothing moves, so that wires, hair and leaves do not flicker.
  let calm=(1.-moving)*(1.-change);
  let box=sigma*mix(1.05,2.2,calm)+vec3f(4.*flicker,2.*flicker,2.*flicker)*calm+.0012;
  let away=old-mean;
  let over=abs(away)/box;
  let kept=mean+away/max(max(over.x,max(over.y,over.z)),1.);
  count=min(count,mix(mix(28.,7.,smoothstep(.0,3.,speed)),3.,change));
  // Sparse taps can miss a moving edge through several jitter phases.
  // Give a changed silhouette a vote even between those phases.
  let gain=max(closest,select(0.,.24*max(moving,change),enlarge));
  let share=gain/(count+gain+1e-4);
  let c=mix(kept,now,share);
  let swing=mix(flicker,abs(now.x-kept.x),.1*gain)*(1.-.6*moving);
  return Resolved(vec4f(clamp(expand(fromYCoCg(c)),vec3f(0.),vec3f(900.)),count+gain),vec4f(swing,0.,0.,1.));
}`;
