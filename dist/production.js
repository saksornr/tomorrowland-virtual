// Touring equipment is built to a common human scale (one unit ~8 metres).
import {PI,TAU,sin,cos,sides,black,brass,gold,lamp,lit,alloy,timber,video,random} from './model.js';
const graphite=alloy(0x272735),metal=alloy(0x778392),mesh=0x10131f;
export const palette=[0xffa13f,0x30f4a0,0x36bdff,0xff3884,0xbe63ff];
export const rim=[0xffdb82,0xb3ff86,0x78f8ff,0xff8bc4,0x8b72ff];
export function truss(p,h,w=.165,n=8){
  for(const s of sides)for(const k of sides)p.rod(graphite,[s*w/2,0,k*w/2],[s*w/2,h,k*w/2],.016,.016,5,true);
  for(let i=0;i<n;i++){
    const s=i%2?1:-1;
    for(const k of sides)p.rod(metal,[s*w/2,i*h/n,k*w/2],[-s*w/2,(i+1)*h/n,k*w/2],.009,.009,4,true);
  }
}
export function array(p,count,width=.26){
  const h=width*.41;
  for(const s of sides)p.rod(black,[s*width*.38,.06,0],[s*width*.38,-.28,0],.009);
  for(let i=0;i<count;i++){
    const bend=Math.max(0,i-count*.54)/count;
    const q=p.at(0,-.12-i*h,-bend*bend*count*h*.56,0,0,bend*.93);
    q.box(graphite,0,0,0,width,h*.966,width*.83);
    q.box(mesh,0,-.001,width*.425,width*.91,h*.79,.008);
    q.box(i%4?metal:lamp,0,-h*.26,width*.448,width*.11,.008,.004);
  }
}
function performer(q,i){
  // Full figure, articulated elbows, hands resting on a cue dial and a fader.
  const skin=[0xcb7754,0x894732,0xd79b6a,0x955334,0xefab88][i],hair=[0x251a29,0x121124,0x543222,0xb85836,0x292638][i];
  const cloth=[0xf1ead7,0x304035,0xefe6d1,0xff75ac,0x322258][i];
  for(const s of sides){
    q.rod(0x1d1d38,[s*.019,.005,.006*s],[s*.013,.112,0],.011,.017,7);
    q.orb(0xd2ceba,s*.019,.009,.008,.012,.009,.021,6);
  }
  q.cyl(cloth,0,.142,0,.03,.036,.075,9,.6);
  q.orb(cloth,0,.171,0,.039,.014,.022,8);
  q.cyl(skin,0,.186,0,.01,.011,.02,7);
  q.orb(skin,0,.203,.003,.019,.024,.02,10);
  q.orb(hair,0,.213,-.001,.021,.017,.022,9);
  q.orb(hair,0,.202,-.009,.02,.021,.013,8);
  q.ring(black,0,.205,0,.023,.0028,true,12,PI);
  for(const s of sides){
    q.orb(black,s*.021,.202,0,.006,.011,.011,8);
    q.orb(lit(palette[i],.85),s*.027,.202,0,.002,.007,.007,6);
    q.orb(0x111121,s*.009,.205,.021,.01,.005,.003,6);
    const arm=s===1 && (i===0||i===3);
    const elbow=arm?[.071,.195,.006]:[s*.046,.138,.029];
    const wrist=arm?[.09,.236,.001]:[s*.027,.138,.072];
    q.rod(cloth,[s*.031,.17,0],elbow,.013,.009,7);
    q.rod(skin,elbow,wrist,.009,.006,7);
    q.orb(skin,...wrist,.007,.009,.01,6);
    if(arm)q.rod(skin,[.09,.241,.001],[.091,.258,.002],.003);
  }
  if(i===1||i===3)q.orb(hair,0,.222,-.019,.014,.017,.014);
}
export function booth(root,i,x,y,z,w=1.38){
  const p=root.at(x,y,z);
  const a=palette[i],b=rim[i];
  p.box(graphite,0,.066,0,w,.132,.203);
  p.box(gold,0,.135,0,w+.026,.009,.218);
  p.box(video(a,5),0,.068,.104,w-.032,.105,.008);
  p.box(lit(b,1.15),0,.011,.114,w,.009,.012);
  for(const s of sides){
    for(let j=0;j<2;j++){
      const k=s*(.087+.118*j);
      p.box(mesh,k,.15,0,.104,.028,.165);
      p.cyl(metal,k,.168,0,.037,.037,.012);
      p.ring(lit(b),k,.175,0,.028,.003,false,14);
      for(let v=0;v<4;v++)p.box(lit(v%2?a:b),k+v*.02-.03,.166,-.066,.011,.004,.013);
    }
    const l=p.at(s*.42,.181,-.015,-s*.48,0,-.24);
    l.box(black,0,0,0,.138,.11,.1);
    l.box(mesh,0,0,-.05,.123,.097,.012);
    p.flare(s*.55,.142,.113,b,.32,.45);
  }
  performer(p.at(0,.014,-.124),i);
  for(let m=-1;m<=1;m++){
    const x=m*.208;
    for(const s of sides){
      // Balanced cables loop down from the decks into the rear rack.
      p.path(0x13131c,[[x,.157,-.063],[x+.029*s,.167,-.123],[x+.036*s,.081,-.149],[x+s*.12,.016,-.166]],.0038,7,3);
    }
  }
  p.light(0,.37,.19,0xffd0aa,.82,1.5);
  p.light(0,.28,-.54,a,1.2,2);
}
export function stageFloor(p,i,w,z=.91){
  const a=palette[i],b=rim[i];
  const front=p.at(0,0,z);
  for(const [y,width,depth,h,c] of [[.08,1.04,.67,.16,black],[.17,1,.64,.045,brass],[.288,.98,.605,.2,graphite],[.397,.987,.61,.026,gold],[.41,.97,.601,.024,black]]){
    front.cyl(c,0,y,0,w*width,w*width,h,48,depth/(w*width));
  }
  for(const [r,y,c] of [[.66,.152,lit(a,1.55)],[.615,.392,lit(b,2)]]){
    front.patch(c,52,1,(u,v)=>[Math.cos(u*TAU)*w*(r>.65?1.05:.993),y+v*.031,Math.sin(u*TAU)*r],true);
  }
  for(let j=0;j<=36;j++){
    const ang=(j-18)*.079;
    const s=front.at(w*.985*sin(ang),.287,.608*cos(ang),ang);
    if(j%4===0){
      s.box(black,0,0,0,.076,.18,.07);
      s.bulb(0,.006,.046,b,.025,.22,.63,1);
    }else s.box(lit(a,.33+(j%3)*.16,2),0,0,0,.024,.15,.034);
  }
  // Inlaid curved deck lights, protective rails and a cable ramp.
  const deck=front.at(0,.424,0);
  const deckline=(a,h=0,f=1)=>[w*.944*sin(a)*f,h,.552*cos(a)*f];
  for(const s of sides){
    for(let j=0;j<17;j++){
      const u=s*j*PI/17,v=u+s*PI/17;
      deck.rod(black,deckline(u),deckline(u,.001,.15),.005,.005,4,true);
      deck.rod(j%4?brass:lit(b,.763,2),deckline(u,.003),deckline(v,.003),.009,.009,4,true);
      if(j>9){
        deck.rod(metal,deckline(u),deckline(u,.146),.008,.008,4,true);
        for(const y of [.083,.146])deck.rod(metal,deckline(u,y),deckline(v,y),.005,.005,4,true);
      }
    }
    // Floor monitors face the performers. A black cloth covers the wings.
    const side=deck.at(s*w*.596,0,.032,-s*.541);
    for(let j=0;j<2;j++){
      const monitor=side.at(s*j*.164,.046,.141,0,0,-.416);
      monitor.box(black,0,0,0,.155,.101,.135);
      monitor.box(graphite,0,.039,-.062,.116,.023,.014);
    }
    side.box(graphite,0,.144,-.14,.219,.29,.284);
    for(let j=0;j<4;j++){
      const k=side.at(0,.046+j*.064,.006);
      k.box(mesh,0,0,0,.187,.053,.017);
      k.box(lit(a,.784),-.061,0,.012,.039,.019,.004);
      k.box(metal,.059,0,.011,.021,.011,.005);
    }
    side.path(black,[[.032*s,.032,.161],[.053*s,.017,.269],[-.183*s,.016,.226],[-.387*s,.007,.181]],.011,11,4);
    // Ground-stacked sub cabinets and a lowered front barrier.
    for(let j=0;j<5;j++){
      const p=front.at(s*(w*.47+j*.22),.099,.661-j*.047,s*.196);
      p.box(mesh,0,0,0,.217,.199,.241);
      p.rod(0x24202b,[0,0,.119],[0,0,.128],.077,.083,10);
      p.rod(0x111121,[0,0,.124],[0,0,.137],.044,.044,10);
      p.box(graphite,0,.091,.128,.216,.014,.013);
      if(j%2)p.bulb(.082,.081,.138,b,.008,.153,.443);
    }
    for(let j=0;j<9;j++){
      const rail=front.at(s*(.136+j*.243),0,.947-.012*j);
      rail.box(0x211d23,0,.068,0,.234,.136,.024);
      rail.rod(metal,[-.122,.14,0],[.122,.14,0],.008,.008,5,true);
      rail.rod(metal,[.114,.14,0],[.114,0,0],.007,.007,4,true);
      if(j%3===1)rail.box(lit(a,.623),0,.077,.015,.147,.053,.006);
    }
  }
  deck.box(mesh,0,.062,.191,w*.942,.124,.491);
  for(let j=0;j<24;j++){
    const k=deck.at((j-11.5)*w*.038,.063,.441);
    k.box(lit(j%3===0?b:a,.61,2),0,0,0,w*.029,.084,.014);
    k.box(metal,-w*.016,0,0,.006,.116,.013);
  }
  booth(p,i,0,.552,z+.267,w*.79);
  for(let j=-4;j<=4;j++)front.bulb(j*.174,.564,.443,j%2?b:a,.014,.247,.618,2);
  for(const side of sides){
    const q=p.at(w*.835*side,0,z*.56,-side*.14);
    const a0=w*.86*side;
    // Outrigger drop lines from each lighting rack.
    const post=p.at(a0,0,z*.62);
    post.rod(graphite,[-side*.21,1.93,0],[side*.413,1.93,-.167],.034,.034,6,true);
    post.rod(black,[0,1.82,0],[side*.449,.039,-.248],.009,.009,4,true);
    for(let j=0;j<4;j++){
      const rack=post.at(side*(j*.113-.088),1.998,-j*.024,-side*.26);
      rack.box(black,0,0,0,.083,.119,.119);
      rack.bulb(0,.037,.066,j%2?b:a,.026,.556,.931,1);
    }
    truss(q,i?1.92:2.15,.16,10);
    q.box(graphite,0,i?1.9:2.14,.14,.23,.064,.57);
    array(q.at(0,i?1.91:2.14,.282),i?9:12,.241);
    for(let j=0;j<4;j++){
      const x=side*(.49+j*.118)*w;
      const l=p.at(x,.44,z+.43-j*.066,-side*.28);
      l.box(black,0,.026,0,.121,.062,.115);
      l.rod(graphite,[0,.062,-.043],[0,.123,.047],.04,.043,8);
      l.bulb(0,.126,.054,j%2?b:a,.03,.3,.72,1);
    }
  }
  p.light(0,.46,z+.85,a,2.24,1.02);
}
export function lightShow(p,i,w,h){
  const a=palette[i],b=rim[i];
  for(const side of sides){
    const n=i===0?9:5;
    for(let j=0;j<n;j++){
      const u=(j+.5)/n;
      const x=side*w*(.24+u*.65);
      const y=h*(.11+.22*Math.sin(u*PI));
      const z=.75-.44*u;
      const warm=j%3===1?b:a;
      const origin=[x,y,z];
      const dest=[x+side*w*(u*1.2+.15),y+h*(1.19-u*.5),z+.8+1.8*u];
      p.beam(origin,dest,warm,.15+.39*(j%3),j%3? .19:.34,.6+.49*u,i+1);
      p.bulb(...origin,warm,.044,.54,.82,1);
    }
    for(let j=0;j<4;j++){
      const x=side*w*(.37+.15*j);
      p.beam([x,.48,1.2],[x+side*(j-2)*1.55,2.2+.99*j,5-j*.72],j===2?0xffeddd:b,.16+j%2*.35,.17,1.02,i+1);
    }
    p.light(side*w*.68,.43,1.79,a,2.32,1.17);
    p.light(side*w*.54,1.6,.49,b,2.24,.91);
  }
}
export function stringLights(p,a,b,dip=.36,density=.23,c=0xffbd60,lamps=false){
  const point=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-dip*4*t*(1-t),a[2]+(b[2]-a[2])*t];
  const count=Math.max(3,Math.floor(Math.hypot(a[0]-b[0],a[2]-b[2])/density));
  let last=a;
  for(let i=1;i<=count;i++){
    const v=point(i/count);
    p.rod(black,last,v,.009,.009,4,true);
    p.bulb(v[0],v[1]-.029,v[2],c,i%3?.022:.028,i%3?.3:.48,.82);
    if(lamps&&i%6===1)p.light(v[0],v[1]-.12,v[2],c,1.8,.68);
    last=v;
  }
}

