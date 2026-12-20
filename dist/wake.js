import {T,random,clamp} from './model.js';
import {head} from './lighting.js';
import {wakeInterval as interval,wakeLength as count} from './navigation.js';
import {seaHeight} from './swell.js';

function foam(parent,U){
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage);
  const attributes=new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',positions);geometry.setAttribute('strip',attributes);
  const indices=[];
  for(let j=0;j<2*count-2;j+=2)indices.push(j,j+1,j+2,j+2,j+1,j+3);
  geometry.setIndex(indices);
  const material=new T.ShaderMaterial({
    uniforms:U,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec3 strip;
      varying vec3 field;
      varying vec2 surface;
      void main(){
        field=strip;surface=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:head+`
      varying vec3 field;
      varying vec2 surface;
      void main(){
        float age=field.y,power=field.z;
        vec2 wind=vec2(.43,-.21)*t;
        float churn=noise(surface*13.+wind);
        float flecks=noise(surface*62.-wind*3.51+churn*1.7);
        float edge=abs(field.x)+.26*(churn-.5)+.131*(flecks-.5);
        float shoulder=1.-smoothstep(.02,.273,abs(edge-.663));
        float bubbles=smoothstep(.274,.827,.43*churn+.57*flecks);
        float thickness=(.26*(1.-smoothstep(.21,.982,edge))+.73*shoulder)*(.23+1.09*bubbles);
        float amount=thickness*pow(1.-sat(age),1.51)*power*smoothstep(.0,.076,age);
        vec3 foam=mix(vec3(.796,.91,.966),vec3(.242,.288,.494),night);
        gl_FragColor=vec4(finish(foam*(.862+.295*flecks)),sat(amount));
      }`
  });
  const strip=new T.Mesh(geometry,material);
  strip.frustumCulled=false;strip.renderOrder=2;parent.add(strip);
  return body=>{
    const n=Math.min(count,body.wash.length);
    strip.visible=body.mode==='boat'&&n>=2;
    if(!strip.visible)return;
    for(let i=0;i<n;i++){
      const {x,z,c,s,age,power}=body.wash[i];
      const width=.191+age*(.18+.536*power);
      for(let k=0;k<2;k++){
        const side=k*2-1;
        const X=x+side*c*width,Z=z-side*s*width;
        positions.setXYZ(i*2+k,X,.013+seaHeight(X,Z,U.t.value),Z);
        attributes.setXYZ(i*2+k,side,age/(count*interval),power);
      }
    }
    positions.needsUpdate=attributes.needsUpdate=true;
    geometry.setDrawRange(0,6*(n-1));
  };
}

export function wake(parent,boat,U){
  const trail=foam(parent,U);
  const r=random(569),seeds=new Float32Array(3*1380);
  for(let i=0;i<seeds.length;i++)seeds[i]=r();
  const samples=new T.BufferGeometry();
  samples.setAttribute('position',new T.BufferAttribute(seeds,3));
  const uniforms={...U,throttle:{value:0},bank:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:head+`
      varying float opacity;
      uniform float throttle,bank;
      void main(){
        float side=position.z<.5?-1.:1.;
        float seed=fract(2.*position.z);
        float stern=step(.675,position.y);
        float kick=throttle*clamp(1.+bank*side*.38,.5,1.36);
        float rise=(.036+.376*seed*seed)*kick;
        float flight=rise*2./1.226;
        float age=fract(position.x+t/max(.08,flight));
        float time=flight*age;
        // Ballistic arcs in scene metres, relative to the pitching bow.
        vec3 q=vec3(side*mix(.099,.028,stern),.017,mix(-.14,.284,stern));
        q.x+=side*time*(.16+.409*seed)*kick;
        q.y+=rise*time-.613*time*time;
        q.z+=time*throttle*(.513+.847*position.y+stern*.38);
        q.z+=position.y*.096;
        vec4 v=modelViewMatrix*vec4(q,1.);
        float d=max(.012,-v.z);
        opacity=kick*(1.-age*age)*(.339+.47*position.y)*smoothstep(.036,.208,d);
        gl_PointSize=clamp((.0016+.008*fract(seed*17.))*pixels/d,1.,15.);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:head+`
      varying float opacity;
      void main(){
        vec2 p=gl_PointCoord-.5;
        vec3 shade=mix(vec3(1.1,1.14,1.19),vec3(.599,.557,.924),night);
        gl_FragColor=vec4(finish(shade),opacity*exp(-dot(p,p)*18.));
      }`
  });
  const mist=new T.Points(samples,material);
  mist.frustumCulled=false;mist.renderOrder=4;boat.add(mist);
  return body=>{
    trail(body);
    mist.visible=body.mode==='boat'&&body.speed>.193;
    uniforms.throttle.value=clamp((body.speed-.17)/2.71);
    uniforms.bank.value=body.steer;
  };
}
