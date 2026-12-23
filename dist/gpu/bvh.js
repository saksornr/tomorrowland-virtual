// Acceleration structures for the ray-traced reflections. Everything here
// works on plain arrays, so it runs in a module worker, on the main thread
// and in Node.
//
// A binned surface area heuristic builds a binary tree with one triangle per
// leaf. A second, bottom-up pass picks the cheapest way to fold it into nodes
// with eight children. The result is packed the way the shader reads it:
//
//   nodes  20 words each. Child boxes are bytes on a power-of-two grid.
//   tris    6 words each, in leaf order. Corners have 21 bits per axis.
//   refs    2 words each, the vertex numbers of a triangle in 21 bits.
//   verts   4 words each, the shading attributes of a vertex.
//
// Triangles and refs share one numbering. Child, triangle and vertex numbers
// are relative to the tree, so trees can move around in a larger buffer.
export const WIDTH=8,LEAF=3,NODE=20,TRI=6,REF=2,VERT=4;
const GRID=2**21-1;
const {min,max,abs,floor,ceil,round,fround}=Math;

// The cost of visiting a node relative to testing a triangle was measured on
// the shipped island with tools/gpu/bvh-cost.mjs.
const visit=1,test=.3;

// meshes: [{position,index,normal,pigment,surface,spill,access,transfer}] with
// typed arrays. Every attribute but the position is optional.
// sea: drop triangles below y=0, which the scene's shader discards.
export function build(meshes,{sea=false}={}){
  const start=performance.now();
  let count=0,faces=0;
  for(const m of meshes){
    count+=m.position.length/3;
    faces+=(m.index?m.index.length:m.position.length/3)/3;
  }
  const {verts,points,origin,scale,types}=pack(meshes,count);
  const packed=performance.now();
  // Corners are read back through the quantisation before the boxes are
  // made. A neighbour that shares a vertex rounds it in the same way.
  const box=new Float32Array(6*faces),ids=new Uint32Array(faces),corner=new Uint32Array(3*faces);
  // Keep flat boxes open against the rounding of the shader's arithmetic.
  const pad=max(...origin.map(abs),scale*GRID)*2**-21;
  let n=0,first=0;
  for(const m of meshes){
    const index=m.index,length=index?index.length:m.position.length/3;
    for(let i=0;i<length;i+=3){
      const a=first+(index?index[i]:i),b=first+(index?index[i+1]:i+1),c=first+(index?index[i+2]:i+2);
      const ax=points[3*a],ay=points[3*a+1],az=points[3*a+2];
      const bx=points[3*b],by=points[3*b+1],bz=points[3*b+2];
      const cx=points[3*c],cy=points[3*c+1],cz=points[3*c+2];
      if(sea&&ay<0&&by<0&&cy<0)continue;
      const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      if(nx*nx+ny*ny+nz*nz<1e-20)continue;
      const k=6*n;
      box[k]=(ax<bx?ax<cx?ax:cx:bx<cx?bx:cx)-pad;box[k+3]=(ax>bx?ax>cx?ax:cx:bx>cx?bx:cx)+pad;
      box[k+1]=(ay<by?ay<cy?ay:cy:by<cy?by:cy)-pad;box[k+4]=(ay>by?ay>cy?ay:cy:by>cy?by:cy)+pad;
      box[k+2]=(az<bz?az<cz?az:cz:bz<cz?bz:cz)-pad;box[k+5]=(az>bz?az>cz?az:cz:bz>cz?bz:cz)+pad;
      corner[3*n]=a;corner[3*n+1]=b;corner[3*n+2]=c;ids[n]=n;
      n++;
    }
    first+=m.position.length/3;
  }
  const tree=binary(box,ids,n);
  const split=performance.now();
  const wide=fold(tree,WIDTH,LEAF);
  const out=emit(tree,wide,corner,points,origin,scale,types);
  const end=performance.now();
  return {...out,verts,origin,scale,bounds:n?[...tree.box.subarray(0,6)]:[0,0,0,0,0,0],
    stats:{triangles:n,vertices:count,nodes:out.nodes.length/NODE,depth:out.depth,cost:wide.cost,
      bytes:out.nodes.byteLength+out.tris.byteLength+out.refs.byteLength+verts.byteLength,
      pack:packed-start,split:split-packed,fold:end-split,total:end-start}};
}

// Only the attributes, in the same order as build() stores them.
export function relight(meshes){
  let count=0;
  for(const m of meshes)count+=m.position.length/3;
  return pack(meshes,count).verts;
}
function pack(meshes,count){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const {position:p} of meshes)for(let i=0;i<p.length;i++){
    const k=i%3,x=p[i];
    if(x<lo[k])lo[k]=x;
    if(x>hi[k])hi[k]=x;
  }
  if(!count)lo.fill(0),hi.fill(1);
  const origin=lo.map(fround),scale=fround(max(1e-6,...hi.map((x,k)=>x-origin[k]))/(GRID-2));
  const points=new Float32Array(3*count),verts=new Uint32Array(VERT*count),types=new Uint8Array(count);
  let j=0;
  for(const m of meshes){
    const {position:p,normal:N,pigment:c,surface:s,spill:l,access:a,transfer:t}=m;
    for(let i=0;i<p.length/3;i++,j++){
      for(let k=0;k<3;k++)points[3*j+k]=fround(origin[k]+fround(round((p[3*i+k]-origin[k])/scale)*scale));
      const x=N?N[3*i]:0,y=N?N[3*i+1]:1,z=N?N[3*i+2]:0;
      const f=.5/(abs(x)+abs(y)+abs(z)||1);
      let u=x*f,v=y*f;
      if(z<0){const w=u;u=(.5-abs(v))*(w<0?-1:1);v=(.5-abs(w))*(v<0?-1:1)}
      const type=types[j]=s?s[3*i]:0;
      verts[4*j]=round((u+.5)*1023)|round((v+.5)*1023)<<10|(type&31)<<20|(a?a[2*i+1]>>1:127)<<25;
      verts[4*j+1]=(c?c[3*i]|c[3*i+1]<<8|c[3*i+2]<<16:0xffffff)|(s?s[3*i+1]:0)<<24;
      verts[4*j+2]=(l?l[3*i]|l[3*i+1]<<8|l[3*i+2]<<16:0)|(s?s[3*i+2]:0)<<24;
      verts[4*j+3]=(t?t[4*i]>>2|t[4*i+1]>>2<<6|t[4*i+2]>>2<<12|t[4*i+3]>>2<<18:0)|(a?a[2*i]:255)<<24;
    }
  }
  return {verts,points,origin,scale,types};
}

// Top down over boxes that are physically sorted, so the loops stay in cache.
// Children are neighbours in memory and always follow their parent.
export function binary(prim,ids,n){
  const box=new Float32Array(6*max(1,2*n-1)),child=new Int32Array(max(1,2*n-1));
  const BINS=16,bins=new Float32Array(3*BINS*6),tally=new Int32Array(3*BINS);
  const right=new Float32Array(BINS),todo=new Int32Array(3*256),center=new Float32Array(6*256);
  if(!n)return {box,child,ids,count:0};
  const grow=(k,start,end,c)=>{
    let ax=Infinity,ay=Infinity,az=Infinity,bx=-Infinity,by=-Infinity,bz=-Infinity;
    let cx=Infinity,cy=Infinity,cz=Infinity,dx=-Infinity,dy=-Infinity,dz=-Infinity;
    for(let i=6*start;i<6*end;i+=6){
      const x=prim[i],y=prim[i+1],z=prim[i+2],X=prim[i+3],Y=prim[i+4],Z=prim[i+5];
      if(x<ax)ax=x;if(y<ay)ay=y;if(z<az)az=z;
      if(X>bx)bx=X;if(Y>by)by=Y;if(Z>bz)bz=Z;
      const u=x+X,v=y+Y,w=z+Z;
      if(u<cx)cx=u;if(v<cy)cy=v;if(w<cz)cz=w;
      if(u>dx)dx=u;if(v>dy)dy=v;if(w>dz)dz=w;
    }
    box[6*k]=ax;box[6*k+1]=ay;box[6*k+2]=az;box[6*k+3]=bx;box[6*k+4]=by;box[6*k+5]=bz;
    center[c]=cx;center[c+1]=cy;center[c+2]=cz;center[c+3]=dx;center[c+4]=dy;center[c+5]=dz;
  };
  const swap=(a,b)=>{
    const t=ids[a];ids[a]=ids[b];ids[b]=t;
    a*=6;b*=6;
    for(let k=0;k<6;k++){const x=prim[a+k];prim[a+k]=prim[b+k];prim[b+k]=x}
  };
  let made=1,sp=1;
  todo[0]=0;todo[1]=0;todo[2]=n;grow(0,0,n,0);
  while(sp){
    sp--;
    const k=todo[3*sp],start=todo[3*sp+1],end=todo[3*sp+2],size=end-start;
    if(size===1){child[k]=~start;continue}
    const c0=center[6*sp],c1=center[6*sp+1],c2=center[6*sp+2];
    const ex=center[6*sp+3]-c0,ey=center[6*sp+4]-c1,ez=center[6*sp+5]-c2;
    let middle=start;
    if(size===2)middle=start+1;
    else{
      // Fewer bins in small nodes, where the sweep costs more than the sort.
      const N=size>32?BINS:size>8?8:6;
      const sx=ex>0?N*.9999/ex:0,sy=ey>0?N*.9999/ey:0,sz=ez>0?N*.9999/ez:0;
      for(let a=0;a<3;a++)for(let i=0;i<N;i++){
        const q=6*(a*BINS+i);
        bins[q]=bins[q+1]=bins[q+2]=Infinity;bins[q+3]=bins[q+4]=bins[q+5]=-Infinity;
        tally[a*BINS+i]=0;
      }
      for(let i=6*start;i<6*end;i+=6){
        const x=prim[i],y=prim[i+1],z=prim[i+2],X=prim[i+3],Y=prim[i+4],Z=prim[i+5];
        let q=(x+X-c0)*sx|0;
        for(let a=0;a<3;a++){
          if(a===1)q=BINS+((y+Y-c1)*sy|0);else if(a===2)q=2*BINS+((z+Z-c2)*sz|0);
          tally[q]++;q*=6;
          if(x<bins[q])bins[q]=x;if(y<bins[q+1])bins[q+1]=y;if(z<bins[q+2])bins[q+2]=z;
          if(X>bins[q+3])bins[q+3]=X;if(Y>bins[q+4])bins[q+4]=Y;if(Z>bins[q+5])bins[q+5]=Z;
        }
      }
      let best=Infinity,axis=0,at=0;
      for(let a=0;a<3;a++){
        if(!(a===0?sx:a===1?sy:sz))continue;
        let ax=Infinity,ay=Infinity,az=Infinity,bx=-Infinity,by=-Infinity,bz=-Infinity,m=0;
        for(let i=N-1;i>0;i--){
          const q=6*(a*BINS+i);
          m+=tally[a*BINS+i];
          if(bins[q]<ax)ax=bins[q];if(bins[q+1]<ay)ay=bins[q+1];if(bins[q+2]<az)az=bins[q+2];
          if(bins[q+3]>bx)bx=bins[q+3];if(bins[q+4]>by)by=bins[q+4];if(bins[q+5]>bz)bz=bins[q+5];
          const X=bx-ax,Y=by-ay,Z=bz-az;
          right[i]=m?m*(X*Y+Y*Z+Z*X):Infinity;
        }
        ax=ay=az=Infinity;bx=by=bz=-Infinity;m=0;
        for(let i=0;i<N-1;i++){
          const q=6*(a*BINS+i);
          m+=tally[a*BINS+i];
          if(bins[q]<ax)ax=bins[q];if(bins[q+1]<ay)ay=bins[q+1];if(bins[q+2]<az)az=bins[q+2];
          if(bins[q+3]>bx)bx=bins[q+3];if(bins[q+4]>by)by=bins[q+4];if(bins[q+5]>bz)bz=bins[q+5];
          if(!m)continue;
          const X=bx-ax,Y=by-ay,Z=bz-az,cost=m*(X*Y+Y*Z+Z*X)+right[i+1];
          if(cost<best){best=cost;axis=a;at=i}
        }
      }
      if(best<Infinity){
        const s=axis===0?sx:axis===1?sy:sz,c=axis===0?c0:axis===1?c1:c2;
        let i=start,j=end-1;
        for(;;){
          while(i<=j&&((prim[6*i+axis]+prim[6*i+axis+3]-c)*s|0)<=at)i++;
          while(i<=j&&((prim[6*j+axis]+prim[6*j+axis+3]-c)*s|0)>at)j--;
          if(i>=j)break;
          swap(i++,j--);
        }
        middle=i;
      }
      // Coincident centres cannot be told apart. Halve the list instead.
      if(middle===start||middle===end)middle=start+end>>1;
    }
    child[k]=made;
    todo[3*sp]=made;todo[3*sp+1]=start;todo[3*sp+2]=middle;grow(made,start,middle,6*sp);sp++;
    todo[3*sp]=made+1;todo[3*sp+1]=middle;todo[3*sp+2]=end;grow(made+1,middle,end,6*sp);sp++;
    made+=2;
  }
  return {box,child,ids,count:n};
}

// Ylitie, Karras and Laine 2017: the cheapest forest of at most i wide nodes
// for every subtree, from the leaves up, followed by a top-down readout.
export function fold(tree,width,leaf){
  const {box,child,count}=tree,total=max(1,2*count-1),W=width-1;
  const cost=new Float32Array(total*W),pickLeft=new Uint8Array(total*width),faces=new Uint32Array(total);
  const area=k=>{
    const x=box[6*k+3]-box[6*k],y=box[6*k+4]-box[6*k+1],z=box[6*k+5]-box[6*k+2];
    return x*y+y*z+z*x;
  };
  if(!count)return {children:()=>[],isLeaf:()=>true,faces,cost:0};
  for(let k=total-1;k>=0;k--){
    const A=area(k),o=k*W;
    if(child[k]<0){
      faces[k]=1;
      for(let i=0;i<W;i++)cost[o+i]=A*test;
      continue;
    }
    const l=child[k],a=l*W-1,b=(l+1)*W-1;
    const n=faces[k]=faces[l]+faces[l+1];
    // pickLeft[i] is the number of roots that the left child contributes to a
    // forest of i+1, or 0 if a smaller forest is no worse.
    let best=Infinity,share=1;
    for(let j=1;j<width;j++){
      const c=cost[a+j]+cost[b+width-j];
      if(c<best){best=c;share=j}
    }
    pickLeft[k*width+W]=share;
    const inner=best+A*visit,flat=n<=leaf?A*n*test:Infinity;
    cost[o]=min(inner,flat);
    pickLeft[k*width]=flat<=inner?1:0;
    for(let i=2;i<width;i++){
      best=cost[o+i-2];share=0;
      for(let j=1;j<i;j++){
        const c=cost[a+j]+cost[b+i-j];
        if(c<best){best=c;share=j}
      }
      cost[o+i-1]=best;pickLeft[k*width+i-1]=share;
    }
  }
  const out=[];
  const gather=(k,i)=>{
    // A forest of i roots for the subtree k.
    while(i>1&&!pickLeft[k*width+i-1])i--;
    if(i===1||child[k]<0){out.push(k);return}
    const share=pickLeft[k*width+i-1];
    gather(child[k],share);gather(child[k]+1,i-share);
  };
  return {
    faces,cost:cost[0]/max(1e-20,area(0)),
    isLeaf:k=>child[k]<0||pickLeft[k*width]===1,
    children(k){
      out.length=0;
      const share=pickLeft[k*width+W];
      gather(child[k],share);gather(child[k]+1,width-share);
      return out;
    }
  };
}

function emit(tree,wide,corner,points,origin,scale,types){
  const {box,child,ids,count}=tree;
  const tris=new Uint32Array(TRI*max(1,count)),refs=new Uint32Array(REF*max(1,count));
  let nodes=new Uint32Array(NODE*max(16,ceil(count*.42))),bytes=new Uint8Array(nodes.buffer),floats=new Float32Array(nodes.buffer);
  let made=1,placed=0,depth=0;
  // Below a leaf node of the wide tree, list the triangles in order.
  const place=k=>{
    if(child[k]>=0){place(child[k]);place(child[k]+1);return}
    const f=3*ids[~child[k]],t=TRI*placed;
    for(let j=0;j<3;j++){
      const v=corner[f+j];
      const x=round((points[3*v]-origin[0])/scale),y=round((points[3*v+1]-origin[1])/scale),z=round((points[3*v+2]-origin[2])/scale);
      // x 21, y 21, z 21 bits
      tris[t+2*j]=x|(y&2047)<<21;tris[t+2*j+1]=y>>>11|z<<10;
    }
    const a=corner[f],b=corner[f+1],c=corner[f+2],type=types[a];
    // The top bit marks a cut-out leaf, which needs a texture lookup.
    refs[REF*placed]=a|(b&2047)<<21;
    refs[REF*placed+1]=(b>>>11|c<<10|(type>=16&&type<=19?1<<31:0))>>>0;
    placed++;
  };
  const cost=new Float32Array(64),slotOf=new Int32Array(8);
  const single=count>0&&wide.isLeaf(0);
  const queue=[[0,0,1]];
  for(let head=0;head<queue.length;head++){
    const [k,at,level]=queue[head];
    queue[head]=null;
    if(level>depth)depth=level;
    const list=count?single?[0]:wide.children(k).slice():[];
    if((made+8)*NODE>nodes.length){
      const more=new Uint32Array(floor(nodes.length*1.4)+8*NODE);
      more.set(nodes);nodes=more;bytes=new Uint8Array(nodes.buffer);floats=new Float32Array(nodes.buffer);
    }
    const o=at*NODE,b=4*o;
    const x=box[6*k],y=box[6*k+1],z=box[6*k+2],grid=[0,0,0];
    for(let a=0;a<3;a++){
      const size=box[6*k+3+a]-box[6*k+a];
      let e=max(-120,ceil(Math.log2(max(size,1e-30)/255)));
      // Rounding outward must still fit into a byte.
      while(ceil(size/2**e)>255)e++;
      grid[a]=2**e;bytes[b+12+a]=e;
    }
    floats[o]=x;floats[o+1]=y;floats[o+2]=z;
    // Put each child in the slot whose corner it is closest to. The bits of a
    // slot then give a front-to-back order for any ray octant.
    const m=list.length,mx=(x+box[6*k+3])/2,my=(y+box[6*k+4])/2,mz=(z+box[6*k+5])/2;
    for(let i=0;i<m;i++){
      const c=6*list[i];
      const u=(box[c]+box[c+3])/2-mx,v=(box[c+1]+box[c+4])/2-my,w=(box[c+2]+box[c+5])/2-mz;
      for(let s=0;s<8;s++)cost[8*i+s]=(s&4?-u:u)+(s&2?-v:v)+(s&1?-w:w);
      slotOf[i]=-1;
    }
    let taken=0;
    for(let i=0;i<m;i++){
      let best=Infinity,who=0,where=0;
      for(let c=0;c<m;c++)if(slotOf[c]<0)for(let s=0;s<8;s++)
        if(!(taken>>s&1)&&cost[8*c+s]<best){best=cost[8*c+s];who=c;where=s}
      slotOf[who]=where;taken|=1<<where;
    }
    let mask=0,offset=0;
    nodes[o+4]=made;nodes[o+5]=placed;
    for(let s=0;s<8;s++){
      let c=-1;
      for(let i=0;i<m;i++)if(slotOf[i]===s)c=list[i];
      if(c<0){
        // An inverted box can never be hit.
        for(let a=0;a<3;a++){bytes[b+32+8*a+s]=255;bytes[b+56+8*a+s]=0}
        continue;
      }
      for(let a=0;a<3;a++){
        bytes[b+32+8*a+s]=max(0,floor((box[6*c+a]-box[6*k+a])/grid[a]));
        bytes[b+56+8*a+s]=min(255,ceil((box[6*c+3+a]-box[6*k+a])/grid[a]));
      }
      if(wide.isLeaf(c)){
        const f=wide.faces[c];
        bytes[b+24+s]=((1<<f)-1)<<5|offset;
        offset+=f;place(c);
      }else{
        mask|=1<<s;
        bytes[b+24+s]=1<<5|24+s;
        queue.push([c,made++,level+1]);
      }
    }
    bytes[b+15]=mask;
  }
  return {nodes:nodes.slice(0,made*NODE),tris,refs,depth};
}

// Read the packed form back. The shader does the same work.
export function corners(bvh,i){
  const {tris,origin,scale}=bvh,p=[];
  for(let j=0;j<3;j++){
    const a=tris[6*i+2*j],b=tris[6*i+2*j+1];
    p.push(fround(origin[0]+(a&0x1fffff)*scale),fround(origin[1]+((a>>>21|b<<11)&0x1fffff)*scale),
      fround(origin[2]+(b>>>10&0x1fffff)*scale));
  }
  return p;
}
export function hitTriangle(p,o,d,limit){
  const ex=p[3]-p[0],ey=p[4]-p[1],ez=p[5]-p[2],fx=p[6]-p[0],fy=p[7]-p[1],fz=p[8]-p[2];
  const hx=d[1]*fz-d[2]*fy,hy=d[2]*fx-d[0]*fz,hz=d[0]*fy-d[1]*fx;
  const det=ex*hx+ey*hy+ez*hz;
  if(det===0)return null;
  const sx=o[0]-p[0],sy=o[1]-p[1],sz=o[2]-p[2],inv=1/det;
  const u=(sx*hx+sy*hy+sz*hz)*inv;
  if(u<0||u>1)return null;
  const qx=sy*ez-sz*ey,qy=sz*ex-sx*ez,qz=sx*ey-sy*ex;
  const v=(d[0]*qx+d[1]*qy+d[2]*qz)*inv;
  if(v<0||u+v>1)return null;
  const t=(fx*qx+fy*qy+fz*qz)*inv;
  return t>0&&t<limit?{t,u,v}:null;
}
// The closest hit, on the same route through the tree as the shader: into the
// nearest child first, then front to back by ray octant. A postponed group
// keeps the distance to its nearest box and is dropped once a hit is closer.
export function trace(bvh,o,d,limit=Infinity,{any=false,count}={}){
  const {nodes}=bvh,bytes=bvh.bytes??=new Uint8Array(nodes.buffer,nodes.byteOffset,nodes.byteLength);
  const floats=bvh.floats??=new Float32Array(nodes.buffer,nodes.byteOffset,nodes.length);
  const inv=d.map(x=>1/(abs(x)<1e-9?x<0?-1e-9:1e-9:x));
  const order=7-((d[0]<0?4:0)|(d[1]<0?2:0)|(d[2]<0?1:0));
  const stack=[],nearest=new Float64Array(8);
  let hit=null,at=0,far=limit;
  for(;;){
    const n=at*NODE,b=4*n;
    if(count)count.nodes++;
    let bits=0,leaf=0,slot=-1;
    for(let s=0;s<8;s++){
      const meta=bytes[b+24+s];
      nearest[s]=Infinity;
      if(!meta)continue;
      let near=0,end=far;
      for(let a=0;a<3;a++){
        const g=2**(bytes[b+12+a]<<24>>24),p=floats[n+a];
        const l=(p+bytes[b+32+8*a+s]*g-o[a])*inv[a],h=(p+bytes[b+56+8*a+s]*g-o[a])*inv[a];
        near=max(near,min(l,h));end=min(end,max(l,h));
      }
      if(near>end)continue;
      if((meta&31)<24){leaf|=meta>>5<<(meta&31);continue}
      bits|=1<<(s^order);nearest[s]=near;
      if(slot<0||near<nearest[slot])slot=s;
    }
    const base=nodes[n+4],mask=bytes[b+15],first=nodes[n+5];
    while(leaf){
      const j=31-Math.clz32(leaf);
      leaf&=~(1<<j);
      if(count)count.tris++;
      const h=hitTriangle(corners(bvh,first+j),o,d,far);
      if(h){far=h.t;hit={...h,tri:first+j};if(any)return hit}
    }
    let found=slot>=0&&nearest[slot]<=far;
    if(slot>=0){
      bits&=~(1<<(slot^order));nearest[slot]=Infinity;
      if(found&&bits){
        stack.push([base,mask,bits,min(...nearest)]);
        if(count&&stack.length>count.stack)count.stack=stack.length;
      }
      if(found)at=base+popcount(mask&~(-1<<slot));
    }
    while(!found){
      const top=stack.at(-1);
      if(!top)return hit;
      if(top[3]>far){stack.pop();continue}
      const bit=31-Math.clz32(top[2]);
      top[2]&=~(1<<bit);
      if(!top[2])stack.pop();
      at=top[0]+popcount(top[1]&~(-1<<(bit^order)));
      found=true;
    }
  }
}
const popcount=x=>{let n=0;for(;x;x&=x-1)n++;return n};

// Two channels of blue noise, by void and cluster (Ulichney 1993). A pixel's
// error then has no low frequencies for the filters to miss.
export function blueNoise(size=64,seed=7){
  const n=size*size,out=new Uint8Array(4*n),R=6,sigma=1.9;
  const kernel=[];
  for(let y=-R;y<=R;y++)for(let x=-R;x<=R;x++)kernel.push([x,y,Math.exp(-(x*x+y*y)/(2*sigma*sigma))]);
  let state=seed;
  const rand=()=>(state=Math.imul(state,1664525)+1013904223>>>0)/2**32;
  for(let channel=0;channel<4;channel++){
    const energy=new Float32Array(n),on=new Uint8Array(n),rank=new Int32Array(n);
    const add=(i,s)=>{
      const x=i%size,y=i/size|0;
      for(const [dx,dy,w] of kernel)energy[(x+dx+size)%size+(y+dy+size)%size*size]+=s*w;
    };
    const find=(value,most)=>{
      let best=most?-Infinity:Infinity,at=-1;
      for(let i=0;i<n;i++)if(on[i]===value&&(most?energy[i]>best:energy[i]<best)){best=energy[i];at=i}
      return at;
    };
    let ones=n/10|0;
    for(let i=0;i<ones;){const k=rand()*n|0;if(!on[k]){on[k]=1;add(k,1);i++}}
    for(let i=0;i<4*n;i++){
      const a=find(1,true);on[a]=0;add(a,-1);
      const b=find(0,false);on[b]=1;add(b,1);
      if(a===b)break;
    }
    const start=on.slice(),field=energy.slice();
    for(let i=ones-1;i>=0;i--){const a=find(1,true);on[a]=0;add(a,-1);rank[a]=i}
    on.set(start);energy.set(field);
    for(let i=ones;i<n;i++){const a=find(0,false);on[a]=1;add(a,1);rank[a]=i}
    for(let i=0;i<n;i++)out[4*i+channel]=rank[i]*256/n;
  }
  return out;
}

// The landscape and the concert bowl fill the same space and are never shown
// together. MainStage belongs to both.
export const zones=['park','stage','bowl'];
export const zoneOf=b=>b.concert?'bowl':b.venue===0||b.relief?'stage':'park';

// Copies of the arrays that a build needs, ready to be moved to the worker.
export function meshArrays(geometry){
  const out={index:geometry.index?new Uint32Array(geometry.index.array):null};
  for(const name of ['position','normal','pigment','surface','spill','access','transfer']){
    const a=geometry.attributes[name];
    if(a?.array&&!a.isInterleavedBufferAttribute)out[name]=a.array.slice(0,a.count*a.itemSize);
  }
  return out;
}
const run={build,relight,noise:()=>blueNoise()};
const buffersOf=list=>[...new Set(list.flatMap(m=>Object.values(m)).filter(a=>a?.buffer).map(a=>a.buffer))];

// Build jobs run one after another in a worker made from this module. Where
// workers are blocked, they run here between frames.
export function builder(){
  const waiting=new Map();
  let worker=null,serial=0,closed=false;
  const local=({job,kind,meshes,options})=>setTimeout(()=>{
    if(closed)return;
    const {done,fail}=waiting.get(job);waiting.delete(job);
    try{done(run[kind](meshes,options))}catch(e){fail(e)}
  });
  try{
    worker=new Worker(import.meta.url,{type:'module',name:'bvh'});
    worker.onmessage=({data})=>{
      const task=waiting.get(data.job);
      waiting.delete(data.job);
      data.error?task?.fail(Error(data.error)):task?.done(data.result);
    };
  }catch{worker=null}
  const post=(message,transfer=[])=>new Promise((done,fail)=>{
    message.job=++serial;
    waiting.set(message.job,{done,fail});
    if(worker)worker.postMessage(message,transfer);else local(message);
  });
  if(worker)worker.onerror=event=>{
    // The module could not start, so nothing was built yet. The arrays have
    // been moved to it, which leaves only the caller able to try again.
    event.preventDefault?.();
    worker.terminate();worker=null;
    const lost=[...waiting.values()];waiting.clear();
    for(const task of lost)task.fail(Error('worker'));
  };
  return {
    build:(meshes,options)=>post({kind:'build',meshes,options},worker?buffersOf(meshes):[]),
    relight:meshes=>post({kind:'relight',meshes},worker?buffersOf(meshes):[]),
    noise:()=>post({kind:'noise'}),
    destroy(){closed=true;worker?.terminate();waiting.clear()}
  };
}
if(typeof WorkerGlobalScope!=='undefined'&&globalThis instanceof WorkerGlobalScope)
  globalThis.onmessage=({data:{job,kind,meshes,options}})=>{
    try{
      const result=run[kind](meshes,options);
      postMessage({job,result},kind==='build'?[result.nodes.buffer,result.tris.buffer,result.refs.buffer,result.verts.buffer]:[result.buffer]);
    }catch(e){postMessage({job,error:String(e.stack||e)})}
  };
