import {Batch,PI,TAU,sides,random,cos,sin,lit,stone,alloy,timber,paint,black,gold,brass,lamp} from './model.js';
import {stages} from './data.js';
import {rake} from './geography.js';
import {truss} from './production.js';
import {tree,shrubs,rockery} from './vegetation.js';

const railing=alloy(0x908078);
const sand=paint(0x9d744d,24);
const canopy=paint(0x2d2832,4),red=lit(0xff8544,.78);
const flags=paint(0xf3f6ff,14,.46),ribbons=paint(0xffcc7e,15,.19);

// The low walkway, ribbon carriers and satellite platform only appear in the
// concert space. It extends the small island plateau to full audience depth.
export function procession(){
  const batch=new Batch(18000);
  const st=stages[0];
  const p=batch.root.at(st.x,st.y,st.z);
  const q=p.at(-1.109,0,4.296).scale(1.126,.995,1.116);
  q.cyl(black,0,.141,0,.774,.765,.288,30,.485);
  q.cyl(railing,0,.287,0,.777,.778,.017,30,.481);
  q.cyl(lit(0x644eab,.169),0,.302,0,.737,.737,.012,30,.471);
  const rand=random(18413);
  for(let i=0;i<14;i++){
    const a=TAU*i/14+.146;
    const x=.63*cos(a),z=.248*sin(a);
    const k=q.at(x,.307,z,-a*.43-.3);
    const c=lit([0x5146b6,0x3b287e,0x434888,0x3e317a][i%4],.093);
    const s=i%2===0?1:-1;
    const skin=[0xb9745c,0xe29975,0xab7156][i%3];
    for(const f of sides){
      const j=k.at(f*.026,0,f*.014);
      j.rod(c,[f*.01,.009,0],[0,.107,-.013],.011,.019,7);
      j.orb(0x382b5a,f*.01,.013,.007,.013,.009,.019,7);
    }
    k.cyl(c,0,.102,0,.042,.023,.093,9,.734);
    k.cyl(c,0,.151,0,.024,.034,.051,9,.698);
    k.orb(0xefdce1,0,.166,0,.036,.014,.021,9);
    k.cyl(skin,0,.188,0,.009,.008,.02,7);
    k.orb(skin,0,.207,0,.018,.023,.019,9);
    k.orb(0x272233,0,.219,-.004,.019,.016,.019,8);
    const hand=[s*.016,.151,.041],grip=[s*.063,.207,.047];
    for(const [f,w] of [[-s,hand],[s,grip]]){
      const el=[f*.047,.134+(f===s?.042:0),.023];
      k.rod(c,[f*.027,.17,0],el,.012,.009);
      k.rod(skin,el,w,.009,.006);
      k.orb(skin,...w,.009,.012,.009,5);
    }
    const length=rand(.289,.479);
    const b=k.at(...grip,rand(-.654,.66),-s*rand(.283,1.176),rand(-.489,.413));
    b.rod(railing,[0,-.069,0],[0,length+.012,0],.0036,.0026,4,true);
    // Wind opens a triangular standard from the edge nearest the pole.
    b.patch(flags,13,9,(u,v)=>{
      const t=v+(1.-v)*.156*u;
      const w=.286*(1.-t*.926)*u;
      const fold=.023*sin(18.*u+i+t*1.72)+.012*cos(t*7.+u*8.+i);
      return [s*(w+.021*u*sin(6.*t)),length*t+.064*u*(1.-t),u*.039+fold*u,.871+.126*sin(u*12.7+t)];
    });
  }
  q.light(0,.671,.28,0xb9b9ff,1.337,2.15);
  q.light(0,.594,-.327,0x809aff,1.176,1.639);
  for(const [x,z,a,b,seed] of [[-.59,.077,-3.814,1.177,2],[.15,.256,.849,1.17,3],[-.36,.149,-1.343,1.206,5],[.64,0,1.284,-.971,4],[.111,-.204,-2.411,-.63,3]]){
    for(const [mat,layer,size] of [[paint(0x736594,15,.14),0,1],[ribbons,.013,.31]]){
      q.patch(mat,44,4,(u,v)=>{
        const w=(v-.5)*.321*size;
        const wave=.063*sin(15*u+seed)+.017*sin(7*u+u*v);
        return [x+(a-x)*u-.126*v*size,.367+wave+.064*cos(6*u+3*v*size)+layer,z+(b-z)*u+w+.069*sin(7*u)];
      });
    }
  }
  return batch.finish();
}
function range(p){
  const stair=p.at(1.076,0,0);
  const n=15;
  for(let i=0;i<n;i++){
    const z=1.868+.099*i,y=.495*(1-i/n);
    stair.box(stone(0xbc915e),0,y*.5,z,.238,y,.099);
    stair.box(i%3===1?lit(0xffcc77,1.12):lit(0xdfb567,.407),0,y,z,.231,.01,.098);
  }
  stair.box(timber(0x8f6451),0,.028,3.924,.259,.045,1.187);
  for(const s of sides){
    const k=stair.at(s*.137,0,0);
    k.rod(railing,[0,.597,1.838],[0,.149,3.43],.008,.008);
    for(let j=0;j<=10;j++){
      const z=1.839+j*.158;
      const h=.602-j*.045;
      k.rod(railing,[0,0,z],[0,h,z],.009);
      if(j%3===0)k.bulb(0,h,z,0xffbb64,.017,.149);
    }
    for(let j=0;j<3;j++){
      const b=p.at(s*(4.325+j*2.017),0,1.664-.213*j,-.12*s);
      b.box(black,0,.194,0,.881,.388,.339);
      b.box(0x333240,0,.207,.188,.859,.343,.025);
      for(let i=0;i<5;i++){
        b.box(black,i*.173-.344,.21,.214,.154,.312,.033);
        b.rock(railing,i*.173-.344,.193,.232,.014,.015,.019);
        if(i%2===0)b.bulb(i*.173-.344,.474,0,0xff6641,.038,.844,.928,1);
      }
      b.flare(0,.476,0,0xff6c2f,1.395,.83,2);
    }
    for(let j=0;j<4;j++){
      const a=1.89+j*.21;
      const q=p.at(a*s,0,1.82);
      q.light(0,.439,.391,0xff8c52,1.194,.631);
    }
  }
}
export function bowl(){
  const b=new Batch(65536);
  b.concert=true;
  const st=stages[0];
  const p=b.root.at(st.x,st.y,st.z);
  const r=random(4732);
  p.patch(sand,144,111,(u,v)=>{
    const x=(u-.5)*36,z=-6+v*32;
    return [x,.011+rake(x,z),z,.802+.198*r()];
  });
  p.patch(stone(0x714938),81,58,(u,v)=>[(u-.5)*91.,-.09,-27.+v*72,.861+.195*cos(42*u+17*v)]);
  // Cross aisles, narrow barriers and a roving camera above the barrier.
  for(const s of sides){
    const start=s>0?2.139:-4.89,slope=s>0?.339:-.249;
    const xAt=z=>start+z*slope;
    const n=s>0?38:29,width=s>0?.169:.109;
    for(let i=0;i<n;i++){
      const z=1.879+.201*i,x=xAt(z),h=rake(x,z);
      const q=p.at(x,h,z,Math.atan(slope));
      q.box(0x594335,0,.022,0,width*2,.033,.223);
      if(i%6===1||i===0)q.box(lit(0xffb15e,1.249),0,.049,-.087,width*1.981,.014,.024);
      for(const side of sides){
        const a=q.at(side*width,0,0);
        a.rod(railing,[0,.039,0],[0,.173,0],.008,.008,4,true);
        for(const l of [.097,.173])a.rod(railing,[0,l,-.12],[0,l,.12],.005,.005,4,true);
        if(i%8===2)a.bulb(0,.161,0,0xff9741,.015,.218,.634,2);
      }
      if(i%7===0)q.light(0,.221,0,0xff991f,.836,1.381);
    }
    const q=p.at(xAt(5.262),.022,5.262);
    q.box(black,0,.219,0,.279,.438,.447);
    q.rod(black,[0,.506,.023],[.79*s,.289,1.741],.029,.019);
    q.rod(railing,[0,.589,.023],[.79*s,.289,1.741],.009);
    q.rod(black,[0,.328,0],[0,.623,0],.021);
    q.box(black,0,.527,0,.222,.13,.257);
    q.box(black,.781*s,.229,1.736,.127,.289,.168);
    q.bulb(.79*s,.209,1.837,0xef5b42,.011,.136);
    // Service stairs and portable scaffold decks beyond the audience.
    for(let i=0;i<7;i++){
      const k=p.at((9.358+.171*sin(i*1.91))*s,.569,10.807+i*.967,-s*PI*.5);
      k.box(black,0,.2,0,.92,.38,1.44);
      for(const side of sides){
        k.rod(railing,[side*.44,0,-.63],[side*.44,.617,-.63],.013);
        k.rod(railing,[side*.441,.619,-.646],[0,.619,-.646],.009);
      }
      k.box(0x3a3342,0,.46,-.071,.49,.131,.391);
      k.bulb(0,.547,-.214,i%2?0x64baff:0xff9234,.017,.44);
    }
  }
  p.box(black,0,-.374,0,23,.72,3.4);
  range(p);
  for(const s of sides){
    for(let j=0;j<21;j++){
      const x=(8.57+r(-.35,1.39))*s,z=2.061-j*.431;
      tree(p,x,0,z,r(1.23,3.16),r);
      rockery(p,x*.971,.236,z,r(.43,1.082),r);
    }
    const rig=p.at(8.616*s,0,1.306);
    truss(rig,3.493,.171,17);
    rig.rod(black,[-.26,3.49,0],[.27,3.49,0],.076);
    for(let j=0;j<6;j++){
      const x=(j-2.5)*.092;
      rig.bulb(x,3.486,.062,j%2?0x55c7ff:0xffba39,.021,.504,.81,2);
    }
    for(let j=0;j<14;j++){
      const y=1.543+cos(j*1.327)*.411;
      const k=p.at((8.687+.231*j)*s,0,j*.783+1.972);
      k.box(canopy,0,.69,0,.76,1.366,.81);
      k.box(black,0,1.48,0,1.32,.237,1.82);
      k.bulb(-.538*s,1.381,.384,0xffde91,.027,.439,.78);
      k.rod(railing,[-.459*s,0,0],[-.459*s,1.43,0],.024);
      k.light(-.761*s,1.33,.039,0xffa350,1.679,.644);
    }
  }
  return b.finish();
}
