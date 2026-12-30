// node tools/tests/story-file.mjs [--browser [screenshot directory]]
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {assert,field,createWorld} from './harness.mjs';
import {encodeStory,decodeStory,describeStory,maxBytes} from '../../dist/story-file.js';
import {Journey} from '../../dist/journey.js';

// Include the complete records in the older formats as well as the new
// snapshot after the current systems have resumed each archived story.
const directory=new URL('./golden/',import.meta.url);
let count=0;
for(const name of readdirSync(directory).filter(s=>s.endsWith('.json')&&s!=='playthrough.json')){
  const records=JSON.parse(readFileSync(new URL(name,directory)));
  for(const [label,value] of Object.entries(records)){
    const {world}=createWorld({saved:structuredClone(value)});
    for(const data of [value,world.snapshot()]){
      const normalized=JSON.parse(JSON.stringify(data));
      assert.deepEqual(decodeStory(encodeStory(data),field),normalized,name+' '+label);
    }
    count++;
  }
}
const {world,store}=createWorld();
world.byId.jobs.start('sound1');
const before=structuredClone(store.get('sandbox'));
world.cash+=50;
const current=world.snapshot();
assert.deepEqual(store.get('sandbox'),before,'Download must not write over a checkpoint');
assert.equal(current.cash,300);
assert.equal(describeStory(current),'0 jobs complete · 300 coins · One Two, One Two');
assert.equal(describeStory({cash:1,jobs:{done:['sound1']}}),'1 job complete · 1 coin');
const valid=encodeStory(current);
for(const text of ['',valid.slice(0,-6),'null','{}',' '.repeat(maxBytes)+valid,valid.replace('300','999'),
  valid.replace('"version":1','"version":2'),valid.replace('tmr-lands-story','another-game')]){
  assert.equal(decodeStory(text,field),null);
}
const cp=current.jobs.checkpoint;
for(const bad of [null,[],{},false,{cash:-1},{cash:2.5},{cash:1,player:{}},{cash:1,heat:[]},
  {cash:2,jobs:{done:['missing']}},{cash:2,jobs:{done:['sound1','sound1']}},
  {cash:2,jobs:{flags:{constructor:'wrong'}}},{cash:3,soakers:{owned:['__proto__']}},
  {cash:3,vehicles:{parked:[[1,2]]}},{cash:3,crew:{mail:[null]}},
  ...[{...cp,job:'finale'},{...cp,id:'unknown'},{...cp,at:{x:100,z:0,yaw:0}},{...cp,elapsed:-1}]
    .map(checkpoint=>({cash:1,jobs:{checkpoint}}))]){
  assert.equal(decodeStory(encodeStory(bad),field),null);
}
assert.equal(new Journey(field,()=>{},{seen:{includes:true}}).seen.size,0);
assert.doesNotThrow(()=>createWorld({saved:{soakers:{owned:['__proto__','constructor',{}]}}}));
console.log('Story files passed for',count,'archives, resumed worlds, invalid files and damaged records');

if(process.argv.includes('--browser'))await exercise(process.argv[process.argv.indexOf('--browser')+1]);
async function exercise(out){
  const {open}=await import('../browser.mjs');
  if(out)mkdirSync(out,{recursive:true});
  const game=await open({size:[640,360],motion:false,quality:'0',timeout:180000,
    storage:{tracing:false,player:{scale:.5,hud:'full'},sandbox:{cash:456,jobs:{done:['sound1']}},
      mapLayers:{filter:true},passport:{seen:{includes:'x'}}}});
  const {page,run,key}=game;
  const wait=f=>page.waitForFunction(f,null,{timeout:120000,polling:150});
  const settings=async()=>{
    await page.mouse.move(340,150);
    await page.locator('#help').click();
    await page.getByRole('button',{name:'Story',exact:true}).click();
  };
  const select=async content=>{
    const picker=page.waitForEvent('filechooser');
    await page.locator('#loadStory').click();
    await (await picker).setFiles({name:'story.json',mimeType:'application/json',buffer:Buffer.from(content)});
  };
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tmr.sandbox')));
  const accept=async()=>{
    await key('Tab');
    assert(await page.locator('#playerConfirm .primary').evaluate(b=>b===document.activeElement));
    await Promise.all([page.waitForEvent('domcontentloaded',{timeout:90000}),key('Enter')]);
    await wait(()=>window.tmr?.world.enabled&&document.body.classList.contains('ready'));
  };
  try{
    // The latest state is newer than the browser checkpoint.
    await run(t=>{t.world.cash=482});
    await settings();
    const unchanged=await saved();
    if(out)await game.shot(out+'/story.png');
    const pending=page.waitForEvent('download');
    await page.locator('#downloadStory').click();
    const file=await pending;
    const text=readFileSync(await file.path(),'utf8');
    assert.equal(decodeStory(text,field).cash,482);
    assert(!/mapLayers|passport|album|friends|tmr\.player/.test(text));
    assert.deepEqual(await saved(),unchanged);
    for(const data of ['{bad',Buffer.alloc(maxBytes+1)]){
      await select(data);
      await wait(()=>storyNote.textContent.includes('unchanged'));
      assert.deepEqual(await saved(),unchanged);
      assert(!await page.locator('#playerConfirm').isVisible());
    }
    await select(valid);
    await wait(()=>playerConfirm.open);
    assert.equal(await page.evaluate(()=>document.activeElement.innerText),'Cancel');
    if(out)await game.shot(out+'/load.png');
    await key('Escape');
    assert.deepEqual(await saved(),unchanged);
    await select(valid);
    await wait(()=>playerConfirm.open);
    await accept();
    assert.equal(await run(t=>t.world.cash),300);
    assert.equal(await run(t=>t.world.byId.jobs.current?.id),'sound1');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('tmr.storyBackup')).cash),482);
    await settings();
    await page.locator('#restoreStory').click();
    await accept();
    assert.equal(await run(t=>t.world.cash),482);
    assert.deepEqual((await saved()).jobs.done,['sound1']);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('tmr.storyBackup')).cash),300);
    await run(t=>{t.world.cash=493});
    await page.reload();
    await wait(()=>window.tmr?.world.enabled&&document.body.classList.contains('ready'));
    assert.equal(await run(t=>t.world.cash),493,'Leave must persist changes since the last checkpoint');
    assert.deepEqual(game.errors,[]);
    console.log('PASS download, file choice, rejection, cancellation, import, restore and page exit');
  }finally{await game.close()}
}
