import {T,Batch,PI,TAU,sides,random,cos,sin,sqrt,rgb,clamp,pick,mix,lit,paint,stone,alloy,brass,gold,black,lamp} from './model.js';
import {stages} from './data.js';
import {head} from './lighting.js';
import {cascadePoint,fallWidth,fallTime} from './swell.js';

function buffer(values,fields){
  const g=new T.BufferGeometry();
  const data=new T.InterleavedBuffer(new Float32Array(values),Object.values(fields).reduce((a,b)=>a+b));
  let n=0;
  for(const [name,size] of Object.entries(fields)){
    g.setAttribute(name,new T.InterleavedBufferAttribute(data,size,n));n+=size;
  }
  return g;
}
function effect(uniforms,vertex,fragment,add=true){
  return new T.ShaderMaterial({uniforms,vertexShader:head+vertex,fragmentShader:head+fragment,
    transparent:true,blending:add?T.AdditiveBlending:T.NormalBlending,side:T.DoubleSide,
    depthWrite:false,forceSinglePass:true});
}
function add(scene,obj,order){
  scene.add(obj);
  obj.frustumCulled=false;obj.renderOrder=order;
  return obj;
}

// Parameterise the two large sheets by time of flight. A given ripple
// covers more vertical distance near the foot, under constant gravity.
function cascades(scene,U,includeStage){
  const vtx=[],idx=[],r=random(714);
  for(const side of sides){
    const k=vtx.length/5;
    for(let j=0;j<=22;j++)for(let i=0;i<=54;i++){
      const u=i/54,v=j*1.019/22,x=2*u-1;
      const offset=.018*sin(8*x)*(1-x*x);
      vtx.push(...cascadePoint(side,x*fallWidth+offset,v),u,v);
      if(j&&i){
        const a=k+j*55+i;
        idx.push(a-56,a-55,a-1,a,a-1,a-55);
      }
    }
  }
  const main=vtx.length/5;
  for(let j=0;j<=15;j++)for(let i=0;i<=18;i++){
    const u=i/18,v=j/15,x=2*u-1;
    const base=stages[0];
    const z=1.119+.344*v+.043*cos(x*4.57)*v;
    const y=.926-.786*v**2+.017*sin(29*x)*v;
    vtx.push(base.x-3.34+.112*x*(1.+.12*v+.049*cos(9*x)),base.y+y,base.z+z,u,v);
    if(j&&i){
      const a=main+j*19+i;
      idx.push(a-20,a-19,a-1,a,a-1,a-19);
    }
  }
  const g=buffer(vtx,{position:3,stream:2});g.setIndex(idx);
  const m=effect(U,`
    attribute vec2 stream;
    varying vec3 coord;
    void main(){
      // The narrow cascade on MainStage has a shorter fall.
      coord=vec3(stream,position.y>2.5?.24:1.);
      vec3 p=position;
      p.z+=.024*sin(49.*p.x+t*2.1)*sin(stream.y*3.14159);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,`
    varying vec3 coord;
    void main(){
      float v=coord.y;
      float run=v-t*mix(.935,${1/fallTime},coord.z);
      float u=(coord.x-.5)*coord.z;
      // Slow, heavy ropes at the lip split into aerated filaments. All
      // four octaves travel with the water, including the ragged edges.
      float bulk=noise(vec2(u*17.,run*2.3));
      float lane=u+.019*(bulk-.5)*v;
      float sheet=noise(vec2(lane*49.,run*6.6));
      float thread=noise(vec2(lane*128.+.57*sheet,run*17.3));
      vec2 grain=texture2D(noiseMap,(vec2(lane*243.,run*89.)+.5)/256.).rg;
      float broken=v*v*(.38+.62*sheet);
      float strand=.40*bulk+.34*sheet+.26*thread+(grain.x-.5)*(.14+.34*broken);
      float edge=pow(abs(coord.x*2.-1.),6.);
      float veil=smoothstep(.145,.46,strand-.32*edge-.084*broken);
      float froth=smoothstep(.67,1.,v+.17*(grain.y-.5));
      float air=smoothstep(.23,.86,strand+.116*v+.097*froth);
      vec3 deep=mix(vec3(.125,.328,.367),vec3(.04,.169,.212),night);
      vec3 spray=mix(vec3(.816,.906,.952),vec3(.524,.776,.901),night);
      vec3 color=mix(deep,spray,air)*(1.-.24*edge);
      color+=.148*smoothstep(.63,.97,thread*grain.y)*vec3(.711,.95,1.);
      gl_FragColor=vec4(color,veil*(.65+.31*air));
    }`,false);
  const stream=new T.BufferGeometry();
  stream.setAttribute('position',g.attributes.position);
  stream.setAttribute('stream',g.attributes.stream);
  const cut=54*22*2*6;
  stream.setIndex(idx.slice(cut));g.setDrawRange(0,cut);
  add(includeStage,new T.Mesh(stream,m),2);
  add(scene,new T.Mesh(g,m),2);
  const foam=[];
  for(const s of sides)for(let i=0;i<414;i++){
    const p=cascadePoint(s,r(-fallWidth,fallWidth),1);
    foam.push(p[0],p[1]+.004,p[2]+r(-.041,.062),r(),r(.41,1.05),r(-1,1));
  }
  add(scene,new T.Points(buffer(foam,{position:3,params:3}),effect(U,`
    attribute vec3 params;varying float f;
    void main(){
      float flight=params.y;
      float a=fract(t/flight+params.x);
      f=(1.-smoothstep(.43,1.,a))*(.72+.28*params.y);
      vec3 p=position+vec3(params.z*a*.184,.605*a*(1.-a)*flight*flight,a*.32*flight);
      vec4 view=viewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      float mist=step(.77,params.x);
      f*=1.-.847*mist;
      gl_PointSize=clamp(pixels/max(.7,-view.z)*mix(.005+.012*params.x,.124+.166*a,mist),1.,62.);
    }`,`
    varying float f;
    void main(){
      vec2 p=gl_PointCoord-.5;
      gl_FragColor=vec4(vec3(.714,.936,1.)*f*.722*exp(-dot(p,p)*17.),1.);
    }`)),5);
}

// Every spark has a direction on a three-dimensional shell, speed and age.
// Consecutive points on its trajectory form a tapered incandescent trail.
function fireworks(scene,U){
  const r=random(44219),rays=[],shells=[];
  // time shift, spread, aerial center, palette, number of stars
  const bursts=[
    [.768,2.845,-11.951,9.063,-12.954,0xffb151,139],
    [.466,2.297,11.357,8.87,-13.773,0xffb556,123],
    [.917,1.557,8.171,7.85,-13.479,0xff8e8c,62],
    [7.733,2.369,6.06,8.23,-13.67,0xff8e62,98],
    [7.489,1.876,-6.911,8.12,-12.191,0xf58493,87],
    [5.74,2.624,12.37,9.375,-13.181,0xffc969,114],
    [5.63,1.917,-13.712,8.136,-12.223,0xf58990,96],
    [4.106,2.168,-7.68,7.97,-13.694,0xffb257,116],
    [3.908,3.023,-10.01,9.424,-12.861,0xffcc79,131],
    [3.938,2.33,9.261,8.899,-12.031,0x78c4ff,112],
    [2.574,1.623,5.689,8.337,-13.972,0xffbc58,88],
    [2.712,1.326,14.332,7.946,-13.972,0xf79181,85]
  ];
  for(const [start,scale,x,y,z,c,n] of bursts){
    shells.push(x,y,z,...rgb(c),start,scale);
    for(let i=0;i<n;i++){
      const a=TAU*(i*.618+r(-.031,.031));
      const k=2*(i+.5)/n-1,depth=sqrt(1.-k*k);
      const v=scale*r(.76,1.22)*(i%5?.98:r(.33,.82));
      const dx=cos(a)*depth*v,dz=sin(a)*depth*v;
      const color=i%7?rgb(c):[1,.903,.664],seed=r(0,1);
      rays.push(x,y,z,dx,v*k,dz,...color,start,seed);
    }
  }
  // Each star owns one trajectory. Project its tangent to extrude a
  // subpixel ribbon without gaps, even during the fast initial expansion.
  const strip=new T.InstancedBufferGeometry(),positions=[],index=[];
  for(let j=0;j<=10;j++){
    for(const edge of [-1,1])positions.push(edge,j/10,0);
    if(j){const k=2*j;index.push(k-2,k-1,k,k,k+1,k-1)}
  }
  strip.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  strip.setIndex(index);
  const data=new T.InstancedInterleavedBuffer(new Float32Array(rays),11);
  for(const [i,name] of ['launch','velocity','flare','keyframe'].entries())
    strip.setAttribute(name,new T.InterleavedBufferAttribute(data,i===3?2:3,i*3));
  strip.instanceCount=rays.length/11;
  const mat=effect(U,`
    attribute vec3 velocity,flare,launch;
    attribute vec2 keyframe;
    varying vec3 color;
    varying float across;
    void main(){
      float tail=position.y,seed=keyframe.y;
      float age=mod(mix(t,phase*.55,playing)+keyframe.x,8.8);
      float visibleShow=max(mapView,.71*roam);
      if(deskCue.x>.5){
        age=deskCue.w-.17*keyframe.x;
        visibleShow=age>=.0?.72:0.;
      }
      if(age>2.37||night<.03||visibleShow<.012){
        gl_Position=vec4(4.,4.,4.,1.);return;
      }
      float a=max(0.,age-min(.63,.891*age)*tail);
      float farView=smoothstep(60.,144.,viewDepth);
      vec3 speed=velocity*(1.+.43*farView);
      float drag=exp(-2.42*a);
      vec3 point=launch+speed*(1.-drag);
      point+=vec3(.16*a*a,farView*12.4-a*a*.902,.0);
      vec4 eye=viewMatrix*vec4(point,1.);
      vec3 direction=mat3(viewMatrix)*(speed*(2.42*drag)+a*vec3(.32,-1.804,.0));
      vec2 projected=direction.xy-eye.xy*direction.z/eye.z;
      vec2 side=vec2(-projected.y,projected.x)/max(.0001,length(projected));
      float px=max(.1,-eye.z)/pixels;
      float width=(.024+.028*seed)*(.36+.64*(1.-tail));
      eye.xy+=side*position.x*max(px*1.49,2.15*width);
      across=position.x;
      float burn=1.-smoothstep(.818+seed*.146,1.366+seed*.997,age);
      float sparkle=.83+.17*sin(37.*a+seed*27.);
      float head=exp(-tail*19.);
      vec3 hot=mix(flare,vec3(1.,.91,.731),head*.75);
      float fade=smoothstep(.016,.219,age)*pow(1.-tail,1.39);
      color=hot*burn*fade*sparkle*night*visibleShow*(.59+.53*seed+1.47*head);
      color*=min(1.,width/px*1.95)*(.78+.28*energy+.244*thump);
      gl_Position=projectionMatrix*eye;
    }`,`
    varying vec3 color;
    varying float across;
    void main(){
      gl_FragColor=vec4(color*(exp(-across*across*8.)+.137*exp(-across*across*2.)),1.);
    }`);
  add(scene,new T.Mesh(strip,mat),4);
  // The warm, expanding smoke is lit by the same shell as the stars.
  const vapor=effect(U,`
    attribute vec3 flare;
    attribute vec2 burst;
    varying vec3 color;
    varying vec2 seed;
    void main(){
      float age=mod(mix(t,phase*.55,playing)+burst.x,8.8);
      float visibleShow=max(mapView,.72*roam);
      if(deskCue.x>.5){
        age=deskCue.w-.17*burst.x;
        visibleShow=age>=.0?.72:0.;
      }
      if(age>3.5||night<.03||visibleShow<.012){
        gl_Position=vec4(4.,4.,4.,1.);gl_PointSize=1.;return;
      }
      float farView=smoothstep(60.,144.,viewDepth);
      vec3 center=position+vec3(age*age*.31,farView*12.4+age*.23,0.);
      vec4 p=viewMatrix*vec4(center,1.);
      float radius=(.38+2.19*(1.-exp(-2.23*age))+.34*age)*burst.y;
      float flash=.45*exp(-age*3.31)+.079*(1.-smoothstep(.68,3.37,age));
      color=mix(flare,vec3(.438,.46,.683),smoothstep(.06,1.93,age))*flash*night*visibleShow;
      seed=vec2(position.x,burst.x+age*.53);
      gl_Position=projectionMatrix*p;
      gl_PointSize=clamp(radius*(1.+.43*farView)*pixels/max(1.,-p.z),1.,512.);
    }`,`
    varying vec3 color;
    varying vec2 seed;
    void main(){
      vec2 p=gl_PointCoord-.5;
      vec2 q=p*6.31+seed;
      float v=noise(q);
      float n=.51*v+.31*noise(q*2.18+v)+.18*noise(q*5.81+v);
      float cloud=smoothstep(.18,.74,n)*(1.-smoothstep(.01,.49,length(p)));
      gl_FragColor=vec4(color*(cloud+.47*exp(-dot(p,p)*21.)),1.);
    }`);
  add(scene,new T.Points(buffer(shells,{position:3,flare:3,burst:2}),vapor),3);
  // Follow the very same shell clock as the GPU, also during a radio
  // drop. Retain the two brightest flashes for the surface reflection.
  const sources=U.burstLight.value,colors=U.burstColor.value;
  const slots=bursts.map(([,scale,x,y,z,c])=>({x,y,z,scale,tint:rgb(c)}));
  let previous=null;
  return (listener,sound)=>{
    sources[0].w=sources[1].w=0;
    if(!listener||U.night.value<.03){previous=null;return}
    const clock=U.playing.value?U.phase.value*.55:U.t.value;
    const delta=previous===null?0:clock-previous;
    previous=clock;
    for(let i=0;i<bursts.length;i++){
      const age=(clock+bursts[i][0])%8.8;
      if(age>1.82)continue;
      const {x,y,z,scale,tint}=slots[i];
      if(age<delta&&delta<.55){
        const dx=listener.x-x,dz=listener.z-z;
        const distance=Math.hypot(dx,listener.y-y,dz);
        const pan=sin(listener.yaw-Math.atan2(dx,dz));
        sound?.boom?.(distance,pan,scale*U.night.value);
      }
      const power=clamp(age*14)*scale*Math.exp(-age*2.61)*U.night.value;
      if(power<=sources[1].w)continue;
      const primary=power>sources[0].w;
      if(primary){sources[1].copy(sources[0]);colors[1].copy(colors[0])}
      const slot=primary?0:1;
      sources[slot].set(x,y,z,power);colors[slot].fromArray(tint);
    }
  };
}

// A bank of independently timed emitters above the backdrop. A volley is
// released every eight beats in the midnight performance.
function comets(scene,U){
  const r=random(38433),data=[],ribbon=[],indices=[];
  // Projected ribbons draw a continuous hot core. Loose embers stay in
  // three dimensions and inherit the lateral motion of their parent trail.
  const banks=[[.82,7.98,.204,2,38],[2.35,7.34,.317,3,71],[3.01,7.39,.438,3,68],[5.84,5.97,.378,3,81],[6.55,6.08,.447,4,75]];
  for(const s of sides)for(const [x,y,spread,count,n] of banks){
    for(let k=-count;k<n;k++){
      const tall=k<0,angle=(spread+r(-.183,tall?.156:.199))*s;
      const spd=tall?r(4.563,6.178):r(2.234,3.166);
      const time=r(-.063,.157),seed=r();
      const origin=[s*x+r(-.093,.112),y,-8.18+r(-.279,.26)];
      const path=[angle*spd,spd,r(-.59,.59)];
      const start=ribbon.length/11;
      // Both sides use the same trajectory, including the z velocity.
      const seg=tall?24:6;
      for(let j=0;j<=seg;j++){
        for(const edge of [-1,1])ribbon.push(...origin,...path,time,seed,j/seg,+tall,edge);
        if(j){
          const i=start+2*j;
          indices.push(i-2,i-1,i,i,i-1,i+1);
        }
      }
      const num=tall?88:13;
      for(let j=0;j<num;j++){
        const a=j===0?0:(tall?r(.147,.771):r(.003,.587));
        const drift=j===0?0:Math.sqrt(a);
        data.push(origin[0]+r(-.069,.069)*drift,origin[1]+r(-.056,.056)*drift,
          origin[2]+r(-.052,.052)*drift,...path,time,seed,a,+tall);
      }
    }
  }
  const shared=`
    attribute vec3 velocity;
    attribute vec4 pack;
    varying vec3 color;
    float age;
    float d;
    float fall;
    vec4 flight(){
      age=mod(mix(t,phase*.518,playing)+1.048-pack.x,4.144);
      if(deskCue.x>.5)age=max(0.,deskCue.w-pack.x);
      float tail=mix(.807,.799,pack.w);
      d=pack.z;
      float a=max(0.,age-tail*d);
      fall=1.-smoothstep(.889+pack.y*.256,1.609+pack.y*.463,age);
      fall*=smoothstep(-.024,.158,a)*max(cue,deskCue.x);
      vec3 p=position+a*velocity;
      p.y-=a*a*1.146;
      p.x+=a*sin(pack.y*12.1)*.066;
      return viewMatrix*vec4(p,1.);
    }
  `;
  const g=buffer(ribbon,{position:3,velocity:3,pack:4,edge:1});g.setIndex(indices);
  const lines=effect(U,shared+`
    attribute float edge;
    varying float dist;
    void main(){
      if(max(cue,deskCue.x)<.01||deskCue.x>.5&&deskCue.w>2.33){gl_Position=vec4(4.,4.,4.,1.);return;}
      vec4 p=flight();
      vec3 delta=mat3(viewMatrix)*(velocity-vec3(0.,age*2.29,0.));
      vec2 direction=normalize(delta.xy-p.xy*delta.z/p.z);
      float px=max(-p.z,.3)/pixels;
      float width=mix(.016,.047,pack.w)*(.711+.289*(1.-d));
      p.xy+=edge*vec2(direction.y,-direction.x)*max(width,px*1.24);
      color=mix(vec3(.476,.722,1.),vec3(1.,.522,.187),pack.w);
      color*=fall*pow(max(0.,1.-d),1.271)*mix(.693,1.921,pack.w)*min(1.,width/px);
      color*=.77+.36*pack.y+.11*thump;
      dist=edge;
      gl_Position=projectionMatrix*p;
    }`,`
    varying vec3 color;
    varying float dist;
    void main(){
      gl_FragColor=vec4(color*(exp(-dist*dist*13.)+.111*exp(-dist*dist*3.3)),1.);
    }`);
  add(scene,new T.Mesh(g,lines),4);
  const mat=effect(U,shared+`
    varying float head;
    void main(){
      if(max(cue,deskCue.x)<.01||deskCue.x>.5&&deskCue.w>2.33){gl_Position=vec4(4.,4.,4.,1.);gl_PointSize=1.;return;}
      vec4 p=flight();
      float glow=.51+.55*sin(7.79*age+pack.y*29.+d*36.);
      head=1.-step(.0001,d);
      color=mix(vec3(1.,.928,.739),vec3(1.,.477,.176),pack.w);
      color*=fall*(.83+thump*.141)*(.351+.47*glow+head*.874)*(1.-d);
      gl_PointSize=clamp((.029+.039*head+.015*glow)*pixels/max(.1,-p.z),1.,18.);
      gl_Position=projectionMatrix*p;
    }`,`
    varying vec3 color;
    varying float head;
    void main(){
      vec2 p=.5-gl_PointCoord;
      float d=dot(p,p);
      gl_FragColor=vec4(color*(exp(-d*12.)+.177*head*exp(-d*4.)),1.);
    }`);
  add(scene,new T.Points(buffer(data,{position:3,velocity:3,pack:4}),mat),5);
}

// A lit cloud consists of projected wisps with different densities, sizes
// and local drift. The noise coordinates move with each wisp in world space.
function mist(scene,U,park){
  const r=random(776022),p=[];
  function puff(x,y,z,c,size,alpha,speed,main=0){
    p.push(x,y,z,...rgb(c),r(0,6.28),size,alpha,speed,main);
  }
  for(const s of sides){
    for(let i=0;i<39;i++){
      const h=r(.17,.831),x=r(.43,5.44);
      const c=pick([0x9cb5ff,0xffddb4,0xffb76b,0xa273c1,0xea826a,0xbac1f9],r);
      puff(x*s,2.4+h,-6.147+r(-.354,.418),c,r(.61,1.521),r(.08,.226),r(.453,1.1),1);
    }
    for(let j=0;j<4;j++)for(let i=0;i<6;i++){
      puff(s*(.913+j*.858+r(-.074,.074)),2.716+i*.136,-5.734+r(-.094,.113),j%2?0xc7d6f1:0xfbdb9c,r(.337,.824),r(.107,.243),r(.206,.724),1);
    }
    for(let j=0;j<17;j++)puff(r(.76,6.86)*s,r(3.05,5.67),r(-8.06,-6.67),j%2?0xffcfa6:0xb673ec,r(.87,2.691),r(.083,.193),r(.64,1.14),1);
    for(let i=0;i<22;i++)puff(s*r(.83,7.),r(4.5,7.91),r(-10.017,-8.101),0xd8ceff,r(1.626,4.023),r(.12,.341),r(1.12,1.35),2);
    for(let j=0;j<8;j++)puff(s*r(4.37,5.717),r(1.217,1.298),r(-1.36,-.921),0x9dd8ff,r(.45,.88),r(.229,.352),r(.186,.315));
  }
  // The canopy of white sparks backlights the haze. Blue columns rise at
  // the lip of the apron, separate from the warmer upstage colour.
  for(const s of sides){
    for(const [x,y,w] of [[1.39,9.45,1.2],[3.71,9.14,2.2],[7.22,7.68,2.51]]){
      for(let j=0;j<12;j++)puff(s*(x+r(-.29,.29)),y+r(-.46,.89),-8.114+r(-.17,1.3),0xbce4ff,r(.778,1.48)*w,r(.092,.215),r(.21,.587),3);
    }
    for(let i=0;i<29;i++){
      const x=r(.047,5.731);
      puff(s*x,2.722+r(-.134,.438),-5.277+r(-.484,.183),i%3?0x0478ff:0x0144f6,r(1.46,3.39),r(.142,.235),r(.101,.639),3);
    }
    for(let i=0;i<24;i++){
      const x=r(.19,4.76);
      puff(s*x,r(3.74,6.76),-6.973+r(-.431,.631),i%2?0x107bdf:0x87c3ef,r(1.8,4.26),r(.104,.184),r(.37,1.23),3);
    }
    for(const x of [.23,.47,1.015,2.301,3.34]){
      puff(s*x,2.713+r(-.1,.272),-5.182,0x169dff,r(1.424,2.261),.274,r(.161,.42),3);
      puff(s*x,2.864+r(-.1,.21),-5.193,0x1dadff,r(.723,1.16),.446,r(.15,.39),3);
    }
    for(const x of [.29,.91,1.84,3.062,4.317]){
      const z=-5.556+r(-.29,.293);
      const h=r(.591,1.21);
      for(let j=0;j<14;j++){
        const u=j/13;
        puff(s*(x+r(-.066,.066)*u+.183*u*u),2.746+u*h,z+.03*sin(u*5.9),j%3?0x86e7ff:0xd5f2ff,
          r(.107,.164)+u*.383,r(.169,.359),.059+u*.11,4);
      }
    }
  }
  const mainLength=p.length;
  for(const s of stages.slice(1)){
    for(let i=0;i<19;i++){
      const a=r(-2.6,2.6);
      puff(s.x+a*cos(s.angle)+1.1*sin(s.angle),s.y+r(.12,1.271),s.z+1.11*cos(s.angle)-a*sin(s.angle),parseInt(s.hue.slice(1),16),r(.83,2),r(.164,.306),r(.39,1.185));
    }
  }
  const mat=effect(U,`
    attribute vec3 tint;attribute vec3 shape;attribute vec2 info;
    varying vec3 color;varying vec2 v;
    void main(){
      float age=fract(.177*t+shape.x*2.);
      vec3 P=position;
      P.y+=age*info.x*1.22;
      if(info.y>3.5&&night<1.){
        P.y-=max(0.,P.y-2.439)*.59*(1.-night);
        P.z+=.142*(1.-night);
      }
      P.x+=(.163*sin(t*.46+shape.x)+.517*age)*info.x;
      vec4 view=viewMatrix*vec4(P,1.);
      float val=shape.z*(.42+.58*sin(age*3.14159))*(.93+.26*energy+.18*thump);
      val*=info.y>3.5?max(cue,(1.-night)*1.19+.244*night):info.y>1.5?cue:night*.31+.58;
      vec3 fogColor=info.y>2.5?tint:mix(tint,vec3(.062,.42,1.012),cue*step(.5,info.y));
      if(info.y>3.5)val*=1.189+.399*thump+.281*sin(2.61*phase+position.x);
      if(info.y>2.5&&position.y>7.3){
        float timer=mod(mix(t,phase*.518,playing)+1.048,4.144);
        val*=smoothstep(.136,.97,timer)*(1.-smoothstep(1.21,2.269,timer));
      }
      if(val<.002){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;return;}
      if(info.y>3.5)fogColor=mix(mix(vec3(.72,.944,.939),vec3(1.,.729,.517),night),fogColor,cue);
      color=val*fogColor*(.529+.579*night)*(1.-smoothstep(viewDepth*1.32,viewDepth*2.21,-view.z)*.793*sat(haze));
      v=vec2(39.*shape.x,age*2.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(shape.y*(.84+.93*age)*pixels/max(-view.z,.1),1.,718.);
    }`,`
    varying vec3 color;
    varying vec2 v;
    void main(){
      vec2 uv=gl_PointCoord-.5;
      vec2 q=uv*4.73+v;
      float a=noise(q+t*.141);
      float b=noise(q*2.273+vec2(a,.7*a)+.272*t);
      float c=noise(q*4.527+vec2(b,a)+.134*t);
      float d=noise(q*9.7+vec2(.637*t,b*2.13));
      float cloud=smoothstep(.267,.944,.41*a+.32*b+.18*c+.16*d);
      float f=1.-smoothstep(.028,.491,length(uv));
      gl_FragColor=vec4(color*cloud*f,1.);
    }`);
  const fields={position:3,tint:3,shape:3,info:2};
  add(scene,new T.Points(buffer(p.slice(0,mainLength),fields),mat),3);
  add(park,new T.Points(buffer(p.slice(mainLength),fields),mat),3);
}
function jets(scene,U){
  const r=random(1413),p=[];
  for(const side of sides)for(const n of [0,1,2,3]){
    const [X,Z]=[[.873,1.835],[1.712,1.696],[2.682,1.441],[3.816,1.327]][n];
    for(let i=0;i<1026;i++){
      const d=r(0,TAU),power=r(.38,1.106);
      p.push(side*X,2.76,Z-7.6,cos(d)*r(.071,.668),power*power*1.48,sin(d)*r(.31,.64),r(),r(.4,1.31),r(.41,1.211),n);
    }
  }
  const mat=effect(U,`
    attribute vec3 velocity;attribute vec4 keys;
    varying vec3 color;
    void main(){
      float cycle=fract(keys.x+t*.724);
      float age=cycle*1.5;
      float activity=.31+.69*abs(cos(t*.74+keys.w*2.251))+thump*.128;
      float swell=mix(activity,activity*(.29+energy*1.36),playing);
      vec3 p=position+velocity*vec3(age*.617,cycle*(1.-cycle)*4.*swell,age*.527);
      p.y-=.13*age*age;
      p.x+=age*age*.157;
      vec4 eye=viewMatrix*vec4(p,1.);
      color=mix(vec3(.678,.822,1.),vec3(1.,.778,.511),step(.657,keys.z));
      color=mix(color,vec3(.21,.754,1.),cue);
      float size=pixels*.023/max(.1,-eye.z)*keys.y;
      color*=keys.z*(.34+.19*thump)*sat(size)*night*(.736+.23*fx);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(size,1.,4.);
    }`,`
    varying vec3 color;
    void main(){
      vec2 p=.5-gl_PointCoord;
      gl_FragColor=vec4(color*exp(-dot(p,p)*9.),1.);
    }`);
  add(scene,new T.Points(buffer(p,{position:3,velocity:3,keys:4}),mat),6);
}
export function effects(scene,U,park){
  cascades(park,U,scene);
  mist(scene,U,park);
  jets(scene,U);
  comets(scene,U);
  return fireworks(scene,U);
}
