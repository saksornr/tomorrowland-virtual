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
    if(!dest||Math.hypot(dest.x-q.x,dest.z-q.z)>.45){
      dest={...q};path=heat.pursuit.route(p,q)?.points.slice(1)??[];
    }
    while(path.length&&gap(path[0])<.065)path.shift();
    // Keep to the middle of the narrow East Pier stairs.
    const next=(p.x>18&&q.x>18)||far<.32?q:path[0]??q;
    if(!anchor||gap(anchor)>.035)anchor={x:p.x,z:p.z,time:w.time};
    if(w.time-anchor.time>.75){
      anchor=null;dest=null;
      if(p.prompt.includes('cart')&&!j.active.data.fragile){p.jump();if(!['hold','deliver'].includes(j.active.data.do))detour=7}
      else detour=6;
    }
    if(detour>0){detour--;p.move(1,.2,true);return false}
    p.yaw=face(next);p.move(0,1,fast&&far>.22);
    return false;
  }
  const tool=n=>{if(soakers.current.id!==(n===1?'hands':'pistol'))tap('slot'+n)};
  const spray=q=>{
    tool(2);p.yaw=face(q)+.068/gap(q);p.pitch=.08;
    w.command('attack',true);run(.5,30);w.command('attack',false);
  };
  try{
    if(!j.active&&!j.isDone(id)&&!j.start(id))throw Error('Cannot start '+id+' stars '+heat.stars);
    while(j.active&&w.time-start<600){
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
        const dao=[...a.crew].find(c=>c.id==='dao');
        if(gap(dao)<.65)walk(q);else p.stop();
      }else if(d.do==='protect'){
        // Run at the nearest balloon thrower to scare them away.
        walk(q,true,.035);
      }else if(d.do==='follow'){
        walk(q,gap(q)>2,1.5);
      }else if(d.do==='stunt'){
        if(walk(w.ramps.find(r=>r.id==='east'))&&!p.air)p.jump();
      }else if(d.do==='lose'){
        const lane=[{x:-14,z:1},{x:0,z:11},{x:10,z:2}];
        if(walk(lane[leg%3],true,.4))leg++;
      }else if(d.do==='ride'){
        if(a.lent&&w.offer?.vehicle===a.lent){p.stop();rideStart={x:p.x,z:p.z};use()}
        else walk(q,false,.04);
      }else if(p.riding){
        if(gap(rideStart)>(id==='street1'?4:1.5)||w.time-since>10){p.stop();if(!p.ride.leaving)use()}
        else p.move((p.ride.heading+1.55)*2,.58);
      }else if(id==='street2'&&d.do==='talk'&&leg===0){
        if(walk({x:-1.5,z:4.75}))leg++;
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
      }else if(d.do==='soak'&&soakers.tools[1].level>0&&gap(q)<.63&&gap(q)>.34){
        p.stop();spray(q);continue;
      }else if(q&&walk(q,c.timer!=null||d.do==='chase',d.do==='talk'?.34:d.verb?.23:.08)){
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
