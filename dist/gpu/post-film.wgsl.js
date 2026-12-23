// The last pass: sharpen, add the scattered light, expose and print.
import {commonWGSL,atmosphereWGSL} from './post-common.wgsl.js';
import {meterStruct} from './post-glow.wgsl.js';

export const filmWGSL=commonWGSL+atmosphereWGSL+meterStruct+/* wgsl */`
@group(1) @binding(0) var source:texture_2d<f32>;
@group(1) @binding(1) var glow:texture_2d<f32>;
@group(1) @binding(2) var streaks:texture_2d<f32>;
@group(1) @binding(3) var depths:texture_2d<f32>;
@group(1) @binding(4) var<storage,read> meter:Meter;
// developFilm() in film.js, with a longer highlight shoulder. Bright gels keep
// their hue on the way to white instead of turning yellow or cyan.
fn develop(radiance:vec3f)->vec3f{
  let night=post.mood.x;
  let light=max(radiance,vec3f(0.));
  let y=luminance(light);
  let balance=mix(vec3f(.991,1.016,1.036),vec3f(1.026,1.,.983),night);
  let x=light*balance*(.793+.075*night);
  let curve=x*(2.51*x+.075)/(x*(2.43*x+.59)+.14);
  let peak=max(x.r,max(x.g,x.b));
  let top=peak*(2.51*peak+.075)/(peak*(2.43*peak+.59)+.14);
  // Scale all channels alike, then let very hot light bleach evenly.
  let bleach=1.-exp(-max(peak-.9,0.)*.085);
  let linked=mix(x/max(peak,1e-5)*top,vec3f(top),bleach);
  var c=sqrt(max(mix(curve,linked,.5*smoothstep(.241,1.9,peak)),vec3f(0.)));
  c=mix(vec3f(luminance(c)),c,.945-.06*smoothstep(.85,3.4,y));
  // Open the deep shadows a little, then set a cool black level.
  c+=c*.17*exp(-c*c*52.)*smoothstep(.0,.02,y);
  c+=vec3f(.009,.017,.028)*(1.-smoothstep(.0,.159,y));
  return sat3(c);
}
// Robust contrast-adaptive sharpening works on display-like values.
fn squash(c:vec3f)->vec3f{return sqrt(c/(1.+max(c.r,max(c.g,c.b))));}
fn stretch(c:vec3f)->vec3f{let d=c*c;return d/max(1.-max(d.r,max(d.g,d.b)),.0008);}
fn at(p:vec2i)->vec3f{return max(textureLoad(source,clamp(p,vec2i(0),vec2i(post.output.xy)-1),0).rgb,vec3f(0.));}
fn hash3(p:vec2f,seed:f32)->vec3f{
  var q=fract(vec3f(p.xyx+seed*vec3f(7.13,3.71,5.39))*vec3f(.1031,.1030,.0973));
  q+=dot(q,q.yxz+33.33);
  return fract((q.xxy+q.yzz)*q.zyx);
}
@fragment fn main(s:Screen)->@location(0) vec4f{
  let p=vec2i(s.at.xy);
  let centre=at(p);
  let e=squash(centre);
  let b=squash(at(p+vec2i(0,-1)));let d=squash(at(p+vec2i(-1,0)));
  let f=squash(at(p+vec2i(1,0)));let h=squash(at(p+vec2i(0,1)));
  let low=min(min(b,d),min(f,h));let high=max(max(b,d),max(f,h));
  let floor_=min(low,e)/(4.*max(high,vec3f(1e-4)));
  let ceiling=(1.-max(high,e))/(4.*low-4.);
  let lobes=max(-floor_,ceiling);
  let cross=b+d+f+h;
  // Hold back where the detail is only noise.
  let grit=abs(.25*luminance(cross)-luminance(e))/max(luminance(max(high,e)-min(low,e)),1e-4);
  let lobe=max(-.1875,min(max(lobes.r,max(lobes.g,lobes.b)),0.))*post.tune.x*(1.-.5*sat(grit));
  var c=stretch(sat3((lobe*cross+e)/(4.*lobe+1.)));
  let field=s.uv-.5;
  let radius=dot(field,field);
  if(post.look.y>0.){
    // Red and blue focus at slightly different sizes. It shows in the corners.
    let shift=field*max(radius-.1,0.)*post.look.y*.0052;
    c.r+=textureSampleLevel(source,bilinear,s.uv+shift,0.).r-centre.r;
    c.b+=textureSampleLevel(source,bilinear,s.uv-shift,0.).b-centre.b;
    c=max(c,vec3f(0.));
  }
  let z=textureLoad(depths,texel(s.uv+frame.jitter.xy,textureDimensions(depths)),0).r;
  let cover=select(hazeCoverage(z,heightAt(s.uv,z)),.3,isSky(z));
  let halo=textureSampleLevel(glow,bilinear,s.uv,0.).rgb;
  let y=luminance(c);
  // Scattered light comes out of the highlights, more of it through haze.
  let share=post.tune.z*mix(.105,.21+.05*post.mood.y,post.mood.x)*(1.+1.1*cover);
  c+=halo*share-c*(y/(y+.9))*share*.5;
  c+=textureSampleLevel(streaks,bilinear,s.uv,0.).rgb*vec3f(.82,.94,1.18)*post.tune.y;
  c*=1.-radius*mix(.406,.229,post.mood.w);
  c=develop(c*meter.exposure*post.look.x);
  let seed=post.tune.w%64.;
  let n=hash3(s.at.xy,seed);
  let film=n.x+n.y-1.;
  let tone=luminance(c);
  c+=film*post.look.z*(.35+1.3*sqrt(tone)*(1.-tone));
  // Triangular noise of one step hides the banding of a night sky.
  let m=hash3(s.at.xy+vec2f(37.,91.),seed+3.);
  c+=(m+hash3(s.at.xy+vec2f(11.,53.),seed+7.)-1.)/255.;
  return vec4f(sat3(c),1.);
}`;
