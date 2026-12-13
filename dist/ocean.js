import {T,PI,TAU,cos,sin,clamp,random} from './model.js';
import {triangleShader} from './precision.js';
import {rayShader} from './tracing.js';
import {head} from './lighting.js';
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
        vec2 coord=position.xy+projectionMatrix[2].xy;
        rise=coord.y/projectionMatrix[1][1];
        ray=vec3(coord.x/projectionMatrix[0][0],rise,-1.)*mat3(viewMatrix);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:head+rayShader+triangleShader+`
      uniform sampler2D shore,dusk,day;
      uniform mat4 boatFrame[7];
      uniform vec3 boatPosition[7];
      uniform int boatRoot[7];
      // Keep parameter t in world units. Transform the direction with w=0
      // and do not normalize after the inverse scale.
      vec4 boatRay(vec3 P,vec3 d,float limit){
        vec4 hit=vec4(0.);
        for(int i=0;i<7;i++){
          vec3 diff=boatPosition[i]-P;
          float along=clamp(dot(diff,d),0.,limit);
          vec3 gap=diff-along*d;
          if(dot(gap,gap)>8.91)continue;
          mat4 frame=boatFrame[i];
          vec3 local=(frame*vec4(P,1.)).xyz;
          vec3 ray=(frame*vec4(d,0.)).xyz;
          vec4 c=meshRay(boatRoot[i],local,ray,limit);
          if(c.w>0.){hit=c;limit=c.w;}
        }
        return hit;
      }
      uniform float horizon;
      varying vec3 ray;
      varying float rise;
      vec3 sky(vec2 uv){
        vec3 c=texture2D(dusk,uv).rgb;
        vec3 d=texture2D(day,uv).rgb;
        return mix(d,c,night);
      }
      float streak(vec2 v,vec2 anchor,vec2 look,float radius,float depth){
        vec2 a=v-anchor;
        float z=-dot(a,look);
        float x=abs(a.x*look.y-a.y*look.x);
        float d=x/(radius+z*.11);
        return exp(-d*d*1.65-abs(z)*depth)*smoothstep(-.4,1.,z);
      }
      void main(){
        vec3 look=normalize(ray);
        float horizontal=atan(look.x,-look.z)*.63661977+.5;
        float elevation=atan(rise)-horizon;
        float vertical=.121+elevation*mix(.68,2.91,mapView);
        float stars=step(.9987,hash(floor(vec2(horizontal,vertical)*vec2(1397.,593.))));
        // Compress the bottom of the distant panorama smoothly so a single
        // row of pixels never stretches into vertical streaks on the ocean.
        float atlasV=vertical>.121?vertical:.121*exp((vertical-.121)/.121);
        vec3 skyColor=sky(vec2(horizontal,atlasV));
        // A sunlit veil and cooler zenith in the front-of-stage daylight shot.
        float sunward=1.-smoothstep(.033,.955,horizontal);
        float air=sat(.193+elevation*.947-.459*sunward);
        vec3 noon=mix(vec3(.881,.874,.858),vec3(.278,.558,.681),air);
        noon=mix(noon,vec3(1.,.988,.969),.934*pow(sunward,1.53));
        noon=mix(noon,skyColor,.036+.055*smoothstep(.73,1.3,elevation));
        skyColor=mix(skyColor,noon,(1.-night)*theater*smoothstep(-.16,-.016,elevation));
        float midnight=night*cue*(1.-mapView)*(1.-smoothstep(.192,.383,haze));
        skyColor=mix(skyColor,skyColor*vec3(.078,.082,.126),midnight);
        vec3 sunset=mix(vec3(.913,.511,.239),vec3(1.,.842,.553),smoothstep(-.024,.177,elevation));
        sunset+=vec3(.081,.069,.087)*max(0.,.67-abs(horizontal-.49));
        sunset+=(skyColor-vec3(.659,.332,.425))*.096;
        vec3 west=mix(vec3(.96,.549,.23),vec3(1.,.823,.592),smoothstep(-.056,.171,elevation));
        west+=vec3(.077,.093,.103)*(sunward-.38)*smoothstep(-.01,.156,elevation);
        west-=vec3(.108,.128,.097)*smoothstep(.31,.892,horizontal)*smoothstep(.025,.292,elevation);
        west+=(skyColor-vec3(.562,.281,.42))*.119;
        sunset=mix(sunset,west,fan);
        vec2 uvCloud=vec2(horizontal*8.,elevation*39.);
        float alt=noise(uvCloud*vec2(.481,.81)+vec2(.007*t,3.));
        float cirrus=noise(uvCloud*vec2(1.274,2.7)+alt*1.094+.013*t);
        float cloud=(alt-.5)*.222+(cirrus-.5)*.094;
        sunset+=vec3(.012,-.043,-.073)*smoothstep(-.033,.194,elevation)+vec3(.192,.326,.383)*cloud;
        sunset*=mix(vec3(1.01,.951,.872),vec3(1.),smoothstep(.04,.218,elevation));
        skyColor=mix(skyColor,sunset,night*(1.-cue)*theater*smoothstep(-.154,-.039,elevation));
        skyColor+=vec3(.746,.713,.691)*theater*(1.-night)*(.096*cloud+.047*sunward);
        skyColor+=stars*night*(1.-theater*(1.-cue))*smoothstep(.24,.79,vertical)*.26;
        if(elevation>0.||look.y>-.001){gl_FragColor=vec4(skyColor,1.);return;}
        vec2 p=cameraPosition.xz-look.xz*cameraPosition.y/look.y;
        vec2 lv=normalize(look.xz);
        // Wind ripples have a preferred direction, and appear foreshortened
        // towards the horizon. Blend the two components before reflection.
        vec2 wind=vec2(.986,-.167);
        vec2 uv=vec2(dot(p,wind),dot(p,vec2(-wind.y,wind.x)));
        vec2 q=uv*vec2(1.255,4.19);
        float h=noise(q+vec2(.526,.109)*t);
        float d=noise(uv*.413-.056*t);
        float wave=noise(q*vec2(2.78,3.67)+vec2(.39*t,-.51*t)+h*.78);
        float cap=noise(q*vec2(4.8,10.)+t*vec2(.57,.88)+wave*1.45);
        float swell=.48*sin(dot(uv,vec2(2.16,6.83))+d*3.68-.917*t)+.52*sin(dot(uv,vec2(-1.01,9.3))+t*1.27+3.47*wave);
        float s=.034*(wave-.5)+.033*(h-.5)+.017*(cap-.5)+swell*.009;
        float strand=texture2D(shore,p/64.+.5).r;
        float reef=sat(strand+(d-.48)*.159+(h-.5)*.114);
        float shallow=smoothstep(.18,1.,reef);
        float light=smoothstep(.69,.99,reef);
        float sheen=smoothstep(.61,.84,cap*.54+.27*wave+.26*h);
        vec3 seaDay=mix(vec3(.013,.308,.474),vec3(.071,.74,.699),shallow)+vec3(.35,.21,.13)*light;
        vec3 seaNight=mix(vec3(.018,.061,.142),vec3(.009,.226,.299),shallow)+vec3(.025,.169,.158)*light;
        vec3 color=mix(seaDay,seaNight,night)*(1.+s*3.98+(h-.5)*.16+(d-.5)*.27);
        float reflectY=.226+min(.593,-elevation*1.63+s*1.39);
        vec2 reflectUV=vec2(horizontal+s*.919,reflectY);
        // Extended light sources give long glints instead of sharp-edged
        // bands. A deeper refracted blue remains visible between wavelets.
        vec3 skyReflection=mix(texture2D(day,reflectUV,1.773).rgb,
            texture2D(dusk,reflectUV,1.41).rgb,night);
        float along=exp(6.72*elevation);
        float fresnel=pow(1.-min(1.,abs(look.y)),3.);
        float skyAmount=.067+.222*fresnel+along*(.383+night*.273);
        color=mix(color,skyReflection,sat(skyAmount+s*2.31-.092*shallow));
        float glint=pow(sat(.486+.44*swell+.766*(cap-.497)+.493*(wave-.51)),7.);
        float sunColumn=exp(-abs(horizontal-.421+s*2.97)*8.72);
        color+=vec3(1.,.876,.654)*glint*(.041+.56*sunColumn)*(.35+.65*along)*(1.-.689*night);
        float swellEdge=pow(sat(.44+.361*swell+.281*h),6.);
        color+=vec3(.032,.17,.239)*swellEdge*(.141+.581*shallow);
        color+=vec3(.99,.43,.192)*exp(-abs(horizontal-.452+s)*14.)*along*(.11+.87*sheen);
        color+=vec3(.3,.533,.63)*sheen*(.087+.18*(1.-night)+.11*along);
        float surf=fract(strand*4.9+h*.176+wave*.176+.14*cap-.056*t);
        float lace=(1.-smoothstep(.012,.136,abs(surf-.49)))*smoothstep(.728,.977,strand);
        float froth=sat(lace*.79+smoothstep(.894,1.012,reef)*(.45+.49*cap));
        color=mix(color,mix(vec3(.852,.976,.916),vec3(.117,.62,.72),night),froth);
        vec2 pos=p+vec2(lv.y,-lv.x)*(h*.95+wave*1.55+cap*.91-1.7);
        vec3 lights=vec3(1.,.474,.125)*(streak(pos,vec2(0.,13.82),lv,1.42,.38)
          +streak(pos,vec2(19.57,-6.76),lv,.62,.234)+streak(pos,vec2(-18.,.55),lv,1.05,.37)
          +streak(pos,vec2(17.74,3.72),lv,1.05,.37));
        lights+=vec3(.92,.121,.43)*streak(pos,vec2(-9.,10.),lv,2.16,.208);
        lights+=vec3(.37,.099,.98)*streak(pos,vec2(7.8,10.8),lv,2.36,.21);
        lights+=vec3(.041,.52,.96)*streak(pos,vec2(16.,1.46),lv,1.93,.21);
        float wavelet=smoothstep(.406,.81,cap*.64+wave*.36);
        color+=lights*night*(.08+.46*wavelet+.93*sheen)*(.91+.21*thump);
        // Reflect the island instead of relying on the sky alone. Steep
        // rays see only close objects; the horizon can see beyond the shore.
        if(rt>.5 && theater<.5 && abs(p.x)<40. && abs(p.y)<35.){
          float rippleSlope=sin(46.*uv.y+4.79*h+.85*t+wave*3.)*.033;
          vec2 slope=vec2(.119*(h-.5)+.091*(wave-.5),s*3.94+.093*(cap-.5)+rippleSlope);
          vec3 normal=normalize(vec3(slope.x,1.,slope.y));
          vec3 reflected=reflect(look,normal);
          vec3 waterPoint=vec3(p.x,.063,p.y);
          waterPoint.xz+=vec2(lv.y,-lv.x)*(.089*(h-.5)+.096*(wave-.5)+.133*rippleSlope);
          vec3 hit=sceneRay(waterPoint,reflected,31.,false);
          float F=.032+.968*pow(1.-abs(dot(normal,look)),5.);
          vec4 sail=boatRay(waterPoint,reflected,hit.y);
          if(sail.w>.0||hit.x>.5){
            vec3 image=sail.w>.0?sail.rgb:glossyLight(hit,waterPoint,reflected,skyReflection);
            if(sail.w>.0)hit.y=sail.w;
            float contact=1.-smoothstep(.0,1.1,hit.y);
            float strength=clamp(.226+.71*F+.135*contact+.073*swell,0.,.753);
            // Very close to a hull or rock the image blends into the
            // disturbed surface. Offset its meniscus along local ripples.
            strength*=.61+.39*smoothstep(.08,.53,hit.y);
            float windBreak=.456+.463*smoothstep(.034,.767,cap*.46+h*.28+wave*.26);
            color=mix(color*(1.-.227*contact),image,strength*windBreak);
            color+=vec3(.251,.357,.432)*froth*(.53+.27*wave)*(1.-.41*night);
          }
          // Occluded sunlight under the jetties and in the lee of the boats.
          if(night<.99){
            vec3 sun=normalize(vec3(-.611,.619,-.494));
            vec3 vis=sceneRay(waterPoint,sun,10.,true);
            if(boatRay(waterPoint,sun,4.5).w>.0)vis.z=0.;
            color*=1.-.261*(1.-vis.z)*(1.-night);
          }
        }
        float distanceMix=smoothstep(-.142,0.,elevation);
        color*=mix(vec3(1.),vec3(.192,.28,.424),midnight);
        color=mix(color,skyColor,distanceMix);
        float ripple=noise(vec2(horizontal*42.,elevation*1101.)+wave*.517+t*vec2(.39,.72));
        color+=vec3(.78,.879,.887)*(.13*(ripple-.5)+.054*(h-.5))*distanceMix*(1.-distanceMix)*mix(2.,.601,night);
        gl_FragColor=vec4(finish(color),1.);
      }`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);
  mesh.frustumCulled=false;mesh.renderOrder=97;
  scene.add(mesh);
  return horizon;
}

