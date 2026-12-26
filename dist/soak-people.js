// How wet everybody is, and what they do about it. A guest who gets hit
// steps out of the crowd as a puppet, reacts, and walks back to the exact
// spot where they stood.
import {clamp,cos,mix,rgb,sin} from './model.js';
import {gravity} from './soak-streams.js';
import {Acting,faces} from './soak-poses.js';
import {Brain} from './soak-brain.js';

const party=7;
const lines={
  laugh:['Okay, okay, that was good!','Ha! Do that again!','Oh, that’s refreshing!','You got me!'],
  run:['Aaah! Cold! Cold! Cold!','Not the hair!','Run!'],
  shake:['Straight down my neck…','I’m soaked!','Brrr!'],
  fist:['Hey! This was a clean shirt!','Watch it with that thing!','Seriously?'],
  fight:['Oh, it is ON!','Big mistake. I brought my own!','You want a water fight? You got one!'],
  lost:['I give up! You win!','Truce! Truce!','Not one dry thread. Well played.'],
  won:['And that is how it’s done!','Who’s wet now?'],
  float:['I’m floating! Look at me!','Wheee!','Don’t pop it! Don’t pop it!']
};
const trousers=[0x2b3548,0x39424c,0x544a3f,0x223044,0x6a5c4b,0x1f2a33];
const list=c=>Array.isArray(c)?c:rgb(c);
const wrap=a=>Math.atan2(sin(a),cos(a));

class Actor{
  constructor(people,guest,look){
    this.people=people;this.id=guest.id;
    const {world}=people.kit,seed=look.seed||0;
    this.home={x:look.x,y:look.y,z:look.z,heading:look.heading};
    this.puppet=world.puppets.spawn({...look,trousers:trousers[Math.floor(seed*13.7)%trousers.length]});
    this.puppet.place(look.x,look.z,look.heading);
    this.puppet.y=look.y;this.puppet.guest=this.id;
    this.acting=new Acting();
    this.puppet.act=(m,pivot,b)=>this.acting.apply(m,pivot,b);
    const u=(seed*7.317+guest.id*.0137)%1;
    this.mood=u<.27?'fight':u<.55?'laugh':u<.74?'run':u<.89?'shake':'fist';
    this.state='hit';this.clock=0;this.struck=0;this.age=0;this.stuck=0;
    this.foe=null;this.brain=null;this.gun=null;this.rise=0;
    this.life=4.1+2.2*((seed*3.1)%1);
    this.fresh=true;
  }
  to(state){
    if(this.state===state)return;
    const {kit}=this.people;
    if(this.state==='fight'&&this.gun){kit.disarm(this.puppet);this.gun=this.brain=null}
    this.state=state;this.clock=0;this.stuck=0;
    if(lines[state])this.people.say(this,state);
    if(state==='fight'){
      this.gun=kit.arm(this.puppet,this.id%3?'pistol':'pump');
      this.gun.tank(this.gun.wanted).level=this.id%3?1:.8;
      this.brain=new Brain(kit.world,this.puppet,this.gun,{skill:.35+.4*((this.id*.37)%1)});
    }
  }
  hit(info){
    this.struck=0;this.fresh=true;
    if(info.by&&info.by!==this.puppet)this.foe=info.by;
    if(this.state==='float'){if(this.clock>.8&&info.weapon!=='bubbles')this.clock=this.life;return}
    if(this.state!=='fight'&&this.state!=='run'&&this.state!=='hit')this.to('hit');
  }
  // Which way is safe?
  escape(dt,pace){
    const p=this.puppet,f=this.foe??this.people.kit.world.journey;
    if(this.course==null||this.stuck>.25){
      const a=Math.atan2(p.x-f.x,p.z-f.z);
      this.course=a+(this.stuck>.25?(this.id%2?1:-1)*(.9+.5*sin(this.clock*9)):.5*sin(this.id));
      this.stuck=0;
    }
    const moved=p.move(sin(this.course),cos(this.course),pace,dt);
    if(moved<pace*dt*.3)this.stuck+=dt;
  }
  update(dt){
    const {people,puppet:p,home}=this,{world}=people.kit,{journey}=world;
    this.clock+=dt;this.age+=dt;this.struck+=dt;
    this.acting.update(dt);
    const wet=people.wetness(p),foe=this.foe??journey;
    let pose=null,face=null;
    switch(this.state){
      case 'hit':{
        pose='shield';
        const dx=p.x-foe.x,dz=p.z-foe.z,l=Math.hypot(dx,dz)||1;
        // Squirms backwards while the jet is still on.
        if(this.struck<.16)world.field.advance(p,dx/l*.055*dt,dz/l*.055*dt);
        p.move(0,0,0,dt);
        if(this.struck>.42&&this.clock>.55)this.to(foe===journey||this.mood!=='fight'?this.mood:'laugh');
        break;
      }
      case 'laugh':
        pose='laugh';p.move(0,0,0,dt);p.face(foe,dt,5);
        if(this.clock>2.9)this.to('calm');
        break;
      case 'shake':
        pose='shake';p.move(0,0,0,dt);
        if(this.clock<1.2&&(this.flick=(this.flick||0)-dt)<=0){
          this.flick=.05;
          const a=this.clock*41;
          people.kit.particles?.({kind:'water',x:p.x+.03*sin(a),y:p.y+.13,z:p.z+.03*cos(a),vx:.3*sin(a),vy:.12,vz:.3*cos(a),count:3,spread:.14});
        }
        if(this.clock>1.35){people.dry(p,.12);this.to(this.id%2?'laugh':'calm')}
        break;
      case 'fist':
        pose='fist';p.move(0,0,0,dt);p.face(foe,dt,8);
        if(this.clock>2.6)this.to('calm');
        break;
      case 'run':
        pose='flee';this.escape(dt,.5);
        if(this.clock>2.4+(this.id%5)*.3&&this.struck>.8)this.to(this.id%2?'laugh':'calm');
        break;
      case 'fight':{
        const {brain,gun}=this,gone=Math.hypot(p.x-foe.x,p.z-foe.z)>2.7;
        brain.foe=foe;brain.update(dt);
        face='cheer';
        if(wet>=1){
          this.to('laugh');people.say(this,'lost');
          if(foe===journey)world.pay(people.kit.prizes.take(6),'Water fight won');
          world.emit('fight',{target:p,by:foe,won:foe===journey,x:p.x,z:p.z});
        }else if(gun.level<=0||gone||this.clock>17||people.wetness(foe)>=1){
          this.to(gone?'calm':'laugh');
          if(!gone&&people.wetness(foe)>.7)people.say(this,'won');
        }
        break;
      }
      case 'float':{
        pose='float';p.move(0,0,0,dt);
        if(this.clock<this.life){
          const to=.3+.07*(this.id%3)+.02*sin(this.clock*1.7);
          this.rise+=((to-p.lift)*2.1-this.rise)*Math.min(1,dt*2.4);
          p.lift=Math.max(0,p.lift+this.rise*dt);
          p.heading=p.yaw=wrap(p.heading+.5*dt);
        }else{
          if(!this.popped){this.popped=true;this.rise=0;people.pop(this)}
          this.rise-=gravity*dt;p.lift+=this.rise*dt;
          if(p.lift<=0){
            p.lift=0;this.popped=false;this.rise=0;
            people.kit.particles?.({kind:'dust',x:p.x,y:p.y+.01,z:p.z,count:8});
            this.to('laugh');
          }
        }
        break;
      }
      case 'calm':
        p.move(0,0,0,dt);
        if(this.clock<1.2)p.face(foe,dt,3);
        if(this.clock>2.2&&this.struck>2)this.to('home');
        break;
      case 'home':{
        const dx=home.x-p.x,dz=home.z-p.z,d=Math.hypot(dx,dz);
        if(d>.02){
          const pace=clamp(d*3,.07,.23),moved=p.move(dx,dz,pace,dt);
          this.stuck=moved<pace*dt*.25?this.stuck+dt:Math.max(0,this.stuck-dt*.5);
          // Around a corner, then onwards.
          if(this.stuck>.3)p.move(-dz*(this.id%2?1:-1),dx*(this.id%2?1:-1),pace,dt);
        }else{
          p.move(0,0,0,dt);
          const turn=wrap(home.heading-p.heading);
          p.heading=p.yaw=wrap(p.heading+clamp(turn,-4*dt,4*dt));
          if(Math.abs(turn)<.05)return false;
        }
        break;
      }
    }
    this.acting.set(pose);
    const look=faces[face??pose];
    if(look){
      const e=p.expression??=[.04,.3,.05];
      for(let i=0;i<3;i++)e[i]=mix(e[i],look[i],Math.min(1,dt*9));
    }else if(p.expression)p.expression[0]=.04;
    // Out of sight, the walk back can be skipped.
    const gone=Math.hypot(p.x-journey.x,p.z-journey.z);
    if((this.state==='home'||this.state==='calm'&&this.clock>1.5)&&gone>1.1&&people.unseen(p,home))return false;
    return gone<7||this.state==='fight';
  }
}

export class People{
  constructor(kit){
    this.kit=kit;
    this.records=new Map();
    this.actors=[];
    this.time=0;this.spoken=-9;this.turn=0;
    // While a match is on, soaking is what everybody came for.
    this.match=null;
  }
  key(target){return target.look||target===this.kit.world.journey?target:target.id}
  record(target){
    const key=this.key(target);
    let r=this.records.get(key);
    if(!r){
      r={key,target,wet:0,giggle:0,sum:0,told:-9,reported:-9,x:target.x,y:target.y,z:target.z,
        tall:target.look?.height??target.height??.224,base:null,shown:0,drip:0,hits:0};
      this.records.set(key,r);
    }
    return r;
  }
  wetness(target){return this.records.get(this.key(target))?.wet??0}
  dry(target,amount){
    const r=this.records.get(this.key(target));
    if(r)r.wet=Math.max(0,r.wet-amount);
  }
  // amount is a share of soaking wet. info: {by,weapon,water,x,y,z}
  soak(target,amount,info={}){
    const {world,targets}=this.kit,{journey}=world;
    let who=target,r=this.record(who);
    const guest=!target.look&&target!==journey;
    if(guest&&info.by){
      const actor=this.recruit(target,r);
      if(actor){who=actor.puppet;r=this.record(who)}
    }
    const actor=who.guest!=null&&this.actors.find(a=>a.puppet===who);
    const before=r.wet;
    r.wet=clamp(r.wet+amount);r.sum+=amount;r.hits++;
    r.x=who.x;r.y=who.y;r.z=who.z;
    if(who===journey)journey.wet=r.wet;
    if(actor)actor.hit(info);
    const drenched=before<1&&r.wet>=1;
    if(this.match?.struck(who,r.wet-before,info))r.reported=this.time;
    if(this.time-r.told>.45||drenched){
      world.emit('soak',{x:info.x??who.x,y:info.y??who.y+.13,z:info.z??who.z,weapon:info.weapon??'water',target:who,
        amount:r.sum,wet:r.wet,first:before===0,drenched,by:info.by??null});
      r.told=this.time;r.sum=0;
    }
    if(info.by===journey&&who!==journey)this.offend(r,who,actor,target.staff);
    return who;
  }
  // Security only minds when somebody did not ask for it.
  offend(r,who,actor,staff){
    if(this.time-r.reported<8||this.match?.running||actor?.state==='fight'||who.crew)return;
    r.reported=this.time;
    const severity=who.guard||staff||actor?.mood==='fist'?1:0;
    this.kit.world.emit('crime',{kind:'soak',severity,x:who.x,z:who.z,victim:who});
  }
  recruit(guest,r){
    const {world,targets}=this.kit;
    if(this.actors.length>=party||guest.gone||guest.staff||world.renderer&&!world.people())return null;
    const look=world.guests?.borrow?.(guest.id);
    if(!look)return null;
    targets.drop(guest.id);
    const actor=new Actor(this,guest,look);
    this.actors.push(actor);
    targets.people.push(actor.puppet);
    // The water moves over to the puppet.
    this.records.delete(guest.id);
    r.key=r.target=actor.puppet;
    this.records.set(actor.puppet,r);
    return actor;
  }
  // Bubbles tickle. Enough of them lift a person off the ground.
  tickle(target,amount,by){
    const {world}=this.kit;
    if(target===world.journey)return;
    let who=target,actor=this.actors.find(a=>a.puppet===target),r=this.record(target);
    if(!target.look&&(actor=this.recruit(target,r))){who=actor.puppet;r=this.record(who)}
    r.giggle+=amount;r.x=who.x;r.y=who.y;r.z=who.z;
    if(!actor)return;
    actor.foe=by;actor.struck=0;
    if(actor.state==='float')return;
    if(r.giggle>=1){
      r.giggle=0;actor.to('float');actor.popped=false;
      world.emit('float',{target:who,x:who.x,y:who.y,z:who.z,by});
    }else if(actor.state!=='laugh'&&actor.state!=='fight')actor.to('laugh');
    else actor.clock=Math.min(actor.clock,1);
  }
  pop(actor){
    const p=actor.puppet,y=p.y+p.lift+.12;
    this.kit.world.emit('burst',{x:p.x,y,z:p.z,weapon:'bubbles',target:p,by:actor.foe});
    this.kit.particles?.({kind:'splash',x:p.x,y,z:p.z,count:26,spread:.42,size:.0042});
    this.kit.particles?.({kind:'bubble',x:p.x,y,z:p.z,count:9,spread:.2});
  }
  say(actor,key){
    const {world}=this.kit,p=actor.puppet;
    if(this.time-this.spoken<(key==='fight'||key==='lost'?1.2:4.2)||Math.hypot(p.x-world.journey.x,p.z-world.journey.z)>1.5)return;
    this.spoken=this.time;
    const all=lines[key];
    world.emit('say',{name:'Guest',text:all[this.turn++%all.length],who:p,x:p.x,y:p.y+.2,z:p.z});
  }
  unseen(p,home){
    const {world}=this.kit;
    if(!world.renderer)return true;
    if(p.seen!==false)return false;
    const {puppets}=world;
    puppets.bound.center.set(home.x,home.y+.11,home.z);puppets.bound.radius=.17;
    return !puppets.frustum.intersectsSphere(puppets.bound);
  }
  release(actor){
    const {world}=this.kit,p=actor.puppet;
    this.kit.disarm(p);
    this.records.delete(p);
    world.puppets.remove(p);
    world.guests?.giveBack?.(actor.id);
    this.actors.splice(this.actors.indexOf(actor),1);
  }
  update(dt){
    this.time+=dt;
    for(let i=this.actors.length-1;i>=0;i--)if(!this.actors[i].update(dt))this.release(this.actors[i]);
    const {world}=this.kit,{journey}=world,sunny=1-(world.U.night?.value??0);
    for(const [key,r] of this.records){
      const {target}=r,live=target===journey||target.look;
      if(live){r.x=target.x;r.y=target.y+(target.lift||0)+(target.air||0);r.z=target.z}
      if(target.look&&!world.puppets.list.has(target)){this.records.delete(key);continue}
      r.wet=Math.max(0,r.wet-dt*(target===journey?.017+.03*sunny:.011+.012*sunny));
      r.giggle=Math.max(0,r.giggle-dt*.14);
      if(target===journey)journey.wet=r.wet;
      else if(target.look)this.darken(r);
      if(r.wet>.22&&Math.abs(r.x-journey.x)<1.7&&Math.abs(r.z-journey.z)<1.7&&(r.drip-=dt)<=0){
        r.drip=.09/r.wet+.12*Math.random();
        const a=Math.random()*6.28,q=.024+.02*Math.random();
        this.kit.particles?.({kind:'water',x:r.x+q*sin(a),y:r.y+r.tall*(.3+.5*Math.random()),z:r.z+q*cos(a),count:1,spread:.012,size:.0022});
        if(Math.random()<.2)this.kit.view?.wet(r.x+.02*sin(a),r.z+.02*cos(a),.026,tap,0,0,.5);
      }
      if(!r.wet&&!r.giggle&&this.time-r.reported>8)this.records.delete(key);
    }
  }
  // Wet cloth is darker. The look keeps the colour when the detail changes.
  darken(r){
    if(Math.abs(r.wet-r.shown)<.03&&(r.wet||!r.shown))return;
    r.shown=r.wet;
    const {look,slot}=r.target,k=1-.46*r.wet;
    r.base??={shirt:list(look.shirt),trousers:list(look.trousers),accent:list(look.accent)};
    for(const [part,name] of parts){
      look[part]=r.base[part].map(c=>c*k);
      slot?.actor[name].fromArray(look[part]);
    }
  }
  // Bubbles around those who float.
  frame(view){
    for(const a of this.actors){
      if(a.state!=='float'||a.clock>=a.life)continue;
      const p=a.puppet,tall=p.look.height,u=clamp(a.clock*2.4),r=tall*.68*(u*(2-u)+.05*sin(a.clock*9)*Math.exp(-a.clock*2));
      view.orb(p.x,p.y+p.lift+tall*.5,p.z,r,0,1,0,1,tap,1,(a.id*.137)%1,.02,1);
    }
  }
  leave(){
    for(const a of [...this.actors])this.release(a);
    for(const r of this.records.values())if(r.base&&r.target.look)for(const [part] of parts)r.target.look[part]=r.base[part];
    this.records.clear();
    this.kit.world.journey.wet=0;
  }
}
const parts=[['shirt','tee'],['trousers','trousers'],['accent','accent']];
const tap=[.62,.86,.96];
