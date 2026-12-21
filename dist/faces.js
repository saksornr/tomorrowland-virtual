import {rgb} from './model.js';

// Measured landmarks in the two 1254-pixel sheets. Each row records
// eye centre, half eye spacing, base of nose, lip centre, half smile
// width, cheek sample, iris, facial hair coverage and preferred build.
const cast=[
 [158,114,56,190,161,232,51,0xd59a8a,0x713b1f,.27,0],
 [472,110,56,181,473,230,53,0xbd8167,0x4e261e,.31,0],
 [786,118,54,192,787,234,52,0xca8b78,0x476270,.04,0],
 [1097,112,58,187,1100,236,56,0x8e573f,0x522c19,.71,1],
 [159,421,55,502,160,547,50,0xd19b8b,0x553323,.0,2],
 [472,420,54,492,472,540,48,0xc1876f,0x78522f,.92,0],
 [787,420,55,495,789,537,51,0xb4795c,0x542820,.22,3],
 [1101,417,54,487,1101,534,48,0xc88d7b,0x699090,.94,3],
 [159,738,56,813,159,859,51,0xd39a85,0x845e32,0,4],
 [471,738,57,817,474,862,51,0xca8b76,0x7c4a2d,0,7],
 [786,741,59,815,787,862,57,0x985e47,0x52301e,0,5],
 [1099,735,57,816,1101,862,51,0xce997f,0x512d22,0,6],
 [161,1055,60,1135,162,1183,53,0xaf7359,0x643624,0,5],
 [473,1052,57,1135,475,1180,48,0xd1957d,0x88754a,0,4],
 [787,1054,56,1135,787,1176,49,0xbf846b,0x522f20,0,7],
 [1100,1055,57,1136,1100,1180,52,0xd2998d,0x819287,0,4],
 [159,108,64,181,161,238,56,0xc38d85,0x5b341f,.22,3],
 [472,110,67,184,475,236,57,0x765e61,0x48281b,0,1],
 [790,106,62,187,792,234,56,0xc0847a,0x895630,.94,3],
 [1104,111,63,187,1106,239,55,0xc68e8d,0x4d7180,.13,0],
 [163,411,65,491,164,547,54,0xba8676,0x483127,.04,2],
 [476,409,61,484,479,541,54,0xc0897b,0x6b4827,.67,0],
 [790,409,59,492,792,541,52,0xc0897b,0x65381d,.66,3],
 [1106,412,66,483,1108,538,58,0x906b63,0x633c27,.56,1],
 [161,725,58,816,162,867,53,0xcfa39a,0x4c291e,0,6],
 [476,722,61,799,479,854,54,0xc9907e,0x957749,0,4],
 [789,721,63,795,790,853,56,0xc38879,0x887645,0,7],
 [1109,733,69,808,1111,867,56,0x97695f,0x50291b,0,5],
 [163,1042,65,1121,162,1177,60,0xbb8781,0x54251d,0,6],
 [476,1043,62,1121,478,1176,56,0xc8968f,0x774427,0,4],
 [790,1042,73,1128,791,1186,59,0x7e5e5b,0x4b291c,0,5],
 [1105,1040,66,1117,1110,1175,59,0xcf9691,0x537883,0,7],
 // CJ and Mali have independent high-resolution portraits.
 [641,475,209,818,650,957,171,0xe4ab94,0x512e20,0,8],
 [639,499,179,757,652,892,158,0xae6744,0x512d19,.237,9],
 // Three adjacent 724px portraits, in sheet coordinates.
 [370,294,110,463,377,549,91,0xebbeb6,0x402724,0,8],
 [1082,295,109,460,1095,541,99,0xeabbb1,0x412723,0,8],
 [1813,294,113,447,1816,531,94,0xd99b80,0x34221a,0,0]
];

export const faces=cast.map(([x,y,r,n,a,b,w,cheek,iris,beard,build],index)=>({
  index,build,beard,eye:[x,y,r,n],mouth:[a,b,w,index],tone:rgb(cheek),iris:rgb(iris)
}));

// Sculpt the posed face and attached items together. Leave the original
// eye, beard and lip coordinates intact for sampling. Width at the
// cheekbones, jaw taper, chin height and nasal projection vary separately.
export const shapeShader=`
  uniform vec4 features;
  uniform float beard;
  float whiskers(vec3 p,vec2 chart){
    float side=smoothstep(.026,.039,abs(p.x));
    float cheek=1.-smoothstep(.884,.908+.008*side,p.y);
    float edge=smoothstep(.026,.048,skull.z-p.z);
    float under=smoothstep(.864,.878,p.y);
    float clear=smoothstep(.951,1.29,abs(chart.x))+(1.-smoothstep(-.24,-.095,chart.y));
    return beard*cheek*edge*under*min(1.,clear);
  }
`;

export const sculptShader=shapeShader+`
  void sculpt(inout vec3 p,inout vec3 n,float material,vec2 chart){
    float face=smoothstep(.851,.88,p.y);
    float jaw=1.-smoothstep(.874,.928,p.y);
    float width=1.+face*(features.x+jaw*features.y);
    float height=1.+face*features.z;
    float nose=1.-smoothstep(.003,.024,length((p.xy-vec2(0.,.906))*vec2(1.51,1.)));
    nose*=smoothstep(.054,.065,skull.z-p.z);
    if(material==1.&&beard>.0){
      float hair=whiskers(p,chart);
      p+=vec3(n.x,-.34+min(.0,n.y),n.z)*.0033*hair*hair;
    }
    p.x*=width*(1.+nose*features.w*.17);
    p.y=.934+(p.y-.934)*height;
    p.z-=nose*features.w*.0047;
    n.xy/=vec2(width,height);
  }
`;

export const faceShader=`
  uniform sampler2D faces,faces2,soloFace;
  uniform vec4 eyeMap,mouthMap;
  uniform vec3 irides,cheek,skull,hairColor;
  uniform vec2 gaze;
  ${shapeShader}
  // A few millimetres of fine growth under the clumps soften the
  // hairline. Sample along the same elliptical guides as the groom.
  float roots(vec3 p){
    vec3 r=(p-vec3(.0,.937,skull.z-.002))/vec3(.043,.055,.058);
    float a=atan(abs(r.x),-r.z);
    float h=atan(r.y,length(r.xz));
    float brow=.425+.061*sin(5.16*a)-.298*smoothstep(.746,1.089,a);
    brow-=.501*smoothstep(1.085,1.32,a);
    brow+=.405*smoothstep(1.327,1.554,a);
    brow-=.921*smoothstep(1.794,2.687,a);
    if(mouthMap.w==33.){
      // A crisp cut at the forehead tapers to a short fade at the ears.
      // Keep the transition measured in elevation, independent of gaze.
      float front=1.-smoothstep(.69,.938,a);
      float fuzz=noise(p.xy*1472.+p.z*vec2(927.,1541.));
      float crown=smoothstep(.451,.569,h+.028*(fuzz-.5));
      float temple=smoothstep(-.023,.183,h-brow+.032*(fuzz-.5));
      return mix(temple,crown,front)*(.58+.32*fuzz);
    }
    float growth=noise(vec2(a*97.,h*38.));
    float baby=noise(vec2(197.*a+21.*h,h*8.));
    return smoothstep(-.204,.07,h-brow+.085*(growth-.5)+.12*(baby-.5))*(.37+.297*growth+.3*baby)
      *(1.-smoothstep(.973,1.19,abs(r.x)));
  }
  // The full skin texture stays in bind coordinates while the surface
  // deforms. Move the painted iris clear of the moving eyelid rims.
  vec3 pores(vec2 uv,vec3 p,vec3 skin,out float oil){
    float id=mouthMap.w;
    vec2 tile=vec2(mod(id,4.),mod(floor(id*.25),4.));
    float y=uv.y;
    float t=smoothstep(.025,.799,y);
    float x=uv.x;
    vec2 at=vec2(mix(mouthMap.x,eyeMap.x,t)+x*mix(mouthMap.z,eyeMap.z,t),
                 mix(mouthMap.y,eyeMap.w,y/.38));
    if(y>.38)at.y=mix(eyeMap.w,eyeMap.y,(y-.38)/.62);
    if(id==32.){
      float brow=smoothstep(1.071,1.182,y)*(1.-smoothstep(1.33,1.51,y));
      at.y+=brow*(26.-28.*smoothstep(.32,1.515,abs(x)));
    }
    float dx=abs(abs(x)-1.);
    float eyelid=1.-smoothstep(.33,.635,dx);
    float gap=max(.0,1.-dx*dx*3.28);
    float marginMask=eyelid*(1.-smoothstep(.026,.337,abs(y-1.)));
    at.y-=marginMask*sign(y-1.)*(.051+.089*gap)*eyeMap.z;
    float inside=1.-smoothstep(1.54,2.19,abs(x));
    inside*=smoothstep(.011,.031,skull.z-p.z);
    inside*=smoothstep(-.701,-.427,y)*(1.-smoothstep(1.567,1.941,y));
    bool solo=id>31.5;
    // Fade the portrait below the actual hairline on the sculpt.
    if(solo)inside*=1.-smoothstep(1.388,1.607,y);
    if(id==33.){
      // Unwarp the small natural differences between the left and right
      // eyelid heights on his texture. The new irises sit in eye space.
      at.y-=3.6*clamp(x,-1.,1.)*smoothstep(.54,1.,y);
      // Follow his natural brow ridge above the moving upper lid.
      // Lift the medial ends a little without moving the temple notch.
      float arch=1.-smoothstep(.36,1.48,abs(x));
      float ridge=smoothstep(1.028,1.166,y)*(1.-smoothstep(1.318,1.56,y));
      at.y+=ridge*(7.+22.5*arch-72.*(y-1.214));
    }
    vec2 cell=id>=34.?at/724.-vec2(id-34.,0.):solo?at/1254.:at/313.5-tile;
    inside*=smoothstep(.01,.114,min(cell.x,1.-cell.x));
    inside*=smoothstep(.0,.178,min(cell.y,1.-cell.y));
    vec2 sampleAt=solo?clamp(cell,.001,.999):(tile+clamp(cell,.018,.982))*.25;
    if(id>=34.)sampleAt.x=(sampleAt.x+id-34.)/3.;
    sampleAt.y=1.-sampleAt.y;
    vec3 pigment=solo?texture2D(soloFace,sampleAt).rgb:id<16.?texture2D(faces,sampleAt).rgb:texture2D(faces2,sampleAt).rgb;
    vec3 tex=clamp(pigment/cheek,vec3(.073),vec3(1.58));
    float lip=(1.-smoothstep(.84,1.09,abs(x)))*(1.-smoothstep(.063,.151,abs(y)));
    float nose=1.-smoothstep(.066,.522,length(vec2(x,y-.463)));
    oil=.23*lip+.126*nose+.092*smoothstep(1.17,1.42,y);
    // The face sheet supplies freckles and fine folds, while skin tone
    // and broad illumination are shared across forehead, ears and neck.
    vec3 result=skin*mix(vec3(1.),tex,inside*.974);
    result*=mix(vec3(1.),vec3(.977,.919,.95),lip);
    if(beard>.001){
      // Feather the beard around the jaw instead of stretching a flat
      // portrait sideways into the neck. Follow the actual hair colour.
      vec2 guide=vec2(atan(p.x,skull.z-p.z)*.047,p.y);
      guide.x+=.14*guide.y*sign(p.x);
      float flow=noise(guide*vec2(1473.,474.));
      float roots=noise(guide*vec2(327.,186.));
      float mass=whiskers(p,uv)*(.536+.306*flow+.291*roots);
      vec3 fibre=hairColor*(.671+.56*flow);
      result=mix(result,min(result,fibre+result*.137),mass*.884);
      oil*=1.-.916*mass;
    }
    float root=roots(p);
    if(id==32.)root*=.33+.67*smoothstep(1.612,1.817,y);
    if(id==33.){
      float fade=smoothstep(.915,.959,p.y);
      root*=.32+.613*fade;
      float jawline=(1.-smoothstep(.878,.915,p.y))*smoothstep(.858,.878,p.y);
      float stubble=jawline*(1.-inside)*smoothstep(.013,.051,skull.z-p.z);
      float stipple=noise((p.xy+p.z*vec2(-.327,.783))*1081.);
      result*=1.-stubble*(.083+.325*smoothstep(.43,.884,stipple));
    }
    return mix(result,hairColor*.69,root);
  }
  vec3 cornea(vec2 uv){
    vec2 u=uv-gaze;
    if(mouthMap.w==32.)u*=.904;
    if(mouthMap.w==33.)u=(u-vec2(0.,0.034))*.955;
    float r=length(u);
    float margin=max(.025,.6*fwidth(r));
    float iris=1.-smoothstep(.887-margin,1.+margin,r);
    float angle=atan(u.y,u.x);
    float spokes=noise(vec2(angle*27.,r*3.));
    float lines=noise(vec2(angle*49.+.67*spokes,r*1.7));
    float pupil=.329+.128*night-.046*thump;
    vec3 c=irides*(.426+.357*spokes+.31*lines);
    c*=.41+.59*(1.-smoothstep(.716,.951,r));
    c+=vec3(.061,.029,.017)*(1.-smoothstep(.019,.174,abs(r-pupil-.126)));
    c=mix(vec3(.038,.027,.029),c,smoothstep(pupil-margin,pupil+.048+margin,r));
    // The top lid cuts down the sky reflected in the cornea.
    float shadow=.456+.544*(1.-smoothstep(-.077,.689,uv.y));
    vec3 sclera=mix(vec3(.769,.721,.701),vec3(.524,.339,.284),smoothstep(.676,1.97,abs(uv.x)));
    return mix(sclera,c,iris)*shadow;
  }
  // Reflections move across the curved eye independently of the pupil.
  // Broaden both sources when the whole iris is only a few pixels wide.
  vec3 eyeLight(vec3 N,vec3 V,vec3 main,vec3 fill,vec3 lamp,vec2 uv){
    vec3 reflected=reflect(-V,N);
    float blur=clamp(length(fwidth(uv))*.176,.014,.257);
    float d=length(reflected-main);
    float gleam=1.-smoothstep(.016,.118+blur,d);
    float second=1.-smoothstep(.041,.154+blur,length(reflected-fill));
    float sky=smoothstep(.029,.356,reflected.y)*(1.-smoothstep(.47,.85,reflected.y));
    float line=1.-smoothstep(.081,.358+blur,abs(uv.y+.718));
    vec3 shine=mix(lamp,vec3(.976,.991,1.),.641)*.679*gleam;
    shine+=vec3(.153,.177,.191)*second+vec3(.044,.053,.068)*sky;
    // A strip of open sky between the truss and crowd remains visible
    // below the brow even when the main lamp is above the upper lid.
    vec2 glint=uv-.671*gaze-vec2(.338,.168)-.13*main.xy;
    float strip=1.-smoothstep(.038,.122+.81*blur,length(glint*vec2(.87,1.213)));
    shine+=vec3(.563,.597,.632)*strip;
    return shine+vec3(.077,.062,.052)*line*(1.-smoothstep(.59,1.74,abs(uv.x)));
  }
`;
