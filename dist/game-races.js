// Island land races, open-water jet ski slalom, and stunt ramps with jump
// scoring. Reuses Gates and Ghost from job-marker.js and props from props.js.
import {T,PI,sin,cos,clamp} from './model.js';
import {prop,rampSize,metre,scenery} from './props.js';
import {Gates,Ghost,hues} from './job-marker.js';
import {seaHeight} from './swell.js';
import {water} from './navigation.js';

const {hypot,atan2}=Math;

export const rampDefs=[
  {id:'promenade',name:'Promenade Kicker',x:2.2,z:7.4,heading:0},
  {id:'west',name:'West Garden Ramp',x:-9.8,z:9.8,heading:PI/2},
  {id:'east',name:'East Plaza Ramp',x:9.2,z:2.2,heading:0},
  {id:'south',name:'Gatehouse Kicker',x:4.4,z:11.6,heading:-PI/2},
  {id:'upper',name:'MainStage Terrace Jump',x:-2.8,z:-4.0,heading:-PI/2},
  {id:'grove',name:'Grove Hill Launch',x:-12.0,z:-2.2,heading:0}
];

function makeGates(points,half=.55,radius=.62,sea=false){
  return points.map(([x,z],i)=>{
    const next=points[(i+1)%points.length];
    const prev=points[(i-1+points.length)%points.length];
    const dx=next[0]-prev[0],dz=next[1]-prev[1];
    const yaw=atan2(dx,dz);
    return {x,z,yaw,half,radius,sea};
  });
}

export const courses=[
  {
    id:'race-grand',
    title:'Grand Island Loop',
    detail:'Race every corner of the main island on wheels.',
    kind:'land',
    unit:'time',
    lower:true,
    par:{gold:42,silver:56,bronze:75},
    reward:160,
    vehicle:'buggy',
    gates:makeGates([
      [3.0,11.6],[6.2,11.4],[8.8,10.2],[10.8,8.4],[11.6,4.2],
      [9.4,2.0],[5.4,2.0],[2.2,2.2],[-2.6,2.0],[-5.8,2.2],
      [-6.8,4.0],[-6.8,7.9],[-9.4,9.6],[-13.8,8.4],[-11.8,10.4],
      [-7.8,11.0],[-4.8,11.2]
    ],.52,.65,false)
  },
  {
    id:'race-east',
    title:'East Coast Sprint',
    detail:'Fast bends out to East Plaza and back down the promenade.',
    kind:'land',
    unit:'time',
    lower:true,
    par:{gold:30,silver:42,bronze:58},
    reward:120,
    vehicle:'scooter',
    gates:makeGates([
      [3.6,11.6],[7.4,11.0],[10.4,9.4],[11.84,5.76],[11.6,4.2],
      [13.8,3.8],[15.4,3.2],[12.8,3.8],[9.3,2.0],[7.45,3.34],
      [5.05,4.55],[3.4,5.5],[2.1,8.6]
    ],.48,.62,false)
  },
  {
    id:'race-west',
    title:'West Garden Dash',
    detail:'Tight sweeping loop past Bloom and the West Gardens.',
    kind:'land',
    unit:'time',
    lower:true,
    par:{gold:26,silver:36,bronze:50},
    reward:100,
    vehicle:'quad',
    gates:makeGates([
      [-5.8,11.2],[-7.8,11.0],[-10.0,9.5],[-13.9,7.9],[-14.3,4.8],
      [-13.2,0.8],[-11.6,0.5],[-8.6,1.9],[-6.9,3.7],[-5.9,6.4],
      [-7.4,8.7]
    ],.48,.62,false)
  },
  {
    id:'slalom',
    title:'Bay Water Slalom',
    detail:'Carve through eight glowing buoy gates off Sunrise Pier.',
    kind:'sea',
    unit:'time',
    lower:true,
    par:{gold:24,silver:34,bronze:48},
    reward:150,
    vehicle:'ski',
    gates:makeGates([
      [3.6,17.5],[7.0,18.6],[10.8,17.8],[14.5,16.0],
      [18.0,13.5],[21.0,10.0],[22.6,6.2],[23.2,2.2]
    ],.72,.88,true)
  }
];

function medalForTime(course,time){
  if(time<=course.par.gold)return 'gold';
  if(time<=course.par.silver)return 'silver';
  if(time<=course.par.bronze)return 'bronze';
  return null;
}

const medalBonus={gold:1.5,silver:1.2,bronze:1};

export function createRaces(world){
  const records=new Map();   // courseId -> {best, medal, ghost:[[t,x,z,h],...]}
  let stuntBest=0,stuntCount=0,stuntChain=0,stuntTimer=0;
  let active=null;           // {course, index, time, run, sampleAt}
  let rampMeshes=[],buoyMeshes=[],archMesh=null,shown=false;
  const gates=new Gates(world);
  const ghost=new Ghost(world);
  const offStunt=world.on('stunt',e=>{
    if(!world.enabled)return;
    const score=Number(e?.score)||0;
    if(score<=0)return;
    stuntCount++;
    stuntChain=stuntTimer>0?stuntChain+1:1;
    stuntTimer=6;
    if(score>stuntBest){
      stuntBest=score;
      world.emit('game',{id:'stunts',title:'Island Stunts',state:'best',score,best:stuntBest,reward:0});
      world.save();
    }
  });

  // Expose stunt ramps in world coordinates for vehicles.js physics.
  const worldRamps=rampDefs.map(r=>({
    ...r,
    length:rampSize.length*metre,
    width:rampSize.width*metre,
    height:rampSize.height*metre
  }));

  function ensureMeshes(){
    if(rampMeshes.length)return;
    for(const r of worldRamps){
      const m=prop(world,'ramp');
      const y=world.field?.floor?.(r.x,r.z)??0;
      m.position.set(r.x,y,r.z);
      m.rotation.y=r.heading;
      world.parent?.add(m);
      rampMeshes.push(m);
    }
    // Start/finish arch for the Grand Loop.
    const start=courses[0].gates[0];
    const archGroup=scenery(world,[{id:'arch',x:start.x,z:start.z,angle:start.yaw}]);
    archMesh=archGroup;
    // Water slalom buoy pairs.
    const slalom=courses.find(c=>c.id==='slalom');
    for(const g of slalom.gates){
      if(!water(g.x,g.z,.25))continue;
      const sx=cos(g.yaw)*g.half,sz=-sin(g.yaw)*g.half;
      for(const side of [-1,1]){
        const bx=g.x+side*sx,bz=g.z+side*sz;
        const m=prop(world,'buoy');
        m.position.set(bx,0,bz);
        m.userData={x:bx,z:bz};
        world.parent?.add(m);
        buoyMeshes.push(m);
      }
    }
  }
  function setVisible(on){
    shown=!!on;
    if(on)ensureMeshes();
    for(const m of rampMeshes)m.visible=shown;
    for(const m of buoyMeshes)m.visible=shown;
    if(archMesh)archMesh.visible=shown;
    if(!shown){gates.hide();ghost.hide()}
  }
  function start(id){
    const course=courses.find(c=>c.id===id);
    if(!course)return false;
    const first=course.gates[0];
    const j=world.journey;
    const veh=world.byId.vehicles;
    // Move the visitor near the start gate (on water for slalom, on land otherwise).
    if(course.kind==='sea'){
      const v=veh?.nearest?.(first.x,first.z,6,o=>o.spec?.sea)??veh?.spawn?.('ski',first.x,first.z,first.yaw,{owned:true});
      if(v&&veh?.mount&&j.mode!=='ride'){
        v.place?.(first.x,first.z,first.yaw);
        j.reset({x:first.x,z:first.z,yaw:first.yaw});
        veh.mount(v);
      }else{
        j.x=first.x;j.z=first.z;j.yaw=j.heading=first.yaw;
      }
    }else if(j.mode==='ride'&&veh?.current){
      veh.current.place?.(first.x,first.z,first.yaw);
      j.x=first.x;j.z=first.z;j.heading=j.yaw=first.yaw;
    }else{
      j.reset({x:first.x,z:first.z,yaw:first.yaw});
      const ride=veh?.nearest?.(first.x,first.z,2.5,o=>!o.spec?.sea&&!o.rider);
      if(ride&&veh?.mount)veh.mount(ride);
    }
    active={course,index:0,time:0,run:[],sampleAt:0};
    gates.show(course.gates,0,course.kind==='sea'?0x5fe0ff:hues.game,course.kind==='sea');
    world.emit('game',{id:course.id,title:course.title,state:'started'});
    world.toast(`${course.title} — pass all ${course.gates.length} gates!`);
    return true;
  }
  function stop(cancelled=true){
    if(!active)return false;
    const {course}=active;
    active=null;
    gates.hide();ghost.hide();
    if(cancelled)world.emit('game',{id:course.id,title:course.title,state:'cancelled'});
    return true;
  }
  function finish(){
    const {course,time,run}=active;
    const rounded=Math.round(time*100)/100;
    const medal=medalForTime(course,rounded);
    const prev=records.get(course.id);
    const isBest=!prev||rounded<prev.best;
    const reward=Math.round(course.reward*(medal?medalBonus[medal]:0.5));
    records.set(course.id,{
      best:isBest?rounded:prev.best,
      medal:isBest&&medal?medal:prev?.medal??medal,
      ghost:isBest?run.slice(0,240):prev?.ghost??[]
    });
    active=null;
    gates.hide();ghost.hide();
    world.pay(reward,course.title);
    world.emit('game',{
      id:course.id,title:course.title,state:'finished',
      score:rounded,best:records.get(course.id).best,
      medal,reward,unit:'time',lower:true
    });
    world.toast(`${course.title}: ${rounded.toFixed(2)}s${medal?' ('+medal+')':''} +${reward}`);
    world.save();
  }
  function updateGhost(t){
    const rec=records.get(active.course.id);
    const track=rec?.ghost;
    if(!track||track.length<2){ghost.hide();return}
    let i=0;
    while(i<track.length-2&&track[i+1][0]<t)i++;
    const a=track[i],b=track[i+1];
    const span=Math.max(.001,b[0]-a[0]),f=clamp((t-a[0])/span);
    const x=a[1]+(b[1]-a[1])*f,z=a[2]+(b[2]-a[2])*f;
    const h=a[3]+(b[3]-a[3])*f;
    const y=active.course.kind==='sea'?seaHeight(x,z,world.U.t.value):world.field?.floor?.(x,z)??0;
    ghost.show(x,y,z,h);
  }
  function update(dt,j){
    if(stuntTimer>0)stuntTimer=Math.max(0,stuntTimer-dt);
    else stuntChain=0;
    // Gently bob slalom buoys on the waves.
    const t=world.U?.t?.value??world.time;
    for(const m of buoyMeshes)m.position.y=seaHeight(m.userData.x,m.userData.z,t);
    if(!active)return;
    active.time+=dt;
    active.sampleAt+=dt;
    if(active.sampleAt>=.25){
      active.sampleAt=0;
      active.run.push([Math.round(active.time*100)/100,Math.round(j.x*100)/100,Math.round(j.z*100)/100,Math.round(j.heading*100)/100]);
    }
    const g=active.course.gates[active.index];
    const d=hypot(j.x-g.x,j.z-g.z);
    if(d<=g.radius){
      active.index++;
      world.emit('checkpoint',{id:active.course.id,index:active.index,total:active.course.gates.length,x:g.x,z:g.z});
      if(active.index>=active.course.gates.length){finish();return}
      gates.show(active.course.gates,active.index,active.course.kind==='sea'?0x5fe0ff:hues.game,active.course.kind==='sea');
    }
    updateGhost(active.time);
  }
  function currentState(){
    if(!active)return null;
    const {course,index,time}=active,g=course.gates[index];
    return {
      id:course.id,title:course.title,
      objective:`Gate ${index+1} of ${course.gates.length}`,
      prompt:course.kind==='sea'?'Steer between the glowing buoys':'Pass through the glowing gates',
      timer:time,total:course.gates.length,progress:index,
      score:null,target:g?{x:g.x,z:g.z}:null,state:'playing'
    };
  }
  function list(){
    const out=courses.map(c=>{
      const r=records.get(c.id);
      return {
        id:c.id,title:c.title,detail:c.detail,
        x:c.gates[0].x,z:c.gates[0].z,
        best:r?.best??0,medal:r?.medal??null,
        unit:'time',lower:true,reward:c.reward,remote:true
      };
    });
    out.push({
      id:'stunts',title:'Island Stunts',
      detail:'Hit the six plywood ramps around the island for air, spins and bonus cash.',
      x:worldRamps[0].x,z:worldRamps[0].z,
      best:stuntBest,medal:stuntBest>=500?'gold':stuntBest>=250?'silver':stuntBest>=100?'bronze':null,
      unit:'pts',lower:false,reward:75,remote:false
    });
    return out;
  }
  function offer(j){
    if(active)return null;
    let best=null,dist=.95;
    for(const c of courses){
      const g=c.gates[0];
      const d=hypot(j.x-g.x,j.z-g.z);
      const limit=c.kind==='sea'?1.35:.95;
      if(d<limit&&d<dist){dist=d;best=c}
    }
    if(!best)return null;
    return {
      label:`Start ${best.title}`,
      distance:dist,
      priority:.15,
      use:()=>start(best.id)
    };
  }
  function blips(){
    const out=courses.map(c=>({
      x:c.gates[0].x,z:c.gates[0].z,
      color:c.kind==='sea'?'#5fe0ff':'#c9a6ff',
      size:1.0,label:c.title,layer:'games'
    }));
    for(const r of worldRamps)out.push({x:r.x,z:r.z,color:'#ffd27a',size:.55,label:r.name,layer:'games'});
    return out;
  }
  return {
    get active(){return active},
    get current(){return currentState()},
    get ramps(){return worldRamps},
    get stuntBest(){return stuntBest},
    get stuntCount(){return stuntCount},
    get stuntChain(){return stuntChain},
    get busy(){return !!active},
    enter(){
      world.ramps=worldRamps;
      setVisible(true);
    },
    leave(){
      stop(false);
      world.ramps=[];
      setVisible(false);
    },
    dispose(){offStunt()},
    start,stop,update,list,offer,blips,
    save(){
      const rec={};
      for(const [id,r] of records)rec[id]={best:r.best,medal:r.medal,ghost:r.ghost};
      if(!Object.keys(rec).length&&!stuntBest&&!stuntCount)return undefined;
      return {records:rec,stuntBest,stuntCount};
    },
    load(data){
      if(!data||typeof data!=='object')return;
      if(data.records&&typeof data.records==='object'){
        for(const c of courses){
          const r=data.records[c.id];
          if(r&&Number.isFinite(r.best)&&r.best>0){
            const ghost=Array.isArray(r.ghost)?r.ghost.filter(p=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)).slice(0,240):[];
            records.set(c.id,{best:r.best,medal:typeof r.medal==='string'?r.medal:medalForTime(c,r.best),ghost});
          }
        }
      }
      if(Number.isFinite(data.stuntBest)&&data.stuntBest>=0)stuntBest=Math.round(data.stuntBest);
      if(Number.isFinite(data.stuntCount)&&data.stuntCount>=0)stuntCount=Math.round(data.stuntCount);
    }
  };
}
