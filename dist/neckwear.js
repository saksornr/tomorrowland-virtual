import {T,TAU,sin,cos,mix,clamp} from './model.js';

const V=(...v)=>new T.Vector3(...v);

// Fit against the actual garment, including its trim, the exposed neck and
// the folded collar on the camp shirt. Only sample once per cut and style.
export function front(person){
  if(person.front)return person.front;
  const geo=person.shapes[0](),{position:p,chart}=geo.attributes;
  const index=geo.index.array,triangles=[];
  for(let k=0;k<index.length;k+=3){
    const a=index[k],b=index[k+1],c=index[k+2],kind=chart.getX(a);
    if(kind!==0&&kind!==8&&kind!==9&&kind!==31&&kind!==32&&kind!==34&&kind!==38)continue;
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

// A small lathe for the turned aluminium, padded cups and camera lens.
// Each profile runs from back to front. A boxier exponent rounds only
// the edges of the camera body. All distances scale with the wearer.
function turned(b,kind,place,profile,n=24,box=1){
  const curve=t=>Math.sign(t)*Math.pow(Math.abs(t),box);
  b.panel(kind,b.fine?n:Math.ceil(n*.51),profile.length-1,(u,v,i,j)=>{
    const [h,r,d=r,shade=1]=profile[j];
    const x=curve(cos(TAU*u)),y=curve(sin(TAU*u));
    return [place(x*r,y*d,h),shade,x*r/.015,y*d/.015];
  });
}

function headphones(b,sample){
  const n=b.fine?22:13;
  const band=[];
  // The yoke rests on the shoulders behind the neck. Put the padded
  // cups against the actual garment and rotate each one slightly out.
  for(let i=0;i<=n;i++){
    const a=(i/n-.5)*3.316;
    band.push(V(.061*sin(a),.835+.013*sin(a)**2,.051*cos(a)-.005));
  }
  b.cord(22,band,.0058,.961);
  b.cord(37,band.map(p=>p.clone().add(V(0,.0038,0))),.0027);
  for(const s of [-1,1]){
    const cx=.049*s,y=.786;
    const z=Math.min(sample(cx,y),sample(cx,y-.021),sample(cx-.01*s,y-.017))-.006;
    const ear=(a,h,d)=>V(cx+.849*a+s*(.515*d+.103*h),y+.982*h+.19*d,
      z+.524*s*a+.159*h-.835*d);
    const anchor=band[s<0?0:n],hinge=ear(.021*s,.014,.011);
    const pivot=V(s*.064,.841,-.033);
    const elbow=V(s*.068,.821,Math.min(-.058,sample(s*.067,.815)-.008));
    b.cord(22,[anchor,pivot,elbow,hinge],.0058);
    b.cord(37,[anchor,pivot,elbow,hinge].map(p=>p.clone().add(V(s*.0051,.001,0))),.00137);
    b.oval(37,hinge.x,hinge.y,hinge.z,.004,.0046,.004,.89,9);
    turned(b,22,ear,[[-.008,.005],[-.005,.021,.022,.8],[.001,.024,.026],
      [.007,.023,.025],[.009,.021,.023],[.011,.02],[.015,.0195],
      [.018,.0179],[.02,.013],[.0203,0]]);
    turned(b,37,ear,[[.009,.021,.022],[.01,.0215,.0225],[.012,.021,.022],[.013,.02,.021]]);
    if(!b.fine)continue;
    turned(b,19,ear,[[.017,.0184],[.0175,.0188],[.0187,.0176],[.019,.0163]],30);
    turned(b,37,ear,[[.02,.0125],[.0206,.0119],[.0209,.0106],[.02,.01]]);
    const studs=[.004,.007,.005,.003];
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.0028;
      b.cord(37,[ear(x,-studs[i],.0203),ear(x,studs[3-i],.0203)],.00072);
    }
  }
}

function filmCamera(b,sample,person){
  const height=.691,span=.038;
  let back=0;
  for(const x of [-.033,-.018,0,.018,.033]){
    for(const y of [-.022,0,.022])back=Math.min(back,sample(x,height+y));
  }
  back-=.0036;
  // Keep the hand targets in exactly the same frame as the case.
  person.cameraBack=back;
  const body=(x,y,d)=>V(x-.062*y,height+y+.062*x+.105*d,back+.105*y-d);
  const lens=(x,y,d)=>body(x+.004,y-.003,d);
  // Webbing travels over both shoulders and tapers at the anchor rings.
  for(const s of [-1,1]){
    // Both halves meet across the nape. Rotate the strap edges with
    // the turn over the shoulder, then run flat down the chest.
    const wrap=b.fine?14:7,path=[];
    for(let i=0;i<=wrap;i++){
      const a=i/wrap*TAU*.25;
      path.push(V(.048*s*sin(a),.841+.006*sin(a)**2,.018+.026*cos(a)));
    }
    path.push(V(.048*s,.845,-.009));
    const n=b.fine?29:15;
    const end=body(span*s,.013,.009);
    for(let i=1;i<=n;i++){
      const t=i/n,x=s*(.048-.009*t),y=mix(.844,end.y,t);
      const hit=Math.min(sample(x,y),sample(x-.005,y),sample(x+.005,y));
      path.push(V(x,y,Math.min(hit-.005,-.015*(1-t)+end.z*t)));
    }
    path[path.length-1]=end;
    for(let pass=0;pass<13;pass++)for(let i=wrap+1;i<path.length-1;i++){
      path[i].z=Math.min(path[i].z,(path[i-1].z+path[i+1].z)*.5);
    }
    b.panel(52,2,path.length-1,(u,t,i,j)=>{
      const p=path[j].clone();
      const a=Math.min(1,j/wrap)*TAU*.25;
      const half=(u-.5)*(.0102-.0057*clamp((t-.85)/.14));
      p.x+=half*sin(a);
      p.y-=s*half*.25*cos(a);
      p.z+=s*half*cos(a);
      return [p,.92+.08*sin(t*Math.PI),u,12.1*(j-wrap-1)/n];
    },true);
    b.oval(37,end.x,end.y,end.z,.0034,.0034,.0034,.953,10);
  }
  // Stacked case, silver top plate, shutter, winding wheel and finder.
  turned(b,22,body,[[0,.034,.019],[.003,.038,.022],[.017,.038,.022],
    [.02,.036,.02],[.0206,.034,.018],[.0206,0]],32,.175);
  const plate=(x,y,d)=>body(x,y+.016,d);
  turned(b,37,plate,[[0,.0378,.007],[.019,.0378,.007],[.021,.0364,.006],[.021,0]],24,.139);
  const finder=(x,y,d)=>body(x-.019,y+.016,d);
  turned(b,22,finder,[[.021,.008,.0043],[.022,.0073,.0039],[.0222,0]],20,.271);
  if(b.fine){
    for(const x of [-.029,.027]){
      const wheel=(a,h,d)=>body(x+a,.022+d,.01-h);
      const r=x<0?.006:.008;
      turned(b,22,wheel,[[0,r],[.004,r],[.0045,r*.92],[.005,0]],18);
      const p=body(x,.027,.01);
      b.oval(x<0?37:19,p.x,p.y,p.z,.003,.0017,.003,.961,10);
    }
    const grip=(x,y,d)=>body(x-.029,y-.005,d);
    turned(b,22,grip,[[.017,.009,.016],[.024,.008,.016],[.026,.006,.015],[.0263,0]],20,.37);
    const flash=(x,y,d)=>body(x+.024,y+.016,d);
    turned(b,26,flash,[[.021,.008,.0034],[.0216,.0074,.0031],[.0217,0]],18,.251);
    const point=body(-.006,.016,.022);
    b.oval(19,point.x,point.y,point.z,.0018,.0018,.0012,.971,7);
  }
  turned(b,37,lens,[[.02,.018],[.022,.0186],[.024,.0181],[.025,.0165]],32);
  turned(b,22,lens,[[.023,.0165],[.029,.0169],[.031,.0164],[.035,.0164],
    [.037,.0167],[.038,.0162],[.0384,.013],[.036,.012],[.032,.011],[.032,0]],32);
  if(b.fine){
    for(let i=0;i<3;i++){
      const d=.026+.0026*i;
      turned(b,i===0?19:37,lens,[[d,.0165],[d+.0006,.0172],[d+.0013,.0166]],32);
    }
    turned(b,37,lens,[[.0383,.015],[.0386,.0142],[.0383,.0138]],32);
  }
  turned(b,53,lens,[[.033,.0119],[.035,.009],[.0366,.004],[.0369,0]],32);
}

export function necklace(b,person,style){
  if(!style||style===4)return;
  b.bone=2;
  const street=style===5,lanyard=street||style===2;
  const sample=front(person);
  if(style===6)return headphones(b,sample);
  if(style===7)return filmCamera(b,sample,person);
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
