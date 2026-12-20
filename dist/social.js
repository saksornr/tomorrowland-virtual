import {stages} from './data.js';
import {icon} from './icons.js';
import {Conversation,Friends,safeSeat} from './conversation.js';
import {thread} from './cast.js';
import {Duet,moves} from './duet.js';
import {Speech} from './speech.js';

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
  style:['Love your outfit','heart'],mood:['How are you?','sun'],
  moves:['Nice moves!','dance'],clap:['Cheer together','hand'],
  five:['High five','hand'],
  home:['Where’s home?','pin'],joke:['Tell me a joke','chat'],photo:['Pose for a photo','camera'],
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
  const nearby=$('nearby'),talk=$('talk'),friends=$('friends'),dialog=$('conversation');
  const crew=$('crew'),options=$('choices'),words=$('words');
  const book=new Friends(storage);
  const known=new Set();
  let guest=null,chat=null,selected=null,more=false,restore,voiceTimer,noticeTimer,tapTimer,ending;
  let recording=null,frame=0,typing=false,saveDelay,listenTimer;
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const canDictate=!!(Recognition&&window.isSecureContext);
  let warmed=false;
  $('microphone').hidden=!canDictate;
  const active=()=>!!guest||!crew.hidden;
  const speech=new Speech({
    enabled:storage.get('voices')!==false,
    volume:()=>radio.volume,
    duck(on){radio.dialogue(on);surroundings.dialogue(on)},
    notify(state){
      dialog.dataset.voice=state;
      if(guest)world()?.refresh();
      if(state==='silent'&&guest)note('Captions on · Tap the speaker to retry audio');
    }
  });
  function voiceIcon(){
    const on=speech.enabled&&radio.volume>0;
    $('voices').setAttribute('aria-pressed',String(on));
    $('voices').innerHTML=icon(on?'volume':'mute');
    $('voices').title=on?'Mute guest voices (V)':'Hear guest voices (V)';
  }
  function note(message,ms=2950){
    clearTimeout(noticeTimer);
    $('socialNote').textContent=message;
    if(ms)noticeTimer=setTimeout(()=>$('socialNote').textContent='',ms);
  }
  function stopMic(){
    clearTimeout(listenTimer);
    if(guest)guest.listening=typing;
    $('micInfo').hidden=true;
    $('microphone').setAttribute('aria-pressed','false');
    if(recording){
      recording.onend=recording.onerror=recording.onresult=null;
      try{recording.abort()}catch{}
      recording=null;
    }
  }
  function ready(){
    return !active()&&!body.classList.contains('clean')&&
      !body.classList.contains('still')&&$('panel').hidden&&$('pop').hidden&&world()?.social?.enabled;
  }
  function refreshFriends(){
    known.clear();
    for(const friend of book.crew)known.add(friend.id);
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
    s.known=known;
    nearby.hidden=!s.enabled||active();
    const face=s.chosen;
    talk.hidden=!face;
    if(!face){selected=null;px=py=-1;return}
    const changed=selected?.id!==face.id;
    selected=face;
    if(changed){
      // Warm just one bank on entry while the player reads the cue.
      // Walking past a crowd must not download every voice in it.
      if(!warmed&&speech.enabled&&!navigator.connection?.saveData){
        warmed=true;
        speech.bank(face.voice);
      }
      const friend=book.people.get(face.id)?.friend;
      talk.querySelector('span').textContent='Talk to '+face.name;
      talk.querySelector('i').innerHTML=icon(friend?'friends':'chat',18);
      talk.classList.toggle('known',!!friend);
    }
    const x=Math.round(face.u*innerWidth),y=Math.round((face.v-face.r*1.43)*innerHeight)-19;
    if(changed||Math.abs(px-x)>5||Math.abs(py-y)>6){
      px=x;py=y;
      talk.style.setProperty('--sx',x+'px');
      talk.style.setProperty('--sy',y+'px');
    }
  }
  function pick(p){
    if(!ready()||document.pointerLockElement)return null;
    return world().social.pick(p.x/innerWidth,p.y/innerHeight);
  }
  function tap(p,type){
    const who=pick(p);
    if(!who)return;
    if(type!=='mouse'){open(who);return}
    // Leave the double click free for the existing mouse-look control.
    if(tapTimer){clearTimeout(tapTimer);tapTimer=0;return}
    tapTimer=setTimeout(()=>{
      tapTimer=0;
      if(ready()&&!document.pointerLockElement)open(who);
    },244);
  }
  function startModal(){
    before();
    restore=document.activeElement;
    if(document.pointerLockElement)document.exitPointerLock();
    body.classList.add('social');
    nearby.hidden=true;
    selected=null;
    for(const node of $('app').children){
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
    startModal();
    guest=view.talk(face,speech,seat);
    if(!guest){stopModal();toast('Move closer to a guest');return}
    chat=new Conversation(guest,book,!!seat);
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
    if(!radio.volume)note('Volume is muted in Island Radio');
    focus(options.firstElementChild);
  }
  function close(instant=false){
    clearTimeout(tapTimer);tapTimer=0;
    clearTimeout(voiceTimer);clearTimeout(ending);clearTimeout(saveDelay);
    if(!active())return;
    if(guest){
      if(chat.dancing)chat.reply('rest');
      stopMic();
      words.blur();words.value='';
      speech.stop();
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
    const suggested=more||chat.memory.upset?null:answers[chat.last];
    const replies=$('answers');
    replies.hidden=!suggested;
    if(suggested)replies.replaceChildren(...suggested.map(([key,label])=>{
      const b=document.createElement('button');
      b.dataset.reply=key;b.textContent=label;
      return b;
    }));
    options.replaceChildren(...list.map((action,i)=>{
      const [title,symbol]=action==='play'?['Play '+stages[guest.favorite].track,'play']:
        action==='more'&&chat.last==='story'?[thread(guest)[0],'chat']:
        action==='detail'&&chat.last==='more'?[thread(guest)[1],'chat']:choices[action];
      return option(i+1,action,title,symbol);
    }));
    options.classList.toggle('expanded',more);
  }
  function say(key,delay=.159,done){
    clearTimeout(voiceTimer);
    $('line').textContent=speech.say(guest,key,delay,done);
    world()?.refresh();
  }
  function playSong(index){
    if(!radio.playing||radio.index!==index){
      radio.play(index).catch(()=>note('Music unavailable · You can still dance'));
    }
  }
  function answer(intent){
    if(!guest||guest.duet)return;
    const focusButton=options.contains(document.activeElement);
    const fromText=typeof intent==='object';
    stopMic();clearTimeout(ending);clearTimeout(voiceTimer);
    if(intent==='options'||intent==='return'){
      more=intent==='options';
      if(!more&&['ask','musicTalk'].includes(chat.last))chat.last=null;
      drawOptions();focus(options.firstElementChild);
      return;
    }
    let {action,key}=fromText?chat.say(intent.words):chat.reply(intent);
    if(action==='five'&&!(guest.distance<.251))({action,key}=chat.reply('clap'));
    more=false;
    note('');
    if(action==='play')playSong(guest.favorite);
    if(action==='dance'){startDance();return}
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
      say(key,.154,()=>close());
      ending=setTimeout(()=>close(),5100);
      return;
    }
    const follow=action==='detail'?'ask':
      ['moves','kindred','bass','melody'].includes(action)&&!chat.invited?'invite':null;
    if(follow)say(key,.14,()=>{
      voiceTimer=setTimeout(()=>{
        if(!guest||chat.last!==action||typing||more||recording||!$('micInfo').hidden||document.hidden)return;
        if(follow==='invite')chat.invited=true;
        answer(follow);
      },866);
    });
    else say(key);
    drawOptions();
    if(focusButton)focus(options.firstElementChild);
  }

  function startDance(){
    const person=guest;
    if(!radio.playing)playSong(chat.memory.song?guest.favorite:radio.index);
    const duet=guest.duet=new Duet(radio,person);
    guest.cooldown=null;
    dialog.dataset.duet='';
    options.hidden=$('say').hidden=$('answers').hidden=true;
    $('steps').hidden=false;
    say(chat.memory.dances?'togetherAgain':'dance',.083);
    const group=$('danceChoices');
    group.replaceChildren(...moves.map((move,i)=>option(i+1,String(i),move,['wave','jump','hand'][i])),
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
      const now=radio.playing+'-'+radio.index;
      if(music!==now){
        music=now;
        $('duetSong').innerHTML=icon(radio.playing?'pause':'play',16)+stages[radio.index].track;
        $('duetSong').setAttribute('aria-label',(radio.playing?'Pause ':'Play ')+stages[radio.index].track);
      }
      if(!still){
        const impulse=1-(pose.beats%1);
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
    if(duet.leader)chat.memory.step=duet.step;
    if(was!==duet.leader)say(was?'switch':'lead',.09);
    else if(!speech.mouth||speech.mouth.finished)say(['slow','quick','high'][index],.22);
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
    answer(duet.moves>0||duet.beats-duet.first>=8?'finish':'rest');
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
      meet.setAttribute('aria-label','Meet '+face.name+' again at '+place);
      meet.onclick=()=>{
        close(true);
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
      message.textContent='Talk to someone in first person. Share a story or a dance, then ask to be friends.';
      list.append(message);
    }
  }
  function openFriends(){
    if(!ready())return;
    startModal();crew.hidden=false;
    drawFriends();
    focus($('friendList').querySelector('.primary')||$('closeCrew'));
  }
  function voiceInput(){
    stopMic();
    if(!guest||!canDictate)return;
    try{
      const rec=recording=new Recognition();
      rec.lang='en-US';
      rec.interimResults=false;
      rec.continuous=false;
      speech.stop();
      guest.listening=true;
      world()?.refresh();
      $('microphone').setAttribute('aria-pressed','true');
      note('Listening…',0);
      rec.onresult=e=>{
        if(rec!==recording)return;
        const said=e.results?.[0]?.[0]?.transcript;
        if(said?.trim()&&guest)answer({words:said});
      };
      rec.onerror=()=>{
        if(rec!==recording)return;
        stopMic();note('Voice input unavailable · Type a reply instead');
      };
      rec.onend=()=>{if(rec===recording){stopMic();note('')}};
      rec.start();
      listenTimer=setTimeout(()=>{stopMic();note('')},11500);
    }catch{stopMic();note('Type a reply instead')}
  }
  $('listen').onclick=voiceInput;
  $('microphone').onclick=()=>{
    clearTimeout(voiceTimer);
    if(recording||!$('micInfo').hidden){stopMic();note('');return}
    $('micInfo').hidden=false;
    focus($('listen'));
  };
  $('cancelMic').onclick=()=>{stopMic();focus(words)};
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
    const inset=typing&&v?Math.max(0,innerHeight-v.height-v.offsetTop):0;
    dialog.style.setProperty('--keyboard',inset+'px');
  }
  window.visualViewport?.addEventListener('resize',resize);
  words.oninput=()=>{$('send').disabled=!words.value.trim()};
  words.onfocus=()=>{
    typing=true;clearTimeout(voiceTimer);resize();
    if(guest){guest.listening=true;world()?.refresh()}
  };
  words.onblur=()=>{
    typing=false;resize();
    if(guest){guest.listening=!!recording;world()?.refresh()}
  };
  talk.onpointerenter=()=>{if(selected&&speech.enabled)speech.bank(selected.voice)};
  talk.onclick=()=>open(selected);
  friends.onclick=openFriends;
  $('closeCrew').onclick=()=>close();
  crew.onclick=e=>{if(e.target===crew)close()};
  $('leave').onclick=()=>close();
  $('moment').onclick=photo;
  $('voices').onclick=()=>{
    if(!radio.volume){unmute();speech.enabled=true}
    else if(speech.state==='silent')speech.enabled=true;
    else speech.enabled=!speech.enabled;
    storage.set('voices',speech.enabled);
    const key=speech.mouth?.key;
    speech.stop();voiceIcon();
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
    if(radio.playing)radio.pause();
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
    if(recording||!$('micInfo').hidden){stopMic();note('')}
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
      if(k==='v')$('voices').click();
      else if(k==='p')photo();
      else if(k==='g')guest.duet?endDance():answer('dance');
      else if(k==='t'&&!guest.duet){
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
    else if(guest&&index===5)guest.duet?endDance():answer('dance');
    else if(index===11&&guest)photo();
    return true;
  }
  return {active,key,pad,tap,pick,update,reset:()=>close(true)};
}
