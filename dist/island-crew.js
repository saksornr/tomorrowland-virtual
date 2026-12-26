import {T} from './model.js';
import {prop} from './props.js';
import {recruit,uniform} from './heat-kit.js';

// The volunteer shirt has a broad mint chevron on both sides. Keep
// borrowed guests' faces and build, and leave their own clothes intact.
export const crewShirt={shirt:0xe95432,accent:0x95ffcb,trousers:0x163a42,print:7,side:3,woven:-1};
function sunHat(world,p){
  const scale=1/p.look.height;
  const matrix=new T.Matrix4().makeTranslation(0,.954,-.012).scale(new T.Vector3(scale,scale,scale));
  p.props.push({mesh:prop(world,'hat'),bone:2,matrix});
}

// Volunteers start on the promenade. A quiet island can still send crew
// from the festival office if there is no audience to borrow from.
export function helpers(world){
  const party=[],{field}=world;
  function dispatch(kind){
    const nav=world.byId.heat?.pursuit;
    if(!world.enabled||!nav?.connected||!nav.steer||!nav.release||party.length||!['guards','crowd'].includes(kind))return false;
    const crowd=kind==='crowd',guests=world.guests;
    const nearby=crowd&&guests?.giveBack?guests.around(0,2.8,1.65):[];
    for(let i=0;i<3;i++){
      const target=field.nearest((i-1)*.38,.46,.3);
      if(!target)continue;
      let home,look;
      while(nearby.length){
        const g=nearby.pop();
        if(g.staff||!field.valid(g.x,g.z,g.y)||!nav.connected(g,target))continue;
        look=guests.borrow?.(g.id);
        if(look){home=g;break}
      }
      home??=field.nearest((i-1)*.43,3.15,.5);
      if(!home||!look&&!nav.connected(home,target))continue;
      const outfit=crowd?{face:12+i,seed:2+i,...look,...crewShirt}:recruit(i+4);
      const p=world.puppets.spawn(outfit).place(home.x,home.z);
      p.staff=true;
      if(crowd)sunHat(world,p);
      else uniform(p,world.material);
      party.push({p,home,target,nav,owner:look?guests:null,returning:false,age:0});
    }
    return party.length>0;
  }
  function release(a){
    a.nav.release(a.p);
    world.byId.brawl?.dismiss?.(a.p);
    world.puppets.remove(a.p);
    a.owner?.giveBack(a.home.id);
    party.splice(party.indexOf(a),1);
  }
  function update(dt){
    for(let i=party.length-1;i>=0;i--){
      const a=party[i],{p,nav,returning}=a,target=returning?a.home:a.target;
      a.age+=dt;
      if(returning&&a.age>35){release(a);continue}
      if(p.down>0)continue;
      const left=nav.steer(p,dt,{target,pace:.39,arrive:.065});
      if(returning&&left<.085)release(a);
      else if(left<.085)p.face({x:0,z:-7},dt);
    }
  }
  return {dispatch,update,get busy(){return party.length>0},
    dismiss(){for(const a of party)if(!a.returning){a.returning=true;a.age=0;a.nav.release(a.p)}},
    clear(){while(party.length)release(party.at(-1))}};
}
