import {T,sides,clamp,mix} from './model.js';
import {groundSheets} from './routes.js';

// A tight light-space projection for the one moving subject. Store the
// highest occluder along the ray, relative to the ground under the pelvis.
// Sampling it in the world shader lets a riser, a horizontal tread and a
// path at the foot of the stairs all receive the same continuous shadow.
export const groundingUniforms=()=>({
  sheets:{value:[new T.Vector4(0,0,0,0),new T.Vector4(0,0,0,0)]},
  bodyDepth:{value:null},bodyOrigin:{value:new T.Vector4(0,0,0,-1)},
  bodySlope:{value:new T.Vector2()},soles:{value:[new T.Vector3(),new T.Vector3()]}
});
// Two bases can share the foreground. Send only those within range,
// and darken the existing paving and grass directly.
export function nearbyBases(U,eye,job){
  const [first,second]=U.sheets.value;
  first.set(0,0,0,0);second.set(0,0,0,0);
  if(!eye)return;
  let a=2.1**2,b=a;
  // The cart shares the two local shadows with nearby stands. Project
  // an oval under the axles so a turn keeps the patch inside the wheels.
  if(job?.loadId==='generator'&&job.load?.visible){
    const {position:{x,z},quaternion:q}=job.load;
    const c=1-2*q.y*q.y,s=2*q.y*q.w;
    a=(eye.x-x)**2+(eye.z-z)**2;
    first.set(x,z,Math.hypot(c*.09,s*.044),Math.hypot(c*.044,s*.09));
  }
  for(const {x,z,w,d} of groundSheets){
    const r=(eye.x-x)**2+(eye.z-z)**2;
    if(r<a){
      b=a;second.copy(first);
      a=r;first.set(x,z,w,d);
    }else if(r<b){
      b=r;second.set(x,z,w,d);
    }
  }
}
const projection=`
  uniform vec2 bodySlope;
  vec2 castPoint(vec3 local){return (local.xz+local.y*bodySlope)*2.19;}
  float lightDepth(float y){return (.417-y)/.763;}
`;
export const groundingShader=projection+`
  uniform vec4 sheets[2];
  float underBase(vec2 p,vec4 box){
    vec2 delta=max(abs(p-box.xy)-box.zw,vec2(0.));
    float r=dot(delta,delta);
    return .36*exp(-r*5670.)+.24*exp(-r*453.);
  }
  float baseShade(vec3 p){
    if(sheets[0].z<=0.)return 1.;
    float shade=underBase(p.xz,sheets[0]);
    if(sheets[1].z>0.)shade=max(shade,underBase(p.xz,sheets[1]));
    return 1.-shade*(1.-smoothstep(1.08,1.62,distance(cameraPosition,p)));
  }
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
  return (body,facing)=>{
    const origin=U.bodyOrigin.value;
    if(!body.walking){origin.w=-1;last='';return}
    origin.set(body.x,body.y,body.z,clamp(body.air*14));
    const key=U.sunKey.value,moon=U.moonDirection.value;
    const gain=-1/Math.max(.599,key.y);
    const amber=U.night.value*(1-U.clockSky.value);
    const slope=U.bodySlope.value;
    const axis=(sun,dusk,night)=>mix(mix(gain*sun,dusk,amber),-night*1.097,U.nightfall.value);
    const x=axis(key.x,.247,moon.x),z=axis(key.z,.579,moon.z);
    // A briefing turns the visible body independently of the movement
    // heading. Follow its feet even while Lite reuses the silhouette.
    const yaw=body.first?body.yaw:facing??body.heading;
    caster.position.y=body.air;caster.rotation.y=yaw;
    caster.updateMatrix();
    for(const [i,s] of sides.entries()){
      U.soles.value[i].set(s*.055,.002,-.022).applyMatrix4(pose[8+6*i]).applyMatrix4(caster.matrix);
    }
    const cachedYaw=U.fx.value<.5&&!body.first?body.heading:yaw;
    const signature=[body.x,body.y,body.z,body.first,cachedYaw,body.air,body.stride,body.dance,body.speed,
      Math.round(x*230),Math.round(z*230)].join(',');
    if(!body.dancing&&!body.speed&&!body.act&&!body.stance?.weight&&last===signature)return;
    last=signature;
    caster.rotation.y=cachedYaw;
    slope.set(x,z);
    const previous=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(map);renderer.render(caster,camera);
    }finally{renderer.setRenderTarget(previous)}
  };
}
