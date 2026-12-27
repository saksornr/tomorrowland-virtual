// A small mesh builder for the festival's architecture. A batch contains indexed
// triangles in world space, plus its practical lights and optical glints.
import * as T from './vendor/three.js';
export {T};
export const PI=Math.PI, TAU=2*PI, sides=[-1,1], {sin,cos,sqrt}=Math;
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const mix=(a,b,f)=>a+(b-a)*f;
export const vec=a=>new T.Vector3(...a);
export function random(seed=124345){
  return (a=0,b=1)=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return a+(b-a)*seed/4294967296;
  };
}
export const pick=(list,rand)=>list[Math.floor(rand()*list.length)];
export function rgb(c){return [(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]}
export function tint(c,k){
  return rgb(c).reduce((n,v)=>(n<<8)+Math.min(255,Math.max(0,Math.round(v*255*k))),0);
}
// Material type controls reflection, roughness, surface pattern and animation.
export const paint=(c,type=0,glow=0,phase=0)=>[c,type,glow,phase];
export const lit=(c,strength=1,phase=0)=>paint(c,1,strength,phase);
export const alloy=(c,strength=0)=>paint(c,2,strength);
export const leaves=(c,shade=1)=>paint(tint(c,shade),3);
export const timber=c=>paint(c,4);
export const crystal=(c,g=.12)=>paint(c,5,g);
export const paving=c=>paint(c,6);
export const stone=c=>paint(c,7);
export const canvasPanel=c=>paint(c,26,0,1);
export const video=(c,phase=0)=>paint(c,8,1,phase);
export const lamp=lit(0xffcf75,1.85), linen=0xf4e5c6, black=0x171727;
export const brass=alloy(0xd38a39), gold=alloy(0xfac16a,.03), copper=alloy(0xa95326);
const templates=new Map();
function cached(id,create){
  if(!templates.has(id))templates.set(id,create());
  return templates.get(id);
}
const unitY=new T.Vector3(0,1,0), tmp=new T.Vector3(), rot=new T.Quaternion();
const mat=new T.Matrix4(),normalMat=new T.Matrix3();
function storage(n){
  return {p:new Float32Array(n*3),n:new Float32Array(n*3),c:new Uint8Array(n*3),
    m:new Uint8Array(n*3)};
}
function grow(A,n){
  const B=new A.constructor(n);
  B.set(A);
  return B;
}
export class Batch {
  constructor(size=2048){
    this.capacity=size;
    this.data=storage(size);
    this.count=0;
    this.indices=new Uint32Array(size*4);
    this.indexCount=0;
    this.flashes=[];
    this.lights=[];
    this.beams=[];
    this.root=new Form(this,new T.Matrix4());
  }
  reserve(n,nidx){
    if(this.count+n>this.capacity){
      this.capacity=Math.max(this.capacity*2,this.count+n);
      for(const attr in this.data)this.data[attr]=grow(this.data[attr],this.capacity*3);
    }
    if(this.indexCount+nidx>this.indices.length)
      this.indices=grow(this.indices,Math.max(this.indices.length*2,this.indexCount+nidx));
  }
  add(geo,transform,material,variation=1){
    const {position,normal,color}=geo.attributes;
    const length=position.count, index=geo.index?.array;
    const count=index?.length||length;
    this.reserve(length,count);
    const {p,n,c,m}=this.data, e=transform.elements;
    const N=normalMat.getNormalMatrix(transform).elements;
    const [t,type,em,phase]=typeof material==='number'?[material,0,0,0]:material;
    const r=(t>>16&255)*variation,g=(t>>8&255)*variation,b=(t&255)*variation;
    const P=position.array,norm=normal.array,H=color?.array;
    for(let i=0,j=this.count*3;i<length*3;i+=3,j+=3){
      const x=P[i],y=P[i+1],z=P[i+2],a=norm[i],u=norm[i+1],v=norm[i+2];
      p[j]=x*e[0]+y*e[4]+z*e[8]+e[12];
      p[j+1]=x*e[1]+y*e[5]+z*e[9]+e[13];
      p[j+2]=x*e[2]+y*e[6]+z*e[10]+e[14];
      const ax=N[0]*a+N[3]*u+N[6]*v,ay=N[1]*a+N[4]*u+N[7]*v,az=N[2]*a+N[5]*u+N[8]*v;
      const inv=1/(sqrt(ax*ax+ay*ay+az*az)||1);
      n[j]=ax*inv;n[j+1]=ay*inv;n[j+2]=az*inv;
      c[j]=Math.min(255,r*(H?H[i]:1));
      c[j+1]=Math.min(255,g*(H?H[i+1]:1));
      c[j+2]=Math.min(255,b*(H?H[i+2]:1));
      m[j]=type;
      if(type>=16&&type<=19||type===26&&phase){
        const uv=geo.attributes.uv.array,k=i*2/3;
        m[j+1]=Math.round(255*clamp(uv[k]));
        // Reserve zero for the hammock. The rest of the byte is weft
        // distance on canvas, even when the same panel is used twice.
        const start=type===26?1:0;
        m[j+2]=start+Math.round((255-start)*clamp(uv[k+1]));
      }else if(type===13){
        // The arched video walls use local panel coordinates.
        m[j+1]=Math.round(255*clamp(.5+x/em));
        m[j+2]=Math.round(255*clamp(y/phase));
      }else{
        m[j+1]=Math.round(Math.min(255,em*50));m[j+2]=phase;
      }
    }
    for(let j=0;j<count;j++)this.indices[this.indexCount++]=this.count+(index?index[j]:j);
    this.count+=length;
  }
  finish(){
    const geo=new T.BufferGeometry(),length=this.count*3;
    const push=(id,arr,norm=false)=>geo.setAttribute(id,new T.BufferAttribute(arr.slice(0,length),3,norm));
    push('position',this.data.p);
    push('normal',this.data.n);
    push('pigment',this.data.c,true);
    push('surface',this.data.m);
    geo.setIndex(new T.BufferAttribute(this.indices.slice(0,this.indexCount),1));
    geo.computeBoundingSphere();
    this.data=this.indices=null;
    this.geometry=geo;
    return this;
  }
}
export class Form {
  constructor(batch,transform){
    this.batch=batch;
    this.transform=transform;
  }
  point(x,y,z){return tmp.set(x,y,z).applyMatrix4(this.transform).toArray()}
  at(x=0,y=0,z=0,ry=0,rz=0,rx=0){
    const tr=new T.Matrix4();
    if(ry||rz||rx)tr.makeRotationFromEuler(new T.Euler(rx,ry,rz,'YZX'));
    tr.setPosition(x,y,z);
    return new Form(this.batch,tr.premultiply(this.transform));
  }
  scale(x,y=x,z=x){
    return new Form(this.batch,this.transform.clone().scale(tmp.set(x,y,z)));
  }
  put(geo,c,x=0,y=0,z=0,w=1,h=1,d=1){
    mat.makeScale(w,h,d).setPosition(x,y,z).premultiply(this.transform);
    this.batch.add(geo,mat,c);
  }
  box(c,x,y,z,w,h,d){
    this.put(cached('box',()=>new T.BoxGeometry()),c,x,y,z,w,h,d);
  }
  cyl(c,x,y,z,r,top,h,steps=12,depth=1,open=false){
    const ratio=+(top/r).toFixed(4);
    const geo=cached('c'+[steps,ratio,open],()=>new T.CylinderGeometry(ratio,1,1,steps,1,open));
    this.put(geo,c,x,y,z,r,h,r*depth);
  }
  orb(c,x,y,z,r,h=r,d=r,n=10){
    const geo=cached('s'+n,()=>new T.SphereGeometry(1,n,Math.max(4,Math.ceil(n*.55))));
    this.put(geo,c,x,y,z,r,h,d);
  }
  rock(c,x,y,z,w,h=w,d=w,detail=0){
    this.put(cached('i'+detail,()=>new T.IcosahedronGeometry(1,detail)),c,x,y,z,w,h,d);
  }
  rod(c,a,b,r,top=r,n=6,open=false){
    const middle=new T.Vector3((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    const dir=tmp.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]),h=dir.length();
    if(h<.00001)return;
    rot.setFromUnitVectors(unitY,dir.normalize());
    const ratio=+(top/r).toFixed(3);
    const geo=cached('c'+[n,ratio,open],()=>new T.CylinderGeometry(ratio,1,1,n,1,open));
    mat.compose(middle,rot,tmp.set(r,h,r)).premultiply(this.transform);
    this.batch.add(geo,mat,c);
  }
  ring(c,x,y,z,r,t,vertical=true,n=40,arc=TAU,segments=5){
    const geo=cached('r'+[+(t/r).toFixed(5),n,arc,segments],()=>new T.TorusGeometry(1,t/r,segments,n,arc));
    if(vertical)this.put(geo,c,x,y,z,r,r,r);
    else this.at(x,y,z,0,0,-PI/2).put(geo,c,0,0,0,r,r,r);
  }
  lathe(c,profile,n=24,start=0,span=TAU){
    this.put(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n,start,span),c);
  }
  path(c,points,r,steps=16,sides=5,closed=false){
    const curve=new T.CatmullRomCurve3(points.map(vec),closed);
    this.put(new T.TubeGeometry(curve,steps,r,sides,closed),c);
  }
  poly(c,xy,z=0,depth=.04,bevel=0){
    const shape=new T.Shape(xy.map(p=>new T.Vector2(...p)));
    const geo=depth>0?new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1}):new T.ShapeGeometry(shape);
    this.put(geo,c,0,0,z);
  }
  // Parametric patches share normals between neighbors. Their functions may
  // return an optional monochrome vertex tint in component four.
  patch(c,nx,ny,fn,flip=false){
    const geo=patchGeometry(nx,ny,fn,flip);
    if(c[1]===26&&c[3]){
      const uv=new Float32Array((nx+1)*(ny+1)*2);
      for(let j=0,i=0;j<=ny;j++)for(let k=0;k<=nx;k++){
        uv[i++]=k/nx;uv[i++]=j/ny;
      }
      geo.setAttribute('uv',new T.BufferAttribute(uv,2));
    }
    this.put(geo,c);
    return geo;
  }
  flare(x,y,z,c=0xffaa48,size=.45,opacity=.85,pulse=0){
    this.batch.flashes.push([...this.point(x,y,z),...rgb(c),size,opacity,pulse]);
  }
  bulb(x,y,z,c=0xffcc73,r=.037,halo=.43,opacity=.76,pulse=0){
    this.rock(lit(c,2.4,pulse),x,y,z,r);
    if(halo)this.flare(x,y,z,c,halo,opacity,pulse);
  }
  light(x,y,z,c,r,energy=1){
    this.batch.lights.push([...this.point(x,y,z),...rgb(c),r,energy]);
  }
  beam(from,to,c,width=.3,intensity=.5,wave=0,id=0){
    this.batch.beams.push({from:this.point(...from),to:this.point(...to),c:rgb(c),width,intensity,wave,id});
  }
}
export function patchGeometry(nx,ny,fn,flip=false){
  const p=[],idx=[],cols=[];
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const [x,y,z,t=1]=fn(i/nx,j/ny,i,j);
    p.push(x,y,z);cols.push(t,t,t);
    if(i<nx&&j<ny){
      const a=i+j*(nx+1),b=a+1,c=a+nx+1,d=c+1;
      if(flip)idx.push(a,c,b,c,d,b);else idx.push(a,b,c,b,d,c);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
export function dropTemplates(){templates.clear()}

