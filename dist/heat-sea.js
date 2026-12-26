// The jet ski patrol. It waits out of sight, cuts across the bay, comes
// alongside and escorts a stopped boat home. On the two small islands it
// drops a guard at the pier instead.
import {T,Batch,PI,TAU,sides,sin,cos,clamp,mix,paint,lit,alloy} from './model.js';
import {lightField} from './lighting.js';
import {water,recordWake} from './navigation.js';
import {floatOnSea} from './swell.js';
import {ports} from './routes.js';
import {wake} from './wake.js';
import {uniform,recruit,lettering} from './heat-kit.js';
import {Gesture} from './heat-poses.js';

const wrap=a=>Math.atan2(sin(a),cos(a));
const top=[0,1.7,2.3,2.45,2.55,2.62];
function hull(){
  const b=new Batch(4200),q=b.root;
  const white=paint(0xf2f4f3,27),navy=paint(0x14284a,27),neon=paint(0xd9f22e,27),steel=alloy(0xb9c2c8),rubber=paint(0x15191e);
  // Rings along the hull from keel to deck: height, half width, length.
  const rows=[[-.03,.008,.13],[-.012,.034,.15],[.008,.05,.163],[.022,.0535,.168],[.03,.051,.165],[.043,.043,.156],[.052,.031,.138]];
  const point=(u,j)=>{
    const [y,w,d]=rows[j],a=TAU*u,bow=cos(a)<0?1:0;
    return [w*Math.sign(sin(a))*Math.abs(sin(a))**(bow?1.25:.55),y+.016*bow*Math.abs(cos(a))**3,-d*-cos(a)*(bow?1.05:.94)];
  };
  for(const [i,c] of [navy,navy,neon,rubber,white,white].entries())q.patch(c,40,2,(u,v)=>{
    const p=point(u,i),r=point(u,i+1);
    return p.map((x,k)=>mix(x,r[k],v));
  });
  q.patch(white,40,1,(u,v)=>{const p=point(u,6);return [p[0]*(1-v),p[1]+.004*v,p[2]*(1-v)]});
  // Saddle for two, front cowl, windscreen, bars and footwells.
  q.patch(rubber,14,18,(u,v)=>{
    const a=(u-.5)*PI*1.1,z=mix(-.022,.125,v),k=.0205+.004*sin(v*PI*2)+.003*v;
    return [k*sin(a),.066+.0105*cos(a)+.012*v*v,z];
  });
  q.box(navy,0,.056,.05,.036,.02,.15);
  q.patch(white,18,12,(u,v)=>{
    const a=(u-.5)*PI,z=mix(-.15,-.03,v),w=.036*Math.sqrt(clamp(v*2.2))+.004;
    return [w*sin(a),.044+cos(a)*(.012+.038*v*v),z];
  });
  q.patch(paint(0x9fd8ee,5),12,5,(u,v)=>{const a=(u-.5)*PI*.9;return [.03*sin(a)*(1-.2*v),.094+.024*v,-.052-.018*cos(a)*(1-v)-.004]});
  q.rod(steel,[0,.085,-.034],[0,.108,-.024],.005,.004,10);
  q.rod(rubber,[-.046,.112,-.017],[.046,.112,-.017],.0036,.0036,10);
  for(const s of sides){
    q.rod(paint(0x2a3038),[s*.029,.112,-.017],[s*.05,.113,-.013],.005,.005,12);
    q.at(s*.043,.121,-.034,s*.2).box(navy,0,0,0,.018,.012,.007);
    q.box(rubber,s*.036,.034,.04,.014,.004,.16);
    for(let i=0;i<7;i++)q.box(paint(0x2a3038),s*.036,.0368,-.03+i*.022,.013,.0015,.006);
    lettering(q.at(s*.0535,.0145,.0,s*PI/2),'SECURITY',.0125,paint(0x14284a),.26,.2);
  }
  q.box(steel,0,.004,.158,.03,.022,.014);q.ring(steel,0,.004,.166,.0085,.0024,true,16);
  // A light bar on a short mast behind the riders.
  for(const s of sides)q.rod(steel,[s*.02,.05,.14],[s*.018,.142,.146],.0024,.0024,8);
  q.box(rubber,0,.144,.146,.062,.006,.012);
  q.rod(paint(0xf0f2f0),[.026,.144,.146],[.03,.21,.15],.0009,.0006,5);
  q.box(paint(0xff7a1c),0,.074,.133,.044,.02,.02);
  lightField([]).illuminate(b.finish());
  b.geometry.attributes.spill.array.fill(40);
  return b.geometry;
}
const beacon=color=>{
  const b=new Batch(120);
  b.root.box(lit(color,2.6),0,.1525,.146,.026,.011,.0125);
  lightField([]).illuminate(b.finish());
  return b.geometry;
};
let shapes;

class Patrol{
  constructor(world,index,squad){
    this.world=world;this.index=index;this.squad=squad;
    this.x=this.z=this.heading=0;this.y=0;this.speed=0;this.steer=0;this.lean=0;
    this.mode='boat';this.wash=[];this.stun=0;this.time=0;this.leaving=false;this.sees=false;this.catching=0;this.look=0;this.dropped=0;
    this.rider=world.puppets.spawn(recruit(4+index*3));
    uniform(this.rider,world.material);
    this.gesture=new Gesture();this.gesture.set('handlebar');
    this.rider.act=this.gesture.act;this.rider.mode='ride';this.rider.walking=false;
    this.rider.orientation=new T.Quaternion();
    this.euler=new T.Euler(0,0,0,'YXZ');this.seat=new T.Vector3();
    if(world.renderer){
      shapes??={hull:hull(),red:beacon(0xff2a2a),blue:beacon(0x2a6bff)};
      this.group=new T.Group();
      this.red=new T.Mesh(shapes.red,world.material);this.blue=new T.Mesh(shapes.blue,world.material);
      this.red.position.x=-.0165;this.blue.position.x=.0165;
      this.group.add(new T.Mesh(shapes.hull,world.material),this.red,this.blue);
      // The wake strip stays in world space beside the moving hull.
      this.root=new T.Group();
      this.root.add(this.group);world.parent.add(this.root);
      this.foam=wake(this.root,this.group,world.U);
    }
  }
  get puppet(){return this.rider}
  // Pick the open heading closest to where it wants to go.
  pilot(x,z,dt,pace){
    const dx=x-this.x,dz=z-this.z,d=Math.hypot(dx,dz);
    let want=Math.atan2(-dx,-dz);
    // Land in between: follow the coast the shorter way round.
    let blocked=false;
    for(let t=.4;t<d-.3;t+=.35)if(!water(this.x+dx/d*t,this.z+dz/d*t,.2)){blocked=true;break}
    if(blocked){
      const a=Math.atan2(this.x/21,this.z/17),b=Math.atan2(x/21,z/17);
      if(!this.turning||Math.abs(wrap(b-a))<2.2)this.turning=wrap(b-a)<0?-1:1;
      const n=a+this.turning*.3;
      want=Math.atan2(this.x-sin(n)*22.4,this.z-cos(n)*18.2);
    }else this.turning=0;
    // Caught between a pier and the shore: back out towards open water.
    this.jam=this.speed<.14&&pace>.4?(this.jam||0)+dt:Math.max(0,(this.jam||0)-dt*.8);
    const lost=this.jam>.9;
    let best=want,least=Infinity;
    for(let i=0;i<(lost?26:13);i++){
      const off=(i%2?1:-1)*Math.ceil(i/2)*.24,h=want+off,s=-sin(h),c=-cos(h);
      let clear=0;
      for(const t of [.22,.5,.85,1.25]){if(!water(this.x+s*t,this.z+c*t,.21))break;clear++}
      const score=Math.abs(off)*(lost?.1:1)+(4-clear)*1.3+Math.abs(wrap(h-this.heading))*.16;
      if(score<least){least=score;best=h}
    }
    const turn=wrap(best-this.heading),rate=clamp(turn*3.1,-2.1,2.1);
    this.steer+=(rate/2.1-this.steer)*(1-Math.exp(-7*dt));
    this.heading=wrap(this.heading+this.steer*2.1*dt*clamp((lost?.9:.35)+this.speed));
    const goal=lost&&Math.abs(turn)>.5?0:pace*clamp(1.25-Math.abs(turn)*.55,.3,1);
    this.speed+=(goal-this.speed)*(1-Math.exp(-(goal>this.speed?1.5:2.6)*dt));
    this.lean=.13*this.speed*this.steer;
    const n=Math.max(1,Math.ceil(this.speed*dt/.07));
    for(let i=0;i<n;i++){
      const X=this.x-sin(this.heading)*this.speed*dt/n,Z=this.z-cos(this.heading)*this.speed*dt/n;
      if(water(X,Z,.13)||lost&&!water(this.x,this.z,.13)){this.x=X;this.z=Z}
      else{this.speed*=.4;this.heading+=this.steer>0?.09:-.09;break}
    }
    return d;
  }
  settle(dt,clock){
    recordWake(this,dt);
    const swell=floatOnSea(this.x,this.z,clock||0,this.heading,.34,.11,this.speed);
    this.y=.028+swell.heave+.01*clamp(this.speed/2);
    this.euler.set(.06*clamp(this.speed/2.2)+.9*swell.pitch,this.heading,this.lean+.8*swell.roll+(this.stun>0?.22*sin(this.time*9):0));
    const p=this.rider;
    p.orientation.setFromEuler(this.euler);
    this.seat.set(0,-.032,.03).applyQuaternion(p.orientation);
    p.x=this.x+this.seat.x;p.y=this.y+this.seat.y;p.z=this.z+this.seat.z;
    p.heading=p.yaw=this.heading;p.time+=dt;p.speed=0;
    this.gesture.update(dt);
    if(!this.group)return;
    this.group.position.set(this.x,this.y,this.z);
    this.group.quaternion.copy(p.orientation);
    const flash=Math.floor(this.time*5.2)%2===0;
    this.red.visible=flash||this.world.reduced;this.blue.visible=!flash||this.world.reduced;
    this.foam(this);
  }
  remove(){
    this.world.puppets.remove(this.rider);
    if(!this.group)return;
    this.root.removeFromParent();
    this.root.traverse(o=>{
      if(!o.material||o.material===this.world.material)return;
      o.geometry.dispose();o.material.dispose();
    });
  }
}

export function seaPatrol(world,squad,nav,{signs,custody}){
  const {journey,field}=world,crews=[];
  let call=0;
  // Somewhere on open water, behind the player and a good way off.
  function harbour(near=5,far=7.5){
    for(let i=0;i<40;i++){
      const a=journey.yaw+squad.rand(-1.1,1.1)*(1+i*.05),r=squad.rand(near,far+i*.12);
      const x=journey.x+sin(a)*r,z=journey.z+cos(a)*r;
      if(Math.abs(x)<29&&Math.abs(z)<23.5&&water(x,z,.5))return {x,z};
    }
    return null;
  }
  const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
  const dock=()=>ports.find((p,i)=>i>2&&i===journey.island)||null;
  function update(dt,{stars,cover,cooling}){
    const {target}=squad,sea=!target.land&&!(target.foot&&target.ashore),islet=target.foot&&target.ashore&&!target.land;
    const need=stars&&(sea||islet)?stars>3?2:1:0;
    call=need?call+dt:0;
    if(crews.filter(c=>!c.leaving).length<need&&call>1.6&&crews.length<3){
      const at=harbour();
      if(at){
        const c=new Patrol(world,crews.length,squad);
        c.x=at.x;c.z=at.z;c.heading=Math.atan2(at.x-journey.x,at.z-journey.z);
        crews.push(c);call=0;
      }
    }
    let any=false;
    for(let i=crews.length-1;i>=0;i--){
      const c=crews[i],d=gap(c,journey);
      c.time+=dt;c.stun=Math.max(0,c.stun-dt);
      c.leaving=!need||i>=need;
      c.look-=dt;
      if(c.look<=0){c.look=.15;c.sees=c.stun<=0&&!c.leaving&&d<4.6*(1-.8*cover)&&journey.mode!=='light'}
      if(c.sees)any=true;
      if(c.leaving){
        // Ride off and disappear once nobody watches.
        const a=Math.atan2(c.x/21,c.z/17);
        c.pilot(sin(a)*30,cos(a)*24,dt,1.7);
        if(d>6||c.time>4&&!squad.viewed(c.x,c.z)&&d>2.4||(c.gone=(c.gone||0)+dt)>14){c.remove();crews.splice(i,1);continue}
      }else if(c.stun>0){c.speed*=Math.exp(-2*dt);c.pilot(c.x-sin(c.heading),c.z-cos(c.heading),dt,.1)}
      else{
        c.gone=0;
        const know=c.sees||squad.seen?squad.live:squad.shared,pier=islet?dock():null;
        if(pier){
          const left=c.pilot(pier.bx,pier.bz,dt,top[stars]*clamp(gap(c,{x:pier.bx,z:pier.bz})*.8,.12,1));
          // Two or three hop off and walk the rest of the way.
          const landed=squad.guards.filter(g=>g.landed).length;
          if((left<.42||c.time>30)&&landed<Math.min(3,stars)&&(c.dropped-=dt)<0){
            c.dropped=2.2;
            const at=field.nearest(pier.x,pier.z,.8);
            if(at){
              const g=squad.add(null);
              g.landed=true;g.puppet.place(at.x,at.z,pier.angle);g.responding=true;g.set(stars===1?'warn':'chase');
            }
          }
        }else{
          const v=Math.hypot(know.vx,know.vz),lead=clamp(d/2.4,0,1.5);
          const side=c.index%2?1:-1,h=v>.1?Math.atan2(-know.vx,-know.vz):journey.heading;
          // Alongside once close, never through the hull.
          const off=d<1.6?.34:0;
          const x=know.x+know.vx*lead+cos(h)*side*off,z=know.z+know.vz*lead-sin(h)*side*off;
          const pace=d<.75?clamp(v+(gap(c,{x,z})-.05)*2,.0,top[stars]):top[stars];
          c.pilot(x,z,dt,pace);
          if(d<.36&&d>.001){
            const push=(.36-d)*.6,X=c.x+(c.x-journey.x)/d*push,Z=c.z+(c.z-journey.z)/d*push;
            if(water(X,Z,.12)){c.x=X;c.z=Z}
          }
          if(c.sees&&d<2.4)squad.say(c,'boat',2.2,false);
          // Hold a boat that has stopped.
          const slow=target.speed<.42&&d<.72&&!custody.active&&!custody.immune;
          c.catching=slow?c.catching+dt:Math.max(0,c.catching-dt*2);
          if(c.catching>1.5&&stars){c.catching=0;custody.start(null,true)}
        }
      }
      c.settle(dt,world.clock);
    }
    return any;
  }
  return {update,crews,
    get sees(){return crews.some(c=>c.sees)},
    // Somebody wriggled free or splashed the driver.
    stun(seconds,only=null){for(const c of crews)if(!only||c.rider===only){c.stun=seconds;signs.mark(c.rider,'*',1.6)}},
    of:p=>crews.find(c=>c.rider===p),
    clear(){for(const c of crews)c.remove();crews.length=0;call=0}};
}
