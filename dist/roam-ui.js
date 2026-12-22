import {coast,groveHill,ridge,contour,islets} from './geography.js';
import {stops,paths,plazaPath,ports} from './routes.js';
import {atGate,leads,playing} from './leads.js';
import {cj,dre,toni} from './cj.js';
import {media} from './media.js';
import {icon} from './icons.js';
import {directions} from './directions.js';
import {gates,clock} from './coastal.js';
import {journal} from './journal.js';
import {sandboxHud} from './hud.js';

const $=id=>document.getElementById(id);
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const coarse=()=>matchMedia('(pointer:coarse)').matches;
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
function diagram(c,map,body,pin,radar,path){
  const W=c.canvas.width,H=c.canvas.height;
  const trial=body.trial;
  const u=radar?(trial?14.4:body.mode==='boat'?9.4:20.1):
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
  for(const s of stops){
    if(trial&&radar)continue;
    const r=(s===pin?12:radar?7.8:8.9)/u;
    circle(c,s.x,s.z,r+.096,'#071825');
    circle(c,s.x,s.z,r,s===pin?'#ffc04c':s.color||(s.type==='boat'?'#7edff7':ink));
    if(body.seen.has(s.id))circle(c,s.x,s.z,r*.559,'#204642');
  }
  // Vehicles, jobs, security and refill points share both maps.
  for(const b of trial?[]:body.world?.blips()||[]){
    if(b.area)circle(c,b.x,b.z,b.area,b.color+'38');
    const r=(b.size??(radar?7:8))/u;
    circle(c,b.x,b.z,r+2.6/u,'#071825');
    circle(c,b.x,b.z,r,b.color);
  }
  c.translate(body.x,body.z);c.rotate(-body.yaw);
  const scale=radar?1.37:.861;
  c.scale(scale,scale);
  stroke(c,[[0,-.754],[.487,.615],[0,.359],[-.487,.615]],'#041626',.109,'#fffdf5');
  c.restore();
  if(!radar)return u;
  if(pin){
    // Point to the next leg where the navigable line leaves the radar.
    let target=pin;
    if(path)for(const [x,z] of path.dots){
      target={x,z};
      if(distance(body,target)*u>W/2-21)break;
    }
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

export function roamUI({renderer,dismiss,tab,toast,viewChange,runDesk,storage}){
  const album=journal(storage,toast);
  const address=s=>s.name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  const radar=$('radarMap').getContext('2d');
  const prompt=$('interact'),name=prompt.querySelector('span');
  const areas=$('district'),route=$('route'),passport=$('passportCount');
  const tips=$('freeTips');
  const trial=$('trial'),arrow=trial.querySelector('i'),split=$('split'),gate=$('gate');
  let map,last=0,seen=false,hideTips,mode,waypoint=null;
  let previousX,previousZ,previousYaw,previousGate,previousCount;
  const tour=()=>renderer()?.journey;
  const guide=directions(tour().field);
  const hud=sandboxHud({world:()=>renderer()?.world,renderer,tab,toast,storage,dismiss,setWaypoint(p){waypoint=p;last=0}});
  function showTips(text){
    clearTimeout(hideTips);
    tips.textContent=text;
    hideTips=setTimeout(()=>{tips.textContent=''},7600);
  }
  function start(from,first){
    map??=chart();
    last=0;mode=null;
    const lead=playing(from),gate=lead??atGate(from);
    const destination=gate?{type:gate.id,play:!!lead}:typeof from==='string'?stops.find(s=>address(s)===from):
      stops.find(s=>s.type==='stage'&&s.stage===from);
    renderer().explore(destination,first);
    if(from==='coastal-run')tour().race();
    if(destination||from==='coastal-run')waypoint=null;
    hud.start();
  }
  function end(){
    hud.end();
    document.exitPointerLock?.();
    clearTimeout(hideTips);tips.textContent='';
    prompt.hidden=true;
  }
  function status(j){
    if(!map)return;
    const s=j.near;
    hud.status(j);
    if(j.mode!==mode){
      mode=j.mode;document.body.dataset.travel=mode;last=0;
      tips.textContent='';
      if(!seen&&mode==='walk'){
        seen=true;
        showTips(document.body.classList.contains('gamepad')?'Left stick to move · Right stick to look · Menu for destinations':
          coarse()?'Use the stick to move · Drag to look · Tap the compass to travel':
          'WASD to walk · Shift to sprint · Drag to look · M for destinations');
      }
      if(mode==='boat'&&!j.trial)showTips(document.body.classList.contains('gamepad')?
        'Steer with the left stick · RT for throttle · X to dock':coarse()?'Steer with the stick · Approach a pier to dock':
        'W and S for throttle · A and D to steer · E to dock');
      if(mode==='wheel')showTips(document.body.classList.contains('gamepad')?'Y for the outside view':
        coarse()?'Drag to look around':'Drag to look around · C for the outside view');
    }
    if(waypoint&&s===waypoint&&j.mode!=='boat'){
      toast('Arrived at '+s.name);waypoint=null;last=0;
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
        'Press RT to start':coarse()?'Push stick to start':'Press W to start');
      set(gate,'Gate '+(j.trial.index+1)+' / '+gates.length+' · '+Math.round(distance(j,g)*8)+' m');
    }
    const path=guide(j,j.trial?null:waypoint);
    const leg=path&&path.gate!==waypoint?path.gate.name+' · ':'';
    const hint=waypoint&&!j.trial?waypoint.name+' · '+leg+Math.round(8*(path?.length??distance(j,waypoint)))+' m':
      j.mode==='boat'?Math.round(28.8*Math.abs(j.speed))+' km/h':j.first?'First person':'Free Roam';
    set(route,hint);
    if(j.prompt)set(name,j.prompt);
    prompt.hidden=!j.prompt;
    for(const [id,on] of [['dance',j.dancing],['eyes',j.first]]){
      const b=$(id);
      if(b.getAttribute('aria-pressed')!==String(on))b.setAttribute('aria-pressed',String(on));
    }
    const now=performance.now();
    const moved=j.x!==previousX||j.z!==previousZ||j.yaw!==previousYaw;
    if(!last||moved&&(!j.moving||now-last>40)||previousGate!==j.trial?.index||previousCount!==count){
      diagram(radar,map,j,waypoint,true,path);
      last=now;previousX=j.x;previousZ=j.z;previousYaw=j.yaw;
      previousGate=j.trial?.index;previousCount=count;
    }
  }
  function activate(key){
    const view=renderer(),j=tour();
    if(!j)return;
    view.action(key);
    if(key==='camera'||key==='use')viewChange();
  }
  $('leap').onclick=()=>activate('jump');
  $('dance').onclick=()=>activate('dance');
  $('interact').onclick=()=>activate('use');
  $('eyes').onclick=()=>activate('camera');
  $('passport').onclick=$('radar').onclick=()=>tab('destinations');
  function travel(s){
    if(!tour().travel(s)){toast('This path is blocked');return false}
    waypoint=null;last=0;dismiss();viewChange(address(s));
    return true;
  }
  function memories(panel){
    album.display(panel,()=>tab('destinations'),m=>{
      if(travel(stops.find(s=>s.id===m.place)))toast(m.hint);
    });
  }
  function destinations(panel){
    const body=tour();
    const node=document.createElement('div');
    node.className='scroller passport';
    node.innerHTML='<canvas aria-label="Island map" width="800" height="620"></canvas>'+
      '<div class="passportText"><b>'+body.seen.size+' of '+stops.length+' stamps</b><p>'+
      (body.complete?'Headliner outfit unlocked. Visit a market to change.':'Use each activity to fill your passport and unlock the Headliner outfit.')+'</p>'+
      '<p>Pin a stop to follow the gold route on foot or by boat. Travel takes you there now.</p></div>';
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
      waypoint=null;last=0;tips.textContent='';
      body.race();dismiss();viewChange('coastal-run');
    };
    node.append(race);
    const desk=document.createElement('button');
    desk.id='runDesk';
    desk.innerHTML=icon('faders',22)+'<span><b>Light desk</b><small>MainStage · Run the show</small></span><strong>Play '+icon('right',15)+'</strong>';
    desk.onclick=runDesk;
    node.append(desk);
    const open=document.createElement('button');
    open.id='openAlbum';
    open.innerHTML=icon('camera',22)+'<span><b>Island album</b><small>'+album.label()+'</small></span><strong>Open '+icon('right',15)+'</strong>';
    open.onclick=()=>tab('album');
    node.append(open);
    const redraw=()=>diagram(node.firstChild.getContext('2d'),map,body,waypoint,false,guide(body,waypoint));
    const pin=s=>{
      waypoint=s===waypoint?null:s;
      last=0;
      dismiss();toast(waypoint?'Pinned '+s.name+(body.trial?' for after the run':''):'Pin removed');
    };
    const scale=redraw();
    node.firstChild.onclick=e=>{
      const rect=node.firstChild.getBoundingClientRect();
      const target={x:((e.clientX-rect.left)/rect.width-.5)*800/scale,
        z:((e.clientY-rect.top)/rect.height-.5)*620/scale};
      let nearest=null,d=1.419;
      for(const s of stops)if(distance(s,target)<d){nearest=s;d=distance(s,target)}
      if(nearest)pin(nearest);
    };
    for(const s of stops){
      const row=document.createElement('div');
      row.className='place';
      const done=body.seen.has(s.id);
      row.style.setProperty('--spot',s.color||(s.type==='boat'?'#80dcfd':ink));
      row.innerHTML='<button class="waypoint" aria-label="Pin '+s.name+'" aria-pressed="'+(s===waypoint)+'">'+
        icon(done?'checkCircle':symbols[s.type],19)+'<span><b>'+s.name+'</b><small>'+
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
  return {hud,start,end,status,destinations,memories,remember:album.remember,command};
}
