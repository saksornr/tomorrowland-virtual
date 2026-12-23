import {T} from './model.js';
import {triangleShader,seaObjects,moored} from './precision.js';
import {rayShader} from './tracing.js';
import {head} from './lighting.js';
import {moonShader} from './moon.js';
import {principalWaves} from './swell.js';
import {fieldMap} from './geography.js';

// Linear sky rays and ocean-plane intersections keep the reef and reflected
// sky locked to the same world as the player orbits or descends to a venue.
export function ocean(scene,uniforms,dusk,day){
  const horizon={value:.169};
  for(const map of [dusk,day]){
    map.wrapS=T.MirroredRepeatWrapping;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.magFilter=T.LinearFilter;
  }
  const material=new T.ShaderMaterial({
    uniforms:{...uniforms,horizon,dusk:{value:dusk},day:{value:day},shore:{value:fieldMap()}},
    depthWrite:false,depthTest:true,
    vertexShader:`
      varying vec3 ray;
      varying float rise;
      void main(){
        #ifdef GPU
          vec2 p=position.xy*1.05;
        #else
          vec2 p=position.xy;
        #endif
        vec2 coord=p+projectionMatrix[2].xy;
        rise=coord.y/projectionMatrix[1][1];
        ray=vec3(coord.x/projectionMatrix[0][0],rise,-1.)*mat3(viewMatrix);
        gl_Position=vec4(p,1.,1.);
      }`,
    fragmentShader:head+rayShader+triangleShader+`
      uniform sampler2D shore,dusk,day;
      uniform mat4 boatFrame[${seaObjects}];
      uniform vec4 launch;
      uniform vec4 burstLight[2];
      uniform vec3 burstColor[2];
      uniform vec3 boatPosition[${seaObjects}];
      uniform vec3 jibColor[${moored}];
      uniform int boatRoot[${seaObjects}],boatCount;
      // Keep parameter t in world units. Transform the direction with w=0
      // and do not normalize after the inverse scale.
      vec4 boatRay(vec3 P,vec3 d,float limit){
        vec4 hit=vec4(0.);
        for(int i=0;i<boatCount;i++){
          vec3 diff=boatPosition[i]-P;
          if(i>${moored})diff.y+=.403;
          float along=clamp(dot(diff,d),0.,limit);
          vec3 gap=diff-along*d;
          float radiusSquared=i<${moored}?8.91:i==${moored}?.147:.343;
          if(dot(gap,gap)>radiusSquared)continue;
          mat4 frame=boatFrame[i];
          vec3 local=(frame*vec4(P,1.)).xyz;
          vec3 ray=(frame*vec4(d,0.)).xyz;
          vec4 c=meshRay(boatRoot[i],local,ray,limit,jibColor[min(i,${moored-1})]);
          if(c.w>0.){hit=c;limit=c.w;}
        }
        return hit;
      }
      uniform float horizon;
      varying vec3 ray;
      varying float rise;
      // High, wind-sheared cloud at the edge of the sun. Project the
      // weather field onto a shallow curved layer to avoid stretching it
      // into a single row of pixels as the eye approaches the horizon.
      float vapor(vec2 p){
        vec4 a=texture2D(noiseMap,(p+.5)/256.);
        vec4 b=texture2D(noiseMap,(p*2.17+a.gb*.719+.5)/256.);
        vec4 c=texture2D(noiseMap,(p*5.68+b.ra*1.357+.5)/256.);
        vec4 d=texture2D(noiseMap,(p*13.79+c.rg*1.781+.5)/256.);
        return a.r*.39+b.g*.28+c.b*.21+d.a*.12;
      }
      // Fold the mirrored panorama before computing texture derivatives.
      // This avoids a one-pixel strip of the coarsest mip at the rear seam.
      vec2 skyUV(vec2 p){
        p.x=1.-abs(fract(.5*p.x)*2.-1.);
        return p;
      }
      vec3 goldenHour(vec3 look,vec3 cloud,vec3 cirrus,float az,float altitude){
        vec2 longUV=vec2(az+.462+.00078*t,.259+altitude*1.875);
        vec3 detail=texture2D(day,skyUV(longUV)).rgb;
        float wide=smoothstep(.204,.491,altitude);
        detail=mix(detail,cloud,wide);
        float angle=length(look-sunsetSun);
        float mask=smoothstep(.349,.939,detail.r+.067*cirrus.r-.091*detail.b);
        float height=smoothstep(.016,.237,altitude);
        vec3 upper=mix(vec3(.934,.391,.133),vec3(.215,.249,.414),height);
        upper=mix(upper,vec3(.086,.156,.291),smoothstep(.28,.761,altitude));
        vec3 sky=mix(upper,vec3(.957,.459,.229),mask*.81);
        sky+=vec3(.753,.671,.509)*(detail.g-.647)*.73;
        sky+=vec3(.336,.238,.271)*(cirrus.r-.497)*.39;
        vec2 proj=look.xz/(.224+max(.0,look.y));
        vec2 wind=vec2(.0079,-.0031)*t;
        vec2 uv=mat2(.824,.567,-.567,.824)*proj*vec2(5.73,9.136)+wind;
        float column=vapor(uv);
        float thickness=smoothstep(.381,.753,column)*smoothstep(.009,.134,altitude);
        float shadow=vapor(uv+vec2(-.093,-.23));
        float silver=sat(.59+2.06*(column-shadow));
        vec3 vaporLight=mix(vec3(.297,.223,.289),vec3(1.293,.596,.216),silver);
        sky=mix(sky,vaporLight,thickness*.537);
        // Keep a white-hot centre. A thin edge of cloud absorbs red last.
        float disk=1.-smoothstep(.0051,.0063,angle);
        float glare=.043/(.049+angle)+.921*exp(-angle*33.);
        float halo=exp(-angle*139.)*.629+disk*2.97;
        sky+=vec3(1.,.632,.247)*glare*(1.-.531*thickness);
        sky+=vec3(1.,.902,.677)*halo*(1.-.46*thickness);
        return sky;
      }
      ${moonShader}
      // Cloud relief comes from two exposures of the same landscape. Sample
      // in angular coordinates, with parallax-free drift only above the hills.
      vec3 skyColor(vec3 look,float az,float el,float midnight){
        float v=.121+el*mix(.83,2.91,mapView);
        v=v>.121?v:.121*exp((v-.121)/.121);
        float clouds=smoothstep(.21,.39,v);
        // At ground level let the original sky span a half turn. Warp the
        // opposite half gently to vary the mountain silhouettes across bays.
        float rear=roam*smoothstep(-.59,.98,look.z);
        float longitude=mix(az+.5,.5*az+.65,roam)+rear*(.12*look.x+.043*sin(9.*look.x));
        vec2 uv=vec2(longitude+.00053*t*clouds,v+.023*rear*clouds*sin(13.*look.x));
        vec3 noon=texture2D(day,skyUV(uv)).rgb;
        vec3 twilight=texture2D(dusk,skyUV(uv)).rgb;
        if(nightfall>.999)return moonSky(look,el,twilight);
        float high=smoothstep(.3,.94,v);
        vec3 sky=mix(noon,twilight,night);
        sky*=mix(vec3(1.),vec3(.8,.86,.99),high);
        sky*=mix(vec3(1.),vec3(.108,.143,.226),midnight);

        if(theater+roam>.001){
          float altitude=asin(clamp(look.y,-1.,1.));
          // Remap only the rear hemisphere so the wrap is an integral
          // number of mirrored periods. Keep the forward cloud composition.
          float arc=az*.72-sign(az)*.44*smoothstep(.885,2.,abs(az));
          vec2 q=vec2(arc+.52,altitude*.704+.246);
          q.x+=t*.00069;
          vec3 cloud=texture2D(day,skyUV(q)).rgb;
          vec3 cirrus=texture2D(dusk,skyUV(q+vec2(.084,-.037))).rgb;
          vec3 hazeDay=mix(vec3(.933,.94,.96),vec3(.173,.445,.689),smoothstep(-.1,1.,altitude));
          float glare=1.-sat(dot(look,sunKey));
          vec3 blue=mix(hazeDay,cloud*vec3(.939,1.,1.04),.69);
          blue+=vec3(1.,.916,.746)*(.35*exp(-glare*8.)+1.54*exp(-glare*115.));
          vec3 sunset=goldenHour(look,cloud,cirrus,az,altitude);
          vec3 concert=mix(blue,mix(sunset,sky,cue),night);
          float sunsetView=1.-smoothstep(.1,1.43,length(look-sunsetSun));
          float openSky=.184+.736*sunsetView;
          float blend=theater*smoothstep(-.177,-.041,el);
          blend+=roam*mix(.41,openSky,night)*smoothstep(-.019,.072,el);
          sky=mix(sky,concert,blend);
        }
        // Fade to a tangent-plane cloud layer above the zenith of the
        // panoramic photographs so the verticals never meet at a pinhole.
        if(look.y>.794){
          float mist=vapor(look.xz*vec2(8.23,5.13)+vec2(.0091*t,3.57));
          vec3 noonTop=mix(vec3(.084,.294,.627),vec3(.649,.789,.858),smoothstep(.44,.751,mist));
          vec3 duskTop=mix(vec3(.046,.063,.159),vec3(.387,.169,.228),smoothstep(.493,.829,mist));
          duskTop*=mix(vec3(1.),vec3(.179,.218,.379),midnight);
          sky=mix(sky,mix(noonTop,duskTop,night),smoothstep(.794,.994,look.y));
        }
        vec2 star=vec2(az,v)*vec2(1409.,583.);
        float point=step(.9985,hash(floor(star)))*exp(-dot(fract(star)-.5,fract(star)-.5)*9.);
        sky+=point*night*(1.-theater*(1.-cue))*smoothstep(.21,.63,v)*.43;
        if(nightfall>.001)sky=mix(sky,moonSky(look,el,twilight),nightfall);
        return sky;
      }

      // A gravity wave returns its elevation and both partial derivatives.
      // Remove unresolved modes before computing Fresnel to avoid glitter
      // crawling along wave crests as the camera moves.
      vec3 wave(vec2 p,vec2 k,float amp,float offset,float footprint){
        float frequency=length(k);
        float phase=dot(k,p)+offset-t*sqrt(1.21*frequency);
        amp*=1.-smoothstep(.61,3.24,footprint*frequency);
        return amp*vec3(sin(phase),cos(phase)*k);
      }
      vec3 oceanSurface(vec2 p,float footprint){
        ${principalWaves}
        if(fx>.5){
          a+=wave(p,vec2(6.71,12.89),.0029,5.12,footprint);
          a+=wave(p,vec2(-11.24,18.97),.0017,2.41,footprint);
          a+=wave(p,vec2(4.73,27.69),.0011,4.74,footprint);
        }
        return a;
      }
      float streak(vec2 p,vec2 anchor,vec2 look,float width,float falloff){
        vec2 a=p-anchor;
        float z=-dot(a,look);
        float x=dot(a,vec2(look.y,-look.x))/(width+max(0.,z)*.074);
        return exp(-x*x*1.82-abs(z)*falloff)*smoothstep(-.62,.71,z);
      }
      void main(){
        vec3 look=normalize(ray);
        float az=atan(look.x,-look.z)*.63661977;
        float el=pov>.5?asin(clamp(look.y,-1.,1.)):atan(rise)-horizon;
        float midnight=max(nightfall,night*cue*(1.-mapView)*(1.-smoothstep(.192,.383,haze)));
        vec3 panorama=skyColor(look,az,el,midnight);
        if(roam>.5)for(int i=0;i<2;i++){
          vec3 toShell=burstLight[i].xyz-cameraPosition;
          float angle=max(0.,1.-dot(look,normalize(toShell)));
          panorama+=burstColor[i]*burstLight[i].w*.179*exp(-angle*83.);
        }
        if(el>0.||look.y>-.002){
          #ifdef GPU
            gWorld=cameraPosition+look*9000.;
          #endif
          gl_FragColor=vec4(finish(panorama),1.);
          return;
        }
        float distanceToSea=-cameraPosition.y/look.y;
        vec2 p=cameraPosition.xz+look.xz*distanceToSea;
        float footprint=distanceToSea/pixels;
        vec2 lv=look.xz/max(.0001,length(look.xz));
        vec2 wind=vec2(.12*t,-.21*t);
        vec4 chop=texture2D(noiseMap,((p+wind*.23)*.591+.5)/256.);
        // Close to the helm a wave must meet the point sampled on the
        // boat. Reduce phase distortion and refine the sightline once.
        vec3 swell=oceanSurface(p+chop.rg*.44*smoothstep(3.,12.,distanceToSea),footprint);
        if(distanceToSea<6.&&look.y<-.036){
          vec3 refined=oceanSurface(p+look.xz*swell.x/look.y,footprint);
          swell=mix(refined,swell,smoothstep(3.,6.,distanceToSea));
        }
        p+=look.xz*swell.x/look.y;
        vec4 ripple=texture2D(noiseMap,((p+wind)*vec2(3.1,8.3)+chop.ba*1.72)/256.);
        vec4 micro=texture2D(noiseMap,((p-wind*.47)*vec2(14.,28.)+ripple.gb*1.89)/256.);
        vec2 slope=swell.yz+(ripple.xy-.5)*vec2(.152,.253)+(micro.xy-.5)*vec2(.145,.213);
        vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
        float facing=sat(dot(N,-look));
        vec3 reflected=reflect(look,N);
        float fresnel=.0204+.9796*pow(1.-facing,5.);
        float strand=texture2D(shore,p/64.+.5).r;
        float reef=sat(strand+.25*(chop.r-.5)+.083*(ripple.z-.5));
        // Estimate optical depth through the reef along the refracted ray.
        // Sand reflects light through the water twice, with red absorbed first.
        vec3 transmitted=refract(look,N,1./1.333);
        float height=.16+6.6*pow(1.-reef,1.65);
        vec3 T=exp(-vec3(1.74,.674,.483)*height*(1.+.81/max(.55,-transmitted.y)));
        vec3 deep=mix(vec3(.024,.221,.302),vec3(.014,.057,.119),night);
        vec3 sand=mix(vec3(.47,.868,.786),vec3(.047,.332,.38),night);
        vec3 under=deep*(1.-T)+sand*T;
        if(strand>.28){
          vec2 bed=p+transmitted.xz*height;
          vec4 cell=texture2D(noiseMap,(bed*4.1+wind*.62+chop.rg*2.8)/256.);
          vec2 focus=abs(cell.rg-cell.ba+slope*.58);
          float lace=exp(-min(focus.x,focus.y)*26.);
          under+=vec3(.108,.224,.172)*lace*T*(1.11-.73*night);
        }
        under*=.914+.167*chop.g+.126*(ripple.w-.5);
        // Surface roughness broadens the environment reflection. Map the
        // reflected ray to the sky itself, including its band of distant hills.
        float angle=atan(reflected.x,-reflected.z)*.63661977;
        float v=.127+asin(clamp(reflected.y,.0,1.))*.839;
        vec2 sampleUV=vec2(mix(angle+.5,angle*.5+.65,roam),v);
        float lod=clamp(2.1+footprint*16.,2.,6.);
        vec3 reflection=mix(textureLod(day,sampleUV,lod).rgb,textureLod(dusk,sampleUV,lod).rgb,night);
        vec3 waterPoint=vec3(p.x,max(.028,swell.x+.044),p.y);
        float skyAccess=1.,contact=0.;
        if(rt>.5 && theater<.5 && abs(p.x)<40. && abs(p.y)<35.){
          #ifndef GPU
          vec3 hit=sceneRay(waterPoint,reflected,31.,false);
          vec4 sail=boatRay(waterPoint,reflected,hit.y);
          if(sail.w>.0||hit.x>.5){
            vec3 image=sail.w>.0?sail.rgb:glossyLight(hit,waterPoint,reflected,reflection);
            float dist=sail.w>.0?sail.w:hit.y;
            contact=1.-smoothstep(.03,1.42,dist);
            reflection=image;
            fresnel+=.153+.059*contact;
            skyAccess=.14;
          }
          #endif
          if(night<.99){
            vec3 vis=sceneRay(waterPoint,sunKey,10.,true);
            if(boatRay(waterPoint,sunKey,4.5).w>.0)vis.z=0.;
            under*=1.-.451*(1.-vis.z)*(1.-night);
          }
        }
        // A rolling, broken meniscus at moored hulls even without tracing.
        float hull=0.;
        for(int i=0;i<${moored};i++){
          vec2 rel=boatPosition[i].xz-p;
          if(dot(rel,rel)<3.24){
            vec2 local=(boatFrame[i]*vec4(waterPoint,1.)).xz;
            float beam=.281*clamp(1.+.221*local.y,.68,1.32);
            float radius=length(local/vec2(beam,1.237));
            hull=max(hull,1.-smoothstep(.958,1.47,radius));
          }
        }
        float grazing=pow(1.-sat(-look.y),2.);
        fresnel+=.039+.159*grazing;
        #ifdef GPU
        // The traced reflection arrives later, over the light from below.
        vec3 color=under*(1.-.467*hull)*(1.-fresnel);
        #else
        vec3 color=mix(under*(1.-.501*contact-.467*hull),reflection,sat(fresnel));
        #endif
        // A broad lobe catches the western sky, with a brighter core of
        // sub-pixel sun reflections on those ripples facing the observer.
        vec3 west=normalize(vec3(-.147,mix(.271,.076,night),-1.));
        west=mix(west,sunsetSun,roam*night);
        west=mix(west,sunKey,clockSky);
        float sunDot=sat(dot(reflected,west));
        float spark=pow(sunDot,497.)*1.637+pow(sunDot,43.)*.489;
        color+=mix(vec3(1.46,1.14,.71),vec3(1.,.383,.214),night)*spark*skyAccess*(1.-.58*night)*(1.-nightfall);
        float glint=pow(sat(.463+.927*slope.y+.46*(ripple.y-.38)),5.);
        color+=vec3(.232,.419,.494)*glint*(1.-night*.69);
        // Broken wave fronts follow the distance field, with patches of
        // aerated water left behind the more energetic breakers.
        float breakZone=smoothstep(.763,.984,strand);
        float front=strand*5.83+swell.x*2.19+.34*chop.r+.115*ripple.r-.117*t;
        float crest=1.-smoothstep(.022,.193,abs(fract(front)-.52));
        float bubbles=smoothstep(.39,.81,.449*ripple.z+.551*micro.b);
        float spray=breakZone*(crest*(.28+.691*bubbles)+.71*bubbles*smoothstep(.848,.994,reef));
        spray+=hull*bubbles*.412;
        for(int i=${moored+1};i<boatCount;i++){
          vec2 rel=p-boatPosition[i].xz;
          if(dot(rel,rel)>.381)continue;
          float d=length(rel)+.039*(chop.b-.5)+.024*swell.y;
          color*=.49+.51*smoothstep(.098,.326,d);
          float bead=1.-smoothstep(.009,.058,abs(d-.147));
          spray+=bead*(.208+.59*bubbles);
        }
        if(launch.w>.0){
          vec2 rel=p-launch.xy;
          vec2 aft=vec2(sin(launch.z),cos(launch.z));
          float a=dot(aft,rel),x=abs(dot(rel,vec2(aft.y,-aft.x)));
          float wake=max(.0,launch.w-.025);
          float width=.095+.324*max(0.,a);
          float keel=length(vec2(x/.172,a/.341));
          color*=.69+.31*smoothstep(.72,1.45,keel);
          float hullLine=length(vec2(x/(.079*clamp(1.+a,.65,1.35)),a/.24));
          spray+=(1.-smoothstep(.978,1.42,hullLine))*(.151+.454*bubbles);
          float trail=exp(-abs(x-width+.062*(ripple.g-.5))*24./(1.+a*a*.3));
          trail+=.764*(1.-smoothstep(0.,width,x));
          trail*=smoothstep(-.197,.219,a)*(1.-smoothstep(.113,.39+wake*.221,a));
          spray+=trail*(.249+.924*bubbles+.346*micro.g)*min(1.,wake*1.8);
        }
        if(roam>.5)for(int i=0;i<2;i++){
          vec3 light=normalize(burstLight[i].xyz-waterPoint);
          float lobe=pow(sat(dot(light,reflected)),63.);
          color+=burstColor[i]*burstLight[i].w*lobe*skyAccess*(.16+.71*fresnel);
        }
        color=mix(color,mix(vec3(.816,.921,.882),vec3(.163,.426,.485),night),sat(spray));
        // At low incidence the sky dominates Fresnel. Attenuate that
        // reflection too where the hull blocks its view of the sky.
        color*=1.-hull*(.273+.478*grazing);
        vec2 pos=p+vec2(lv.y,-lv.x)*(slope.x*6.+slope.y*2.57);
        vec3 lights=vec3(1.,.474,.125)*(streak(pos,vec2(0.,13.82),lv,1.21,.31)
          +streak(pos,vec2(19.57,-6.76),lv,.68,.234)+streak(pos,vec2(-18.,.55),lv,1.05,.37)
          +streak(pos,vec2(17.74,3.72),lv,1.05,.37));
        lights+=vec3(.92,.121,.43)*streak(pos,vec2(-9.,10.),lv,2.16,.208);
        lights+=vec3(.37,.099,.98)*streak(pos,vec2(7.8,10.8),lv,2.36,.21);
        lights+=vec3(.041,.52,.96)*streak(pos,vec2(16.,1.46),lv,1.93,.21);
        float facets=smoothstep(.511,.857,.51*ripple.g+.29*micro.x+.26*chop.r+.953*slope.y);
        color+=lights*night*(.069+.649*facets+1.38*glint)*(.89+.25*thump);
        color*=mix(vec3(1.),vec3(.192,.28,.424),midnight);
        if(nightfall>.001){
          float beam=sat(dot(moonDirection,reflected));
          float glimmer=pow(beam,913.)*1.634+pow(beam,86.)*.371;
          float trace=glimmer*skyAccess*(.18+.82*fresnel);
          color+=nightfall*(trace*vec3(.622,.862,1.16)+.374*lights*facets);
          color+=vec3(.029,.176,.246)*nightfall*sat(spray);
        }
        // The coloured afterglow spreads over the whole distant stretch
        // of sea, leaving the wind-ruffled foreground in deep blue shadow.
        float path=exp(-abs(az+.063+roam*.237+slope.x*.76)*5.9);
        color+=vec3(.28,.084,.041)*path*night*(1.-nightfall)*(.127+facets)*smoothstep(-.76,-.143,el);
        float farSea=smoothstep(-.241,.007,el);
        #ifdef GPU
          gWorld=vec3(p.x,swell.x,p.y);
          gNormal=N;gClass=2.;gSpecular=vec3(.0204);
          gRoughness=clamp(.045+footprint*.55,.045,.34);
          gReflect=(1.-farSea)*(1.-sat(spray))*(1.-hull*(.273+.478*grazing));
          farSea=farSea*farSea;
        #endif
        color=mix(color,panorama,farSea);
        gl_FragColor=vec4(finish(color),1.);
      }`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);
  mesh.frustumCulled=false;mesh.renderOrder=97;
  scene.add(mesh);
  return horizon;
}
