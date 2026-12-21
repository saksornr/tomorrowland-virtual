import {cj} from './cj.js';
import {mali} from './mali.js';
import {gateStories} from './gate.js';
import {leads,byVoice} from './leads.js';

// Only explicit dialogue choices can play the protagonist's lines. These
// are the performed versions of the short button labels. Typed or dictated
// questions stay in the player's own words and never go to a TTS service.
const prompts={
  first:'Is this your first time here?',ask:'Your turn. Ask me something.',
  song:'What’s your favorite song here?',tip:'Where should I go next?',
  musicTalk:'What about the music?',style:'I love your outfit.',
  clap:'Let’s hear it!',five:'High five!',home:'Where’s home for you?',
  joke:'Tell me a joke.',photo:'Can I get a picture of you?',
  portrait:'Could you take my picture?',
  new:'It’s my first time.',back:'I’ve been here before.',
  bye:'See you around!',sorry:'I’m sorry. That was out of line.',
  okay:'I’m good, thanks!',wild:'I love it!',comfort:'It’s a little overwhelming.',
  solo:'Just me today.',together:'I’m here with my friends.',
  arrived:'I just got here.',awhile:'Been here all day.',no:'Maybe later.',
  yes:'Let’s do it!',play:'Let’s put it on.',bass:'Definitely the bass.',
  melody:'The melody, for me.',band:'Who else is in the band?'
};
const asCJ={
  jam:'Hey, show me a beat.',
  reminiscedre:'Wait, is that our first single?',reminiscetoni:'How do I look?',
  story:'So, what’s your story?',join:'Hey, let’s keep in touch.',
  dance:'Wanna dance?',band:'How’s the crew doing?',
  make:'How long did that take?',crystal:'Is that a blue crystal?',
  flower:'Tell me about your grandma.',story1mali:'You play piano?',
  more1mali:'Who won?',detail1mali:'What did you play?',
  story1dre:'How far back do you and Toni go?',more1dre:'You remember that first show?',
  detail1dre:'Where was I?',story1toni:'Still got those old photos?',
  more1toni:'What was on it?',detail1toni:'Was that my birthday present?'
};
const asMali={
  jam:'Can you teach me that rhythm?',
  story:'Tell me a little about you.',join:'Want to be friends?',
  dance:'Come dance with me!',mix:'Any tips for getting the best sound?',
  watch:'Where did you get that watch?',story1cj:'How was your first gig?',
  more1cj:'Who was on drums?',detail1cj:'What did Toni do?',
  story1dre:'How did you meet Toni?',more1dre:'What happened at that party?',
  detail1dre:'Where was CJ?',story1toni:'Do you keep old photographs?',
  more1toni:'What was on it?',detail1toni:'Did they know?'
};

// One pair for each of the crowd's 32 three-part stories, in cast order.
// A follow-up should sound like the player was listening to the last line.
const follow=[
  ['Then who’s cooking?','What’s your best dish?'],
  ['Can you play drums, too?','What’s your sister like?'],
  ['Why leave the camera at home?','What’s the best shot you ever got?'],
  ['Any luck surprising him?','Do you have a plan?'],
  ['Do you have a favorite?','Do you still play it?'],
  ['Even on your day off?','Got any swimming tips?'],
  ['What sounds do you use?','What else did you sample?'],
  ['How did that start?','Do you still play there?'],
  ['Is it messy work?','Do you paint by hand?'],
  ['Is it big enough for you?','What’s your favorite flower?'],
  ['Oh no! What’s the plan?','Is your bag still missing?'],
  ['What kind of ideas?','Could you really do that?'],
  ['What’s your best move?','Think I could learn it?'],
  ['Any strange requests?','What’s the dog’s name?'],
  ['Have you drawn anything yet?','What are you sketching next?'],
  ['Did you bring any?','What’s your favorite flavor?'],
  ['How was the ride?','Could you fix my bike?'],
  ['Why leave the suit at home?','Do you take requests?'],
  ['How’s it going so far?','Worth the trip?'],
  ['How’s that going?','What’s your favorite knot?'],
  ['What stands out to you?','How did you get started?'],
  ['Any surprises in the shop?','Which book was it?'],
  ['Did you get any sleep?','Still awake?'],
  ['Are you a loud coach?','Can they dance?'],
  ['How are you still awake?','Did you make the rolls?'],
  ['What’s your favorite effect?','What comes next?'],
  ['Where did you start singing?','How many of you are there?'],
  ['In a queue?','Do you still get lost?'],
  ['How did you save up?','Did you tell them you made it?'],
  ['Ever miss the waves?','Are you moving back?'],
  ['What’s your best trade so far?','What did you give them?'],
  ['Does your dad dance?','What’s his favorite record?']
];
function record(lead){
  const cjHere=lead===cj;
  const lines={...prompts,...(cjHere?asCJ:asMali)};
  follow.forEach(([more,detail],i)=>{
    lines['more'+i]=more;
    lines['detail'+i]=detail;
  });
  lines.moredre='What happened next?';
  lines.detaildre=cjHere?'We kept that take, right?':'Did he use it?';
  lines.moretoni='Did you get the shot?';
  lines.detailtoni='How did they react?';
  if(cjHere){
    lines.moremali='What went wrong?';
    lines.detailmali='How’d you fix it?';
  }else{
    lines.morecj='What did you record?';
    lines.detailcj='Did it work?';
  }
  if(lead.look){
    for(const key of ['make','crystal','flower','story1mali','more1mali','detail1mali'])lines[key]=asCJ[key];
    lines.moremali='What went wrong?';
    lines.detailmali='How did you fix it?';
    lines.dance={nara:'Ready to dance?',pim:'Would you dance with me?',kit:'Shall we dance?'}[lead.id];
  }
  for(const [id,[one,two]] of Object.entries(gateStories)){
    if(lead.id===id)continue;
    lines['more'+id]=one[0];lines['detail'+id]=one[1];
    lines['story1'+id]=leads.find(p=>p.id===id).origin;
    lines['more1'+id]=two[0];lines['detail1'+id]=two[1];
  }
  lines.company='Who are you here with?';
  return Object.fromEntries(Object.entries(lines).map(([k,v])=>['you.'+k,v]));
}
const voices=new Map(leads.map(p=>[p,record(p)]));
export const questions=lead=>voices.get(byVoice.get(lead?.voice));

export function playerLine(lead,guest,action,last){
  const lines=questions(lead);
  if(!lines||guest.voice===lead.voice)return null;
  let id=action==='band'&&byVoice.get(guest.voice)?.look?'company':action;
  if(action==='more'||action==='detail'){
    id+=byVoice.get(guest.voice)?.id??guest.voice+16*guest.story;
  }else if(['story1','more1','detail1','reminisce'].includes(action)){
    id+=byVoice.get(guest.voice)?.id;
  }else if(action==='okay'&&last==='wild')id='wild';
  else if(action==='dance'&&(last==='invite'||last==='encore'))id='yes';
  const key='you.'+id;
  return lines[key]?{key,text:lines[key],voice:lead.voice,name:lead.name}:null;
}
