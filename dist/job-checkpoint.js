// A checkpoint describes a step boundary. Positions, actors, targets and
// listeners for moving steps are rebuilt from the authored step on entry.
// No puppets, dialogue callbacks or mesh references go into the save.
import {byId,optionsFor,places} from './missions.js';
import {ports,shoreIslands} from './routes.js';

// Every job is played on the main island. Someone who picked an option by
// phone from an outer island starts again from the pier, not out there with
// a clock running.
export function mainland({x,z,yaw=0},step){
  // A call or dialogue can finish miles from the people who set off.
  // Keep a reachable restart for them, including on older saves.
  const start=step?.retryAt??(step?.do==='convoy'?step.route[0]:
    step?.do==='procession'?step.people[0].slice(1):null);
  if(start&&Math.hypot(x-start[0],z-start[1])>3)return {x:start[0],z:start[1],yaw};
  const away=shoreIslands.some(i=>Math.hypot(x-i.x,z-i.z)<i.r+.5||
    Math.hypot(x-ports[i.dock].x,z-ports[i.dock].z)<1.5);
  return away?{x:places.pier[0],z:places.pier[1],yaw:0}:{x,z,yaw};
}

export function checkpoint(run){
  const {id:job,steps}=run.def;
  // Keep the two original fields readable for archived checkpoints.
  const [main,...rest]=steps.filter(d=>d.do==='choose');
  const route=run.flags[main?.flag]??null,choices={};
  for(const {flag} of rest)if(flag!=='end'&&run.flags[flag]!=null)choices[flag]=run.flags[flag];
  const {x,z,yaw}=run.at;
  const ride=run.me.ride;
  // A passenger may be over open water when a conversation finishes.
  // Resume ashore even when the borrowed boat no longer exists.
  const land=run.world.field.nearest(x,z,1.21);
  const at=land?mainland({x,z,yaw}):{x:places.pier[0],z:places.pier[1],yaw:0};
  return {job,id:run.data.checkpoint,route,...(job==='finale'?{end:run.flags.end??null}:{}),
    ...(Object.keys(choices).length?{choices}:{}),elapsed:run.elapsed,skipped:run.skipped,at,
    slot:land&&Number.isInteger(ride?.slot)?ride.slot:null};
}

export function resumePoint(saved,field,facts={},routes=null){
  const def=byId.get(saved?.job);
  if(!def||typeof saved.id!=='string')return null;
  const index=def.steps.findIndex(d=>d.checkpoint===saved.id);
  if(index<0)return null;
  const {route,elapsed,skipped,at,slot}=saved;
  const flags={},main=def.steps.find(d=>d.do==='choose');
  if(!main&&route!=null)return null;
  for(const [i,d] of def.steps.entries()){
    if(d.do!=='choose')continue;
    const value=d===main?route:d.flag==='end'?saved.end:saved.choices?.[d.flag]??null;
    if(i>=index){
      if(value!==null)return null;
    }else{
      if(!optionsFor(d,facts,routes).some(o=>o.value===value))return null;
      flags[d.flag]=value;
    }
  }
  const {if:test,fact}=def.steps[index];
  if(fact&&facts[fact[0]]!==fact[1])return null;
  if(test&&flags[test[0]]!==test[1])return null;
  if(!Number.isFinite(elapsed)||elapsed<0||!Number.isInteger(skipped)||skipped<0||skipped>index)return null;
  if(!at||![at.x,at.z,at.yaw].every(Number.isFinite)||Math.abs(at.x)>30||Math.abs(at.z)>24)return null;
  if(!field.nearest(at.x,at.z,1.21))return null;
  if(slot!=null&&(!Number.isInteger(slot)||slot<0))return null;
  return {index,flags,elapsed,skipped,at:mainland(at,def.steps[index]),slot:slot??null};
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
