import {stages} from './data.js';
import {sets,venues,dateLabel,time} from './timetable.js';
import {watchURL,otherVideos,picks} from './recordings.js';
import {stream} from './stream.js';
import {audioStream} from './audio-stream.js';
import {mixes,audioURL} from './mixes.js';
import {SetClock} from './set-clock.js';
import {media} from './media.js';
import {icon} from './icons.js';

const $=id=>document.getElementById(id);
const highlights=[
  ['Martin Garrix','Steve Aoki','Swedish House Mafia'],
  ['Pegassi','Mind Against','DJ Tennis'],
  ['WUKONG','Amber Broos b2b Space 92','Kevin de Vries b2b MORTEN'],
  ['Elfigo','Third Party','Netsky'],
  ['Marsh','Infected Mushroom','Lucas & Steve']
];
export function featured(stage,day){
  const artist=highlights[Math.max(0,stage)][day];
  return sets.find(s=>s.artist===artist&&s.day===day);
}
export const setSlug=set=>set.artist.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
export function setKey(s){
  const slug=setSlug(s);
  return sets.some(other=>other!==s&&setSlug(other)===slug)?s.id:slug;
}
export function setArtwork(set,small=false){
  const scene=set.stage?stages[set.stage].id:'mainstage';
  const light=set.start<990?'day':set.start<1140?'gold':'blue';
  return media('gallery/wide/'+scene+'-'+light+'-'+(small?0:1)+'.webp');
}

export function concert({catalogue,radio,book,refresh,browse,join,prepare,toast}){
  const panel=$('concert'),screen=$('setScreen');
  let set=null,video=null,clock=null,player=null,status='',queue=[],origin='';
  let stamp=0,sampled=0,resume=0;
  function more(on){
    panel.classList.toggle('expanded',on);
    $('setName').setAttribute('aria-expanded',on);
  }
  document.addEventListener('pointerdown',e=>{
    if(!panel.contains(e.target))more(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&panel.classList.contains('expanded')){
      more(false);e.stopPropagation();$('setName').focus();
    }
  },true);
  // Keep the source accessible even when an upload disallows embedding.
  function destination(){
    return video.audio?audioURL(video):watchURL(video.id,player?.time()||resume);
  }
  function alongside(){
    if(!video)return;
    player?.pause();
    more(false);
    const w=Math.max(410,Math.round(innerWidth*.35)),h=Math.min(740,innerHeight);
    const pos='left='+Math.max(0,Math.round(window.screenX+innerWidth-w))+',top='+Math.max(0,window.screenY);
    window.open(destination(),'_blank','popup=yes,noopener,width='+w+',height='+h+','+pos);
  }
  $('sideBySide').onclick=alongside;
  $('watch').addEventListener('click',()=>{
    $('watch').href=destination();player?.pause();
  });
  function seconds(){
    if(!player)return 0;
    // The IFrame API reports time at intervals. Interpolate only between
    // those reports, and never through a pause, seek or network stall.
    const raw=player.time(),now=performance.now();
    if(raw!==sampled){sampled=raw;stamp=now}
    return raw+(status==='playing'?Math.min(.325,(now-stamp)/1000):0);
  }
  function tempo(){
    $('bpm').textContent=clock.taps.length===0?'≈ '+clock.bpm+' BPM':
      clock.taps.length<3?'Keep tapping':clock.bpm+' BPM';
    $('resetBeat').disabled=!clock.taps.length;
  }
  function tap(){
    if(!set)return;
    if(status!=='playing'){toast('Play the set first');return}
    clock.tap(seconds());tempo();
  }
  $('tapTempo').onclick=tap;
  $('resetBeat').onclick=()=>{clock.reset();tempo()};
  const states={preview:'Ready to play',loading:'Connecting to YouTube',ready:'Press play in the player',
    buffering:'Buffering',playing:'Playing',paused:'Paused',ended:'Set finished',error:'Playback unavailable'};
  function change(next){
    status=next;panel.dataset.state=next;
    if(next==='playing'||next==='ended')resume=0;
    $('onAir').textContent=next==='loading'?'Connecting to '+provider():states[next];
    stamp=performance.now();
    if(next==='ended'&&$('chain').checked&&!document.hidden&&queue.length>1&&queue.indexOf(set)<queue.length-1){
      skip(1);return;
    }
    refresh();
  }
  const provider=()=>video.audio?'SoundCloud':'YouTube';
  const seriesClip=s=>catalogue.get(s,origin);
  function alternate(){
    const clip=video.audio?catalogue.get(set):mixes.get(set.artist);
    return clip&&clip.id!==video.id?clip:null;
  }
  function swap(){
    const next=alternate();
    if(!next)return;
    const from=next.audio?'mixes':'lineup';
    const pool=sets.filter(s=>next.audio?mixes.has(s.artist):s.venue===set.venue&&catalogue.get(s));
    const at=pool.indexOf(set);
    open(set,[...pool.slice(at),...pool.slice(0,at)],{from});
  }
  function switchLabel(clip){
    return clip.audio?icon('headphones',16)+clip.event.split(' · ')[0]+' · '+clip.minutes+' min':
      icon('play',14)+'Video · '+clip.event;
  }
  $('swapSource').onclick=swap;
  function slate(reason){
    screen.replaceChildren();
    const el=document.createElement('div');
    el.className='setSlate';
    el.style.backgroundImage='linear-gradient(0deg,#0d0b1ae8,#0d0b1a55),url("'+setArtwork(set)+'")';
    const note=document.createElement('p');
    note.textContent=reason||set.artist+' · '+video.event;
    const action=document.createElement('button');
    action.className='primary capsule';
    action.innerHTML=icon('play',17)+(video.audio?'Play mix':'Play set');
    action.onclick=connect;
    el.append(note,action);
    const other=alternate();
    if(other&&navigator.onLine&&location.protocol!=='file:'){
      const choice=document.createElement('button');
      choice.className='switchSet';
      choice.innerHTML=switchLabel(other);
      choice.title=other.event+' · '+(other.audio?'SoundCloud':'YouTube');
      choice.onclick=swap;
      el.append(choice);
    }
    if(reason){
      action.innerHTML='Open on '+provider()+' '+icon('open',16);
      action.onclick=alongside;
      const options=document.createElement('div');
      options.className='retryOptions';
      const retry=document.createElement('button');
      const minutes=Math.floor(resume/60),seconds=String(Math.floor(resume)%60).padStart(2,'0');
      retry.innerHTML=icon('turn',14)+(resume?'Resume '+minutes+':'+seconds:'Retry');
      retry.onclick=connect;
      options.append(retry);
      if(location.protocol==='file:'){
        action.textContent='Open online game';
        action.onclick=()=>window.open('https://tomorrowland.saksorn.com/?set='+setKey(set)+(video.audio?'&mix=1':''),'_blank','noopener');
        if(video.custom)action.remove();
        retry.textContent='Open on '+provider()+' ↗';
        retry.onclick=alongside;
      }else if(navigator.onLine){
        const choice=otherVideos.get(set.artist);
        const alternative=document.createElement('button');
        if(choice&&choice.id!==video.id&&!video.custom&&!video.audio){
          alternative.innerHTML=icon('play',13)+choice.event;
          alternative.onclick=()=>open(set,queue,{from:origin,recording:choice});
        }else if(!other){
          const another=selections()[0];
          if(another){
            alternative.innerHTML=icon('play',13)+'Try '+another.artist;
            alternative.onclick=()=>open(another,selections(),{from:'picks'});
          }
        }
        if(alternative.onclick)options.append(alternative);
      }
      el.append(options);
    }
    screen.append(el);
  }
  function connect(){
    player?.stop();
    screen.innerHTML='<span class="connecting" role="status">Connecting to '+provider()+'…</span>';
    const createPlayer=video.audio?audioStream:stream;
    player=createPlayer(screen,{
      state:change,
      failure(reason,at){
        player=null;resume=at>=2?Math.floor(at):0;
        $('watch').href=destination();
        slate(reason);change('error');upcoming();
      }
    });
    player.start(video.id,set.artist,resume);
  }
  function mark(){
    if(!set)return;
    const saved=book.saved(set);
    $('slotHeart').setAttribute('aria-pressed',saved);
    const label=saved?'Remove from My Plan':'Add to My Plan';
    $('slotHeart').title=label;
    $('slotHeart').setAttribute('aria-label',label);
  }
  function selections(){
    const names=picks.filter(artist=>artist!==set.artist);
    return names.map(name=>sets.find(s=>s.artist===name)).filter(s=>s&&!catalogue.get(s)?.custom);
  }
  function upcoming(){
    const current=queue.indexOf(set);
    const suggest=status==='error'&&origin!=='mixes';
    const list=suggest?selections():queue;
    const next=suggest?list:queue.slice(current+1);
    $('skipShow').disabled=queue.length<2;
    $('chain').disabled=queue.length<2;
    $('upLabel').textContent=suggest?'More DJ sets':origin==='plan'?'My Plan':next.length?'Up next':'Start again';
    const rows=$('upNext');
    rows.replaceChildren();
    for(const s of (next.length?next:queue).slice(0,5)){
      const item=document.createElement('button');
      item.innerHTML='<img alt=""><span><b></b><small></small></span>'+icon('play',14);
      item.querySelector('img').src=setArtwork(s,true);
      item.querySelector('b').textContent=s.artist;
      item.querySelector('small').textContent=(suggest?catalogue.get(s):seriesClip(s)).event;
      item.onclick=()=>open(s,list,{from:suggest?'picks':origin});
      rows.append(item);
    }
  }
  function skip(delta){
    if(queue.length>1)open(queue[(queue.indexOf(set)+delta+queue.length)%queue.length],queue,{from:origin});
  }
  function open(next,list,{start=true,from='lineup',recording}={}){
    more(false);
    const clip=recording??catalogue.get(next,from);
    if(!clip)return;
    if(set===next&&clip.id===video.id&&status!=='ended'){
      origin=from;queue=list.filter(seriesClip);
      if(!queue.includes(set))queue.unshift(set);
      upcoming();
      if(start&&(!player||status==='preview'))connect();
      else if(start&&['paused','ready'].includes(status))player.toggle();
      return;
    }
    player?.stop();player=null;
    video=clip;set=next;origin=from;
    stamp=performance.now();sampled=0;resume=0;
    queue=list.filter(seriesClip);
    if(!queue.includes(set))queue.unshift(set);
    clock=new SetClock(set.artist);
    status='preview';
    panel.hidden=false;
    document.body.classList.add('broadcast');
    radio.pause();
    $('headliner').textContent=set.artist;
    $('eventName').textContent=video.event;
    $('setName').title=set.artist+' · '+video.event;
    $('channel').textContent=video.channel;
    $('channel').title='YouTube · '+video.channel;
    const link=$('watch');
    link.href=destination();
    link.innerHTML=provider()+icon('open',14);
    link.title='Open on '+provider();
    link.setAttribute('aria-label',link.title);
    panel.dataset.source=video.audio?'audio':'video';
    const option=alternate();
    $('swapSource').hidden=!option;
    if(option){
      $('swapSource').innerHTML=switchLabel(option);
      $('swapSource').title=option.event+' · '+(option.audio?'SoundCloud':'YouTube');
    }
    $('showOptions').scrollTop=0;
    $('slotTime').textContent=dateLabel(set.day)+' · '+time(set.start)+'–'+time(set.end)+' ICT · '+venues[set.venue].name;
    $('joinShow').querySelector('span').textContent='Join '+stages[set.stage].name;
    panel.style.setProperty('--artist',stages[set.stage].hue);
    mark();tempo();upcoming();
    if(start)connect();
    else{slate();change('preview')}
    prepare();
  }
  function close(){
    if(!set)return;
    player?.stop();player=null;
    set=video=clock=null;queue=[];status='';
    screen.replaceChildren();$('upNext').replaceChildren();
    more(false);panel.hidden=true;
    document.body.classList.remove('broadcast');
    refresh();prepare();
  }
  function toggle(){
    if(!set)return;
    if(!player)connect();
    else player.toggle();
  }
  $('stopShow').onclick=close;
  $('browseSets').onclick=()=>{more(false);browse(set)};
  $('editVideo').onclick=()=>{more(false);browse(set,true)};
  $('setName').onclick=()=>{
    if(getComputedStyle(panel).getPropertyValue('--compact').trim()==='1')more(!panel.classList.contains('expanded'));
    else $('editVideo').click();
  };
  $('joinShow').onclick=()=>{more(false);join(set)};
  $('skipShow').onclick=()=>skip(1);
  $('slotHeart').onclick=()=>{book.toggle(set);mark()};
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)player?.pause();
  });
  window.addEventListener('pagehide',()=>player?.pause());
  return {
    open,close,toggle,mark,tap,
    get current(){return set},
    get recording(){return video},
    get playing(){return status==='playing'},
    get active(){return status==='playing'?video:null},
    get index(){return set?.stage},
    get bpm(){return clock?.bpm},
    get position(){return clock?Math.max(0,seconds()+clock.offset):0},
    cue(){return status==='playing'?clock.cue(seconds(),set.stage):null}
  };
}
