// What a vehicle looks like: shared models, its own livery and lamplight,
// moving wheels, suspension and bars, and a single mesh for the distance.
import {T,PI,clamp,sin,cos,Batch,paint,lit} from './model.js';
import {glints,lightField} from './lighting.js';
import {contactShade} from './puppet.js';
import {metre,model,plate,livery,dressed} from './garage.js';
import {cluster} from './cache.js';

const V=(...v)=>new T.Vector3(...v);
const normal=V(),Q=new T.Quaternion(),E=new T.Euler(0,0,0,'YXZ'),R=new T.Matrix4();

// One geometry with everything in place, for vehicles further away.
function whole(m,spec){
  const parts=[[m.body,m.far,new T.Matrix4()]];
  if(m.wheel){
    const index=cluster(m.wheel,72).index;
    for(const w of wheelsOf(spec))parts.push([m.wheel,index,
      new T.Matrix4().makeRotationY(w.right<0?PI:0).setPosition(w.right,spec.radius,-w.ahead)]);
  }
  if(m.steering)parts.push([m.steering,cluster(m.steering,72).index,new T.Matrix4().makeRotationX(m.def.tilt).setPosition(...m.def.at)]);
  const picks=parts.map(([g,index])=>{
    const old=[],map=new Map(),list=index.array;
    const n=Math.min(list.length,g.drawRange.count<Infinity?g.drawRange.count:list.length);
    const out=new Uint32Array(n);
    for(let i=0;i<n;i++){
      let k=map.get(list[i]);
      if(k===undefined){map.set(list[i],k=old.length);old.push(list[i])}
      out[i]=k;
    }
    return {old,out};
  });
  const count=picks.reduce((n,p)=>n+p.old.length,0),indices=picks.reduce((n,p)=>n+p.out.length,0);
  const geometry=new T.BufferGeometry(),index=new Uint32Array(indices);
  for(const [name,a] of Object.entries(m.body.attributes)){
    const size=a.itemSize,out=new T.BufferAttribute(new a.array.constructor(count*size),size,a.normalized);
    let n=0;
    for(const [i,[g,,matrix]] of parts.entries()){
      const from=g.attributes[name];
      for(const k of picks[i].old){
        if(name==='position'||name==='normal'){
          normal.fromBufferAttribute(from,k);
          if(name==='position')normal.applyMatrix4(matrix);
          else normal.applyMatrix4(R.extractRotation(matrix)).normalize();
          out.setXYZ(n++,normal.x,normal.y,normal.z);
        }else{
          for(let j=0;j<size;j++)out.array[n*size+j]=from.array[k*size+j];
          n++;
        }
      }
    }
    geometry.setAttribute(name,out);
  }
  let n=0,base=0;
  for(const p of picks){for(const k of p.out)index[n++]=k+base;base+=p.old.length}
  geometry.setIndex(new T.BufferAttribute(index,1));
  geometry.computeBoundingSphere();
  return geometry;
}
const wheelsOf=spec=>Array.from({length:spec.wheels},(_,i)=>({
  right:spec.wheels===2?0:(i%2?1:-1)*spec.track/2,ahead:(spec.wheels===2?!i:i<2)?spec.base/2:-spec.base/2}));

// The amber lamp on the roof of a crew vehicle.
let beacon=null;
function beaconModel(){
  if(!beacon){
    const b=new Batch(900),p=b.root.scale(metre);
    p.cyl(paint(0x1a1d23,30),0,.015,0,.075,.085,.03,18);
    p.cyl(lit(0xffa22a,1.35),0,.07,0,.05,.058,.08,18);
    p.orb(lit(0xffa22a,1.35),0,.11,0,.05,.028,.05,14);
    lightField([]).illuminate(b.finish());
    beacon=b.geometry;
  }
  return beacon;
}
const glow=(list,U)=>{
  const mesh=glints(list,U);
  return {geometry:mesh.geometry,material:mesh.material};
};
const points=g=>{
  const mesh=new T.Points(g.geometry,g.material);
  mesh.frustumCulled=false;mesh.renderOrder=8;
  return mesh;
};
function shared(kind,world,spec){
  const m=model(kind);
  if(m.whole)return m;
  m.whole=whole(m,spec);
  m.wholePigments=new Map();
  const {U}=world;
  // Tail lamps burn brighter while braking, so repeat the red ones.
  const tail=m.flashes.filter(f=>f[2]>0&&f[3]>f[4]*2.2).map(f=>[...f.slice(0,6),f[6]*1.9,f[7]*1.8,0]);
  m.glow=m.flashes.length?glow(m.flashes,U):null;
  m.barGlow=m.steerFlashes.length?glow(m.steerFlashes,U):null;
  m.brakes=tail.length?glow(tail,U):null;
  m.alarm=glow([[0,.012,0,1,.5,.08,.13,1,0]],U);
  return m;
}
const plates=new Map();
function plateOf(text,world){
  if(!plates.has(text)){
    const b=plate(text);
    world.lights.illuminate(b.finish());
    plates.set(text,b.geometry);
  }
  return plates.get(text);
}

// Light on the ground ahead. The sheet follows steps and slopes.
const poolX=6,poolZ=9;
let poolMaterial=null;
function lampPool(U){
  poolMaterial??=new T.ShaderMaterial({
    uniforms:{night:U.night,strength:{value:.34}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,
    vertexShader:'attribute vec2 beam;varying vec2 at;void main(){at=beam;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float night,strength;varying vec2 at;
      void main(){
        float x=abs(at.x),d=at.y;
        float cone=1.-smoothstep(.25,1.,x);
        float hot=exp(-pow((x-.3)*3.4,2.)-pow((d-.3)*4.2,2.));
        float reach=smoothstep(0.,.13,d)*pow(1.-d,1.7);
        gl_FragColor=vec4(vec3(1.,.86,.62)*(cone*reach*.62+hot*.5*cone)*night*strength,1.);
      }`
  });
  const g=new T.BufferGeometry(),beam=[],index=[];
  for(let j=0;j<=poolZ;j++)for(let i=0;i<=poolX;i++)beam.push(i/poolX*2-1,j/poolZ);
  for(let j=0;j<poolZ;j++)for(let i=0;i<poolX;i++){
    const a=j*(poolX+1)+i,b=a+poolX+1;
    index.push(a,a+1,b,b,a+1,b+1);
  }
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(beam.length/2*3),3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('beam',new T.BufferAttribute(new Float32Array(beam),2));
  g.setIndex(index);
  const mesh=new T.Mesh(g,poolMaterial);
  mesh.frustumCulled=false;mesh.renderOrder=2;
  return mesh;
}
function layPool(mesh,v){
  const {position,beam}=mesh.geometry.attributes,s=sin(v.heading),c=cos(v.heading);
  const nose=v.spec.half[1],reach=1.15;
  for(let i=0;i<beam.count;i++){
    const d=beam.getY(i),w=.07+d*.42,a=nose+.03+d*reach,r=beam.getX(i)*w;
    const x=v.x+c*r-s*a,z=v.z-s*r-c*a;
    const h=v.field.floor(x,z);
    // Fade where the ground falls away: tuck the sheet under the floor.
    position.setXYZ(i,x,h&&Math.abs(h-v.y)<.5?h+v.incline(x,z)+.004:v.y-.3,z);
  }
  position.needsUpdate=true;
}

const cube=new Float32Array(18);
export class Bodywork{
  constructor(world,v){
    this.world=world;this.v=v;
    this.m=shared(v.kind,world,v.spec);
    this.root=new T.Group();
    this.level=-1;
    this.near=this.far=this.pool=null;
    this.shade=v.def.shade?contactShade(...v.def.shade,.7):null;
    this.lit=[NaN,NaN];this.stale=true;
  }
  build(level){
    const {m,v,world}=this,{material}=world,def=m.def;
    const own=(geometry,store,index)=>{
      const spill=new T.BufferAttribute(geometry.attributes.spill.array.slice(),3,true);
      spill.setUsage(T.DynamicDrawUsage);
      const g=dressed(geometry,livery(geometry,store,v.colors),index,spill);
      const mesh=new T.Mesh(g,material);
      mesh.userData={shape:geometry,store};
      return mesh;
    };
    if(level===1){
      this.far=own(m.whole,m.wholePigments);
      this.root.add(this.far);
      return;
    }
    const near=this.near=new T.Group();
    this.body=own(m.body,m.pigments);
    near.add(this.body);
    this.wheels=[];this.arms=[];
    if(m.wheel){
      const first=own(m.wheel,m.wheelPigments??=new Map());
      this.tyre=first;
      for(const w of v.wheels){
        const mesh=this.wheels.length?new T.Mesh(first.geometry,material):first;
        mesh.rotation.order='YXZ';
        near.add(mesh);this.wheels.push(mesh);
        if(m.arm){
          const arm=new T.Mesh(m.arm,material);
          arm.rotation.order='YXZ';arm.position.set(Math.sign(w.right)*def.armAt[0]*metre,def.armAt[1]*metre,-w.ahead);
          near.add(arm);this.arms.push(arm);
        }
      }
    }
    if(m.steering){
      this.bars=own(m.steering,m.steerPigments);
      this.bars.position.set(...def.at);
      near.add(this.bars);
      if(m.barGlow)this.bars.add(this.barGlow=points(m.barGlow));
    }
    if(m.glow)near.add(this.glow=points(m.glow));
    if(m.brakes)near.add(this.brakes=points(m.brakes));
    this.plates=def.plates.map(([x,y,z,yaw])=>{
      const mesh=new T.Mesh(plateOf(v.plate,world),material);
      mesh.position.set(x,y,z);mesh.rotation.y=yaw;
      near.add(mesh);
      return mesh;
    });
    if(def.beacon){
      this.beacon=new T.Mesh(beaconModel(),material);
      this.beacon.position.set(...def.beacon);
      this.alarm=points(m.alarm);
      this.beacon.add(this.alarm);near.add(this.beacon);
    }
    this.root.add(near);
    this.identify();
  }
  identify(){
    for(const mesh of this.plates||[])mesh.geometry=plateOf(this.v.plate,this.world);
    if(this.beacon)this.beacon.visible=this.v.crew;
  }
  // Parts share their buffers with every vehicle of the kind, so a body is
  // handed on instead of being destroyed.
  adopt(v){
    this.v=v;
    this.paint();this.identify();
    this.stale=true;
    return this;
  }
  // A new livery swaps two colours in each part.
  paint(){
    for(const mesh of [this.body,this.far,this.bars,this.tyre])if(mesh){
      const {shape,store}=mesh.userData;
      mesh.geometry.setAttribute('pigment',livery(shape,store,this.v.colors));
    }
  }
  hide(){
    if(this.level<0)return;
    this.level=-1;
    this.root.visible=false;
    if(this.shade)this.shade.visible=false;
    if(this.pool)this.pool.visible=false;
  }
  detach(){
    this.hide();
    this.root.removeFromParent();
    this.shade?.removeFromParent();
    this.pool?.removeFromParent();
  }
  // level 0 has every part, 1 is a single mesh.
  show(level,quality){
    const {v,root}=this;
    if(!root.parent){
      const {parent}=this.world;
      if(this.shade)parent.add(this.shade);
      parent.add(root);
      if(this.pool)parent.add(this.pool);
    }
    if(this.level!==level){
      if(level?!this.far:!this.near){this.build(level);this.stale=true}
      if(this.near)this.near.visible=!level;
      if(this.far)this.far.visible=!!level;
      root.visible=true;
      this.level=level;
    }
    v.orientation(root.quaternion);
    root.position.set(v.x,v.y+v.hover,v.z);
    if(!level)this.move();
    this.ground(quality);
  }
  move(){
    const {v,m}=this,{spec}=v,def=m.def;
    for(const [i,w] of v.wheels.entries()){
      const mesh=this.wheels[i];
      if(!mesh)break;
      const left=w.right<0,rise=spec.radius+(spec.wheels===2?0:w.drop);
      mesh.position.set(w.right,rise,-w.ahead);
      mesh.rotation.set(left?w.turn:-w.turn,(left?PI:0)+(w.front?v.steer:0),0);
      const arm=this.arms[i];
      if(arm){
        const dy=rise-arm.position.y;
        arm.rotation.set(0,left?PI:0,Math.atan2(dy,Math.abs(w.right-arm.position.x)));
      }
    }
    if(this.bars){
      const a=v.steer*def.ratio;
      this.bars.quaternion.setFromEuler(E.set(def.tilt,0,0,'YXZ'));
      this.bars.quaternion.multiply(Q.setFromEuler(E.set(0,def.round?0:a,def.round?a:0,'YXZ')));
    }
    const on=v.lights;
    if(this.glow)this.glow.visible=on;
    if(this.barGlow)this.barGlow.visible=on;
    if(this.brakes)this.brakes.visible=on&&v.braking;
    if(this.alarm)this.alarm.visible=v.alarm&&(v.world.time*2.6+v.id*.37)%1<.42;
  }
  ground(quality){
    const {v,shade,world}=this;
    if(shade){
      const h=v.spec.wheels===2||!v.air?v.y:world.field.floor(v.x,v.z);
      const height=Math.max(0,v.y+v.hover-(v.air?h:v.y));
      shade.visible=h>0&&height<.42;
      if(shade.visible){
        const lean=v.air?0:1;
        shade.position.set(v.x,h+.0035,v.z);
        shade.quaternion.setFromEuler(E.set(v.slope*lean,v.heading,v.bank*lean,'YXZ'));
        shade.material.uniforms.strength.value=.72*clamp(1-height*2.6);
      }
    }
    const lamps=!this.level&&v.lights&&v.def.lamps.length&&!v.spec.sea&&world.U.night.value>.12;
    if(lamps&&!this.pool){
      this.pool=lampPool(world.U);
      world.parent.add(this.pool);
    }
    if(this.pool){
      this.pool.visible=!!lamps;
      if(lamps)layPool(this.pool,v);
    }
  }
  // Festival lights around the vehicle fall on its paint. The six sides of a
  // cube are enough. Call this for one vehicle at a time.
  get dark(){return this.level>=0&&(this.stale||Math.hypot(this.v.x-this.lit[0],this.v.z-this.lit[1])>(this.level?.6:.14))}
  relight(){
    const {v,world}=this,{lights}=world,y=v.y+.1;
    this.lit[0]=v.x;this.lit[1]=v.z;this.stale=false;
    let mean=[0,0,0];
    for(let i=0;i<6;i++){
      const side=i%2?-1:1,a=i>>1;
      const c=lights.at(v.x,y,v.z,a===0?side:0,a===1?side:0,a===2?side:0);
      for(let k=0;k<3;k++){cube[i*3+k]=c[k]*118;mean[k]+=c[k]*118/6}
    }
    const s=sin(v.heading),c=cos(v.heading);
    for(const mesh of [this.level?this.far:this.body]){
      const {shape}=mesh.userData,{spill,normal:N}=mesh.geometry.attributes;
      const base=shape.attributes.spill.array,out=spill.array,n=N.array,f=N.normalized?1/127:1;
      for(let i=0;i<out.length;i+=3){
        const a=n[i]*f,q=n[i+2]*f,x=c*a+s*q,z=c*q-s*a,h=n[i+1]*f;
        const A=(x<0?1:0)*3,B=(h<0?3:2)*3,C=(z<0?5:4)*3,p=x*x,r=h*h,t=z*z;
        for(let k=0;k<3;k++)out[i+k]=Math.min(255,base[i+k]+p*cube[A+k]+r*cube[B+k]+t*cube[C+k]);
      }
      spill.needsUpdate=true;
    }
    if(!this.level)for(const mesh of [this.tyre,this.bars])if(mesh){
      const {spill}=mesh.geometry.attributes,base=mesh.userData.shape.attributes.spill.array;
      for(let i=0;i<spill.array.length;i++)spill.array[i]=Math.min(255,base[i]+mean[i%3]*.8);
      spill.needsUpdate=true;
    }
  }
}
