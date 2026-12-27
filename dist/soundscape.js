// A separate, opt-in diegetic mix. All sounds are synthesized locally.
// Render individual impacts into reusable buffers so a footfall needs
// only a source and a pan node, even at a sprint.
import {clamp,TAU,random} from './model.js';
import {ports,stops} from './routes.js';
import {landmarkLevels} from './landmark-sound.js';
import {stages} from './data.js';
import {venueSound} from './stage-audio.js';
import {footfall} from './gait.js';
import {overhear} from './overhear.js';
export {landmarkLevels};

// Two short, non-tonal sounds made once from filtered noise. A splash
// reflects off the cliff. The wheel's roller strikes twice as it seats.
function landmarkSound(ctx,roller){
  const rate=ctx.sampleRate,r=random(roller?8671:632);
  const buffer=ctx.createBuffer(1,Math.ceil(rate*(roller?.24:.49)),rate);
  const a=buffer.getChannelData(0),gap=Math.round(rate*.137);
  const pole=1-Math.exp(-TAU*(roller?347:1170)/rate);
  let low=0,echo=0;
  for(let i=0;i<a.length;i++){
    const t=i/rate,n=r(-1,1);
    low+=pole*(n-low);
    if(roller){
      const second=Math.max(0,t-.046);
      const strike=t*420*Math.exp(-214*t)+second*109*Math.exp(-119*second);
      a[i]=strike*(2*low+.26*n)+.76*low*Math.exp(-32*t);
    }else{
      const hiss=t*58*Math.exp(-24*t)*(.29*n+.89*low);
      if(i>=gap)echo+=.35*(a[i-gap]-echo);
      a[i]=hiss+.59*echo;
    }
  }
  return buffer;
}

function impacts(ctx,seed){
  const rate=ctx.sampleRate,r=random(seed);
  return [0,1,2,3].map(type=>Array.from({length:4},()=>{
    const b=ctx.createBuffer(1,Math.ceil(rate*.34),rate);
    const a=b.getChannelData(0);
    const tone=[112,187,72,92][type]*r(.918,1.057);
    const decay=[34,21,46,44][type],strength=[.53,.67,.28,.32][type];
    const texture=[.12,.062,.211,.193][type],grit=[.12,.1,.23,.46][type];
    let low=0,crunch=0,flick=0;
    for(let i=0;i<a.length;i++){
      const t=i/rate,f=TAU*t*tone;
      const v=r(-1,1);low+=.067*(v-low);
      if(r()<.0034)flick=r();
      crunch+=grit*(v-crunch);
      const heel=Math.sin(f+.22*Math.sin(51*t))+.29*Math.sin(2.07*f);
      const thud=heel*strength*Math.exp(-decay*t);
      const scrape=(.62+flick)*texture*(crunch-v*.133+1.72*low);
      a[i]=(thud+scrape*(.42+Math.exp(-((t-.088)**2)*702))*Math.exp(-t*10.9))*
        (1-Math.exp(-t*921))*(1-clamp((t-.24)*10));
    }
    return b;
  }));
}

// A bed of distant rising calls and short applause clusters. The two
// channels hear different levels and slightly different arrival times.
function applause(ctx){
  const rate=22050,n=Math.floor(rate*13.74),r=random(11217);
  const buffer=ctx.createBuffer(2,n,rate);
  const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
  for(let j=0;j<188;j++){
    const call=j<57;
    const start=Math.floor(r(0,n));
    const duration=call?r(.29,.824):.105;
    const frequency=r(218,471),bend=r(.16,.57);
    const amplitude=call?r(.021,.061):r(.11,.274);
    const pan=r(.13,.87),delay=Math.round((pan-.5)*29);
    let phase=0,broad=0,narrow=0;
    for(let i=0;i<duration*rate;i++){
      const t=i/rate,u=t/duration;
      const value=r(-1,1);
      broad+=.73*(value-broad);narrow+=.13*(value-narrow);
      const air=broad-narrow;
      let a=air;
      if(call){
        const arc=Math.sin(Math.PI*Math.pow(u,.72));
        phase+=TAU/rate*frequency*(.93+bend*arc+.039*Math.sin(34*t)+narrow*.217);
        a=(.57*Math.sin(phase)+.33*Math.sin(phase*2.008)+.12*Math.sin(phase*3.02)+.683*air)*arc*arc;
      }else a*=Math.exp(-49*t)+.371*Math.exp(-Math.abs(t-.029)*203);
      const sample=a*amplitude;
      left[(i+start)%n]+=sample*(1.-pan);
      right[(i+start+delay+n)%n]+=sample*pan;
    }
  }
  return buffer;
}

// A palm strike has two closely spaced transients, a short hollow ring
// and a reflection off the ground. Keep a few different hands on file.
function handclaps(ctx){
  const rate=22050,r=random(83491);
  return Array.from({length:6},()=>{
    const out=ctx.createBuffer(1,Math.ceil(rate*.276),rate);
    const pcm=out.getChannelData(0),pitch=r(716,1184),lag=r(.0061,.0127);
    let bass=0,broad=0;
    for(let i=0;i<pcm.length;i++){
      const t=i/rate,v=r(-1,1);
      broad+=.783*(v-broad);
      bass+=.179*(broad-bass);
      const front=.864*Math.exp(-86*t)+.554*Math.exp(-Math.abs(t-lag)*204);
      const resonance=.151*Math.sin(pitch*t*TAU)*Math.exp(-137*t);
      const tail=.119*Math.exp(-24*t);
      pcm[i]=((broad-bass)*(front+tail)+resonance)*(1.-Math.exp(-t*3000));
      if(t>.038)pcm[i]+=.162*pcm[i-Math.round(rate*.037)];
    }
    return out;
  });
}

function thunder(ctx){
  const rate=22050,buffer=ctx.createBuffer(2,Math.ceil(rate*2.36),rate);
  for(let c=0;c<2;c++){
    const r=random(7586+c),a=buffer.getChannelData(c);
    let deep=0,crack=0,thud=0;
    for(let i=0;i<a.length;i++){
      const t=i/rate,x=r(-1,1);
      deep+=.039*(x-deep);thud+=.081*(x-thud);crack+=.49*(x-crack);
      const low=Math.sin(TAU*(47*t+1.4*(1-Math.exp(-27*t))));
      a[i]=(.33*low*Math.exp(-11*t)+1.87*deep*Math.exp(-2.74*t)+
        .87*crack*Math.exp(-44*t)+.96*thud*Math.exp(-5.9*t))*(1-Math.exp(-t*719));
      if(t>.12)a[i]+=.242*a[i-Math.round(rate*(.091+.014*c))];
      if(t>.27)a[i]+=.178*a[i-Math.round(rate*(.231-.014*c))];
    }
  }
  return buffer;
}
// Short, non-recursive stereo reflections, in milliseconds. The gain
// sum of even the hardest room stays below .11 on either side.
const reflections=[
  [[29,-.8,.019],[43,.8,.014]],                        // open paving
  [[8,.65,.059],[13,-.9,.048],[24,.24,.023]],          // canvas and counter
  [[17,-.4,.033],[86,.94,.019]],                       // timber and distant shore
  [[34,-.97,.051],[53,.91,.048],[89,-.2,.027],[127,.4,.016]] // bowl
];
const directions=Array.from({length:8},(_,i)=>[Math.sin(i*TAU/8),Math.cos(i*TAU/8)]);
const entrances=stops.filter(s=>s.type==='stage');
export function roomLevels(ear,stage=false){
  if(stage)return [0,0,0,1];
  const {x,z,field}=ear;
  // A probe can jump from open sky to a solid post in one grid cell.
  // Interpolate between four listening positions to soften those edges.
  function enclosure(x,z){
    const head=(field.floor?.(x,z)??ear.y??0)+.2+(ear.air||0);
    let walls=0;
    for(const [dx,dz] of directions)for(let i=1;i<=9;i++){
      const d=.115*i;
      if(field.top(x+d*dx,z+d*dz)>head){walls+=(1-d*.75)/8;break}
    }
    return clamp(walls*3.4);
  }
  let walls=0;
  if(field?.top){
    const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b;
    walls=(1-v)*((1-u)*enclosure(a,b)+u*enclosure(a+1,b))+
      v*((1-u)*enclosure(a,b+1)+u*enclosure(a+1,b+1));
  }
  const near=(places,radius,fade)=>clamp((radius-Math.min(...places.map(p=>Math.hypot(p.x-x,p.z-z))))/fade);
  const pier=near(ports,3.9,1.9);
  const bowl=(1-pier)*near(entrances,3.7,2.6);
  const tent=(1-pier-bowl)*walls;
  return [Math.max(0,1-pier-bowl-tent),tent,pier,bowl];
}
function roomSend(ctx,mix,buses){
  if(!ctx.createDelay)return null;
  try{
    const send=ctx.createGain(),wet=ctx.createGain();
    send.channelCountMode='explicit';send.channelCount=1;
    const levels=reflections.map(taps=>{
      const level=ctx.createGain();
      level.gain.value=0;
      send.connect(level);
      for(const [ms,side,amount] of taps){
        const delay=ctx.createDelay(.15),pan=ctx.createStereoPanner(),tap=ctx.createGain();
        delay.delayTime.value=ms/1000;pan.pan.value=side;tap.gain.value=amount;
        level.connect(delay).connect(pan).connect(tap).connect(wet);
      }
      return level.gain;
    });
    for(const [key,value] of Object.entries({music:.46,effects:.67,steps:1,claps:.85})){
      const amount=ctx.createGain();
      amount.gain.value=value;
      buses[key].connect(amount).connect(send);
    }
    wet.connect(mix);
    let next=0;
    return {
      update(v,stage){
        if(ctx.currentTime<next)return;
        next=ctx.currentTime+.163;
        roomLevels(v,stage).forEach((v,i)=>levels[i].setTargetAtTime(v,ctx.currentTime,.115));
      },
      audible(on){wet.gain.setTargetAtTime(on?1:0,ctx.currentTime,.007)}
    };
  }catch{return null} // The direct buses are already connected.
}

export function environmentMix(ctx){
  const mix=ctx.createGain(),r=random(6195);
  mix.gain.value=0;mix.connect(ctx.destination);
  const buses={};
  for(const name of ['music','effects','ambience','voices','steps','claps']){
    buses[name]=ctx.createGain();buses[name].connect(mix);
  }
  const room=roomSend(ctx,mix,buses);
  const source=ctx.createBufferSource(),n=Math.floor(ctx.sampleRate*7.14);
  source.buffer=ctx.createBuffer(2,n,ctx.sampleRate);
  for(let channel=0;channel<2;channel++){
    const a=source.buffer.getChannelData(channel);
    for(let i=0;i<n;i++)a[i]=r(-1,1);
  }
  source.loop=true;
  function band(type,hz,q){
    const b=ctx.createBiquadFilter();
    b.type=type;b.frequency.value=hz;b.Q.value=q;
    return b;
  }
  const pan=ctx.createStereoPanner();pan.connect(buses.ambience);
  function channel(input,destination=buses.ambience){
    const out=ctx.createGain();out.gain.value=0;
    input.connect(out).connect(destination);
    return out.gain;
  }
  function wash(hz,q,period,depth,destination=buses.ambience){
    const filter=band('bandpass',hz,q);
    const mod=ctx.createGain(),lfo=ctx.createOscillator(),amount=ctx.createGain();
    lfo.frequency.value=1/period;amount.gain.value=depth;
    lfo.connect(amount).connect(mod.gain);lfo.start();
    source.connect(filter).connect(mod);
    return channel(mod,destination);
  }
  const waterPan=ctx.createStereoPanner(),drivePan=ctx.createStereoPanner();
  waterPan.connect(buses.ambience);drivePan.connect(buses.ambience);
  const surf=wash(347,.538,5.78,.614,waterPan);
  const spray=wash(2640,.69,3.79,.58,waterPan);
  const mechanism=channel(source.connect(band('bandpass',154,1.41)),drivePan);
  const voices=wash(683,2.23,7.38,.248,pan);
  const presence=wash(1278,3.79,5.38,.526,pan);
  const cheers=ctx.createBufferSource();
  cheers.buffer=applause(ctx);cheers.loop=true;
  const crowd=channel(cheers,pan);
  cheers.start();
  const wind=wash(136,.738,12.4,.394);
  const motor=ctx.createOscillator(),low=band('lowpass',217,.49);
  motor.type='sawtooth';motor.frequency.value=41;motor.connect(low);
  const rev=channel(low,buses.effects);
  const steps=impacts(ctx,7031);
  motor.start();source.start();
  const set=(param,value,tau=.12)=>param.setTargetAtTime(value,ctx.currentTime,tau);
  function strike(surface,side,strength){
    const src=ctx.createBufferSource(),p=ctx.createStereoPanner(),volume=ctx.createGain();
    p.pan.value=side*.169;
    volume.gain.value=strength*.24;
    src.buffer=steps[surface][Math.floor(r(0,4))];src.playbackRate.value=r(.925,1.074);
    src.connect(volume).connect(p).connect(buses.steps);src.start();
  }
  const report=thunder(ctx),pending=new Set();
  const palms=handclaps(ctx);
  function contact(type,side,distance,surface,behind=0){
    if(distance>.734||pending.size>15)return;
    const clap=type==='clap',samples=clap?palms:steps[surface];
    const src=ctx.createBufferSource(),p=ctx.createStereoPanner(),volume=ctx.createGain();
    const range=clamp((.734-distance)/.66);
    p.pan.value=clamp(side,-1,1)*.829;
    volume.gain.value=(clap?.234:.101)*range*range*(1.-.314*behind);
    src.buffer=samples[Math.floor(r(0,samples.length))];
    src.playbackRate.value=r(.922,1.077);
    if(behind>.04)src.connect(band('lowpass',Math.min(ctx.sampleRate*.476,12400-8720*behind),.636)).connect(volume);
    else src.connect(volume);
    volume.connect(p).connect(clap?buses.claps:buses.steps);
    pending.add(src);src.onended=()=>pending.delete(src);
    src.start(ctx.currentTime+distance*8/343);
  }
  let lastRally=-10;
  function rally(){
    const at=ctx.currentTime;
    if(at-lastRally<1.8)return;
    lastRally=at;
    const src=ctx.createBufferSource(),volume=ctx.createGain();
    src.buffer=cheers.buffer;
    src.playbackRate.value=r(1.018,1.156);
    volume.gain.value=0;
    volume.gain.setValueAtTime(0,at+.161);
    volume.gain.linearRampToValueAtTime(.683,at+.68);
    volume.gain.exponentialRampToValueAtTime(.0001,at+3.27);
    volume.gain.linearRampToValueAtTime(0,at+3.31);
    src.connect(volume).connect(buses.ambience);
    pending.add(src);src.onended=()=>pending.delete(src);
    src.start(at+.158,r(0,9.6),3.64);
  }
  function boom(distance,side,strength){
    const src=ctx.createBufferSource(),p=ctx.createStereoPanner(),volume=ctx.createGain();
    p.pan.value=side*.71;
    volume.gain.value=.077*strength/(1+distance*.058);
    src.buffer=report;src.playbackRate.value=r(.84,1.095);
    src.connect(volume).connect(p).connect(buses.effects);
    pending.add(src);src.onended=()=>pending.delete(src);
    // Eight metres per world unit, with the sound arriving after the flash.
    src.start(ctx.currentTime+distance*8/343);
  }
  const splash=landmarkSound(ctx,false),roller=landmarkSound(ctx,true),eddy=random(8259);
  let previous,foot=-1,air=0,last=-1,previousStride=0,lastCar=null,nextDrop=0;
  function soundAt(buffer,volume,destination,rate){
    const src=ctx.createBufferSource(),amp=ctx.createGain();
    src.buffer=buffer;src.playbackRate.value=rate;
    amp.gain.value=volume;
    src.connect(amp).connect(destination);
    pending.add(src);src.onended=()=>pending.delete(src);
    src.start();
  }
  function reset(){
    previous=null;foot=-1;air=0;last=-1;
    lastCar=null;nextDrop=0;
    for(const source of pending)source.stop();
    pending.clear();
  }
  function update(v,stage=false,yaw=0){
    const walking=stage||v.walking,boat=v.mode==='boat';
    const stride=footfall(v.stride,v.speed??0);
    // Speed decays for a few frames against a barrier. The gait threshold
    // can move through a stationary foot during that decay.
    const stepped=stride!==foot&&v.stride>previousStride;
    const landing=air>0&&v.air===0;
    if(walking&&!v.air&&v===previous&&(landing||stepped&&(stage||v.speed>.04))){
      const surface=stage?0:v.field.surface(v.x,v.z);
      strike(surface,stride%2?1:-1,landing?1.239:stage?.518:clamp(.426+.927*v.speed));
    }
    foot=stride;previousStride=v.stride;previous=v;air=v.air||0;
    if(ctx.currentTime-last<.056)return;
    last=ctx.currentTime;
    room?.update(v,stage);
    const distance=stage?0:v.musicDistance;
    const shore=stage?0:boat||v.island?1:clamp((Math.hypot(v.x,v.z*1.283)-12.51)/5.74);
    const audience=stage?1:clamp(1-distance/10.64);
    const speed=stage?0:Math.abs(v.speed);
    const az=stage?yaw:v.yaw-Math.atan2(v.x-stages[v.music].x,v.z-stages[v.music].z);
    const site=stage?null:landmarkLevels(v);
    const stream=site?.water??0;
    set(waterPan.pan,site?.pan??0);
    set(drivePan.pan,site?.side??0);
    set(mechanism,.086*(site?.motor??0));
    if(site?.splash>.025&&ctx.currentTime>=nextDrop){
      soundAt(splash,.14*site.splash,waterPan,eddy(.93,1.06));
      nextDrop=ctx.currentTime+eddy(1.79,2.41);
    }
    // One roller at the platform every 1/24 revolution. A pause or
    // dropped frame never produces a queue of overdue sounds.
    const car=site?.motor>.025&&Number.isFinite(v.wheel)?Math.floor(v.wheel*24/TAU):null;
    if(car!=null&&lastCar!=null&&car>lastCar)soundAt(roller,.26*site.motor,drivePan,.95+.02*(car%6));
    lastCar=car;
    set(pan.pan,Math.sin(az)*.68);
    set(surf,.078*shore+.046*stream);
    set(spray,.019*shore+.046*stream+(boat?.024*speed:0));
    set(wind,.034+.021*speed+(v.mode==='wheel'?.055:0));
    set(voices,.089*audience);set(presence,.039*audience);
    set(crowd,(stage?.384:.316)*audience);
    set(motor.frequency,37+speed*29,.068);
    set(rev,boat?.034+.024*speed:0,.074);
  }
  // Apply saved mutes before the first sound can reach the bus. The
  // short crossfade is only for live slider changes.
  let initial=true;
  function channels(values){
    for(const [key,bus] of Object.entries(buses)){
      const k=key==='steps'||key==='claps'?'effects':key;
      if(initial)bus.gain.value=values[k]??1;
      else set(bus.gain,values[k]??1,.017);
    }
    initial=false;
  }
  function level(v,duck=1){
    set(mix.gain,v*duck,.036);
    room?.audible(v>0&&duck===1);
  }
  return {output:mix,buses,update,reset,boom,rally,contact,channels,level};
}

export function soundscape(){
  let ctx,mix,studio,speakers,company,timer,on=false,active=false,radio=false,volume=1,duck=1;
  let levels={};
  function channels(values){
    levels=values;
    mix?.channels(values);
  }
  function sync(){
    clearTimeout(timer);
    if(!ctx)return;
    const live=on&&active&&!document.hidden;
    mix.level(live?volume:0,duck);
    speakers?.live(live&&volume>0&&!radio);
    if(!live||!volume)company?.stop();
    if(live){
      if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});
    }else{
      mix.reset();
      timer=setTimeout(()=>ctx.suspend().catch(()=>{}),233);
    }
  }
  // Reopen a saved sound preference only after an actual input gesture.
  function unlock(){
    if(!on||!active||ctx?.state==='running'||!window.AudioContext)return;
    if(!ctx){
      ctx=new AudioContext({latencyHint:'interactive'});
      mix=environmentMix(ctx);
      channels(levels);
      studio={ctx,output:mix.buses.effects};
      if(ctx.createDelay)speakers=venueSound(ctx,mix.buses.music);
    }
    sync();
    return true;
  }
  document.addEventListener('visibilitychange',sync);
  return {
    unlock,channels,
    radio(value){if(radio!==value){radio=value;sync()}},
    program(){return speakers?.program()},
    enable(value){on=value;sync()},
    focus(value){active=value;sync()},
    volume(value){volume=value;sync()},
    dialogue(speaking){
      duck=speaking?.35:1;
      if(mix&&active&&on&&!document.hidden)mix.level(volume,duck);
    },
    boom(distance,side,power){
      if(on&&active&&mix&&!document.hidden)mix.boom(distance,side,power);
    },
    rally(){if(on&&active&&mix&&!document.hidden)mix.rally()},
    get company(){
      if(this.listening)return company??=overhear(ctx,mix.buses.voices);
    },
    // Other Free Roam sounds connect to this output. The switch, the volume,
    // the ducking under dialogue and page visibility then apply to them.
    // Null whenever nothing should play.
    get studio(){return this.listening&&ctx.state==='running'?studio:null},
    hush(id){company?.stop(id)},
    get listening(){return !!(on&&active&&mix&&volume>0&&!document.hidden)},
    contact(type,side,distance,surface,behind){
      if(this.listening)mix.contact(type,side,distance,surface,behind);
    },
    update(v,stage,yaw,index){
      if(!on||!active||!mix)return;
      mix.update(v,stage,yaw);
      speakers?.update(v,stage?index:-1,yaw);
    }
  };
}
