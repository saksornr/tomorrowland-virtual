// The green tent on the east side of the gate. Pin the open ground in
// front of the counter so a walking route can reach it.
import {Batch,T,lit} from './model.js';
import {lightField} from './lighting.js';
import {lettering} from './heat-kit.js';

const place={name:'Crew room',x:2.78,z:10.72};
const locked='Finish the first job in any two story threads.';
const upgrades=[
  ['discount','Market pass',260,.2,'20% off at island shops.'],
  ['repair','Tool bench',175,.5,'Cut parked repair time by 50%.'],
  ['cover','Costume rack',145,.3,'Disguises last 30% longer.'],
  ['delivery','Dispatch desk',220,.25,'25% more time on timed deliveries.'],
  ['firstaid','Medic bag',110,.5,'Pay half price for first aid.']
].map(([id,title,price,value,detail])=>({id,title,price,value,detail}));
const item=id=>upgrades.find(o=>o.id===id);

function sign(world,open){
  const b=new Batch(),p=b.root;
  const trim=lit(open?0x62ffd1:0xffad76,1.3);
  p.box(0x142438,0,0,0,.54,.157,.014);
  for(const s of [-1,1]){
    p.box(trim,0,.074*s,.009,.54,.005,.005);
    p.rod(0xd4a965,[s*.2,-.07,-.008],[s*.18,-.1,-.17],.006);
    p.orb(trim,.226*s,0,.009,.012,.012,.012,6);
  }
  lettering(p.at(0,.022,.01),'CREW ROOM',.05,lit(0xffedbd),.23,0);
  lettering(p.at(0,-.038,.01),open?'OPEN':'CLOSED',.031,trim,.24,0);
  lightField(b.lights).illuminate(b.finish());
  const mesh=new T.Mesh(b.geometry,world.material);
  mesh.rotation.y=-Math.PI/2;
  mesh.position.set(2.89,1.366,10.774);
  return mesh;
}

const replies={
  sound1:['CJ','I can hear my own voice in the monitors again. What a relief.'],
  sound2:['Dre','That drum is getting my phone number painted on it.'],
  sound3:['Toni','The negatives are safe with me.'],
  sound4:['CJ','The amp is warm. Come hear how the bass sounds now.'],
  style1:['Mali','The blue really catches the light. Thanks for finding those stones.'],
  style2:['Pim','The petals made it. There’s one in my shoe.'],
  style3:['Nara','We got our eight counts. The front row took another eight.'],
  style4:['Mali','I’m still picking paint out of my hair. Worth it.'],
  street1:['Noi','Empty bowls came back. That’s how I know they liked it.'],
  street2:['Kit','I made a second copy of that tape. Just in case.'],
  street3:['Bex','The generator’s in place. Remind me to thank the crew.'],
  sound5:['CJ','That pirate signal gave us quite a chase.'],
  sound6:['Dre','I could hear the relay all the way out on the ferry.'],
  style5:['Mali','Every costume has a name sewn in it now.'],
  style6:['Pim','Those lanterns drew a crowd all the way down the path.'],
  street4:['Bex','Everyone off the pier and accounted for. Good work.'],
  street5:['Noi','The convoy got through. Dinner’s on me.']
};
const choices={
  cable:{drum:'You ran that drum down!',spare:'Good call borrowing the spare.'},
  vance:{poster:'I kept a print of the noticeboard photo for you.',security:'Security signed for the photo. I kept the receipt.'},
  gems:{steady:'I’m glad you let me stall the sweepers.',race:'You beat the sweepers to it!'},
  soup:{walk:'You walked all that way without spilling a drop?',scooter:'I found a soup spoon in my scooter basket.'},
  generator:{road:'Next time I’m riding shotgun over those ramps.',waterfront:'The waterfront was a smart way round.',crew:'Noi wants her cart back.'},
  transmitter:{weather:'Kit’s back on air. No more ads in the forecast.',ferry:'Vera and Kit are sharing the hour. I like the double act.'},
  relay:{east:'The deckhands want another slot on the radio.',sunrise:'The night crew want prints of that photo.'},
  costume:{mend:'I can see the new brim from here when the wheel goes round.',lend:'Half the market has tried on that hat.'},
  parade:{arch:'Everyone under the arch knew the steps.',pool:'That photo caught every lantern twice.'},
  evacuation:{porters:'The porters made it out with dry socks.',vendor:'Ploy is safe. Look for a balloon on Lek’s whistle.'},
  convoy:{market:'The traders finished the last pot in five minutes.',stage:'The stage crew saved me a seat. First time in eleven years.'}
};
const response={sound1:'cable',sound3:'vance',style1:'gems',street1:'soup',street3:'generator',
  sound5:'transmitter',sound6:'relay',style5:'costume',style6:'parade',street4:'evacuation',street5:'convoy'};
const incidentReplies={
  cart:['Noi','The cart made the lunch run. I saved you a bowl.'],
  soundcheck:['CJ','Both channels quiet at last. My ears thank you.'],
  dancer:['Nara','You found our missing dancer just in time for the first count.'],
  mural:['Mali','The mural looks like new. Thanks for saving it.'],
  generator:['Bex','The lights are on at the pier. That generator will hold.'],
  ferry:['Kit','The last passenger just waved from the ferry. Good work.']
};
const endings={
  crowd:'I watched a whole crowd turn into a crew. Your photo did that.',
  guards:'Security helped us finish the show. I owe them an apology.',
  solo:'You brought those lights back on your own. I saw it from the booth.'
};

const count=(done,total)=>({done,total});
const all=o=>o.total>0&&o.done>=o.total;
function milestones({story,contracts,medals,routes,venues,incidents,upgrades},jobs){
  return [
    ['start','First shift','Finish a story job.',story.done>0],
    ['room','Spare key','Open the crew room.',jobs?.crewRoom],
    ['sound','Sound crew','Finish Night Run.',jobs?.isDone?.('sound4')],
    ['style','Full colour','Finish Wet Paint.',jobs?.isDone?.('style4')],
    ['street','Street crew','Finish Ramp Season.',jobs?.isDone?.('street3')],
    ['story','The last set','Finish the story.',all(story)],
    ['contract','On call','Finish a contract.',contracts.done>0],
    ['contracts','Full book','Finish every contract.',all(contracts)],
    ['routes','Both sides','Finish every choice route.',all(routes)],
    ['gold','Pure gold','Win a gold job medal.',medals.gold>0],
    ['venues','Open gates','Free every venue.',all(venues)],
    ['help','Helping hand','Help at an incident.',incidents.done>0],
    ['incidents','Good neighbour','Help at every kind of incident.',all(incidents)],
    ['kit','Moving in','Buy a crew upgrade.',upgrades.done>0],
    ['upgrades','Fully equipped','Buy every crew upgrade.',all(upgrades)]
  ].map(([id,title,detail,earned])=>({id,title,detail,earned:!!earned}));
}

export function crewRoom(world){
  const systems=world.byId,owned=new Set(),off=[],signs=[];
  const open=()=>systems.jobs?.crewRoom===true;
  const owns=id=>open()&&owned.has(id);
  const near=()=>world.enabled&&world.journey.walking&&!world.player.down&&!systems.heat?.custody?.active&&world.distance(place)<.46;
  let board=null,busted=false,inbox=[],earned=new Set();
  function ledger(){
    const jobs=systems.jobs,j=jobs?.ledger?.(),i=systems.incidents?.ledger?.();
    const venues=systems.island?.venues??[];
    // Incident totals include repeats. Count distinct rescues for the ledger.
    const finished=Object.entries(i?.finished??{}).filter(([id,n])=>Object.hasOwn(incidentReplies,id)&&Number.isSafeInteger(n)&&n>0);
    const facts={
      story:j?.story??count(0,0),contracts:j?.contracts??count(0,0),routes:j?.routes??count(0,0),
      medals:j?.medals??{gold:0,silver:0,bronze:0},
      incidents:{...count(finished.length,Object.keys(incidentReplies).length),rescues:finished.reduce((sum,[,n])=>sum+n,0),finished:Object.fromEntries(finished)},
      venues:count(venues.filter(v=>(systems.island.control?.(v.id)??v.control)==='free').length,venues.length),
      upgrades:count(owned.size,upgrades.length)
    };
    return {...facts,milestones:milestones(facts,jobs)};
  }

  // Text and awards are rebuilt from committed facts. Saves contain only
  // the order and read state of letters that still belong in this inbox.
  function letters(facts){
    const jobs=systems.jobs,flags=jobs?.flags??{},out=new Map();
    const add=(id,name,text)=>out.set(id,{id,name,text});
    for(const [id,[name,text]] of Object.entries(replies)){
      if(!jobs?.isDone?.(id))continue;
      const key=response[id];
      const options=choices[key],value=flags[key];
      add(id,name,options&&typeof value==='string'&&Object.hasOwn(options,value)?options[value]:text);
    }
    if(open())add('room','Bex','We have a key! Look for the crew room at the green tent east of the gate.');
    for(const v of systems.island?.venues??[]){
      const control=systems.island.control?.(v.id)??v.control;
      if(control==='free')add('free.'+v.id,'Nara','The Nimbus signs are down at '+v.name+'. Come dance.');
      else if(control==='contested')add('gate.'+v.id,'Nara','Our first banner is up at '+v.name+'.');
    }
    for(const id of Object.keys(facts.incidents.finished))add('help.'+id,...incidentReplies[id]);
    if(busted)add('busted','Kit','Heard security walked you out. Break their line of sight and leave the search area next time.');
    if(jobs?.isDone?.('finale')&&typeof jobs.ending==='string'&&Object.hasOwn(endings,jobs.ending))add('ending','CJ',endings[jobs.ending]);
    return out;
  }
  function refresh(saved){
    const facts=ledger(),pending=letters(facts);
    const old=!saved?inbox:Array.isArray(saved.mail)?saved.mail.slice(0,pending.size):[];
    inbox=[];
    for(const m of old){
      if(!pending.has(m?.id))continue;
      inbox.push({...pending.get(m.id),unread:m.unread===true});
      pending.delete(m.id);
    }
    for(const m of pending.values())inbox.unshift({...m,unread:!saved});
    for(const m of facts.milestones)if(m.earned&&!earned.has(m.id)){
      earned.add(m.id);
      if(!saved)world.emit('milestone',{id:m.id,title:m.title});
    }
    if(world.renderer&&world.enabled){
      const index=Number(open());
      const next=signs[index]??=sign(world,open());
      if(next!==board){
        board?.removeFromParent();board=next;world.parent.add(board);
      }
    }
    if(!saved&&pending.size)world.save();
  }
  function buy(id){
    const o=item(id);
    if(!o||!open()||!near()||owns(id)||!Number.isFinite(world.cash)||world.cash<o.price)return false;
    // spend() saves synchronously. Persist the item and price together.
    owned.add(id);
    if(!world.spend(o.price,o.title)){owned.delete(id);return false}
    refresh();
    world.emit('upgrade',{id});
    return true;
  }
  return {
    id:'crew',place,locked,near,owns,buy,ledger,
    get open(){return open()},
    perk:id=>owns(id)?item(id).value:0,
    list:()=>upgrades.map(o=>({...o,owned:owns(o.id)})),
    get unread(){return inbox.filter(m=>m.unread).length},
    messages:()=>inbox.map(m=>({...m})),
    read(){
      if(!inbox.some(m=>m.unread))return;
      for(const m of inbox)m.unread=false;
      world.save();
    },
    load(saved){
      owned.clear();earned.clear();
      if(open()&&Array.isArray(saved?.owned))for(const id of saved.owned)if(item(id))owned.add(id);
      // Sprint 2 recorded arrests in security, before there was an inbox.
      const arrests=systems.heat?.records?.busts;
      busted=saved?.busted===true||Number.isSafeInteger(arrests)&&arrests>0;
      refresh(saved&&typeof saved==='object'?saved:{});
    },
    save(){return {owned:[...owned],busted,mail:inbox.map(({id,unread})=>({id,unread}))}},
    enter(){
      refresh({mail:inbox});
      off.push(world.on('job',e=>{if(e.state==='done')refresh()}),
        world.on('incident',e=>{if(e.state==='done')refresh()}),
        world.on('busted',()=>{if(!busted){busted=true;refresh()}}));
      for(const type of ['crew','venue','ending'])off.push(world.on(type,()=>refresh()));
    },
    leave(){for(const remove of off.splice(0))remove();board?.removeFromParent();board=null},
    offer(){
      if(!near())return null;
      return {label:open()?'Enter crew room':'Crew room · Closed',distance:world.distance(place),priority:.6,
        use(){if(near())world.emit('visitCrew',{open:open()})}};
    },
    blips:()=>[{...place,label:place.name+(open()?'':' · Closed'),size:10,color:open()?'#74ffda':'#ffac86'}]
  };
}
