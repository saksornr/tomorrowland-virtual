// Guests who were pulled out of the audience by a punch, a splash or a
// bicycle. Each is a puppet with the same looks. They react in their own
// way and always end up back where they were standing.
import {clamp,sin,cos} from './model.js';
import {behindPlayer} from './puppet.js';
import {bearing} from './brawl-fighter.js';
import {styleFor,travel} from './brawl-mind.js';
import {line} from './brawl-lines.js';

const angle=a=>Math.atan2(sin(a),cos(a));
const noise=(seed,k)=>Math.abs(sin(seed*78.233+k*37.719)*43758.5453)%1;
// People who can take part in one fight, and guests away at the same time.
export const mostOpponents=5,mostGuests=12;

export class Crowd{
  constructor(scene){this.scene=scene;this.list=[];this.near=[]}
  get world(){return this.scene.world}
  // g comes from guests.around(), or is only an id.
  pull(g,mood='startled'){
    const {scene,world}=this;
    if(this.list.length>=mostGuests){
      // Make room with whoever is only on the way home.
      const old=this.list.find(p=>p.mood==='home'&&behindPlayer(world.journey,p.puppet))??this.list.find(p=>p.mood==='home');
      if(!old)return null;
      this.restore(old);
    }
    const look=world.guests?.borrow?.(g.id??g);
    if(!look)return null;
    const puppet=world.puppets.spawn(look);
    puppet.place(look.x,look.z,look.heading);
    const {seed}=look,skill=clamp(.12+.6*noise(seed,1));
    const fighter=scene.add(puppet,{skill,health:34+30*noise(seed,2),power:.55+.35*skill,style:styleFor(seed),southpaw:noise(seed,3)<.13});
    const person={id:look.id,fighter,puppet,home:{x:look.x,z:look.z,heading:look.heading},mood,time:0,
      nature:noise(seed,4),hits:0,wait:0,stuck:0,detour:0,tries:0,way:1};
    fighter.owner=person;
    this.list.push(person);
    return fighter;
  }
  // Places left in the fight against the visitor.
  get room(){
    const {scene}=this;
    return mostOpponents-scene.count(scene.you)-this.list.filter(p=>p.mood==='coming').length;
  }
  // A blow landed on o.
  struck(o,by,result){
    const p=o.owner;
    if(!p||result!=='hit'||o.beaten)return;
    p.hits++;
    if(p.mood==='fight'||p.mood==='startled')return;
    // Even good humour and the way home have their limits.
    if(p.mood==='laugh'&&p.hits>1||p.mood==='home')this.set(p,p.nature>.3&&this.room>0?'fight':'flee');
  }
  set(p,mood){
    const {scene}=this,f=p.fighter;
    if(p.mood===mood)return;
    p.mood=mood;p.time=0;p.wait=0;p.tries=0;p.detour=0;
    f.stance.stop();
    if(mood==='fight'){
      scene.engage(f);
      scene.say(f.body,line('fight',scene.random()));
      this.rally(p);
    }else{
      scene.disengage(f);
      if(mood==='laugh')scene.say(f.body,line('laugh',scene.random()));
      if(mood==='flee')scene.say(f.body,line('flee',scene.random()));
    }
  }
  // Friends who stand close by sometimes come along.
  rally(p){
    const {scene,world,near}=this;
    let {room}=this;
    if(room<=0||p.nature<.55||!world.guests?.around)return;
    let asked=0;
    for(const g of world.guests.around(p.puppet.x,p.puppet.z,.62,p.puppet.y,near)){
      if(room<=0||asked>=8)break;
      asked++;
      if(g.staff||g.distance<.02||!scene.chance(.3))continue;
      const f=this.pull(g,'coming');
      if(!f)continue;
      room--;
      f.owner.wait=scene.random(.35,1.3);
      f.owner.speaks=asked<3;
    }
  }
  beaten(f,by){
    const p=f.owner;
    if(p){p.mood='beaten';p.time=0}
    // The others are proud of themselves when the visitor goes down.
    if(f.you)for(const o of this.list)if(o.mood==='fight'){
      o.fighter.stance.play('cheer');
      if(by===o.fighter)this.scene.say(o.puppet,line('proud',this.scene.random()));
    }
  }
  // Everybody lets go, for example when the visitor wakes up elsewhere.
  scatter(){for(const p of this.list)if(p.mood!=='beaten')this.set(p,'home')}
  update(dt){
    for(let i=this.list.length-1;i>=0;i--)this.advance(this.list[i],dt);
  }
  advance(p,dt){
    const {scene,world}=this,f=p.fighter,{puppet,home}=p,{stance}=f,you=world.journey;
    p.time+=dt;
    if(f.down){p.fell=true;return}
    if(f.pause>0)return;
    const d=scene.world.distance(puppet);
    // Far away and out of the picture nobody has to walk home.
    if(d>3.6&&p.mood!=='fight'&&p.time>1.5&&this.unseen(puppet,home)&&world.distance(home)>3){this.restore(p);return}
    switch(p.mood){
      case 'startled':
        // The first reaction plays out. Then they make up their mind.
        puppet.strafe(0,0,0,dt);
        if(f.stun>0||stance.track&&p.time<.9)return;
        if(!p.hits&&p.time>1.2){this.set(p,'home');return}
        if(!p.hits)return;
        if(p.nature<.36)this.set(p,'flee');
        else if(p.nature<.56&&!p.fell)this.set(p,'laugh');
        else if(this.room>0)this.set(p,'fight');
        else this.set(p,'flee');
        return;
      case 'spilled':
        // Knocked over by something other than a fist.
        puppet.strafe(0,0,0,dt);
        if(!p.fell&&p.time<.3)return;
        turn(puppet,you,dt);
        if(!p.shook){p.shook=true;stance.play('shake');scene.say(puppet,line('ouch',scene.random()))}
        else if(!stance.track)this.set(p,'home');
        return;
      case 'coming':
        puppet.strafe(0,0,0,dt);
        turn(puppet,you,dt);
        if(p.time<p.wait)return;
        if(p.speaks)scene.say(puppet,line('join',scene.random()));
        p.mood='fight';p.time=0;
        scene.engage(f);
        return;
      case 'fight':{
        // Chasing gets boring when the visitor is gone.
        p.wait=d>1.5||you.mode!=='walk'?p.wait+dt:Math.max(0,p.wait-dt*2);
        if(d>4||p.wait>5){
          this.set(p,'home');
          stance.play('shake');
          if(d<4)scene.say(puppet,line('shake',scene.random()));
        }
        return;
      }
      case 'laugh':
        puppet.strafe(0,0,0,dt);
        turn(puppet,you,dt);
        if(!p.wait){p.wait=1;stance.play('laugh')}
        else if(p.wait===1&&!stance.track){p.wait=2;stance.play('rub')}
        else if(p.wait===2&&!stance.track)this.set(p,'home');
        return;
      case 'flee':{
        if(!stance.track&&d<2.6)stance.play('panic');
        if(p.time>7||d>3.2){
          if(stance.playing==='panic')stance.stop(.5);
          puppet.move(0,0,0,dt);
          // Wait until the visitor has lost interest.
          if(p.time>(d<1.2?16:9))this.set(p,'home');
          else if(d<1)p.time=Math.min(p.time,5);
          return;
        }
        // Away from the visitor, but not into a wall.
        const away=Math.atan2(puppet.x-you.x,puppet.z-you.z)+.5*sin(p.time*.9+p.nature*9);
        travel(p,puppet,{x:puppet.x+sin(away),z:puppet.z+cos(away)},.5,dt,scene);
        return;
      }
      case 'beaten':
        // Up again after sitting it out.
        f.beaten=false;f.life=f.max*.5;
        scene.disengage(f);
        p.mood='home';p.time=0;p.wait=0;p.tries=0;
        return;
      case 'home':{
        if(stance.track&&!stance.track.upper){puppet.strafe(0,0,0,dt);turn(puppet,you,dt);return}
        const gap=Math.hypot(home.x-puppet.x,home.z-puppet.z);
        if(gap>.035){
          travel(p,puppet,home,gap>2.5?.4:.215,dt,scene);
          // Blocked, or a long way: finish the walk while nobody looks.
          if((p.tries>5||p.time>14)&&this.unseen(puppet,home))this.restore(p);
          else if(p.tries>14||p.time>70)this.restore(p);
          return;
        }
        puppet.move(0,0,0,dt);
        puppet.heading=puppet.yaw=puppet.heading+clamp(angle(home.heading-puppet.heading),-4*dt,4*dt);
        p.wait+=dt;
        if(this.unseen(puppet,home)||p.wait>3)this.restore(p);
      }
    }
  }
  // Nobody notices the change from here.
  unseen(puppet,home){
    const {world}=this;
    return behindPlayer(world.journey,puppet)&&behindPlayer(world.journey,home);
  }
  restore(p){
    const {scene,world}=this,i=this.list.indexOf(p);
    if(i<0)return;
    this.list.splice(i,1);
    scene.remove(p.fighter);
    world.puppets.remove(p.puppet);
    world.guests?.giveBack?.(p.id);
  }
  clear(){for(const p of [...this.list])this.restore(p)}
}
function turn(puppet,target,dt){
  const off=angle(bearing(puppet,target)-puppet.heading);
  puppet.heading=puppet.yaw=puppet.heading+off*(1-Math.exp(-7*dt));
}
