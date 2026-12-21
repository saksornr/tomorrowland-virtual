import {byVoice} from './leads.js';
import {HandClaps,rhythms,separation} from './rhythm.js';

// Unwrap the dance pulse across a track loop or a radio warmup. Both
// partners use this one timeline, including the player's first-person rig.
const steps=[
  {name:'Sway',high:.19,swing:1,bounce:.16,clip:7},
  {name:'Bounce',high:.43,swing:.19,bounce:1,clip:4},
  {name:'Hands up',high:1,swing:.59,bounce:.58,clip:8}
];
export const moves=steps.map(s=>s.name);
// A lighter step keeps the elbows free and the downbeat visible. The
// player still shifts their weight and sees the same paired footwork.
const footwork=[
  {high:.08,swing:.54,bounce:.24,clip:7},
  {high:.14,swing:.22,bounce:.58,clip:4},
  {high:.09,swing:.71,bounce:.41,clip:7}
];
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};

export class Duet{
  constructor(radio,person,now=performance.now(),jam=false){
    this.claps=jam?new HandClaps():null;
    this.steps=jam?footwork:steps;
    this.labels=jam?rhythms:moves;
    this.radio=radio;
    radio=radio.timing??radio;
    this.bpm=radio.bpm||120;
    this.started=this.last=now;
    this.beats=radio.active?radio.position*this.bpm/60%8:0;
    this.first=this.beats;
    this.sequence=jam?[0,1,0,2]:byVoice.get(person.voice)?.steps??(person.variant%2?[0,2,1,2]:[0,1,2,1]);
    this.step=this.sequence[0];
    this.change=0;
    this.previous=this.steps[this.step];
    this.leader=false;
    this.moves=0;
    this.phrase=0;
  }
  switch(move){
    if(move===this.step)return;
    this.previous=this.steps[this.step];this.step=move;
    this.change=this.beats;
    this.moves++;
  }
  lead(index){
    this.leader=index!=null;
    if(this.leader)this.switch(index);
    else this.switch(this.sequence[this.phrase%4]);
  }
  finish(now=performance.now()){
    this.claps?.cancel();
    this.ending=now;
    return this;
  }
  sample(now,reduced=false){
    // Keep both bodies on the beat as they lower their arms, settle
    // their weight and return their attention to the conversation.
    const rest=this.ending==null?0:reduced?1:ease((now-this.ending)/567);
    if(rest===1)return null;
    const dt=Math.max(0,now-this.last)*.001,radio=this.radio.timing??this.radio;
    this.last=Math.max(now,this.last);
    this.bpm=radio.bpm||this.bpm;
    this.beats+=dt*this.bpm/60;
    if(radio.active){
      const difference=radio.position*this.bpm/60-this.beats;
      if(this.claps){
        // Preserve the bar as well as the pulse, even if the radio had
        // to warm up first. Start pattern changes at a bar boundary.
        this.beats+=difference-4*Math.round(difference/4);
        if(this.track!==radio.active){
          this.track=radio.active;
          this.first=Math.ceil(this.beats/4)*4;
          this.change=this.beats-1.04;
        }
      }else this.beats+=(difference-Math.round(difference))*(1-Math.exp(-dt*3.14));
    }
    const phase=Math.floor(Math.max(0,this.beats-this.first)/8);
    if(phase!==this.phrase){
      this.phrase=phase;
      if(!this.leader&&this.ending==null)this.switch(this.sequence[phase%4]);
    }
    const weight=(reduced?1:ease((now-this.started-153)/658))*(1-rest);
    const shift=reduced?1:ease((this.beats-this.change)/1.04);
    const out={beats:reduced?2.19:this.beats,weight,clip:this.steps[this.step].clip,
      previous:this.previous.clip,shift};
    for(const key of ['high','bounce','swing']){
      out[key]=this.previous[key]*(1-shift)+this.steps[this.step][key]*shift;
    }
    if(this.claps){
      if(weight>.71&&this.ending==null)this.claps.schedule(radio,this.step);
      const latency=radio.active?Math.min(.16,radio.context?.outputLatency||0):0;
      const contact=this.beats-latency*this.bpm/60;
      out.claps={
        partner:reduced?.14:separation(contact,this.step,this.bpm),
        player:reduced?.18:separation(contact-.018*this.bpm/60,this.step,this.bpm)
      };
    }
    const move=reduced?0:weight;
    out.roll=.0132*out.swing*Math.sin(this.beats*Math.PI*.5)*move;
    out.nod=.0085*out.bounce*Math.sin(this.beats*Math.PI*2)*move;
    return out;
  }
}
