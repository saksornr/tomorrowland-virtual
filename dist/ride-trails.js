// What vehicles leave behind: rubber on stone, ruts in the sand, dust, smoke
// and spray, and the wake of the jet ski.
import {T,clamp,sin,cos} from './model.js';
import {wake} from './wake.js';
import {recordWake} from './navigation.js';

const {abs,hypot,max}=Math;
const capacity=560,fade=26;
export function trails(world,api){
  const puff={kind:'dust',x:0,y:0,z:0,vx:0,vy:0,vz:0,spread:.1,count:1,size:.02,life:1};
  let mesh=null,next=0,dirty=false,alive=0,foam=null,moored=null,clock=0,squeal=0,splashed=-9;
  const boat={mode:'boat',wash:[],heading:0,speed:0,steer:0,x:0,z:0};
  function ribbon(){
    const g=new T.BufferGeometry(),index=[];
    for(let i=0;i<capacity;i++){const a=i*4;index.push(a,a+1,a+2,a+2,a+1,a+3)}
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(capacity*12),3).setUsage(T.DynamicDrawUsage));
    // Across the tyre, darkness, time of birth and whether it is a rut.
    g.setAttribute('mark',new T.BufferAttribute(new Float32Array(capacity*16),4).setUsage(T.DynamicDrawUsage));
    g.setIndex(index);
    const mesh=new T.Mesh(g,new T.ShaderMaterial({
      uniforms:{now:{value:0},night:world.U.night},transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
      vertexShader:'attribute vec4 mark;varying vec4 at;void main(){at=mark;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform float now,night;varying vec4 at;
        void main(){
          float age=(now-at.z)/${fade}.;
          float edge=1.-smoothstep(.72,1.,abs(at.x));
          float grooves=.72+.28*smoothstep(.1,.24,abs(abs(at.x)-.42));
          float a=at.y*edge*grooves*(1.-smoothstep(.45,1.,age));
          if(a<.004)discard;
          vec3 rubber=vec3(.012,.012,.016),rut=mix(vec3(.17,.12,.07),vec3(.03,.03,.05),night);
          #ifdef GPU
            a=a*(2.-a);
          #endif
          gl_FragColor=vec4(mix(rubber,rut,at.w),a);
        }`
    }));
    mesh.frustumCulled=false;mesh.renderOrder=1;mesh.visible=false;
    return mesh;
  }
  let last=new WeakMap();
  // One strip per wheel, extended every hand's breadth.
  function draw(v,k,x,y,z,width,strength,rut){
    let tracks=last.get(v);
    if(!tracks)last.set(v,tracks=v.wheels.map(()=>({on:false,x:0,y:0,z:0,cx:0,cz:0,s:0})));
    const o=tracks[k];
    if(strength<.03){o.on=false;return}
    if(!o.on){Object.assign(o,{on:true,x,y,z,s:0,cx:0,cz:0});return}
    const dx=x-o.x,dz=z-o.z,d=hypot(dx,dz);
    if(d<.026)return;
    if(d>.3||abs(y-o.y)>.12){Object.assign(o,{x,y,z,s:0,cx:0,cz:0});return}
    const cx=-dz/d*width,cz=dx/d*width;
    if(!o.cx&&!o.cz){o.cx=cx;o.cz=cz}
    mesh??=ribbon();
    if(!mesh.parent)world.parent.add(mesh);
    const {position,mark}=mesh.geometry.attributes,i=next*4;
    position.setXYZ(i,o.x-o.cx,o.y+.0035,o.z-o.cz);position.setXYZ(i+1,o.x+o.cx,o.y+.0035,o.z+o.cz);
    position.setXYZ(i+2,x-cx,y+.0035,z-cz);position.setXYZ(i+3,x+cx,y+.0035,z+cz);
    for(let j=0;j<4;j++)mark.setXYZW(i+j,j&1?1:-1,j<2?o.s:strength,clock,rut);
    next=(next+1)%capacity;dirty=true;alive=clock;
    Object.assign(o,{x,y,z,cx,cz,s:strength});
  }
  function burst(kind,x,y,z,vx,vy,vz,spread,count,size,life){
    const f=world.byId.particles?.burst;
    if(!f)return;
    puff.kind=kind;puff.x=x;puff.y=y;puff.z=z;puff.vx=vx;puff.vy=vy;puff.vz=vz;
    puff.spread=spread;puff.count=count;puff.size=size;puff.life=life;
    f(puff);
  }
  const spot={x:0,z:0};
  function roll(v,dt){
    const pace=hypot(v.vx,v.vz),soft=v.surface>1,sand=v.surface===3;
    if(!v.air&&!v.spec.hover&&(v.skid>.12||sand||last.has(v)))for(const [k,w] of v.wheels.entries()){
      v.aside(w.right,w.ahead,spot);
      const s=w.contact?max(clamp((w.slip-.14)*1.9)*(soft?.5:.82),sand&&pace>.1?.3:0):0;
      draw(v,k,spot.x,w.floor,spot.z,v.spec.radius*(v.spec.wheels===2?.2:.34),s,soft?1:0);
    }
    if(v.skid>.34&&!v.air&&pace>.3&&v.rider==='visitor'&&clock-squeal>.35){
      squeal=clock;
      world.emit('skid',{x:v.x,y:v.y,z:v.z,speed:pace,amount:clamp(v.skid),surface:v.surface,vehicle:v});
    }
    v.puff=(v.puff||0)-dt;
    if(v.puff>0||v.air)return;
    const smoke=v.skid>.3&&!soft,dust=soft&&(pace>.42||v.skid>.2);
    if((smoke||dust)&&!v.spec.hover){
      v.puff=dust?.055:.045;
      const side=v.wheels.length>2?(v.flick=-(v.flick||1)):0;
      v.aside(side*v.spec.track*.5,-v.spec.base*.55,spot);
      const k=clamp(pace*.7+v.skid*.6,.25,1);
      if(dust)burst('dust',spot.x,v.y+.012,spot.z,v.vx*.16,.05*k,v.vz*.16,.09,sand?2:1,.014+.018*k,sand?1.1:.7);
      else burst('smoke',spot.x,v.y+.012,spot.z,v.vx*.1,.04,v.vz*.1,.06,1,.014+.012*k,.9);
    }else if(v.def.exhaust&&v.rider&&v.throttle>.1&&pace<.9){
      v.puff=.12;
      const [x,y,z]=v.def.exhaust;
      v.aside(x,-z,spot);
      burst('smoke',spot.x,v.y+y,spot.z,v.vx*.5+sin(v.heading)*.12,.04,v.vz*.5+cos(v.heading)*.12,.02,1,.006,.5);
    }else if(v.spec.hover&&pace>.3){
      v.puff=.07;
      burst(soft?'dust':'mist',v.x,v.y+.004,v.z,-v.vx*.05,.01,-v.vz*.05,.09,1,.012,.5);
    }
  }
  function sail(v,dt){
    const pace=hypot(v.vx,v.vz);
    v.puff=(v.puff||0)-dt;
    if(!v.wet||v.puff>0||pace<.5)return;
    v.puff=world.reduced?.12:.032;
    const k=clamp(pace/v.spec.top),side=(v.flick=-(v.flick||1));
    // The jet throws a tail, the chines throw sheets to the outside of a turn.
    v.aside(0,-.2,spot);
    burst('splash',spot.x,v.y+.006,spot.z,v.vx*.35,.2+.3*k,v.vz*.35,.09+.07*k,1+2*k,.0045,.5+.25*k);
    // Positive roll leans left, so the right side throws the higher sheet.
    const out=clamp(.4+side*clamp(v.roll*2.2,-1,1),0,1.4);
    v.aside(side*.055,-.02,spot);
    const c=cos(v.heading)*side,s=-sin(v.heading)*side;
    burst('splash',spot.x,v.y+.004,spot.z,v.vx*.55+c*.3*k*out,.13*k*out+.05,v.vz*.55+s*.3*k*out,.06,out>.5?2:1,.004,.42);
    if(pace>1.6&&side>0)burst('mist',spot.x,v.y+.02,spot.z,v.vx*.4,.06,v.vz*.4,.06,1,.018,.6);
  }
  return {
    get busy(){return clock-alive<fade||boat.wash.length>0},
    crash(v){
      burst('spark',v.impactX||v.x,v.y+.03,v.impactZ||v.z,-v.vx*.2,.18,-v.vz*.2,.35,v.spec.sea?0:7,.0028,.5);
      burst(v.spec.sea?'splash':'dust',v.impactX||v.x,v.y+.02,v.impactZ||v.z,0,.12,0,.2,6,v.spec.sea?.005:.022,.7);
    },
    land(v,force){
      const n=Math.round(clamp(force*.8,.3,1.2)*10);
      if(v.spec.sea){
        burst('splash',v.x,v.y,v.z,v.vx*.4,.42*clamp(force),v.vz*.4,.36,n*4,.0055,.8);
        burst('foam',v.x,v.y,v.z,v.vx*.2,.1,v.vz*.2,.22,n,.012,1.2);
        if(clock-splashed>.3){
          splashed=clock;
          world.emit('splash',{x:v.x,y:v.y,z:v.z,speed:force,vehicle:v});
        }
      }else for(const w of v.wheels){
        v.aside(w.right,w.ahead,spot);
        burst(v.surface>1?'dust':'smoke',spot.x,w.floor+.008,spot.z,v.vx*.2,.05,v.vz*.2,.16,Math.ceil(n/3),.02,.8);
      }
    },
    update(dt){
      clock+=dt;
      let ski=null;
      for(const v of api.list()){
        if(v.asleep||v.ghost||world.distance(v)>8)continue;
        if(v.spec.sea){sail(v,dt);if(v.rider&&(!ski||v.rider==='visitor'))ski=v}
        else roll(v,dt);
      }
      if(ski||boat.wash.length){
        if(ski)Object.assign(boat,{x:ski.x,z:ski.z,heading:ski.heading,speed:ski.wet?max(0,ski.speed):0,steer:ski.steer});
        else boat.speed*=Math.exp(-3*dt);
        recordWake(boat,dt);
      }
      moored=ski;
    },
    frame(){
      const {U,parent}=world;
      if(mesh){
        mesh.visible=clock-alive<fade;
        mesh.material.uniforms.now.value=clock;
        if(dirty){
          mesh.geometry.attributes.position.needsUpdate=mesh.geometry.attributes.mark.needsUpdate=true;
          dirty=false;
        }
      }
      if(moored||boat.wash.length){
        if(!foam){
          const group=new T.Group(),root=new T.Group();
          root.add(group);
          foam={root,group,draw:wake(root,group,U)};
        }
        if(!foam.root.parent)parent.add(foam.root);
        foam.group.position.set(boat.x,moored?moored.y:0,boat.z);
        foam.group.rotation.set(moored?.pitch||0,boat.heading,moored?.roll||0,'YXZ');
        foam.draw(boat);
      }else if(foam&&foam.group.visible){boat.mode='idle';foam.draw(boat);boat.mode='boat'}
      const ride=api.current;
      if(ride?.spec.sea)U.launch.value.set(ride.x,ride.z,ride.heading,ride.wet?.021+max(0,ride.speed):.021);
    },
    clear(){
      boat.wash.length=0;boat.speed=0;moored=null;
      if(mesh){
        mesh.removeFromParent();mesh.visible=false;alive=-fade;
        mesh.geometry.attributes.mark.array.fill(0);
        last=new WeakMap();
      }
      if(foam){foam.root.removeFromParent();boat.mode='idle';foam.draw(boat);boat.mode='boat'}
    }
  };
}
