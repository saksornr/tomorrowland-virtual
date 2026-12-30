import {T} from './model.js';

// A very short shadow frustum covers the space immediately around the eyes.
// World shadows cover buildings and trees. This pass can resolve fingers,
// the edge of a cap, and shadows cast by one dancer on their neighbour.
export const castLayer=4;
function shadowTexture(size,manual=false){
  const map=new T.DepthTexture(size,size,T.UnsignedIntType);
  map.compareFunction=T.GreaterEqualCompare;
  // The disabled one-texel map has no neighbours to interpolate. Keep
  // comparison filtering for the live close-up shadow map only.
  map.magFilter=map.minFilter=size===1||manual?T.NearestFilter:T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
// Even a disabled sampler2DShadow needs a matching comparison texture.
// The map view and Lite travel path can run before any guests are loaded.
// Softpipe can return a nearest comparison even when LINEAR is set.
// Firefox may expose it as "Generic Renderer". Use explicit weights for
// both labels without forcing a synchronous GPU readback during startup.
export const castUniforms=gl=>({
  castDepth:{value:shadowTexture(1),manual:!!gl&&/softpipe|^generic renderer$/i.test(gl.getParameter(gl.RENDERER))},
  castMatrix:{value:new T.Matrix4()},
  castStep:{value:new T.Vector3()},castAxis:{value:new T.Vector3(-.21,.56,-.81).normalize()}
});
export const castDefines=(U,defines={})=>U.castDepth?.manual?{...defines,CAST_TEXELS:1}:defines;
export const castShader=`
  uniform highp sampler2DShadow castDepth;
  uniform mat4 castMatrix;
  uniform vec3 castStep,castAxis;
  float nearbyShadow(vec3 p,vec3 N){
    if(castStep.z<=.0)return 0.;
    vec3 c=(castMatrix*vec4(p,1.)).xyz;
    float edge=max(abs(c.x),abs(c.y));
    if(edge>1.||abs(c.z)>.996)return 0.;
    // Shift receivers along the normal at grazing angles to keep the
    // contact crisp under the chin without shadow acne on the cheeks.
    float nl=dot(N,castAxis);
    vec3 bias=N*castStep.y*(.34+.81*(1.-abs(nl)))*sign(nl);
    vec3 q=(c+mat3(castMatrix)*bias)*.5+.5;
    vec2 uv=q.xy/castStep.x-.5,delta=fract(uv);
    vec2 cell=(floor(uv)+.5)*castStep.x;
    float z=q.z-.000072;
    #ifdef CAST_TEXELS
    // Expand the same tent into its individual texel weights. Each axis
    // sums to two, as in the paired samples below.
    vec2 f=.5*delta;
    vec4 wx=vec4(.5-f.x,1.-f.x,.5+f.x,f.x);
    vec4 wy=vec4(.5-f.y,1.-f.y,.5+f.y,f.y);
    float cover=0.;
    for(int j=0;j<4;j++)for(int i=0;i<4;i++){
      vec2 tap=cell+vec2(i-1,j-1)*castStep.x;
      cover+=wx[i]*wy[j]*texture(castDepth,vec3(tap,z));
    }
    #else
    // Pair adjacent texels of the 4 × 4 tent. Hardware interpolates
    // four depth comparisons at each weighted centre, including the
    // fractional part of the receiver position as the light moves.
    vec2 lo=1.5-delta,hi=.5+delta;
    vec2 a=cell-.5*(1.-delta)/lo*castStep.x;
    vec2 b=cell+(1.+.5*delta/hi)*castStep.x;
    float cover=lo.x*lo.y*texture(castDepth,vec3(a,z))
               +hi.x*lo.y*texture(castDepth,vec3(b.x,a.y,z))
               +lo.x*hi.y*texture(castDepth,vec3(a.x,b.y,z))
               +hi.x*hi.y*texture(castDepth,vec3(b,z));
    #endif
    return cover*.25*(1.-smoothstep(.713,.998,edge));
  }
`;

export function castShadows(renderer,scene,U){
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,4.01);
  camera.layers.set(castLayer);
  const aim=new T.Vector3(),point=new T.Vector3(),axis=U.castAxis.value;
  const casters=[];
  let target,compact;
  const frustum=new T.Frustum(),last=new T.Matrix4(),pose=[],saved=[];
  // A still pose includes hands, hair and facial movement. Only compare
  // these inputs for reduced motion, where exact repeats are common.
  const vectors=['expression','articulation','trailing','cameraLift','curl','point','gaze','skull','features'];
  function unchanged(size){
    if(U.motion.value){saved.length=0;return false}
    pose.length=0;
    pose.push(size);
    let previous=null;
    for(const mesh of casters){
      pose.push(mesh.id,mesh.geometry.id,mesh.geometry.attributes.position?.version);
      mesh.matrixWorld.toArray(pose,pose.length);
      const u=mesh.material.uniforms;
      if(previous===u)continue;
      previous=u;
      pose.push(u.filming.value,u.cut.value,u.beard.value);
      for(const key of vectors)u[key].value.toArray(pose,pose.length);
      for(const joint of u.joints.value)joint.toArray(pose,pose.length);
    }
    if(last.equals(U.castMatrix.value)&&pose.length===saved.length&&pose.every((x,i)=>x===saved[i]))return true;
    last.copy(U.castMatrix.value);
    saved.length=pose.length;
    for(let i=0;i<pose.length;i++)saved[i]=pose[i];
    return false;
  }
  function collect(object){
    if(!object.layers.isEnabled(castLayer))return;
    if(!object.isMesh)return;
    object.updateWorldMatrix(true,false);
    if(object.frustumCulled&&!frustum.intersectsObject(object))return;
    casters.push(object);
    object.material=object.userData.cast;
    if(compact&&object.userData.shadowShape){
      object.userData.fullShape=object.geometry;
      object.geometry=object.userData.shadowShape;
    }
  }
  return (eye,quality,stage,fast)=>{
    const step=U.castStep.value;
    step.z=0;
    if(fast||!U.pov.value)return;
    // Follow the direction of the lighting truss on the floor. Use the
    // hanging lamps as a broad, elevated source in the street.
    eye.getWorldDirection(aim);
    aim.y=0;
    point.copy(eye.position).addScaledVector(aim,.338);
    point.y-=.087;
    if(stage)aim.set(stage.x-point.x,stage.y+1.84-point.y,stage.z-point.z).normalize();
    else aim.set(-.47,.77,-.579).normalize();
    axis.copy(U.sunKey.value).lerp(aim,U.night.value).normalize();
    camera.position.copy(point).addScaledVector(axis,2.01);
    camera.lookAt(point);
    camera.updateMatrixWorld();
    const size=Math.min(renderer.capabilities.maxTextureSize,[512,1024,1536][quality]);
    const radius=[.518,.685,.831][quality];
    compact=quality<2;
    const span=2*radius/size;
    // Stabilize the footprint to the light's texel grid.
    point.set(0,0,0).applyMatrix4(camera.matrixWorldInverse);
    const x=point.x-span*Math.round(point.x/span),y=point.y-span*Math.round(point.y/span);
    camera.left=x-radius;camera.right=x+radius;
    camera.bottom=y-radius;camera.top=y+radius;
    camera.updateProjectionMatrix();
    U.castMatrix.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(U.castMatrix.value);
    const previous=renderer.getRenderTarget();
    try{
      scene.traverseVisible(collect);
      if(!casters.length)return;
      if(!target||target.width!==size){
        target?.dispose();
        const depthTexture=shadowTexture(size,U.castDepth.manual);
        target=new T.WebGLRenderTarget(size,size,{
          format:T.RedFormat,depthTexture,depthBuffer:true,
          minFilter:T.NearestFilter,magFilter:T.NearestFilter
        });
        U.castDepth.value=target.depthTexture;
      }
      step.set(1/size,span,quality===0?.5:1);
      if(unchanged(size))return;
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
    }finally{
      for(const item of casters){
        const data=item.userData;
        item.material=data.visibleMaterial;
        if(data.fullShape){
          item.geometry=data.fullShape;
          data.fullShape=null;
        }
      }
      casters.length=0;
      renderer.setRenderTarget(previous);
    }
  };
}
