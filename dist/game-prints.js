// Everything on the island that carries lettering or a painting: stall
// signs, posters, sale boards and the ten murals. The artwork is drawn once
// into two canvases and sampled by one lit material.
import {T,TAU,PI,sin,cos,random,mix} from './model.js';
import {head} from './lighting.js';
import {solarShader} from './sunlight.js';
import {metre} from './props.js';

const cols=2,rows=8,signWide=512,signHigh=128;
const paper='#f5ead0',ink='#1b1a2c';
// text, small print, background, lettering colour
export const signs=[
  ['HOOPS','Thirty seconds. Go.','#8f2f22','#ffe2a4'],
  ['KNOCK EM DOWN','Three balls, one shelf','#11565c','#ffe2a4'],
  ['RING THE BELL','Three swings of the mallet','#5a2560','#ffe2a4'],
  ['DUCK SHOOT','Water guns only','#17466b','#ffe2a4'],
  ['DANCE OFF','Follow the arrows','#3d1f63','#ffd6f0'],
  ['FOR SALE','Ask here','#f5ead0','#8f2f22'],
  ['SOLD','Under new management','#11565c','#ffe2a4'],
  ['NOI’S NOODLES','Hot soup, fast wheels','#8f2f22','#ffe2a4'],
  ['ISLAND RACES','Scooters and buggies','#17304a','#ffd27a'],
  ['MERCH','Shirts, caps, records','#5a2560','#ffe2a4'],
  ['SUNSET CLUB','Loungers by the water','#11565c','#ffe2a4'],
  ['YOUR NAME HERE','MainStage partner','#17304a','#ffd27a'],
  ['PAINT SHOP','Any colour you like','#2c4a24','#ffe2a4'],
  ['TOOL BENCH','Pumps, tanks, nozzles','#17466b','#ffe2a4'],
  ['WARDROBE','New looks every night','#6d2a45','#ffe2a4'],
  ['STAGE CREW','Work for hire','#1f2b2a','#ffd27a']
];
// Notices for the folding boards and the rival promoter's posters.
export const posters=['food','taxi','lost','stage','photo','patrol','flyers','nimbus'];
export const muralNames=['Sun Over the Bowl','The Banyan','Night Swimmers','Lotus Drop','Violet Hour',
  'The Long Boat','Two Turntables','Marigold Road','Lighthouse Blues','Last Dance'];

const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function star(c,x,y,r,n=8,inner=.45,spin=0){
  c.beginPath();
  for(let i=0;i<n*2;i++){
    const a=spin+i*PI/n,k=i%2?r*inner:r;
    c.lineTo(x+k*sin(a),y-k*cos(a));
  }
  c.closePath();c.fill();
}
function drawSign(c,[text,small,back,front]){
  const W=signWide,H=signHigh;
  c.fillStyle=back;c.fillRect(0,0,W,H);
  const shade=c.createLinearGradient(0,0,0,H);
  shade.addColorStop(0,'#ffffff24');shade.addColorStop(.5,'#ffffff00');shade.addColorStop(1,'#0000003c');
  c.fillStyle=shade;c.fillRect(0,0,W,H);
  c.strokeStyle=front;c.lineWidth=3;c.strokeRect(9,9,W-18,H-18);
  c.fillStyle=front;c.textAlign='center';c.textBaseline='middle';
  for(const x of [36,W-36])star(c,x,H/2,15);
  c.font='bold 58px Cinzel, Georgia, serif';c.letterSpacing='2px';
  c.fillText(text,W/2,H*.43,W-130);
  c.font='600 23px DM, sans-serif';c.letterSpacing='1px';
  c.fillText(small,W/2,H*.79,W-140);
}
const notices={
  food:['NOODLE RUN','Hot bowls, quick wheels','#e85c4a'],
  taxi:['CART TAXI','Be kind to the bumps','#ffb52e'],
  lost:['LOST & FOUND','Bring it home','#3ea7d8'],
  stage:['STAGE RUNNERS','Lift with your knees','#8a7bd8'],
  photo:['PICTURE DESK','We need it by dusk','#ff85b8'],
  patrol:['NIGHT PATROL','Kind but firm','#59c98f'],
  flyers:['FLYER CREW','Paper cuts included','#f0a63c'],
  nimbus:['CLUB NIMBUS','The real party. Obviously.','#cfd6ff']
};
function drawPoster(c,id){
  const [title,small,hue]=notices[id],rival=id==='nimbus';
  c.fillStyle=rival?'#26264a':paper;c.fillRect(0,0,256,256);
  c.fillStyle=hue;c.fillRect(0,0,256,150);
  c.save();c.translate(128,76);
  c.strokeStyle=c.fillStyle=rival?'#26264a':paper;c.lineWidth=9;c.lineCap=c.lineJoin='round';
  const line=(...p)=>{c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()};
  const dot=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,TAU);c.fill()};
  if(id==='food'){
    c.beginPath();c.arc(0,-2,48,0,PI);c.fill();line([-60,-2],[60,-2]);line([8,-10],[46,-58]);line([24,-10],[62,-52]);
  }else if(id==='taxi'){
    line([-52,20],[-52,-6],[52,-6],[52,20],[-52,20]);line([-34,-8],[-34,-46],[40,-46],[40,-8]);
    for(const x of [-30,30]){dot(x,32,15)}
  }else if(id==='lost'){
    dot(0,34,8);line([-26,-20],[-20,-44],[0,-52],[22,-42],[22,-20],[0,-2],[0,14]);
  }else if(id==='stage'){
    line([-50,-34],[50,-34],[50,34],[-50,34],[-50,-34]);line([-50,0],[50,0]);dot(-20,0,9);dot(20,0,9);
  }else if(id==='photo'){
    line([-54,-24],[-24,-24],[-14,-42],[16,-42],[26,-24],[54,-24],[54,36],[-54,36],[-54,-24]);
    c.beginPath();c.arc(0,6,20,0,TAU);c.stroke();
  }else if(id==='patrol'){
    line([0,-54],[44,-38],[40,10],[0,50],[-40,10],[-44,-38],[0,-54]);star(c,0,-4,24,5,.42);
  }else if(id==='flyers'){
    for(let i=0;i<3;i++){c.save();c.rotate(-.3+i*.3);c.strokeRect(-28,-46,56,82);c.restore()}
  }else{
    for(const [x,y,r] of [[-34,8,26],[0,-12,36],[38,6,28],[4,20,28]])dot(x,y,r);
    line([-26,46],[-34,62]);line([6,46],[-2,62]);line([38,46],[30,62]);
  }
  c.restore();
  c.fillStyle=rival?'#eef0ff':ink;c.textAlign='center';c.textBaseline='middle';
  c.font='bold 31px Cinzel, Georgia, serif';c.fillText(title,128,186,232);
  c.font='600 18px DM, sans-serif';c.fillText(small,128,222,232);
}

// ---- murals, 512 by 320 each ------------------------------------------------
const paintings=[
  (c,r)=>{ // Sun Over the Bowl
    wash(c,['#ff9a3c','#f2545b','#4b2a6b']);
    c.fillStyle='#ffd35c';disc(c,256,170,92);
    for(let i=0;i<28;i++){const a=i*TAU/28;c.save();c.translate(256,170);c.rotate(a);c.fillStyle=i%2?'#ffd35c':'#ffeeb0';c.beginPath();c.moveTo(-8,-104);c.lineTo(8,-104);c.lineTo(0,i%2?-150:-186);c.fill();c.restore()}
    c.fillStyle='#f2545b';disc(c,226,154,9);disc(c,286,154,9);arcLine(c,256,176,36,.25,PI-.25,'#b83246',8);
    crowd(c,r,268,'#2a1840',3);
  },
  (c,r)=>{ // The Banyan
    wash(c,['#0f5b52','#1c8a63','#d9e7a0']);
    c.strokeStyle='#3a2331';c.lineCap='round';
    for(let i=0;i<11;i++){c.lineWidth=22-Math.abs(i-5)*2.6;c.beginPath();c.moveTo(256+(i-5)*22,320);c.bezierCurveTo(256+(i-5)*8,230,256+(i-5)*20,180,256+(i-5)*48,86+Math.abs(i-5)*9);c.stroke()}
    for(let i=0;i<190;i++){const a=r(0,TAU),d=Math.sqrt(r());c.fillStyle=['#1f7a4d','#38a35c','#9ccc50','#0d4a3e'][Math.floor(r(0,4))];leaf(c,256+230*d*cos(a),84+72*d*sin(a),r(10,24),r(0,TAU))}
    for(let i=0;i<16;i++){const x=r(40,470),y=r(120,220);c.strokeStyle='#ffe9a0';c.lineWidth=1.5;c.beginPath();c.moveTo(x,y-44);c.lineTo(x,y);c.stroke();c.fillStyle='#ffd35c';disc(c,x,y,r(4,8))}
  },
  (c,r)=>{ // Night Swimmers
    wash(c,['#0b1b45','#123c6e','#0a7f8e']);
    c.fillStyle='#fdf2c4';disc(c,392,70,36);c.fillStyle='#0b1b45';disc(c,406,62,32);
    for(let j=0;j<9;j++)wave(c,150+j*20,8+j*1.4,46+j*4,j*1.1,['#1c6f9b','#27a0b4','#7fe0d6'][j%3],7);
    for(const [x,y,s] of [[120,214,1],[214,248,1.2],[322,226,1.05]]){c.fillStyle='#f4a67a';disc(c,x,y,13*s);c.strokeStyle='#f4a67a';c.lineWidth=9*s;c.beginPath();c.moveTo(x-34*s,y+20);c.quadraticCurveTo(x-20*s,y-26*s,x-2,y+16);c.stroke();c.fillStyle='#2a1840';disc(c,x,y-5*s,11*s)}
    for(let i=0;i<60;i++){c.fillStyle='#ffffff'+(i%3?'88':'ee');disc(c,r(0,512),r(0,130),r(.6,1.9))}
  },
  (c,r)=>{ // Lotus Drop
    wash(c,['#ff8fb4','#d6478d','#5a2472']);
    for(let k=0;k<3;k++)for(let i=0;i<13;i++){const a=(i-6)*.24;c.save();c.translate(256,262);c.rotate(a);c.fillStyle=['#fff0f4','#ffb3cb','#ff6f9f'][k];petal(c,46-k*6,(212-Math.abs(i-6)*9)*(1-.24*k));c.restore()}
    c.fillStyle='#ffd35c';disc(c,256,238,24);
    for(let j=0;j<5;j++)wave(c,268+j*13,5,70,j,['#7a2f8a','#a5479a'][j%2],8);
    for(let i=0;i<26;i++){c.fillStyle='#fff6d8';disc(c,r(20,490),r(10,130),r(1.4,4))}
  },
  (c,r)=>{ // Violet Hour
    wash(c,['#1b1145','#5b2a9a','#ff7ea8']);
    for(let i=0;i<13;i++){const x=20+i*39,h=r(90,240);c.fillStyle=['#8c5be8','#c49bff','#5f3bb8'][i%3];c.beginPath();c.moveTo(x,320);c.lineTo(x-14,320-h*.7);c.lineTo(x+8,320-h);c.lineTo(x+34,320-h*.62);c.lineTo(x+40,320);c.fill();c.fillStyle='#ffffff38';c.beginPath();c.moveTo(x,320);c.lineTo(x-14,320-h*.7);c.lineTo(x+8,320-h);c.lineTo(x+10,320);c.fill()}
    for(let i=0;i<9;i++){c.strokeStyle=i%2?'#ffd35c55':'#8ff3ff55';c.lineWidth=4;c.beginPath();c.moveTo(256,300);c.lineTo(256+(i-4)*92,0);c.stroke()}
    c.fillStyle='#ffe9c0';star(c,256,72,34,4,.3);
  },
  (c,r)=>{ // The Long Boat
    wash(c,['#ffcf7a','#ff8c5a','#c23f5e']);
    c.fillStyle='#fff2c2';disc(c,360,128,54);
    for(let j=0;j<8;j++)wave(c,214+j*15,6+j,60+j*5,j*.9,['#0f6a7a','#148f95','#6bd0c0'][j%3],10);
    c.fillStyle='#5c2b24';c.beginPath();c.moveTo(60,196);c.quadraticCurveTo(240,268,430,188);c.lineTo(462,128);c.quadraticCurveTo(420,210,240,222);c.quadraticCurveTo(130,220,60,196);c.fill();
    for(let i=0;i<5;i++){const x=150+i*48;c.fillStyle='#2a1840';disc(c,x,176-(i%2)*6,11);c.fillRect(x-10,186-(i%2)*6,20,28)}
    c.strokeStyle='#ff5b7d';c.lineWidth=7;c.beginPath();c.moveTo(460,132);c.bezierCurveTo(440,164,474,160,452,196);c.stroke();
    birds(c,r,'#5c2b24');
  },
  (c,r)=>{ // Two Turntables
    wash(c,['#103a4e','#1b6a73','#f2c14e']);
    for(const x of [142,370]){c.fillStyle='#15151f';disc(c,x,170,104);for(let k=0;k<7;k++)arcLine(c,x,170,96-k*9,0,TAU,k%2?'#2c2c3a':'#3d3d50',2);c.fillStyle=x<256?'#e85c4a':'#ffb52e';disc(c,x,170,34);c.fillStyle='#f5ead0';disc(c,x,170,6);c.save();c.globalAlpha=.35;c.fillStyle='#9be7ff';c.beginPath();c.moveTo(x,170);c.arc(x,170,100,-1.1,-.7);c.fill();c.restore()}
    c.strokeStyle='#f5ead0';c.lineWidth=9;c.lineCap='round';c.beginPath();c.moveTo(256,54);c.lineTo(214,96);c.lineTo(190,150);c.stroke();
    for(let i=0;i<9;i++){c.fillStyle=['#ff85b8','#57dbff','#ffb52e'][i%3];const h=r(30,96);c.fillRect(214+i*10,316-h,7,h)}
  },
  (c,r)=>{ // Marigold Road
    wash(c,['#9ad7e0','#ffe6a6','#f0a63c']);
    c.fillStyle='#b9612f';c.beginPath();c.moveTo(236,120);c.lineTo(276,120);c.lineTo(420,320);c.lineTo(92,320);c.fill();
    for(let j=0;j<13;j++){const f=(j/12)**1.7,y=126+f*190,w=20+f*170,k=5+f*22;for(const s of [-1,1])for(let i=0;i<4;i++){const x=256+s*(w+i*k*1.7);c.fillStyle=['#ff9d1f','#ffc736','#e8661e'][(i+j)%3];for(let n=0;n<9;n++){const a=n*TAU/9;disc(c,x+k*.62*cos(a),y+k*.5*sin(a),k*.4)}c.fillStyle='#a53d12';disc(c,x,y,k*.34)}}
    palms(c,r,'#1c5b48');
  },
  (c,r)=>{ // Lighthouse Blues
    wash(c,['#071d3d','#0e4d77','#3aa6b9']);
    c.save();c.globalAlpha=.5;c.fillStyle='#ffe6a0';c.beginPath();c.moveTo(330,86);c.lineTo(0,20);c.lineTo(0,150);c.fill();c.beginPath();c.moveTo(352,86);c.lineTo(512,46);c.lineTo(512,132);c.fill();c.restore();
    c.fillStyle='#f5ead0';c.beginPath();c.moveTo(312,266);c.lineTo(324,104);c.lineTo(358,104);c.lineTo(370,266);c.fill();
    c.fillStyle='#e85c4a';for(let i=0;i<3;i++)c.fillRect(316+i*1,128+i*48,50,22);
    c.fillStyle='#ffd35c';c.fillRect(326,76,30,26);c.fillStyle='#1b1a2c';c.beginPath();c.moveTo(320,78);c.lineTo(341,54);c.lineTo(362,78);c.fill();
    c.fillStyle='#143d33';c.beginPath();c.ellipse(341,276,130,30,0,0,TAU);c.fill();
    for(let j=0;j<5;j++)wave(c,282+j*11,6,54,j,['#1c7fa0','#8fe0e0'][j%2],6);
    for(let i=0;i<50;i++){c.fillStyle='#ffffffcc';disc(c,r(0,512),r(0,120),r(.5,1.7))}
  },
  (c,r)=>{ // Last Dance
    wash(c,['#2a1840','#8f2f5e','#ff9a5a']);
    c.fillStyle='#ffe3a4';disc(c,256,150,96);
    for(const s of [-1,1]){c.save();c.translate(256+s*34,0);c.scale(s,1);c.strokeStyle=c.fillStyle='#1d1230';c.lineWidth=17;c.lineCap=c.lineJoin='round';
      disc(c,-4,104,15);c.beginPath();c.moveTo(0,130);c.lineTo(8,204);c.lineTo(-6,250);c.lineTo(6,304);c.stroke();c.beginPath();c.moveTo(8,204);c.lineTo(38,246);c.lineTo(32,300);c.stroke();c.lineWidth=12;c.beginPath();c.moveTo(0,136);c.lineTo(-30,96);c.lineTo(-34,54);c.stroke();c.beginPath();c.moveTo(2,138);c.lineTo(40,160);c.lineTo(66,128);c.stroke();c.restore()}
    for(let i=0;i<70;i++){c.fillStyle=['#ffd35c','#ff85b8','#57dbff','#f5ead0'][i%4];c.save();c.translate(r(0,512),r(0,300));c.rotate(r(0,TAU));c.fillRect(-4,-2,8,4);c.restore()}
  }
];
function wash(c,[a,b,d]){
  const g=c.createLinearGradient(0,0,0,320);
  g.addColorStop(0,a);g.addColorStop(.58,b);g.addColorStop(1,d);
  c.fillStyle=g;c.fillRect(0,0,512,320);
}
function disc(c,x,y,r){c.beginPath();c.arc(x,y,r,0,TAU);c.fill()}
function arcLine(c,x,y,r,a,b,color,w){c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.arc(x,y,r,a,b);c.stroke()}
function leaf(c,x,y,s,a){c.save();c.translate(x,y);c.rotate(a);c.beginPath();c.ellipse(0,0,s,s*.38,0,0,TAU);c.fill();c.restore()}
function petal(c,w,h){c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-w,-h*.42,-w*.7,-h*.8,0,-h);c.bezierCurveTo(w*.7,-h*.8,w,-h*.42,0,0);c.fill()}
function wave(c,y,amp,len,phase,color,w){
  c.strokeStyle=color;c.lineWidth=w;c.beginPath();
  for(let x=-10;x<=522;x+=8)c.lineTo(x,y+amp*sin(x/len*TAU*.5+phase));
  c.stroke();
}
function crowd(c,r,y,color,n){
  c.fillStyle=color;
  for(let j=0;j<n;j++)for(let i=0;i<30;i++){
    const x=i*18+r(-5,5)+j*7,h=y+j*16+r(-6,6);
    disc(c,x,h,8);c.fillRect(x-9,h+6,18,70);
    if(r()<.5){c.save();c.translate(x,h+10);c.rotate(r(-.5,.5));c.fillRect(6,-40,5,42);c.restore()}
  }
}
function birds(c,r,color){
  c.strokeStyle=color;c.lineWidth=3;
  for(let i=0;i<7;i++){const x=r(40,320),y=r(24,100),s=r(6,13);c.beginPath();c.moveTo(x-s,y-s*.4);c.quadraticCurveTo(x-s*.4,y-s*.7,x,y);c.quadraticCurveTo(x+s*.4,y-s*.7,x+s,y-s*.4);c.stroke()}
}
function palms(c,r,color){
  c.strokeStyle=c.fillStyle=color;
  for(const [x,h] of [[52,190],[462,214],[110,120],[404,116]]){
    c.lineWidth=h*.045;c.beginPath();c.moveTo(x,300-(h<150?120:0));const top=300-(h<150?120:0)-h*.9;c.quadraticCurveTo(x+h*.08,top+h*.4,x+h*.04,top);c.stroke();
    for(let i=0;i<8;i++){const a=-PI/2+(i-3.5)*.52;leaf(c,x+h*.04+cos(a)*h*.17,top+sin(a)*h*.09+h*.02,h*.2,a*.7+(a>-PI/2?.5:-.5))}
  }
}

function textures(){
  const page=canvas(1024,2048),c=page.getContext('2d');
  signs.forEach((s,i)=>{c.save();c.translate(i%cols*signWide,Math.floor(i/cols)*signHigh);drawSign(c,s);c.restore()});
  posters.forEach((id,i)=>{c.save();c.translate(i%4*256,1024+Math.floor(i/4)*256);drawPoster(c,id);c.restore()});
  const wall=canvas(1024,1600),m=wall.getContext('2d');
  paintings.forEach((draw,i)=>{
    const r=random(771+i*97);
    m.save();m.beginPath();m.rect(i%2*512,Math.floor(i/2)*320,512,320);m.clip();
    m.translate(i%2*512,Math.floor(i/2)*320);draw(m,r);
    // Brush noise and a little weathering from the sea air.
    for(let k=0;k<900;k++){m.fillStyle=k%2?'#ffffff0d':'#0000000f';m.fillRect(r(0,512),r(0,320),r(4,40),r(1,3))}
    m.restore();
  });
  return [page,wall].map(p=>{const t=new T.CanvasTexture(p);t.anisotropy=4;return t});
}
// uv rectangle: x, y, width, height from the top left, 0 to 1
export function cell(kind,i){
  if(kind==='sign')return [i%cols/2,Math.floor(i/cols)*signHigh/2048,.5,signHigh/2048];
  if(kind==='poster'){const k=posters.indexOf(i);return [k%4/4,.5+Math.floor(k/4)/8,.25,.125]}
  return [i%2/2,Math.floor(i/2)/5,.5,.2];
}
const materials=new WeakMap();
function material(world,wall){
  let pair=materials.get(world);
  if(!pair){
    if(!globalThis.document)return null;
    pair=textures().map(map=>new T.ShaderMaterial({
      side:T.FrontSide,uniforms:{...world.U,print:{value:map}},
      vertexShader:`
        attribute vec3 lamp;
        varying vec3 P,N,L;
        varying vec2 at;
        void main(){
          vec4 w=modelMatrix*vec4(position,1.);
          P=w.xyz;N=normalize(mat3(modelMatrix)*normal);L=lamp;at=uv;
          gl_Position=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader:head+solarShader+`
        uniform sampler2D print;
        varying vec3 P,N,L;
        varying vec2 at;
        void main(){
          vec3 n=normalize(N);
          vec3 base=texture2D(print,at).rgb;
          float sun=directVisibility(P,n,1.)*sat(dot(n,sunKey));
          vec3 day=vec3(.61,.67,.77)+vec3(.86,.75,.54)*sun;
          vec3 dark=vec3(.2,.19,.27)+vec3(.12,.17,.3)*nightfall+L*.72;
          float grain=.93+.14*noise(P.xy*vec2(61.,47.)+P.zx*53.);
          vec3 col=base*mix(day,dark,night)*grain;
          #ifdef GPU
            gNormal=n;gRoughness=.78;gSpecular=vec3(.04);gClass=1.;gReflect=0.;
          #endif
          gl_FragColor=vec4(finish(atmosphere(col,distance(cameraPosition,P),P.y)),1.);
        }`
    }));
    materials.set(world,pair);
  }
  return pair[Number(wall)];
}
// One mesh for a set of flat prints. Sizes and offsets are in metres.
// list: [{kind,i,x,y,z,angle,w,h,up,out,side,tilt}]
export function prints(world,list,wall=false){
  const mat=material(world,wall);
  if(!mat)return null;
  const p=[],n=[],uv=[],lamp=[],index=[];
  const place=new T.Matrix4(),turn=new T.Matrix4(),v=new T.Vector3();
  for(const q of list){
    const a=q.angle||0,y=q.y??world.field.floor(q.x,q.z),[u0,v0,du,dv]=cell(q.kind,q.i);
    place.makeRotationFromEuler(new T.Euler(0,a,0)).setPosition(q.x,y,q.z);
    turn.makeRotationX(q.tilt||0).setPosition((q.side||0)*metre,q.up*metre,(q.out||0)*metre);
    place.multiply(turn);
    const k=p.length/3,e=place.elements,normal=[e[8],e[9],e[10]];
    for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      v.set(s*q.w*metre/2,t*q.h*metre/2,0).applyMatrix4(place);
      p.push(v.x,v.y,v.z);n.push(...normal);
      uv.push(u0+(s*.496+.5)*du,1-(v0+(.5-t*.494)*dv));
      const l=world.lights.at(v.x,v.y,v.z,...normal);
      const own=q.glow??.55;
      lamp.push(...l.map((c,i)=>mix(c,Math.hypot(c,[1.5,1.2,.86][i]*own),1)));
    }
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geo=new T.BufferGeometry();
  for(const [name,data,size] of [['position',p,3],['normal',n,3],['uv',uv,2],['lamp',lamp,3]])
    geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
  geo.setIndex(index);geo.computeBoundingSphere();
  return new T.Mesh(geo,mat);
}
