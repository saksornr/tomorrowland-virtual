// One story job, including the trip to the giver. Self-contained for page.evaluate.
// Shortcuts: phone calls for start/choices, instant camera turns, perfect knowledge
// of waypoints, opponent wind-ups and silent beat timing, accelerated simulation
// without rendering every tick. The phone can pick an option at any distance.
// Walk untimed legs, sprint deadlines and chases. Drive the first stretch of a
// loan then finish on foot. Use the launch on the waterfront. Cups when dry.
// No resets, synthetic events, direct step calls, dialogue skips or state edits.
export const play=async(t,{id='finale',ending,end,until,choices={},profile='careful',trace=false,fightOnly=false})=>{
  const w=t.world,p=w.journey,{jobs:j,heat,brawl,soakers,island}=w.byId;
  const log=id==='finale'?(globalThis.finaleLog??=[]):[];
  const heard=id==='finale'?(globalThis.finaleHeard??=[]):[];
  const off=w.on('*',e=>{
    if(trace&&['crime','heat','busted'].includes(e.type))console.log('event',id,w.time.toFixed(1),e.type,e.kind,e.stars,e.victim?.cast,e.victim?.id);
    if(['cue','ending','power','venue'].includes(e.type))heard.push(e.type+':'+(e.state??e.id)+(e.control?'='+e.control:''));
  });
  const run=(s,hz=10)=>{for(let i=0;i<Math.round(s*hz);i++){p.update(1/hz);w.update(1/hz,w.time)}};
  const gap=q=>Math.hypot(p.x-q.x,p.z-q.z),face=q=>Math.atan2(p.x-q.x,p.z-q.z);
  const tap=name=>{w.command(name,true);w.command(name,false)};
  const use=()=>{p.refresh();p.use()};
  let anchor,detour=0,path=[],dest,step,start=w.time,since=0,dance=0,leg=0,rideStart,failures=0,sailed=false,failedTime=0,attempt=start;
  function walk(q,fast=false,reach=.08){
    const far=gap(q);
    if(far<reach){p.stop();return true}
    if(!dest||Math.hypot(dest.x-q.x,dest.z-q.z)>(fast?.12:.45)){
      dest={...q};path=heat.pursuit.route(p,q)?.points.slice(1)??[];
    }
    while(path.length&&gap(path[0])<.065)path.shift();
    // Keep to the middle of the narrow East Pier stairs.
    const next=(p.x>18&&q.x>18)||far<.32?q:path[0]??q;
    if(!anchor||gap(anchor)>.035)anchor={x:p.x,z:p.z,time:w.time};
    if(w.time-anchor.time>.75){
      anchor=null;dest=null;
      if(p.prompt.includes('cart')&&!j.active?.data.fragile){p.jump();if(j.active?.data.do!=='hold')detour=7}
      else detour=6;
    }
    if(detour>0){detour--;p.move(1,.2,true);return false}
    p.yaw=face(next);
    // The coarse lattice can round a corner through a railing. Steer
    // around the actual collision edge, as in the opening browser run.
    if(p.walking&&far>.12){
      const heading=p.yaw;
      const eyes=j.active?.data.eyes;
      const avoid=eyes?.find(([x,z])=>gap({x,z})<.55);
      const edge=avoid?Math.min(.24,Math.hypot(avoid[0]-p.x,avoid[1]-p.z)):0;
      const car=w.byId.vehicles.nearest(p.x,p.z,.49,v=>!v.spec.sea&&Math.abs(v.y-p.y)<.12);
      const clearance=car?Math.min(.038,car.gap(p.x,p.z)):0;
      for(const offset of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8]){
        const h=heading+offset*Math.PI/8;
        let y=p.y,clear=true;
        for(let dist=.012;dist<Math.min(.12,gap(next));dist+=.012){
          const x=p.x-dist*Math.sin(h),z=p.z-dist*Math.cos(h);
          if(avoid&&Math.hypot(avoid[0]-x,avoid[1]-z)<edge-.001){clear=false;break}
          if(!w.field.valid(x,z,y)||car&&far>.34&&car.gap(x,z)<clearance-.001){clear=false;break}
          y=w.field.floor(x,z);
        }
        if(clear){p.yaw=h;break}
      }
    }
    p.move(0,1,fast&&(far>.22||j.active?.data.do==='chase'));
    return false;
  }
  const tool=n=>{if(soakers.current.id!==(n===1?'hands':'pistol'))tap('slot'+n)};
  const spray=q=>{
    tool(2);p.yaw=face(q)+.068/gap(q);p.pitch=.08;
    w.command('attack',true);run(.5,30);w.command('attack',false);
  };
  try{
    // A stray punch can raise an alarm that outlasts the job. Lose it
    // on foot before calling the next giver. Exclude recovery from timing.
    const lane=[{x:-14,z:1},{x:0,z:11},{x:10,z:2}];
    const flee=()=>{
      // After the first straight, follow the guard system's open lanes
      // rather than doubling back through the cordon at the gate.
      const exit=leg&&heat.stars>1?heat.awareness.exits[0]:null;
      if(walk(exit??lane[leg%3],true,exit?.22:.5))leg++;
    };
    while(!j.active&&(heat.stars||heat.custody.active)&&w.time-start<180){
      if(heat.custody.active)p.stop();
      else flee();
      run(.1);
    }
    failedTime=w.time-start;attempt=w.time;
    if(!j.active&&!j.start(id))throw Error('Cannot start '+id+' stars '+heat.stars);
    while(j.active&&w.time-start<1200){
      const a=j.active,d=a.data,c=j.current,q=c.target,key=d.checkpoint??d.do;
      if(fightOnly&&d.do!=='brawl')return {failures};
      if(until&&key===until&&c.state==='active')return {at:key,power:island.power,log,heard};
      if(a.step!==step){
        if(a.step){
          if(step===null)failedTime+=w.time-attempt;
          attempt=w.time;
        }
        p.stop();step=a.step;dest=null;since=w.time;dance=leg=0;
        if(trace)console.log(id,key,w.time.toFixed(1),p.x.toFixed(2),p.z.toFixed(2),c.reason);
        if(step)log.push(key);
        if(typeof document!=='undefined')await new Promise(requestAnimationFrame);
      }
      if(w.time-since>240)break;
      if(c.state==='failed'){
        if(w.time===since){log.push('failed:'+c.reason);failures++}
        if(failures>=3)break;
        run(.2);continue;
      }
      if(d.do==='choose'){
        if(q&&c.options)walk(q);else p.stop();
        if(!q&&!a.talk.active&&c.options){
          const value=choices[d.flag]??(d.flag==='end'?end:ending);
          const i=d.options.findIndex(o=>o.value===value);
          if(i<0||!j.choose(i))throw Error('Option '+d.flag+' '+value);
        }
      }else if(d.do==='deduce'){
        if(q)walk(q);else{p.stop();if(!j.choose(d.answers.findIndex(o=>!o[1])))throw Error(d.text)}
      }else if(d.do==='brawl'){
        tool(1);
        const careless=profile==='careless',careful=profile==='careful';
        const error=careful?0:(Math.random()-.5)*(careless?1.9:.85);
        const foe=careful?brawl.opponents.sort((a,b)=>gap(a)-gap(b))[0]??q:q;
        if(foe)p.yaw=face(foe)+error;
        if(careful&&foe?.move&&gap(foe)<.25&&!foe.move.hit){
          p.stop();w.command('block',true);run(.2,30);w.command('block',false);continue;
        }
        if(!careless&&brawl.stamina<(careful?25:15)){p.move(0,careful?-1:0);run(.65,30);p.stop();continue}
        p.move(0,foe&&gap(foe)>.16?1:0);run(.1,30);p.stop();
        if(foe&&gap(foe)<.24){w.command('attack',true);run(.1,30);w.command('attack',false)}
        run(careful?.2:.2+Math.random()*(careless?.6:.35),30);continue;
      }else if(d.do==='dance'&&!q){
        dance++;
        const arrow=c.objective;
        p.stop();
        if(dance>=57&&(dance-57)%15===0)p.move(arrow.includes('left')?-1:arrow.includes('right')?1:0,arrow.includes('up')?1:arrow.includes('down')?-1:0);
        run(1/30,30);continue;
      }else if(d.do==='escort'){
        const dao=[...a.crew].find(c=>c.id===d.who);
        if(gap(dao)<.65||c.objective.startsWith('Meet '))walk(q);else p.stop();
      }else if(d.do==='tune'){
        const source={x:d.of[0],z:d.of[1]};
        if(walk(q??source,false,.23)&&p.prompt===d.verb)use();
      }else if(d.do==='identify'){
        const who=[...a.crew].find(c=>c.id===d.who);
        if(walk(who,false,.22))use();
      }else if(d.do==='circuit'){
        // The sign gives the goal. Each prompt gives the affected lamps.
        let mask=(d.start??0)^d.goal;
        for(let bits=1;bits<1<<d.links.length;bits++){
          let flip=0;
          for(const [i,link] of d.links.entries())if(bits&1<<i)flip^=link;
          if(flip!==mask)continue;
          const [x,z]=d.items.find((_,i)=>bits&1<<i&&d.links.slice(0,i).filter((_,j)=>bits&1<<j).length===leg);
          if(walk({x,z},false,.22)){use();leg++}
          break;
        }
      }else if(d.do==='sneak'){
        if(c.objective.startsWith('Freeze'))p.stop();else walk(q);
      }else if(d.do==='evacuate'){
        if(walk(q,true,.27)&&p.prompt==='Signal the all-clear')use();
      }else if(d.do==='procession'){
        const bends={arch:{1:[3.96,8.99],2:[6.05,10]},pool:{0:[-1.4,9.32]}};
        const detour=bends[key]?.[c.progress];
        if(detour&&leg!==c.progress+1){if(walk({x:detour[0],z:detour[1]}))leg=c.progress+1}
        else walk(q);
      }else if(d.do==='convoy'){
        if(walk(q,c.progress<c.total,.28)&&c.progress<c.total)use();
      }else if(d.do==='ferry'){
        if(p.mode==='boat'){
          sailed=true;
          if(p.near?.port===d.to&&c.progress){p.stop();use()}
          else{
            const bend=d.to===0?{x:12,z:17}:{x:20,z:10};
            if(c.progress&&gap(bend)<1.4)leg=3;
            const delta=face(!d.from&&p.x<2?{x:3,z:19.3}:!c.progress||leg===3?q:bend)-p.heading;
            const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
            p.move(-turn*2,Math.abs(turn)>.7?0:1,true);
          }
        }else if(p.near?.port===d.from)use();
        else if(d.from===2&&leg<2){
          if(walk([{x:17.75,z:2.28},{x:18.8,z:2.6}][leg]))leg++;
        }else walk(q);
      }else if(d.do==='protect'){
        // Run at the nearest balloon thrower to scare them away.
        walk(q,true,.035);
      }else if(d.do==='follow'){
        walk(q,gap(q)>2,1.5);
      }else if(d.do==='stunt'){
        if(walk(w.ramps.find(r=>r.id==='east'))&&!p.air)p.jump();
      }else if(d.do==='lose'){
        flee();
      }else if(d.do==='span'){
        // A passing cart can stop across the ring. Carry the pole
        // around its other side instead of trying to walk through it.
        const car=w.byId.vehicles.nearest(p.x,p.z,.55,v=>!v.spec.sea&&Math.abs(v.y-p.y)<.12);
        if(car&&car.gap(p.x,p.z)<.2&&gap(q)>.36){
          walk({x:q.x,z:q.z-2*d.offset},true,.08);
        }else walk(q,gap(q)>.48,.17);
      }else if(d.do==='soundcheck'){
        if(!p.riding){
          if(walk(q,false,.13))use();
        }else if(gap(q)<.55){p.stop();tap('horn')}
        else{
          const delta=face(q)-p.ride.heading;
          p.move(-Math.atan2(Math.sin(delta),Math.cos(delta))*2,.61);
        }
      }else if(d.do==='ride'){
        if(!a.lent)walk(q);
        else if(a.lent&&w.offer?.vehicle===a.lent){p.stop();rideStart={x:p.x,z:p.z};use()}
        else walk(q,false,.04);
      }else if(p.riding){
        if(!rideStart||gap(rideStart)>(id==='street1'?4:1.5)||w.time-since>10){p.stop();if(!p.ride.leaving)use()}
        else p.move((p.ride.heading+1.55)*2,.58);
      }else if(key==='dock'&&leg<2){
        if(walk([{x:17.75,z:2.28},{x:18.8,z:2.6}][leg]))leg++;
      }else if(key==='crossing'){
        if(p.mode==='boat'){
          sailed=true;
          const sea=[{x:20,z:10},{x:12,z:17},{x:0,z:18.3}];
          if(p.near?.port===0){p.stop();use()}
          else{
            if(leg<2&&gap(sea[leg])<1.4)leg++;
            const delta=face(sea[leg])-p.heading,turn=Math.atan2(Math.sin(delta),Math.cos(delta));
            p.move(-turn*2,Math.abs(turn)>.7?0:1,true);
          }
        }else if(p.near?.port===2)use();
        else walk(q);
      }else if(d.do==='soak'&&['style4','finale'].includes(id)&&soakers.tools[1].level>0&&gap(q)<.63&&gap(q)>.34){
        p.stop();spray(q);continue;
      }else if(q&&walk(q,c.timer!=null||d.do==='chase',d.do==='talk'?.34:d.do==='photo'?.25:d.verb?.23:.08)){
        if(['talk','dance','photo','soak'].includes(d.do)||d.verb)use();
      }
      run(.1);
    }
    p.stop();
    if(j.active&&!(fightOnly&&failures===3))throw Error(JSON.stringify({id,x:p.x,z:p.z,mode:p.mode,goal:j.current.target,next:path[0],prompt:p.prompt,stars:heat.stars,log,objective:j.current.objective}));
    return {failures,failedTime,sailed,at:j.active?.data.checkpoint,objective:j.current?.objective,reason:j.current?.reason,
      ending:j.ending,power:island.power,cash:w.cash,log,heard,venues:island.venues.map(v=>v.control)};
  }finally{p.stop();off()}
};

// Fast isolated jobs fixtures only. Unlike play(), this moves between
// step boundaries directly and may use the fallback actors. Never timed.
import assert from 'node:assert/strict';
import {pursuit} from '../dist/pursuit.js';
let paths;
export function playStep(w,choices){
  paths??=pursuit(w.world.field);
  const {world,j,journey:p,run}=w,a=j.active,d=a.data,step=a.step;
  const tick=()=>run(1/30,30);
  const go=(t=j.current.target)=>{
    const path=paths.route(p,t)?.points.slice(1)??[];
    for(const {x,z} of [...path,{x:t.x,z:t.z}]){
      if(a.step!==step)break;
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.45);
      for(let i=Math.max(1,n);i>0&&a.step===step;i--){
        assert(p.reset({x:p.x+(x-p.x)/i,z:p.z+(z-p.z)/i}),d.checkpoint??d.text);
        if(d.do==='procession')for(const c of a.crew){c.puppet.place(p.x,p.z);c.trail=[]}
        run(.25,4);
      }
    }
  };
  const use=()=>{
    const o=j.offer(p);
    assert(o,j.current.objective+' at '+p.x+', '+p.z);
    o.use();tick();
  };
  const lines=()=>{
    for(let i=0;i<24&&a.step===step&&a.talk.active;i++){a.talk.skip();tick()}
  };
  switch(d.do){
    case 'talk':go();use();lines();break;
    case 'say':lines();break;
    case 'choose':{
      lines();
      const i=d.options.findIndex(o=>o.value===choices[d.flag]);
      assert(i>=0,d.flag);
      assert(j.choose(i));tick();lines();break;
    }
    case 'ride':tick();break;
    case 'goto':go();break;
    case 'deliver':
      if(d.prop==='amp')assert.equal(a.time,j.isDone('street1')?65:50);
      for(let i=0;i<6&&a.step===step;i++){
        go();
        if(d.verb&&a.step===step)use();
      }
      break;
    case 'collect':
      if(d.prop==='gem'&&choices.gems==='steady')assert.equal(a.time,null);
      if(d.help)assert.equal(step.total,choices.backup==='guards'?1:4);
      for(let i=0;i<12&&a.step===step;i++){
        go();
        if(d.verb&&a.step===step)use();
      }
      break;
    case 'photo':
      for(const q of d.shots){
        go();
        const look=a.where(q.of);
        p.yaw=Math.atan2(p.x-look.x,p.z-look.z);use();
      }
      break;
    case 'hold':
      go();
      for(let i=0;i<100&&a.step===step;i++){lines();run(.2,30)}
      break;
    case 'tune':go(a.where(d.at));go(a.where(d.of));use();break;
    case 'identify':go([...a.crew].find(c=>c.id===d.who));use();break;
    case 'ferry':
      p.board(...d.at,0);tick();
      assert.equal(step.progress,1);
      p.board(step.target.x,step.target.z,0);tick();
      assert(p.use());tick();break;
    case 'evacuate':
      go();use();go();
      for(let i=0;i<100&&a.step===step;i++)run(.2,10);
      break;
    case 'convoy':
      for(const at of d.blocks){go(a.where(at));use()}
      go(a.where(d.route.at(-1)));
      for(let i=0;i<300&&a.step===step;i++)run(.2,10);
      break;
    case 'deduce':
      go(a.where(d.at));
      assert(j.choose(d.answers.findIndex(o=>!o[1])));tick();break;
    case 'circuit':{
      for(let b=1;b<1<<d.links.length;b++){
        let mask=d.start??0;
        d.links.forEach((link,i)=>{if(b&1<<i)mask^=link});
        if(mask!==d.goal)continue;
        for(const [i,at] of d.items.entries())if(b&1<<i){go(a.where(at));use()}
        break;
      }
      break;
    }
    case 'soundcheck':go(a.where(d.to));use();break;
    case 'sneak':go();break;
    case 'race':case 'marks':case 'weave':
      for(let i=0;i<20&&a.step===step;i++)go();
      break;
    case 'procession':
      for(const at of d.route)go(a.where(at));
      break;
    case 'mirror':
      for(let i=0;i<60&&a.step===step;i++){go();run(.5,10)}
      break;
    case 'span':case 'follow':
      for(let i=0;i<900&&a.step===step;i++){
        const t=j.current.target,dx=p.x-t.x,dz=p.z-t.z,dist=Math.hypot(dx,dz);
        if(d.do==='span')p.reset(t);
        else if(dist>1.6)p.reset({x:t.x+1.55*dx/dist,z:t.z+1.55*dz/dist});
        run(.1,10);
      }
      break;
    case 'catch':case 'chase':
      for(let i=0;i<20&&a.step===step;i++)go();
      break;
    case 'stunt':
      go();
      for(let i=0;i<3;i++){assert(p.jump());run(.75,30)}
      break;
    case 'lose':
      assert(p.reset({x:-7.2,z:1.9}));run(4.2,30);break;
    case 'soak':
      if(d.help)assert.equal(step.total,choices.backup==='crowd'?1:3);
      for(let i=0;i<6&&a.step===step;i++){
        go();use();use();
      }
      break;
    case 'brawl':
      for(let i=0;i<10&&a.step===step;i++){go();use()}
      break;
    case 'protect':
      for(let i=0;i<500&&a.step===step;i++){
        run(.1,30);
        for(const actor of a.crew)world.emit('soak',{target:actor.puppet,amount:1,by:p});
      }
      break;
    case 'dance':
      go();use();
      for(let i=1;i<=400&&a.step===step;i++){
        p.stop();
        if(i>=60&&i%15===0){
          const prompt=j.current.objective;
          p.forward=prompt.includes('up')?1:prompt.includes('down')?-1:0;
          p.right=prompt.includes('right')?1:prompt.includes('left')?-1:0;
        }
        tick();
      }
      break;
    case 'escort':{
      if(j.current.objective.startsWith('Meet '))go();
      go(a.where(d.to));
      if(a.step!==step)break;
      const dao=[...a.crew].find(actor=>actor.id===d.who);
      dao.puppet.place(p.x,p.z);tick();break;
    }
    default:assert.fail(d.do);
  }
  assert.notEqual(j.current?.state,'failed',a.def.id+' '+d.do+' '+j.current?.reason);
  assert(a.step!==step,a.def.id+' '+d.do+' '+d.text);
}
