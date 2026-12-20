import {script,performers} from './cast.js';
import {media} from './media.js';

// A bank contains short MP3 clips interleaved with the 40 Hz articulation
// track for that exact take. Decode just the line being spoken. Web Audio
// can skip directly to a clip even in the self-contained HTML edition.
export function readBank(buffer){
  const length=new DataView(buffer).getUint32(0,true);
  if(!length||length>16384)throw Error('Invalid voice index');
  const start=4+length;
  const entries=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
  return key=>{
    const [offset,count,size]=entries[key];
    const a=start+offset,b=a+count*2;
    if(a<start||count<1||b+size>buffer.byteLength)throw Error('Invalid voice cue');
    return {frames:new Uint8Array(buffer,a,count*2),duration:count/40,
      bytes:()=>buffer.slice(b,b+size)};
  };
}

export function articulate(frames,age){
  const pos=age*40;
  if(!frames||pos<0||pos>=frames.length/2-1)return {jaw:0,round:0,accent:0};
  const i=Math.floor(pos)*2,f=pos%1;
  const a=frames[i],b=frames[i+2];
  let accent=0;
  // The physical head responds to a whole syllable. Lips follow much
  // faster closures and anticipate rounded vowels.
  for(let j=-4;j<=3;j++)accent+=(frames[i+j*2+1]||0)*(5-Math.abs(j));
  return {jaw:((a&15)*(1-f)+(b&15)*f)/15,
    round:((a>>4)*(1-f)+(b>>4)*f)/15,accent:accent/(24*255)};
}

function spatialMix(ctx){
  const input=ctx.createGain(),level=ctx.createGain();
  const direct=ctx.createStereoPanner();
  const tone=ctx.createBiquadFilter();
  tone.type='highshelf';tone.frequency.value=3290;
  input.connect(tone).connect(direct).connect(level).connect(ctx.destination);
  // Short, unequal reflections from the ground and nearby structures,
  // with less high-frequency energy than the direct path.
  const reflected=ctx.createBiquadFilter();
  reflected.type='lowpass';reflected.frequency.value=4280;
  input.connect(reflected);
  for(const [seconds,gain,pan] of [[.009,.088,.11],[.037,.059,-.57],[.072,.034,.69],[.119,.017,-.32]]){
    const echo=ctx.createDelay(.16),amplitude=ctx.createGain(),side=ctx.createStereoPanner();
    echo.delayTime.value=seconds;amplitude.gain.value=gain;side.pan.value=pan;
    reflected.connect(echo).connect(amplitude).connect(side).connect(level);
  }
  return {input,level,
    position(pan,distance){
      const t=ctx.currentTime,far=Math.max(0,Math.min(1,(distance-.132)*1.81));
      input.gain.setTargetAtTime(.919-.31*far,t,.043);
      direct.pan.setTargetAtTime(pan*.82,t,.037);
      tone.gain.setTargetAtTime(.41-3.5*far,t,.057);
    }};
}

// Palm contact is shorter and drier than the crowd applause. Drive a
// handful of damped resonances with a short burst of skin friction.
function palm(ctx){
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

// Some MP3 decoders leave encoder priming samples at the start.
function trim(clip,buffer){
  const pad=buffer.duration-clip.duration;
  return pad>.041?Math.min(pad,.046):0;
}

export class Speech{
  constructor({duck,volume,enabled,notify}){
    this.duck=duck;
    this.volume=volume;
    this.enabled=enabled;
    this.notify=notify;
    this.banks=new Map();
    this.mouth=null;
    this.state='idle';
    this.side=0;
    this.distance=.24;
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)this.stop();
    });
  }
  bank(voice){
    if(this.banks.has(voice)){
      const bank=this.banks.get(voice);
      this.banks.delete(voice);
      this.banks.set(voice,bank);
      return bank;
    }
    if(this.banks.size>=2)this.banks.delete(this.banks.keys().next().value);
    const result=fetch(media('voices/'+performers[voice]+'.bin'))
      .then(r=>{if(!r.ok)throw Error('No voice');return r.arrayBuffer()})
      .then(readBank).catch(()=>{
        if(this.banks.get(voice)===result)this.banks.delete(voice);
        return null;
      });
    this.banks.set(voice,result);
    return result;
  }
  // Only an explicit greeting or voice control can open the audio device.
  unlock(){
    clearTimeout(this.sleep);
    if(!this.enabled||!this.volume()||!window.AudioContext)return false;
    try{
      if(!this.ctx){
        this.ctx=new AudioContext({latencyHint:'interactive'});
        this.mix=spatialMix(this.ctx);
      }
      const {ctx,mix}=this;
      mix.position(this.side,this.distance);
      mix.level.gain.value=this.volume();
      if(ctx.state!=='running')ctx.resume().catch(()=>{});
      return true;
    }catch{return false}
  }
  position(pan,distance){
    this.side=pan;this.distance=distance;
    this.mix?.position(pan,distance);
  }
  status(value,question=null){
    this.state=value;
    this.question=question;
    this.notify?.(value,question);
  }
  stop(){
    const line=this.mouth;
    this.mouth=null;
    clearTimeout(this.timer);
    clearTimeout(this.sleep);
    if(line?.source){
      const now=this.ctx.currentTime;
      line.gain.gain.setTargetAtTime(0,now,.012);
      line.source.onended=null;
      try{line.source.stop(now+.052)}catch{}
      try{line.contact?.stop(now+.052)}catch{}
      if(line.own){
        line.own.onended=null;
        line.dry.gain.setTargetAtTime(0,now,.012);
        try{line.own.stop(now+.052)}catch{}
      }
    }
    if(this.ctx)this.sleep=setTimeout(()=>this.ctx.suspend().catch(()=>{}),4000);
    this.duck(false);
    this.status('idle');
  }
  sample(){
    const line=this.mouth;
    if(!line||line.since==null)return null;
    const age=line.source?
      (this.ctx.currentTime-line.since-(this.ctx.outputLatency||0))*line.rate:
      (performance.now()-line.since)*.001*line.rate;
    if(age<0)return null;
    const active=age<line.duration;
    let face=articulate(line.frames,age);
    if(active&&!line.frames)face={jaw:.187+.154*Math.sin(19*age),round:.12,accent:.31};
    return {...face,age,active,key:line.key,duration:line.duration};
  }
  say(person,key,delay=.159,done,question){
    this.stop();
    const text=script(person.voice)[key];
    const line=this.mouth={text,key,rate:person.rate};
    const start=performance.now()+1000*delay;
    const wanted=this.enabled&&this.volume()>0;
    const audio=this.unlock();
    const asking=audio&&question||null;
    this.status('loading',asking);
    const finish=()=>{
      if(this.mouth!==line||line.finished)return;
      line.finished=true;
      this.duck(false);
      if(this.state!=='silent')this.status('idle');
      done?.();
    };
    const begin=(clip,buffer,turn)=>{
      if(this.mouth!==line||line.since!=null)return;
      clearTimeout(this.timer);
      const left=Math.max(0,(start-performance.now())*.001);
      line.duration=clip?.duration??Math.max(.962,text.split(' ').length*.341);
      line.frames=clip?.frames;
      if(buffer&&this.ctx.state==='running'){
        const {ctx,mix}=this;
        this.duck(true);
        const source=line.source=ctx.createBufferSource();
        const gain=line.gain=ctx.createGain();
        source.buffer=buffer;
        source.playbackRate.value=line.rate;
        source.connect(gain).connect(mix.input);
        line.since=ctx.currentTime+left;
        // Schedule both parts against the same audio clock. The player's
        // voice is close and centred. Only the guest's voice moves through
        // the reflected path. Their jaw remains at rest while they listen.
        if(turn){
          const own=line.own=ctx.createBufferSource(),dry=line.dry=ctx.createGain();
          own.buffer=turn.buffer;
          dry.gain.value=.758;
          own.connect(dry).connect(mix.level);
          const offset=trim(turn.clip,turn.buffer);
          const at=ctx.currentTime+.015;
          line.since=at+turn.buffer.duration-offset+.116;
          own.onended=()=>{
            if(this.mouth===line&&!line.finished)this.status('speaking');
          };
          own.start(at,offset);
        }
        source.onended=finish;
        source.start(line.since,trim(clip,buffer));
        if(key==='five'){
          const hand=line.contact=ctx.createBufferSource();
          hand.buffer=this.impact??=palm(ctx);
          hand.connect(gain);
          hand.start(line.since+.655/line.rate);
        }
        this.status('speaking',turn?asking:null);
      }else{
        line.since=performance.now()+left*1000;
        this.status(wanted?'silent':'caption');
        this.timer=setTimeout(finish,(left+line.duration/line.rate)*1000);
      }
    };
    // No connection, slow download, a muted device or a blocked gamepad
    // gesture must never hold the player or start an obsolete line later.
    this.timer=setTimeout(()=>begin(null,null),6000);
    const player=asking?this.bank(asking.voice).then(async get=>{
      if(!get||this.mouth!==line||line.since!=null)return null;
      const clip=get(asking.key);
      return {clip,buffer:await this.ctx.decodeAudioData(clip.bytes())};
    }).catch(()=>null):null;
    this.bank(person.voice).then(async get=>{
      if(this.mouth!==line||line.since!=null)return;
      const clip=get?.(key);
      if(!audio||!clip){begin(clip,null);return}
      const buffer=await this.ctx.decodeAudioData(clip.bytes());
      if(this.ctx.state==='suspended'){
        await Promise.race([this.ctx.resume(),new Promise(resolve=>setTimeout(resolve,350))]);
      }
      // A cold or missing player bank must never hold up a ready guest.
      const turn=player&&await Promise.race([player,new Promise(resolve=>setTimeout(resolve,166))]);
      begin(clip,buffer,turn);
    }).catch(()=>begin(null,null));
    return text;
  }
}
