// A checkpoint describes a step boundary. Positions, actors, targets and
// listeners for moving steps are rebuilt from the authored step on entry.
// No puppets, dialogue callbacks or mesh references go into the save.
import {byId} from './missions.js';

const drum=byId.get('sound2');
const routes=drum.steps.find(d=>d.flag==='drum').options.map(o=>o.value);

export function checkpoint(run){
  const {x,z,yaw}=run.at;
  const ride=run.me.ride;
  return {job:run.def.id,id:run.data.checkpoint,route:run.flags.drum??null,
    elapsed:run.elapsed,skipped:run.skipped,at:{x,z,yaw},
    slot:Number.isInteger(ride?.slot)?ride.slot:null};
}

export function resumePoint(saved,field){
  if(saved?.job!==drum.id||typeof saved.id!=='string')return null;
  const index=drum.steps.findIndex(d=>d.checkpoint===saved.id);
  if(index<0)return null;
  const step=drum.steps[index];
  const {route,elapsed,skipped,at,slot}=saved;
  if(step.checkpoint==='briefing'||step.checkpoint==='plan'){
    if(route!==null)return null;
  }else if(!routes.includes(route)||step.if&&step.if[1]!==route)return null;
  if(!Number.isFinite(elapsed)||elapsed<0||!Number.isInteger(skipped)||skipped<0||skipped>index)return null;
  if(!at||![at.x,at.z,at.yaw].every(Number.isFinite)||Math.abs(at.x)>30||Math.abs(at.z)>24)return null;
  if(!field.nearest(at.x,at.z,1.21))return null;
  return {index,route,elapsed,skipped,at:{x:at.x,z:at.z,yaw:at.yaw},slot:Number.isInteger(slot)?slot:null};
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
