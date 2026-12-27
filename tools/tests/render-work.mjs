// Count the actual draw ranges for the island, including the non-concert
// stage and relief meshes. These budgets exclude the HUD and post passes.
import {readFileSync} from 'node:fs';
import {T,assert,field,createWorld} from './harness.mjs';
import {landscape} from '../../dist/island.js';
import {landmarks} from '../../dist/rides.js';
import {stages} from '../../dist/data.js';
import {venue} from '../../dist/venues.js';
import {reliefs} from '../../dist/reliefs.js';
import {addArchitecture,travelDetail} from '../../dist/cache.js';
import {shadowLayer} from '../../dist/sunlight.js';
import {audience} from '../../dist/crowd.js';
import {lightField,worldUniforms} from '../../dist/lighting.js';
import {beamRig} from '../../dist/beams.js';
import {programmes} from '../../dist/island-lights.js';
import {GPURenderer} from '../../dist/gpu/device.js';

const scene=new T.Scene(),normal=new T.MeshBasicMaterial(),solid=normal.clone(),cover={near:normal.clone(),far:normal.clone()};
const relief=readFileSync(new URL('../../dist/assets/reliefs.bin',import.meta.url));
const entries=[];
for(const b of [...landscape(),landmarks(),...stages.map((_,i)=>venue(i)),reliefs(relief)]){
  entries.push(...addArchitecture(scene,b,normal,solid,cover));
}
const eye=new T.PerspectiveCamera(59,16/9,.008,191);
eye.layers.enable(1);
const sun=new T.OrthographicCamera(-7,7,7,-7,.1,80);
sun.layers.set(shadowLayer);sun.position.set(-18,21,16);sun.lookAt(0,0,0);
function count(camera){
  camera.updateMatrixWorld();
  scene.onBeforeRender(null,scene,camera,null);
  let draws=0,triangles=0;
  scene.traverseVisible(mesh=>{
    if(!mesh.isMesh||!mesh.layers.test(camera.layers))return;
    const {drawRange:{start,count:limit},index}=mesh.geometry;
    const count=limit===Infinity?index.count:limit;
    if(!count)return;
    assert(start>=0&&count>0&&!(count%3)&&start+count<=index.count);
    draws++;triangles+=count/3;
  });
  return {draws,triangles};
}
for(const [name,x,z,yaw,limit,budget] of [
  ['Gate',-.395,11.985,-.034,56,980000],['MainStage',0,2,0,54,610000],
  ['Tidal',11.7,3.4,-.43,45,185000],['Grove',-11.7,2.72,.14,46,300000]
]){
  eye.position.set(x,field.floor(x,z)+.2075,z);eye.rotation.set(.036,yaw,0,'YXZ');
  const first=count(eye);
  assert(first.draws>0&&first.draws<=limit,name+' draw budget');
  assert(first.triangles>budget*.85&&first.triangles<=budget,name+' triangle budget');
  assert(count(sun).draws>0);
  assert.deepEqual(count(eye),first,'Shadow culling leaked into '+name);
  travelDetail(entries,eye,180,normal);count(eye);
  travelDetail(entries,eye,0,null);
  assert.deepEqual(count(eye),first,'Travel detail changed '+name);
}

{
  // The buffer version is the signal to upload. A parked camera should
  // submit exactly the same instances without touching their attributes.
  const crowd=new T.Scene(),U=worldUniforms();
  const draw=audience(crowd,lightField([]),U,field);
  U.motion.value=0;U.pixels.value=180;
  draw(eye,1,false);
  const versions=()=>crowd.children.filter(m=>m.visible&&m.geometry.attributes.gait)
    .map(m=>[m.geometry.instanceCount,m.geometry.attributes.gait.data.version]);
  const first=versions();assert(first.length);
  draw(eye,1,false);assert.deepEqual(versions(),first);
  eye.rotation.y+=Math.PI;eye.updateMatrixWorld();
  draw(eye,1,false);assert.notDeepEqual(versions(),first);
}
{
  // Switch banks while one cone is behind the camera. Re-entering the
  // frustum must use the new programme, with the original order intact.
  const camera=new T.PerspectiveCamera(),rig=beamRig(camera),parent=new T.Group(),desk=programmes();
  const lamps=[-3,3].map(z=>({from:[0,0,z],to:[0,1,z],width:.1,wave:0,c:[1,1,1],intensity:1,id:1}));
  rig.add(parent,lamps,worldUniforms());
  const mesh=parent.children[0],g=mesh.geometry;
  desk.add(mesh,[1,1],true);rig.prepare();
  assert.equal(g.instanceCount,1);assert.equal(g.attributes.start.getZ(0),-3);
  desk.change(stages[0].id,'nimbus');
  camera.rotation.y=Math.PI;camera.updateMatrixWorld();rig.prepare();
  assert.equal(g.instanceCount,1);assert.equal(g.attributes.start.getZ(0),3);
  assert.equal(g.attributes.params.getY(0),0);
  desk.change(stages[0].id,'free');rig.prepare();
  assert.equal(g.attributes.params.getY(0),1);
}
{
  // The graphics control must never determine the size of a pursuit.
  const {world,run}=createWorld(),heat=world.byId.heat;
  const cap=heat.squad.cap();
  heat.add(5,'test');
  for(const q of [0,2,1,0]){
    world.frame(eye,q);run(.1);
    assert.equal(heat.stars,5);assert.equal(heat.squad.cap(),cap);
  }
}
{
  // Two scenery ranges share bindings. Points expand to quads and lines
  // contribute a draw but no triangles.
  const renderer=Object.create(GPURenderer.prototype),render={calls:0,triangles:0};
  const program={textures:[]},points={textures:[],points:true},inputs={slots:[]},block={},own={};
  Object.assign(renderer,{
    info:{render},vertexSlots:[],textureRecords:[],offsets:new Uint32Array(2),drawCount:{},
    variant:o=>o.isPoints?points:program,inputs:()=>inputs,block:()=>block,objectBlock:()=>own,
    pipeline:p=>p,indexBuffer:i=>i
  });
  const ground=new T.PlaneGeometry(),dots=new T.BufferGeometry();
  dots.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(9),3));
  const items=[new T.Mesh(ground,normal),new T.Mesh(ground,normal),new T.Line(dots),new T.Points(dots)];
  let pipelines=0,indices=0,draws=0;
  const encoder={
    setPipeline(){pipelines++},setBindGroup(){},setIndexBuffer(){indices++},
    draw(){draws++},drawIndexed(){draws++}
  };
  renderer.draw(encoder,items.map(object=>({object,material:object.material})),{camera:eye});
  assert.deepEqual(render,{calls:4,triangles:10});
  assert.deepEqual([draws,pipelines,indices],[4,2,1]);
}
