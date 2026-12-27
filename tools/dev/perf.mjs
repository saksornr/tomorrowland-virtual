// Compare two checkouts on SwiftShader. Supply Playwright as for tools/browser.mjs.
// node tools/dev/perf.mjs --out /tmp/check --views gate,mainstage,tidal,grove --lights sunset,day,blue --presets 0,balanced,1,2,auto
// node tools/dev/perf.mjs --gpu --views tidal --frames 12 --runs 2 --size 640x360 --baseline /path/to/checkout
// node tools/dev/perf.mjs --startup --runs 3 --out /tmp/start   (cold gate, Lite, 40 Mbps, 40 ms RTT, CPU x2)
// Defaults: gate, sunset, High, WebGL 2, 480x270, 8 animated frames, one pair.
// Each pair alternates order. Balanced compares against High in the old build.
// Images use reduced motion and the photo API. RGB differences are in bytes,
// diff PNGs magnify them 8x. Frame intervals and JS submission time use the
// real clock, not the fixed animation clock. These aren't hardware timings.
import {open} from '../browser.mjs';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';

const {values:args}=parseArgs({options:{
  ...Object.fromEntries(['out','views','lights','presets','frames','runs','size','baseline'].map(k=>[k,{type:'string'}])),
  gpu:{type:'boolean'},startup:{type:'boolean'}
}});
const out=resolve(args.out||'/tmp/tmr-perf'),base=resolve(args.baseline||join(homedir(),'.cache/tmr-baseline-bb54741'));
const dirs={baseline:existsSync(join(base,'dist'))?join(base,'dist'):base,working:fileURLToPath(new URL('../../dist/',import.meta.url))};
const size=(args.size||'480x270').split('x').map(Number),frames=Number(args.frames||8),runs=Number(args.runs||1);
assert(size.length===2&&[...size,frames,runs].every(n=>Number.isInteger(n)&&n>0));
assert(existsSync(join(dirs.baseline,'index.html')),'Missing baseline');
assert(!out.startsWith(base+'/')&&out!==base);
mkdirSync(out,{recursive:true});
const gpu=!!args.gpu,renderer=gpu?'webgpu':'webgl';
const save=(name,data)=>writeFileSync(join(out,name+'.json'),JSON.stringify(data,null,2)+'\n');
const png=(name,data)=>writeFileSync(join(out,name+'.png'),Buffer.from(data.split(',')[1],'base64'));
function percentile(rows,key,p=.5){
  const values=rows.map(r=>r[key]).sort((a,b)=>a-b),n=values.length;
  if(p===.5&&n%2===0)return (values[n/2-1]+values[n/2])/2;
  return values[Math.ceil(n*p)-1];
}

// Count actual API submissions across all passes, including instanced draws.
// A software fence can skip many RAFs. Only advance time after a draw.
function instrument(){
  const wall=performance.now.bind(performance),raf=requestAnimationFrame;
  let seed=8118,clock=1000,draws=0,triangles=0;
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  Date.now=()=>1770000000000+clock;
  performance.now=()=>clock;
  function wrap(proto,name,count){
    const submit=proto[name];
    proto[name]=function(...args){
      draws++;triangles+=count.call(this,...args);
      return submit.apply(this,args);
    };
  }
  const count=(mode,n,instances=1)=>instances*(mode===4?Math.floor(n/3):mode===5||mode===6?Math.max(0,n-2):0);
  const gl=WebGL2RenderingContext.prototype;
  for(const key of ['drawArrays','drawArraysInstanced'])wrap(gl,key,(m,start,n,i)=>count(m,n,i));
  for(const key of ['drawElements','drawElementsInstanced'])wrap(gl,key,(m,n,type,offset,i)=>count(m,n,i));
  if(window.GPURenderPassEncoder){
    // Points expand to instanced four-vertex strips. Lines count as draws only.
    const modes=new WeakMap(),pass=GPURenderPassEncoder.prototype,bind=pass.setPipeline;
    for(const key of ['createRenderPipeline','createRenderPipelineAsync']){
      const create=GPUDevice.prototype[key];
      GPUDevice.prototype[key]=function(options){
        const mode=options.primitive?.topology||'triangle-list';
        const save=p=>{modes.set(p,mode==='triangle-list'?4:mode==='triangle-strip'?5:0);return p};
        const result=create.call(this,options);
        return result.then?result.then(save):save(result);
      };
    }
    pass.setPipeline=function(p){modes.set(this,modes.get(p));return bind.call(this,p)};
    for(const key of ['draw','drawIndexed'])wrap(pass,key,function(n,i){return count(modes.get(this),n,i)});
  }
  window.samples=[];
  window.requestAnimationFrame=fn=>raf(()=>{
    draws=triangles=0;
    const start=wall();
    fn(clock);
    if(draws&&window.measure){
      samples.push({start,cpuMs:wall()-start,draws,triangles});
      clock+=100;
    }
  });
}

async function measure(game,url){
  const {page}=game;
  await page.addInitScript(instrument);
  // As in settle.mjs, fix the exposure meter and ray sample for the photo
  // so async loading doesn't choose the sample.
  if(gpu)for(const [file,from,to] of [
    ['gpu/post-glow.wgsl.js','exp2(mix(now,goal,k))','1.0'],
    ['gpu/rays.js','W[7]=index;','W[7]=globalThis.measure?index:8;']
  ])await page.route('**/'+file,async route=>{
    const response=await route.fetch(),js=await response.text();
    assert(js.includes(from),'Update capture override for '+file);
    await route.fulfill({response,body:js.replace(from,to)});
  });
  await page.goto(url,{timeout:120000});
  await page.waitForFunction(()=>window.tmr&&document.body.classList.contains('ready')&&
    island.dataset.people==='ready'&&tmr.uniforms.gi.value===1&&tmr.uniforms.rt.value===1&&
    (!tmr.gpu||tmr.gpu.rays.status.state==='ready'),null,{timeout:120000,polling:200});
  const shot=await game.run(async t=>{
    t.pause(true);
    if(t.gpu){t.gpu.resetCut();t.gpu.frame.index=8}
    const reader=new FileReader();
    const photo=await t.photo();
    return new Promise(done=>{reader.onload=()=>done(reader.result);reader.readAsDataURL(photo)});
  });
  await game.run(t=>{window.measure=true;t.motion(true);t.pause(false)});
  await page.waitForFunction(n=>samples.length>=n+3,frames,{timeout:Math.max(180000,frames*30000),polling:100});
  const {rows,width,height,actual}=await game.run((t,n)=>{
    window.measure=false;t.motion(false);
    const stats=t.stats?.();
    return {rows:samples.slice(3,n+3).map((row,i)=>({...row,frameMs:row.start-samples[i+2].start})),
      width:stats?.width||island.width,height:stats?.height||island.height,actual:island.dataset.renderer};
  },frames);
  assert.equal(actual,renderer);
  return {shot,metrics:{width,height,pixels:width*height,draws:percentile(rows,'draws'),triangles:percentile(rows,'triangles'),
    cpuMs:percentile(rows,'cpuMs'),medianMs:percentile(rows,'frameMs'),p95Ms:percentile(rows,'frameMs',.95),rows}};
}

async function difference(images){
  const [a,b]=await Promise.all(images.map(async src=>{
    const img=new Image();img.src=src;await img.decode();return img;
  }));
  const canvas=document.createElement('canvas'),w=canvas.width=a.width,h=canvas.height=a.height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  function read(img){ctx.drawImage(img,0,0,w,h);return ctx.getImageData(0,0,w,h)}
  const first=read(a),other=read(b),bins=new Uint32Array(256);
  let sum=0,max=0;
  for(let i=0;i<first.data.length;i++)if(i%4!==3){
    const d=Math.abs(first.data[i]-other.data[i]);
    bins[d]++;sum+=d;max=Math.max(max,d);
    first.data[i]=d*8;
  }
  let p99=0,n=w*h*3*.99;
  while((n-=bins[p99])>0)p99++;
  ctx.putImageData(first,0,0);
  return {mean:sum/(w*h*3),p99,max,resized:b.width!==w||b.height!==h,picture:canvas.toDataURL()};
}

async function startup({page},url){
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:5e6,uploadThroughput:1e6});
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:2});
  const depth=new Map();
  cdp.on('Network.requestWillBeSent',({request,initiator})=>{
    if(!request.url.endsWith('.js'))return;
    const parent=initiator.url||initiator.stack?.callFrames[0]?.url;
    depth.set(request.url,1+(depth.get(parent)||0));
  });
  await page.addInitScript(()=>{
    performance.setResourceTimingBufferSize(2000);
    window.tasks=[];
    new PerformanceObserver(list=>tasks.push(...list.getEntries().map(e=>({start:e.startTime,ms:e.duration}))))
      .observe({type:'longtask'});
    function check(){
      if(!window.tmr?.world?.enabled||!document.body.classList.contains('ready'))return requestAnimationFrame(check);
      window.interactive=performance.now();
      const z=tmr.journey.z;
      document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'w',code:'KeyW',bubbles:true}));
      function moved(){
        if(tmr.journey.z===z)return requestAnimationFrame(moved);
        window.movement=performance.now();
        document.body.dispatchEvent(new KeyboardEvent('keyup',{key:'w',code:'KeyW',bubbles:true}));
      }
      requestAnimationFrame(moved);
    }
    requestAnimationFrame(check);
  });
  await page.goto(url,{timeout:120000});
  await page.waitForFunction(()=>window.movement,null,{timeout:120000,polling:200});
  const metrics=await page.evaluate(()=>{
    const entries=performance.getEntries().filter(e=>['navigation','resource'].includes(e.entryType)&&e.startTime<=interactive);
    const resources=entries.map(e=>({path:new URL(e.name).pathname,start:e.startTime,end:e.responseEnd,bytes:e.encodedBodySize}));
    const longTasks=tasks.filter(t=>t.start<=movement);
    return {requests:entries.length,bytes:resources.filter(e=>e.end<=interactive).reduce((n,e)=>n+e.bytes,0),
      interactiveMs:interactive,movementMs:movement,longTasks:longTasks.length,longMs:longTasks.reduce((sum,t)=>sum+t.ms,0),
      maxTaskMs:Math.max(0,...longTasks.map(t=>t.ms)),resources};
  });
  assert.equal(await page.evaluate(()=>island.dataset.renderer),renderer);
  const paths=metrics.resources.map(e=>e.path);
  return {metrics:{...metrics,moduleFetchDepth:Math.max(...depth.values()),
    duplicates:paths.filter((path,i)=>paths.indexOf(path)!==i)}};
}

const rows=[];
for(const view of (args.views||'gate').toLowerCase().split(','))
for(const light of (args.lights||'sunset').split(','))
for(const preset of (args.presets||(args.startup?'0':'1')).split(','))
for(let i=0;i<runs;i++){
  assert(['gate','mainstage','tidal','grove'].includes(view)&&['sunset','day','blue'].includes(light));
  assert(['auto','0','balanced','1','2'].includes(preset));
  if(args.startup)assert.equal(view,'gate');
  const hash='#'+(view==='gate'?'roam':view)+'/'+(light==='blue'?'midnight':light);
  const name=[args.startup?'startup':'frame',renderer,view,light,preset,i+1].join('-');
  const row={name,size},images={};
  for(const build of rows.length%2?['working','baseline']:['baseline','working']){
    const quality=build==='baseline'&&preset==='balanced'?'1':preset;
    const game=await open({dir:dirs[build],gpu,size,page:'mark.svg',quality,motion:false});
    try{
      const {metrics,shot}=await (args.startup?startup:measure)(game,game.url+'?debug&renderer='+renderer+hash);
      assert.deepEqual(game.errors,[]);
      row[build]={quality,...metrics};
      const {rows:frames,resources,...summary}=metrics;
      console.log(name,build,summary);
      if(shot){
        png(name+'-'+build,images[build]=shot);
        if(images.baseline&&images.working){
          const {picture,...diff}=await game.page.evaluate(difference,[images.baseline,images.working]);
          png(name+'-diff',picture);
          console.log('RGB',row.diff=diff);
        }
      }
    }catch(error){
      if(game.errors.length)console.error(game.errors.slice(0,5));
      throw error;
    }finally{await game.close()}
  }
  rows.push(row);save(name,row);
}
