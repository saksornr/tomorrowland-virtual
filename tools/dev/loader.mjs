// Hold the app module itself. No game code can help the player reload
// until this request returns. Abort the second attempt to test the dialog.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {open} from '../browser.mjs';
import {sceneFiles} from '../../dist/scene-files.js';

const engine=process.argv[2]??'chromium';
const out=process.argv[3];
if(out)mkdirSync(out,{recursive:true});
const transfers=[],modules=new Set();
const game=await open({page:'mark.svg',uiOnly:true,engine,size:[420,240],onRequest(path){
  const name=path.split(/[\\/]/).at(-1);
  if(sceneFiles.includes(name))transfers.push(name);
  if(name.endsWith('.js'))modules.add(name);
}});
const {page}=game;
let release,requests=0;
const gate=new Promise(resolve=>release=resolve);
try{
  await page.route('**/app.js',async route=>{
    const attempt=++requests;
    if(attempt===1||attempt===3)await gate;
    if(attempt>=4)return route.continue();
    await route.abort().catch(()=>{});
  });
  const url=game.url+'?debug#roam/sunset';
  await page.goto(url,{waitUntil:'commit'});
  const retry=page.locator('#retryLoad');
  await retry.waitFor({state:'attached'});
  assert(await retry.isHidden());
  await retry.waitFor({state:'visible',timeout:45000});
  assert.equal(requests,1);
  assert.equal(await page.evaluate(()=>document.readyState),'interactive');
  // Claim the responses after a long module stall. Count transfers at
  // the server, since a browser can discard an unused preload silently.
  assert.deepEqual([...transfers].sort(),[...sceneFiles].sort());
  for(const name of ['view.js','three.js','roam-ui.js'])assert(modules.has(name),'Missing early download for '+name);
  const sizes=await page.evaluate(async()=>{
    const {sceneFiles,asset}=await import('./scene-files.js');
    return Promise.all(sceneFiles.map(async name=>(await (await asset(name)).arrayBuffer()).byteLength));
  });
  assert(sizes.every(bytes=>bytes>0));
  assert.equal(transfers.length,sceneFiles.length);
  console.log('PASS',engine,'one request per scene file after a 15 second delay');
  // Aborting the stalled script can briefly trigger the old page's error
  // handler while Firefox reloads. Check the dialog in the new document.
  await Promise.all([
    page.waitForEvent('framenavigated',frame=>frame===page.mainFrame()),
    retry.click({noWaitAfter:true})
  ]);
  await page.locator('#loadProblem[open]').waitFor();
  assert.equal(requests,2);
  assert.equal(page.url(),url);
  assert(await page.locator('#loading').isHidden());
  assert(await page.locator('#loadProblem button').isVisible());
  console.log('PASS',engine,'slow module, reload, original address and failed retry');

  // The gallery shortcut must skip the driver, even if WebGL appears
  // to be present but cannot finish compiling the first scene.
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    window.requested3D=false;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(type.startsWith('webgl')||type==='webgpu'){window.requested3D=location.href;return null}
      return original.call(this,type,...args);
    };
  });
  const route=game.url+'?debug=1&renderer=webgl#roam/sunset';
  await page.setViewportSize({width:320,height:568});
  await page.goto(route,{waitUntil:'commit'});
  const openGallery=page.locator('#openGallery');
  await openGallery.waitFor({state:'visible',timeout:45000});
  for(const button of [openGallery,retry]){
    const r=await button.boundingBox();
    assert(r.width>=44&&r.height>=44&&r.x>=0&&r.x+r.width<=320);
  }
  // In Firefox and WebKit the screenshot waits for fonts until the blocked
  // module returns. Measure both buttons here and capture the gallery below.
  if(out&&engine==='chromium')await game.shot(out+'/loading.png');
  transfers.length=0;
  modules.clear();
  await openGallery.click({noWaitAfter:true});
  await page.locator('body.still.poster').waitFor();
  assert.equal(await page.evaluate(()=>window.requested3D),false);
  assert.equal(await page.locator('#markers .pin').count(),5);
  const try3D=page.getByRole('button',{name:/Try 3D/});
  assert(await try3D.isVisible());
  if(out)await game.shot(out+'/gallery.png');
  assert.deepEqual(transfers,[],'The explicit gallery does not fetch 3D scene files');
  for(const name of ['view.js','three.js','roam-ui.js','model.js','systems.js','lighting.js']){
    assert(!modules.has(name),'The explicit gallery downloaded '+name);
  }
  await try3D.click({noWaitAfter:true});
  // Check the actual attempt before automatic fallback replaces the hash.
  await page.waitForFunction(()=>window.requested3D);
  assert.equal(await page.evaluate(()=>window.requested3D),route);
  await page.getByRole('button',{name:/Retry 3D/}).waitFor();
  console.log('PASS',engine,'gallery without a graphics context and return to Free Roam');
}finally{
  release();
  await game.close();
}
