// Native Chrome smoke test. Fails if an invalid first frame silently drops to WebGL.
import assert from 'node:assert/strict';
import {open} from '../browser.mjs';

const game=await open({native:true});
const {page,errors,frames}=game;
try{
  const renderer=()=>page.locator('#island').getAttribute('data-renderer');
  assert.equal(await renderer(),'webgpu','This check needs Chrome with a hardware WebGPU adapter');
  await page.waitForFunction(()=>tmr.gpu?.rays.status.state==='ready'&&tmr.gpu.frame.index>=8);
  await page.click('#help');
  await page.click('[data-pref="wet"]');
  await page.keyboard.press('Escape');
  await frames(5);
  assert.equal(await page.evaluate(()=>tmr.uniforms.wetness.value),1);
  // Reusing the same world must leave the visitor pose chain and GPU intact.
  for(const hash of ['tidal/sunset','roam/sunset/eyes/tidal']){
    await page.evaluate(hash=>location.hash=hash,hash);
    await page.waitForFunction(roaming=>tmr.world.enabled===roaming,hash.startsWith('roam'));
    await frames(12);
    assert.equal(await renderer(),'webgpu');
    assert.equal(await page.evaluate(()=>tmr.uniforms.wetness.value),1);
  }
  for(const quality of ['0','2','1']){
    await page.evaluate(q=>tmr.quality(q),quality);
    await frames(6);
    assert.equal(await renderer(),'webgpu');
    assert.equal(await page.evaluate(()=>gpuRenderer.errors),0);
  }
  assert.deepEqual(errors,[]);
  // Device loss can notify both the renderer and the old canvas. Only the
  // first notification should start recovery, and the new HUD must work.
  await page.evaluate(()=>{
    const canvas=document.getElementById('island');
    gpuRenderer.onError(new Error('simulated device loss'));
    canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
  });
  await page.waitForFunction(()=>document.body.classList.contains('ready')&&!tmr.gpu&&
    document.getElementById('island').dataset.renderer==='webgl');
  await page.click('#phoneButton');
  await page.locator('[data-app="Games"]').waitFor({state:'visible'});
  assert.deepEqual(errors,['Falling back to WebGL 2: simulated device loss']);
  console.log('Native WebGPU, wet paths, quality changes and WebGL 2 recovery passed.');
}finally{
  await game.close();
}
