// Keep the draw list opaque. Fade a nearby rig as a unit, so that the
// same screen pixels disappear from its hair, clothing and skin.
import {T,clamp,mix} from './model.js';

function cover(eye,p,x,y,z,h,width){
  const dx=p.x-eye.x,dz=p.z-eye.z,d2=dx*dx+dz*dz;
  if(d2<.001)return 0;
  // A shoulder can cross the near plane with its centre just behind the eye.
  const t=Math.max(0,((x-eye.x)*dx+(z-eye.z)*dz)/d2);
  if(t>=1)return 0;
  const elevation=mix(eye.y,p.y+.13,t);
  if(elevation>y+h+.06||elevation<y-.04)return 0;
  const r=Math.hypot(x-eye.x-dx*t,z-eye.z-dz*t);
  return clamp((Math.max(.065,.046+width*t)-r)/.022)*clamp((1-t)*14);
}
export function obstruction(eye,j,x,y,z,h,id){
  if(!j||j.seated)return 0;
  const target=j.world?.offer?.switchPost??j.world?.byId?.games?.stalls?.lane;
  const lane=target?cover(eye,target,x,y,z,h,target.width??.034):0;
  if(j.first)return lane;
  const people=j.world?.conversation?.people;
  if(people?.some(p=>p.id===id))return 0;
  let fade=cover(eye,j,x,y,z,h,j.riding||j.mode==='boat'?.119:.046);
  if(people)for(let i=1;i<people.length;i++)fade=Math.max(fade,cover(eye,people[i],x,y,z,h,.046));
  return Math.max(fade,lane);
}

// Derive a variant from the shared shader only for the meshes that need it.
// Other actors retain early depth rejection, as do the shadow passes.
function variant(source,uniforms,code){
  const {defines,side,vertexShader,fragmentShader,alphaToCoverage}=source;
  const material=new T.ShaderMaterial({defines,side,vertexShader,alphaToCoverage,
    uniforms:{...source.uniforms,...uniforms},
    fragmentShader:fragmentShader.replace('void main(){',code)});
  material.defaultAttributeValues=source.defaultAttributeValues;
  return material;
}
export function veil(actor,amount){
  const {mesh}=actor;
  mesh.visible=amount<1;
  if(!mesh.visible||!amount&&!actor.fade?.fade.value)return;
  if(!actor.fade){
    const fade={value:amount};
    const create=source=>variant(source,{guestFade:fade},`
      uniform float guestFade;
      void main(){
        if(hash(gl_FragCoord.xy)<guestFade)discard;`);
    actor.fade={fade,skin:mesh.material,hair:actor.trim.material,
      skinMask:create(mesh.material),hairMask:create(actor.trim.material)};
  }
  const {fade,skin,hair,skinMask,hairMask}=actor.fade;
  fade.value=amount;
  for(const part of [mesh,...mesh.children]){
    if(!part.userData.cast)continue;
    const mat=part===actor.trim?(amount?hairMask:hair):(amount?skinMask:skin);
    part.material=part.userData.visibleMaterial=mat;
  }
}

// The frame and its lettering can belong to different batches. Share a
// corridor in world space across signs, their type and the stands behind them.
export function signClearance(target={value:new T.Vector4()}){
  const variants=new Map();
  function panel(source,board=true){
    if(!variants.has(source))variants.set(source,variant(source,{sightline:target},`
      uniform vec4 sightline;
      void main(){
        vec3 delta=${board?'vWorld':'P'}-sightline.xyz;
        if(sightline.w>0.&&dot(delta,delta)<3.){
          vec3 ray=cameraPosition-sightline.xyz;
          float depth=dot(ray.xz,delta.xz)/max(.001,dot(ray.xz,ray.xz));
          float along=clamp(depth,0.,1.);
          vec3 offset=delta-along*ray;
          // Keep the floor and the far side of the stand. Clear a
          // wider view where the wall would otherwise fill the lens.
          float mask=smoothstep(-.065,.005,depth)*smoothstep(-.088,-.080,delta.y);
          float radius=sightline.w+.56*along;
          float height=sightline.w+.018+.66*along*along;
          float edge=max(length(offset.xz)-radius,abs(offset.y)-height);
          if(hash(gl_FragCoord.xy)<mask*(1.-smoothstep(0.,.012,edge)))discard;
        }`));
    return variants.get(source);
  }
  function prepare(mesh){
    const source=mesh.material;
    if(!source||source.uniforms?.sightline)return;
    const board=!!(mesh.userData?.cameraObstacle||mesh.geometry?.userData?.cameraObstacle);
    const u=source.uniforms;
    if(!board&&!u?.print&&!(u?.atlas&&!u.lamps))return;
    mesh.material=panel(source,board);
  }
  return {panel,prepare,update(j){
    target.value.set(j.x,j.y+j.air+.123,j.z,j.first?0:j.riding?.16:.094);
  }};
}
