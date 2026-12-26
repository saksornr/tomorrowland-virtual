const south=Math.PI;
export const fares=[
  {do:'talk',checkpoint:'fare',to:'gus',cast:[['gus',9.3,-5.23,south,'hold']],text:'Find out what Gus left in his bowl',lines:[
    ['gus','Keep the ticket. They’re paying the crew with them.'],
    ['me','A ride on your wheel?'],['gus','A ride home. Departure at midnight.'],
    ['me','That’s before the last set.'],['gus','You see my problem. I’m still turning at two.']]},
  {do:'catch',checkpoint:'ticket',prop:'flyers',route:[[9.25,-5.18],[8.8,-3.26],[9.3,-1],[8.65,1.23],[7.5,2.25]],
    text:'Catch the ticket in the wheel’s slipstream'},
  {do:'talk',checkpoint:'booth',to:'arun',cast:[['arun',7.5,2.23,south,'phone']],lines:[
    ['arun','Nobody sold you that. The real last boat has a stamp. A little fish.'],
    ['me','I’ve got a little cloud.'],['arun','Then you’re spending the night on a very expensive deck.'],
    ['noi','Bring me the man selling them. He still owes for lunch.']]},
  {do:'choose',checkpoint:'farePlan',to:[7.5,2.23],flag:'fare',text:'Find the ticket man',options:[
    {value:'bait',label:'Pose as a ticket buyer'},{value:'line',label:'Follow the queue to the box office'}]},
  {do:'sneak',checkpoint:'bait',if:['fare','bait'],conceal:16,coat:'Visitor lanyard',to:[12.25,3.1],eyes:[[9.2,2.4],[11.6,3.6]],
    text:'Pass the queue in disguise. Freeze on red'},
  {do:'photo',checkpoint:'seller',if:['fare','bait'],cast:[['sticky',13.64,3.75,south,'phone']],
    shots:[{at:[13.2,4.04],of:[13.64,3.75],name:'the seller',text:'Catch the seller taking an order'}]},
  {do:'say',checkpoint:'denial',if:['fare','bait'],lines:[['sticky','That’s my twin.'],['me','He’s wearing your soup.']]},
  {do:'race',checkpoint:'line',if:['fare','line'],route:[[8.36,2.34],[10.49,3.59],[12.25,3.1],[13.64,3.75]],
    text:'Trace the ticket queue through the gates to Tidal'},
  {do:'talk',checkpoint:'clerk',if:['fare','line'],to:'june',cast:[['june',13.64,3.75,south,'wave']],lines:[
    ['june','One ticket for every bowl. That was the deal.'],
    ['me','Did the ticket man eat here?'],['june','He took his to go. There he goes.']]},
  {do:'chase',checkpoint:'change',retryAt:[13.64,3.75],who:'sticky',route:[[12.45,3.47],[11.49,3.59],[8.36,2.34],[7.89,2.16],[4.76,2.16],[1.64,2.16]],
    prop:'bag',pace:.4,text:'Run down the seller before he gets away'},
  {do:'talk',checkpoint:'refund',to:'sticky',cast:[['sticky',11.59,4.24,south,'cower']],text:'Get an answer at the ticket kiosk',lines:[
    ['sticky','I only print them. The man at the market pays me.'],
    ['me','With what?'],['sticky','Tickets.'],
    ['noi','Oh, love. Bring him in for something hot.']]},
  {do:'escort',checkpoint:'safe',who:'sticky',from:[11.59,4.24],to:[6.98,9.26],pace:.35,text:'Bring the seller to the Afterglow canteen'},
  {do:'talk',checkpoint:'canteen',to:'tam',cast:[['tam',6.98,9.26,south,'hold']],lines:[
    ['tam','One bowl. He’s written a name on the napkin.'],
    ['me','Vance.'],['tam','That’s not a name. That’s a tab.'],
    ['noi','I’ve got an older one with the same name. Try my old stall.']]},
  {do:'weave',checkpoint:'receipts',route:[[6.98,9.26],[4.96,10.28],[2.65,9.06],[.2,10.06],[-2.2,8.6],[-5.42,7.55]],
    prop:'bowl',thread:'flyers',text:'Match the bowl stamps along the old market trail'},
  {do:'talk',checkpoint:'old',to:'vera',cast:[['vera',-5.42,7.55,south,'phone']],lines:[
    ['vera','Vance. Three bowls every Friday for nineteen years.'],
    ['me','Who ate the other two?'],['vera','A singer and a man from the ferry. Same table every week.']]},
  {do:'marks',checkpoint:'table',items:[[-6.08,5.83],[-7.59,2.34],[-8.64,2.24]],prop:'bowl',names:['the singer','the ferryman','Vance'],
    order:[0,1,2],text:'Trace the old seating plan by the gold rings'}
];

export const intercept=[
  {do:'say',checkpoint:'bleed',lines:[
    ['kit','Play the silence before he speaks.'],['me','The bit with no sound?'],
    ['kit','Exactly. There’s a cash register. And a little bell after it.'],
    ['me','I thought we were at the wheel.'],['kit','We were. Somebody piped his call in.']]},
  {do:'tune',checkpoint:'bell',at:[-5.5,7.6],of:[-9.8,9.3],signal:'Register bell',prop:'recorder',
    text:'Set the recorder at the market and trace the bell',verb:'Play back the register tape'},
  {do:'talk',checkpoint:'operator',to:'vera',cast:[['vera',-9.8,9.3,south,'phone']],lines:[
    ['vera','This is a switchboard. That’s the line to the wheel. That’s the line to the old studio.'],
    ['me','And that’s a cash register.'],['vera','Local calls are free. The yacht is long distance.']]},
  {do:'deduce',checkpoint:'caller',at:[-9.8,9.3],text:'Which call made the register ring?',answers:[
    ['The studio','Both studios are local'],['The wheel','No charge on the island'],['The yacht']]},
  {do:'choose',checkpoint:'splice',to:[-9.8,9.3],flag:'broadcast',text:'What goes on the recording?',options:[
    {value:'raw',label:'Keep the entire call'},{value:'edit',label:'Cut out the operator’s voice'}]},
  {do:'sneak',checkpoint:'raw',if:['broadcast','raw'],eyes:[[-7.4,8.2],[-6.13,6.25],[-6.05,3.78]],prop:'recorder',to:[-8.64,2.24],
    text:'Slip the original past the listeners. Freeze on red',free:{venue:'grove',eyes:[],text:'Grove is free. Take the original to the radio booth'}},
  {do:'say',checkpoint:'witness',if:['broadcast','raw'],lines:[['vera','That’s me on the tape. I sound exactly like my mother.']]},
  {do:'circuit',checkpoint:'edit',if:['broadcast','edit'],items:[[-9.8,9.3],[-8.5,8.65],[-6,7.4]],links:[6,5,1],goal:3,
    text:'Keep voice A and bell B. Mute Vera on C'},
  {do:'deliver',checkpoint:'cut',if:['broadcast','edit'],prop:'record',to:[-8.64,2.24],text:'Bring the edited reel to the radio booth'},
  {do:'say',checkpoint:'silence',if:['broadcast','edit'],lines:[['vera','You cut me out. First time I’ve enjoyed that.']]},
  {do:'talk',checkpoint:'masts',to:'bo',cast:[['bo',-8.64,2.24,south,'hold']],lines:[
    ['bo','You can hear the yacht from here. Take an end. Keep the aerial level.'],
    ['me','How will I know?'],['bo','I’ll stop shouting.']]},
  {do:'span',checkpoint:'aerial',route:[[-8.64,2.24],[-7.76,2.22],[-7.59,2.34],[-4.72,2.59],[-1.45,2.45],[1.78,2.49],[4.91,2.7]],
    offset:.28,text:'Carry the other end of Bo’s aerial. Stay in the gold ring'},
  {do:'say',checkpoint:'channel',lines:[
    ['dao','“…if he’d just ask me, I’d do it.”'],['me','Who’s that?'],
    ['bo','She used to bring the whole harbour to a stop. That’s Dao.'],
    ['kit','Who’s she talking to?'],['bo','Apparently, me. I should answer.']]},
  {do:'photo',checkpoint:'reply',cast:[['bo',4.91,2.7,south,'wave']],
    shots:[{at:[4.33,2.67],of:[4.91,2.7],name:'Bo',text:'Send Dao a picture of the man who picked up'}]},
  {do:'race',checkpoint:'window',time:42,route:[[3.74,5.28],[2.72,7.17],[.08,8.21],[-1.26,10.4]],
    text:'Stay inside the relay gates until Kit gets the reply'},
  {do:'talk',checkpoint:'answer',to:'kit',lines:[
    ['kit','She’s sent back a photograph of a chair.'],['me','Is that good?'],
    ['bo','That’s a yes. It’s my chair.']]}
];

export const testLoad=[
  {do:'say',checkpoint:'silence',lines:[
    ['me','It’s quiet.'],['bex','It’s a generator. It shouldn’t be quiet.'],
    ['arun','Somebody’s taken the starter battery out. They’ve put a cake in instead.'],
    ['bex','Try the cart horn. If the mic picks it up, we can trace the feed.']]},
  {do:'soundcheck',checkpoint:'mic',from:[2.35,2.17],to:[6.4,2.17]},
  {do:'talk',checkpoint:'horn',to:'arun',cast:[['arun',6.4,2.17,south,'phone']],text:'Check the horn reading with Arun',lines:[
    ['arun','The meter jumped on that horn. The battery’s moving.'],
    ['me','In a cart?'],['arun','No engine noise. Listen to those little wheels.']]},
  {do:'follow',checkpoint:'battery',retryAt:[6.4,2.17],who:'nimbus3',prop:'trolley',load:'crate',pace:.29,near:.55,
    route:[[7.75,2.16],[8.36,2.34],[11.49,3.59,1.3],[12.99,2.91],[16.11,2.91],[16.41,2.99]],
    text:'Follow the little wheels to East Pier. Stop when he looks back'},
  {do:'identify',checkpoint:'cargo',at:[16.41,2.99],who:'bo',people:[['tam',16.33,3.16,'hat'],['bo',17.3,2.58,'crate'],['june',16.67,2.5,'flowers']],
    text:'Find the porter carrying a black flight case',hint:'Bo has the case near the pier steps'},
  {do:'talk',checkpoint:'borrow',to:'bo',cast:[['bo',17.3,2.58,south,'hold']],lines:[
    ['bo','You’ve come about the cake.'],['me','The battery.'],
    ['bo','It’s running the dock lights. The boat took our plug with it.'],
    ['bex','I need those lights. Dao needs to see where to land.']]},
  {do:'choose',checkpoint:'load',flag:'load',to:[17.3,2.58],text:'Keep a light on at the pier',options:[
    {value:'cart',label:'Use the cart battery'},{value:'flags',label:'Signal with glow flags'}]},
  {do:'deliver',checkpoint:'cart',if:['load','cart'],prop:'cable',fragile:true,to:[12.25,3.1],text:'Carry the lead to the Tidal parking bay'},
  {do:'circuit',checkpoint:'parallel',if:['load','cart'],items:[[12.25,3.1],[10.47,3.58],[8.6,2.3]],goal:5,links:[3,6,4],
    text:'Join the outside terminals. Leave B dark'},
  {do:'say',checkpoint:'headlamps',if:['load','cart'],lines:[['arun','The pier lights work. So do all the indicators.']]},
  {do:'race',checkpoint:'flags',retryAt:[17.3,2.58],if:['load','flags'],time:33,route:[[16.11,2.91],[12.99,2.91],[11.49,3.59],[8.36,2.34]],
    text:'Light the beacon trail before the ferry turns'},
  {do:'dance',checkpoint:'semaphore',if:['load','flags'],at:'floor',panel:'floor',beats:12,need:.5,text:'Send the landing signal. Hit six arrows'},
  {do:'say',checkpoint:'reply',if:['load','flags'],lines:[['bo','She flashed back. Either “thank you” or “nice trousers”.']]},
  {do:'sneak',checkpoint:'return',prop:'crate',to:[1.6,2.16],eyes:[[6.5,2.35],[4.15,2.68],[2.5,1.84]],
    text:'Bring the battery past security. Freeze on red',free:{venue:'afterglow',conceal:22,coat:'Afterglow overalls',text:'Pass the guards. Freeze on red'}},
  {do:'talk',checkpoint:'start',to:'bex',lines:[
    ['bex','We have ignition. And a note. “Charge for one song only.”'],
    ['me','That all?'],['bex','We’ll borrow power from the front row. Get them to stamp on the pads.']]},
  {do:'marks',checkpoint:'stamp',prop:'lever',items:[[1.2,2.45],[2,4.5],[.34,6.4],[-1.8,5.45],[-1.2,2.65]],names:['bass','snare','kick','clap','lights'],
    order:[0,1,2,3,4],text:'Teach the crowd the power step'},
  {do:'protect',checkpoint:'loadTest',at:[-1.2,2.65],prop:'generator',seconds:33,every:6.5,rate:.14,who:['nimbus','nimbus2'],tool:'balloon',
    from:[[-4.7,2.57],[1.58,2.38],[-3.6,4.6]],text:'Chase away the saboteurs during the load test',
    lines:[['bex','That’s enough charge. Keep those balloons off it!']]},
  {do:'say',checkpoint:'cake',lines:[
    ['bex','We can run the house lights. We can run the stage. We can’t run both.'],
    ['me','What about the cake?'],['arun','We’ve managed the cake.']]}
];
