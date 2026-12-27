// Motion at the throwing line. The game scores the input immediately.
// Contact, follow-through and the puck can finish after the last press.
import {T,PI,clamp,mix,sin,cos} from './model.js';
import {metre,model} from './props.js';
import {stature} from './gait.js';
import {reach} from './soak-hold.js';
import {waters} from './arsenal.js';

const g=9.81*metre,point=new T.Vector3(),fingers=new T.Vector3(),palm=new T.Vector3();
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const rigs=new WeakMap();

// Extend the stand's indexed mesh once when the game is first played.
// The moving pieces occupy the tail of its buffers. Both renderers can
// update that small range without another draw or changing shared props.
function apparatus(mesh,id,count){
  if(rigs.has(mesh))return rigs.get(mesh);
  const fixed=mesh.geometry,piece=model(id).geometry,all=new T.BufferGeometry();
  const start=fixed.attributes.position.count,n=piece.attributes.position.count;
  const head=fixed.index.count,stride=piece.index.count;
  const indices=new Uint32Array(head+stride*count);
  indices.set(fixed.index.array);
  for(let i=0;i<count;i++)for(let k=0;k<stride;k++)indices[head+i*stride+k]=piece.index.array[k]+start+i*n;
  all.setIndex(new T.BufferAttribute(indices,1));
  for(const [key,a] of Object.entries(fixed.attributes)){
    const b=piece.attributes[key],values=new a.array.constructor((start+n*count)*a.itemSize);
    values.set(a.array);
    for(let i=0;i<count;i++)values.set(b.array,(start+n*i)*a.itemSize);
    const attr=new T.BufferAttribute(values,a.itemSize,a.normalized);
    if(key==='position'||key==='normal')attr.setUsage(T.DynamicDrawUsage);
    all.setAttribute(key,attr);
  }
  all.boundingSphere=fixed.boundingSphere.clone();
  all.boundingSphere.radius+=.75;
  let shown=0;
  const rig={
    put(x,y,z,angle,yaw=0){
      const c=cos(angle),s=sin(angle),cy=cos(yaw),sy=sin(yaw),offset=(start+shown++*n)*3;
      for(const key of ['position','normal']){
        const a=piece.attributes[key].array,b=all.attributes[key].array;
        const X=key==='position'?x:0,Y=key==='position'?y:0,Z=key==='position'?z:0;
        for(let k=0,j=offset;k<a.length;k+=3,j+=3){
          const dz=s*a[k+1]+c*a[k+2];
          b[j]=X+cy*a[k]+sy*dz;b[j+1]=Y+c*a[k+1]-s*a[k+2];b[j+2]=Z+cy*dz-sy*a[k];
        }
      }
    },
    show(){
      if(shown)for(const a of [all.attributes.position,all.attributes.normal]){
        a.clearUpdateRanges();a.addUpdateRange(start*3,shown*n*3);a.needsUpdate=true;
      }
      all.setDrawRange(0,head+shown*stride);
      mesh.geometry=shown?all:fixed;
      shown=0;
    },
    reset(){mesh.geometry=fixed;shown=0}
  };
  rigs.set(mesh,rig);
  return rig;
}

// A short burst from the gallery blaster. The stall supplies
// this toy when the player has no water. It never enters their inventory.
export const jetTime=.28;
export function galleryLine(world,def,stand){
  const body=world.journey,rig=apparatus(stand,'blaster',1),material=stand.material;
  stand.material=world.material;
  const sn=sin(def.angle),cs=cos(def.angle),up=body.y-stand.position.y;
  // The nearest walkable cell can be a few centimetres off the mark.
  const across=(body.x-def.x)*cs-(body.z-def.z)*sn;
  const forward=(body.x-def.x)*sn+(body.z-def.z)*cs;
  const barrel=new T.Vector3(across+.018,up+.174,forward-.067);
  const grip=new T.Vector3(),axis=new T.Euler(0,0,0,'YXZ');
  const jets=[],duration=.146;
  function aim(x){
    const z=-.55*metre;
    const yaw=Math.atan2(barrel.x-x,barrel.z-z);
    const pitch=Math.atan2(.168-barrel.y+.5*g*jetTime**2,Math.hypot(barrel.x-x,barrel.z-z));
    axis.set(pitch,yaw,0,'YXZ');
  }
  function at(x,y,z){
    return grip.set(x*metre,y*metre,z*metre).applyEuler(axis).add(barrel);
  }
  function shoot(x,y){
    aim(x);
    const p=at(0,0,-.34);
    const from=new T.Vector3(def.x+cs*p.x+sn*p.z,stand.position.y+p.y,def.z-sn*p.x+cs*p.z);
    const to=new T.Vector3(def.x+cs*x-sn*.55*metre,y,def.z-sn*x-cs*.55*metre);
    jets.push({age:0,from,to});
    world.emit('spray',{x:from.x,y:from.y,z:from.z,weapon:'pistol',on:true});
  }
  function update(dt){
    for(const jet of jets)jet.age+=dt;
    while(jets.length&&jets[0].age>=jetTime+duration)jets.shift();
    rig.put(barrel.x,barrel.y,barrel.z,axis.x,axis.y);
    rig.show();
  }
  function pose(matrices){
    const p=at(0,-.067,.1);
    p.x-=across;p.y-=up;p.z-=forward;p.multiplyScalar(1/stature);
    fingers.set(0,-.24,-.97).applyEuler(axis);palm.set(-1,0,0).applyEuler(axis);
    reach(matrices,1,p,fingers,palm,1);
  }
  function spray(view){
    for(const {age,from,to} of jets){
      const a=clamp((age-duration)/jetTime),b=clamp(age/jetTime);
      // Clip both ends of the parabola to the water still in flight.
      const lift=.5*g*jetTime**2;
      const y=mix(from.y,to.y,a)+lift*a*(1-a),ty=mix(from.y,to.y,b)+lift*b*(1-b);
      view.strand(mix(from.x,to.x,a),y,mix(from.z,to.z,a),mix(from.x,to.x,b),ty,mix(from.z,to.z,b),
        .0039,waters.plain,(lift*(b-a)**2+.72*(ty-y))*.25);
    }
  }
  aim(0);
  return {shoot,update,pose,spray,curl(v){v.y=.89},reset(){stand.material=material;rig.reset()}};
}

export const canImpact=.39;
const windup=.115,contact=.15;
const hand=new T.Vector3(),local=new T.Vector3();
const rim=3.05*metre,ballRadius=.12*metre;
const puckTop=(6.2-.06)*metre;
export function throwingLine(world,def,stand,puck){
  const body=world.journey;
  const hoop=def.id==='hoops',bell=def.id==='bell';
  const rig=apparatus(stand,bell?'mallet':hoop?'ball':'baseball',bell?1:3);
  // The held ball shares the stand's draw. Keep it out of the cutaway
  // shader while playing at the line, and restore it on every exit.
  const material=stand.material;
  stand.material=world.material;
  const origin=stand.position,s=sin(def.angle),c=cos(def.angle);
  const sound=kind=>world.emit('carnival',{kind,x:def.x,z:def.z});
  const right=(body.x-origin.x)*c-(body.z-origin.z)*s;
  const up=body.y-origin.y,forward=(body.x-origin.x)*s+(body.z-origin.z)*c;
  const line=new T.Vector3(right,up,forward),grip=new T.Vector3();
  let age=10,power=0,ready=true;
  const flights=[];
  function handle(t){
    // The mallet pivots through the grip. Its rounded face meets the pad.
    const hit=ease(t/contact)*(1-ease((t-contact-.035)/.42));
    const pitch=mix(-.15,-2.44,hit);
    hand.set(.026*(1-hit),mix(.173,.11,hit),mix(forward-.055,.09,hit));
    grip.copy(hand).sub(line).multiplyScalar(1/stature);
    return pitch;
  }
  function wind(t){
    const extension=ease(t/windup)*(1-ease((t-windup)/.38));
    if(hoop)grip.set(.047+.04*extension,.78+.217*extension,-.229-.03*extension);
    else grip.set(.198-.05*extension,.842+.07*extension,-.114-.201*extension);
    return hand.copy(grip).multiplyScalar(stature).add(line);
  }
  function shoot(powerIn,target){
    age=0;power=powerIn;
    if(bell)return;
    const from=wind(windup).clone();
    const time=hoop?.94:canImpact-windup;
    const good=hoop?power>.42:!!target;
    if(hoop)point.set(good?0:.014,good?rim:rim+.014,good?.2*metre:.2*metre+.024);
    else if(target)point.set(target.x-origin.x,target.y-origin.y+.012,target.z-origin.z+.013);
    else point.set(.098,.148,-.05);
    // A second key press can start a new throw while the first rebounds.
    if(flights.length>=2)flights.shift();
    flights.push({from,to:point.clone(),good,time,t:-windup});
  }
  function fly(a){
    const {from,to,time,good,t}=a;
    if(t<0)return;
    const k=Math.min(1,t/time);
    local.lerpVectors(from,to,k);
    local.y+=.5*g*time*time*k*(1-k);
    if(t>time){
      const after=t-time;
      const vy=(to.y-from.y)/time-.5*g*time;
      const exit=hoop?(good?vy:.21):.047;
      local.x+=after*(good?.029:.16);
      local.z+=after*(hoop?(good?-.022:.29):.131);
      local.y+=after*(exit-.5*g*after);
      if(!hoop&&local.y<.127)return;
      if(local.y<ballRadius){
        const speed=Math.sqrt(exit*exit+2*g*(to.y-ballRadius));
        const bounce=after-(exit+speed)/g;
        local.y=ballRadius+bounce*(.58*speed-.5*g*bounce);
        if(local.y<ballRadius)return;
      }
    }
    rig.put(local.x,local.y,local.z,-t*(hoop?8:17));
  }
  function update(dt){
    const before=age;
    age+=dt;
    if(bell){
      const angle=handle(age);
      const h=.54*metre;
      if(ready||age<.62)rig.put(hand.x,hand.y+h*cos(angle),hand.z+h*sin(angle),angle);
      // Spring return. A ringing strike reaches the clapper even on
      // the last try, and falls back to the foot of the guide.
      const t=Math.max(0,age-contact),height=(puckTop-.4*metre)*clamp(power/.95);
      const peak=Math.max(.001,Math.sqrt(height/2.6));
      if(before<contact&&age>=contact)sound('strike');
      if(power>=.95&&before<contact+peak&&age>=contact+peak)sound('brass');
      const k=t/peak;
      puck.position.y=puck.userData.baseY+height*Math.max(0,k*(2-k));
    }else{
      for(const a of flights){
        const t=a.t;
        a.t+=dt;
        if(t<0&&a.t>=0)sound('throw');
        if(t<a.time&&a.t>=a.time)sound(hoop?(a.good?'net':'rim'):a.good?'tin':'miss');
        fly(a);
      }
      while(flights.length&&flights[0].t>flights[0].time+(hoop?1.32:.32))flights.shift();
      if(ready&&(age<windup||age>.54)){
        const p=wind(age);
        rig.put(p.x,p.y,p.z,0);
      }
    }
    rig.show();
  }
  function pose(matrices){
    if(!ready&&age>.56)return;
    if(bell){
      const pitch=handle(age);
      fingers.set(0,0,-1);palm.set(-1,0,0);
      for(const i of [1,0]){
        point.copy(grip).addScaledVector(local.set(0,cos(pitch),sin(pitch)),i?.014:-.054);
        point.x+=i?.016:-.016;
        palm.x=i?-1:1;
        reach(matrices,i,point,fingers,palm,1);
      }
    }else{
      wind(age);
      const released=ease((age-windup)/.12)*(1-ease((age-.28)/.23));
      fingers.set(0,hoop?.58:.14,-1);palm.set(-.35,1,-.16);
      point.copy(grip);point.y-=hoop?.053:.028;point.z-=released*.072;
      reach(matrices,1,point,fingers,palm,1);
      if(hoop){
        point.copy(grip);point.x-=.057;point.y-=.013;
        reach(matrices,0,point,fingers,palm.set(1,.12,0),1-.76*released);
      }
    }
  }
  function curl(v){
    if(!ready&&age>.56)return;
    if(bell)v.set(.91,.91);
    else{
      const release=ease((age-.073)/.08)*(1-ease((age-.38)/.17));
      v.y=mix(hoop?.33:.64,.08,release);
      if(hoop)v.x=mix(.29,.07,release);
    }
  }
  return {shoot,update,pose,curl,finish(){ready=false},reset(){
    stand.material=material;
    rig.reset();
    if(bell)puck.position.y=puck.userData.baseY;
  }};
}
