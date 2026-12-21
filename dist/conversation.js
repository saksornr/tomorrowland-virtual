import {mali,maliStories} from './mali.js';
import {cj,dre,toni,crewStories} from './cj.js';
import {byVoice} from './leads.js';
import {thread,acceptSuggestion} from './cast.js';

// A small, offline dialogue system. Typed and dictated lines take the
// same paths as the controls. We only remember shared festival moments,
// never a player's words, audio or microphone settings.
const intents=[
  ['boundary',/\b(hate you|shut up|ugly|idiot|stupid|loser|kiss me|make out|sex|date me|hot body|asshole|fuck you)\b/],
  ['bye',/\b(bye|goodbye|see ya|see you (soon|later|around)|gotta go|farewell|leave me|stop talking|end (this |the )?(conversation|chat)|cya)\b|^(later|see you|i have to go|leave|exit|quit)$/],
  ['repeat',/\b(say (that|it) again|couldn t hear|didn t (hear|catch|get) (you|that|it)|what did you (just )?say|one more time please|repeat (that|it|yourself)|come again|pardon)\b|^(huh|what|repeat|sorry what)$/],
  ['sorry',/\b(sorry|my bad|apologi[sz]e|forgive me)\b/],
  ['laterOn',/\b(your plans|what (are you doing|will you do|do you do) (after|later|next)|where (are you|you) (headed|going)|what s next for you)\b|^(what are you doing|what are you up to|what s the plan)$/],
  ['visiting',/\b(i (m|am|come) from|i (live|grew up) in|i came (here )?from|we (re|are) from)\b/],
  ['home',/\b(where (are|r|do|did|you) .*?(from|live|grow up)|where you from|home town|hometown|home city|city|country|based|about (your )?home)\b/],
  ['location',/\b(where (am i|are we)|what is this place|what s this place)\b/],
  ['know',/\b(remember me|know me|met before|who am i|remember us|are we (still )?friends|remember (what|when|our|my)|what do you remember)\b/],
  ['photo',/\b(pict?ure|pic|photo|portrait|selfie|smile for|say cheese|camera|take a shot)\b/],
  ['joke',/\b(tell|hear|got|say|know|give)\b.*\b(jokes?|funny)\b|\bmake me laugh\b/],
  ['rest',/\b(don t|do not|stop|no|not|can t|cannot|hate) (want to |feel like |wanna |let s |like )?(dance|dancing)\b/],
  ['no',/\b(no thanks|no thank you|maybe later|not (today|right now)|don t (want to|wanna|play|like|invite)|do not (want|play|invite)|not interested|rather not|no way|no more|please don t)\b/],
  ['comfort',/\b(sad|tired|upset|lonely|overwhelmed|anxious|not (so |very |that )?(great|good|well|happy|okay|having fun)|bad day|terrible|rough day|feel(ing)? (bad|down)|nervous|unhappy|scared|awful|too (much|loud|crowded))\b/],
  ['okay',/\b((i m |i am |doing )?(pretty|really|very|so) (well|good|great|happy)|having (a blast|fun|a great time)|loving it)\b/],
  ['moves',/\b(nice|love|great|like|amazing|cool|good|sick|awesome|beautiful)\b.*\b(dancer|moves?|rhythm|groove|your danc(e|ing))\b|\bdance (so |really )?well\b/],
  ['dance',/\b(danc(e|ing)|boogie|groove|bust a move|rave together|two step|partner up|hit the floor|show me (a move|your moves)|move together|bust some moves)\b/],
  ['five',/\b(high (five|5)|highfive|up top|fist bump)\b/],
  ['story',/\b(your friends|you (here )?alone|who .*? with|who brought you|you here with|your crew|your family|your trip|for a living)\b/],
  ['together',/\b(with (my |a |some )?(friends|friend|mates|crew|family|sister|brother))\b/],
  ['solo',/\b(solo|by myself|on my own|alone|just me)\b/],
  ['join',/\b(add (me|you|each other)|be (a |my |your )?friend|become friends|befriend|friends|make a friend|friend request|join (my |your |the )?(crew|group)|stay together|wristbands?|keep in touch|stay in touch|hang out again|swap numbers)\b/],
  ['kind',/\b(like you|love you|you re (great|nice|kind|awesome|cool|fun|sweet)|glad (i|we) met)\b/],
  ['kindred',/^(same (here|for me)|me too|so do i|i do too|i love that too|me as well)\b/],
  ['clap',/\b(cheer|clap|hands up|make some noise|party|go wild|woo+h*|jump)\b/],
  ['style',/\b(look (so |really )?(nice|great|amazing|good|cool|beautiful|pretty)|outfit|hair|dress|style|shoes|shirt|clothes|cute|beautiful|gorgeous|pretty|hat|necklace|shades|bracelet)\b/],
  ['play',/\b(play|put on|turn on|listen to|turn it up|drop (it|the beat))\b(?!.*\b(play music for a living|work)\b)/],
  ['song',/\b(beat|songs?|music|listen|dj|tracks?|tune|sound|artist|band|set|radio|genre|favorite stage|favourite stage|what s playing)\b/],
  ['tip',/\b(recommend|tips?|advice|where (do i|can i|should|to)|what (should|can) (we|i) (do|see)|places?|spots?|islands?|stages?|wheel|visit|show me around|go next|directions|lost)\b/],
  ['new',/\b(my (very )?first (festival|time|trip|visit)|i (m|am) new here|i( ve| have)? never been here)\b/],
  ['back',/\b(i( ve| have)? been here before|my (second|third|fourth) time|i come (back )?every year|i was here last year)\b/],
  ['hello',/\b(my name|nice to meet|pleased to meet|good to meet|call me)\b/],
  ['name',/\b(name|called|who are you|who r u|introduce)\b/],
  ['mood',/\b(how (s |are |r |is |do |you |have |ya )|what s up|sup|wassup|feeling|having fun|you (okay|ok|alright|good)|enjoying|good time|enjoy the show)\b/],
  ['first',/\b(first (festival|time|trip)|been here|come here|every year|last year|before)\b/],
  ['more',/\b(more|go on|why|what happened|then what|what else|carry on|really|tell me about it)\b/],
  ['story',/\b(story|about you|yourself|you do|work|job|make a living|brought you|brings you|from|live|home|trip|travel|who did|come with|here with|came here|here alone|hobbies|hobby)\b/],
  ['ask',/\b(ask me|your turn|about me|know about me)\b/],
  ['thanks',/\b(thank|thanks|appreciate|cheers|thx)\b/],
  ['laugh',/\b(lol|haha+|funny|joking|kidding|joke)\b/],
  ['hello',/\b(hi|hello|hey|yo|morning|what up|good evening|hi there|howdy|greetings|can we (talk|chat)|talk to me|let s (talk|chat))\b/],
  ['no',/\b(no|nope|nah|not really|maybe later)\b/],
  ['okay',/\b(good|okay|ok|great|amazing|fantastic|awesome|happy|cool|excited|fine|love (it|this)|yes|yeah|yep|yup|sure|interesting|nice|wow|perfect)\b/]
];

const clean=text=>text.toLowerCase().slice(0,240).replace(/[^a-z0-9]+/g,' ').trim()
  .replace(/\bwhats\b/g,'what s').replace(/\bim\b/g,'i m').replace(/\bdont\b/g,'don t')
  .replace(/\bcant\b/g,'can t').replace(/\blets\b/g,'let s').replace(/\byoure\b/g,'you re');
export function interpret(text,last,misses=0,person){
  const line=clean(text);
  if(person&&(last==='story'||last==='more')){
    const part=Number(last==='more');
    if(line===clean(thread(person)[part]))return part?'detail':'more';
  }
  const matched=intents.find(([,test])=>test.test(line))?.[0];
  if(['boundary','sorry','bye','repeat','rest','no','comfort'].includes(matched)&&
    !(matched==='no'&&['ask','crew','when'].includes(last)))return matched;
  const resident=byVoice.get(person?.voice);
  if(resident===dre&&/\b(clap(?:ping)? (?:along|with|together)|(?:show|give|teach|play|drop|try|make|do|tap|keep|clap) (?:me )?(?:(?:that|the|a|some|your|our) )?(?:beat|rhythm|drums?|backbeat)|jam(?: together| with me)?|double clap)\b/.test(line)){
    return /\b(no|not|stop|don t|never|won t|can t)\b/.test(line)?'gentle':'jam';
  }
  // Separate asking the photographer for a portrait from asking her
  // to pose for the player's camera, even halfway through a story.
  if(resident===toni&&/\b(my (picture|photo|pic|portrait)|(?:shot|photo|picture|portrait|pic) of (?:me|myself)|photograph me|take (?:me )?(?:a )?portrait|portrait mode|pose for you|^portrait$)\b/.test(line))return 'portrait';
  if(resident&&resident!==mali){
    if(last==='partner'){
      if(resident===dre&&/\b(first (song|single|track)|familiar|recognize|bass|that s us|our song|yeah|yes)\b/.test(line))return 'reminisce';
      if(resident===toni&&/\b(how (do |did )?i look|look good|the shot|let me see|show me|did you get me)\b/.test(line))return 'reminisce';
    }
    const second=crewStories[resident.id][1];
    if((last==='story1'||last==='more1')&&
      (second[3].test(line)||matched==='more'||line===clean(second[Number(last==='more1')]))){
      return last==='story1'?'more1':'detail1';
    }
    if(['story','more'].includes(last)&&thread(person)[3].test(line))
      return last==='story'?'more':'detail';
    if(resident.look){
      if(/\b(job|work|where are you from|where do you live)\b/.test(line))return 'home';
      if(resident.second.test(line))return 'story1';
      if(resident.topic.test(line))return 'story';
      if(/\b(your friends|who are you (here )?with|your crew)\b/.test(line))return 'band';
    }else if(/\b(first gig|sidewalk|night bus|block party|roll of film|how (did you|you) (all |guys )?meet)\b/.test(line))return 'story1';
    if(resident===cj){
      if(/\b(curtis|cj|c j)\b/.test(line)&&/\b(name|who|mean|call|are you|stand for)\b/.test(line))return 'name';
      if(/\b(age|how old|birthday)\b/.test(line))return 'age';
      if(/\b(watch|timepiece)\b/.test(line))return 'watch';
      if(/\b(shoes|kicks|sneakers|trainers)\b/.test(line))return 'shoes';
      if(/\b(jeans|tank top|white tank|denim|haircut|fade)\b/.test(line))return 'style';
      if(/\b(sound check|soundcheck|sound engineer|best sound|where to stand|mixing|speakers?)\b/.test(line))return 'mix';
      if(/\b(sample|snare|wrench|garage|brother)\b/.test(line))return 'story';
    }
    if(/\b(your crew|your band|your friends|who are you with|toni|dre|cj|c j|bandmates?)\b/.test(line))return 'band';
    if(resident===dre&&/\b(drummer|drumstick|stick|drums)\b/.test(line))return 'story';
    if(resident===toni&&/\b(photographer|concert photo|photography)\b/.test(line))return 'story';
  }
  if(person?.voice===mali.voice){
    // The piano duet is a second thread. Listeners can follow it
    // without losing their place in the story of the broken clasp.
    if((last==='story1'||last==='more1')&&
       (maliStories[1][3].test(line)||/\b(who won|what happened|tell me more|then what|go on|really|which one)\b/.test(line))){
      return last==='story1'?'more1':'detail1';
    }
    if(/\b(piano|duet|instruments?|contest|hobbies|hobby)\b/.test(line)||
       /\byour sister\b/.test(line)&&!['story','more'].includes(last))return 'story1';
    if(/\b(how old|your age|birthday|age)\b/.test(line))return 'age';
    if(/\b(jasmine|name mean|named you|your grandma|your grandmother)\b/.test(line))return 'flower';
    if(/\b(crystals?|necklace|headpiece|headband|jewel(le)?ry|sparkles?|stones?|gems?|earrings?)\b/.test(line))return 'crystal';
    if(/\b(shoes|boots|feet)\b/.test(line))return 'shoes';
    if(/\b(stitch(ed)?|sew|handmade|how long|you make|you made|who made|designed|make it)\b/.test(line)&&
       (['style','crystal'].includes(last)||/\b(it|this|that|outfit|dress|skirt|clothes|clothing|top|costume)\b/.test(line)))return 'make';
  }
  if(last==='musicTalk'){
    if(/\b(bass|bassline|drop|beat|drums?|first one|first option)\b/.test(line))return 'bass';
    if(/\b(melod(y|ies)|tune|sing|singing|lyrics|chorus|second one|both)\b/.test(line))return 'melody';
  }
  if(person&&['story','more'].includes(last)&&
    (thread(person)[3].test(line)||/\b(what happened|what next|tell me more|tell me about (that|it)|really|go on|how (come|so)|why|then what)\b/.test(line))){
    return last==='story'?'more':'detail';
  }
  if(last==='ask'){
    if(matched==='back'||matched==='new'&&!/\bnot (my first|new)\b/.test(line))return matched;
    if(/\bnot (my first|new)\b/.test(line))return 'back';
    if(/\b(no|nope|nah|before|return|again|second|third|back|many|every|regular|last year)\b/.test(line))return 'back';
    if(/\b(yes|yeah|sure|yep|yup|first|new|never)\b/.test(line))return 'new';
  }
  const yes=/^(oh |well |yes |yeah |ok |okay )?(yes|sure|okay|ok|yeah|yep|yup|let s (hear it|do it|go|do this)|absolutely|please|go for it|sounds (good|great)|i m in|i (would|d) love to|definitely|of course|why not|count me in)( please| sure| i do| i would| i d love to| let s go)?$/.test(line);
  if(yes&&person&&(last==='soon'||last==='redirect'))return acceptSuggestion(person.voice,last);
  if(last==='song'&&yes)return 'play';
  if((last==='invite'||last==='encore')&&yes)return 'dance';
  if((last==='joke'||last==='different')&&/\b(another|one more|again)\b/.test(line))return 'different';
  if(last==='crew'){
    if(yes||/^(we are|yes with|yes i am)\b/.test(line))return 'together';
    if(/^(no|nope|nah|alone)\b/.test(line))return 'solo';
  }
  if(last==='when'){
    if(/\b(no|nope|nah|minutes|arrived|not (very )?long|just got)\b/.test(line))return 'arrived';
    if(/\b(yes|yeah|long|hours|while|all day)\b/.test(line))return 'awhile';
  }
  return matched??(misses?'redirect':'noise');
}

// Remember choices, never transcripts. Refer to a different shared
// moment each time there's enough history to do so.
function memories(r,person){
  return [person.voice===dre.voice&&r.jammed?'rememberBeat':null,(['rememberSway','rememberBounce','rememberHigh'])[r.step],
    r.preference==='bass'?'rememberBass':r.preference==='melody'?'rememberMelody':null,
    r.answer==='new'?'rememberFirst':r.answer==='back'?'rememberBack':null,
    r.company==='solo'?'rememberSolo':r.company==='together'?'rememberCrew':null].filter(Boolean);
}

// Only bounded scene data can reach the camera through a saved reunion.
export function safeSeat(seat){
  if(!seat||!seat.place)return false;
  const {stage,x,z,island,yaw,place:p}=seat;
  if(![x,z,yaw,p.x,p.y,p.z,p.route].every(Number.isFinite)||
    !Number.isInteger(stage)||stage< -1||stage>4||Math.abs(yaw)>1e5||
    Math.abs(p.x)>24||Math.abs(p.z)>20||p.y<0||p.y>6||Math.abs(p.route)>1e8)return false;
  if(stage===-1)return [0,3,4].includes(island)&&Math.hypot(p.x-x,p.z-z)<.83;
  if(stage===0)return x>=-3.84&&x<=2.54&&z>=2.47&&z<=12.84;
  return Math.abs(x)<=1.55&&z>=2.11&&z<=3.85;
}

export class Friends{
  constructor(storage){
    this.storage=storage;
    this.people=new Map();
    const data=storage.get('friends');
    if(Array.isArray(data))for(const record of data.slice(0,200).reverse()){
      if(!record||!Number.isSafeInteger(record.id)||record.id<0||!safeSeat(record.seat))continue;
      if(!Number.isSafeInteger(record.dances)||record.dances<0)continue;
      this.people.set(record.id,record);
    }
    this.saved=true;
  }
  meet(person){
    const last=this.people.get(person.id);
    const record=last??{id:person.id,dances:0,story:0,friend:false};
    if(!last||!person.invited)record.seat=person.seat;
    return {record,returning:!!last};
  }
  save(record){
    if(record){
      this.people.delete(record.id);
      this.people.set(record.id,record);
    }
    const store=[...this.people.values()].reverse();
    let visitors=0;
    for(const p of store)if(!p.friend&&++visitors>32)this.people.delete(p.id);
    const selected=store.filter(p=>this.people.has(p.id));
    this.saved=this.storage.set('friends',selected);
    if(!this.saved)this.saved=this.storage.set('friends',selected.map(({photo,...p})=>p));
  }
  get crew(){return [...this.people.values()].reverse().filter(p=>p.friend)}
  remove(id){
    this.people.delete(id);
    this.save();
  }
}

// Sharing a specific moment earns trust. Repeating greetings or asking
// again immediately doesn't. An apology can repair a hurtful exchange.
export class Conversation{
  constructor(person,book,reunion=false,lead=null){
    this.person=person;
    this.book=book;
    const {record,returning}=book.meet(person);
    this.memory=record;
    this.missed=0;
    this.returning=returning;
    const history=memories(record,person);
    record.visits=(Number.isSafeInteger(record.visits)?record.visits:0)+1;
    const bandmate=lead===cj&&(person.voice===dre.voice||person.voice===toni.voice);
    this.bandmate=bandmate;
    this.greeting=record.upset?'boundary':
      reunion&&history.length?history[(record.visits-2)%history.length]:
      reunion?'meet':record.friend?(record.dances?'encore':'friend'):
      returning?(record.shared?'welcome':'again'):bandmate?'partner':'hello'+person.variant;
    this.lastKey=this.greeting;
    this.last=returning||bandmate||byVoice.get(person.voice)?.look?this.greeting:['mood','mood','wild',null,'crew','mood','wild','when']
      [(person.voice+person.variant*3)%8];
    this.book.save(record);
  }
  get friend(){return this.memory.friend}
  get next(){
    const r=this.memory;
    if(r.upset)return 'sorry';
    const resident=byVoice.get(this.person.voice);
    if(resident){
      if(resident===dre&&!this.bandmate&&this.last==='wild')return 'jam';
      if(this.last==='story1')return 'more1';
      if(this.last==='more1')return 'detail1';
      if(this.last==='detail1')return 'musicTalk';
      if(this.last==='band')return 'story1';
      if(resident===cj&&this.last==='style')return 'watch';
      if(resident===cj&&this.last==='watch')return 'mix';
      if(resident!==mali&&['detail','play','partner','mix','reminisce'].includes(this.last))return 'band';
    }
    if(resident===mali){
      if(this.last==='play')return 'story1';
      if(this.last==='style')return 'make';
      if(this.last==='make')return 'crystal';
      if(this.last==='crystal'||this.last==='name')return 'flower';
    }
    if(this.last==='ask')return 'new';
    if(this.last==='musicTalk')return 'bass';
    if(this.last==='song')return 'play';
    if(this.last==='first'||this.last==='detail')return 'ask';
    if(this.last==='story')return 'more';
    if(this.last==='more')return 'detail';
    if(!r.story)return 'story';
    if(r.story===1)return 'more';
    if(r.story===2)return 'detail';
    if(!r.song)return 'song';
    if(!r.answer||!r.preference)return 'ask';
    return this.last==='tip'?'first':this.last==='checkIn'?'home':'tip';
  }
  reply(intent){
    const r=this.memory;
    if(intent==='repeat')return {action:'repeat',key:this.lastKey};
    let action=intent;
    if(action==='know')action=r.friend?'know':this.returning?'familiar':'name';
    if(r.upset&&!['bye','sorry','comfort','thanks'].includes(action))action='boundary';
    if(action==='ask'&&r.answer)action=r.preference?'checkIn':'musicTalk';
    if(action==='more'&&this.last==='more')action='detail';
    if(action==='more'&&this.last==='detail')action='storyEnd';
    if(action==='more'&&!r.story)action='story';
    if(action==='join')action=r.friend?'friend':r.shared?'join':'soon';
    if(action==='rest'&&!this.dancing)action='gentle';
    if(action==='joke'&&(this.last==='joke'||this.last==='different'))action='different';
    if(action==='boundary')r.upset=true;
    if(action==='sorry')r.upset=false;
    if(action==='join')r.friend=true;
    if(action==='new'||action==='back')r.answer=action;
    if(action==='solo'||action==='together')r.company=action;
    if(action==='bass'||action==='melody')r.preference=action;
    if(action==='story')r.story=Math.max(r.story,1);
    if(action==='more')r.story=Math.max(r.story,2);
    if(action==='detail')r.story=3;
    if(action==='song'||action==='play')r.song=true;
    if(action==='drumFinish'&&this.person.voice===dre.voice)r.jammed=true;
    if(action==='dance')this.dancing=true;
    if(action==='finish'||action==='rest'){
      if(this.dancing)r.dances++;
      this.dancing=false;
    }
    if(['story','more','detail','story1','more1','detail1','style','crystal','flower','make','shoes','watch','mix','band','reminisce','song','play','first','clap','five','moves','new','back','home','solo',
        'bass','melody','visiting','kindred','laterOn',
        'together','arrived','awhile','okay','kind','photo','portrait','comfort','joke','mood','tip',
        'finish','rest','laugh','drumFinish','caughtSmile','caughtDance'].includes(action))r.shared=true;
    this.missed=action==='noise'||action==='redirect'?this.missed+1:0;
    this.last=action;
    this.book.save(r);
    const key=action==='story'||action==='more'||action==='detail'?action+this.person.story:
      action==='song'?action+this.person.favorite:
      action==='name'?'name'+this.person.variant:
      action==='know'?memories(r,this.person).find(k=>k!==this.greeting)??'know':
      action==='bye'?(r.friend?'later':'part'):action;
    // The same events happened when you play as CJ. His friends speak
    // directly to him and remember his part in their shared stories.
    const crewKey=this.bandmate?({
      band:'partnerBand',more0:this.person.voice===dre.voice?'partnerMore':null,
      detail0:this.person.voice===dre.voice?'partnerDetail':null,
      more1:this.person.voice===toni.voice?'partnerFilm':null,detail1:'partnerEnd'
    })[key]:null;
    this.lastKey=crewKey??key;
    return {action,key:this.lastKey};
  }
  say(text){return this.reply(interpret(text,this.last,this.missed,this.person))}
}
