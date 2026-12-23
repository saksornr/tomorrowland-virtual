import {T,sides,clamp,mix} from './model.js';

// A tight light-space projection for the one moving subject. Store the
// highest occluder along the ray, relative to the ground under the pelvis.
// Sampling it in the world shader lets a riser, a horizontal tread and a
// path at the foot of the stairs all receive the same continuous shadow.
export const groundingUniforms=()=>({
  bodyDepth:{value:null},bodyOrigin:{value:new T.Vector4(0,0,0,-1)},
  bodySlope:{value:new T.Vector2()},soles:{value:[new T.Vector3(),new T.Vector3()]}
});
const projection=`
  uniform vec2 bodySlope;
  vec2 castPoint(vec3 local){return (local.xz+local.y*bodySlope)*2.19;}
  float lightDepth(float y){return (.417-y)/.763;}
`;
export const groundingShader=projection+`
  uniform highp sampler2D bodyDepth;
  uniform vec4 bodyOrigin;
  uniform vec3 soles[2];
  float planted(vec3 delta){
    vec3 d=delta*vec3(56.,77.,56.);
    return exp(-dot(d,d));
  }
  float bodyShade(vec3 world,float sun){
    if(bodyOrigin.w<0.)return 1.;
    vec3 local=world-bodyOrigin.xyz;
    if(dot(local,local)>.87||local.y>.35||local.y<-.33)return 1.;
    vec2 q=castPoint(local);
    float radius=length(q);
    if(radius>1.)return 1.;
    vec2 p=.5+.5*q;
    float z=lightDepth(local.y+.0007);
    float rise=bodyOrigin.w;
    float spread=.0024+.0061*radius+.0047*night+.007*rise;
    vec2 off=vec2(spread,0.);
    float cover=step(texture2D(bodyDepth,p).r,z)*2.;
    for(int i=0;i<8;i++){
      cover+=step(texture2D(bodyDepth,p+off).r,z);
      off=mat2(.7071,.7071,-.7071,.7071)*off;
    }
    float shade=mix(.116+.338*sun,.212,night)*.1*cover*(1.-smoothstep(.71,.995,radius));
    float contact=max(planted(local-soles[0]),planted(local-soles[1]));
    return (1.-shade*(1.-.42*rise))*(1.-.49*contact);
  }
`;

export function bodyShadow(renderer,mesh,U,pose){
  const size=256;
  const map=new T.WebGLRenderTarget(size,size,{
    depthTexture:new T.DepthTexture(size,size,T.UnsignedIntType),depthBuffer:true
  });
  U.bodyDepth.value=map.depthTexture;
  const caster=new T.Mesh(mesh.geometry,new T.ShaderMaterial({
    uniforms:{pose:{value:pose},bodySlope:U.bodySlope},
    colorWrite:false,side:T.DoubleSide,
    vertexShader:projection+`
      uniform mat4 pose[16];
      attribute vec3 bone;
      void main(){
        mat4 tr=pose[int(bone.x)]*(1.-bone.z)+pose[int(bone.y)]*bone.z;
        vec3 p=(modelMatrix*tr*vec4(position,1.)).xyz;
        gl_Position=vec4(castPoint(p),2.*lightDepth(p.y)-1.,1.);
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}'
  }));
  caster.frustumCulled=false;caster.scale.copy(mesh.scale);
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,2);
  let last='';
  return body=>{
    const origin=U.bodyOrigin.value;
    if(!body.walking){origin.w=-1;last='';return}
    origin.set(body.x,body.y,body.z,clamp(body.air*14));
    const key=U.sunKey.value,moon=U.moonDirection.value;
    const gain=-1/Math.max(.599,key.y);
    const amber=U.night.value*(1-U.clockSky.value);
    const slope=U.bodySlope.value;
    const axis=(sun,dusk,night)=>mix(mix(gain*sun,dusk,amber),-night*1.097,U.nightfall.value);
    const x=axis(key.x,.247,moon.x),z=axis(key.z,.579,moon.z);
    const yaw=body.first?body.yaw:body.heading;
    const signature=[body.x,body.y,body.z,body.first,yaw,body.air,body.stride,body.dance,body.speed,
      Math.round(x*230),Math.round(z*230)].join(',');
    if(!body.dancing&&!body.speed&&!body.act&&!body.stance?.weight&&last===signature)return;
    last=signature;
    slope.set(x,z);
    caster.position.y=body.air;caster.rotation.y=yaw;
    caster.updateMatrix();
    for(const [i,s] of sides.entries()){
      U.soles.value[i].set(s*.055,.002,-.022).applyMatrix4(pose[8+6*i]).applyMatrix4(caster.matrix);
    }
    const previous=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(map);renderer.render(caster,camera);
    }finally{renderer.setRenderTarget(previous)}
  };
}
