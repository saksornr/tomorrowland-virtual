// Quarter notes counted from the first kick. The extra note in a double
// falls on the last eighth of the bar. Both hands and audio read this chart.
const patterns=[[1,3],[0,1,2,3],[1,3,3.5]];
export const rhythms=['Backbeat','Every beat','Double clap'];
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

// Find the adjacent contacts across the bar line. A shorter interval
// leaves less time to open the arms. Give the palms a brief, flat contact
// instead of bouncing through one another at the tip of each swing.
export function separation(beat,step,bpm){
  const notes=patterns[step],phase=beat-4*Math.floor(beat/4);
  let before=notes.at(-1)-4,after=notes[0]+4;
  for(const note of notes){
    if(note>phase){after=note;break}
    before=note;
  }
  const span=(after-before)*60/bpm;
  const elapsed=(phase-before)*60/bpm;
  const width=Math.min(1,span/.42);
  return width*ease((elapsed-.018)/(.226*width))*ease((span-elapsed-.019)/(.188*width));
}

// Palm contact is shorter and drier than the crowd applause. Drive a
// handful of damped resonances with a short burst of skin friction.
export function palm(ctx){
  const buffer=ctx.createBuffer(1,Math.round(.137*ctx.sampleRate),ctx.sampleRate);
  const data=buffer.getChannelData(0);
  let last=0;
  for(let i=0;i<data.length;i++){
    const t=i/ctx.sampleRate,x=t*2*Math.PI;
    const noise=Math.random()-.5;
    last+=.63*(noise-last);
    const ring=.177*Math.sin(897*x)+.11*Math.sin(1740*x)+.096*Math.sin(436*x);
    const crack=Math.exp(-t*85)+.61*Math.exp(-Math.abs(t-.006)*511);
    data[i]=.49*(1-Math.exp(-t*5300))*(1.51*last*crack+ring*Math.exp(-t*77));
  }
  return buffer;
}

const kits=new WeakMap();

// Use the track's Web Audio time base for both performers. The hands nearest
// the listener arrive a fraction later and have a higher, drier attack.
// The small scheduling window survives an occasional late animation frame.
export class HandClaps{
  constructor(){
    this.pending=new Set();
    this.last=-1;
  }
  cancel(){
    for(const source of this.pending)source.stop();
    this.pending.clear();
    this.last=-1;
    this.active=null;
  }
  schedule(radio,step){
    const {context:ctx,active,bpm,volume}=radio;
    if(!active||!ctx||ctx.state!=='running'||!volume||globalThis.document?.hidden){
      if(this.active)this.cancel();
      return;
    }
    if(active!==this.active||step!==this.step){
      this.cancel();
      this.active=active;
      this.step=step;
    }
    const beat=radio.position*bpm/60;
    const start=Math.max(this.last+1,Math.ceil(beat*2-.021));
    const end=Math.floor((beat+.31*bpm/60)*2);
    for(let tick=start;tick<=end;tick++){
      this.last=tick;
      if(!patterns[step].includes(tick*.5%4))continue;
      const when=radio.startedAt+tick*30/bpm;
      const bed=volume*(radio.duck??1)*(tick%2?.737:1);
      if(!kits.has(ctx))kits.set(ctx,[palm(ctx),palm(ctx)]);
      const kit=kits.get(ctx);
      for(const player of [0,1]){
        const source=ctx.createBufferSource(),gain=ctx.createGain();
        source.buffer=kit[player];
        source.playbackRate.value=.91+.178*player+.024*Math.sin(tick*7.7+player);
        gain.gain.value=bed*(player?.804:.736)*(.943+.052*Math.sin(3.51*tick+player));
        source.connect(gain);
        if(ctx.createStereoPanner){
          const pan=ctx.createStereoPanner();
          pan.pan.value=player?.153:-.114;
          gain.connect(pan).connect(ctx.destination);
        }else gain.connect(ctx.destination);
        this.pending.add(source);
        source.onended=()=>this.pending.delete(source);
        source.start(Math.max(ctx.currentTime,when+.018*player));
      }
    }
  }
}
