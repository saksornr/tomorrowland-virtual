// First aid tents. Whoever is knocked out wakes up in front of one.
// Built once as a shared Batch mesh and illuminated with its own lantern
// field so both tents work cleanly with or without a renderer.
import {T,Batch,PI,sides,sin,cos,mix,paint,lit,timber,alloy,brass,linen} from './model.js';
import {lightField,glints} from './lighting.js';

export const tents=[
  {id:'gate',name:'First aid by the gate',x:-2.45,z:10.25,yaw:-PI/2},
  {id:'stage',name:'First aid at MainStage',x:-6.2,z:-4.4,yaw:PI}
];
const advice=[
  'Two plasters and a smoothie. Off you go.',
  'Ice pack worked wonders. Watch the big swings.',
  'Deep breaths, fresh mango juice, and keep your guard up.',
  'Nothing a little shade and a bandage cannot fix.',
  'Try dodging to the side next time — much easier on the ankles.'
];

const cream=0xf5eedb,mint=0x1f8f82,coral=0xe05246,steel=alloy(0xb3bcc2),oak=timber(0x8e5d38);
const blanket=0x4da89b,pillow=0xfbf6e9,cup=0xffb52e;
let cached=null;

// Build one medical festival tent in world units around (0,0,0), facing +z.
function buildTent(){
  if(cached)return cached;
  const b=new Batch(2600),q=b.root;
  const w=.24,d=.2,eave=.215,top=.325;
  // Groundsheet mat so the tent sits crisply on grass or stone.
  q.box(paint(0x3a4648),0,.003,0,w*2.02,.006,d*2.02);
  // Four hipped canvas panels with gentle gravity sag between poles.
  const hip=(s,front,u,v)=>{
    const x=front?mix(-w,w,u)*(1-v*.56):s*mix(w,w*.44,v);
    const z=front?s*mix(d,0,v):mix(-d,d,u)*(1-v);
    const sag=.009*sin(PI*u)*sin(PI*v)+.003*sin(u*PI*5)*(1-v)*sin(PI*v);
    return [x,mix(eave,top,v)-sag,z];
  };
  const stripes=8;
  for(const s of sides)for(let i=0;i<stripes;i++){
    const col=paint(i%2?cream:mint);
    q.patch(col,2,8,(u,v)=>hip(s,true,(i+u)/stripes,v),s<0);
    if(i<6)q.patch(paint(i%2?cream:mint),2,8,(u,v)=>hip(s,false,(i+u)/6,v),s>0);
  }
  // Scalloped eaves valance and ridge trim.
  for(const s of sides){
    q.patch(paint(mint),40,2,(u,v)=>{
      const f=u*10%1;
      return [mix(-w,w,u),eave+.001-v*(.018+.009*sin(PI*f)),s*d];
    });
    q.patch(paint(mint),32,2,(u,v)=>{
      const f=u*8%1;
      return [s*w,eave+.001-v*(.018+.009*sin(PI*f)),mix(-d,d,u)];
    });
    q.rod(paint(cream),[s*w,eave,-d],[s*w,eave,d],.003,.003,6);
    q.rod(paint(cream),[-w,eave,s*d],[w,eave,s*d],.003,.003,6);
  }
  q.rod(brass,[-w*.44,top+.002,0],[w*.44,top+.002,0],.004,.004,8);
  for(const s of sides){
    q.cyl(brass,s*w*.44,top+.01,0,.0035,.002,.018,8);
    q.orb(brass,s*w*.44,top+.022,0,.0055,.0055,.0055,10);
  }
  // First-aid fascia sign board on front (+z) and back (-z) eaves.
  for(const s of sides){
    q.box(paint(cream),0,eave+.024,s*(d+.008),.13,.048,.009);
    q.box(paint(coral),0,eave+.024,s*(d+.014),.012,.034,.004);
    q.box(paint(coral),0,eave+.024,s*(d+.014),.034,.012,.004);
  }
  // Corner poles, footplates, guy-ropes, wooden pegs, and tied back-flaps.
  for(const s of sides)for(const e of sides){
    const x=s*w,z=e*d;
    q.cyl(paint(cream),x,eave/2,z,.006,.005,eave,10);
    q.cyl(steel,x,.004,z,.016,.013,.008,12);
    q.rod(linen,[x,eave-.005,z],[x+s*.085,.004,z+e*.06],.0012,.0012,4);
    q.at(x+s*.085,.008,z+e*.06,0,s*.35).cyl(oak,0,0,0,.003,.002,.02,6);
    if(e<0){
      // Back wall curtain draped shut on the rear (-z) side.
      q.patch(paint(cream),6,8,(u,v)=>{
        const px=mix(x,x-s*w*.96,u),py=mix(.01,eave-.005,v);
        return [px,py,z+.005*sin(u*16)];
      },s>0);
    }else{
      // Front entry curtains gathered neatly to the side poles.
      q.patch(paint(cream),8,8,(u,v)=>{
        const y=mix(.01,eave-.005,v),pinch=1-.7*Math.exp(-((y-.105)**2)*340);
        return [x-s*(.005+.058*u*pinch),y,z-.004+.004*sin(u*14)*pinch];
      });
      q.ring(paint(coral),x-s*.012,.105,z,.01,.0022,false,12);
    }
  }
  // Side privacy walls (partially open for airflow).
  for(const s of sides){
    q.patch(paint(cream),8,6,(u,v)=>
      [s*(w-.002),mix(.01,eave-.006,v),mix(-d,d*.18,u)+.003*sin(u*12)],s<0);
  }
  // Interior cot with mattress, folded mint blanket, and pillow.
  const cx=-.095,cz=-.04;
  q.box(steel,cx,.046,cz,.11,.008,.22);
  for(const sx of sides)for(const sz of sides)q.cyl(steel,cx+sx*.048,.023,cz+sz*.095,.004,.004,.046,8);
  q.box(paint(0xfaf6ec),cx,.058,cz,.102,.016,.21);
  q.box(paint(blanket),cx,.069,cz+.035,.104,.012,.125);
  q.box(paint(pillow),cx,.074,cz-.068,.076,.02,.048);
  // Folding camp table with first-aid kit, plaster box, and smoothie cup.
  const tx=.105,tz=-.055;
  q.box(oak,tx,.088,tz,.14,.008,.11);
  for(const sx of sides)for(const sz of sides)q.cyl(steel,tx+sx*.06,.044,tz+sz*.045,.0035,.0035,.088,8);
  q.box(paint(cream),tx-.025,.106,tz-.01,.052,.03,.038);
  q.box(paint(coral),tx-.025,.106,tz+.01,.007,.018,.003);
  q.box(paint(coral),tx-.025,.106,tz+.01,.018,.007,.003);
  // Smoothie cup and straw.
  q.cyl(paint(cup),tx+.034,.106,tz+.012,.01,.012,.028,10);
  q.cyl(paint(0xffffff),tx+.034,.121,tz+.012,.0125,.0125,.004,10);
  q.rod(paint(coral),[tx+.034,.12,tz+.012],[tx+.04,.138,tz+.015],.0018,.0018,4);
  // Water jug beside the table.
  q.cyl(paint(0x7fd8f2),tx+.085,.045,tz-.06,.024,.024,.076,12);
  q.cyl(paint(cream),tx+.085,.088,tz-.06,.01,.01,.012,10);
  // Hanging warm lantern inside the ridge and beacon outside.
  q.rod(steel,[0,top-.002,0],[0,eave-.018,0],.002,.002,4);
  q.bulb(0,eave-.026,0,0xffd796,.012,.22,.7,1);
  q.light(0,eave-.04,0,0xffd09a,.9,1.1);
  q.light(0,eave+.02,d+.09,0xffbfa0,.6,.7);
  (b.lights.length?lightField(b.lights):lightField([])).illuminate(b.finish());
  cached=b;
  return b;
}

export function aidTents(world){
  let group=null,shown=false;
  const meshes=[];
  function ensure(){
    if(group)return;
    const batch=buildTent();
    group=new T.Group();
    for(const t of tents){
      const y=world.field?.floor?.(t.x,t.z)??0;
      const mesh=new T.Mesh(batch.geometry,world.material);
      mesh.position.set(t.x,y,t.z);
      mesh.rotation.y=t.yaw;
      if(batch.flashes.length)mesh.add(glints(batch.flashes,world.U));
      group.add(mesh);
      meshes.push(mesh);
    }
    group.visible=shown;
    world.parent?.add(group);
  }
  return {
    get geometry(){return buildTent().geometry},
    get meshes(){return meshes},
    show(on){
      shown=!!on;
      if(on)ensure();
      if(group)group.visible=shown;
    },
    frame(){},
    blips:()=>tents.map(t=>({x:t.x,z:t.z,color:'#ff9fa0',size:.9,label:t.name,layer:'places'})),
    offer(body,api){
      if(!body?.walking||world.player.health>=world.player.max)return null;
      let best=null,dist=.58;
      for(const t of tents){
        const d=Math.hypot(t.x-body.x,t.z-body.z);
        if(d<dist){dist=d;best=t}
      }
      if(!best)return null;
      return {
        label:'First aid (Patch up)',
        distance:dist,
        priority:.2,
        use(){
          api.heal(world.player.max);
          world.toast(advice[Math.floor(Math.random()*advice.length)]);
          world.emit('recovered',{x:body.x,z:body.z,cause:'tent',bill:0});
        }
      };
    },
    advice:roll=>advice[Math.floor(roll*advice.length)%advice.length],
    nearest(x,z){
      let best=tents[0];
      for(const t of tents)if(Math.hypot(t.x-x,t.z-z)<Math.hypot(best.x-x,best.z-z))best=t;
      return {x:best.x-Math.sin(best.yaw)*.34,z:best.z-Math.cos(best.yaw)*.34,yaw:best.yaw};
    }
  };
}
