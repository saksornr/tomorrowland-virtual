// The island and the larger concert bowl occupy the same world coordinates.
// Keep them in separate acceleration structures. Flatten into R8 rather than
// requiring high-end 3D texture dimensions or a floating-point color target.
import {T} from './model.js';
export const volumes=[
  {name:'island',origin:[-24,-.125,-20],size:[384,80,320],scale:8},
  {name:'hall',origin:[-8.96,1.6,-9.92],size:[448,176,128],scale:25}
];
export const row=4096,table=2048;
export function volumeBytes(grid){return grid.size.reduce((x,y)=>x*y)+table}
export function decodeVolume(buffer,grid){
  if(buffer.byteLength!==volumeBytes(grid))throw Error('Invalid '+grid.name+' ray field');
  const indices=new Uint8Array(buffer,table);
  const field=new T.DataTexture(indices,row,indices.length/row,T.RedFormat);
  const palette=new T.DataTexture(new Uint8Array(buffer,0,table),256,2,T.RGBAFormat);
  for(const t of [field,palette]){
    t.minFilter=t.magFilter=T.NearestFilter;
    t.needsUpdate=true;
  }
  return {field,palette,origin:new T.Vector4(...grid.origin,grid.scale),size:new T.Vector3(...grid.size)};
}
export function rayUniforms(){
  return {rt:{value:0},rtField:{value:null},rtPalette:{value:null},
    rtOrigin:{value:new T.Vector4()},rtSize:{value:new T.Vector3()},gi:{value:0}};
}
export function setField(U,volume){
  U.rt.value=volume?1:0;
  if(!volume)return;
  U.rtField.value=volume.field;
  U.rtPalette.value=volume.palette;
  U.rtOrigin.value=volume.origin;
  U.rtSize.value=volume.size;
}

// World-space ray tracing. For distance d the open cube extending d-1 cells
// around the sample is empty. Jump straight to its exit plane, retaining a
// regular grid DDA at d=1. Distances, origins and normals stay in world space
// at the interface, even for a ray starting beyond the volume's bounds.
export const rayShader=`
  uniform highp sampler2D rtField,rtPalette;
  uniform vec4 rtOrigin;
  uniform vec3 rtSize;
  uniform float rt,gi;
  int cellAt(ivec3 cell){
    int address=cell.x+int(rtSize.x)*(cell.y+int(rtSize.y)*cell.z);
    return int(floor(texelFetch(rtField,ivec2(address & 4095,address >> 12),0).r*255.+.5));
  }
  vec3 sceneRay(vec3 origin,vec3 dir,float limit,bool shadow){
    vec3 o=(origin-rtOrigin.xyz)*rtOrigin.w;
    vec3 forward=step(vec3(0.),dir);
    vec3 inv=(2.*forward-1.)/max(vec3(.00001),abs(dir));
    vec3 first=(rtSize*(1.-forward)-o)*inv,last=(rtSize*forward-o)*inv;
    float at=max(max(max(first.x,first.y),first.z),0.)+.003;
    float endAt=min(min(last.x,last.y),min(last.z,limit*rtOrigin.w));
    float penumbra=1.;
    for(int i=0;i<48;i++){
      if(at>=endAt)break;
      vec3 q=o+dir*at,cell=floor(q);
      int val=cellAt(ivec3(cell));
      if(val>31){
        return vec3(float(val),at/rtOrigin.w,0.);
      }
      float span=float(max(1,val)-1);
      if(shadow){
        float clearance=span+.48;
        penumbra=min(penumbra,clearance*10./(at+1.));
      }
      vec3 bounds=cell+forward+(2.*forward-1.)*span;
      vec3 nextPlane=(bounds-o)*inv;
      at=max(at+.002,min(min(nextPlane.x,nextPlane.y),nextPlane.z)+.002);
    }
    return vec3(0.,limit,penumbra);
  }
  vec3 raySky(vec3 d){
    float up=smoothstep(-.27,.72,d.y);
    vec3 sun=mix(vec3(.82,.851,.926),vec3(.294,.527,.784),up);
    vec3 west=mix(vec3(1.05,.515,.232),vec3(.123,.124,.337),up);
    west=mix(west,vec3(.067,.096,.234),cue);
    float disc=pow(max(0.,dot(d,normalize(vec3(-.61,.62,-.494)))),62.);
    return mix(sun,west,night)*(.29+.71*smoothstep(-.15,.09,d.y))+
      vec3(1.64,1.279,.831)*disc*(1.-night*.78);
  }
  vec3 rayLight(vec3 hit,vec3 dir,vec3 miss){
    int id=int(hit.x);
    if(id==0)return miss;
    if(id==255){
      return mix(vec3(1.58,.746,.185),vec3(.422,1.013,1.83),cue)*(.82+.48*thump);
    }
    vec4 c=mix(texelFetch(rtPalette,ivec2(id,0),0),texelFetch(rtPalette,ivec2(id,1),0),night);
    vec3 reflected=c.rgb*(1.604+c.a*(.33+.51*thump)*night);
    reflected=mix(reflected,vec3(.233,.651,1.156)*dot(reflected,vec3(.4,.48,.29)),cue*theater);
    return mix(reflected,miss,smoothstep(5.,32.,hit.y)*.46);
  }
  // Reconstruct radiance across a hit footprint. A single return at cell
  // boundaries creates square colour patches on smooth glass. Interpolate
  // along the two tangent axes, ignoring empty cells across silhouettes.
  vec3 gatherNeighbor(vec3 cell,float weight,vec3 center){
    ivec3 c=ivec3(clamp(cell,vec3(0.),rtSize-1.));
    int index=cellAt(c);
    if(index<=31)return center*weight;
    return rayLight(vec3(float(index),0.,0.),vec3(0.),center)*weight;
  }
  vec3 glossyLight(vec3 hit,vec3 start,vec3 dir,vec3 miss){
    vec3 color=rayLight(hit,dir,miss);
    if(hit.x<.5||fx<.5)return color;
    vec3 a=(start-rtOrigin.xyz+dir*hit.y)*rtOrigin.w;
    vec3 cell=floor(a),coord=fract(a)-.5;
    vec3 d=abs(dir);
    vec3 u=d.x>d.z?vec3(0.,0.,1.):vec3(1.,0.,0.);
    vec3 v=d.y>max(d.x,d.z)?vec3(1.,0.,1.)-u:vec3(0.,1.,0.);
    vec2 coeff=vec2(dot(coord,u),dot(coord,v));
    vec3 A=sign(coeff.x)*u,B=sign(coeff.y)*v;
    vec2 f=abs(coeff);
    vec3 result=color*(1.-f.x)*(1.-f.y);
    result+=gatherNeighbor(cell+A,f.x*(1.-f.y),color);
    result+=gatherNeighbor(cell+B,f.y*(1.-f.x),color);
    result+=gatherNeighbor(cell+A+B,f.x*f.y,color);
    return result;
  }
  vec3 reflectScene(vec3 p,vec3 n,vec3 r){
    vec3 start=p+n*(1.43/rtOrigin.w)+r*(.42/rtOrigin.w);
    vec3 hit=sceneRay(start,r,18.,false);
    return glossyLight(hit,start,r,raySky(r));
  }
`;
