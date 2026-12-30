// node tools/dev/compact.mjs [/tmp/hud] [--touch] [--engine=webkit]
// Exercise the space between the radar and the action buttons with real
// controls, fonts and style sheets. No renderer or saved progress required.
import {open,fixtureHTML} from '../browser.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

const out=process.argv.slice(2).find(a=>!a.startsWith('--')),touch=process.argv.includes('--touch');
const name=touch?'touch':'keys';
if(out)mkdirSync(out,{recursive:true});
const engine=process.argv.find(a=>a.startsWith('--engine='))?.slice(9);
const game=await open({page:'settings.js',uiOnly:true,touch,motion:false,engine});
const {page}=game,issues=[];
try{
  await page.setContent(await fixtureHTML(page));
  await page.evaluate(async()=>{
    const {icon}=await import('./icons.js'),{playerSettings,prefs,performanceText}=await import('./settings.js');
    const el=id=>document.getElementById(id);
    const settings=playerSettings({storage:{get:()=>null},view:()=>null,radio:{volume:1},surroundings:{channels(){}}});
    for(const i of document.querySelectorAll('[data-i]'))i.innerHTML=icon(i.dataset.i);
    const panel=el('panel');
    panel.innerHTML='<div class="headline"><h2>Settings</h2><button id="dismiss" aria-label="Close">×</button></div><div class="scroller"></div>';
    settings.mount(panel);
    document.body.className='ready reduced';
    Object.assign(document.body.dataset,{view:'roam',travel:'walk'});
    el('loading').hidden=el('objective').querySelector('time').hidden=el('objective').querySelector('progress').hidden=true;
    el('interact').hidden=el('objective').hidden=false;
    el('roamHud').classList.add('single');
    el('objective').querySelector('i').innerHTML=icon('jobs');
    el('objective').querySelector('strong').textContent='One Two, One Two';
    el('objective').querySelector('span').textContent='Talk to Dre';
    el('interact').querySelector('span').textContent='Talk to Dre';
    el('district').textContent='Festival Gate';
    el('song').textContent='Golden Hour';
    const meter=el('performanceMeter');
    meter.textContent=performanceText({fps:120,frameMs:8.3,width:1152,height:648,outputWidth:1920,outputHeight:1080,
      renderer:'webgpu',auto:true,preset:'balanced'},{graphics:{detail:1},tracing:true});
    window.show=(text,mode,readout=false,sprint=false)=>{
      prefs.text=text;prefs.hud=mode==='full'?'full':'simple';prefs.sprint=sprint;settings.apply();
      meter.hidden=!readout;
      el('roamHud').classList.toggle('more',mode==='more');
      if(mode==='guide')document.body.dataset.panel='guide';
      else delete document.body.dataset.panel;
      el('scrim').hidden=panel.hidden=mode!=='guide';
      const rect=el=>el.getBoundingClientRect(),errors=[];
      if(readout&&rect(meter).bottom>rect(el('playfield')).top)errors.push('readout covers playfield');
      if(!panel.hidden){
        const box=panel.querySelector('.scroller');
        if(box.scrollWidth>box.clientWidth)errors.push('settings overflow');
        for(const b of panel.querySelectorAll('.preferences button')){
          const label=document.createRange();
          label.selectNodeContents(b);
          if(label.getClientRects().length>1)errors.push('split '+b.innerText);
        }
        return errors;
      }
      const visible=e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true});
      const hits=[...document.querySelectorAll('header button,#thumbs button,#walkPad,#radar,#interact,#runSwitch,#roamTools button,#radio button')].filter(visible);
      if(visible(el('runSwitch'))!==sprint)errors.push('sprint visibility');
      if(!hits.includes(el('interact'))||!visible(el('objective')))errors.push('missing action');
      const taken=[el('objective')];
      if(visible(el('location')))taken.push(el('location'));
      for(const b of hits){
        const r=rect(b),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        if(!b.contains(hit)||!r.width||r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)errors.push(b.id+' covered by '+hit?.id);
        for(const other of taken){
          const s=rect(other);
          if(Math.min(r.right,s.right)-Math.max(r.x,s.x)>1&&Math.min(r.bottom,s.bottom)-Math.max(r.y,s.y)>1)
            errors.push(b.id+' overlaps '+other.id);
        }
        taken.push(b);
      }
      for(const id of ['objective','interact']){
        const node=el(id);
        if(node.scrollWidth>node.clientWidth+1||rect(node).width<96)errors.push(id+' too narrow');
      }
      return errors;
    };
    window.show(1,'guide');
    await document.fonts.ready;
  });
  let count=0;
  for(const [width,height] of [[420,240],[480,270],[568,320],[667,375],[844,390],[960,540],[1152,648]]){
    await page.setViewportSize({width,height});
    for(const scale of [1,1.25,2])for(const mode of touch?['simple','full','more','guide']:['simple','full','guide'])
    for(const readout of [false,true])for(const sprint of touch&&mode!=='guide'?[false,true]:[false]){
      const errors=await page.evaluate(args=>window.show(...args),[scale,mode,readout,sprint]);
      const label=[name,width,height,scale,mode].join('-')+(readout?'-meter':'')+(sprint?'-sprint':'');
      if(errors.length)issues.push([label,...errors]);
      if(out&&width===420&&(scale===2||scale===1&&!readout&&!sprint))await game.shot(out+'/'+label+'.png');
      count++;
    }
  }
  assert.deepEqual(game.errors,[]);
  assert.deepEqual(issues,[],JSON.stringify(issues));
  console.log(count,name,'compact layouts passed');
}finally{await game.close()}
