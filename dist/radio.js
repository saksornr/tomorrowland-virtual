// TMR Lands • original score. Scale degrees are relative to the major key.
// Each phrase is four bars, with melody entries [sixteenth, degree, length].
const scores = [
  { // MainStage
    bpm:124, key:62, root:[5,3,0,4], swing:.02,
    chords:[[2,4,5,7],[3,5,7,9],[2,4,7,8],[1,4,6,8]],
    lead:[
      [[0,9,3],[3,7,2],[6,4,4],[12,5,2],[14,7,2]],
      [[0,9,4],[6,8,2],[8,7,6]],
      [[0,4,2],[3,7,2],[6,9,3],[10,11,3],[14,9,2]],
      [[0,8,5],[6,6,2],[9,4,4],[14,7,2]]
    ]
  },
  { // The Grove
    bpm:114, key:60, root:[5,2,3,1], swing:.18,
    chords:[[-2,0,2,4],[-3,-1,1,2],[-2,0,2,3],[-2,0,1,3]],
    lead:[
      [[0,5,3],[3,7,3],[6,9,2],[10,11,4],[15,9,1]],
      [[1,8,3],[5,6,3],[8,4,4],[14,2,2]],
      [[0,5,2],[3,7,3],[6,9,2],[10,7,3],[13,5,2]],
      [[2,3,3],[6,5,2],[9,1,4],[14,4,2]]
    ]
  },
  { // Tidal
    bpm:118, key:63, root:[3,0,4,5], swing:.055,
    chords:[[0,3,5,7],[0,2,4,8],[1,4,6,8],[2,4,5,7]],
    lead:[
      [[0,7,6],[7,5,2],[10,3,3],[14,5,2]],
      [[0,4,8],[10,2,2],[12,4,2],[14,7,2]],
      [[0,8,6],[7,6,2],[10,4,3],[14,6,2]],
      [[0,7,6],[6,9,4],[12,5,3]]
    ]
  },
  { // Bloom
    bpm:121, key:55, root:[5,1,4,0], swing:.13,
    chords:[[2,4,6,7],[1,3,5,7],[1,3,4,6],[0,2,4,6]],
    lead:[
      [[2,9,2],[5,11,1],[7,13,3],[11,11,1],[14,9,2]],
      [[0,10,2],[3,9,3],[7,7,4],[14,5,2]],
      [[2,8,2],[5,10,1],[7,11,3],[11,10,1],[14,8,2]],
      [[0,9,4],[6,7,2],[9,4,4],[15,6,1]]
    ]
  },
  { // Afterglow
    bpm:136, key:57, root:[5,3,0,4], swing:0,
    chords:[[-2,0,2,4],[-2,0,3,5],[-3,0,2,4],[-3,-1,1,4]],
    lead:[
      [[0,5,6],[6,7,5],[12,9,4]],
      [[0,10,6],[6,9,5],[12,7,4]],
      [[0,11,7],[8,9,3],[12,7,4]],
      [[0,8,6],[6,6,5],[12,4,2],[14,6,2]]
    ]
  }
];

const rate = 24000;
const tau = Math.PI * 2;
const {sin, exp, min, max} = Math;
const clamp = n => max(0, min(1, n));

// Synthesize one-shot instruments once per pitch, then play them as a sampler.
function sampler(track) {
  let seed = 5971;
  const noise = () => ((seed = Math.imul(seed, 16807) + 71 | 0) / 2147483648);
  const bank = new Map();
  return function sample(name, midi = 0) {
    const id = name + midi;
    if (bank.has(id)) return bank.get(id);
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const waveform = new Float32Array(rate * ({
      kick:.5, clap:.32, tick:.08, hat:.23, splash:1.6, tom:.29,
      sweep:4.5, bass:.6, pluck:1.2, lead:1.9, pad:2.35, keys:1.35
    }[name]));
    let slow = 0, fast = 0;
    for (let i = 0; i < waveform.length; i++) {
      const t = i/rate, x = t*tau*hz;
      let y;
      if (midi === 0) {
        const white = noise();
        slow += (white - slow) * .19;
        fast += (white - fast) * .64;
        const high = white - fast, band = fast - slow;
        if (name === 'kick') {
          const f = [52,57,51,56,50][track];
          y = (sin(tau*(f*t + 2.55*(1-exp(-49*t)) + .36*(1-exp(-620*t)))) +
            .25*band*exp(-210*t)) * exp(-t*(track === 4 ? 15 : 11)) * 1.54;
          y = y / (1 + Math.abs(y)*.75);
        } else if (name === 'tom') {
          y = (sin(tau*(183*t + .28*(1-exp(-90*t)))) + .27*sin(1930*t))*exp(-20*t)
            + .24*band*exp(-66*t);
        } else if (name === 'clap') {
          const tap = t < .032 ? t % .0106 : t - .032;
          y = band * (.98*exp(-tap*(t < .032 ? 200 : 23)) + .47*exp(-17*t))
            + .32*sin(tau*(175*t + .5*(1-exp(-80*t))))*exp(-31*t);
        } else if (name === 'sweep') {
          y = (.44*band + slow) * (t < 3 ? (t/3)**3 : exp((3-t)*2.5));
        } else {
          const decay = name === 'tick' ? 97 : name === 'hat' ? 22 : 3.7;
          y = (high * 1.5 + band * .21) * exp(-t*decay);
        }
      } else if (name === 'bass') {
        // Fast, harmonically bright attack over a rounded sub.
        const a = x + .4*(1-exp(-100*t));
        y = (.81*sin(a) + (.24+.18*exp(-t*13))*sin(2*a) +
          .22*sin(3*a)*exp(-t*8) + .09*sin(5*a)*exp(-t*18)) * exp(-t*2.2);
      } else if (name === 'pad') {
        const w = x + .08*sin(11*t);
        y = (sin(w) + .53*sin(x*.994) + .53*sin(x*1.007) +
          .46*sin(w*2.002) + .21*sin(x*3.003) + .12*sin(x*4.013)) *
          .38 * clamp(t*12) * exp(-t*.72);
      } else if (name === 'keys') {
        y = (.73*sin(x + 1.3*exp(-t*10)*sin(x*2.003)) + .21*sin(x*1.004) +
          .11*sin(2*x)*exp(-t*6)) * exp(-t*2.4);
      } else if (name === 'pluck' || track === 1) {
        y = (.74*sin(x) + .25*sin(2*x)*exp(-t*7) + .32*sin(3.99*x)*exp(-t*14)
          + .14*sin(6.05*x)*exp(-t*25)) * exp(-t*(track === 1 ? 5 : 7));
      } else {
        // Different solo voices: paired saws, a soft whistle, brass and a wide stack.
        const v = x + .14*sin(31*t)*clamp(4*t) + .24*exp(-61*t);
        if (track === 2) {
          y = .72*sin(v + .52*exp(-10*t)*sin(2.002*x)) + .18*sin(.997*x)
            + .13*sin(2*v);
        } else if (track === 3) {
          y = .63*sin(v) + .29*sin(v*1.007) + .34*sin(v*2.01)
            + .19*sin(v*3.01) + .16*sin(4*v)*exp(-10*t);
        } else {
          const detune = track === 4 ? .008 : .0035;
          y = .49*sin(v) + .24*sin(x*(1-detune)) + .24*sin(x*(1+detune))
            + .26*sin(v*2.002) + (.12+.1*exp(-12*t))*sin(v*3.002) +
            .09*sin(x*3.996) + .06*sin(v*5.007);
        }
        y *= (track === 4 ? exp(-t*.76) : exp(-t*1.45)) * clamp(t*72);
      }
      waveform[i] = y * min(1, i/(midi ? 80 : 8), (waveform.length-i)/160);
    }
    bank.set(id, waveform);
    return waveform;
  };
}

// Generate in bar-sized passes. If module workers are unavailable the same score
// can be computed incrementally on the page without a long synchronous render.
function* render(track) {
  const {bpm, key, root, chords, lead, swing} = scores[track];
  const sample = sampler(track);
  const step = 15 * rate / bpm, bar = 16*step, length = Math.round(bar * 40);
  const pitch = n => key + [0,2,4,5,7,9,11][(n%7+7)%7] + 12*Math.floor(n/7);
  const L = new Float32Array(length), R = new Float32Array(length);
  const echo = new Float32Array(length), damp = new Float32Array(length);
  const drums = [];
  function mix(start, name, level, note, duration, pan = 0, delay = 0) {
    const src = sample(name, note);
    const count = min(length-start, src.length, Math.round(duration*step) || src.length);
    const release = min(count*.34, note ? rate*.08 : 160);
    const left = 1-max(0,pan), right = 1+min(0,pan);
    for (let j=0; j<count; j++) {
      const v = level * src[j] * min(1,(count-j)/release);
      L[start+j] += v*left;
      R[start+j] += v*right;
      if (delay) echo[start+j] += v*delay;
    }
  }

  for (let b=0; b<40; b++) {
    const c = b%4, phrase = Math.floor(b/4), chord = chords[c];
    const bass = pitch(root[c]) - (pitch(root[c]) >= 66 ? 36 : 24);
    const time = s => Math.round(b*bar + (s + (s%2 === 1 ? swing : 0))*step);
    const play = (s,...args) => mix(time(s),...args);
    const drum = (s,...args) => drums.push([time(s),...args]);
    const drop = (b>=8 && b<16) || (b>=24 && b<32);
    const breakDown = phrase === 4, build = phrase === 5;
    const exit = b>=36, peak = b===7 || b===23 || b===31;
    const beat = !breakDown && b!==39 && (b<20 || b>=22);
    const soft = !beat || exit;
    const full = beat && b>=2 && !exit;
    const end = peak ? 12 : 16;

    if ([0,8,16,24,32].includes(b)) drum(0,'splash',.13,0,0,-.12,.22);
    if ([6,14,22,30,38].includes(b)) {
      const start = Math.round((b+2)*bar - 3*rate);
      drums.push([start,'sweep',b===38 ? .085 : .17]);
    }
    if (beat) {
      const kicks = track===2 && !drop ? [0,6,10] : [0,4,8,12];
      for (const s of kicks) {
        if (s>=end) continue;
        drum(s,'kick',.8);
        const start = time(s);
        const depth = [ .72, .39, .56, .45, .83 ][track];
        for (let j=0; j<step*2.4; j++) {
          damp[start+j] = depth * (1-clamp((j/step-.2)/2.2))**2;
        }
      }
      for (const s of [4,12]) if (s<end) drum(s,'clap',.33,0,0,.07,.09);
      for (let s=2; s<end; s+=4) drum(s,'hat',full ? .15 : .1,0,0,-.31);
      if (full) for (let s=1; s<end; s+=2) {
        drum(s,'tick',s%4===1 ? .074 : .099,0,0,s%4===1 ? .46 : -.29);
      }
      if (track===1 || (track===3 && full)) {
        for (const s of [3,7,10,13]) if (s<end) drum(s,'tom',s===7 ? .16 : .095,0,0,.34,.17);
      }
      if (c===3 && full && !peak) {
        drum(14,'clap',.105,0,0,-.24);
        drum(15,'tom',.15,0,0,.29);
      }
      let groove;
      if (track===0) groove = [[1,.9,0],[2,1.8,0],[6,1.8,0],[9,1,0],[10,1.8,0],[14,1.9,0]];
      if (track===1) groove = [[0,2.8,0],[5,1.9,0],[8,2.8,0],[11,.9,12],[14,1.8,0]];
      if (track===2) groove = drop ? [[2,2,0],[6,2,0],[10,2,0],[14,2,0]] :
        [[0,4,0],[6,2,0],[10,3,0],[14,1.8,12]];
      if (track===3) groove = [[0,2.6,0],[3,1,12],[6,1.8,0],[8,1,0],[10,1.9,7],[13,.9,12],[15,.95,7]];
      if (track===4) groove = [1,2,3,5,6,7,9,10,11,13,14,15].map(s=>[s,.98,s%4===3 ? 12 : 0]);
      for (const [s,d,n] of groove) if (s<end) play(s,'bass',n ? .225 : .35,bass+n,d);
    } else {
      play(0,'bass',.2,bass,4);
    }

    if (build || b===7) {
      const pace = peak ? 1 : b===22 ? 2 : 4;
      for (let s=0; s<end; s+=pace) drum(s,'clap',.07+.16*s/16,0,0,.17);
    }
    for (const [k,n] of chord.entries()) {
      const pan = [-.5,.36,-.19,.58][k];
      const amp = soft ? .114 : track===3 ? .053 : .1;
      play(0,'pad',amp,pitch(n),end+.28,pan);
      if (track===3 && beat) {
        for (const s of [0,3,6,10,13]) if (s<end)
          play(s,'keys',s===0 ? .12 : .093,pitch(n),s===0 ? 2.3 : 1.42,pan,.11);
      } else if (track===1 || !beat) {
        play(0,'keys',.103,pitch(n),8,pan,.2);
        if (c%2===0) play(10,'keys',.076,pitch(n),4,pan,.19);
      } else if (track===4 && drop) {
        for (let s=2; s<end; s+=4) play(s,'keys',.068,pitch(n),2,pan,.15);
      }
    }

    if (track!==3 && (!soft || c===1)) {
      const steps = track===4 && full ? 1 : (track===1 ? 4 : 2);
      const sequence = [0,2,1,3,2,1,0,2,0,3,1,2,3,1,2,1];
      for (let s=0; s<end; s+=steps) {
        const degree = chord[sequence[s/steps + (c%2 && steps>1 ? 2 : 0)]];
        play(s,'pluck',s%4 ? .069 : .054,pitch(degree + (track===4 ? 7 : 0)),3,
          s%(steps*2) ? -.52 : .47,.34);
      }
    }

    if (b<36 && !(build && c>=2) && (!breakDown || c%2===0)) {
      for (const [s,n,d] of lead[c]) {
        if (s>=end || (phrase===1 && s>=8 && c%2===1)) continue;
        const degree = phrase===7 && s>=8 ? chord[(s+c)%4] + (track===3 ? 7 : 0) : n;
        play(s,breakDown ? 'keys' : 'lead',track===1 ? .263 : .192,pitch(degree),d+.27,
          -.06,track===2 || track===1 ? .41 : .29);
        if (drop) play(s,'pluck',.093,pitch(degree-7),d+.5,.27,.26);
      }
    } else if (exit && b<39) {
      play(0,'pluck',.2,pitch(chord[3]),6,.12,.48);
    }
    yield;
  }

  // Sidechain only the pitched parts. Apply a dotted-eighth stereo echo,
  // followed by a four-line feedback delay network for the room.
  const lag = Math.round(step*3);
  for (let j=0; j<length; j++) {
    if (j>=lag) {
      const e = echo[j-lag];
      L[j] += e*.81;
      R[j] += e*.26;
      if (j+lag<length) {
        R[j+lag] += e*.36;
        L[j+lag] += e*.13;
      }
      if (j+lag*2<length) echo[j+lag*2] += e*.18;
    }
    L[j] *= 1-damp[j];
    R[j] *= 1-damp[j];
    if (!(j%65536)) yield;
  }
  for (const args of drums) mix(...args);
  yield;

  const a = new Float32Array(863), b = new Float32Array(997);
  const c = new Float32Array(1201), d = new Float32Array(1433);
  let p = 0, q = 0, r = 0, s = 0;
  const limit = x => x / Math.sqrt(1 + x*x);
  for (let j=0; j<length; j++) {
    const t = j%a.length, u = j%b.length, v = j%c.length, w = j%d.length;
    p += .55*(a[t]-p);
    q += .55*(b[u]-q);
    r += .55*(c[v]-r);
    s += .55*(d[w]-s);
    const send = .016*(L[j]+R[j]) + echo[j]*.31;
    a[t] = send + .38*(p+q+r+s);
    b[u] = send + .38*(p-q+r-s);
    c[v] = send + .38*(p+q-r-s);
    d[w] = send + .38*(p-q-r+s);
    const fade = min(1,j/(rate*.03),(length-j)/(rate*2.5));
    L[j] = fade*limit((L[j]+p+r)*1.42);
    R[j] = fade*limit((R[j]+q-s)*1.42);
    if (!(j%65536)) yield;
  }
  return [L,R];
}

// The radio uses the full stereo print. Each distant sound system needs
// only one source direction and a narrower bandwidth. Decimate after a
// low-pass filter in the same worker, keeping all five feeds under 20 MB.
function* printScore(request) {
  if (typeof request==='number') return yield* render(request);
  const [L,R] = yield* render(request.stage);
  const mono = new Float32Array(Math.ceil(L.length/2));
  const sum = i => L[i]+R[i];
  for (let j=2; j<mono.length-2; j++) {
    const i=j*2;
    mono[j]=.25*sum(i)+.146*(sum(i-1)+sum(i+1))-.021*(sum(i-3)+sum(i+3));
    if (!(j%131072)) yield;
  }
  return [mono];
}

function synthesize(track, callback) {
  const generator = printScore(track);
  let timer;
  function work() {
    const start = performance.now();
    do {
      const {done,value} = generator.next();
      if (done) return callback(value);
    } while (performance.now()-start<6);
    timer = setTimeout(work,0);
  }
  work();
  return () => clearTimeout(timer);
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({data}) => {
    const generator = printScore(data);
    let result;
    do { result = generator.next(); } while (!result.done);
    postMessage(result.value, result.value.map(ch=>ch.buffer));
  };
}

// Only the current song and its imminent successor need stereo buffers.
function prepare(context, track, mono=false) {
  let worker, cancelRender;
  const task = { track, bpm:scores[track].bpm };
  const request = mono?{stage:track}:track;
  task.result = new Promise(resolve => {
    task.cancel = () => {
      worker?.terminate();
      cancelRender?.();
      resolve(null);
    };
    function finish(channels) {
      worker?.terminate();
      const audio = context.createBuffer(channels.length, channels[0].length, mono?rate/2:rate);
      channels.forEach((channel,i) => audio.copyToChannel(channel,i));
      resolve(audio);
    }
    const fallback = () => {
      worker?.terminate();
      cancelRender = synthesize(request,finish);
    };
    try {
      worker = new Worker(import.meta.url,{type:'module'});
      worker.onmessage = event => finish(event.data);
      worker.onerror = event => { event.preventDefault(); fallback(); };
      worker.postMessage(request);
    } catch { fallback(); }
  });
  return task;
}

export const stageFeed=(context,index)=>prepare(context,index,true);

export class Radio {
  constructor({onChange = () => {}} = {}) {
    this.onChange = onChange;
    this._playing = false;
    this._index = 0;
    this.offset = 0;
    this.revision = 0;
    this._volume = .77;
    this._music = 1;
    this.duck = 1;
  }
  // A system interruption can suspend a track without a Pause press.
  unlock(){
    const ctx=this.context;
    if(this.playing&&(ctx?.state==='suspended'||ctx?.state==='interrupted'))ctx.resume().catch(()=>{});
  }
  get playing() { return this._playing; }
  get timing() { return this.show?.current?this.show:this; }
  get index() { return this._index; }
  get bpm() { return scores[this.index].bpm; }
  get position() {
    return this.active ? min(this.duration, max(0, this.context.currentTime - this.startedAt)) : this.offset;
  }
  get duration() { return 9600 / this.bpm; }
  set music(value){this._music=clamp(value);this.volume=this.volume}
  get volume() { return this._volume; }
  set volume(value) {
    this._volume = clamp(value);
    if (this.bus) this.bus.gain.setTargetAtTime(this.volume*this._music*this.duck, this.context.currentTime, .017);
  }
  dialogue(on) {
    this.duck=on?.29:1;
    if(this.bus)this.bus.gain.setTargetAtTime(this.volume*this._music*this.duck,this.context.currentTime,on?.048:.224);
  }
  // The sound system is a wide stereo source at the stage. A head turn
  // changes the balance and softens upper frequencies behind the listener.
  // Keep some sound in both ears even when looking directly sideways.
  listen(direction=0, distance=0) {
    if (this.direction===direction && this.distance===distance) return;
    this.direction=direction;
    this.distance=distance;
    this._spatial();
  }
  _spatial(instant=false) {
    if (!this.pan) return;
    const a=this.direction??0;
    const behind=(1-Math.cos(a))*.5;
    const range=clamp(((this.distance??0)-4)/9);
    const now=this.context.currentTime;
    const ease=(p,v)=>instant?p.setValueAtTime(v,now):p.setTargetAtTime(v,now,.058);
    ease(this.pan.pan,.419*Math.sin(a));
    ease(this.tone.gain,-4.63*behind-1.64*range);
    ease(this.level.gain,1-.093*behind-.186*range);
  }
  async seek(value) {
    const wasPlaying = this.playing;
    if (wasPlaying) {
      this.revision++;
      this._playing=false;
      this._fade();
    }
    this.offset = min(this.duration - .001, max(0, value));
    if (wasPlaying) await this.play();
    else this.onChange(this);
  }
  tune(index) {
    if (index===this.index) return;
    if (this.playing) return this.play(index);
    this.current?.cancel();
    this.upcoming?.cancel();
    this.current = this.upcoming = null;
    this.offset=0;
    this._index=index;
    this.onChange(this);
  }

  async play(index = this.index) {
    if (!Number.isInteger(index) || !scores[index]) throw new RangeError('Unknown track');
    if (this.playing && index===this.index) return;
    this.context ??= new AudioContext();
    const ctx = this.context;
    if (!this.bus) {
      this.bus=ctx.createGain();
      this.bus.gain.value=this.volume*this._music*this.duck;
      if (ctx.createStereoPanner && ctx.createBiquadFilter) {
        this.pan=ctx.createStereoPanner();
        this.tone=ctx.createBiquadFilter();
        this.tone.type='highshelf';
        this.tone.frequency.value=2780;
        this.level=ctx.createGain();
        this._spatial(true);
        this.bus.connect(this.tone).connect(this.pan).connect(this.level).connect(ctx.destination);
      } else this.bus.connect(ctx.destination);
    }
    const revision = ++this.revision;
    clearTimeout(this.sleepTimer);
    this._fade();
    if (index !== this.index) {
      this.offset = 0;
      this.current?.cancel();
      this.current = this.upcoming?.track === index ? this.upcoming : null;
      if (!this.current) this.upcoming?.cancel();
      this.upcoming = null;
    }
    this._playing = true;
    this._index = index;
    this.onChange(this);
    try {
      const resumed = ctx.resume();
      this.current ??= prepare(ctx,index);
      const [buffer] = await Promise.all([this.current.result,resumed]);
      if (revision !== this.revision || !buffer) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(.69,now+.074);
      source.connect(gain).connect(this.bus);
      this.offset = this.offset % buffer.duration;
      this.startedAt = now-this.offset;
      this.active = {source,gain};
      source.onended = () => {
        if (revision !== this.revision) return;
        this.active = null;
        this.next().catch(() => this.pause());
      };
      source.start(now,this.offset);
      this.onChange(this);
      this.queueTimer = setTimeout(() => {
        if (revision === this.revision) {
          this.upcoming ??= prepare(ctx,(index+1)%scores.length);
        }
      }, max(0,(buffer.duration-this.offset-7)*1000));
    } catch (error) {
      if (revision === this.revision) this.pause();
      throw error;
    }
  }

  _fade() {
    clearTimeout(this.queueTimer);
    if (!this.active) return;
    const {source,gain} = this.active;
    const now = this.context.currentTime;
    this.offset = max(0,now-this.startedAt);
    source.onended = null;
    const volume = gain.gain.value;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(volume,now);
    gain.gain.linearRampToValueAtTime(0,now+.056);
    source.stop(now+.059);
    this.active = null;
  }

  pause() {
    if (!this.playing) return;
    this.revision++;
    this._playing = false;
    this._fade();
    this.sleepTimer = setTimeout(() => {
      if (!this.playing) this.context.suspend().catch(()=>{});
    },150);
    this.onChange(this);
  }
  next() { return this.play((this.index + 1) % scores.length); }
  previous() { return this.play((this.index + scores.length - 1) % scores.length); }
}

// A visual transport sampled against the actual decoded buffer clock. The
// percussion follows the score, including the syncopation in Blue Current.
export function transport(player) {
  if (player?.show?.current) return player.show.cue();
  if (!player?.active) return null;
  const phase=player.position*player.bpm/60;
  const bar=Math.floor(phase/4), local=phase%4;
  const drop=(bar>=8&&bar<16)||(bar>=24&&bar<32);
  const peak=bar===7||bar===23||bar===31;
  const syncopated=player.index===2&&!drop;
  const held=(bar>=16&&bar<22)||bar===39||(peak&&local>=3&&!syncopated);
  const elapsed=syncopated?local-(local>=2.5?2.5:local>=1.5?1.5:0):phase%1;
  const thump=held?0:Math.exp(-elapsed*7.6);
  const energy=drop?1:bar>=36?.24:bar>=20&&bar<24?.23+(phase-80)*.04:held?.14:bar<2?.38:.63;
  const blue=clamp(min(phase-31.93,64.1-phase)*1.8)+clamp(min(phase-95.94,128.15-phase)*2.);
  return {phase,thump,energy,track:player.index,blue};
}
