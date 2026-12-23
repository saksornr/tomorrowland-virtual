// What people do when the water hits them. Each pose is layered over
// walking and blends in with a weight, so nobody snaps between two of them.
// Hands are placed in bind space and the arms follow, see soak-hold.js.
import {T,clamp,cos,mix,sides,sin} from './model.js';
import {reach} from './soak-hold.js';

const v=()=>new T.Vector3();
const hand=v(),fingers=v(),palm=v(),at=v();
const spin=new T.Matrix4(),shift=new T.Matrix4(),euler=new T.Euler();
const upper=[1,2,3,4,5,9,10,11,15];
// Bend the upper body about the waist.
function bend(matrices,x,y,z,w){
  euler.set(x*w,y*w,z*w,'YXZ');
  at.set(0,.503,0).applyMatrix4(matrices[0]);
  spin.makeRotationFromEuler(euler).setPosition(at).multiply(shift.makeTranslation(-at.x,-at.y,-at.z));
  for(const i of upper)matrices[i].premultiply(spin);
}
function nod(matrices,x,y,z,w){
  euler.set(x*w,y*w,z*w,'YXZ');
  at.set(0,.819,0).applyMatrix4(matrices[1]);
  spin.makeRotationFromEuler(euler).setPosition(at).multiply(shift.makeTranslation(-at.x,-at.y,-at.z));
  matrices[2].premultiply(spin);
}
// Hand positions are relative to the chest, so they lean along with it.
function put(matrices,side,x,y,z,fx,fy,fz,px,py,pz,w){
  hand.set(x,y,z).applyMatrix4(matrices[1]);
  fingers.set(fx,fy,fz).transformDirection(matrices[1]);
  palm.set(px,py,pz).transformDirection(matrices[1]);
  reach(matrices,side,hand,fingers,palm,w);
}
export const poses={
  // Turn away with both forearms in front of the face.
  shield(m,pivot,p,t,w){
    const shake=.008*sin(t*31);
    bend(m,.12+.03*sin(t*9),.42*(p.look.seed%2>1?1:-1),0,w);
    nod(m,-.3,.35*(p.look.seed%2>1?1:-1),0,w);
    put(m,0,-.045,.845+shake,-.175,.35,.93,0,.05,.1,-1,w);
    put(m,1,.06,.8-shake,-.2,-.35,.93,0,-.05,.1,-1,w);
  },
  // Bent over laughing, one hand on the belly and one pointing.
  laugh(m,pivot,p,t,w){
    const ha=Math.abs(sin(t*8.2))*(.6+.4*sin(t*1.3)),aim=clamp(sin(t*.9+p.look.seed)*3);
    bend(m,-.2-.09*ha,.05*sin(t*1.7),.05*sin(t*2.3),w);
    nod(m,.26*ha-.1,0,.08*sin(t*2.1),w);
    put(m,0,-.02,.57,-.125,.9,-.12,-.1,.1,0,1,w);
    put(m,1,mix(.1,.17,aim),mix(.6,.74,aim),mix(-.14,-.345,aim),mix(-.7,0,aim),.05,mix(-.3,-1,aim),mix(0,-.4,aim),mix(0,-.9,aim),mix(1,0,aim),w);
  },
  // Shake the water out of the sleeves, like a wet dog.
  shake(m,pivot,p,t,w){
    const s=sin(t*23);
    bend(m,-.12,.24*sin(t*17),.09*s,w);nod(m,.1,.5*sin(t*19),.12*s,w);
    for(const [i,k] of sides.entries())put(m,i,k*(.27+.02*s),.53+.05*sin(t*23+i*2),-.1,k*.5,-.8,-.2,0,-.2,-1,w);
  },
  // A raised fist for whoever ruined the shirt.
  fist(m,pivot,p,t,w){
    bend(m,-.07,.12,0,w);
    put(m,1,.21,.965+.035*sin(t*17),-.13,0,1,-.12,-.6,0,-.5,w);
    put(m,0,-.13,.5,-.06,.9,-.2,.1,0,-.2,1,w);
  },
  // Run for it, arms in the air.
  flee(m,pivot,p,t,w){
    bend(m,-.06,.1*sin(t*9),.05*sin(t*7),w);
    for(const [i,k] of sides.entries())put(m,i,k*(.17+.03*sin(t*11+i)),1.03+.05*sin(t*13+i*2.4),-.08,k*.15,1,-.1,0,.1,-1,w);
  },
  // Inside a bubble: weightless, delighted, and no idea where the floor is.
  float(m,pivot,p,t,w){
    for(const [i,k] of sides.entries()){
      const a=3+6*i,q=t*2.3+i*2.1;
      pivot(a+3,0,k*.055,.508,0,mix(0,.62+.42*sin(q),w),0,k*.24*w);
      pivot(a+4,a+3,k*.055,.278,0,mix(0,-.95-.42*cos(q*1.1),w));
      pivot(a+5,a+4,k*.055,.052,0,-.4*w);
      put(m,i,k*(.25+.05*sin(q)),.8+.13*sin(q*.8+1),-.1-.07*cos(q),k*.7,.7,-.3,0,-.3,-1,w);
    }
    nod(m,.2+.1*sin(t*2),.2*sin(t*1.1),.1*sin(t*1.7),w);
  },
  // Dunked: a stagger with the arms out.
  gasp(m,pivot,p,t,w){
    bend(m,.13-.05*sin(t*7),0,.06*sin(t*5),w);nod(m,.18,0,0,w);
    for(const [i,k] of sides.entries())put(m,i,k*.27,.6+.02*sin(t*19+i),-.08,k*.8,-.45,-.3,0,-.9,-.3,w);
  },
  // A stallholder with both hands on the counter who greets with one.
  serve(m,pivot,p,t,w){
    const wave=p.wave||0;
    bend(m,-.05+.012*sin(t*1.4),.05*sin(t*.5),0,w);
    put(m,0,-.15,.56,-.17,.2,-.1,-1,0,-1,0,w);
    put(m,1,mix(.15,.22,wave),mix(.56,.93+.01*sin(t*9),wave),mix(-.17,-.14,wave),mix(-.2,.3*sin(t*10),wave),mix(-.1,1,wave),mix(-1,-.1,wave),0,mix(-1,.1,wave),mix(0,-1,wave),w);
  },
  cheer(m,pivot,p,t,w){
    const hop=Math.abs(sin(t*6.2));
    for(const [i,k] of sides.entries())put(m,i,k*.13,1.05+.07*hop,-.1,k*.2,1,0,-k*.8,0,-.4,w);
    nod(m,.2,0,0,w);
  }
};
export const faces={shield:[.8,.05,.7],laugh:[.55,1,.5],shake:[.6,.5,.2],fist:[.05,-.35,-.7],flee:[.05,.7,.9],
  float:[.03,.95,.9],gasp:[.02,.25,1],serve:[.04,.55,.15],cheer:[.2,1,.6]};
// Several poses at once would need more arms. The newest one takes over
// while the last one fades.
export class Acting{
  constructor(){this.name=null;this.last=null;this.t=0;this.w=0;this.old=0}
  set(name){
    if(name===this.name)return;
    if(this.name){this.last=this.name;this.old=this.w}
    this.name=name;this.w=0;this.t=0;
  }
  update(dt){
    this.t+=dt;
    this.w=Math.min(1,this.w+dt*7);
    this.old=Math.max(0,this.old-dt*6);
  }
  apply(m,pivot,p){
    if(this.last&&this.old>.01)poses[this.last](m,pivot,p,p.time,this.old*(1-this.w));
    if(this.name)poses[this.name](m,pivot,p,p.time,this.w*this.w*(3-2*this.w));
  }
  get weight(){return Math.max(this.name?this.w:0,this.old)}
}

