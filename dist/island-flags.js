import {T,Batch,lit} from './model.js';
import {lightField} from './lighting.js';
import {lettering} from './heat-kit.js';
import {stages} from './data.js';

// One shared mesh per silhouette. As the campaign progresses the square
// trade signs come down one side at a time, revealing a string of kites.
function standard(control){
  const b=new Batch(),q=b.root;
  const tint=control==='nimbus'?0x9acaff:control==='free'?0xffb433:0xff7171;
  for(const side of [-1,1]){
    const x=side*1.08;
    q.cyl(0x3b3d51,x,.49,0,.019,.011,1.14,6);
    q.orb(lit(tint,2),x,1.07,0,.039,.039,.039,6);
    if(control==='nimbus'||control==='contested'&&side<0){
      const f=q.at(x-side*.27,.81,0);
      f.box(lit(0x213460,.42),0,0,0,.56,.38,.012);
      for(const y of [-.181,.181])f.box(lit(tint),0,y,0,.56,.014,.017);
      for(const face of [0,Math.PI]){
        const front=f.at(0,0,0,face);
        lettering(front.at(0,-.082,.009),'NIMBUS',.095,lit(0xf4ffff,1.1),.23,0);
        lettering(front.at(0,.068,.009),'N',.12,lit(tint),.4,0);
      }
    }
  }
  if(control!=='nimbus'){
    const start=control==='free'?-1.08:-.54;
    let last=[start,control==='free'?1.02:.994,0];
    for(let i=1;i<=13;i++){
      const u=i/13,x=start+(1.08-start)*u,y=1.02-.19*Math.sin(Math.PI*u);
      q.rod(0xffdc93,last,[x,y,0],.006,.006,4,true);
      const color=[0xf75368,0xffc635,0x29dac1,0xff8841][i%4];
      q.at((last[0]+x)/2,(last[1]+y)/2-.092,0,0,Math.PI).cyl(lit(color,.82),0,0,0,.076,.001,.19,4,.13);
      last=[x,y,0];
    }
  }
  for(const x of [-1.08,1.08])b.lights.push([x,.82,0,1,.85,.68,1,.6]);
  lightField(b.lights).illuminate(b.finish());
  return b.geometry;
}
export function standards(world,venues){
  const shapes=new Map(),meshes=new Map();
  function change(id,control){
    if(!shapes.has(control))shapes.set(control,standard(control));
    meshes.get(id).geometry=shapes.get(control);
  }
  for(const v of venues){
    const mesh=new T.Mesh(undefined,world.material);
    mesh.position.set(v.x,world.field.floor(v.x,v.z),v.z);
    mesh.rotation.y=stages.find(s=>s.id===v.id).angle;
    // The Grove approach narrows between a palm and the market stalls.
    if(v.id==='grove')mesh.scale.x=.78;
    meshes.set(v.id,mesh);
  }
  return {change,enter(){
    for(const v of venues){change(v.id,v.control);world.parent.add(meshes.get(v.id))}
  },leave(){for(const m of meshes.values())m.removeFromParent()}};
}
