import {open} from '../browser.mjs';
const S=(process.env.OUT||'.')+'/';
const g=await open({hash:'#roam/day',size:[640,360]});
const say=(n,v)=>console.log(n,JSON.stringify(v)?.slice(0,500));
const run=async(n,f)=>{try{say(n,await g.run(f))}catch(e){say(n,String(e).slice(0,400))}};
try{
await run('keys',t=>({tmr:Object.keys(t),ids:Object.keys((t.world||t.sandbox||{}).byId||{})}));
await run('gun',t=>{const w=t.world||t.sandbox,s=w.byId.soakers;s.give?.('pump');s.equip('pump');return s.current});
await g.frames(3);await g.page.mouse.move(320,150);await g.page.mouse.down();await g.page.waitForTimeout(1500);await g.shot(S+'smoke-gun.png');await g.page.mouse.up();
await run('car',t=>{const w=t.world||t.sandbox,v=w.byId.vehicles,p=w.player,n=v.list()[0];w.byId.soakers.equip(null);v.mount(v.nearest(p.x,p.z,99)||n);return v.list().length});
await g.page.waitForTimeout(2500);await g.page.keyboard.down('w');await g.page.waitForTimeout(2500);await g.shot(S+'smoke-car.png');await g.page.keyboard.up('w');
await run('driving',t=>{const v=(t.world||t.sandbox).byId.vehicles;const r=!!v.current;v.dismount();return r});
await g.page.waitForTimeout(1500);
await run('heat',t=>{const h=(t.world||t.sandbox).byId.heat;h.add(2.2,'test');return [h.stars,h.state]});
await g.page.waitForTimeout(2500);await g.shot(S+'smoke-heat.png');
}finally{console.log('errors',g.errors.length,g.errors.slice(0,6).map(e=>e.slice(0,700)).join('\n'));await g.close()}
