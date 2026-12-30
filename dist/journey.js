// A fixed-size integration step makes movement independent of quality,
// motion preference and GPU pacing. Coordinates use the island world space.
import {PI,TAU,cos,sin,clamp,mix} from './model.js';
import {mali} from './mali.js';
import {atGate,leads,residents,savedLead} from './leads.js';
import {entrance,ports,headings,stops,wheel} from './routes.js';
import {sailing,recordWake} from './navigation.js';
import {line,gates,advanceTrial} from './coastal.js';
import {aboard,attitude} from './helm.js';
import {floatOnSea} from './swell.js';
import {running,travelStep,stairPace,flightAt,walkSpeed,runSpeed,footfall,stepMark} from './gait.js';
import {followBoom} from './terrain.js';
import {lowerGaze} from './attendee.js';
import {obstacle} from './job-rules.js';
export {walkSpeed,runSpeed};

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=a=>Math.atan2(sin(a),cos(a));
const decay=(value,target,k,dt)=>mix(value,target,1-Math.exp(-k*dt));
const facing=(from,to)=>Math.atan2(from.x-to.x,from.z-to.z);
const outfits=['Saffron','Lagoon','Cherry','Moonlight','Headliner'];
export const islandOf=spot=>spot.type==='light'||spot.port===3?3:spot.type==='beach'||spot.port===4?4:0;

function easeLook(from,to,dt){
  return from+clamp(decay(from,to,8,dt)-from,-1.5*dt,1.5*dt);
}

// When stopping, lift just enough to see the other face or the switch
// over the player's head. A passer-by should never steer the camera.
function overShoulder(j,pose,reach,side){
  const {boom,world:w}=j;
  let lift=0,trim=0;
  const post=w.offer?.switchPost,target=post??w.offer?.speaker;
  if(boom.manualPost&&boom.manualPost!==post)boom.manualPost=null;
  if(w.lens.focus)lift=boom.lift??0;
  else if((post||reach>.22)&&!j.dancing&&!j.air&&j.speed<.22&&!w.lens.aim&&!j.frontView&&
    !w.held.aim&&!w.held.attack&&!w.held.block&&!boom.manualPost&&
    (target||!w.offer&&!obstacle(w))){
    const s=sin(j.yaw),c=cos(j.yaw),near=post?.04:.085;
    for(const p of target?[target]:residents){
      if(p===j.lead)continue;
      const dx=p.x-j.x,dz=p.z-j.z,forward=-s*dx-c*dz;
      if(forward<near||forward>.51)continue;
      const along=forward/(reach+forward);
      const across=Math.abs(mix(c*dx-s*dz,side,along));
      if(across>.094)continue;
      const y=p.y??j.field.floor(p.x,p.z);
      if(Math.abs(y-j.y)>(post?.15:.09))continue;
      // A switch sits at waist height. Aim for the enamel letter and
      // limit the slope so the handle stays in view on a close approach.
      const aim=y+(post?.105:.918*(p.height??.222));
      const gap=j.y+.267-mix(aim,pose.y,along);
      const weight=clamp((.094-across)/.044)*clamp((.51-forward)/.092)*
        clamp((forward-near)/.071)*clamp((.22-j.speed)/.15)*clamp((.43-Math.abs(j.pitch))/.21);
      if(post){
        // When a wall shortens the arm, gain height to keep the player
        // and handle in the same shot. Limit the downward angle so the
        // knob stays below the top third of the screen.
        const knob=y+.17,room=knob+1.85*(forward-reach)-pose.y;
        lift=Math.max(clamp(gap/along,0,clamp(reach,.285,.54)),room)*weight;
        const tilt=Math.atan(Math.tan(pose.tilt)+.86*lift/Math.max(.34,reach));
        trim=Math.max(0,tilt-Math.atan2(pose.y+lift-knob,reach+forward)-.2)*weight;
      }else lift=Math.max(lift,clamp(gap/along,0,.185)*weight*clamp((reach-.22)/.13));
    }
  }
  const dt=j.time-boom.lastLook;
  boom.lastLook=j.time;
  const cut=j.reduced||!(dt>=0&&dt<.5);
  boom.lift=cut?lift:easeLook(boom.lift,lift,dt);
  boom.trim=cut?trim:easeLook(boom.trim,trim,dt);
  if(boom.lift>.0001){
    pose.y+=boom.lift;
    pose.tilt=Math.atan(Math.tan(pose.tilt)+.86*boom.lift/Math.max(.34,reach));
  }
  if(boom.trim>.0001)pose.tilt-=Math.min(boom.trim,Math.max(0,pose.tilt-j.pitch));
}

export class Journey {
  constructor(field,events=()=>{},saved={}){
    this.field=field;
    this.events=events;
    const seen=Array.isArray(saved.seen)?saved.seen:[];
    this.seen=new Set(stops.filter(p=>seen.includes(p.id)).map(p=>p.id));
    this.lead=savedLead(saved);
    this.outfit=Number.isInteger(saved.outfit)?clamp(saved.outfit,0,this.complete?4:3):0;
    this.best=Number.isFinite(saved.best)&&saved.best>30?saved.best:null;
    this.time=0;
    this.wheel=0;
    this.show=0;
    this.beacon=0;
    this.pitch=-.036;
    this.zoom=1;
    this.first=false;
    this.marks=[];
    // Set by the free roam sandbox. Tests and the stage views run without it.
    this.world=null;
    this.ride=null;
    this.push={x:0,z:0};
    this.reset();
  }
  get complete(){return this.seen.size===stops.length}
  get walking(){return this.mode==='walk'}
  get riding(){return this.mode==='ride'}
  get seated(){return this.mode==='wheel'||this.mode==='beach'||this.mode==='light'}
  get frontView(){
    if(!this.walking||this.first||this.zoom<=1)return 0;
    return clamp(-cos(this.yaw-this.heading)*1.24)*clamp((this.zoom-1)*2);
  }
  get walkingView(){return this.seated?this.beforeRide:this.first}
  get asMali(){return this.lead===mali}
  get data(){
    return {seen:[...this.seen],outfit:this.outfit,best:this.best,
      character:this.lead?.id??'visitor',asMali:this.asMali};
  }
  character(lead){
    if(this.lead===lead||lead!==null&&!leads.includes(lead))return;
    this.lead=lead;
    this.events({type:'character'});
  }
  frameOutfit(){
    this.stop();
    this.first=false;
    // At the gate, keep the fountain and stage in the background even
    // when the player was facing inland before opening the passport.
    if(distance(this,entrance)<1.51)this.heading=mali.yaw+Math.atan2(this.x-mali.x,3.1);
    this.yaw=this.heading+PI+.12;
    this.pitch=.177;
    this.zoom=1.51;
  }
  reset(start=entrance,island=0){
    const position=this.field.nearest(start.x,start.z,1.21);
    if(!position)return false;
    this.world?.conversation.release(true);
    if(this.ride){const ride=this.ride;this.ride=null;ride.vacate?.(this)}
    this.push.x=this.push.z=0;
    this.x=position.x;this.z=position.z;this.y=this.field.floor(this.x,this.z);
    this.heading=this.yaw=start.yaw||0;
    this.island=island;
    this.first=this.walkingView;
    this.mode='walk';
    this.trial=null;
    this.wash=[];
    this.vx=this.vz=this.up=this.air=this.speed=this.stride=0;
    this.steer=this.lean=this.dance=this.delay=this.lookBack=0;
    this.boom={};this.zoom=1;
    this.weightSpeed=this.bank=0;
    this.pitch=-.036;
    this.dancing=false;
    this.stop();
    this.refresh();
    return true;
  }
  travel(spot){
    const arrive=(start,island)=>{
      if(!this.reset(start,island))return false;
      if(this.world?.enabled)this.world.byId.games?.stop();
      return true;
    };
    let start=spot;
    const guest=atGate(spot.type);
    const role=spot.play&&leads.find(p=>p.id===spot.type);
    if(role){
      if(!arrive(guest??entrance))return false;
      this.character(role);
      if(!this.first)this.frameOutfit();
      return true;
    }
    if(guest){
      // Aim at the whole figure, then move in for a conversation.
      const range=guest.id==='cj'?.279:.26;
      const nearby={x:guest.x-range*sin(guest.yaw),z:guest.z-range*cos(guest.yaw)};
      if(!arrive(nearby))return false;
      if(guest===this.lead)this.character(null);
      this.yaw=this.heading=facing(this,guest);
      this.pitch=.246;
      this.zoom=1.204;
      return true;
    }
    if(spot.type==='fountain')start={x:0,z:6.209,yaw:0};
    if(spot.type==='wheel')start={x:spot.x,z:spot.z,yaw:facing(spot,wheel)};
    if(spot.type==='market')start={x:spot.x,z:spot.z+1.108,yaw:0};
    if(spot.type==='boat')start={...spot,yaw:ports[spot.port].angle+PI};
    if(spot.type==='light')start={x:spot.x,z:spot.z+1.343,yaw:0};
    if(spot.type==='beach')start={x:spot.x,z:spot.z+.38,yaw:.362};
    if(!arrive(start,islandOf(spot)))return false;
    if(spot.type==='stage')this.pitch=-.237;
    if(spot.type==='wheel')this.pitch=this.first?-.538:-.227;
    if(spot.type==='boat')this.pitch=.412;
    return true;
  }
  stop(){this.right=this.forward=this.turn=this.look=0;this.running=false}
  move(right,forward,fast=false,turn=0,look=0){
    this.right=clamp(right,-1,1);
    this.forward=clamp(forward,-1,1);
    this.running=fast;this.turn=turn;this.look=look;
    if(right||forward||turn||look)this.world?.conversation.release();
    if(Math.hypot(right,forward)>.05&&!this.world?.byId.games?.stalls?.active?.dance)this.dancing=false;
  }
  rotate(dx,dy){
    if(dx||dy)this.world?.conversation.release();
    if((dx||dy)&&this.world?.offer?.switchPost)this.boom.manualPost=this.world.offer.switchPost;
    this.yaw=angle(this.yaw+dx);
    this.pitch=clamp(this.pitch+dy,this.first?-1.41:-.634,this.first?(this.walking?1.396:1.318):1.073);
    this.delay=1.14;
  }
  lens(factor){this.world?.conversation.release();this.zoom=clamp(this.zoom*factor,.651,1.81)}
  perspective(){
    if(this.mode==='light')return;
    this.world?.conversation.release(true);
    this.boom={};
    this.first=!this.first;
    if(this.mode==='wheel'){this.yaw=this.first?2.19:.673;this.pitch=this.first?0:.184}
    if(this.mode==='beach'){
      this.yaw=this.heading+(this.first?0:2.293);
      this.pitch=this.first?-.044:.278;
    }
    if(this.mode==='boat')this.pitch+=this.first?.126:-.126;
    this.rotate(0,0);this.zoom=1;
  }
  jump(){
    if(this.world?.player.down)return false;
    if(this.walking&&!this.air&&this.up===0){
      this.world?.conversation.release();
      this.dancing=false;this.up=.407;
      return true;
    }
    return false;
  }
  groove(){
    if(!this.walking||this.air)return;
    this.world?.conversation.release();
    this.dancing=!this.dancing;
    if(this.dancing)this.events({type:'dance',stage:this.music});
  }
  refresh(){
    this.world?.offers(this);
    this.near=null;
    let best=Infinity,musicDistance=Infinity;
    for(const s of stops){
      if(this.mode==='boat'){
        if(s.type!=='boat')continue;
        const p=ports[s.port],d=Math.hypot(this.x-p.bx,this.z-p.bz);
        if(d<1.387&&d<best){best=d;this.near=s}
      }else{
        if(islandOf(s)!==this.island)continue;
        const d=distance(this,s);
        if(s.type==='stage'&&d<musicDistance){this.music=s.stage;musicDistance=d}
        // A market below a cliff must not activate a stage above it.
        if(s.type==='stage'&&Math.abs(this.field.floor(s.x,s.z)-this.y)>.65)continue;
        if(d<s.range&&d/s.range<best){best=d/s.range;this.near=s}
      }
    }
    this.musicDistance=musicDistance;
    if(!Number.isFinite(musicDistance))this.music=0;
  }
  // A job may have a small interaction radius inside a large audience.
  // Missing the switch or speaker must not leave Free Roam.
  get attraction(){
    return this.near?.type==='stage'&&this.world?.byId?.jobs?.active?null:this.near;
  }
  get prompt(){
    if(this.trial)return 'End run';
    const special=this.world?.prompt(this);
    if(special!=null)return special;
    if(this.mode==='wheel')return 'Leave the wheel';
    if(this.mode==='light')return 'Return to the tower';
    if(this.mode==='beach')return 'Get up';
    const s=this.attraction;
    if(!s)return '';
    if(this.mode==='boat')return 'Dock at '+s.name;
    return s.action;
  }
  use(){
    if(this.trial){this.trial=null;this.refresh();return true}
    if(this.world?.use(this)){this.refresh();return true}
    if(this.seated){
      this.reset(this.returnTo,this.island);
      return true;
    }
    const s=this.attraction;
    if(!s||this.air)return false;
    const fresh=!this.seen.has(s.id);
    this.seen.add(s.id);
    const finish=fresh&&this.complete;
    let note;
    if(this.mode==='boat'){
      this.reset({...s,yaw:ports[s.port].angle},islandOf(s));note=s.name;
    }else switch(s.type){
      case 'stage':
        this.events({type:'concert',stage:s.stage});break;
      case 'market':
        if(this.lead)this.character(null);
        else this.outfit=(this.outfit+1)%(this.complete?5:4);
        note=outfits[this.outfit]+' outfit';break;
      case 'fountain':
        this.show=17;this.yaw=facing(this,s);this.pitch=-.188;note='Fountain show';break;
      case 'wheel':
      case 'beach':
      case 'light':
        this.returnTo={x:this.x,z:this.z,yaw:this.yaw};
        this.beforeRide=this.first;
        this.mode=s.type;this.first=true;
        this.vx=this.vz=this.speed=this.lean=0;this.dancing=false;this.dance=0;this.zoom=1;
        if(s.type==='wheel'){
          this.pitch=0;this.yaw=2.19;
          this.car=Math.round((1.5*PI-this.wheel)*24/TAU);
        }else if(s.type==='beach'){
          this.x=-17.51;this.y=.463;this.z=-13.415;
          this.pitch=-.044;this.heading=this.yaw=.372;
        }else{
          this.beacon=22;this.pitch=0;this.yaw=0;
          note='Lighthouse signal';
        }
        this.stop();break;
      case 'boat':{
        const p=ports[s.port];
        this.board(p.bx,p.bz,headings[s.port]);
        note='Launch ready';break;
      }
    }
    if(finish){this.outfit=4;this.character(null)}
    this.refresh();
    this.events({type:'activity',spot:s,note,finish,fresh});
    return true;
  }
  board(x,z,heading){
    this.world?.conversation.release(true);
    this.mode='boat';this.dancing=false;
    this.wash.length=0;
    this.heading=this.yaw=heading;
    this.swell=null;
    this.up=this.air=this.vx=this.vz=0;
    this.x=x;this.z=z;this.y=.121;this.pitch=this.first?.362:.236;
    this.dance=this.speed=this.lean=this.steer=this.delay=0;
    this.zoom=1;this.stop();
  }
  race(){
    if(!this.trial&&this.world?.enabled&&obstacle(this.world,{sea:true}))return false;
    if(this.ride){const ride=this.ride;this.ride=null;ride.vacate?.(this)}
    this.first=this.walkingView;
    this.board(line.x,line.z,facing(line,gates[0]));
    this.trial={index:0,time:0};
    this.refresh();
  }
  step(dt){
    if(this.turn||this.look)this.rotate(this.turn*dt*1.824,this.look*dt*1.237);
    this.delay=Math.max(0,this.delay-dt);
    if(this.mode==='boat'){
      const throttle=this.forward*(this.forward<0?.922:this.running?2.958:1.857);
      this.speed=decay(this.speed,throttle,this.forward===0?1.68:2.18,dt);
      this.steer=decay(this.steer,-this.right,6.73,dt);
      const turn=this.steer*(1.346-.149*Math.abs(this.speed))*dt;
      this.heading=angle(this.heading+turn);
      if(!this.delay||this.first&&this.right)this.yaw+=angle(this.heading-this.yaw)*(1-Math.exp(-3.67*dt));
      this.lean=.096*this.speed*this.steer;
      if(!sailing(this,-sin(this.heading)*this.speed*dt,-cos(this.heading)*this.speed*dt))this.speed*=.31;
      if(Math.abs(this.speed)<.0005)this.speed=0;
      recordWake(this,dt);
      advanceTrial(this,dt);
      return;
    }
    // A vehicle owns the visitor's position, speed and heading.
    if(this.mode==='ride'){this.ride?.step(this,dt);return}
    if(!this.walking)return;
    const heading=this.heading;
    const helpless=!!this.world?.player.down;
    const f=helpless?0:this.forward,r=helpless?0:this.right,s=sin(this.yaw),c=cos(this.yaw);
    const foot=footfall(this.stride,this.speed),airborne=this.air>0;
    const flight=flightAt(this.x,this.z);
    const direction=flight&&this.yaw+Math.atan2(-r,f);
    const aim=this.world?.lens.aim||0,hold=this.world?.facing??null;
    const pace=stairPace(flight,direction,this.running&&aim<.5)*(1-.38*aim)*(this.world?.pace??1)/Math.max(1,Math.hypot(f,r));
    const gain=this.air?3.1:f||r?12.4:17.1;
    this.vx=decay(this.vx,(c*r-s*f)*pace,gain,dt);
    this.vz=decay(this.vz,(-s*r-c*f)*pace,gain,dt);
    if(Math.hypot(this.vx,this.vz)<.002)this.vx=this.vz=0;
    // A shove, a crash or recoil fades out separately from the stick.
    const shove=Math.exp(-5.2*dt);
    const distance=this.field.advance(this,(this.vx+this.push.x)*dt,(this.vz+this.push.z)*dt);
    this.push.x*=shove;this.push.z*=shove;
    this.speed=decay(this.speed,distance/dt,17,dt);
    if(this.speed<.0007)this.speed=0;
    if(distance>.00001){
      // Aiming squares the shoulders to the camera instead of the path. A
      // fight (world.facing) squares them to the opponent.
      const dir=helpless?this.heading:hold??(aim>.5?this.yaw:Math.atan2(-this.vx,-this.vz));
      const d=angle(dir-this.heading);
      this.lean=decay(this.lean,clamp(d,-1,1)*this.speed*.316,7.9,dt);
      this.heading=angle(this.heading+clamp(d,-13.1*dt,13.1*dt));
      const ground=this.field.floor(this.x,this.z);
      this.y=decay(this.y,ground,33,dt);
      if(!this.air)this.stride+=distance*PI/travelStep(flight,this.heading,running(this.speed),this.running);
    }else{
      this.y=decay(this.y,this.field.floor(this.x,this.z),33,dt);
      this.lean*=Math.exp(-9*dt);
      if(!helpless&&(aim>.5||hold!=null))this.heading=angle(this.heading+clamp(angle((hold??this.yaw)-this.heading),-13.1*dt,13.1*dt));
    }
    // The torso catches up a fraction after the feet. Neither signal feeds
    // back into velocity, the stride clock or the direction of travel.
    this.weightSpeed=decay(this.weightSpeed,this.speed,5.8,dt);
    this.bank=decay(this.bank,clamp(angle(this.heading-heading)/(dt*10),-1,1),9,dt);
    if(this.air||this.up){
      this.up-=1.226*dt;
      this.air=Math.max(0,this.air+this.up*dt);
      if(!this.air)this.up=0;
    }
    if(!this.air){
      const placed=footfall(this.stride,this.speed);
      if(airborne){this.mark(-1);this.mark(1)}
      else if(placed>foot&&this.speed>.04)this.mark(placed%2?-1:1);
    }
    this.dance=decay(this.dance,Number(this.dancing),9,dt);
  }
  mark(side){
    const step=stepMark(this,side);
    if(!step)return;
    // Re-stepping on compressed sand refreshes a print without stacking
    // translucent layers until that patch of ground becomes black.
    if(step.surface===3){
      const i=this.marks.findIndex(m=>m.surface===3&&distance(m,step)<.012);
      if(i>=0)this.marks.splice(i,1);
    }
    this.marks.push(step);
    if(this.marks.length>40)this.marks.shift();
  }
  update(elapsed,reduced=false,seaTime=reduced?0:this.time+elapsed){
    this.time+=elapsed;
    this.wheel+=elapsed*.156;
    this.show=Math.max(0,this.show-elapsed);
    this.beacon=Math.max(0,this.beacon-elapsed);
    this.reduced=reduced;
    if(this.mode==='light'&&!this.beacon)this.use();
    // A slow frame cannot skip a fence or throw the player across a pier.
    const dt=Math.min(.34,elapsed),n=Math.ceil(dt*87);
    for(let j=0;j<n;j++)this.step(dt/n);
    if(this.walking||this.mode==='boat'||this.mode==='ride')this.refresh();
    this.ride?.settle?.(this,elapsed,seaTime);
    if(this.mode==='wheel'){
      const a=this.wheel+this.car*TAU/24;
      this.x=wheel.x+cos(wheel.angle)*wheel.r*cos(a)+sin(wheel.angle)*wheel.axle;
      this.y=wheel.y+wheel.r*sin(a)-.287;
      this.z=wheel.z-sin(wheel.angle)*wheel.r*cos(a)+cos(wheel.angle)*wheel.axle;
    }
    if(this.mode==='boat'){
      this.swell=floatOnSea(this.x,this.z,seaTime,this.heading,.574,.238,this.speed);
      this.y=.121+this.swell.heave;
    }
    this.bob=reduced||!this.walking?0:Math.min(this.speed/.208,1)*.0028;
  }
  get moving(){
    return !!(this.speed||this.up||this.turn||this.look||this.forward||this.right||this.mode==='wheel'||
      this.show||this.beacon||this.dancing||this.dance>.001||this.trial?.time||this.wash.length||this.mode==='boat'&&Math.abs(this.steer)>.001||
      this.mode==='ride'||this.push.x||this.push.z||this.world?.busy);
  }
  viewpoint(aspect){
    const pose=this.mode==='ride'&&this.ride?.viewpoint?.(this,aspect)||this.standpoint(aspect);
    const lens=this.world?.lens;
    if(lens){
      this.world.byId?.games?.stalls?.view(pose,aspect);
      this.world.conversation.frame(pose,aspect);
      pose.fov=clamp(pose.fov+lens.fov-(this.mode==='ride'?0:11*lens.aim),36,104);
      pose.tilt-=lens.kick*.05;
      if(lens.shake>.001&&!this.reduced){
        const t=this.time*47,a=lens.shake*lens.shake;
        pose.x+=.011*a*sin(t);pose.y+=.012*a*sin(t*1.31+1.7);
        pose.roll=(pose.roll||0)+.041*a*sin(t*.83+.6);
      }
    }
    return pose;
  }
  standpoint(aspect){
    if(this.mode==='light'){
      // Rise past the lantern into an orbit with the island in the distance.
      // Skip the move for motion-sensitive guests and retain manual look.
      const age=22-this.beacon;
      const f=this.reduced?1:clamp(age/3.24);
      const u=f*f*(3-2*f);
      const a=.19+u*(.81+(this.reduced?.38:.045*age));
      const dist=1.52+u*5.18;
      const x=19.57+sin(a)*dist,z=-6.76+cos(a)*dist,y=1.06+u*4.22;
      const tilt=Math.atan2(y-3.87-.45*u,dist)+this.pitch;
      return {x,y,z,tilt:clamp(tilt,-1.47,1.47),yaw:a+this.yaw,
        hero:false,fov:(64+clamp(1-aspect)*15)/this.zoom};
    }
    const boat=this.mode==='boat',wheelRide=this.mode==='wheel',rest=this.mode==='beach';
    const rideTilt=wheelRide&&this.first?mix(-.103,.308,clamp((this.y-1.33)/6.19)):0;
    const pitch=clamp(this.pitch+rideTilt,-1.45,1.42),yaw=this.yaw,s=sin(yaw),c=cos(yaw);
    const eye=this.first;
    // Ease from the over-the-shoulder view into centred, full-length
    // framing as the player orbits to see their outfit up close.
    const front=this.frontView;
    const h=rest?.027:wheelRide?.094:boat?.145:this.air+(eye?.207:.176-.048*front);
    const bob=this.bob||0;
    const centerY=this.y+h+(eye?bob*sin(this.stride*2):0);
    const portrait=clamp(1.15-aspect);
    const run=clamp((this.speed-.224)/.418);
    if(eye&&rest){
      // Reclining shifts the head behind the pelvis, leaving both shoes
      // resting on the far edge of the sling when looking out to sea.
      const breathing=this.reduced?0:.0011*sin(this.time*1.643);
      const back=.047-.022*clamp((pitch-.139)*1.19);
      return {x:this.x+back*sin(this.heading),z:this.z+back*cos(this.heading),
        y:this.y+.105+breathing,tilt:pitch,yaw,hero:false,fov:(73+portrait*14)/this.zoom};
    }
    if(rest){
      // The ends of the sling curve up into two palms. Raise and pull
      // the camera in as the sightline approaches either suspension rope.
      const end=clamp((Math.abs(s)-.51)/.48);
      const a=end*end*(3-2*end);
      const tilt=Math.max(pitch,.245+.434*a);
      const radius=Math.min(.391*(1+.422*portrait)/this.zoom,(.53-.237*a)/cos(tilt));
      const reach=radius*cos(tilt);
      return {x:this.x+s*reach,z:this.z+c*reach,y:centerY+sin(tilt)*radius,
        tilt,yaw,hero:false,fov:59+portrait*13};
    }
    if(eye&&boat){
      const lower=clamp((pitch-.421)/.675);
      const head=aboard(this,0,.236-.008*lower,-.007-.024*lower);
      // The head follows the seat. The eyes compensate for part of the
      // roll and pitch to stabilise the horizon during a hard turn.
      const tilt=pitch-(this.reduced?0:attitude(this).x*.28);
      const roll=this.reduced?0:.44*this.lean+.18*(this.swell?.roll||0);
      return {x:head.x,y:head.y,z:head.z,tilt,yaw,roll,hero:false,
        fov:clamp(76+portrait*13+run*4.3,52,88)/this.zoom};
    }
    let length=0,side=0;
    if(!eye){
      const aim=this.world?.lens.aim||0;
      const arm=(wheelRide?2.03:boat?.836:mix(.452,.252,aim)+.044*run)*(1+.422*portrait)/this.zoom;
      side=boat||wheelRide?0:mix(.068,.081,aim)*(1-front)*(1-.62*portrait);
      length=boat||wheelRide?arm:followBoom(this.boom,this,this.x,centerY,this.z,yaw,pitch,arm,side);
      side*=clamp((length-.158)/.22);
    }else if(!boat&&!wheelRide)side=bob*cos(this.stride);
    const along=cos(pitch)*length+(eye&&this.walking?-.018:0);
    const rail=wheelRide&&eye?.11:0;
    const x=this.x+s*along+c*side+sin(wheel.angle)*rail;
    const z=this.z+c*along-s*side+cos(wheel.angle)*rail;
    const minY=boat?.084:wheelRide?.47:this.field.floor(x,z)+.068;
    let y=Math.max(minY,centerY+sin(pitch)*length+(this.walking&&!eye?this.boom.rise:0));
    if(boat&&!eye){
      for(let i=1;i<=9;i++){
        const f=i/9;
        const land=this.field.floor(mix(this.x,x,f),mix(this.z,z,f));
        if(land>0)y=Math.max(y,centerY+(land+.137-centerY)/f);
      }
    }
    const tilt=length>.01?Math.atan2(y-centerY,along):pitch;
    const pose={x,y,z,tilt,yaw,roll:0,hero:this.walking&&!eye,
      fov:clamp((eye?76:59)+portrait*13+run*4.3,52,88)/(eye?this.zoom:1)};
    if(pose.hero&&this.world)overShoulder(this,pose,along,side);
    return eye&&this.walking?lowerGaze(pose,tilt,yaw,this.speed,this.field):pose;
  }
}
