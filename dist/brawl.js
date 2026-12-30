// Fist fights in Free Roam. Cartoon rules: people see stars, sit down, wave
// a hand and walk home. Nobody is hurt.
//
// Other systems use `world.byId.brawl`:
//
//   fighter(puppet,{skill,health,style,name,onDown,onUp,onHit,southpaw})
//       Give a puppet the ability to fight. skill runs from 0 to 1, style
//       is one of brawler jabber wall swinger dancer champion guard.
//       Returns the fighter: health, max, down, beaten, busy, strike(name).
//       onDown(fighter,by) runs when their health is gone. They sit up
//       dizzy, stand after a few seconds and call onUp(fighter).
//   engage(puppet,target=journey)   Start a fight. From here on the system
//       walks the puppet. Calls fighter() first if that was not done.
//   disengage(puppet)               Stop, and leave walking to the owner.
//   dismiss(puppet)                 Forget the puppet before removing it.
//   tumble(who,{x,z,force,up,damage,by,cause})
//       Knock over a puppet or the visitor (pass world.journey). x,z is
//       where the blow comes from, force the speed they fly off with, up the
//       speed upwards, all in units per second. While a puppet lies there,
//       puppet.down is above 0 and its owner must not move it.
//   topple(guestId,{...})           The same for somebody in the crowd.
//       Returns their puppet, or null if they cannot be borrowed.
//   hurt(amount,{x,z,force,by,cause})   Take health from the visitor.
//   heal(amount)
//   stamina, maxStamina, combo, target, opponents, fighting
//
// Events: punch, hit, block, knockout, crime, down, recovered as in
// docs/sandbox.md. hit adds damage, spot and crisp, block adds perfect and
// broken. `thud` {x,y,z,power} is somebody landing on the ground, `bell`
// {x,z,count} comes from the ring and `say` {name,text,who} is speech.
import {paceFactor} from './island-pace.js';
import {clamp,sin,cos} from './model.js';
import {Fighter,bearing} from './brawl-fighter.js';
import {Mind} from './brawl-mind.js';
import {Ragdoll} from './ragdoll.js';
import {Crowd} from './brawl-crowd.js';
import {aidTents} from './brawl-tents.js';
import {boxingRing} from './brawl-ring.js';
import {line} from './brawl-lines.js';
import {residents} from './leads.js';

const angle=a=>Math.atan2(sin(a),cos(a));
const dolls=6;
// Seconds on the ground before the screen is dark enough to move somebody.
const blackout=2.7;
const bill=25;

export const brawl=world=>{
  const {journey,field,player}=world;
  const fighters=[],slow=paceFactor(world);
  const scene={
    world,field,fighters,
    pool:Array.from({length:dolls},()=>({doll:new Ragdoll(field),owner:null})),
    attackers:new Map(),
    random(a=1,b=null){return b===null?a*Math.random():a+(b-a)*Math.random()},
    chance:p=>Math.random()<p,
    near,count,angle:spread,turn,yield:release,
    swung,land,missed,tell,thump,floored,rested,doll,free,youFell,youRose,
    add,remove,find,engage,disengage,say,burst,crime
  };
  const you=scene.you=add(journey,{skill:.8,health:player.max});
  const crowd=new Crowd(scene);
  const tents=aidTents(world);
  const ring=boxingRing(scene);
  const nearby=[];
  let holding=false,held=0,queue=0,crisp=false,guarding=false,stick=false;
  let combo=0,comboTime=0,wasFirst=null,knocked=null,stars=0;

  // --- Everybody who can fight -------------------------------------------
  function add(body,options={}){
    const f=new Fighter(scene,body,options);
    fighters.push(f);
    body.fighter=f;
    return f;
  }
  function find(body){return body?.fighter instanceof Fighter?body.fighter:null}
  function remove(f){
    f.reset();
    release(f);
    scene.attackers.delete(f);
    const i=fighters.indexOf(f);
    if(i>=0)fighters.splice(i,1);
    for(const o of fighters)if(o.target===f)o.target=null;
    if(f.body.fighter===f)f.body.fighter=null;
    if(f.body.stance===f.stance)f.body.stance=null;
  }
  function near(f,range){
    nearby.length=0;
    for(const o of fighters)if(o!==f&&o.body.visible!==false&&f.distance(o)<range)nearby.push(o);
    return nearby;
  }
  function count(foe){let n=0;for(const f of fighters)n+=Number(f.hostile&&!f.beaten&&f.target===foe);return n}
  function engage(f,target=you){
    if(f.beaten)return;
    f.mind??=new Mind(f);
    if(f.target!==target)f.mind.interrupt();
    f.target=target;f.hostile=true;
    f.stance.wantGuard=1;
  }
  function disengage(f){
    f.mind?.interrupt();
    f.hostile=false;f.target=null;f.wantBlock(false);
    f.stance.wantGuard=0;
  }
  // Only some may attack at the same time. The rest wait and circle.
  function turn(foe,f){
    let set=scene.attackers.get(foe);
    if(!set)scene.attackers.set(foe,set=new Set());
    for(const o of set)if(o.down||o.beaten||!o.hostile||o.target!==foe)set.delete(o);
    if(set.has(f))return true;
    if(set.size>=(count(foe)>3?2:1))return false;
    set.add(f);
    return true;
  }
  function release(f){for(const set of scene.attackers.values())set.delete(f)}
  // Drift around the opponent and spread out evenly.
  function spread(foe,mind,dt){
    const f=mind.fighter,a=Math.atan2(f.x-foe.x,f.z-foe.z);
    let push=0;
    for(const o of fighters){
      if(o===f||o.target!==foe||!o.hostile||o.beaten)continue;
      const d=angle(a-Math.atan2(o.x-foe.x,o.z-foe.z));
      if(Math.abs(d)<1.15)push+=(d<0?-1:1)*(1.15-Math.abs(d));
    }
    mind.turning-=dt;
    if(mind.turning<0){mind.turning=scene.random(1.2,3.4);mind.drift=scene.random(-1,1)}
    return a+clamp(push,-1,1)*.8+mind.drift*.42;
  }

  // --- What happens to a blow --------------------------------------------
  function swung(f){
    world.emit('punch',{x:f.x,y:f.y+f.height*.8,z:f.z,by:f.body,target:f.target?.body??null,power:f.move.def.damage/20,name:f.move.def.name});
    for(const o of near(f,.34))if(o.mind&&o.hostile)o.mind.warn(f);
  }
  // Nobody known is in the way. Perhaps a passer-by is.
  function reachOut(f,def){
    if(!f.you||f.sparring)return null;
    const s=sin(f.body.heading),c=cos(f.body.heading);
    const g=seek(f.x-s*.09,f.z-c*.09,.085,g=>-(g.x-f.x)*s-(g.z-f.z)*c<def.reach+.01);
    return g?take(g):null;
  }
  scene.reachOut=reachOut;
  function land(f,o,move){
    const {def,charge}=move;
    const dx=o.x-f.x,dz=o.z-f.z;
    const innocent=f.you&&!o.hostile&&!o.sparring;
    const result=o.receive({def,by:f,x:dx,z:dz,charge,crisp:move.crisp||f.riposte>0});
    if(result==='missed'){missed(f,move);return}
    f.hold(def.stop*(1+.5*charge)*(result==='hit'?1:.6));
    if(f.you){
      world.shake(def.shake*(result==='hit'?.62:.35)*(1+.5*charge));
      if(result==='hit'){combo++;comboTime=1.9}
      if(innocent)crime(o);
    }
    if(o.you)world.shake(def.shake*(result==='hit'?1:.4));
    if(result==='hit')o.mind&&(o.mind.pressed=Math.min(4,o.mind.pressed+1));
    crowd.struck(o,f,result);
  }
  function crime(o,extra=0){
    if(world.time-(o.reported??-99)<5&&!extra)return;
    o.reported=world.time;
    const guard=o.style==='guard';
    world.emit('crime',{kind:'assault',severity:Math.min(3,(guard?2:1)+extra),x:o.x,z:o.z,victim:o.body});
  }
  function missed(f){if(f.you&&comboTime>.6)comboTime=.6}
  // Impact events and the comic-strip stars that go with them.
  function tell(type,e){
    world.emit(type,e);
    if(type==='hit'){
      const n=1+Math.round(3*e.power);
      burst('star',e.x,e.y,e.z,{count:n,size:.009+.011*e.power,spread:.2+.2*e.power,life:.5+.25*e.power});
      burst('dust',e.x,e.y,e.z,{count:2,size:.012,spread:.09,life:.4});
    }else if(e.perfect)burst('spark',e.x,e.y,e.z,{count:9,spread:.42});
    else burst('dust',e.x,e.y,e.z,{count:3,size:.012,spread:.1,life:.38});
  }
  function burst(kind,x,y,z,options){world.byId.particles?.burst?.({kind,x,y,z,...options})}
  function thump(f,power){
    world.emit('thud',{x:f.x,y:f.y,z:f.z,power:clamp(power/1.4),target:f.body});
    burst('dust',f.x,f.y+.012,f.z,{count:5+Math.round(5*clamp(power)),spread:.16,size:.02});
    if(f.you)world.shake(.35+.3*clamp(power));
    else if(f.distance(you)<1)world.shake(.16*(1-f.distance(you)));
  }
  function floored(f,by,cause){
    if(f.you){
      const seconds=blackout+.5;
      knocked={time:0,cause:cause??(by?'fight':'accident'),moved:false,ring:f.sparring};
      if(!f.sparring)world.emit('down',{x:f.x,z:f.z,cause:knocked.cause,seconds,by:by?.body??null});
    }else{
      world.emit('knockout',{x:f.x,z:f.z,target:f.body,by:by?.body??null});
      if(by?.you){
        world.shake(.5);
        if(!f.hostile&&!f.sparring)crime(f,1);
      }
      burst('star',f.x,f.y+f.height*.9,f.z,{count:7,spread:.42,size:.016});
      release(f);
      f.hostile=false;
    }
    f.onDown?.(f,by);
    crowd.beaten(f,by);
  }
  function rested(f){
    if(f.beaten){
      if(f.you)return;
      f.dizzy=f.rest??scene.random(4.2,6.2);f.waved=false;
      f.rise('sit');
    }else f.rise();
  }
  function doll(f){
    let slot=scene.pool.find(s=>!s.owner);
    if(!slot){
      // Whoever has been lying the longest gets up early.
      let longest=-1;
      for(const s of scene.pool){
        if(s.owner.you)continue;
        const t=s.owner.fallTime+(s.owner.fallen==='lying'?9:0);
        if(t>longest){longest=t;slot=s}
      }
      rested(slot.owner);
      slot=scene.pool.find(s=>!s.owner);
    }
    if(f.stance.ragdoll)return f.stance.ragdoll;
    slot.owner=f;
    return slot.doll;
  }
  function free(doll){
    const slot=scene.pool.find(s=>s.doll===doll);
    slot.owner=null;doll.stop();
  }
  function say(who,text){world.emit('say',{who,name:who?.name??'',text})}

  // --- The visitor -------------------------------------------------------
  function youFell(){
    holding=guarding=false;queue=0;
    if(wasFirst===null&&journey.first){wasFirst=true;journey.first=false}
    player.down=9;
  }
  function youRose(){
    player.down=0;
    if(wasFirst){journey.first=true}
    wasFirst=null;
  }
  const able=()=>world.enabled&&journey.mode==='walk'&&!world.guests?.social?.current&&!knocked;
  // The nearest guest of the crowd who can be reached.
  const passers=[];
  function seek(x,z,range,test=()=>true){
    let best=null;
    for(const g of world.guests?.around?.(x,z,range,journey.y,passers)??[])
      if(test(g)&&(!best||g.distance<best.distance))best=g;
    return best;
  }
  function take(g){
    if(g.staff){warn(g);return null}
    return crowd.pull(g);
  }
  // Staff and the residents with names are not up for a fight.
  let warned=-9;
  function warn(who,name=''){
    if(world.time-warned<2.5)return;
    warned=world.time;
    say({name:name||'Crew',x:who.x,z:who.z},line(name?'resident':'staff',scene.random()));
    world.emit('crime',{kind:'threat',severity:0,x:who.x,z:who.z});
  }
  // Where the visitor means to strike: the stick, or else the view.
  function intent(){
    const {right:r,forward:f,yaw}=journey;
    if(Math.hypot(r,f)>.3)return Math.atan2(-(cos(yaw)*r-sin(yaw)*f),-(-sin(yaw)*r-cos(yaw)*f));
    return journey.first?yaw:journey.heading;
  }
  function aim(range=.46){
    const want=intent(),wide=journey.first?.95:1.45;
    let best=null,close=Infinity;
    const rate=(x,z,bonus=0)=>{
      const d=Math.hypot(x-journey.x,z-journey.z),off=Math.abs(angle(Math.atan2(journey.x-x,journey.z-z)-want));
      return d>range||off>(d<.17?Math.max(1.9,wide):wide)?Infinity:d+.17*off-bonus;
    };
    const offer=(score,make)=>{if(score<close){close=score;best=make}};
    if(ring.active){
      const f=ring.opponent;
      return ring.state==='round'&&f&&!f.down&&rate(f.x,f.z)<Infinity?f:null;
    }
    for(const f of fighters){
      if(f.you||f.down||f.beaten||f.body.visible===false||Math.abs(f.y-journey.y)>.09)continue;
      offer(rate(f.x,f.z,f.hostile?.14:.03),()=>f);
    }
    for(const p of world.puppets.list){
      if(p.fighter||!p.visible||p.untouchable||Math.abs(p.y-journey.y)>.09)continue;
      offer(rate(p.x,p.z,.02),()=>add(p,{passive:true,style:p.guard?'guard':null}));
    }
    for(const r of residents){
      if(r===journey.lead)continue;
      const d=Math.hypot(r.x-journey.x,r.z-journey.z);
      if(d<.22)offer(rate(r.x,r.z),()=>{warn(r,r.name);return null});
    }
    const reach=journey.running?.3:.245;
    for(const g of world.guests?.around?.(journey.x,journey.z,reach,journey.y,passers)??[])offer(rate(g.x,g.z),()=>take(g));
    return best?.()??null;
  }
  function strike(){
    queue=0;
    journey.dancing=false;
    you.target=aim();
    if(you.target)face(you.target);
    held=0;
    if(journey.running&&journey.speed>.42&&you.chainAge>.5){
      if(!you.target)world.facing=intent();
      you.strike('ram');you.chain=0;
    }else you.next(crisp);
    crisp=false;
  }
  function face(f){world.facing=bearing(journey,f)}
  function attack(down){
    if(!down){
      if(!holding)return false;
      holding=false;
      if(world.byId.heat?.custody?.active){you.loading=-1;queue=0;return true}
      if(you.loading>=0){
        you.target=aim(.52);
        if(you.target)face(you.target);
        you.release();
      }
      return true;
    }
    if(!able())return false;
    holding=true;
    if(you.move){
      const t=you.stance.local(),{def}=you.move;
      queue=.5;crisp=you.move.hit&&t>=def.hit&&t<=def.chain+.06;
    }else if(you.busy||you.pause>0||you.wait>0){queue=.3;crisp=false}
    else strike();
    return true;
  }
  function dodge(){
    const {right:r,forward:f,yaw}=journey;
    if(Math.hypot(r,f)<.35)return false;
    const ok=you.dodge(cos(yaw)*r-sin(yaw)*f,-sin(yaw)*r-cos(yaw)*f);
    if(ok){
      queue=0;
      burst('dust',you.x,you.y+.006,you.z,{count:3,size:.013,spread:.08});
    }
    return ok;
  }
  function guard(down){
    if(!down){
      if(!guarding)return false;
      guarding=false;you.wantBlock(false);
      return true;
    }
    if(!able())return false;
    guarding=true;journey.dancing=false;
    stick=dodge();
    return true;
  }
  function threat(){
    let best=null,close=.8;
    for(const f of fighters){
      if(!f.hostile||f.down||f.target!==you)continue;
      const d=f.distance(you);
      if(d<close){close=d;best=f}
    }
    return best;
  }
  function control(dt){
    const active=journey.mode==='walk'&&!knocked&&!you.down;
    const armed=!!world.byId.soakers?.armed;
    you.stance.armed=armed;
    queue=Math.max(0,queue-dt);
    if(!active){
      if(!you.down){you.stance.wantGuard=0;you.wantBlock(false);holding=guarding=false}
      settle();
      return;
    }
    held+=dt;
    if(holding&&world.held.attack===false)attack(false);
    // The next blow of the combination, or a haymaker for those who hold.
    const {move}=you;
    if(move){
      const t=you.stance.local();
      if(t>=move.def.chain){
        if(queue>0)strike();
        else if(holding&&held>.2){you.load();you.target??=threat()}
      }
    }else if(!you.busy&&you.pause<=0&&you.wait<=0){
      if(queue>0)strike();
      else if(holding&&held>.2)you.load();
    }
    const foe=threat(),pushing=Math.hypot(journey.right,journey.forward)>.35;
    if(guarding){
      if(pushing&&!stick&&you.wait<=0)dodge();
      stick=pushing;
      if(!you.busy&&you.wait<=0)you.wantBlock(true);
    }
    const escaping=journey.running&&!you.move&&!guarding&&you.loading<0;
    const fighting=!armed&&!escaping&&(you.move||you.loading>=0||guarding||foe&&foe.distance(you)<.55||you.quiet<1.7&&!foe&&combo>0);
    you.stance.wantGuard=fighting?1:0;
    const mark=you.target&&!you.target.down&&you.target.distance(you)<.5?you.target:foe;
    if(you.loading>=0&&!mark)world.facing=intent();
    else if((you.move||you.loading>=0||guarding||fighting)&&mark)face(mark);
    else if(!you.move)world.facing=null;
    if(world.facing!=null&&journey.first&&mark){
      // Turn the head along, but only when it is already looking there.
      const off=angle(world.facing-journey.yaw);
      if(Math.abs(off)<.7)journey.yaw=angle(journey.yaw+off*(1-Math.exp(-6*dt)));
    }
    const pace=you.loading>=0?.55:you.move?.42:you.blocking?.5:you.stun>0?.3:fighting?.86:1;
    slow(pace);
  }
  function settle(){
    world.facing=null;
    slow();
  }
  // From the ground to the first aid tent.
  function carry(dt){
    knocked.time+=dt;
    if(knocked.ring){
      if(ring.wake(you,knocked.time)){knocked=null;player.health=player.max}
      return;
    }
    if(!knocked.moved&&knocked.time>blackout){
      const bed=tents.nearest(journey.x,journey.z);
      const cost=Math.min(world.cash,Math.round(bill*(1-(world.byId.crew?.perk?.('firstaid')??0))));
      knocked.moved=true;knocked.time=0;knocked.bill=cost;
      crowd.scatter();
      you.reset();
      journey.reset(bed);
      if(wasFirst)journey.first=false;
      player.health=Math.max(1,player.max*.7);
      if(cost)world.spend(cost,'First aid');
      // Wake up on the seat of the trousers in front of the tent.
      you.stance.weight=you.stance.lower=1;
      you.fallen='sitting';you.dizzy=0;you.beaten=false;
      you.stance.play('sit',{rate:4});
      player.down=9;
    }else if(knocked.moved){
      if(you.fallen==='sitting'&&knocked.time>.75)you.stand();
      if(knocked.time>.9&&!knocked.told){
        knocked.told=true;
        world.emit('recovered',{x:journey.x,z:journey.z,cause:knocked.cause,bill:knocked.bill});
        say({name:'First aid'},tents.advice(scene.random()));
      }
      if(!you.down)knocked=null;
    }
  }
  // Keep people from standing inside each other.
  function separate(){
    for(let i=0;i<fighters.length;i++){
      const a=fighters[i];
      if(a.down||a.body.mode!=='walk')continue;
      for(let j=i+1;j<fighters.length;j++){
        const b=fighters[j];
        if(b.down||b.body.mode!=='walk')continue;
        const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
        if(d>=.098||Math.abs(a.y-b.y)>.1)continue;
        const x=d>.001?dx/d:1,z=d>.001?dz/d:0,gap=.098-d;
        // The visitor gives way less. Whoever has a wall behind them stays,
        // and the other one moves all the way.
        const first=gap*(a.you?.25:.5),done=field.advance(a.body,-x*first,-z*first);
        const rest=gap-done,more=field.advance(b.body,x*rest,z*rest);
        if(more<rest*.6)field.advance(a.body,-x*(rest-more),-z*(rest-more));
      }
    }
  }
  const pending=[];
  function step(dt){
    control(dt);
    // A hit can end the job and dismiss several fighters immediately.
    // Keep this step's order and skip anyone who has since left.
    for(const f of fighters)pending.push(f);
    while(pending.length){
      const f=pending.pop();
      if(f.body.fighter!==f)continue;
      if(f.you){f.update(dt);continue}
      if(f.hostile&&f.mind&&!f.down&&f.pause<=0)f.mind.think(dt);
      f.update(dt);
      if(f.fallen==='sitting')sit(f);
      // A bystander who was only pushed around needs no fighter any more.
      if(f.passive&&!f.hostile&&!f.down&&f.quiet>4&&!f.stance.track&&f.stance.weight<=0&&f!==you.target)remove(f);
    }
    crowd.update(dt);
    ring.update(dt);
    separate();
    // In a tight group one pass pushes people into the next person.
    if(fighters.length>3)separate();
  }
  function sit(f){
    const {stance}=f;
    if(!f.waved&&f.dizzy<1.7){f.waved=true;stance.play('wave')}
    else if(f.waved&&(!stance.track||stance.playing==='wave'&&stance.local()>stance.track.end-.04)){
      if(!f.owner){f.beaten=false;f.health=f.max*.6}
      f.stand();
    }
  }
  const crown={x:0,y:0,z:0};
  function dizzyStars(dt){
    stars-=dt;
    if(stars>0)return;
    stars=.14;
    for(const f of fighters){
      if(!f.beaten||f.fallen!=='sitting'&&f.fallen!=='lying'||f.distance(you)>3.2)continue;
      f.stance.head(crown);
      const a=world.time*5.2+f.x*9;
      burst('star',crown.x+.034*cos(a),crown.y+.022,crown.z+.034*sin(a),{count:1,size:.0085,spread:.012,life:.62});
    }
  }
  function heal(amount){player.health=clamp(player.health+amount,0,player.max)}
  const api={
    id:'brawl',scene,you,crowd,tents,ring,
    enter(){tents.show(true);ring.enter()},
    leave(){
      ring.leave();crowd.clear();
      for(const f of [...fighters])if(!f.you){if(f.owner)remove(f);else if(f.passive)remove(f);else{disengage(f);f.reset()}}
      if(wasFirst)journey.first=true;
      wasFirst=null;
      you.reset();settle();scene.attackers.clear();
      if(knocked){player.health=player.max;knocked=null}
      player.down=0;holding=guarding=false;queue=0;combo=0;
      tents.show(false);
    },
    save:()=>ring.save(),
    load(data){ring.load(data)},
    command(name,down){
      if(name==='attack')return attack(down);
      if(name==='block')return guard(down);
      return false;
    },
    offer:body=>knocked?null:ring.offer(body)??tents.offer(body,api),
    prompt:body=>ring.prompt(body),
    use:body=>ring.use(body),
    update(dt){
      // Ragdolls and quick blows need short steps even in a slow frame.
      const n=Math.ceil(dt/.034);
      for(let i=0;i<n;i++)step(dt/n);
      comboTime-=dt;
      if(comboTime<0)combo=0;
      if(knocked)carry(dt);
      else if(!you.down&&you.quiet>5&&player.health<player.max)heal(9*dt);
      dizzyStars(dt);
    },
    frame(camera,quality){tents.frame(camera,quality);ring.frame(camera,quality)},
    blips:()=>[...tents.blips(),...ring.blips()],
    get busy(){return fighters.some(f=>!f.you||f.stance.weight>0)||!!knocked||ring.busy},
    get stamina(){return you.breath},get maxStamina(){return you.maxBreath},
    get combo(){return combo},
    get target(){const f=you.target;return f&&!f.down&&f.distance(you)<.5?f.body:null},
    get opponents(){return fighters.filter(f=>f.hostile&&f.target===you&&!f.beaten)},
    get fighting(){return !!threat()},
    fighter(puppet,options={}){
      const old=find(puppet);
      if(old){
        if(options.health!=null)old.life=old.max=options.health;
        if(options.skill!=null)old.skill=clamp(options.skill);
        for(const k of ['style','name','onDown','onUp','onHit','rest'])if(options[k]!==undefined)old[k]=options[k];
        old.passive=false;
        return old;
      }
      const f=add(puppet,{...options});
      if(options.rest!=null)f.rest=options.rest;
      return f;
    },
    engage(puppet,target=journey){
      const f=find(puppet)??add(puppet);
      engage(f,find(target)??you);
      return f;
    },
    disengage(puppet){const f=find(puppet);if(f)disengage(f)},
    dismiss(puppet){const f=find(puppet);if(f)remove(f)},
    tumble(who,{x=who.x,z=who.z,force=.5,up=.25,damage=0,by=null,cause=null,lie=null}={}){
      const f=find(who)??add(who,{passive:true});
      if(f.you&&(knocked||journey.mode!=='walk'))return false;
      let dx=f.x-x,dz=f.z-z;
      const n=Math.hypot(dx,dz);
      if(n<1e-4){dx=sin(f.body.heading);dz=cos(f.body.heading)}else{dx/=n;dz/=n}
      if(f.you&&world.reduced)force*=.6;
      f.quiet=0;
      const alive=f.health>0;
      if(damage)f.health=Math.max(0,f.health-damage);
      if(alive&&f.health<=0){f.knockout({by:find(by),x:dx,z:dz,up,force,cause});return true}
      f.fall({x:dx*force,z:dz*force,up,spin:scene.random(-2,2)},lie??(f.you?.25:scene.random(.5,1.1)));
      return true;
    },
    topple(id,options={}){
      const f=crowd.pull(id,'spilled');
      if(!f)return null;
      api.tumble(f.body,options);
      return f.body;
    },
    hurt(amount,{x=journey.x,z=journey.z,force=0,up=.12,by=null,cause=null}={}){
      if(knocked||!(amount>0)||!world.enabled)return;
      const dx=journey.x-x,dz=journey.z-z,n=Math.hypot(dx,dz)||1;
      if(journey.mode!=='walk'){
        // Aboard something. The ride stops here, but nobody flies off.
        player.health=Math.max(0,player.health-amount);you.quiet=0;
        if(player.health<=0){knocked={time:0,cause:cause??'accident',moved:false};player.down=9;world.emit('down',{x:journey.x,z:journey.z,cause:knocked.cause,seconds:blackout+.5,by})}
        return;
      }
      if(force){you.shove(dx/n*force,dz/n*force);you.stance.kick('cp',4);you.stance.kick('np',7)}
      you.hurt(amount,{by:find(by),x:dx/n,z:dz/n,up,force:Math.max(.4,force),cause});
    },
    heal
  };
  return api;
};
