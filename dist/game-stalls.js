// Carnival mini-games and Dance-Off around the Grand Promenade.
// Uses props from props.js, signs from game-prints.js, and Dance from game-dance.js.
import {PI,sin,cos,clamp} from './model.js';
import {prop,metre} from './props.js';
import {prints} from './game-prints.js';
import {Dance} from './game-dance.js';
import {prizes} from './island-economy.js';
import {decoy,obstacle} from './job-rules.js';

const {hypot,abs,round,max}=Math;

export const stalls=[
  {
    id:'hoops',title:'Hoops',sign:0,x:-3.8,z:5.2,angle:PI/2,
    detail:'Thirty seconds on the clock. Shoot in the gold zone to sink baskets.',
    unit:'pts',lower:false,par:{bronze:6,silver:12,gold:18},reward:20
  },
  {
    id:'cans',title:'Knock Em Down',sign:1,x:5.6,z:2.0,angle:0,
    detail:'Three throws, one shelf of six cans. Time your release.',
    unit:'cans',lower:false,par:{bronze:3,silver:5,gold:6},reward:6
  },
  {
    id:'bell',title:'Ring The Bell',sign:2,x:7.2,z:2.0,angle:0,
    detail:'Three swings of the mallet. Strike near the peak to ring the brass bell.',
    unit:'pts',lower:false,par:{bronze:60,silver:80,gold:95},reward:5
  },
  {
    id:'ducks',title:'Duck Shoot',sign:3,x:3.8,z:5.2,angle:-PI/2,
    detail:'Water guns only! Splash moving ducks and golden stars in 30 seconds.',
    unit:'hits',lower:false,par:{bronze:6,silver:10,gold:15},reward:20
  },
  {
    id:'danceoff',title:'Dance-Off',sign:4,x:3.6,z:2.2,angle:-PI/2,
    detail:'Follow the arrows on the LED board and keep the combo alive.',
    unit:'pts',lower:false,par:{bronze:600,silver:1200,gold:1800},reward:10
  }
];

function medalForScore(def,score){
  if(score>=def.par.gold)return 'gold';
  if(score>=def.par.silver)return 'silver';
  if(score>=def.par.bronze)return 'bronze';
  return null;
}

export function createStalls(world){
  const rapid=prizes(world,10,42);
  const records=new Map(); // id -> {best, medal}
  let active=null;
  let props=[],signMesh=null,shown=false;
  let canMeshes=[],puckMesh=null,duckMeshes=[],duckDecoys=[];
  const offSoak=world.on('soak',e=>{
    if(!active||active.def.id!=='ducks'||e.weapon==='gallery')return;
    const hitDuck=duckDecoys.findIndex(d=>d===e.target);
    if(hitDuck>=0){scoreDuck(hitDuck);return}
    if(hypot((e.x??0)-active.def.x,(e.z??0)-active.def.z)<.8){
      const standing=duckMeshes.findIndex(m=>m.userData.down<=0);
      if(standing>=0)scoreDuck(standing);
    }
  });

  function ensureMeshes(){
    if(props.length)return;
    const signList=[];
    for(const s of stalls){
      const y=world.field?.floor?.(s.x,s.z)??0;
      const put=(id,dx=0,dz=0,dy=0,rot=0)=>{
        const m=prop(world,id);
        const cx=cos(s.angle)*dx+sin(s.angle)*dz;
        const cz=-sin(s.angle)*dx+cos(s.angle)*dz;
        m.position.set(s.x+cx,y+dy,s.z+cz);
        m.rotation.y=s.angle+rot;
        world.parent?.add(m);
        props.push(m);
        return m;
      };
      if(s.id==='hoops'){
        put('hoop',0,0,0,0);
        signList.push({kind:'sign',i:s.sign,x:s.x,y,z:s.z,angle:s.angle,w:1.5,h:.38,up:4.02,out:.05});
      }else if(s.id==='cans'){
        put('booth',0,0,0,0);
        put('shelf',0,-.35,.06,0);
        // Pyramid of six cans (3-2-1).
        const offsets=[[-.22,.99],[0,.99],[.22,.99],[-.11,1.19],[.11,1.19],[0,1.39]];
        canMeshes=offsets.map(([ox,oy])=>{
          const m=put('can',ox,-.35,oy*metre,0);
          m.userData={baseY:y+oy*metre,knocked:false};
          return m;
        });
        signList.push({kind:'sign',i:s.sign,x:s.x,y,z:s.z,angle:s.angle,w:2.2,h:.55,up:3.0,out:.85});
      }else if(s.id==='bell'){
        put('striker',0,0,0,0);
        puckMesh=put('puck',0,-.24,.4*metre,0);
        puckMesh.userData={baseY:y+.4*metre};
        signList.push({kind:'sign',i:s.sign,x:s.x,y,z:s.z,angle:s.angle,w:1.8,h:.45,up:6.95,out:.1});
      }else if(s.id==='ducks'){
        put('booth',0,0,0,0);
        duckMeshes=[0,1,2,3,4,5].map(i=>{
          const m=put(i%3===2?'star':'duck',(-.9+i*.36),-.32,1.25*metre,0);
          m.userData={index:i,baseY:y+1.25*metre,down:0};
          return m;
        });
        signList.push({kind:'sign',i:s.sign,x:s.x,y,z:s.z,angle:s.angle,w:2.2,h:.55,up:3.0,out:.85});
      }else if(s.id==='danceoff'){
        put('floor',0,0,0,0);
        signList.push({kind:'sign',i:s.sign,x:s.x,y,z:s.z,angle:s.angle,w:2.6,h:.65,up:3.55,out:-2.25});
      }
    }
    signMesh=prints(world,signList,false);
    if(signMesh)world.parent?.add(signMesh);
  }
  function setVisible(on){
    shown=!!on;
    if(on)ensureMeshes();
    for(const m of props)m.visible=shown;
    if(signMesh)signMesh.visible=shown;
  }
  function clearDecoys(){
    for(const d of duckDecoys)world.puppets?.remove?.(d);
    duckDecoys=[];
  }
  function resetCans(){
    for(const m of canMeshes){
      m.userData.knocked=false;
      m.position.y=m.userData.baseY;
      m.rotation.x=0;m.rotation.z=0;
    }
  }
  function scoreDuck(i){
    if(!active||active.def.id!=='ducks')return;
    const m=duckMeshes[i];
    if(m&&m.userData.down>0)return;
    const bonus=i%3===2?2:1;
    active.score+=bonus;
    if(m){m.userData.down=2.0;m.rotation.x=PI/2}
    world.emit('soak',{x:active.def.x,y:(world.field?.floor?.(active.def.x,active.def.z)??0)+.15,z:active.def.z,weapon:'gallery',amount:bonus});
  }
  function start(id,movePlayer=true){
    const def=stalls.find(s=>s.id===id);
    if(!def)return false;
    stop(false);
    if(movePlayer){
      const j=world.journey;
      const fx=def.x+sin(def.angle)*.52,fz=def.z+cos(def.angle)*.52;
      if(j.mode==='walk'&&world.field?.valid?.(fx,fz)){
        j.reset({x:fx,z:fz,yaw:def.angle});
        j.heading=j.yaw=def.angle;
      }
    }
    if(def.id==='hoops'){
      active={def,score:0,timer:30,shots:0,streak:0,meter:0,dir:1,word:'Shoot in the gold zone'};
    }else if(def.id==='cans'){
      resetCans();
      active={def,score:0,tries:3,meter:0,dir:1,word:'3 throws · Aim for gold'};
    }else if(def.id==='bell'){
      if(puckMesh)puckMesh.position.y=puckMesh.userData.baseY;
      active={def,score:0,tries:3,meter:0,dir:1,puck:0,word:'Swing 1 of 3 — strike at peak!'};
    }else if(def.id==='ducks'){
      clearDecoys();
      const y=world.field?.floor?.(def.x,def.z)??0;
      for(const m of duckMeshes){
        m.userData.down=0;m.rotation.x=0;
        const d=decoy(world,m.position.x,m.position.z,{y:y+.14,height:.18});
        duckDecoys.push(d);
      }
      active={def,score:0,timer:30,phase:0,word:'Splash the ducks'};
    }else if(def.id==='danceoff'){
      const y=world.field?.floor?.(def.x,def.z)??0;
      const px=def.x-sin(def.angle)*2.25*metre,pz=def.z-cos(def.angle)*2.25*metre;
      const dance=new Dance(world,{beats:24,level:1,panel:{x:px,y:y+.22,z:pz,angle:def.angle}});
      active={def,score:0,dance,word:'Follow the arrows'};
    }
    world.emit('game',{id:def.id,title:def.title,state:'started'});
    world.toast(`${def.title} — ${active.word}`);
    return true;
  }
  function finish(){
    if(!active)return;
    const {def}=active;
    const score=def.id==='danceoff'?active.dance.score:active.score;
    const medal=medalForScore(def,score);
    const prev=records.get(def.id);
    const isBest=!prev||score>prev.best;
    const base=round(def.reward*(medal==='gold'?1.5:medal==='silver'?1.2:medal==='bronze'?1:0));
    const quick=def.id==='bell'||def.id==='cans';
    const reward=quick?rapid.take(base):base;
    if(def.id==='danceoff')active.dance.close();
    if(def.id==='ducks')clearDecoys();
    records.set(def.id,{best:isBest?score:prev.best,medal:isBest&&medal?medal:prev?.medal??medal});
    active=null;
    world.pay(reward,def.title);
    world.emit('game',{
      id:def.id,title:def.title,state:'finished',
      score,best:records.get(def.id).best,medal,reward
    });
    const result=reward?'+'+reward:medal?'Prize refills in a moment':'Reach bronze to earn coins';
    world.toast(`${def.title}: ${score} ${def.unit}${medal?' ('+medal+')':''} · ${result}`);
    world.save();
  }
  function stop(cancelled=true){
    if(!active)return false;
    const {def}=active;
    if(def.id==='danceoff')active.dance.close();
    if(def.id==='ducks')clearDecoys();
    active=null;
    if(cancelled)world.emit('game',{id:def.id,title:def.title,state:'cancelled'});
    return true;
  }
  function triggerAttack(){
    if(!active)return false;
    const {def}=active;
    if(def.id==='danceoff')return active.dance.command('attack',true);
    if(def.id==='hoops'){
      // Accuracy peaks at meter === 1.
      const acc=1-abs(active.meter-1);
      active.shots++;
      if(acc>.42){
        active.streak++;
        const pts=acc>.82?3:2;
        active.score+=pts;
        active.word=pts===3?`Swish! +3 (${active.streak} streak)`:'Basket! +2';
      }else{
        active.streak=0;
        active.word='Off the rim! Aim near the peak';
      }
      return true;
    }
    if(def.id==='cans'){
      const acc=1-abs(active.meter-1);
      const knock=acc>.8?3:acc>.48?2:acc>.2?1:0;
      let knockedNow=0;
      for(const m of canMeshes){
        if(!m.userData.knocked&&knockedNow<knock){
          m.userData.knocked=true;m.rotation.x=PI/2;m.position.y-=.02;knockedNow++;
        }
      }
      active.score+=knockedNow;
      active.tries--;
      active.word=knockedNow?`Knocked ${knockedNow}! (${active.tries} left)`:`Missed! (${active.tries} left)`;
      if(active.tries<=0||active.score>=6)finish();
      return true;
    }
    if(def.id==='bell'){
      const power=round(clamp(active.meter)*100);
      active.puck=power/100;
      active.score=max(active.score,power);
      active.tries--;
      active.word=power>=95?'CLANG! Bell rung!':`Hit ${power}% (${active.tries} swings left)`;
      if(power>=95)world.emit('bell',{x:def.x,z:def.z,count:2});
      if(active.tries<=0||power>=95)finish();
      return true;
    }
    if(def.id==='ducks'){
      // Direct water-blaster shot fallback for players without a soaked gun.
      const idx=duckMeshes.findIndex(m=>m.userData.down<=0);
      if(idx>=0)scoreDuck(idx);
      active.word=`Splash! ${active.score} ${active.score===1?'hit':'hits'}`;
      return true;
    }
    return false;
  }
  function command(name,down){
    if(!active)return false;
    if(active.def.id==='danceoff')return active.dance.command(name,down);
    if(active.def.id==='ducks'&&world.byId.soakers?.current?.level>0)return false;
    if(name==='attack'&&down)return triggerAttack();
    return false;
  }
  function update(dt,j){
    if(!active)return;
    const {def}=active;
    if(def.id==='danceoff'){
      active.dance.update(dt,j);
      active.score=active.dance.score;
      active.word=active.dance.prompt;
      if(active.dance.done)finish();
      return;
    }
    if(def.id==='hoops'){
      active.meter+=dt*1.9*active.dir;
      if(active.meter>=1.1){active.meter=1.1;active.dir=-1}
      if(active.meter<=0){active.meter=0;active.dir=1}
      active.timer-=dt;
      if(active.timer<=0)finish();
      return;
    }
    if(def.id==='cans'){
      active.meter+=dt*1.65*active.dir;
      if(active.meter>=1.1){active.meter=1.1;active.dir=-1}
      if(active.meter<=0){active.meter=0;active.dir=1}
      return;
    }
    if(def.id==='bell'){
      active.meter+=dt*1.8*active.dir;
      if(active.meter>=1){active.meter=1;active.dir=-1}
      if(active.meter<=0){active.meter=0;active.dir=1}
      if(puckMesh)puckMesh.position.y=puckMesh.userData.baseY+active.puck*.68;
      return;
    }
    if(def.id==='ducks'){
      active.phase+=dt;
      active.timer-=dt;
      for(let i=0;i<duckMeshes.length;i++){
        const m=duckMeshes[i];
        if(m.userData.down>0){
          m.userData.down-=dt;
          if(m.userData.down<=0)m.rotation.x=0;
        }
        const bob=.008*sin(active.phase*2.5+i);
        m.position.y=m.userData.baseY+bob;
      }
      if(active.timer<=0)finish();
    }
  }
  function currentState(){
    if(!active)return null;
    const {def}=active;
    return {
      id:def.id,title:def.title,
      objective:active.word,
      prompt:active.word,
      timer:active.timer??null,
      meter:active.meter==null?null:clamp(active.meter),
      score:def.id==='danceoff'?active.dance.score:active.score,
      total:def.id==='danceoff'?active.dance.steps.length:def.id==='cans'?6:def.id==='bell'?100:null,
      progress:def.id==='danceoff'?active.dance.beat:def.id==='cans'?active.score:def.id==='bell'?active.score:null,
      target:hypot(world.journey.x-def.x,world.journey.z-def.z)>.92?{x:def.x,z:def.z}:null,
      state:'playing'
    };
  }
  function offer(j){
    if(active)return null;
    let best=null,dist=.92;
    for(const s of stalls){
      const d=hypot(j.x-s.x,j.z-s.z);
      if(d<dist){dist=d;best=s}
    }
    if(!best)return null;
    return {
      label:`Play ${best.title}`,
      distance:dist,
      priority:.18,
      use:()=>world.enabled&&j.walking&&!obstacle(world)&&start(best.id,false)
    };
  }
  const list=()=>stalls.map(s=>{
    const r=records.get(s.id);
    return {
      id:s.id,title:s.title,detail:s.detail,
      x:s.x,z:s.z,best:r?.best??0,medal:r?.medal??null,
      unit:s.unit,lower:false,reward:s.reward,remote:true
    };
  });
  const blips=()=>stalls.map(s=>({x:s.x,z:s.z,color:'#c9a6ff',size:.95,label:s.title,layer:'games'}));
  return {
    get active(){return active},
    get current(){return currentState()},
    get busy(){return !!active},
    enter(){setVisible(true)},
    leave(){stop(false);clearDecoys();setVisible(false)},
    dispose(){offSoak();clearDecoys()},
    start,stop,command,update,list,offer,blips,
    triggerAttack,
    save(){
      const rec={};
      for(const [id,r] of records)rec[id]={best:r.best,medal:r.medal};
      return Object.keys(rec).length?{records:rec,prizes:rapid.save()}:undefined;
    },
    load(data){
      rapid.load(data?.prizes);
      if(!data?.records||typeof data.records!=='object')return;
      for(const s of stalls){
        const r=data.records[s.id];
        if(r&&Number.isFinite(r.best)&&r.best>=0){
          records.set(s.id,{best:round(r.best),medal:typeof r.medal==='string'?r.medal:medalForScore(s,r.best)});
        }
      }
    }
  };
}
