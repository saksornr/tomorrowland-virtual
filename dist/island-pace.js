// Blocking, carrying a cannon and being held can overlap. Remove just
// your own factor, even if another owner has stopped the visitor entirely.
const factors=new WeakMap();
export function paceFactor(world){
  if(!factors.has(world))factors.set(world,new Set());
  const active=factors.get(world),own={value:1};
  return (value=1)=>{
    if(own.value===value)return;
    own.value=value;
    if(value===1)active.delete(own);
    else active.add(own);
    let pace=1;
    for(const f of active)pace*=f.value;
    world.pace=active.size?pace:undefined;
  };
}
