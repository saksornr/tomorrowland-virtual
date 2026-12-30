import assert from 'node:assert/strict';
import {T} from '../../dist/model.js';
import {worldUniforms,sceneMaterial} from '../../dist/lighting.js';
import {castShadows} from '../../dist/castlight.js';
import {sunShadows} from '../../dist/sunlight.js';
import {participant} from '../../dist/ensemble.js';
import {beamRig} from '../../dist/beams.js';
import {jitterAt} from '../../dist/gpu/frame.js';

const U=worldUniforms(),scene=new T.Scene(),eye=new T.PerspectiveCamera();
assert.equal(U.castDepth.value.minFilter,T.NearestFilter);
assert.equal(U.castDepth.value.magFilter,T.NearestFilter);
let target=null,draws=0;
const renderer={
  capabilities:{maxTextureSize:4096},
  getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
  render(s){assert.equal(s,scene);assert(target);draws++}
};
U.night.value=0;U.pov.value=1;U.motion.value=0;
const sun=sunShadows(renderer,scene,U);
assert(sun(eye,1,true));
assert(!sun(eye,1,true));
eye.position.x=.001;
assert(!sun(eye,1,true));
U.reclining.value=1;
assert(sun(eye,1,true));
assert.equal(draws,2);
const rig=participant(U),mesh=rig.mesh;
mesh.children.forEach(o=>o.visible=false);
mesh.geometry=new T.BoxGeometry(.1,.1,.1);
mesh.frustumCulled=true;
mesh.position.z=-.3;scene.add(mesh);
const cast=castShadows(renderer,scene,U);
const check=(total,quality=1)=>{
  cast(eye,quality,null,false);
  assert.equal(draws,total);
  assert.equal(mesh.material,mesh.userData.visibleMaterial);
  assert.equal(target,null);
};
check(3);check(3);
assert.equal(U.castDepth.value.minFilter,T.LinearFilter);
assert.equal(U.castDepth.value.magFilter,T.LinearFilter);
rig.expression.x=.01;check(4);
rig.joints[1].makeRotationY(.2);check(5);
mesh.position.y=.01;check(6);
U.sunKey.value.set(.52,.81,-.32).normalize();check(7);
check(8,2);check(8,2);
mesh.position.y=20;check(8);
assert.equal(U.castStep.value.z,0);
mesh.position.y=.1;check(9);
U.motion.value=1;check(10);check(11);
// Both receivers must use the same weights and the same sampler. Leave
// the hardware path intact on adapters that interpolate depth comparisons.
for(const label of ['WebKit WebGL','llvmpipe, or similar','ANGLE']){
  assert.equal(worldUniforms({getParameter:()=>label}).castDepth.manual,false);
}
for(const label of ['Generic Renderer','Mesa softpipe']){
  const u=worldUniforms({getParameter:()=>label});
  u.pov.value=1;
  const material=sceneMaterial(u,{THEATER:1});
  assert.deepEqual(material.defines,{THEATER:1,CAST_TEXELS:1});
  assert.equal(participant(u).mesh.material.defines.CAST_TEXELS,1);
  castShadows(renderer,scene,u)(eye,1,null,false);
  assert.equal(u.castDepth.value.image.width,1024);
  assert.equal(u.castDepth.value.minFilter,T.NearestFilter);
  assert.equal(u.castDepth.value.magFilter,T.NearestFilter);
}
const bank=new T.Group(),beams=beamRig(eye);
scene.add(bank);
beams.add(bank,[{from:[0,0,-1],to:[0,0,-3],c:[1,1,1],width:1,intensity:1,wave:0,id:1}],U);
const half={width:160,height:90};
assert(beams.prepare({},half));
assert.equal(beams.scene.children[0].geometry,bank.children[0].geometry);
bank.visible=false;
assert(!beams.prepare({},half));
assert.equal(beams.scene.children[0].visible,false);
beams.prepare();
assert(bank.children[0].layers.isEnabled(0));
for(const n of [8,12,16,32]){
  const points=Array.from({length:n},(_,i)=>jitterAt(i,n));
  assert.equal(new Set(points.map(p=>p.join())).size,n);
  assert(points.flat().every(x=>Math.abs(x)<=.5));
  assert.deepEqual(points[0],jitterAt(n,n));
}
console.log('Shadow invalidation, empty beam banks and jitter sequences passed');
