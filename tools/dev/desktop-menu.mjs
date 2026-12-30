// Run with Playwright. Exercise input and focus without starting the 3D game.
import {open} from '../browser.mjs';
import assert from 'node:assert/strict';

const g=await open({page:'style.css',uiOnly:true,size:[1280,720]});
const p=g.page;
const key=k=>p.keyboard.press(k);
const focus=()=>p.evaluate(()=>document.activeElement.firstChild?.textContent);
const events=()=>p.evaluate(()=>window.events);
const pad=async index=>{
  for(const value of [true,false]){
    await p.evaluate(([index,value])=>controller.buttons[index].pressed=value,[index,value]);
    await g.frames(2);
  }
};
try{
  await p.route('**/title.html?*',route=>route.fulfill({contentType:'text/html',body:`
    <meta charset="utf-8"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="desktop-menu.css">
    <div id="panel" hidden></div><button id="island">Play</button>`}));
  await p.goto(g.url+'title.html?desktop=1#roam/day');
  await p.evaluate(async()=>{
    window.controller={connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
    navigator.getGamepads=()=>[controller];
    window.events=[];
    const {desktopMenu}=await import('./desktop-menu.js');
    window.testSlots=[{id:1,occupied:true,damaged:true},{id:2,occupied:false},
      {id:3,occupied:true,updated:1,jobs:18,cash:391,recovered:true}];
    window.mount=()=>window.menu=desktopMenu({
      slots:()=>testSlots,
      start:(id,fresh)=>{events.push([id,fresh]);return !window.fail},
      pause:()=>events.push('pause'),resume:()=>events.push('resume'),quit:()=>events.push('quit')
    });
    document.addEventListener('keydown',e=>events.push(e.key));
    mount();
    await document.fonts.ready;
  });
  await g.frames();
  // A new installation should focus the only available play action.
  await p.evaluate(()=>{
    menu.destroy();
    window.existing=testSlots;
    testSlots=[1,2,3].map(id=>({id,occupied:false}));
    mount();
  });
  assert.equal(await focus(),'New game');
  await key('Enter');await key('Enter');
  assert.deepEqual(await events(),[[1,true]]);
  await p.evaluate(()=>{
    menu.destroy();testSlots=existing;events.length=0;mount();
  });
  await key('ArrowDown');await key('Enter');await key('ArrowDown');await key('Enter');
  assert.equal(await focus(),'Cancel');
  await key('ArrowDown');await key('Enter');
  assert.deepEqual(await events(),[[3,true]]);
  await p.evaluate(()=>{menu.destroy();events.length=0;mount()});
  assert.equal(await focus(),'Continue');
  await pad(0);
  assert.equal(await focus(),'Slot 3');
  assert.match(await p.locator('button:focus').innerText(),/Recovered from backup/);
  assert.match(await p.locator('button:focus').innerText(),/18 jobs · 391 coins/);
  await pad(1);
  await key('ArrowDown');await key('Enter');
  assert.equal(await focus(),'Slot 2');
  await key('ArrowUp');await key('Enter');
  assert.equal(await focus(),'Cancel');
  await key('Escape');
  assert.equal(await focus(),'Slot 1');
  await key('Escape');await key('ArrowUp');await key('Enter');
  await p.evaluate(()=>window.fail=true);
  await key('Enter');
  assert.match(await p.locator('.setError').innerText(),/storage/);
  await p.evaluate(()=>window.fail=false);
  await key('Enter');
  await key('Escape');
  assert.equal(await focus(),'Resume');
  await pad(0);
  await pad(9);
  assert.equal(await focus(),'Resume');
  await pad(13);await pad(13);await pad(0);
  assert.equal(await focus(),'Cancel');
  await pad(13);await pad(0);
  assert.deepEqual(await events(),[[3,false],[3,false],'pause','resume','pause','quit']);
  await pad(1);await pad(1);
  await p.evaluate(()=>document.getElementById('panel').hidden=false);
  await key('Escape');
  assert.equal(await p.evaluate(()=>menu.active),false);
  assert.equal((await events()).at(-1),'Escape');
  await p.evaluate(()=>document.getElementById('panel').hidden=true);
  await key('Escape');await key('ArrowDown');await key('Enter');await key('Tab');
  assert.equal(await focus(),'Return to title');
  await Promise.all([p.waitForNavigation({waitUntil:'load'}),key('Enter')]);
  assert.equal(p.url(),g.url+'title.html?desktop=1#roam/sunset');
  assert.deepEqual(g.errors,[]);
  console.log('Title, slots, recovery, controller, pause, quit and title return passed');
}finally{await g.close()}
