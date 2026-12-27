// Island games, races, stunts, collectibles, shops and properties.
// Coordinates game-races.js, game-stalls.js and game-world.js into one
// Free Roam system matching phone.js, hud.js and docs/sandbox.md.
import {createRaces} from './game-races.js';
import {createStalls} from './game-stalls.js';
import {createWorld} from './game-world.js';
import {obstacle} from './job-rules.js';

export const games=world=>{
  const races=createRaces(world);
  const stalls=createStalls(world);
  const items=createWorld(world),off=[];

  const raceIds=new Set(['race-grand','race-east','race-west','slalom']);
  const stallIds=new Set(['hoops','cans','bell','ducks','danceoff']);

  function start(id){
    if(!world.enabled)return false;
    const blocked=obstacle(world,{game:false});
    if(blocked){world.toast(blocked);return false}
    if(raceIds.has(id)){
      stalls.stop(false);
      return races.start(id);
    }
    if(stallIds.has(id)){
      if(world.journey.riding&&!world.byId.vehicles?.dismount(true))return false;
      races.stop(false);
      return stalls.start(id);
    }
    return false;
  }
  function stop(){
    return races.stop(true)||stalls.stop(true);
  }
  function bestOffer(a,b){
    if(!a)return b;
    if(!b)return a;
    const ra=(a.priority||0)*100-a.distance;
    const rb=(b.priority||0)*100-b.distance;
    return ra>=rb?a:b;
  }
  return {
    id:'games',
    get current(){return races.current??stalls.current??null},
    get busy(){return races.busy||stalls.busy},
    get ramps(){return races.ramps},
    races,stalls,world:items,
    warm:races.warm,
    list:()=>[...races.list(),...stalls.list()],
    collection:()=>items.collection(),
    shop:()=>items.shop(),
    buy:id=>items.buy(id),
    collect:(kind,id)=>items.collect(kind,id),
    start,stop,
    enter(){
      off.push(world.on('grabbed',stop),world.on('down',stop));
      races.enter();
      stalls.enter();
      items.enter();
    },
    leave(){
      for(const remove of off.splice(0))remove();
      races.leave();
      stalls.leave();
      items.leave();
    },
    update(dt,journey){
      races.update(dt,journey);
      stalls.update(dt,journey);
      items.update(dt,journey);
    },
    frame(){},
    command(name,down){
      return stalls.command(name,down);
    },
    offer(journey){
      if(races.active)return null;
      if(stalls.active)return stalls.offer(journey);
      const play=obstacle(world)?null:bestOffer(races.offer(journey),stalls.offer(journey));
      return bestOffer(play,items.offer(journey));
    },
    blips:()=>[...races.blips(),...stalls.blips(),...items.blips()],
    save(){
      const r=races.save(),s=stalls.save(),w=items.save();
      if(!r&&!s&&!w)return undefined;
      return {races:r,stalls:s,world:w};
    },
    load(data){
      if(!data||typeof data!=='object')return;
      races.load(data.races);
      stalls.load(data.stalls);
      items.load(data.world);
    }
  };
};
