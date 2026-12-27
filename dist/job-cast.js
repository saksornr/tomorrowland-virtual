// The people behind the jobs: who they are, how they move and gesture, and
// a queue for what they say. Dialogue is a list of [speaker, line].
import {T,clamp,mix,sin} from './model.js';
import {residents} from './leads.js';
import {prop,known} from './props.js';
import {carryGrip} from './job-carry.js';
import {Delivery} from './acting.js';

// New faces. The seven friends at the gate keep their own looks.
const lilac=0x9a82d6,night=0x23253c;
export const extras={
  noi:{name:'Auntie Noi',look:{face:30,hair:8,seed:7.31,height:.207,shirt:0xd9553b,accent:0xffd37a,trousers:0x2d3a37,print:12,roots:[.31,.3,.31]}},
  bex:{name:'Bex',look:{face:12,hair:5,seed:2.87,height:.221,shirt:0x1d2024,accent:0xff8a3c,trousers:0x2b2f36,roots:[.42,.12,.08]}},
  dao:{name:'Khun Dao',look:{face:28,hair:6,seed:5.77,height:.211,shirt:0xb9324f,accent:0xffd98a,trousers:0x5b1f33,print:7,jewels:1,roots:[.52,.5,.52]}},
  vance:{name:'Vance',look:{face:18,hair:2,seed:3.19,height:.232,shirt:0xb7a2ee,accent:0xf3ecff,trousers:0x9b86d8,shades:true}},
  nimbus:{name:'Nimbus crew',look:{face:19,hair:3,seed:1.93,height:.225,shirt:lilac,accent:0xffffff,trousers:night,woven:10,shades:true}},
  nimbus2:{name:'Nimbus crew',look:{face:26,hair:7,seed:6.21,height:.217,shirt:lilac,accent:0xffffff,trousers:night,woven:10,shades:true}},
  nimbus3:{name:'Nimbus crew',look:{face:5,hair:3,seed:4.43,height:.23,shirt:lilac,accent:0xffffff,trousers:night,woven:10,shades:true}},
  low:{name:'Low',look:{face:6,hair:9,seed:8.12,height:.229,shirt:0xf2c94c,accent:0x1f2430,trousers:0x1f2430}},
  drizzle:{name:'The Drizzle',look:{face:23,hair:1,seed:9.41,height:.223,shirt:0xf2c94c,accent:0x1f2430,trousers:0x1f2430}},
  drizzle2:{name:'The Drizzle',look:{face:2,hair:0,seed:10.6,height:.226,shirt:0xf2c94c,accent:0x1f2430,trousers:0x1f2430}},
  steward:{name:'Steward',look:{face:21,hair:3,seed:11.3,height:.23,shirt:0xe8f04a,accent:0x20242c,trousers:0x20242c}},
  patrol:{name:'Officer Lek',look:{face:16,hair:0,seed:12.9,height:.225,shirt:0x24344f,accent:0xe8f04a,trousers:0x1d2430}},
  arun:{name:'Arun',look:{face:22,hair:1,seed:13.7,height:.226,shirt:0x2f7d6b,accent:0xf5f0dc,trousers:0x343b47,print:10}},
  june:{name:'June',look:{face:25,hair:4,seed:14.3,height:.214,shirt:0xf08a9b,accent:0xfff0c9,trousers:0x4a3b52}},
  tam:{name:'Tam',look:{face:14,hair:6,seed:15.1,height:.212,shirt:0x6fb7e0,accent:0xffffff,trousers:0x37435a,print:12}},
  bo:{name:'Bo',look:{face:0,hair:2,seed:16.9,height:.23,shirt:0xf5efe2,accent:0xe06a3f,trousers:0x39424f,print:7}},
  ploy:{name:'Ploy',look:{face:27,hair:5,seed:17.7,height:.216,shirt:0x9ad1a8,accent:0xffe6a6,trousers:0x3b4a43}},
  gus:{name:'Gus',look:{face:17,hair:1,seed:18.3,height:.234,shirt:0x47618c,accent:0xffcf6c,trousers:0x272c37}},
  vera:{name:'Vera',look:{face:10,hair:7,seed:19.1,height:.219,shirt:0xe9b34c,accent:0x38424f,trousers:0x443a4d}},
  sticky:{name:'Pickpocket',look:{face:20,hair:3,seed:20.7,height:.222,shirt:0x3b4048,accent:0x8a8f99,trousers:0x272a31}}
};
const friends=new Map(residents.map(p=>[p.id,p]));
export const named=id=>friends.get(id)??extras[id]??null;
export const isFriend=id=>friends.has(id);
export function lookOf(id){
  const p=friends.get(id);
  return p?{face:p.face,build:p.build,hair:p.hair,seed:p.seed,height:p.height,shirt:p.shirt,accent:p.accent,
    tone:p.tone,roots:p.roots,trousers:0x2b3548}:extras[id].look;
}

// The friend you play cannot also stand at the gate, so another one of
// them speaks for the job.
const standIns={cj:'dre',mali:'nara',nara:'pim',pim:'mali',kit:'toni'};
export const present=(world,id)=>world.journey.lead?.id===id?standIns[id]??id:id;
// Where a friend stands at the gate, or null for anyone else.
export const post=(world,id)=>friends.get(present(world,id))??null;

// {cj:text for him|text for everyone else} picks by who is playing.
export function phrase(world,text){
  return text.replace(/\{(\w+):([^|}]*)\|([^}]*)\}/g,(_,id,yes,no)=>world.journey.lead?.id===id?yes:no);
}
export const readTime=text=>clamp(1.05+text.length*.052,1.7,6.2);

export class Dialogue{
  constructor(world,frame){this.world=world;this.frame=frame;this.queue=[];this.line=null;this.left=0;this.done=null}
  get active(){return !!this.line||this.queue.length>0}
  say(lines,{radio=false,done=null}={}){
    for(const [who,text] of lines)this.queue.push({who,text,radio});
    this.done=done;
    if(!this.line)this.next();
  }
  next(){
    const line=this.line=this.queue.shift()??null;
    this.delivery=null;
    if(!line){
      this.frame?.(null);
      const done=this.done;
      this.done=null;done?.();
      return;
    }
    const {world}=this,me=line.who==='me';
    const id=me?null:present(world,line.who);
    const name=me?world.journey.lead?.name??'You':named(id)?.name??line.who;
    const text=phrase(world,line.text);
    line.speaker=id;
    this.left=readTime(text);
    if(!line.radio){
      this.delivery=new Delivery(text,id??'me',this.left);
      this.delivery.sample(this.left,world.reduced);
    }
    this.frame?.(line);
    world.emit('say',{who:id??'me',name,text,seconds:this.left,radio:line.radio&&!me});
    if(!world.listeners.get('say')?.size)world.toast(name+': '+text);
  }
  // Skip to the next line, as E does during a conversation.
  skip(){if(this.line)this.next()}
  update(dt){
    if(!this.line)return;
    this.left-=dt;
    if(this.left<=0)this.next();
    else this.delivery?.sample(this.left,this.world.reduced);
  }
  clear(){this.queue.length=0;this.line=this.delivery=this.done=null;this.frame?.(null)}
}

// One person with a purpose. Set `route` to walk a polyline, `after` to
// follow somebody, or neither to stand and look at the player.
export class Actor{
  constructor(world,id,x,z,heading=0,look={}){
    this.world=world;this.id=id;
    this.name=named(id)?.name??id;
    this.puppet=world.puppets.spawn({...lookOf(id),...look}).place(x,z,heading);
    this.puppet.cast=id;
    this.home={x,z,heading};
    this.gesture='idle';this.mood=0;this.clock=this.puppet.look.seed;
    this.route=null;this.leg=0;this.pace=.24;this.pause=0;
    this.stunned=0;this.carried=null;
    this.trail=[];this.along=0;
    this.own=(m,pivot,body,phase)=>this.pose(m,pivot,body,phase);
    this.puppet.act=this.own;
  }
  get x(){return this.puppet.x}
  get z(){return this.puppet.z}
  // Somebody else, a brawl for example, has taken over the body.
  get taken(){return this.puppet.act!==this.own&&!!this.puppet.act||!!this.puppet.orientation||this.puppet.down>0}
  distance(p){return Math.hypot(p.x-this.puppet.x,p.z-this.puppet.z)}
  walk(route,pace=this.pace,then=null){
    this.route=route;this.leg=0;this.pace=pace;this.then=then;
    return this;
  }
  // Attach the prop to this actor for as long as the scene needs it.
  carry(id,side=0){
    this.drop();
    if(!id||!known(id))return;
    // Bind space is one body height, props are in world units.
    const mesh=prop(this.world,id),scale=1/this.puppet.look.height;
    this.carried={mesh,bone:1,grip:carryGrip(id,mesh,this.puppet.look.height),matrix:new T.Matrix4().makeTranslation(side*.13,.52,-.2).scale(new T.Vector3(scale,scale,scale))};
    this.puppet.props.push(this.carried);
  }
  drop(){
    if(!this.carried)return;
    this.puppet.props=this.puppet.props.filter(p=>p!==this.carried);
    this.carried.mesh.parent?.remove(this.carried.mesh);
    this.carried=null;
  }
  // Steer to a point. Returns true on arrival.
  toward(x,z,pace,dt,reach=.05){
    const p=this.puppet,dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
    if(d<reach){p.move(0,0,0,dt);return true}
    const moved=p.move(dx,dz,Math.min(pace,d/Math.max(dt,.02)),dt);
    // Slide around a corner when something is in the way.
    this.stuck=moved<pace*dt*.2?(this.stuck||0)+dt:0;
    if(this.stuck>.35){
      const side=Math.floor(this.clock*1.7)%2?1:-1;
      p.move(-dz*side+dx*.3,dx*side+dz*.3,pace,dt);
    }
    return false;
  }
  update(dt){
    const p=this.puppet;
    this.clock+=dt;
    this.mood=mix(this.mood,this.speaking?1:0,1-Math.exp(-8*dt));
    if(this.stunned>0){this.stunned-=dt;p.move(0,0,0,dt);return}
    if(this.taken)return;
    if(this.route){
      if(this.pause>0){this.pause-=dt;p.move(0,0,0,dt);return}
      const at=this.route[this.leg];
      if(!at||this.toward(at[0],at[1],this.pace,dt,.06)){
        this.leg++;
        if(at?.[2])this.pause=at[2];
        if(this.leg>=this.route.length){const then=this.then;this.route=null;this.then=null;then?.()}
      }
      return;
    }
    if(this.after){this.tag(this.after,dt);return}
    p.move(0,0,0,dt);
    const j=this.world.journey;
    if(this.still)return;
    if(this.distance(j)<.75)p.face(j,dt,4);
    else p.heading=p.yaw=this.home.heading;
  }
  // Follow in somebody's footsteps, so that corners and stairs are safe.
  tag(target,dt){
    const {trail}=this,last=trail.at(-1),p=this.puppet;
    if(!last||Math.hypot(target.x-last.x,target.z-last.z)>.07)trail.push({x:target.x,z:target.z});
    if(trail.length>240)trail.shift();
    const d=this.distance(target);
    if(d<.19){trail.length=Math.min(trail.length,1);p.move(0,0,0,dt);p.face(target,dt,4);return}
    // Drop every crumb up to the one within reach that is furthest along.
    let i=trail.findLastIndex(c=>Math.hypot(c.x-p.x,c.z-p.z)<.09);
    if(i>=0)trail.splice(0,i+1);
    const next=trail[0]??target;
    this.toward(next.x,next.z,this.pace*clamp(.55+d,.6,1.5),dt,.03);
  }
  // Fraction of the route that is behind them.
  get progress(){
    if(!this.route)return 1;
    const r=this.route,i=Math.min(this.leg,r.length-1);
    if(!i)return 0;
    const a=r[i-1],b=r[i],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
    return clamp((i-1+clamp(1-Math.hypot(b[0]-this.x,b[1]-this.z)/l))/(r.length-1));
  }
  pose(m,pivot,body){
    const t=this.clock,w=this.mood,g=this.gesture;
    const arm=(k,s,raise,spread,bend,twist=0)=>{
      pivot(3+6*k,1,.129*s,.749,0,raise,twist,-spread*s);
      pivot(4+6*k,3+6*k,.131*s,.59,0,bend,0,0);
      pivot(5+6*k,4+6*k,.131*s,.419,-.017,.12,0,0);
    };
    if(g==='push'){arm(0,-1,.72,.06,.62);arm(1,1,.72,.06,.62);pivot(1,0,0,.503,0,-.14,0,0);return}
    if(g==='cower'){
      arm(0,-1,2.3,-.2,1.5);arm(1,1,2.3,-.2,1.5);pivot(2,1,0,.819,0,-.35,0,0);return;
    }
    if(this.carried?.grip){
      this.carried.grip.pose(m,body,this.carried.matrix);
      return;
    }
    if(g==='wave'){arm(1,1,2.75,.2+.34*sin(t*7.2),.35);return}
    if(g==='cheer'){const b=.18*Math.abs(sin(t*6.3));arm(0,-1,2.8+b,.24,.2);arm(1,1,2.8+b,.24,.2);return}
    if(g==='fold'){arm(0,-1,.62,-.2,1.75,.5);arm(1,1,.68,-.2,1.75,-.5);return}
    if(g==='phone'){arm(1,1,1.25,-.12,1.75);pivot(2,1,0,.819,0,-.12,0,0);return}
    if(g==='hold'){arm(0,-1,.95,.02,.4);arm(1,1,.95,.02,.4);return}
    if(g==='sit'){
      for(let k=0;k<2;k++){
        const s=k?1:-1;
        pivot(6+6*k,0,.055*s,.508,0,1.44,0,.04*s);pivot(7+6*k,6+6*k,.055*s,.278,0,-1.42,0,0);pivot(8+6*k,7+6*k,.055*s,.052,0,0,0,0);
        arm(k,s,.5,.08,.62);
      }
      return;
    }
    if(this.carried){arm(0,-1,.68,-.05,.88);arm(1,1,.68,-.05,.88);return}
    if(w>.02){
      // Hands that talk: one leads, the other answers late.
      const a=sin(t*2.7)*.5+sin(t*4.3+1)*.3,b=sin(t*2.2+2)*.5+sin(t*3.7)*.3;
      arm(1,1,w*(.55+.34*a),w*.12,.18+w*(1.05+.3*b));
      arm(0,-1,w*(.26+.2*b),w*.08,.18+w*(.75+.24*a));
      pivot(2,1,0,.819,0,w*.05*sin(t*3.1),w*.09*sin(t*1.7),0);
    }
  }
  // Ride along beside the driver.
  sit(j){
    const p=this.puppet,s=Math.sin(j.heading),c=Math.cos(j.heading),kind=j.ride?.kind,low=kind==='cart'||kind==='buggy';
    // On a scooter they stand behind, on a cart they get the free seat.
    const right=low?.034:0,back=low?.004:.052;
    this.gesture=low?'sit':'hold';
    p.x=j.x+c*right+s*back;p.z=j.z-s*right+c*back;p.y=j.y;
    p.lift=(low?-.052:.012)+j.air;p.heading=p.yaw=j.heading;
    p.speed=p.vx=p.vz=0;
  }
  stun(seconds){this.stunned=Math.max(this.stunned,seconds)}
  remove(){this.drop();this.world.byId.brawl?.dismiss?.(this.puppet);if(this.puppet.act===this.own)this.puppet.act=null;this.world.puppets.remove(this.puppet)}
}
