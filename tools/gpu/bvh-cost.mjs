// What a reflection ray costs in trees with two, four and eight children.
//   node tools/gpu/bvh-cost.mjs [rays]
import {binary,fold,build,corners,hitTriangle,trace,meshArrays,WIDTH,LEAF} from '../../dist/gpu/bvh.js';
import {island,readAsset} from './island.mjs';

const rays=Number(process.argv[2])||4000;
const {zones}=await island(readAsset);
let seed=5;
const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32;
const {min,max}=Math,rows=[];
for(const zone of ['park','stage']){
  const meshes=zones[zone].map(b=>meshArrays(b.geometry)),bvh=build(meshes,{sea:true}),n=bvh.stats.triangles;
  // Mirror directions of an eye at head height, from visible surfaces.
  const list=[],b=bvh.bounds;
  while(list.length<rays){
    const eye=[b[0]+(b[3]-b[0])*rand(),1.2+rand()*1.5,b[2]+(b[5]-b[2])*rand()];
    const z=rand()*1.2-.9,a=rand()*2*Math.PI,m=Math.sqrt(1-z*z),d=[m*Math.cos(a),z,m*Math.sin(a)];
    const h=trace(bvh,eye,d);
    if(!h)continue;
    const p=corners(bvh,h.tri),e=[0,1,2].map(k=>p[3+k]-p[k]),f=[0,1,2].map(k=>p[6+k]-p[k]);
    const N=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],l=Math.hypot(...N)||1;
    let dn=(N[0]*d[0]+N[1]*d[1]+N[2]*d[2])/l;
    const r=d.map((x,k)=>x-2*dn*N[k]/l),s=dn>0?-1:1;
    list.push([eye.map((x,k)=>x+d[k]*h.t+N[k]/l*s*.002),r]);
  }
  const prim=new Float32Array(6*n);
  for(let i=0;i<n;i++){
    const p=corners(bvh,i);
    for(let k=0;k<3;k++){prim[6*i+k]=min(p[k],p[k+3],p[k+6]);prim[6*i+k+3]=max(p[k],p[k+3],p[k+6])}
  }
  const tree=binary(prim,Uint32Array.from({length:n},(_,i)=>i),n);
  for(const [name,width,bytes] of [['2 wide, floats',2,64],['2 wide, bytes',2,32],['4 wide, bytes',4,64]]){
    const wide=fold(tree,width,LEAF),kids=new Map(),c={nodes:0,tris:0};
    const children=k=>{let v=kids.get(k);if(!v)kids.set(k,v=wide.children(k).slice());return v};
    let made=0;
    for(const todo=[0];todo.length;made++)for(const c of wide.children(todo.pop()).slice())if(!wide.isLeaf(c))todo.push(c);
    const flat=[];
    const facesOf=k=>{if(tree.child[k]<0){flat.push(tree.ids[~tree.child[k]]);return}facesOf(tree.child[k]);facesOf(tree.child[k]+1)};
    const enter=(k,o,inv,far)=>{
      let a=0,z=far;
      for(let i=0;i<3;i++){
        const l=(tree.box[6*k+i]-o[i])*inv[i],h=(tree.box[6*k+3+i]-o[i])*inv[i];
        a=max(a,min(l,h));z=min(z,max(l,h));
      }
      return a<=z?a:Infinity;
    };
    for(const [o,d] of list){
      const inv=d.map(x=>1/(x||1e-9)),stack=[[0,0]];
      let far=Infinity;
      while(stack.length){
        const [k,at]=stack.pop();
        if(at>far)continue;
        if(wide.isLeaf(k)){
          flat.length=0;facesOf(k);
          for(const f of flat){c.tris++;const h=hitTriangle(corners(bvh,f),o,d,far);if(h)far=h.t}
          continue;
        }
        c.nodes++;
        const next=children(k).map(k=>[k,enter(k,o,inv,far)]).filter(x=>x[1]<Infinity).sort((a,b)=>b[1]-a[1]);
        stack.push(...next);
      }
    }
    rows.push({zone,tree:name,'MB nodes':made*bytes/1e6,'nodes/ray':c.nodes/rays,'boxes/ray':c.nodes*width/rays,
      'triangles/ray':c.tris/rays,'bytes/ray':(c.nodes*bytes+c.tris*24)/rays});
  }
  const c={nodes:0,tris:0,stack:0};
  for(const [o,d] of list)trace(bvh,o,d,Infinity,{count:c});
  rows.push({zone,tree:'8 wide, bytes',wide:WIDTH,'MB nodes':bvh.nodes.byteLength/1e6,'nodes/ray':c.nodes/rays,'boxes/ray':c.nodes*8/rays,
    'triangles/ray':c.tris/rays,'bytes/ray':(c.nodes*80+c.tris*24)/rays});
}
for(const r of rows){
  delete r.wide;
  for(const k in r)if(typeof r[k]==='number')r[k]=Number(r[k].toFixed(1));
}
console.table(rows);
