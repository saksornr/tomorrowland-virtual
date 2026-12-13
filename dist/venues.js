import {T,Batch,PI,TAU,sin,cos,sqrt,sides,clamp,random,brass,black,alloy,tint,timber,crystal,gold,copper,lit,lamp,video} from './model.js';
import {stageFloor,lightShow,truss,stringLights,palette,rim} from './production.js';
import {shrubs,jade,pink} from './vegetation.js';
import {consciencia} from './consciencia.js';
import {stages} from './data.js';

function hangingOrb(q,length,size,color){
  q.rod(brass,[0,0,0],[0,-length,0],.009);
  const v=q.at(0,-length,0);
  v.orb(lit(color,1.39,2),0,0,0,size,size*1.4,size,8);
  for(const k of [-1,1])v.cyl(gold,0,k*size*1.24,0,size*.6,size*.67,size*.27,7);
  v.flare(0,0,size,color,size*9.5,.92,2);
}
function grove(p,rand){
  const tree=p.at(0,0,-1.32);
  const bark=timber(0x713a2a);
  // Interwoven root buttresses rise up into a spreading banyan.
  for(let j=0;j<14;j++){
    const q=tree.at(0,0,0,TAU*j/14);
    const x=rand(.25,.55);
    const r=rand(2.2,3.47),h=rand(3.36,5.19);
    const b=[[0,.013,rand(1.49,2.91)],[-x,.47,.75],[0,1.3,.38],[x,2.3,.35],[x*.35,3.15,r*.62],[x,h,r]];
    for(let k=0;k<b.length-1;k++)q.rod(bark,b[k],b[k+1],.344-.048*k,.316-.052*k,8);
    q.path(alloy(0xc28544,.06),b.map(([x,y,z])=>[x+.17,y,z+.079]),.026,26);
    for(let k=0;k<5;k++){
      const X=x+rand(-.61,.61),Y=h+rand(-.15,.47),Z=r+rand(-.37,.37);
      shrubs(q,X,Y,Z,rand(.489,.921),rand,jade);
    }
    for(let i=0;i<4;i++){
      const a=q.at(x+rand(-.64,.64),h,r+rand(-.36,.38));
      hangingOrb(a,rand(.45,Math.min(h-2.96,1.69)),rand(.039,.105),i%3?0xffcd74:0x40ffb3);
    }
    for(let k=0;k<5;k++){
      const X=x+rand(-.83,.83),Z=r+rand(-.42,.42);
      const l=rand(.51,1.64);
      q.path(0x356842,[[X,h,Z],[X+.061,h-l*.5,Z+.05],[X-.01,h-l,Z]],.012,6,3);
    }
  }
  for(let j=0;j<15;j++){
    const a=j*2.4,r=sqrt(rand())*2.66;
    shrubs(tree,r*cos(a),5.72-.22*r,r*sin(a),rand(.6,1.12),rand,jade);
  }
  for(let i=0;i<6;i++){
    const a=i*TAU/6;
    tree.light(2.08*sin(a),3.84,2.02*cos(a),i%2?0x00fd97:0x95fc51,3.32,2.67);
    tree.flare(2.08*sin(a),3.57,2.02*cos(a),0x3ffc77,3,.67);
  }
  for(const s of sides){
    for(let i=0;i<4;i++){
      const q=p.at(s*(1.25+.439*i),.17,.1+i*.015,0,-s*(.19+.187*i));
      const h=3.13-i*.421;
      const shape=v=>Math.pow(Math.max(0,sin(PI*v)),.706)*.36;
      q.patch(i%2?video(0x95ff62,3):alloy(0x117a51,.12),6,12,(u,v)=>[(u*2-1)*shape(v),v*h,.27*sin(PI*v)*sin(PI*u)]);
      for(const side of sides){
        const line=Array.from({length:7},(_,j)=>[side*shape(j/6),h*j/6,0]);
        q.path(gold,line,.049,16);
      }
      q.path(lit(0xccf483,.86),[[0,0,.01],[0,h*.54,.28],[0,h,.021]],.026,12);
    }
  }
  const frame=p.at(0,1.47,.391);
  frame.rod(black,[0,0,-.12],[0,0,.02],1.376,1.376,40);
  frame.rod(video(0x28f192),[0,0,.022],[0,0,.036],1.1,1.1,40);
  for(let i=0;i<3;i++)frame.ring([brass,lit(0xa2ff86,1.57),gold][i],0,0,.066,1.15+i*.14,.061);
  for(let i=0;i<12;i++){
    const q=frame.at(0,0,.14,0,i*TAU/12);
    q.path(gold,[[0,.34,.07],[-.212,.69,.03],[0,1.1,0],[.212,.69,.03],[0,.34,.07]],.023,12,4);
    q.bulb(0,1.3,0,0xf9e585,.036,.46);
  }
  frame.orb(crystal(0xd6e888,.419),0,0,.186,.249,.249,.136,22);
  for(let j=0;j<24;j++){
    const k=frame.at(0,0,.297,0,j*TAU/24);
    k.rod(gold,[0,.231,0],[0,j%2?.311:.391,-.053],.021,.004,5,true);
    if(j%2===0)k.orb(lit(0xffc94c,.891,2),0,.417,-.063,.027,.039,.018,7);
  }
  frame.flare(0,0,.47,0xc9ff76,2.8);
  stageFloor(p,1,1.99);lightShow(p,1,3.12,4.16);
}

function tidal(p){
  // Ribbed porcelain scallop with an illuminated nacre interior.
  for(let j=-7;j<=7;j++){
    const a=j*PI/17,q=p.at(0,.49,-.71,0,a,-.188);
    const h=4.079-.159*Math.abs(j);
    const section=(u,v)=>{
      const t=(u-.5)*2;
      const w=(.165+.291*v)*Math.pow(sin(v*PI),.225);
      return [t*w,v*h,.42*sin(v*PI*.7)+.21*(1-t*t)*sin(PI*v)+.086*cos(PI*v*2)];
    };
    q.patch(j%2?alloy(0x77d3db,.061):crystal(0xb2edf2,.037),8,20,section);
    for(const u of [0,.5,1]){
      const line=Array.from({length:11},(_,k)=>section(u,k/10));
      q.path(u===.5?lit(0xa1ecff,.77):gold,line,u===.5?.019:.041,20,5);
    }
    q.bulb(...section(.5,.95),0x89f8ff,.073,.77,.91,1);
    const inner=q.at(0,0,.414);
    inner.patch(video(j%2?0x137eff:0x44e9fb,Math.abs(j)),6,16,(u,v)=>section(.16+u*.68,v*.79));
    if(j%3===0)q.light(0,h*.7,1.08,0x41beff,2.384,1.891);
  }
  for(const s of sides){
    const wave=[[1.433,.262],[2.667,.629],[3.372,1.853],[2.93,2.63],[2.239,2.491],[2.085,1.978],[2.454,1.665],[2.711,1.931],[2.634,2.096]];
    for(let j=0;j<5;j++){
      const q=p.at(s*(.138*j),-.114*j,.371-.163*j);
      q.path([gold,lit(0x46ebff),alloy(0x2968ad),lit(0x0076ff),brass][j],wave.map(([x,y])=>[s*x,y,0]),j%2?.054:.106,32,7);
    }
    for(let i=0;i<10;i++)p.bulb(s*(1.544+.158*i),.54+.0095*i*i,.749,0x89fbfc,.052,.45);
  }
  const center=p.at(0,1.512,.24);
  center.rod(alloy(0x167eac),[0,0,-.51],[0,0,0],1.3,1.238,48);
  for(let i=0;i<4;i++)center.ring([gold,lit(0x6aefff),brass,lit(0xffffff)][i],0,0,.011+i*.021,1.216-.119*i,.056,true,48);
  center.orb(crystal(0x48badc,.282),0,0,.16,.793,.793,.598,49);
  for(let j=0;j<32;j++){
    const k=center.at(0,0,.073,0,j*TAU/32);
    k.rod(gold,[0,.838,0],[0,.98,0],.008,.019,4,true);
    k.orb(lit(0xffdca0,.817),0,1.076,.014,.014,.028,.028,7);
    if(j%4===0)k.bulb(0,.918,.057,0xd2ecff,.027,.412,.562,2);
  }
  center.flare(0,0,.78,0x7bfbff,2.3,.69);
  stageFloor(p,2,2.185,1.112);lightShow(p,2,3.42,4.51);
}
function bloom(p,rand){
  // Silk petals bend out from the hub. Each one has a fine gold wire rim,
  // a glowing midrib and inset, curved lines radiating like capillaries.
  const petals=[0xf8427b,0xff6e90,0xed2f74,0xffb493,0xe74468];
  for(let k=0;k<3;k++){
    const count=5-k;
    for(let i=-count;i<=count;i++){
      const q=p.at(0,.42,-.67+.391*k,0,(i+(k===1?.5:0))*.311,-.28+.14*k);
      const h=4.03-.776*k-Math.abs(i)*.177;
      const petal=(u,v)=>{
        const x=(2*u-1)*(.58+.16*v)*Math.pow(Math.max(0,sin(v*PI)),.826);
        return [x,h*v,.31*sin(v*PI)+.28*x*x+.133*sin(PI*u)*sin(PI*v)+v**6*.521];
      };
      const c=petals[(i+10+k)%5];
      q.patch(k===1?video(c,Math.abs(i)):crystal(c,.262),10,18,(u,v)=>[...petal(u,v),.49+.42*v+.096*cos(PI*u*14)]);
      for(let j=0;j<=6;j++){
        const u=j/6;
        const rib=Array.from({length:8},(_,s)=>petal(u,s/7));
        q.path(j%6?j===3?lit(0xffab7c,.76):brass:lit(0xff82a6,.92),rib,j%6?.014:.032,14,4);
      }
      q.bulb(...petal(.5,.98),0xffbf9b,.041,.39);
      if(k===0&&i%2===0)q.light(0,h*.682,1.271,0xff2378,2.45,1.66);
    }
  }
  for(const s of sides){
    for(let j=0;j<3;j++){
      const f=p.at(s*(2.46+.421*j),0,0);
      const h=1.54-.39*j;
      const path=[[0,.06,0],[s*.28,h*.57,.361],[-s*.13,h,.613]];
      f.path(gold,path,.041,12);
      f.orb(lit(0xffac7a,1.78),...path[2],.131,.169,.124);
      f.flare(...path[2],0xff387f,1.24,.9);
    }
  }
  const f=p.at(0,1.308,.466,0,0,-.17);
  f.orb(alloy(0xc27434),0,0,0,1.056,1.056,.214,22);
  for(let i=0;i<129;i++){
    const a=i*2.39996,r=sqrt((i+.5)/129)*1.053;
    const x=cos(a)*r,y=sin(a)*r;
    const z=.142+.099*(1.-r);
    f.rod(0x812749,[x,y,.012],[x,y,z],.076,.062,9);
    f.orb(lit(i%5?i%3?0xff8e34:0xff5174:0xffd8a8,.797+.262*cos(a*3.),2),x,y,z,.061,.066,.083,10);
    f.flare(x,y,z+.074,0xff7844,.367,.437,2);
  }
  f.ring(lit(0xffd589,1.3),0,0,.21,1.05,.047);
  f.flare(0,0,.348,0xff8445,4.13,.73);
  stageFloor(p,3,2.18);lightShow(p,3,3.13,4.1);
}
function afterglow(p,rand){
  const colors=[0x7651ff,0xae61ff,0xca70f5,0x6b3bee,0xff7fe7,0x5966ff,0x9cb9ff];
  // Glass prisms in a fan of diminishing height around the floating diamond.
  for(let k=0;k<2;k++)for(let j=-6;j<=6;j++){
    const h=5.14-(Math.abs(j)*.38)-(j%2?.56:0)-1.212*k;
    const q=p.at(j*.395,0,-1.1+.077*Math.abs(j)+.593*k,j*.333,-j*.088);
    const r=(.598-Math.abs(j)*.039)*(k?.86:1);
    const c=colors[(Math.abs(j)+3*k)%colors.length];

    const end=k?.22:.19;
    for(let i=0;i<6;i++){
      const b=q.at(0,0,0,i*PI/3);
      const corner=(u,v)=>[r*(u-.5)*(.62+.38*v),h*v*(1-end),r*.866*(.62+.38*v)];
      b.patch(crystal(tint(c,rand(.68,1.09)),.229),1,4,(u,v)=>[...corner(u,v),.56+.44*v+.27*u]);
      b.patch(crystal(tint(c,1.25),.42),1,1,(u,v)=>[r*(u-.5)*(1-v),h*(1-end+v*end),r*.866*(1-v)]);
      b.rod(lit(c,.72),corner(0,0),corner(0,1),.018,.019,4);
      b.rod(lit(0xdccaff,.941),corner(0,1),[0,h,0],.019,.012,4);
      b.rod(lit(c,1.24),corner(0,1),corner(1,1),.025,.025,5);
    }
    q.bulb(0,h,0,0xf4ddff,.037,.57,.86,1);
    if(j%2===0)q.light(0,h*.57,.761,c,1.956,1.4);
  }
  const d=p.at(0,1.94,.341,0,PI/4);
  for(let j=0;j<6;j++){
    const r=1.417-j*.119;
    d.box(j%2?video(0x8e31ee,1):0x0e0d2a,0,0,j*.065,r*2,r*2,.086);
    for(const s of sides){
      const c=[lit(0xcf91ff,2.),alloy(0x553b88),lit(0x7248f5),alloy(0xab62e8),lit(0x78dcff,1.89),lit(0xee86ff)][j];
      d.box(c,s*r,0,j*.065+.031,.053,r*2,.057);
      d.box(c,0,s*r,j*.065+.031,r*2,.053,.057);
    }
  }
  for(let j=0;j<6;j++)d.ring(j%2?lit(0xfdbeff,1.46):lit(0x7d5aff,1.62),0,0,.419-j*.017,.762-.112*j,.026,true,40);
  d.rock(crystal(0x85ffff,.84),0,0,.472,.29,.29,.221);
  d.flare(0,0,.716,0xc290ff,2.92,.79);
  stageFloor(p,4,2.04,1.227);lightShow(p,4,3.36,4.87);
}
export function venue(i){
  const batch=new Batch(65536);
  const {x,y,z,angle}=stages[i];
  const pivot=batch.root.at(x,y,z,angle);
  [consciencia,grove,tidal,bloom,afterglow][i](pivot,random(2910+i*197));
  batch.venue=i;
  return batch.finish();
}

