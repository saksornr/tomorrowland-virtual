// node tools/dev/lineup.mjs [chromium|firefox|webkit]
// Exercise the full schedule locally without loading a media player.
import assert from 'node:assert/strict';
import {open} from '../browser.mjs';
import {sets} from '../../dist/timetable.js';

const engine=process.argv[2]??'chromium';
const game=await open({page:'mark.svg',engine,uiOnly:true,size:[1280,720],motion:false});
const {page}=game,external=[];
const first=sets[0],other=sets.find(s=>s.day===first.day&&s.start===first.start&&s!==first);
const repeat=sets.find(s=>sets.some(t=>s.artist===t.artist&&s.day!==t.day));
const activate=selector=>page.locator(selector).first().press('Enter');
const focused=async selector=>{
  const visible=await page.evaluate(selector=>{
    const button=document.activeElement,r=button.getBoundingClientRect();
    return button.matches(selector)&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  },selector);
  assert(visible,'Keyboard focus missing or covered on '+selector);
};
const nameMatches=async selector=>{
  const button=page.locator(selector).first();
  const name=(await button.innerText()).replace(/\s+/g,' ').trim();
  assert(name&&await button.and(page.getByRole('button',{name})).count(),selector+' should include "'+name+'": '+await button.ariaSnapshot());
};
const load=async()=>{
  await page.goto(game.url+'?gallery=1');
  await page.locator('body.still.poster').waitFor();
};
try{
  page.setDefaultTimeout(8000);
  await page.route(/^https?:/,route=>{
    if(route.request().url().startsWith(game.url))return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  for(const [width,height,text] of [[1280,720,1],[420,240,1],[320,480,2]]){
    await page.setViewportSize({width,height});
    await page.evaluate(text=>localStorage.setItem('tmr.player',JSON.stringify({text})),text);
    await load();
    await nameMatches('#tune');
    await activate('header nav [data-tab=lineup]');
    assert(await page.locator('#panel').evaluate((panel,scale)=>{
      const largeEnough=el=>parseFloat(getComputedStyle(el).fontSize)>=13*scale;
      return panel.scrollWidth<=panel.clientWidth&&
        [...panel.querySelectorAll('.set-time,.set-link b')].every(largeEnough)&&
        [...panel.querySelectorAll('.set-time,.set-link,.filters')].every(el=>el.scrollWidth<=el.clientWidth+1);
    },text),'Lineup must honor the text setting without sideways scrolling');
    for(const selector of ['.feature','.set-time','.set-link'])await nameMatches(selector);
    for(const s of [first,other]){
      const save='[data-save="'+s.id+'"]';
      await activate(save);
      await focused(save);
      assert.equal(await page.locator(save).getAttribute('aria-pressed'),'true');
    }
    assert.equal(await page.locator('.set-link em').count(),2);
    await nameMatches('.set-link');
    await activate('.set-link');
    await focused('.sourceChoice, #backToSets');
    await nameMatches('.sourceChoice');
    await activate('#backToSets');
    await focused('[data-choose="'+first.id+'"]');
    await activate('#artistDirectory');
    const input=page.locator('.find input');
    await input.fill('no such artist 19283');
    assert(await page.locator('#showAll').isVisible());
    await activate('#showAll');
    await focused('.find input');
    await input.fill(repeat.artist);
    const entry='.artistRow[data-choose="'+repeat.id+'"]';
    await activate(entry);
    await page.locator('#whichSlot').selectOption({index:1});
    await focused('#whichSlot');
    await activate('#backToSets');
    await focused(entry);
    await load();
    await activate('header nav [data-tab=plan]');
    assert.equal(await page.locator('.set-link em').count(),2);
    await activate('.star');
    await focused('.star');
    assert.equal(await page.locator('.set-link em').count(),0);
    await activate('.star');
    await focused('#explore');
    console.log('PASS',engine,width,'radio, schedule, recording picker, artist focus, saved plan and overlap warnings');
  }
  assert.deepEqual(external,[]);
  assert.deepEqual(game.errors,[]);
}finally{await game.close()}
