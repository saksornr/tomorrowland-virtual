// Light carried by the air: shafts from the sun, drifting mist, and the glow
// that stage beams leave in the haze around them. At half resolution.
import {commonWGSL,atmosphereWGSL} from './post-common.wgsl.js';

export const airWGSL=commonWGSL+atmosphereWGSL+/* wgsl */`
@group(1) @binding(0) var depths:texture_2d<f32>;
@group(1) @binding(1) var beams:texture_2d<f32>;
@group(1) @binding(2) var mist:texture_3d<f32>;
@group(1) @binding(3) var repeat:sampler;
override steps:i32=8;
fn open(uv:vec2f,level:i32)->f32{
  if(!within(uv)){return 0.;}
  return f32(isSky(textureLoad(depths,texel(uv,textureDimensions(depths,level)),level).r));
}
fn shafts(p:vec2f,noise:f32)->vec3f{
  let night=post.mood.x;let moon=post.air.y*(1.-post.mood.z);
  let clip=frame.viewProjection*vec4f(frame.eye.xyz+frame.sun.xyz,1.);
  if(clip.w<.01||frame.sun.w<=0.){return vec3f(0.);}
  let ndc=clip.xy/clip.w;
  let edge=max(abs(ndc.x),abs(ndc.y));
  let sun=vec2f(ndc.x*.5+.5,.5-ndc.y*.5);
  let strength=(1.-smoothstep(1.,1.35,edge))*mix(.46,1.,post.mood.z)*(1.-post.mood.w)*
    max(1.-post.mood.y,.24*moon)*smoothstep(-.03,.05,frame.sun.y);
  if(strength<.002){return vec3f(0.);}
  let delta=sun-p;
  let aspect=vec2f(frame.size.x*frame.size.w,1.);
  let angle=length(delta*aspect)*2./abs(frame.projection[1][1]);
  if(angle>2.4){return vec3f(0.);}
  let level=min(2,i32(textureNumLevels(depths))-1);
  let source=.25*(open(sun+vec2f(.004,.003),level)+open(sun-vec2f(.004,.003),level)+
    open(sun+vec2f(.003,-.005),level)+open(sun-vec2f(.003,-.005),level));
  var optical=0.;
  // March towards the projected sun, so that branches, people and truss work
  // leave gaps in the light.
  for(var i=0;i<16;i++){
    let f=(f32(i)+noise)/16.;
    optical+=open(p+delta*f*.93,level)*(1.-.68*f);
  }
  let warm=mix(vec3f(1.,.834,.563),vec3f(1.,.426,.108),night);
  let tint=mix(warm,vec3f(.42,.58,1.),moon);
  let veil=.146*exp(-angle*10.1)+.012*exp(-angle*2.41);
  let halo=source*(.57*exp(-angle*38.)+.387*exp(-angle*17.))*mix(1.,.3,moon);
  return tint*strength*(halo+veil*optical/10.6);
}
@fragment fn main(s:Screen)->@location(0) vec4f{
  let level=min(1,i32(textureNumLevels(depths))-1);
  let z=textureLoad(depths,min(vec2i(s.at.xy),vec2i(textureDimensions(depths,level))-1),level).r;
  let noise=dance(s.at.xy);
  var light=shafts(s.uv,noise);
  // Walk through the low mist. Its amount follows the authored atmosphere, so
  // it thickens in the bowl and stays faint on the paths.
  let reach=min(z,18.);
  let ray=viewAt(s.uv-frame.jitter.xy,1.);
  let toWorld=mat3x3f(frame.inverseView[0].xyz,frame.inverseView[1].xyz,frame.inverseView[2].xyz);
  let dir=toWorld*ray;
  let wind=vec3f(.031,.004,.019)*post.air.w;
  var thick=0.;
  for(var i=0;i<steps;i++){
    let f=(f32(i)+noise)/f32(steps);
    let P=frame.eye.xyz+dir*reach*f*f;
    let q=P*vec3f(.17,.41,.17)-wind;
    let cloud=.68*textureSampleLevel(mist,repeat,q,0.).r+.32*textureSampleLevel(mist,repeat,q*3.1+wind,0.).r;
    // Two metres deep on the ground, much deeper around the stage smoke.
    let low=exp(-max(P.y-.25,0.)*mix(1.9,.42,post.mood.z));
    thick+=smoothstep(.43,.74,cloud)*low*f;
  }
  thick*=2.*reach/f32(steps);
  let close=1.-post.mood.w;
  let amount=mix(mix(.0035,.0125,post.mood.x),.034,post.mood.z)*close;
  let cover=1.-exp(-thick*amount);
  let sky=hazeColor();
  light+=sky*sky*cover*1.15;
  // Beams light the smoke around them. A wide blur stands in for light that
  // scatters more than once.
  var glow=vec3f(0.);var total=0.;
  let turn=noise*6.2831853;
  let spread=vec2f(frame.size.y*frame.size.z,1.)*.052;
  for(var i=0;i<8;i++){
    let a=turn+f32(i)*2.3999632;let r=sqrt((f32(i)+.5)/8.);
    let w=1.-.55*r;
    let b=max(textureSampleLevel(beams,bilinear,s.uv+vec2f(cos(a),sin(a))*r*spread,0.).rgb,vec3f(0.));
    glow+=min(b,vec3f(4.))*w;total+=w;
  }
  glow/=total;
  if(broken(glow)){glow=vec3f(0.);}
  let smoke=1.-exp(-thick*mix(.03,.16,post.mood.z)-z*.012);
  light+=glow*glow*smoke*close*1.4;
  return vec4f(light,cover);
}`;
export const clearAirWGSL=commonWGSL+/* wgsl */`
@group(1) @binding(0) var raw:texture_2d<f32>;
@group(1) @binding(1) var depths:texture_2d<f32>;
@group(1) @binding(2) var before:texture_2d<f32>;
@group(1) @binding(3) var velocity:texture_2d<f32>;
@fragment fn main(s:Screen)->@location(0) vec4f{
  let size=vec2i(textureDimensions(raw));
  let level=min(1,i32(textureNumLevels(depths))-1);
  let limit=vec2i(textureDimensions(depths,level))-1;
  let p=vec2i(s.at.xy);
  let z=textureLoad(depths,min(p,limit),level).r;
  var sum=textureLoad(raw,p,0);var total=1.;
  var low=sum;var high=sum;
  for(var y=-2;y<=1;y++){for(var x=-2;x<=1;x++){
    if(x==0&&y==0){continue;}
    let q=clamp(p+vec2i(x,y),vec2i(0),size-1);
    let there=textureLoad(depths,min(q,limit),level).r;
    // Air has no surface. Only keep light from leaking around silhouettes.
    let w=1./(1.+8.*abs(there-z)/min(there,z));
    let c=textureLoad(raw,q,0);
    sum+=c*w;total+=w;
    if(w>.3){low=min(low,c);high=max(high,c);}
  }}
  let now=sum/total;
  let full=textureDimensions(velocity);let there=texel(s.uv,full);
  let uv=(vec2f(there)+.5)/vec2f(full)-frame.jitter.xy;
  let was=s.uv-motionAt(textureLoad(velocity,there,0).xy,uv,z);
  if(!depthKept()||!within(was)){return now;}
  let last=clamp(textureSampleLevel(before,bilinear,was,0.),low,high);
  return mix(now,last,.88);
}`;
// Everything that belongs to the light of the scene, before the image forms.
export const lightWGSL=commonWGSL+atmosphereWGSL+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@group(1) @binding(1) var depths:texture_2d<f32>;
@group(1) @binding(2) var normals:texture_2d<f32>;
@group(1) @binding(3) var ambient:texture_2d<f32>;
@group(1) @binding(4) var air:texture_2d<f32>;
@group(1) @binding(5) var beams:texture_2d<f32>;
const cross4=array<vec2i,4>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1));
fn radiance(p:vec2i)->vec3f{
  let limit=vec2i(textureDimensions(source))-1;
  let c=textureLoad(source,clamp(p,vec2i(0),limit),0).rgb;
  if(!broken(c)){return clamp(c,vec3f(0.),vec3f(900.));}
  // A shader divided by zero here. Borrow the neighbours instead of
  // letting the hole spread through every filter that follows.
  var sum=vec3f(0.);var n=0.;
  for(var i=0;i<4;i++){
    let d=textureLoad(source,clamp(p+cross4[i],vec2i(0),limit),0).rgb;
    if(!broken(d)){sum+=clamp(d,vec3f(0.),vec3f(900.));n+=1.;}
  }
  return sum/max(n,1.);
}
@fragment fn main(s:Screen)->@location(0) vec4f{
  let p=vec2i(s.at.xy);
  var c=radiance(p);
  let z=textureLoad(depths,p,0).r;
  let kind=round(textureLoad(normals,p,0).a*3.);
  let sky=isSky(z);
  // Pick the half resolution neighbours that lie on the same surface.
  let size=(vec2i(textureDimensions(source))+1)/2;
  let h=s.uv*vec2f(size)-.5;
  let base=vec2i(floor(h));let f=h-floor(h);
  let level=min(1,i32(textureNumLevels(depths))-1);
  let limit=vec2i(textureDimensions(depths,level))-1;
  let small=textureDimensions(ambient).x<textureDimensions(source).x;
  var fog=vec4f(0.);var shade=vec2f(0.);var total=0.;
  for(var i=0;i<4;i++){
    let o=vec2i(i&1,i>>1);
    let q=clamp(base+o,vec2i(0),size-1);
    let zq=textureLoad(depths,min(q,limit),level).r;
    let b=mix(1.-f,f,vec2f(o));
    let w=(b.x*b.y+.002)/(.002+abs(zq-z)/z);
    if(post.mood.w<1.){fog+=textureLoad(air,q,0)*w;}
    if(small){shade+=textureLoad(ambient,min(q,vec2i(textureDimensions(ambient))-1),0).rg*w;}
    total+=w;
  }
  fog/=total;shade/=total;
  if(!small){shade=textureLoad(ambient,min(p,vec2i(textureDimensions(ambient))-1),0).rg;}
  let height=heightAt(s.uv-frame.jitter.xy,z);
  let cover=hazeCoverage(z,height);
  if(!sky&&kind>.5){
    // Lamps and screens make their own light and take no shade.
    let peak=max(c.r,max(c.g,c.b));
    let lit=1.-smoothstep(.5,1.7,peak);
    // The haze in front of a surface is not shaded by it.
    let clear=lit*(1.-cover);
    let occlusion=mix(1.,pow(shade.x,1.5),clear*select(1.,.45,kind>1.5&&kind<2.5));
    // Light that bounces between coloured surfaces keeps creases from going
    // grey. The palette has no albedo, so take the tint of the lit colour.
    let albedo=.62*c/max(peak,.02);
    let a=2.0404*albedo-.3324;let b=-4.7951*albedo+.6417;let d=2.7552*albedo+.6903;
    let bounced=max(vec3f(occlusion),((occlusion*a+b)*occlusion+d)*occlusion);
    // Contact shadows only remove the share of the light that is direct.
    let direct=mix(mix(.62,.34,post.mood.x),.2,post.air.y)*sat(frame.sun.w)*clear;
    c*=bounced*mix(1.,shade.y,direct);
  }
  if(post.air.z>.5&&!sky){
    let mixed=mix(sqrt(c),hazeColor(),cover);
    c=mixed*mixed;
  }
  c=c*(1.-fog.a)+fog.rgb;
  var b=max(textureSampleLevel(beams,bilinear,s.uv,0.).rgb,vec3f(0.));
  if(broken(b)){b=vec3f(0.);}
  b=min(b,vec3f(4.));
  // Beams are in the square-root palette and add up like light in lens.js.
  c+=b*(b+sqrt(c)*1.36);
  return vec4f(min(c,vec3f(900.)),1.);
}`;
