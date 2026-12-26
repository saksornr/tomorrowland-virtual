// A brass solar observatory on a row of stepped towers. The broadcast deck
// stays centred on the island's existing backstage approach.
import {T,TAU,brass,black,gold,alloy,lit,video,sides} from './model.js';
import {stageFloor,lightShow,truss} from './production.js';
export const awning=()=>new T.Group();
export function sunspire(p){
  const ink=alloy(0x15263b),sun=lit(0xffbd53,1.25),ice=lit(0x80f7ef,1.1);
  const dial=p.at(0,2.87,-.55);
  for(const [radius,width,material] of [[1.84,.09,brass],[1.7,.026,sun],[1.33,.05,gold],[.96,.022,ice]]){
    dial.ring(material,0,0,0,radius,width,true,72);
  }
  dial.orb(sun,0,0,.03,.69,.69,.31,32);
  dial.light(0,0,.48,0xffad52,2.1,3.4);
  for(let j=0;j<48;j++){
    const ray=dial.at(0,0,0,0,j*TAU/48);
    const length=j%6===0?.88:j%2===0?.52:.26;
    ray.rod(j%2?brass:gold,[0,1.86,0],[0,1.86+length,0],.086,.009,5);
    ray.box(j%3?sun:ice,0,1.52,.04,.023,j%3?.13:.26,.042);
    if(j%6===0)ray.bulb(0,1.86+length,0,0xffda88,.055,.55,.73,1);
  }
  for(const side of sides){
    for(let i=0;i<6;i++){
      const tower=p.at(side*(2.23+i*.57),0,-.55+.17*i,-side*i*.071);
      const h=1.38+(5-i)*.43;
      tower.box(ink,0,h/2,0,.54,h,.68);
      tower.box(video(i%2?0x1b9cac:0xff782a,i),0,h/2,.35,.41,h-.21,.026);
      tower.box(gold,0,h,0,.58,.1,.71);
      tower.box(ice,side*.24,h/2,.36,.026,h,.022);
      truss(tower.at(0,h,0),.38,.13,3);
      tower.bulb(0,h+.4,0,0x84fff3,.072,.67,1.02,1);
    }
    p.rod(black,[side*1.39,0,-.68],[side*1.39,2.3,-.68],.14);
  }
  stageFloor(p,0,2.24,.86);
  lightShow(p,0,4.6,4.8);
}
