// The desktop edition owns this dialog. The browser edition keeps its
// existing entry points and shortcuts. Native modality isolates the game UI.
export function desktopMenu({slots,pause,resume,start,quit,playing=false}){
  const dialog=document.createElement('dialog');
  dialog.id='desktopMenu';
  dialog.setAttribute('aria-labelledby','desktopHeading');
  dialog.innerHTML=`
    <div class="setArt" aria-hidden="true">${sunset()}</div>
    <div class="setShade"></div>
    <div class="setLayout">
      <div class="setBrand" aria-hidden="true"><div>The</div>Last<br><span>Set</span><i></i></div>
      <section>
        <h1 id="desktopHeading" tabindex="-1"></h1>
        <p class="setNotice"></p>
        <div class="setChoices"></div>
        <p class="setError" role="alert"></p>
      </section>
      <div class="setHints" aria-hidden="true">
        <span><b>↑ ↓</b> Move <b>Enter</b> Select <b>Esc</b> Back</span>
        <span><b>✛</b> Move <b>A</b> Select <b>B</b> Back</span>
      </div>
    </div>`;
  document.body.append(dialog);
  const find=selector=>dialog.querySelector(selector);
  const list=find('.setChoices'),error=find('.setError');
  let back,previous=0,frame,heldByMenu=false;
  function show(title,note='',onBack){
    dialog.dataset.screen=title?'page':'title';
    dialog.dataset.paused=String(playing);
    find('h1').textContent=title||'The Last Set';
    find('.setNotice').textContent=note;
    error.textContent='';
    list.replaceChildren();
    back=onBack;
    if(!dialog.open)dialog.showModal();
  }
  function button(label,action,detail='',disabled=false){
    const el=document.createElement('button');
    el.type='button';
    el.disabled=disabled;
    el.textContent=label;
    if(detail){
      const small=document.createElement('small');
      small.textContent=detail;
      el.append(small);
    }
    el.onclick=action;
    list.append(el);
    return el;
  }
  function home(selection){
    show(playing?'Paused':'','',playing?close:confirmQuit);
    if(playing){
      button('Resume',close);
      button('Return to title',()=>confirmQuit(true));
    }else{
      button('Continue',()=>choose(false),'',!slots().some(s=>s.occupied&&!s.damaged));
      button('New game',()=>choose(true));
    }
    button('Quit to desktop',()=>confirmQuit());
    const target=[...list.children].find(el=>el.textContent===selection&&!el.disabled);
    (target||list.querySelector(':enabled')).focus();
  }
  function choose(fresh,focus){
    const active=fresh?'New game':'Continue';
    const cancel=()=>home(active);
    show(active,'Choose a save slot.',cancel);
    const entries=slots();
    const preferred=entries.filter(s=>fresh?!s.occupied&&!s.damaged:s.occupied&&!s.damaged)
      .sort((a,b)=>b.updated-a.updated)[0];
    let target;
    for(const s of entries){
      const name='Slot '+s.id;
      const date=s.updated?new Date(s.updated).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'';
      const detail=s.damaged?'Damaged save':!s.occupied?'Empty':
        [s.recovered?'Recovered from backup':'',date,s.jobs+(s.jobs===1?' job':' jobs'),s.cash+(s.cash===1?' coin':' coins')].filter(Boolean).join(' · ');
      const el=button(name,()=>{
        if(!fresh||!s.occupied&&!s.damaged)return launch(s.id,fresh);
        const keep=()=>choose(true,s.id);
        show('Replace slot '+s.id+'?', 'Starting a new game here will replace this save.',keep);
        button('Cancel',keep).focus();
        button('Replace save',()=>launch(s.id,true));
      },detail,!fresh&&(!s.occupied||s.damaged));
      if(s.id===(focus??preferred?.id))target=el;
    }
    const exit=button('Back',cancel);
    (target||list.querySelector('button:enabled')||exit).focus();
  }
  function launch(id,fresh){
    if(!start(id,fresh)){
      error.textContent='Couldn’t open this slot. Check available storage or choose another slot.';
      return;
    }
    playing=true;
    dialog.close();
  }
  function confirmQuit(title=false){
    const action=title?'Return to title':'Quit to desktop';
    const cancel=()=>home(action);
    show(action+'?',playing?'Progress since the last save will be lost.':'Close The Last Set.',cancel);
    button('Cancel',cancel).focus();
    button(action,title?()=>{
      history.replaceState(null,'','#roam/sunset');
      location.reload();
    }:quit);
  }
  function open(){
    if(dialog.open||document.querySelector('#panel:not([hidden]),#pop:not([hidden])')||
       document.body.classList.contains('social'))return;
    if(playing)pause();
    home();
  }
  function close(){
    if(!playing||!dialog.open)return;
    dialog.close();
    resume();
  }
  function move(delta){
    const options=[...list.querySelectorAll(':enabled')];
    const i=options.indexOf(document.activeElement);
    options[i<0?0:(i+delta+options.length)%options.length]?.focus();
  }
  function key(event){
    if(event.ctrlKey||event.metaKey||event.altKey)return;
    const k=event.key;
    if(!dialog.open){
      if(k!=='Escape')return;
      if(event.repeat){event.stopImmediatePropagation();return}
      open();
      if(!dialog.open)return;
    }else if(event.type==='keydown'){
      dialog.dataset.pad='false';
      if(k==='ArrowUp'||k==='ArrowLeft'||k==='Tab'&&event.shiftKey)move(-1);
      else if(k==='ArrowDown'||k==='ArrowRight'||k==='Tab')move(1);
      else if(!event.repeat){
        if(k==='Escape')back();
        else if(k==='Enter'||k===' ')find('button:focus')?.click();
      }
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  // Poll only while a standard controller is available. Rising edges keep
  // a held A from accepting an overwrite or clicking through a submenu.
  function poll(){
    frame=null;
    const pad=Array.from(navigator.getGamepads()).find(p=>p?.connected&&p.mapping==='standard');
    if(!pad){previous=0;heldByMenu=false;dialog.dataset.pad='false';return}
    frame=requestAnimationFrame(poll);
    const held=i=>pad.buttons[i]?.pressed;
    const y=pad.axes[1];
    const mask=(held(0)?1:0)|(held(1)?2:0)|(held(9)?4:0)|
      (held(12)||y<-.55?8:0)|(held(13)||y>.55?16:0);
    const edge=mask&~previous;
    previous=mask;
    heldByMenu=!!mask&&(dialog.open||heldByMenu);
    if(!edge||!document.hasFocus())return;
    dialog.dataset.pad='true';
    if(!dialog.open){if(edge&4)open();return}
    if(edge&2)back();
    else if(edge&4&&playing)close();
    else if(edge&8)move(-1);
    else if(edge&16)move(1);
    else if(edge&1)find('button:focus')?.click();
  }
  const connect=()=>{if(!frame&&navigator.getGamepads)frame=requestAnimationFrame(poll)};
  window.addEventListener('gamepadconnected',connect);
  window.addEventListener('keydown',key,true);
  dialog.oncancel=e=>{e.preventDefault();back()};
  connect();
  if(!playing)home();
  return {
    open,close,get active(){return dialog.open},
    get consuming(){return dialog.open||heldByMenu},
    destroy(){
      close();
      window.removeEventListener('keydown',key,true);
      window.removeEventListener('gamepadconnected',connect);
      cancelAnimationFrame(frame);
      dialog.remove();
    }
  };
}

// A two-colour island silhouette and a ferry crossing the sun's reflection.
// Kept independent of the game canvas so the title works during GPU startup.
function sunset(){
  const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const circle=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}"/>`;
  return `<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="setSky" x2="0" y2="1">
        <stop stop-color="#201543"/><stop offset=".43" stop-color="#9e417e"/>
        <stop offset=".8" stop-color="#ff7060"/><stop offset="1" stop-color="#ffb665"/>
      </linearGradient>
      <linearGradient id="setSea" x2="0" y2="1">
        <stop stop-color="#de5371"/><stop offset=".53" stop-color="#532857"/><stop offset="1" stop-color="#17122f"/>
      </linearGradient>
      <linearGradient id="setSun" x2="0" y2="1">
        <stop stop-color="#fff8cf"/><stop offset="1" stop-color="#ffac50"/>
      </linearGradient>
      <g id="setPalm">
        <path d="M-8 0Q20 -70 0 -161Q31 -92 6 0Z"/>
        ${repeat(2,j=>`<g transform="translate(0 -157) scale(${j?-1:1} 1)">
          ${repeat(4,i=>`<path transform="rotate(${33*i-47+j*10}) scale(${[.74,.95,1,.77][i]})" d="M0 0Q55 -57 99 7L79 -3L75 -12L76 -4 59 -8 55 -17 56 -7 45 -8 42 -14 42 -7Q21 -9 0 2Z"/>`)}
        </g>`)}
      </g>
    </defs>
    <path fill="url(#setSky)" d="M0 0H1440V600H0Z"/>
    <g fill="#ffdfbe">${repeat(76,i=>circle(320+i*317%1120,i*113%287,i%5*.33+.35))}</g>
    <circle fill="url(#setSun)" cx="998" cy="440" r="227"/>
    <path fill="#fc8065" d="M630 450l745 -4 -90 4ZM700 482l480 -4 -70 7ZM740 526l583 -9 -95 11Z"/>
    <path fill="#a33d66" d="M0 565L710 430 890 546 1180 517 1340 411 1440 484V600H0Z"/>
    <path fill="#632855" d="M0 590L710 506 985 574 1327 470 1440 535V600H0Z"/>
    <g stroke="#462047" stroke-width="4" fill="none" transform="translate(790 461)">
      ${circle(0,0,87)}${circle(0,0,78)}
      ${repeat(16,i=>`<g transform="rotate(${i*22.5})"><path d="M0 0V87"/><circle cy="87" r="8" fill="#462047"/></g>`)}
      <path stroke-width="10" d="M-46 120L0 0 46 120"/>
    </g>
    <g fill="#32183c">
      <path d="M0 583L670 540 800 529 1010 557 1170 533 1440 550V600H0Z"/>
      ${repeat(12,i=>`<use href="#setPalm" transform="translate(${863+i*65%450} ${565-i%4*7}) scale(${.23+(i%4)*.07})"/>`)}
      <path d="M905 556V488L965 459 1010 397 1055 459 1115 488V556Z"/>
      <path fill="#ff9660" d="M952 512L1010 430 1068 512 1010 450Z"/>
      <circle cx="1010" cy="503" r="34" fill="#ffca70"/>
    </g>
    <g fill="#ffdb77">${repeat(73,i=>circle(675+i*10,557+7*Math.sin(i*.44),2.4))}</g>
    <path fill="url(#setSea)" d="M0 586H1440V900H0Z"/>
    <g fill="#ffae66">${repeat(62,i=>`<rect x="${790+i*103%315}" y="${588+i*3}" width="${154-i*2}" height="${i%4+1}" opacity="${1-i/70}"/>`)}</g>
    <g fill="#34183e" opacity=".48">${repeat(93,i=>`<path d="M${529+i*227%890} ${595+i*47%265}l${70+i%6*23} -2 -45 5Z"/>`)}</g>
    <g transform="translate(1140 676)" fill="#19132f">
      <path d="M-100 0L-116 -24H91L132 -40 88 0ZM-53 -23V-61H50L72 -23Z"/>
      <path fill="#ffb463" d="M-45 -33V-54H-12V-33ZM-5 -33V-54H28V-33ZM35 -33V-54H45L57 -33Z"/>
      <path stroke="#19132f" stroke-width="5" d="M-22 -57V-110L5 -98 -22 -91"/>
    </g>
    <g fill="#100e26">
      <path d="M1440 666Q1300 738 1199 829T708 900H1440Z"/>
      <use href="#setPalm" transform="translate(1416 745) rotate(-20) scale(2.7)"/>
      <use href="#setPalm" transform="translate(1374 763) rotate(-33) scale(1.15)"/>
      <path d="M901 264q10 -12 21 1 4 -15 23 -14 -18 3 -22 20 -9 -13 -22 -7ZM949 298q6 -8 14 1 2 -10 14 -9 -11 1 -14 14 -6 -10 -14 -6Z"/>
    </g>
  </svg>`;
}
