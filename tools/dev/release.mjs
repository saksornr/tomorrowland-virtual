// node tools/dev/release.mjs street4 keys /tmp
// Load a briefing, read the minimap and the current step, play via inputs only.
import assert from 'node:assert/strict';
import {readdirSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {join,extname,relative,sep} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {open,connectPad} from '../browser.mjs';
import {story,contracts} from '../../dist/missions.js';
import {entrance} from '../../dist/routes.js';

const [job,argument,folder]=process.argv.slice(2).filter(arg=>!arg.startsWith('--'));
const device=argument??'keys';
const utility=['platform','update'].includes(job);
const out=(utility?argument:folder)??'/tmp';

const file=suffix=>join(out,job+'-'+(utility?'':device+'-')+suffix);
const root=fileURLToPath(new URL('../../',import.meta.url));
const sha=body=>createHash('sha256').update(body).digest('hex');
const cache='public, max-age=0, must-revalidate';
if(job==='manifest'){
  const dir=argument??join(root,'dist');
  // Include ignored and stray files too. A clean export must match byte for byte.
  const files=[];
  for(const entry of readdirSync(dir,{recursive:true,withFileTypes:true})){
    if(entry.isDirectory())continue;
    const name=relative(dir,join(entry.parentPath,entry.name)).split(sep).join('/');
    assert(entry.isFile()&&!/[\r\n\t]/.test(name),'Unexpected release entry '+name);
    files.push(name);
  }
  for(const name of files.sort()){
    const bytes=readFileSync(join(dir,name));
    console.log([sha(bytes),bytes.length,name].join('\t'));
  }
  // Flush the manifest even when stdout is piped through a slow reader.
  await new Promise(resolve=>process.stdout.write('',resolve));
  process.exit(0);
}
mkdirSync(out,{recursive:true});
if(job==='update'){
  await update();
  process.exit(0);
}
if(job==='platform'){
  await platform();
  process.exit(0);
}
const touch=['touch','swap'].includes(device);
const all=[...story,...contracts];
const def=all.find(d=>d.id===job);
assert(def&&['keys','pad','touch','swap'].includes(device),'Expected a job ID and keys, touch, pad or swap');
const done=[];
function prerequisites(d){
  for(const id of d.needs??[])if(!done.includes(id)){
    prerequisites(all.find(j=>j.id===id));done.push(id);
  }
}
prerequisites(def);
const checkpoint={job,id:'briefing',at:entrance,elapsed:0,skipped:0,route:null,end:null};
const saved={cash:250,jobs:{done,seed:1,flags:done.includes('sound3')?{vance:'poster'}:{},checkpoint}};
const choices={cable:'spare',feed:'local',drum:'badge',debt:'tips',vance:'poster',source:'cover',valve:'archive',
  gems:'steady',pattern:'sea',garden:'roots',floor:'fight',class:'new',paint:'lane',colour:'show',
  soup:'walk',fare:'line',broadcast:'edit',generator:'crew',load:'cart',backup:'solo',end:'tape',
  transmitter:'weather',relay:'sunrise',costume:'mend',parade:'pool',evacuation:'porters',convoy:'market'};
const gpu=process.argv.includes('--gpu'),renderer=gpu?'webgpu':'webgl';
const size=process.argv.includes('--portrait')?[390,844]:touch?[844,390]:[760,428];
const game=await open({page:'mark.svg',size,quality:'0',motion:false,touch,gpu,
  storage:{tracing:false,sandbox:process.argv.includes('--resume')?JSON.parse(readFileSync(file('save.json'))):saved,player:{scale:.5}}});
const {page}=game;
const shot=name=>game.shot(file(name+'.png'));
try{
  await page.addInitScript(()=>{
    let seed=29;
    Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
  });
  // Step the browser clock between inputs. Even with software rendering
  // the game's own animation callbacks, physics and input polling run.
  const fast=!process.argv.includes('--realtime');
  const tick=ms=>fast?page.clock.fastForward(ms):page.waitForTimeout(ms);
  if(fast)await page.clock.install();
  await page.goto(game.url+'?debug&renderer='+renderer+'#roam/sunset');
  await page.waitForFunction(()=>globalThis.tmr?.world?.enabled&&document.body.classList.contains('ready'),null,{timeout:120000});
  assert.equal(await page.locator('#island').getAttribute('data-renderer'),renderer);
  if(fast)await page.clock.pauseAt(await page.evaluate(()=>Date.now()+5000));
  const cdp=await page.context().newCDPSession(page);
  let input=device==='swap'?'pad':device;
  const pad=input==='pad'&&await connectPad(game,fast?()=>tick(60):undefined);
  await page.evaluate(async()=>{
    window.planRoute=(await import('./directions.js')).directions(tmr.journey.field);
    // Read on the result event, even if slow graphics delay the next draw.
    tmr.world.on('job',e=>{
      if(e.state==='done')window.oldActions=[...document.querySelectorAll(
        '#interact:not([hidden]),#beacon.on,#objective:not([hidden]),#options:not([hidden])')].map(el=>el.id);
    });
  });
  const held=new Set(),recorded=new Set(),boards=new Set();
  let stick;
  async function move(x=0,y=0,slow=false){
    const norm=Math.hypot(x,y)||1;
    x/=norm;y/=norm;
    if(input==='pad'){
      await page.evaluate(([x,y,slow])=>{
        const k=slow?.72:1;
        controller.axes=[k*x,k*y,0,0];
        controller.buttons[10].pressed=!!(x||y)&&!slow;
      },[x,y,slow]);
    }else if(input==='touch'){
      if(!x&&!y&&!stick)return;
      const k=slow?.2:.37;
      if(stick&&Math.hypot(x*k-stick.x,y*k-stick.y)<.018)return;
      const r=await page.locator('#walkPad').boundingBox();
      const point=(x,y)=>({x:r.x+r.width*(.5+x),y:r.y+r.height*(.5+y)});
      const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      if(!stick)await send('touchStart',[point(0,0)]);
      stick=(x||y)&&{x:x*k,y:y*k};
      await send(stick?'touchMove':'touchEnd',stick?[point(stick.x,stick.y)]:[]);
    }else{
      const keys=new Set();
      if(Math.abs(x)>.38)keys.add(x>0?'d':'a');
      if(Math.abs(y)>.38)keys.add(y>0?'s':'w');
      if(!slow&&(keys.size||fast))keys.add('Shift');
      for(const k of held)if(!keys.has(k)){await page.keyboard.up(k);held.delete(k)}
      for(const k of keys)if(!held.has(k)){await page.keyboard.down(k);held.add(k)}
    }
  }
  async function press(key,index,selector){
    if(input==='pad'){
      await pad(index);
    }else if(input==='touch'){
      const point=await page.evaluate(sel=>{
        const el=document.querySelector(sel);
        if(!el)return;
        const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
        return el.contains(document.elementFromPoint(x,y))&&[x,y];
      },selector);
      if(point)await page.touchscreen.tap(...point);
    }else await page.keyboard.press(key);
  }
  let last='',since=0,previous,side=1,captured=false,leg=0,step,log=0,started=Date.now();
  // Let a real draw catch up after a timer or input advances the story.
  async function paint(selector){
    for(let i=0;i<900;i++){
      if(await page.locator(selector).first().isVisible())return;
      await tick(20);await page.waitForTimeout(60);
    }
    throw Error('Missing '+selector);
  }
  for(;;){
    const s=await game.run(read,{choices,job,leg});
    if(s.done){await move();break}
    assert.equal(s.id,job);
    if(step!==s.step){
      leg=0;step=s.step;previous=null;started=Date.now();
      writeFileSync(file('save.json'),await page.evaluate(()=>localStorage.getItem('tmr.sandbox')));
    }
    if(s.circuit&&!boards.has(s.step)){
      await move();
      await paint('#switchboard:not([hidden])');
      const board=await page.locator('#switchboard').evaluate(el=>({
        lamps:[...el.children].map(row=>[...row.querySelectorAll('.lit')].map(l=>l.textContent).join('')),
        label:el.getAttribute('aria-label'),
        fits:el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().left>=0&&
          el.getBoundingClientRect().right<=innerWidth&&el.getBoundingClientRect().bottom<innerHeight
      }));
      assert.deepEqual(board.lamps,[s.circuit.lit,s.circuit.goal]);
      assert(board.label?.includes('lamp'));
      assert(board.fits);
      await shot(s.step+'-switches');boards.add(s.step);
      continue;
    }
    if(s.recording?.rolling&&s.recording.left<=5&&s.recording.left>1&&!recorded.has(s.step)){
      // Play muted. Look for the cue on an actual frame, including during
      // the radio lines. The browser clock can run ahead of the renderer.
      await paint('#objective[data-mood="mint"] span:text-is("Recording · '+s.recording.name+'")');
      const visible=await page.locator('#objective').evaluate(el=>{
        const title=el.querySelector('span'),time=el.querySelector('time'),bar=el.querySelector('progress');
        if(!title.getClientRects().length||!title.textContent.startsWith('Recording · '))return;
        return {text:title.textContent,time:time.textContent,progress:bar.value,
          fits:el.scrollWidth<=el.clientWidth&&title.getBoundingClientRect().right<=time.getBoundingClientRect().left+1,
          cue:!!el.querySelector('i svg')&&!time.hidden&&!bar.hidden&&!el.classList.contains('late'),
          quiet:document.getElementById('interact').hidden&&!document.getElementById('beacon').classList.contains('on')};
      });
      if(visible){
        assert.equal(visible.text,'Recording · '+s.recording.name);
        assert.match(visible.time,/^[1-7] s$/);
        assert(visible.fits&&visible.cue&&visible.quiet&&visible.progress>0&&visible.progress<1,JSON.stringify(visible));
        await shot(s.step+'-recording');
        recorded.add(s.step);
      }
    }
    assert(Date.now()-started<200000,'No step change '+JSON.stringify(s));
    if(device==='swap'&&input==='pad'&&s.step!=='briefing'){
      await page.evaluate(()=>{
        controller.connected=false;
        dispatchEvent(new Event('gamepaddisconnected'));
      });
      await tick(60);
      assert.match(await page.locator('#intermission[open]').innerText({timeout:3000}),/disconnected/);
      await shot('unplug');
      await page.keyboard.press('Enter');input='keys';
      assert.equal(await page.locator('#intermission').isVisible(),false);
    }else if(device==='swap'&&input==='keys'&&s.option>=0){
      await move();await page.keyboard.up('Shift');held.clear();input='touch';
    }
    const change=[s.step,s.kind,s.progress,s.objective,s.reason].join('/');
    if(change!==last||s.time-log>12){
      console.log(input,change,s.at,s.target,s.prompt,s.time.toFixed(2));
      if(change!==last)since=s.time;
      last=change;log=s.time;
    }
    assert(s.time-since<75&&s.time<900&&s.fails<3,JSON.stringify(s));
    if(!previous||Math.hypot(previous.at[0]-s.at[0],previous.at[1]-s.at[1])>.32||s.d<.18||s.wait||s.use)previous=s;
    if(s.reason||s.wait)await move();
    else if(s.kind==='brawl'&&s.d<.2){
      await move(s.x,s.y,true);
      await press('f',7,'#hit');
    }
    else if(s.option>=0){
      await move();
      await paint('#options button');
      if(!captured){
        await shot('options');captured=true;
      }
      await press(String(s.option+1),[14,15,13,12][s.option],'#options button:nth-child('+(s.option+1)+')');
    }else if(s.use){
      await move();await press('e',2,'#interact');
    }else if(s.boat){
      if(s.bend)leg=3;
      await move(s.x,s.y);
    }else if(s.bend){leg++;await move()}
    else if(s.time-previous.time>3.4){
      console.log('Detour',s.at,s.target);
      await move(side*s.y,-side*s.x);side*=-1;previous=null;
      await tick(250);await tick(180);
    }else if(s.d>s.reach)await move(s.x,s.y,s.slow);
    else await move();
    await tick(s.boat?100:s.d>.65&&input==='keys'?165:98);
  }
  const result=await page.evaluate(()=>JSON.parse(localStorage.getItem('tmr.sandbox')).jobs);
  assert.deepEqual(result.done,[...done,job]);
  assert.equal(result.checkpoint,null);
  assert.equal(result.stats.skipped,0);
  assert.deepEqual(await page.evaluate(()=>window.oldActions),[],'Old controls remained on the result frame');
  if(job==='street2'&&!process.argv.includes('--resume'))assert.deepEqual([...recorded],['fountain','waterfall','wheel']);
  if(job==='finale'){
    await paint('#intermission[open]');
    assert.equal(result.ending,'solo');
    await shot('credits');
    await press('Enter',0,'#intermission button');
    assert.equal(await page.locator('#intermission').isVisible(),false);
  }
  await tick(110);
  // A key press can advance the job while the GPU is still painting
  // an earlier location. Capture the player at the actual finish.
  for(let i=0;;i++){
    if(await game.run(({world:w,journey:j})=>{
      const rendered=w.U.playerLine.value;
      return Math.hypot(rendered.x-j.x,rendered.z-j.z)<.016;
    }))break;
    assert(i<600,'The renderer never reached the end of the route');
    await tick(20);await page.waitForTimeout(60);
  }
  await shot('done');
  assert.deepEqual(game.errors,[]);
  console.log('PASS',job,device,result.flags,result.stats);
}catch(error){await shot('failure');throw error}
finally{console.log('browser errors',game.errors);await game.close()}

function read({world:w,journey:j},{choices,job,leg}){
  const jobs=w.byId.jobs,c=jobs.current,a=jobs.active;
  if(!c)return {done:jobs.completed.includes(job)};
  const d=a.data,kind=d.do,prompt=j.prompt??'',at=[j.x,j.z],time=w.time;
  const gap=t=>Math.hypot(t.x-j.x,t.z-j.z);
  const state={id:c.id,step:d.checkpoint,kind,objective:c.objective,reason:c.reason,fails:a.fails,
    progress:c.total>1?c.progress:null,recording:c.recording,prompt,at,time};
  if(c.state==='failed')return state;
  let t=c.target,use=prompt==='Next'&&a.talk.active&&a.talk.left>.35,wait=false,reach=.072;
  if(c.options){
    const option=kind==='deduce'?d.answers.findIndex(o=>!o[1]):d.options.findIndex(o=>o.value===choices[d.flag]);
    if(option<0)throw Error('Missing answer '+d.flag);
    return {...state,option};
  }
  if(kind==='ferry'){
    if(j.mode==='boat'){
      if(c.progress&&j.near?.port===d.to)return {...state,use:true};
      const bend={x:12,z:17};
      if(c.progress&&leg!==3&&gap(bend)>1.4)t=bend;
      const delta=Math.atan2(j.x-t.x,j.z-t.z)-j.heading;
      const angle=Math.atan2(Math.sin(delta),Math.cos(delta));
      return {...state,boat:true,bend:c.progress&&gap(bend)<=1.4,d:gap(t),target:[t.x,t.z],
        x:Math.abs(angle)<.08?0:-angle*2,y:Math.abs(angle)>.7?0:-1};
    }
    if(j.near?.port===d.from)use=true;
    else if(leg<2){
      t=[{x:17.75,z:2.28},{x:18.8,z:2.6}][leg];
      state.bend=gap(t)<.15;
    }
  }
  if(kind==='procession'&&d.checkpoint==='pool'&&leg<3){
    // Keep the tail of the line west of the first sprinkler.
    t=[{x:-1.4,z:9.32},{x:-1.52,z:8.79},{x:-1.81,z:7.84}][leg];
    state.bend=gap(t)<.095;
  }
  if(kind==='soundcheck')t={x:d.to[0],z:d.to[1]};
  if(kind==='ride')t={x:d.near[0]+2.4,z:d.near[1]};
  if(kind==='identify')t=[...a.crew].find(o=>o.id===d.who);
  if(kind==='tune'&&!t)t={x:d.of[0],z:d.of[1]};
  if(d.checkpoint==='bearing'&&j.x>-4.9&&j.x<-3.5&&j.z>8.2)t={x:-4.75,z:8.02};
  if(kind==='circuit'){
    // Follow the visible route. Guessing from the first unlit output can
    // immediately undo a valid throw when two levers share a light.
    state.circuit=c.circuit;
    if(!t)wait=true;
    else{
      const i=d.items.findIndex(([x,z])=>x===t.x&&z===t.z);
      if(i<0)throw Error('Missing switch on route');
      use=prompt.startsWith('ABCD'[i]+' · flip');
    }
  }
  if(kind==='escort'){
    const who=[...a.crew].find(o=>o.id===d.who);
    wait=who&&gap(who)>.62&&!c.objective.startsWith('Meet ');
  }
  if(kind==='sneak')wait=c.objective.startsWith('Freeze');
  if(kind==='follow'){reach=1.52;wait=t&&gap(t)<1.52}
  if(kind==='span')reach=.15;
  if(kind==='hold')reach=.12;
  if(kind==='protect')reach=.03;
  const dist=t?gap(t):0;
  if(t&&dist<.42&&(/^(Talk to |Ask |Throw a cup of water|Take the photo|Turn to face |Signal the all-clear|Lift the crate|Test the mic|Dance$)/.test(prompt)||prompt&&prompt===d.verb))use=true;
  const path=dist>.31?planRoute(j,{x:t.x,z:t.z,id:t.x+','+t.z,range:.6})?.dots:null;
  const [x,z]=path?.find(([x,z])=>Math.hypot(x-j.x,z-j.z)>.16)??[t?.x??j.x,t?.z??j.z];
  const cos=Math.cos(j.yaw),sin=Math.sin(j.yaw),bearing=Math.atan2(z-j.z,x-j.x);
  let dx=x-j.x,dz=z-j.z;
  const car=w.byId.vehicles.nearest(j.x,j.z,.49,v=>!v.spec.sea&&Math.abs(v.y-j.y)<.12);
  for(const offset of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8]){
    const angle=bearing+offset*Math.PI/8,ux=Math.cos(angle),uz=Math.sin(angle);
    let clear=true,y=j.y;
    for(let n=.012;n<=Math.min(.16,dist);n+=.012){
      const x=j.x+ux*n,z=j.z+uz*n;
      if(!j.field.valid(x,z,y)||car&&dist>.36&&car.gap(x,z)<Math.min(.038,car.gap(j.x,j.z))-.001){clear=false;break}
      y=j.field.floor(x,z);
    }
    if(clear){dx=ux;dz=uz;break}
  }
  const slow=kind!=='chase'&&(dist<.35||kind==='procession'||kind==='follow'&&dist<2);
  return {...state,wait,use,d:dist,reach,slow,x:cos*dx-sin*dz,y:sin*dx+cos*dz,target:t&&[t.x,t.z]};
}

// Run against the actual page. Change only the browser or its network.
async function platform(){
  // The headless shell disables the page cache. Use full Chromium with
  // the shared launcher's slot and software adapter, and allow restores.
  const {chromium}=createRequire(import.meta.url)('playwright'),launch=chromium.launch;
  chromium.launch=function(options){return launch.call(this,{...options,channel:'chromium',ignoreDefaultArgs:['--disable-back-forward-cache']})};
  const g=await open({page:'mark.svg',size:[844,390],quality:'0',motion:false,
    storage:{station:'radio',tracing:false,player:{scale:.5},sandbox:{cash:300,jobs:{done:['sound1']}}}})
    .finally(()=>{chromium.launch=launch});
  const {page:p,url}=g,context=p.context(),base=url+'?debug&renderer=webgl',roam=base+'#roam/sunset';
  const ready=()=>p.waitForFunction(()=>window.tmr?.world?.enabled&&document.body.classList.contains('ready'),null,{timeout:120000});
  p.setDefaultNavigationTimeout(120000);
  const log=[],key=k=>p.keyboard.press(k);
  p.on('pageerror',e=>log.push(e.message));
  const check=async(re,sel='#saveWarning')=>{
    const el=p.locator(sel);
    await el.waitFor({state:'visible',timeout:10000});
    assert.match(await el.textContent(),re);
  };
  const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('tmr.sandbox')));
  async function download(){
    const cash=await p.evaluate(()=>tmr.world.cash);
    await p.locator('#help').focus();
    await key('Enter');
    await p.getByRole('button',{name:'Story',exact:true}).click();
    const pending=p.waitForEvent('download');
    await p.locator('#downloadStory').click();
    const content=readFileSync(await (await pending).path(),'utf8');
    const {decodeStory}=await import('../../dist/story-file.js');
    assert.equal(decodeStory(content)?.cash,cash,'Download must contain the current story');
    await key('Escape');
    assert(await p.locator('#panel').isHidden());
  }
  const walk=async()=>{
    const pos=await p.evaluate(()=>[tmr.journey.x,tmr.journey.z]);
    await p.keyboard.down('w');
    await p.waitForFunction(([x,z])=>Math.hypot(x-tmr.journey.x,z-tmr.journey.z)>.05,pos,{timeout:120000,polling:200});
    await p.keyboard.up('w');
  };
  try{
    await p.addInitScript(()=>{
      window.restored=false;
      addEventListener('pageshow',e=>window.restored=e.persisted);
      if(location.search.includes('blocked'))Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}});
      window.audio=[];
      window.AudioContext=class extends AudioContext{
        constructor(...args){super(...args);audio.push(this)}
      };
      let seed=231;
      Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
    });
    for(const asset of ['hud.css','app.js','settings.js']){
      await p.route('**/'+asset,r=>r.abort(),{times:1});
      await p.goto(base);
      await check(/load/i,'#loadProblem');
      await key('Escape');await check(/load/i,'#loadProblem');
      console.log('Download failed safely:',asset);
    }
    await p.route('**/people.bin',r=>r.abort(),{times:1});
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    await p.route('**/terrain.webp',async r=>{await gate;await r.continue()},{times:1});
    await p.locator('#loadProblem button').click({noWaitAfter:true});
    await p.waitForSelector('#loadProblem:not([open])',{state:'attached'});
    await p.waitForSelector('#loading:visible');
    release();
    await p.waitForSelector('.ready #storyStart',{timeout:120000});
    await p.locator('#storyStart').click();
    await ready();
    await p.waitForFunction(()=>document.querySelector('#island').dataset.people==='basic');
    await walk();
    const cp=(await save()).jobs.checkpoint;
    assert.equal(cp.job,'style1');
    // The dev server sends no-store on the page and on its fetches.
    // Chromium evicts that combination before Back can restore the game.
    await p.route(u=>u.pathname==='/',async r=>{
      const response=await r.fetch();
      await r.fulfill({response,headers:{...response.headers(),'cache-control':cache}});
    },{times:1});
    await p.reload();await ready();
    await p.waitForFunction(()=>document.querySelector('#island').dataset.people==='ready');
    await p.waitForLoadState('networkidle');
    assert.equal(await p.evaluate(()=>tmr.world.byId.jobs.current.id),cp.job);
    console.log('Retry, slow scene, missing people, movement, checkpoint and reload passed');
    // A real cross-document history traversal in each direction.
    await p.goto(url+'mark.svg');
    await p.goBack({waitUntil:'commit'});await ready();
    const cached=await p.evaluate(()=>restored);
    console.log('Back restored from page cache:',cached);
    assert(cached,'Back reloaded the page instead of resuming it');
    await check(/paused/i,'#intermission');
    await p.goForward({waitUntil:'commit'});
    // A restored page receives pageshow without a second load event.
    await p.waitForFunction(()=>location.pathname==='/mark.svg'&&document.documentElement.localName==='svg',null,{polling:100});
    console.log('Forward returned to the icon. Cached:',await p.evaluate(()=>restored));
    await p.goBack({waitUntil:'commit'});await ready();
    assert(await p.evaluate(()=>restored));
    await check(/paused/i,'#intermission');await key('Enter');
    await walk();
    console.log('Second Back resumed the game and movement passed');

    const tab=await context.newPage();
    await tab.goto(url+'mark.svg');
    const changed={cash:520,jobs:{done:['sound1','style1']}};
    await tab.evaluate(s=>localStorage.setItem('tmr.sandbox',JSON.stringify(s)),changed);
    await tab.close();await p.bringToFront();
    if(await p.locator('#intermission').isVisible())await key('Enter');
    await check(/another tab/i);
    await key('Escape');
    assert.deepEqual(await save(),changed);
    await p.reload();await p.waitForSelector('.ready #storyStart',{timeout:120000});
    await key('r');await ready();
    assert.equal(await p.evaluate(()=>tmr.world.cash),520);
    await p.evaluate(()=>localStorage.clear());
    await key('Escape');
    await check(/cleared/);
    assert.deepEqual((await save()).jobs.done,changed.jobs.done);
    console.log('Another writer, stale leave, reload and clear passed');

    await key('r');await ready();
    await p.evaluate(()=>{
      // Fill real origin storage right up to its byte limit.
      for(let n=1<<20;n;n>>=1)for(let i=0;i<10;i++){
        try{localStorage.setItem('fill-'+n+'-'+i,'x'.repeat(n))}catch{break}
      }
    });
    // A returning player has no first-use phone hint to save. Change
    // a setting to force a write even before the next autosave.
    await key('v');await check(/free up browser storage/i);
    await key('k');await p.waitForSelector('.phone');
    await key('Escape');await download();
    await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(k.startsWith('fill-'))localStorage.removeItem(k)});
    await key('Escape');
    assert.deepEqual((await save()).jobs.done,changed.jobs.done);
    await p.goto(base+'&blocked#roam/sunset');
    await check(/unavailable/);
    await ready();await walk();await download();
    console.log('Quota, blocked storage and live story downloads passed');

    await p.goto(roam);await ready();
    await key('v');
    // Keep the player visible even if a slow frame outlasts pointer activity.
    await p.locator('#toggle').focus();
    assert(await p.locator('#toggle').evaluate(el=>el.checkVisibility({opacityProperty:true})));
    await key('Enter');
    await p.waitForFunction(()=>document.body.classList.contains('playing')&&audio.length===2,null,{timeout:90000});
    await p.evaluate(()=>Promise.all(audio.map(ctx=>ctx.suspend())));
    assert.deepEqual(await p.evaluate(()=>audio.map(ctx=>ctx.state)),['suspended','suspended']);
    await key('ArrowLeft');
    await p.waitForFunction(()=>audio.every(ctx=>ctx.state==='running'));
    await context.setOffline(true);
    await walk();await key('k');
    await p.waitForSelector('.phone');
    await key('Escape');await walk();await download();
    assert.deepEqual(log,[]);
    console.log('Suspended island and radio clocks, offline movement, phone and story download passed');
  }catch(e){await g.shot(file('failure.png'));throw e}
  finally{await g.close()}
}

// Model the documented browser policy, including conditional revalidation.
// Use one origin. Don't intercept browser requests (that disables caching).
async function update(){
  const config=JSON.parse(readFileSync(join(root,'vercel.json')));
  const rules=process.argv.includes('--baseline')?[]:config.routes??[];
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
  const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:32*1024*1024});
  const previous=process.argv.includes('--previous');
  const oldCommit=previous?'e5665c1':'b61fad0';
  const liveRules=previous?JSON.parse(git('show',oldCommit+':vercel.json')).routes:[];
  const paths=new Set(git('ls-tree','-r','--name-only',oldCommit,'dist').toString().trim().split('\n'));
  const prefix=routes=>routes[0]?.src.split('(')[0]??'/';
  console.log('Switching from',oldCommit,prefix(liveRules),'to',prefix(rules));
  if(previous)assert.notEqual(prefix(liveRules),prefix(rules),'New releases need new asset URLs');
  const store=new Map(),requests=[];
  let release='live',switchAfter;
  const server=createServer((req,res)=>{
    const uri=new URL(req.url,'http://localhost').pathname;
    const entry={uri,release};requests.push(entry);
    let path=uri,policy=cache;
    const reply=(status,body,headers={})=>{
      entry.status=status;
      res.writeHead(status,{'cache-control':cache,...headers});res.end(body);
    };
    for(const rule of release==='current'?rules:liveRules){
      const re=new RegExp('^'+rule.src+'$');
      if(!re.test(uri))continue;
      if(rule.status)return reply(rule.status);
      path=uri.replace(re,rule.dest);
      policy=rule.headers?.['Cache-Control']??cache;
      break;
    }
    const name='dist'+(path==='/'?'/index.html':path);
    if(!/^dist\/[a-z0-9.\/-]+$/i.test(name)||name.includes('..'))return reply(404);
    const key=release+'/'+name;
    if(!store.has(key)){
      const old=release==='live';
      if(old?!paths.has(name):!existsSync(join(root,name)))return reply(404);
      const body=old?git('show',oldCommit+':'+name):readFileSync(join(root,name));
      store.set(key,{body,etag:'"'+sha(body)+'"'});
    }
    const {body,etag}=store.get(key);
    const same=req.headers['if-none-match']===etag;
    reply(same?304:200,same?undefined:body,{etag,'cache-control':policy,'content-type':types[extname(name)]??'application/octet-stream'});
    if(uri===switchAfter){release=release==='live'?'current':'live';switchAfter=null}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/?debug&renderer=webgl'+(rules.length?'&hosted':'');
  let g;
  try{
    g=await open({page:'mark.svg',size:[720,405],motion:false,quality:'0',storage:{station:'radio',tracing:false,player:{scale:.5}}});
    const {page:p}=g;
    p.setDefaultNavigationTimeout(120000);
    const ready=async(page,version)=>{
      await page.waitForFunction(()=>window.tmr&&document.body.classList.contains('ready'),null,{timeout:120000});
      const current=await page.locator('#retryScene').count();
      assert.equal(!!current,version==='current');
      assert.equal(new URL(page.url()).pathname,'/');
      const base=prefix(version==='current'?rules:liveRules);
      assert.equal(await page.evaluate(()=>new URL(document.baseURI).pathname),base);
      assert(await page.evaluate(path=>performance.getEntriesByType('resource')
        .some(e=>new URL(e.name).pathname===path+'view.js'),base),'The selected module graph never loaded');
    };
    const records=label=>{
      const list=requests.splice(0);
      console.log(label,list.length,'requests,',list.filter(r=>r.status===304).length,'304s,',
        list.filter(r=>r.status>=400).length,'refused');
      writeFileSync(file(label+'.json'),JSON.stringify(list,null,2));
      return list;
    };
    const home=await p.goto(url);
    assert.equal(home.headers()['cache-control'],cache);
    await ready(p,'live');
    records('live');
    // Workers get a fresh module map even in a long-running page.
    release='current';
    await p.locator('#toggle').click();
    await p.waitForFunction(()=>document.body.classList.contains('playing'),null,{timeout:90000});
    await ready(p,'live');
    // Stop the legacy playlist before measuring a different visitor.
    // Otherwise its next track and cover requests appear in their log.
    await p.locator('#toggle').click();
    await p.waitForFunction(()=>!document.body.classList.contains('playing'));
    const late=records('open');
    const worker=late.find(r=>r.uri===prefix(liveRules)+'radio.js');
    console.log('Late worker:',worker??'immutable cache');
    // Return with only the old page in cache, while the original tab is open.
    const fresh=await p.context().newPage();
    fresh.setDefaultNavigationTimeout(120000);
    await fresh.goto(url);await ready(fresh,'current');
    await fresh.keyboard.press('r');
    await fresh.waitForFunction(()=>tmr.world.enabled);
    assert.equal(new URL(fresh.url()).pathname,'/');
    assert(new URL(fresh.url()).searchParams.has('debug'));
    const returning=records('returning');
    await fresh.close();
    await p.reload();await ready(p,'current');
    const reload=records('reload');
    assert(reload.some(r=>r.status===304),'No conditional hits');
    // Flip the host after the old document, while its module graph loads.
    // Use a cold HTTP cache for each interruption. Otherwise a visitor
    // could already have an entire matching graph cached for a year.
    const cdp=await p.context().newCDPSession(p);
    await cdp.send('Network.clearBrowserCache');
    release='live';switchAfter='/';
    await p.goto(url);
    const split=records('split');
    const mixed=split.filter(r=>r.release==='current'&&r.uri.endsWith('.js')&&r.status<400);
    console.log('New scripts delivered to old document:',mixed.map(r=>r.uri).slice(0,6));
    assert.equal(mixed.length,0,'An interrupted load mixed releases');
    if(worker||!previous)assert.equal(worker?.status,410);
    for(const group of [reload,returning]){
      assert.deepEqual(group.filter(r=>r.status>=400),[],'Unexpected speculative fetch');
      if(group===returning)assert(group.some(r=>r.uri.endsWith('/view.js')&&r.status<400));
      assert(!group.some(r=>r.uri.endsWith('.js')&&r.status<400&&r.uri.split('/').length<3));
    }
    // Normal reload recovers the old document. Also race a rollback
    // after the new HTML is sent, before any new scripts are requested.
    await p.reload();await ready(p,'current');records('recovered');
    await cdp.send('Network.clearBrowserCache');
    switchAfter='/';
    await p.reload();
    await p.waitForSelector('#loadProblem[open]');
    const rollback=records('rollback');
    assert(rollback.some(r=>r.uri.endsWith('/app.js')&&[404,410].includes(r.status)));
    await p.locator('#loadProblem button').click();
    await ready(p,'live');
    records('rolled-back');
  }finally{await g?.close();server.close();server.closeAllConnections()}
}
