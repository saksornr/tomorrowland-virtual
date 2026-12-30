import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {assert,field,createWorld} from './harness.mjs';
import {stages} from '../../dist/data.js';
import {sceneFiles} from '../../dist/scene-files.js';
import {acousticPath} from '../../dist/stage-audio.js';
import {environmentMix,landmarkLevels} from '../../dist/soundscape.js';
import {venue} from '../../dist/venues.js';
import {lightField,setVisibility} from '../../dist/lighting.js';
import {stops} from '../../dist/routes.js';
import {murals} from '../../dist/game-world.js';
import {shading} from '../../dist/gpu/rays.wgsl.js';

// The installed geometry must have a matching entry in the release bake.
const shell=venue(2),bake=gunzipSync(readFileSync(new URL('../../dist/assets/bounce.bin',import.meta.url)));
lightField(shell.lights).illuminate(shell);
setVisibility([shell],bake.buffer.slice(bake.byteOffset,bake.byteOffset+bake.byteLength),'transfer');
const transfer=shell.geometry.attributes.transfer;
assert(transfer.version&&transfer.array.some(v=>v>0));
assert(shading.includes('fn tidalPearl(')&&shading.includes('fn tidalReturn('));

const {world,journey,run}=createWorld(),kit=world.byId.soakers;
const tap=kit.refills.places.find(s=>s.id==='tidal');
const stop=stops.find(s=>s.id==='tidal');
const mural=murals.find(m=>m.id==='mural-7');
for(const first of [true,false]){
  journey.first=first;
  assert(journey.reset({x:tap.dx,z:tap.dz,yaw:tap.yaw+Math.PI}));
  kit.equip('pistol');run(.6);kit.gun.tank('pistol').level=0;
  const offer=kit.offer(journey);
  assert(offer?.label.includes('Fill'));
  offer.use();run(3);
  assert(kit.gun.level>=.99);
  assert(journey.travel(stop));
  assert.equal(journey.near.id,'tidal');
  assert.equal(journey.first,first);
  assert.equal(journey.prompt,'Join the crowd');
}
assert(journey.reset({x:mural.x,z:mural.z-.18}));
assert(journey.prompt.includes(mural.name));

// Sample the actual elevation grid. The former source was inside the
// stage deck, causing large changes in the low-pass filter between steps.
const route=[[16.05,2.85],[14.75,3.42],[13.15,3.9],[12.135,3.4],[12.38,2.71]];
let prev,peak=0;
for(let i=1;i<route.length;i++)for(let k=0;k<=100;k++){
  const [x,z]=route[i-1].map((v,n)=>v+(route[i][n]-v)*k/100);
  const ear={x,z,y:field.floor(x,z),yaw:0,field};
  const path=acousticPath(ear,stages[2]);
  assert(path.level>0&&path.level<=1&&Number.isFinite(path.angle)&&path.distance>0);
  if(prev)peak=Math.max(peak,Math.abs(path.clarity-prev.clarity));
  prev=path;
}
assert(peak<.02,'A step abruptly muffled the PA');
assert(prev.clarity>.9);
assert.equal(acousticPath({x:-19,y:1,z:0,yaw:0,field},stages[2]).level,0);

// Sound positions follow the visible emitters as the listener turns.
{
  const at=(x,z,yaw=0)=>landmarkLevels({x,z,yaw,y:field.floor(x,z),field});
  const west=at(-3.2,1),east=at(3.2,1),turned=at(-3.2,1,Math.PI);
  assert(west.splash>.3&&west.pan<-.3&&east.pan>.3);
  assert(Math.abs(west.pan+turned.pan)<1e-6&&west.water===turned.water);
  assert(at(0,2.75).water>0&&at(0,2.75).splash===0);
  assert(at(9.74,-5.4).motor>.35&&at(9.74,-5.4).side>.3);
  assert(at(-5.03,-3.1).water<west.water*.5,'The cliff muffles the waterfall');
  assert.equal(at(0,11).water+at(0,11).motor,0);
}

// Listen for a scheduled shoe impact without requiring a browser.
let starts=0;
const param=()=>({setTargetAtTime(){}});
const node=()=>({gain:param(),frequency:param(),pan:param(),Q:param(),playbackRate:param(),
  connect:n=>n,start(){starts++},stop(){this.onended?.()}});
const clock={currentTime:0,sampleRate:8000,createGain:node,createBiquadFilter:node,
  createStereoPanner:node,createBufferSource:node,createOscillator:node,
  createBuffer:(channels,n)=>({getChannelData:()=>new Float32Array(n)})};
const mix=environmentMix(clock);
const body={field,x:12,y:1,z:3,walking:true,music:2,musicDistance:1,yaw:0,air:0,speed:.65,stride:Math.PI*1.08};
starts=0;
mix.update(body);
body.speed=.14;mix.update(body);
assert.equal(starts,0,'No step on a blocked stride');
body.stride+=Math.PI;mix.update(body);
assert.equal(starts,1);
body.air=.002;mix.update(body);body.air=0;mix.update(body);mix.update(body);
assert.equal(starts,2,'One strike on landing');

// Entering earshot or resuming cannot replay missed cars.
const ear={...body,x:9.74,z:-5.4,wheel:.25,speed:0};
const hear=(time,angle)=>{clock.currentTime=time;ear.wheel=angle;mix.update(ear)};
starts=0;
hear(1,.25);hear(1.1,.25);
assert.equal(starts,0);
hear(1.2,.27);hear(1.3,.27);
assert.equal(starts,1,'One roller as the cabin passes the platform');
hear(5,2);
assert.equal(starts,2,'A long frame plays only the current roller');
mix.reset();
hear(8,4);
assert.equal(starts,2,'No catch-up on resume');
ear.x=-3.2;ear.z=1;
hear(9,5);hear(9.1,5);hear(9.7,5);
assert.equal(starts,3,'One splash, with the echo in the same buffer');
hear(11.5,5);
assert.equal(starts,4,'Waterfall varies its splash interval');
mix.reset();
console.log('Tidal lighting, camera, refill, mural, speaker paths, landmarks and footsteps passed');

// Opt in with node tools/tests/tidal.mjs --browser or --quality. One software browser
// for both renderers, including the ordinary automatic selection path.
if(process.argv.includes('--browser')||process.argv.includes('--quality'))await renderChecks();
async function renderChecks(){
  const {open}=await import('../browser.mjs'),{play}=await import('../finale-play.mjs');
  const g=await open({page:'model.js',gpu:true,size:[320,180],quality:'0',motion:false,storage:{tracing:false}});
  const {page}=g,errors=[],seen=[];
  page.on('pageerror',e=>errors.push(e.message));
  const requests=new Map();
  page.on('request',r=>requests.set(r.url(),(requests.get(r.url())||0)+1));
  const wait=async expected=>{
    await page.waitForFunction(name=>name==='gallery'?document.body.classList.contains('still'):
      document.body.classList.contains('ready')&&document.querySelector('#island').dataset.renderer===name&&
      document.querySelector('#island').dataset.people==='ready',expected,{timeout:120000,polling:200});
    if(expected==='gallery'){
      assert.match(await page.locator('#toast').textContent(),/3D is unavailable/);
      assert(await page.locator('#loading').isHidden());
    }else await walk();
    console.log('Ready',expected);
  };
  const boot=async(query,expected)=>{
    console.log('Load',query);
    requests.clear();
    await page.goto(g.url+'?debug&'+query+'#roam/sunset',{timeout:90000});
    await wait(expected);
    if(expected==='gallery')return;
    // Verify both the fetch calls and the actual transfers on this boot.
    const files=await page.evaluate(names=>names.map(name=>{
      const url=new URL('assets/'+name,document.baseURI).href;
      return [url,window.fetched.has(url)];
    }),sceneFiles);
    for(const [url,used] of files){
      assert(used,'Missing scene file '+url);
      assert.equal(requests.get(url),1,'Expected one transfer for '+url);
    }
  };
  async function walk(){
    assert(await g.run(t=>{
      const j=t.journey;
      if(!t.world.enabled||document.querySelector('#intermission').open)return false;
      const {x,z}=j;
      t.input(0,1);
      if(j.forward!==1)return false;
      j.update(.1);t.input(0,0);
      return Math.hypot(j.x-x,j.z-z)>0;
    }),'Controls did not move the visitor');
  }
  async function photograph(){
    const sample=await g.run(async t=>{
      const image=await createImageBitmap(await t.photo());
      const {width,height}=image;
      const ctx=new OffscreenCanvas(width,height).getContext('2d');
      ctx.drawImage(image,0,0);image.close();
      const {data}=ctx.getImageData(0,0,width,height);
      let sum=0,low=255,high=0;
      for(let i=0;i<data.length;i+=4){
        const y=(data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722);
        sum+=y;low=Math.min(low,y);high=Math.max(high,y);
      }
      return {width,height,mean:Math.round(sum/width/height*10)/10,range:Math.round(high-low)};
    });
    assert(sample.mean>1&&sample.range>60,JSON.stringify(sample));
    return sample;
  }
  async function endings(){
    const done=['sound1','sound2','sound3','sound4','style1','style2','style3','style4','street1','street2','street3'];
    const results=[];
    for(const [ending,label,light,palette] of [['crowd','A thousand hands',1,.43],['guards','The open gate',2,1],['solo','One last switch',3,0]]){
      const end=ending==='guards'?'fight':'tape';
      const checkpoint={job:'finale',id:'show',route:ending,end,elapsed:500,skipped:0,slot:null,at:{x:0,z:1.45,yaw:0}};
      const id=await g.run((t,saved)=>{
        t.focus();t.world.byId.jobs.load(saved);t.explore();t.pause(true);
        return t.world.byId.jobs.active?.data.checkpoint;
      },{done,flags:{vance:ending==='guards'?'security':'poster'},checkpoint});
      assert.equal(id,'show');
      console.log(ending,await photograph());
      const state=await g.run(t=>[t.world.byId.island.closing,t.uniforms.islandLight.value.y,
        t.uniforms.cue.value,t.uniforms.deskCue.value.x]);
      assert.deepEqual(state,[ending,light,palette,1]);
      const result=await g.run(play,{ending,end});
      assert.equal(result.ending,ending);assert.equal(result.power,'main');
      assert.equal(result.heard.at(-1),'cue:credits');
      await page.waitForSelector('#intermission[open]');
      assert.equal(await page.locator('#finalTitle').textContent(),label);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('tmr.sandbox')).jobs.ending),ending);
      await g.key('Enter');await walk();
      results.push([state,label,result.cash,result.log.at(-1)]);
    }
    seen.push(results);
  }
  async function presets(){
    for(const backend of ['webgl','webgpu']){
      await boot('renderer='+backend,backend);
      for(const [name,x,z] of [['MainStage',0,2],['Tidal',11.8,3.8]])for(const q of [0,1,2]){
        const fx=await g.run((t,{q,x,z})=>{
          t.pause(true);
          if(!t.journey.reset({x,z,yaw:0}))throw Error('Camera off the walk mesh');
          t.journey.first=true;
          t.quality(String(q));
          t.world.scene.traverse(o=>{
            if(o.material?.defines?.CROWD_FADE)throw Error('Unexpected transition shader');
          });
          return t.uniforms.fx.value;
        },{q,x,z});
        assert.equal(fx,[.42,.75,1][q]);
        const frame=await photograph();
        assert.deepEqual([frame.width,frame.height],q===2?[428,241]:[320,180]);
        console.log(backend,name,q,frame);
      }
    }
    // Disposing the renderer itself must not trigger the loss fallback.
    assert(await g.run(async t=>{
      const {device}=t.world.renderer;
      t.dispose();await device.lost;
      return document.body.classList.contains('ready');
    }));
    assert.deepEqual(errors,[]);assert.deepEqual(g.errors,[]);
  }
  async function tab(){
    // Headless Chromium keeps background tabs visible. Navigation produces
    // a trusted hidden event even there, before it discards the document.
    assert(await g.run(t=>{
      document.addEventListener('visibilitychange',e=>{
        if(e.isTrusted&&document.hidden)sessionStorage.setItem('hidden',JSON.stringify([
          document.querySelector('#intermission').open,!!t.world.held.block]));
      });
      t.command('block',true);
      return t.world.held.block;
    }));
    await page.goto(g.url+'model.js');
    const state=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('hidden')));
    assert.deepEqual(state,[true,false]);
    console.log('Hidden document paused and released block');
    await page.goBack({timeout:90000});
    if(await page.locator('#intermission[open]').count())await g.key('Enter');
    await wait('webgl');
  }
  async function loseDevice(){
    const reason=await g.run(async t=>{
      const d=t.world.renderer.device;
      d.destroy();return (await d.lost).reason;
    });
    assert.equal(reason,'destroyed');
  }
  try{
    await page.addInitScript(()=>{
      const fetchFile=window.fetch;
      window.fetched=new Set();
      window.fetch=(url,options)=>{
        window.fetched.add(new URL(url.url??url,document.baseURI).href);
        return fetchFile(url,options);
      };
      let seed=8118;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
      const q=new URLSearchParams(location.search);
      if(q.has('renderer'))localStorage.removeItem('tmr.sandbox');
      if(q.has('noGPU'))Object.defineProperty(navigator,'gpu',{value:undefined});
      if(q.has('noContext')){
        const get=HTMLCanvasElement.prototype.getContext;
        Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{get(){return this.id==='island'?undefined:get}});
      }
      if(q.has('noGL')){
        const get=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){
          return type==='webgl2'?null:get.call(this,type,...args);
        };
      }
      if(q.has('autoGPU')){
        // Let the auto selector accept SwiftShader once. All draws still
        // run on that same software device, with its normal frame limits.
        const create=GPUAdapter.prototype.requestDevice;
        GPUAdapter.prototype.requestDevice=async function(...args){
          const d=await create.apply(this,args);
          let probed=false;
          Object.defineProperty(d,'software',{set(){},get(){const was=probed;probed=true;return was}});
          return d;
        };
      }
    });
    if(process.argv.includes('--quality')){
      await presets();
      if(!process.argv.includes('--browser'))return;
    }
    await boot('noGPU&noContext','gallery');
    assert(g.errors.every(s=>s.startsWith('Using festival gallery')&&s.includes('getContext')));
    g.errors.length=0;
    await boot('noGPU&noGL','gallery');
    await boot('noGPU','webgl');
    await tab();
    await boot('renderer=webgl','webgl');
    await endings();
    await g.run(t=>{
      t.refresh();
      t.world.renderer.getContext().getExtension('WEBGL_lose_context').loseContext();
    });
    await wait('gallery');
    assert.deepEqual(errors,[]);
    await boot('renderer=webgpu&noGL','webgpu');
    await endings();
    assert.deepEqual(seen[0],seen[1]);
    await loseDevice();await wait('gallery');
    await boot('autoGPU','webgpu');
    // Swapping the canvas should leave just one set of HUD handlers.
    const cdp=await page.context().newCDPSession(page);
    const listeners=async()=>{
      const {result}=await cdp.send('Runtime.evaluate',{includeCommandLineAPI:true,returnByValue:true,
        expression:'[getEventListeners(window).pagehide.length,getEventListeners(document.getElementById("roamTools")).click.length]'});
      assert(Array.isArray(result.value)&&result.value.every(n=>n>0));
      return result.value;
    };
    const before=await listeners();
    await g.key('k');
    assert.equal(await page.evaluate(()=>document.body.dataset.panel),'phone');
    await g.run(t=>{
      t.world.cash=483;
      Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Storage blocked','SecurityError')}});
    });
    await loseDevice();
    assert(await page.locator('#panel').isHidden(),'The old phone must close before the HUD is replaced');
    await wait('webgl');
    assert.deepEqual(await listeners(),before);
    await cdp.detach();
    assert.equal(await g.run(t=>t.world.cash),483,'Keep the last live story even when storage fails');
    await g.key('k');await g.key('Escape');
    assert(await page.locator('#panel').isHidden());
    // Both the pointer and social UI must follow the replacement canvas.
    // A detached canvas reports a zero-sized picking surface.
    await page.setViewportSize({width:640,height:360});
    await g.run(t=>{
      t.journey.reset({x:-1.25,z:11.035,yaw:.63});
      t.journey.pitch=-.02;t.journey.refresh();t.refresh();
    });
    await page.waitForFunction(()=>tmr.social.chosen?.name==='Kit'&&island.clientWidth===640);
    const point=await g.run(t=>{
      const r=document.querySelector('#island').getBoundingClientRect();
      const {u,v}=t.social.chosen;
      const x=r.left+u*r.width,y=r.top+v*r.height;
      return {x,y,target:document.elementFromPoint(x,y)?.id};
    });
    assert.equal(point.target,'island');
    await page.mouse.click(point.x,point.y);
    await page.waitForFunction(()=>tmr.social.current?.name==='Kit'&&!document.getElementById('conversation').hidden);
    await g.key('Escape');
    await page.waitForFunction(()=>!tmr.social.current);
    await walk();
    assert.deepEqual(errors,[]);
    assert.deepEqual(g.errors.filter(s=>!/^(WebGPU:|Falling back to WebGL 2:)/.test(s)),[]);
    console.log('Renderer fault and finale checks passed');
  }finally{
    if(g.errors.length)console.log(g.errors.slice(0,8));
    await g.close();
  }
}
