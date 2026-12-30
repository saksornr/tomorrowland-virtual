import assert from 'node:assert/strict';
import {validate,remap,changeStory,prefs,inputKey,padIndex,hint} from '../../dist/settings.js';

const defaults=validate();
assert.equal(defaults.hud,'simple');
assert.equal(defaults.contrast,false);
assert.equal(validate({hud:'full'}).hud,'full');
assert.equal(validate({contrast:true}).contrast,true);
assert.equal(validate({hud:'huge'}).hud,'simple');
assert.deepEqual(validate({scale:2,fps:'60',subtitles:0,text:100,voices:NaN,music:2,block:'toggle',1:{f:'escape'}}),defaults);
const custom=validate({scale:.5,fps:30,subtitles:false,music:0,ambience:.25,aim:true});
for(const text of [1.25,1.5,2])assert.equal(validate({text}).text,text);
assert.deepEqual(validate(custom),custom);
assert.equal(custom.music,0);
assert.equal(custom.subtitles,false);
for(const [device,key,value,other,blocked] of [[1,'f','k','k','escape'],[2,'f',8,'k',1]]){
  const map=custom[device];
  assert.equal(remap(map,device,key,blocked),'reserved');
  assert.equal(remap(map,device,key,value),other);
  assert.deepEqual(map,defaults[device]);
  assert.equal(remap(map,device,key,value,true),null);
  assert.equal(map[other],defaults[device][key]);
  assert.deepEqual(validate(custom)[device],map);
  const broken={...map,k:value};
  assert.deepEqual(validate({[device]:broken})[device],defaults[device]);
}
Object.assign(prefs,custom);
assert.equal(inputKey({code:'KeyF'},'f'),'k');
assert.equal(padIndex(7),8);
assert.equal(hint('{k} opens the phone'),'F opens the phone');
assert.equal(hint('{k} opens the phone',true),'RT opens the phone');
Object.assign(prefs,validate());
assert.equal(padIndex(7),7);

const data={sandbox:{cash:80},album:[1],player:custom,plans:[5],friends:['a']};
const storage={get:k=>data[k],set(k,v){data[k]=v;return true}};
const world={enabled:true,storage,snapshot(){return {cash:99,jobs:{done:['one']}}},save(){this.storage?.set('sandbox',this.snapshot())}};
assert(!changeStory(storage,world,true));
assert(changeStory(storage,world,false));
world.save();
assert.equal(data.sandbox,null);
assert.equal(data.storyBackup.cash,99);
data.sandbox={cash:5};
assert(changeStory(storage,null,true));
assert.deepEqual(data.sandbox,{cash:99,jobs:{done:['one']}});
assert.equal(data.storyBackup.cash,5,'Restoring a backup should itself be reversible');
assert.deepEqual([data.album,data.player,data.plans,data.friends],[[1],custom,[5],['a']]);
assert(!changeStory({...storage,set:()=>false},null,false));
assert.equal(data.sandbox.cash,99);
console.log('Player preferences, swaps and story recovery passed.');

import {firstSteps,nextStory,browserStorage} from '../../dist/settings.js';
import {story,contracts} from '../../dist/missions.js';
// Fail the second write, after the replacement backup has succeeded.
// The player must still have both of the original stories.
for(const old of [null,'{"cash":11}']){
  const db=new Map([['tmr.sandbox','{"cash":40}']]);
  if(old)db.set('tmr.storyBackup',old);
  const before=new Map(db),warnings=[];
  const api=browserStorage(()=>({getItem:k=>db.get(k)??null,removeItem:k=>db.delete(k),
    setItem(k,v){if(k==='tmr.sandbox')throw Error('full');db.set(k,v)}}),msg=>warnings.push(msg));
  assert(!changeStory(api,null,false));
  assert.deepEqual(db,before);
  assert.equal(warnings.length,1);
}
// If even a temporary tab cannot save, a WebGPU to WebGL switch still
// needs its latest live checkpoint. Never activate a failed file import.
for(const blocked of [false,true]){
  let full=true;
  const db=new Map(),api=browserStorage(()=>({
    getItem(k){if(blocked)throw Error('blocked');return db.get(k)??null},
    setItem(k,v){if(full)throw Error('full');db.set(k,v)}
  }),()=>{});
  api.get('sandbox');
  assert(!api.saveStory({cash:37}));
  assert.match(api.storyWarning,/Download/);
  assert(!api.replaceStory(null,{cash:999}));
  assert.deepEqual(api.get('sandbox'),{cash:37});
  full=false;
  assert.equal(api.saveStory({cash:43}),!blocked);
  assert.deepEqual(api.get('sandbox'),{cash:43});
  if(!blocked)assert.equal(api.storyWarning,'');
}
for(const bad of [[],false,7,{}, {unknown:true},{cash:-2},{cash:1,jobs:{done:'bad'}},{cash:3,soakers:[]}]){
  const raw=JSON.stringify(bad),db=new Map([['tmr.sandbox',raw]]);
  const api=browserStorage(()=>({getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)}),()=>{});
  assert.equal(api.get('sandbox'),null);
  assert(api.set('sandbox',{cash:11}));
  assert.equal(db.get('tmr.damagedStory'),raw);
}
{
  const legacy={jobs:{done:['sound1']}};
  const db=new Map([['tmr.sandbox',JSON.stringify(legacy)]]);
  const api=browserStorage(()=>({getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)}),()=>{});
  assert(changeStory(api,null,false));
  assert.deepEqual(api.get('storyBackup'),{...legacy,cash:250});
  assert(changeStory(api,null,true));
  assert.deepEqual(api.get('sandbox'),{...legacy,cash:250});
}
assert.equal(nextStory(story).job.id,'sound1');
assert.equal(nextStory(story).talk,'cj');
assert.equal(nextStory(story,{done:['sound1']}).job.id,'style1');
assert.equal(nextStory(story,{done:['style1','sound1']}).job.id,'street1');
assert.equal(nextStory(story,{done:['sound1'],checkpoint:{job:'sound2',id:'plan'}}).objective,'Choose a way to recover the drum');
assert.equal(nextStory(story,{done:story.map(s=>s.id)}).job,undefined);
const catalogue=[...story,...contracts],done=story.map(s=>s.id);
assert.equal(nextStory(catalogue,{done}).job,undefined);
const checkpoint={job:'sound5',id:'frequency'};
assert.equal(nextStory(catalogue,{done,checkpoint}).job.id,'sound5');
assert.equal(nextStory(catalogue,{done:[...done,'sound5'],checkpoint}).objective,'Who gets the frequency?');
const returning=firstSteps({get:key=>key==='sandbox'?{cash:0}:null});
assert.equal(returning.message(false,false),'');
assert(!returning.arrival());
const tips=firstSteps(storage);
assert.match(tips.message(false,false),/W A S D/);
assert.match(tips.message(true,false),/Left stick/);
assert.match(tips.message(false,true),/left stick/);
tips.used('move');
assert.match(firstSteps(storage).message(true,false),/Right stick/);
const idle=firstSteps(storage);
assert.match(idle.message(false,true,false,false,0),/Drag/);
assert.match(idle.message(false,true,false,false,10000),/phone/);
assert.equal(idle.message(false,true,false,false,20000),'');
tips.used('look');
Object.assign(prefs,custom);
assert.equal(tips.message(true,false,false,true),'');
assert.match(tips.message(false,false),/^F /);
Object.assign(prefs,validate());
assert.equal(tips.message(false,false,true),'');
assert.equal(tips.message(false,true,true),'');
const fresh={get:k=>data[k],set:storage.set};
assert(!firstSteps(fresh).arrival(),'An existing story never gets an introductory pin');
assert(changeStory(fresh,null,false));
const intro=firstSteps(fresh);
assert(intro.arrival());
assert(!intro.arrival());
assert(!firstSteps(fresh).arrival(),'One visit even if the player never moves');
tips.used('phone');tips.used('use');
assert.equal(firstSteps(storage).message(false,false,true),'');
assert(changeStory(storage,null,false));
assert.match(firstSteps(storage).message(false,false),/Move/);
for(const failure of ['quota','blocked','clear']){
  const store=new Map([['tmr.sandbox','{"cash":50}']]),warnings=[];
  let blocked=failure==='blocked';
  const api=browserStorage(()=>({
    getItem(k){if(blocked)throw Error();return store.get(k)??null},
    setItem(k,v){if(failure==='quota')throw Error();store.set(k,v)}
  }),m=>warnings.push(m));
  api.get('sandbox');blocked=false;
  if(failure==='clear'){
    store.clear();
    assert.deepEqual(api.get('sandbox'),{cash:50});
    assert(api.set('sandbox',{cash:51}));
  }else{
    assert.equal(api.set('sandbox',{cash:1}),false);
    assert.equal(api.set('sandbox',{cash:2}),false);
    assert.equal(store.get('tmr.sandbox'),'{"cash":50}');
  }
  assert.equal(warnings.length,1);
}
{
  // A damaged save must not block saving or a new game for good.
  const store=new Map([['tmr.sandbox','{"cash":5']]),warnings=[];
  const api=browserStorage(()=>({getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}),m=>warnings.push(m));
  assert.equal(api.get('sandbox'),null);
  assert.match(warnings[0],/damaged/);
  assert(changeStory(api,{enabled:true,save(){},saved:{cash:250}}));
  assert(api.set('sandbox',{cash:7}));
  assert.deepEqual(api.get('sandbox'),{cash:7});
  assert.equal(store.get('tmr.damagedStory'),'{"cash":5');
  assert.equal(warnings.length,1);
}

// The storage event can arrive before or after an autosave. A page restored
// from the back/forward cache may miss that event altogether.
for(const event of [false,true])for(const initial of [null,'{"cash":50}'])for(const next of [null,{cash:30}]){
  const db=new Map([['tmr.sandbox',initial],['tmr.storyBackup','{"cash":99}']]);
  const access=()=>({getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)});
  const warnings=[];
  const first=browserStorage(access,()=>{}),other=browserStorage(access,m=>warnings.push(m));
  first.get('sandbox');other.get('sandbox');
  assert(first.set('sandbox',next));
  if(event)other.get('sandbox');
  assert.equal(other.set('sandbox',{cash:80}),false,'Another tab saved first');
  assert.equal(other.set('sandbox-before-ending',{cash:80}),false);
  assert.equal(changeStory(other,null,false),false);
  assert.equal(changeStory(other,null,true),false);
  assert.equal(db.get('tmr.sandbox'),JSON.stringify(next));
  assert.equal(db.get('tmr.storyBackup'),'{"cash":99}');
  assert.equal(warnings.length,1);
  assert.match(warnings[0],/another tab/i);
  const fresh=browserStorage(access,()=>{});
  assert.deepEqual(fresh.get('sandbox'),next);
  assert(fresh.set('sandbox',{cash:40}));
}

// OS audio interruptions can leave an active transport on a stopped clock.
import {Radio} from '../../dist/radio.js';
{
  const radio=new Radio();
  let attempts=0;
  radio.context={state:'suspended',async resume(){attempts++}};
  radio.unlock();
  assert.equal(attempts,0);
  radio._playing=true;
  for(const state of ['running','interrupted','suspended']){
    radio.context.state=state;radio.unlock();
  }
  assert.equal(attempts,2);
}

// Clearing data and exhausting quota can both happen in one session.
{
  const data=new Map([['tmr.sandbox','{"cash":5}']]),warnings=[];
  let full=false;
  const api=browserStorage(()=>({
    getItem:k=>data.get(k)??null,
    setItem(k,v){if(full)throw Error('full');data.set(k,v)}
  }),m=>warnings.push(m));
  api.get('sandbox');data.clear();
  assert(api.set('sandbox',{cash:6}));
  assert.match(warnings[0],/cleared/);
  full=true;
  assert.equal(api.set('sandbox',{cash:7}),false);
  assert.equal(api.set('sandbox',{cash:8}),false);
  assert.equal(warnings.length,2,'A previous warning hid a failed save');
  assert.match(warnings[1],/Free up/);
  assert.equal(data.get('tmr.sandbox'),'{"cash":6}');
}

import {graphicsPrefs,performanceText} from '../../dist/settings.js';
import {cleanGraphics,presetIds,resolveGraphics,softwareGL} from '../../dist/graphics.js';
for(const [label,driver,expected] of [
  ['llvmpipe, or similar',undefined,true],['Apple M2',undefined,false],
  ['Generic Renderer',undefined,false],['Mesa softpipe',undefined,true],
  ['WebKit WebGL','ANGLE (Google, Vulkan SwiftShader)',true],
  ['WebKit WebGL','ANGLE (Intel)',false],['WebKit WebGL',null,false]
]){
  assert.equal(softwareGL({RENDERER:1,getParameter:key=>key===1?label:driver,getExtension:name=>{
    assert.equal(name,'WEBGL_debug_renderer_info');
    assert.notEqual(driver,undefined,'The standard renderer name was sufficient');
    return driver&&{UNMASKED_RENDERER_WEBGL:2};
  }}),expected);
}
for(const scale of [1,.85,.75,.5])for(const fps of [0,30,60,120]){
  assert.equal(validate({fps}).fps,fps);
  assert.equal(validate({scale}).scale,scale);
}
assert.equal(validate({fps:'120'}).fps,0);
assert.equal(validate().performance,false);
assert.equal(validate({performance:'true'}).performance,false);
assert.equal(validate({performance:true}).performance,true);
for(const quality of presetIds){
  const legacy=graphicsPrefs({get:k=>k==='quality'?quality:null});
  assert.deepEqual(legacy,{quality,graphics:{}});
  if(['0','1','2'].includes(quality))assert.equal(resolveGraphics(quality).tier,Number(quality));
}
assert.deepEqual(graphicsPrefs({get:k=>k==='quality'?'constructor':{tier:1,shadows:'2',crowd:0,focus:false,blur:1}}),
  {quality:'auto',graphics:{crowd:0,focus:false}});
assert.deepEqual(cleanGraphics({dynamic:true,blur:false,effects:3,detail:-1,reflections:1.2}),{dynamic:true,blur:false});
assert.equal(resolveGraphics('balanced',{shadows:2}).shadows,2);
assert.equal(resolveGraphics('balanced').shadows,0);
assert.equal(resolveGraphics('auto').dynamic,true);
const sample={fps:59.9,frameMs:16.66,width:640,height:360,outputWidth:1280,outputHeight:720,renderer:'webgpu',auto:true,preset:'1'};
assert.match(performanceText({...sample,paused:true},{graphics:{},tracing:true}),/^Paused +640×360/);
assert.match(performanceText({...sample,idle:true},{graphics:{},tracing:true}),/^Idle +640×360/);
assert.match(performanceText({...sample,frameMs:0,fps:0},{graphics:{},tracing:true}),/^Starting +640×360/);
assert.match(performanceText({...sample,frameMs:2400,fps:1/2.4},{graphics:{},tracing:true}),/^<1 fps · 2400.0 ms/);
assert.match(performanceText(sample,{graphics:{focus:false},tracing:true}),/60 fps · 16.7 ms +640×360 → 1280×720 +Custom · Auto \/ High · WebGPU/);
console.log('Graphics defaults, validation and performance readout passed');

// node tools/tests/settings.mjs --browser [/tmp/captures]
// Use the real controls on one SwiftShader adapter, then lose the device.
if(process.argv.includes('--browser'))await browser();
async function browser(){
  const {open,connectPad}=await import('../browser.mjs');
  const out=process.argv[process.argv.indexOf('--browser')+1];
  const game=await open({page:'mark.svg',gpu:true,size:[320,568],touch:true,quality:'0',motion:false,storage:{player:{scale:.5}}});
  const {page,run}=game;
  const ready=renderer=>page.waitForFunction(name=>window.tmr?.stats?.().renderer===name&&
    document.body.classList.contains('ready')&&island.dataset.people==='ready',renderer,{timeout:180000,polling:200});
  const settings=()=>page.evaluate(()=>{if(document.body.dataset.panel!=='guide')document.getElementById('help').click()});
  const saved=()=>page.evaluate(()=>Object.fromEntries(['quality','graphics','wet','tracing','player'].map(k=>[k,JSON.parse(localStorage.getItem('tmr.'+k))])));
  async function exercise(gpu){
    await settings();
    const result=await run((t,gpu)=>{
      const find=selector=>document.querySelector(selector);
      const change=(selector,value)=>{
        const el=find(selector);
        if(!el.labels.length)throw Error('Missing label '+selector);
        el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
      };
      const presets=[];
      for(const b of document.querySelectorAll('[data-quality]')){
        b.click();const s=t.stats();
        presets.push(s.auto?'auto':s.preset);
      }
      find('[data-quality=balanced]').click();
      for(const name of ['scale','fps'])for(let i=0;i<4;i++)change('[data-choice='+name+']',i);
      change('[data-choice=performance]',1);
      for(const el of document.querySelectorAll('[data-graphics]')){
        const k=el.dataset.graphics;
        change('[data-graphics='+k+']',el.value==='0'?1:0);
      }
      const trace=find('[data-pref=tracing]');
      if(trace.getAttribute('aria-checked')==='false')trace.click();
      trace.click();
      if(gpu)find('[data-pref=wet]').click();
      return {presets,custom:find('#custom').textContent,renderer:t.stats().renderer,
        gpuFields:document.querySelectorAll('[data-pref=wet],[data-graphics=blur],[data-graphics=reflections]').length};
    },gpu);
    assert.deepEqual(result,{presets:presetIds,custom:'Custom',renderer:gpu?'webgpu':'webgl',gpuFields:gpu?3:0});
    const current=await saved();
    assert.equal(current.quality,'balanced');
    assert.equal(current.player.scale,.5);assert.equal(current.player.fps,120);
    assert.equal(current.player.performance,true);
    assert.deepEqual(current.graphics,{dynamic:true,shadows:1,crowd:1,effects:0,detail:1,focus:false,...gpu?{blur:false,reflections:1}:{}});
    assert.equal(current.tracing,false);
    if(gpu)assert.equal(current.wet,true);
    await game.frames(2);
    assert(await run(t=>t.stats().draws>0&&t.uniforms.fx.value===.42));
    await page.waitForFunction(()=>performanceMeter.innerText.startsWith(tmr.stats().paused?'Paused':'Idle')&&
      performanceMeter.getBoundingClientRect().bottom<=playfield.getBoundingClientRect().top);
    await page.evaluate(()=>document.getElementById('dismiss').click());
    await game.key('h');assert(await page.locator('#performanceMeter').isHidden());await game.key('h');
    console.log('Live settings passed',result.renderer);
    return current;
  }
  try{
    // As in tidal.mjs, let the auto selector accept the software device once.
    await page.addInitScript(()=>{
      if(location.search.includes('renderer'))return;
      const create=GPUAdapter.prototype.requestDevice;
      GPUAdapter.prototype.requestDevice=async function(...args){
        const device=await create.apply(this,args);
        let check=false;
        Object.defineProperty(device,'software',{set(){},get(){const first=!check;check=true;return !first}});
        return device;
      };
    });
    await page.goto(game.url+'?debug#mainstage/day');
    await ready('webgpu');
    const first=await exercise(true);
    await run(t=>t.world.renderer.device.destroy());
    await ready('webgl');
    assert.deepEqual(await saved(),first);
    assert(await run(t=>t.uniforms.fx.value===.42&&t.stats().preset==='balanced'));
    const second=await exercise(false);
    await page.goto(game.url+'?debug&renderer=webgl#mainstage/day');
    await ready('webgl');
    assert.deepEqual(await saved(),second);
    await settings();
    await page.evaluate(()=>document.getElementById('restorePreset').click());
    const restored=await saved();
    assert.deepEqual(restored.graphics,{});
    assert.equal(restored.player.scale,1);assert.equal(restored.player.fps,0);
    assert.equal(restored.tracing,true);assert.equal(restored.wet,false);
    const pad=await connectPad(game);
    await page.focus('[data-choice=fps]');await pad(15);
    assert.equal((await saved()).player.fps,30);
    await page.evaluate(()=>{document.getElementById('defaults').click();document.querySelector('#playerConfirm .primary').click()});
    assert.equal((await saved()).quality,'auto');
    assert.equal((await saved()).player.performance,false);
    assert(await page.locator('#performanceMeter').isHidden());
    if(out){
      const {mkdirSync}=await import('node:fs');
      mkdirSync(out,{recursive:true});
      for(const [width,height,large,name] of [[320,568,false,'phone'],[320,568,true,'large'],[1152,760,false,'desktop']]){
        await page.setViewportSize({width,height});
        await page.evaluate(large=>{
          const el=document.querySelector('[data-choice=text]');
          el.selectedIndex=large?4:0;el.dispatchEvent(new Event('change'));
          const box=document.querySelector('.scroller');
          box.scrollTop=large?document.querySelector('.graphics').getBoundingClientRect().top-box.getBoundingClientRect().top:0;
          if(box.scrollWidth>box.clientWidth)throw Error('Horizontal overflow');
        },large);
        await game.shot(out+'/settings-'+name+'.png');
      }
    }
    assert.deepEqual(game.errors.filter(s=>!/^(WebGPU:|Falling back to WebGL 2:)/.test(s)),[]);
    console.log('Renderer swap, reload, restore, controller and reset passed');
  }finally{await game.close()}
}
