// Shading for the water toys and for the water itself. Both reflect the
// same sky photographs as the scenery and take their colour from the lamps
// around them, so a jet reads as liquid by day and glitters at night.
import {T} from './model.js';
import {head} from './lighting.js';
import {brdf} from './materials.js';
import {solarShader} from './sunlight.js';

export const skyShader=`
  uniform sampler2D dayMap,duskMap;
  uniform vec3 lamps;
  // The sky photographs, blurred by picking a coarser mip.
  vec3 skyAround(vec3 r,float lod){
    float az=atan(r.x,-r.z)*.63661977+.5;
    float alt=asin(clamp(r.y,-1.,1.));
    vec2 uv=vec2(az,.128+max(.0,alt)*.81);
    vec3 sky=mix(textureLod(dayMap,uv,lod).rgb,textureLod(duskMap,uv,lod).rgb,night);
    sky=mix(sky,vec3(.05,.09,.2)+sky*.2,nightfall);
    vec3 ground=mix(vec3(.29,.27,.2),vec3(.1,.085,.13),night)+lamps*.12*night;
    return mix(ground,sky,smoothstep(-.3,.12,r.y));
  }
  // Clear water seen from outside: a bright rim, a darker refracted core and
  // sharp highlights from the sun, the moon and the festival lamps above.
  vec3 liquid(vec3 P,vec3 N,vec3 V,vec3 tint,float glow,float body,out float cover){
    float nv=sat(abs(dot(N,V)));
    float fres=.02+.98*pow(1.-nv,4.2);
    vec3 R=reflect(-V,N);
    vec3 through=skyAround(refract(-V,N,.752),3.6);
    vec3 inside=through*mix(vec3(1.),tint,.34+.4*body);
    inside+=tint*(.06+.05*body)*mix(1.,.4,night)+lamps*tint*.3*night;
    vec3 col=mix(inside,skyAround(R,1.2)*1.08,fres);
    vec3 key=normalize(mix(sunKey,moonDirection,nightfall));
    float spark=pow(sat(dot(R,key)),240.)*mix(2.6,.8,night);
    float soft=pow(sat(dot(R,normalize(vec3(-.31,.86,.4)))),46.);
    float other=pow(sat(dot(R,normalize(vec3(.62,.63,-.46)))),70.);
    col+=vec3(1.,.95,.86)*spark+(soft+.7*other)*mix(vec3(.3,.34,.38),lamps*1.15+vec3(.16,.2,.3),night);
    col+=tint*glow*(.12+.88*night)*(.5+.75*nv);
    cover=clamp(.34+.3*body+.62*fres+spark+.6*soft+glow*.4*night,0.,1.);
    return col;
  }
`;
const toolVertex=`
  attribute vec3 pigment,surface;
  varying vec3 P,N,L,tone,props,upward;
  #ifdef HOSE
    uniform vec3 hoseA,hoseB,hoseC,hoseD;
  #endif
  void main(){
    vec3 p=position,n=normal;
    #ifdef HOSE
      // position is (distance along, cos, sin). Bend the tube along a curve.
      float u=position.x,w=1.-u;
      p=w*w*w*hoseA+3.*w*w*u*hoseB+3.*w*u*u*hoseC+u*u*u*hoseD;
      vec3 along=normalize(3.*w*w*(hoseB-hoseA)+6.*w*u*(hoseC-hoseB)+3.*u*u*(hoseD-hoseC));
      vec3 across=normalize(cross(along,vec3(.31,.2,.93)));
      n=across*position.y+cross(along,across)*position.z;
      p+=n*(.0104+.0016*step(.5,fract(u*46.)));
    #endif
    L=p;tone=pigment;props=surface;
    vec4 world=modelMatrix*vec4(p,1.);
    P=world.xyz;
    N=mat3(modelMatrix)*n;
    upward=vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
    gl_Position=projectionMatrix*viewMatrix*world;
  }`;
const toolFragment=head+brdf+solarShader+skyShader+`
  uniform vec3 tankCentre,tankHalf,waterTint;
  uniform float level,slosh,pressure,waterGlow;
  #ifndef GPU
    uniform float wetness;
  #endif
  varying vec3 P,N,L,tone,props,upward;
  void main(){
    vec3 V=normalize(cameraPosition-P),n=normalize(N);
    if(!gl_FrontFacing)n=-n;
    float kind=floor(props.x+.5);
    vec3 base=tone;
    float rough=.62,metal=0.,coat=.04;
    // Surface detail in the model's own frame, so it travels with the toy.
    vec2 q=(L.xy+L.z*vec2(.73,.41))*178.;
    float fine=noise(q*3.1)-.5,smudge=noise(q*.37)-.5;
    float relief=0.;
    vec3 glow=vec3(0.);
    if(kind==27.){rough=.27+.13*smudge+.05*fine;base*=.96+.09*smudge;relief=.000004*fine;}
    else if(kind==22.){
      rough=.78;
      vec2 cell=fract(q*2.2)-.5;
      relief=-.00005*smoothstep(.1,.36,length(cell));
      base*=.86+.3*(1.-smoothstep(.16,.42,length(cell)));
    }else if(kind==2.){metal=1.;rough=.3+.18*smudge+.07*fine;relief=.000005*fine;}
    else if(kind==1.){
      // Lamps with a number light up in turn with the pressure.
      float on=props.z<.5?1.:step(props.z*.125-.07,pressure);
      float beat=.86+.14*sin(t*7.+props.z);
      glow=base*mix(.09,1.5*beat,on);
      base*=.22;rough=.22;
    }
    rough=mix(rough,.14,wetness*.6*(1.-metal));
    n=emboss(P,n,relief);
    rough=filterRoughness(n,rough);
    float nv=sat(dot(n,V)),sky=.5+.5*n.y;
    float sun=directVisibility(P,n,1.);
    float lambert=dot(n,sunKey);
    vec3 day=mix(vec3(.345,.259,.214),vec3(.644,.747,.86),sky)+vec3(.928,.717,.463)*max(lambert,0.)*sun;
    vec3 dusk=mix(vec3(.12,.1,.17),vec3(.3,.37,.55),sky);
    dusk=mix(dusk,vec3(.09,.13,.25)*(.69+.91*sky),nightfall);
    vec3 ambient=mix(day,dusk,night);
    vec3 spill=lamps*(.07+.72*night)*(.84-.42*n.y);
    vec3 light=ambient*ambient+spill*spill+1.2*ambient*spill;
    vec3 f0=mix(vec3(coat),clamp(base*base,vec3(.03),vec3(.96)),metal);
    vec3 F=fresnelSchlick(f0,nv);
    vec3 R=reflect(-V,n);
    vec3 col=base*base*light*(1.-.85*metal);
    vec3 mirror=skyAround(R,1.+7.*rough);
    col+=mirror*mirror*F*mix(1.,1.7,metal)*(1.-.5*rough);
    col+=ggx(n,V,sunKey,f0,rough)*sun*vec3(2.11,1.51,.939)*(1.-night);
    col+=ggx(n,V,normalize(vec3(-.36,.82,.44)),f0,rough)*(lamps*lamps*1.6+.1)*night;
    col=sqrt(max(col,vec3(0.)));
    if(kind==5.){
      // A clear shell. The water inside stays level however the toy is held.
      vec3 up=normalize(upward);
      float extent=length(tankHalf*up);
      vec3 flat1=normalize(cross(up,vec3(.13,.21,.97)));
      vec3 d=L-tankCentre;
      float h=dot(d,up)/extent;
      float wave=slosh*(.16*sin(dot(d,flat1)*178.*.62+t*9.)+.07*sin(dot(d,cross(up,flat1))*178.*.9-t*12.));
      float line=2.*level-1.+wave;
      float wet=smoothstep(line+.03,line-.03,h)*step(.004,level);
      float edge=1.-smoothstep(.0,.07,abs(h-line));
      vec3 behind=skyAround(refract(-V,n,.8),4.4);
      vec3 shell=mix(behind*.62+base*.2,base,.3)*mix(1.,.8,night)+lamps*.12*night;
      float bubbles=smoothstep(.83,.95,noise(vec2(dot(d,flat1)*178.*4.,(dot(d,up)*178.-t*3.)*4.)))*wet;
      vec3 water=mix(behind,vec3(.6,.7,.8),.2)*waterTint*mix(.98,.7,night)+waterTint*(.1+lamps*.4*night);
      water*=mix(vec3(1.),base,.35)*(.8+.35*smoothstep(-1.,1.,h));
      water+=bubbles*.24+waterTint*waterGlow*(.18+.8*night);
      col=mix(shell,water,wet)+edge*step(.004,level)*(.16+.16*nv)*step(level,.995);
      col=sqrt(col*col+mirror*mirror*F*1.5+ggx(n,V,sunKey,vec3(.05),.16)*sun*vec3(2.1,1.6,1.1)*(1.-night));
      col+=pow(1.-nv,3.)*(.16*mirror+lamps*.18*night);
    }
    col+=glow;
    #ifdef GPU
      gNormal=n;gRoughness=kind==5.?.12:rough;gSpecular=f0;gClass=kind==1.?0.:1.;gReflect=0.;
    #endif
    gl_FragColor=vec4(finish(atmosphere(col,distance(cameraPosition,P),P.y)),1.);
  }`;
// Each toy in the world has its own level and pressure, but they all share
// one compiled program and the world's uniforms.
export function toolMaterial(U,tank=null,hose=false){
  const uniforms={...U,
    lamps:{value:new T.Vector3()},level:{value:1},slosh:{value:0},pressure:{value:1},wetness:{value:0},
    waterTint:{value:new T.Vector3(.62,.86,.96)},waterGlow:{value:0},
    tankCentre:{value:new T.Vector3(...tank?.c??[0,0,0])},tankHalf:{value:new T.Vector3(...tank?.h??[1,1,1])}};
  if(hose)for(const k of ['hoseA','hoseB','hoseC','hoseD'])uniforms[k]={value:new T.Vector3()};
  return new T.ShaderMaterial({uniforms,vertexShader:toolVertex,fragmentShader:toolFragment,
    side:T.DoubleSide,defines:hose?{HOSE:1}:{}});
}
export function hoseGeometry(color=[.11,.12,.15],steps=54,around=10){
  const p=[],c=[],s=[],index=[];
  for(let i=0;i<=steps;i++)for(let j=0;j<around;j++){
    const a=j*Math.PI*2/around;
    p.push(i/steps,Math.cos(a),Math.sin(a));c.push(...color);s.push(22,0,0);
    if(i){
      const A=(i-1)*around+j,B=(i-1)*around+(j+1)%around;
      index.push(A,B,A+around,B,B+around,A+around);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(p.slice(),3));
  g.setAttribute('pigment',new T.Float32BufferAttribute(c,3));
  g.setAttribute('surface',new T.Float32BufferAttribute(s,3));
  g.setIndex(index);
  return g;
}

// Painted boards: one atlas of labels, lit like the scenery.
const rows=16;
export function signs(U,labels){
  let map=null;
  if(typeof document!=='undefined'){
    const page=document.createElement('canvas');
    page.width=1024;page.height=2048;
    const c=page.getContext('2d');
    const draw=()=>{
      for(const [i,{text,ground,colour='#fff6e2',mark}] of labels.entries()){
        c.save();c.translate(0,i*128);
        c.fillStyle=ground;c.fillRect(0,0,1024,128);
        const g=c.createLinearGradient(0,0,0,128);
        g.addColorStop(0,'#ffffff2e');g.addColorStop(.5,'#ffffff00');g.addColorStop(1,'#00000040');
        c.fillStyle=g;c.fillRect(0,0,1024,128);
        c.strokeStyle=colour;c.globalAlpha=.75;c.lineWidth=5;
        c.beginPath();c.roundRect(12,12,1000,104,30);c.stroke();c.globalAlpha=1;
        const drop=x=>{
          c.beginPath();c.moveTo(x,24);c.bezierCurveTo(x+8,48,x+30,60,x+30,80);
          c.arc(x,80,30,0,Math.PI);c.bezierCurveTo(x-30,60,x-8,48,x,24);c.fill();
        };
        c.fillStyle=colour;
        if(mark!==false){drop(74);drop(950)}
        c.textAlign='center';c.textBaseline='middle';
        c.font='800 74px DM, system-ui, sans-serif';
        c.fillText(text.toUpperCase(),512,69,mark===false?940:760);
        c.restore();
      }
    };
    draw();
    map=new T.CanvasTexture(page);map.anisotropy=4;
    // Redraw once the festival typeface has loaded.
    document.fonts?.load('800 74px DM').then(()=>{draw();map.needsUpdate=true}).catch(()=>{});
  }
  const material=new T.ShaderMaterial({uniforms:{...U,atlas:{value:map},lamps:{value:new T.Vector3()}},side:T.DoubleSide,
    vertexShader:`
      attribute vec2 uv2;
      varying vec3 P,N;
      varying vec2 at;
      void main(){
        at=uv2;P=(modelMatrix*vec4(position,1.)).xyz;N=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:head+solarShader+`
      uniform sampler2D atlas;
      varying vec3 P,N;
      varying vec2 at;
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P);
        if(!gl_FrontFacing)n=-n;
        vec3 base=texture2D(atlas,at).rgb;
        float sun=directVisibility(P,n,1.)*sat(dot(n,sunKey));
        vec3 day=vec3(.6,.68,.8)+vec3(.86,.75,.53)*sun;
        vec3 dark=vec3(.3,.29,.36)+base*(.5+.34*smoothstep(.5,.95,dot(base,vec3(.33))));
        vec3 col=base*mix(day,dark,night);
        col+=pow(1.-sat(dot(n,v)),3.)*mix(vec3(.2),vec3(.06,.08,.13),night);
        #ifdef GPU
          gNormal=n;gRoughness=.68;gSpecular=vec3(.04);gClass=1.;gReflect=0.;
        #endif
        gl_FragColor=vec4(finish(atmosphere(col,distance(cameraPosition,P),P.y)),1.);
      }`});
  return {material,row:i=>[1-(i+1)*128/2048,1-i*128/2048],rows};
}
// Collects flat boards in world space: add() takes a transform and a size.
export class Boards{
  constructor(atlas){this.atlas=atlas;this.p=[];this.n=[];this.uv=[];this.index=[]}
  add(form,label,w,h,x=0,y=0,z=0){
    const [v0,v1]=this.atlas.row(label),first=this.p.length/3;
    const o=form.point(0,0,0),k=form.point(0,0,1);
    const n=[k[0]-o[0],k[1]-o[1],k[2]-o[2]],l=Math.hypot(...n)||1;
    for(const [a,b] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]]){
      this.p.push(...form.point(x+a*w,y+b*h,z));
      this.n.push(n[0]/l,n[1]/l,n[2]/l);
      this.uv.push(.006+(a+.5)*.988,v0+(b+.5)*(v1-v0)*.96+.0012);
    }
    this.index.push(first,first+1,first+2,first+2,first+1,first+3);
  }
  finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));
    g.setAttribute('uv2',new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.index);
    return g;
  }
}
