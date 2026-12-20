// Simulate the browser recognizer, UI and audio scheduling. Advance the
// timers at turn boundaries without a network connection or audio device.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Speech,readBank} from '../../dist/speech.js';
import {cj,dre} from '../../dist/cj.js';
import {playerLine} from '../../dist/player-lines.js';
import {dictation} from '../../dist/dictation.js';
import {Duet} from '../../dist/duet.js';
import {separation} from '../../dist/rhythm.js';

test('Microphone turns, cancellation, consent and privacy',context=>{
  context.mock.timers.enable({apis:['setTimeout']});
  const nodes={},lines=[],messages=[],turns=[];
  const element=id=>nodes[id]??={dataset:{},setAttribute(){},focus(){}};
  globalThis.document=Object.assign(new EventTarget(),{getElementById:element,hidden:false});
  globalThis.window=Object.assign(new EventTarget(),{isSecureContext:true});
  let speaking=false,consent=false,guest=true;
  window.SpeechRecognition=class{
    start(){
      assert(!speaking&&consent&&guest&&!document.hidden);
      turns.push(this);
    }
    abort(){this.stopped=true}
    say(transcript,final=true){
      const result=[{transcript}];
      result.isFinal=final;
      this.onresult({results:[result]});
    }
  };
  const mic=dictation({
    canListen:()=>guest,
    notice:x=>messages.push(x),
    onLine:x=>{speaking=true;lines.push(x)},
    listen:()=>{},interrupt:()=>{}
  });
  const tick=n=>context.mock.timers.tick(n);
  const respond=()=>{speaking=false;mic.replyEnded();tick(500)};
  const choose=key=>{
    element('microphone').onclick();
    assert(!mic.active());
    consent=true;
    element(key).onclick();
    assert(mic.listening);
    return turns.at(-1);
  };

  element('microphone').onclick();
  element('cancelMic').onclick();
  tick(13000);
  assert.equal(turns.length,0);

  const once=choose('listen');
  once.say('where',false);
  assert.equal(element('heard').textContent,'where');
  assert.deepEqual(lines,[]);
  once.say('where are you from?');
  assert(once.stopped);
  assert.equal(element('heard').textContent,'');
  respond();
  assert.equal(turns.length,1);

  choose('keepTalking').say('favorite song?');
  assert(mic.active()&&!mic.listening);
  assert.equal(element('say').dataset.mic,'paused');
  tick(2400);
  assert.equal(turns.length,2);
  respond();
  assert(mic.listening);
  turns.at(-1).say('stop listening!');
  assert(!mic.active());
  assert.deepEqual(lines,['where are you from?','favorite song?']);
  assert.equal(messages.at(-1),'Microphone off');

  // Interrupt a pending restart, then let a stale callback arrive.
  const next=choose('keepTalking');
  const stale=next.onresult;
  next.say('play it');
  speaking=false;
  mic.replyEnded();tick(280);
  element('microphone').onclick();
  consent=false;
  tick(400);
  stale({results:[[{transcript:'too late'}]]});
  assert.equal(turns.length,4);
  assert.equal(lines.at(-1),'play it');

  const turn=choose('keepTalking');
  document.hidden=true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert(turn.stopped&&!mic.active());
  document.hidden=false;
  choose('keepTalking').onerror({error:'not-allowed'});
  assert(!mic.active());
  assert.match(messages.at(-1),/Type/);
  choose('keepTalking').onerror();
  assert(!mic.active());
  assert.match(messages.at(-1),/Type/);
  choose('keepTalking');
  tick(12000);
  assert(!mic.active());
  choose('keepTalking').say('a question');
  guest=false;
  respond();
  assert(!mic.active());
  assert.equal(element('heard').textContent,'');
  delete globalThis.document;
  delete globalThis.window;
});

test('The guest waits for CJ, and cancelling either half cancels the whole exchange',async context=>{
  globalThis.document=Object.assign(new EventTarget(),{hidden:false});
  context.after(()=>{delete globalThis.document});
  const dry=[],transitions=[];
  const guest={...dre,rate:1};
  const question=playerLine(cj,guest,'band','partner');
  const bank=(name)=>readBank(Uint8Array.from(readFileSync(new URL(
    '../../dist/assets/voices/'+name+'.bin',import.meta.url))).buffer);
  const own=bank('cj'),other=bank('dre');
  const voice=new Speech({
    enabled:true,volume:()=>.7,duck(on){dry.push(on)},
    notify(state,who){transitions.push([state,who?.name])}
  });
  const node=()=>({
    playbackRate:{},gain:{setTargetAtTime(){}},
    connect(target){this.output=target;return target},
    start(at){this.at=at},stop(at){this.stopAt=at}
  });
  const ctx=voice.ctx={
    currentTime:3,state:'running',createBufferSource:node,createGain:node,
    decodeAudioData:async data=>({duration:data.byteLength>1?1.75:0})
  };
  voice.mix={level:{},input:{}};
  voice.unlock=()=>{clearTimeout(voice.sleep);return voice.enabled};
  voice.bank=async id=>id===cj.voice?own:other;
  const say=async (q=question)=>{
    voice.say(guest,'partnerBand',.15,()=>done++,q);
    await new Promise(resolve=>setImmediate(resolve));
    return voice.mouth;
  };
  let done=0;
  const line=await say();
  assert.equal(line.own.output.output,voice.mix.level);
  assert.equal(line.source.output.output,voice.mix.input);
  assert(line.source.at>line.own.at+1.75);
  assert.equal(voice.question.name,'CJ');
  assert.equal(voice.sample(),null);
  ctx.currentTime=line.source.at-.035;
  line.own.onended();
  assert.equal(voice.question,null);
  assert.equal(voice.sample(),null);
  ctx.currentTime+=.5;
  const lip=voice.sample();
  assert.equal(lip.key,'partnerBand');
  assert(lip.active&&lip.age>0);
  assert.equal(done,0);
  line.source.onended();
  assert.equal(done,1);
  assert.equal(dry.at(-1),false);
  const cut=await say();
  const interrupt=cut.own.onended,old=cut.source.onended;
  const typed=await say(null);
  assert(cut.own.stopAt<cut.source.at&&cut.source.stopAt<cut.source.at);
  assert(!typed.own&&typed.source.at<ctx.currentTime+.2);
  const count=transitions.length;
  interrupt();old();
  assert.equal(done,1);
  assert.equal(transitions.length,count);
  voice.bank=async id=>id===cj.voice?null:other;
  const missing=await say();
  assert(!missing.own&&missing.source);
  assert.equal(voice.question,null);
  // A busy render thread can release the timeout and voice download at once.
  // A queued greeting still plays, but an unreachable bank falls back once.
  context.mock.timers.enable({apis:['setTimeout']});
  let now=0;
  context.mock.method(performance,'now',()=>now);
  let deliver;
  voice.bank=()=>new Promise(resolve=>{deliver=resolve});
  const delayed=await say(null);
  now=26000;
  context.mock.timers.tick(6000);
  assert.equal(voice.state,'loading');
  deliver(other);
  await new Promise(resolve=>setImmediate(resolve));
  context.mock.timers.tick(750);
  assert(delayed.source);
  assert.equal(voice.state,'speaking');
  const stalled=await say(null);
  now+=6000;
  context.mock.timers.tick(6000);
  assert.equal(voice.state,'silent');
  deliver(other);
  await new Promise(resolve=>setImmediate(resolve));
  assert(!stalled.source);
  voice.bank=async()=>other;
  voice.enabled=false;
  const silent=await say();
  assert(!silent.source&&!silent.own);
  assert.equal(voice.state,'caption');
  voice.stop();
  clearTimeout(voice.sleep);
});

test('A pair of claps per contact, including the pickup on the last eighth',()=>{
  for(const bpm of [114,118,121,124,136]){
    for(const [step,times] of [[0,[1,3]],[1,[0,1,2,3]],[2,[1,3,3.5]]]){
      const sounds=[];
      const nodes=()=>({connect(n){return n},gain:{},pan:{}});
      const context={
        state:'running',currentTime:15,outputLatency:.026,sampleRate:44100,destination:{},
        createBuffer:(_,length)=>({getChannelData:()=>new Float32Array(length)}),
        createGain:nodes,createStereoPanner:nodes,
        createBufferSource:()=>({...nodes(),playbackRate:{},
          start(at){this.at=at;sounds.push(this)},stop(){this.stopped=true}})
      };
      const startedAt=14,radio={bpm,context,active:{},startedAt,volume:.72,
        get position(){return context.currentTime-startedAt}};
      const duet=new Duet(radio,dre,0,true);
      duet.lead(step);
      // Simulate different display rates. The UI and the character can
      // sample the same beat on different frames without duplicate audio.
      for(let i=0;i<230;i++){
        context.currentTime=startedAt+1.51+i*.0123;
        const t=1000*radio.position;
        const pair=duet.sample(t);
        duet.sample(t);
        if(i===30){
          const at=(radio.position-context.outputLatency)*bpm/60;
          assert(Math.abs(pair.claps.partner-separation(at,step,bpm))<1e-7);
        }
      }
      const notes=sounds.filter(n=>n.at>=startedAt+4*60/bpm-1e-5&&n.at<startedAt+8*60/bpm-1e-5);
      assert.equal(notes.length,2*times.length,'Hits at '+bpm+' bpm');
      for(const [i,beat] of times.entries()){
        const [drums,player]=notes.slice(2*i,2*i+2);
        assert(Math.abs(drums.at-startedAt-(4+beat)*60/bpm)<1e-6);
        assert(Math.abs(player.at-drums.at-.018)<1e-6);
        assert(drums.playbackRate.value<1&&player.playbackRate.value>1);
        assert.equal(separation(beat,step,bpm),0);
        assert.equal(separation(beat-4,step,bpm),0);
      }
      const still=duet.sample(5000,true);
      assert.deepEqual(duet.sample(5400,true).claps,still.claps);
      radio.active=null;
      duet.sample(5500);
      assert(sounds.every(n=>n.stopped));
      radio.active={};radio.volume=0;
      const count=sounds.length;
      duet.sample(5800);
      assert.equal(sounds.length,count);
      duet.finish(5900);
      assert.equal(duet.sample(6600),null);
    }
  }
});
