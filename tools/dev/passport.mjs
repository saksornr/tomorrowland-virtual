// node tools/dev/passport.mjs [--gpu]
// Exercise the live passport via the phone, the keyboard and the album.
import assert from 'node:assert/strict';
import {open} from '../browser.mjs';
import {layers} from '../../dist/roam-ui.js';
import {stops} from '../../dist/routes.js';
import {moments} from '../../dist/journal.js';

const gpu=process.argv.includes('--gpu');
const game=await open({size:gpu?[320,568]:[420,240],touch:true,gpu,quality:'0',motion:false,timeout:180000,
  storage:{tracing:false,player:{scale:.5,text:2,hud:'full',performance:true},
    ...gpu?{mapLayers:['heat','unknown']}:{}}
});
const {page,key}=game;
page.setDefaultTimeout(90000);
const map=page.locator('#panel .passport');
const toggle=id=>map.locator('[data-layer="'+id+'"]');
const first=map.locator('.waypoint').first();
const check=async()=>{
  await map.waitFor();
  assert.deepEqual(await map.locator('[data-layer]').evaluateAll(nodes=>nodes.map(n=>n.dataset.layer)),layers.map(l=>l.id));
  assert.equal(await map.locator('.waypoint').count(),stops.length);
  assert.equal(await map.locator('.travel').count(),stops.length);
  assert.equal(await toggle('heat').getAttribute('aria-pressed'),String(!gpu));
  assert(await map.locator('canvas').evaluate(c=>c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[3]===255));
  assert(await toggle(layers[0].id).evaluate(b=>{
    const r=b.getBoundingClientRect();
    return document.activeElement===b&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }),'The selected layer must be visible when the passport opens');
  assert.equal(await map.evaluate(el=>el.scrollWidth-el.clientWidth),0);
};
try{
  assert.equal(await game.run(t=>t.stats().renderer),gpu?'webgpu':'webgl');
  await key('k');
  await page.locator('.phone [data-app="Map"]').tap();
  await check();
  await toggle('vehicles').tap();
  assert.equal(await toggle('vehicles').getAttribute('aria-pressed'),'false');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('tmr.mapLayers'))),gpu?['heat','vehicles']:['vehicles']);
  await key('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.app),'Map');
  await key('Escape');
  await key('m');
  await check();
  assert.equal(await toggle('vehicles').getAttribute('aria-pressed'),'false');
  await first.tap();
  await map.waitFor({state:'detached'});
  await key('m');
  await check();
  assert.equal(await first.getAttribute('aria-pressed'),'true');
  assert.equal(await first.and(page.getByRole('button',{name:'Pin '+stops[0].name})).count(),1);
  await map.locator('#openAlbum').tap();
  const album=page.locator('#panel .journal');
  assert.equal(await album.locator('.moment').count(),moments.length);
  assert.equal(await album.getByRole('button',{name:'01 '+moments[0].title}).count(),1);
  await key('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'openAlbum');
  await first.tap();
  await map.waitFor({state:'detached'});
  await key('m');
  await check();
  assert.equal(await first.getAttribute('aria-pressed'),'false');
  await key('Escape');
  assert.deepEqual(game.errors,[]);
  console.log('PASS',gpu?'WebGPU':'WebGL 2','phone, map layers, pins, album and keyboard focus');
}finally{await game.close()}
