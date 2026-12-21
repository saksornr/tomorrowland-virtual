// Regenerate the responsive poster and gallery from the same cameras used
// in the WebGL experience. Run while the static preview is serving dist.
const fs=require('node:fs');
const path=require('node:path');
const sharp=require('sharp');
const url=process.env.FESTIVAL_URL||'http://127.0.0.1:8586/';
const launch=process.env.BROWSER_HELPER?require(process.env.BROWSER_HELPER):
  ()=>require('playwright').chromium.launch({args:['--enable-unsafe-swiftshader']});
const assets=path.join(__dirname,'../dist/assets');
const output=path.join(assets,'gallery');
const selected=process.argv.slice(2);
const done=new Set();
const angles=[['island',-1,0,'gold'],['island-day',-1,0,'day']];
for(const mode of ['gold','day','blue'])for(let i=0;i<2;i++){
  angles.push(['roam'+(mode==='gold'?'':'-'+mode)+(i?'-eyes':''),-2,i,mode]);
}
for(const [i,s] of ['mainstage','grove','tidal','bloom','afterglow'].entries()){
  for(const mode of ['gold','day','blue']){
    for(let j=0;j<(i===0?6:5);j++)angles.push([s+'-'+mode+'-'+j,i,j,mode]);
    angles.push([s+'-'+mode+'-people',i,4,mode,true]);
  }
}
for(const guest of ['mali','cj','dre','toni','nara','pim','kit'])angles.push([guest,-3,1,'gold']);
for(const lead of ['cj','mali','nara','pim','kit'])angles.push(['play-'+lead,-3,0,'gold']);
const layout=[['wide',1600,1000],['tall',504,1092],['square',1000,1000]];
// Finish the close POV plates first, including the direction facing
// the crowd. A rerun can refresh just these with the people argument.
const reverse=([name])=>name.endsWith('-people');
angles.sort((a,b)=>Number(reverse(b))-Number(reverse(a)));
async function shoot(browser,key,width,height){
  const todo=angles.filter(([name,stage])=>
    !(key==='square'&&stage!==-1)&&!done.has(key+'/'+name)&&
    (!selected.length||selected.includes(key)||selected.includes(name)||selected.includes(key+'/'+name)||
     selected.includes('people')&&name.endsWith('-people')));
  if(!todo.length)return;
  const folder=path.join(output,key);
  fs.mkdirSync(folder,{recursive:true});
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  page.setDefaultTimeout(Number(process.env.BROWSER_TIMEOUT||120000));
  const errors=[];
  page.on('pageerror',e=>errors.push(e));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.route('**/app.js',route=>route.fulfill({contentType:'text/javascript',body:`
    import {mount} from './view.js';
    const canvas=document.getElementById('island');
    document.body.replaceChildren(canvas);
    document.body.classList.add('ready');
    canvas.style='display:block;width:100vw;height:100vh;opacity:1';
    const api=await mount(canvas,{reduced:true,quality:'1',dusk:true,ready:()=>window.drawn=true});
    window.frame=async([name,stage,shot,mode,facingCrowd])=>{
      if(stage===-3)api.explore({type:name.split('-').at(-1),play:!shot},Boolean(shot));
      else if(stage===-2)api.explore(undefined,Boolean(shot));
      else api.focus(stage,shot);
      if(facingCrowd)api.faceCrowd(true,true);
      api.dusk(mode!=='day');
      api.cue(mode==='blue'?'blue':'gold');
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      await tick();await tick();
      const start=performance.now();
      while(canvas.dataset.tracing!=='on'||canvas.dataset.bounce!=='on'||canvas.dataset.people!=='ready'){
        if(performance.now()-start>200000)throw Error('Missing ray lighting or characters');
        await tick();
      }
      await tick();
    };
  `}));
  // Ignore old poster images during regeneration.
  await page.route('**/assets/gallery/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>'}));
  const start=Date.now();
  await page.goto(url);
  await page.waitForFunction(()=>window.drawn&&window.frame!==undefined);
  for(const entry of todo){
    const [name,stage,shot,mode]=entry;
    await page.evaluate(a=>window.frame(a),entry);
    if(errors.length)throw Error(errors.join('\n'));
    const pixels=await page.screenshot({animations:'disabled'});
    const img=sharp(pixels);
    const hero=stage<0||stage===0&&shot===0;
    if(key==='wide'&&stage>0&&mode==='gold'&&shot===0){
      await img.clone().resize(336,336).webp({quality:89}).toFile(path.join(assets,'album-'+stage+'.webp'));
    }
    if(key==='wide'&&!hero)img.resize(1280,800);
    const info=await img.webp({quality:hero?85:76,effort:5,smartSubsample:true}).toFile(path.join(folder,name+'.webp'));
    done.add(key+'/'+name);
    console.log(key,name,info.size,Math.round((Date.now()-start)/1000)+'s');
  }
  await page.close();
}
(async()=>{
  for(const [k,w,h] of layout){
    let last=-1;
    for(let attempt=0;attempt<5;attempt++){
      const browser=await launch();
      try{
        await shoot(browser,k,w,h);
        break;
      }catch(e){
        if(attempt===4||done.size===last||!/closed|crash|disconnected/i.test(e.message))throw e;
        last=done.size;
        console.warn('Restarting renderer after',last,'completed views.');
      }finally{await browser.close().catch(()=>{})}
    }
  }
  if(!done.size)throw Error('No matching views to generate');
})().catch(e=>{console.error(e);process.exitCode=1});
