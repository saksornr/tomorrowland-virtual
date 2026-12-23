// Path finding for many walkers that share one moving goal. A coarse
// lattice over the walk mesh carries a flow field to the player, refreshed a
// slice at a time, plus a queue of single routes for flanking and patrols.
// Both have a fixed budget per step, so ten agents cost under a millisecond.
import {width,height,clear,ground,scale} from './terrain.js';
import {clamp} from './model.js';

const cell=3,cols=width/cell,rows=height/cell;
export const pitch=cell/scale;
// Half a metre in cost units, straight and diagonal.
const straight=10,diagonal=14,far=0x3fffffff;
const offsets=[1,cols+1,cols,cols-1,-1,-cols-1,-cols,1-cols];
const fine=[1,width+1,width,width-1,-1,-width-1,-width,1-width];
const hypot=Math.hypot;

// A monotone priority queue with circular integer buckets. Each node is in
// at most one bucket. Moving it to a better one only relinks the lists.
class Buckets{
  constructor(n){
    this.head=new Int32Array(256).fill(-1);
    this.next=new Int32Array(n);this.last=new Int32Array(n);
    this.at=new Int16Array(n).fill(-1);
    this.size=0;this.low=0;
  }
  clear(low=0){this.head.fill(-1);this.at.fill(-1);this.size=0;this.low=low}
  drop(i){
    const b=this.at[i],n=this.next[i],p=this.last[i];
    if(p<0)this.head[b]=n;else this.next[p]=n;
    if(n>=0)this.last[n]=p;
    this.at[i]=-1;this.size--;
  }
  put(i,key){
    if(this.at[i]>=0)this.drop(i);
    const b=key&255,h=this.head[b];
    this.next[i]=h;this.last[i]=-1;
    if(h>=0)this.last[h]=i;
    this.head[b]=i;this.at[i]=b;this.size++;
  }
  take(){
    if(!this.size)return -1;
    while(this.head[this.low&255]<0)this.low++;
    const i=this.head[this.low&255];
    this.drop(i);
    return i;
  }
}

// The lattice itself depends only on the shipped walk mesh. Build it once
// and share it between worlds.
const lattices=new WeakMap();
function lattice(field){
  let g=lattices.get(field.grid);
  if(g)return g;
  const {grid}=field,ids=new Int32Array(cols*rows).fill(-1),cells=[];
  const raw=k=>k%cols*cell+1+(Math.floor(k/cols)*cell+1)*width;
  for(let k=0;k<ids.length;k++)if(clear(grid[raw(k)])){ids[k]=cells.length;cells.push(k)}
  const n=cells.length,link=new Int32Array(n*8).fill(-1),cost=new Uint8Array(n);
  const y=new Float32Array(n),X=new Float32Array(n),Z=new Float32Array(n);
  for(let i=0;i<n;i++){
    const k=cells[i];
    X[i]=(k%cols+.5-cols/2)*pitch;Z[i]=(Math.floor(k/cols)+.5-rows/2)*pitch;
    y[i]=ground(grid[raw(k)]);
  }
  for(let i=0;i<n;i++){
    const k=cells[i],column=k%cols;
    next:for(let d=0;d<8;d++){
      if(column===0&&d>2&&d<6||column===cols-1&&(d<2||d===7))continue;
      const j=ids[k+offsets[d]]??-1;
      if(j<0)continue;
      let q=raw(k),h=y[i];
      for(let t=0;t<cell;t++){
        q+=fine[d];
        const v=grid[q];
        if(!clear(v)||Math.abs(ground(v)-h)>=.063)continue next;
        h=ground(v);
      }
      link[i*8+d]=j;
    }
  }
  // Keep off the walls, so a runner does not scrape along every corner.
  for(let i=0;i<n;i++){
    let open=0;
    for(let d=0;d<8;d++)open+=link[i*8+d]>=0;
    cost[i]=open===8?0:open>5?4:9;
  }
  // Label the landmasses. Nobody can walk to the lighthouse.
  const island=new Int16Array(n).fill(-1),sizes=[],stack=[];
  for(let i=0;i<n;i++){
    if(island[i]>=0)continue;
    const label=sizes.length;
    let size=0;
    island[i]=label;stack.push(i);
    while(stack.length){
      const a=stack.pop();size++;
      for(let d=0;d<8;d++){
        const b=link[a*8+d];
        if(b>=0&&island[b]<0){island[b]=label;stack.push(b)}
      }
    }
    sizes.push(size);
  }
  g={ids,n,link,cost,X,Z,y,island,sizes};
  lattices.set(field.grid,g);
  return g;
}

export function pursuit(field,{around=null}={}){
  const {ids,n,link,cost:walls,X,Z,y:height3,island,sizes}=lattice(field);
  const {grid}=field;
  // A packed dance floor is slower than the path around it.
  const cost=Uint8Array.from(walls);
  const agents=new Map();
  let clock=0,turn=0;

  // The walkable node at or closest to a point, on the same level.
  function nodeAt(x,z,y=null,reach=3){
    const c=Math.floor(x/pitch+cols/2),r=Math.floor(z/pitch+rows/2);
    let best=-1,least=Infinity;
    for(let ring=0;ring<=reach;ring++){
      for(let j=-ring;j<=ring;j++)for(let i=-ring;i<=ring;i++){
        if(Math.max(Math.abs(i),Math.abs(j))!==ring||c+i<0||c+i>=cols||r+j<0||r+j>=rows)continue;
        const id=ids[c+i+(r+j)*cols];
        // Skip specks of ground that lead nowhere.
        if(id<0||sizes[island[id]]<40||y!=null&&Math.abs(height3[id]-y)>.19)continue;
        const d=hypot(X[id]-x,Z[id]-z);
        if(d<least){least=d;best=id}
      }
      if(best>=0)return best;
    }
    return best;
  }
  // Can somebody walk this line without touching a wall or a ledge?
  function straightWalk(x0,z0,x1,z1){
    const dx=x1-x0,dz=z1-z0,steps=Math.ceil(hypot(dx,dz)*64);
    let last=-1;
    for(let i=0;i<=steps;i++){
      const f=steps?i/steps:0,x=x0+dx*f,z=z0+dz*f;
      if(Math.abs(x)>=24||Math.abs(z)>=20)return false;
      const v=grid[Math.floor(x*scale+width/2)+width*Math.floor(z*scale+height/2)];
      if(!clear(v))return false;
      const h=ground(v);
      if(last>=0&&Math.abs(h-last)>=.063)return false;
      last=h;
    }
    return true;
  }

  // ---- The shared field towards the player. Build the next one behind the
  // one in use, and swap once it reaches everybody who follows it.
  const flowQueue=new Buckets(n);
  let flow=new Int32Array(n).fill(far),draft=new Int32Array(n);
  let goal=-1,draftGoal=-1,wanted=-1,reach=0,flowReach=0,working=false,wantedReach=900;
  function chase(x,z,y=null,distance=6){
    const i=nodeAt(x,z,y,6);
    if(i>=0)wanted=i;
    wantedReach=Math.round(clamp(distance,2,60)/pitch*straight);
    return i>=0;
  }
  function begin(){
    draft.fill(far);flowQueue.clear();
    draft[wanted]=0;flowQueue.put(wanted,0);
    draftGoal=wanted;reach=wantedReach;working=true;
  }
  function spread(budget){
    while(budget>0){
      const i=flowQueue.take();
      if(i<0||draft[i]>reach){
        [flow,draft]=[draft,flow];
        goal=draftGoal;flowReach=i<0?far:reach;working=false;
        return budget;
      }
      budget--;
      const base=draft[i]+cost[i];
      for(let d=0;d<8;d++){
        const j=link[i*8+d];
        if(j<0)continue;
        const value=base+(d&1?diagonal:straight);
        if(value<draft[j]){draft[j]=value;flowQueue.put(j,value)}
      }
    }
    return 0;
  }
  function distance(x,z){
    const i=nodeAt(x,z);
    return i<0||goal<0||flow[i]>=far?Infinity:flow[i]*pitch/straight;
  }

  // ---- Single routes, one search at a time.
  const queue=new Buckets(n),score=new Int32Array(n),from=new Int32Array(n);
  const requests=[];
  let search=null;
  const guess=(i,j)=>{
    const a=Math.abs(X[i]-X[j])/pitch,b=Math.abs(Z[i]-Z[j])/pitch;
    return Math.round(Math.min(a,b)*diagonal+Math.abs(a-b)*straight);
  };
  function open(start,end){
    score.fill(far);queue.clear();
    const f=guess(start,end);
    queue.low=f;score[start]=0;from[start]=-1;queue.put(start,f);
    return {start,end,done:false,found:false};
  }
  function expand(task,budget){
    while(budget>0){
      const i=queue.take();
      if(i<0||i===task.end){task.done=true;task.found=i>=0;return budget}
      budget--;
      const base=score[i]+cost[i];
      for(let d=0;d<8;d++){
        const j=link[i*8+d];
        if(j<0)continue;
        const value=base+(d&1?diagonal:straight);
        if(value<score[j]){
          score[j]=value;from[j]=i;
          queue.put(j,Math.max(queue.low,value+guess(j,task.end)));
        }
      }
    }
    return 0;
  }
  function trace(task){
    const list=[];
    for(let i=task.end;i>=0;i=from[i])list.push(i);
    return list.reverse();
  }
  // The complete answer at once. For agents, prefer steer(), which plans in
  // slices. Returns {points:[{x,z}],length} or null.
  function route(a,b){
    const start=nodeAt(a.x,a.z,a.y??null,6),end=nodeAt(b.x,b.z,b.y??null,6);
    if(start<0||end<0||island[start]!==island[end])return null;
    if(search){requests.unshift(search.agent);search=null}
    const task=open(start,end);
    expand(task,Infinity);
    if(!task.found)return null;
    const nodes=trace(task),points=[{x:a.x,z:a.z}];
    let length=0;
    for(let i=0;i<nodes.length;){
      const p=points.at(-1);
      let j=Math.min(nodes.length-1,i+24);
      while(j>i&&!straightWalk(p.x,p.z,X[nodes[j]],Z[nodes[j]]))j--;
      points.push({x:X[nodes[j]],z:Z[nodes[j]]});
      i=j+1;
    }
    for(let i=1;i<points.length;i++)length+=hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z);
    return {points,length};
  }

  function agent(p){
    let s=agents.get(p);
    if(!s){
      s={puppet:p,think:turn++%6*.017,path:null,index:0,tx:NaN,tz:NaN,wx:p.x,wz:p.z,ready:false,pending:false,
        lost:false,flowing:false,near:[],look:0,stuck:0,want:0,got:0,window:0,detour:0,side:turn&1?1:-1,direct:false};
      agents.set(p,s);
    }
    return s;
  }
  function request(s,x,z){
    s.tx=x;s.tz=z;
    if(!s.pending){s.pending=true;requests.push(s)}
  }
  // Move along the flow field or a private path to the farthest node that
  // can be reached in a straight line. It rounds corners like a person.
  function choose(s,p,target){
    if(target){
      s.flowing=false;
      if(hypot(target.x-s.tx,target.z-s.tz)>.17||!(s.tx===s.tx)){s.lost=false;request(s,target.x,target.z)}
      if(hypot(target.x-p.x,target.z-p.z)<3&&straightWalk(p.x,p.z,target.x,target.z)){
        s.wx=target.x;s.wz=target.z;s.direct=s.ready=true;
        return;
      }
      s.direct=false;
      const {path}=s;
      if(!path){s.ready=false;return}
      // Resume from the closest point ahead after a shove or a detour.
      let best=Infinity,at=s.index;
      for(let i=s.index;i<Math.min(path.length,s.index+30);i++){
        const d=hypot(X[path[i]]-p.x,Z[path[i]]-p.z);
        if(d<best){best=d;at=i}
      }
      s.index=at;s.ready=true;
      if(best>.55){request(s,target.x,target.z)}
      for(const ahead of [22,14,9,5,3,1,0]){
        const i=Math.min(path.length-1,at+ahead);
        if(ahead&&!straightWalk(p.x,p.z,X[path[i]],Z[path[i]]))continue;
        s.wx=X[path[i]];s.wz=Z[path[i]];
        return;
      }
      return;
    }
    s.path=null;s.tx=NaN;s.flowing=true;
    const i=nodeAt(p.x,p.z,p.y,4);
    s.ready=i>=0&&goal>=0&&flow[i]<far;
    if(!s.ready)return;
    const gx=X[wanted],gz=Z[wanted];
    s.direct=hypot(gx-p.x,gz-p.z)<1.7&&straightWalk(p.x,p.z,gx,gz);
    if(s.direct){s.wx=gx;s.wz=gz;return}
    let k=i;
    s.wx=X[i];s.wz=Z[i];
    for(let step=1;step<=20;step++){
      let best=flow[k],pick=-1;
      for(let d=0;d<8;d++){
        const j=link[k*8+d];
        if(j>=0&&flow[j]<best){best=flow[j];pick=j}
      }
      if(pick<0)break;
      k=pick;
      if(step===1||step%4===0){
        if(!straightWalk(p.x,p.z,X[k],Z[k]))break;
        s.wx=X[k];s.wz=Z[k];
      }
    }
  }
  // Walk one step. Without a target, follow the field to the player.
  // Returns the straight distance that is left, or Infinity without a way.
  //   pace      units per second
  //   target    {x,z}, planned privately
  //   arrive    stop within this distance
  function steer(p,dt,{pace=.222,target=null,arrive=.05,spacing=.092}={}){
    const s=agent(p);
    s.seen=clock;
    s.think-=dt;
    if(s.think<=0){s.think=.085+(turn++%5)*.009;choose(s,p,target)}
    const end=target||(wanted>=0?{x:X[wanted],z:Z[wanted]}:p);
    if(s.direct&&target){s.wx=target.x;s.wz=target.z}
    const left=hypot(end.x-p.x,end.z-p.z);
    if(left<arrive||!s.ready){
      p.move(0,0,0,dt);
      s.stuck=s.ready?0:s.stuck+dt;
      return s.ready?left:s.lost?Infinity:left;
    }
    let dx=s.wx-p.x,dz=s.wz-p.z;
    const d=hypot(dx,dz)||1;
    dx/=d;dz/=d;
    let ax=0,az=0,crowd=0;
    for(const other of agents.keys()){
      if(other===p||Math.abs(other.x-p.x)>.3||Math.abs(other.z-p.z)>.3||Math.abs(other.y-p.y)>.2||other.ghost)continue;
      const ox=p.x-other.x,oz=p.z-other.z,r=hypot(ox,oz)||.001;
      if(r<spacing*1.7){
        const f=(spacing*1.7/r-1)*.9/r;
        ax+=ox*f*.1;az+=oz*f*.1;
      }
    }
    for(const g of s.near){
      const ox=g.x-p.x,oz=g.z-p.z,r=hypot(ox,oz)||.001,ahead=(ox*dx+oz*dz)/r;
      if(r>.24)continue;
      crowd++;
      if(ahead<-.2)continue;
      // Step around whoever stands in the way, on the side already clear.
      const cross=dx*oz-dz*ox,side=cross>0?-1:1,push=clamp((.2-r)/.12)*(.35+.65*ahead);
      ax-=dz*side*push*.62;az+=dx*side*push*.62;
      if(r<.07){ax-=ox/r*.4;az-=oz/r*.4}
    }
    const n=hypot(ax,az);
    if(n>.92){ax*=.92/n;az*=.92/n}
    if(s.detour>0){
      s.detour-=dt;
      const c=dx,e=dz;dx=c*.28-e*.96*s.side;dz=e*.28+c*.96*s.side;
    }
    dx+=ax;dz+=az;
    const speed=pace*(1-.34*clamp(crowd/9))*clamp(left/.09,.45);
    const moved=p.move(dx,dz,speed,dt);
    s.want+=speed*dt;s.got+=moved;s.window+=dt;
    if(s.window>.45){
      const ratio=s.got/Math.max(.0001,s.want);
      if(ratio<.3){
        s.stuck+=s.window;s.side=-s.side;s.detour=.24+.12*(turn%3);s.think=0;
        if(target&&s.stuck>1.2)request(s,target.x,target.z);
      }else s.stuck=Math.max(0,s.stuck-s.window*2);
      s.want=s.got=s.window=0;
    }
    return left;
  }
  // Advance the shared field and the queued routes.
  function update(dt){
    clock+=dt;
    let budget=Math.min(9000,Math.round(260000*dt));
    if(!working&&wanted>=0&&(wanted!==goal||wantedReach>flowReach))begin();
    if(working)budget=Math.max(budget*.4,spread(budget));
    while(budget>0&&(search||requests.length)){
      if(!search){
        const s=requests.shift();
        if(!agents.has(s.puppet))continue;
        const start=nodeAt(s.puppet.x,s.puppet.z,s.puppet.y,6),end=nodeAt(s.tx,s.tz,null,8);
        if(start<0||end<0||island[start]!==island[end]){s.pending=false;s.lost=true;s.path=null;continue}
        search=open(start,end);search.agent=s;
        budget-=400;
      }
      budget=expand(search,budget);
      if(!search.done)break;
      const s=search.agent;
      s.pending=false;s.lost=!search.found;
      s.path=search.found?trace(search):null;s.index=0;s.think=0;
      search=null;
    }
    // Take a fresh look at the people around one agent per step.
    if(around&&agents.size){
      let oldest=null;
      for(const s of agents.values())if(clock-s.seen<.3&&(!oldest||s.look<oldest.look))oldest=s;
      if(oldest){oldest.look=clock;around(oldest.puppet.x,oldest.puppet.z,.36,oldest.puppet.y,oldest.near)}
    }
  }
  // Weigh the lattice with where the audience stands.
  function populate(people){
    cost.set(walls);
    for(const g of people){
      const i=nodeAt(g.x,g.z,g.y,1);
      if(i<0)continue;
      cost[i]=Math.min(46,cost[i]+9);
      for(let d=0;d<8;d++){
        const j=link[i*8+d];
        if(j>=0)cost[j]=Math.min(46,cost[j]+3);
      }
    }
  }
  // A walkable place near a point that can be reached from it.
  function somewhere(x,z,inner,outer,random=Math.random,y=null){
    const home=nodeAt(x,z,y,8);
    if(home<0)return null;
    for(let i=0;i<24;i++){
      const a=random()*Math.PI*2,r=inner+(outer-inner)*Math.sqrt(random());
      const j=nodeAt(x+Math.sin(a)*r,z+Math.cos(a)*r,null,1);
      if(j>=0&&island[j]===island[home])return {x:X[j],z:Z[j]};
    }
    return null;
  }
  const connected=(a,b)=>{
    const i=nodeAt(a.x,a.z,null,6),j=nodeAt(b.x,b.z,null,6);
    return i>=0&&j>=0&&island[i]===island[j];
  };
  return {route,chase,distance,steer,update,populate,somewhere,connected,straightWalk,nodeAt,
    state:p=>agents.get(p),
    // Forget a path, for example after moving somebody by other means.
    release(p){
      const s=agents.get(p);
      if(!s)return;
      agents.delete(p);
      if(search?.agent===s)search=null;
      const i=requests.indexOf(s);
      if(i>=0)requests.splice(i,1);
    },
    clear(){agents.clear();requests.length=0;search=null;goal=wanted=-1;working=false},
    get size(){return n}};
}
