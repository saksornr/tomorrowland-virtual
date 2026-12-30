// node tools/dev/pause.mjs [--gpu]   TMR_DIST can point to a previous build.
// Count the world frames that request a successor. A stopwatch alone
// cannot tell a sleeping renderer from a slow frame waiting on the GPU.
import assert from 'node:assert/strict';
import {open} from '../browser.mjs';
const gpu=process.argv.includes('--gpu');
const g=await open({gpu,dir:process.env.TMR_DIST,timeout:180000,hash:'#roam/day',size:[568,320],
  quality:'0',motion:true,storage:{tracing:false,player:{scale:.5,performance:true}}});
const {page,run}=g;
const wait=f=>page.waitForFunction(f,null,{polling:150,timeout:90000});
try{
  const result=await run(t=>{
    const frame=t.world.frame.bind(t.world),raf=requestAnimationFrame;
    let running=null,submitted=false;
    window.drawn=window.requeued=0;
    window.requestAnimationFrame=callback=>{
      if(submitted&&running===callback)requeued++;
      return raf(now=>{
        running=callback;
        try{callback(now)}finally{running=null;submitted=false}
      });
    };
    t.world.frame=(...args)=>{submitted=true;drawn++;return frame(...args)};
    return t.stats().renderer;
  });
  assert.equal(result,gpu?'webgpu':'webgl');
  await wait(()=>drawn>=2);
  const counts=[];
  for(const key of ['k','Pause']){
    await g.key(key);
    await wait(()=>document.body.dataset.panel==='phone'||document.getElementById('intermission').open);
    // A pending frame, late artwork and an explicit capture may all paint.
    // None should start an animation loop while the scene is paused.
    const data=await run(async t=>{
      const now=t.world.time,start=drawn,before=requeued;
      const size=(await t.photo()).size;
      return {size,frames:drawn-start,extra:requeued-before,elapsed:t.world.time-now};
    });
    console.log(key,result,data);
    assert(data.size>1000);
    assert(data.frames>0);
    assert.equal(data.elapsed,0);
    counts.push(data.extra);
    await g.key('Escape');
    await wait(()=>!document.body.dataset.panel&&!document.getElementById('intermission').open);
    await run(t=>{window.at=t.journey.z;window.resumed=drawn});
    await page.keyboard.down('w');
    await wait(()=>tmr.journey.z!==at&&drawn>resumed);
    await page.keyboard.up('w');
  }
  assert.deepEqual(g.errors,[]);
  assert.deepEqual(counts,[0,0],'A paused scene should not keep rendering');
  console.log('PASS',result,'Phone, Pause, capture and movement on resume');
}finally{await g.close()}
