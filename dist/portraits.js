import {TAU,sides,sin,cos,paint} from './model.js';

// The bind pose is one body height tall. Shape the cranium in horizontal
// sections. The denser rings around the nose, eyelids and lips keep the
// silhouette intact as somebody turns away from the light.
const profile=[
  [.838,.003,.006,-.041],[.842,.018,.016,-.037],[.848,.028,.026,-.032],
  [.856,.036,.041,-.021],[.865,.041,.052,-.012],[.872,.043,.058,-.008],
  [.878,.044,.061,-.005],[.883,.045,.062,-.003],[.889,.046,.063,-.002],
  [.896,.047,.064,0],[.901,.0475,.064,.001],[.905,.048,.064,.001],
  [.913,.048,.063,.002],[.922,.047,.063,.003],[.929,.047,.064,.003],
  [.935,.048,.065,.003],[.946,.047,.064,.004],[.962,.044,.059,.005],
  [.974,.036,.046,.006],[.981,.023,.031,.006],[.985,0,0,.006]
];
const bell=(x,w)=>Math.exp(-(x*x)/(w*w));
const skin=paint(0xffffff,8),hair=paint(0xffffff,3),lens=paint(0xffffff,7);
const cap=paint(0xffffff,4,6/50);
export function portrait(p,single=false){
  p.patch(skin,36,profile.length-1,(u,v,i,j)=>{
    const [y,w,d,z]=profile[j],a=TAU*u;
    const x=sin(a)*w,X=Math.abs(x);
    let depth=z+d*cos(a);
    if(cos(a)<0){
      const base=bell(x,.033);
      const bridge=bell(x,.0079)*bell(y-.913,.018);
      const tip=bell(x,.01)*bell(y-.904,.0063);
      const nostril=bell(X-.0085,.0054)*bell(y-.901,.0054);
      const lip=bell(x,.018)*bell(y-.879,.005);
      const brow=bell(X-.02,.015);
      const cheek=bell(X-.027,.011)*bell(y-.903,.014);
      depth-=.0087*bridge+.0093*tip+.0046*nostril+.004*lip+.0045*cheek;
      depth+=brow*(.0031*bell(y-.923,.008)-.0026*bell(y-.934,.006));
      depth-=.0026*base*bell(y-.853,.007);
    }
    return [x,y,depth];
  });
  // Pin the hairline above the brows and taper behind the ears.
  p.patch(hair,24,11,(u,v)=>{
    const a=TAU*u,front=Math.max(0,-cos(a));
    const hairline=.868+.044*sin(a)**2+.087*front**1.66;
    const y=hairline+v*(.997-hairline);
    const w=Math.sqrt(Math.max(.00001,1.-((y-.919)/.078)**2));
    return [.053*sin(a)*w,y,.073*cos(a)*w+.004];
  });
  for(const s of sides){
    p.orb(paint(0xffffff,0),s*.048,.907,.003,.006,.014,.009,8);
    if(single)continue;
    p.orb(lens,s*.022,.923,-.061,.021,.012,.004,12);
    p.rod(lens,[s*.042,.927,-.061],[s*.05,.92,.006],.0018,.0017,4);
  }
  if(single)return;
  p.rod(lens,[-.008,.925,-.066],[.008,.925,-.066],.0021);
  p.orb(paint(0xffffff,3,.10),0,.982,.037,.039,.041,.042,9);
  p.cyl(cap,0,.956,0,.063,.058,.048,18,1.15);
  p.orb(cap,0,.979,0,.059,.027,.067,18);
  p.orb(cap,0,.935,-.071,.056,.004,.064,15);
  p.orb(paint(0xffffff,6,.12),0,1.007,0,.005,.004,.005,6);
}

// Use the texture as local variations of an actor's skin tone. Sample a
// broad patch of the cheek to remove the lighting of the source material.
// Local coordinates stay attached to the mesh through dancing and head turns.
export const portraitShader=`
  uniform sampler2D expressions;
  vec3 portraitLight(vec3 c,vec3 point,float index){
    vec2 uv=vec2(.5+point.x*9.49,(.956-point.y)*8.92);
    float weight=(1.-smoothstep(.293,.438,abs(uv.x-.5)))*
                 smoothstep(.018,.119,uv.y)*(1.-smoothstep(.852,.993,uv.y))*
                 (1.-smoothstep(-.051,-.022,point.z));
    vec2 origin=vec2(mod(index,4.),3.-floor(index*.25));
    vec2 tile=(origin+clamp(vec2(uv.x,1.-uv.y),.028,.972))*.25;
    vec3 albedo=texture2D(expressions,tile).rgb;
    vec3 tone=textureLod(expressions,(origin+vec2(.272,.563))*.25,4.64).rgb;
    vec3 gain=clamp(albedo/max(tone,vec3(.129)),vec3(.072),vec3(2.39));
    // The enamel and eye whites take their colour from the incoming
    // light. Reduce the inherited skin tint on near-neutral highlights.
    float teeth=smoothstep(.586,.886,albedo.g)*(1.-smoothstep(.049,.241,albedo.r-albedo.b));
    gain=mix(gain,vec3(1.,1.12,1.28)*gain.g,teeth*.762);
    return c*mix(vec3(1.),gain,weight);
  }
`;
