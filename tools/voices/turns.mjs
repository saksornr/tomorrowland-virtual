// Only the browser recognizer and UI are simulated. No audio device or
// network connection is used. Advance the timers at the turn boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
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
