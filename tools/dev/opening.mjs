// node tools/dev/opening.mjs [keys|portrait|landscape|pad|audio|ui|load] [/tmp]
// For short phone screens use ui /tmp --short [--meter] [--engine=firefox|webkit].
// The only writes to the game page are simulated controller hardware.
// Route planning reads the same walk mesh as the minimap.
import {open,connectPad,fixtureHTML} from '../browser.mjs';
import assert from 'node:assert/strict';
const [device='keys',out='/tmp']=process.argv.slice(2);
if(device==='load'){
  // Start on a local asset so the observer runs before the app module.
  // A new browser and a no-store server give every run a cold cache.
  const game=await open({page:'mark.svg',size:[1280,720],dir:process.argv[3],quality:'0',motion:false});
  try{
    const {page}=game;
    await page.addInitScript(()=>{
      performance.setResourceTimingBufferSize(2000);
      const check=()=>{
        if(globalThis.tmr?.world?.enabled&&document.body.classList.contains('ready'))
          window.movable={time:performance.now(),z:tmr.journey.z};
        else requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
    await page.goto(game.url+'?debug&renderer=webgl#roam/sunset');
    await page.waitForFunction(()=>window.movable,null,{timeout:120000});
    await page.keyboard.down('w');
    await page.waitForFunction(()=>tmr.journey.z!==movable.z,null,{timeout:120000});
    await page.keyboard.up('w');
    console.log(await page.evaluate(()=>{
      const entries=performance.getEntries().filter(e=>['navigation','resource'].includes(e.entryType)&&e.startTime<=movable.time);
      const done=entries.filter(e=>e.responseEnd<=movable.time);
      return {ms:Math.round(movable.time),requests:entries.length,complete:done.length,
        bytes:done.reduce((sum,e)=>sum+e.encodedBodySize,0),
        artwork:entries.filter(e=>/gallery|record\.webp|album-/.test(e.name)).map(e=>new URL(e.name).pathname)};
    }));
    assert.deepEqual(game.errors,[]);
  }finally{await game.close()}
  process.exit(0);
}
if(device==='ui'){
  const engine=process.argv.find(a=>a.startsWith('--engine='))?.slice(9);
  const game=await open({page:'settings.js',uiOnly:true,touch:true,engine});
  try{await audit(game);assert.deepEqual(game.errors,[])}finally{await game.close()}
  process.exit(0);
}
if(device==='audio'){
  const game=await open({page:'settings.js',uiOnly:true});
  try{
    await game.page.setContent('<main id="app"><div id="interact"><kbd></kbd></div><section id="panel"><div class="scroller"></div></section></main>');
    const report=await game.page.evaluate(measure);
    console.log(JSON.stringify(report,null,2));
    for(const [name,values] of Object.entries(report.levels)){
      for(const [i,v] of values.entries()){
        const [key,amount]=name.split('/');
        const expected=key==='master'||key===report.names[i]?Number(amount):1;
        assert(Math.abs(v-expected)<.0001,name+' '+report.names[i]+' '+v);
      }
    }
    for(const peak of Object.values(report.peaks))assert(peak>.001&&peak<1);
    for(const [name,db] of Object.entries(report.rise))assert(db<1,name+' peak rose '+db+' dB');
    assert.equal(new Set(Object.values(report.taps).map(t=>t.first)).size,4);
    for(const tap of Object.values(report.taps)){
      assert(tap.stereo>.001&&tap.tail>.001&&tap.tail<.15&&tap.last<=130);
    }
    assert(report.silence<1e-6,'Wet tail still audible under mute or dialogue');
    const {left,right,turned,fountain,roller,mute,peak}=report.landmarks;
    assert(left>right*1.3&&right>.0001&&turned>left*.8,'Water should follow the listener');
    assert(fountain>.0003&&roller>.002,'Missing local water or roller sounds');
    assert(mute<1e-6&&peak<1,'Landmark ambience must mute cleanly without clipping');
    const {tin,brass,off}=report.carnival;
    for(const sample of [tin,brass]){
      assert(sample.right>.01&&sample.right<1&&sample.right>sample.left*1.5,'Impact must track the booth');
      assert(sample.end<1e-6,'Impact effect did not end cleanly');
    }
    assert(tin.tail<1e-6&&brass.tail>.002,'The bell should ring longer than a tin can');
    assert(off.right<1e-6&&off.left<1e-6,'Effects slider should mute the stall');
    assert.equal(report.gates.interruptions,1);
    assert(report.gates.live>.01&&report.gates.resumed>.01);
    assert(report.gates.off<1e-6&&report.gates.hidden<1e-6);
    assert.deepEqual(game.errors,[]);
  }finally{await game.close()}
  process.exit(0);
}
const size={keys:[1280,720],portrait:[390,844],landscape:[844,390],pad:[1280,720]}[device];
const pad=device==='pad',touch=['portrait','landscape'].includes(device);
const g=await open({size,hash:'',touch,quality:'0',motion:false,timeout:120000,storage:{tracing:false,player:{scale:.5,text:1.25,caption:1.5}}});
const {page}=g,cdp=await page.context().newCDPSession(page);
const shot=name=>g.shot(out+'/opening-'+device+'-'+name+'.png');
const wait=ms=>page.waitForTimeout(ms);
const held=new Set();
let stick=false,previousTouch,padButton;
async function steer(x=0,y=0,slow=false){
  const norm=Math.hypot(x,y)||1;
  x/=norm;y/=norm;
  if(pad){
    await page.evaluate(([x,y,slow])=>{
      const k=slow?.58:1;
      controller.axes=[k*x,k*y,0,0];
      controller.buttons[10].pressed=!!(x||y)&&!slow;
    },[x,y,slow]);
  }else if(touch){
    if(!x&&!y&&!stick)return;
    const k=slow?.18:.37;
    if((x||y)&&stick&&previousTouch&&Math.hypot(x*k-previousTouch.x,y*k-previousTouch.y)<.025)return;
    previousTouch={x:x*k,y:y*k};
    const r=await page.locator('#walkPad').boundingBox();
    const point=(x,y)=>({x:r.x+r.width*(.5+x),y:r.y+r.height*(.5+y)});
    const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    if(!stick)await send('touchStart',[point(0,0)]);
    stick=!!(x||y);
    await send(stick?'touchMove':'touchEnd',stick?[point(x*k,y*k)]:[]);
  }else{
    const keys=new Set();
    if(Math.abs(x)>.38)keys.add(x>0?'d':'a');
    if(Math.abs(y)>.38)keys.add(y>0?'s':'w');
    if(keys.size&&!slow)keys.add('Shift');
    for(const k of held)if(!keys.has(k)){await page.keyboard.up(k);held.delete(k)}
    for(const k of keys)if(!held.has(k)){await page.keyboard.down(k);held.add(k)}
  }
}
async function press(key,index,selector){
  if(pad)await padButton(index);
  else if(touch)await page.locator(selector).tap({timeout:45000});
  else await g.key(key);
}
try{
  if(pad)padButton=await connectPad(g);
  await page.evaluate(async()=>{window.planRoute=(await import('./directions.js')).directions(tmr.journey.field)});
  for(const id of ['sound1','style1','street1']){
    const start=page.locator('#storyStart');
    await start.waitFor({state:'visible'});
    assert.match(await start.innerText(),id==='sound1'?/Start story/i:/Continue story/i);
    if(id==='sound1')await shot(id+'-map');
    if(device==='keys'){
      if(id==='sound1'){
        await g.key('Tab');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'storyStart');
        await g.key('Enter');
      }else{await start.focus();await g.key('Enter')}
    }else await press('',0,'#storyStart');
    await page.waitForFunction(id=>tmr.world.byId.jobs?.current?.id===id,id);
    await g.frames(2);
    if(id==='sound1')await shot(id+'-start');
    let last='',since=Date.now(),captured=false,previous,stuckAt=0,side=1;
    for(;;){
      const s=await g.run(({journey:j,world:w},id)=>{
        const jobs=w.byId.jobs,c=jobs.current,t=c?.target;
        const d=t?Math.hypot(t.x-j.x,t.z-j.z):0;
        const path=d>.31?planRoute(j,{...t,id:t.x+','+t.z,range:.6})?.dots:null;
        const [x,z]=path?.find(([x,z])=>Math.hypot(x-j.x,z-j.z)>.16)??[t?.x??j.x,t?.z??j.z];
        // A direct line to the next bend can cut across a bollard.
        // Read the walk mesh for a clear approach on either side.
        const a=Math.cos(j.yaw),b=Math.sin(j.yaw),bearing=Math.atan2(z-j.z,x-j.x);
        let dx=x-j.x,dz=z-j.z;
        for(const offset of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8]){
          const angle=bearing+offset*Math.PI/8,ux=Math.cos(angle),uz=Math.sin(angle);
          let clear=true,y=j.field.floor(j.x,j.z);
          for(let n=.01;n<=Math.min(.23,d);n+=.01){
            const x=j.x+ux*n,z=j.z+uz*n;
            if(!j.field.valid(x,z,y)){clear=false;break}
            y=j.field.floor(x,z);
          }
          if(clear){dx=ux;dz=uz;break}
        }
        return {done:jobs.completed.includes(id),step:c?.step,objective:c?.objective,reason:c?.reason,
          progress:c?.total>1?c.progress:null,options:!!c?.options,chase:jobs.active?.data.do==='chase',prompt:j.prompt,d,
          x:a*dx-b*dz,y:b*dx+a*dz,at:[j.x,j.z],target:t,time:w.time};
      },id);
      if(s.done){await steer();console.log(device,id,'completed');break}
      assert(!s.reason,s.reason);
      const change=[s.step,s.progress,s.objective].join('/');
      if(change!==last){console.log(device,id,change,s.at,s.target,s.time);last=change;since=Date.now()}
      if(Date.now()-since>180000)throw Error('No progress '+JSON.stringify(s));
      if(!previous||Math.hypot(previous[0]-s.at[0],previous[1]-s.at[1])>.03||s.d<.21){
        previous=s.at;stuckAt=s.time;
      }
      if(s.time-stuckAt>1.2){
        console.log('Step around obstacle',s.at,s.target);
        side*=-1;await steer(side*s.y,-side*s.x);await wait(550);previous=null;
      }else if(s.options){
        await steer();await page.locator('#options button').first().waitFor({state:'visible',timeout:45000});
        if(!captured){await shot(id+'-options');captured=true}
        await press('2',15,'#options button:nth-child(2)');
        await page.waitForFunction(()=>!tmr.world.byId.jobs.current?.options,null,{timeout:45000});
      }else if(/^(Talk to |Next$|Borrow the spare|Pick up the cable)/.test(s.prompt)&&(!s.target||s.d<.43)){
        await steer();
        if(touch){
          // A slow frame may finish the line while Playwright is
          // waiting for a stable tap target. Re-read before tapping.
          const point=await page.locator('#interact').evaluate(el=>{
            const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
            return el.contains(document.elementFromPoint(x,y))&&[x,y];
          });
          if(point)await page.touchscreen.tap(...point);
        }else await press('e',2,'#interact');
      }else if(s.target&&s.d<.14&&s.objective.startsWith('Hold')){
        await steer();
        // Keep looking slightly up at the booth during the line check.
        if(pad)await page.evaluate(()=>controller.axes[3]=-.18);
        else if(touch){
          const r=await page.locator('#walkPad').boundingBox();
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
          stick=true;
        }else await page.keyboard.down('Shift');
        await page.waitForFunction(()=>!tmr.world.byId.jobs.current?.objective.startsWith('Hold'),null,{timeout:120000});
        if(!pad&&!touch)await page.keyboard.up('Shift');
        await steer();
      }else if(s.d>.085)await steer(s.x,s.y,s.d<.37&&!s.chase); // Never slow down for a runner.
      else await steer();
      await wait(s.d>.65?180:80);
    }
    await g.frames(2);
    if(id==='street1')await shot(id+'-done');
    if(touch)await page.locator('#moreTools').tap();
    await press('Escape',1,'#exitRoam');
  }
  assert.deepEqual(g.errors,[]);
}catch(e){await shot('failure');throw e}
finally{console.log('browser errors',g.errors);await g.close()}

// Measure the settings sliders at the output of the shipped mixer.
// Four integer-frequency probes separate changes to simultaneous buses.
// A second render uses the real sources and cue handlers.
async function measure(){
  const {environmentMix,soundscape}=await import('./soundscape.js');
  const {effectsAudio}=await import('./effects-audio.js');
  const {stageFeed,Radio}=await import('./radio.js');
  const {readBank}=await import('./speech.js');
  const {playerSettings}=await import('./settings.js');
  const rate=24000,names=['music','effects','ambience','voices'],levels={},peaks={};
  const radio=new Radio(),panel=document.querySelector('#panel');
  let mix;
  const controls=playerSettings({storage:{get(){},set(){return true}},view:()=>null,radio,
    surroundings:{channels:v=>mix.channels(v)},setVolume(v){radio.volume=v;mix.level(v)}});
  // The audio fixture has no renderer or canvas.
  controls.mount(panel,null);
  function slider(key,value){
    const el=panel.querySelector('[data-mix="'+key+'"]');
    el.value=100*value;el.dispatchEvent(new Event('input'));
  }
  const frequencies=[310,530,770,1010];
  for(const key of ['master',...names])for(const value of [1,.5,0]){
    const ctx=new OfflineAudioContext(2,rate,rate);
    mix=environmentMix(ctx);
    for(const k of ['master',...names])slider(k,1);
    slider(key,value);
    names.forEach((name,i)=>{
      const osc=ctx.createOscillator(),amp=ctx.createGain();
      osc.frequency.value=frequencies[i];amp.gain.value=.1;
      osc.connect(amp).connect(mix.buses[name]);osc.start();
    });
    const pcm=(await ctx.startRendering()).getChannelData(0);
    levels[key+'/'+value]=frequencies.map(hz=>{
      let sum=0;
      for(let i=rate/2;i<rate;i++)sum+=pcm[i]*Math.sin(2*Math.PI*i*hz/rate);
      return +(40*sum/rate).toFixed(6);
    });
  }
  const bank=await (await fetch('assets/voices/cj.bin')).arrayBuffer();
  const index=JSON.parse(new TextDecoder().decode(new Uint8Array(bank,4,new DataView(bank).getUint32(0,true))));
  const clip=readBank(bank)(Object.keys(index)[0]);
  for(const id of ['dark','backup','show','all','allDry']){
    const ctx=new OfflineAudioContext(2,rate*4,rate),events={};
    if(id==='allDry')ctx.createDelay=undefined;
    mix=environmentMix(ctx);
    for(const k of ['master',...names])slider(k,1);
    effectsAudio({journey:{x:0,z:0,yaw:0},on:(k,f)=>events[k]=f,sounds:{studio:{ctx,output:mix.buses.effects},rally:mix.rally}});
    if(id==='all'||id==='allDry'){
      const music=await stageFeed(ctx,0).result;
      const voice=await ctx.decodeAudioData(clip.bytes());
      for(const [name,buffer,gain,offset] of [['music',music,.423,31],['voices',voice,.735,0]]){
        const src=ctx.createBufferSource(),level=ctx.createGain();
        src.buffer=buffer;level.gain.value=gain;
        src.connect(level).connect(mix.buses[name]);src.start(0,offset);
      }
      mix.update({stride:0,air:0},true);
      for(const cue of ['dark','backup','show'])events.cue({id:cue});
    }else events.cue({id});
    const buffer=await ctx.startRendering();
    let peak=0;
    for(let i=0;i<2;i++)for(const sample of buffer.getChannelData(i))peak=Math.max(peak,Math.abs(sample));
    peaks[id]=peak;
  }
  const {terrain}=await import('./terrain.js');
  const stream=(await fetch('assets/island.walk')).body.pipeThrough(new DecompressionStream('gzip'));
  const field=terrain(await new Response(stream).arrayBuffer());
  const places={tent:[2.78,10.72],pier:[0,16],plaza:[0,7],stage:[12.38,2.71]};
  const rise={all:20*Math.log10(peaks.all/peaks.allDry)},taps={};
  const feed=await stageFeed(new OfflineAudioContext(2,rate,rate),0).result;
  const position=([x,z])=>({x,z,y:field.floor(x,z),field,music:2,musicDistance:0,air:0,yaw:0,speed:0,stride:0});
  // The same PA, claps and finale effects, through the actual buses.
  async function loud(point,dry){
    const ctx=new OfflineAudioContext(2,rate*4,rate);
    if(dry)ctx.createDelay=undefined;
    const m=environmentMix(ctx),events={};
    m.level(1);m.update(position(point));
    effectsAudio({journey:{x:0,z:0,yaw:0},on:(k,f)=>events[k]=f,sounds:{studio:{ctx,output:m.buses.effects},rally:m.rally}});
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=feed;gain.gain.value=.63;
    src.connect(gain).connect(m.buses.music);src.start(0,31);
    for(const id of ['dark','backup','show'])events.cue({id});
    for(let i=0;i<8;i++)m.contact('clap',i/4-1,.07+i*.023,0);
    m.boom(.2,1,1);
    const buffer=await ctx.startRendering();
    let peak=0;
    for(let c=0;c<2;c++)for(const sample of buffer.getChannelData(c))peak=Math.max(peak,Math.abs(sample));
    return peak;
  }
  let silence=0;
  for(const [name,point] of Object.entries(places)){
    const dry=peaks[name+'Dry']=await loud(point,true);
    const wet=peaks[name]=await loud(point,false);
    rise[name]=20*Math.log10(wet/dry);
    // A unit click after settling isolates each room's stereo response.
    const ctx=new OfflineAudioContext(2,rate*2,rate),m=environmentMix(ctx);
    m.level(1);m.channels({ambience:0});m.update(position(point));
    for(const at of [.7,1.2,1.7]){
      const src=ctx.createBufferSource();
      src.buffer=ctx.createBuffer(1,1,rate);src.buffer.getChannelData(0)[0]=1;
      src.connect(m.buses.steps);src.start(at);
    }
    const duck=ctx.suspend(1.05),mute=ctx.suspend(1.55);
    const result=ctx.startRendering();
    await duck;m.level(1,.35);await ctx.resume();
    await mute;m.level(0);await ctx.resume();
    const buffer=await result,l=buffer.getChannelData(0),r=buffer.getChannelData(1);
    let first=null,last=0,stereo=0,tail=0;
    for(let i=1;i<rate*.18;i++){
      const j=i+.7*rate,v=Math.max(Math.abs(l[j]),Math.abs(r[j]));
      if(v>.0001){first??=Math.round(i*1000/rate);last=Math.round(i*1000/rate)}
      stereo+=Math.abs(l[j]-r[j]);tail+=v;
      for(const at of [1.2,1.7])for(const channel of [l,r])silence=Math.max(silence,Math.abs(channel[at*rate+i]));
    }
    taps[name]={first,last,stereo,tail};
  }
  // Let the actual visibility listener and Island sounds switch gate
  // clicks already scheduled on the world output, including their tails.
  const gates={},ctx=new OfflineAudioContext(2,rate*2.5,rate),native=window.AudioContext;
  const times={live:.45,hidden:1,off:1.55,resumed:2.2};
  const hide=ctx.suspend(.7),disable=ctx.suspend(1.25),resume=ctx.suspend(1.8);
  try{
    window.AudioContext=function(){return ctx};
    // The offline clock advances only at the checkpoints above.
    Object.defineProperty(ctx,'state',{value:'running',configurable:true});
    const sounds=soundscape();
    sounds.radio(true);sounds.channels({ambience:0});
    sounds.focus(true);sounds.enable(true);sounds.unlock();sounds.update(position(places.stage));
    for(const at of Object.values(times)){
      const src=ctx.createBufferSource();
      src.buffer=ctx.createBuffer(1,1,rate);src.buffer.getChannelData(0)[0]=1;
      src.connect(sounds.studio.output);src.start(at);
    }
    const result=ctx.startRendering();
    await hide;
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));await ctx.resume();
    await disable;
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));sounds.enable(false);await ctx.resume();
    await resume;sounds.enable(true);await ctx.resume();
    const rendered=await result;
    for(const [name,at] of Object.entries(times)){
      let peak=0;
      for(let c=0;c<2;c++)for(let i=1;i<rate*.15;i++)peak=Math.max(peak,Math.abs(rendered.getChannelData(c)[Math.round(at*rate)+i]));
      gates[name]=peak;
    }
    // Also cover browsers that report a system interruption separately.
    gates.interruptions=0;
    Object.defineProperty(ctx,'state',{value:'interrupted'});
    ctx.resume=async()=>{gates.interruptions++};
    sounds.unlock();
  }finally{window.AudioContext=native;delete document.hidden}
  // The wind uses a fixed noise source. Subtract the identical dry
  // path to isolate the water, and a stopped wheel to hear one roller.
  const renderSite=async (point,yaw=0,roll=false,mute=false)=>{
    const ctx=new OfflineAudioContext(2,rate,rate),m=environmentMix(ctx);
    m.level(1);
    if(mute)m.channels({ambience:0});
    const ear={...position(point),musicDistance:25,yaw,wheel:.25};
    m.update(ear);
    const movement=ctx.suspend(.5),pending=ctx.startRendering();
    await movement;
    if(roll)ear.wheel=.27;
    m.update(ear);
    await ctx.resume();
    const audio=await pending;
    return [audio.getChannelData(0),audio.getChannelData(1)];
  };
  const reference=await renderSite([0,8.4]),west=await renderSite([-3.2,1]);
  const reverse=await renderSite([-3.2,1],Math.PI),fountain=await renderSite([0,2.75]);
  const drive=await renderSite([9.74,-5.4]),moving=await renderSite([9.74,-5.4],0,true);
  const silent=await renderSite([9.74,-5.4],0,true,true);
  const rms=(a,b,channel,start=.5,end=.99)=>{
    let sum=0;
    for(let i=start*rate;i<end*rate;i++)sum+=(a[channel][i]-b[channel][i])**2;
    return Math.sqrt(sum/((end-start)*rate));
  };
  const peak=(frames,from=0)=>frames.reduce((v,a)=>a.subarray(from*rate).reduce((m,x)=>Math.max(m,Math.abs(x)),v),0);
  const landmarks={left:rms(west,reference,0),right:rms(west,reference,1),turned:rms(reverse,reference,1),
    fountain:rms(fountain,reference,0),roller:rms(moving,drive,1,.5,.6),mute:peak(silent,.42),
    peak:peak([...west,...reverse,...fountain,...moving])};
  // Render each actual contact event through the world bus. No music,
  // wind or award cue should be necessary for either impact.
  const carnival={};
  for(const kind of ['tin','brass','off']){
    const ctx=new OfflineAudioContext(2,rate*2.5,rate),m=environmentMix(ctx),events={};
    m.level(1);
    if(kind==='off')m.channels({effects:0});
    effectsAudio({journey:{x:0,z:0,yaw:0},on:(k,f)=>events[k]=f,sounds:{studio:{ctx,output:m.buses.effects}}});
    events.carnival({kind:kind==='off'?'brass':kind,x:.44,z:-.2});
    const buffer=await ctx.startRendering(),l=buffer.getChannelData(0),r=buffer.getChannelData(1);
    carnival[kind]={left:peak([l]),right:peak([r]),tail:peak([r],.75),end:peak([r],2.32)};
  }
  return {names,levels,peaks,rise,taps,silence,gates,landmarks,carnival};
}

// The full header and the More tray share space with the touch controls.
// Check the visible area as well as the hit target. A centre tap can pass
// even when half the button covers another action or a score.
async function touchTargets(page,width,size){
  for(const scene of ['friends','circuit','bell','result'])for(const more of [false,true]){
    const {issues,targets}=await page.evaluate(({scene,more})=>{
      const el=id=>document.getElementById(id),hud=el('roamHud'),job=el('objective'),action=el('interact');
      const idle=scene==='friends',bell=scene==='bell',score=scene==='result',time=job.querySelector('time');
      document.body.dataset.hud=more?'simple':'full';
      document.body.classList.add('toggleSprint');
      hud.classList.toggle('more',more);
      if(bell)hud.dataset.stall='bell';else delete hud.dataset.stall;
      el('nearby').hidden=el('friends').hidden=!(idle||score);
      el('radio').classList.toggle('festivalRadio',idle);
      el('song').textContent=idle?'Two artists with a long billing':'Golden Hour';
      el('station').textContent=idle?'DJ sets':'Island Radio';
      el('route').textContent=idle?'Free Roam':'';
      el('options').hidden=true;
      action.hidden=idle;job.hidden=idle||score;
      el('awareness').hidden=scene!=='circuit';
      const {board,title,prompt}=circuits.find(c=>c.title==='The Last Set');
      job.querySelector('strong').textContent=bell?'Ring The Bell':title;
      job.querySelector('span').textContent=bell?'Tap to swing · 3 swings · Aim for gold':board.text;
      action.querySelector('span').textContent=score?'Play Knock Em Down':bell?'Leave game':prompt;
      time.hidden=job.querySelector('progress').hidden=!bell;
      time.textContent=bell?'99 / 100':'';
      showBoard(scene==='circuit'?board:null);
      if(score){
        const card=el('card'),[k,t,p]=card.children;
        k.textContent='New personal best';t.textContent='Knock Em Down';
        p.textContent='Score 6 · Bronze medal · Prize refills soon';
        card.classList.add('on','score');
      }
      const visible=b=>b.checkVisibility({opacityProperty:true,visibilityProperty:true});
      const buttons=[...document.querySelectorAll('.roam-head button,header .actions button,#thumbs button,'+
        '#radio button,#roamTools button,#friends,#interact,#walkPad,#radar,#runSwitch')].filter(visible);
      const labels=[el('location'),job,el('awareness'),time,el('card')].filter(visible);
      const issues=[],targets=[];
      if(visible(el('runSwitch'))===bell)issues.push(['sprint',scene]);
      if(score){
        const card=el('card'),r=card.getBoundingClientRect();
        if(!visible(card)||r.left<0||r.right>innerWidth||r.bottom>innerHeight||card.scrollWidth>card.clientWidth+1)
          issues.push(['result',r.width,r.bottom]);
      }
      for(const b of buttons){
        const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
        const hit=document.elementFromPoint(x,y);
        if(r.width<44||r.height<44||r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight||
          !b.contains(hit))issues.push(['target',b.id,r.width,r.height,hit?.id]);
        for(const other of labels){
          const s=other.getBoundingClientRect();
          if(Math.min(s.right,r.right)-Math.max(s.x,r.x)>1&&Math.min(s.bottom,r.bottom)-Math.max(s.y,r.y)>1)
            issues.push(['overlap',b.id,other.id||other.tagName]);
        }
        targets.push({id:b.id,x,y});
        labels.push(b);
      }
      window.touchLog=[];
      return {issues,targets};
    },{scene,more});
    const note=[width,size,scene,more?'More':'Full'].join(' / ');
    assert.deepEqual(issues,[],note+' '+JSON.stringify(issues));
    if(size===2&&(width===320||width===568)){
      for(const {x,y} of targets)await page.touchscreen.tap(x,y);
      assert.deepEqual(await page.evaluate(()=>window.touchLog),targets.map(b=>b.id),note);
      // Chromium briefly retains the pressed scale after touchend.
      await page.waitForFunction(()=>!document.querySelector('button:active'));
    }
  }
  await page.evaluate(()=>{
    const el=id=>document.getElementById(id);
    document.body.dataset.hud='simple';
    document.body.classList.remove('toggleSprint');
    delete el('roamHud').dataset.stall;
    el('roamHud').classList.remove('more');
    el('card').classList.remove('on','score');
    el('nearby').hidden=el('friends').hidden=true;
    el('interact').hidden=el('awareness').hidden=el('objective').hidden=true;
    el('objective').querySelector('time').hidden=el('objective').querySelector('progress').hidden=true;
    window.touchLog=null;
  });
}

// Isolated, renderer-free panel fixtures for repeatable layout checks.
// The credits fixture has its own event source, never the live game.
async function audit({page,shot,key}){
  const fixture=await fixtureHTML(page);
  // Only fine pointers get a vehicle name under the speedometer. Keep
  // that name clear of the buttons when they wrap onto two rows.
  const desktop=await page.context().browser().newPage();
  try{
    await desktop.goto(page.url());
    await desktop.setContent(fixture);
    await desktop.evaluate(async()=>{
      Object.assign(document.body.dataset,{view:'roam',travel:'ride',hud:'full'});
      document.body.className='ready reduced';
      document.getElementById('speedo').hidden=false;
      document.querySelector('#speedo span').textContent='Dune buggy';
      await document.fonts.ready;
    });
    for(const [width,height] of [[960,540],[1280,720],[1920,1080]]){
      await desktop.setViewportSize({width,height});
      assert(await desktop.evaluate(()=>{
        const name=document.querySelector('#speedo span').getBoundingClientRect();
        return name.height>0&&name.bottom+6<=document.getElementById('roamTools').getBoundingClientRect().top;
      }),'Vehicle name at '+width);
    }
  }finally{await desktop.close()}
  await page.setContent(fixture);
  await page.evaluate(async readout=>{
    const {intermission,notices}=await import('./credits.js');
    const {playerSettings,prefs}=await import('./settings.js');
    const {phoneUI}=await import('./phone.js');
    const {crewRoom}=await import('./crew-room.js');
    const {Stalls}=await import('./soak-shop.js');
    const {renderSwitchboard}=await import('./hud.js');
    const {story,contracts}=await import('./missions.js');
    const {steps}=await import('./job-steps.js');
    window.circuits=[];
    for(const job of [...story,...contracts])for(const d of job.steps)if(d.do==='circuit'){
      const step=steps.circuit({where:([x,z])=>({x,z})},d);
      const prompts=step.posts.map(p=>step.offer({...p,walking:true}).label);
      const title=(contracts.includes(job)?'Contract · ':'')+job.title;
      window.circuits.push({title,board:step.circuit,prompt:prompts.sort((a,b)=>b.length-a.length)[0]});
    }
    window.showBoard=board=>renderSwitchboard(document.getElementById('switchboard'),board);
    const panel=document.getElementById('panel');
    const w={enabled:true,cash:350,byId:{jobs:{count:12,flags:{vance:'poster',end:'tape'}}},on(type,f){window.credits=(ending='crowd')=>f({id:'credits',ending})}};
    w.journey={walking:true,x:2.78,z:10.72};w.distance=()=>0;w.player={down:false};
    w.byId.jobs.crewRoom=true;
    w.byId.crew=crewRoom(w);w.byId.crew.load();
    const stalls=new Stalls({world:w,owned:new Set(),upgrades:{},refills:{add:spot=>spot}});
    w.byId.soakers={shop:()=>stalls.list(),buy:()=>false};
    const overlay=intermission({view:()=>({world:w,pause(){}}),halt(){},resume(){},stats:()=>({evaded:10,stunts:3})});
    overlay.bind(w);
    const stats=()=>({fps:120,frameMs:8.3,width:1152,height:648,outputWidth:1920,outputHeight:1080,
      renderer:'webgpu',auto:true,preset:'balanced'});
    const settings=playerSettings({storage:{get:k=>k==='player'?{text:1.25,caption:1.5,performance:readout}:
      k==='storyBackup'?{cash:300}:k==='sandbox'?{cash:350}:null},view:()=>({world:{field:{}},stats}),
      config:{graphics:{detail:1},tracing:true},
      radio:{volume:1},surroundings:{channels(){}}});
    window.setText=(text,caption=1.5)=>{prefs.text=text;prefs.caption=caption;settings.apply()};
    window.scrollCredits=()=>overlay.pad(13);
    settings.apply();
    const {icon}=await import('./icons.js');
    for(const i of document.querySelectorAll('[data-i]'))i.innerHTML=icon(i.dataset.i);
    document.querySelector('#objective i').innerHTML=icon('jobs',21);
    document.getElementById('loading').hidden=true;
    document.body.className='ready reduced';
    document.addEventListener('pointerdown',e=>window.touchLog?.push(e.target.closest('button,#walkPad')?.id));
    document.addEventListener('keydown',e=>{
      if(!overlay.key(e)&&settings.listen(e.key.toLowerCase(),1,e.repeat))e.preventDefault();
    });
    window.panelFor=name=>{
      document.body.dataset.panel=name;
      panel.hidden=false;
      panel.innerHTML='<div class="headline"><div></div><button id="dismiss" aria-label="Close panel" class="dismiss">'+icon('close',19)+'</button></div>';
      if(name==='guide'){
        panel.insertAdjacentHTML('beforeend','<div class="scroller"><div class="about sect">'+notices()+'</div></div>');
        settings.mount(panel);
      }else{
        const phone=phoneUI({world:()=>w});
        phone.open(panel);phone.focus();
      }
    };
  },process.argv.includes('--meter'));
  // Opacity preserves keyboard access. Also check that hidden controls
  // stay out of hit testing until the player asks for them.
  const controls=await page.evaluate(()=>{
    const body=document.body,el=id=>document.getElementById(id);
    body.dataset.view='roam';body.dataset.travel='walk';
    const visible=id=>el(id).checkVisibility({opacityProperty:true,visibilityProperty:true});
    const simple=['phoneButton','musicButton','radar','hit','leap'].every(visible)&&
      ['radio','help','exitRoam','passport'].every(id=>!visible(id));
    el('roamHud').classList.add('more');
    const more=['radio','help','exitRoam','passport','photo'].every(visible);
    el('roamHud').classList.remove('more');
    el('roamHud').classList.add('single');
    const single=!visible('swap')&&visible('hit');
    el('roamHud').classList.remove('single');
    body.dataset.hud='full';
    const full=visible('radio')&&visible('exitRoam');
    body.classList.add('talking');
    const quiet=['radio','radar','hit','brace','swap','leap'].every(id=>!visible(id));
    body.classList.remove('talking');
    body.dataset.hud='simple';
    const inert=getComputedStyle(el('exitRoam')).pointerEvents==='none';
    el('exitRoam').focus();
    const focus=visible('exitRoam')&&getComputedStyle(el('exitRoam')).outlineStyle!=='none';
    el('exitRoam').blur();
    return {simple,more,single,full,quiet,inert,focus};
  });
  assert.deepEqual(controls,{simple:true,more:true,single:true,full:true,quiet:true,inert:true,focus:true});
  const passport=page.locator('#passport');
  const count=await page.locator('#passportCount').textContent();
  assert.equal(await page.getByRole('button',{name:'Festival passport and fast travel '+count,exact:true}).count(),1);
  await page.locator('#passportCount').evaluate(e=>e.textContent='3 / 16');
  assert.match(await passport.ariaSnapshot(),/fast travel 3 \/ 16/);
  await page.locator('#passportCount').evaluate((e,s)=>e.textContent=s,count);
  const layouts=process.argv.includes('--short')?[[420,240],[480,270]]:
    [[568,320],[320,568],[360,640],[375,667],[667,375],[740,360],[844,390],[390,844],
    [414,896],[768,1024],[817,585],[1280,720],[2560,1080],[3840,2160]];
  for(const [width,height] of layouts)for(const size of [2,1.5,1.25,1.1,1]){
    await page.evaluate(size=>setText(size),size);
    await page.setViewportSize({width,height});
    const capture=name=>shot(out+'/opening-ui-'+width+'-'+size+'-'+name+'.png');
    const contrast=await page.evaluate(()=>{
      // Composite the translucent background over white, the worst case
      // for these light foregrounds. WCAG relative luminance uses sRGB.
      const rgb=value=>value.match(/[0-9.]+/g).map(Number);
      const luminance=a=>a.slice(0,3).reduce((sum,v,i)=>{
        const c=v/255;
        return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
      },0);
      return ['#spoken p','#spoken strong','#subtitle p','#subtitle .speaker','#objective span','#firstStep'].map(sel=>{
        const el=document.querySelector(sel),fg=getComputedStyle(el).color;
        const bg=el.closest('#subtitle,#spoken,#objective,#firstStep');
        if(sel==='#firstStep')el.textContent='Move';
        const color=rgb(getComputedStyle(bg).backgroundColor),alpha=color[3]??1;
        const ratio=(luminance(rgb(fg))+.05)/(luminance(color.map(v=>v*alpha+255*(1-alpha)))+.05);
        return [sel,Number(ratio.toFixed(2))];
      });
    });
    console.log('Layout',width,height,size,'Contrast',contrast);
    for(const [selector,ratio] of contrast)assert(ratio>=4.5,selector);
    const layout=await page.evaluate(()=>{
      const el=id=>document.getElementById(id);
      document.body.dataset.view='roam';
      delete document.body.dataset.panel;
      el('district').textContent='Festival Gate';el('route').textContent='12 m';
      el('objective').hidden=false;el('options').hidden=true;
      el('objective').querySelector('strong').textContent='One Two, One Two';
      el('objective').querySelector('span').textContent='Talk to Dre';
      const rect=id=>el(id).getBoundingClientRect();
      const place=rect('location'),job=rect('objective');
      const separate=place.bottom<=job.top||place.right<=job.left||place.top>=job.bottom;
      el('options').hidden=false;
      el('objective').querySelector('strong').textContent='Something Blue';
      el('objective').querySelector('span').textContent='Choose how to find all eight crystals before the sweepers do';
      el('spoken').innerHTML='<strong>Mali</strong><p>Follow the gold marks. I’ll pay you when I’ve counted all eight.</p>';
      el('spoken').classList.add('on');
      el('options').innerHTML='<button>Race the sweepers</button><button>Ask Mali to hold them back</button>';
      const objective=rect('objective'),route=rect('location'),spoken=rect('spoken'),options=rect('options');
      const music=rect('musicButton');
      const clear=(objective.left>=music.right||objective.top>=music.bottom)&&objective.bottom<=spoken.top&&(route.bottom<=objective.top||route.right<=objective.left||route.top>=objective.bottom);
      const visible=[...el('options').children].every(b=>{
        const r=b.getBoundingClientRect();
        return r.bottom<=innerHeight&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      });
      el('spoken').classList.remove('on');
      const fixed=options.y===rect('options').y;
      el('spoken').classList.add('on');
      return {separate,clear,visible,fixed};
    });
    await capture('choices');
    assert.deepEqual(layout,{separate:true,clear:true,visible:true,fixed:true},'Large text HUD at '+width);
    const lines=await page.evaluate(size=>{
      const issues=[],el=id=>document.getElementById(id);
      const text='Two of the posters, then him. He holds court up by Lantern Row. Fill the frame, okay? Your feet are the zoom.';
      for(const caption of [1,1.25,1.5]){
        setText(size,caption);
        el('spoken').querySelector('p').textContent=text;
        el('options').hidden=true;
        if(el('spoken').getBoundingClientRect().top<el('objective').getBoundingClientRect().bottom)issues.push(['spoken',caption]);
        el('conversation').hidden=false;
        el('guest').textContent='Toni';el('line').textContent=text;
        const line=el('subtitle').getBoundingClientRect(),leave=el('leave').getBoundingClientRect();
        if(line.top<leave.bottom||line.left<0||line.right>innerWidth||line.bottom>innerHeight)issues.push(['conversation',caption]);
        el('conversation').hidden=true;
      }
      const card=el('objective'),time=card.querySelector('time'),bar=card.querySelector('progress');
      card.querySelector('strong').textContent='The Long Echo';
      const take=card.querySelector('span');
      take.textContent='Recording · west waterfall';
      time.hidden=bar.hidden=false;time.textContent='5 s';bar.value=.35;
      const box=card.getBoundingClientRect(),label=take.getBoundingClientRect(),clock=time.getBoundingClientRect();
      if(card.scrollWidth>card.clientWidth||label.right>clock.left||box.bottom>el('spoken').getBoundingClientRect().top||
        box.left<0||box.right>innerWidth)issues.push(['recording',box.width,label.width]);
      time.hidden=bar.hidden=true;time.textContent='';
      el('spoken').classList.remove('on');
      const panel=el('switchboard'),action=el('interact'),power=el('awareness');
      power.dataset.watch='clear';power.textContent='Backup power';
      el('route').textContent='';
      action.hidden=false;
      for(const hud of ['full','simple'])for(const {title,board,prompt} of circuits){
        document.body.dataset.hud=hud;
        power.hidden=title!=='The Last Set';
        card.querySelector('strong').textContent=title;
        take.textContent=board.text;
        action.querySelector('span').textContent=prompt;
        showBoard(board);
        const b=card.getBoundingClientRect(),a=action.getBoundingClientRect();
        if(panel.scrollWidth>panel.clientWidth+1||b.left<0||b.right>innerWidth||
          b.bottom>a.top||power.getBoundingClientRect().bottom>a.top||a.bottom>innerHeight||a.left<0||a.right>innerWidth||
          !action.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)))
          issues.push(['circuit',hud,title,panel.scrollWidth-panel.clientWidth,Math.ceil(b.bottom-a.top)]);
      }
      showBoard(null);action.hidden=power.hidden=true;
      el('options').hidden=false;
      card.querySelector('strong').textContent='Something Blue';
      take.textContent='Choose how to clear the posters';
      el('options').innerHTML=['Wear the cleaner’s coat','Start a dance diversion','Take the service lane']
        .map((label,i)=>'<button><kbd>'+(i+1)+'</kbd>'+label+'</button>').join('');
      for(const b of el('options').children){
        const r=b.getBoundingClientRect();
        if(r.top<el('objective').getBoundingClientRect().bottom||r.bottom>innerHeight||r.left<0||r.right>innerWidth||
          b.scrollWidth>b.clientWidth||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push(['answer',b.textContent]);
      }
      return issues;
    },size);
    if(lines.length)await capture('overflow');
    assert.deepEqual(lines,[],'Roam HUD at '+width+' / '+size+' '+JSON.stringify(lines));
    await touchTargets(page,width,size);
    await page.evaluate(()=>{document.body.dataset.view='map';panelFor('guide')});
    const nav=page.locator('.preferences button');
    for(let i=0;i<await nav.count();i++){
      await nav.nth(i).click();
      const check=await page.evaluate(()=>{
        const box=document.querySelector('.scroller');
        return [box.scrollWidth-box.clientWidth,...[...box.querySelectorAll('button,select,input')].filter(b=>b.getClientRects().length).filter(b=>!(b.getAttribute('aria-label')||b.innerText||b.labels?.length)).map(b=>b.outerHTML)];
      });
      assert.deepEqual(check,[0]);
    }
    await nav.getByText('Guide',{exact:true}).click();
    const links=page.locator('.notices a');
    assert.equal(await links.count(),5);
    for(const link of await links.all()){
      await link.focus();
      assert(await link.evaluate(async a=>{
        const r=a.getBoundingClientRect();
        return r.height>=44&&a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&
          (await (await fetch(a.href)).text()).length>200;
      }));
    }
    if(size===2)await capture('notices');
    await nav.getByText('Story',{exact:true}).click();
    for(const [name,accept] of [['New game','New game'],['Restore backup','Restore'],['Load story file','Load story']]){
      if(accept==='Load story'){
        const json=await page.evaluate(async()=>{
          const {encodeStory}=await import('./story-file.js');
          return encodeStory({cash:3675,jobs:{done:['sound1','style1','street1']}});
        });
        await page.locator('#storyFile').setInputFiles({name:'story.json',mimeType:'application/json',buffer:Buffer.from(json)});
        await page.locator('#playerConfirm[open]').waitFor();
      }else await page.getByRole('button',{name,exact:true}).click();
      assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Cancel');
      await key('Tab');
      assert.equal(await page.evaluate(()=>document.activeElement.textContent),accept);
      if(name==='New game')await capture('confirm');
      if(accept==='Load story'&&size===2)await capture('load');
      const clipped=await page.locator('#playerConfirm').evaluate(node=>[node,...node.children].filter(el=>
        el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)
        .map(el=>[el.id||el.textContent,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]));
      assert.deepEqual(clipped,[],name+' confirmation at '+width+' / '+size);
      await key('Escape');
    }
    await page.evaluate(()=>{document.body.dataset.view='roam';panelFor('phone')});
    if(height<=450)assert.equal(await page.locator('#phoneButton:visible,#help:visible,#radio:visible').count(),0);
    await capture('phone');
    assert(await page.evaluate(()=>document.activeElement.closest('.phone')!==null&&document.activeElement.getBoundingClientRect().bottom<=innerHeight));
    for(const name of ['Crew room','Shop','Messages','Ledger']){
      await page.getByRole('button',{name,exact:true}).click();
      const check=await page.evaluate(()=>{
        const box=document.querySelector('.phone'),r=document.activeElement.getBoundingClientRect();
        const bounds=box.getBoundingClientRect(),head=document.querySelector('#panel .headline');
        const wallet=head.querySelector('.wallet b');
        const row=document.activeElement.closest('.entry');
        const inView=node=>{
          const b=node.getBoundingClientRect();
          return b.width>0&&b.height>0&&node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
        };
        const balance=wallet?.getBoundingClientRect(),title=head.querySelector('h2').getBoundingClientRect();
        const purchase=!box.matches('.crew,.shop')||wallet?.textContent==='350'&&row&&inView(wallet)&&
          balance.height<parseFloat(getComputedStyle(wallet).fontSize)*1.5&&
          balance.top>=head.getBoundingClientRect().top&&balance.bottom<=bounds.top&&balance.left>=title.right&&
          balance.right<=document.getElementById('dismiss').getBoundingClientRect().left&&['b','em','button'].every(sel=>{
          const node=row.querySelector(sel),b=node.getBoundingClientRect();
          return b.top>=bounds.top-1&&b.bottom<=bounds.bottom+1&&inView(node);
        });
        return [box.scrollWidth-box.clientWidth,box.contains(document.activeElement),
          r.bottom<=innerHeight&&purchase];
      });
      if(name==='Crew room')await capture('crew');
      if(name==='Shop'&&size===2)await capture('shop');
      assert.deepEqual(check,[0,true,true],name+' at '+width+' / '+size);
      await page.locator('#phoneBack').click();
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.app),name);
    }
    await page.evaluate(()=>{document.getElementById('panel').hidden=true;delete document.body.dataset.panel;credits()});
    await key('Tab');
    assert(await page.evaluate(()=>{
      const [section,button]=document.getElementById('intermission').children;
      return document.activeElement===(section.scrollHeight>section.clientHeight?section:button);
    }),'Scrollable credits should be reachable by keyboard');
    await page.keyboard.press('Shift+Tab');
    await capture('credits');
    assert(await page.evaluate(()=>{
      const dialog=document.querySelector('#intermission');
      return dialog.querySelector('button')===document.activeElement&&dialog.clientWidth===dialog.scrollWidth&&dialog.scrollHeight<=dialog.clientHeight;
    }));
    for(const ending of ['crowd','guards','solo']){
      if(ending!=='crowd')await page.evaluate(ending=>credits(ending),ending);
      const section=page.locator('#intermission section');
      assert.match(await section.innerText(),/12 jobs completed.*[\s\S]*Credits and notices/);
      const height=await section.evaluate(el=>el.scrollHeight-el.clientHeight);
      for(let n=0;n<height;n+=70){
        if(ending==='guards')await page.evaluate(()=>scrollCredits());
        else await page.keyboard.press('ArrowDown');
      }
      assert(await section.evaluate(el=>el.scrollWidth===el.clientWidth&&el.scrollTop+el.clientHeight>=el.scrollHeight-1));
      await key('Enter');
      assert(!await page.locator('#intermission').isVisible());
    }
    console.log('Panels and keyboard',width,height);
  }
}
