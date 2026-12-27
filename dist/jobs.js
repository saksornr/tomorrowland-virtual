// Free Roam story jobs: manages story jobs and contracts around Run (job-run.js),
// island givers and all-day locals, progression, rewards, unlocks, phone
// hooks, world markers/blips, and persistent saves.
import {story,contracts,byId,locals as homeSpots,threads,optionsFor} from './missions.js';
import {Run} from './job-run.js';
import {checkpoint,resumePoint,restorePosition} from './job-checkpoint.js';
import {Actor,named,isFriend,post,present} from './job-cast.js';
import {Markers,Gates,hues} from './job-marker.js';
import {obstacle,talkReach,whole} from './job-rules.js';

const catalogue=[...story,...contracts];
const intros=['sound1','style1','street1'];
const routes=new Map();
for(const job of catalogue)for(const d of job.steps)if(d.do==='choose'){
  for(const o of d.options)routes.set(d.flag+'='+o.value,{job:job.id,key:d.flag,value:o.value});
}
const medalRank={bronze:1,silver:2,gold:3};
const parTimes={
  sound1:345,sound2:390,sound3:380,sound4:365,
  style1:335,style2:350,style3:395,style4:440,
  street1:380,street2:515,street3:470,
  finale:655,
  sound5:145,sound6:155,style5:130,style6:120,street4:140,street5:170
};
const jobUnlocks={
  sound1:{id:'crew_badge',label:'Crew Badge'},
  sound4:{id:'radio_amp',label:'1968 Valve Amp'},
  style1:{id:'crystal_charm',label:'Crystal Charm'},
  style4:{id:'festival_colours',label:'Festival Colours'},
  street1:{id:'noodle_card',label:'Noi’s Noodle Card'},
  street3:{id:'spare_generator',label:'Spare Generator'},
  finale:{id:'island_hero',label:'Headliner Pass'}
};
const threadUnlocks={
  sound:{id:'thread_sound',label:'The Sound Complete'},
  style:{id:'thread_style',label:'The Colours Complete'},
  street:{id:'thread_street',label:'The Street Complete'}
};
const validUnlocks=new Map([
  ...Object.values(jobUnlocks).map(u=>[u.id,u.label]),
  ...Object.values(threadUnlocks).map(u=>[u.id,u.label])
]);
const threadJobs=new Map();
for(const def of story){
  if(!threadJobs.has(def.thread))threadJobs.set(def.thread,[]);
  threadJobs.get(def.thread).push(def.id);
}

const medalFor=(def,elapsed,skipped)=>{
  if(skipped>0)return 'bronze';
  const par=parTimes[def.id]??150;
  return elapsed<=par?'gold':elapsed<=par*1.5?'silver':'bronze';
};

export const jobs=world=>{
  const done=new Set(),visited=new Set();
  const best=new Map();
  const medals=new Map();
  const unlocks=new Set();
  const flags=Object.create(null);
  const counters={played:0,failed:0,skipped:0,replays:0,earned:0};
  const locals=new Map();

  let pending=null,ending=null,restart=null;
  // First ending follows the first photograph. In the replay menu a
  // second finished Clean Shot route can unlock the other call for help.
  const replayRoutes=()=>done.has('finale')?visited:null;
  const crewRoom=()=>intros.filter(id=>done.has(id)).length>=2;
  const completed=jobs=>jobs.filter(d=>done.has(d.id)).length;
  function ledger(){
    const counts={gold:0,silver:0,bronze:0};
    for(const [id,m] of medals)if(done.has(id))counts[m]++;
    return {story:{done:completed(story),total:story.length},contracts:{done:completed(contracts),total:contracts.length},
      medals:counts,routes:{done:visited.size,total:routes.size}};
  }
  let seed=1,entered=false,run=null,markers=null,gates=null,previousAct=null;

  function carryPose(matrices,pivot,body,phase){
    previousAct?.(matrices,pivot,body,phase);
    if(run?.carrying)run.item?.pose(matrices,body);
  }

  const isUnlocked=def=>!(def.needs?.length)||def.needs.every(id=>done.has(id));
  const lockReason=def=>{
    const missing=(def.needs??[]).filter(id=>!done.has(id)).map(id=>byId.get(id)?.title??id);
    return missing.length?'Finish '+missing.join(', ')+' first':'';
  };
  const giverId=def=>isFriend(def.giver)?present(world,def.giver):def.giver;
  const giverName=def=>named(giverId(def))?.name??def.giver;
  function giverSpot(giver){
    const local=locals.get(giver);
    if(local)return local;
    const spot=homeSpots.find(l=>l.id===giver);
    if(spot)return {x:spot.at[0],z:spot.at[1]};
    return post(world,giver);
  }

  let wanted=null;
  function prefer(title){
    const name=title?.split(' · ')[0];
    wanted=catalogue.find(d=>d.title===name)?.id??wanted;
  }
  // Next unlocked, unfinished job for each giver, deduplicated by giver.
  function availableByGiver(){
    const out=new Map();
    for(const def of catalogue){
      if(done.has(def.id)||!isUnlocked(def))continue;
      const who=giverId(def);
      if(!out.has(who)||def.id===wanted)out.set(who,def);
    }
    return out;
  }

  function grantUnlocks(def){
    const fresh=[];
    const own=jobUnlocks[def.id];
    if(own&&!unlocks.has(own.id)){unlocks.add(own.id);fresh.push(own)}
    const group=def.contract?null:threadUnlocks[def.thread];
    const members=threadJobs.get(def.thread)??[];
    if(group&&!unlocks.has(group.id)&&members.every(id=>done.has(id))){
      unlocks.add(group.id);fresh.push(group);
    }
    return fresh;
  }

  // Only publish compact facts. The underlying events can contain actors,
  // scenes or mutable vehicle instances that should never be persisted.
  /** @param {{kind:'alarm',stars:number}|{kind:'witness',action:string,x:number,z:number}|
   * {kind:'delivery',route:string}|{kind:'venue',venue:string,cue:string}} event */
  function report(event){
    if(run)world.emit('campaign',{job:run.def.id,...event});
  }
  world.on('heat',e=>report({kind:'alarm',stars:e.stars}));
  world.on('hushed',e=>report({kind:'witness',action:e.kind,x:e.x,z:e.z}));

  const payout=def=>done.has(def.id)?def.replayReward??Math.max(15,Math.round(def.reward*(def.contract?.4:.6))):def.reward;

  const hooks={
    facts:flags,
    get routes(){return replayRoutes()},
    completed:id=>done.has(id),
    fact:key=>flags[key],
    restore:()=>restorePosition(world,pending),
    checkpoint(active){
      pending=checkpoint(active);
      world.save();
      if(pending.job==='sound2'&&pending.id==='receipt')report({kind:'delivery',route:pending.route});
    },
    cue(cue,activeRun){
      if(cue==='dark')world.toast('The power just went out!');
      else if(cue==='show')world.toast('MainStage is back on!');
      world.emit('cue',{id:cue,job:activeRun.def.id,ending:activeRun.flags.backup,end:activeRun.flags.end});
      report({kind:'venue',venue:'mainstage',cue});
    },
    done(finished){
      const {def}=finished;
      const first=!done.has(def.id);
      const reward=def.reward;
      if(first&&def.id==='finale'){
        world.save();
        world.storage?.set('sandbox-before-ending',world.saved);
        ending=finished.flags.backup;
      }
      const wasOpen=crewRoom();
      done.add(def.id);
      const elapsed=Math.max(.1,finished.elapsed);
      const prevBest=best.get(def.id);
      if(prevBest==null||elapsed<prevBest)best.set(def.id,Math.round(elapsed*100)/100);
      const earned=medalFor(def,elapsed,finished.skipped);
      const prevMedal=medals.get(def.id);
      if(!prevMedal||medalRank[earned]>medalRank[prevMedal])medals.set(def.id,earned);
      // Only explicit choices become campaign facts. Scoring variables
      // such as cargo condition remain local to the attempt.
      for(const step of def.steps){
        if(step.do!=='choose')continue;
        const k=step.flag,v=finished.flags[k];
        if(routes.has(k+'='+v))visited.add(k+'='+v);
        if(first&&/^[a-z0-9_]+$/i.test(k)&&(typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)))
          flags[k]=v;
      }
      const fresh=grantUnlocks(def);
      counters.played++;
      counters.earned+=reward;
      counters.skipped+=finished.skipped;
      if(!first)counters.replays++;
      run=null;pending=null;
      if(reward>0)world.pay(reward,def.title);
      else world.save();
      if(reward>0)world.emit('payout',{job:def.id,amount:reward,first});
      world.emit('job',{id:def.id,kind:'story',contract:!!def.contract,state:'done',title:def.title,objective:'',
        reward,medal:earned,best:best.get(def.id),time:elapsed,first,unlocks:fresh.map(u=>u.id)});
      if(!wasOpen&&crewRoom()){
        world.emit('crew',{open:true});
        world.emit('say',{who:'bex',name:'Bex',radio:true,seconds:5,
          text:'Two crews put your name down. Here’s the crew room key. Try the good chair.'});
      }
      if(def.id==='finale'){
        world.emit('ending',{id:finished.flags.backup,first});
        hooks.cue('credits',finished);
      }
      if(fresh.length)world.toast('Unlocked: '+fresh.map(u=>u.label).join(', '));
      if(first&&!def.contract&&completed(story)===story.length)world.toast('All '+story.length+' island stories complete!');
    },
    over(stopped,reason){
      const {def}=stopped;
      if(def.id==='finale')hooks.cue('clear',stopped);
      run=null;pending=null;
      if(reason!=='Left Free Roam'){
        counters.failed++;
        world.save();
      }
      world.emit('job',{id:def.id,kind:'story',contract:!!def.contract,state:'failed',title:def.title,objective:'',reward:0,reason});
    }
  };

  function spawnLocals(){
    for(const l of homeSpots){
      if(locals.has(l.id))continue;
      const actor=new Actor(world,l.id,l.at[0],l.at[1],l.heading);
      actor.gesture=l.gesture??'idle';
      locals.set(l.id,actor);
    }
  }
  function removeLocals(){
    for(const actor of locals.values())actor.remove();
    locals.clear();
  }
  function disposeVisuals(){
    if(markers){
      markers.hide();
      markers.group.parent?.remove(markers.group);
      for(const item of markers.items){
        item.ring.material.dispose();
        item.beam.material.dispose();
      }
      markers=null;
    }
    if(gates){
      gates.hide();
      for(const g of gates.list){
        g.mesh.parent?.remove(g.mesh);
        g.mesh.material.dispose();
      }
      gates=null;
    }
  }

  function load(saved){
    pending=null;ending=null;restart=null;
    done.clear();visited.clear();best.clear();medals.clear();unlocks.clear();
    for(const k of Object.keys(flags))delete flags[k];
    counters.played=counters.failed=counters.skipped=counters.replays=counters.earned=0;
    seed=1;
    if(!saved||typeof saved!=='object'||Array.isArray(saved))return;
    if(Array.isArray(saved.done)){
      for(const id of saved.done)if(typeof id==='string'&&byId.has(id))done.add(id);
    }
    if(saved.best&&typeof saved.best==='object'){
      for(const [id,t] of Object.entries(saved.best)){
        if(byId.has(id)&&Number.isFinite(t)&&t>0)best.set(id,t);
      }
    }
    if(saved.medals&&typeof saved.medals==='object'){
      for(const [id,m] of Object.entries(saved.medals)){
        if(byId.has(id)&&typeof m==='string'&&Object.hasOwn(medalRank,m))medals.set(id,m);
      }
    }
    if(Array.isArray(saved.unlocks)){
      for(const id of saved.unlocks)if(typeof id==='string'&&validUnlocks.has(id))unlocks.add(id);
    }
    if(saved.flags&&typeof saved.flags==='object'&&!Array.isArray(saved.flags)){
      for(const [k,v] of Object.entries(saved.flags)){
        if(/^[a-z0-9_]+$/i.test(k)&&(typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)))
          flags[k]=v;
      }
    }
    if(saved.stats&&typeof saved.stats==='object'){
      for(const k of Object.keys(counters))counters[k]=whole(saved.stats[k],0,1e9,0);
    }
    seed=whole(saved.seed,1,1e9,1);
    if(done.has('sound1'))unlocks.add('crew_badge');
    if(done.has('finale')){
      // The live build drops ending on save, but keeps the backup choice.
      ending=[saved.ending,flags.backup].find(id=>['crowd','guards','solo'].includes(id))??
        (flags.vance==='poster'?'crowd':flags.vance==='security'?'guards':'solo');
    }
    // Keep completion order on reload. Before the ledger only first choices were saved.
    if(Array.isArray(saved.routes))for(const key of saved.routes){
      const r=routes.get(key);
      if(r&&done.has(r.job))visited.add(key);
    }
    for(const [key,r] of routes)if(done.has(r.job)&&flags[r.key]===r.value)visited.add(key);
    const cp=saved.checkpoint,job=byId.get(cp?.job);
    if(job&&isUnlocked(job)&&typeof cp.id==='string'&&cp.id&&!job.steps.some(d=>d.checkpoint===cp.id)){
      restart=job;
      return;
    }
    const point=resumePoint(cp,world.field,flags,replayRoutes());
    if(point){
      const def=byId.get(saved.checkpoint.job);
      if(isUnlocked(def)&&!done.has(def.steps[point.index].unlessDone))pending={...cp,at:point.at};
    }
  }

  function save(){
    return {
      done:[...done],ending,
      checkpoint:pending,
      best:Object.fromEntries(best),
      medals:Object.fromEntries(medals),
      flags:{...flags},routes:[...visited],
      unlocks:[...unlocks],
      stats:{...counters},
      seed
    };
  }

  function enter(){
    if(entered)return;
    entered=true;
    spawnLocals();
    markers=new Markers(world);
    gates=new Gates(world);
    previousAct=world.journey.act;
    world.journey.act=carryPose;
  }

  function afterEnter(){
    if(restart&&!run){
      const def=restart;
      restart=null;
      launch(def);
      world.toast(def.title+' changed. Restarting from the briefing.');
    }else if(pending&&!run){
      const point=resumePoint(pending,world.field,flags,replayRoutes());
      if(point&&restorePosition(world,point)){
        launch(byId.get(pending.job),point);
        world.toast('Resumed '+run.def.title+' · '+run.current.objective);
      }else pending=null;
    }
  }

  function leave(){
    if(!entered)return;
    entered=false;
    if(run){
      const active=run;
      run=null;
      active.close();
      if(active.def.id==='finale')hooks.cue('clear',active);
    }
    removeLocals();
    disposeVisuals();
    if(world.journey.act===carryPose)world.journey.act=previousAct;
    previousAct=null;
  }

  function start(id,inPerson=false){
    if(!entered)return false;
    const def=byId.get(id);
    if(!def)return false;
    if(!isUnlocked(def)){world.toast(lockReason(def));return false}
    const blocked=obstacle(world,{job:true,game:true});
    if(blocked){world.toast(blocked);return false}
    launch(def);
    // Choosing a job beside its giver is already a request to talk.
    // Resuming a checkpoint still waits for a fresh interaction.
    if(inPerson&&run?.data.do==='talk'&&run.data.to===def.giver&&run.offer(world.journey)){
      run.step.begin();
      run.refresh();
    }
    return true;
  }

  function launch(def,point=null){
    run=new Run(world,{...def,reward:payout(def)},{locals,seed:point?seed-1:seed++,hooks,panels:world.byId.games?.panels??{}});
    run.begin(point);
  }

  function abandon(){
    if(!run)return false;
    run.stop('Given up');
    return true;
  }

  function update(dt){
    if(!entered)return;
    for(const actor of locals.values()){
      if(!actor.puppet.visible)continue;
      actor.speaking=run?.talk.line?.speaker===actor.id;
      actor.update(dt);
    }
    if(run)run.update(dt);
  }

  function frame(camera){
    if(!entered)return;
    const eye=camera?.position??world.journey;
    if(run){
      run.frame();
      markers?.show(run.marks,eye);
      if(run.step?.gates)gates?.show(run.step.gates,run.step.progress??0,hues.game);
      else gates?.hide();
      return;
    }
    gates?.hide();
    if(!markers)return;
    const points=[];
    for(const [who,def] of availableByGiver()){
      const spot=giverSpot(who);
      if(!spot)continue;
      points.push({x:spot.x,z:spot.z,radius:.11,hue:'job',strength:.72,
        d:Math.hypot(spot.x-eye.x,spot.z-eye.z)});
    }
    points.sort((a,b)=>a.d-b.d);
    markers.show(points.slice(0,markers.limit),eye);
  }

  function command(name,down){
    return run?run.command(name,down):false;
  }

  function offer(journey){
    if(!entered)return null;
    if(run)return run.offer(journey);
    if(!journey.walking||obstacle(world,{job:true,game:true}))return null;
    let bestOffer=null;
    for(const [who,def] of availableByGiver()){
      const spot=giverSpot(who);
      if(!spot)continue;
      const distance=Math.hypot(journey.x-spot.x,journey.z-spot.z);
      if(distance<talkReach&&(!bestOffer||distance<bestOffer.distance)){
        bestOffer={label:'Start '+def.title+' ('+giverName(def)+')',distance,priority:1.2,speaker:spot,use:()=>start(def.id,true)};
      }
    }
    return bestOffer;
  }

  function blips(){
    if(!entered)return [];
    if(run){
      const t=run.current.target;
      return t&&Number.isFinite(t.x)&&Number.isFinite(t.z)
        ?[{x:t.x,z:t.z,color:'#ffc04c',size:10,edge:true,label:run.def.title}]:[];
    }
    const out=[];
    for(const [who,def] of availableByGiver()){
      const spot=giverSpot(who);
      if(!spot)continue;
      out.push({x:spot.x,z:spot.z,color:'#ffc04c',size:8,label:def.title+' · '+giverName(def)});
    }
    return out;
  }

  function list(){
    return catalogue.map(def=>{
      const unlocked=isUnlocked(def);
      const who=giverId(def),spot=giverSpot(who);
      const ownUnlock=jobUnlocks[def.id]?.id??null;
      return {
        id:def.id,
        kind:'story',contract:!!def.contract,
        thread:def.thread,
        threadName:threads[def.thread]??def.thread,
        title:def.title,
        giver:who,
        giverName:giverName(def),
        detail:def.summary,
        brief:def.summary,
        reward:payout(def),
        choices:def.steps.filter(d=>d.do==='choose').map(d=>({id:d.flag,values:optionsFor(d,flags,replayRoutes()).map(o=>o.value)})),
        needs:def.needs??[],
        locked:unlocked?false:lockReason(def),
        available:unlocked,
        done:done.has(def.id),
        best:best.get(def.id)??null,
        lower:true,
        unit:'sec',
        medal:medals.get(def.id)??null,
        at:spot?{x:spot.x,z:spot.z}:null,
        unlock:ownUnlock
      };
    });
  }

  function stats(){
    const goldCount=[...medals.values()].filter(m=>m==='gold').length;
    return [
      {label:'Contracts done',value:completed(contracts)+' / '+contracts.length},
      {label:'Story jobs done',value:completed(story)+' / '+story.length},
      {label:'Gold medals',value:goldCount},
      {label:'Job coins earned',value:counters.earned},
      {label:'Unlocks earned',value:unlocks.size},
      {label:'Job attempts failed',value:counters.failed},
      {label:'Parts skipped',value:counters.skipped}
    ];
  }

  return {
    id:'jobs',
    load,save,enter,afterEnter,leave,update,frame,command,offer,blips,
    list,start,abandon,stop:abandon,
    choose:i=>run?.choose(i)??false,prefer,
    retry:()=>run?.retry()??false,
    skip:()=>run?.skip()??false,
    completion:()=>completed(story)/story.length,
    ledger,
    get crewRoom(){return crewRoom()},
    get running(){return run?.state==='active'},
    stats,
    isDone:id=>done.has(id),
    isUnlocked:id=>{const d=byId.get(id);return !!d&&isUnlocked(d)},
    get current(){return run?run.current:null},
    get active(){return run},
    get busy(){return !!run},
    get locals(){return locals},
    get ending(){return ending},
    get flags(){return {...flags}},
    get unlocks(){return [...unlocks]},
    get count(){return completed(story)},
    get total(){return story.length},
    get completed(){return [...done]}
  };
};
