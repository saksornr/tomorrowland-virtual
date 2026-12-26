// Somebody with a water toy who is trying to soak somebody else: keep a
// good distance, sidestep, hide behind things while the tank fills up.
import {clamp,sin,cos} from './model.js';

const clear=(field,ax,ay,az,bx,by,bz)=>{
  const n=Math.ceil(Math.hypot(bx-ax,bz-az)/.05);
  for(let i=1;i<n;i++){
    const u=i/n;
    if(field.top(ax+(bx-ax)*u,az+(bz-az)*u)>ay+(by-ay)*u)return false;
  }
  return true;
};
export class Brain{
  // skill 0 to 1. bounds {x,z,w,d} keeps a player of the Splash Zone inside.
  constructor(world,puppet,gun,{skill=.5,bounds=null,cover=null}={}){
    this.world=world;this.puppet=puppet;this.gun=gun;
    this.skill=skill;this.bounds=bounds;this.cover=cover;
    this.foe=null;this.time=puppet.look.seed*3;
    this.think=0;this.burst=0;this.rest=.4;this.side=puppet.look.seed%2>1?1:-1;
    this.goal={x:puppet.x,z:puppet.z};this.stuck=0;this.sees=false;
    this.tub=null;this.thirsty=false;
    gun.miss=.1*(1-skill)+.012;
  }
  // Pick a spot to stand: near the best range, off to one side, reachable.
  plan(){
    const {puppet:p,foe,gun,world,bounds}=this,{field}=world;
    const best=Math.min(1.1,gun.tool.range*.62)*(.8+.35*sin(this.time*.7+p.look.seed));
    const a=Math.atan2(p.x-foe.x,p.z-foe.z)+this.side*(.35+.4*sin(this.time*1.3));
    let score=-Infinity;
    const consider=(x,z,bonus)=>{
      if(bounds&&(Math.abs(x-bounds.x)>bounds.w||Math.abs(z-bounds.z)>bounds.d))return;
      if(!field.valid(x,z)||Math.abs(field.floor(x,z)-p.y)>.12)return;
      const d=Math.hypot(x-foe.x,z-foe.z),s=bonus-Math.abs(d-best)*1.7-Math.hypot(x-p.x,z-p.z)*.5;
      if(s>score){score=s;this.goal.x=x;this.goal.z=z}
    };
    for(let i=0;i<6;i++){
      const b=a+(i-2.5)*.42,r=best*(.8+.09*i);
      consider(foe.x+sin(b)*r,foe.z+cos(b)*r,.2*sin(this.time*3+i*2.1));
    }
    if(this.cover&&gun.level<.5)for(const c of this.cover){
      const l=Math.hypot(c.x-foe.x,c.z-foe.z)||1;
      consider(c.x+(c.x-foe.x)/l*(c.r+.06),c.z+(c.z-foe.z)/l*(c.r+.06),.45);
    }
    if(score===-Infinity){this.goal.x=p.x;this.goal.z=p.z}
  }
  update(dt){
    const {puppet:p,gun,world,foe}=this;
    this.time+=dt;
    if(!foe){gun.trigger=false;gun.target=null;p.move(0,0,0,dt);return}
    if(gun.level<=0)this.thirsty=true;
    if(this.thirsty&&this.tub){
      // Off to the barrel. Nobody can shoot with an empty tank.
      gun.trigger=false;gun.target=null;
      const dx=this.tub.x-p.x,dz=this.tub.z-p.z,d=Math.hypot(dx,dz);
      if(d>.13){this.walk(dx,dz,.5,dt);gun.filling=false}
      else{
        p.move(0,0,0,dt);p.face(this.tub,dt);
        gun.filling=true;gun.pour(dt*.55,'plain');
        if(gun.level>=1){gun.filling=false;this.thirsty=false}
      }
      return;
    }
    if((this.think-=dt)<=0){
      this.think=.34+.3*(1-this.skill);
      const tall=foe.look?.height??.224;
      this.sees=clear(world.field,p.x,p.y+p.look.height*.7,p.z,foe.x,foe.y+tall*.6,foe.z);
      if(Math.hypot(this.goal.x-p.x,this.goal.z-p.z)<.09||this.stuck>.4||!this.sees||sin(this.time*2.7)>.6){this.plan();this.stuck=0}
      if(sin(this.time*1.9)>.72)this.side*=-1;
    }
    gun.target=foe;
    const dx=this.goal.x-p.x,dz=this.goal.z-p.z,far=Math.hypot(dx,dz);
    const d=Math.hypot(foe.x-p.x,foe.z-p.z),near=d<gun.tool.range*.98;
    if(far>.04)this.walk(dx,dz,clamp(far*2.4,.12,.3+.22*this.skill),dt);
    else p.move(0,0,0,dt);
    // Shoulders to the target, whatever the feet are doing.
    p.face(foe,dt,14);
    if(this.burst>0){
      this.burst-=dt;
      if(this.burst<=0)this.rest=.35+(1-this.skill)*1.1+.4*Math.abs(sin(this.time*5));
    }else if((this.rest-=dt)<=0&&near&&this.sees)this.burst=.5+.9*Math.abs(sin(this.time*3.1));
    gun.trigger=this.burst>0&&near&&this.sees&&p.face(foe,0)<.5;
  }
  walk(dx,dz,pace,dt){
    const moved=this.puppet.move(dx,dz,pace,dt);
    this.stuck=moved<pace*dt*.2?this.stuck+dt:0;
    if(this.stuck>.5){
      // Slide around whatever is in the way.
      this.puppet.move(-dz*this.side,dx*this.side,pace,dt);
      if(this.stuck>1.1){this.side*=-1;this.stuck=.2}
    }
  }
}

