// Keep the lighting controls independent of the 3D modules so the same
// links resolve to a nearby still during loading and in the gallery.
const times={day:840,gold:1080,blue:0};
export const minuteOf=mode=>readTime(mode)?.minute??times[mode]??times.gold;
export const displayTime=minute=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(Math.floor(minute%60)).padStart(2,'0');
export const timeLink=(minute,run)=>(run?'cycle-':'time-')+displayTime(minute).replace(':','');
export function readTime(link){
  const t=/^(time|cycle)-([01]\d|2[0-3])([0-5]\d)$/.exec(link);
  return t?{link,minute:Number(t[2])*60+Number(t[3]),run:t[1]==='cycle'}:null;
}
const ramp=(n,a,b)=>{
  const x=Math.max(0,Math.min(1,(n-a)/(b-a)));
  return x*x*(3-2*x);
};
export function lightAt(minute){
  // Dawn and dusk each have a brief interval of unrestricted amber light.
  const offset=Math.abs(minute-720);
  const night=ramp(offset,195,358),moon=ramp(offset,365,482);
  return {night,moon,nearest:moon>.5?'blue':night>.5?'gold':'day'};
}
export function nearestLight(link){
  const stamp=readTime(link);
  return stamp?lightAt(stamp.minute).nearest:link;
}

// Four festival minutes per real second. Both celestial bodies follow
// continuous arcs through midnight. Move their specular tracks, skylight,
// and low-angle ray directions together. Use the moving direction for the
// nearby shadow map while distant visibility stays baked.
export function advanceSky(clock,seconds,U){
  if(clock.run)clock.minute=(clock.minute+seconds*4)%1440;
  const {night,moon}=lightAt(clock.minute);
  const angle=(clock.minute-720)*Math.PI/720;
  const east=Math.sin(angle),up=Math.cos(angle);
  U.sunsetSun.value.set(-.45*east-.61*up,.123+.724*up,-.885*east-.493*up).normalize();
  U.sunKey.value.copy(U.sunsetSun.value);
  U.clockSky.value=1;
  U.moonDirection.value.set(.738*up-.918*east,-.302*up,.866*up+.661*east).normalize();
  U.night.value=night;
  U.nightfall.value=moon;
}
export function resetSky(U){
  U.sunKey.value.set(-.6106,.6191,-.4939).normalize();
  U.clockSky.value=0;
  U.sunsetSun.value.set(-.45,.123,-.885).normalize();
  U.moonDirection.value.set(-.738,.302,-.866).normalize();
}
