import {stages} from './data.js';
import {sets,time,days,dateLabel,venues,byId} from './timetable.js';
import {featured,setArtwork} from './concert.js';
import {icon} from './icons.js';
import {picks,searchURL,videoId,videoLabel,runtime} from './recordings.js';

const escape=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const fold=value=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
const searchTerms=new Map(sets.map(s=>[s,fold([s.artist,venues[s.venue].name,
  stages[s.stage].name,stages[s.stage].genre].join(' '))]));
const check=(a,b)=>a.id!==b.id&&a.day===b.day&&a.start<b.end&&a.end>b.start;
const dateTabs=(day,directory)=>'<div class="days" role="group" aria-label="Festival day or artist directory">'+days.map((name,i)=>
  '<button data-day="'+i+'" aria-pressed="'+(i===day&&!directory)+'" title="'+dateLabel(i)+'">'+name.slice(0,3)+' '+(i+11)+'</button>').join('')+
  '<button id="artistDirectory" aria-pressed="'+directory+'">Artists</button></div>';

export function schedule({panel,storage,toast,visit,tab,radio,play,playSet,catalogue,original}){
  // Numeric bookmarks from the fictional schedule must never silently
  // become different artists. Keep them separate from the 2026 plan.
  const stored=storage.get('plan26');
  const saves=new Set((Array.isArray(stored)?stored:[]).filter(id=>byId.has(id)));
  const count=document.querySelector('#count');
  let day=0,filter=-1,stage=-1,plan=false,directory=false,query='',kind='all',selection=[];
  const find=id=>panel.querySelector('#'+id);
  function reveal(button){
    button?.focus({preventScroll:true});
    button?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  const acrossDays=()=>directory||!!query.trim()||kind==='picks'||kind==='mixes';
  const sourceFor=s=>catalogue.get(s,kind);
  const saved=s=>saves.has(s.id);
  const savedSets=()=>sets.filter(saved);
  function update(){
    count.textContent=saves.size;count.hidden=!saves.size;
  }
  function toggle(set){
    const want=!saved(set);
    if(want)saves.add(set.id);else saves.delete(set.id);
    const persisted=storage.set('plan26',[...saves]);
    const conflict=want&&savedSets().some(other=>check(set,other));
    toast(!persisted?'Saved for this visit only':conflict?'Saved with a time overlap':want?'Added to My Plan':'Removed from My Plan');
    update();results();radio.show?.mark();
  }
  function row(s,marked){
    const st=stages[s.stage],yes=saved(s),clip=sourceFor(s);
    const overlap=yes?marked.filter(other=>check(s,other)):[];
    const warning=overlap.length?'<em>'+icon('alert',13)+'Overlaps '+escape(overlap.map(o=>o.artist).join(' and '))+'</em>':'';
    const venue=venues[s.venue].name;
    const second=videoLabel(clip);
    const title=escape(s.artist+' · '+venue+' · '+dateLabel(s.day)+' at '+time(s.start));
    const label=(clip?'Play ':'Find a video for ')+title+' · '+escape(second);
    return `<article class="set" data-slot="${s.id}" style="--c:${st.hue}">
      <button class="set-time" data-visit="${s.stage}" title="Visit ${st.name}">${time(s.start)}<small>${time(s.end)}</small></button>
      <button class="set-link" data-choose="${s.id}" title="Choose a recording · ${dateLabel(s.day)} at ${time(s.start)}">
        <span><b>${escape(s.artist)} ${icon('right',12)}</b><small>${venue} · ${escape(second)}</small>${warning}</span>
      </button>
      <button class="quickPlay ${clip?'video-play':'video-link'}" data-show="${s.id}" aria-label="${label}" title="${label}">
        ${icon(clip?.audio?'headphones':clip?'play':'link',15)}
      </button>
      <button class="star" aria-pressed="${yes}" title="${yes?'Remove from My Plan':'Add to My Plan'}" aria-label="${yes?'Remove ':'Save '}${title}" data-save="${s.id}">${icon('plan',20)}</button>
    </article>`;
  }
  function artistRow(s){
    const options=catalogue.choices(s),n=options.filter(v=>!v.audio).length,audio=options.length-n;
    const bits=[];
    const initials=s.artist.split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase();
    if(n)bits.push(n+' YouTube video'+(n===1?'':'s'));
    if(audio)bits.push(audio+' audio mix'+(audio===1?'':'es'));
    return `<button class="artistRow" data-choose="${s.id}">
      <i aria-hidden="true" style="--tint:${stages[s.stage].hue}"><img loading="lazy" src="${setArtwork(s,true)}" alt="">${escape(initials)}</i>
      <span><b>${escape(s.artist)}</b><small>${bits.join(' · ')||'Find a recording'}</small></span>
      ${icon('right',15)}</button>`;
  }
  function feature(rows){
    const show=featured(stage,day);
    const s=rows.includes(show)&&sourceFor(show)?show:rows.find(s=>sourceFor(s)?.local)??rows.find(sourceFor);
    if(!s)return '';
    const clip=sourceFor(s);
    return `<button class="feature" data-show="${s.id}" title="Play on ${clip.audio?'SoundCloud':'YouTube'}">
      <img src="${setArtwork(s)}" alt="">
      <span><small>${icon('pulse',15)}${escape(videoLabel(clip))}</small><strong>${escape(s.artist)}</strong>
      <span>${venues[s.venue].name} · ${time(s.start)} ICT</span></span>
      <i>${icon('play',18)}</i></button>`;
  }
  function refreshMusic(){
    const el=find('stageRadio');
    if(el){
      const active=!radio.show?.current&&radio.index===stage&&radio.playing;
      el.innerHTML=icon(active?'pause':'play',14)+'Island Radio · '+stages[stage].track;
    }
    const current=radio.show?.current;
    for(const row of panel.querySelectorAll('[data-show],[data-choose]')){
      const match=(row.dataset.show??row.dataset.choose)===current?.id;
      if(match)row.setAttribute('aria-current','true');
      else row.removeAttribute('aria-current');
    }
  }
  function results(){
    const container=find('results');
    if(!container)return;
    const position=container.scrollTop,marked=savedSets(),needle=fold(query);
    const scoped=plan?marked:sets.filter(s=>
      (s.day===day||acrossDays())&&
      (filter===-1||filter===s.venue)&&
      (stage<0||s.stage===stage)&&
      (!needle||searchTerms.get(s).includes(needle)));
    selection=plan||kind==='all'?scoped:scoped.filter(s=>{
      const clip=sourceFor(s);
      if(kind==='picks')return picks.includes(s.artist)&&!!clip;
      if(kind==='local')return clip?.local;
      if(kind==='video')return clip&&!clip.audio;
      return clip;
    });
    if(plan&&!selection.length){
      container.innerHTML=`<div class="saved-empty">
        <i>${icon('plan',29)}</i>
        <h3>Pick your first set</h3><p>Tap the heart beside an artist. Save your favorites and see which times overlap.</p>
        <button class="primary" id="explore">Explore lineup</button></div>`;
      return;
    }
    if(directory){
      const unique=new Map();
      for(const s of selection)if(!unique.has(s.artist))unique.set(s.artist,s);
      selection=[...unique.values()].sort((a,b)=>a.artist.localeCompare(b.artist,'en',{sensitivity:'base'}));
    }
    const totals=selection.length+' '+(directory?'artist':'set')+(selection.length===1?'':'s');
    let body='';
    if(!plan&&!acrossDays())body=feature(selection);
    if(plan){
      const first=selection.find(s=>catalogue.get(s));
      body+='<div class="subline"><span>'+totals+' saved</span>'+
        (first?'<button class="play-plan" data-show="'+first.id+'">'+icon('play',12)+'Play My Plan</button>':'')+
        '<button id="explore">Lineup '+icon('right',13)+'</button></div>';
    }else{
      const options=['All stages',...venues.map(v=>v.name)].map((name,i)=>
        '<option value="'+(i-1)+'"'+(filter===i-1?' selected':'')+'>'+name+'</option>').join('');
      const records=[['all','All sets'],['full','Full sets'],['mixes','Audio mixes'],['picks','DJ picks'],['local','Thailand videos'],['video','All videos']].map(([id,name])=>
        '<option value="'+id+'"'+(kind===id?' selected':'')+'>'+name+'</option>').join('');
      body+='<div class="subline">'+(stage<0?
        '<select aria-label="Filter by stage" id="filter">'+options+'</select>':
        '<button id="allStages">'+icon('left',14)+'All stages</button>')+
        '<select aria-label="Filter by recording" id="recordings">'+records+'</select><span aria-live="polite">'+totals+'</span></div>';
    }
    if(kind==='mixes'&&!plan&&selection.length){
      body+='<p class="mix-note">'+icon('headphones',16)+'DJ mixes on SoundCloud · All days</p>';
    }
    if(!selection.length){
      body+='<div class="saved-empty"><i>'+icon('search',26)+'</i><h3>No matching sets</h3><p>Try another artist, stage or recording.</p><button class="primary" id="showAll">Clear filters</button></div>';
    }
    if(directory){
      body+=selection.map(artistRow).join('');
    }else for(const [i] of days.entries()){
      const rows=selection.filter(s=>s.day===i);
      if(!rows.length)continue;
      if(plan||acrossDays())body+='<h3 class="result-label">'+dateLabel(i)+'</h3>';
      body+=rows.map(s=>row(s,marked)).join('');
    }
    if(selection.length&&!directory)body+='<p class="schedule-note">Choose an artist for more recordings or a time to visit a stage. Times are local to Thailand.</p>';
    container.innerHTML=body;
    container.scrollTop=position;
    refreshMusic();
  }
  function paint(){
    const content=find('listBody');
    const source=stage>=0?'<button id="stageRadio"></button>':'<button id="original">'+icon('lineup',13)+'Island Radio</button>';
    const placeholder=Number(document.body.dataset.text)>100?'Search':'Search artists or stages';
    const search='<div class="find">'+icon('search',18)+'<input type="text" autocomplete="off" spellcheck="false" placeholder="'+placeholder+'" aria-label="Search artists, stages or genres"><button id="clear" aria-label="Clear search">'+icon('close',17)+'</button></div>';
    content.innerHTML='<div class="edition"><span>Thailand 2026 · ICT</span>'+source+'</div>'+
      (!plan?'<div class="filters">'+search+dateTabs(day,directory)+'</div>':'')+
      '<div class="scroller" id="results"></div>';
    if(!plan){
      content.querySelector('.find input').value=query;
      content.querySelector('.days').hidden=!directory&&acrossDays();
    }
    results();
  }
  function setup(active,selected,focusSet,artists=false){
    directory=artists;
    plan=active==='plan';stage=selected;query='';
    if(focusSet)day=focusSet.day;
    if(plan||stage>=0||focusSet||directory){filter=-1;kind='all'}
    panel.insertAdjacentHTML('beforeend','<div id="listBody"></div>');
    paint();
    panel.scrollTop=0;
  }
  function search(value){
    const input=panel.querySelector('.find input');
    if(!input)return;
    input.value=query=value;
    panel.querySelector('.days').hidden=!directory&&acrossDays();
    results();
    find('results').scrollTop=0;
  }
  function playVideo(s){
    playSet(s,selection,plan?'plan':kind==='all'?'lineup':kind);
  }
  function edit(s,previous){
    // Short windows scroll the whole panel. On taller ones only the list
    // scrolls. Keep the original row even when switching an artist's slot.
    const origin=previous??{id:s.id,list:find('results').scrollTop,panel:panel.scrollTop};
    const choices=catalogue.choices(s);
    const remembered=catalogue.get(s);
    const selected=radio.show?.current===s?radio.show.recording:remembered;
    const slots=sets.filter(other=>s.artist===other.artist);
    const sources=choices.map((clip,index)=>{
      const provider=clip.audio?'SoundCloud':'YouTube';
      const label=clip.custom?'Your YouTube link':videoLabel(clip);
      const playing=clip.id===radio.show?.recording?.id&&radio.show.current===s;
      const detail=clip.custom?clip.id:provider+' · '+clip.channel;
      return `<button class="sourceChoice" data-source="${index}" aria-current="${selected?.id===clip.id}" title="Play recording">
        <i>${icon(playing&&radio.show.playing?'pulse':clip.audio?'headphones':'play',16)}</i>
        <span><b>${escape(label)}</b><small>${escape(detail)}</small></span>
        <time>${runtime(clip)}</time></button>`;
    }).join('');
    const multiple=slots.length>1;
    const where=slot=>dateLabel(slot.day)+' · '+time(slot.start)+' ICT · '+venues[slot.venue].name;
    const content=find('listBody');
    content.innerHTML=`<div class="scroller sourceForm" data-slot="${s.id}">
      <button id="backToSets">${icon('left',16)}Back to ${directory?'artists':plan?'My Plan':'sets'}</button>
      <h3>${escape(s.artist)}</h3>
      ${multiple?'<select aria-label="Festival slot" id="whichSlot">'+slots.map(slot=>'<option value="'+slot.id+'"'+(slot===s?' selected':'')+'>'+where(slot)+'</option>').join('')+'</select>':'<p>'+where(s)+'</p>'}
      ${sources?'<h4>Choose a recording</h4><div class="sourceChoices">'+sources+'</div><p class="rememberSource">Your choice is remembered for this slot on this device.</p>':''}
      <a href="${searchURL(s.artist)}" target="_blank" rel="noopener">Find a set on YouTube ${icon('open',16)}</a>
      <form id="setLink">
        <label for="videoLink">YouTube link</label>
        <input id="videoLink" inputmode="url" placeholder="Paste a video link" autocomplete="off" spellcheck="false">
        <span id="linkNote" role="status">Saved for this time slot on this device.</span>
        <button class="primary capsule">${icon('play',15)}Play set</button>
      </form>
      ${choices.some(o=>o.custom)?'<button id="forgetLink">Remove my link</button>':''}
      <button class="chip" data-visit="${s.stage}">${icon('pin',16)}Visit ${stages[s.stage].name}${icon('right',16)}</button></div>`;
    const back=()=>{
      paint();
      find('results').scrollTop=origin.list;
      panel.scrollTop=origin.panel;
      reveal(panel.querySelector('[data-choose="'+origin.id+'"]'));
    };
    find('backToSets').onclick=back;
    if(multiple)find('whichSlot').onchange=e=>edit(byId.get(e.target.value),origin);
    for(const button of content.querySelectorAll('[data-source]')){
      button.onclick=()=>{
        const choice=choices[Number(button.dataset.source)];
        const saved=catalogue.choose(s,choice.id);
        let from=plan?'plan':'lineup',queue=selection;
        if(!plan&&choice.audio){
          from='mixes';queue=sets.filter(slot=>catalogue.get(slot,'mixes'));
        }
        playSet(s,queue,from,choice);
        if(!saved)toast('Recording selected for this visit only');
      };
    }
    if(find('forgetLink'))find('forgetLink').onclick=()=>{
      catalogue.replace(s,null);
      if(radio.show?.current===s&&radio.show.recording?.custom)radio.show.close();
      back();
    };
    find('setLink').onsubmit=e=>{
      e.preventDefault();
      const id=videoId(find('videoLink').value);
      if(!id){
        find('linkNote').textContent='Paste the link to one YouTube video.';
        find('videoLink').focus();return;
      }
      const persisted=catalogue.replace(s,id);
      playSet(s,selection,plan?'plan':'lineup');
      if(!persisted)toast('Link saved for this visit only');
    };
    panel.scrollTop=0;
    const first=content.querySelector('.sourceChoice')??find('videoLink');
    const fits=first.getBoundingClientRect().bottom<=panel.getBoundingClientRect().bottom;
    reveal(previous?find('whichSlot'):fits?first:find('backToSets'));
  }
  panel.addEventListener('input',e=>{
    if(e.target.matches('.find input'))search(e.target.value);
  });
  panel.addEventListener('change',e=>{
    const id=e.target.id;
    if(id==='filter')filter=Number(e.target.value);
    else if(id==='recordings'){
      kind=e.target.value;
      panel.querySelector('.days').hidden=!directory&&acrossDays();
    }
    else return;
    results();find('results').scrollTop=0;
    find(id).focus({preventScroll:true});
  });
  panel.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button||!button.closest('#listBody'))return;
    const d=button.dataset;
    if(button.id==='artistDirectory'){
      directory=true;kind='all';filter=-1;
      if(stage>=0){tab('artists');return}
      paint();find('artistDirectory').focus({preventScroll:true});
      return;
    }
    if(d.choose){edit(byId.get(d.choose));return}
    if(d.day!==undefined){
      if(directory){
        directory=false;day=Number(d.day);kind='all';query='';
        paint();panel.querySelector('[data-day="'+day+'"]').focus({preventScroll:true});
        return;
      }
      day=Number(d.day);
      for(const b of panel.querySelectorAll('[data-day]'))b.setAttribute('aria-pressed',b===button);
      results();find('results').scrollTop=0;
    }
    if(d.save){
      const sibling=button.closest('.set').nextElementSibling?.querySelector('[data-save]')??
        button.closest('.set').previousElementSibling?.querySelector('[data-save]');
      toggle(byId.get(d.save));
      const focus=panel.querySelector('[data-save="'+d.save+'"]')??panel.querySelector('[data-save="'+sibling?.dataset.save+'"]')??find('explore');
      reveal(focus);
    }
    if(d.show){
      const s=byId.get(d.show);
      if(sourceFor(s))playVideo(s);
      else edit(s);
    }
    if(d.visit!==undefined)visit(Number(d.visit),byId.get(button.closest('[data-slot]')?.dataset.slot));
    if(button.id==='explore')tab('lineup');
    if(button.id==='allStages'||button.id==='showAll'&&stage>=0){
      filter=-1;kind='all';tab('allSets');
    }else if(button.id==='clear'||button.id==='showAll'){
      if(button.id==='showAll'){filter=-1;kind='all'}
      search('');panel.querySelector('.find input')?.focus();
    }
    if(button.id==='stageRadio')play(stage);
    if(button.id==='original')original();
  });
  update();
  return {setup,refreshMusic,saved,toggle,edit,resetFilter(){filter=-1;kind='all'}};
}
