// The two milestones at each gate are independent of thread order.
// [first challenge, handover, x and z of the audience entrance]
import {stages} from './data.js';
import {standards} from './island-flags.js';
import {helpers} from './island-crew.js';

const gates={
  sunspire:['sound1','finale',0,-.85],
  grove:['sound2','sound4',-11.4,.32],
  tidal:['street1','street3',12.25,3.1],
  bloom:['style1','style3',-8.6,8.48],
  afterglow:['style2','style4',6.98,9.26]
};

export function island(world){
  const venues=stages.map(({id,name})=>({id,name,x:gates[id][2],z:gates[id][3],control:'nimbus'}));
  const off=[],crew=helpers(world);
  let power='main',closing=null,flags,near=null;
  function derive(v,saved){
    const jobs=world.byId.jobs;
    if(!jobs?.isDone)return ['free','contested','nimbus'].includes(saved?.[v.id])?saved[v.id]:v.control;
    const [first,last]=gates[v.id];
    return jobs.isDone('finale')||jobs.isDone(last)?'free':jobs.isDone(first)?'contested':'nimbus';
  }
  function refresh(reason){
    for(const v of venues){
      const previous=v.control;
      v.control=derive(v);
      if(previous!==v.control)world.emit('venue',{id:v.id,control:v.control,previous,reason});
    }
  }
  function cue({id,ending}){
    if(!['dark','backup','show','clear'].includes(id))return;
    const previous=power;
    power=id==='dark'||id==='backup'?id:'main';
    closing=id==='show'?(['crowd','guards'].includes(ending)?ending:'solo'):null;
    if(id==='clear')crew.dismiss();
    world.U.islandLight.value.set(power==='dark'?1:power==='backup'?2:0,
      closing==='crowd'?1:closing==='guards'?2:closing?3:0);
    world.request?.();
    if(previous!==power)world.emit('power',{state:power,previous});
  }
  function ambience(v){
    if(v.control==='free')world.sounds?.rally?.();
    else world.sounds?.contact?.(v.control==='nimbus'?'step':'clap',0,.15,1);
  }
  return {
    id:'island',venues,control:id=>venues.find(v=>v.id===id)?.control,
    get power(){return power},get closing(){return closing},
    dispatch:crew.dispatch,dismiss:crew.dismiss,
    load(saved){
      for(const v of venues){
        v.control='nimbus';
        v.control=derive(v,saved?.venues);
      }
      cue({id:'clear'});
    },
    // The reward saves the world just before the completion event.
    save(){return {venues:Object.fromEntries(venues.map(v=>[v.id,derive(v)]))}},
    enter(){
      refresh('enter');
      if(world.renderer){
        flags??=standards(world,venues);
        flags.enter();
      }
      off.push(world.on('job',e=>{if(e.state==='done')refresh(e.id)}),
        world.on('venue',e=>{
          flags?.change(e.id,e.control);
          world.request?.();
          if(near?.id===e.id)ambience(near);
        }),world.on('cue',cue));
    },
    leave(){
      for(const remove of off.splice(0))remove();
      cue({id:'clear'});crew.clear();flags?.leave();near=null;
    },
    update(dt){
      crew.update(dt);
      if(near&&world.distance(near)>2.7)near=null;
      if(!near){
        near=venues.find(v=>world.distance(v)<1.8);
        if(near)ambience(near);
      }
    },
    get busy(){return crew.busy}
  };
}
