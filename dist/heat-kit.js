// Uniform and equipment of festival security, in the bind space of the
// travel rig: 1 unit is the wearer's height, facing -z.
import {T,Batch,PI,TAU,sides,sin,cos,clamp,mix,paint,lit,alloy,black,gold,crystal} from './model.js';
import {lightField} from './lighting.js';

const yellow=paint(0xd9f22e,0,.24),orange=paint(0xff7a1c,0,.2),tape=alloy(0xe4edf0,.5),webbing=0x1a2027,
  plastic=paint(0x14181d),steel=alloy(0xb9c2c8),navy=0x16202e;

// Blocky capitals drawn with strokes on a two by four grid.
const glyphs={
  A:'0024 2420 0222',B:'0004 0414 1423 2312 0212 1221 2110 1000',C:'2404 0400 0020',D:'0004 0414 1423 2321 2110 1000',
  E:'2404 0400 0020 0212',F:'0004 0424 0212',G:'2404 0400 0020 2022 2212',H:'0004 2024 0222',I:'1014',K:'0004 2402 0220',L:'0400 0020',M:'0004 0412 1224 2420',
  N:'0004 0420 2024',O:'0004 0424 2420 2000',P:'0004 0424 2422 2202',R:'0004 0424 2422 2202 1220',S:'2404 0402 0222 2220 2000',T:'0424 1410',
  U:'0400 0020 2024',V:'0410 1024',W:'0400 0012 1220 2024',Y:'0412 2412 1210',Z:'0424 2400 0020','&':'2014 1404 0400 0020 2022'
};
glyphs.A='0003 0314 1423 2320 0222';
// Flat sign faces need only one quad per printed stroke.
const ink=new T.PlaneGeometry();
// place(x,y) returns a Form centred on the stroke. Without it, the letters
// lie in the xy plane of q.
export function lettering(q,text,size,color,weight=.26,depth=.2,place=null){
  const unit=size/4,advance=unit*3,start=-(text.length*advance-unit)/2;
  [...text].forEach((letter,i)=>{
    for(const stroke of (glyphs[letter]||'').split(' ')){
      if(!stroke)continue;
      const [a,b,c,d]=[...stroke].map(Number);
      const x=start+i*advance+(a+c)*.5*unit,y=(b+d)*.5*unit-size/2;
      const dx=(c-a)*unit,dy=(d-b)*unit,length=Math.hypot(dx,dy)+unit*weight*2;
      const f=place?place(x,y):q.at(x,y,0);
      const pen=f.at(0,0,0,0,Math.atan2(dy,dx));
      if(depth===0)pen.put(ink,color,0,0,0,length,unit*weight*2);
      else pen.box(color,0,0,0,length,unit*weight*2,unit*depth);
    }
  });
}

// Outer radius of a dressed torso for eight angles from the breastbone to
// the spine, the largest of all the builds in an idle stance.
const levels=[.47,.5,.53,.56,.59,.62,.65,.68,.71,.74,.77,.8,.82];
const girth=[
  [.096,.107,.116,.124,.128,.121,.112,.103,.086],[.097,.113,.123,.127,.13,.123,.113,.105,.088],[.102,.113,.118,.126,.126,.12,.111,.103,.088],
  [.106,.112,.117,.125,.122,.113,.102,.091,.081],[.106,.11,.114,.12,.112,.104,.095,.08,.07],[.105,.109,.112,.116,.109,.1,.086,.071,.065],
  [.103,.108,.113,.112,.109,.101,.087,.073,.064],[.102,.108,.116,.114,.11,.105,.094,.077,.067],[.105,.115,.121,.118,.114,.114,.101,.083,.069],
  [.103,.114,.121,.122,.114,.122,.107,.088,.069],[.093,.107,.115,.123,.124,.131,.108,.088,.066],[.077,.084,.106,.121,.13,.13,.105,.081,.064],
  [.066,.066,.084,.119,.131,.126,.099,.069,.061]];
function radius(angle,y){
  const a=clamp(Math.abs(Math.atan2(sin(angle),cos(angle)))/PI)*8,i=Math.min(7,Math.floor(a));
  let j=0;
  while(j<levels.length-2&&levels[j+1]<y)j++;
  const v=clamp((y-levels[j])/(levels[j+1]-levels[j]),-.4,1),f=a-i,s=f*f*(3-2*f);
  return mix(mix(girth[j][i],girth[j][i+1],s),mix(girth[j+1][i],girth[j+1][i+1],s),v);
}
const around=(angle,y,gap)=>{
  const r=radius(angle,y)+gap;
  return [r*sin(angle),y,-r*cos(angle)];
};
// A frame on the surface of the vest: x runs around, z points outwards.
const patchOn=(q,angle,y,gap)=>q.at(...around(angle,y,gap),PI-angle);

function vest(q,color,trim){
  const gap=.0075,hem=.497,pit=.655;
  // The edge of the armhole, as an angle from the breastbone or the spine.
  const front=y=>y<pit?PI/2:mix(PI/2,.66,clamp((y-pit)/.05)**.6);
  const back=y=>y<pit?PI/2:mix(PI/2,.74,clamp((y-pit)/.055)**.6);
  const neck=y=>.012+.44*clamp((y-.69)/.108)**1.25;
  for(const s of sides){
    // Two front halves around a zip, and one back panel.
    q.patch(color,11,22,(u,v)=>{
      const y=mix(hem,.797,v),a=mix(neck(y),front(y),u);
      return around(s*a,y,gap+.0012*sin(v*21+u*3)*(1-v));
    },s<0);
    q.patch(color,12,20,(u,v)=>{
      const y=mix(hem,.803,v),a=PI-mix(.0,back(y),u);
      return around(s*a,y,gap+.001*sin(v*17+u*4)*(1-v));
    },s>0);
    // Over the shoulder.
    const line=(u,v)=>{
      const from=mix(neck(.797),front(.797),u),to=PI-mix(.24,back(.803),u);
      const a=around(s*from,.797,gap),b=around(s*to,.803,gap);
      const lift=sin(v*PI),f=v*v*(3-2*v);
      return [mix(a[0],b[0],f),mix(.797,.803,f)+(.054-.006*u)*lift**.72,mix(a[2],b[2],f)+.004*lift];
    };
    q.patch(color,6,12,(u,v)=>line(u,v),s<0);
    // Reflective braces, and dark binding along the open edges.
    const strip=(f,g,n,flip)=>q.patch(trim,1,n,(u,v)=>{
      const p=f(mix(g-.052,g+.052,u),v),k=1+.012;
      return [p[0]*k,p[1],p[2]*k];
    },flip);
    const frontAt=(u,v)=>{const y=mix(hem+.004,.797,v);return around(s*mix(neck(y),Math.min(front(y),.98),u),y,gap)};
    const backAt=(u,v)=>{const y=mix(hem+.004,.803,v);return around(s*(PI-mix(.0,Math.min(back(y),1.02),u)),y,gap)};
    strip(frontAt,.62,16,s<0);strip(backAt,.62,16,s>0);
    strip((u,v)=>{const p=line(u,v);return [p[0],p[1]+.0012,p[2]]},.62,10,s<0);
    q.path(webbing,Array.from({length:12},(_,i)=>{const y=mix(hem,.797,i/11);return around(s*neck(y),y,gap+.0012)}),.0017,24,4);
    const hole=Array.from({length:9},(_,i)=>{const y=mix(pit,.797,i/8);return around(s*front(y),y,gap+.001)});
    const over=Array.from({length:7},(_,i)=>line(1,i/6));
    const rear=Array.from({length:9},(_,i)=>{const y=mix(.803,pit,i/8);return around(s*(PI-back(y)),y,gap+.001)});
    q.path(webbing,[...hole,...over.slice(1,-1),...rear],.0019,44,4);
  }
  // Two hoops of retroreflective tape and the hem.
  for(const y of [.547,.622])for(const s of sides)q.patch(trim,28,1,(u,v)=>around(s*mix(.02,PI,u),y+.019*(v-.5),gap+.0022),s<0);
  for(const s of sides)q.path(webbing,Array.from({length:18},(_,i)=>around(s*PI*i/17,hem,gap+.0004)),.002,36,4);
}
function radio(q){
  q.box(plastic,0,0,0,.026,.052,.017);
  q.box(paint(0x2b3138),0,.004,.0089,.019,.017,.001);
  q.box(lit(0x7dffb0,.7),0,.009,.0096,.014,.005,.0006);
  for(let i=0;i<4;i++)q.box(paint(0x07090c),0,-.009-.0037*i,.0091,.017,.0013,.0009);
  q.cyl(plastic,-.008,.045,0,.0026,.0018,.044,8);
  q.cyl(plastic,.006,.029,0,.0037,.0037,.008,10);
}
// Everything that rides on the chest.
function upper(chief){
  const b=new Batch(5200),q=b.root;
  vest(q,chief?orange:yellow,tape);
  // SECURITY across the shoulder blades, stitched on a dark panel.
  q.patch(paint(navy),12,3,(u,v)=>around(PI+mix(-.8,.8,u),mix(.683,.728,v),.0098),true);
  const word=chief?'CHIEF':'SECURITY';
  lettering(q,word,chief?.029:.0235,paint(0xf6fbf4,0,.28),.25,.05,(x,y)=>{
    const angle=PI-x/.094;
    return patchOn(q,angle,.7055+y,.0108).at(0,0,0,0);
  });
  // A name badge on a woven lanyard.
  const card=patchOn(q,.1,.6,.0125);
  for(const s of sides)q.path(paint(chief?0xb3202c:0xe2336d),[around(s*1.32,.806,.012),around(s*.66,.77,.013),around(s*.34,.7,.0125),around(.1+s*.05,.632,.0125)],.0021,18,4);
  card.box(alloy(0xd8dee2),0,.0275,0,.008,.007,.003);
  card.box(paint(0xf3f4ee),0,0,0,.037,.048,.0018);
  card.box(paint(chief?0xb3202c:0x1b4fa0),0,.0155,.001,.037,.0125,.0012);
  card.box(paint(0xc99476),-.008,-.003,.001,.013,.016,.0011);
  for(let i=0;i<3;i++)card.box(paint(0x4b545c),.0085,.0015-.0056*i,.001,.012-.002*i,.0016,.0011);
  // Radio on the left strap with a coiled lead to the shoulder microphone.
  const set=patchOn(q,-.68,.715,.017);
  radio(set);
  const mike=patchOn(q,.72,.752,.016);
  mike.box(plastic,0,0,0,.021,.027,.012);mike.cyl(paint(0x2b3138),0,0,.006,.0075,.0075,.002,14);
  q.path(plastic,Array.from({length:40},(_,i)=>{
    const f=i/39,p=around(mix(-.6,.66,f),mix(.735,.739,f)-.085*sin(f*PI),.0165);
    return [p[0]+.0024*sin(i*1.9),p[1]+.0024*cos(i*1.9),p[2]];
  }),.0011,120,4);
  if(chief){
    // Epaulettes, three stars and a whistle.
    for(const s of sides){
      const e=q.at(s*.098,.848,.017,0,-s*.24);
      e.box(paint(navy),0,0,0,.05,.007,.045);
      for(let i=-1;i<2;i++)e.rock(gold,i*.014,.005,0,.0052,.003,.0052);
      for(let i=0;i<9;i++)e.rod(gold,[s*.026,-.001,-.019+i*.0048],[s*.03,-.015,-.019+i*.0048],.0013,.0011,4);
    }
    q.ring(steel,.02,.655,-.121,.006,.0022,true,14);
  }
  return b;
}
// Belt, torch loop, gloves and a water bottle.
function lower(){
  const b=new Batch(1600),q=b.root;
  // The hips hang from the pelvis, which the chest pivots about.
  const point=(a,y,gap)=>{const p=around(a,Math.max(.47,y),gap);return p};
  q.patch(paint(webbing),40,1,(u,v)=>point(TAU*u,.478+.021*v,.0052));
  const at=(a,gap)=>q.at(...point(a,.486,gap),PI-a);
  at(0,.0072).box(steel,0,0,0,.027,.021,.003);
  const pouch=at(1.22,.012);
  pouch.box(webbing,0,-.008,0,.027,.033,.015);pouch.box(paint(0x2a323a),0,.003,.0078,.027,.012,.002);
  const loop=at(-1.36,.012);
  loop.cyl(webbing,0,-.004,0,.0092,.0092,.021,12);
  loop.cyl(plastic,0,-.006,0,.0066,.0066,.062,12);loop.cyl(plastic,0,.027,0,.0068,.0098,.014,14);
  const bottle=at(2.5,.017);
  bottle.cyl(crystal(0x63c7f2,.06),0,-.006,0,.0128,.0124,.05,14);bottle.cyl(paint(0x1b4fa0),0,.023,0,.0065,.0065,.009,10);
  const gloves=at(1.95,.011);
  for(const s of sides)gloves.at(.005*s,-.016,.002*s,0,.13*s).box(paint(0x3b4149),0,0,0,.011,.031,.005);
  return b;
}
function torch(){
  const b=new Batch(500),q=b.root;
  // Held in the right fist, pointing along the forearm.
  const f=q.at(.133,.386,-.03,0,0,.36);
  f.cyl(plastic,0,0,0,.0082,.0082,.058,14);
  for(let i=0;i<5;i++)f.ring(paint(0x2b3138),0,-.021+.007*i,0,.0083,.0009,false,14);
  f.cyl(plastic,0,-.037,0,.0132,.0085,.017,16);
  f.cyl(steel,0,-.0465,0,.0138,.0134,.004,16);
  f.cyl(lit(0xfff3cf,2.6),0,-.0492,0,.0112,.0112,.0014,16);
  return b;
}
function horn(){
  const b=new Batch(1400),q=b.root;
  // A megaphone in the right hand with the grip along the fist.
  const f=q.at(.128,.365,-.026,0,0,1.28);
  f.cyl(plastic,0,-.004,0,.0075,.0085,.05,12);
  const bell=f.at(0,.037,-.016,0,0,-PI/2);
  bell.lathe(paint(0xf2f3ee),[[.011,-.055],[.015,-.03],[.022,0],[.034,.028],[.053,.047],[.056,.05]],26);
  bell.lathe(paint(0xc42531),[[.056,.05],[.0585,.053],[.0545,.056],[.05,.051]],26);
  bell.lathe(paint(0x8f959a),[[.05,.051],[.031,.029],[.012,.004]],26);
  bell.cyl(paint(0xc42531),0,-.05,0,.019,.017,.022,20);
  bell.cyl(plastic,0,-.063,0,.0155,.017,.006,18);
  f.at(0,.03,.02).path(webbing,[[0,0,0],[.012,-.03,.022],[.006,-.062,.012],[0,-.035,0]],.0016,20,4);
  return b;
}
function peak(){
  // Braid and a badge for the chief's cap.
  const b=new Batch(500),q=b.root;
  q.path(gold,Array.from({length:15},(_,i)=>{
    const a=mix(-1.15,1.15,i/14);
    return [.0535*sin(a),.962,-.024-.0695*cos(a)];
  }),.0021,28,5);
  const badge=q.at(0,.981,-.0905,0,0,.2);
  for(let i=0;i<8;i++)badge.at(0,0,0,0,i*PI/4).box(gold,0,.0065,0,.0052,.013,.002);
  badge.cyl(gold,0,0,0,.001,.001,.001,6);badge.orb(gold,0,0,0,.0072,.0072,.003,14);
  badge.orb(paint(0xc42531),0,0,.0025,.0034,.0034,.002,10);
  return b;
}

let kit;
// The geometry is shared by every guard. Props carry no baked lamps, so
// give them the soft average of the festival at chest height.
function equipment(){
  if(kit)return kit;
  const done=b=>{
    lightField([]).illuminate(b.finish());
    b.geometry.attributes.spill.array.fill(34);
    return b.geometry;
  };
  return kit={vest:done(upper(false)),chiefVest:done(upper(true)),belt:done(lower()),
    torch:done(torch()),horn:done(horn()),braid:done(peak())};
}
// Dress a puppet. Returns the props that come and go.
export function uniform(puppet,material,chief=false){
  const k=equipment(),part=(geometry,bone)=>{
    const mesh=new T.Mesh(geometry,material);
    mesh.frustumCulled=false;
    return {mesh,bone};
  };
  const torch=part(k.torch,11),horn=chief?part(k.horn,11):null;
  puppet.props.push(part(chief?k.chiefVest:k.vest,1),part(k.belt,0),torch);
  if(chief)puppet.props.push(horn,part(k.braid,2));
  torch.mesh.visible=false;
  return {torch:torch.mesh,horn:horn?.mesh};
}

// Different people in the same uniform. Cap on, hair tucked away.
const crew=[[0,.226],[5,.219],[7,.232],[12,.211],[20,.229],[13,.214],[22,.228],[9,.213],[18,.235],[3,.23]];
export function recruit(i){
  const [face,height]=crew[i%crew.length];
  return {face,hair:3,seed:31+i*7.7,height,shirt:0x1c2737,trousers:0x151b24,accent:0x141d2b,print:-1,side:0};
}
export const chiefLook={face:7,hair:3,seed:88.3,height:.241,shirt:0xe9ecec,trousers:0x151b24,accent:0x141d2b,print:-1};
