// node tools/dev/opening.mjs [keys|portrait|landscape|pad|audio|ui] [/tmp]
// The only writes to the game page are simulated controller hardware.
// Route planning reads the same walk mesh as the minimap.
import {open} from '../browser.mjs';
import assert from 'node:assert/strict';
const [device='keys',out='/tmp']=process.argv.slice(2);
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
      }else await start.click();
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
          progress:c?.total>1?c.progress:null,options:!!c?.options,prompt:j.prompt,d,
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
      }else if(s.d>.085)await steer(s.x,s.y,s.d<.37);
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
  const {environmentMix}=await import('./soundscape.js');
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
  for(const id of ['dark','backup','show','all']){
    const ctx=new OfflineAudioContext(2,rate*4,rate),events={};
    mix=environmentMix(ctx);
    for(const k of ['master',...names])slider(k,1);
    effectsAudio({journey:{x:0,z:0,yaw:0},on:(k,f)=>events[k]=f,sounds:{studio:{ctx,output:mix.buses.effects},rally:mix.rally}});
    if(id==='all'){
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
  return {names,levels,peaks};
}

// Isolated, renderer-free panel fixtures for repeatable layout checks.
// The credits fixture has its own event source, never the live game.
async function audit({page,shot,key}){
  const html=await page.evaluate(async()=>await (await fetch('./index.html')).text());
  await page.setContent(html.replace(/<link rel="(?:module)?preload"[^>]*>/g,'').replace(/<script[^>]*>[\s\S]*?<\/script>/g,''));
  await page.evaluate(async()=>{
    const {intermission}=await import('./credits.js');
    const {playerSettings}=await import('./settings.js');
    const {phoneUI}=await import('./phone.js');
    const panel=document.getElementById('panel');
    const w={enabled:true,cash:350,byId:{jobs:{count:12,flags:{vance:'poster',end:'tape'}}},on(type,f){window.credits=()=>f({id:'credits',ending:'crowd'})}};
    const overlay=intermission({view:()=>({world:w,pause(){}}),halt(){},resume(){},stats:()=>({evaded:10,stunts:3})});
    overlay.bind(w);
    const settings=playerSettings({storage:{get:k=>k==='player'?{text:1.25,caption:1.5}:null},view:()=>null,
      radio:{volume:1},surroundings:{channels(){}}});
    settings.apply();
    document.body.className='ready reduced';
    document.addEventListener('keydown',e=>{
      if(!overlay.key(e)&&settings.listen(e.key.toLowerCase(),1,e.repeat))e.preventDefault();
    });
    window.panelFor=name=>{
      document.body.dataset.panel=name;
      panel.hidden=false;
      panel.innerHTML='<div class="headline"><div></div><button aria-label="Close">×</button></div>';
      if(name==='guide'){
        panel.insertAdjacentHTML('beforeend','<div class="scroller"></div>');
        settings.mount(panel);
      }else{
        const phone=phoneUI({world:()=>w});
        phone.open(panel);phone.focus();
      }
    };
  });
  for(const [width,height] of [[1280,720],[390,844],[844,390]]){
    await page.setViewportSize({width,height});
    const capture=name=>shot(out+'/opening-ui-'+width+'-'+name+'.png');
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
    console.log('Contrast',contrast);
    for(const [selector,ratio] of contrast)assert(ratio>=4.5,selector);
    const layout=await page.evaluate(()=>{
      const el=id=>document.getElementById(id);
      document.body.dataset.view='roam';
      delete document.body.dataset.panel;
      el('district').textContent='Festival Gate';el('route').textContent='12 m';
      el('objective').hidden=el('options').hidden=false;
      el('objective').querySelector('strong').textContent='Something Blue';
      el('objective').querySelector('span').textContent='Pick a search on your phone or turn and choose';
      el('spoken').innerHTML='<strong>Mali</strong><p>Follow the gold marks. I’ll pay you when I’ve counted all eight.</p>';
      el('spoken').classList.add('on');
      el('options').innerHTML='<button>Race the sweepers</button><button>Ask Mali to hold them back</button>';
      const rect=id=>el(id).getBoundingClientRect();
      const objective=rect('objective'),route=rect('location'),spoken=rect('spoken'),options=rect('options');
      const clear=objective.bottom<=spoken.top&&(route.bottom<=objective.top||route.right<=objective.left||route.top>=objective.bottom);
      const visible=[...el('options').children].every(b=>{
        const r=b.getBoundingClientRect();
        return r.bottom<=innerHeight&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      });
      el('spoken').classList.remove('on');
      const fixed=options.y===rect('options').y;
      document.body.dataset.view='map';
      return {clear,visible,fixed};
    });
    assert.deepEqual(layout,{clear:true,visible:true,fixed:true},'Large text HUD at '+width);
    await page.evaluate(()=>panelFor('guide'));
    const nav=page.locator('.preferences button');
    for(let i=0;i<await nav.count();i++){
      await nav.nth(i).click();
      const check=await page.evaluate(()=>{
        const box=document.querySelector('.scroller');
        return [box.scrollWidth-box.clientWidth,...[...box.querySelectorAll('button,select,input')].filter(b=>b.getClientRects().length).filter(b=>!(b.getAttribute('aria-label')||b.innerText||b.labels?.length)).map(b=>b.outerHTML)];
      });
      assert.deepEqual(check,[0]);
    }
    await nav.getByText('Story',{exact:true}).click();
    await page.getByRole('button',{name:'New game'}).click();
    await key('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'New game');
    await capture('confirm');
    await key('Escape');
    await page.evaluate(()=>panelFor('phone'));
    await capture('phone');
    assert(await page.evaluate(()=>document.activeElement.closest('.phone')!==null&&document.activeElement.getBoundingClientRect().bottom<=innerHeight));
    await page.evaluate(()=>{document.getElementById('panel').hidden=true;credits()});
    await key('Tab');
    await capture('credits');
    assert(await page.evaluate(()=>{
      const dialog=document.querySelector('#intermission');
      return dialog.querySelector('button')===document.activeElement&&dialog.clientWidth===dialog.scrollWidth&&dialog.scrollHeight<=dialog.clientHeight;
    }));
    await key('Enter');
    assert(!await page.locator('#intermission').isVisible());
    console.log('Panels and keyboard',width,height);
  }
}
