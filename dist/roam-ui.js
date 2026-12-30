import {coast,groveHill,ridge,contour,islets} from './geography.js';
import {stops,paths,plazaPath,ports,shoreIslands} from './routes.js';
import {atGate,leads,playing} from './leads.js';
import {cj,dre,toni} from './cj.js';
import {media} from './media.js';
import {icon} from './icons.js';
import {afloat,directions,routeEdge} from './directions.js';
import {gates,clock} from './coastal.js';
import {journal} from './journal.js';
import {hint as bindings} from './settings.js';
import {sandboxHud,securityCue} from './hud.js';
import {obstacle} from './job-rules.js';

const $=id=>document.getElementById(id);
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const coarse=()=>document.body.dataset.input?document.body.dataset.input==='touch':matchMedia('(pointer:coarse)').matches;
const turn=Math.PI*2;
const titles={stage:'Stage',boat:'Marina',market:'Market',fountain:'Fountain',wheel:'Sky Wheel',beach:'Hammock Beach',light:'Lighthouse'};
const symbols={stage:'lineup',boat:'helm',market:'boot',fountain:'wave',wheel:'rays',beach:'sunset',light:'sun'};
const ink='#ffe1a2';
const set=(node,text)=>{if(node.textContent!==text)node.textContent=text};
function circle(c,x,z,size,color){
  c.fillStyle=color;c.beginPath();c.arc(x,z,size,0,turn);c.fill();
}
function stroke(c,pts,color,w,fill){
  c.beginPath();
  pts.forEach(([x,z],i)=>i?c.lineTo(x,z):c.moveTo(x,z));
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}
  c.lineWidth=w;c.strokeStyle=color;c.stroke();
}
// Draw geography once. The in-game compass then needs only a rigid transform,
// the visitor arrow and the status of the individual destinations.
function chart(){
  const map=document.createElement('canvas');
  map.width=1536;map.height=1280;
  const c=map.getContext('2d');
  c.fillStyle='#092039';c.fillRect(0,0,map.width,map.height);
  c.translate(768,640);c.scale(32,32);
  c.lineJoin=c.lineCap='round';
  const shore=contour(coast,230);
  for(const [w,color] of [[1.83,'#093154'],[.926,'#124565'],[.17,'#9cb2a0']])stroke(c,shore,color,w,'#255054');
  for(const [x,z,r] of islets){
    circle(c,x,z,r+.117,'#6c988f');
    circle(c,x,z,r,'#305d55');
  }
  for(const area of [ridge,groveHill])stroke(c,contour(area),'#528177',.1,'#356860');
  for(const pts of paths.concat(plazaPath(-1),plazaPath(1),[[[0,-4.1],[0,.41]],[[-11.51,-2.7],[-11.51,.52]]])){
    stroke(c,pts,'#77918a',.327);
    stroke(c,pts,'#c1b694',.131);
  }
  for(const p of ports)stroke(c,[p.base,p.end],'#d0b994',.287);
  for(const s of stops){
    if(s.type==='fountain')circle(c,s.x,s.z,1.18,'#3c9aa6');
    if(s.type==='stage'){
      const a=s.yaw,main=s.stage===0;
      c.save();c.translate(s.x,s.z);c.rotate(-a);
      c.fillStyle='#0c2b38';c.fillRect(main?-5:-2.4,main?-6:-4,main?10:4.8,main?4:2.81);
      c.restore();
    }
  }
  return map;
}
// Everything that moves or can be used has its own shape, so the map does
// not depend on color alone.
export const layers=[
  {id:'jobs',name:'Jobs',icon:'jobs',color:'#ffc04c'},
  {id:'contracts',name:'Contracts',icon:'flag',color:'#89caff'},
  {id:'incidents',name:'Incidents',icon:'alert',color:'#79edbc'},
  {id:'crew',name:'Crew room',icon:'friends',color:'#74ffda'},
  {id:'games',name:'Games',icon:'games',color:'#c9a6ff'},
  {id:'vehicles',name:'Vehicles',icon:'car',color:'#7edff7'},
  {id:'soakers',name:'Water',icon:'drop',color:'#6fb7ff'},
  {id:'heat',name:'Security',icon:'guard',color:'#ff8078'},
  {id:'places',name:'Places',icon:'pin',color:'#ffe1a2'}
];
const layerOf=new Map(layers.map(l=>[l.id,l]));
const outlines={
  crew:[[0,-1.4],[1.25,-.3],[.95,-.3],[.95,1],[-.95,1],[-.95,-.3],[-1.25,-.3]],
  incidents:[[-.4,-1.25],[.4,-1.25],[.4,-.4],[1.25,-.4],[1.25,.4],[.4,.4],[.4,1.25],[-.4,1.25],[-.4,.4],[-1.25,.4],[-1.25,-.4],[-.4,-.4]],
  contracts:[[-1,-1.15],[1.15,-1.15],[.62,-.35],[1.15,.4],[-.6,.4],[-.6,1.25],[-1,1.25]],
  jobs:[[0,-1.3],[1.3,0],[0,1.3],[-1.3,0]],
  heat:[[0,-1.25],[1.2,.95],[-1.2,.95]],
  vehicles:[[-1.05,-.8],[1.05,-.8],[1.05,.8],[-1.05,.8]],
  games:Array.from({length:10},(_,i)=>{
    const a=i*Math.PI/5,q=i%2?.6:1.38;
    return [q*Math.sin(a),-q*Math.cos(a)];
  })
};
// Draw one marker upright at a point in canvas pixels.
export function marker(c,kind,x,y,size,color){
  c.save();c.translate(x,y);
  c.beginPath();
  if(outlines[kind])outlines[kind].forEach(([a,b],i)=>i?c.lineTo(a*size,b*size):c.moveTo(a*size,b*size));
  else if(kind==='soakers'){
    c.moveTo(0,-1.45*size);
    c.bezierCurveTo(1.25*size,-.1*size,1.15*size,1.2*size,0,1.2*size);
    c.bezierCurveTo(-1.15*size,1.2*size,-1.25*size,-.1*size,0,-1.45*size);
  }else c.arc(0,0,size,0,turn);
  c.closePath();
  c.lineWidth=Math.max(3,size*.62);c.strokeStyle='#071825';c.stroke();
  c.fillStyle=color;c.fill();
  c.restore();
}
// Don't rebuild every choice and reward on every radar frame. Givers
// change with the lead, and locks change with completed jobs.
const listings=new WeakMap();
function contractsOf(world,jobs){
  if(!jobs?.list)return [];
  const old=listings.get(jobs),lead=world.journey?.lead;
  if(old&&old.lead===lead&&jobs.isDone&&old.all.every(o=>o.done===jobs.isDone(o.id)))return old.contracts;
  const all=jobs.list(),contracts=all.filter(o=>o.contract);
  listings.set(jobs,{all,contracts,lead});
  return contracts;
}
// Ask each system for its points and remember which layer they belong to.
export function blipsOf(world,hidden=new Set()){
  const list=[],systems=world?.byId,jobs=systems?.jobs;
  const contracts=contractsOf(world,jobs);
  for(const s of world?.systems||[])for(const b of s.blips?.()||[]){
    if(!Number.isFinite(b?.x)||!Number.isFinite(b?.z))continue;
    let kind=layerOf.has(b.layer)?b.layer:s.id;
    if(kind==='jobs'&&contracts.some(o=>o.title===b.label?.split(' · ')[0]))kind='contracts';
    if(hidden.has(kind))continue;
    if(kind==='contracts'||kind==='incidents')list.push({...b,kind,color:layerOf.get(kind).color,size:9,edge:true});
    else list.push({...b,kind,color:b.color??layerOf.get(kind)?.color??'#e8ecff'});
  }
  const incident=systems?.incidents?.active;
  if(incident&&!hidden.has('incidents')&&!list.some(b=>b.kind==='incidents'))
    list.push({...incident,kind:'incidents',edge:true,label:incident.title,size:10,color:'#79edbc'});
  // A giver may also have a story job. Keep both routes available.
  if(!hidden.has('contracts')&&!jobs?.current)for(const job of contracts){
    if(job.locked||!job.at||job.done||list.some(b=>b.kind==='contracts'&&b.label?.split(' · ')[0]===job.title))continue;
    list.push({...job.at,label:job.title,kind:'contracts',size:9,color:'#89caff',edge:true});
  }
  if(hidden.has('heat'))return list;
  const awareness=world?.byId.heat?.awareness;
  for(const exit of awareness?.exits??[])list.push({...exit,kind:'exit',edge:true,color:'#91ffd5',size:13});
  const search=awareness?.area??world?.byId.heat?.searchArea;
  if(search&&(awareness?.area||world.byId.heat.stars>0)&&!list.some(b=>b.area&&b.kind==='heat'))
    list.push({x:search.x,z:search.z,area:search.r??search.radius??2,kind:'heat',color:'#ff8078',ghost:true});
  return list;
}
function diagram(c,map,body,pin,radar,path,hidden,time=0){
  const W=c.canvas.width,H=c.canvas.height;
  const trial=body.trial;
  const u=radar?(trial?14.4:afloat(body)?9.4:20.1):
    Math.min(W/(trial?56:46.3),W/(2.19*Math.abs(body.x)),H/(2.19*Math.abs(body.z)));
  const x=radar?body.x:0,z=radar?body.z:0;
  c.fillStyle='#092039';c.fillRect(0,0,W,H);
  c.save();c.translate(W/2,H/2);
  if(radar)c.rotate(body.yaw);
  c.scale(u,u);c.translate(-x,-z);
  c.drawImage(map,-24,-20,48,40);
  if(trial){
    pin=gates[trial.index];
    const remaining=gates.slice(trial.index);
    const points=[[body.x,body.z],...remaining.map(g=>[g.x,g.z])];
    stroke(c,points,'#eae3c9aa',3/u);
    stroke(c,points.slice(0,2),'#ffbd52',6/u);
    for(const g of remaining){
      for(const s of [-1,1])circle(c,g.x+s*g.half*g.cos,g.z-s*g.half*g.sin,6/u,g===pin?'#ffc646':'#38cde7');
    }
  }else if(path){
    stroke(c,path.dots,'#082132',9/u);
    stroke(c,path.dots,'#ffcf6a',5/u);
  }else if(pin){
    c.setLineDash([.227,.155]);
    stroke(c,[[body.x,body.z],[pin.x,pin.z]],'#ffe9af',.11);
    c.setLineDash([]);
  }
  const points=trial?[]:blipsOf(body.world,hidden);
  for(const b of points)if(b.area){
    circle(c,b.x,b.z,b.area,b.color+'30');
    c.setLineDash([9/u,7/u]);c.lineDashOffset=-time*.012/u;
    c.lineWidth=2.4/u;c.strokeStyle=b.color;
    c.beginPath();c.arc(b.x,b.z,b.area,0,turn);c.stroke();
    c.setLineDash([]);
  }
  for(const s of hidden?.has('places')?[pin].filter(p=>stops.includes(p)):stops){
    if(trial&&radar)continue;
    const r=(s===pin?12:radar?7.8:8.9)/u;
    circle(c,s.x,s.z,r+.096,'#071825');
    circle(c,s.x,s.z,r,s===pin?'#ffc04c':s.color||(s.type==='boat'?'#7edff7':ink));
    if(body.seen.has(s.id))circle(c,s.x,s.z,r*.559,'#204642');
  }
  c.translate(body.x,body.z);c.rotate(-body.yaw);
  const scale=radar?1.37:.861;
  c.scale(scale,scale);
  stroke(c,[[0,-.754],[.487,.615],[0,.359],[-.487,.615]],'#041626',.109,'#fffdf5');
  c.restore();
  // Markers stay upright while the radar turns. Those that matter most
  // wait at its edge until they come into range.
  const cosine=radar?Math.cos(body.yaw):1,sine=radar?Math.sin(body.yaw):0,rim=W/2-19;
  const place=(p,out={})=>{
    const X=(p.x-x)*u,Y=(p.z-z)*u;
    out.x=W/2+X*cosine-Y*sine;out.y=H/2+X*sine+Y*cosine;
    return out;
  };
  let waiting=0;
  points.sort((a,b)=>(a.size??0)-(b.size??0)||distance(b,body)-distance(a,body));
  // Closest last, so it is drawn on top.
  const jobsLeft=points.reduce((n,b)=>n+(b.kind==='jobs'),0);
  for(const b of points){
    if(b.ghost||b.area&&b.size===0)continue;
    const p=place(b);
    let size=(b.size??8)*(radar?1.12:1.04);
    if(b.kind==='jobs')waiting++;
    if(radar){
      const dx=p.x-W/2,dy=p.y-H/2,d=Math.hypot(dx,dy);
      if(d>rim){
        if(!(b.edge||b.kind==='heat'||b.kind==='jobs'&&jobsLeft-waiting<3))continue;
        p.x=W/2+dx/d*rim;p.y=H/2+dy/d*rim;size*=.74;
      }
    }
    if(b.kind==='exit'){
      circle(c,p.x,p.y,size+2,'#071825');
      c.save();c.translate(p.x,p.y);
      c.rotate(Math.atan2(b.x-body.x,body.z-b.z)+(radar?body.yaw:0));
      stroke(c,[[-8,2],[0,-9],[8,2]],b.color,4);
      stroke(c,[[0,-8],[0,10]],b.color,4);
      c.restore();
    }else marker(c,b.kind,p.x,p.y,size,b.color);
  }
  if(!radar){
    for(const v of body.world?.byId.island?.venues??[]){
      const p=place(v),control=body.world.byId.island.control?.(v.id)??v.control;
      circle(c,p.x,p.y-24,17,'#11152b');c.fillStyle='#ffe3a4';c.font='bold 23px sans-serif';c.textAlign='center';
      c.fillText(control==='free'?'✓':control==='contested'?'?':'N',p.x,p.y-16);
    }
    if(pin&&!stops.includes(pin)){
      const p=place(pin);
      circle(c,p.x,p.y,11,'#071825');circle(c,p.x,p.y,8,'#ffc04c');circle(c,p.x,p.y,3.4,'#fff7cd');
    }
    return u;
  }
  if(pin){
    // Point to the next leg where the navigable line leaves the radar.
    const target=path?routeEdge(body,path.dots,(W/2-21)/u):pin;
    const angle=Math.atan2(target.z-body.z,target.x-body.x)+body.yaw;
    const d=Math.min(distance(body,target)*u,W/2-21);
    circle(c,W/2+Math.cos(angle)*d,H/2+Math.sin(angle)*d,9,'#f59f24');
    circle(c,W/2+Math.cos(angle)*d,H/2+Math.sin(angle)*d,5.4,'#fff7cd');
  }
  const a=body.yaw-Math.PI/2;
  const X=W/2+Math.cos(a)*(W/2-23),Y=H/2+Math.sin(a)*(W/2-23);
  circle(c,X,Y,17,'#0c1b2e');
  c.fillStyle='white';c.textAlign='center';c.textBaseline='middle';
  c.font='bold 22px DM, sans-serif';c.fillText('N',X,Y);
}

// Journey refreshes offers before the job advances. Read the current step
// again so a newly spoken line and its action land on the same frame.
export function roamPrompt(j,guest){
  const w=j.world,{jobs,heat,brawl}=w.byId,job=jobs?.current;
  const none={label:''};
  if(w.player.down)return none;
  if(job?.options?.length)return {label:'',offer:jobs.offer?.(j)};
  if(!j.walking||heat?.custody?.active||brawl?.ring?.active)return {label:j.prompt};
  const action=job&&jobs.offer?.(j);
  if(action)return {label:action.label,offer:action};
  // Keep the fountain and the wheel from inviting the player away
  // while the recorder is running. Stepping out restores their actions.
  if(job?.recording||w.lens.focus||job?.state==='failed'||jobs?.active?.talk?.active)return none;
  // The sandbox ranks vehicles ahead of ordinary pickups. Guests use
  // a separate conversation button, so reserve the same space for it.
  const offer=w.offer;
  // A line's own action was returned above. Any other is left over from
  // a job that has just moved on or ended.
  if(offer?.label==='Next')return none;
  // A passer-by should not take Interact away from a stop or a pickup
  // when exploring in the follow view. Talking directly still works.
  if(j.first===false&&j.prompt)return {label:j.prompt};
  if(guest&&(!offer||offer.priority<0))return {label:'',guest:true};
  return {label:j.prompt};
}

export function roamUI({renderer,dismiss,tab,toast,viewChange,runDesk,storage,onboarding}){
  let photos;
  const album=()=>photos??=journal(storage,toast);
  const address=s=>s.name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  const radar=$('radarMap').getContext('2d');
  const prompt=$('interact'),name=prompt.querySelector('span');
  const areas=$('district'),route=$('route'),passport=$('passportCount');
  const tips=$('freeTips');
  const trial=$('trial'),arrow=trial.querySelector('i'),split=$('split'),gate=$('gate');
  let map,last=0,hideTips,mode,waypoint=null,objective=null;
  const storedLayers=storage?.get('mapLayers');
  const hidden=new Set(Array.isArray(storedLayers)?storedLayers.filter(id=>layerOf.has(id)):[]);
  let previousX,previousZ,previousYaw,previousGate,previousCount,arrival;
  const nearby=$('nearby'),talk=$('talk'),lesson=$('firstStep');
  const tour=()=>renderer()?.journey;
  const guide=directions(tour().field);
  const hud=sandboxHud({world:()=>renderer()?.world,renderer,tab,toast,storage,dismiss,tip:showTips,
    setWaypoint(p){if(p){prefer(p);arrival=null}waypoint=p&&placeOf(p);last=0},
    setObjective(p){objective=p&&placeOf(p);last=0}});
  // Any place can be a goal. The route planner needs a name for the place
  // and which of the three islands it is on.
  // One person can have two jobs. Offer the one on the pin.
  const prefer=p=>tour().world?.byId.jobs?.prefer?.(p.name);
  function placeOf(p){
    if(stops.includes(p))return p;
    const out=shoreIslands.find(i=>distance(i,p)<i.r+.5);
    return {id:'at'+Math.round(p.x*4)+','+Math.round(p.z*4),name:p.name||'Marked place',
      type:'mark',sea:!!p.sea,x:p.x,z:p.z,range:1.3,port:out?.dock??0};
  }
  function showTips(text,fight=false){
    tips.classList.toggle('fight',fight);
    clearTimeout(hideTips);
    tips.textContent=bindings(text,document.body.classList.contains('gamepad'));
    hideTips=setTimeout(()=>{tips.textContent=''},5600);
  }
  // The passport and a shared link follow the same rules as other games.
  function coastalRun(){
    const body=tour(),world=body.world;
    const blocked=!body.trial&&world?.enabled&&obstacle(world,{sea:true});
    if(blocked){toast(blocked);return false}
    body.race();
    return true;
  }
  function start(from,first,links){
    map??=chart();
    last=0;mode=null;
    const lead=playing(from),gate=lead??atGate(from);
    const destination=gate?{type:gate.id,play:!!lead}:typeof from==='string'?stops.find(s=>address(s)===from):
      stops.find(s=>s.type==='stage'&&s.stage===from);
    renderer().explore(destination,first);
    if(from==='coastal-run')coastalRun();
    if(destination||from==='coastal-run')waypoint=null;
    $('low').prepend($('toast'));
    hud.start(links);
    const w=tour().world;
    arrival=null;
    if(!destination&&!first&&from!=='coastal-run'&&!w.byId.jobs?.current&&onboarding.arrival()){
      const job=w.byId.jobs?.list().find(j=>j.id==='sound1');
      if(job?.at&&!job.done){
        arrival={...job.at,name:job.title,person:job.giverName,until:w.time+60};
        renderer().social.welcome={id:job.giver,start:w.time+.32};
      }
    }
  }
  function end(){
    hud.end();
    $('loading').before($('toast'));
    document.exitPointerLock?.();
    clearTimeout(hideTips);tips.textContent='';
    prompt.hidden=true;
    nearby.classList.remove('jobFirst','follow');
  }
  function dispose(){
    end();hud.dispose();
    $('leap').onpointerdown=null;
    for(const id of ['leap','dance','interact','eyes','passport','radar'])$(id).onclick=null;
  }
  function updatePrompt(j){
    const pad=document.body.classList.contains('gamepad'),job=j.world.byId.jobs?.current;
    const choice=roamPrompt(j,!nearby.hidden&&!talk.hidden&&(j.first||j.speed<.18&&!j.dancing));
    nearby.classList.toggle('follow',!j.first);
    nearby.classList.toggle('jobFirst',!choice.guest);
    if(!hud.state.fighting&&tips.classList.contains('fight')){tips.classList.remove('fight');tips.textContent=''}
    const shown=choice.guest&&!j.first?talk.querySelector('span').textContent:choice.label;
    if(shown)set(name,shown);
    prompt.hidden=!shown;
    set(lesson,j.walking&&!job&&!j.world.byId.games?.current&&!choice.guest&&!hud.state.fighting&&!hud.state.down?onboarding.message(pad,coarse(),!!shown):'');
    return choice;
  }
  function status(j){
    if(!map)return;
    const s=j.near;
    if(arrival&&(j.world.time>=arrival.until||!j.walking||waypoint||j.world.byId.jobs?.current||
      j.world.byId.games?.current||j.world.byId.heat?.stars||j.world.byId.brawl?.fighting||distance(j,arrival)>5))arrival=null;
    hud.status(j,arrival);
    if(j.mode!==mode){
      mode=j.mode;document.body.dataset.travel=mode;last=0;
      if(!hud.state.fighting)tips.textContent='';
      if(mode==='boat'&&!j.trial)showTips(document.body.classList.contains('gamepad')?
        'Left stick to steer · {f} for throttle':coarse()?'Steer with the stick':
        '{w} and {s} for throttle · {a} and {d} to steer');
      if(mode==='wheel')showTips(document.body.classList.contains('gamepad')?'{c} for the outside view':
        coarse()?'Drag to look around':'Drag to look around · {c} for the outside view');
    }
    if(waypoint&&(s===waypoint&&j.mode!=='boat'||waypoint.type==='mark'&&distance(j,waypoint)<.42)){
      toast('Arrived at '+waypoint.name);waypoint=null;last=0;
    }
    const title=j.trial?'Coastal Run':j.mode==='boat'?'Open Water':j.mode==='wheel'?'Sky Wheel':j.mode==='beach'?'Hammock Beach':j.mode==='light'?'The Lighthouse':
      s?.name||(j.island===3?'Beacon Key':j.island===4?'Palm Retreat':
      j.z>10?'Festival Gate':j.z<.5?'Upper Gardens':j.x< -5?'West Gardens':j.x>5?'East Gardens':'Grand Promenade');
    set(areas,title);
    const count=j.seen.size+' / '+stops.length;
    set(passport,count);
    trial.hidden=!j.trial;
    if(j.trial){
      const g=gates[j.trial.index];
      const facing=Math.atan2(j.x-g.x,j.z-g.z);
      arrow.style.transform='rotate('+(j.yaw-facing)+'rad)';
      set(split,j.trial.time?clock(j.trial.time):document.body.classList.contains('gamepad')?
        bindings('Press {f} to start',true):coarse()?'Push stick to start':bindings('Press {w} to start'));
      set(gate,'Gate '+(j.trial.index+1)+' / '+gates.length+' · '+Math.round(distance(j,g)*8)+' m');
    }
    // A job leads the way until it is over. A pin waits for its turn.
    const goal=objective??waypoint;
    const path=guide(j,j.trial?null:goal);
    const leg=path?.transfer?path.gate.name+' · ':'';
    const hint=goal&&!j.trial?(objective?'':goal.name+' · ')+leg+Math.round(8*(path?.length??distance(j,goal)))+' m':
      j.mode==='boat'?Math.round(28.8*Math.abs(j.speed))+' km/h':j.first?'First person':'Free Roam';
    set(route,objective&&!leg?'':hint);
    $('location').classList.toggle('pinned',!!waypoint&&!objective&&!j.trial);
    updatePrompt(j);
    for(const [id,on] of [['dance',j.dancing],['eyes',j.first]]){
      const b=$(id);
      if(b.getAttribute('aria-pressed')!==String(on))b.setAttribute('aria-pressed',String(on));
    }
    const now=performance.now();
    const moved=j.x!==previousX||j.z!==previousZ||j.yaw!==previousYaw;
    // Guards and vehicles move while the player stands still.
    if(!last||moved&&(!j.moving||now-last>40)||now-last>(j.world?.byId.heat?.stars?90:400)||previousGate!==j.trial?.index||previousCount!==count){
      diagram(radar,map,j,goal,true,path,hidden,j.world?.reduced?0:now);
      last=now;previousX=j.x;previousZ=j.z;previousYaw=j.yaw;
      previousGate=j.trial?.index;previousCount=count;
    }
  }
  function activate(key){
    const view=renderer(),j=tour();
    if(!j)return;
    if(key==='use'){
      const choice=updatePrompt(j);
      if(choice.guest){talk.click();return}
      // A choice can still be made by turning and pressing Interact.
      if(!choice.label&&!choice.offer)return;
      onboarding.used('use');
      if(choice.offer&&choice.offer.label!==j.prompt){
        choice.offer.use();j.refresh();view.refresh();
      }else view.action(key);
      updatePrompt(j);
      if(!prompt.hidden&&document.activeElement?.closest('header,#radio,#roamTools'))prompt.focus({preventScroll:true});
    }else view.action(key);
    if(key==='camera'||key==='use')viewChange();
  }
  // Jump as the thumb lands. A click without a pointer comes from the
  // keyboard, a gamepad or a screen reader.
  $('leap').onpointerdown=()=>activate('jump');
  $('leap').onclick=e=>{if(!e.detail)activate('jump')};
  $('dance').onclick=()=>activate('dance');
  $('interact').onclick=()=>activate('use');
  $('eyes').onclick=()=>activate('camera');
  $('passport').onclick=$('radar').onclick=()=>tab('destinations');
  function travel(s){
    if(!tour().travel(s)){toast('This path is blocked');return false}
    waypoint=arrival=null;last=0;dismiss();viewChange(address(s));
    return true;
  }
  function memories(panel){
    album().display(panel,()=>tab('destinations'),m=>{
      if(travel(stops.find(s=>s.id===m.place)))toast(m.hint);
    });
  }
  function destinations(panel){
    const body=tour();
    const node=document.createElement('div');
    node.className='scroller passport';
    node.innerHTML='<div class="mapLayers"><canvas aria-label="Island map" width="800" height="620"></canvas>'+
      '<div class="legend" role="group" aria-label="Show on the map">'+layers.map(l=>
        '<button type="button" data-layer="'+l.id+'" style="--c:'+l.color+'" aria-pressed="'+!hidden.has(l.id)+'">'+icon(l.icon,15)+l.name+'</button>').join('')+'</div></div>'+
      '<div class="passportText"><b>'+body.seen.size+' of '+stops.length+' stamps</b><p>'+
      (body.complete?'Headliner outfit unlocked. Visit a market to change.':'Use each activity to fill your passport and unlock the Headliner outfit.')+'</p>'+
      '<p>Tap the map or pin a stop to follow the gold route on foot, by road or by boat. Travel takes you there now.</p></div>';
    const island=body.world?.byId.island,a=body.world?.byId.heat?.awareness;
    const legend=document.createElement('p');
    legend.textContent=[...(island?.venues??[]).map(v=>{
      const control=island.control?.(v.id)??v.control;
      return (control==='free'?'✓ ':control==='contested'?'? ':'N ')+v.name+' · '+control;
    }),island?.power==='backup'?'Backup power':island?.power==='dark'?'Blackout':'',
      securityCue(a,body).description,
      ...(a?.exits??[]).slice(1).map(e=>'Exit · '+e.label)].filter(Boolean).join(' / ');
    node.querySelector('.passportText').prepend(legend);
    const meet=guest=>{
      waypoint=null;last=0;tips.textContent='';
      dismiss();start(guest.id,true);viewChange(guest.id);
    };
    for(const lead of leads){
      const active=body.lead===lead,resident=atGate(lead.id);
      const character=document.createElement('section');
      character.className=lead===cj?'character band':'character';
      character.dataset.lead=lead.id;
      character.setAttribute('aria-label',lead.name);
      character.innerHTML='<img width="66" height="66" alt=""><div><b>'+lead.name+'</b><small>'+
        (active?'Playing as '+lead.name:'Festival gate · '+lead.job)+'</small></div>'+
        (!resident?'':'<button id="meet'+lead.name+'" class="primary">'+icon('chat',17)+'Meet '+lead.name+'</button>')+
        '<button class="play" id="play'+lead.name+'">'+icon('person',17)+(active?'Switch back':'Play as '+lead.name)+'</button>';
      character.querySelector('img').src=media(lead.id+'-portrait.webp');
      if(resident)character.querySelector('.primary').onclick=()=>meet(lead);
      character.querySelector('.play').onclick=()=>{
        body.character(active?null:lead);
        if(!active&&body.walking)body.frameOutfit();
        dismiss();viewChange(-1);
        toast(active?'Back in your festival outfit':'Playing as '+lead.name);
      };
      if(lead===cj)for(const friend of [dre,toni]){
        const b=document.createElement('button');
        b.id='meet'+friend.name;
        b.innerHTML=icon('pin',15)+'Find '+friend.name;
        b.title=friend.job+' · Festival gate';
        b.onclick=()=>meet(friend);
        character.append(b);
      }
      node.append(character);
    }
    const race=document.createElement('button');
    race.id='course';
    race.innerHTML=icon('flag',22)+'<span><b>Coastal Run</b><small>1.17 km · '+
      (body.best?'Best '+clock(body.best):'Boat time trial')+'</small></span><strong>'+
      (body.trial?'Restart':'Race')+' '+icon('right',15)+'</strong>';
    race.onclick=()=>{
      if(!coastalRun())return;
      waypoint=null;last=0;tips.textContent='';
      dismiss();viewChange('coastal-run');
    };
    node.append(race);
    const desk=document.createElement('button');
    desk.id='runDesk';
    desk.innerHTML=icon('faders',22)+'<span><b>Light desk</b><small>MainStage · Run the show</small></span><strong>Play '+icon('right',15)+'</strong>';
    desk.onclick=runDesk;
    node.append(desk);
    const open=document.createElement('button');
    open.id='openAlbum';
    open.innerHTML=icon('camera',22)+'<span><b>Island album</b><small>'+album().label()+'</small></span><strong>Open '+icon('right',15)+'</strong>';
    open.onclick=()=>tab('album');
    node.append(open);
    const canvas=node.querySelector('canvas');
    const redraw=()=>{
      const goal=objective??waypoint;
      return diagram(canvas.getContext('2d'),map,body,goal,false,guide(body,goal),hidden);
    };
    for(const b of node.querySelectorAll('[data-layer]'))b.onclick=()=>{
      const id=b.dataset.layer,off=!hidden.has(id);
      if(off)hidden.add(id);else hidden.delete(id);
      b.setAttribute('aria-pressed',String(!off));
      storage?.set('mapLayers',[...hidden]);
      last=0;redraw();
    };
    const pin=s=>{
      const goal=placeOf(s);
      waypoint=waypoint&&goal.id===waypoint.id&&goal.name===waypoint.name?null:goal;
      if(waypoint)prefer(s);
      last=0;
      dismiss();toast(waypoint?'Pinned '+s.name+(body.trial?' for after the run':''):'Pin removed');
    };
    const systems=body.world?.byId;
    const c=systems?.crew,i=systems?.incidents?.active;
    const points=[
      c?.place&&{...c.place,detail:c.open?'Open · '+c.list().filter(o=>o.owned).length+' upgrades fitted':c.locked},
      i&&{...i,name:i.title,detail:i.objective},
      ...(systems?.jobs?.list?.()??[]).filter(j=>j.contract&&!j.locked&&!j.done&&j.at)
        .map(j=>({...j.at,name:j.title,detail:'Contract · '+j.giverName}))
    ];
    for(const point of points.filter(Boolean)){
      const b=document.createElement('button');
      b.className='mapPin';
      b.innerHTML=icon('pin',18)+'<span><b></b><small></small></span>';
      b.querySelector('b').textContent=point.name;
      b.querySelector('small').textContent=point.detail;
      b.setAttribute('aria-label','Pin '+point.name+' · '+point.detail);
      b.onclick=()=>pin(point);
      node.querySelector('.passportText').before(b);
    }
    const scale=redraw();
    canvas.onclick=e=>{
      const rect=canvas.getBoundingClientRect();
      const target={x:((e.clientX-rect.left)/rect.width-.5)*800/scale,
        z:((e.clientY-rect.top)/rect.height-.5)*620/scale};
      let nearest=null,d=1.419;
      if(!hidden.has('places'))for(const s of stops)if(distance(s,target)<d){nearest=s;d=distance(s,target)}
      for(const b of body.trial?[]:blipsOf(body.world,hidden))if(!b.ghost&&b.kind!=='heat'&&distance(b,target)<d){
        nearest={x:b.x,z:b.z,name:b.label??layerOf.get(b.kind)?.name??'Marked place'};d=distance(b,target);
      }
      // Anywhere else on dry land becomes a plain pin.
      if(!nearest&&body.field.nearest(target.x,target.z,.6))nearest={...target,name:'Marked place'};
      if(nearest)pin(nearest);
    };
    for(const s of stops){
      const row=document.createElement('div');
      row.className='place';
      const done=body.seen.has(s.id);
      row.style.setProperty('--spot',s.color||(s.type==='boat'?'#80dcfd':ink));
      row.innerHTML='<button class="waypoint" aria-pressed="'+(s===waypoint)+'">'+
        icon(done?'checkCircle':symbols[s.type],19)+'<span><b><span class="unseen">Pin </span>'+s.name+'</b><small>'+
        (done?'Stamped · ':titles[s.type]+' · ')+Math.round(distance(body,s)*8)+' m</small></span>'+icon('pin',16)+'</button>'+
        '<button class="travel" aria-label="Travel to '+s.name+'">Travel '+icon('right',15)+'</button>';
      row.firstChild.onclick=()=>pin(s);
      row.lastChild.onclick=()=>travel(s);
      node.append(row);
    }
    panel.append(node);
  }
  function command(key,repeat){
    const action={' ':'jump',g:'dance',e:'use',c:'camera'};
    if(Object.hasOwn(action,key)){
      if(!repeat)activate(action[key]);
    }else if(key==='m'){if(!repeat)tab('destinations')}
    else return false;
    return true;
  }
  return {hud,start,end,dispose,status,destinations,memories,remember:(id,blob)=>album().remember(id,blob),command};
}
