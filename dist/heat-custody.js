// Being caught: the grab, the struggle, the walk to the tent, the fine and
// the way out. Every phase has a timer, so nobody stays stuck in one.
import {PI,clamp,cos,sin} from './model.js';
import {running,travelStep} from './gait.js';
import {camp,desk,exit} from './heat-camp.js';
import {line} from './heat-lines.js';

const wrap=a=>Math.atan2(sin(a),cos(a));
export const fines=[0,15,40,80,150,240];
const slips=3;

export function custody(world,squad,nav,{signs,me,stars,done}){
  const {journey,field}=world;
  let phase=null,time=0,grip=0,left=slips,immune=0,struggle=0,crew=[],spot={x:0,z:0},path=null,index=0,
    afloat=false,skip=false,fine=0,rank=0,paced=false,walked=0;
  const pace=v=>{if(v==null){if(paced){world.pace=undefined;paced=false}}else{world.pace=v;paced=true}};
  const free=g=>g.mode==='hold'?g:null;

  function hold(g){
    if(crew.includes(g)||crew.length>1)return;
    g.set('hold');g.lunge=0;g.gesture.set('hold');
    // Stay on the side they came from. The second one takes the other arm.
    const right=(g.x-journey.x)*cos(journey.heading)-(g.z-journey.z)*sin(journey.heading);
    g.side=crew.length?-crew[0].side:right<0?-1:1;
    nav.release(g.puppet);
    crew.push(g);
  }
  function start(g,boat=false){
    if(phase||immune>0)return false;
    phase='held';time=0;grip=.34;struggle=0;skip=false;afloat=boat;crew=[];
    spot={x:journey.x,z:journey.z};
    journey.dancing=false;
    if(g){hold(g);g.say('grab',1.8,true)}
    me.set('caught');
    world.shake(.55);
    world.emit('grabbed',{x:spot.x,z:spot.z,by:g?.puppet??null});
    return true;
  }
  // Wriggle out. It gets harder each time, and security learns.
  function tap(){
    if(phase!=='held'||struggle>.36)return;
    struggle=.45;me.set('struggle');
    if(left<=0)return;
    grip-=[.085,.1,.125,.15][left];
    world.shake(.22);
    if(grip<=0)slip();
  }
  function slip(){
    left--;immune=1.7;
    const g=crew[0];
    for(const c of crew){c.set('wet');c.slow=1.6;c.gesture.set('dizzy');signs.mark(c.puppet,'*',1.2)}
    g?.say('slipped',1.8,true);
    const a=journey.yaw;
    journey.push.x-=sin(a)*.5;journey.push.z-=cos(a)*.5;
    end();
    world.emit('slipped',{x:journey.x,z:journey.z,left});
    world.toast(left?'You broke free! Run!':'You broke free! They won’t fall for that again');
  }
  function end(){
    for(const g of crew)if(free(g))g.set(stars()?'chase':'return');
    crew=[];phase=null;path=null;
    pace(null);me.set(null);
  }
  function fade(){
    // A blink of the canvas hides the shortcut across the island.
    world.renderer?.domElement?.animate?.([{opacity:1},{opacity:0,offset:.36},{opacity:0,offset:.6},{opacity:1}],{duration:1100,easing:'ease-in-out'});
  }
  // The fine is settled here, so leaving Free Roam halfway changes nothing.
  function secure(){
    rank=Math.max(1,stars());
    fine=Math.min(world.cash,fines[rank]);
    if(fine)world.spend(fine,'Security fine');
    world.byId.soakers?.confiscate?.();
    world.shake(.4);
    world.emit('busted',{x:journey.x,z:journey.z,fine,stars:rank});
    crew[0]?.say('escort',2.2,true);
    done('busted');
    me.set('caught');
    time=0;walked=0;skip=false;
    const way=afloat?null:nav.route(journey,desk);
    if(!way){phase='cut';fade();return}
    path=way.points;index=1;
    phase=way.length<2.3?'final':'walk';
  }
  // Take the visitor along the route at the pace of an unhurried guard.
  function march(dt,speed=.182){
    let step=speed*dt;
    while(path&&index<path.length&&step>0){
      const p=path[index],dx=p.x-journey.x,dz=p.z-journey.z,d=Math.hypot(dx,dz);
      if(d<.012){index++;continue}
      const n=Math.min(step,d);
      const moved=field.advance(journey,dx/d*n,dz/d*n);
      walked+=moved;step-=n;
      const turn=wrap(Math.atan2(-dx,-dz)-journey.heading);
      journey.heading=wrap(journey.heading+clamp(turn,-3.4*dt,3.4*dt));
      journey.stride+=moved*PI/travelStep(null,journey.heading,running(speed),false);
      if(moved<n*.2){index++;break}
    }
    journey.y+=(field.floor(journey.x,journey.z)-journey.y)*(1-Math.exp(-30*dt));
    journey.speed=speed;
    spot.x=journey.x;spot.z=journey.z;
    if(!journey.delay)journey.yaw=wrap(journey.yaw+wrap(journey.heading-journey.yaw)*(1-Math.exp(-2.4*dt)));
    return !path||index>=path.length;
  }
  // One guard on each side, a hand on the elbow.
  function flank(dt){
    crew.forEach(g=>{
      const p=g.puppet,s=g.side,c=cos(journey.heading),k=sin(journey.heading),width=phase==='held'?.058:.066;
      const x=journey.x+c*s*width+k*.012,z=journey.z-k*s*width+c*.012;
      const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
      if(d>.5||!field.valid(p.x,p.z)){
        const at=field.valid(x,z)?{x,z}:field.nearest(x,z,.3);
        if(at)p.place(at.x,at.z,journey.heading);
      }else{
        const n=Math.min(d,(journey.speed*1.5+.34)*dt);
        const moved=d>.004?field.advance(p,dx/d*n,dz/d*n):0;
        p.speed+=((phase==='held'?0:journey.speed)-p.speed)*(1-Math.exp(-12*dt));
        p.stride+=Math.max(moved,p.speed*dt*.6)*PI/travelStep(null,p.heading,running(p.speed),false);
        p.time+=dt;
      }
      const turn=wrap(journey.heading+(phase==='held'?s*.95:0)-p.heading);
      p.heading=p.yaw=wrap(p.heading+clamp(turn,-7*dt,7*dt));
      p.y=field.floor(p.x,p.z);
      g.gesture.set(phase==='held'?'hold':s<0?'leadRight':'leadLeft');
    });
  }
  function lock(){
    journey.x=spot.x;journey.z=spot.z;
    journey.vx=journey.vz=journey.push.x=journey.push.z=0;
    if(journey.up||journey.air){journey.up=journey.air=0;tap()}
  }
  // Put the visitor on their feet somewhere along the last stretch.
  function appear(){
    const way=nav.route({x:0,z:10.6},desk)||{points:[exit,desk]};
    const points=[...way.points];
    let rest=1.25,at=points.at(-1);
    for(let i=points.length-1;i>0&&rest>0;i--){
      const a=points[i],b=points[i-1],d=Math.hypot(a.x-b.x,a.z-b.z),f=Math.min(1,rest/Math.max(.001,d));
      at={x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f};
      rest-=d;
      if(rest>0)points.pop();
    }
    const heading=Math.atan2(at.x-desk.x,at.z-desk.z);
    journey.reset({x:at.x,z:at.z,yaw:heading},0);
    path=[{x:journey.x,z:journey.z},desk];
    const last=nav.route(journey,desk);
    if(last)path=last.points;
    index=1;
    spot={x:journey.x,z:journey.z};
    if(!crew.length)for(const g of squad.guards){
      if(crew.length>1)break;
      if(!g.out&&!g.chief&&g.post){g.set('hold');nav.release(g.puppet);g.side=crew.length?1:-1;crew.push(g)}
    }
    for(const g of crew){
      const x=journey.x+cos(heading)*.066*g.side,z=journey.z-sin(heading)*.066*g.side;
      const p=field.valid(x,z)?{x,z}:field.nearest(x,z,.4);
      g.puppet.place(p.x,p.z,heading);
    }
    afloat=false;
  }
  function release(){
    const g=crew[0];
    g?.say('verdict',3.4,true);
    if(!g)world.toast(line('verdict'));
    journey.yaw=journey.heading;
    end();
    left=slips;immune=5;
    // Turn towards the way out, with the guard waving from behind.
    journey.delay=0;
    for(const c of squad.guards)if(!c.out&&c.mode==='return'&&squad.gap(c,journey)<.4){c.set('salute')}
    world.emit('released',{x:journey.x,z:journey.z,fine});
  }

  function update(dt){
    immune=Math.max(0,immune-dt);
    if(!phase)return;
    time+=dt;struggle-=dt;
    crew=crew.filter(g=>g.mode==='hold');
    // Travelling to another place, a race or a ride ends the arrest.
    const moved=Math.hypot(journey.x-spot.x,journey.z-spot.z);
    if(phase!=='cut'&&(moved>.6||!afloat&&journey.mode!=='walk')){end();immune=2;return}
    if(phase==='held'){
      lock();pace(0);
      if(afloat){journey.speed=0;if(journey.ride){journey.ride.vx=journey.ride.vz=0}}
      if(struggle<=0)me.set('caught');
      // Everybody who holds you may be knocked over or soaked.
      if(!crew.length&&!afloat){immune=1.2;end();return}
      grip+=dt*(.2+.13*crew.length)*(left?1:1.6);
      if(skip||grip>=1||time>7){secure();return}
      flank(dt);
      return;
    }
    pace(0);
    if(phase==='walk'){
      const there=march(dt);
      flank(dt);
      if(there||skip||time>2.8){phase='cut';time=0;fade()}
    }else if(phase==='cut'){
      if(journey.mode==='walk'&&!afloat)lock();
      if(time>.5){appear();phase='final';time=0;skip=false}
    }else if(phase==='final'){
      const there=march(dt,skip?.42:.19);
      flank(dt);
      if(there||time>11){phase='desk';time=0;skip=false}
    }else if(phase==='desk'){
      lock();journey.speed=0;flank(dt);
      const turn=wrap(camp.yaw+PI-journey.heading);
      journey.heading=wrap(journey.heading+clamp(turn,-3*dt,3*dt));
      if(time>2.4||skip&&time>.4)release();
    }
  }
  return {update,start,hold,tap,end,
    reset(){end();left=slips;immune=0},
    renew(){left=slips},
    yield(){if(phase)skip=true},
    get prompt(){return phase==='held'?'Go quietly':phase?'Hurry up':null},
    get active(){return !!phase},get phase(){return phase},get immune(){return immune>0},
    get grip(){return clamp(grip)},get slips(){return left},get crew(){return crew}};
}
