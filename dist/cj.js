// Original festival crew. Keep their tags and voices stable across releases.
// Guest seats and voice banks are keyed independently of the crowd generator.
export const cj={
  id:'cj',name:'CJ',job:'Sound engineer',voice:17,tag:7,face:33,build:9,hair:11,
  x:-.995,z:10.528,yaw:2.781,height:.231,seed:2.714,favorite:2,
  tone:[.661,.393,.266],roots:[.102,.074,.071],shirt:0xf5f5f0,accent:0x94b7d2
};
export const dre={
  id:'dre',name:'Dre',job:'Drummer',accessory:6,voice:18,tag:8,face:3,build:1,hair:1,
  x:-1.192,z:10.391,yaw:-2.667,height:.224,seed:2.131,favorite:1,
  tone:[.573,.371,.273],roots:[.136,.094,.079],shirt:0x263747,accent:0xf8b966
};
export const toni={
  id:'toni',name:'Toni',job:'Photographer',accessory:7,voice:19,tag:9,face:27,build:5,hair:7,
  x:-.798,z:10.381,yaw:2.476,height:.214,seed:3.925,favorite:3,
  tone:[.604,.372,.263],roots:[.153,.103,.076],shirt:0xdb7046,accent:0xf8de93
};

export const crewStories={
  cj:[
    ['What did you record?', 'Did it work?',
      'The whole room clapped on that beat. My brother still thinks it was his idea.',
      /sound|brother|record|sample|clap|work|beat|snare|drum/],
    ['Who was on drums?', 'What did Toni do?',
      'She took a picture of us on the curb. My dad still has it hanging in his shop.',
      /drums?|curb|dre|bus|toni|picture|dad|photo|shop|first gig/]
  ],
  dre:[
    ['What happened next?', 'Did he use it?',
      'Yeah, it comes in right before the chorus. Now I have to play it wrong every night.',
      /hit|wrong|stick|kept|mistake|use|record|happen/],
    ['How did you meet?', 'Where was CJ?',
      'Behind the speakers, fixing a buzz. Some things never change.',
      /meet|buzz|speakers?|show|cj|where/]
  ],
  toni:[
    ['Did you get the shot?', 'How did they react?',
      'Dre wanted two prints. One for his wall and one to give his mom.',
      /prints?|shot|flash|drummer|pictures?|camera|react|dre/],
    ['What was on it?', 'Did they know?',
      'No! I gave CJ the print for his birthday. He called me the second he opened it.',
      /birthday|print|cj|knew|know|film|picture|camera/]
  ]
};

// Each recording also supplies mouth motion. Keep short remarks separate
// so a guest can react while the player is still leading a dance.
export const cjLines={
  hello0:'Hey, I’m CJ. How you doing?',
  name0:'Curtis James. Everybody calls me CJ.',
  age:'I just turned thirty. Brought the whole crew out here to celebrate.',
  home:'Long Beach. I grew up a few blocks from the water.',
  story0:'I mix sound for live shows. My favorite snare started out in my dad’s garage.',
  more0:'My brother dropped a wrench on the concrete. I made him do it again, right by the mic.',
  detail0:crewStories.cj[0][2],
  story1:'Our first gig? On a sidewalk, waiting for the night bus.',
  more1:'Dre, on an upside down bucket. Toni was laughing so hard she almost missed the bus.',
  detail1:crewStories.cj[1][2],
  band:'That’s Dre on drums, and Toni takes our photos. We always meet up by the gate.',
  mix:'Stand halfway back, right in the middle. Close your eyes. Hear how the sound opens up?',
  watch:'My dad’s watch. He gave it to me the first time I got paid to run sound.',
  shoes:'Fresh out of the box. Ask me again after we walk back from the beach.',
  style:'Thanks! White tank, blue jeans. Been dressing like this since high school.',
  rememberSolo:'Still rolling solo? Come stand with us.',
  rememberCrew:'Hey, did your people make it in?',
  rememberFirst:'There you are! How’s your first festival going?',
  rememberBack:'Back for another round? I knew you would be.',
  rememberSway:'I tried that little two step you showed me. I think I got it now.',
  rememberBounce:'I’ve been doing that bounce all night. That’s on you.',
  rememberHigh:'We doing the hands up thing again? I’m ready.',
  rememberBass:'I heard that bass come in and thought of you.',
  rememberMelody:'You were right about the melody. Been humming it all day.',
  checkIn:'You good? Need some air?',
  visiting:'That’s a trip! I’m glad you made it.',
  togetherAgain:'You remember the steps, right?',
  storyEnd:'Funny how the little things stick with you.',
  musicTalk:'What gets you moving first? The bass or the melody?',
  bass:'Yeah. When it hits you right in the chest.',
  melody:'Right, the part you sing all the way home.',
  kindred:'See? You get it.',
  laterOn:'I told Dre I’d meet him by the wheel before the last set.',
  gentle:'All good. We can hang here a minute.',
  different:'I told my dad I mix for a living. He still asks me to fix his car radio.',
  solo:'I was too, for a minute. You’re welcome to hang with us.',
  together:'Nice! Tell them to come through.',
  arrived:'You picked a good time. The next set’s about to start.',
  awhile:'Already? Man, time flies out here.',
  hello:'Good meeting you. I like your energy.',
  joke:'I asked the DJ for a ride. He said he only does drops.',
  location:'We’re out on the festival islands. Look past the lights. See the water?',
  welcome:'Hey! Been looking for you.',
  invite:'Wanna dance for a minute?',
  slow:'Take it easy. Left, right. There you go.',
  quick:'Okay! You got some bounce.',
  high:'Hands up! Here comes the drop!',
  know:'Of course I do! We traded wristbands.',
  familiar:'Yeah! We met earlier. How you been?',
  kind:'I appreciate that. For real.',
  photo:'Wait, get the lights behind me. Alright, go.',
  no:'That’s cool. No pressure.',
  mood:'Good! Feels strange being on this side of the speakers for once.',
  tip:'Take the boat to the lighthouse. You can see all the stages from there.',
  first:'First time out here with a ticket instead of a crew pass.',
  moves:'Thanks. Dre taught me that one.',
  play:'Listen for that little click before the bass comes in.',
  again:'Hey, what’s good?',
  friend:'Look who it is! Come on over.',
  encore:'One more dance? You lead this time.',
  join:'Yeah, for sure. Here, take my other wristband.',
  soon:'Let’s hang a little first. Want to hear a story?',
  meet:'Right here! Saved you some room.',
  part:'Enjoy the show!',
  later:'Catch you by the stage.',
  five:'Up top! There it is.',
  dance:'Come on. Right foot first. Follow me.',
  lead:'Your turn. Show me what you got.',
  switch:'Watch me. Right on the kick.',
  finish:'Okay, that was smooth. You got me sweating!',
  rest:'Yeah, let’s take a breather.',
  ask:'Is this your first festival?',
  new:'Oh, you’re gonna remember tonight.',
  back:'Then you know. Save a little energy for the end.',
  clap:'Let them hear you!',
  okay:'Good! That’s what I like to hear.',
  comfort:'Hey, it’s alright. We can take a minute, right here.',
  thanks:'Anytime. I got you.',
  boundary:'Hey, take it easy. Show some respect.',
  sorry:'I appreciate that. We’re good.',
  noise:'I couldn’t hear you. Can you say that again?',
  redirect:'I don’t know that one. Want to hear my favorite song?',
  laugh:'Man, that’s good. I’m telling Dre that one.',
  song0:'Golden Hour. That piano sounds so clean.',
  song1:'Understory. Hear those drums?',
  song2:'Blue Current. I used to play that on the drive home after a show.',
  song3:'Petal Pop. Toni taught me every step.',
  song4:'Ultraviolet. Best build of the whole night.'
};

// A new visitor hears an introduction. The crew recognise their bandmate
// when he walks up, even if the player hasn't met them in another outfit.
export const crewLines={
  dre:{
    hello0:'Hey, I’m Dre. Pretty wild out here, right?',
    name0:'Dre. I’m the drummer.',
    partner:'CJ! There you are. That bass sound familiar?',
    reminisce:'Yeah! Listen close. You can still hear the squeak from my kick pedal.',
    partnerBand:'Toni’s got her camera out again. I bet she gets a shot of you dancing this time.',
    partnerMore:'It bounced off the rim. I wanted to start over, but you made me listen to it.',
    partnerDetail:'Of course we did! Now I have to play it wrong every night.',
    partnerEnd:'You were behind the speakers fixing that buzz. You saved that show, man.',
    home:'Long Beach. My first rehearsal room was a laundry room.',
    band:'CJ does sound. Toni has the camera. Me? I hit things with sticks.',
    story0:'I dropped a drumstick in the middle of our first recording.',
    more0:'It bounced off the rim. I wanted to start over, but CJ made me listen to it.',
    story1:'Toni and I go all the way back to our first block party.',
    more1:'She took my picture from the front row. I couldn’t see straight for a minute.',
    join:'Absolutely. Stick with us. Here’s your wristband.',
    dance:'Alright, watch my shoulders. You ready?',
    friend:'There you are! Come hang with us.',
    style:'Thanks. If I wear sleeves, I’m sweating before the first song ends.',
    photo:'Hold up. Get my good side.'
  },
  toni:{
    hello0:'Hey, I’m Toni! Nice to meet you.',
    name0:'I’m Toni, the one who takes all the pictures.',
    partner:'CJ! I got a great shot of you walking in. Come here!',
    reminisce:'Eyes closed, singing your heart out. Your dad’s gonna love this one.',
    partnerBand:'Dre’s been tapping on the rail all night. I think he misses his drums.',
    partnerFilm:'You and Dre playing on the sidewalk before anyone knew your names.',
    partnerEnd:'It was! You called me the second you opened it. I could hear you smiling.',
    home:'I grew up in Oakland. Moved down to Long Beach for school.',
    band:'Dre plays drums. CJ makes us sound good. I take the pictures.',
    story0:'My first concert photo was a complete accident. I forgot to turn the flash off.',
    more0:'I did! I caught the drummer with both sticks in the air, looking right at me.',
    story1:'I found a roll of film in an old coat pocket the other day.',
    more1:'The guys playing on the sidewalk before anyone knew their names.',
    join:'Of course! Take this wristband. Now you’re in the group photo.',
    dance:'Okay, one song. Go easy on me, I’ve got a camera!',
    portrait:'Of course! Look right here. Give me a smile.',
    friend:'Hey! I saved you a spot.',
    style:'Thank you! This color looks so good at sunset.',
    photo:'Finally, I get to be in one!'
  }
};
