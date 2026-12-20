import {T,TAU,cos,sin,random} from './model.js';
import {head} from './lighting.js';

// Every nozzle joins the upper lip to a light in the lower basin. Use
// the same ballistic path for the liquid core and the spray that leaves
// it. Flight lasts 1.498 s at a scale of eight metres per scene unit.
const flow=head+`
  uniform float show,seconds;
  float flowTime(){return mix(seconds,t,motion);}
  vec3 jet(vec3 axis,float u){
    vec3 p=vec3(0.,1.668,4.291)+axis*(.347+.59*u);
    p.y+=u*(.98-1.376*u);
    return p;
  }
  vec3 lightColor(float angle){
    float lane=.5+.5*sin(3.*angle+seconds*1.69);
    vec3 color=mix(vec3(.124,.773,1.),vec3(1.,.137,.484),lane);
    return mix(mix(vec3(.698,.923,.985),vec3(.351,.768,1.),night),color,show*.824);
  }
`;
const bounds=new T.Sphere(new T.Vector3(0,1.553,4.291),1.18);
export function fountainWater(park,U){
  const nozzleCount=18,steps=28,sides=7;
  const rows=[],indices=[],axes=[];
  const uniforms={...U,show:{value:0},seconds:{value:0}};
  for(let k=0;k<nozzleCount;k++){
    const angle=k*TAU/nozzleCount;
    axes.push(sin(angle),cos(angle),angle);
  }
  for(let i=0;i<=steps;i++)for(let j=0;j<sides;j++){
    rows.push(i/steps,cos(j*TAU/sides),sin(j*TAU/sides));
    if(i){
      const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides;
      indices.push(a,b,a+sides,b,b+sides,a+sides);
    }
  }
  const streams=new T.InstancedBufferGeometry();
  streams.setAttribute('position',new T.Float32BufferAttribute(rows,3));
  streams.setAttribute('nozzle',new T.InstancedBufferAttribute(new Float32Array(axes),3));
  streams.setIndex(indices);
  streams.instanceCount=nozzleCount;streams.boundingSphere=bounds;
  const spray=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:flow+`
      attribute vec3 nozzle;
      varying vec3 normalJet,world,tint;
      varying vec2 uvJet;
      void main(){
        float u=position.x;
        vec3 axis=vec3(nozzle.x,0.,nozzle.y);
        vec3 side=vec3(axis.z,0.,-axis.x);
        vec3 delta=axis*.59+vec3(0.,.98-2.752*u,0.);
        vec3 perpendicular=normalize(cross(delta,side));
        vec3 radial=side*position.y+perpendicular*position.z;
        float wave=u-flowTime()/1.498;
        float wobble=sin(wave*32.+nozzle.z*21.)+.57*sin(wave*54.+nozzle.z);
        // Conservation of volume narrows the stream as it accelerates.
        float size=(.0088+.00123*wobble)*inversesqrt(length(delta));
        world=jet(axis,u)+radial*size+perpendicular*(.00261*u*u*wobble);
        normalJet=radial;
        tint=lightColor(nozzle.z);
        uvJet=vec2(u,nozzle.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:head+`
      varying vec3 normalJet,world,tint;
      varying vec2 uvJet;
      uniform float seconds;
      void main(){
        float u=uvJet.x,phase=(u-mix(seconds,t,motion)/1.498);
        vec3 V=normalize(cameraPosition-world);
        vec3 N=normalize(normalJet);
        float swirl=noise(vec2(uvJet.y*47.+N.y*3.,phase*68.));
        N=normalize(N+vec3(.177,.224,.089)*(swirl-.5));
        float rim=pow(1.-sat(dot(N,V)),2.);
        vec3 R=reflect(-V,N);
        float spec=pow(sat(dot(R,vec3(-.411,.764,.497))),32.);
        float flecks=noise(vec2(phase*127.,N.y*15.+uvJet.y));
        float drop=smoothstep(.55,.938,flecks+.209*swirl);
        float alpha=.431+.429*rim+.182*swirl-.266*u*u+.18*drop;
        vec3 color=tint*(.601+.47*swirl+.61*rim)+vec3(.661,.857,.976)*(1.12*spec+.334*drop);
        gl_FragColor=vec4(finish(color),sat(alpha));
      }`
  });
  const water=new T.Mesh(streams,spray);
  water.renderOrder=3;park.add(water);

  // Airborne droplets separate from the jet near the apex. A second
  // population starts at the waterline and falls back into the pool.
  const rand=random(684),seeds=[];
  for(let i=0;i<nozzleCount*138;i++)seeds.push((i%nozzleCount)*TAU/nozzleCount,rand(),rand());
  const dots=new T.BufferGeometry();
  dots.setAttribute('position',new T.Float32BufferAttribute(seeds,3));
  dots.boundingSphere=bounds;
  const froth=new T.ShaderMaterial({
    uniforms,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:flow+`
      varying vec3 dropletLight;
      void main(){
        float angle=position.x,seed=position.z;
        vec3 axis=vec3(sin(angle),0.,cos(angle));
        float a=seed*489.31;
        vec3 spread=vec3(cos(a),sin(61.78*a)*.64,sin(a));
        vec3 P;
        float time=flowTime(),u=fract(time/1.498+position.y);
        float fade=.15+.85*u;
        if(seed<.689){
          P=jet(axis,u)+spread*u*u*(.021+.103*seed);
        }else{
          float duration=.24+.416*fract(seed*141.);
          u=fract(time/duration+position.y);
          P=jet(axis,1.)+spread*vec3(.139,0.,.139)*u*duration;
          P.y+=.613125*duration*duration*u*(1.-u);
          fade=(1.-u)*.893;
        }
        vec4 q=viewMatrix*vec4(P,1.);
        float size=(.002+.009*seed)*pixels/max(.001,-q.z);
        dropletLight=mix(lightColor(angle),vec3(1.),.342)*.737*fade*min(1.,size*size);
        gl_Position=projectionMatrix*q;
        gl_PointSize=clamp(size,1.,14.);
      }`,
    fragmentShader:`
      varying vec3 dropletLight;
      void main(){
        vec2 r=gl_PointCoord-.5;
        gl_FragColor=vec4(dropletLight*exp(-dot(r,r)*17.),1.);
      }`
  });
  const droplets=new T.Points(dots,froth);
  droplets.renderOrder=4;park.add(droplets);
  return (body,camera)=>{
    const left=body?.show||0;
    uniforms.seconds.value=left>0?17-left:0;
    uniforms.show.value=Math.min(1,left,uniforms.seconds.value*2.4);
    droplets.visible=camera.position.distanceToSquared(bounds.center)<67;
  };
}
