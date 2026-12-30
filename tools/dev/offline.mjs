// node tools/dev/offline.mjs preview/TMR-Lands-r7.html [--gpu] [--out folder]
// Run the standalone file without networking, including the dynamic
// story-file module and an actual browser download.
import {connectPad,open} from '../browser.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {decodeStory} from '../../dist/story-file.js';
const gpu=process.argv.includes('--gpu'),renderer=gpu?'webgpu':'webgl';
const file=process.argv[2],out=process.argv.includes('--out')?process.argv[process.argv.indexOf('--out')+1]:null;
if(out)mkdirSync(out,{recursive:true});
assert(file?.endsWith('.html'),'Supply the HTML from tools/portable.mjs');
const game=await open({page:'mark.svg',gpu,size:[420,240],quality:'0',motion:false,
  storage:{player:{scale:.5,sprint:true},tracing:false}});
const {page,run,key}=game,external=[];
try{
  page.on('request',request=>{if(/^https?:/.test(request.url()))external.push(request.url())});
  await page.context().setOffline(true);
  const url=pathToFileURL(file).href+'?debug=1&renderer='+renderer;
  if(gpu)await page.goto(url,{timeout:180000});
  else{
    await page.goto(url+'&gallery=1',{timeout:180000});
    await page.locator('body.still.poster').waitFor();
    assert.equal(await page.locator('#markers .pin').count(),5);
    assert.equal(await page.locator('#island').getAttribute('data-renderer'),null);
    if(out)await game.shot(join(out,'gallery.png'));
    await Promise.all([page.waitForURL(url,{timeout:180000}),page.getByRole('button',{name:/Try 3D/}).click()]);
    console.log('PASS standalone gallery and 3D retry with networking disabled');
  }
  await page.waitForFunction(()=>window.tmr&&document.body.classList.contains('ready')&&
    document.getElementById('island').dataset.people==='ready',null,{timeout:180000,polling:200});
  assert.equal(await run(t=>t.stats().renderer),renderer);
  if(out)await game.shot(join(out,renderer+'-map.png'));
  await key('r');
  await page.waitForFunction(()=>tmr.world.enabled);
  const z=await run(t=>t.journey.z);
  await page.keyboard.down('w');
  await page.waitForFunction(before=>Math.abs(tmr.journey.z-before)>.005,z,{timeout:90000});
  await page.keyboard.up('w');
  await key('k');
  assert(await page.locator('.phone').isVisible());
  await key('Escape');
  const gear=await page.locator('#help').boundingBox();
  await page.mouse.move(gear.x+gear.width/2,gear.y+gear.height/2);
  // Reading the tooltip should keep the button clickable past the
  // normal three-second timeout, even on a slow software renderer.
  await page.waitForTimeout(3200);
  assert(await page.locator('#help').evaluate(button=>{
    const r=button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }),'The control under the pointer must stay clickable');
  await page.locator('#help').click();
  await page.locator('[data-quality=balanced]').click();
  assert.equal(await run(t=>t.stats().preset),'balanced');
  await page.getByRole('button',{name:'Story',exact:true}).click();
  const pending=page.waitForEvent('download');
  await page.locator('#downloadStory').click();
  const story=decodeStory(readFileSync(await (await pending).path(),'utf8'));
  assert.equal(story?.cash,await run(t=>t.world.cash));
  await key('Escape');
  await page.mouse.move(210,120);
  await page.waitForFunction(()=>!document.body.classList.contains('hudAwake'),null,{timeout:60000,polling:150});
  const photo=await run(async t=>(await t.photo()).size);
  assert(photo>1024);
  if(out)await game.shot(join(out,renderer+'-roam.png'));
  // A player may use a second device without returning to Settings.
  const sprint=()=>page.locator('#runSwitch').getAttribute('aria-pressed');
  await key('Shift');
  assert.equal(await sprint(),'true');
  const pad=await connectPad(game);
  await game.frames(2);
  await pad(10);
  assert.equal(await sprint(),'false');
  assert.deepEqual(external,[]);
  assert.deepEqual(game.errors,[]);
  console.log('PASS standalone',renderer,'map, walking, phone, Balanced, story download, photo, keyboard to pad sprint. No HTTP requests.');
}finally{await game.close()}
