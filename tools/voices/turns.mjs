// Simulate the browser recognizer, UI and audio scheduling. Advance the
// timers at turn boundaries without a network connection or audio device.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Speech,readBank} from '../../dist/speech.js';
import {cj,dre} from '../../dist/cj.js';
import {playerLine} from '../../dist/player-lines.js';
import {dictation} from '../../dist/dictation.js';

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
  voice.unlock=()=>voice.enabled;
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
  voice.enabled=false;
  const silent=await say();
  assert(!silent.source&&!silent.own);
  assert.equal(voice.state,'caption');
  voice.stop();
  clearTimeout(voice.sleep);
});
