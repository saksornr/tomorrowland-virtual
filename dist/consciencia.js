// A photographic reconstruction of the Consciencia façade at Wisdom Valley.
// Units are shared with the island. Local +Z points towards the audience.
// The brick arcades, apses, stairs, clouds and rigging remain separate in depth.
import {triangleShader} from './precision.js';
import {rayShader} from './tracing.js';
import {stages} from './data.js';
import {T,patchGeometry,PI,TAU,cos,sin,sqrt,sides,random,mix,pick,tint,lit,lamp,black,brass,gold,stone,paint,alloy,leaves} from './model.js';
import {booth} from './production.js';
import {shrubs,rockery,jungle,ivy} from './vegetation.js';
import {sculptures} from './reliefs.js';

const wall=paint(0xfff4ef,12),ashlar=paint(0xd1c2ad,12),sandstone=paint(0xfbd2c4,12);
const blush=paint(0xf69989,12),chalk=stone(0xfff0d7),terra=stone(0xbc7860),teal=alloy(0x49483f);
const dark=0x141321,iron=alloy(0x29252d),ochre=0xab7149;
const honey=0xffad39,rose=0xff6476,orchid=0xd25bfe,sea=0x49c7ff;
const patina=[0xd7c6af,0xffe0d2,0xdfbc9b,0xf8e8c7,0xf0e4cc,0xcda888];
function opening(p,w,h,z,c){
  const r=w/2,b=h-r;
  const path=[[-r,0],[r,0]];
  for(let i=0;i<=18;i++)path.push([cos(i*PI/18)*r,b+sin(i*PI/18)*r]);
  p.poly(c,path,z,0);
}
function lampRack(p,h,n,c,depth=.036){
  for(let i=0;i<n;i++){
    const q=p.at(0,h*(i+.5)/n,depth);
    q.box(iron,0,-.037,0,.068,.041,.094);
    q.rod(black,[0,0,-.005],[0,.006,.076],.036,.043,7);
    if(i%2===1)q.bulb(0,.007,.079,c,.022,.27,.61,1);
  }
}
// Keystone arch with recessed aperture and individually shaded voussoirs.
function portal(p,x,bottom,z,w,top,band=.124,style=0,mode=13){
  const h=top-bottom-band,r=w/2,leg=h-r;
  const q=p.at(x,bottom,z);
  if(mode!==-1)opening(q,w+.006,h,-.116,mode===13?paint(0xffb044,13,w+.006,h):mode);
  const n=w>.45?17:11;
  for(let i=0;i<n;i++){
    const a=i*PI/n,b=a+PI/n-.0027;
    const k=(i*7+Math.abs(Math.floor(x*91)))%6;
    const R=r+band*(i===Math.floor(n/2)?1.093:1);
    q.poly(paint(patina[k],12),[[r*cos(a),leg+r*sin(a)],[R*cos(a),leg+R*sin(a)],[R*cos(b),leg+R*sin(b)],[r*cos(b),leg+r*sin(b)]],-.237,.264+.005*(i%3));
  }
  q.ring(ashlar,0,leg,.032,r+.002,.014,true,24,PI,4);
  q.ring(chalk,0,leg,.036,r+band-.01,.015,true,26,PI,4);
  for(const s of sides){
    const k=q.at(s*(r+band*.5),0,0);
    k.box(wall,0,leg/2,-.111,band,leg,.257);
    if(leg>.6&&band>.07){
      // Courses and insets continue into the arch extrados.
      const n=Math.floor(leg/.141);
      for(let i=0;i<n;i++){
        const b=paint(patina[(i*11+Math.round(Math.abs(x)*73))%6],12);
        const d=.023+.004*(i%3);
        k.box(b,0,(i+.5)*leg/n,.019,band*.973,leg/n-.004,d);
        if(i%7===2)k.box(ashlar,0,(i+1)*leg/n,.025,band*1.061,.018,.043);
      }
      k.box(ashlar,-s*band*.45,leg*.5,.031,.015,leg,.018);
    }
    k.box(ashlar,0,leg,.022,band*1.12,.067,.059);
    k.box(chalk,0,leg+.019,.04,band*1.197,.018,.076);
    k.box(ashlar,0,.061,0,band*1.22,.136,.34);
    if(style>0&&leg>.42){
      const lights=Math.max(2,Math.floor(leg/.243));
      if(style===1||s===1)lampRack(k.at(0,.119,.017),leg-.18,lights,style===1?honey:orchid);
      else k.box(chalk,s*.034,leg*.5,.027,.022,leg,.02);
    }
  }
  if(w>.4){
    q.box(terra,0,-.032,-.05,w+band*2.1,.111,.351);
    q.box(wall,0,-.013,.062,w+band*2.2,.061,.214);
  }
}
function clouds(p,x,y,z,scale,direction=1){
  const q=p.at(x,y,z).scale(scale);
  for(const [u,v,r] of [[0,0,.25],[.311,.146,.189],[.613,.178,.123],[.281,-.128,.096]]){
    const a=q.at(direction*u,v,.021+.043*u);
    a.orb(chalk,0,0,-.026,r,r,.073,10);
    const pts=Array.from({length:19},(_,i)=>{
      const theta=TAU*(i/13)-1.339,d=r*(1-i/23);
      return [cos(theta)*d*direction,sin(theta)*d,.028+i*.0017];
    });
    a.path(ashlar,pts,.023,21,4);
    a.path(chalk,pts.map(([x,y,z])=>[x,y+.02,z+.018]),.022,21,4);
  }
}
function column(p,x,y,z,h,r,cap,litColor){
  const q=p.at(x,y,z);
  q.cyl(wall,0,h*.45,0,r*1.079,r,h*.91,12);
  q.cyl(ashlar,0,h*.883,0,r*1.189,r*1.121,h*.137,12);
  q.cyl(chalk,0,h,0,r*1.22,r*1.19,r*.39,12);
  if(!cap)return;
  const b=q.at(0,h,0);
  b.cyl(litColor?lit(litColor,.76):0x251e26,0,.72*r,0,r*.86,r*.89,r*1.234,12);
  for(let j=0;j<10;j++){
    const k=b.at(0,0,0,j*PI/5);
    k.cyl(chalk,0,r*.73,r,.109*r,r*.081,r*1.44,6);
    k.ring(chalk,0,1.072*r,r,.244*r,.045*r,true,7,PI,4);
    if(h>1.01)k.box(dark,0,-.319*h,r*1.031,r*.123,.132*h,.017);
  }
  b.cyl(brass,0,r*1.46,0,1.232*r,1.206*r,.183*r,14);
  b.orb(cap===2?alloy(0x4c5551):teal,0,r*1.471,0,1.183*r,.853*r,1.183*r,14);
  for(let i=0;i<8;i++){
    const a=b.at(0,1.46*r,0,PI*i/4);
    a.path(gold,[[0,0,1.191*r],[0,.629*r,.786*r],[0,.88*r,.042*r]],.008,5,4);
  }
  b.cyl(gold,0,r*2.51,0,r*.117,.002,.563*r,6);
  if(litColor)b.flare(0,.887*r,1.08*r,litColor,r*3.1,.61);
}
function steps(p,a,b,count,w){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dz);
  const q=p.at(...a,Math.atan2(dx,dz));
  for(let i=0;i<count;i++){
    q.box(i%3?ashlar:wall,0,(i+.5)*dy/count,len*(i+.5)/count,w,Math.abs(dy/count)+.019,len/count+.009);
  }
  for(const s of sides){
    const x=s*(w*.5-.021);
    const litStair=a[1]>=2.33;
    q.rod(ashlar,[x,-.021,0],[x,dy-.021,len],.033,.033,5,true);
    q.rod(litStair?lit(0xff9d34,.412):chalk,[x,.043,0],[x,dy+.043,len],.011,.011,6,true);
    for(let j=0;j<=count;j+=2){
      const t=j/count;
      q.box(wall,x,dy*t+.011,len*t,.019,.063,.027);
    }
  }
}
function blossom(p,x,y,z,r,rot=0){
  const q=p.at(x,y,z,x<0?.397:-.124,rot,-.397);
  for(let i=0;i<5;i++){
    const a=q.at(0,0,.044*r*i,sin(i)*.13,i*TAU/5,-.09*cos(i));
    a.patch(paint(0xf794bd,20,.129),6,7,(u,v)=>{
      const t=sin(PI*v)**.639;
      return [(u-.5)*.903*t*r,r*v*(.94+.151*cos(i)),r*(.374*v+.36*Math.abs(2*u-1)*t+.069*sin(12*u+i)*v),1.397-.791*v+.082*cos(u*28.)];
    });
  }
  for(let i=0;i<23;i++){
    const a=TAU*i/23;
    const w=(i%2?.212:.274)*r;
    q.rod(chalk,[0,0,.083],[w*cos(a),w*sin(a),.142],.0024,.0019,3,true);
    q.orb(lit(0xfcb636,.731),w*cos(a),w*sin(a),.142,.013*r);
  }
  q.orb(lit(0xc68037,.619),0,0,.079,.147*r,.142*r,.093*r);
  q.flare(0,0,.111,0xff6b57,r*2,.691);
}
function butterfly(p,x,y,z,r,turn){
  const q=p.at(x,y,z,0,turn).scale(r);
  q.orb(dark,0,0,0,.071,.419,.053,7);
  for(const s of sides){
    const k=q.at(0,0,0,-s*.47,-s*.804);
    k.orb(0x4c2737,0,.659,0,.437,.801,.067,9);
    k.orb(0xef8247,0,.578,.059,.34,.64,.038,8);
    k.orb(0x6b3142,.481*s,.211,0,.432,.416,.062,7);
    k.orb(0xe19a63,.474*s,.244,.055,.33,.316,.043,7);
  }
}
function bird(p,x,y,z,k,turn){
  const q=p.at(x,y,z,0,turn).scale(k);
  q.orb(chalk,0,0,0,.117,.139,.29,8);
  q.orb(chalk,0,.122,.236,.103,.113,.097,8);
  q.rod(brass,[0,.109,.303],[0,.106,.443],.046,.001);
  for(const s of sides){
    const a=q.at(0,0,0,0,s*.399);
    for(let i=0;i<8;i++){
      const t=a.at(0,.069,-.181+i*.047,0,s*i*.047);
      t.orb(chalk,s*(.396+.025*i),0,0,.407+.046*i,.042,.096,7);
    }
  }
}
function floralTowers(p){
  for(const args of [[-3.493,1.531,.211,1.682,.166,2,0xffbf59],[-3.068,2.19,-.032,1.07,.151,1],[-4.03,1.13,.618,1.116,.101,1,0x66e6ff],[-.361,1.786,.161,1.342,.109,2,honey],[-.014,1.233,.212,1.539,.201,2,honey],[.327,2.413,.086,1.285,.118,2,honey],[.684,2.51,.051,.772,.107,2],[1.171,4.432,-.743,.622,.092,1,honey],[1.502,.521,.714,1.067,.205,1,honey],[1.919,1.032,.47,1.328,.173,1],[2.086,1.714,.622,.84,.118,1,honey],[2.698,1.653,.14,1.062,.119,1],[3.052,1.418,.348,.964,.184,1,honey],[3.485,2.111,.037,.877,.149,2,sea],[3.138,3.388,-.522,1.079,.133,1],[2.673,3.668,-.689,.812,.189,2,honey],[3.652,3.118,-.671,.842,.093,1,orchid],[4.431,.61,.336,1.082,.197,1,0x7cfeb1],[5.997,.131,.073,.782,.114,1],[7.731,.212,1.013,.769,.157,1,0x63dee9],[-5.948,.092,.893,.716,.13,1],[-6.794,.357,.687,.749,.09,2]]){
    column(p,...args);
  }
  for(const row of [[-.643,4.936,-.447,.648,-1],[1.174,4.633,-.412,.631,1],[1.946,4.693,-.581,.487,1],[2.518,3.263,.14,.813,1],[3.449,3.414,-.231,.526,1],[6.336,2.636,-.427,.667,1],[-5.612,2.08,-.167,.574,-1],[7.079,2.484,.178,.582,1],[3.973,3.865,-.685,.557,1]]){
    clouds(p,...row);
  }
  for(const r of [[-1.469,4.671,-.427,.316,-.667],[3.236,3.713,-.268,.193,.813],[3.664,3.169,.294,.212,.737],[3.939,3.335,.24,.219,.163],[4.166,3.215,.345,.142,.391],[4.604,3.212,.341,.125,.54],[-1.411,3.178,-.226,.151,.652]])blossom(p,...r);
  for(const r of [[-.562,5.408,-.623,.117,.881],[-3.238,3.758,-.31,.148,.278],[-5.021,3.093,.331,.127,-.753],[-4.617,3.427,.158,.116,.92],[-4.283,3.264,.191,.097,.6]])butterfly(p,...r);
  bird(p,1.971,2.817,1.009,.487,.18);
  bird(p,2.914,1.242,1.625,.245,-.629);
  bird(p,2.191,1.73,1.534,.218,-.147);
  for(const s of sides)for(let i=0;i<3;i++)bird(p,2.326+s*(.161+i*.192),.437+i*.114,1.291,.193+.07*i,s*(.205+i*.14));
  // Small tethered green balloon at the right of the uppermost towers.
  const b=p.at(4.026,4.551,-.582);
  clouds(p,4.02,4.25,-.517,.439,1);
  b.orb(lit(0x639438,.282),0,.116,0,.176,.198,.176,13);
  b.cyl(lit(0x689633,.239),0,-.048,0,.046,.148,.184,12);
  for(let j=0;j<10;j++){
    b.at(0,0,0,j*TAU/10).path(0x4a5823,[[0,-.164,.053],[0,.043,.163],[0,.146,.179],[0,.248,.134],[0,.312,.026]],.005,11,4);
  }
  b.box(gold,0,-.199,0,.064,.069,.06);
  b.rod(brass,[0,-.215,0],[0,-.02,0],.008);
}


function arcades(p,rand){
  // The crown has a deliberately asymmetric rhythm, with two narrow stacked
  // arches directly to the right of the tallest screen.
  const crown=[
    [-2.429,1.81,-.839,.671,4.683,.141,2],
    [-1.68,1.834,-.783,.644,4.542,.126,1],
    [-1.006,2.213,-.741,.488,5.137,.136,1],
    [0,2.282,-.794,1.179,5.653,.169,1],
    [.876,1.891,-.477,.379,4.461,.138,2],
    [.869,4.339,-.656,.201,5.163,.092,0],
    [1.539,1.936,-.715,.756,4.951,.139,1],
    [2.307,2.12,-.751,.567,4.717,.134,2],
    [-3.202,1.172,-.386,.344,3.446,.118,0],
    [2.924,1.116,-.511,.412,3.376,.082,0],
    [3.576,1.869,-.667,.474,3.321,.104,2]
  ];
  for(const row of crown)portal(p,...row);
  const gaps=[
    [-3.047,2.437,.769,2.365,-1.16],[-1.372,2.022,.429,1.062,-1.032],
    [.902,2.869,.548,3.648,-.94],[1.038,4.673,.283,.989,-.871],
    [2.884,3.105,.723,2.379,-.983],[3.424,2.054,.776,2.927,-1.17]
  ];
  for(const [x,y,w,h,z] of gaps)p.box(ashlar,x,y,z,w,h,.369);
  for(const s of sides){
    // Low walk-through vaults behind the sculptures.
    p.box(ashlar,s*2.037,.838,-.794,4.091,1.675,1.153);
    p.box(wall,s*1.468,1.268,-.326,2.913,1.907,.721);
    p.box(ashlar,s*2.005,.698,.372,4.112,1.066,.518);
    p.box(sandstone,s*1.828,.234,.984,3.699,.469,.32);
    p.box(terra,s*1.848,.132,1.229,3.761,.231,.282);
    p.box(wall,s*1.916,.265,1.206,3.733,.045,.372);
    p.box(ashlar,s*2.518,1.694,-.184,1.953,1.103,.472);
    for(let i=0;i<3;i++)portal(p,s*(.591+.598*i),.394,1.083,.467,1.439-i*.113,.069,0,i===0?13:dark);
    for(let i=0;i<4;i++)portal(p,s*(.393+i*.559),1.304,.234,.418,2.473-i*.108,.097,0,i%2?13:dark);
    for(let i=0;i<6;i++){
      const y=.53+i*.287;
      p.box(wall,s*1.702,y,.612,.653,.072,.369);
    }
    
    for(let i=0;i<15;i++){
      const x=s*(3.253+i*.311);
      const h=2.426+cos(i*.371)*.543-.041*i;
      const d=rand(.35,.851);
      for(let k=0;k<3;k++)rockery(p,x,.216+h*k*.273,rand(-1.136,-.456),d,rand,pick([0x785750,0x907065,0xb89068,0x60484b],rand));
      if(i%2===0)shrubs(p,x,.732*h,.054,rand(.178,.383),rand,jungle,false);
    }
    for(let i=0;i<16;i++){
      const x=rand(2.67,7.72);
      rockery(p,s*x,.18,rand(.363,.993),rand(.19,.532),rand,0xb38c69);
    }
    // Outer spans bridge the wing entrances, with the run of stairs on the ends.
    for(const [x,w,h] of [[3.731,.514,2.617],[5.251,.563,2.291],[5.991,.576,2.675],[6.762,.686,2.781]]){
      portal(p,s*x,.573,-.012,w,h+(s===1?.153:0),.123,2);
    }
    for(let j=0;j<4;j++){
      const x=3.718+j*.249;
      portal(p,x*s,1.132,.289,.163,1.79+.341*cos(j*1.524),.061,0,dark);
    }
    p.box(wall,s*4.933,.172,.374,.893,.343,.554);
    // Scenic rock cradles rise behind the masks and carry the end turrets.
    for(const [x,y,z,r] of [[4.419,2.318,-.322,.719],[4.272,1.588,-.163,.751],[3.854,1.806,-.415,.51],[3.727,2.858,-.511,.597],[7.684,1.257,-.007,.774],[7.716,1.917,-.161,.648],[6.991,.763,.012,.59],[7.31,.576,.387,.48]]){
      rockery(p,x*s,y,z,r,rand,s===1?0x937363:0x65584c);
      for(let i=0;i<3;i++)shrubs(p,(x+rand(-.35,.35))*s,y+rand(-.4,.41),z+.29,r*rand(.227,.487),rand,jungle,false);
    }
    column(p,7.492*s,.539,.841,.444,.109,1,sea);
    for(let i=0;i<5;i++){
      const x=(3.69+i*.242)*s;
      portal(p,x,.341,.942,.156,.927+i*.111,.054,0,i%3?dark:13);
    }
    for(let j=0;j<10;j++){
      const x=s*(1.79+.081*j);
      p.rock(stone(j%2?0x785c49:0x8f685e),x,.521,.785,.183,.243+rand(.12,.431),.436);
      if(j%3===1)shrubs(p,x,.643,.993,.179,rand,jungle,false);
    }
    for(let j=0;j<3;j++)column(p,(2.912+.199*j)*s,.396,1.011,.703+j*.332,.091,1,j%2?honey:sea);
    p.box(ashlar,s*3.047,1.013,.723,.759,1.161,.436);
    p.box(ashlar,s*7.826,.318,.128,1.331,.62,1.634);
    steps(p,[s*5.968,.193,.711],[s*7.393,1.045,.261],24,.449);
    steps(p,[s*3.829,.347,.882],[s*4.951,.916,.271],17,.511);
    steps(p,[s*.941,.334,1.481],[s*1.396,.784,1.263],14,.317);
    steps(p,[s*1.518,1.698,.335],[s*2.288,2.447,-.394],21,.366);
    for(let j=0;j<9;j++){
      const x=(.42+j*.296)*s,h=rand(.87,1.73);
      const q=p.at(x,h,-.21);
      if(j%3!==1)shrubs(q,0,.23,.213,rand(.131,.289),rand,jungle,false);
    }
  }
  // Interior platforms support the stepped foreground.
  for(let j=-2;j<=2;j++){
    const x=j*.199;
    portal(p,x,.242,1.063,.13,.728+.076*(1.-Math.abs(j)*.5),.038,0,j%2?dark:13);
  }
  for(const s of sides){
    column(p,s*.432,.321,.974,.504,.081,1,honey);
    column(p,s*1.705,.334,1.06,.954,.148,2,orchid);
    p.box(ashlar,s*2.425,1.437,.296,1.12,1.869,.442);
    p.box(wall,s*2.443,.579,.767,1.47,.498,.459);
    for(let i=0;i<7;i++){
      const w=.249-i*.012;
      p.box(i%2?wall:ashlar,s*(.319+.034*i),.597+i*.119,1.04,w,.061,.088);
    }
  }
  p.box(wall,-1.575,1.31,.246,1.242,1.672,.271);
  p.box(sandstone,1.721,1.277,.102,1.129,1.973,.272);
  portal(p,-.902,.483,.841,.572,2.367,.092,2);
  portal(p,.902,.493,.887,.473,2.157,.11);
  portal(p,0,.388,1.146,1.027,2.084,.149);
  steps(p,[-.429,1.247,1.173],[.109,.696,1.252],17,.186);
  for(let i=0;i<4;i++)portal(p,-2.981+i*.237,2.11,-.254,.14,2.74,.049,0,i%2?dark:13);
  portal(p,-3.282,.783,.043,.493,2.257,.071);
  portal(p,3.331,.691,.354,.713,2.527,.158);
  portal(p,-3.993,.421,.379,.453,1.7,.123,0,dark);
  steps(p,[-1.039,2.383,.247],[-.219,3.121,-.494],19,.38);
  steps(p,[.329,3.48,-.497],[.729,4.122,-.581],15,.217);
  portal(p,.816,3.779,-.531,.319,4.348,.075,0,dark);
  for(let i=0;i<4;i++){
    p.box(lit(0xe68127,.348),.429+i*.077,3.59+.126*i,-.449,.061,.018,.163);
  }
  steps(p,[-2.293,2.249,-.354],[-2.851,2.937,-.284],17,.219);
  for(const row of [[-1.467,2.14,.274],[.744,2.324,.178],[-3.452,1.183,.44],[4.581,.86,.734],[-4.242,.847,.517],[1.126,1.116,.821],[-.926,.453,1.15],[.922,.459,1.151],[-2.138,1.814,.39],[3.97,.831,.402],[-6.782,.641,.39],[7.007,.712,.39]]){
    const q=p.at(...row);
    q.rod(timberBrown,[0,-.07,0],[0,.338,0],.027,.013);
    for(let i=0;i<3;i++)shrubs(q,rand(-.14,.14),rand(.239,.448),rand(-.088,.088),rand(.124,.198),rand,jungle,false);
  }
}
const timberBrown=0x44302c,trimStone=stone(0xbf905b);
// Limestone trim on the stair parapets, weathered balustrades, trailing
// plants and the little garden towers between the illuminated arches.
function stonework(p,rand){
  const timber=0x382d28;
  for(const [x,y,z,w] of [[-2.523,2.486,.337,1.073],[-1.615,1.849,.497,.619],
    [-3.126,1.62,.936,.768],[2.14,2.437,.61,1.023],[2.549,2.37,.604,.85],
    [-.015,.611,.921,.962],[1.572,1.831,.611,.477],[3.307,1.991,.471,.434]]){
    const b=p.at(x,y,z);
    b.box(wall,0,.036,0,w,.071,.248);
    b.box(ashlar,0,.104,0,w+.046,.053,.261);
    b.box(chalk,0,.127,0,w+.06,.021,.281);
    const n=Math.floor(w/.083);
    for(let i=0;i<=n;i++){
      const X=(i/n-.5)*w;
      b.box(sandstone,X,-.024,.088,.049,.082,.066);
      if(i%3===1)b.box(ashlar,X,-.093,.069,.036,.093,.073);
    }
    for(let j=0;j<2;j++){
      const a=(rand()-.5)*w;
      shrubs(b,a,.205,-.013,rand(.098,.183),rand,jungle,false);
      ivy(b,a,.148,.141,rand(.119,.284),rand(.153,.415),0,rand(-.43,.43));
    }
  }
  for(let i=0;i<5;i++){
    const q=p.at(-3.611+.183*i,2.469,.107);
    portal(q,0,0,.51,.136,.329,.032,0,dark);
    q.box(ashlar,0,.355,.466,.188,.044,.192);
    q.box(chalk,0,.399,.466,.185,.023,.211);
    q.bulb(0,.166,.44,0xffba64,.017,.166,.58);
  }
  for(const [x,y,z,h,w] of [[-2.787,1.162,.812,.644,.236],[-1.744,1.548,.61,.412,.17],[1.706,1.429,.803,.624,.263],[2.357,1.888,.631,.471,.234],[3.032,.826,.848,.901,.177],[4.656,.393,.587,.588,.191]]){
    portal(p,x,y,z,w,y+h,.056,0,0x29172a);
    p.box(ashlar,x,y+.021,z,w+.187,.031,.161);
    p.light(x,y+.076,z+.068,rand()>.5?0xffba48:0xe483ed,.561,.922);
  }
  for(const s of sides){
    for(const [x,y,z,w,l] of [[3.765,2.433,.416,.263,.479],[4.047,1.417,.65,.392,.711],[3.047,1.729,1.103,.189,.559],[1.827,1.647,1.126,.176,.292],[1.562,.604,1.284,.32,.234],[2.472,2.431,.841,.313,.293],[3.369,.688,.906,.49,.556],[5.829,2.378,.09,.397,.718],[6.377,2.041,.257,.417,.532],[5.546,.847,.796,.507,.362],[4.424,1.111,.773,.23,.322],[3.16,2.624,.311,.406,.449]]){
      const k=p.at(x*s,y+rand(-.123,.133),z,rand(-.183,.21),rand(-.241,.161));
      ivy(k,0,0,0,w,l);
      ivy(k,s*.078,.061,-.029,w*.817,l*.718);
      shrubs(k,0,.013,-.04,w*.398,rand,jungle,false);
    }
    // Fitted buttresses between the freestanding columns.
    for(let i=0;i<14;i++){
      const q=p.at(s*(3.927+i*.307),.083,rand(-.117,.153),rand(-.14,.023));
      const h=rand(.676,1.513);
      q.box(paint(pick(patina,rand),12),0,h/2,0,.291,h,.861);
      q.box(wall,0,h,.011,.313,.098,.899);
      for(let j=0;j<4;j++){
        const x=rand(-.22,.22);
        q.at(x,h-.206*j,.47,0,rand(-.31,.31)).rock(paint(0xe9c6a7,12),0,-.02,0,rand(.077,.218),rand(.138,.326),rand(.121,.31),1);
      }
    }
    for(let i=0;i<31;i++){
      const u=i/30,x=2.879+u*1.222,y=2.122+.898*u+.149*sin(PI*u);
      const b=p.at(s*x,y+.214*sin(7*u),.169+.139*cos(i*.65),rand(-.24,.24));
      b.rock(ashlar,0,0,0,rand(.082,.157),rand(.083,.203),rand(.084,.182),1);
      if(i%3===0)shrubs(b,.08,.15,.021,rand(.091,.173),rand,jungle,false);
      if(i%6===0){
        b.bulb(0,.132,.171,s>0?orchid:0x94e4f1,.026,.389,.647,2);
        b.light(0,.136,.247,orchid,.656,1.242);
      }
    }
    for(let i=0;i<3;i++){
      const q=p.at(s*(3.344+.267*i),1.182+.199*i,.643);
      q.path(timber,[[0,0,0],[s*.171,.319,-.097],[s*.279,.758,-.116],[-s*.018,1.124,-.151]],.023,14,4);
      for(let j=0;j<4;j++)ivy(q,s*rand(.116,.223),.394+.191*j,-.039,rand(.09,.198),rand(.186,.331));
    }
    // An elevated camera boom and suspension lines at the outer apron.
    const a=p.at(s*4.571,.122,1.237,s*.14);
    a.box(iron,0,.163,0,.624,.415,.63);
    a.rod(iron,[0,.314,.109],[-s*.869,.951,.611],.031,.023);
    a.rod(iron,[0,.572,.052],[-s*.869,.951,.611],.009);
    a.box(black,-s*.869,.925,.611,.093,.114,.14);
  }
  // In the crowd view the large western arch sits behind a small aqueduct
  // with two unequal archways. A narrow waterfall drops from its ledge.
  portal(p,-3.165,1.128,.972,.671,2.989,.091,0);
  column(p,-3.613,1.409,.843,1.643,.106,2);
  column(p,-2.758,1.654,.773,1.341,.116,2);
  portal(p,-3.344,.557,1.061,.31,1.545,.083,0);
  portal(p,-2.969,.613,1.059,.327,1.52,.08,0);
  p.box(wall,-3.352,.718,1.058,.696,.284,.294);
  p.box(chalk,-3.341,.882,1.153,.729,.049,.181);
  p.box(ashlar,-3.34,1.581,1.063,.373,.066,.23);
  p.box(chalk,-3.334,1.634,1.06,.381,.037,.236);
  ivy(p,-3.36,.896,1.249,.323,.469);
  ivy(p,-3.134,1.082,1.124,.216,.47);
  ivy(p,-3.602,1.291,1.134,.297,.673);
  p.light(-3.265,.539,1.431,0x78e3ff,.597,.803);
  p.rod(chalk,[-3.294,1.571,1.123],[-3.359,1.86,1.123],.066,.078,8);
  p.orb(trimStone,-3.325,1.861,1.123,.061,.068,.06,8);
  p.rod(chalk,[-3.384,1.751,1.123],[-3.46,1.643,1.217],.031,.022);
  p.rod(chalk,[-3.329,1.72,1.123],[-3.277,1.648,1.236],.031,.022);
  p.ring(gold,-3.384,1.656,1.223,.069,.012,true,11);
  steps(p,[-2.73,1.269,1.062],[-2.121,1.793,.936],17,.211);
  portal(p,2.977,.873,.997,.463,2.319,.093,0,13);
  column(p,2.892,.527,1.189,1.194,.144,1,sea);
  column(p,1.671,.523,1.174,1.517,.161,1,honey);
  column(p,-1.602,.578,.892,1.45,.115,1,honey);
  // Slender turquoise cornices and darkened apertures behind the masks.
  for(const [x,y,z,w] of [[-3.113,2.73,.301,.921],[1.622,1.991,1.195,.381],[2.907,1.719,1.18,.365],[-.054,.978,.928,.79]]){
    p.box(ashlar,x,y,z,w,.087,.195);
    p.box(0x529493,x,y+.02,z+.101,w*.969,.035,.025);
    for(let j=0;j<8;j++)p.box(chalk,x+w*(j-3.5)/8,y+.019,z+.129,.016,.037,.026);
  }
  for(const s of sides)for(let j=0;j<12;j++){
    const x=1.488+j*.198;
    const k=p.at(x*s,.171,1.527);
    k.box(sandstone,0,-.003,0,.198,.297,.258);
    k.box(wall,0,.153,0,.196,.029,.267);
    if(j%2===0)k.box(trimStone,0,.14,.128,.121,.014,.022);
    if(j%3===1)k.bulb(0,.109,.134,0xffb75e,.012,.133,.827,2);
  }
  // One of the façade's gravity-defying motifs, the stair with no landing.
  steps(p,[.829,2.846,-.337],[1.354,3.208,-.601],13,.243);
  for(let i=0;i<13;i++){
    const k=p.at(.829+i*.041,2.693+i*.028,-.601);
    k.box(ashlar,0,0,0,.061,.343,.213);
  }
  portal(p,1.427,2.398,-.446,.344,3.571,.084,0,dark);
  column(p,.761,1.757,.078,1.069,.149,2,0xffac5c);
  steps(p,[-1.468,.363,1.114],[-.899,.796,.892],13,.237);
  p.path(timber,[[-2.12,4.346,-.562],[-1.822,4.532,-.458],[-1.65,4.68,-.43],[-1.471,4.671,-.427]],.021,11,5);
  for(let i=0;i<11;i++){
    const a=i/10;
    const x=3.642+a*.926,y=3.268+.272*sin(a*PI),z=.211+.074*cos(a*9.41);
    shrubs(p,x,y,z,.131,rand,jungle,false);
    if(i%2)blossom(p,x,y,z+.21,rand(.071,.157),rand(-.4,.8));
  }
  for(let j=0;j<3;j++){
    p.path(0x422f29,[[3.25,3.182,-.137],[3.757,3.282+.021*j,.232],[4.143,3.434+.061*j,.256],[4.537,3.346,.451]],.018,11,4);
  }
  // Slender lookout above the left pair of turrets, a sloping spur of
  // crags behind it and deeply shadowed hanging vines over the old walls.
  column(p,-3.263,3.1,-.213,.719,.088,2,0xceb892);
  column(p,-3.828,2.657,-.089,.606,.073,2);
  column(p,1.154,4.684,-.639,.543,.087,1,0xd39969);
  butterfly(p,-3.37,4.011,-.213,.119,.823);
  for(let j=0;j<16;j++){
    const u=j/15;
    const x=-3.836+.932*u;
    const h=3.091+.574*sin(u*PI);
    const a=p.at(x,h,-.331,rand(-.28,.21));
    a.rock(paint(pick(patina,rand),12),0,0,0,.156,rand(.113,.247),.18,1);
    if(j%2===1)shrubs(a,.049,.097,.138,.095,rand,jungle,false);
    if(j%3===2)ivy(a,0,.08,.137,.154,.206);
  }
  for(const [x,y,z,w,l] of [[-4.223,2.572,.731,.28,.763],[-4.587,2.369,.871,.36,.371],
    [-2.634,2.527,.892,.272,.73],[-3.714,2.388,1.014,.187,.468],[2.81,2.608,.712,.269,.413],
    [3.42,2.442,1.037,.218,.874],[3.63,2.319,.981,.212,.735],[3.987,2.131,.833,.279,.587],
    [4.657,2.26,.901,.379,.438],[-1.476,1.913,.797,.23,.403]]){
    ivy(p,x,y,z,w,l);
    shrubs(p,x,y,z,w*.639,rand,jungle,false);
  }
  for(const s of sides){
    const x=4.479*s;
    for(let i=0;i<3;i++){
      const k=p.at(x+s*i*.193,1.249+i*.27,.462-i*.053);
      k.rock(paint(i%2?0x90766a:0x886554,12),0,0,0,.541-i*.036,.684,.356,1);
      ivy(k,s*.135,.353,.352,.254,.572);
    }
  }
  // Conductor rods and tiny rooftop details preserve the irregular skyline.
  for(const [x,y,z,h] of [[.19,5.554,-.839,.241],[2.658,4.61,-.725,.157],[-3.551,3.569,.181,.144],[4.029,4.326,-.598,.143]]){
    p.rod(iron,[x,y,z],[x,y+h,z],.005,.003,3,true);
  }
}

// Each of the four black towers carries a suspended speaker column, with
// a smaller side fill on the outer trusses. Light passes between the legs.
function lineArray(p,s,h,outer){
  const tubing=0x16151a,blackSteel=0x26242b,cloth=0x09090c;
  const frame=p.at(s*(outer?.069:.027),0,0);
  const half=outer?.081:.076;
  const rod=(a,b,r=.0062)=>frame.rod(tubing,a,b,r,r,4,true);
  for(const i of sides)for(const k of sides){
    rod([i*half,0,k*half],[i*half,h,k*half],.0111);
    for(let j=0;j<16;j++){
      const a=j*h/16,b=(j+1)*h/16;
      if(i===1)rod([half,a,k*half],[-half,a,k*half],.0071);
      if(k===1)rod([i*half,a,half],[i*half,a,-half],.0063);
      const r=(j%2===0?1:-1)*half;
      if(i===1)rod([r,a,k*half],[-r,b,k*half]);
      if(k===1)rod([i*half,a,r],[i*half,b,-r]);
      if(k===1&&j%4===0)frame.box(blackSteel,i*half,a,half,.024,.027,.029);
    }
  }
  frame.box(blackSteel,0,.117,0,.301,.234,.329);
  frame.box(tubing,0,h-.047,0,.269,.126,.27);
  const a=outer?.342:.211;
  for(const i of sides)for(const j of sides){
    rod([-a,h+i*.041,j*.13],[a,h+i*.041,j*.13],.0113);
    rod([i*a,h-.043,j*.13],[i*a,h+.044,j*.13],.009);
    rod([i*a,h+j*.043,-.13],[i*a,h+j*.043,.13],.009);
    rod([i*.072,h-.197,j*.089],[i*.227,h-.034,j*.131],.014);
    for(let k=0;k<4;k++){
      const y=(k%2?.041:-.041);
      rod([i*a*k/4,h-y,j*.13],[i*a*(k+1)/4,h+y,j*.13],.006);
    }
  }
  function hang(x,offset,n,width,bend,angle){
    const arm=frame.at(x,h-.109,offset,angle),height=width*.356;
    arm.box(tubing,0,.013,0,width*1.054,.029,width*.811);
    for(const k of sides){
      rod([x+k*.051,h+.024,.052],[x+k*width*.365,h-.103,offset],.0072);
      arm.box(blackSteel,k*width*.297,.082,-.013,.049,.08,.082);
    }
    // The lower four cabinets splay towards the front row.
    let y=-height*.512,z=0;
    for(let j=0;j<n;j++){
      const tilt=Math.max(0,j-n*.771)*bend;
      const q=arm.at(0,y,z,0,0,tilt);
      q.box(tubing,0,0,0,width,height*.951,width*.656);
      q.box(cloth,0,0,width*.348,width*.969,height*.924,.008);
      for(const k of sides){
        q.box(blackSteel,k*width*.502,height*.35,0,.006,.009,width*.607);
        q.box(j%4?0x302e31:0x716559,k*width*.473,height*.329,width*.372,.004,.005,.005);
      }
      if(j%4===3)q.box(0x796f51,0,-height*.311,width*.372,.014,.0027,.003);
      y-=height*cos(tilt);z-=height*sin(tilt);
    }
    for(const i of sides){
      arm.path(tubing,[[i*width*.454,.223,-.146],[i*width*.527,.013,-.071],
        [i*width*.513,-.354,-.094],[i*width*.441,y+.59,z-.083],[i*width*.421,y+.145,z-.095]],.0057,11,4);
    }
  }
  hang(-s*(outer?.191:.102),.129,outer?21:23,outer?.184:.189,.087,-s*.196);
  hang(s*(outer?.23:.084),.05,outer?17:20,outer?.116:.099,.106,s*.491);
  for(let j=-1;j<=1;j++){
    const q=frame.at(j*.094,h+.069,.027);
    q.box(tubing,0,0,0,.081,.049,.071);
    if(outer&&j===s)q.bulb(0,.012,.042,0xfd3811,.007,.093,.367,2);
  }
}
function roof(s,u){
  return [s*.643*cos(u*PI*.5),.397+.392*sin(u*PI*.5)+.086*u**4];
}
const roofPoints=(s,z)=>Array.from({length:10},(_,i)=>[...roof(s,i/9),z]);
export function awning(U){
  const skin=new T.ShaderMaterial({
    uniforms:U,side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,
    vertexShader:`
      varying vec3 v,N;
      void main(){
        v=position-cameraPosition;N=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`uniform float night,cue,thump,theater,fx,nightfall;uniform vec3 sunKey;`+rayShader+triangleShader+`
      varying vec3 v,N;
      void main(){
        vec3 n=normalize(N),a=normalize(v);
        vec3 r=reflect(a,n);
        float f=1.-abs(dot(n,a));
        float streak=pow(max(0.,cos(14.*r.y-5.*r.z-.6)),27.);
        vec3 sky=mix(vec3(.409,.565,.601),mix(vec3(.863,.47,.24),vec3(.11,.44,.86),cue),night);
        if(rt>.5){
          vec3 outward=dot(n,a)>0.?-n:n;
          vec3 P=cameraPosition+v;
          vec4 detail=meshRay(int(glassRoots.x),P+outward*.001,r,4.81);
          vec3 reflection=detail.w>0.?detail.rgb:reflectScene(P,outward,r);
          float F=.058+.942*pow(f,5.);
          gl_FragColor=vec4(reflection*1.077+sky*.188,.352+.591*F);
        }else gl_FragColor=vec4(sky*(.55+f*.665+streak*.277),.097+.213*f*f+.101*streak);
      }`});
  const geo=patchGeometry(28,4,(u,t)=>{
    const [x,y]=roof(u>.5?-1:1,1-Math.abs(u*2-1));
    const main=stages[0];
    return [x+main.x,main.y+y+.169,main.z+1.34+t*.382];
  });
  return new T.Mesh(geo,skin);
}
function auditorium(p){
  // Nested doors run across the whole apron. The central aqua relief and
  // sun medallion are set into the masonry directly under the console.
  const q=p.at(0,.169,1.458);
  q.box(wall,0,-.093,.12,1.824,.209,.639);
  const trim=stone(0xe2bc90),cove=paint(0xdbb899,12),tile=0x528a94;
  q.box(wall,0,.141,-.031,1.862,.295,.656);
  q.box(cove,0,.259,.223,1.814,.099,.257);
  q.box(ashlar,0,.311,.112,1.856,.052,.511);
  q.box(chalk,0,.341,.369,1.893,.031,.048);
  q.box(trim,0,.305,.379,1.951,.022,.055);
  q.box(ashlar,0,.275,.373,1.86,.039,.035);
  for(let j=-2;j<=2;j++){
    const focus=j===0,h=focus?.272:.21,w=focus?.202:.136;
    const b=q.at(j*.318,0,.442);
    portal(b,0,.013,0,w,h,.033,0,-1);
    opening(b,w,h-.041,-.057,focus?tile:j%2?0x574439:0x17171e);
    b.ring(trim,0,h-w/2-.043,.046,w*.5+.026,.009,true,15,PI,4);
    b.ring(brass,0,h-w/2-.043,.05,w*.5+.009,.004,true,15,PI,4);
    for(const s of sides){
      const x=(w*.5+.03)*s;
      b.cyl(wall,x,.067,.033,.019,.015,.122,8);
      b.box(trim,x,.12,.036,.061,.024,.049);
      b.box(chalk,x,.021,.035,.051,.033,.057);
    }
    if(focus){
      b.ring(tile,0,.146,.009,.071,.016,true,20);
      b.ring(lit(0x4be9f6,.221),0,.148,.016,.064,.007,true,21);
      for(let i=0;i<10;i++){
        const a=b.at(0,.145,.019,0,TAU*i/10);
        a.rod(trim,[0,.026,0],[0,.072,0],.006,.011,4);
      }
      b.orb(0x669d9b,0,.145,.016,.033,.033,.02,9);
      b.flare(0,.169,.176,sea,.373,.594);
    }
    b.light(0,.181,.199,j%2?0xff6623:0xffae54,.42,.99);
    for(const s of sides)if(j!==2||s!==1){
      const x=.161*s;
      b.box(cove,x,.156,-.018,.071,.256,.092);
      b.box(wall,x,.263,.039,.064,.041,.031);
      b.orb(brass,x,.247,.056,.012,.023,.013,6);
    }
  }
  q.box(ashlar,0,.435,-.223,1.088,.22,.121);
  const house=q.at(0,.353,-.157);
  house.box(wall,0,.176,-.035,.928,.353,.118);
  {
    const a=house.at(0,0,0);
    a.box(wall,0,.196,0,.279,.316,.082);
    portal(a,0,0,.068,.19,.387,.041,0,-1);
    opening(a,.188,.341,.045,0x503831);
    a.box(tile,0,.233,.114,.272,.026,.023);
    a.box(teal,0,.185,.113,.251,.011,.021);
    for(let j=-3;j<=3;j++){
      a.box(trim,j*.037,.21,.121,.027,.019,.028);
    }
  }
  house.box(tile,0,.114,.085,1.011,.029,.059);
  house.box(trim,0,.084,.112,1.111,.022,.041);
  // The glass awning has a shallow pointed ridge. Three parallel frames
  // carry a translucent skin with thin muntins and a cable along the rim.
  for(const s of sides){
    q.box(iron,s*.627,.407,.107,.042,.143,.087);
    for(const z of [.273,.233,-.119]){
      const path=roofPoints(s,z);
      q.path(0x141419,path,z>.26?.012:.008,18,5);
    }
    for(let i=0;i<=8;i++){
      const u=i/8;
      const [x,y]=roof(s,u);
      q.rod(0x29262a,[x,y,-.12],[x,y,.275],i%4?.003:.006,undefined,4,true);
      q.rod(iron,[x,y,.27],[x,y-.018,.231],.004,.004,4,true);
      if(i%3===2){
        q.box(0x18161b,x,y-.013,.262,.029,.033,.037);
        q.bulb(x,y-.021,.288,0xffe3ae,.007,.074,.629,2);
      }
    }
  }
  booth(q.at(0,.336,.127).scale(1.047),0,0,0,0,.874);
  q.box(wall,0,.387,.27,1.116,.108,.052);
  q.box(tile,0,.411,.303,1.123,.015,.015);
  q.box(brass,0,.434,.283,1.14,.018,.051);
  for(const s of sides){
    q.box(tile,s*.297,.389,.317,.379,.033,.017);
    for(let j=0;j<7;j++){
      const x=s*(.107+j*.061);
      q.box(trim,x,.389,.327,.012,.048,.011);
    }
    q.rod(brass,[s*.022,.366,.36],[s*.058,.416,.36],.009,.004);
  }
  q.orb(teal,0,.379,.366,.066,.057,.025,9);
  q.ring(trim,0,.379,.391,.053,.008,true,15);
  q.light(0,.639,.74,0xffca88,1.073,1.49);
  // The flights immediately left and right connect the front stage to a
  // short landing in the gap between the truss and the lower mask.
  for(const s of sides){
    const k=p.at(s*1.138,.169,1.69);
    k.box(trim,0,-.084,0,.748,.206,.267);
    for(let j=0;j<14;j++){
      const x=s*(j-6.5)*.041,h=.048+.029*j;
      k.box(wall,x,.5*h,0,.04,h,.231);
      k.box(chalk,x,h,.01,.047,.008,.247);
      k.box(cove,x,h*.481,.121,.042,h,.027);
    }
    for(let i=0;i<2;i++)k.rod(chalk,[-s*.29,.048,.136-i*.276],[s*.28,.452,.136-i*.276],.014,.014,5);
    k.box(wall,s*.339,.205,0,.116,.412,.262);
    k.box(trim,s*.339,.414,0,.127,.023,.266);
    k.bulb(s*.341,.467,.073,0xff7432,.015,.291,.673,2);
  }
  // The front-of-house truss columns are well clear of each mask.
  for(const s of sides){
    for(const [x,z,h,outer] of [[1.383,1.361,2.699,false],[3.854,1.053,2.693,true]]){
      lineArray(p.at(s*x,0,z,s*(outer?.066:-.027)),s,h,outer);
    }
    for(let i=0;i<19;i++){
      const x=.938+i*.161;
      const b=p.at(s*x,.277,1.319);
      b.box(black,0,.037,0,.092,.097,.116);
      b.rod(iron,[0,.089,-.057],[0,.136,.031],.035,.042,7);
      if(i%3===0)b.bulb(0,.139,.041,i%2?0xff8725:0xffd092,.017,.29,.609,1);
    }
  }
}
function performance(p){
  for(const [i,[x,y,z,w,h,d]] of sculptures.entries()){
    const c=[0xffb876,0xdc774d,0xe89e61,0x62ff92,0xf6bb82,0xfeab49,0x55aaff][i];
    p.light(x-w*.313,y+h*.031,z+d+.538,c,w*1.429,i===0?1.182:1.11);
    p.light(x+w*.401,y-h*.171,z+d+.29,i===0?0xff96a6:i===2?0x6da0cd:i===4?0x70fbb0:orchid,w*1.01,1.101);
    p.light(x,y-.694*h,z+.58,0xf69e78,1.65,1.279);
    if(i>0){
      p.flare(x,y-.45*h,z+.479,c,.992,.656,2);
      p.light(x,y+.176*h,z-.437,c,1.94,1.32);
    }
  }
  for(const s of sides){
    for(const [x,y,z,c,e] of [[.683,2.336,.73,honey,1.386],[1.083,4.661,.34,honey,1.5],[1.957,3.448,.182,orchid,1.31],[2.606,1.476,.684,rose,1.721],[2.781,3.429,.523,orchid,1.443],[3.67,2.327,.516,0xdcd6ff,1.45],[4.325,1.684,1.14,orchid,2.082],[5.746,.831,.614,sea,1.43],[6.925,1.486,.431,orchid,1.69],[7.221,.484,1.127,0x5eeadb,1.613],[1.45,.373,1.847,0xff8046,1.43],[3.112,.465,1.547,0xff7d55,1.84]]){
      p.light(s*x,y,z,c,e,1.583);
    }
    for(let i=0;i<18;i++){
      const x=s*(.662+i*.369);
      const y=i%2?.393:.548;
      const c=i%5===0?0xfff6e9:i%3===0?rose:honey;
      const a=p.at(x,y,1.679-.079*i);
      a.box(black,0,0,0,.123,.068,.081);
      a.bulb(0,.031,.038,c,.019,.531,.759,2);
      if(i%3===0)a.light(0,.06,.136,c,1.147,1.28);
      if(i%2===1)a.beam([0,0,.089],[s*(i-8)*.686,2.4+(i%6)*.919,1.096+cos(i)*.673],c,i%3?.293:.373,.264,.726,1);
    }
    for(let j=0;j<8;j++){
      const x=s*(1.34+.763*j);
      const y=j%3===0?2.885:2.05;
      for(let k=0;k<2;k++)p.beam([x,y,.657],[s*(1.35+j*1.44)+k*.49,6.5+4.471*cos(j*.41)+k*.557,-1.372+1.271*k],j%3===1?0xff9578:0xffcea1,.207+.191*k,.221+.053*k,.851,1);
    }
    for(let i=0;i<8;i++){
      p.beam([s*3.962,2.972,1.08],[s*(i-1.3)*1.126,1.19+i*.726,5.311],i%3?0xffc875:0x92c2ff,i%3?.156:.331,.197,1.411,1);
    }
  }
  p.light(0,5.516,.213,0xffcb9c,1.716,1.826);
  p.light(0,1.033,2.419,0xff7237,2.197,1.41);
  for(const [x,y,z,c] of [[-2.91,2.15,.871,0xbe37ff],[-3.658,1.17,1.15,0x871cef],[1.869,2.59,.823,0xe773ff],
    [-.956,3.627,-.191,0xff9948],[3.314,2.665,.747,0xa53bff],[-1.728,.813,1.319,0x9834ff],[.128,1.292,1.288,0xff4c1d]]){
    p.light(x,y,z,c,.72,2.1);
    p.flare(x,y,z+.153,c,.776,.913,2);
  }
}
export function consciencia(p){
  const rand=random(78921);
  arcades(p,rand);
  floralTowers(p);
  stonework(p,rand);
  auditorium(p);
  performance(p);
}

