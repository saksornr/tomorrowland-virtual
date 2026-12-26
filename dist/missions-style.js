// Mali's crystals are marks on a stage plan. Vance has been buying
// the colours one by one to cover up the exits.
const south=Math.PI;
export const pattern=[
  {do:'say',checkpoint:'prism',lines:[
    ['mali','Wait. This stone’s got a hole in it.'],
    ['me','It’s a bead.'],['mali','It’s a lens. Put it over the back of your pass.'],
    ['me','A little blue arrow.'],['mali','{pim:You printed those. Remind me where they point?|Pim used to print those. Ask her what they point at.}']]},
  {do:'talk',checkpoint:'printer',to:'pim',lines:[
    ['pim','Those are marks for a quick change. Blue for the seam, gold for the hem.'],
    ['me','What’s changing?'],['pim','Go to Sunset Market. Follow the stitch. Don’t tread on your own work.']]},
  {do:'weave',checkpoint:'hem',prop:'flowers',thread:'garland',route:[[-5.34,9.48],[-6,7.6],[-7.5,9.8],[-8.6,8.48],[-10.5,10.25]],
    text:'Join the flower pins at Bloom. Avoid finished stitches'},
  {do:'talk',checkpoint:'seam',to:'june',cast:[['june',-10.5,10.25,south,'hold']],lines:[
    ['june','Stand back. That skirt’s sixty metres across.'],
    ['me','Who’s wearing it?'],['june','Bloom. They paid for a curtain to hide the whole stage.'],
    ['mali','Somebody bought my whole roll of blue. I thought they were getting married.']]},
  {do:'choose',checkpoint:'cut',flag:'pattern',to:[-10.5,10.25],text:'What becomes of the curtain?',options:[
    {value:'sky',label:'Turn it into a canopy'},{value:'sea',label:'Make pennants for the ferry'}]},
  {do:'sneak',checkpoint:'sky',if:['pattern','sky'],prop:'garland',eyes:[[-12,8.45],[-13.4,7.8]],to:[-14.3,5],
    text:'Carry the guy rope past the riggers. Freeze on red'},
  {do:'circuit',checkpoint:'lift',if:['pattern','sky'],items:[[-14.3,5],[-14,3.5],[-14.2,1.3]],links:[3,6,4],goal:7,text:'Raise the canopy winches'},
  {do:'say',checkpoint:'shade',if:['pattern','sky'],lines:[['june','They asked for a cloud. You’ve given us shade for the whole lawn.']]},
  {do:'catch',checkpoint:'sea',if:['pattern','sea'],prop:'flag',route:[[-10.8,10.3],[-12.4,8.8],[-13.6,8.25],[-14.2,5]],
    text:'Catch the first pennant in the sea breeze'},
  {do:'race',checkpoint:'hoist',if:['pattern','sea'],route:[[-14,3.5],[-14.2,1.3],[-16.6,1.75]],
    text:'Run the pennants through the gates to the harbour'},
  {do:'say',checkpoint:'flags',if:['pattern','sea'],lines:[['bo','That’s a very pretty way of spelling “no anchoring”.']]},
  {do:'talk',checkpoint:'bill',to:'bo',cast:[['bo',-16.6,1.75,south,'phone']],lines:[
    ['bo','Here. The receipt was in a pocket.'],
    ['me','Who puts pockets in a stage curtain?'],['mali','I do. What’s it say?'],
    ['me','“For the owner of Bloom. Delivery paid in full.”']]},
  {do:'escort',checkpoint:'owner',who:'bo',from:[-16.6,1.75],to:[-11.55,.85],pace:.38,text:'Walk Bo to the old box office at Grove'},
  {do:'talk',checkpoint:'office',to:'vera',cast:[['vera',-11.55,.85,south,'fold'],['bo',-11.9,1.11,south]],lines:[
    ['vera','Owner? This is a cooperative. We sold the cloth. We never sold the stage.'],
    ['bo','Check the small print.'],['vera','I did. They’ve bought the view.'],
    ['mali','Run a fitting down the front. Let’s give them a view.']]},
  {do:'marks',checkpoint:'fitting',items:[[-10.5,2],[-7.6,2.35],[-6.1,4.7],[-8.6,8.48]],prop:'gem',
    names:['train','waist','collar','crown'],order:[0,1,2,3],text:'Model the new cut in the gold rings'},
  {do:'say',checkpoint:'blue',lines:[['june','Someone’s asked the price.'],['mali','For the stage?'],['june','For a pocket.']]}
];

export const garden=[
  {do:'say',checkpoint:'wire',lines:[
    ['pim','The upside-down one’s still fresh.'],['me','The others?'],
    ['pim','Soup, as promised. There’s salt in the watering cans.']]},
  {do:'photo',checkpoint:'salt',cast:[['tam',3.78,9.18,south,'cower']],
    shots:[{at:[3.52,9.75],of:[3.78,9.18],name:'Tam',text:'Photograph the white salt line on Tam’s sleeves',line:['tam','It’s from the pipe. Look at the tide mark.']}]},
  {do:'talk',checkpoint:'pipes',to:'tam',cast:[['tam',3.78,9.18,south,'hold']],lines:[
    ['tam','They’ve plumbed the garden into a boat.'],
    ['me','To water it?'],['tam','To fill a swimming pool. When the pump stops, we get the sea.'],
    ['pim','I’ve got cuttings in that garden older than my marriage.']]},
  {do:'choose',checkpoint:'garden',to:[3.78,9.18],flag:'garden',text:'How do we save the nursery?',options:[
    {value:'roots',label:'Flush the roots'},{value:'cuttings',label:'Move the cuttings'}]},
  {do:'circuit',checkpoint:'pump',if:['garden','roots'],items:[[4.3,9.42],[6.98,9.26],[9,9.9]],links:[3,6,4],goal:6,
    text:'Keep the pool off, open both garden lines'},
  {do:'soak',checkpoint:'flush',if:['garden','roots'],prop:'flowers',items:[[10.38,9.35],[11.55,7.2]],
    text:'Rinse the salt from the flower beds. Spray or use a cup'},
  {do:'say',checkpoint:'rose',if:['garden','roots'],lines:[['pim','The roses live. The pool is now a lovely shade of brown.']]},
  {do:'deliver',checkpoint:'seed',if:['garden','cuttings'],prop:'flowers',to:[10.38,9.35],fragile:true,text:'Carry the cuttings to the shade tent'},
  {do:'escort',checkpoint:'move',if:['garden','cuttings'],who:'tam',from:[10.38,9.35],to:[11.6,4.2],text:'Lead Tam and the new nursery to fresh water'},
  {do:'say',checkpoint:'tent',if:['garden','cuttings'],lines:[['pim','The old bed’s ruined. But now I can visit the garden on my lunch break.']]},
  {do:'talk',checkpoint:'pool',to:'arun',cast:[['arun',12.25,3.1,south,'wave']],text:'Find the pool attendant at Tidal',lines:[
    ['arun','Three pipes on this plan. One to the salt tank, one to the bar, one to the pool.'],
    ['me','Which is which?'],['arun','The bar runs under the wheel. The salt tank ends at the pier.'],
    ['pim','And someone took the labels off. Good. I love a quiz.']]},
  {do:'deduce',checkpoint:'planPipe',at:[12.25,3.1],text:'Which pipe feeds the pool?',answers:[
    ['Toward the gondolas','The wheel is over the bar. Try again'],['Toward the deck chairs'],['Toward the launch','The launch is at the salt tank']]},
  {do:'chase',checkpoint:'plug',who:'sticky',prop:'lever',pace:.43,route:[[11.25,3.66],[8.36,2.34],[7.89,2.16],[4.76,2.16],[1.64,2.16]],
    lines:[['arun','The attendant’s just taken the tap.'],['me','I thought you were the attendant.'],['arun','Me too.']],text:'Catch the runner with the tap'},
  {do:'weave',checkpoint:'hose',prop:'cone',thread:'cable',route:[[7.6,2.23],[5.2,1.8],[3.55,2.6],[2.1,1.2],[1.2,3.05]],
    text:'Lay a hose to the fountain. Don’t cross the gold line'},
  {do:'talk',checkpoint:'spray',to:'june',cast:[['june',1.2,3.05,south,'phone']],lines:[
    ['june','It’s coming back through the fountain.'],['me','Any salt?'],
    ['june','No. A very small rubber duck. It seems lost.'],['pim','Give it to the gardener at Grove. That’s his float valve.']]},
  {do:'catch',checkpoint:'duck',prop:'duck',route:[[.94,3],[0,2.54],[-2.2,2.35],[-4,2.05],[-6.3,2.55]],
    text:'Head off the rubber duck in the spillway'},
  {do:'deliver',checkpoint:'float',prop:'duck',to:[-11.55,.85],verb:'Seat the valve',text:'Fit the float at the Grove cistern',
    cast:[['bo',-11.84,1.08,south,'cheer']]},
  {do:'say',checkpoint:'name',lines:[['bo','Welcome home, Sir.'],['me','Sir?'],['bo','He’s in charge of the water.']]}
];

export const classAct=[
  {do:'talk',checkpoint:'matinee',to:'june',cast:[['june',7.5,.66,south,'cower']],text:'Check on June by the screen',lines:[
    ['june','We’ve been rehearsing in the reflection. On stage everything’s backwards.'],
    ['me','Everything?'],['june','I bowed to the drummer. Twice.'],
    ['nara','Bring the class outside. We’ll use the avenue as a mirror.']]},
  {do:'procession',checkpoint:'lesson',people:[['june',7.48,.67],['tam',7.73,.58]],
    route:[[5.25,2.2],[3.35,2.55],[.65,2.16]],text:'Bring the class to the avenue in formation'},
  {do:'mirror',checkpoint:'mirror',axis:0,who:'june',route:[[-.65,2.16],[-2.35,2.46],[-1.65,4],[-1.6,5.7],[-.7,6.9]],
    text:'Mirror June across the fountain. Follow the gold light'},
  {do:'say',checkpoint:'missing',lines:[
    ['june','That’s better. Except we’re one short.'],['me','Where’s Tam?'],
    ['low','My boys are down a man too. Somebody’s handing out free auditions.']]},
  {do:'identify',checkpoint:'scout',at:[-5.65,7.6],who:'vera',people:[['vera',-5.9,7.75,'phone'],['tam',-6.3,8.56,'bag'],['bo',-5.34,7.3,'flowers']],
    text:'Find the talent scout filming at the market',hint:'Vera has the phone next to the flower stand'},
  {do:'talk',checkpoint:'terms',to:'vera',cast:[['vera',-5.9,7.75,south,'phone']],lines:[
    ['vera','The winner gets a week on a yacht.'],['me','What’s the job?'],
    ['vera','Dancing. Mainly. And dishes.'],['nara','Give them a better offer. We have a stage. And paper plates.']]},
  {do:'choose',checkpoint:'class',to:[-5.9,7.75],flag:'class',text:'Who gets the first showcase at Bloom?',options:[
    {value:'rain',label:'Invite The Drizzle back'},{value:'new',label:'Give the beginners the stage'}]},
  {do:'race',checkpoint:'rain',retryAt:[-5.9,7.75],if:['class','rain'],time:38,route:[[-8,8.35],[-10,9.4],[-13.78,8],[-14.35,5]],
    text:'Race Low’s crew down the west coast through the gates'},
  {do:'dance',checkpoint:'partner',if:['class','rain'],at:[-14.35,5],beats:14,need:.5,cast:[['low',-14.65,5,south,'cheer']],
    text:'Get Low back into step. Hit seven arrows'},
  {do:'say',checkpoint:'weather',if:['class','rain'],lines:[['low','I can do a sunny number. Just give me a minute with the hood.']]},
  {do:'escort',checkpoint:'new',if:['class','new'],who:'tam',from:[-5.9,7.75],to:[-13.78,8],text:'Walk Tam around the back to settle his nerves'},
  {do:'photo',checkpoint:'debut',if:['class','new'],cast:[['tam',-14.35,5,south,'cheer']],
    shots:[{at:[-14.2,5.63],of:[-14.35,5],name:'Tam',text:'Take Tam’s first headshot against the sea'}]},
  {do:'say',checkpoint:'credits',if:['class','new'],lines:[['tam','That was my first headshot. You got both ears in.']]},
  {do:'talk',checkpoint:'lights',to:'bo',cast:[['bo',-14.3,4.8,south,'wave']],lines:[
    ['bo','Everything’s set. They just need to see you.'],['me','Isn’t that why we have lights?'],
    ['bo','We had lights. Now we have exit signs.']]},
  {do:'circuit',checkpoint:'spots',items:[[-14,5.5],[-13.7,7.8],[-11.55,8.5],[-9.67,9.5]],links:[5,6,12,8],goal:11,
    text:'Light the stage. Leave C for the exits'},
  {do:'say',checkpoint:'bow',lines:[
    ['june','There. I bowed to the right people.'],['me','And the drummer?'],['june','He got flowers.']]}
];

export const colours=[
  {do:'say',checkpoint:'reverse',lines:[
    ['mali','Look at the back. The dress is clean, but there’s a map on it.'],
    ['me','A map of what?'],['mali','Every exit in purple. It came off the rack. Get me that balloon.']]},
  {do:'catch',checkpoint:'balloon',prop:'balloon',route:[[-3,2],[-4.76,2.38],[-6.4,3.8],[-5.55,5.6]],
    text:'Catch the last paint balloon in the service lane'},
  {do:'talk',checkpoint:'recipe',to:'vera',cast:[['vera',-5.55,5.6,south,'hold']],lines:[
    ['vera','That’s my ink. It washes off paper. It never comes out of silk.'],
    ['me','Then what do we do with this map?'],
    ['vera','You’ve got a map you can wear in the dark. I’d use it.']]},
  {do:'choose',checkpoint:'colour',to:[-5.55,5.6],flag:'colour',text:'Make the exits visible',options:[
    {value:'show',label:'Project it on the stage'},{value:'wear',label:'Dress the stewards'}]},
  {do:'deliver',checkpoint:'slide',if:['colour','show'],prop:'projector',fragile:true,to:[-8.6,8.48],
    text:'Keep the projector level on the way to Bloom'},
  {do:'photo',checkpoint:'focus',if:['colour','show'],cast:[['vera',-8.65,8.64,south,'wave']],
    shots:[{at:[-8.35,9.3],of:[-8.65,8.64],name:'Vera',text:'Frame Vera under the flags to focus the lens'}]},
  {do:'say',checkpoint:'screen',if:['colour','show'],lines:[['vera','That is a very large map. I can see my spelling mistake from here.']]},
  {do:'escort',checkpoint:'wear',if:['colour','wear'],who:'steward',from:[-5.55,5.6],to:[-8.6,8.48],text:'Bring the steward to the fitting at Bloom'},
  {do:'dance',checkpoint:'dry',if:['colour','wear'],at:[-8.6,8.48],beats:10,need:.5,cast:[['steward',-8.9,8.4,south,'cheer']],
    text:'Shake the paint dry. Hit five arrows'},
  {do:'say',checkpoint:'uniform',if:['colour','wear'],lines:[['steward','At last. When somebody asks for directions I just turn around.']]},
  {do:'talk',checkpoint:'parade',to:'tam',cast:[['tam',-8.6,8.48,south,'wave']],lines:[
    ['tam','They’ve fenced off the real exit to Afterglow.'],['me','With what?'],
    ['tam','A velvet rope. You’d be amazed how well it works.'],
    ['mali','Walk the map. I’ll send the models through behind you.']]},
  {do:'weave',checkpoint:'velvet',thread:'garland',prop:'flag',route:[[-8.6,8.48],[-6.55,7.95],[-5.34,9.48],[-2.3,8.17],[.25,9.7],[2.95,8.95],[5.4,10.2],[6.98,9.26]],
    text:'Weave the rope through the flag rings. Don’t cross a finished stitch'},
  {do:'sneak',checkpoint:'press',to:[11.6,4.2],eyes:[[9.5,9.8],[11.9,7.1]],prop:'flag',
    text:'Get the exit flag past the ushers. Freeze on red',
    free:{venue:'tidal',conceal:26,coat:'Tidal sash',text:'Use Tidal’s crew sash to pass the ushers'}},
  {do:'brawl',checkpoint:'usher',level:1,foes:[['nimbus2',11.6,4.2],['nimbus3',11.95,4.16]],text:'Break the blockade at the east exit'},
  {do:'talk',checkpoint:'gate',to:'steward',cast:[['steward',12.25,3.1,south,'wave']],lines:[
    ['steward','I’d like to report a theft.'],['me','Of what?'],
    ['steward','One velvet rope. Last seen being worn as a belt.'],
    ['mali','It was the wrong length anyway. Bring the models on.']]},
  {do:'procession',checkpoint:'runway',people:[['june',12.25,3.1],['tam',12.33,3.3]],prop:'flag',
    route:[[10.8,4.34],[11.32,6.93],[9.55,9.93],[6.98,9.26]],text:'Lead the first runway show into Afterglow'},
  {do:'say',checkpoint:'finish',lines:[['mali','They came in through the exit.'],['me','Want me to turn them around?'],['mali','No. Let them see the back.']]}
];
