// Coastal Run starts just offshore from Sunrise Pier. Both ends of the
// loop share a gate. The course stays outside the ferry slips and reefs.
const route=[
  [-6.2,16.5],[-11.9,17.5],[-17,14.72],[-22.6,10.61],[-24.43,5.12],
  [-24.546,-1.964],[-25.077,-8.917],[-22.48,-14.24],[-16.13,-16.063],
  [-10.089,-15.071],[-5.12,-17.18],[2.75,-18.31],[9.167,-17.366],
  [15.434,-13.188],[20.316,-11.95],[23.517,-6.62],[25.875,-1.583],
  [25.189,5.977],[20.457,11.263],[16.136,15.125],[12.967,18.23],
  [6.33,19.018],[-.14,19.75]
];
export const gates=route.map(([x,z],i)=>{
  const [a,b]=route[(i+route.length-1)%route.length];
  const [c,d]=route[(i+1)%route.length];
  // Split the angle of the turn so each pair of race marks is visible
  // from the previous gate and clears the inside of the bend.
  const yaw=Math.atan2(a-c,b-d);
  return {x,z,yaw,cos:Math.cos(yaw),sin:Math.sin(yaw),half:1.061};
});
export const line=gates.at(-1);

export function clock(seconds){
  const n=Math.floor(seconds*100);
  const pad=i=>String(i).padStart(2,'0');
  return Math.floor(n/6000)+':'+pad(Math.floor(n/100)%60)+'.'+pad(n%100);
}

export function advanceTrial(body,dt){
  const trial=body.trial;
  if(!trial||!trial.time&&!body.forward)return;
  trial.time+=dt;
  const gate=gates[trial.index];
  const x=body.x-gate.x,z=body.z-gate.z;
  // Allow a missed gate to be recovered from either side. The thin
  // finishing strip is wider than a full-throttle physics step.
  if(Math.abs(gate.sin*x+gate.cos*z)>.092||Math.abs(gate.cos*x-gate.sin*z)>gate.half)return;
  if(++trial.index<gates.length)return;
  const record=!body.best||trial.time<body.best;
  if(record)body.best=trial.time;
  body.trial=null;
  body.events({type:'finish',time:clock(trial.time),record});
}
