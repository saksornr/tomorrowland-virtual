// Exercise real crowd geometry, in-game dialogue, cue timing and saved
// reunions without WebGL. Browser decode tests also check decoded peaks.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {T,PI} from '../dist/model.js';
import {stages} from '../dist/data.js';
import {worldUniforms} from '../dist/lighting.js';
import {audience} from '../dist/crowd.js';
import {decodePeople,participant} from '../dist/ensemble.js';
import {meetPalm,fitTraveller,clapAlong} from '../dist/skeleton.js';
import {perform} from '../dist/choreography.js';
import {visitorRig} from '../dist/visitor.js';
import {stature} from '../dist/gait.js';
import {Encounters} from '../dist/encounter.js';
import {Journey} from '../dist/journey.js';
import {terrain} from '../dist/terrain.js';
import {startingSpot,eyes,attendeeFrame} from '../dist/attendee.js';
import {byVoice,leads} from '../dist/leads.js';
import {questions,playerLine} from '../dist/player-lines.js';
import {cj,dre,toni} from '../dist/cj.js';
import {mali} from '../dist/mali.js';
import {performers,script,guestName,thread} from '../dist/cast.js';
import {readBank,articulate} from '../dist/speech.js';
import {calls,exchanges,sideLines,sideKey} from '../dist/sidecast.js';
import {Friends,Conversation,interpret,safeSeat} from '../dist/conversation.js';
import {Duet} from '../dist/duet.js';
import {nearbyPair,aside} from '../dist/overhear.js';

const read=key=>readFileSync(new URL('../dist/assets/'+key,import.meta.url));
function playerChoices(){
  for(const lead of leads){
    const recorded=questions(lead),expected=script(lead.voice);
    let tested=0;
    for(const [voice] of performers.entries()){
      if(lead.voice===voice)continue;
      const resident=byVoice.get(voice);
      for(let story=0;story<(resident?1:2);story++){
        const guest={voice,story};
        const hear=(intent,previous='')=>{
          const line=playerLine(lead,guest,intent,previous);
          assert(line,lead.name+' missing '+intent+' for '+performers[voice]+' story '+story);
          assert.equal(expected[line.key],line.text);
          assert.equal(recorded[line.key],line.text);
          assert.equal(line.voice,lead.voice);
          tested++;
          return line.text;
        };
        for(const intent of ['story','more','detail','home','style','song','tip','first','ask','new','back',
          'play','photo','join','clap','five','joke','dance','sorry','musicTalk','bass','melody','no',
          'okay','solo','comfort','together','arrived','awhile'])hear(intent);
        assert.notEqual(hear('okay','wild'),hear('okay','mood'));
        assert.notEqual(hear('dance','encore'),hear('dance'));
        if(resident){
          for(const intent of ['story1','more1','detail1'])hear(intent);
          if(resident===mali){for(const k of ['make','crystal','flower'])hear(k)}
          else hear('band');
          if(resident===cj){hear('watch');hear('mix')}
          if(resident===toni)hear('portrait');
          if(resident===dre)hear('jam');
        }
      }
    }
    assert(tested>1000);
    assert.equal(playerLine(lead,lead,'dance'),null);
    assert.equal(playerLine(null,lead,'story'),null);
    for(const intent of ['options','return','invite','rest','finish']){
      assert.equal(playerLine(lead,{voice:0},intent),null);
    }
  }
}

const unpack=key=>Uint8Array.from(gunzipSync(read(key))).buffer;
function banks(){
  playerChoices();
  const names=new Set();
  let lines=0,seconds=0;
  for(const [index,name] of performers.entries()){
    const b=Uint8Array.from(read('voices/'+name+'.bin')).buffer;
    const clip=readBank(b),text=script(index);
    for(let j=0;j<(byVoice.has(index)?1:8);j++){
      const firstName=guestName(index,j);
      assert(text['hello'+j].includes(firstName)&&text['name'+j].includes(firstName));
      names.add(firstName);
    }
    for(let story=0;story<2;story++){
      const person={story,voice:index};
      const [follow,question,detail]=thread(person);
      assert.equal(interpret(follow,'story',0,person),'more');
      assert.equal(interpret(question,'more',0,person),'detail');
      assert.equal(text['detail'+story],detail);
    }
    const size=new DataView(b).getUint32(0,true);
    let length=4+size;
    for(const [key,line] of Object.entries(text)){
      const c=clip(key);
      assert(c.duration>.3&&c.duration<10&&c.bytes().byteLength>1500,line);
      assert.match(line,/^[^@]+$/);
      const start=articulate(c.frames,0);
      assert.equal(start.jaw,0);
      assert.equal(articulate(c.frames,c.duration).jaw,0);
      let jaw=0,round=0;
      for(let t=0;t<c.duration;t+=1/60){
        const s=articulate(c.frames,t);
        assert(Object.values(s).every(n=>n>=0&&n<=1.001),key);
        jaw=Math.max(jaw,s.jaw);
        round=Math.max(round,s.round);
      }
      assert(jaw>.13&&round>=0,line);
      length+=c.frames.byteLength+c.bytes().byteLength;
      seconds+=c.duration;lines++;
    }
    assert.equal(length,b.byteLength,name);
  }
  assert.equal(names.size,135);
  const raw=Uint8Array.from(read('voices/sidecast.bin')).buffer,side=readBank(raw);
  let length=4+new DataView(raw).getUint32(0,true);
  for(const [index] of performers.entries()){
    const script=sideLines(index);
    const keys=[...calls,...exchanges,...exchanges.map(s=>s+'Back')];
    assert.equal(Object.keys(script).length,keys.length);
    for(const key of keys){
      const slug=sideKey(index,key),caption=script[slug];
      const c=side(slug);
      assert(c.duration>.25&&c.duration<4&&c.bytes().byteLength>1300,caption);
      assert.match(caption,/^[^@]+$/);
      assert.equal(articulate(c.frames,0).jaw,0);
      assert.equal(articulate(c.frames,c.duration).jaw,0);
      length+=c.frames.byteLength+c.bytes().byteLength;
      seconds+=c.duration;lines++;
    }
  }
  assert.equal(length,raw.byteLength);
  console.log('Checked',lines,'recordings for',names.size,'names,',Math.round(seconds),'seconds of speech');
}

const cache=new Map(),memory={
  get(name){return structuredClone(cache.get(name))},
  set(name,value){cache.set(name,structuredClone(value));return true}
};

function conversation(session){
  const book=new Friends(memory);
  const chat=new Conversation(session,book);
  assert.equal(chat.greeting,'hello'+session.variant);
  function say(text,key){
    const answer=chat.say(text);
    assert.equal(answer.action,key,text);
    assert(script(session.voice)[answer.key],answer.key);
  }
  say('Can we be friends?','soon');
  say('What’s your name?','name');
  say('What do you do for work?','story');
  const firstKey=chat.lastKey;
  assert.deepEqual(chat.say('Sorry, can you say that again?'),{action:'repeat',key:firstKey});
  assert.equal(chat.last,'story');
  assert.equal(chat.memory.story,1);
  say('Go on, tell me more','more');
  say('Where are you from?','home');
  say('Have you been here before?','first');
  say('Ask me something','ask');
  say('Yeah, my first time here!','new');
  say('My first time on the island, any tips?','tip');
  say('What music do you like?','song');
  say('Turn it up','play');
  say('I love your outfit!','style');
  say('Tell me a joke','joke');
  say('Haha','laugh');
  say('Shut up!','boundary');
  say('Do you want to dance?','boundary');
  say('I’m sorry','sorry');
  say('Let’s dance!','dance');
  chat.reply('finish');
  say('add me as a friend','join');
  assert(chat.friend);
  assert.equal(chat.memory.dances,1);
  say('Do you remember me?','know');
  say('xyzzy','noise');
  say('xyzzy','redirect');
  assert.equal(book.crew.length,1);
  const saved=new Friends(memory);
  assert.equal(saved.crew[0].id,session.id);
  assert(!JSON.stringify(saved.crew).includes('xyzzy'));
  assert.equal(new Conversation(session,saved).greeting,'encore');
  assert.equal(new Conversation(session,saved,true).greeting,'rememberFirst');
  assert.equal(interpret('No, just me','crew'),'solo');
  assert.equal(interpret('yes, with friends','crew'),'together');
  assert.equal(interpret('No, I’ve been here before','ask'),'back');
  assert.equal(interpret('Take a photo?'),'photo');
  assert.equal(interpret('how are you today'),'mood');
  assert.equal(interpret('You ok?'),'mood');
  assert.equal(interpret('Whats up?'),'mood');
  assert.equal(interpret('What are you doing later?'),'laterOn');
  assert.equal(interpret('I’m from Seoul'),'visiting');
  assert.equal(interpret('Im here with my friends','crew'),'together');
  assert.equal(interpret('No, not that long','when'),'arrived');
  assert.equal(interpret('I like your dancing'),'moves');
  assert.equal(interpret('Yes!','song'),'play');
  assert.equal(interpret('Yep','encore'),'dance');
  assert.equal(interpret('Yeah, sure','invite'),'dance');
  assert.equal(interpret('Maybe later','invite'),'no');
  assert.equal(interpret('I dont wanna dance','invite'),'rest');
  assert.equal(interpret('Stop talking','invite'),'bye');
  assert.equal(interpret('I would love to!','invite'),'dance');
  assert.equal(interpret('Oh, of course!','song'),'play');
  assert.equal(interpret('This is my first festival.'),'new');
  assert.equal(interpret('I have never been here','ask'),'new');
  assert.equal(interpret('It’s not my first time','ask'),'back');
  assert.equal(interpret('I’m pretty good, thanks'),'okay');
  assert.equal(interpret('I would rather not be friends'),'no');
  assert.equal(interpret('Do you remember our dance?'),'know');
  const route={tip:/tip/,song:/song/,dance:/dance/,story:/story/};
  for(const [voice] of performers.entries()){
    const next=interpret('yes please','redirect',0,{voice});
    assert.match(script(voice).redirect,route[next]);
  }
  say('Ask me something','musicTalk');
  say('The melody','melody');
  assert.equal(chat.memory.preference,'melody');
  chat.memory.step=2;chat.book.save(chat.memory);
  const again=new Conversation(session,new Friends(memory),true);
  assert.match(again.greeting,/^remember(High|First|Melody)$/);
  const recall=again.reply('know');
  assert.match(recall.key,/^remember(High|First|Melody)$/);
  assert.notEqual(recall.key,again.greeting);
  const other={...chat.memory,id:session.id+36};
  saved.save(other);
  assert.deepEqual(new Friends(memory).crew.map(p=>p.id),[other.id,session.id]);
  saved.remove(other.id);
  saved.remove(session.id);
  assert.equal(new Friends(memory).crew.length,0);
  const invalid=new Friends({get:()=>[null,'broken',{id:1,seat:{stage:3,x:0,z:2,place:{}}}]});
  assert.equal(invalid.crew.length,0);
}

function neighborsAt(draw,camera,stage){
  let pair;
  const social=draw.social;
  social.stage=stage;
  const test={update(camera,actors,social){
    pair=nearbyPair(actors,social,camera,new Set());
    if(!pair)return;
    const bank=readBank(Uint8Array.from(read('voices/sidecast.bin')).buffer);
    const lines=pair.map((a,i)=>{
      const who=social.identify(a.i,a.k);
      const clip=bank(sideKey(who.voice,i?'beatBack':'beat'));
      return {a,id:who.id,rate:who.rate,clip,at:i?2:0};
    });
    const scene={first:0,now:.44,end:4,lines};
    assert.notEqual(lines[0].id,lines[1].id);
    for(const [i,a] of pair.entries()){
      const args={look:0,chat:0,tilt:0,notice:.5};
      const pose=aside(scene,a,args);
      assert.equal(pose.active,i===0);
      assert(Object.values(args).every(Number.isFinite));
      assert(Math.abs(args.look)<=1.171);
    }
    const other=nearbyPair(actors,social,camera,new Set(lines.map(l=>l.id)));
    if(other)assert(other.every(a=>!pair.includes(a)));
    return scene;
  }};
  draw.animate(camera,{company:test});
  assert(pair,'No pair near stage '+stage);
}

const axes=[[.46,0],[1.56,1],[2.1,2]];
function stageTest(draw,scene,U){
  const social=draw.social;
  const camera=new T.PerspectiveCamera();
  const near=scene.getObjectByName('Nearby festival guests');
  const radio={active:true,position:.03,bpm:121};
  let turn=0;
  for(const [stage,s] of stages.entries())for(const reverse of [false,true]){
    const spot=startingSpot(stage);
    let id;
    for(const [aspect,q] of axes){
      const at=eyes(stage,spot);
      const frame=attendeeFrame(aspect,1,stage);
      const yaw=reverse?s.angle+PI+.151*Math.atan2(spot.x,spot.z):frame.angle;
      const tilt=reverse?.041:frame.tilt;
      camera.position.copy(at);
      camera.near=.012;camera.far=190;camera.aspect=aspect;
      camera.fov=frame.fov*(reverse?.914:1);camera.updateProjectionMatrix();
      camera.rotation.set(-tilt,yaw,0,'YXZ');
      camera.updateMatrixWorld();
      U.pixels.value=340*camera.projectionMatrix.elements[5];
      draw(camera,q,stage===0,spot);
      draw.animate(camera);
      if(q===1)neighborsAt(draw,camera,stage);
      const head=social.chosen;
      assert(head,'No guest at '+s.name+' aspect '+aspect);
      assert(social.pick(head.u,head.v));
      assert.equal(head.name,social.recall(head.id).name);
      const seat={stage,x:spot.x,z:spot.z,yaw};
      const speech={sample:()=>({active:true,key:'hello1',age:.46,jaw:.51,accent:.79,round:.81})};
      const session=social.begin(head,seat,speech);
      id=session.id;
      assert(safeSeat(session.seat));
      assert.equal(social.reunion(id,session.seat)?.id,id);
      if(stage===0&&reverse&&q===0)conversation(session);
      for(let i=0;i<5;i++){
        if(i===2)session.duet=new Duet(radio,head,session.started);
        if(i>2)session.duet.lead(i-2);
        U.t.value=turn+.26*i;
        radio.position=U.t.value;
        social.advance(false,session.started+720+i*500);
        social.frame(camera,yaw,tilt);
        draw(camera,(q+i)%3,stage===0,spot);
        draw.animate(camera);
        const actor=near.children[0];
        assert(actor.visible);
        assert.equal(social.current.id,id);
        assert(Number.isFinite(session.depth));
        const u=actor.material.uniforms;
        assert(u.expression.value.y>.3);
        assert(u.articulation.value.x>.72);
        assert(u.joints.value.every(m=>m.elements.every(Number.isFinite)));
        assert(camera.fov>=14&&camera.fov<72);
        assert.equal(social.chosen,null);
      }
      social.changeView();
      assert(!social.enabled&&!social.current&&!social.chosen&&!social.visitor&&!social.call);
      assert.equal(social.stage,-1);
      assert.equal(social.list.length,0);
      social.enabled=true;
      turn+=1.32;
    }
  }
}

function guestAtGate(j,s,render){
  assert(j.travel({type:'mali'}));
  render(0,true);
  const person=s.chosen;
  assert.equal(person?.name,mali.name);
  const at=3*person.k/s.stride;
  assert.deepEqual([...s.roles[5].looks.slice(at,at+3)],[mali.face,mali.hair,0]);
  const session=s.begin(person,{stage:-1,x:j.x,z:j.z,yaw:j.yaw,island:j.island});
  assert(safeSeat(session.seat));
  const book=new Friends(memory);
  const chat=new Conversation(session,book);
  assert.equal(chat.say('How old are you?').key,'age');
  assert.equal(chat.say('Tell me about yourself').key,'story0');
  assert.equal(chat.say('That dress looks great').key,'style');
  for(const action of ['make','crystal','flower']){
    assert.equal(chat.next,action);
    assert(script(person.voice)[chat.reply(action).key]);
  }
  assert.equal(chat.say('Do you play piano?').key,'story1');
  assert.equal(chat.say('Who won?').key,'more1');
  assert.equal(chat.say('What did you play?').key,'detail1');
  assert.equal(chat.reply('more').key,'more0');
  assert.equal(chat.say('How did you fix it?').key,'detail0');
  assert.equal(chat.reply('join').key,'join');
  chat.reply('dance');chat.reply('finish');
  assert.equal(new Conversation(session,new Friends(memory)).greeting,'encore');
  s.end(true);
  j.character(mali);
  assert(new Journey(j.field,()=>{},j.data).asMali);
  render(0,true);
  assert(!s.list.some(g=>g.id===person.id),'Guest duplicated the playable avatar');
  j.character(null);
  render(0,true);
  assert.equal(s.chosen?.id,person.id);
  const gate=[j.x,j.z];
  j.frameOutfit();
  assert.deepEqual([j.x,j.z],gate);
  assert(Math.cos(j.yaw)>.89,'The outfit camera faces away from the festival');
  assert(j.travel({type:'mali',play:true}));
  assert(j.asMali&&j.viewpoint(1.6).hero);
  j.reset({x:0,z:6.209,yaw:1.044});
  j.frameOutfit();
  assert.equal(j.heading,1.044,'Changing at another destination rotated the character');
  j.character(null);
  j.first=true;
  j.reset();
  return person;
}

function gateCrew(j,s,render,camera){
  const restore=state=>new Journey(j.field,()=>{},state);
  assert.equal(j.lead,cj);
  assert.equal(restore({asMali:true}).lead,mali);
  for(const state of [{asMali:false},{character:'visitor'},{character:'invented'},{outfit:2}]){
    assert.equal(restore(state).lead,null);
  }
  const result=[];
  for(const resident of [dre,toni,cj]){
    assert(j.travel({type:resident.id}));
    for(const aspect of [.46,1,1.78,2.25]){
      camera.aspect=aspect;
      render(0,true);
      assert.equal(s.chosen?.name,resident.name,resident.name+' at '+aspect+' got '+s.chosen?.name);
    }
    const person=s.chosen;
    const session=s.begin(person,{stage:-1,x:j.x,z:j.z,yaw:j.yaw,island:0});
    assert(safeSeat(session.seat));
    const book=new Friends(memory);
    const chat=new Conversation(session,book,false,j.lead);
    assert.equal(chat.greeting,resident===cj?'hello0':'partner');
    const lines=script(resident.voice);
    assert(lines[chat.greeting].includes('CJ'));
    if(resident===cj){
      assert.equal(j.lead,null);
      for(const [text,key] of [['Who are you?','name0'],['How old are you?','age'],
        ['What’s your story?','story0'],['What did you record?','more0'],['Did it work?','detail0'],
        ['Your white tank is cool','style'],['Your watch?','watch'],['Where do I get the best sound?','mix']]){
        assert.equal(chat.say(text).key,key,text);
      }
    }
    if(chat.bandmate){
      const ask=playerLine(j.lead,person,'reminisce',chat.last);
      assert.equal(chat.say(ask.text).key,'reminisce');
      assert(chat.memory.shared&&lines.reminisce);
      assert.equal(chat.next,'band');
    }
    if(resident===toni){
      const play=playerLine(j.lead,person,'portrait');
      assert.equal(chat.say(play.text).key,'portrait');
      assert(lines.portrait);
      for(const words of ['Can you take my photo?','A picture of me','Photograph me, please']){
        assert.equal(chat.say(words).action,'portrait');
      }
      assert.equal(chat.say('A photo of you?').action,'photo');
      const place=[j.x,j.y,j.z,j.yaw];
      s.advance(true);
      for(const pose of ['smile','groove']){
        session.portrait=pose;
        for(const ratio of [.4,.71,1.01,1.78,2.32]){
          camera.aspect=ratio;
          render(.25,true);
          const eyes=new T.Vector3(j.x,j.y+.922*stature,j.z).project(camera);
          const head=new T.Vector3(j.x,j.y+1.02*stature,j.z).project(camera);
          assert(Math.abs(eyes.x)<.001&&eyes.y>.15&&eyes.y<.91);
          assert(head.y<.98&&head.z<1);
          assert(session.depth>.1&&Number.isFinite(session.pitchToLens));
          assert.deepEqual([j.x,j.y,j.z,j.yaw],place);
        }
      }
      session.portrait=null;
      render(.49,true);
      assert.equal(s.current.id,person.id);
    }else assert.equal(interpret('Could you take my photo?',null,0,person),'photo');
    assert.equal(chat.say('Who’s in your crew?').key,resident===cj?'band':'partnerBand');
    assert.equal(chat.next,'story1');
    for(const key of ['story1','more1','detail1','musicTalk','bass','join']){
      if(key!=='join')assert.equal(chat.next,key);
      assert(lines[chat.reply(key).key]);
    }
    assert(chat.friend);
    chat.reply('dance');chat.memory.step=1;chat.reply('finish');
    const reunion=new Conversation(session,new Friends(memory),true);
    assert.equal(reunion.greeting,'rememberBounce');
    if(resident===dre){
      for(const lead of leads){
        const turn=playerLine(lead,person,'jam');
        assert.equal(reunion.say(turn.text).action,'jam');
      }
      for(const words of ['Let’s jam!','Clap along with me','Can you play the drums?','Drop a beat']){
        assert.equal(reunion.say(words).action,'jam');
      }
      assert.notEqual(reunion.say('I don’t want to jam').action,'jam');
      assert(lines[reunion.reply('drumFinish').key]);
      const check=new Conversation(session,new Friends(memory),true);
      assert.equal(check.memory.jammed,true);
      assert.equal(check.memory.dances,1);
      assert.equal(check.memory.step,1);
      assert.equal(check.reply('know').key,'rememberBeat');
    }else assert.notEqual(chat.say('Show me a beat').action,'jam');
    book.remove(person.id);
    s.end(true);
    result.push(person);
  }
  for(const role of leads.filter(p=>p.look)){
    assert(j.travel({type:role.id}));
    for(const aspect of [.46,1,1.78,2.25]){
      camera.aspect=aspect;
      render(0,true);
      assert.equal(s.chosen?.name,role.name,role.name+' at '+aspect+' got '+s.chosen?.name);
    }
    const guest=s.chosen,book=new Friends(memory);
    const session=s.begin(guest,{stage:-1,x:j.x,z:j.z,yaw:j.yaw,island:0});
    const chat=new Conversation(session,book);
    const lines=script(role.voice);
    assert(lines[chat.greeting].includes(role.name));
    for(const action of ['story','more','detail','band','story1','more1','detail1','join','dance','finish']){
      assert(lines[chat.reply(action).key],role.name+' '+action);
    }
    assert(chat.friend);
    const reunion=new Conversation(session,new Friends(memory),true);
    assert(reunion.friend&&reunion.memory.dances===1);
    book.remove(guest.id);
    s.end(true);
    j.character(role);render(0,true);
    assert(!s.list.some(p=>p.voice===role.voice));
    j.character(null);
    result.push(guest);
  }
  assert.equal(new Set(result.map(p=>p.id)).size,6);
  assert(j.travel({type:'cj',play:true}));
  assert(j.lead===cj&&restore(j.data).lead===cj);
  j.first=true;
  j.rotate(Math.PI,0);
  render(0,true);
  assert(!s.list.some(p=>p.voice===cj.voice),'CJ duplicated himself');
  j.character(mali);
  assert.equal(restore(j.data).lead,mali);
  j.character(null);
  camera.aspect=.46;
  j.reset();
  return result;
}

function pathTest(draw,U,field){
  const j=new Journey(field),s=draw.social;
  j.first=true;
  const camera=new T.PerspectiveCamera(88,.46,.008,190);
  const render=(time,reduced)=>{
    U.t.value=time;U.motion.value=Number(!reduced);
    const {x,y,z,tilt,yaw,fov}=j.viewpoint(camera.aspect);
    camera.position.set(x,y,z);
    camera.rotation.set(-tilt,yaw,0,'YXZ');
    camera.fov=fov;camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    s.frame(camera,yaw,tilt,j);
    U.pixels.value=380*camera.projectionMatrix.elements[5];
    draw(camera,0,false,j);
    draw.animate(camera);
  };
  const band=gateCrew(j,s,render,camera);
  // Same guest, same identity and the same return view, even when the
  // follow camera is further from the guest than the talking radius.
  for(const reduced of [true,false])for(const aspect of [.46,1.78,2.16]){
    camera.aspect=aspect;
    j.first=false;
    j.reset({x:-1.13,z:11.02,yaw:.92});
    j.zoom=.91;
    render(0,reduced);
    const focus=s.chosen;
    assert.equal(focus?.name,'Kit');
    assert.equal(s.pick(focus.u,focus.v)?.id,focus.id);
    const initial=camera.position.clone(),fov=camera.fov;
    const saved=[j.x,j.z,j.yaw,j.pitch,j.zoom,j.first];
    const session=s.begin(focus,{stage:-1,x:j.x,z:j.z,island:j.island,yaw:j.yaw});
    assert(safeSeat(session.seat));
    assert.equal(s.reunion(focus.id,session.seat)?.id,focus.id);
    const stale={...session.seat,place:{...session.seat.place,y:session.y+.15}};
    assert(safeSeat(stale),'Stale ground height still fits the save format');
    assert.equal(s.reunion(focus.id,stale),null);
    assert.equal(s.begin(focus,stale),null);
    assert.equal(s.current,session);
    assert(initial.distanceTo(new T.Vector3(session.x,session.y+.2,session.z))>.71);
    for(const age of [0,.15,.35,.51,.77]){
      s.advance(reduced,session.started+age*1000);
      render(0,reduced);
      assert.equal(s.list.length,0);
      if(!age&&!reduced)assert.equal(initial.distanceTo(camera.position),0);
      if(age>.5||reduced){
        assert(session.embodied);
        assert(Math.abs(camera.position.y-j.y-.207)<1e-6);
        const face=new T.Vector3(session.x,session.y+session.height*.92,session.z).project(camera);
        assert(Math.abs(face.x)<.03&&face.y>.15&&face.y<.6);
      }
    }
    s.end();s.advance(reduced,session.release+450);render(0,reduced);
    assert.equal(s.current,null);
    assert.deepEqual(saved,[j.x,j.z,j.yaw,j.pitch,j.zoom,j.first]);
    assert.equal(initial.distanceTo(camera.position),0);
    assert.equal(fov,camera.fov);
    assert.equal(s.chosen?.id,focus.id);
  }
  j.first=true;j.reset();camera.aspect=.46;
  const featured=guestAtGate(j,s,render);
  render(0,true);
  const face=s.chosen;
  assert(face&&face.i===5,'Group not visible in portrait at the gate');
  U.motion.value=1;
  neighborsAt(draw,camera,-1);
  console.log('Background conversations found at the entrance and all five stages');
  const address={stage:-1,x:j.x,z:j.z,island:j.island,yaw:j.yaw};
  const partner=s.begin(face,address);
  assert(safeSeat(partner.seat));
  partner.approach=true;
  for(let frame=0;frame<56;frame++){
    const t=frame/16;
    s.advance(false,partner.started+t*1000);
    j.stop();
    s.approach(j);
    j.update(1/16,false,t);
    render(t,false);
    assert(field.valid(j.x,j.z));
    const a=s.regions[partner.i],k=partner.k;
    assert(Math.hypot(a[k]-partner.x,a[k+2]-partner.z)<.0001);
  }
  const d=Math.hypot(j.x-partner.x,j.z-partner.z);
  assert(d>.16&&d<.264,'Conversation distance '+d);
  s.end(true);
  render(4,false);
  // Freeze and resume a moving pedestrian, then replay the saved moment.
  const a=s.regions[5];
  let actor;
  for(let k=0;k<a.length;k+=s.stride){
    if(Math.hypot(a[k+34],a[k+35])<.92||!s.walk.clocks[k/s.stride])continue;
    const x=a[k]-.226*a[k+5],z=a[k+2]-.226*a[k+4];
    if(!field.valid(x,z,a[k+1]))continue;
    j.reset({x,z,yaw:Math.atan2(x-a[k],z-a[k+2])});
    render(4,false);
    actor=s.list.find(w=>w.k===k);
    if(actor)break;
  }
  assert(actor);
  const session=s.begin(actor,{...address,x:j.x,z:j.z,yaw:j.yaw});
  const {k,seat,route}=session;
  for(let frame=0;frame<12;frame++){
    s.advance(true);render(4+frame*.206,false);
    assert.equal(a[k],seat.place.x);assert.equal(a[k+2],seat.place.z);
    assert(Math.abs(route-s.walk.clocks[k/s.stride])<1.e-5);
    assert.equal(Math.hypot(a[k+34],a[k+35]),0);
  }
  s.end(true);
  render(6.29,false);
  assert(Math.hypot(a[k]-session.x,a[k+2]-session.z)<.034);
  render(6.89,false);
  assert(Math.hypot(a[k]-session.x,a[k+2]-session.z)>.032);
  const again=s.begin(s.recall(session.id),seat);
  s.advance(true);
  render(52.64,false);
  assert.equal(a[k],seat.place.x);assert.equal(a[k+2],seat.place.z);
  assert.equal(again.name,session.name);
  s.end(true);
  for(const guest of [face,featured,...band])for(const [stage,venue] of stages.entries()){
    s.stage=stage;
    const spot=startingSpot(stage);
    const eye=eyes(stage,spot);
    const yaw=venue.angle+PI;
    camera.position.copy(eye);
    camera.aspect=1.62;camera.fov=71;
    camera.rotation.set(-.04,yaw,0,'YXZ');
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    draw(camera,0,stage===0,spot);draw.animate(camera);
    const invited=s.invite(guest.id,camera);
    assert(invited,'No room for '+guest.name+' at '+venue.name);
    const visit=s.begin(invited,{stage,x:spot.x,z:spot.z,yaw});
    assert(visit.invited&&visit.id===guest.id&&visit.i===stage);
    assert.equal(visit.voice,guest.voice);
    assert.notEqual(visit.position,visit.id);
    s.advance(true);s.frame(camera,yaw,.04);
    draw(camera,0,stage===0,spot);draw.animate(camera);
    assert(Number.isFinite(visit.depth)&&visit.depth<.42,'Visitor at '+venue.name);
    const cast=byVoice.get(guest.voice);
    if(cast)assert(scene.getObjectByName('Nearby festival guests').children.some(
      child=>child.visible&&child.geometry===actors[cast.build].shapes[0]()));
    if(cast===toni){
      const sight=camera.clone();
      for(const mode of ['smile','groove']){
        visit.portrait=mode;
        camera.position.copy(eye);
        s.frame(camera,yaw,.04);
        draw(camera,0,stage===0,spot);draw.animate(camera);
        const subject=new T.Vector3(eye.x+.018*Math.sin(visit.yaw),eye.y,
          eye.z+.018*Math.cos(visit.yaw)).project(camera);
        assert(Math.abs(subject.x)<.001&&subject.y>.13&&subject.y<.91);
        assert(Number.isFinite(visit.depth)&&visit.depth>.067);
        assert.equal(s.current.id,guest.id);
      }
      visit.portrait=null;
      camera.copy(sight);
    }
    s.end(true);
    draw(camera,0,stage===0,spot);draw.animate(camera);
    assert(s.list.some(g=>g.id===guest.id),'Guest stays at '+venue.name);
    s.visitor=null;
  }
  s.stage=-1;
  console.log('Same guest identity and follow-up conversation on all five dance floors passed');
  console.log('Gate guest',face.name,'and returning pedestrian',session.name,'passed');
}
// Follow both hands through a complete phrase. The center of the
// partner's face sits .521 half-frames above the optical axis.
function sharedSightline(actors,person){
  const fit=fitTraveller(person);
  const pose=Array.from({length:16},()=>new T.Matrix4());
  const joints=Array.from({length:19},()=>new T.Matrix4());
  const rig=visitorRig(pose);
  const camera=new T.PerspectiveCamera(58,1,.01,20);
  camera.position.set(0,.2075,0);
  const point=new T.Vector3();
  const body={mode:'walk',first:true,air:0,lean:0,speed:0,dance:1,stride:0,yaw:0,heading:0};
  const frames=256;
  let count=0;
  for(const aspect of [.4,.46,1,1.48,16/9,2.08]){
    const portrait=Math.max(0,Math.min(1,1.37-aspect));
    body.cone=.56+.078*Math.max(0,1.11-aspect);
    body.pitch=Math.atan(body.cone*.521);
    camera.rotation.x=-body.pitch;
    camera.fov=2*Math.atan(body.cone)*180/PI;
    camera.aspect=aspect;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    for(let move=0;move<3;move++){
      const duet=new Duet({bpm:120},{variant:0},0);
      duet.lead(move);
      let framesInView=0;
      for(let frame=0;frame<frames;frame++){
        body.time=4+frame*4/frames;
        const pair=body.pair=duet.sample(body.time*1000);
        rig(body,pair.beats,1,portrait,actors.curves);
        fit(joints,pose,1,pair.beats);
        for(let m=0;m<2;m++){
          let seen=false;
          for(const key of ['hand','finger-5-1','finger-2-1','finger-3-1','finger-3-3']){
            point.fromArray(person.joints[key]);
            if(!m)point.x*=-1;
            point.applyMatrix4(joints[8+m*7]).multiplyScalar(stature);
            point.z+=.018;
            if(point.z>-.005)continue;
            point.project(camera);
            assert(Math.hypot(point.x*aspect,(point.y-.521)*.868)>.29,
              'Sightline crossed at '+[aspect,move,frame,key]);
            if(Math.max(Math.abs(point.x),Math.abs(point.y))<1)seen=true;
          }
          if(seen)framesInView++;
        }
        count++;
      }
      assert(framesInView>frames*.45,'Hands missing from the frame');
      duet.finish(8000);
      assert.equal(duet.sample(8000).weight,1);
      const release=duet.sample(8280).weight;
      assert(release>.42&&release<.58);
      assert.equal(duet.sample(8600),null);
    }
  }
  console.log('Dance sightlines and releases passed for',count,'poses');
}
// Project the skinned hands through the photographer's actual lens.
function checkPortraitFraming(actors){
  const encounter=new Encounters(),visitor=new T.Vector3(-.95,0,10.62);
  const session=encounter.current={...toni,y:0,weight:1,dance:0,portrait:'groove'};
  const camera=new T.PerspectiveCamera(70,1,.008,191),up=new T.Vector3(0,1,0);
  const joint=Array.from({length:19},()=>new T.Matrix4());
  const pose=Array.from({length:16},()=>new T.Matrix4()),rig=visitorRig(pose);
  for(const lead of [null,cj,mali]){
    const person=actors[lead?.build??0],fit=fitTraveller(person);
    for(const aspect of [.38,.405,.46,.54,.68,.84,1,1.78,2.34]){
      camera.aspect=aspect;
      camera.position.copy(visitor);camera.position.y+=.207;
      encounter.frame(camera,0,.04,visitor);
      const heading=session.photoHeading;
      const body={mode:'walk',lead,heading,frontView:1,walking:true,dance:1,portrait:'groove',
        first:false,yaw:heading,pitch:session.pitchToLens,stride:0,speed:0,air:0,lean:0};
      const project=(p,index)=>p.applyMatrix4(joint[index]).multiplyScalar(stature)
        .applyAxisAngle(up,heading).add(visitor).project(camera);
      for(let i=0;i<192;i++){
        const beat=i/24;
        body.time=beat*.5;
        rig(body,beat,1,Math.min(1,Math.max(0,1.37-aspect)),actors.curves);
        fit(joint,pose,0,beat);
        const head=project(new T.Vector3(0,.925,-.061),4);
        for(const side of [-1,1])for(const part of ['hand','finger-3-3']){
          const p=new T.Vector3(...person.joints[part]);p.x*=side;
          project(p,side<0?8:15);
          if(p.y<=0)continue;
          assert(Math.hypot((p.x-head.x)*aspect,p.y-head.y)>.167,'Hand obscures the eyes');
          assert(Math.abs(p.x)<.95&&p.y<1,'Raised hand leaves the shot');
        }
      }
    }
  }
}

function checkHandRhythms(actors){
  const pose=Array.from({length:16},()=>new T.Matrix4());
  const rig=visitorRig(pose),player=participant({});
  const body={mode:'walk',first:true,air:0,lean:0,speed:0,dance:1,stride:0,yaw:0,heading:0};
  const camera=new T.PerspectiveCamera(58,1,.002,20);
  camera.position.set(0,.2075,0);
  let count=0;
  for(const lead of [null,...leads]){
    const person=actors[lead?.build??0],fit=fitTraveller(person);
    const at=(name,i,bone)=>person.bind.sides[i][name].clone().applyMatrix4(player.joints[5+i*7+bone]);
    for(const [aspect,cone] of [[.43,.629],[.71,.48],[1,.39],[1.77,.534],[2.15,.271]]){
      body.aspect=aspect;body.cone=cone;body.pitch=Math.atan(cone*.521);
      camera.rotation.x=-body.pitch;
      camera.fov=2*Math.atan(cone)*180/PI;camera.aspect=aspect;
      camera.updateProjectionMatrix();camera.updateMatrixWorld();
      for(let rhythm=0;rhythm<3;rhythm++){
        const radio={bpm:120},duet=new Duet(radio,dre,0,true);
        duet.lead(rhythm);
        let contacts=0;
        for(let frame=0;frame<144;frame++){
          body.time=2+2*frame/144;
          const pair=body.pair=duet.sample(body.time*1000);
          rig(body,pair.beats,1,Math.max(0,1-aspect),actors.curves);
          fit(player.joints,pose,1,pair.beats);
          clapAlong(player,person,body);
          const contact=pair.claps.player<.0001;
          const gap=at('wrist',1,3).distanceTo(at('wrist',0,3));
          if(contact){
            contacts++;
            assert(Math.abs(gap-.027)<.002,'Clap missed '+[lead?.name,aspect,rhythm,frame,gap]);
          }
          for(let i=0;i<2;i++){
            assert(at('elbow',i,1).distanceTo(at('elbow',i,2))<1e-6);
            assert(at('wrist',i,2).distanceTo(at('wrist',i,3))<1e-6);
            const finger=new T.Vector3(...person.joints['finger-2-3']);
            if(!i)finger.x*=-1;
            finger.applyMatrix4(player.joints[8+7*i]).multiplyScalar(stature);
            finger.z+=.018;
            finger.project(camera);
            assert(Math.hypot(finger.x*aspect,(finger.y-.521)*.868)>.22,
              'Finger in front of partner '+[lead?.name,aspect,frame,finger.x,finger.y]);
            if(contact)assert(Math.abs(finger.y)<1&&Math.abs(finger.x)<1&&finger.z<1,
              'Clap outside the lens '+[lead?.name,aspect,frame,finger.x,finger.y]);
          }
          count++;
        }
        assert(contacts>0);
      }
    }
  }
  console.log('Clap contact, arm continuity and first person sightlines passed for',count,'poses');
}

function highFive(actors){
  let worst=0;
  const point=new T.Vector3(.023,.1835,-.051);
  function reach(guest,person,side){
    const k=side===1?12:5;
    const r=person.bind.sides[side===1?1:0];
    const copy=guest.joints.map(m=>m.clone());
    const p=(key,index)=>r[key].clone().applyMatrix4(guest.joints[k+index]);
    const shoulder=p('shoulder',1),elbow=p('elbow',2),wrist=p('wrist',3);
    const a=shoulder.distanceTo(elbow),b=elbow.distanceTo(wrist);
    for(let frame=0;frame<=40;frame++){
      guest.joints.forEach((m,i)=>m.copy(copy[i]));
      meetPalm(guest,person,{point,weight:frame/40},side);
      assert(p('shoulder',1).distanceTo(shoulder)<1e-6);
      assert(p('elbow',1).distanceTo(p('elbow',2))<1e-6);
      assert(p('wrist',2).distanceTo(p('wrist',3))<1e-6);
      assert(Math.abs(shoulder.distanceTo(p('elbow',2))-a)<1e-6);
      assert(Math.abs(p('elbow',2).distanceTo(p('wrist',3))-b)<1e-6);
    }
    return guest.mesh.localToWorld(p('wrist',3));
  }
  const model=actors[0],player=participant({}),matrices=Array.from({length:16},()=>new T.Matrix4());
  const fit=fitTraveller(model);
  visitorRig(matrices)({mode:'walk',first:true,air:0,lean:0,dance:0,stride:0,speed:0,
    time:.67,yaw:0,heading:0,pitch:.26,x:0,y:0,z:0},1,true,0,actors.curves);
  fit(player.joints,matrices,0,1);
  player.mesh.scale.setScalar(.224);
  player.mesh.position.z=.018;
  const palm=reach(player,model,1);
  for(const [i,person] of actors.entries()){
    const actor=participant({});
    actor.mesh.scale.setScalar(.216);
    actor.mesh.position.z=-.11;
    actor.mesh.rotation.y=PI;
    perform(actor,person,actors.curves,{time:2,seed:i*.542,street:true});
    const other=reach(actor,person,-1);
    worst=Math.max(worst,other.distanceTo(palm));
  }
  assert(worst<.013,'Wrist separation '+worst);
  console.log('Palm reach and bone lengths passed for',actors.length,'body types');
}
const field=terrain(unpack('island.walk'));
const scene=new T.Scene(),U=worldUniforms();
U.monitors={value:true};U.motion.value=1;
const actors=decodePeople(unpack('people.bin'));
sharedSightline(actors,actors[0]);
sharedSightline(actors,actors[mali.build]);
sharedSightline(actors,actors[cj.build]);
checkPortraitFraming(actors);
checkHandRhythms(actors);
highFive(actors);
const draw=audience(scene,{at:()=>[0,0,0]},U,field,[],actors);
draw.social.enabled=true;
stageTest(draw,scene,U);
pathTest(draw,U,field);
console.log('Talk, friendship, dance, saved encounters and all stage views passed');
banks();
