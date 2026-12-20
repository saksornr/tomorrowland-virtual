// The mix position, perimeter lighting and terraces beyond the raked lawn
// complete the concert bowl when the attendee turns around. Their vertices
// are independent of the light bake shared with the stage cameras.
import {Batch,PI,TAU,cos,sin,sides,random,alloy,brass,black,gold,lamp,lit,paint,timber,video} from './model.js';
import {stages} from './data.js';
import {array,stringLights,truss} from './production.js';
import {tree} from './vegetation.js';

const iron=alloy(0x232231),plate=alloy(0x655457),oak=timber(0x663c27);
const trim=lit(0xffb357,1.65),copper=alloy(0xcb7442);
const canvas=paint(0x854036,14),royal=paint(0x264957,14);

function clock(q){
  // Brass astrolabe behind the engineers' platform.
  for(const [r,w,c] of [[.848,.057,brass],[.846,.015,trim],[.693,.013,gold],[.303,.043,copper],[.296,.015,trim]]){
    q.ring(c,0,0,c===trim?.058:0,r,w,true,56);
  }
  for(let j=0;j<48;j++){
    const a=q.at(0,0,0,0,TAU*j/48);
    if(j%4===0){
      a.rock(j%12===0?lamp:gold,0,.504,.006,.073,.21,.033);
      a.rod(gold,[0,.228,0],[0,.959,0],.024,.009);
      a.bulb(0,.965,.008,0xffad56,.023,.334,.97);
    }
    a.box(j%4?brass:lamp,0,.773,.029,.018,j%4?.077:.131,.024);
    if(j%2===0)a.rod(copper,[0,.324,-.053],[.352,.584,-.053],.009);
  }
  q.orb(iron,0,0,0,.284,.284,.091,20);
  q.orb(lamp,0,0,.074,.162,.162,.036,18);
  q.flare(0,0,.149,0xffb640,1.37,.66);
}

function consoleBooth(p){
  for(const y of [.123,.775,1.526]){
    p.box(iron,0,y,0,3.81,.102,1.23);
    p.box(brass,0,y,.63,3.841,.088,.05);
    p.box(trim,0,y+.03,.667,3.87,.015,.029);
    for(let j=-8;j<=8;j++){
      p.rod(plate,[j*.22,y,.636],[(j+.5)*.22,y+.081,.636],.009);
    }
  }
  for(const s of sides){
    for(const z of [-.482,.491])truss(p.at(1.747*s,0,z),1.71,.146,9);
    p.box(oak,1.164*s,.426,.547,.97,.55,.091);
    p.box(video(0xffa241,3),s*1.166,.431,.61,.89,.472,.04);
    for(let j=0;j<8;j++){
      const x=s*(.098+j*.209);
      p.box(black,x,.957,.392,.191,.274,.165);
      p.box(j%3?plate:iron,x,1.099,.457,.15,.111,.029);
      p.bulb(x-.055,1.073,.48,0xff783f,.008,.074,.81);
      p.box(black,x,.594,.421,.173,.084,.033);
      if(j%2){
        const k=p.at(x,.821,.139,s*.187);
        k.cyl(0x242035,0,.195,0,.064,.072,.169,8,.55);
        k.orb(0xcc8964,0,.319,0,.034,.045,.041,9);
        k.orb(0x231827,0,.344,-.006,.039,.029,.044,8);
      }
    }
    p.rod(brass,[1.639*s,1.563,.594],[.482*s,2.29,.594],.045);
    p.rod(trim,[1.639*s,1.589,.633],[.479*s,2.314,.633],.011);
    p.light(s*1.21,1.424,.702,0xffbf78,1.232,1.71);
    p.light(s*.531,.731,.501,0xff8540,1.192,1.04);
  }
  p.box(oak,0,.837,-.598,3.572,1.359,.057);
  p.box(black,0,.315,.479,3.53,.311,.122);
  p.box(royal,0,.45,.589,1.226,.602,.047);
  p.box(canvas,0,1.646,0,3.91,.139,1.259);
  p.rod(iron,[0,1.6,0],[0,2.481,0],.091);
  clock(p.at(0,2.163,.183));
}
function tower(p,s){
  truss(p,2.854,.231,14);
  p.box(black,0,.351,0,.751,.701,.774);
  p.box(iron,0,2.805,0,.762,.072,.618);
  array(p.at(0,2.79,.308),9,.329);
  for(const k of sides){
    p.rod(brass,[k*.397,.293,0],[k*.166,2.79,0],.016);
    p.rod(gold,[k*.249,2.821,.151],[k*.249,3.173,.151],.014);
    p.bulb(k*.249,3.18,.151,0xff7043,.021,.452);
  }
  for(let i=-1;i<=1;i++){
    const f=p.at(.222*i,2.856,0);
    f.cyl(iron,0,.061,0,.081,.069,.122,8);
    f.orb(black,0,.168,0,.081,.111,.09,9);
    f.bulb(0,.227,.078,i===0?0xffffd7:0xffb75b,.045,.73,.952,2);
    f.beam([0,.227,.076],[s*3.6+i*4.46,9.24,6.5],0xffe7b7,.393,.78,1.607,1);
  }
}
function terrace(p,i){
  const c=i%2?canvas:royal;
  p.box(oak,0,.379,0,1.491,.774,.932);
  p.box(iron,0,.814,0,1.583,.088,1.067);
  p.box(trim,0,.83,.539,1.568,.028,.012);
  p.box(brass,0,1.582,0,1.656,.068,1.15);
  p.cyl(c,0,1.764,0,.997,.043,.314,8,.806);
  p.rod(gold,[0,1.89,0],[0,2.14,0],.011);
  p.bulb(0,2.141,0,0xffcd8c,.022,.367,.7);
  for(const s of sides){
    p.rod(iron,[.684*s,.851,.387],[.684*s,1.559,.387],.03);
    p.bulb(.679*s,1.468,.419,0xffbf5a,.024,.466,.92);
    p.box(plate,s*.36,1.039,.412,.696,.038,.031);
    p.box(black,s*.341,.919,.144,.478,.237,.287);
  }
  p.light(0,1.343,.105,i%3?0xff9c35:0xff5571,1.439,1.425);
}
export function backline(){
  const b=new Batch(76000),rand=random(8883);
  const st=stages[0],p=b.root.at(st.x,st.y,st.z);
  consoleBooth(p.at(0,.341,16.357,PI));
  for(const s of sides){
    const anchor=[s*5.246,3.16,14.736];
    tower(p.at(anchor[0],.304,anchor[2],PI+.129*s),s);
    stringLights(p,[s*1.769,2.044,15.885],anchor,.732,.152,0xffaf55,true);
    stringLights(p,anchor,[s*8.942,2.321,10.088],.79,.168,0xffcd74);
    stringLights(p,[s*9.034,2.093,1.621],[s*8.942,2.321,10.088],.733,.177,0xffca83);
    for(let j=0;j<7;j++){
      const x=2.73+j*1.528;
      terrace(p.at(x*s,.482,17.35-.026*x*x,PI+s*.059*x),j);
    }
    for(let j=0;j<6;j++){
      const z=6.49+j*1.561;
      terrace(p.at((j<3?11.07:10.34)*s,j<3?1.317:.664,z,-s*PI*.5),j+3);
    }
    for(let i=0;i<40;i++){
      const a=1.72*i/40,r=rand(13.91,16.95);
      tree(p,s*sin(a)*r,.218,6.+cos(a)*r,rand(2.01,4.43),rand);
    }
  }
  return b.finish();
}
