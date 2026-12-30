import {tidalShader} from './tidal.js';
import {filmShader} from './film.js';
import {solarUniforms,solarShader} from './sunlight.js';
import {groundingUniforms,groundingShader} from './grounding.js';
import {castUniforms,castShader,castDefines} from './castlight.js';
import {hammockVertex,materialShader} from './materials.js';
import {hullLevel,impactLine} from './swell.js';
import {triangleShader} from './precision.js';
import {rayShader,rayUniforms} from './tracing.js';
import {T,TAU,clamp,random} from './model.js';

// A single, continuous irradiance field illuminates the ground, trees, people
// and props. Sparse cells bound the cost of evaluating hundreds of local lamps.
export function lightField(lights){
  const grid=new Map(),cell=2;
  for(const l of lights){
    const [x,y,z,r,g,b,d,e]=l;
    const lamp=[x,y,z,r*r*e,g*g*e,b*b*e,d*d,1/(d*d)];
    for(let k=Math.floor((z-d)/cell);k<=Math.floor((z+d)/cell);k++)
      for(let j=Math.floor((y-d)/cell);j<=Math.floor((y+d)/cell);j++)
        for(let i=Math.floor((x-d)/cell);i<=Math.floor((x+d)/cell);i++){
          const key=i+j*128+k*4096;
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key).push(lamp);
        }
  }
  const out=[0,0,0];
  function at(x,y,z,nx=0,ny=1,nz=0){
    const list=grid.get(Math.floor(x/cell)+128*Math.floor(y/cell)+4096*Math.floor(z/cell));
    let r=0,g=0,b=0;
    if(list)for(let i=0;i<list.length;i++){
      const l=list[i],dx=l[0]-x,dy=l[1]-y,dz=l[2]-z;
      const dist=dx*dx+dy*dy+dz*dz;
      if(dist>l[6])continue;
      const ndl=(dx*nx+dy*ny+dz*nz)/Math.sqrt(dist+.0001);
      const t=dist*l[7],f=(1-t)*(1-t)/(.93+4*t);
      const bounce=.162+.838*Math.max(0,ndl*.89+.11);
      const energy=bounce*f;
      r+=energy*l[3];g+=energy*l[4];b+=energy*l[5];
    }
    out[0]=Math.sqrt(r);out[1]=Math.sqrt(g);out[2]=Math.sqrt(b);
    return out;
  }
  function illuminate(batch,attached=false){
    const {geometry:geo,count}=batch;
    const P=geo.attributes.position.array,N=geo.attributes.normal.array;
    const color=new Uint8Array(count*3);
    for(let i=0;i<count*3;i+=3){
      const rgb=at(P[i],P[i+1],P[i+2],N[i],N[i+1],N[i+2]);
      color[i]=Math.min(255,rgb[0]*118);
      color[i+1]=Math.min(255,rgb[1]*118);
      color[i+2]=Math.min(255,rgb[2]*118);
    }
    geo.setAttribute('spill',new T.BufferAttribute(color,3,true));
    // The cached geometry-dependent solution can arrive asynchronously.
    const visibility=new Uint8Array(count*2);
    visibility.fill(255);
    geo.setAttribute('access',new T.BufferAttribute(visibility,2,true));
    geo.setAttribute('transfer',new T.BufferAttribute(new Uint8Array(count*4),4,true));
  }
  return {at,illuminate};
}
export function geometryHash(geo){
  const P=new Uint32Array(geo.attributes.position.array.buffer);
  let h=P.length;
  for(let i=0;i<P.length;i+=113)h=Math.imul((h^P[i])>>>0,16777619);
  return h>>>0;
}
export function setVisibility(batches,buffer,attribute='access'){
  if(!buffer)return;
  let offset=0;
  const data=new DataView(buffer);
  const stored=new Map();
  while(offset+8<=buffer.byteLength){
    const key=data.getUint32(offset,true),length=data.getUint32(offset+4,true);
    offset+=8;
    if(offset+length>buffer.byteLength)break;
    stored.set(key,new Uint8Array(buffer,offset,length));
    offset+=length;
  }
  for(const {geometry} of batches){
    const values=stored.get(geometryHash(geometry));
    const attr=geometry.attributes[attribute];
    if(values&&values.length===attr.array.length){
      attr.array.set(values);attr.needsUpdate=true;
    }
  }
}
export function noiseTexture(){
  const rand=random(62),size=256,a=new Uint8Array(size*size*4);
  for(let j=0;j<a.length;j++)a[j]=Math.floor(rand(0,256));
  const t=new T.DataTexture(a,size,size,T.RGBAFormat);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}
export function worldUniforms(gl){
  return {
    ...rayUniforms(),...solarUniforms(),...groundingUniforms(),...castUniforms(gl),
    // Direction of the low sun in the concert bowl. The sky, surface light
    // and lens all use the same world direction as the camera turns.
    sunsetSun:{value:new T.Vector3(-.45,.123,-.885).normalize()},
    moonDirection:{value:new T.Vector3(-.738,.302,-.866).normalize()},nightfall:{value:0},
    launch:{value:new T.Vector4(0,0,0,0)},roam:{value:0},reclining:{value:0},
    pov:{value:0},hdr:{value:0},fan:{value:0},theater:{value:0},t:{value:0},night:{value:1},beat:{value:0},thump:{value:.28},energy:{value:.46},
    wetness:{value:0},rain:{value:0},clearance:{value:0},playerLine:{value:new T.Vector4(0,0,0,0)},
    burstLight:{value:[new T.Vector4(),new T.Vector4()]},burstColor:{value:[new T.Vector3(),new T.Vector3()]},
    phase:{value:0},track:{value:-1},playing:{value:0},motion:{value:1},
    islandLight:{value:new T.Vector2()},
    deskCue:{value:new T.Vector4(0,0,9,9)},
    pixels:{value:1},viewDepth:{value:1},mapView:{value:1},
    cue:{value:0},haze:{value:0},noiseMap:{value:noiseTexture()},fx:{value:1}
  };
}
export const head=`
  uniform float roam,pov,hdr,fan,theater,cue,t,night,beat,thump,energy,phase,track,playing,motion,pixels,viewDepth,mapView,haze,fx;
  uniform vec3 sunsetSun,moonDirection,sunKey;
  uniform float nightfall,clockSky,clearance;
  uniform vec4 deskCue;
  uniform vec2 islandLight;
  // Local mains failure. Leave enough skylight to navigate the apron.
  vec3 stageLight(vec3 color,vec3 point){
    if(roam<.5||islandLight.x+islandLight.y<.5)return color;
    float edge=1.-smoothstep(5.5,8.8,length((point.xz-vec2(0.,-4.))*vec2(1.,.79)));
    vec3 gain=vec3(1.);
    if(islandLight.x>.5){
      gain=vec3(.049,.074,.132);
      if(islandLight.x>1.5){
        float strip=1.-smoothstep(.1,1.85,abs(abs(point.x)-2.39));
        gain+=vec3(.57,.33,.104)*(.36+.64*strip);
      }
    }else if(islandLight.y<1.5)gain=vec3(1.42,.98,1.22);
    else if(islandLight.y<2.5)gain=vec3(.89,1.23,1.52);
    else gain=vec3(1.46,1.21,.87);
    return color*mix(vec3(1.),gain,edge*deskCue.x);
  }
  uniform sampler2D noiseMap;
  float sat(float x){return clamp(x,0.,1.);}
  float hash(vec2 p){
    vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise(vec2 uv){return texture2D(noiseMap,(uv+.5)/256.).x;}
`+filmShader+`
  #ifdef GPU
    // The WebGPU pipeline works in linear light. Rain on the ground is
    // drawn there only, where reflections are traced.
    uniform float wetness,rain;
    vec3 finish(vec3 col){
      col=clamp(col,vec3(0.),vec3(4.));
      return col*col;
    }
  #else
  vec3 finish(vec3 col){
    col=max(col,vec3(0.));
    if(hdr>.5)return min(col,vec3(4.));
    return developFilm(col*col);
  }
  #endif
  // Integrate an exponentially stratified atmosphere between camera and
  // receiver. The dense layer follows the low-lying festival haze.
  float airAmount(float depth,float height,out float offstage){
    float falloff=.157;
    float base=1.36+1.44*theater;
    float a=falloff*(height-cameraPosition.y);
    float integral=abs(a)<.001?1.-a*.5:(1.-exp(-a))/a;
    float density=exp(falloff*(base-cameraPosition.y))*integral;
    float stageFog=(.049+.031*night)*theater;
    float extinction=depth*(.0033+.0059*density)+stageFog*depth*density/max(1.,viewDepth);
    offstage=smoothstep(.989,2.591,depth/viewDepth);
    extinction+=haze*offstage*(.39+.23*density);
    return (1.-exp(-extinction))*(.54+.44*offstage);
  }
  vec3 atmosphere(vec3 color,float depth,float height){
    float offstage;
    float f=airAmount(depth,height,offstage);
    vec3 sunset=mix(vec3(.713,.409,.278),vec3(.053,.193,.376),cue);
    vec3 sky=mix(vec3(.786,.833,.862),mix(vec3(.173,.174,.324),sunset,theater),night);
    sky=mix(sky,vec3(.047,.091,.219),nightfall*(1.-theater));
    return mix(color,sky,f);
  }
`;
const worldVertex=head+hammockVertex+`
  attribute vec3 pigment,surface,spill;
  attribute vec2 access;
  attribute vec4 transfer;
  varying vec3 vWorld,vNormal,vBase,vProps,vLocal;
  varying vec2 vAccess;
  varying vec4 indirect;
  varying float vDepth;
  #ifdef SCULPTED
    varying vec2 maskUV;
  #endif
  void main(){
      #ifdef SCULPTED
    maskUV=uv;
    #endif
    vBase=pigment;vProps=surface;vLocal=spill*2.161;vAccess=access;indirect=transfer;
    if(surface.x==28.||surface.x==29.)vProps=vec3(28.,position.yz);
    vec4 world=modelMatrix*vec4(position,1.);
    if(surface.x==26.&&surface.z==0.)world.y-=hammockSag(world.xyz);
    if(surface.x>=16.&&surface.x<=19.){
      // Root the blade at its stem. A broad gust carries the canopy with
      // a smaller flutter at the tips. Lite holds the cached pose still.
      float tip=surface.z/255.;
      if(surface.x==18.)tip=1.-tip;
      float gust=sin(dot(world.xz,vec2(.73,.41))+t*1.63);
      float flutter=sin(world.y*7.23+world.x*3.61-t*3.67);
      world.xz+=vec2(1.,.29)*(.029*gust+.011*flutter)*tip*tip*motion*step(.5,fx);
    }
      #ifdef THEATER
        if(surface.x==14.||surface.x==15.){
          float flag=smoothstep(2.84,3.17,world.y);
          float ripple=sin(21.*world.x+6.1*t+world.z*7.);
          world.x+=motion*(.078*flag*sin(5.*world.z+t*2.63)+.011*ripple);
          world.y+=motion*(.019*ripple+.031*flag*sin(t*6.31+world.x*9.));
          world.z+=motion*(.038*ripple+.086*flag*cos(t*2.392+world.x*5.));
        }
      #endif
    vNormal=normalize(mat3(modelMatrix)*normal);
    vWorld=world.xyz;
    vec4 view=viewMatrix*world;vDepth=-view.z;
    gl_Position=projectionMatrix*view;
  }`;
// Rings that spread from drops on standing water, as a slope.
const dropShader=`
  #ifdef GPU
  vec2 raindrops(vec2 p){
    vec2 slope=vec2(0.);
    for(int i=0;i<2;i++){
      vec2 q=p*(1.+.73*float(i))+vec2(17.3,5.1)*float(i),cell=floor(q);
      float seed=hash(cell+float(i)*31.7),age=fract(t*1.31+seed);
      vec2 d=fract(q)-.5-(vec2(hash(cell+3.1),hash(cell+7.9))-.5)*.42;
      float r=length(d),ring=(r-age*.43)*31.;
      slope+=d/max(.02,r)*cos(ring)*exp(-ring*ring*.11)*(1.-age)*.21;
    }
    return slope;
  }
  #endif
`;
// Use the same mask on the travel mesh. The camera can move through a
// branch without dropping back to a different field of view mid-turn.
const vegetationMask=`
  uniform vec4 playerLine;
  void clearPlants(vec3 p,float depth,bool foliage){
    if(roam<.5||depth>clearance+.16)return;
    float fade=foliage?smoothstep(clearance,clearance+.09,depth):1.;
    if(playerLine.w>0.){
      // Keep the corners of the frame planted. Only clear leaves where
      // they cross the player's silhouette or brush the lens itself.
      vec3 ray=cameraPosition-playerLine.xyz;
      vec3 delta=p-playerLine.xyz;
      float along=clamp(dot(ray.xz,delta.xz)/max(.001,dot(ray.xz,ray.xz)),0.,1.);
      vec3 offset=delta-ray*along;
      if(foliage){
        // Only fade leaves over the body or very near the lens.
        // A narrow border avoids stippling entire branches.
        float radius=playerLine.w+.017+.022*along;
        float edge=max(length(offset.xz),abs(offset.y)*.55);
        float border=smoothstep(radius,radius+.022,edge);
        fade=max(fade,border*smoothstep(.142,.17,depth)*smoothstep(.09,.19,clearance));
      }else{
        if(along<=0.)return;
        float radius=playerLine.w+.045+.067*along;
        float edge=max(length(offset.xz),abs(offset.y)*.39);
        fade=max(1.-smoothstep(0.,.12,along),smoothstep(radius,radius+.055,edge));
      }
    }
    if(fade<=0.||hash(gl_FragCoord.xy)>fade)discard;
  }
`;
const worldFragment=head+dropShader+rayShader+triangleShader+solarShader+groundingShader+castShader+hullLevel+impactLine+`
  #ifndef SOLID
  ${vegetationMask}
  #endif
  uniform float reclining;
  uniform sampler2D limestone,visions,botanical,dayMap,duskMap,surfaces;
`+materialShader+tidalShader+`
  #ifdef SCULPTED
    uniform sampler2D ceramic,statues;
  #endif
  varying vec3 vWorld,vNormal,vBase,vProps,vLocal;
  varying vec2 vAccess;
  varying vec4 indirect;
  varying float vDepth;
  #ifdef SCULPTED
    varying vec2 maskUV;
  #endif
  // Each swatch is half a texture wide. Fold across its edges but preserve
  // derivatives from the continuous coordinates so oblique paths stay sharp.
  vec3 swatch(vec2 cell,vec2 uv,vec3 mean){
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    float footprint=max(length(dx),length(dy));
    vec2 folded=1.-abs(fract(uv*.5)*2.-1.);
    vec2 p=.5*(cell+mix(vec2(.028),vec2(.972),folded));
    float reduce=min(1.,.064/max(.00001,footprint))*.415;
    vec3 sampleColor=textureGrad(surfaces,p,dx*reduce,dy*reduce).rgb;
    return mix(sampleColor,mean,smoothstep(.031,.127,footprint));
  }
  float limestoneGrain(vec3 p,vec3 normal){
    // Blend the three planar projections at the rounded shoulder. A
    // single projection stretches the pores into streaks on steep faces.
    vec3 w=normal*normal;
    w*=w;
    vec3 mean=vec3(.784,.699,.61);
    vec3 grit=vec3(swatch(vec2(0.,1.),p.yz,mean).g,
                   swatch(vec2(0.,1.),p.zx,mean).g,
                   swatch(vec2(0.,1.),p.xy,mean).g);
    return dot(w,grit)/dot(w,vec3(1.))-.699;
  }
  float slab(vec2 p){
    vec2 tile=fract(p),d=min(tile,1.-tile),w=max(fwidth(p),vec2(.002));
    float edge=min(d.x/w.x,d.y/w.y);
    float detail=1.-smoothstep(.19,.9,max(w.x,w.y));
    return (1.-smoothstep(.03,1.15,edge))*detail;
  }
  vec3 display(vec3 wp,float seq,vec3 accent){
    vec2 pos=wp.xy+wp.zy*vec2(.76,-.23);
    float cycle=phase*.392+t*.255+seq*.231;
    float m=sin(pos.y*6.17+sin(pos.x*4.+cycle*1.21)*1.21+cycle*1.94);
    float v=sin(pos.x*4.51-pos.y*2.8+cycle*1.11);
    float band=cos(pos.y*13.-cycle*2.87+1.88*v);
    float glint=pow(max(0.,m),10.);
    float wave=.5+.5*sin(m*2.4+v*1.1+band*.73);
    vec3 c=mix(accent*accent*.29,accent,wave)*(.81+.22*energy);
    c+=vec3(.95,.82,.63)*glint*(.42+.29*thump);
    c+=accent*pow(max(0.,band),5.)*.31;
    c*=1.-.36*slab(pos*vec2(89.,69.));
    return c;
  }
  vec3 portal(vec2 uv,vec3 p){
    float f=phase*.116+t*.09;
    vec2 w=vec2((uv.x-.5)*.84,uv.y*.83+.061);
    float theta=atan(w.x,w.y);
    float phi=theta*12.+.39*sin(f+1.57*floor(abs(p.x)*.34));
    float rays=pow(abs(cos(phi)),12.);
    float marble=noise(p.xy*1.748+f)+.53*noise(p.xy*3.49+f);
    float street=fract(uv.y*3.-abs(uv.x-.5)*1.9-f*.48);
    float shine=pow(street,14.);
    float stars=pow(max(0.,sin(22.*p.x+31.*p.y+t)),43.)*step(.89,noise(p.xy*27.+vec2(0.,-t)));
    vec3 amber=vec3(1.,.529,.063);
    vec2 skyUV=vec2(.46+p.x*.199+.018*sin(f*.41),.51+(p.y-6.4)*.335+.041*sin(f*.55));
    vec3 projected=texture2D(visions,skyUV).rgb;
    vec3 c=vec3(.059,.025,.083)*(.52+marble)+projected*(.794+.24*energy);
    c*=1.-.968*smoothstep(.631,.823,uv.y+.071*sin(p.x*13.+sin(p.y*11.)));
    c+=amber*pow(1.-uv.y,2.3)*.414;
    c*=vec3(1.,.921,.764)*(.487+.608*smoothstep(.141,.771,max(max(c.r,c.g),c.b)));
    c+=vec3(1.,.661,.235)*rays*(.118+.198*thump+.106*marble)*(.678+playing*(.86+energy));
    c+=amber*shine*(1.27-uv.y)*.24;
    c+=vec3(1.,.85,.594)*stars;
    float curtain=.927+.091*sin(w.x*21.+f)+.113*sin(w.x*8.3+marble+.5*f);
    vec3 orange=vec3(.774,.253,.031)*(.61+.333*uv.y+.153*marble+uv.x*.146)*curtain;
    orange*=mix(.647,1.2,smoothstep(.13,.887,marble));
    orange+=projected*vec3(.314,.147,.024);
    orange*=.724+.279*smoothstep(.028,.081,min(1.-uv.x,uv.x));
    orange*=vec3(.846,.777,.74)*(.708+.317*smoothstep(.0,.47,marble-.47));
    orange+=vec3(.034,.015,.019);
    c=mix(c,orange,(.901-.26*playing)*(1.-night));
    vec3 indigo=vec3(.025,.086,.228)*marble+vec3(.03,.372,.8)*rays;
    float glimmer=smoothstep(.52,.82,noise(vec2(p.x*.5,p.y*.471-t*.143)));
    indigo+=vec3(1.,.965,.904)*(1.09*glimmer+shine*.39+stars+.204+1.17*smoothstep(.44,.88,uv.y)*(.5+.5*sin(p.x*4.+phase*.19)));
    if(p.y>5.01){
      float window=smoothstep(.606,.892,abs(p.x));
      indigo*=mix(.281,1.,window);
    }
    indigo*=.939+.273*abs(sin(w.x*11.+w.y*4.+marble*.373));
    indigo=mix(indigo,indigo*vec3(.16,.437,.879)+stars*.689,smoothstep(4.36,6.05,abs(p.x)));
    // The wide gold show uses sunlight-like fans radiating from staggered
    // points inside each high arch. Keep the city between the rays.
    float streakAngle=atan(uv.x-.5,uv.y-.146);
    float raylet=sin(streakAngle*12.17+sin(t*.551+phase*.067)*.331);
    float fanMask=exp(-raylet*raylet*4.671)*smoothstep(.17,.683,uv.y);
    float chevron=fract((uv.y-.367*abs(uv.x-.5))*5.81-t*.176);
    float goldPath=pow(chevron,9.)*(1.-smoothstep(.207,.762,uv.y));
    c+=vec3(1.452,.811,.137)*fan*night*(fanMask*(.932+.231*thump)+goldPath*1.041);
    indigo*=vec3(.811,.867,.881)*(.842+.158*smoothstep(.026,.114,min(uv.x,1.-uv.x)));
    c=mix(c*vec3(.956,.98,.991),indigo,cue);
    return c*(1.-.29*slab(p.xy*vec2(80.,86.)));
  }
  void main(){
    vec3 P=vWorld,N=normalize(vNormal),V=normalize(cameraPosition-P);
    if(!gl_FrontFacing)N=-N;
    float type=floor(vProps.x+.5);
    float waterGap=P.y;
    #if !defined(THEATER) && !defined(SOLID)
      // Cut the moving hull against the wave, so troughs expose the
      // stripe and swells rise smoothly over it at the bow and stern.
      if(type==27.&&P.y<.149)waterGap-=hullLevel(P.xz);
      if(waterGap<0.)discard;
    #endif
    float facing=sat(dot(N,V));
    vec3 base=vBase;
    vec3 faceNormal=N;
    vec2 tex=P.xz+P.y*vec2(.35,1.31);
    vec2 surfaceUV=abs(N.y)>.68?P.xz:vec2(P.x*.83+P.z*.58,P.y);
    vec4 grain=texture2D(noiseMap,tex*.17);
    float fine=grain.x-.5,wide=noise(tex*1.42)-.5;
    float rough=.774,metal=0.,height=0.,wet=0.;
    float scratches=grain.g-.5;
    float weather=noise(tex*3.814+wide*.391);
    float pore=grain.b-.5;
    float bulb=type<10.?vProps.y*.02:0.;
    if(type==12.){
      vec2 blocks=surfaceUV*vec2(1.393,1.211);
      blocks+=vec2(wide,fine)*.003;
      vec3 tiles=texture2D(limestone,blocks,-.43).rgb;
      #ifdef THEATER
        height=.016*tiles.r+.0012*pore;
        rough=.95-.27*tiles.g+.094*scratches;
        base*=vec3(.93,.914,.864)*(.79+.422*smoothstep(.376,.86,tiles.r));
      #endif
      base*=pow(tiles,vec3(.94))*vec3(1.156,1.19,1.259);
      base*=.944+.228*wide+.157*fine;
    }
    #ifdef SCULPTED
      if(type==10.||type==11.){
        vec4 albedo=type==10.?texture2D(ceramic,maskUV):texture2D(statues,maskUV);
        base=mix(base,albedo.rgb*vec3(1.048,1.056,1.094),smoothstep(.14,.7,albedo.a));
        height=.0038*albedo.r+.00072*scratches;
        rough=.463+.188*(1.-albedo.r)+.062*pore;
      }
    #endif
    #ifdef SOLID
    const bool foliage=false;
    #else
    bool foliage=type>=16.&&type<=19.;
    if(foliage||type==21.)clearPlants(vWorld,vDepth,foliage);
    if(pov<.5&&(foliage||type==21.)&&haze>.42&&vDepth<viewDepth*.846){
      // Fade overhanging scenery that would obscure the stage on close orbits.
      float fade=max(smoothstep(.787,.846,vDepth/viewDepth),smoothstep(.382,.504,viewMatrix[1][2]));
      if(hash(gl_FragCoord.xy)>fade)discard;
    }
    if(foliage){
      vec2 s=vProps.yz/255.;
      vec2 p=(type==16.)?vec2(.003,.57)+s*vec2(.489,.428):
        (type==17.)?vec2(.505,.571)+s*vec2(.492,.427):
        (type==18.)?vec2(.007,.007)+s*vec2(.486,.558):
                    vec2(.504,.004)+s*vec2(.491,.557);
      vec4 albedo=texture2D(botanical,p,-.39);
      if(albedo.a<.431)discard;
      if(type==17.)base*=albedo.rgb*vec3(1.0,1.11,1.087);
      else base*=albedo.rgb*vec3(.871,.891,1.324)+vec3(.018,.039,.067);
      height=.013*albedo.g+.0019*scratches;
      N=normalize(N+vec3(.019,.35,.03));
      if(type!=17.)base=mix(base,vec3(dot(base,vec3(.249,.606,.145))),.163);
    }
    #endif
    bool leaf=type==3.||foliage;
    if(type==2.){
      // Darker oxidation collects in pits and recesses. Brushed tops keep
      // their warm mirror colour while the oxide reflects a broad white lobe.
      float patina=smoothstep(.598,.931,weather*.58+.42*grain.r+.261*(1.-vAccess.x));
      float brush=noise(surfaceUV*vec2(13.,214.)+wide);
      base*=.966+.116*fine+.086*wide-.211*patina;
      rough=.246+.292*patina+.157*brush;
      height=.00032*scratches+.00047*brush;
      metal=.94-.519*patina;
      #ifndef THEATER
        if(vProps.z>2.5&&vDepth<4.){
          // Two turned grooves on the brass collars at the entrance.
          float band=P.y-(P.y<2.?1.33:P.y<2.8?2.623:2.954);
          float groove=(1.-smoothstep(.0004,.0027+fwidth(band),abs(abs(band)-.039)))*
            (1.-smoothstep(.002,.01,fwidth(band)));
          base*=1.-.43*groove-.065*patina;
          height-=.00038*groove;
          rough=.356+.074*patina+.045*brush+.059*groove;
          metal*=.83;
        }
      #endif
    }else if(leaf){
      base*=.948+.346*wide+.251*fine;
      rough=.687+.119*scratches;
    }else if(type==4.||type==21.){
      vec2 wood=type==21.?surfaceUV.yx:surfaceUV;
      float w=noise(wood*vec2(6.,97.)+vec2(0.,wide*2.3));
      base*=.787+.32*w+.13*fine;
      rough=.656+.221*(1.-w);
      height=.0036*w+.00076*pore;
      if(vDepth<5.49){
        vec3 grain=swatch(vec2(0.),wood*vec2(1.94,3.83)+vec2(wide*.031,w*.025),vec3(.614,.431,.281));
        float fiber=grain.g-.431;
        float weight=1.-smoothstep(2.13,5.49,vDepth);
        height+=weight*(.0031*fiber+.00043*scratches);
        base*=1.+weight*clamp((grain-vec3(.614,.431,.281))*1.41,-.538,.423);
        if(type==21.&&vProps.z>.5){
          // Shallow leaf scars follow the bark instead of the mesh rings.
          float scar=P.y*18.+.34*wide+.13*weather;
          float band=1.-smoothstep(.016,.083+fwidth(scar),abs(fract(scar)-.5));
          band*=weight*(1.-smoothstep(.12,.54,fwidth(scar)));
          base*=1.-.169*band;
          height-=.00084*band;
        }
        rough-=.124*weight*grain.r;
      }
    }else if(type==5.){
      // Translucent crystal. Let the actual reflection and the material's
      // absorption supply the pattern as the camera travels past the facets.
      base*=.481+.078*wide+.05*fine;
      rough=.181+.052*weather;
      height=.00019*scratches;
    }else if(type==6.){
      vec2 tile=surfaceUV*vec2(9.79,15.93);
      tile.x+=mod(floor(tile.y),2.)*.5;
      float edge=slab(tile);
      float block=hash(floor(tile));
      float close=1.-smoothstep(1.78,5.73,vDepth);
      float pits=0.;
      if(close>0.){
        vec3 chip=swatch(vec2(0.,1.),surfaceUV*vec2(3.61,3.87)+wide*.041,vec3(.784,.699,.61));
        pits=clamp((chip.g-.699)*1.38,-.477,.24)*close;
      }
      wet=smoothstep(.316,.859,.47*weather+.53*(wide+.5)+.087*(block-.5)-pits*.21)*(1.-edge);
      height=.00096*pore-.00196*edge+.00073*block+.0025*pits;
      base*=.871+.148*block+.146*fine+.175*wide-.276*edge-.194*wet+pits;
      // Worn crowns take a polish while recessed joints stay granular.
      float worn=close*(1.-edge)*smoothstep(.26,.79,block*.38+.62*weather);
      rough=.693-.327*wet+.067*scratches-.132*pits+.104*edge-.149*worn;
    }else if(type==25.){
      // Glazed ceramic following the two circular friezes at the fountain.
      // Align the pattern at the seam and roll it off below a pixel.
      float upper=step(1.4,P.y);
      float a=atan(P.x,P.z-4.291)*.15915494;
      float v=(P.y-mix(1.134,1.525,upper))/.101;
      vec2 tile=vec2(a*mix(432.,162.,upper),v*7.);
      float joint=slab(tile),chip=hash(floor(tile));
      float band=abs(sin(a*113.09734))*.61+abs(v-.49);
      float leaf=1.-smoothstep(.045,.128,abs(band-.571));
      float detail=1.-smoothstep(.43,1.52,fwidth(tile.x));
      float gold=leaf*detail;
      base=mix(base,vec3(.159,.58,.61),.5+.5*cos(12.*v+sin(a*113.09734)));
      base=mix(base,vec3(.976,.694,.272),gold);
      base*=.93+.184*fine+detail*(.331*(chip-.5)-.32*joint);
      height=detail*(.00067*chip-.00072*joint);
      rough=.349+.116*chip+.42*joint;
      metal=.43*gold;
    }else if(type==27.){
      rough=.184+.12*smoothstep(.0,.114,waterGap)+.034*scratches;
      height=.00014*pore;
      wet=.31+.559*(1.-smoothstep(.013,.099,waterGap));
    }else if(type==30.||type==31.){
      // Vehicles: clear-coated paint and polished metal. Neither uses a
      // world-space pattern, which would swim across a moving body.
      metal=.95*(type-30.);
      rough=.17+.05*metal;
      wet=.92;
    }else if(type==28.){
      // The slightly scalloped sail panels and stitch lines follow the
      // local mast even when the boat pitches and rolls.
      vec2 cloth=vProps.yz;
      float panel=(cloth.x-.057*abs(cloth.y+.193))*5.9;
      float band=abs(fract(panel+.5)-.5);
      float detail=1.-smoothstep(.053,.445,fwidth(panel));
      float seam=1.-smoothstep(.006,.024+fwidth(panel)*.66,band);
      base*=.981+detail*(.031*cos(panel*6.283)-seam*.218);
      height=.00071*detail*sin(6.283*panel)+.00019*scratches;
      rough=.837;
    }else if(type==26.&&vProps.z>.5){
      // Cloth panels use local coordinates. Stitches follow the scalloped
      // hems even where the fabric is gathered or narrows towards a pole.
      vec2 uv=vec2(vProps.y/255.,(vProps.z-1.)/254.);
      vec2 edge=min(uv,1.-uv);
      vec2 width=max(fwidth(uv),vec2(.0001));
      float rim=min(edge.x,edge.y);
      float blur=max(width.x,width.y);
      float hem=1.-smoothstep(.012,.029+blur,rim);
      float seam=1.-smoothstep(.001,.006+blur,abs(rim-.018));
      float dart=sin((edge.x<edge.y?uv.y:uv.x)*188.5);
      seam*=.74+.26*dart*(1.-smoothstep(.006,.017,blur));
      float crease=sin(uv.x*23.+.61*sin(uv.y*4.)+.18*weather);
      float fold=crease*(.4+.6*abs(uv.y*2.-1.))*(1.-smoothstep(.04,.15,width.x));
      vec2 thread=uv*vec2(69.,107.);
      float weave=sin(thread.x*6.283)*sin(thread.y*6.283);
      weave*=1.-smoothstep(.19,.54,107.*blur);
      float nearCloth=1.-smoothstep(.012,.06,blur);
      base*=.973+.097*fold+.093*wide+.102*fine+
        nearCloth*(.089*weave-.223*hem+.306*seam);
      height=.00079*fold+.00022*scratches+nearCloth*(.00037*hem+.0002*seam+.00006*weave);
      rough=.844+.062*fine;
    }else if(type==26.){
      // Recover the coordinates of the woven sling between the palms.
      float x=(P.x+17.51)/.75;
      float z=(P.z+13.435)/max(.006,.305*cos(3.14159*x));
      vec2 weave=vec2(x*687.,z*278.);
      float thread=sin(weave.x*6.283)*sin(weave.y*6.283);
      thread*=1.-smoothstep(.24,.69,max(fwidth(weave.x),fwidth(weave.y)));
      float stripe=abs(fract(z*5.)-.5);
      base=mix(base,vec3(.18,.412,.478),smoothstep(.365,.386,stripe));
      base=mix(base,vec3(.74,.316,.142),1.-smoothstep(.012,.031,abs(stripe-.312)));
      base*=.925+.146*thread+.23*pore+.192*wide;
      vec2 body=P.xz+vec2(17.51,13.415);
      body.x-=.344*body.y;
      body/=vec2(.05,.115);
      base*=1.-.58*reclining*exp(-dot(body,body));
      height=.00014*thread+.00113*scratches;
      rough=.87;
    }else if(type==22.||type==23.||type==24.){
      bool grass=type==22.,flooring=type==24.;
      vec3 mean=grass?vec3(.357,.352,.136):vec3(.748,.657,.556);
      vec2 uv=surfaceUV*(grass?4.12:5.69)+vec2(weather,wide)*.217;
      vec3 matter=swatch(vec2(1.,grass?1.:0.),uv,mean);
      float detail=clamp(matter.y-mean.y,-.279,.332);
      height=(grass?.0088:.0041)*detail+.0013*scratches+.004*weather;
      base*=.968+.361*wide+.243*fine+.19*(weather-.5)+detail*1.47;
      if(grass)base*=mix(vec3(.753,.932,.958),vec3(1.117,1.026,.723),weather);
      rough=.897+.091*pore-.129*detail;
      if(flooring){
        // Stamped grit on the raked dance floor catches light at grazing angles.
        wet=.773*smoothstep(.267,.844,weather+detail*.46+.129*wide);
        rough-=.528*wet;
        base*=1.-.251*wet;
      }
    }else if(type==7.){
      base*=.97+.32*wide+.26*fine+.16*(noise(tex*6.)-.5);
      height=.0039*scratches+.0021*fine+.0075*weather;
      rough=.85+.103*wide;
      #ifndef THEATER
        if(vProps.z>3.5){
          // A damp row of cut stone follows the elliptical waterline.
          vec2 edge=vec2(abs(P.x)-5.033,(P.z+.67)/1.087);
          float az=atan(edge.x,edge.y)*6.684508;
          float footprint=fwidth(az);
          float joint=(1.-smoothstep(.004,.023+.4*footprint,abs(fract(az)-.5)))*(1.-smoothstep(.03,.28,footprint));
          float chip=0.;
          if(vDepth<4.)chip=limestoneGrain(P*2.43,N)*(1.-smoothstep(1.63,4.,vDepth));
          float soak=1.-smoothstep(1.318,1.427,length(edge)+.08*(wide-.5));
          base*=.897+.95*chip-.33*joint-.32*soak;
          height+=.00073*chip-.0032*joint;
          rough=mix(.774,.33,soak);
        }else if(vProps.z>2.5&&abs(N.y)<.7){
          // Twelve carved limestone panels around each entrance lantern.
          // A joint, chamfer and narrow brass inlay follow each facet.
          vec2 radial=vec2(abs(P.x)-1.56,P.z-11.378);
          vec2 bed=vec2(atan(radial.x,radial.y)*1.90986,(P.y-1.02)/.264);
          vec2 local=abs(vec2(fract(bed.x)-.5,bed.y-.5));
          vec2 grad=fwidth(bed);
          float footprint=max(grad.x,grad.y);
          float closeStone=1.-smoothstep(.025,.104,footprint);
          float shape=max(max(local.x,local.y),.64*(local.x+local.y));
          float rim=smoothstep(.345,.391,shape)*(1.-smoothstep(.405,.448,shape));
          float joint=smoothstep(.479,.498,local.x);
          float motif=local.x+local.y*.794;
          float band=1.-smoothstep(.008,.019+footprint,abs(motif-.196));
          float centre=1.-smoothstep(.03,.067,length(local));
          float detail=closeStone*max(band,centre);
          float chip=swatch(vec2(0.,1.),bed*.82+.015*wide,vec3(.784,.699,.61)).g-.699;
          float weathering=smoothstep(1.007,1.122,P.y+.021*fine);
          base*=(.693+.307*weathering)*(1.+.856*chip+closeStone*(.119*rim-.41*joint-.124*smoothstep(.22,.248,motif)));
          base=mix(base,vec3(.925,.667,.304),detail*.93);
          height+=.0024*chip+closeStone*(.0031*rim-.0027*joint-.0023*smoothstep(.18,.22,motif));
          rough=mix(rough,.53,detail);
          metal=.26*detail;
        }else if(vProps.z>1.5&&vProps.z<2.5){
          // The same tilted beds cross neighbouring stones. The finer
          // deposits disappear once the pixel covers a whole seam.
          vec2 bed=vec2(.81*P.x+.59*P.z,P.y+.063*P.z-.029*P.x);
          float crack=noise(bed*vec2(5.17,2.22)+wide*.82);
          float level=bed.y*8.73+1.24*wide+.48*crack+.198*weather;
          float ledge=noise(vec2(bed.x*2.93+wide,level*2.61));
          float footprint=fwidth(level);
          float line=abs(fract(level)-.5);
          float vein=(1.-smoothstep(.019,.094+footprint*.4,line))*(1.-smoothstep(.065,.32,footprint));
          float shelf=smoothstep(.214,.68,ledge*.62+crack*.38);
          float moss=smoothstep(.52,.89,N.y*.36+.55*weather+.26*crack+.13*fine);
          float chip=0.;
          if(vDepth<4.){
            chip=limestoneGrain(P*1.78+.082*wide,N);
            chip*=1.-smoothstep(1.63,4.,vDepth);
          }
          base*=.718+.436*shelf+.207*vein+1.08*chip;
          base*=mix(vec3(1.),vec3(.54,.804,.386),moss);
          height+=.014*crack+.0063*ledge+.00048*chip-.0026*vein;
        }else if(vProps.z>.5&&vProps.z<1.5&&vDepth<4.){
          // Continuous across the rounded shoulders of the pool stones.
          vec2 bed=vec2(P.x+.57*P.z,P.y+.39*P.z);
          float chip=limestoneGrain(P*1.91+.063*wide,N);
          vec2 layer=bed*vec2(6.,23.)+wide+weather*.53;
          float seam=abs(noise(layer)-.5);
          float vein=(1.-smoothstep(.0,.083,seam))*(1.-smoothstep(.08,.44,length(fwidth(layer))));
          float dry=smoothstep(1.026,1.196,P.y+wide*.051);
          float nearStone=1.-smoothstep(1.69,4.,vDepth);
          base*=1.+nearStone*(.172+chip*.875+.139*vein-.47*(1.-dry));
          // Grain is mostly colour. Large height deltas over one texel
          // saturate screen-space slopes and look like square pits.
          height+=nearStone*(.00037*chip-.00084*vein-.0023*scratches-.0012*fine);
        }
        if(P.y<.94){
          if(vProps.z<1.5){
            float ledges=noise(surfaceUV*vec2(7.17,3.2)+wide);
            float strata=noise(surfaceUV*vec2(3.4,25.26)+ledges*.72);
            float crevices=smoothstep(.238,.621,strata*.48+ledges*.52);
            base*=.629+.453*crevices;
            height+=ledges*.036+strata*.011;
          }
          base*=1.-.311*(1.-smoothstep(.093,.291,P.y+fine*.11));
          wet=1.-smoothstep(.11,.49,P.y+.089*wide);
          rough=mix(rough,.284,wet);
        }
      #endif
    }else base*=1.+.09*fine+.079*wide;
    #ifdef GPU
      // Rain gathers in the low parts of the ground. The film around a pool
      // darkens the stone, because light bounces inside it.
      float pool_=0.,film_=0.;
      bool ground=type==6.||type==7.||type==22.||type==23.||type==24.;
      if(wetness>.01&&ground&&faceNormal.y>.8){
        float drains=type==22.?.13:type==7.?.1:type==23.?.07:0.;
        float basin=noise(P.xz*1.31)*.56+noise(P.xz*3.73+11.7)*.27+noise(P.xz*13.1+4.1)*.09+grain.a*.08;
        float level=mix(.97,.535,wetness)+drains;
        // Grooves fill before the raised centers of the stones.
        basin+=height*(type==6.?-4.:4.);
        if(type==6.){
          vec2 delta=P.xz-tidalCenter().xz;
          basin+=.085*(1.-smoothstep(10.,24.,dot(delta,delta)))*wetness;
        }
        pool_=smoothstep(level,level+.05,basin)*smoothstep(.86,.97,faceNormal.y);
        film_=max(pool_,smoothstep(level-.28,level+.02,basin)*(1.-drains*3.));
        height*=1.-pool_;
        base*=mix(1.,type==24.?.63:.69,film_);
        rough=mix(rough,rough*.52,film_*.86);
        rough=mix(rough,.032,pool_);
        wet=max(wet,film_*.71);
      }
    #endif
    N=emboss(P,N,height);
    #ifdef GPU
      if(pool_>.001){
        vec2 swellUV=P.xz*17.+vec2(t*.31,-t*.23);
        vec2 sway=vec2(noise(swellUV)-.5,noise(swellUV+37.3)-.5)*.018;
        if(rain>.01)sway+=raindrops(P.xz*9.)*rain;
        N=normalize(mix(N,vec3(sway.x,1.,sway.y),pool_));
      }
    #endif
    rough=filterRoughness(N,rough);
    facing=sat(dot(N,V));
    float ao=mix(.24,1.,pow(vAccess.x,1.14));
    if(foliage)ao=mix(ao,1.,.415);
    vec3 key=sunKey;
    float sunVisibility=directVisibility(P,faceNormal,vAccess.y);
    sunVisibility*=mix(1.,smoothstep(-.02,.069,key.y),clockSky);
    float sky=.5+.5*N.y;
    float lambert=dot(N,key);
    float rim=pow(1.-facing,3.2);
    vec3 skyLight=mix(vec3(.345,.259,.214),vec3(.644,.747,.86),sky);
    vec3 dayFill=skyLight*ao;
    vec3 daySun=vec3(.928,.717,.463)*(max(lambert,0.)*(.42+.58*ao))*sunVisibility;
    if(leaf)daySun+=vec3(.28,.24,.12)*max(0.,-lambert)*sunVisibility;
    vec3 duskSky=mix(vec3(.059,.046,.091),vec3(.236,.312,.482),sky);
    vec3 back=vec3(.379,.232,.286)*(.21+.79*sunVisibility)*max(0.,lambert);
    vec3 ambient=mix(dayFill+daySun,duskSky*ao+back,night);
    float moonlight=nightfall*(1.-theater);
    ambient=mix(ambient,vec3(.058,.083,.177)*ao*(.69+.91*sky),moonlight);
    float pulse=1.+(.063+.12*playing)*(thump-.4)+.087*(energy-.45);
    float fres=1.+(.037+.119*metal)*rim;
    vec3 bounce=vLocal*pulse*mix(.093,.76,night)*mix(.61,1.,ao)*fres;
    #ifdef THEATER
      float dappling=.516+.67*noise(P.xy*4.13)+.242*noise(P.xy*21.);
      float beam=pow(noise(P.xy*vec2(2.3,1.22)+vec2(-t*.077,.23*P.x)),3.);
      float pool=noise(P.xy*vec2(.71,1.62)+.171*P.z+.069*t);
      bounce*=.622+.279*pool;
      bounce+=vec3(1.14,.549,.086)*beam*.62*night*ao;
      bounce+=vec3(.194,.246,.891)*smoothstep(.37,.92,pool)*.623*night;
      bounce+=vec3(.184,.34,.439)*smoothstep(.48,.931,1.-pool)*.592*night;
      bounce*=mix(vec3(1.),vec3(.658,.797,.781),.642*smoothstep(.046,.91,1.-pool));
      bounce*=vec3(.997,.981,1.019)*dappling;
      bounce*=mix(vec3(1.),vec3(1.12,.792,.716),night*smoothstep(1.711,2.827,2.86-abs(P.x))*.661);
      float central=1.-smoothstep(.417,3.112,abs(P.x));
      float orchard=fan*night*(1.-cue)*theater;
      float green=orchard*(1.-smoothstep(2.66,3.44,P.y))*(1.-smoothstep(2.824,4.81,abs(P.x))*.779);
      bounce=mix(bounce,bounce*vec3(1.21,1.11,.531)+vec3(.326,.196,.012)*beam,orchard*central);
      bounce+=vec3(.01,.82,.177)*green*(.19+pool);
      if(type==12.){
        // Buff plaster and individual limestone blocks share the same raw
        // stone. The cornices and the small ground-floor arcades are paler.
        float lime=.381+.439*(1.-smoothstep(2.167,4.928,P.y));
        base=mix(base,base*vec3(.714,.694,.693)+vec3(.369,.326,.263),lime);
        base*=.983+.192*wide+.089*fine;
      }
      ambient+=vec3(.337,.29,.264)*ao*(1.-night);
      ambient+=vec3(.097,.102,.114)*(1.-night);
      ambient+=vec3(.117,.104,.084)*ao*night*(1.-cue)*theater;
      ambient*=1.-.107*(1.-night)*theater;
      bounce=mix(bounce,vec3(.048,.492,1.097)*(dot(bounce,vec3(.38,.37,.25))+.024),cue);
      ambient+=night*vec3(.036,.022,.047)*sky;
      ambient*=mix(vec3(1.),vec3(.317,.482,.773),cue);
    #endif
    #ifdef SCULPTED
      if(type==10.||type==11.){
        ambient+=vec3(.194,.169,.157)*(.83+.17*sky);
        bounce*=.73;
        float single=1.-smoothstep(.656,.891,abs(P.x-.14));
        float herald=(1.-smoothstep(.471,.72,abs(P.x-2.441)))*(1.-smoothstep(4.049,4.578,P.y));
        float litMask=single+.986*herald;
        vec3 ink=mix(vec3(2.046,.741,.113),vec3(1.42,.787,.32),single);
        ambient*=mix(vec3(1.),vec3(.453,.527,.826),cue*(1.-litMask));
        ambient*=mix(vec3(1.),vec3(.978,.929,.903),single);
        bounce*=mix(vec3(1.),vec3(1.015,.934,.865),(1.-cue)*single);
        bounce+=vec3(.19,.057,.01)*night*max(0.,.47-N.y)*single;
        float stageLight=smoothstep(.201,.8,beam+.537*pool);
        bounce=mix(bounce,ink*(.427+.883*stageLight)*(.861+.413*max(0.,-N.x)),min(1.,cue*litMask));
        bounce+=fan*night*(1.-cue)*single*vec3(.231,.596,.023)*(.029+pool);
        base*=.952+.092*fine+.041*wide;
        if(type==10.)base*=vec3(.962,.992,.991);
      }
    #endif
    // Two offline triangle bounces. Distinguish light re-radiated by the
    // architecture from the unit-response component of the LED screens.
    // Stored amplitudes are square-root encoded. Combine independent terms
    // in energy, then go back to the perceptual space of the artist palette.
    vec3 f0=mix(vec3(type==5.?.052:.038),clamp(base*base,vec3(.029),vec3(.957)),metal);
    #ifdef GPU
      f0=mix(f0,vec3(.021),pool_);
    #endif
    vec3 flood=vec3(0.);
    vec3 keySpec=vec3(0.);
    if(gi>.5 && type!=13. && type!=8.){
      vec3 indirectRGB=indirect.rgb;
      float amount=.284;
      #ifdef THEATER
        amount=.464;
        indirectRGB=mix(indirectRGB,vec3(.199,.569,1.177)*length(indirectRGB)*.603,cue);
      #endif
      vec3 screen=mix(vec3(1.38,.586,.164),vec3(.435,1.084,1.691),cue);
      vec3 wall=screen*indirect.a*mix(.393,1.158,night)*pulse*mix(.871,1.299,fan);
      vec3 incoming=indirectRGB*amount*mix(.811,1.,night);
      #ifndef THEATER
        incoming=tidalReturn(P,incoming,t,phase,night);
      #endif
      bounce*=mix(.877,1.,float(leaf));
      ambient*=mix(.896,.947,night);
      bounce+=sqrt(incoming*incoming+wall*wall);
      if(type==2.||type==5.)bounce*=mix(.871,.416,rt);
    }
    #ifdef THEATER
      // A front-of-house wash travels across the stage with the cue sheet.
      // Only receiver points in its cone cast a visibility ray. The bias is
      // along the geometric normal, never the texture's perturbed normal.
      if(rt>.5 && P.z < -5.09 && P.y>2.23 && type!=13. && type!=1. && !leaf && type!=8.){
        float swing=sin(phase*.128+t*.261);
        vec3 focus=vec3(-2.12+2.17*swing,5.47+.766*cos(phase*.24),-6.79);
        vec3 lamp=vec3(-3.14+2.851*sin(.193*t+.05*phase),6.224+.413*swing,-.927);
        vec3 toLight=lamp-P;
        float distanceToLamp=length(toLight);
        vec3 L=toLight/distanceToLamp;
        float along=dot(L,normalize(lamp-focus));
        float cone=smoothstep(.739,.989,along);
        cone=max(cone,.664*smoothstep(.847,.971,dot(L,normalize(lamp-vec3(3.91,3.69,-6.831)))));
        float nl=max(dot(N,L),0.);
        float projected=cone*nl*smoothstep(.21,.66,dot(faceNormal,L));
        if(projected>.023){
          vec3 origin=P+faceNormal*(1.69/rtOrigin.w);
          vec3 hit=sceneRay(origin,L,distanceToLamp,true);
          float exposure=smoothstep(.0,.97,hit.z)*projected;
          vec3 warm=mix(vec3(.962,.689,.544),vec3(1.174,.469,.728),smoothstep(-1.88,4.044,P.x));
          vec3 ink=mix(warm,vec3(.181,.773,1.54),cue);
          if(type==10.)ink=mix(vec3(1.089,.923,.767),vec3(1.,.537,.229),cue);
          vec3 keyColor=mix(vec3(1.,.948,.865)*.203,ink*(.396+.146*thump),night);
          flood=keyColor*exposure;
          keySpec=ggx(N,V,L,f0,rough)*keyColor*keyColor*exposure*1.454;
        }
        ambient*=mix(1.,.827+.159*ao,cone);
        bounce*=1.-.204*cone;
      }
    #endif
    #ifdef THEATER
      // Deep creases retain their cool skylight. Suppress the old broad
      // practical-light fill in the lower arcades now receiving bounce.
      float lower=1.-smoothstep(2.96,4.72,P.y);
      float hot=smoothstep(.59,1.67,length(vLocal));
      bounce*=1.-.304*lower*hot;
      if(type==12.||type==7.){
        float darkening=.734+.271*smoothstep(.22,.96,ao);
        ambient*=darkening;
        bounce*=mix(.729,.963,ao);
        flood*=.716;
        base*=vec3(.913,.923,.88);
      }
    #endif
    #ifdef SCULPTED
      if(type==10.||type==11.){
        float cavities=smoothstep(.17,.587,base.r);
        base*=mix(.633,1.,cavities)*(.684+.313*ao);
        if(type==10.){
          base*=mix(vec3(.873,.977,1.033),vec3(.983,.985,.956),night);
          bounce+=vec3(.318,.043,.008)*night*(1.-cue)*max(0.,N.x-N.y*.58);
        }
      }
    #endif
    // Direct, ambient and stage contributions are independent. Retain a
    // broad fill for the baked, artist-calibrated rig and use microfacet
    // response for the sun, moving front-of-house wash and sky.
    float sunset=night*max(theater,.482*clockSky)*(1.-cue);
    float lowSun=sat(dot(N,sunsetSun));
    float lowVisibility=sunVisibility;
    #ifdef THEATER
      if(sunset>.01&&lowSun>.01&&rt>.5&&type!=13.&&P.y>2.46){
        vec3 biased=P+faceNormal*(1.63/rtOrigin.w);
        lowVisibility=sceneRay(biased,sunsetSun,9.,true).z;
      }
    #endif
    vec3 amber=vec3(1.,.489,.189)*sunset*lowVisibility;
    ambient+=amber*lowSun*.83;
    vec3 skySpec=ggx(N,V,key,f0,rough)*sunVisibility*vec3(2.11,1.51,.939)*(1.-night);
    if(moonlight>.001){
      vec3 cool=vec3(.209,.348,.613)*moonlight*ao;
      ambient+=sat(dot(N,moonDirection))*cool*.7;
      skySpec+=ggx(N,V,moonDirection,f0,rough)*cool*.327;
    }
    if(sunset>.01)skySpec+=ggx(N,V,sunsetSun,f0,rough)*amber*2.04;
    if(foliage)ambient+=vec3(.109+.118*sky);
    if(leaf){
      float backlit=sat(dot(V,-key));
      vec3 scatter=vec3(.512,.68,.194)*pow(backlit,3.)*(1.-night);
      ambient+=scatter*(.19+.81*ao)*(.33+.67*max(-lambert,0.));
      ambient+=vec3(.62,.387,.096)*sunset*sat(-dot(N,sunsetSun));
    }
    #ifndef THEATER
      if(type==6.&&faceNormal.y>.8)flood+=tidalFloor(P,ao,t,phase,night);
    #endif
    vec3 direct=bounce+flood;
    vec3 irradiance=ambient*ambient+direct*direct+1.26*ambient*direct;
    vec3 energyRGB=base*base*irradiance*(1.-.78*metal);
    // A film bridges the pores. Keep their relief in the stone lighting,
    // but steer the reflected image with the slower slope of the water.
    vec3 coat=N;
    if(type==2.&&vProps.z>2.5){
      // A turned brass collar follows the cylinder. Subpixel tool marks
      // broaden its highlight without splitting the reflection into dots.
      coat=normalize(mix(faceNormal,N,.045));
    }else if(type==6.&&faceNormal.y>.8){
      vec2 slope=(texture2D(noiseMap,P.xz*vec2(.043,.067)).rg-.5)*.024;
      coat=normalize(faceNormal+vec3(slope.x,0.,slope.y));
      #ifdef GPU
        coat=normalize(mix(coat,N,pool_));
      #endif
    }
    vec3 r=reflect(-V,coat);
    vec3 F=fresnelSchlick(f0,dot(coat,V));
    vec3 col=sqrt(max(vec3(0.),energyRGB+keySpec+skySpec));
    if(leaf&&type!=17.)col*=mix(vec3(1.),vec3(.679,.768,.946),night)*(1.-.737*cue*theater);
    col+=bounce*(.061+metal*.087+rim*.037);
    #ifdef GPU
      // How much of the traced reflection each surface takes, see gpu/rays.js.
      float mirror=type==2.||type==5.?1.:type==27.||type==25.?.9:max(film_,wet*wet)*.93;
      mirror=max(mirror,smoothstep(.62,.31,rough)*.8)*mix(.42,1.,ao);
      if(leaf||type==13.||type==8.)mirror=0.;
    #endif
    if(type==2.||type==5.){
        #ifdef GPU
        vec3 reflected=vec3(0.);
        #else
        vec3 reflected=reflectedLight(P,faceNormal,r,rough,18.,type==2.&&vProps.z>2.5);
        #endif
        vec3 layer=reflected*sqrt(F)*mix(.691,1.13,ao);
        if(type==5.){
          vec3 d=refract(-V,N,.677);
          vec3 transmitted=environment(d,.42);
          if(rt>.5){
            vec3 entry=P-faceNormal*(1.73/rtOrigin.w);
            vec3 backRay=sceneRay(entry,d,10.,false);
            transmitted=glossyLight(backRay,entry,d,transmitted);
          }
          vec3 absorption=exp(-(1.-vBase)*1.76/max(.38,facing));
          transmitted*=absorption*sqrt(1.-F);
          col=col*.84+sqrt(transmitted*transmitted*.53+layer*layer*1.34);
          #ifndef THEATER
            // Tidal's clear ellipsoid sits on a lacquered disk. Intersect
            // the refracted ray with the actual backing plane instead of
            // picking up the voxelized rear of the crystal as a reflection.
            vec3 axis=tidalAxis();
            vec3 rel=P-tidalCenter();
            if(dot(rel,rel)<.647){
              vec3 core=tidalPearl(rel,d,facing,t,phase,thump);
              float F=.141+.859*pow(1.-facing,5.);
              // Trace the DJ, control surface and light bars at full mesh
              // resolution. The far field takes over beyond the stage.
              #ifndef GPU
              vec4 detail=vec4(0.);
              if(rt>.5)detail=meshRay(int(glassRoots.y),P+N*.002,r,5.);
              if(detail.w>.0)reflected=detail.rgb;
              else if(rt>.5&&dot(r,axis)>.0){
                float gap=clamp((P.y-1.31)/max(.01,-r.y),.32,2.59);
                vec3 start=P+r*gap;
                vec3 farHit=sceneRay(start,r,23.,false);
                reflected=glossyLight(farHit,start,r,raySky(r));
              }
              #endif
              col=core*(1.-F)+reflected*sqrt(F)*.69+keySpec;
              col+=vec3(.167,.525,.697)*pow(clamp(dot(N,normalize(vec3(.13,.71,.68))),.0,1.),21.);
            }
          #endif
        }else{
          col=sqrt(col*col+layer*layer*(1.27-.591*rough));
          col+=base*bounce*.187;
        }
    }else if(wet>.08){
      float coverage=wet*wet*(1.-rough)*ao;
      #ifdef GPU
      col*=1.-.22*coverage;
      #else
      vec3 reflected=reflectedLight(P,faceNormal,r,rough,8.,type==6.);
      col=mix(col,col*.78+reflected*sqrt(F)*1.33,coverage);
      #endif
    }else{
      vec3 skyEdge=mix(vec3(.914,.917,1.),vec3(.263,.359,.648)+bounce*.26,night);
      col+=skyEdge*ao*rim*(.043+.143*(1.-rough));
    }
    if(type==24.){
      float glimmer=pow(sat(dot(N,normalize(V+normalize(vec3(-P.x,3.,-7.6-P.z))))),36.);
      vec3 spill=mix(vec3(.946,.64,.358),vec3(.147,.571,1.),cue);
      col+=spill*ao*(.047+.075*wet+wet*glimmer*(.52+.23*thump))*(.46+night*.54);
    }
    if(type==20.){
      float core=sat((base.y-.227)*1.89);
      col=mix(vec3(.256,.012,.059),vec3(.973,.199,.43),core);
      col=mix(col,vec3(1.,.666,.056),smoothstep(.637,.924,core));
      col*=.757+.447*sky+.181*wide+.119*fine;
      float petalFold=sin(P.x*77.+P.y*47.+sin(P.y*27.+2.13*wide)*2.);
      col*=.876+.113*petalFold+.171*abs(dot(N,key));
      col+=bounce*.147;
    }else if(type==14.||type==15.){
      col=base*mix(vec3(.64,.756,.956),vec3(.954,.932,.976),sky)*(.801+.267*facing);
      float silk=sin(P.x*71.+P.y*33.+cos(P.z*19.+P.y*14.)*2.+phase*.75);
      float folds=cos(P.z*21.+P.y*37.+P.x*13.+1.72*sin(P.x*6.1+t*.52));
      float fiber=pow(1.-abs(dot(N,V)),3.);
      col*=.969+.143*folds+.067*silk+.116*wide;
      if(type==15.){
        col*=.767+.168*sky;
        col+=base*vec3(.671,.622,.843)*fiber+vec3(.106,.061,.133)*pow(abs(silk),5.);
      }else{
        col*=1.11;
        col+=vec3(.163,.17,.218)*facing;
      }
      col+=bounce*.14;
    }else if(type==13.){
      col=portal(vProps.yz/255.,P);
    }else if(type==8.){
      if(P.x>10.&&abs(P.z)<2.6)col=tidalBlade(P,vBase,vProps.z,t,phase,thump);
      else col=display(P,vProps.z,vBase);
      col*=mix(.657,.918,night);
    }else if(bulb>.0){
      float strength=vProps.z==0.?1.:abs(vProps.z-1.)<.5?.84+thump*.33:.77+.275*cos(phase*1.48+P.x*2.1+P.y+P.z);
      col+=vBase*bulb*strength*mix(.16,.766,night);
    }
    float aeration=0.;
    if(type==9.){
      bool jet=vProps.z>.5;
      vec2 v=impactDelta(P.xz);
      float d=length(v),q=length(vec2(abs(P.x)-5.033,P.z+.67)*vec2(1.,.92));
      if(jet){
        // Concentric ripples and foam around the eighteen points at
        // which the streams meet the lower pool.
        v=P.xz-vec2(0.,4.291);
        float az=atan(v.x,v.y)*2.864789;
        float sector=(fract(az+.5)-.5)*.349066;
        d=length(vec2(.937*cos(sector)-length(v),.937*sin(sector)));
        q=length(v);
      }
      float shimmer=noise(tex*vec2(5.,22.)+t*vec2(.36,-.69));
      float radius=d*mix(32.,115.,vProps.z)+shimmer*.86;
      if(!jet)radius+=3.76*wide+2.37*weather;
      float rings=cos(radius-t*6.31)*(1.-smoothstep(1.25,3.38,fwidth(radius)));
      vec3 water=mix(vec3(.061,.384,.516),vec3(.016,.174,.241),night);
      float glisten=.163+.329*shimmer+.12*rings/(1.+d*d);
      glisten+=max(0.,shimmer-.618)*1.04+wide*.217;
      col=water*.69+vBase*glisten*(1.-.52*smoothstep(.49,1.23,q))+.244*bounce;
      col+=vec3(.329,.821,.941)*(1.-smoothstep(.16,1.31,d))*(.48+shimmer*.26);
      col+=pow(max(0.,shimmer),9.)*vec3(.816,.932,.998)*.551;
      vec2 slope=vec2(shimmer-.5,rings*.46);
      if(!jet){
        // Waves leave the whole impact line. Fine bubbles break up the
        // leading edge and drift farther out than the dense white water.
        vec2 eddy=texture2D(noiseMap,(P.xz*vec2(41.,56.)+vec2(t*.59,-t*4.1))/256.).rg;
        float churn=shimmer*.39+eddy.x*.33+weather*.28;
        float distanceOut=d+.318*(churn-.5)+.049*(eddy.y-.5);
        float fringe=smoothstep(.51,.81,churn+.14*rings);
        aeration=(1.-smoothstep(.06,.31,distanceOut))*(.69+.31*eddy.y);
        aeration+=fringe*.56*(1.-smoothstep(.22,.83,d))*(1.-aeration);
        float lapping=smoothstep(1.18,1.33,q+.067*(shimmer-.5));
        aeration+=lapping*(.13+.27*fringe);
        slope.x+=.32*(eddy.y-.5);
        slope.y=.54*slope.y*sign(v.y)+.33*(eddy.x-.5);
        col*=vec3(.799,.81,.774)*(1.-.34*lapping);
      }
      if(rt>.5){
        vec3 ripple=normalize(N+vec3(slope.x,0.,slope.y)*.223);
        coat=ripple;
        #ifndef GPU
        vec3 reflected=reflectScene(P,faceNormal,reflect(-V,ripple));
        float weight=.192+.583*pow(1.-facing,4.);
        col=mix(col,reflected,weight*(jet?1.:.688));
        #endif
      }
      if(jet){
        float white=(1.-smoothstep(.023,.136,d))*(.233+.653*shimmer+.115*rings);
        col+=vec3(.687,.89,1.)*white;
      }else{
        vec3 foam=mix(vec3(.873,.949,.981),vec3(.514,.777,.882),night);
        col=mix(col,foam*(.86+.32*shimmer),aeration);
      }
    }
    #ifdef THEATER
      col+=vec3(.962,.593,.172)*max(0.,wide-.249)*.216;
      col=mix(col,vec3(.29,.612,.933)*dot(col,vec3(.447,.367,.186)),cue*.798*smoothstep(2.849,4.,P.y)*(1.-step(.5,abs(type-20.))));
      float face=step(9.5,type)*(1.-step(11.5,type));
      float shaded=1.-max(face,step(12.5,type));
      col=col*(1.032+.055*theater)-vec3(.057,.049,.028)*night;
      col*=1.-shaded*theater*night*(.061+.119*(1.-ao));
      col+=vec3(.042,.014,.011)*shaded*theater*night*(1.-cue);
      if(type==12.){
        float high=smoothstep(6.14,7.813,P.y);
        col*=mix(vec3(1.),vec3(.921,.958,.946),high*night*(1.-cue));
      }
      col*=1.-.251*(1.-night)*face;
      if(leaf)col*=mix(vec3(.656,.604,.65),vec3(.767,.836,.891),night);
      if(type==0.||type==2.){
        float darkSteel=1.-smoothstep(.117,.267,max(max(base.x,base.y),base.z));
        col*=mix(vec3(1.),vec3(.514,.55,.59),darkSteel);
        vec3 steelSky=mix(vec3(.116,.152,.182),vec3(.049,.054,.084),night);
        float grille=1.-smoothstep(.063,.081,length(vBase));
        float edge=pow(1.-facing,2.)*.597+.355*sky;
        col+=steelSky*darkSteel*(edge+.301*lambert*lambert+.076+.083*fine)*mix(.948,.338,grille);
        col+=vec3(.041,.032,.021)*darkSteel*grille*(.9+.6*fine)*(1.-night);
      }
      col*=1.-.198*(1.-night)*theater*shaded*(1.-sunVisibility);
      if(type==10.)col=mix(col,col*vec3(.941,.962,.963),1.-cue);
      if(type==11.)col*=1.-.084*(1.-night);
      if(type==12.){
        float window=1.-smoothstep(.416,.731,P.y-2.4);
        col+=vec3(.094,.091,.083)*(1.-night)*window;
        col+=vec3(.326,.117,.014)*window*night*(1.-cue)*theater*(.251+pool*.581);
      }
      if(shaded>.5){
        float blotch=smoothstep(.38,.79,noise(P.xy*vec2(1.723,.704)+vec2(.34*P.z,.741)));
        col*=mix(vec3(1.),vec3(.557,.666,.671),theater*night*blotch*(1.-.542*cue));
      }
      col+=vec3(.954,.518,.25)*max(0.,1.-night)*.036;
      // Retain the deliberately coloured uplights between the amber screens.
      float violet=(1.-smoothstep(.0,.935,abs(abs(P.x)-2.278)))*smoothstep(2.47,3.67,P.y);
      violet+=.692*(1.-smoothstep(.05,.817,abs(P.x+3.81)))*smoothstep(2.33,3.15,P.y);
      float aqua=smoothstep(3.61,4.781,P.x)*(1.-smoothstep(3.379,5.75,P.y));
      float coneSpot=pow(clamp(.611+.639*sin(P.x*6.7+P.z+sin(P.y*.91+phase*.17)),.0,1.),2.);
      vec3 localGel=vec3(.526,.024,1.17)*violet+vec3(.051,1.,.716)*aqua;
      float lit=night*(1.-cue)*theater*(.129+.698*coneSpot)*(.56+.527*thump);
      if(type==7.||type==11.||type==12.)col+=localGel*lit*(.216+.777*ao)*base;
      if(type==10.||type==11.){
        // Microstructure and cool shadow in the recesses of the ceramic.
        col*=.918+.125*smoothstep(.431,.891,ao);
        col+=vec3(.132,.079,.044)*max(0.,dot(N,normalize(vec3(-.9,.3,.4))))*(.32+.68*sunVisibility);
      }
      // Light scatter around the sun is visible over near edges on the
      // brighter left side of the audience camera.
      float air=pow(max(0.,dot(V,normalize(vec3(.443,-.369,.817)))),61.);
      col=mix(col,vec3(1.013,.899,.764),air*(1.-night)*theater*.426*smoothstep(2.8,7.3,vDepth));
    #endif
    if(type==27.&&waterGap<.055){
      float froth=noise(P.xz*28.+t*.673);
      float film=1.-smoothstep(.001,.004+.0084*froth,waterGap);
      col*=.734+.266*smoothstep(.0,.036,waterGap);
      col=mix(col,mix(vec3(.67,.871,.923),vec3(.118,.229,.365),night),film*(.23+.64*froth));
    }
    if(type==28.){
      float glow=.24+.383*sat(dot(-N,key))*(1.-night);
      col=sqrt(col*col+base*base*glow*glow);
    }
    if(bulb<.1&&type!=13.){
      col*=bodyShade(P,sunVisibility);
      if(type==6.||type==22.)col*=baseShade(P);
      if(castStep.z>.9)col*=1.-nearbyShadow(P,N)*mix(.273*sunVisibility,.176,night);
    }
    #ifdef GPU
      float unused_;
      gNormal=coat;gRoughness=rough;gSpecular=f0;gClass=leaf?3.:1.;
      // An LED has its own emission even during the dark part of a
      // wave. Mark it unlit so stochastic contact shadows cannot speckle it.
      if(type==8.)gClass=0.;
      if(type==9.){
        gRoughness=.05+.34*aeration;gSpecular=vec3(.024);gClass=2.;mirror=1.-aeration;
      }
      gReflect=mirror*(1.-airAmount(vDepth,P.y,unused_));
    #endif
    col=finish(atmosphere(stageLight(col,P),vDepth,P.y));
    gl_FragColor=vec4(col,1.);
  }`;
export const sceneMaterial=(uniforms,defines={})=>new T.ShaderMaterial({
  defines:castDefines(uniforms,defines),uniforms,vertexShader:worldVertex,fragmentShader:worldFragment,side:T.DoubleSide
});

// In Lite on software renderers, draw distant scenery from its irradiance
// and visibility buffers while the camera travels. Keep the same world
// positions, shadows and film response as the full material. The ground,
// screens, foreground sculptures and water retain their own live shaders.
export function distantMaterial(uniforms){
  return new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:worldVertex,
    fragmentShader:head+vegetationMask+`
      uniform sampler2D botanical,limestone;
      uniform float gi;
      varying vec3 vWorld,vNormal,vBase,vProps,vLocal;
      varying vec2 vAccess;
      varying vec4 indirect;
      varying float vDepth;
      void main(){
        if(vWorld.y<0.)discard;
        vec3 base=vBase;
        vec3 N=normalize(vNormal)*(gl_FrontFacing?1.:-1.);
        float kind=floor(vProps.x+.5);
        if(kind>=16.&&kind<=19.||kind==21.)clearPlants(vWorld,vDepth,kind!=21.);
        float sky=.5+.5*N.y;
        float sun=max(0.,dot(N,sunKey))*vAccess.y;
        float ao=.213+.787*vAccess.x;
        vec3 noon=vec3(.363,.298,.233)+sky*vec3(.303,.451,.623)+vec3(.91,.696,.451)*sun;
        vec3 dusk=vec3(.067,.054,.114)+sky*vec3(.19,.26,.394)+vec3(.371,.219,.273)*sun;
        dusk=mix(dusk,vec3(.068,.091,.193)*(.69+.91*sky)+vec3(.153,.242,.419)*sat(dot(N,moonDirection)),nightfall);
        vec3 led=mix(vec3(1.217,.522,.17),vec3(.294,.796,1.28),cue);
        vec3 spill=vLocal*mix(.096,.694,night)*(.91+.19*thump);
        spill+=gi*(indirect.rgb*.259+led*indirect.a*mix(.393,.991,night));
        vec3 light=mix(noon,dusk,night)*ao+spill;
        if(kind>=16.&&kind<=19.){
          vec2 s=vProps.yz/255.;
          vec2 uv=kind==16.?vec2(.003,.57)+s*vec2(.489,.428):
            kind==17.?vec2(.505,.571)+s*vec2(.492,.427):
            kind==18.?vec2(.007,.007)+s*vec2(.486,.558):vec2(.504,.004)+s*vec2(.491,.557);
          vec4 leaf=texture2D(botanical,uv);
          if(leaf.a<.431)discard;
          base*=leaf.rgb*vec3(.918,.987,1.279);
          light+=.107+.164*sky;
        }else if(kind==2.||kind==5.){
          float edge=1.-sat(dot(N,normalize(cameraPosition-vWorld)));
          light+=vec3(.21,.25,.367)*(.62+edge*edge)*(.74+.55*sky);
        }else if(kind==12.)base*=texture2D(limestone,vWorld.xy*1.4).rgb*1.172;
        if(kind<8.)light+=vProps.y*mix(.0032,.0153,night);
        vec3 col=base*light+spill*.087;
        #ifdef GPU
          gNormal=N;gRoughness=.85;gSpecular=vec3(.04);gClass=kind>=16.&&kind<=19.?3.:1.;gReflect=0.;
        #endif
        gl_FragColor=vec4(finish(atmosphere(stageLight(col,vWorld),vDepth,vWorld.y)),1.);
      }`
  });
}

function additive(uniforms,vertexShader,fragmentShader){
  return new T.ShaderMaterial({uniforms,vertexShader:head+vertexShader,fragmentShader:head+fragmentShader,
    depthWrite:false,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true});
}
export function glints(list,uniforms){
  const geo=new T.BufferGeometry();
  const arr=new T.InterleavedBuffer(new Float32Array(list.flat()),9);
  for(const [i,name] of ['position','rgb','settings'].entries())
    geo.setAttribute(name,new T.InterleavedBufferAttribute(arr,3,i*3));
  const mat=additive(uniforms,`
    attribute vec3 rgb,settings;
    varying vec3 tint;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      float scale=pixels/max(.1,-p.z);
      float size=settings.x*scale;
      float pulse=settings.z==1.?.63+.57*thump:settings.z==2.?.74+.26*cos(phase*1.48+position.x*2.1+position.y+position.z):1.;
      tint=rgb*settings.y*mix(.225,.889,night)*pulse*min(1.,size*.41);
      if(position.z<-5.604&&position.y<3.279&&position.y>2.44){
        tint=mix(tint,vec3(.467,1.,.28)*length(tint)*1.549,fan*theater*night*(1.-cue)*(1.-smoothstep(2.79,5.87,abs(position.x))));
      }
      tint=stageLight(tint,position);
      tint*=1.-sat(haze)*.853*smoothstep(viewDepth*1.078,viewDepth*1.667,-p.z);
      p.z+=min(.062,settings.x*.11);
      gl_Position=projectionMatrix*p;
      gl_PointSize=clamp(size,1.,426.);
    }`,`
    varying vec3 tint;
    void main(){
      vec2 q=gl_PointCoord*2.-1.;
      float d=length(q);
      float a=exp(-d*d*68.)*.464+exp(-d*d*10.)*.157+exp(-d*d*4.)*.069;
      a+=.473*exp(-d*37.)+.3*exp(-abs(q.y)*121.-abs(q.x)*6.);
      gl_FragColor=vec4(tint*a,1.);
    }`);
  const mesh=new T.Points(geo,mat);mesh.frustumCulled=false;mesh.renderOrder=8;
  return mesh;
}
