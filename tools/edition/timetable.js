export const days=['Friday','Saturday','Sunday'];
export const time=value=>String(Math.floor(value/60)%24).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
const artists=['Solar Assembly','Fern House','Low Tide Club','Paper Orchids','Arc Violet'];
export const sets=days.flatMap((_,day)=>artists.map((artist,stage)=>{
  const start=1080+((stage+day)%5)*60;
  return {id:'island-'+day+'-'+stage,day,artist,stage,venue:stage,start,end:start+60};
})).sort((a,b)=>a.day-b.day||a.start-b.start);
