// Water points: where they are, what they look like from nearby, and how a
// tank fills up. Hold R, or press E, with a water toy in reach of one.
import {TAU,clamp,cos,mix,sin} from './model.js';
import {arsenal,upgrades,waters} from './arsenal.js';
import {Stamps,build,facts,reachOf} from './soak-props.js';

// yaw is the way the open side faces: 0 is north (-z), PI is south.
// Pools were part of the island already. r is where their rim ends.
export const spots=[
  {id:'gate',name:'Gate Taps',kind:'station',x:-2.5,z:9.3,yaw:-.66},
  {id:'market',name:'Market Taps',kind:'station',x:-4.25,z:9.86,yaw:Math.PI},
  {id:'lanterns',name:'Lantern Taps',kind:'station',x:4.42,z:5.62,yaw:1.72},
  {id:'grove',name:'Grove Taps',kind:'station',x:-11.75,z:1.52,yaw:.06},
  {id:'wheel',name:'Sky Wheel Taps',kind:'station',x:9.62,z:-4.26,yaw:Math.PI/2},
  {id:'tidal',name:'Tidal Taps',kind:'station',x:15.95,z:2.18,yaw:Math.PI+.1},
  {id:'arena',name:'Arena Taps',kind:'station',x:-4.3,z:-2.32,yaw:-.12},
  {id:'fountain',name:'Sun Fountain',kind:'pool',x:0,z:4.291,r:1.3,post:.62},
  {id:'fallsWest',name:'West Falls',kind:'pool',x:-5.033,z:-.67,r:1.62,post:2.3},
  {id:'fallsEast',name:'East Falls',kind:'pool',x:5.033,z:-.67,r:1.62,post:-2.3},
  {id:'sunrise',name:'Sunrise Pier Pump',kind:'pump',x:.58,z:15.3,yaw:Math.PI/2},
  {id:'west',name:'West Pier Pump',kind:'pump',x:-19.32,z:2.08,yaw:.19},
  {id:'east',name:'East Pier Pump',kind:'pump',x:19.92,z:2.66,yaw:2.85},
  {id:'beacon',name:'Beacon Key Pump',kind:'pump',x:19.88,z:-4.16,yaw:Math.PI/2},
  {id:'retreat',name:'Palm Retreat Shower',kind:'shower',x:-17.05,z:-12.1,yaw:0},
  {id:'cove',name:'South Cove Shower',kind:'shower',x:10.35,z:11.15,yaw:.1},
  {id:'tower',name:'Splash Tower',kind:'tower',x:13.45,z:5.45,yaw:Math.PI/2}
];
// How fast each kind pours compared with a plain tap.
const rates={station:1,pump:.85,shower:.8,tower:2.6,tub:1.5,pool:1.3,bar:1.6};
const colour='#6fb7ff',reach=.2;

export class Refills{
  // kit: {world,view,particles,upgrades}
  constructor(kit){
    this.kit=kit;
    this.stamps=new Stamps(kit.world.field);
    this.places=spots.map(s=>this.settle({...s}));
    this.job=null;
    this.marks=this.places.map(p=>({x:p.x,z:p.z,color:colour,size:.8,label:p.name,id:p.id,place:p}));
    this.order=[];
    this.near={place:null,distance:Infinity};
  }
  settle(p){
    const {field}=this.kit.world;
    p.built=null;
    if(p.kind==='pool'){
      // A sign on the walkable side tells people that they can dip in.
      const a=p.post,x=p.x+sin(a)*(p.r+.1),z=p.z+cos(a)*(p.r+.1);
      const at=field.nearest(x,z,.6)??{x,z};
      p.sign={kind:'post',x:at.x,z:at.z,yaw:Math.atan2(p.x-at.x,p.z-at.z)};
      return p;
    }
    p.y=field.floor(p.x,p.z);
    [p.dx,p.dz]=reachOf(p,facts[p.kind].dock);
    return p;
  }
  // Used by the stalls and the Splash Zone for their own places.
  add(place){
    const p=this.settle(place);
    this.places.push(p);
    if(p.mark!==false)this.marks.push({x:p.x,z:p.z,color:p.color??colour,size:.8,label:p.name,id:p.id,place:p});
    return p;
  }
  enter(){
    for(const p of this.places){
      const s=p.sign??p;
      if(s.kind!=='pool')this.stamps.add(s.x,s.z,s.yaw,facts[s.kind].solid);
    }
  }
  leave(){
    this.stop();this.stamps.lift();
    for(const p of this.places)if(p.built)p.built.group.visible=false;
  }
  gap(p,body){
    if(p.kind==='pool')return Math.max(0,Math.hypot(body.x-p.x,body.z-p.z)-p.r);
    if(p.round)return Math.max(0,Math.hypot(body.x-p.x,body.z-p.z)-.07);
    return Math.max(0,Math.hypot(body.x-p.dx,body.z-p.dz)-.03);
  }
  level(p,body){
    const y=p.kind==='pool'?this.kit.world.field.floor(p.sign.x,p.sign.z):p.y;
    return Math.abs(y-body.y)<.16;
  }
  // The water point within reach, or null.
  within(body){
    const {near}=this;
    near.place=null;near.distance=Infinity;
    for(const p of this.places){
      if(Math.abs(p.x-body.x)>2||Math.abs(p.z-body.z)>2||p.shut||p.kind==='shack'||p.kind==='bar')continue;
      const d=this.gap(p,body);
      if(d<reach&&d<near.distance&&this.level(p,body)){near.place=p;near.distance=d}
    }
    return near.place;
  }
  // Closest free water for a hint or for a thirsty rival.
  nearest(x,z){
    let best=null,range=Infinity;
    for(const p of this.places){
      if(p.shut||p.kind==='bar'||p.kind==='shack')continue;
      const d=Math.hypot(p.x-x,p.z-z)-(p.r||0);
      if(d<range){range=d;best=p}
    }
    return best&&{place:best,distance:range};
  }
  // auto keeps filling until the tank is full. Without it, the button must
  // stay down. water names what comes out, share limits how much of it.
  start(gun,place,{auto=false,water='plain',toys=null,spout=null}={}){
    if(this.job?.gun===gun)return true;
    if(gun.tool.kind==='none')return false;
    this.job={gun,place,auto,water,toys,spout,clock:0,told:0,poured:0};
    gun.filling=true;
    this.tell(true);
    return true;
  }
  stop(done=false){
    const {job}=this;
    if(!job)return;
    this.job=null;
    job.gun.filling=false;
    this.kit.world.emit('refill',{...job.gun.where(),weapon:job.gun.tool.id,on:false,done,level:job.gun.level,
      amount:job.poured,place:job.place.id,by:job.gun.owner});
  }
  tell(on){
    const {gun,place,poured}=this.job;
    this.job.told=.3;
    this.kit.world.emit('refill',{...gun.where(),weapon:gun.tool.id,on,level:gun.level,amount:poured,place:place.id,by:gun.owner});
  }
  update(dt){
    const {job,kit}=this;
    if(!job)return;
    const {gun,place}=job;
    job.clock+=dt;job.told-=dt;
    const away=this.gap(place,gun.owner)>reach+.09||!gun.owner.walking;
    if(away||gun.wanted!==gun.tool.id||gun.tool.kind==='none'||!job.auto&&!job.held||gun.trigger){this.stop();return}
    // The pump delivers with each stroke, everything else runs freely.
    const beat=place.kind==='pump'?.35+1.3*Math.max(0,sin(job.clock*5.2)):1;
    const quick=1+upgrades.tap.step*gun.upgrades.tap;
    if(job.clock>.28){
      const share=dt*beat*quick*rates[place.kind]/(gun.tool.fill*gun.capacity);
      const before=gun.level;
      gun.pour(share,job.water);
      job.poured+=gun.level-before;
      // Toys on your back top up at the same time.
      if(job.toys)for(const id of job.toys)if(id!==gun.tool.id&&arsenal[id].kind!=='none'){
        const t=gun.tank(id);
        if(t.water==='plain'||t.level<.02)gun.pour(share,'plain',id);
      }
    }
    if(job.told<=0)this.tell(true);
    if(gun.level>=1)this.stop(true);
  }
  // Build what is close, one a frame, and hide what is far away.
  frame(camera,quality,time){
    const {world,view}=this.kit,{x,z}=camera.position,far=[6.5,9,13][quality];
    let best=null,range=far*.86;
    for(const p of this.places){
      const s=p.sign??p,d=Math.hypot(s.x-x,s.z-z);
      if(p.built)p.built.group.visible=d<(p.kind==='tower'?far*1.8:p.sign?far*.6:far);
      else if(d<range*(p.kind==='tower'?1.7:1)){best=p;range=d}
    }
    if(best){
      const s=best.sign??best;
      best.built=build(world,s.kind,s.x,world.field.floor(s.x,s.z)||best.y,s.z,s.yaw,{side:best.side});
      world.parent.add(best.built.group);
    }
    const {job}=this,close=[2,3,4][quality];
    for(const p of this.places){
      const b=p.built;
      if(!b||!b.group.visible||Math.abs(p.x-x)>close||Math.abs(p.z-z)>close)continue;
      const busy=job?.place===p?job:null;
      if(b.arm){
        const s=b.swing,u=busy?.5-.5*cos(busy.clock*5.2):0;
        b.arm.rotation.x=mix(s.to,s.from,u);
      }
      this.pour(p,b,busy,time);
    }
  }
  // Running water: into the tank while filling, or a drip now and then.
  pour(p,b,busy,time){
    const {view,particles,world}=this.kit,{spouts}=b;
    const water=busy?waters[busy.water]:waters.plain;
    if(busy&&busy.clock>.12){
      const gun=busy.gun,[mx,my,mz]=gun.muzzle;
      const s=spouts[busy.spout??=nearestSpout(spouts,mx,mz)];
      if(s){
        const strong=p.kind==='pump'?clamp(.25+sin(busy.clock*5.2)):1,r=(p.kind==='tower'?.0052:.0027)*strong;
        // Water falls straight down and the toy is held under it.
        view.strand(s[0],s[1],s[2],mix(s[3],mx,.5),p.kind==='pump'?s[4]:Math.min(s[1]-.02,my),mix(s[5],mz,.5),r,water,0);
      }
      if((busy.drops=(busy.drops||0)-1)<=0){
        busy.drops=5;
        const x=s?mix(s[3],mx,.5):mx,y=s?Math.min(s[1]-.02,my):world.field.floor(gun.owner.x,gun.owner.z)+.05,z=s?mix(s[5],mz,.5):mz;
        particles?.({kind:water.foam?'foam':'splash',x,y,z,vy:.14,count:p.kind==='tower'?5:3,spread:.12,color:water.tint,glow:water.glow});
        view.wet(x+.03*sin(time*7),z+.03*cos(time*9),.035,water.tint,water.glow,0,.5);
      }
    }else if(spouts[0]&&p.kind!=='bar'){
      // One tap always drips.
      const s=spouts[0],u=(time*.7+p.x)%1;
      if(u<.24)view.orb(s[0],s[1]-.5*1.226*(u*1.4)**2,s[2],.0016,0,1,0,1.3,drip,1,p.x%1,.08,1);
    }
    if(b.rain&&p.rain>.02){
      const [x,y,z,r]=b.rain,n=11;
      for(let i=0;i<n;i++){
        const a=i*2.4,q=r*Math.sqrt((i+.5)/n),X=x+q*cos(a),Z=z+q*sin(a);
        view.strand(X,y,Z,X+q*.35*cos(a),p.y+.006,Z+q*.35*sin(a),.0011*p.rain,waters.plain,0);
      }
      if((p.drops=(p.drops||0)-1)<=0){
        p.drops=3;
        const a=time*37%TAU;
        particles?.({kind:'splash',x:x+.05*cos(a),y:p.y+.012,z:z+.05*sin(a),vy:.12,count:3});
        view.wet(x+.03*cos(a),z+.03*sin(a),.09,waters.plain.tint,0,0,.4);
      }
    }
  }
}
const drip=[.8,.92,1];
function nearestSpout(spouts,x,z){
  let best=-1,range=Infinity;
  spouts.forEach((s,i)=>{const d=Math.hypot(s[0]-x,s[2]-z);if(d<range){range=d;best=i}});
  return best;
}
