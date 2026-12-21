import {questions} from './player-lines.js';
import {mali,maliLines,maliStories} from './mali.js';

import {cj,dre,toni,cjLines,crewLines,crewStories} from './cj.js';
import {byVoice,residents} from './leads.js';

// The same lines drive the captions and the recording session in
// tools/voices. Each guest keeps a name, story, taste and history.
const names=[
  'Leo Mason Tyler Javier Cole Jonah Miles Cam',
  'Dylan Theo Eli Charlie Jack Will Owen Fred',
  'Isaac Brandon Ben Noah Nico Anthony Luis Remy',
  'Arlo Finley Harry Jordan Jamie Alex Arthur Sam',
  'Julian Max Andre Micah Jay Caleb Omar Ethan',
  'Felix Ellis Dean Reece James Oscar Elliot Tom',
  'Kai Marcus Luca Roman Robin Nate Seth Aaron',
  'Finn Kian Chase Rory Amir Logan Cody Jesse',
  'Maya Eva Olivia Tess June Jules Clara Zoe',
  'Ruby Nina Amy Bea Lizzie Ellie Tilly Lucy',
  'Ava Aria Naomi Sasha Hana Lena Brooke Kay',
  'Iris Daisy Lou Mia Alice Sophie Millie Emma',
  'Cleo Rose Skye Tia Jo Camila Izzy Sienna',
  'Jade Nia Kira Stella Amara Hazel Ada Lia',
  'Lily Freya Lara Chloe Gemma Poppy Dani Kate',
  'Riley Nora Grace Eden April Alicia Samira Lex',
  ...residents.map(p=>p.name)
].map(group=>group.split(' '));

const introductions=[
  'Oh, hey! I’m @. How’s it going?',
  'Hey! I’m @. You having a good time?',
  'Hi, I’m @. Pretty wild out here, right?',
  'Hey there. @, nice to meet you!',
  'Oh, hi! I’m @. You here with friends?',
  'Hey, you alright? I’m @.',
  'Hey, I’m @. Bit crowded, isn’t it?',
  'Hi! I’m @. Have you been here long?'
];

const stories=[
  ['I cook in a tiny noodle shop. First weekend off in months!',
   'My boss is actually here. If you see someone in a chef hat, hide me.'],
  ['I came over on the train with my sister. She’s a brilliant drummer.',
   'She taught me to count in fours. Still can’t do it while I dance.'],
  ['I take pictures at gigs. Left the camera at home this time.',
   'I miss half the show looking through that thing. Today I get to be in it.'],
  ['I’m here for my best mate’s birthday. He still thinks I’m at work.',
   'We’ve got twelve people in on the surprise. Nobody can find him!'],
  ['I fix up old keyboards. I know, sounds a bit nerdy.',
   'My favorite one survived a flood. Two of the keys sound like seagulls.'],
  ['I teach swimming. Spent half the ferry ride counting life jackets.',
   'Force of habit. I did manage to fall asleep on the way here, though.'],
  ['I make little beats on my phone on the way to work.',
   'That ferry horn? Already sampled it. It’s gonna be a bass line.'],
  ['I met my whole crew playing records in a basement.',
   'Six people, two speakers, and a neighbor who loved disco.'],
  ['I paint signs for a living. The lettering here is gorgeous.',
   'I’ve got gold paint all over my bag. It gets on everything.'],
  ['I’m a florist. I came to see that enormous flower at Bloom.',
   'Can you imagine watering it? I’d have to bring a fire engine.'],
  ['I flew in for this! My luggage went somewhere else.',
   'My friend loaned me an outfit. Think I like it better than mine.'],
  ['I do costumes for a little theatre. This place is giving me ideas.',
   'All those lights sewn into a jacket. Imagine that on stage!'],
  ['I used to teach dance. Now I just come out to mess around.',
   'My little cousin taught me my best move. Don’t tell my students.'],
  ['I run a late night radio show. It’s mostly just me and the truckers.',
   'One guy calls every week to dedicate a song to his dog. I love it.'],
  ['I’m studying architecture. I keep staring at all the towers.',
   'I tried to sketch the main stage. Ran out of paper halfway up.'],
  ['I make ice cream. Came here with the entire night shift.',
   'We made a mango flavor for the trip. It melted on the bus.'],
  ['I build bikes. Rode part of the way here, actually.',
   'I had to stop twice to get the glitter out of the chain.'],
  ['I play bass in a wedding band. I almost wore the suit today.',
   'We get asked for the same three songs every night. This is heaven.'],
  ['My friends dared me to come to a festival on my own.',
   'Honestly? I was nervous on the boat. Glad you came over.'],
  ['I’m learning to sail. I’ve been watching those boats all day.',
   'I can tie about eight knots now. Still rubbish at parking.'],
  ['I came for the sound system. I wire up little clubs back home.',
   'When that bass hits, you can feel the air move. That’s my favorite part.'],
  ['I help run this tiny bookshop. Very different noise levels.',
   'We hid two tickets inside a travel guide once. A couple won them!'],
  ['I’m a nurse. We just finished a run of night shifts.',
   'I told myself I’d get some sleep on the ferry. Then the music came on.'],
  ['I coach a football team. My voice’ll be gone by Monday.',
   'The kids think I’m ancient. Wait till they see me dance.'],
  ['I work in a bakery. I’ve been up since four, somehow.',
   'The secret? Two coffees on the boat and a really big cinnamon roll.'],
  ['I do lights for small gigs. This rig is a bit of a dream.',
   'I love that moment when the whole crowd turns gold together.'],
  ['I sing harmonies in a band with my sisters.',
   'We used to practice in the laundry room. Great acoustics, awful smell.'],
  ['I’m here with my flatmates. We all met in a queue last year.',
   'It was the wrong queue, too. We spent an hour waiting for a bus.'],
  ['I’ve been saving up for this trip since my birthday.',
   'I kept a jar by the door. Even my neighbors started putting change in.'],
  ['I used to live by the sea. I miss hearing it through my window.',
   'That’s why I love it here. Waves in one ear, music in the other.'],
  ['I design jewellery. I’ve been trading bracelets all day.',
   'Someone made me one with a tiny little boat on it. Cutest thing ever.'],
  ['I traveled here with my dad, actually. He got me into house music.',
   'He’s got better moves than I do. Please don’t tell him I said that.']
];

// Follow the thread of the actual story. The small prompts are also
// available as free-form topics after a guest has told you about them.
const threads=[
  ['Who’s cooking?', 'Your best dish?', 'Garlic noodles, extra crispy. Always put a little lime on top.', /noodle|chef|cook|dish|boss|recipe/],
  ['Can you drum?', 'What’s she like?', 'Loud. Even at breakfast she’s tapping on the table with two spoons.', /sister|drum|count|spoon/],
  ['Why leave it?', 'Your best shot?', 'My mum at her first gig. She’s got both hands in the air and the biggest smile.', /shot|camera|photo|picture|gig/],
  ['Any luck?', 'Have a plan?', 'His phone’s dead. We’re meeting by the wheel when the lights come on.', /birthday|surprise|plan|find him/],
  ['Your favorite?', 'Still play it?', 'Every day. Even the cat knows when the chorus is coming.', /keyboard|key |cat|seagull|flood/],
  ['On a day off?', 'Any swim tips?', 'Slow down, breathe out underwater. Took me years to get that bit right.', /swim|ferry|jacket|lesson/],
  ['What sounds?', 'What else?', 'The ticket machine! It does this little double beep. Perfect for the offbeat.', /phone|horn|sample|bass line|beep/],
  ['How’d it start?', 'Still play there?', 'Once a month. The neighbor comes downstairs and picks the last record.', /basement|neighbor|neighbour|disco|record/],
  ['Messy work?', 'Paint by hand?', 'Yeah, all by hand. I hold my breath to get the thin lines straight.', /sign|paint|letter|messy|brush/],
  ['Big enough?', 'Favorite flower?', 'Sunflowers. You bring one home and the whole kitchen looks different.', /florist|flower|water it|kitchen/],
  ['What’s the plan?', 'Still missing?', 'They found it! Apparently my suitcase went to Rome without me.', /suitcase|luggage|lost bag|flight/],
  ['What ideas?', 'Could you do it?', 'With enough batteries, yeah. Might need someone to carry them, though.', /theat|costume|jacket|batter/],
  ['Best move?', 'Can I learn?', 'Go loose in the knees, let your shoulders follow. That’s half of it.', /student|lesson|teach|cousin|learn/],
  ['Odd requests?', 'What’s his name?', 'Biscuit. He sends me photos of him asleep on the passenger seat.', /truck|dog|caller|request|his name/],
  ['Drawn anything?', 'Your next sketch?', 'That bridge by the water. If I can find a spot to sit down.', /architect|sketch|drawing|tower|paper/],
  ['Brought any?', 'Favorite flavor?', 'Pistachio with a pinch of sea salt. Don’t tell the mango people.', /cream|flavo|mango|melt/],
  ['How was the ride?', 'Fix my bike?', 'Sure! Just promise me you won’t put glitter anywhere near it.', /bike|ride|glitter|chain/],
  ['Why leave it?', 'Take requests?', 'For you? Sure. Give me a minute to get my bass out of the van.', /bass|wedding|suit|request/],
  ['How’s it going?', 'Worth the trip?', 'Already worth it. I’ve got someone to save me a spot now, haven’t I?', /dare|nervous|worth|boat|on your own/],
  ['How’s that going?', 'Favorite knot?', 'The bowline. My dad made me practice it with my eyes closed.', /sail|boat|knot|parking/],
  ['What stands out?', 'How’d you start?', 'I used to carry cables for my uncle. He let me mix the last song.', /system|bass|wire|club|cable/],
  ['Any surprises?', 'Which book?', 'A guide to the islands. The map folded out bigger than the table!', /book|travel guide|ticket|couple/],
  ['Get any sleep?', 'Still awake?', 'Just about! I’ve got tomorrow off, though. I’m turning my phone off too.', /nurs|shift|sleep|awake/],
  ['A loud coach?', 'Can they dance?', 'Oh, way better than me. You should see them when we score.', /coach|football|kid|team/],
  ['How are you up?', 'You made those?', 'My little brother did. He’s the one with the secret recipe.', /bak|coffee|cinnamon|roll|recipe/],
  ['Favorite effect?', 'What comes next?', 'Watch the lights on the left. They always move a second before the drop.', /light|gold|rig|effect|drop/],
  ['Where’d you start?', 'How many of you?', 'Three. I’m the youngest, which apparently means I carry all the bags.', /sister|harmon|laundry|sing/],
  ['In a queue?', 'Still get lost?', 'We picked a meeting spot this year. Then we picked three different trees.', /flatmate|queue|wrong|bus|lost/],
  ['How’d you save?', 'Tell them yet?', 'I promised them a picture from the very top of the wheel.', /jar|change|sav|neighbor|neighbour/],
  ['Miss the waves?', 'Moving back?', 'Maybe someday. For now I’ve got a recording of the tide on my phone.', /sea|tide|window|moving back|wave/],
  ['Best trade?', 'What did you give?', 'A little silver star. I made it on the train this morning.', /jewel|boat|bracelet|trade|give/],
  ['Does he dance?', 'Favorite record?', 'He played this old piano track every Sunday. Still makes me think of home.', /dad|father|house|record/]
];
export function thread(person){
  const {voice,story}=person;
  if(voice===mali.voice)return maliStories[story];
  const resident=byVoice.get(voice);
  return resident?crewStories[resident.id][story]:threads[voice+16*story];
}

const tracks=[
  ['Golden Hour. That melody gets stuck in my head for days.',
   'Golden Hour, easily. I get goosebumps when the melody comes in.',
   'Golden Hour! You have to hear it with your eyes closed.'],
  ['Understory. I love all those little drums behind the beat.',
   'Understory, at the Grove. I could listen to that one all night.',
   'Understory. It feels like walking through the trees.'],
  ['Blue Current. I heard it on the ferry and fell in love.',
   'Blue Current! That one sounds like the ocean to me.',
   'Blue Current, at Tidal. You can really lose yourself in it.'],
  ['Petal Pop. I mean, how do you stand still to that?',
   'Petal Pop, over at Bloom. I’m a sucker for disco.',
   'Petal Pop! My friends and I have a whole routine for that one.'],
  ['Ultraviolet. Wait for that long build. It’s so worth it.',
   'Ultraviolet, for sure. Trance was my first love.',
   'Ultraviolet. It takes me right back to my first festival.']
];

const home=[
  'I’m from Chicago. Grew up listening to house on the radio.',
  'I’m from Leeds. Bit warmer here than back home!',
  'I came down from Seattle. I packed for rain out of pure habit.',
  'I’m from Brighton. Love being anywhere near the sea.',
  'I’m from Atlanta. Most of my family’s still there.',
  'I live just outside London. First time I’ve been this far from home.',
  'I’m from Oakland, across the bay from San Francisco.',
  'I live up in Toronto. It was quite a trip getting here.',
  'I’m from Portland. I’m still getting used to the time difference.',
  'I’m from Bristol. We’ve got a great music scene back home.',
  'I live in Brooklyn. I used to be in Boston, though.',
  'I’m from Manchester. Music’s a pretty big deal where I grew up.',
  'I grew up in a little beach town near San Diego.',
  'I’m from Vancouver. Right between the mountains and the ocean.',
  'I’m from Edinburgh. It’s festival season every summer back home.',
  'I came over from Melbourne. I’ve got family out this way.'
];

const lines={
  rememberSolo:[
    'You came here on your own, right? I’m so glad we met.',
    'I remember you came solo. Well, you’ve got a friend here now.',
    'You said you came on your own. Come stand with me!',
    'I remember! You came solo, and look at us now.'
  ],
  rememberCrew:[
    'You said you came with friends. Bring them next time!',
    'Of course I remember. You had a whole crew out here!',
    'Hey! You came with your friends, didn’t you?',
    'You were out here with friends. I remember that!'
  ],
  rememberFirst:[
    'It’s your first time here, right? I’m glad we got to share it.',
    'Hey, first timer! I’m glad you found your way back to me.',
    'You said it was your first festival here. Pretty special, isn’t it?',
    'You’re new here, I remember. Starting to feel at home?'
  ],
  rememberBack:[
    'I remember, you’ve been here before. You could show me around!',
    'Oh, you know this place already. I remember you telling me.',
    'You and this festival go way back! Of course I remember.',
    'How could I forget? You’re the one who’s been here before!'
  ],
  rememberSway:[
    'That slow sway we did last time? I’ve been doing it all day.',
    'There’s my dance partner. Shall we do that sway again?',
    'I remember that little side to side move you taught me!',
    'Hey, remember that sway we did? I still think you did it better.'
  ],
  rememberBounce:[
    'Of course! My knees still hurt from all that bouncing.',
    'That bounce you taught me last time? I think I’ve got it now.',
    'You had me bouncing all over the place last time!',
    'You’re the one with the bounce! Give me a second to warm up.'
  ],
  rememberHigh:[
    'Hey, hands up! Just like we did last time, remember?',
    'You had me dancing with my hands in the air. I loved that!',
    'My shoulders still ache from that hands up move you showed me.',
    'Hands all the way up! I remember our dance.'
  ],
  checkIn:[
    'How are you feeling now? You doing alright?',
    'How are you holding up? Still having fun?',
    'Hey, how about you? How’s it going so far?',
    'You doing okay with the crowd?'
  ],
  visiting:[
    'Oh, nice! I love hearing where everyone traveled from.',
    'Really? I don’t think I’ve met anyone else from there yet.',
    'That’s cool. We really did come from all over the place.',
    'I love that. All these people ending up on the same island.'
  ],
  togetherAgain:[
    'Absolutely, let’s do another one. Follow my lead!',
    'One more? Go on, then. I’m ready!',
    'Yeah, again! I’ll try to keep up this time.',
    'Another dance? Oh, I’m so in!'
  ],
  storyEnd:[
    'That’s the whole story! Now you know my secret.',
    'I think that’s about it. I could tell you about home, though.',
    'Well, that’s me. We could catch a song together.',
    'That’s about all there is. Your turn!'
  ],
  musicTalk:[
    'So what’s your thing? A big drop, or a tune you can sing along to?',
    'Do you go for the bass, or is it the melody that gets you?',
    'Quick question. Are you here for the drop or the melody?',
    'So, bass or melody? What gets you moving?'
  ],
  bass:[
    'I know that feeling. When the ground starts shaking under your feet.',
    'Oh, that moment when the bass comes back in! Nothing like it.',
    'I had a feeling you’d say that. You can feel it in your chest!',
    'Right? The bass hits, and suddenly you’ve got to move.'
  ],
  melody:[
    'You’ll have to sing with me when the chorus comes back!',
    'Yeah, a good melody gets me every time.',
    'You know when everyone sings the same line? That’s the best bit.',
    'I get it. I’m still humming the first tune I heard today.'
  ],
  rememberBass:[
    'You’re here for the bass! I remember. This bit’s for you.',
    'I remember what you told me about the bass. Feel that?',
    'Hey, I remember! You’re all about that drop.',
    'You’re my friend who loves a good bass line!'
  ],
  rememberMelody:[
    'You’re the one who loves the melody, right? Come sing with me.',
    'The melody, that’s what you came for. I remember!',
    'My friend with the ear for a good tune! Hey!',
    'You said it’s all about the melody. I remember that.'
  ],
  kindred:[
    'Oh, you’re into that too? We’ll get along just fine.',
    'Really? Oh, I love that. We’ve got that in common.',
    'Hey, me too! Good thing we got talking.',
    'There we go. I knew we had something in common!'
  ],
  laterOn:[
    'I’m going to see the lights, then I’ll probably head back for one more dance.',
    'After this? A walk by the water. It’s lovely down there.',
    'I’m hoping to catch one more set before my feet give up.',
    'I promised myself a ride on the wheel before I go home.'
  ],
  gentle:[
    'That’s fine. Stay here a minute and catch your breath.',
    'Of course. We can just listen for a bit.',
    'All good. No dancing required, I promise.',
    'No worries. I like just watching everyone sometimes.'
  ],
  different:[
    'Oh, you want another one? You’ll have to give me a minute!',
    'I’m all out! Your turn to make me laugh.',
    'I only know one good joke, and that wasn’t it.',
    'That was my best one, I’m afraid!'
  ],
  solo:[
    'Well, now we’ve got each other! Come hang out.',
    'You’re welcome to hang out with me for a bit.',
    'I love coming solo. You meet people you’d never have talked to.',
    'Oh, nice. No arguing about which stage to go to!'
  ],
  together:[
    'Oh, nice! Tell them to come dance with us.',
    'I love that. Have you managed to keep everyone together?',
    'That’s the way to do it. More people to dance with!',
    'Brilliant. Bring them over if you like!'
  ],
  arrived:[
    'Oh, welcome! You’ve got so much to explore.',
    'Straight off the boat, then? You’re right on time!',
    'Just in time for the good bit. Stick around.',
    'You picked a great moment to get here.'
  ],
  awhile:[
    'You’ve probably seen more than I have, then!',
    'How are your feet holding up? Mine are done.',
    'You’ll know all the good spots by now!',
    'The time just disappears here, doesn’t it?'
  ],
  hello:[
    'Hey! It’s really nice to meet you.',
    'Nice to meet you, too! I love meeting people out here.',
    'Hey, good to meet you. Come hang out!',
    'Lovely to meet you. What are you into?'
  ],
  joke:[
    'Why did the DJ bring a ladder? To get to the next level. Sorry.',
    'I tried to catch a wave earlier. Turns out it was somebody saying hello.',
    'How do you make a bandstand? Take their chairs away!',
    'I asked the DJ to play something different. He said, for the record, no.',
    'What do you call a boat full of music? A ferry good time!'
  ],
  location:[
    'We’re at the festival! Five stages, a few islands and a lot of loud people.',
    'Welcome to the islands! You can get a boat from the marina.',
    'You’re at the festival. If you get turned around, check your map.',
    'You’re in the middle of the best party on the water!'
  ],
  welcome:[
    'Welcome back! Did you get a chance to look around?',
    'Good to see you again. How’s the festival treating you?',
    'Oh, hey! You came back. I’m glad.',
    'Hey again, stranger! What did I miss?'
  ],
  invite:[
    'Let’s dance together sometime. I’ve got a move to teach you.',
    'We should dance! When you’re ready, I’m right here.',
    'Think you can keep up with me on the dance floor?',
    'Fancy a dance? You can lead, if you like.'
  ],
  slow:[
    'There you go. Nice and easy.',
    'Oh, I like this one. Just sway.',
    'Look at you! You’ve got the rhythm.',
    'Yeah, just like that.'
  ],
  quick:[
    'Yes! Keep that bounce going!',
    'I love that one!',
    'Hey, I can do that too!',
    'Oh, alright! I see you!'
  ],
  high:[
    'All the way up!',
    'That’s it! Hands up!',
    'Oh, yeah! I love this!',
    'Now we’re talking!'
  ],
  know:[
    'Of course I remember you! We’re friends.',
    'How could I forget you? Come here!',
    'Are you kidding? We’re friends! Good to see you.',
    'Of course I know you. We’re in the same crew!'
  ],
  familiar:[
    'We met out here earlier, right? Good to see you again.',
    'Yeah, I remember talking to you. Hi again!',
    'We’ve spoken before! I remember you.',
    'Oh, I know you. We were just chatting!'
  ],
  kind:[
    'Oh, that’s really nice of you. I like hanging out with you, too.',
    'Thanks for saying that. You’ve made my day.',
    'That’s sweet! I’m glad we got to talking.',
    'Aw, thank you. I’m really happy we met.'
  ],
  photo:[
    'A photo? Sure! How’s this?',
    'Oh, absolutely. Get my good side!',
    'A picture? Of course! Ready when you are.',
    'Go on, then! Let me give you a smile.'
  ],
  no:[
    'That’s okay. We can just chat.',
    'No pressure. Whatever you feel like doing.',
    'All good. We’ll take it easy.',
    'Okay, fair enough. Want to talk instead?'
  ],
  mood:[
    'A little overwhelmed, honestly. In a good way.',
    'So good! My feet are killing me, though.',
    'I’ve been grinning since I got off the boat.',
    'Pretty good, thanks. How about you?',
    'Happy to be here. Needed a break from everything.',
    'I’m doing great. Lost my friends, found a whole island.'
  ],
  tip:[
    'Try the Sky Wheel. Wait till you see the water from up there.',
    'Go find the fountain and start the jets. Take a picture!',
    'There’s a hammock down at Palm Retreat. Best spot for a breather.',
    'Have you been out on a boat yet? The view from the water is unreal.',
    'Go up to the light desk at the main stage. You can set off fireworks!'
  ],
  first:[
    'First time! I got turned around about five minutes in.',
    'I was here last year. It feels bigger this time, doesn’t it?',
    'Yeah, my first one here. I’m already planning the next trip.',
    'Second time. I promised myself I’d see all five stages.',
    'I’ve been a few times. I still get that feeling on the boat.'
  ],
  style:[
    'Thanks! Took me longer to get ready than it did to get here.',
    'Oh, you like it? I nearly changed my mind at the door.',
    'Thank you! I was hoping somebody would notice.',
    'Oh, stop it. You’re gonna make me blush.',
    'Thanks! You should’ve seen the outfit I left at home.'
  ],
  moves:[
    'You think so? I’ve been practicing in the kitchen.',
    'Oh, thanks! I was just trying to stay on my feet.',
    'You flatter me! Come on, show me yours.',
    'Thanks! It’s all in the shoulders. Look.',
    'I’ll take that! Thought I was a beat behind.'
  ],
  play:[
    'Oh, that’s the one! Turn it up.',
    'Yes! I love this part.',
    'You put it on! Thank you.',
    'There it is. Listen to that.',
    'That’s my song! Thank you.'
  ],
  again:[
    'Hey, you’re back! How’s it going?',
    'Oh, hi again! Found your way back, then?',
    'I thought I recognized you. What’s up?',
    'There you are! Good to see you again.'
  ],
  friend:[
    'There’s my favorite person! Where’ve you been?',
    'Hey, friend! I’ve been looking out for you.',
    'Look who it is! I’m so glad you came back.',
    'Hey, you! I was hoping I’d run into you again.',
    'Come on over! It’s good to see a familiar face.'
  ],
  encore:[
    'Hey, dance partner! Got another one in you?',
    'There you are! My legs still hurt from our last dance.',
    'Hey! I’ve been practicing that move we did.',
    'My dance partner’s back! Shall we go again?'
  ],
  met:[
    'I’m @, remember? It’s loud in here.',
    'It’s @. Good to meet you!',
    'I’m @! Nice to meet you.',
    'My name’s @. Glad you stopped by.'
  ],
  join:[
    'Of course! Here, let’s swap wristbands.',
    'Yeah, I’d like that. Let’s keep in touch!',
    'Absolutely! We should do this again.',
    'I was just about to ask you! Let’s keep in touch.',
    'You bet. Give me a shout whenever you’re around.',
    'I’d love that! Come find me anytime.'
  ],
  soon:[
    'Maybe! Tell you what, let’s dance together first.',
    'Let’s hang out a bit first, yeah? Ask me something.',
    'I’d love to get to know you a bit first.',
    'We just met! Give me a minute to charm you.'
  ],
  meet:[
    'Made it! What did I miss?',
    'I’m here! Thanks for saving me a spot.',
    'Hey! Good call. I really like it here.',
    'Wow, you picked a great spot.',
    'Hey, I got your invite! Glad I found you.'
  ],
  part:[
    'All right. Have a good one!',
    'See you around! Enjoy the rest of the show.',
    'Nice talking to you! Take care.',
    'Catch you later! Have fun out there.'
  ],
  later:[
    'Catch you at the next one, yeah?',
    'See you soon! Save me a dance.',
    'Bye! Give me a shout if you need company.',
    'Alright, I’ll see you later, friend.'
  ],
  five:[
    'Up top!',
    'Right here!',
    'Oh, yeah!',
    'Nice one!',
    'Let’s go!'
  ],
  dance:[
    'Yeah! Let’s start easy. Side to side.',
    'Alright, I’m in! Come on, follow me.',
    'Oh, absolutely! I’ll go first.',
    'I thought you’d never ask. Come on!',
    'Yeah! Come on, sway with me.',
    'Sure! Let’s catch the beat together.'
  ],
  lead:[
    'You lead, I’ll follow!',
    'Show me what you’ve got!',
    'Your turn! What’s the move?',
    'Okay, I’m copying you!'
  ],
  switch:[
    'Try this one!',
    'Alright, my turn!',
    'Watch this!',
    'Follow me!'
  ],
  finish:[
    'That was so good! We were right in sync.',
    'Did you see that? We nailed it!',
    'That was fun! I’m keeping that move.',
    'Okay, you’ve got some serious moves.',
    'Wow. I haven’t danced like that in ages!'
  ],
  rest:[
    'That was fun. Let’s catch our breath.',
    'I needed that. Thanks for the dance!',
    'Oh, I’m out of breath. That was lovely.',
    'I could do that all day. Thanks!'
  ],
  ask:[
    'So, tell me. Is this your first time here?',
    'What about you? First time on the island?',
    'Can I ask you something? Your first time out here?',
    'So, first festival here for you?'
  ],
  new:[
    'Then you’re in for a treat. Don’t miss the view from the wheel!',
    'Welcome! You picked a pretty good place to start.',
    'Oh, I wish I could see all this for the first time again.',
    'It’s a lot to take in, isn’t it? Stay with me for a bit.'
  ],
  back:[
    'I knew it! You look right at home here.',
    'I get it. This place pulls you right back in.',
    'You’ll have to show me your favorite spots sometime.',
    'Good to be back, isn’t it?'
  ],
  clap:[
    'Come on! Hands up!',
    'Here we go! Make some noise!',
    'Let’s hear it!',
    'Everybody, up!'
  ],
  okay:[
    'Oh, good! I’m glad you’re having fun.',
    'Me too! I’m so glad I came.',
    'Love that! You’ve got a great energy.',
    'Good to hear it! Let’s keep it going.'
  ],
  comfort:[
    'Hey, it’s okay. Take a breath. We can just hang out.',
    'Oh, I’m sorry. Want some company for a bit?',
    'I hear you. It gets a little intense out here.',
    'I’m glad you told me. Let’s take it easy for a minute.'
  ],
  thanks:[
    'Of course! Anytime.',
    'Oh, you’re so welcome.',
    'No worries, happy to help.',
    'My pleasure. I’m glad you came over!'
  ],
  boundary:[
    'Hey, that’s a bit much. Let’s keep it friendly.',
    'Whoa, easy. I’m just here for the music.',
    'I’m not really comfortable with that. Can we start over?',
    'Hey, come on. Let’s be nice to each other.'
  ],
  sorry:[
    'Hey, it’s fine. Thanks for saying that.',
    'We’re good. Fresh start?',
    'Alright, let’s start over.',
    'Thanks, I appreciate that.'
  ],
  noise:[
    'Sorry, I missed that. What was it?',
    'Hang on, I can barely hear you. Say that again?',
    'What was that? It’s a little loud here.',
    'Oh, I didn’t catch that. Try me again?'
  ],
  redirect:[
    'I’m not sure about that. Want a tip on where to go?',
    'I have no idea. I could tell you about my favorite song, though.',
    'You’ve got me there. Hey, do you like to dance?',
    'I don’t know, honestly. Want to hear a festival story?'
  ],
  laugh:[
    'Oh, that’s terrible! I’m stealing that one.',
    'Okay, that actually made me laugh.',
    'That’s so bad, it’s good!',
    'Alright, you’re funny. I’ll give you that.'
  ]
};

export const performers=names.map(group=>group[0].toLowerCase());
export const guestName=(voice,variant)=>names[voice][variant];

function delivery(voice,topic){
  return (voice*7+topic.charCodeAt(0)+topic.length)%lines[topic].length;
}
// A yes after a change of subject refers to this particular guest's
// suggestion. Keep these branches in the same order as the takes above.
export function acceptSuggestion(voice,topic){
  if(voice===mali.voice||voice===cj.voice)return topic==='redirect'?'song':'story';
  const topics=topic==='redirect'?['tip','song','dance','story']:['dance','story','ask','story'];
  return topics[delivery(voice,topic)];
}

// One sound bank per performer, with alternate introductions. A single
// tap never has to download a whole festival's worth of audio.
export function script(voice){
  if(voice===mali.voice)return {...maliLines,...questions(mali)};
  if(voice===cj.voice)return {...cjLines,...questions(cj)};
  const resident=byVoice.get(voice);
  if(resident){
    // Use the same basic responses as the crowd, with a bespoke voice,
    // name, personal stories and recognition lines for the band.
    const out=standard(voice);
    const details=crewStories[resident.id];
    return {...out,...questions(resident),...crewLines[resident.id],detail0:details[0][2],detail1:details[1][2]};
  }
  return standard(voice);
}
function standard(voice){
  const out={home:home[voice]};
  for(const [topic,options] of Object.entries(lines)){
    if(topic!=='met')out[topic]=options[delivery(voice,topic)];
  }
  names[voice].forEach((name,i)=>{
    out['hello'+i]=introductions[(voice+i*3)%introductions.length].replace('@',name);
    out['name'+i]=lines.met[(voice+i)%lines.met.length].replace('@',name);
  });
  if(!byVoice.has(voice))for(let n=0;n<2;n++){
    [out['story'+n],out['more'+n]]=stories[voice+n*16];
    out['detail'+n]=threads[voice+n*16][2];
  }
  tracks.forEach((options,i)=>out['song'+i]=options[(voice+i)%options.length]);
  return out;
}
