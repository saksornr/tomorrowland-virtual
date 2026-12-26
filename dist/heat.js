// How much trouble the visitor is in, who saw it, and how it ends. The
// guards live in guards.js, the arrest in heat-custody.js.
import {paceFactor} from './island-pace.js';
import {clamp,mix} from './model.js';
import {prizes} from './island-economy.js';
import {pursuit} from './pursuit.js';
import {squad as recruitSquad,sightline} from './guards.js';
import {custody as arrests} from './heat-custody.js';
import {securityTent,tentCollision} from './heat-camp.js';
import {signs as bubbles} from './heat-signs.js';
import {witnesses} from './heat-witness.js';
import {seaPatrol} from './heat-sea.js';
import {skyWatch} from './heat-air.js';
import {roadblocks} from './heat-road.js';
import {task} from './heat-force.js';
import {Gesture} from './heat-poses.js';
import {line} from './heat-lines.js';

// Level added by crimes of severity 0 to 3, seconds to lose security and
// the reward for doing it, by stars.
const weights=[.12,.32,1.0,1.22],patience=[0,9,15,22,30,38],rewards=[0,0,0,16,23,30];
const names={5:'The whole team',4:'All units',3:'Backup',2:'Security',1:'Security'};

export const heat=world=>{
  const {journey,field}=world;
  let nav,squad,custody,signs,seen,sea,sky,roads,force,tent=null;
  let level=0,stars=0,cool=0,peak=0,chaseTime=0,quality=1,unseen=0,talk=0,fled=false,sorry=0,sampled=0,
    disguise=0,parked=0,outfit='',blending=null,cover=0,blend=1,hint=false,dragged=0,drag=1;
  let records={stars:0,time:0,escapes:0,busts:0};
  const crowd=[],off=[],awards=prizes(world,30,54);
  let scrutiny=0,lastCrime=-99,exitTime=-1,exits=[];
  const area={x:0,z:0,r:0};
  const me=new Gesture(),slow=paceFactor(world);
  let performed=null,previousAct=null;
  const look=()=>journey.outfit+'/'+(journey.lead?.id??'');
  const talking=()=>!!world.guests?.social?.current;
  const dark=()=>Math.max(world.U.nightfall.value,world.U.night.value*.55)>.5;

  function build(){
    nav=pursuit(field,{around:(...a)=>world.guests?.around(...a)});
    signs=bubbles(world);
    squad=recruitSquad(world,nav,{signs,hooks:{
      sees:()=>sea.sees||sky.sees,area:()=>area,sorry:()=>sorry>0,custody:()=>custody.active,dark,
      lying:g=>g.puppet.down>0,
      dismiss:g=>{force.disarm(g);world.byId.brawl?.dismiss?.(g.puppet)}
    }});
    custody=arrests(world,squad,nav,{signs,me,stars:()=>stars,done:reason=>{
      records.busts++;
      drop(reason);
    }});
    sea=seaPatrol(world,squad,nav,{signs,custody});
    sky=skyWatch(world,squad);roads=roadblocks(world,squad,nav);force=task(world,squad,nav,{custody});
    seen=witnesses(world,squad,{signs,lookOf:look,hidden:()=>cover>=.5,report:r=>{
      squad.tip(r.x,r.z);
      apply(r.amount,r.kind);
      unseen=0;
    }});
  }
  function change(){
    const next=level>=.999?Math.min(5,Math.floor(level+.001)):0;
    if(next===stars)return;
    const previous=stars;
    stars=next;
    if(stars>previous){
      if(!previous){chaseTime=0;fled=false;talk=0;custody.renew()}
      peak=Math.max(peak,stars);cool=0;
    }
    world.emit('heat',{stars,previous,x:journey.x,z:journey.z,name:names[stars]||''});
  }
  // amount in stars. The higher the level, the more it takes.
  function apply(amount,reason=''){
    if(!(amount>0)||custody.active)return level;
    level=clamp(level+amount/(1+.75*Math.floor(level)),0,5);
    if(stars||level>=.999)cool=0;
    api.reason=reason;
    change();
    return level;
  }
  function drop(reason){
    area.r=0;exitTime=-1;level=0;cool=0;peak=0;unseen=0;fled=false;talk=0;sorry=0;
    squad.live.time=squad.shared.time=-99;
    seen.cancel();
    change();
    if(reason!=='busted')squad.standDown(reason==='evaded');
    else for(const g of squad.guards)if(g.mode!=='hold'){g.responding=false;if(!g.out&&g.mode!=='post')g.set('return')}
    if(reason==='busted')for(const g of squad.guards)g.responding=false;
  }
  function crime(e){
    if(!world.enabled||custody.active||journey.trial)return;
    const severity=Math.round(clamp(e.severity??1,0,3)),kind=e.kind||'mischief';
    const x=e.x??journey.x,z=e.z??journey.z;
    // Only witnessed offences count, including while already wanted.
    const guard=squad.of(e.victim)||squad.of(e.target);
    const g=squad.witness(x,z,severity>1?1.15:1);
    let amount=weights[severity]*(stars&&world.time-lastCrime<2.2?.5:1);
    if(guard){
      amount=Math.max(amount*1.15,.7)*(squad.clock-(guard.offended??-9)<1.5?.3:1);
      guard.offended=squad.clock;
    }
    if(!g&&!(severity&&seen.notice({x,z,amount,kind,victim:e.victim,severity})))return;
    lastCrime=world.time;
    disguise=scrutiny=0;
    if(g){
      const past=g.offender;
      const count=past?.look===look()&&world.time-past.time<50?Math.min(3,past.count+1):0;
      g.offender={look:look(),time:world.time,count};
      amount*=1+.08*count;
      if(stars&&squad.seen){apply(amount,kind);return}
      squad.react(g,x,z,.85);
      seen.radio(g,{x,z,amount,kind});
    }
  }
  function forgive(kind){
    const g=squad.guards.find(g=>g.mode==='talk'||g.mode==='warn');
    g?.say(kind,2.4,true);
    drop('forgiven');
    if(g&&!g.out)g.set('salute');
  }
  function evade(){
    const {x,z}=journey,top=peak,time=Math.round(chaseTime);
    const bonus=awards.take(rewards[top]);
    drop('evaded');
    if(top>=2)records.escapes++;
    let record=false;
    if(top>=3){
      record=top>records.stars||top===records.stars&&time>records.time;
      if(record){records.stars=top;records.time=time}
      world.pay(bonus,'Lost security');
    }
    world.emit('evaded',{x,z,stars:top,time,bonus,record});
    if(record)world.save();
  }

  // Blending in. A crowd hides somebody who does not run through it.
  const duration=seconds=>Math.min(30,seconds)*(1+(world.byId.crew?.perk?.('cover')??0));
  function mingle(dt){
    disguise=Math.max(0,disguise-dt);
    const now=look();
    if(now!==outfit){
      if(outfit&&stars&&!squad.seen){disguise=Math.max(disguise,duration(22));scrutiny=0;cool=Math.max(cool,.45);world.toast('New outfit, new you. Act natural')}
      outfit=now;
    }
    sampled-=dt;
    if(sampled<=0){
      sampled=.22;crowd.length=0;
      if(stars||seen.active)world.guests?.around(journey.x,journey.z,.44,journey.y,crowd);
    }
    const n=crowd.length,slow=journey.speed<.27&&journey.mode==='walk';
    blending=null;cover=0;blend=1;
    if(journey.mode==='beach'){blending='hammock';cover=.96;blend=2.9}
    else if(journey.mode==='wheel'){blending='ride';cover=1;blend=1.3}
    else if(slow&&journey.dancing&&n>2){blending='dancing';cover=.86;blend=2.7}
    else if(slow&&n>4){blending='crowd';cover=mix(.42,.88,clamp((n-5)/9));blend=mix(1.4,2.2,clamp((n-5)/9))}
    else if(talking()){blending='talking';cover=.5;blend=1.6}
    if(disguise>0){
      const close=squad.guards.some(g=>!g.out&&squad.gap(g,journey)<.46&&
        sightline(field,g.x,g.y+.19,g.z,journey.x,journey.y+.15,journey.z));
      scrutiny=close?scrutiny+dt:0;
      if(scrutiny>=2.4){disguise=scrutiny=0;world.toast('Security recognised you')}
    }
    if(disguise>0){blending||='outfit';cover=Math.max(cover,.5+.5*cover);blend*=1.5}
    // Suspicion lingers for a moment after being seen.
    if(squad.seen&&unseen<.4)cover*=.55;
  }
  // Grab somebody who is close and slow, on the ground or boxed in.
  function seize(dt){
    if(custody.phase==='held'&&custody.crew.length<2){
      const g=squad.closest(squad.guards,journey,g=>g.chasing);
      if(g&&squad.gap(g,journey)<.2)custody.hold(g);
    }
    // Whoever is knocked out wakes up in the first aid tent, not here.
    if(custody.active||custody.immune||stars<2||world.player.down>0&&world.player.health<=0)return;
    // Found in the hammock: a polite cough, and up you get.
    if(journey.mode==='beach'&&squad.guards.some(g=>g.chasing&&g.sees&&squad.gap(g,journey)<.45)){
      journey.reset(journey.returnTo||journey,journey.island);
      world.toast('Security woke you up');
    }
    // Pull somebody out of a car that has stopped.
    if(journey.mode==='ride'){
      const close=squad.target.ashore&&squad.target.speed<.16&&squad.guards.some(g=>g.chasing&&squad.gap(g,journey)<.27);
      parked=close?parked+dt:Math.max(0,parked-dt);
      if(parked<.9)return;
      parked=0;
      const g=squad.closest(squad.guards,journey,g=>g.chasing);
      if(!journey.reset({x:journey.x,z:journey.z,yaw:journey.yaw},journey.island))return;
      world.emit('pulled',{x:journey.x,z:journey.z});
      if(custody.start(g))g.puppet.face(journey,1);
      return;
    }
    if(journey.mode!=='walk'||talking())return;
    let near=0,taker=null,least=1;
    for(const g of squad.guards){
      if(!g.chasing||g.fighting)continue;
      const d=squad.gap(g,journey);
      // Getting hold of somebody takes a moment. A punch starts it over.
      g.hands=d<.115&&g.slow<=0?(g.hands||0)+dt:Math.min(0,(g.hands||0)+dt);
      if(Math.abs(g.y-journey.y)>.1)continue;
      if(d<.24)near++;
      if(d<least){least=d;taker=g}
    }
    const down=world.player.down>0,limit=down?.12:.088;
    if(!taker||least>limit||journey.air>.045)return;
    if(down||taker.hands>.3&&(squad.target.speed<.3||near>2)){
      if(custody.start(taker)){sorry=0;for(const g of squad.guards)if(g!==taker&&g.chasing&&squad.gap(g,journey)<.4)custody.hold(g)}
    }else if(taker.lunge>0&&!taker.snag){
      // A hand on the shoulder of a sprinter costs them a stride.
      taker.snag=1.5;dragged=.7;drag=.58;
      journey.push.x+=(taker.x-journey.x)*3;journey.push.z+=(taker.z-journey.z)*3;
      world.shake(.3);
    }
  }
  function converse(dt){
    const g=stars===1?squad.guards.find(g=>g.mode==='talk'):null;
    if(sorry>0){
      if(!g||journey.speed>.09||journey.forward||journey.right){sorry=0;me.set(null)}
      else{
        sorry-=dt;
        if(sorry<=0){me.set(null);forgive('forgiven');world.toast('Apology accepted')}
      }
      return;
    }
    if(g){
      if(!talk)g.say('scold',2.4,true);
      const before=talk;
      talk+=dt;fled=true;
      if(before<2.7&&talk>=2.7)g.say('offer',2.6,true);
      if(talk>8.5){forgive('warned');world.toast('Let off with a warning')}
    }else if(stars===1&&fled&&squad.seen&&journey.speed>.36){
      const near=squad.closest(squad.guards,journey,g=>g.mode==='warn');
      if(near&&squad.gap(near,journey)>.55){
        fled=false;near.say('fled',2,true);
        apply(2-level+.02,'Walked away from security');
      }
    }
  }
  function search(dt){
    if(!stars){
      if(level>0)level=Math.max(0,level-dt*.035);
      return;
    }
    chaseTime+=dt;
    if(squad.seen){
      unseen=0;cool=Math.max(0,cool-dt*.9);
      area.x=journey.x;area.z=journey.z;area.r=1.1+.34*stars;
      return;
    }
    unseen+=dt;
    if(unseen<1.1)return;
    if(unseen-dt<1.1){area.x=squad.shared.x;area.z=squad.shared.z}
    const full=1.1+.34*stars,outside=squad.gap(area,journey)>area.r;
    area.r=full*(1-.72*cool);
    cool+=dt*blend*(outside?1.6:1)/patience[stars];
    if(blending&&!hint&&blending!=='ride'){hint=true;world.toast('Blending in. They lose interest faster')}
    if(cool>=1)evade();
  }
  function update(dt){
    mingle(dt);
    seen.update(dt);
    custody.update(dt);
    sea.update(dt,{stars,cover});sky.update(dt,{stars,cover});roads.update(dt,{stars});force.update(dt,{stars});
    squad.update(dt,{stars,cover,quality,busy:custody.active});
    if(!custody.active){converse(dt);search(dt)}
    seize(dt);
    if(dragged>0){
      dragged-=dt;
      slow(dragged>0?drag:1);
    }
    me.update(dt,1.6);
    signs.update(dt);
    if(journey.mode==='walk')tentCollision(field,journey);
  }

  // Sample clear walking lanes. Prefer those leading out of the search
  // circle and away from responding guards, without running A* in the HUD.
  function escapeRoutes(){
    if(!journey.walking||!field.valid(journey.x,journey.z))return [];
    if(world.time<exitTime&&exits.every(e=>nav.connected(journey,e)))return exits;
    exitTime=world.time+.5;
    const options=[];
    const labels=['North','North-east','East','South-east','South','South-west','West','North-west'];
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      for(const r of [3.2,2.1,1.2,.65]){
        const x=journey.x+r*Math.sin(a),z=journey.z-r*Math.cos(a);
        if(!field.valid(x,z)||!nav.straightWalk(journey.x,journey.z,x,z)||!nav.connected(journey,{x,z}))continue;
        const clear=squad.guards.reduce((d,g)=>g.out?d:Math.min(d,Math.hypot(x-g.x,z-g.z)),3);
        if(clear>.4)options.push({x,z,label:labels[Math.round(i/2)%8],score:clear+(stars?Math.hypot(x-area.x,z-area.z):r)});
        break;
      }
    }
    exits=[];
    for(const {x,z,label} of options.sort((a,b)=>b.score-a.score)){
      if(exits.every(p=>p.label!==label&&Math.hypot(p.x-x,p.z-z)>1))exits.push({x,z,label});
      if(exits.length===3)break;
    }
    return exits;
  }

  const api={
    id:'heat',reason:'',
    load(saved){
      awards.load(saved?.prizes);
      const n=v=>Number.isFinite(v)&&v>0?Math.round(v):0;
      if(saved&&typeof saved==='object')records={stars:Math.min(5,n(saved.stars)),time:n(saved.time),escapes:n(saved.escapes),busts:n(saved.busts)};
    },
    save(){return {...records,prizes:awards.save()}},
    enter(){
      if(!nav)build();
      if(world.guests)nav.populate(world.guests.around(0,0,60));
      if(world.renderer){tent??=securityTent(world);tent.visible=true}
      previousAct=journey.act;
      performed=(matrices,pivot,body,phase)=>{previousAct?.(matrices,pivot,body,phase);me.apply(matrices)};
      journey.act=performed;
      outfit=look();
      squad.muster();
      off.push(world.on('crime',crime));
      // Free at sea: open the throttle while they pick themselves up.
      off.push(world.on('slipped',()=>{
        sea.stun(2.8);
        if(journey.mode==='boat')journey.speed=Math.max(journey.speed,1.9);
      }));
      for(const type of ['soak','hit','knockout','bump'])off.push(world.on(type,e=>accident(type,e)));
      // A night in the first aid tent settles the account as well.
      off.push(world.on('recovered',()=>{if(stars)drop('recovered')}));
      for(const [type,range] of [['punch',1.1],['crash',1.8],['burst',1.1],['knockout',1.5]])
        off.push(world.on(type,e=>{if(e.x!=null)squad.hear(e.x,e.z,range)}));
    },
    leave(){
      for(const f of off.splice(0))f();
      custody.reset();drop('left');seen.clear();force.clear();squad.disband();sea.clear();sky.clear();roads.clear();nav.clear();signs.hide();
      lastCrime=-99;exitTime=-1;scrutiny=0;me.set(null);me.layers.length=0;disguise=dragged=0;
      if(journey.act===performed)journey.act=previousAct;
      if(tent)tent.visible=false;
      slow();
    },
    update,
    warm(){
      sky.warm();
      if(!signs.icons.length)signs.mark(null,'!',0);
    },
    frame(camera,q){quality=q;signs.frame(camera);sky?.frame(camera,q)},
    command(name,down){
      if(!custody.active)return false;
      // Whoever is held can only wriggle.
      if(down&&name==='attack')custody.tap();
      return name==='attack'||name==='aim'||name==='block'||/^(slot|next|prev|reload)/.test(name);
    },
    prompt:()=>custody.prompt,
    use(){
      if(!custody.active)return false;
      custody.yield();
      return true;
    },
    offer(){
      if(custody.active)return null;
      if(stars===1&&!sorry&&journey.mode==='walk'){
        const g=squad.guards.find(g=>g.mode==='talk');
        if(g)return {label:'Apologise',distance:squad.gap(g,journey),priority:3,use(){sorry=1.35;me.set('sorry')}};
      }
      return seen.offer(journey);
    },
    blips(){
      const list=[];
      if(!stars&&!custody.active)return list;
      if(!squad.seen&&unseen>1.1&&stars){
        const beat=world.reduced?0:Math.floor(world.time*2.6)%2;
        list.push({x:area.x,z:area.z,area:area.r,color:beat?'#ff5a66':'#4aa8ff',size:.01,label:'Search area'});
      }
      for(const g of squad.guards)if(g.responding||g.mode==='hold')
        list.push({x:g.x,z:g.z,color:g.chief?'#ffb02e':g.sees?'#ff5a66':'#4aa8ff',size:g.chief?8:6,label:g.chief?'Head of security':'Security',
          cone:g.out?null:{heading:g.puppet.heading,range:3.1*mix(1,.15,cover),angle:g.sees?1.9:1.45}});
      if(sky.drone.active)list.push({x:sky.drone.x,z:sky.drone.z,color:sky.sees?'#ff5a66':'#e9f4ff',size:5,label:'Drone'});
      for(const b of roads.live)if(!b.fall&&b.crew)list.push({x:b.x,z:b.z,color:'#ff9b2f',size:5,label:'Roadblock'});
      for(const c of sea.crews)if(!c.leaving)list.push({x:c.x,z:c.z,color:c.sees?'#ff5a66':'#4aa8ff',size:7,label:'Sea patrol'});
      return list;
    },
    get busy(){return stars>0||disguise>0||custody.active||seen.active||squad.guards.some(g=>squad.gap(g,journey)<2.2&&g.puppet.speed>0)},
    // Trouble by decree: whoever calls this also gives the position away.
    add(amount,reason=''){
      if(!squad||custody.active)return level;
      squad.tip(journey.x,journey.z,journey.y);unseen=0;
      return apply(amount,reason);
    },
    clear(){if(squad&&!custody.active)drop('cleared')},
    conceal(seconds,reason){
      if(!world.enabled||custody?.active||!Number.isFinite(seconds)||seconds<=0||world.player.down)return false;
      if(!disguise)scrutiny=0;
      disguise=Math.max(duration(seconds),disguise);
      world.emit('disguise',{seconds:disguise,reason});
      return true;
    },
    get awareness(){
      const state=stars?(squad.seen||custody.active?'chase':'searching'):seen?.active||level?'noticed':'clear';
      const search=stars?(area.r?{...area}:{x:squad.shared.x,z:squad.shared.z,r:1.1+.34*stars}):null;
      return {state,suspicion:clamp(stars?1-cool:Math.max(level,seen?.active?.45:0)),
        area:search,disguised:disguise,exits:state==='clear'?[]:escapeRoutes()};
    },
    get stars(){return stars},get level(){return level},get seen(){return !!squad?.seen&&stars>0},
    get state(){return stars?(squad.seen||unseen<1.1?'wanted':'searching'):seen?.active?'reported':'calm'},
    get searchArea(){return area},get cooling(){return cool},get blending(){return stars?blending:null},
    get guards(){return squad?.guards??[]},get records(){return records},
    get custody(){return custody},get pursuit(){return nav},get squad(){return squad},get roads(){return roads},get seaCrews(){return sea?.crews??[]},get carts(){return force?.carts??[]},get drone(){return sky?.drone??null},get blocks(){return roads?.live??[]},get witnesses(){return seen},
    route:(a,b)=>nav?.route(a,b)??null,steer:(p,dt,o)=>nav?.steer(p,dt,o),
    sightline:(...a)=>sightline(field,...a),line
  };
  // Somebody was hit, soaked or run over. If it was a guard, they react.
  // If it was a witness, the call ends there.
  function accident(type,e){
    // A jet of water in the face costs a runner some speed.
    if(type==='soak'&&(e.target===journey||e.target==='player')&&squad.of(e.by)){
      if(dragged<.3){dragged=.4;drag=.8}
      return;
    }
    if(e.by&&e.by!=='player'&&e.by!==journey)return;
    const {drone}=sky;
    if(type==='soak'&&drone.active&&(e.target==='drone'||e.target===drone||e.y!=null&&Math.hypot(e.x-drone.x,e.y-drone.y,e.z-drone.z)<.14)){
      if(sky.splash(e.amount??.2))world.toast('The drone went home to dry off');
      return;
    }
    if(seen.disturb(type,e))return;
    const boat=sea.of(e.target);
    if(boat){
      if(boat.stun<=0&&type!=='hit'){sea.stun(type==='soak'?1.6:3.4,boat.rider);crime({kind:'splash',severity:1,x:boat.x,z:boat.z,victim:boat.rider})}
      return;
    }
    let g=squad.of(e.target);
    if(!g&&!e.target&&type==='soak'&&e.x!=null)g=squad.closest(squad.guards,e,g=>squad.gap(g,e)<.08);
    if(!g)return;
    if(type!=='soak')squad.struck=squad.clock;
    if(type==='knockout'){
      if(squad.knock(g,g.puppet.down>0))crime({kind:'guard',severity:2,x:g.x,z:g.z,victim:g.puppet});
    }else if(type==='bump'){
      if((e.speed??1)>.3&&squad.knock(g))crime({kind:'guard',severity:2,x:g.x,z:g.z,victim:g.puppet});
    }else if(type==='soak'){
      g.wetness=(g.wetness||0)+(e.amount??.3);
      if(g.wetness>.55){g.wetness=0;if(squad.soak(g))crime({kind:'splash',severity:1,x:g.x,z:g.z,victim:g.puppet})}
    }else if(type==='hit'){
      g.slow=Math.max(g.slow,.7);g.hands=-.25;
      if(!world.byId.brawl&&(e.power??0)>.9)squad.knock(g);
    }
  }
  return api;
};
