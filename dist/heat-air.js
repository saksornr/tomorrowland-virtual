// The search drone of four stars, its light on the ground, and the torches
// that guards carry at night. Trees and dense crowds hide you from it, and
// a good splash sends it home to dry.
import {T,Batch,PI,TAU,sides,sin,cos,clamp,paint,lit,alloy} from './model.js';
import {head,lightField} from './lighting.js';
import {sightline} from './guards.js';

const wrap=a=>Math.atan2(sin(a),cos(a));
function craft(){
  const b=new Batch(2600),q=b.root;
  const shell=paint(0xeef1f2,27),navy=paint(0x14284a,27),carbon=paint(0x14181d),steel=alloy(0xb9c2c8);
  q.orb(shell,0,0,0,.034,.0125,.046,22);q.orb(navy,0,.005,.004,.026,.0115,.034,20);
  for(const s of sides)for(const e of sides){
    q.rod(carbon,[s*.02,.002,e*.024],[s*.062,.009,e*.058],.0046,.0034,8);
    q.cyl(steel,s*.062,.013,e*.058,.0065,.0065,.013,14);
    q.cyl(carbon,s*.062,.021,e*.058,.0022,.0014,.005,8);
    q.rod(carbon,[s*.062,.004,e*.058],[s*.062,-.02,e*.058],.0018,.0018,5);
    q.orb(lit(e<0?0x34ff7a:0xff3b30,2.2),s*.062,.003,e*.058+e*.008,.0028);
  }
  // The camera ball and the searchlight hang from a gimbal.
  q.path(steel,[[-.017,-.008,-.016],[-.017,-.025,-.018],[.017,-.025,-.018],[.017,-.008,-.016]],.0018,18,6);
  q.orb(carbon,0,-.022,-.018,.0125,.0125,.0125,18);q.at(0,-.027,-.0275,0,0,1.1).cyl(steel,0,0,0,.0062,.0062,.004,16);
  q.cyl(lit(0xfffbe8,3),0,-.0345,-.016,.0085,.0085,.002,18);
  for(const s of sides)q.box(paint(0xd9f22e,0,.25),s*.0315,.002,.004,.002,.007,.03);
  lightField([]).illuminate(b.finish());
  b.geometry.attributes.spill.array.fill(44);
  return b.geometry;
}
// A soft cone of lit haze. The tip is at the origin, the axis along -y.
export function beam(U,color,power){
  const geometry=new T.CylinderGeometry(.03,1,1,36,8,true).translate(0,-.5,0);
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{...U,color:{value:new T.Color(color)},power:{value:power}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      varying float along,facing;
      varying vec3 at;
      void main(){
        along=-position.y;
        vec4 v=modelViewMatrix*vec4(position,1.);
        vec3 n=normalize(normalMatrix*vec3(normal.x,0.,normal.z));
        facing=abs(dot(n,normalize(v.xyz)));
        at=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:head+`
      uniform vec3 color;
      uniform float power;
      varying float along,facing;
      varying vec3 at;
      void main(){
        float soft=facing*facing*(3.-2.*facing);
        float dust=.72+.5*noise(at.xz*23.+at.y*17.+vec2(t*.6,-t*.4));
        float fall=(1.-along)*(1.-along)*.86+.05*(1.-along);
        gl_FragColor=vec4(color*power*soft*dust*fall*mix(.3,1.,night),1.);
      }`
  }));
  mesh.frustumCulled=false;mesh.renderOrder=5;
  return mesh;
}
// A pool of light that follows steps and slopes.
function pool(U){
  const rings=7,sectors=30,n=1+rings*sectors,index=[];
  const position=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage),uv=new Float32Array(n*2);
  for(let r=0;r<rings;r++)for(let i=0;i<sectors;i++){
    const k=1+r*sectors+i,j=1+r*sectors+(i+1)%sectors,a=i/sectors*TAU,f=(r+1)/rings;
    uv[k*2]=sin(a)*f;uv[k*2+1]=cos(a)*f;
    if(!r)index.push(0,k,j);else index.push(k-sectors,k,j,k-sectors,j,j-sectors);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',position);g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(index);
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{...U,tint:{value:new T.Vector3(1,1,1)}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,
    vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:head+`
      uniform vec3 tint;
      varying vec2 at;
      void main(){
        float d=length(at);
        float edge=1.-smoothstep(.72,1.,d);
        float ring=.12*smoothstep(.62,.84,d)*edge;
        gl_FragColor=vec4(tint*(edge*(.34-.16*d)+ring)*mix(.5,1.,night),1.);
      }`
  }));
  mesh.frustumCulled=false;mesh.renderOrder=3;
  return (field,x,z,radius,y,color)=>{
    mesh.material.uniforms.tint.value.copy(color);
    const a=position.array;
    for(let k=0;k<n;k++){
      const X=x+uv[k*2]*radius,Z=z+uv[k*2+1]*radius,h=field.floor(X,Z);
      a[k*3]=X;a[k*3+1]=(Math.abs(h-y)<.7&&h?h:y)+.006;a[k*3+2]=Z;
    }
    position.needsUpdate=true;
    return mesh;
  };
}

export function skyWatch(world,squad){
  const {journey,field,U}=world;
  const d={x:0,y:0,z:0,heading:0,active:false,sees:false,down:0,spot:{x:0,z:0},time:0,look:0,tilt:0,roll:0,vx:0,vz:0,wet:0};
  let model=null;
  const white=new T.Color(1,.96,.84),red=new T.Color(1,.5,.38);
  const lamps=[];
  function build(){
    model=new T.Group();
    const body=new T.Group();
    body.add(new T.Mesh(craft(),world.material));
    // Spinning rotors blur into faint discs.
    const disc=new T.CircleGeometry(.036,26).rotateX(-PI/2);
    const blur=new T.ShaderMaterial({uniforms:{...U},transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:'varying vec2 at;void main(){at=position.xz/.036;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:head+`varying vec2 at;void main(){
        float r=length(at),a=atan(at.x,at.y);
        float blades=pow(abs(sin(a+t*41.)),6.);
        gl_FragColor=vec4(finish(vec3(.17,.19,.22)),(.13+.26*blades)*smoothstep(.06,.16,r)*(1.-smoothstep(.9,1.,r)));}`});
    for(const s of sides)for(const e of sides){const m=new T.Mesh(disc,blur);m.position.set(s*.062,.024,e*.058);m.renderOrder=4;body.add(m)}
    const cone=beam(U,0xffffff,.5),light=pool(U);
    const groundPool=light(field,0,0,.01,0,white);
    model.add(body,cone);
    model.userData={body,cone,light,pool:groundPool};
    world.parent.add(model,groundPool);
  }
  const reach=.36;
  function update(dt,{stars,cover}){
    const wanted=stars>3&&squad.target.ashore&&d.down<=0;
    d.time+=dt;d.down=Math.max(0,d.down-dt);
    if(!d.active){
      d.sees=false;
      if(!wanted)return;
      // It comes in from beyond the stage lights.
      const a=journey.yaw+PI*.8;
      d.active=true;d.x=journey.x-sin(a)*6;d.z=journey.z-cos(a)*6;d.y=journey.y+3.4;d.vx=d.vz=0;
      d.spot.x=journey.x;d.spot.z=journey.z;d.gone=0;d.wet=0;
    }
    const know=squad.seen||squad.clock-squad.shared.time<1?squad.live:squad.shared,{target}=squad;
    const leaving=!wanted;
    d.gone=leaving?d.gone+dt:0;
    if(d.gone>7){d.active=false;return}
    // Circle at a distance and lean into the turn.
    const w=d.time*.42,home=leaving?{x:d.x+cos(1)*3,z:d.z-3}:{x:know.x+sin(w)*.62,z:know.z+cos(w)*.62};
    const ax=clamp((home.x-d.x)*1.5-d.vx*1.9,-1.6,1.6),az=clamp((home.z-d.z)*1.5-d.vz*1.9,-1.6,1.6);
    d.vx+=ax*dt;d.vz+=az*dt;
    const v=Math.hypot(d.vx,d.vz),top=.95;
    if(v>top){d.vx*=top/v;d.vz*=top/v}
    d.x+=d.vx*dt;d.z+=d.vz*dt;
    const ground=Math.max(field.top(d.x,d.z),field.floor(know.x,know.z));
    const high=leaving?ground+1.2+d.gone:ground+1.12+.05*sin(d.time*1.3);
    d.y+=(high-d.y)*(1-Math.exp(-1.7*dt));
    d.heading=wrap(d.heading+wrap(Math.atan2(d.x-d.spot.x,d.z-d.spot.z)-d.heading)*(1-Math.exp(-3*dt)));
    d.tilt+=(clamp(-(ax*sin(d.heading)+az*cos(d.heading))*-.2,-.4,.4)-d.tilt)*(1-Math.exp(-5*dt));
    d.roll+=(clamp((ax*cos(d.heading)-az*sin(d.heading))*-.2,-.4,.4)-d.roll)*(1-Math.exp(-5*dt));
    // The light sweeps in a widening figure of eight until it finds you.
    let sx,sz;
    if(d.sees){sx=target.x+target.vx*.12;sz=target.z+target.vz*.12}
    else{
      const r=.22+.4*clamp(squad.unseen/8);
      sx=know.x+sin(d.time*1.15)*r*1.4;sz=know.z+sin(d.time*2.3)*r;
    }
    const k=1-Math.exp(-(d.sees?4.6:2.7)*dt);
    d.spot.x+=(sx-d.spot.x)*k;d.spot.z+=(sz-d.spot.z)*k;
    d.look-=dt;
    if(d.look<=0){
      d.look=.12;
      const off=Math.hypot(target.x-d.spot.x,target.z-d.spot.z);
      d.sees=!leaving&&stars>0&&off<reach*(d.sees?1.05:.8)&&cover<.62&&target.ashore&&journey.mode!=='wheel'&&
        sightline(field,d.x,d.y,d.z,target.x,target.y+.2,target.z);
    }
  }
  const up=new T.Vector3(0,-1,0),dir=new T.Vector3();
  function frame(camera,quality){
    if(!world.renderer)return;
    if(!d.active){
      if(model){model.visible=false;if(model.userData.pool)model.userData.pool.visible=false}
    }else{
      if(!model)build();
      const {body,cone,light}=model.userData;
      model.visible=true;model.position.set(d.x,d.y,d.z);
      body.rotation.set(d.tilt,d.heading,d.roll,'YXZ');
      const y=field.floor(d.spot.x,d.spot.z)||journey.y;
      dir.set(d.spot.x-d.x,y-d.y,d.spot.z-d.z);
      const length=dir.length();
      if(length>1e-4)cone.quaternion.setFromUnitVectors(up,dir.divideScalar(length));
      cone.scale.set(reach,Math.max(1e-4,length),reach);
      cone.material.uniforms.color.value.copy(d.sees?red:white);
      const spot=light(field,d.spot.x,d.spot.z,reach*1.03,y,d.sees?red:white);
      spot.visible=true;model.userData.pool=spot;
    }
    torches(quality);
  }
  // A few torch beams for the guards closest to the camera.
  const forward=new T.Vector3(),hand=new T.Vector3();
  function torches(quality){
    let n=0;
    const limit=[2,3,5][quality];
    for(const g of squad.guards){
      if(!g.gear?.torch?.visible||!g.puppet.slot?.actor?.mesh||g.puppet.depth>7||n>=limit)continue;
      const lamp=lamps[n]??=(()=>{const m=beam(U,0xffeec4,.36);m.scale.set(.2,1,.2);world.parent.add(m);return m})();
      // The hand bone carries the lamp. Read its last pose.
      const m=g.puppet.slot.pose[11],mesh=g.puppet.slot.actor.mesh,h=g.puppet.look.height;
      hand.set(.133,.337,-.03).applyMatrix4(m).multiplyScalar(h).applyQuaternion(mesh.quaternion).add(mesh.position);
      forward.set(0,-1,-.36).transformDirection(m).applyQuaternion(mesh.quaternion);
      lamp.position.copy(hand);lamp.quaternion.setFromUnitVectors(up,forward);
      lamp.visible=true;n++;
    }
    for(;n<lamps.length;n++)lamps[n].visible=false;
  }
  return {update,frame,drone:d,
    warm(){
      if(!model){build();model.visible=model.userData.pool.visible=false}
    },
    get sees(){return d.active&&d.sees},
    // Water in the electronics. True once it gives up.
    splash(amount){
      if(!d.active)return false;
      d.wet+=amount;d.vx+=squad.rand(-.3,.3);d.vz+=squad.rand(-.3,.3);
      if(d.wet<.5)return false;
      d.down=16;d.sees=false;return true;
    },
    clear(){
      d.active=d.sees=false;d.down=0;
      if(model){model.visible=false;if(model.userData.pool)model.userData.pool.visible=false}
      for(const l of lamps)l.visible=false;
    }};
}
