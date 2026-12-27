// Real prompts, inputs and saved reunions at the edge of the gate stall.
// node tools/dev/encounters.mjs [keys|portrait|landscape|pad] [--gpu]
import assert from 'node:assert/strict';
import {open,connectPad} from '../browser.mjs';

const mode=process.argv[2]??'keys',touch=['portrait','landscape'].includes(mode),gpu=process.argv.includes('--gpu');
const size=mode==='portrait'?[390,844]:touch?[844,390]:[960,540];
const g=await open({size,touch,gpu,quality:'0',motion:false,timeout:120000,
  storage:{tracing:false,voices:false,player:{scale:.5}}});
const {page,run,key}=g;
const wait=f=>page.waitForFunction(f,null,{timeout:90000});
const press=async selector=>{
  const button=page.locator(selector);
  assert(await button.isVisible(),selector+' missing');
  if(touch)await button.tap();else await button.click();
};
const view=()=>run(t=>{
  const {first,x,y,z,yaw,pitch,zoom}=t.journey;
  return [first,x,y,z,yaw,pitch,zoom];
});
const opened=()=>wait(()=>tmr.social.current?.weight===1&&tmr.social.current.embodied&&
  !document.getElementById('conversation').hidden);
const closed=()=>wait(()=>!tmr.social.current&&document.getElementById('conversation').hidden&&
  !document.getElementById('nearby').hidden);
try{
  const pad=mode==='pad'&&await connectPad(g);
  const leave=()=>pad?pad(1):touch?press('#leave'):key('Escape');
  const select=async target=>{
    for(let i=0;i<18;i++){
      const direction=await target.evaluate(to=>{
        const from=document.activeElement;
        if(from===to)return 0;
        if(!to.closest('.apps'))return 13;
        const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
        return Math.abs(a.top-b.top)>a.height/2?a.top<b.top?13:12:a.left<b.left?15:14;
      });
      if(!direction)return pad(0);
      await pad(direction);
    }
    assert.fail('Controller focus could not reach '+await target.innerText());
  };
  assert.equal(await page.locator('#island').getAttribute('data-renderer'),gpu?'webgpu':'webgl');
  // Put the visitor within reach, then go through the same buttons as a player.
  await run(t=>{
    const j=t.journey;
    j.reset({x:-1.25,z:11.035,yaw:.63});j.pitch=-.02;j.refresh();t.refresh();
  });
  await wait(()=>tmr.social.chosen?.name==='Kit'&&document.querySelector('#interact span').textContent==='Talk to Kit');
  const initial=await view();
  assert.equal(initial[0],false);
  if(mode==='keys'){
    assert(await run(t=>{
      const guest=t.social.chosen;
      const seat={x:0,z:8,stage:-1,yaw:0,island:0,place:{x:200,y:0,z:10,route:0}};
      return !t.talk(guest,null,seat)&&!t.social.current;
    }));
    assert.deepEqual(await view(),initial,'A stale guest address must not move the player');
  }
  if(pad)await pad(2);else if(touch)await press('#interact');else await key('e');
  await opened();
  const identity=await run(t=>[t.social.current.id,t.social.current.name]);
  assert.equal(identity[1],'Kit');
  assert(await page.locator('#choices').evaluate(el=>el.contains(document.activeElement)));
  assert(await page.locator('#replies').evaluate(el=>el.scrollWidth<=innerWidth));
  if(pad)await pad(0);else await press('#choices button:first-child');
  const friend=page.locator('#choices button').filter({hasText:'Be friends'});
  if(pad)await select(friend);else if(touch)await friend.tap();else await friend.click();
  await wait(()=>document.querySelector('#friends b').textContent==='1');
  await leave();
  await closed();
  assert.deepEqual(await view(),initial,'Do not move the player when returning from a chat');
  if(pad){
    await pad(8);
    await select(page.locator('[data-app="Friends"]'));
    await select(page.getByRole('button',{name:/^Open 1 friend/}));
  }else if(mode==='portrait'){
    await press('#phoneButton');await press('[data-app="Friends"]');
    await page.getByRole('button',{name:/^Open 1 friend/}).tap();
  }else if(touch){
    await press('#moreTools');await press('#friends');
  }else await key('j');
  if(mode==='keys'){
    await run(t=>{
      // A command can arrive between painting Friends and the click.
      t.world.held.aim=true;
      document.querySelector('#friendList .primary').click();
      t.world.held.aim=false;
    });
    assert.deepEqual(await view(),initial);
    assert(await run(t=>!t.social.current));
    await key('j');
  }
  if(pad)await select(page.locator('#friendList .primary'));else await press('#friendList .primary');
  await opened();
  assert.deepEqual(await run(t=>[t.social.current.id,t.social.current.name]),identity);
  assert.equal((await view())[0],false,'A reunion preserves the selected camera');
  await leave();
  await closed();
  assert.equal(await page.locator('body').getAttribute('data-camera'),'follow');
  if(mode==='keys'){
    // A friend can outlive the layout where they were first met. Load a
    // bounded but stale address at a different venue. The trip should
    // fail before navigation, and inviting the friend here still works.
    await page.evaluate(id=>{
      const records=JSON.parse(localStorage.getItem('tmr.friends'));
      records.find(p=>p.id===id).seat.place.y+=.15;
      localStorage.setItem('tmr.friends',JSON.stringify(records));
      history.replaceState({},'','#mainstage/sunset/pov');
    },identity[0]);
    await page.reload();
    await wait(()=>window.tmr?.social?.stage===0&&document.querySelector('#island').dataset.people==='ready');
    await key('j');
    await press('#friendList .primary');
    await g.frames(2);
    assert(await run(t=>t.social.stage===0&&!t.social.current),'A blocked reunion left the venue');
    await key('j');
    await press('#friendList .invite');
    await wait(()=>tmr.social.current?.invited&&tmr.social.current.weight===1);
    assert.deepEqual(await run(t=>[t.social.current.id,t.social.current.name]),identity);
    await leave();
    await closed();
  }
  assert.deepEqual(g.errors,[]);
  console.log('Gate encounter, story, friendship and reunion passed',mode,gpu?'WebGPU':'WebGL');
}finally{await g.close()}
