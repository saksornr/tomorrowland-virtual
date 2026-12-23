// Water balloons and soap bubbles. Both are balls that fly on their own:
// balloons are heavy, bounce once and then burst over everyone nearby,
// bubbles drift, wobble and stick to whoever they meet.
import {TAU,clamp,cos,sin} from './model.js';
import {gravity,normal} from './soak-streams.js';

const most=56,step=.018;
const colours=[[1,.23,.3],[1,.73,.13],[.18,.6,1],[.3,.82,.4],[1,.43,.75],[.62,.38,1]];
const film=[.9,.96,1];
export class Balls{
  // on: {burst(ball,x,y,z,nx,ny,nz,target), touch(ball,target)}
  constructor(field,targets,on){
    this.field=field;this.targets=targets;this.on=on;
    this.list=Array.from({length:most},()=>({on:false,bubble:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,age:0,life:0,r:0,
      owner:null,weapon:'',water:null,tool:null,power:1,bounced:0,seed:0,squash:0,color:film,drag:.1,grow:1,dx:0,dy:1,dz:0}));
    this.next=0;this.active=0;
    this.wall={nx:0,ny:1,nz:0};
  }
  launch(gun,x,y,z,vx,vy,vz){
    let b=null;
    for(let i=0;i<most&&!b;i++){
      const c=this.list[(this.next+i)%most];
      if(!c.on){b=c;this.next=(this.next+i+1)%most}
    }
    // With every ball in the air, the oldest bubble makes room.
    b??=this.list.reduce((a,c)=>c.bubble&&(!a.bubble||c.age>a.age)?c:a);
    const t=gun.tool;
    b.on=true;b.bubble=t.kind==='bubble';
    b.x=x;b.y=y;b.z=z;b.vx=vx;b.vy=vy;b.vz=vz;
    b.age=0;b.bounced=0;b.squash=0;b.seed=(this.next*.618+gun.clock)%1;
    b.owner=gun.owner;b.weapon=t.id;b.water=gun.water;b.tool=t;b.drag=t.drag;b.power=1;
    b.r=b.bubble?t.radius*(.55+1.05*b.seed*b.seed):t.radius;
    b.life=b.bubble?2.4+2.6*b.seed:9;
    b.color=b.bubble?film:colours[Math.floor(b.seed*997)%6];
    b.dx=b.dz=0;b.dy=1;
    return b;
  }
  update(dt){
    this.active=0;
    const n=Math.ceil(dt/step);
    for(const b of this.list){
      if(!b.on)continue;
      this.active++;
      b.squash*=Math.exp(-dt*9);
      for(let i=0;i<n&&b.on;i++)this.advance(b,dt/n);
    }
  }
  advance(b,h){
    b.age+=h;
    const e=Math.exp(-b.drag*h);
    b.vx*=e;b.vz*=e;
    if(b.bubble){
      // Rises gently and wanders with the air.
      b.vy=b.vy*e+h*(.055+.03*sin(b.age*1.9+b.seed*TAU));
      b.vx+=h*.05*sin(b.age*2.3+b.seed*17);b.vz+=h*.05*cos(b.age*1.7+b.seed*23);
    }else b.vy=b.vy*e-gravity*h;
    const x=b.x+b.vx*h,y=b.y+b.vy*h,z=b.z+b.vz*h;
    const target=b.age>.05?this.targets.at(x,y,z,b.owner,b.r*.75):null;
    if(target){
      b.x=x;b.y=y;b.z=z;
      if(b.bubble){this.pop(b);this.on.touch(b,target)}
      else this.burst(b,x,y,z,0,1,0,target);
      return;
    }
    const top=this.field.top(x,z),low=top>0?top:.012;
    if(y-b.r<low){
      const floor=top>0?this.field.floor(x,z):.012;
      const level=top>0&&this.field.top(b.x,b.z)<=b.y-b.r+.012&&low-(b.y-b.r)<.035;
      if(b.bubble){this.pop(b);return}
      if(top<=0)return this.burst(b,x,.02,z,0,1,0,null);
      if(b.bounced){return this.burst(b,level||y<=floor+b.r?x:b.x,level?low:Math.max(floor,Math.min(b.y,low)),level?z:b.z,0,1,0,null)}
      // One bounce. The rubber takes most of the energy out of it.
      b.bounced=1;b.squash=1;
      if(level||y-b.r<=floor+.02){b.y=(level?low:floor)+b.r+.001;b.vy=Math.max(.22,-b.vy*.46);b.vx*=.68;b.vz*=.68}
      else{
        const w=normal(this.field,b.x,b.y,b.z,this.wall),d=b.vx*w.nx+b.vz*w.nz;
        if(d<0){b.vx-=1.5*d*w.nx;b.vz-=1.5*d*w.nz}
        else{b.vx*=-.5;b.vz*=-.5}
      }
      this.on.bounce?.(b);
      return;
    }
    b.x=x;b.y=y;b.z=z;
    if(b.age>b.life)if(b.bubble)this.pop(b);else this.burst(b,x,y,z,0,1,0,null);
  }
  burst(b,x,y,z,nx,ny,nz,target){b.on=false;this.on.burst(b,x,y,z,nx,ny,nz,target)}
  pop(b){b.on=false;this.on.pop?.(b)}
  draw(view){
    for(const b of this.list){
      if(!b.on)continue;
      if(b.bubble){
        const r=b.r*clamp(.35+b.age*3.4)*(b.life-b.age<.08?1.12:1);
        view.orb(b.x,b.y,b.z,r,0,1,0,1,film,1,b.seed,.045,1);
      }else{
        // Tumbles about an axis across its path.
        const turn=b.age*(b.bounced?3:6)+b.seed*TAU,l=Math.hypot(b.vx,b.vz)||1,s=sin(turn);
        const flat=1-.36*b.squash*cos(b.age*46);
        view.orb(b.x,b.y,b.z,b.r,b.vx/l*s,cos(turn),b.vz/l*s,b.squash>.05?flat:1+.05*Math.min(1,Math.abs(b.vy)),b.color,0,b.seed,.028+.08*b.squash,1);
      }
    }
  }
  clear(){for(const b of this.list)b.on=false;this.active=0}
}
