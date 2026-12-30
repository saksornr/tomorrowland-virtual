import {graphicsPrefs,firstSteps,browserStorage,nextStory,playerSettings,prefs,inputKey,hint} from './settings.js';
import {intermission,notices} from './credits.js';
import {session} from './session.js';
import {stages,cameraList,POV,DESK} from './data.js';
import {lightDesk} from './show.js';
import {savePhoto} from './journal.js';
import {media} from './media.js';
import {discardSceneFiles} from './scene-files.js';
import {atGate,playing,savedLead} from './leads.js';
import {Radio} from './radio.js';
import {soundscape} from './soundscape.js';
import {socialUI} from './social.js';
import {icon} from './icons.js';
import {schedule} from './schedule.js';
import {catalogue,videoChoices} from './recordings.js';
import {sets} from './timetable.js';
import {concert,featured,setArtwork,setSlug,recordingLink} from './concert.js';
import {gestures,markerLayout,mapTap,firstPersonControls,keyOf} from './controls.js';
import {gamepad} from './gamepad.js';
import {actions} from './actions.js';
import {displayTime,minuteOf,nearestLight,readTime,timeLink} from './daylight.js';

const $=id=>document.getElementById(id);
const doc=document,body=doc.body,panel=$('panel'),pop=$('pop'),seek=$('seek');
let canvas=$('island');
let warningTimer;
const storage=session.storage??browserStorage(()=>localStorage,(message,persistent)=>{
  const note=$('saveWarning');
  note.textContent=message;
  note.hidden=false;
  clearTimeout(warningTimer);
  note.classList.toggle('persistent',!!persistent);
  if(!persistent)warningTimer=setTimeout(()=>{note.hidden=true},11000);
});
window.addEventListener('storage',e=>{
  if(e.key===null||e.key==='tmr.sandbox')storage.get('sandbox');
});
window.addEventListener('pageshow',e=>{if(e.persisted)storage.get('sandbox')});
const inRange=(value,allowed,def)=>allowed.includes(value)?value:def;
const reducedMedia=matchMedia('(prefers-reduced-motion: reduce)');
const config={
  dusk:inRange(storage.get('dusk'),[true,false],true),
  ...graphicsPrefs(storage),
  tracing:inRange(storage.get('tracing'),[true,false],true),
  wet:inRange(storage.get('wet'),[true,false],false),
  motion:inRange(storage.get('motion'),[true,false],!reducedMedia.matches),
  labels:inRange(storage.get('labels'),[true,false],true),
  ambient:inRange(storage.get('ambient'),[true,false],false),
  sync:inRange(storage.get('sync'),[true,false],true),
  rumble:inRange(storage.get('rumble'),[true,false],true)
};
const stageIcons=['sun','leaf','wave','petal','gem'];
// The gallery module loads a full-size still as soon as it runs. Read
// deep links here so the 3D island doesn't have to open the gallery.
const routes=['mainstage',...stages.slice(1).map(s=>s.id)];
const scenes=cameraList(0).map(c=>c.id);
const lighting={sunset:'gold',midnight:'blue',daylight:'day',day:'day'};
function preset(dusk){
  const [place,time,angle,stop]=location.hash.slice(1).toLowerCase().split('/');
  const stage=routes.indexOf(place),roaming=place==='roam',first=roaming&&angle==='eyes';
  const mode=Object.hasOwn(lighting,time)?lighting[time]:readTime(time)?.link;
  const map=place==='island'&&(mode==='day'||mode==='gold');
  const shot=stage<0?0:Math.max(0,cameraList(stage).findIndex(c=>c.id===angle));
  return {stage,shot,roaming,first,light:(stage>=0||roaming||map)&&mode?mode:dusk?'gold':'day',
    arrival:roaming&&(first?stop:angle)||-1,facingCrowd:shot===POV&&stop==='people'};
}
const requested=preset(config.dusk);
let {stage,shot,light,roaming,facingCrowd}=requested;
let eyesOnly=requested.first,roamHud,returnToField=false,arrival=-1;
let view=null,still=false,social;
const canExplore=()=>!still&&(!view||!!view.journey);
const closeView=()=>shot===POV||shot===DESK;
const onboarding=firstSteps(storage);
doc.addEventListener('pointerdown',e=>{body.dataset.input=e.pointerType},{passive:true});
doc.addEventListener('keydown',()=>{body.dataset.input='keyboard'});
const practiced=action=>{if(roaming)onboarding.used(action)};
const walking=firstPersonControls($('walkPad'),
  ()=>!overlay.open&&(closeView()||roaming)&&view&&!still&&!social?.active()&&panel.hidden&&pop.hidden,()=>view,()=>roaming,()=>prefs.sprint,practiced);
// Free Roam actions: tools, vehicles and the phone. Conversations, menus
// and the other views keep their own keys.
const playing3d=()=>!overlay.open&&roaming&&!still&&!!view?.world&&!social.active()&&panel.hidden&&pop.hidden;
const phoneOpen=()=>body.dataset.panel==='phone';
const roamKeys=actions({canvas:()=>canvas,world:()=>view?.world,active:playing3d,view:()=>view,
  // A pause already ends what the systems saw as held.
  command:(name,down)=>!!view&&(down||!!view.world?.held[name])&&view.command(name,down),
  phone:()=>phoneOpen()?dismiss():tab('phone'),
  guest:()=>!$('nearby').hidden&&!$('talk').hidden,
  toggle:name=>prefs[name],
  choose:i=>!!roamHud?.hud.choose(i),
  rumble:()=>config.rumble});
function halt(){walking.stop();roamKeys.stop()}
const overlay=intermission({view:()=>view,stats:()=>roamHud.hud.stats,
  halt(){halt();roamKeys.yield()},resume:roamKeys.resume});
// A mobile browser may discard a hidden tab without ever sending unload.
// Keep checkpoint boundaries, but also save changes since the last one.
let savedOnHide=false;
function saveBeforeLeaving(){
  const world=view?.world;
  if(!savedOnHide&&world?.enabled&&world.storage)savedOnHide=world.save()!==false;
}
window.addEventListener('pagehide',saveBeforeLeaving);
doc.addEventListener('visibilitychange',()=>{
  if(!doc.hidden){savedOnHide=false;return}
  if(roaming&&!$('playerConfirm')?.open)overlay.pause('You left this tab.');
  saveBeforeLeaving();
});
// What the phone can change or start outside the island.
const phoneLinks={
  option(key,value){if(value!==undefined)setOption(key,value);return config[key]},
  radio:()=>original(),lighting:()=>$('theme').click(),
  photo:()=>photograph(),hide:()=>clean(true),pause:()=>overlay.pause('Take a break.'),
  time:()=>displayTime(view?.minute??minuteOf(light))
};
let walkHintTimer,walkHintSeen=false;
function hideWalkHint(){
  clearTimeout(walkHintTimer);
  $('walkHint').textContent='';
}
function showWalkHint(){
  if(shot!==POV||still||walkHintSeen||!body.classList.contains('ready'))return;
  walkHintSeen=true;
  $('walkHint').textContent=matchMedia('(pointer: coarse)').matches?
    'Drag to look · Stick to walk · Tap a guest to talk':'WASD to walk · Drag to look · T to talk · Q to turn · G to cheer';
  walkHintTimer=setTimeout(hideWalkHint,4800);
}
function showCamera(){
  halt();hideWalkHint();
  if(!closeView()&&doc.pointerLockElement)doc.exitPointerLock();
  press($('cheer'),false);
  controls.show(!still&&shot===DESK);
  surroundings.focus(!still&&closeView());
  const camera=cameraList(stage)[shot];
  body.dataset.camera=camera.id;
  tag($('camera').firstElementChild,camera.icon);
  $('camera').querySelector('span').textContent=camera.name;
  const stageHelp=shot===DESK?'Light desk. Press 1 for amber, 2 for blue, 3 for a crowd wave, 4 for fireworks and L for a loop.':
    shot===POV?'Attendee point of view. Drag to look around. Press Q to turn around. Use W A S D or two fingers to walk. T talks to a guest, J opens friends.':'Drag to orbit or scroll to zoom.';
  canvas.setAttribute('aria-label',stage<0?'Interactive festival island. Drag to rotate, scroll to zoom or select a stage.':
    stages[stage].name+'. '+stageHelp+' Press Escape to return to the island.');
  showWalkHint();
}
let preview;
const poster=()=>preview?.(stage,shot,light,pins,facingCrowd);
// Keep bookmarks on the document, even with a versioned asset base.
const bookmark=hash=>new URL(hash,location.href).href;
function shareView(){
  const time=Object.keys(lighting).find(k=>lighting[k]===light)??light;
  if(roaming){
    const stop=typeof arrival==='string'?'/'+arrival:'';
    history.replaceState({},'',bookmark('#roam/'+time+(eyesOnly?'/eyes':'')+stop));
    return;
  }
  if(stage<0){
    if(location.hash.startsWith('#island/'))history.replaceState({},'',bookmark('#island/'+time));
    return;
  }
  history.replaceState({},'',bookmark('#'+routes[stage]+'/'+time+(shot?'/'+scenes[shot]:'')+(facingCrowd?'/people':'')));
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
function offerRetry(title,detail){
  const button=$('retryScene'),hash=roaming?location.hash:'';
  button.querySelector('strong').textContent=title;
  button.querySelector('small').textContent=detail;
  button.hidden=false;
  button.onclick=()=>{
    if(params.has('gallery')){
      const url=new URL(location.href);
      url.searchParams.delete('gallery');
      if(hash)url.hash=hash;
      location.replace(url);
      return;
    }
    if(hash)history.replaceState({},'',bookmark(hash));
    location.reload();
  };
}
function activate(){
  if(still)return;
  body.classList.add('ready');
  $('loading').hidden=true;showWalkHint();
}
function explored(){
  hideWalkHint();
  body.classList.add('explored');
}
function wake(){
  if(!body.classList.contains('clean'))return;
  clearTimeout(hideId);body.classList.remove('inactive');
  hideId=setTimeout(()=>body.classList.add('inactive'),1700);
}
function clean(enable){
  dismiss();closeMenu();hideWalkHint();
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
const controls=lightDesk({radio,view:()=>view,toast,play,motion:()=>config.motion});
const surroundings=soundscape();
social=socialUI({
  world:()=>view,storage,surroundings,toast,trap,photo:photograph,
  // Speech reads the radio volume. Keep transport calls on the music bus.
  radio:new Proxy(radio,{get(target,key){
    if(key==='volume')return target.volume*prefs.voices;
    const value=target[key];
    return typeof value==='function'?value.bind(target):value;
  }}),
  unmute:()=>{if(!prefs.voices){prefs.voices=1;storage.set('player',prefs);preferences.apply()}setVolume(radio.volume||mutedVolume)},
  before(){
    hideWalkHint();hideToast();halt();press($('cheer'),false);
    view?.cheer(false);
    canvas.style.cursor='';
  },
  travel(seat){
    if(seat.stage===-1)explore(true,-1,eyesOnly,light);
    else visit(seat.stage,true,POV,light,false,false);
    shareView();
  }
});
const lastVolume=storage.get('volume');
if(Number.isFinite(lastVolume)&&lastVolume>=0&&lastVolume<=1)radio.volume=lastVolume;
surroundings.volume(radio.volume);
const preferences=playerSettings({storage,config,view:()=>view,radio,surroundings,setVolume,reset(){
  for(const [k,v] of Object.entries({quality:'auto',tracing:true,wet:false,motion:!reducedMedia.matches,labels:true,ambient:false,sync:true,rumble:true}))setOption(k,v);
  storage.set('motion',null);
  dismiss();tab('guide');
}});
preferences.apply();
function ambient(){
  for(const id of ['islandSounds','floorSounds']){
    press($(id),config.ambient);
    tag($(id),config.ambient?'volume':'mute');
  }
  surroundings.enable(config.ambient);
}
ambient();
for(const key of ['keydown','pointerdown','click'])doc.addEventListener(key,e=>{
  if(!e.isTrusted||e.repeat)return;
  radio.unlock();
  if(config.ambient&&surroundings.unlock())view?.refresh();
});
const videos=catalogue(storage);
let discover=location.protocol!=='file:'&&storage.get('station')!=='radio',pick=null;
const params=new URLSearchParams(location.search);
const book=schedule({panel,storage,toast,visit:visitSlot,tab,radio,play,playSet,catalogue:videos,original});
function syncSetLink(){
  if(location.protocol==='file:')return;
  const url=recordingLink(location.href,shows.current,shows.recording);
  if(url!==location.href)history.replaceState(history.state,'',url);
}
const shows=radio.show=concert({
  catalogue:videos,radio,book,toast,
  refresh:playback,
  prepare(){
    halt();hideWalkHint();
    if(!shows.current)pick=null;
    syncSetLink();
    pins.measure();poster();view?.refresh();
  },
  browse(set,edit=false){
    if(social.active())social.reset();
    dismiss();tab(edit?'allSets':'artists',set);
    if(edit)book.edit(set);
  },
  join:s=>visitSlot(s.stage,s,true)
});
function visitSlot(i,s,forcePOV=false){
  const angle=forcePOV||stage!==i?POV:shot;
  const mode=s?timeLink(s.start%1440,false):light;
  visit(i,true,angle,mode,roaming||returnToField);
  shareView();
}
function playSet(s,queue,from='lineup',recording){
  dismiss();closeMenu();
  if(!roaming&&!social.active())visitSlot(s.stage,s);
  discover=true;storage.set('station','sets');
  shows.open(s,queue,{from,recording});
}
function offer(){
  return pick??featured(stage,0);
}
function series(s){
  return sets.filter(other=>other.venue===s.venue&&videos.get(other));
}
function skip(delta){
  if(!discover){(delta>0?radio.next():radio.previous()).catch(skipError);return}
  const s=offer(),list=series(s);
  pick=list[(list.indexOf(s)+delta+list.length)%list.length];
  playback();
}
function original(){
  dismiss();closeMenu();
  discover=false;
  storage.set('station','radio');
  shows.close();playback();
  $('tune').click();
}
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
const pins=markerLayout(markerButtons,$('north').querySelector('svg'),[$('storyStart'),$('retryScene'),$('radio'),$('mapTools')]);
const album=i=>media(i===0?'record.webp':'album-'+i+'.webp');

function cover(i){return '<div class="album"><img src="'+album(i)+'" alt=""></div>'}
function playback(){
  const active=radio.playing,ready=!!radio.active;
  if(active)discover=false;
  surroundings.radio(active||!!shows.current);
  const promo=discover?offer():null;
  const title=promo?.artist??stages[radio.index].track;
  $('station').textContent=promo?'DJ sets':'Island Radio';
  $('radio').classList.toggle('festivalRadio',!!promo);
  $('radio').setAttribute('aria-label',promo?'Festival DJ sets':'Island Radio');
  // Let the button's station and current track supply its accessible name.
  $('tune').title=promo?'Browse DJ sets':'Island Radio tracks';
  body.classList.toggle('playing',ready);
  body.classList.toggle('busy',active&&!ready);
  if(active)body.classList.add('played');
  // Show a record until a player actually opens this station.
  if(ready||pop.dataset.open==='tune'||shows.current||body.dataset.panel==='lineup')$('cover').src=promo?setArtwork(promo,true):album(radio.index);
  else $('cover').removeAttribute('src');
  $('seekBar').hidden=!!promo;
  $('song').textContent=title;
  label($('toggle'),(active?'Pause ':'Play ')+title+(promo?(videos.get(promo)?.audio?' on SoundCloud':' on YouTube'):''));
  tag($('toggle'),active?'pause':'play');
  book.refreshMusic();
  for(const b of pop.querySelectorAll('[data-track]')){
    const i=Number(b.dataset.track);
    press(b,i===radio.index);
    b.querySelector('i').innerHTML=i===radio.index?icon(active?'pause':'play',17):'';
  }
  progress();
  // With reduced motion a track start or pause still changes the rig.
  view?.refresh();
}
function skipError(err){
  console.warn('Island Radio',err);
  toast('Couldn’t start audio. Tap play to retry.');
}
function play(i){
  if(i==null&&shows.current){shows.toggle();return}
  if(i==null&&discover){
    const s=offer();
    playSet(s,series(s));return;
  }
  if(shows.current)shows.close();
  i??=radio.index;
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
  surroundings.volume(v);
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
clicks('next',()=>skip(1));
clicks('prev',()=>skip(-1));
function lamp(mode,remember=false){
  if(still||stage<0&&!roaming)mode=nearestLight(mode);
  if(stage<0&&!roaming&&mode==='blue')mode='gold';
  light=mode;
  const preset=nearestLight(mode);
  if(remember){
    config.dusk=preset!=='day';
    storage.set('dusk',config.dusk);
  }
  poster();
  view?.festivalTime?.(mode);
  view?.dusk(preset!=='day');
  view?.cue(mode==='blue'?'blue':config.sync&&mode!=='day'?'music':'gold');
  const b=$('theme'),multiple=stage>=0||roaming;
  label(b,roaming?'Island lighting':multiple?'Stage lighting':mode==='day'?'Switch to dusk':'Switch to daylight');
  tag(b,readTime(mode)?'clock':multiple?(mode==='day'?'sun':mode==='gold'?'sunset':'moon'):mode==='day'?'moon':'sun');
  if(multiple)b.setAttribute('aria-expanded',pop.dataset.open==='theme'?'true':'false');
  else b.removeAttribute('aria-expanded');
  body.classList.toggle('day',preset==='day');
}
function refreshClock(minute){
  const slider=$('hour');
  if(!slider)return;
  const time=displayTime(minute);
  slider.value=Math.floor(minute);
  slider.setAttribute('aria-valuetext',time);
  $('clockFace').textContent=time;
}
function clockControls(){
  const play=$('cycle');
  const redraw=()=>{
    const running=!!readTime(light)?.run;
    label(play,running?'Pause the day cycle':'Play the day cycle');
    tag(play,running?'pause':'play');
    refreshClock(view.minute??minuteOf(light));
  };
  function change(minute,run){
    lamp(timeLink(minute,run));
    for(const button of pop.querySelectorAll('.opt[aria-pressed=true]')){
      press(button,false);
      button.lastElementChild.remove();
    }
    redraw();
  }
  play.onclick=()=>{
    change(view.minute??minuteOf(light),!readTime(light)?.run);
    shareView();
  };
  const slider=$('hour');
  slider.oninput=()=>change(slider.valueAsNumber,false);
  slider.onchange=shareView;
  redraw();
}
function setOption(key,val){
  config[key]=val;storage.set(key,val);
  if(key==='motion'){
    if(!val)controls.stop();
    view?.motion(val);
    body.classList.toggle('reduced',!val);
  }
  if(key==='labels'){$('markers').hidden=!val;pins.measure();poster()}
  if(key==='tracing'){view?.tracing(val);traceStatus(val?canvas.dataset.tracing==='on'?'on':'loading':'off')}
  if(key==='quality'){
    config.graphics={};storage.set('graphics',{});
  }
  if(key==='graphics'||key==='quality')view?.graphics?.(config.quality,config.graphics);
  if(key==='wet')view?.wet?.(val);
  if(key==='sync'){view?.sync(val);lamp(light)}
  if(key==='ambient'){
    ambient();
    if(val){surroundings.unlock();view?.refresh()}
  }
}
function viewChange(destination){
  if(!roaming||!view?.journey)return;
  const j=view.journey;
  if(destination!=null)arrival=destination;
  if(atGate(arrival)&&!j.first)arrival=-1;
  if(arrival==='coastal-run'&&!j.trial)arrival=-1;
  eyesOnly=j.walkingView;
  body.dataset.camera=eyesOnly?'eyes':'follow';
  shareView();
}
function activity(event){
  if(event.type==='character'){
    storage.set('passport',view.journey.data);
    if(playing(arrival)&&playing(arrival)!==view.journey.lead){arrival=-1;shareView()}
    return;
  }
  if(event.type==='concert'){
    visit(event.stage,true,POV,light,true);shareView();
    return;
  }
  if(event.type==='dance'){
    if(!radio.playing&&!shows.current)play(event.stage);
    return;
  }
  if(event.type==='finish'){
    storage.set('passport',view.journey.data);
    viewChange();
    toast((event.record?'New personal best':'Coastal Run complete')+' · '+event.time);
    return;
  }
  if(event.type!=='activity')return;
  storage.set('passport',view.journey.data);
  if(event.finish)toast('Passport complete · Headliner outfit unlocked');
  else if(event.note||event.fresh)toast((event.note||event.spot.name)+(event.fresh?' · Stamp earned':''));
}
function explore(update=true,from=-1,first=eyesOnly,mode=light){
  social.reset();
  if(!canExplore()){
    if(!update){
      if(stage>=0)shareView();
      else history.replaceState({},'',location.pathname+location.search);
    }
    toast('Free Roam needs the 3D island');return;
  }
  dismiss();closeMenu();halt();clean(false);
  if(update&&!roaming)history.pushState({},'',bookmark('#roam'));
  // Keep only the requested venue or stop while the navigation mesh loads.
  // Resolving it here would import the whole renderer before the poster.
  arrival=from;
  if(shot===DESK)controls.show(false);
  roaming=true;stage=-1;shot=0;facingCrowd=false;eyesOnly=first;returnToField=false;
  body.dataset.view='roam';
  pick=null;playback();
  surroundings.focus(true);
  body.dataset.camera=first?'eyes':'follow';
  canvas.style.cursor='';
  canvas.setAttribute('aria-label',hint('Explore the island. Use {w} {a} {s} {d} to walk, {shift} to sprint, {e} to interact, {k} for the phone and {m} for destinations. Escape returns to the map.'));
  doc.title='TMR Lands — Free Roam';
  roamHud?.start(from,first,phoneLinks);
  lamp(mode);
  if(update){shareView();canvas.focus({preventScroll:true})}
}
function visit(i=-1,update=true,pov=0,mode=config.dusk?'gold':'day',fromField=false,reverse=false){
  social.reset();
  const wasRoaming=roaming;
  if(wasRoaming){halt();restHud();roamHud?.end()}
  roaming=false;
  returnToField=fromField;
  $('back').innerHTML=icon(fromField?'boot':'map')+(fromField?'Return':'Map');
  closeMenu();
  dismiss();
  clean(false);
  const changed=stage!==i||wasRoaming;
  if(changed&&update){
    const to=i===-1?location.pathname+location.search:'#'+routes[i];
    history.pushState({},'',bookmark(to));
  }
  stage=i;shot=pov;facingCrowd=reverse&&pov===POV;
  if(changed)pick=null;
  const st=stages[i];
  body.dataset.view=st?'stage':'map';
  doc.title='TMR Lands — '+(st?st.name:'Festival Island');
  canvas.style.cursor='';
  showCamera();
  if(st){
    $('venue').style.setProperty('--c',st.hue);
    $('venue').innerHTML=icon(stageIcons[i],19)+'<span>'+st.name+'</span>'+icon('down',16);
    $('venue').setAttribute('aria-label','Switch stage, currently '+st.name);
    Promise.resolve(radio.tune(i)).catch(skipError);
    label($('program'),st.name+' lineup');
  }
  playback();
  view?.focus(i,shot);
  if(!st)storyLink();
  if(facingCrowd)view?.faceCrowd?.(true,true);
  lamp(mode);
  if(update&&changed&&doc.activeElement.matches(':focus-visible'))
    (st?$('back'):wasRoaming?$('storyStart'):markerButtons[0]).focus({preventScroll:true});
}
const back=()=>returnToField?explore(true,-1,eyesOnly,light):visit(-1);
function camera(index){
  social.reset();
  shot=index;facingCrowd=false;
  view?.focus(stage,index);
  poster();shareView();
  showCamera();
}
function turnAround(){
  if(shot!==POV)return;
  hideWalkHint();
  facingCrowd=!(view?.facingCrowd??facingCrowd);
  view?.faceCrowd?.(facingCrowd);
  poster();shareView();
}
function resetView(){
  view?.reset();
  if(facingCrowd){facingCrowd=false;poster();shareView()}
}
function runDesk(){
  visit(0,true,DESK,light,true);
  shareView();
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
function roamGuide(touch){
  const rows=touch?[
    ['Move','Push the stick to the edge to run, or use Sprint in toggle mode. Drag to look. Open the three dots and tap Map to leave.'],
    ['Around you','The gold button uses what is next to you. The three dots show more controls. The music note opens DJ sets.'],
    ['Fists','Tap the fist to punch. Use the shield to block, or move and tap it to dodge.'],
    ['Water','Hold the attack button to spray or throw, and slide to steer. Use the crosshair to aim and the arrow for the next tool. The drop pumps.'],
    ['Refill','Hold the drop button at a blue drop on the map.'],
    ['Vehicles','Push the stick to drive. The lever is the handbrake.']
  ]:[
    ['Move','Press R outside Free Roam to enter. {w} {a} {s} {d} to walk, {shift} to sprint, {space} to jump. Click to capture the mouse, or drag to look. Esc frees the mouse, and again leaves.'],
    ['Around you','{e} to interact, {c} for first person, {g} to dance, {p} for a photo and {m} for the map. {v} switches Island sounds on or off.'],
    ['People','{t} to talk to a nearby guest, {j} for friends and {h} to hide the controls.'],
    ['Fists','{f} or the left button punches. {q} blocks, or dodges while you move.'],
    ['Water','Hold {f} or the left button to spray or throw, and {x} or the right button to aim. Change tool with {z} or {u}, the wheel or {1} through {7}. {r} pumps.'],
    ['Refill','Hold {r} at a blue drop on the map.'],
    ['Vehicles','{e} to get in or out. {w} and {s} to drive, {a} and {d} to steer, {space} for the handbrake and {h} for the horn.']
  ];
  rows.push(['Security','Trouble brings up to five stars. Break their line of sight and keep out of the search area until the stars go out. Getting caught costs a fine.'],
    ['HUD','Move the pointer, press Tab or open More actions to show the controls. Full keeps them in view.'],
    ['Phone',(touch?'Tap the phone':'{k} opens the phone')+' for jobs, games, vehicles, the shop and your stats.'],
    ['Map shapes','Gold diamonds are jobs, blue flags are contracts, crosses are incidents, the house is the crew room, violet stars are games, cyan squares are vehicles, blue drops are water and red triangles are security.'],
    ['Gamepad','Left stick moves and right stick looks. {space} jumps, {e} interacts, {c} switches view, B goes back. {f} attacks, {x} aims, {q} blocks. Use {shift} to sprint. {u} and {z} change tool, {r} pumps and {v} is Island sounds. {g} dances.'],
    ['Gamepad driving','{f} accelerates, {x} brakes and reverses, {space} is the handbrake and {shift} sounds the horn. {k} opens the phone and {m} the passport.']);
  return '<div class="guide sect"><h3>'+icon('boot',19)+'Free Roam</h3><dl>'+rows.map(([a,b])=>'<div><dt>'+a+'</dt><dd data-guide="'+b+'"'+(a.startsWith('Gamepad')?' data-pad':'')+'>'+hint(b,a.startsWith('Gamepad'))+'</dd></div>').join('')+'</dl></div>';
}
function settings(){
  const toggle=(k,name,text)=>`<button role="switch" aria-checked="${config[k]}" data-pref="${k}" class="setting"><span><b>${name}</b><small>${text}</small></span><i></i></button>`;
  const touch=matchMedia('(pointer: coarse)').matches;
  // In reduced motion the ray data can finish without another frame.
  const rays=view?.gpu?.rays.status.state==='ready'?'on':canvas.dataset.tracing||'loading';
  panel.insertAdjacentHTML('beforeend',`
    <div class="scroller">
      ${still?'<div class="sect"><h3>Gallery view</h3><p>3D graphics are unavailable here. You can still explore the stage views, play music and plan your weekend.</p></div>':''}
      ${still?'':toggle('tracing','Ray tracing',rayNotes[config.tracing?rays:'off'])}
      ${!still&&canvas.dataset.renderer==='webgpu'?toggle('wet','After the rain','Add puddles and ripples to the island paths. Turn on ray tracing to see reflections.'):''}
      ${still?'':toggle('motion','Motion','Animate the crowd, water and stage effects.')}
      ${still?'':toggle('labels','Stage labels','Show stage names on the island map.')}
      ${still?'':toggle('sync','Music sync','Follow the beat and lighting cues on MainStage.')}
      ${still?'':toggle('ambient','Island sounds','Hear footsteps, guests, the sea and nearby stages. With Motion on, friends can call out to you. Island Radio replaces the stage music. The radio slider controls both.')}
      ${still?'':toggle('rumble','Rumble','Feel hits, water and crashes on a controller or a phone that supports it.')}
      <div class="guide sect">
        <h3>${icon('compass',19)}Island guide</h3>
        <dl>
          <div><dt>Visit a stage</dt><dd>${touch?'Tap':'Click'} its name</dd></div>
          ${still?'':'<div><dt>Orbit</dt><dd>'+(touch?'Drag with one finger':'Drag or use arrow keys')+'</dd></div><div><dt>Zoom</dt><dd>'+(touch?'Pinch':'Scroll or use + / −')+'</dd></div><div><dt>Pan</dt><dd>'+(touch?'Drag with two fingers':'Shift + drag or W A S D')+'</dd></div>'}
          <div><dt>Switch view</dt><dd>${touch?'Camera menu':'1–5 while at a stage'}</dd></div>
          ${still?'':'<div><dt>Light desk</dt><dd>Choose the desk in the passport or '+(touch?'the MainStage camera menu. Tap a cue.':'press 6 at MainStage. Use 1–4 to fire cues and L to loop.')+' Loop records 16 beats with the radio. Tap Loop again to clear.</dd></div>'}
          ${still?'':'<div><dt>Attendee POV</dt><dd>'+(touch?'Drag to look. Use the stick or slide two fingers to walk. Choose Turn around in the camera menu to face the crowd. Tap the dancer to cheer and the camera to take a photo.':'Press 5. Drag or double-click to look. Walk with W A S D, turn around with Q, raise hands with G, take a photo with P and reset with Home.')+'</dd></div>'}
          ${still?'':'<div><dt>Meet guests</dt><dd>In POV or while walking in Free Roam, '+(touch?'tap a nearby guest or the Talk button':'click a guest or press T')+'. Ask about music or island life. Voices are synthesized. Typed replies use local dialogue options.</dd></div>'}
          ${still?'':'<div><dt>Characters</dt><dd>Open the passport to play as CJ, Mali, Nara, Pim or Kit. Meet any of them at the gate to talk, dance or become friends. Ask CJ about his band, Dre about his drumstick, or Mali about her crystal outfit.</dd></div>'}
          ${still?'':'<div><dt>Friends</dt><dd>Share a story or a dance, then choose Be friends. '+(touch?'Open Friends from the phone or tap the friends icon at a stage':'Press J')+' to meet again or invite someone to a different stage. Friends stay on this device.</dd></div>'}
          ${still?'':'<div><dt>Dance together</dt><dd>Follow their lead or choose a move.'+(touch?'':' Use number keys to reply. G starts or ends the dance, V toggles voices, Esc goes back.')+' On a controller, press right to talk, then use the D-pad, A and B. Friends are on left in Attendee POV and in the phone in Free Roam.</dd></div>'}
          <div><dt>Hide controls</dt><dd>${touch?'Eye button':'H outside Free Roam'}</dd></div>
          <div><dt>DJ sets</dt><dd>Choose Lineup${touch?'':' or press Y'}. Select Artists for the A–Z list. Choose a name for recordings or use the play button for your favorite. Select a time to visit a stage or use the link icon to add your own recording. Press B or tap the beat to adjust the lights. Island Radio plays offline.</dd></div>
          <div><dt>Set controls</dt><dd>The player stays visible while you explore. Tap the beat${touch?'':' or press B'} with the music to adjust the lighting and dance tempo. Starting tempos are estimates.</dd></div>
          <div><dt>Play or pause</dt><dd>${touch?'Radio button':'Radio button or Space outside Free Roam'}</dd></div>
          ${still||touch?'':'<div><dt>Island sounds</dt><dd>V in Attendee POV</dd></div>'}
          ${still?'':'<div><dt>Coastal Run</dt><dd>Start in the passport. Steer between the gold buoys. '+(touch?'Push the stick to the edge for full throttle.':'Use your movement keys to steer and sprint for full speed.')+'</dd></div>'}
          ${still?'':'<div><dt>Island album</dt><dd>Open the passport and choose Island album. '+(touch?'Tap the camera button':'Use the photo shortcut')+' during each of the six activities to unlock a souvenir print.</dd></div>'}
          <div><dt>Save a set</dt><dd>Heart in Lineup</dd></div>
        </dl>
      </div>
      ${still?'':roamGuide(touch)}
      <div class="about sect">
        <span class="eyebrow">TMR Lands</span>
        <p>An independent festival island inspired by the Consciencia MainStage at Tomorrowland Thailand 2026. The stage was modeled from photos. The timetable uses Thailand’s 2026 lineup and local times. The island has five venues for the seven festival programs. Island Radio is an original score. Player links, favorites and plans stay on this device.</p>
        <a href="https://press.thailand.tomorrowland.com/media/album/32d39b78-2562-47e8-a7a6-cf5155c94144" target="_blank" rel="noopener noreferrer">Official photo gallery</a>
        ${notices()}
      </div>
    </div>`);
  preferences.mount(panel,still?null:config,setOption);
}

function tabs(current){
  for(const b of doc.querySelectorAll('[data-tab]'))press(b,b.dataset.tab===(current||'map'));
}
function dismiss(){
  if(panel.hidden)return;
  if(body.dataset.panel==='guide')preferences.close();
  if(roaming&&!overlay.open)view?.pause(false);
  hideToast();
  delete body.dataset.panel;
  if(params.has('artists')||params.has('artist'))syncSetLink();
  panel.hidden=$('scrim').hidden=true;
  panel.replaceChildren();
  tabs('map');
  const target=lastFocus&&lastFocus!==body&&lastFocus.getClientRects().length?lastFocus:canvas;
  target.focus({preventScroll:true});
  returns.length=0;
  lastFocus=null;
  roamKeys.resume();
}
// A phone shortcut opens another panel in the same space. Remember the
// control, since rebuilding that panel replaces its DOM node.
const returns=[];
function backPanel(){
  if(phoneOpen()&&roamHud.hud.back())return;
  const previous=returns.pop();
  if(!previous){dismiss();return}
  tab(previous.name,previous.page,true);
  const button=previous.app?panel.querySelector('[data-app="'+previous.app+'"]'):$(previous.id);
  if(button){
    button.focus({preventScroll:true});
    button.scrollIntoView({block:'nearest'});
  }
}
function tab(name,focusSet,returning=false){
  const artists=name==='artists',all=name==='allSets'||artists;
  if(all)name='lineup';
  halt();hideWalkHint();hideToast();closeMenu();
  if(name==='map'||!all&&body.dataset.panel===name){dismiss();return}
  if(roaming){roamKeys.yield();view?.pause(true)}
  else if(doc.pointerLockElement)doc.exitPointerLock();
  const st=name==='lineup'&&stage>=0&&!all?stages[stage]:null;
  const title=name==='phone'?'Phone':name==='album'?'Island album':name==='destinations'?'Festival passport':st?st.name:name==='plan'?'My Plan':name==='guide'?'Settings':'Lineup';
  const graphic=name==='album'?'camera':name==='phone'?'phone':name==='destinations'?'passport':st?stageIcons[stage]:name==='guide'?'settings':name;
  if(panel.hidden)lastFocus=doc.activeElement;
  else if(!returning&&(phoneOpen()||body.dataset.panel==='destinations'&&name==='album')){
    const active=doc.activeElement;
    returns.push({name:body.dataset.panel,page:panel.querySelector('.phone')?.dataset.page,app:active.dataset.app,id:active.id});
  }else if(!returning&&name===returns.at(-1)?.name){backPanel();return}
  if(body.dataset.panel==='guide')preferences.close();
  panel.setAttribute('aria-label',title);
  panel.style.setProperty('--accent',st?.hue||'var(--gold)');
  panel.innerHTML='<div class="headline"><div>'+icon(graphic,23)+'<h2>'+title+'</h2></div><button id="dismiss" aria-label="Close panel" class="dismiss">'+icon('close',19)+'</button></div>';
  body.dataset.panel=name;
  if(name==='destinations')roamHud.destinations(panel);
  else if(name==='album')roamHud.memories(panel);
  else if(name==='phone'){practiced('phone');roamHud.hud.phone(panel,focusSet)}
  else if(name==='guide')settings();
  else book.setup(name,st?stage:-1,focusSet,artists);
  clicks('dismiss',dismiss);
  panel.hidden=$('scrim').hidden=false;
  tabs(name==='guide'?null:name);
  if(name==='destinations')panel.querySelector('.legend button').focus({preventScroll:true});
  else if(name==='album'&&body.classList.contains('gamepad'))$('passportBack').focus({preventScroll:true});
  else if(name==='phone')roamHud.hud.focus();
  else if(name==='guide')panel.querySelector('.preferences button').focus();
  else $('dismiss').focus({preventScroll:true});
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
  halt();hideWalkHint();hideToast();
  if(pop.dataset.open===key){closeMenu(true);return false}
  dismiss();closeMenu();
  menuFocus=$(key);menuFocus.setAttribute('aria-expanded','true');
  pop.setAttribute('aria-label',title);
  pop.dataset.open=key;
  pop.innerHTML='<h2 class="eyebrow">'+title+'</h2>'+markup;
  pop.hidden=false;
  pop.querySelector('button')?.focus({preventScroll:true});
  return true;
}
function option(iconKey,text,value,selected,c){
  return `<button class="opt" data-value="${value}" aria-pressed="${selected}"${c?' style="--c:'+c+'"':''}>${icon(iconKey,19)}${text}${selected?icon('check',17):''}</button>`;
}
clicks('tune',()=>{
  if(discover){tab('lineup',offer());return}
  const trackList=stages.map((s,i)=>
    `<button class="opt track-opt" aria-pressed="${i===radio.index}" data-track="${i}">${cover(i)}<span><b>${s.track}</b><small>${s.name} · ${s.genre}</small></span><i></i></button>`).join('');
  const show=menu('tune','Island Radio','<button id="djSets" class="opt">'+icon('pulse',19)+'Browse DJ sets'+icon('right',16)+'</button>'+trackList+'<div class="vol"><button id="mute" aria-label="Mute radio"></button><input type="range" min="0" max="100" value="77" id="volume" aria-label="Radio volume"></div>');
  if(!show)return;
  playback();setVolume(radio.volume);
  clicks('djSets',()=>tab('allSets'));
  $('volume').oninput=()=>setVolume($('volume').valueAsNumber*.01);
  clicks('mute',()=>{
    if(radio.volume>0){mutedVolume=radio.volume;setVolume(0)}
    else setVolume(mutedVolume);
  });
});
clicks('venue',()=>menu('venue','Visit a stage',stages.map((s,i)=>option(stageIcons[i],s.name,i,stage===i,s.hue)).join('')));
clicks('camera',()=>{
  const views=cameraList(stage).map((c,i)=>option(c.icon,c.label||c.name,i,shot===i)).join('');
  const turn=shot===POV?'<button class="opt" data-value="turn">'+icon('turn',19)+'Turn around</button>':'';
  menu('camera','Camera view',views+turn+(canExplore()?option('boot','Free Roam','roam',false):''));
});
clicks('theme',()=>{
  if(stage>=0||roaming){
    const values=[['sun','Daylight','day'],['sunset','Sunset','gold'],['moon','Midnight','blue']];
    const presets=values.map(([ic,n,v])=>option(ic,n,v,light===v)).join('');
    const clock=still||!view?'':'<div class="dayCycle"><button id="cycle"></button>'+
      '<label for="hour">Festival time <b id="clockFace"></b></label>'+
      '<input id="hour" type="range" min="0" max="1439" step="1" aria-label="Festival time"></div>';
    if(menu('theme',roaming?'Island lighting':'Stage lighting',presets+clock)&&clock)clockControls();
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
  if(key==='theme'){
    if(shot===DESK){controls.reset();view?.perform?.(0)}
    lamp(v,true);shareView();
  }
  if(key==='venue'){
    visit(Number(v),true,closeView()?POV:0,light,returnToField);
    if(shot===POV||light==='blue'||readTime(light))shareView();
  }
  if(key==='camera'){
    if(v==='roam')explore(true,stage,false);
    else if(v==='turn')turnAround();
    else camera(Number(v));
  }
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
clicks('cinema',()=>clean(true));
clicks('phoneButton',()=>tab('phone'));
clicks('musicButton',()=>tab('lineup',shows.current));
function toggleSounds(){
  setOption('ambient',!config.ambient);
  toast(config.ambient?radio.volume===0?'Volume muted in Island Radio':'Island sounds on':'Island sounds off');
}
clicks('islandSounds',toggleSounds);
clicks('floorSounds',toggleSounds);
async function photograph(){
  if(!view||still)return;
  const place=roaming?$('district').textContent:stage<0?'Island':stages[stage].name+' '+cameraList(stage)[shot].name;
  const blob=await view.photo(roamHud?.remember);
  if(!blob){toast('Could not save photo');return}
  savePhoto(blob,place);
  toast('Photo saved');
}
clicks('floorPhoto',photograph);
clicks('photo',photograph);
clicks('cheer',()=>{
  if(still||!view||shot!==POV)return;
  const on=$('cheer').getAttribute('aria-pressed')!=='true';
  press($('cheer'),on);view.cheer(on);hideWalkHint();
  if(on&&!radio.playing&&!shows.current)play(stage);
});
let story,cast;
function storyLink(){
  const button=$('storyStart');
  button.hidden=!view?.journey||still||!story;
  if(button.hidden)return;
  const next=nextStory(story,view.world.saved.jobs);
  button.querySelector('strong').textContent=next.continuing?'Continue story':'Start story';
  const person=next.talk&&cast.named(cast.present(view.world,next.talk));
  button.querySelector('small').textContent=person?'Talk to '+person.name:next.objective;
  return next;
}
function beginStory(){
  const next=storyLink();
  if(!next)return;
  explore();
  canvas.focus({preventScroll:true});
  const jobs=view.world.byId.jobs;
  if(!jobs?.current&&(!next.job||!jobs?.start?.(next.job.id)))tab('phone');
}
clicks('storyStart',beginStory);
clicks('roam',()=>explore(true));
clicks('exitRoam',()=>visit(-1,true,0,light));
let lockSeen=false,autoWebGPU=false,gpuFallback=null;
function bindCanvas(el){
  el.addEventListener('dblclick',()=>{
    if(still||!view||doc.pointerLockElement||social.active()||(!roaming&&shot!==POV)||!el.requestPointerLock||matchMedia('(pointer:coarse)').matches)return;
    try{el.requestPointerLock()?.catch(()=>{})}catch{}
  });
  gestures(el,{renderer:()=>social.active()?null:view,stage:()=>roaming?-2:stage,interacted:explored,visit,clean,practiced,
    hover:social.pick,
    // A guest under the pointer comes first. Anywhere else in Free Roam
    // captures the mouse, ready to look around and use the current tool.
    tap(p,type){
      if(roaming&&type==='mouse'&&!social.pick(p))roamKeys.capture();
      else social.tap(p,type);
    }});
  el.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    if(el!==canvas)return;
    if(autoWebGPU&&gpuFallback)gpuFallback('GPU context lost');
    else gallery();
  });
}
doc.addEventListener('pointerlockchange',()=>{
  if(!doc.pointerLockElement)halt();
  else if(!lockSeen){lockSeen=true;toast('Mouse look on · Esc to release')}
});
clicks('restore',()=>clean(false));
clicks('north',()=>{explored();view?.north()});
clicks('more',()=>{explored();view?.zoom(1.288)});
clicks('less',()=>{explored();view?.zoom(1/1.288)});
clicks('fit',()=>{explored();resetView()});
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
// A captured mouse is steering. Only a free pointer reveals the controls.
let hudTimer;
function restHud(){
  clearTimeout(hudTimer);
  body.classList.remove('hudAwake');
}
doc.addEventListener('pointermove',e=>{
  wake();
  if(!roaming||e.pointerType==='touch'||e.buttons||doc.pointerLockElement||body.classList.contains('talking'))return;
  body.classList.add('hudAwake');
  clearTimeout(hudTimer);
  // Moving onto a hidden button initially hits the canvas. A slow 3D
  // frame can delay :hover until after this timer, so check the live hit.
  const {clientX,clientY}=e;
  hudTimer=setTimeout(()=>{
    const over=doc.elementFromPoint(clientX,clientY);
    if(!over?.closest('header button,#radio,#roamTools button,#friends'))restHud();
  },3000);
},{passive:true});
doc.addEventListener('pointerleave',restHud);
window.addEventListener('blur',restHud);
doc.addEventListener('pointerlockchange',restHud);
function trap(e,area){
  if(e.key!=='Tab')return;
  const list=[...area.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]')].filter(n=>n.getClientRects().length);
  const i=list.indexOf(doc.activeElement);
  if(!list.length)return;
  if(i<0||e.shiftKey&&i===0||!e.shiftKey&&i===list.length-1){
    e.preventDefault();list[e.shiftKey?list.length-1:0].focus();
  }
}
doc.addEventListener('keyup',e=>roamKeys.up(e));
doc.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(overlay.key(e))return;
  const raw=keyOf(e);
  if(preferences.listen(/^Digit[1-9]$/.test(e.code)?e.code[5]:raw,1,e.repeat)){e.preventDefault();return}
  const free=playing3d(),key=free?inputKey(e,raw):raw;
  if(social.key(free?{key,repeat:e.repeat,preventDefault:()=>e.preventDefault()}:e))return;
  if(key==='escape'){
    if(!pop.hidden)closeMenu(true);
    else if(!panel.hidden)backPanel();
    else if(body.classList.contains('clean'))clean(false);
    else if(roaming)visit(-1,true,0,light);
    else if(stage>=0)back();
    else view?.reset();
    return;
  }
  if(!pop.hidden)return trap(e,pop);
  if(phoneOpen()){
    if(!key.startsWith('arrow')&&key!==' '&&inputKey(e,raw)==='k'&&!e.repeat)dismiss();
    else if(roamHud.hud.move(key))e.preventDefault();
    else trap(e,panel);
    return;
  }
  if(!panel.hidden)return trap(e,panel);
  if(e.target.matches('input,select,a'))return;
  if(free&&key==='pause'){e.preventDefault();overlay.pause('Take a break.');return}
  if(free&&roamKeys.down(e,key)){e.preventDefault();return}
  if(key==='y'&&!e.repeat){tab('lineup',shows.current);return}
  if(key==='b'&&!e.repeat&&shows.current){shows.tap();return}
  if(key==='p'&&!e.repeat&&!still){photograph();return}
  if(!still&&(roaming||closeView())&&key==='v'){
    if(!e.repeat)toggleSounds();
    return;
  }
  if(shot===POV&&key==='q'){
    if(!e.repeat)turnAround();
    return;
  }
  if(!still&&shot===POV&&key==='g'){
    if(!e.repeat)$('cheer').click();
    return;
  }
  if(!still&&shot===DESK&&/^[1-4l]$/.test(key)){
    if(!e.repeat)controls.hit(key==='l'?4:Number(key)-1);
    return;
  }
  if(key===' '&&e.target.matches('button:focus-visible'))return;
  if(roaming&&view?.journey&&roamHud.command(key,e.repeat)){e.preventDefault();return}
  if(key==='r'&&!e.repeat&&!roaming&&canExplore()){explore(true,stage);return}
  if(key===' '){
    e.preventDefault();if(!e.repeat)play();return;
  }
  if(key==='h'&&!e.repeat){clean(!body.classList.contains('clean'));return}
  if(key==='f'&&!e.repeat&&!roaming&&!$('full').hidden){$('full').click();return}
  if(stage>=0&&/^[1-9]$/.test(key)&&cameraList(stage)[Number(key)-1]){camera(Number(key)-1);return}
  if(walking.press(key,e)){e.preventDefault();explored();return}
  const commands={
    '+':()=>view?.zoom(1.18),'=':()=>view?.zoom(1.18),'-':()=>view?.zoom(1/1.18),
    arrowup:()=>view?.rotate(0,.081),arrowdown:()=>view?.rotate(0,-.081),
    arrowleft:()=>view?.rotate(-.132),arrowright:()=>view?.rotate(.132),
    a:()=>view?.pan(61,0),w:()=>view?.pan(0,61),s:()=>view?.pan(0,-61),d:()=>view?.pan(-61,0),
    '0':resetView,home:resetView
  };
  if(Object.hasOwn(commands,key)){e.preventDefault();explored();commands[key]()}
});
// Canvas gestures are attached via bindCanvas() so WebGPU fallback can replace the canvas cleanly.
function padPress(key){
  if(overlay.pad(key)||preferences.listen(key,2))return;
  if(social.active()){social.pad(key);return}
  if(!pop.hidden||!panel.hidden){
    const area=pop.hidden?panel:pop;
    if(key===4||key===5){
      const content=area.querySelector('.scroller')??area;
      content.scrollBy(0,content.clientHeight*(key===4?-.65:.65));
      return;
    }
    if(phoneOpen()&&area===panel){
      if(key===8||key===9)dismiss();
      else if(key===1)backPanel();
      else if(key===0&&panel.contains(doc.activeElement))doc.activeElement.click();
      else if(key>11)roamHud.hud.move(['arrowup','arrowdown','arrowleft','arrowright'][key-12]);
      return;
    }
    if(key===1||key===9){pop.hidden?backPanel():closeMenu(true);return}
    const options=[...area.querySelectorAll('button:not(:disabled),a[href],select,input[type=range]')].filter(b=>b.getClientRects().length);
    const i=options.indexOf(doc.activeElement);
    if(i>=0&&([14,15].includes(key)&&options[i].matches('input,select')||key===0&&options[i].matches('select'))){
      const el=options[i],delta=key===14?-1:1;
      if(el.matches('select'))el.selectedIndex=key===0?(el.selectedIndex+1)%el.length:Math.max(0,Math.min(el.length-1,el.selectedIndex+delta));
      else el.value=el.valueAsNumber+delta*5;
      for(const name of ['input','change'])el.dispatchEvent(new Event(name,{bubbles:true}));
      return;
    }
    if(key===0&&i>=0){options[i].click();return}
    if(key<12||!options.length)return;
    const delta=key===12||key===14?-1:1;
    let next=i+delta;
    if(area===panel&&body.dataset.panel==='destinations'&&(key===12||key===13)){
      const first=options.findIndex(el=>el.classList.contains('waypoint'));
      if(i>=first&&first>0){
        next=i+delta*2;
        if(next<first)next=first-1;
        if(next>=options.length)next=0;
      }
    }
    const button=options[i<0?0:(next+options.length)%options.length];
    button.focus({preventScroll:true});
    button.scrollIntoView({block:'nearest'});
    return;
  }
  if(stage===-1&&!roaming&&!body.classList.contains('clean')){
    const buttons=[...$('scene').querySelectorAll('button:not(:disabled)')].filter(b=>b.getClientRects().length);
    const index=buttons.indexOf(doc.activeElement);
    if(key>=12&&buttons.length){
      const delta=key===12||key===14?-1:1;
      buttons[index<0?0:(index+delta+buttons.length)%buttons.length].focus({preventScroll:true});
    }else if(key===0&&index>=0)buttons[index].click();
    else if(key===0)beginStory();
    else if(key===9&&view?.journey)explore();
    else if(key===1)($('storyStart').hidden?$('retryScene'):$('storyStart')).focus();
    return;
  }
  if(still||!view||roamKeys.pad(key)||social.pad(key))return;
  if(key===1){
    if(body.classList.contains('clean'))clean(false);
    else if(roaming)visit(-1,true,0,light);
    else if(stage>=0)back();
  }else if(key===8)clean(!body.classList.contains('clean'));
  else if(key===11)photograph();
  else if(roaming){
    const id={0:'leap',2:'interact',3:'eyes',5:'dance',9:'passport',12:'islandSounds'}[key];
    if(key===4)view.reset();
    else if(key===10)walking.toggleSprint();
    else if(id)$(id).click();
  }else if(shot===DESK){
    if([0,2,3,5,9].includes(key))controls.hit([0,2,3,5,9].indexOf(key));
    else if(key===4)view.reset();
    else if(key===12)toggleSounds();
  }else if(shot===POV){
    if(key===9&&stage===0){camera(DESK);return}
    if(key===0||key===2||key===5)$('cheer').click();
    else if(key===4)resetView();
    else if(key===13)turnAround();
    else if(key===3&&view.journey)explore(true,stage,false);
    else if(key===12)toggleSounds();
  }else if(stage>=0&&(key===0||key===3))camera(POV);

}
gamepad({
  remap:playing3d,toggle:()=>prefs.sprint,
  disconnect(){halt();if(roaming)overlay.pause('Controller disconnected. Use the keyboard, touch or reconnect.')},
  active:()=>!overlay.open&&!session.menu?.consuming&&!still&&view&&!social.active()&&panel.hidden&&pop.hidden&&(roaming||closeView()),
  mode:()=>roaming?view?.journey?.mode:'',
  move:walking.gamepad,
  press:key=>{if(!session.menu||!session.menu.consuming&&key!==9)padPress(key)},
  sample:pad=>roamKeys.sample(session.menu?.consuming?null:pad)
});
function followLocation(){
  syncSetLink();social.reset();
  const next=preset(config.dusk);
  if(next.roaming){
    if(!roaming||next.first!==eyesOnly||light!==next.light||arrival!==next.arrival){
      explore(false,next.arrival,next.first,next.light);
    }
    return;
  }
  if(roaming||next.stage!==stage||next.shot!==shot||next.light!==light){
    visit(next.stage,false,next.shot,next.light,false,next.facingCrowd);
  }else if(next.facingCrowd!==facingCrowd){
    facingCrowd=next.facingCrowd;
    view?.faceCrowd?.(facingCrowd);poster();
  }
}
window.addEventListener('hashchange',followLocation);
window.addEventListener('popstate',followLocation);
window.addEventListener('resize',poster);
reducedMedia.addEventListener?.('change',e=>{
  if(storage.get('motion')!=null)return;
  if(e.matches)controls.stop();
  config.motion=!e.matches;view?.motion(!e.matches);
  body.classList.toggle('reduced',e.matches);
});
body.classList.toggle('reduced',!config.motion);
$('markers').hidden=!config.labels;
if(roaming)explore(false,requested.arrival);
else visit(stage,false,shot,light,false,requested.facingCrowd);
playback();
const requestedSet=params.get('set');
if(requestedSet){
  const s=sets.find(s=>setSlug(s)===requestedSet||s.id===requestedSet||
    videoChoices.get(s.artist)?.some(clip=>clip.id===requestedSet));
  if(s&&videos.get(s)){
    if(!roaming&&stage<0)visitSlot(s.stage,s,true);
    const mix=params.get('mix'),vid=params.get('v');
    const clips=videos.choices(s).filter(clip=>!clip.custom);
    const recording=(mix?clips.find(c=>c.audio&&(mix==='1'||c.id.endsWith('/'+mix))):
      clips.find(c=>!c.audio&&(c.id===vid||c.id===requestedSet)))??clips[0];
    if(recording){
      const list=recording.audio?sets.filter(s=>videos.get(s,'mixes')):series(s);
      shows.open(s,list,{start:false,from:recording.audio?'mixes':'lineup',recording});
    }
  }
}else if(params.has('artists')||params.has('artist')){
  const name=params.get('artist');
  const selected=sets.find(s=>s.id===name||setSlug(s)===name);
  tab('artists',selected);
  if(selected)book.edit(selected);
}
// WebGPU on hardware GPUs by default, falling back to WebGL 2.
// ?renderer=webgpu or ?renderer=webgl forces one.
async function chooseDevice(allowWebGPU=true){
  const wanted=params.get('renderer');
  if(!allowWebGPU||wanted==='webgl'||!navigator.gpu)return null;
  try{
    const {gpuDevice}=await import('./gpu/device.js');
    const device=await gpuDevice();
    if(!device)return null;
    if(device.software&&wanted!=='webgpu'){device.destroy();return null}
    return device;
  }catch(error){console.warn('WebGPU is not available',error);return null}
}
function replaceCanvas(){
  const fresh=canvas.cloneNode(false);
  delete fresh.dataset.renderer;delete fresh.dataset.lens;delete fresh.dataset.tracing;delete fresh.dataset.people;
  canvas.replaceWith(fresh);
  canvas=fresh;
  bindCanvas(canvas);
}
let fellBack=false;
async function load(allowWebGPU=true){
  const device=await chooseDevice(allowWebGPU);
  if(still)return;
  const fallbackOnError=!!device&&allowWebGPU&&params.get('renderer')!=='webgpu';
  autoWebGPU=fallbackOnError;
  const fallback=reason=>{
    if(fellBack||still)return;
    fellBack=true;autoWebGPU=false;gpuFallback=null;
    console.warn('Falling back to WebGL 2:',reason);
    halt();
    social.reset();
    if(view?.world?.enabled)view.world.save();
    // Back and phone shortcuts must not reach the old HUD during the swap.
    if(roaming)dismiss();
    roamHud?.dispose();roamHud=null;
    view?.dispose?.();view=null;
    body.classList.remove('ready');
    $('loading').hidden=false;
    device?.destroy?.();
    replaceCanvas();
    load(false).catch(error=>{console.warn('Using festival gallery',error);gallery()});
  };
  gpuFallback=fallbackOnError?fallback:null;
  const context=!device&&canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
  if(!device&&!context)return gallery();
  canvas.dataset.renderer=device?'webgpu':'webgl';
  if(body.dataset.panel==='guide'){panel.querySelector('.scroller').remove();settings();panel.querySelector('.preferences button').focus()}
  $('roam').hidden=false;
  const [{mount},{roamUI},missions,actors]=await Promise.all([
    import('./view.js'),import('./roam-ui.js'),import('./missions.js'),import('./job-cast.js')]);
  story=[...missions.story,...(missions.contracts??[])];cast=actors;
  if(still)return;
  const initial={stage,shot,context,device,dusk:light!=='day',graphics:{choice:config.quality,custom:config.graphics},tracing:config.tracing,wet:config.wet,traceStatus,
    reduced:!config.motion,player:radio,pins,ready:activate,sync:config.sync};
  initial.progress=storage.get('passport')||{};
  initial.waitForGuest=roaming&&!!(atGate(arrival)||playing(arrival)||savedLead(initial.progress));
  initial.hour=refreshClock;
  initial.sounds=surroundings;
  initial.event=activity;
  initial.status=body=>roamHud?.status(body);
  initial.nearby=social.update;
  initial.storage=storage;initial.toast=toast;
  if(fallbackOnError)initial.onGpuError=err=>fallback(err.message||err);
  let world;
  try{
    world=await mount(canvas,initial);
  }catch(error){
    if(fallbackOnError){fallback(error);return}
    throw error;
  }
  if(still||fellBack&&device){world.dispose();return}
  view=world;preferences.apply();overlay.bind(view.world);
  // Automated checks drive the same API as the controls.
  if(params.has('debug'))globalThis.tmr=world;
  $('roam').hidden=!world.journey;
  storyLink();
  if(world.journey){
    roamHud=roamUI({renderer:()=>view,dismiss,tab,toast,viewChange,runDesk,storage,onboarding});
  }else offerRetry('Retry Free Roam','Island paths unavailable');
  if(roaming){
    if(world.journey)explore(false,arrival);
    else{
      visit(-1,false);
      history.replaceState({},'',location.pathname+location.search);
      toast('Free Roam needs the island paths');
    }
  }else if(initial.stage!==stage||initial.shot!==shot)view.focus(stage,shot);
  if(facingCrowd)view.faceCrowd(true,true);
  if(initial.graphics.choice!==config.quality||initial.graphics.custom!==config.graphics)view.graphics(config.quality,config.graphics);
  if(initial.tracing!==config.tracing)view.tracing(config.tracing);
  // A replacement renderer can finish underneath an existing pause or
  // credits dialog. Keep the new world frozen until the player resumes.
  if(roaming&&overlay.open)view.pause(true);
  else if(roaming&&doc.hidden)overlay.pause('You left this tab.');
  if(session.menu?.active)session.pause(true);
  if(initial.wet!==config.wet)view.wet(config.wet);
  if(initial.reduced===config.motion)view.motion(config.motion);
  if(initial.sync!==config.sync)view.sync(config.sync);
  lamp(light);
}
function gallery(){
  if(still)return;
  discardSceneFiles();
  social.reset();
  offerRetry(params.has('gallery')?'Try 3D':'Retry 3D','Gallery view');
  if(view?.world?.enabled)view.world.save();
  controls.show(false);
  halt();hideWalkHint();
  radio.listen();
  surroundings.focus(false);
  $('storyStart').hidden=$('roam').hidden=true;
  roamHud?.dispose();
  if(roaming){
    roaming=false;stage=-1;shot=0;
    body.dataset.view='map';showCamera();
    history.replaceState({},'',location.pathname+location.search);
    doc.title='TMR Lands — Festival Island';
  }
  if(['destinations','album','phone'].includes(body.dataset.panel))dismiss();
  view?.dispose?.();
  roamHud=null;
  returnToField=false;
  still=true;body.classList.add('still');body.classList.remove('ready');
  if(pop.dataset.open==='theme')closeMenu();
  light=nearestLight(light);
  $('mapTools').hidden=true;$('markers').hidden=false;
  $('hint').hidden=true;
  canvas.setAttribute('tabindex','-1');
  canvas.setAttribute('aria-hidden','true');
  view={refresh:poster,touch(){},pan(){},zoom(){},rotate(){},ground(){return -1},north(){},reset(){},focus(){},dusk(){},cue(){},tracing(){},motion(){},quality(){},sync(){}};
  preferences.apply();
  import('./preview.js').then(module=>{
    preview=module.preview;
    poster();
  }).catch(()=>toast('Gallery unavailable'));
  $('loading').hidden=true;
  if(body.dataset.panel==='guide'){dismiss();tab('guide')}
  toast(params.has('gallery')?'Gallery view · Choose a stage':'Gallery view · 3D is unavailable here');
}
session.pause=paused=>{
  if(paused){
    halt();
    if(doc.pointerLockElement)doc.exitPointerLock();
    if(view?.world?.enabled)view.world.save();
  }
  view?.pause?.(paused||!panel.hidden);
  surroundings.focus(!paused&&(roaming||closeView()));
};
bindCanvas(canvas);
if(params.has('gallery'))gallery();
else load().catch(error=>{console.warn('Using festival gallery',error);gallery()});
