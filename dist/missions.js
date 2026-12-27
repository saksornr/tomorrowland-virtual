// The story of Free Roam: three threads of jobs that meet in one last show.
// Only data lives here. job-steps.js knows how to play each kind of step.
//
// A step is {do:kind, text:objective, ...}. `at`, `to` and `of` take [x,z],
// a name from `places`, or a person. `time` is [seconds on foot, seconds
// with wheels]. `if:[flag,value]` plays a step only after that choice.
// `fact:[key,value]` reads a committed choice from an earlier job.
// Dialogue is [speaker, line]. {cj:for CJ|for anyone else} picks a wording.
import {lineTest,drumDebt,negatives,valves} from './missions-sound.js';
import {pattern,garden,classAct,colours} from './missions-style.js';
import {fares,intercept,testLoad} from './missions-street.js';
import {chairs,returnWire} from './missions-finale.js';
import {contracts} from './missions-contracts.js';
export {contracts};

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
  {id:'sound1',thread:'sound',title:'One Two, One Two',giver:'cj',reward:250,
    summary:'The left tower at MainStage is dead. Find the cable that rolled away.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'cj',lines:[
        ['cj','Left tower’s dead. My cable drum rolled all the way to Lantern Row.'],
        ['cj','Phone’s got the job. Follow the gold marker, bring me the drum or borrow a spare.']]},
      {do:'choose',checkpoint:'plan',to:'cj',flag:'cable',text:'Choose a cable',options:[
        {label:'Chase the runaway drum',value:'drum'},
        {label:'Borrow a spare at the tent',value:'spare'}]},
      {do:'collect',checkpoint:'spare',if:['cable','spare'],items:[places.tent],prop:'cable',verb:'Borrow the spare',text:'Get a spare cable at the security tent'},
      {do:'collect',checkpoint:'drum',if:['cable','drum'],items:[[4.4,4.9]],prop:'cable',verb:'Pick up the cable',text:'Find the yellow cable drum near Lantern Row'},
      {do:'deliver',checkpoint:'deliver',to:'patch',prop:'cable',text:'Take the cable to the patch box at MainStage'},
      {do:'hold',checkpoint:'testLine',at:'patch',seconds:8,text:'Hold the plug in while they test the line',lines:[
        ['cj','One two. One two.'],
        ['me','I can hear you from here.'],
        ['cj','So can the front row. Half of them just woke up.']]},
      ...lineTest,
      {do:'say',checkpoint:'payday',lines:[['cj','Check your balance. That’s cable money. Dre’s got another job on your phone.']]}
    ]},
  {id:'sound2',thread:'sound',title:'Wrong Drum',giver:'dre',reward:280,replayReward:0,needs:['sound1'],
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
        cast:[['nimbus',-.52,6.15,east],['june',.52,6.15,west,'cheer'],['tam',0,5.71,south,'cheer']],
        text:'Dance at the fountain. Hit four of eight arrows'},
      {do:'collect',checkpoint:'backstage',if:['drum','diversion'],items:[[-.5,6.42]],prop:'drum',verb:'Recover the drum',
        cast:[['nimbus',-.52,6.15,east,'cheer']],text:'Take the drum while the crew watches the dance'},

      {do:'deliver',checkpoint:'handoff',to:'dre',prop:'drum',text:'Bring the drum back to the gate',fragile:true,care:.7},
      {do:'say',checkpoint:'receipt',radio:false,lines:[
        ['dre','There she is. They tuned her. Who tunes a drum they stole?'],
        ['me','Is it bad?'],
        ['dre','It’s perfect. I’m so annoyed.']]},
      ...drumDebt
    ]},
  {id:'sound3',thread:'sound',title:'Clean Shot',giver:'toni',reward:235,needs:['sound2'],
    summary:'Clouds are turning up all over the site. Toni wants a face to go with them.',
    scene:[...pasted.slice(0,2)],
    steps:[
      {do:'talk',checkpoint:'briefing',to:'toni',lines:[
        ['toni','I’ve got forty pictures of stickers and none of the person sticking them.'],
        ['me','You want me to take it?'],
        ['toni','Two of the posters, then him. He holds court up by Lantern Row. Fill the frame, okay? Your feet are the zoom.']]},
      {do:'photo',checkpoint:'posters',text:'Photograph the Nimbus posters',shots:[
        {at:[.75,8.9],of:[1.25,8.9],name:'the poster',text:'Photograph the poster on the avenue',line:['toni','Good. Awful poster. Great light.']},
        {at:[2.5,4.2],of:[2.95,4.2],name:'the poster',text:'Photograph the poster by the fountain',line:['toni','That’s the same cloud. He paid for one cloud.']}]},
      {do:'goto',checkpoint:'lanterns',at:[3.9,5.4],text:'Find the man in the lilac suit near Lantern Row',cast:[['vance',4.35,4.75,2.4,'phone']]},
      {do:'photo',checkpoint:'portrait',text:'Photograph the man in the lilac suit',cast:[['vance',4.35,4.75,2.4,'phone']],shots:[
        {at:[4.0,5.25],of:[4.35,4.75],name:'him',text:'Photograph the man in the lilac suit',radius:.6,line:['vance','…no, the last song. Not before. After midnight they’ll swim to us.']}]},
      {do:'choose',checkpoint:'proofPlan',to:[4.35,4.75],flag:'vance',text:'Decide what to do with the picture',cast:[['vance',4.35,4.75,2.4,'fold']],lines:[
        ['vance','Did you just— is that a camera? Vance. Club Nimbus. You’ll want my left side.'],
        ['toni','Got it! Okay. Front page of the noticeboard, or straight to security?']],
        options:[
          {label:'Put it on the noticeboard',value:'poster',lines:[['me','Everyone should see this.'],['toni','Oh, he’s going to hate that. I’ll print it large.']]},
          {label:'Give it to security',value:'security',lines:[['me','Let security have it.'],['toni','Grown-up answer. A bit boring, but fine.']]}]},
      {do:'collect',checkpoint:'board',if:['vance','poster'],items:[places.board],verb:'Pin up the picture',text:'Pin the picture to the noticeboard on the avenue'},
      {do:'collect',checkpoint:'tent',if:['vance','security'],items:[places.tent],verb:'Hand over the picture',text:'Hand the picture in at the security tent'},
      {do:'say',checkpoint:'moustache',if:['vance','poster'],lines:[['toni','Three people have drawn a moustache on him. I didn’t even have to ask.']]},
      {do:'say',checkpoint:'radio',if:['vance','security'],lines:[['toni','They’ve got his face by the radio now. He won’t get backstage quietly.']]},
      ...negatives
    ]},
  {id:'sound4',thread:'sound',title:'Night Run',giver:'cj',reward:245,needs:['sound3'],
    summary:'A valve amp older than most of the crew has to cross the island in one piece, before the wrong one does.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'cj',lines:[
        ['cj','So the headliner only sings through one amp. Island Radio, nineteen sixty-eight. It’s on the East Pier.'],
        ['me','What’s the catch?'],
        ['cj','It’s glass and good intentions. And somebody in purple is carrying a fake one to the same door.'],
        ['cj','Whichever gets there first gets plugged in. Go fast. But, you know. Gently.']]},
      {do:'ride',checkpoint:'ride',near:[-1.05,10.05],kind:'cart',text:'Take the free cart or walk toward East Pier'},
      {do:'collect',checkpoint:'pickup',items:[[16.6,2.95]],prop:'amp',verb:'Pick up the amp',text:'Pick up the valve amp at the East Pier'},
      {do:'deliver',checkpoint:'deliver',to:'stage',prop:'amp',fragile:true,assist:{job:'street1',care:.5,time:[65,50],text:'Noi padded the amp and delayed the fake. Beat it to MainStage'},time:[50,38],text:'Get the amp to MainStage first. Gently',
        rival:{who:'nimbus3',prop:'amp',route:courier,line:'The fake got plugged in first'},broken:'That was the last valve'},
      {do:'hold',checkpoint:'warm',at:'stage',seconds:9,text:'Hold still while the valves warm up',lines:[
        ['cj','Give it a second. They glow before they talk.'],
        ['me','It’s humming.'],
        ['cj','That’s not a hum. That’s nineteen sixty-eight clearing its throat.']]},
      ...valves,
      {do:'say',checkpoint:'payday',lines:[['cj','She’s going to cry when she hears that. I might get there first.']]}
    ]},

  {id:'style1',thread:'style',title:'Something Blue',giver:'mali',reward:255,
    summary:'Eight blue crystals came off the finale costume between the gate and the fountain.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'mali',lines:[
        ['mali','Watch your shoes! Eight blue crystals bounced off my dress.'],
        ['mali','Follow the gold marks. I’ll pay you when I’ve counted all eight.']]},
      {do:'choose',checkpoint:'plan',to:'mali',flag:'gems',text:'Choose how to find the crystals',options:[
        {label:'Race the sweepers',value:'race'},
        {label:'Ask Mali to hold them back',value:'steady',lines:[['mali','I’ll keep them talking. You take your time.']]}]},
      {do:'collect',checkpoint:'gems',prop:'gem',time:[75,60],untimed:['gems','steady'],items:[[-.5,9.6],[.45,9.0],[-1.35,8.2],[-2.3,7.4],[-.2,7.7],[1.1,7.3],[.55,6.4],[-.9,6.15]],
        text:'Walk through eight blue crystals on the way to the fountain',
        each:[null,null,null,['mali','That’s half! Keep your eyes down.'],null,null,['mali','One more. There’s always one more.']]},
      {do:'deliver',checkpoint:'deliver',to:'mali',prop:'gem',text:'Bring the crystals back to the gate'},
      {do:'say',checkpoint:'count',radio:false,lines:[
        ['mali','Six, seven, eight. You counted? Nobody ever counts.'],
        ['me','I counted twice.'],
        ['mali','Just a minute. Seven little glints and one big one. Something’s wrong here.']]},
      ...pattern
    ]},
  {id:'style2',thread:'style',title:'Petal Rush',giver:'pim',reward:230,needs:['style1'],
    summary:'Flowers cut at five this morning, four arches, and very little time.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'pim',lines:[
        ['pim','These were cut at five this morning. They have a few good minutes left in them.'],
        ['me','And then?'],
        ['pim','Then they’re soup. Four garlands: the fountain, the west path, MainStage and Lantern Row.'],
        ['pim','Hold them like something that can hear you.']]},
      {do:'deliver',checkpoint:'blossoms',prop:'garland',stops:['fountain',[-5.5,5.6],'stage','lanterns'],time:[85,62],verb:'Hang the garland',text:'Hang the garlands before they wilt',
        each:[['pim','Oh, they stood up again. Go, go.'],['pim','Lower. No, that’s nice. Leave it.'],['pim','One left. I can feel it sulking.']]},
      {do:'deliver',checkpoint:'return',to:'pim',prop:'flowers',text:'Bring the last bunch back to the gate'},
      {do:'say',checkpoint:'verdict',radio:false,lines:[
        ['pim','One of them is upside down.'],
        ['me','Which one? I can go back.'],
        ['pim','Don’t you dare. It’s better than mine.']]},
      ...garden
    ]},
  {id:'style3',thread:'style',title:'Eight Counts',giver:'nara',reward:250,needs:['style2'],
    summary:'A crew in raincoats will not leave the dance floor. Out-dance them, or out-stubborn them.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'nara',lines:[
        ['nara','My class has the floor at six. The Drizzle has had it since noon.'],
        ['me','The Drizzle?'],
        ['nara','Three men in matching raincoats. It hasn’t rained in a month.'],
        ['nara','Ask nicely. Then dance. I’m not telling you what comes after dance.']]},
      {do:'goto',checkpoint:'floor',at:[7.5,1.1],text:'Go to the dance floor under the big screen',cast:[['low',7.5,.12,south],['drizzle',7.12,.3,south],['drizzle2',7.88,.3,south]]},
      {do:'choose',checkpoint:'plan',to:[7.5,.12],flag:'floor',text:'Get The Drizzle off the floor',cast:[['low',7.5,.12,south,'fold'],['drizzle',7.12,.3,south],['drizzle2',7.88,.3,south]],
        lines:[['low','Floor’s taken. Forecast says all night.'],['me','There’s a class at six.'],['low','Then beat us to it. Or try and move us.']],
        options:[
          {label:'Dance for it',value:'dance',lines:[['me','One round. Loser goes for a walk.'],['low','Oh, we like walks.']]},
          {label:'Move them',value:'fight',lines:[['me','Last chance. It’s a very nice raincoat.'],['low','Mind the raincoat!']]}]},
      {do:'dance',checkpoint:'dance',if:['floor','dance'],at:'floor',beats:20,level:1,need:.5,panel:'floor',text:'Step onto the dance floor'},
      {do:'brawl',checkpoint:'brawl',if:['floor','fight'],text:'Clear The Drizzle off the floor',foes:[['low',7.5,.12],['drizzle',7.12,.3]],level:1},
      {do:'say',checkpoint:'danceWin',if:['floor','dance'],radio:false,lines:[['low','Okay. That was wet. In a good way. Floor’s yours.']]},
      {do:'say',checkpoint:'fightWin',if:['floor','fight'],radio:false,lines:[['low','Fine! Fine. My hood’s inside out.']]},
      ...classAct,
      {do:'talk',checkpoint:'report',to:'nara',text:'Tell Nara the floor is free',lines:[
        ['nara','I heard. {nara:The whole gate heard.|I could hear the bass from here.}'],
        ['me','We’re clear. Mostly dry.'],
        ['nara','Good. Come back tomorrow. You drop your left shoulder and I can’t un-see it.']]}
    ]},
  {id:'style4',thread:'style',title:'Wet Paint',giver:'mali',reward:405,needs:['style3'],
    summary:'Wash away the clouds in disguise, draw a crowd or flush the paste from the service lane.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'mali',lines:[
        ['mali','Nimbus pasted clouds over my yellow. Flour paste. One good soaking and it slides right off.'],
        ['mali','I’ve got a cleaner’s coat, a dance crew and the keys to the sprinklers. Pick one.']]},
      {do:'choose',checkpoint:'plan',to:'mali',flag:'paint',text:'Choose how to clear the posters',options:[
        {label:'Wear the cleaner’s coat',value:'disguise'},
        {label:'Start a dance diversion',value:'dance'},
        {label:'Take the service lane',value:'lane'}]},
      {do:'collect',checkpoint:'coat',if:['paint','disguise'],items:[places.tent],verb:'Put on the coat',text:'Pick up the cleaner’s coat at the tent'},
      {do:'soak',checkpoint:'wash',if:['paint','disguise'],conceal:45,items:hoardings,prop:'hoarding',poster:'nimbus',y:.05,height:.22,need:1,
        text:'Wash off five posters. Spray or use a cup up close'},
      {do:'dance',checkpoint:'diversion',if:['paint','dance'],at:'floor',beats:12,level:1,need:.5,panel:'floor',
        cast:[['nimbus',7.1,.3,south],['june',7.9,.3,south,'cheer']],text:'Hit six arrows at the dance floor while Mali washes the avenue'},
      {do:'soak',checkpoint:'wings',if:['paint','dance'],items:hoardings.slice(2,4),prop:'hoarding',poster:'nimbus',y:.05,height:.22,
        text:'Wash the last two posters while Nimbus watches the dancers'},
      {do:'deliver',checkpoint:'valves',if:['paint','lane'],sprinklers:true,stops:[[-5.5,5.6],[-7.2,1.9],[-4,2.05]],verb:'Open the valve',
        text:'Follow the west service lane. Open three sprinkler valves'},
      {do:'hold',checkpoint:'flush',if:['paint','lane'],at:'patch',seconds:5,text:'Stay at the pump to flush the paste',
        lines:[['mali','It’s raining purple paper! Now get to my rack.']]},
      {do:'goto',checkpoint:'rack',at:[-2.4,1.9],text:'Get to the costume rack at MainStage'},
      {do:'protect',checkpoint:'defence',at:'rack',prop:'rack',angle:.4,seconds:46,every:7.5,rate:.13,who:['nimbus','nimbus2','nimbus3'],tool:'balloon',
        from:[[-4.9,2.5],[1.7,2.5],[-1.4,3.9],[-4.7,1.5]],text:'Keep the paint balloons away from the costumes',ruined:'The dress is purple now',
        lines:[['mali','They’ve got paint. Soak them, chase them, shout at them. Not the dress. Please not the dress.']]},
      {do:'say',checkpoint:'dress',lines:[['mali','Still white. You have no idea. {mali:She|My sister} would have cried on live radio.']]},
      ...colours
    ]},

  {id:'street1',thread:'street',title:'Soup’s On',giver:'noi',reward:260,
    summary:'Auntie Noi has three hot bowls and nobody with steady hands.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'noi',lines:[
        ['noi','Long legs. Good. Three bowls to deliver. Slow down at each gold ring.'],
        ['noi','Coins when you get back. You spill it, you wear it.']]},
      {do:'choose',checkpoint:'plan',to:'noi',flag:'soup',text:'Choose how to deliver the soup',options:[
        {label:'Borrow Noi’s scooter',value:'scooter'},
        {label:'Walk the bowls over',value:'walk'}]},
      {do:'ride',checkpoint:'ride',if:['soup','scooter'],near:[-8.3,1.9],kind:'scooter',text:'Take the free scooter or walk east to MainStage'},
      {do:'deliver',checkpoint:'soup',prop:'bowl',fragile:true,care:.8,stops:['crew',[4.9,2.3],[9.2,-5.0]],time:[110,70],text:'Deliver the soup while it’s hot',broken:'The soup is on your shoes',
        each:[['bex','Is that Noi’s? Put it down. Slowly. Nobody touch me for five minutes.'],['arun','Extra chilli? She remembered!'],['gus','I run a wheel for a living. This is the best thing that goes round.']]},
      ...fares,
      {do:'talk',checkpoint:'return',to:'noi',text:'Go back to Auntie Noi',lines:[
        ['noi','Bowls empty?'],
        ['me','They licked them.'],
        ['noi','Keep the change. Kit’s on your phone. Tell him to bring my bowls back.']]}
    ]},
  {id:'street2',thread:'street',title:'The Long Echo',giver:'kit',reward:340,needs:['street1'],
    summary:'Three quiet recordings on an island with five stages. Somebody else wants the tape.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'kit',lines:[
        ['kit','I’m collecting the sound of this place when nobody’s talking.'],
        ['me','How’s that going?'],
        ['kit','I have eleven seconds. Take the recorder. Three spots. Stand completely still, or all we’ll have is trousers.']]},
      {do:'hold',checkpoint:'fountain',record:'Sun Fountain',at:[0,2.75],seconds:7,quiet:true,prop:'recorder',text:'Stand still behind the fountain and record',noise:'Shh. That was your shoes'},
      {do:'hold',checkpoint:'waterfall',record:'west waterfall',at:[-3.2,1.0],seconds:7,quiet:true,prop:'recorder',text:'Record the west waterfall',noise:'Shh. That was your shoes',lines:[['kit','Hear the second splash? That’s the echo. It’s late, like me.']]},
      {do:'hold',checkpoint:'wheel',record:'Sky Wheel',at:[9.74,-5.4],seconds:7,quiet:true,prop:'recorder',text:'Record the Sky Wheel turning',noise:'Shh. That was your shoes',
        lines:[['vance','…on the last song, cut the power. No music, no party. Then we open the boat.'],['kit','Wait. Who was that? That’s not the wheel.']]},
      {do:'chase',checkpoint:'chase',who:'nimbus',prop:'recorder',route:getaway,pace:.47,text:'Get the recorder back!',away:'The tape is on a boat by now',
        lines:[['nimbus','I’ll take that, thanks!'],['kit','My echo! Get him!']]},
      {do:'deliver',checkpoint:'deliver',to:'kit',prop:'recorder',text:'Bring the recorder back to the gate'},
      {do:'say',checkpoint:'tape',radio:false,lines:[
        ['kit','“Cut the power on the last song.” He said it right into the good microphone.'],
        ['me','Who do we tell?'],
        ['kit','Bex. She runs the stage. And I’m keeping a copy, it’s a lovely recording.']]},
      ...intercept
    ]},
  {id:'street3',thread:'street',title:'Ramp Season',giver:'bex',reward:370,needs:['street2'],
    summary:'Smuggle in a spare generator with ramp jumps, a pier run or a favour from the crew.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'bex',lines:[
        ['bex','Vance has one switch. I want two generators. Security says one.'],
        ['bex','Give them a stunt show, bring it round by water or get the lunch crew in on it.']]},
      {do:'choose',checkpoint:'plan',to:'bex',flag:'generator',text:'Get the generator backstage',options:[
        {label:'Road · jump the ramps',value:'road'},
        {label:'Waterfront · boat or shore',value:'waterfront'},
        {label:'Crew · Noi’s lunch cart',value:'crew'}]},
      {do:'stunt',checkpoint:'ramps',if:['generator','road'],count:3,air:.42,text:'Jump three times at a marked ramp on foot or wheels',
        each:[['bex','One guard moving. More.'],['bex','That’s three of them. One more, make it ugly.'],['bex','Perfect. Horrible. They’re all coming to you.']]},
      {do:'lose',checkpoint:'escape',if:['generator','road'],stars:2,text:'Lead security away and lose them'},
      {do:'collect',checkpoint:'dock',if:['generator','waterfront'],items:[[20.25,3.01]],prop:'generator',verb:'Load the generator',
        text:'Load the generator at the end of East Pier'},
      {do:'goto',checkpoint:'crossing',if:['generator','waterfront'],at:[0,17.17],radius:.65,ashore:true,prop:'generator',
        text:'Dock at Sunrise Pier or walk along the shore to its tip'},
      {do:'deliver',checkpoint:'unload',if:['generator','waterfront'],prop:'generator',to:'crew',text:'Go ashore and take the generator to MainStage'},
      {do:'collect',checkpoint:'pass',if:['generator','crew'],unlessDone:'sound1',items:[places.tent],
        verb:'Sign for a crew pass',text:'No crew badge yet. Sign for a free day pass at the tent'},
      {do:'talk',checkpoint:'favour',if:['generator','crew'],to:'noi',text:'Show your pass to Noi. Her crew can hide the generator',
        lines:[['noi','You fed my crew. Now they’ll push. Take the starter to Bex. No jumping.']]},
      {do:'deliver',checkpoint:'starter',if:['generator','crew'],prop:'cable',to:'crew',text:'Carry the starter while Noi’s crew moves the generator',
        cast:[['arun','crew',south,'wave']]},
      {do:'talk',checkpoint:'ready',to:'bex',text:'Meet Bex at MainStage',lines:[
        ['bex','It’s in. It’s under a tarp marked “flowers”. Now we just need a singer.']]},
      ...testLoad
    ]},

  {id:'finale',thread:'finale',title:'The Last Set',giver:'bex',reward:1000,replayReward:400,needs:['sound4','style4','street3'],
    summary:'The biggest crowd of the year, one singer who has not sung in years, and a man with his hand on the plug.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'bex',lines:[
        ['bex','Right. Biggest crowd I’ve ever had, and Vance just waved at me.'],
        ['me','Who’s the headliner?'],
        ['bex','Khun Dao. The voice of Island Radio, every night for nineteen years. She stopped the day the mast went dark.'],
        ['bex','She’s at Sunrise Pier. Walk her in. And don’t let anybody sell her a lemonade.']]},
      ...chairs,
      {do:'goto',checkpoint:'pier',at:[.05,12.45],text:'Meet Khun Dao at Sunrise Pier',cast:[['dao',.12,12.75,0]]},
      {do:'talk',checkpoint:'dao',to:'dao',cast:[['dao',.12,12.75,0]],lines:[
        ['dao','You’re my security? You’re very thin.'],
        ['me','I’m more of a courier.'],
        ['dao','Better. Couriers arrive.'],
        ['dao','Walk with me. Not too fast. I want to hear if they still know the words.']]},
      {do:'escort',checkpoint:'escort',who:'dao',from:[.12,12.75],to:'wings',keep:true,pace:.29,text:'Walk Khun Dao to MainStage',warn:'Keep the salesmen away from her',failed:'She turned around and went home',
        trouble:[
          {near:[0,9.6],pests:[['nimbus',-1.7,8.9],['nimbus2',1.6,8.6]],prop:'bag',line:['nimbus2','Madam! A V.I.P. lemonade?']},
          {near:[-1.7,4.6],pests:[['nimbus3',-2.6,2.6],['nimbus',-3.3,5.8]],prop:'bag',line:['dao','I sang over a typhoon once. They were quieter.']}]},
      {do:'say',checkpoint:'blackout',cast:[['dao','wings',0]],cue:'dark',lines:[
        ['vance','Ladies and gentlemen! Technical difficulties. Boats to Club Nimbus are on your left.'],
        ['bex','He’s done it. Main feed’s out. Generator’s hot, it needs water. Now!']]},
      {do:'choose',checkpoint:'help',to:'wings',cast:[['dao','wings',0]],flag:'backup',text:'Choose who runs backup power',options:[
        {label:'Call the front row',value:'crowd',fact:['vance','poster'],lines:[['toni','They recognise him from the board! Two bucket lines coming your way. You cool the last unit.']]},
        {label:'Call security',value:'guards',fact:['vance','security'],lines:[['steward','Your photo got us here. We’ll cover the three outer breakers. You take the plaza.']]},
        {label:'Run backup alone',value:'solo',lines:[['me','I know the rig. Three hot boxes, four breakers. Keep Dao ready.']]}]},
      {do:'soak',checkpoint:'cool',items:[[2.7,1.35,.3],[3.25,1.6,-.2],[2.15,1.75,.1]],props:['generator','amp','generator'],keep:true,y:0,height:.18,need:1.2,time:[70,60],
        help:'crowd',text:'Cool three units. Spray or use a cup up close',cast:[['dao','wings',0]]},
      {do:'collect',checkpoint:'breakers',cue:'backup',items:[[0,2.9],[-3.2,1.0],[4.8,2.2],[2.9,5.0]],prop:'lever',keep:true,verb:'Throw the breaker',time:[60,48],
        help:'guards',text:'Throw the four breakers around the plaza',cast:[['dao','wings',0]]},
      ...returnWire,
      {do:'choose',checkpoint:'confront',to:[0,1.0],flag:'end',text:'Face Vance at the foot of the stage',
        cast:[['dao','wings',0],['vance',0,.95,south,'fold'],['nimbus3',-.32,.9,south,'fold'],['nimbus2',.32,.9,south,'fold']],
        lines:[['vance','You again. You know what a last song is worth? Everyone leaves happy. Nobody buys a boat.'],
          ['me','Step away from the switch.'],['vance','Gentlemen?']],
        options:[
          {label:'Play Kit’s tape',value:'tape',lines:[['me','Kit? Put it through the big speakers.'],['kit','With pleasure.']]},
          {label:'Roll up your sleeves',value:'fight',lines:[['me','Fine. The long way.'],['vance','Not the suit!']]}]},
      {do:'hold',checkpoint:'tape',if:['end','tape'],at:[0,1.45],radius:.45,seconds:7,text:'Let the crowd hear it',
        cast:[['dao','wings',0],['vance',0,.95,south,'cower'],['nimbus3',-.32,.9,south],['nimbus2',.32,.9,south]],
        lines:[['vance','“…on the last song, cut the power. No music, no party.”'],['vance','That’s— that could be anybody. That’s a very common voice.'],['low','It’s definitely you, mate.']]},
      {do:'brawl',checkpoint:'fight',if:['end','fight'],text:'Get Vance’s crew off the steps',cast:[['dao','wings',0]],foes:[['nimbus3',-.32,.9],['nimbus2',.32,.9],['vance',0,.95]],level:2},
      {do:'collect',checkpoint:'switch',items:[[.45,.72]],prop:'lever',keep:true,verb:'Bring back the lights',text:'Throw the main switch',cast:[['dao','wings',0]]},
      {do:'say',checkpoint:'show',cue:'show',radio:false,cast:[['dao',0,1.15,0,'cheer'],['bex',.95,.95,0,'cheer']],lines:[
        ['dao','Good evening, island. It’s been a while. You got louder.'],
        ['cj','Listen to that. That’s nineteen sixty-eight.'],
        ['bex','Nobody’s on the boats. Not one person. He’s giving out free lemonade.'],
        ['noi','She still sings flat on the high part. Good. That’s how I know it’s her.'],
        ['dao','This last one’s for the courier.']]},
      {do:'say',checkpoint:'chorus',if:['backup','crowd'],radio:false,
        cast:[['dao',0,1.15,south,'wave'],['june',-.4,1.45,0,'cheer'],['tam',.4,1.45,0,'cheer']],
        lines:[['toni','They’ve turned the posters over. Look what they wrote.'],['dao','“One more.” All right, front row. You take the first verse.']]},
      {do:'say',checkpoint:'salute',if:['backup','guards'],radio:false,
        cast:[['dao',0,1.15,south,'cheer'],['steward',-.4,1.45,0,'wave'],['patrol',.4,1.45,0,'cheer']],
        lines:[['steward','All exits clear. Permission to leave my post?'],['dao','Granted. Officer Lek, give that man a dance.']]},
      {do:'say',checkpoint:'encore',if:['backup','solo'],radio:false,
        cast:[['dao',0,1.15,south,'wave']],
        lines:[['bex','One pair of hands. Four breakers. Take a bow.'],['dao','Just you and me, courier. Leave one light on. I’ll sing us home.']]}
    ]}
];
export const byId=new Map([...story,...contracts].map(j=>[j.id,j]));

// The phone, the step and checkpoint validation must agree on who can help.
export const optionsFor=(step,flags,routes)=>step.options.filter(o=>
  !o.fact||flags[o.fact[0]]===o.fact[1]||routes?.has(o.fact.join('=')));
