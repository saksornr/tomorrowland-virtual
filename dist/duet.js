// Unwrap the dance pulse across a track loop or a radio warmup. Both
// partners use this one timeline, including the player's first-person rig.
const steps=[
  {name:'Sway',high:.19,swing:1,bounce:.16,clip:7},
  {name:'Bounce',high:.43,swing:.19,bounce:1,clip:4},
  {name:'Hands up',high:1,swing:.59,bounce:.58,clip:8}
];
export const moves=steps.map(s=>s.name);
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};

export class Duet{
  constructor(radio,person,now=performance.now()){
    this.radio=radio;
    this.bpm=radio.bpm||120;
    this.started=this.last=now;
    this.beats=radio.active?radio.position*this.bpm/60%8:0;
    this.first=this.beats;
    this.step=0;
    this.change=0;
    this.previous=steps[0];
    this.leader=false;
    this.moves=0;
    this.sequence=person.variant%2?[0,2,1,2]:[0,1,2,1];
    this.phrase=0;
  }
  switch(move){
    if(move===this.step)return;
    this.previous=steps[this.step];this.step=move;
    this.change=this.beats;
    this.moves++;
  }
  lead(index){
    this.leader=index!=null;
    if(this.leader)this.switch(index);
    else this.switch(this.sequence[this.phrase%4]);
  }
  finish(now=performance.now()){
    this.ending=now;
    return this;
  }
  sample(now,reduced=false){
    // Keep both bodies on the beat as they lower their arms, settle
    // their weight and return their attention to the conversation.
    const rest=this.ending==null?0:reduced?1:ease((now-this.ending)/567);
    if(rest===1)return null;
    const dt=Math.max(0,now-this.last)*.001,radio=this.radio;
    this.last=Math.max(now,this.last);
    this.bpm=radio.bpm||this.bpm;
    this.beats+=dt*this.bpm/60;
    if(radio.active){
      const difference=radio.position*this.bpm/60-this.beats;
      this.beats+=(difference-Math.round(difference))*(1-Math.exp(-dt*3.14));
    }
    const phase=Math.floor(Math.max(0,this.beats-this.first)/8);
    if(phase!==this.phrase){
      this.phrase=phase;
      if(!this.leader&&this.ending==null)this.switch(this.sequence[phase%4]);
    }
    const weight=(reduced?1:ease((now-this.started-153)/658))*(1-rest);
    const shift=reduced?1:ease((this.beats-this.change)/1.04);
    const out={beats:reduced?2.19:this.beats,weight,clip:steps[this.step].clip,
      previous:this.previous.clip,shift};
    for(const key of ['high','bounce','swing']){
      out[key]=this.previous[key]*(1-shift)+steps[this.step][key]*shift;
    }
    const move=reduced?0:weight;
    out.roll=.0132*out.swing*Math.sin(this.beats*Math.PI*.5)*move;
    out.nod=.0085*out.bounce*Math.sin(this.beats*Math.PI*2)*move;
    return out;
  }
}
