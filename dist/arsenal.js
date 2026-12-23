// Six water toys: how each one handles, and what it looks like. Models are
// drawn in centimetres around the centre of the trigger grip, pointing at
// -z. soak-hold.js puts them in the hands and soak-material.js shades them.
import {Batch,PI,TAU,alloy,clamp,cos,lit,paint,sides,sin} from './model.js';

// One bind-space unit is a person's height. See docs/sandbox.md.
export const cm=1/178;
// Distances are in world units of 8 m, so range 1 is 8 m.
// speed, drag     launch speed and air resistance, which set the range
// flow            tank share used per second (or per shot)
// soak            wetness per second of contact (or per direct hit)
// rate            water parcels per second in each jet
// pace            walking speed while it is in the hands
// kick, push      camera recoil, and the shove that walks you backwards
const tools=[
  {id:'hands',name:'Bare hands',kind:'none',price:0,pace:1},
  {id:'pistol',name:'Squirt Pistol',note:'Quick squirts. Light on its feet.',kind:'stream',price:0,
    speed:1.36,drag:.3,range:1,flow:.13,soak:.62,rate:50,radius:.0027,wobble:.006,
    pulse:.27,burst:.17,pace:1,kick:.1,push:0,fill:1.7,hold:'pistol',jets:[0]},
  {id:'pump',name:'Pump Blaster',note:'Pump it up for the longest jet on the island.',kind:'stream',price:120,
    speed:1.94,drag:.27,range:2,flow:.085,soak:.95,rate:50,radius:.0036,wobble:.004,
    pressure:{pumps:5,drain:.3,least:.5},pace:.94,kick:.07,push:.02,fill:2.6,hold:'blaster',jets:[0]},
  {id:'triple',name:'Triple Shot',note:'Three jets that cover a whole row of dancers.',kind:'stream',price:220,
    speed:1.46,drag:.36,range:1.12,flow:.13,soak:.62,rate:40,radius:.0029,wobble:.008,
    pace:.92,kick:.09,push:.03,fill:2.6,hold:'blaster',jets:[-.15,0,.15]},
  {id:'cannon',name:'Soaker Cannon',note:'A backpack of water and a jet that pushes back.',kind:'stream',price:480,
    speed:1.86,drag:.34,range:1.75,flow:.075,soak:1.9,rate:50,radius:.0078,wobble:.007,
    ramp:.42,pace:.6,kick:.17,push:.34,fill:4,hold:'cannon',jets:[0],pack:true},
  {id:'balloon',name:'Balloon Launcher',note:'Lobs water balloons. They bounce once, then burst.',kind:'balloon',price:340,
    speed:1.95,drag:.1,range:2.5,flow:.125,soak:.85,splash:.24,every:.72,radius:.0135,
    pace:.84,kick:.62,push:.26,fill:3.1,hold:'shoulder',jets:[0]},
  {id:'bubbles',name:'Bubble Blaster',note:'Harmless. Mostly. Hold it on someone and see.',kind:'bubble',price:260,
    speed:.92,drag:1.15,range:.62,flow:.07,soak:.12,giggle:.13,every:.085,radius:.0125,
    pace:.97,kick:.025,push:0,fill:2.1,hold:'blaster',jets:[0]}
];
export const arsenal=Object.fromEntries(tools.map(t=>[t.id,t]));
export const order=tools.map(t=>t.id);

// What the tank holds. Tap water is free. The rest comes from the Fizz Bar.
export const waters={
  plain:{name:'Water',tint:[.62,.86,.96],glow:0,power:1,soak:1,price:0},
  glow:{name:'Glow Water',tint:[.16,1,.72],glow:1,power:1,soak:1,price:18,note:'Lights up at night'},
  foam:{name:'Foam Party',tint:[.97,.95,1],glow:.05,power:.88,soak:1.5,foam:true,price:22,note:'Thick, white, everywhere'},
  fizz:{name:'Super Fizz',tint:[1,.62,.78],glow:.16,power:1.17,soak:1.15,fizz:true,price:28,note:'Extra pressure'}
};
export const upgrades={
  tank:{name:'Bigger tank',levels:3,price:[90,170,290],step:.3},
  tap:{name:'Quick-fill valve',levels:3,price:[60,120,210],step:.45},
  nozzle:{name:'Tuned nozzle',levels:3,price:[110,200,330],step:.07}
};

const gloss=c=>paint(c,27),matte=c=>paint(c,0),rubber=c=>paint(c,22),clear=c=>paint(c,5);
// Gauge lights come on one after another as the pressure rises.
const gauge=(c,i)=>paint(c,1,2.2,i);
const steel=alloy(0xc3ccd2),dark=alloy(0x4b5058),brass=alloy(0xe0ab55);
const black=rubber(0x1b1e26),ink=matte(0x23252e);

// Outlines run forwards and up, and are extruded across the body.
function side(q,c,points,width,bevel=.35,x=0){
  q.at(x,0,0,PI/2).poly(c,points,-width/2+bevel,Math.max(.05,width-2*bevel),bevel);
}
// Turned parts along the barrel. The profile is [radius, distance forward].
const turn=(q,c,x,y,z,profile,n=28)=>q.at(x,y,z,0,0,-PI/2).lathe(c,profile,n);
const tube=(q,c,y,from,to,r,top=r,n=20,x=0)=>q.rod(c,[x,y,-from],[x,y,-to],r,top,n);
function hoop(q,c,y,forward,r,t,x=0,n=28){q.ring(c,x,y,-forward,r,t,true,n,TAU,7)}
function screw(q,x,y,forward,r=.34){
  const s=Math.sign(x);
  q.rod(dark,[x-s*.1,y,-forward],[x+s*.12,y,-forward],r,r*.9,10);
  q.box(ink,x+s*.13,y,-forward,.05,r*.32,r*1.35);
}
function trigger(q,c,y=1.6,forward=3.1,size=1){
  const s=size;
  side(q,c,[[forward,y+1.5*s],[forward+1.1*s,y+1.4*s],[forward+.75*s,y+.1*s],[forward+1.25*s,y-1.3*s],[forward+.45*s,y-1.2*s],[forward-.1*s,y+.1*s]],1.1,.18);
}
function guard(q,c,y=2.4,forward=5.2,r=.42){
  q.path(c,[[0,y+.6,-forward-1.5],[0,y-2.8,-forward-1.3],[0,y-4.2,-forward+1.2],[0,y-3.6,-forward+4]],r,18,8);
}
// A stippled grip with finger ridges, leaning back like a real one.
function handle(q,c,trim=black,height=9.4,width=3.1){
  const h=height/9.4;
  side(q,c,[[-2.5,4],[1.9,4],[1.2,.6],[.3,-2.4*h],[-.8,-5.4*h],[-5.1,-5*h],[-4.2,-1.5*h],[-3,1.4]],width,.7);
  for(const s of sides)side(q,trim,[[-2.1,2.6],[.7,2.6],[.2,.2],[-.6,-2.2*h],[-1.5,-4.5*h],[-4.2,-4.2*h],[-3.5,-1.2*h],[-2.6,1.3]],.5,.14,s*(width/2+.04));
  for(let i=0;i<4;i++)q.rod(trim,[-width*.33,1.9-i*1.9*h,-1.62+i*.62],[width*.33,1.9-i*1.9*h,-1.62+i*.62],.62,.62,9);
}
function cap(q,c,x,y,z,r,up=true){
  const k=up?q.at(x,y,z):q.at(x,y,z,0,0,PI/2);
  k.lathe(c,[[r*1.05,0],[r*1.12,.2],[r*1.12,1.2],[r,1.5],[.01,1.55]],24);
  for(let i=0;i<16;i++)k.at(0,0,0,i*TAU/16).box(c,0,.72,r*1.12,.42,.95,.3);
}
// A droplet badge on both flanks.
function badge(q,c,y,forward,size,width){
  for(const s of sides){
    const k=q.at(s*(width/2),y,-forward,s*PI/2);
    const points=Array.from({length:18},(_,i)=>{
      const a=i*TAU/18,r=size*(.5+.5*(1-clamp(cos(a))**5*.1));
      return [r*sin(a)*.72,-r*cos(a)*.72+(cos(a)<-.72?size*.62*(-cos(a)-.72)/.28:0)];
    });
    k.poly(c,points,-.02,.12,.05);
  }
}

const models={
  pistol(b){
    const q=b.root.scale(cm).at(0,.9,0),shell=clear(0x18b9b4),orange=gloss(0xff7a1f),lime=gloss(0xc9ec3a);
    side(q,shell,[[-6,3.4],[-5.6,6.6],[-3.4,8.2],[9.6,8.2],[13.6,7.2],[14,4.7],[12.4,3.3],[4,2.9],[-5,2.6]],3.4,.75);
    handle(q,gloss(0x12908f),black,9.4,2.9);
    // The seam of the two moulded halves, with raised piping around it.
    q.path(gloss(0x0f7f80),[[0,2.7,5],[0,3.4,6.1],[0,6.7,5.7],[0,8.35,3.3],[0,8.35,-9.6],[0,7.3,-13.7]],.24,40,6);
    for(const s of sides){
      for(let i=0;i<4;i++)q.box(lime,s*1.78,6.7-i*.86,-9.4-i*.5,.22,.42,3.2-i*.5);
      screw(q,s*1.7,3.9,-3.6);screw(q,s*1.7,7.1,1.2,.28);screw(q,s*1.45,-3.2,-3.1,.3);
    }
    badge(q,lime,5.4,1.8,1.5,3.5);
    turn(q,orange,0,5.8,-13.2,[[2.2,0],[2.35,.5],[2.05,1],[1.5,1.4],[1.32,3.2],[1.6,3.5],[1.6,4.1],[1.1,4.5],[.42,4.5],[.36,3.2]],26);
    hoop(q,lime,5.8,14.7,1.42,.17);
    trigger(q,orange,2.1,3.2);guard(q,gloss(0x12908f),3,5.1,.4);
    // Filler cap at the back on its little strap, and a sight fin.
    cap(q,orange,0,6.9,4.3,1.25);
    q.path(orange,[[.9,7.7,4.2],[1.7,8.5,3],[1.1,8.4,1.6]],.17,12,6);
    side(q,orange,[[9.4,8.1],[11.8,7.9],[11.6,9],[10.9,9.3]],.8,.15);
    return {muzzle:[0,6.7,-18],tank:{c:[0,6.4,-4],h:[1.6,2.5,9.6]}};
  },
  pump(b,slide){
    const q=b.root.scale(cm).at(0,.4,0),yellow=gloss(0xffc21a),orange=gloss(0xff6224),blue=gloss(0x1d6fe0),navy=gloss(0x15356e);
    side(q,yellow,[[-6.4,4.2],[-7.2,8.8],[-4.6,11.2],[15.4,11.2],[20.2,9.8],[20.6,4.9],[17,3],[5.6,2.8],[4.6,3.4]],5.2,.95);
    side(q,orange,[[-5,8.9],[17.4,8.9],[19.4,8],[19.4,7],[16.4,7.7],[-5.6,7.7]],5.66,.3);
    handle(q,navy);
    // A skeleton stock with a soft butt pad.
    side(q,navy,[[-6,9.6],[-6,6.8],[-19,5.6],[-19.8,-1.6],[-22,-1.4],[-22,9.4],[-19.4,10]],2.9,.6);
    side(q,navy,[[-6,5.2],[-6,3.4],[-17,-.2],[-20,-1.4],[-20,1]],2.1,.4);
    side(q,black,[[-21.8,-2.4],[-23.6,-2],[-23.8,9.2],[-21.8,10.2]],3.7,.6);
    for(let i=0;i<6;i++)q.box(ink,0,-.4+i*1.6,23.7,3.1,.5,.4);
    // The bottle sits on top, tilted towards the pump.
    const bottle=q.at(0,16.3,1.5,0,0,.05);
    turn(bottle,clear(0x46d36b),0,0,0,[[.01,-10.9],[2.6,-10.8],[4.4,-9.6],[4.9,-7.4],[4.9,-3.6],[4.55,-3],[4.55,-2.3],[4.9,-1.7],[4.9,4.4],[4.5,6.6],[3.2,8.2],[2.2,8.8]],34);
    turn(bottle,orange,0,0,0,[[2.7,8.2],[2.9,8.4],[2.9,10],[2.4,10.4],[.01,10.5]],26);
    for(let i=0;i<14;i++)bottle.at(0,0,0,0,i*TAU/14).box(orange,0,2.9,-9.2,.5,.3,1.3);
    for(const z of [-7.2,3.4]){hoop(bottle,navy,0,-z,4.98,.3);side(q,navy,[[-z-1.2,10.6],[-z+1.2,10.6],[-z+.7,12.4],[-z-.7,12.4]],2.4,.3)}
    q.path(rubber(0x2a6cff),[[0,16.2,-9],[1.6,16.4,-11.8],[2.2,13.6,-14.4],[1.5,10.8,-15.6]],.55,20,9);
    // Barrel, air rail and the orange safety tip.
    tube(q,navy,7.8,19,34,2.25,1.95,24);
    for(let i=0;i<4;i++)hoop(q,blue,7.8,22+i*3,2.24-.06*i,.27);
    turn(q,orange,0,7.8,-33.4,[[2.1,0],[2.9,.6],[2.9,1.5],[2.2,2.2],[1.85,4.4],[2.3,5],[2.3,5.7],[1.5,6.2],[.62,6.2],[.5,4.2]],28);
    tube(q,steel,3.5,16,33.5,.82,.82,16);
    side(q,navy,[[32,5.8],[34.6,6],[34.4,2.6],[32.4,2.4]],2.2,.35);
    trigger(q,orange,2.1,3.4,1.1);guard(q,navy,3.1,5.4,.46);
    for(const s of sides){
      for(const [y,f] of [[4.4,-4.6],[10,-3],[10.1,14],[4.2,16.6]])screw(q,s*2.6,y,f);
      for(let i=0;i<5;i++)q.box(ink,s*2.62,5.3,-8.4-i*1.35,.12,1.5,.55);
    }
    badge(q,gloss(0xffffff),5.7,1.2,1.35,5.25);
    // The dial faces the player: eight lamps in an arc around a needle hub.
    const dial=q.at(0,9.7,7.2,0,0,-.35);
    turn(dial,dark,0,0,0,[[1.9,-1],[2.1,-.6],[2.1,.1],[1.75,.25]],26);
    dial.rod(matte(0xf4f1e6),[0,0,.55],[0,0,.75],1.72,1.72,24);
    for(let i=0;i<8;i++){
      const a=-2.2+4.4*i/7;
      dial.orb(gauge([0x4cff7a,0x4cff7a,0x8dff5a,0xd8f23e,0xffd92e,0xffa928,0xff6a26,0xff3c2e][i],i+1),1.3*sin(a),1.3*cos(a),.82,.23,.23,.15,8);
    }
    const f=slide.root.scale(cm).at(0,.4,0);
    turn(f,blue,0,3.5,-19.2,[[.95,0],[2.2,.1],[2.6,.7],[2.6,10.4],[2.2,11.2],[.95,11.4]],28);
    for(let i=0;i<7;i++)hoop(f,rubber(0x123f8a),3.5,20.7+i*1.34,2.62,.36);
    return {muzzle:[0,8.2,-39.8],tank:{c:[0,16.7,1],h:[4.9,4.9,9.8]},
      fore:{at:[0,3,-24.8],palm:[0,1,0],fingers:[.62,.1,-.78]},slide:[0,0,6.2]};
  },
  triple(b,drum){
    const q=b.root.scale(cm).at(0,.4,0),plum=gloss(0x7a2bd0),pink=gloss(0xff3f8f),cyan=gloss(0x27d3f2),white=gloss(0xf3f0fb);
    side(q,plum,[[-8.4,3.6],[-9.6,8.4],[-6.4,12],[-1,12.2],[-1,3.2]],6.2,1);
    side(q,plum,[[11.4,3.2],[11.4,12.2],[16.4,12],[20.4,9.6],[20.4,4.8],[17.4,3]],6.8,1);
    side(q,white,[[-2,4.8],[12.4,4.8],[12.4,2.9],[-2,2.9]],4.4,.5);
    side(q,pink,[[-8.6,9.4],[-6.2,13.2],[13.8,13.2],[18.6,11],[18.6,9.9],[13.4,12],[-5.6,12],[-7.8,8.8]],2.6,.45);
    handle(q,plum);
    side(q,plum,[[-8.6,8.8],[-8.8,4.4],[-17.4,2.2],[-18.4,8.8]],3.4,.8);
    side(q,black,[[-18,1.4],[-19.7,1.7],[-19.7,9.2],[-18,9.6]],4,.55);
    trigger(q,pink,2.1,3.4,1.1);guard(q,plum,3.1,5.4,.46);
    // Three barrels fan out of a turned manifold.
    turn(q,white,0,7.6,-19,[[3.2,0],[4.3,.8],[4.3,2.6],[3.6,3.4],[.01,3.5]],30);
    const heads=[];
    for(const [i,a] of [-.15,0,.15].entries()){
      const k=q.at(a*17,7.6,-21,-a);
      k.rod(plum,[0,0,0],[0,0,-10.5],1.75,1.5,20);
      for(let j=0;j<3;j++)k.ring([pink,cyan,pink][i],0,0,-2.4-2.6*j,1.72,.24,true,24);
      turn(k,[pink,cyan,pink][i],0,0,-10,[[1.6,0],[2.15,.5],[2.15,1.4],[1.55,2],[1.35,3.6],[.55,3.6],[.45,2.2]],24);
      heads.push([a*17+sin(a)*13.8,8,-21-cos(a)*13.8]);
    }
    side(q,plum,[[17,3.4],[21.6,3.4],[20.7,-1],[20.2,-6.4],[16.4,-6.4],[16.6,-1]],2.8,.8);
    for(let i=0;i<4;i++)q.rod(black,[-1,1.4-i*1.8,-20.9+i*.2],[1,1.4-i*1.8,-20.9+i*.2],.62,.62,9);
    for(const s of sides){
      for(const [y,f] of [[10,-6.4],[5,-6.8],[10.6,14.6],[4.7,17.6]])screw(q,s*(f>0?3.4:3.1),y,f);
      q.box(gauge(0x39e6ff,0),s*3.16,7.6,5.3,.14,.6,3);
    }
    badge(q,cyan,7.4,15.6,1.4,6.86);
    // The drum turns while it fires.
    const d=drum.root.scale(cm).at(0,8,0);
    turn(d,clear(0xffa02a),0,0,0,[[2.2,-.4],[5.4,0],[6.1,.7],[6.1,9.6],[5.4,10.4],[2.2,10.8]],40);
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      d.rod(plum,[6.1*sin(a),6.1*cos(a),-.6],[6.1*sin(a),6.1*cos(a),-9.8],.5,.5,8);
    }
    for(const f of [.6,9.8])d.ring(pink,0,0,-f,6.1,.42,true,40,TAU,8);
    return {muzzles:heads,muzzle:[0,8,-34.9],tank:{c:[0,8.4,-5.2],h:[6,6,5.2]},turn:[0,8.4,0],
      fore:{at:[0,-.8,-18.8],palm:[1,0,0],fingers:[0,-.1,-1]}};
  },
  cannon(b){
    const q=b.root.scale(cm),white=gloss(0xf2f4f6),coral=gloss(0xff5040),navy=gloss(0x173a5e),aqua=gloss(0x21c4d6);
    // Firefighter proportions: a fat valve body, a steel shroud and a brass nozzle.
    turn(q,white,0,6.5,8,[[.01,-3],[3.4,-2.8],[5.4,-1.4],[6.2,1],[6.2,17],[5.8,18.4],[5,19]],36);
    turn(q,coral,0,6.5,8,[[6.28,4],[6.42,4.3],[6.42,7.4],[6.28,7.7]],36);
    turn(q,navy,0,6.5,8,[[6.28,9.2],[6.42,9.5],[6.42,10.2],[6.28,10.5]],36);
    turn(q,steel,0,6.5,-10.5,[[4.9,0],[5.1,.4],[5.1,18.4],[4.8,19]],36);
    for(let j=0;j<4;j++)for(let i=0;i<10;i++){
      const a=(i+.5*(j%2))*TAU/10;
      q.at(0,6.5,-13.8-j*3.9,0,a).rod(ink,[0,5,0],[0,5.2,0],1,1,12);
    }
    turn(q,navy,0,6.5,-29,[[5.3,0],[5.6,.4],[5.6,2.4],[4.8,3],[4,3.4]],36);
    turn(q,brass,0,6.5,-32,[[3.9,0],[4.1,.5],[3.4,1.6],[2.7,5.8],[2.9,7],[3.8,8.2],[4,9.2],[3.5,9.6],[2.1,9.4],[1.5,6]],36);
    for(let i=0;i<8;i++)q.at(0,6.5,-35.4,0,i*TAU/8).box(brass,0,3.05,0,.5,.7,3.2);
    handle(q,navy,black,10,3.3);
    side(q,navy,[[-3,2.8],[3,2.8],[4,1],[-3,.6]],3.6,.4);
    trigger(q,coral,1.2,3.4,1.15);guard(q,navy,2,5.4,.5);
    // Carry handle over the balance point.
    q.path(navy,[[0,11.8,2],[0,15.6,.4],[0,17.4,-3.4],[0,17.4,-11],[0,15.8,-14.6],[0,11.4,-16]],1.05,34,12);
    tube(q,black,17.4,3.6,11,1.42,1.42,18);
    for(let i=0;i<7;i++)hoop(q,rubber(0x30343e),17.4,4.1+i*1.05,1.44,.2);
    // Red valve wheel on the left and the pressure lamps on the breech.
    const wheel=q.at(-6.6,6.5,-3.4,PI/2);
    wheel.ring(coral,0,0,-1.6,2.9,.42,true,28);
    for(let i=0;i<3;i++)wheel.at(0,0,-1.6,0,i*PI/3).box(coral,0,0,0,.6,5.6,.5);
    wheel.rod(steel,[0,0,.8],[0,0,-2],.8,.8,14);
    q.rod(steel,[5.6,6.5,-3.4],[7,6.5,-3.4],1.6,1.6,18);
    for(let i=0;i<8;i++)q.orb(gauge(i<5?0x54f0ff:i<7?0xffe14a:0xff5c3a,i+1),-3.2+i*.91,11.1-.17*(i-3.5)**2*.3,9.6,.32,.32,.26,8);
    for(const s of sides){
      side(q,aqua,[[-7,9.4],[8,9.4],[9.6,8.4],[-7,8.4]],.3,.08,s*5.7);
      for(const f of [-6.4,6.8])screw(q,s*6.1,6.5+(f>0?2:0),f);
    }
    // The feed coupling. The hose itself is drawn from here to the pack.
    q.rod(steel,[0,3.4,9.6],[0,1.8,12.6],1.9,1.9,18);
    q.rod(brass,[0,2.2,11.9],[0,1.2,13.7],2.2,2.2,18);
    return {muzzle:[0,6.5,-41.8],tank:null,feed:[0,1,13.8],
      fore:{at:[0,17,-7.2],palm:[0,-1,0],fingers:[.45,-.2,-.86]}};
  },
  balloon(b){
    const q=b.root.scale(cm).at(0,.4,0),mint=gloss(0x2fc48d),cream=gloss(0xfff3d6),red=gloss(0xf2483f),navy=gloss(0x1e3557);
    // Hollow at both ends, with a striped muzzle.
    turn(q,mint,0,11,0,[[5.5,-34],[6.4,-34.4],[6.7,-33.4],[5.9,-31],[5.9,31],[6.5,33],[6.9,36.4],[6.6,37],[5.6,36.6],[5.1,32]],40);
    for(let i=0;i<4;i++)turn(q,i%2?cream:red,0,11,0,[[5.96,16+i*3.6],[6.08,16.2+i*3.6],[6.08,19.4+i*3.6],[5.96,19.6+i*3.6]],40);
    turn(q,ink,0,11,0,[[5.05,33],[4.9,20],[.01,19]],30);
    turn(q,ink,0,11,0,[[5.4,-33.6],[4.8,-20],[.01,-19]],30);
    hoop(q,brass,11,36.6,6.5,.3,0,40);hoop(q,brass,11,-33.7,6.3,.3,0,40);
    handle(q,navy);trigger(q,red,2.1,3.4,1.1);guard(q,navy,3.1,5.4,.46);
    side(q,navy,[[-3.4,5.6],[21,5.6],[21,3.6],[4,3.2],[-3.4,3.4]],3.4,.5);
    // Second grip, shoulder pad and a flip-up sight on the left.
    side(q,navy,[[15.2,4],[20,4],[19.2,-1],[18.8,-6],[15,-6],[15,-1]],2.8,.8);
    for(let i=0;i<4;i++)q.rod(black,[-1,1.6-i*1.8,-19.4+i*.2],[1,1.6-i*1.8,-19.4+i*.2],.62,.62,9);
    side(q,black,[[-24,6],[-11,6],[-11.6,3.8],[-17.6,2.4],[-23.4,3.8]],6.6,.9);
    q.rod(steel,[-5.6,12,-11],[-8.8,14.4,-11],.5,.5,10);
    const sight=q.at(-9.4,16.4,-11);
    sight.ring(dark,0,0,0,2.3,.3,true,28);
    sight.ring(gauge(0xff6b3c,0),0,0,0,1.2,.09,true,24);
    for(let i=0;i<4;i++)sight.at(0,0,0,0,i*PI/2).box(dark,0,1.75,0,.14,1,.14);
    // Ammunition you can see: a clear hopper full of filled balloons.
    side(q,navy,[[-9.4,16],[7.4,16],[6,18],[-8,18]],6.4,.6);
    turn(q,clear(0xd9f2ff),0,21.6,-7.4,[[.01,-.4],[3,-.2],[4.7,1.2],[4.9,3],[4.9,12.6],[4.4,14.6],[2.8,15.8],[.01,16]],30);
    const colours=[0xff4a57,0xffc52e,0x3aa3ff,0x59d86b,0xff7ac4,0xa56bff];
    for(let i=0;i<9;i++){
      const a=i*2.4,x=1.9*sin(a),y=21.1+1.6*cos(a*1.3);
      q.orb(gloss(colours[i%6]),x,y,-6.4+i*1.55,1.75,1.75,1.85,14);
    }
    turn(q,red,0,21.6,8.2,[[3.4,0],[3.6,.4],[3.6,1.6],[3,2],[.01,2.1]],26);
    for(const s of sides)for(const f of [-7.6,5.4])screw(q,s*3.24,16.9,f);
    badge(q,cream,11,-1,1.9,12.05);
    return {muzzle:[0,11.4,-37],tank:null,
      fore:{at:[0,-.4,-17.6],palm:[1,0,0],fingers:[0,-.1,-1]}};
  },
  bubbles(b,fan){
    const q=b.root.scale(cm).at(0,.4,0),pink=gloss(0xff9ed1),lilac=gloss(0xb8a1ff),mint=gloss(0x8ff0d8),white=gloss(0xfffafd);
    side(q,pink,[[-6,4.4],[-7,8.4],[-4.4,11.6],[5,12.2],[10.6,10.8],[10.6,4.4],[6,3]],5.4,1.2);
    handle(q,lilac,rubber(0x6d5bb5));trigger(q,white,2.1,3.4,1.1);guard(q,lilac,3.1,5.4,.46);
    // Blower housing: a rounded bell with a grille at the back.
    turn(q,white,0,8,-9.6,[[4.6,0],[6.2,1],[6.8,3],[6.8,6.6],[6.3,7.6]],40);
    turn(q,mint,0,8,-9.6,[[6.86,3.4],[7.08,3.7],[7.08,5.6],[6.86,5.9]],40);
    for(let i=0;i<12;i++)q.at(0,8,-9.9,0,i*TAU/12).box(lilac,0,4.9,0,.55,1.5,.5);
    // The wand ring in front carries the soap film.
    for(const a of [.6,2.55,4.7])q.at(0,8,-17,0,a).rod(lilac,[0,6.2,0],[0,5.9,-6.6],.42,.42,10);
    hoop(q,mint,8,23.8,5.9,.66,0,44);
    for(let i=0;i<22;i++)q.at(0,8,-23.8,0,i*TAU/22).box(mint,0,5.45,0,.26,.7,1.1);
    // Soap bottle, which doubles as the front grip.
    const jar=q.at(0,-7.2,-13.4);
    jar.lathe(clear(0xff6fb4),[[.01,-.6],[2.5,-.5],[3,.2],[3,7.4],[2.6,8.8],[1.8,9.4]],30);
    jar.lathe(white,[[2.1,9],[2.3,9.2],[2.3,10.8],[1.8,11.2]],24);
    for(let i=0;i<3;i++)jar.ring(lilac,0,1.8+i*2,0,3.04,.16,false,30);
    for(const s of sides){
      screw(q,s*2.7,5.4,-4.4);screw(q,s*2.7,9.8,6.4);
      for(let i=0;i<5;i++)q.orb(gauge([0xff8ad0,0xffd36e,0x8effc0,0x7fd8ff,0xc7a0ff][i],0),s*2.76,8.4+.5*sin(i*1.8),3-i*1.9,.42,.42,.42,8);
    }
    // Blades behind the ring.
    const f=fan.root.scale(cm).at(0,8.4,0);
    f.rod(lilac,[0,0,-13],[0,0,-16.4],1.35,.6,18);
    for(let i=0;i<5;i++)f.at(0,0,-14.6,0,i*TAU/5).patch(mint,5,4,(u,v)=>{
      const w=(1.1+1.5*sin(PI*Math.min(1,v*1.1)))*(u-.5)*2;
      return [w,1.2+4.4*v,w*.55*(1-.35*v)];
    });
    return {muzzle:[0,8.4,-25],tank:{c:[0,-2.8,-13.4],h:[3,4.8,3]},turn:[0,8.4,0],
      fore:{at:[0,-3.2,-13.4],palm:[1,0,0],fingers:[0,-.1,-1]}};
  }
};
// Twin tanks on a harness for the cannon. Drawn around the shoulder blades
// in the frame of the chest bone, with z pointing away from the back.
function rucksack(b){
  const q=b.root.scale(cm),navy=gloss(0x173a5e),coral=gloss(0xff5040),white=gloss(0xf2f4f6);
  q.box(navy,0,0,1.4,23,33,1.6);
  for(const s of sides){
    const k=q.at(s*6.4,0,7.6);
    k.lathe(clear(0x2fc3e6),[[.01,-16],[3,-15.8],[4.9,-14.2],[5.4,-12],[5.4,11],[4.9,13.4],[3,15.2],[2,15.6]],32);
    for(const y of [-11.6,-1,9.8])k.lathe(navy,[[5.45,y-.9],[5.75,y-.7],[5.75,y+.7],[5.45,y+.9]],32);
    k.lathe(coral,[[2.3,15],[2.6,15.2],[2.6,16.8],[2,17.3],[.01,17.4]],24);
    k.lathe(white,[[3.6,-16.6],[4.6,-16.4],[4.7,-15],[3.8,-14.4]],28);
    // Straps over each shoulder and under the arm.
    q.path(black,[[s*8,13,1],[s*8,18.4,-3.6],[s*8.4,18,-10],[s*8.8,11,-16.4],[s*9.4,2,-17.4],[s*11.6,-7,-12],[s*10.6,-12,.4]],1.15,36,8);
    q.box(coral,s*9,8.2,-16.9,2.8,1.7,1.1);
  }
  q.path(steel,[[-6.4,16.8,7.6],[-5,19.6,7.6],[5,19.6,7.6],[6.4,16.8,7.6]],.8,26,10);
  q.rod(steel,[0,-15,5],[0,-15,10.4],2,2,18);
  q.rod(brass,[0,-15,10],[0,-15,12],2.4,2.4,18);
  for(let i=0;i<8;i++)q.box(gauge(0x54f0ff,i+1),0,-7.6+i*2,13.4,1.7,1.1,.6);
  side(q.at(0,0,0),navy,[[-13.4,-9],[-13.4,8.6],[-12.2,9.4],[-12.2,-9.8]],3,.3);
  return {tank:{c:[0,-.6,7.6],h:[11.8,14.8,5.4]},hose:[0,-15,10]};
}
const scaled=v=>v?.map(x=>x*cm);
function build(draw,args=1){
  const batches=Array.from({length:args},()=>new Batch(4096));
  const info=draw(...batches);
  const [body,part]=batches.map(b=>b.count?b.finish().geometry:null);
  const tank=info.tank&&{c:scaled(info.tank.c),h:scaled(info.tank.h)};
  // The slide, drum and fan hang from the same origin as the body.
  return {body,part:part??null,tank,muzzle:scaled(info.muzzle),muzzles:info.muzzles?.map(scaled)??null,
    turn:scaled(info.turn),slide:scaled(info.slide),feed:scaled(info.feed),hose:scaled(info.hose),
    fore:info.fore?{...info.fore,at:scaled(info.fore.at)}:null};
}
const built=new Map();
export function model(id){
  if(!built.has(id))built.set(id,id==='pack'?build(rucksack):build(models[id],models[id].length));
  return built.get(id);
}
