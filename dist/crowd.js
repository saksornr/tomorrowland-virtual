import {tidalGuests} from './tidal.js';
import {obstruction} from './camera-visibility.js';
import {residents,leads,byTag} from './leads.js';
import {T,PI,TAU,sides,cos,sin,sqrt,random,pick,rgb,clamp,tint,Batch,paint} from './model.js';
import {stages} from './data.js';
import {passages} from './passages.js';
import {guestSpace} from './routes.js';
import {neighbors} from './neighbors.js';
import {Encounters} from './encounter.js';
import {portrait,portraitShader} from './portraits.js';
import {palette} from './production.js';
import {head} from './lighting.js';
import {lane,rake} from './geography.js';
const wardrobe=[0x15121b,0x0e161d,0xfffdf7,0x151323,0x34343d,0x111014,0xceb098,0x1d232c,0xffb44f,0x181826,0x982c46,0xe05847,0x355982,0xd88c29,0x1f1925,0xf8faff,0x37432c,0x8d2640,0xc79587,0x007e75,0xf2f8ff,0x20212b,0xf7f9ff,0xf6eed8,0x191719,0x1a2025,0xfff6e3,0x353139];
const skins=[0xf8bc8d,0xc78056,0x7d422f,0x9b5c3b,0xd58e64,0xe9b18e,0xffcca6,0xbb7453,0x532d27,0xe7a879,0xd69b6a,0xb66243];
const hair=[0x251c1b,0x1f1920,0x372127,0x231e25,0x854b29,0x15131c,0x43241d,0xa6743f,0x985932,0x331f1a,0x1c141a,0x14111a,0x302023];
const accent=[0xff7dd3,0xffd44a,0x72f5ff,0xff6859,0xb9ff67];
function distribute(field,counters,terrain){
  const rand=random(9297292);
  const zones=Array.from({length:7},()=>[]);
  function person(zone,x,y,z,rot,h=rand(.189,.242),chill=false){
    const c=rgb(tint(pick(wardrobe,rand),rand(.85,1.08)));
    const s=rgb(pick(skins,rand)),d=rgb(pick(hair,rand));
    const v=rand(),posture=rand();
    // Small pockets of dancers move together, with fewer hands aloft on
    // the outer terraces. Reuse the pose seed to keep the layout stable.
    const energy=.097*sin(x*4.2+sin(z*6.1))+.061*cos(z*3.284-x*.95);
    const mood=posture+energy-(zone===6?.173:zone===0?0:.075);
    const one=v*23%1<.5?1:2;
    const afternoon=mood<.139?0:mood<.69?one:3;
    const procession=mood<.414?0:mood<.894?one:3;
    const arms=chill?0:procession+afternoon*4;
    const bend=rand(),look=rot+rand(-.883,.883)*(zone===5?.222:1);
    const spill=field.at(x,y+.15,z,.134,.787,.392);
    const extra=v<.211?1:v<.312?2:v<.387?3:v<.551?4:0;
    zones[zone].push([x,y,z,h,cos(look),sin(look),rand(.774,1.133),rand(.82,1.173),...c,...s,...d,arms,bend,rand(0,TAU),extra,...rgb(pick(accent,rand)),...spill]);
  }
  for(const [i,stage] of stages.entries()){
    const {x,y,z,angle}=stage,c=cos(angle),s=sin(angle);
    const main=i===0;
    const stand=(a,b,rot=0)=>{
      const X=x+c*a+s*b,Z=z-s*a+c*b;
      if(i===1&&(Z>-.048||X> -9.046||X< -14.54))return;
      if(i===3&&Z>10.329||i===4&&Z>11.28)return;
      if(main&&lane(a,b))return;
      person(i,X,y+(main?.012:.01),Z,angle+rot);
    };
    // Short staggered ranks break into small groups towards the edges.
    const w=main?5.37:2.345,rows=main?36:20,stride=main?.099:.114;
    for(let j=0;j<rows;j++){
      const b0=(main?1.934:1.964)+j*(main?.1:.108);
      const k=j/rows;
      for(let m=-Math.round(w/stride);m<=Math.round(w/stride);m++){
        const a=(m+(j%2)*.48)*stride+rand(-.029,.029);
        const b=b0+rand(-.041,.041)+.024*cos(m*.3+j*.2);
        const r=Math.abs(a)/w;
        const radius=(main?2.26:1.65);
        if(r>1.-(main?.277:.452)*k**3 || (r>.81&&k<.053))continue;
        if(main&&Math.abs(a)>3.16&&b>4.836-.086*Math.abs(a))continue;
        if(main&&Math.abs(a)<.143+.021*k&&b>=3.722)continue;
        if(!main&&Math.abs(a)<.078&&k>.551)continue;
        if(rand()<.032+.073*r+.18*k**3+.17*k*sin(m*.61+j*.67))continue;
        stand(a,b,Math.atan2(a,b+radius)*.73);
      }
    }
    if(main){
      for(const side of [-1,1])for(let j=0;j<15;j++)
        stand(side*(.323+j*.16),5.371+rand(-.17,.306));
    }
  }
  for(let i=0;i<12;i++)for(let j=-8;j<=8;j++){
    if(Math.abs(j)<2||rand()<.46)continue;
    person(5,j*.154+rand(-.032,.032),2.415-(i+.465)*1.362/12,-1.339+(i+.465)*1.705/12,rand(-.43,.43));
  }
  // Spectators and staff beside the wings and down the slope beyond the
  // island's compact dance floor when viewing the full performance.
  for(let j=0;j<123;j++){
    const z=1.935+j*.109;
    for(let k=-81;k<=81;k++){
      const a=.104*(k+(j%2)*.5)+rand(-.035,.035);
      const b=z+rand(-.049,.058)+.042*sin(a*5.67);
      if(Math.abs(a)<5.499&&b<5.712){
        const row=(b-1.934)/3.6;
        if(Math.abs(a)<5.41*(1.-.261*row**3)&&
          !(Math.abs(a)>3.161&&b>4.836-.086*Math.abs(a)))continue;
      }
      if(Math.abs(a)>8.21-.313*sin(.91*b)||Math.abs(a)<.094&&b<5.98||rand()<.125+.06*sin(a*4.61)*cos(b*5.5))continue;
      if(Math.abs(a)>4.212&&b<2.223||lane(a,b))continue;
      if(b>=9.631&&Math.abs(a)>7.993+.296*sin(.71*b)||b>14.31+cos(a*2.15)*.41&&rand()<.63)continue;
      const st=stages[0];
      person(6,a,st.y+.013+rake(a,b),b+st.z,Math.atan2(a,b+3.)*.81,rand(.189,.242)*(1.+Math.min(.091,Math.max(0,b-8)*.017)));
    }
  }
  const paths=[
    [[0,.52],[.11,2.126],[1.986,4.173],[0,7.613],[0,12.318]],
    [[.114,1.463],[-1.997,4.274],[-.286,7.331]],[[.072,9.764],[-2.357,8.139],[-4.256,5.078],[-7.374,3.194],[-10.934,.507]],
    [[.74,9.639],[3.091,6.157],[4.511,4.891],[8.038,2.854],[9.349,-1.835],[8.917,-5.764]],
    [[2.446,7.548],[4.021,9.56],[6.761,10.319],[9.732,9.918],[11.411,7.098],[11.74,4.369],[16.982,2.847]],
    [[-8.901,2.294],[-6.064,6.124],[-7.492,8.619],[-10.013,9.584],[-13.766,8.003]],
    [[-15.673,1.019],[-13.146,.651],[-10.242,.665]]
  ];
  for(const path of paths){
    const spline=new T.CatmullRomCurve3(path.map(([x,z])=>new T.Vector3(x,1.047,z)));
    const n=Math.round(spline.getLength()*6.38);
    for(let i=0;i<n;i++){
      const point=spline.getPoint((i+.5)/n),v=spline.getTangent((i+.5)/n);
      const width=rand(-.361,.361);
      if(rand()<.32)continue;
      person(5,point.x+width*v.z,point.y,point.z-width*v.x,Math.atan2(v.x,v.z)+(rand()>.5?PI:0),rand(.191,.245),true);
    }
  }
  if(terrain){
    // Leave a corridor across the gate and keep the walking routes off
    // counters, planters and solid props. Match the shoe contact discs.
    zones[5]=zones[5].filter(row=>{
      const [x,,z]=row;
      if(!terrain.valid(x,z,1.04)||Math.abs(x)<.543&&z>9.76&&z<11.73)return false;
      row[1]=terrain.floor(x,z)+.0006;
      return true;
    });
    // A guest's row number is also the saved friend and photo ID. Give
    // the original guests on the throwing lines a spot beside the stand
    // without reordering, dropping anyone or advancing the random stream.
    for(const row of zones[5]){
      const [x,y,z]=row;
      if(guestSpace(x,z))continue;
      nearby:for(let d=.084;d<1;d+=.063)for(let i=0;i<16;i++){
        const a=i*PI/8,px=x+sin(a)*d,pz=z+cos(a)*d;
        if(!guestSpace(px,pz)||!terrain.valid(px,pz,y))continue;
        if(zones[5].some(other=>other!==row&&(other[0]-px)**2+(other[2]-pz)**2<.127**2))continue;
        row[0]=px;row[1]=terrain.floor(px,pz)+.0006;row[2]=pz;
        break nearby;
      }
    }
  }
  // Friends wait together off the main walking lines. Leave an opening
  // towards the path so they can see a visitor stop to dance. Each pair
  // is close enough for the conversation solver to exchange glances.
  function friends(x,z,yaw){
    const space=rand(.063,.084);
    for(const side of sides){
      const a=x+side*space*cos(yaw),b=z-side*space*sin(yaw);
      if(terrain&&!terrain.valid(a,b))continue;
      const y=terrain?terrain.floor(a,b)+.0006:1.047;
      person(5,a,y,b,yaw+side*rand(.472,.863),rand(.198,.236),true);
      // Reserved part of the route seed range for standing guests.
      zones[5].at(-1)[18]=rand(.018,.331);
    }
  }
  // Stand beside the stall. From the entrance both the job giver and
  // the approach to the grass must be visible between these two pairs.
  friends(-.916,11.31,-2.54);friends(-.244,11.049,2.521);
  friends(.687,10.187,1.992);
  friends(-.414,5.719,-2.392);friends(.526,5.742,2.366);
  friends(-.339,8.263,-2.632);friends(.469,8.39,2.219);
  friends(-5.198,9.819,-2.657);friends(-4.387,9.738,2.284);
  friends(4.413,4.673,-2.429);
  friends(10.235,-6.656,-2.983);friends(11.117,-6.274,2.113);
  if(terrain){
    friends(18.973,-5.748,-2.063);
    friends(-17.915,-12.99,-2.441);
  }
  // New residents stay at the end of the interactive stream. Existing
  // friends keep their offsets, as do the saved names and photo records.
  if(terrain)for(const p of residents){
    if(!terrain.valid(p.x,p.z))continue;
    person(5,p.x,terrain.floor(p.x,p.z)+.0006,p.z,p.yaw,p.height,true);
    const guest=zones[5].at(-1);
    guest.splice(4,13,cos(p.yaw),sin(p.yaw),.744,.849,...rgb(p.shirt),...p.tone,...p.roots);
    guest[18]=.206;
    guest[19]=p.seed;
    guest[20]=p.tag;
    guest.splice(21,3,...rgb(p.accent));
  }
  for(const {x,y,z,yaw,shop} of counters){
    person(5,x,y,z,yaw,rand(.214,.233),true);
    const row=zones[5].at(-1);
    row[4]=cos(yaw);row[5]=sin(yaw);
    row.splice(8,3,...rgb(shop?0x167682:0x24274e));
    row[20]=5;
    row.splice(21,3,...rgb(0xffcf6c));
  }
  return zones;
}

// Project neighbouring shoulder and head silhouettes along the two main
// light directions. A ray at body height y clears a sphere when
// y > centre + sqrt(radius² - lateral²) * sqrt(1+slope²) - distance*slope.
// Store that limiting height, not a fixed shadow, so a waving hand or
// jumping spectator can rise into the light without new per-frame tests.
function shadeCrowd(rows,stage){
  const grid=new Map(),cell=.237;
  for(const actor of rows){
    const key=Math.floor(actor[0]/cell)+Math.floor(actor[2]/cell)*256;
    if(!grid.has(key))grid.set(key,[]);
    grid.get(key).push(actor);
  }
  function silhouette(h,side,d,slope,factor){
    if(d<=0||side>.135*h)return 0;
    const r=side/h;
    const head=r<.078?.917+factor*sqrt(.078**2-r*r):0;
    const shoulders=.716+factor*sqrt(Math.max(0,.135**2-r*r));
    return Math.max(head,shoulders)*h-d*slope;
  }
  for(const actor of rows){
    const [x,y,z,h]=actor;
    const key=Math.floor(x/cell)+Math.floor(z/cell)*256;
    const dx=stage.x-x,dz=stage.z-z,dist=Math.max(.001,sqrt(dx*dx+dz*dz));
    const lx=dx/dist,lz=dz/dist,slope=clamp((stage.y+1.93-y)/dist,.112,.96);
    const factor=sqrt(1+slope*slope);
    let sun=0,show=0,crowding=0;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const nearby=grid.get(key+256*i+j);
      if(!nearby)continue;
      for(const neighbor of nearby){
        if(actor===neighbor)continue;
        const a=neighbor[0]-x,b=neighbor[2]-z,r2=a*a+b*b;
        if(r2>cell*cell)continue;
        const rise=neighbor[1]-y,size=neighbor[3];
        crowding+=clamp(1-r2/.024)*clamp((rise+size)/h,0,1.2);
        sun=Math.max(sun,rise+silhouette(size,Math.abs(a*.629-b*.778),-a*.778-b*.629,.789,1.274));
        show=Math.max(show,rise+silhouette(size,Math.abs(a*lz-b*lx),a*lx+b*lz,slope,factor));
      }
    }
    // Two pairs of suspended line arrays interrupt direct light. Project
    // their outlines onto the audience, softening with receiver distance.
    let rig=1;
    if(stage===stages[0]&&dz<0){
      for(const [column,depth] of [[1.41,1.36],[3.92,1.05]]){
        const gap=-dz-depth;
        if(gap<0)continue;
        const sunOffset=Math.abs(Math.abs(x-1.236*gap)-column);
        if(gap<1.91&&gap>.65)sun=Math.max(sun,h*1.18*clamp((.355-sunOffset)/.21));
        const edge=Math.abs(Math.abs(x)*depth/-dz-column);
        rig*=1-.59*clamp((.283+gap*.027-edge)/(.153+gap*.032));
      }
    }
    actor.push(sun/h,show/h,1-.32*clamp(crowding*.201),rig);
  }
}

const part=(slot,joint=0)=>paint(0xffffff,slot,joint/50);
function outline(p,m,profile,n){
  p.patch(m,n,profile.length-1,(u,v,i,k)=>{
    const [y,w,d,z=0]=profile[k];
    return [w*sin(TAU*u),y,d*cos(TAU*u)+z];
  });
}
// Under fourteen pixels tall, preserve the three-dimensional silhouette
// and articulated pose with tapered triangles. Each person retains their
// own colour, movement, lighting and depth even on slow devices.
function distantDancer(){
  const b=new Batch(64),p=b.root;
  outline(p,part(2),[[.003,.077,.064],[.476,.151,.124]],3);
  outline(p,part(1),[[.436,.152,.129],[.792,.192,.164]],3);
  outline(p,part(0),[[.782,.069,.065],[.929,.099,.112]],3);
  outline(p,part(3),[[.869,.089,.092],[.991,.079,.081]],3);
  for(const s of sides){
    const x=.117*s;
    p.rod(part(0,1),[x,.733,0],[x,.94,0],.052,.039,3,true);
    p.rod(part(0,2),[x,.918,0],[x,1.149,0],.042,.028,3,true);
  }
  return b.finish().geometry;
}
// The arm meshes are authored in a raised bind pose. Elbows and wrists are
// articulated in the vertex stage using each person's pose, beat and reach.
function anatomy(detail,mid=false,close=false){
  const b=new Batch(1200),p=b.root;
  const skin=part(0),shirt=part(1),pants=part(2),hair=part(3);
  const n=detail?14:4;
  if(detail){
    for(const s of [-1,1]){
      const leg=p.at(s*.061,0,s*.017,-s*.094);
      outline(leg,skin,[[.029,.022,.024],[.072,.021,.026,.004],[.096,.024,.029,.002],
        [.146,.033,.039,.001],[.181,.037,.042,-.004],[.223,.033,.035,-.014],
        [.254,.035,.036,-.021],[.299,.043,.045,-.022]],9);
      outline(leg,pants,[[.232,.046,.049,-.021],[.239,.048,.05,-.021],
        [.248,.047,.049,-.02],[.316,.052,.059,-.021],[.414,.063,.071,-.01],[.514,.058,.064]],10);
      outline(leg,part(6),[[0,.027,.059,-.025],[.009,.034,.073,-.03],[.016,.034,.073,-.03],
        [.031,.033,.068,-.027],[.042,.032,.054,-.018],[.056,.029,.038,-.003],
        [.061,.024,.031,-.001],[.058,.021,.027]],12);
    }
    outline(p,pants,[[.394,.099,.066],[.464,.123,.083],[.54,.091,.062]],n);
    outline(p,shirt,[[.462,.12,.071],[.512,.116,.079],[.554,.101,.07],[.595,.096,.067],[.637,.101,.075],[.693,.116,.084,-.013],[.731,.129,.082,-.005],[.762,.122,.071],[.782,.099,.056],[.798,.061,.05],[.806,.043,.042]],n);
    outline(p,skin,[[.77,.056,.046],[.80,.038,.037],[.837,.032,.033],[.861,.034,.035],[.884,.036,.034]],12);
    portrait(p);
    // A festival laminate hangs in front of the chest on two fabric
    // straps. Retain the badge in the bind pose to print in local UVs.
    for(const s of sides){
      const ribbon=part(9);
      p.rod(ribbon,[s*.034,.798,.027],[s*.038,.795,-.046],.004,.004,5,true);
      p.rod(ribbon,[s*.038,.795,-.046],[s*.041,.753,-.079],.004,.004,5,true);
      p.rod(ribbon,[s*.041,.753,-.079],[s*.029,.691,-.103],.004,.004,5,true);
      p.rod(ribbon,[s*.029,.691,-.103],[s*.006,.618,-.103],.004,.004,5,true);
    }
    p.box(part(10),0,.583,-.093,.054,.077,.004);
    // Long hair, tied hair and the cap share the head's orientation.
    outline(p,part(3,4),[[.551,.02,.009,.092],[.586,.037,.02,.096],[.621,.057,.028,.086],[.677,.076,.039,.084],[.728,.077,.042,.066],[.803,.062,.046,.045],[.876,.059,.051,.033],[.921,.054,.046,.033],[.966,.041,.041,.026]],15);
  }else if(mid){
    // At stand-to-stage distances the head silhouette and clothing still
    // read clearly. Fine fingers and headphone details become sub-pixel.
    for(const s of sides){
      p.rod(skin,[s*.071,.035,0],[s*.061,.247,0],.023,.04,4,true);
      p.rod(pants,[s*.062,.215,0],[s*.057,.482,0],.046,.069,5,true);
    }
    outline(p,pants,[[.396,.109,.074],[.504,.11,.081]],6);
    outline(p,shirt,[[.446,.124,.078],[.567,.101,.066],[.738,.134,.081],[.769,.101,.079],[.809,.041,.059]],close?9:6);
    outline(p,skin,[[.769,.041,.047],[.831,.04,.043],[.88,.066,.078,-.006],[.953,.065,.071]],close?9:6);
    outline(p,hair,[[.857,.058,.043,.034],[.923,.07,.081,.006],[.972,.061,.068],[.997,.018,.02],[.998,0,0]],close?9:6);
    outline(p,part(3,4),[[.581,.057,.027,.073],[.718,.083,.046,.063],[.905,.075,.043,.044]],close?8:5);
    if(close){
      for(const s of sides){
        p.orb(skin,s*.064,.896,0,.011,.019,.013,5);
        p.orb(part(7),s*.031,.916,-.069,.037,.017,.011,5);
        p.orb(part(1,1),.117*s,.741,0,.041,.039,.047,6);
      }
      p.orb(skin,0,.891,-.081,.014,.021,.015,6);
    }
    p.orb(part(3,5),0,.985,.031,.056,.051,.059,5);
    p.cyl(part(4,6),0,.955,0,.091,.077,.067,7,1,true);
    p.orb(part(4,6),0,.935,-.041,.093,.009,.105,7);
  }else{
    outline(p,pants,[[.003,.087,.061],[.467,.129,.082]],4);
    outline(p,shirt,[[.436,.123,.091],[.759,.148,.099],[.811,.056,.052]],5);
    outline(p,skin,[[.789,.044,.051],[.911,.083,.08]],4);
    outline(p,hair,[[.869,.071,.082],[.961,.086,.083],[1,.026,.029]],5);
  }
  for(const s of sides){
    const x=.117*s;
    const arm=(code,joint,a,d,r,r2)=>p.rod(part(code,joint),[x,a,0],[x,d,0],r,r2,detail?10:close?6:3,true);
    if(detail){
      const axis=p.at(x);
      outline(axis,part(1,1),[[.701,0,0],[.705,.02,.023],[.718,.035,.039],[.736,.043,.048],
        [.752,.044,.049],[.769,.043,.046],[.793,.04,.043],[.813,.04,.043],
        [.817,.041,.043],[.824,.041,.042],[.825,.034,.037]],12);
      outline(axis,part(0,1),[[.825,.034,.037],[.848,.034,.039,-.001],[.877,.032,.036,-.003],
        [.894,.028,.03,-.002],[.908,.026,.027],[.918,.026,.028],[.924,.027,.028]],12);
      outline(axis,part(0,2),[[.924,.027,.028],[.932,.027,.029],[.944,.028,.03,.001],
        [.958,.03,.032,.002],[.976,.029,.03,.002],[.995,.026,.026,.001],
        [1.028,.02,.021],[1.052,.018,.016],[1.076,.019,.013]],12);
      arm(4,2,1.035,1.047,.0227,.0218);
      arm(6,2,1.049,1.053,.021,.0205);
      p.orb(part(0,2),x,1.091,0,.026,.037,.015,10);
      for(let j=-1.5;j<=1.5;j++){
        const tip=1.161-.009*Math.abs(j-.38*s);
        const base=[x+j*.0117,1.106,0],joint=[x+j*.014,1.125,-.0003];
        const distal=[x+j*.0156,1.125+(tip-1.129)*.57,-.0008];
        const end=[x+j*.017,tip-.004,-.0016+.0006*j];
        p.rod(part(0,2),base,joint,.0069,.0062,6);
        p.rod(part(0,2),joint,distal,.0063,.0056,6);
        p.rod(part(0,2),distal,end,.0057,.0049,6);
        p.orb(part(0,2),...end,.0049,.005,.0049,6);
      }
      p.rod(part(0,2),[x-s*.013,1.081,0],[x-s*.039,1.112,-.008],.01,.006,6);
      // Only the right hand films. The shader collapses any handset
      // on the left to a point, even during a wave.
      if(s>0){
        p.box(part(7,3),x,1.125,.028,.05,.101,.008);
        p.box(part(5,3),x,1.125,.035,.043,.094,.004);
      }
    }else if(close){
      arm(1,1,.731,.826,.042,.038);
      arm(0,1,.821,.936,.037,.028);
      arm(0,2,.912,.989,.027,.029);
      arm(0,2,.989,1.078,.029,.019);
      arm(4,2,1.038,1.051,.023,.023);
      p.orb(part(0,2),x,1.093,0,.026,.039,.016,6);
      for(let j=-1;j<=1;j++)p.rod(part(0,2),
        [x+j*.014,1.108,0],[x+j*.021,1.164-.013*Math.abs(j),-.008],.008,.006,4,true);
      p.rod(part(0,2),[x-s*.01,1.081,0],[x-s*.039,1.112,-.008],.009,.005,4,true);
      if(s>0)p.box(part(5,3),x,1.125,.034,.051,.101,.009);
    }else if(mid){
      arm(1,1,.728,.829,.047,.039);
      arm(0,1,.815,.939,.043,.029);
      arm(0,2,.921,1.074,.032,.022);
      arm(4,2,1.041,1.055,.025,.024);
      p.orb(part(0,2),x,1.104,.003,.029,.055,.017,5);
      if(s>0)p.box(part(5,3),x,1.121,.034,.056,.106,.009);
    }else{
      arm(0,1,.727,.94,.048,.03);
      arm(0,2,.921,1.147,.035,.021);
      if(s>0)p.box(part(5,3),x,1.115,.034,.056,.106,.009);
    }
  }
  return b.finish().geometry;
}
const vertex=head+tidalGuests+`
  uniform vec4 response;
  attribute vec3 surface;
  #ifdef CROWD_FADE
    attribute vec3 gait;
  #else
    attribute vec2 gait;
  #endif
  attribute vec4 place,orient,state,shelter;
  attribute vec3 shirt,skin,hair,accessory,spill,stageColor;
  varying vec3 color,skinTone;
  varying vec4 traits;
  varying vec3 localP;
  varying float vDepth,worldHeight,portraitIndex;
  #ifdef CROWD_FADE
    varying float vFade;
  #endif
  #ifdef GPU
    varying vec3 worldN;
  #endif
  void main(){
    #ifdef CROWD_FADE
      vFade=gait.z;
    #endif
    float slot=surface.x,part=surface.y;
    bool bare=state.w==1.||state.w==2.||(state.w==4.&&state.y<.54);
    if(bare&&part==1.&&slot==1.)slot=0.;
    if(slot==0.&&part==0.&&position.y<.31&&state.y>.662)slot=2.;
    traits=vec4(slot,part,state.z,state.y);
    skinTone=skin;
    localP=position;
    vec3 P=position,N=normal;
    float seed=state.z;
    float style=fract(seed*7.491);
    float longCut=float(state.w==1.||state.w==2.||style<.156);
    portraitIndex=floor(fract(seed*21.756)*8.)+8.*longCut;
    // Most of the crowd has an open face. Frames occasionally catch the show.
    if(slot==7.&&part==0.&&style<.751)P=vec3(0.,.923,0.);
    float f=phase*6.2831853+seed*.49;
    float activeShow=1.-night*(1.-cue);
    float watching=mod(state.x,4.),dancing=floor(state.x*.25);
    float calm=1.-mix(step(.5,watching),step(.5,dancing),activeShow);
    float sway=sin(phase*3.14159+seed*2.)*motion;
    float dance=motion*(.052+.071*energy+.069*playing)*(1.-.57*calm);
    // The first few neighbours react directly. Farther rows copy them
    // after a short delay. Individual timings avoid a rigid stadium wave.
    float rally=0.;
    float age=t-response.z;
    if(response.w>.5&&age<5.3&&motion>.5){
      float range=length(place.xz-response.xy);
      float delay=age-.17-.598*range-.314*fract(seed*2.913);
      float crest=smoothstep(.0,.513,delay)*(1.-smoothstep(1.64,2.79,delay));
      rally=crest*(1.-smoothstep(1.26,3.17,range))*step(.187,fract(seed*5.71));
      dance+=rally*.071;
    }
    // The operator's wave travels out from the apron to the back row.
    // The same front drives wrists, arm lifts and a pool of reflected light.
    float cascade=0.;
    if(deskCue.x>.5&&deskCue.z<4.8){
      float lag=deskCue.z-.194*(place.z+5.36)-.141*fract(seed*2.913);
      cascade=smoothstep(.0,.342,lag)*(1.-smoothstep(.728,1.267,lag));
      rally=max(rally,cascade);
      dance+=cascade*.063*motion;
    }
    bool crew=state.w==5.;
    float stroll=crew?0.:length(gait.xy);
    dance*=1.-stroll;
    float jump=max(0.,sin(f))*(.026+.43*dance)*(1.-stroll)*motion;
    if(crew){dance*=.15;jump=0.;}
    if(slot==8.){
      // Leave the skull below the thinnest animated hair tufts.
      float crown=smoothstep(.94,.977,P.y);
      P.xz*=1.-.213*crown;
      P.y-=.005*crown;
    }
    if(slot==3.){
      // A shorter undercut, curls or a swept crown share the same scalp.
      float tuft=fract(seed*4.732);
      float top=smoothstep(.86,.997,P.y);
      if(state.w==3.||crew)P.y=min(P.y,.951);
      else if(part<4.){
        float wave=sin(P.x*66.+seed*2.51)*cos(P.z*104.+seed);
        float swept=sin(P.x*24.+seed*.64);
        float crown=fract(seed*17.37);
        float nape=(1.-smoothstep(.836,.89,P.y))*smoothstep(.018,.058,P.z);
        P.y+=top*(.002+.009*tuft+.006*wave+.007*swept);
        P.y+=nape*(.043*(crown-.68)+.009*wave);
        P.x+=top*(.006*swept+.002*wave);
        P.z+=top*(.011*tuft+.0038*wave);
        P.xz*=1.051+(.031+.028*crown)*wave+.046*top*crown;
      }
    }
    if((slot==1.||slot==9.||slot==10.)&&part==0.){
      float chest=sin(P.y*56.+P.z*20.+seed)+.33*sin(P.x*55.+.98*seed);
      P.z+=.0031*chest;
      P.x*=1.+.029*chest-.071*state.y;
      P.z-=longCut*.013*smoothstep(.45,.71,P.y)*(1.-smoothstep(.72,.80,P.y));
      if(slot==10.)P.z-=(position.y-.583)*.278;
      if(slot>=9.){
        float swing=1.-smoothstep(.558,.79,P.y);
        P.x+=swing*(.009*sin(seed*18.)+.076*dance*cos(f));
        P.z-=swing*(.009+.038*jump);
        if(fract(seed*7.787)<.623)P=vec3(0.,.71,0.);
      }
    }
    if(part==4.){
      float ends=1.-smoothstep(.556,.875,P.y);
      P.x+=.008*sin(P.y*34.+seed*.31)+.005*cos(P.z*31.+seed)+.024*ends*sin(seed*3.15);
      P.y+=ends*(.153*state.y+.017*sin(P.x*157.+seed)-.036*fract(seed*3.42));
    }
    if(part>3.5){
      if((part==4.&&state.w!=1.)||(part==5.&&state.w!=2.)||(part==6.&&state.w!=3.&&!crew))P=vec3(0.,.898,0.);
    }else if(part>0.){
      float side=sign(P.x);
      vec2 poses=vec2(watching,dancing);
      vec2 raises=side>0.?step(vec2(1.5),poses):mod(poses,2.);
      float lifted=mix(raises.x,raises.y,activeShow);
      // Independent shoulder azimuths and elbows. Depending on the pose a
      // wrist can turn inward, follow the beat or hold a phone towards the DJ.
      float roll=fract(seed*1.946+.736*side);
      float outward=fract(state.y+.177*side+seed*.317);
      float device=lifted*step(.821,state.y)*step(.5,side);
      lifted=mix(lifted,1.,rally*step(.231,roll));
      float a=mix(2.98-.437*roll,.117+1.384*roll,lifted)+dance*sin(phase*1.571+seed+side)*1.071;
      float b=mix(1.78+1.24*state.y,mix(-.813,1.034,outward),lifted)+dance*sin(phase*3.14+seed);
      float az=mix(.446,1.654,fract(seed*.737+side*.374));
      float bz=mix(-.427,1.884,fract(seed*.939+.283*side));
      bz=mix(1.405+.72*roll,bz,lifted);
      if(device>.5){a=.556+.49*roll;b=.28*state.y;az=1.073;bz=1.99;}
      float reach=.973+.117*outward;
      float h=P.y-.744;
      vec3 upper=vec3(side*sin(a)*cos(az),cos(a),-sin(a)*sin(az));
      vec3 lower=vec3(side*sin(b)*cos(bz),cos(b),-sin(b)*sin(bz));
      if(crew){
        float hello=side>.0?gait.x:0.;
        upper=normalize(mix(vec3(side*.29,-1.,-.516),vec3(.617,-.23,-.785),hello));
        lower=normalize(mix(vec3(-side*.27,-.131,-1.),vec3(.38*sin(9.4*t+seed),.958,-.339),hello));
      }
      if(stroll>.001){
        // Opposite arm and leg swing. A light elbow bend carries through
        // even at mid-stance, with small differences in stride and reach.
        upper=normalize(mix(upper,vec3(side*.143,-1.,side*gait.x*.394),stroll));
        lower=normalize(mix(lower,vec3(side*.061,-.952,side*gait.x*.374-.331),stroll));
      }
      vec3 elbow=.18*upper*reach;
      float span=(h-.18)*reach;
      // Integrate the tangent over a short bend at the elbow. Both sides
      // of the joint share one ring, without intersecting rigid tubes.
      float u=sat(.5+span/.084);
      float after=max(span-.042,0.)+.042*u*u;
      vec3 offset=elbow+upper*(span-after)+lower*after;
      vec3 arm=normalize(mix(upper,lower,u));
      float swivel=(roll-.5)*2.66;
      vec3 right=normalize(cross(upper,vec3(sin(swivel),0.,cos(swivel))));
      vec3 axis=cross(upper,arm);
      vec3 tilt=cross(axis,right);
      right=normalize(right+tilt+cross(axis,tilt)/max(.0001,1.+dot(upper,arm)));
      span=0.;
      if(part==3.){
        offset=elbow+lower*.167*reach;span=(h-.347)*reach;
        arm=normalize(vec3(.11*sin(seed*9.31),1.,.091));
        right=normalize(cross(arm,vec3(0.,0.,1.)));
      }
      vec3 face=normalize(cross(right,arm));
      mat3 limb=mat3(right,arm,face);
      vec3 rest=vec3(P.x-.117*side,span,P.z);
      if(bare&&part==1.&&surface.x==1.){
        rest.xz*=1.-.151*smoothstep(.74,.81,position.y);
        if(position.y>.811){
          rest.xz=normalize(rest.xz/vec2(.034,.037))*vec2(.034,.037);
          N=normalize(vec3(rest.x,0.,rest.z*.852));
        }
      }
      if(part==2.&&P.y>1.10){
        float style=fract(seed*4.71+side*.733);
        float index=step(.013,-side*rest.x);
        float point=step(.59,style)*(1.-step(.876,style));
        float grip=max(device,step(.516,style)-point*index);
        float tip=smoothstep(1.111,1.154,P.y);
        rest.x*=1.+tip*(.421*roll-.297*grip);
        // Integrate the knuckles along an arc, keeping the thickness
        // of each fingertip as the hand curls into a fist or points.
        float finger=max(0.,P.y-1.109)*reach;
        float bend=mix(6.8,61.+5.*side*sign(rest.x),grip);
        if(device>.5)bend=-32.;
        float arc=finger*bend;
        vec2 unit=vec2(sin(arc),cos(arc));
        rest.yz+=(unit-vec2(0.,1.))*(1./bend+rest.z)-vec2(finger,0.);
        N.yz=mat2(unit.y,-unit.x,unit.x,unit.y)*N.yz;
      }
      P=vec3(.117*side,.744,0.)+offset+limb*rest;
      N=limb*N;
      if(part==3.&&device<.5)P=vec3(0.,.71,0.);
    }
    if(part==0.||part>3.5){
      float headTurn=smoothstep(.801,.844,P.y);
      float pitch=headTurn*(.016+.239*fract(seed*3.87)+.043*sway+.019*motion*sin(t*1.68+seed));
      if(crew)pitch=headTurn*(.021+.132*sin(6.27*t+seed)*gait.x);
      mat2 nod=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch));
      P.yz=vec2(.87,0.)+nod*(P.yz-vec2(.87,0.));N.yz=nod*N.yz;
      float yaw=headTurn*(.404*sin(seed*4.79)+.752*sway*dance+.068*motion*sin(t*.723+seed*6.8));
      if(crew)yaw=headTurn*(gait.y+.056*motion*sin(t+seed));
      mat2 turn=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw));
      P.xz=turn*P.xz;N.xz=turn*N.xz;
      P.x+=headTurn*.015*cos(seed*3.271);
      P.z-=headTurn*(.009+.013*state.y);
    }
    float skull=part==0.||part>3.5?smoothstep(.791,.856,position.y):0.;
    float size=1.025+.077*fract(seed*9.281);
    P.x*=mix(orient.z,size-.061*longCut,skull);
    P.z*=mix(orient.w,size,skull);
    if(stroll>.001){
      float lift=max(.0,sign(position.x)*gait.y);
      if(part==0.&&P.y<.514){
        float reach=smoothstep(.0,.46,.516-P.y);
        float swing=sign(position.x)*gait.x;
        P.z-=reach*swing*.181;
        P.z-=.063*lift*max(0.,1.-abs(P.y-.251)*4.);
        P.y+=reach*reach*(.081*lift+.012*swing*swing);
      }
      P.y+=smoothstep(.03,.47,P.y)*(.016*abs(gait.y)-.013*abs(gait.x));
      P.x+=.014*gait.x*smoothstep(.1,.53,P.y);
    }
    float torso=smoothstep(.088,.669,P.y);
    P.y+=torso*motion*.003*sin(t*1.672+seed*4.);
    P.x+=torso*dance*sway*.56;
    P.z+=torso*dance*.313*cos(f*.52);
    // Bend at the knees to absorb each landing instead of stretching the
    // neck. A small fraction of a jump carries through to the heels.
    P.y+=jump*(.23+.77*smoothstep(.0,.47,P.y));
    mat2 rot=mat2(orient.x,-orient.y,orient.y,orient.x);
    P.xz=rot*P.xz;N.xz=rot*N.xz;
    vec3 world=place.xyz+P*place.w;
    vec3 pigment=skin*vec3(.97,.951,.94);
    if(slot==8.){
      float line=.951-.078*smoothstep(-.05,.057,position.z);
      pigment=mix(pigment,hair,smoothstep(line-.003,line+.003,position.y));
    }
    if(slot==1.){
      pigment=shirt;
      if(state.w==4.&&position.y<.639&&position.y>.595)pigment=accessory;
    }else if(slot==2.)pigment=mix(vec3(.071,.079,.16),shirt*.62,state.y*.774);
    else if(slot==3.)pigment=hair;
    else if(slot==4.)pigment=part==6.?mix(vec3(.262,.197,.258),shirt,.752):accessory;
    else if(slot==6.)pigment=vec3(.76,.71,.69);
    else if(slot==7.)pigment=vec3(.045,.04,.071);
    else if(slot==9.)pigment=accessory*.91;
    else if(slot==10.)pigment=mix(accessory,vec3(.79,.86,.99),.44);
    vec4 view=viewMatrix*vec4(world,1.);
    vec3 V=normalize(cameraPosition-world);
    N=normalize(vec3(N.x/orient.z,N.y,N.z/orient.w));
    #ifdef GPU
      worldN=N;
    #endif
    float rim=pow(1.-sat(dot(N,V)),2.1);
    float sky=.5+.5*N.y;
    float surfaceHeight=P.y;
    float solar=smoothstep(-.057,.064,surfaceHeight-shelter.x);
    float portals=smoothstep(-.112,.152,surfaceHeight-shelter.y)*shelter.w;
    float shoulder=smoothstep(.59,1.093,surfaceHeight);
    float skyAccess=mix(shelter.z,1.,shoulder);
    float occ=skyAccess*(.334+.666*smoothstep(.174,.95,surfaceHeight));
    if(part==0.)occ*=1.-.427*(1.-smoothstep(.824,.909,position.y))*smoothstep(.736,.808,position.y);
    if(part==1.||part==2.){
      occ*=1.-.117*(1.-smoothstep(.0,.027,abs(position.y-.924)));
      occ*=1.-.23*(1.-smoothstep(.716,.771,position.y));
    }
    // Very small silhouettes cannot resolve the tight highlights of a
    // nearby ear or hand. Retain their average colour as they recede.
    float closeUp=smoothstep(19.,118.,pixels*place.w/max(.1,-view.z));
    float skinMask=slot==0.||slot==8.?1.:0.;
    float hairMask=slot==3.?1.:0.;
    float visibleRim=rim*(.31+.69*closeUp);
    vec3 sunAxis=sunKey;
    float sunlight=solar*sat(dot(N,sunAxis));
    vec3 albedo=pigment*(1.-.074*hairMask);
    vec3 daylight=vec3(.387,.429,.47)+vec3(.303,.338,.397)*sky;
    daylight+=sunlight*vec3(.922,.734,.454);
    vec3 sunSpec=vec3(1.,.746,.433)*solar*
         (visibleRim*(.089+.315*hairMask+.161*skinMask)+sunlight*sunlight*.149);
    // Soft transmission through backlit ears, shoulders and fingertips.
    sunSpec+=skinMask*vec3(.18,.059,.027)*sat(.88-dot(sunAxis,V))*
             (sunlight*.5+solar*visibleRim)*smoothstep(.777,1.1,P.y);
    float blue=cue*theater;
    float pulse=.827+.264*thump+.157*energy;
    vec3 pool=mix(spill,vec3(.059,.516,.912)*length(spill),blue);
    vec3 showAxis=normalize(mix(vec3(-orient.y,.417,-orient.x),vec3(-place.x,1.73,-7.6-place.z),theater));
    float diffuse=sat(dot(N,showAxis)*.581+.419);
    float sweep=.5+.5*sin(world.x*1.139-world.z*1.76+sin(world.z*1.72+t*.263)+phase*.227);
    float wash=smoothstep(.477,.992,sweep);
    float zone=.5+.5*sin(world.x*3.429+world.z*.827+sin(world.z*2.44));
    float energyIn=(.52+.36*zone+.557*wash)*pulse*portals*theater;
    vec3 show=mix(mix(vec3(1.,.622,.337),vec3(.962,.922,.913),zone),
                  vec3(.054,.618,1.27),blue);
    // The coloured perimeter rigs illuminate the shoulders and hands
    // that actually clear the neighbouring head silhouettes.
    vec3 gel=stageColor*stageColor*portals*(1.-theater)*pulse;
    float band=smoothstep(.24,.81,wash+.259*zone);
    float gloss=pow(sat(dot(N,normalize(showAxis+V))),15.);
    vec3 stageRim=gel*(.247+.748*band)*(.146*sky+.331*visibleRim+.228*gloss)*shoulder;
    vec3 skyFill=mix(vec3(.203,.19,.213),vec3(.113,.141,.447),blue)+
                  mix(vec3(.269,.309,.373),vec3(.067,.195,.471),blue)*sky;
    skyFill=mix(skyFill,vec3(.137,.193,.361)+vec3(.151,.224,.422)*sat(dot(N,moonDirection)),nightfall*(1.-theater));
    vec3 moon=skyFill+show*energyIn*(.253+.734*diffuse)+pool*pulse*(.5+.204*portals+.102*blue);
    vec3 glint=show*energyIn*((.041+.073*blue)*shoulder+.31*visibleRim+.211*visibleRim*playing);
    glint+=mix(vec3(.908,.519,.301),vec3(.172,.356,.632),blue)*
             (.091*sunlight+visibleRim*.13)*sky;
    moon+=gel*diffuse*(.39+.66*band);
    float blueWash=tidalWash(world);
    float pearlFacing=sat(.35+.65*dot(N,tidalEdge(world,blueWash)));
    stageRim+=vec3(.036,.278,.422)*blueWash*visibleRim*shoulder*pearlFacing;
    moon+=vec3(.013,.109,.191)*blueWash*(1.-.5*sky);
    vec3 litCloth=albedo*moon+glint+stageRim;
    // Grazing fibres reflect the key above the darker mass of the hair.
    float sheen=pow(sat(1.-abs(dot(N,V))),2.4)*shoulder*hairMask;
    litCloth+=show*sheen*portals*theater*(.076+.109*wash);
    litCloth*=1.-.21*hairMask-.048*skinMask;
    litCloth*=mix(vec3(1.),vec3(.47,.91,1.09),blue);
    color=occ*mix(albedo*(daylight+.116*pool)+sunSpec,litCloth,night);
    // The work light inside the awning stays on during the day. The brim
    // and the counter shade the eyes and lower half of the shirt.
    if(crew){
      float fill=(.198+.374*diffuse)*smoothstep(.417,.824,P.y);
      color+=albedo*vec3(1.,.821,.606)*fill*(1.-.28*night);
    }
    if(slot==7.&&part==0.){
      float shine=pow(sat(dot(reflect(-V,N),showAxis)),7.);
      color=vec3(.059,.042,.064)+(.34*visibleRim+.74*shine)*mix(vec3(.71,.81,1.),mix(stageColor,show,theater),night);
    }
    if(slot==4.&&part!=6.)color+=accessory*(.074+night*(.175+.271*thump+rally*.87));
    if(cascade>.001){
      vec3 crest=mix(vec3(1.,.511,.11),vec3(.14,.717,1.),cue);
      color+=crest*cascade*shoulder*(.219+.661*visibleRim+.291*sky);
      if(slot==4.&&part==2.)color+=crest*cascade*2.31;
    }
    if(slot==5.){
      float exposure=.543+.499*fract(seed*2.67);
      color=mix(vec3(.991,.877,.784),vec3(.638,.859,1.),blue)*exposure;
    }
    worldHeight=world.y;vDepth=-view.z;gl_Position=projectionMatrix*view;

  }`;
const fragment=head+portraitShader+`
  varying vec3 color,skinTone;
  varying vec4 traits;
  varying vec3 localP;
  varying float vDepth,worldHeight,portraitIndex;
  #ifdef CROWD_FADE
    varying float vFade;
  #endif
  #ifdef GPU
    varying vec3 worldN;
  #endif
  // Roll off the brightest channel and apply its gain to the other two.
  // Compressing channels independently bleaches a face under a follow spot.
  vec3 complexion(vec3 light){
    vec3 tone=skinTone*vec3(1.,.934,.861);
    const vec3 luma=vec3(.24,.66,.1);
    float energy=dot(luma,light)/max(.093,dot(luma,tone));
    float warmth=(1.-night*cue)*mix(.52,.413,night);
    vec3 c=mix(light,tone*energy,warmth);
    float peak=max(c.r,max(c.g,c.b));
    float high=max(0.,peak-.537);
    return c*((peak-high+high/(1.+1.951*high))/max(.001,peak));
  }
  void main(){
    // Complementary coverage keeps opaque depth and colour in agreement.
    #ifdef CROWD_FADE
      float grain=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
      if(vFade>0.&&grain>=vFade)discard;
      if(vFade<0.&&grain< -vFade)discard;
    #endif
    vec3 c=color;
    if(vDepth<5.41){
      float slot=floor(traits.x+.5);
      float part=floor(traits.y+.5);
      vec2 tex=localP.xy*vec2(71.,56.)+traits.z*48.;
      if(slot==3.){
        // Turn each lock down the scalp, keeping the grain finer than
        // the broader waves and breaking up the elliptical highlights.
        float sweep=sin(localP.y*44.+traits.z*1.16+localP.x*14.);
        float slope=.87*cos(traits.z*2.22);
        float strandX=atan(localP.x,max(.002,localP.z+.034))*13.6;
        if(part==4.)strandX=localP.x*134.;
        vec2 hairUV=vec2(strandX+slope*(localP.y-.93)*56.+traits.z*18.,tex.y);
        float curls=noise(hairUV*vec2(.87,1.86)+.439*sweep);
        float locks=noise(hairUV*vec2(1.57,.823)+.82*curls+.433*sweep);
        float strand=noise(hairUV*vec2(6.43,1.41)+2.68*locks+.973*sweep);
        c*=.291+.731*strand+.206*curls+.416*locks;
        float shiny=pow(max(0.,strand),3.)*curls;
        c+=vec3(.237,.19,.138)*shiny*(1.-cue*.641);
      }else if(slot==1.){
        vec2 cloth=vec2(localP.x+localP.z*.31,localP.y);
        float grain=noise((cloth+traits.z)*vec2(563.,326.));
        float folds=noise(cloth*vec2(52.,16.)+traits.z*17.+localP.z*8.);
        float waist=1.-smoothstep(.051,.21,abs(localP.y-.521));
        float tuck=sin(localP.y*126.+localP.x*56.+folds*3.43);
        float hem=traits.y>.5?.818:.478;
        float seam=1.-smoothstep(.001,.003,abs(localP.y-hem));
        c*=.784+.288*folds+.122*grain+.114*tuck*waist-.159*seam;
        if(traits.w<.118)c+=.106*pow(max(0.,sin((localP.y+.007*folds)*113.)),8.);
        if(traits.y<.5){
          // Rounded collar and shoulder seams, driven by the undeformed
          // surface so dancers carry the stitching with them.
          float ring=localP.y-.792+max(0.,-localP.z)*.213-localP.x*localP.x*2.31;
          c*=1.-.32*smoothstep(-.003,.002,ring);
          c+=.05*(1.-smoothstep(.0004,.0018,abs(ring+.003)));
          float edge=abs(localP.x)-.109+max(0.,localP.y-.736)*.453;
          c*=1.-.133*(1.-smoothstep(.001,.004,abs(edge)))*smoothstep(.638,.721,localP.y);
        }
        // Embroidered shoulder seams and a few back prints.
        if(traits.y<.5&&localP.z>.01){
          vec2 uv=vec2(localP.x,localP.y-.691)*15.;
          float radius=length(uv);
          float a=atan(uv.y,uv.x);
          if(traits.w>.69){
            float t=abs(localP.x-.031+(localP.y-.6)*.389);
            c*=.297+.703*smoothstep(.01,.012,t);
            c+=.093*(1.-smoothstep(.0007,.0012,abs(t-.008)));
          }else if(traits.w>.33&&traits.w<.46){
            float print=1.-smoothstep(.04,.09,abs(radius-.793));
            print+=step(abs(radius-.458-.14*cos(a*8.)),.042);
            c=mix(c,vec3(.847,.756,.653)*(.64+.238*folds),print);
          }else if(traits.w>.23&&traits.w<.31){
            float line=1.-smoothstep(.784,.816,abs(uv.x));
            float print=1.-smoothstep(.054,.071,abs(uv.y-.231*sin(uv.x*4.67)));
            c+=mix(vec3(.76,.181,.263),vec3(.101,.604,.926),abs(uv.x))*print*line;
          }
        }
      }else if(slot==8.){
        // Tame highlights on the front row before recovering the high
        // frequency detail in the eyes and faces from the albedo atlas.
        c=portraitLight(complexion(c),localP,floor(portraitIndex+.5));
      }else if(slot==0.){
        c=complexion(c)*(.984+.032*noise(tex*4.51));
        if(part==1.)c*=.942+.058*smoothstep(.812,.857,localP.y);
        if(part==2.){
          c*=.75+.25*smoothstep(.004,.014,abs(localP.y-1.043));
          float joint=1.-smoothstep(.001,.006,abs(localP.y-1.124));
          float palm=smoothstep(1.062,1.106,localP.y);
          c*=vec3(1.,1.-.067*joint-.044*palm,1.-.061*joint-.055*palm);
        }
      }else if(slot==2.){
        float denim=noise((localP.xy+localP.z*vec2(.7,.3))*vec2(249.,399.));
        float fold=sin(localP.y*142.+localP.x*57.+localP.z*38.);
        float weight=1.-smoothstep(.021,.109,abs(localP.y-.25));
        c*=.921+.154*denim+.132*weight*fold;
      }else if(slot==6.&&traits.y<.5){
        float side=sign(localP.x);
        float toe=localP.z-.017*side;
        float top=smoothstep(.013,.017,localP.y);
        float lace=step(.25,cos(727.*toe))*smoothstep(-.092,-.081,toe)*(1.-smoothstep(-.052,-.037,toe));
        c*=mix(.854,traits.w>.431?.171:.704,top);
        c+=.237*top*lace;
      }else if(slot==10.){
        vec2 badge=(localP.xy-vec2(0.,.583))/vec2(.054,.077);
        float core=1.-smoothstep(.424,.489,max(abs(badge.x),abs(badge.y)));
        float strip=1.-smoothstep(.034,.071,abs(badge.y+.114));
        float foil=1.-smoothstep(.013,.039,abs(length(badge-vec2(0.,.165))-.158));
        float bars=step(.36,sin(132.*badge.x))*step(badge.y,-.244);
        c=c*(.248+core*(.318+.606*strip-.264*bars))+.319*foil*vec3(1.,.788,.417);
      }else if(slot==5.){
        vec2 loc=vec2((localP.x-.117)/.043,(localP.y-1.125)/.094);
        c=mix(vec3(.892,.466,.17),vec3(.049,.327,.81),cue);
        float alley=abs(loc.x+.137*loc.y);
        float screen=smoothstep(.137,.741,noise(vec2(loc.x*9.,loc.y*4.1)+traits.z));
        float sky=(1.-smoothstep(.122,.281,abs(loc.y-.242)));
        c=mix(c,vec3(.427,.667,.871),sky*(1.-night));
        if(loc.y<.216&&loc.y>-.195){
          float arch=1.-smoothstep(.162,.187,length(vec2(alley,loc.y-.01)));
          c=vec3(.064,.051,.073)+c*screen*(.376+.897*arch);
        }
        if(loc.y<-.126)c*=.173+.517*screen;
        if(abs(loc.y)>.307)c*=.068;
        if(abs(loc.y-.267)<.027&&abs(loc.x)<.143)c=vec3(1.,.136,.061);
        if(length(loc-vec2(0.,-.40))<.086)c=vec3(.94);
        c+=vec3(.038,.047,.086);
      }
    }
    #ifdef GPU
      gNormal=normalize(worldN)*(gl_FrontFacing?1.:-1.);gRoughness=.72;gSpecular=vec3(.04);gClass=3.;gReflect=0.;
    #endif
    gl_FragColor=vec4(finish(atmosphere(c,vDepth,worldHeight)),1.);
  }
`;
function shadows(zones,uniforms){
  const g=new T.BufferGeometry(),p=[],a=[],idx=[];
  let i=0;
  const ring=Array.from({length:6},(_,j)=>[cos(j*PI/3),sin(j*PI/3)]);
  for(const rows of zones)for(const [x,y,z,h] of rows){
    p.push(x,y+.004,z);a.push(0,0,.832);
    for(let j=0;j<6;j++){
      // A compact pool of contact shade after dark. In daylight extend
      // the shadow's far edge away from the sun, keeping the feet fixed.
      const [u,v]=ring[j],stretch=h*(.277+.272*u);
      p.push(x+(.778*u-.629*v)*h*.426,y+.004,z+(.629*u+.778*v)*h*.426);
      a.push(.778*stretch+.091*h*v,.629*stretch-.113*h*v,0);
      idx.push(i,i+1+j,i+1+(j+1)%6);
    }
    i+=7;
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('penumbra',new T.Float32BufferAttribute(a,3));g.setIndex(idx);
  return new T.Mesh(g,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec3 penumbra;
      uniform float night;
      uniform vec3 sunKey;
      varying float v;
      void main(){
        vec2 dir=-sunKey.xz/max(.001,length(sunKey.xz));
        vec2 turn=vec2(dot(dir,vec2(.778,.629)),dot(dir,vec2(-.629,.778)));
        vec3 p=position;
        p.xz+=mat2(turn,vec2(-turn.y,turn.x))*penumbra.xy*(1.-night);
        v=penumbra.z;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying float v;void main(){float a=v;
      #ifdef GPU
      a=a*(2.-a);
      #endif
      gl_FragColor=vec4(.033,.016,.07,a);}`}));
}
// Keep the current mesh within 6% of either side of a boundary. Batch 4
// is the smallest silhouette, so it sits below batch 0 in detail order.
const threshold=(size,last,level)=>size*(last===-1?1:last!==4&&last>=level?.94:1.06);
export function crowdDetail(height,last,far,mid,near,tiny,mixing){
  if(tiny&&height<threshold(14,last,0))return 4;
  if(height<threshold(far,last,1))return 0;
  if(height<threshold(mid,last,2))return 1;
  return mixing||height<threshold(near,last,3)?2:3;
}

export function audience(scene,field,uniforms,terrain,counters=[],people=null,crossFade=false){
  const zones=distribute(field,counters,terrain);
  shadeCrowd(zones[0].concat(zones[6]),stages[0]);
  for(let i=1;i<6;i++)shadeCrowd(zones[i],stages[i]||stages[0]);
  const response=new T.Vector4(0,0,0,0);
  const shader={uniforms:{...uniforms,response:{value:response}},vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide};
  const material=new T.ShaderMaterial(shader);
  // Keep discard out of the opaque program for everyone else.
  const dither=crossFade&&new T.ShaderMaterial({...shader,defines:{CROWD_FADE:1}});
  const shapes=[anatomy(false),anatomy(false,true),anatomy(false,true,true),anatomy(true),distantDancer()];
  const stride=36;
  const regions=zones.map((rows,zone)=>{
    const a=new Float32Array(stride*rows.length);
    const gel=rgb(palette[zone]??0);
    rows.forEach((row,j)=>{
      a.set(row,j*stride);
      a.set(gel,j*stride+31);
    });
    return a;
  });
  // Compact visible actors into a few instance buffers only when the camera
  // moves. Static batches for Lite and the moving dancers share each LOD.
  function group(shape,layer,fade=false){
    const width=fade?stride+1:stride;
    const g=new T.InstancedBufferGeometry();
    for(const n of ['position','normal','surface'])g.setAttribute(n,shape.attributes[n]);
    g.setIndex(shape.index);
    const mesh=new T.Mesh(g,fade?dither:material);
    mesh.frustumCulled=false;
    mesh.layers.set(layer);
    scene.add(mesh);
    const batch={mesh,capacity:0,buffer:null};
    // Reuse the visible list and the previous GPU order. Keep the guest ID
    // independent of its transient instance slot, including during fades.
    const rows=[],weights=[];
    let size=0,previous;
    batch.add=(zone,k,weight)=>{
      rows[size]=(zone<<20)+k;
      if(fade)weights[size]=weight;
      size++;
    };
    batch.allocate=n=>{
      if(batch.capacity){
        // Replace geometry so that Three.js can release the previous VBOs.
        const old=mesh.geometry;
        mesh.geometry=new T.InstancedBufferGeometry();
        for(const field of ['position','normal','surface'])mesh.geometry.setAttribute(field,shape.attributes[field]);
        mesh.geometry.setIndex(shape.index);
        old.dispose();
      }
      const geom=mesh.geometry;
      const capacity=2**Math.ceil(Math.log2(Math.max(64,n)));
      const floats=new Float32Array(capacity*width);
      const buffer=new T.InstancedInterleavedBuffer(floats,width).setUsage(T.DynamicDrawUsage);
      let offset=0;
      for(const [name,k] of Object.entries({place:4,orient:4,shirt:3,skin:3,hair:3,state:4,accessory:3,spill:3,shelter:4,stageColor:3,gait:fade?3:2})){
        geom.setAttribute(name,new T.InterleavedBufferAttribute(buffer,k,offset));offset+=k;
      }
      batch.buffer=buffer;
      batch.capacity=capacity;
      previous=new Int32Array(capacity).fill(-1);
    };
    batch.invalidate=()=>previous?.fill(-1);
    batch.flush=()=>{
      const n=size;size=0;
      mesh.visible=!!n;
      if(n>batch.capacity)batch.allocate(n);
      mesh.geometry.instanceCount=n;
      if(!n)return;
      const buffer=batch.buffer,dst=buffer.array;
      let first=n,last=-1;
      for(let j=0;j<n;j++){
        const id=rows[j],src=regions[id>>20],k=id&0xfffff,at=j*width;
        // Only position, heading and gait can change after dressing.
        if(!fade&&previous[j]===id&&dst[at]===src[k]&&dst[at+1]===src[k+1]&&dst[at+2]===src[k+2]&&
          dst[at+4]===src[k+4]&&dst[at+5]===src[k+5]&&dst[at+34]===src[k+34]&&dst[at+35]===src[k+35])continue;
        previous[j]=id;
        if(j<first)first=j;
        last=j;
        for(let c=0;c<stride;c++)dst[at+c]=src[k+c];
        if(fade)dst[at+stride]=weights[j];
      }
      if(last<0)return;
      // Extend a pending range when the Lite scenery pass was cached.
      const pending=buffer.updateRanges[0];
      if(pending){
        const end=Math.max(pending.start+pending.count,(last+1)*width);
        pending.start=Math.min(pending.start,first*width);pending.count=end-pending.start;
      }else buffer.addUpdateRange(first*width,(last-first+1)*width);
      buffer.needsUpdate=true;
    };
    return batch;
  }
  const batches=shapes.flatMap(g=>[group(g,0),group(g,1)]);
  const blends=crossFade?shapes.map(g=>group(g,0,true)):[];
  blends[0]?.allocate(1); // A real layout for idle compilation.
  const frustum=new T.Frustum(),clip=new T.Matrix4(),priorClip=new T.Matrix4();
  const visible=regions.map(data=>new Uint8Array(data.length/stride));
  const rest=shadows(zones.slice(1,5),uniforms),slope=shadows([zones[6]],uniforms);
  const promenade=shadows([zones[5]],uniforms);
  const floor=shadows([zones[0]],uniforms);
  for(const m of [rest,slope,floor])m.layers.set(1);
  scene.add(floor,rest,promenade,slope);
  // Only one avatar can be active. Hide the matching resident and
  // restore its contact shadow immediately when swapping characters.
  const shade=promenade.geometry.attributes.penumbra;
  const gateSlots=new Map();
  for(const lead of leads){
    if(lead.tag==null)continue;
    const index=zones[5].findIndex(row=>row[20]===lead.tag);
    if(index>=0)gateSlots.set(lead,{index,opacity:shade.getZ(7*index)});
  }
  let absent;
  const makeSpace=passages(regions,stride,[floor,rest,rest,rest,rest,promenade,slope],terrain);
  const social=new Encounters(regions,stride,makeSpace,terrain);
  const castGroup=cast=>neighbors(scene,uniforms,cast,regions,stride,response,makeSpace.turns,social);
  let guests=people?castGroup(people):null;
  // Free Roam can take a guest out of the crowd, animate them as a puppet
  // and return them later. Hide their contact shade in the meantime.
  const away=new Map(),floors=[floor,rest,rest,rest,rest,promenade,slope];
  function shadeOf(i,k){
    let first=0;
    for(let j=0;j<i;j++)if(floors[j]===floors[i])first+=regions[j].length/stride;
    return [floors[i].geometry.attributes.penumbra,7*(first+k/stride)];
  }
  const greetings=new Map();
  const counterStart=regions[5].length-counters.length*stride;
  let atCounters=false;
  function welcome(player){
    const crew=regions[5],now=uniforms.t?.value||0;
    atCounters=true;
    for(let k=counterStart;k<crew.length;k+=stride){
      const dx=crew[k]-player.x,dz=crew[k+2]-player.z;
      const d=Math.hypot(dx,dz),c=crew[k+4],s=crew[k+5];
      const front=(dx*s+dz*c)/Math.max(.001,d);
      const strength=clamp((2.351-d)/1.134)*clamp((front-.12)*2.24);
      crew[k+35]=strength*clamp(Math.atan2(dx*c-dz*s,dx*s+dz*c),-.931,.931);
      if(strength<.01)greetings.delete(k);
      if(strength>.48&&!greetings.has(k))greetings.set(k,now);
      const t=now-(greetings.get(k)??now);
      crew[k+34]=(uniforms.motion?.value??0)*strength*clamp(t*3.28)*clamp((2.39-t)*2.1);
    }
  }
  const detail=regions.map(data=>new Int8Array(data.length/stride));
  // Only the instance upload gains a fade value. Social and photo IDs
  // still point into the same 36-float rows, even during a transition.
  const from=crossFade&&detail.map(a=>new Int8Array(a.length));
  const changed=detail.map(a=>new Float32Array(a.length));
  const seen=detail.map(a=>new Uint32Array(a.length));
  const lastEye=new T.Vector3(),lastLook=new T.Vector3(),look=new T.Vector3();
  let previousMode=-1,frame=0;
  const draw=(camera,quality,concert,visitor=null,travel=false,mixing=false,anchor=camera.position)=>{
    const pov=!!visitor;
    const player=visitor?.mode?visitor:null;
    const ring=player?.world?.byId?.brawl?.ring;
    if(player?.walking)welcome(player);
    else if(atCounters){
      atCounters=false;
      greetings.clear();
      for(let k=counterStart;k<regions[5].length;k+=stride)regions[5][k+34]=regions[5][k+35]=0;
    }
    const slot=gateSlots.get(player?.lead);
    if(slot!==absent){
      if(absent)shade.setZ(7*absent.index,absent.opacity);
      if(slot)shade.setZ(7*slot.index,0);
      shade.needsUpdate=true;
      absent=slot;
    }
    const hidden=slot?slot.index*stride:-1;
    makeSpace(visitor,player||anchor,concert,uniforms.motion?.value?uniforms.t?.value??0:0,social.current,hidden);
    rest.visible=promenade.visible=!concert;slope.visible=concert;
    const view=camera.matrixWorldInverse,e=view.elements,eye=camera.position;
    const sound=guests?.sound;
    sound?.reset();
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,view));
    const planes=frustum.planes;
    const fixed=clip.equals(priorClip);
    priorClip.copy(clip);
    const mode=quality*16+(concert?8:0)+(travel?4:0)+(mixing?2:0)+(pov?1:0);
    camera.getWorldDirection(look);
    const cut=draw.cut||mode!==previousMode||lastEye.distanceToSquared(eye)>4||lastLook.dot(look)<.5;
    // Keep the one-second hold even when drawing only the new detail level.
    const now=uniforms.t?.value,hold=quality>0&&uniforms.motion?.value>0&&Number.isFinite(now);
    lastEye.copy(eye);lastLook.copy(look);frame++;
    draw.fading=draw.cut=false;
    if(cut){
      for(const levels of detail)levels.fill(-1);
      previousMode=mode;
    }
    const far=[27,23,18][quality],mid=[64,46,39][quality],near=[143,101,82][quality];
    for(let i=0;i<regions.length;i++){
      const data=regions[i];
      if(i!==0&&((i===6)!==concert))continue;
      // Footprints move with their owners. A changed floor invalidates
      // only that zone's frustum tests, never sound or interaction checks.
      const mask=visible[i],version=floors[i].geometry.attributes.position.version;
      const reuse=fixed&&!cut&&i!==5&&mask.version===version;
      if(!reuse)mask.fill(0);
      mask.version=version;
      actor:for(let k=0;k<data.length;k+=stride){
        const x=data[k],y=data[k+1],z=data[k+2],h=data[k+3];
        if(i===5&&k===hidden||away.size&&away.has((i<<20)+k))continue;
        if(ring&&Math.abs(x-ring.spot.x)<ring.halfSize&&Math.abs(z-ring.spot.z)<ring.halfSize)continue;
        const center=y+.606*h;
        if(sound&&pov&&Math.abs(x-eye.x)<.734&&Math.abs(center-eye.y)<.398&&
          (x-eye.x)**2+(z-eye.z)**2<.734**2)sound.hear(i,k);
        const depth=-(e[2]*x+e[6]*center+e[10]*z+e[14]);
        if(depth<camera.near-h*.724)continue;
        if(!pov&&eye.y<y+.39&&(x-eye.x)**2+(z-eye.z)**2<.401**2)continue;
        const index=k/stride;
        if(reuse&&mask[index]){
          if(mask[index]===1)continue;
        }else{
          mask[index]=1;
          for(let j=0;j<6;j++){
            const {normal:n,constant:c}=planes[j];
            // Conservative capsule including elbows and the held phone.
            if(x*n.x+center*n.y+z*n.z+c < -h*(.725+.136*Math.abs(n.y)))continue actor;
          }
          mask[index]=2;
        }
        // From the lighting platform we see the backs of the audience
        // above the row in front. Size detail to that visible silhouette
        // and reserve individual facial geometry for the eye-level lens.
        const height=uniforms.pixels.value*h*(mixing?.661:1)/Math.max(.17,depth);
        const last=detail[i][index],continuous=hold&&last!==-1&&seen[i][index]===frame-1;
        let age=continuous?now-changed[i][index]:Infinity;
        const lod=age<1?last:crowdDetail(height,last,far,mid,near,travel||mixing,mixing);
        detail[i][index]=lod;
        // A recorded wave crosses every row. Keep its participants out
        // of the Lite scenery cache even when the lens is stationary.
        const layer=quality!==0||mixing||i===5||k%(stride*5)===0||depth<1.92?0:1;
        const batch=batches[2*lod+layer];
        const fade=player&&depth<1.55?obstruction(eye,player,x,y,z,h,i===5?byTag.get(data[k+20])?.id:null):0;
        if(fade>=1)continue;
        if(guests&&pov&&depth<(i===5?4.37:2.52)&&guests.offer(data,k,i,depth,height,batch,quality,(x-eye.x)**2+(z-eye.z)**2,fade))continue;
        if(fade>.5)continue;
        if(hold){
          seen[i][index]=frame;
          if(!continuous)changed[i][index]=-2;
          else if(last!==lod){
            if(crossFade)from[i][index]=last;
            changed[i][index]=now;age=0;
          }
          if(crossFade&&age<.25){
            const old=blends[from[i][index]],next=blends[lod],weight=Math.max(.001,4*age);
            old.add(i,k,-weight);
            next.add(i,k,weight);
            draw.fading=true;
            continue;
          }
        }
        batch.add(i,k);
      }
    }
    guests?.update(quality,player);
    for(const group of batches)group.flush();
    for(const group of blends)group.flush();
  };
  draw.social=social;
  // Everyone within a radius on the same level. Pass an array to reuse it.
  draw.around=(x,z,radius,y=null,out=[])=>{
    out.length=0;
    for(let i=0;i<6;i++){
      const data=regions[i];
      for(let k=0;k<data.length;k+=stride){
        const dx=data[k]-x,dz=data[k+2]-z;
        if(dx*dx+dz*dz>radius*radius||y!=null&&Math.abs(data[k+1]-y)>.09)continue;
        const id=(i<<20)+k;
        if(away.has(id)||i===5&&player5(k))continue;
        out.push({id,x:data[k],y:data[k+1],z:data[k+2],height:data[k+3],
          heading:Math.atan2(data[k+5],data[k+4]),staff:data[k+20]===5,distance:Math.hypot(dx,dz)});
      }
    }
    return out;
  };
  const player5=k=>absent&&absent.index*stride===k;
  // Take one guest. Returns the look for Puppets.spawn plus their position,
  // or null for staff, a named character or somebody already away.
  draw.borrow=id=>{
    const i=id>>20,k=id&0xfffff,data=regions[i];
    if(!data||away.has(id)||data[k+20]===5||data[k+20]>=8||social.current?.position===id)return null;
    const [shade5,index]=shadeOf(i,k);
    away.set(id,shade5.getZ(index));
    shade5.setZ(index,0);shade5.needsUpdate=true;
    const at=k/stride*3,looks=social.roles?.[i].looks;
    const list=(o,n)=>Array.from(data.subarray(k+o,k+o+n));
    return {id,x:data[k],y:data[k+1],z:data[k+2],heading:Math.atan2(data[k+5],data[k+4]),
      face:looks?.[at]??1,hair:looks?.[at+1]??3,shades:!!looks?.[at+2],seed:data[k+19],height:data[k+3],
      shirt:list(8,3),tone:list(11,3),roots:list(14,3),accent:list(21,3)};
  };
  draw.giveBack=id=>{
    if(!away.has(id))return;
    const [shade5,index]=shadeOf(id>>20,id&0xfffff);
    shade5.setZ(index,away.get(id));shade5.needsUpdate=true;
    away.delete(id);
  };
  draw.join=cast=>{
    if(guests)return;
    guests=castGroup(cast);
    for(const batch of batches)batch.invalidate();
  };
  draw.animate=(camera,sounds)=>guests?.animate(camera,sounds,terrain);
  draw.population=concert=>regions.reduce((total,a,i)=>total+((i===0||(i===6)===concert)?a.length/stride:0),0);
  draw.cheer=(point,time)=>{
    if(point)response.set(point.x,point.z,time,1);
    else response.w=0;
  };
  return draw;
}
