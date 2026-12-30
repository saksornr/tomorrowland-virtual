// Keys, mouse, touch and pads turn into the names in docs/sandbox.md, and
// nothing stays pressed. The page is a stub: only events and a few flags.
import {assert,createWorld} from './harness.mjs';
import {readFileSync} from 'node:fs';
import {actions,buttonName} from '../../dist/actions.js';
import {keyOf,firstPersonControls,gestures,markerLayout} from '../../dist/controls.js';
import {gamepad,sticks} from '../../dist/gamepad.js';

class Node extends EventTarget{
  constructor(){
    super();
    this.names=new Set();this.attributes={};
    this.classList={add:n=>this.names.add(n),remove:n=>this.names.delete(n),contains:n=>this.names.has(n),
      toggle:(n,on=!this.names.has(n))=>{if(on)this.names.add(n);else this.names.delete(n);return on}};
  }
  setAttribute(k,v){this.attributes[k]=v}
  setPointerCapture(){}
}
const nodes=new Map(),window=new Node(),document=new Node(),canvas=new Node(),kbd={};
let coarse=false,frame=null,pads=[],focused=true;
Object.assign(document,{hidden:false,body:new Node(),pointerLockElement:null,hasFocus:()=>focused,
  getElementById(id){if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id)},querySelector:()=>kbd,
  exitPointerLock(){document.pointerLockElement=null;document.dispatchEvent(new Event('pointerlockchange'))}});
canvas.requestPointerLock=()=>{document.pointerLockElement=canvas;document.dispatchEvent(new Event('pointerlockchange'));return Promise.resolve()};
const buzzes=[];
Object.assign(globalThis,{window,document,innerWidth:900,innerHeight:500,
  matchMedia:()=>({matches:coarse}),requestAnimationFrame:f=>(frame=f,1),cancelAnimationFrame(){frame=null}});
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>pads,vibrate:ms=>buzzes.push(ms)}});
const fire=(target,type,detail={})=>{
  const e=new Event(type,{cancelable:true});
  for(const k in detail)Object.defineProperty(e,k,{value:detail[k],configurable:true});
  target.dispatchEvent(e);
  return e;
};

// The FPS readout reserves space above the playfield. A window can also
// move the canvas sideways. Hover, picking a stage and tapping a guest
// must all use the picture's origin, not the browser's.
{
  const surface=new Node(),picks=[];
  surface.style={};
  let top=40,stage=-1;
  surface.getBoundingClientRect=()=>({left:12,top});
  const view={touch(){},ground(x,y){picks.push([x,y]);return 3}};
  gestures(surface,{renderer:()=>view,stage:()=>stage,visit:i=>picks.push(i),
    hover:p=>picks.push([p.x,p.y]),tap:p=>picks.push([p.x,p.y])});
  const click=()=>{
    for(const type of ['pointermove','pointerdown','pointerup'])
      fire(surface,type,{clientX:112,clientY:90,pointerId:1,pointerType:'mouse',button:0});
  };
  click();
  top=20;stage=0;click();
  assert.deepEqual(picks,[[100,50],[100,50],3,[100,70],[100,70]]);
}

// Short landscape, with the map inset below the performance readout.
// Check both the gate camera and the still gallery, then stack all five
// projected points to exercise the small, icon-only fallbacks.
{
  document.fonts={ready:Promise.resolve()};
  const area={clientWidth:420,clientHeight:240,getClientRects:()=>[1],
    getBoundingClientRect:()=>({left:10,top:25})};
  const markers=[97,96,64,72,93].map(offsetWidth=>Object.assign(new Node(),
    {style:{},parentElement:area,offsetWidth,offsetHeight:26}));
  const reserved=[[16,58,139,52],[16,186,209,44],[326,193,77,37]];
  const controls=reserved.map(([left,top,width,height])=>({
    getBoundingClientRect:()=>({left:left+10,top:top+25,width,height})
  }));
  const place=markerLayout(markers,{style:{}},controls);
  function check(p,icons=false){
    place(p.map(([x,y])=>[x,y,true]),0,1);
    const boxes=reserved.slice();
    for(const m of markers){
      const small=m.classList.contains('rest');
      assert(!m.hidden&&(icons||!small));
      const w=small?30:m.offsetWidth,h=small?30:m.offsetHeight;
      const left=parseFloat(m.style.left)-w/2,top=parseFloat(m.style.top)-h*.75;
      assert(left>=0&&left+w<=420&&top>=53&&top+h<=240);
      for(const [x,y,width,height] of boxes)assert(
        left+w<=x||left>=x+width||top+h<=y||top>=y+height,'Covered stage marker');
      boxes.push([left,top,w,h]);
    }
  }
  check([[210,108],[121,148],[309,142],[133,174],[273,179]]);
  check([[210,107],[113,117],[318,142],[125,170],[279,178]]);
  check(Array(5).fill([210,100]),true);
}

const {world,journey}=createWorld({only:[]});
const log=[],turns=[];
let active=true,phones=0,talking=false,question=null,rumble=true;
const keys=actions({canvas,world:()=>world,command:(name,down)=>log.push((down?'+':'-')+name),active:()=>active,
  view:()=>({rotate:(x,y)=>turns.push([x,y])}),phone:()=>phones++,guest:()=>talking,
  choose:i=>question?(question(i),true):false,rumble:()=>rumble});
const took=()=>log.splice(0).join(' ');
const key=(key,code,more={})=>({key,code,repeat:false,...more});
const press=(k,c)=>keys.down(key(k,c)),lift=(k,c)=>keys.up(key(k,c));

// The table in the docs is the contract with every other system.
{
  const docs=readFileSync(new URL('../../docs/sandbox.md',import.meta.url),'utf8');
  for(const name of ['attack','aim','block','next','prev','reload','horn','handbrake'])
    assert(docs.includes('`'+name+'`'),name+' is not documented');
  for(const [k,name] of [['f','attack'],['x','aim'],['q','block'],['z','next'],['r','reload'],['1','slot1'],['6','slot6'],['7','slot7']])
    assert.equal(buttonName(k),name);
  // Riding changes two keys and leaves the rest alone.
  assert.equal(buttonName(' ','Space',true),'handbrake');
  assert.equal(buttonName('h','KeyH',true),'horn');
  assert.equal(buttonName(' ','Space',false),null);
  assert.equal(buttonName('h','KeyH',false),null);
  for(const k of ['w','a','s','d','e','c','g','m','v','p','t','j','8','0','escape'])assert.equal(buttonName(k),null,k+' keeps its old job');
  // Digits with Shift, on other layouts and on a number pad without NumLock.
  assert.equal(buttonName('!','Digit1'),'slot1');
  assert.equal(buttonName('&','Digit7'),'slot7');
  assert.equal(buttonName('arrowleft','Numpad4'),null);
  assert.equal(keyOf({key:'ด',code:'KeyF'}),'f');
}
// A key held through a change of layout or Shift still lets go.
{
  assert(press('f','KeyF'));
  assert.equal(took(),'+attack');
  keys.down(key('f','KeyF',{repeat:true}));
  assert.equal(took(),'');
  lift('F','KeyF');
  assert.equal(took(),'-attack');
  assert(!press('w','KeyW'));
  press('k','KeyK');keys.down(key('k','KeyK',{repeat:true}));
  assert.equal(phones,1,'Holding K opens the phone once');
}
// Two inputs on one name end with the last of them.
{
  keys.capture();
  press('f','KeyF');fire(document,'mousedown',{button:0});
  assert.equal(took(),'+attack');
  lift('f','KeyF');
  assert.equal(took(),'');
  assert(keys.held('attack'));
  // Aim joins in while the left button is down, and leaves first.
  fire(document,'mousedown',{button:2});fire(document,'mouseup',{button:2});
  assert.equal(took(),'+aim -aim');
  fire(document,'mouseup',{button:0});
  assert.equal(took(),'-attack');
}
// Mouse buttons and the wheel do nothing until the mouse is captured.
{
  document.exitPointerLock();
  fire(document,'mousedown',{button:0});fire(document,'wheel',{deltaY:120,deltaMode:0});
  assert.equal(took(),'');
  keys.capture();
  assert.equal(document.pointerLockElement,canvas);
  assert(fire(document,'wheel',{deltaY:120,deltaMode:0,timeStamp:1000}).defaultPrevented,'The page does not zoom');
  fire(document,'wheel',{deltaY:-3,deltaMode:1,timeStamp:1400});
  assert.equal(took(),'+next -next +prev -prev');
  // A trackpad sends many small steps. They add up to one tool at a time.
  for(let i=0;i<12;i++)fire(document,'wheel',{deltaY:6,deltaMode:0,timeStamp:2000+i*8});
  assert.equal(took(),'+next -next');
}
// Everything ends on blur, in a hidden tab, in a menu and without the mouse.
{
  const all=()=>{press('f','KeyF');press('q','KeyQ');fire(document,'mousedown',{button:2});took()};
  const sorted=()=>took().split(' ').sort().join(' ');
  all();fire(window,'blur');
  assert.equal(sorted(),'-aim -attack -block');
  lift('f','KeyF');fire(document,'mouseup',{button:2});
  assert.equal(took(),'','No second release');
  all();document.hidden=true;fire(document,'visibilitychange');document.hidden=false;
  assert.equal(sorted(),'-aim -attack -block');
  all();document.exitPointerLock();
  assert.equal(took(),'-aim','Losing the mouse ends the mouse buttons only');
  keys.stop();
  assert.equal(sorted(),'-attack -block');
  active=false;
  press('f','KeyF');fire(document,'mousedown',{button:0});
  assert.equal(took(),'','A menu takes no input');
  active=true;
}
// The phone hands the mouse back, but only if it had it.
{
  keys.capture();keys.yield();
  assert.equal(document.pointerLockElement,null);
  keys.yield();keys.resume();
  assert.equal(document.pointerLockElement,canvas);
  document.exitPointerLock();
  keys.yield();keys.resume();
  assert.equal(document.pointerLockElement,null);
}
// Touch: hold to spray and steer with the same thumb. Aim is a switch.
{
  coarse=true;
  const hit=document.getElementById('hit'),steady=document.getElementById('steady');
  fire(hit,'pointerdown',{pointerId:4,clientX:700,clientY:400});
  fire(hit,'pointermove',{pointerId:4,clientX:680,clientY:390});
  assert.equal(took(),'+attack');
  assert(turns[0][0]>0&&turns[0][1]<0,'The view follows the thumb');
  fire(hit,'pointermove',{pointerId:9,clientX:100,clientY:100});
  assert.equal(turns.length,1,'Another finger does not steer');
  fire(hit,'lostpointercapture');fire(hit,'pointerup');
  assert.equal(took(),'-attack');
  fire(steady,'click');assert.equal(took(),'+aim');
  assert.equal(steady.attributes['aria-pressed'],'true');
  fire(steady,'click');assert.equal(took(),'-aim');
  fire(steady,'click');took();keys.stop();
  assert.equal(took(),'-aim');
  assert.equal(steady.attributes['aria-pressed'],'false','The switch shows that aiming ended');
  fire(document.getElementById('swap'),'click');
  // A press without a pointer comes from a keyboard or a screen reader.
  fire(hit,'click',{detail:0});fire(hit,'click',{detail:1});
  assert.equal(took(),'+next -next +attack -attack');
  coarse=false;
}
// Gamepad.
const button=(value=0)=>({value,pressed:value>.5});
const make=()=>({connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>button()),
  vibrationActuator:{playEffect:(_,o)=>{buzzes.push(o);return Promise.resolve()}}});
{
  const pad=make(),set=(i,v)=>{pad.buttons[i]=button(v)};
  const tap=i=>{set(i,1);const used=keys.pad(i);keys.sample(pad);set(i,0);keys.sample(pad);return used};
  // Triggers are analogue: a resting finger neither fires nor stutters.
  set(7,.2);keys.sample(pad);assert.equal(took(),'');
  set(7,.5);keys.sample(pad);assert.equal(took(),'+attack');
  set(7,.25);keys.sample(pad);assert.equal(took(),'');
  set(7,.1);keys.sample(pad);assert.equal(took(),'-attack');
  set(6,.9);keys.sample(pad);assert.equal(took(),'+aim');
  // In a vehicle they are the throttle and the brake.
  journey.mode='ride';keys.sample(pad);
  assert.equal(took(),'-aim');
  set(7,1);keys.sample(pad);assert.equal(took(),'');
  // Returning to foot while RT is still held must not fire immediately.
  journey.mode='walk';keys.sample(pad);assert.equal(took(),'');
  set(7,0);keys.sample(pad);assert.equal(took(),'');
  set(7,1);keys.sample(pad);assert.equal(took(),'+attack');
  set(7,0);keys.sample(pad);assert.equal(took(),'-attack');
  journey.mode='ride';keys.sample(pad);
  assert(tap(0));assert(tap(10));
  assert.equal(took(),'+handbrake -handbrake +horn -horn');
  journey.mode='walk';set(6,0);set(7,0);keys.sample(pad);
  assert(!tap(0),'A still jumps on foot');
  assert(tap(4));assert(tap(13));assert(tap(14));assert(tap(15));
  assert.equal(took(),'+block -block +reload -reload +prev -prev +next -next');
  talking=true;
  assert(!tap(15),'Next to a guest, right starts to talk');
  talking=false;
  assert(tap(8));assert.equal(phones,2);
  // Holding a button while the pad disappears.
  set(7,1);keys.sample(pad);took();keys.sample(null);
  assert.equal(took(),'-attack');
}
// A question from a job takes the number keys and the D-pad.
{
  const answers=[];
  question=i=>answers.push(i);
  press('2','Digit2');lift('2','Digit2');
  keys.pad(14);keys.pad(15);keys.pad(13);
  assert.deepEqual(answers,[1,0,1,2]);
  assert(keys.pad(12));
  assert.equal(answers.at(-1),3);
  assert.equal(took(),'');
  question=null;
}
// Sticks. The launch and the race keep RT for speed.
{
  const pad=make();
  pad.axes=[0,-1,0,0];pad.buttons[7]=button(1);
  assert(!sticks(pad,false,'walk').sprint,'RT attacks on foot, so it does not sprint');
  assert(sticks(pad,false).sprint);
  assert(sticks(pad,true,'boat').sprint);
  pad.buttons[7]=button(0);pad.buttons[10]=button(1);
  assert(sticks(pad,false,'walk').sprint);
  assert(!sticks(pad,true,'ride').sprint,'The horn does not press the throttle');
  // RT accelerates and LT brakes/reverses while driving/riding; RT+LT cancels out.
  pad.buttons[10]=button(0);pad.axes=[0,0,0,0];
  pad.buttons[7]=button(.8);pad.buttons[6]=button(0);
  const gas=sticks(pad,true,'ride');
  assert(Math.abs(gas.z-.8)<1e-6&&gas.sprint,'RT accelerates with boost when riding');
  pad.buttons[7]=button(.25);
  const cruise=sticks(pad,true,'ride');
  assert(Math.abs(cruise.z-.25)<1e-6&&!cruise.sprint,'Partial RT cruises smoothly');
  pad.buttons[7]=button(0);pad.buttons[6]=button(.75);
  const brake=sticks(pad,true,'ride');
  assert(Math.abs(brake.z+.75)<1e-6&&!brake.sprint,'LT brakes and reverses when riding');
  pad.buttons[7]=button(.8);pad.buttons[6]=button(.8);pad.axes=[0,-1,0,0];
  assert.equal(sticks(pad,true,'ride'),null,'Pressing RT and LT together cancels throttle instead of reading stick');
  pad.buttons[7]=button(0);pad.buttons[6]=button(0);
  assert(sticks(pad,true,'ride').z>0,'Left stick still drives when triggers are idle');
  // On foot, RT/LT alone do not move the visitor.
  pad.axes=[0,0,0,0];pad.buttons[7]=button(1);
  assert.equal(sticks(pad,false,'walk'),null);
  pad.buttons[7]=button(0);pad.buttons[6]=button(1);
  assert.equal(sticks(pad,false,'walk'),null);
  // Boat uses RT/LT throttle and brake the same way.
  pad.buttons[6]=button(0);pad.buttons[7]=button(.9);
  assert(Math.abs(sticks(pad,true,'boat').z-.9)<1e-6&&sticks(pad,true,'boat').sprint);
}
// The whole pad loop: one press of the stick sprints until it rests.
{
  const pad=make(),moves=[],pressed=[],samples=[];
  pads=[pad];
  let lost=0,free=true;
  gamepad({disconnect:()=>lost++,move:m=>moves.push(m&&{...m}),active:()=>free,remap:()=>free,mode:()=>'walk',press:i=>pressed.push(i),sample:p=>{samples.push(p);return false}});
  const poll=()=>{const f=frame;frame=null;f();return moves.at(-1)};
  pad.axes=[0,-1,0,0];assert(!poll().sprint);
  pad.buttons[10]=button(1);assert(poll().sprint);
  pad.buttons[10]=button(0);assert(poll().sprint);
  pad.axes=[0,0,0,0];poll();
  pad.axes=[0,-1,0,0];assert(!poll().sprint);
  assert.deepEqual(pressed,[10]);
  focused=false;poll();
  assert.equal(moves.at(-1),null);assert.equal(samples.at(-1),null,'Triggers let go in the background');
  focused=true;pads=[];poll();
  assert(!document.body.classList.contains('gamepad'));
  assert.equal(lost,1);
  pad.index=2;pad.axes.fill(0);pads=[pad];
  fire(window,'gamepadconnected');poll();
  pad.buttons[0]=button(1);poll();
  assert.equal(pressed.at(-1),0);
  pad.buttons[0]=button(0);
  // Close the phone from the keyboard with an analog trigger held below
  // its digital click, then tab back to a still-deflected stick.
  free=false;pad.buttons[7]=button(.4);poll();
  free=true;poll();
  assert.equal(samples.at(-1),null,'A trigger held in a menu must not fire on resume');
  pad.buttons[7]=button(0);poll();
  assert(samples.at(-1));
  document.hidden=true;fire(document,'visibilitychange');
  pad.axes[0]=.15;pad.axes[1]=.15;
  document.hidden=false;fire(document,'visibilitychange');
  assert.equal(poll(),null,'Tabbing back waits for the radial dead zone');
  pad.axes.fill(0);poll();
  pad.axes[1]=-1;
  assert.equal(poll().z,1);
  fire(window,'gamepaddisconnected',{gamepad:pad});
  assert.equal(lost,2);
  assert.equal(samples.at(-1),null);
}
// Rumble follows hits on the visitor, crashes and the setting.
{
  buzzes.length=0;
  const pad=make();
  keys.sample(pad);document.body.classList.add('gamepad');
  world.emit('hit',{target:world.player,by:{},power:1});
  world.emit('hit',{target:{},by:{},power:1});
  assert.equal(buzzes.length,1,'Only the visitor’s own fights');
  journey.mode='ride';world.emit('crash',{x:journey.x,z:journey.z,speed:.2});
  world.emit('crash',{x:journey.x,z:journey.z,speed:2});
  assert(buzzes[2].strongMagnitude>buzzes[1].strongMagnitude&&buzzes[2].strongMagnitude<=1);
  rumble=false;world.emit('down',{});
  assert.equal(buzzes.length,3);
  journey.mode='walk';
}
{
  const changes=[];
  const remapped=actions({canvas,world:()=>world,active:()=>true,toggle:name=>name==='aim',
    command:(name,on)=>changes.push([name,on])});
  const event=key('i','KeyI');
  remapped.down(event,'x');remapped.up(event);
  assert(remapped.held('aim'));
  remapped.down(event,'x');remapped.up(event);
  assert(!remapped.held('aim'));
  remapped.down(event,'q');remapped.up(event);
  assert(!remapped.held('block'));
  remapped.down(event,'x');fire(window,'blur');
  assert(!remapped.held('aim'));
  assert.deepEqual(changes.map(c=>c[1]),[true,false,true,false,true,false]);
}
// Physical releases follow a rebound movement key, including a sprint switch.
{
  frame=null; // This fixture owns the RAF slot, independent of gamepad polling.
  const pad=new Node(),moves=[];
  pad.firstElementChild={style:{}};
  const view={journey:{walking:true},input:(x,z,fast)=>moves.push({x,z,fast}),action:()=>moves.push({x:0,z:0,fast:false})};
  let toggle=true;
  const used=new Set();
  const walk=firstPersonControls(pad,()=>true,()=>view,()=>true,()=>toggle,action=>used.add(action));
  const shift=key('i','KeyI'),forward=key('o','KeyO');
  walk.press('shift',shift);fire(window,'keyup',shift);
  assert.equal(frame,null,'A latched sprint alone should not start walking frames');
  walk.press('w',forward);frame(performance.now());
  assert.deepEqual(moves.at(-1),{x:0,z:1,fast:true});
  assert.deepEqual([...used],['move']);
  fire(window,'keyup',forward);
  assert.equal(frame,null,'Standing still lets the renderer rest');
  assert.equal(moves.at(-1).z,0);
  walk.press('w',forward);
  assert.equal(moves.at(-1).fast,true,'Sprint survives a stop');
  const sprint=document.getElementById('runSwitch');
  assert.equal(sprint.attributes['aria-pressed'],'true');
  sprint.onclick();frame(performance.now());
  assert.equal(moves.at(-1).fast,false,'Touch releases the keyboard toggle');
  walk.toggleSprint();frame(performance.now());
  assert.equal(sprint.attributes['aria-pressed'],'true','Controller and touch share the same switch');
  pad.getBoundingClientRect=()=>({width:100,height:100,left:0,top:0});
  fire(pad,'pointerdown',{pointerId:7,clientX:90,clientY:50});
  frame(performance.now());
  assert.equal(moves.at(-1).x,1);
  fire(pad,'pointerup',{pointerId:7});
  assert.deepEqual(moves.at(-1),{x:0,z:1,fast:true},'Releasing the stick keeps keyboard movement');
  walk.gamepad({yaw:.2});frame(performance.now());
  assert(used.has('look'));
  walk.press('shift',shift);fire(window,'keyup',shift);frame(performance.now());
  assert.equal(moves.at(-1).fast,false);
  toggle=false;
  walk.press('shift',shift);frame(performance.now());
  assert(moves.at(-1).fast);
  const other=key('shift','ShiftRight');
  walk.press('shift',other);
  fire(window,'keyup',other);frame(performance.now());
  assert(moves.at(-1).fast,'A second physical key must not release the first one');
  fire(window,'keyup',shift);
  assert(!moves.at(-1).fast);
  fire(window,'blur');
  assert.equal(moves.at(-1).z,0);
  walk.press('shift',shift);
  assert.equal(frame,null);
  walk.gamepad({x:0,z:1});walk.gamepad(null);
  assert.equal(frame,null);
  assert.equal(moves.at(-1).z,0,'A held Shift must not latch a gamepad direction');
  fire(window,'keyup',shift);
}
console.log('Controls passed.');
