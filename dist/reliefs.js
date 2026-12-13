import {T,TAU,clamp} from './model.js';
import {stages} from './data.js';

// Local pivots, width, height, relief depth and yaw for the central ceramic
// shard, the two clay masks, the garden pair and the two end sculptures.
export const sculptures=[
  [ .303,2.473,1.027,1.525,2.288,.66,-.081],
  [-2.086,1.414,.989,1.474,1.61,.551,.027],
  [2.505,1.427,1.06,1.576,1.558,.532,-.075],
  [-4.653,2.826,.298,1.237,1.232,.529,.007],
  [4.459,2.918,.282,1.196,1.336,.514,-.048],
  [-7.575,1.878,.368,1.356,1.464,.637,-.48],
  [7.748,1.891,.396,1.363,1.469,.614,.43]
];

// Close the front displacement surface with a second cap and a tapered rim.
// Only the color comes from the source textures. Silhouettes, parallax,
// normals, shadows and occlusion use the actual volume of each sculpture.
export function reliefs(bytes){
  const pos=[],uv=[],index=[],props=[],colors=[];
  const stage=stages[0];
  let cursor=0;
  for(const [id,[x,y,z,w,h,depth,angle]] of sculptures.entries()){
    const nx=bytes[cursor++],ny=bytes[cursor++];
    const grid=bytes.subarray(cursor,cursor+nx*ny);
    cursor+=nx*ny;
    const nodes=[],tri=[],front=[],back=[];
    const key=new Map();
    function edge(a,b){
      if(key.delete(b*65536+a))return;
      key.set(a*65536+b,[a,b]);
    }
    function face(a,b,c){
      if(!grid[a]||!grid[b]||!grid[c])return;
      tri.push(a,b,c);edge(a,b);edge(b,c);edge(c,a);
    }
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const k=i+nx*j;
      const u=i/(nx-1),v=j/(ny-1);
      if(grid[k]){
        const nose=Math.exp(-((u-.296)**2/.009+(v-.569)**2/.007));
        const d=(grid[k]-1)/254;
        const dz=id===0?d*.847+.069*nose+.178*(.52-v):d*.939;
        nodes[k]=[(u-.5)*w,(.5-v)*h,dz*depth];
      }
      if(i===nx-1||j===ny-1)continue;
      const b=k+1,c=k+nx,d=c+1;
      if(grid[b]&&grid[c]){face(k,c,b);face(b,c,d)}
      else{face(k,c,d);face(k,d,b)}
    }
    const boundary=new Map();
    for(const [a,b] of key.values()){
      for(const [i,j] of [[a,b],[b,a]]){
        if(!boundary.has(i))boundary.set(i,[]);
        boundary.get(i).push(j);
      }
    }
    for(let pass=0;pass<3;pass++){
      const changes=[];
      for(const [k,neighbors] of boundary){
        const n=nodes[k];
        changes.push([k,n.map((v,j)=>v*.444+.556*neighbors.reduce((s,i)=>s+nodes[i][j],0)/neighbors.length)]);
      }
      for(const [k,v] of changes)nodes[k]=v;
    }
    function vertex(k,weight,shade,part){
      const [a,b,c]=nodes[k];
      const dz=c*weight-.23*depth*(1.-weight),s=.942+.058*weight;
      const xx=a*s,yy=b*s;
      const u=(k%nx)/(nx-1),v=1-Math.floor(k/nx)/(ny-1);
      pos.push(stage.x+x+xx*Math.cos(angle)+dz*Math.sin(angle),stage.y+y+yy,stage.z+z+dz*Math.cos(angle)-xx*Math.sin(angle));
      uv.push(id?((id-1)%3+u)/3:u,id?(1-Math.floor((id-1)/3)+v)/2:v);
      props.push(part,0,0);
      const c0=id===1||id===2?[.809,.507,.397]:[.752,.675,.577];
      colors.push(...c0.map(c=>Math.round(c*255*shade)));
      return pos.length/3-1;
    }
    for(let k=0;k<nodes.length;k++)if(nodes[k]){
      front[k]=vertex(k,1,1,id?11:10);
      back[k]=vertex(k,0,.783,7);
    }
    for(let i=0;i<tri.length;i+=3){
      const a=tri[i],b=tri[i+1],c=tri[i+2];
      index.push(front[a],front[b],front[c],back[c],back[b],back[a]);
    }
    const walls=new Map();
    for(const k of boundary.keys())walls.set(k,[vertex(k,1,.924,7),vertex(k,.73,.777,7),vertex(k,0,.61,7)]);
    for(const [a,b] of key.values()){
      const v=walls.get(a),u=walls.get(b);
      for(let j=0;j<2;j++)index.push(u[j],v[j],v[j+1],u[j],v[j+1],u[j+1]);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('pigment',new T.Uint8BufferAttribute(colors,3,true));
  geometry.setAttribute('surface',new T.Uint8BufferAttribute(props,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return {geometry,count:pos.length/3,lights:[],beams:[],flashes:[],relief:true,venue:0};
}
