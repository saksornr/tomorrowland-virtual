// The vehicles, built from the festival's own mesh tools. Everything here is
// in metres with the origin on the ground below the centre and the nose at
// -Z. The forms are scaled to scene units (8 m) as they are written.
//
// A model is a body plus the parts that move on their own: a wheel, the
// steering and, on the buggy and the quad, the suspension arms.
import {T,Batch,PI,TAU,sin,cos,sides,mix,clamp,paint,lit,rgb,black} from './model.js';
import {lightField} from './lighting.js';
import {cluster} from './cache.js';
import {specs} from './driving.js';

export const metre=.125;
const lacquer=c=>paint(c,30),polish=c=>paint(c,31);
// Two keys that a livery replaces with its own colours.
const main=lacquer(0xff00ff),second=lacquer(0x00ffff);
const chrome=polish(0xd3dadf),iron=polish(0x5d666e),dark=lacquer(0x1a1d23);
const rubber=paint(0x1b1c20),plastic=paint(0x24272d),vinyl=paint(0x3b3f47),mat=paint(0x2c2e33);
const cream=lacquer(0xf4ecd9),piping=paint(0xd9c9a4),mesh=paint(0x33373d),gold=polish(0xf0b95a);
const glow=(c,s=1)=>lit(c,s);
const white=glow(0xfff1cf,1.5),red=glow(0xff3a2e,1.05),amber=glow(0xffa52e,.95);

// A soft body along Z. Each row is [z, half width, half height, centre y,
// squareness]. The seam runs along the bottom.
function loft(p,c,rows,n=24){
  p.patch(c,n,rows.length-1,(u,v,i,j)=>{
    const [z,w,h,y,e=2.6]=rows[j],a=-PI/2+u*TAU,x=cos(a),q=sin(a),k=2/e;
    return [w*Math.sign(x)*Math.abs(x)**k,y+h*Math.sign(q)*Math.abs(q)**k,z];
  },true);
}
// The same between two points in any direction, for cushions and pods.
function pad(p,c,x,y,z,w,h,d,e=4,rx=0,n=20){
  const rows=[-1,-.94,-.8,0,.8,.94,1].map(t=>{
    const k=Math.max(.02,(1-Math.abs(t)**e)**(1/e));
    return [t*d,w*(.86+.14*k)*Math.min(1,k*1.6),h*Math.min(1,k*1.35),0,e];
  });
  loft(p.at(x,y,z,0,0,rx),c,rows,n);
}
// A mudguard: a strip around the wheel's axle with a rolled lip.
function guard(p,c,r,w,from,to,lip=.03,n=16){
  p.patch(c,8,n,(u,v)=>{
    const a=mix(from,to,v),t=Math.abs(u*2-1);
    const R=r-lip*t**5;
    return [w*(u-.5),R*sin(a),-R*cos(a)];
  });
}
function coil(p,c,a,b,r,turns,wire){
  const from=new T.Vector3(...a),axis=new T.Vector3(...b).sub(from),length=axis.length();
  axis.normalize();
  const u=new T.Vector3(1,0,0).addScaledVector(axis,-axis.x).normalize(),v=axis.clone().cross(u);
  const pts=[],n=turns*8;
  for(let i=0;i<=n;i++){
    const t=i/n,f=TAU*turns*t;
    pts.push(from.clone().addScaledVector(axis,length*t).addScaledVector(u,r*cos(f)).addScaledVector(v,r*sin(f)).toArray());
  }
  p.path(c,pts,wire,n*2,5);
}
function tube(p,c,points,r,steps=0){
  if(steps)p.path(c,points,r,steps,8);
  else for(let i=1;i<points.length;i++){
    p.rod(c,points[i-1],points[i],r,r,8);
    p.orb(c,...points[i],r,r,r,8);
  }
}

// Plates and logos in single strokes. x runs from 0 to 2, y from 0 to 4.
const strokes=Object.fromEntries(('A 0003142320 0222,B 00041423120200 122110,C 24040020,D 00041423211000,E 24040020 0212,'+
  'F 240400 0212,G 240400202212,H 0004 2024 0222,I 1014,J 24200001,K 0004 240220,L 040020,M 0004122420,N 00042024,'+
  'O 0004242000,P 0004242202,Q 0004242000 1120,R 0004242202 1220,S 240402222000,T 0424 1410,U 04002024,V 041024,'+
  'W 0400122024,X 0024 0420,Y 041224 1210,Z 04240020,0 0004242000,1 031410,2 042422020020,3 04242000 0222,4 040222 2420,'+
  '5 240402222000,6 240400202202,7 042410,8 0004242000 0222,9 220204242000,- 0222').split(',').map(s=>[s[0],s.slice(2).split(' ')]));
export function lettering(p,c,text,height,depth=.004,weight=.17){
  const u=height/4,step=u*2.95,t=height*weight;
  let x=-((text.length-1)*step+2*u)/2;
  for(const letter of text){
    for(const line of strokes[letter]||[]){
      for(let i=2;i<line.length;i+=2){
        const [a,b,d,e]=[line[i-2],line[i-1],line[i],line[i+1]].map(Number);
        const w=(d-a)*u,h=(e-b)*u,l=Math.hypot(w,h);
        p.at(x+(a+d)*u/2,(b+e)*u/2-height/2,0,0,Math.atan2(h,w)).box(c,0,0,0,l+t,t,depth);
      }
    }
    x+=step;
  }
}
export function plate(text){
  const b=new Batch(900),p=b.root.scale(metre);
  p.box(paint(0xf7f1e0),0,0,0,.4,.13,.008);
  p.box(paint(0x1e4f63),-.183,0,.003,.034,.13,.008);
  for(const s of sides)p.orb(chrome,s*.15,.05,.006,.008,.008,.004,8);
  p.at(-.183,.02,.008).rock(paint(0xffc553),0,0,0,.011,.011,.002);
  lettering(p.at(.018,0,.005),paint(0x1b2028),text,.076,.004,.18);
  return b;
}

// A wheel about the X axis with its outer face at +X.
function wheel(radius,width,{rim=.62,spokes=5,tread='road',metal=chrome,hub=gold,dished=.32}={}){
  const b=new Batch(5200),p=b.root.scale(metre),w=p.at(0,0,0,0,-PI/2);
  const h=width/2,R=radius,r=radius*rim;
  // Sidewall, shoulder and crown. The groove at the bead catches the light.
  w.lathe(rubber,[[r,-h*.84],[r+.012*R/.25,-h*.98],[mix(r,R,.5),-h*1.02],[R*.945,-h*.93],[R*.988,-h*.72],[R*(tread==='road'?1:.968),-h*.5],
    [R*(tread==='road'?1:.968),h*.5],[R*.988,h*.72],[R*.945,h*.93],[mix(r,R,.5),h*1.02],[r+.012*R/.25,h*.98],[r,h*.84]],44);
  w.lathe(rubber,[[mix(r,R,.42),h*1.024],[mix(r,R,.45),h*1.05],[mix(r,R,.49),h*1.02]],36);
  if(tread==='road'){
    for(const x of [-.34,0,.34])w.lathe(paint(0x0d0e10),[[R*1.0006,h*(x-.05)],[R*1.0014,h*x],[R*1.0006,h*(x+.05)]],40);
    const n=Math.round(R*170);
    for(let i=0;i<n;i++)for(const s of sides){
      const q=p.at(0,0,0,0,0,TAU*(i+(s>0?.5:0))/n);
      q.at(s*h*.72,R*.988,0,s*.5).box(rubber,0,0,0,h*.42,R*.034,R*.055);
    }
  }else{
    const n=tread==='sand'?20:18;
    for(let i=0;i<n;i++){
      const q=p.at(0,0,0,0,0,TAU*i/n),o=p.at(0,0,0,0,0,TAU*(i+.5)/n);
      for(const s of sides){
        q.at(s*h*.3,R*.985,0,s*.42).box(rubber,0,0,0,h*.5,R*.08,R*.13);
        o.at(s*h*.76,R*.957,0,-s*.3,-s*.42).box(rubber,0,0,0,h*.44,R*.1,R*.15);
      }
    }
  }
  // Rim well, outer lip, a dished centre, spokes, nuts and a brake disc.
  w.lathe(metal,[[r*.99,-h*.86],[r*.9,-h*.8],[r*.84,-h*.3],[r*.84,h*.34],[r*.93,h*.78],[r*1.005,h*.9],[r*1.02,h*.87]],36);
  w.lathe(iron,[[.012*R/.25,-h*.42],[r*.62,-h*.42],[r*.62,-h*.34],[.012*R/.25,-h*.34]],30);
  for(let i=0;i<spokes;i++){
    const q=p.at(0,0,0,0,0,TAU*i/spokes);
    q.patch(metal,6,5,(u,v)=>{
      const y=mix(r*.13,r*.9,v),half=mix(.3,.2,Math.sin(v*PI))*r*(spokes>5?.62:.86);
      const x=h*(dished+.5*(1-v)**2)-.012*(1-Math.cos((u-.5)*PI));
      return [x,y,(u-.5)*2*half*(.55+.45*v)];
    });
    q.rod(chrome,[h*(dished+.34),r*.25,0],[h*(dished+.52),r*.25,0],R*.028,R*.024,6);
  }
  p.rod(iron,[-h*.5,0,0],[h*(dished+.44),0,0],r*.24,r*.2,18);
  p.rod(hub,[h*(dished+.44),0,0],[h*(dished+.6),0,0],r*.17,r*.13,18);
  p.at(0,0,0,0,0,.6).rod(iron,[h*.72,r*.87,0],[h*1.03,r*.8,0],R*.012,R*.009,6);
  return b;
}

const sunburst=(p,r,c=gold)=>{
  p.cyl(c,0,0,0,r*.42,r*.42,.008,18);
  for(let i=0;i<12;i++)p.at(0,0,0,TAU*i/12).box(c,0,0,-r*.74,r*.11,.007,r*(i%2?.3:.44));
};
function lampPod(p,x,y,z,r,facing=-1){
  p.rod(chrome,[x,y,z-facing*.05],[x,y,z],r*.98,r*1.08,20);
  p.at(x,y,z).ring(chrome,0,0,0,r*1.02,r*.1,true,24);
  p.at(x,y,z+facing*.004).scale(1,1,.34).orb(white,0,0,0,r*.92,r*.92,r*.92,16);
}

// Golf cart: four seats, a striped canopy, bunting and a roof of festoon
// lights. The driver sits on the left.
function cart(p){
  const track=specs.cart.track/metre,base=specs.cart.base/metre;
  // Frame, floor pan and ribbed mats.
  for(const s of sides)p.box(iron,s*.32,.27,0,.07,.08,2.36);
  p.box(plastic,0,.33,-.18,1.08,.04,1.5);
  for(let i=0;i<9;i++)p.box(mat,0,.357,-.72+i*.055,.98,.014,.03);
  // Front cowl, swept into the wings.
  loft(p,main,[[-1.365,.24,.03,.5],[-1.35,.4,.1,.51],[-1.28,.53,.17,.545],[-1.12,.585,.215,.6,3],[-.92,.595,.27,.645,3.4],[-.76,.59,.31,.68,3.8],[-.71,.55,.3,.69,3.8],[-.705,.02,.02,.69]],32);
  p.patch(cream,18,6,(u,v)=>{
    const x=(u-.5)*.62,z=mix(-1.33,-.74,v);
    return [x,mix(.625,.997,v**.78)-1.05*x*x*(1-.5*v)-.03*(1-v)**3,z];
  },true);
  p.at(0,.66,-1.288,0,0,1.06).at(0,.012,0).scale(1.06).at(0,0,0,0,0,0).put(new T.CylinderGeometry(.075,.075,.012,22),gold,0,.01,0);
  sunburst(p.at(0,.679,-1.302,0,0,1.06),.066,lacquer(0x23505e));
  for(const s of sides){
    lampPod(p,s*.39,.6,-1.285,.072);
    p.box(amber,s*.51,.6,-1.2,.05,.04,.05);
    // Wheel arches.
    for(const z of [-base/2,base/2]){
      guard(p.at(s*track/2,.228,z),z<0?main:second,.315,.29,z<0?.08:-.1,PI+.1,.05);
      p.at(s*(track/2+.143),.228,z).ring(plastic,0,0,0,.312,.011,true,22,PI,5);
    }
  }
  // Bumper with the crew's name.
  tube(p,chrome,[[-.5,.33,-1.3],[-.44,.36,-1.405],[.44,.36,-1.405],[.5,.33,-1.3]],.026,26);
  p.box(plastic,0,.42,-1.375,.66,.09,.05);
  lettering(p.at(0,.42,-1.403,PI),cream,'ISLE CREW',.042,.006);
  // Dashboard: cup holders, dials, a phone and a little sun charm.
  loft(p.at(0,.93,-.66),plastic,[[-.09,.02,.02,0],[-.085,.52,.05,0,3.6],[.02,.53,.075,-.01,4],[.085,.5,.05,-.02,4],[.09,.02,.02,-.02]],26);
  const dash=p.at(-.29,.955,-.583,0,0,-.42);
  dash.box(dark,0,0,0,.26,.09,.012);
  for(const s of sides){
    dash.at(s*.066,.002,.007).ring(chrome,0,0,0,.034,.004,true,20);
    dash.at(s*.066,.002,.008).rod(glow(0x8fe9ff,.5),[0,0,0],[0,0,.002],.03,.03,20);
    dash.at(s*.066,.002,.012,0,s*.7).box(glow(0xff6a3c,1),0,.011,0,.003,.024,.002);
  }
  for(const x of [.1,.24]){
    p.at(x,.98,-.63).ring(chrome,0,0,0,.043,.006,false,18);
    p.cyl(dark,x,.95,-.63,.036,.041,.05,14);
  }
  p.cyl(paint(0xf4f1e6),.24,1.02,-.63,.03,.038,.12,16);
  p.cyl(paint(0xea6a4c),.24,1.03,-.63,.0365,.0375,.05,16);
  p.cyl(paint(0x6b3d22),.24,1.084,-.63,.035,.035,.004,16);
  // Steering column and the pedals.
  p.rod(plastic,[-.29,.62,-.8],[-.29,.965,-.545],.032,.028,12);
  for(const [x,h] of [[-.37,.09],[-.21,.12]])p.at(x,.45,-.68,0,0,-.55).box(iron,0,0,0,.07,h,.014);
  // Windscreen: a frame around a slim acrylic sheet.
  for(const s of sides)p.rod(chrome,[s*.53,.93,-.7],[s*.5,1.87,-.52],.019,.019,10);
  p.rod(chrome,[-.53,1.0,-.69],[.53,1.0,-.69],.012,.012,8);
  p.rod(chrome,[-.51,1.52,-.59],[.51,1.52,-.59],.009,.009,8);
  // Two benches back to back over a battery box.
  loft(p,second,[[-.22,.5,.02,.5],[-.215,.57,.13,.52,5],[.5,.575,.15,.53,5],[1.02,.56,.13,.53,5],[1.05,.5,.02,.53]],26);
  for(const s of sides){
    p.box(chrome,s*.578,.57,.42,.008,.016,1.1);
    lettering(p.at(s*.582,.49,.36,s*PI/2),gold,'SOLSTICE',.075,.006);
  }
  for(const [z,d] of [[.06,-1],[.72,1]]){
    for(const s of sides){
      pad(p,vinyl,s*.275,.735,z,.265,.068,.25,4.6);
      pad(p,main,s*.275,.79,z,.215,.022,.2,4);
      p.path(piping,Array.from({length:17},(_,i)=>{
        const a=TAU*i/16;
        return [s*.275+.262*Math.sign(cos(a))*Math.abs(cos(a))**.5,.75,z+.247*Math.sign(sin(a))*Math.abs(sin(a))**.5];
      }),.007,34,5,true);
      pad(p.at(s*.275,1.04,z-d*.3+(d>0?.02:-.02),0,0,d*.13),vinyl,0,0,0,.262,.225,.062,4.4);
      pad(p.at(s*.275,1.04,z-d*.3+(d>0?.02:-.02)+d*.052,0,0,d*.13),main,0,0,0,.2,.17,.024,4);
    }
    p.rod(chrome,[-.56,.9,z-d*.16],[-.56,.9,z+d*.2],.014);
    p.rod(chrome,[.56,.9,z-d*.16],[.56,.9,z+d*.2],.014);
  }
  // Tail: fold-out footrest, grab bar, lamps and an ice box.
  p.box(plastic,0,.36,1.2,.98,.03,.34);
  for(let i=0;i<5;i++)p.box(mat,0,.379,1.09+i*.055,.9,.012,.03);
  tube(p,chrome,[[-.4,.36,1.34],[-.4,.93,1.3],[.4,.93,1.3],[.4,.36,1.34]],.017);
  p.box(paint(0xeaf0ee),.0,.47,1.2,.44,.2,.24);
  p.box(main,0,.585,1.2,.46,.035,.26);
  p.box(chrome,0,.56,1.075,.06,.04,.012);
  for(const s of sides){
    p.box(chrome,s*.5,.5,1.065,.13,.09,.03);
    p.box(red,s*.5,.51,1.082,.11,.045,.016);
    p.box(amber,s*.5,.471,1.082,.11,.022,.016);
  }
  // Canopy on four posts, with a scalloped fringe and festoon bulbs.
  for(const s of sides)p.rod(chrome,[s*.5,.62,1.0],[s*.5,1.87,.93],.019,.019,10);
  loft(p,cream,[[-.86,.3,.012,1.9],[-.84,.56,.03,1.905,5],[-.6,.625,.045,1.915,6],[.2,.632,.05,1.918,6],[.98,.625,.045,1.915,6],[1.17,.56,.03,1.905,5],[1.19,.3,.012,1.9]],30);
  for(let i=-1;i<=1;i++)p.box(main,i*.38,1.965,.16,.14,.008,1.5);
  p.box(dark,0,1.975,.2,.5,.012,.66);
  for(let i=0;i<4;i++)for(let j=0;j<3;j++)p.box(lacquer(0x1b2f52),-.165+j*.165,1.983,-.03+i*.155,.15,.006,.14);
  const edge=[];
  for(let i=0;i<=8;i++)edge.push([-.6+.15*i,-.845,0]);
  for(let i=1;i<=12;i++)edge.push([.632,-.845+.168*i,PI/2]);
  for(let i=7;i>=0;i--)edge.push([-.6+.15*i,1.175,PI]);
  for(let i=11;i>=1;i--)edge.push([-.632,-.845+.168*i,-PI/2]);
  edge.forEach(([x,z,a],i)=>{
    const q=p.at(x,1.885,z,a);
    q.poly([main,cream,second][i%3],[[-.072,0],[.072,0],[.05,-.075],[0,-.115],[-.05,-.075]],-.003,.006);
    if(i%2===0){
      q.cyl(dark,.075,-.018,0,.012,.012,.03,6);
      q.orb(glow([0xffc36a,0xff7e9c,0x7fe0ff][i/2%3],1.35),.075,-.052,0,.021,.026,.021,8);
    }
  });
  p.flare(0,1.83,-.86,0xffb45e,.09,.5);p.flare(-.62,1.83,.2,0xffb45e,.08,.45);p.flare(.62,1.83,.2,0xffb45e,.08,.45);
  for(const s of sides){
    p.flare(s*.39,.6,-1.33,0xffe2ad,.11,.66);
    p.flare(s*.5,.51,1.1,0xff3a2e,.06,.5);
  }
  // Mirrors.
  for(const s of sides){
    p.rod(chrome,[s*.51,1.36,-.62],[s*.66,1.4,-.66],.008);
    pad(p,dark,s*.7,1.41,-.66,.055,.075,.022,3.4);
  }
}
function cartWheel(){
  const b=new Batch(1200),p=b.root.scale(metre);
  p.ring(rubber,0,0,0,.172,.017,true,40,TAU,10);
  p.ring(piping,0,0,.002,.172,.0172,true,40,.7,10);
  p.rod(plastic,[0,0,-.03],[0,0,.016],.045,.04,18);
  p.rod(gold,[0,0,.016],[0,0,.02],.026,.024,16);
  for(let i=0;i<3;i++)p.at(0,0,0,0,PI/2+TAU*i/3).box(iron,0,.105,0,.032,.13,.012);
  p.orb(second,.13,-.115,.028,.02,.02,.02,10);
  return b;
}

// Dune buggy: a welded tube frame, a short nose, two bucket seats and an
// air-cooled engine that hangs out of the back.
function buggy(p){
  const track=specs.buggy.track/metre,base=specs.buggy.base/metre;
  const frame=main,tubeR=.0235;
  const bar=(points,r=tubeR)=>tube(p,frame,points,r);
  p.box(iron,0,.3,-.05,.92,.02,1.9);
  p.box(plastic,0,.315,-.05,.88,.02,1.7);
  for(let i=0;i<8;i++)p.box(mat,-.32,.329,-.86+i*.05,.34,.01,.026);
  for(let i=0;i<8;i++)p.box(mat,.32,.329,-.86+i*.05,.34,.01,.026);
  for(const s of sides){
    // Sill, waist rail, hoops and the triangle down to the tail.
    bar([[s*.34,.36,-1.18],[s*.49,.31,-.86],[s*.6,.31,-.3],[s*.6,.31,.52],[s*.42,.36,1.12]]);
    bar([[s*.3,.66,-1.16],[s*.5,.79,-.72],[s*.63,.78,-.1],[s*.63,.8,.46],[s*.4,.72,1.18]]);
    bar([[s*.5,.79,-.72],[s*.44,1.46,-.3],[s*.44,1.55,.32],[s*.63,.8,.46]]);
    bar([[s*.44,1.55,.32],[s*.4,1.1,.86],[s*.4,.72,1.18]]);
    bar([[s*.49,.31,-.86],[s*.5,.79,-.72]]);
    bar([[s*.6,.31,-.3],[s*.63,.78,-.1]]);
    bar([[s*.6,.31,.52],[s*.63,.8,.46]]);
    bar([[s*.6,.31,-.3],[s*.63,.8,.46]],.017);
    bar([[s*.42,.36,1.12],[s*.4,.72,1.18]]);
    // Side pod skin with the number.
    p.patch(second,5,4,(u,v)=>{
      const z=mix(-.24,.44,u),y=mix(.36,.73,v);
      return [s*(.617+.02*sin(v*PI)),y,z];
    });
    p.rod(cream,[s*.62,.55,.1],[s*.645,.55,.1],.135,.135,24);
    lettering(p.at(s*.648,.55,.1,s*PI/2),lacquer(0x20242c),'27',.13,.006,.2);
    // Suspension towers and coil-over shocks.
    for(const z of [-base/2,base/2]){
      const top=[s*.42,z<0?.82:.9,z*.97],low=[s*.57,.4,z];
      p.rod(iron,low,top,.017,.017,8);
      p.rod(chrome,[mix(low[0],top[0],.1),mix(low[1],top[1],.1),mix(low[2],top[2],.1)],[mix(low[0],top[0],.6),mix(low[1],top[1],.6),mix(low[2],top[2],.6)],.024,.024,10);
      coil(p,lacquer(0xffc233),[mix(low[0],top[0],.12),mix(low[1],top[1],.12),z],[mix(low[0],top[0],.86),mix(low[1],top[1],.86),mix(low[2],top[2],.86)],.045,6,.0085);
    }
    // Front wings that follow the tyres.
    guard(p.at(s*track/2,.34,-base/2),second,.41,.27,.55,2.5,.05,12);
    guard(p.at(s*track/2,.34,base/2),second,.42,.32,.7,2.7,.05,12);
    for(const z of [-base/2,base/2])p.rod(iron,[s*.44,.66,z],[s*(track/2-.03),.745,z],.012);
    lampPod(p,s*.24,.73,-1.27,.085);
    p.box(red,s*.35,.76,1.215,.09,.05,.03);
    p.rod(iron,[s*.62,1.02,-.58],[s*.76,1.06,-.62],.009);
    pad(p,dark,s*.79,1.07,-.62,.05,.06,.02,3);
  }
  for(const [x,y,z] of [[.44,1.46,-.3],[.44,1.55,.32],[.5,.79,-.72],[.3,.66,-1.16],[.34,.36,-1.18],[.4,1.1,.86],[.42,.36,1.12],[.4,.72,1.18]])
    p.rod(frame,[-x,y,z],[x,y,z],tubeR,tubeR,8);
  tube(p,frame,[[-.44,1.46,-.3],[.44,1.55,.32]],.017);
  // Nose cone, skid plate and bull bar.
  loft(p,main,[[-1.31,.14,.06,.55],[-1.27,.23,.13,.56,3],[-1.1,.3,.2,.58,3.2],[-.86,.42,.235,.62,3.4],[-.66,.47,.2,.69,3.6],[-.62,.44,.16,.7,3.6]],28);
  p.box(cream,0,.77,-.98,.13,.014,.5);
  tube(p,chrome,[[-.33,.42,-1.33],[-.33,.72,-1.4],[.33,.72,-1.4],[.33,.42,-1.33]],.024);
  p.rod(chrome,[-.33,.56,-1.37],[.33,.56,-1.37],.016);
  p.at(0,.39,-1.24,0,0,.62).box(iron,0,0,0,.6,.012,.28);
  // Roof panel and the light bar.
  p.at(0,1.525,.01,0,0,.142).box(second,0,0,0,.84,.014,.6);
  p.box(dark,0,1.535,-.34,.76,.075,.055);
  for(let i=0;i<8;i++)p.at(-.315+.09*i,1.535,-.371).box(white,0,0,0,.074,.05,.008);
  // Dash, wheel shroud and dials.
  loft(p.at(0,.86,-.58),dark,[[-.1,.02,.02,0],[-.08,.44,.06,0,4],[.05,.46,.09,-.03,4],[.08,.42,.07,-.04,4],[.085,.02,.02,-.04]],22);
  for(const [x,r] of [[-.41,.03],[-.32,.044],[-.23,.03],[.1,.024],[.17,.024]]){
    const q=p.at(x,.885,-.497,0,0,-.3);
    q.ring(chrome,0,0,0,r,r*.12,true,18);
    q.rod(glow(0xffc27a,.42),[0,0,-.003],[0,0,0],r*.9,r*.9,16);
    q.at(0,0,.003,0,-.8+x*3).box(glow(0xff4b32,1),0,r*.35,0,.004,r*.7,.002);
  }
  p.rod(iron,[-.32,.8,-.62],[-.32,.9,-.46],.02);
  for(const x of [-.4,-.28])p.at(x,.42,-.8,0,0,-.6).box(iron,0,0,0,.06,.1,.012);
  p.rod(iron,[0,.33,-.1],[0,.6,-.14],.012);p.orb(cream,0,.62,-.142,.03,.03,.03,12);
  // Bucket seats with four-point harnesses.
  for(const s of sides){
    const x=s*.32;
    loft(p,dark,[[-.2,.18,.03,.45],[-.18,.215,.06,.45,3.6],[.12,.225,.07,.44,3.6],[.3,.21,.06,.46,3.6],[.33,.16,.03,.47]],20);
    pad(p,vinyl,x,.485,.04,.17,.045,.2,3.8);
    const back=p.at(x,.84,.335,0,0,-.2);
    pad(back,dark,0,.03,.045,.225,.36,.05,3.6);
    pad(back,vinyl,0,.0,.0,.18,.3,.042,3.8);
    pad(back,second,0,.27,-.012,.1,.07,.04,3.6);
    for(const k of sides){
      back.box(paint(0xe04632),k*.075,.05,-.046,.042,.46,.008);
      back.box(chrome,k*.075,-.03,-.053,.05,.022,.008);
    }
    pad(p,dark,x,.42,.04,.2,.05,.24,3.6);
  }
  // Flat-four engine: case, finned barrels, fan, carburettor and pipes.
  p.box(iron,0,.55,.98,.34,.3,.42);
  for(const s of sides)for(const z of [.88,1.08]){
    p.rod(iron,[s*.16,.55,z],[s*.36,.55,z],.062,.062,14);
    for(let i=0;i<6;i++)p.rod(chrome,[s*(.18+i*.028),.55,z],[s*(.188+i*.028),.55,z],.085,.085,14);
    tube(p,chrome,[[s*.34,.5,z],[s*.44,.44,z+.06],[s*.4,.42,1.26],[s*.28,.62,1.4]],.026,16);
  }
  for(const s of sides){
    p.rod(chrome,[s*.28,.6,1.38],[s*.24,.84,1.44],.043,.05,14);
    p.rod(paint(0x0b0b0d),[s*.24,.84,1.44],[s*.2395,.843,1.441],.042,.042,14);
  }
  p.rod(second,[0,.76,1.04],[0,.76,1.21],.13,.13,24);
  for(let i=0;i<8;i++)p.at(0,.76,1.215,0,TAU*i/8).box(chrome,0,.06,0,.03,.1,.006);
  p.rod(chrome,[0,.76,1.21],[0,.76,1.235],.032,.025,12);
  p.cyl(chrome,0,.93,.93,.085,.085,.09,20);p.cyl(gold,0,.985,.93,.088,.08,.02,20);
  p.rod(iron,[0,.75,.93],[0,.89,.93],.035);
  // Fuel cell, spade and whip flag.
  p.box(lacquer(0xc9372b),0,.98,.6,.5,.22,.2);p.cyl(chrome,.12,1.1,.6,.035,.035,.03,12);
  p.box(plastic,0,.98,.705,.36,.03,.012);p.box(plastic,0,.98,.495,.36,.03,.012);
  p.rod(paint(0xf0eee6),[.4,1.1,.86],[.4,2.12,1.0],.0065,.003,5);
  p.patch(lacquer(0xffb52e),8,3,(u,v)=>[.4+.012*sin(u*7),2.1-.15*v*(1-u)-.075*u,1.0+.27*u]);
  for(const s of sides){
    p.flare(s*.24,.73,-1.31,0xfff0cc,.13,.72);
    p.flare(s*.35,.76,1.24,0xff3a2e,.06,.5);
  }
  p.flare(0,1.54,-.38,0xfff3da,.2,.6);
}
function buggyWheel(){
  const b=new Batch(1000),p=b.root.scale(metre);
  p.ring(paint(0x2a2320),0,0,0,.142,.0175,true,36,TAU,10);
  p.ring(lacquer(0xffb52e),0,0,0,.142,.0178,true,8,.24,10);
  p.rod(iron,[0,0,-.03],[0,0,.012],.05,.04,16);
  p.rod(gold,[0,0,.012],[0,0,.018],.03,.028,14);
  for(let i=0;i<3;i++)p.at(0,0,0,0,PI/6+TAU*i/3).box(chrome,0,.085,0,.028,.11,.007);
  return b;
}
// A-arms with the upright. The pivot is on the frame and the hub at +X.
function arm(length,color,rise=0){
  const b=new Batch(900),p=b.root.scale(metre);
  for(const y of [0,.13]){
    const l=length-(y?.05:0);
    for(const s of sides){
      p.rod(color,[0,y,s*.13],[l,y*.8+rise,0],.013,.011,7);
      p.rod(chrome,[-.004,y,s*.145],[-.004,y,s*.115],.019,.019,10);
    }
  }
  p.rod(iron,[length-.012,-.03+rise,0],[length-.055,.14+rise,0],.022,.018,8);
  p.rod(iron,[length-.05,.03+rise,0],[length+.05,.03+rise,0],.032,.03,12);
  return b;
}

// Quad bike with racks for the crew's gear.
function quad(p){
  const track=specs.quad.track/metre,base=specs.quad.base/metre;
  for(const s of sides){
    tube(p,iron,[[s*.13,.3,-.76],[s*.16,.27,-.2],[s*.16,.27,.34],[s*.13,.44,.74]],.019);
    tube(p,iron,[[s*.1,.62,-.62],[s*.12,.68,-.1],[s*.12,.62,.6]],.017);
    // Footwells between the wings.
    p.box(plastic,s*.29,.3,.0,.2,.02,.42);
    for(let i=0;i<6;i++)p.box(iron,s*.29,.316,-.15+i*.06,.17,.014,.018);
    p.at(s*.3,.36,-.24,0,0,.8).box(plastic,0,0,0,.2,.16,.014);
    for(const z of [-base/2,base/2]){
      guard(p.at(s*track/2,.264,z*1.0),main,.345,.3,.18,PI-.2,.06,14);
      p.rod(iron,[s*.14,.56,z],[s*(track/2-.06),.6,z],.012);
      const low=[s*.3,.32,z],top=[s*.13,.62,z];
      p.rod(iron,low,top,.012,.012,7);
      coil(p,lacquer(0xe8432e),[mix(low[0],top[0],.15),mix(low[1],top[1],.15),z],[mix(low[0],top[0],.88),mix(low[1],top[1],.88),z],.034,6,.007);
    }
    lampPod(p,s*.17,.71,-.79,.06);
    p.box(red,s*.2,.68,.86,.1,.04,.02);
  }
  // Nose, tank and saddle in one flowing line.
  loft(p,main,[[-.88,.1,.03,.62],[-.85,.23,.075,.64,3],[-.72,.3,.11,.68,3.2],[-.52,.25,.13,.74,3],[-.34,.17,.13,.78],[-.12,.15,.12,.76],[-.06,.1,.08,.74]],26);
  p.box(plastic,0,.6,-.865,.24,.07,.03);
  for(let i=0;i<4;i++)p.box(chrome,0,.577+i*.016,-.884,.2,.005,.006);
  p.cyl(chrome,0,.905,-.33,.034,.034,.018,16);
  loft(p,vinyl,[[-.16,.05,.03,.8],[-.12,.11,.055,.795,3],[.06,.135,.06,.785,3.2],[.34,.17,.06,.79,3.6],[.55,.17,.055,.805,3.6],[.6,.12,.03,.81]],24);
  loft(p,second,[[-.08,.06,.02,.73],[0,.15,.06,.71,3],[.4,.19,.07,.71,3.4],[.76,.2,.06,.7,3.4],[.84,.14,.03,.7]],22);
  p.path(piping,[[-.11,.825,-.1],[-.14,.82,.1],[-.17,.825,.34],[-.165,.84,.55]],.004,16);
  p.path(piping,[[.11,.825,-.1],[.14,.82,.1],[.17,.825,.34],[.165,.84,.55]],.004,16);
  // Racks, a rolled mat and a tool roll.
  for(const [z,d,y] of [[-.66,.3,.87],[.72,.36,.86]]){
    for(let i=-2;i<=2;i++)p.rod(dark,[i*.11,y,z-d/2],[i*.11,y,z+d/2],.009);
    for(const k of sides){
      p.rod(dark,[-.25,y,z+k*d/2],[.25,y,z+k*d/2],.011);
      p.rod(dark,[k*.2,y,z],[k*.16,y-.14,z],.009);
    }
  }
  p.rod(paint(0x2f7d7a),[-.21,.935,.72],[.21,.935,.72],.066,.066,18);
  for(const s of sides)p.rod(paint(0xd9c9a4),[s*.11,.935,.72],[s*.135,.935,.72],.068,.068,18);
  // Engine, exhaust and bash plate.
  p.box(iron,0,.42,.02,.23,.26,.42);
  for(let i=0;i<6;i++)p.box(chrome,0,.46+i*.022,.02,.27,.008,.3);
  tube(p,chrome,[[.1,.46,-.18],[.2,.4,-.2],[.21,.4,.3],[.19,.53,.62]],.022,18);
  p.rod(chrome,[.19,.53,.58],[.18,.58,.88],.052,.05,16);p.rod(paint(0x0b0b0d),[.18,.58,.88],[.18,.581,.883],.036,.036,12);
  tube(p,chrome,[[-.2,.38,-.86],[-.2,.62,-.93],[.2,.62,-.93],[.2,.38,-.86]],.019);
  p.rod(chrome,[-.2,.5,-.9],[.2,.5,-.9],.013);
  p.at(0,.33,-.8,0,0,.7).box(iron,0,0,0,.34,.01,.24);
  lettering(p.at(0,.745,-.735,PI,0,.9),cream,'KOA',.06,.006);
  for(const s of sides){p.flare(s*.17,.71,-.83,0xfff0cc,.1,.66);p.flare(s*.2,.68,.88,0xff3a2e,.06,.5)}
}
// Bars for the quad and the jet ski. Origin on the steering axis.
function bars(width,rise,back,color,screen){
  const b=new Batch(1800),p=b.root.scale(metre);
  p.path(iron,[[-width,rise,back],[-width*.62,rise*.96,back*.8],[-width*.34,.02,0],[width*.34,.02,0],[width*.62,rise*.96,back*.8],[width,rise,back]],.0125,34,9);
  pad(p,color,0,.05,-.01,.11,.035,.05,3.4);
  for(const s of sides){
    const out=new T.Vector3(s*.38*width,rise*.04,back*.2).normalize(),g=t=>[s*width+out.x*t,rise+out.y*t,back+out.z*t];
    p.rod(rubber,g(-.13),g(.012),.0185,.0185,14);
    for(let i=0;i<7;i++)p.rod(plastic,g(-.12+i*.018),g(-.114+i*.018),.0205,.0205,12);
    p.rod(chrome,g(.012),g(.026),.017,.014,12);
    p.rod(plastic,g(-.17),g(-.135),.026,.026,12);
    p.path(chrome,[g(-.15),[g(-.14)[0],rise-.004,back-.055],[g(0)[0],rise-.012,back-.062]],.0055,10);
    p.path(plastic,[g(-.16),[s*width*.5,rise*.5-.02,-.06],[s*.06,-.05,-.05]],.005,14);
  }
  if(screen){
    const q=p.at(0,.075,.012,0,0,-.75);
    q.box(dark,0,0,0,.17,.085,.02);
    q.box(glow(0x59dff0,.62),0,.004,.011,.148,.062,.003);
    for(let i=0;i<5;i++)q.box(glow(0xffb44a,.9),-.052+i*.026,-.013,.014,.017,.008+.006*i,.002);
  }
  return b;
}

// E-scooter. The stem, bars and fork turn together, so they are the
// steering part. What stays is the deck and the tail.
function scooter(p){
  loft(p,dark,[[-.36,.045,.012,.135],[-.33,.07,.028,.128,5],[-.1,.079,.031,.125,6],[.3,.079,.031,.125,6],[.36,.066,.026,.13,5],[.4,.04,.014,.14]],22);
  p.box(main,0,.159,-.02,.142,.006,.7);
  p.box(rubber,0,.163,.0,.128,.006,.56);
  for(let i=0;i<14;i++)p.box(plastic,0,.167,-.25+i*.038,.112,.003,.012);
  lettering(p.at(0,.1695,-.02,PI/2,0,0).at(0,0,0,0,0,-PI/2),cream,'LUMA',.055,.002);
  for(const s of sides){
    p.box(glow(0x5fe8d2,.85),s*.0785,.123,.0,.004,.011,.56);
    p.rod(iron,[s*.045,.13,.36],[s*.047,.128,.47],.013,.012,8);
    p.rod(chrome,[s*.038,.127,.464],[s*.062,.127,.464],.016,.016,10);
  }
  // Neck, folding clamp, rear mudguard with a foot brake and the stand.
  tube(p,main,[[0,.13,-.33],[0,.19,-.4],[0,.27,-.427]],.031,12);
  p.rod(chrome,[0,.24,-.425],[0,.31,-.435],.038,.036,16);
  p.box(red,0,.215,.585,.05,.022,.012);
  guard(p.at(0,.127,.464),main,.152,.07,.2,1.95,.018,12);
  p.rod(iron,[-.05,.1,.05],[-.12,.02,.09],.007);
  p.flare(0,.215,.6,0xff3a2e,.045,.55);
}
function scooterStem(){
  // The origin is on the steering axis at the crown, leaning back.
  const b=new Batch(2600),p=b.root.scale(metre);
  p.rod(main,[0,.02,0],[0,.79,0],.0225,.0195,16);
  p.rod(chrome,[0,.33,0],[0,.36,0],.0265,.0265,16);
  p.rod(dark,[0,.78,0],[0,.82,0],.03,.028,14);
  lettering(p.at(0,.55,.0225,0,PI/2),cream,'LUMA',.034,.003);
  p.rod(iron,[-.27,.815,0],[.27,.815,0],.0135,.0135,12);
  for(const s of sides){
    p.rod(rubber,[s*.155,.815,0],[s*.285,.815,0],.0185,.0185,14);
    for(let i=0;i<7;i++)p.rod(plastic,[s*(.165+i*.017),.815,0],[s*(.171+i*.017),.815,0],.0205,.0205,12);
    p.path(chrome,[[s*.14,.81,-.012],[s*.16,.8,-.045],[s*.25,.795,-.05]],.0052,10);
    p.path(plastic,[[s*.13,.81,-.02],[s*.07,.74,-.06],[s*.015,.62,-.03]],.0045,14);
    // Fork legs, down to the axle.
    p.rod(iron,[s*.03,.0,-.004],[s*.05,-.06,-.012],.013,.013,8);
    p.rod(iron,[s*.05,-.06,-.012],[s*.047,-.2,-.012],.012,.011,8);
    p.rod(chrome,[s*.038,-.198,-.012],[s*.06,-.198,-.012],.016,.016,10);
  }
  guard(p.at(0,-.198,-.012),main,.15,.068,.1,2.2,.017,12);
  const top=p.at(0,.835,.012,0,0,-1.05);
  top.box(dark,0,0,0,.09,.075,.022);
  top.box(glow(0x7df3e2,.75),0,.004,.0115,.074,.052,.002);
  p.orb(gold,-.115,.838,0,.018,.014,.018,12);
  p.rod(dark,[0,.7,-.018],[0,.7,-.05],.026,.03,14);
  p.at(0,.7,-.052).scale(1,1,.3).orb(white,0,0,0,.027,.027,.027,12);
  p.flare(0,.7,-.06,0xfff3d8,.075,.72);
  return b;
}

// Hoverboard: a long skate deck on two glowing lift rings.
function board(p){
  loft(p,main,[[-.5,.02,.008,.25],[-.48,.1,.014,.245],[-.4,.135,.019,.232,3],[-.2,.143,.022,.222,3.4],[.2,.143,.022,.222,3.4],[.4,.135,.019,.232,3],[.48,.1,.014,.248],[.5,.02,.008,.254]],24);
  p.patch(rubber,8,18,(u,v)=>{
    const z=mix(-.44,.44,v),e=clamp((Math.abs(z)-.3)/.15);
    return [(u-.5)*2*.122*Math.sqrt(1-.55*e*e),.2455+.017*e*e,z];
  });
  lettering(p.at(0,.2485,.0,PI/2).at(0,0,0,0,0,-PI/2),second,'DRIFT',.075,.003);
  for(const z of [-.29,.29]){
    const q=p.at(0,.19,z);
    q.cyl(dark,0,.0,0,.112,.094,.036,26);
    q.ring(chrome,0,-.016,0,.105,.007,false,28);
    q.ring(glow(0x58e6ff,1.6),0,-.021,0,.082,.013,false,28);
    q.cyl(glow(0xb9f7ff,1.3),0,-.02,0,.034,.034,.01,16);
    for(let i=0;i<6;i++)q.at(0,-.017,0,TAU*i/6).box(iron,0,0,.056,.012,.006,.05);
    q.flare(0,-.05,0,0x4fdcff,.17,.75);
  }
  for(const s of sides){
    p.box(glow(0x58e6ff,1),s*.141,.222,0,.006,.008,.5);
    p.rod(chrome,[s*.09,.222,-.46],[s*.11,.222,-.42],.012,.012,8);
  }
  p.box(white,0,.247,-.488,.07,.012,.012);p.box(red,0,.251,.488,.07,.012,.012);
}

// Jet ski. The keel sits .28 m below the waterline, which is the origin.
function ski(p){
  // Hull: a deep V that flattens towards the stern. Below, then above.
  const line=[[-1.5,.02,.38,.38],[-1.42,.16,.2,.42],[-1.2,.33,.02,.44],[-.85,.47,-.13,.45],[-.4,.54,-.21,.45],[.2,.56,-.24,.44],[.9,.545,-.24,.43],[1.42,.5,-.2,.42]];
  const at=v=>{
    const t=v*(line.length-1),i=Math.min(line.length-2,Math.floor(t)),f=t-i;
    return line[i].map((a,k)=>mix(a,line[i+1][k],f));
  };
  for(const [c,from,to] of [[cream,0,.62],[main,.62,1]])p.patch(c,28,34,(u,v)=>{
    const [z,w,keel,edge]=at(v),a=(u*2-1),t=mix(from,to,Math.abs(a));
    const s=Math.sign(a)||1;
    // The section goes from the keel line out to the chine and up.
    const x=w*Math.min(1,t*1.52)**.86,y=t<.62?mix(keel,mix(keel,edge,.42),(t/.62)**1.35):mix(mix(keel,edge,.42),edge,(t-.62)/.38);
    return [s*x,y,z];
  });
  // Strakes and the rubber bumper around the gunwale.
  for(const s of sides){
    p.path(dark,Array.from({length:14},(_,i)=>{const [z,w,,e]=at(i/13);return [s*(w+.012),e+.004,z]}),.028,40,8);
    p.path(chrome,Array.from({length:14},(_,i)=>{const [z,w,,e]=at(i/13);return [s*(w+.034),e+.006,z]}),.006,40,5);
    // Footwells with ribbed mats.
    p.box(mat,s*.35,.43,.28,.2,.02,1.26);
    for(let i=0;i<14;i++)p.box(rubber,s*.35,.444,-.27+i*.085,.18,.012,.035);
    loft(p.at(s*.5,0,0),main,[[-.5,.02,.03,.46],[-.42,.05,.08,.49],[0,.06,.1,.5],[.6,.055,.08,.485],[1.05,.03,.03,.45]],14);
  }
  p.box(mat,0,.44,1.18,.86,.03,.46);
  for(let i=0;i<7;i++)p.box(rubber,0,.459,1.0+i*.062,.8,.01,.026);
  p.box(rubber,0,.42,1.44,.9,.06,.05);
  // Bonnet, with a second colour running up to the bars.
  loft(p,main,[[-1.49,.05,.03,.43],[-1.4,.17,.07,.45],[-1.15,.32,.13,.48,2.6],[-.8,.42,.2,.52,2.8],[-.5,.38,.27,.55,2.8],[-.28,.27,.27,.6,2.6],[-.16,.18,.2,.62]],30);
  p.patch(second,12,14,(u,v)=>{
    const z=mix(-1.36,-.34,v),x=(u-.5)*2*mix(.05,.17,v**.7);
    const y=mix(.53,.845,Math.sin(v*PI/2)**.9);
    return [x,y-1.3*x*x+.012,z];
  },true);
  lettering(p.at(0,.763,-.72,PI,0,1.16),cream,'MAREA',.075,.008);
  for(const s of sides){
    p.at(s*.24,.62,-1.0,s*.42,0,.5).scale(1,.42,.3).orb(white,0,0,0,.085,.085,.085,12);
    p.path(second,[[s*.3,.5,-1.18],[s*.45,.62,-.72],[s*.36,.74,-.42]],.014,18);
    // Mirrors swept back from the pod.
    p.rod(dark,[s*.2,.8,-.5],[s*.36,.94,-.52],.014,.01);
    pad(p.at(s*.4,.955,-.51,s*.25),main,0,0,0,.065,.045,.028,3);
    p.box(chrome,s*.4,.955,-.479,.1,.062,.004);
    lettering(p.at(s*.528,.36,.62,s*PI/2),second,'M-7',.12,.012);
  }
  // Saddle: a two-tone bench with a step for the passenger.
  loft(p,main,[[-.28,.12,.1,.62],[-.1,.2,.15,.6,3],[.5,.23,.17,.58,3.2],[.95,.22,.15,.58,3],[1.03,.14,.06,.56]],24);
  loft(p,vinyl,[[-.2,.05,.03,.79],[-.12,.105,.05,.785,3],[.2,.145,.055,.775,3.2],[.38,.165,.055,.785,3.4],[.46,.17,.065,.82,3.4],[.82,.175,.06,.825,3.4],[.93,.13,.03,.82]],24);
  loft(p,second,[[.0,.06,.012,.835],[.06,.09,.016,.835],[.3,.11,.014,.836],[.36,.08,.01,.845]],16);
  tube(p,chrome,[[-.19,.7,.98],[-.21,.83,1.06],[.21,.83,1.06],[.19,.7,.98]],.014,18);
  // Steering post, jet nozzle, ride plate and a safety flag.
  p.rod(plastic,[0,.76,-.37],[0,.965,-.29],.062,.045,14);
  p.rod(iron,[0,.0,1.38],[0,.0,1.53],.11,.085,20);p.rod(paint(0x0b0c0e),[0,0,1.53],[0,0,1.534],.07,.07,18);
  p.box(iron,0,-.14,1.2,.4,.03,.42);
  p.box(red,0,.5,1.415,.5,.022,.012);
  for(const s of sides)p.flare(s*.24,.64,-1.06,0xeaf6ff,.1,.6);
  p.flare(0,.5,1.43,0xff3a2e,.07,.45);
}

// Everything a system needs to place parts and people, in scene units.
// grips: the bar in the frame of the steering part. across is the direction
// of the bar towards the thumb. feet: soles, with the toes turned out.
const u=(...a)=>a.map(v=>v*metre);
const kinds={
  cart:{build:cart,size:26000,wheel:()=>wheel(.228,.17,{spokes:5,metal:chrome}),
    steering:cartWheel,at:u(-.29,.985,-.53),tilt:-.62,ratio:2.6,round:u(.172)[0],
    seat:u(-.29,.885,.06),lean:.1,feet:[u(-.4,.365,-.6),u(-.2,.4,-.63)],toes:[.1,-.06],pitch:.32,
    more:[{at:u(.29,.885,.06),turn:0},{at:u(-.29,.885,.72),turn:PI},{at:u(.29,.885,.72),turn:PI}],
    lamps:[u(-.39,.6,-1.34),u(.39,.6,-1.34)],beacon:u(0,1.925,-.7),plates:[[...u(0,.52,-1.398),PI],[...u(0,.395,1.375),0]],
    exhaust:null,camera:[.66,.118,.21],door:[-1,.02],shade:[.108,.21],
    liveries:[[0x1f8a86,0xf6b04a],[0xe2574a,0xf7e3bd],[0x5b4f9e,0xffc46a],[0x3f9657,0xf4e6c4]],
    crew:[0x24303f,0xf2b632],names:['SOLAR 1','SOLAR 2','SOLAR 3','SOLAR 4','SOLAR 5','SOLAR 6']},
  buggy:{build:buggy,size:34000,wheel:()=>wheel(.34,.24,{rim:.52,spokes:6,tread:'sand',metal:iron}),
    steering:buggyWheel,at:u(-.32,.925,-.42),tilt:-.5,ratio:3,round:u(.142)[0],
    arm:()=>arm(.4,iron,.0),armAt:[.27,.31],
    seat:u(-.32,.61,.1),lean:-.16,feet:[u(-.4,.335,-.74),u(-.24,.335,-.72)],toes:[.08,-.05],pitch:.44,
    more:[{at:u(.32,.61,.1),turn:0}],
    lamps:[u(-.24,.73,-1.32),u(.24,.73,-1.32),u(0,1.53,-.4)],beacon:u(0,1.55,.12),plates:[[...u(0,.45,-1.4),PI],[...u(0,.5,1.23),0]],
    exhaust:u(.24,.84,1.45),camera:[.72,.11,.2],door:[-1,.0],shade:[.128,.21],
    liveries:[[0xf06a2b,0x23313f],[0x2f77c9,0xf2efe4],[0xf2bd2c,0x2a2a32]],
    crew:[0x24303f,0xf2b632],names:['DUNE 27','DUNE 8','DUNE 44']},
  quad:{build:quad,size:24000,wheel:()=>wheel(.264,.2,{rim:.5,spokes:4,tread:'mud',metal:iron}),
    steering:()=>bars(.36,.075,.1,main,true),at:u(0,.965,-.4),tilt:.3,ratio:1,
    arm:()=>arm(.25,iron,.0),armAt:[.13,.24],
    seat:u(0,.91,.16),lean:-.34,feet:[u(-.29,.325,.02),u(.29,.325,.02)],toes:[.16,-.16],pitch:0,
    grips:[u(-.345,.075,.1),u(.345,.075,.1)],
    lamps:[u(-.17,.71,-.84),u(.17,.71,-.84)],beacon:u(0,.86,.7),plates:[[...u(0,.6,.88),0]],
    exhaust:u(.18,.58,.9),camera:[.58,.12,.2],door:[-1,.1],shade:[.088,.14],
    liveries:[[0xd8402f,0x262a31],[0x2c8f6b,0xf0e6cc],[0x3a5bb0,0xf5b544]],
    crew:[0x24303f,0xf2b632],names:['KOA 5','KOA 6','KOA 9']},
  scooter:{build:scooter,size:9000,wheel:()=>wheel(.1264,.055,{rim:.6,spokes:5,metal:iron,dished:.1}),
    steering:scooterStem,at:u(0,.31,-.435),tilt:.115,ratio:1,
    seat:u(0,1.01,.08),lean:-.1,feet:[u(-.02,.166,-.13),u(.03,.166,.2)],toes:[.42,-.62],pitch:0,stand:true,
    grips:[u(-.222,.815,0),u(.222,.815,0)],
    lamps:[u(0,1.0,-.42)],plates:[],exhaust:null,camera:[.5,.2,.2],door:[-1,.0],shade:[.04,.1],
    liveries:[[0x27c5a5,0xffffff],[0xff7a59,0xffffff],[0xf5c33b,0xffffff],[0x8a6df0,0xffffff]],
    crew:[0x24303f,0xf2b632],names:['']},
  board:{build:board,size:6000,wheel:null,steering:null,
    seat:u(0,1.1,.0),lean:-.12,feet:[u(.015,.247,-.22),u(-.015,.247,.23)],toes:[1.2,1.35],pitch:0,stand:true,surf:true,
    lamps:[u(0,.25,-.5)],plates:[],exhaust:null,camera:[.5,.2,.2],door:[-1,0],shade:[.045,.09],
    liveries:[[0x33206b,0x58e6ff],[0xe03f7b,0xffe27a]],crew:[0x24303f,0xf2b632],names:['']},
  ski:{build:ski,size:30000,wheel:null,
    steering:()=>bars(.35,.06,.1,second,true),at:u(0,.985,-.29),tilt:.28,ratio:.7,
    seat:u(0,.915,.27),lean:-.3,feet:[u(-.34,.452,.16),u(.34,.452,.16)],toes:[.1,-.1],pitch:0,
    grips:[u(-.335,.06,.1),u(.335,.06,.1)],more:[{at:u(0,.955,.66),turn:0}],
    lamps:[u(-.24,.64,-1.1),u(.24,.64,-1.1)],plates:[],exhaust:u(0,.02,1.56),camera:[.78,.13,.2],door:[-1,.1],shade:null,
    liveries:[[0xf2f4f1,0xf0533a],[0x1fa9c2,0xf8d34b],[0x2a2f7d,0xff6fa0]],
    crew:[0x24303f,0xf2b632],names:['']}
};
export const catalogue=kinds;

const store=new Map();
function finish(b){
  lightField(b.lights).illuminate(b.finish());
  return b;
}
function reduced(geometry,scale){
  const g=cluster(geometry,scale);
  return g===geometry?geometry:g;
}
// Build each kind once. Vehicles share all buffers except the light that
// falls on them and, per livery, the pigment.
export function model(kind){
  if(store.has(kind))return store.get(kind);
  const def=kinds[kind],b=new Batch(def.size);
  def.build(b.root.scale(metre));
  finish(b);
  const m={kind,def,body:b.geometry,flashes:b.flashes,far:reduced(b.geometry,72).index,
    wheel:def.wheel&&finish(def.wheel()).geometry,
    steering:null,steerFlashes:[],arm:def.arm&&finish(def.arm()).geometry,pigments:new Map(),steerPigments:new Map()};
  if(def.steering){
    const s=finish(def.steering());
    m.steering=s.geometry;m.steerFlashes=s.flashes;
  }
  store.set(kind,m);
  return m;
}
// Swap the two key colours. Everything else keeps its own.
export function livery(geometry,cache,[a,b]){
  const id=a+'/'+b;
  if(!cache.has(id)){
    const {pigment}=geometry.attributes,out=pigment.array.slice(),keys=[[255,0,255,a],[0,255,255,b]];
    for(let i=0;i<out.length;i+=3)for(const [r,g,q,c] of keys){
      if(pigment.array[i]!==r||pigment.array[i+1]!==g||pigment.array[i+2]!==q)continue;
      out[i]=c>>16;out[i+1]=c>>8&255;out[i+2]=c&255;
      break;
    }
    cache.set(id,new T.BufferAttribute(out,3,true));
  }
  return cache.get(id);
}
// A geometry for one vehicle: shared shape, own pigment, own lamplight.
export function dressed(geometry,pigment,index=geometry.index,spill=null){
  const g=new T.BufferGeometry();
  for(const [name,a] of Object.entries(geometry.attributes))g.setAttribute(name,a);
  g.setAttribute('pigment',pigment);
  if(spill)g.setAttribute('spill',spill);
  g.setIndex(index);
  g.boundingSphere=geometry.boundingSphere;
  return g;
}
export {rgb,black};
