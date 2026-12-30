// node tools/dev/recovery.mjs [/tmp/recovery]
// Exercise the real loader with an unavailable walk mesh, slow optional
// artwork and a lost WebGL context, including a trip back from the gallery.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {open} from '../browser.mjs';
const out=process.argv[2];
if(out)mkdirSync(out,{recursive:true});
const g=await open({page:'mark.svg',size:[568,320],motion:false,quality:'0',storage:{
  tracing:false,player:{scale:.5,performance:true},sandbox:{cash:379,jobs:{done:['sound1']}}
}});
const {page}=g;
const wait=f=>page.waitForFunction(f,null,{timeout:160000,polling:150});
const retry=()=>page.locator('#retryScene').click({timeout:90000});
const play=async()=>{
  await wait(()=>document.body.classList.contains('ready')&&window.tmr?.world?.enabled);
  assert.equal(await page.evaluate(()=>location.hash),'#roam/day');
  assert(!await page.locator('#retryScene').isVisible());
  await g.run(t=>window.before=t.journey.z);
  await page.keyboard.down('w');
  await wait(()=>tmr.journey.z!==before);
  await page.keyboard.up('w');
};
let release,closing=false;
const gate=new Promise(done=>release=done);
try{
  await page.route('**/island.walk',route=>route.fulfill({status:503,body:'unavailable'}),{times:1});
  await page.goto(g.url+'?debug&renderer=webgl#roam/day');
  await wait(()=>document.body.classList.contains('ready')&&!document.getElementById('retryScene').hidden);
  assert.equal(await page.locator('body').getAttribute('data-view'),'map');
  assert(!await page.locator('#storyStart').isVisible());
  assert.match(await page.locator('#retryScene').innerText(),/Retry Free Roam/);
  if(out)await g.shot(out+'/paths.png');
  console.log('PASS no walk mesh, island map and retry');
  await page.route('**/terrain.webp',async route=>{await gate;if(!closing)await route.continue()},{times:1});
  // Hold the early lighting responses while the world starts.
  // Apply this once, on the next trip from the map into the world.
  await page.addInitScript(()=>{
    if(sessionStorage.slowLight)return;
    sessionStorage.slowLight='1';
    const fetchFile=window.fetch;
    const gate=new Promise(done=>window.releaseLight=done);
    window.waitingForLight=new Set();
    window.fetch=async(url,options)=>{
      const file=new URL(url.url??url,document.baseURI).pathname.split('/').pop();
      const loading=fetchFile(url,options);
      if(file==='visibility.bin'||file==='bounce.bin'){
        waitingForLight.add(file);
        await gate;
      }
      return loading;
    };
  });
  await retry();
  console.log('Retrying',page.url());
  await page.locator('#retryLoad').waitFor({state:'visible',timeout:60000});
  if(out)await g.shot(out+'/slow.png');
  assert(await page.locator('#retryLoad').evaluate(el=>{
    const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }));
  release();
  await play();
  assert.equal(await page.evaluate(()=>waitingForLight.size),2);
  assert.equal(await page.locator('#island').getAttribute('data-bounce'),'off');
  assert(!await page.locator('#loading').isVisible());
  await page.evaluate(()=>releaseLight());
  await wait(()=>document.getElementById('island').dataset.bounce==='on');
  console.log('PASS slow load, original route, movement before lighting and late upload');
  await page.focus('#help');
  await page.keyboard.press('Enter');
  await page.getByRole('button',{name:'Story',exact:true}).click();
  await page.locator('#newStory').click();
  assert(await page.locator('#playerConfirm').isVisible());
  await g.run(t=>{
    t.world.cash=482;
    t.world.renderer.getContext().getExtension('WEBGL_lose_context').loseContext();
  });
  await wait(()=>document.body.classList.contains('still'));
  assert(await page.locator('#playerConfirm').evaluate(dialog=>!dialog.open&&!dialog.querySelector('.primary').onclick));
  await g.key('Escape');
  assert(await page.locator('#panel').isHidden());
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('tmr.sandbox')).cash),482);
  assert(await page.locator('#performanceMeter').isHidden());
  assert.match(await page.locator('#retryScene').innerText(),/Retry 3D/);
  if(out)await g.shot(out+'/gallery.png');
  await retry();
  await play();
  assert.equal(await g.run(t=>t.world.cash),482);
  assert.deepEqual(g.errors.filter(s=>!s.includes('503')),[]);
  console.log('PASS WebGL loss, last progress, gallery and playable retry');
}finally{
  closing=true;release();
  if(g.errors.length)console.log(g.errors.slice(0,5));
  await g.close();
}
