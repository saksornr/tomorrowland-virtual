// Hit the arrow when it reaches the bar. The music sets the tempo. Without
// music, or with reduced motion, the floor keeps its own time.
import {T,clamp} from './model.js';
import {dice} from './job-rules.js';

const names=['left','up','down','right'],signs=['←','↑','↓','→'];
// Seconds a press may be off and still count.
const perfect=.085,good=.19;
const tints=[0xff5f8f,0x5fe0ff,0xffc85a,0x8dffb0];
const plane=new T.PlaneGeometry(1,1);
const turns=[Math.PI/2,0,Math.PI,-Math.PI/2];

export class Dance{
  // panel: {x,y,z,angle} of the LED board. Without one the arrows float
  // above the dancer.
  constructor(world,{beats=24,level=1,seed=1+Math.floor(world.time*1000),panel=null}={}){
    this.world=world;this.panel=panel;
    const roll=dice(seed);
    this.steps=[];
    // A new player gets one step per beat. Later the off-beats fill up.
    let at=4,last=-1;
    for(let i=0;i<beats;i++){
      let side=roll.int(4);
      if(side===last&&level<3)side=(side+1+roll.int(3))%4;
      last=side;
      this.steps.push({at,side,state:0});
      at+=level>1&&roll.next()<[0,0,.3,.55][Math.min(3,level)]?.5:1;
    }
    this.next=0;this.score=0;this.combo=0;this.best=0;this.sum=0;this.beat=0;
    this.phase=null;this.clock=0;this.still=1;this.pressed=-1;
    this.word='';this.wordAge=9;this.done=false;this.hits=0;
    this.rate=2;
    this.pace=world.pace;world.pace=0;
  }
  get accuracy(){return this.sum/this.steps.length}
  get prompt(){
    const s=this.steps[this.next];
    if(this.wordAge<.45)return this.word;
    if(!s)return 'And hold';
    const wait=s.at-this.clock;
    return this.clock<0||wait>2.4?'Get ready':signs[s.side]+' '+names[s.side];
  }
  tempo(dt){
    const now=this.world.U.phase.value,step=now-(this.phase??now);
    this.phase=now;
    // Take the music's beat while it moves at a sensible speed.
    this.still=step>1e-5&&step<dt*5?0:this.still+dt;
    if(this.still>.25){this.clock+=dt*this.rate;return}
    // Slow music counts double, so that a step takes about half a second.
    const speed=step/dt,double=speed<1.5?2:1;
    this.rate=clamp(speed*double,1.4,3);
    this.clock+=step*double;
  }
  judge(side){
    // Only the closest step still waiting can be hit.
    let best=null,off=1e9;
    for(let i=this.next;i<Math.min(this.steps.length,this.next+3);i++){
      const s=this.steps[i],d=Math.abs(s.at-this.clock)/this.rate;
      if(!s.state&&s.side===side&&d<off){off=d;best=s}
    }
    if(!best||off>good){
      if(this.steps[this.next]&&this.steps[this.next].at-this.clock<1.2){this.combo=0;this.say('Too soon')}
      return;
    }
    const top=off<perfect;
    best.state=top?2:1;best.time=this.clock;
    this.combo++;this.best=Math.max(this.best,this.combo);
    this.hits++;this.sum+=top?1:.72;
    this.score+=Math.round((top?100:60)*(1+Math.min(this.combo,20)*.05));
    this.say(top?this.combo%8===0?this.combo+' in a row':'Perfect':'Good');
    this.world.emit('beat',{x:this.world.journey.x,z:this.world.journey.z,perfect:top,combo:this.combo});
  }
  say(word){this.word=word;this.wordAge=0}
  command(name){
    // The tool and fist buttons rest while the floor is on.
    return name==='attack'||name==='block';
  }
  update(dt,j){
    this.tempo(dt);
    this.wordAge+=dt;
    const side=j.right<-.5?0:j.forward>.5?1:j.forward<-.5?2:j.right>.5?3:-1;
    if(side>=0&&side!==this.pressed)this.judge(side);
    this.pressed=side;
    while(this.next<this.steps.length){
      const s=this.steps[this.next];
      if(!s.state&&(this.clock-s.at)/this.rate>good){s.state=3;this.combo=0;this.say('Missed')}
      if(!s.state)break;
      this.next++;
    }
    this.beat=this.next;
    if(j.walking&&side<0&&!j.air)j.dancing=true;
    if(this.next>=this.steps.length&&(this.over=(this.over||0)+dt)>.7)this.done=true;
    this.draw(j);
  }
  build(){
    this.group=new T.Group();
    this.marks=[];
    const shape=(ring)=>new T.ShaderMaterial({
      uniforms:{tint:{value:new T.Color()},power:{value:1}},transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,side:T.DoubleSide,
      vertexShader:'varying vec2 at;void main(){at=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`
        uniform vec3 tint;
        uniform float power;
        varying vec2 at;
        void main(){
          // An arrow that points up: a head and a shaft.
          vec2 p=vec2(abs(at.x),at.y);
          float head=max(p.x*.707+(p.y-.1)*.707-.46,-p.y-.02);
          float shaft=max(p.x-.2,abs(p.y+.36)-.42);
          float d=min(head,shaft);
          float line=1.-smoothstep(.0,.07,abs(d)-.03);
          float fill=1.-smoothstep(-.03,.03,d);
          float a=${ring?'line*.55':'fill*(.62+.38*line)'}*power;
          gl_FragColor=vec4(tint*a*1.5,1.);
        }`
    });
    for(let i=0;i<12;i++){
      const mesh=new T.Mesh(plane,shape(i<4));
      mesh.renderOrder=8;
      this.group.add(mesh);
      this.marks.push(mesh);
      if(i<4){
        mesh.position.set((i-1.5)*.098,.083,.004);mesh.rotation.z=turns[i];mesh.scale.setScalar(.082);
        mesh.material.uniforms.tint.value.setHex(tints[i]);
      }
    }
    this.world.parent.add(this.group);
  }
  draw(j){
    if(!this.group)this.build();
    const {group,panel}=this;
    if(panel){group.position.set(panel.x,panel.y,panel.z);group.rotation.set(0,panel.angle,0)}
    else{
      group.position.set(j.x-Math.sin(j.yaw)*.2,j.y+.36,j.z-Math.cos(j.yaw)*.2);
      group.rotation.set(0,j.yaw,0);
    }
    for(let i=0;i<4;i++){
      const u=this.marks[i].material.uniforms;
      u.power.value=.55+(this.pressed===i?1:0)+.3*Math.max(0,1-3*(this.clock-Math.floor(this.clock)));
    }
    let n=4;
    for(let i=Math.max(0,this.next-2);i<this.steps.length&&n<12;i++){
      const s=this.steps[i],wait=s.at-this.clock;
      if(wait>4||s.state===3&&wait<-.6)continue;
      const mesh=this.marks[n++],u=mesh.material.uniforms,hit=s.state===1||s.state===2;
      const age=hit?this.clock-s.time:0;
      mesh.visible=!hit||age<.5;
      mesh.position.set((s.side-1.5)*.098,hit?.083:.083-wait*.052,.006);
      mesh.rotation.z=turns[s.side];
      mesh.scale.setScalar(.082*(hit?1+age*1.6:1));
      u.tint.value.setHex(tints[s.side]);
      u.power.value=(hit?1.6*(1-age*2):clamp((4-wait)*1.2))*(wait<-.05&&!hit?.3:1);
    }
    for(;n<12;n++)this.marks[n].visible=false;
  }
  close(){
    // Never bring back a hold that somebody else has already let go of.
    this.world.pace=this.pace===0?undefined:this.pace;
    this.world.journey.dancing=false;
    if(!this.group)return;
    this.group.parent?.remove(this.group);
    for(const m of this.marks)m.material.dispose();
    this.group=null;
  }
}
