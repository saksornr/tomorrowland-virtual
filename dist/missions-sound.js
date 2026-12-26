// The old mast was a two-way line. It still reaches the ferry crews.
const south=Math.PI;
export const lineTest=[
  {do:'say',checkpoint:'crossed',lines:[
    ['bo','One pineapple. No ice.'],
    ['me','Did the tower just order a drink?'],
    ['cj','We’ve got somebody else’s line. Walk the monitors. I’ll pan left to right.']]},
  {do:'marks',checkpoint:'pan',items:[[-3.2,1],[-1,2.5],[2.4,1.65]],prop:'speaker',names:['left','centre','right'],
    order:[0,1,2],text:'Walk through the live monitor ring',each:[
      ['cj','Left is ours.'],['bo','And a chair. Something with a back.'],['cj','That’s the old ferry line. Find the waiter.']]},
  {do:'talk',checkpoint:'order',to:'arun',cast:[['arun',4.9,2.3,south,'phone']],text:'Find the waiter at Lantern Row',lines:[
    ['arun','Bo’s been on that pier since five. They took his radio away.'],
    ['me','So he plugged into us?'],
    ['arun','That line was his before you had a stage. He used to bring the singers in.'],
    ['cj','He’s calling the west landing. Get over to the exchange.']]},
  {do:'catch',checkpoint:'slip',prop:'flyers',route:[[3.7,5.3],[2.2,5.1],[1,6.2],[-1.2,6.4],[-2.7,7.1]],
    text:'Catch the loose wiring plan blowing past the fountain'},
  {do:'talk',checkpoint:'exchange',to:'vera',cast:[['vera',-5.65,5.7,south,'fold']],text:'Take the plan to Vera at the west exchange',lines:[
    ['vera','That little fork there? One wire to the stage. One to the pier.'],
    ['me','Which one do I pull?'],
    ['vera','Neither. They’re twisted together for a reason.'],
    ['bo','Last call for the afternoon boat. Is this thing on?']]},
  {do:'choose',checkpoint:'split',flag:'feed',to:[-5.65,5.7],text:'Get Bo a working microphone',options:[
    {value:'live',label:'Put him on the big speakers'},{value:'local',label:'Keep him on the pier line'}]},
  {do:'circuit',checkpoint:'live',if:['feed','live'],items:[[-6.06,5.84],[-6.7,4.05],[-7.7,2.96]],links:[3,7,6],goal:5,
    text:'Light the two outside channels'},
  {do:'dance',checkpoint:'test',if:['feed','live'],at:[-11.55,.85],cast:[['vera',-11.19,.84,south,'cheer']],
    beats:10,need:.5,text:'Give Bo a count-in at Grove. Hit five arrows'},
  {do:'say',checkpoint:'announce',if:['feed','live'],lines:[
    ['bo','Testing. Would the owner of a green sandal please collect the rest of it?'],
    ['cj','Good reach. Somebody at the wheel just called about a shoe.']]},
  {do:'race',checkpoint:'trace',if:['feed','local'],route:[[-6.65,3.91],[-7.76,2.22],[-9.8,1.85],[-11.55,.85]],
    text:'Trace the old line through the green gates to Grove'},
  {do:'talk',checkpoint:'booth',if:['feed','local'],to:'june',cast:[['june',-11.55,.85,south,'hold']],lines:[
    ['june','We used the pier speaker for a doorstop. It has one good side.'],
    ['me','Which?'],['june','The side facing the door.']]},
  {do:'deliver',checkpoint:'monitor',if:['feed','local'],to:[-14.2,1.09],prop:'speaker',fragile:true,
    text:'Set June’s speaker on the seawall. Keep it intact'},
  {do:'talk',checkpoint:'chair',to:'bo',cast:[['bo',-16.74,1.35,south,'sit']],text:'Hear Bo’s first announcement at West Pier',lines:[
    ['bo','Last boat for the mainland. Mind the step. Big day for me.'],
    ['me','Back on air?'],['bo','No. I got my chair.'],
    ['cj','You found an entire second channel. Bring June back. She knows the board.']]},
  {do:'escort',checkpoint:'operator',who:'june',from:[-16.74,1.35],to:[-8.65,2.2],pace:.34,text:'Guide June to the sound desk by Noi’s stall'},
  {do:'talk',checkpoint:'desk',to:'june',cast:[['june',-8.65,2.2,south,'wave']],lines:[
    ['june','See the tiny D on this dial? That’s who used to sing us in.'],
    ['me','Dre?'],['june','No. But he’s been trying for years.']]}
];

export const drumDebt=[
  {do:'talk',checkpoint:'tuning',to:'dre',lines:[
    ['dre','Hang on. Something’s inside.'],
    ['me','A bill?'],['dre','A tuning key. Initials scratched in. P. S.'],
    ['me','Postscript?'],['dre','Ploy Sae. Best drum tech I ever had. She went to work on the boat.']]},
  {do:'identify',checkpoint:'key',at:[6.98,9.26],who:'ploy',text:'At Afterglow find the tech carrying a drum',
    people:[['tam',6.4,9.85,'cable'],['ploy',7.35,9.42,'drum'],['vera',6.6,8.95,'parcel']],hint:'Ploy has the drum by the flags'},
  {do:'talk',checkpoint:'invoice',to:'ploy',cast:[['ploy',7.35,9.42,south,'fold']],lines:[
    ['ploy','I did tune it. I didn’t steal it.'],
    ['me','Where’s your own kit?'],['ploy','In a crate labelled tips. They’re keeping both.'],
    ['dre','Tell her she can have my spot. And my apologies. In that order.']]},
  {do:'choose',checkpoint:'terms',to:[7.35,9.42],flag:'debt',text:'Get Ploy out of her boat contract',options:[
    {value:'tips',label:'Take back the tips'},{value:'duel',label:'Win her kit in a drum battle'}]},
  {do:'sneak',checkpoint:'tips',if:['debt','tips'],to:[11.6,4.2],eyes:[[9.5,9.7],[11.5,7],[11.9,5]],
    text:'Slip past the lookouts to the tip box. Freeze on red'},
  {do:'chase',checkpoint:'runner',if:['debt','tips'],who:'sticky',prop:'bag',pace:.42,
    route:[[10.5,4.3],[8.36,2.34],[7.89,2.16],[4.76,2.16],[1.64,2.16]],text:'Catch the runner with Ploy’s pay',
    lines:[['sticky','Tips are voluntary!'],['me','So’s running.']]},
  {do:'deliver',checkpoint:'refund',if:['debt','tips'],to:'floor',prop:'bag',cast:[['ploy',7.5,.66,south,'wave']],
    text:'Hand over the tip bag at the dance floor'},
  {do:'race',checkpoint:'rush',retryAt:[7.35,9.42],if:['debt','duel'],route:[[9.3,9.8],[11.6,6.9],[11.6,4.2],[8.4,2.34],[7.5,.66]],time:47,
    text:'Beat the doors to the dance floor through the lit gates'},
  {do:'dance',checkpoint:'duel',if:['debt','duel'],at:'floor',panel:'floor',beats:16,need:.6,text:'Trade breaks with Ploy. Hit ten arrows',
    cast:[['ploy',7.8,.52,south,'cheer'],['nimbus2',7.15,.52,south,'fold']]},
  {do:'say',checkpoint:'kit',if:['debt','duel'],lines:[['nimbus2','You can have the kit. Don’t do that bit again. My teeth hurt.']]},
  {do:'talk',checkpoint:'offer',to:'ploy',cast:[['ploy',7.5,.66,south,'phone']],lines:[
    ['ploy','He really said I could have his spot?'],['me','And his apologies.'],
    ['ploy','Good. He owes me both sticks. Somebody’s following us. Act expensive.']]},
  {do:'escort',checkpoint:'walkout',who:'ploy',from:[7.5,.66],to:'patch',text:'Get Ploy to the patch box',warn:'Run at the agents to keep them back',
    trouble:[{near:[5.5,2.1],pests:[['nimbus',3.5,2.3]],prop:'flyers',line:['nimbus','Double your money! Triple your hours!']},
      {near:[1.6,2.2],pests:[['nimbus3',-.5,2.34]],prop:'flyers'}]},
  {do:'soak',checkpoint:'seal',items:[[-2.5,1.3]],prop:'crate',text:'Wash the shipping seal off the case. Spray or use a cup'},
  {do:'say',checkpoint:'address',lines:[
    ['ploy','There’s another label underneath. “Return to Island Radio.”'],
    ['dre','That place hasn’t had a delivery in nineteen years.'],
    ['me','Then this one’s late.'],['ploy','Give me a hand. The straps are about to go.']]},
  {do:'procession',checkpoint:'band',people:[['ploy',-2.35,1.1],['bo',-2.53,1.12]],prop:'drum',
    route:[[-4.7,2.59],[-7.76,2.22],[-11.55,.85]],text:'Lead the new rhythm section into Grove'},
  {do:'say',checkpoint:'double',lines:[['dre','I offered one spot. She’s brought a whole band.'],['ploy','You’re on triangle. Try not to rush.']]}
];

export const negatives=[
  {do:'say',checkpoint:'crop',lines:[
    ['toni','Hold on. Look at the reflection in his glasses.'],
    ['me','Very small me.'],['toni','Behind you. That woman’s got my press pass. I’m wearing my press pass.']]},
  {do:'tune',checkpoint:'pager',at:[4.4,4.9],of:[8.9,1.46],signal:'Press pager',prop:'phone',verb:'Answer the cloned pager',
    text:'Tune the press channel at Lantern Row. Follow the bearing'},
  {do:'talk',checkpoint:'double',to:'vera',cast:[['vera',8.9,1.46,south,'phone']],lines:[
    ['vera','If you’re Toni, I’m in trouble. If you’re not, I’m in more.'],
    ['me','Who gave you the pass?'],['vera','Man in a yellow coat. I was supposed to take pictures of the exits.'],
    ['toni','My editor would’ve asked why. Eventually.']]},
  {do:'choose',checkpoint:'protection',to:[8.9,1.46],flag:'source',text:'Keep Vera out of the story?',options:[
    {value:'cover',label:'Wear her press vest'},{value:'witness',label:'Bring her in on the investigation'}]},
  {do:'sneak',checkpoint:'infiltrate',if:['source','cover'],conceal:24,coat:'Press vest',to:[12.25,3.1],
    eyes:[[10.2,2.4],[11.8,3.4]],text:'Slip through Tidal in the press vest. Freeze on red',
    free:{venue:'tidal',eyes:[],text:'Tidal is free. Walk straight through the press entrance'}},
  {do:'photo',checkpoint:'list',if:['source','cover'],cast:[['low',13.6,3.78,south,'phone']],
    shots:[{at:[13.46,4.19],of:[13.6,3.78],name:'the yellow coat',text:'Catch the yellow coat on the phone',line:['toni','That’s Low. He books the dancers.']}]},
  {do:'escort',checkpoint:'statement',if:['source','witness'],from:[8.9,1.46],to:[13.6,3.78],who:'vera',
    text:'Bring Vera to identify her contact at Tidal'},
  {do:'talk',checkpoint:'low',to:'low',cast:[['low',13.6,3.78,south,'fold']],lines:[
    ['low','I print passes. I don’t hire spies.'],['me','Who wants the exits photographed?'],
    ['low','They’re for a seating plan. That’s what the man with the printer told me.'],
    ['toni','He’s got wheels under that thing. Follow the ink.']]},
  {do:'follow',checkpoint:'printer',retryAt:[13.6,3.78],who:'nimbus2',prop:'trolley',load:'crate',pace:.28,near:.53,
    route:[[12.56,2.94],[11.49,3.59],[8.36,2.34,1.4],[7.89,2.16],[4.76,2.16,1.3],[1.64,2.16],[.99,2.01],[.3,.99]],
    text:'Shadow the printer. Stop when he looks round'},
  {do:'identify',checkpoint:'proof',at:[0,1],people:[['tam',-1.5,1.6,'flowers'],['arun',1.15,1.83,'flyers'],['bo',.05,1.5,'phone']],
    who:'arun',text:'Find the man with wet proofs by the stage',hint:'Arun has the loose sheets, east of the steps'},
  {do:'say',checkpoint:'arrows',lines:[
    ['arun','They’re arrows. Peel off the back.'],
    ['me','They stick over the exit signs.'],['toni','Now he can send everyone to the same boat. Even in the dark.'],
    ['arun','First batch went up at the west waterfall.']]},
  {do:'soak',checkpoint:'peel',prop:'hoarding',poster:'nimbus',items:[[-3.2,1,.2]],text:'Soak the false exit sign. Spray or use a cup'},
  {do:'deliver',checkpoint:'sleeve',prop:'flyers',to:[-8.6,8.48],time:47,verb:'Hand over the sample',
    text:'Get the backing sheet to the print tent at Bloom before the ink runs'},
  {do:'talk',checkpoint:'byline',to:'june',cast:[['june',-8.6,8.48,south,'hold']],lines:[
    ['june','I can print a correction. All the real exits, big enough to read.'],
    ['me','Who gets the byline?'],['toni','The exits. Preferably in bold.']]},
  {do:'say',checkpoint:'anonymous',if:['source','cover'],lines:[['vera','I’m not in the paper. My mother’s going to be so relieved.']]},
  {do:'say',checkpoint:'named',if:['source','witness'],lines:[['vera','I got a photo credit. My mother just bought six copies.']]}
];

export const valves=[
  {do:'say',checkpoint:'bleed',lines:[
    ['cj','Something’s coming through on the other input.'],['me','Bo?'],
    ['dao','Is there anyone left in the room?'],['cj','That’s Dao. That’s a test pressing. I thought they melted those.']]},
  {do:'tune',checkpoint:'ghost',at:[-3.2,1],of:[-8.35,2.23],prop:'record',signal:'Needle hum',
    text:'Set the meter at the waterfall. Find the turntable',verb:'Lift the needle'},
  {do:'talk',checkpoint:'sleeve',to:'noi',lines:[
    ['noi','She used to pay for lunch in records. Terrible business.'],
    ['me','What’s on the other side?'],['noi','A speech. She thanked everyone on the island. Then they cut the power.'],
    ['cj','I need a clean copy. Bring it to the booth at Grove.']]},
  {do:'sneak',checkpoint:'bootleg',eyes:[[-9.6,1.9],[-11,.7]],to:[-11.55,.85],prop:'record',
    text:'Keep the pressing out of sight at Grove. Freeze on red'},
  {do:'choose',checkpoint:'mix',to:[-11.55,.85],flag:'valve',text:'How should the station come back?',lines:[
    ['bo','One good valve left. Spend it on a recording or the live room. Not both.']],
    options:[{value:'archive',label:'Save her old broadcast'},{value:'band',label:'Give the room to Ploy’s band'}]},
  {do:'circuit',checkpoint:'archive',if:['valve','archive'],items:[[-11.55,.85],[-13.5,1.5],[-15,1],[-16.5,1.7]],
    links:[3,6,12,8],goal:13,text:'Isolate the damaged B channel'},
  {do:'photo',checkpoint:'liner',if:['valve','archive'],cast:[['bo',-16.62,1.64,south,'wave']],
    shots:[{at:[-16.35,1.72],of:[-16.8,1.47],name:'Bo',text:'Take a sleeve portrait of the original announcer'}]},
  {do:'procession',checkpoint:'band',if:['valve','band'],people:[['ploy',-11.55,.85],['tam',-11.4,1.07]],prop:'record',
    route:[[-13,1.4],[-14.9,1.15],[-16.7,1.43]],text:'Bring the house band to the ferry studio'},
  {do:'dance',checkpoint:'session',if:['valve','band'],at:[-16.42,1.72],beats:14,need:.5,text:'Cue the live recording with seven arrows'},
  {do:'talk',checkpoint:'copy',to:'bo',cast:[['bo',-16.62,1.64,south,'hold']],lines:[
    ['bo','The red lamp never came on.'],['me','Did it record?'],
    ['bo','Yes. Direct to a loudspeaker on the boat.'],
    ['cj','That fake amp. They’ve got a return wire. Look for a man with two left gloves.']]},
  {do:'identify',checkpoint:'gloves',at:[-11.55,.85],who:'nimbus3',people:[['nimbus2',-12.15,1.7,'cable'],['nimbus3',-11.4,1.1,'amp'],['bo',-10.9,1.8,'record']],
    text:'Find the fake amp at Grove',hint:'Two left gloves. Or just look for the amp by the stairs'},
  {do:'brawl',checkpoint:'studio',level:1,foes:[['nimbus3',-11.4,1.1],['nimbus2',-12.15,1.7]],text:'Get the bootleggers out of the studio'},
  {do:'say',checkpoint:'trade',lines:[
    ['nimbus3','Take it. We only recorded the drummer counting in.'],
    ['me','Seven, eight, nine?'],['ploy','I count however I like.']]},
  {do:'race',checkpoint:'reverse',retryAt:[-11.55,.85],time:50,route:[[-8.64,2.24],[-6.43,3.8],[-4.8,5.41],[-2.6,7.4],[0,6.45]],
    text:'Beat the pirate broadcast to the fountain through the green gates'},
  {do:'soak',checkpoint:'static',items:[[.44,6.34]],prop:'speaker',text:'Drown out the pirate speaker. Spray or use a cup'},
  {do:'say',checkpoint:'air',if:['valve','archive'],lines:[
    ['dao','“…and to the man who brought in the chairs, my thanks.”'],['bo','That was me. They never played that bit.']]},
  {do:'say',checkpoint:'take',if:['valve','band'],lines:[
    ['ploy','Red light. Green light. We’re on.'],['bo','That’s the first new sound out of that studio since I had hair.']]}
];
