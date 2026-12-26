// Keys, mouse, touch and pad buttons become the names in docs/sandbox.md.
// A name can be held by several inputs at once and ends with the last of
// them. Losing focus, the mouse or control of the visitor ends everything.
import {keyOf} from './controls.js';

const $=id=>document.getElementById(id);
const letters={u:'prev',f:'attack',x:'aim',q:'block',z:'next',r:'reload'};
const touch={steady:'aim',hit:'attack',brace:'block',pump:'reload',brake:'handbrake',beep:'horn'};
// Triggers and D-pad. The remaining pad buttons depend on the vehicle.
const padFoot={4:'block'},padRide={0:'handbrake',10:'horn'},padBoth={13:'reload',14:'prev',15:'next'};
const strong={hit:[.72,.4,150],block:[.22,.36,70],knockout:[.9,.6,260],down:[1,.8,480],
  bump:[.34,.3,90],stunt:[.3,.55,150],burst:[.1,.42,80],busted:[.6,.6,420],splash:[.4,.3,190]};

export function buttonName(key,code='',riding=false){
  const digit=/^Digit[1-7]$/.test(code)?code[5]:/^[1-7]$/.test(key)?key:'';
  if(digit)return 'slot'+digit;
  if(riding&&key===' ')return 'handbrake';
  if(riding&&key==='h')return 'horn';
  return Object.hasOwn(letters,key)?letters[key]:null;
}

// command(name,down)  passes a change on to the systems
// active()            the visitor can act: no menu, conversation or other view
// view()              for looking around while the attack button is held
// phone()             opens the phone
// guest()             someone nearby is ready to talk, which D-pad right does
// choose(i)           answers a question from a job, if there is one
// rumble()            the setting
export function actions({canvas,world,command,active,view=()=>null,phone=()=>{},guest=()=>false,choose=()=>false,rumble=()=>true,toggle=null}){
  const holders=new Map(),codes=new Map(),padHeld=new Map(),rearm=new Set();
  let wheel=0,rolled=0,turned=-1e3,pad=null,listening=null,aiming=false,wasLocked=false;
  const el=()=>typeof canvas==='function'?canvas():canvas;
  const locked=()=>document.pointerLockElement===el();
  const riding=()=>!!world()?.journey.riding;
  function press(name,source){
    if(!active())return false;
    listen();
    let by=holders.get(name);
    if(!by)holders.set(name,by=new Set());
    if((name==='aim'||name==='block')&&toggle?.(name)){
      if(by.size){by.clear();command(name,false)}
      else{by.add(source.split(':')[0]+':toggle');command(name,true)}
      $(name==='aim'?'steady':'brace')?.setAttribute('aria-pressed',String(!!by.size));
      return true;
    }
    const fresh=!by.size;
    by.add(source);
    if(fresh)command(name,true);
    return true;
  }
  function release(name,source){
    const by=holders.get(name);
    if(by?.delete(source)&&!by.size)command(name,false);
  }
  function tap(name){
    if(!active())return;
    listen();
    command(name,true);command(name,false);
  }
  // End what one kind of input holds, or everything.
  function stop(kind=''){
    for(const [name,by] of holders){
      if(!by.size)continue;
      for(const source of by)if(source.startsWith(kind))by.delete(source);
      if(!by.size)command(name,false);
    }
    if(!kind||kind==='key')codes.clear();
    if(!kind||kind==='pad'){padHeld.clear();rearm.clear()}
    if(!kind||kind==='touch'){
      aiming=false;look=null;
      $('brace')?.setAttribute('aria-pressed','false');
      $('steady')?.setAttribute('aria-pressed','false');
      for(const id in touch)$(id)?.classList.remove('held');
    }
  }

  // Keyboard. Remember the physical key: its letter changes with Shift.
  function down(e,mapped){
    const key=mapped??keyOf(e),code=e.code||key;
    if(key===' '&&e.target?.matches?.('button:focus-visible'))return false;
    if(key==='k'){if(!e.repeat)phone();return true}
    const name=buttonName(key,mapped==null?code:'',riding());
    if(!name)return codes.has(code);
    if(e.repeat||name.startsWith('slot')&&choose(Number(name[4])-1))return true;
    codes.set(code,name);
    press(name,'key:'+code);
    return true;
  }
  function up(e){
    const code=e.code||keyOf(e),name=codes.get(code);
    if(!name)return;
    codes.delete(code);
    release(name,'key:'+code);
  }

  // Mouse, only while it is captured. Pointer events report just the first
  // of several buttons, so aiming and firing together need mouse events.
  const buttons={0:'attack',2:'aim'};
  document.addEventListener('mousedown',e=>{
    if(locked()&&Object.hasOwn(buttons,e.button)&&active()){
      e.preventDefault();
      press(buttons[e.button],'mouse:'+e.button);
    }
  });
  document.addEventListener('mouseup',e=>{
    if(Object.hasOwn(buttons,e.button))release(buttons[e.button],'mouse:'+e.button);
  });
  document.addEventListener('wheel',e=>{
    if(!locked()||!active())return;
    e.preventDefault();e.stopImmediatePropagation();
    // One notch, or a flick on a trackpad, moves one tool along.
    const now=e.timeStamp;
    if(now-rolled>260)wheel=0;
    rolled=now;
    wheel+=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?200:1);
    if(Math.abs(wheel)<34||now-turned<110)return;
    tap(wheel>0?'next':'prev');
    wheel=0;turned=now;
  },{capture:true,passive:false});
  document.addEventListener('pointerlockchange',()=>{
    if(!locked())stop('mouse');
  });
  // Capture the mouse from a click, or hand it back after a menu.
  function capture(){
    const c=el();
    if(!active()||locked()||!c?.requestPointerLock||matchMedia('(pointer:coarse)').matches)return;
    try{c.requestPointerLock()?.catch?.(()=>{})}catch{}
  }
  function yieldMouse(){
    if(locked())wasLocked=true;
    if(document.pointerLockElement)document.exitPointerLock();
  }
  function resume(){
    if(wasLocked)capture();
    wasLocked=false;
  }

  // Touch. The attack button also turns the view while a thumb holds it.
  let look=null;
  function hold(id){
    const button=$(id),name=touch[id];
    if(!button)return;
    button.addEventListener('pointerdown',e=>{
      if(!press(name,'touch:'+id))return;
      button.setPointerCapture?.(e.pointerId);
      button.classList.add('held');
      if(name==='attack')look={id:e.pointerId,x:e.clientX,y:e.clientY};
    });
    button.addEventListener('pointermove',e=>{
      if(look?.id!==e.pointerId||name!=='attack')return;
      const speed=Math.min(.011,4.24/Math.min(innerWidth,innerHeight))*.471;
      view()?.rotate((look.x-e.clientX)*speed,(e.clientY-look.y)*speed*.666);
      look.x=e.clientX;look.y=e.clientY;
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>{
      if(name==='attack')look=null;
      button.classList.remove('held');
      release(name,'touch:'+id);
    });
    // A press from the keyboard or a screen reader has no pointer.
    button.addEventListener('click',e=>{
      if(e.detail)return;
      if(toggle?.(name)){press(name,'touch:'+id);release(name,'touch:'+id)}
      else tap(name);
    });
    button.addEventListener('contextmenu',e=>e.preventDefault());
  }
  for(const id in touch)if(toggle||id!=='steady')hold(id);
  if(!toggle) $('steady')?.addEventListener('click',()=>{
    if(!active())return;
    aiming=!aiming;
    $('steady').setAttribute('aria-pressed',String(aiming));
    if(aiming)press('aim','touch:steady');
    else release('aim','touch:steady');
  });
  $('swap')?.addEventListener('click',()=>tap('next'));
  $('toolStrip')?.addEventListener('click',e=>{
    const slot=e.target.closest?.('[data-slot]')?.dataset.slot;
    if(slot)tap('slot'+slot);
  });

  // Gamepad. True means that the press is taken.
  function padPress(i){
    if(!active())return false;
    if(i===8){phone();return true}
    const answer=[14,15,13,12].indexOf(i);
    if(answer>=0&&choose(answer))return true;
    if(i===15&&guest())return false;
    const name=(riding()?padRide:padFoot)[i]??padBoth[i];
    if(!name)return false;
    padHeld.set(i,name);
    return press(name,'pad:'+i);
  }
  function sample(current){
    pad=current;
    if(!pad||!active()){
      if(padHeld.size||holders.size)stop('pad');
      return false;
    }
    listen();
    for(const [i,name] of padHeld)if(!pad.buttons[i]?.pressed&&i!==6&&i!==7){
      padHeld.delete(i);
      release(name,'pad:'+i);
    }
    // The triggers are analogue. Separate levels for pressing and letting
    // go keep a resting finger from stuttering. Triggers held while driving
    // must be released before they attack or aim on foot.
    const foot=!!world()?.journey.walking;
    let used=false;
    for(const [i,name] of [[7,'attack'],[6,'aim']]){
      const value=pad.buttons[i]?.value||0,on=padHeld.has(i);
      if(!foot){
        if(on){padHeld.delete(i);release(name,'pad:'+i)}
        if(value>.17)rearm.add(i);
        else rearm.delete(i);
        continue;
      }
      if(rearm.has(i)){if(value<.17)rearm.delete(i);continue}
      if(!on&&value>.34){padHeld.set(i,name);press(name,'pad:'+i);used=true}
      else if(on&&value<.17){padHeld.delete(i);release(name,'pad:'+i)}
    }
    return used;
  }
  function buzz(low,high,ms){
    if(!rumble()||document.hidden)return;
    if(document.body.classList.contains('gamepad'))
      pad?.vibrationActuator?.playEffect?.('dual-rumble',{duration:ms,strongMagnitude:Math.min(1,low),weakMagnitude:Math.min(1,high)})?.catch?.(()=>{});
    else if(matchMedia('(pointer:coarse)').matches)navigator.vibrate?.(Math.round(ms*.3));
  }
  // Feel hits and crashes that involve the visitor.
  function listen(){
    const w=world();
    if(!w||w===listening)return;
    listening=w;
    const own=p=>p===w.player||p===w.journey||p==='player';
    for(const type in strong)w.on(type,e=>{
      if(['hit','block','knockout'].includes(type)&&!own(e.target)&&!own(e.by))return;
      if(['bump','stunt','splash'].includes(type)&&!w.journey.riding)return;
      const [low,high,ms]=strong[type],k=type==='hit'&&own(e.by)?.5:1;
      buzz(low*k,high*k,ms);
    });
    w.on('crash',e=>{
      if(!w.journey.riding&&w.distance(e)>.6)return;
      const power=Math.min(1,(e.speed||.5)/1.4);
      buzz(.35+.65*power,.3+.4*power,120+220*power);
    });
  }

  window.addEventListener('blur',()=>stop());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  return {down,up,pad:padPress,sample,stop,capture,yield:yieldMouse,resume,held:name=>!!holders.get(name)?.size};
}
