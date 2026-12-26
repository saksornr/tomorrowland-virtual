// Native Chrome. Supply a capture directory outside dist, then any of
// --wet --clip --bench --gl --portrait --landscape --third --hd.
// TIDAL_DIST can point to a clean baseline build for paired measurements.
import {open} from '../browser.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const out=process.argv[2],has=flag=>process.argv.includes('--'+flag);
assert(out&&!out.startsWith('-'),'Pass an output directory');
mkdirSync(out,{recursive:true});
const clip=has('clip'),bench=has('bench'),wet=has('wet'),gl=has('gl');
const size=has('portrait')?[390,844]:has('landscape')?[844,390]:has('hd')?[1440,810]:[960,540];
const touch=has('portrait')||has('landscape');
const start=Date.now(),game=await open({native:true,dir:process.env.TIDAL_DIST,
  query:gl?'&renderer=webgl':'',size,touch,storage:{wet}});
const {page,errors}=game;
async function checkTouch(){
  for(const id of ['#eyes','#islandSounds']){
    const button=page.locator(id),initial=await button.getAttribute('aria-pressed');
    for(const active of [initial!=='true',initial==='true']){
      if(!await button.isVisible())await page.tap('#moreTools');
      await button.tap();
      await game.frames(10);
      assert.equal(await button.getAttribute('aria-pressed'),String(active));
    }
  }
  if(await page.locator('#eyes').isVisible())await page.tap('#moreTools');
  await page.evaluate(()=>{
    const kit=tmr.world.byId.soakers,tap=kit.refills.places.find(s=>s.id==='tidal');
    tmr.journey.reset({x:tap.dx,z:tap.dz,yaw:tap.yaw+Math.PI});
    kit.equip('pistol');kit.gun.tank('pistol').level=0;
  });
  await page.waitForFunction(()=>document.querySelector('#interact').innerText.includes('Fill'));
  await page.tap('#interact');
  await page.waitForFunction(()=>tmr.world.byId.soakers.gun.level>=.99);
  await page.evaluate(()=>tmr.world.byId.soakers.equip('hands'));
}
try{
  await page.waitForFunction(()=>tmr.uniforms.gi.value&&(!tmr.gpu||tmr.gpu.rays.status.state==='ready'));
  const cold=Date.now()-start;
  const info=await page.evaluate(async()=>{
    const a=(await navigator.gpu?.requestAdapter())?.info,c=document.querySelector('#island');
    return {adapter:[a?.vendor,a?.architecture],renderer:c.dataset.renderer,
      resolution:[c.width,c.height],wet:tmr.uniforms.wetness.value,quality:localStorage.getItem('tmr.quality')};
  });
  assert.equal(info.renderer,gl?'webgl':'webgpu');
  assert.equal(info.wet,Number(wet&&!gl));
  console.log({cold,...info});
  assert(!bench||!clip,'Run timing separately from recording');
  assert(!bench||!gl,'Frame submission timing requires WebGPU');
  if(touch&&!bench&&!clip)await checkTouch();
  await page.keyboard.press('h');
  if(clip){
    // Tap the game's own mix only. No microphone or desktop recording.
    await page.evaluate(()=>{
      const connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(dest,...args){
        if(dest===this.context.destination&&!window.mix){
          window.mix=this.context.createMediaStreamDestination();
          connect.call(this,mix);
        }
        return connect.call(this,dest,...args);
      };
    });
    await page.keyboard.press('v');
    await page.waitForFunction(()=>window.mix);
  }
  // The approach crosses the open promenade at the Tidal security post.
  // Keep the camera independent of the feet so the walk can strafe.
  await page.evaluate(({first})=>{
    const j=tmr.journey;
    j.first=first;
    if(!j.reset({x:16.05,z:2.85,yaw:1.95}))throw Error('Tidal path unavailable');
    j.pitch=0;
    window.route=[
      [0,j.x,j.z,1.95,0],[1,j.x,j.z,1.95,0],
      [4.5,14.75,3.42,.4,-.28],[6,14.75,3.42,.4,-.28],
      [9.7,13.15,3.90,-.05,-.24],[13,12.135,3.4,-.34,-.28],
      [15,12.135,3.4,-.34,-.28],[17,12.38,2.71,-.34,-.51],
      [19,12.38,2.71,-.34,-.51],[21,12.135,3.4,-.34,-.28],
      [24,13.15,3.90,-.6,-.14],[27,14.75,3.42,-1.89,.19],[30,16.05,2.85,-1.96,0]
    ];
  },{first:!has('third')});
  await game.frames(65);
  if(!clip&&!bench)await page.exposeFunction('snapshot',async n=>{await game.shot(join(out,n+'.png'))});
  const runs=[];
  for(let i=0;i<(bench?3:1);i++){
    const result=await page.evaluate(async({clip,bench})=>{
      const j=tmr.journey,update=j.update,c=document.querySelector('#island');
      j.reset({x:route[0][1],z:route[0][2],yaw:route[0][3]});
      j.pitch=0;
      const {sin,cos,hypot,min,max}=Math;
      const samples=[],poses=[],chunks=[],shots=[];
      let recorder,done;
      if(clip){
        const stream=c.captureStream(30);
        stream.addTrack(mix.stream.getAudioTracks()[0]);
        recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:12000000});
        recorder.ondataavailable=e=>chunks.push(e.data);
        done=new Promise(r=>recorder.onstop=r);
        recorder.start();
      }
      const stops=[.8,5.5,9.7,14.5,18.5,29.95];
      let last=performance.now(),time=0;
      const origin=last,scene=tmr.gpu,draw=scene?.draw;
      if(bench)scene.rays.profile=true;
      const stamp=()=>{const now=performance.now();samples.push(now-last);last=now};
      // Input callbacks can integrate motion between frames. Count actual
      // scene renders instead of those extra simulation steps.
      if(scene)scene.draw=options=>{stamp();draw(options)};
      await new Promise(resolve=>{
        j.update=function(dt,...args){
          const now=performance.now();
          time=min(30,(now-origin)/1000);
          if(!scene)stamp();
          const k=route.findIndex(v=>v[0]>=time);
          const a=route[max(0,k-1)],b=route[max(1,k)];
          const u=(time-a[0])/(b[0]-a[0]),ease=u*u*(3-2*u);
          const lerp=(i,f)=>a[i]+(b[i]-a[i])*f;
          j.yaw=lerp(3,ease);j.pitch=lerp(4,ease);
          const dx=lerp(1,u)-j.x,dz=lerp(2,u)-j.z;
          const scale=max(hypot(dx,dz),.052);
          j.move((dx*cos(j.yaw)-dz*sin(j.yaw))/scale,(-dx*sin(j.yaw)-dz*cos(j.yaw))/scale,true);
          update.call(j,dt,...args);
          if(time>=stops[0]){
            const t=stops.shift(),U=tmr.uniforms;
            poses.push({t,x:j.x,y:j.y,z:j.z,yaw:j.yaw,pitch:j.pitch,cue:U.cue.value,phase:U.phase.value,
              error:hypot(lerp(1,u)-j.x,lerp(2,u)-j.z)});
            if(!bench&&!clip)shots.push(window.snapshot(poses.length));
          }
          if(time>=30){
            j.update=update;j.stop();resolve();
          }
        };
      });
      if(clip){
        recorder.stop();await done;
        window.video=new Uint8Array(await new Blob(chunks).arrayBuffer());
      }
      if(scene)scene.draw=draw;
      await Promise.all(shots);
      samples.shift();samples.sort((a,b)=>a-b);
      const gpuMs=bench?{geometry:scene.timings,reflections:scene.rays.status.timings,post:scene.post.timings}:null;
      return {gpuMs,frames:samples.length,p50:samples[Math.floor(samples.length*.5)],
        p95:samples[Math.floor(samples.length*.95)],poses,bytes:window.video?.length};
    },{clip,bench});
    runs.push(result);
    console.log(i+1,result.frames,result.p50,result.p95,result.poses.map(p=>p.error.toFixed(3)));
    if(clip){
      const file=join(out,'walk.webm');
      for(let n=0;n<result.bytes;n+=49152){
        const data=await page.evaluate(n=>btoa(String.fromCharCode(...video.subarray(n,n+49152))),n);
        writeFileSync(file,Buffer.from(data,'base64'),{flag:n?'a':'w'});
      }
    }
  }
  writeFileSync(join(out,'results.json'),JSON.stringify({cold,...info,runs,errors},null,2));
  assert.deepEqual(errors,[]);
  for(const r of runs)assert(r.poses.length===6&&r.poses.every(p=>p.error<.12),'Walk blocked');
}finally{await game.close()}
