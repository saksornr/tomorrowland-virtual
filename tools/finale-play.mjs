// Plays the finale through the same calls as the controls. Used in Node by
// tests/finale.mjs and inside the real page by dev/finale.mjs, so it can
// only use its arguments and globals.
// Stops before a checkpoint in `until`, or at the end.
export const play=async(t,{ending,end,until})=>{
  const w=t.world,p=w.journey,j=w.byId.jobs,log=globalThis.finaleLog??=[];
  if(!globalThis.finaleHeard){
    globalThis.finaleHeard=[];
    w.on('*',e=>{if(['cue','ending','power','venue'].includes(e.type))finaleHeard.push(e.type+':'+(e.state??e.id)+(e.control?'='+e.control:''))});
  }
  const run=(s,hz=30)=>{for(let i=0;i<s*hz;i++){p.update(1/hz);w.update(1/hz,w.time)}};
  if(!j.active&&!j.isDone('finale')&&!j.start('finale'))return {stuck:'start'};
  for(let n=0;n<900&&j.active;n++){
    const a=j.active,d=a.data,step=a.step;
    if(d.checkpoint===until)return {at:until,power:w.byId.island.power,log,heard:finaleHeard};
    if(log.at(-1)!==d.checkpoint)log.push(d.checkpoint);
    if(j.current.state==='failed'){log.push('failed:'+j.current.reason);if(!j.retry())run(1);continue}
    if(n%20===0)await new Promise(requestAnimationFrame);
    if(a.talk.active&&d.do!=='hold'){a.talk.skip();run(.1);continue}
    if(d.do==='choose'){
      const i=d.options.findIndex(o=>o.value===(d.flag==='end'?end:ending));
      if(i<0)return {stuck:'option '+d.flag};
      j.choose(i);run(.1);continue;
    }
    if(d.do==='escort'){
      // Lead the way and stay close. Chase the salesmen off with water.
      const dao=[...a.crew].find(c=>c.id==='dao'),to=j.current.target,far=Math.hypot(to.x-p.x,to.z-p.z);
      for(const c of a.crew)if(c!==dao)w.emit('soak',{target:c.puppet,amount:1,by:p});
      if(far>.1&&Math.hypot(dao.x-p.x,dao.z-p.z)<.7){
        const path=w.byId.heat.pursuit.route(p,to).points;
        const next=path.find(q=>Math.hypot(q.x-p.x,q.z-p.z)>.12)??to;
        const k=Math.min(1,.3/(Math.hypot(next.x-p.x,next.z-p.z)||1));
        p.reset({x:p.x+(next.x-p.x)*k,z:p.z+(next.z-p.z)*k,yaw:p.yaw});
      }
      run(.4);continue;
    }
    if(d.do==='brawl'){
      // Real punches, facing the next one, and a rest when out of breath.
      const foe=j.current.target,far=foe?Math.hypot(foe.x-p.x,foe.z-p.z):0;
      if(foe&&w.player.down<=0)p.yaw=Math.atan2(p.x-foe.x,p.z-foe.z);
      if(w.byId.brawl.stamina<30){w.command('block',true);run(1);w.command('block',false);continue}
      p.forward=far>.16?1:0;run(.1);p.forward=0;
      if(far<.24){w.command('attack',true);run(.1);w.command('attack',false)}
      run(.2);continue;
    }
    const goal=j.current.target;
    if(goal&&Math.hypot(goal.x-p.x,goal.z-p.z)>.08){
      const far=Math.hypot(goal.x-p.x,goal.z-p.z),k=Math.min(1,.5/far);
      p.reset({x:p.x+(goal.x-p.x)*k,z:p.z+(goal.z-p.z)*k,yaw:p.yaw});run(.25,12);
    }
    if(a.step!==step)continue;
    if(['talk','collect','soak'].includes(d.do))j.offer(p)?.use();
    run(.3);
  }
  return {at:j.active?.data.checkpoint,objective:j.current?.objective,reason:j.current?.reason,
    ending:j.ending,power:w.byId.island.power,cash:w.cash,log,heard:finaleHeard,venues:w.byId.island.venues.map(v=>v.control)};
};
