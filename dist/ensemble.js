import {tidalGuests} from './tidal.js';
import {T} from './model.js';
import {head} from './lighting.js';
import {brdf} from './materials.js';
import {castLayer,castShader,castDefines} from './castlight.js';
import {solarShader} from './sunlight.js';
import {faces,sculptShader,faceShader} from './faces.js';
import {groom} from './groom.js';
import {fibres} from './fibres.js';
import {silverShader} from './silver.js';
import {streetShader} from './streetwear.js';
import {fabricShader} from './textiles.js';
import {accessories} from './accessories.js';
import {badgeShader} from './neckwear.js';
import {phone,screenShader} from './recording.js';
import {handFrame,handShader} from './palms.js';

// Clothed, indexed meshes. Decode each cut only the first time it is seen.
// Keep the expression deltas and weights at their original byte precision.
function unpack(raw,offset,n,count){
  const p=new Float32Array(n*3),uv=new Float32Array(n*4);
  const bytes=new Uint8Array(raw,offset,n*40),short=new Int16Array(raw,offset,n*20);
  const b=new T.InterleavedBuffer(new Int8Array(raw,offset,n*40),40);
  const attr=i=>new T.InterleavedBufferAttribute(b,3,i,true);
  const skin=new Uint8Array(n*6);
  for(let i=0;i<n;i++){
    const j=20*i,h=40*i;
    p[3*i]=short[j]/31000;p[3*i+1]=short[j+1]/31000;p[3*i+2]=short[j+2]/31000;
    uv[4*i]=bytes[h+10];uv[4*i+1]=bytes[h+11]/255;
    uv[4*i+2]=short[j+3]/4096;uv[4*i+3]=short[j+4]/4096;
    for(let k=0;k<6;k++)skin[6*i+k]=bytes[h+12+k];
  }
  const g=new T.BufferGeometry(),weights=new T.InterleavedBuffer(skin,6);
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('chart',new T.BufferAttribute(uv,4));
  g.setAttribute('bone',new T.InterleavedBufferAttribute(weights,3,0));
  g.setAttribute('strength',new T.InterleavedBufferAttribute(weights,3,3,true));
  for(const [i,k] of ['normal','grin','voice','blink','grinN','voiceN','blinkN'].entries())g.setAttribute(k,attr(18+i*3));
  g.setIndex(new T.BufferAttribute(new Uint16Array(raw,offset+40*n,count),1));
  return g;
}
export function decodePeople(raw){
  const length=new DataView(raw).getUint32(0,true);
  const {version,people}=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,length)));
  let cursor=4+length;
  if(version!==3||people.length!==10)throw Error('Invalid cast');
  for(const actor of people){
    actor.shapes=actor.shapes.map(([n,count])=>{
      const start=cursor;
      cursor+=n*40+count*2;
      let shape;
      return ()=>shape??=unpack(raw,start,n,count);
    });
  }
  const curves=new Int16Array(raw,cursor);
  if(curves.length!==10*96*31)throw Error('Incomplete figure data');
  people.curves=Float32Array.from(curves,v=>v/12000);
  return people;
}

const vertex=`
  attribute vec3 bone,strength,grin,voice,blink,grinN,voiceN,blinkN;
  attribute vec4 chart;
  uniform vec3 expression;
  uniform vec3 articulation;
  uniform vec3 trailing;
  uniform vec4 cameraLift;
  uniform vec2 curl,point,gaze;
  uniform float filming,cut;
  uniform vec3 skull;
  ${sculptShader}
  uniform mat4 joints[19];
  varying vec4 details;
  varying vec3 world,norm,rest,local;
  #ifdef HEADWEAR
  attribute vec3 along;
  varying vec3 combed;
  #endif
  void main(){
    details=chart;
    #ifdef HEADWEAR
    mat4 bind=joints[4];
    vec3 p=position,n=normal;
    if(chart.x==16.||chart.x==17.){
      if(chart.x==17.){
        // Leave the roots on the skull, then ease the weight onto the
        // upper back. The tips swing a little behind the shoulders.
        float tail=1.-smoothstep(.651,.919,p.y);
        float tip=fract(chart.w);
        float follow=tail*.756;
        if(cut==8.){
          // Transfer the weight past the nape. Restrict movement toward
          // the torso while the free ends continue to follow each step.
          follow=1.-smoothstep(.783,.928,p.y);
          float free=1.-smoothstep(.645,.818,p.y);
          vec3 drift=trailing*tail*(.15+.83*free);
          p+=vec3(drift.xy,drift.z*(.17+.71*free));
        }else{
          p+=trailing*tail*(.76+.24*tip);
          p.y+=.023*features.w*tail;
        }
        bind=bind*(1.-follow)+joints[2]*follow;
      }
      vec3 root=vec3(skull.x,clamp(p.y,.927,.942),skull.z);
      vec3 delta=(p-root)*vec3(1.29,1.,1.);
      delta.y=max(-.026,delta.y);
      n=normalize(normalize(delta)+.234*n);
    }
    if(cut==8.&&chart.x>=41.&&p.y<.903){
      // Pivot the earring and the connecting links together. Shorten
      // the vertical drop as the stones swing away from the lobe.
      float lengthBelow=max(0.,.9002-p.y);
      vec2 sway=trailing.xz*13.18;
      p.xz+=lengthBelow*sway;
      p.y+=lengthBelow*(1.-sqrt(max(.001,1.-dot(sway,sway))));
    }
    combed=mat3(modelMatrix)*mat3(bind)*along;
    local=p;
    #else
    vec3 w=strength/max(.0001,dot(strength,vec3(1.)));
    mat4 bind=joints[int(bone.x)]*w.x+joints[int(bone.y)]*w.y+joints[int(bone.z)]*w.z;
    vec3 motion=expression;
    if(cut==8.)motion.xy*=vec2(.887,.786);
    // The upper lid follows a glance down to the watch or a partner's
    // hands. Leave the end of a real blink fully closed.
    float lids=.736*clamp(-gaze.y-.062,.0,.339)+(cut==9.?.049:0.);
    motion.z+=lids*(1.-motion.z);
    if(chart.x<.5||chart.x>7.5)motion=vec3(0.);
    if(chart.x==.0){
      float flex=position.x<.0?curl.x:curl.y;
      flex*=1.-clamp(-chart.z,.0,1.)*(position.x<.0?point.x:point.y);
      motion=vec3(flex,4.*flex*(1.-flex),.0);
      if(filming>=0.&&position.x>0.)motion=vec3(0.,0.,1.);
    }
    vec3 p=position+grin*motion.x*(chart.x==.0?.083333:.025)+voice*motion.y*.025
      +blink*motion.z*(chart.x==.0?.083333:.0125);
    if(chart.x==1.||chart.x==5.){
      // The lip corners can turn up before the lips part. Use the
      // identical displacement on the mouth lining to keep it sealed.
      float lip=(1.-smoothstep(.002,.012,abs(p.y-.889)))*(1.-smoothstep(.004,.013,abs(position.x)));
      float press=(1.-smoothstep(.09,.63,motion.x))*(1.-smoothstep(.0,.157,motion.y));
      p.y-=lip*press*grin.y*motion.x*.022;
      // Rounded vowels narrow the opening and push the vermilion out.
      // Use the rest position to move the inner lining with the lips.
      float face=smoothstep(.027,.05,skull.z-position.z);
      float rim=face*(1.-smoothstep(.53,1.,length((position.xy-vec2(0.,.889))*vec2(42.,71.))));
      p.x*=1.-.267*rim*articulation.x;
      p.z-=.00282*rim*articulation.x;
      p.y+=rim*position.x*.079*articulation.z;
      float brow=(1.-smoothstep(.004,.018,abs(position.y-.944)))*face;
      p.y+=brow*articulation.y*(.00216+.00074*sign(position.x)*articulation.z);
    }
    vec3 n=normal+1.86765*(grinN*motion.x+voiceN*motion.y+blinkN*motion.z);
    if(chart.x==4.)n=normalize(vec3(p.xy-chart.zw,-.0086));
    local=p;
    if(chart.x==8.||chart.x==9.||chart.x==31.||chart.x==32.||chart.x==34.){
      // A loose hem lags the hips. The top of each sleeve bunches
      // as the arm goes up. Displace the trim and panel together.
      float hem=1.-smoothstep(.505,.662,p.y);
      float sleeve=smoothstep(.096,.154,abs(p.x))*smoothstep(.59,.709,p.y);
      mat4 arm=p.x<.0?joints[6]:joints[13];
      float stretch=clamp(1.-arm[1].y,.0,1.52);
      float fold=sin(p.x*178.+p.y*71.+stretch*3.1);
      p+=hem*trailing*vec3(.231,.119,.258);
      p.y+=sleeve*stretch*.0041;
      p+=normalize(n)*(.00154*fold*stretch*sleeve);
      p.z+=hem*.163*trailing.x*sin(65.*p.x+16.*p.z);
    }
    if(chart.x==43.){
      float free=chart.w*chart.w;
      p.x+=trailing.x*.385*free;
      p.y+=length(trailing.xy)*.104*free;
      p.z-=abs(trailing.z)*.293*free;
    }
    if(bone.x==2.&&(chart.x>=52.||chart.x>=19.&&chart.x<=30.||chart.x>=35.&&chart.x<=37.)){
      // Lens, flash and case move as one rigid piece. Leave both ends
      // of the webbing attached and let its loose middle bow below.
      if(cameraLift.w>0.){
        float t=chart.x==52.?clamp(chart.w/12.1,0.,1.):1.;
        float bow=4.*t*(1.-t)*cameraLift.w;
        p+=cameraLift.xyz*t-vec3(sign(p.x)*-.017,.069,.017)*bow;
      }
      float sway=(1.-smoothstep(.606,.821,max(.724,position.y)))*(1.-cameraLift.w);
      p.x+=.294*trailing.x*sway*sway;
      p.z-=.41*length(trailing.xy)*sway;
    }
    #endif
    rest=position;
    if(position.y>.85)sculpt(p,n,chart.x,chart.zw);
    world=(modelMatrix*bind*vec4(p,1.)).xyz;
    norm=normalize(mat3(modelMatrix)*mat3(bind)*n);
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`;

const fragment=head+tidalGuests+brdf+solarShader+castShader+faceShader+fabricShader+streetShader+silverShader+screenShader+badgeShader+handShader+`
  uniform vec3 expression;
  varying vec4 details;
  varying vec3 world,norm,rest,local;
  uniform vec3 complexion,key,spill,show,tee,accent;
  uniform vec4 shelter;
  uniform mat4 modelMatrix;
  uniform float wearer;
  uniform vec3 jewelry;
  uniform sampler2D fibres;
  #ifdef HEADWEAR
  varying vec3 combed;
  #endif
  vec3 dial(vec2 p){
    float angle=atan(p.x,p.y),radius=length(p);
    float mark=step(.856,radius)*smoothstep(.811,.981,cos(12.*angle));
    float hours=step(.241,radius)*(1.-step(.62,radius))*step(.98,cos(angle-2.094));
    float minutes=step(.093,radius)*(1.-step(.814,radius))*step(.994,cos(angle+1.047));
    float seconds=step(.998,cos(angle-2.436-t*.10472))*(1.-step(.876,radius));
    return vec3(.029,.044,.059)+vec3(.872,.801,.708)*max(mark,max(hours,minutes))+accent*seconds;
  }
  void main(){
    vec3 N=normalize(norm),V=normalize(cameraPosition-world);
    vec2 uv=details.zw;
    float kind=floor(details.x+.5);
    if(kind==0.&&rest.y<(cut==8.?.113:.145))kind=14.;
    float occ=details.y,rough=.62;
    vec3 pigment=complexion;
    vec3 specColor=vec3(.028);
    float micro=0.,sheen=0.;
    float skin=kind<2.5?1.:0.;
    bool eye=kind==4.;
    float coarse=noise((rest.xy+rest.z*vec2(-.23,.72))*291.);
    float pore=noise((rest.xy+rest.z*vec2(-.26,.36))*1451.);
    vec3 emission=vec3(0.);
    float coverage=1.,glint=0.,sparkle=0.;
    #ifdef HEADWEAR
    if(kind==16.||kind==17.){
      float tip=uv.y;
      float pigmentLevel=.546+.426*noise(uv*vec2(21.,7.));
      float strand=.5;
      if(kind==17.){
        float pack=floor(uv.y);
        tip=fract(uv.y);
        vec2 st=vec2((mod(pack,4.)+.5+.496*uv.x)*.25,tip);
        vec3 data=texture2D(fibres,st,-.27).rgb;
        float mask=smoothstep(.0,.21,tip)*(1.-smoothstep(.709,1.,tip));
        // Mips join subpixel fibres. Keep a narrow central spine so
        // a moving lock fades to one hair instead of disappearing.
        float core=1.-smoothstep(.21,.89,abs(uv.x));
        float veil=(.351+.649*core)*(.552+.448*mask);
        coverage=smoothstep(.212,.726,data.r*veil+.231*core*mask);
        if(coverage<.198)discard;
        vec2 tint=data.gb/max(.01,data.r)-.5;
        glint=tint.y*.274;
        strand=.5+tint.x;
        float melanin=fract(.31871*pack);
        pigmentLevel=(.622+.491*strand)*(.914+.151*melanin);
      }
      float lift=smoothstep(.0,.38,tip);
      pigment=hairColor*pigmentLevel*(.731+.263*lift)*mix(vec3(1.),vec3(1.085,1.071,1.047),tip);
      rough=.479+.106*strand;
      sheen=kind==16.?.022:.062*(.729+.582*strand);
      micro=.000019*(strand-.5);
      specColor=vec3(.007)*(.316+strand);
      if(cut==9.){
        float roll=.5+.5*cos(uv.y*34.+.42*sin(uv.x*25.1327)+.37*coarse);
        // The temples are cut shorter. Let the lit scalp show through
        // the lowest rows and break the transition into fine stubble.
        float temple=smoothstep(.135,.193,min(uv.x,1.-uv.x));
        float edge=uv.y+.061*(pore-.5)+.042*(coarse-.5);
        float cutLine=smoothstep(.034,.351,edge);
        float highFade=smoothstep(.917,.966,rest.y+.0031*(pore-.5));
        float fade=cutLine*(.528+.472*highFade);
        float roots=mix(.563+.437*smoothstep(.013,.294,uv.y),.164+.836*fade,temple);
        float buzz=.939+.39*roll+.58*(pore-.5);
        pigment=mix(complexion*(.588+.344*temple),hairColor*buzz,roots);
        occ=mix(occ,.945,(1.-fade)*temple);
        rough=.587+.068*roll;
        micro=.000037*pore+.000044*roll;
        sheen=.039;
      }
    }else if(kind==18.){
      pigment=tee*(.85+.21*pore+.14*coarse);
      micro=.00003*(pore-.5);
    }
    #else
    if(kind==0.){
      float wrist=uv.y;
      float band=(1.-smoothstep(.007,.017,abs(wrist+.021)))*step(.146,abs(rest.x));
      if(rest.x<.0)band*=jewelry.x;
      float hand=smoothstep(-.03,.017,wrist);
      float nail=smoothstep(.376,.632,max(uv.x,-uv.x-1.));
      float knuckles=1.-smoothstep(.001,.014,abs(wrist-.062));
      vec2 st=(rest.xy+rest.z*vec2(-.79,.71));
      float vein=1.-smoothstep(.041,.168,abs(noise(st*154.+coarse*.367)-.438));
      pigment*=mix(vec3(1.),vec3(1.032,.924,.889),.46*hand+.55*knuckles);
      pigment*=vec3(1.-.031*vein,1.-.012*vein,1.-.008*vein);
      vec3 nailColor=mix(pigment*.76+vec3(.241,.169,.152),vec3(.432,.069,.122)+.117*accent,jewelry.y);
      pigment=mix(pigment,nailColor,nail);
      if(jewelry.z*rest.x>.151&&wrist<-.045&&wrist>-.146){
        float line=abs(wrist+.0794);
        float ink=(1.-smoothstep(.00121,.00223,line))+.66*(1.-smoothstep(.00034,.00122,abs(line-.0038)));
        pigment=mix(pigment,pigment*vec3(.184,.237,.324),ink*(.713+.152*pore));
      }
      occ*=1.-.457*band;
      rough=.537-.247*nail+.036*coarse;
      micro=.000024*(coarse-.5)+.000004*vein+.00009*nail;
      if(cut==9.&&wrist<-.048){
        // The lower edge of the deltoid and the ridge of each clavicle
        // break the fill light across the bare shoulder.
        float radius=abs(rest.x);
        float shoulder=1.-smoothstep(.022,.059,length((vec2(radius,rest.y)-vec2(.121,.785))*vec2(1.1,.94)));
        float pit=(1.-smoothstep(.001,.028,abs(radius-.102)))*(1.-smoothstep(.002,.053,abs(rest.y-.734)));
        float hollow=1.-smoothstep(.001,.013,abs(rest.y-.815-.146*radius));
        hollow*=smoothstep(.017,.053,-rest.z)*(1.-smoothstep(.015,.069,radius));
        float speck=noise((rest.xy+rest.z*vec2(.617,-.42))*893.);
        pigment*=vec3(1.+.043*shoulder,.998,.981-.02*pit)*(.93+.121*speck+.019*coarse);
        occ*=1.-.24*pit-.151*hollow;
        rough=.514+.095*coarse-.063*shoulder;
        micro+=.000027*(speck-.5);
      }
      if(wrist>-.048)reliefHand(rest,nail,coarse,pore,pigment,micro);
      sheen=.071;
    }else if(kind==1.){
      float oil;
      pigment=pores(uv,rest,pigment,oil);
      float fuzz=whiskers(rest,uv);
      rough=.526-oil*.49+.11*(coarse-.5)+fuzz*.18;
      micro=(.000011+.000047*fuzz)*(pore-.5);
      sheen=.093;
      if(cut==9.){
        float lips=(1.-smoothstep(.67,1.074,abs(uv.x)))*(1.-smoothstep(.083,.142,abs(uv.y)));
        float cheekbone=1.-smoothstep(.09,.458,length(vec2((abs(uv.x)-1.451)*.698,uv.y-.673)));
        rough=max(.29,rough-.063*lips-.042*cheekbone);
        micro+=.000083*(dot(pigment,vec3(.25,.56,.19))-.357);
        specColor+=vec3(.016*lips+.006*cheekbone);
      }
      if(cut==8.){
        float brow=1.-smoothstep(.124,.257,abs(uv.y-1.23));
        float cheekbone=1.-smoothstep(.14,.427,length(vec2((abs(uv.x)-1.39)*.62,uv.y-.667)));
        float lips=(1.-smoothstep(.694,1.033,abs(uv.x)))*(1.-smoothstep(.079,.154,abs(uv.y)));
        pigment*=mix(vec3(1.),vec3(1.032,.913,.946),cheekbone);
        float glitter=step(.758,hash(floor(uv*vec2(28.,46.))))*brow*smoothstep(.87,1.378,abs(uv.x));
        specColor+=vec3(.051*lips+.013*cheekbone+.026*glitter);
        rough=max(.251,rough-.113*lips-.094*glitter);
      }
    }else if(kind==3.){
      pigment=vec3(.078,.052,.051);
    }else if(eye){
      vec2 at=(local.xy-uv)/.00328;
      pigment=cornea(at+vec2(.048*sign(local.x)*pov,0.));
      rough=.223;
      specColor=vec3(.021);
    }else if(kind==5.){
      pigment=vec3(.119,.034,.039);
      specColor=vec3(0.);
    }else if(kind==6.){
      float side=smoothstep(.361,.524,abs(uv.x));
      float root=smoothstep(.22,.951,uv.y);
      float mouth=smoothstep(.036,.393,.635*expression.x+expression.y);
      // Warm bounce from the lips and a cool, thinner incisal edge.
      pigment=mix(vec3(.733,.714,.703),vec3(.854,.793,.698),smoothstep(.0,.29,uv.y));
      pigment=mix(pigment,vec3(.433,.199,.201),root*.514);
      float tint=.963+.037*fract(mouthMap.w*.476);
      occ*=(1.-.107*side)*(.237+.763*mouth)*tint;
      rough=.426;
    }else if(kind==7.){
      pigment=vec3(.416,.139,.139);
      occ*=.55;
      specColor=vec3(.009);
    }else if(kind>=8.&&kind<=11.||kind==31.||kind==32.||kind==34.){
      if(cut==9.){
        if(kind<=9.)cotton(rest,kind,uv,coarse,pore,pigment,micro);
        else jeans(rest,kind,uv,pore,pigment,micro);
      }else pigment=fabric(rest,kind,uv,tee,accent,micro);
      rough=.79;
      sheen=.078;
      specColor=vec3(.021);
    }else if(kind==12.){
      pigment=mix(vec3(.107,.099,.117),vec3(.782,.741,.696),step(.573,fract(dye.z*7.19)));
      pigment*=.83+.226*pore;
      rough=.615;
      micro=.000031*(pore-.5);
      float lace=1.-smoothstep(.0,.027,abs(fract(uv.y*6.)-.5));
      float panel=1.-smoothstep(.03,.075,abs(uv.y-.461+.28*cos(uv.x*6.28)));
      pigment=mix(pigment,tee,panel*.842);
      pigment+=.156*lace;
      if(cut==9.){
        float vent=1.-smoothstep(.128,.235,length(fract(uv*vec2(43.,14.))-.5));
        vent*=1.-smoothstep(.021,.113,abs(uv.y-.215));
        pigment=mix(vec3(.956,.939,.916),vec3(.829,.838,.873),panel)*(.916+.137*pore-.378*vent);
        float tongue=(1.-smoothstep(.077,.103,min(uv.x,1.-uv.x)))*
          smoothstep(.312,.392,uv.y)*(1.-smoothstep(.682,.818,uv.y));
        float binding=1.-smoothstep(.0,.009,abs(uv.y-.27));
        pigment*=1.-.26*tongue-.226*binding;
        rough=.442+.134*coarse;
        micro+=.00015*(panel-vent)+.00008*binding;
      }
    }else if(kind==13.){
      pigment=vec3(.742,.729,.696)*(.616+.386*uv.y);
      rough=.72;
    }else if(kind==14.){
      pigment=mix(vec3(.782,.749,.709),vec3(.159,.171,.224),step(.41,fract(dye.z*5.73)));
      vec2 cuffs=abs(rest.y-vec2(.126,.136));
      pigment=mix(pigment,tee,1.-smoothstep(.0014,.0027,min(cuffs.x,cuffs.y)));
      float rib=cos(2141.*rest.x)*cos(1157.*rest.z);
      pigment*=.765+.169*coarse+.111*pore+.043*rib;
      micro=.000044*coarse+.000026*rib;
    }
    #endif
    if(kind==19.){
      pigment=vec3(.694,.47,.239);
      specColor=vec3(.816,.529,.191);
      rough=.278;
    }else if(kind==20.){
      pigment=accent;
    }else if(kind==21.){
      pigment=vec3(.062,.049,.074);
      specColor=vec3(.056);
      rough=.297;
    }else if(kind==22.){
      pigment=vec3(.066,.059,.073);
      rough=.414;
    }
    #ifndef HEADWEAR
    if(kind==24.){
      pigment=mix(vec3(.081,.062,.093),accent,.224);
      rough=.315;
      specColor=vec3(.12);
    }else if(kind==25.){
      pigment=vec3(.039,.032,.037);
      emission=preview(uv);
      rough=.213;
      specColor=vec3(.062);
    }else if(kind==26.){
      pigment=cut==9.?vec3(.916,.908,.874)*(.88+.15*pore):vec3(.878,.797,.69);
    }else if(kind==27.){
      vec2 cell=vec2(fract(uv.x*10.)-.5,uv.y-.5);
      float edge=abs(uv.y-.5);
      float stripe=1.-smoothstep(.035,.066,abs(edge-.38));
      float chevron=1.-smoothstep(.024,.092,abs(abs(cell.x)+.81*edge-.321));
      pigment=mix(vec3(.061,.069,.132),accent,.34+.44*chevron);
      pigment=mix(pigment,vec3(.921,.812,.661),max(.66*stripe,chevron*.964));
      pigment*=.752+.39*pore;
      micro=.000041*pore+.000046*stripe;
    }else if(kind==28.||kind==30.){
      float shine=kind==28.?1.-smoothstep(.251,.415,abs(uv.y-.5)):
        smoothstep(.516,.62,cos(8.*atan(uv.y,uv.x)))*(1.-smoothstep(.511,.834,length(uv)));
      pigment=mix(vec3(.117,.083,.097),accent*.38,shine);
      vec3 lamp=mix(accent,vec3(.19,.797,1.),theater*cue);
      emission=shine*lamp*(.21+night*(.891+.653*thump));
      rough=.438;
    }else if(kind==29.){
      pigment=dial(uv);
      specColor=vec3(.074);
      rough=.221;
      emission=pigment*night*.6;
    }else if(kind==33.){
      float holes=smoothstep(.081,.178,length(abs(uv)-.206));
      pigment=mix(vec3(.116,.096,.069),vec3(.916,.847,.716),holes)*(.839+.083*coarse);
      rough=.267;
    }else if(kind==35.){
      pigment=ribbon(uv,accent)*(.861+.217*pore);
      sheen=.07;
    }else if(kind==36.){
      pigment=badge(uv,accent,dye.w>2.5);
      rough=.287;
      specColor=vec3(.059);
    }else if(kind==37.){
      pigment=vec3(.431,.441,.465);
      specColor=vec3(.52,.59,.67);
      rough=.336;
    }
    if(kind==52.){
      float border=smoothstep(.32,.416,abs(uv.x-.5));
      float cord=cos(uv.x*124.)*cos(uv.y*47.);
      pigment=mix(vec3(.102,.094,.092),vec3(.66,.411,.228),border)*(.927+.164*pore+.071*cord);
      micro=.000044*cord;
      rough=.781;
    }else if(kind==53.){
      float ring=smoothstep(.47,.76,length(uv));
      pigment=mix(vec3(.053,.047,.071),vec3(.145,.217,.239),ring);
      specColor=vec3(.035,.047,.061);
      rough=.157;
    }
    if(skin>.5){
      pigment*=.966+.037*pore+.031*coarse;
      micro+=.000011*(pore-.5);
      float neck=1.-smoothstep(.009,.067,abs(rest.y-.836));
      float jaw=(1.-smoothstep(.015,.052,abs(rest.x)))*smoothstep(.002,.045,skull.z-rest.z);
      occ*=(1.-neck*(.216+.14*jaw)*(1.-smoothstep(.028,.084,abs(rest.x))));
      pigment*=vec3(1.+.021*neck,.999,.986-.038*neck);
    }
    #endif
    if(kind==48.||kind==51.){
      jeans(rest,kind,uv,pore,pigment,micro);
      rough=.809;
      sheen=.069;
    }else if(kind==49.){
      leatherPatch(uv,pore,pigment,micro);
      rough=.572;
    }else if(kind==50.){
      pigment=vec3(.759,.478,.248);
      specColor=vec3(.617,.314,.116);
      rough=.316;
    }else if(kind>=38.&&kind<=47.)silver(kind,rest,world,uv,V,N,pigment,micro,rough,specColor,sparkle);
    // On the two festival looks the same fitted panels carry pleated
    // satin or floral embroidery. Keep the separate gems reflective.
    if((mouthMap.w==34.||mouthMap.w==35.)&&(kind==38.||kind==39.||kind==44.||kind==46.)){
      bool gold=mouthMap.w==35.;
      bool top=kind==38.;
      float wave=sin(42.*rest.y+rest.z*39.);
      float seam=1.-smoothstep(.001,.005,uv.x);
      float fold=.5+.5*cos(600.*abs(rest.x)+wave*2.+rest.y*84.);
      vec3 silk=gold?(top?vec3(1.,.752,.186):vec3(.95,.604,.148)):
                     (top?vec3(.99,.926,.863):vec3(.756,.691,.604));
      pigment=silk*(.82+.108*fold+.126*coarse+.045*wave);
      pigment=mix(pigment,gold?vec3(1.,.904,.599):vec3(.99,.928,.864),.8*seam);
      micro=.00012*fold+.00004*pore+.00012*seam;
      sparkle*=.09+.74*seam;
      rough=.54-.155*fold;
      specColor=vec3(.056+.071*seam);
      sheen=.154;
    }else if(kind==54.){
      // Holographic film on alternating fan folds, with a foil edge.
      float phase=6.283*(uv.x+.27*uv.y+1.26*abs(dot(N,V)));
      pigment=.721+.266*cos(phase+vec3(0.,2.094,4.189));
      pigment=mix(pigment,vec3(.967,.902,.786),smoothstep(.96,.969,uv.y));
      rough=.234;
      specColor=.28*pigment;
    }else if(kind==55.||kind==56.||kind==57.){
      pigment=kind==55.?vec3(.858,.671,.909):vec3(1.,.768,.169);
      pigment*=.87+.17*uv.y+.09*pore;
      sheen=.21;
      micro=.00004*pore;
      rough=.493;
    }else if(kind==58.){
      pigment=vec3(.957,.959,.963)*(.923+.134*pore);
      rough=.714;
    }else if(mouthMap.w==36.&&kind==8.&&rest.z<0.){
      float x=abs(rest.x);
      float stitch=1.-smoothstep(.0004,.002,abs(x-.008));
      vec2 q=vec2(x,mod(rest.y+.021,.042)-.021);
      float button=1.-smoothstep(.0023,.0038,length(q));
      pigment*=1.-.272*stitch-.24*button;
      micro+=button*.00046+stitch*.00024;
      rough-=button*.32;
    }
    N=emboss(world,N,micro);
    rough=filterRoughness(N,rough);
    float depth=-(viewMatrix*vec4(world,1.)).z;
    float up=sat(.5+.5*N.y);
    float high=smoothstep(.29,.91,local.y);
    high=max(high,wearer*smoothstep(.14,.25,abs(rest.x)));
    float rim=pow(1.-sat(dot(N,V)),2.8);
    float access=mix(shelter.z,1.,high*.87);
    float h=(world.y-modelMatrix[3][1])/max(.001,length(modelMatrix[1].xyz));
    float shadow=nearbyShadow(world,N);
    float sun=smoothstep(-.103,.129,h-shelter.x);
    if(night<.999)sun*=directVisibility(world,N,1.);
    float stage=smoothstep(-.117,.169,h-shelter.y)*shelter.w;
    vec3 L=normalize(key);
    float blue=cue*theater;
    vec3 gel=mix(vec3(1.051,.799,.629),vec3(.18,.753,1.356),blue);
    float pulse=.76+.24*thump+.24*energy;
    vec3 beam=mix(show,gel,theater);
    vec3 ambient=mix(vec3(.357,.441,.561),vec3(.229,.259,.456),night)+vec3(.222,.246,.247)*up;
    ambient=mix(ambient,vec3(.14,.202,.373)+vec3(.091,.159,.31)*sat(dot(N,moonDirection)),nightfall);
    ambient+=spill*(.117+.522*night)*(.69-.479*N.y);
    ambient=mix(ambient,vec3(.116,.189,.416)+up*vec3(.071,.234,.376),blue);
    vec3 sunColor=vec3(1.13,.945,.762);
    vec3 light=mix(sunColor*sun,beam*(.91+.06*theater)*pulse*stage,night);
    vec3 main=normalize(mix(sunKey,L,night));
    if(castStep.z>0.)main=castAxis;
    float facing=dot(main,N);
    // A wider red lobe models light migrating across the terminator on
    // skin. Thin ears and fingertips transmit the stage light from behind.
    vec3 wrap=vec3(.068)+skin*vec3(.267,.17,.123);
    float thin=kind==2.?1.:kind==0.?smoothstep(.036,.086,uv.y):.18;
    vec3 transmitted=vec3(.294,.089,.031)*skin*thin*sat(-dot(main,V))*(.263+.737*rim);
    vec3 diffuse=clamp(facing*(1.-wrap)+wrap,0.,1.);
    // Soft sky occlusion and the wrapped component of skin scattering
    // stay continuous as a dancer turns through a pool of stage light.
    shadow*=mix(1.,.606+.394*smoothstep(.023,.471,facing),skin);
    vec3 fill=ambient*ambient*access*(1.-.146*shadow);
    vec3 occluded=mix(vec3(1.),vec3(.083)+vec3(.16,.089,.047)*skin,shadow);
    vec3 irradiance=fill+light*light*(diffuse+transmitted)*occluded;
    vec3 bounceL=normalize(vec3(-.836,.563,.559));
    vec3 bounce=mix(vec3(.346,.352,.434),vec3(.739,.516,.352),night);
    bounce=mix(bounce,vec3(.093,.458,1.06),blue);
    float stageWash=tidalWash(world);
    bounce=mix(bounce,vec3(.157,.546,.731),stageWash*(.83-.33*skin));
    irradiance+=bounce*bounce*.524*sat(.85*dot(bounceL,N)+.15);
    vec3 edge=tidalEdge(world,stageWash);
    vec3 kick=mix(vec3(.731,.562,.394),vec3(.372,.581,.979),night);
    kick=mix(kick,vec3(.126,.893,1.504),blue);
    kick=mix(kick,vec3(.247,.911,1.24),stageWash);
    float edgeLight=sat(dot(edge,N))*high;
    irradiance+=kick*kick*(.092+.417*rim)*edgeLight;
    vec3 specular=ggx(N,V,main,specColor,rough)*light*light;
    specular*=1.-.863*shadow;
    specular+=ggx(N,V,bounceL,specColor,rough)*bounce*bounce*.521;
    specular+=ggx(N,V,edge,specColor,rough)*kick*kick*.46*high;
    // Keep some warm light reflected from the lanterns and timber in
    // the foreground during the saturated blue cue. A broad off-axis
    // lobe preserves the modelling of the eyes, cheeks and mouth.
    float close=pov*night*max(blue,.37*nightfall)*(1.-smoothstep(.19,.894,distance(world,cameraPosition)));
    if(close>.001){
      vec3 soft=normalize(.83*V+vec3(-.454,.338,.072));
      float level=close*(.36+.64*high)*(.85+.15*up)*(1.-.39*shadow);
      vec3 indirect=level*vec3(.496,.246,.142);
      irradiance+=indirect*(.17+.83*sat(dot(N,soft)));
      specular+=indirect*.37*ggx(N,V,soft,specColor,max(.38,rough));
    }
    // Warm pools of light from the promenade fixtures. A broad upward
    // source gives faces a soft catchlight under the arch at sunset.
    float gate=pov*roam*night*(1.-.54*nightfall)*(1.-smoothstep(.44,1.41,depth));
    if(gate>.001){
      vec3 source=normalize(V*.72+vec3(.35,.246,.051));
      float mask=gate*(.44+.56*high)*(.39+.61*up)*(1.-.54*shadow);
      vec3 wash=vec3(.461,.372,.331)*mask;
      irradiance+=wash*(.14+.86*sat(dot(N,source)));
      specular+=wash*ggx(N,V,source,specColor,max(.34,rough))*.693;
    }
    #ifdef HEADWEAR
    if(kind==16.||kind==17.)specular/=1.+specular*9.7;
    if(kind==17.||(kind==16.&&cut==9.)){
      // Follow the tangent of each lock. The colourless surface lobe
      // and softer internal glint travel in opposite directions.
      vec3 tangent=normalize(combed+.00001*N);
      vec3 H=normalize(V+main);
      float tH=dot(tangent,H);
      float shift=(.148+glint)*dot(N,H);
      float primary=exp2(-44.*(tH-shift)*(tH-shift));
      float scatter=exp2(-23.*(tH+shift)*(tH+shift));
      vec3 comb=vec3(.022)*primary+.178*pigment*pigment*scatter;
      if(kind==16.)comb*=.23*smoothstep(.056,.419,uv.y)*(1.-smoothstep(.756,.95,uv.y));
      specular+=comb*light*light*(1.-.829*shadow)*sat(.38+.62*facing);
    }
    #else
    if(kind==6.)specular*=.26;
    #endif
    vec3 col=sqrt(max(vec3(.0),pigment*pigment*irradiance+specular));
    col+=rim*(sheen*(light*(1.-.623*shadow)+kick*edgeLight)+vec3(.047,.046,.059)*up);
    if((kind>=38.&&kind<=47.&&kind!=45.)||kind==50.)col+=reflection(N,V,main,light,beam,sparkle,shadow);
    if(kind==53.){
      vec3 R=reflect(-V,N);
      float sky=smoothstep(-.17,.32,R.y);
      float window=1.-smoothstep(.11,.27,length(uv-vec2(-.235,.284)));
      col+=mix(vec3(.043,.017,.066),vec3(.049,.157,.194),sky);
      col+=window*vec3(.16,.18,.193)+.41*reflection(N,V,main,light,beam,sparkle,shadow);
    }
    if(kind==21.){
      vec3 R=reflect(-V,N);
      col+=mix(vec3(.081,.061,.093),gel*.417,smoothstep(-.041,.298,R.y));
      col+=rim*light*.356;
    }
    if(eye){
      col+=eyeLight(N,V,main,bounceL,light,(local.xy-uv)/.00328);
      occ=.34+.66*occ;
    }
    col*=occ*(.671+.329*high);
    col+=emission;
    #ifdef GPU
      gNormal=N;gRoughness=rough;gSpecular=max(vec3(0.),specColor);gClass=3.;gReflect=smoothstep(.36,.12,rough)*.8*step(.05,specColor.g);
    #endif
    gl_FragColor=vec4(finish(atmosphere(col,depth,world.y)),coverage);
  }
`;

export function participant(U){
  const uniforms={...U};
  uniforms.fibres={value:fibres()};
  const define=(s,v)=>{uniforms[s]={value:v};return v};
  const joints=define('joints',Array.from({length:19},()=>new T.Matrix4()));
  const expression=define('expression',new T.Vector3()),gaze=define('gaze',new T.Vector2());
  const articulation=define('articulation',new T.Vector3());
  const curl=define('curl',new T.Vector2()),point=define('point',new T.Vector2());
  const trailing=define('trailing',new T.Vector3());
  const wearer=uniforms.wearer={value:0};
  define('cut',0);
  define('filming',-1);
  const trousers=define('trousers',new T.Vector3(.17,.208,.284));
  const dye=define('dye',new T.Vector4(0,-1,0,0));
  const key=define('key',new T.Vector3(-.31,.625,-.797)),spill=define('spill',new T.Vector3());
  const show=define('show',new T.Vector3(1.,.751,.589));
  const shelter=define('shelter',new T.Vector4(0,0,1,1));
  const tone=define('complexion',new T.Vector3());
  const eye=define('eyeMap',new T.Vector4()),mouth=define('mouthMap',new T.Vector4());
  // Rebind a single sampler when a pooled actor changes identity.
  define('soloFace',null);
  const iris=define('irides',new T.Vector3()),cheek=define('cheek',new T.Vector3());
  const hair=define('hairColor',new T.Vector3(.174,.103,.077));
  const skull=define('skull',new T.Vector3());
  const palm=define('palmFrame',new T.Matrix4());
  const features=define('features',new T.Vector4());
  const jewelry=define('jewelry',new T.Vector3());
  const cameraLift=define('cameraLift',new T.Vector4(0,0,0,0));
  define('beard',0);
  const tee=define('tee',new T.Vector3(.129,.189,.216)),accent=define('accent',new T.Vector3(.917,.539,.206));
  // Only hair cards use alpha testing. Keep discard out of both opaque
  // passes so covered skin and clothing can fail the early depth test.
  const material=(headwear,shadow)=>{
    const params={uniforms,vertexShader:vertex,side:T.DoubleSide,defines:castDefines(U,headwear?{HEADWEAR:1}:{})};
    if(!shadow)return new T.ShaderMaterial({...params,alphaToCoverage:headwear,fragmentShader:fragment});
    return new T.ShaderMaterial({...params,colorWrite:false,
      polygonOffset:true,polygonOffsetFactor:.78,polygonOffsetUnits:1,
      fragmentShader:`
        varying vec4 details;
        void main(){
          #ifdef HEADWEAR
          if(details.x==17.&&abs(details.z)>.713)discard;
          #endif
          gl_FragColor=vec4(1.);
        }`});
  };
  const skin=material(false,false),depth=material(false,true);
  const hairMaterial=material(true,false),hairDepth=material(true,true);
  for(const k of ['grin','voice','blink','grinN','voiceN','blinkN'])skin.defaultAttributeValues[k]=[0,0,0];
  skin.defaultAttributeValues.strength=[1,0,0];
  depth.defaultAttributeValues=skin.defaultAttributeValues;
  const mesh=new T.Mesh(undefined,skin);
  mesh.frustumCulled=false;
  const trim=new T.Mesh(undefined,hairMaterial);
  const wear=new T.Mesh(undefined,skin);
  const device=new T.Mesh(undefined,skin);
  device.visible=false;
  mesh.add(trim,wear,device);
  for(const item of [mesh,trim,wear,device]){
    item.frustumCulled=false;
    item.layers.enable(castLayer);
    item.userData={cast:item===trim?hairDepth:depth,visibleMaterial:item.material};
  }
  // The neutral mesh is shared. Put animated bounds on the instance so
  // each eye and shadow camera can skip objects outside its own frustum.
  // Leave culling off for the separate first-person travel rig.
  const body=new T.Sphere(),head=new T.Sphere(),phoneBound=new T.Sphere();
  const part=new T.Sphere();
  function encompass(p,j,r){
    part.center.copy(p).applyMatrix4(joints[j]);
    part.radius=r;
    body.union(part);
  }
  function measure(rest){
    body.makeEmpty();
    encompass(rest.skull,4,.184);
    for(let m=0;m<2;m++){
      const s=rest.sides[m],i=5+7*m;
      encompass(s.ankle,i+6,.139);
      encompass(s.knee,i+5,.096);
      encompass(s.elbow,i+2,.074);
      encompass(s.wrist,i+3,.147);
    }
    if(!trim.geometry.boundingSphere)trim.geometry.computeBoundingSphere();
    head.copy(trim.geometry.boundingSphere).applyMatrix4(joints[4]);
    part.copy(trim.geometry.boundingSphere).applyMatrix4(joints[2]);
    head.union(part);
    head.radius+=.042+trailing.length();
    if(device.visible){
      if(!device.geometry.boundingSphere)device.geometry.computeBoundingSphere();
      phoneBound.copy(device.geometry.boundingSphere).applyMatrix4(joints[15]);
    }
    mesh.boundingSphere=wear.boundingSphere=body;
    trim.boundingSphere=head;
    device.boundingSphere=phoneBound;
    mesh.frustumCulled=wear.frustumCulled=trim.frustumCulled=device.frustumCulled=true;
  }
  function record(person,venue){
    uniforms.filming.value=venue;
    device.visible=venue>=0;
    if(device.visible)device.geometry=phone(person);
  }
  function select(person,index,lod=0,style=faces[index].build,shades=false,seed=0,jewels=0){
    const face=faces[index];
    uniforms.cut.value=person.cut;
    const shape=(index+1)*1.786+seed*.091;
    features.set(.064*Math.sin(shape),.107*Math.cos(shape*1.866),
      .058*Math.sin(shape*2.483),.904*Math.cos(shape*1.364));
    if(person.cut===8){
      features.set(.021,-.108,-.047,-.218);
      style=10;shades=false;
      hair.set(.101,.063,.059);
    }
    if(person.cut===9){
      features.set(.033,.041,.005,.186);
      style=11;shades=false;
      hair.set(.102,.074,.071);
      jewels=0;
    }
    if(index===34){features.set(.053,-.086,.012,-.214);style=12}
    if(index===35){features.set(.011,-.061,-.032,-.316);style=13}
    if(index===36){features.set(.086,.048,-.046,-.139);style=14}
    uniforms.soloFace.value=(index>=34?U.visitors:person.cut===9?U.cj:U.mali)?.value??null;
    uniforms.beard.value=face.beard;
    jewelry.set(jewels===4?0:1,person.female&&Math.sin(9.11*seed)>.31?.959:0,
      jewels===3?Math.sign(Math.sin(5.77*seed)):0);
    if(person.cut===8)jewelry.set(1,.902,0);
    mesh.geometry=person.shapes[lod]();
    skull.fromArray(person.joints.head);
    palm.copy(handFrame(person));
    trim.geometry=groom(person,style,lod,shades);
    wear.geometry=accessories(person,lod,index>=34?index:jewels);
    // A standing guest spans about 110 to 160 shadow texels on Lite
    // and High. Use the same dressed figure with fewer interior faces
    // in that pass. Preserve the hair cards, handset and player's hands.
    const simplify=lod===0&&!wearer.value;
    mesh.userData.shadowShape=simplify?person.shapes[1]():null;
    wear.userData.shadowShape=simplify?accessories(person,1,index>=34?index:jewels):null;
    eye.fromArray(face.eye);mouth.fromArray(face.mouth);iris.fromArray(face.iris);
    cheek.fromArray(face.tone);tone.copy(cheek);
  }
  return {mesh,trim,device,record,measure,joints,cameraLift,key,show,expression,articulation,gaze,select,shelter,spill,tone,hair,tee,accent,curl,point,trousers,dye,wearer,trailing};
}
