// Exercise the staged desktop client through the browser adapter without Steam.
import {open} from '../browser.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const gpu=process.argv.includes('--gpu');
const game=await open({gpu,dir:resolve(process.argv[2]),size:[480,300],
  page:'index.html?desktop=1&debug&renderer='+(gpu?'webgpu':'webgl')+'#roam/sunset'});
const {page,errors}=game;
try{
  const click=text=>page.locator('#desktopMenu button').filter({hasText:text}).first().click({timeout:15000});
  await click('New game');
  await click('Slot 1');
  await page.waitForFunction(()=>window.tmr?.journey&&document.body.classList.contains('ready'),null,{timeout:150000});
  await game.frames(2);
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
  await click('Resume');
  await game.frames(2);
  await page.waitForFunction(before=>tmr.world.time>before,time,{timeout:30000});
  await page.reload();
  await click('Continue');
  await click('Slot 1');
  await page.waitForFunction(()=>window.tmr?.journey&&document.body.classList.contains('ready'),null,{timeout:150000});
  assert.equal(await game.run(t=>t.world.cash),257);
  assert.equal(await game.run(t=>t.world.byId.jobs.active?.data.checkpoint),'briefing');
  await game.run(t=>t.world.byId.jobs.abandon());
  await page.keyboard.press('y');
  await page.waitForSelector('.island-slot');
  assert.equal(await page.locator('.island-slot').count(),15);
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
