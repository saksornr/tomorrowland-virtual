import {T,TAU,sin,cos} from './model.js';
import {Trim} from './wear.js';

// A phone belongs to the hand, not the camera. Build its case, lens
// stack, screen and buttons in the same finger frame as the grip.
export function phone(person){
  if(person.device)return person.device;
  const j=k=>new T.Vector3(...person.joints[k]);
  const wrist=j('hand'),palm=j('finger-3-1').lerp(j('finger-4-1'),.5).sub(wrist).normalize();
  const thumb=j('finger-2-1').sub(j('finger-5-1'));
  const right=palm.clone().cross(thumb).normalize();
  const front=right.clone().cross(palm);
  const b=new Trim(true);
  b.bone=15;
  const at=(x,y,z)=>wrist.clone().addScaledVector(right,x-.024).addScaledVector(palm,y+.078)
    .addScaledVector(front,z+.0216);
  const layers=[[-.0035,.954],[-.0026,1],[.0026,1],[.00356,.956]];
  const width=.02148,height=.0448;
  b.panel(24,28,layers.length-1,(u,v,i,k)=>{
    const [z,r]=layers[k];
    const a=u*TAU,rx=Math.sign(cos(a)+.000001),ry=Math.sign(sin(a)+.000001);
    return [at(r*((width-.0032)*rx+.0032*cos(a)),r*((height-.0035)*ry+.0035*sin(a)),z),.9+.1*v];
  });
  b.panel(24,1,1,(u,v)=>[at((2*u-1)*.0201,(2*v-1)*.04276,-.00347),1,u,v]);
  b.panel(25,1,1,(u,v)=>[at((2*u-1)*.0203,(2*v-1)*.0428,.00351),1,u,v],true);
  for(const [x,y] of [[-.013,.035],[-.013,.027],[-.005,.035]]){
    b.panel(22,12,2,(u,v)=>[at(x+.00383*cos(u*TAU)*v,y+.00383*sin(u*TAU)*v,-.00456+.0011*v*v)]);
    b.panel(21,12,2,(u,v)=>[at(x+.0028*cos(u*TAU)*v,y+.0028*sin(u*TAU)*v,-.00461)]);
  }
  for(const y of [-.003,.012])b.cord(22,[at(-.0214,y,0),at(-.0214,y+.009,0)],.0011);
  return person.device=b.finish();
}

export const screenShader=`
  uniform float filming;
  uniform sampler2D monitors;
  vec3 preview(vec2 st){
    vec2 p=(st-.5)*vec2(1.,2.);
    float border=max(abs(p.x),.5*abs(p.y));
    vec2 pan=vec2(.013*sin(phase*.581),.008*cos(phase*.761));
    vec2 frame=(st-.5)*.922+.5+pan;
    float sky=mix(2.,mix(1.,0.,theater*cue),night);
    float col=.2*(filming+frame.x);
    vec3 a=texture2D(monitors,vec2(col,(floor(sky)+frame.y)/3.)).rgb;
    vec3 b=texture2D(monitors,vec2(col,(ceil(sky)+frame.y)/3.)).rgb;
    vec3 image=mix(a,b,fract(sky))*(.97+.291*thump);
    float bar=smoothstep(.747,.803,abs(p.y));
    image=mix(image,vec3(.036,.039,.046),bar*.896);
    float d=length(p+vec2(0.,.861));
    image=mix(image,vec3(.95),1.-smoothstep(.006,.024,abs(d-.083)));
    image=mix(image,vec3(.971,.093,.027),1.-smoothstep(.032,.057,d));
    float dotAt=length(p-vec2(-.311,.849));
    image+=vec3(1.,.027,.026)*(1.-smoothstep(.019,.035,dotAt))*(.5+.5*sin(t*5.));
    float mask=1.-smoothstep(.439,.472,border);
    return image*mask;
  }
`;
