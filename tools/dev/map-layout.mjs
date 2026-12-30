// node tools/dev/map-layout.mjs [/tmp/map] [--touch] [--engine=webkit]
// Real controls and camera coordinates for all five venues. Include the
// longer continuation prompt, both recovery actions and optional readout.
import {open,fixtureHTML} from '../browser.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

const out=process.argv.slice(2).find(a=>!a.startsWith('--')),touch=process.argv.includes('--touch');
const engine=process.argv.find(a=>a.startsWith('--engine='))?.slice(9);
const input=touch?'touch':'keys';
if(out)mkdirSync(out,{recursive:true});
const game=await open({page:'settings.js',engine,uiOnly:true,touch,motion:false});
const {page}=game;
try{
  await page.setContent(await fixtureHTML(page));
  await page.evaluate(async()=>{
    const {icon}=await import('./icons.js'),{stages}=await import('./data.js');
    const {markerLayout}=await import('./controls.js'),{preview}=await import('./preview.js');
    const {playerSettings,prefs,performanceText}=await import('./settings.js');
    const {frame,projectMap}=await import('./view.js'),{T}=await import('./model.js');
    const el=id=>document.getElementById(id),body=document.body;
    for(const i of document.querySelectorAll('[data-i]'))i.innerHTML=icon(i.dataset.i);
    const buttons=stages.map((s,i)=>{
      const b=document.createElement('button');
      b.className='pin';b.style.setProperty('--c',s.hue);
      b.innerHTML=icon(['sun','leaf','wave','petal','gem'][i],19)+'<span>'+s.name+'</span>';
      b.title=s.name;el('markers').append(b);return b;
    });
    const story=el('storyStart'),retry=el('retryScene'),radio=el('radio');
    const settings=playerSettings({storage:{get:()=>null},view:()=>null,radio:{volume:1},surroundings:{channels(){}}});
    const state=[['Start story','Talk to Dre'],['Continue story','Follow the west service lane. Open three sprinkler valves'],
      ['Retry Free Roam','Island paths unavailable'],['Retry 3D','Gallery view']];
    const pins=markerLayout(buttons,el('north').querySelector('svg'),[story,retry,radio,el('mapTools')]);
    el('loading').hidden=true;
    radio.classList.add('festivalRadio');
    el('station').textContent='DJ sets';
    el('song').textContent='Two artists with a long billing';
    el('performanceMeter').textContent=performanceText({fps:120,frameMs:8.3,width:1152,height:648,outputWidth:1920,outputHeight:1080,
      renderer:'webgpu',auto:true,preset:'balanced'},{graphics:{detail:1},tracing:true});
    body.className='poster reduced';
    window.mapScene=(i,text,meter)=>{
      const prompt=i>=2?retry:story;
      prefs.text=text;settings.apply();
      el('performanceMeter').hidden=!meter;
      body.classList.toggle('still',i===3);body.classList.toggle('ready',i!==3);
      story.hidden=i>=2;retry.hidden=i<2;el('roam').hidden=story.hidden;
      prompt.querySelector('strong').textContent=state[i][0];
      prompt.querySelector('small').textContent=state[i][1];
      pins.measure();
      // The gallery uses the cropped poster. In 3D use the initial camera
      // and the renderer’s stage anchors without creating a GL context.
      if(i===3)preview(-1,0,'gold',pins);
      else{
        const {clientWidth:w,clientHeight:h}=el('playfield');
        const {x,y,z,dist,fov,tilt}=frame(w,h);
        const camera=new T.PerspectiveCamera(fov,w/h,.045,Math.max(190,dist+112));
        camera.position.set(x,y+dist*Math.sin(tilt),z+dist*Math.cos(tilt));
        camera.lookAt(x,y,z);camera.updateMatrixWorld();
        pins(projectMap(camera,w,h,new T.Vector3()),0,1);
      }
      const issues=[],others=[prompt,radio,el('mapTools'),...document.querySelectorAll('header button')]
        .map(e=>[e,e.getBoundingClientRect()]).filter(([e,r])=>r.width&&r.height);
      for(const b of [prompt,...buttons]){
        const rect=b.getBoundingClientRect(),hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
        if(!rect.width||b.hidden)issues.push(b.title+' missing');
        else if(!b.contains(hit)||rect.bottom>innerHeight+1||rect.left<0||rect.top<0||rect.right>innerWidth+1)
          issues.push((b.title||b.id)+' covered '+(hit?.id||hit?.tagName));
        if(rect.width)for(const [other,r] of others){
          if(other!==b&&Math.min(r.right,rect.right)-Math.max(r.x,rect.x)>1&&Math.min(r.bottom,rect.bottom)-Math.max(r.y,rect.y)>1)
            issues.push((b.title||b.id)+' overlaps '+(other.id||other.title||other.innerText));
        }
        if(b!==prompt)others.push([b,rect]);
      }
      return {issues,small:buttons.filter(b=>b.classList.contains('rest')).length};
    };
    mapScene(0,1,false);await document.fonts.ready;
  });
  const notes=[];
  let cases=0,icons=0;
  const layouts=[[420,240],[480,270],[568,320],[320,568],[360,640],[375,667],[667,375],[740,360],
    [844,390],[390,844],[414,896],[768,1024],[817,585],[1280,720]];
  for(const [width,height] of layouts){
    await page.setViewportSize({width,height});
    for(const i of [0,1,2,3])for(const text of [1,1.1,1.25,1.5,2])for(const meter of i===3?[false]:[false,true]){
      const {issues,small}=await page.evaluate(a=>mapScene(...a),[i,text,meter]);
      const key=[width,height,i,text,meter?1:0].join('-');
      if(issues.length)notes.push([key,...issues]);
      if(out&&(issues.length&&notes.length<7||[420,320].includes(width)&&text===2&&meter&&i===1))await game.shot(out+'/'+input+'-'+key+'.png');
      if(small)icons++;
      cases++;
    }
  }
  assert.deepEqual(game.errors,[]);
  assert.deepEqual(notes,[],JSON.stringify(notes));
  console.log(cases,input,'map layouts passed,',icons,'used compact pins');
}finally{await game.close()}
