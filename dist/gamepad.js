// Radial dead zones preserve diagonals, with a finer response near the
// centre for small course corrections and looking around a crowd.
function axes(x,y,curve){
  const norm=Math.hypot(x,y);
  if(norm<=.17)return [0,0];
  const gain=Math.pow(Math.min(1,(norm-.17)/.79),curve)/norm;
  return [x*gain,y*gain];
}
export function sticks(pad,boat){
  const [x,y]=axes(pad.axes[0],pad.axes[1],1.18);
  const [r,t]=axes(pad.axes[2],pad.axes[3],1.53);
  const throttle=pad.buttons[7].value-pad.buttons[6].value;
  const drive=boat&&Math.abs(throttle)>.059;
  const z=drive?throttle:-y;
  if(!x&&!z&&!r&&!t)return null;
  return {x,z,yaw:-r,pitch:t,sprint:pad.buttons[10].pressed||throttle>.31};
}

// Wait for the browser to expose a controller. Use only the standard
// mapping and relinquish all axes on blur, disconnection or menu entry.
export function gamepad({move,active,boat,press}){
  if(!navigator.getGamepads)return;
  let frame,previous=0,using=false;
  const body=document.body;
  function mark(value){
    if(value===using)return;
    using=value;
    body.classList.toggle('gamepad',value);
    document.querySelector('#interact kbd').textContent=value?'X':'E';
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
    if(!document.hasFocus()||document.hidden){move(null);return}
    const state=active()?sticks(pad,boat()):null;
    if(changes||state)mark(true);
    move(state);
    if(changes)for(let i=0;i<16;i++)if(changes&(1<<i))press(i);
  }
  function stop(){
    if(frame)cancelAnimationFrame(frame);
    previous=0;frame=null;move(null);clear();
  }
  function start(){if(!frame&&!document.hidden)frame=requestAnimationFrame(poll)}
  window.addEventListener('gamepadconnected',start);
  document.addEventListener('visibilitychange',()=>document.hidden?stop():start());
  document.addEventListener('pointerdown',clear,{passive:true});
  document.addEventListener('keydown',clear);
  start();
}
