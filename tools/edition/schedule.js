import {stages,sets,time,days} from './data.js';
import {icon} from './icons.js';
export function schedule({panel,storage,visit,play,tab}){
  const plan=storage.get('localPlan');
  const saved=new Set(Array.isArray(plan)?plan.filter(id=>sets.some(s=>s.id===id)):[]);
  function refreshMusic(){
    const count=document.getElementById('count');
    count.textContent=saved.size;count.hidden=!saved.size;
  }
  function setup(name,stage){
    const list=document.createElement('div');
    list.className='scroller';
    panel.append(list);
    function emptyPlan(){
      list.innerHTML='<div class="saved-empty"><p>Save a performance from Lineup to see it here.</p><button class="primary">Explore lineup</button></div>';
      const button=list.querySelector('button');
      button.onclick=()=>tab('lineup');
      return button;
    }
    for(const s of sets){
      if(stage>=0&&s.stage!==stage||name==='plan'&&!saved.has(s.id))continue;
      const row=document.createElement('div');
      row.className='island-slot';
      const selected=saved.has(s.id);
      row.innerHTML='<button><small>'+days[s.day]+' · '+time(s.start)+' · '+stages[s.stage].name+'</small><br><strong>'+s.artist+'</strong></button>'+
        '<button aria-label="Play '+stages[s.stage].track+'">'+icon('play',19)+'</button>'+
        '<button aria-label="Save '+s.artist+'" aria-pressed="'+selected+'">'+icon('plan',19)+'</button>';
      const [go,listen,heart]=row.children;
      go.onclick=()=>visit(s.stage,s);
      listen.onclick=()=>{tab('map');play(s.stage)};
      heart.onclick=()=>{
        if(saved.has(s.id))saved.delete(s.id);else saved.add(s.id);
        storage.set('localPlan',[...saved]);refreshMusic();
        heart.setAttribute('aria-pressed',String(saved.has(s.id)));
        if(name==='plan'){
          const next=row.nextElementSibling??row.previousElementSibling;
          row.remove();
          (next?.querySelector('[aria-pressed]')??emptyPlan()).focus();
        }
      };
      list.append(row);
    }
    if(!list.childElementCount)emptyPlan();
  }
  return {setup,refreshMusic,edit(){}};
}
