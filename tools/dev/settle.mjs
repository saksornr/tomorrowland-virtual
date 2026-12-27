// Measure how a cold WebGPU cut settles over ten frames.
// node tools/dev/settle.mjs [--report]   TMR_DIST can point at an older build.
import assert from 'node:assert/strict';
import {open} from '../browser.mjs';

const g=await open({gpu:true,quality:'1',size:[640,360],motion:false,page:'mark.svg',
  dir:process.env.TMR_DIST,storage:{tracing:true,voices:false}});
const {page}=g;
try{
  // As in tidal-stills, pin the meter and the ray sequence only in this
  // test browser. Use the production history, camera cut and photo paths.
  const overrides=[
    ['gpu/post-glow.wgsl.js','exp2(mix(now,goal,k))','1.0'],
    ['gpu/rays.js','W[7]=index;','W[7]=globalThis.sampleIndex??index;']
  ];
  const applied=new Set();
  for(const [file,from,to] of overrides)await page.route('**/'+file,async route=>{
    const response=await route.fetch(),js=await response.text();
    assert.equal(js.split(from).length,2,'Update the capture override for '+file);
    applied.add(file);
    await route.fulfill({response,body:js.replace(from,to)});
  });
  await page.addInitScript(()=>{
    let seed=8118;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  });
  await page.goto(g.url+'?debug&renderer=webgpu#roam/sunset');
  await page.waitForFunction(()=>window.tmr?.gpu?.rays.status.state==='ready'&&
    tmr.uniforms.gi.value===1&&document.querySelector('#island').dataset.people==='ready',null,{timeout:120000});
  assert.equal(applied.size,overrides.length);
  await g.run(t=>{
    t.pause(true);
    globalThis.gatePose=t.journey.viewpoint(16/9);
  });
  await g.frames(2);
  for(const [name,wet,pan,count] of [['wet cut',true,false,10],['wet pan',true,true,6],['dry pan',false,true,5]]){
    const stats=await g.run(async(t,{wet,pan,count})=>{
      const canvas=document.createElement('canvas');
      const w=canvas.width=154,h=canvas.height=52;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const frames=[];
      t.wet(wet);
      if(t.uniforms.wetness.value!==Number(wet))throw Error('Wrong surface condition');
      t.gpu.resetCut();
      for(let i=0;i<count;i++){
        globalThis.sampleIndex=t.gpu.frame.index=8+i;
        t.journey.viewpoint=()=>({...gatePose,yaw:gatePose.yaw+(pan?i*.0015:0)});
        const bitmap=await createImageBitmap(await t.photo());
        if(bitmap.width!==640||bitmap.height!==360)throw Error('Unexpected photo size');
        ctx.drawImage(bitmap,474,240,w,h,0,0,w,h);
        bitmap.close();
        const pixels=ctx.getImageData(0,0,w,h).data;
        frames.push(Float32Array.from({length:w*h},(_,k)=>
          pixels[k*4]*.2126+pixels[k*4+1]*.7152+pixels[k*4+2]*.0722));
      }
      const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
      const delta=(a,b)=>a.map((p,i)=>Math.abs(p-b[i]));
      const detail=a=>mean(a.map((p,i)=>Math.abs(p-(i%w?a[i-1]:p))+Math.abs(p-(i>=w?a[i-w]:p))));
      const pairs=frames.slice(1).map((frame,k)=>delta(frames[k],frame));
      const changes=pairs.map(mean),spikes=pairs.map(a=>a.filter(x=>x>35).length);
      const last=frames.at(-1);
      return {change:changes[0],large:spikes[0],worst:Math.max(...changes),
        flashes:spikes.reduce((sum,n)=>sum+n,0),detail:detail(frames[0]),
        settledDetail:detail(last),difference:mean(delta(frames[0],last)),mean:mean(last)};
    },{wet,pan,count});
    console.log(name,JSON.stringify(stats,(_,v)=>typeof v==='number'?+v.toFixed(3):v));
    assert(stats.mean>15&&stats.mean<220&&stats.settledDetail>3,'Check the camera and lighting');
    if(process.argv.includes('--report'))continue;
    assert(stats.worst<(pan?5:2.5),'Excessive brightness change on '+name);
    assert(stats.flashes<=16,'Repeated flashes on '+name);
    if(!pan){
      assert(stats.difference<4,'Cold frame differs too much from the settled view');
      assert(stats.detail>stats.settledDetail*.78,'Cold frame lost fine detail');
    }
  }
  assert.deepEqual(g.errors,[]);
}finally{await g.close()}
