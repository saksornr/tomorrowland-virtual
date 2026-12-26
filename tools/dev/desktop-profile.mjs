// Run against the staged client on Windows Chrome, or pass --software for
// validation only. All positions are matched across renderers.
import {open} from '../browser.mjs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const software=process.argv.includes('--software');
const size=software?[400,240]:[1280,720];
const game=await open({native:!software,gpu:software,size,dir:resolve(process.argv[2]),
  page:'index.html?desktop=1&debug&renderer=webgpu#roam/sunset',storage:{wet:true}});
const {page,errors}=game;
try{
  await page.getByText('New game',{exact:true}).click();
  await page.locator('#desktopMenu button').filter({hasText:'Slot 1'}).click();
  await page.waitForFunction(()=>window.tmr?.gpu?.rays.status.state==='ready'&&
    document.querySelector('#island').dataset.people==='ready',null,{timeout:180000});
  const report=await page.evaluate(async software=>{
    const gpu=tmr.gpu,j=tmr.journey;
    gpu.rays.profile=true;
    const cases={tidal:[15.74,2.9,.8],gate:[-.443,11.52,0],square:[-.3,6.2,0]};
    const report={software,startupMs:performance.now(),views:{}};
    for(const [name,[x,z,yaw]] of Object.entries(cases)){
      if(!j.reset({x,z,yaw}))throw Error('Invalid profile position '+name);
      j.first=true;
      const frames=[],draw=gpu.draw;
      try{
        await new Promise(done=>{
          gpu.draw=options=>{
            frames.push(performance.now());draw(options);
            if(frames.length>=(software?6:90))done();
          };
        });
      }finally{gpu.draw=draw}
      const times=frames.slice(3).map((f,i)=>f-frames[i+2]).sort((a,b)=>a-b);
      report.views[name]=structuredClone({x:j.x,z:j.z,p50:times[Math.floor(times.length*.5)],
        p95:times[Math.floor(times.length*.95)],geometryMs:gpu.timings,postMs:gpu.post.timings,
        raysMs:gpu.rays.status.timings});
    }
    return report;
  },software);
  console.log(JSON.stringify({size,...report},null,2));
  assert.deepEqual(errors,[]);
}finally{
  if(errors.length)console.error(errors.slice(0,3));
  await game.close();
}
