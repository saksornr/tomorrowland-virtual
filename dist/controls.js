const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// A Thai or Cyrillic layout reports its own letters. Fall back to the
// position of the key so that W A S D and the shortcuts keep working.
export function keyOf(e){
  const key=e.key.toLowerCase();
  return key.length===1&&key>'~'&&/^Key[A-Z]$/.test(e.code||'')?e.code[3].toLowerCase():key;
}
const xy=e=>({x:e.clientX,y:e.clientY});
function pair(points){
  const [a,b]=points.values();
  return {radius:Math.max(1,distance(a,b)),x:(a.x+b.x)/2,y:(a.y+b.y)/2};
}
export function gestures(el,{renderer,stage,visit,interacted,clean,tap,hover,practiced=()=>{}}){
  const points=new Map();
  let start,dragged=false,pan=false;
  el.addEventListener('pointerdown',e=>{
    // A captured mouse looks around without a button and fires with one.
    if(e.button>2||!renderer()||document.pointerLockElement)return;
    const p=xy(e);
    if(!points.size){
      start=p;dragged=false;pan=e.shiftKey||e.button!==0;
    }else dragged=true;
    points.set(e.pointerId,p);
    el.setPointerCapture(e.pointerId);
    renderer().touch(true);
  });
  el.addEventListener('pointermove',e=>{
    const api=renderer();
    if(!api)return;
    const prev=points.get(e.pointerId),p=xy(e);
    if(!prev){
      if(e.pointerType==='mouse')el.style.cursor=(stage()===-1?api.ground(p.x,p.y)>=0:hover?.(p))?'pointer':'';
      return;
    }
    const before=points.size>1?pair(points):null;
    points.set(e.pointerId,p);
    if(!dragged&&distance(p,start)<4)return;
    if(!el.classList.contains('drag')){interacted();el.classList.add('drag')}
    dragged=true;
    if(before){
      const current=pair(points);
      api.zoom(current.radius/before.radius);
      api.pan(current.x-before.x,current.y-before.y);
    }else{
      const dx=p.x-prev.x,dy=p.y-prev.y;
      if(pan||e.shiftKey)api.pan(dx,dy);
      else{
        const speed=Math.min(.011,4.24/Math.min(innerWidth,innerHeight))*(stage()===-1?1:.471);
        practiced('look');
        api.rotate(-dx*speed,dy*speed*.666);
      }
    }
  });
  function release(e){
    if(!points.has(e.pointerId))return;
    points.delete(e.pointerId);
    if(!points.size){
      const api=renderer();
      el.classList.remove('drag');
      api?.touch(false);
      if(!dragged&&!pan&&e.type==='pointerup'){
        if(document.body.classList.contains('clean'))clean(false);
        else if(stage()===-1){
          const i=api.ground(e.clientX,e.clientY);
          if(i>=0)visit(i);
        }else tap?.(xy(e),e.pointerType);
      }
    }
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,release);
  el.addEventListener('contextmenu',e=>e.preventDefault());
  el.addEventListener('wheel',e=>{
    e.preventDefault();
    const scale=e.deltaMode===1?18:e.deltaMode===2?innerHeight:1;
    const dy=scale*e.deltaY;
    const factor=Math.max(-.58,Math.min(.58,dy*(e.ctrlKey?.009:.00171)));
    if(e.shiftKey)renderer()?.pan(-e.deltaX,-e.deltaY);
    else renderer()?.zoom(Math.exp(-factor));
    interacted();
  },{passive:false});
}

// A browser may suppress its compatibility click immediately after an
// orbit or pinch. Treat a stationary touch on a map control as one tap.
// Scrolling panels and ordinary mouse or keyboard clicks keep native events.
export function mapTap(button){
  let touch=null;
  button.addEventListener('touchstart',e=>{
    touch=e.touches.length===1?e.touches[0]:null;
  },{passive:true});
  button.addEventListener('touchmove',e=>{
    if(!touch)return;
    if(e.touches.length!==1||distance(xy(touch),xy(e.touches[0]))>11)touch=null;
  },{passive:true});
  button.addEventListener('touchcancel',()=>{touch=null},{passive:true});
  button.addEventListener('touchend',e=>{
    const start=touch;
    touch=null;
    if(!start||e.touches.length||!e.cancelable)return;
    const last=e.changedTouches[0];
    if(!last||last.identifier!==start.identifier||distance(xy(start),xy(last))>11)return;
    const hit=document.elementFromPoint(last.clientX,last.clientY);
    if(!button.contains(hit))return;
    e.preventDefault();
    button.click();
  },{passive:false});
}

export function markerLayout(children,north){
  let sizes=[],last;
  const largest=()=>{
    if(!children[0].parentElement.getClientRects().length){sizes=[];return}
    sizes=children.map(m=>{
      m.classList.remove('rest');m.hidden=false;
      return [m.offsetWidth,m.offsetHeight];
    });
    if(last)position(...last);
  };
  function position(points,angle,zoom){
    last=[points,angle,zoom];
    if(!sizes.length){
      if(children[0].parentElement.getClientRects().length)largest();
      return;
    }
    const area=children[0].parentElement;
    const w=area.clientWidth,h=area.clientHeight,mobile=w<=760&&h>570;
    const taken=[];
    const top=mobile?70:(h<570?53:97),bottom=h-(mobile?149:h<570?58:109);
    function overlaps(x,y,W,H){
      return taken.some(([a,b,c,d])=>Math.abs(a-x)<(c+W)/2+5&&Math.abs(y-b)<(d+H)/2+3);
    }
    for(const [i,m] of children.entries()){
      let [x,y,inFrame]=points[i];
      let [W,H]=sizes[i]??[108,36];
      const visible=inFrame&&x>4&&x<w-4&&y>top-24&&y<bottom+41;
      m.hidden=!visible;
      if(!visible)continue;
      const mid=Math.max(W*.5+8,Math.min(w-W*.5-8,x));
      y=Math.min(bottom,Math.max(top+H*.75,y));
      let restore=false;
      if(overlaps(mid,y,W,H)){
        if(!overlaps(mid,y+H+5,W,H)&&y+H<bottom)y+=H+5;
        else if(!overlaps(mid,y-H-4,W,H)&&y-H>top)y-=H+4;
        else restore=true;
      }
      m.classList.toggle('rest',restore);
      x=restore?x:mid;
      taken.push([x,y,restore?30:W,H]);
      m.style.left=Math.round(x)+'px';
      m.style.top=Math.round(y)+'px';
    }
    north.style.transform='rotate('+(Math.abs(Math.sin(angle*.5))<1e-7?0:-angle)+'rad)';
  }
  largest();
  document.fonts.ready.then(largest);
  window.addEventListener('resize',largest);
  position.measure=largest;
  return position;
}

// Walking and looking can happen together. Keep held inputs separate
// from the renderer's clock so a slow frame or a key repeat cannot teleport
// the viewer. The touch stick owns only its pointer, leaving the canvas free.
export function firstPersonControls(pad,active,renderer,free,toggle=()=>false,practiced=()=>{}){
  const physical=new Map(),run=document.getElementById('runSwitch');
  let latched=false;
  function sprint(on){
    latched=on;
    run?.setAttribute('aria-pressed',String(on));
  }
  if(run)run.onclick=()=>{if(active()&&toggle())sprint(!latched)};
  const held=new Set(),keys=['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown'];
  let pointer=null,side=0,ahead=0,frame=0,previous=0,sticks=null;
  function move(dt){
    const api=renderer();
    const x=side+Number(held.has('d'))-Number(held.has('a'))+(sticks?.x||0);
    const z=ahead+Number(held.has('w'))-Number(held.has('s'))+(sticks?.z||0);
    const yaw=Number(held.has('arrowleft'))-Number(held.has('arrowright'))+(sticks?.yaw||0);
    const pitch=Number(held.has('arrowdown'))-Number(held.has('arrowup'))+(sticks?.pitch||0);
    if(free()){
      if(x||z)practiced('move');
      if(yaw||pitch)practiced('look');
      const touchRun=toggle()&&api.journey?.walking?latched:Math.hypot(side,ahead)>.914;
      api.input(x,z,held.has('shift')||touchRun||!!sticks?.sprint,yaw,pitch);
      return;
    }
    if(yaw||pitch)api.rotate(yaw*dt*1.71,pitch*dt*1.26);
    const speed=.213*dt/Math.max(1,Math.hypot(x,z));
    api.walk(x*speed,z*speed,dt);
  }
  function update(now){
    frame=0;
    if(!active())return stop();
    if(!held.size&&pointer===null&&!sticks)return stop();
    move(Math.min(.16,Math.max(0,now-previous)/1000));
    previous=now;
    frame=requestAnimationFrame(update);
  }
  function start(){
    if(frame)return;
    previous=performance.now();
    renderer()?.steering?.(true);
    // A short discrete step keeps a single key tap useful.
    move(.077);
    frame=requestAnimationFrame(update);
  }
  function stop(release=false){
    if(release!==true)sprint(false);
    if(frame)cancelAnimationFrame(frame);
    renderer()?.steering?.(false);
    if(free()&&(frame||held.size||pointer!==null))renderer()?.action('halt');
    frame=0;held.clear();physical.clear();
    pointer=null;sticks=null;side=ahead=0;
    pad.firstElementChild.style.transform='';
    pad.classList.remove('moving');
  }
  function steer(e){
    if(e.pointerId!==pointer)return;
    const rect=pad.getBoundingClientRect();
    const x=e.clientX-rect.left-rect.width/2,z=rect.top+rect.height/2-e.clientY;
    const radius=rect.width*.323,divisor=Math.max(radius,Math.hypot(x,z));
    side=x/divisor;ahead=z/divisor;
    pad.firstElementChild.style.transform='translate('+(side*radius)+'px,'+(-ahead*radius)+'px)';
    start();
  }
  pad.addEventListener('pointerdown',e=>{
    if(!active()||pointer!==null)return;
    pointer=e.pointerId;pad.setPointerCapture(pointer);
    pad.classList.add('moving');steer(e);
  });
  pad.addEventListener('pointermove',steer);
  for(const name of ['lostpointercapture','pointercancel','pointerup']){
    pad.addEventListener(name,e=>{if(e.pointerId===pointer)stop(name==='pointerup')});
  }
  window.addEventListener('keyup',e=>{
    const code=e.code||keyOf(e),key=physical.get(code);
    physical.delete(code);
    if(key==='shift'&&toggle())return;
    if(held.delete(key)&&free()&&active())move(0);
  });
  window.addEventListener('mousemove',e=>{
    if(!document.pointerLockElement||!active())return;
    if(e.movementX||e.movementY)practiced('look');
    renderer().rotate(-e.movementX*.00232,e.movementY*.00206);
  });
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',stop);
  return {
    stop,
    gamepad(value){
      if(!value&&!sticks)return;
      sticks=value;
      if(sticks)start();
      else if(!held.size&&pointer===null)stop();
    },
    press(key,e){
      if(!active()||!keys.includes(key)&&!(free()&&key==='shift'))return false;
      if(e?.repeat)return true;
      physical.set(e?.code||key,key);
      if(key==='shift'&&toggle()&&held.has(key))held.delete(key);
      else held.add(key);
      start();return true;
    }
  };
}
