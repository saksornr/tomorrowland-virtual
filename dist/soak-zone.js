// Splash Zone: a friendly Blue vs Coral water-fight arena on the west plaza,
// complete with two crew refill tubs, corner banners and AI opponents.
import {T,Batch,TAU,alloy,cos,paint,sides,sin} from './model.js';
import {glints,lightField} from './lighting.js';
import {Brain} from './soak-brain.js';
import {obstacle} from './job-rules.js';

export const arena={
  x:-4.0,z:3.0,w:1.2,d:0.9,
  duration:45,targetScore:100,
  rewardWin:30,rewardBest:5,rewardDraw:15,rewardPlay:6
};
export const tubs=[
  {id:'tubBlue',name:'Blue Crew Tub',kind:'tub',x:-5.0,z:3.0,yaw:-Math.PI/2,side:0,color:'#3a9aff'},
  {id:'tubCoral',name:'Coral Crew Tub',kind:'tub',x:-3.0,z:3.0,yaw:Math.PI/2,side:1,color:'#ff5a45'}
];
const blueLooks={face:3,hair:5,seed:71,height:.222,shirt:0x1c6fd6,trousers:0x1d2b44,accent:0x66dcff,shades:true};
const coralLooks=[
  {face:11,hair:1,seed:83,height:.22,shirt:0xe8503c,trousers:0x392528,accent:0xffd27a,shades:false},
  {face:22,hair:7,seed:97,height:.224,shirt:0xf25b42,trousers:0x2b2430,accent:0xfff3dc,shades:true}
];
const coverSpots=[
  {x:-4.35,z:2.55,r:.06},
  {x:-3.65,z:3.45,r:.06}
];

function buildArenaProps(world){
  const b=new Batch(6000),y=world.field.floor(arena.x,arena.z)||1.042;
  const q=b.root.at(arena.x,y,arena.z),steel=alloy(0xb9c4cb),white=paint(0xfff6e2,18);
  const blue=paint(0x1c6fd6,24),coral=paint(0xe8503c,24);
  // Four slim corner posts with glowing bulbs and team colours.
  for(const sx of sides)for(const sz of sides){
    const col=sx<0?blue:coral,px=sx*arena.w,pz=sz*arena.d;
    q.cyl(col,px,.018,pz,.045,.04,.036,16);
    q.rod(steel,[px,.03,pz],[px,.36,pz],.009,.007,10);
    q.bulb(px,.38,pz,sx<0?0x5cc4ff:0xff7459,.018,.08,.5,2);
    // Low pennant flag pointing inward along x.
    q.patch(col,4,2,(u,v)=>[px-sx*.1*u,.28+.06*v*(1-u*.7),pz]);
    q.light(px,.38,pz,sx<0?0x5cc4ff:0xff7459,.22,.5);
  }
  // Subtle painted boundary dashes on the ground.
  for(let i=-4;i<=4;i++){
    q.box(i<0?blue:i>0?coral:white,i*.25,.0025,-arena.d,.14,.003,.014);
    q.box(i<0?blue:i>0?coral:white,i*.25,.0025,arena.d,.14,.003,.014);
  }
  // Two low splash-zone marker buoys used as AI cover hints.
  for(const [i,c] of coverSpots.entries()){
    const cx=c.x-arena.x,cz=c.z-arena.z,col=i?coral:blue;
    q.cyl(col,cx,.055,cz,.05,.048,.11,18);
    q.ring(white,cx,.065,cz,.05,.009,false,20);
    q.cyl(col,cx,.112,cz,.048,.025,.014,18);
  }
  b.finish();
  world.lights.illuminate(b);
  if(b.lights.length){
    const a=b.geometry.attributes.spill.array.slice();
    lightField(b.lights).illuminate(b);
    const d=b.geometry.attributes.spill.array;
    for(let i=0;i<d.length;i++)d[i]=Math.min(255,Math.hypot(a[i],d[i]));
  }
  const group=new T.Group();
  group.add(new T.Mesh(b.geometry,world.material));
  if(b.flashes.length)group.add(glints(b.flashes,world.U));
  return group;
}

export class Zone{
  constructor(kit){
    this.kit=kit;
    this.blueTub=kit.refills.add({...tubs[0]});
    this.coralTub=kit.refills.add({...tubs[1]});
    this.best=0;
    this.running=false;
    this.resting=false;
    this.cooldown=0;
    this.timer=0;
    this.score=0;
    this.other=0;
    this.team=[];
    this.rivals=[];
    this.props=null;
    this.mark={x:arena.x,z:arena.z,color:'#e63f6d',size:1.1,label:'Splash Zone'};
    this.match=null;
  }
  load(best){
    if(Number.isFinite(best)&&best>=0)this.best=Math.round(best);
  }
  enter(){
    this.kit.people.match=null;
    if(!this.props){
      this.props=buildArenaProps(this.kit.world);
      this.kit.world.parent.add(this.props);
    }
    this.props.visible=true;
  }
  leave(){
    if(this.running)this.stop('cancelled');
    if(this.props)this.props.visible=false;
    this.kit.people.match=null;
  }
  near(body){
    const y=this.kit.world.field.floor(arena.x,arena.z);
    if(Math.abs(y-body.y)>.24)return Infinity;
    return Math.hypot(body.x-arena.x,body.z-arena.z);
  }
  offer(body){
    if(this.running){
      const d=this.near(body);
      if(d<1.6)return {label:'Leave Splash Zone',distance:d,priority:.2,use:()=>this.stop('left')};
      return null;
    }
    if(this.resting)return null;
    const d=this.near(body);
    if(d>1.4||!body.walking||obstacle(this.kit.world))return null;
    return {label:'Start Splash Zone',distance:d,priority:.55,use:()=>this.start()};
  }
  spawnCrew(look,x,z,heading,crew,weapon,tub,skill){
    const {world}=this.kit;
    const at=world.field.nearest(x,z,.35)??{x,z};
    const p=world.puppets.spawn({...look});
    p.crew=crew;
    p.place(at.x,at.z,heading);
    p.y=world.field.floor(at.x,at.z);
    const gun=this.kit.arm(p,weapon);
    gun.tank(weapon).level=1;
    const brain=new Brain(world,p,gun,{skill,bounds:arena,cover:coverSpots});
    brain.tub=tub;
    return {puppet:p,gun,brain,crew,home:{x:at.x,z:at.z,heading}};
  }
  start(){
    if(this.running||!this.kit.world.enabled||!this.kit.world.journey.walking||obstacle(this.kit.world))return false;
    const {world,gun,owned,people}=this.kit;
    // Equip a wet toy if the player walked in bare-handed.
    if(gun.wanted==='hands'){
      const preferred=['cannon','triple','pump','balloon','bubbles','pistol'].find(id=>owned.has(id))??'pistol';
      this.kit.equip(preferred);
    }
    this.running=true;
    this.resting=false;
    this.timer=arena.duration;
    this.score=0;
    this.other=0;
    people.match=this;
    people.dry(world.journey,1);
    const ally=this.spawnCrew(blueLooks,arena.x-.6,arena.z+.35,-Math.PI/2,'blue','pistol',this.blueTub,.52);
    const r0=this.spawnCrew(coralLooks[0],arena.x+.6,arena.z-.3,Math.PI/2,'coral','pistol',this.coralTub,.46);
    const r1=this.spawnCrew(coralLooks[1],arena.x+.65,arena.z+.3,Math.PI/2,'coral','pump',this.coralTub,.42);
    this.team=[ally];
    this.rivals=[r0,r1];
    this.syncMatch();
    world.emit('game',{id:'splashZone',title:'Splash Zone',state:'started'});
    world.toast('Splash Zone! Soak the Coral crew');
    return true;
  }
  stop(reason='ended'){
    if(!this.running)return false;
    const {world,people}=this.kit;
    this.running=false;
    this.resting=true;
    this.cooldown=2.2;
    people.match=null;
    const score=Math.round(this.score),other=Math.round(this.other);
    let reward=0,won=false;
    if(reason==='done'||reason==='time'||reason==='score'){
      won=score>other;
      const newBest=score>this.best;
      if(newBest)this.best=score;
      reward=won?arena.rewardWin:score===other?arena.rewardDraw:arena.rewardPlay;
      if(newBest&&score>0)reward+=arena.rewardBest;
      reward=score?this.kit.prizes.take(reward):0;
      if(reward>0)world.pay(reward,'Splash Zone');
      world.emit('game',{id:'splashZone',title:'Splash Zone',state:'done',score,other,best:this.best,reward,won});
      world.toast(won?'Splash Zone win! '+score+'–'+other+' (+'+reward+' coins)':
        score===other?'Splash Zone draw! '+score+'–'+other:'Coral crew wins '+other+'–'+score);
      world.save();
    }else{
      world.emit('game',{id:'splashZone',title:'Splash Zone',state:'failed',score,other,best:this.best,reward:0});
    }
    for(const m of [...this.team,...this.rivals]){
      this.kit.disarm(m.puppet);
      world.puppets.remove(m.puppet);
    }
    this.team.length=0;
    this.rivals.length=0;
    this.match=null;
    return true;
  }
  // Called by People.soak() while this match is active. Returning true marks
  // the hit as part of the match so security ignores it.
  struck(who,delta,info={}){
    if(!this.running||!(delta>0))return false;
    const {journey}=this.kit.world;
    const isCoral=this.rivals.some(r=>r.puppet===who);
    const isBlue=who===journey||this.team.some(t=>t.puppet===who);
    if(!isCoral&&!isBlue)return false;
    const pts=Math.max(1,Math.round(delta*40));
    if(isCoral){
      this.score=Math.min(arena.targetScore,this.score+pts);
      if(this.kit.people.wetness(who)>=1){
        this.score=Math.min(arena.targetScore,this.score+10);
        this.kit.people.dry(who,1);
      }
      if(this.score>=arena.targetScore)this.stop('score');
    }else if(isBlue){
      this.other=Math.min(arena.targetScore,this.other+pts);
      if(this.kit.people.wetness(who)>=1){
        this.other=Math.min(arena.targetScore,this.other+10);
        this.kit.people.dry(who,1);
      }
      if(this.other>=arena.targetScore)this.stop('score');
    }
    this.syncMatch();
    return true;
  }
  syncMatch(){
    if(!this.running){this.match=null;return}
    this.match={running:true,title:'Splash Zone',objective:'Soak the Coral crew',
      timer:this.timer,score:Math.round(this.score),total:arena.targetScore,other:Math.round(this.other)};
  }
  update(dt){
    if(this.resting){
      this.cooldown-=dt;
      if(this.cooldown<=0)this.resting=false;
    }
    if(!this.running)return;
    const {journey}=this.kit.world;
    this.timer-=dt;
    if(this.timer<=0){this.timer=0;this.stop('time');return}
    // End cleanly if player wandered far away.
    if(Math.hypot(journey.x-arena.x,journey.z-arena.z)>4.2){this.stop('left');return}
    const blueTargets=[journey,...this.team.map(t=>t.puppet)];
    const coralTargets=this.rivals.map(r=>r.puppet);
    for(const a of this.team){
      a.brain.foe=closest(a.puppet,coralTargets);
      a.brain.update(dt);
    }
    for(const r of this.rivals){
      r.brain.foe=closest(r.puppet,blueTargets);
      r.brain.update(dt);
    }
    this.syncMatch();
  }
  frame(camera,quality,time){
    if(this.props)this.props.visible=Math.hypot(camera.position.x-arena.x,camera.position.z-arena.z)<[7,10,15][quality];
  }
}
function closest(from,list){
  let best=null,dist=Infinity;
  for(const p of list){
    const d=Math.hypot(p.x-from.x,p.z-from.z);
    if(d<dist){dist=d;best=p}
  }
  return best;
}
