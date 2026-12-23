// First aid tents. Whoever is knocked out wakes up in front of one.
export const tents=[
  {id:'gate',name:'First aid by the gate',x:-2.45,z:10.25,yaw:-Math.PI/2},
  {id:'stage',name:'First aid at MainStage',x:-6.2,z:-4.4,yaw:Math.PI}
];
const advice=['Two plasters and a smoothie. Off you go.'];
export function aidTents(world){
  return {
    show(){},frame(){},blips:()=>[],offer:()=>null,
    advice:roll=>advice[Math.floor(roll*advice.length)%advice.length],
    nearest(x,z){
      let best=tents[0];
      for(const t of tents)if(Math.hypot(t.x-x,t.z-z)<Math.hypot(best.x-x,best.z-z))best=t;
      return {x:best.x-Math.sin(best.yaw)*.34,z:best.z-Math.cos(best.yaw)*.34,yaw:best.yaw};
    }
  };
}
