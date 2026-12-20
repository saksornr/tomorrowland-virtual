import {T,PI,TAU,Batch,random,sides,cos,sin,lit,alloy,paint,timber,black,gold} from './model.js';
import {head,glints,lightField} from './lighting.js';
import {ports,headings} from './routes.js';
import {gates} from './coastal.js';
import {wake} from './wake.js';
import {attitude,steeringAngle,helmHeight,helmDepth,helmTilt,rim} from './helm.js';
import {dialAngles,faceplates} from './instruments.js';
import {floatOnSea} from './swell.js';

function launch(){
  const b=new Batch(4600),q=b.root;
  const white=0xf3eeda,marine=0x0a4450,wood=timber(0x976346),chrome=alloy(0xadbbc3);
  const sections=[
    [-.084,.024,.194],[-.031,.059,.23],[.019,.089,.247],[.048,.111,.272],[.066,.115,.276],
    [.074,.114,.277],[.104,.113,.272],[.108,.097,.257],[.043,.093,.232]
  ];
  const point=(u,j)=>{
    const [y,w,d]=sections[j],a=TAU*u;
    return [w*sin(a)*(1+.284*cos(a)),y+(1-cos(a))**3*.0035,d*cos(a)];
  };
  for(const [i,c] of [paint(black,27),paint(black,27),paint(white,27),paint(marine,27),gold,white,wood,marine].entries()){
    q.patch(c,44,1,(u,v)=>point(u,i+v));
  }
  q.cyl(wood,0,.051,0,.094,.094,.011,44,2.47);
  // Fluted teak sole, stitched bench, polished gunwale and a cowled
  // outboard. Local bow is -Z, matching both the steering model and wake.
  for(let row=-5;row<=5;row++){
    q.box(timber(row%2?0x965b35:0xab7546),row*.015,.058,0,.0146,.006,.342-.0038*row*row);
  }
  for(const j of [3,5,7]){
    const rail=Array.from({length:48},(_,i)=>point(i/48,j));
    q.path(j===7?chrome:white,rail,.0026,60,4,true);
  }
  const engine=q.at(0,0,.268);
  engine.cyl(paint(black,27),0,.015,0,.025,.048,.153,16,.776);
  engine.cyl(marine,0,.107,0,.043,.051,.068,22,.818);
  engine.cyl(white,0,.127,0,.051,.052,.006,22,.831);
  engine.orb(black,0,.139,0,.051,.027,.044,22);
  engine.box(chrome,0,.109,.04,.047,.009,.004);
  for(const s of sides)for(let j=0;j<4;j++){
    engine.box(black,.049*s,.102+j*.005,.003,.004,.003,.034);
  }
  q.box(marine,0,.094,.013,.155,.063,.067);
  q.box(white,0,.127,.013,.161,.018,.072);
  q.box(marine,0,.144,.057,.158,.062,.016);
  q.box(white,0,.157,.047,.16,.045,.016);
  q.box(wood,0,.159,.067,.159,.026,.008);
  q.box(chrome,0,.159,.072,.132,.002,.002);
  for(let i=-3;i<=3;i++){
    q.box(0xe7d9bc,i*.021,.134,.015,.001,.003,.052);
    q.box(0xe7d9bc,i*.021,.156,.038,.001,.047,.001);
  }
  for(const s of sides){
    q.rod(chrome,[s*.056,.083,.068],[s*.056,.18,.068],.003);
    q.rod(chrome,[s*.056,.18,.068],[s*.056,.18,.101],.003);
    q.rod(chrome,[s*.056,.18,.101],[s*.056,.15,.102],.003);
    q.rod(chrome,[s*.056,.15,.102],[s*.056,.15,.071],.003);
    // Stern lockers and a coiled docking line.
    q.box(white,s*.073,.073,.168,.046,.028,.09);
    q.box(wood,s*.073,.09,.168,.047,.007,.09);
    for(let k=0;k<4;k++)q.ring(0xdcbc91,s*.079,.097+k*.004,.166,.017,.0022,false,14);
  }
  // Angled dashboard, independent analogue instruments and a three spoke
  // wheel. The dials are legible from the driver's eye, even in daylight.
  q.box(white,0,.115,-.105,.148,.086,.064);
  q.box(black,0,.145,-.097,.156,.036,.058);
  const dash=q.at(0,.17,-.096,0,0,-.79);
  dash.box(wood,0,0,0,.154,.046,.012);
  // A rolled brow catches light above the instruments. Raised side rails
  // cover the seams in the veneer where the console meets the gunwale.
  for(const s of sides){
    dash.rod(marine,[-.077,s*.022,0],[.077,s*.022,0],.0043,.0043,14);
    dash.rod(chrome,[-.077,s*.019,.006],[.077,s*.019,.006],.0007);
    dash.rod(marine,[s*.076,-.022,0],[s*.076,.022,0],.0043,.0043,14);
    for(const k of sides){
      dash.orb(marine,.076*s,.022*k,0,.0043,.0043,.0043,12);
      dash.rod(chrome,[.071*s,.015*k,.006],[.071*s,.015*k,.0074],.0017,.0014,12);
      dash.at(.071*s,.015*k,.0074,0,.59*s*k).box(black,0,0,0,.0022,.0004,.00023);
    }
  }
  for(let i=-2;i<=2;i++){
    const k=dash.at(i*.029,0,.008);
    k.rod(chrome,[0,0,0],[0,0,.003],.013);
    k.rod(black,[0,0,.003],[0,0,.004],.011,.011,18);
    k.ring(lit(0x99edff,.53),0,0,.0042,.01,.0006,true,28);
    k.ring(chrome,0,0,.004,.012,.0009,true,28);
    k.rod(gold,[0,0,.0041],[0,0,.006],.00135,.0012,12);
    for(let h=-10;h<=10;h++){
      const center=i===0&&h===0;
      const ink=center||i===2&&h< -7?lit(0xf55142,.92):0xeaeae4;
      k.at(0,0,0,0,h*(i===0?PI/10:PI/12)).box(ink,0,.008,.0047,h%2?.00036:.0006,h%2?.00088:.00178,.0006);
    }
  }
  const helm=q.at(0,helmHeight,helmDepth,0,0,helmTilt);
  helm.rod(black,[0,0,-.034],[0,0,0],.013,.009);
  helm.ring(black,0,0,0,rim,.0036,true,48);
  helm.ring(chrome,0,0,0,.028,.0011);
  helm.rod(marine,[0,0,0],[0,0,.007],.009,.008,14);
  helm.ring(gold,0,0,.007,.007,.0011,true,14);
  q.box(marine,.076,.112,-.048,.025,.017,.049);
  q.box(chrome,.076,.121,-.048,.018,.002,.042);
  q.box(black,.076,.122,-.048,.009,.002,.038);
  for(const s of sides){
    q.rod(white,[s*.086,.121,0],[s*.072,.168,-.127],.004);
    q.rod(white,[s*.072,.168,-.127],[0,.154,-.25],.004);
    q.rod(white,[s*.102,.113,.18],[s*.093,.18,.18],.004);
    q.bulb(s*.101,.153,.164,s>0?0x78f9ba:0xff4457,.007,.123);
    for(let i=0;i<7;i++)q.orb(chrome,s*.103,.115,.167-i*.035,.0018);
    q.rod(chrome,[s*.088,.124,.217],[s*.093,.181,.176],.003);
    q.box(lit(0xffb55d,1.13),s*.09,.128,.214,.029,.007,.009);
    q.box(black,s*.117,.071,.103,.016,.029,.051);
  }
  q.bulb(0,.152,-.221,0xffc97a,.011,.194,.77);
  q.light(0,.297,-.037,0xffbd7b,.629,.97);
  return b.finish();
}

function instruments(boat,material,U){
  const mounts=new T.Group();
  mounts.position.set(0,.17,-.096);mounts.rotation.x=-.79;
  const hands=new Batch();
  hands.root.poly(lit(0xff653b,.913),[[-.00088,-.002],[.00088,-.002],[.00028,.008],[-.00028,.008]],0,.00042);
  const spokes=new Batch();
  const chrome=alloy(0xc7cbd2);
  for(let i=0;i<3;i++){
    const rim=spokes.root.at(0,0,0,0,PI+i*TAU/3);
    rim.box(alloy(0xb3c4c9),0,.014,0,.005,.029,.003);
    rim.box(black,0,.017,.0016,.002,.013,.0002);
  }
  spokes.root.box(gold,0,.031,.0031,.0034,.0048,.0011);
  for(const s of sides){
    spokes.root.box(0xffdf92,s*.0023,.031,.0031,.00042,.0048,.0011);
    spokes.root.at(0,0,.008,0,s*.434).box(gold,0,.0014,0,.00076,.007,.0004);
  }
  for(let i=0;i<6;i++){
    const a=TAU*i/6;
    spokes.root.orb(chrome,.0056*sin(a),.0056*cos(a),.0074,.00063,.00063,.00053,8);
  }
  for(let i=0;i<66;i++){
    const seam=spokes.root.at(0,0,0,0,i*TAU/66);
    seam.box(0xaf8054,0,.029,.003,.00165,.00029,.00021);
  }
  const lever=new Batch();
  lever.root.cyl(chrome,0,.015,0,.0028,.0022,.034,12);
  lever.root.orb(black,0,.035,0,.0084,.012,.0082,18);
  lever.root.cyl(gold,0,.032,0,.0084,.0085,.0012,20);
  lever.root.orb(0xdf4925,-.006,.039,0,.0038,.004,.0046,12);
  for(const b of [hands,spokes,lever])lightField([]).illuminate(b.finish());
  const needles=[];
  for(let i=-2;i<=2;i++){
    const n=new T.Mesh(hands.geometry,material);
    n.position.set(i*.029,0,.0131);
    mounts.add(n);needles.push(n);
  }
  const helm=new T.Mesh(spokes.geometry,material);
  helm.position.set(0,helmHeight,helmDepth);helm.rotation.x=helmTilt;
  const throttle=new T.Mesh(lever.geometry,material);
  throttle.position.set(.076,.117,-.048);
  boat.add(mounts,helm,throttle);
  let plates;
  return (body,speed)=>{
    const live=body.mode==='boat';
    helm.rotation.z=steeringAngle(body);
    throttle.rotation.x=live?-.612*(body.forward||0):0;
    mounts.visible=live&&body.first;
    if(!mounts.visible)return;
    if(!plates){plates=faceplates(U);mounts.add(plates)}
    const angles=dialAngles(body,speed);
    for(let i=0;i<needles.length;i++)needles[i].rotation.z=angles[i];
  };
}

function marker(active){
  const b=new Batch(),q=b.root;
  const color=active?0xffae20:0x10bcce,shine=lit(active?0xffdc6a:0x63eaf3,1.7);
  const bright=lit(color,.75),stripe=0xfff9e1;
  q.cyl(black,0,.026,0,.129,.128,.147,28);
  q.ring(black,0,.076,0,.124,.018,false,28);
  q.cyl(color,0,.134,0,.125,.079,.109,28);
  q.cyl(stripe,0,.209,0,.079,.069,.042,24);
  q.cyl(bright,0,.345,0,.069,.065,.23,24);
  q.cyl(stripe,0,.48,0,.065,.062,.04,24);
  q.cyl(black,0,.518,0,.063,.065,.04,24);
  q.cyl(shine,0,.581,0,.06,.06,.089,24);
  q.orb(black,0,.626,0,.061,.037,.061,18);
  q.cyl(gold,0,.756,0,.006,.006,.205,10);
  for(let h=0;h<2;h++)for(const d of sides){
    const ink=h?stripe:0x23233a;
    const a=q.at(0,0,0,d<0?PI:0);
    for(const s of sides)a.at(.022*s,.37-.071*h,.066,0,-s*.79).box(ink,0,0,0,.074,.023,.006);
  }
  // Nautical pennants and self-lit lenses above the inflatable collars.
  q.patch(bright,9,2,(u,v)=>[.315*u,.855-.164*(v*(1.-u)+u*.45),.034*sin(u*7.)]);
  q.bulb(0,.586,.059,active?0xffdd58:0x41e8ff,.034,1.48,.98,2);
  q.light(0,.531,.17,color,.517,1.188);
  lightField(b.lights).illuminate(b.finish());
  return b;
}
function marks(parent,U,material,b,boats){
  const pair=sides.map(()=>{
    const buoy=new T.Group();
    buoy.add(new T.Mesh(b.geometry,material),glints(b.flashes,U));parent.add(buoy);
    boats.push({group:buoy,batch:b});
    return buoy;
  });
  return gate=>{
    for(const [i,s] of sides.entries()){
      const obj=pair[i];obj.visible=!!gate;
      if(!gate)continue;
      const x=gate.x+gate.half*s*gate.cos,z=gate.z-gate.half*s*gate.sin;
      const t=U.t.value;
      const wave=floatOnSea(x,z,t,gate.yaw,.268,.268);
      obj.position.set(x,wave.heave,z);
      obj.rotation.set(.76*wave.pitch,gate.yaw,.76*wave.roll,'YXZ');
    }
  };
}

// Reuse an instanced spray field for both the fountain choreography and
// flares sent up from the lighthouse. Each arc has a distinct launch time.
function jets(parent,U,signal){
  const r=random(signal?876:423);
  const samples=new Float32Array((signal?3740:4912)*3);
  for(let i=0;i<samples.length;i+=3){
    samples[i]=TAU*(Math.floor(r(0,24))/24+r(-.0015,.0015));
    samples[i+1]=r();samples[i+2]=r();
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(samples,3));
  const uniforms={...U,age:{value:0},power:{value:0}};
  const m=new T.ShaderMaterial({
    defines:signal?{SIGNAL:1}:{},uniforms,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:head+`
      uniform float age,power;
      varying vec3 shade;
      void main(){
        float a=position.x,f=position.z;
        float u=fract(position.y+age*.793);
        #ifdef SIGNAL
          float pulse=fract(age*.54+floor(f*5.)*.21);
          float v=acos(2.*position.y-1.);
          vec3 direction=vec3(sin(a)*sin(v),cos(v),cos(a)*sin(v));
          vec3 p=vec3(19.57,5.82,-6.76)+direction*(1.-exp(-pulse*2.75))*1.38;
          p.y+=.817*sin(age*.27+f)-pulse*pulse*1.18;
          float alpha=(1.-pulse)*(.59+.4*cos(f*1231.+age*13.))*power;
          shade=mix(vec3(.18,.693,1.),vec3(1.,.538,.111),step(.54,f))*alpha;
          float size=.026;
        #else
          float h=(.861+.38*sin(a*3.+age*1.52)+.34*sin(age*3.79)+.169*thump);
          float radius=.972-(.51+.217*cos(2.*a+age))*u;
          vec3 p=vec3(0.,1.262,4.291)+
            vec3(cos(a)*radius,4.*h*u*(1.-u),sin(a)*radius);
          p+=vec3(sin(f*237.),sin(f*277.),cos(f*340.))*u*u*.089;
          shade=(.597+.4*f)*mix(vec3(.171,.858,1.),vec3(.994,.217,.674),
            .5+.5*sin(3.*a+age*1.69))*power;
          float size=.009+.018*f;
        #endif
        vec4 q=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*q;
        gl_PointSize=clamp(size*pixels/max(.001,-q.z),1.4,22.);
      }`,
    fragmentShader:`
      varying vec3 shade;
      void main(){
        vec2 p=gl_PointCoord-.5;
        gl_FragColor=vec4(shade*exp(-dot(p,p)*14.),1.);
      }`
  });
  const points=new T.Points(g,m);points.frustumCulled=false;points.renderOrder=5;parent.add(points);
  return (time,left)=>{
    points.visible=left>0;
    uniforms.age.value=time;
    uniforms.power.value=Math.min(1,left);
  };
}

export function activities(parent,U,material,boats){
  const b=launch(),boat=new T.Group();
  lightField(b.lights).illuminate(b);
  boat.add(new T.Mesh(b.geometry,material),glints(b.flashes,U));
  const gauges=instruments(boat,material,U);
  const froth=wake(parent,boat,U);
  parent.add(boat);
  boats.push({group:boat,batch:b});
  const fountain=jets(parent,U,false),flare=jets(parent,U,true);
  const amber=marker(true);
  const checkpoint=marks(parent,U,material,amber,boats);
  const next=marks(parent,U,material,marker(false),boats);
  const previous=marks(parent,U,material,amber,boats);
  return body=>{
    froth(body);
    fountain(body.time,body.show);flare(body.time,body.beacon);
    checkpoint(body.trial&&gates[body.trial.index]);
    next(body.trial&&gates[body.trial.index+1]);
    previous(body.trial&&gates[body.trial.index-1]);
    let x,z,y,yaw,speed=0;
    if(body.mode==='boat'){
      ({x,z}=body);y=body.y-.121;yaw=body.heading;
      speed=Math.abs(body.speed);
      boat.rotation.copy(attitude(body));
    }else{
      // Moor a launch off each reachable pier as the visitor approaches.
      const port=ports.find(p=>Math.hypot(body.x-p.x,body.z-p.z)<5.);
      if(!port){boat.visible=false;U.launch.value.w=0;return}
      x=port.bx;z=port.bz;yaw=headings[ports.indexOf(port)];
      const wave=floatOnSea(x,z,U.t.value,yaw,.574,.238);
      y=wave.heave;
      boat.rotation.set(.81*wave.pitch,yaw,.73*wave.roll,'YXZ');
    }
    gauges(body,speed);
    boat.visible=true;boat.position.set(x,y,z);
    U.launch.value.set(x,z,yaw,.021+speed);
  };
}
