// Real systems on the shipped walk mesh, including the Sprint 2 save shape.
import {assert,createWorld,field} from './harness.mjs';
import {roomLevels} from '../../dist/soundscape.js';
import {crewRoom} from '../../dist/crew-room.js';
import {blipsOf} from '../../dist/roam-ui.js';
import {story,contracts} from '../../dist/missions.js';
import {play} from '../finale-play.mjs';

let seed=941;
Math.random=()=>{seed=seed*16807%2147483647;return seed/2147483647};
const prices={discount:.2,repair:.5,cover:.3,delivery:.25,firstaid:.5};
const saved={cash:1500,jobs:{done:['sound1','sound2','sound3','style1'],
  flags:{cable:'spare',vance:'poster',gems:'steady'},medals:{sound3:'gold',style1:'silver',street1:'gold'}}};
{
  const {world:w,journey:j,events}=createWorld({saved:{jobs:{done:['sound1']},crew:{owned:['cover']}}});
  const c=w.byId.crew;
  assert(!c.open&&!c.owns('cover'));
  assert(field.valid(c.place.x,c.place.z));
  assert(j.reset(c.place));
  assert.match(w.offers(j).label,/Closed/);
  assert.match(c.locked,/two/);
  w.use(j);
  assert.equal(events.at(-1).open,false);
  assert(!c.buy('cover'));
  assert.equal(w.cash,250);
  assert(blipsOf(w).find(m=>m.kind==='crew'&&m.x===c.place.x));
  assert(!blipsOf(w,new Set(['crew'])).some(m=>m.kind==='crew'));
  assert(blipsOf(w).some(m=>m.kind==='contracts'));
  assert(!blipsOf(w,new Set(['contracts'])).some(m=>m.kind==='contracts'));
}
{
  const {world:w,journey:j,store,events}=createWorld({saved});
  const c=w.byId.crew,f=c.ledger();
  assert(c.open);
  assert.equal(f.milestones.length,15);
  assert.equal(new Set(f.milestones.map(m=>m.id)).size,15);
  assert.equal(f.story.done,4);
  assert.equal(f.contracts.done,0);
  assert.equal(f.routes.done,3);
  assert.deepEqual(f.medals,{gold:1,silver:1,bronze:0});
  assert.deepEqual(f.milestones.filter(m=>m.earned).map(m=>m.id),['start','room','gold']);
  assert(c.messages().some(m=>m.text.includes('noticeboard')));
  assert.equal(c.unread,0);
  assert(!c.buy('repair'),'Only at the counter');
  assert(j.reset(c.place));assert.match(w.offers(j).label,/Enter crew/);
  w.use(j);
  assert.equal(events.at(-1).open,true);
  assert.equal(c.perk('constructor'),0);
  assert(!c.buy('__proto__'));
  const items=c.list();
  assert.equal(items.length,5);
  for(const {id,price} of items){
    assert(price>0);
    assert.equal(c.perk(id),0);
    const cash=w.cash;
    w.cash=price-1;
    assert(!c.buy(id));assert.equal(w.cash,price-1);
    w.cash=cash;
    assert(c.buy(id));assert(!c.buy(id));
    assert.equal(c.perk(id),prices[id]);
    assert.equal(w.cash,cash-price);
    const record=store.get('sandbox');
    assert.equal(record.cash,w.cash);assert(record.crew.owned.includes(id));
  }
  assert.deepEqual(events.filter(e=>e.type==='milestone').map(e=>e.id),['kit','upgrades']);
  assert.equal(events.filter(e=>e.type==='upgrade').length,5);
  for(let i=0;i<3;i++){
    w.emit('job',{id:'finale',state:'done'});
    w.emit('incident',{id:'cart',state:'done'});
    w.emit('busted',{fine:10});
  }
  assert.equal(c.unread,1);
  assert.equal(c.messages()[0].id,'busted');
  assert(!events.some(e=>e.type==='say'),'No interruption');
  assert.equal(c.ledger().incidents.done,0);
  assert.equal(c.ledger().story.done,4);
  c.read();w.leave();w.enter();w.emit('busted');
  assert.equal(c.unread,0);
  const restored=createWorld({saved:store.get('sandbox')}).world.byId.crew;
  assert.deepEqual(restored.ledger(),c.ledger());
  assert.deepEqual(restored.messages(),c.messages());
  assert.equal(restored.perk('delivery'),.25);
}
{
  const {world:w}=createWorld({saved:{heat:{busts:3}}});
  const c=w.byId.crew;
  assert.equal(c.messages().filter(m=>m.id==='busted').length,1);
  assert.equal(c.unread,0);
  w.emit('busted');
  assert.equal(c.unread,0);
}
{
  const {world:w}=createWorld({saved:{...saved,crew:{owned:['repair','repair',null,'__proto__',34,'bad'],
    mail:[null,'fake',{id:'ending',unread:true},{id:'room',text:'fake',unread:1}],busted:'true',milestones:['story']}}});
  const c=w.byId.crew;
  assert.deepEqual(c.save().owned,['repair']);
  assert(!c.save().busted&&!c.unread);
  assert(!JSON.stringify(c.messages()).includes('fake'));
  assert(!c.ledger().milestones.find(m=>m.id==='story').earned);
}
{
  const jobs=[...story,...contracts];
  const routes=jobs.flatMap(j=>j.steps.filter(d=>d.do==='choose').flatMap(d=>d.options.map(o=>d.flag+'='+o.value)));
  const {world:w,journey:j}=createWorld({saved:{cash:2000,jobs:{done:jobs.map(j=>j.id),routes,flags:{vance:'security',convoy:'market'},medals:{street1:'gold'}},
    incidents:{finished:{cart:10,ferry:1,dancer:1,generator:1,mural:1,soundcheck:2}}}});
  const c=w.byId.crew;
  j.reset(c.place);
  for(const id in prices)assert(c.buy(id));
  assert.deepEqual(c.ledger().milestones.filter(m=>!m.earned),[]);
  assert.equal(c.ledger().incidents.done,6);
  assert.equal(c.ledger().incidents.rescues,16);
  assert(c.messages().some(m=>m.id==='ending'&&m.text.includes('Security')));
  assert(c.messages().some(m=>m.id==='street5'&&m.text.includes('traders')));
  assert.equal(c.messages().filter(m=>m.id.startsWith('help.')).length,6);
}
{
  // Count a change just once, even with nested venue and job events.
  const {world:w,events}=createWorld({only:[crewRoom]});
  const c=w.byId.crew;
  let done=0,control='nimbus';
  w.byId.jobs={isDone:id=>id==='sound1',ledger:()=>({story:{done,total:12}})};
  w.byId.island={venues:[{id:'grove',name:'Grove'}],control:()=>control};
  w.byId.incidents={ledger:()=>({finished:{cart:12},total:12})};
  done=1;control='contested';w.emit('venue');
  control='free';w.emit('venue');
  w.emit('job',{id:'sound1',state:'done'});w.emit('incident',{state:'done'});
  const awards=events.filter(e=>e.type==='milestone').map(e=>e.id);
  assert.deepEqual(awards,['start','help','venues']);
  assert(!c.messages().some(m=>m.id==='gate.grove'));
  assert.equal(c.messages().filter(m=>m.id==='free.grove').length,1);
  assert.equal(c.ledger().incidents.done,1);
}
{
  // The second broadcast adds a route. It cannot send yesterday's
  // thank-you again or replace the original decision in the inbox.
  const w=createWorld({saved:{jobs:{done:story.map(o=>o.id),ending:'solo'}}});
  const {crew,jobs}=w.world.byId;
  for(const transmitter of ['weather','ferry']){
    assert(jobs.start('sound5'));
    await play(w,{id:'sound5',choices:{transmitter}});
    const notes=crew.messages().filter(m=>m.id==='sound5');
    assert.equal(notes.length,1);
    assert.match(notes[0].text,/forecast/);
    assert.equal(notes[0].unread,transmitter==='weather');
    crew.read();
  }
  assert.equal(crew.ledger().routes.done,2);
  assert.equal(w.events.filter(e=>e.type==='milestone'&&e.id==='contract').length,1);
  const restored=createWorld({saved:w.store.get('sandbox')}).world.byId.crew;
  assert.deepEqual(restored.messages(),crew.messages());
  assert.deepEqual(restored.ledger(),crew.ledger());
}
console.log('Crew room, messages, medals, milestones and old saves passed.');

// Walk the Tidal reference route. Check the raw room sends even before
// the audio clock smooths them, and verify all four acoustic landmarks.
{
  const sample=(x,z)=>roomLevels({x,z,y:field.floor(x,z),field});
  for(const [i,point] of [[0,7],[2.78,10.72],[0,16],[12.38,2.71]].entries())assert(sample(...point)[i]>.9);
  const route=[[16.05,2.85],[14.75,3.42],[13.15,3.9],[12.135,3.4],[12.38,2.71]];
  let peak=0,previous=sample(...route[0]);
  for(let i=1;i<route.length;i++)for(let step=1;step<=100;step++){
    const next=sample(...route[i-1].map((v,j)=>v+(route[i][j]-v)*step/100));
    assert(next.every(v=>v>=0&&v<=1));
    assert(Math.abs(next.reduce((a,b)=>a+b)-1)<1e-6);
    peak=Math.max(peak,...next.map((v,j)=>Math.abs(v-previous[j])));
    previous=next;
  }
  assert(peak<.02);
  console.log('Largest change in early reflections',peak);
}
