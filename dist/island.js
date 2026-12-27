import {T,Batch,PI,TAU,sin,cos,sqrt,sides,clamp,tint,mix,random,pick,alloy,black,brass,copper,gold,linen,paint,lit,lamp,stone,timber,paving,leaves,canvasPanel} from './model.js';
import {coast,ridge,groveHill,contour,islets,markets as canopies} from './geography.js';
import {shrubs,palm,tree,rockery,outcrop,jade,jungle,pink} from './vegetation.js';
import {stringLights} from './production.js';
import {stairs,ports,shoreIslands,plazaPath,paths} from './routes.js';
import {stages} from './data.js';
import {poolLevel} from './swell.js';

const grass=paint(0x63864a,22),rock=stone(0x805845),clay=stone(0xb98054),sand=paint(0xe1b47a,23);
const cedar=timber(0x824730),ivory=stone(0xf5dbb6),navy=alloy(0x124456),accent=lit(0xffbe65,1.13);
const reefLight=0x00d7ff;
// The offline walk bake uses these triangle ranges as ground candidates.
// Store ranges on each batch rather than duplicating any vertex buffers.
function floorSince(p,first){
  (p.batch.walkable??=[]).push([first,p.batch.indexCount]);
}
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
  const first=p.batch.indexCount;
  p.patch(turf,count,beach?48:24,(u,v,i)=>[...pos(i,r*v,level),rand(.923,1.056)]);
  floorSince(p,first);
  return points;
}

function lantern(q,tall){
  // A 3.6 m lamp and an 80 cm bollard. The opaque frame masks the edges
  // of the hot diffuser, making the cage legible even after bloom.
  const iron=alloy(0x28313a);
  if(tall){
    q.lathe(iron,[[.033,-.014],[.033,.026],[.026,.029],[.021,.089],[.013,.098],
      [.009,.326],[.018,.339],[.041,.349],[.041,.358]],9);
    for(const h of [.034,.089,.34])q.cyl(brass,0,h,0,h<.2?.024:.026,.019,.009,9);
    q.cyl(lit(0xffda91,1.28),0,.389,0,.031,.039,.063,6,1,true);
    for(let i=0;i<6;i++){
      const k=q.at(0,0,0,i*PI/3);
      k.rod(iron,[0,.355,.032],[0,.42,.041],.0029,.0029,4,true);
    }
    q.lathe(iron,[[.052,.417],[.052,.423],[.031,.433],[.012,.448],[.005,.457]],6);
    q.cyl(brass,0,.419,0,.055,.054,.0046,6);
    q.rock(gold,0,.46,0,.008,.014,.008);
    q.flare(0,.392,.026,0xffb251,.613,.79);
    q.light(0,.373,0,0xffaf61,1.463,1.041);
  }else{
    if(q.batch.detail){
      // Share rings from the foot to the collar. Four narrow guards
      // break up the diffuser without putting more lights in the scene.
      const enamel=paint(0x384044);
      q.lathe(enamel,[[.021,-.01],[.021,.019],[.018,.023],[.015,.064],[.019,.071]],10);
      q.lathe(brass,[[.019,.071],[.021,.074],[.018,.077]],10);
      q.cyl(lit(0xffc373,1.356),0,.085,0,.018,.018,.016,10,1,true);
      q.cyl(enamel,0,.09725,0,.021,.015,.0105,10);
      for(let i=0;i<4;i++){
        const k=q.at(0,0,0,TAU*i/4);
        k.cyl(brass,0,.085,.018,.0014,.0014,.017,4,1,true);
      }
    }else{
      q.cyl(iron,0,.032,0,.021,.017,.084,8);
      q.cyl(brass,0,.074,0,.021,.021,.006,8);
      q.cyl(lit(0xffc373,1.356),0,.085,0,.017,.017,.016,8,1,true);
      q.cyl(iron,0,.097,0,.021,.016,.011,8);
    }
    q.flare(0,.086,.008,0xffb84f,.279,.704);
    q.light(0,.134,0,0xff9b4a,.723,.433);
  }
}
function trail(p,pts,width,y=1.043,lamps=true,finish=paving(0xc69d7d)){
  const path=new T.CatmullRomCurve3(pts.map(([x,z])=>new T.Vector3(x,y,z)));
  const l=path.getLength(),n=Math.ceil(l/.238);
  const xy=(u,w,s,dy=0)=>{
    const a=path.getPoint(u),v=path.getTangent(u);
    return [a.x+v.z*w*s,y+dy,a.z-v.x*w*s];
  };
  const first=p.batch.indexCount;
  for(const [w,h,c] of [[width+.221,0,timber(0x775441)],[width+.118,.006,stone(0xd1a472)],[width,.011,finish]]){
    p.patch(c,n,6,(u,v)=>xy(u,w,v-.5,h),false);
  }
  floorSince(p,first);
  if(!lamps)return;
  const nL=Math.max(2,Math.floor(l/1.09));
  for(const s of sides){
    for(let i=1;i<=nL;i++){
      const [x,y,z]=xy((i-.5)/nL,width+.08,s*.5);
      if(inAudience(x,z))continue;
      lantern(p.at(x,y,z),i%3===0);
      if(pts===paths[1]&&i===3)(p.batch.posts??=[]).push({x,y,z});
    }
  }
}
function steps(p,{x,y,z,w,h,len,n,angle}){
  const q=p.at(x,y,z,angle),dy=h/n,d=len/n;
  const first=p.batch.indexCount;
  const spacing=Math.max(2,Math.round(n/Math.ceil(len/.31)));
  for(let i=0;i<n;i++){
    const o=(i+.5)*d;
    q.box(i%2?ivory:stone(0xe3c092),0,-dy*(i+.5),o,w,dy*1.04,d+.001);
    q.box(i%4===0?accent:brass,0,-dy*(i+.07),o+d*.5,w,.0033,.003);
  }
  floorSince(p,first);
  for(const s of sides){
    const x=s*(w*.5-.016);
    q.rod(brass,[x,.138,0],[x,.138-h,len],.009);
    q.rod(brass,[x,.078,0],[x,.078-h,len],.005);
    for(let i=0;i<n+spacing;i+=spacing){
      const j=Math.min(i,n);
      const g=q.at(x,-dy*j,d*j);
      g.cyl(ivory,0,.039,0,.041,.032,.182,8);
      g.cyl(brass,0,.133,0,.044,.038,.025,8);
      g.bulb(0,.173,0,0xffcd80,.033,.52,.78);
      g.light(0,.19,0,0xff9c43,.964,.719);
    }
    q.patch(stone(0x8e694e),n,1,(u,v)=>[x,-dy*u*n-.022-1.57*v,u*len],s<0);
  }
}
function tent(p,x,y,z,s,c,angle,shop){
  const q=p.at(x,y,z,angle).scale(s);
  if(shop)(p.batch.shops??=[]).push({x,y,z,s,angle});
  // Save the actual gaps between posts as counter positions for the crew.
  const counters=p.batch.counters??=[];
  const n=shop?3:1;
  for(let j=0;j<n;j++){
    const bay=shop?4*j+(angle>0?-1:0):Math.round(Math.atan2(-x,4.2-z)*6/PI-.5);
    const a=angle+(bay+.5)*PI/6;
    counters.push({x:x+.611*s*sin(a),y:y+.036*s,z:z+.611*s*cos(a),yaw:a+PI,shop});
  }
  const cloth=0xf2e1bf,trim=alloy(0xab733e),planks=timber(0xa3653c);
  // Hexagonal canvas sections meet a dark timber soffit. The independent
  // valance bends below the rim and catches the light from the counter.
  q.cyl(cedar,0,.013,0,.786,.786,.036,12);
  q.cyl(planks,0,.114,0,.744,.744,.172,12,1,true);
  q.cyl(cedar,0,.209,0,.794,.794,.031,12);
  q.cyl(trim,0,.219,0,.801,.801,.009,12,1,true);
  q.cyl(cedar,0,.361,0,.369,.392,.289,12);
  q.cyl(cedar,0,.519,0,.89,.913,.036,12);
  q.cyl(lit(0xffca89,.92),0,.496,0,.75,.752,.013,12,1,true);
  for(let j=0;j<12;j++){
    const b=q.at(0,.532,0,j*PI/6);
    const fabric=j%2?cloth:c;
    const color=p.batch.detail?canvasPanel(fabric):fabric;
    b.patch(color,4,5,(u,v)=>{
      const r=(1.-v)**1.59*.922+.041+.012*sin(u*PI)*(1.-v);
      return [sin(u*PI/6)*r,v*.745,cos(u*PI/6)*r,.779+.219*sin(u*PI)];
    });
    b.patch(color,5,1,(u,v)=>[sin(u*PI/6)*.963,-v*(.052+.031*sin(u*PI)),cos(u*PI/6)*.963]);
    b.rod(cedar,[0,-.325,.694],[0,-.02,.724],.015,.013,5,true);
    b.box(cedar,0,-.417,.734,.011,.17,.018);
    b.bulb(0,-.046,.921,0xffce89,.014,.164,.56);
    if(!shop){
      if(!(j%2))b.box(timber(0x714125),0,-.166,.441,.249,.027,.203);
      continue;
    }
    // Aim the counter lights in from the valance so each rack receives
    // its own spill and contributes warm bounce to the nearby staff.
    b.light(0,-.081,.832,0xffdda8,.583*s,.892);
    // Original festival shirts on hangers with turned-back cuffs, sun
    // appliqués and neck trim. The same four colours are sold as outfits.
    const colorways=[0x177172,0x849ac9,0xed9052,0xb4484d,0xf0e1c9,0x2e3c5b];
    const hue=colorways[j%6];
    const rack=b.at(0,-.176,.483);
    rack.rod(brass,[0,.137,0],[0,.093,0],.003);
    for(const f of sides)rack.rod(brass,[0,.098,0],[f*.084,.067,0],.003);
    rack.poly(hue,[[-.034,.081],[-.069,.074],[-.117,.032],[-.089,.001],[-.067,.015],[-.07,-.096],
      [.07,-.096],[.067,.015],[.089,.001],[.117,.032],[.069,.074],[.034,.081],[0,.062]],0,.009);
    rack.box(cloth,0,-.083,.0095,.14,.006,.002);
    rack.rod(linen,[0,.014,.01],[0,.014,.014],.022,.022,9);
    for(let k=0;k<3;k++){
      b.box(colorways[(j+k*2+1)%6],.077,-.295+.018*k,.701,.115,.017,.086);
    }
    b.cyl(timber(0x693c22),-.083,-.281,.7,.037,.037,.06,9);
    b.cyl(hue,-.083,-.279,.7,.038,.038,.029,9,1,true);
  }
  q.cyl(gold,0,1.327,0,.016,.009,.262,6);
  q.at(0,1.264,0).poly(c,[[0,.047],[.331,.124],[0,.185]],0,.008);
  q.bulb(0,1.271,0,0xffc573,.032,.302);
  q.light(0,.419,.703,0xffbb73,1.34*s,1.06);
  if(shop)q.light(0,.402,-.66,0xffc37e,1.29*s,1.13);
}
function markets(p,rand){
  const start=p.batch.indexCount;
  for(const [i,[x,z,r]] of canopies.entries())tent(p,x,1.02,z,r,[0x994335,0x147775,0xda963e,0xad395d,0x5c4283][i%5],rand(-.38,.37),i===7||i===10);
  p.batch.awnings=[start,p.batch.indexCount];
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
  const foot=p.batch.detail?paint(ivory[0],7,0,3):ivory;
  const collar=p.batch.detail?paint(brass[0],2,0,3):brass;
  for(const s of sides){
    const k=q.at(s*1.56,0,0);
    k.cyl(foot,0,.132,0,.467,.389,.264,12);
    k.cyl(navy,0,.925,0,.363,.264,1.564,12);
    for(let i=0;i<9;i++){
      const e=k.at(0,0,0,TAU*i/9);
      e.rod(accent,[0,.326,.359],[0,1.61,.287],.016);
    }
    for(const h of [.31,1.603,1.934])k.cyl(collar,0,h,0,.426,.41,.107,12);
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
    const first=p.batch.indexCount;
    for(let j=-2;j<=2;j++){
      const c=timber([0xbd8557,0xac7045,0xb17952,0x9e633f][(3*i+j+2)%4]);
      q.box(c,0,0,i*.164+j*.0328,width,.09,.0317);
    }
    floorSince(p,first);
    if(i%6===0)for(const s of sides){
      const k=q.at(s*(width*.5-.039),0,i*.164);
      k.cyl(cedar,0,-.116,0,.035,.029,.631,10);
      for(const h of [.065,.157,.175])k.cyl(brass,0,h,0,.032,.032,.008,10);
      k.cyl(lamp,0,.21,0,.024,.024,.028,8);
      k.cyl(navy,0,.231,0,.038,.022,.019,8);
      k.flare(0,.224,0,0xffc464,.383,.68);
      k.light(0,.195,0,0xff9c3b,1.07,.848);
      if(i>0)k.path(timber(0xd19962),[[0,.163,0],[0,.079,-.49],[0,.163,-.984]],.0063,12,5);
    }
  }
}
function pool(p,x,z,r,rand){
  const base=1.047,q=p.at(x,base,z);
  if(p.batch.detail){
    // A single coping rises above the water and returns below it. The
    // disk meets the inner bevel, so water has no exposed vertical face.
    const basin=q.scale(r,1,r*1.087);
    basin.lathe(paint(0xb9a183,7,0,4),[[.989,-.014],[1,.131],[.984,.165],
      [.961,.176],[.9,.174],[.881,.151]],42);
    basin.at(0,poolLevel-base,0,0,0,-PI/2).put(new T.CircleGeometry(.897,42,-PI/2),paint(0x23b9d8,9));
  }else{
    // Preserve the collision hulls used by paths, quests and older saves.
    for(const [radius,y,h,c] of [[1,.036,.101,stone(0xc6ad82)],[.94,.096,.102,stone(0x377581)],[.897,.149,.028,paint(0x23b9d8,9)]]){
      q.cyl(c,0,y,0,r*radius,r*radius,h,42,1.087);
    }
  }
  for(let i=0;i<26;i++){
    const a=i*TAU/26;
    const X=r*cos(a),Z=r*sin(a)*1.087;
    // The near bank drops to a low, planted ledge. Keep each stone's
    // footprint and the random stream shared with the collision hulls.
    const radius=rand(.131,.372),sill=p.batch.detail?clamp((sin(a)-.44)/.397):0;
    const bed=sill?q.at(0,mix(.158,.056,sill),0).scale(1,mix(1,.12/(radius+.02),sill),1):q;
    rockery(bed,X,sill?0:.158,Z,radius,rand);
    if(i%3===1)shrubs(q,X,mix(.21,.067,sill),Z,mix(.326,.098,sill),rand);
  }
  q.light(0,.41,0,reefLight,2.39,1.75);
}
function fountain(p){
  const q=p.at(0,1.04,4.291);
  const first=p.batch.indexCount;
  // Keep the stone apron above the four paths where they converge.
  q.cyl(paving(0xc78e68),0,-.009,0,2.438,2.396,.058,92);
  q.cyl(paving(0xe0b285),0,.019,0,1.787,1.784,.021,84);
  floorSince(p,first);
  q.ring(brass,0,.02,0,2.347,.004,false,92);
  q.ring(brass,0,.029,0,1.724,.006,false,84);
  const mosaic=paint(0x26778b,25);
  const light=lit(0xffc979,1.49);
  q.cyl(ivory,0,.039,0,1.34,1.306,.052,80);
  q.lathe(stone(0xdcb883),[[1.283,.061],[1.28,.073],[1.268,.081],[1.142,.081],[1.127,.091],[1.098,.105]],80);
  q.ring(brass,0,.094,0,1.108,.009,false,80);
  q.cyl(mosaic,0,.15,0,1.101,1.101,.113,108,1,true);
  q.cyl(light,0,.198,0,1.107,1.107,.013,80,1,true);
  q.lathe(ivory,[[1.086,.201],[1.133,.21],[1.151,.219],[1.155,.233],
    [1.147,.242],[1.068,.242],[1.054,.229],[1.054,.206]],80);
  q.ring(brass,0,.217,0,1.149,.004,false,80);
  q.cyl(paint(0x29afc6,9,0,1),0,.196,0,1.062,1.062,.072,80);
  // A fluted chalice supports the upper pool, with bronze leaves rising
  // between the nozzles. The moving water lives in fountain.js.
  q.lathe(ivory,[[.33,.22],[.327,.267],[.243,.288],[.198,.365],[.201,.393],[.398,.488],[.41,.497]],54);
  q.cyl(mosaic,0,.534,0,.404,.404,.097,72,1,true);
  q.ring(brass,0,.489,0,.405,.013,false,72);
  q.cyl(brass,0,.579,0,.414,.426,.023,72);
  q.cyl(paint(0x29afc6,9,0,1),0,.594,0,.393,.393,.016,60);
  q.lathe(copper,[[.17,.591],[.143,.732],[.172,.873],[.114,1.032],[.107,1.113]],36);
  q.ring(light,0,.726,0,.148,.012,false);
  for(let j=0;j<18;j++){
    const a=q.at(0,0,0,TAU*j/18);
    a.rod(brass,[0,.599,.328],[0,.628,.347],.019,.012,7);
    a.bulb(0,.234,.937,0x61dbfd,.018,.288,.52);
    a.orb(brass,0,.146,1.102,.047,.047,.014,9);
    a.orb(light,0,.146,1.115,.019,.019,.006,8);
    const long=j%2===0;
    a.patch(long?gold:copper,6,9,(u,v)=>{
      const w=2*u-1,leaf=sin(PI*v);
      const r=.117+.159*leaf+.1*v-.067*v*v+(long?0:.042);
      return [w*(.001+.067*leaf),.691+(long?.679:.481)*v,r+.032*leaf*(1.-Math.abs(w)),1.-.28*Math.abs(w)];
    });
    a.rod(brass,[0,.721,.121],[0,1.137,.205],.006,.009,5);
    if(j%3===0){
      a.light(0,.457,1.11,0xffc875,1.49,.69);
      a.light(0,.71,.436,0x88e7ff,.954,.792);
    }
  }
  q.orb(lit(0xffc153,1.51),0,1.24,0,.188,.188,.188,28);
  q.ring(gold,0,1.236,0,.191,.008,false);
  for(let i=0;i<5;i++)q.at(0,1.24,0,i*PI/5).ring(brass,0,0,0,.191,.004,true,32);
  q.flare(0,1.264,.165,0xffb942,1.87);
  q.light(0,1.24,0,0xffb440,1.937,1.4);
}

function ground(p,rand){
  landform(p,coast,0,0,1.02,-.33,1.06,grass,rand,true);
  landform(p,ridge,0,-6.51,2.4,1.02,1.047,paint(0x837b56,22),rand);
  landform(p,groveHill,-12.71,-4.26,1.38,1.02,1.08,grass,rand);
  for(const stair of stairs)steps(p,stair);
  for(const s of sides){
    const [outer,inner,eastWest]=plazaPath(s);
    trail(p,outer,1.016,1.036);
    trail(p,inner,1.11,1.04+s*.001);
    trail(p,eastWest,.756,1.037+s*.001,false);
    pool(p,s*5.033,-.67,1.48,rand);
  }
  trail(p,paths[0],2.42,1.048,false);
  trail(p,paths[1],1.932,1.032);
  trail(p,paths[2],1.018,1.033);
  trail(p,paths[3],.997,1.034);
  trail(p,paths[4],.79,1.045,false);
  // Stone landings connect the contour of each hill to the first tread.
  const first=p.batch.indexCount;
  p.box(ivory,0,2.385,-1.546,3.112,.056,.421);
  p.box(ivory,-11.52,1.359,-.046,1.958,.064,.294);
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
  floorSince(p,first);
  for(const port of ports)jetty(p,...port.base,port.planks,port.angle,port.w);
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
      const color=pick([0x655752,0x786453,0x6f5a4f,0x524948],rand);
      outcrop(q.at(u,0,v,a).scale(radius,.96*height,radius),color,0,.092,0,1,1,1,1,i,true);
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
// Terraces on the two offshore landings rise above a narrow littoral shelf.
function landing(p,{x,z,r,y,dock},rand){
  const q=p.at(x,0,z);
  q.cyl(sand,0,.003,0,r*1.106,r*.973,.241,48);
  q.cyl(rock,0,(y+.039)*.5,0,r*.981,r*.88,y-.143,48);
  const first=p.batch.indexCount;
  q.cyl(dock===3?grass:sand,0,y-.033,0,r*.909,r*.88,.066,50);
  floorSince(p,first);
  for(let i=0;i<21;i++){
    const a=TAU*i/21;
    if(dock===3?cos(a)>.889:sin(a)<-.85)continue;
    const X=r*sin(a),Z=r*cos(a);
    rockery(q,X,.163,Z,rand(.174,.473),rand);
    if(i%2===0)shrubs(q,X*.848,y,Z*.853,rand(.154,.327),rand,jade);
  }
  if(dock===4){
    for(const side of sides){
      palm(q,.436*side,y,-.606,rand(1.72,2.48),rand);
      q.rod(linen,[.375*side,y+.33,-.625],[.436*side,y+.417,-.606],.008);
      q.light(.436*side,y+.149,-.64,0xffb636,1.047,1.18);
    }
    q.patch(paint(linen,26),22,9,(u,v)=>[(u-.5)*.75,y+.33-.22*sin(PI*u)+.042*cos(2*PI*v),-.625+(v-.5)*.305*sin(PI*u)]);
    stringLights(q,[-.42,y+1.053,-.645],[.432,y+1.192,-.654],.162,.106,0xffb44a);
    palm(q,.877,y,.317,1.65,rand);
  }else{
    for(const s of sides){
      palm(q,1.037*s,y,-.736,rand(1.85,2.34),rand);
      q.light(1.036*s,y+.14,-.694,0x70edaf,1.214,1.036);
    }
  }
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
  for(const island of shoreIslands)landing(p,island,rand);
  for(const [x,z,r] of islets){
    if(shoreIslands.some(s=>s.x===x))continue;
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
export function landscape({collision=false}={}){
  return [ground,rear,shoreline,planting].map((fn,i)=>{
    const b=new Batch(65536);
    b.environment=fn.name;
    // The walk grid keeps the original collision hulls and footprints.
    b.detail=!collision&&(fn===ground||fn===planting);
    b.weathered=!collision&&(fn===rear||fn===shoreline);
    fn(b.root,random(928+570*i));
    return b.finish();
  });
}

