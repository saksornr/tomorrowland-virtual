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
    q.rod(bark,[lean*.56,.37,0],[x,y,z],.023,.009,5);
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
export function palm(p,x,y,z,h,rand){
  const q=p.at(x,y,z,rand(0,TAU)).scale(h);
  const wind=rand(.03,.34);
  for(let k=0;k<5;k++){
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
export function rockery(p,x,y,z,r,rand,c){
  const q=p.at(x,y,z,rand(0,TAU),rand(-.31,.31),rand(-.21,.21));
  const k=pick([0x4c4d51,0x765654,0x5d5d5b,0x766050,0x796555],rand);
  const h=r*rand(.49,1.08);
  q.rock(stone(c||k),0,0,0,rand(.72,1.34)*r,h,.84*r,r>.51?1:0);
  if(r>.51){
    q.rock(stone(c||k),r*.47,-.06,0,.75*r,.81*h,.64*r);
    q.rock(stone(c||k),-.23*r,.08,.23*r,.74*r,.94*h,.84*r);
  }
}

