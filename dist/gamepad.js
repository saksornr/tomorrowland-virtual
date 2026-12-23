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
export function gamepad({move,active,mode,press,sample}){
  if(!navigator.getGamepads)return;
  let frame,previous=0,using=false,sprint=false;
  const body=document.body;
  function mark(value){
    if(value===using)return;
    using=value;
    body.classList.toggle('gamepad',value);
    const kbd=document.querySelector('#interact kbd');
    if(kbd)kbd.textContent=value?'X':'E';
  }
  const clear=()=>mark(false);
  function poll(){
    frame=null;
    let pad;
    try{
      pad=Array.from(navigator.getGamepads()).find(
        p=>p?.connected&&p.mapping==='standard'&&p.axes.length>=4&&p.buttons.length>=16);
    }catch{return stop()}
    if(!pad)return stop();
    frame=requestAnimationFrame(poll);
    let buttons=0;
    for(let i=0;i<16;i++)if(pad.buttons[i].pressed)buttons|=1<<i;
    const changes=buttons&~previous;
    previous=buttons;
    if(!document.hasFocus()||document.hidden){move(null);sample(null);return}
    const way=mode(),driving=way==='boat'||way==='ride';
    const state=active()?sticks(pad,driving,way):null;
    // One press of the left stick sprints until the stick comes to rest.
    if(!state||driving||Math.hypot(state.x,state.z)<.2)sprint=false;
    else if(state.sprint)sprint=true;
    if(sprint)state.sprint=true;
    if(changes||state)mark(true);
    move(state);
    if(changes)for(let i=0;i<16;i++)if(changes&(1<<i))press(i);
    if(sample(pad))mark(true);
  }
  function stop(){
    if(frame)cancelAnimationFrame(frame);
    previous=0;frame=null;sprint=false;move(null);sample(null);clear();
  }
  function start(){if(!frame&&!document.hidden)frame=requestAnimationFrame(poll)}
  window.addEventListener('gamepadconnected',start);
  document.addEventListener('visibilitychange',()=>document.hidden?stop():start());
  document.addEventListener('pointerdown',clear,{passive:true});
  document.addEventListener('keydown',clear);
  start();
}
