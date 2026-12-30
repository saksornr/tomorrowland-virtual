// node tools/dev/passport-layout.mjs [chromium|firefox|webkit]
// Use the real map, layer controls and destination rows without a 3D scene.
import assert from 'node:assert/strict';
import {open,fixtureHTML} from '../browser.mjs';

const engine=process.argv[2]||'chromium';
const game=await open({page:'settings.js',uiOnly:true,touch:true,engine,motion:false});
const {page}=game;
try{
  await page.setContent(await fixtureHTML(page));
  await page.evaluate(async()=>{
    const {roamUI,layers}=await import('./roam-ui.js');
    const {icon}=await import('./icons.js');
    const {playerSettings,prefs}=await import('./settings.js');
    // Corrupt preferences must never displace the island's layer definitions.
    const saved=new Map([['mapLayers',{filter:true}]]);
    const storage={get:k=>saved.get(k),set:(k,v)=>saved.set(k,v)};
    const settings=playerSettings({storage,view:()=>null,radio:{volume:1},surroundings:{channels(){}}});
    const world={byId:{},on(){}};
    const journey={seen:new Set(['market']),x:-.41,z:11.5,yaw:0,field:{},world};
    const view={journey,world,explore(){}};
    const panel=document.getElementById('panel');
    const ui=roamUI({renderer:()=>view,onboarding:{arrival:()=>false},storage});
    ui.start(-1);
    panel.innerHTML='<div class="headline"><div>'+icon('passport',23)+'<h2>Festival passport</h2></div>'+
      '<button id="dismiss" class="dismiss" aria-label="Close panel">'+icon('close',19)+'</button></div>';
    ui.destinations(panel);
    panel.hidden=document.getElementById('scrim').hidden=false;
    document.body.className='ready reduced';
    Object.assign(document.body.dataset,{view:'roam',travel:'walk',panel:'destinations'});
    const meter=document.getElementById('performanceMeter');
    meter.textContent='Paused   648×422 → 1920×1080   Custom · Auto / Balanced · WebGPU';
    const body=panel.querySelector('.passport'),canvas=body.querySelector('canvas');
    const buttons=body.querySelectorAll('[data-layer]');
    if(buttons.length!==layers.length)throw Error('Missing layers');
    const visible=el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    };
    window.checkPassport=(text,readout)=>{
      const issues=[];
      prefs.text=text;settings.apply();meter.hidden=!readout;
      body.scrollTop=buttons[0].parentNode.scrollLeft=0;
      buttons[0].focus({preventScroll:true});
      if(buttons[0].getBoundingClientRect().bottom>body.getBoundingClientRect().bottom+1)issues.push('First layer cut off');
      if(!visible(buttons[0]))issues.push('First layer hidden');
      if(body.scrollWidth>body.clientWidth+1)issues.push('Panel too wide');
      for(const el of body.querySelectorAll('button,b,small,.character,.place,.waypoint span:not(.unseen)')){
        if(el.clientWidth&&el.scrollWidth>el.clientWidth+2)issues.push(el.innerText);
      }
      for(const el of buttons){
        el.scrollIntoView({block:'nearest'});
        if(!visible(el)||!visible(canvas))issues.push('Map or control hidden at '+el.dataset.layer);
      }
      return issues;
    };
    await document.fonts.ready;
  });
  const sizes=[[420,240],[480,270],[320,480],[320,568],[360,640],[390,844],[568,320],[640,360],
    [667,375],[740,360],[844,390],[768,1024],[817,585],[960,540],[1024,768],[1280,720],[1920,1080]];
  let count=0;
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    for(const text of [1,1.1,1.25,1.5,2])for(const meter of [false,true]){
      const issues=await page.evaluate(args=>window.checkPassport(...args),[text,meter]);
      assert.deepEqual(issues,[],JSON.stringify({engine,width,height,text,meter,issues}));
      count++;
    }
  }
  assert.deepEqual(game.errors,[]);
  console.log('PASS',engine,count,'passport layouts');
}finally{await game.close()}
