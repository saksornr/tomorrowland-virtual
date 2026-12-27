import {mali,maliStories} from './mali.js';
import {crewStories} from './cj.js';
import {byVoice} from './leads.js';
import {playerLine} from './player-lines.js';
import {stages} from './data.js';
import {icon} from './icons.js';
import {Conversation,Friends,safeSeat} from './conversation.js';
import {thread} from './cast.js';
import {Duet} from './duet.js';
import {Speech} from './speech.js';
import {dictation} from './dictation.js';

const $=id=>document.getElementById(id);
const body=document.body;
const visible=area=>[...area.querySelectorAll('button:not(:disabled)')].filter(b=>b.getClientRects().length);
const focus=el=>el?.focus({preventScroll:true});

const choices={
  story:['What’s your story?','chat'],more:['Tell me more','chat'],
  detail:['What happened?','chat'],bass:['The bass','volume'],melody:['The melody','lineup'],
  first:['First time here?','pin'],ask:['Ask me something','chat'],
  join:['Be friends','addFriend'],dance:['Dance together','dance'],
  song:['Favorite song?','lineup'],tip:['Island tips','compass'],
  band:['Who’s in the band?','friends'],watch:['Your watch?','chat'],mix:['Sound tips?','volume'],
  make:['How long to make it?','chat'],crystal:['The blue crystal?','heart'],
  flower:['Tell me about her','chat'],story1:['Do you play piano?','lineup'],
  more1:[maliStories[1][0],'chat'],detail1:[maliStories[1][1],'chat'],
  musicTalk:['What about music?','lineup'],
  style:['Love your outfit','heart'],mood:['How are you?','sun'],
  moves:['Nice moves!','dance'],clap:['Cheer together','hand'],
  five:['High five','hand'],
  home:['Where’s home?','pin'],joke:['Tell me a joke','chat'],photo:['Pose for a photo','camera'],
  portrait:['Take my photo','camera'],jam:['Show me a beat','hand'],
  new:['My first time','pin'],back:['I’ve been before','turn'],
  bye:['Say goodbye','hand'],options:['More','more'],
  return:['Back','left'],sorry:['I’m sorry','heart']
};
const answers={
  mood:[['okay','I’m great'],['comfort','A bit overwhelmed']],
  wild:[['okay','I love it'],['comfort','It’s a lot']],
  crew:[['solo','I’m here solo'],['together','With my friends']],
  when:[['arrived','Just got here'],['awhile','All day']],
  encore:[['dance','Let’s do it'],['no','Maybe later']]
};
answers.invite=answers.encore;
answers.checkIn=answers.mood;

function option(key,action,label,symbol){
  const b=document.createElement('button');
  b.className='surface';
  b.dataset.reply=action;
  b.innerHTML=icon(symbol,18)+'<span></span><kbd>'+key+'</kbd>';
  b.querySelector('span').textContent=label;
  return b;
}

export function socialUI({world,storage,radio,surroundings,before,photo,travel,toast,trap,unmute}){
  const canvas=$('island'),nearby=$('nearby'),talk=$('talk'),friends=$('friends'),dialog=$('conversation');
  const crew=$('crew'),options=$('choices'),words=$('words');
  const book=new Friends(storage);
  const known=new Set(),upset=new Set();
  let guest=null,chat=null,selected=null,more=false,restore,voiceTimer,noticeTimer,tapTimer,ending;
  let composing=false;
  let frame=0,typing=false,saveDelay,warmed=false;
  const active=()=>!!guest||!crew.hidden;
  const speech=new Speech({
    enabled:storage.get('voices')!==false,
    volume:()=>radio.volume,
    duck(on){radio.dialogue(on);surroundings.dialogue(on)},
    notify(state,question){
      dialog.dataset.voice=state;
      dialog.toggleAttribute('data-player',!!question);
      if(question){
        $('ownName').textContent=question.name+' · You';
        $('ownLine').textContent=question.text;
      }
      if(guest){
        guest.listening=!!question||typing||mic.listening;
        world()?.refresh();
      }
      if(state==='silent'&&guest)note('Captions on · Tap the speaker to retry audio');
    }
  });
  function voiceIcon(){
    const on=speech.enabled&&radio.volume>0;
    $('voices').setAttribute('aria-pressed',String(on));
    $('voices').innerHTML=icon(on?'volume':'mute');
    $('voices').title=on?'Mute voices (V)':'Hear voices (V)';
  }
  function note(message,ms=2950){
    clearTimeout(noticeTimer);
    $('socialNote').textContent=message;
    if(ms)noticeTimer=setTimeout(()=>$('socialNote').textContent='',ms);
  }
  const mic=dictation({
    notice:note,
    canListen:()=>!!guest&&!guest.duet&&!typing&&!composing&&!guest.portrait,
    interrupt:()=>clearTimeout(voiceTimer),
    onLine:words=>answer({words},true),
    listen(on){
      if(on)speech.stop();
      speech.duck(on);
      if(guest){guest.listening=on;world()?.refresh()}
    }
  });
  function ready(){
    return !active()&&!body.classList.contains('clean')&&
      !body.classList.contains('still')&&$('panel').hidden&&$('pop').hidden&&world()?.social?.enabled&&world().canTalk;
  }
  function refreshFriends(){
    known.clear();upset.clear();
    for(const friend of book.crew){
      known.add(friend.id);
      if(friend.upset)upset.add(friend.id);
    }
    const n=known.size;
    friends.hidden=!n;
    friends.querySelector('b').textContent=n;
    friends.setAttribute('aria-label','Festival friends, '+n);
  }
  refreshFriends();
  // This label stays with a guest, never a reused display mesh. The
  // small dead zone absorbs head bobs without making the button jitter.
  let px=-1,py=-1;
  function update(s){
    s.known=known;s.upset=upset;
    s.canHear=speech.enabled&&!active()&&$('panel').hidden&&$('pop').hidden;
    nearby.hidden=!s.enabled||active();
    const face=s.chosen;
    talk.hidden=!face;
    if(!face){selected=null;px=py=-1;return}
    const call=s.call?.id===face.id?s.call.text:'';
    const changed=selected?.id!==face.id||call!==talk.dataset.call;
    selected=face;
    if(changed){
      // Warm just one bank on entry while the player reads the cue.
      // Walking past a crowd must not download every voice in it.
      if(!warmed&&speech.enabled&&!navigator.connection?.saveData){
        warmed=true;
        speech.bank(face.voice);
      }
      const friend=book.people.get(face.id)?.friend;
      talk.dataset.call=call;
      talk.querySelector('span').textContent='Talk to '+face.name;
      talk.setAttribute('aria-label','Talk to '+face.name);
      talk.querySelector('i').innerHTML=icon(friend?'friends':'chat',18);
      talk.classList.toggle('known',!!friend);
    }
    const x=Math.round(face.u*canvas.clientWidth),y=Math.round((face.v-face.r*1.43)*canvas.clientHeight)-19;
    if(changed||Math.abs(px-x)>5||Math.abs(py-y)>6){
      px=x;py=y;
      talk.classList.toggle('high',y<Math.min(148,canvas.clientHeight*.31));
      talk.style.setProperty('--sx',x+'px');
      talk.style.setProperty('--sy',y+'px');
    }
  }
  function pick(p){
    if(!ready()||document.pointerLockElement)return null;
    return world().social.pick(p.x/canvas.clientWidth,p.y/canvas.clientHeight);
  }
  function tap(p,type){
    const who=pick(p);
    if(!who)return;
    if(type!=='mouse'){open(who);return}
    // Leave the double click free for the existing mouse-look control.
    if(tapTimer){clearTimeout(tapTimer);tapTimer=0;return}
    tapTimer=setTimeout(()=>{
      tapTimer=0;
      if(ready()&&!document.pointerLockElement){
        const current=world().social.list.find(p=>p.id===who.id);
        if(current)open(current);
      }
    },244);
  }
  function startModal(){
    surroundings.hush();
    before();
    restore=document.activeElement;
    if(document.pointerLockElement)document.exitPointerLock();
    body.classList.add('social');
    nearby.hidden=true;
    selected=null;
    for(const node of $('scene').children){
      if(node!==crew&&node!==dialog&&!node.inert){
        node.inert=true;
        node.dataset.socialInert='';
      }
    }
  }
  function stopModal(){
    body.classList.remove('social');
    for(const node of document.querySelectorAll('[data-social-inert]')){
      node.inert=false;
      delete node.dataset.socialInert;
    }
    if(restore?.getClientRects?.().length)focus(restore);
    restore=null;
  }
  function open(face,seat){
    const view=world();
    if(!view||active())return;
    if(!face){toast('Look at someone nearby to talk');return}
    const justCalled=view.social.call?.id===face.id;
    startModal();
    guest=view.talk(face,speech,seat);
    if(!guest){stopModal();toast('Move closer to a guest');return}
    if(view.journey?.lead&&byVoice.get(face.voice)===view.journey.lead){
      view.journey.character(null);
      toast('Switched back to your festival outfit');
    }
    chat=new Conversation(guest,book,!!seat,view.journey?.lead);
    if(justCalled&&chat.friend&&!chat.memory.upset&&!seat)
      chat.last=chat.greeting=chat.memory.dances?'encore':'checkIn';
    dialog.hidden=false;
    delete dialog.dataset.duet;
    $('steps').hidden=true;
    $('say').hidden=false;
    options.hidden=false;
    $('guest').textContent=guest.name;
    $('leave').setAttribute('aria-label','Leave conversation with '+guest.name);
    words.value='';
    words.placeholder='Say something to '+guest.name+'…';
    $('send').disabled=true;
    note('');
    voiceIcon();
    more=false;
    drawOptions();
    say(face.arrival?'meet':chat.greeting,.417);
    const lead=view.journey?.lead;
    if(lead&&speech.enabled&&radio.volume&&!navigator.connection?.saveData)speech.bank(lead.voice);
    if(!radio.volume)note('Volume is muted in Island Radio');
    focus(options.firstElementChild);
  }
  function close(instant=false){
    clearTimeout(tapTimer);tapTimer=0;
    clearTimeout(voiceTimer);clearTimeout(ending);clearTimeout(saveDelay);
    if(!active())return;
    if(guest){
      if(chat.dancing)chat.reply('rest');
      if(guest.duet?.claps){
        guest.duet.claps.cancel();
        if(playedTogether(guest.duet))chat.reply('drumFinish');
      }
      mic.stop();
      words.blur();words.value='';
      speech.stop();
      clearPortrait();
      surroundings.hush(guest.id);
      cancelAnimationFrame(frame);
      world()?.farewell(instant);
      guest=chat=null;
      dialog.hidden=true;
      note('');
      refreshFriends();
    }
    crew.hidden=true;
    stopModal();
    const view=world();
    if(view){update(view.social);view.refresh()}
  }
  function markFriend(){
    const mark=$('friendMark');
    mark.hidden=!chat.friend;
    if(chat.friend)mark.innerHTML=icon('friends',15)+'Friend';
  }
  function drawOptions(){
    markFriend();
    const next=chat.next;
    const list=chat.memory.upset?['sorry','bye']:
      more?[guest.distance<.251?'five':'clap','song','style','tip','home','joke','photo','return']:
      chat.last==='ask'?['new','back','return']:
      chat.last==='musicTalk'?['bass','melody','return']:
      [next,'dance',chat.friend?'clap':'join','options'];
    const resident=byVoice.get(guest.voice);
    const suggestion=chat.last==='partner'?
      [['reminisce',resident.id==='dre'?'Our first single?':'How do I look?']]:answers[chat.last];
    const activity=resident?.id==='toni'?'portrait':resident?.id==='dre'?'jam':null;
    const offer=activity&&(!chat.last||chat.last===chat.greeting)&&(!suggestion||suggestion.length<2);
    const suggested=more||chat.memory.upset?null:offer?
      [...(suggestion??[]),[activity,choices[activity][0]]]:suggestion;
    const replies=$('answers');
    replies.hidden=!suggested;
    if(suggested)replies.replaceChildren(...suggested.map(([key,label])=>{
      const b=document.createElement('button');
      b.dataset.reply=key;b.textContent=label;
      return b;
    }));
    const second=resident&&resident!==mali?crewStories[resident.id][1]:null;
    const origin={cj:'Your first gig?',dre:'How’d you meet Toni?',toni:'Old photographs?'};
    const crew=chat.bandmate?{
      band:'How’s the crew?',
      ...(resident.id==='dre'?{detail:'We kept that take?',story1:'You and Toni?',more1:'That first show?',detail1:'Where was I?'}:
        {detail1:'My birthday gift?'})
    }:null;
    options.replaceChildren(...list.map((action,i)=>{
      if(action==='photo'&&resident?.id==='toni')action='portrait';
      if(action==='joke'&&resident?.id==='dre')action='jam';
      const [title,symbol]=action==='play'?['Play '+stages[guest.favorite].track,'play']:
        resident?.prompt&&action==='story'?[resident.prompt,'chat']:
        resident?.look&&action==='band'?['Who’s here with you?','friends']:
        second&&action==='story1'?[resident.origin??origin[resident.id],'chat']:
        second&&action==='more1'?[second[0],'chat']:
        second&&action==='detail1'?[second[1],'chat']:
        action==='more'&&chat.last==='story'?[thread(guest)[0],'chat']:
        action==='detail'&&chat.last==='more'?[thread(guest)[1],'chat']:choices[action];
      return option(i+1,action,crew?.[action]??title,symbol);
    }));
    options.classList.toggle('expanded',more);
  }
  function say(key,delay=.159,done,question){
    clearTimeout(voiceTimer);
    chat.lastKey=key;
    $('line').textContent=speech.say(guest,key,delay,done??mic.replyEnded,question);
    world()?.refresh();
  }
  function playSong(index){
    if(radio.show?.current)return;
    if(!radio.playing||radio.index!==index){
      radio.play(index).catch(()=>note('Music unavailable · You can still dance'));
    }
  }
  // Keep Toni's portrait in the same conversation. The shutter uses
  // the clean canvas, so no names or controls end up in the saved PNG.
  function clearPortrait(){
    if(!composing&&!guest?.portrait)return;
    composing=false;
    world()?.portrait(null);
    delete dialog.dataset.portrait;
    dialog.setAttribute('aria-labelledby','guest');
    $('say').hidden=false;
    options.setAttribute('aria-label','Choose a response');
  }
  function cameraPose(mode){
    if(!guest||(!composing&&!guest.portrait))return;
    if(mode==='print'){photo();return}
    if(mode==='return'){
      const pose=guest.portrait;
      speech.stop();
      clearPortrait();
      if(pose)say(chat.reply(pose==='smile'?'caughtSmile':'caughtDance').key,.109);
      drawOptions();
      focus(options.firstElementChild);
      return;
    }
    if(mode!=='smile'&&mode!=='groove')return;
    if(composing){
      composing=false;
      if(!speech.mouth?.finished)speech.stop();
      note('');
      dialog.setAttribute('aria-labelledby','portraitTitle');
      options.setAttribute('aria-label','Pose and save');
      options.replaceChildren(option(1,'smile','Smile','heart'),option(2,'groove','Dance','dance'),
        option(3,'print','Save photo','camera'),option(4,'return','Back','left'));
      focus(options.firstElementChild);
    }
    for(const b of options.querySelectorAll('[data-reply=smile],[data-reply=groove]')){
      b.setAttribute('aria-pressed',String(b.dataset.reply===mode));
    }
    dialog.dataset.portrait=mode;
    world().portrait(mode);
  }
  function preparePortrait(key,question){
    mic.stop();
    words.blur();
    composing=true;
    $('say').hidden=$('answers').hidden=true;
    options.classList.remove('expanded');
    options.replaceChildren(option(1,'smile','Open camera','camera'),option(2,'return','Cancel','left'));
    const person=guest;
    say(key,.108,()=>{
      if(guest===person&&composing)cameraPose('smile');
    },question);
    focus(options.firstElementChild);
  }
  function answer(intent,spoken=false,automatic=false){
    if(!guest||guest.duet)return;
    if(composing||guest.portrait){cameraPose(intent);return}
    const focusButton=options.contains(document.activeElement);
    const fromText=typeof intent==='object';
    if(!spoken)mic.stop();
    clearTimeout(ending);clearTimeout(voiceTimer);
    if(intent==='options'||intent==='return'){
      more=intent==='options';
      if(!more&&['ask','musicTalk'].includes(chat.last))chat.last=null;
      drawOptions();focus(options.firstElementChild);
      return;
    }
    const question=fromText||automatic||navigator.connection?.saveData?null:
      playerLine(world().journey?.lead,guest,intent,chat.last);
    let {action,key}=fromText?chat.say(intent.words):chat.reply(intent);
    if(action==='five'&&!(guest.distance<.251))({action,key}=chat.reply('clap'));
    more=false;
    note('');
    if(action==='portrait'){preparePortrait(key,question);return}
    if(action==='play')playSong(guest.favorite);
    if(action==='dance'||action==='jam'){mic.stop();startDance(question,action==='jam');return}
    if(action==='join'){
      markFriend();
      note(book.saved?'Added to festival friends':'Friends for this visit · Storage unavailable');
      refreshFriends();
      capturePortrait();
    }
    if(action==='clap'){
      if(!radio.playing)playSong(chat.memory.song?guest.favorite:radio.index);
      surroundings.rally();
    }
    if(action==='photo')note('Tap the camera to keep this moment');
    if(action==='noise'||action==='redirect')note('Try music, an island tip, or “Let’s dance”');
    if(action==='bye'){
      mic.stop();
      say(key,.154,()=>close(),question);
      ending=setTimeout(()=>close(),5100);
      return;
    }
    const follow=action==='detail'?'ask':
      ['moves','kindred','bass','melody'].includes(action)&&!chat.invited?'invite':null;
    if(follow)say(key,.14,()=>{
      voiceTimer=setTimeout(()=>{
        if(!guest||chat.last!==action||typing||more||mic.listening||!$('micInfo').hidden||document.hidden)return;
        if(follow==='invite')chat.invited=true;
        answer(follow,spoken,true);
      },866);
    },question);
    else say(key,.159,undefined,question);
    drawOptions();
    if(focusButton)focus(options.firstElementChild);
  }

  function playedTogether(duet){
    return duet.beats-duet.first>=8||duet.moves>0;
  }
  function startDance(question,jam){
    const person=guest;
    if(!radio.playing)playSong(chat.memory.song?guest.favorite:radio.index);
    const duet=guest.duet=new Duet(radio,person,performance.now(),jam);
    const moves=duet.labels;
    guest.cooldown=null;
    dialog.dataset.duet=jam?'claps':'';
    options.hidden=$('say').hidden=$('answers').hidden=true;
    $('steps').hidden=false;
    say(jam?'jam':chat.memory.dances?'togetherAgain':'dance',.083,undefined,question);
    const group=$('danceChoices'),finish=$('endDance');
    const words=jam?'Finish rhythm':'Finish dance';
    finish.firstChild.textContent=words;
    finish.title=words+' (G)';
    group.setAttribute('aria-label',jam?'Clapping rhythms':'Dance moves');
    group.replaceChildren(...moves.map((move,i)=>option(i+1,String(i),move,jam?'hand':['wave','jump','hand'][i])),
      option(4,'lead','Take the lead','turn'));
    focus(group.firstElementChild);
    let mode='',music='';
    function dance(){
      if(!guest||guest.duet!==duet)return;
      const still=body.classList.contains('reduced');
      const pose=duet.sample(performance.now(),still);
      const label=(duet.leader?'You lead':person.name+' leads')+' · '+moves[duet.step];
      if(label!==mode){
        mode=label;
        $('leader').textContent=label;
        group.lastElementChild.querySelector('span').textContent=duet.leader?'Follow '+person.name:'Take the lead';
        moves.forEach((_,i)=>group.children[i].setAttribute('aria-pressed',String(duet.step===i)));
      }
      const source=radio.timing??radio;
      const now=source.playing+'-'+(radio.show?.current?.id??radio.index);
      if(music!==now){
        music=now;
        const track=radio.show?.current?.artist??stages[radio.index].track;
        $('duetSong').innerHTML=icon(source.playing?'pause':'play',16)+'<span></span>';
        $('duetSong').lastChild.textContent=track;
        $('duetSong').setAttribute('aria-label',(source.playing?'Pause ':'Play ')+track);
      }
      if(!still){
        const impulse=jam?1-pose.claps.player:1-(pose.beats%1);
        group.style.setProperty('--pulse',impulse.toFixed(2));
      }
      frame=requestAnimationFrame(dance);
    }
    dance();
  }
  function danceMove(index){
    const duet=guest?.duet;
    if(!duet)return;
    const was=duet.leader;
    if(index===3)duet.lead(was?null:duet.step);
    else duet.lead(index);
    if(duet.claps){
      const key=duet.leader?['backbeat','fourClaps','doubleClap'][duet.step]:'drumLead';
      if(!speech.mouth||speech.mouth.finished||speech.mouth.key!==key)say(key,.268);
    }else{
      if(duet.leader)chat.memory.step=duet.step;
      if(was!==duet.leader)say(was?'switch':'lead',.09);
      else if(!speech.mouth||speech.mouth.finished)say(['slow','quick','high'][index],.22);
    }
    world()?.refresh();
  }
  function endDance(){
    if(!guest?.duet)return;
    const {duet}=guest;
    guest.cooldown=duet.finish();
    guest.duet=null;
    cancelAnimationFrame(frame);
    delete dialog.dataset.duet;
    $('steps').hidden=true;
    options.hidden=$('say').hidden=false;
    answer(playedTogether(duet)?duet.claps?'drumFinish':'finish':'rest');
    focus(options.firstElementChild);
  }
  // Crop an actual frame from this meeting for the local friends list.
  // Nothing is uploaded or put in the player's photo album.
  function capturePortrait(){
    const person=guest,memory=chat.memory;
    saveDelay=setTimeout(async()=>{
      if(guest!==person||guest.duet)return;
      let image;
      try{
        const blob=await world().photo();
        if(!blob||!window.createImageBitmap)return;
        image=await createImageBitmap(blob);
        const square=document.createElement('canvas');
        square.width=square.height=112;
        const size=Math.min(image.width,image.height*.461);
        square.getContext('2d').drawImage(image,(image.width-size)*.5,
          Math.max(0,image.height*.307-size*.5),size,size,0,0,112,112);
        if(book.people.get(person.id)!==memory)return;
        memory.photo=square.toDataURL('image/webp',.84);
        book.save(memory);
      }catch{}finally{image?.close()}
    },326);
  }
  function drawFriends(){
    const list=$('friendList');
    list.replaceChildren();
    for(const contact of book.crew){
      const face=world()?.social.recall(contact.id);
      if(!face||!safeSeat(contact.seat))continue;
      const row=document.createElement('div');
      row.className='friend-row';
      const place=contact.seat.stage===-1?'Free Roam':stages[contact.seat.stage].name;
      const count=contact.dances;
      const memory=count?count+(count===1?' dance':' dances'):stages[face.favorite].track;
      row.innerHTML='<i>'+icon('person',24)+'</i><div><strong>'+face.name+'</strong><span>'+
        place+' · '+memory+'</span></div><button class="primary">Meet again</button>'+
        '<button class="remove">'+icon('close',16)+'</button>';
      if(typeof contact.photo==='string'&&/^data:image\/(webp|png);base64,[\w+/=]{80,88000}$/.test(contact.photo)){
        const img=new Image();img.alt='';img.src=contact.photo;
        row.firstChild.replaceChildren(img);
      }
      const meet=row.querySelector('.primary'),forget=row.querySelector('.remove');
      const floor=world().social.stage;
      if(floor>=0&&floor!==contact.seat.stage){
        const invite=document.createElement('button');
        invite.className='invite';
        invite.textContent='Invite here';
        invite.setAttribute('aria-label','Invite '+face.name+' to '+stages[floor].name);
        invite.onclick=()=>{
          const arrival=world().invite(contact.id);
          close(true);
          if(arrival)open(arrival);
          else toast('Move into the crowd to invite a friend');
        };
        const actions=document.createElement('div');
        actions.className='friend-actions';
        row.insertBefore(actions,meet);actions.append(meet,invite);
      }
      if(byVoice.has(face.voice)&&world().journey?.lead===byVoice.get(face.voice))meet.textContent='Switch & meet';
      meet.setAttribute('aria-label','Meet '+face.name+' again at '+place);
      meet.onclick=()=>{
        close(true);
        if(!world().canTalk){toast('Return to free exploration to meet your friend');return}
        if(!world().social.reunion(face.id,contact.seat)){
          toast('That meeting spot is blocked. Invite '+face.name+' from a stage.');return;
        }
        travel(contact.seat);
        open(face,contact.seat);
      };
      forget.setAttribute('aria-label','Remove '+face.name);
      forget.onclick=()=>{
        if(forget.classList.contains('confirm')){
          book.remove(face.id);refreshFriends();drawFriends();
          focus($('closeCrew'));return;
        }
        (row.querySelector('.friend-actions')??meet).hidden=true;
        forget.classList.add('confirm');
        forget.textContent='Remove friend?';
        setTimeout(()=>{if(row.isConnected)drawFriends()},3600);
      };
      list.append(row);
    }
    if(!list.children.length){
      const message=document.createElement('p');
      message.textContent='Talk to someone nearby. Share a story or a dance, then ask to be friends.';
      list.append(message);
    }
  }
  function openFriends(){
    if(!ready())return;
    startModal();crew.hidden=false;
    drawFriends();
    focus($('friendList').querySelector('.primary')||$('closeCrew'));
  }
  $('say').onsubmit=e=>{
    e.preventDefault();
    const text=words.value.trim();
    if(!text||!guest)return;
    words.value='';$('send').disabled=true;
    words.blur();
    answer({words:text});
  };
  function resize(){
    const v=window.visualViewport;
    const inset=typing&&v?Math.max(0,canvas.clientHeight-v.height-v.offsetTop):0;
    dialog.style.setProperty('--keyboard',inset+'px');
  }
  window.visualViewport?.addEventListener('resize',resize);
  words.oninput=()=>{$('send').disabled=!words.value.trim()};
  words.onfocus=()=>{
    mic.stop();
    typing=true;clearTimeout(voiceTimer);resize();
    if(guest){guest.listening=true;world()?.refresh()}
  };
  words.onblur=()=>{
    typing=false;resize();
    if(guest){guest.listening=!!speech.question||mic.listening;world()?.refresh()}
  };
  talk.onpointerenter=()=>{if(selected&&speech.enabled)speech.bank(selected.voice)};
  talk.onclick=()=>open(selected);
  friends.onclick=openFriends;
  $('closeCrew').onclick=()=>close();
  crew.onclick=e=>{if(e.target===crew)close()};
  $('leave').onclick=()=>close();
  $('moment').onclick=photo;
  $('voices').onclick=()=>{
    mic.stop();
    if(!radio.volume){unmute();speech.enabled=true}
    else if(speech.state==='silent')speech.enabled=true;
    else speech.enabled=!speech.enabled;
    storage.set('voices',speech.enabled);
    const key=speech.mouth?.key;
    speech.stop();voiceIcon();
    if(composing){cameraPose('smile');return}
    if(!speech.enabled)note('Voices off · Captions stay on');
    else if(!radio.volume)note('Volume is muted in Island Radio');
    else if(guest&&key){note('');say(key,.055)}
  };
  options.onclick=$('answers').onclick=e=>{
    const id=e.target.closest('button')?.dataset.reply;
    if(id)answer(id);
  };
  $('danceChoices').onclick=e=>{
    const id=e.target.closest('button')?.dataset.reply;
    if(id)danceMove(id==='lead'?3:Number(id));
  };
  $('endDance').onclick=endDance;
  $('duetSong').onclick=()=>{
    if(radio.show?.current)radio.show.toggle();
    else if(radio.playing)radio.pause();
    else playSong(radio.index);
  };

  function cycle(delta){
    const list=visible(guest?dialog:crew);
    const i=list.indexOf(document.activeElement);
    const button=list[i<0?0:(i+delta+list.length)%list.length];
    focus(button);
    button?.scrollIntoView({block:'nearest'});
  }
  function back(){
    if(mic.active()||!$('micInfo').hidden){mic.stop();note('')}
    else if(composing||guest?.portrait)cameraPose('return');
    else if(typing)words.blur();
    else if(more)answer('return');
    else if(guest?.duet)endDance();
    else close();
  }
  function key(e){
    const k=e.key.toLowerCase();
    if(!active()){
      if(!ready()||!['t','j'].includes(k))return false;
      if(!e.repeat)k==='t'?open(selected):openFriends();
      e.preventDefault();
      return true;
    }
    if(e.isComposing)return true;
    if(k==='escape'){e.preventDefault();if(!e.repeat)back();return true}
    if(k==='tab'){trap(e,guest?dialog:crew);return true}
    if(e.target===words||['enter',' '].includes(k)&&e.target.tagName==='BUTTON')return true;
    if(k.startsWith('arrow')){
      e.preventDefault();
      cycle(k==='arrowup'||k==='arrowleft'?-1:1);
    }else if(guest&&!e.repeat){
      e.preventDefault();
      if((composing||guest.portrait)&&k==='g')cameraPose(guest.portrait==='groove'?'smile':'groove');
      else if(k==='v'&&!guest.portrait)$('voices').click();
      else if(k==='p')photo();
      else if(k==='g')guest.duet?endDance():answer('dance');
      else if(k==='t'&&!guest.duet&&!composing&&!guest.portrait){
        mic.stop();
        if(more)answer('return');
        focus(words);
      }
      else if(/^[1-8]$/.test(k))(guest.duet?$('danceChoices'):options).children[Number(k)-1]?.click();
    }
    return true;
  }
  function pad(index){
    if(!active()){
      if(!ready()||index!==14&&index!==15)return false;
      index===15?open(selected):openFriends();
      return true;
    }
    if(index===1||index===9)back();
    else if(index===0&&document.activeElement.matches('button'))document.activeElement.click();
    else if(index>=12)cycle(index===12||index===14?-1:1);
    else if(guest&&index===5&&(composing||guest.portrait))cameraPose(guest.portrait==='groove'?'smile':'groove');
    else if(guest&&index===5)guest.duet?endDance():answer('dance');
    else if(index===11&&guest)photo();
    return true;
  }
  return {active,key,pad,tap,pick,update,reset:()=>close(true)};
}
