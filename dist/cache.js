import {T} from './model.js';

// Preserve the exact color and depth of stationary scenery on slow GPUs.
// The active screens, light beams, sparks, rides and nearby dancers stay
// in the live pass and still meet the silhouettes at their true depth.
export function addArchitecture(parent,batch,material){
  const geometry=batch.geometry,indices=geometry.index.array;
  const props=geometry.attributes.surface.array;
  const dynamic=[],stable=[];
  for(let j=0;j<indices.length;j+=3){
    const surface=props[indices[j]*3];
    const active=surface===13||surface===8||surface===9;
    const list=active?dynamic:stable;
    list.push(indices[j],indices[j+1],indices[j+2]);
  }
  function part(list,layer){
    if(!list.length)return;
    const g=new T.BufferGeometry();
    g.setIndex(new T.BufferAttribute(new Uint32Array(list),1));
    for(const [name,attribute] of Object.entries(geometry.attributes))g.setAttribute(name,attribute);
    g.boundingSphere=geometry.boundingSphere;
    const mesh=new T.Mesh(g,material);
    mesh.layers.set(layer);
    parent.add(mesh);
  }
  part(stable,1);
  part(dynamic,0);
}

export function sceneryCache(renderer,scene,camera,U){
  const canvas=renderer.domElement;
  const gl=renderer.getContext();
  const uniforms={cacheColor:{value:null},cacheDepth:{value:null},
    pulse:U.thump,sync:U.playing,level:U.energy};
  const material=new T.ShaderMaterial({uniforms,depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth,
    vertexShader:`
    varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
    varying vec2 coord;
    uniform sampler2D cacheColor,cacheDepth;
    uniform float pulse,sync,level;
    void main(){
      vec4 pixel=texture2D(cacheColor,coord);
      if(pixel.a<.04)discard;
      gl_FragDepth=texture2D(cacheDepth,coord).r;
      vec3 c=min(pixel.rgb/max(.57,pixel.a),vec3(1.));
      c*=1.+(.024+.053*sync)*(pulse-.26)+.023*(level-.39);
      gl_FragColor=vec4(c,1.);
    }`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  quad.renderOrder=-94;
  quad.visible=false;
  scene.add(quad);
  let target,base=-2;
  return (enabled,refresh)=>{
    if(!enabled){
      if(target){target.dispose();target=null}
      quad.visible=false;
      camera.layers.enable(1);
      renderer.render(scene,camera);
      return;
    }
    if(!target||target.width!==canvas.width||target.height!==canvas.height){
      target?.dispose();
      const d=new T.DepthTexture(canvas.width,canvas.height,T.UnsignedIntType);
      target=new T.WebGLRenderTarget(canvas.width,canvas.height,{
        depthBuffer:true,depthTexture:d,
        minFilter:T.NearestFilter,magFilter:T.NearestFilter,
        samples:Math.min(4,gl.getParameter(gl.MAX_SAMPLES))
      });
      uniforms.cacheColor.value=target.texture;
      uniforms.cacheDepth.value=d;
      refresh=true;
    }
    if(refresh||Math.abs(U.cue.value-base)>.49){
      base=U.cue.value;
      renderer.setRenderTarget(target);
      camera.layers.set(1);
      renderer.setClearColor(0,0);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      renderer.setClearColor(0,1);
    }
    quad.visible=true;
    camera.layers.set(0);
    renderer.render(scene,camera);
  };
}
