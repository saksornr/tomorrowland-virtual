// Everything wet that you can see: jets, splash crowns, damp ground, water
// balloons, soap bubbles and the marker where the next drop will land.
import {T,TAU,clamp,mix} from './model.js';
import {head} from './lighting.js';
import {brdf} from './materials.js';
import {solarShader} from './sunlight.js';
import {skyShader} from './soak-material.js';
import {Swarm,basisShader,plane} from './soak-swarm.js';

const jetVertex=head+`
  attribute vec4 from,to,dirA,dirB,look,wear;
  varying vec3 P,axis,side,front;
  varying vec4 dye,info;
  varying vec2 at;
  void main(){
    float u=position.x;
    vec3 c=mix(from.xyz,to.xyz,u);
    axis=normalize(mix(dirA.xyz,dirB.xyz,u));
    vec3 V=cameraPosition-c;
    float depth=length(V);V/=max(.0001,depth);
    side=cross(axis,V);
    side=side/max(.03,length(side));
    front=cross(side,axis);
    // Never thinner than a pixel. Fade instead, so a far jet does not crawl.
    float r=mix(from.w,to.w,u)*1.4,least=1.15*depth/max(1.,pixels);
    float width=max(r,least);
    dye=look;
    info=vec4(mix(dirA.w,dirB.w,u),mix(wear.x,wear.y,u),wear.z,wear.w);
    at=vec2(position.y,sat(r/width)*smoothstep(.004,.02,depth));
    P=c+side*position.y*width;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`;
const jetFragment=head+skyShader+`
  varying vec3 P,axis,side,front;
  varying vec4 dye,info;
  varying vec2 at;
  void main(){
    float s=info.x*info.z,broken=info.y;
    // Surface tension pinches the jet into a string of drops as it ages.
    float wander=noise(vec2(s*.31,7.3))*3.4;
    float phase1=s+wander;
    float pinch=.5+.5*sin(phase1);
    float neck=smoothstep(.12,.72,pinch)*1.32;
    float w=mix(.93+.07*sin(phase1*1.7),neck,smoothstep(.05,.95,broken))/1.4;
    float y=at.x/max(.02,w);
    if(abs(y)>1.)discard;
    float ripple=noise(vec2(s*2.6,y*2.+3.))-.5;
    vec3 N=normalize(side*y+front*sqrt(max(0.,1.-y*y))-axis*(broken*.75*cos(phase1)+ripple*.7)+side*ripple*.35);
    vec3 V=normalize(cameraPosition-P);
    float cover;
    vec3 col=liquid(P,N,V,dye.rgb,dye.w,.25,cover);
    // Strands of trapped air run the length of the jet.
    float air=smoothstep(.55,.9,noise(vec2(s*.8,y*5.+11.)));
    float core=(1.-y*y)*(1.-.5*broken);
    col+=air*mix(vec3(.24),vec3(.12)+lamps*.25,night)+dye.rgb*core*.32;
    cover=max(cover,.44+.32*core);
    if(info.w>.01){
      vec3 white=mix(vec3(.86,.9,.95),vec3(.3,.32,.42)+lamps*.55,night)*(.72+.28*N.y);
      col=mix(col,white*mix(vec3(1.),dye.rgb,.3),info.w);cover=mix(cover,.95,info.w);
    }
    cover*=at.y*(1.-.25*broken);
    gl_FragColor=vec4(finish(atmosphere(col,distance(cameraPosition,P),P.y)),sat(cover+.16*at.y));
  }`;

const crownVertex=head+basisShader+`
  attribute vec4 at,up,look,info;
  varying vec3 P,N;
  varying vec4 dye;
  varying vec3 local;
  void main(){
    vec3 a,b;across(up.xyz,a,b);
    float grow=up.w,q=position.x,v=position.y;
    float finger=.6+.4*sin(q*7.+info.x*9.)+.3*sin(q*11.-info.x*5.);
    float radius=at.w*(.3+.95*sqrt(grow))*(1.+.42*v*v);
    float rise=info.y*4.*grow*(1.-grow)*v*mix(.75,finger,v);
    vec3 out1=a*cos(q)+b*sin(q);
    P=at.xyz+out1*radius+up.xyz*(rise+.0012);
    N=normalize(out1*(1.-.4*v)+up.xyz*(.35+.6*v));
    dye=look;local=vec3(q,v,grow);
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`;
const crownFragment=head+skyShader+`
  varying vec3 P,N;
  varying vec4 dye;
  varying vec3 local;
  void main(){
    vec3 n=normalize(N),V=normalize(cameraPosition-P);
    if(dot(n,V)<0.)n=-n;
    float hole=noise(vec2(local.x*9.,local.y*6.-local.z*5.));
    float open=smoothstep(.2,.85,local.z*.85+.35*local.y);
    if(hole<open*.8)discard;
    n=normalize(n+.5*(vec3(noise(P.xz*900.),noise(P.zy*900.),noise(P.xy*900.))-.5));
    float cover;
    vec3 col=liquid(P,n,V,dye.rgb,dye.w,.1,cover);
    cover*=(1.-smoothstep(.55,1.,local.z))*(.55+.45*local.y);
    gl_FragColor=vec4(finish(atmosphere(col,distance(cameraPosition,P),P.y)),cover);
  }`;

const dampVertex=head+basisShader+`
  attribute vec4 at,up,look,info;
  varying vec3 P,N;
  varying vec4 dye,state;
  varying vec2 q;
  void main(){
    vec3 a,b;across(up.xyz,a,b);
    float c=cos(up.w),s=sin(up.w);
    q=position.xz;
    vec2 p=mat2(c,-s,s,c)*(q*vec2(1.,info.w));
    N=up.xyz;P=at.xyz+(a*p.x+b*p.y)*at.w+N*.0016;
    dye=look;state=info;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`;
const dampFragment=head+skyShader+`
  varying vec3 P,N;
  varying vec4 dye,state;
  varying vec2 q;
  void main(){
    float seed=state.y*61.,wet=state.x;
    float n1=noise(q*7.+seed),n2=noise(q*21.+seed*1.7);
    float d=length(q)+.5*(n1-.5)+.2*(n2-.5);
    // Dries from the rim inwards, and leaves the hollows for last.
    float reach=.74*smoothstep(0.,.5,wet)*(.72+.28*smoothstep(0.,1.,wet+n2-.5));
    float mask=1.-smoothstep(reach-.13,reach,d);
    float drops=smoothstep(.74,.83,noise(q*17.+seed*3.))*(1.-smoothstep(.75,1.,length(q)))*smoothstep(.3,.8,wet);
    mask=max(mask,drops*.8);
    if(mask<.01)discard;
    vec3 V=normalize(cameraPosition-P);
    float film=smoothstep(.45,1.,wet)*smoothstep(reach,reach-.3,d);
    vec3 n=normalize(N+(vec3(n2,0.,noise(q*21.+seed*2.1+t*.07))-vec3(.5,0.,.5))*.16*(1.1-film));
    float F=.03+.97*pow(1.-sat(dot(n,V)),4.4);
    vec3 R=reflect(-V,n);
    float shine=F*(.25+.75*film);
    vec3 key=normalize(mix(sunKey,moonDirection,nightfall));
    vec3 col=skyAround(R,2.4)*shine+pow(sat(dot(R,key)),90.)*film*mix(1.1,.3,night);
    col+=lamps*pow(sat(dot(R,normalize(vec3(-.31,.86,.4)))),14.)*film*night*.5;
    float dark=mix(.42,.34,night)*mask*smoothstep(0.,.35,wet);
    float cover=max(dark,shine*mask);
    if(state.z>.01){
      float cells=.7+.3*noise(q*46.+seed);
      col=mix(col,mix(vec3(.83,.87,.92),vec3(.24,.25,.34)+lamps*.5,night)*cells,state.z);
      cover=mix(cover,mask*.86*smoothstep(0.,.4,wet),state.z);
    }
    col+=dye.rgb*dye.w*night*(.55+.6*n1)*mask;
    cover=max(cover,dye.w*night*mask*.6*smoothstep(0.,.5,wet));
    gl_FragColor=vec4(finish(col/max(.25,cover)*min(1.,cover+.25)),sat(cover));
  }`;

const orbVertex=head+`
  attribute vec4 at,spin,look,info;
  varying vec3 P,N,local;
  varying vec4 dye,state;
  void main(){
    vec3 p=position,n=normal;
    float kind=look.w;
    if(kind<.5){
      // A full balloon hangs like a pear from its knot.
      float tail=smoothstep(.25,1.,p.y);
      p.xz*=1.-.42*tail*tail;
      p.y+=.24*tail*tail;
      n=normalize(n+vec3(0.,.35*tail,0.));
    }
    float jelly=info.z*sin(t*(kind<.5?31.:7.)+info.x*20.+p.y*2.2);
    p*=vec3(1.+jelly,1.-1.6*jelly,1.+jelly);
    vec3 y=normalize(spin.xyz+vec3(0.,.0001,0.));
    vec3 x=normalize(abs(y.y)<.95?cross(vec3(0.,1.,0.),y):cross(vec3(1.,0.,0.),y));
    vec3 z=cross(x,y);
    p.y*=spin.w;p.xz/=sqrt(spin.w);
    P=at.xyz+(x*p.x+y*p.y+z*p.z)*at.w;
    N=x*n.x+y*n.y/spin.w+z*n.z;
    local=position;dye=look;state=info;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`;
const orbFragment=head+brdf+solarShader+skyShader+`
  varying vec3 P,N,local;
  varying vec4 dye,state;
  void main(){
    vec3 n=normalize(N),V=normalize(cameraPosition-P);
    float nv=sat(dot(n,V));
    vec3 R=reflect(-V,n),col;
    float cover=1.;
    if(dye.w<.5){
      float sun=directVisibility(P,n,1.);
      vec3 base=dye.rgb*(.92+.08*sin(local.y*9.));
      if(local.y>.97)base*=.5;
      vec3 day=mix(vec3(.4,.33,.3),vec3(.66,.76,.88),.5+.5*n.y)+vec3(.93,.75,.52)*sat(dot(n,sunKey))*sun;
      vec3 dark=vec3(.17,.17,.27)+lamps*(.72-.3*n.y);
      col=base*mix(day,dark,night);
      // Light passes through the water and lifts the far side.
      col+=base*base*(.24+.5*pow(1.-nv,1.6))*mix(1.,.4,night);
      col+=skyAround(R,1.5)*(.04+.7*pow(1.-nv,4.));
      col+=(ggx(n,V,sunKey,vec3(.05),.2)*sun*(1.-night)+ggx(n,V,normalize(vec3(-.36,.82,.44)),vec3(.05),.2)*(.3+lamps)*night);
    }else{
      // Soap film: the colour follows the thickness, which drains downwards.
      float flow=noise(vec2(atan(local.x,local.z)*3.+t*.6,local.y*5.-t*.9)+state.x*40.);
      float thick=(1.9+1.5*(1.-local.y*.5)+1.3*flow)/max(.24,nv);
      vec3 film=.5+.5*cos(thick*vec3(2.1,2.65,3.2)+vec3(0.,1.4,3.1));
      float rim=pow(1.-nv,2.4);
      col=skyAround(R,.6)*(.5+.6*film)+film*(.2*rim+.05)+lamps*film*.35*night;
      float key=pow(sat(dot(R,normalize(mix(sunKey,vec3(-.36,.82,.44),night)))),130.);
      float lower=pow(sat(dot(reflect(V,n),normalize(mix(sunKey,vec3(-.36,.82,.44),night)))),40.);
      col+=vec3(1.,.97,.92)*(key*1.5+lower*.42);
      cover=clamp(.07+.72*rim+key+.4*lower+.1*film.g,0.,.96)*state.w;
    }
    gl_FragColor=vec4(finish(atmosphere(col,distance(cameraPosition,P),P.y)),cover);
  }`;

const markVertex=head+basisShader+`
  attribute vec4 at,up,look;
  varying vec4 dye;
  varying vec2 q;
  varying float kind;
  void main(){
    vec3 a,b;across(up.xyz,a,b);
    float depth=distance(cameraPosition,at.xyz),least=(up.w>.5?2.1:9.)*depth/max(1.,pixels);
    float r=max(at.w,least);
    q=position.xz;kind=up.w;dye=look;
    vec3 lift=(cameraPosition-at.xyz)/max(.001,depth)*.006;
    vec3 P=at.xyz+(a*q.x+b*q.y)*r+up.xyz*.003+lift;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`;
const markFragment=head+`
  varying vec4 dye;
  varying vec2 q;
  varying float kind;
  void main(){
    float d=length(q),w=fwidth(d);
    float mask;
    if(kind>.5)mask=1.-smoothstep(.72-w,.9,d);
    else{
      float a=atan(q.y,q.x)+t*.9;
      float dash=smoothstep(.18,.34,abs(fract(a*.95493)-.5));
      mask=(1.-smoothstep(.09,.09+w*1.5,abs(d-.8)))*dash;
      mask=max(mask,1.-smoothstep(.12,.12+w*1.5,d));
      mask=max(mask,.12*(1.-smoothstep(.8,.86,d)));
    }
    gl_FragColor=vec4(dye.rgb,mask*dye.w);
  }`;

const V=()=>new T.Vector3();
export class SoakView{
  constructor(world){
    this.world=world;
    const U=world.U;
    this.lamps={value:V()};
    const uniforms={...U,lamps:this.lamps};
    const paint=(vertexShader,fragmentShader,more={})=>new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,...more});
    const strip=new T.BufferGeometry();
    strip.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,0,1,0,1,1,0],3));
    strip.setIndex([0,1,2,2,1,3]);
    this.jets=new Swarm(strip,paint(jetVertex,jetFragment),{from:4,to:4,dirA:4,dirB:4,look:4,wear:4},900,5);
    const rows=4,around=30,p=[],index=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=around;i++){
      p.push(i/around*TAU,j/rows,0);
      if(i<around&&j<rows){const a=i+j*(around+1);index.push(a,a+1,a+around+1,a+1,a+around+2,a+around+1)}
    }
    const ring=new T.BufferGeometry();
    ring.setAttribute('position',new T.Float32BufferAttribute(p,3));ring.setIndex(index);
    this.crowns=new Swarm(ring,paint(crownVertex,crownFragment),{at:4,up:4,look:4,info:4},56,5);
    this.damp=new Swarm(plane(true),paint(dampVertex,dampFragment,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),
      {at:4,up:4,look:4,info:4},240,2);
    const ball=new T.SphereGeometry(1,26,18);ball.deleteAttribute('uv');
    this.orbs=new Swarm(ball,paint(orbVertex,orbFragment,{side:T.FrontSide}),{at:4,spin:4,look:4,info:4},80,6);
    this.marks=new Swarm(plane(true),paint(markVertex,markFragment,{polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}),
      {at:4,up:4,look:4},32,7);
    this.all=[this.damp,this.jets,this.crowns,this.orbs,this.marks];
    for(const s of this.all)world.parent.add(s.mesh);
    // Damp patches and crowns are simulated here, because only the eye
    // cares about them. Fixed pools, oldest first out.
    this.patches=Array.from({length:220},()=>({on:0,x:0,y:0,z:0,r:0,nx:0,ny:1,nz:0,turn:0,wet:0,seed:0,tint:null,glow:0,foam:0,dry:.04,stretch:1}));
    this.splashes=Array.from({length:52},()=>({on:0,x:0,y:0,z:0,r:0,nx:0,ny:1,nz:0,age:0,life:.3,height:0,seed:0,tint:null,glow:0}));
    this.nextPatch=this.nextSplash=0;
    // Taps, hoses and showers: this many steady streams per frame.
    this.strands=Array.from({length:40},()=>({x:0,y:0,z:0,tx:0,ty:0,tz:0,r:0,water:null,sag:0}));
    this.running=0;
  }
  // Darken the ground. A second splash on the same spot refreshes it.
  wet(x,z,radius,tint,glow=0,foam=0,amount=1){
    const {field}=this.world,y=field.floor(x,z);
    if(y<=0)return;
    let best=null,room=radius*.62;
    for(const p of this.patches){
      if(!p.on||Math.abs(p.y-y)>.03)continue;
      const d=Math.hypot(p.x-x,p.z-z);
      if(d<Math.max(room,p.r*.45)){best=p;break}
    }
    if(best){
      best.wet=Math.min(1,best.wet+.12*amount);
      best.r=Math.min(Math.max(best.r,radius*1.9),best.r+radius*.03*amount);
      best.foam=Math.max(best.foam*.98,foam);best.glow=Math.max(best.glow*.98,glow);
      if(glow||foam)best.tint=tint;
      return;
    }
    // Lie flat on a slope, but not across the edge of a step.
    const e=radius*.6,a=field.floor(x-e,z),b=field.floor(x+e,z),c=field.floor(x,z-e),d=field.floor(x,z+e);
    const flat=Math.max(Math.abs(a-y),Math.abs(b-y),Math.abs(c-y),Math.abs(d-y));
    if(flat>radius*.7||!a||!b||!c||!d){if(radius<.02)return;return this.wet(x,z,radius*.5,tint,glow,foam,amount)}
    const p=this.patches[this.nextPatch++%this.patches.length];
    const nx=(a-b)/(2*e),nz=(c-d)/(2*e),l=Math.hypot(nx,1,nz);
    p.on=1;p.x=x;p.y=y;p.z=z;p.r=radius;p.nx=nx/l;p.ny=1/l;p.nz=nz/l;
    p.turn=Math.random()*TAU;p.seed=Math.random();p.wet=Math.min(1,.45+.3*amount);
    p.tint=tint;p.glow=glow;p.foam=foam;p.stretch=.72+.4*Math.random();
    p.dry=.03*(field.surface(x,z)===3?1.7:1);
  }
  crown(x,y,z,nx,ny,nz,r,height,tint,glow=0,life=.3){
    const s=this.splashes[this.nextSplash++%this.splashes.length];
    s.on=1;s.x=x;s.y=y;s.z=z;s.nx=nx;s.ny=ny;s.nz=nz;s.r=r;s.height=height;
    s.age=0;s.life=life;s.seed=Math.random();s.tint=tint;s.glow=glow;
  }
  // A steady stream between two points, for taps and hoses. Falls in an arc.
  strand(x,y,z,tx,ty,tz,r,water,sag=0){
    const s=this.strands[this.running];
    if(!s||r<=0)return;
    this.running++;
    s.x=x;s.y=y;s.z=z;s.tx=tx;s.ty=ty;s.tz=tz;s.r=r;s.water=water;s.sag=sag;
  }
  update(dt){
    let busy=0;
    for(const p of this.patches)if(p.on){p.wet-=dt*p.dry;if(p.wet<=0)p.on=0}
    for(const s of this.splashes)if(s.on){busy=1;s.age+=dt;if(s.age>=s.life)s.on=0}
    this.busy=!!busy;
  }
  segment(ax,ay,az,ar,bx,by,bz,br,ux,uy,uz,sa,vx,vy,vz,sb,tint,glow,wa,wb,freq,foam){
    const o=this.jets.next();
    if(o<0)return;
    const d=this.jets.data;
    d[o]=ax;d[o+1]=ay;d[o+2]=az;d[o+3]=ar;d[o+4]=bx;d[o+5]=by;d[o+6]=bz;d[o+7]=br;
    d[o+8]=ux;d[o+9]=uy;d[o+10]=uz;d[o+11]=sa;d[o+12]=vx;d[o+13]=vy;d[o+14]=vz;d[o+15]=sb;
    d[o+16]=tint[0];d[o+17]=tint[1];d[o+18]=tint[2];d[o+19]=glow;
    d[o+20]=wa;d[o+21]=wb;d[o+22]=freq;d[o+23]=foam;
  }
  drawLane(streams,lane,quality){
    const {x,y,z,vx,vy,vz,age,life,mark,state,joined}=streams,{count,tint,glow,foam,radius}=lane;
    const freq=.62/radius,skip=quality===0?2:1;
    let a=-1,ax=0,ay=0,az=0;
    const width=(n)=>radius*(1+.85*clamp(age[n]*1.1));
    const worn=n=>clamp((age[n]/life[n]-.12)*2.1);
    // The newest drop is always included, whatever the stride.
    for(let i=0;i<count;i=i<count-1?Math.min(count-1,i+skip):count){
      const n=streams.slot(lane,i);
      if(!state[n]){a=-1;continue}
      const l=Math.hypot(vx[n],vy[n],vz[n])||1;
      const ux=vx[n]/l,uy=vy[n]/l,uz=vz[n]/l;
      // Drawn from the far end back towards the nozzle.
      if(a>=0){
        const gap=Math.hypot(x[n]-x[a],y[n]-y[a],z[n]-z[a]);
        let linked=true;
        for(let k=Math.max(1,i-skip+1);k<=i;k++)if(!joined[streams.slot(lane,k)])linked=false;
        if(linked&&gap<.14*skip&&gap>.0002)
          this.segment(x[n],y[n],z[n],width(n),x[a],y[a],z[a],width(a),ux,uy,uz,mark[n],ax,ay,az,mark[a],tint,glow,worn(n),worn(a),-freq,foam);
      }
      a=n;ax=ux;ay=uy;az=uz;
    }
    // Join the newest drop to the nozzle, which has moved since.
    if(lane.on&&count){
      const n=streams.slot(lane,count-1);
      const gap=Math.hypot(x[n]-lane.mx,y[n]-lane.my,z[n]-lane.mz);
      if(state[n]&&gap>.0002&&gap<.16){
        const l=Math.hypot(vx[n],vy[n],vz[n])||1,ux=vx[n]/l,uy=vy[n]/l,uz=vz[n]/l;
        this.segment(lane.mx,lane.my,lane.mz,radius*.85,x[n],y[n],z[n],width(n),ux,uy,uz,mark[n]+gap,ux,uy,uz,mark[n],tint,glow,0,worn(n),-freq,foam);
      }
    }
  }
  drawStrand({x,y,z,tx,ty,tz,r,water,sag},time){
    const n=9,{tint,glow}=water,foam=water.foam?1:0;
    let px=x,py=y,pz=z,s=-time*.9;
    const len=Math.hypot(tx-x,ty-y,tz-z)/n;
    for(let i=1;i<=n;i++){
      const u=i/n,v=u*u;
      const qx=mix(x,tx,u),qz=mix(z,tz,u),qy=y+(ty-y)*mix(u,v,.72)+sag*4*u*(1-u);
      const l=Math.hypot(qx-px,qy-py,qz-pz)||1,ux=(qx-px)/l,uy=(qy-py)/l,uz=(qz-pz)/l;
      const w0=r*(1-.35*(i-1)/n),w1=r*(1-.35*u);
      this.segment(px,py,pz,w0,qx,qy,qz,w1,ux,uy,uz,s,ux,uy,uz,s+len,tint,glow,.12*(i-1)/n,.12*u,.5/r,foam);
      px=qx;py=qy;pz=qz;s+=len;
    }
  }
  orb(x,y,z,r,dx,dy,dz,stretch,c,kind,seed,wobble=.03,alpha=1){
    const o=this.orbs.next();
    if(o<0)return;
    const d=this.orbs.data;
    d[o]=x;d[o+1]=y;d[o+2]=z;d[o+3]=r;d[o+4]=dx;d[o+5]=dy;d[o+6]=dz;d[o+7]=stretch;
    d[o+8]=c[0];d[o+9]=c[1];d[o+10]=c[2];d[o+11]=kind;
    d[o+12]=seed;d[o+13]=0;d[o+14]=wobble;d[o+15]=alpha;
  }
  marker(x,y,z,nx,ny,nz,r,c,alpha,dot=0){
    const o=this.marks.next();
    if(o<0)return;
    const d=this.marks.data;
    d[o]=x;d[o+1]=y;d[o+2]=z;d[o+3]=r;d[o+4]=nx;d[o+5]=ny;d[o+6]=nz;d[o+7]=dot;
    d[o+8]=c[0];d[o+9]=c[1];d[o+10]=c[2];d[o+11]=alpha;
  }
  begin(camera){
    this.eye=camera.position;
    const {lights,journey}=this.world;
    const c=lights.at(journey.x,journey.y+.15,journey.z);
    this.lamps.value.set(c[0],c[1],c[2]);
    this.orbs.begin();this.marks.begin();this.jets.begin();
  }
  end(streams,quality,time){
    for(const lane of streams.lanes)if(lane.owner&&lane.count)this.drawLane(streams,lane,quality);
    for(let i=0;i<this.running;i++)this.drawStrand(this.strands[i],time);
    this.running=0;
    this.jets.end();this.orbs.end();this.marks.end();
    const far=[5,8,12][quality],{eye}=this;
    this.crowns.begin();
    for(const s of this.splashes){
      if(!s.on||Math.abs(s.x-eye.x)>far||Math.abs(s.z-eye.z)>far)continue;
      const o=this.crowns.next(),d=this.crowns.data;
      if(o<0)break;
      d[o]=s.x;d[o+1]=s.y;d[o+2]=s.z;d[o+3]=s.r;d[o+4]=s.nx;d[o+5]=s.ny;d[o+6]=s.nz;d[o+7]=s.age/s.life;
      d[o+8]=s.tint[0];d[o+9]=s.tint[1];d[o+10]=s.tint[2];d[o+11]=s.glow;
      d[o+12]=s.seed;d[o+13]=s.height;d[o+14]=d[o+15]=0;
    }
    this.crowns.end();
    this.damp.begin();
    for(const p of this.patches){
      if(!p.on||Math.abs(p.x-eye.x)>far||Math.abs(p.z-eye.z)>far)continue;
      const o=this.damp.next(),d=this.damp.data;
      if(o<0)break;
      d[o]=p.x;d[o+1]=p.y;d[o+2]=p.z;d[o+3]=p.r;d[o+4]=p.nx;d[o+5]=p.ny;d[o+6]=p.nz;d[o+7]=p.turn;
      d[o+8]=p.tint[0];d[o+9]=p.tint[1];d[o+10]=p.tint[2];d[o+11]=p.glow;
      d[o+12]=p.wet;d[o+13]=p.seed;d[o+14]=p.foam;d[o+15]=p.stretch;
    }
    this.damp.end();
  }
  clear(){
    for(const p of this.patches)p.on=0;
    for(const s of this.splashes)s.on=0;
    this.running=0;
    for(const s of this.all){s.begin();s.end()}
  }
}
