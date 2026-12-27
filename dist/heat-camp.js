// The security tent beside the gate, and the barriers that guards put
// across a path. Both are built once and lit where they stand.
import {T,Batch,PI,sides,sin,cos,mix,random,canvasPanel,paint,lit,timber,alloy,brass,black,linen,crystal} from './model.js';
import {glints,lightField} from './lighting.js';
import {lettering} from './heat-kit.js';

export const camp={x:-2.72,z:12.06,yaw:-PI*.5};
// Where the visitor stands during the paperwork and where they walk out.
export const desk={x:-2.62,z:12.06},exit={x:-1.42,z:12.0};
const steel=alloy(0xaab4ba),navy=0x1c2b46,cream=0xf3e9d3,red=0xb93a3a,plastic=paint(0x14181d);

function pistol(q,a,b){
  // A confiscated water gun: fat tank, stubby nozzle, bright plastic.
  q.box(a,0,0,0,.05,.014,.011);q.orb(b,-.006,.013,0,.018,.0105,.01,14);
  q.cyl(b,.03,0,0,.004,.004,.001,8);q.at(.031,.001,0,0,-PI/2).cyl(b,0,0,0,.0045,.003,.016,10);
  q.at(-.015,-.014,0,0,-.24).box(a,0,0,0,.011,.024,.009);q.ring(a,-.003,-.009,0,.006,.0014,true,12);
}
function stool(q,color){
  q.box(color,0,.056,0,.056,.004,.052);q.at(0,.088,.026,0,0,.16).box(color,0,0,0,.056,.034,.003);
  for(const s of sides){
    q.rod(steel,[s*.028,.002,-.026],[s*.028,.106,.031],.0022,.0022,6);
    q.rod(steel,[s*.026,.002,.028],[s*.026,.056,-.022],.0022,.0022,6);
  }
}
function tent(q){
  const r=random(412),w=.36,d=.3,eave=.292,top=.43;
  // Local -z is the open front. Striped canvas sags between the poles.
  const roof=(s,front,u,v)=>{
    // Four hipped panels meet at the ridge.
    const x=front?mix(-w,w,u)*(1-v*.62):s*mix(w,w*.38,v),z=front?s*mix(d,.0,v):mix(-d,d,u)*(1-v);
    const sag=.012*sin(PI*u)*sin(PI*v)+.004*sin(u*PI*6)*(1-v)*sin(PI*v);
    return [x,mix(eave,top,v)-sag,z];
  };
  const stripes=10;
  for(const s of sides)for(let i=0;i<stripes;i++){
    const c=canvasPanel(i%2?navy:cream);
    q.patch(c,3,10,(u,v)=>roof(s,true,(i+u)/stripes,v),s<0);
    if(i<8)q.patch(canvasPanel(i%2?navy:cream),3,10,(u,v)=>roof(s,false,(i+u)/8,v),s>0);
  }
  for(const s of sides){
    // Scalloped valance along the eaves.
    q.patch(canvasPanel(navy),80,2,(u,v)=>{const f=u*14%1;return [mix(-w,w,u),eave+.002-v*(.024+.014*sin(PI*f)),s*(d+.0015*sin(u*70))]});
    q.patch(canvasPanel(navy),60,2,(u,v)=>{const f=u*11%1;return [s*(w+.0015*sin(u*60)),eave+.002-v*(.024+.014*sin(PI*f)),mix(-d,d,u)]});
    q.rod(paint(cream),[s*w,eave,-d],[s*w,eave,d],.0035,.0035,8);
    q.rod(paint(cream),[-w,eave,s*d],[w,eave,s*d],.0035,.0035,8);
  }
  q.rod(brass,[-w*.38,top+.001,0],[w*.38,top+.001,0],.0042,.0042,8);
  for(const s of sides){q.cyl(brass,s*w*.38,top+.013,0,.004,.002,.026,8);q.orb(brass,s*w*.38,top+.029,0,.0062,.0062,.0062,12)}
  for(const s of sides)for(const e of sides){
    const x=s*w,z=e*d;
    q.cyl(paint(cream),x,eave/2,z,.0066,.0058,eave,12);
    q.cyl(steel,x,.004,z,.021,.018,.008,16);
    q.rod(linen,[x,eave-.004,z],[x+s*.12,.004,z+e*.085],.0011,.0011,4);
    q.at(x+s*.12,.008,z+e*.085,0,s*.4).cyl(timber(0x8d5b34),0,0,0,.0036,.0022,.026,6);
    // Curtains tied to each pole.
    q.patch(canvasPanel(cream),10,12,(u,v)=>{
      const y=mix(.012,eave-.006,v),pinch=1-.72*Math.exp(-((y-.13)**2)*260);
      return [x-s*(.006+.082*u*pinch),y,z+e*-.004+.0062*sin(u*19)*pinch];
    });
    q.ring(paint(red),x-s*.014,.13,z,.013,.0028,false,14);
  }
  // Back wall with a planning board.
  q.patch(canvasPanel(cream),26,8,(u,v)=>[mix(-w+.01,w-.01,u),mix(.008,eave-.004,v),d-.004+.0034*sin(u*44)*sin(PI*v)],true);
  const board=q.at(-.03,.176,d-.02);
  board.box(timber(0x7a4a2a),0,0,0,.254,.13,.006);board.box(paint(0xf7f8f4),0,0,-.0036,.24,.116,.002);
  const face=board.at(0,0,-.0052,PI);
  lettering(face.at(0,.041,0),'MOST WANTED',.0135,paint(0xb3202c),.24,.12);
  for(let i=0;i<6;i++){
    const card=face.at(-.093+(i%6)*.0375,.002-(i%2)*.006,0,0,r(-.08,.08));
    card.box(paint(0xfdf1c7),0,0,0,.031,.038,.0009);
    card.orb(paint([0xc99476,0x8d5a3c,0xe0b28f][i%3]),0,.003,.0007,.0075,.009,.0008,12);
    card.patch(paint([0x3a2418,0xd9a441,0x6b3f8f,0xc2452d,0x1d2a4f,0x2e7d5b][i]),8,2,(u,v)=>[mix(-.0085,.0085,u),.0055+.0075*sin(PI*u)*v+.001,.0017]);
    card.box(paint(navy),0,-.0145,.0006,.022,.0022,.0004);
    card.rock(paint(0xd8322f),0,.0175,.0015,.0019);
  }
  for(const [a,b] of [[0,2],[2,5],[1,4]])face.rod(paint(0xd8322f),[-.093+a*.0375,.02-(a%2)*.006,.0022],[-.093+b*.0375,.02-(b%2)*.006,.0022],.0005,.0005,4);
  face.at(-.05,-.04,0).box(paint(0x2f6fc4),0,0,0,.09,.002,.0004);face.at(-.062,-.047,0).box(paint(0x2f6fc4),0,0,0,.066,.002,.0004);
  // The counter: trestle table, base radio, desk lamp, forms and donuts.
  const table=q.at(.0,0,.075);
  table.box(timber(0xa8713f),0,.113,0,.34,.006,.108);
  table.patch(paint(navy),40,6,(u,v)=>[mix(-.171,.171,u),mix(.02,.116,v),-.0545-.0028*sin(u*52)*(1-v)]);
  lettering(table.at(0,.069,-.0585,PI),'SECURITY',.026,paint(cream,0,.12),.25,.09);
  for(const s of sides)for(const e of sides)table.rod(steel,[s*.15,.002,e*.044],[s*.12,.11,e*.03],.0032,.0032,6);
  const set=table.at(-.105,.116,.014,.2);
  set.box(paint(0x2b3138),0,.019,0,.07,.038,.042);set.box(plastic,0,.02,-.0215,.066,.034,.002);
  set.box(lit(0x7dffb0,1.1),-.014,.027,-.0228,.026,.009,.001);
  for(let i=0;i<4;i++)set.at(.012+.008*i,.027,-.023,0,0,PI/2).cyl(steel,0,0,0,.0027,.0027,.003,10);
  for(let i=0;i<6;i++)set.box(black,-.022+i*.009,.011,-.0228,.0055,.011,.001);
  set.cyl(steel,.03,.075,.012,.0011,.0007,.082,5);
  set.path(plastic,[[-.028,.01,-.024],[-.05,.002,-.032],[-.064,.004,-.014],[-.066,.012,.0]],.0012,16,5);
  set.at(-.068,.004,.004,.4).box(plastic,0,.006,0,.012,.02,.009);
  const lampStand=table.at(.128,.116,.014);
  lampStand.cyl(paint(red),0,.002,0,.014,.0125,.004,18);lampStand.path(brass,[[0,.003,0],[.002,.036,.006],[-.006,.058,.002],[-.02,.064,-.006]],.0013,18,6);
  lampStand.at(-.024,.059,-.007,0,.5).cyl(paint(red),0,0,0,.0145,.0065,.014,20,1,true);
  lampStand.orb(lit(0xffd89a,2.6),-.026,.055,-.008,.0052);
  lampStand.flare(-.026,.054,-.008,0xffc77a,.16,.6);lampStand.light(-.04,.02,-.03,0xffbe72,.42,.9);
  for(let i=0;i<4;i++)table.at(.018+r(-.004,.004),.1168+i*.0007,-.012+r(-.003,.003),r(-.2,.2)).box(paint(0xfaf8ee),0,0,0,.034,.0006,.046);
  table.at(.034,.1205,-.016,.7,0,PI/2).cyl(paint(0x1b4fa0),0,0,0,.0012,.0012,.032,6);
  const box=table.at(.074,.116,-.016,-.3);
  box.box(paint(0xf5b6c8),0,.004,0,.052,.008,.036);
  for(let i=0;i<6;i++)box.ring(paint([0xa65a2e,0xf08fb4,0x5b3220,0xf2d9a0,0xf08fb4,0xa65a2e][i]),-.016+(i%3)*.016,.0095,i<3?-.0085:.0085,.0046,.0026,false,14);
  const mug=table.at(-.05,.116,-.02);
  mug.cyl(paint(0xeceff1),0,.0085,0,.0072,.0078,.017,18);mug.cyl(paint(0x3a2216),0,.0165,0,.0066,.0066,.001,16);mug.ring(paint(0xeceff1),.0098,.0085,0,.0048,.0012,true,14);
  // Stools, a waiting bench and the confiscation rack.
  stool(q.at(.02,0,.19,PI),paint(0x2c6b8f));
  const bench=q.at(-.262,0,-.07,PI/2);
  for(let i=0;i<4;i++)bench.box(timber(0x9a6236),0,.061,-.024+i*.0155,.21,.006,.0125);
  for(const s of sides)bench.path(steel,[[s*.085,.003,-.03],[s*.085,.056,-.022],[s*.085,.056,.022],[s*.085,.003,.03]],.003,20,6);
  const rack=q.at(.292,0,-.03,-PI/2);
  for(const s of sides)rack.box(steel,s*.1,.095,.006,.006,.19,.006);
  for(let j=0;j<3;j++){
    rack.box(timber(0x8a5a33),0,.05+j*.052,.004,.206,.004,.026);
    for(let i=0;i<3;i++){
      const [a,b]=[[0xff8b1f,0x32c8f0],[0x5fd34b,0xffe14a],[0xf0468b,0x7de0ff],[0x7c5cf0,0xffa02e]][(i+j*2)%4];
      if((i*7+j*5)%11!==4)pistol(rack.at(-.066+i*.064,.077+j*.052,-.002,(i+j)%2?PI:0,.05),paint(a),crystal(b,.12));
    }
  }
  lettering(rack.at(0,.21,-.002,PI),'LOST & WET',.0155,paint(0x32c8f0,0,.35),.25,.16);
  // The lit sign over the entrance and two lanterns.
  const sign=q.at(0,eave+.047,-d-.004);
  sign.box(paint(navy),0,0,.004,.33,.062,.008);
  for(const s of sides){sign.box(brass,0,s*.032,.002,.336,.0034,.012);sign.box(brass,s*.167,0,.002,.0034,.066,.012)}
  lettering(sign.at(0,0,-.002,PI),'SECURITY',.037,lit(0xfff0c8,1.5),.27,.2);
  for(const s of sides)sign.rod(steel,[s*.12,-.03,.004],[s*.12,-.05,.004],.0016,.0016,5);
  q.light(0,.25,-d-.12,0xffe2ae,.62,.75);q.light(0,.24,.03,0xffd394,.72,1);
  for(const s of sides){
    const l=q.at(s*.17,.247,-.06);
    l.rod(plastic,[0,.024,0],[0,.066,0],.0008,.0008,4);l.cyl(brass,0,.022,0,.009,.004,.007,12);
    l.cyl(lit(0xffdd9a,1.9),0,.008,0,.0075,.0085,.022,14);l.cyl(brass,0,-.005,0,.008,.0085,.004,14);
    l.flare(0,.008,0,0xffc76f,.26,.62);
  }
  // A rubber mat, a cone by the entrance and a cool box.
  q.box(paint(0x2a2f36),0,.0035,-.09,.24,.005,.22);
  for(let i=0;i<9;i++)q.box(paint(0x3a4149),-.108+i*.027,.0064,-.09,.004,.001,.21);
  for(const [x,z] of [[-.29,-.37],[.31,-.36]]){
    const c=q.at(x,0,z);
    c.box(paint(0x20252b),0,.003,0,.05,.006,.05);
    c.lathe(paint(0xff6a1f,0,.1),[[.0195,.006],[.0125,.034]],20);c.lathe(alloy(0xf1f4f4,.2),[[.0125,.034],[.0092,.048]],20);c.lathe(paint(0xff6a1f,0,.1),[[.0092,.048],[.004,.069],[0,.07]],20);
  }
  const cool=q.at(-.29,0,.19,.12);
  cool.box(paint(0x2a78c9),0,.03,0,.075,.052,.05);cool.box(paint(0xf4f6f5),0,.06,0,.079,.011,.054);cool.path(paint(0xf4f6f5),[[-.036,.056,0],[-.034,.078,0],[.034,.078,0],[.036,.056,0]],.0022,18,6);
}
export function securityTent(world){
  const {field,lights,material,parent,U}=world,y=field.floor(camp.x,camp.z)||1.03;
  const b=new Batch(26000);
  tent(b.root.at(camp.x,y,camp.z,camp.yaw));
  lights.illuminate(b.finish());
  // Add the tent's own lamps to what the island already sheds on it.
  const outside=b.geometry.attributes.spill.array.slice();
  lightField(b.lights).illuminate(b);
  const own=b.geometry.attributes.spill.array;
  for(let i=0;i<own.length;i++)own[i]=Math.min(255,Math.hypot(own[i],outside[i]));
  const group=new T.Group();
  b.geometry.userData.cameraObstacle=true;
  group.add(new T.Mesh(b.geometry,material),glints(b.flashes,U));
  parent.add(group);
  return group;
}
// Things in the tent that a walking visitor should not pass through, in
// local coordinates: x, z and radius.
const solids=[[-.12,.075,.07],[0,.075,.07],[.12,.075,.07],[-.17,.075,.06],[.17,.075,.06],[.292,-.03,.07],[.292,-.12,.05],
  [-.262,-.07,.05],[-.262,-.15,.045],[-.262,.02,.045],[-.29,.19,.055],[.36,-.3,.024],[-.36,-.3,.024],[.36,.3,.03],[-.36,.3,.03],
  [-.29,-.37,.034],[.31,-.36,.034]];
for(let i=0;i<=6;i++)solids.push([-.36+i*.12,.3,.062]);
const c=cos(camp.yaw),s=sin(camp.yaw);
const world=solids.map(([x,z,r])=>[camp.x+x*c+z*s,camp.z-x*s+z*c,r+.022]);
export function tentCollision(field,body){
  if(Math.abs(body.x-camp.x)>.56||Math.abs(body.z-camp.z)>.56)return;
  for(const [x,z,r] of world){
    const dx=body.x-x,dz=body.z-z,d=Math.hypot(dx,dz);
    if(d<r&&d>.0001)field.advance(body,dx*(r/d-1),dz*(r/d-1));
  }
}

// ---- Roadblocks
export function barrier(){
  const b=new Batch(2600),q=b.root,white=paint(0xf4f3ec),red=paint(0xe0432b,0,.08);
  for(const s of sides){
    q.rod(steel,[s*.105,.003,-.045],[s*.105,.128,0],.0036,.0036,8);q.rod(steel,[s*.105,.003,.045],[s*.105,.128,0],.0036,.0036,8);
    q.rod(steel,[s*.105,.03,-.034],[s*.105,.03,.034],.0022,.0022,6);
    for(const e of sides)q.orb(black,s*.105,.004,e*.046,.006,.004,.006,10);
  }
  for(const [y,h] of [[.108,.03],[.062,.024]]){
    q.box(white,0,y,-.0075,.262,h,.005);q.box(white,0,y,.0075,.262,h,.005);
    for(let i=0;i<6;i++)for(const e of sides)q.at(-.108+i*.043,y,e*.0104,0,-.62*e).box(red,0,0,0,.0145,h*1.1,.0008);
  }
  for(const s of sides){
    const l=q.at(s*.105,.132,0);
    l.cyl(plastic,0,.004,0,.0085,.0085,.01,14);l.orb(lit(0xffa21f,2.1),0,.02,0,.0115,.012,.0065,16);l.ring(plastic,0,.02,0,.0118,.0022,true,18);
    l.flare(0,.02,.004,0xffa21f,.22,.8,2);
  }
  lightField([]).illuminate(b.finish());
  b.geometry.attributes.spill.array.fill(38);
  return b;
}
