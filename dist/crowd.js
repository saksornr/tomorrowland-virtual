import {T,PI,TAU,sides,cos,sin,sqrt,random,pick,rgb,clamp,tint,Batch,paint} from './model.js';
import {stages} from './data.js';
import {head} from './lighting.js';
import {lane,rake} from './geography.js';
const wardrobe=[0x15121b,0x0e161d,0xfffdf7,0x151323,0x34343d,0x111014,0xceb098,0x1d232c,0xffb44f,0x181826,0x982c46,0xe05847,0x355982,0xd88c29,0x1f1925,0xf8faff,0x37432c,0x8d2640,0xc79587,0x007e75,0xf2f8ff,0x20212b,0xf7f9ff,0xf6eed8,0x191719,0x1a2025,0xfff6e3,0x353139];
const skins=[0xf8bc8d,0xc78056,0x7d422f,0x9b5c3b,0xd58e64,0xe9b18e,0xffcca6,0xbb7453,0x532d27,0xe7a879,0xd69b6a,0xb66243];
const hair=[0x251c1b,0x1f1920,0x372127,0x231e25,0x854b29,0x15131c,0x43241d,0xa6743f,0x985932,0x331f1a,0x1c141a,0x14111a,0x302023];
const accent=[0xff7dd3,0xffd44a,0x72f5ff,0xff6859,0xb9ff67];
function distribute(field){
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
    const bend=rand(),look=rot+rand(-.883,.883);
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
    person(5,j*.154+rand(-.032,.032),2.409-i*1.37/12,-1.554+(i+.43)*1.907/12,rand(-.43,.43));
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
// The arm meshes are authored in a raised bind pose. Elbows and wrists are
// articulated in the vertex stage using each person's pose, beat and reach.
function anatomy(detail,mid=false,close=false){
  const b=new Batch(1200),p=b.root;
  const skin=part(0),shirt=part(1),pants=part(2),hair=part(3);
  const n=detail?14:4;
  if(detail){
    for(const s of [-1,1]){
      const leg=p.at(s*.061,0,s*.017);
      leg.rod(skin,[s*.018,.039,0],[0,.302,-.024],.022,.043,7);
      leg.rod(pants,[0,.235,-.02],[s*.002,.51,0],.047,.064,7);
      leg.orb(part(6),s*.017,.029,-.02,.034,.028,.071,7);
    }
    outline(p,pants,[[.394,.099,.066],[.464,.123,.083],[.54,.091,.062]],n);
    outline(p,shirt,[[.462,.12,.071],[.512,.116,.079],[.554,.101,.07],[.595,.096,.067],[.637,.101,.075],[.693,.116,.084,-.013],[.731,.129,.082,-.005],[.762,.122,.071],[.782,.099,.056],[.798,.061,.05],[.806,.043,.042]],n);
    outline(p,skin,[[.77,.065,.05],[.795,.046,.039],[.812,.039,.037,-.003],[.83,.043,.044,-.007],[.867,.048,.059,-.012]],12);
    outline(p,skin,[[.817,.028,.038,-.02],[.839,.052,.061,-.02],[.857,.061,.069,-.012],[.889,.064,.078,-.006],[.919,.064,.075],[.964,.056,.06],[.98,.023,.028]],14);
    p.orb(skin,0,.892,-.084,.016,.021,.018,6);
    for(const s of sides){
      p.orb(skin,s*.064,.893,.002,.011,.018,.012,8);
      p.orb(part(7),s*.031,.911,-.069,.037,.019,.012,6);
    }
    p.patch(hair,17,9,(u,v)=>{
      const a=TAU*u;
      const line=.926-.087*Math.max(0,cos(a))**.579-.021*Math.sin(a)**2;
      const y=line+v*(.999-line);
      const w=Math.sqrt(Math.max(.00005,1.-((y-.918)/.085)**2));
      return [.071*sin(a)*w,y,.081*cos(a)*w+.003];
    });
    p.orb(hair,0,.921,.024,.068,.069,.062,12);
    // Extra geometry is collapsed by the shader for hairstyles that omit it.
    outline(p,part(3,4),[[.551,.021,.009,.093],[.586,.039,.02,.096],[.621,.058,.028,.09],[.677,.083,.039,.086],[.728,.091,.049,.064],[.803,.076,.046,.048],[.876,.078,.051,.042],[.932,.071,.058,.039]],14);
    p.orb(part(3,5),0,.974,.031,.054,.057,.058,7);
    p.cyl(part(4,6),0,.949,0,.082,.079,.051,13);
    p.orb(part(4,6),0,.967,0,.082,.044,.084,14);
    p.orb(part(4,6),0,.923,-.06,.079,.007,.103,12);
    p.orb(part(6,6),0,1.011,0,.007,.005,.007,6);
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
      p.orb(part(1,1),x,.737,0,.043,.044,.049,10);
      arm(1,1,.737,.787,.043,.041);
      arm(1,1,.787,.824,.041,.038);
      arm(0,1,.819,.86,.037,.036);
      arm(0,1,.86,.918,.036,.027);
      p.orb(part(0,1),x,.922,0,.028,.032,.028,9);
      arm(0,2,.922,.969,.027,.029);
      arm(0,2,.969,1.006,.029,.025);
      arm(0,2,1.006,1.074,.025,.017);
      arm(4,2,1.035,1.047,.0227,.0218);
      arm(6,2,1.049,1.053,.021,.0205);
      p.orb(part(0,2),x,1.091,0,.026,.037,.015,10);
      for(let j=-1.5;j<=1.5;j++){
        const tip=1.161-.009*Math.abs(j-.38*s);
        const base=[x+j*.0117,1.107,0],joint=[x+j*.014,1.128,-.001];
        p.rod(part(0,2),base,joint,.0069,.0062,6);
        p.rod(part(0,2),joint,[x+j*.017,tip,-.007+.002*j],.0064,.0046,6);
      }
      p.rod(part(0,2),[x-s*.013,1.081,0],[x-s*.039,1.112,-.008],.01,.006,6);
      p.box(part(7,3),x,1.125,.028,.05,.101,.008);
      p.box(part(5,3),x,1.125,.035,.043,.094,.004);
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
      p.box(part(5,3),x,1.125,.034,.051,.101,.009);
    }else if(mid){
      arm(1,1,.728,.829,.047,.039);
      arm(0,1,.815,.939,.043,.029);
      arm(0,2,.921,1.074,.032,.022);
      arm(4,2,1.041,1.055,.025,.024);
      p.orb(part(0,2),x,1.104,.003,.029,.055,.017,5);
      p.box(part(5,3),x,1.121,.034,.056,.106,.009);
    }else{
      arm(0,1,.727,.94,.048,.03);
      arm(0,2,.921,1.147,.035,.021);
      p.box(part(5,3),x,1.115,.034,.056,.106,.009);
    }
  }
  return b.finish().geometry;
}
const vertex=head+`
  attribute vec3 surface;
  attribute vec4 place,orient,state,shelter;
  attribute vec3 shirt,skin,hair,accessory,spill;
  varying vec3 color;
  varying vec4 traits;
  varying vec3 localP;
  varying float vDepth;
  void main(){
    float slot=surface.x,part=surface.y;
    traits=vec4(slot,part,state.z,state.y);
    localP=position;
    vec3 P=position,N=normal;
    float seed=state.z;
    float f=phase*6.2831853+seed*.49;
    float activeShow=1.-night*(1.-cue);
    float watching=mod(state.x,4.),dancing=floor(state.x*.25);
    float calm=1.-mix(step(.5,watching),step(.5,dancing),activeShow);
    float sway=sin(phase*3.14159+seed*2.)*motion;
    float dance=motion*(.052+.071*energy+.069*playing)*(1.-.57*calm);
    float jump=max(0.,sin(f))*(.026+.43*dance);
    if(slot==3.){
      // A shorter undercut, curls or a swept crown share the same scalp.
      float tuft=fract(seed*4.732);
      float top=smoothstep(.86,.997,P.y);
      if(state.w==3.)P.y=min(P.y,.94);
      else if(part<4.){
        float wave=sin(P.x*66.+seed*2.51)*cos(P.z*104.+seed);
        float swept=sin(P.x*24.+seed*.64);
        float crown=fract(seed*17.37);
        float nape=(1.-smoothstep(.836,.89,P.y))*smoothstep(.018,.058,P.z);
        P.y+=top*(.003+.011*tuft+.012*wave+.014*swept);
        P.y+=nape*(.043*(crown-.68)+.009*wave);
        P.x+=top*(.009*swept+.0028*wave);
        P.z+=top*(.014*tuft+.0043*wave);
        P.xz*=1.+(.038+.047*crown)*wave+.046*top*crown;
      }
    }
    if(slot==1.&&part==0.){
      float chest=sin(P.y*56.+P.z*20.+seed)+.33*sin(P.x*55.+.98*seed);
      P.z+=.0031*chest;
      P.x*=1.+.029*chest-.071*state.y;
    }
    if(part==4.){
      float ends=1.-smoothstep(.556,.875,P.y);
      P.x+=.008*sin(P.y*34.+seed*.31)+.005*cos(P.z*31.+seed)+.024*ends*sin(seed*3.15);
      P.y+=ends*(.153*state.y+.017*sin(P.x*157.+seed)-.036*fract(seed*3.42));
    }
    if(part>3.5){
      if((part==4.&&state.w!=1.)||(part==5.&&state.w!=2.)||(part==6.&&state.w!=3.))P=vec3(0.,.898,0.);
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
      vec3 arm=part==1.?upper:lower;
      vec3 elbow=.18*upper*reach;
      vec3 offset=part==1.?vec3(0.):elbow;
      float span=(part==1.?h:h-.18)*reach;
      float swivel=(roll-.5)*2.66;
      float q=part==3.?0.:swivel;
      if(part==3.){
        offset+=lower*.167*reach;span-=.167*reach;
        arm=normalize(vec3(.11*sin(seed*9.31),1.,.091));
      }
      vec3 right=normalize(cross(arm,vec3(sin(q),0.,cos(q))));
      vec3 face=normalize(cross(right,arm));
      mat3 limb=mat3(right,arm,face);
      vec3 rest=vec3(P.x-.117*side,span,P.z);
      if(part==2.&&P.y>1.10){
        float style=fract(seed*4.71+side*.733);
        float index=step(.013,-side*rest.x);
        float point=step(.59,style)*(1.-step(.876,style));
        float grip=max(device,step(.516,style)-point*index);
        float tip=smoothstep(1.111,1.154,P.y);
        rest.x*=1.+tip*(.421*roll-.297*grip);
        rest.z-=tip*(.005+.039*grip);
        if(device>.5)rest.z+=tip*.066;
        rest.y-=tip*.04*grip;
      }
      P=vec3(.117*side,.744,0.)+offset+limb*rest;
      N=limb*N;
      if(part==3.&&device<.5)P=vec3(0.,.71,0.);
    }
    if(part==0.||part>3.5){
      float headTurn=smoothstep(.803,.852,P.y);
      float yaw=headTurn*(.404*sin(seed*4.79)+.752*sway*dance);
      mat2 turn=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw));
      P.xz=turn*P.xz;N.xz=turn*N.xz;
      P.x+=headTurn*.015*cos(seed*3.271);
      P.z-=headTurn*(.009+.013*state.y);
    }
    P.x*=orient.z;
    P.z*=orient.w;
    float torso=smoothstep(.088,.669,P.y);
    P.x+=torso*dance*sway*.56;
    P.z+=torso*dance*.313*cos(f*.52);
    P.y+=jump*torso;
    mat2 rot=mat2(orient.x,-orient.y,orient.y,orient.x);
    P.xz=rot*P.xz;N.xz=rot*N.xz;
    vec3 world=place.xyz+P*place.w;
    vec3 pigment=skin;
    if(slot==1.){
      pigment=shirt;
      if(state.w==4.&&position.y<.639&&position.y>.595)pigment=accessory;
      if(state.w==1.&&part==1.)pigment=skin;
      if(state.w==2.&&part==1.)pigment=skin;
      if(state.w==4.&&part==1.&&state.y<.54)pigment=skin;
    }else if(slot==2.)pigment=mix(vec3(.071,.079,.16),shirt*.62,state.y*.774);
    else if(slot==3.)pigment=hair;
    else if(slot==4.)pigment=part==6.?mix(vec3(.262,.197,.258),shirt,.752):accessory;
    else if(slot==6.)pigment=vec3(.76,.71,.69);
    else if(slot==7.)pigment=vec3(.045,.04,.071);
    vec4 view=viewMatrix*vec4(world,1.);
    vec3 V=normalize(cameraPosition-world);
    N=normalize(vec3(N.x/orient.z,N.y,N.z/orient.w));
    float rim=pow(1.-sat(dot(N,V)),2.1);
    float sky=.5+.5*N.y;
    float surfaceHeight=P.y;
    float solar=smoothstep(-.057,.064,surfaceHeight-shelter.x);
    float portals=smoothstep(-.112,.152,surfaceHeight-shelter.y)*shelter.w;
    float shoulder=smoothstep(.59,1.093,surfaceHeight);
    float skyAccess=mix(shelter.z,1.,shoulder);
    float occ=skyAccess*(.334+.666*smoothstep(.174,.95,surfaceHeight));
    if(part==0.)occ*=1.-.402*(1.-smoothstep(.822,.926,position.y))*smoothstep(.714,.804,position.y);
    if(part==2.)occ*=1.-.183*(1.-smoothstep(.917,.958,position.y));
    // Very small silhouettes cannot resolve the tight highlights of a
    // nearby ear or hand. Retain their average colour as they recede.
    float closeUp=smoothstep(19.,118.,pixels*place.w/max(.1,-view.z));
    float skinMask=slot==0.?1.:0.;
    float hairMask=slot==3.?1.:0.;
    float visibleRim=rim*(.31+.69*closeUp);
    vec3 sunAxis=vec3(-.6106,.6191,-.4939);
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
    vec3 skyFill=mix(vec3(.203,.19,.213),vec3(.113,.141,.447),blue)+
                  mix(vec3(.269,.309,.373),vec3(.067,.195,.471),blue)*sky;
    vec3 moon=skyFill+show*energyIn*(.253+.734*diffuse)+pool*pulse*(.5+.204*portals+.102*blue);
    vec3 glint=show*energyIn*((.041+.073*blue)*shoulder+.31*visibleRim+.211*visibleRim*playing);
    glint+=mix(vec3(.908,.519,.301),vec3(.172,.356,.632),blue)*
             (.091*sunlight+visibleRim*.13)*sky;
    vec3 litCloth=albedo*moon+glint;
    litCloth*=1.-.21*hairMask-.048*skinMask;
    litCloth*=mix(vec3(1.),vec3(.47,.91,1.09),blue);
    color=occ*mix(albedo*(daylight+.116*pool)+sunSpec,litCloth,night);
    if(slot==4.&&part!=6.)color+=accessory*.084;
    if(slot==5.){
      float exposure=.543+.499*fract(seed*2.67);
      color=mix(vec3(.991,.877,.784),vec3(.638,.859,1.),blue)*exposure;
    }
    vDepth=-view.z;gl_Position=projectionMatrix*view;
    if(distance(place.xz,cameraPosition.xz)<.401&&cameraPosition.y<place.y+.39)gl_Position=vec4(3.,3.,3.,1.);
  }`;
const fragment=head+`
  varying vec3 color;
  varying vec4 traits;
  varying vec3 localP;
  varying float vDepth;
  void main(){
    vec3 c=color;
    if(vDepth<5.41){
      float slot=floor(traits.x+.5);
      vec2 tex=localP.xy*vec2(71.,56.)+traits.z*48.;
      if(slot==3.){
        // Turn each lock down the scalp, keeping the grain finer than
        // the broader waves and breaking up the elliptical highlights.
        float sweep=sin(localP.y*44.+traits.z*1.16+localP.x*14.);
        float slope=.87*cos(traits.z*2.22);
        float strandX=atan(localP.x,max(.002,localP.z+.034))*13.6;
        if(traits.y==4.)strandX=localP.x*134.;
        vec2 hairUV=vec2(strandX+slope*(localP.y-.93)*56.+traits.z*18.,tex.y);
        float curls=noise(hairUV*vec2(.87,1.86)+.439*sweep);
        float locks=noise(hairUV*vec2(1.57,.823)+.82*curls+.433*sweep);
        float strand=noise(hairUV*vec2(6.43,1.41)+2.68*locks+.973*sweep);
        c*=.291+.731*strand+.206*curls+.416*locks;
        float shiny=pow(max(0.,strand),3.)*curls;
        c+=vec3(.237,.19,.138)*shiny*(1.-cue*.641);
      }else if(slot==1.){
        float grain=noise(tex*vec2(5.,2.33));
        float folds=noise(tex*vec2(1.14,.357)+.133*grain+localP.z*13.);
        float seam=smoothstep(.873,.968,abs(sin(localP.y*11.77+localP.x*8.*localP.y)));
        c*=.612+.539*folds+.191*grain-.057*seam;
        if(traits.w<.118)c+=.157*pow(max(0.,sin((localP.y+.012*folds)*113.)),8.);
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
      }else if(slot==0.){
        c*=.917+.153*noise(tex*3.51);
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
    gl_FragColor=vec4(atmosphere(finish(c),vDepth),1.);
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
    vertexShader:'attribute vec3 penumbra; uniform float night; varying float v; void main(){vec3 p=position;p.xz+=penumbra.xy*(1.-night);v=penumbra.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader:'varying float v;void main(){gl_FragColor=vec4(.033,.016,.07,v);}'}));
}
export function audience(scene,field,uniforms){
  const zones=distribute(field);
  shadeCrowd(zones[0].concat(zones[6]),stages[0]);
  for(let i=1;i<6;i++)shadeCrowd(zones[i],stages[i]||stages[0]);
  const material=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide});
  const shapes=[anatomy(false),anatomy(false,true),anatomy(false,true,true),anatomy(true)];
  const stride=31;
  const regions=zones.map(rows=>{
    const a=new Float32Array(stride*rows.length);
    rows.forEach((row,j)=>a.set(row,j*stride));
    return a;
  });
  // Compact visible actors into a few instance buffers only when the camera
  // moves. Static batches for Lite and the moving dancers share each LOD.
  function group(shape,layer){
    const g=new T.InstancedBufferGeometry();
    for(const n of ['position','normal','surface'])g.setAttribute(n,shape.attributes[n]);
    g.setIndex(shape.index);
    const mesh=new T.Mesh(g,material);
    mesh.frustumCulled=false;
    mesh.layers.set(layer);
    scene.add(mesh);
    const batch={mesh,rows:[],capacity:0,buffer:null};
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
      const floats=new Float32Array(capacity*stride);
      const buffer=new T.InstancedInterleavedBuffer(floats,stride).setUsage(T.DynamicDrawUsage);
      let offset=0;
      for(const [name,k] of Object.entries({place:4,orient:4,shirt:3,skin:3,hair:3,state:4,accessory:3,spill:3,shelter:4})){
        geom.setAttribute(name,new T.InterleavedBufferAttribute(buffer,k,offset));offset+=k;
      }
      batch.buffer=buffer;
      batch.capacity=capacity;
    };
    batch.flush=()=>{
      const a=batch.rows,n=a.length/2;
      mesh.visible=!!n;
      if(n>batch.capacity)batch.allocate(n);
      mesh.geometry.instanceCount=n;
      if(!n)return;
      const buffer=batch.buffer;
      let idx=0;
      for(let j=0;j<a.length;j+=2){
        const src=a[j],start=a[j+1];
        for(let k=start;k<start+stride;k++)buffer.array[idx++]=src[k];
      }
      buffer.clearUpdateRanges();buffer.addUpdateRange(0,idx);
      buffer.needsUpdate=true;
      a.length=0;
    };
    return batch;
  }
  const batches=shapes.flatMap(g=>[group(g,0),group(g,1)]);
  const frustum=new T.Frustum(),clip=new T.Matrix4();
  const rest=shadows(zones.slice(1,6),uniforms),slope=shadows([zones[6]],uniforms);
  const floor=shadows([zones[0]],uniforms);
  for(const m of [rest,slope,floor])m.layers.set(1);
  scene.add(floor,rest,slope);
  const draw=(camera,quality,concert)=>{
    rest.visible=!concert;slope.visible=concert;
    const view=camera.matrixWorldInverse,e=view.elements,eye=camera.position;
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,view));
    const planes=frustum.planes;
    const far=[27,23,18][quality],mid=[64,46,39][quality],near=[143,101,82][quality];
    for(const [i,data] of regions.entries()){
      if(i!==0&&((i===6)!==concert))continue;
      actor:for(let k=0;k<data.length;k+=stride){
        const x=data[k],y=data[k+1],z=data[k+2],h=data[k+3];
        const center=y+.606*h;
        const depth=-(e[2]*x+e[6]*center+e[10]*z+e[14]);
        if(depth<camera.near-h*.724)continue;
        if(eye.y<y+.39&&(x-eye.x)**2+(z-eye.z)**2<.401**2)continue;
        for(let j=0;j<6;j++){
          const {normal:n,constant:c}=planes[j];
          // Conservative capsule including elbows and the held phone.
          if(x*n.x+center*n.y+z*n.z+c < -h*(.725+.136*Math.abs(n.y)))continue actor;
        }
        const height=uniforms.pixels.value*h/Math.max(.17,depth);
        const lod=height<far?0:height<mid?1:height<near?2:3;
        const layer=quality!==0||k%(stride*5)===0||depth<1.92?0:1;
        batches[2*lod+layer].rows.push(data,k);
      }
    }
    for(const group of batches)group.flush();
  };
  draw.population=concert=>regions.reduce((total,a,i)=>total+((i===0||(i===6)===concert)?a.length/stride:0),0);
  return draw;
}
