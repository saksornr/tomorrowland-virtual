import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {assert,field,createWorld} from './harness.mjs';
import {stages} from '../../dist/data.js';
import {acousticPath} from '../../dist/stage-audio.js';
import {environmentMix} from '../../dist/soundscape.js';
import {venue} from '../../dist/venues.js';
import {lightField,setVisibility} from '../../dist/lighting.js';
import {stops} from '../../dist/routes.js';
import {murals} from '../../dist/game-world.js';
import {shading} from '../../dist/gpu/rays.wgsl.js';

// The installed geometry must have a matching entry in the release bake.
const shell=venue(2),bake=gunzipSync(readFileSync(new URL('../../dist/assets/bounce.bin',import.meta.url)));
lightField(shell.lights).illuminate(shell);
setVisibility([shell],bake.buffer.slice(bake.byteOffset,bake.byteOffset+bake.byteLength),'transfer');
const transfer=shell.geometry.attributes.transfer;
assert(transfer.version&&transfer.array.some(v=>v>0));
assert(shading.includes('fn tidalPearl(')&&shading.includes('fn tidalReturn('));

const {world,journey,run}=createWorld(),kit=world.byId.soakers;
const tap=kit.refills.places.find(s=>s.id==='tidal');
const stop=stops.find(s=>s.id==='tidal');
const mural=murals.find(m=>m.id==='mural-7');
for(const first of [true,false]){
  journey.first=first;
  assert(journey.reset({x:tap.dx,z:tap.dz,yaw:tap.yaw+Math.PI}));
  kit.equip('pistol');run(.6);kit.gun.tank('pistol').level=0;
  const offer=kit.offer(journey);
  assert(offer?.label.includes('Fill'));
  offer.use();run(3);
  assert(kit.gun.level>=.99);
  assert(journey.travel(stop));
  assert.equal(journey.near.id,'tidal');
  assert.equal(journey.first,first);
  assert.equal(journey.prompt,'Join the crowd');
}
assert(journey.reset({x:mural.x,z:mural.z-.18}));
assert(journey.prompt.includes(mural.name));

// Sample the actual elevation grid. The former source was inside the
// stage deck, causing large changes in the low-pass filter between steps.
const route=[[16.05,2.85],[14.75,3.42],[13.15,3.9],[12.135,3.4],[12.38,2.71]];
let prev,peak=0;
for(let i=1;i<route.length;i++)for(let k=0;k<=100;k++){
  const [x,z]=route[i-1].map((v,n)=>v+(route[i][n]-v)*k/100);
  const ear={x,z,y:field.floor(x,z),yaw:0,field};
  const path=acousticPath(ear,stages[2]);
  assert(path.level>0&&path.level<=1&&Number.isFinite(path.angle)&&path.distance>0);
  if(prev)peak=Math.max(peak,Math.abs(path.clarity-prev.clarity));
  prev=path;
}
assert(peak<.02,'A step abruptly muffled the PA');
assert(prev.clarity>.9);
assert.equal(acousticPath({x:-19,y:1,z:0,yaw:0,field},stages[2]).level,0);

// Listen for a scheduled shoe impact without requiring a browser.
let starts=0;
const param=()=>({setTargetAtTime(){}});
const node=()=>({gain:param(),frequency:param(),pan:param(),Q:param(),playbackRate:param(),
  connect:n=>n,start(){starts++}});
const mix=environmentMix({currentTime:0,sampleRate:8000,createGain:node,createBiquadFilter:node,
  createStereoPanner:node,createBufferSource:node,createOscillator:node,
  createBuffer:(channels,n)=>({getChannelData:()=>new Float32Array(n)})});
const body={field,x:12,y:1,z:3,walking:true,music:2,musicDistance:1,yaw:0,air:0,speed:.65,stride:Math.PI*1.08};
starts=0;
mix.update(body);
body.speed=.14;mix.update(body);
assert.equal(starts,0,'No step on a blocked stride');
body.stride+=Math.PI;mix.update(body);
assert.equal(starts,1);
body.air=.002;mix.update(body);body.air=0;mix.update(body);mix.update(body);
assert.equal(starts,2,'One strike on landing');
console.log('Tidal lighting, camera, refill, mural, speaker paths and footsteps passed');
