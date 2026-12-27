// Free Roam HUD and phone UI with a lightweight headless DOM stub: verifies
// pure helpers, readHud state snapshots, live updates (cash, stars, tool strip,
// speedo, prompts, jobs, games, combat, subtitles, projection) and phone pages.
import {assert,createWorld,T} from './harness.mjs';
import {count,kmh,countdown,isPlayer,toolIcon,readHud,project,sandboxHud} from '../../dist/hud.js';
import {tokens,records,murals,rivalPosters} from '../../dist/game-world.js';
import {roamPrompt} from '../../dist/roam-ui.js';
import {phoneUI,neighbour} from '../../dist/phone.js';

// The first token is out of reach at spawn. Check the actual walk mesh,
// including pickups that share their spot with an activity.
{
  const {journey:j,world:w,events}=createWorld();
  assert.equal(w.offers(j),null,'No distant pickup at the gate');
  const pickups=w.byId.games.world;
  const offer=d=>pickups.offer({x:tokens[0].x,z:tokens[0].z+d});
  assert(!offer(.37));assert.equal(offer(.34)?.item,tokens[0]);
  assert.equal(offer(.37)?.item,tokens[0]);
  assert(!offer(.42));
  for(const item of [...tokens,...records,...murals,...rivalPosters]){
    for(let i=0;i<32;i++){
      const angle=i*Math.PI/8,r=i<16?.315:.12;
      const x=item.x+r*Math.sin(angle),z=item.z+r*Math.cos(angle);
      if(!j.field.valid(x,z))continue;
      j.x=x;j.z=z;j.y=j.field.floor(x,z);j.refresh();
      pickups.update(.01,j);
      if(w.offer?.item===item)j.use();
      if(events.some(e=>e.type==='collect'&&e.id===item.id))break;
    }
    assert(events.some(e=>e.type==='collect'&&e.id===item.id),item.id);
  }
}

// Read the real offers when the player walks up to a car, then Dre.
// There may be no refresh between a press, the next line and a paint.
{
  const {journey:j,world:w}=createWorld(),{vehicles,jobs}=w.byId;
  const buggy=vehicles.list().find(v=>v.kind==='buggy');
  j.x=-.31;j.z=11;j.y=j.field.floor(j.x,j.z);
  buggy.place(j.x+.2,j.z,0);
  j.refresh();
  assert.equal(w.byId.games.world.offer(j).item,tokens[0]);
  assert.equal(w.offer.vehicle,buggy);
  assert.equal(roamPrompt(j,true).label,j.prompt);
  j.x=-1.03;j.z=10.63;j.y=j.field.floor(j.x,j.z);
  j.refresh();
  assert.match(roamPrompt(j,false).label,/Dre/);
  j.use();w.update(.05);
  assert.equal(jobs.current.id,'sound1');
  assert.equal(roamPrompt(j,false).label,'Next');
  for(let i=0;i<8&&!jobs.current.options;i++){
    jobs.active.talk.skip();w.update(.05);
  }
  assert(jobs.current.options?.length);
  assert.equal(roamPrompt(j,false).label,'');
  // The last line can end a job before the next look around.
  jobs.abandon();
  w.offer={label:'Next',priority:3,distance:0,use(){}};
  assert.equal(roamPrompt(j,false).label,'');
}

// Minimal DOM stub supporting classList, dataset, style vars, querySelector,
// children, replaceChildren, innerHTML parsing for simple tags, and timers.
class Style{
  constructor(){this.vars=new Map()}
  setProperty(k,v){this.vars.set(k,String(v))}
  getPropertyValue(k){return this.vars.get(k)??''}
}
class El{
  constructor(tag='div',id=''){
    this.tagName=tag.toUpperCase();this.id=id;this.children=[];this.parentElement=null;
    this.attrs=new Map();this.dataset={};this.style=new Style();this.textContent='';
    this._html='';this.hidden=false;this.disabled=false;this.value=0;this.scrollTop=0;
    this.clientWidth=1280;this.clientHeight=720;this.offsetWidth=0;this.onclick=null;this.isConnected=true;
    const names=new Set();
    this.classList={
      add:(...ns)=>ns.forEach(n=>names.add(n)),
      remove:(...ns)=>ns.forEach(n=>names.delete(n)),
      contains:n=>names.has(n),
      toggle:(n,on=!names.has(n))=>{if(on)names.add(n);else names.delete(n);return on}
    };
    this.listeners=new Map();
  }
  get className(){return [...Array.from(this._cls())].join(' ')}
  set className(v){
    for(const n of this._cls())this.classList.remove(n);
    for(const n of String(v).split(/\s+/).filter(Boolean))this.classList.add(n);
  }
  _cls(){
    const list=[];
    for(const k of ['on','lit','new','wet','low','full','riding','cruising','floored','more',
      'breathless','jolt','fresh','late','cargo','plus','minus','pop','target','struck','dry',
      'bare','edge','radio','failed','entry','phone','scroller','home','jobs','games','vehicles',
      'shop','stats','friends','settings','primary','travel','app','chip','setting','nowPlaying',
      'saved-empty','headline','wallet','story','apps','tally','phoneTop','dismiss'])
      if(this.classList.contains(k))list.push(k);
    return list;
  }
  set innerHTML(html){
    this._html=String(html);this.children=[];
    // Parse simple tag skeletons enough for hud.js/phone.js selectors.
    const stack=[this];
    const re=/<\/?([a-z0-9-]+)([^>]*)>|([^<]+)/gi;
    let m;
    while((m=re.exec(this._html))){
      if(m[3]){
        if(stack.length>1)stack.at(-1).textContent+=m[3];
        else this.textContent+=m[3];
        continue;
      }
      const raw=m[0],tag=m[1].toLowerCase(),attrs=m[2]||'';
      if(tag==='svg'||tag==='path'||tag==='circle'||tag==='line'||tag==='polyline'||tag==='polygon'||tag==='rect')continue;
      if(raw.startsWith('</')){if(stack.length>1)stack.pop();continue}
      const el=new El(tag);
      const attrRe=/([a-z0-9:-]+)(?:="([^"]*)")?/gi;
      let a;
      while((a=attrRe.exec(attrs))){
        const k=a[1],v=a[2]??'';
        if(k==='id')el.id=v;
        else if(k==='class')el.className=v;
        else if(k.startsWith('data-')){
          const dk=k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
          el.dataset[dk]=v;
        }else el.attrs.set(k,v);
      }
      stack.at(-1).append(el);
      if(!raw.endsWith('/>')&&!['br','hr','img','input','progress'].includes(tag))stack.push(el);
    }
  }
  get innerHTML(){return this._html}
  get firstChild(){return this.children[0]??null}
  get firstElementChild(){return this.children[0]??null}
  get lastElementChild(){return this.children.at(-1)??null}
  append(...nodes){
    for(const n of nodes){n.parentElement=this;this.children.push(n)}
  }
  replaceChildren(...nodes){this.children=[];this.append(...nodes)}
  setAttribute(k,v){
    this.attrs.set(k,String(v));
    if(k==='id')this.id=String(v);
    if(k==='class')this.className=String(v);
    if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=String(v);
  }
  getAttribute(k){return this.attrs.get(k)??null}
  addEventListener(type,fn){
    if(!this.listeners.has(type))this.listeners.set(type,[]);
    this.listeners.get(type).push(fn);
  }
  dispatchEvent(e){
    for(const fn of this.listeners.get(e.type)??[])fn(e);
  }
  focus(){globalThis.document.activeElement=this}
  click(){this.onclick?.()}
  getClientRects(){return this.hidden?[]:[{}]}
  getBoundingClientRect(){return {left:0,top:0,width:60,height:48}}
  scrollIntoView(){this.scrolled=true}
  scrollBy(x,y){this.scrollTop+=y}
  contains(node){
    for(let n=node;n;n=n.parentElement)if(n===this)return true;
    return false;
  }
  _matches(sel){
    sel=sel.trim();
    if(sel.includes('>')){
      const parts=sel.split('>').map(s=>s.trim());
      if(parts.length===2)return this._matches(parts[1])&&!!this.parentElement?._matches(parts[0]);
    }
    if(sel.startsWith('#'))return this.id===sel.slice(1);
    if(sel.startsWith('.'))return this.classList.contains(sel.slice(1));
    const attr=/^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i.exec(sel);
    if(attr){
      const dk=attr[1].startsWith('data-')?attr[1].slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase()):null;
      const val=dk&&Object.hasOwn(this.dataset,dk)?this.dataset[dk]:this.getAttribute(attr[1]);
      return attr[2]===undefined?val!==null:val===attr[2];
    }
    const tagAndAttr=/^([a-z0-9-]+):not\(:disabled\)$/i.exec(sel);
    if(tagAndAttr)return this.tagName===tagAndAttr[1].toUpperCase()&&!this.disabled;
    return this.tagName===sel.toUpperCase();
  }
  querySelectorAll(sel){
    const parts=sel.split(',').map(s=>s.trim()),out=[];
    const walk=node=>{
      for(const c of node.children){
        if(parts.some(p=>{
          if(p.includes(' ')){
            const [anc,desc]=p.split(/\s+/);
            return c._matches(desc)&&(()=>{for(let n=c.parentElement;n&&n!==this;n=n.parentElement)if(n._matches(anc))return true;return this._matches(anc)})();
          }
          return c._matches(p);
        }))out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel){return this.querySelectorAll(sel)[0]??null}
}

const byId=new Map();
const getEl=id=>{if(!byId.has(id))byId.set(id,new El('div',id));return byId.get(id)};
// Seed required element subtrees matching dist/index.html.
function setupDom(){
  byId.clear();
  for(const id of ['lowHealth','hurt','reticle','beacon','vitals','healthArc','staminaArc','objective','callout','stars','cash','tool',
    'water','pressure','speedo','speedArc','toolStrip','spoken','card','verdict','bulletin','alarm','options','radar','roamHud',
    'moreTools','roamTools','hit','swap','panel','friends','eyes','crew'])getEl(id);
  getEl('hurt').replaceChildren(new El('i'),new El('i'),new El('i'));
  getEl('beacon').replaceChildren(new El('i'),new El('span'));
  getEl('objective').replaceChildren(new El('i'),Object.assign(new El('div'),{}),new El('time'),new El('progress'));
  getEl('objective').children[1].replaceChildren(new El('strong'),new El('span'));
  getEl('cash').replaceChildren(new El('i'),new El('b'),new El('span'));
  getEl('tool').replaceChildren(new El('i'),new El('div'),new El('div'),new El('div'));
  getEl('tool').children[1].replaceChildren(new El('strong'),new El('span'));
  getEl('speedo').replaceChildren(new El('svg'),new El('b'),new El('small'),new El('span'));
  getEl('spoken').replaceChildren(new El('strong'),new El('p'));
  getEl('card').replaceChildren(new El('span'),new El('strong'),new El('p'));
  getEl('verdict').replaceChildren(new El('strong'),new El('p'));
  getEl('hit').replaceChildren(new El('i'));
  getEl('friends').replaceChildren(new El('b'));
  getEl('friends').children[0].textContent='2';
  getEl('panel').innerHTML='<div class="headline"><div><h2>Phone</h2></div></div>';
  getEl('crew').hidden=true;
}

const win=new El('window');
const doc={
  body:new El('body'),
  activeElement:null,
  getElementById:getEl,
  createElement:tag=>new El(tag)
};
let coarse=false;
const fakeTimers=[];
let nextTid=1;
Object.assign(globalThis,{
  window:win,document:doc,
  matchMedia:()=>({matches:coarse}),
  requestAnimationFrame:fn=>fn(),
  setTimeout:(fn,ms)=>{const id=nextTid++;fakeTimers.push({id,fn,ms});return id},
  clearTimeout:id=>{const i=fakeTimers.findIndex(t=>t.id===id);if(i>=0)fakeTimers.splice(i,1)}
});

// ---- 1. Pure helpers
{
  assert.equal(count(1234.6),'1,235');
  assert.equal(count(NaN),'0');
  assert.equal(kmh(1),29);
  assert.equal(kmh(-2),58);
  assert.equal(countdown(65.1),'1:06');
  assert.equal(countdown(0),'0:00');
  assert.equal(countdown(-4),'0:00');
  assert.equal(toolIcon({id:'hands'}),'fist');
  assert.equal(toolIcon({id:'balloon',kind:'balloon'}),'balloon');
  assert.equal(toolIcon({id:'bubbles',kind:'bubble'}),'bubbles');
  assert.equal(toolIcon({id:'cannon',kind:'stream'}),'hose');
  assert.equal(toolIcon({id:'pump',kind:'stream'}),'soaker');
  const {world,journey}=createWorld({only:[]});
  assert(isPlayer(world,world.player));
  assert(isPlayer(world,journey));
  assert(isPlayer(world,'player'));
  assert(!isPlayer(world,{id:99}));
  assert(!isPlayer(world,null));
}

// The prompt and its action travel together. Never use a stale pickup
// left behind when a briefing starts between simulation and paint.
{
  let job=null,used='';
  const w={player:{},lens:{},byId:{jobs:{offer:()=>job}}};
  const token={label:'Collect Sun Token',distance:.32,priority:-.1,use(){used='token'}};
  const j={world:w,walking:true,first:true,prompt:token.label};
  w.offer=token;
  assert.equal(roamPrompt(j,false).label,token.label);
  assert(roamPrompt(j,true).guest);
  j.first=false;
  assert.equal(roamPrompt(j,true).label,token.label);
  w.offer=null;j.prompt='Enter the auditorium';
  assert.equal(roamPrompt(j,true).label,j.prompt);
  j.prompt='';
  assert(roamPrompt(j,true).guest);
  w.offer={label:'Get in',vehicle:{}};
  j.prompt=w.offer.label;
  assert.equal(roamPrompt(j,true).label,'Get in');
  w.offer=token;j.prompt=token.label;
  w.byId.jobs.current={};
  job={label:'Next',distance:.3,use(){used='next'}};
  const next=roamPrompt(j,true);
  assert.equal(next.label,'Next');
  next.offer.use();assert.equal(used,'next');
  w.byId.jobs.current.options=[{label:'Borrow a spare'}];
  assert.equal(roamPrompt(j,true).label,'');
  delete w.byId.jobs.current.options;
  job=null;w.lens.focus={x:0,y:0,z:0};
  assert.equal(roamPrompt(j,false).label,'');
  w.lens.focus=null;
  w.byId.jobs.current.recording={name:'Sky Wheel',rolling:true,left:3};
  j.prompt='Ride the wheel';w.offer=null;
  assert.equal(roamPrompt(j,false).label,'');
  w.byId.jobs.current=null;
  assert.equal(roamPrompt(j,false).label,'Ride the wheel');
  w.player.down=1;
  assert.equal(roamPrompt(j,false).label,'');
}

// ---- 2. project()
{
  const cam=new T.PerspectiveCamera(60,16/9,.1,100);
  cam.position.set(0,1,5);cam.lookAt(0,1,0);cam.updateMatrixWorld();cam.updateProjectionMatrix();
  const mid=project(cam,0,1,0,1280,720);
  assert(mid.ahead&&mid.inside);
  assert(Math.abs(mid.x-640)<1&&Math.abs(mid.y-360)<1,'Centre target projects to centre');
  const behind=project(cam,0,1,10,1280,720);
  assert(!behind.ahead&&!behind.inside,'Behind-camera target flagged outside');
  assert.equal(behind.x,640);
  assert(behind.y>720);
  assert(Math.abs(project(cam,.01,1,10,1280,720).x-behind.x)<4,'No side flip while turning');
}

// ---- 3. readHud() and sandboxHud() lifecycle
{
  setupDom();
  const {world,journey}=createWorld({only:[]});
  world.cash=250;world.player.health=60;world.player.max=100;world.player.down=0;
  let stars=0,state='calm',heatSeen=true;
  let activeTool={id:'pistol',name:'Squirt Pistol',kind:'stream',capacity:1,level:.5,pressure:.8,water:'Plain'};
  const tools=[
    {id:'hands',name:'Bare hands',short:'Hands',kind:'none',slot:1,owned:true,capacity:0,level:null},
    {id:'pistol',name:'Squirt Pistol',short:'Pistol',kind:'stream',slot:2,owned:true,capacity:1,level:.5},
    {id:'pump',name:'Pump Blaster',short:'Pump',kind:'stream',slot:3,owned:true,capacity:1,level:.8},
    {id:'triple',name:'Triple Shot',short:'Triple',kind:'stream',slot:4,owned:true,capacity:1,level:1},
    {id:'cannon',name:'Soaker Cannon',short:'Cannon',kind:'stream',slot:5,owned:true,capacity:1,level:.4},
    {id:'balloon',name:'Balloon Launcher',short:'Balloons',kind:'balloon',slot:6,owned:true,capacity:1,level:.9},
    {id:'bubbles',name:'Bubble Blaster',short:'Bubbles',kind:'bubble',slot:7,owned:true,capacity:1,level:1}
  ];
  let job=null,game=null,chosen=null;
  world.byId.heat={get stars(){return stars},get state(){return state},get seen(){return heatSeen}};
  world.byId.soakers={get current(){return activeTool},tools,target:null};
  world.byId.brawl={stamina:40,maxStamina:100,combo:{count:3}};
  world.byId.jobs={get current(){return job},choose:i=>{chosen=i}};
  world.byId.games={get current(){return game}};
  world.byId.vehicles={current:{name:'Golf cart',speed:1.1,top:1.5}};

  const snap=readHud(world);
  assert.equal(snap.cash,250);
  assert.equal(snap.health,.6);
  assert.equal(snap.stamina,.4);
  assert.equal(snap.tool,'pistol');
  assert.equal(snap.water,.5);
  assert.equal(snap.pressure,.8);
  assert.equal(snap.combo,3);
  assert(!snap.riding);

  const tips=[],routes=[],store=new Map();
  const storage={get:k=>store.get(k)??null,set:(k,v)=>store.set(k,v)};
  const cam=new T.PerspectiveCamera(60,16/9,.1,100);
  cam.position.set(0,1,5);cam.lookAt(0,1,0);cam.updateMatrixWorld();cam.updateProjectionMatrix();
  const hud=sandboxHud({
    world:()=>world,renderer:()=>({camera:cam}),tab(){},toast(){},storage,dismiss(){},
    setWaypoint(){},setObjective:p=>routes.push(p),tip:t=>tips.push(t)
  });
  hud.start();
  // Navigation may arrive before the deferred phone has opened.
  assert.equal(hud.back(),false);
  assert.equal(hud.move('arrowdown'),false);
  hud.focus();
  hud.status(journey);
  assert.equal(getEl('healthArc').style.getPropertyValue('--level'),'60');
  assert.equal(getEl('staminaArc').style.getPropertyValue('--level'),'40');
  assert.equal(getEl('cash').children[1].textContent,'250');
  assert(!getEl('cash').classList.contains('on'),'A visit alone does not change the wallet');
  assert(!getEl('vitals').classList.contains('rested'),'Health or stamina is missing');
  assert.match(getEl('vitals').getAttribute('aria-label'),/Stamina 40/);
  getEl('moreTools').click();
  assert(getEl('roamHud').classList.contains('more'));
  world.lens.focus={x:1,y:1,z:2};
  hud.status(journey);
  assert(document.body.classList.contains('talking'));
  assert.equal(getEl('moreTools').getAttribute('aria-expanded'),'false','Jump stays available through a briefing');
  world.lens.focus=null;
  world.player.health=100;world.byId.brawl.stamina=100;
  hud.status(journey);
  assert(!document.body.classList.contains('talking'));
  assert(getEl('vitals').classList.contains('rested'));
  assert.equal(getEl('tool').querySelector('strong').textContent,'Squirt Pistol');
  assert(getEl('tool').classList.contains('wet'));
  assert.equal(getEl('water').style.getPropertyValue('--level'),'50');

  world.byId.heat.awareness={state:'searching',suspicion:.52,disguised:12,area:{x:journey.x,z:journey.z,r:2},exits:[{label:'North',x:0,z:1}]};
  world.byId.island={power:'backup',venues:[{id:'grove',name:'Grove',control:'free'}]};
  hud.status(journey);
  const warning=getEl('awareness').textContent;
  for(const term of ['Leave the circle','0:12','North','Backup power'])assert(warning.includes(term),term);
  assert.doesNotMatch(warning,/suspicion|radius|%/i);
  assert.match(getEl('awareness').getAttribute('aria-label'),/16 m.*52 percent/);
  world.byId.heat.awareness.state='chase';hud.status(journey);
  assert.match(getEl('awareness').textContent,/Lose them/);
  world.byId.heat.awareness.state='noticed';hud.status(journey);
  assert.match(getEl('awareness').textContent,/Watching you/);
  world.emit('venue',{id:'grove',control:'free'});
  assert.equal(getEl('callout').children[0].textContent,'Grove');
  delete world.byId.heat.awareness;
  delete world.byId.island;
  hud.status(journey);
  assert(getEl('awareness').hidden);

  const arrival={x:journey.x+.4,z:journey.z,name:'One Two, One Two',person:'Dre'};
  hud.status(journey,arrival);
  assert.equal(getEl('objective').querySelector('span').textContent,'Meet Dre at the gate');
  assert.equal(routes.at(-1).name,arrival.name);
  assert.equal(world.byId.jobs.current,null,'A suggestion never starts a job');
  hud.status(journey);
  assert(getEl('objective').hidden);
  assert.equal(routes.at(-1),null);

  // Cash earned/spent event
  world.emit('cash',{amount:75,reason:'Job'});
  world.cash+=75;
  assert.equal(getEl('cash').children[2].textContent,'+75');
  assert(getEl('cash').classList.contains('on'));
  assert(getEl('cash').children[2].classList.contains('plus')&&getEl('cash').children[2].classList.contains('pop'));
  assert.equal(hud.stats.earned,75);
  world.emit('cash',{amount:-20,reason:'Fine'});
  assert.equal(getEl('cash').children[2].textContent,'+55');
  assert.equal(hud.stats.spent,20);

  // Heat stars & searching blink
  stars=3;state='wanted';heatSeen=true;
  world.emit('heat',{stars:3,previous:0});
  hud.status(journey);
  assert.equal(getEl('stars').dataset.hunt,'chase');
  assert.equal(getEl('stars').children.filter(c=>c.classList.contains('lit')).length,3);
  assert.equal(getEl('stars').children.filter(c=>c.classList.contains('new')).length,3);
  state='searching';heatSeen=false;
  hud.status(journey);
  assert.equal(getEl('stars').dataset.hunt,'search');
  assert.equal(getEl('stars').querySelector('small').textContent,'Searching');
  stars=0;state='calm';
  world.emit('heat',{stars:0,previous:3});
  hud.status(journey);
  assert.equal(getEl('stars').dataset.hunt,'');

  // Tool strip renders all 7 tools including slot 7 keycap
  activeTool={id:'bubbles',name:'Bubble Blaster',kind:'bubble',capacity:1,level:.1,pressure:null,water:'Fizz'};
  world.emit('tool',{id:'bubbles',name:'Bubble Blaster'});
  hud.status(journey);
  assert.equal(getEl('toolStrip').children.length,7,'All 7 tools shown in strip');
  assert(getEl('toolStrip').innerHTML.includes('data-slot="7" aria-pressed="true"'),'Slot 7 highlighted immediately');
  assert(getEl('toolStrip').innerHTML.includes('<kbd>7</kbd>'),'Slot 7 shows keycap 7');
  assert(getEl('tool').classList.contains('low'),'Low water flagged');

  // Vehicle speedo
  journey.mode='ride';
  hud.status(journey);
  assert(!getEl('speedo').hidden,'Speedo visible while riding');
  assert.equal(getEl('speedo').querySelector('b').textContent,String(kmh(1.1)));
  assert.equal(getEl('speedo').querySelector('span').textContent,'Golf cart');
  assert(hud.stats.topSpeed>=kmh(1.1));
  journey.mode='walk';
  hud.status(journey);
  assert(getEl('speedo').hidden,'Speedo hidden on foot');

  // Job lifecycle + options + target beacon + route
  job={id:'deliver',title:'Beach Run',objective:'Drop the drinks',state:'started',timer:9.5,progress:1,total:3,
    target:{x:0,y:1,z:0},options:[{label:'Sure'},{label:'Later'}]};
  world.emit('job',{id:'deliver',state:'started',title:'Beach Run',objective:'Drop the drinks'});
  hud.status(journey);
  assert(!getEl('objective').hidden);
  assert(!getEl('card').classList.contains('on'),'No second title over the briefing');
  assert.equal(getEl('objective').dataset.mood,'gold');
  assert(getEl('objective').classList.contains('late'),'Timer <= 10s flagged late');
  assert(getEl('objective').querySelector('time').textContent.includes('0:10'));
  assert(!getEl('options').hidden);
  assert.equal(getEl('options').children.length,2);
  assert(hud.choose(1)&&chosen===1,'Choosing option forwards to jobs.choose');
  assert(!hud.choose(5),'Out-of-range choice returns false');
  assert(routes.at(-1)?.name==='Beach Run','Objective route pushed');
  job.target={x:0,y:1,z:.09,sea:true};
  hud.status(journey);
  assert(routes.at(-1).sea,'A nearby water goal changes the route');
  job.target.z=.16;job.objective='Catch the next buoy';
  hud.status(journey);
  assert.equal(routes.at(-1).z,.16,'Steps with nearby destinations update immediately');
  job.target={x:journey.x+.18,z:journey.z};
  hud.status(journey);
  assert(getEl('beacon').classList.contains('on'),'The marker stays up until a crystal is in pickup range');
  getEl('roamHud').clientWidth=getEl('roamHud').clientHeight=0;
  hud.status(journey);
  assert(!getEl('beacon').classList.contains('on'),'Wait for the layout of the restored game');
  getEl('roamHud').clientWidth=390;getEl('roamHud').clientHeight=844;
  hud.status(journey);
  assert(getEl('beacon').classList.contains('on'));
  assert.match(getEl('beacon').style.transform,/^translate\(\d+\.\dpx,\d+\.\dpx\)$/);
  job.target.x=journey.x+.09;
  hud.status(journey);
  assert(!getEl('beacon').classList.contains('on'));
  // A quiet recording is timed by the objective, without a late alarm.
  const delivery=job,objective=getEl('objective');
  job={id:'finale',title:'Last call',objective:'Signal · lit D · want AC',
    circuit:{text:'Signal',letters:'ABCD',lit:'D',goal:'AC'}};
  hud.status(journey);
  const board=getEl('switchboard');
  const ons=()=>board.children.map(row=>row.children.filter(lamp=>lamp.classList.contains('lit')).map(lamp=>lamp.textContent).join(''));
  assert(!board.hidden);
  assert.deepEqual(ons(),['D','AC']);
  assert.equal(getEl('objective').querySelector('span').textContent,'Signal');
  job.target={x:journey.x+.34,z:journey.z};
  world.offer={switchPost:{...job.target}};
  hud.status(journey);
  assert(!getEl('beacon').classList.contains('on'),'Let the post in reach take over from the arrow');
  job.target.x-=1;
  hud.status(journey);
  assert(getEl('beacon').classList.contains('on'),'Keep pointing to the next post after the flip');
  world.offer=null;
  job.circuit.lit='AC';world.emit('switch',{x:journey.x,z:journey.z});
  assert.deepEqual(ons(),['AC','AC']);
  assert(board.getAttribute('aria-label').includes('Circuit complete'),'Final flip is announced before the next draw');
  job=null;hud.status(journey);
  assert(board.hidden&&!board.children.length);

  job={id:'street2',title:'The Long Echo',objective:'Record the west waterfall',progress:.4,total:1,
    target:{x:journey.x+.16,z:journey.z},recording:{name:'west waterfall',rolling:true,left:5}};
  hud.status(journey);
  assert.equal(objective.querySelector('span').textContent,'Recording · west waterfall');
  assert(!getEl('beacon').classList.contains('on'),'The player is already inside the recording circle');
  assert.equal(objective.querySelector('time').textContent,'5 s');
  assert.equal(objective.querySelector('progress').value,.4);
  assert.equal(objective.dataset.mood,'mint');
  assert(!objective.classList.contains('late'));
  job.recording.rolling=false;
  hud.status(journey);
  assert.equal(objective.querySelector('span').textContent,'Hold still · west waterfall');
  assert.equal(objective.dataset.mood,'gold');
  job.recording.rolling=true;job.recording.left=0;
  hud.status(journey);
  assert.equal(objective.querySelector('span').textContent,'Recorded · west waterfall');
  assert(objective.querySelector('time').hidden);
  job.recording=null;
  hud.status(journey);
  assert.equal(objective.querySelector('span').textContent,job.objective);
  assert(getEl('beacon').classList.contains('on'));
  job=delivery;
  world.byId.jobs.active={data:{do:'talk'},talk:{active:true,line:{}}};
  world.emit('say',{name:'Noi',text:'Bowls empty?',seconds:3});
  assert(!fakeTimers.some(t=>t.ms===3000),'The game clock owns the subtitle');
  hud.status(journey);
  assert(getEl('roamHud').classList.contains('briefing'));
  world.byId.jobs.active=null;
  hud.status(journey);
  assert(!getEl('spoken').classList.contains('on'));
  world.emit('say',{name:'Noi',text:'Bowls empty?',seconds:3});
  world.emit('say',{name:'CJ',text:'They licked them.',seconds:3});
  assert.equal(getEl('spoken').children[1].textContent,'They licked them.','Next replaces the previous line');
  job={...job,state:'failed',reason:'Out of time'};
  world.emit('job',{id:'deliver',state:'failed',title:'Beach Run',reason:'Out of time'});
  hud.status(journey);
  assert(!getEl('spoken').classList.contains('on'),'No stale caption behind the result');
  assert.equal(getEl('objective').dataset.mood,'coral');
  assert.match(getEl('objective').querySelector('strong').textContent,/failed/);
  assert(!getEl('card').classList.contains('on'),'Failure has one home');
  assert(getEl('objective').querySelector('span').textContent.includes('Out of time'));
  // Start a retry, then finish between two renders. No new status
  // call should be necessary to get rid of the old action or route.
  job={...delivery,target:{x:journey.x+1,z:journey.z}};
  hud.status(journey);
  getEl('interact').hidden=false;
  assert(getEl('beacon').classList.contains('on'));
  job=null;
  world.emit('job',{id:'deliver',state:'done',title:'Beach Run',reward:120});
  assert(getEl('objective').hidden&&getEl('options').hidden,'A result clears the previous step immediately');
  assert(getEl('interact').hidden&&!getEl('beacon').classList.contains('on'));
  assert.equal(routes.at(-1),null);
  assert(!hud.choose(0),'A hidden choice is no longer active');
  assert.equal(hud.stats.jobs,1);
  assert.equal(getEl('card').children[1].textContent,'Beach Run');
  assert.equal(getEl('card').children[2].textContent,'+120');

  const incident={id:'ferry',title:'Diverted ferry',objective:'Find the passenger',x:1,z:3};
  world.byId.incidents={active:incident};
  hud.status(journey);
  assert.equal(getEl('objective').dataset.mood,'mint');
  assert.equal(getEl('objective').querySelector('span').textContent,incident.objective);
  job={id:'sound5',contract:true,title:'Pirate radio',objective:'Cut the feed'};
  world.byId.jobs.running=true;
  hud.status(journey);
  assert.match(getEl('objective').querySelector('strong').textContent,/Contract · Pirate radio/);
  world.emit('incident',{...incident,state:'gone'});
  assert.notEqual(getEl('callout').children[0].textContent,'Incident over');
  world.emit('payout',{job:'sound5',amount:31,first:false});
  world.emit('job',{...job,state:'done',reward:120});
  assert.equal(getEl('card').children[0].textContent,'Contract complete');
  assert.equal(getEl('card').children[2].textContent,'+31');
  job=null;world.byId.jobs.running=false;world.byId.incidents.active=null;
  world.emit('incident',{...incident,state:'done',reward:43});
  assert.equal(getEl('card').children[2].textContent,'+43 coins');

  // Game lifecycle
  game={id:'slalom',title:'Bay Slalom',objective:'Hit the buoys',timer:30,score:450};
  world.emit('game',{id:'slalom',state:'start',title:'Bay Slalom'});
  hud.status(journey);
  assert.equal(getEl('objective').dataset.mood,'violet');
  game={...game,timer:4.8,elapsed:true};
  hud.status(journey);
  assert(!getEl('objective').classList.contains('late'),'Elapsed race times do not warn');
  assert(getEl('objective').querySelector('time').textContent.includes('0:04'));
  game={id:'hoops',title:'Hoops',meter:.85,timer:21,score:0,objective:'Shoot in the gold zone'};
  world.emit('game',{id:'hoops',state:'started',title:'Hoops'});
  hud.status(journey);
  assert(!getEl('card').classList.contains('on'),'The start card leaves the target clear');
  assert.equal(getEl('objective').dataset.timing,'hoops');
  assert.equal(getEl('objective').querySelector('time').textContent,'0:21\n0 pts');
  game.score=1;hud.status(journey);
  assert.equal(getEl('objective').querySelector('time').textContent,'0:21\n1 pt');
  assert.equal(getEl('objective').querySelector('progress').value,.85);
  for(const [id,label] of Object.entries({hoops:'Shoot a basket',cans:'Throw a ball',bell:'Swing the mallet',
    ducks:'Splash a target',danceoff:'Follow the arrows'})){
    game={...game,id,meter:['ducks','danceoff'].includes(id)?null:.97};
    hud.status(journey);
    assert.equal(getEl('hit').getAttribute('aria-label'),label);
    assert.equal(getEl('roamHud').dataset.stall,id);
    assert.equal(getEl('roamHud').classList.contains('wet'),id==='ducks');
  }
  game={...game,id:'ducks'};
  const level=activeTool.level;
  activeTool.level=0;hud.status(journey);
  assert(!getEl('roamHud').classList.contains('wet'),'Hide empty tanks during a gallery loan');
  activeTool.level=level;
  game={...game,id:'bell',meter:.5};
  hud.status(journey);
  game=null;
  hud.status(journey);
  assert.equal(getEl('objective').dataset.timing,undefined);
  assert.equal(getEl('roamHud').dataset.stall,undefined);
  assert.equal(getEl('hit').getAttribute('aria-label'),'Spray or throw');
  assert(getEl('roamHud').classList.contains('wet'));
  world.emit('game',{id:'slalom',state:'done',title:'Bay Slalom',score:900,best:900,medal:'gold',reward:80});
  assert.equal(hud.stats.games,1);
  assert.equal(getEl('card').children[0].textContent,'New personal best');
  assert(getEl('card').children[2].textContent.includes('Gold medal'));
  game=null;

  const finish={id:'bell',state:'finished',title:'Ring The Bell',score:98,best:98,improved:false,medal:'gold',reward:0};
  const stand=world.byId.games.stalls={busy:true};
  world.emit('game',{id:'bell',state:'started',title:finish.title});
  world.emit('game',finish);
  hud.status(journey);
  assert(!getEl('card').classList.contains('on'),'Keep the clapper visible during the final hit');
  stand.busy=false;hud.status(journey);
  assert(getEl('card').classList.contains('on'));
  assert(getEl('card').classList.contains('score'),'Reserve room above the replay button');
  assert.equal(getEl('card').children[0].textContent,'Final score');
  assert(getEl('card').children[2].textContent.includes('Prize refills soon'));
  stand.busy=true;world.emit('game',finish);
  world.emit('game',{id:'cans',state:'started',title:'Knock Em Down'});
  stand.busy=false;hud.status(journey);
  assert(!getEl('card').classList.contains('on'),'An immediate replay cancels the old card');

  // Combat, verdict, stunt, collect, say
  world.emit('hit',{by:world.player,target:{},power:1});
  world.emit('hit',{by:world.player,target:{},power:1});
  world.emit('hit',{by:world.player,target:{},power:1});
  assert.equal(hud.stats.punches,3);
  assert(getEl('callout').children[0].textContent.includes('3 hits'));
  world.emit('knockout',{by:world.player,target:{}});
  assert.equal(hud.stats.knockouts,1);
  world.emit('stunt',{air:1.4,spin:Math.PI*2,score:300});
  assert.equal(hud.stats.stunts,1);
  assert(getEl('callout').children[1].textContent.includes('360°'));
  world.emit('collect',{kind:'mural',count:3,total:8});
  assert(getEl('callout').children[0].textContent.includes('3 / 8'));
  world.emit('say',{who:'Security',text:'Easy there!',radio:true,seconds:2});
  assert(getEl('spoken').classList.contains('on')&&getEl('spoken').classList.contains('radio'));
  assert.equal(getEl('spoken').children[0].textContent,'Security');
  // A fight on the path uses the targeted opponent, even in a crowd.
  const body={},fighters=[{x:journey.x,z:journey.z,name:'A',health:80,max:100},
    {name:'B',body,health:25,max:50}];
  Object.assign(world.byId.brawl,{fighting:true,opponents:fighters,target:body});
  activeTool=tools[0];world.byId.soakers.tools=[activeTool];
  hud.status(journey);
  assert(getEl('roamHud').classList.contains('single'));
  assert.equal(getEl('opponent').textContent,'B');
  assert.equal(getEl('opponent').style.getPropertyValue('--life'),'50%');
  assert.match(tips.at(-1),/Punch.*Block/);
  const before=tips.length;
  hud.status(journey);
  assert.equal(tips.length,before,'The first fight hint appears once');
  world.byId.brawl.fighting=false;
  hud.status(journey);
  assert(getEl('opponent').hidden);

  world.emit('down',{cause:'fight'});
  assert(getEl('verdict').classList.contains('on'));
  world.emit('recovered',{});
  assert(!getEl('verdict').classList.contains('on'));
  world.emit('busted',{fine:40});
  assert(getEl('verdict').classList.contains('on')&&getEl('verdict').children[1].textContent.includes('40'));

  // Cleanup on end()
  hud.end();
  assert(getEl('objective').hidden&&getEl('speedo').hidden&&getEl('options').hidden);
  assert(!getEl('card').classList.contains('on')&&!getEl('spoken').classList.contains('on'));
  assert.equal(routes.at(-1),null,'Objective route cleared on end()');
}

// ---- 4. Phone UI pages & spatial navigation
{
  setupDom();
  const {world}=createWorld({only:[]});
  world.cash=180;
  let startedJob=null,bought=null,pinned=null,dismissed=0;
  world.byId.jobs={
    list:()=>[{id:'j1',title:'Poster Run',detail:'Put up flyers',reward:100,x:1,z:2},
      {id:'sound5',title:'Dead Air',contract:true,reward:30,done:true,x:2,z:3}],
    current:null,completion:()=>.25,
    start:id=>{startedJob=id;return true}
  };
  world.byId.games={
    list:()=>[{id:'g1',title:'Pier Sprint',detail:'Beat the clock',best:42,unit:'sec',reward:60,x:2,z:3}],
    collection:()=>[{id:'mural',title:'Murals',count:2,total:5}]
  };
  world.byId.soakers={
    shop:()=>[{id:'foam',name:'Foam Party',price:22,owned:false}],
    buy:id=>{bought=id;return true}
  };
  const phone=phoneUI({
    world:()=>world,tab(){},dismiss:()=>dismissed++,toast(){},
    pin:p=>{pinned=p},stats:{earned:100,spent:20,jobs:1,games:1,soaked:4,knockouts:0,evaded:0,busted:0,drives:1,topSpeed:35,air:0,stunts:0,crashes:0},
    relearn(){}
  });
  phone.open(getEl('panel'));
  assert(getEl('panel').querySelector('.story')!==null,'Home shows island story progress');
  assert(getEl('panel').querySelector('[data-app="Shop"]')!==null,'Shop app shown when a shop exists');
  // Open jobs page and start a job
  getEl('panel').querySelector('[data-app="Jobs"]').click();
  assert(getEl('panel').getAttribute('aria-label')==='Phone, Jobs');
  getEl('panel').querySelector('.chip').click();
  assert.equal(document.activeElement.textContent,'Optional contracts');
  assert(document.activeElement.scrolled);
  assert(getEl('panel').querySelectorAll('em').some(el=>el.textContent.includes('Contract · 30 coins')));
  const startBtn=getEl('panel').querySelectorAll('button').find(b=>b.textContent==='Start');
  assert(startBtn,'Job start button present');
  startBtn.click();
  assert.equal(startedJob,'j1');
  assert.equal(dismissed,1);
  // Open games page and verify collection renders
  phone.open(getEl('panel'));
  getEl('panel').querySelector('[data-app="Games"]').click();
  assert(getEl('panel').querySelectorAll('b').some(b=>b.textContent==='Pier Sprint'));
  assert(getEl('panel').querySelectorAll('b').some(b=>b.textContent==='Murals'));
  // Back button returns home, then back() returns false
  assert(phone.back());
  assert(document.activeElement.scrolled,'Focus must follow the returning app into view');
  assert(!phone.back());
  // Shop purchase
  getEl('panel').querySelector('[data-app="Shop"]').click();
  const buyBtn=getEl('panel').querySelectorAll('button').find(b=>b.textContent==='Buy');
  assert(buyBtn);
  buyBtn.click();
  assert.equal(bought,'foam');
  // Pin helper via job row
  phone.back();
  getEl('panel').querySelector('[data-app="Jobs"]').click();
  const pinBtn=getEl('panel').querySelectorAll('button').find(b=>b.textContent==='Pin');
  pinBtn.click();
  assert.equal(pinned?.name,'Poster Run');
  // Stats page includes custom values
  phone.back();
  getEl('panel').querySelector('[data-app="Stats"]').click();
  assert(getEl('panel').querySelectorAll('dd').some(d=>d.textContent==='35 km/h'));
  // Spatial navigation helper
  const boxes=[{x:0,y:0,h:40},{x:100,y:0,h:40},{x:0,y:80,h:40}];
  assert.equal(neighbour(boxes[0],boxes.slice(1),'arrowright'),0);
  assert.equal(neighbour(boxes[0],boxes.slice(1),'arrowdown'),1);
}

console.log('HUD and phone passed.');
