// The story of Free Roam: three threads of jobs that meet in one last show.
// Only data lives here. job-steps.js knows how to play each kind of step.
//
// A step is {do:kind, text:objective, ...}. `at`, `to` and `of` take [x,z],
// a name from `places`, or a person. `time` is [seconds on foot, seconds
// with wheels]. `if:[flag,value]` plays a step only after that choice.
// `fact:[key,value]` reads a committed choice from an earlier job.
// Dialogue is [speaker, line]. {cj:for CJ|for anyone else} picks a wording.
const west=Math.PI/2,east=-Math.PI/2,south=Math.PI;

export const places={
  gate:[-.35,11.1],fountain:[0,6.0],stage:[0,.9],patch:[-2.2,.95],crew:[1.6,.9],
  noi:[-8.75,1.25],bex:[1.0,.75],pier:[.12,12.75],eastPier:[16.6,2.95],wheel:[10,-5.6],
  floor:[7.5,.66],lanterns:[4.4,4.9],rack:[-2.6,1.5],wings:[-1.75,.95],tent:[2.0,12.06],board:[-1.05,7.1]
};
// Those two have their own spot on the island all day.
export const locals=[
  {id:'noi',at:places.noi,heading:south-.25,gesture:'idle'},
  {id:'bex',at:places.bex,heading:south+.2,gesture:'fold'}
];
// Panels that Club Nimbus has put up. x, z, direction they face.
export const hoardings=[[1.25,8.9,east],[2.95,4.2,east],[-4,2.05,0],[8.9,-.6,west],[-7.2,1.9,-.52]];
const pasted=hoardings.map(([x,z,angle])=>({id:'hoarding',x,z,angle,poster:'nimbus'}));

const trolley=[[-3.59,6.41],[-3.95,6.32],[-4.8,5.41,1.6],[-5.22,4.78],[-6.43,3.8],[-7.59,2.34,1.8],[-7.76,2.22],[-8.64,2.24],[-11.76,1.7,1.5],[-12.55,.97],[-14.2,1.09]];
const courier=[[16.41,2.99],[16.11,2.91],[12.99,2.91],[11.49,3.59],[8.36,2.34],[7.89,2.16],[4.76,2.16],[1.64,2.16],[.99,2.01],[.3,.99]];
const getaway=[[9.89,-5.39],[9.26,-5.36],[9.07,-5.07],[8.7,-2.59],[8.78,-1.74],[8.99,1.2],[6.45,1.68],[4.91,2.7],[1.78,2.49],[-1.45,2.45],[-4.72,2.59],[-7.59,2.34],[-7.76,2.22],[-8.64,2.24],[-11.76,1.7],[-12.32,1.07]];

export const threads={sound:'The sound',style:'The colours',street:'The street',finale:'The last set'};
export const story=[
  {id:'sound1',thread:'sound',title:'One Two, One Two',giver:'cj',reward:60,
    summary:'The left tower at MainStage is dead. Find the cable that rolled away.',
    steps:[
      {do:'talk',to:'cj',lines:[
        ['cj','Good timing. The left tower at MainStage just went quiet.'],
        ['me','Broken?'],
        ['cj','Unplugged. The cable drum got away from us and rolled off toward Lantern Row.'],
        ['cj','Big yellow thing. If you find it, take it straight to the patch box.']]},
      {do:'collect',items:[[4.4,4.9]],prop:'cable',verb:'Pick up the cable',text:'Find the yellow cable drum near Lantern Row'},
      {do:'deliver',to:'patch',prop:'cable',text:'Take the cable to the patch box at MainStage'},
      {do:'hold',at:'patch',seconds:8,text:'Hold the plug in while they test the line',lines:[
        ['cj','One two. One two.'],
        ['me','I can hear you from here.'],
        ['cj','So can the front row. Half of them just woke up.']]},
      {do:'say',lines:[['cj','That’s the one. Nice hands. Come by later, there’s always something.']]}
    ]},
  {id:'sound2',thread:'sound',title:'Wrong Drum',giver:'dre',reward:120,replayReward:0,needs:['sound1'],
    summary:'Get Dre’s floor tom back. Use your crew badge, start a dance circle or tail the thief.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'dre',lines:[
        ['dre','You see a drum go past? About this big, gold rim?'],
        ['me','On its own?'],
        ['dre','On a trolley, with a guy in a purple shirt. Left me a note. It just says “upgrade to Nimbus”.'],
        ['me','What’s Nimbus?'],
        ['dre','A club on a boat. Forty for a lemonade. How do we get the drum back?']]},
      {do:'choose',checkpoint:'plan',to:'dre',flag:'drum',text:'Choose a way to recover the drum',options:[
        {label:'Tail the thief',value:'pursuit',lines:[['me','I’ll follow him. Keep the back gate open.']]},
        {label:'Use the crew badge',value:'badge',lines:[['me','I’ve got a crew pass. Who signs gear out?']]},
        {label:'Start a dance circle',value:'diversion',lines:[['me','If I draw a crowd, he’ll have to put the drum down.']]}
      ]},

      {do:'goto',checkpoint:'intercept',if:['drum','pursuit'],at:[-2.6,7.4],text:'Get to the path west of the fountain'},
      {do:'follow',checkpoint:'tail',if:['drum','pursuit'],who:'nimbus',prop:'trolley',load:'drum',route:trolley,pace:.23,near:.55,text:'Follow the trolley at a distance',
        spotted:'He saw you and left with the drum',
        lines:[['dre','That’s him. If he looks round, stop walking. Or dance. Nobody suspects a dancer.']]},
      {do:'collect',checkpoint:'theft',if:['drum','pursuit'],items:[[-14.2,1.2]],prop:'drum',verb:'Take the drum',crime:'theft',text:'Take the drum back'},
      {do:'lose',checkpoint:'escape',if:['drum','pursuit'],stars:1,prop:'drum',text:'Lose security with the drum',lines:[
        ['nimbus','Hey! That’s stolen property!'],
        ['me','Yeah. By you.']]},

      {do:'talk',checkpoint:'pass',if:['drum','badge'],to:'steward',cast:[['steward','tent',south,'fold']],
        text:'Show your crew badge at the security tent',lines:[
          ['me','Cable crew. We’re missing a floor tom. Gold rim.'],
          ['steward','Gold rim? Someone tried to sign it out as a boat repair. Go check the patch box.']]},
      {do:'collect',checkpoint:'signout',if:['drum','badge'],items:[places.patch],prop:'drum',verb:'Sign out the drum',text:'Collect the drum at the MainStage patch box'},

      {do:'dance',checkpoint:'circle',if:['drum','diversion'],at:'fountain',beats:8,level:1,need:.5,
        cast:[['nimbus',-.52,6.15,east],['june',.52,6.15,west,'cheer'],['tam',0,5.5,south,'cheer']],
        text:'Dance at the fountain. Hit four of eight arrows'},
      {do:'collect',checkpoint:'backstage',if:['drum','diversion'],items:[[-.5,6.42]],prop:'drum',verb:'Recover the drum',
        cast:[['nimbus',-.52,6.15,east,'cheer']],text:'Take the drum while the crew watches the dance'},

      {do:'deliver',checkpoint:'handoff',to:'dre',prop:'drum',text:'Bring the drum back to the gate',fragile:true,care:.7},
      {do:'say',checkpoint:'receipt',radio:false,lines:[
        ['dre','There she is. They tuned her. Who tunes a drum they stole?'],
        ['me','Is it bad?'],
        ['dre','It’s perfect. I’m so annoyed.']]}
    ]},
  {id:'sound3',thread:'sound',title:'Clean Shot',giver:'toni',reward:150,needs:['sound2'],
    summary:'Clouds are turning up all over the site. Toni wants a face to go with them.',
    scene:[...pasted.slice(0,2)],
    steps:[
      {do:'talk',to:'toni',lines:[
        ['toni','I’ve got forty pictures of stickers and none of the person sticking them.'],
        ['me','You want me to take it?'],
        ['toni','Two of the posters, then him. He holds court up by Lantern Row. Fill the frame, okay? Your feet are the zoom.']]},
      {do:'photo',text:'Photograph the Nimbus posters',shots:[
        {at:[.75,8.9],of:[1.25,8.9],name:'the poster',text:'Photograph the poster on the avenue',line:['toni','Good. Awful poster. Great light.']},
        {at:[2.5,4.2],of:[2.95,4.2],name:'the poster',text:'Photograph the poster by the fountain',line:['toni','That’s the same cloud. He paid for one cloud.']}]},
      {do:'goto',at:[3.9,5.4],text:'Find the man in the lilac suit near Lantern Row',cast:[['vance',4.35,4.75,2.4,'phone']]},
      {do:'photo',text:'Photograph the man in the lilac suit',cast:[['vance',4.35,4.75,2.4,'phone']],shots:[
        {at:[4.0,5.25],of:[4.35,4.75],name:'him',text:'Photograph the man in the lilac suit',radius:.6,line:['vance','…no, the last song. Not before. After midnight they’ll swim to us.']}]},
      {do:'choose',to:[4.35,4.75],flag:'vance',text:'Decide what to do with the picture',cast:[['vance',4.35,4.75,2.4,'fold']],lines:[
        ['vance','Did you just— is that a camera? Vance. Club Nimbus. You’ll want my left side.'],
        ['toni','Got it! Okay. Front page of the noticeboard, or straight to security?']],
        options:[
          {label:'Put it on the noticeboard',value:'poster',lines:[['me','Everyone should see this.'],['toni','Oh, he’s going to hate that. I’ll print it large.']]},
          {label:'Give it to security',value:'security',lines:[['me','Let security have it.'],['toni','Grown-up answer. A bit boring, but fine.']]}]},
      {do:'collect',if:['vance','poster'],items:[places.board],verb:'Pin up the picture',text:'Pin the picture to the noticeboard on the avenue'},
      {do:'collect',if:['vance','security'],items:[places.tent],verb:'Hand over the picture',text:'Hand the picture in at the security tent'},
      {do:'say',if:['vance','poster'],lines:[['toni','Three people have drawn a moustache on him. I didn’t even have to ask.']]},
      {do:'say',if:['vance','security'],lines:[['toni','They’ve got his face by the radio now. He won’t get backstage quietly.']]}
    ]},
  {id:'sound4',thread:'sound',title:'Night Run',giver:'cj',reward:220,needs:['sound3','street1'],
    summary:'A valve amp older than most of the crew has to cross the island in one piece, before the wrong one does.',
    steps:[
      {do:'talk',to:'cj',lines:[
        ['cj','So the headliner only sings through one amp. Island Radio, nineteen sixty-eight. It’s on the East Pier.'],
        ['me','What’s the catch?'],
        ['cj','It’s glass and good intentions. And somebody in purple is carrying a fake one to the same door.'],
        ['cj','Whichever gets there first gets plugged in. Go fast. But, you know. Gently.']]},
      {do:'ride',near:[-1.05,10.05],kind:'cart',text:'Take a cart if you like, or go on foot'},
      {do:'collect',items:[[16.6,2.95]],prop:'amp',verb:'Pick up the amp',text:'Pick up the valve amp at the East Pier'},
      {do:'deliver',to:'stage',prop:'amp',fragile:true,time:[50,38],text:'Get the amp to MainStage first. Gently',
        rival:{who:'nimbus3',prop:'amp',route:courier,line:'The fake got plugged in first'},broken:'That was the last valve'},
      {do:'hold',at:'stage',seconds:9,text:'Hold still while the valves warm up',lines:[
        ['cj','Give it a second. They glow before they talk.'],
        ['me','It’s humming.'],
        ['cj','That’s not a hum. That’s nineteen sixty-eight clearing its throat.']]},
      {do:'say',lines:[['cj','She’s going to cry when she hears that. I might get there first.']]}
    ]},

  {id:'style1',thread:'style',title:'Something Blue',giver:'mali',reward:60,
    summary:'Eight blue crystals came off the finale costume between the gate and the fountain.',
    steps:[
      {do:'talk',to:'mali',lines:[
        ['mali','Don’t move your feet. Okay. Now move them slowly.'],
        ['me','What did I step on?'],
        ['mali','Almost a crystal. The finale costume lost eight of them on the way in. They’re blue, they bounce.'],
        ['mali','If the sweepers come through first I’m sewing on bottle caps.']]},
      {do:'collect',prop:'gem',time:[75,60],items:[[-.5,9.6],[.45,9.0],[-1.35,8.2],[-2.3,7.4],[-.2,7.7],[1.1,7.3],[.55,6.4],[-.9,6.15]],
        text:'Find the eight blue crystals before the sweepers do',
        each:[null,null,null,['mali','That’s half! Keep your eyes down.'],null,null,['mali','One more. There’s always one more.']]},
      {do:'deliver',to:'mali',prop:'gem',text:'Bring the crystals back to the gate'},
      {do:'say',radio:false,lines:[
        ['mali','Six, seven, eight. You counted? Nobody ever counts.'],
        ['me','I counted twice.'],
        ['mali','Then you’re hired. I can pay you in actual money, which is new for me.']]}
    ]},
  {id:'style2',thread:'style',title:'Petal Rush',giver:'pim',reward:110,needs:['style1'],
    summary:'Flowers cut at five this morning, four arches, and very little time.',
    steps:[
      {do:'talk',to:'pim',lines:[
        ['pim','These were cut at five this morning. They have a few good minutes left in them.'],
        ['me','And then?'],
        ['pim','Then they’re soup. Four garlands: the fountain, the west path, MainStage and Lantern Row.'],
        ['pim','Hold them like something that can hear you.']]},
      {do:'deliver',prop:'garland',stops:['fountain',[-5.5,5.6],'stage','lanterns'],time:[85,62],verb:'Hang the garland',text:'Hang the garlands before they wilt',
        each:[['pim','Oh, they stood up again. Go, go.'],['pim','Lower. No, that’s nice. Leave it.'],['pim','One left. I can feel it sulking.']]},
      {do:'deliver',to:'pim',prop:'flowers',text:'Bring the last bunch back to the gate'},
      {do:'say',radio:false,lines:[
        ['pim','One of them is upside down.'],
        ['me','Which one? I can go back.'],
        ['pim','Don’t you dare. It’s better than mine.']]}
    ]},
  {id:'style3',thread:'style',title:'Eight Counts',giver:'nara',reward:150,needs:['style2'],
    summary:'A crew in raincoats will not leave the dance floor. Out-dance them, or out-stubborn them.',
    steps:[
      {do:'talk',to:'nara',lines:[
        ['nara','My class has the floor at six. The Drizzle has had it since noon.'],
        ['me','The Drizzle?'],
        ['nara','Three men in matching raincoats. It hasn’t rained in a month.'],
        ['nara','Ask nicely. Then dance. I’m not telling you what comes after dance.']]},
      {do:'goto',at:[7.5,1.1],text:'Go to the dance floor under the big screen',cast:[['low',7.5,.12,south],['drizzle',7.12,.3,south],['drizzle2',7.88,.3,south]]},
      {do:'choose',to:[7.5,.12],flag:'floor',text:'Get The Drizzle off the floor',cast:[['low',7.5,.12,south,'fold'],['drizzle',7.12,.3,south],['drizzle2',7.88,.3,south]],
        lines:[['low','Floor’s taken. Forecast says all night.'],['me','There’s a class at six.'],['low','Then beat us to it. Or try and move us.']],
        options:[
          {label:'Dance for it',value:'dance',lines:[['me','One round. Loser goes for a walk.'],['low','Oh, we like walks.']]},
          {label:'Move them',value:'fight',lines:[['me','Last chance. It’s a very nice raincoat.'],['low','Mind the raincoat!']]}]},
      {do:'dance',if:['floor','dance'],at:'floor',beats:20,level:1,need:.5,panel:'floor',text:'Step onto the dance floor'},
      {do:'brawl',if:['floor','fight'],text:'Clear The Drizzle off the floor',foes:[['low',7.5,.12],['drizzle',7.12,.3]],level:1},
      {do:'say',if:['floor','dance'],radio:false,lines:[['low','Okay. That was wet. In a good way. Floor’s yours.']]},
      {do:'say',if:['floor','fight'],radio:false,lines:[['low','Fine! Fine. My hood’s inside out.']]},
      {do:'talk',to:'nara',text:'Tell Nara the floor is free',lines:[
        ['nara','I heard. {nara:The whole gate heard.|I could hear the bass from here.}'],
        ['me','They’re gone. Mostly dry.'],
        ['nara','Good. Come to the class. You drop your left shoulder and I can’t un-see it.']]}
    ]},
  {id:'style4',thread:'style',title:'Wet Paint',giver:'mali',reward:200,needs:['style3'],
    summary:'Five Nimbus posters are glued over the festival’s colours. Flour paste hates water.',
    scene:[],
    steps:[
      {do:'talk',to:'mali',lines:[
        ['mali','They’ve pasted clouds over everything. Everything! I spent a week on that yellow.'],
        ['me','Can you peel them off?'],
        ['mali','It’s flour and water. So: more water. Take something that squirts.'],
        ['mali','After that, go to the costume rack at MainStage. I have a bad feeling and a white dress.']]},
      {do:'soak',items:hoardings,prop:'hoarding',poster:'nimbus',y:.05,height:.22,need:1,text:'Soak the five Nimbus posters off the walls',
        each:[['mali','I can see yellow! Keep going!'],null,['pim','The one by the fountain is weeping. Beautiful.'],null,['mali','That’s all of them. Now, the rack. Quickly.']]},
      {do:'goto',at:[-2.4,1.9],text:'Get to the costume rack at MainStage'},
      {do:'protect',at:'rack',prop:'rack',angle:.4,seconds:46,every:7.5,rate:.13,who:['nimbus','nimbus2','nimbus3'],tool:'balloon',
        from:[[-4.9,2.5],[1.7,2.5],[-1.4,3.9],[-4.7,1.5]],text:'Keep the paint balloons away from the costumes',ruined:'The dress is purple now',
        lines:[['mali','They’ve got paint. Soak them, chase them, shout at them. Not the dress. Please not the dress.']]},
      {do:'say',lines:[['mali','Still white. You have no idea. {mali:She|My sister} would have cried on live radio.']]}
    ]},

  {id:'street1',thread:'street',title:'Soup’s On',giver:'noi',reward:70,
    summary:'Auntie Noi has three hot bowls and nobody with steady hands.',
    steps:[
      {do:'talk',to:'noi',lines:[
        ['noi','You. Long legs. You carry soup?'],
        ['me','I’ve never carried soup.'],
        ['noi','Good. No bad habits. Three bowls. The crew at MainStage has not eaten since the sound check.'],
        ['noi','If you spill, I will know. I always know.']]},
      {do:'ride',near:[-8.3,1.9],kind:'scooter',text:'Borrow the scooter, or walk'},
      {do:'deliver',prop:'bowl',fragile:true,care:.8,stops:['crew',[4.9,2.3],[9.2,-5.0]],time:[110,70],text:'Deliver the soup while it’s hot',broken:'The soup is on your shoes',
        each:[['bex','Is that Noi’s? Put it down. Slowly. Nobody touch me for five minutes.'],['arun','Extra chilli? She remembered!'],['gus','I run a wheel for a living. This is the best thing that goes round.']]},
      {do:'talk',to:'noi',text:'Go back to Auntie Noi',lines:[
        ['noi','Bowls empty?'],
        ['me','They licked them.'],
        ['noi','Hm. You can come back. Next time, comb your hair.']]}
    ]},
  {id:'street2',thread:'street',title:'The Long Echo',giver:'kit',reward:140,needs:['street1'],
    summary:'Three quiet recordings on an island with five stages. Somebody else wants the tape.',
    steps:[
      {do:'talk',to:'kit',lines:[
        ['kit','I’m collecting the sound of this place when nobody’s talking.'],
        ['me','How’s that going?'],
        ['kit','I have eleven seconds. Take the recorder. Three spots. Stand completely still, or all we’ll have is trousers.']]},
      {do:'hold',at:[0,2.75],seconds:7,quiet:true,prop:'recorder',text:'Stand still behind the fountain and record',noise:'Shh. That was your shoes'},
      {do:'hold',at:[-3.2,1.0],seconds:7,quiet:true,prop:'recorder',text:'Record the west waterfall',noise:'Shh. That was your shoes',lines:[['kit','Hear the second splash? That’s the echo. It’s late, like me.']]},
      {do:'hold',at:[9.75,-5.35],seconds:7,quiet:true,prop:'recorder',text:'Record the Sky Wheel turning',noise:'Shh. That was your shoes',
        lines:[['vance','…on the last song, cut the power. No music, no party. Then we open the boat.'],['kit','Wait. Who was that? That’s not the wheel.']]},
      {do:'chase',who:'nimbus',prop:'recorder',route:getaway,pace:.47,text:'Get the recorder back!',away:'The tape is on a boat by now',
        lines:[['nimbus','I’ll take that, thanks!'],['kit','My echo! Get him!']]},
      {do:'deliver',to:'kit',prop:'recorder',text:'Bring the recorder back to the gate'},
      {do:'say',radio:false,lines:[
        ['kit','“Cut the power on the last song.” He said it right into the good microphone.'],
        ['me','Who do we tell?'],
        ['kit','Bex. She runs the stage. And I’m keeping a copy, it’s a lovely recording.']]}
    ]},
  {id:'street3',thread:'street',title:'Ramp Season',giver:'bex',reward:180,needs:['street2'],
    summary:'Bex has to sneak a spare generator past her own security. She needs a distraction with airtime.',
    steps:[
      {do:'talk',to:'bex',lines:[
        ['bex','If Vance cuts the power, I want a second generator. Which I’m not allowed to have.'],
        ['me','How do you hide a generator?'],
        ['bex','You don’t. You make everyone look at something stupider. There are ramps on this island.'],
        ['me','I’m the something stupider.'],
        ['bex','You’re a natural.']]},
      {do:'stunt',count:3,air:.42,text:'Jump off the ramps until everybody is watching',
        each:[['bex','One guard moving. More.'],['bex','That’s three of them. One more, make it ugly.'],['bex','Perfect. Horrible. They’re all coming to you.']]},
      {do:'lose',stars:2,text:'Lead security away and lose them'},
      {do:'talk',to:'bex',text:'Meet Bex at MainStage',lines:[
        ['bex','It’s in. It’s under a tarp marked “flowers”.'],
        ['me','And security?'],
        ['bex','Wrote you up as “weather”. We’re ready. Now we just need a singer.']]}
    ]},

  {id:'finale',thread:'finale',title:'The Last Set',giver:'bex',reward:1000,needs:['sound4','style4','street3'],
    summary:'The biggest crowd of the year, one singer who has not sung in years, and a man with his hand on the plug.',
    steps:[
      {do:'talk',to:'bex',lines:[
        ['bex','Right. Biggest crowd I’ve ever had, and Vance just waved at me.'],
        ['me','Who’s the headliner?'],
        ['bex','Khun Dao. The voice of Island Radio, every night for nineteen years. She stopped the day the mast went dark.'],
        ['bex','She’s at Sunrise Pier. Walk her in. And don’t let anybody sell her a lemonade.']]},
      {do:'goto',at:[.05,12.45],text:'Meet Khun Dao at Sunrise Pier',cast:[['dao',.12,12.75,0]]},
      {do:'talk',to:'dao',cast:[['dao',.12,12.75,0]],lines:[
        ['dao','You’re my security? You’re very thin.'],
        ['me','I’m more of a courier.'],
        ['dao','Better. Couriers arrive.'],
        ['dao','Walk with me. Not too fast. I want to hear if they still know the words.']]},
      {do:'escort',who:'dao',from:[.12,12.75],to:'wings',keep:true,pace:.29,text:'Walk Khun Dao to MainStage',warn:'Keep the salesmen away from her',failed:'She turned around and went home',
        trouble:[
          {near:[0,9.6],pests:[['nimbus',-1.7,8.9],['nimbus2',1.6,8.6]],prop:'bag',line:['nimbus2','Madam! A V.I.P. lemonade?']},
          {near:[-1.7,4.6],pests:[['nimbus3',-2.6,2.6],['nimbus',-3.3,5.8]],prop:'bag',line:['dao','I sang over a typhoon once. They were quieter.']}]},
      {do:'say',cast:[['dao','wings',0]],cue:'dark',lines:[
        ['vance','Ladies and gentlemen! Technical difficulties. Boats to Club Nimbus are on your left.'],
        ['bex','He’s done it. Main feed’s out. Generator’s hot, it needs water. Now!']]},
      {do:'soak',items:[[2.7,1.35,.3],[3.25,1.6,-.2],[2.15,1.75,.1]],props:['generator','amp','generator'],keep:true,y:0,height:.18,need:1.2,time:[70,60],
        text:'Cool the generators down before they give up',cast:[['dao','wings',0]],
        each:[null,['bex','It’s purring. One more.'],['bex','That’s cool enough. Breakers next, he’s flipped all four.']]},
      {do:'collect',items:[[-3.2,1.0],[0,2.9],[4.8,2.2],[2.9,5.0]],prop:'lever',keep:true,verb:'Throw the breaker',time:[60,48],text:'Throw the four breakers around the plaza',cast:[['dao','wings',0]],
        each:[['cj','I’ve got lights on the left.'],['dre','Drums are up. I’m playing something. Hurry.'],['kit','Projector’s back. One to go.']]},
      {do:'say',fact:['vance','poster'],lines:[['toni','Look at the front row. They’ve all got copies of that photo. He can’t slip away.']]},
      {do:'say',fact:['vance','security'],lines:[['toni','Security matched your picture. They’ve got a steward at every exit.']]},
      {do:'choose',to:[0,1.0],flag:'end',text:'Face Vance at the foot of the stage',
        cast:[['dao','wings',0],['vance',0,.95,south,'fold'],['nimbus3',-.32,.9,south,'fold'],['nimbus2',.32,.9,south,'fold']],
        lines:[['vance','You again. You know what a last song is worth? Everyone leaves happy. Nobody buys a boat.'],
          ['me','Step away from the switch.'],['vance','Gentlemen?']],
        options:[
          {label:'Play Kit’s tape',value:'tape',lines:[['me','Kit? Put it through the big speakers.'],['kit','With pleasure.']]},
          {label:'Roll up your sleeves',value:'fight',lines:[['me','Fine. The long way.'],['vance','Not the suit!']]}]},
      {do:'hold',if:['end','tape'],at:[0,1.45],radius:.45,seconds:7,text:'Let the crowd hear it',
        cast:[['dao','wings',0],['vance',0,.95,south,'cower'],['nimbus3',-.32,.9,south],['nimbus2',.32,.9,south]],
        lines:[['vance','“…on the last song, cut the power. No music, no party.”'],['vance','That’s— that could be anybody. That’s a very common voice.'],['low','It’s definitely you, mate.']]},
      {do:'brawl',if:['end','fight'],text:'Get Vance’s crew off the steps',cast:[['dao','wings',0]],foes:[['nimbus3',-.32,.9],['nimbus2',.32,.9],['vance',0,.95]],level:2},
      {do:'collect',items:[[.45,.72]],prop:'lever',keep:true,verb:'Bring back the lights',text:'Throw the main switch',cast:[['dao','wings',0]]},
      {do:'say',cue:'show',radio:false,cast:[['dao',0,1.15,0,'cheer'],['bex',.95,.95,0,'cheer']],lines:[
        ['dao','Good evening, island. It’s been a while. You got louder.'],
        ['cj','Listen to that. That’s nineteen sixty-eight.'],
        ['bex','Nobody’s on the boats. Not one person. He’s giving out free lemonade.'],
        ['noi','She still sings flat on the high part. Good. That’s how I know it’s her.'],
        ['dao','This last one’s for the courier.']]}
    ]}
];
export const byId=new Map(story.map(j=>[j.id,j]));
