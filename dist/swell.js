// Long gravity waves shared by the ocean shader and the floating bodies.
// Each row is a wave vector, amplitude and phase in island coordinates.
const modes=[
  [.81,2.17,.024,.37],[-1.83,3.17,.014,4.74],
  [3.97,4.36,.008,2.9],[-3.16,8.54,.005,1.94]
];
export const principalWaves=modes.map(([x,z,a,phase],i)=>
  (i?'a+=':'vec3 a=')+'wave(p,vec2('+x+','+z+'),'+a+','+phase+',footprint);').join('\n');
const spectrum=modes.map(([x,z,a,phase])=>({x,z,a,phase,omega:Math.sqrt(1.21*Math.hypot(x,z))}));
// Waterline clipping needs the elevation only. Derive it from the same
// coefficients as the floating-body solver and the ocean normals.
export const hullLevel='float hullLevel(vec2 p){return '+spectrum.map(w=>
  w.a+'*sin(dot(p,vec2('+w.x+','+w.z+'))+'+w.phase+'-t*'+w.omega.toFixed(9)+')'
).join('+')+';}';
export function seaHeight(x,z,t){
  let h=0;
  for(const w of spectrum)h+=w.a*Math.sin(x*w.x+z*w.z+w.phase-t*w.omega);
  return h;
}

// Filter sub-hull ripples along the keel and beam, then resolve the
// surface derivatives in the boat's frame. Short encounter periods at
// high speed affect a planing hull less than slow rolling swells.
export function floatOnSea(x,z,t,yaw,length,width,speed=0){
  const s=Math.sin(yaw),c=Math.cos(yaw);
  let heave=0,pitch=0,roll=0;
  for(const w of spectrum){
    const along=-s*w.x-c*w.z,across=c*w.x-s*w.z;
    const span=(along*length)**2+(across*width)**2;
    const response=w.a/(1+.043*span+.012*(w.omega-along*speed)**2);
    const phase=x*w.x+z*w.z+w.phase-t*w.omega;
    const slope=response*Math.cos(phase);
    heave+=response*Math.sin(phase);
    pitch+=along*slope;
    roll+=across*slope;
  }
  return {heave,pitch:Math.atan(pitch),roll:Math.atan(roll)};
}
