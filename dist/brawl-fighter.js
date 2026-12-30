// One person who can fight: health, breath, blows, blocks, falls and
// getting up. The visitor, guests, security and boxers all use this class.
// What an opponent decides to do is in brawl-mind.js.
import {clamp,mix,sin,cos} from './model.js';
import {Stance,moves,combo,clips,fullCharge,longestCharge} from './stances.js';

const angle=a=>Math.atan2(sin(a),cos(a));
const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export const bearing=(from,to)=>Math.atan2(from.x-to.x,from.z-to.z);
// Where fists land on somebody at arm's length.
const contactGap=.128;

export class Fighter{
  constructor(scene,body,{skill=.4,health=60,style=null,onDown=null,onUp=null,onHit=null,passive=false,name='',southpaw=false,power=1}={}){
    this.scene=scene;this.world=scene.world;this.body=body;
    this.you=body===scene.world.journey;
    this.skill=clamp(skill);this.max=health;
    this.life=health;
    this.style=style;this.name=name;
    this.onDown=onDown;this.onUp=onUp;this.onHit=onHit;
    this.passive=passive;
    this.stance=body.stance=new Stance(body);
    this.stance.southpaw=southpaw;
    this.breath=this.maxBreath=100;
    this.pause=this.stun=this.safe=this.wait=0;
    this.blocking=false;this.blockAge=9;this.blockHeld=0;
    this.move=null;this.chain=0;this.chainAge=9;
    this.loading=-1;
    this.target=null;
    this.fallen=null;     // null, 'falling', 'lying', 'sitting', 'rising'
    this.fallTime=0;this.lie=.35;
    this.beaten=false;this.dizzy=0;
    this.quiet=9;         // seconds since the last blow in either direction
    this.riposte=0;        // a perfect block opens a gap for a strong answer
    this.hostile=false;this.sparring=false;
    this.power=power;      // scales the damage this person does
    this.mind=null;
    this.memory={x:0,z:0,vx:0,vz:0};
    this.blow={x:0,y:0,z:0};
  }
  get x(){return this.body.x}
  get y(){return this.body.y}
  get z(){return this.body.z}
  get health(){return this.you?this.world.player.health:this.life}
  set health(v){if(this.you)this.world.player.health=v;else this.life=v}
  get down(){return this.fallen!==null}
  get busy(){return !!this.move||this.stun>0||this.fallen!==null||this.loading>=0}
  get ready(){return !this.busy&&this.pause<=0}
  get tired(){return this.breath<18}
  get height(){return this.stance.scale}
  distance(p){return dist(this.body,p.body??p)}
  shove(x,z){this.body.push.x+=x;this.body.push.z+=z}

  // --- Attack ----------------------------------------------------------
  // slow stretches the wind-up so that a blow can be seen coming.
  strike(name,{slow=1,charge=0,crisp=false,target=this.target}={}){
    const def=moves[name];
    this.loading=-1;
    const weary=this.breath<12?1.3:1;
    this.stance.play(def,{slow:slow*weary*(crisp?.88:1)});
    this.move={def,charge,crisp,slow:slow*weary,hit:false,done:false,stepped:false};
    this.breath=Math.max(0,this.breath-def.tire*(this.you?.55:.8));
    this.wantBlock(false);
    this.target=target;
    this.chainAge=0;
    this.quiet=0;
    this.scene.swung(this);
    return this.move;
  }
  // Next blow of the visitor's combination.
  next(crisp=false){
    const n=this.chainAge<.62?this.chain:0;
    const low=this.you&&this.world.journey.forward<-.4;
    this.strike(low&&n===1?'gut':combo[n],{crisp});
    this.chain=(n+1)%combo.length;
  }
  load(){
    if(this.loading>=0)return;
    this.loading=0;this.move=null;
    this.stance.play('load');
  }
  release(){
    const charge=clamp((this.loading-.08)/fullCharge);
    this.chain=0;
    this.strike('haymaker',{charge});
  }
  wantBlock(on){
    if(on===this.blocking)return;
    this.blocking=on;this.stance.wantBlock=on?1:0;
    if(on){this.blockAge=0;this.blockHeld=.12}
  }
  // A quick step. dx,dz is a direction in the world.
  dodge(dx,dz){
    if(this.breath<8||this.stun>.12||this.down)return false;
    const n=Math.hypot(dx,dz)||1,h=this.body.heading;
    const side=(dx*cos(h)-dz*sin(h))/n,ahead=(-dx*sin(h)-dz*cos(h))/n;
    const clip=Math.abs(side)>.62?(side<0?'dodgeLeft':'dodgeRight'):ahead>0?'dodgeFore':'dodgeBack';
    this.move=null;this.loading=-1;
    this.stance.play(clip);
    this.shove(dx/n*.92,dz/n*.92);
    this.safe=.27;this.wait=.2;
    this.breath-=this.you?10:14;
    return true;
  }
  // The person a blow reaches at this moment.
  reach(def){
    const {body,scene}=this,s=sin(body.heading),c=cos(body.heading);
    let best=null,close=Infinity;
    for(const f of scene.near(this,def.reach+.06)){
      if(f===this||f.down||f.safe>0||Math.abs(f.y-this.y)>.08)continue;
      if(this.sparring!==f.sparring)continue;
      // Friends pull their punches. A wild swing still goes astray.
      if(!def.smash&&this.hostile&&f.hostile&&f.target===this.target)continue;
      const dx=f.x-this.x,dz=f.z-this.z,ahead=-dx*s-dz*c,side=Math.abs(dx*c-dz*s);
      if(ahead<-.01||ahead>def.reach+.012||side>.062+.05*Number(!!def.smash))continue;
      const score=ahead+side*.6-(f===this.target?.03:0);
      if(score<close){close=score;best=f}
    }
    return best;
  }
  // --- Being hit ---------------------------------------------------------
  // x,z point from the attacker to this person. Returns what happened.
  receive({def,by,x,z,charge=0,crisp=false}){
    const {stance,body,scene}=this,n=Math.hypot(x,z)||1;x/=n;z/=n;
    if(this.down||this.safe>0)return 'missed';
    // 1 when the blow comes from straight ahead.
    const front=x*sin(body.heading)+z*cos(body.heading);
    const side=x*cos(body.heading)-z*sin(body.heading);
    const smash=!!def.smash&&(charge>.55||def.name==='ram');
    let damage=def.damage*(1+1.1*charge)*(crisp?1.28:1)*(by?.power??1);
    if(by&&by.breath<12)damage*=.7;
    const high=def.spot==='body'?.62:.86;
    const spot=this.blow;
    spot.x=this.x-x*.022;spot.z=this.z-z*.022;spot.y=this.y+this.height*high;
    this.quiet=0;
    if(this.blocking&&front>.18){
      const perfect=this.blockAge<.19&&!smash;
      if(perfect){
        this.breath=Math.min(this.maxBreath,this.breath+12);
        by?.stagger(.72,'broken');
        this.riposte=.8;
        scene.tell('block',{...spot,by:by?.body,target:body,power:damage/20,perfect:true});
        this.hold(.07);by?.hold(.11);
        return 'parried';
      }
      this.breath-=damage*1.5*(smash?1.6:1);
      stance.kick('cp',1.6*front);stance.kick('np',1.2);
      this.shove(x*def.push*.55,z*def.push*.55);
      if(this.breath<=0||smash){
        this.breath=Math.max(0,this.breath);
        this.stagger(.85,'broken');
        damage*=.42;
        scene.tell('block',{...spot,by:by?.body,target:body,power:damage/20,broken:true});
      }else{
        damage*=.16;
        this.hold(.035);
        scene.tell('block',{...spot,by:by?.body,target:body,power:damage/20});
      }
      this.hurt(damage,{def,by,x,z,up:0,gentle:true});
      return 'blocked';
    }
    // The hand decides which cheek it lands on.
    const left=(def.hand===0)!==(by?.stance.southpaw||false);
    const torque=(left?-1:1)*(front>0?1:-1);
    const force=.75+damage/26;
    if(front>-.35){
      if(def.spot==='body'){stance.kick('cp',-5*force);stance.kick('hy',-.9*force)}
      else if(def.spot==='chin'){stance.kick('np',15*force);stance.kick('cp',5*force)}
      else if(def.spot==='side'){stance.kick('nw',-torque*17*force);stance.kick('nr',-torque*8*force);stance.kick('cw',-torque*7*force)}
      else{stance.kick('np',11*force);stance.kick('nw',-torque*6*force);stance.kick('cp',3.5*force)}
    }else{stance.kick('np',-9*force);stance.kick('cp',-6*force)}
    stance.kick('nr',side*4*force);
    this.shove(x*def.push,z*def.push);
    this.hold(def.stop*(1+.5*charge));
    this.loading=-1;
    const floored=smash||def.launch&&(crisp||this.breath<28||scene.chance(.3))||
      this.life<this.max*.3&&!this.you&&scene.chance(.25);
    const up=def.launch?def.launch*(.55+.5*charge):.12;
    const lethal=this.health-damage<=0;
    if(!floored&&!lethal){
      const clip=def.spot==='body'||front<-.35?'fold':def.spot==='chin'?'headUp':
        def.spot==='side'?(torque>0!==stance.southpaw?'headTurnRight':'headTurn'):'headBack';
      this.stagger(def.stun*(1+.4*charge)*(this.you?.62:1.12-.45*this.skill),clip);
    }
    scene.tell('hit',{...spot,by:by?.body,target:body,power:clamp(damage/30),damage,spot:def.spot,crisp});
    this.hurt(damage,{def,by,x,z,up,floored,force:def.push*(1.05+.35*charge)});
    return 'hit';
  }
  hold(seconds){this.pause=Math.max(this.pause,seconds)}
  stagger(seconds,clip){
    this.mind?.stagger();
    this.move=null;this.loading=-1;
    this.wantBlock(false);
    this.stun=Math.max(this.stun,seconds);
    if(!this.stance.armed)this.stance.play(clip,{rate:clamp(clips[clip].end/Math.max(.24,seconds+.12),.6,1.7)});
  }
  // Take damage from anything. Falls over when asked to, or at zero.
  hurt(amount,{by=null,x=0,z=0,up=0,force=.3,floored=false,gentle=false,cause=null}={}){
    if(this.world.reduced&&this.you)force*=.6;
    const before=this.health;
    this.health=Math.max(0,before-amount);
    this.quiet=0;
    this.onHit?.(this,by,amount);
    if(this.health<=0&&before>0)this.knockout({by,x,z,up,force,gentle,cause});
    else if(floored)this.fall({x:x*force,z:z*force,up,spin:this.scene.random(-1.5,1.5)},this.you?.25:.35+.5*this.scene.random());
  }
  knockout({by,x,z,up,force,cause}){
    this.beaten=true;
    this.fall({x:x*Math.max(.34,force),z:z*Math.max(.34,force),up:Math.max(.14,up),spin:this.scene.random(-2.4,2.4)},this.you?1:1.1);
    this.scene.floored(this,by,cause);
  }
  // Direction times speed, lift and turn, then how long to lie there.
  fall(blow,lie=.5){
    const {body,scene,memory}=this,doll=scene.doll(this);
    // A fallen opponent stops thinking until they get up. Give back
    // their turn now and discard any follow-up they were about to throw.
    this.mind?.interrupt();
    this.move=null;this.stun=0;this.loading=-1;this.wantBlock(false);
    this.target=this.beaten?null:this.target;
    if(this.stance.ragdoll){
      // Already falling. Knock the same ragdoll on.
      this.stance.ragdoll.shove(blow.x*.8,blow.z*.8,blow.up*.7);
      this.fallen='falling';this.lie=Math.max(this.lie,lie);
      return;
    }
    this.stance.fall(doll,{x:memory.vx+body.push.x*.4,y:body.up||0,z:memory.vz+body.push.z*.4},blow,this.body.look?.seed??scene.random());
    body.push.x=body.push.z=0;body.vx=body.vz=0;
    if(body.up!=null){body.up=0;body.air=0}
    this.fallen='falling';this.fallTime=0;this.lie=lie;
    if(this.you)scene.youFell(this);
    else body.down=1;
  }
  // Get up now, from wherever the ragdoll ended.
  rise(how='rise'){
    const {stance,scene}=this;
    if(!stance.ragdoll)return;
    const doll=stance.ragdoll;
    const quick=this.you||this.skill>.7;
    if(how==='sit'){stance.land('sit');this.fallen='sitting'}
    else{
      stance.land(back=>quick?(back?'quickBack':'quickFront'):back?'riseBack':'riseFront');
      this.fallen='rising';
    }
    this.fallTime=0;
    scene.free(doll);
  }
  stand(){
    this.stance.play('riseSit');
    this.fallen='rising';this.fallTime=0;
  }
  up(){
    this.fallen=null;this.body.down=0;
    this.safe=.25;this.pause=0;
    this.onUp?.(this);
    if(this.you)this.scene.youRose(this);
  }
  // --- Time --------------------------------------------------------------
  update(dt){
    const {body,stance,memory}=this;
    this.quiet+=dt;this.chainAge+=dt;this.fallTime+=dt;
    this.safe=Math.max(0,this.safe-dt);this.wait=Math.max(0,this.wait-dt);
    this.riposte=Math.max(0,this.riposte-dt);
    if(this.blocking)this.blockAge+=dt;
    if(!stance.ragdoll){
      const k=1-Math.exp(-12*dt);
      memory.vx=mix(memory.vx,clamp((body.x-memory.x)/dt,-1.4,1.4),k);
      memory.vz=mix(memory.vz,clamp((body.z-memory.z)/dt,-1.4,1.4),k);
      if(Math.hypot(body.x-memory.x,body.z-memory.z)>.4)memory.vx=memory.vz=0;
    }
    memory.x=body.x;memory.z=body.z;
    const calm=this.move||this.blocking?0:this.quiet<.5?.35:1;
    this.breath=Math.min(this.maxBreath,this.breath+dt*calm*(this.you?26:11+9*this.skill));
    stance.tired=clamp(1.25-this.breath/42);
    if(stance.ragdoll){
      this.tumble(dt);
      stance.update(dt);
      return;
    }
    if(this.pause>0){
      this.pause-=dt;
      return;
    }
    this.stun=Math.max(0,this.stun-dt);
    if(this.loading>=0){
      this.loading+=dt;
      if(this.loading>longestCharge)this.release();
    }
    const {move}=this;
    if(move&&stance.track===move.def){
      const before=stance.local();
      this.lunge(move,dt);
      stance.update(dt);
      const now=stance.track===move.def?stance.local():9;
      this.contact(move,before,now);
      if(this.move===move&&(now>=move.def.end||move.done&&now>=move.def.chain&&!this.you)){this.move=null;this.chainAge=0}
    }else{
      if(move)this.move=null;
      stance.update(dt);
    }
    if(this.fallen==='rising'&&!stance.track?.ground)this.up();
    if(this.dizzy>0)this.dizzy=Math.max(0,this.dizzy-dt);
  }
  // Close the last bit of distance while the arm goes out.
  lunge(move,dt){
    const {def}=move,{stance,body}=this;
    const until=def.hit*stance.slow-stance.t;
    if(def.sweep){
      if(stance.local()<def.sweep){
        const h=body.heading;
        const k=1-Math.exp(-20*dt);
        body.push.x=mix(body.push.x,-sin(h)*.62,k);body.push.z=mix(body.push.z,-cos(h)*.62,k);
      }
      return;
    }
    const {target}=this;
    if(!target||target.down){
      if(!move.stepped){move.stepped=true;this.shove(-sin(body.heading)*.17,-cos(body.heading)*.17)}
      return;
    }
    if(until<=0||move.hit)return;
    const d=this.distance(target),gap=d-contactGap-(def.reach-.15)*.4;
    const want=clamp(gap/Math.max(until,.03),-.25,this.you?1.15:.85);
    if(d>.36)return;
    const dx=(target.x-this.x)/Math.max(d,.001),dz=(target.z-this.z)/Math.max(d,.001),k=1-Math.exp(-34*dt);
    body.push.x=mix(body.push.x,dx*want,k);body.push.z=mix(body.push.z,dz*want,k);
    const turn=angle(bearing(this,target)-body.heading);
    if(!this.you)body.heading=body.yaw=angle(body.heading+clamp(turn,-7*dt,7*dt));
  }
  contact(move,before,now){
    const {def}=move;
    const last=def.sweep??def.hit+.05;
    if(move.done||now<def.hit)return;
    if(before>last){
      move.done=true;
      if(!move.hit)this.scene.missed(this,move);
      return;
    }
    const victim=this.reach(def)??this.scene.reachOut(this,def);
    if(!victim){if(now>last){move.done=true;if(!move.hit)this.scene.missed(this,move)}return}
    move.hit=true;move.done=true;
    this.scene.land(this,victim,move);
  }
  tumble(dt){
    const {stance,body,scene}=this,doll=stance.ragdoll;
    const before=doll.impact;
    doll.impact=0;
    doll.step(dt);
    if(doll.impact>.55&&this.thud!==true){this.thud=true;scene.thump(this,doll.impact)}
    if(before>.55&&doll.impact<.1)this.thud=false;
    // The person is where the hips are, so cameras and radars follow.
    const hips=doll.hips(this.blow),k=1-Math.exp(-13*dt);
    body.x+=(hips.x-body.x)*k;body.z+=(hips.z-body.z)*k;
    body.y=mix(body.y,body.field.floor(doll.homeX,doll.homeZ),k);
    if(body.look)body.speed=0;
    body.vx=body.vz=0;
    if(this.fallen==='falling'&&(doll.asleep||doll.quiet>.02||this.fallTime>2.1&&doll.touched>.3||this.fallTime>4)){this.fallen='lying';this.fallTime=0}
    if(this.fallen==='lying'&&this.fallTime>this.lie)scene.rested(this);
  }
  // Get a person back on their feet at once, for a scene change.
  reset(){
    const {stance,body}=this;
    if(stance.ragdoll)this.scene.free(stance.ragdoll);
    stance.ragdoll=stance.track=stance.anchor=null;stance.mix=1;
    stance.wantGuard=stance.guard=stance.weight=stance.lower=0;
    for(const n in stance.jolt)stance.jolt[n].x=stance.jolt[n].v=0;
    this.wantBlock(false);stance.block=0;
    body.fist=0;body.down=0;
    this.move=this.target=this.fallen=null;this.loading=-1;
    this.pause=this.stun=this.dizzy=0;this.beaten=false;
  }
}
