// Custom pieces are built once in the same bind pose as the avatar.
// Each surface uses the existing skin, stage lighting and shadow passes.
import {T,TAU,sides,cos,sin,mix} from './model.js';
import {Trim} from './wear.js';
import {front} from './neckwear.js';
const v=(...args)=>new T.Vector3(...args);

export function spectacles(b,person){
  const [,y,z]=person.joints.eye;
  const square=x=>Math.sign(x)*Math.abs(x)**.49;
  for(const side of sides){
    const rim=Array.from({length:41},(_,i)=>{
      const a=TAU*i/40,x=square(cos(a)),h=square(sin(a));
      return v(side*(.0198+x*(.0167+h*.0009)),y+.0118*h+.0013*x,z-.015+.0037*x);
    });
    b.cord(22,rim,.00142);
    b.cord(22,rim.slice(0,21),.00194);
    b.cord(22,[rim[2],v(.044*side,y+.006,z-.003),v(.049*side,y+.001,z+.042),
      v(.047*side,y-.012,z+.053)],.00181);
    const p=rim[3];
    b.oval(41,p.x,p.y,p.z-.0018,.00146,.00073,.00081);
  }
  b.cord(22,[v(-.005,y+.003,z-.018),v(0,y+.005,z-.02),v(.005,y+.003,z-.018)],.00176);
}

export function flower(b,x,y,z,r,kind){
  for(let i=0;i<6;i++){
    const a=i*TAU/6;
    b.panel(kind,5,4,(u,t)=>{
      const angle=a+(u-.5)*1.33,d=r*(.1+.9*t)*(.84+.16*sin(u*Math.PI));
      return [v(x+d*cos(angle),y+d*sin(angle),z-r*(.4*t*t+.18*cos(u*TAU))),.64+.36*t];
    });
  }
  b.oval(19,x,y,z-r*.19,r*.265,r*.265,r*.26,1,7);
}

export function garden(b,person){
  const surface=front(person);
  for(const s of sides){
    b.bone=2;
    for(let i=0;i<11;i++){
      const x=s*(.008+.0082*i),y=.689+.054*(i/10)**2+.005*sin(i*4+s);
      flower(b,x,y,surface(x,y)-.005,.011+.003*cos(i*2),i%3===1?55:56);
    }
    // A fluted bell of chiffon falls from each forearm.
    b.bone=s<0?7:14;
    const elbow=v(...person.joints.elbow),wrist=v(...person.joints.hand);
    elbow.x*=s;wrist.x*=s;
    const axis=wrist.clone().sub(elbow).normalize();
    const X=v(0,1,0).cross(axis).normalize(),Y=axis.clone().cross(X);
    b.panel(57,64,12,(u,t)=>{
      const a=u*TAU,fold=cos(9*a+1.7*t);
      const r=(.035+.028*t+.012*t*t)*(1.+.107*fold);
      const p=elbow.clone().lerp(wrist,.29+(.72+.09*cos(4*a))*t);
      p.addScaledVector(X,r*cos(a)).addScaledVector(Y,r*sin(a));
      p.y-=.039*t*t;
      return [p,.86+.14*fold,u,t];
    });
  }
}

export function oxford(b,person){
  const surface=front(person);
  for(const s of sides){
    b.bone=2;
    // Join both lapels to a raised stand that wraps behind the neck.
    b.panel(58,20,5,(u,t)=>{
      const a=.29+2.852*u;
      const x=s*(.053-.008*t)*sin(a);
      const y=.794+.022*sin(a*.66)+.028*t;
      const z=-.002-(.067-.009*t)*cos(a);
      return [v(x,y,z),.74+.22*t];
    });
    b.panel(58,12,9,(u,t)=>{
      const x=s*mix(.004+.033*u,.013+.042*u,t);
      const y=mix(.792-.019*u,.827-.013*u,t);
      const z=Math.min(surface(x,y)-.004,-.067+.018*u)-.005*sin(Math.PI*t);
      return [v(x,y,z),.86+.14*u];
    });
    // Rolled cuffs meet the short sleeve of the base garment.
    b.bone=s<0?6:13;
    const elbow=v(...person.joints.elbow),shoulder=v(...person.joints.shoulder);
    elbow.x*=s;shoulder.x*=s;
    const axis=elbow.clone().sub(shoulder).normalize(),Z=v(0,0,1),X=axis.clone().cross(Z);
    b.panel(58,32,12,(u,t)=>{
      const a=TAU*u,r=.049-.009*t+.002*sin(t*21+cos(3*a))+.003*cos(5*a+t*3);
      const p=shoulder.clone().lerp(elbow,.40+.62*t);
      p.addScaledVector(X,r*cos(a)).addScaledVector(Z,r*sin(a));
      return [p,.91+.075*cos(t*21+cos(3*a))];
    });
  }
}

export function foldingFan(person){
  if(person.fan)return person.fan;
  const b=new Trim(true);
  b.bone=15;
  const pivot=v(...person.joints['finger-2-1']).lerp(v(...person.joints['finger-1-3']),.51);
  const along=v(.53,-.58,-.61).normalize(),across=v(.82,.56,.18).normalize();
  const up=along.clone().cross(across).normalize();
  across.crossVectors(up,along);
  const point=(i,r)=>{
    const a=(i/32-.5)*2.18;
    return pivot.clone().addScaledVector(along,r*cos(a)).addScaledVector(across,r*sin(a))
      .addScaledVector(up,r*(i%2?.029:-.029));
  };
  for(let i=0;i<=32;i++){
    if(i%2===0)b.cord(41,[pivot,point(i,.174)],i%32?.00092:.002);
    if(i===32)break;
    b.panel(54,1,1,(u,t)=>[point(i+u,.047+.126*t),i%2?.78:1,(i+u)/32,t]);
  }
  b.oval(19,pivot.x,pivot.y,pivot.z,.006,.006,.006);
  return person.fan=b.finish();
}
