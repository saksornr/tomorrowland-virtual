// Shared by the renderer and the gallery's audio and navigation code.
export const PI=Math.PI, TAU=2*PI, sides=[-1,1], {sin,cos,sqrt}=Math;
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const mix=(a,b,f)=>a+(b-a)*f;
export function random(seed=124345){
  return (a=0,b=1)=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return a+(b-a)*seed/4294967296;
  };
}
