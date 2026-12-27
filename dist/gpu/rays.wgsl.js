import {shaderFunctions} from './glsl.js';
import {tidalShader} from '../tidal.js';
// Shaders of the reflection passes. rays.js describes how they fit together.
//
// Units: 1 is 8 metres. The game's palette stores the square root of a
// radiance, as its GLSL does. `sky`, `shade` and the textures of this pass
// hold linear radiance.
import {frameWGSL,helpersWGSL} from './frame.js';

export const MOVERS=64;
// Rougher surfaces than this get a cheap estimate instead of rays.
export const ROUGH=.62;

// Group 0 is the same for every pass.
export const common=frameWGSL+helpersWGSL+/* wgsl */`
struct Tree{base:vec4u,frame:vec4f}          // first node, triangle and vertex, ready; origin and scale
struct Mover{x:vec4f,y:vec4f,z:vec4f,ball:vec4f,tree:Tree}  // rows from world to local space, bounding sphere
struct Rays{
  size:vec4f,       // traced width and height, and their inverses
  full:vec4u,       // G-buffer width and height, pixels per ray, frame
  key:vec4f,        // direction of the light that casts shadows, w 1 when the clock moves the sky
  dusk:vec4f,       // direction of the evening sun, w 1 in Free Roam
  moon:vec4f,       // direction of the moon, w 1 in the aerial view
  show:vec4f,       // thump, energy, phase, playing
  more:vec4f,       // fan, view depth, reach of a ray, 1 if the last frame's colour is usable
  flags:vec4u,      // movers, shadow rays, tree ready, thin out rough rays
  ball:vec4f,       // sphere around all movers
  trees:array<Tree,3>, // park, stage, bowl
}
@group(0) @binding(0) var<uniform> frame:Frame;
@group(0) @binding(1) var<uniform> R:Rays;
@group(0) @binding(2) var smoothly:sampler;  // repeats across, clamps up and down
@group(0) @binding(3) var tiled:sampler;
@group(0) @binding(4) var dayMap:texture_2d<f32>;
@group(0) @binding(5) var duskMap:texture_2d<f32>;
@group(0) @binding(6) var noiseMap:texture_2d<f32>;
@group(0) @binding(7) var panorama:texture_2d<f32>;
@group(0) @binding(8) var visions:texture_2d<f32>;
@group(0) @binding(9) var botanical:texture_2d<f32>;
const PI=3.14159265;
fn sat(x:f32)->f32{return clamp(x,0.,1.);}
fn hash(p:vec2f)->f32{
  var q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
fn noise4(uv:vec2f)->vec4f{return textureSampleLevel(noiseMap,tiled,(uv+.5)/256.,0.);}
fn noise(uv:vec2f)->f32{return noise4(uv).x;}
fn night()->f32{return frame.sky.w;}
fn cue()->f32{return frame.scene.y;}
fn nightfall()->f32{return frame.scene.z;}
fn theater()->f32{return frame.scene.w;}
// The square-root palette stops at 4, as in the GLSL.
fn linear(c:vec3f)->vec3f{let m=clamp(c,vec3f(0.),vec3f(4.));return m*m;}
`;

// The panorama of ocean.js. The discs of the sun and the moon are left out,
// because materials add their highlights as direct light.
export const skyWGSL=/* wgsl */`
fn vapor(p:vec2f)->f32{
  let a=noise4(p);
  let b=noise4(p*2.17+a.gb*.719);
  let c=noise4(p*5.68+b.ra*1.357);
  let d=noise4(p*13.79+c.rg*1.781);
  return a.r*.39+b.g*.28+c.b*.21+d.a*.12;
}
fn dayAt(p:vec2f,lod:f32)->vec3f{return textureSampleLevel(dayMap,smoothly,vec2f(1.-abs(fract(.5*p.x)*2.-1.),clamp(p.y,.002,.998)),lod).rgb;}
fn duskAt(p:vec2f,lod:f32)->vec3f{return textureSampleLevel(duskMap,smoothly,vec2f(1.-abs(fract(.5*p.x)*2.-1.),clamp(p.y,.002,.998)),lod).rgb;}
fn goldenHour(look:vec3f,cloud:vec3f,cirrus:vec3f,az:f32,altitude:f32,lod:f32)->vec3f{
  let t=frame.time.x;
  var detail=dayAt(vec2f(az+.462+.00078*t,.259+altitude*1.875),lod);
  detail=mix(detail,cloud,smoothstep(.204,.491,altitude));
  let angle=length(look-R.dusk.xyz);
  let mask=smoothstep(.349,.939,detail.r+.067*cirrus.r-.091*detail.b);
  let height=smoothstep(.016,.237,altitude);
  var upper=mix(vec3f(.934,.391,.133),vec3f(.215,.249,.414),height);
  upper=mix(upper,vec3f(.086,.156,.291),smoothstep(.28,.761,altitude));
  var c=mix(upper,vec3f(.957,.459,.229),mask*.81);
  c+=vec3f(.753,.671,.509)*(detail.g-.647)*.73;
  c+=vec3f(.336,.238,.271)*(cirrus.r-.497)*.39;
  let proj=look.xz/(.224+max(0.,look.y));
  let uv=mat2x2f(.824,.567,-.567,.824)*proj*vec2f(5.73,9.136)+vec2f(.0079,-.0031)*t;
  let column=vapor(uv);
  let thickness=smoothstep(.381,.753,column)*smoothstep(.009,.134,altitude);
  let silver=sat(.59+2.06*(column-vapor(uv+vec2f(-.093,-.23))));
  c=mix(c,mix(vec3f(.297,.223,.289),vec3f(1.293,.596,.216),silver),thickness*.537);
  let glare=.043/(.049+angle)+.921*exp(-angle*33.);
  c+=vec3f(1.,.632,.247)*glare*(1.-.531*thickness);
  c+=vec3f(1.,.902,.677)*exp(-angle*139.)*.629*(1.-.46*thickness);
  return c;
}
fn moonSky(look:vec3f,elevation:f32,hills:vec3f)->vec3f{
  let up=max(0.,look.y);let chord=look.xz/(1.+up);
  let veil=vapor(look.xz*vec2f(4.61,6.4)/(.176+up)+vec2f(-.009,.004)*frame.time.x);
  let opacity=smoothstep(.493,.74,veil);
  var c=mix(vec3f(.065,.112,.253),vec3f(.013,.018,.064),sqrt(smoothstep(.024,.94,up)));
  let band=dot(look,vec3f(-.461,.368,-.806));
  c+=vec3f(.093,.062,.097)*exp(-band*band*43.)*smoothstep(.304,.734,vapor(chord*21.7+53.));
  let gap=length(look-R.moon.xyz);
  let halo=exp(-gap*9.4)+1.71*exp(-gap*51.);
  c+=vec3f(.229,.46,.793)*halo*.63;
  let cloud=mix(vec3f(.091,.102,.195),vec3f(.267,.371,.562),halo);
  c=mix(c,cloud,opacity*(.77-.29*halo));
  return mix(hills*vec3f(.217,.264,.453)+vec3f(.014,.025,.073),c,smoothstep(.022,.147,elevation));
}
fn midnight()->f32{
  return max(nightfall(),night()*cue()*(1.-R.moon.w)*(1.-smoothstep(.192,.383,frame.scene.x)));
}
fn skyColor(look:vec3f,lod:f32)->vec3f{
  let az=atan2(look.x,-look.z)*.63661977;let el=asin(clamp(look.y,-1.,1.));
  let t=frame.time.x;let roam=R.dusk.w;let room=theater();let dark=midnight();
  var v=.121+el*mix(.83,2.91,R.moon.w);
  v=select(.121*exp((v-.121)/.121),v,v>.121);
  let clouds=smoothstep(.21,.39,v);
  let rear=roam*smoothstep(-.59,.98,look.z);
  let longitude=mix(az+.5,.5*az+.65,roam)+rear*(.12*look.x+.043*sin(9.*look.x));
  let uv=vec2f(longitude+.00053*t*clouds,v+.023*rear*clouds*sin(13.*look.x));
  let twilight=duskAt(uv,lod);
  if(nightfall()>.999){return moonSky(look,el,twilight);}
  var c=mix(dayAt(uv,lod),twilight,night());
  c*=mix(vec3f(1.),vec3f(.8,.86,.99),smoothstep(.3,.94,v));
  c*=mix(vec3f(1.),vec3f(.108,.143,.226),dark);
  if(room+roam>.001){
    let arc=az*.72-sign(az)*.44*smoothstep(.885,2.,abs(az));
    let q=vec2f(arc+.52+t*.00069,el*.704+.246);
    let cloud=dayAt(q,lod);let cirrus=duskAt(q+vec2f(.084,-.037),lod);
    let hazeDay=mix(vec3f(.933,.94,.96),vec3f(.173,.445,.689),smoothstep(-.1,1.,el));
    let glare=1.-sat(dot(look,R.key.xyz));
    let blue=mix(hazeDay,cloud*vec3f(.939,1.,1.04),.69)+vec3f(1.,.916,.746)*(.35*exp(-glare*8.)+1.54*exp(-glare*115.));
    let sunset=goldenHour(look,cloud,cirrus,az,el,lod);
    let concert=mix(blue,mix(sunset,c,cue()),night());
    let view=1.-smoothstep(.1,1.43,length(look-R.dusk.xyz));
    let blend=room*smoothstep(-.177,-.041,el)+roam*mix(.41,.184+.736*view,night())*smoothstep(-.019,.072,el);
    c=mix(c,concert,blend);
  }
  if(look.y>.794){
    let mist=vapor(look.xz*vec2f(8.23,5.13)+vec2f(.0091*t,3.57));
    let noon=mix(vec3f(.084,.294,.627),vec3f(.649,.789,.858),smoothstep(.44,.751,mist));
    let top=mix(vec3f(.046,.063,.159),vec3f(.387,.169,.228),smoothstep(.493,.829,mist))*mix(vec3f(1.),vec3f(.179,.218,.379),dark);
    c=mix(c,mix(noon,top,night()),smoothstep(.794,.994,look.y));
  }
  if(nightfall()>.001){c=mix(c,moonSky(look,el,twilight),nightfall());}
  return c;
}
// The same sky from a small panorama whose mips match the width of a lobe.
fn panoramaUV(d:vec3f)->vec2f{
  return vec2f(atan2(d.x,-d.z)/(2.*PI)+.5,1.-sqrt(sat(asin(clamp(d.y,-1.,1.))/(.5*PI))));
}
fn ambientSky(d:vec3f,roughness:f32)->vec3f{
  let lod=clamp(1.5+7.*roughness,0.,f32(textureNumLevels(panorama)-1u));
  return textureSampleLevel(panorama,smoothly,panoramaUV(d),lod).rgb;
}
// The open sea seen in a reflection: reef colours below a rough Fresnel sky.
fn seaColor(d:vec3f)->vec3f{
  let deep=mix(vec3f(.05,.33,.40),vec3f(.018,.085,.15),night());
  let up=vec3f(d.x,abs(d.y)+.09,d.z);
  let fresnel=.04+.8*pow(1.-sat(abs(d.y)),5.);
  let c=mix(linear(deep*mix(vec3f(1.),vec3f(.192,.28,.424),midnight())),ambientSky(normalize(up),.2),fresnel);
  return c;
}
fn sky(d:vec3f,roughness:f32)->vec3f{
  if(d.y<-.002){return seaColor(d);}
  let wide=ambientSky(d,roughness);
  if(roughness>.24){return wide;}
  let sharp=linear(skyColor(normalize(vec3f(d.x,max(d.y,.0005),d.z)),max(0.,6.*roughness-.4)));
  return mix(sharp,wide,smoothstep(.12,.24,roughness));
}
`;

// Group 2 holds the island. `trace` finds the closest hit, or any hit.
export const traversal=/* wgsl */`
@group(2) @binding(0) var<storage,read> nodes:array<vec4u>;
@group(2) @binding(1) var<storage,read> tris:array<vec2u>;
@group(2) @binding(2) var<storage,read> refs:array<vec2u>;
@group(2) @binding(3) var<storage,read> verts:array<vec4u>;
@group(2) @binding(4) var<uniform> movers:array<Mover,${MOVERS}>;
struct Hit{t:f32,uv:vec2f,tri:u32,tree:u32}   // tree 3 and up are movers
const NONE=0xffffffffu;
var<private> hit:Hit;
var<private> stack:array<vec4u,16>;
fn treeOf(id:u32)->Tree{
  if(id<3u){return R.trees[id];}
  return movers[id-3u].tree;
}
fn cornerAt(q:vec2u,f:vec4f)->vec3f{
  return f.xyz+vec3f(vec3u(q.x&0x1fffffu,((q.x>>21u)|(q.y<<11u))&0x1fffffu,(q.y>>10u)&0x1fffffu))*f.w;
}
fn vertexIds(tri:u32,base:u32)->vec3u{
  let r=refs[tri];
  return vec3u(r.x&0x1fffffu,((r.x>>21u)|(r.y<<11u))&0x1fffffu,(r.y>>10u)&0x1fffffu)+base;
}
fn leafUV(kind:u32,s:vec2f)->vec2f{
  switch kind{
    case 16u:{return vec2f(.003,.57)+s*vec2f(.489,.428);}
    case 17u:{return vec2f(.505,.571)+s*vec2f(.492,.427);}
    case 18u:{return vec2f(.007,.007)+s*vec2f(.486,.558);}
    default:{return vec2f(.504,.004)+s*vec2f(.491,.557);}
  }
}
// Palm fronds and flowers are cards with a cut-out texture.
fn solidLeaf(tri:u32,uv:vec2f,base:u32)->bool{
  let id=vertexIds(tri,base);
  let a=verts[id.x];let b=verts[id.y];let c=verts[id.z];
  let s=(vec2f(vec2u(a.y,a.z)>>vec2u(24u))*(1.-uv.x-uv.y)+vec2f(vec2u(b.y,b.z)>>vec2u(24u))*uv.x+
    vec2f(vec2u(c.y,c.z)>>vec2u(24u))*uv.y)/255.;
  return textureSampleLevel(botanical,smoothly,leafUV((a.x>>20u)&31u,s),1.).a>.431;
}
fn walk(o:vec3f,d:vec3f,id:u32,any:bool)->bool{
  let tree=treeOf(id);
  if(tree.base.w==0u){return false;}
  let safe=select(d,select(vec3f(-1e-9),vec3f(1e-9),d>=vec3f(0.)),abs(d)<vec3f(1e-9));
  let inv=1./safe;
  let order=7u-(select(0u,4u,d.x<0.)|select(0u,2u,d.y<0.)|select(0u,1u,d.z<0.));
  let back=d<vec3f(0.);
  let slots0=vec4u(0u,1u,2u,3u);let slots1=vec4u(4u,5u,6u,7u);let bytes=vec4u(0u,8u,16u,24u);
  var sp=0u;
  var at=0u;
  var found=false;
  // The limit only guards against a lost device. Real rays visit about 15.
  for(var guard=0u;guard<700u;guard++){
    let n=5u*(tree.base.x+at);
    let n0=nodes[n];let n1=nodes[n+1u];let n2=nodes[n+2u];let n3=nodes[n+3u];let n4=nodes[n+4u];
    let e=vec3i(vec3u(n0.w<<24u,n0.w<<16u,n0.w<<8u))>>vec3u(24u);
    let step=bitcast<vec3f>((e+127)<<vec3u(23u))*inv;
    let start=(bitcast<vec3f>(n0.xyz)-o)*inv;
    // Swap the near and far planes by the direction, not per box.
    let nx=select(n2.xy,n3.zw,back.x);let fx=select(n3.zw,n2.xy,back.x);
    let ny=select(n2.zw,n4.xy,back.y);let fy=select(n4.xy,n2.zw,back.y);
    let nz=select(n3.xy,n4.zw,back.z);let fz=select(n4.zw,n3.xy,back.z);
    let b=vec4u(255u);
    let near0=max(max(vec4f((nx.xxxx>>bytes)&b)*step.x+start.x,vec4f((ny.xxxx>>bytes)&b)*step.y+start.y),max(vec4f((nz.xxxx>>bytes)&b)*step.z+start.z,vec4f(0.)));
    let near1=max(max(vec4f((nx.yyyy>>bytes)&b)*step.x+start.x,vec4f((ny.yyyy>>bytes)&b)*step.y+start.y),max(vec4f((nz.yyyy>>bytes)&b)*step.z+start.z,vec4f(0.)));
    let far0=min(min(vec4f((fx.xxxx>>bytes)&b)*step.x+start.x,vec4f((fy.xxxx>>bytes)&b)*step.y+start.y),min(vec4f((fz.xxxx>>bytes)&b)*step.z+start.z,vec4f(hit.t)));
    let far1=min(min(vec4f((fx.yyyy>>bytes)&b)*step.x+start.x,vec4f((fy.yyyy>>bytes)&b)*step.y+start.y),min(vec4f((fz.yyyy>>bytes)&b)*step.z+start.z,vec4f(hit.t)));
    let meta0=(n1.zzzz>>bytes)&b;let meta1=(n1.wwww>>bytes)&b;
    let in0=(near0<=far0*1.0000004)&(meta0!=vec4u(0u));let in1=(near1<=far1*1.0000004)&(meta1!=vec4u(0u));
    let low0=meta0&vec4u(31u);let low1=meta1&vec4u(31u);
    let inner0=in0&(low0>=vec4u(24u));let inner1=in1&(low1>=vec4u(24u));
    let l0=select(vec4u(0u),(meta0>>vec4u(5u))<<low0,in0&(low0<vec4u(24u)));
    let l1=select(vec4u(0u),(meta1>>vec4u(5u))<<low1,in1&(low1<vec4u(24u)));
    let l=l0|l1;
    var leaf=l.x|l.y|l.z|l.w;
    // The distance as an integer, with the slot in its last bits.
    let k0=select(vec4u(NONE),(bitcast<vec4u>(near0)&vec4u(0xfffffff8u))|slots0,inner0);
    let k1=select(vec4u(NONE),(bitcast<vec4u>(near1)&vec4u(0xfffffff8u))|slots1,inner1);
    let k=min(k0,k1);
    let first=min(min(k.x,k.y),min(k.z,k.w));
    while(leaf!=0u){
      let j=firstLeadingBit(leaf);
      leaf&=~(1u<<j);
      let tri=tree.base.y+n1.y+j;
      let p=cornerAt(tris[3u*tri],tree.frame);
      let u=cornerAt(tris[3u*tri+1u],tree.frame)-p;let v=cornerAt(tris[3u*tri+2u],tree.frame)-p;
      let h=cross(d,v);
      let f=1./dot(u,h);
      let s=o-p;let q=cross(s,u);
      let uv=vec2f(dot(s,h),dot(d,q))*f;
      let t=dot(v,q)*f;
      if(uv.x>=0.&&uv.y>=0.&&uv.x+uv.y<=1.&&t>0.&&t<hit.t){
        if((refs[tri].y>>31u)==0u||solidLeaf(tri,uv,tree.base.z)){
          hit=Hit(t,uv,tri,id);
          found=true;
          if(any){return true;}
        }
      }
    }
    var next=NONE;
    if(first!=NONE&&bitcast<f32>(first&0xfffffff8u)<=hit.t){
      let slot=first&7u;
      next=n1.x+countOneBits((n0.w>>24u)&((1u<<slot)-1u));
      let r=min(select(k0,vec4u(NONE),k0==vec4u(first)),select(k1,vec4u(NONE),k1==vec4u(first)));
      let rest=min(min(r.x,r.y),min(r.z,r.w));
      if(rest!=NONE){
        let g0=select(vec4u(0u),vec4u(1u)<<(slots0^vec4u(order)),inner0);
        let g1=select(vec4u(0u),vec4u(1u)<<(slots1^vec4u(order)),inner1);
        let g=g0|g1;
        let bits=(g.x|g.y|g.z|g.w)&~(1u<<(slot^order));
        stack[sp]=vec4u(n1.x,n0.w>>24u,bits,rest&0xfffffff8u);
        sp=min(sp+1u,15u);
      }
    }
    while(next==NONE&&sp>0u){
      let top=stack[sp-1u];
      if(bitcast<f32>(top.w)>hit.t){sp--;continue;}
      let bit=firstLeadingBit(top.z);
      let left=top.z&~(1u<<bit);
      if(left==0u){sp--;}else{stack[sp-1u].z=left;}
      next=top.x+countOneBits(top.y&((1u<<(bit^order))-1u));
    }
    if(next==NONE){break;}
    at=next;
  }
  return found;
}
fn nearBall(o:vec3f,d:vec3f,ball:vec4f)->bool{
  let c=ball.xyz-o;
  let along=clamp(dot(c,d),0.,hit.t);
  let gap=c-along*d;
  return dot(gap,gap)<ball.w*ball.w;
}
fn trace(o:vec3f,d:vec3f,limit:f32,any:bool)->bool{
  hit=Hit(limit,vec2f(0.),NONE,0u);
  let room=theater()>.5;
  if(walk(o,d,1u,any)&&any){return true;}
  if(walk(o,d,select(0u,2u,room),any)&&any){return true;}
  if(!room&&R.flags.x>0u&&nearBall(o,d,R.ball)){
    for(var i=0u;i<R.flags.x;i++){
      if(!nearBall(o,d,movers[i].ball)){continue;}
      let m=movers[i];
      let p=vec4f(o,1.);
      if(walk(vec3f(dot(m.x,p),dot(m.y,p),dot(m.z,p)),vec3f(dot(m.x.xyz,d),dot(m.y.xyz,d),dot(m.z.xyz,d)),i+3u,any)&&any){return true;}
    }
  }
  return hit.tri!=NONE;
}
`;

// Light a point of the island from its baked attributes. This follows the
// fragment shader in lighting.js without its close-range texture detail.
export const shading=shaderFunctions(tidalShader)+/* wgsl */`
struct Surface{p:vec3f,n:vec3f,kind:u32,base:vec3f,props:vec2f,spill:vec3f,access:vec2f,transfer:vec4f}
struct Matter{base:vec3f,rough:f32,metal:f32,wet:f32}
fn unpackRGB(x:u32)->vec3f{return vec3f(vec3u(x,x>>8u,x>>16u)&vec3u(255u))/255.;}
fn vertexNormal(x:u32)->vec3f{return decodeNormal(vec2f(f32(x&1023u),f32((x>>10u)&1023u))/1023.);}
fn transferOf(x:u32)->vec4f{return vec4f((vec4u(x)>>vec4u(0u,6u,12u,18u))&vec4u(63u))/63.;}
// The surface at a hit, with the normal towards the ray.
fn surfaceOf(h:Hit,p:vec3f,d:vec3f)->Surface{
  let id=vertexIds(h.tri,treeOf(h.tree).base.z);
  let a=verts[id.x];let b=verts[id.y];let c=verts[id.z];
  let w=vec3f(1.-h.uv.x-h.uv.y,h.uv);
  var s:Surface;
  s.p=p;
  var n=vertexNormal(a.x)*w.x+vertexNormal(b.x)*w.y+vertexNormal(c.x)*w.z;
  if(h.tree>=3u){let m=movers[h.tree-3u];n=n.x*m.x.xyz+n.y*m.y.xyz+n.z*m.z.xyz;}
  n=normalize(n);
  s.n=select(n,-n,dot(n,d)>0.);
  s.kind=(a.x>>20u)&31u;
  s.base=unpackRGB(a.y)*w.x+unpackRGB(b.y)*w.y+unpackRGB(c.y)*w.z;
  s.props=vec2f(f32(a.y>>24u),f32(a.z>>24u))*w.x+vec2f(f32(b.y>>24u),f32(b.z>>24u))*w.y+vec2f(f32(c.y>>24u),f32(c.z>>24u))*w.z;
  s.spill=unpackRGB(a.z)*w.x+unpackRGB(b.z)*w.y+unpackRGB(c.z)*w.z;
  s.access=vec2f(f32(a.w>>24u)/255.,f32(a.x>>25u)/127.)*w.x+vec2f(f32(b.w>>24u)/255.,f32(b.x>>25u)/127.)*w.y+vec2f(f32(c.w>>24u)/255.,f32(c.x>>25u)/127.)*w.z;
  s.transfer=transferOf(a.w)*w.x+transferOf(b.w)*w.y+transferOf(c.w)*w.z;
  return s;
}
fn isLeaf(kind:u32)->bool{return kind>=16u&&kind<=19u;}
// Each pattern reduced to its mean colour and roughness.
fn matterOf(s:Surface)->Matter{
  var m=Matter(s.base,.774,0.,0.);
  let P=s.p;
  let tex=P.xz+P.y*vec2f(.35,1.31);
  let wide=noise(tex*1.42)-.5;
  switch s.kind{
    case 2u:{
      let patina=smoothstep(.598,.931,noise(tex*3.814+wide*.391)*.58+.21+.261*(1.-s.access.x));
      m.base*=.966+.086*wide-.211*patina;m.metal=.94-.519*patina;m.rough=.32+.29*patina;
    }
    case 3u:{m.base*=.948+.346*wide;m.rough=.7;}
    case 4u,21u:{m.base*=.93;m.rough=.76;}
    case 5u:{m.base*=.481+.078*wide;m.rough=.2;}
    case 6u:{
      m.wet=smoothstep(.316,.859,.47*noise(tex*3.814+wide*.391)+.53*(wide+.5));
      m.base*=.9+.175*wide-.194*m.wet;m.rough=.66-.327*m.wet;
    }
    case 7u:{
      m.base*=.97+.32*wide;m.rough=.85;
      if(theater()<.5&&P.y<.94){m.base*=.83-.29*(1.-smoothstep(.093,.291,P.y));}
    }
    case 10u:{m.base=mix(m.base,vec3f(.39,.36,.33),.44);m.rough=.55;}
    case 11u:{m.base=mix(m.base,vec3f(.57,.48,.42),.49);m.rough=.55;}
    case 12u:{m.base*=vec3f(.935,.8,.651)*(.944+.228*wide);m.rough=.8;}
    case 16u,17u,18u,19u:{
      let leaf=textureSampleLevel(botanical,smoothly,leafUV(s.kind,s.props/255.),1.5).rgb;
      if(s.kind==17u){m.base*=leaf*vec3f(1.,1.11,1.087);}else{
        m.base*=leaf*vec3f(.871,.891,1.324)+vec3f(.018,.039,.067);
        m.base=mix(m.base,vec3f(dot(m.base,vec3f(.249,.606,.145))),.163);
      }
    }
    case 22u:{m.base*=.968+.361*wide;m.rough=.92;}
    case 23u:{m.base*=.968+.361*wide;m.rough=.92;}
    case 24u:{
      m.wet=.773*smoothstep(.267,.844,noise(tex*3.814+wide*.391)+.129*wide);
      m.base*=(.968+.361*wide)*(1.-.251*m.wet);m.rough=.9-.528*m.wet;
    }
    case 27u:{m.rough=.24;m.wet=.4;}
    default:{m.base*=1.+.079*wide;}
  }
  return m;
}
// The arched screens of MainStage.
fn portal(uv:vec2f,p:vec3f)->vec3f{
  let t=frame.time.x;let thump=R.show.x;let energy=R.show.y;let phase=R.show.z;let playing=R.show.w;let dark=night();
  let f=phase*.116+t*.09;
  let w=vec2f((uv.x-.5)*.84,uv.y*.83+.061);
  let rays=pow(abs(cos(atan2(w.x,w.y)*12.+.39*sin(f+1.57*floor(abs(p.x)*.34)))),12.);
  let marble=noise(p.xy*1.748+f)+.53*noise(p.xy*3.49+f);
  let shine=pow(fract(uv.y*3.-abs(uv.x-.5)*1.9-f*.48),14.);
  let amber=vec3f(1.,.529,.063);
  let at=vec2f(.46+p.x*.199+.018*sin(f*.41),.51+(p.y-6.4)*.335+.041*sin(f*.55));
  let projected=textureSampleLevel(visions,tiled,at,1.5).rgb;
  var c=vec3f(.059,.025,.083)*(.52+marble)+projected*(.794+.24*energy);
  c*=1.-.968*smoothstep(.631,.823,uv.y+.071*sin(p.x*13.+sin(p.y*11.)));
  c+=amber*pow(1.-uv.y,2.3)*.414;
  c*=vec3f(1.,.921,.764)*(.487+.608*smoothstep(.141,.771,max(max(c.r,c.g),c.b)));
  c+=vec3f(1.,.661,.235)*rays*(.118+.198*thump+.106*marble)*(.678+playing*(.86+energy));
  c+=amber*shine*(1.27-uv.y)*.24;
  let curtain=.927+.091*sin(w.x*21.+f)+.113*sin(w.x*8.3+marble+.5*f);
  var orange=vec3f(.774,.253,.031)*(.61+.333*uv.y+.153*marble+uv.x*.146)*curtain;
  orange=(orange*mix(.647,1.2,smoothstep(.13,.887,marble))+projected*vec3f(.314,.147,.024))*vec3f(.73,.67,.64);
  c=mix(c,orange,(.901-.26*playing)*(1.-dark));
  var indigo=vec3f(.025,.086,.228)*marble+vec3f(.03,.372,.8)*rays;
  let glimmer=smoothstep(.52,.82,noise(vec2f(p.x*.5,p.y*.471-t*.143)));
  indigo+=vec3f(1.,.965,.904)*(1.09*glimmer+shine*.39+.204+1.17*smoothstep(.44,.88,uv.y)*(.5+.5*sin(p.x*4.+phase*.19)));
  if(p.y>5.01){indigo*=mix(.281,1.,smoothstep(.606,.892,abs(p.x)));}
  indigo=mix(indigo,indigo*vec3f(.16,.437,.879),smoothstep(4.36,6.05,abs(p.x)))*vec3f(.75,.8,.81);
  let raylet=sin(atan2(uv.x-.5,uv.y-.146)*12.17+sin(t*.551+phase*.067)*.331);
  let beams=exp(-raylet*raylet*4.671)*smoothstep(.17,.683,uv.y);
  let chevron=pow(fract((uv.y-.367*abs(uv.x-.5))*5.81-t*.176),9.)*(1.-smoothstep(.207,.762,uv.y));
  c+=vec3f(1.452,.811,.137)*R.more.x*dark*(beams*(.932+.231*thump)+chevron*1.041);
  return mix(c*vec3f(.956,.98,.991),indigo,cue())*.9;
}
fn display(p:vec3f,sequence:f32,accent:vec3f)->vec3f{
  let pos=p.xy+p.zy*vec2f(.76,-.23);
  let cycle=R.show.z*.392+frame.time.x*.255+sequence*.231;
  let m=sin(pos.y*6.17+sin(pos.x*4.+cycle*1.21)*1.21+cycle*1.94);
  let v=sin(pos.x*4.51-pos.y*2.8+cycle*1.11);
  let band=cos(pos.y*13.-cycle*2.87+1.88*v);
  var c=mix(accent*accent*.29,accent,.5+.5*sin(m*2.4+v*1.1+band*.73))*(.81+.22*R.show.y);
  c+=vec3f(.95,.82,.63)*pow(max(0.,m),10.)*(.42+.29*R.show.x);
  c+=accent*pow(max(0.,band),5.)*.31;
  return c*.88;
}
// Fog between two heights along a path, as the scene's materials apply it.
fn haze(color:vec3f,depth:f32,height:f32,from_y:f32)->vec3f{
  let room=theater();let dark=night();
  let a=.157*(height-from_y);
  let integral=select((1.-exp(-a))/a,1.-a*.5,abs(a)<.001);
  let density=exp(.157*(1.36+1.44*room-from_y))*integral;
  let depthScale=max(1.,R.more.y);
  var extinction=depth*(.0033+.0059*density)+(.049+.031*dark)*room*depth*density/depthScale;
  let off=smoothstep(.989,2.591,depth/depthScale);
  extinction+=frame.scene.x*off*(.39+.23*density);
  let sunset=mix(vec3f(.713,.409,.278),vec3f(.053,.193,.376),cue());
  var veil=mix(vec3f(.786,.833,.862),mix(vec3f(.173,.174,.324),sunset,room),dark);
  veil=mix(veil,vec3f(.047,.091,.219),nightfall()*(1.-room));
  return mix(color,veil,(1.-exp(-extinction))*(.54+.44*off));
}
// v points to the viewer. sunlit replaces the baked sun visibility.
fn shade(s:Surface,m:Matter,v:vec3f,sunlit:f32)->vec3f{
  let dark=night();let q=cue();let room=theater();let thump=R.show.x;let energy=R.show.y;let playing=R.show.w;let P=s.p;let N=s.n;
  let leaf=s.kind==3u||isLeaf(s.kind);
  let key=R.key.xyz;
  var ao=mix(.24,1.,pow(max(s.access.x,1e-4),1.14));
  if(isLeaf(s.kind)){ao=mix(ao,1.,.415);}
  let open=sunlit*mix(1.,smoothstep(-.02,.069,key.y),R.key.w);
  let up=.5+.5*N.y;let lambert=dot(N,key);let facing=sat(dot(N,v));let rim=pow(1.-facing,3.2);
  let skyLight=mix(vec3f(.345,.259,.214),vec3f(.644,.747,.86),up);
  var sun=vec3f(.928,.717,.463)*(max(lambert,0.)*(.42+.58*ao))*open;
  if(leaf){sun+=vec3f(.28,.24,.12)*max(0.,-lambert)*open;}
  let duskSky=mix(vec3f(.059,.046,.091),vec3f(.236,.312,.482),up);
  let back=vec3f(.379,.232,.286)*(.21+.79*open)*max(0.,lambert);
  var ambient=mix(skyLight*ao+sun,duskSky*ao+back,dark);
  let moonlight=nightfall()*(1.-room);
  ambient=mix(ambient,vec3f(.058,.083,.177)*ao*(.69+.91*up),moonlight);
  let pulse=1.+(.063+.12*playing)*(thump-.4)+.087*(energy-.45);
  var bounce=s.spill*2.161*pulse*mix(.093,.76,dark)*mix(.61,1.,ao);
  var base=m.base;
  if(room>.5){
    let t=frame.time.x;
    let beam=pow(noise(P.xy*vec2f(2.3,1.22)+vec2f(-t*.077,.23*P.x)),3.);
    let pool=noise(P.xy*vec2f(.71,1.62)+.171*P.z+.069*t);
    bounce*=.622+.279*pool;
    bounce+=vec3f(1.14,.549,.086)*beam*.62*dark*ao;
    bounce+=vec3f(.194,.246,.891)*smoothstep(.37,.92,pool)*.623*dark;
    bounce+=vec3f(.184,.34,.439)*smoothstep(.48,.931,1.-pool)*.592*dark;
    bounce*=mix(vec3f(1.),vec3f(.658,.797,.781),.642*smoothstep(.046,.91,1.-pool))*(.976+.05*pool);
    if(s.kind==12u){base=mix(base,base*vec3f(.714,.694,.693)+vec3f(.369,.326,.263),.381+.439*(1.-smoothstep(2.167,4.928,P.y)));}
    ambient+=vec3f(.434,.392,.378)*(1.-dark)*mix(ao,1.,.25)+vec3f(.117,.104,.084)*ao*dark*(1.-q);
    bounce=mix(bounce,vec3f(.048,.492,1.097)*(dot(bounce,vec3f(.38,.37,.25))+.024),q);
    ambient=(ambient+dark*vec3f(.036,.022,.047)*up)*mix(vec3f(1.),vec3f(.317,.482,.773),q);
  }
  let screens=mix(vec3f(1.38,.586,.164),vec3f(.435,1.084,1.691),q);
  let wall=screens*s.transfer.a*mix(.393,1.158,dark)*pulse*mix(.871,1.299,R.more.x);
  var around=s.transfer.rgb*mix(.284,.464,room)*mix(.811,1.,dark);
  if(room>.5){around=mix(around,vec3f(.199,.569,1.177)*length(around)*.603,q);}
  if(room<.5){around=tidalReturn(P,around,frame.time.x,R.show.z,dark);}
  bounce=bounce*select(.877,1.,leaf)+sqrt(around*around+wall*wall);
  ambient*=mix(.896,.947,dark);
  let evening=dark*max(room,.482*R.key.w)*(1.-q);
  ambient+=vec3f(1.,.489,.189)*evening*sunlit*sat(dot(N,R.dusk.xyz))*.83;
  if(moonlight>.001){ambient+=sat(dot(N,R.moon.xyz))*vec3f(.209,.348,.613)*moonlight*ao*.7;}
  if(isLeaf(s.kind)){ambient+=vec3f(.109+.118*up);}
  var direct=bounce;
  if(s.kind==6u&&N.y>.8){direct+=tidalFloor(P,ao,frame.time.x,R.show.z,dark);}
  let light=ambient*ambient+direct*direct+1.26*ambient*direct;
  let f0=mix(vec3f(select(.038,.052,s.kind==5u)),clamp(base*base,vec3f(.029),vec3f(.957)),m.metal);
  var c=base*base*light*(1.-.78*m.metal);
  if(leaf&&s.kind!=17u){let k=mix(vec3f(1.),vec3f(.679,.768,.946),dark)*(1.-.737*q*room);c*=k*k;}
  c=sqrt(max(c,vec3f(0.)))+bounce*(.061+m.metal*.087+rim*.037);
  // Highlights seen in a reflection need no more than the sky's broad lobe.
  let r=reflect(-v,N);
  let glow=ambientSky(vec3f(r.x,abs(r.y)*.9+.05,r.z),m.rough)*mix(.35,1.,smoothstep(-.3,.25,r.y));
  let shine=(f0+(1.-f0)*pow(1.-facing,5.)*(1.-m.rough))*glow*ao*ao*max(max(m.metal,m.wet*m.wet),select(.3,1.,s.kind==5u));
  c=sqrt(c*c+shine);
  if(s.kind==13u){c=portal(s.props/255.,P);}
  else if(s.kind==8u){
    if(P.x>10.&&abs(P.z)<2.6){c=tidalBlade(P,s.base,s.props.y,frame.time.x,R.show.z,thump);}
    else{c=display(P,s.props.y,s.base);}
    c*=mix(.657,.918,dark);
  }else if(s.kind==5u&&dot(P-tidalCenter(),P-tidalCenter())<.647){
    let pearl=tidalPearl(P-tidalCenter(),refract(-v,N,.677),facing,frame.time.x,R.show.z,thump);
    c=pearl*(.859*(1.-pow(1.-facing,5.)))+sqrt(shine);
  }
  else if(s.kind==14u||s.kind==15u){
    c=base*mix(vec3f(.64,.756,.956),vec3f(.954,.932,.976),up)*(.801+.267*facing)+bounce*.14;
  }else if(s.kind==9u){
    let water=mix(vec3f(.061,.384,.516),vec3f(.016,.174,.241),dark);
    c=mix(water*.69+s.base*.33+bounce*.244,sqrt(glow),.24+.58*pow(1.-facing,4.));
  }else if(s.kind<10u&&s.props.x>0.){
    var strength=.77+.275*cos(R.show.z*1.48+P.x*2.1+P.y+P.z);
    if(s.props.y<.5){strength=1.;}else if(s.props.y<1.5){strength=.84+thump*.33;}
    c+=s.base*s.props.x*.02*strength*mix(.16,.766,dark);
  }
  return max(c,vec3f(0.));
}
`;

// Microfacet helpers shared by the ray and filter passes.
export const lobe=/* wgsl */`
fn basis(n:vec3f)->mat3x3f{
  let s=select(-1.,1.,n.z>=0.);let a=-1./(s+n.z);let b=n.x*n.y*a;
  return mat3x3f(vec3f(1.+s*n.x*n.x*a,s*b,-s*n.x),vec3f(b,s+n.y*n.y*a,-n.y),n);
}
// Visible normals through spherical caps (Dupuy and Benyoub 2023).
fn visibleNormal(u:vec2f,v:vec3f,alpha:f32)->vec3f{
  let w=normalize(vec3f(alpha*v.xy,v.z));
  let phi=2.*PI*u.x;let z=(1.-u.y)*(1.+w.z)-w.z;
  let s=sqrt(sat(1.-z*z));
  let h=vec3f(s*cos(phi),s*sin(phi),z)+w;
  return normalize(vec3f(alpha*h.xy,max(h.z,1e-6)));
}
fn distribution(nh:f32,alpha:f32)->f32{let a=alpha*alpha;let f=nh*nh*(a-1.)+1.;return a/(PI*f*f);}
fn masking(nv:f32,alpha:f32)->f32{let a=alpha*alpha;return 2.*nv/(nv+sqrt(a+(1.-a)*nv*nv));}
// The lobe of a pixel for a given direction, times the cosine.
fn response(n:vec3f,v:vec3f,l:vec3f,alpha:f32)->f32{
  let nl=dot(n,l);let nv=max(dot(n,v),.001);
  if(nl<=0.){return 0.;}
  return distribution(sat(dot(n,normalize(l+v))),alpha)*masking(nv,alpha)*masking(nl,alpha)/(4.*nv);
}
struct Pixel{kind:u32,n:vec3f,rough:f32,p:vec3f,z:f32,v:vec3f}
// Where the eye looks through a point of the screen, per unit of depth.
fn sightAt(uv:vec2f)->vec3f{
  let q=(uv-frame.jitter.xy)*2.-1.;
  let e=frame.inverseProjection*vec4f(q.x,-q.y,1.,1.);
  return (frame.inverseView*vec4f(e.xyz/-e.z,0.)).xyz;
}
fn linearZ(d:f32)->f32{return linearDepth(d,frame.eye.w,frame.sunColor.w);}
fn pixelOf(px:vec2u)->vec2u{return min(px*R.full.z,R.full.xy-1u);}
fn wantsRay(q:Pixel,accept:f32)->bool{return q.kind>0u&&accept>.01&&q.rough<${ROUGH}&&dot(q.n,q.v)>-.2;}
`;
const pixel=/* wgsl */`
// Read the G-buffer. The sea may be drawn as a backdrop without depth.
fn pixelAt(px:vec2u)->Pixel{
  let g=textureLoad(normals,px,0);let depth=textureLoad(depths,px,0);
  let sight=sightAt((vec2f(px)+.5)*frame.size.zw);
  var q:Pixel;
  q.kind=u32(g.a*3.+.5);q.n=decodeNormal(g.xy);q.rough=max(g.b,.03);
  q.z=linearZ(depth);
  if(depth>=1.){
    if(q.kind==2u&&sight.y<-1e-4){q.z=min(-frame.eye.y/sight.y,frame.sunColor.w*4.);}else{q.kind=0u;}
  }
  q.p=frame.eye.xyz+sight*q.z;
  q.v=-normalize(sight);
  return q;
}
`;

// A pyramid of the nearest depths. Its size is a multiple of the coarsest
// cell, so that every level lines up exactly with the one below.
export const pyramidWGSL=frameWGSL+/* wgsl */`
@group(0) @binding(0) var depths:texture_depth_2d;
@group(0) @binding(1) var l0:texture_storage_2d<r32float,write>;
@group(0) @binding(2) var l1:texture_storage_2d<r32float,write>;
@group(0) @binding(3) var l2:texture_storage_2d<r32float,write>;
@group(0) @binding(4) var l3:texture_storage_2d<r32float,write>;
var<workgroup> shared0:array<f32,64>;
@compute @workgroup_size(8,8) fn fine(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) i:u32){
  let size=textureDimensions(depths);
  var z=1.;
  for(var k=0u;k<4u;k++){
    let p=2u*id.xy+vec2u(k&1u,k>>1u);
    if(all(p<size)){z=min(z,textureLoad(depths,p,0));}
  }
  textureStore(l0,id.xy,vec4f(z));
  shared0[i]=z;
  workgroupBarrier();
  if((id.x&1u)==0u&&(id.y&1u)==0u){
    z=min(min(z,shared0[i+1u]),min(shared0[i+8u],shared0[i+9u]));
    textureStore(l1,id.xy/2u,vec4f(z));shared0[i]=z;
  }
  workgroupBarrier();
  if((id.x&3u)==0u&&(id.y&3u)==0u){
    z=min(min(z,shared0[i+2u]),min(shared0[i+16u],shared0[i+18u]));
    textureStore(l2,id.xy/4u,vec4f(z));shared0[i]=z;
  }
  workgroupBarrier();
  if((id.x&7u)==0u&&(id.y&7u)==0u){
    z=min(min(z,shared0[i+4u]),min(shared0[i+32u],shared0[i+36u]));
    textureStore(l3,id.xy/8u,vec4f(z));
  }
}
`;
export const pyramidCoarseWGSL=/* wgsl */`
@group(0) @binding(0) var above:texture_2d<f32>;
@group(0) @binding(1) var l4:texture_storage_2d<r32float,write>;
@group(0) @binding(2) var l5:texture_storage_2d<r32float,write>;
@group(0) @binding(3) var l6:texture_storage_2d<r32float,write>;
var<workgroup> shared0:array<f32,16>;
@compute @workgroup_size(4,4) fn coarse(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) i:u32){
  let p=2u*id.xy;
  var z=min(min(textureLoad(above,p,0).x,textureLoad(above,p+vec2u(1u,0u),0).x),
    min(textureLoad(above,p+vec2u(0u,1u),0).x,textureLoad(above,p+1u,0).x));
  textureStore(l4,id.xy,vec4f(z));
  shared0[i]=z;
  workgroupBarrier();
  if((id.x&1u)==0u&&(id.y&1u)==0u){
    z=min(min(z,shared0[i+1u]),min(shared0[i+4u],shared0[i+5u]));
    textureStore(l5,id.xy/2u,vec4f(z));shared0[i]=z;
  }
  workgroupBarrier();
  if((id.x&3u)==0u&&(id.y&3u)==0u){
    z=min(min(z,shared0[i+2u]),min(shared0[i+8u],shared0[i+10u]));
    textureStore(l6,id.xy/4u,vec4f(z));
  }
}
`;
export const LEVELS=7;

export const panoramaWGSL=common+skyWGSL+/* wgsl */`
@group(1) @binding(0) var target0:texture_storage_2d<rgba16float,write>;
@compute @workgroup_size(8,8) fn bake(@builtin(global_invocation_id) id:vec3u){
  let size=vec2f(textureDimensions(target0));
  let uv=(vec2f(id.xy)+.5)/size;
  let az=(uv.x-.5)*2.*PI;let el=(1.-uv.y)*(1.-uv.y)*.5*PI;
  textureStore(target0,id.xy,vec4f(linear(skyColor(vec3f(sin(az)*cos(el),sin(el),-cos(az)*cos(el)),1.5)),1.));
}
`;
export const shrinkWGSL=/* wgsl */`
@group(0) @binding(0) var source:texture_2d<f32>;
@group(0) @binding(1) var target0:texture_storage_2d<rgba16float,write>;
@compute @workgroup_size(8,8) fn shrink(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(source);
  if(any(id.xy>=textureDimensions(target0))){return;}
  // A tent across, so the wide levels do not show their texels.
  var c=vec4f(0.);
  for(var y=0u;y<2u;y++){for(var x=0u;x<4u;x++){
    let w=select(.375,.125,x==0u||x==3u)*.5;
    c+=w*textureLoad(source,vec2u((2u*id.x+x+size.x-1u)%size.x,min(2u*id.y+y,size.y-1u)),0);
  }}
  textureStore(target0,id.xy,c);
}
`;

// Choose a direction for every traced pixel and look for it on the screen.
export const marchWGSL=common+lobe+/* wgsl */`
@group(1) @binding(0) var depths:texture_depth_2d;
@group(1) @binding(1) var normals:texture_2d<f32>;
@group(1) @binding(2) var specular:texture_2d<f32>;
@group(1) @binding(3) var velocity:texture_2d<f32>;
@group(1) @binding(4) var previous:texture_2d<f32>;
@group(1) @binding(5) var pyramid:texture_2d<f32>;
@group(1) @binding(6) var blue:texture_2d<f32>;
@group(1) @binding(7) var rayOut:texture_storage_2d<rg32uint,write>;
@group(1) @binding(8) var lightOut:texture_storage_2d<rgba16float,write>;
struct Queue{count:atomic<u32>,list:array<u32>}
@group(1) @binding(9) var<storage,read_write> queue:Queue;
`+pixel+/* wgsl */`
struct Seen{found:bool,uv:vec2f,t:f32,clear:f32}
// March from cell to cell of the depth pyramid. As long as the ray is in
// front of the picture there is nothing on its way, on screen or off, so
// the search through the island can begin where this one ends.
fn march(o:vec3f,d:vec3f,z:f32,strict:bool)->Seen{
  let J=frame.jitteredViewProjection;
  let c0=J*vec4f(o,1.);let cd=J*vec4f(d,0.);
  var reach=R.more.z;
  if(cd.w<0.){reach=min(reach,.98*(c0.w-1.5*frame.eye.w)/-cd.w);}
  var out=Seen(false,vec2f(0.),0.,0.);
  if(reach<=.001){return out;}
  let c1=c0+cd*reach;
  let half2=frame.size.xy*.5;
  let a=vec3f(vec2f(.5+.5*c0.x/c0.w,.5-.5*c0.y/c0.w)*half2,c0.z/c0.w);
  let b=vec3f(vec2f(.5+.5*c1.x/c1.w,.5-.5*c1.y/c1.w)*half2,c1.z/c1.w);
  var dir=b-a;
  dir=vec3f(select(dir.xy,vec2f(1e-5),abs(dir.xy)<vec2f(1e-5)),dir.z);
  let inv=1./dir.xy;
  let edge=max((vec2f(0.)-a.xy)*inv,(half2-a.xy)*inv);
  let end=min(1.,min(edge.x,edge.y));
  let ahead=step(vec2f(0.),dir.xy);
  let nudge=(ahead*2.-1.)*.002;
  var level=0;
  var s=0.;
  {
    let e=((floor(a.xy)+ahead)+nudge-a.xy)*inv;
    s=max(0.,min(e.x,e.y));
  }
  var last=s;
  for(var i=0;i<56;i++){
    if(s>=end){last=end;break;}
    let at=a+dir*s;let size=f32(1u<<u32(level));
    let cell=floor(at.xy/size);
    let front=textureLoad(pyramid,vec2i(cell),level).x;
    let e=((cell+ahead)*size+nudge-a.xy)*inv;
    let leave=max(min(e.x,e.y),s+1e-6);
    if(at.z<front){
      last=s;
      let touch=(front-a.z)/dir.z;
      if(dir.z>0.&&touch<leave){
        s=max(s,touch)+1e-7;
        if(level>0){level--;continue;}
      }else{
        s=leave;level=min(level+1,${LEVELS-1});continue;
      }
    }else if(level>0){level--;continue;}
    // The finest cell covers four pixels. Decide with the exact one.
    let q=a+dir*s;
    let px=vec2u(clamp(q.xy*2.,vec2f(0.),frame.size.xy-1.));
    let zs=linearZ(textureLoad(depths,px,0));let zr=linearZ(min(q.z,.9999999));
    let behind=zr-zs;let slack=.0006+.0007*zs;
    if(behind<-slack){s=leave;continue;}
    let g=textureLoad(normals,px,0);
    let kind=u32(g.a*3.+.5);
    // People are missing from the tree, so give them some depth here.
    let thick=select(select(.05+.03*zs,.008+.006*zs,strict),.07+.01*zs,kind==3u);
    if(behind<thick&&kind>0u&&zs<frame.sunColor.w*.98&&dot(decodeNormal(g.xy),d)<.1){
      out.found=true;out.uv=q.xy/half2;
      out.t=s*c0.w/(c1.w+s*(c0.w-c1.w))*reach;
      out.clear=out.t;
      return out;
    }
    if(strict||behind<4.*thick){break;}
    s=leave;
  }
  out.clear=last*c0.w/(c1.w+last*(c0.w-c1.w))*reach;
  return out;
}
fn borderFade(uv:vec2f)->f32{let e=min(uv,1.-uv)*vec2f(frame.size.x*frame.size.w,1.);return sat(min(e.x,e.y)*14.);}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=vec2u(R.size.xy))){return;}
  let px=pixelOf(id.xy);
  let q=pixelAt(px);
  var skip=!wantsRay(q,textureLoad(specular,px,0).a);
  // A wide lobe varies slowly. Half of its rays are enough at full size.
  if(R.flags.w>0u&&q.rough>.3&&((id.x+id.y+R.full.w)&1u)==1u){skip=true;}
  if(skip){
    textureStore(rayOut,id.xy,vec4u(0u));
    textureStore(lightOut,id.xy,vec4f(0.,0.,0.,-1.));
    return;
  }
  // The R2 sequence over time on top of blue noise over the screen.
  let dither=textureLoad(blue,id.xy%textureDimensions(blue),0)+.5/256.;
  let n=f32(R.full.w%4096u);
  let u=fract(dither.xy+n*vec2f(.75487766,.56984029));
  let alpha=q.rough*q.rough;
  let B=basis(q.n);
  var v=q.v*B;
  v.z=max(v.z,.02);
  v=normalize(v);
  // Leave out the last few percent of the lobe, which only add sparkle.
  let h=visibleNormal(vec2f(u.x,u.y*mix(.985,.9,q.rough)),v,alpha);
  var l=reflect(-v,h);
  let pdf=distribution(h.z,alpha)*masking(v.z,alpha)/(4.*v.z);
  // Directions into the surface come from tilted normals. Fold them back.
  l.z=max(abs(l.z),.004);
  var d=normalize(B*l);
  if(q.kind==2u&&q.n.y>.7){d=normalize(vec3f(d.x,max(abs(d.y),.003),d.z));}
  let lift=.0004+.00003*q.z*q.z+.0002*q.z;
  let o=q.p+q.n*lift+q.v*lift*.5;
  let strict=R.flags.z>0u;
  let seen=march(o,d,q.z,strict);
  let packed=encodeNormal(d);
  let word=pack2x16unorm(packed);
  if(seen.found&&(!strict||borderFade(seen.uv)>dither.z)){
    let at=vec2u(clamp(seen.uv*frame.size.xy,vec2f(0.),frame.size.xy-1.));
    let from_uv=seen.uv-textureLoad(velocity,at,0).xy;
    let reproject=R.more.w>.5;
    // Skip screen-space reuse when motion left the frame, rather than wrapping across U.
    if(!reproject||(all(from_uv>=vec2f(0.))&&all(from_uv<=vec2f(1.)))){
      var c=textureSampleLevel(previous,smoothly,select(seen.uv,from_uv,reproject),0.).rgb;
      c=clamp(c,vec3f(0.),vec3f(16.));
      textureStore(rayOut,id.xy,vec4u(word,pack2x16float(vec2f(log2(pdf),0.)),0u,0u));
      textureStore(lightOut,id.xy,vec4f(c,min(seen.t,1000.)));
      return;
    }
  }
  textureStore(rayOut,id.xy,vec4u(word,pack2x16float(vec2f(log2(pdf),max(0.,seen.clear*.995-.002))),0u,0u));
  textureStore(lightOut,id.xy,vec4f(0.,0.,0.,-1.));
  let slot=atomicAdd(&queue.count,1u);
  queue.list[slot]=id.x|(id.y<<16u);
}
`;
export const argsWGSL=/* wgsl */`
struct Queue{count:u32,list:array<u32>}
@group(0) @binding(0) var<storage,read> queue:Queue;
@group(0) @binding(1) var<storage,read_write> args:array<u32,4>;
@compute @workgroup_size(1) fn main(){
  args[0]=(queue.count+63u)/64u;args[1]=1u;args[2]=1u;args[3]=queue.count;
}
`;
// The remaining rays, packed tightly: first all closest hits, then their light.
const queued=/* wgsl */`
struct Queue{count:u32,list:array<u32>}
@group(1) @binding(0) var depths:texture_depth_2d;
@group(1) @binding(1) var normals:texture_2d<f32>;
@group(1) @binding(2) var rayIn:texture_2d<u32>;
@group(1) @binding(3) var<storage,read> queue:Queue;
`+pixel+/* wgsl */`
struct Ray{o:vec3f,d:vec3f,start:f32}
fn rayAt(id:vec2u,q:Pixel)->Ray{
  let r=textureLoad(rayIn,id,0);
  let lift=.0004+.00003*q.z*q.z+.0002*q.z;
  return Ray(q.p+q.n*lift+q.v*lift*.5,decodeNormal(unpack2x16unorm(r.x)),unpack2x16float(r.y).y);
}
`;
export const traceWGSL=common+lobe+traversal+queued+/* wgsl */`
@group(1) @binding(4) var<storage,read_write> hits:array<vec4u>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
  if(id.x>=queue.count){return;}
  let at=vec2u(queue.list[id.x]&0xffffu,queue.list[id.x]>>16u);
  let r=rayAt(at,pixelAt(pixelOf(at)));
  _=trace(r.o+r.d*r.start,r.d,max(R.more.z-r.start,.01),false);
  hits[id.x]=vec4u(bitcast<u32>(hit.t+r.start),hit.tri,pack2x16unorm(hit.uv),hit.tree);
}
`;
export const shadeWGSL=common+skyWGSL+lobe+traversal+shading+queued+/* wgsl */`
@group(1) @binding(4) var<storage,read> hits:array<vec4u>;
@group(1) @binding(5) var previous:texture_2d<f32>;
@group(1) @binding(6) var velocity:texture_2d<f32>;
@group(1) @binding(7) var blue:texture_2d<f32>;
@group(1) @binding(8) var lightOut:texture_storage_2d<rgba16float,write>;
// A point that the camera sees too has a finished picture from last frame.
fn onScreen(p:vec3f,d:vec3f,dither:f32)->vec4f{
  let c=frame.jitteredViewProjection*vec4f(p,1.);
  if(c.w<=frame.eye.w){return vec4f(0.);}
  let uv=vec2f(.5+.5*c.x/c.w,.5-.5*c.y/c.w);
  let e=min(uv,1.-uv)*vec2f(frame.size.x*frame.size.w,1.);
  if(min(e.x,e.y)*14.<=dither){return vec4f(0.);}
  let px=vec2u(uv*frame.size.xy);
  let z=linearZ(textureLoad(depths,px,0));
  if(abs(z-c.w)>.002+.004*c.w){return vec4f(0.);}
  let g=textureLoad(normals,px,0);
  if(g.a<.2||dot(decodeNormal(g.xy),d)>.1){return vec4f(0.);}
  let at=select(uv,uv-textureLoad(velocity,px,0).xy,R.more.w>.5);
  if(any(at<vec2f(0.))||any(at>vec2f(1.))){return vec4f(0.);}
  return vec4f(clamp(textureSampleLevel(previous,smoothly,at,0.).rgb,vec3f(0.),vec3f(16.)),1.);
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
  if(id.x>=queue.count){return;}
  let at=vec2u(queue.list[id.x]&0xffffu,queue.list[id.x]>>16u);
  let q=pixelAt(pixelOf(at));
  let r=rayAt(at,q);
  let record=hits[id.x];
  var h=Hit(bitcast<f32>(record.x),unpack2x16unorm(record.z),record.y,record.w);
  var c=vec3f(0.);
  let sea=select(1e9,-r.o.y/r.d.y,r.d.y<-1e-4);
  if(h.tri==NONE||sea<h.t){
    c=sky(r.d,q.rough);
    h.t=min(sea,1000.);
  }else{
    let p=r.o+r.d*h.t;
    let dither=textureLoad(blue,(at+31u)%textureDimensions(blue),0).z;
    let seen=onScreen(p,r.d,dither);
    if(seen.a>0.){c=seen.rgb;}else{
      let s=surfaceOf(h,p,r.d);
      var sunlit=s.access.y;
      if(R.flags.y>0u&&s.kind!=13u&&s.kind!=8u){
        // The baked field covers the default sun only.
        let evening=night()>.5;
        let L=select(R.key.xyz,select(R.dusk.xyz,R.moon.xyz,nightfall()>.5),evening);
        if(dot(s.n,L)>.01&&L.y>0.){sunlit=select(1.,0.,trace(p+s.n*(.001+.0008*h.t),L,40.,true));}
      }
      c=linear(haze(shade(s,matterOf(s),-r.d,sunlit),h.t,p.y,q.p.y));
    }
  }
  textureStore(lightOut,at,vec4f(min(c,vec3f(16.)),h.t));
}
`;

// Without the island's tree a ray that leaves the screen sees the sky.
export const openWGSL=common+skyWGSL+lobe+queued+/* wgsl */`
@group(1) @binding(4) var lightOut:texture_storage_2d<rgba16float,write>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
  if(id.x>=queue.count){return;}
  let at=vec2u(queue.list[id.x]&0xffffu,queue.list[id.x]>>16u);
  let q=pixelAt(pixelOf(at));
  textureStore(lightOut,at,vec4f(sky(rayAt(at,q).d,max(q.rough,.12)),1000.));
}
`;

// Borrow the rays of neighbours. Each is weighted by how much light this
// pixel's own lobe takes from its direction, over the chance of choosing it.
export const resolveWGSL=common+skyWGSL+lobe+/* wgsl */`
@group(1) @binding(0) var depths:texture_depth_2d;
@group(1) @binding(1) var normals:texture_2d<f32>;
@group(1) @binding(2) var specular:texture_2d<f32>;
@group(1) @binding(3) var rayIn:texture_2d<u32>;
@group(1) @binding(4) var lightIn:texture_2d<f32>;
@group(1) @binding(5) var blue:texture_2d<f32>;
@group(1) @binding(6) var colorOut:texture_storage_2d<rgba16float,write>;
`+pixel+/* wgsl */`
const TAPS=8u;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){
  let size=vec2i(R.size.xy);
  let me=vec2i(id.xy);
  if(any(me>=size)){return;}
  let px=pixelOf(id.xy);
  let q=pixelAt(px);
  if(!wantsRay(q,textureLoad(specular,px,0).a)){textureStore(colorOut,id.xy,vec4f(0.,0.,0.,-1.));return;}
  let own=textureLoad(lightIn,me,0);
  // Sharp puddles and mirrors keep their own ray instead of borrowing a blurred disc.
  let mirror=smoothstep(.045,.14,q.rough);
  if(own.a>=0.&&mirror<.01){textureStore(colorOut,id.xy,vec4f(own.rgb,min(own.a,200.)));return;}
  // A wider lobe than the real one keeps the closest rays in play when borrowing.
  let alpha=max(q.rough*q.rough,select(.001,.0045,own.a<0.));
  var t=own.a;
  for(var k=0;k<4;k++){
    let n=clamp(me+vec2i(select(0,select(-1,1,k==1),k<2),select(0,select(-1,1,k==3),k>1)),vec2i(0),size-1);
    let a=textureLoad(lightIn,n,0).a;
    if(a>=0.&&(t<0.||a<t)){t=a;}
  }
  // Reflections sharpen towards contact: the footprint follows the width of
  // the lobe at the hit, seen from the eye.
  let spread=alpha*1.6*max(t,0.)/(max(t,0.)+q.z);
  let radius=clamp(spread*frame.projection[1][1]*.5*R.size.y,select(0.,1.,own.a<0.),mix(3.,18.,sat(q.rough*1.7)));
  let spin=textureLoad(blue,(id.xy+17u)%textureDimensions(blue),0).w+fract(f32(R.full.w%4096u)*.61803399);
  var sum=vec3f(0.);
  var total=0.;
  var reach=0.;
  for(var k=0u;k<=TAPS;k++){
    var at=me;
    if(k>0u){
      if(own.a>=0.&&(radius<.35||mirror<.01)){break;}
      let a=2.*PI*(f32(k)*.38196601+spin);let r=radius*sqrt((f32(k)-.35)/f32(TAPS));
      at=me+vec2i(round(vec2f(cos(a),sin(a))*max(r,1.)));
      if(any(at<vec2i(0))||any(at>=size)){continue;}
    }
    let light=textureLoad(lightIn,at,0);
    if(light.a<0.){continue;}
    let ray=textureLoad(rayIn,at,0);
    let l=decodeNormal(unpack2x16unorm(ray.x));
    let chance=max(exp2(unpack2x16float(ray.y).x),.02);
    var w=min(response(q.n,q.v,l,alpha)/chance,8.)+1e-5;
    if(k>0u){
      let o=pixelAt(pixelOf(vec2u(at)));
      if(o.kind!=q.kind){continue;}
      w*=select(1.,mirror,own.a>=0.)*exp(-abs(dot(q.n,o.p-q.p))*90./(.02+q.z*(.4+2.*q.rough)))*exp(-abs(o.rough-q.rough)*9.)*pow(sat(dot(o.n,q.n)),6.);
    }
    sum+=light.rgb*w;total+=w;reach+=min(light.a,200.)*w;
  }
  if(total<=0.){textureStore(colorOut,id.xy,vec4f(0.,0.,0.,-1.));return;}
  textureStore(colorOut,id.xy,vec4f(sum/total,reach/total));
}
`;

// Blend with the last frames, following either the surface or the image in it.
export const temporalWGSL=common+lobe+/* wgsl */`
@group(1) @binding(0) var depths:texture_depth_2d;
@group(1) @binding(1) var normals:texture_2d<f32>;
@group(1) @binding(2) var velocity:texture_2d<f32>;
@group(1) @binding(3) var current:texture_2d<f32>;
@group(1) @binding(4) var history:texture_2d<f32>;
@group(1) @binding(5) var traits:texture_2d<u32>;
@group(1) @binding(6) var colorOut:texture_storage_2d<rgba16float,write>;
@group(1) @binding(7) var traitsOut:texture_storage_2d<rgba32uint,write>;
`+pixel+/* wgsl */`
// Depth; normal, roughness and age; and a second, short memory of the light.
fn describe(q:Pixel,age:f32,quick:vec3f)->vec4u{
  let e=vec2u(encodeNormal(q.n)*1023.+.5);
  return vec4u(bitcast<u32>(q.z),e.x|(e.y<<10u)|(u32(q.rough*31.+.5)<<20u)|(u32(min(age,127.))<<25u),pack2x16float(quick.rg),pack2x16float(vec2f(quick.b,1.)));
}
fn toY(c:vec3f)->vec3f{return vec3f(dot(c,vec3f(.25,.5,.25)),.5*(c.r-c.b),dot(c,vec3f(-.25,.5,-.25)));}
fn toRGB(c:vec3f)->vec3f{let s=c.x-c.z;return vec3f(s+c.y,c.x+c.z,s-c.y);}
// Squeeze highlights before statistics. The inverse is below.
fn squeeze(c:vec3f)->vec3f{return c/(1.+.25*luminance(c));}
fn expand(c:vec3f)->vec3f{return c/max(1.-.25*luminance(c),.02);}
const QUICK=.22;
struct Old{color:vec4f,age:f32,weight:f32}
// Bilinear history from texels that still belong to the same surface.
fn recall(uv:vec2f,z:f32,q:Pixel,loose:f32)->Old{
  var out=Old(vec4f(0.),0.,0.);
  if(any(uv<vec2f(0.))||any(uv>vec2f(1.))){return out;}
  let at=uv*R.size.xy-.5;let base=floor(at);let f=at-base;
  for(var k=0u;k<4u;k++){
    let o=vec2f(f32(k&1u),f32(k>>1u));
    let p=vec2i(base+o);
    if(any(p<vec2i(0))||any(p>=vec2i(R.size.xy))){continue;}
    let g=textureLoad(traits,p,0);
    if(g.y==0u){continue;}
    let old=bitcast<f32>(g.x);
    let n=decodeNormal(vec2f(f32(g.y&1023u),f32((g.y>>10u)&1023u))/1023.);
    if(abs(old-z)>(.01+.03*z)*loose||dot(n,q.n)<select(.88,.7,q.kind==2u)){continue;}
    if(abs(f32((g.y>>20u)&31u)/31.-q.rough)>.14){continue;}
    let b=mix(1.-f,f,o);let w=b.x*b.y;
    out.color+=textureLoad(history,p,0)*w;out.age+=f32(g.y>>25u)*w;out.weight+=w;
  }
  if(out.weight>.02){out.color/=out.weight;out.age/=out.weight;}else{out.weight=0.;}
  return out;
}
fn screenOf(p:vec3f)->vec3f{
  let c=frame.previousViewProjection*vec4f(p,1.);
  if(c.w<=.0001){return vec3f(-1.,-1.,0.);}
  return vec3f(.5+.5*c.x/c.w,.5-.5*c.y/c.w,c.w);
}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){
  let size=vec2i(R.size.xy);let me=vec2i(id.xy);
  if(any(me>=size)){return;}
  let px=pixelOf(id.xy);
  let now=textureLoad(current,me,0);
  if(now.a<0.){
    textureStore(colorOut,id.xy,vec4f(0.,0.,0.,-1.));textureStore(traitsOut,id.xy,vec4u(0u));
    return;
  }
  let q=pixelAt(px);
  let uv=(vec2f(px)+.5)*frame.size.zw;
  let moved=uv-textureLoad(velocity,px,0).xy;
  // Local statistics, over a wider patch where the lobe is wide. A single
  // frame is too noisy to judge the history by, so each neighbour adds what
  // it saw in the last few frames.
  let stride=select(1,2,q.rough>.3);
  let shift=vec2i(floor(moved*R.size.xy));
  var m1=vec3f(0.);
  var m2=vec3f(0.);
  var n=0.;
  var quick=now.rgb;
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let c=textureLoad(current,clamp(me+vec2i(x,y)*stride,vec2i(0),size-1),0);
    if(c.a<0.){continue;}
    var light=c.rgb;
    let before=shift+vec2i(x,y)*stride;
    if(frame.time.w>.5&&all(before>=vec2i(0))&&all(before<size)){
      let g=textureLoad(traits,before,0);
      if(g.y!=0u&&abs(bitcast<f32>(g.x)-q.z)<.02+.06*q.z){
        light=mix(vec3f(unpack2x16float(g.z),unpack2x16float(g.w).x),light,QUICK);
      }
    }
    if(x==0&&y==0){quick=light;}
    let s=toY(squeeze(light));
    m1+=s;m2+=s*s;n+=1.;
  }}
  m1/=n;
  let sigma=sqrt(max(m2/n-m1*m1,vec3f(0.)));
  var old=Old(vec4f(0.),0.,0.);
  if(frame.time.w>.5){
    let still=screenOf(q.p);
    let surface=recall(moved,still.z,q,1.);
    old=surface;
    // In a mirror the picture lies behind the surface at the ray's length.
    // Follow that point, plus the motion of the surface itself.
    if(q.rough<.42){
      let image=screenOf(q.p-q.v*now.a);
      let there=recall(image.xy+moved-still.xy,still.z,q,4.);
      if(there.weight>0.){
        let a=toY(squeeze(there.color.rgb));let b=toY(squeeze(surface.color.rgb));
        let scale=sigma+.01;
        let da=length((a-m1)/scale);let db=select(length((b-m1)/scale),1e6,surface.weight==0.);
        let trust=select(1.-smoothstep(.2,.42,q.rough),1.,surface.weight==0.);
        // Where both agree with the picture, prefer the physical one.
        let k=trust*smoothstep(.0,1.,(db+.8)/(da+.3));
        old=Old(mix(surface.color,there.color,k),mix(surface.age,there.age,k),1.);
      }
    }
  }
  var c=now.rgb;
  var age=1.;
  var reach=now.a;
  if(old.age<3.&&q.kind==1u&&((q.n.y>.84&&q.rough>.075)||q.rough>.34)&&n>3.){
    // Use the surrounding rays to bound bright outliers until the surface
    // has a few samples. A bright return seen twice is evidence for a lamp.
    // Mirror and water reflections use their own history.
    let centreY=toY(squeeze(quick)).x;
    let avg=(m1.x*n-centreY)/(n-1.);
    let spread=sqrt(max(0.,(m2.x-centreY*centreY)/(n-1.)-avg*avg));
    let prior=select(0.,toY(squeeze(old.color.rgb)).x,old.weight>0.);
    let upper=max(avg+2.25*spread,prior)+.045;
    let cur=squeeze(c);
    let gain=min(1.,upper/max(toY(cur).x,.001));
    if(gain<1.){
      c=expand(cur*mix(gain,1.,smoothstep(1.,3.,old.age)));
      if(centreY>upper){quick=c;}
    }
  }
  if(old.weight>0.){
    // Waves change the picture every frame, a polished floor does not.
    let most=select(mix(20.,40.,sat(q.rough*2.)),7.,q.kind==2u);
    let past=toY(squeeze(old.color.rgb));
    let settled=sat(old.age/12.);
    let box=sigma*mix(1.25,2.5,settled*sat(q.rough*3.+.35))+vec3f(.005,.0025,.0025);
    let off=abs(past-m1)/box;
    let far=max(off.x,max(off.y,off.z));
    var kept=old.color.rgb;
    if(far>1.){kept=expand(max(toRGB(m1+(past-m1)/far),vec3f(0.)));}
    age=min(old.age*mix(1.,.45,sat((far-1.)*.7))+1.,most);
    c=mix(kept,c,1./age);
    reach=mix(old.color.a,now.a,max(1./age,.15));
  }
  textureStore(colorOut,id.xy,vec4f(c,reach));
  textureStore(traitsOut,id.xy,describe(q,age,quick));
}
`;

const estimate=/* wgsl */`
// What a surface takes that is too rough for rays, fading to nothing.
fn estimate(q:Pixel,traced:vec4f)->vec4f{
  if(q.kind==0u){return vec4f(0.);}
  let r=reflect(-q.v,q.n);
  let wide=ambientSky(normalize(mix(r,q.n,.45*q.rough)),q.rough)*smoothstep(-.25,.3,r.y);
  let fade=1.-smoothstep(${ROUGH},.82,q.rough);
  if(traced.a<0.){return vec4f(wide,.4*fade);}
  return vec4f(traced.rgb,mix(1.,.4,smoothstep(${ROUGH-.1},${ROUGH},q.rough)));
}
`;
// Smooth what is still young or noisy. Mirrors pass through untouched.
export const filterWGSL=common+skyWGSL+lobe+/* wgsl */`
@group(1) @binding(0) var depths:texture_depth_2d;
@group(1) @binding(1) var normals:texture_2d<f32>;
@group(1) @binding(2) var colorIn:texture_2d<f32>;
@group(1) @binding(3) var traits:texture_2d<u32>;
@group(1) @binding(4) var blue:texture_2d<f32>;
@group(1) @binding(5) var colorOut:texture_storage_2d<rgba16float,write>;
`+pixel+estimate+/* wgsl */`
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){
  let size=vec2i(R.size.xy);let me=vec2i(id.xy);
  if(any(me>=size)){return;}
  let own=textureLoad(colorIn,me,0);
  let q=pixelAt(pixelOf(id.xy));
  if(own.a<0.){
    textureStore(colorOut,id.xy,select(own,estimate(q,own),R.full.z==1u));
    return;
  }
  let age=f32(textureLoad(traits,me,0).y>>25u);
  let alpha=q.rough*q.rough;
  let spread=alpha*2.2*own.a/(own.a+q.z)*frame.projection[1][1]*.5*R.size.y;
  let radius=min(spread*mix(1.,.3,sat(age/24.)),mix(2.,22.,sat(q.rough*1.7)))*smoothstep(.05,.14,q.rough);
  var total=1.;
  var sum=own.rgb;
  if(radius>.7){
    let spin=textureLoad(blue,(id.xy+43u)%textureDimensions(blue),0).x;
    let mine=luminance(own.rgb)/(1.+luminance(own.rgb));
    let calm=mix(3.,14.,sat(age/16.));
    for(var k=0u;k<8u;k++){
      let a=2.*PI*(f32(k)*.38196601+spin);let r=radius*sqrt((f32(k)+.6)/8.);
      let at=me+vec2i(round(vec2f(cos(a),sin(a))*max(r,1.)));
      if(any(at<vec2i(0))||any(at>=size)){continue;}
      let c=textureLoad(colorIn,at,0);
      if(c.a<0.){continue;}
      let o=pixelAt(pixelOf(vec2u(at)));
      if(o.kind!=q.kind){continue;}
      let y=luminance(c.rgb);
      var w=exp(-abs(dot(q.n,o.p-q.p))*90./(.02+q.z*(.4+2.*q.rough)))*exp(-abs(o.rough-q.rough)*9.);
      w*=pow(sat(dot(o.n,q.n)),mix(200.,12.,sat(q.rough*1.6)));
      w*=exp(-abs(y/(1.+y)-mine)*calm)*exp(-abs(c.a-own.a)/(own.a+c.a+.05)*1.5);
      sum+=c.rgb*w;total+=w;
    }
  }
  let c=vec4f(sum/total,own.a);
  textureStore(colorOut,id.xy,select(c,estimate(q,c),R.full.z==1u));
}
`;
// Back to every pixel, from the traced neighbours on the same surface.
export const enlargeWGSL=common+skyWGSL+lobe+/* wgsl */`
@group(1) @binding(0) var depths:texture_depth_2d;
@group(1) @binding(1) var normals:texture_2d<f32>;
@group(1) @binding(2) var specular:texture_2d<f32>;
@group(1) @binding(3) var colorIn:texture_2d<f32>;
@group(1) @binding(4) var colorOut:texture_storage_2d<rgba16float,write>;
`+pixel+estimate+/* wgsl */`
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=R.full.xy)){return;}
  let q=pixelAt(id.xy);
  if(!wantsRay(q,textureLoad(specular,id.xy,0).a)){
    textureStore(colorOut,id.xy,estimate(q,vec4f(-1.)));
    return;
  }
  // Rays start at the first pixel of each block, so that is where they sit.
  let at=vec2f(id.xy)/f32(R.full.z);let base=floor(at);let f=at-base;
  var sum=vec3f(0.);
  var total=0.;
  // The narrower the lobe, the more a small tilt of the surface matters.
  let sharp=1.5/((q.rough*q.rough+.02)*(q.rough*q.rough+.02));
  for(var k=0u;k<4u;k++){
    let o=vec2f(f32(k&1u),f32(k>>1u));
    let p=min(vec2u(base+o),vec2u(R.size.xy)-1u);
    let c=textureLoad(colorIn,p,0);
    if(c.a<0.){continue;}
    let s=pixelAt(pixelOf(p));
    if(s.kind!=q.kind){continue;}
    let b=mix(1.-f,f,o);
    var w=exp(-abs(dot(q.n,s.p-q.p))*120./(.02+q.z))*exp(-abs(s.rough-q.rough)*8.)*pow(sat(dot(s.n,q.n)),sharp)+1e-5;
    w*=b.x*b.y+.002;
    sum+=c.rgb*w;total+=w;
  }
  if(total<=0.){textureStore(colorOut,id.xy,estimate(q,vec4f(-1.)));return;}
  textureStore(colorOut,id.xy,estimate(q,vec4f(sum/total,1.)));
}
`;

// The split-sum environment BRDF, fitted by Karis (2014) without a table.
export const responseWGSL=/* wgsl */`
fn environmentResponse(f0:vec3f,roughness:f32,nv:f32)->vec3f{
  let r=roughness*vec4f(-1.,-.0275,-.572,.022)+vec4f(1.,.0425,1.04,-.04);
  let a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;
  let ab=vec2f(-1.04,1.04)*a+r.zw;
  return f0*ab.x+vec3f(ab.y)*clamp(50.*f0.g,0.,1.);
}
// The light to add to the scene colour at a pixel.
//   reflection: a texel of rays.output   g: normal target   s: specular target
fn addReflection(reflection:vec4f,g:vec4f,s:vec4f,n:vec3f,toEye:vec3f)->vec3f{
  if(g.a<.2){return vec3f(0.);}
  return reflection.rgb*environmentResponse(s.rgb,g.b,clamp(dot(n,toEye),0.,1.))*(reflection.a*s.a);
}
`;
export const composeWGSL=frameWGSL+helpersWGSL+responseWGSL+/* wgsl */`
@group(0) @binding(0) var<uniform> frame:Frame;
@group(0) @binding(1) var normals:texture_2d<f32>;
@group(0) @binding(2) var specular:texture_2d<f32>;
@group(0) @binding(3) var reflection:texture_2d<f32>;
@vertex fn cover(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  return vec4f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.,0.,1.);
}
@fragment fn add(@builtin(position) at:vec4f)->@location(0) vec4f{
  let p=vec2u(at.xy);
  let g=textureLoad(normals,p,0);
  if(g.a<.2){discard;}
  let q=(at.xy*frame.size.zw-frame.jitter.xy)*2.-1.;
  let e=frame.inverseProjection*vec4f(q.x,-q.y,1.,1.);
  let toEye=-normalize((frame.inverseView*vec4f(e.xyz/-e.z,0.)).xyz);
  return vec4f(addReflection(textureLoad(reflection,p,0),g,textureLoad(specular,p,0),decodeNormal(g.xy),toEye),0.);
}
`;
