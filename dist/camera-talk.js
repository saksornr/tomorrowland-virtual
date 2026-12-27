// A conversation owns a shot, never the movement or look controls.
import {PI,clamp,mix,sin,cos} from './model.js';
import {post,present} from './job-cast.js';

const angle=a=>Math.atan2(sin(a),cos(a));
const ease=t=>t*t*(3-2*t);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function available(world){
  const {journey:j,player,lens,byId:{heat,brawl}}=world;
  return world.enabled&&j.walking&&!j.first&&!player.down&&!j.air&&!j.up&&!j.dancing&&!j.turn&&!j.look&&
    !j.forward&&!j.right&&!lens.aim&&!heat?.stars&&!heat?.custody?.active&&!brawl?.fighting;
}

// Try both shoulders, then steeper angles in a corner. Test both faces,
// not just the empty space between them. Pick once, before the first line.
function compose(world,people,aspect,previous){
  const {journey:j,field}=world,other=people[1];
  const axis=Math.atan2(j.x-other.x,j.z-other.z);
  const center={x:0,y:0,z:0};
  for(const p of people)for(const k of ['x','y','z'])center[k]+=p[k]/people.length;
  const near=world.guests?.around(center.x,center.z,1.4,center.y)??[];
  for(const p of world.puppets.list)if(p.visible&&!p.decoy&&gap(p,center)<1.4)near.push(p);
  const extras=near.filter(g=>!people.some(p=>gap(g,p)<.048));
  const fov=38+clamp(1-aspect)*27,span=Math.tan(fov*PI/360)*aspect;
  let best;
  for(const turn of [1.22,-1.22,1.5,-1.5,.93,-.93,1.8,-1.8,.77,-.77,.71,-.71]){
    const yaw=axis+turn,s=sin(yaw),c=cos(yaw);
    let length=.225,min=Infinity,max=-Infinity;
    for(const p of people){
      const dx=p.x-center.x,dz=p.z-center.z;
      p.across=c*dx-s*dz;p.depth=s*dx+c*dz;
      length=Math.max(length,p.depth+.215,p.depth+(Math.abs(p.across)+.035)/(.84*span));
    }
    if(length>1.12)continue;
    const x=center.x+s*length,z=center.z+c*length,y=center.y+.164+length*.116;
    let score=cos(yaw-j.yaw)-Math.abs(Math.abs(turn)-1.03)*1.5-length;
    // Keep screen direction when a phone rotates during a line.
    if(previous)score+=3*cos(yaw-previous.yaw);
    let clear=true;
    for(const p of people){
      const dist=gap(p,{x,z}),dy=y-p.y-.192,d=Math.hypot(dist,dy);
      if(field.boom(p.x,p.y+.192,p.z,Math.atan2(x-p.x,z-p.z),Math.atan2(dy,dist),d)<d){
        clear=false;break;
      }
      const u=p.across/(length-p.depth);
      min=Math.min(min,u);max=Math.max(max,u);
      for(const q of people)if(q!==p&&Math.abs(u-q.across/(length-q.depth))<.087/(length-p.depth))score-=8;
      if(p.id!=='me'){
        const face=p.yaw??Math.atan2(p.x-j.x,p.z-j.z);
        score-=4*Math.max(0,.75+((x-p.x)*sin(face)+(z-p.z)*cos(face))/dist);
      }
      for(const g of extras){
        const t=clamp(((g.x-x)*(p.x-x)+(g.z-z)*(p.z-z))/(dist*dist));
        score-=5*clamp((.145-Math.hypot(g.x-mix(x,p.x,t),g.z-mix(z,p.z,t)))/.075);
      }
    }
    if(!clear||best&&score<=best.score)continue;
    // A third face just behind the pair can look like another speaker.
    // Prefer a clean gap, tapering off as the crowd recedes into the blur.
    for(const g of extras){
      const dx=g.x-center.x,dz=g.z-center.z;
      const depth=length-s*dx-c*dz;
      if(depth<=0||depth>=length+.68)continue;
      const across=c*dx-s*dz;
      const outside=Math.max(0,across-max*depth,min*depth-across);
      score-=2.5*clamp(1-outside/.083)*clamp(1+(length-depth)/.68);
    }
    if(best&&score<=best.score)continue;
    const offset=.5*(Math.atan(min)+Math.atan(max));
    best={score,x,y,z,fov,length,aspect,yaw:yaw-offset,tilt:Math.atan2(y-center.y-.143,length)};
  }
  return best;
}

export class Conversation{
  constructor(world){
    this.world=world;
    this.aspect=16/9;
    this.weight=0;
    this.released=new WeakSet();
  }
  line(run,line){
    const {world}=this,{journey:j}=world,{step,data}=run;
    this.pending=null;
    if(!line||line.radio||!['talk','say','choose'].includes(data.do)){this.end();return}
    if(this.released.has(step)||line.hold&&this.run!==run)return;
    if(!available(world)||run.load){this.release();this.released.add(step);return}
    // A fast approach can carry the walker another few centimetres
    // after the controls are released. Frame the actual stopping point.
    if(j.speed>=.035){
      this.end(true);
      this.pending={run,step,line,until:world.time+.45};
      return;
    }
    const speaker=line.speaker??'me';
    if(this.step!==step){
      const people=[{id:'me',x:j.x,y:j.y,z:j.z}];
      const add=who=>{
        if(typeof who!=='string'||who==='me')return;
        const id=present(world,who);
        if(people.some(p=>p.id===id))return;
        const actor=run.cast.get(id)??run.locals.get(id);
        const p=actor?.puppet??post(world,id);
        if(!p||p.visible===false||gap(j,p)>.69||gap(j,p)<.065)return;
        const y=p.y??world.field.floor(p.x,p.z);
        if(Math.abs(j.y-y)<.093)people.push({id,x:p.x,y,z:p.z,yaw:actor?null:p.yaw});
      };
      add(data.to);add(speaker);
      for(const [who] of data.lines??[])add(who);
      if(people.length<2)return;
      // A question can follow a briefing. Keep its shot, without a jump.
      const same=this.shot&&people.every(p=>this.people.some(q=>q.id===p.id&&gap(p,q)<.03));
      const shot=same?this.shot:compose(world,people,this.aspect);
      if(!shot)return;
      this.step=step;this.run=run;
      if(!same){
        this.people=people;this.shot=shot;
        this.facing=Math.atan2(j.x-people[1].x,j.z-people[1].z);
        this.pan=0;this.weight=0;
      }
    }
    const who=this.people.find(p=>p.id===speaker);
    if(!who){this.end();return}
    if(who.id!=='me')this.listen=Math.atan2(j.x-who.x,j.z-who.z);
    else this.listen=this.facing;
    this.speaker=who;
    this.aim();
    this.focus();
  }
  aim(){
    // Small headroom-preserving pans, even on a rapid back and forth.
    const {shot:a,speaker:p}=this;
    this.target=angle(Math.atan2(a.x-p.x,a.z-p.z)-a.yaw)*.11;
  }
  // The two speakers can be at very different depths. Keep every face
  // in focus throughout a pan, using the final view including the blend.
  portrait(camera){
    if(!this.weight||!this.people)return null;
    const v=camera.matrixWorldInverse.elements;
    let near=Infinity,far=0;
    for(const p of this.people){
      const d=-(v[2]*p.x+v[6]*(p.y+.196)+v[10]*p.z+v[14]);
      near=Math.min(near,d);far=Math.max(far,d);
    }
    if(near<=.04)return null;
    return {near:near-.023,distance:far+.023,weight:ease(this.weight)*.92};
  }
  focus(){
    const {shot:a,world}=this,d=a.length;
    if(world.reduced){this.weight=1;this.pan=this.target;this.facing=this.listen}
    const target=world.lens.focus??={};
    target.x=a.x-d*sin(a.yaw+this.pan);
    target.y=a.y-d*Math.tan(a.tilt);
    target.z=a.z-d*cos(a.yaw+this.pan);
  }
  end(cut=false){
    if(this.step){
      this.yaw=this.world.journey.yaw;
      this.pitch=this.world.journey.pitch;
    }
    this.world.lens.focus=null;
    this.step=null;
    if(cut||this.world.reduced)this.weight=0;
    if(!this.weight)this.shot=this.people=this.speaker=null;
  }
  release(cut=false){
    this.run=null;
    if(this.pending){this.released.add(this.pending.step);this.pending=null}
    if(!this.shot)return;
    if(this.step)this.released.add(this.step);
    this.end(cut);
  }
  update(dt){
    const {world,pending}=this;
    if(pending){
      const {run,step,line,until}=pending;
      if(run.step!==step||run.over||world.time>until||!available(world)||run.load)this.release();
      else if(world.journey.speed<.035)this.line(run,line);
    }
    if(!this.shot)return;
    if(this.step&&(!available(world)||world.journey.speed>=.035||gap(world.journey,this.people[0])>.06))this.release();
    if(this.step){
      this.weight=clamp(this.weight+dt/.57);
      const k=1-Math.exp(-4*dt);
      this.pan=mix(this.pan,this.target,k);
      this.facing+=angle(this.listen-this.facing)*k;
      this.focus();
    }else{
      this.weight=clamp(this.weight-dt/.4);
      if(!this.weight)this.end();
    }
  }
  frame(pose,aspect){
    this.aspect=aspect;
    if(!this.shot||!this.weight)return;
    if(this.step&&Math.abs(aspect/this.shot.aspect-1)>.04){
      const next=compose(this.world,this.people,aspect,this.shot);
      if(!next){this.release(true);return}
      this.shot=next;
      this.aim();
      this.pan=this.target;
      this.focus();
    }
    const a=this.shot,u=ease(this.weight);
    for(const k of ['x','y','z','tilt','fov'])pose[k]=mix(pose[k],a[k],u);
    // Apply the player's turn in full, even on the first frame of release.
    const {heading,yaw,pitch}=this.world.journey;
    if(!this.step)pose.tilt+=(pitch-this.pitch)*u;
    pose.yaw+=angle(a.yaw+this.pan-pose.yaw+(this.step?0:yaw-this.yaw))*u;
    pose.facing=heading+angle(this.facing-heading)*u;
    pose.hero=true;
  }
}
