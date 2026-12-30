// Exercise the staged desktop client through the browser adapter without Steam.
import {open} from '../browser.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const gpu=process.argv.includes('--gpu');
const game=await open({gpu,dir:resolve(process.argv[2]),size:[480,300],
  page:'index.html?desktop=1&debug&renderer='+(gpu?'webgpu':'webgl')+'#roam/sunset'});
const {page,errors}=game;
try{
  // Playwright waits for stable animation frames before clicking. Two
  // frames at High on a software device can take more than 15 seconds.
  page.setDefaultTimeout(90000);
  const click=text=>page.locator('#desktopMenu button').filter({hasText:text}).first().click();
  const start=async(action,n)=>{
    await click(action);
    await click('Slot '+n);
    await page.waitForFunction(()=>window.tmr?.journey&&document.body.classList.contains('ready'),null,{timeout:150000});
    await game.frames(2);
  };
  const story=async()=>{
    await page.focus('#help');
    await page.keyboard.press('Enter');
    await page.getByRole('button',{name:'Story',exact:true}).click();
  };
  const slot=n=>page.evaluate(n=>JSON.parse(JSON.parse(localStorage.getItem('lastset-'+n)).payload).data,n);
  const confirm=async()=>{
    await page.locator('#playerConfirm[open]').waitFor();
    assert.equal(await page.evaluate(()=>document.activeElement.innerText),'Cancel');
    await page.locator('#playerConfirm .primary').click();
    await page.locator('#desktopMenu[open]').waitFor();
  };
  await start('New game',1);
  assert.equal(await game.run(t=>t.world.cash),250);
  assert(await game.run(t=>{
    t.world.pay(7,'Save test');
    const jobs=t.world.byId.jobs;
    jobs.load({done:['sound1']});
    return jobs.start('sound2');
  }));
  await page.keyboard.press('Escape');
  await page.waitForSelector('#desktopMenu[open]');
  const time=await game.run(t=>t.world.time);
  await game.frames(2);
  assert.equal(await game.run(t=>t.world.time),time);
  assert.equal(await page.evaluate(()=>document.activeElement.innerText),'Resume');
  await click('Resume');
  assert(await page.locator('#desktopMenu').isHidden());
  await game.frames(2);
  await page.waitForFunction(before=>tmr.world.time>before,time);
  await page.reload();
  await start('Continue',1);
  assert.equal(await game.run(t=>t.world.cash),257);
  assert.equal(await game.run(t=>t.world.byId.jobs.active?.data.checkpoint),'briefing');
  if(!gpu){
    // Export a real checkpoint, then replace and restore a different
    // playthrough. Slot one's backup must not be shared with slot two.
    await story();
    const downloading=page.waitForEvent('download');
    await page.locator('#downloadStory').click();
    const file=await (await downloading).path();
    await page.reload();
    const original=await slot(1);
    await start('New game',2);
    await game.run(t=>t.world.pay(31,'Second slot'));
    await story();
    await page.locator('#storyFile').setInputFiles(file);
    await confirm();
    const loaded=await slot(2);
    assert.equal(loaded.sandbox.cash,257);
    assert.equal(loaded.storyBackup.cash,281);
    assert.equal(loaded.sandbox.jobs.checkpoint.job,'sound2');
    await start('Continue',2);
    assert.equal(await game.run(t=>t.world.byId.jobs.active?.data.checkpoint),'briefing');
    await story();
    await page.locator('#restoreStory').click();
    await confirm();
    const restored=await slot(2);
    assert.equal(restored.sandbox.cash,281);
    assert.equal(restored.storyBackup.cash,257);
    assert.deepEqual(await slot(1),original);
    await start('Continue',1);
    assert.equal(await game.run(t=>t.world.cash),257);
    console.log('Desktop story transfer, checkpoint and slot-specific restore passed');
  }
  await game.run(t=>t.world.byId.jobs.abandon());
  await page.keyboard.press('y');
  await page.waitForSelector('.island-slot');
  assert.equal(await page.locator('.island-slot').count(),15);
  const hearts=page.locator('.island-slot [aria-pressed]');
  assert(await hearts.evaluateAll(buttons=>buttons.every(b=>b.clientWidth>=44&&b.clientHeight>=44)));
  for(const i of [0,1])await hearts.nth(i).press('Enter');
  assert.equal(await page.locator('#count').textContent(),'2');
  await page.locator('#dismiss').press('Enter');
  // My Plan is part of the map navigation. Free Roam hides that bar.
  await page.locator('#exitRoam').press('Enter');
  const plan=page.locator('header nav [data-tab=plan]');
  await plan.waitFor({state:'visible'});
  await plan.press('Enter');
  assert.equal(await hearts.count(),2);
  await hearts.first().press('Enter');
  assert.equal(await hearts.count(),1);
  assert(await hearts.first().evaluate(button=>button===document.activeElement));
  await hearts.first().press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement.innerText),'Explore lineup');
  await page.keyboard.press('Enter');
  assert.equal(await hearts.count(),15);
  assert(await page.locator('#count').isHidden());
  await page.locator('.island-slot button').first().click();
  await page.waitForFunction(()=>document.body.dataset.view==='stage');
  assert.match(await page.title(),/Sunspire/);
  await game.frames(4);
  console.log('Desktop save, pause, resume, job restart and local lineup passed');
  assert.deepEqual(errors,[]);
}finally{
  if(errors.length)console.error(errors.slice(0,4));
  await game.close();
}
