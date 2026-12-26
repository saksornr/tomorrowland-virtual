// Use the same integer quote in the phone, at the counter and at checkout.
export const price=(world,base)=>Math.round(base*(1-(world.byId.crew?.perk?.('discount')??0)));

// Quick wins can be chained in less than a second. Save the unspent prize
// fund with its source so leaving the scene or reloading can't refill it.
export function prizes(world,limit,perMinute){
  let balance=limit,last=world.time;
  function available(){
    return Math.min(limit,balance+(world.time-last)*perMinute/60);
  }
  return {
    take(value){
      balance=available();last=world.time;
      const paid=Math.min(Math.round(value),Math.floor(balance+1e-8));
      balance-=paid;
      return paid;
    },
    save:()=>Math.max(0,available()),
    load(value){last=world.time;balance=Number.isFinite(value)&&value>=0&&value<=limit?value:limit}
  };
}
