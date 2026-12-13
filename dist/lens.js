import {T} from './model.js';

// Keep the energy of lights and sparks beyond display white until the last
// pass. Downsample isotropically, using a soft threshold only in the first
// pass. Low-frequency scattering never blurs the underlying scene.
const vert=`
varying vec2 p;
void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const scattering=`
uniform sampler2D image;
uniform vec2 stepUV;
uniform float extract;
varying vec2 p;
vec3 tap(vec2 q){
  vec3 c=texture2D(image,p+stepUV*q).rgb;
  if(extract>.5){
    float light=dot(c,vec3(.289,.577,.134));
    float hi=max(c.r,max(c.g,c.b));
    c=min(c,vec3(3.25));
    c*=smoothstep(.642,1.27,.66*hi+.34*light)*(.52+.48*min(1.8,light));
  }
  return c;
}
void main(){
  vec3 color=.25*tap(vec2(0.));
  color+=(tap(vec2(-1.,-1.))+tap(vec2(1.,1.))+tap(vec2(-1.,1.))+tap(vec2(1.,-1.)))*.125;
  color+=(tap(vec2(-1.69,0.))+tap(vec2(1.69,0.))+tap(vec2(0.,1.69))+tap(vec2(0.,-1.69)))*.0625;
  gl_FragColor=vec4(color,1.);
}`;
const expose=`
uniform highp sampler2D image,surfaceDepth,nearHalo,midHalo,farHalo;
uniform float night,cue,theater,pixels;
uniform vec2 clip;
uniform vec2 texel;
varying vec2 p;
float depth(vec2 q){
  float d=texture2D(surfaceDepth,q).r;
  return clip.x*clip.y/(clip.y-d*(clip.y-clip.x));
}
// Compare opposite horizon slopes in camera space. A sloping but flat
// surface cancels. Nearby hands, treads, stone joints and pipework retain
// their contact shadows as the crowd and the camera move.
float horizon(vec2 delta,float z,float radius){
  float dz=z-depth(p+delta*texel);
  float falloff=1.-smoothstep(.63,3.73,abs(dz)/radius);
  float lateral=length(delta)*z/pixels;
  return dz*inversesqrt(dz*dz+lateral*lateral+.0000001)*falloff;
}
float contact(float z){
  if(z>clip.y*.97)return 1.;
  float radius=clamp(z/pixels*23.,.039,.253);
  vec2 d=vec2(.978,.207);
  float occ=0.;
  for(int k=0;k<6;k++){
    vec2 off=d*max(1.51,radius*pixels/z*(.098+.098*float(k)));
    occ+=max(0.,horizon(off,z,radius)+horizon(-off,z,radius)-.127);
    d=mat2(.412,.911,-.911,.412)*d;
  }
  return exp(-occ*.066);
}
vec3 shoulder(vec3 c){
  float m=max(c.r,max(c.g,c.b));
  // Ease into white with a common gain so saturated lamps keep their hue.
  float above=max(0.,m-.715);
  float compressed=.715+.285*(1.-exp(-above*3.49));
  vec3 scaled=c*min(1.,compressed/max(.001,m));
  vec3 clipRGB=min(vec3(.715),c)+.285*(1.-exp(-max(vec3(0.),c-.715)*3.49));
  return mix(scaled,clipRGB,.58);
}
vec3 glow(sampler2D field,vec2 offset){
  return .25*(texture2D(field,p+offset).rgb+texture2D(field,p-offset).rgb+
       texture2D(field,p+vec2(offset.x,-offset.y)).rgb+texture2D(field,p+vec2(-offset.x,offset.y)).rgb);
}
void main(){
  vec3 imageColor=max(vec3(0.),texture2D(image,p).rgb);
  float z=depth(p);
  float ambient=contact(z);
  vec3 radiance=imageColor*mix(ambient,1.,smoothstep(.721,1.299,max(imageColor.r,max(imageColor.g,imageColor.b))));
  vec3 scatter=glow(nearHalo,texel*2.39)*.136+glow(midHalo,texel*8.13)*.153+glow(farHalo,texel*19.4)*.169;
  vec3 c=radiance+scatter*mix(.379,.91+.193*cue,night);
  // Preserve midtone detail on surfaces under different color temperatures.
  float luma=dot(c,vec3(.246,.668,.086));
  c=mix(vec3(luma),c,.956+.059*night);
  c*=mix(vec3(.973,.991,1.027),vec3(.993,.984,.963),night);
  c*=1.-.031*theater*night;
  c=shoulder(c);
  c=c*(1.041-.031*night)-.014;
  c+=vec3(.014,.01,.022)*(1.-smoothstep(.01,.207,luma));
  float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(c+(dither-.5)/255.,1.);
}`;
export function lens(renderer,camera,U){
  const gl=renderer.getContext();
  const hdr=!!renderer.extensions.has('EXT_color_buffer_float');
  const formats=hdr?gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES):[];
  const samples=Array.from(formats||[]).filter(n=>n>=2&&n<=4).sort((a,b)=>b-a)[0];
  const canvas=renderer.domElement;
  const common={image:{value:null},stepUV:{value:new T.Vector2()},extract:{value:0}};
  const uniforms={night:U.night,theater:U.theater,cue:U.cue,pixels:U.pixels,
    image:{value:null},surfaceDepth:{value:null},clip:{value:new T.Vector2()},
    nearHalo:{value:null},midHalo:{value:null},farHalo:{value:null},texel:{value:new T.Vector2()}};
  const material=(uniforms,fragmentShader)=>new T.ShaderMaterial({
    uniforms,fragmentShader,vertexShader:vert,depthTest:false,depthWrite:false,blending:T.NoBlending
  });
  const down=material(common,scattering),resolve=material(uniforms,expose);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),resolve);
  const cam=new T.OrthographicCamera(-1,1,1,-1,.01,2);
  quad.frustumCulled=false;
  let buffer,chain=[];
  function release(){
    buffer?.dispose();buffer=null;
    for(const level of chain)level.dispose();
    chain=[];
  }
  return function develop(draw,enabled){
    const w=canvas.width,h=canvas.height;
    if(!enabled||!samples){
      release();
      U.hdr.value=0;
      draw();return;
    }
    if(buffer?.width!==w||buffer.height!==h){
      release();
      buffer=new T.WebGLRenderTarget(w,h,{
        depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType),
        type:T.HalfFloatType,samples
      });
      for(const scale of [2,4,8,16,32]){
        chain.push(new T.WebGLRenderTarget(Math.max(1,w/scale|0),Math.max(1,h/scale|0),
          {type:T.HalfFloatType,depthBuffer:false}));
      }
      uniforms.texel.value.set(1/w,1/h);
      uniforms.image.value=buffer.texture;
      uniforms.surfaceDepth.value=buffer.depthTexture;
      uniforms.nearHalo.value=chain[1].texture;
      uniforms.midHalo.value=chain[3].texture;
      uniforms.farHalo.value=chain[4].texture;
    }
    U.hdr.value=1;
    renderer.setRenderTarget(buffer);
    draw();
    quad.material=down;
    let source=buffer;
    for(const target of chain){
      common.image.value=source.texture;
      common.stepUV.value.set(.941/source.width,.941/source.height);
      common.extract.value=Number(source===buffer);
      renderer.setRenderTarget(target);
      renderer.render(quad,cam);
      source=target;
    }
    renderer.setRenderTarget(null);
    quad.material=resolve;
    uniforms.clip.value.set(camera.near,camera.far);
    renderer.render(quad,cam);
  };
}
