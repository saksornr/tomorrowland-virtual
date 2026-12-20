// A stackless triangle BVH supplements the coarser field at short distances.
// Keep the near-field objects in local coordinates. The inverse transforms
// for the boats follow their actual pitch and roll, without refitting a tree.
import {T} from './model.js';

const width=2048,leafSize=6;
// Seven moorings, one launch and three pairs of race marks. Instances
// sharing geometry reuse a single tree even if they move independently.
export const moored=7,seaObjects=moored+1+6;
export function preciseUniforms(){
  return {
    nearTree:{value:null},glassRoots:{value:new T.Vector2(-1,-1)},
    boatCount:{value:0},
    boatRoot:{value:new Int32Array(seaObjects).fill(-1)},
    jibColor:{value:Array.from({length:moored},()=>new T.Vector3())},
    boatFrame:{value:Array.from({length:seaObjects},()=>new T.Matrix4())},
    boatPosition:{value:Array.from({length:seaObjects},()=>new T.Vector3())}
  };
}
export function buildPrecision(U,batches,boats){
  // A node contains two texels (bounds + escape pointer + leaf count).
  // Children follow immediately. A triangle uses three texels: origin and
  // two edges, with a pair of daylight / evening responses per channel.
  const data=[];
  function build(g,accept){
    const index=g.index.array,{position,pigment,surface,normal,spill,access}=g.attributes;
    const P=position.array,N=normal.array,M=surface.array;
    const tris=[];
    for(let j=0;j<index.length;j+=3){
      const a=index[j]*3,b=index[j+1]*3,c=index[j+2]*3;
      const x=(P[a]+P[b]+P[c])/3,y=(P[a+1]+P[b+1]+P[c+1])/3,z=(P[a+2]+P[b+2]+P[c+2])/3;
      if(!accept(x,y,z,M[a]))continue;
      tris.push({v:[a,b,c],center:[x,y,z]});
    }
    function triangle(v){
      const [a,b,c]=v;
      const type=M[a],emission=type===8?1:type<8?M[a+1]*.02:0;
      const sky=.5+.5*N[a+1],ao=.22+.78*access.array[a/3*2]/255;
      const sun=Math.max(0,-N[a]*.611+N[a+1]*.619-N[a+2]*.494)*access.array[a/3*2+1]/255;
      const channel=k=>{
        const base=type===29?1:pigment.array[a+k]/255,light=spill.array[a+k]/118;
        const noon=base*((.441+.45*sky)*ao+sun*.547+.212*light+.297*emission);
        const dusk=base*((.124+.196*sky)*ao+.741*light+emission)+.067*light;
        return Math.min(255,Math.round(157*noon))+256*Math.min(255,Math.round(157*dusk));
      };
      // A negative first channel marks the jib. Apply its per-instance
      // colour after the intersection so every rig can share this tree.
      data.push(P[a],P[a+1],P[a+2],type===29?-1-channel(0):channel(0),
        P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2],channel(1),
        P[c]-P[a],P[c+1]-P[a+1],P[c+2]-P[a+2],channel(2));
    }
    function split(items){
      const address=data.length;
      const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      for(const {v} of items)for(const i of v)for(let k=0;k<3;k++){
        lo[k]=Math.min(lo[k],P[i+k]-.00003);
        hi[k]=Math.max(hi[k],P[i+k]+.00003);
      }
      const leaf=items.length<=leafSize;
      data.push(...lo,0,...hi,leaf?items.length:0);
      if(leaf){
        for(const {v} of items)triangle(v);
      }else{
        let axis=0;
        for(let k=1;k<3;k++)if(hi[k]-lo[k]>hi[axis]-lo[axis])axis=k;
        const mid=(hi[axis]+lo[axis])*.5;
        let i=0;
        for(let j=0;j<items.length;j++){
          if(items[j].center[axis]<mid){
            const tmp=items[i];items[i++]=items[j];items[j]=tmp;
          }
        }
        // An outsize polygon may enclose every smaller centroid.
        if(i<items.length*.15||i>items.length*.85){
          items.sort((a,b)=>a.center[axis]-b.center[axis]);
          i=items.length>>1;
        }
        split(items.slice(0,i));split(items.slice(i));
      }
      data[address+3]=data.length/4;
      return address/4;
    }
    return tris.length?split(tris):-1;
  }
  const hall=batches.find(b=>b.venue===0&&!b.relief);
  const tidal=batches.find(b=>b.venue===2);
  // Front trusses, speakers, steps and the DJ's instruments seen in the
  // booth awning. Skip alpha-tested leaves, handled in the island field.
  U.glassRoots.value.set(
    build(hall.geometry,(x,y,z,t)=>z> -6.55&&Math.abs(x)<4.4&&t<16),
    build(tidal.geometry,(x,y,z,t)=>t!==5&&(z+.05)*Math.cos(-.34)+(x-13.35)*Math.sin(-.34)>.093)
  );
  const roots=new Map();
  boats.forEach(({batch},i)=>{
    const key=batch.geometry.attributes.position;
    if(!roots.has(key))roots.set(key,build(batch.geometry,()=>true));
    if(batch.sailTint)U.jibColor.value[i].fromArray(batch.sailTint);
    U.boatRoot.value[i]=roots.get(key);
  });
  const rows=Math.ceil(data.length/(4*width));
  const padded=new Float32Array(4*width*rows);
  padded.set(data);
  const texture=new T.DataTexture(padded,width,rows,T.RGBAFormat,T.FloatType);
  texture.minFilter=texture.magFilter=T.NearestFilter;
  texture.needsUpdate=true;
  U.nearTree.value=texture;
  return ()=>updateBoatFrames(U,boats);
}

// The waterline also uses these transforms with ray tracing disabled.
export function updateBoatFrames(U,boats){
  U.boatCount.value=0;
  boats.forEach(({group},i)=>{
    if(i>=moored&&(!U.roam.value||!group.visible)){
      U.boatPosition.value[i].set(1000,1000,1000);return;
    }
    U.boatCount.value=i+1;
    group.updateWorldMatrix(true,false);
    U.boatFrame.value[i].copy(group.matrixWorld).invert();
    U.boatPosition.value[i].copy(group.position);
  });
}

export const triangleShader=`
  uniform highp sampler2D nearTree;
  uniform vec2 glassRoots;
  vec4 entryAt(int i){
    return texelFetch(nearTree,ivec2(i & 2047,i >> 11),0);
  }
  vec4 meshRay(int root,vec3 start,vec3 dir,float limit,vec3 tint){
    if(root<0)return vec4(0.);
    int address=root;
    int end=int(entryAt(address).w);
    vec3 inverseDir=(step(vec3(0.),dir)*2.-1.)/max(abs(dir),vec3(.0000001));
    float closest=limit;
    vec3 pigment=vec3(0.);
    for(int visit=0;visit<512;visit++){
      if(address>=end)break;
      vec4 low=entryAt(address),high=entryAt(address+1);
      vec3 a=(low.xyz-start)*inverseDir,b=(high.xyz-start)*inverseDir;
      vec3 s=min(a,b),e=max(a,b);
      if(max(max(s.x,s.y),max(s.z,.0003))>min(min(e.x,e.y),min(e.z,closest))){
        address=int(low.w);continue;
      }
      address+=2;
      for(int i=0;i<6;i++){
        if(i>=int(high.w))break;
        vec4 x=entryAt(address),y=entryAt(address+1),z=entryAt(address+2);
        address+=3;
        vec3 r=cross(dir,z.xyz);
        float det=dot(r,y.xyz);
        if(abs(det)<.0000000005)continue;
        vec3 h=start-x.xyz;
        float u=dot(r,h)/det;
        if(u<0.||u>1.)continue;
        vec3 q=cross(h,y.xyz);
        float v=dot(q,dir)/det;
        if(v<0.||u+v>1.)continue;
        float t=dot(q,z.xyz)/det;
        if(t>.0003&&t<closest){
          closest=t;
          pigment=vec3(x.w,y.w,z.w);
        }
      }
    }
    if(closest>=limit)return vec4(0.);
    bool jib=pigment.x<0.;
    if(jib)pigment.x=-pigment.x-1.;
    vec3 evening=floor(pigment/256.);
    vec3 daylight=pigment-256.*evening;
    vec3 color=mix(daylight,evening,night)/157.;
    return vec4(jib?color*tint:color,closest);
  }
  vec4 meshRay(int root,vec3 start,vec3 dir,float limit){
    return meshRay(root,start,dir,limit,vec3(1.));
  }
`;
