// Points for driving with style: jumps, spins, long slides, wheelies and
// close calls. Chaining them raises the score. A little cash comes with it.
import {clamp} from './model.js';

const {abs,hypot,atan2,round,max}=Math;
export function stunts(world,api,awards){
  let chain=0,rest=0,slide=0,slip=0,quiet=0,wheel=0,calls=0;
  function award(v,title,points,extra={}){
    chain=rest>0?Math.min(4,chain+.5):1;rest=5.5;
    const score=round(points*chain/10)*10;
    world.emit('stunt',{title,score,chain,x:v.x,y:v.y,z:v.z,speed:hypot(v.vx,v.vz),vehicle:v,air:0,spin:0,...extra});
    world.pay(awards.take(clamp(round(score/45),1,12)),'stunt');
  }
  function endSlide(v){
    if(slide>.75)award(v,slide>2.4?'Epic drift':slide>1.4?'Long drift':'Drift',70*slide+90*slip/slide);
    slide=slip=0;
  }
  function endWheel(v){
    if(wheel>1)award(v,wheel>3?'Endless wheelie':'Wheelie',85*wheel);
    wheel=0;
  }
  api.nearMiss=(v,who)=>{
    calls=max(0,calls)+1;
    if(calls===1)award(v,'Close call',40+40*hypot(v.vx,v.vz),{target:who});
  };
  return {
    stop(){slide=slip=wheel=chain=rest=0},
    land(v,{air,spin,flip,landing}){
      const turns=abs(spin),over=abs(flip);
      if(landing>=2.2||air<(v.spec.sea?.3:.36))return;
      const flips=round(over/6.283),spun=round(turns/3.1416);
      if(air<.5&&!flips&&!spun)return;
      const title=flips?(flips>1?'Double ':'')+(flip>0?'Backflip':'Front flip'):
        spun>=2?spun>=4?'Double spin':'Full spin':spun?'Half spin':air>1.15?'Huge air':air>.75?'Big air':'Clean landing';
      award(v,title,110*air+300*flips+70*spun,{air,spin});
    },
    update(dt){
      rest=max(0,rest-dt);calls=calls>0?max(0,calls-dt*.8):0;
      const v=api.current;
      if(!v||v.weight<1)return;
      const pace=hypot(v.vx,v.vz),angle=abs(atan2(v.drift,abs(v.speed)));
      if(!v.spec.sea&&!v.air&&pace>.45&&angle>.24&&v.speed>0){slide+=dt;slip+=angle*dt;quiet=0}
      else if(slide&&(quiet+=dt)>.3)endSlide(v);
      if(v.wheelie>0)wheel=v.wheelie;
      else if(wheel)endWheel(v);
    }
  };
}
