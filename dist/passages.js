import {PI,clamp,cos,sin} from './model.js';
import {turnYaw} from './footwork.js';
import {scale} from './terrain.js';
import {stages} from './data.js';
import {rake} from './geography.js';
import {guestSpace} from './routes.js';

// Stride length in multiples of stature. The crowd stores a unit
// phasor rather than an elapsed frame count, so the planted foot and
// the route can use exactly the same distance even after a long frame.
export const walkingStep=seed=>.361+.067*seed;
export const walkingPace=seed=>.12+.089*seed;
const ease=f=>f*f*(3-2*f);
const ramp=.531;
// Integral of smoothstep, with a matching deceleration into the stop.
export function walkDistance(t,leg){
  const p=clamp(t,0,leg);
  const u=Math.min(p,leg-p)/ramp;
  const tail=ramp*u**3*(1.-.5*u);
  if(u<1.)return p<ramp?tail:leg-ramp-tail;
  return p-.5*ramp;
}

// A diagonal stride can clip a corner for less than one animation frame.
// Visit every grid cell the line enters, even on those short crossings.
// Snap turn points inwards to the path spacing, clear of float rounding.
function span(terrain,x,y,z,dx,dz,end){
  // The collision grid is discrete. A stand edge can fall anywhere
  // inside a cell, up to half a cell from the sampled midpoint.
  const margin=.5/scale;
  if(!guestSpace(x,z,margin))return 0;
  const edge=(x,d)=>d?(Math.floor(x*scale)+Number(d>0)-x*scale)/(d*scale):Infinity;
  const tx=1/Math.abs(dx*scale),tz=1/Math.abs(dz*scale);
  let ax=edge(x,dx),az=edge(z,dz);
  const spacing=.015,finish=Math.ceil(end/spacing)*spacing;
  while(Math.min(ax,az)<finish+.00001){
    const enter=Math.min(ax,az);
    if(ax===enter)ax+=tx;
    if(az===enter)az+=tz;
    const t=.5*(enter+Math.min(ax,az));
    const px=x+t*dx,pz=z+t*dz;
    if(!terrain.valid(px,pz,y)||!guestSpace(px,pz,margin))return spacing*Math.max(0,Math.floor((enter-.00001)/spacing));
  }
  return finish;
}

// A segment follows the tangent of the path that generated each pedestrian.
// Sweep the same clearance field the player uses in both directions once.
// Reflections at the endpoints include a stop and a half-turn, rather than
// teleporting people or making them walk backwards through market stalls.
function promenade(data,stride,terrain,shadows,place,turns,clocks){
  const routes=[];
  if(!terrain)return ()=>{};
  for(let k=0;k<data.length;k+=stride){
    const x=data[k],y=data[k+1],z=data[k+2],c=data[k+4],s=data[k+5];
    const seed=data[k+18];
    if(seed<.347||data[k+20]===5)continue;
    const end=1.306+2.2*seed;
    const lo=span(terrain,x,y,z,s,c,end),hi=span(terrain,x,y,z,-s,-c,end);
    if(lo+hi<.774)continue;
    const v=walkingPace(seed),leg=(lo+hi)/v+ramp;
    const step=walkingStep(seed)*data[k+3]*(.899+.119*data[k+7]);
    // Recover the clock at the hand-placed starting point. This keeps
    // the initial frame fixed even if the start is inside an easing ramp.
    let a=0,b=leg;
    for(let j=0;j<22;j++){
      const center=(a+b)*.5;
      if(walkDistance(center,leg)*v<lo)a=center;else b=center;
    }
    // Leave time to transfer weight and take five small steps, even at
    // a busy intersection. Each guest favours one side for the half-turn.
    const idle=Math.max(1.39,1.87+1.139*sin(data[k+19]));
    routes.push({data,k,position:shadows.position,start:21*(shadows.first+k/stride),
      x,y,z,c,s,lo,v,leg,idle,offset:(a+b)*.5,step,seed:data[k+19],
      direction:cos(data[k+19]*5.632)<0?-1:1});
  }
  return (time,hold)=>{
    for(const r of routes){
      const {x,y,z,c,s,k,lo,leg,idle,v}=r;
      const half=leg+idle;
      // Stop one person's clock, never the whole walkway. Rebase just
      // this route on release so a long conversation costs no lost steps.
      const waiting=hold?.i===5&&hold.k===k;
      if(waiting)r.delay=time-hold.route;
      else if(r.waiting)r.released=time;
      r.waiting=waiting;
      const local=time||waiting||r.released===0?time-(r.delay||0):0;
      const t=((r.offset+local)%(2*half)+2*half)%(2*half);
      clocks[k/stride]=local;
      const p=t%half;
      const reverse=t>=half;
      const distance=walkDistance(p,leg);
      const along=local?((reverse?leg-ramp-distance:distance)*v-lo):0;
      const phase=r.direction*clamp(.5+(p-leg-.5*idle)/Math.min(1.652,idle));
      turns[k/stride]=waiting?0:phase;
      const turn=PI*Number(reverse)+turnYaw(phase);
      const C=cos(turn),S=sin(turn);
      data[k+4]=c*C-s*S;data[k+5]=s*C+c*S;
      const X=x-along*s,Z=z-along*c;
      place(r,X,Z,local?terrain.floor(X,Z)+.0006:y);
      const restart=r.released==null?1:ease(clamp((time-r.released)*4));
      const strength=time&&!waiting?restart*ease(clamp(Math.min(p,leg-p)/ramp)):0;
      const step=distance*v*PI/r.step+r.seed;
      data[k+34]=cos(step)*strength;data[k+35]=sin(step)*strength;
    }
  };
}

// The distance across the line of approach stays constant throughout an
// encounter. Choose compatible sides well before shoulders meet. Let the
// walker do most of the work when passing someone standing in a group.
function sidestep(a,b){
  const vx=a.vx-b.vx,vz=a.vz-b.vz,v2=vx*vx+vz*vz;
  if(v2<.0004)return;
  const dx=a.homeX-b.homeX,dz=a.homeZ-b.homeZ;
  if(dx*dx+dz*dz>.243)return;
  const v=Math.sqrt(v2);
  const side=(dz*vx-dx*vz)/v,margin=.117-Math.abs(side);
  if(margin<0)return;
  const along=Math.abs(dx*vx+dz*vz)/v;
  const anticipation=ease(clamp(1.-along/(.136+.793*v)));
  const distance=margin*anticipation*ease(clamp((v-.02)/.127))*(side<0?-1:1);
  const shift=distance*Math.min(a.influence,b.influence)/v;
  const share=a.stopped?0:b.stopped?1:(a.pace+.022)/(a.pace+b.pace+.044);
  a.x-=share*vz*shift;a.z+=share*vx*shift;
  b.x+=(1-share)*vz*shift;b.z-=(1-share)*vx*shift;
}

// Give a moving visitor a short lane through the crowd. Work across the
// line of travel so a dancer directly in front can step to one side.
// Choose that side from the last actual stance, even as the player turns.
function openLane(item,x,z,vx,vz,travel,limit){
  const {homeX,homeZ,old}=item;
  const ox=old?.[0]??homeX,oz=old?.[1]??homeZ;
  const along=vx*(homeX-x)+vz*(homeZ-z);
  const across=vx*(homeZ-z)-vz*(homeX-x);
  const side=vx*(oz-z)-vz*(ox-x);
  const sign=Math.abs(side)>.008?Math.sign(side):across<0?-1:1;
  const pass=limit+.009;
  const reach=along>0?.468:.364;
  const pull=ease(clamp((reach-Math.abs(along))/(reach-.069)));
  const offset=sign*clamp(pass-sign*across,0,pass*1.18)*pull;
  const dx=homeX-vz*offset-ox,dz=homeZ+vx*offset-oz;
  const dist=Math.hypot(dx,dz);
  const step=Math.min(1,travel*.861/Math.max(.028,dist));
  item.x=ox+dx*step;item.z=oz+dz*step;
}

// A temporary switch can stand in a dense audience or beside an aisle.
// Work on the same people as the player lane, including their foot shadows.
function postAt(posts,x,y,z,radius){
  for(const p of posts){
    const dx=p.x-x,dz=p.z-z;
    if(dx*dx+dz*dz<radius*radius&&Math.abs(y-p.y)<.16)return p;
  }
}
// If the nearest spot is against a wall or the player, try each side
// in order of distance. The column and its base need about 90 cm.
const postRadius=.115;
function clearPost(a,p,x,z,limit,terrain){
  let dir=Math.atan2(a.x-p.x,a.z-p.z);
  const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
  if(d<postRadius+limit){
    // Move along the rim to the intersection of the two clearance
    // circles. Snapping to the next open sector makes a visible jump.
    if(d+postRadius<=limit)return;
    const centre=Math.atan2(dx,dz);
    const offset=Math.atan2(sin(dir-centre),cos(dir-centre));
    const arc=Math.acos(clamp((d*d+postRadius**2-limit**2)/(2*d*postRadius),-1,1));
    if(Math.abs(offset)<arc)dir=centre+(offset<0?-arc:arc);
  }
  for(let i=0;i<=24;i++){
    const h=dir+(i%2?1:-1)*Math.ceil(i/2)*PI/12;
    const px=p.x+postRadius*sin(h),pz=p.z+postRadius*cos(h);
    if(i&&(px-x)**2+(pz-z)**2<limit*limit)continue;
    if(terrain&&(!terrain.valid(px,pz,a.homeY)||!guestSpace(px,pz)))continue;
    a.x=px;a.z=pz;return;
  }
}

// Solve only a small group around the moving listener. Feet and their
// contact shadows have the same world displacement. Nobody needs to vanish
// when crossing the visitor's original line of travel.
export function passages(regions,stride,footprints,terrain){
  const local=[],changed=new Set();
  let previous=null,previousConcert,eyeX,eyeZ,previousTime=0;
  const footprintsAt=regions.map((_,i)=>{
    const mesh=footprints[i];
    let first=0;
    for(let j=0;j<i;j++)if(footprints[j]===mesh)first+=regions[j].length/stride;
    return {position:mesh.geometry.attributes.position,first};
  });
  function place(item,x,z,y=item.data[item.k+1]){
    const {data,k,position,start}=item;
    const dx=x-data[k],dz=z-data[k+2],dy=y-data[k+1];
    if(Math.abs(dx)+Math.abs(dz)+Math.abs(dy)<.0000001)return;
    data[k]=x;data[k+1]=y;data[k+2]=z;
    for(let j=start;j<start+21;j+=3){
      position.array[j]+=dx;
      position.array[j+1]=y+.004;
      position.array[j+2]+=dz;
    }
    // Rows are contiguous in the floor mesh. Coalesce their contact
    // shadows into one upload, including frames held in the scenery cache.
    if(position!==footprintsAt[5].position){
      const span=position.updateRanges[0];
      if(!span)position.addUpdateRange(start,21);
      else{
        const end=Math.max(span.start+span.count,start+21);
        span.start=Math.min(span.start,start);
        span.count=end-span.start;
      }
    }
    changed.add(position);
  }
  const turns=new Float32Array(regions[5].length/stride);
  const clocks=new Float64Array(turns.length);
  const animate=promenade(regions[5],stride,terrain,footprintsAt[5],place,turns,clocks);
  let previousHold=null,previousHidden=-1,previousCart=false,previousPosts;
  function move(owner,pos,concert,clock,hold=null,hidden=-1){
    if(!owner&&!previous)return;
    // Leave space for the cart as well as the person pushing it. Centre
    // the clearance circle between the axles and the person's feet.
    const job=owner?.world?.byId?.jobs?.active;
    const posts=job?.step?.posts;
    const pushing=job?.loadId==='generator'&&job.carrying;
    const h=pos.first?pos.yaw:pos.heading;
    const x=pushing?pos.x-.075*sin(h):pos.x,z=pushing?pos.z-.075*cos(h):pos.z;
    const reset=previous!==owner||concert!==previousConcert||hidden!==previousHidden||pushing!==previousCart||posts!==previousPosts;
    previousPosts=posts;
    previousCart=pushing;
    previousHidden=hidden;
    const travel=reset?1:Math.hypot(x-eyeX,z-eyeZ);
    const crossing=!reset&&travel<.177;
    const vx=crossing&&travel?(x-eyeX)/travel:0,vz=crossing&&travel?(z-eyeZ)/travel:0;
    const damp=crossing?Math.exp(-72.*travel):0;
    const time=owner?.mode?clock:0;
    if(travel<.00001&&time===previousTime&&hold===previousHold)return;
    const dt=Math.abs(time-previousTime);
    eyeX=x;eyeZ=z;previous=owner;previousConcert=concert;
    const last=new Map();
    for(const actor of local){
      if(!reset)last.set(actor.key,[actor.data[actor.k],actor.data[actor.k+2],actor.homeX,actor.homeZ,
        actor.vx,actor.vz]);
      place(actor,actor.homeX,actor.homeZ,actor.homeY);
    }
    local.length=0;
    if(time!==previousTime||hold!==previousHold)animate(time,hold);
    previousHold=hold;
    previousTime=time;
    const limit=pushing?.221:owner?.mode?.128:.166;
    if(owner)for(const [i,data] of regions.entries()){
      if(i!==0&&((i===6)!==concert))continue;
      const {position,first}=footprintsAt[i];
      const street=i===5&&!!owner.mode;
      const lane=!street&&crossing;
      for(let k=0;k<data.length;k+=stride){
        if(data[k+20]===5||i===5&&k===hidden)continue;
        const a=data[k]-x,b=data[k+2]-z;
        const post=posts&&postAt(posts,data[k],data[k+1],data[k+2],.23);
        if(!post&&(a*a+b*b>(street?5.76:lane?1:.164)||Math.abs(data[k+1]-pos.y)>.376))continue;
        const d=Math.hypot(a,b),key=(i<<20)+k;
        const old=last.get(key);
        if(street&&hold?.id===key){
          // Keep room for the two people talking. Pedestrians still
          // steer around them through the same proximity solver.
          local.push({data,k,key,position,start:(first+k/stride)*21,street,old,
            homeX:data[k],homeY:data[k+1],homeZ:data[k+2],influence:1,
            x:hold.x,z:hold.z,vx:0,vz:0,pace:0,stopped:true});
          continue;
        }
        if(lane){
          if(!post&&d>.628&&(!old||Math.abs(old[0]-data[k])+Math.abs(old[1]-data[k+2])<.00001))continue;
          const range=old?Math.min(d,Math.hypot(old[0]-x,old[1]-z)):d;
          const item={data,k,key,position,start:(first+k/stride)*21,street,old,
            homeX:data[k],homeZ:data[k+2],homeY:data[k+1],influence:post?1:ease(clamp((.628-range)/.154))};
          openLane(item,x,z,vx,vz,travel,limit);
          local.push(item);
          continue;
        }
        let dir=Math.atan2(a,b);
        if(old&&d<.404){
          const prev=Math.atan2(old[0]-x,old[1]-z);
          const turn=Math.atan2(sin(dir-prev),cos(dir-prev));
          const offset=street?dt*3.43:0;
          dir=prev+clamp(turn,-travel*9.41-offset,travel*9.41+offset);
        }
        const radius=Math.sqrt(d*d+limit*limit*clamp(1-d*d/.161)**2);
        const pace=street?walkingPace(data[k+18])*Math.hypot(data[k+34],data[k+35]):0;
        const influence=street&&!post?ease(clamp((2.4-d)/.532)):1;
        local.push({data,k,key,position,start:(first+k/stride)*21,street,influence,old,
          pace,vx:-pace*data[k+5],vz:-pace*data[k+4],homeY:data[k+1],
          homeX:data[k],homeZ:data[k+2],x:x+sin(dir)*radius,z:z+cos(dir)*radius});
      }
    }
    if(time)for(let i=0;i<local.length;i++){
      const a=local[i];
      if(a.street)for(let j=0;j<i;j++)if(local[j].street)sidestep(a,local[j]);
    }
    // Limit how quickly a pedestrian can correct course at a turn.
    for(const item of local){
      const {old,street,homeX,homeZ}=item;
      if(item.stopped||!street||!old||dt>.24||travel>.2)continue;
      const ox=old[0]+homeX-old[2],oz=old[1]+homeZ-old[3];
      const d=Math.hypot(item.x-ox,item.z-oz),cap=.128*dt+travel*1.24;
      if(d>cap){
        item.x=ox+(item.x-ox)*cap/d;
        item.z=oz+(item.z-oz)*cap/d;
      }
    }
    // Resolve remaining tight groups, including people entering the
    // dance floor. Fade corrections out beyond the detailed street rigs.
    for(let pass=0;pass<3;pass++)for(let i=0;i<local.length;i++){
      const a=local[i];
      for(let j=0;j<i;j++){
        const b=local[j],dx=a.x-b.x,dz=a.z-b.z;
        const d2=dx*dx+dz*dz;
        const spacing=a.street&&b.street?.091:.071;
        if(d2>spacing*spacing||d2<.000000001||Math.abs(a.homeY-b.homeY)>.16)continue;
        const f=(spacing/Math.sqrt(d2)-1)*.5*Math.min(a.influence,b.influence);
        if(!a.stopped){const push=b.stopped?2*f:f;a.x+=dx*push;a.z+=dz*push}
        if(!b.stopped){const push=a.stopped?2*f:f;b.x-=dx*push;b.z-=dz*push}
      }
      if(posts&&!a.stopped){
        const p=postAt(posts,a.x,a.homeY,a.z,postRadius);
        if(p)clearPost(a,p,x,z,limit,terrain);
      }
      const d=Math.hypot(a.x-x,a.z-z);
      if(d<limit&&d>.0001){
        a.x=x+(a.x-x)*limit/d;a.z=z+(a.z-z)*limit/d;
      }
    }
    for(const item of local){
      if(item.stopped){place(item,hold.x,hold.z,hold.y);continue}
      if(!item.street&&crossing){
        const ox=item.old?.[0]??item.homeX,oz=item.old?.[1]??item.homeZ;
        const dx=item.x-ox,dz=item.z-oz;
        const speed=Math.max(.000001,travel,Math.hypot(dx,dz)/1.128);
        item.vx=damp*(item.old?.[4]||0)+(1.-damp)*dx/speed;
        item.vz=damp*(item.old?.[5]||0)+(1.-damp)*dz/speed;
        item.x=ox+item.vx*travel;item.z=oz+item.vz*travel;
        const r=Math.hypot(item.x-x,item.z-z);
        if(r<limit&&r>.0001){
          item.x=x+(item.x-x)*limit/r;item.z=z+(item.z-z)*limit/r;
        }
      }
      if(terrain&&owner?.mode&&!terrain.valid(item.x,item.z,item.homeY)){
        if(!item.street)continue;
        const {homeX,homeZ}=item,dx=item.x-homeX,dz=item.z-homeZ;
        item.x=homeX;item.z=homeZ;
        terrain.advance(item,dx,dz);
      }
      // On a stair landing the nearest valid side can switch in one
      // frame. Follow the clearance grid from the previous contact.
      if(item.street&&terrain&&item.old&&dt<.24&&travel<.2){
        const [x,z]=item.old,dx=item.x-x,dz=item.z-z;
        const d=Math.hypot(dx,dz),bound=.355*dt+1.31*travel;
        if(d>bound){
          item.x=x;item.z=z;
          terrain.advance(item,dx*bound/d,dz*bound/d);
        }
      }
      // Another walker can push a guest sideways across the edge of
      // a booth. Let them slide along that edge with their shadow.
      if(item.street&&terrain&&!guestSpace(item.x,item.z)){
        const x=item.old?.[0]??item.homeX,z=item.old?.[1]??item.homeZ;
        if(guestSpace(item.x,z)&&terrain.valid(item.x,z,item.homeY))item.z=z;
        else if(guestSpace(x,item.z)&&terrain.valid(x,item.z,item.homeY))item.x=x;
        else{item.x=x;item.z=z}
      }
      // Corrections at a wall or a quick turn can return a foot to
      // the post. Apply the same clearance before submitting the pose.
      if(posts){
        const p=postAt(posts,item.x,item.homeY,item.z,postRadius);
        if(p)clearPost(item,p,x,z,limit,terrain);
      }
      let y=item.homeY;
      if(item.street&&terrain&&terrain.valid(item.x,item.z))y=terrain.floor(item.x,item.z)+.0006;
      if(item.data===regions[6]){
        const stage=stages[0];
        y+=rake(item.x-stage.x,item.z-stage.z)-rake(item.homeX-stage.x,item.homeZ-stage.z);
      }
      place(item,item.x,item.z,y);
    }
    for(const position of changed)position.needsUpdate=true;
    changed.clear();
  };
  move.turns=turns;
  move.clocks=clocks;
  return move;
}
