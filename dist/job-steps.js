// What a job can ask for. Each entry turns a line of data from missions.js
// into a step: {enter(),update(dt),leave(),offer(j),objective,target,...}.
// update() returns true when the step is done, or a sentence when it
// failed. Steps that use water guns, brawls, vehicles or security have a
// plainer way through for when that system is missing.
import {clamp,sin,cos} from './model.js';
import {Dance} from './game-dance.js';
import {scenes} from './job-scenes.js';
import {decoy,fighting,mine,offAxis,policing,side,stars,talkReach,wheels} from './job-rules.js';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const length=route=>route.reduce((s,p,i)=>i?s+Math.hypot(p[0]-route[i-1][0],p[1]-route[i-1][1]):0,0);
const plain=text=>typeof text==='function'?text():text;

// Somebody who is up to no good at a certain spot. Water, a fist or simply
// walking up to them is enough to send them home.
export class Pest{
  constructor(run,id,from,goal,{prop=null,pace=.27,brave=0}={}){
    this.run=run;this.goal=goal;this.brave=brave;this.wet=0;
    this.actor=run.spawn(id,from[0],from[1]);
    this.start={x:from[0],z:from[1]};
    this.state='come';this.time=0;this.pace=pace;
    if(prop)this.actor.carry(prop);
  }
  get x(){return this.actor.x}
  get z(){return this.actor.z}
  get active(){return this.state==='come'||this.state==='work'}
  scare(){
    if(!this.active)return false;
    if(this.brave>0){this.brave--;this.actor.stun(.7);return false}
    this.state='flee';this.time=0;
    this.actor.drop();this.actor.gesture='cower';this.actor.stun(.25);
    return true;
  }
  update(dt){
    const {actor}=this,j=this.run.me;
    this.time+=dt;
    if(actor.stunned>0||actor.taken)return;
    const goal=this.goal.x==null?{x:this.goal[0],z:this.goal[1]}:this.goal;
    if(this.state==='come'){
      if(actor.toward(goal.x,goal.z,this.pace,dt,.13))this.state='work';
    }else if(this.state==='work'){
      actor.puppet.move(0,0,0,dt);actor.puppet.face(goal,dt,6);
      if(gap(actor,goal)>.2)this.state='come';
    }else if(this.state==='flee'){
      if(actor.toward(this.start.x,this.start.z,.58,dt,.12)||this.time>9)this.state='gone';
    }
    if(this.state==='gone'){this.run.dismiss(actor);return}
    // Being run into counts as being told off.
    if(this.active&&(j.walking||j.riding)&&gap(actor,j)<(j.riding?.17:.115)&&j.speed>.12)this.scare();
  }
}

// What hurts something fragile, as a share of its condition.
function fragile(run,s,care=1){
  const hurt=(amount,text)=>{
    if(s.cargo<=0||amount<=0)return;
    s.cargo=clamp(s.cargo-amount*care);
    if(amount*care>.09&&run.world.time-(s.warned??-9)>4){s.warned=run.world.time;run.world.toast(text)}
  };
  const aboard=e=>run.me.riding&&(!e.vehicle||e.vehicle===run.me.ride||e.other===run.me.ride);
  run.listen('crash',e=>{if(aboard(e))hurt(clamp((e.speed??1)*.42,.08,.6),'Careful! That one hurt the load')});
  run.listen('bump',e=>{if(aboard(e))hurt(.05,'')});
  run.listen('hit',e=>{if(e.target===run.me||e.target===run.world.player)hurt(.18,'You nearly dropped it')});
  run.listen('stunt',e=>{if(aboard(e))hurt(clamp((e.air??.5)*.3,.05,.4),'Wheels stay on the ground, please')});
  let top=0;
  return ()=>{
    const {air}=run.me;
    if(air>top)top=air;
    else if(!air&&top){if(top>.035)hurt(.09+top*.5,'No jumping with this');top=0}
  };
}

export const steps={
  ...scenes,
  // Walk or drive somewhere.
  goto(run,d){
    const at=run.where(d.at);
    return {objective:d.text,target:at,marks:[{...at,radius:d.radius??.16}],
      enter(){if(d.prop)run.carry(d.prop)},
      update:()=>(!d.ashore||run.me.walking)&&gap(run.me,at)<(d.radius??.24)};
  },

  // Find a person and press E. The conversation then runs on its own.
  talk(run,d){
    let began=false,over=false;
    const s={
      objective:d.text??'Talk to '+run.nameOf(d.to),marks:[],
      get target(){return began?null:run.where(d.to)},
      enter(){if(d.now)s.begin()},
      begin(){
        if(began)return;
        began=true;s.objective='Talking to '+run.nameOf(d.to);s.marks.length=0;
        run.talk.say(d.lines,{radio:d.radio,done(){over=true}});
      },
      offer(j){
        if(began)return over||!j.walking?null:{label:'Next',distance:0,priority:3,use:()=>run.talk.skip()};
        const at=run.where(d.to),far=gap(j,at);
        return j.walking&&far<talkReach?{label:'Talk to '+run.nameOf(d.to),distance:far,priority:2,speaker:at,use:()=>s.begin()}:null;
      },
      update(){
        if(!began&&!s.marks.length)s.marks.push({...run.where(d.to),radius:.11});
        return over;
      }
    };
    return s;
  },

  // Lines that nobody has to stand still for.
  say(run,d){
    let over=false;
    return {objective:d.text??'Listen',target:null,
      enter(){run.talk.say(d.lines,{radio:d.radio!==false,done(){over=true}})},
      offer:j=>!over&&j.walking?{label:'Next',distance:.3,use:()=>run.talk.skip()}:null,
      update:()=>over};
  },

  // Pick things up, or put a hand on them. With a verb it takes a press of
  // E, otherwise walking into them is enough.
  collect(run,d){
    const s={
      get objective(){return plain(d.text)},total:d.items.length,progress:0,things:[],marks:[],target:null,
      enter(){
        s.things=d.items.map((at,i)=>{
          const p=run.where(at),id=d.props?.[i]??d.prop;
          return {...p,mesh:id?run.put(id,p.x,p.z,{float:d.float!==false&&!d.verb,angle:at[2]??0,keep:d.keep}):null};
        });
        s.aim();
      },
      aim(){
        let best=1e9;
        s.target=null;s.marks.length=0;
        for(const t of s.things){
          if(t.done)continue;
          if(s.marks.length<5&&!d.hidden)s.marks.push({x:t.x,z:t.z,radius:.08,strength:.8});
          const far=gap(run.me,t);
          if(far<best){best=far;s.target=t}
        }
        // A search only gives a rough idea.
        if(d.hidden)s.target=d.area?run.where(d.area):null;
      },
      take(t){
        if(t.done)return;
        t.done=true;s.progress++;
        if(t.mesh&&!d.keep)run.drop(t.mesh);
        if(d.each?.[s.progress-1])run.talk.say([d.each[s.progress-1]],{radio:true});
        if(d.crime)run.world.emit('crime',{kind:d.crime,severity:2,x:t.x,z:t.z});
        s.aim();
      },
      offer(j){
        if(!d.verb||!j.walking)return null;
        let best=null,far=.3;
        for(const t of s.things)if(!t.done&&gap(j,t)<far){far=gap(j,t);best=t}
        return best&&{label:d.verb,distance:far,priority:1.5,use:()=>s.take(best)};
      },
      update(){
        if(!d.verb)for(const t of s.things)if(!t.done&&gap(run.me,t)<(run.me.riding?.17:.12))s.take(t);
        if(!d.hidden&&run.tick%20===0)s.aim();
        return s.progress>=s.total;
      }
    };
    return s;
  },

  // Carry something to one address or several.
  deliver(run,d){
    const stops=(d.stops??[d.to]).map(at=>({...run.where(at),at}));
    let next=0,wear=null,rival=null,beaten=false;
    const s={
      get objective(){return plain(d.text)},total:stops.length>1?stops.length:0,
      get progress(){return s.total?next:null},cargo:d.fragile?1:null,strict:true,marks:[],
      get target(){return stops[next]??null},
      enter(){
        run.carry(d.prop);
        if(d.sprinklers)for(const p of stops)run.put('lever',p.x,p.z);
        if(d.fragile)wear=fragile(run,s,d.care);
        if(d.rival){
          rival=run.spawn(d.rival.who,...d.rival.route[0]);
          rival.carry(d.rival.prop);
          const time=(run.limit(d.time)??60)*(d.rival.share??.97);
          rival.walk(d.rival.route,length(d.rival.route)/time,()=>{beaten=true});
        }
        s.aim();
      },
      aim(){s.marks.length=0;if(stops[next])s.marks.push({x:stops[next].x,z:stops[next].z,radius:.15})},
      offer(j){
        const t=stops[next];
        if(!d.verb||!t||!j.walking||gap(j,t)>.34)return null;
        return {label:d.verb,distance:gap(j,t),priority:1.5,use:()=>s.hand()};
      },
      hand(){
        if(d.sprinklers){
          const {x,z}=stops[next];
          run.world.emit('splash',{x,z,speed:.5});
          run.world.byId.particles?.burst?.({kind:'water',x,z,y:run.world.field.floor(x,z)+.12,vy:.45,count:32});
        }
        const line=d.each?.[next];
        next++;s.aim();
        if(line)run.talk.say([line]);
        if(next<stops.length)run.world.emit('job',{id:run.def.id,state:'step',title:run.def.title,objective:s.objective,reward:0});
      },
      update(){
        wear?.();
        if(s.cargo!=null&&s.cargo<=0)return d.broken??'It did not survive the trip';
        if(beaten&&next<stops.length)return d.rival.line??'They got there first';
        const t=stops[next];
        // Slow down to hand it over.
        if(!d.verb&&t&&gap(run.me,t)<(run.me.riding?.32:.2)&&run.me.speed<.95)s.hand();
        if(next<stops.length)return false;
        run.flags.condition=s.cargo??1;
        return true;
      },
      leave(){if(rival)run.dismiss(rival);run.carry(null)}
    };
    return s;
  },

  // Hold still inside a circle: hold a cable, record a sound.
  hold(run,d){
    const at=run.where(d.at),need=d.seconds,radius=d.radius??.2;
    let time=0,said=0,still=0;
    const recording=d.record?{name:d.record,rolling:false,left:need}:null;
    const s={objective:d.text,target:at,total:1,progress:0,marks:[{...at,radius}],
      update(dt){
        const inside=gap(run.me,at)<radius&&!run.me.riding,calm=!d.quiet||run.me.speed<.03&&!run.me.air;
        if(inside&&calm){
          time+=dt;still=0;
          if(d.lines&&said<d.lines.length&&time>(said+.4)*need/d.lines.length)run.talk.say([d.lines[said++]],{radio:d.radio!==false});
        }else if(inside&&time>.4){
          still+=dt;
          if(still>.25){time=Math.max(0,time-dt*2);if(!s.told&&d.noise){s.told=true;run.world.toast(d.noise)}}
        }else time=Math.max(0,time-dt*.5);
        s.progress=clamp(time/need);
        if(recording){
          recording.rolling=calm;
          recording.left=Math.ceil(Math.max(0,need-time));
          s.recording=inside?recording:null;
        }
        return time>=need&&!run.talk.active;
      }};
    return s;
  },

  // Keep an eye on somebody without being noticed.
  follow(run,d){
    let who,doubt=0,lost=0,arrived=false,turn=0;
    const s={objective:d.text,strict:true,cargo:1,total:1,progress:0,marks:[],
      get target(){return who},
      enter(){
        who=run.spawn(d.who,...d.route[0]);
        who.gesture='push';
        if(d.prop)s.trolley=run.put(d.prop,who.x,who.z);
        if(d.load)s.load=run.put(d.load,who.x,who.z);
        who.walk(d.route,d.pace??.2,()=>{arrived=true});
        if(d.lines)run.talk.say(d.lines,{radio:true});
      },
      update(dt){
        const p=who.puppet,far=gap(run.me,who);
        if(s.trolley){
          const h=p.heading,x=p.x-sin(h)*.13,z=p.z-cos(h)*.13;
          run.move(s.trolley,x,z,h);
          if(s.load)run.move(s.load,x,z,h,.105);
        }
        // They look over their shoulder whenever they stop.
        const looking=who.pause>.35;
        turn=clamp(turn+(looking?dt*3:-dt*3));
        p.lookBack=turn;
        if(looking)p.face(run.me,dt,5);
        const near=d.near??.62,seen=far<near||looking&&far<near*2.6&&run.me.speed>.03&&!run.me.dancing;
        doubt=clamp(doubt+(seen?dt*(far<near*.6?.9:.42):-dt*.16));
        s.cargo=1-doubt;
        lost=far>(d.far??3.1)?lost+dt:Math.max(0,lost-dt*2);
        s.progress=who.progress;
        s.objective=lost>.6?'You are losing them. Get closer':doubt>.45?'Too close. Hang back or dance':looking?'Stand still. They are looking':d.text;
        if(doubt>=1)return d.spotted??'You were spotted';
        if(lost>6)return 'You lost them';
        return arrived;
      },
      leave(){
        if(s.trolley)run.drop(s.trolley);
        if(s.load)run.drop(s.load);
        run.dismiss(who);
      }
    };
    return s;
  },

  // Shake off security. Without a security system, outrun two stewards.
  lose(run,d){
    const real=policing(run.world);
    let began=false,free=false,caught=false,clear=0,held=0,time=0,guards=[];
    const s={objective:d.text??'Lose security',target:null,marks:[],total:1,progress:0,
      enter(){
        if(real){
          run.listen('busted',()=>{caught=true});
          run.listen('evaded',()=>{free=true});
          const {heat}=run.world.byId,want=d.stars??1;
          if(stars(run.world)<want)heat.add?.(want-stars(run.world)+.15,d.kind??'Wanted for questioning');
        }else{
          const j=run.me,s0=Math.sin(j.yaw),c0=Math.cos(j.yaw);
          for(let i=0;i<2;i++){
            const p=run.world.field.nearest(j.x+s0*.8+(i?.2:-.2)*c0,j.z+c0*.8-(i?.2:-.2)*s0,.7);
            if(p)guards.push(run.spawn('steward',p.x,p.z,j.yaw));
          }
          for(const g of guards){g.after=j;g.pace=.41}
        }
        if(d.lines)run.talk.say(d.lines);
      },
      update(dt){
        time+=dt;
        if(real){
          began||=stars(run.world)>0;
          if(caught)return 'Security caught you';
          s.progress=clamp(run.world.byId.heat.cooling??0);
          // The alarm never went off, so there is nothing to lose.
          return free||began&&!stars(run.world)||!began&&time>4;
        }
        let near=9;
        for(const g of guards)near=Math.min(near,gap(g,run.me));
        clear=near>1.5?clear+dt:Math.max(0,clear-dt);
        held=near<.2&&time>2?held+dt:0;
        s.progress=clamp(clear/4);
        if(held>1.3)return 'Security caught you';
        return clear>4||!guards.length;
      },
      leave(){for(const g of guards)run.dismiss(g)}
    };
    return s;
  },

  // Drench people or things.
  soak(run,d){
    const s={objective:d.text,total:d.items.length,progress:0,marks:[],target:null,things:[],
      enter(){
        s.things=d.items.map((at,i)=>{
          const p=run.where(at),id=d.props?.[i]??d.prop,angle=at[2]??0;
          return {...p,water:0,need:d.need??1,mesh:id?run.put(id,p.x,p.z,{angle,keep:true,poster:d.poster}):null,
            body:decoy(run.world,p.x,p.z,{y:d.y??.04,height:d.height??.24})};
        });
        run.listen('soak',e=>{
          const t=s.things.find(t=>t.body===e.target);
          if(t&&mine(run.world,e.by))s.splash(t,e.amount??.25);
        });
        // A splash close by counts too, for anything that lands beside it.
        run.listen('burst',e=>{for(const t of s.things)if(e.x!=null&&gap(e,t)<.22)s.splash(t,.7)});
        s.aim();
      },
      splash(t,amount){
        if(t.done)return;
        t.water+=amount;
        if(t.water<t.need)return;
        t.done=true;s.progress++;
        run.world.puppets.remove(t.body);
        // Only the paper comes off. The panel stays.
        if(d.poster)run.strip(t.mesh);
        else if(!d.keep)run.drop(t.mesh);
        if(d.each?.[s.progress-1])run.talk.say([d.each[s.progress-1]],{radio:true});
        s.aim();
      },
      aim(){
        let best=1e9;s.target=null;s.marks.length=0;
        for(const t of s.things){
          if(t.done)continue;
          if(s.marks.length<5)s.marks.push({x:t.x,z:t.z,radius:.12,hue:'side'});
          const far=gap(run.me,t);
          if(far<best){best=far;s.target=t}
        }
      },
      offer(j){
        if(!j.walking)return null;
        const t=s.target;
        return t&&gap(j,t)<.4?{label:'Throw a cup of water',distance:gap(j,t),priority:1.5,use:()=>{
          run.world.emit('splash',{x:t.x,z:t.z,speed:.3});s.splash(t,t.need*.51);
        }}:null;
      },
      update(){if(run.tick%20===0)s.aim();return s.progress>=s.total},
      leave(){for(const t of s.things)if(!t.done)run.world.puppets.remove(t.body)}
    };
    return s;
  },

  // Win a fist fight. Without a brawl system, stare them down.
  brawl(run,d){
    const real=fighting(run.world);
    let foes=[];
    const s={objective:d.text,total:d.foes.length,progress:0,marks:[],
      get target(){return foes.find(f=>!f.beaten)?.actor??null},
      enter(){
        foes=d.foes.map(([who,...at],i)=>{
          const actor=run.cast.get(who)??run.spawn(who,at[0],at[1]);
          actor.gesture='fold';
          return {actor,nerve:3,index:i};
        });
        if(d.lines)run.talk.say(d.lines);
        run.listen('knockout',e=>{
          const f=foes.find(f=>f.actor.puppet===e.target);
          if(f&&!f.beaten)s.beat(f);
        });
        const {brawl}=run.world.byId;
        // First aid leaves the visitor weak. A new attempt starts even.
        if(run.fails)brawl?.heal?.(run.world.player.max);
        // Split the challenge across three shorter bouts in the finale.
        // After a loss, give the player room to learn before the skip offer.
        const stats=run.fails?{skill:.16,health:36,power:.35}:
          {skill:.42,health:d.level===1?59:46,power:.9};
        for(const f of foes)if(brawl?.engage){
          brawl.fighter(f.actor.puppet,{...stats,name:f.actor.name});
          brawl.engage(f.actor.puppet);
        }
      },
      beat(f){f.beaten=true;s.progress++},
      offer(j){
        if(real||!j.walking)return null;
        const f=foes.filter(f=>!f.beaten).sort((a,b)=>gap(a.actor,j)-gap(b.actor,j))[0];
        if(!f||gap(f.actor,j)>.32)return null;
        return {label:['Tell them to move','Hold your ground','Step closer'][f.nerve%3],distance:gap(f.actor,j),priority:1.5,use(){
          f.actor.stun(.4);
          if(--f.nerve<=0){s.beat(f);f.actor.gesture='cower';f.actor.walk([[f.actor.home.x,f.actor.home.z]],.5)}
        }};
      },
      update(dt){
        if(!real||!run.world.byId.brawl.engage)for(const f of foes){
          if(f.beaten||f.actor.taken||f.actor.stunned>0)continue;
          const {actor}=f;
          if(gap(actor,run.me)>.24+.1*f.index)actor.toward(run.me.x,run.me.z,.26,dt,.2);
          else{actor.puppet.move(0,0,0,dt);actor.puppet.face(run.me,dt,6)}
        }
        return s.progress>=s.total;
      },
      leave(){for(const f of foes)if(!d.keep)run.dismiss(f.actor)}
    };
    return s;
  },

  // Get the picture. P works, and so does E when the subject is in view.
  photo(run,d){
    let n=0;
    const shots=d.shots.map(q=>({...q,...run.where(q.at),look:run.where(q.of)}));
    const s={get objective(){return shots[n]?.text??d.text},total:shots.length,progress:0,marks:[],
      get target(){return shots[n]??null},
      framed(j){
        const q=shots[n];
        return !!q&&(j.walking||j.riding)&&gap(j,q)<(q.radius??.42)&&offAxis(j,q.look.x,q.look.z)<.42;
      },
      shoot(){
        const q=shots[n];
        n++;s.progress=n;s.aim();
        if(q.line)run.talk.say([q.line],{radio:true});
      },
      aim(){s.marks.length=0;if(shots[n])s.marks.push({x:shots[n].x,z:shots[n].z,radius:.18})},
      enter(){
        s.aim();
        run.listen('photo',()=>{if(s.framed(run.me))s.shoot()});
      },
      offer(j){
        const q=shots[n];
        if(!q||!j.walking||gap(j,q)>(q.radius??.42))return null;
        return s.framed(j)?{label:'Take the photo',distance:.05,priority:1.5,use:()=>s.shoot()}
          :{label:'Turn to face '+(q.name??'it'),distance:.2,priority:1,use(){j.yaw=Math.atan2(j.x-q.look.x,j.z-q.look.z)}};
      },
      update:()=>n>=shots.length};
    return s;
  },

  // Pass every gate in order, against the clock or a rival.
  race(run,d){
    const gates=d.route.map((p,i,r)=>{
      const a=r[Math.max(0,i-1)],b=r[Math.min(r.length-1,i+1)];
      return {x:p[0],z:p[1],half:d.half??.3,yaw:Math.atan2(a[0]-b[0],a[1]-b[1])};
    });
    let n=0,rival=null,beaten=false;
    const s={objective:d.text,strict:true,total:gates.length,progress:0,gates,marks:[],
      get target(){return gates[n]??null},
      enter(){
        if(!d.rival)return;
        rival=run.spawn(d.rival.who,d.route[0][0],d.route[0][1]);
        rival.walk(d.route,d.rival.pace??.5,()=>{beaten=true});
      },
      update(){
        while(n<gates.length&&gap(run.me,gates[n])<gates[n].half*1.15){n++;s.progress=n}
        if(n>=gates.length)return true;
        return beaten?d.rival.line??'You came second':false;
      },
      leave(){if(rival)run.dismiss(rival)}};
    return s;
  },

  // Show off. Any vehicle or a brave run up a ramp will do.
  stunt(run,d){
    const s={get objective(){return plain(d.text)},total:d.count??1,progress:0,marks:[],target:null,
      enter(){
        run.listen('stunt',e=>{if((e.air??0)>=(d.air??.45))s.jump()});
        s.aim();
      },
      jump(){
        s.progress++;
        if(d.each?.[s.progress-1]&&s.progress<=s.total)run.talk.say([d.each[s.progress-1]],{radio:true});
      },
      aim(){
        let best=1e9;
        const ramps=run.world.ramps;
        for(const r of ramps?.length?ramps:[{x:2.2,z:7.4}]){const far=gap(run.me,r);if(far<best){best=far;s.target=r}}
        s.marks.length=0;if(s.target)s.marks.push({x:s.target.x,z:s.target.z,radius:.3});
      },
      update(){
        if(run.tick%30===0)s.aim();
        const j=run.me;
        if(j.walking&&j.air>.015&&gap(j,s.target)<.45)s.airborne=true;
        if(s.airborne&&!j.air){
          if(j.walking&&gap(j,s.target)<.75)s.jump();
          s.airborne=false;
        }
        return s.progress>=s.total;
      }};
    return s;
  },

  // Keep them off something until help arrives.
  protect(run,d){
    const at=run.where(d.at);
    let time=0,wave=1.2,sent=0,pests=[],thing=null;
    const s={get objective(){return plain(d.text)},target:at,cargo:1,total:1,progress:0,strict:true,marks:[{...at,radius:.2,hue:'danger'}],
      enter(){
        if(d.prop)thing=run.put(d.prop,at.x,at.z,{angle:d.angle??0,keep:true});
        run.listen('soak',e=>{
          const p=pests.find(p=>p.actor.puppet===e.target);
          if(p&&mine(run.world,e.by)&&(p.wet+=e.amount??.25)>.3){p.wet=0;p.scare()}
        });
        for(const type of ['hit','knockout'])run.listen(type,e=>{
          const p=pests.find(p=>p.actor.puppet===e.target);
          if(p&&mine(run.world,e.by)){p.brave=0;p.scare()}
        });
        if(d.lines)run.talk.say(d.lines,{radio:true});
      },
      update(dt){
        time+=dt;wave-=dt;
        if(wave<=0&&time<d.seconds-3){
          wave=d.every*(1-.35*time/d.seconds);
          const from=d.from[sent%d.from.length],who=d.who[sent%d.who.length];
          pests.push(new Pest(run,who,from,at,{prop:d.tool,pace:d.pace??.27}));sent++;
        }
        let near=null;
        for(const p of pests){
          p.update(dt);
          if(p.state==='work')s.cargo=clamp(s.cargo-dt*(d.rate??.12));
          if(p.active&&(!near||gap(p,at)<gap(near,at)))near=p;
        }
        pests=pests.filter(p=>p.state!=='gone');
        s.target=near??at;
        s.progress=clamp(time/d.seconds);
        if(s.cargo<=0)return d.ruined??'They got to it';
        if(gap(run.me,at)>4.5)return 'You left it unguarded';
        return time>=d.seconds;
      },
      leave(){for(const p of pests)run.dismiss(p.actor);if(thing)run.drop(thing)}
    };
    return s;
  },

  // Two ways to go on. Look at one side and press E, or use the phone.
  choose(run,d){
    let picked=-1;
    const at=run.where(d.to);
    const s={objective:d.text??'Choose',get target(){return gap(run.me,at)>.6?at:null},options:d.options.map(o=>({label:o.label})),marks:[],
      enter(){if(d.lines)run.talk.say(d.lines)},
      choose(i){
        if(picked>=0||!d.options[i])return false;
        picked=i;
        const o=d.options[i];
        run.flags[d.flag]=o.value??i;
        s.options=null;
        if(o.lines)run.talk.say(o.lines);
        return true;
      },
      offer(j){
        if(picked>=0)return run.talk.active&&j.walking?{label:'Next',distance:0,priority:3,use:()=>run.talk.skip()}:null;
        if(!j.walking||gap(j,at)>.7)return null;
        // Divide a full turn equally so every route is accessible with E.
        const angle=side(j,at.x,at.z);
        const i=Math.min(d.options.length-1,Math.floor((angle/Math.PI+1)*.5*d.options.length));
        return {label:d.options[i].label+(d.options.length>1?' (turn to choose)':''),distance:0,priority:3,use:()=>s.choose(i)};
      },
      update:()=>picked>=0&&!run.talk.active};
    return s;
  },

  // Catch somebody who does not want to be caught.
  chase(run,d){
    let who,slow=0,lost=0,home=false,began=0;
    const s={objective:d.text,strict:true,marks:[],total:1,progress:0,get target(){return who},
      enter(){
        who=run.spawn(d.who,...d.route[0]);
        if(d.prop)who.carry(d.prop);
        who.walk(d.route,d.pace??.5,()=>{home=true});
        who.pause=.7;
        const slip=e=>{if(e.target===who.puppet&&mine(run.world,e.by))slow=Math.max(slow,e.type==='soak'?.7:1.6)};
        run.listen('soak',slip);run.listen('hit',slip);run.listen('knockout',e=>{if(e.target===who.puppet)s.caught=true});
        if(d.lines)run.talk.say(d.lines);
      },
      update(dt){
        slow=Math.max(0,slow-dt);began+=dt;
        const far=gap(run.me,who);
        // Tire a little over the distance, and look back when well ahead.
        who.pace=(d.pace??.5)*(slow>0?.35:1)*(far>1.5?.8:1)*(1-.12*clamp(began/40));
        lost=far>(d.far??3.4)?lost+dt:0;
        s.progress=who.progress;
        if(s.caught||far<(run.me.riding?.2:.125)){
          who.route=null;who.drop();who.gesture='cower';
          return true;
        }
        return home?d.away??'They got away':lost>5?'You lost them':false;
      },
      leave(){if(!d.keep)run.dismiss(who)}
    };
    return s;
  },

  // Bring somebody along at their own speed.
  escort(run,d){
    const at=run.where(d.to);
    let who,wait=0,pests=[],sent=0,met=false;
    const s={get objective(){return !met?'Meet '+who.name:wait>1?'Wait for '+who.name:pests.some(p=>p.active)?d.warn??'Clear the way':d.text},
      strict:true,cargo:d.trouble?1:null,get target(){return !met||wait>1?who:at},marks:[{...at,radius:.2}],total:1,progress:0,
      enter(){
        who=run.cast.get(d.who)??run.spawn(d.who,...d.from);
        met=gap(who,run.me)<.8;
        if(met)who.after=run.me;
        who.pace=d.pace??.27;who.trail.length=0;
        s.whole=Math.max(.5,gap(who,at));
        const shoo=(e,much)=>{
          const p=pests.find(p=>p.actor.puppet===e.target);
          if(p&&mine(run.world,e.by)&&(p.wet+=much)>.3){p.wet=0;p.scare()}
        };
        run.listen('soak',e=>shoo(e,e.amount??.25));
        run.listen('hit',e=>shoo(e,1));run.listen('knockout',e=>shoo(e,1));
      },
      update(dt){
        const far=gap(who,run.me);
        if(!met){
          if(far>.8)return false;
          met=true;who.after=run.me;
        }
        wait=far>1.15?wait+dt:0;
        for(let i=sent;i<(d.trouble?.length??0);i++){
          const t=d.trouble[i];
          if(gap(who,{x:t.near[0],z:t.near[1]})>1)continue;
          sent=i+1;
          for(const [id,...from] of t.pests)pests.push(new Pest(run,id,from,who,{prop:t.prop,pace:.25}));
          if(t.line)run.talk.say([t.line]);
        }
        for(const p of pests){
          p.update(dt);
          if(p.state==='work')s.cargo=clamp(s.cargo-dt*.09);
        }
        pests=pests.filter(p=>p.state!=='gone');
        s.progress=clamp(1-gap(who,at)/s.whole);
        if(s.cargo!=null&&s.cargo<=0)return d.failed??'They have had enough and left';
        if(wait>9)return 'You left '+who.name+' behind';
        return gap(who,at)<.42&&gap(run.me,at)<.5;
      },
      leave(){for(const p of pests)run.dismiss(p.actor);who.after=null;if(!d.keep)run.dismiss(who);else{who.home={x:who.x,z:who.z,heading:who.puppet.heading};run.cast.set(d.who,who)}}
    };
    return s;
  },

  // Hit the beat. Shares its rules with the dance floor.
  dance(run,d){
    let round=null;
    const at=run.where(d.at);
    const s={get objective(){return round?round.prompt:d.text},get target(){return round?null:at},marks:[{...at,radius:.24}],
      total:d.beats??16,get progress(){return round?.beat??0},
      get timer(){return null},
      command:(name,down)=>round?.command(name,down)??false,
      offer(j){
        return !round&&j.walking&&gap(j,at)<.5?{label:'Dance',distance:gap(j,at),priority:1.5,use(){
          round=new Dance(run.world,{beats:d.beats??16,level:d.level??1,panel:d.panel??null});
        }}:null;
      },
      update(dt){
        if(!round)return false;
        round.update(dt,run.me);
        if(!round.done)return false;
        run.flags.dance=round.accuracy;
        return round.accuracy>=(d.need??.55)?true:'Off the beat. Once more';
      },
      leave(){round?.close()}};
    return s;
  },

  // Put a shoulder against something on wheels.
  push(run,d){
    const to=run.where(d.to),from=run.where(d.from);
    let thing,x=from.x,z=from.z,speed=0;
    const whole=gap(from,to);
    const s={objective:d.text,marks:[{...to,radius:.18}],total:1,progress:0,
      get target(){return gap(run.me,{x,z})>.5?{x,z}:to},
      enter(){thing=run.put(d.prop,x,z,{angle:Math.atan2(x-to.x,z-to.z)})},
      update(dt){
        const j=run.me,dx=x-j.x,dz=z-j.z,far=Math.hypot(dx,dz)||1,h=Math.atan2(x-to.x,z-to.z);
        const toward=(-Math.sin(h)*dx-Math.cos(h)*dz)/far;
        const pushing=j.walking&&far<.24&&toward>.3&&Math.hypot(j.forward,j.right)>.2;
        speed=clamp(speed+(pushing?.16:-.22)*dt,0,.17);
        const left=gap({x,z},to),step=Math.min(left,speed*dt);
        x-=Math.sin(h)*step;z-=Math.cos(h)*step;
        // The load is solid. Keep the player behind it.
        if(j.walking&&far<.15){j.push.x-=dx/far*dt*3.4;j.push.z-=dz/far*dt*3.4}
        run.move(thing,x,z,h);
        s.progress=clamp(1-left/whole);
        return left<.06;
      },
      leave(){if(d.gone!==false)run.drop(thing)}};
    return s;
  },

  // Something light that the wind keeps moving out of reach.
  catch(run,d){
    let thing,leg=0,x=0,z=0,hop=0,rest=0;
    const s={objective:d.text,marks:[],target:null,total:1,progress:0,
      enter(){[x,z]=d.route[0];leg=1;thing=run.put(d.prop,x,z,{spin:3});s.target={x,z}},
      update(dt){
        const at=d.route[leg],far=gap(run.me,{x,z});
        rest-=dt;
        // It waits until somebody is almost there, then takes off again.
        if(at&&rest<0&&(hop>0||far<.42)){
          const dx=at[0]-x,dz=at[1]-z,left=Math.hypot(dx,dz);
          hop+=dt;
          const step=Math.min(left,(d.pace??.5)*dt);
          x+=dx/(left||1)*step;z+=dz/(left||1)*step;
          if(left<.03){leg++;hop=0;rest=.55+.2*(leg%3)}
        }
        run.move(thing,x,z,null,run.world.reduced?.05:.05+.09*Math.abs(Math.sin(hop*5.2))*(hop>0?1:.2));
        s.target.x=x;s.target.z=z;
        s.progress=(leg-1)/d.route.length;
        return far<.115;
      },
      leave(){run.drop(thing)}};
    return s;
  },

  // Find some wheels. Skipped when the island has none.
  ride(run,d){
    const p=run.where(d.near);
    return {objective:d.text,target:p,marks:[],
      enter(){
        if(!run.me.riding&&wheels(run.world))run.lend(d.kind??'scooter',p);
        this.target=run.lent??p;
      },
      // The free ride takes precedence over nearby optional collectibles.
      offer(j){
        const offer=run.world.byId.vehicles?.offer?.(j);
        return offer&&offer.vehicle===run.lent?{...offer,priority:1.5}:null;
      },
      // Setting off on foot is an answer as well.
      update:()=>run.me.riding||!wheels(run.world)||gap(run.me,p)>1.7};
  },

  // Take a passenger. They comment on every bump.
  taxi(run,d){
    const from=run.where(d.from),to=run.where(d.to);
    let who,aboard=false,wear=null,chat=4;
    const s={get objective(){return aboard?'Drive '+run.nameOf(d.who)+' to '+d.place:'Pick up '+run.nameOf(d.who)},
      get target(){return aboard?to:from},cargo:1,strict:true,marks:[],
      enter(){
        who=run.spawn(d.who,from.x,from.z);who.gesture='wave';
        s.marks.push({...from,radius:.2});
        const care=fragile(run,s,d.care??.8);
        wear=()=>{if(aboard)care();else s.cargo=1};
        const cry=text=>{if(aboard&&!run.talk.active)run.talk.say([[d.who,text]])};
        run.listen('crash',()=>cry(run.dice.pick(d.ouch)));
        run.listen('stunt',()=>cry(run.dice.pick(d.whee)));
      },
      update(dt){
        const j=run.me,riding=j.riding||!wheels(run.world);
        wear();
        if(!aboard){
          if(riding&&gap(j,from)<.42&&j.speed<.3){
            aboard=true;who.gesture='sit';who.still=true;
            s.marks[0]={...to,radius:.2};
            run.talk.say([d.hello]);
          }
          return false;
        }
        if(j.riding)who.sit(j);
        else{who.gesture='idle';who.puppet.lift=0;who.after=j;who.pace=.4;who.still=false}
        chat-=dt;
        if(chat<0&&!run.talk.active){chat=7+run.dice.next()*5;run.talk.say([[d.who,run.dice.pick(j.speed>1?d.fast:d.slow)]])}
        if(s.cargo<=0)return run.nameOf(d.who)+' got out and walked';
        if(gap(j,to)<.42&&j.speed<.3&&gap(who,j)<.6){run.flags.condition=s.cargo;return true}
        return false;
      },
      leave(){run.dismiss(who)}};
    return s;
  }
};
