// Side work appears on the phone after a thread's introduction. Each job
// stands alone, including its own second act on a replay.
const south=Math.PI;
export const contracts=[
  {id:'sound5',contract:true,thread:'sound',title:'Dead Air',giver:'kit',needs:['sound1'],reward:85,
    summary:'Track a pirate transmitter. Decide who gets the frequency.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'kit',lines:[
        ['kit','Someone’s selling boat tickets on my weather report.'],
        ['me','What’s the forecast?'],
        ['kit','Two for one. Take this meter. It wakes up at the market.']]},
      {do:'tune',checkpoint:'bearing',at:[-5.5,9.1],of:[-9.6,8.6],signal:'Pirate radio',prop:'speaker',
        text:'Switch on at Sunset Market. Follow the bearing',verb:'Open the transmitter'},
      {do:'choose',checkpoint:'frequency',to:[-9.6,8.6],flag:'transmitter',text:'Who gets the frequency?',
        cast:[['vera',-9.7,8.6,0,'phone']],lines:[
          ['vera','I read the ferry times. Nimbus buys the gaps.'],
          ['kit','There are no gaps. She’s reading them over me.']],
        options:[{value:'weather',label:'Cut the pirate feed'},{value:'ferry',label:'Share the hour with Vera'}]},
      {do:'deliver',checkpoint:'seize',retryAt:[-9.6,8.6],if:['transmitter','weather'],prop:'fuse',to:'tent',time:[46,39],
        text:'Get the fuse to security before the next advert'},
      {do:'say',checkpoint:'forecast',if:['transmitter','weather'],lines:[['kit','Wind from the west. No promotional code.']]},
      {do:'circuit',checkpoint:'split',if:['transmitter','ferry'],items:[[-9.7,8.6],[-8.6,8.5],[-7.5,8.7]],
        links:[3,7,6],goal:5,text:'Split the hour'},
      {do:'say',checkpoint:'bulletin',if:['transmitter','ferry'],lines:[['vera','Weather on the hour. Sailings on the half. Tickets at the pier, thanks.']]}
    ]},
  {id:'sound6',contract:true,thread:'sound',title:'Ship to Shore',giver:'cj',needs:['sound2'],reward:105,
    summary:'Run a live ferry relay. Choose a landing for the first broadcast.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'cj',lines:[
        ['cj','Our floating studio has a range of about one umbrella. Sail through the gold buoy.'],
        ['me','Then what?'],
        ['cj','Take the relay ashore. Whichever pier you pick gets the first slot.']]},
      {do:'choose',checkpoint:'slot',to:'cj',flag:'relay',text:'Pick a broadcast pier',options:[
        {value:'east',label:'East · the deckhands'},{value:'sunrise',label:'Sunrise · the night crew'}]},
      {do:'ferry',checkpoint:'eastbound',if:['relay','east'],from:0,to:2,at:[12,17],line:['arun','East Pier here. We can hear your engine.']},
      {do:'dance',checkpoint:'deck',if:['relay','east'],at:[19.9,2.96],beats:8,need:.5,
        cast:[['arun',20,3.21,south,'cheer']],text:'Catch four arrows for the deckhands’ opening'},
      {do:'say',checkpoint:'live',if:['relay','east'],lines:[['cj','First ever tap solo in gumboots. We’re keeping that.']]},
      {do:'ferry',checkpoint:'homebound',if:['relay','sunrise'],from:2,to:0,at:[20,10],line:['bo','Sunrise calling. Don’t let the gulls in.']},
      {do:'photo',checkpoint:'crew',if:['relay','sunrise'],cast:[['bo',.28,15.8,south,'wave'],['june',-.1,15.8,south,'wave']],
        shots:[{at:[.05,16.45],of:[.05,15.8],name:'the crew',text:'Take the night crew’s first cover photo'}]},
      {do:'say',checkpoint:'cover',if:['relay','sunrise'],lines:[['bo','Put us on the sleeve. Our mums still buy records.']]}
    ]},
  {id:'style5',contract:true,thread:'style',title:'Lost Property',giver:'mali',needs:['style1'],reward:80,
    summary:'Trace a costume swap. Settle the argument about the hat.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'mali',lines:[
        ['mali','Three people signed for one costume. I need the one with a hat.'],
        ['me','What if they’re wearing it?'],
        ['mali','It’s a hat for a wheel. They’ll be carrying it. Try Bloom.']]},
      {do:'identify',checkpoint:'wardrobe',at:[-8.6,8.48],people:[['vera',-9.4,8.5,'bag'],['june',-8.6,9.4,'umbrella'],['tam',-7.6,8.45,'hat']],
        who:'tam',text:'At Bloom, ask the person carrying a hat',hint:'Tam has the hat. Look east of the flags'},
      {do:'choose',checkpoint:'fit',to:[-7.6,8.45],flag:'costume',text:'Where does the hat go?',
        cast:[['tam',-7.6,8.45,south,'hold']],lines:[
          ['tam','The wheel said it was too small. I tried it on the market sign.'],
          ['mali','He’s right. I measured the wrong wheel.']],
        options:[{value:'mend',label:'Resize it for the wheel'},{value:'lend',label:'Let the market wear it'}]},
      {do:'deliver',checkpoint:'mend',if:['costume','mend'],to:[9.74,-5.4],prop:'hat',fragile:true,care:.65,text:'Take the new brim to the wheel intact'},
      {do:'say',checkpoint:'crown',if:['costume','mend'],lines:[['gus','A sun hat for the sunniest seat. I’ll wear it till she stops.']]},
      {do:'catch',checkpoint:'wind',if:['costume','lend'],prop:'hat',route:[[-7.4,8.4],[-6.1,8.4],[-5.5,7.45],[-4.6,7.5]],text:'Catch the hat before the market loses it'},
      {do:'say',checkpoint:'sign',if:['costume','lend'],lines:[['tam','We’ll put a chin strap on the sign.']]}
    ]},
  {id:'style6',contract:true,thread:'style',title:'Light Feet',giver:'nara',needs:['style2'],reward:90,
    summary:'Lead a lantern parade through the sprinklers. Choose the last dance.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'nara',lines:[
        ['nara','June and Tam are carrying paper lanterns. The sprinklers are on a timer.'],
        ['me','When do they stop?'],['nara','November. Keep the line together and clear of the red rings.']]},
      {do:'choose',checkpoint:'parade',to:'nara',flag:'parade',text:'Choose the parade route',options:[
        {value:'arch',label:'Under the Afterglow arch'},{value:'pool',label:'Around the fountain'}]},
      {do:'procession',checkpoint:'arch',if:['parade','arch'],people:[['june',1.1,10.7],['tam',1.25,10.89]],prop:'star',
        route:[[2.7,9.1],[4.65,9.8],[6.98,9.26]],sprays:[[3.43,9.86],[5.8,9]],text:'Lead the lights to Afterglow. Avoid red rings'},
      {do:'dance',checkpoint:'waltz',if:['parade','arch'],at:[6.98,9.26],beats:10,need:.5,text:'Open the lantern dance. Hit five arrows'},
      {do:'say',checkpoint:'glow',if:['parade','arch'],lines:[['june','The arch just bowed back.']]},
      {do:'procession',checkpoint:'pool',if:['parade','pool'],people:[['june',1.1,10.7],['tam',1.25,10.89]],prop:'star',
        route:[[-1.24,8.8],[-1.6,6],[0,6.4]],sprays:[[-.4,8],[.85,6.4]],text:'Lead the lights to the pool. Avoid red rings'},
      {do:'photo',checkpoint:'reflection',if:['parade','pool'],cast:[['june',-.37,6.2,south,'cheer'],['tam',.38,6.25,south,'cheer']],
        shots:[{at:[0,6.8],of:[0,6],name:'the pool',text:'Frame the last dance against the water'}]},
      {do:'say',checkpoint:'double',if:['parade','pool'],lines:[['tam','Two lanterns in the air. Two for the fish.']]}
    ]},
  {id:'street4',contract:true,thread:'street',title:'All Ashore',giver:'bex',needs:['street1'],reward:95,
    summary:'Evacuate Sunrise Pier before the wash. Decide who goes first.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'bex',lines:[
        ['bex','The ferry’s coming in sideways. Again. Clear Sunrise Pier.'],
        ['me','How many out there?'],['bex','Two porters and the last balloon seller on the island.']]},
      {do:'talk',checkpoint:'signal',to:'patrol',cast:[['patrol',0,16.55,0,'wave']],text:'Find Officer Lek on the pier',lines:[
        ['patrol','One exit. You lead one party, I’ll take the rest. Mind the salesmen.']]},
      {do:'choose',checkpoint:'priority',to:[0,16.55],flag:'evacuation',text:'Pick your party',options:[
        {value:'porters',label:'Clear the porters’ lane'},{value:'vendor',label:'Shield the balloon seller'}]},
      {do:'evacuate',checkpoint:'clear',if:['evacuation','porters'],party:['arun','bo'],prop:'bag',name:'the porters'},
      {do:'say',checkpoint:'dry',if:['evacuation','porters'],lines:[['arun','Dry socks. That’s all I asked for.']]},
      {do:'evacuate',checkpoint:'signalVendor',if:['evacuation','vendor'],party:['ploy'],prop:'balloon',name:'Ploy'},
      {do:'escort',checkpoint:'vendor',if:['evacuation','vendor'],who:'ploy',from:[0,12.4],to:'board',
        trouble:[{near:[0,12.4],pests:[['nimbus',-1,11.1],['nimbus2',1.1,11.35]],prop:'bag',line:['ploy','They’re trying to sell me a raft.']},
          {near:[0,10],pests:[['nimbus3',1.8,9.4]],prop:'bag'}],
        text:'Get Ploy to the noticeboard',warn:'Run at the salesmen to clear the way'},
      {do:'say',checkpoint:'safe',if:['evacuation','vendor'],lines:[['ploy','I gave Lek a balloon. He’s tied it to his whistle.']]}
    ]},
  {id:'street5',contract:true,thread:'street',title:'Closing Time',giver:'noi',needs:['street2'],reward:115,
    summary:'Clear a path for the night market convoy. Pick the last kitchen to close.',
    steps:[
      {do:'talk',checkpoint:'briefing',to:'noi',lines:[
        ['noi','Time to pack up. My boys have the carts. You have the road.'],
        ['me','What’s on it?'],['noi','Yesterday’s carts, mostly. Go to the west lane.']]},
      {do:'goto',checkpoint:'rolling',at:[-7.2,1.9],text:'Join the porters in the west lane'},
      {do:'choose',checkpoint:'kitchen',to:[-7.2,1.9],flag:'convoy',text:'Who serves the last bowls?',options:[
        {value:'market',label:'Sunset Market'},{value:'stage',label:'MainStage crew'}]},
      {do:'convoy',checkpoint:'closing',if:['convoy','market'],route:[[-7.2,1.9],[-5.5,5.6],[-6.25,7.4],[-8.6,8.48]],
        blocks:[[-5.5,5.6],[-6.25,7.4]],text:'Sprint ahead and lift the crates before the carts arrive'},
      {do:'say',checkpoint:'market',if:['convoy','market'],lines:[['noi','The traders ate standing up. That’s how you know it’s good.']]},
      {do:'convoy',checkpoint:'supper',if:['convoy','stage'],route:[[-7.2,1.9],[-4.7,2.59],[-1.45,2.45],[1.6,.9]],
        blocks:[[-4.7,2.59],[-1.45,2.45]],text:'Sprint ahead and lift the crates before the carts arrive'},
      {do:'say',checkpoint:'stage',if:['convoy','stage'],lines:[['noi','The crew saved me a seat. I’ve been here eleven years. First seat.']]}
    ]}
];
