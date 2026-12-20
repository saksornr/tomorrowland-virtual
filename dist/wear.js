import {T,PI,TAU,clamp,cos,sin,sqrt,mix} from './model.js';

const vec=(...a)=>new T.Vector3(...a);

// A small indexed surface builder for accessories and hair cards. The
// first two channels hold material and ambient occlusion. The last two
// hold coordinates in fabric, lens, filament or stamped metal space.
export class Trim{
  constructor(fine){
    this.fine=fine;
    this.p=[];this.uv=[];this.tri=[];this.bones=[];
    this.bone=4;
  }
  vertex(p,kind,ao,u,v){
    this.p.push(p.x,p.y,p.z);
    this.uv.push(kind,ao,u,v);
    this.bones.push(this.bone,this.bone,this.bone);
  }
  panel(kind,n,m,sample,reverse=false){
    const first=this.p.length/3;
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/m;
      const [p,ao=1,s=u,t=v]=sample(u,v,i,j);
      this.vertex(p,kind,ao,s,t);
      if(!i||!j)continue;
      const d=first+j*(n+1)+i,a=d-n-2,b=a+1,c=d-1;
      if(reverse)this.tri.push(a,b,c,b,d,c);
      else this.tri.push(a,c,b,b,c,d);
    }
  }
  oval(kind,x,y,z,w,h,d,ao=1,n=this.fine?14:7){
    this.panel(kind,n,Math.ceil(n*.59),(u,v)=>{
      const a=TAU*u,t=(v-.5)*PI;
      return [vec(x+w*sin(a)*cos(t),y+h*sin(t),z-d*cos(a)*cos(t)),ao];
    });
  }
  cord(kind,points,r,ao=1,sides=this.fine?6:4){
    let right,normal,position,scale;
    const tangent=vec();
    this.panel(kind,sides,points.length-1,(u,v,i,j)=>{
      if(i===0){
        position=points[j];
        tangent.subVectors(points[Math.min(j+1,points.length-1)],points[Math.max(j-1,0)]).normalize();
        if(!right)right=Math.abs(tangent.x)<.86?vec(1,0,0):vec(0,1,0);
        normal=vec().crossVectors(tangent,right).normalize();
        right.crossVectors(normal,tangent);
        scale=typeof r==='number'?r:r(v);
      }
      const a=-TAU*u;
      return [position.clone().addScaledVector(right,scale*cos(a)).addScaledVector(normal,scale*sin(a)),ao];
    });
  }
  strand(curve,n,width,shade,seed,anchor,kind=17){
    const points=Array.from({length:n+1},(_,i)=>curve(i/n));
    const dir=vec(),tangent=vec();
    const flow=this.flow??=[];
    let prev,r;
    this.panel(kind,1,n,(u,t,i,j)=>{
      const p=points[j];
      if(!i){
        tangent.subVectors(points[Math.min(n,j+1)],points[Math.max(j-1,0)]).normalize();
        const outward=p.clone().sub(anchor);
        outward.y*=.661;
        dir.crossVectors(outward,tangent).normalize();
        if(prev&&dir.dot(prev)<0)dir.negate();
        if(prev){
          // Transport the width direction through a bend. Otherwise a
          // near-radial tangent can flip a whole card inside the curl.
          prev.addScaledVector(tangent,-prev.dot(tangent));
          dir.lerp(prev,.521).normalize();
        }
        prev=dir.clone();
        r=width*sqrt(1.001-t)*(.637+.496*sin(t*PI))*(.171+.829*clamp(t*6.3));
      }
      const x=2*u-1;
      // Preserve the centreline tangent at both edges. Interpolating
      // this vector keeps a highlight continuous around a curl.
      const k=this.p.length;
      flow[k]=Math.round(tangent.x*127);
      flow[k+1]=Math.round(tangent.y*127);
      flow[k+2]=Math.round(tangent.z*127);
      return [p.clone().addScaledVector(dir,x*r),shade*(.69+.31*clamp(t*5)),x,t*.987+Math.floor(seed)];
    });
  }
  finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('bone',new T.Float32BufferAttribute(this.bones,3));
    if(this.flow){
      this.flow.length=this.p.length;
      g.setAttribute('along',new T.Int8BufferAttribute(this.flow,3,true));
    }
    g.setAttribute('chart',new T.Float32BufferAttribute(this.uv,4));
    g.setIndex(this.tri);g.computeVertexNormals();
    return g;
  }
}

export function scalp(person){
  const center=vec(0,.937,person.joints.head[2]-.002),data=person.scalp;
  function on(a,h,extra=0){
    const angle=Math.atan2(sin(a),cos(a));
    const u=Math.abs(angle)*48/PI,v=clamp(h)*16;
    const i=Math.min(47,Math.floor(u)),j=Math.min(15,Math.floor(v));
    const k=(i*17+j)*3;
    const read=n=>mix(mix(data[k+n],data[k+n+51],u-i),
                       mix(data[k+n+3],data[k+n+54],u-i),v-j)/16000;
    const p=vec(angle<0?-read(0):read(0),read(1),read(2));
    if(extra)p.addScaledVector(p.clone().sub(center).normalize(),extra);
    return p;
  }
  on.center=center;
  return on;
}
