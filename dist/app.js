import {stages} from './data.js';
import {routes,scenes,lighting,preview,preset} from './preview.js';
import {Radio} from './radio.js';
import {icon} from './icons.js';
import {schedule} from './schedule.js';
import {gestures,markerLayout,mapTap} from './controls.js';

const $=id=>document.getElementById(id);
const doc=document,body=doc.body,canvas=$('island'),panel=$('panel'),pop=$('pop'),seek=$('seek');
const storage={
  get(key){try{return JSON.parse(localStorage.getItem('tmr.'+key))}catch{return null}},
  set(key,v){try{localStorage.setItem('tmr.'+key,JSON.stringify(v));return true}catch{return false}}
};
const inRange=(value,allowed,def)=>allowed.includes(value)?value:def;
const reducedMedia=matchMedia('(prefers-reduced-motion: reduce)');
const config={
  dusk:inRange(storage.get('dusk'),[true,false],true),
  quality:inRange(storage.get('quality'),['auto','0','1','2'],'auto'),
  tracing:inRange(storage.get('tracing'),[true,false],true),
  motion:inRange(storage.get('motion'),[true,false],!reducedMedia.matches),
  labels:inRange(storage.get('labels'),[true,false],true),
  sync:inRange(storage.get('sync'),[true,false],true)
};
const stageIcons=['sun','leaf','wave','petal','gem'];
const shotNames=['Front','Crowd','Wide','Aerial'];
const shotIcons=['camera','person','wide','aerial'];
let {stage,shot,light}=preset(config.dusk);
let view=null,still=false;
const poster=()=>preview(stage,shot,light,pins);
function shareView(){
  if(stage<0)return;
  const time=Object.keys(lighting).find(k=>lighting[k]===light);
  history.replaceState({},'','#'+routes[stage]+'/'+time+(shot?'/'+scenes[shot]:''));
}
let lastFocus,menuFocus,toastId,hideId,dragging=false,mutedVolume=.72;
const clicks=(id,handle)=>$(id).addEventListener('click',handle);
const press=(el,on)=>el.setAttribute('aria-pressed',String(on));
function decorate(el=doc){
  for(const i of el.querySelectorAll('[data-i]'))i.innerHTML=icon(i.dataset.i);
}
function label(button,text){
  button.title=text;button.setAttribute('aria-label',text);
}
function hideToast(){
  clearTimeout(toastId);
  $('toast').classList.remove('visible');
}
function toast(message){
  clearTimeout(toastId);
  const node=$('toast');
  node.textContent=message;node.classList.add('visible');
  toastId=setTimeout(()=>node.classList.remove('visible'),2450);
}
function showLoader(on){
  $('loading').hidden=!on;
}
function activate(){
  if(still)return;
  body.classList.add('ready');
  showLoader(false);
}
function explored(){
  body.classList.add('explored');
}
function wake(){
  if(!body.classList.contains('clean'))return;
  clearTimeout(hideId);body.classList.remove('inactive');
  hideId=setTimeout(()=>body.classList.add('inactive'),1700);
}
function clean(enable){
  dismiss();closeMenu();
  body.classList.toggle('clean',enable);
  $('restore').hidden=!enable;
  wake();
  if(!enable){body.classList.remove('inactive');pins.measure()}
}
function tag(el,name){
  el.innerHTML=icon(name);
}
decorate();
const radio=new Radio({onChange:playback});
const lastVolume=storage.get('volume');
if(Number.isFinite(lastVolume))radio.volume=lastVolume;
const book=schedule({panel,storage,toast,visit,tab,radio,play});
const markerButtons=stages.map((s,i)=>{
  const b=doc.createElement('button');
  b.className='pin';b.style.setProperty('--c',s.hue);
  b.innerHTML=icon(stageIcons[i],19)+'<span>'+s.name+'</span>';
  b.title='Visit '+s.name;
  b.setAttribute('aria-label','Visit '+s.name);
  b.onclick=()=>visit(i);
  $('markers').append(b);
  return b;
});
for(const b of [...markerButtons,...$('mapTools').querySelectorAll('button')])mapTap(b);
const pins=markerLayout(markerButtons,$('north').querySelector('svg'));
const album=i=>i===0?'assets/record.webp':'assets/album-'+i+'.webp';

function cover(i){return '<div class="album"><img src="'+album(i)+'" alt=""></div>'}
function playback(){
  const active=radio.playing,ready=!!radio.active;
  const title=stages[radio.index].track;
  body.classList.toggle('playing',ready);
  body.classList.toggle('busy',active&&!ready);
  if(active)body.classList.add('played');
  $('cover').src=album(radio.index);
  $('song').textContent=title;
  label($('toggle'),(active?'Pause ':'Play ')+title);
  tag($('toggle'),active?'pause':'play');
  book.refreshMusic();
  for(const b of pop.querySelectorAll('[data-track]')){
    const i=Number(b.dataset.track);
    press(b,i===radio.index);
    b.querySelector('i').innerHTML=i===radio.index?icon(active?'pause':'play',17):'';
  }
  progress();
}
function skipError(err){
  console.warn('Island Radio',err);
  toast('Couldn’t start audio. Tap play to retry.');
}
function play(i=radio.index){
  if(radio.playing&&i===radio.index)radio.pause();
  else radio.play(i).catch(skipError);
}
function progress(){
  if(dragging)return;
  const fraction=radio.position/radio.duration;
  seek.value=Math.floor(fraction*1000);
  seek.style.setProperty('--progress',fraction*100+'%');
  seek.setAttribute('aria-valuetext',duration(radio.position)+' of '+duration(radio.duration));
}
function duration(s){
  return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
}
function setVolume(v){
  radio.volume=v;storage.set('volume',v);
  const input=$('volume');
  if(!input)return;
  input.value=v*100;input.style.setProperty('--progress',v*100+'%');
  label($('mute'),v===0?'Unmute radio':'Mute radio');
  tag($('mute'),v===0?'mute':'volume');
}
seek.addEventListener('input',()=>{
  dragging=true;
  seek.style.setProperty('--progress',seek.value/10+'%');
  seek.setAttribute('aria-valuetext',duration(seek.value/1000*radio.duration));
});
seek.addEventListener('change',()=>{
  dragging=false;radio.seek(seek.value/1000*radio.duration).catch(skipError);
});
seek.addEventListener('pointercancel',()=>{dragging=false});
setInterval(()=>{if(radio.active&&!doc.hidden)progress()},200);
clicks('toggle',()=>play());
clicks('next',()=>radio.next().catch(skipError));
clicks('prev',()=>radio.previous().catch(skipError));
function lamp(mode,remember=false){
  light=mode;
  if(remember){
    config.dusk=mode!=='day';
    storage.set('dusk',config.dusk);
  }
  poster();
  view?.dusk(mode!=='day');
  view?.cue(mode==='blue'?'blue':config.sync&&mode!=='day'?'music':'gold');
  const b=$('theme'),multiple=stage===0;
  label(b,multiple?'Stage lighting':mode==='day'?'Switch to dusk':'Switch to daylight');
  tag(b,multiple?(mode==='day'?'sun':mode==='gold'?'sunset':'moon'):mode==='day'?'moon':'sun');
  if(multiple)b.setAttribute('aria-expanded',pop.dataset.open==='theme'?'true':'false');
  else b.removeAttribute('aria-expanded');
  body.classList.toggle('day',mode==='day');
}
function setOption(key,val){
  config[key]=val;storage.set(key,val);
  if(key==='motion'){
    view?.motion(val);
    body.classList.toggle('reduced',!val);
  }
  if(key==='labels'){$('markers').hidden=!val;pins.measure();poster()}
  if(key==='tracing'){view?.tracing(val);traceStatus(val?canvas.dataset.tracing==='on'?'on':'loading':'off')}
  if(key==='quality')view?.quality(val);
  if(key==='sync'){view?.sync(val);lamp(light)}
}
function visit(i=-1,update=true,pov=0,mode=config.dusk?'gold':'day'){
  closeMenu();
  dismiss();
  clean(false);
  const changed=stage!==i;
  if(i!==stage&&update){
    const to=i===-1?location.pathname+location.search:'#'+routes[i];
    history.pushState({},'',to);
  }
  stage=i;shot=pov;
  const st=stages[i];
  body.dataset.view=st?'stage':'map';
  doc.title='TMR Lands — '+(st?st.name:'Festival Island');
  canvas.setAttribute('aria-label',st?st.name+'. Drag to orbit or scroll to zoom. Press Escape to return to the island.':'Interactive festival island. Drag to rotate, scroll to zoom or select a stage.');
  canvas.style.cursor='';
  $('camera').querySelector('span').textContent=shotNames[shot];
  if(st){
    $('venue').style.setProperty('--c',st.hue);
    $('venue').innerHTML=icon(stageIcons[i],19)+'<span>'+st.name+'</span>'+icon('down',16);
    $('venue').setAttribute('aria-label','Switch stage, currently '+st.name);
    Promise.resolve(radio.tune(i)).catch(skipError);
    label($('program'),st.name+' lineup');
  }
  view?.focus(i,shot);
  lamp(mode);
  if(update&&changed&&doc.activeElement.matches(':focus-visible'))(st?$('back'):markerButtons[0]).focus({preventScroll:true});
}
const back=()=>visit(-1);
function camera(index){
  shot=index;
  view?.focus(stage,index);
  poster();shareView();
  $('camera').querySelector('span').textContent=shotNames[index];
}
const rayNotes={
  on:'Live reflections and stage shadows. Turn off for smoother movement.',
  loading:'Preparing the 3D lighting data…',
  off:'Live reflections and stage shadows are off. Baked lighting stays on.',
  unavailable:'Using baked lighting. Live rays are unavailable in this view.'
};
function traceStatus(state){
  const note=panel.querySelector('[data-pref="tracing"] small');
  if(note)note.textContent=rayNotes[state];
}
function settings(){
  const choices=['Auto','Lite','High','Ultra'];
  const variant=['auto','0','1','2'];
  const descriptions=['Adapts to your display and frame rate.','Caches scenery for smoother movement.','Adds contact shadows and glow on supported displays.','Sharpest image and the most detailed crowd.'];
  const toggle=(k,name,text)=>`<button role="switch" aria-checked="${config[k]}" data-pref="${k}" class="setting"><span><b>${name}</b><small>${text}</small></span><i></i></button>`;
  const touch=matchMedia('(pointer: coarse)').matches;
  panel.insertAdjacentHTML('beforeend',`
    <div class="scroller">
      ${still?'<div class="sect"><h3>Gallery view</h3><p>3D graphics are unavailable here. You can still explore the stage views, play music and plan your weekend.</p></div>':
       '<div class="sect"><h3>Graphics quality</h3><div class="segmented" role="group" aria-label="Graphics quality">'+choices.map((v,i)=>'<button data-quality="'+variant[i]+'" aria-pressed="'+(config.quality===variant[i])+'">'+v+'</button>').join('')+'</div><p id="qualityNote">'+descriptions[variant.indexOf(config.quality)]+'</p></div>'}
      ${still?'':toggle('tracing','Ray tracing',rayNotes[config.tracing?canvas.dataset.tracing||'loading':'off'])}
      ${still?'':toggle('motion','Motion','Animate the crowd, water and stage effects.')}
      ${still?'':toggle('labels','Stage labels','Show stage names on the island map.')}
      ${still?'':toggle('sync','Music sync','Follow the beat and lighting cues on MainStage.')}
      <div class="guide sect">
        <h3>${icon('compass',19)}Island guide</h3>
        <dl>
          <div><dt>Visit a stage</dt><dd>${touch?'Tap':'Click'} its name</dd></div>
          ${still?'':'<div><dt>Orbit</dt><dd>'+(touch?'Drag with one finger':'Drag or use arrow keys')+'</dd></div><div><dt>Zoom</dt><dd>'+(touch?'Pinch':'Scroll or use + / −')+'</dd></div><div><dt>Pan</dt><dd>'+(touch?'Drag with two fingers':'Shift + drag or W A S D')+'</dd></div>'}
          <div><dt>Switch view</dt><dd>${touch?'Camera menu':'1–4 while at a stage'}</dd></div>
          <div><dt>Hide controls</dt><dd>${touch?'Eye button':'H'}</dd></div>
          <div><dt>Play or pause</dt><dd>${touch?'Radio button':'Space'}</dd></div>
          <div><dt>Save a set</dt><dd>Heart in Lineup</dd></div>
        </dl>
      </div>
      <div class="about sect">
        <span class="eyebrow">TMR Lands</span>
        <p>An independent festival island inspired by the Consciencia MainStage at Tomorrowland Thailand 2026. The stage was modeled from photos. The island, artist lineup and music are fictional. Saved sets stay on this device.</p>
        <a href="https://press.thailand.tomorrowland.com/media/album/32d39b78-2562-47e8-a7a6-cf5155c94144" target="_blank" rel="noopener noreferrer">Official photo gallery</a>
      </div>
    </div>`);
  const note=$('qualityNote');
  for(const el of panel.querySelectorAll('[data-quality]'))el.onclick=()=>{
    const v=el.dataset.quality;
    setOption('quality',v);
    for(const b of panel.querySelectorAll('[data-quality]'))press(b,b===el);
    note.textContent=descriptions[variant.indexOf(v)];
  };
  for(const el of panel.querySelectorAll('[data-pref]'))el.onclick=()=>{
    const val=!config[el.dataset.pref];
    el.setAttribute('aria-checked',val);
    setOption(el.dataset.pref,val);
  };
}

function tabs(current){
  for(const b of doc.querySelectorAll('[data-tab]'))press(b,b.dataset.tab===(current||'map'));
}
function dismiss(){
  if(panel.hidden)return;
  hideToast();
  delete body.dataset.panel;
  panel.hidden=$('scrim').hidden=true;
  panel.replaceChildren();
  tabs('map');
  lastFocus?.focus({preventScroll:true});
  lastFocus=null;
}
function tab(name){
  hideToast();closeMenu();
  if(name==='map'||body.dataset.panel===name){dismiss();return}
  const st=name==='lineup'&&stage>=0?stages[stage]:null;
  const title=st?st.name:name==='plan'?'My Plan':name==='guide'?'Settings':'Lineup';
  const graphic=st?stageIcons[stage]:name==='guide'?'settings':name;
  if(panel.hidden)lastFocus=doc.activeElement;
  panel.setAttribute('aria-label',title);
  panel.style.setProperty('--accent',st?.hue||'var(--gold)');
  panel.innerHTML='<div class="headline"><div>'+icon(graphic,23)+'<h2>'+title+'</h2></div><button id="dismiss" aria-label="Close panel" class="dismiss">'+icon('close',19)+'</button></div>';
  body.dataset.panel=name;
  if(name==='guide')settings();
  else book.setup(name,st?stage:-1);
  clicks('dismiss',dismiss);
  panel.hidden=$('scrim').hidden=false;
  tabs(name==='guide'?null:name);
  panel.focus({preventScroll:true});
}
function closeMenu(focus=false){
  if(pop.hidden)return;
  pop.hidden=true;
  delete pop.dataset.open;pop.replaceChildren();
  if(menuFocus){
    menuFocus.setAttribute('aria-expanded','false');
    if(focus)menuFocus.focus({preventScroll:true});
    menuFocus=null;
  }
}
function menu(key,title,markup){
  hideToast();
  if(pop.dataset.open===key){closeMenu(true);return false}
  dismiss();closeMenu();
  menuFocus=$(key);menuFocus.setAttribute('aria-expanded','true');
  pop.setAttribute('aria-label',title);
  pop.dataset.open=key;
  pop.innerHTML='<h2 class="eyebrow">'+title+'</h2>'+markup;
  pop.hidden=false;
  pop.focus({preventScroll:true});
  return true;
}
function option(iconKey,text,value,selected,c){
  return `<button class="opt" data-value="${value}" aria-pressed="${selected}"${c?' style="--c:'+c+'"':''}>${icon(iconKey,19)}${text}${selected?icon('check',17):''}</button>`;
}
clicks('tune',()=>{
  const trackList=stages.map((s,i)=>
    `<button class="opt track-opt" aria-pressed="${i===radio.index}" data-track="${i}">${cover(i)}<span><b>${s.track}</b><small>${s.name} · ${s.genre}</small></span><i></i></button>`).join('');
  const show=menu('tune','Island Radio',trackList+'<div class="vol"><button id="mute" aria-label="Mute radio"></button><input type="range" min="0" max="100" value="77" id="volume" aria-label="Radio volume"></div>');
  if(!show)return;
  playback();setVolume(radio.volume);
  $('volume').oninput=()=>setVolume($('volume').valueAsNumber*.01);
  clicks('mute',()=>{
    if(radio.volume>0){mutedVolume=radio.volume;setVolume(0)}
    else setVolume(mutedVolume);
  });
});
clicks('venue',()=>menu('venue','Visit a stage',stages.map((s,i)=>option(stageIcons[i],s.name,i,stage===i,s.hue)).join('')));
clicks('camera',()=>menu('camera','Camera view',shotNames.map((s,i)=>option(shotIcons[i],s,i,shot===i)).join('')));
clicks('theme',()=>{
  if(stage===0){
    menu('theme','Stage lighting',[['sun','Daylight','day'],['sunset','Sunset','gold'],['moon','Midnight','blue']].map(([ic,n,v])=>option(ic,n,v,light===v)).join(''));
  }else{
    dismiss();closeMenu();
    lamp(light==='day'?'gold':'day',true);shareView();
  }
});
pop.addEventListener('click',e=>{
  const b=e.target.closest('button.opt');
  if(!b)return;
  if(b.dataset.track!==undefined){play(Number(b.dataset.track));return}
  const v=b.dataset.value,key=pop.dataset.open;
  closeMenu(true);
  if(key==='theme'){lamp(v,true);shareView()}
  if(key==='venue')visit(Number(v));
  if(key==='camera')camera(Number(v));
});
doc.addEventListener('pointerdown',e=>{
  if(!pop.hidden&&!pop.contains(e.target)&&!menuFocus?.contains(e.target))closeMenu();
},true);
clicks('scrim',dismiss);
clicks('help',()=>tab('guide'));
clicks('program',()=>tab('lineup'));
clicks('home',()=>{back();body.classList.remove('explored')});
clicks('back',back);
clicks('clean',()=>clean(true));
clicks('restore',()=>clean(false));
clicks('north',()=>{explored();view?.north()});
clicks('more',()=>{explored();view?.zoom(1.288)});
clicks('less',()=>{explored();view?.zoom(1/1.288)});
clicks('fit',()=>{explored();view?.reset()});
for(const b of doc.querySelectorAll('[data-tab]'))b.onclick=()=>tab(b.dataset.tab);
function fullButton(){
  const active=!!doc.fullscreenElement;
  label($('full'),active?'Exit full screen':'Full screen');
  tag($('full'),active?'shrink':'expand');
}
if(!doc.fullscreenEnabled)$('full').hidden=true;
clicks('full',async()=>{
  try{if(doc.fullscreenElement)await doc.exitFullscreen();else await $('app').requestFullscreen()}
  catch{toast('Full screen isn’t available in this window.')}
});
doc.addEventListener('fullscreenchange',fullButton);
doc.addEventListener('pointermove',wake,{passive:true});
function trap(e,area){
  if(e.key!=='Tab')return;
  const list=[...area.querySelectorAll('button:not(:disabled),input,select,a[href]')].filter(n=>n.getClientRects().length);
  const i=list.indexOf(doc.activeElement);
  if(!list.length)return;
  if(i<0||e.shiftKey&&i===0||!e.shiftKey&&i===list.length-1){
    e.preventDefault();list[e.shiftKey?list.length-1:0].focus();
  }
}
doc.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  const key=e.key.toLowerCase();
  if(key==='escape'){
    if(!pop.hidden)closeMenu(true);
    else if(!panel.hidden)dismiss();
    else if(body.classList.contains('clean'))clean(false);
    else if(stage>=0)back();
    else view?.reset();
    return;
  }
  if(!pop.hidden)return trap(e,pop);
  if(!panel.hidden)return trap(e,panel);
  if(e.target.matches('input,select,a'))return;
  if(key===' '){
    if(e.target.matches('button:focus-visible'))return;
    e.preventDefault();if(!e.repeat)play();return;
  }
  if(key==='h'&&!e.repeat){clean(!body.classList.contains('clean'));return}
  if(key==='f'&&!e.repeat&&!$('full').hidden){$('full').click();return}
  if(stage>=0&&['1','2','3','4'].includes(key)){camera(Number(key)-1);return}
  const commands={
    '+':()=>view?.zoom(1.18),'=':()=>view?.zoom(1.18),'-':()=>view?.zoom(1/1.18),
    arrowup:()=>view?.rotate(0,.081),arrowdown:()=>view?.rotate(0,-.081),
    arrowleft:()=>view?.rotate(-.132),arrowright:()=>view?.rotate(.132),
    a:()=>view?.pan(61,0),w:()=>view?.pan(0,61),s:()=>view?.pan(0,-61),d:()=>view?.pan(-61,0),
    '0':()=>view?.reset(),home:()=>view?.reset()
  };
  if(Object.hasOwn(commands,key)){e.preventDefault();explored();commands[key]()}
});
gestures(canvas,{renderer:()=>view,stage:()=>stage,interacted:explored,visit,clean});
function followLocation(){
  const next=preset(config.dusk);
  if(next.stage!==stage||next.shot!==shot||next.light!==light)visit(next.stage,false,next.shot,next.light);
}
window.addEventListener('hashchange',followLocation);
window.addEventListener('popstate',followLocation);
window.addEventListener('resize',poster);
reducedMedia.addEventListener?.('change',e=>{
  if(storage.get('motion')!=null)return;
  config.motion=!e.matches;view?.motion(!e.matches);
  body.classList.toggle('reduced',e.matches);
});
body.classList.toggle('reduced',!config.motion);
$('markers').hidden=!config.labels;
visit(stage,false,shot,light);
playback();
async function load(){
  const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
  if(!context)return gallery();
  const {mount}=await import('./view.js');
  if(still)return;
  const initial={stage,shot,context,dusk:light!=='day',quality:config.quality,tracing:config.tracing,traceStatus,
    reduced:!config.motion,player:radio,pins,ready:activate,sync:config.sync};
  const world=await mount(canvas,initial);
  if(still)return;
  view=world;
  if(initial.stage!==stage||initial.shot!==shot)view.focus(stage,shot);
  if(initial.quality!==config.quality)view.quality(config.quality);
  if(initial.tracing!==config.tracing)view.tracing(config.tracing);
  if(initial.reduced===config.motion)view.motion(config.motion);
  if(initial.sync!==config.sync)view.sync(config.sync);
  lamp(light);
}
function gallery(){
  if(still)return;
  still=true;body.classList.add('still');body.classList.remove('ready');
  $('mapTools').hidden=true;$('markers').hidden=false;
  $('hint').hidden=true;
  canvas.setAttribute('tabindex','-1');
  canvas.setAttribute('aria-hidden','true');
  view={refresh:poster,touch(){},pan(){},zoom(){},rotate(){},ground(){return -1},north(){},reset(){},focus(){},dusk(){},cue(){},tracing(){},motion(){},quality(){},sync(){}};
  poster();showLoader(false);
  if(body.dataset.panel==='guide'){dismiss();tab('guide')}
  toast('Gallery view · 3D is unavailable here');
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gallery()});
load().catch(error=>{console.warn('Using festival gallery',error);gallery()});

