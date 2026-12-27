// Sound effects for Free Roam: fists, water, vehicles, security and stings.
// Everything is synthesised. One-shots are rendered once into short buffers,
// a few per second after the sound comes on, and loops are kept alive by the
// update. A paused or hidden game therefore goes quiet by itself. The mix
// belongs to soundscape.js, so the Island sounds switch, the volume and the
// ducking under dialogue apply here too.
import {TAU,clamp,random} from './model.js';

const {sin,cos,exp,abs,min,max,PI}=Math;
export const rate=24000;
const VOICES=24;

// A resonant band pass whose centre may move from sample to sample.
function band(){
  let low=0,mid=0;
  return (x,hz,damp=.6)=>{
    const k=2*sin(PI*min(hz,rate/7)/rate);
    low+=k*mid;
    mid+=k*(x-low-damp*mid);
    return mid;
  };
}
function lowpass(){
  let y=0;
  return (x,k)=>y+=k*(x-y);
}
// An oscillator that keeps its phase while the pitch slides.
function tone(shape=sin){
  let phase=0;
  return hz=>shape(phase+=TAU*hz/rate);
}
const reed=p=>sin(p)+.52*sin(2*p)+.31*sin(3*p)+.19*sin(4*p)+.12*sin(5*p);
const bell=(t,hz,decay)=>exp(-decay*t)*(sin(TAU*hz*t)+.42*exp(-decay*.9*t)*sin(TAU*hz*2.002*t)+.16*exp(-decay*2*t)*sin(TAU*hz*3.01*t));
const swell=(t,rise)=>1-exp(-t/rise);
// Notes of a short phrase: [start, frequency, decay, level].
const phrase=notes=>()=>t=>{
  let a=0;
  for(const [at,hz,decay,level] of notes)if(t>=at)a+=level*swell(t-at,.004)*bell(t-at,hz,decay);
  return a;
};

// name: [seconds, variants, make(random) => sample(t), saturation]
// Saturation rounds off the first spike, so the body of a blow is heard.
const recipes={
  whoosh:[.27,3,r=>{
    const b=band(),top=r(.88,1.16);
    return t=>{const u=t/.27;return b(r(-1,1),(380+1450*sin(PI*u)**2)*top,.42)*sin(PI*u**.8)**2};
  }],
  punch:[.3,4,r=>{
    const body=tone(),low=lowpass(),slap=band(),p=r(.88,1.14);
    return t=>.95*body((58+118*exp(-34*t))*p)*exp(-17*t)+1.5*low(r(-1,1),.2)*exp(-52*t)+.6*slap(r(-1,1),1500*p,.5)*exp(-88*t);
  },2.2],
  slap:[.2,2,r=>{
    const b=band(),p=r(.9,1.1);
    return t=>b(r(-1,1),930*p,.34)*(exp(-46*t)+.4*exp(-abs(t-.022)*190));
  },1.6],
  fall:[.62,2,r=>{
    const body=tone(),low=lowpass(),again=tone();
    return t=>body(46+70*exp(-20*t))*exp(-11*t)+2.1*low(r(-1,1),.09)*exp(-13*t)+
      (t>.19?.45*again(52+30*exp(-20*(t-.19)))*exp(-16*(t-.19)):0);
  },1.8],
  burst:[.52,4,r=>{
    const wet=band(),spray=band(),pop=tone(),p=r(.85,1.2),drops=Array.from({length:9},()=>[r(.05,.4),r(900,2700),r(.04,.13)]);
    return t=>{
      let a=.8*pop(150+520*exp(-70*t))*exp(-42*t)+1.1*wet(r(-1,1),(620+1500*exp(-15*t))*p,.55)*exp(-13*t)+.5*spray(r(-1,1),3000,.7)*exp(-20*t);
      for(const [at,hz,v] of drops)if(t>at&&t<at+.1)a+=v*sin(TAU*hz*(t-at)*(1+3.2*(t-at)))*exp(-70*(t-at));
      return a;
    };
  },2.6],
  splat:[.2,4,r=>{
    const b=band(),p=r(.8,1.25);
    return t=>b(r(-1,1),(760+1700*exp(-30*t))*p,.5)*swell(t,.003)*exp(-23*t);
  },1.4],
  plunge:[1.3,2,r=>{
    const deep=lowpass(),b=band(),s=band(),drops=Array.from({length:16},()=>[r(.22,1.1),r(700,2300),r(.03,.1)]);
    return t=>{
      let a=2.6*deep(r(-1,1),.055)*exp(-5*t)+.95*b(r(-1,1),420+900*exp(-4*t),.7)*swell(t,.02)*exp(-4.4*t)+.34*s(r(-1,1),2500,.8)*swell(t,.06)*exp(-3.6*t);
      for(const [at,hz,v] of drops)if(t>at&&t<at+.15)a+=v*sin(TAU*hz*(t-at)*(1+2.6*(t-at)))*exp(-48*(t-at));
      return a;
    };
  },2],
  bubble:[.13,4,r=>{
    const o=tone(),p=r(.78,1.3);
    return t=>o((430+4300*t)*p)*swell(t,.006)*exp(-30*t);
  }],
  pump:[.2,3,r=>{
    const air=band(),k=band(),p=r(.92,1.09);
    return t=>1.2*air(r(-1,1),(620+3600*t)*p,.5)*sin(PI*min(1,t/.16))**2*.6+k(r(-1,1),1900*p,.16)*(.8*exp(-150*t)+(t>.15?exp(-190*(t-.15)):0));
  }],
  click:[.06,2,r=>{
    const b=band(),p=r(.9,1.1);
    return t=>b(r(-1,1),2100*p,.2)*exp(-130*t);
  }],
  empty:[.3,2,r=>{
    const b=band();
    return t=>b(r(-1,1),1500-2300*t,.4)*exp(-9*t)*(.35+.65*(sin(TAU*31*t)>.1))*swell(t,.004);
  }],
  coin:[.55,3,r=>{
    const f=1480*r(.985,1.015);
    return t=>.5*bell(t,f,13)+(t>.062?.6*bell(t-.062,f*1.335,9):0);
  }],
  star:[.7,5,(r,i)=>{
    const f=392*2**([0,2,4,7,9][i]/12);
    return t=>swell(t,.006)*(.7*bell(t,f,5.4)+.4*bell(t,f*1.5,6.4)+.12*reed(TAU*f*t)*exp(-9*t));
  }],
  crash:[.95,3,r=>{
    const low=lowpass(),panel=[r(210,330),r(390,560),r(710,980),r(1240,1700)],rattle=band(),b=band();
    return t=>{
      let a=1.9*low(r(-1,1),.1)*exp(-11*t)+.85*b(r(-1,1),1100,.7)*exp(-22*t);
      for(let i=0;i<4;i++)a+=.2*sin(TAU*panel[i]*t+2*sin(TAU*panel[i]*.37*t))*exp(-(9+4*i)*t);
      return a+.5*rattle(r(-1,1),2900,.3)*exp(-6*t)*max(0,sin(TAU*(17-9*t)*t))**3;
    };
  },3.4],
  bump:[.3,3,r=>{
    const o=tone(),low=lowpass(),p=r(.9,1.15);
    return t=>o((62+60*exp(-28*t))*p)*exp(-16*t)+1.3*low(r(-1,1),.13)*exp(-34*t);
  },1.5],
  thunk:[.24,2,r=>{
    const o=tone(),b=band();
    return t=>.7*o(118+60*exp(-40*t))*exp(-25*t)+.6*b(r(-1,1),760,.3)*(exp(-90*t)+(t>.07?.7*exp(-110*(t-.07)):0));
  },1.6],
  // A thin can chatters on a wooden shelf. The striker has a much
  // longer decay and two slightly different modes in its brass shell.
  tin:[.55,3,r=>{
    const f=r(1.84,2.23)*1000,b=band(),again=r(.125,.21);
    const ring=t=>t<0?0:(sin(t*TAU*f)+.51*sin(t*TAU*f*1.53))*exp(-37*t)+
      b(r(-1,1),1320,.36)*exp(-61*t);
    return t=>ring(t)+.45*ring(t-again)+.27*ring(t-again*1.51);
  },1.6],
  brass:[1.92,1,r=>{
    const b=band();
    return t=>.63*b(r(-1,1),3200,.57)*exp(-63*t)+
      (.53*sin(TAU*691*t)+.38*sin(TAU*694.2*t))*exp(-2.3*t)+
      .32*sin(TAU*1792*t)*exp(-4.7*t)+.15*sin(TAU*2883*t)*exp(-7.8*t);
  }],
  horn:[.58,1,()=>{
    const a=tone(reed),b=tone(reed),f=lowpass();
    return t=>f(a(349)+b(440),.3)*swell(t,.012)*(1-clamp((t-.44)/.13));
  }],
  beep:[.34,1,()=>{
    const a=tone(reed),f=lowpass();
    return t=>f(a(620),.34)*swell(t,.006)*((t<.12||t>.17)?1:.05)*(1-clamp((t-.27)/.06));
  }],
  airhorn:[.7,1,()=>{
    const a=tone(reed),b=tone(reed),f=lowpass();
    return t=>f(a(233)+.8*b(294),.42)*swell(t,.02)*(1-clamp((t-.52)/.17));
  }],
  whistle:[.72,2,r=>{
    const o=tone(),b=band(),p=r(.97,1.03);
    return t=>{
      const pea=.5+.5*sin(TAU*38*t),open=swell(t,.012)*(1-clamp((t-.5)/.2));
      return (o((2280+130*pea)*p)*(.55+.45*pea)+.16*b(r(-1,1),2400,.3))*open;
    };
  }],
  // Speech rhythm without words, through a small speaker.
  radio:[.95,4,r=>{
    const voice=tone(reed),b=band(),c=band(),pitch=r(105,150);
    const parts=Array.from({length:6},(_,i)=>[.09+i*.12+r(0,.03),r(.05,.1),r(.8,1.25),r(520,1700)]);
    return t=>{
      let v=0,open=700;
      for(const [at,long,up,f] of parts)if(t>at&&t<at+long){v=sin(PI*(t-at)/long)*up;open=f}
      const hiss=t<.86?.09*c(r(-1,1),1900,.8):0;
      const key=(t<.045||t>.83&&t<.88)?.3*sin(TAU*1180*t):0;
      return b(voice(pitch*(1+.12*sin(TAU*2.7*t)))*v,open,.45)*.8+hiss+key;
    };
  }],
  down:[1.5,1,r=>{
    const o=tone(),low=lowpass();
    return t=>o(34+58*exp(-3.4*t))*exp(-2.7*t)*swell(t,.008)+.8*low(r(-1,1),.03)*exp(-4*t);
  }],
  started:[.95,1,phrase([[0,293.66,5,.5],[.11,440,5,.55],[.22,587.33,3.7,.6]])],
  step:[.55,1,phrase([[0,587.33,7,.5],[.09,880,6,.5]])],
  done:[1.9,1,phrase([[0,392,4,.5],[.12,493.88,4,.5],[.24,587.33,3.6,.5],[.38,783.99,2.3,.6],[.38,493.88,2.4,.3],[.4,196,2.2,.45]])],
  failed:[1.4,1,phrase([[0,349.23,4,.55],[.17,311.13,3.6,.55],[.36,233.08,2.4,.6],[.36,116.54,2.2,.5]])],
  medal:[1.5,1,phrase([[0,880,5,.4],[.07,1108.7,5,.4],[.14,1318.5,4.2,.42],[.23,1760,2.9,.42]])],
  away:[1.6,1,phrase([[0,587.33,3.4,.5],[.16,440,3.4,.4],[.32,739.99,2.5,.5]])]
};
export const effects=Object.keys(recipes);
export const variants=name=>recipes[name][1];

// Pure, so the levels and the ends can be checked without a sound card.
export function render(name,variant=0){
  const [seconds,,make,drive]=recipes[name];
  let seed=2166136261;
  for(const c of name)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  const next=make(random((seed+variant*7919)%2147483647),variant);
  const n=Math.ceil(seconds*rate),a=new Float32Array(n);
  let before=0,y=0,peak=0;
  for(let i=0;i<n;i++){
    // Remove any offset, and open and close softly to avoid clicks.
    const x=next(i/rate);
    y=x-before+.9965*y;before=x;
    a[i]=y*min(1,i/28,(n-1-i)/300);
    peak=max(peak,abs(a[i]));
  }
  const round=drive?x=>Math.tanh(drive*x)/Math.tanh(drive):x=>x;
  if(peak)for(let i=0;i<n;i++)a[i]=.92*round(a[i]/peak);
  return a;
}
// Seamless beds. The ends cross-fade over a tenth of a second.
export function bed(name){
  const r=random(name==='pulse'?90211:4177),over=Math.floor(rate*.1);
  const seconds=name==='pulse'?60/112*8:name==='gurgle'?2.3:2.1,n=Math.round(seconds*rate);
  const a=new Float32Array(n+over);
  if(name==='pulse'){
    // A low, patient figure of eight beats. The last one leans forward.
    const beat=60/112,hits=[[0,41.2,1],[1.5,41.2,.5],[2,49,.72],[3,41.2,.9],[4,41.2,1],[5.5,41.2,.5],[6,55,.76],[7,49,.86],[7.5,49,.5]];
    for(const [at,hz,v] of hits){
      const from=Math.round(at*beat*rate),o=tone(p=>sin(p)+.34*sin(2*p)+.12*sin(3*p));
      for(let i=0;i<rate*.6;i++){
        const t=i/rate;
        a[(from+i)%n]+=v*o(hz*(1+.55*exp(-42*t)))*swell(t,.005)*exp(-7.4*t)*(1-clamp((t-.5)/.1));
      }
    }
    for(let i=0;i<16;i++)for(let k=0,from=Math.round(i*beat*.5*rate);k<1100;k++)a[from+k]+=.07*(i%2?1:.55)*r(-1,1)*exp(-k/170)*min(1,k/20);
  }else{
    const g=name==='gurgle',b=band();
    let bubble=0,phase=0,hz=300,quiet=0;
    for(let i=0;i<a.length;i++){
      if(!g){a[i]=r(-1,1);continue}
      if(--quiet<0){quiet=rate*r(.03,.085);bubble=r(.4,1);hz=r(210,560)}
      hz*=1.00017;bubble*=.99955;phase+=TAU*hz/rate;
      a[i]=.8*bubble*sin(phase)+.62*b(r(-1,1),850,.7);
    }
  }
  if(name!=='pulse')for(let i=0;i<over;i++){
    const u=i/over;
    a[i]=a[i]*Math.sqrt(u)+a[n+i]*Math.sqrt(1-u);
  }
  let peak=0;
  for(let i=0;i<n;i++)peak=max(peak,abs(a[i]));
  const out=a.slice(0,n);
  for(let i=0;i<n;i++)out[i]*=.9/peak;
  return out;
}
// Level, side and brightness of a sound at a distance. 1 unit is 8 m.
export function hear(ears,x,z,reach=1,out={}){
  const dx=x-ears.x,dz=z-ears.z,d=Math.hypot(dx,dz);
  const s=sin(ears.yaw),c=cos(ears.yaw),right=dx*c-dz*s,ahead=-dx*s-dz*c;
  const near=clamp(d/.35);
  out.distance=d;
  out.level=max(0,1/(1+(d/(.85*reach))**2)-.03)/.97;
  out.side=d>1e-4?clamp(right/d*.82*near,-1,1):0;
  out.bright=max(700,11000*exp(-d*.26))*(1-.42*near*clamp(-ahead/(d||1)));
  return out;
}
// Water, by tool: centre, width, level and tape speed of the noise.
const jets={pistol:[3300,.9,.17,1.12],pump:[2500,.7,.23,1],triple:[2100,.55,.26,.94],cannon:[1150,.42,.42,.74]};
// Engines: idle and top pitch, harmonics and level. Electric ones whine.
const engines={
  cart:{idle:52,top:228,level:.085,open:900,electric:true},scooter:{idle:84,top:470,level:.06,open:1500,electric:true},
  board:{idle:66,top:370,level:.065,open:1300,electric:true},buggy:{idle:31,top:118,level:.19,open:620},
  quad:{idle:36,top:142,level:.17,open:720},ski:{idle:39,top:151,level:.17,open:880}
};
const horns={cart:'beep',scooter:'beep',board:'beep',ski:'airhorn'};

export function effectsAudio(world){
  const ears={x:0,z:0,yaw:0},ear={},ready=new Map(),beds={},voices=new Set();
  const queue=effects.flatMap(name=>Array.from({length:variants(name)},(_,i)=>name+i));
  const r=random(60913),recent=new Map();
  let rig=null,wait=0,warm=0,motor=null;
  let streaming=0,weapon='',filling=0,level=0,sliding=0,slideAt={x:0,z:0},spraySound=0,chatter=5,played=0;

  function buffer(key){
    let b=ready.get(key);
    if(!b){
      const [,name,i]=/^(\D+)(\d+)$/.exec(key),pcm=render(name,Number(i));
      b=rig.ctx.createBuffer(1,pcm.length,rate);
      b.copyToChannel(pcm,0);
      ready.set(key,b);
    }
    return b;
  }
  function wire({ctx,output}){
    const fx=ctx.createGain(),guard=ctx.createDynamicsCompressor();
    fx.gain.value=.62;
    guard.threshold.value=-15;guard.knee.value=12;guard.ratio.value=6;guard.attack.value=.003;guard.release.value=.17;
    fx.connect(guard).connect(output);
    rig={ctx,fx};
    ready.clear();voices.clear();motor=null;
    for(const k in beds)delete beds[k];
  }
  // Not more than one of a kind within a few hundredths of a second.
  function often(name,gap){
    const now=rig.ctx.currentTime,last=recent.get(name)??-9;
    if(now>=last&&now-last<gap)return true;
    recent.set(name,now);
    return false;
  }
  const open=()=>{
    const s=world.sounds?.studio;
    if(!s)return false;
    if(rig?.ctx!==s.ctx)wire(s);
    ears.x=world.journey.x;ears.z=world.journey.z;ears.yaw=world.journey.yaw;
    return true;
  };
  function play(name,volume=1,{x,z,reach=1,speed=1,delay=0,gap=.035,variant}={}){
    if(!open()||often(name,gap))return;
    const placed=Number.isFinite(x)&&Number.isFinite(z);
    if(placed)hear(ears,x,z,reach,ear);
    const v=volume*(placed?ear.level:1);
    if(v<.004)return;
    const {ctx,fx}=rig,now=ctx.currentTime;
    if(voices.size>=VOICES){
      // Let the quietest voice go, unless this one is quieter still.
      let least=null;
      for(const o of voices)if(!least||o.volume<least.volume)least=o;
      if(least.volume>v)return;
      least.gain.gain.setTargetAtTime(0,now,.008);least.source.stop(now+.05);
      voices.delete(least);
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer(name+(variant??Math.floor(r(0,variants(name)))));
    source.playbackRate.value=speed*(variant==null?r(.95,1.055):1);
    gain.gain.value=v;
    let end=source.connect(gain);
    if(placed&&(ear.distance>.35||abs(ear.side)>.05)){
      const pan=ctx.createStereoPanner(),dull=ctx.createBiquadFilter();
      pan.pan.value=ear.side;dull.type='lowpass';dull.frequency.value=min(ear.bright,ctx.sampleRate*.45);
      end=end.connect(dull).connect(pan);
      delay+=ear.distance*8/343;
    }
    end.connect(fx);
    const voice={source,gain,volume:v};
    voices.add(voice);
    source.onended=()=>{voices.delete(voice);end.disconnect()};
    source.start(now+delay);
    played++;
  }
  // A looping bed with a filter. It fades by itself when nobody feeds it.
  function feed(key,name,type,volume,hz,q,speed=1,side=0){
    const {ctx,fx}=rig,now=ctx.currentTime;
    let b=beds[key];
    if(!b){
      if(volume<=0)return;
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
      let pcm=ready.get(name);
      if(!pcm){
        const a=bed(name);
        pcm=ctx.createBuffer(1,a.length,rate);pcm.copyToChannel(a,0);
        ready.set(name,pcm);
      }
      source.buffer=pcm;source.loop=true;
      filter.type=type;filter.frequency.value=hz;filter.Q.value=q;gain.gain.value=0;
      source.connect(filter).connect(gain).connect(pan).connect(fx);
      source.start(now,r(0,pcm.duration));
      b=beds[key]={source,filter,gain,pan,quiet:now};
    }
    if(volume>0)b.quiet=now;
    else if(now-b.quiet>3){b.source.stop();b.pan.disconnect();delete beds[key];return}
    const g=b.gain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(volume,now,volume>0?.035:.06);
    g.setTargetAtTime(0,now+.5,.09);
    b.filter.frequency.setTargetAtTime(hz,now,.05);
    b.source.playbackRate.setTargetAtTime(speed,now,.05);
    b.pan.pan.setTargetAtTime(side,now,.05);
  }
  // Two detuned oscillators and one an octave up. Petrol engines also shake.
  function drive(v,kind){
    const {ctx,fx}=rig,now=ctx.currentTime,spec=engines[kind]??engines.cart;
    if(!motor){
      if(!v)return;
      const make=(type,detune)=>{const o=ctx.createOscillator();o.type=type;o.detune.value=detune;o.start();return o};
      const low=make('sawtooth',-6),second=make('square',7),whine=make('sine',0),shake=make('sine',0);
      const body=ctx.createGain(),high=ctx.createGain(),depth=ctx.createGain(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      filter.type='lowpass';filter.Q.value=.8;gain.gain.value=0;body.gain.value=.5;
      low.connect(body);second.connect(body);body.connect(filter);whine.connect(high).connect(filter);
      shake.connect(depth).connect(body.gain);filter.connect(gain).connect(fx);
      motor={low,second,whine,shake,body,high,depth,filter,gain,quiet:now,revs:0,all:[low,second,whine,shake]};
    }
    if(v)motor.quiet=now;
    else if(now-motor.quiet>3){for(const o of motor.all)o.stop();motor.gain.disconnect();motor=null;return}
    const pace=v?clamp(abs(v.speed??0)/(v.top??v.spec?.top??1.6)):0;
    const pull=v?clamp(abs(v.throttle??(pace>.02?.6:0))):0;
    // Gears drop the revs a little, and wheels in the air spin up.
    const gears=spec.electric?pace:(pace*3.02%1)*.36+pace*.64;
    motor.revs+=((v?.air>.05?.2+.8*pull:0)+gears*.86+pull*.14-motor.revs)*.3;
    const hz=spec.idle+(spec.top-spec.idle)*clamp(motor.revs,0,1.15);
    for(const [o,k] of [[motor.low,1],[motor.second,.5],[motor.whine,spec.electric?6.02:3],[motor.shake,.25]])o.frequency.setTargetAtTime(hz*k,now,.045);
    motor.high.gain.setTargetAtTime(spec.electric?.34*pace+.05*pull:.05,now,.06);
    motor.body.gain.setTargetAtTime(spec.electric?.24:.5,now,.06);
    motor.depth.gain.setTargetAtTime(spec.electric?0:.2-.12*pace,now,.06);
    motor.filter.frequency.setTargetAtTime(spec.open*(.62+1.5*motor.revs+.5*pull),now,.06);
    const loud=v?spec.level*(spec.electric?.3+.7*max(pace,pull*.6):.5+.34*pull+.2*pace):0,g=motor.gain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(loud,now,.07);g.setTargetAtTime(0,now+.5,.1);
  }

  const force=(e,least=.3,span=.7)=>clamp(least+span*clamp(e.power??e.speed??.6),0,1);
  const mine=e=>e.by===world.player||e.by===world.journey||e.by==='player'||e.vehicle!=null&&e.vehicle===world.journey.ride;
  const at=(e,more={})=>({x:e.x,z:e.z,...more});
  const listeners={
    cue({id}){
      if(id==='dark'){play('thunk',.65);play('down',.35,{speed:.65,delay:.09})}
      if(id==='backup'){play('click',.4);play('started',.45,{delay:.2})}
      if(id==='show'){play('medal',.52);world.sounds?.rally?.()}
    },
    switch:e=>play('click',.44,at(e)),
    punch:e=>play('whoosh',.24*force(e),at(e)),
    hit:e=>play('punch',.62*force(e,.5,.5),at(e)),
    block:e=>play('slap',.46,at(e)),
    knockout:e=>play('fall',.6,at(e,{delay:.13})),
    down:()=>play('down',.8),
    recovered:()=>play('step',.18),
    spray(e){streaming=.17;weapon=e.weapon?.id??e.weapon??'pump'},
    soak:e=>play('splat',.13+.2*clamp(e.amount??.3),at(e,{gap:.07})),
    refill(e){filling=.24;level=Number.isFinite(e.amount)&&e.amount<=1?e.amount:world.byId.soakers?.current?.level??.5},
    dry:e=>play('empty',.24,at(e,{gap:.34})),
    burst:e=>play('burst',.6,at(e,{reach:1.4})),
    tool:()=>play('click',.24,{gap:.06}),
    mount(e){play('thunk',.42,at(e))},
    dismount:e=>play('thunk',.3,at(e,{speed:1.13})),
    crash:e=>play('crash',.75*force(e,.35),at(e,{reach:1.7,gap:.14})),
    bump:e=>play('bump',.48*force(e,.3),at(e,{gap:.09})),
    stunt(e){play('bump',.4,{speed:.9});if((e.score??0)>0)play('step',.22,{delay:.1})},
    horn:e=>play(horns[e.kind??e.vehicle?.kind]??'horn',.34,at(e,{reach:1.8,gap:.2,variant:0})),
    skid(e){sliding=.16;slideAt.x=e.x;slideAt.z=e.z},
    splash:e=>play('plunge',.62*force(e,.4),at(e,{reach:1.4,gap:.3})),
    carnival(e){
      // The animator emits these at release or contact, even when the
      // final score has already been awarded.
      switch(e.kind){
        case 'throw':play('whoosh',.17,at(e,{speed:1.25}));break;
        case 'strike':play('thunk',.53,at(e,{speed:.82}));break;
        case 'brass':play('brass',.35,at(e));break;
        case 'tin':play('tin',.41,at(e));break;
        case 'miss':play('thunk',.24,at(e));break;
        case 'net':play('whoosh',.32,at(e,{speed:1.73}));break;
        case 'rim':play('tin',.28,at(e,{speed:.68}));break;
      }
    },
    heat(e){
      if(e.stars>(e.previous??0)){
        play('star',.4,{variant:clamp(e.stars-1,0,4)});
        play('whistle',.2,at(e,{delay:.34,gap:2}));
        chatter=2.2;
      }
    },
    busted(e){play('whistle',.3,at(e,{gap:1}));play('failed',.42,{delay:.5})},
    evaded:()=>play('away',.4),
    job(e){
      const [name,v]={started:['started',.4],step:['step',.3],done:['done',.5],failed:['failed',.42]}[e.state]??[];
      if(name)play(name,v,{gap:.3});
    },
    game(e){
      if(/^start/.test(e.state))play('started',.36,{speed:1.12});
      else if(e.medal)play('medal',.46,{delay:.1});
      else if(/done|finish|won|over|end|complete/.test(e.state))play('done',.44);
      else if(/fail|lost/.test(e.state))play('failed',.38);
    },
    collect:()=>play('medal',.34),
    cash(e){play('coin',e.amount>0?.32:.2,{speed:e.amount>0?1:.78,gap:.12,delay:.05})},
    buy:()=>play('step',.3,{delay:.16}),
    say(e){if(e.radio)play('radio',.17,{gap:.8})}
  };
  for(const [type,fn] of Object.entries(listeners))world.on(type,e=>{if(world.sounds?.studio)fn(e)});

  // Where a security message comes from: the closest guard on the map.
  function guard(){
    let best=null,d=9;
    for(const b of world.byId.heat?.blips?.()??[]){
      const q=Math.hypot(b.x-ears.x,b.z-ears.z);
      if(!b.area&&q<d){d=q;best=b}
    }
    return best;
  }
  function update(dt,j){
    streaming-=dt;filling-=dt;sliding-=dt;chatter-=dt;spraySound-=dt;
    wait-=dt;
    if(wait>0||!open())return;
    wait=.045;
    // Render what is missing while nothing depends on it.
    if(warm<queue.length&&(played&&warm<6||rig.ctx.currentTime>.4))buffer(queue[warm++]);
    if(warm>=queue.length&&!ready.has('noise')){
      const a=bed('noise'),b=rig.ctx.createBuffer(1,a.length,rate);
      b.copyToChannel(a,0);ready.set('noise',b);
    }
    if(streaming>0){
      if(weapon==='bubbles'){if(spraySound<=0){play('bubble',.15,{gap:.04});spraySound=.085}}
      else if(weapon!=='balloon'){
        const [hz,q,loud,tape]=jets[weapon]??jets.pump,press=world.byId.soakers?.current?.pressure;
        const force=Number.isFinite(press)?.55+.45*clamp(press):1;
        feed('jet','noise','bandpass',loud*force,hz*(.8+.2*force),q,tape);
        feed('body','noise','lowpass',loud*.42*force,hz*.3,.4,tape*.8);
      }else if(spraySound<=0){play('whoosh',.34,{speed:.7});play('bump',.3);spraySound=.3}
    }else{feed('jet','noise','bandpass',0,2400,.7);feed('body','noise','lowpass',0,700,.4)}
    // The pitch climbs with the water in the tank, like a bottle at a tap.
    const full=clamp(level);
    feed('fill','gurgle','bandpass',filling>0?.3:0,460+1500*full*full,1.5,.78+.72*full);
    // The rider's own vehicle.
    const v=j.mode==='ride'?world.byId.vehicles?.current??j.ride??null:null;
    drive(v,v?.kind);
    const slip=v&&!(v.air>.05)?clamp(((v.skid??v.slip??0)-.05)*2.4):0;
    const sea=v?.kind==='ski';
    let side=0,slide=sea?0:slip;
    if(!slide&&sliding>0){hear(ears,slideAt.x,slideAt.z,1,ear);slide=.6*ear.level;side=ear.side}
    feed('skid','noise','bandpass',.19*slide,930+340*slide,3.4,.8+.2*slide,side);
    feed('wake','noise','bandpass',sea?.05+.17*clamp(abs(v.speed??0)/2.6)+.1*slip:0,900,.5,.7);
    // Security: a drum underneath the chase, radios and the drone.
    const heat=world.byId.heat,now=heat?.stars??0;
    const hunted=now>0&&!/search|lost|hid|calm/.test(String(heat.state??''));
    feed('chase','pulse','lowpass',now>0?(hunted?.13+.055*now:.075):0,hunted?240+130*now:190,.6,1+(hunted?.02*now:0));
    if(now>0&&chatter<=0){
      const g=guard();
      chatter=r(5.5,12)/(1+.12*now);
      if(g)play('radio',.24,{x:g.x,z:g.z,reach:1.3,gap:1});
    }
    const drone=heat?.drone;
    if(drone?.active&&Number.isFinite(drone.x)){
      hear(ears,drone.x,drone.z,1.2,ear);
      feed('drone','noise','bandpass',.32*ear.level,560,9,1,ear.side);
      feed('drone2','noise','bandpass',.2*ear.level,1130,12,1.05,ear.side);
    }else{feed('drone','noise','bandpass',0,560,9);feed('drone2','noise','bandpass',0,1130,12)}
  }
  return {
    id:'effects-audio',update,
    leave(){streaming=filling=sliding=0;for(const o of voices)o.source.stop();voices.clear()},
    get voices(){return voices.size},get playing(){return played},get loops(){return Object.keys(beds)}
  };
}
