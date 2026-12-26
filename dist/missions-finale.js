// Two playable interludes. The first settles an old debt. The second
// brings the three threads together under backup power.
const south=Math.PI;
export const chairs=[
  {do:'say',checkpoint:'invitation',lines:[
    ['bo','Small problem at the landing. She wants one more chair.'],
    ['me','There are thousands.'],['bo','The third chair from our table. Noi will know.']]},
  {do:'talk',checkpoint:'table',to:'noi',text:'Ask Noi who sat at the third place',lines:[
    ['noi','Dao by the window. Bo by the door. Vance in the middle, talking over both of them.'],
    ['me','She wants him in the front row?'],
    ['noi','He put up the money for the first show. Took nineteen years to pay it back.'],
    ['me','Has she?'],['noi','Every coin. The receipt’s still in the chair.']]},
  {do:'identify',checkpoint:'chair',at:[-11.55,.85],people:[['tam',-11.96,1.22,'flowers'],['june',-11.1,1.32,'hat'],['bo',-11.55,.85,'flyers']],
    who:'bo',text:'At Grove find the ferryman with the receipt',hint:'Bo has the papers near the stairs'},
  {do:'talk',checkpoint:'fineprint',to:'bo',cast:[['bo',-11.55,.85,south,'sit']],lines:[
    ['bo','There’s one condition. Read that last line.'],
    ['me','“Final payment on completion of the last song.”'],
    ['bo','If she never finishes, he keeps the station.'],['me','So that’s why he picked tonight.']]},
  {do:'say',checkpoint:'studio',fact:['valve','archive'],lines:[
    ['cj','You saved the old broadcast. We can prove she started the song.']]},
  {do:'say',checkpoint:'house',fact:['valve','band'],lines:[
    ['ploy','You gave us the room. We’ll play her in from here if we have to.']]},
  {do:'chase',checkpoint:'shredder',retryAt:[-11.55,.85],who:'sticky',prop:'flyers',pace:.42,
    route:[[-10.12,1.97],[-8.64,2.24],[-7.76,2.22],[-7.59,2.34],[-6.43,3.8],[-5.22,4.78],[-4.8,5.41],[-3.59,6.41]],
    lines:[['bo','Oi! The original!'],['sticky','I’ve been asked to shred this. Is it important?']],text:'Catch the man with the only signed receipt'},
  {do:'deliver',checkpoint:'proof',prop:'flyers',to:[-8.6,8.48],fragile:true,verb:'Make a carbon copy',text:'Get the paper to the print tent at Bloom, dry and flat'},
  {do:'talk',checkpoint:'signature',to:'vera',cast:[['vera',-8.6,8.48,south,'phone']],lines:[
    ['vera','Two signatures. One witness. The witness has signed with a fish.'],
    ['me','That’s the last boat stamp.'],['vera','Then the ferry office can certify it. I’ll send them the copy.'],
    ['bo','There’s a crowd gathering. We need a lane clear for Dao.']]},
  {do:'say',checkpoint:'projection',fact:['colour','show'],lines:[['mali','Your map’s on the screen. They can see the lane from here.']]},
  {do:'say',checkpoint:'coats',fact:['colour','wear'],lines:[['steward','Everyone follow the map on my back. I’ve always wanted to say that.']]},
  {do:'procession',checkpoint:'aisle',people:[['vera',-8.6,8.48],['tam',-8.75,8.35]],prop:'flag',
    route:[[-6.3,7.46],[-4.65,7.54],[-2.44,8.24],[.12,9.15],[1.92,12]],text:'Lead the flag party through the crowd to security'},
  {do:'talk',checkpoint:'witness',to:'patrol',cast:[['patrol',1.92,12,south,'fold']],lines:[
    ['patrol','A fish with a crown. That’s my old stamp.'],['me','You were there?'],
    ['patrol','I was the only one who bought a ticket.'],
    ['bo','She’s tying up. Give her a minute.'],['patrol','She’s had nineteen years. Tell her I kept the stub.']]}
];

export const returnWire=[
  {do:'say',checkpoint:'loop',cast:[['dao','wings',0]],lines:[
    ['bex','Backup’s holding. Still no sound.'],
    ['cj','The meter’s dancing. Where’s it going?'],['vance','Welcome aboard, ladies and gentlemen. Enjoy the live feed.'],
    ['me','He’s got our whole show on his boat.'],['dao','Then let’s give him his money’s worth.']]},
  {do:'tune',checkpoint:'leak',at:[4.76,2.16],of:[8.94,1.36],prop:'speaker',signal:'Return wire',
    text:'Tune the receiver at Lantern Row. Trace the return wire',verb:'Listen to the boat feed'},
  {do:'talk',checkpoint:'chorusLine',to:'low',cast:[['low',8.94,1.36,south,'wave']],lines:[
    ['low','We can hear her breathing.'],['me','Where’s the plug?'],
    ['low','On the boat. But the delay box is at Tidal.'],
    ['cj','A delay box works both ways. We can send his own voice back.']]},
  {do:'sneak',checkpoint:'box',eyes:[[10.53,2.62],[11.69,3.5]],to:[12.25,3.1],
    text:'Reach the Tidal delay box. Freeze on red',
    free:{venue:'tidal',eyes:[],text:'Tidal’s crew opened the lane. Reach the delay box'}},
  {do:'circuit',checkpoint:'invert',items:[[12.25,3.1],[10.77,4.37],[11.54,5.47],[11.6,7.12]],
    start:8,links:[3,6,12,8],goal:5,text:'Return the feed on A and C'},
  {do:'say',checkpoint:'feedback',lines:[
    ['vance','“…ladies and gentlemen, ladies and gentlemen, ladies and—”'],
    ['me','We’ve made him repeat himself.'],['low','Hard to tell.'],
    ['dao','I need the real mic. June has it under the arch at Afterglow.']]},
  {do:'talk',checkpoint:'understudy',to:'june',cast:[['june',6.98,9.26,south,'hold']],text:'Meet June under the Afterglow arch',lines:[
    ['june','Vance ordered a stand-in to mime if the feed dropped.'],
    ['me','Who?'],['june','Me. I’ve never been so pleased to be out of work.'],
    ['bex','We need the crowd to turn around before she walks on.']]},
  {do:'dance',checkpoint:'crowdTurn',if:['backup','crowd'],at:[6.98,9.26],beats:14,need:.5,
    cast:[['june',7.28,9.38,south,'cheer'],['tam',6.69,9.17,south,'cheer']],text:'Lead the front row’s turn. Hit seven arrows'},
  {do:'race',checkpoint:'guardsTurn',retryAt:[6.98,9.26],if:['backup','guards'],route:[[5.38,10.31],[3.4,9.12],[1.21,8.82],[.09,6.75]],
    cast:[['patrol',.09,6.75,south,'wave']],time:29,text:'Sprint through Lek’s cordon to open the centre aisle'},
  {do:'weave',checkpoint:'soloTurn',if:['backup','solo'],route:[[6.98,9.26],[5.44,10.1],[3.1,9.32],[2,7.35],[0,6.45]],
    prop:'star',thread:'cable',text:'Wire the runway stars. Keep the cable clear of old stitches'},
  {do:'deliver',checkpoint:'microphone',prop:'recorder',to:[-1.76,4.9],fragile:true,text:'Carry Dao’s microphone to the sound crew behind the fountain'},
  {do:'talk',checkpoint:'verse',to:'ploy',cast:[['ploy',-1.76,4.9,south,'phone']],lines:[
    ['ploy','There are two tracks cued. One marked “last song”. One marked “first song”.'],
    ['me','Which did Dao ask for?'],['ploy','She said the first thing she sang would clear the debt.'],
    ['bo','You read the receipt. Which one did she start nineteen years ago?']]},
  {do:'deduce',checkpoint:'track',at:[-1.76,4.9],text:'Which song settles the station debt?',answers:[
    ['First song','The receipt says “on completion of the last song”'],['Last song']]},
  {do:'say',checkpoint:'needle',lines:[
    ['dao','Correct. I never sang the last line. Somebody turned me off.'],
    ['bex','We’ve got you now.'],['dao','One more thing. Before he goes, leave my old friend a chair.']]},
  {do:'goto',checkpoint:'third',at:[0,1.36],cast:[['dao','wings',0],['vance',0,.95,south,'sit']],
    text:'Find Vance in the front row'}
];
