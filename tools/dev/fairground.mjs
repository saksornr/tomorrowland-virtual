// Approach each stall on foot, then play using the same controls as Free Roam.
// node tools/dev/fairground.mjs keys|pad|portrait|landscape [out] [--gpu] [--small] [--large-text] [--first] [--full]
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {open,connectPad} from '../browser.mjs';
import {stalls} from '../../dist/game-stalls.js';

const [mode='keys',out]=process.argv.slice(2).filter(x=>!x.startsWith('--'));
const gpu=process.argv.includes('--gpu'),touch=mode==='portrait'||mode==='landscape';
const small=process.argv.includes('--small'),text=process.argv.includes('--large-text')?2:1;
const size=mode==='portrait'?(small?[320,568]:[390,844]):touch?(small?[568,320]:[844,390]):[800,450];
const first=process.argv.includes('--first'),full=process.argv.includes('--full');
const actions={hoops:'Shoot a basket',cans:'Throw a ball',bell:'Swing the mallet',ducks:'Splash a target'};
const g=await open({size,touch,gpu,motion:false,quality:'0',timeout:120000,
  storage:{tracing:false,voices:false,player:{scale:.5,text,...full&&{hud:'full',sprint:true}}}});
const {page,run}=g;
if(out)mkdirSync(out,{recursive:true});
const snap=async name=>{if(out)await g.shot(join(out,mode+'-'+name+'.png'))};
try{
  const pad=mode==='pad'&&await connectPad(g);
  const press=(key,button,id)=>pad?pad(button):touch?page.locator(id).tap():g.key(key);
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:90000});
  assert.equal(await page.locator('#island').getAttribute('data-renderer'),gpu?'webgpu':'webgl');
  for(const s of stalls){
    await run((t,{s,first})=>{
      const j=t.journey;
      t.world.byId.games.stop();
      j.first=first;
      j.reset({x:s.x+.47*Math.sin(s.angle),z:s.z+.47*Math.cos(s.angle),yaw:s.angle});
      j.refresh();t.refresh();
    },{s,first});
    await wait(label=>document.querySelector('#interact span').textContent===label,'Play '+s.title);
    await press('e',2,'#interact');
    await wait(name=>tmr.world.byId.games.current?.title===name&&
      document.getElementById('objective').textContent.includes(name),s.title);
    await g.frames(3);
    await snap(s.id);
    const ui=await run(({journey,camera},s)=>{
      const el=document.getElementById('objective'),hit=document.getElementById('hit');
      const visible=id=>!!document.getElementById(id).getClientRects().length;
      const controls=['interact','walkPad','hit','moreTools'].filter(visible);
      const covered=controls.filter(id=>{
        const button=document.getElementById(id),r=button.getBoundingClientRect();
        if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)return true;
        if(!button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return true;
        return controls.some(other=>{
          if(id===other)return false;
          const q=document.getElementById(other).getBoundingClientRect();
          return r.left<q.right&&q.left<r.right&&r.top<q.bottom&&q.top<r.bottom;
        });
      });
      // The panel can fit perfectly and still hide a target. Project
      // the crown of the bell and the rim in the rendered camera.
      if(s.id==='bell'||s.id==='hoops'){
        const bell=s.id==='bell',forward=bell?0:.2/8;
        const p=camera.position.clone().set(s.x+forward*Math.sin(s.angle),
          journey.field.floor(s.x,s.z)+(bell?6.62:3.05)/8,s.z+forward*Math.cos(s.angle)).project(camera);
        const x=(1+p.x)*innerWidth/2,y=(1-p.y)*innerHeight/2;
        for(const element of [el,el.querySelector('time')]){
          const box=element.getBoundingClientRect();
          if(x>box.left&&x<box.right&&y<box.bottom+2&&y>box.top)covered.push(s.id);
        }
      }
      const clock=el.querySelector('time'),time=clock.getBoundingClientRect();
      // A wrapped "0:30 0" leaves the unit alone on the next line.
      const points=clock.textContent.indexOf('\n');
      if(points>=0){
        const score=document.createRange();
        score.setStart(clock.firstChild,points+1);
        score.setEnd(clock.firstChild,clock.textContent.length);
        if(score.getClientRects().length!==1||clock.scrollWidth>clock.clientWidth+1)covered.push('points');
      }
      const bar=el.querySelector('progress').getBoundingClientRect();
      if(bar.width&&time.left<bar.right&&time.right>bar.left&&time.top<bar.bottom&&time.bottom>bar.top)
        covered.push('timing meter');
      return {covered,text:el.textContent.trim(),fit:time.left>=0&&time.right<=innerWidth&&time.top>=0&&
        [el,...el.children].every(n=>n.scrollWidth<=n.clientWidth+1),
        action:hit.getAttribute('aria-label'),timing:el.dataset.timing,button:visible('hit'),
        clutter:['brace','leap','swap'].filter(visible),lesson:document.getElementById('firstStep').textContent};
    },s);
    console.log(s.id,JSON.stringify(ui));
    assert(ui.fit);
    assert.deepEqual(ui.covered,[]);
    assert.deepEqual(ui.clutter,[]);
    assert.equal(ui.lesson,'');
    if(touch)assert.equal(ui.button,s.id!=='danceoff');
    if(['cans','hoops','bell'].includes(s.id))assert.equal(ui.timing,s.id);
    assert.equal(await page.locator('#interact span').textContent(),'Leave game');
    if(touch&&s.id==='bell'){
      if(full){
        assert.equal(await page.locator('body').getAttribute('data-hud'),'full');
        assert.equal(await page.locator('#runSwitch').isVisible(),false);
      }
      const more=page.locator('#moreTools');
      await more.tap();
      assert.equal(await more.getAttribute('aria-expanded'),'true');
      await snap('more');
      const obscured=await page.evaluate(()=>['tune','toggle','photo','moreTools','interact'].filter(id=>{
        const button=document.getElementById(id),r=button.getBoundingClientRect();
        return !button.checkVisibility({opacityProperty:true,visibilityProperty:true})||
          !button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }));
      assert.deepEqual(obscured,[]);
      await more.tap();
      assert.equal(await more.getAttribute('aria-expanded'),'false');
    }
    if(s.id==='danceoff'){
      assert(ui.text.includes(touch||pad?'Left stick':'W A S D'));
      await press('e',2,'#interact');
      await wait(()=>!tmr.world.byId.games.current);
      continue;
    }
    assert.equal(ui.action,actions[s.id]);
    assert(ui.text.includes((touch?'Tap':pad?'RT':'F')+' to '));
    await press('f',7,'#hit');
    const hit=await run(t=>{
      const a=t.world.byId.games.stalls.active;
      if(!a)return true;
      return a.shots===1||a.tries===2||a.score>0;
    });
    assert(hit,s.id+' missed the action button');
    await g.frames(2);
    await snap(s.id+'-hit');
    if(s.id==='bell'){
      // Complete a round even when the first strike missed the bell.
      await run(t=>{
        const round=t.world.byId.games.stalls.active;
        if(!round)return;
        round.meter=1;t.world.command('attack');t.world.command('attack',false);
      });
      // The card leaves after a few seconds, which can be a single software
      // frame. Read it in the same task that sees it.
      const shown=await wait(()=>{
        const card=document.querySelector('#card.on'),button=document.getElementById('interact');
        if(tmr.world.byId.games.busy||!card||button.hidden)return null;
        const r=card.getBoundingClientRect();
        return {text:card.textContent,clear:r.width>0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
          card.scrollWidth<=card.clientWidth+1&&r.bottom<=button.getBoundingClientRect().top};
      });
      const {text:result,clear:score}=await shown.jsonValue();
      await snap('score');
      assert(result.includes('Ring The Bell')&&result.includes('Gold medal'),result);
      assert(score,'The replay prompt must leave the score and medal visible');
    }else{
      await press('e',2,'#interact');
      await wait(()=>!tmr.world.byId.games.current);
    }
  }
  await wait(()=>!tmr.world.byId.games.current&&!document.querySelector('#objective[data-timing],#roamHud[data-stall]'));
  assert.equal(await page.locator('#hit').getAttribute('aria-label'),'Punch');
  assert.deepEqual(g.errors,[]);
  console.log('PASS',mode,gpu?'WebGPU':'WebGL');
}catch(e){await snap('failure');throw e}
finally{await g.close()}
