import {T} from './model.js';
import {filmShader} from './film.js';

// Keep the energy of lights and sparks beyond display white until the last
// pass. Downsample isotropically, using a soft threshold only in the first
// pass. Low-frequency scattering never blurs the underlying scene.
const vert=`
varying vec2 p;
void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const scattering=`
uniform highp sampler2D image,surfaceDepth,beams;
uniform vec2 stepUV;
uniform float extract;
varying vec2 p;
vec4 tap(vec2 q){
  vec2 uv=p+stepUV*q;
  vec4 sampleColor=texture2D(image,uv);
  if(extract<.5)return sampleColor;
  vec3 c=clamp(sampleColor.rgb+texture2D(beams,uv).rgb,0.,3.61);
  float light=dot(c,vec3(.289,.577,.134));
  float hi=max(c.r,max(c.g,c.b));
  float gate=smoothstep(.614,1.32,.62*hi+.38*light);
  // Store the open sky mask in the unused alpha channel. It is blurred
  // with the bright pass, acting as a soft visibility function for shafts.
  float sky=step(.999999,texture2D(surfaceDepth,uv).r);
  return vec4(c*c*gate,sky);
}
void main(){
  vec4 color=.25*tap(vec2(0.));
  color+=(tap(vec2(-1.,-1.))+tap(vec2(1.,1.))+tap(vec2(-1.,1.))+tap(vec2(1.,-1.)))*.125;
  color+=(tap(vec2(-1.69,0.))+tap(vec2(1.69,0.))+tap(vec2(0.,1.69))+tap(vec2(0.,-1.69)))*.0625;
  gl_FragColor=color;
}`;
const expose=`
uniform highp sampler2D image,surfaceDepth,nearHalo,midHalo,farHalo,beams;
uniform float night,cue,theater,pixels,viewDepth,mapView,pov;
uniform vec3 closeFocus;
uniform float useFocus,sharpen;
uniform vec3 sunUV;
`+filmShader+`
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
// The focus follows the camera target. Keep the concert architecture and
// map sharp. Gather foreground highlights over a small disk in linear light
// and suppress nearer surfaces when resolving an out-of-focus background.
vec3 focus(vec3 c,float z){
  vec3 sum=c*c;
  if(useFocus<.5||mapView>.99||z>clip.y*.97&&closeFocus.y==0.)return sum;
  float defocus=max(abs(viewDepth/z-1.)-.173,0.);
  float scale=clamp(.00131/texel.y,.662,2.08);
  float radius=min(defocus*1.193,mix(3.04,1.32,pov))*scale*(1.-mapView);
  // Let the eye accommodate people at arm's length without blurring the
  // stage. This also keeps the wearer's hands sharp against bright lamps.
  radius*=mix(1.,.19+.81*smoothstep(1.09,2.3,z),pov);
  // Follow the speaker's posed eyes. Include the full depth of the
  // head and admit a wider cone as we refocus on a dancing pair.
  float plane=clamp(z,closeFocus.z,closeFocus.x);
  float portrait=smoothstep(.145,.67,abs(1.-plane/z))*closeFocus.y;
  radius=mix(radius,4.73*portrait*scale,closeFocus.y);
  if(radius<.38)return sum;
  vec2 d=vec2(.971,.239);
  float total=1.;
  for(int i=0;i<12;i++){
    vec2 q=p+d*texel*radius*sqrt((float(i)+.57)/12.);
    float neighbor=depth(q);
    float w=1.-smoothstep(.026,.21,(z-neighbor)/z);
    vec3 sampleColor=clamp(texture2D(image,q).rgb,0.,3.4);
    sum+=sampleColor*sampleColor*w;
    total+=w;
    d=mat2(-.737369,.67549,-.67549,-.737369)*d;
  }
  return mix(c*c,sum/total,smoothstep(.38,1.13,radius))*(1.-.169*portrait);
}
vec3 shafts(float jitter){
  float strength=theater*sunUV.z*(1.-cue);
  if(strength<.001)return vec3(0.);
  vec2 delta=sunUV.xy-p;
  float angle=length(delta/texel)/pixels;
  float source=texture2D(nearHalo,sunUV.xy).a;
  float optical=0.;
  // March towards the projected sun, retaining gaps between branches,
  // sculpture, and trusswork. Jitter is fixed in screen space when paused.
  for(int i=0;i<18;i++){
    float f=(float(i)+jitter)/18.;
    optical+=texture2D(nearHalo,p+delta*f*.923).a*(1.-.68*f);
  }
  vec3 tint=mix(vec3(1.,.834,.563),vec3(1.,.426,.108),night);
  float veil=.146*exp(-angle*10.1)+.009*exp(-angle*2.41);
  float halo=source*(.57*exp(-angle*38.)+.387*exp(-angle*17.));
  return tint*strength*(halo+veil*optical/11.88);
}
vec3 glow(sampler2D field,vec2 offset){
  return .25*(texture2D(field,p+offset).rgb+texture2D(field,p-offset).rgb+
       texture2D(field,p+vec2(offset.x,-offset.y)).rgb+texture2D(field,p+vec2(-offset.x,offset.y)).rgb);
}
// Work in the scene's square-root palette. Sharpen along a contour
// more than across it, and keep highlights inside their local range.
vec3 reconstruct(){
  vec3 c=texture2D(image,p).rgb;
  if(sharpen==0.)return c;
  vec2 x=vec2(texel.x,0.),y=vec2(0.,texel.y);
  vec3 l=texture2D(image,p-x).rgb,r=texture2D(image,p+x).rgb;
  vec3 u=texture2D(image,p-y).rgb,d=texture2D(image,p+y).rgb;
  vec3 lum=vec3(.25,.6,.15);
  float dx=abs(dot(r-l,lum))+.035,dy=abs(dot(d-u,lum))+.035;
  vec3 soft=mix(l+r,u+d,dx/(dx+dy))*.5;
  vec3 lo=min(min(l,r),min(u,d)),hi=max(max(l,r),max(u,d));
  return clamp(c+sharpen*(c-soft),min(c,lo),max(c,hi));
}
void main(){
  vec3 imageColor=max(vec3(0.),reconstruct());
  float z=depth(p);
  #ifdef PORTRAIT_ONLY
  // Lite already developed the image. Reuse the same depth-aware disk
  // without the HDR chain, screen-space lighting or a second film curve.
  gl_FragColor=vec4(sqrt(focus(imageColor,z)),1.);
  #else
  float ambient=contact(z);
  float shade=mix(ambient,1.,smoothstep(.721,1.299,max(imageColor.r,max(imageColor.g,imageColor.b))));
  vec3 radiance=focus(imageColor,z)*shade*shade;
  vec3 fog=texture2D(beams,p).rgb;
  radiance+=fog*(fog+imageColor*1.36);
  vec3 scatter=glow(nearHalo,texel*1.85)*.493+glow(midHalo,texel*6.31)*.314+glow(farHalo,texel*14.7)*.193;
  float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  radiance+=scatter*mix(.103,.213+.051*cue,night)+shafts(dither);
  // Cosine falloff through the lens is gentle enough to keep the venues
  // at the edges of a portrait view legible.
  vec2 field=p-.5;
  radiance*=1.-dot(field,field)*mix(.406,.229,mapView);
  gl_FragColor=vec4(developFilm(radiance)+(dither-.5)/255.,1.);
  #endif
}`;
export function lens(renderer,scene,camera,U,rig){
  const gl=renderer.isWebGPU?null:renderer.getContext();
  const hdr=!!gl&&!!renderer.extensions.has('EXT_color_buffer_float');
  const formats=hdr?gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES):[];
  // WebGPU has no multisampled half-float targets here. Its own pipeline uses temporal anti-aliasing.
  const samples=gl?Array.from(formats||[]).filter(n=>n>=2&&n<=4).sort((a,b)=>b-a)[0]:1;
  const canvas=renderer.domElement;
  const depth={value:null},beams={value:null},sun=new T.Vector3();
  const common={beams,surfaceDepth:depth,image:{value:null},stepUV:{value:new T.Vector2()},extract:{value:0}};
  const uniforms={sharpen:{value:0},useFocus:{value:1},beams,pov:U.pov,night:U.night,theater:U.theater,cue:U.cue,pixels:U.pixels,
    sunUV:{value:new T.Vector3()},viewDepth:U.viewDepth,mapView:U.mapView,
    image:{value:null},surfaceDepth:depth,clip:{value:new T.Vector2()},closeFocus:{value:new T.Vector3()},
    nearHalo:{value:null},midHalo:{value:null},farHalo:{value:null},texel:{value:new T.Vector2()}};
  const material=(uniforms,fragmentShader)=>new T.ShaderMaterial({
    uniforms,fragmentShader,vertexShader:vert,depthTest:false,depthWrite:false,blending:T.NoBlending
  });
  const down=material(common,scattering),resolve=material(uniforms,expose);
  const portrait=material(uniforms,expose);
  portrait.defines={PORTRAIT_ONLY:1};
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),resolve);
  const cam=new T.OrthographicCamera(-1,1,1,-1,.01,2);
  quad.frustumCulled=false;
  let buffer,light,standard,chain=[];
  function release(){
    buffer?.dispose();buffer=null;
    light?.dispose();light=null;
    for(const level of chain)level.dispose();
    chain=[];
  }
  function develop(draw,enabled,focus=null,useFocus=true,w=canvas.width,h=canvas.height){
    uniforms.useFocus.value=Number(useFocus);
    uniforms.sharpen.value=Math.min(.48,2.4*(1-w/canvas.width));
    const weight=focus?.weight||0,distance=focus?.distance||0;
    uniforms.closeFocus.value.set(distance,weight,focus?.near??distance);
    if(standard&&(!weight||enabled&&samples)){
      standard.dispose();standard=null;
    }
    if(!enabled||!samples){
      release();
      U.hdr.value=0;
      rig.prepare();
      if(!weight){draw();return}
      if(standard?.width!==w||standard.height!==h){
        standard?.dispose();
        standard=new T.WebGLRenderTarget(w,h,{
          depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType),
          samples:gl?Math.min(4,gl.getParameter(gl.MAX_SAMPLES)):0
        });
      }
      renderer.setRenderTarget(standard);
      draw();
      renderer.setRenderTarget(null);
      uniforms.image.value=standard.texture;
      uniforms.surfaceDepth.value=standard.depthTexture;
      uniforms.texel.value.set(1/w,1/h);
      uniforms.clip.value.set(camera.near,camera.far);
      quad.material=portrait;
      renderer.render(quad,cam);
      return;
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
      light=new T.WebGLRenderTarget(Math.ceil(w/2),Math.ceil(h/2),{type:T.HalfFloatType,depthBuffer:false});
      beams.value=light.texture;
      uniforms.texel.value.set(1/w,1/h);
      uniforms.image.value=buffer.texture;
      uniforms.surfaceDepth.value=buffer.depthTexture;
      uniforms.nearHalo.value=chain[1].texture;
      uniforms.midHalo.value=chain[3].texture;
      uniforms.farHalo.value=chain[4].texture;
    }
    U.hdr.value=1;
    const lit=rig.prepare(buffer.depthTexture,light);
    beams.value=lit?light.texture:null;
    renderer.setRenderTarget(buffer);
    draw();
    if(lit){
      const layers=camera.layers.mask;
      camera.layers.set(2);
      renderer.setRenderTarget(light);
      renderer.render(rig.scene,camera);
      camera.layers.mask=layers;
    }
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
    sun.copy(U.sunKey.value).lerp(U.sunsetSun.value,U.night.value);
    sun.transformDirection(camera.matrixWorldInverse);
    const front=sun.z<-.01;
    if(front)sun.applyMatrix4(camera.projectionMatrix);
    const fade=front?1-T.MathUtils.smoothstep(Math.max(Math.abs(sun.x),Math.abs(sun.y)),1.,1.27):0;
    uniforms.sunUV.value.set(.5+.5*sun.x,.5+.5*sun.y,fade);
    renderer.render(quad,cam);
  }
  develop.hdr=!!samples;
  return develop;
}
