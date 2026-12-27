// Plays one job from start to finish: the order of its steps, the clock,
// checkpoints, retries, the people and props it needs, and the state that
// the HUD shows. jobs.js decides which job runs and what it pays.
import {Actor,Dialogue,named,isFriend,post,present} from './job-cast.js';
import {steps} from './job-steps.js';
import {mainland} from './job-checkpoint.js';
import {places,optionsFor} from './missions.js';
import {prop,known} from './props.js';
import {carryGrip} from './job-carry.js';
import {prints} from './game-prints.js';
import {dice,discard} from './job-rules.js';

// Seconds a failure stays on screen before the checkpoint starts again.
const breather=2.6,patience=3;

export class Run{
  // hooks: {done(run),over(run,reason)} plus locals, a Map of the people
  // who are on the island all day.
  constructor(world,def,{locals=new Map(),seed=1,hooks={},panels={}}={}){
    this.world=world;this.me=world.journey;
    this.def=def;this.hooks=hooks;this.locals=locals;this.panels=panels;
    this.talk=new Dialogue(world,line=>this.compose(line));
    this.dice=dice(seed);
    this.cast=new Map();this.crew=new Set();this.things=new Set();this.off=[];
    this.flags={};this.index=-1;this.fails=0;this.tick=0;this.elapsed=0;
    this.step=null;this.state='active';this.wait=0;this.skipped=0;this.over=false;
    this.at={x:this.me.x,z:this.me.z};
    this.lent=null;this.load=null;this.item=null;
    this.current={id:def.id,contract:!!def.contract,kind:def.kind??'story',title:def.title,objective:'',timer:null,progress:null,total:0,
      state:'active',reason:'',target:null,options:null,cargo:null,recording:null,step:0,steps:def.steps.length};
    this.spot={x:0,z:0};
    this.retryOptions=[{label:'Try again'},{label:'Skip this part'}];
  }

  // People and places -----------------------------------------------------
  nameOf(id){return named(isFriend(id)?present(this.world,id):id)?.name??'them'}
  where(at){
    if(Array.isArray(at))return {x:at[0],z:at[1]};
    if(places[at]&&!this.cast.has(at))return {x:places[at][0],z:places[at][1]};
    const p=this.cast.get(at)??this.locals.get(at)??post(this.world,at);
    if(!p)throw Error('Nobody here called '+at);
    return p;
  }
  spawn(id,x,z,heading=0){
    const actor=new Actor(this.world,id,x,z,heading);
    this.crew.add(actor);
    return actor;
  }
  dismiss(actor){
    if(!this.crew.delete(actor))return;
    actor.remove();
    for(const [id,a] of this.cast)if(a===actor){
      this.cast.delete(id);
      const local=this.locals.get(id);
      if(local)local.puppet.visible=true;
    }
  }
  // Bring in who the step needs, and let the others go.
  gather(list=[]){
    const wanted=new Set(list.map(c=>c[0]));
    for(const [id,a] of [...this.cast])if(!wanted.has(id))this.dismiss(a);
    for(const [id,...at] of list){
      const [x,z,heading=0,gesture='idle']=typeof at[0]==='string'?[...places[at[0]],...at.slice(1)]:at;
      const local=this.locals.get(id);
      if(local)local.puppet.visible=false;
      let a=this.cast.get(id);
      if(a&&(a.taken||a.distance({x,z})>.5)){this.dismiss(a);a=null}
      if(!a){a=this.spawn(id,x,z,heading);this.cast.set(id,a)}
      a.home={x,z,heading};a.gesture=gesture;
      a.route=null;
    }
  }

  // Props -----------------------------------------------------------------
  put(id,x,z,{angle=0,float=false,spin=0,keep=false,poster=null}={}){
    if(!known(id))return null;
    const mesh=prop(this.world,id),t={mesh,float,spin,keep,step:this.index,seed:x*3.1+z*1.7,y:0};
    mesh.position.set(x,this.world.field.floor(x,z),z);
    mesh.rotation.y=angle;
    if(poster){
      const print=prints(this.world,[{kind:'poster',i:poster,x:0,y:0,z:0,angle:0,w:1.16,h:1.16,up:1.18,out:.035}]);
      if(print){mesh.add(print);mesh.userData.poster=print}
    }
    this.world.signs?.prepare(mesh);
    if(mesh.userData.poster)this.world.signs?.prepare(mesh.userData.poster);
    this.world.parent.add(mesh);
    this.things.add(t);mesh.userData.thing=t;
    return mesh;
  }
  move(mesh,x,z,heading=null,y=0){
    if(!mesh)return;
    mesh.position.set(x,this.world.field.floor(x,z)+y,z);
    if(heading!=null)mesh.rotation.y=heading;
  }
  drop(mesh){
    if(!mesh)return;
    this.things.delete(mesh.userData.thing);
    discard(mesh);
  }
  // Wash the poster off a panel.
  strip(mesh){
    const p=mesh?.userData.poster;
    if(!p)return;
    mesh.remove(p);p.geometry.dispose();
    mesh.userData.poster=null;
  }
  // Hold onto the job's item even while driving or using a water toy.
  carry(id){
    if(this.load){this.item?.dispose();discard(this.load);this.load=null}
    this.loadId=id??null;this.item=null;
    if(id&&known(id)){
      this.world.conversation.release();
      this.load=prop(this.world,id==='fuse'?'cartridge':id);
      this.item=carryGrip(id,this.load);
      this.world.parent.add(this.load);
    }
  }
  // Leave a vehicle nearby, once per job.
  lend(kind,p,heading=0){
    if(this.lent)return;
    const place=this.world.field.nearest(p.x,p.z,.6);
    if(place)this.lent=this.world.byId.vehicles?.spawn?.(kind,place.x,place.z,heading,{owned:true})??null;
  }

  listen(type,f){this.off.push(this.world.on(type,f))}
  limit(time){return time==null?null:Array.isArray(time)?time[this.me.riding?1:0]:time}
  emit(state,extra={}){
    this.world.emit('job',{id:this.def.id,kind:this.current.kind,contract:this.current.contract,state,title:this.def.title,objective:this.current.objective,reward:0,...extra});
  }

  // Progress --------------------------------------------------------------
  begin(resume=null){
    if(resume){
      this.index=resume.index-1;
      this.elapsed=resume.elapsed;
      this.skipped=resume.skipped;
      Object.assign(this.flags,resume.flags);
    }
    for(const s of this.def.scene??[])this.put(s.id,s.x,s.z,{...s,keep:true});
    this.advance(!!resume);
    this.refresh();
    this.emit('started',{reward:this.def.reward,resumed:!!resume});
  }
  wanted(d){
    if(d.unlessDone&&this.hooks.completed?.(d.unlessDone))return false;
    if(d.fact&&this.hooks.fact?.(d.fact[0])!==d.fact[1])return false;
    return !d.if||this.flags[d.if[0]]===d.if[1];
  }
  advance(resuming=false){
    do this.index++;while(this.index<this.def.steps.length&&!this.wanted(this.def.steps[this.index]));
    this.fails=0;
    if(this.index>=this.def.steps.length){this.finish();return}
    const {me}=this;
    this.at=mainland(me,this.def.steps[this.index]);
    this.enter();
    if(this.data.checkpoint&&!resuming)this.hooks.checkpoint?.(this);
  }
  enter(){
    let d=this.def.steps[this.index];
    if(d.do==='choose'){
      delete this.flags[d.flag];
      d={...d,options:optionsFor(d,this.hooks.facts??{},this.hooks.routes)};
    }
    if(d.untimed&&this.flags[d.untimed[0]]===d.untimed[1])d={...d,time:null};
    if(d.assist&&this.hooks.completed?.(d.assist.job))d={...d,...d.assist};
    if(d.do==='deliver'&&d.time){
      const factor=1+Math.max(0,Math.min(.25,this.world.byId.crew?.perk?.('delivery')??0));
      d={...d,time:Array.isArray(d.time)?d.time.map(t=>t*factor):d.time*factor};
    }
    if(d.free&&this.world.byId.island?.control?.(d.free.venue)==='free')d={...d,...d.free};
    if(d.help&&this.flags.backup===d.help){
      d={...d,items:d.items.slice(0,1),text:d.help==='crowd'?'The crowd has two units. Cool the last with spray or a cup':'Security has three breakers. Throw the plaza breaker'};
    }
    this.data=d;
    this.gather(d.cast);
    if(this.def.id==='finale'){
      // Reconstruct the last power transition directly, even midway through a phase.
      const cue=this.def.steps.slice(0,this.index+1).findLast(s=>s.cue)?.cue;
      if(cue&&cue!==this.power){
        this.power=cue;
        this.hooks.cue?.(cue,this);
      }
      const help=this.flags.backup;
      if(help&&help!=='solo'&&!this.dispatched&&cue!=='show'){
        this.dispatched=true;
        this.world.byId.island?.dispatch?.(help);
      }
    }
    if(d.conceal)this.world.byId.heat?.conceal?.(d.conceal,d.coat??'Cleaner’s coat');
    this.step=steps[d.do](this,d.panel?{...d,panel:this.panels[d.panel]}:d);
    if(d.prop&&(d.do==='hold'||d.do==='lose'))this.carry(d.prop);
    this.time=this.limit(d.time);
    this.last={x:this.me.x,z:this.me.z};
    this.state=this.current.state='active';this.current.reason='';
    this.step.enter?.();
    if(!this.talk.active)this.compose(null);
    // Custody also interrupts jobs without persistent checkpoints. Waiting
    // for a position jump misses short escorts and leaves the load attached.
    const caught=()=>this.fail('Security stopped the job');
    this.listen('confiscate',caught);
    this.listen('busted',caught);
    // First aid moves the player. Stop dialogue and clocks before that trip.
    this.listen('down',()=>this.fail('You were knocked down'));
  }
  // Keep facing the person who asked until there is an answer.
  compose(line){
    const {data,step,world}=this,hold=!line&&data?.do==='choose'&&!!step?.options;
    world.conversation.line(this,hold?{speaker:present(world,data.to),hold}:line);
  }
  exit(){
    const {step}=this;
    if(!step)return;
    this.world.conversation.end();
    this.step=null;
    for(const f of this.off.splice(0))f();
    step.leave?.();
    this.carry(null);
    // Props that belong to the scene stay until the end of the job.
    for(const t of [...this.things])if(!t.keep)this.drop(t.mesh);
  }
  pass(){
    this.exit();
    this.advance();
    if(this.over)return;
    this.refresh();
    this.emit('step');
  }
  fail(reason){
    if(this.state!=='active'||this.over)return;
    this.fails++;
    this.exit();this.talk.clear();
    this.gather();
    if(this.data.do==='choose')delete this.flags[this.data.flag];
    // What this step has put out comes back with the next attempt.
    for(const t of [...this.things])if(t.step===this.index)this.drop(t.mesh);
    this.state=this.current.state='failed';this.current.reason=reason;
    this.wait=breather;
    if(this.def.once){this.stop(reason);return}
    this.refresh();
    this.emit('failed',{reason,fails:this.fails});
  }
  // Back to where the current step began.
  retry(){
    if(this.state!=='failed'||this.world.player.down>0||this.world.byId.heat?.custody?.active)return false;
    const {me,at}=this;
    if(!this.world.field.floor(me.x,me.z)||Math.hypot(me.x-at.x,me.z-at.z)>.5||!(me.walking||me.riding)){
      if(this.data.checkpoint)this.hooks.restore?.();
      else me.reset(at);
    }
    this.enter();this.refresh();
    return true;
  }
  skip(){
    if(this.state!=='failed'||this.fails<patience||this.world.player.down>0||this.world.byId.heat?.custody?.active)return false;
    this.skipped++;
    // A choice cannot be skipped, so take the first answer.
    this.state=this.current.state='active';
    const {data}=this;
    if(data.do==='choose')this.flags[data.flag]=data.options[0].value??0;
    this.advance();
    if(!this.over){this.refresh();this.emit('step')}
    return true;
  }
  choose(i){
    if(this.state==='failed')return this.fails>=patience&&(i===0?this.retry():i===1&&this.skip());
    return this.step?.choose?.(i)??false;
  }
  finish(){
    if(this.over)return;
    this.close();
    this.hooks.done?.(this);
  }
  stop(reason='Given up'){
    if(this.over)return;
    this.close();
    this.hooks.over?.(this,reason);
  }
  close(){
    this.over=true;
    // Leave an occupied loan to the normal vehicle return timer.
    if(this.lent&&!this.lent.rider)this.world.byId.vehicles?.remove?.(this.lent);
    this.lent=null;
    if(this.dispatched)this.world.byId.island?.dismiss?.();
    this.exit();this.talk.clear();
    for(const a of [...this.crew])this.dismiss(a);
    for(const t of [...this.things])this.drop(t.mesh);
  }

  offer(j){
    if(this.state==='failed')return this.fails>=patience&&j.walking?{label:'Try again',distance:0,priority:4,use:()=>this.retry()}:null;
    return this.step?.offer?.(j)??null;
  }
  command(name,down){return this.state==='active'&&!!this.step?.command?.(name,down)}

  update(dt){
    if(this.over)return;
    this.tick++;this.elapsed+=dt;
    const {me}=this;
    this.talk.update(dt);
    if(this.over)return;
    for(const a of this.crew){a.speaking=this.talk.line?.speaker===a.id;a.update(dt)}
    if(this.state==='failed'){
      this.wait-=dt;
      if(this.wait<=0&&this.fails<patience&&!(this.world.player.down>0)&&!this.world.byId.heat?.custody?.active)this.retry();
      return;
    }
    // A fast trip across the island is not part of the route.
    const jumped=Math.hypot(me.x-this.last.x,me.z-this.last.z)>4*dt+.7;
    this.last.x=me.x;this.last.z=me.z;
    const {step}=this;
    if(this.data.checkpoint&&me.walking&&!this.world.field.floor(me.x,me.z)){
      this.fail('Back to shore');return;
    }
    if(jumped&&(step.strict||this.time!=null)){this.fail('You left the route');return}
    if(me.trial){this.refresh();return}
    const result=step.update(dt);
    if(this.over||step!==this.step)return;
    if(typeof result==='string'){this.fail(result);return}
    if(result){this.pass();return}
    if(this.time!=null&&(this.time-=dt)<=0){this.time=0;this.fail('Out of time');return}
    this.refresh();
  }
  refresh(){
    const c=this.current,s=this.step;
    c.step=Math.min(this.index+1,c.steps);
    c.recording=this.state==='active'?s?.recording??null:null;
    c.circuit=this.state==='active'?s?.circuit??null:null;
    c.timer=this.state==='active'&&this.time!=null?Math.max(0,this.time):null;
    if(this.state==='failed'){
      c.options=this.fails>=patience?this.retryOptions:null;
      c.target=null;c.cargo=null;c.progress=null;c.total=0;
      return;
    }
    if(!s)return;
    c.objective=s.objective??'';
    c.progress=s.progress??null;c.total=s.total??0;c.cargo=s.cargo??null;c.options=s.options??null;
    const t=s.target;
    if(t){this.spot.x=t.x;this.spot.z=t.z;this.spot.sea=!!t.sea;c.target=this.spot}else c.target=null;
  }
  // Where the hands and the load go. Called once per displayed frame.
  frame(){
    this.step?.frame?.();
    const {me,load,world}=this,t=world.time;
    for(const o of this.things){
      if(o.float){
        const m=o.mesh;
        m.rotation.y=world.reduced?0:t*1.5+o.seed;
        m.position.y=world.field.floor(m.position.x,m.position.z)+.03+(world.reduced?0:.01*Math.sin(t*2.2+o.seed));
      }else if(o.spin&&!world.reduced)o.mesh.rotation.y=t*o.spin;
    }
    if(!load)return;
    const ride=me.riding&&!me.first&&this.loadId!=='generator';
    load.visible=ride||this.carrying;
    if(!load.visible)return;
    if(!ride&&this.item){this.item.frame(me,this.current.recording,world.reduced);return}
    const h=me.heading,forward=ride?-.085:.052;
    load.position.set(me.x-Math.sin(h)*forward,me.y+me.air+(ride?.075:.104),me.z-Math.cos(h)*forward);
    load.rotation.set(0,h,0);
  }
  get carrying(){
    if(!this.load||!this.me.walking||this.world.player.down>0||this.me.stance?.wantGuard)return false;
    const gun=this.world.byId.soakers?.gun;
    return !(this.world.lens.aim>.3||gun?.trigger||gun?.aiming||gun?.burst>0);
  }
  get marks(){return this.state==='active'?this.step?.marks??[]:[]}
}
