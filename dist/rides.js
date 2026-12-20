import {T,Batch,PI,TAU,cos,sin,random,black,brass,gold,lamp,lit,alloy,paint,linen,timber,stone,sides} from './model.js';
import {wheel as wheelSite} from './routes.js';
import {stringLights} from './production.js';
import {floatOnSea} from './swell.js';
import {fleet} from './yacht.js';

const steel=alloy(0x916357),iron=alloy(0x2a3648),white=lit(0xffdfa3,.518),oak=timber(0x874323);
const center=[wheelSite.x,wheelSite.y,wheelSite.z];
const {r,angle:twist}=wheelSite;
// The wheel is a rotating batch, while the gondolas counter-rotate on their own axles.
function wheel(p){
  for(const s of sides){
    const q=p.at(0,0,s*.176);
    for(const [R,t,c] of [[r,.043,gold],[r-.18,.028,lit(0xff9647,1.4)],[r-.334,.024,gold],[r-.926,.018,lit(0xff7f81,1.04)],[.806,.051,gold],[.717,.029,white]]){
      q.ring(c,0,0,0,R,t,true,80,TAU,4);
    }
    for(let i=0;i<24;i++){
      const k=q.at(0,0,0,0,i*PI/12);
      k.rod(i%2?white:brass,[0,0,0],[0,r,0],.022,.013,5,true);
      k.rod(i%2?lit(0xff4963,.94):white,[0,.23,0],[r*.258,r*.965,0],.012,.012,4,true);
      k.rod(brass,[0,r-.332,0],[r*.258,r*.965,0],.023,.023,4,true);
      k.rod(brass,[0,r,0],[0,r,-s*.19],.041);
      if(s>0){
        k.rod(iron,[0,r,0],[0,r,wheelSite.axle-.176],.03,.021,7);
        k.rod(brass,[0,r-.219,0],[0,r,wheelSite.axle-.197],.014,.011,5);
      }
      k.bulb(0,r,s*.04,0xffdc83,.049,.53,.8);
      for(let j=1;j<6;j++){
        const a=j*PI/72;
        k.bulb((r-.023)*sin(a),(r-.023)*cos(a),.019*s,0xff9460,.032,j%2?.28:0,.86);
        if(j%2===0)k.bulb(0,r*j/6,.011*s,0xffdf9e,.02,.25,.56);
      }
    }
    q.rod(iron,[0,0,0],[0,0,s*.276],.55,.519,32);
    q.ring(gold,0,0,s*.298,.49,.051);
    q.ring(lit(0xff8173,1.61),0,0,s*.36,.37,.031);
    q.orb(lamp,0,0,s*.374,.247,.247,.095,12);
    q.flare(0,0,.49*s,0xff9c37,2.11);
  }
}
function gondola(p,c){
  p.cyl(iron,0,-.474,0,.201,.223,.041,16);
  p.cyl(c,0,-.407,0,.221,.241,.108,16,1,true);
  p.cyl(oak,0,-.443,0,.206,.206,.029,16);
  p.ring(gold,0,-.349,0,.237,.013,false,20);
  p.ring(lit(0xffb160,1.14),0,-.383,0,.234,.009,false,20);
  for(const s of sides){
    p.box(iron,0,-.408,s*.127,.284,.087,.091);
    p.box(white,0,-.358,s*.127,.285,.013,.092);
  }
  for(let j=0;j<8;j++){
    const k=p.at(0,0,0,j*TAU/8);
    k.cyl(iron,0,-.226,.23,.007,.007,.263,5);
    k.bulb(0,-.109,.251,0xffaf62,.012,.19,.417);
  }
  p.cyl(c,0,-.062,0,.284,.053,.067,14);
  p.ring(gold,0,-.093,0,.279,.008,false,20);
  p.cyl(gold,0,-.011,0,.045,.03,.104,6);
  p.cyl(lamp,0,-.101,0,.073,.084,.011,10);
  p.flare(0,-.132,.217,0xff9256,.372,.67);
}
function wheelBase(p){
  const q=p.at(...center,twist);
  for(const s of sides)for(const k of sides){
    q.rod(iron,[1.469*s,-3.728,.781*k],[0,0,.376*k],.137,.086,8);
    q.rod(brass,[1.311*s,-3.728,.773*k],[0,0,.37*k],.042);
  }
  q.box(iron,0,-3.724,0,4.997,.159,2.48);
  q.box(white,0,-3.625,0,5.009,.052,2.519);
  q.box(oak,0,-3.559,0,4.9,.093,2.417);
  q.light(0,-3.137,.931,0xff9558,3.1,1.927);
  for(const s of sides)q.light(s*2.6,-1.447,.443,0xff506e,3,1.238);
}
function lightHouse(p){
  const q=p.at(19.57,.711,-6.76);
  const coral=0x9b3635;
  q.cyl(paint(0x776862,12),0,.123,0,.89,.866,.26,28);
  q.cyl(stone(0xc2ad93),0,.249,0,.902,.91,.031,28);
  q.cyl(stone(0x5c5751),0,.028,0,.911,.91,.064,28);
  q.cyl(stone(0x998a7d),0,.276,0,.777,.753,.045,28);
  const frame=paint(0x175057);
  q.box(frame,0,.154,.884,.181,.308,.103);
  for(let i=-3;i<=3;i++)q.box(timber(i%2?0x79432d:0x874d37),i*.022,.145,.939,.021,.281,.009);
  for(const s of sides){
    q.box(stone(0xd8c4a5),s*.109,.157,.91,.037,.326,.079);
    q.box(stone(0xab9983),s*.109,.016,.912,.053,.032,.091);
    q.box(frame,0,.145+s*.076,.949,.143,.017,.008);
    const f=q.at(s*.162,.234,.875);
    f.box(iron,0,0,0,.027,.073,.037);
    f.cyl(lamp,0,0,.028,.016,.019,.047,6);
    f.cyl(frame,0,.033,.028,.026,.006,.021,6);
    f.flare(0,.002,.031,0xffbe54,.33,.73);
    f.light(0,0,.078,0xffb564,.492,.912);
  }
  q.box(stone(0xdbcaae),0,.315,.885,.279,.038,.154);
  q.rod(brass,[.05,.14,.946],[.05,.14,.965],.01);
  q.orb(gold,.05,.14,.969,.009);
  q.rod(iron,[0,.199,.942],[0,.199,.954],.033,.033,16);
  q.rod(lit(0xffbb64,1.),[0,.199,.954],[0,.199,.958],.027,.027,16);
  q.ring(brass,0,.199,.961,.028,.004,true,16);
  for(let j=0;j<5;j++){
    const R=.723-.079*j;
    q.cyl(stone(j%2?coral:linen),0,.56+j*.629,0,R,R-.078,.631,24);
    for(let k=0;k<4;k++){
      const w=q.at(0,.56+j*.629,0,k*PI/2);
      w.box(frame,0,0,R-.024,.122,.254,.067);
      w.box(j%2?lamp:0x394251,0,0,R+.013,.098,.223,.018);
      w.box(frame,0,0,R+.024,.009,.227,.008);
      for(const side of sides){
        w.box(frame,0,.044*side,R+.024,.108,.009,.008);
        w.box(stone(0xaf957d),0,.134*side,R-.001,.161,.022,.112);
      }
    }
  }
  q.cyl(iron,0,3.428,0,.428,.641,.191,18);
  q.cyl(brass,0,3.556,0,.65,.65,.044,18);
  q.ring(iron,0,3.792,0,.599,.019,false,26);
  for(let i=0;i<12;i++){
    const t=q.at(0,0,0,i*TAU/12);
    t.cyl(iron,0,3.674,.6,.018,.015,.257,5);
    t.cyl(iron,0,3.852,.264,.024,.018,.628,5);
  }
  q.cyl(lamp,0,3.839,0,.232,.223,.547,10);
  q.cyl(coral,0,4.312,0,.491,.032,.38,12);
  q.rod(brass,[0,4.382,0],[0,4.834,0],.038,.017);
  q.flare(0,3.87,.239,0xffb448,2.87,.926);
  q.light(0,4.18,.657,0xff9e43,2.517,1.967);
  q.light(0,.99,.92,0xffb751,2.522,1.379);
  q.beam([.222,3.865,0],[9.602,3.176,2.13],0xffdfa6,.629,.213,1.354);
}
export function landmarks(){
  const batch=new Batch(4096);
  wheelBase(batch.root);
  lightHouse(batch.root);
  return batch.finish();
}

function balloon(p,c,ornament){
  const profile=[[.234,-1.233],[.301,-1.086],[.531,-.798],[.829,-.409],[1.004,-.041],[1.051,.315],[.99,.621],[.753,.974],[.358,1.21],[0,1.306]];
  for(let j=0;j<16;j++){
    p.lathe(j%2?lit(0xffd599,.32):lit(c,.35),profile,4,j*PI/8,PI/8+.002);
    const a=p.at(0,0,0,j*PI/8);
    a.path(brass,profile.map(([r,h])=>[0,h,r+.002]),.009,14,3);
    if(ornament&&j%2===0){
      const g=a.at(0,0,0,PI/16);
      g.rock(gold,0,.167,1.042,.156,.357,.038);
      g.rock(lit(0xffb949,.874),0,.176,1.073,.112,.22,.017);
    }
    if(j%2===0)a.bulb(0,-.418,.852,0xffd080,.026,.36,.72);
  }
  for(const [h,r] of [[-1.192,.269],[-.44,.823],[.731,.939]])p.ring(gold,0,h,0,r,.028,false);
  p.cyl(oak,0,-1.883,0,.178,.221,.267,10);
  p.cyl(gold,0,-1.761,0,.226,.234,.028,10);
  for(let i=0;i<6;i++){
    const g=p.at(0,0,0,TAU*i/6);
    g.rod(iron,[0,-1.862,.202],[0,-1.214,.226],.011);
  }
  p.orb(lamp,0,-1.426,0,.092,.199,.092);
  p.flare(0,-1.38,.079,0xff7621,2.245,1.2);
  p.light(0,-1.521,0,0xff5f13,2.282,2.94);
  p.light(.441,.072,.541,0xff8c29,1.684,.984);
}
export const moorings=[
  [-18.921,10.471,.96,.817,0xc55537],[17.021,10.473,-1.198,.787,0x3c6a96],
  [-21.614,-7.614,.811,.85,0xd08442],[1.783,17.14,-.74,.82,0x8f3832],
  [11.963,15.185,1.14,.617,0x186775],[21.553,.948,-1.12,.926,0xbd5841],
  [-10.749,15.449,2.023,.519,0xf7bf63]
];
export function movement(make){
  const add=fn=>{const b=new Batch(4096);fn(b.root);return make(b.finish())};
  const carousel=add(wheel);carousel.position.set(...center);
  carousel.rotation.order='YXZ';carousel.rotation.y=twist;
  const cars=[];
  for(let i=0;i<24;i++){
    const a=i*TAU/24;
    const car=add(p=>gondola(p,[0xa93556,0x256294,0xa33d36,0xf7a244][i%4]));
    carousel.add(car);car.position.set(r*cos(a),r*sin(a),wheelSite.axle);cars.push(car);
  }
  const animate=[(t,rotation)=>{
    carousel.rotation.z=rotation??t*.063;
    for(const car of cars)car.rotation.z=-carousel.rotation.z;
  }];
  for(const [x,y,z,s,c] of [[-18.56,7.054,-8.942,1.143,0xbd253d],[18.51,7.97,-10.946,.854,0x176584],[-23.9,4.354,3.135,.627,0xbd8727]]){
    const b=add(p=>balloon(p,c,true));
    b.position.set(x,y,z);b.scale.setScalar(s);
    animate.push(t=>{b.position.y=y+.22*sin(t*.62+x);b.rotation.y=t*.049;b.position.x=x+.261*sin(t*.26+z)});
  }
  const yacht=fleet();
  for(const [x,z,a,s,c] of moorings){
    const b=make(yacht(c));
    b.position.set(x,0,z);b.rotation.y=a;b.scale.setScalar(s);
    animate.push(t=>{
      const wave=floatOnSea(x,z,t,a,1.36*s,.496*s);
      b.position.y=wave.heave;
      b.rotation.set(.8*wave.pitch,a,.85*wave.roll,'YXZ');
    });
  }
  return (t,rotation)=>{for(const step of animate)step(t,rotation)};
}

