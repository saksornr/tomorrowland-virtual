// What security borrows from the other systems of the sandbox: golf carts,
// water cannons and people who can take a punch. Each part simply stays
// away while its system is missing.
import {clamp} from './model.js';

const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export function task(world,squad,nav,{custody}){
  const {journey,field}=world,carts=[],{target}=squad;
  let wait=2,think=0;
  const garage=()=>world.byId.vehicles,arms=()=>world.byId.soakers,ring=()=>world.byId.brawl;

  // ---- Golf carts
  function crew(){
    // Whoever is far away and unseen, or somebody new.
    const g=squad.closest(squad.guards,target,g=>!g.out&&!g.chief&&g.mode!=='hold'&&(g.responding||g.mode==='post')&&gap(g,target)>3&&!squad.viewed(g.x,g.z));
    return g||(squad.guards.length<squad.cap()?squad.add(null):null);
  }
  function call(){
    const v=garage();
    if(!v?.spawn||!v.board||!target.land)return false;
    const at=squad.backstage(2.6,4.6);
    if(!at)return false;
    const cart=v.spawn('cart',at.x,at.z,Math.atan2(at.x-target.x,at.z-target.z),{crew:true});
    if(!cart)return false;
    if(squad.viewed(cart.x,cart.z)){v.remove(cart);return false}
    const c={v:cart,riders:[],path:null,index:1,plan:0,stuck:0,time:0,done:0};
    for(let seat=0;seat<2;seat++){
      const g=crew();
      if(!g)break;
      nav.release(g.puppet);
      g.responding=true;g.set('ride');g.gesture.set(null);
      v.board(cart,g.puppet,seat);
      c.riders.push(g);
    }
    if(!c.riders.length){v.remove(cart);return false}
    cart.alarm=true;
    carts.push(c);
    return true;
  }
  function empty(c){
    const v=garage();
    for(const g of c.riders)if(g.mode==='ride'){
      v?.alight?.(c.v,g.puppet);
      if(!field.valid(g.x,g.z)){const p=field.nearest(g.x,g.z,2);if(p)g.puppet.place(p.x,p.z)}
      g.set(squad.stars&&!custody.active?'chase':'return');
    }
    c.riders.length=0;c.v.alarm=false;
  }
  function steer(c,dt,stars){
    const {v}=c,d=gap(v,target);
    c.time+=dt;
    // Somebody took it, or knocked the driver off.
    if(v.rider==='visitor'||!c.riders.length||c.riders.some(g=>g.mode!=='ride')){empty(c);return false}
    if(!stars||custody.active||!target.land){
      v.drive?.({brake:1});
      if(Math.abs(v.speed)<.1)empty(c);
      return c.riders.length>0;
    }
    const know=squad.seen?squad.live:squad.shared,near=gap(v,know);
    // Pull up a few steps away from somebody on foot and jump out.
    const room=.34+Math.max(0,v.speed)*.55;
    if(target.foot&&near<room||!target.foot&&target.speed<.2&&near<.42||c.time>45){
      v.drive({brake:1});
      if(Math.abs(v.speed)<.13)empty(c);
      return c.riders.length>0;
    }
    c.stuck=Math.abs(v.speed)<.07?c.stuck+dt:Math.max(0,c.stuck-dt);
    if(c.stuck>2.4){
      // Back out once, then continue on foot.
      if(c.backed){empty(c);return false}
      c.back=.9;c.stuck=0;c.backed=true;
    }
    if(c.back>0){c.back-=dt;v.drive({throttle:-1,steer:c.v.id%2?.8:-.8});return true}
    c.plan-=dt;
    if(c.plan<=0){
      c.plan=.7;c.index=1;
      c.path=nav.route(v,{x:know.x+know.vx*clamp(near/1.2,0,1.2),z:know.z+know.vz*clamp(near/1.2,0,1.2)})?.points||nav.route(v,know)?.points||null;
    }
    let goal=know;
    if(c.path&&!nav.straightWalk(v.x,v.z,know.x,know.z)){
      while(c.index<c.path.length-1&&gap(v,c.path[c.index])<.38)c.index++;
      goal=c.path[c.index]||know;
    }
    v.towards(goal.x,goal.z,clamp(near*.9,.3,.98));
    if(d<1.6)c.riders[0].say('chase',1.7);
    return true;
  }
  function wheels(dt,stars){
    wait-=dt;
    const need=stars>2&&target.land&&!custody.active?(stars>3?2:1):0;
    if(carts.filter(c=>c.riders.length).length<need&&wait<=0)wait=call()?14:2.5;
    for(let i=carts.length-1;i>=0;i--){
      const c=carts[i];
      if(c.riders.length&&steer(c,dt,stars))continue;
      // Leave the empty cart where it is until nobody looks.
      c.done+=dt;
      if(c.v.rider==='visitor'||journey.ride===c.v){carts.splice(i,1);continue}
      if(c.done>10&&!squad.viewed(c.v.x,c.v.z)&&gap(c.v,journey)>1.4){garage()?.remove?.(c.v);carts.splice(i,1)}
    }
  }

  // ---- Water cannons
  function hoses(stars){
    const kit=arms();
    if(!kit?.arm)return;
    const most=stars>2?Math.min(3,stars-1):0;
    let n=0;
    for(const g of squad.guards){
      const fit=g.chasing&&!g.fighting&&!g.chief&&g.role>0&&n<most&&!custody.active;
      if(fit)n++;
      if(!fit){if(g.armed&&(!g.chasing||n>=most||custody.active))disarm(g);continue}
      if(!g.armed)g.armed=kit.arm(g.puppet,stars>3?'cannon':'pump')||null;
    }
  }
  function disarm(g){
    if(!g.armed)return;
    arms()?.disarm?.(g.puppet);
    g.armed=null;
  }
  // Keep a distance while spraying, and only at somebody they can see.
  function aim(dt){
    for(const g of squad.guards)if(g.armed){
      const d=gap(g,target);
      const {armed}=g,wave=squad.clock*1.7+g.index*2.1;
      armed.target=g.sees&&d<1.6?journey:null;armed.miss=.055;
      armed.trigger=g.sees&&!g.out&&d<1.3&&d>.16&&Math.sin(wave)>-.25;
      // They carry a big tank on the belt.
      if(!armed.trigger&&armed.level<1)armed.pour?.(dt*.3,'plain');
    }
  }

  // ---- Fists. Guards only fight back at three stars, and only somebody who
  // started it.
  function box(stars){
    const b=ring();
    if(!b?.engage||!b.fighter)return;
    let n=0;
    for(const g of squad.guards)n+=Number(g.fighting);
    const most=stars>2&&squad.clock-(squad.struck??-99)<20&&target.foot&&!custody.active&&!(world.player.down>0)?stars-2:0;
    for(const g of squad.guards){
      if(g.fighting&&(!stars||custody.active||world.player.down>0)){b.disengage?.(g.puppet);continue}
      if(n>=most||g.fighting||g.mode!=='chase'||!g.sees||gap(g,target)>.6)continue;
      b.fighter(g.puppet,{style:'guard',skill:clamp(.22+.09*stars+(g.chief?.2:0)),health:g.chief?150:85,name:g.chief?'Head of security':'Security'});
      b.engage(g.puppet);
      g.lunge=0;n++;
    }
  }
  return {carts,
    update(dt,{stars}){
      wheels(dt,stars);
      think-=dt;
      if(think<=0){think=.3;hoses(stars);box(stars)}
      aim(dt);
    },
    disarm,
    clear(){
      for(const c of carts){empty(c);garage()?.remove?.(c.v)}
      carts.length=0;wait=2;
      for(const g of squad.guards)disarm(g);
    }};
}
