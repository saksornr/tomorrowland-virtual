// node cmp.mjs hash name [size] [eval]
import {open} from '../browser.mjs';
const S=(process.env.OUT||'.')+'/';
const [,,hash='#roam/day',name='x',size='640x360',code='',only='']=process.argv;
await Promise.all([false,true].filter(g=>only===''||g===(only==='gpu')).map(async gpu=>{
  const t=Date.now(),g=await open({hash,size:size.split('x').map(Number),gpu,motion:false});
  if(code)console.log(gpu?'gpu':'gl ',await g.run('async tmr=>{'+code+'}'));
  await g.page.waitForTimeout(700);await g.frames(2);
  await g.shot(S+name+(gpu?'-gpu':'-gl')+'.png');
  console.log(gpu?'gpu':'gl ',Date.now()-t,'ms',g.errors.slice(0,4).map(e=>e.slice(0,600)).join('\n'));
  await g.close();
}));
