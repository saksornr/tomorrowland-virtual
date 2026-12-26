// West Gardens boxing ring. Friendly cartoon matches with rounds, ranked
// opponents, rope boundaries, KO/TKO/decision rewards, and saved records.
import {T,Batch,PI,TAU,sides,sin,cos,clamp,paint,lit,timber,alloy,brass,gold} from './model.js';
import {lightField,glints} from './lighting.js';
import {prizes} from './island-economy.js';
import {obstacle} from './job-rules.js';

export const ringSpot={x:-12.2,z:8.8,yaw:PI/4};
// 5.0 m square canvas inside the ropes (~0.625 units across, 0.3125 half).
export const ringHalf=.312;
const apronHalf=.395,matH=.014,ropeHeights=[.074,.114,.154];

export const boxers=[
  {id:'sam',name:'Noodle Sam',style:'brawler',skill:.26,health:55,rounds:2,seconds:45,reward:60,power:.78,
    look:{face:11,hair:2,seed:21.1,height:.218,shirt:0xe85c4a,accent:0xffe2a4,trousers:0x2b303a}},
  {id:'dee',name:'Dizzy Dee',style:'jabber',skill:.42,health:70,rounds:2,seconds:45,reward:64,power:.88,
    look:{face:24,hair:5,seed:22.4,height:.216,shirt:0x2ca6a4,accent:0xffffff,trousers:0x202c39}},
  {id:'mook',name:'Iron Mook',style:'wall',skill:.56,health:85,rounds:3,seconds:50,reward:67,power:1,
    look:{face:15,hair:1,seed:23.7,height:.228,shirt:0x4b5d8a,accent:0xffcf6c,trousers:0x1f2530}},
  {id:'blaze',name:'Sunny Blaze',style:'swinger',skill:.68,health:98,rounds:3,seconds:50,reward:70,power:1.08,
    look:{face:9,hair:3,seed:24.9,height:.224,shirt:0xf29f3d,accent:0x3a2018,trousers:0x2d2432},southpaw:true},
  {id:'vic',name:'Velvet Vic',style:'dancer',skill:.8,health:112,rounds:3,seconds:60,reward:72,power:1.12,
    look:{face:29,hair:7,seed:25.6,height:.22,shirt:0x7e4fa3,accent:0xffd6f0,trousers:0x231b36}},
  {id:'somchai',name:'King Somchai',style:'champion',skill:.9,health:138,rounds:3,seconds:60,reward:75,power:1.22,
    look:{face:4,hair:0,seed:26.8,height:.232,shirt:0xd4a438,accent:0x1c1c28,trousers:0x1a1d26}}
];

const canvasCol=0xefe8d4,apronCol=0x1e354d,coral=0xe05246,cyan=0x3ea7d8,cream=0xf5eedb;
const dark=alloy(0x2c323b),steel=alloy(0xb7c0c7),oak=timber(0x8e5d38);
let ringGeo=null;

function buildRing(){
  if(ringGeo)return ringGeo;
  const b=new Batch(2200),q=b.root;
  // Low stepped canvas apron and cream competition mat.
  q.box(paint(apronCol),0,matH*.4,0,apronHalf*2,matH*.8,apronHalf*2);
  q.box(paint(canvasCol),0,matH*.95,0,ringHalf*2+.035,matH*.5,ringHalf*2+.035);
  // Crisp outer lane stripe and center sun ring.
  for(const s of sides){
    q.box(paint(coral),0,matH+0.001,s*ringHalf,ringHalf*2,.002,.008);
    q.box(paint(cyan),s*ringHalf,matH+0.001,0,.008,.002,ringHalf*2);
  }
  q.ring(paint(coral),0,matH+.002,0,.085,.006,false,28);
  q.cyl(lit(0xffcf6c,.35),0,matH+.002,0,.028,.028,.003,18);
  // Entry steps on the +z side.
  q.box(oak,0,.006,apronHalf+.032,.14,.012,.064);
  // Corner posts & pads (coral home corner, cyan rival corner, cream neutral).
  const postTop=.19;
  for(const sx of sides)for(const sz of sides){
    const x=sx*ringHalf,z=sz*ringHalf;
    const padCol=sx<0&&sz>0?coral:sx>0&&sz<0?cyan:cream;
    q.cyl(dark,x,postTop/2,z,.011,.011,postTop,10);
    q.orb(brass,x,postTop+.008,z,.013,.013,.013,10);
    // Corner cushion pads facing inside the ring.
    const cx=x-sx*.022,cz=z-sz*.022;
    q.box(paint(padCol),cx,.112,cz,.022,.108,.022);
    // Overhead corner floodlight pole.
    if(sx===sz){
      q.cyl(steel,x+sx*.05,.18,z+sz*.05,.006,.005,.36,8);
      q.rod(steel,[x+sx*.05,.36,z+sz*.05],[x*.5,.36,z*.5],.0045,.0045,6);
      q.bulb(x*.5,.346,z*.5,0xffe0a8,.014,.32,.75,1);
      q.light(x*.5,.31,z*.5,0xffdca2,1.6,1.25);
    }
  }
  // Three tensioned ring ropes on each of the four sides.
  for(let r=0;r<ropeHeights.length;r++){
    const ry=ropeHeights[r],col=r===0?cyan:r===1?cream:coral;
    for(const s of sides){
      q.rod(paint(col),[-ringHalf,ry,s*ringHalf],[ringHalf,ry,s*ringHalf],.0042,.0042,6);
      q.rod(paint(col),[s*ringHalf,ry,-ringHalf],[s*ringHalf,ry,ringHalf],.0042,.0042,6);
    }
  }
  // Ring bell stand beside the front-right corner.
  const bx=apronHalf+.045,bz=ringHalf-.04;
  q.cyl(oak,bx,.07,bz,.008,.008,.14,8);
  q.box(oak,bx,.14,bz,.06,.012,.06);
  q.at(bx,0,bz).lathe(gold,[[0,.19],[.015,.185],[.025,.16],[.028,.148],[0,.15]],16);
  q.light(0,.22,0,0xffe6b8,1.5,.9);
  (b.lights.length?lightField(b.lights):lightField([])).illuminate(b.finish());
  ringGeo=b;
  return b;
}

const whole=(v,min=0,max=1e6)=>Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):min;

export function boxingRing(scene){
  const {world}=scene,you=scene.you,awards=prizes(world,75,60);
  let mesh=null,shown=false;
  let state='idle'; // 'idle' | 'countdown' | 'round' | 'rest' | 'done' | 'lost'
  let tier=0,wins=0,best=0,koCount=0;
  let opp=null,oppPuppet=null,refPuppet=null;
  let round=1,timer=0,rest=0,countdown=0,outTime=0,resultTimer=0;
  let savedYaw=0;

  const currentBoxer=()=>boxers[Math.min(tier,boxers.length-1)];
  const groundY=()=>world.field?.floor?.(ringSpot.x,ringSpot.z)??0;
  function ensureMesh(){
    if(mesh)return;
    const b=buildRing();
    mesh=new T.Mesh(b.geometry,world.material);
    mesh.position.set(ringSpot.x,groundY(),ringSpot.z);
    if(b.flashes.length)mesh.add(glints(b.flashes,world.U));
    mesh.visible=shown;
    world.parent?.add(mesh);
  }
  function ringBell(count=1){
    world.emit('bell',{x:ringSpot.x,z:ringSpot.z,count});
  }
  function sayRef(text){
    scene.say({name:'Ref',x:ringSpot.x,z:ringSpot.z},text);
  }
  function inside(body,margin=.035){
    return Math.abs(body.x-ringSpot.x)<=ringHalf-margin&&Math.abs(body.z-ringSpot.z)<=ringHalf-margin;
  }
  function clampInside(body,margin=.048){
    const lx=clamp(body.x-ringSpot.x,-(ringHalf-margin),ringHalf-margin);
    const lz=clamp(body.z-ringSpot.z,-(ringHalf-margin),ringHalf-margin);
    if(body.x!==ringSpot.x+lx||body.z!==ringSpot.z+lz){
      body.x=ringSpot.x+lx;body.z=ringSpot.z+lz;
      return true;
    }
    return false;
  }
  function spawnPeople(def){
    clearPeople();
    const y=groundY();
    oppPuppet=world.puppets.spawn(def.look);
    oppPuppet.place(ringSpot.x,ringSpot.z-.18,0);
    opp=scene.add(oppPuppet,{
      skill:def.skill,health:def.health,style:def.style,name:def.name,
      southpaw:!!def.southpaw,power:def.power,rest:2.4,
      onDown:()=>onOpponentDown()
    });
    opp.sparring=true;
    refPuppet=world.puppets.spawn({face:7,hair:0,seed:29.3,height:.22,shirt:0xf5f5f5,accent:0x1b1d26,trousers:0x1c1f28});
    refPuppet.untouchable=true;
    refPuppet.place(ringSpot.x+apronHalf+.09,ringSpot.z,-PI/2);
  }
  function clearPeople(){
    if(opp){scene.remove(opp);opp=null}
    if(oppPuppet){world.puppets.remove(oppPuppet);oppPuppet=null}
    if(refPuppet){world.puppets.remove(refPuppet);refPuppet=null}
  }
  function restoreYou(){
    you.sparring=false;
    you.target=null;
    you.stance.wantGuard=0;
    you.wantBlock(false);
  }
  function finish(won,reason='ko'){
    const def=currentBoxer();
    if(opp)scene.disengage(opp);
    restoreYou();
    if(won){
      wins++;
      if(reason==='ko')koCount++;
      const nextTier=Math.min(boxers.length-1,tier+1);
      best=Math.max(best,tier+1);
      const reward=awards.take(def.reward);
      world.pay(reward,'Boxing win');
      world.emit('game',{id:'boxing',title:'Boxing Ring',state:'won',score:def.reward,best,reward,medal:reason==='ko'?'gold':'silver'});
      sayRef(reason==='ko'?`Knockout! ${def.name} is down! +${reward}`:`Split decision — you take it! +${reward}`);
      world.toast(`Victory over ${def.name}! +${reward}`);
      tier=nextTier;
      state='done';
      world.save();
    }else{
      world.emit('game',{id:'boxing',title:'Boxing Ring',state:'lost',score:0,best,reward:0});
      sayRef(reason==='ringout'?'Ring-out! Back outside the ropes!':'Match over — great spirit!');
      world.toast(reason==='ringout'?'Match forfeited: left the ring':'Tough round! Rest up and rematch');
      state='lost';
    }
    ringBell(3);
    resultTimer=2.2;
    world.player.health=world.player.max;
  }
  function onOpponentDown(){
    if(state!=='round')return;
    finish(true,'ko');
  }
  function start(index=tier){
    if(state!=='idle')return false;
    if(!world.enabled||world.journey.mode!=='walk'||obstacle(world))return false;
    world.byId.soakers?.equip('hands');
    tier=clamp(Math.floor(index),0,boxers.length-1);
    const def=currentBoxer();
    const j=world.journey;
    savedYaw=j.yaw;
    j.reset({x:ringSpot.x,z:ringSpot.z+.18,yaw:0});
    j.heading=j.yaw=0;
    if(!j.first)j.pitch=.36;
    world.player.health=world.player.max;
    you.breath=you.maxBreath;
    you.sparring=true;
    spawnPeople(def);
    round=1;timer=def.seconds;countdown=1.4;rest=0;outTime=0;
    state='countdown';
    world.emit('game',{id:'boxing',title:'Boxing: '+def.name,state:'started'});
    sayRef(`Round 1 of ${def.rounds} — ${def.name}!`);
    ringBell(1);
    return true;
  }
  function forfeit(){
    if(state==='idle'||state==='done'||state==='lost')return false;
    if(opp)scene.disengage(opp);
    restorePeopleClean();
    world.toast('Left the boxing ring');
    return true;
  }
  function restorePeopleClean(){
    clearPeople();
    restoreYou();
    state='idle';
    round=1;timer=0;rest=0;countdown=0;outTime=0;resultTimer=0;
    world.player.health=world.player.max;
  }
  function stepRound(dt){
    const def=currentBoxer();
    if(!opp||opp.beaten){finish(true,'ko');return}
    // Keep opponent inside the ropes always.
    clampInside(opp.body,.05);
    // Keep track of whether the player steps outside the ropes.
    if(!inside(world.journey,.01)){
      outTime+=dt;
      if(outTime>.6&&outTime-.6<=dt)sayRef('Stay inside the ropes!');
      if(outTime>2.5){finish(false,'ringout');return}
    }else outTime=Math.max(0,outTime-dt*2);

    timer=Math.max(0,timer-dt);
    if(timer<=0){
      if(round<def.rounds){
        scene.disengage(opp);
        round++;rest=2.5;state='rest';
        ringBell(2);
        sayRef(`Bell! Corner break — Round ${round} next.`);
      }else{
        const pPct=world.player.health/world.player.max;
        const oPct=opp.health/opp.max;
        finish(pPct>=oPct,'decision');
      }
    }
  }
  function update(dt){
    if(state==='idle')return;
    if(refPuppet&&oppPuppet)refPuppet.face(oppPuppet,dt);
    if(state==='countdown'){
      countdown-=dt;
      if(countdown<=0){
        state='round';
        if(opp)scene.engage(opp,you);
        sayRef('Box!');
      }
      return;
    }
    if(state==='round'){
      stepRound(dt);
      return;
    }
    if(state==='rest'){
      rest-=dt;
      world.player.health=Math.min(world.player.max,world.player.health+18*dt);
      if(opp)opp.health=Math.min(opp.max,opp.health+opp.max*.1*dt);
      you.breath=Math.min(you.maxBreath,you.breath+40*dt);
      if(rest<=0){
        const def=currentBoxer();
        timer=def.seconds;state='round';outTime=0;
        if(opp)scene.engage(opp,you);
        ringBell(1);
        sayRef(`Round ${round} — Box!`);
      }
      return;
    }
    if(state==='done'||state==='lost'){
      resultTimer-=dt;
      if(resultTimer<=0){
        restorePeopleClean();
      }
    }
  }
  function wake(fighter,elapsed){
    if(elapsed<1.6)return false;
    if(state!=='idle')finish(false,'ko');
    restorePeopleClean();
    fighter?.reset?.();
    world.player.down=0;
    world.journey.reset({x:ringSpot.x,z:ringSpot.z+apronHalf+.2,yaw:savedYaw});
    return true;
  }
  return {
    get state(){return state},
    get active(){return state==='countdown'||state==='round'||state==='rest'},
    get busy(){return state!=='idle'},
    get tier(){return tier},
    get wins(){return wins},
    get best(){return best},
    get koCount(){return koCount},
    get round(){return round},
    get rounds(){return currentBoxer().rounds},
    get timer(){return timer},
    get clock(){return state==='rest'?rest:state==='countdown'?countdown:timer},
    get opponent(){return opp},
    get outTime(){return outTime},
    get spot(){return ringSpot},
    get halfSize(){return apronHalf},
    get mesh(){return mesh},
    start,forfeit,wake,
    enter(){shown=true;ensureMesh();if(mesh)mesh.visible=true},
    leave(){
      if(state!=='idle')restorePeopleClean();
      shown=false;
      if(mesh)mesh.visible=false;
    },
    update,
    frame(){},
    save(){return wins||best||koCount?{wins,best,tier,koCount,prizes:awards.save()}:undefined},
    load(data){
      if(!data||typeof data!=='object')return;
      awards.load(data.prizes);
      wins=whole(data.wins,0,9999);
      best=whole(data.best,0,boxers.length);
      tier=whole(data.tier,0,boxers.length-1);
      koCount=whole(data.koCount,0,9999);
    },
    offer(body){
      if(state!=='idle'||!body?.walking||world.player.down>0)return null;
      const d=Math.hypot(body.x-ringSpot.x,body.z-ringSpot.z);
      if(d>.85||obstacle(world))return null;
      const def=currentBoxer();
      return {
        label:`Box ${def.name} (up to +${def.reward})`,
        distance:d,
        priority:.25,
        use:()=>start(tier)
      };
    },
    prompt(){
      if(state==='idle'||state==='done'||state==='lost')return null;
      return state==='rest'?'Leave the ring':'Forfeit match';
    },
    use(){
      if(state==='idle'||state==='done'||state==='lost')return false;
      return forfeit();
    },
    blips:()=>[{x:ringSpot.x,z:ringSpot.z,color:'#ff8a6b',size:1.05,label:'Boxing Ring',layer:'games'}]
  };
}
