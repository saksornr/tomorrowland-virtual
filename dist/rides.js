import {T,Batch,PI,TAU,cos,sin,random,black,brass,gold,lamp,lit,alloy,paint,linen,timber,sides} from './model.js';
import {stringLights} from './production.js';

const steel=alloy(0x916357),iron=alloy(0x2a3648),white=lit(0xffdfa3,.518),oak=timber(0x874323);
const center=[11.462,4.816,-8.047];
const r=3.227,twist=-.34;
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
  p.cyl(c,0,-.417,0,.195,.237,.179,10);
  p.cyl(gold,0,-.332,0,.25,.251,.039,10);
  p.cyl(lit(0xffb160,1.131),0,-.223,0,.187,.21,.178,10);
  for(let j=0;j<6;j++)p.at(0,0,0,TAU*j/6).cyl(iron,0,-.233,.19,.015,.015,.196,5);
  p.cyl(c,0,-.096,0,.271,.061,.125,10);
  p.cyl(gold,0,-.011,0,.045,.03,.117,6);
  p.flare(0,-.227,.174,0xff9256,.722,.8);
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
  q.cyl(iron,0,.123,0,.89,.866,.26,14);
  for(let j=0;j<5;j++){
    const R=.723-.079*j;
    q.cyl(j%2?coral:linen,0,.56+j*.629,0,R,R-.078,.638,18);
    for(let k=0;k<4;k++){
      const w=q.at(0,.56+j*.629,0,k*PI/2);
      w.box(j%2?lamp:iron,0,0,R-.024,.112,.243,.054);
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
function sailboat(p,c){
  p.patch(linen,24,3,(u,v)=>[sin(TAU*u)*(.227+.231*v),.034+.36*v,cos(TAU*u)*(1.113+.38*v)]);
  p.cyl(timber(0x9f5734),0,.384,0,.449,.449,.038,24,3.273);
  p.cyl(iron,0,.319,0,.461,.462,.076,24,3.221);
  p.box(linen,0,.531,.427,.489,.271,.79);
  p.box(iron,0,.609,.427,.507,.086,.801);
  p.box(linen,0,.689,.427,.563,.088,.882);
  for(const s of sides)p.box(lamp,s*.253,.607,.436,.016,.047,.637);
  p.rod(iron,[0,.249,-.193],[0,2.988,-.193],.038,.016,7);
  for(const s of sides){
    const q=p.at(0,0,-.192,.15*s);
    q.patch(s>0?lit(0xf9dfbd,.23):lit(c,.21),7,8,(u,v)=>[sin(u*PI)*(1-v)*.254,(s>0?.863:.537)+v*(s>0?2.006:1.919),s*(u*(1-v)*1.189+.045)]);
    q.rod(brass,[0,2.847,0],[0,.389,s*1.287],.007);
  }
  p.bulb(0,2.985,-.19,0xffdc83,.051,.654);
  p.bulb(0,.648,1.22,0xffb97a,.049,.693);
  p.light(.45,.713,.152,0xffbf6d,2.677,1.6);
  p.light(-.539,.677,.131,0xffac69,2.572,1.513);
}
export function movement(make){
  const add=(fn,vessel=false)=>{const b=new Batch(4096);fn(b.root);b.vessel=vessel;return make(b.finish())};
  const carousel=add(wheel);carousel.position.set(...center);
  carousel.rotation.order='YXZ';carousel.rotation.y=twist;
  const cars=[];
  for(let i=0;i<24;i++){
    const a=i*TAU/24;
    const car=add(p=>gondola(p,[0xa93556,0x256294,0xa33d36,0xf7a244][i%4]));
    carousel.add(car);car.position.set(r*cos(a),r*sin(a),0);cars.push(car);
  }
  const animate=[t=>{
    carousel.rotation.z=t*.063;
    for(const car of cars)car.rotation.z=-carousel.rotation.z;
  }];
  for(const [x,y,z,s,c] of [[-18.56,7.054,-8.942,1.143,0xbd253d],[18.51,7.97,-10.946,.854,0x176584],[-23.9,4.354,3.135,.627,0xbd8727]]){
    const b=add(p=>balloon(p,c,true));
    b.position.set(x,y,z);b.scale.setScalar(s);
    animate.push(t=>{b.position.y=y+.22*sin(t*.62+x);b.rotation.y=t*.049;b.position.x=x+.261*sin(t*.26+z)});
  }
  for(const [x,z,a,s,c] of [[-18.921,10.471,.96,.817,0xc55537],[17.021,10.473,-1.198,.787,0x3c6a96],[-21.614,-7.614,.811,.85,0xd08442],[1.585,17.271,-.82,.82,0x8f3832],[11.963,15.185,1.14,.617,0x186775],[21.553,.948,-1.12,.926,0xbd5841],[-10.749,15.449,2.023,.519,0xf7bf63]]){
    const b=add(p=>sailboat(p,c),true);
    b.position.set(x,0,z);b.rotation.y=a;b.scale.setScalar(s);
    animate.push(t=>{b.position.y=.034+.049*cos(t*1.29+z);b.rotation.z=.062*sin(t*1.17+x);b.rotation.x=.029*cos(t*1.517+z)});
  }
  return t=>{for(const step of animate)step(t)};
}

