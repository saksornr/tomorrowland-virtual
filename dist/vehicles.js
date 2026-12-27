// Vehicles in Free Roam: parked ones, traffic and whatever you drive.
//
// world.byId.vehicles offers this to the other systems:
//   current                  the vehicle the visitor is on, or null
//   last                     the one they used last
//   list()                   every vehicle, see below
//   nearest(x,z,radius,test) the closest one within a radius
//   spawn(kind,x,z,heading,options)
//       kind is cart, buggy, quad, scooter, board or ski. Uses the closest
//       free spot and returns the vehicle, or null if there is no room.
//       options: {crew,colors:[a,b],plate,owned,keep}. Unless keep is set, an
//       idle one is cleared away some minutes after the visitor has left it.
//   remove(vehicle)          take one away
//   call(kind)               bring one to the visitor, for the phone
//   mount(vehicle)           put the visitor on it
//   dismount(quick)          start getting off, or do it at once
//   board(vehicle,puppet,seat)  put a puppet on a seat, 0 drives
//   alight(vehicle,puppet)   put them back on their feet beside it
//   paint(color)             respray the last vehicle, 0xrrggbb
//
// A vehicle has x, y, z, heading, speed (forward, signed), kind, name, top,
// rider (null, 'visitor' or a puppet), owned, crew, colors, rpm (0 to 1),
// spin, skid, surface and air (seconds). A driver other than the visitor uses
//   vehicle.drive({throttle,steer,brake,handbrake,boost})  steer 1 is left
//   vehicle.towards(x,z,pace)   aim at a point and slow down for bends
// Both hold until the next call. vehicle.alarm flashes the lamp of a crew one.
import {clamp,mix,sin,cos,TAU} from './model.js';
import {collide,angle} from './driving.js';
import {catalogue} from './garage.js';
import {Craft} from './ride-craft.js';
import {Bodywork} from './ride-body.js';
import {bystanders} from './ride-crowd.js';
import {traffic} from './ride-traffic.js';
import {prizes} from './island-economy.js';
import {stunts} from './ride-stunts.js';
import {trails} from './ride-trails.js';
import {shoreIslands} from './routes.js';

const {abs,hypot,exp,min,max}=Math;
// Where each vehicle belongs: kind, x, z, heading and livery.
export const fleet=[
  ['cart',1.55,12.2,1.2,0],['scooter',-1.36,10.02,1.2,0],['scooter',-1.27,10.24,1.2,1],['buggy',2.8,11.65,.9,0],
  ['quad',-5.6,11.2,-.6,0],['cart',5,-2.6,1.3,1],['scooter',1.9,5.2,2.4,2],['board',9.7,-6.2,.3,0],
  ['cart',16.6,1.9,1.5,2],['quad',-14.3,1.5,-1.4,1],['scooter',-5.3,8.2,.4,3],['board',-9.4,-1.7,.5,1],
  ['buggy',-13.99,9.06,-.9,1],['cart',9.2,11.3,1,3],
  ['ski',1.35,16.4,3.14,0],['ski',-1.35,16.9,3.14,1],['ski',-19.53,2.63,1.4,2],['ski',19.6,3.65,-1.4,1],['ski',-19.7,-11.9,1.5,0]
];
const verbs={cart:'Drive the golf cart',buggy:'Drive the dune buggy',quad:'Ride the quad bike',
  scooter:'Ride the e-scooter',board:'Ride the hoverboard',ski:'Ride the jet ski'};
const limit=30,patience=150;

export const vehicles=world=>{
  const {journey,field}=world,all=[],bodies=new Map(),spare={};
  const report={air:0,spin:0,flip:0,landing:0},spot={x:0,y:0,z:0,heading:0};
  let paintWaiting=null,clock=0,shore=null,look=0,honked=-9,turn=0;

  const off=[],fee=12,awards=prizes(world,12,24);
  function damage({vehicle:v,speed}){
    if(!v||v!==api.current||!Number.isFinite(speed)||speed<=.53||journey.trial)return;
    const before=v.damage;
    v.damage=clamp(before+Math.min(.42,(speed-.53)*.32));
    if(before<.6&&v.damage>=.6)world.toast('Engine limping. Park for repairs or call it back for free');
  }
  function impound(){
    const v=api.last;
    if(!v||v.rider||v.slot==null||v.impounded||world.distance(v)>1.6||clock-v.left>30)return;
    v.impounded=45;
    world.toast('Impounded. Pay '+fee+' at the ride or wait 45 seconds for free return');
    world.save();
  }
  function create(kind,options){
    const v=new Craft(world,kind,options);
    all.push(v);
    return v;
  }
  // Would a vehicle overlap another one here?
  function crossing(v,x,z,h){
    const [w,l]=v.spec.half,s=sin(h),c=cos(h),y=v.spec.sea?0:field.floor(x,z);
    for(const o of all){
      if(o===v||!o.placed||o.ghost||hypot(o.x-x,o.z-z)>o.spec.half[1]+l+.04||abs(o.y-y)>.3)continue;
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)
        if(o.gap(x+c*w*a-s*l*b,z-s*w*a-c*l*b)<.03)return true;
    }
    return false;
  }
  // Place a vehicle at the closest spot where it fits.
  function settle(v,x,z,heading,reach=1.2){
    for(let r=0;r<=reach;r+=.06){
      const n=r?Math.ceil(r*40):1;
      for(let i=0;i<n;i++){
        const a=i*TAU/n,X=x+r*sin(a),Z=z+r*cos(a);
        if(v.blocked(X,Z,heading,false)||crossing(v,X,Z,heading))continue;
        v.place(X,Z,heading);v.placed=true;v.wake();
        return true;
      }
    }
    return false;
  }
  function home(v){
    const [,x,z,h]=fleet[v.slot];
    if(!settle(v,x,z,h))return false;
    v.owned=false;v.moved=false;v.damage=v.impounded=0;
    return true;
  }
  for(const [slot,[kind,,,,livery]] of fleet.entries()){
    const v=create(kind,{livery,plate:catalogue[kind].names[slot%catalogue[kind].names.length]});
    v.slot=slot;v.home=fleet[slot];
    home(v);
  }

  const api={
    id:'vehicles',last:null,
    get current(){return journey.mode==='ride'&&all.includes(journey.ride)?journey.ride:null},
    list:()=>all,
    // Tow to the original stand for free, or release it here immediately.
    recover(v,paid=false){
      if(!all.includes(v)||v.slot==null||v.rider||v.passengers.some(Boolean))return false;
      if(paid){
        if(!v.impounded||!world.spend(fee,'Impound release'))return false;
        v.impounded=v.damage=0;
      }else if(!home(v))return false;
      world.save();
      return true;
    },
    // Line up a race ride without taking an NPC's vehicle or starting a chase.
    lineUp(kind,x,z,heading){
      const current=api.current;
      const ride=current?.kind===kind?current:api.nearest(x,z,60,v=>v.kind===kind&&v.slot!=null&&!v.rider&&!v.impounded);
      if(current&&ride!==current&&!api.dismount(true))return false;
      if(ride&&!settle(ride,x,z,heading,.54))return false;
      const v=ride??api.spawn(kind,x,z,heading,{owned:true});
      if(!v)return false;
      v.owned=true;
      if(!v.ridden&&!api.mount(v))return false;
      journey.stop();
      Object.assign(journey,{x:v.x,y:v.y,z:v.z,yaw:heading,heading,pitch:journey.first?0:v.def.camera[2],delay:0,speed:0});
      Object.assign(v.cam,{x:v.x,y:v.y+v.hover,z:v.z,arm:0,time:null,fov:0});
      v.weight=1;v.leaving=false;
      return true;
    },
    nearest(x,z,radius=2,test=null){
      let best=null,d=radius;
      for(const v of all){
        const away=hypot(v.x-x,v.z-z);
        if(away<d&&(!test||test(v))){d=away;best=v}
      }
      return best;
    },
    spawn(kind,x,z,heading=0,options={}){
      if(!catalogue[kind]||!Number.isFinite(x)||!Number.isFinite(z))return null;
      if(all.length>=limit){
        const old=all.filter(v=>v.temporary&&!v.rider).sort((a,b)=>world.distance(b)-world.distance(a))[0];
        if(old)api.remove(old);
      }
      const v=create(kind,{plate:options.crew?'CREW':catalogue[kind].names[all.length%catalogue[kind].names.length],
        livery:all.length,temporary:!options.keep,...options,colors:options.colors??(options.crew?catalogue[kind].crew:undefined)});
      v.owned=!!options.owned;
      if(!settle(v,x,z,heading)){all.splice(all.indexOf(v),1);return null}
      return v;
    },
    remove(v){
      const i=all.indexOf(v);
      if(i<0)return;
      if(v===journey.ride&&!api.dismount(true))journey.reset();
      for(const p of [v.rider,...v.passengers])if(p&&p!=='visitor')api.alight(v,p);
      all.splice(i,1);
      v.removed=true;
      if(api.last===v)api.last=null;
      const body=bodies.get(v);
      if(body){body.detach();bodies.delete(v);(spare[v.kind]??=[]).push(body)}
    },
    // Bring the closest idle one of a kind to the visitor.
    call(kind){
      const found=all.filter(v=>(v.kind===kind||v.id===kind)&&!v.rider&&!v.impounded).sort((a,b)=>world.distance(a)-world.distance(b))[0];
      if(!found||journey.mode!=='walk')return null;
      const sea=found.spec.sea,s=sin(journey.yaw),c=cos(journey.yaw);
      const old=[found.x,found.z,found.heading];
      // Behind the camera first, so that it is simply there on turning round.
      for(const [r,a] of [[.5,1.1],[.5,-1.1],[.7,.4],[.7,-.4],[-.5,0],[1,0]]){
        const x=journey.x+s*r*cos(a)+c*r*sin(a),z=journey.z+c*r*cos(a)-s*r*sin(a);
        if(!sea&&abs(field.floor(x,z)-journey.y)>.2)continue;
        if(settle(found,x,z,angle(journey.yaw),sea?1.6:.3)&&(sea||abs(found.y-journey.y)<.25)){
          found.damage=0;found.moved=true;found.left=clock;
          return found;
        }
      }
      found.place(...old);
      return null;
    },
    mount(v){
      if(!world.enabled||!all.includes(v)||v.impounded||v.rider==='visitor'||journey.mode!=='walk'||journey.trial||world.player.down)return false;
      const {heat,games,brawl,soakers}=world.byId;
      if(heat?.custody?.active||games?.stalls?.active||brawl?.ring?.active||soakers?.match?.running)return false;
      const {entry,cam}=v;
      let stolen=false;
      if(v.rider){
        stolen=true;
        lane.evict(v);
        world.emit('crime',{kind:'joyride',severity:2,x:v.x,z:v.z,vehicle:v});
      }else if(!v.shared&&!v.owned){
        const witness=crowd.witness(v.x,v.z,journey.y);
        stolen=!!witness;
        if(witness)world.emit('crime',{kind:'borrow',severity:1,x:v.x,z:v.z,vehicle:v});
      }
      journey.stop();
      journey.dancing=false;journey.dance=0;
      Object.assign(entry,{x:journey.x,y:journey.y+journey.air,z:journey.z,heading:journey.heading});
      Object.assign(cam,{x:v.x,y:v.y+v.hover,z:v.z,arm:0,time:null,fov:0});
      v.rider='visitor';v.weight=0;v.leaving=false;v.pressed=false;v.owned=true;v.moved=true;
      v.controls.handbrake=v.controls.lift=v.controls.trick=false;
      v.wake();
      world.conversation.release(true);
      journey.mode='ride';journey.ride=v;
      journey.air=journey.up=0;journey.speed=0;journey.lean=0;journey.push.x=journey.push.z=0;
      journey.delay=0;journey.zoom=1;
      api.last=v;
      if(paintWaiting!=null&&v.slot!=null){const color=paintWaiting;paintWaiting=null;api.paint(color)}
      world.emit('mount',{vehicle:v,kind:v.kind,stolen,x:v.x,z:v.z});
      return true;
    },
    dismount(quick=false){
      const v=api.current;
      if(!v)return false;
      if(v.leaving&&!quick)return true;
      if(!exit(v,spot)){
        if(!quick){world.toast('Ride up to a pier or a beach to get off');return false}
        const land=field.nearest(v.x,v.z,6);
        if(land)Object.assign(spot,{x:land.x,z:land.z,y:field.floor(land.x,land.z),heading:v.heading});
        else return false;
      }
      Object.assign(v.entry,spot);
      const pace=hypot(v.vx,v.vz);
      // Only jumping off by hand should throw the rider. Fast travel,
      // a change of game and a scene exit all use the quick path.
      if(quick||pace>.62)return finish(v,quick?0:pace);
      v.leaving=true;
      journey.stop();
      return true;
    },
    board(v,p,seat=0){
      if(seat)v.passengers[seat-1]=p;
      else v.rider=p;
      p.mode='ride';p.walking=false;p.vx=p.vz=p.speed=0;
      p.ride={vehicle:v,seat,pose:(m,pivot,body)=>v.guest(m,pivot,body,seat)};
      v.seated(p,seat,0);
      return p;
    },
    alight(v,p){
      if(v.rider===p){v.rider=null;v.drive({brake:1})}
      const i=v.passengers.indexOf(p);
      if(i>=0)v.passengers[i]=null;
      p.mode='walk';p.walking=true;p.ride=null;p.orientation=null;
      if(!exit(v,spot,i%2===0?1:-1)){
        const land=field.nearest(v.x,v.z,4);
        if(land)Object.assign(spot,{x:land.x,z:land.z,heading:v.heading});
        else Object.assign(spot,{x:v.x,z:v.z,heading:v.heading});
      }
      p.place(spot.x,spot.z,spot.heading);
      return p;
    },
    get paintWaiting(){return paintWaiting!=null},
    paint(color){
      // A loan or a passing ride is gone after the job. Keep the paint for
      // something that stays on the island.
      const v=[api.current,api.last].find(v=>v?.slot!=null);
      if(!Number.isFinite(color))return false;
      if(!v){paintWaiting=color;world.save();return true}
      v.colors=[color,v.colors[1]];
      bodies.get(v)?.paint();
      world.save();
      return true;
    },

    load(saved){
      awards.load(saved?.prizes);
      if(Number.isInteger(saved?.paint)&&saved.paint>=0&&saved.paint<=0xffffff)paintWaiting=saved.paint;
      if(!Array.isArray(saved?.parked))return;
      for(const e of saved.parked.slice(0,fleet.length)){
        if(!Array.isArray(e)||e.length<4||!e.slice(0,4).every(Number.isFinite))continue;
        const [slot,x,z,h,color]=e,v=all.find(o=>o.slot===slot);
        if(!v||abs(x)>30||abs(z)>24||v.blocked(x,z,h,false)||crossing(v,x,z,h))continue;
        v.place(x,z,angle(h));
        v.moved=v.owned=true;
        v.damage=Number.isFinite(e[5])?clamp(e[5]):0;
        v.impounded=Number.isFinite(e[6])?clamp(e[6],0,45):0;
        if(Number.isInteger(color)&&color>=0&&color<=0xffffff)v.colors=[color,v.colors[1]];
      }
    },
    save(){
      const parked=all.filter(v=>v.slot!=null&&v.moved&&(v.grounded||v.spec.sea)).map(v=>[v.slot,round(v.x),round(v.z),round(v.heading),v.colors[0],round(v.damage),round(v.impounded)]);
      const prizes=awards.save();
      return parked.length||prizes<12||paintWaiting!=null?{parked,prizes,paint:paintWaiting}:undefined;
    },
    enter(){
      lane.enter();
      off.push(world.on('crash',damage),world.on('busted',impound));
    },
    // Free Roam ends.
    leave(){
      for(const remove of off.splice(0))remove();
      if(api.current&&!api.dismount(true))journey.reset();
      crowd.clear();lane.leave();trail.clear();
      for(const v of [...all])if(v.temporary)api.remove(v);
      for(const body of bodies.values())body.detach();
      world.lens.fov=0;
    },
    offer(j){
      if(!j.walking||j.air)return null;
      let best=null,distance=1;
      for(const v of all){
        if(v.rider&&(!v.driver||abs(v.speed)>.4))continue;
        const reach=v.spec.sea?.66:.15,d=hypot(v.x-j.x,v.z-j.z);
        if(d>reach+.26||abs(v.y-j.y)>(v.spec.sea?1.2:.2))continue;
        const gap=max(0,v.gap(j.x,j.z)),far=gap*(v.spec.sea?.4:1);
        if(gap<reach&&far<distance){best=v;distance=far}
      }
      if(best?.impounded){
        const paid=world.cash>=fee;
        return {label:paid?'Release ride ('+fee+') · free return in '+Math.ceil(best.impounded)+'s':'Return ride to stand (free)',
          distance,vehicle:best,use:()=>api.recover(best,paid)};
      }
      return best&&{label:best.rider?'Take the '+best.name.toLowerCase():verbs[best.kind],distance,vehicle:best,use:()=>api.mount(best)};
    },
    prompt(){
      const v=api.current;
      if(!v)return null;
      if(v.leaving)return '';
      if(v.spec.sea)return shore?'Get off':'';
      return hypot(v.vx,v.vz)>.62?'Jump off':v.spec.open?'Get off':'Get out';
    },
    use(){
      if(!api.current)return false;
      api.dismount();
      return true;
    },
    command(name,down){
      const v=api.current;
      if(!v||name!=='horn'&&name!=='handbrake')return false;
      if(name==='horn'&&down)api.honk(v);
      return true;
    },
    honk(v){
      if(v.rider==='visitor'){
        if(clock-honked<.25)return;
        honked=clock;
        crowd.startle(v);
      }
      world.emit('horn',{x:v.x,y:v.y,z:v.z,vehicle:v,kind:v.kind});
    },
    get busy(){return all.some(v=>v.impounded||v.damage||!v.asleep||v.rider&&v!==journey.ride)||crowd.busy||trail.busy},
    blips(){
      const out=[];
      for(const v of all)if(!v.rider)out.push({x:v.x,z:v.z,color:v.spec.sea?'#7fd8ff':'#8fe6c8',size:v.owned?1.2:.8,label:v.impounded?'Impounded · '+v.name:v.name});
      return out;
    },
    update,frame
  };
  const round=n=>Math.round(n*1000)/1000;

  // A free place to stand beside a vehicle. It starts from the middle, which
  // is always clear, so nobody can step off through a wall.
  const walker={x:0,z:0};
  function exit(v,out,first=v.def.door[0]){
    out.heading=v.heading;
    if(v.spec.sea){
      const land=field.nearest(v.x,v.z,.92);
      if(!land)return false;
      out.x=land.x;out.z=land.z;out.y=field.floor(land.x,land.z);
      out.heading=Math.atan2(v.x-land.x,v.z-land.z);
      return true;
    }
    const [w,l]=v.spec.half,s=sin(v.heading),c=cos(v.heading);
    let best=-1;
    const attempt=(right,ahead)=>{
      const dx=c*right-s*ahead,dz=-s*right-c*ahead;
      walker.x=v.x;walker.z=v.z;
      field.advance(walker,dx,dz);
      const crowded=all.some(o=>o!==v&&hypot(o.x-walker.x,o.z-walker.z)<.3&&o.gap(walker.x,walker.z)<.02&&abs(o.y-v.y)<.2);
      const gap=v.gap(walker.x,walker.z)-(crowded?.1:0);
      if(gap>best+.004){best=gap;out.x=walker.x;out.z=walker.z}
      return gap>.034;
    };
    const near=v.def.door[1];
    const y=()=>{out.y=field.floor(out.x,out.z);return true};
    for(const side of [first,-first])if(attempt(side*(w+.055),near))return y();
    for(const [r,a] of [[0,-l-.055],[0,l+.055],[first*(w+.055),-l*.8],[-first*(w+.055),-l*.8],[first*(w+.055),l*.8],[-first*(w+.055),l*.8]])
      if(attempt(r,a))return y();
    return y();
  }
  function release(v){
    v.rider=null;v.weight=0;v.leaving=false;v.left=clock;
    const c=v.controls;
    c.throttle=c.steer=0;c.brake=.4;c.handbrake=c.boost=c.lift=c.trick=false;
    v.wake();
    stunt.stop();
    world.emit('dismount',{vehicle:v,kind:v.kind,x:v.x,z:v.z});
    world.save();
  }
  // The visitor stands on their own feet again.
  function finish(v,pace=0){
    const {entry}=v;
    if(!field.valid(entry.x,entry.z)&&!exit(v,entry))return false;
    journey.mode='walk';journey.ride=null;
    journey.x=entry.x;journey.z=entry.z;journey.y=field.floor(entry.x,entry.z);
    journey.heading=entry.heading;
    journey.vx=journey.vz=journey.speed=journey.stride=journey.air=journey.up=journey.lean=journey.steer=0;
    journey.island=0;
    for(const i of shoreIslands)if(hypot(journey.x-i.x,journey.z-i.z)<i.r+1.4)journey.island=i.dock;
    if(pace>.3){
      // Off a moving vehicle. The visitor keeps its speed for a moment.
      const x=v.vx/pace,z=v.vz/pace;
      if(pace>.62)throwOff(x,z,pace*.75,3+6*pace);
      else{journey.push.x=v.vx*.8;journey.push.z=v.vz*.8}
    }
    release(v);
    journey.refresh();
    return true;
  }
  // Knocked off, in a direction and at a speed.
  function throwOff(x,z,force,damage){
    const {brawl}=world.byId;
    if(brawl?.tumble)brawl.tumble(journey,{x:journey.x-x,z:journey.z-z,force,up:.16+.14*force,damage:Math.round(damage),cause:'fall'});
    else{journey.push.x=x*min(1.1,force*1.3);journey.push.z=z*min(1.1,force*1.3)}
  }
  api.vacated=v=>{
    // journey.reset() has taken the visitor somewhere else.
    if(v.rider==='visitor')release(v);
    world.lens.fov=0;
  };

  const crowd=bystanders(world,api),lane=traffic(world,api,{create}),stunt=stunts(world,api,awards),trail=trails(world,api);
  lane.use(crowd);

  // Read what the physics noticed since the last step.
  function happenings(v){
    const visitor=v.rider==='visitor';
    if(v.impact>.2){
      if(clock-(v.crashed||-9)>.22){
        v.crashed=clock;
        world.emit('crash',{x:v.impactX,y:v.y+.04,z:v.impactZ,speed:v.impact,vehicle:v,by:v.rider});
        trail.crash(v);
        if(visitor){
          world.shake(clamp(.25+v.impact*.6));
          // Nothing holds a rider on an open vehicle in a hard crash.
          if(v.spec.open&&!v.spec.sea&&v.impact>1.05&&v.weight===1){
            const dx=v.x-v.impactX,dz=v.z-v.impactZ,n=hypot(dx,dz)||1;
            if(exit(v,v.entry)&&finish(v))throwOff(dx/n,dz/n,v.impact*.6,5+8*v.impact);
          }
        }
      }
    }
    v.impact=0;
    if(v.flight||v.landing){
      v.flightReport(report);
      if(report.landing>.35){
        trail.land(v,report.landing);
        if(visitor)world.shake(clamp((report.landing-.3)*.42));
      }
      if(visitor)stunt.land(v,report);
    }
  }
  function update(dt){
    clock+=dt;
    const ride=api.current,ramps=world.ramps?.length?world.ramps:null;
    if(ride){
      if(world.player.down>0)api.dismount(true);
      else if(ride.leaving){
        const {entry}=ride,far=hypot(entry.x-ride.x,entry.z-ride.z);
        ride.weight=max(0,ride.weight-dt/(.36+.3*clamp(far-.25)));
        if(!ride.weight)finish(ride);
      }else if(ride.weight<1){
        const {entry}=ride,far=hypot(entry.x-ride.x,entry.z-ride.z);
        ride.weight=min(1,ride.weight+dt/(.46+.3*clamp(far-.25)));
      }
      if(ride.spec.sea&&(look-=dt)<0){look=.22;shore=field.nearest(ride.x,ride.z,.92)}
      if(ride.weight<1&&!ride.leaving&&!journey.delay){
        const k=1-exp(-5*dt);
        journey.yaw=angle(journey.yaw+angle(ride.heading-journey.yaw)*k);
        journey.pitch=mix(journey.pitch,journey.first?-.04:ride.def.camera[2],k);
      }
    }else if(world.lens.fov){
      world.lens.fov*=exp(-7*dt);
      if(world.lens.fov<.01)world.lens.fov=0;
    }
    lane.update(dt);
    for(const v of all){
      if(v.impounded>0){
        v.impounded=Math.max(0,v.impounded-dt);
        if(!v.impounded){
          home(v);
          world.save();
          world.toast('Impound cleared. Call your ride for free');
        }
      }
      if(!v.rider&&v.damage>0)v.damage=Math.max(0,v.damage-dt/(25*(1-(world.byId.crew?.perk?.('repair')??0))));
      v.ramps=ramps;
      if(v!==ride&&!v.asleep&&!v.ghost){
        v.controls.still=world.reduced;
        v.simulate(dt);
        v.settleBody(dt);
        const c=v.controls;
        const idle=!v.rider&&abs(v.speed)+abs(v.drift)<.004&&abs(v.yawRate)<.02&&!v.air&&abs(v.pitchRate)+abs(v.rollRate)<.05;
        v.calm=idle||!v.rider&&v.spec.sea&&hypot(v.vx,v.vz)<.03?v.calm+dt:0;
        if(!v.rider)c.brake=max(c.brake,.4);
        if(v.calm>.6){v.asleep=true;v.vx=v.vz=v.yawRate=v.skid=0}
      }
      if(v.rider&&v.rider!=='visitor')v.seated(v.rider,0,dt);
      for(const [i,p] of v.passengers.entries())if(p)v.seated(p,i+1,dt);
      if(!v.asleep)happenings(v);
    }
    bump();
    stroll(dt);
    crowd.update(dt);
    stunt.update(dt);
    trail.update(dt);
    tidy();
  }
  // Vehicles against each other.
  function bump(){
    for(let i=0;i<all.length;i++){
      const p=all[i];
      if(p.asleep||p.ghost)continue;
      for(let j=0;j<all.length;j++){
        const q=all[j];
        if(p===q||q.ghost||!q.asleep&&j<i||abs(p.x-q.x)>.5||abs(p.z-q.z)>.5)continue;
        const hit=collide(p,q);
        if(!hit)continue;
        q.wake();
        if(hit>.2&&clock-(p.crashed||-9)>.22){
          p.crashed=q.crashed=clock;
          world.emit('crash',{x:(p.x+q.x)/2,y:p.y+.05,z:(p.z+q.z)/2,speed:hit,vehicle:p.rider==='visitor'||!q.rider?p:q,other:q,by:p.rider||q.rider});
          trail.crash(p);
          if(p.rider==='visitor'||q.rider==='visitor'){
            world.shake(clamp(.2+hit*.5));
            const other=p.rider==='visitor'?q:p;
            lane.rammed(other,hit);
          }
        }
      }
    }
  }
  // Nobody walks through a parked cart.
  function stroll(dt){
    if(!journey.walking||journey.air>.1)return;
    for(const v of all){
      if(v.spec.sea||abs(v.x-journey.x)>.3||abs(v.z-journey.z)>.3||abs(v.y-journey.y)>.12)continue;
      const reach=.024,gap=v.gap(journey.x,journey.z);
      if(gap>reach)continue;
      const s=sin(v.heading),c=cos(v.heading),dx=journey.x-v.x,dz=journey.z-v.z;
      const right=c*dx-s*dz,ahead=-s*dx-c*dz,side=abs(right)-v.spec.half[0]>abs(ahead)-v.spec.half[1];
      const push=min(reach-gap,.7*dt),u=side?Math.sign(right||1)*push:0,w=side?0:Math.sign(ahead||1)*push;
      field.advance(journey,c*u-s*w,-s*u-c*w);
      if(abs(v.speed)>.4&&v.rider){
        journey.push.x+=v.vx*.5;journey.push.z+=v.vz*.5;
      }
    }
  }
  function tidy(){
    // One vehicle per call is plenty.
    const v=all[turn=(turn+1)%all.length];
    if(!v||v.rider||!v.asleep||clock-v.left<patience||world.distance(v)<9)return;
    if(v.slot==null){if(v.temporary)api.remove(v)}
    else if(v.moved){
      const [,x,z]=v.home;
      if(hypot(x-journey.x,z-journey.z)>6)home(v);
    }
  }
  function frame(camera,quality){
    const eye=camera.position,far=[11,17,26][quality],near=[1.9,3.1,4.6][quality];
    let relight=null,closest=Infinity;
    for(const v of all){
      const d=hypot(v.x-eye.x,v.y-eye.y,v.z-eye.z);
      let body=bodies.get(v);
      if(d>far){body?.hide();continue}
      if(!body){
        // Build at most one per frame, so that nothing stutters.
        if(relight==='built'&&v!==journey.ride)continue;
        body=spare[v.kind]?.pop()?.adopt(v)??new Bodywork(world,v);
        bodies.set(v,body);
        if(v!==journey.ride)relight='built';
      }
      if(v.spec.sea&&v.asleep)v.settleAsleep(world.clock??0);
      body.show(d<near*(body.level===0?1.12:1)||v===journey.ride?0:1,quality);
      if(relight!=='built'&&body.dark&&d<closest){closest=d;relight=body}
    }
    if(relight&&relight!=='built')relight.relight();
    crowd.frame(camera);
    trail.frame();
  }
  return api;
};
