// Matched stills for the local Tidal review. Pin the show and meter in the
// test browser only. Run again with TIDAL_DIST pointing to the other build.
import {open} from '../browser.mjs';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const out=process.argv[2];
assert(out,'Pass an output directory');
mkdirSync(out,{recursive:true});
const game=await open({native:true,dir:process.env.TIDAL_DIST,size:[1440,810],storage:{wet:true}});
const {page,errors}=game;
try{
  const patches=[
    ['view.js','if(!reduced)clock+=Math.min(.419,dt);','clock=11.24;'],
    ['gpu/post-glow.wgsl.js','exp2(mix(now,goal,k))','1.0']
  ];
  const applied=new Set();
  for(const [file,source,change] of patches){
    await page.route('**/'+file,async route=>{
      const response=await route.fetch(),js=await response.text();
      assert.equal(js.split(source).length,2,'Update the capture override for '+file);
      applied.add(file);
      await route.fulfill({response,body:js.replace(source,change)});
    });
  }
  await page.goto(game.url+'?debug&comparison=1#tidal/sunset');
  await page.waitForFunction(()=>window.tmr?.gpu?.rays.status.state==='ready'&&
    tmr.uniforms.gi.value===1&&document.querySelector('#island').dataset.people==='ready');
  assert.equal(applied.size,patches.length);
  await page.addStyleTag({content:'body *:not(#island){visibility:hidden!important} #island{visibility:visible}'});
  const snap=async name=>{
    await game.frames(45);
    assert.equal(await game.run(t=>t.uniforms.wetness.value),1);
    await game.shot(join(out,name+'.png'));
  };
  await snap('show');
  await page.evaluate(()=>location.hash='roam/sunset/eyes/tidal');
  await page.waitForFunction(()=>tmr.journey.first&&tmr.journey.x>11);
  const poses=[
    ['shore',15.74,2.9,.8,-.23],
    ['mural',13.75,3.76,.126,-.2],
    ['crowd',12.135,3.4,-.34,-.28]
  ];
  for(const [name,x,z,yaw,pitch] of poses){
    await game.run((t,pose)=>{
      if(!t.journey.reset(pose))throw Error('Camera blocked');
      t.journey.pitch=pose.pitch;t.gpu.resetCut();
    },{x,z,yaw,pitch});
    await snap(name);
  }
  assert.deepEqual(errors,[]);
  console.log('Saved matched Tidal views in',out);
}finally{await game.close()}
