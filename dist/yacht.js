import {T,Batch,PI,TAU,sides,sin,cos,paint,lit,timber,alloy,linen,rgb} from './model.js';

// The centre of the waterplane is the origin. Leave enough draft for
// the keel to stay immersed when the boat rolls against a short wave.
const steel=alloy(0x9daab1),rubber=0x102330,teak=timber(0x985631);
const rail=alloy(0xbda878),cord=0xe0d7b8;
const paintwork=color=>paint(color,27);
const deck=.259;
function line(u,y){
  const a=TAU*u,h=Math.min(1,(y+.16)/.419);
  const s=sin(a),c=cos(a);
  const w=.079+.299*(1-(1-h)**2.51);
  const l=.752+.72*(1-(1-h)**2.34);
  return [w*s*(1+.261*c),y,l*c];
}
function shell(p){
  // Glossy topsides, a dark stripe at the waterline and a teak cap rail.
  for(const [color,y,h,n] of [
    [paintwork(0x112f3e),-.16,.044,4],[paintwork(0xe4e3d6),.044,.187,3],
    [paintwork(0xbc7732),.187,.196,1],[paintwork(0x112639),.196,.242,1],
    [teak,.242,deck,1]
  ])p.patch(color,40,n,(u,v)=>line(u,y+(h-y)*v));
  p.patch(teak,40,1,(u,v)=>{
    const [x,y,z]=line(u,deck);
    return [x*v,y,z*v];
  },true);
  for(let i=-8;i<=8;i++){
    const x=.041*i;
    let a=-1.44,b=1.44;
    const inside=z=>{
      const u=Math.acos(z/1.472)/TAU;
      return line(u,deck)[0]>Math.abs(x)+.006;
    };
    while(a<0&&!inside(a))a+=.032;
    while(b>0&&!inside(b))b-=.032;
    p.box(0x573321,x,deck+.0004,(a+b)*.5,.0025,.001,b-a);
  }
  // Tensioned lifelines, bow pulpit, cleats and a rub rail.
  for(const s of sides){
    const row=(i,y)=>line(s*i/32,y);
    for(let i=1;i<16;i++){
      const [x,y,z]=row(i,deck);
      const top=i===1||i>=14?.428:.377;
      p.rod(steel,[x,y,z],[x,top,z],.0047,.004,5);
      const [a,,b]=row(i+1,deck);
      const end=i===1?.377:i+1>=14?.428:top;
      const radius=i>=14?.0048:.002;
      p.rod(i>=14?steel:cord,[x,top,z],[a,end,b],radius,radius,4);
      if(i===5||i===12){
        p.box(steel,x*.955,deck+.006,z,.022,.014,.087);
        p.rod(steel,[x*.955,deck+.019,z-.064],[x*.955,deck+.019,z+.064],.005);
      }
    }
    for(const a of [.117,.196,.269,.339,.399]){
      const [x,y,z]=line(a*s,.133);
      const n=sin(a*TAU)*s,d=cos(a*TAU)*.37-.056;
      const at=r=>[x+n*r,y,z+d*r];
      p.rod(steel,at(-.013),at(.011),.035,.035,10);
      p.rod(0x0d2432,at(.011),at(.013),.026,.026,10);
    }
    // A line from each stanchion suspends its fender over the side.
    for(const i of [6,10]){
      const [x,,z]=row(i,deck);
      const X=x+.026*s;
      p.rod(cord,[x,.362,z],[X,.226,z],.002);
      p.orb(rubber,X,.165,z,.03,.078,.03,8);
      p.cyl(linen,X,.179,z,.031,.03,.058,9);
    }
  }
  const [x,,z]=line(1/32,deck);
  p.rod(steel,[-x,.428,z],[x,.428,z],.005);
  p.rod(steel,[0,deck,-1.439],[0,.428,-1.472],.006);
}

function cabin(p){
  const cabinGlass=alloy(0x234254,.061);
  p.box(linen,0,.308,.381,.52,.119,.815);
  p.box(rubber,0,.369,.381,.528,.021,.835);
  p.box(cabinGlass,0,.424,.377,.497,.1,.799);
  p.box(teak,0,.489,.373,.561,.031,.897);
  p.box(linen,0,.513,.373,.562,.025,.889);
  p.box(steel,0,.532,.291,.29,.017,.346);
  p.box(cabinGlass,0,.541,.291,.271,.009,.332);
  for(const s of sides){
    for(let i=0;i<=4;i++){
      const z=-.024+i*.2;
      p.rod(steel,[s*.25,.368,z],[s*.225,.482,z+.025],.011,.01,5);
      if(i<4){
        p.box(lit(0xffc37b,.93),s*.25,.411,z+.099,.003,.054,.164);
        p.box(steel,s*.253,.428,z+.099,.005,.004,.165);
      }
    }
    p.box(lit(0xffd49b,.641),s*.109,.416,.778,.164,.066,.004);
    p.box(teak,s*.256,.301,.963,.107,.081,.377);
    p.box(linen,s*.246,.349,.963,.114,.024,.375);
    p.box(linen,s*.302,.394,.963,.024,.096,.393);
    p.rod(steel,[s*.21,deck,-.117],[s*.21,.354,-.117],.013);
    p.cyl(steel,s*.21,.353,-.117,.021,.025,.036,10);
  }
  // Companionway and the binnacle with a small wheel in the aft cockpit.
  p.box(teak,0,.365,.798,.143,.192,.043);
  for(let j=0;j<3;j++)p.box(rubber,0,.284+.059*j,.821,.13,.007,.012);
  p.cyl(linen,0,.344,1.131,.024,.021,.17,8);
  p.ring(rail,0,.434,1.147,.067,.006,true,20);
  for(let j=0;j<3;j++){
    const a=j*PI/3;
    p.rod(steel,[-.065*sin(a),.434-.065*cos(a),1.147],[.065*sin(a),.434+.065*cos(a),1.147],.003);
  }
  p.box(steel,0,.283,-.845,.212,.047,.249);
  p.box(cabinGlass,0,.311,-.845,.194,.014,.223);
}

function sail(p,main){
  // The foot curves away from the straight boom. Fix both ends and
  // taper the camber and the twist smoothly towards the masthead.
  const height=main?2.775:2.464,foot=main?.752:.421,depth=main?1.213:-1.16;
  const cloth=main?paint(0xffefcf,28):paint(0xffffff,29);
  const sheet=(u,v)=>{
    const span=1-v;
    const draw=sin(u*PI),pull=Math.pow(span,.93);
    const x=span*(.047*u+draw*(.222+.046*v)+.006*sin(PI*11*u)*draw);
    const z=-.193+depth*(.032+u*.968*pull);
    const y=foot+(height-foot)*v+span*(main?-.04:.193)*u+.013*draw*span;
    return [x,y,z];
  };
  p.patch(cloth,12,16,sheet,main);
  for(const edge of [0,1]){
    p.path(cord,Array.from({length:9},(_,i)=>sheet(edge,i/8)),.0042,12,3);
  }
  p.path(cord,Array.from({length:13},(_,i)=>sheet(i/12,0)),.006,14,4);
  p.rod(rail,sheet(1,0),[.05,deck,main?1.331:-1.427],.0053);
  p.rod(steel,sheet(0,1),[0,height+.043,-.193],.004);
  if(main){
    p.rod(steel,[0,.702,-.193],[.053,.667,1.043],.021,.013,7);
    p.rod(steel,[0,.51,-.179],[.011,.681,.279],.008);
  }
}

function sailboat(p){
  shell(p);
  cabin(p);
  p.rod(steel,[0,deck,-.193],[0,2.864,-.193],.027,.013,8);
  p.rod(steel,[-.311,1.633,-.193],[.311,1.633,-.193],.009,.009,5);
  for(const s of sides){
    p.rod(rail,[s*.344,deck,-.124],[s*.311,1.633,-.193],.003);
    p.rod(rail,[s*.311,1.633,-.193],[0,2.851,-.193],.003);
    const [x,,z]=line(s*.413,deck);
    p.cyl(rubber,x,.279,z,.029,.027,.048,7);
    p.bulb(x,.312,z,s<0?0xff6352:0x5affc7,.019,.237,.546);
  }
  sail(p,true);sail(p,false);
  // The stern lantern and masthead light sit on metal brackets.
  p.cyl(steel,0,.383,1.305,.009,.008,.246,7);
  p.cyl(rubber,0,.512,1.305,.027,.027,.037,8);
  p.bulb(0,.544,1.305,0xffbe74,.026,.317,.642);
  p.bulb(0,2.875,-.193,0xffdc9a,.033,.48,.79);
  p.light(.378,.579,.28,0xffbf6d,1.445,1.37);
  p.light(-.378,.578,.43,0xffac69,1.46,1.14);
}

// All seven rigs use the same mould and a different coloured jib. Reuse
// the index, position, normal and surface buffers as well as the ray tree.
export function fleet(){
  const batch=new Batch(9000);
  sailboat(batch.root);
  const {geometry,count,lights,flashes}=batch.finish();
  const {position,normal,surface,pigment}=geometry.attributes;
  const jib=[];
  for(let i=0;i<count;i++)if(surface.getX(i)===29)jib.push(i);
  return color=>{
    const g=new T.BufferGeometry();
    const sailTint=rgb(color);
    const colors=pigment.clone();
    for(const i of jib)colors.setXYZ(i,...sailTint);
    g.setIndex(geometry.index);
    g.setAttribute('position',position);
    g.setAttribute('normal',normal);
    g.setAttribute('surface',surface);
    g.setAttribute('pigment',colors);
    g.boundingSphere=geometry.boundingSphere;
    return {vessel:true,sailTint,count,geometry:g,lights,flashes};
  };
}
