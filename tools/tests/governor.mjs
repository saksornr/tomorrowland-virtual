import assert from 'node:assert/strict';
import {governor,pacer} from '../../dist/governor.js';

for(const hz of [60,120,144]){
  for(const fps of [0,20,30,60,120]){
    const pace=pacer(),control=governor(3),ticks=[];
    for(let i=1;i<=hz*12;i++){
      const now=i*1000/hz;
      pace.tick(now);
      if(!pace.due(now,fps))continue;
      if(ticks.length)control.sample((i-ticks.at(-1))*1000/hz,2,null,Math.min(fps||60,hz));
      ticks.push(i);
    }
    assert(Math.abs(pace.refresh-hz)<=1);
    const target=Math.min(hz,fps||hz);
    assert.equal(ticks.length,12*target);
    const gaps=ticks.slice(1).map((t,i)=>t-ticks[i]);
    assert.equal(Math.min(...gaps),Math.floor(hz/target));
    assert.equal(Math.max(...gaps),Math.ceil(hz/target));
    assert.equal(control.scale,1,'A fractional cadence is not overload');
    assert.equal(control.rung,3);
    assert(pace.due(90000,fps));
    if(fps)assert(!pace.due(90001,fps),'No burst after a stall');
    pace.reset();
    assert(pace.due(90002,fps));
  }
}
const feed=(g,n,frame=1000/60,cpu=3,gpu=7,target=60,rate=0)=>{
  const changes=[];
  for(let i=0;i<n;i++)if(g.sample(frame,cpu,gpu,target,rate))changes.push([g.rung,g.scale]);
  return changes;
};
{
  const g=governor(3);
  feed(g,36,80,50,63);
  for(let i=0;i<600;i++){
    const dt=i%50?1000/60:150;
    g.sample(dt,dt*.3,dt*.5,60);
  }
  feed(g,300,1000/30,5,9,60,30);
  feed(g,300,800,700,650);
  assert.deepEqual([g.rung,g.scale],[3,1],'Warmup, isolated spikes, idle and hidden gaps');
  g.reset();
  assert.equal(feed(g,36,45,36,23).length,0);
}
{
  const g=governor(3);
  const down=feed(g,850,33,4,24);
  assert.deepEqual(down,[[3,15/16],[3,14/16],[3,13/16],[3,12/16],[3,11/16],
    [2,11/16],[1,11/16],[0,11/16]]);
  assert.equal(feed(g,400,1000/60,8,14).length,0,'Stay put inside the hysteresis band');
  const up=feed(g,2200);
  assert.equal(up.length,down.length);
  assert.deepEqual(up.at(-1),[3,1]);
}
{
  const g=governor(2);
  assert.deepEqual(feed(g,300,33,27,5),[[1,1],[0,1]],'Keep pixels on CPU-bound frames');
  assert.deepEqual(feed(g,800),[[1,1],[2,1]],'Respect the chosen ceiling');
}
{
  const g=governor(3);
  assert.deepEqual(feed(g,110,1000/60,2,19),[[3,15/16]],'Timestamps can detect queue pressure');
  assert.deepEqual(feed(g,230),[[3,1]]);
  assert.deepEqual(feed(g,50,1000/30,3,null),[[3,15/16]],'No timestamps');
  assert.equal(feed(g,250).length,0,'Failed probe lengthens recovery');
  assert.deepEqual(feed(g,200),[[3,1]]);
}
for(const hz of [60,120,144]){
  const g=governor(2);
  assert.equal(feed(g,2*hz,1000/hz,2,1150/hz,hz).length,1);
}
{
  const pace=pacer();
  assert(pace.due(0,30));
  assert(!pace.due(8.3,60));
  assert(pace.due(16.6,60));
  assert(pace.due(25,0),'Input wakes an uncapped scene immediately');
  assert(!pace.due(33.3,20));
  assert(pace.due(75,20));
  const low=governor(2,.5);
  assert.deepEqual(feed(low,110,33,4,21),[[1,1]],'Do not spend steps below half resolution');
}
{
  // A high-refresh monitor with the default 60 fps target must not
  // shorten the measurement window when the cap is switched off.
  const g=governor(3);
  assert.equal(feed(g,150,1000/144,2,18).length,0);
  assert.equal(feed(g,50,1000/144,2,18).length,1);
}
console.log('Frame deadlines, pressure, warmup, stalls, hysteresis and recovery passed');
{
  // A chosen preset can lose resolution but never its own level.
  const held=governor(3,1,3);
  for(let i=0;i<8000;i++)held.sample(40,30,38,60);
  for(let i=0;i<8000;i++)held.sample(40,4,38,60);
  assert.equal(held.rung,3);
  assert(held.scale<.75);
}
