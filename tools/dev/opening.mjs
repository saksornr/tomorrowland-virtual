// node tools/dev/opening.mjs [keys|portrait|landscape|pad|audio|ui|load] [/tmp]
// The only writes to the game page are simulated controller hardware.
// Route planning reads the same walk mesh as the minimap.
import {open} from '../browser.mjs';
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
  const game=await open({page:'settings.js',touch:true});
  try{await audit(game);assert.deepEqual(game.errors,[])}finally{await game.close()}
  process.exit(0);
}
if(device==='audio'){
  const game=await open({page:'settings.js'});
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
let stick=false,previousTouch;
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
  if(pad){
    for(const pressed of [true,false]){
      await page.evaluate(([i,p])=>controller.buttons[i]={pressed:p,value:+p},[index,pressed]);
      await g.frames(2);
    }
  }else if(touch)await page.locator(selector).tap({timeout:45000});
  else await g.key(key);
}
try{
  if(pad)await page.evaluate(()=>{
    window.controller={connected:true,mapping:'standard',index:0,axes:[0,0,0,0],
      buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    navigator.getGamepads=()=>[controller];
    dispatchEvent(new Event('gamepadconnected'));
  });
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
  controls.mount(panel);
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
  return {names,levels,peaks,rise,taps,silence,gates};
}

// Isolated, renderer-free panel fixtures for repeatable layout checks.
// The credits fixture has its own event source, never the live game.
async function audit({page,shot,key}){
  const html=await page.evaluate(async()=>await (await fetch('./index.html')).text());
  await page.setContent(html.replace(/<link rel="(?:module)?preload"[^>]*>/g,'').replace(/<script[^>]*>[\s\S]*?<\/script>/g,''));
  await page.evaluate(async()=>{
    const {intermission,notices}=await import('./credits.js');
    const {playerSettings,prefs}=await import('./settings.js');
    const {phoneUI}=await import('./phone.js');
    const {crewRoom}=await import('./crew-room.js');
    const panel=document.getElementById('panel');
    const w={enabled:true,cash:350,byId:{jobs:{count:12,flags:{vance:'poster',end:'tape'}}},on(type,f){window.credits=(ending='crowd')=>f({id:'credits',ending})}};
    w.journey={walking:true,x:2.78,z:10.72};w.distance=()=>0;w.player={down:false};
    w.byId.jobs.crewRoom=true;
    w.byId.crew=crewRoom(w);w.byId.crew.load();
    const overlay=intermission({view:()=>({world:w,pause(){}}),halt(){},resume(){},stats:()=>({evaded:10,stunts:3})});
    overlay.bind(w);
    const settings=playerSettings({storage:{get:k=>k==='player'?{text:1.25,caption:1.5}:null},view:()=>null,
      radio:{volume:1},surroundings:{channels(){}}});
    window.setText=(text,caption=1.5)=>{prefs.text=text;prefs.caption=caption;settings.apply()};
    window.scrollCredits=()=>overlay.pad(13);
    settings.apply();
    const {icon}=await import('./icons.js');
    for(const i of document.querySelectorAll('[data-i]'))i.innerHTML=icon(i.dataset.i);
    document.getElementById('loading').hidden=true;
    document.body.className='ready reduced';
    document.addEventListener('keydown',e=>{
      if(!overlay.key(e)&&settings.listen(e.key.toLowerCase(),1,e.repeat))e.preventDefault();
    });
    window.panelFor=name=>{
      document.body.dataset.panel=name;
      panel.hidden=false;
      panel.innerHTML='<div class="headline"><div></div><button aria-label="Close">×</button></div>';
      if(name==='guide'){
        panel.insertAdjacentHTML('beforeend','<div class="scroller"><div class="about sect">'+notices()+'</div></div>');
        settings.mount(panel);
      }else{
        const phone=phoneUI({world:()=>w});
        phone.open(panel);phone.focus();
      }
    };
  });
  for(const [width,height] of [[844,390],[390,844],[1280,720],[2560,1080],[3840,2160]])for(const size of [2,1.5,1.25,1.1,1]){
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
      el('objective').querySelector('span').textContent='Pick a search on your phone or turn and choose';
      el('spoken').innerHTML='<strong>Mali</strong><p>Follow the gold marks. I’ll pay you when I’ve counted all eight.</p>';
      el('spoken').classList.add('on');
      el('options').innerHTML='<button>Race the sweepers</button><button>Ask Mali to hold them back</button>';
      const objective=rect('objective'),route=rect('location'),spoken=rect('spoken'),options=rect('options');
      const clear=objective.bottom<=spoken.top&&(route.bottom<=objective.top||route.right<=objective.left||route.top>=objective.bottom);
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
      el('options').hidden=false;
      el('spoken').classList.remove('on');
      el('objective').querySelector('span').textContent='Choose how to clear the posters';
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
    assert.deepEqual(lines,[],'Subtitles and three choices at '+width+' / '+size+' '+JSON.stringify(lines));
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
    await page.getByRole('button',{name:'New game'}).click();
    await key('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'New game');
    assert(await page.locator('#playerConfirm').evaluate(el=>el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth));
    await capture('confirm');
    await key('Escape');
    await page.evaluate(()=>panelFor('phone'));
    await capture('phone');
    assert(await page.evaluate(()=>document.activeElement.closest('.phone')!==null&&document.activeElement.getBoundingClientRect().bottom<=innerHeight));
    for(const name of ['Crew room','Messages','Ledger']){
      await page.getByRole('button',{name,exact:true}).click();
      const check=await page.evaluate(()=>{
        const box=document.querySelector('.phone'),r=document.activeElement.getBoundingClientRect();
        const price=document.activeElement.closest('.entry')?.querySelector('em')?.getBoundingClientRect();
        const first=box.querySelector('.entry b')?.getBoundingClientRect();
        return [box.scrollWidth-box.clientWidth,box.contains(document.activeElement),
          r.bottom<=innerHeight&&(!price||price.bottom<=box.getBoundingClientRect().bottom&&first.top>=box.getBoundingClientRect().top)];
      });
      assert.deepEqual(check,[0,true,true],name+' at '+width+' / '+size);
      if(name==='Crew room')await capture('crew');
      await page.locator('#phoneBack').click();
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.app),name);
    }
    await page.evaluate(()=>{document.getElementById('panel').hidden=true;credits()});
    await key('Tab');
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
