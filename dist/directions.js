import {width,height,clear,ground,scale} from './terrain.js';
import {water} from './navigation.js';
import {ports,stops} from './routes.js';
import {islandOf} from './journey.js';

const piers=stops.filter(s=>s.type==='boat');
const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export const afloat=p=>p.mode==='boat'||p.mode==='ride'&&!!p.ride?.spec?.sea;

// A long straight section can start at a turn just inside the radar.
// Intersect that segment with the rim so the dot always touches the line.
export function routeEdge(body,dots,radius){
  let x=0,z=0;
  for(const [u,v] of dots){
    const a=u-body.x,b=v-body.z;
    if(a*a+b*b>radius*radius){
      const dx=a-x,dz=b-z,d=dx*dx+dz*dz;
      const along=x*dx+z*dz;
      const t=(Math.sqrt(along*along+d*Math.max(0,radius*radius-x*x-z*z))-along)/d;
      return {x:body.x+x+dx*t,z:body.z+z+dz*t};
    }
    x=a;z=b;
  }
  return {x:body.x+x,z:body.z+z};
}

// The compass uses a half-metre lattice over the walk field. Keep an edge
// only if all intermediate samples pass the pedestrian collision test.
// At sea inflate the reef clearance by half a diagonal to fit the hull.
function gridFor(field,sea){
  const pitch=sea?.2:3/scale;
  const cols=sea?310:width/3,rows=sea?246:height/3;
  const n=cols*rows,cost=new Uint8Array(n),edges=new Uint8Array(n);
  const deltas=[1,cols,cols+1,cols-1,-1,-cols,-cols-1,1-cols];
  const world=i=>({x:(i%cols+.5-cols/2)*pitch,z:(Math.floor(i/cols)+.5-rows/2)*pitch});
  const index=(x,z)=>Math.floor(x/pitch+cols/2)+cols*Math.floor(z/pitch+rows/2);
  const raw=i=>i%cols*3+1+(3*Math.floor(i/cols)+1)*width;
  const walkCosts=[10,10,16,11];
  for(let i=0;i<n;i++){
    if(sea){
      const {x,z}=world(i);
      if(water(x,z,.389))cost[i]=10;
    }else{
      const v=field.grid[raw(i)];
      if(clear(v))cost[i]=walkCosts[v>>14];
    }
  }
  const steps=[1,width,width+1,width-1];
  for(let i=0;i<n;i++){
    if(!cost[i])continue;
    next:for(let d=0;d<4;d++){
      const j=i+deltas[d];
      if(!cost[j])continue;
      if(!sea){
        let k=raw(i),y=ground(field.grid[k]);
        for(let t=0;t<3;t++){
          k+=steps[d];
          const v=field.grid[k];
          if(!clear(v)||Math.abs(ground(v)-y)>=.063)continue next;
          y=ground(v);
        }
      }
      edges[i]|=1<<d;
      edges[j]|=16<<d;
    }
  }
  // Reverse Dijkstra with integer cost buckets. Reuse this field while
  // moving or getting lost, rebuilding only when the destination changes.
  const previous=new Int32Array(n),distance=new Uint16Array(n);
  function closest(p,radius,routed){
    const start=index(p.x,p.z),span=Math.ceil(radius/pitch);
    let best=radius,pick=-1;
    for(let dz=-span;dz<=span;dz++)for(let dx=-span;dx<=span;dx++){
      const i=start+dx+dz*cols;
      if(!edges[i]||routed&&distance[i]===65535)continue;
      const d=gap(p,world(i));
      if(d<best){best=d;pick=i}
    }
    return pick;
  }
  function plot(gates,goal){
    previous.fill(-1);distance.fill(65535);
    const pending=[],ends=new Map();
    function visit(i,from,value){
      if(value>=distance[i])return;
      distance[i]=value;previous[i]=from;
      (pending[value]??=[]).push(i);
    }
    for(const gate of gates){
      const pier=ports[gate.port];
      const end=sea&&!gate.sea?{x:pier.bx,z:pier.bz}:gate;
      const i=closest(end,gate.range,false);
      if(i<0)continue;
      ends.set(i,gate);
      // Weight the route after landing to prefer the pier near the
      // destination. A metre aboard the launch costs less than on foot.
      visit(i,-1,Math.round(gap(gate,goal)*(sea?3.6:.246)*10/pitch));
    }
    for(let t=0;t<pending.length;t++){
      const row=pending[t];
      if(!row)continue;
      for(const i of row){
        if(distance[i]!==t)continue;
        for(let d=0;d<8;d++)if(edges[i]&(1<<d)){
          const j=i+deltas[d];
          visit(j,i,t+Math.round(cost[i]*(d&2?1.414:1)));
        }
      }
    }
    return p=>{
      let i=closest(p,sea?.85:.38,true);
      if(i<0)return null;
      const dots=[[p.x,p.z]];
      let length=gap(p,world(i)),last=i;
      while(previous[i]!==-1){
        const next=previous[i];
        if(i-last!==next-i){
          const q=world(i);
          dots.push([q.x,q.z]);
        }
        length+=Math.abs(next-i)===1||Math.abs(next-i)===cols?pitch:Math.SQRT2*pitch;
        last=i;i=next;
      }
      const q=world(i);
      dots.push([q.x,q.z]);
      const gate=ends.get(i);
      return {dots,length,gate,transfer:gate!==goal};
    };
  }
  return plot;
}

export function directions(field){
  let land,sea,key,route,last,trail;
  return (p,goal)=>{
    if(!goal){key=last=trail=null;return null}
    const sailing=afloat(p);
    // Nearby objectives may share the same map pin ID. Boarding, landing
    // and the next leg of a job must all discard the old distance field.
    const next=[goal.id,goal.type,goal.x,goal.z,goal.range,goal.sea,goal.port,sailing?'sea':p.island].join('/');
    if(next!==key){
      let gates=[goal];
      if(sailing&&!goal.sea&&goal.type!=='boat')gates=piers.filter(s=>islandOf(s)===islandOf(goal));
      else if(!sailing&&(goal.sea||p.island!==islandOf(goal)))gates=piers.filter(s=>islandOf(s)===p.island);
      const plan=sailing?(sea??=gridFor(field,true)):(land??=gridFor(field,false));
      route=plan(gates,goal);key=next;last=null;
    }
    if(!last||gap(last,p)>(sailing?.092:.028)){
      trail=route(p);last={x:p.x,z:p.z};
    }
    return trail;
  };
}
