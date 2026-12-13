import {stages,sets,time,days} from './data.js';
import {icon} from './icons.js';

export const dateTabs=day=>'<div class="days" role="group" aria-label="Festival day">'+days.map((name,i)=>
  '<button data-day="'+i+'" aria-pressed="'+(i===day)+'" title="'+name+'">'+name+'</button>').join('')+'</div>';
const check=(a,b)=>a.id!==b.id&&a.day===b.day&&a.start<b.end&&a.end>b.start;
const list=sets.reduce((byId,s)=>byId.set(s.id,s),new Map());

export function schedule({panel,storage,toast,visit,tab,radio,play}){
  let saved=new Set((Array.isArray(storage.get('program'))?storage.get('program'):[]).filter(id=>list.has(id)));
  const count=document.querySelector('#count');
  let day=0,stageFilter=-1,selected=-1,plan=false,query='';
  const find=id=>panel.querySelector('#'+id);
  const options=()=>['All stages',...stages.map(x=>x.name)].map((label,i)=>
    '<option value="'+(i-1)+'"'+(stageFilter===i-1?' selected':'')+'>'+label+'</option>').join('');
  const savedSets=()=>sets.filter(s=>saved.has(s.id));
  function update(){
    count.textContent=saved.size;count.hidden=!saved.size;
  }
  function title(set,saved){
    return (saved?'Remove ':'Save ')+set.artist+' on '+days[set.day]+' at '+time(set.start);
  }
  function show(rows){
    const marked=savedSets();
    return rows.map(s=>{
      const st=stages[s.stage],yes=saved.has(s.id);
      const overlap=marked.filter(other=>check(s,other));
      const warning=yes&&overlap.length?'<em>'+icon('alert',13)+'Overlaps '+overlap.map(o=>o.artist).join(' and ')+'</em>':'';
      return `<article class="set" style="--c:${st.hue}">
        <button class="set-link" data-visit="${s.stage}" title="Visit ${st.name}" aria-label="${s.artist}, ${time(s.start)} to ${time(s.end)}. Visit ${st.name}">
          <span>${time(s.start)}<small>${time(s.end)}</small></span>
          <span><b>${s.artist}</b><small>${st.name}</small>${warning}</span>
        </button>
        <button class="star" aria-pressed="${yes}" title="${yes?'Remove from My Plan':'Add to My Plan'}" aria-label="${title(s,yes)}" data-save="${s.id}">${icon('plan',20)}</button>
      </article>`;
    }).join('');
  }
  function results(){
    const results=find('results');
    const position=results.scrollTop;
    const needle=query.trim().toLowerCase();
    const filter=selected>=0?selected:stageFilter;
    const visible=plan?savedSets():sets.filter(s=>
      (s.day===day||needle)&&
      (filter===-1||s.stage===filter)&&
      (!needle||(s.artist+' '+stages[s.stage].name+' '+stages[s.stage].genre).toLowerCase().includes(needle))
    );
    if(plan&&!visible.length){
      results.innerHTML=`<div class="saved-empty">
        <i>${icon('plan',29)}</i>
        <h3>Pick your first set</h3><p>Tap the heart beside any artist to save their set here. You’ll see which times overlap.</p>
        <button class="primary" id="explore">Explore lineup</button></div>`;
      return;
    }
    let header='';
    if(plan){
      header=`<div class="subline"><span>${visible.length} saved ${visible.length===1?'set':'sets'}</span>
        <button id="explore">Find more sets</button></div>`;
    }else if(selected<0){
      header=`<div class="subline"><span class="stageFilter"><select aria-label="Filter by stage" id="filter">${options()}</select>${icon('down',15)}</span>
        <span aria-live="polite">${visible.length} ${visible.length===1?'set':'sets'}${needle?' across all days':''}</span></div>`;
    }
    let body='';
    if(!visible.length){
      body='<div class="saved-empty"><i>'+icon('search',26)+'</i><h3>No matching sets</h3><p>Try another artist, stage or genre.</p><button class="primary" id="showAll">Clear filters</button></div>';
    }else if(plan||needle){
      for(const [i,date] of days.entries()){
        const rows=visible.filter(s=>s.day===i);
        if(rows.length)body+='<h3 class="result-label">'+date+'</h3>'+show(rows);
      }
    }else body=show(visible);
    results.innerHTML=header+body;
    results.scrollTop=position;
  }
  function refreshMusic(){
    const el=find('listen');
    if(!el)return;
    const s=stages[selected],active=radio.index===selected&&radio.playing;
    el.innerHTML='<b>'+s.track+'</b><small>'+(active?'Pause':'Play')+' track</small>'+icon(active?'pause':'play',17);
    el.setAttribute('aria-label',(active?'Pause ':'Play ')+s.track);
  }
  function setup(active,stage){
    plan=active==='plan';selected=stage;
    const s=stages[stage];
    query='';
    if(plan&&stageFilter>=0)stageFilter=-1;
    const summary=s?`<div class="summary"><span class="eyebrow">${s.genre}</span>${s.description}<button class="chip" id="listen"></button></div>`:'';
    const search=stage<0?`<div class="find">${icon('search',18)}<input type="text" autocomplete="off" spellcheck="false" placeholder="Search all days" aria-label="Search artists, stages or genres"><button id="clear" aria-label="Clear search">${icon('close',17)}</button></div>`:'';
    panel.insertAdjacentHTML('beforeend',summary+(!plan?`<div class="filters">${search}${dateTabs(day)}</div>`:'')+'<div class="scroller" id="results"></div>');
    results();
    refreshMusic();
  }
  function search(value){
    const input=panel.querySelector('.find input');
    if(!input)return;
    input.value=query=value;
    panel.querySelector('.days').hidden=!!query.trim();
    results();
    find('results').scrollTop=0;
  }
  panel.addEventListener('input',e=>{
    if(e.target.matches('.find input'))search(e.target.value);
  });
  panel.addEventListener('change',e=>{
    if(e.target.id==='filter'){
      stageFilter=Number(e.target.value);
      results();
      find('filter').focus({preventScroll:true});
    }
  });
  panel.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const d=button.dataset;
    if(d.day!==undefined){
      day=Number(d.day);
      for(const b of panel.querySelectorAll('[data-day]'))b.setAttribute('aria-pressed',b===button);
      results();
      find('results').scrollTop=0;
    }
    if(d.save){
      const set=list.get(d.save),want=!saved.has(d.save);
      if(want)saved.add(d.save);else saved.delete(d.save);
      const persisted=storage.set('program',[...saved]);
      const conflict=want&&savedSets().some(other=>check(set,other));
      toast(!persisted?'Saved for this visit only':conflict?'Saved with a time overlap':want?'Added to My Plan':'Removed from My Plan');
      update();
      const sibling=button.parentElement.nextElementSibling?.querySelector('[data-save]')??button.parentElement.previousElementSibling?.querySelector('[data-save]');
      results();
      const focus=panel.querySelector('[data-save="'+d.save+'"]')??panel.querySelector('[data-save="'+sibling?.dataset.save+'"]')??find('explore');
      focus?.focus({preventScroll:true});
    }
    if(d.visit!==undefined)visit(Number(d.visit));
    if(button.id==='explore')tab('lineup');
    if(button.id==='listen')play(selected);
    if(button.id==='clear'||button.id==='showAll'){
      if(button.id==='showAll')stageFilter=-1;
      search('');
      panel.querySelector('.find input')?.focus();
    }
  });
  update();
  return {setup,refreshMusic,resetFilter(){stageFilter=-1}};
}
