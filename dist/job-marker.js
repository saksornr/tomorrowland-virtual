// Light on the ground that says where to go: a ring with a soft column
// above it, a racing gate, and the hologram that repeats your best run.
import {T,TAU,sin,cos,clamp,mix} from './model.js';
import {seaHeight} from './swell.js';
import {model} from './props.js';

const disc=new T.CircleGeometry(1,40).rotateX(-Math.PI/2);
const column=new T.CylinderGeometry(1,1,1,40,1,true).translate(0,.5,0);
export const hues={job:0xffc24a,side:0x58d6ff,event:0xff7fb0,game:0x8dffb0,danger:0xff5a48};
const additive=(uniforms,vertexShader,fragmentShader)=>new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true});

export class Markers{
  constructor(world,limit=6){
    this.world=world;this.limit=limit;
    this.items=[];
    this.group=new T.Group();
  }
  build(){
    const {U}=this.world;
    const tint={value:new T.Color()},power={value:1},near={value:0};
    const uniforms={t:U.t,motion:U.motion,tint,power,near};
    const ring=new T.Mesh(disc,additive(uniforms,`
      varying vec2 at;
      void main(){at=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`
      uniform float t,motion,power,near;
      uniform vec3 tint;
      varying vec2 at;
      void main(){
        float d=length(at);
        float edge=smoothstep(.8,.87,d)*(1.-smoothstep(.93,1.,d));
        // Four arcs turn slowly around the rim.
        float arc=.5+.5*cos(atan(at.x,at.y)*4.+t*motion*1.3);
        float pulse=fract(t*motion*.55);
        float wave=smoothstep(pulse-.14,pulse,d)*(1.-smoothstep(pulse,pulse+.02,d))*(1.-pulse)*motion;
        float fill=(1.-smoothstep(0.,.9,d))*.05+.1*near*(1.-smoothstep(.7,.95,d));
        float a=(edge*mix(.35,1.,smoothstep(.2,.7,arc))+wave*.34+fill)*power;
        gl_FragColor=vec4(tint*a,1.);
      }`));
    const beam=new T.Mesh(column,additive(uniforms,`
      varying float h;
      varying vec3 n,v;
      void main(){
        h=position.y;
        vec4 p=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal;v=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,`
      uniform float t,motion,power,near;
      uniform vec3 tint;
      varying float h;
      varying vec3 n,v;
      void main(){
        // Return the rim's light to the centre so distant beams stay legible.
        float facing=abs(dot(normalize(n),normalize(v)));
        float a=pow(1.-h,2.2)*.39*facing*facing*smoothstep(0.,.5,facing)*power;
        a*=.86+.14*sin(h*24.-t*motion*3.);
        gl_FragColor=vec4(tint*a,1.);
      }`));
    ring.renderOrder=6;beam.renderOrder=7;
    const group=new T.Group();
    group.add(ring,beam);group.visible=false;
    this.group.add(group);
    if(!this.group.parent)this.world.parent.add(this.group);
    const item={group,ring,beam,tint,power,near,fade:0};
    this.items.push(item);
    return item;
  }
  // points: [{x,z,radius?,hue?,strength?}]. Nothing is allocated while the
  // number of points stays the same.
  show(points,eye){
    const {field,time}=this.world;
    for(let i=0;i<Math.max(points.length,this.items.length);i++){
      const p=i<this.limit?points[i]:null,item=this.items[i]??(p?this.build():null);
      if(!item)break;
      item.group.visible=!!p;
      if(!p)continue;
      const ground=field.floor(p.x,p.z),d=Math.hypot(p.x-eye.x,p.z-eye.z),r=p.radius??.09;
      item.group.position.set(p.x,(p.y??(ground||seaHeight(p.x,p.z,this.world.U.t.value)+.02))+.006,p.z);
      item.ring.scale.set(r,1,r);
      // Slim and tall from far away, low and wide when you arrive.
      const far=clamp((d-.5)/3.5),slim=mix(r*.86,Math.max(.035,r*.4),far);
      item.beam.scale.set(slim,mix(.18,2.1,far),slim);
      item.tint.value.setHex(hues[p.hue]??p.hue??hues.job);
      item.power.value=(p.strength??1)*mix(.85,1.35,far)*(.72+.28*(this.world.U.night.value))*
        (this.world.reduced?1:.94+.06*sin(time*3+i));
      item.near.value=1-clamp((d-r)/.2);
    }
  }
  hide(){for(const i of this.items)i.group.visible=false}
}

// Two posts of light with a curtain between them. The next gate is bright.
const plane=new T.PlaneGeometry(1,1).translate(0,.5,0);
export class Gates{
  constructor(world){this.world=world;this.list=[]}
  build(){
    const uniforms={t:this.world.U.t,motion:this.world.U.motion,tint:{value:new T.Color()},power:{value:1}};
    const mesh=new T.Mesh(plane,additive(uniforms,`
      varying vec2 at;
      void main(){at=vec2(position.x*2.,position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`
      uniform float t,motion,power;
      uniform vec3 tint;
      varying vec2 at;
      void main(){
        float x=abs(at.x);
        float post=smoothstep(.90,.95,x);
        float rise=fract(at.y*3.+x*.5-t*motion*.7);
        float chevron=smoothstep(.72,.8,rise)*(1.-smoothstep(.93,1.,rise));
        float fade=(1.-smoothstep(.1,1.,at.y))*(1.-smoothstep(.95,1.,x));
        float a=(post*.9+chevron*.16+.05)*fade*power;
        gl_FragColor=vec4(tint*a,1.);
      }`));
    mesh.renderOrder=7;
    this.world.parent.add(mesh);
    this.list.push({mesh,uniforms});
    return this.list.at(-1);
  }
  // gates: [{x,z,yaw,half}], next: index of the gate to cross
  show(gates,next,hue=hues.game,sea=false){
    for(let i=0;i<2||i<this.list.length;i++){
      const g=i<2?gates[next+i]:null,item=this.list[i]??(g?this.build():null);
      if(!item)continue;
      item.mesh.visible=!!g;
      if(!g)continue;
      const y=sea?seaHeight(g.x,g.z,this.world.U.t.value):this.world.field.floor(g.x,g.z);
      item.mesh.position.set(g.x,y,g.z);
      item.mesh.rotation.set(0,g.yaw,0);
      item.mesh.scale.set(g.half*2,.42,1);
      item.uniforms.tint.value.setHex(next+i===gates.length-1?0xfff1c4:hue);
      item.uniforms.power.value=i?.3:1;
    }
  }
  hide(){for(const g of this.list)g.mesh.visible=false}
}

// A translucent rider, lit only along its outline.
export class Ghost{
  constructor(world){this.world=world}
  show(x,y,z,heading,lean=0){
    if(!this.mesh){
      this.mesh=new T.Mesh(model('ghost').geometry,additive({t:this.world.U.t},`
        varying vec3 n,v;
        varying float h;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          n=normalMatrix*normal;v=-p.xyz;h=position.y;
          gl_Position=projectionMatrix*p;
        }`,`
        uniform float t;
        varying vec3 n,v;
        varying float h;
        void main(){
          float rim=pow(1.-abs(dot(normalize(n),normalize(v))),1.6);
          float scan=.75+.25*sin(h*420.-t*5.);
          float near=smoothstep(.12,.4,length(v));
          gl_FragColor=vec4(vec3(.34,.86,1.)*(rim*.75+.06)*scan*near,1.);
        }`));
      this.mesh.renderOrder=7;
      this.world.parent.add(this.mesh);
    }
    this.mesh.visible=true;
    this.mesh.position.set(x,y,z);
    this.mesh.rotation.set(0,heading,lean,'YXZ');
  }
  hide(){if(this.mesh)this.mesh.visible=false}
}
export const spin=(mesh,time,rate=1.6)=>{mesh.rotation.y=time*rate%TAU;return mesh};
export const hover=(time,seed=0)=>.012*sin(time*2.1+seed)+.004*cos(time*3.3+seed*2);
