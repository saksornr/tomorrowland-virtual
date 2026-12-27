// Carnival mini-games and Dance-Off around the Grand Promenade.
// Uses props from props.js, signs from game-prints.js, and Dance from game-dance.js.
import {PI,sin,cos,clamp,mix} from './model.js';
import {throwingLine,canImpact,galleryLine,jetTime} from './game-throws.js';
import {prop,metre} from './props.js';
import {prints} from './game-prints.js';
import {Dance} from './game-dance.js';
import {paceFactor} from './island-pace.js';
import {prizes} from './island-economy.js';
import {decoy,obstacle} from './job-rules.js';
import {fairground} from './routes.js';

const {hypot,abs,round,max}=Math;

export const stalls=[
  {
    id:'hoops',title:'Hoops',sign:0,...fairground.hoops,
    detail:'Thirty seconds on the clock. Shoot in the gold zone to sink baskets.',
    unit:'pts',lower:false,par:{bronze:6,silver:12,gold:18},reward:20
  },
  {
    id:'cans',title:'Knock Em Down',sign:1,...fairground.cans,
    detail:'Three throws, one shelf of six cans. Time your release.',
    unit:'cans',lower:false,par:{bronze:3,silver:5,gold:6},reward:6
  },
  {
    id:'bell',title:'Ring The Bell',sign:2,...fairground.bell,
    detail:'Three swings of the mallet. Strike near the peak to ring the brass bell.',
    unit:'pts',lower:false,par:{bronze:60,silver:80,gold:95},reward:5
  },
  {
    id:'ducks',title:'Duck Shoot',sign:3,...fairground.ducks,
    detail:'Water guns only! Splash moving ducks and golden stars in 30 seconds.',
    unit:'hits',lower:false,par:{bronze:6,silver:10,gold:15},reward:20
  },
  {
    id:'danceoff',title:'Dance-Off',sign:4,...fairground.danceoff,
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
  const stands={};
  let props=[],signMesh=null,shown=false;
  let canMeshes=[],puckMesh=null,duckMeshes=[],duckDecoys=[];
  const offSoak=world.on('soak',e=>{
    if(!active||active.def.id!=='ducks'||e.weapon==='gallery')return;
    const hitDuck=duckDecoys.findIndex(d=>d===e.target);
    if(hitDuck>=0){scoreDuck(hitDuck);return}
    // A splash between two targets counts for the closest upright one.
    // Water hitting a passer-by outside the booth does not score.
    if(e.target!=null||!Number.isFinite(e.x)||!Number.isFinite(e.z))return;
    let best=-1,distance=.105;
    for(const [i,m] of duckMeshes.entries()){
      const d=hypot(e.x-m.position.x,e.z-m.position.z);
      if(m.userData.down<=0&&d<distance){best=i;distance=d}
    }
    if(best>=0)scoreDuck(best);
  });

  function ensureMeshes(){
    if(props.length)return;
    const signList=[];
    for(const s of stalls){
      const y=world.field?.floor?.(s.x,s.z)??0;
      // All dimensions inside the stand are in metres.
      const put=(id,x=0,yUp=0,z=0)=>{
        const m=prop(world,id);
        const cx=cos(s.angle)*x+sin(s.angle)*z;
        const cz=-sin(s.angle)*x+cos(s.angle)*z;
        m.position.set(s.x+cx*metre,y+yUp*metre,s.z+cz*metre);
        m.rotation.y=s.angle;
        m.userData.cameraObstacle=true;
        world.parent?.add(m);
        props.push(m);
        return m;
      };
      if(s.id==='hoops'){
        stands.hoops=put('hoop');
        signList.push({kind:'sign',i:s.sign,x:s.x,y,z:s.z,angle:s.angle,w:1.5,h:.38,up:4.02,out:.05});
      }else if(s.id==='cans'){
        stands.cans=put('booth');
        put('shelf',0,.08,-.35);
        // Pyramid of six cans (3-2-1).
        const offsets=[[0,2],[-.5,1],[.5,1],[-1,0],[1,0],[0,0]];
        canMeshes=offsets.map(([col,row])=>{
          const m=put('can',col*.15,1.009+row*.196,-.35);
          Object.assign(m.userData,{baseX:m.position.x,baseY:m.position.y,knocked:false});
          return m;
        });
        signList.push({kind:'sign',i:s.sign,x:s.x,y,z:s.z,angle:s.angle,w:2.2,h:.55,up:3.0,out:.85});
      }else if(s.id==='bell'){
        stands.bell=put('striker');
        puckMesh=put('puck',0,.4,-.192);
        puckMesh.userData.baseY=puckMesh.position.y;
        signList.push({kind:'sign',i:s.sign,x:s.x,y,z:s.z,angle:s.angle,w:1.8,h:.45,up:6.95,out:.1});
      }else if(s.id==='ducks'){
        stands.ducks=put('booth');
        duckMeshes=Array.from({length:6},(_,i)=>{
          const m=put(i%3===2?'star':'duck',0,1.222,0);
          m.scale.setScalar(.82);
          Object.assign(m.userData,{baseY:m.position.y,down:0});
          return m;
        });
        aimGallery(s,0,0);
        signList.push({kind:'sign',i:s.sign,x:s.x,y,z:s.z,angle:s.angle,w:2.2,h:.55,up:3.0,out:.85});
      }else if(s.id==='danceoff'){
        put('floor',0,-.097);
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
    for(const m of duckMeshes)m.userData.down=0;
    aimGallery(stalls.find(s=>s.id==='ducks'),0,0);
  }
  // Work down from the top so no can hangs in the air. Each one
  // tips onto its own patch of the shelf before the next throw.
  const land=[.823,-.82,.565,-.536,.313,-.29];
  function resetCans(){
    for(const m of canMeshes){
      const d=m.userData;
      d.knocked=false;
      m.position.set(d.baseX,d.baseY,m.position.z);
      m.rotation.z=0;
    }
  }
  function topple(dt){
    for(const [i,m] of canMeshes.entries()){
      const d=m.userData;
      if(!d.knocked||d.age>=.55||(d.age+=dt)<0)continue;
      const t=clamp(d.age/.36),u=1-(1-t)**2,side=land[i]<0?-1:1;
      const angle=-side*PI/2*u;
      const x=mix(d.baseX,stands.cans.position.x+land[i]*metre,u);
      const floor=stands.cans.position.y+(1.01+.061)*metre;
      const bounce=.005*sin(PI*clamp((d.age-.36)/.19));
      const y=mix(d.baseY+.1*metre,floor,t*t)+.028*t*(1-t)+bounce;
      m.rotation.z=angle;
      m.position.x=x+.1*metre*sin(angle);
      m.position.y=y-.1*metre*cos(angle);
    }
  }
  // Tin ducks slide together on a track, then pivot at the pin when
  // hit. A submerged target leaves the water-jet collision set.
  const duckX=(i,phase)=>((i-2.5)*.438+.128*sin(phase*2.32))*metre;
  function aimGallery(def,phase,dt){
    for(const [i,m] of duckMeshes.entries()){
      const d=m.userData,waiting=d.down>2;
      d.down=max(0,d.down-dt);
      const a=1.55*clamp(Math.min((2-d.down)/.105,d.down/.21));
      const x=duckX(i,phase);
      const z=(-.55+.246*sin(a))*metre;
      m.position.set(def.x+cos(def.angle)*x+sin(def.angle)*z,
        d.baseY+.246*metre*(cos(a)-1),def.z-sin(def.angle)*x+cos(def.angle)*z);
      m.rotation.set(a,def.angle,0,'YXZ');
      if(waiting&&d.down<=2)splash(i);
      const p=duckDecoys[i];
      if(p){
        p.place(m.position.x,m.position.z);
        p.lift=m.position.y-p.y;
        p.visible=d.down===0;
      }
    }
  }
  function splash(i){
    const {x,y,z}=duckMeshes[i].position;
    world.emit('soak',{x,y:y+.017,z,weapon:'gallery',amount:i%3===2?2:1});
    world.byId.particles?.burst({kind:'splash',x,y:y+.016,z,vx:-.08,vy:.132,count:7,spread:.14,color:[.62,.86,.96]});
  }
  function scoreDuck(i,loan=false){
    if(!active||active.def.id!=='ducks')return;
    const m=duckMeshes[i];
    if(!m||m.userData.down>0)return;
    const bonus=i%3===2?2:1;
    active.score+=bonus;
    active.word=bonus===2?'Gold star! +2':'Duck! +1';
    duckDecoys[i].visible=false;
    if(loan&&play?.spray){
      m.userData.down=2+jetTime;
      play.shoot(duckX(i,active.phase+jetTime),m.userData.baseY+.016);
    }else{
      m.userData.down=2;
      splash(i);
    }
  }
  // Frame the targets from the throwing line. Heading and steering
  // stay with the player, who can take back the ordinary view at once.
  let shot=null,play=null,linger=0;
  const settle=paceFactor(world);
  const hasWater=()=>world.byId.soakers?.current?.level>0;
  function checkLoan(){
    if(hasWater()){
      play?.reset();play=null;
    }else play??=galleryLine(world,shot.def,stands.ducks);
  }
  function view(pose,aspect){
    if(!shot?.framed)return;
    if(world.journey.first){
      if(shot.def.id==='bell')pose.fov=96;
      if(shot.def.id==='danceoff')pose.fov=Math.min(102,max(pose.fov,2*Math.atan2(.217,.396*aspect)*180/PI));
      return;
    }
    const s=shot.def;
    const bell=s.id==='bell',hoop=s.id==='hoops',dance=s.id==='danceoff';
    const across=bell?.531:dance?.329:hoop?.197:.155;
    const d=bell?.92:dance?.715:hoop?.838:.738;
    pose.x=s.x+sin(s.angle)*d+cos(s.angle)*across;
    pose.z=s.z+cos(s.angle)*d-sin(s.angle)*across;
    pose.y=shot.lane.y+(bell?.266:dance?.258:hoop?.218:.234);
    pose.yaw=s.angle+Math.atan2(across+(bell?.041:.068),d+(dance?.29:0));
    // Leave space above the brass bell for the timing meter on a phone.
    // Blend through square windows as the player rotates the screen.
    const portrait=clamp((1-aspect)*3);
    pose.tilt=bell?-.268:dance?-.023:hoop?-.179:-.04;
    const fov=bell?64+13*portrait:dance?40:hoop?47:43;
    pose.fov=Math.min(91,max(fov,2*Math.atan2(dance?.342:.312,(d+(dance?.29:0))*aspect)*180/PI));
  }
  function clearLine(){
    const j=world.journey;
    if(shot?.first&&j.first&&j.pitch===shot.pitch)j.pitch=-.036;
    shot=null;linger=0;settle();
    play?.reset();play=null;
  }
  function animate(dt,j){
    if(!shot)return;
    if(shot.def.id==='cans')topple(dt);
    // Give the approach key or stick a moment to come up. Stepping off
    // the line releases the controls. A filled water toy can aim freely
    // around the gallery, while borrowed equipment stays at the booth.
    if(shot.grace>0&&(shot.grace-=dt)<=0)settle();
    const moving=shot.def.id==='ducks'&&hasWater();
    const d=hypot(j.x-shot.x,j.z-shot.z);
    const away=!j.walking||j.air||d>.035||world.player.down;
    if(active&&(moving?d>1.1||!j.walking:away)){
      const title=shot.def.title;
      stop();world.toast('Left '+title);return;
    }
    if(away||abs(j.yaw-shot.def.angle)>.006||abs(j.pitch-shot.pitch)>.006||
        world.lens.aim>.01||j.zoom!==1||j.first!==shot.first)shot.framed=false;
    if(!active&&((linger-=dt)<=0||!shot.framed||world.conversation.step)){
      if(shot.def.id==='cans')topple(2);
      clearLine();return;
    }
    if(active&&shot.def.id==='ducks')checkLoan();
    play?.update(dt);
  }
  function start(id){
    const def=stalls.find(s=>s.id===id);
    if(!def)return false;
    stop(false);
    const j=world.journey;
    const fx=def.x+sin(def.angle)*def.line,fz=def.z+cos(def.angle)*def.line;
    if(j.walking&&world.field?.valid?.(fx,fz)&&j.reset({x:fx,z:fz,yaw:def.angle})){
      const lane={x:def.x-sin(def.angle)*.15,z:def.z-cos(def.angle)*.15,
        y:world.field.floor(def.x,def.z),width:def.width};
      if(j.first)j.pitch=def.id==='bell'?-1.11:def.id==='hoops'?-.283:def.id==='danceoff'?-.114:.058;
      const grace=id==='danceoff'||id==='ducks'&&hasWater()?0:.3;
      if(grace)settle(0);
      shot={def,x:j.x,z:j.z,pitch:j.pitch,first:j.first,lane,framed:true,grace};
      if(id==='ducks')checkLoan();
      else if(stands[id])play=throwingLine(world,def,stands[id],puckMesh);
    }
    if(def.id==='hoops'){
      active={def,score:0,timer:30,shots:0,streak:0,meter:0,dir:1,word:'Aim for gold'};
    }else if(def.id==='cans'){
      resetCans();
      active={def,score:0,tries:3,meter:0,dir:1,word:'3 throws · Aim for gold'};
    }else if(def.id==='bell'){
      if(puckMesh)puckMesh.position.y=puckMesh.userData.baseY;
      active={def,score:0,tries:3,meter:0,dir:1,word:'3 swings · Aim for gold'};
    }else if(def.id==='ducks'){
      clearDecoys();
      for(const m of duckMeshes){
        m.userData.down=0;
        duckDecoys.push(decoy(world,m.position.x,m.position.z,{height:.042}));
      }
      aimGallery(def,0,0);
      active={def,score:0,timer:30,phase:0,word:'Stars count double'};
    }else if(def.id==='danceoff'){
      const y=world.field?.floor?.(def.x,def.z)??0;
      const px=def.x-sin(def.angle)*2.25*metre,pz=def.z-cos(def.angle)*2.25*metre;
      const dance=new Dance(world,{beats:24,level:1,panel:{x:px,y:y+.22,z:pz,angle:def.angle}});
      active={def,score:0,dance,word:'Follow the arrows'};
    }
    play?.update(0);
    world.emit('game',{id:def.id,title:def.title,state:'started'});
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
    active=null;settle();
    if(play&&shot&&def.id!=='ducks'){
      play.finish();
      linger=def.id==='bell'?1.27:def.id==='cans'?1.18:1.45;
    }else{
      if(def.id==='cans')topple(2);
      clearLine();
    }
    world.pay(reward,def.title);
    world.emit('game',{
      id:def.id,title:def.title,state:'finished',
      score,best:records.get(def.id).best,improved:isBest&&score>0,medal,reward
    });
    world.save();
  }
  function stop(cancelled=true){
    if(shot?.def.id==='cans')resetCans();
    clearLine();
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
      play?.shoot(acc);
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
      play?.shoot(acc,knock?canMeshes[active.score]?.position:null);
      for(const m of canMeshes){
        if(!m.userData.knocked&&knockedNow<knock){
          m.userData.knocked=true;
          m.userData.age=-canImpact-.025*knockedNow++;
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
      play?.shoot(power/100);
      active.score=max(active.score,power);
      active.tries--;
      active.word=power>=95?'CLANG! Bell rung!':`Hit ${power}% (${active.tries} swings left)`;
      if(power>=95)world.emit('bell',{x:def.x,z:def.z,count:2});
      if(active.tries<=0||power>=95)finish();
      return true;
    }
    if(def.id==='ducks'){
      // The booth gun tracks the nearest upright target in the direction
      // the player is looking. Turning towards a star can earn a double.
      const j=world.journey,aim=clamp(Math.tan(def.angle-j.yaw),-.43,.43)*def.line;
      let idx=-1,best=Infinity;
      for(const [i,m] of duckMeshes.entries()){
        const error=abs(aim-duckX(i,active.phase));
        if(!m.userData.down&&error<best){best=error;idx=i}
      }
      if(idx>=0)scoreDuck(idx,true);
      return true;
    }
    return false;
  }
  function command(name,down){
    if(!active)return false;
    if(active.def.id==='danceoff')return active.dance.command(name,down);
    if(active.def.id==='ducks'&&hasWater())return false;
    if(name==='attack'&&down)return triggerAttack();
    return false;
  }
  function update(dt,j){
    animate(dt,j);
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
      return;
    }
    if(def.id==='ducks'){
      active.phase+=dt;
      active.timer-=dt;
      aimGallery(def,active.phase,dt);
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
    if(active){
      const round=active;
      return {label:'Leave game',distance:0,priority:4,use:()=>round===active&&stop()};
    }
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
      use:()=>world.enabled&&j.walking&&!obstacle(world)&&start(best.id)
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
    view,
    spray(view){play?.spray?.(view)},
    curl(v){play?.curl(v)},
    pose(matrices){play?.pose(matrices)},
    get handsBusy(){return !!play},
    get lane(){return shot&&hypot(shot.x-world.journey.x,shot.z-world.journey.z)<.23?shot.lane:null},
    get active(){return active},
    get current(){return currentState()},
    get busy(){return !!active||linger>0},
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
