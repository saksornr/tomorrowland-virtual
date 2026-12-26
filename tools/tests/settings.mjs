import assert from 'node:assert/strict';
import {validate,remap,changeStory,prefs,inputKey,padIndex,hint} from '../../dist/settings.js';

const defaults=validate();
assert.deepEqual(validate({scale:2,fps:'60',subtitles:0,text:100,voices:NaN,music:2,block:'toggle',1:{f:'escape'}}),defaults);
const custom=validate({scale:.5,fps:30,subtitles:false,music:0,ambience:.25,aim:true});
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
