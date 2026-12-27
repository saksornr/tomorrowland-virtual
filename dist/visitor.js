import {foldingFan} from './details.js';
// The traveller shares the crowd's face, limbs and fabric. The custom
// travel rig also drives the bag, pass, headphones and a lightweight
// silhouette for shadows and for play before the portrait data arrives.
import {T,PI,TAU,cos,sin,clamp,mix,sides,Batch,paint,random} from './model.js';
import {head} from './lighting.js';
import {mali} from './mali.js';
import {bodyShadow} from './grounding.js';
import {brdf} from './materials.js';
import {solarShader} from './sunlight.js';
import {portrait,portraitShader} from './portraits.js';
import {grip,attitude,aboard,pilotSeat} from './helm.js';
import {legs,running,stature as scale} from './gait.js';
import {participant} from './ensemble.js';
import {fitTraveller,meetPalm,clapAlong} from './skeleton.js';
import {playerExpression,sampleClip,danceClock} from './choreography.js';
import {deliver,jobDelivery} from './acting.js';

const skin=paint(0xba754a,0),hair=paint(0x1e1720,3);
const cotton=paint(0xffffff,22),canvas=paint(0xffffff,23);
const twill=paint(0x414251,24),leather=paint(0x262330,25);
const metal=paint(0xd7a956,2),stitch=paint(0xf8cd95,26);
const ivory=paint(0xeee3cf,27),onyx=paint(0x171723,25);
const glow=paint(0xffba4c,1);
const colours=[
  [0x194c54,0xde6827],[0xebefe4,0x196b93],[0x702335,0xe6ac60],
  [0x303145,0x877eb6],[0x3c174b,0xeca43e]
];
function shell(p,material,rows,n=32,creases=0){
  p.patch(material,n,rows.length-1,(u,v,i,j)=>{
    const [y,w,d,z=0]=rows[j],a=u*TAU;
    const ripple=creases*(.53*sin(a*7.+y*31)+.33*cos(a*11.-y*52)+.14*sin(a*21.+y*53));
    return [(w+ripple)*sin(a),y+creases*cos(a*6+y*63)*.74,z+(d+ripple)*cos(a)];
  });
}
function figure(){
  const batch=new Batch(24000),p=batch.root,rig=[],r=random(6179);
  const gear=[];
  function keep(first){
    for(let i=first;i<batch.indexCount;i++)gear.push(batch.indices[i]);
  }
  function attach(index,draw,weights){
    const first=batch.count;
    draw();
    for(let i=first;i<batch.count;i++){
      const y=batch.data.p[3*i+1];
      if(weights)rig.push(...weights(y));
      else rig.push(index,index,0);
    }
  }
  attach(0,()=>{
    shell(p,twill,[[.424,.081,.058],[.452,.108,.073],[.498,.108,.069],[.531,.094,.062]],32,.0018);
    shell(p,leather,[[.493,.11,.074],[.516,.097,.069]]);
  });
  attach(1,()=>{
    shell(p,cotton,[[.472,.117,.078],[.477,.119,.081],[.489,.118,.081],[.503,.116,.078],
      [.516,.114,.077],[.534,.105,.071],[.551,.11,.076],[.561,.107,.078],[.576,.104,.074],
      [.61,.106,.073],[.65,.11,.074,-.004],[.69,.117,.079,-.004],[.732,.122,.076,-.005],
      [.761,.12,.065],[.78,.105,.056],[.791,.078,.052],[.805,.044,.039]],44,.0036);
    shell(p,ivory,[[.477,.119,.084],[.482,.119,.083],[.486,.118,.083]],40,.0027);
    shell(p,skin,[[.778,.055,.046],[.811,.036,.035],[.842,.03,.031],[.888,.035,.033]]);
    shell(p,onyx,[[.79,.054,.052],[.802,.055,.053],[.811,.044,.043],[.808,.032,.033],[.8,0,0]],32,.0014);
    const start=batch.indexCount;
    for(const s of sides){
      // Folded headphones sit outside the collar. Keep the cushion
      // against the chest as the wearer looks over either shoulder.
      const ear=p.at(s*.061,.803,-.079,s*.481,-s*.21,-.27);
      ear.orb(onyx,0,0,0,.019,.036,.033,16);
      ear.orb(leather,s*.014,0,0,.014,.033,.029,18);
      ear.orb(metal,s*.022,0,0,.007,.022,.023,16);
      ear.orb(onyx,s*.026,0,0,.006,.019,.019,16);
      ear.orb(glow,s*.032,0,0,.002,.006,.006,10);
      const band=[[s*.069,.816,-.061],[s*.068,.84,-.039],[s*.056,.85,.016],[s*.038,.851,.047],[0,.85,.055]];
      p.path(onyx,band,.0075,25);
      p.path(metal,band.map(([x,y,z])=>[x,y+.006,z]),.00147,25);
      p.path(canvas,[[s*.039,.836,-.037],[s*.036,.803,-.082],[s*.033,.763,-.1],
        [s*.022,.708,-.108],[.008+s*.011,.652,-.111],[.012,.626,-.112]],.0042,28);
    }
    const pass=p.at(.012,.595,-.113,0,-.095,.018);
    pass.box(leather,0,0,0,.054,.079,.006);
    pass.box(ivory,0,0,-.004,.049,.066,.003);
    pass.box(canvas,0,.021,-.006,.047,.024,.003);
    pass.box(metal,0,.037,-.004,.016,.006,.003);
    for(let i=0;i<9;i++)pass.box(onyx,-.016+i*.004,-.019,-.006,i%2?.0019:.001,.012,.002);
    keep(start);
  },y=>[0,1,clamp((y-.491)/.116)]);
  const start=batch.indexCount;
  attach(1,()=>{
    // Woven diagonal webbing continues over the shoulder to the front.
    const points=[[.081,.844,-.01],[.076,.837,.041],[.062,.789,.073],[.043,.743,.077],
      [.016,.694,.072],[-.026,.639,.068],[-.076,.573,.062],[-.102,.561,.045],
      [-.12,.561,.004],[-.115,.565,-.046],[-.081,.59,-.081],[-.03,.638,-.106],
      [.023,.706,-.105],[.057,.758,-.099],[.075,.805,-.081],[.08,.832,-.046]];
    const path=new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q)),true);
    const uv=(u,v)=>{
      const at=path.getPoint(u),t=path.getTangent(u);
      const normal=new T.Vector3(at.x*.39,Math.max(0,at.y-.766),at.z).normalize();
      const across=new T.Vector3().crossVectors(normal,t).normalize();
      return at.addScaledVector(across,.021*(v-.5)).addScaledVector(normal,.0008*sin(PI*v)).toArray();
    };
    p.patch(leather,86,5,uv,true);
    for(const f of [.092,.908])p.path(stitch,Array.from({length:60},(_,i)=>uv(i/60,f)),.00053,96,5,true);
    p.at(.041,.738,-.104,0,-.585,-.15).box(metal,0,0,0,.026,.008,.004);
  });
  attach(15,()=>{
    const satchel=p.at(-.006,.611,.093,0,-.174);
    const shape=[[-.082,-.035],[-.078,.022],[-.063,.042],[.064,.042],[.079,.031],[.087,-.032],[.071,-.049],[-.062,-.049]];
    satchel.poly(leather,shape,-.023,.034,.009);
    satchel.poly(canvas,shape,-.011,.034,.008);
    satchel.path(stitch,shape.map(([x,y])=>[.96*x,.96*y,.032]),.00119,46,5,true);
    satchel.box(leather,0,.014,.032,.147,.009,.003);
    for(let j=-19;j<=19;j++)satchel.box(metal,j*.00363,.015,.034,.002,.003,.002);
    satchel.box(onyx,.054,.003,.036,.009,.029,.004);
    satchel.box(leather,-.042,-.014,.034,.054,.029,.004);
    satchel.box(ivory,-.042,-.013,.038,.042,.002,.001);
    for(const s of sides)satchel.box(onyx,.064*s,-.039,.032,.012,.033,.009);
    const mark=satchel.at(.021,-.014,.038);
    mark.ring(stitch,0,0,0,.011,.0012,true,21);
    for(let i=0;i<8;i++)mark.at(0,0,0,0,TAU*i/8).rock(stitch,0,.014,0,.0018,.004,.0014);
  });
  keep(start);
  attach(2,()=>{
    const skull=p.at(0,.004,-.012);
    portrait(skull,true);
    // Curls at the back and temples, with smaller wisps along the hairline.
    for(let i=0;i<124;i++){
      const a=r(0,TAU),v=r(0,1);
      const h=mix(.884+.072*(1-cos(a))*.5,.995,v);
      const m=Math.sqrt(Math.max(.05,1-((h-.925)/.079)**2));
      const size=r(.006,.013);
      skull.orb(hair,.049*sin(a)*m,h,.067*cos(a)*m+.005,size,size*1.137,size,8);
    }
    for(const s of sides)skull.ring(metal,s*.049,.895,.001,.005,.0013,true,14);
    // Six-panel cotton cap, eyelets and a stitched peak.
    shell(skull,leather,[[.937,.056,.074],[.942,.057,.076],[.958,.058,.076],[.981,.049,.064],[.996,.034,.047],[1.003,.008,.012],[1.003,.0,.0]],40);
    for(let i=0;i<6;i++){
      const a=i*TAU/6;
      const curve=[[.941,.057,.077],[.959,.058,.077],[.983,.049,.064],[.996,.034,.048],[1.004,.007,.012]];
      skull.path(twill,curve.map(([y,w,d])=>[sin(a)*w,y,cos(a)*d]),.0011,17);
      skull.orb(metal,.038*sin(a),.993,.056*cos(a),.0024,.0024,.0024,8);
    }
    skull.patch(leather,18,10,(u,v)=>{
      const x=u*2-1;
      return [.054*x,.943-.01*x*x-.009*v,-.036-v*.108*(1-.391*x*x)];
    });
    skull.box(canvas,0,.948,.076,.062,.013,.003);
    skull.box(metal,.016,.948,.079,.014,.014,.002);
  });
  for(const [m,s] of sides.entries()){
    const shoulder=3+6*m,elbow=shoulder+1,wrist=elbow+1;
    const hip=wrist+1,knee=hip+1,foot=knee+1;
    const arm=p.at(.131*s,0,0);
    attach(shoulder,()=>{
      shell(arm,skin,[[.414,.017,.015,-.018],[.441,.018,.017,-.013],[.464,.021,.019,-.012],
        [.511,.028,.026,-.005],[.547,.031,.031],[.574,.028,.029],[.592,.027,.029],
        [.607,.029,.031],[.643,.034,.034],[.697,.037,.039],[.727,.038,.042]],20);
    },y=>[elbow,shoulder,clamp((y-.571)/.041)]);
    attach(shoulder,()=>{
      shell(arm,cotton,[[.636,.042,.043],[.643,.046,.044],[.651,.045,.046],[.662,.041,.044],
        [.681,.045,.046],[.724,.047,.049],[.748,.049,.053],[.769,.039,.043],[.785,.014,.021],[.788,.002,.004]],28,.0022);
      shell(arm,canvas,[[.641,.047,.047],[.653,.046,.047]],26,.0014);
      shell(arm,stitch,[[.656,.045,.047],[.659,.045,.047]],26,.001);
    });
    attach(elbow,()=>{
      arm.cyl(leather,0,.443,-.013,.022,.022,.015,18);
      if(s<0){
        arm.box(onyx,-.021,.444,-.014,.008,.027,.028);
        arm.box(metal,-.026,.443,-.014,.002,.022,.024);
      }else{
        arm.cyl(glow,0,.465,-.012,.024,.024,.009,18);
        arm.cyl(canvas,0,.476,-.011,.025,.024,.007,18);
        arm.box(metal,.021,.466,-.012,.006,.013,.018);
      }
    });
    attach(wrist,()=>{
      const palm=[[.375,.004,.021],[.378,.007,.023],[.382,.0093,.024],[.386,.0095,.025],
        [.392,.01,.024],[.397,.011,.023],[.403,.012,.022],[.412,.013,.02],
        [.42,.0154,.016],[.425,.013,.014],[.428,.006,.007]];
      arm.patch(skin,34,palm.length-1,(u,v,i,j)=>{
        const [y,w,d]=palm[j],a=u*TAU,z=d*cos(a);
        const knuckle=.00084*cos(z*521+PI)*Math.exp(-((y-.383)**2)*3341);
        return [w*sin(a)+knuckle,.0012*(1+cos(a))*(1-v)+y,z-.018+.001*v];
      });
      arm.orb(skin,-.004*s,.396,-.032,.01,.018,.014,16);
      arm.orb(skin,0,.42,-.017,.015,.013,.016,18);
      for(let i=0;i<4;i++){
        const dz=i-1.5,z=-.018+dz*.012;
        const length=[.046,.049,.045,.034][i];
        const a=[0,.385,z],b=[-.002*s,.384-length*.47,z+dz*.0043];
        const c=[-.005*s,.384-length*.79,z+dz*.0063],d=[-(.007+.001*i)*s,.384-length,z+dz*.0079];
        const size=i===3?.0042:.0049;
        arm.rod(skin,a,b,.0064,size*1.154,10);arm.orb(skin,...b,size*1.18);
        arm.rod(skin,b,c,size*1.16,size,10);arm.orb(skin,...c,size*1.034);
        arm.rod(skin,c,d,size,size*.899,10);arm.orb(skin,...d,size*.899);
        arm.at(d[0]+s*.0051,d[1]+.0037,d[2],0,-s*.23).orb(paint(0xd79976),0,0,0,.0011,.0047,.0032,12);
      }
      const thumb=[-.017*s,.389,-.049],tip=[-.019*s,.373,-.059];
      arm.rod(skin,[-.003*s,.412,-.03],thumb,.011,.0075,11);
      arm.orb(skin,...thumb,.0076);arm.rod(skin,thumb,tip,.0076,.0062,11);arm.orb(skin,...tip,.0062);
    });
    const leg=p.at(.055*s,0,0);
    attach(hip,()=>{
      shell(leg,twill,[[.067,.028,.03],[.084,.031,.033],[.099,.026,.028],[.118,.031,.03],[.148,.033,.035],
        [.187,.037,.041],[.239,.036,.036],[.252,.042,.038],[.268,.041,.042,-.002],
        [.278,.038,.041],[.301,.041,.044],[.32,.046,.046],[.359,.05,.052],[.431,.056,.06],[.479,.052,.059]],28,.0024);
    },y=>[knee,hip,clamp((y-.236)/.068)]);
    attach(hip,()=>{
      leg.box(leather,.051*s,.378,.006,.009,.081,.073);
      leg.box(twill,.057*s,.379,.008,.011,.078,.071);
      leg.box(leather,.062*s,.409,.007,.006,.019,.075);
      leg.orb(metal,.066*s,.412,.012,.002,.004,.004,9);
    });
    attach(knee,()=>leg.cyl(onyx,0,.08,0,.03,.032,.044,18));
    attach(foot,()=>{
      leg.orb(onyx,0,.016,-.026,.036,.016,.079,22);
      leg.orb(ivory,0,.021,-.027,.036,.018,.077,22);
      leg.orb(leather,0,.041,-.018,.033,.031,.069,22);
      leg.orb(leather,0,.042,.031,.033,.025,.014,16);
      leg.box(ivory,0,.026,.041,.049,.008,.006);
      leg.box(canvas,0,.049,.043,.013,.024,.005);
      leg.box(stitch,0,.059,.043,.014,.005,.005);
      leg.orb(onyx,0,.064,-.018,.027,.032,.031,16);
      for(let i=0;i<4;i++){
        const y=.053+i*.005,z=-.068+i*.011;
        leg.rod(ivory,[-.021,y,z],[.021,y+.001,z+.005],.0024);
      }
    });
  }
  const geo=batch.finish().geometry;
  geo.setAttribute('bone',new T.Float32BufferAttribute(rig,3));
  const pack=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(geo.attributes))pack.setAttribute(name,attr);
  pack.setIndex(gear);
  return {geo,pack};
}

const vertex=`
  uniform mat4 pose[16];
  uniform float behindEyes,pilot;
  attribute vec3 bone,surface,pigment;
  varying vec3 localP,P,N,albedo;
  varying float material;
  void main(){
    mat4 transform=pose[int(bone.x)]*(1.-bone.z)+pose[int(bone.y)]*bone.z;
    vec3 local=position;
    // Curl the distal finger joints around the wheel. Keep the palm,
    // thumb, wristband and elbow in their original bind positions.
    if(pilot>.5&&(bone.x==5.||bone.x==11.)&&local.z>-.044){
      float side=sign(local.x);
      float span=max(0.,.384-local.y);
      float a=span*52.;
      local.x+=(local.x-.131*side)*.295;
      local.x-=side*(.019-.019*cos(a));
      local.y+=span-.019*sin(a);
      float thumb=1.-smoothstep(-.059,-.039,local.z);
      local.x-=side*thumb*.017;
      local.y+=thumb*.013;
    }
    vec4 world=modelMatrix*transform*vec4(local,1.);
    N=normalize(mat3(modelMatrix)*mat3(transform)*normal);
    P=world.xyz;localP=position;material=surface.x;albedo=pigment;
    gl_Position=projectionMatrix*viewMatrix*world;
    // The collar is part of the torso. The neck uses the torso's blended
    // pelvis/spine weights, while the face and cap are fully head-bound.
    if(behindEyes>.5&&(bone.x==2.||(bone.y==1.&&surface.x==0.)))gl_Position=vec4(0.,0.,2.,1.);
  }
`;
const fragment=head+brdf+solarShader+portraitShader+`
  uniform vec3 keyLight,localLight,jersey,sling;
  varying vec3 localP,P,N,albedo;
  varying float material;
  void main(){
    float kind=floor(material+.5);
    vec3 v=normalize(cameraPosition-P),n=normalize(N);
    vec3 pigment=albedo;
    float matte=.748,h=0.;
    vec2 cloth=(localP.xy+localP.z*vec2(.541,.813))*vec2(87.,74.);
    float fibre=noise(cloth*4.31);
    float fold=noise(cloth*vec2(.419,.117)+noise(cloth*.071));
    bool metal=kind==2.;
    bool hair=kind==3.;
    bool skin=kind==0.||kind==8.;
    if(kind==22.)pigment=jersey;
    if(kind==23.)pigment=sling;
    if(kind==8.){
      pigment=portraitLight(vec3(.747,.488,.353),localP+vec3(0.,-.004,.012),5.);
      if(localP.z>-.029&&localP.y>.88)pigment*=.786;
    }
    if(skin){
      matte=.51;
      h=.000019*(fibre-.5);
      // Variation in the thin skin at the fingers and the wristband's
      // contact shadow are visible when the festival lights hit the hand.
      float wrist=abs(localP.y-.443);
      float knuckle=1.-smoothstep(.001,.008,abs(localP.y-.383));
      float hand=1.-smoothstep(.38,.44,localP.y);
      float veins=1.-smoothstep(.011,.28,abs(sin(283.*localP.z+51.*localP.y+fold*.73)));
      pigment*=1.-.33*(1.-smoothstep(.007,.018,wrist));
      pigment*=vec3(1.-.052*veins*hand,1.-.084*knuckle-.023*hand,1.-.069*knuckle);
      pigment*=.882+.147*fibre+.092*fold;
    }else if(hair){
      pigment=vec3(.143,.095,.083)*(.7+.59*fibre);
      h=.000096*(fibre-.5);
    }else if(metal)matte=.307;
    else if(kind>=22.){
      h=.000052*(fibre-.5)+.000117*(fold-.5);
      matte=kind==25.?.47:.764;
      pigment*=.798+.26*fibre+.153*fold;
      float thread=sin(cloth.x*3.5+cloth.y*.75)*sin(cloth.y*4.1);
      pigment*=1.+.093*thread*(1.-smoothstep(.22,1.,fwidth(cloth.x)+fwidth(cloth.y)));
      // Subtle self-shadow under the bag and neck.
      if(kind==22.&&localP.z>.047){
        float band=abs(localP.y-.619+.17*localP.x);
        float contact=1.-smoothstep(.031,.084,band);
        pigment*=1.-contact*.45;
      }
    }
    n=emboss(P,n,h);
    matte=filterRoughness(n,matte);
    float sky=sat(n.y*.5+.5);
    float rim=pow(1.-sat(dot(v,n)),2.8);
    vec3 sun=sunKey;
    float sunlit=directVisibility(P,n,1.);
    vec3 lantern=normalize(vec3(-.13,.47,-.87));
    vec3 key=mix(sun,lantern,night);
    key=normalize(key);
    float diffuse=max(.0,(skin?.72:.91)*dot(n,key)+(skin?.28:.09));
    vec3 light=mix(vec3(1.,.882,.681)*sunlit,keyLight*1.21,night);
    vec3 ambient=mix(vec3(.423,.492,.555),vec3(.262,.282,.423),night)+sky*vec3(.236,.224,.24);
    ambient=mix(ambient,vec3(.147,.197,.386)+vec3(.197,.297,.54)*sat(dot(n,moonDirection)),nightfall);
    ambient+=localLight*(.072+.69*night)*(.84-.42*n.y);
    ambient+=vec3(.589,.346,.161)*sunlit*sat(dot(n,sun))*clockSky*night*
             (1.-nightfall)*smoothstep(.01,.115,sun.y);
    float blue=theater*cue;
    ambient=mix(ambient,vec3(.043,.159,.587)+keyLight*sky*.334,blue);
    float occlusion=smoothstep(.033,.313,localP.y)*.42+.58;
    if(kind==0.||kind==8.)occlusion*=1.-.39*(1.-smoothstep(.804,.872,localP.y))*smoothstep(.768,.82,localP.y);
    vec3 tint=metal?pigment*pigment:vec3(.04);
    vec3 spec=ggx(n,v,key,tint,matte)*light*light;
    vec3 col=pigment*(ambient+diffuse*light);
    col=sqrt(max(col*col+spec,vec3(.0)))*occlusion+rim*light*(hair?.39:.157);
    col+=rim*vec3(.13,.21,.28)*(.515+sky);
    col*=mix(vec3(1.),vec3(.449,.959,1.21),blue);
    if(kind==1.)col+=mix(albedo,vec3(.217,.82,1.),blue)*(.69+.28*thump+.419*night);
    #ifdef GPU
      gNormal=n;gRoughness=matte;gSpecular=tint;gClass=3.;gReflect=0.;
    #endif
    gl_FragColor=vec4(finish(col),1.);
  }`;

export function visitorRig(matrices){
  const steer=grip(scale);
  const delta=new T.Matrix4(),offset=new T.Matrix4(),euler=new T.Euler();
  const shoulder=new T.Vector3(),wrist=new T.Vector3();
  const route=new Float32Array(31),music=new Float32Array(31);
  function pivot(idx,parent,x,y,z,rx,ry=0,rz=0){
    delta.makeRotationFromEuler(euler.set(rx,ry,rz,'YXZ'));
    delta.setPosition(x,y,z);
    delta.multiply(offset.makeTranslation(-x,-y,-z));
    matrices[idx].multiplyMatrices(matrices[parent],delta);
  }
  return (body,phase,motion,portrait,curves)=>{
    const rest=body.mode==='beach',seat=body.mode==='boat'||body.mode==='wheel'||body.mode==='ride'||rest;
    const dance=seat?0:body.dance;
    const jump=clamp(body.air*32);
    const stride=body.stride,run=running(body.speed);
    const gait=seat?0:clamp(body.speed/.139)*(1.-dance)*(1.-jump);
    const step=cos(stride)*gait;
    const idle=seat?0:(1-gait)*(1-dance)*(1-jump);
    const nod=sin(phase*TAU),wave=cos(phase*PI);
    const breath=sin(body.time*2.19)*Number(motion);
    const close=body.first&&!seat;
    // Use recorded shoulder arcs and counter-rotation along with the
    // ground solver. Keep steering, reclining and seating in their IK frames.
    if(curves&&gait)sampleClip(route,curves,2,stride/TAU);
    const pair=body.pair;
    // Let one leg take the weight while both soles stay planted.
    const atEase=close?0:idle;
    const shift=atEase*(motion?sin(body.time*1.08+.76):.91);
    const pulseIdle=atEase*(motion?sin(phase*PI):0);
    const settle=atEase*(body.lead?.id==='cj'?.88:.62)+.11*shift;
    const balance=seat||close?0:(1-jump)*(1-dance);
    const drive=balance*clamp((body.speed-(body.weightSpeed??body.speed))*3.8,-1,1);
    const bank=balance*(body.bank||0);
    if(curves&&dance)sampleClip(music,curves,pair?.clip??7,phase*.125+.112,pair);
    const live=curves?gait*(1.-.69*run):0;
    const pulse=.5+.5*cos(phase*TAU-.416);
    const dip=dance*(close?.008+.024*pulse:.023+.066*pulse);
    const stance=seat?null:legs(body,gait,idle,jump,dip,run,phase);
    const sway=.012*step+.622*live*route[0]+(close?.009:.018)*dance*wave+
      .535*music[0]*dance+idle*(.005+.004*breath)+.026*shift-.015*bank;
    matrices[0].makeTranslation(sway,stance?.pelvis??-.006,0);
    const climb=stance?.climbing||0;
    const forward=climb>0?climb*(close?.061:.121):climb*.047;
    const lean=rest?.768:seat?-.127:-.027-gait*(.038+.229*run+forward)-.136*drive
      +dance*(close?.029*nod:.077*nod-.057+.583*music[6])-jump*.14;
    const twist=.096*settle+.17*bank+.021*pulseIdle+.103*step+.76*live*route[5]+(.161*wave+.718*music[5])*dance;
    const cant=-.039*settle+.049*shift+.105*bank+.013*pulseIdle+(seat?-.27:1)*body.lean-.021*step+.021*idle+.728*live*route[7]+.757*dance*music[7];
    pivot(1,0,0,.503,0,lean+.009*breath,twist,cant);
    // A little lag at the strap keeps the bag's mass independent of the
    // torso twist. It hangs still when the character stops walking.
    const lag=gait*(.029+.068*run)*sin(stride-.61);
    pivot(15,1,-.006,.663,.092,-.051*gait*(1.-cos(2.*stride-.3)),-lag,lag+.048*dance*wave);
    // A close orbit can put the camera in front of the visitor. Meet
    // the lens there and let the shoulders settle before the next step.
    const front=(body.frontView||0)*(1-gait)*(1-jump);
    const pose=body.lead?.build===8?front*(1-dance)*(.81+.19*(motion?cos(body.time*.93):1)):0;
    const conversation=body.world?.conversation;
    const cue=jobDelivery(body.world);
    const talking=cue&&conversation?.step&&body===body.world.journey;
    const speaking=talking&&cue.speaker==='me';
    const reply=talking?(speaking?.052*cue.accent:.084*cue.nod):0;
    const angle=(body.yaw-body.heading)*(1-(conversation?.weight||0));
    const look=Math.atan2(sin(angle),cos(angle));
    const glance=mix(clamp(look,-.724,.724)*.61,-sin(look)*.883,front);
    pivot(2,1,0,.819,0,clamp(-body.pitch,-.279,.281)*(1-.664*front)-.65*lean+.016*breath+.111*dance*nod-.016*settle+.024*pulseIdle+reply,
      glance-.631*twist+.096*dance*wave,-.61*cant-.044*pose);
    for(const [m,s] of sides.entries()){
      const a=3+6*m;
      if(rest){
        // Relax into the fabric with the hands behind the head and the
        // right ankle resting across the left, keeping the horizon clear.
        pivot(a,1,.129*s,.749,0,-.223,0,s*2.193);
        pivot(a+1,a,.131*s,.59,0,-.104,0,s*2.021);
        pivot(a+2,a+1,.131*s,.419,-.017,-.174,s*.438,s*.348);
        pivot(a+3,0,s*.055,.508,0,s>0?2.366:2.047,s>0?.267:-.093,s*.032);
        pivot(a+4,a+3,s*.055,.278,0,s>0?-.589:-.34);
        pivot(a+5,a+4,s*.055,.052,0,-.361,-s*.134,-s*.21);
        continue;
      }
      // An arm swing counterbalances the opposite foot. A raised arm or
      // a hand on the helm still bends at its own elbow and wrist.
      const at=9+11*m;
      const swing=Math.atan2(-route[at+2],-route[at+1]);
      const reach=Math.atan2(-route[at+5],-route[at+4]);
      const cast=mix(-s*step*(.464+.413*run),swing+.053,live*.849)+idle*(s*.138-.052+.047*breath);
      const flex=mix(.184+gait*(.296+.93*run)+.061*breath,clamp(reach-swing,.154,1.346),live*.837);
      const lift=jump*(.68+.4*s);
      const lead=.5+.5*sin(phase*PI*.25+s*1.681);
      const air=close?1.:clamp(lead*2.-.18);
      const low=curves?Math.atan2(-music[at+2],-music[at+1]):.136;
      const high=1.876+.271*s*wave+.146*nod;
      const swingBeat=pair?sin(phase*PI*.5)*pair.swing*dance:0;
      const bounce=pair?.bounce||0;
      // Relax the arms between phrases. Counter the spine's rotation
      // with a little shoulder abduction to leave a clear sightline
      // between the hands, even at the extreme of the bounce.
      const pulseArm=sin(phase*PI+s*1.31);
      const raised=pair?.904+(1.027-.064*portrait)*pair.high-.17*s*swingBeat-.128*bounce*nod+.132*pulseArm:
        close?1.961+.096*s*wave+.024*nod:mix(.362+.715*low,high,air);
      const posing=body.portrait==='groove';
      const spread=posing?.213-.149*portrait+.042*pulseArm:pair?.126+.071*s*swingBeat-.066*portrait:close?.127-.114*dance:.127+dance*(.192+.281*air+.111*sin(phase*PI*.523+s));
      const inward=posing?s*(.053+.176*portrait+.028*air)-.863*twist:pair?(.082+.182*portrait+.035*pair.high)*s+.091*swingBeat-.68*twist:
        s*(.075+.229*portrait);
      const handOnHip=m?0:pose;
      const loose=m?settle:0;
      const gesture=speaking&&!m?cue.hand:0;
      const arm=seat?.82:mix(cast-.135-.39*run*gait+lift,raised,dance)+.33*gesture;
      pivot(a,1,.129*s,.749,0,mix(arm+.124*atEase-.043*s*atEase,-.206,handOnHip)-.19*loose+.024*pulseIdle,
        s*.041*(1-handOnHip)+(close||posing?inward*dance:0),
        seat?-s*.064:mix(s*(spread+.069*gait+.523*jump-.074*atEase+.031*loose),-.793,handOnHip));
      const curl=mix(1.146+.177*sin(phase*PI+s),.816+.163*nod,air);
      const paired=pair?.822-.296*pair.high-.136*nod*bounce+.073*cos(phase*PI+s):0;
      const bend=seat?.463:mix(flex,pair?paired:close?.496-.063*nod:curl,dance)+gesture;
      pivot(a+1,a,.131*s,.59,0,mix(bend+.063*atEase,1.174,handOnHip)+.336*loose-.036*pulseIdle,-s*.076*(1-handOnHip),.937*handOnHip-.161*loose-.021*s*atEase);
      pivot(a+2,a+1,.131*s,.419,-.017,mix(.09,close?-.34+.072*wave:.09+.177*wave,dance)+.087*handOnHip,
        s*(.21+(close?1.934:.39)*dance)-.263*handOnHip,close?.576*dance*s:.143*handOnHip);
      if((pair&&close||posing)&&dance>0){
        // Guide the wrist by rotating the complete limb at the shoulder.
        // Measure the sightline in the player's local frame. At eye level
        // the camera sits .018 world units ahead of the body.
        shoulder.set(.129*s,.749,0).applyMatrix4(matrices[1]);
        wrist.set(.131*s,.419,-.017).applyMatrix4(matrices[a+1]);
        const depth=-(wrist.z+.018/scale)*cos(body.pitch)+(.2075/scale-wrist.y)*sin(body.pitch);
        const radius=Math.max(.061,depth*(body.cone??.59));
        const flank=radius*(.478+1.074*(1-portrait)**2);
        const x=wrist.x*s;
        // During a portrait, keep raised fingertips clear of the face
        // while staying inside the sides of a phone's frame.
        const guided=posing?clamp(x,.128+.028*clamp((wrist.y-.59)*6),.231-.06*portrait):
          clamp(x,.447*radius,flank);
        const turn=s*dance*clamp(.922*(x-guided)/Math.max(.135,shoulder.z-wrist.z),-.239,.342);
        if(turn){
          delta.makeRotationY(turn).setPosition(shoulder);
          delta.multiply(offset.makeTranslation(-shoulder.x,-shoulder.y,-shoulder.z));
          for(let n=a;n<=a+2;n++)matrices[n].premultiply(delta);
        }
      }
      if(body.mode==='boat')steer(matrices,body,a,s);
      const foot=stance?.feet[m];
      pivot(a+3,0,s*.055,.508,0,foot?.hip??1.55,stance?.turn??0,
        seat?s*.076:s*(.009+dance*.071)-sway*2.189*(1.-jump));
      pivot(a+4,a+3,s*.055,.278,0,foot?.knee??-1.504);
      pivot(a+5,a+4,s*.055,.052,0,foot?.ankle??0,-s*idle*.144);
    }
    // Riding, fighting and aiming replace any of these joints. pivot()
    // works from parent to child, in the bind space of the travel rig.
    body.ride?.pose?.(matrices,pivot,body,phase);
    body.act?.(matrices,pivot,body,phase);
    if(body.world?.journey===body)body.world.byId.games?.stalls?.pose(matrices);
    // Fights and falls (stances.js) have the last word over other poses.
    body.stance?.apply(matrices,body);
  };
}

// Keep the torso visible below the wearer's chin. Cut the hidden head
// out of the index buffer so no hair or eyelid crosses the near plane.
function belowEyes(full,highNeck=false){
  const view=new T.BufferGeometry();
  const {position,chart}=full.attributes;
  for(const [name,attr] of Object.entries(full.attributes))view.setAttribute(name,attr);
  const index=full.index.array,kept=[];
  for(let i=0;i<index.length;i+=3){
    const v=index[i],kind=chart.getX(v);
    if(kind===0?!highNeck&&position.getY(v)>.811:kind<8)continue;
    kept.push(v,index[i+1],index[i+2]);
  }
  return view.setIndex(kept);
}

function traveller(parent,U,pose,uniforms,people){
  const actor=participant(U),rig=actor.mesh;
  actor.wearer.value=1;
  parent.add(rig);
  rig.scale.setScalar(scale);
  const views=new Map();
  let person,previousLead;
  const outfit=lead=>{
    const next=people[lead?.build??0];
    if(person!==next||lead!==previousLead){
      previousLead=lead;
      person=next;
      actor.select(person,lead?.face??1,0,lead?.hair??3,false,lead?.seed??0,person.cut===8?1:0);
      actor.dye.set(-1,-1,4.61,0);
      if(lead?.id==='kit')actor.trousers.set(.128,.142,.179);
      else actor.trousers.set(.17,.208,.284);
      actor.hair.fromArray(lead?.roots??[.172,.117,.081]);
      actor.tone.fromArray(lead?.tone??[.729,.469,.336]);
      if(!views.has(person)){
        const third=rig.geometry;
        views.set(person,{third,first:belowEyes(third,person.cut===8),fit:fitTraveller(person)});
      }
    }
    return views.get(person);
  };
  return (body,mesh,embodied,phase)=>{
    rig.visible=mesh.visible;
    if(!rig.visible)return;
    const {third,first,fit}=outfit(body.lead);
    rig.position.copy(mesh.position);
    rig.quaternion.copy(mesh.quaternion);
    rig.geometry=embodied?first:third;
    actor.trim.visible=!embodied;
    actor.device.visible=body.lead?.id==='nara'&&!body.touch&&!body.pair?.claps&&!embodied;
    if(actor.device.visible)actor.device.geometry=foldingFan(person);
    actor.tee.copy(uniforms.jersey.value);
    actor.accent.copy(uniforms.sling.value);
    if(body.lead===mali)actor.accent.set(.692,.533,.801);
    else if(body.lead){
      actor.tee.set(.961,.961,.941);
      actor.accent.set(.58,.718,.824);
    }
    actor.show.copy(uniforms.keyLight.value);
    actor.spill.copy(uniforms.localLight.value);
    actor.key.set(-.18,.51,-.84).normalize();
    const dance=body.dance,still=!U.motion.value,time=still?0:body.time;
    actor.dye.x=body.lead?-1:[-1,0,7,12,10][body.outfit];
    if(person.cut===8&&!still){
      const walk=clamp(body.speed/.233);
      actor.trailing.set(.014*walk*sin(body.stride-.617)+.021*dance*sin(phase*PI-.34),
        .007*dance*cos(phase*TAU-.41)+.004*walk*sin(2*body.stride-.67),
        .002*sin(time*1.51)+.008*walk+.009*dance*cos(phase*PI));
    }else if(body.lead&&!still&&body.walking){
      const stride=clamp(body.speed/.35);
      actor.trailing.set(.004*stride*sin(body.stride+.521),.004*dance*cos(phase*PI),
        .0038*stride*cos(2*body.stride)+.003*dance*sin(phase*PI));
    }else actor.trailing.set(0,0,0);
    playerExpression(actor,time,phase,dance,still);
    if(body.portrait){
      const smile=body.portrait==='smile';
      actor.expression.set(smile?.592:.66,smile?.053:.127,.171);
      actor.gaze.set(-.011,-.078);
      actor.articulation.set(.046,.317,.097);
    }else{
      actor.articulation.set(0,0,0);
      const cue=jobDelivery(body.world);
      if(cue?.speaker==='me')deliver(actor,cue);
    }
    fit(actor.joints,pose,embodied?clamp(2.5*dance-1.5):0,phase);
    for(const [i,s] of sides.entries()){
      const pulse=sin(phase*PI+s*1.135);
      const rest=.31+.055*sin(time*2.16+s)+.137*running(body.speed);
      const signal=body.pair?dance*body.pair.high*clamp((-s*sin(phase*PI*.5)-.359)*1.73):
        dance*clamp((sin(phase*PI*.25+s*1.681)-.701)*4.);
      const hand=body.pair?.392*(1-body.pair.high)+.082*pulse:-.061+.074*pulse;
      const curl=body.mode==='boat'?.755:mix(mix(rest,hand+signal*.821,dance),body.fist??0,body.fist??0);
      actor.curl.setComponent(i,curl);
      actor.point.setComponent(i,signal);
    }
    if(body.world?.journey===body){
      const run=body.world.byId.jobs?.active;
      if(run?.carrying)run.item?.curl(actor.curl);
      body.world.byId.games?.stalls?.curl(actor.curl);
    }
    if(actor.device.visible)actor.curl.y=.68;
    if(body.pair?.claps)clapAlong(actor,person,body);
    else meetPalm(actor,person,body.touch,1);
  };
}

export function visitor(parent,U,lights,renderer,cast=()=>null){
  const pose=Array.from({length:16},()=>new T.Matrix4());
  const animate=visitorRig(pose);
  const uniforms={...U,pose:{value:pose},behindEyes:{value:0},localLight:{value:new T.Vector3()},
    pilot:{value:0},keyLight:{value:new T.Vector3()},jersey:{value:new T.Vector3()},sling:{value:new T.Vector3()}};
  const {geo,pack}=figure();
  const mesh=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide
  }));
  mesh.scale.setScalar(scale);
  mesh.frustumCulled=false;
  const project=bodyShadow(renderer,mesh,U,pose);
  parent.add(mesh);
  let previous,wearer;
  const tint=(c,target)=>target.set((c>>16)/255,(c>>8&255)/255,(c&255)/255);
  return (body,camera)=>{
    const session=camera.session;
    if(session){
      body={...body,walking:body.walking,first:body.first||!!session.embodied,yaw:session.yaw,pitch:session.tilt,heading:session.yaw,pair:session.pair,touch:session.touch,cone:session.cone,aspect:camera.aspect,
        dance:Math.max(session.dance,session.hands)};
      if(session.portrait)Object.assign(body,{first:false,frontView:1,portrait:session.portrait,
        yaw:session.photoHeading,heading:session.photoHeading,
        pitch:session.pitchToLens,dance:session.portrait==='groove'?1:0});
    }
    if(!wearer&&cast()){
      wearer=traveller(parent,U,pose,uniforms,cast());
      mesh.geometry=pack;
    }
    const rest=body.mode==='beach',seat=body.mode==='boat'||body.mode==='wheel'||body.mode==='ride'||rest;
    const embodied=body.first&&(body.walking||body.mode==='boat'||body.mode==='ride'||rest);
    mesh.visible=camera.hero||embodied||!!session?.portrait||(seat&&!body.first);
    uniforms.behindEyes.value=Number(embodied);
    let phase=body.pair?.beats??(U.motion.value?danceClock(U).beats:body.time*1.91);
    if(body.portrait){
      if(!U.motion.value){body.time=0;phase=2.522}
      if(camera.capture&&session.exposure?.pose===body.portrait){
        // Keep the pose visible at the instant the shutter was pressed,
        // even when encoding the next frame takes time.
        phase=session.exposure.phase;
        body.time=session.exposure.time;
      }else session.exposure={phase,time:body.time,pose:body.portrait};
    }
    if(body.walking||mesh.visible)animate(body,phase,U.motion.value,clamp(1.37-camera.aspect),cast()?.curves);
    project(body,camera.facing);
    if(!mesh.visible){wearer?.(body,mesh,embodied,phase);return}
    uniforms.pilot.value=Number(body.mode==='boat');
    if(body.mode==='boat'){
      mesh.position.copy(aboard(body,0,pilotSeat,0));
      mesh.rotation.copy(attitude(body));
    }else if(body.mode==='ride'&&body.ride?.seat){
      // The vehicle writes the pelvis frame of its driver.
      body.ride.seat(body,mesh);
    }else if(body.orientation){
      mesh.position.set(body.x,body.y+(body.lift||0)+body.air,body.z);
      mesh.quaternion.copy(body.orientation);
    }else{
      mesh.position.set(body.x,body.y+(rest?-.112:seat?-.093:body.air),body.z);
      mesh.rotation.set(0,body.mode==='wheel'||embodied&&body.walking?body.yaw:camera.facing??body.heading,0);
    }
    if(previous!==body.outfit){
      const [a,b]=colours[body.outfit];
      tint(a,uniforms.jersey.value);tint(b,uniforms.sling.value);
      previous=body.outfit;
    }
    const spot=lights.at(body.x,body.y+.167,body.z);
    uniforms.localLight.value.fromArray(spot);
    const wash=uniforms.keyLight.value;
    wash.set(.934,.593,.313);
    if(body.near?.color)wash.setFromColor(new T.Color(body.near.color).convertLinearToSRGB());
    wash.multiplyScalar(.834+.173*U.thump.value);
    wearer?.(body,mesh,embodied,phase);
    if(wearer&&body.lead)mesh.visible=false;
  };
}
