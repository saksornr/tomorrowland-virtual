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
const world={enabled:true,storage,save(){this.saved={cash:99,jobs:{done:['one']}};this.storage?.set('sandbox',this.saved)}};
assert(!changeStory(storage,world,true));
assert(changeStory(storage,world,false));
world.save();
assert.equal(data.sandbox,null);
assert.equal(data.storyBackup.cash,99);
data.sandbox={cash:5};
assert(changeStory(storage,null,true));
assert.deepEqual(data.sandbox,{cash:99,jobs:{done:['one']}});
assert.deepEqual([data.album,data.player,data.plans,data.friends],[[1],custom,[5],['a']]);
assert(!changeStory({...storage,set:()=>false},null,false));
assert.equal(data.sandbox.cash,99);
console.log('Player preferences, swaps and story recovery passed.');

import {firstSteps,nextStory,browserStorage} from '../../dist/settings.js';
import {story,contracts} from '../../dist/missions.js';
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
