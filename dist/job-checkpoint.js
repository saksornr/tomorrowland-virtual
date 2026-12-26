// A checkpoint describes a step boundary. Positions, actors, targets and
// listeners for moving steps are rebuilt from the authored step on entry.
// No puppets, dialogue callbacks or mesh references go into the save.
import {byId,optionsFor,places} from './missions.js';

export function checkpoint(run){
  const {id:job,steps}=run.def;
  const route=run.flags[steps.find(d=>d.do==='choose').flag]??null;
  const {x,z,yaw}=run.at;
  const ride=run.me.ride;
  // A passenger may be over open water when a conversation finishes.
  // Resume ashore even when the borrowed boat no longer exists.
  const land=run.world.field.nearest(x,z,1.21);
  const at=land?{x,z,yaw}:{x:places.pier[0],z:places.pier[1],yaw:0};
  return {job,id:run.data.checkpoint,route,...(job==='finale'?{end:run.flags.end??null}:{}),
    elapsed:run.elapsed,skipped:run.skipped,at,
    slot:land&&Number.isInteger(ride?.slot)?ride.slot:null};
}

export function resumePoint(saved,field,facts={}){
  const def=byId.get(saved?.job);
  if(!def||typeof saved.id!=='string')return null;
  const index=def.steps.findIndex(d=>d.checkpoint===saved.id);
  if(index<0)return null;
  const {route,elapsed,skipped,at,slot}=saved;
  const flags={};
  for(const [i,d] of def.steps.entries()){
    if(d.do!=='choose')continue;
    const value=d.flag==='end'?saved.end:route;
    if(i>=index){
      if(value!==null)return null;
    }else{
      if(!optionsFor(d,facts).some(o=>o.value===value))return null;
      flags[d.flag]=value;
    }
  }
  const test=def.steps[index].if;
  if(test&&flags[test[0]]!==test[1])return null;
  if(!Number.isFinite(elapsed)||elapsed<0||!Number.isInteger(skipped)||skipped<0||skipped>index)return null;
  if(!at||![at.x,at.z,at.yaw].every(Number.isFinite)||Math.abs(at.x)>30||Math.abs(at.z)>24)return null;
  if(!field.nearest(at.x,at.z,1.21))return null;
  if(slot!=null&&(!Number.isInteger(slot)||slot<0))return null;
  return {index,flags,elapsed,skipped,at:{x:at.x,z:at.z,yaw:at.yaw},slot:slot??null};
}

export function restorePosition(world,point){
  if(!world.journey.reset(point.at))return false;
  // Only reunite the player with the actual parked fleet vehicle. If a
  // temporary ride vanished, the checkpoint remains reachable on foot.
  if(point.slot!=null){
    const garage=world.byId.vehicles;
    const parked=garage?.list?.().find(v=>v.slot===point.slot);
    if(parked?.owned&&!parked.rider&&Math.hypot(parked.x-point.at.x,parked.z-point.at.z)<.5)
      garage.mount(parked);
  }
  return true;
}
