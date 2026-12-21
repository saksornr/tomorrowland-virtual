import {spectacles,flower} from './details.js';
import {T,PI,TAU,clamp,cos,sin,mix,sides,random} from './model.js';
import {Trim,scalp} from './wear.js';
const vec=(...args)=>new T.Vector3(...args);
const smooth=x=>clamp(x)**2*(3-2*clamp(x));

// Follow the measured surface from temple to crown. A second layer of
// locks leaves this surface, each with its own root, width and taper.
function base(b,on,r,style){
  const tied=style===5||style===8;
  const cropped=style===0||style===3||style===1||style===9;
  const parted=style===4||style===6||style===10;
  const curly=style===1||style===7;
  const top=style===1?.008:style===7?.017:cropped?.0031:tied?.0036:.0051;
  const n=b.fine?88:40;
  b.panel(16,n,b.fine?15:7,(u,v,i,j)=>{
    const a=TAU*u;
    const wave=sin(17*a+v*6.1)*cos(7*a-v*9.8);
    const crown=parted?.0095*smooth((v-.42)/.54):0;
    const w=top*(.867+.141*wave+.079*sin(43*a+v*7.))+.0009+crown;
    const height=clamp(v+(1.-v)*(.032*sin(7*a)+.017*sin(a*29.)+.011*sin(a*17.32)));
    const roots=smooth(v*(curly?5.4:4.8));
    const p=on(a,height,j===0?-.0016:mix(w,top+crown,smooth((v-.78)/.22))*(.31+.69*roots));
    return [p,.72+.28*v,u*26,v];
  });
  const count=b.fine?(cropped?77:111):29;
  for(let k=0;k<count;k++){
    const a=TAU*(k+r(0,.77))/count;
    const n=r(.196,.44);
    const bend=tied?Math.sign(sin(a))*r(.16,.73):r(-.28,.31);
    const len=n*r(.771,1.28);
    b.strand(t=>on(a+t*bend,t*len+.004,top*(.263+.992*sin(t*2.1))-.0006),b.fine?6:3,
       b.fine?r(.0014,.0038):.0052,r(.704,.981),r(1,80),on.center);
  }
  if(b.fine){
    for(let k=0;k<152;k++){
      const a=r(-PI,PI),d=r(-.19,.179);
      const edge=r(.0009,.0047)*(style===10?.48:1),f=r(.54,1.19);
      b.strand(t=>{
        const root=style===10?.033*Math.sign(a-.137)*(1.-t):0;
        const p=on(a+t*d+root,t*.171*f,.00029+top*t*.892);
        p.y-=(1.-t)*edge;
        return p;
      },4,r(.00027,.00083),r(.589,.84),r(1,80),on.center);
    }
  }
}

// Swept locks frame the forehead from a parting. The shorter strands
// lift away from the hairline and the longer ones fall past a temple.
function parting(b,on,r,style){
  const short=style===6||style===14;
  const silken=style===10;
  const offset=short?-.317:.134;
  const n=b.fine?77:28;
  for(let i=0;i<n;i++){
    const side=i<(short?.622:.455)*n?1:-1;
    const start=r(.021,.687),base=offset+side*r(.011,.121);
    const arch=r(.004,.012)*(silken?.706:1),fall=silken?r(1.079,1.286):r(.891,1.342);
    const end=silken?r(.096,.163):r(.027,.104),lift=r(.28,.83);
    const loose=r()<.216;
    const width=(loose?.00063:r(.00129,.0037))*(b.fine?1:1.46);
    // Keep a few shorter locks brushing the brow instead of forming an
    // uninterrupted straight line at the front of the scalp.
    const fringe=short&&side>0&&start<.152;
    b.strand(t=>{
      const f=smooth(t*.97);
      const a=mix(base,side*fall,f);
      const rise=sin(PI*t);
      const p=on(a,start*(1.-f)+.019*rise,.001+rise*arch+.0064*f);
      p.y-=f*f*end*(style===14?.26:.71)+rise*(fringe?.017:.0037);
      p.x+=side*(.006*f+.005*rise*lift);
      p.z-=.0124*f+.002*rise;
      if(silken){
        // Carry the parting around the temple rather than crossing the
        // forehead ornament. Break up the straight edge by the ears.
        p.x+=side*.003*sin(PI*t*1.67)*f;
        p.z+=f*(.006*lift-.0033*rise);
      }
      return p;
    },b.fine?14:7,width,r(.74,1.026),r(2,97),on.center);
  }
}

// Small stray hairs break the outline against bright sky and screens.
function flyaways(b,on,r,style){
  if(!b.fine||style===3)return;
  const tied=style===5||style===8,curled=style===1||style===7;
  for(let i=0;i<94;i++){
    const a=r(-PI,PI),h=i<51?r(.0,.156):r(.23,.922);
    const length=tied?r(.173,.63):r(.083,.39);
    const wave=r(0,TAU),curl=r(.0013,.0044);
    const height=(style===7?.013:tied?.0021:.0041)+r(.0018,.0073);
    const turn=tied?.418*Math.sign(a):r(-.571,.183);
    b.strand(t=>{
      const angle=a+t*turn;
      const c=on(angle,h+t*length,.00046+height*sin(t*2.471));
      c.x+=t*curl*sin(wave+t*(curled?7.93:3.01));
      c.z+=t*curl*cos(wave+t*(curled?7.17:3.64));
      c.y-=.0058*t*t+.0024*(1.-t);
      return c;
    },6,r(.00015,.00046),r(.772,1.044),r(1,122),on.center);
  }
}

function tousle(b,on,r,style){
  const sweep=style===0,shag=style===2;
  const count=b.fine?168:56;
  for(let i=0;i<count;i++){
    const a=r(-PI,PI),h=r(.032,.845);
    const fore=.5+.5*cos(a);
    const d=r(.005,.016)*(shag?.87:.67);
    const flip=sin(9*a+h*1.94);
    const width=r(.0023,.0059)*(b.fine?1:1.61);
    const cut=r(.758,1.19);
    b.strand(t=>{
      const bend=sin(t*PI);
      const c=on(a+(sweep?-.836:-.435)*t,h+(shag?-.347:.448)*t,.0013+d*bend);
      c.x+=(sweep?.004:.005*flip)*t*cut;
      c.y+=.004*fore*bend+.0011*t*t;
      c.z-=(shag?.007:.002)*fore*t*cut;
      if(shag)c.y-=.013*t*t*t*fore;
      return c;
    },b.fine?10:5,width,r(.72,1.08),r(1,118),on.center);
  }
}

function curls(b,on,r,style){
  const loose=style===7;
  const count=b.fine?(loose?391:277):(loose?111:78);
  for(let i=0;i<count;i++){
    const a=r(-PI,PI),h=r(.027,.943);
    const edge=smooth((cos(a)-.24)*2.)*(1.-smooth(h*3.));
    const anchor=(.27+.73*smooth(h*5.4))*(loose?.0128:.0057);
    const root=on(a,h,anchor);
    const length=(loose?.0081:.0043)*r(.736,1.209)*(1.-.376*edge);
    const s=r(0,TAU),rate=r(5.73,9.37);
    const dir=root.clone().sub(on.center).normalize();
    // Wind around the local normal. A spiral in one fixed plane turns
    // into a row of spikes when seen in profile.
    const across=vec(cos(a),0,sin(a));
    const vertical=vec().crossVectors(across,dir).normalize();
    const width=r(.00117,.00286)*(b.fine?1:1.67);
    b.strand(t=>{
      const p=root.clone().addScaledVector(dir,-.0011+length*sin(t*PI));
      const phase=s+rate*t,rad=(loose?.0067:.0035)*sin(t*2.52);
      p.addScaledVector(across,rad*cos(phase));
      p.addScaledVector(vertical,rad*sin(phase));
      p.y-=length*t*t*.47;
      return p;
    },b.fine?12:6,width,r(.724,.994),r(1,121),on.center);
  }
}

function fade(b,on,r){
  const n=b.fine?131:55;
  for(let k=0;k<n;k++){
    const a=r(-PI,PI),s=r(.119,.872);
    const h=r(.076,.881),sweep=r(.33,.619);
    const thickness=.003+.0041*s;
    b.strand(t=>{
      const lift=smooth((h+.28*cos(a))/.55);
      const p=on(a-sweep*t,h+t*.23,(.0027+thickness*lift)*(1.+.53*sin(PI*t)));
      p.x-=t*.0031*lift;
      return p;
    },b.fine?7:3,b.fine?.0039:.0067,r(.731,.963),r(2,108),on.center);
  }
}

function fall(b,on,r,short){
  const anchor=on.center.clone();
  const length=short?.132:.274;
  const n=b.fine?181:57;
  // Layered strips follow the parting, wrap around the sides of the
  // skull and hang below the nape. Their last joints lag head turns.
  for(let i=0;i<n;i++){
    const a=mix(.805,TAU-.805,(i+r())/n);
    const side=Math.sign(sin(a));
    const start=r(.736,1.);
    const w=r(.0049,.0097)*(b.fine?1:1.58);
    const lift=r(.006,.015);
    const off=r(0,TAU),d=r(.825,1.067);
    const shoulder=smooth((cos(a)-.122)*2.2);
    const forward=cos(a)>.19;
    const l=(length-.021*shoulder)*d;
    const end=on(a,.094,lift);
    b.strand(t=>{
      const u=t/.364;
      const wind=sin(3*t+off);
      if(u<1.){
        const v=1.-.5*u-.5*u*u;
        const bulge=mix(.003,lift+.0018*wind+.003*v,smooth(2.66*u));
        const p=on(a-side*.292*v,.094+(start-.094)*v,bulge);
        p.x+=.003*side*sin(PI*v);
        return p;
      }
      const v=(t-.364)/.636;
      const p=end.clone();
      const flow=sin(7.122*v+off)+.579*sin(10.*v+6*a);
      p.y-=l*v*(.93+.109*shoulder);
      p.z+=v*(forward?-.016:.031)+.005*flow;
      p.x+=side*(v*.015*smooth(Math.abs(sin(a))*1.842)+.0047*sin(6*v+off));
      // Keep the front edge proud of the cheek at the widest part
      // of the face, including the inside edge of a broad lock.
      const cheek=smooth((.97-p.y)/.038)*(1.-smooth((.888-p.y)/.049));
      if(forward)p.x+=side*cheek*Math.max(0,.048-Math.abs(p.x))*.88;
      // Fall beside the jaw before curling around the shoulder.
      // Short locks end by the collar and stay close to the neck.
      const over=smooth((.864-p.y)/.105);
      if(forward){
        p.z-=over*Math.max(0.,p.z+(short?.079:.097)+.012*sin(5.*a));
      }else{
        p.z+=over*Math.max(0.,.066+.01*cos(8.*a)-p.z);
      }
      if(!short){
        p.x+=.013*v*sin(4.172*a);
        p.z+=v*v*(forward?-.009:.026);
      }
      return p;
    },b.fine?23:12,w,r(.775,1.04),r(1,119),anchor);
  }
}

// A loose side part with a heavier lock brought forward on the right.
// The long, overlapping guides pass over the collarbone and the fitted
// bodice. Weighted tips spread out as they clear the shoulder blades.
function silk(b,on,r,part=.27){
  const count=b.fine?344:116;
  for(let i=0;i<count;i++){
    const k=i/count;
    const side=k<part?1:-1;
    const front=k<.299;
    const u=front?(side===1?k/part:(k-part)/(.299-part)):(k-.299)/.701;
    const a=front?side*(1.07+.56*u):mix(1.38,TAU-1.175,u);
    const tip=front?(side===1?.593:part<.2?.653:.716):.57;
    const fine=r()<.147;
    const width=r(.0055,.0091)*(b.fine?1:1.68)*(fine?.238:1.);
    const start=r(.71,.977),offset=r(.0051,.0119);
    const layer=r(-1,1),radius=r(.957,1.085);
    const end=tip+r(-.029,.051)+.024*cos(2.*PI*u)+.009*layer;
    const phase=r(.0,TAU);
    const root=on(a,.14,offset);
    const locks=[on(a-.139,start,.006),on(a-.117,start*.832,offset+.0034),
      on(a-.094,start*.576,offset+.001),on(a-.067,start*.38,offset),root];
    if(front){
      const x=side===1?.055+.03*u:.048+.009*u;
      const spread=side===1?.007:.0;
      for(const [y,change,z] of [
        [.885,.0,-.032],[.848,.002,-.038],[.818,.002,-.05],
        [.792,.003,-.074],[.757,.007,-.12],[.726,.008,-.142],[.686,.006,-.136],
        [.655,.003,-.121],[.629,-.003,-.104],[.57,spread,-.092]
      ]){
        if(y<end)break;
        const angle=smooth((.916-y)/.117);
        const spill=smooth((.818-y)/.087);
        const X=side*(mix(.051+.009*u,x,angle)+change+.0026*layer);
        const Z=z+.005*layer+spill*(.026*u*u*(side===1?1:0)-.005+.002*cos(phase));
        locks.push(vec(X,y,Z));
      }
      const last=locks.at(-1);
      locks.push(vec(last.x+side*r(-.005,.009),end,last.z+.008+layer*.003));
    }else{
      const sweep=smooth((Math.abs(PI-a)-.73)/1.06);
      const fan=sin(a)*radius;
      for(const [y,w,d,curve] of [[.884,.062,.063,.041],[.85,.071,.066,.02],
        [.83,.077,.077,.009],[.796,.083,.079,.003],[.756,.086,.082,.006],
        [.691,.093,.081,.012],[.631,.095,.089,.009],[.57,.097,.104,.013]]){
        if(y<end)break;
        const flow=sin(24.*y+phase);
        locks.push(vec(fan*w+.003*flow,y,d-sweep*curve+.009*layer+.004*sin(12.*a+17.*y)));
      }
      const last=locks.at(-1);
      locks.push(vec(last.x+.003*layer,end,last.z+.005));
    }
    const rail=new T.CatmullRomCurve3(locks);
    const anchor=on.center.clone();
    if(front)anchor.x=side*.071;
    b.strand(t=>rail.getPoint(t),b.fine?31:19,width,r(.73,.994),r(1,121),anchor);
  }
}

function gather(b,on,r,bun){
  const tie=on(PI,bun?.632:.479,bun?.013:.017);
  const n=b.fine?63:24;
  for(let k=0;k<n;k++){
    const a=k*TAU/n,phi=r(0,TAU),s=r(.829,1.125);
    const start=r(.018,.225),lift=r(.005,.009);
    const angle=a>PI?a-TAU:a;
    b.strand(t=>{
      const sweep=mix(angle,Math.sign(angle||1)*PI,smooth(t));
      const over=Math.max(0,cos(angle))*.46*sin(PI*t);
      const p=on(sweep,mix(start,bun?.632:.479,t)+over,.0014+lift*sin(2.24*t));
      return p.lerp(tie,smooth((t-.771)/.229));
    },b.fine?16:8,b.fine?.00392:.0086,r(.738,1.),r(2,89),on.center);
    b.strand(t=>{
      const p=tie.clone();
      if(bun){
        const d=s*.024*sin(.16+2.839*t);
        p.x+=d*cos(a+t*1.7);p.y+=.59*d+.019*sin(t*5.61+a);
        p.z+=d*sin(a+t*1.7)+.018*t;
      }else{
        p.x+=.018*sin(a)*sin(t*2.71)+.008*cos(8*t+phi);
        p.y+=.011*cos(a)-.272*t*t*s;
        p.z+=.076*t+.015*sin(5.3*t)+.013*cos(a+.62*t);
      }
      return p;
    },b.fine?11:6,b.fine?.007:.012,r(.657,1.024),r(1,121),bun?tie:on.center);
  }
  if(!bun)b.oval(20,tie.x,tie.y-.004,tie.z+.017,.014,.014,.008);
}

function cap(b,on){
  const h=.943,c=on.center.z;
  const n=b.fine?48:18;
  function shell(u,t){
    const a=TAU*u,w=1.-t*t*.52-t**5*.48;
    return vec(.0513*sin(a)*w,h+.0645*t+.0021*cos(a),c-.067*cos(a)*w);
  }
  b.panel(18,n,b.fine?12:6,(u,v)=>[shell(u,v),.728+.272*v]);
  const bill=(x,t)=>vec(.045*x*(1.+.037*t),.947-.007*x*x-t*.005,c-.04-t*.091*(1.-.265*x*x));
  b.panel(18,b.fine?24:10,4,(u,v)=>[bill(u*2-1,v),.89,u,1.25+v],true);
  const edge=Array.from({length:21},(_,i)=>bill(i*.1-1,1.));
  b.cord(18,edge,.0018,.994);
  b.oval(22,0,1.007,c,.004,.0024,.004);
  b.oval(20,0,.961,c-.0649,.011,.011,.0011);
  if(!b.fine)return;
  b.cord(26,Array.from({length:31},(_,i)=>bill(i/15-1,.951).add(vec(0,.00053,0))),.00036);
  for(let i=0;i<6;i++){
    b.cord(22,Array.from({length:10},(_,j)=>shell(i/6,j/9)),.00056,.81);
    const p=shell((i+.5)/6,.641);
    b.oval(19,p.x,p.y,p.z,.00156,.00171,.0017);
  }
}

function jewelry(b,on,person,shades){
  const [x,y,z]=person.joints.eye,center=on.center.z;
  for(const side of sides){
    const [dx,dy,dz]=person.joints.ear,ax=side*dx;
    if(person.female){
      const hoop=.0068;
      const ring=Array.from({length:17},(_,i)=>vec(ax+.0017*side*cos(i*PI/8),
        dy-hoop+hoop*sin(i*PI/8),dz+hoop*cos(i*PI/8)));
      b.cord(19,ring,.00082);
    }
    b.oval(19,ax,dy,dz,.0021,.0018,.0022);
    if(!shades)continue;
    const lens=(a,r=1)=>vec(side*.0199+.0161*r*cos(a),y+.012*r*sin(a)-.0012,
        z-.018+.0046*side*r*cos(a)-.0025*(1.-r*r));
    b.panel(21,20,3,(u,v)=>[lens(TAU*u,v),1,v*cos(TAU*u),v*sin(TAU*u)],true);
    b.cord(22,Array.from({length:23},(_,i)=>lens(TAU*i/22)),.00132);
    b.cord(19,[lens(side>0?0:PI),vec(.0457*side,y+.002,z-.007),vec(.0476*side,y+.002,center-.009),
      vec(.0466*side,y-.006,center+.009)],.0017);
  }
  if(shades)b.cord(22,[vec(-.005,y+.002,z-.02),vec(0,y+.003,z-.021),vec(.005,y+.002,z-.02)],.00153);
}

function circlet(b,person){
  // A pair of independently draped strands, joined at the temples.
  // The central stone sits on bare forehead below the parting.
  const n=b.fine?36:19;
  const jewel=(p,r,h=r)=>b.oval(42,p.x,p.y,p.z,r,h,r*.87,.978,b.fine?8:5);
  for(const side of sides){
    const band=(u,l)=>{
      const a=u*1.67;
      const s=sin(a);
      const x=.0471*s;
      const edge=Math.pow(Math.max(0,1.-s**2.39),.43);
      const dip=sin(u*PI);
      const y=.9507+.011*u-(l?.0094:.0029)*dip;
      const z=-.0141-.05857*edge-.0019*dip+.00051*l;
      return vec(side*x,y,z);
    };
    for(let l=0;l<2;l++){
      const chain=Array.from({length:n+1},(_,i)=>band(i/n,l));
      b.cord(41,chain,l?.00048:.00071,.98);
      for(let i=2;i<n;i+=b.fine?2:3){
        const p=chain[i].clone();
        p.z-=.00028;
        const r=(i%8===0?.00137:.00086)*(b.fine?1:1.43);
        jewel(p,r,r*1.09);
      }
    }
    for(let k=0;k<3;k++){
      const p=band(.493,.0).add(vec(side*.0028*(k-1),.001*sin(k*1.8),-.00091));
      jewel(p,.00171,.00216);
    }
    const [x,y,z]=person.joints.ear;
    const ear=vec(x*side,y,z-.0024);
    const point=ear.clone().add(vec(side*.001,-.019,-.001));
    b.cord(41,[ear,point],.00068);
    jewel(ear,.00241);
    jewel(point,.00283,.00514);
    for(let i=1;i<4;i++)jewel(ear.clone().lerp(point,i/4),.00155);
  }
  const base=vec(0,.95025,-.07338);
  b.oval(41,base.x,base.y,base.z,.00443,.0045,.00128);
  for(let i=0;i<8;i++){
    const a=i*PI/4;
    jewel(base.clone().add(vec(.00324*sin(a),.00328*cos(a),-.00082)),.00106);
  }
  // The heirloom she points out in conversation, set inside a rosette.
  b.oval(47,base.x,base.y,base.z-.0011,.0028,.0028,.0026,.978,b.fine?10:6);
  b.cord(41,[base,base.clone().add(vec(0,-.007,0))],.00049);
  jewel(base.clone().add(vec(0,-.00755,-.00023)),.00192,.00322);
}

// A short crop is measured from the same head as the animated face.
// The temple fades to the scalp before the longer waves on the crown.
// Raise the corners at the brow to keep the edge level in profile.
function crop(b,on){
  const n=b.fine?126:56,m=b.fine?29:13;
  const flow=b.flow=[];
  b.panel(16,n,m,(u,v)=>{
    const a=u*TAU;
    const t=Math.abs(Math.atan2(sin(a),cos(a)));
    const brow=smooth((.935-t)/.261);
    const h=brow*(.055-.06*sin(4.96*t))+.026+.0027*cos(49*a);
    const along=v+h*(1-v);
    // The short waves are brushed down from the crown. Sample their
    // tangent on the measured head, including the turn at each temple.
    const brush=on(a+.012,along-.021).sub(on(a-.012,along+.021)).normalize();
    flow.push(Math.round(brush.x*127),Math.round(brush.y*127),Math.round(brush.z*127));
    const fade=smooth((along-.027)*4.19);
    const wave=cos(34.*along+.37*sin(4*a));
    const depth=(.00063+.00169*fade+.000191*wave)*smooth(v*12.7);
    return [on(a,along,depth-.00078*(1.-smooth(v*19.))),.85+.15*fade,u,along];
  });
}

export function groom(person,style,lod,shades){
  const id=style*4+lod*2+Number(shades);
  const cache=person.grooms??=new Map();
  if(cache.has(id))return cache.get(id);
  const on=scalp(person),b=new Trim(lod===0);
  const rand=random(3714+style*97);
  if(style===11){
    crop(b,on);
    const hair=b.finish();
    cache.set(id,hair);
    return hair;
  }
  base(b,on,rand,style===14?2:style>=12?10:style);
  switch(style){
    case 0:case 2:tousle(b,on,rand,style);break;
    case 1:case 7:curls(b,on,rand,style);break;
    case 3:cap(b,on);break;
    case 4:case 6:fall(b,on,rand,style===6);parting(b,on,rand,style);break;
    case 5:case 8:gather(b,on,rand,style===5);break;
    case 9:fade(b,on,rand);break;
    case 12:case 13:silk(b,on,rand,style===12?.15:.282);parting(b,on,rand,10);break;
    case 14:tousle(b,on,rand,0);parting(b,on,rand,14);break;
    case 10:silk(b,on,rand);parting(b,on,rand,style);break;
  }
  flyaways(b,on,rand,style);
  if(style===14)spectacles(b,person);
  else if(style===13){
    jewelry(b,on,person,false);
    flower(b,-.047,.951,-.057,.013,56);
    flower(b,-.054,.937,-.053,.009,55);
  }else if(style===10||style===12)circlet(b,person);
  else jewelry(b,on,person,shades);
  const geometry=b.finish();
  cache.set(id,geometry);
  return geometry;
}
