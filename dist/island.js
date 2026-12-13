import {T,Batch,PI,TAU,sin,cos,sqrt,sides,clamp,tint,mix,random,pick,alloy,black,brass,copper,gold,linen,paint,lit,lamp,stone,timber,paving,leaves} from './model.js';
import {coast,ridge,groveHill,contour,islets} from './geography.js';
import {shrubs,palm,tree,rockery,jade,jungle,pink} from './vegetation.js';
import {stringLights} from './production.js';
import {stages} from './data.js';

const grass=stone(0x618653),rock=stone(0x805845),clay=stone(0xb98054),sand=stone(0xe1b47a);
const cedar=timber(0x824730),ivory=stone(0xf5dbb6),navy=alloy(0x124456),accent=lit(0xffbe65,1.13);
const reefLight=0x00d7ff;
function landform(p,edge,cx,cz,level,bottom,baseScale,turf,rand,beach=false){
  const points=contour(edge,edge.length*6);
  const count=points.length;
  const pos=(i,s,y)=>{
    const [x,z]=points[i%count];
    return [cx+(x-cx)*s,y,cz+(z-cz)*s];
  };
  const sections=beach?[[0,-.28,1.078,sand],[.2,.18,1.036,sand],[.27,.276,1.019,clay],[.58,.672,1.002,rock],[.93,.902,.994,grass],[1,level,.982,turf]]:
    [[0,bottom-.11,baseScale,rock],[.43,mix(bottom,level,.49),1.015,rock],[.93,level-.126,1.011,turf],[1,level,.991,turf]];
  for(let s=1;s<sections.length;s++){
    const [h0,y0,r0]=sections[s-1],[h,y,r,c]=sections[s];
    p.patch(c,count,1,(u,v,i)=>[...pos(i,v?r:r0,v?y:y0),.74+.21*v+.087*sin(173*u)]);
  }
  const r=sections.at(-1)[2];
  p.patch(turf,count,beach?48:24,(u,v,i)=>[...pos(i,r*v,level),rand(.923,1.056)]);
  return points;
}

function trail(p,pts,width,y=1.043,lamps=true,finish=paving(0xcd9469)){
  const path=new T.CatmullRomCurve3(pts.map(([x,z])=>new T.Vector3(x,y,z)));
  const l=path.getLength(),n=Math.ceil(l/.238);
  const xy=(u,w,s,dy=0)=>{
    const a=path.getPoint(u),v=path.getTangent(u);
    return [a.x+v.z*w*s,y+dy,a.z-v.x*w*s];
  };
  for(const [w,h,c] of [[width+.221,0,timber(0x775441)],[width+.118,.006,stone(0xd1a472)],[width,.011,finish]]){
    p.patch(c,n,6,(u,v)=>xy(u,w,v-.5,h),false);
  }
  if(!lamps)return;
  const nL=Math.max(2,Math.floor(l/1.09));
  for(const s of sides){
    for(let i=1;i<=nL;i++){
      const [x,y,z]=xy((i-.5)/nL,width+.08,s*.5);
      if(inAudience(x,z))continue;
      const q=p.at(x,y,z);
      if(i%3===0){
        q.cyl(navy,0,.346,0,.046,.027,.714,6);
        q.cyl(brass,0,.654,0,.104,.07,.081,7);
        q.cyl(lamp,0,.782,0,.083,.061,.179,7);
        q.cyl(brass,0,.912,0,.13,0,.102,7);
        q.flare(0,.791,.045,0xff9736,1.23,.93);
        q.light(0,.701,0,0xff9948,1.91,1.22);
      }else{
        q.cyl(cedar,0,.077,0,.047,.046,.152,6);
        q.bulb(0,.165,0,0xffb050,.044,.593,.78);
        q.light(0,.217,0,0xff8d30,.94,.52);
      }
    }
  }
}
function steps(p,x,y,z,w,h,len,count){
  const q=p.at(x,y,z),dy=h/count,d=len/count;
  for(let i=0;i<count;i++){
    q.box(i%2?ivory:stone(0xe3c092),0,-dy*(i+.531),d*(i+.5),w,dy*1.09,d+.007);
    q.box(accent,0,-dy*(i+.291),d*(i+1)+.006,w,.016,.009);
  }
  for(const s of sides){
    const x=s*w*.5;
    q.rod(brass,[x,.282,0],[x,.282-h,len],.029);
    for(let i=0;i<=count;i+=2){
      const g=q.at(x,-dy*i,d*i);
      g.cyl(ivory,0,.063,0,.067,.055,.415,8);
      g.cyl(brass,0,.252,0,.078,.079,.073,8);
      g.bulb(0,.347,0,0xffcd80,.051,.72,.78);
      g.light(0,.3,0,0xff9c43,1.09,.63);
    }
  }
}
function tent(p,x,y,z,s,c,angle){
  const q=p.at(x,y,z,angle).scale(s);
  const cloth=0xefe4cf;
  q.cyl(cedar,0,.023,0,.786,.786,.061,8);
  q.cyl(timber(0xa66540),0,.224,0,.76,.76,.363,8);
  q.cyl(brass,0,.401,0,.87,.867,.062,8);
  q.cyl(lit(0xffab57,.927),0,.617,0,.575,.567,.379,8);
  q.cyl(lamp,0,.829,0,.868,.877,.056,10);
  q.cyl(cloth,0,.877,0,.991,.986,.083,12);
  for(let j=0;j<12;j++){
    const b=q.at(0,.896,0,j*PI/6);
    b.patch(j%2?cloth:c,2,4,(u,v)=>{
      const r=(1.-v)**1.49*.997+.054;
      return [sin(u*PI/6)*r,v*.821,cos(u*PI/6)*r];
    });
    b.rod(cedar,[0,-.524,.793],[0,0,.802],.024,.024,5);
    b.bulb(0,-.066,.962,0xffd480,.031,.28);
  }
  q.cyl(gold,0,1.801,0,.022,.011,.509,6);
  q.poly(c,[[0,.07],[.52,.141],[0,.269]],0,.009);
  q.bulb(0,1.716,0,0xffc573,.044,.376);
  q.light(0,.61,.732,0xffa44a,1.56*s,.98);
}
function markets(p,rand){
  const camps=[[-15.81,2.76,.754],[-14.57,3.17,.646],[-13.293,3.22,.642],[-12.213,2.74,.557],[-15.917,1.201,.653],[-15.183,6.238,.634],
    [-5.96,9.626,.571],[-4.914,9.104,.639],[-3.874,8.493,.561],
    [3.774,4.362,.552],[4.778,4.011,.566],[5.761,3.753,.616],[6.808,3.313,.551],[7.863,2.91,.564],
    [10.571,6.023,.492],[11.456,6.23,.573],[12.61,6.237,.59],
    [12.31,-3.694,.622],[13.46,-3.42,.619],[14.631,-3.094,.585],[15.611,-2.555,.504],
    [9.84,-4.836,.63],[10.864,-4.489,.532],[9.562,-3.587,.643],
    [-8.194,-.221,.613],[-9.13,.571,.605],[-10.33,1.134,.628],
    [13.847,4.647,.497],[14.86,4.413,.612],[15.942,3.743,.677],
    [-3.65,11.172,.568],[3.41,10.774,.512]];
  for(const [i,[x,z,r]] of camps.entries())tent(p,x,1.02,z,r,[0x994335,0x147775,0xda963e,0xad395d,0x5c4283][i%5],rand(-.38,.37));
  for(const [a,b] of [[[-15,4.7],[-11.737,2.12]],[[2.52,8.847],[4.19,5.391]],[[-2.52,8.867],[-5.121,4.918]],[[8.371,1.918],[9.315,-2.331]],[[-7.642,2.489],[-2.392,3.86]],[[2.305,3.577],[6.951,2.532]],[[11.291,5.819],[16.273,3.082]],[[-16.02,1.217],[-10.78,1.797]]]){
    for(const [x,z] of [a,b]){
      p.cyl(cedar,x,1.786,z,.041,.029,1.571,6);
      p.bulb(x,2.601,z,0xffbb57,.064,.533);
    }
    stringLights(p,[a[0],2.571,a[1]],[b[0],2.571,b[1]],.45,.173,0xffbd63,true);
  }
}
function gateway(p){
  const q=p.at(0,1.02,11.378);
  for(const s of sides){
    const k=q.at(s*1.56,0,0);
    k.cyl(ivory,0,.132,0,.467,.389,.264,12);
    k.cyl(navy,0,.925,0,.363,.264,1.564,12);
    for(let i=0;i<9;i++){
      const e=k.at(0,0,0,TAU*i/9);
      e.rod(accent,[0,.326,.359],[0,1.61,.287],.016);
    }
    for(const h of [.31,1.603,1.934])k.cyl(brass,0,h,0,.426,.41,.107,12);
    k.cyl(lamp,0,1.761,0,.273,.271,.348,10);
    k.flare(0,1.797,.237,0xffb447,1.83,.91);
    k.light(0,1.737,.66,0xffbd64,2.67,1.347);
    k.lathe(alloy(0x206571),[[.496,1.971],[.501,2.014],[.309,2.161],[.173,2.369],[.041,2.707]],14);
    k.ring(accent,0,2.014,0,.492,.031,false);
    k.cyl(gold,0,2.693,0,.067,.009,.446,8);
    k.bulb(0,2.917,0,0xffc960,.054,.627);
    for(let i=0;i<4;i++){
      const h=1.386+i*.103;
      q.path([brass,accent,navy,brass][i],[[0,h+.586,.07],[s*.762,h+.455,0],[s*1.56,h,0]],.058,17,6);
    }
  }
  q.rod(navy,[0,2.013,-.157],[0,2.013,.159],.449,.449,34);
  q.ring(accent,0,2.013,.176,.427,.034);
  q.orb(lamp,0,2.017,.175,.139,.139,.12,14);
  for(let i=0;i<12;i++)q.at(0,2.016,.176,0,i*PI/6).rock(gold,0,.238,0,.051,.124,.04);
  q.flare(0,2.026,.313,0xffbd41,1.63);
  q.light(0,1.322,.478,0xff912d,2.78,1.721);
}
export function jetty(p,x,z,n,angle,width=1.46){
  const q=p.at(x,.327,z,angle);
  for(let i=0;i<n;i++){
    q.box(timber(i%2?0xbd7750:0xa56240),0,0,i*.164,width,.09,.157);
    if(i%6===0)for(const s of sides){
      const k=q.at(s*(width*.5-.039),0,i*.164);
      k.cyl(cedar,0,-.107,0,.057,.061,.836,7);
      k.cyl(lamp,0,.307,0,.061,.063,.076,7);
      k.flare(0,.361,0,0xffc464,.62,.76);
      k.light(0,.27,0,0xff9c3b,1.07,1.128);
      if(i>0)k.path(cedar,[[0,.232,0],[0,.086,-.49],[0,.232,-.984]],.014,6,4);
    }
  }
}
function pool(p,x,z,r,rand){
  const q=p.at(x,1.047,z);
  for(const [radius,y,h,c] of [[1,.036,.101,stone(0xc6ad82)],[.94,.096,.102,stone(0x377581)],[.897,.149,.028,paint(0x23b9d8,9)]]){
    q.cyl(c,0,y,0,r*radius,r*radius,h,42,1.087);
  }
  for(let i=0;i<26;i++){
    const a=i*TAU/26;
    const X=r*cos(a),Z=r*sin(a)*1.087;
    rockery(q,X,.158,Z,rand(.131,.372),rand);
    if(i%3===1)shrubs(q,X,.21,Z,.326,rand);
  }
  q.light(0,.41,0,reefLight,2.39,1.75);
}
function fountain(p){
  const q=p.at(0,1.04,4.291);
  for(const [r,y,h,c] of [[1.66,0,.062,paving(0xe5b281)],[1.281,.037,.083,ivory],[1.097,.135,.137,navy],[1.03,.211,.048,paint(0x29afc6,9)],[.284,.336,.263,ivory],[.42,.497,.11,brass],[.354,.57,.061,navy],[.161,.708,.284,copper]]){
    q.cyl(c,0,y,0,r,r,h,36);
  }
  q.ring(accent,0,.216,0,1.101,.033,false);
  for(let j=0;j<18;j++){
    const a=q.at(0,0,0,TAU*j/18);
    a.path(lit(0x9beeff,.81),[[.21,.59,0],[.426,.833,0],[.72,.69,0],[.938,.249,0]],.012,14,4);
    a.bulb(.906,.253,0,0x4bf5ff,.03,.498);
    if(j%3===0){
      a.rock(gold,.135,.948,0,.091,.269,.13);
      a.light(1.11,.493,0,0xffbc5c,1.53,.662);
    }
  }
  q.orb(lamp,0,1.22,0,.193,.193,.193,15);
  q.flare(0,1.229,.156,0xffb942,2.17);
  q.light(0,1.171,.44,0xffa338,1.882,1.47);
}

function ground(p,rand){
  landform(p,coast,0,0,1.02,-.33,1.06,grass,rand,true);
  landform(p,ridge,0,-6.51,2.4,1.02,1.047,stone(0x8b8158),rand);
  landform(p,groveHill,-12.71,-4.26,1.38,1.02,1.08,grass,rand);
  steps(p,0,2.407,-1.554,3.116,1.37,1.907,12);
  steps(p,-11.52,1.39,-.11,1.96,.35,.696,4);
  steps(p,0,1.057,12.836,1.82,.67,1.169,7);
  for(const s of sides){
    trail(p,[[0,10.28],[s*2.05,8.64],[s*3.42,5.51],[s*5.03,4.52],[s*7.57,3.15],[s*9.33,1.94],[s*9.79,-.704],[s*8.61,-3.69],[s*9.26,-6.74]],1.016,1.036);
    trail(p,[[0,7.92],[s*1.212,6.055],[s*2.046,4.26],[s*1.277,2.329],[0,1.423]],1.11,1.04+s*.001,true);
    trail(p,[[0,1.392],[s*2.25,2.536],[s*4.98,2.824],[s*7.495,2.364],[s*9.691,1.406]],.756,1.037+s*.001,false);
    pool(p,s*5.033,-.67,1.48,rand);
  }
  trail(p,[[0,.207],[0,1.23],[0,2.48]],2.42,1.048,false);
  trail(p,[[0,6.391],[0,8.971],[0,12.849]],1.932,1.032);
  trail(p,[[-16.956,1.524],[-13.21,.758],[-11.61,.473],[-8.58,1.893],[-6.88,3.671],[-5.872,6.41],[-7.383,8.713],[-10.03,9.536],[-13.927,7.87],[-14.326,4.84]],1.018,1.033);
  trail(p,[[2.72,7.172],[4.231,9.334],[7.923,10.457],[10.388,9.373],[11.41,6.932],[11.62,4.249],[13.813,3.773],[17.627,2.131]],.997,1.034);
  trail(p,[[7.654,3.698],[10.811,4.402],[13.018,3.98]],.79,1.045,false);
  // Dance floors extend from each structure into the audience.
  for(const [i,s] of stages.entries()){
    const q=p.at(s.x,s.y+.009,s.z,s.angle),w=i?2.99:5.03,d=i?2.41:3.017;
    q.patch(paving(i?0x69544a:0x856851),82,16,(u,v)=>[cos(TAU*u)*w*v,0,(i?1.56:2.045)+sin(TAU*u)*d*v]);
    for(let k=0;k<30;k++){
      const a=PI*k/29;
      const x=cos(a)*w,z=(i?1.56:2.045)+sin(a)*d;
      if(k%3===0)q.light(x,.273,z,paletteFor(i),1.21,.721);
    }
  }
  jetty(p,0,13.984,23,0,1.764);
  jetty(p,-16.94,1.36,24,-1.38,1.122);jetty(p,17.63,2.248,19,1.28,1.133);
  gateway(p);fountain(p);markets(p,rand);
}
function paletteFor(i){return [0xffba61,0x47ff94,0x62e7ff,0xff5495,0xbb81fe][i]}

function rear(p,rand){
  // Several strata of limestone, moss and rain forest enclose the back lawn.
  for(const [x,z,r,h] of [[-14.29,-8.53,1.65,2.86],[-10.77,-9.36,2.29,3.915],[-8.47,-10.11,1.88,4.617],[-5.94,-11.633,1.795,3.317],[-2.73,-12.682,1.993,3.33],[1.217,-13.2,2.064,3.07],[4.77,-12.031,1.867,4.211],[7.336,-10.848,1.963,4.093],[9.062,-10.274,1.439,2.57],[14.863,-8.903,1.41,2.17]]){
    const q=p.at(x,.832,z);
    for(let i=0;i<10;i++){
      const a=i*2.397,r1=sqrt(i/10)*r;
      const u=r1*cos(a),v=r1*sin(a);
      const height=h*rand(.82,1.19)*(1-.48*i/10);
      const radius=rand(.328,.61)*r;
      q.at(u,0,v,a).scale(radius,.96*height,radius).rock(stone(pick([0x655752,0x786453,0x6f5a4f,0x524948],rand)),0,.092,0,1,1,1,1);
      if(i%2===0){
        shrubs(q,u,height,v,radius*.79,rand);
        tree(q,u,height*.866,v,rand(.87,1.741),rand);
      }
    }
    q.light(0,.821*h,1.555,0x3c9cb6,2.989,1.756);
  }
  for(const s of sides){
    for(let j=0;j<38;j++){
      const u=j/37,x=s*(2.078+u*5.701),z=-1.73-1.71*u*u;
      if(Math.abs(x)>4.047&&Math.abs(x)<5.967)continue;
      const h=rand(.32,.99);
      rockery(p,x,1.59,z+.074,h,rand);
      if(j%2)shrubs(p,x,2.348,z-.271,h*.723,rand);
      if(j%7===1)p.light(x,1.828,z+.52,0x41bfbc,1.61,1.38);
    }
    for(let j=0;j<13;j++){
      const x=rand(6.821,7.38)*s,z=rand(-9.63,-4.31);
      tree(p,x,2.29,z,rand(.78,2.281),rand);
    }
  }
}
const groves=[
  [-15.783,-4.053,1.345,9,2.724],[-10.053,-6.554,.96,7,2.553],[-16.55,-1.512,1.21,5,2.22],
  [14.85,-5.546,1.46,9,2.74],[8.162,-7.479,.711,6,2.421],[11.136,-2.541,1.012,6,1.61],
  [6.95,-2.122,.91,5,1.86],[-7.342,-2.49,.852,6,2.14],[4.327,6.67,.76,5,1.749],[-3.65,6.677,.94,6,1.491],
  [-13.236,6.51,.941,6,1.92,1],[-6.339,5.24,.716,5,2.032,1],[-10.244,4.057,.76,4,1.864,1],
  [11.595,8.307,.773,6,1.737],[8.53,5.399,.776,4,1.687],[-13.238,4.948,.817,4,1.137,1],
  [16.784,.263,1.164,6,1.929],[3.16,9.191,.54,4,1.41],[-3.29,10.148,.46,4,1.567]];
const palms=[[-17.329,-3.8],[-17.148,-.151],[-15.166,5.124],[-14.623,8.082],[-6.042,10.616],[-3.231,7.681],[-2.359,11.449],[2.293,11.237],[10.1,11.18],[15.378,4.927],[16.47,3.747],[17.29,1.31],[16.26,-1.92],[9.84,-.646],[6.902,1.36],[-7.341,.662],[-9.795,2.721],[-14.737,1.311],[-4.198,1.62],[3.053,.807],[8.011,-3.717],[14.42,-6.304],[-14.428,-7.255]];
function planting(p,rand){
  for(const [x,z,r,n,h,f] of groves){
    for(let i=0;i<n;i++){
      const a=2.4*i,w=r*sqrt(i/n);
      tree(p,x+cos(a)*w,.979,z+sin(a)*w,rand(.673,1.13)*h,rand,f?pink:jungle);
    }
    p.light(x,1.411,z+.77,f?0xff5199:0x3dcb82,2.28,1.648);
  }
  for(const [x,z] of palms){
    palm(p,x,.98,z,rand(1.82,3.324),rand);
    p.light(x,1.172,z+.188,0x33b778,1.986,1.219);
  }
  for(let i=0;i<149;i++){
    const x=rand(-16.7,16.5),z=rand(-1.111,10.812);
    if(Math.abs(x)<2.66||Math.abs(x)+z*.51>17.83||inAudience(x,z))continue;
    shrubs(p,x,1.022,z,rand(.142,.46),rand,jungle,false);
  }
}
function inAudience(x,z){
  return stages.some(s=>{
    const X=x-s.x,Z=z-s.z,u=X*cos(s.angle)-Z*sin(s.angle),v=X*sin(s.angle)+Z*cos(s.angle);
    return Math.abs(u)<3.03&&v>-.731&&v<4.527;
  });
}
function shoreline(p,rand){
  for(const [x,z] of contour(coast,342)){
    if(z>9&&Math.abs(x)<1.68||Math.abs(x)>16&&Math.abs(z-1.478)<1.23)continue;
    const r=rand(.19,.731);
    if(rand()<.7)rockery(p,x*1.008,.482,z*1.008,r,rand);
    if(rand()<.89)shrubs(p,x*.955,.985,z*.955,rand(.211,.824),rand,jungle,false);
    if(rand()<.137)p.light(x*.99,1.04,z*.99,rand()>.551?0xffae57:0x27caba,1.862,.755);
    if(rand()<.31)rockery(p,x*1.047,.04,z*1.049,r*.62,rand);
  }
  for(const [x,z,r] of islets){
    p.cyl(sand,x,.04,z,r*1.112,r*.937,.221,16);
    for(let i=0;i<12;i++){
      const a=TAU*i/12;
      const X=x+cos(a)*r*.682,Z=z+sin(a)*r*.689;
      rockery(p,X,.268,Z,r*rand(.247,.529),rand);
      if(i%3===0)shrubs(p,X,.441,Z,r*.413,rand);
    }
    p.rock(grass,x,.143,z,r*.923,.59*r,r*.94,1);
    if(r<1.61&&r>.719)palm(p,x,.479,z,r*1.721,rand);
  }
}
export function landscape(){
  return [ground,rear,shoreline,planting].map((fn,i)=>{
    const b=new Batch(65536);
    b.environment=fn.name;
    fn(b.root,random(928+570*i));
    return b.finish();
  });
}

