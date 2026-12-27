// First aid tents. Whoever is knocked out wakes up in front of one.
// Built once as a shared Batch mesh and illuminated with its own lantern
// field so both tents work cleanly with or without a renderer.
import {T,Batch,PI,sides,sin,cos,mix,canvasPanel,paint,lit,timber,alloy,brass,linen} from './model.js';
import {lightField,glints} from './lighting.js';
import {aidFloor,firstAid as tents} from './routes.js';

export {tents};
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
  const {w,d}=aidFloor,eave=.215,top=.325;
  const cx=-.095,cz=-.04,tx=.105,tz=-.055;
  // Darken the sheet under the cot, folding table and walls. The tent
  // is a shared mesh, outside the static island's visibility bake.
  const mat=paint(0x536264);
  q.box(mat,0,.002,0,w*2.02,.004,d*2.02);
  q.patch(mat,14,12,(u,v)=>{
    const x=(u-.5)*w*2.02,z=(.5-v)*d*2.02;
    const shade=(px,pz,sx,sz)=>Math.exp(-(((x-px)/sx)**4+((z-pz)/sz)**4));
    const cover=.53*shade(cx,cz,.073,.128)+.41*shade(tx,tz,.092,.083)+.54*shade(tx+.085,tz-.06,.039,.04);
    const edge=Math.max(0,Math.abs(x)/w,-z/d);
    return [x,.006,z,1-cover-.23*edge**8];
  });
  // Four hipped canvas panels with gentle gravity sag between poles.
  const hip=(s,front,u,v)=>{
    const x=front?mix(-w,w,u)*(1-v*.56):s*mix(w,w*.44,v);
    const z=front?s*mix(d,0,v):mix(-d,d,u)*(1-v);
    const sag=.009*sin(PI*u)*sin(PI*v)+.003*sin(u*PI*5)*(1-v)*sin(PI*v);
    return [x,mix(eave,top,v)-sag,z];
  };
  const stripes=8,opposite=q.at(0,0,0,PI);
  for(const s of sides)for(let i=0;i<stripes;i++){
    const col=canvasPanel(i%2?cream:mint);
    q.patch(col,2,8,(u,v)=>hip(s,true,(i+u)/stripes,v),s<0);
  }
  // Both hips taper to a point. Reuse their panels, reversing the
  // stripe order on the opposite side to align the colours at the eaves.
  for(let i=0;i<6;i++){
    const panel=q.patch(canvasPanel(i%2?cream:mint),2,8,(u,v)=>hip(1,false,(i+u)/6,v),true);
    opposite.put(panel,canvasPanel(i%2?mint:cream));
  }
  // Scalloped eaves valance and ridge trim.
  for(const s of sides){
    q.patch(canvasPanel(mint),40,2,(u,v)=>{
      const f=u*10%1;
      return [mix(-w,w,u),eave+.001-v*(.018+.009*sin(PI*f)),s*d];
    });
    q.patch(canvasPanel(mint),32,2,(u,v)=>{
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
      q.patch(canvasPanel(cream),6,8,(u,v)=>{
        const px=mix(x,x-s*w*.96,u),py=mix(.01,eave-.005,v);
        return [px,py,z+.005*sin(u*16)];
      },s>0);
    }else{
      // Front entry curtains gathered neatly to the side poles.
      q.patch(canvasPanel(cream),8,8,(u,v)=>{
        const y=mix(.01,eave-.005,v),pinch=1-.7*Math.exp(-((y-.105)**2)*340);
        return [x-s*(.005+.058*u*pinch),y,z-.004+.004*sin(u*14)*pinch];
      });
      q.ring(paint(coral),x-s*.012,.105,z,.01,.0022,false,12);
    }
  }
  // Side privacy walls (partially open for airflow).
  for(const s of sides){
    q.patch(canvasPanel(cream),8,6,(u,v)=>
      [s*(w-.002),mix(.01,eave-.006,v),mix(-d,d*.18,u)+.003*sin(u*12)],s<0);
  }
  // Interior cot with mattress, folded mint blanket, and pillow.
  q.box(steel,cx,.046,cz,.11,.008,.22);
  // Both ends of each leg are inside the sheet and furniture.
  for(const sx of sides)for(const sz of sides)q.cyl(steel,cx+sx*.048,.023,cz+sz*.095,.004,.004,.046,8,1,true);
  q.box(paint(0xfaf6ec),cx,.058,cz,.102,.016,.21);
  // The blanket hangs over both long edges. Its folded hem and narrow
  // contrasting stripe follow the bend instead of cutting into the bed.
  const cover=(v0,v1,col,rows)=>q.patch(canvasPanel(col),10,rows,(u,v)=>{
    const a=2*u-1,f=mix(v0,v1,v);
    return [cx+.055*sin(a*1.42),.071-.018*a**8+.0013*sin(19*u+3*f)*sin(PI*f)+.0035*f**12,
      cz+.098-.126*f,1-.22*a**6];
  });
  cover(0,.10,blanket,1);cover(.10,.146,cream,1);cover(.146,1,blanket,6);
  q.orb(paint(pillow),cx,.073,cz-.068,.043,.011,.027,10);
  // Folding camp table with first-aid kit, plaster box, and smoothie cup.
  q.box(oak,tx,.088,tz,.14,.008,.11);
  for(const sx of sides)for(const sz of sides)q.cyl(steel,tx+sx*.06,.044,tz+sz*.045,.0035,.0035,.088,8,1,true);
  q.box(paint(cream),tx-.025,.106,tz-.01,.052,.03,.038);
  q.box(paint(mint),tx-.025,.117,tz-.01,.053,.002,.039);
  q.path(steel,[[tx-.035,.121,tz-.01],[tx-.033,.13,tz-.01],[tx-.017,.13,tz-.01],[tx-.015,.121,tz-.01]],.0017,6,4);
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
  b.geometry.userData.cameraObstacle=true;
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
      // The model opens along +Z. Recovery positions and player headings
      // use local -Z, so face the open flaps towards the recovering guest.
      mesh.rotation.y=t.yaw+PI;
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
