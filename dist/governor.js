// A deadline, not a delay from the last draw. At 144 Hz a 60 fps cap
// needs both two and three refresh intervals. Never repay a long stall.
export function pacer(){
  let last=0,drawn=null,next=0,rate=0,refresh=60;
  const recent=[];
  return {
    reset(){last=next=rate=0;drawn=null;recent.length=0},
    get refresh(){return refresh},
    tick(now){
      const dt=now-last;
      if(last&&dt>3&&dt<23){
        recent.push(dt);
        if(recent.length===32){
          // The fast quartile discounts missed refreshes. Estimating from
          // rendered frames instead would mistake the idle cap for vsync.
          recent.sort((a,b)=>a-b);
          refresh=Math.round(1000/recent[8]);
          recent.length=0;
        }
      }
      last=now;
    },
    due(now,fps){
      if(!fps){drawn=now;rate=0;return true}
      const step=1000/fps;
      if(fps!==rate){rate=fps;next=drawn==null?0:drawn+step}
      if(now+.5<next)return false;
      drawn=now;
      next=next&&now-next<step?next+step:now+step;
      return true;
    }
  };
}

// Measure sustained pressure in windows of at least one second. CPU and
// GPU run in parallel. When submission alone misses the budget, saving
// pixels won't help, so step straight to less geometry.
// lowest keeps a preset the player chose. Only its resolution may move.
export function governor(ceiling,resolution=1,lowest=0){
  const floor=Math.max(11,Math.ceil(8/resolution));
  let rung=ceiling,step=16,warm=36,backoff=0,good=0,probe=0;
  let n=0,time=0,elapsed=0,slowCPU=0,slowGPU=0,busy=0;
  function clear(){
    n=time=elapsed=slowCPU=slowGPU=busy=0;
  }
  return {
    get rung(){return rung},
    get scale(){return step/16},
    reset(){clear();warm=36;good=probe=0},
    sample(frameMs,cpuMs,gpuMs,target,rate=0){
      if(!(frameMs>0&&target>0)||frameMs>Math.max(250,3000/target))return false;
      if(warm){warm--;return false}
      const budget=1000/target;
      // Clip one-off stalls. The mean interval handles non-divisible caps.
      // An idle cap can deliberately hold a frame for several refreshes.
      const interval=rate&&rate<target?1000/rate:budget;
      elapsed+=Math.min(frameMs,budget);
      time+=Math.min(frameMs/interval,2);n++;
      if(cpuMs>budget*.94)slowCPU++;
      if(gpuMs>budget*.97)slowGPU++;
      if(cpuMs>budget*.72||gpuMs>budget*.72)busy++;
      if(n<20||elapsed<1099)return false;
      const cpu=slowCPU>n*.3;
      const overloaded=cpu||slowGPU>n*.3||time>n*1.12;
      const headroom=busy<n*.12&&time<n*1.04;
      clear();
      if(overloaded){
        good=0;
        if(probe)backoff=Math.min(24,backoff*2+3);
        probe=0;
        if(!cpu&&step>floor)step--;
        else if(rung>lowest)rung--;
        else return false;
      }else{
        if(probe&&--probe===0)backoff=Math.floor(backoff/2);
        if(!headroom){good=0;return false}
        if(++good<3+backoff)return false;
        good=0;
        if(step<16)step++;
        else if(rung<ceiling)rung++;
        else return false;
        probe=2;
      }
      warm=12;
      return true;
    }
  };
}
