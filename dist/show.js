// One bit per pad. A beat can carry one colour plus both effects.
// Transport is in music beats, independent of the WebGL frame rate.
export class CueLoop {
  constructor(){
    this.steps=new Uint8Array(16);
    this.clear();
  }
  clear(){
    this.steps.fill(0);
    this.armed=false;
    this.beat=-1;
    this.source=null;
  }
  arm(phase,source){
    this.clear();
    this.armed=true;
    this.source=source;
    this.origin=this.beat=Math.floor(phase);
  }
  get slot(){return (this.beat-this.origin)&15}
  hit(index){
    const bit=1<<index;
    if(this.armed){
      const value=this.steps[this.slot];
      this.steps[this.slot]=(index<2?value&12:value)|bit;
    }
    return bit;
  }
  advance(phase,source){
    if(!this.armed)return 0;
    const beat=Math.floor(phase);
    // After a seek, track change or sleeping tab, resynchronise at the
    // destination without playing a backlog of missed effects.
    if(source!==this.source||beat<this.beat||beat-this.beat>3){
      this.source=source;
      this.beat=beat;
      return this.steps[this.slot];
    }
    let mask=0;
    while(this.beat<beat){
      this.beat++;
      const value=this.steps[this.slot];
      if(value&3)mask&=12;
      mask|=value;
    }
    return mask;
  }
}

export function lightDesk({radio,view,toast,play,motion}){
  const panel=document.getElementById('lightDesk');
  const keys=Array.from(panel.querySelectorAll('button'));
  const groove=panel.querySelector('.groove');
  const cells=Array.from({length:16},()=>groove.appendChild(document.createElement('i')));
  const loop=new CueLoop();
  let frame=0,active=false;
  const timers=[];
  function transport(){
    // Position holds still while the track is buffering or paused.
    // Starting from the same value prevents a jump when audio arrives.
    const source=radio.timing??radio;
    return [source.position*source.bpm/60,radio.show?.current?.id??source.index];
  }
  function meter(){
    groove.hidden=!loop.armed;
    for(const [i,c] of cells.entries()){
      c.classList.toggle('playing',i===loop.slot);
      c.classList.toggle('recorded',loop.steps[i]!==0);
    }
  }
  function send(mask){
    if(!mask)return;
    view()?.perform?.(mask);
    if(mask&3){
      const palette=mask&2?1:0;
      for(let i=0;i<2;i++)keys[i].setAttribute('aria-pressed',String(i===palette));
    }
    for(let i=0;i<4;i++)if(mask&(1<<i)){
      const key=keys[i];
      clearTimeout(timers[i]);
      key.classList.add('lit');
      timers[i]=setTimeout(()=>key.classList.remove('lit'),360);
    }
  }
  function tick(){
    const before=loop.beat;
    send(loop.advance(...transport()));
    if(before!==loop.beat)meter();
    if(loop.armed)frame=requestAnimationFrame(tick);
  }
  function stop(){
    cancelAnimationFrame(frame);frame=0;
    loop.clear();meter();
    keys[4].setAttribute('aria-pressed','false');
    keys[4].title='Record a 16-beat loop (L)';
  }
  function hit(i){
    if(!active||!view()?.perform)return;
    if(i===4){
      if(loop.armed){stop();toast('Loop cleared');return}
      if(!motion()){toast('Turn on Motion in Settings for loop playback');return}
      if(!radio.playing&&!radio.show?.current)play(radio.index);
      loop.arm(...transport());meter();
      keys[4].setAttribute('aria-pressed','true');
      keys[4].title='Stop and clear the loop (L)';
      toast('Tap cues to repeat them every 16 beats');
      tick();
    }else{
      send(loop.advance(...transport()));
      send(loop.hit(i));
      if(loop.armed)meter();
    }
  }
  keys.forEach((key,i)=>key.addEventListener('click',()=>hit(i)));
  function reset(){
    for(let i=0;i<2;i++)keys[i].setAttribute('aria-pressed','false');
  }
  function show(on){
    active=on;
    stop();reset();
    for(const [i,key] of keys.entries()){
      clearTimeout(timers[i]);key.classList.remove('lit');
    }
  }
  return {show,hit,stop,reset};
}
