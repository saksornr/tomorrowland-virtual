// What Free Roam tells the player: health, water, money, security, jobs and
// speed. Elements appear when their value matters and fade out after that.
// Everything is read from the systems in docs/sandbox.md, and any of them
// can be missing.
import {hint,labelFor,prefs} from './settings.js';
import {clamp} from './model.js';
import {icon} from './icons.js';
import {phoneUI} from './phone.js';

const $=id=>document.getElementById(id);
const finite=(v,otherwise=0)=>Number.isFinite(v)?v:otherwise;
const round=Math.round;
const stallControls={
  hoops:{icon:'basketball',label:'Shoot a basket',verb:'shoot'},
  cans:{icon:'baseball',label:'Throw a ball',verb:'throw'},
  bell:{icon:'mallet',label:'Swing the mallet',verb:'swing'},
  ducks:{icon:'aim',label:'Splash a target',verb:'splash'},
  danceoff:{icon:'dance',label:'Follow the arrows'}
};
export const count=n=>round(finite(n)).toLocaleString('en-US');
export const kmh=speed=>round(Math.abs(finite(speed))*28.8);
export function countdown(seconds){
  const s=Math.max(0,Math.ceil(finite(seconds)-1e-6));
  return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
}
export const isPlayer=(world,p)=>p!=null&&(p===world.player||p===world.journey||p==='player');
export const toolIcon=(tool={})=>/hands|fist|none/.test(tool.id+' '+tool.kind)?'fist':
  /balloon/.test(tool.id+' '+tool.kind)?'balloon':/bubble/.test(tool.id+' '+tool.kind)?'bubbles':/cannon|hose/.test(tool.id)?'hose':'soaker';

// The dashed circle and arrows carry the geometry. Retain distances and
// bearings for players who can't see the radar or have disabled that layer.
export function securityCue(a,j,power){
  const exit=a?.exits?.[0]?.label,area=a?.area;
  const inside=area&&Math.hypot(j.x-area.x,j.z-area.z)<area.r;
  const what={noticed:'Watching you',chase:'Lose them',searching:inside?'Leave the circle':'Stay hidden'}[a?.state];
  const light=power==='dark'?'Blackout':power==='backup'?'Backup power':'';
  const coat=a?.disguised>0?'Disguise '+countdown(a.disguised):'';
  const caption=[light,what,what&&a.state!=='noticed'&&exit,coat].filter(Boolean).join(' · ');
  const description=[light,what&&'Security · '+what,area&&'Search circle '+round(area.r*8)+' m radius',
    what&&exit&&'Exit to the '+exit,coat].filter(Boolean).join('. ');
  return {caption,description,key:[light,what,!!coat].join('|')};
}

// Read every system into one plain, reused object.
export function readHud(world,out={}){
  const {journey:j,player:p,byId}=world;
  out.cash=finite(world.cash);
  out.health=clamp(finite(p?.health,100)/(p?.max||100));
  const breath=byId.brawl?.stamina??p?.stamina,full=byId.brawl?.maxStamina??p?.maxStamina;
  out.stamina=Number.isFinite(breath)?clamp(breath/(full||(breath>1?100:1))):null;
  out.down=finite(p?.down)>0;
  const heat=byId.heat;
  out.stars=clamp(round(finite(heat?.stars)),0,5);
  out.searching=out.stars>0&&(typeof heat.state==='string'?/search|lost|hid/.test(heat.state):heat.seen===false);
  out.awareness=heat?.awareness??null;
  if(out.awareness)out.searching=out.awareness.state==='searching';
  out.power=byId.island?.power??'main';
  const t=byId.soakers?.current;
  const wet=!!t&&(t.capacity>0||toolIcon(t)!=='fist'&&Number.isFinite(t.level));
  out.tool=t?.id??'hands';out.toolName=t?.name??'';out.toolIcon=t?toolIcon(t):'fist';
  out.wet=wet;
  out.water=wet?clamp(t.capacity>0?finite(t.level)/t.capacity:finite(t.level)):0;
  out.pressure=wet&&Number.isFinite(t.pressure)?clamp(t.pressure):null;
  out.waterName=wet&&typeof t.water==='string'?t.water:'';
  const ride=j.mode==='ride'?byId.vehicles?.current??j.ride??{}:null;
  out.riding=!!ride;
  out.boating=j.mode==='boat';
  out.vehicle=ride?ride.name??ride.spec?.name??'':out.boating?'Launch':'';
  out.speed=ride||out.boating?Math.abs(finite(ride?.speed,finite(j.speed))):0;
  out.top=ride?finite(ride.top??ride.spec?.top,1.9):2.958;
  const ring=byId.brawl?.ring,match=byId.soakers?.match;
  const job=byId.jobs?.current,game=byId.games?.current??(match?.running?{
    title:match.title,timer:match.timer,objective:'Blue '+match.score+' · Coral '+match.other,
    progress:match.score,total:match.total
  }:ring?.active?{
    title:ring.opponent?.name??'Boxing',timer:ring.clock,
    objective:(ring.state==='rest'?'Break before round ':'Round ')+ring.round+' of '+ring.rounds,
    progress:ring.opponent?.health,total:ring.opponent?.max
  }:null),incident=byId.incidents?.active,task=job||game||incident;
  out.task=job?'job':game?'game':incident?'incident':null;
  out.stall=!job&&game&&Object.hasOwn(stallControls,game.id)?game.id:'';
  if(out.stall&&(out.stall!=='ducks'||!(t?.level>0)))out.wet=false;
  out.contract=!!(job?.contract||byId.jobs?.active?.def?.contract);
  out.title=task?.title??'';
  out.failed=job?.state==='failed';
  out.recording=out.failed?null:job?.recording??null;
  out.circuit=out.failed?null:job?.circuit??null;
  out.objective=(out.failed&&job.reason)||(task?.objective??task?.prompt??'');
  out.timer=Number.isFinite(task?.timer)?task.timer:null;
  out.elapsed=!!task?.elapsed;
  out.meter=Number.isFinite(task?.meter)?clamp(task.meter):null;
  out.timing=out.meter==null?'':task.id;
  out.score=job||game?.score==null?null:game.score;
  out.total=finite(task?.total);
  out.progress=task?.progress==null?null:finite(task.progress);
  out.cargo=Number.isFinite(job?.cargo)?clamp(job.cargo):null;
  out.options=job?.options?.length?job.options:null;
  out.target=out.failed||out.recording?null:task?.target??(out.task==='incident'?incident:null);
  out.aim=finite(world.lens?.aim);
  const combo=byId.brawl?.combo;
  out.combo=finite(combo?.count??combo);
  const b=byId.brawl;
  out.fighting=!!b?.fighting;
  out.foe=null;
  if(out.fighting&&!ring?.active){
    const target=b.target;
    let nearest=Infinity;
    for(const f of b.opponents??[]){
      if(f.down||f.health<=0)continue;
      const d=f.body===target?-1:Math.hypot(f.x-j.x,f.z-j.z);
      if(d<nearest){nearest=d;out.foe=f}
    }
  }
  return out;
}

// Behind the camera the marker sweeps around the lower edge. A goal
// directly behind us should not flip from far left to far right.
export function project(camera,x,y,z,w,h,out={}){
  const v=camera.matrixWorldInverse.elements,p=camera.projectionMatrix.elements;
  const ex=v[0]*x+v[4]*y+v[8]*z+v[12],ey=v[1]*x+v[5]*y+v[9]*z+v[13],ez=v[2]*x+v[6]*y+v[10]*z+v[14];
  out.ahead=ez<-.01;
  const d=out.ahead?-ez:Math.max(.01,Math.hypot(ex,ez));
  const u=out.ahead?p[0]*ex/d-p[8]:2*ex/d,t=out.ahead?p[5]*ey/d-p[9]:-2*Math.max(.01,ez)/d;
  out.x=(u*.5+.5)*w;out.y=(.5-t*.5)*h;
  out.inside=out.ahead&&Math.abs(u)<.9&&t>-.76&&t<.78;
  return out;
}

// One visible row for each side of the puzzle and one spoken summary.
// The panel only changes when the wiring changes.
export function renderSwitchboard(panel,board){
  panel.hidden=!board;
  if(!board){panel.replaceChildren();return}
  function row(title,lit){
    const group=document.createElement('b');
    group.textContent=title;
    for(const letter of board.letters){
      const lamp=document.createElement('i');
      lamp.textContent=letter;
      if(lit.includes(letter))lamp.classList.add('lit');
      group.append(lamp);
    }
    return group;
  }
  panel.replaceChildren(row('On',board.lit),row('Goal',board.goal));
  const lamps=v=>v.length===1?'lamp '+v:'lamps '+v.split('').join(', ');
  const lit=board.lit?'Power is on for '+lamps(board.lit)+'.':'All lamps are off.';
  const goal=board.goal?'Light '+lamps(board.goal)+'.':'Turn off all lamps.';
  const status=lit+' '+(board.lit===board.goal?'Circuit complete.':goal);
  panel.setAttribute('aria-label',status);
  return status;
}

const awards={
  busted:['Escorted out',e=>e.fine?'Fine paid: '+count(e.fine):'Security walked you off the grounds'],
  down:['Knocked out',()=>'Catch your breath. You’ll be up in a moment']
};
// Shown once each, when they first make sense: keyboard, touch, controller.
const hints={
  fists:['{f} Punch · {q} Block','Fist to punch · Shield to block'],
  soaker:['Hold {f} or left click to spray · {x} or right click to aim · {r} to pump','Hold to spray and slide to steer · Use the crosshair to aim','{f} to spray · {x} to aim · {r} to pump'],
  dry:['Running dry. Hold {r} at a blue drop on the map to refill','Running dry. Hold the drop button at a blue drop on the map','Running dry. Hold {r} at a blue drop on the map'],
  ride:['{w} and {s} to drive · {space} for the handbrake · {h} for the horn','Push the stick to drive','{f} and {x} to drive · {space} for the handbrake · {shift} for the horn'],
  sound:['{v} turns on the island sounds','Open More actions and tap the speaker for island sounds','{v} turns on the island sounds']
};
const counters=['punches','knockouts','soaked','balloons','crimes','busted','evaded','crashes','stunts','air','topSpeed','earned','spent','drives','jobs','games'];

export function sandboxHud({world,renderer,tab,toast,storage,dismiss,setWaypoint=()=>{},setObjective=()=>{},tip=()=>{}}){
  const state={},shown={},timers=new Map(),spot={};
  const history=storage?.get('hints');
  const seen=new Set(Array.isArray(history)?history.filter(id=>typeof id==='string'&&Object.hasOwn(hints,id)):[]);
  const stats=Object.fromEntries(counters.map(k=>[k,0]));
  const saved=storage?.get('tally');
  for(const k of counters)if(saved&&Number.isFinite(saved[k])&&saved[k]>0)stats[k]=saved[k];
  const el={};
  for(const id of ['opponent','awareness','lowHealth','hurt','reticle','beacon','dial','interact','vitals','healthArc','staminaArc','objective','switchboard','callout','stars','cash','tool',
    'water','pressure','speedo','speedArc','toolStrip','spoken','card','verdict','bulletin','alarm','options','radar','roamHud','moreTools'])el[id]=$(id);
  const task={mark:el.objective.children[0],title:el.objective.querySelector('strong'),text:el.objective.querySelector('span'),
    time:el.objective.querySelector('time'),bar:el.objective.querySelector('progress')};
  let bound=null,active=false,last=0,purse=null,delta=0,deltaTimer,entered=0,combo=0,comboAt=0,health=1,tookFrom=null;
  let lastTarget=null,targetAt=0,scanAt=0,hitAt=0,onTarget=false,savedAt=0,tipAt=0,taskKey='',wedge=0,struck=0;
  const waitingTips=[],news=[],lines=[];
  let newsTimer=0,lineTimer=0,cardTimer=0,afterShot=null,dialogue=false,spokenLine=null,started=0;

  // Touch the page only when a value really changes.
  const put=(key,value,apply)=>{if(shown[key]!==value){shown[key]=value;apply(value)}};
  const text=(node,value)=>{if(node&&node.textContent!==value)node.textContent=value};
  const flag=(node,name,on)=>put(node.id+'.'+name,!!on,v=>node.classList.toggle(name,v));
  function reveal(node,ms=3600){
    clearTimeout(timers.get(node));timers.delete(node);
    node.classList.add('on');
    if(Number.isFinite(ms))timers.set(node,setTimeout(()=>conceal(node),ms));
  }
  function conceal(node){
    clearTimeout(timers.get(node));timers.delete(node);
    node.classList.remove('on');
  }
  // Start a CSS animation again from the beginning.
  function restart(node,name){
    node.classList.remove(name);
    void node.offsetWidth;
    node.classList.add(name);
  }
  // Screen readers hear one short message at a time.
  function announce(message,urgent=false){
    if(!message)return;
    if(urgent){el.alarm.textContent='';el.alarm.textContent=message;return}
    if(news.at(-1)!==message)news.push(message);
    if(news.length>4)news.shift();
    if(newsTimer)return;
    const next=()=>{
      newsTimer=news.length?setTimeout(next,1300):0;
      if(news.length)el.bulletin.textContent=news.shift();
    };
    next();
  }
  function suggest(id){
    if(seen.has(id)||waitingTips.includes(id))return;
    waitingTips.push(id);
  }
  function showTip(now){
    if(state.down||state.talking||el.verdict.classList.contains('on'))return;
    if(state.fighting?state.wet||seen.has('fists'):!waitingTips.length||now<tipAt||state.task||state.stars)return;
    const id=state.fighting?'fists':waitingTips.shift(),[keys,touch=keys,pad=keys]=hints[id];
    if(id==='ride'&&!state.riding||id==='dry'&&state.water>=.14)return;
    tip(document.body.classList.contains('gamepad')?hint(pad,true):matchMedia('(pointer:coarse)').matches?touch:hint(keys),id==='fists');
    tipAt=now+9000;
    seen.add(id);storage?.set('hints',[...seen]);
  }

  // Centre stage: a card for results, a dark screen when the player loses.
  function card(kicker,title,detail,mood='gold',ms=3800,score=false){
    afterShot=null;
    const [k,t,d]=el.card.children;
    text(k,kicker);text(t,title);text(d,detail);
    el.card.dataset.mood=mood;
    el.card.classList.toggle('score',score);
    clearTimeout(cardTimer);
    restart(el.card,'on');
    cardTimer=setTimeout(()=>el.card.classList.remove('on'),ms);
    announce([kicker,title,detail].filter(Boolean).join('. '),mood==='coral');
  }
  function verdict(kind,e,ms){
    const [title,detail]=awards[kind],[t,d]=el.verdict.children;
    text(t,title);text(d,detail(e));
    el.verdict.dataset.kind=kind;
    afterShot=null;
    el.card.classList.remove('on');
    reveal(el.verdict,ms);
    announce(title+'. '+detail(e),true);
  }
  function callout(title,detail='',ms=1900){
    el.callout.innerHTML='<strong></strong><span></span>';
    text(el.callout.children[0],title);text(el.callout.children[1],detail);
    restart(el.callout,'on');
    clearTimeout(timers.get(el.callout));
    timers.set(el.callout,setTimeout(()=>el.callout.classList.remove('on'),ms));
  }
  // Subtitles take turns. A new urgent line never waits behind more than two.
  function endDialogue(){
    clearTimeout(lineTimer);lineTimer=0;dialogue=false;spokenLine=null;
    lines.length=0;el.spoken.classList.remove('on');
  }
  function say(e){
    if(!e.text||!prefs.subtitles)return;
    // The campaign already sequences timed lines. Next must replace
    // the caption immediately, even while the previous timer is running.
    if(e.seconds&&world()?.byId.jobs?.current){
      endDialogue();dialogue=true;
    }
    lines.push(e);
    if(lines.length>3)lines.splice(0,lines.length-3);
    if(!lineTimer&&!spokenLine)speak();
  }
  function speak(){
    const e=lines.shift();
    if(!e){endDialogue();return}
    const [name,words]=el.spoken.children;
    text(name,e.name??(typeof e.who==='string'?e.who:e.who?.name)??'');
    text(words,e.text);
    el.spoken.classList.toggle('radio',!!e.radio);
    el.spoken.classList.add('on');
    // A long frame or an open phone must not outlast the words. The job
    // already times its own lines, including skips and pauses.
    spokenLine=dialogue&&world()?.byId.jobs?.active?.talk?.line;
    if(!spokenLine)lineTimer=setTimeout(speak,1000*clamp(finite(e.seconds,1.4+e.text.length*.052),1.2,9));
  }

  // One tile per tool, or a compact answer to a job's question.
  function ownedTools(w){
    const s=w.byId.soakers,available=s?.tools;
    return (Array.isArray(available)?available:available?.call(s)??[]).filter(t=>t&&t.owned!==false&&!t.locked);
  }
  function drawTools(w,selected){
    const all=ownedTools(w);
    if(all.length<2)return false;
    const key=all.map(t=>t.id+round(20*(t.capacity>0?finite(t.level)/t.capacity:finite(t.level)))).join()+selected;
    put('strip',key,()=>{
      el.toolStrip.innerHTML=all.map((t,i)=>{
        const slot=t.slot??i+1,level=t.capacity>0?clamp(finite(t.level)/t.capacity):Number.isFinite(t.level)?clamp(t.level):null;
        return '<button type="button" data-slot="'+slot+'" aria-pressed="'+(t.id===selected)+'"><i>'+icon(toolIcon(t),22)+'</i><span></span>'+
          (slot<8?'<kbd>'+labelFor(String(slot))+'</kbd>':'')+(level==null?'':'<b style="--level:'+level.toFixed(2)+'"></b>')+'</button>';
      }).join('');
      all.forEach((t,i)=>{
        const button=el.toolStrip.children[i];
        text(button.querySelector('span'),t.short??t.name??t.id);
        button.setAttribute('aria-label',t.name??t.id);
      });
    });
    return true;
  }
  function choose(i){
    const list=state.options;
    if(!list||!list[i])return false;
    world()?.byId.jobs?.choose?.(i);
    return true;
  }

  function hurtFrom(w,x,z){
    const j=w.journey,dx=x-j.x,dz=z-j.z;
    if(dx*dx+dz*dz<1e-6)return;
    const s=Math.sin(j.yaw),c=Math.cos(j.yaw);
    const mark=el.hurt.children[wedge++%el.hurt.children.length];
    mark.style.setProperty('--turn',Math.atan2(dx*c-dz*s,-dx*s-dz*c).toFixed(3)+'rad');
    restart(mark,'on');
    clearTimeout(timers.get(mark));
    timers.set(mark,setTimeout(()=>mark.classList.remove('on'),950));
  }
  function bind(w){
    if(bound===w)return;
    bound=w;
    const by=e=>isPlayer(w,e.by),at=e=>isPlayer(w,e.target);
    const add=(k,n=1)=>{stats[k]+=n};
    w.on('cash',e=>{
      delta+=e.amount;
      if(e.amount>0)add('earned',e.amount);else add('spent',-e.amount);
      const [,,change]=el.cash.children;
      text(change,(delta>0?'+':'−')+count(Math.abs(delta)));
      change.className=delta>0?'plus':'minus';
      restart(change,'pop');
      clearTimeout(deltaTimer);
      deltaTimer=setTimeout(()=>{delta=0;purse=null;text(el.cash.children[1],count(w.cash));change.className=''},1700);
      reveal(el.cash,4600);
      announce((e.amount>0?'Earned ':'Paid ')+count(Math.abs(e.amount))+(e.reason?' · '+e.reason:'')+'. Balance '+count(w.cash));
    });
    w.on('hit',e=>{
      if(at(e)){tookFrom=e;struck=performance.now()}
      else if(by(e)){
        add('punches');hitAt=performance.now();
        const now=performance.now();
        combo=now-comboAt<2300?combo+1:1;comboAt=now;
        const n=Math.max(combo,finite(w.byId.brawl?.combo?.count??w.byId.brawl?.combo));
        if(n>2)callout(n+' hits','Combo',1500);
      }
    });
    w.on('knockout',e=>{
      if(by(e)&&!at(e)){add('knockouts');callout('Down they go','',1500)}
    });
    w.on('soak',e=>{if(e.by==null||by(e)){hitAt=performance.now();if(e.target)add('soaked')}});
    w.on('burst',()=>add('balloons'));
    w.on('crime',()=>add('crimes'));
    w.on('down',e=>{verdict('down',e,Infinity);el.verdict.dataset.cause=e.cause??''});
    w.on('recovered',()=>{if(el.verdict.dataset.kind==='down')conceal(el.verdict)});
    w.on('busted',e=>{add('busted');verdict('busted',e,3400)});
    w.on('evaded',()=>{add('evaded');card('Security','You lost them','Stay out of trouble for a while','mint',3000)});
    w.on('heat',e=>{
      if(e.stars>finite(e.previous))announce('Security level '+e.stars+' of 5',true);
      else if(!e.stars)announce('Security has given up');
    });
    w.on('tool',e=>{
      const more=drawTools(w,e.id);
      if(more)reveal(el.toolStrip,1700);
      reveal(el.tool,3600);
      if(!/hands|fist/.test(e.id||''))suggest('soaker');
      announce(e.name||'');
    });
    for(const type of ['refill','dry'])w.on(type,()=>reveal(el.tool,2600));
    w.on('mount',()=>{add('drives');suggest('ride')});
    w.on('crash',e=>{if(w.journey.riding&&(e.vehicle==null||e.vehicle===w.journey.ride))add('crashes')});
    w.on('stunt',e=>{
      add('stunts');
      stats.air=Math.max(stats.air,finite(e.air));
      const parts=[];
      if(e.air>.05)parts.push(e.air.toFixed(1)+' s in the air');
      // Radians, unless the number can only be degrees.
      const spin=Math.abs(finite(e.spin)),degrees=round((spin>13?spin:spin*180/Math.PI)/90)*90;
      if(degrees>=180)parts.push(degrees+'° spin');
      callout(e.title??(degrees>=360?'Full spin':e.air>1?'Big air':'Clean landing'),
        parts.concat(e.score?'+'+count(e.score):[]).join(' · '),2400);
    });
    let payout=null;
    w.on('visitCrew',()=>tab('phone','crew'));
    w.on('upgrade',e=>{
      const item=w.byId.crew?.list?.().find(o=>o.id===e.id);
      if(item){callout('Upgrade fitted',item.title);announce(item.title+' · '+item.detail)}
    });
    w.on('payout',e=>{payout=e});
    // The last flip can finish the step before the next rendered frame.
    // Announce the new lamps while the board is still the current task.
    w.on('switch',()=>circuitPanel(w.byId.jobs?.current?.circuit));
    w.on('incident',e=>{
      if(w.byId.jobs?.running)return;
      if(e.state==='started'||e.state==='step')announce(e.title+' · '+e.objective);
      else if(e.state==='done')card('Incident resolved',e.title,e.reward?'+'+count(e.reward)+' coins':'','mint');
      else if(e.state==='failed')card('Incident failed',e.title,e.objective,'coral');
      else if(e.state==='gone')callout('Incident over',e.title);
    });
    w.on('job',e=>{
      if(dialogue&&(['done','failed'].includes(e.state)||e.state==='step'&&!w.byId.jobs?.active?.talk?.active))endDialogue();
      const contract=e.contract||w.byId.jobs?.active?.def?.contract||
        e.state!=='step'&&w.byId.jobs?.list?.().some(o=>o.id===e.id&&o.contract);
      const kind=contract?'Contract':'Job';
      const paid=e.state==='done'&&payout?.job===e.id?payout.amount:e.reward;
      const pay=paid?'+'+count(typeof paid==='object'?paid.cash??0:paid):'';
      if(e.state!=='step')payout=null;
      // Input can finish a job between renders. Retire the old prompt,
      // directions and choices in the same turn as the result.
      if(e.state==='done'||e.state==='failed'){
        el.interact.hidden=true;
        flag(el.beacon,'on',false);
        state.target=state.options=null;
        if(lastTarget){lastTarget=null;setObjective(null)}
        put('options','',()=>{el.options.hidden=true;el.options.replaceChildren()});
        if(!w.byId.jobs?.current)put('task',false,()=>{el.objective.hidden=true});
        taskKey='';
      }
      started=0;
      if(e.state==='started'){
        afterShot=null;
        el.card.classList.remove('on');
        started=e.resumed?0:performance.now()+2400;
        announce(kind+(e.resumed?' resumed. ':' started. ')+e.title+'. '+e.objective);
      }else if(e.state==='step')announce(e.objective??'');
      else if(e.state==='done'){add('jobs');card(kind+' complete',e.title??'',pay,'gold',3200)}
      else if(e.state==='failed'){
        const reason=e.reason??w.byId.jobs?.current?.reason??e.objective??'';
        if(w.byId.jobs?.current)announce(kind+' failed. '+reason,true);
        else if(reason!=='Left Free Roam')card(kind+' ended',e.title??'',reason,'coral',2600);
      }
    });
    w.on('game',e=>{
      const booth=Object.hasOwn(stallControls,e.id);
      if(/^(start|started)$/.test(e.state)){
        afterShot=null;
        // The ref already announces the bout. Keep the centre clear for the first punch.
        if(booth){
          el.card.classList.remove('on');
          announce([e.title,stallHint(e.id),w.byId.games?.current?.objective].filter(Boolean).join('. '));
        }else if(e.id!=='boxing')card('Game on',e.title??w.byId.games?.current?.title??'','','violet',1700);
        return;
      }
      if(!/^(done|finish|finished|won|over|end|ended|complete|failed|lost)$/.test(e.state))return;
      add('games');
      const best=e.improved??(e.best!=null&&e.score!=null&&e.best===e.score);
      const prize=e.reward?'+'+count(e.reward):booth?(e.medal?'Prize refills soon':'Reach bronze to earn coins'):'';
      const show=()=>card(best?'New personal best':/fail|lost/.test(e.state)?'So close':'Final score',e.title??w.byId.games?.current?.title??'',
        [e.score!=null?'Score '+(typeof e.score==='number'?count(e.score):e.score):'',e.medal?e.medal[0].toUpperCase()+e.medal.slice(1)+' medal':'',
          prize].filter(Boolean).join(' · '),/fail|lost/.test(e.state)?'coral':'violet',4400,booth);
      // Scores and rewards are already saved. Leave the target visible
      // until the simulated throw has landed, including in slow frames.
      if(booth&&w.byId.games?.stalls?.busy)afterShot=show;
      else show();
    });
    w.on('collect',e=>{
      callout((e.kind?e.kind[0].toUpperCase()+e.kind.slice(1):'Found')+(e.total?' '+e.count+' / '+e.total:''),e.count===e.total&&e.total?'All found':'Collected',2400);
      announce((e.kind||'Item')+' '+(e.count??'')+(e.total?' of '+e.total:'')+' found');
    });
    w.on('buy',e=>{delete shown.inventory;callout('Yours now',e.title??{outfit:'New outfit',paint:'Fresh paint',upgrade:'Upgrade fitted',property:'A place of your own'}[e.kind]??'',2400)});
    w.on('venue',e=>{
      const name=w.byId.island?.venues?.find(v=>v.id===e.id)?.name??e.id;
      callout(name,e.control,2600);announce(name+' · '+e.control);
    });
    w.on('power',e=>announce(e.state==='dark'?'Island blackout':e.state+' power'));
    w.on('say',say);
  }

  // A crosshair turns gold on a person. The systems may name their target.
  const nearby=[];
  function scan(w,camera,W,H){
    const s=w.byId.soakers,b=w.byId.brawl;
    if(s?.target!==undefined)return !!s.target;
    if(b?.target)return true;
    const j=w.journey,test=(x,y,z)=>{
      project(camera,x,y+.13,z,W,H,spot);
      return spot.ahead&&Math.hypot(spot.x-W/2,spot.y-H/2)<26+60/(1+4*Math.hypot(x-j.x,z-j.z));
    };
    for(const p of w.puppets?.list??[])if(p.visible&&Math.hypot(p.x-j.x,p.z-j.z)<3.4&&test(p.x,p.y,p.z))return true;
    nearby.length=0;
    const guests=w.guests?.around?.(j.x-1.1*Math.sin(j.yaw),j.z-1.1*Math.cos(j.yaw),1.3,j.y,nearby)??[];
    for(const p of guests)if(test(p.x,finite(p.y,j.y),p.z))return true;
    return false;
  }
  function drawAim(w,now){
    const j=w.journey,first=!!j.first&&j.walking,firing=!!w.held?.attack;
    const on=!state.down&&(state.aim>.3||state.wet&&(first||firing))&&(j.walking||state.riding&&state.aim>.3);
    flag(el.reticle,'on',on);
    if(!on)return;
    const camera=renderer?.()?.camera,W=el.roamHud.clientWidth,H=el.roamHud.clientHeight;
    if(camera&&now-scanAt>85){scanAt=now;onTarget=scan(w,camera,W,H)}
    flag(el.reticle,'target',onTarget);
    flag(el.reticle,'struck',now-hitAt<150);
    flag(el.reticle,'dry',state.wet&&state.water<.005);
    flag(el.reticle,'bare',!state.wet);
    const spread=7+9*(1-clamp(state.aim))+Math.min(7,9*j.speed)+(firing?4:0)+26*finite(w.lens.kick);
    put('spread',round(spread),v=>el.reticle.style.setProperty('--spread',v+'px'));
    put('ring',round(100*state.water),v=>el.reticle.style.setProperty('--level',v));
  }
  // The goal floats in the world while it is in view. Otherwise an arrow on
  // an ellipse around the centre points to it, clear of the corners.
  const goal={};
  function drawGoal(w,now){
    const t=state.target,j=w.journey,camera=renderer?.()?.camera;
    const far=t?Math.hypot(t.x-j.x,t.z-j.z):0;
    const reached=w.offer?.speaker??w.offer?.switchPost;
    const arrived=t&&reached&&t.x===reached.x&&t.z===reached.z;
    const on=!!t&&!!camera&&!arrived&&Number.isFinite(t.x)&&Number.isFinite(t.z)&&far>(state.task==='job'?.1:.3);
    if(!on){flag(el.beacon,'on',false);return}
    // On a restored checkpoint the HUD can still be hidden on the
    // first frame. A zero-radius projection would put the arrow at (0,0).
    const W=el.roamHud.clientWidth,H=el.roamHud.clientHeight;
    if(!W||!H){flag(el.beacon,'on',false);return}
    const y=Number.isFinite(t.y)?t.y:Math.max(w.field?.floor?.(t.x,t.z)??0,.02);
    project(camera,t.x,y+.33,t.z,W,H,goal);
    const cx=W/2,cy=H*.47,rx=Math.min(W*.37,430),ry=Math.min(H*.25,240);
    let x=goal.x,Y=goal.y,turn=0;
    // Keep the floating marker out from under the header and the controls.
    const inside=goal.inside&&(((x-cx)/(W*.44))**2+((Y-cy)/(H*.33))**2<1);
    if(!inside){
      const a=Math.atan2((Y-cy)/ry,(x-cx)/rx);
      x=cx+rx*Math.cos(a);Y=cy+ry*Math.sin(a);
      turn=Math.atan2(Y-cy,x-cx)+Math.PI/2;
    }
    if(!Number.isFinite(x+Y)){flag(el.beacon,'on',false);return}
    // At the gate the first job is directly behind the radar on short
    // screens. Point back at the real target from just outside the dial.
    let beside=false;
    if(W>H&&H<=570&&x<165&&Y<200&&el.dial.offsetWidth){
      const edge=el.dial.offsetLeft+el.dial.offsetWidth;
      if(x<edge+36&&Y<el.dial.offsetTop+el.dial.offsetHeight+36){
        beside=true;
        x=Math.max(x,edge+24);
        Y=Math.max(Y,Math.min(125,H*.52));
        turn=Math.atan2(goal.y-Y,goal.x-x)+Math.PI/2;
      }
    }
    flag(el.beacon,'on',true);
    flag(el.beacon,'beside',beside);
    flag(el.beacon,'edge',!inside||beside);
    el.beacon.style.transform='translate('+x.toFixed(1)+'px,'+Y.toFixed(1)+'px)';
    put('goalTurn',turn.toFixed(2),v=>el.beacon.style.setProperty('--turn',v+'rad'));
    put('goalFar',round(far*8/(far>6?5:1))*(far>6?5:1),v=>text(el.beacon.children[1],v+' m'));
  }
  // The route to the goal on the radar. Follow a moving one at a slow pace,
  // because a new destination costs a search of the whole island.
  function route(now){
    const t=state.target;
    if(!t||!Number.isFinite(t.x)||!Number.isFinite(t.z)){
      if(lastTarget){lastTarget=null;setObjective(null)}
      return;
    }
    if(lastTarget&&lastTarget.title===state.title&&lastTarget.sea===!!t.sea){
      const moved=Math.hypot(t.x-lastTarget.x,t.z-lastTarget.z);
      if(!moved||lastTarget.step===state.objective&&(moved<.12||now-targetAt<1800&&moved<3))return;
    }
    lastTarget={x:t.x,z:t.z,title:state.title,step:state.objective,sea:!!t.sea};targetAt=now;
    setObjective({x:t.x,z:t.z,sea:t.sea,name:state.title});
  }

  function stallHint(id){
    const pad=document.body.classList.contains('gamepad'),touch=!pad&&matchMedia('(pointer:coarse)').matches;
    if(id==='danceoff')return pad||touch?'Left stick':hint('{w} {a} {s} {d}');
    return (touch?'Tap':labelFor('f',pad))+' to '+stallControls[id].verb;
  }
  function circuitPanel(board){
    const key=board?[board.letters,board.lit,board.goal].join('/'):'';
    put('switches',key,()=>{
      const status=renderSwitchboard(el.switchboard,board);
      if(status)announce(status);
    });
  }
  function drawTask(now){
    const on=!!state.task;
    circuitPanel(state.circuit);
    put('task',on,v=>{el.objective.hidden=!v});
    put('timing',state.timing,v=>{
      if(v)el.objective.dataset.timing=v;
      else delete el.objective.dataset.timing;
    });
    if(!on){taskKey='';return}
    const rec=state.recording;
    let action='';
    if(rec)action=!rec.left?'Recorded':rec.rolling?'Recording':'Hold still';
    put('taskKind',state.task+state.failed+state.contract+action+state.stall,()=>{
      el.objective.dataset.mood=state.failed?'coral':state.task==='incident'||rec?.rolling?'mint':state.task==='job'?'gold':'violet';
      const symbol=rec?(rec.left?'pulse':'check'):state.contract?'flag':state.task==='incident'?'alert':state.task==='job'?'jobs':stallControls[state.stall]?.icon??'games';
      task.mark.innerHTML=icon(symbol,21);
      // Announce a change of state once, never every second of a take.
      if(rec)announce(action+' · '+rec.name);
    });
    const kind=state.contract?'Contract':'Job';
    const heading=state.failed?kind+' failed':state.task==='job'&&now<started?kind+' started':
      state.contract?'Contract':state.task==='incident'?'Incident':'';
    text(task.title,(heading?heading+' · ':'')+state.title);
    let detail=rec?action+' · '+rec.name:state.circuit?.text??state.objective;
    if(state.stall)detail=stallHint(state.stall)+' · '+detail;
    if(state.failed&&!state.options)detail+=(detail?' · ':'')+'Retrying…';
    text(task.text,detail);
    const key=state.title+(rec?state.objective:detail);
    if(key!==taskKey){taskKey=key;restart(el.objective,'fresh')}
    const tally=state.total>1&&state.progress!=null?count(state.progress)+' / '+count(state.total):
      state.score!=null?(typeof state.score==='number'?count(state.score):String(state.score)):'';
    const time=rec?(rec.left?rec.left+' s':''):state.failed?'':state.timer!=null?countdown(state.elapsed?Math.floor(state.timer):state.timer):'';
    const points=state.stall&&time&&tally;
    text(task.time,points?time+'\n'+tally+(state.score===1?' pt':' pts'):
      time&&tally?time+'  ·  '+tally:time||tally);
    put('taskTime',!!(time||tally),v=>{task.time.hidden=!v});
    flag(el.objective,'late',!state.failed&&!state.elapsed&&state.timer!=null&&state.timer<=10);
    const share=state.meter??state.cargo??(state.total>0&&state.progress!=null?clamp(state.progress/state.total):
      state.progress!=null&&state.progress<=1?clamp(state.progress):null);
    put('taskBar',share!=null&&!state.failed,v=>{task.bar.hidden=!v});
    if(share!=null)put('taskShare',round(share*200)/200,v=>{task.bar.value=v});
    flag(el.objective,'cargo',state.cargo!=null);
  }
  function drawOptions(){
    const list=state.options;
    const pad=document.body.classList.contains('gamepad');
    const answer=i=>pad&&i<4?labelFor(['u','z','r','v'][i],true):labelFor(String(i+1));
    put('options',list?list.map((o,i)=>answer(i)+(o.label??o)).join('|'):'',v=>{
      el.options.hidden=!v;
      el.options.replaceChildren(...(list||[]).slice(0,4).map((o,i)=>{
        const b=document.createElement('button');
        b.type='button';b.className='surface';b.innerHTML='<kbd>'+answer(i)+'</kbd><span></span>';
        text(b.lastElementChild,o.label??String(o));
        b.onclick=()=>choose(i);
        return b;
      }));
      if(v)announce('Choose: '+list.map((o,i)=>answer(i)+', '+(o.label??o)).join('. '));
    });
  }

  function status(j,arrival){
    const w=world();
    if(!active||!w)return;
    bind(w);
    if(afterShot&&!w.byId.games?.stalls?.busy)afterShot();
    const now=performance.now(),dt=Math.min(.2,(now-last)/1000||0);
    last=now;
    readHud(w,state);
    state.talking=w.lens?.focus!=null;
    put('talking',state.talking,v=>document.body.classList.toggle('talking',v));
    const run=w.byId.jobs?.active;
    if(spokenLine&&run?.talk?.line!==spokenLine)speak();
    const briefing=state.talking||state.options||run?.talk?.active&&['talk','say','choose'].includes(run.data.do);
    flag(el.roamHud,'briefing',briefing);
    if(briefing&&el.roamHud.classList.contains('more'))extras(false);
    if(arrival&&!state.task&&!state.fighting){
      state.task='job';state.title=arrival.name;
      state.objective='Meet '+arrival.person+' at the gate';
      state.target=arrival;
      put('intro',state.objective,announce);
    }
    put('mail',w.byId.crew?.unread??0,n=>{
      const b=$('phoneButton');
      if(n)b.dataset.unread=n;else delete b.dataset.unread;
      b.setAttribute('aria-label',n?'Phone, '+n+' unread messages':'Phone');
    });
    const a=state.awareness,{caption,description,key}=securityCue(a,j,state.power);
    put('warning',caption,value=>{el.awareness.hidden=!value;text(el.awareness,value)});
    const attention=round(100*finite(a?.suspicion));
    put('described',description+(a&&a.state!=='clear'?'. Attention '+attention+' percent':''),v=>el.awareness.setAttribute('aria-label',v));
    put('alert',key,()=>{
      if(description)announce(description);
    });
    put('watch',a?.state??'clear',v=>el.awareness.dataset.watch=v);
    put('attention',attention,v=>el.awareness.style.setProperty('--attention',v+'%'));
    const first=!entered;
    if(first){entered=now;tipAt=now+8600;purse=null;health=state.health}
    // Health and breath circle the radar.
    put('health',round(state.health*100),v=>{
      el.healthArc.style.setProperty('--level',v);
      el.vitals.dataset.state=v<=25?'low':v<=55?'worn':'';
      if(v<=25&&health>.25)announce('Health low',true);
      el.lowHealth.style.setProperty('--fear',clamp((38-v)/38).toFixed(2));
    });
    if(state.health<health-.004){
      const e=now-struck<400?tookFrom:null,from=e?.by??e;
      if(from&&Number.isFinite(from.x)&&!isPlayer(w,from))hurtFrom(w,from.x,from.z);
      else if(e&&Number.isFinite(e.x))hurtFrom(w,e.x,e.z);
      restart(el.vitals,'jolt');
    }
    health=state.health;
    put('breath',state.stamina==null?-1:round(state.stamina*100),v=>{
      el.staminaArc.style.setProperty('--level',Math.max(0,v));
      el.vitals.classList.toggle('breathless',v<0);
    });
    flag(el.vitals,'rested',state.health===1&&(state.stamina==null||state.stamina===1));
    put('vitals',shown.health+':'+shown.breath,()=>el.vitals.setAttribute('aria-label','Health '+shown.health+' percent'+
      (shown.breath<0?'':', Stamina '+shown.breath+' percent')));
    // Money rolls towards the new balance.
    if(purse==null)purse=state.cash;
    if(purse!==state.cash){
      purse+=(state.cash-purse)*(w.reduced?1:1-Math.exp(-7.5*dt));
      if(Math.abs(state.cash-purse)<1)purse=state.cash;
    }
    put('cash',round(purse),v=>text(el.cash.children[1],count(v)));
    // Security. The stars blink once nobody has eyes on the player.
    put('stars',state.stars*2+Number(state.searching),()=>{
      const was=shown.level??0;shown.level=state.stars;
      [...el.stars.children].forEach((s,i)=>{
        if(s.tagName==='SMALL')return;
        s.classList.toggle('lit',i<state.stars);
        s.classList.toggle('new',i>=was&&i<state.stars);
      });
      el.stars.dataset.hunt=!state.stars?'':state.searching?'search':'chase';
      el.radar.dataset.hunt=el.stars.dataset.hunt;
      text(el.stars.querySelector('small'),state.searching?'Searching':'');
      el.stars.setAttribute('aria-label',state.stars?'Security level '+state.stars+' of 5'+(state.searching?', searching for you':''):'No security alert');
      if(state.stars)reveal(el.stars,Infinity);
      else if(was)reveal(el.stars,1400);
    });
    // The tool in hand.
    put('inventory',state.tool,()=>flag(el.roamHud,'single',ownedTools(w).length<2));
    put('tool',state.tool+state.toolName+state.wet+state.stall,()=>{
      const action=stallControls[state.stall];
      if(action)el.roamHud.dataset.stall=state.stall;
      else delete el.roamHud.dataset.stall;
      delete shown.waterLevel;
      el.tool.children[0].innerHTML=icon(state.toolIcon,24);
      text(el.tool.querySelector('strong'),state.toolName||'Bare hands');
      $('hit').firstElementChild.innerHTML=icon(action?.icon??state.toolIcon,30);
      $('hit').setAttribute('aria-label',action?.label??(state.wet?'Spray or throw':'Punch'));
      flag(el.tool,'wet',state.wet);
      flag(el.roamHud,'wet',state.wet);
      el.roamHud.dataset.tool=state.tool;
    });
    if(state.wet){
      put('waterLevel',state.waterName+round(state.water*100),()=>{
        const v=round(state.water*100);
        el.water.style.setProperty('--level',v);
        $('swap').style.setProperty('--level',v);
        text(el.tool.querySelector('span'),v<1?'Empty':(state.waterName?state.waterName+' · ':'')+v+'%');
        flag(el.tool,'low',v<20);
        flag(el.roamHud,'full',v>97);
      });
      put('pressureLevel',state.pressure==null?-1:round(state.pressure*50)*2,v=>{
        el.pressure.hidden=v<0;
        el.pressure.style.setProperty('--level',Math.max(0,v));
      });
      if(w.held?.attack||state.aim>.3||w.held?.reload)reveal(el.tool,2600);
      if(state.water<.14)suggest('dry');
    }else text(el.tool.querySelector('span'),'');
    // Speed.
    const moving=state.riding||state.boating&&!j.trial;
    put('ride',moving,v=>{el.speedo.hidden=!v});
    flag(el.roamHud,'riding',state.riding);
    if(moving){
      put('kmh',kmh(state.speed),v=>text(el.speedo.querySelector('b'),String(v)));
      put('speed',state.vehicle+' '+shown.kmh+' km/h',v=>el.speedo.setAttribute('aria-label',v));
      put('dial',round(100*clamp(state.speed/Math.max(.2,state.top))),v=>el.speedArc.style.setProperty('--level',v));
      put('vehicle',state.vehicle,v=>text(el.speedo.querySelector('span'),v));
      stats.topSpeed=Math.max(stats.topSpeed,kmh(state.speed));
      flag(el.roamHud,'cruising',state.riding&&state.speed>.16);
    }
    flag(el.roamHud,'floored',state.down);
    drawTask(now);
    drawOptions();
    drawAim(w,now);
    drawGoal(w,now);
    route(now);
    // Show the fighter in reach, never a passerby under the reticle.
    const foe=state.foe;
    put('opponent',foe?(foe.name||'Opponent')+' '+round(foe.health)+'/'+foe.max:'',v=>{
      el.opponent.hidden=!v;
      if(!foe)return;
      const name=foe.name||'Opponent';
      text(el.opponent,name);
      el.opponent.style.setProperty('--life',round(100*clamp(foe.health/foe.max))+'%');
      el.opponent.setAttribute('aria-label',name+', health '+round(foe.health)+' of '+foe.max);
    });
    // Combat and tutorials.
    if(now-comboAt>2300)combo=0;
    if(now-entered>45000&&w.sounds&&!w.sounds.listening)suggest('sound');
    showTip(now);
    if(now-savedAt>20000){savedAt=now;storage?.set('tally',stats)}
  }
  function start(links){
    if(links)phoneLinks=links;
    started=0;
    active=true;entered=0;last=0;
    if(world())bind(world());
    el.stars.innerHTML=Array(5).fill('<i>'+icon('star',20)+'</i>').join('')+'<small></small>';
    for(const key in shown)delete shown[key];
  }
  function end(){
    if(!active)return;
    active=false;started=0;
    document.body.classList.remove('talking');
    extras(false);
    for(const [node,timer] of timers){clearTimeout(timer);node.classList.remove('on')}
    timers.clear();
    endDialogue();afterShot=null;clearTimeout(cardTimer);clearTimeout(newsTimer);
    newsTimer=0;news.length=waitingTips.length=0;
    for(const id of ['spoken','card','reticle','beacon'])el[id].classList.remove('on');
    el.objective.hidden=el.speedo.hidden=el.options.hidden=true;
    delete el.radar.dataset.hunt;
    if(lastTarget){lastTarget=null;setObjective(null)}
    storage?.set('tally',stats);
  }
  const saveTally=()=>{if(active)storage?.set('tally',stats)};
  window.addEventListener('pagehide',saveTally);

  // Touch screens swap the action buttons for the camera and other extras.
  function extras(open){
    el.roamHud.classList.toggle('more',open);
    el.moreTools.setAttribute('aria-expanded',String(open));
    el.moreTools.setAttribute('aria-label',open?'Fewer actions':'More actions');
    el.moreTools.innerHTML=icon(open?'close':'more');
  }
  el.moreTools.onclick=()=>extras(!el.roamHud.classList.contains('more'));
  const closeExtras=()=>{if(el.roamHud.classList.contains('more'))extras(false)};
  $('roamTools').addEventListener('click',closeExtras);
  function dispose(){
    end();
    window.removeEventListener('pagehide',saveTally);
    $('roamTools').removeEventListener('click',closeExtras);
    el.moreTools.onclick=null;
    el.options.replaceChildren();
    clearTimeout(deltaTimer);
  }

  let phone,phoneLinks;
  function openPhone(panel,page){
    phone??=phoneUI({world,tab,dismiss,toast,pin:setWaypoint,stats,
      relearn(){seen.clear();storage?.set('hints',[]);entered=performance.now();tipAt=entered+1500}});
    if(phoneLinks)phone.connect(phoneLinks);
    phone.open(panel,page);
  }
  return {start,end,dispose,status,choose,phone:openPhone,back:()=>phone?.back()??false,move:key=>phone?.move(key)??false,focus:()=>phone?.focus(),state,stats};
}
