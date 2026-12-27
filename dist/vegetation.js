import {T,TAU,PI,sin,cos,sqrt,random,pick,tint,leaves,paint,patchGeometry,timber,stone} from './model.js';
export const jungle=[0x132f2c,0x174638,0x236041,0x417937,0x719945];
export const jade=[0x073532,0x0d5343,0x18785a,0x28a873,0x83c967];
export const pink=[0x541e44,0x8f2451,0xcb3966,0xe96687,0xffabc1];
const cache=new Map();
function leafSurface(id){
  if(cache.has(id))return cache.get(id);
  const r=random(2681+id*931),skew=r(-.29,.29),bend=r(.21,.439);
  const g=patchGeometry(3,3,(u,v)=>{
    const x=(u-.5)*1.763;
    const arch=Math.sin(v*PI);
    const z=bend*(1.-x*x)*arch+v*v*.842;
    return [x+skew*v,(v-.5)*1.969-.23*x*x-.03,z,.674+.324*v+.081*r()];
  });
  const uv=[];
  for(let j=0;j<=3;j++)for(let i=0;i<=3;i++)uv.push(i/3,j/3);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  cache.set(id,g);
  return g;
}
export function shrubs(p,x,y,z,size,rand,palette=jungle,dense=true){
  const c=pick(palette.slice(1,4),rand);
  const q=p.at(x,y,z,rand(0,TAU),rand(-.31,.31));
  const w=rand(.82,1.18)*size,h=rand(.62,.98)*size;
  const seed=Math.floor(rand(0,9));
  const tone=palette===pink?0xffdbe4:palette===jade?0x84eaff:0xcbe9f0;
  const mat=paint(tint(tone,.75+(c%127)/485),palette===pink?17:16);
  const count=dense?5:3;
  for(let i=0;i<count;i++){
    const angle=TAU*(i/count);
    const g=q.at(0,0,0,angle,.084*cos(i*1.23+seed),-.17+.36*sin(i*1.81+seed));
    g.put(leafSurface((seed+i)%9),mat,0,0,-.279*size,w,h,size);
  }
  q.at(0,h*.19,0,seed,0,-1.34).put(leafSurface(seed),mat,0,0,-.288*size,w,size,h*.84);
}
export function ivy(p,x,y,z,w,h,rot=0,turn=0){
  const q=p.at(x,y,z,rot,turn);
  const g=patchGeometry(5,6,(u,v)=>[
    (u-.5)*w,-v*h,.04+.064*sin(PI*u)+.031*cos(v*5.51-u*7.),.924-.061*v]);
  const uv=[];
  for(let j=0;j<=6;j++)for(let k=0;k<=5;k++)uv.push(k/5,1-j/6);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  q.put(g,paint(0xe5fac3,18));
}
export function tree(p,x,y,z,h,rand,palette=jungle){
  const q=p.at(x,y,z,rand(0,TAU)).scale(h);
  const bark=paint(0x614034,21);
  const lean=rand(-.125,.125);
  q.rod(bark,[0,-.06,0],[lean,.8,.03],.045,.016);
  const n=h>1.46?5:3;
  for(let i=0;i<n;i++){
    const a=TAU*i/n+rand(-.3,.3),r=rand(.168,.235);
    const x=lean+r*cos(a),z=r*sin(a),y=rand(.51,.82);
    if(p.batch.detail)q.rod(bark,[lean*.5,.37,.015],[x,y,z],.023,.009,7,true);
    else q.rod(bark,[lean*.56,.37,0],[x,y,z],.023,.009,5);
    shrubs(q,x,y,z,rand(.21,.337),rand,palette,h>1.31);
  }
  shrubs(q,lean,.894,0,.307,rand,palette);
}
// A coconut palm frond has a curved rachis and two toothed, folded blades.
function frond(id){
  if(cache.has(id+29))return cache.get(id+29);
  const rand=random(1393+id);
  const arch=rand(.89,1.37),fall=rand(.65,1.74),w=rand(.154,.225);
  const g=patchGeometry(4,10,(u,t)=>{
    const mid=arch*t-fall*t*t;
    const span=(u*2-1)*w;
    const a=Math.abs(span);
    return [t+a*(.61-.59*t),mid-a*(.65+fall*t),span,(1.14-a)*(.743+.32*t)];
  });
  const uv=[];
  for(let i=0;i<=10;i++)for(let j=0;j<=4;j++)uv.push(j/4,i/10);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  cache.set(id+29,g);
  return g;
}
// Sweep a single taper along the lean. Analytic normals agree across the
// wrap and across every ring, even at the foot where the trunk flares.
function trunk(wind){
  const n=10,rings=7;
  const g=patchGeometry(n,rings,(u,v)=>{
    const a=TAU*u,r=.039-.017*v+.003*(1-v)**9;
    return [wind*v*v+r*sin(a),v*1.007-.039,r*cos(a),.72+.28*Math.min(1,v*4)];
  });
  const normal=g.attributes.normal;
  for(let i=0;i<normal.count;i++){
    const a=TAU*(i%(n+1))/n,v=Math.floor(i/(n+1))/rings;
    const slope=(.017+.027*(1-v)**8-2*wind*v*sin(a))/1.007;
    const k=1/sqrt(1+slope*slope);
    normal.setXYZ(i,sin(a)*k,slope*k,cos(a)*k);
  }
  return g;
}
export function palm(p,x,y,z,h,rand){
  const q=p.at(x,y,z,rand(0,TAU)).scale(h);
  const wind=rand(.03,.34);
  if(p.batch.detail)q.put(trunk(wind),paint(0x80593f,21,0,1));
  else for(let k=0;k<5;k++){
    const f=k/5;
    q.rod(paint(k%2?0x674436:0x8b6245,21),[wind*f*f,f-.039,0],[wind*(f+.2)**2,f+.168,0],.042-.018*f,.034-.014*f,7);
  }
  for(let j=0;j<13;j++){
    const a=j*2.4;
    const b=q.at(wind,.958,0,a,j<8?rand(-.42,.08):rand(.17,.55));
    const r=rand(.359,.54);
    b.put(frond(j%7),paint(pick([0x91e0d7,0x9ce1a5,0xe6f788,0xbdef98,0x87d1d6],rand),19),0,0,0,r,r*.69,r);
    if(j<5)b.rock(paint(0x6f5c19,21),.043,-.028,0,.044,.056,.044);
  }
}
// Rounded corners and a shallow crown for the pool surround.
function boulder(){
  if(cache.has('boulder'))return cache.get('boulder');
  const pos=new T.IcosahedronGeometry(1,1).attributes.position;
  const points=[],indices=[],weld=new Map();
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const key=[x,y,z].map(v=>Math.round(1000*v)).join(',');
    if(!weld.has(key)){
      weld.set(key,points.length/3);
      // The twelve old corners have one zero coordinate. The edge
      // midpoints have two or none. Round between the two radii.
      const corner=Number(!x)+Number(!y)+Number(!z)===1;
      const r=(corner?.97:.865)+.012*sin(5*x+2*y)*cos(3*z-y);
      points.push(r*x,r*y,r*z);
    }
    indices.push(weld.get(key));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  cache.set('boulder',g);
  return g;
}
// Keep the original 20 or 80 triangles. Neighbouring faces now share
// vertices along a shelf, with a crease at the shoulder and the foot.
// Stagger the shoulders of the big columns. The bases and coastal
// silhouettes still coincide with the walk grid and the planted tops
// stay at their original height.
function limestone(detail,variant,carve){
  const key='stone'+detail+':'+variant+':'+carve;
  if(cache.has(key))return cache.get(key);
  const {position:p,normal}=new T.IcosahedronGeometry(1,detail).attributes;
  const points=[],indices=[],tones=[],weld=new Map();
  const a=2.4*variant,c=cos(a),s=sin(a);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const u=x*c+z*s,v=z*c-x*s;
    const face=3*Math.floor(i/3);
    const ny=detail?(p.getY(face)+p.getY(face+1)+p.getY(face+2))/3:normal.getY(i);
    const shelf=ny>.48?1:ny<-.46?-1:0;
    const id=[x,y,z,shelf].map(k=>Math.round(k*1000)).join(',');
    if(!weld.has(id)){
      weld.set(id,points.length/3);
      const split=sin(4*u+v+variant)*cos(2*v-3*y);
      const notch=Math.max(0,u+.43*y-.53);
      const radius=carve&&y>.58?.938+.059*split-.16*notch:1;
      points.push(x*radius,y,z*radius);
      const tint=.946+.074*y+.054*split;
      tones.push(tint,tint*(1.+.026*v),tint*(1.-.038*u));
    }
    indices.push(weld.get(id));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  cache.set(key,g);
  return g;
}
export function outcrop(p,color,x,y,z,w,h,d,detail,variant,carve=false){
  if(p.batch.weathered)p.put(limestone(detail,variant%7,carve),paint(color,7,0,2),x,y,z,w,h,d);
  else p.rock(stone(color),x,y,z,w,h,d,detail);
}
export function rockery(p,x,y,z,r,rand,c){
  const q=p.at(x,y,z,rand(0,TAU),rand(-.31,.31),rand(-.21,.21));
  const k=pick([0x4c4d51,0x765654,0x5d5d5b,0x766050,0x796555],rand);
  const h=r*rand(.49,1.08);
  const w=rand(.72,1.34)*r;
  const variant=Math.floor(r*337);
  if(p.batch.detail)q.put(boulder(),paint(c||k,7,0,1),0,0,0,w,h,.84*r);
  else outcrop(q,c||k,0,0,0,w,h,.84*r,r>.51?1:0,variant);
  if(r>.51){
    outcrop(q,c||k,r*.47,-.06,0,.75*r,.81*h,.64*r,0,variant+1);
    outcrop(q,c||k,-.23*r,.08,.23*r,.74*r,.94*h,.84*r,0,variant+2);
  }
}

