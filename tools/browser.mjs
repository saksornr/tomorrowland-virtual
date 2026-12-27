// Drive the real game in headless Chromium.
//
//   import {open} from './browser.mjs';
//   const game=await open({hash:'#roam/sunset',size:[960,540]});
//   await game.run(tmr=>tmr.journey.x);          // evaluate with the live API
//   await game.shot('/tmp/a.png');
//   await game.close();
//
// or  node tools/browser.mjs --hash '#roam/day' --out /tmp/a.png --size 960x540 [--gpu] [--eval 'tmr.journey.travel(...)'] [--settle 1500]
//
// Software rendering uses every core. Runs from different processes take
// turns: at most SLOTS browsers are open on this machine at any time.
import {createServer} from 'node:http';
import {createReadStream,existsSync,mkdirSync,openSync,closeSync,readFileSync,rmSync,statSync,writeSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {extname,join,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const SLOTS=2,locks=join(tmpdir(),'tmr-browser-slots');
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml',
  '.webp':'image/webp','.woff2':'font/woff2','.json':'application/json'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const alive=pid=>{try{process.kill(pid,0);return true}catch(e){return e.code==='EPERM'}};

async function slot(){
  mkdirSync(locks,{recursive:true});
  for(;;){
    for(let i=0;i<SLOTS;i++){
      const file=join(locks,String(i));
      try{
        const fd=openSync(file,'wx');
        writeSync(fd,String(process.pid));closeSync(fd);
        const free=()=>{try{if(readFileSync(file,'utf8')===String(process.pid))rmSync(file)}catch{}};
        process.once('exit',free);
        return free;
      }catch(e){
        if(e.code!=='EEXIST')throw e;
        // Reclaim a slot left behind by a process that has gone away.
        try{
          const pid=Number(readFileSync(file,'utf8'));
          if(pid&&!alive(pid)||!pid&&Date.now()-statSync(file).mtimeMs>5000)rmSync(file);
        }catch{}
      }
    }
    await sleep(250+Math.random()*250);
  }
}
export async function serve(dir=root){
  const server=createServer((req,res)=>{
    const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname)).replace(/^[/\\]+/,'')||'index.html';
    const file=join(dir,path);
    if(!file.startsWith(dir)||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404);res.end();return}
    res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});
    createReadStream(file).pipe(res);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  return {url:'http://127.0.0.1:'+server.address().port+'/',close:()=>server.close()};
}

// Use the game's real gamepad polling and focus handlers. Keep the buttons
// down through a whole frame, including when the test owns the page clock.
export async function connectPad(game,tick=()=>game.frames(2)){
  await game.page.evaluate(()=>{
    window.controller={connected:true,mapping:'standard',index:0,axes:[0,0,0,0],
      buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    navigator.getGamepads=()=>controller.connected?[controller]:[];
    dispatchEvent(new Event('gamepadconnected'));
  });
  return async index=>{
    for(const pressed of [true,false]){
      await game.page.evaluate(([i,p])=>controller.buttons[i]={pressed:p,value:+p},[index,pressed]);
      await tick();
    }
  };
}
// gpu   true opens the WebGPU renderer on a software adapter
// native   run installed Chrome with normal device and renderer selection
// page  another page to open in place of the game (for shader harnesses)
export async function open({hash='#roam/sunset',size=[960,540],gpu=false,query='',page:path='',dir=root,
  native=false,touch=false,motion=true,quality='1',storage={},ready=true,timeout=75000}={}){
  const free=await slot();
  let browser,server;
  const close=async()=>{await browser?.close().catch(()=>{});server?.close();free()};
  try{
    const {chromium}=createRequire(import.meta.url)('playwright');
    server=await serve(dir);
    // Without the ANGLE features Chromium cannot share a WebGPU canvas with
    // its compositor, and destroys the device on the first frame.
    browser=await chromium.launch(native?{channel:'chrome'}:{args:['--use-angle=swiftshader','--ignore-gpu-blocklist',
      ...gpu?['--use-gl=angle','--enable-unsafe-webgpu','--enable-features=Vulkan,DefaultANGLEVulkan,VulkanFromANGLE','--use-vulkan=swiftshader','--use-webgpu-adapter=swiftshader']:[]]});
    const context=await browser.newContext({viewport:{width:size[0],height:size[1]},hasTouch:touch,
      reducedMotion:motion?'no-preference':'reduce'});
    const saved={quality,ambient:false,...storage};
    await context.addInitScript(o=>{for(const k in o)if(localStorage.getItem('tmr.'+k)==null)localStorage.setItem('tmr.'+k,JSON.stringify(o[k]))},saved);
    const page=await context.newPage(),errors=[];
    page.on('console',m=>{if(['error','warning'].includes(m.type())&&!/GPU stall|favicon/.test(m.text()))errors.push(m.text())});
    page.on('pageerror',e=>errors.push(String(e.stack||e)));
    const renderer=native?'':gpu?'&renderer=webgpu':'&renderer=webgl';
    await page.goto(server.url+(path||'?debug'+renderer+query+hash));
    if(ready&&!path)await page.waitForFunction(()=>globalThis.tmr&&document.body.classList.contains('ready')&&
      ['ready','basic'].includes(document.getElementById('island').dataset.people),null,{timeout,polling:200});
    return {page,errors,close,url:server.url,
      run:(f,arg)=>page.evaluate(([code,arg])=>(0,eval)('('+code+')')(globalThis.tmr,arg),[String(f),arg]),
      key:(k,ms=60)=>page.keyboard.press(k,{delay:ms}),
      // Wait for whole frames, so a slow software frame is never cut short.
      frames:(n=3)=>page.evaluate(n=>new Promise(done=>{const f=()=>n--?requestAnimationFrame(f):done();f()}),n),
      shot:out=>page.screenshot({path:out,timeout:60000})};
  }catch(e){await close();throw e}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const get=(name,def)=>{const i=process.argv.indexOf('--'+name);return i<0?def:process.argv[i+1]};
  const game=await open({hash:get('hash','#roam/sunset'),size:get('size','960x540').split('x').map(Number),
    gpu:process.argv.includes('--gpu'),quality:get('quality','1'),query:get('query','')});
  try{
    const code=get('eval');
    if(code)console.log(await game.run('tmr=>{return '+code+'}'));
    await sleep(Number(get('settle','1200')));
    await game.frames(2);
    if(get('out'))await game.shot(get('out'));
    if(game.errors.length)console.log(game.errors.slice(0,12).join('\n'));
  }finally{await game.close()}
}
