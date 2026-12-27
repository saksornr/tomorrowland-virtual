// Picking, camera framing and the handoff between a crowd member and
// a conversation. The rig is pooled. Only the immutable zone and offset
// can identify someone through a redraw, a quality change or a reunion.
import {T,clamp,mix,sin,cos,PI} from './model.js';
import {stature} from './gait.js';
import {byVoice} from './leads.js';
import {guestName} from './cast.js';
import {safeSeat} from './conversation.js';
import {obstacle} from './job-rules.js';

const ease=x=>clamp(x)**2*(3-2*clamp(x));
const angle=x=>Math.atan2(sin(x),cos(x));
const head=new T.Vector3();
const scratch=new T.Vector3();

// A guest must never take the input that answers a job, boards a ride,
// or defends the player. Recheck this on activation as well as on paint.
export function canMeet(j){
  if(!j?.walking||j.air||j.up||j.trial)return false;
  const w=j.world;
  return !w||!obstacle(w)&&!w.byId.incidents?.active&&!w.lens.aim&&
    !w.held.attack&&!w.held.block&&!w.held.aim&&!w.lens.focus;
}

function clearView(field,x,y,z,to){
  const d=Math.hypot(to.x-x,to.z-z);
  for(let step=.025;step<d-.018;step+=.019){
    const t=step/d;
    if(field.top(mix(x,to.x,t),mix(z,to.z,t))>mix(y,to.y,t))return false;
  }
  return true;
}

function profile(i,k,voice,seed){
  const id=(i<<20)+k;
  const resident=byVoice.get(voice);
  if(resident)return {id,voice,variant:0,name:resident.name,story:0,favorite:resident.favorite??0,rate:1};
  const bits=Math.floor(seed*17671)>>>0;
  const variant=(bits>>>3)%8;
  return {id,voice,variant,name:guestName(voice,variant),story:bits&1,
    favorite:(bits>>>6)%5,rate:.966+((bits>>>10)%47)*.00147};
}

// The drawing code uses normalized screen positions so canvas size, DPR
// and the adaptive resolution governor cannot affect who was selected.
export function pickGuest(list,u=.5,v=.5,aspect=1,previous=-1,direct=false){
  let selected=null,best=Infinity;
  for(const face of list){
    const x=(face.u-u)*aspect,y=face.v-v,r=face.r;
    if(direct){
      const width=Math.max(.036,r*(y<-.92*r?1.91:1.29));
      if(Math.abs(x)>width||y>Math.max(.034,r*1.33)||y<-r*7.6)continue;
      const score=(x/width)**2+.31*(y/r)**2*.081+.4*face.distance;
      if(score<best){best=score;selected=face}
    }else{
      // A closer body either side of the sightline beats a tiny head
      // several rows back. Hysteresis keeps names still between steps.
      const score=Math.hypot(x,.62*(y-.012))+.85*face.distance-
        (face.id===previous?.067:0);
      if(score<best){best=score;selected=face}
    }
  }
  return selected;
}

export class Encounters{
  constructor(regions,stride,walk,terrain){
    this.regions=regions;
    this.stride=stride;
    this.walk=walk;
    this.terrain=terrain;
    this.list=[];
    this.current=null;
    this.chosen=null;
    this.enabled=false;
    this.greetings=new Map();
    this.stage=-1;
    this.visitor=null;
  }
  // A new camera needs its own pick list and a valid floor before an
  // invitation can choose a free place. Never reuse the old frame.
  changeView(){
    this.end(true);
    this.enabled=false;
    this.stage=-1;
    this.visitor=this.call=this.chosen=this.welcome=null;
    this.list.length=0;
  }
  // Friends can spot us in the crowd before we start talking. A wave
  // happens once on arrival, with time to look up before raising a hand.
  wave(id,now){
    if(!this.known?.has(id)||this.upset?.has(id))return 0;
    let entry=this.greetings.get(id);
    if(!entry||now<entry.last||now-entry.last>4&&now-entry.start>16){
      entry={start:now,last:now};
      this.greetings.set(id,entry);
    }
    entry.last=now;
    return now-entry.start;
  }
  identify(i,k){
    const data=this.regions[i];
    if(!data||!this.roles||!Number.isInteger(k)||k<0||k%this.stride||
      k>=data.length||data[k+20]===5)return null;
    return profile(i,k,this.roles[i].voices[k/this.stride],data[k+19]);
  }
  invite(id,camera){
    const face=this.recall(id),i=this.stage,rows=this.regions[i];
    if(!face||!rows||this.current)return null;
    // Find room just outside the current field of view. Use the actual
    // row, floor lighting, footprints and collision solver at this venue.
    // The visitor brings their own build, clothing, voice and memories.
    const eye=camera.position;
    const origin=this.regions[face.i];
    if(Math.hypot(origin[face.k]-eye.x,origin[face.k+2]-eye.z)<2.6)return null;
    const left=camera.matrixWorld.elements;
    const edge=Math.atan(1/camera.projectionMatrix.elements[0]);
    let best=Infinity,slot=null;
    for(let k=0;k<rows.length;k+=this.stride){
      const dx=rows[k]-eye.x,dz=rows[k+2]-eye.z;
      const d=Math.hypot(dx,dz);
      if(d<.148||d>.332||Math.abs(rows[k+1]+.207-eye.y)>.108||rows[k+20]===5)continue;
      const turn=Math.abs(Math.atan2(dx*left[0]+dz*left[2],-dx*left[8]-dz*left[10]));
      const position=(i<<20)+k;
      if(this.known?.has(position))continue;
      const score=5.14*Math.abs(d-.191)+Math.abs(turn-edge-.46)*.37+(turn<edge+.19?1:0);
      if(score<best){best=score;slot={i,k,position,face,distance:d}}
    }
    if(!slot)return null;
    this.visitor=slot;
    return {...face,distance:slot.distance,arrival:true};
  }
  scan(camera,actors,player){
    this.list.length=0;
    if(!this.enabled||this.current){this.chosen=null;return}
    const {position:eye,aspect}=camera;
    const follow=player&&!player.first;
    this.aspect=aspect;
    for(const actor of actors){
      const {data,k,i,d2,fade}=actor.source;
      if(data[k+20]===5||fade>0)continue;
      // The boom can be far behind a guest or pressed right up against
      // one. Measure reach from the walker.
      let distance2=d2;
      if(follow){
        const dx=player.x-data[k],dz=player.z-data[k+2];
        distance2=dx*dx+dz*dz;
        if(distance2>(i===5?.46:.32)**2||distance2<.011||
          dx*sin(player.yaw)+dz*cos(player.yaw)<.05||Math.abs(player.y-data[k+1])>.082)continue;
      }else if(d2>(i===5?.71:.39)**2)continue;
      // Apply the final skull transform, including nods and the bend
      // of the spine, before projecting a face onto the screen.
      const h=actor.mesh.scale.y;
      head.set(0,.928,-.022).applyMatrix4(actor.joints[4]).multiply(actor.mesh.scale);
      // The middle rows use a matrix palette, without a Three Object3D.
      // Transform both rig tiers with the same horizontal rotation.
      const {c,s}=actor;
      head.set(head.x*c+head.z*s,head.y,head.z*c-head.x*s).add(actor.mesh.position);
      const depth=-scratch.copy(head).applyMatrix4(camera.matrixWorldInverse).z;
      if(depth<.075||!follow&&Math.abs(head.y-eye.y)>.123)continue;
      const {x,y,z}=scratch.copy(head).project(camera);
      if(Math.abs(x)>.989||y<-.68||y>.963||z>1)continue;
      const u=.5+.5*x,v=.5-.5*y,r=h*.0325*camera.projectionMatrix.elements[5]/depth;
      // Reject a head behind another head or behind a nearer shoulder.
      if(this.list.some(a=>a.depth<depth-.02&&Math.abs(a.u-u)*aspect<
        a.r*(v>a.v+a.r?1.82:.93)&&v>a.v-a.r))continue;
      if(this.terrain&&(i===5||follow)&&!clearView(this.terrain,eye.x,eye.y,eye.z,head))continue;
      if(follow&&this.terrain&&!clearView(this.terrain,player.x,player.y+.207,player.z,head))continue;
      const who=actor.source.visitor??this.identify(i,k);
      this.list.push({...who,i,k,u,v,r,depth,distance:Math.sqrt(distance2)});
    }
    this.chosen=pickGuest(this.list,.5,.5,aspect,this.chosen?.id);
  }
  pick(u,v){return pickGuest(this.list,u,v,this.aspect,-1,true)}
  recall(id){
    if(!Number.isSafeInteger(id)||id<0||id>=7<<20)return null;
    const i=id>>>20,k=id-(i<<20),who=this.identify(i,k);
    return who&&{...who,i,k};
  }
  // Check the destination before leaving a stage. Saved coordinates can
  // still be in bounds after a change to a path or a guest's position.
  reunion(id,seat){
    if(!safeSeat(seat))return null;
    const face=this.recall(id);
    if(!face)return null;
    if(seat.stage!==-1)return face.i===seat.stage?face:null;
    const field=this.terrain,{x,z,place:p}=seat;
    if(!field?.valid(x,z)||face.i===5&&!field.valid(p.x,p.z,p.y))return null;
    const head={x:p.x,y:p.y+this.regions[face.i][face.k+3]*.92,z:p.z};
    return clearView(field,x,field.floor(x,z)+.207,z,head)?face:null;
  }
  begin(face,seat,speech){
    const guest=seat.place?this.reunion(face.id,seat):this.recall(face.id);
    if(!guest)return null;
    const height=this.regions[guest.i][guest.k+3];
    if(!seat.place&&this.visitor?.face.id===guest.id){
      guest.i=this.visitor.i;
      guest.k=this.visitor.k;
      guest.invited=true;
    }
    const {i,k}=guest,data=this.regions[i];
    const {x,y,z,route}=seat.place??{
      x:data[k],y:data[k+1],z:data[k+2],route:i===5?this.walk.clocks[k/this.stride]:0
    };
    if(![x,y,z,route].every(Number.isFinite))return null;
    if(i===5&&this.terrain&&!this.terrain.valid(x,z,y))return null;
    const chair={...seat,place:{x,y,z,route}};
    this.chosen=null;
    this.list.length=0;
    this.current={...guest,position:(i<<20)+k,seat:chair,x,y,z,route,height,
      speech,started:performance.now(),duet:null,weight:0,pivot:0,leaving:false};
    return this.current;
  }
  end(instant=false){
    const s=this.current;
    if(!s)return;
    if(instant){this.current=null;return}
    s.leaving=true;s.release=performance.now();
    s.exitWeight=s.weight;
    if(s.duet)s.cooldown=s.duet.finish(s.release);
    s.duet=null;
  }
  approach(journey){
    // Walk the last few steps on a path instead of zooming across it.
    // Use the regular movement integrator, so a ledge, railing or other
    // obstruction has exactly the same effect as during manual control.
    const s=this.current;
    if(!s||s.i!==5||!s.approach||s.leaving||s.time>3.15)return;
    const dx=s.x-journey.x,dz=s.z-journey.z;
    const dist=Math.hypot(dx,dz);
    const pace=clamp((dist-.219)*9.72)*ease((s.time-.094)*3.2);
    const dir=Math.atan2(-dx,-dz)-journey.yaw;
    journey.move(-sin(dir)*pace,cos(dir)*pace);
    if(dist<.222){s.approach=false;journey.stop()}
  }
  advance(reduced,now=performance.now()){
    const s=this.current;
    if(!s)return;
    const t=(now-s.started)*.001;
    const dt=Math.max(0,t-(s.time??0));
    s.time=t;
    const fade=s.leaving?(reduced?0:1-ease((now-s.release)/425)):1;
    if(s.leaving&&fade===0){this.current=null;return}
    s.weight=fade*(s.leaving?s.exitWeight:reduced?1:ease(t/.49));
    s.pivot=fade*(reduced?1:ease((t-.063)/.61));
    s.reply=s.leaving?null:s.speech?.sample();
    // Let a listener lean in and settle back, even when a short
    // question arrives between two relatively slow display frames.
    const listening=Number(!!s.listening&&!s.reply?.active&&!s.leaving);
    s.attention=mix(s.attention||0,listening,reduced?1:1-Math.exp(-dt*5.2));
    s.pair=(s.duet??s.cooldown)?.sample(now,reduced)??null;
    if(!s.pair)s.cooldown=null;
    s.hands=s.reply?.key==='clap'?(reduced?Number(s.reply.active):ease(s.reply.age/.32)*ease((2.17-s.reply.age)/.52)):0;
    s.touch=null;
    if(s.reply?.key==='five'&&s.reply.age<1.73&&(!reduced||s.reply.active)){
      const age=reduced?.68:s.reply.age;
      s.touch={
        point:new T.Vector3(),
        step:ease(age/.621)*(1-ease((age-.778)/.864)),
        weight:ease(age/.654)*(1-ease((age-.706)/.687))
      };
    }
    s.dance=s.pair?.weight||0;
  }
  frame(camera,yaw,tilt,walker){
    const s=this.current;
    if(!s)return;
    const {position:eye,aspect}=camera;
    const {x,y,z,height:h,weight:w,dance}=s;
    if(walker&&!walker.first){
      // Move past the shoulder before looking through the player's eyes.
      // Neither the view preference nor the player's yaw, pitch or zoom
      // changes. On release the live follow camera is the destination.
      const axis=Math.atan2(walker.x-x,walker.z-z);
      s.listener=s.seat;
      const side=.052*4*w*(1-w);
      eye.x=mix(eye.x,walker.x-.018*sin(axis),w)+side*cos(axis);
      eye.y=mix(eye.y,walker.y+.207,w)+.024*4*w*(1-w);
      eye.z=mix(eye.z,walker.z-.018*cos(axis),w)-side*sin(axis);
      s.embodied=Math.hypot(walker.x-eye.x,walker.z-eye.z)<.082;
    }
    const dx=eye.x-x,dz=eye.z-z;
    const d=Math.max(.092,Math.hypot(dx,dz));
    s.distance=d;
    // Keep the player's eyes at the same physical point. Bring the
    // face into the upper third, then open the lens for a shared dance.
    const cone=clamp(h*(.236+.081*clamp(1.11-aspect)+.245*dance)/d,.134,.64);
    const fov=2*Math.atan(cone)*180/PI;
    const axis=Math.atan2(dx,dz);
    const step=Math.max(s.touch?.step||0,s.hands*.85);
    if(s.touch){
      const lateral=clamp(.012+.014*aspect,.014,.026);
      const reach=.051;
      s.touch.point.set(eye.x-sin(axis)*reach+cos(axis)*lateral,eye.y-.024,
                        eye.z-cos(axis)*reach-sin(axis)*lateral);
      s.touch.forward=step*clamp(d-.11,0,.15);
    }
    const nod=s.pair?.nod||0;
    const pitch=Math.atan2(eye.y-y-h*(.913-.011*dance),d)+Math.atan(cone*(.337+.184*dance));
    s.yaw=yaw+angle(axis-yaw)*w;
    s.tilt=mix(tilt,mix(pitch,.267,step),w)+nod;
    const approaching=s.approach?1-ease((s.time-1.82)/.938):0;
    camera.fov=mix(camera.fov,mix(mix(fov,51,approaching*ease((d-.18)*5.23)),aspect<.85?87:70,step),w);
    s.cone=Math.tan(camera.fov*PI/360);
    camera.updateProjectionMatrix();
    head.set(-sin(s.yaw)*cos(s.tilt),-sin(s.tilt),-cos(s.yaw)*cos(s.tilt));
    camera.lookAt(head.add(eye));
    if(s.pair?.roll)camera.rotateZ(s.pair.roll);
    camera.updateMatrixWorld();
    s.speech?.position?.(sin(s.yaw-axis),d);
    if(s.portrait){
      // The player stays on their actual patch of ground. At a show the
      // body is just behind the eye point, on the islands use its root.
      const px=walker?.x??eye.x+.018*sin(s.yaw),pz=walker?.z??eye.z+.018*cos(s.yaw);
      const ground=walker?.y??eye.y-.2075;
      // At the entrance she steps around the subject for a view of
      // the stage. In the crowd she stays put in the available space.
      const tall=clamp((1.01-aspect)*1.42);
      const dancing=s.portrait==='groove';
      const span=dancing?.392+.194*tall:.227+.129*tall;
      const lens=walker?ground+stature*.812:y+h*.908;
      const top=dancing?1.211:1.074+.016*tall;
      const aim=ground+stature*(top-span);
      const range=walker?(dancing?.342+.181*tall:.27+.055*tall):Math.max(.061,Math.hypot(px-x,pz-z));
      s.photoHeading=walker?PI+Math.atan2(px-.39,pz+1.61):s.yaw;
      s.pitchToLens=Math.atan2(ground+.919*stature-lens,range);
      s.depth=Math.max(.053,range-.051*stature);
      if(walker)camera.position.set(px-sin(s.photoHeading)*range,lens,pz-cos(s.photoHeading)*range);
      else camera.position.set(x,lens,z);
      camera.fov=2*Math.atan(span*stature/range)*180/PI;
      camera.updateProjectionMatrix();
      camera.lookAt(px,aim,pz);
      camera.updateMatrixWorld();
    }
  }
  focus(actor,camera){
    const s=this.current;
    if(!s)return;
    const {mesh,joints}=actor;
    const p=head.set(0,.927,-.047).applyMatrix4(joints[4]).multiply(mesh.scale)
      .applyQuaternion(mesh.quaternion).add(mesh.position).applyMatrix4(camera.matrixWorldInverse);
    s.depth=Math.max(.072,-p.z);
  }
}
