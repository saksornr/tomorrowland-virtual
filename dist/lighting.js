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
export function worldUniforms(){
  return {
    ...rayUniforms(),
    hdr:{value:0},fan:{value:0},theater:{value:0},t:{value:0},night:{value:1},beat:{value:0},thump:{value:.28},energy:{value:.46},
    phase:{value:0},track:{value:-1},playing:{value:0},motion:{value:1},
    pixels:{value:1},viewDepth:{value:1},mapView:{value:1},
    cue:{value:0},haze:{value:0},noiseMap:{value:noiseTexture()},fx:{value:1}
  };
}
export const head=`
  uniform float hdr,fan,theater,cue,t,night,beat,thump,energy,phase,track,playing,motion,pixels,viewDepth,mapView,haze,fx;
  uniform sampler2D noiseMap;
  float sat(float x){return clamp(x,0.,1.);}
  float hash(vec2 p){
    vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise(vec2 uv){return texture2D(noiseMap,(uv+.5)/256.).x;}
  vec3 finish(vec3 col){
    col=max(col,vec3(0.));
    if(hdr>.5)return min(col,vec3(2.93));
    vec3 off=max(col-.77,vec3(0.));
    return min(col,vec3(.77))+.23*(1.-exp(-off*4.35));
  }
  vec3 atmosphere(vec3 color,float depth){
    float d=max(depth-viewDepth*.55-1.,0.);
    float f=(1.-exp(-d*d*.000146))*.55;
    f+=haze*smoothstep(viewDepth*1.117,viewDepth*1.91,depth)*.592;
    return mix(color,mix(vec3(.85,.84,.79),vec3(.143,.146,.303),night),sat(f));
  }
`;
const worldVertex=head+`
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
    vec4 world=modelMatrix*vec4(position,1.);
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
const worldFragment=head+rayShader+triangleShader+`
  uniform sampler2D limestone,visions,botanical;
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
  const vec3 key=vec3(-.6106,.6191,-.4939);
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
    #ifndef THEATER
      // Shore meshes extend under the surface. The water shader fills
      // in at the actual waterline, even near the outside of the headland.
      if(P.y<0.)discard;
    #endif
    float facing=max(dot(N,V),0.);
    float type=floor(vProps.x+.5);
    vec3 base=vBase;
    vec3 faceNormal=N;
    vec2 tex=P.xz+P.y*vec2(.35,1.31);
    vec2 surfaceUV=abs(N.y)>.68?P.xz:vec2(P.x*.83+P.z*.58,P.y);
    vec4 grain=texture2D(noiseMap,tex*.17);
    float fine=grain.x-.5,wide=noise(tex*1.42)-.5;
    float rough=.83,fresnel=.0,specTint=.0;
    float bulb=type<10.?vProps.y*.02:0.;
    if(type==12.){
      vec2 blocks=surfaceUV*vec2(1.393,1.211);
      blocks+=vec2(wide,fine)*.003;
      vec3 tiles=texture2D(limestone,blocks,-.43).rgb;
      #ifdef THEATER
        vec3 T=abs(N.y)>.68?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),N));
        vec3 B=cross(N,T);
        float gx=texture2D(limestone,blocks+vec2(.003,0.)).r-texture2D(limestone,blocks-vec2(.003,0.)).r;
        float gy=texture2D(limestone,blocks+vec2(0.,.003)).r-texture2D(limestone,blocks-vec2(0.,.003)).r;
        N=normalize(N-(T*gx+B*gy)*.977);
        base*=vec3(.93,.914,.864)*(.79+.422*smoothstep(.376,.86,tiles.r));
      #endif
      base*=pow(tiles,vec3(.94))*vec3(1.156,1.19,1.259);
      base*=.944+.228*wide+.157*fine;
    }
    #ifdef SCULPTED
      if(type==10.||type==11.){
        vec4 albedo=type==10.?texture2D(ceramic,maskUV):texture2D(statues,maskUV);
        base=mix(base,albedo.rgb*vec3(1.048,1.056,1.094),smoothstep(.14,.7,albedo.a));
        rough=.675;fresnel=.039;
      }
    #endif
    bool foliage=type>=16.&&type<=19.;
    bool leaf=type==3.||foliage;
    if((foliage||type==21.)&&haze>.42&&vDepth<viewDepth*.846){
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
      N=normalize(N+vec3(.019,.471,.03));
    }
    if(type==2.){
      base*=1.+.115*fine+.11*wide;
      rough=.33;fresnel=.28;specTint=.81;
    }else if(leaf){
      base*=1.+.39*wide+.28*fine;
      rough=.62;fresnel=.09;
    }else if(type==4.||type==21.){
      float w=noise(surfaceUV*vec2(6.,97.)+vec2(0.,wide*2.3));
      base*=.828+.29*w+.14*fine;
      rough=.7;
    }else if(type==5.){
      vec3 r=reflect(-V,N);
      float curve=noise(P.xy*vec2(1.9,2.63)+.25*P.z);
      float shine=.5+.5*cos(8.*r.y-1.73*r.z+sin(r.x*4.)*2.+.77*curve);
      float band=abs(sin(3.*r.x+6.4*r.y+2.*r.z+curve*.77));
      float prism=pow(max(0.,1.-band),7.);
      float caustic=smoothstep(.582,.933,noise(r.xy*6.+curve+P.yy*.887+r.z*8.17));
      base=base*(.373+.597*shine+.197*curve)+vec3(.071,.073,.12)*shine;
      base+=vec3(.484,.659,.733)*prism*.617+vec3(.118,.159,.257)*caustic;
      base*=.847+.142*wide+.073*fine;
      base=mix(base,vBase*(.419+.114*curve),rt*.772);
      rough=.2;fresnel=.34;specTint=.6;
    }else if(type==6.){
      vec2 tile=surfaceUV*vec2(4.,6.);
      tile.x+=mod(floor(tile.y),2.)*.5;
      float edge=slab(tile);
      base*=.88+.19*hash(floor(tile))+.21*fine+.21*wide-.29*edge;
      rough=.49;fresnel=.11;
    }else if(type==7.){
      base*=.97+.32*wide+.26*fine+.16*(noise(tex*6.)-.5);
      rough=.94;
      #ifndef THEATER
        if(P.y<.94){
          float ledges=noise(surfaceUV*vec2(7.17,3.2)+wide);
          float strata=noise(surfaceUV*vec2(3.4,25.26)+ledges*.72);
          float crevices=smoothstep(.238,.621,strata*.48+ledges*.52);
          base*=.629+.453*crevices;
          base*=1.-.311*(1.-smoothstep(.093,.291,P.y+fine*.11));
          N=normalize(N+vec3(ledges-.5,strata-.5,wide)*.453);
        }
      #endif
    }else base*=1.+.09*fine+.079*wide;
    float ao=mix(.24,1.,pow(vAccess.x,1.14));
    if(foliage)ao=mix(ao,1.,.415);
    float sunVisibility=vAccess.y;
    float sky=.5+.5*N.y;
    float lambert=dot(N,key);
    float rim=pow(1.-facing,3.2);
    vec3 skyLight=mix(vec3(.345,.259,.214),vec3(.644,.747,.86),sky);
    vec3 dayFill=skyLight*ao;
    vec3 daySun=vec3(.74,.544,.334)*(max(lambert,0.)*(.42+.58*ao))*sunVisibility;
    if(leaf)daySun+=vec3(.28,.24,.12)*max(0.,-lambert)*sunVisibility;
    vec3 duskSky=mix(vec3(.092,.062,.144),vec3(.27,.343,.547),sky);
    vec3 back=vec3(.379,.232,.286)*(.21+.79*sunVisibility)*max(0.,lambert);
    vec3 ambient=mix(dayFill+daySun,duskSky*ao+back,night);
    float pulse=1.+(.063+.12*playing)*(thump-.4)+.087*(energy-.45);
    float fres=1.+fresnel*.5*rim;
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
          vec3 halfDir=normalize(L+V);
          float h=max(dot(N,halfDir),0.);
          keySpec=keyColor*pow(h,mix(114.,9.,rough))*exposure*(1.09-rough);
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
    vec3 col=base*(ambient+bounce+flood)+keySpec;
    if(foliage)col+=base*(.184+.147*sky);
    if(leaf&&type!=17.)col*=mix(vec3(1.),vec3(.633,.788,1.103),night)*(1.-.737*cue*theater);
    col+=bounce*(.078+fresnel*.17+rim*.041);
    vec3 H=normalize(V+key);
    float spec=pow(max(dot(N,H),0.),mix(85.,6.,rough));
    col+=mix(vec3(.9,.86,.68),base,specTint)*spec*(1.-rough)*(.54+.53*sunVisibility)*(1.-night*.58);
    col+=rim*(.078+fresnel)*mix(vec3(1.,.88,.7),vec3(.44,.56,1.)+bounce*.44,night)*ao;
    if(type==2.||type==5.){
      vec3 r=reflect(-V,N);
      float gleam=max(0.,1.-abs(r.y-.25)*2.1);
      if(rt>.5){
        // Rough brass takes the tint of its conductor. Faceted glass keeps
        // white reflections, with tinted transmission from the back face.
        vec3 reflected=reflectScene(P,faceNormal,r);
        vec3 f0=type==5.?vec3(.117):clamp(base*base*.819+.075,vec3(.05),vec3(.91));
        vec3 F=f0+(1.-f0)*pow(1.-facing,5.);
        vec3 layer=reflected*sqrt(F)*mix(.782,1.1,ao);
        if(type==5.){
          vec3 d=refract(-V,N,.677);
          vec3 entry=P-faceNormal*(1.73/rtOrigin.w);
          vec3 backRay=sceneRay(entry,d,10.,false);
          vec3 transmitted=glossyLight(backRay,entry,d,raySky(d))*mix(vec3(.134),vBase,.623);
          col=col*.604+transmitted*.55+layer*.947;
          #ifndef THEATER
            // Tidal's clear ellipsoid sits on a lacquered disk. Intersect
            // the refracted ray with the actual backing plane instead of
            // picking up the voxelized rear of the crystal as a reflection.
            vec3 axis=vec3(sin(-.34),0.,cos(-.34));
            vec3 lensOrigin=vec3(13.35,2.532,-.05)+axis*.40;
            vec3 rel=P-lensOrigin;
            if(dot(rel,rel)<.647){
              float path=clamp((dot(rel,axis)+.16)/max(.18,-dot(d,axis)),.0,1.4);
              vec3 inside=rel+d*path;
              vec2 uv=vec2(dot(inside,vec3(axis.z,0.,-axis.x)),inside.y);
              float caustics=.5+.5*sin(length(uv)*18.+3.4*noise(uv*7.1+t*.321)+phase*.51);
              float central=exp(-dot(uv,uv)*8.);
              vec3 core=mix(vec3(.044,.323,.473),vec3(.066,.784,.889),caustics*central);
              core+=vec3(.126,.767,.994)*pow(1.-facing,2.)*.63;
              core*=exp(-vec3(1.35,.443,.22)*path);
              float F=.141+.859*pow(1.-facing,5.);
              // Trace the DJ, control surface and light bars at full mesh
              // resolution. The far field takes over beyond the stage.
              vec4 detail=meshRay(int(glassRoots.y),P+N*.002,r,5.);
              if(detail.w>.0)reflected=detail.rgb;
              else if(dot(r,axis)>.0){
                float gap=clamp((P.y-1.31)/max(.01,-r.y),.32,2.59);
                vec3 start=P+r*gap;
                vec3 farHit=sceneRay(start,r,23.,false);
                reflected=glossyLight(farHit,start,r,raySky(r));
              }
              col=core*(1.-F)+reflected*sqrt(F)*1.12+keySpec;
              col+=vec3(.167,.525,.697)*pow(clamp(dot(N,normalize(vec3(.13,.71,.68))),.0,1.),21.);
            }
          #endif
        }else{
          col=mix(col,col*.471,clamp(length(base)*.601,0.,1.))+layer*.836;
        }
      }else{
        col+=base*(.117+.41*gleam)*(.36+.8*night)*ao;
        col+=vec3(.92,.78,.59)*pow(gleam,10.)*.22;
      }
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
      col=display(P,vProps.z,vBase)*mix(.657,.918,night);
    }else if(bulb>.0){
      float strength=vProps.z==0.?1.:abs(vProps.z-1.)<.5?.84+thump*.33:.77+.275*cos(phase*1.48+P.x*2.1+P.y+P.z);
      col+=vBase*bulb*strength*mix(.16,.766,night);
    }
    if(type==9.){
      vec2 v=P.xz-vec2(sign(P.x)*5.033,-1.287);
      float d=length(v),q=length(vec2(abs(P.x)-5.033,P.z+.67)*vec2(1.,.92));
      float shimmer=noise(tex*vec2(5.,22.)+t*vec2(.36,-.69));
      float rings=cos(d*32.+shimmer*.86-t*6.31);
      vec3 water=mix(vec3(.061,.384,.516),vec3(.016,.174,.241),night);
      float glisten=.163+.329*shimmer+.12*rings/(1.+d*d);
      glisten+=max(0.,shimmer-.618)*1.04+wide*.217;
      col=water*.69+vBase*glisten*(1.-.52*smoothstep(.49,1.23,q))+.244*bounce;
      col+=vec3(.329,.821,.941)*(1.-smoothstep(.16,1.31,d))*(.48+shimmer*.26);
      col+=pow(max(0.,shimmer),9.)*vec3(.816,.932,.998)*.551;
      if(rt>.5){
        vec3 ripple=normalize(N+vec3(shimmer-.5,.0,rings*.46)*.223);
        vec3 reflected=reflectScene(P,faceNormal,reflect(-V,ripple));
        col=mix(col,reflected,.192+.583*pow(1.-facing,4.));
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
    col=atmosphere(finish(col),vDepth);
    gl_FragColor=vec4(col,1.);
  }`;
export const sceneMaterial=(uniforms,defines={})=>new T.ShaderMaterial({
  defines,uniforms,vertexShader:worldVertex,fragmentShader:worldFragment,side:T.DoubleSide
});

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

// Light volumes taper outward from actual fixtures. The cross-section is
// integrated along the viewing ray, with a soft, irregular density falloff.
export function beams(list,uniforms){
  const geo=new T.BufferGeometry(),data=[],idx=[];
  let k=0;
  for(const {from,to,c,width,intensity,wave,id} of list){
    for(const u of [-1,1])for(const v of [0,1]){
      data.push(...from,...to,...c,width,intensity,wave,id,u,v);
    }
    idx.push(k,k+1,k+2,k+2,k+1,k+3);k+=4;
  }
  const arr=new T.InterleavedBuffer(new Float32Array(data),15);
  for(const [i,name] of ['position','end','rgb','params','shape'].entries())
    geo.setAttribute(name,new T.InterleavedBufferAttribute(arr,3,i*3));
  geo.setIndex(idx);
  const mat=additive(uniforms,`
    attribute vec3 end,rgb,params,shape;
    varying vec3 tint;
    varying vec3 coords;
    varying vec3 wp;
    void main(){
      float v=shape.z,s=shape.y,id=shape.x;
      float featured=1.-step(.4,abs(track+1.-id));
      float sweep=sin(phase*.31+position.y*.52+id*1.85)*motion;
      float drift=cos(t*.71+position.x*.57)*motion;
      vec3 delta=end-position+params.z*vec3(sweep*.76+drift*.35,0.,drift*.68+sweep*.43);
      vec3 right=normalize(cross(cameraPosition-position,delta));
      float radius=.025+params.x*v;
      wp=position+delta*v+right*s*radius;
      coords=vec3(s*radius,radius,v);
      float f=mix(.94,1.36,featured)*(.78+.28*energy+.32*thump);
      tint=mix(rgb,vec3(.42,.86,1.),cue*(1.-step(.3,abs(id-1.))))*params.y*f*mix(.132,1.,night)*(.8+.2*fx)*(1.-.932*theater*(1.-cue));
      vec4 view=viewMatrix*vec4(wp,1.);
      tint*=1.-sat(haze)*.926*smoothstep(viewDepth*1.069,viewDepth*1.76,-view.z);
      gl_Position=projectionMatrix*view;
    }`,`
    varying vec3 tint,coords,wp;
    void main(){
      float z=coords.z,x=coords.x/coords.y;
      float edge=1.-smoothstep(.38,1.,abs(x));
      float haze=.68+.52*noise(wp.xy*.89+wp.z*.51+vec2(t*.57,-t*.163));
      float fade=pow(max(0.,1.-z),1.29);
      float a=fade*(.39*edge+.61*exp(-5.*x*x))*haze;
      gl_FragColor=vec4(tint*a,1.);
    }`);
  const mesh=new T.Mesh(geo,mat);
  mesh.renderOrder=4;mesh.frustumCulled=false;
  return mesh;
}

