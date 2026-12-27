import {T} from './model.js';
import {hammockVertex} from './materials.js';

// Layer 3 contains only architecture and landscape. It stays independent
// of the cached scenery, audience silhouettes and the spotlight buffer.
export const shadowLayer=3;
export const solarUniforms=()=>({
  sunKey:{value:new T.Vector3(-.6106,.6191,-.4939).normalize()},clockSky:{value:0},
  sunMatrix:{value:new T.Matrix4()},sunDepth:{value:null},sunGrid:{value:new T.Vector3()}
});
export const solarShader=`
  uniform mat4 sunMatrix;
  uniform highp sampler2D sunDepth;
  uniform vec3 sunGrid;
  // The map is a close-range correction to the baked sunlight field.
  // Taper to the broader field before a view reaches the orthographic edge.
  float directVisibility(vec3 p,vec3 n,float baked){
    if(sunGrid.z<=.001)return baked;
    vec3 clip=(sunMatrix*vec4(p+n*sunGrid.y,1.)).xyz;
    float edge=max(abs(clip.x),abs(clip.y));
    if(edge>=1.||abs(clip.z)>.999)return baked;
    vec3 q=clip*.5+.5;
    vec2 uv=q.xy/sunGrid.x-.5,offset=fract(uv);
    vec2 pixel=(floor(uv)+.5)*sunGrid.x;
    float light=0.;
    // A tent filter with continuous weights at sub-texel steps.
    for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++){
      vec2 k=vec2(float(i),float(j));
      vec2 weight=max(vec2(0.),vec2(1.)-.5*abs(k-offset));
      float z=texture2D(sunDepth,pixel+k*sunGrid.x).r;
      light+=weight.x*weight.y*step(q.z-.000046,z);
    }
    float mask=sunGrid.z*(1.-smoothstep(.667,.99,edge));
    return mix(baked,.25*light,mask);
  }
`;

// Generate a stable shadow map at the observer's feet. Snap the light's
// projection to whole texels and only redraw after the sun or observer
// moves far enough. Moving the eye inside the patch needs no new render.
export function sunShadows(renderer,scene,U){
  const sun=new T.OrthographicCamera(-1,1,1,-1,.01,80);
  sun.layers.set(shadowLayer);
  const axis=new T.Vector3(),center=new T.Vector3(),point=new T.Vector3();
  const material=new T.ShaderMaterial({
    uniforms:{botanical:U.botanical,reclining:U.reclining},side:T.DoubleSide,colorWrite:false,
    polygonOffset:true,polygonOffsetFactor:1.25,polygonOffsetUnits:2,
    vertexShader:hammockVertex+`
      attribute vec3 surface;
      varying vec3 cutout;
      void main(){
        cutout=surface;
        vec4 world=modelMatrix*vec4(position,1.);
        if(surface.x==26.&&surface.z==0.)world.y-=hammockSag(world.xyz);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      uniform sampler2D botanical;
      varying vec3 cutout;
      void main(){
        float type=floor(cutout.x+.5);
        if(type>=16.&&type<=19.){
          vec2 s=cutout.yz/255.;
          vec2 uv=type==16.?vec2(.003,.57)+s*vec2(.489,.428):
            type==17.?vec2(.505,.571)+s*vec2(.492,.427):
            type==18.?vec2(.007,.007)+s*vec2(.486,.558):
                      vec2(.504,.004)+s*vec2(.491,.557);
          if(texture2D(botanical,uv).a<.431)discard;
        }
        gl_FragColor=vec4(1.);
      }`
  });
  let target,room=null,reclining=0;
  return (camera,quality,active)=>{
    const direction=U.sunKey.value,grid=U.sunGrid.value;
    const movingSky=U.clockSky.value;
    if(!active||U.nightfall.value>.916||!movingSky&&U.night.value>.99||direction.y<=.005){
      const reset=grid.z>0;
      grid.z=0;
      return reset;
    }
    const concert=U.theater.value>.5;
    const radius=concert?5.25:7.5;
    const size=Math.min(renderer.capabilities.maxTextureSize,[1024,2048,3072][quality]);
    const changed=grid.z===0||concert!==room||target?.width!==size||direction.dot(axis)<.999997||reclining!==U.reclining.value;
    grid.set(1/size,1.72*radius/size,movingSky?.97:.746);
    if(changed){
      room=concert;
      reclining=U.reclining.value;
      axis.copy(direction);
      sun.position.copy(axis).multiplyScalar(40);
      sun.lookAt(0,0,0);
      sun.updateMatrixWorld();
    }
    camera.getWorldDirection(point);
    point.multiplyScalar(radius*.236).add(camera.position).applyMatrix4(sun.matrixWorldInverse);
    if(!changed&&Math.max(Math.abs(point.x-center.x),Math.abs(point.y-center.y))<radius*.224)return false;
    const span=2*radius/size;
    center.set(Math.round(point.x/span)*span,Math.round(point.y/span)*span,0);
    sun.left=center.x-radius;sun.right=center.x+radius;
    sun.bottom=center.y-radius;sun.top=center.y+radius;
    sun.updateProjectionMatrix();
    U.sunMatrix.value.multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse);
    if(!target||target.width!==size){
      target?.dispose();
      target=new T.WebGLRenderTarget(size,size,{
        format:T.RedFormat,depthTexture:new T.DepthTexture(size,size,T.UnsignedIntType),
        depthBuffer:true,minFilter:T.NearestFilter,magFilter:T.NearestFilter
      });
      U.sunDepth.value=target.depthTexture;
    }
    const previous=renderer.getRenderTarget(),old=scene.overrideMaterial;
    try{
      scene.overrideMaterial=material;
      renderer.setRenderTarget(target);
      renderer.render(scene,sun);
    }finally{
      renderer.setRenderTarget(previous);scene.overrideMaterial=old;
    }
    return true;
  };
}
