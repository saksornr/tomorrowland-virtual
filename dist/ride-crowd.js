// People around moving vehicles. Guests see one coming and get out of the
// way: a step to the side at walking pace, a leap when it is fast. They are
// borrowed from the crowd, complain or laugh, walk back and rejoin it.
import {clamp,mix,sin,cos,random} from './model.js';
import {angle} from './driving.js';

const {abs,hypot,exp,min,max}=Math;
const crowdLimit=9;

// Poses on top of standing and walking. k fades them in and out.
export function gesture(kind){
  return (m,pivot,body)=>{
    const g=body.mood;
    if(!g)return;
    const k=clamp(g.t*5)*clamp((g.length-g.t)*4),t=g.t;
    if(!(k>0))return;
    if(kind==='fist'){
      const beat=sin(t*15)*.24;
      pivot(3+6*g.hand,1,(g.hand?1:-1)*.129,.749,0,mix(0,2.25+beat,k),0,(g.hand?1:-1)*.2*k);
      pivot(4+6*g.hand,3+6*g.hand,(g.hand?1:-1)*.131,.59,0,mix(0,1.15-beat*1.6,k));
      pivot(5+6*g.hand,4+6*g.hand,(g.hand?1:-1)*.131,.419,-.017,0);
      pivot(2,1,0,.819,0,-.06*k,0,.05*sin(t*7)*k);
    }else if(kind==='wave'){
      pivot(9,1,.129,.749,0,2.5*k,0,.35*k);
      pivot(10,9,.131,.59,0,.35*k,0,(.35*sin(t*9))*k);
      pivot(11,10,.131,.419,-.017,0);
    }else if(kind==='laugh'){
      // Both hands to the belly, shoulders bouncing.
      const b=sin(t*17)*.03*k;
      for(const [a,s] of [[3,-1],[9,1]]){
        pivot(a,1,s*.129,.749,0,.42*k+b,0,-s*.1*k);
        pivot(a+1,a,s*.131,.59,0,1.35*k,s*.9*k);
        pivot(a+2,a+1,s*.131,.419,-.017,0);
      }
      pivot(2,1,0,.819,0,.16*k+b*2);
    }
  };
}
const poses={fist:gesture('fist'),wave:gesture('wave'),laugh:gesture('laugh')};
// Play one for a moment. Returns the length in seconds.
export function react(p,kind,length=2.3,hand=1){
  p.mood={t:0,length,hand,kind};
  p.act=poses[kind];
  p.expression=kind==='fist'?[.05,-.35,-.6]:[.12,.95,.3];
  return length;
}
export function feel(p,dt){
  if(!p.mood)return false;
  p.mood.t+=dt;
  if(p.mood.t>=p.mood.length){p.mood=null;p.act=null;p.expression=null}
  return !!p.mood;
}

export function bystanders(world,api){
  const {field,journey}=world,found=[],movers=[],chance=random(4127);
  const eye={x:0,z:0,fx:0,fz:-1,known:false};
  let clock=0,turn=0;

  // Somebody who looks this way, staff from further off.
  function witness(x,z,y){
    const sees=(p,reach)=>{
      const dx=x-p.x,dz=z-p.z,d=hypot(dx,dz);
      return d<reach&&(-sin(p.heading)*dx-cos(p.heading)*dz)/(d||1)>.3&&
        (world.byId.heat?.sightline?.(p.x,p.y+.19,p.z,x,y+.13,z)??true);
    };
    for(const g of world.guests?.around(x,z,2.3,y,found)||[])if(sees(g,g.staff?2.3:.95))return g;
    for(const p of world.puppets.list)if(p.visible&&p.mode==='walk'&&abs(p.y-y)<.3&&sees(p,2))return p;
    return null;
  }
  // Is a spot out of the picture? Then people can come and go there.
  function unseen(x,z){
    if(!eye.known)return true;
    const dx=x-eye.x,dz=z-eye.z,d=hypot(dx,dz);
    return d>7||d>.4&&(dx*eye.fx+dz*eye.fz)/d<.25;
  }
  function start(g,v,side,pace,time){
    const look=world.guests.borrow(g.id);
    if(!look)return null;
    const p=world.puppets.spawn(look).place(g.x,g.z,g.heading);
    p.y=g.y;
    const m={p,id:g.id,home:{x:g.x,z:g.z,heading:g.heading},v,side,state:'aside',t:0,best:Infinity,
      need:0,rate:0,stuck:0,passed:false};
    const nervous=pace>.36,late=time<.1||pace>1.2&&chance()<.34;
    m.leap=nervous&&!late;
    m.rate=nervous?late?.12:clamp(.17/max(time,.12),.42,.92):.3;
    m.turned=chance()<.5;
    if(m.leap){p.up=.3;p.air=.001}
    movers.push(m);
    return m;
  }
  function dismiss(m){
    const i=movers.indexOf(m);
    if(i>=0)movers.splice(i,1);
    world.byId.brawl?.dismiss?.(m.p);
    world.puppets.remove(m.p);
    world.guests?.giveBack(m.id);
  }
  function knock(p,v,pace){
    const n=hypot(v.vx,v.vz)||1,x=v.vx/n,z=v.vz/n;
    p.bumped=clock;
    // Thrown forwards and off to the side they are on.
    const side=Math.sign(cos(v.heading)*(p.x-v.x)-sin(v.heading)*(p.z-v.z))||1;
    const fx=x+cos(v.heading)*side*.5,fz=z-sin(v.heading)*side*.5,m=hypot(fx,fz);
    const tumbled=!!world.byId.brawl?.tumble;
    if(tumbled)world.byId.brawl.tumble(p,{x:p.x-fx/m,z:p.z-fz/m,force:clamp(pace*.7,.3,1.2),up:.14+.16*pace,
      by:v.rider==='visitor'?journey:v.rider,cause:'vehicle'});
    v.vx*=.8;v.vz*=.8;
    world.emit('bump',{x:p.x,y:p.y,z:p.z,speed:pace,vehicle:v,target:p,by:v.rider});
    if(v.rider==='visitor')world.shake(clamp(.2+pace*.3));
    return tumbled;
  }
  function hit(m,pace){
    const {p,v}=m;
    m.state='down';m.t=0;m.tumbled=knock(p,v,pace);
    if(!m.tumbled){p.up=.33;p.air=.001;m.leap=true;m.state='aside';m.rate=1;m.hit=true}
    if(v.rider==='visitor')world.emit('crime',{kind:'hit',severity:pace>.85?2:1,x:p.x,z:p.z,victim:p,vehicle:v});
  }
  // People in the way of one vehicle. Returns true if somebody who will not
  // move stands right in front of it.
  function scan(v,horn=0){
    const pace=hypot(v.vx,v.vz);
    if(!world.guests||v.spec.sea||pace<.035&&!horn||v.air>.12)return false;
    const dx=horn?-sin(v.heading):v.vx/pace,dz=horn?-cos(v.heading):v.vz/pace;
    const [w,l]=v.spec.half,length=l+(horn||pace*.62)+.05;
    const list=world.guests.around(v.x+dx*length/2,v.z+dz*length/2,length/2+w+.06,v.y,found);
    let wall=false;
    for(const g of list){
      const x=g.x-v.x,z=g.z-v.z,ahead=dx*x+dz*z,right=-dz*x+dx*z;
      const lane=w+(pace>.36||horn?.045:.022)+(Math.abs(v.drift)>.2?.04:0);
      if(ahead<-l*.6||ahead>length||abs(right)>lane)continue;
      const time=max(0,ahead-l)/max(pace,.05);
      const side=abs(right)<.012?(chance()<.5?-1:1):Math.sign(right);
      const m=movers.length<crowdLimit?start(g,v,side,pace,time):null;
      if(m)m.dir=[-dz*side,dx*side];
      else if(ahead-l<.045)wall=true;
    }
    return wall;
  }
  function step(m,dt){
    const {p,v,home}=m,pace=hypot(v.vx,v.vz);
    m.t+=dt;
    const {x,z}=p;
    if(m.state==='aside'){
      const gap=v.gap(p.x,p.z),level=abs(v.y-p.y)<.13&&!v.removed;
      m.best=min(m.best,level?gap:9);
      if(m.leap||m.rate>.35){
        // Airborne: straight sideways with the arms up.
        const slow=p.air?1:exp(-m.t*3);
        field.advance(p,m.dir[0]*m.rate*slow*dt,m.dir[1]*m.rate*slow*dt);
        p.y=mix(p.y,field.floor(p.x,p.z),1-exp(-20*dt));
        if(p.air||p.up>0){
          p.up-=1.226*dt;p.air=max(0,p.air+p.up*dt);
          if(!p.air)p.up=0;
        }
        p.time+=dt;
      }else p.move(...m.dir,m.rate,dt);
      if(level&&gap<.012&&!m.hit){
        if(pace>.4&&clock-(p.bumped??-9)>1)return hit(m,pace);
        push(p,v,gap,dt);
      }
      const dx=p.x-v.x,dz=p.z-v.z,behind=pace<.03||(dx*v.vx+dz*v.vz)/pace<-.02;
      if(behind&&!m.passed&&!m.hit&&m.t>.12){
        m.passed=true;
        if(v.rider==='visitor'&&pace>.62&&m.best<.075)api.nearMiss?.(v,p);
      }
      const done=m.t>(m.leap?.55:.35)&&!p.air&&(gap>.05||behind||v.removed);
      if(done||m.t>4){
        m.state='react';m.t=0;
        m.wait=m.leap||m.hit?react(p,m.turned&&!m.hit?'laugh':'fist',1.7+chance()):.5+chance()*.7;
        if(!(m.leap||m.hit))p.mood=null;
      }
    }else if(m.state==='down'){
      // The brawl system throws them about and gets them up again.
      p.time+=dt;
      if(m.t>.6&&!(p.down>0)&&!p.orientation||m.t>14){m.state='react';m.t=0;m.wait=react(p,'fist',2.4)}
    }else if(m.state==='react'){
      p.move(0,0,0,dt);
      if(!v.removed&&world.distance(v,p)>.05)p.face(v,dt,7);
      if(!feel(p,dt)&&m.t>m.wait&&v.gap(home.x,home.z)>.12)m.state='home',m.t=0;
      else if(m.t>8&&unseen(p.x,p.z)&&unseen(home.x,home.z))dismiss(m);
    }else{
      const far=hypot(home.x-p.x,home.z-p.z);
      if(far<.014){
        p.move(0,0,0,dt);
        const turn=angle(home.heading-p.heading);
        p.heading=p.yaw=angle(p.heading+clamp(turn,-6*dt,6*dt));
        if(abs(turn)<.05)return dismiss(m);
      }else{
        const moved=p.move(home.x-p.x,home.z-p.z,min(.21,far*4+.03),dt);
        m.stuck=moved<.03*dt?m.stuck+dt:0;
      }
      if((far>2||m.stuck>.7||m.t>3)&&unseen(p.x,p.z)&&unseen(home.x,home.z)||m.stuck>6||m.t>40)dismiss(m);
      // Another vehicle can come along on the way back.
      else for(const o of api.list())if(o.rider&&hypot(o.vx,o.vz)>.3&&hypot(o.x-p.x,o.z-p.z)<.7&&abs(o.y-p.y)<.13){
        const s=hypot(o.vx,o.vz),dx=o.vx/s,dz=o.vz/s,X=p.x-o.x,Z=p.z-o.z,right=-dz*X+dx*Z;
        if(dx*X+dz*Z>0&&abs(right)<o.spec.half[0]+.05){
          const side=Math.sign(right)||1;
          Object.assign(m,{v:o,state:'aside',t:0,best:Infinity,passed:false,hit:false,leap:true,rate:.62,dir:[-dz*side,dx*side]});
          p.up=.3;p.air=.001;
          break;
        }
      }
    }
    p.speed=p.mode==='walk'&&m.state!=='home'?p.speed*exp(-6*dt):p.speed;
    if(!Number.isFinite(p.x)){p.x=x;p.z=z}
  }
  function push(p,v,gap,dt){
    const s=sin(v.heading),c=cos(v.heading),x=p.x-v.x,z=p.z-v.z;
    const right=c*x-s*z,ahead=-s*x-c*z,side=abs(right)-v.spec.half[0]>abs(ahead)-v.spec.half[1];
    const d=min(.02-gap,.9*dt),u=side?Math.sign(right||1)*d:0,w=side?0:Math.sign(ahead||1)*d;
    field.advance(p,c*u-s*w,-s*u-c*w);
  }
  return {
    witness,unseen,movers,
    get busy(){return movers.length>0},
    startle(v){scan(v,.75)},
    blocked:v=>scan(v),
    update(dt){
      clock+=dt;turn++;
      for(const v of api.list()){
        if(v.asleep||v.ghost||!v.rider&&hypot(v.vx,v.vz)<.05||world.distance(v)>6)continue;
        if((v.id+turn)%2&&v.rider!=='visitor')continue;
        const pace=hypot(v.vx,v.vz);
        if(v.rider!=='visitor'&&v.rider&&pace>.3)continue;
        if(scan(v)){const k=exp(-15*dt);v.vx*=k;v.vz*=k}
        // Puppets of the other systems: security, rivals, clients.
        for(const p of world.puppets.list){
          if(p.mode!=='walk'||p.orientation||abs(p.x-v.x)>.3||abs(p.z-v.z)>.3||abs(p.y-v.y)>.13||movers.some(m=>m.p===p))continue;
          const gap=v.gap(p.x,p.z);
          if(gap>.012)continue;
          if(pace>.42&&clock-(p.bumped??-9)>1.2)knock(p,v,pace);
          else push(p,v,gap,dt);
        }
      }
      for(let i=movers.length-1;i>=0;i--)step(movers[i],dt);
    },
    frame(camera){
      const e=camera.matrixWorld?.elements;
      if(!e)return;
      const n=hypot(e[8],e[10])||1;
      Object.assign(eye,{x:camera.position.x,z:camera.position.z,fx:-e[8]/n,fz:-e[10]/n,known:true});
    },
    clear(){for(const m of [...movers])dismiss(m)}
  };
}
