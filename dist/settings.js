import {storyProgress} from './journal.js';
import {cleanGraphics,presetIds,resolveGraphics,switches} from './graphics.js';

// Bind physical controls to the original Free Roam inputs. Menus and
// conversations always use their own navigation keys.
export const buttons=['A','B','X','Y','LB','RB','LT','RT','View','Menu','L3','R3','D-pad up','D-pad down','D-pad left','D-pad right'];
export const bindings=[
  ['Phone','k',8],['Interact','e',2],['Attack / throttle','f',7],['Aim / reverse','x',6],
  ['Block','q',4],['Next tool','z',15],['Previous tool','u',14],['Pump','r',13],
  ['Jump / handbrake',' ',0],['Sprint','shift',10],['Horn / hide HUD','h',null],
  ['Dance','g',5],['Camera','c',3],['Map','m',9],['Island sounds','v',12],['Photo','p',11],
  ['Talk','t'],['Friends','j'],['Forward','w'],['Back','s'],['Left','a'],['Right','d'],
  ['Look up','arrowup'],['Look down','arrowdown'],['Look left','arrowleft'],['Look right','arrowright'],
  ...Array.from({length:7},(_,i)=>['Tool '+(i+1),String(i+1)])
];
const defaults=device=>Object.fromEntries(bindings.filter(row=>row[device]!=null).map(row=>[row[1],row[device]]));
const allowed=(device,value)=>device===2?Number.isInteger(value)&&value>=0&&value<16&&value!==1:
  typeof value==='string'&&/^(?:[a-xz1-9 ]|shift|arrowup|arrowdown|arrowleft|arrowright)$/.test(value)&&value!=='b';
export function remap(map,device,key,value,swap=false){
  if(!Object.hasOwn(map,key)||!allowed(device,value))return 'reserved';
  const other=Object.keys(map).find(k=>map[k]===value);
  if(other&&other!==key){
    if(!swap)return other;
    map[other]=map[key];
  }
  map[key]=value;
  return null;
}
const choices={scale:[1,.85,.75,.5],fps:[0,30,60,120],performance:[false,true],text:[1,1.1,1.25,1.5,2],caption:[1,1.25,1.5],
  hud:['simple','full'],contrast:[false,true],subtitles:[true,false],aim:[false,true],block:[false,true],sprint:[false,true]};
const channels=['music','effects','ambience','voices'];
export function validate(saved){
  const out={};
  for(const [key,list] of Object.entries(choices))out[key]=list.includes(saved?.[key])?saved[key]:list[0];
  for(const key of channels){
    const v=saved?.[key];
    out[key]=Number.isFinite(v)&&v>=0&&v<=1?v:1;
  }
  for(const device of [1,2]){
    const map=defaults(device),keys=Object.keys(map),values=keys.map(k=>saved?.[device]?.[k]);
    if(values.every(v=>allowed(device,v))&&new Set(values).size===keys.length)
      keys.forEach((k,i)=>map[k]=values[i]);
    out[device]=map;
  }
  return out;
}
export const prefs=validate();
export function labelFor(key,pad=false){
  if(pad)return buttons[prefs[2][key]]??'—';
  const v=prefs[1][key]??key;
  return ({' ':'Space',shift:'Shift',arrowup:'↑',arrowdown:'↓',arrowleft:'←',arrowright:'→'})[v]??v.toUpperCase();
}
export function hint(line,pad=false){
  return line.replace(/\{(\w+)\}/g,(_,key)=>labelFor(key==='space'?' ':key,pad));
}
export function inputKey(e,key){
  if(/^Digit[1-9]$/.test(e.code))key=e.code[5];
  return Object.keys(prefs[1]).find(k=>prefs[1][k]===key)??(Object.hasOwn(prefs[1],key)?'':key);
}
export function padIndex(i){
  return bindings.find(row=>prefs[2][row[1]]===i)?.[2]??i;
}
export function mappedPad(pad){
  const mapped={axes:pad.axes,buttons:[...pad.buttons],vibrationActuator:pad.vibrationActuator};
  for(const [,key,index] of bindings)if(index!=null)mapped.buttons[index]=pad.buttons[prefs[2][key]];
  return mapped;
}
const record=s=>s!==null&&typeof s==='object'&&!Array.isArray(s);
const sections=['jobs','heat','soakers','brawl','vehicles','games','island','incidents','crew'];
// Local saves from older editions may not contain every system.
const readable=s=>record(s)&&(s.cash===undefined?sections.some(k=>record(s[k])):Number.isSafeInteger(s.cash)&&s.cash>=0)&&
  sections.every(k=>s[k]==null||record(s[k]))&&
  (s.jobs?.done===undefined||Array.isArray(s.jobs.done)&&s.jobs.done.every(id=>typeof id==='string'));
const validSave=s=>readable(s)&&s.cash!==undefined;
function currentStory(storage,world){
  if(world?.enabled&&world.snapshot)return world.snapshot();
  const data=validSave(world?.saved)?world.saved:storage.get('sandbox');
  // Older stories can omit the starting balance. Use the same amount as
  // the game so the player can back up that story before entering it.
  return data?.cash===undefined&&readable(data)?{...data,cash:250}:data;
}
function replaceStory(storage,world,next){
  const current=currentStory(storage,world);
  if(current!=null&&!validSave(current))return false;
  if(storage.replaceStory){
    if(!storage.replaceStory(current,next))return false;
  }else{
    if(current&&!storage.set('storyBackup',current))return false;
    if(!storage.set('sandbox',next))return false;
  }
  if(!next)storage.set('firstSteps',[]);
  // A pagehide or leave during reload must not resurrect the old campaign.
  if(world)world.storage=null;
  return true;
}
export function changeStory(storage,world,restore){
  const backup=restore?storage.get('storyBackup'):null;
  if(restore&&!validSave(backup))return false;
  return replaceStory(storage,world,backup);
}

const names={auto:'Auto',0:'Lite',balanced:'Balanced',1:'High',2:'Ultra'};
const notes={
  auto:'Adjusts detail to keep movement smooth.',
  0:'Simpler lighting and fewer moving guests.',
  balanced:'Rich lighting with lighter shadows and crowds.',
  1:'Detailed scenery, soft light and lively crowds.',
  2:'The sharpest picture and most detailed lighting.'
};
const fields={dynamic:'Automatic resolution',shadows:'Shadows',crowd:'Crowd density',reflections:'Reflections',
  effects:'Effects',detail:'View detail',blur:'Motion blur',focus:'Depth of field'};
const gpuOnly=['reflections','blur'];
export function graphicsPrefs(storage){
  const choice=storage.get('quality');
  return {quality:presetIds.includes(choice)?choice:'auto',graphics:cleanGraphics(storage.get('graphics'))};
}
function custom(config){
  return Object.keys(config.graphics).length||prefs.scale!==1||prefs.fps!==0||!config.tracing||config.wet;
}
export function performanceText(s,config){
  const label=(custom(config)?'Custom · ':'')+(s.auto?'Auto / ':'')+names[s.preset];
  const speed=s.paused?'Paused':s.idle?'Idle':!s.frameMs?'Starting':
    (s.fps<1?'<1':Math.round(s.fps))+' fps · '+s.frameMs.toFixed(1)+' ms';
  return speed+'   '+s.width+'×'+s.height+' → '+
    s.outputWidth+'×'+s.outputHeight+'   '+label+' · '+(s.renderer==='webgpu'?'WebGPU':'WebGL 2');
}
function display(screen,config,setOption,save,option){
  const gpu=document.getElementById('island').dataset.renderer==='webgpu';
  const field=k=>{
    if(!gpu&&gpuOnly.includes(k))return '';
    const labels=switches.includes(k)?['Off','On']:['Low','High','Ultra'];
    return '<label>'+fields[k]+'<select data-graphics="'+k+'">'+labels.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')+'</select></label>';
  };
  screen.insertAdjacentHTML('afterbegin','<div class="graphics"><h3>Graphics <span id="custom"></span></h3>'+
    '<div class="segmented" role="group" aria-label="Graphics preset">'+presetIds.map(id=>
      '<button data-quality="'+id+'">'+names[id]+'</button>').join('')+'</div>'+
    '<p id="qualityNote" role="status"></p><button id="restorePreset">Restore preset</button></div>'+
    option('scale','Resolution',['100%','85%','75%','50%'])+field('dynamic')+
    option('fps','Frame cap',['Off','30 fps','60 fps','120 fps'])+
    '<p>Resolution and ray tracing cost the most. Try 85% or turn off ray tracing for smoother movement.</p>'+
    ['shadows','crowd','reflections','effects','detail','blur','focus'].map(field).join('')+
    '<p>'+(gpu?'Reflections need ray tracing. Motion blur needs Motion and High or Ultra effects.':
      'Reflection quality, motion blur and After the rain require WebGPU.')+'</p>'+
    option('performance','Performance readout',['Off','On']));
  const restore=screen.querySelector('#restorePreset');
  function refresh(){
    const {quality,graphics}=config,base=resolveGraphics(quality),changed=custom(config);
    for(const b of screen.querySelectorAll('[data-quality]'))b.setAttribute('aria-pressed',b.dataset.quality===quality);
    screen.querySelector('#custom').textContent=changed?'Custom':'';
    screen.querySelector('#qualityNote').textContent=notes[quality];
    restore.hidden=!changed;
    restore.textContent='Restore '+names[quality]+' defaults';
    for(const select of screen.querySelectorAll('[data-graphics]')){
      const k=select.dataset.graphics;
      const auto=base.auto&&!switches.includes(k);
      if(auto&&!select.querySelector('[value=auto]'))select.prepend(new Option('Auto','auto'));
      if(!auto)select.querySelector('[value=auto]')?.remove();
      select.value=graphics[k]!=null?Number(graphics[k]):auto?'auto':Number(base[k]);
    }
  }
  for(const select of screen.querySelectorAll('[data-graphics]'))select.onchange=()=>{
    const k=select.dataset.graphics,base=resolveGraphics(config.quality);
    const value=switches.includes(k)?!!Number(select.value):Number(select.value);
    const overrides={...config.graphics,[k]:value};
    if(select.value==='auto'||(!base.auto||switches.includes(k))&&value===base[k])delete overrides[k];
    setOption('graphics',cleanGraphics(overrides));
    refresh();
  };
  for(const b of screen.querySelectorAll('[data-quality]'))b.onclick=()=>{
    setOption('quality',b.dataset.quality);
    refresh();
  };
  restore.onclick=()=>{
    prefs.scale=1;prefs.fps=0;save();
    for(const el of screen.querySelectorAll('[data-choice=scale],[data-choice=fps]'))el.selectedIndex=0;
    for(const [key,val] of [['tracing',true],['wet',false]]){
      setOption(key,val);
      document.querySelector('[data-pref='+key+']')?.setAttribute('aria-checked',val);
    }
    setOption('graphics',{});
    screen.querySelector('[aria-pressed=true]').focus();
    refresh();
  };
  refresh();
  return refresh;
}

export function playerSettings({storage,view,radio,surroundings,setVolume,reset,config}){
  Object.assign(prefs,validate(storage.get('player')));
  let capture=null,applied,scale,fps,interval;
  const meter=document.getElementById('performanceMeter');
  function updateMeter(){
    const s=view()?.stats?.();
    if(!s||document.hidden)return;
    const text=performanceText(s,config);
    if(meter.textContent!==text)meter.textContent=text;
  }
  function apply(){
    const root=document.body;
    root.dataset.text=Math.round(prefs.text*100);
    root.dataset.hud=prefs.hud;
    root.classList.toggle('contrast',prefs.contrast);
    root.style.setProperty('--text-scale',prefs.text);
    root.style.setProperty('--caption-scale',prefs.caption);
    root.classList.toggle('noCaptions',!prefs.subtitles);
    root.classList.toggle('toggleSprint',prefs.sprint);
    radio.music=prefs.music;
    surroundings.channels(prefs);
    const renderer=view();
    if(renderer!==applied||scale!==prefs.scale)renderer?.renderScale?.(prefs.scale);
    if(renderer!==applied||fps!==prefs.fps)renderer?.frameLimit?.(prefs.fps);
    if(meter){
      meter.hidden=!prefs.performance||!renderer?.stats;
      if(!meter.hidden&&!interval)interval=setInterval(updateMeter,500);
      if(meter.hidden&&interval){clearInterval(interval);interval=null}
      if(!meter.hidden)updateMeter();
    }
    applied=renderer;scale=prefs.scale;fps=prefs.fps;
    for(const [id,k] of Object.entries({dance:'g',eyes:'c',photo:'p',islandSounds:'v',cinema:'h',leap:' ',radar:'m',passport:'m',phoneButton:'k',musicButton:'y'})){
      const b=document.getElementById(id);
      if(b)b.title=(b.getAttribute('aria-label')||b.title.split(' (')[0])+' ('+labelFor(k)+')';
    }
    const pad=root.classList.contains('gamepad');
    document.querySelector('#interact kbd').textContent=labelFor('e',pad);
    const talk=document.querySelector('#talk kbd');
    if(talk)talk.textContent=labelFor(pad?'z':'t',pad);
  }
  function save(){
    if(storage.set('player',prefs)===false)document.getElementById('saveNote').textContent='Settings only apply until reload. Storage unavailable.';
    apply();
  }
  // Native confirm blocks the pad poll. Keep both choices in the game.
  const confirm=document.createElement('dialog');
  confirm.id='playerConfirm';
  confirm.innerHTML='<p id="confirmText"></p><button class="capsule surface">Cancel</button><button class="capsule primary"></button>';
  confirm.setAttribute('aria-labelledby','confirmText');
  document.getElementById('app').append(confirm);
  const [question,cancel,accept]=confirm.children;
  // A renderer change or history navigation can remove Settings while
  // the dialog is open. Drop the old action and its world reference.
  function close(){
    capture=null;
    accept.onclick=null;
    if(confirm.open)confirm.close();
  }
  cancel.onclick=close;
  confirm.oncancel=close;
  function ask(text,label,yes){
    question.textContent=text;accept.textContent=label;
    accept.onclick=()=>{close();yes()};
    confirm.showModal();cancel.focus();
  }
  function listen(value,device,repeat=false){
    if(repeat&&(confirm.open||capture?.button.isConnected))return true;
    if(confirm.open){
      if(value==='escape'||device===2&&value===1)cancel.click();
      else if(device===2&&value===0||device===1&&['enter',' '].includes(value))document.activeElement.click();
      else if(value==='tab'||String(value).startsWith('arrow')||device===2&&value>=12)
        (document.activeElement===cancel?accept:cancel).focus();
      return true;
    }
    if(!capture?.button.isConnected){capture=null;return false}
    const {button,key,kind,finish}=capture;
    if(value==='escape'||device===2&&value===1){finish();return true}
    if(device===1&&value==='tab'){finish();return false}
    if(device!==kind)return true;
    const map=prefs[kind],conflict=remap(map,kind,key,value);
    if(conflict==='reserved'){button.textContent='Reserved · retry';button.setAttribute('aria-label',button.dataset.action+', reserved, retry');return true}
    if(conflict){
      const name=bindings.find(row=>row[1]===conflict)[0];
      finish();
      ask('Already used for '+name+'. Swap these controls?','Swap',()=>{
        remap(map,kind,key,value,true);save();finish();
      });
      return true;
    }
    save();finish();return true;
  }
  function mount(panel,displayConfig={quality:'auto',graphics:{},tracing:true},setOption=()=>{}){
    close();
    const area=panel.querySelector('.scroller'),guide=area.querySelectorAll('.guide,.about');
    const nav=document.createElement('div');
    nav.className='preferences';
    nav.setAttribute('role','group');nav.setAttribute('aria-label','Settings categories');
    const pages={Display:[],Audio:[],Access:[],Controls:[],Story:[],Guide:[...guide]};
    for(const node of [...area.children]){
      if(pages.Guide.includes(node))continue;
      const group={motion:'Access',rumble:'Controls',ambient:'Audio',sync:'Audio'}[node.dataset.pref]||'Display';
      pages[group].push(node);
    }
    const add=(group,html)=>{
      const box=document.createElement('div');
      box.className='preferencesBody';box.innerHTML=html;
      pages[group].unshift(box);
      return box;
    };
    const option=(k,name,labels)=>'<label>'+name+'<select data-choice="'+k+'">'+choices[k].map((v,i)=>
      '<option value="'+i+'" '+(prefs[k]===v?'selected':'')+'>'+labels[i]+'</option>').join('')+'</select></label>';
    const screen=add('Display',document.fullscreenEnabled?'<button id="screen">Toggle full screen</button>':'');
    screen.querySelector('#screen')?.addEventListener('click',()=>document.getElementById('full').click());
    const refreshDisplay=displayConfig&&display(screen,displayConfig,setOption,save,option);
    for(const el of area.querySelectorAll('[data-pref]'))el.onclick=()=>{
      const k=el.dataset.pref,value=!displayConfig[k];
      el.setAttribute('aria-checked',value);
      setOption(k,value);
      refreshDisplay?.();
    };
    const audio=add('Audio',['master',...channels].map(k=>'<label>'+k[0].toUpperCase()+k.slice(1)+
      '<input type="range" min="0" max="100" data-mix="'+k+'" value="'+Math.round(100*(prefs[k]??radio.volume))+'"></label>').join(''));
    for(const slider of audio.querySelectorAll('input'))slider.oninput=()=>{
      const k=slider.dataset.mix,v=slider.valueAsNumber/100;
      if(k==='master')setVolume(v);
      else{prefs[k]=v;save()}
    };
    add('Access',option('hud','Free Roam HUD',['Simple','Full'])+option('contrast','High contrast',['Off','On'])+
      option('text','Text size',['100%','110%','125%','150%','200%'])+option('subtitles','Subtitles',['On','Off'])+
      option('caption','Subtitle size',['100%','125%','150%'])+
      ['aim','block','sprint'].map(k=>option(k,k[0].toUpperCase()+k.slice(1),['Hold','Toggle'])).join(''));
    const keys=add('Controls','<p>Choose a key or pad button, then press its replacement. Esc or B cancels. On pad, sprint doubles as the horn and Next tool talks to guests.</p><button id="defaultKeys">Reset controls</button>');
    const refresh=()=>{
      for(const b of keys.querySelectorAll('[data-bind]')){
        b.textContent=labelFor(b.dataset.bind,b.dataset.device==='2');
        b.setAttribute('aria-label',b.dataset.action+', '+b.textContent);
      }
    };
    for(const [name,key,pad] of bindings){
      const line=document.createElement('div');line.className='binding';line.textContent=name;
      for(const kind of pad==null?[1]:[1,2]){
        const button=document.createElement('button');
        button.dataset.bind=key;button.dataset.device=kind;
        button.dataset.action=name+(kind===1?' key':' pad button');
        button.onclick=()=>{
          refresh();
          capture={button,key,kind,finish(){capture=null;refresh();button.focus()}};
          button.textContent=kind===1?'Press key…':'Press pad…';
          button.setAttribute('aria-label',button.dataset.action+', '+button.textContent);
        };
        line.append(button);
      }
      keys.append(line);
    }
    refresh();
    keys.querySelector('#defaultKeys').onclick=()=>{capture=null;prefs[1]=defaults(1);prefs[2]=defaults(2);save();refresh()};
    const story=add('Story','<h3>Free Roam</h3><p id="storySummary"></p>'+
      '<div class="storyActions"><button id="downloadStory">Download story</button><button id="loadStory">Load story file</button></div>'+
      '<input hidden type="file" accept=".json,application/json" id="storyFile"><p role="alert" id="storyNote"></p>'+
      '<p>Your story includes jobs, choices, coins, tools, vehicles and records. Your passport, album, friends, plans and settings stay on this device.</p>'+
      '<h3>On this device</h3><p>Changing stories keeps one backup of your current game.</p>'+
      '<div class="storyActions"><button id="restoreStory">Restore backup</button><button id="newStory">New game</button></div>');
    const control=id=>story.querySelector('#'+id);
    const note=control('storyNote'),file=control('storyFile');
    note.textContent=storage.storyWarning??'';
    let reading=0;
    const progress=currentStory(storage,view()?.world);
    control('storySummary').textContent=validSave(progress)?storyProgress(progress):'No story started yet.';
    control('downloadStory').disabled=!validSave(progress);
    control('restoreStory').disabled=!validSave(storage.get('storyBackup'));
    function finish(ok){
      if(ok)location.reload();
      else{
        note.textContent='Could not change stories. Check storage or download your current story first.';
        note.scrollIntoView({block:'nearest'});
      }
    }
    const backupNotice=progress?' Your current story will replace the backup.':
      control('restoreStory').disabled?'':' Your backup will be kept.';
    control('newStory').onclick=()=>ask('Reset all story progress?'+backupNotice,
      'New game',()=>finish(changeStory(storage,view()?.world,false)));
    control('restoreStory').onclick=()=>ask(progress?'Swap your story with the backup?':'Restore your saved story?',
      'Restore',()=>finish(changeStory(storage,view()?.world,true)));
    const active=id=>id===reading&&story.isConnected&&!story.closest('[hidden]')&&!confirm.open;
    control('downloadStory').onclick=async()=>{
      const id=++reading;
      try{
        const {downloadStory}=await import('./story-file.js');
        if(!active(id))return;
        const world=view()?.world;
        downloadStory(currentStory(storage,world),world?.field);
        note.textContent='Story file ready. Check your downloads.';
      }catch{if(active(id))note.textContent='Could not download the story. Keep this tab open and try again.'}
    };
    control('loadStory').onclick=()=>{file.value='';file.click()};
    file.onchange=async()=>{
      const selected=file.files[0],id=++reading;
      if(!selected)return;
      try{
        const {decodeStory,describeStory,maxBytes}=await import('./story-file.js');
        const text=selected.size<=maxBytes?await selected.text():'';
        if(!active(id))return;
        const world=view()?.world;
        if(!world?.field){note.textContent='Free Roam must finish loading to check this file.';return}
        const data=decodeStory(text,world.field);
        if(!data){note.textContent='Choose a valid TMR Lands story file. Your progress is unchanged.';return}
        note.textContent='';
        ask('Load this story? '+describeStory(data)+'.'+backupNotice,
          'Load story',()=>finish(world===view()?.world&&replaceStory(storage,world,data)));
      }catch{if(active(id))note.textContent='Could not read this story file. Your progress is unchanged.'}
    };
    for(const [name,nodes] of Object.entries(pages)){
      const page=document.createElement('div'),button=document.createElement('button');
      page.append(...nodes);area.append(page);nav.append(button);button.textContent=name;
      button.onclick=()=>{
        reading++;capture=null;refresh();
        for(const b of nav.children)b.setAttribute('aria-pressed',String(b===button));
        for(const other of area.querySelectorAll(':scope > div:not(.preferences)'))other.hidden=other!==page;
        if(name==='Guide')for(const el of page.querySelectorAll('[data-guide]'))el.textContent=hint(el.dataset.guide,el.hasAttribute('data-pad'));
        area.scrollTop=0;
      };
    }
    area.prepend(nav);
    area.insertAdjacentHTML('beforeend','<p id="saveNote" role="status"></p><button id="defaults">Reset all settings</button>');
    for(const select of area.querySelectorAll('[data-choice]'))select.onchange=()=>{
      const k=select.dataset.choice;prefs[k]=choices[k][select.selectedIndex];save();
      if(k==='fps'||k==='scale')refreshDisplay();
    };
    area.querySelector('#defaults').onclick=()=>{
      ask('Reset display, audio, accessibility and controls to defaults?','Reset',()=>{
        Object.assign(prefs,validate());setVolume(.77);save();reset();
      });
    };
    nav.firstChild.click();
  }
  return {apply,mount,listen,close};
}

// The map appears before the sandbox systems enter. Prefer a resumable
// checkpoint, then introduce each thread before its later jobs.
export function nextStory(story,saved){
  const done=new Set(Array.isArray(saved?.done)?saved.done:[]);
  const unlocked=job=>job.needs?.every(id=>done.has(id))!==false;
  const available=job=>!done.has(job.id)&&unlocked(job);
  const resume=story.find(job=>job.id===saved?.checkpoint?.job&&unlocked(job));
  const main=story.filter(job=>!job.contract);
  const job=resume??main.find(job=>!job.needs&&available(job))??main.find(available);
  const step=resume?.steps.find(s=>s.checkpoint===saved.checkpoint.id)??job?.steps[0];
  return {job,talk:step?.do==='talk'?step.to:null,continuing:!!resume||done.size>0,objective:step?.text||job?.title||'Replay a job from the phone'};
}

// A failed read must never turn into a fresh campaign overwriting a good
// one. Keep the last known story in memory if site data disappears.
export function browserStorage(access,notify){
  let warned,story,unreadable=false,damaged=null,stale=false,unsaved=null;
  function warn(message){
    if(stale||warned===message)return;
    warned=message;notify(message);
  }
  function read(key){
    const raw=access().getItem('tmr.'+key);
    if(key==='sandbox'){
      if(raw===null&&story!=null){
        warn('Browser storage was cleared. Keep this tab open until your next save.');
        return story;
      }
      // A storage event can be delayed until after an autosave, especially
      // on Back. Compare against what this world actually loaded or wrote.
      if(story!==undefined&&raw!==story){
        if(!stale)notify('Another tab saved your story. Reload to continue from that save. This tab can’t save.',true);
        stale=true;
        return story;
      }
      story=raw;
    }
    return raw;
  }
  return {
    get storyWarning(){
      if(stale)return 'Another tab saved your story. Download this one before reloading.';
      if(unsaved||unreadable)return 'Progress may be lost when you leave. Download your story to keep a copy.';
      return '';
    },
    // A renderer switch rebuilds the world in this same tab. A live save
    // that missed disk must survive that switch. A failed import must not.
    saveStory(data){
      if(this.set('sandbox',data))return true;
      unsaved=data;
      return false;
    },
    get(key){
      let raw=null;
      try{
        raw=read(key);
        if(key==='sandbox'&&unsaved)return unsaved;
        const data=JSON.parse(raw);
        if(key==='sandbox'&&data!==null&&!readable(data))throw Error('Invalid story');
        return data;
      }
      catch{
        if(key==='sandbox'){
          // Readable but broken text can move aside. Blocked storage may
          // still hold a good save, so leave that alone.
          if(raw!==null)damaged=raw;
          else unreadable=true;
        }
        if(raw!==null){
          if(key==='sandbox')warn('Your saved story is damaged. A copy was kept and a new story will be saved.');
          return null;
        }
        warn('Browser storage unavailable. Progress may be lost when you leave.');
        return key==='sandbox'?unsaved:null;
      }
    },
    replaceStory(current,next){
      if(!current)return this.set('sandbox',next);
      try{
        const db=access(),key='tmr.storyBackup',previous=db.getItem(key);
        if(!this.set('storyBackup',current))return false;
        if(this.set('sandbox',next))return true;
        // A quota error can occur between the two writes. Roll back our
        // own change only, never a newer backup made by a different tab.
        if(db.getItem(key)===JSON.stringify(current)){
          if(previous===null)db.removeItem(key);
          else db.setItem(key,previous);
        }
      }catch{warn('Could not update the backup. Check browser storage before leaving.')}
      return false;
    },
    set(key,value){
      try{
        if(['sandbox','sandbox-before-ending','storyBackup','tally'].includes(key)){
          read('sandbox');
          if(stale||unreadable)return false;
        }
        if(key==='sandbox'){
          if(damaged!==null){
            access().setItem('tmr.damagedStory',damaged);
            damaged=null;
          }
        }
        const raw=JSON.stringify(value);
        access().setItem('tmr.'+key,raw);
        if(key==='sandbox'){story=raw;warned=null;unsaved=null}
        return true;
      }catch{
        warn('Could not save. Free up browser storage before leaving or new progress may be lost.');
        return false;
      }
    }
  };
}

export function firstSteps(storage){
  const saved=storage.get('firstSteps');
  // Older visitors may have a story but no tutorial history.
  const returning=!!storage.get('sandbox');
  const seen=new Set(Array.isArray(saved)?saved:returning?['move','look','phone']:[]);
  const fresh=!returning&&!seen.size;
  let lookingSince;
  return {
    arrival(){
      if(!fresh||seen.has('gate'))return false;
      this.used('gate');
      return true;
    },
    used(action){
      if(seen.has(action))return;
      seen.add(action);storage.set('firstSteps',[...seen]);
    },
    message(pad,touch,near,choice,now=performance.now()){
      if(near||choice)return '';
      if(!seen.has('move'))return pad?'Left stick · Move':touch?'Drag the left stick to move':hint('{w} {a} {s} {d} · Move');
      lookingSince??=now;
      if(!seen.has('look')&&now-lookingSince<9000)return pad?'Right stick · Look around':touch?'Drag the scene to look around':hint('Drag or use {arrowleft} {arrowright} to look');
      if(!seen.has('phone')&&now-lookingSince<18000)return touch?'Tap the phone for jobs':hint('{k} · Phone and jobs',pad);
      return '';
    }
  };
}
