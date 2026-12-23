// One pool of particles for the whole game.
//
//   world.byId.particles?.burst?.({kind,x,y,z,vx,vy,vz,spread,count,size,life,color})
//
// kind    water splash mist dust smoke spark star confetti foam bubble
// vx..vz  common velocity in units per second. spread adds a random part.
// size    radius in units, life in seconds, color 0xrrggbb or [r,g,b].
//         Leave any of them out for the kind's own look.
// glow    0 to 1 makes it shine in the dark. power scales the weight of
//         gravity for this burst.
//
//   const e=particles.emitter({kind:'smoke',x,y,z,rate:20,...});  // per second
//   e.x=..; e.on=false; e.stop();
//
// Everything is simulated in typed arrays and drawn as two instanced
// batches: one lit and one that adds light. Nothing is allocated per frame.
import {T,TAU,clamp,random} from './model.js';
import {head} from './lighting.js';
import {Swarm,plane} from './soak-swarm.js';

export const capacity=6000;
// gravity is a share of 9.81 m/s², drag is per second, grow is the size at
// the end of life. land: 0 pass through, 1 vanish, 2 bounce, 3 rest.
const kinds={
  water:{id:0,color:[.62,.86,.96],size:.0032,life:.9,gravity:1,drag:.35,grow:.7,spread:.12,land:1},
  splash:{id:1,color:[.66,.88,.97],size:.0046,life:.55,gravity:1,drag:.9,grow:.55,spread:.24,land:1},
  mist:{id:2,color:[.8,.91,.97],size:.03,life:.9,gravity:.06,drag:2.6,grow:2.5,spread:.1,land:0},
  dust:{id:3,color:[.72,.62,.49],size:.026,life:1.1,gravity:.05,drag:2.9,grow:2.8,spread:.12,land:0},
  smoke:{id:4,color:[.36,.36,.4],size:.03,life:1.7,gravity:-.09,drag:1.7,grow:3.4,spread:.07,land:0},
  spark:{id:5,color:[1,.72,.3],size:.0026,life:.6,gravity:.9,drag:.8,grow:.4,spread:.5,land:2},
  star:{id:6,color:[1,.84,.24],size:.017,life:.8,gravity:-.05,drag:2.4,grow:.7,spread:.3,land:0},
  confetti:{id:7,color:null,size:.0075,life:3.4,gravity:.3,drag:2.3,grow:1,spread:.45,land:3},
  foam:{id:8,color:[.96,.97,1],size:.011,life:1.7,gravity:.42,drag:2.2,grow:1.35,spread:.14,land:3},
  bubble:{id:9,color:[.85,.93,1],size:.011,life:2.6,gravity:-.035,drag:1.9,grow:1.12,spread:.07,land:0}
};
const byId=Object.values(kinds);
const gravity=1.226,emitters=64;
const party=[[1,.29,.36],[1,.78,.2],[.24,.66,1],[.36,.86,.45],[1,.5,.8],[.66,.44,1],[1,.98,.92]];

const vertex=head+`
  attribute vec4 at,move,look,state;
  varying vec3 P,right,up,toward;
  varying vec4 dye,info;
  varying vec2 q;
  void main(){
    float kind=floor(move.w+.5),age=state.y;
    P=at.xyz;
    vec3 V=cameraPosition-P;
    float depth=length(V);toward=V/max(.0001,depth);
    right=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);
    up=vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y);
    float size=at.w,least=.8*depth/max(1.,pixels),fade=1.;
    if(size<least){fade=size/least;size=least;}
    vec2 r=vec2(size);
    if(kind<1.5||kind==5.){
      // Drops and sparks are streaks along their path, as a shutter sees them.
      vec2 v=vec2(dot(move.xyz,right),dot(move.xyz,up));
      float speed=length(v),reach=speed*(kind==5.?.028:.0105);
      vec2 d=speed>.004?v/speed:vec2(0.,1.);
      vec3 a=right*d.y-up*d.x,b=right*d.x+up*d.y;
      right=a;up=b;
      r.y+=min(reach,size*(kind==5.?22.:4.5));
    }else if(kind==7.){
      // Paper turns over as it falls.
      float a=state.x,b=state.x*1.7+state.z*9.;
      vec3 n=normalize(vec3(sin(a)*cos(b),cos(a),sin(a)*sin(b)));
      right=normalize(cross(n,vec3(cos(b),.3,sin(b))));up=cross(right,n);toward=n;
      r*=vec2(1.,.62);
    }else{
      float c=cos(state.x),s=sin(state.x);
      vec3 a=right*c+up*s;up=up*c-right*s;right=a;
    }
    q=position.xy;
    P+=right*q.x*r.x+up*q.y*r.y;
    dye=vec4(look.rgb,look.w);
    info=vec4(kind,age,state.z,fade);
    // Soften anything that brushes against the lens.
    info.w*=smoothstep(.01,.05,depth);
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`;
const fragment=head+`
  uniform sampler2D dayMap,duskMap;
  uniform vec3 lamps;
  varying vec3 P,right,up,toward;
  varying vec4 dye,info;
  varying vec2 q;
  vec3 skyAt(vec3 r,float lod){
    float alt=asin(clamp(r.y,-1.,1.));
    vec2 uv=vec2(atan(r.x,-r.z)*.63661977+.5,.128+max(.0,alt)*.81);
    vec3 sky=mix(textureLod(dayMap,uv,lod).rgb,textureLod(duskMap,uv,lod).rgb,night);
    sky=mix(sky,vec3(.05,.09,.2)+sky*.2,nightfall);
    return mix(mix(vec3(.29,.27,.2),vec3(.1,.085,.13),night),sky,smoothstep(-.3,.12,r.y));
  }
  // Light on something soft and scattering, such as spray or dust.
  vec3 daylight(vec3 n){
    float s=.5+.5*n.y;
    vec3 day=mix(vec3(.5,.45,.42),vec3(.72,.8,.9),s)+vec3(.62,.5,.34)*sat(dot(n,sunKey)*.6+.4);
    vec3 dusk=mix(vec3(.13,.11,.19),vec3(.27,.33,.5),s);
    dusk=mix(dusk,vec3(.08,.12,.24)*(.6+s),nightfall)+lamps*(.62-.2*n.y);
    return mix(day,dusk,night);
  }
  void main(){
    float kind=info.x,age=info.y,seed=info.z,d=length(q);
    vec3 col=dye.rgb;
    float cover=0.;
    #ifdef GLOW
      vec2 p=vec2(q.x,max(0.,abs(q.y)-.2)*1.25);
      float core=exp(-dot(p,p)*9.);
      cover=(core+.35*exp(-dot(p,p)*3.))*(1.-smoothstep(.8,1.,d));
      col=mix(col*col,vec3(1.,.95,.85),core*.7)*(1.7-1.1*age);
      col*=cover*(1.-smoothstep(.6,1.,age))*info.w*(.6+.4*night);
      gl_FragColor=vec4(finish(col),1.);
    #else
    if(kind<1.5){
      if(d>1.)discard;
      // Each drop is a small lens with the sky upside down inside it.
      vec3 n=normalize(right*q.x+up*q.y+toward*sqrt(max(0.,1.-d*d)));
      float rim=pow(d,3.4);
      vec3 key=normalize(mix(sunKey,vec3(-.36,.82,.44),night));
      float glint=pow(sat(dot(n,normalize(key+toward))),70.);
      vec3 inside=skyAt(normalize(vec3(-n.x,-n.y*.8+.1,-n.z)-toward*.6),3.);
      col=mix(inside*mix(vec3(1.),dye.rgb,.5)*1.04,skyAt(reflect(-toward,n),1.5),rim);
      col+=glint*mix(vec3(1.,.95,.85),lamps*1.2+vec3(.2,.24,.34),night)*1.5+lamps*.2*night;
      col+=dye.rgb*dye.w*(.1+.9*night);
      cover=(.5+.42*rim+glint)*(1.-smoothstep(.84,1.,d))*(1.-smoothstep(.75,1.,age));
    }else if(kind<4.5){
      // Puffs: lit as a ball, broken up by drifting noise.
      float a=noise(q*13.+seed*97.+age*4.),b=noise(q*31.-seed*61.);
      float body=1.-smoothstep(.12,1.,d+.55*(a-.5)+.2*(b-.5));
      vec3 n=normalize(right*q.x+up*q.y+toward*(.6+.4*a)+vec3(0.,.25,0.));
      float front=pow(sat(dot(-toward,sunKey)),6.)*(1.-night);
      col*=daylight(n)*(kind==4.?.8:1.);
      col+=dye.rgb*dye.w*night;
      if(kind==2.)col+=front*vec3(.6,.5,.35);
      cover=body*(1.-smoothstep(.25,1.,age))*smoothstep(0.,.08,age)*(kind==2.?.2:kind==3.?.42:.5);
    }else if(kind<6.5){
      // A comic star with a dark outline.
      float a=atan(q.x,q.y),k=abs(fract(a*.795775+.5)-.5)*2.;
      float edge=d*(1.+.95*k)*1.06;
      if(edge>1.)discard;
      col=mix(col*(1.05+.25*q.y),vec3(.24,.1,.02),smoothstep(.76,.84,edge));
      col=mix(col,vec3(1.,.97,.8),(1.-smoothstep(.0,.5,edge))*.6);
      col*=mix(1.,.86,night);
      cover=(1.-smoothstep(.96,1.,edge))*(1.-smoothstep(.7,1.,age));
    }else if(kind<7.5){
      vec3 n=toward;
      float facing=dot(n,normalize(cameraPosition-P));
      n*=sign(facing+.0001);
      col*=daylight(n)*.94+.12;
      col+=pow(abs(facing),14.)*.16+dye.rgb*.16*night;
      cover=1.-smoothstep(.88,1.,age);
    }else if(kind<8.5){
      float cells=noise(q*23.+seed*41.),big=noise(q*9.+seed*17.);
      float edge=d+.34*(big-.5);
      if(edge>1.)discard;
      vec3 n=normalize(right*q.x+up*q.y+toward*sqrt(max(.05,1.-d*d))+vec3(cells-.5,big-.5,cells-.5)*.5);
      col*=daylight(n)*(.78+.3*cells)+.05;
      col+=dye.rgb*dye.w*night;
      cover=(1.-smoothstep(.7,1.,edge))*(1.-smoothstep(.55,1.,age+.25*cells))*.92;
    }else{
      if(d>1.)discard;
      vec3 n=normalize(right*q.x+up*q.y+toward*sqrt(max(0.,1.-d*d)));
      float nv=sqrt(max(.02,1.-d*d));
      float flow=noise(q*6.+seed*51.+t*.4);
      vec3 film=.5+.5*cos((2.+1.4*flow-.6*q.y)/max(.25,nv)*vec3(2.1,2.65,3.2)+vec3(0.,1.4,3.1));
      float rim=pow(d,5.);
      vec3 key=normalize(mix(sunKey,vec3(-.36,.82,.44),night));
      float glint=pow(sat(dot(n,normalize(key+toward))),160.)+.4*pow(sat(dot(-n,normalize(key-toward*1.4))),60.);
      col=skyAt(reflect(-toward,n),1.)*(.5+.5*film)+film*(.24*rim+.05)*dye.rgb+lamps*film*.3*night+glint;
      cover=clamp(.05+.7*rim+glint,0.,.95)*(1.-smoothstep(.93,.98,d))*step(age,.985);
    }
    cover*=info.w;
    if(cover<.004)discard;
    gl_FragColor=vec4(finish(atmosphere(col,distance(cameraPosition,P),P.y)),sat(cover));
    #endif
  }`;

export const particles=world=>{
  const f=()=>new Float32Array(capacity),{field}=world;
  const x=f(),y=f(),z=f(),vx=f(),vy=f(),vz=f(),age=f(),life=f(),size=f();
  const turn=f(),spin=f(),seed=f(),red=f(),green=f(),blue=f(),glow=f(),weight=f();
  const kind=new Uint8Array(capacity),resting=new Uint8Array(capacity);
  const rand=random(90210),sources=[];
  let count=0,cursor=0,lit=null,light=null;
  const lamps={value:new T.Vector3()};
  const colour=[1,1,1];
  const columns=[x,y,z,vx,vy,vz,age,life,size,turn,spin,seed,red,green,blue,glow,weight,kind,resting];
  // The last particle fills the gap left by one that has gone.
  function copy(to,from){for(let i=0;i<columns.length;i++)columns[i][to]=columns[i][from]}
  function read(c,own){
    if(c==null)return own;
    if(typeof c!=='number')return c.length===3?c:own;
    colour[0]=(c>>16&255)/255;colour[1]=(c>>8&255)/255;colour[2]=(c&255)/255;
    return colour;
  }
  // Even directions over the sphere, without a rejection loop.
  function burst(o){
    const k=kinds[o?.kind];
    if(!k||!Number.isFinite(o.x)||!Number.isFinite(o.y)||!Number.isFinite(o.z))return 0;
    let n=Math.min(400,Math.max(0,Math.round(o.count??1)));
    if(world.reduced)n=Math.ceil(n*.4);
    const c=read(o.color,k.color),wide=o.spread??k.spread,big=o.size??k.size,long=o.life??k.life;
    for(let i=0;i<n;i++){
      // A full pool replaces its members in turn.
      const p=count<capacity?count++:cursor++%capacity;
      const h=rand(-1,1),a=rand(0,TAU),r=Math.sqrt(1-h*h),v=wide*Math.sqrt(rand());
      x[p]=o.x+r*Math.cos(a)*big*.4;y[p]=o.y+h*big*.4;z[p]=o.z+r*Math.sin(a)*big*.4;
      vx[p]=(o.vx||0)+r*Math.cos(a)*v;vy[p]=(o.vy||0)+h*v;vz[p]=(o.vz||0)+r*Math.sin(a)*v;
      age[p]=0;life[p]=Math.max(.02,long*rand(.7,1.25));
      size[p]=big*rand(.6,1.3);seed[p]=rand();
      turn[p]=rand(0,TAU);spin[p]=rand(-1,1)*(k.id===7?9:k.id===6?5:.9);
      const tint=c??party[Math.floor(rand(0,party.length-.001))];
      red[p]=tint[0];green[p]=tint[1];blue[p]=tint[2];
      glow[p]=o.glow||0;weight[p]=k.gravity*(o.power??1);
      kind[p]=k.id;resting[p]=0;
    }
    return n;
  }
  function emitter(o){
    if(sources.length>=emitters)sources.shift().live=false;
    const e={rate:20,on:true,live:true,owed:0,...o,stop(){e.live=false}};
    sources.push(e);
    return e;
  }
  function update(dt){
    for(let i=sources.length-1;i>=0;i--){
      const e=sources[i];
      if(!e.live){sources.splice(i,1);continue}
      if(!e.on)continue;
      e.owed=Math.min(80,e.owed+e.rate*dt);
      const n=Math.floor(e.owed);
      if(n>0){e.owed-=n;e.count=n;burst(e)}
    }
    const steps=Math.ceil(dt/.04),h=dt/steps;
    for(let i=0;i<count;i++){
      age[i]+=dt;
      if(age[i]>=life[i]){copy(i,--count);i--;continue}
      const k=byId[kind[i]];
      turn[i]+=spin[i]*dt*(resting[i]?0:1);
      if(resting[i])continue;
      const hold=Math.exp(-k.drag*h);
      for(let s=0;s<steps;s++){
        vy[i]-=gravity*weight[i]*h;
        vx[i]*=hold;vy[i]*=hold;vz[i]*=hold;
        x[i]+=vx[i]*h;y[i]+=vy[i]*h;z[i]+=vz[i]*h;
      }
      if(k.id===7){vx[i]+=Math.sin(turn[i]*1.3)*dt*.5;vz[i]+=Math.cos(turn[i])*dt*.5}
      if(k.id===9){x[i]+=Math.sin(age[i]*2.3+seed[i]*20)*dt*.02;z[i]+=Math.cos(age[i]*1.9+seed[i]*31)*dt*.02}
      if(!k.land||vy[i]>0)continue;
      const floor=field.floor(x[i],z[i]);
      if(y[i]>floor+.001)continue;
      if(k.land===1){copy(i,--count);i--}
      else if(k.land===2){y[i]=floor+.001;vy[i]*=-.42;vx[i]*=.6;vz[i]*=.6}
      else if(floor>0){y[i]=floor+.0025;resting[i]=1;vx[i]=vy[i]=vz[i]=0;if(k.id===7)turn[i]=Math.round(turn[i]/Math.PI)*Math.PI+.12}
      else{copy(i,--count);i--}
    }
  }
  function build(){
    const uniforms={...world.U,lamps},shape=plane();
    const fields={at:4,move:4,look:4,state:4};
    const paint=more=>new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,...more});
    lit=new Swarm(shape,paint({}),fields,capacity,6);
    light=new Swarm(shape,paint({blending:T.AdditiveBlending,defines:{GLOW:1}}),fields,1500,8);
    lit.mesh.name='Particles';light.mesh.name='Sparks';
    world.parent.add(lit.mesh,light.mesh);
  }
  function frame(camera,quality){
    if(!lit){if(!count)return;build()}
    const eye=camera.position,e=camera.matrixWorldInverse.elements,far=[6,10,15][quality];
    const c=world.lights.at(eye.x,eye.y,eye.z);
    lamps.value.set(c[0],c[1],c[2]);
    lit.begin();light.begin();
    for(let i=0;i<count;i++){
      const depth=-(e[2]*x[i]+e[6]*y[i]+e[10]*z[i]+e[14]);
      if(depth<.004||depth>far)continue;
      const k=kind[i],swarm=k===5?light:lit,o=swarm.next();
      if(o<0)continue;
      const d=swarm.data,u=age[i]/life[i],s=byId[k];
      d[o]=x[i];d[o+1]=y[i];d[o+2]=z[i];d[o+3]=size[i]*(1+(s.grow-1)*Math.sqrt(u));
      d[o+4]=vx[i];d[o+5]=vy[i];d[o+6]=vz[i];d[o+7]=k;
      d[o+8]=red[i];d[o+9]=green[i];d[o+10]=blue[i];d[o+11]=glow[i];
      d[o+12]=turn[i];d[o+13]=u;d[o+14]=seed[i];d[o+15]=0;
    }
    lit.end();light.end();
  }
  return {id:'particles',capacity,burst,emitter,update,frame,
    get count(){return count},
    get busy(){return count>0||sources.some(e=>e.on)},
    clear(){count=0;for(const e of sources)e.live=false;sources.length=0},
    leave(){this.clear();if(lit){lit.begin();lit.end();light.begin();light.end()}}};
};
