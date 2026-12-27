import {labelFor,mappedPad,padIndex,prefs} from './settings.js';

// Radial dead zones preserve diagonals, with a finer response near the
// centre for small course corrections and looking around a crowd.
function axes(x,y,curve){
  const norm=Math.hypot(x,y);
  if(norm<=.17)return [0,0];
  const gain=Math.pow(Math.min(1,(norm-.17)/.79),curve)/norm;
  return [x*gain,y*gain];
}
// drive  the triggers are a throttle and a brake, afloat or on wheels
// mode   'walk' in Free Roam, where the triggers aim and attack, or
//        'ride', where the left stick sounds the horn
export function sticks(pad,drive=false,mode=''){
  const [x,y]=axes(pad.axes[0],pad.axes[1],1.18);
  const [r,t]=axes(pad.axes[2],pad.axes[3],1.53);
  const rt=pad.buttons[7]?.value||0,lt=pad.buttons[6]?.value||0;
  const throttle=rt-lt;
  // When either trigger is pressed while driving, triggers own throttle so RT+LT cancels out.
  const z=drive&&(rt>.059||lt>.059)?throttle:-y;
  if(!x&&!z&&!r&&!t)return null;
  return {x,z,yaw:-r,pitch:t,sprint:mode!=='ride'&&pad.buttons[10].pressed||mode!=='walk'&&throttle>.31};
}

// Wait for the browser to expose a controller. Use only the standard
// mapping and relinquish all axes on blur, disconnection or menu entry.
// sample(pad) sees every poll, for the triggers and for buttons that are held.
export function gamepad({move,active,mode,press,sample,disconnect=()=>{},remap=()=>false,toggle}){
  if(!navigator.getGamepads)return;
  let frame,previous=0,using=false,sprint=false;
  let current=null,neutral=false,wasFree=false;
  const body=document.body;
  function mark(value){
    if(value===using)return;
    using=value;
    body.classList.toggle('gamepad',value);
    const kbd=document.querySelector('#interact kbd');
    if(kbd)kbd.textContent=labelFor('e',value);
    const talk=document.querySelector('#talk kbd');
    if(talk)talk.textContent=labelFor(value?'z':'t',value);
  }
  const clear=()=>mark(false);
  function poll(){
    frame=null;
    let pad;
    try{
      pad=Array.from(navigator.getGamepads()).find(
        p=>p?.connected&&p.mapping==='standard'&&p.axes.length>=4&&p.buttons.length>=16);
    }catch{return stop()}
    if(current!==null&&(!pad||current!==pad.index))lost();
    if(!pad)return stop();
    current=pad.index;
    frame=requestAnimationFrame(poll);
    let buttons=0;
    for(let i=0;i<16;i++)if(pad.buttons[i].pressed)buttons|=1<<i;
    const changes=buttons&~previous,held=buttons&previous;
    previous=buttons;
    if(!document.hasFocus()||document.hidden){neutral=true;sprint=false;move(null);sample(null);return}
    const free=remap();
    if(free&&!wasFree&&held)neutral=true;
    wasFree=free;
    if(neutral){
      if(buttons||pad.axes.some(a=>Math.abs(a)>.2)||pad.buttons.some(b=>b.value>.17))return;
      neutral=false;
    }
    if(free)pad=mappedPad(pad);
    const way=mode(),driving=way==='boat'||way==='ride';
    const state=active()?sticks(pad,driving,way):null;
    // Free Roam offers a persistent switch or a held sprint button.
    if(toggle&&way==='walk'){
      if(!active()||!toggle())sprint=false;
      else{
        if(changes&(1<<prefs[2].shift))sprint=!sprint;
        if(state)state.sprint=sprint;
      }
    }else{
      if(!state||driving||Math.hypot(state.x,state.z)<.2)sprint=false;
      else if(state.sprint)sprint=true;
      if(sprint)state.sprint=true;
    }
    if(changes||state)mark(true);
    move(state);
    if(changes)for(let i=0;i<16;i++)if(changes&(1<<i)){
      press(free?padIndex(i):i);
      if(free!==remap())break;
    }
    if(free!==remap()){neutral=true;sample(null);return}
    if(sample(pad))mark(true);
  }
  function lost(){
    const used=using;
    stop();
    if(used)disconnect();
  }
  function stop(){
    current=null;
    if(frame)cancelAnimationFrame(frame);
    previous=0;frame=null;sprint=false;move(null);sample(null);clear();
  }
  function start(){if(!frame&&!document.hidden)frame=requestAnimationFrame(poll)}
  window.addEventListener('gamepadconnected',start);
  window.addEventListener('gamepaddisconnected',e=>{
    if(current!==null&&current===e.gamepad?.index){lost();start()}
  });
  window.addEventListener('blur',()=>{neutral=true;sprint=false;move(null);sample(null)});
  document.addEventListener('visibilitychange',()=>document.hidden?stop():start());
  document.addEventListener('pointerdown',clear,{passive:true});
  document.addEventListener('keydown',clear);
  start();
}
