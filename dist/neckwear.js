import {T,TAU,sin,cos,mix,clamp} from './model.js';

const V=(...v)=>new T.Vector3(...v);

// Fit against the actual garment, including its trim, the exposed neck and
// the folded collar on the camp shirt. Only sample once per cut and style.
function front(person){
  if(person.front)return person.front;
  const geo=person.shapes[0](),{position:p,chart}=geo.attributes;
  const index=geo.index.array,triangles=[];
  for(let k=0;k<index.length;k+=3){
    const a=index[k],b=index[k+1],c=index[k+2],kind=chart.getX(a);
    if(kind!==0&&kind!==8&&kind!==9&&kind!==31&&kind!==32&&kind!==34)continue;
    const x=p.getX(a),y=p.getY(a),z=p.getZ(a);
    if(y<.553||z>.034||Math.abs(x)>.123)continue;
    const u=p.getX(b)-x,v=p.getY(b)-y,r=p.getX(c)-x,s=p.getY(c)-y,d=u*s-v*r;
    if(Math.abs(d)<1.e-10)continue;
    triangles.push({x,y,z,u:u/d,v:v/d,r:r/d,s:s/d,h:p.getZ(b)-z,l:p.getZ(c)-z});
  }
  return person.front=(x,y)=>{
    let nearest=.002;
    for(const t of triangles){
      const a=(x-t.x)*t.s-(y-t.y)*t.r;
      if(a<0||a>1)continue;
      const b=t.u*(y-t.y)-t.v*(x-t.x);
      if(b<0||a+b>1)continue;
      nearest=Math.min(nearest,t.z+a*t.h+b*t.l);
    }
    return nearest;
  };
}

export function necklace(b,person,style){
  if(!style||style===4)return;
  b.bone=2;
  const street=style===5,lanyard=street||style===2;
  const sample=front(person);
  const y=lanyard?.678:style===1?.731:.773;
  const n=b.fine?27:15;
  const fall=lanyard?.047:style===1?.042:.039;
  const middle=V(0,y,Math.min(sample(0,y),sample(.016,y),sample(-.016,y))-.006);
  const end=V(0,y-.043,Math.min(sample(0,y-.043),sample(.018,y-.043),sample(-.018,y-.043))-.007);
  for(const s of [-1,1]){
    const path=[];
    for(let i=0;i<=n;i++){
      const t=i/n,w=1.-t;
      const x=s*fall*Math.pow(w,lanyard?.768:.53);
      const h=mix(.842,y,t);
      const z=sample(x,h)-.0047;
      const p=V(x,h,z);
      if(i===0)p.z=-.008;
      if(i===n)p.copy(middle);
      if(lanyard)p.z=Math.min(p.z,sample(x+.005,h)-.004,sample(x-.005,h)-.004);
      path.push(p);
    }
    // A taut chain bridges hollows, it can't sink into the weave.
    for(let pass=0;pass<12;pass++)for(let i=1;i<n;i++){
      path[i].z=Math.min(path[i].z,(path[i-1].z+path[i+1].z)*.5);
    }
    const start=path[0];
    path.unshift(V(s*.035,.84,.029),V(s*fall,.845,.017),V(start.x,.845,.0));
    if(lanyard){
      b.panel(35,1,path.length-1,(u,t,i,j)=>{
        const p=path[j].clone();
        p.x+=(u-.5)*.0094;
        return [p,.986,u,t*8.63];
      },true);
      b.cord(19,[path.at(-1),V(0,y-.009,middle.z-.001)],.00181);
    }else if(style===1){
      b.cord(19,path,b.fine?.00098:.00121);
      if(b.fine)for(let i=2;i<n;i+=2){
        const p=path[i];
        b.oval(19,p.x,p.y,p.z,.00171,.00162,.00139,.867,6);
      }
    }else{
      b.cord(37,path,.00141);
      const count=b.fine?16:10;
      for(let j=1;j<=count;j++){
        const t=3+(n-1)*j/count;
        const p=path[Math.floor(t)].clone().lerp(path[Math.ceil(t)],t%1);
        b.oval(j%5===1?20:j%3===2?19:26,p.x,p.y,p.z,.00257,.00241,.00256,.941,b.fine?6:4);
      }
    }
  }
  const ring=(r,y,z,width)=>{
    const sides=b.fine?24:12;
    const points=Array.from({length:sides+1},(_,i)=>V(r*sin(TAU*i/sides),y+r*cos(TAU*i/sides),z));
    b.cord(19,points,width,.956);
  };
  if(lanyard){
    const z=Math.min(middle.z,end.z)-.002;
    ring(.0036,y-.006,z,.00112);
    b.panel(36,4,6,(u,v)=>{
      const x=(u-.5)*.0397,h=y-.006-(1-v)*.054;
      return [V(x+.005*(1-v),h,z+.0018*Math.sin(TAU*v)-.0012*u),1,u,v];
    });
  }else if(style===1){
    const h=y-.009,z=Math.min(middle.z,sample(0,h)-.0045);
    ring(.0083,h,z,.00129);
    b.oval(19,0,h,z,.0024,.0063,.00128,.982);
    b.oval(20,0,h,z-.00073,.00257,.00256,.00178);
  }
}

export const badgeShader=`
  vec3 ribbon(vec2 uv,vec3 accent){
    float border=smoothstep(.269,.437,abs(uv.x-.5));
    float crosshatch=abs(abs(fract(uv.y)-.5)+abs(uv.x-.5)-.24);
    float mark=1.-smoothstep(.028,.102,crosshatch);
    return mix(accent*.791,vec3(.093,.077,.192),.3*border+.7*mark);
  }
  vec3 badge(vec2 uv,vec3 accent,bool crew){
    vec2 z=vec2((uv.x-.5)*.741,uv.y-.61);
    float a=atan(z.x,z.y),d=length(z);
    float star=smoothstep(.051,.063,d)*(1.-smoothstep(.146,.164,d))*
       smoothstep(.21,.52,cos(8.*a+13.*d));
    vec3 ink=mix(vec3(.107,.079,.181),accent,.217*star+.159*uv.x);
    vec3 core=crew?vec3(.051,.321,.364):vec3(.313,.109,.184);
    ink=mix(ink,core,1.-smoothstep(.114,.163,abs(uv.y-.61)));
    ink=mix(ink,vec3(1.,.93,.711),max(star,1.-smoothstep(.041,.056,d)));
    if(uv.y<.361)ink=vec3(.891,.804,.732);
    if(uv.y<.216&&uv.y>.074&&abs(uv.x-.5)<.367)
      ink*=.186+.814*smoothstep(.417,.59,noise(vec2(uv.x*57.,13.)));
    if(uv.y>.257&&uv.y<.301&&abs(uv.x-.5)<.273)ink*=.291;
    if(uv.y>.826)ink=accent;
    if(abs(uv.x-.5)<.13&&abs(uv.y-.927)<.023)ink*=.106;
    return ink;
  }
`;
