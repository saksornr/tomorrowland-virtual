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
  // Drags use screen deltas. Picking uses the local picture, which can
  // move when the performance readout or a side player is open.
  function local(e){
    const rect=el.getBoundingClientRect();
    return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  }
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
      if(e.pointerType==='mouse'&&!document.pointerLockElement){
        const point=local(e);
        el.style.cursor=(stage()===-1?api.ground(point.x,point.y)>=0:hover?.(point))?'pointer':'';
      }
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
      if(api&&!dragged&&!pan&&e.type==='pointerup'){
        if(document.body.classList.contains('clean'))clean(false);
        else if(stage()===-1){
          const {x,y}=local(e);
          const i=api.ground(x,y);
          if(i>=0)visit(i);
        }else tap?.(local(e),e.pointerType);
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

export function markerLayout(children,north,controls=[]){
  let sizes=[],last,reserved=[];
  const indices=children.map((m,i)=>i);
  // Keep MainStage centred. On short screens give the two seaside pins
  // room above the bottom controls before placing their inland neighbours.
  const compact=[0,...indices.slice(1).reverse()];
  const largest=()=>{
    if(!children[0].parentElement.getClientRects().length){sizes=[];return}
    // The radio, story and map controls change size with the track, type
    // size and progress. Read their rectangles only when the layout changes.
    const area=children[0].parentElement.getBoundingClientRect();
    reserved=controls.map(node=>node.getBoundingClientRect()).filter(r=>r.width&&r.height)
      .map(r=>[r.left-area.left+r.width/2,r.top-area.top+r.height/2,r.width,r.height]);
    for(const m of children){m.classList.remove('rest');m.hidden=false}
    sizes=children.map(m=>[m.offsetWidth,m.offsetHeight]);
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
    const taken=reserved.slice();
    const top=mobile?70:(h<570?53:97),bottom=h-(mobile?149:h<570?58:109);
    // When a pin lands between two controls, try the nearest free edge
    // of either one. Arbitrary half-width jumps can leave the button
    // covering a neighbour even when there's space in the same row.
    function fit(x,y,width,height){
      const half=width/2,high=height/2;
      const cx=Math.max(half+8,Math.min(w-half-8,x));
      const cy=Math.min(bottom-height*.25,Math.max(top+high,y-height*.25));
      let best=null,limit=width===30?120**2:Math.min(82,width)**2;
      function tryAt(left,mid){
        if(left-half<3||left+half>w-3||mid-high<top||mid+height*.25>bottom)return;
        const d=(left-cx)**2+(mid-cy)**2;
        if(d>=limit)return;
        for(const [a,b,c,h] of taken){
          if(Math.abs(a-left)<c/2+half+5&&Math.abs(b-mid)<h/2+high+3)return;
        }
        limit=d;best=[left,mid+height*.25];
      }
      tryAt(cx,cy);
      if(best)return best;
      for(const [a,b,c,h] of taken){
        const dx=c/2+half+5,dy=h/2+high+3;
        if(Math.abs(a-cx)<dx){tryAt(cx,b+dy);tryAt(cx,b-dy)}
        if(Math.abs(b-cy)<dy){tryAt(a+dx,cy);tryAt(a-dx,cy)}
      }
      // A gap can be bounded by the side of one label and the bottom
      // of a different one. Only search those intersections when the
      // normal label and the nearest icon positions have both failed.
      if(!best&&width===30){
        const xs=[cx,half+3,w-half-3],ys=[cy,top+high,bottom-height*.25];
        for(const [a,b,c,h] of taken){
          const dx=c/2+half+5,dy=h/2+high+3;
          xs.push(a-dx,a+dx);ys.push(b-dy,b+dy);
        }
        for(const left of xs)for(const mid of ys)tryAt(left,mid);
      }
      return best;
    }
    for(const i of h<=320?compact:indices){
      const m=children[i];
      let [x,y,inFrame]=points[i];
      let [W,H]=sizes[i]??[108,36];
      const visible=inFrame&&x>4&&x<w-4&&y>top-24&&y<bottom+41;
      m.hidden=!visible;
      if(!visible)continue;
      const label=fit(x,y,W,H),restore=!label;
      if(restore)W=H=30;
      [x,y]=label||fit(x,y,W,H)||[Math.max(16,Math.min(w-16,x)),Math.min(bottom,Math.max(top+23,y))];
      m.classList.toggle('rest',restore);
      taken.push([x,y-H*.25,W,H]);
      m.style.left=Math.round(x)+'px';
      m.style.top=Math.round(y)+'px';
    }
    north.style.transform='rotate('+(Math.abs(Math.sin(angle*.5))<1e-7?0:-angle)+'rad)';
  }
  largest();
  document.fonts.ready.then(largest);
  window.addEventListener('resize',largest);
  if(typeof ResizeObserver!=='undefined'){
    const layout=new ResizeObserver(largest);
    layout.observe(children[0].parentElement);
    for(const node of controls)layout.observe(node);
  }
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
  // One switch for keyboard, controller and touch. Changing input
  // device must not leave a second, invisible sprint toggle engaged.
  function toggleSprint(){
    if(!active()||!toggle()||!renderer()?.journey?.walking)return;
    sprint(!latched);
  }
  if(run)run.onclick=toggleSprint;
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
  // A sprint modifier can remain held or latched between steps. It has
  // no direction of its own and must not keep requesting frames.
  const moving=()=>held.size>Number(held.has('shift'))||pointer!==null||sticks;
  function update(now){
    if(!active())return stop();
    move(Math.min(.16,Math.max(0,now-previous)/1000));
    previous=now;
    frame=requestAnimationFrame(update);
  }
  function start(){
    if(frame||!moving())return;
    previous=performance.now();
    renderer()?.steering?.(true);
    // A short discrete step keeps a single key tap useful.
    move(.077);
    frame=requestAnimationFrame(update);
  }
  function rest(){
    if(!frame)return;
    cancelAnimationFrame(frame);
    frame=0;
    renderer()?.steering?.(false);
    if(free())renderer()?.action('halt');
  }
  function releaseStick(){
    pointer=null;side=ahead=0;
    pad.firstElementChild.style.transform='';
    pad.classList.remove('moving');
  }
  function stop(){
    sprint(false);
    rest();
    held.clear();physical.clear();sticks=null;
    releaseStick();
  }
  function released(){
    if(!active())return stop();
    if(!moving())rest();
    else if(free())move(0);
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
    pad.addEventListener(name,e=>{
      if(e.pointerId!==pointer)return;
      releaseStick();released();
    });
  }
  window.addEventListener('keyup',e=>{
    const code=e.code||keyOf(e),key=physical.get(code);
    physical.delete(code);
    if(!key)return;
    for(const down of physical.values())if(down===key)return;
    if(held.delete(key))released();
  });
  window.addEventListener('mousemove',e=>{
    if(!document.pointerLockElement||!active())return;
    if(e.movementX||e.movementY)practiced('look');
    renderer().rotate(-e.movementX*.00232,e.movementY*.00206);
  });
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',stop);
  return {
    stop,toggleSprint,
    gamepad(value){
      if(!value&&!sticks)return;
      sticks=value;
      if(sticks)start();
      else released();
    },
    press(key,e){
      if(!active()||!keys.includes(key)&&!(free()&&key==='shift'))return false;
      if(e?.repeat)return true;
      if(key==='shift'&&toggle()&&renderer()?.journey?.walking){toggleSprint();return true}
      physical.set(e?.code||key,key);
      held.add(key);
      start();return true;
    }
  };
}
