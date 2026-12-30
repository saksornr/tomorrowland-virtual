// The free roam world around the visitor. Each system (vehicles, brawls,
// soakers, security, jobs, games) plugs in here and talks to the others
// through events, so none of them needs to import another one.
import {clamp} from './model.js';
import {signClearance} from './camera-visibility.js';
import {nearbyBases} from './grounding.js';
import {Conversation} from './camera-talk.js';
import {Puppets} from './puppet.js';

export class Sandbox{
  // journey    the player (journey.js)
  // field      walk mesh (terrain.js)
  // parent     group that is visible only in Free Roam
  // U          world uniforms, lights: lightField, material: sceneMaterial
  // guests     the audience, with around(), borrow() and giveBack()
  // people     () => decoded character meshes, or null while they load
  // sounds     soundscape, storage: {get,set}, toast: text => {}
  constructor(context){
    Object.assign(this,{storage:null,toast(){},sounds:null,guests:null,people:()=>null},context);
    this.systems=[];
    this.byId=Object.create(null);
    this.listeners=new Map();
    // Buttons currently held. command() keeps this up to date.
    this.held=Object.create(null);
    this.time=0;
    this.reduced=false;
    this.enabled=false;
    this.player={health:100,max:100,down:0};
    // Eased by the owner of each effect, read by Journey.viewpoint.
    this.lens={aim:0,shake:0,kick:0,fov:0,focus:null};
    this.conversation=new Conversation(this);
    const saved=this.storage?.get('sandbox');
    this.saved=saved&&typeof saved==='object'?saved:{};
    this.cash=Number.isFinite(this.saved.cash)?Math.max(0,Math.round(this.saved.cash)):250;
    this.puppets=new Puppets(this);
    this.journey.world=this;
  }
  add(create){
    const system=create(this);
    if(!system?.id||this.byId[system.id])throw Error('A system needs its own id');
    this.systems.push(system);
    this.byId[system.id]=system;
    system.load?.(this.saved[system.id]);
    return system;
  }
  on(type,listener){
    if(!this.listeners.has(type))this.listeners.set(type,new Set());
    this.listeners.get(type).add(listener);
    return ()=>this.listeners.get(type).delete(listener);
  }
  emit(type,detail={}){
    detail.type=type;
    for(const f of this.listeners.get(type)||[])f(detail);
    for(const f of this.listeners.get('*')||[])f(detail);
    return detail;
  }
  pay(amount,reason=''){
    amount=Math.round(amount);
    if(!(amount>0))return;
    this.cash+=amount;
    this.emit('cash',{amount,reason});
    this.save();
  }
  // Take a price. Refuse if the visitor cannot afford it.
  spend(amount,reason=''){
    amount=Math.round(amount);
    if(!(amount>=0)||this.cash<amount)return false;
    this.cash-=amount;
    if(amount)this.emit('cash',{amount:-amount,reason});
    this.save();
    return true;
  }
  // Backups can be downloaded even if this tab cannot write to storage.
  snapshot(){
    const data={cash:this.cash};
    for(const s of this.systems){
      const value=s.save?.();
      if(value!==undefined)data[s.id]=value;
    }
    return data;
  }
  save(){
    this.saved=this.snapshot();
    if(this.storage?.saveStory)return this.storage.saveStory(this.saved);
    return this.storage?.set('sandbox',this.saved);
  }
  enter(){
    if(this.enabled)return;
    this.enabled=true;
    for(const s of this.systems)s.enter?.();
    if(this.renderer){
      this.signs??=signClearance(this.U.playerLine);
      this.parent.traverse(this.signs.prepare);
    }
    // A restored job may signal power or dispatch actors to a later system.
    for(const s of this.systems)s.afterEnter?.();
  }
  leave(){
    if(!this.enabled)return;
    this.release();
    // Later systems wrap earlier hooks (jobs wraps the security pose).
    // Unwind them in reverse so a return visit starts with the base hooks.
    for(let i=this.systems.length-1;i>=0;i--)this.systems[i].leave?.();
    this.conversation.release(true);
    if(this.signs){
      this.U.playerLine.value.w=0;
      nearbyBases(this.U);
    }
    this.lens.shake=0;
    this.enabled=false;
    this.save();
  }
  release(){
    for(const name in this.held)if(this.held[name])this.command(name,false);
  }
  // Every key, mouse button, touch button and pad button arrives here by
  // name. The first system that returns true consumes the press.
  command(name,down=true){
    if(!!this.held[name]===down&&down)return true;
    this.held[name]=down;
    let used=false;
    for(const s of this.systems)if(s.command?.(name,down)){used=true;if(down)break}
    return used;
  }
  // The best thing to do here. A system offers {label,distance,use()} and
  // optionally a priority. Ties go to the closest offer.
  offers(body){
    let best=null;
    for(const s of this.systems){
      const offer=s.offer?.(body);
      if(!offer)continue;
      const rank=(offer.priority||0)*100-offer.distance;
      if(!best||rank>best.rank)best={...offer,rank};
    }
    this.offer=best;
    return best;
  }
  prompt(body){
    if(this.player.down)return '';
    for(const s of this.systems){
      const text=s.prompt?.(body);
      if(text!=null)return text;
    }
    return this.offer?.label??null;
  }
  use(body){
    if(this.player.down)return true;
    for(const s of this.systems)if(s.use?.(body))return true;
    if(!this.offer)return false;
    this.offer.use();
    return true;
  }
  get busy(){
    return this.player.down>0||this.systems.some(s=>s.busy);
  }
  update(elapsed,clock=this.time){
    const dt=Math.min(.34,elapsed);
    this.time+=dt;
    this.clock=clock;
    if(!this.enabled||!(dt>0))return;
    this.lens.shake*=Math.exp(-dt*6.5);
    this.lens.kick*=Math.exp(-dt*9);
    for(const s of this.systems)s.update?.(dt,this.journey);
    this.conversation.update(dt);
  }
  // Called once per displayed frame with the final camera.
  frame(camera,quality){
    for(const s of this.systems)s.frame?.(camera,quality);
    this.signs?.update(this.journey);
    if(this.signs)nearbyBases(this.U,camera.position,this.byId.jobs?.active);
    this.puppets.frame(camera,quality);
  }
  // Points for the radar and the map: {x,z,color,shape?,size?,label?,area?}
  blips(){return this.systems.flatMap(s=>s.blips?.()||[])}
  shake(amount){if(!this.reduced)this.lens.shake=clamp(Math.max(this.lens.shake,amount))}
  distance(p,q=this.journey){return Math.hypot(p.x-q.x,p.z-q.z)}
}
