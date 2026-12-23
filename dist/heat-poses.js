// Gestures for security, witnesses and a visitor in custody. They ease in
// and out over the walking cycle, joint by joint, on the 16 bone travel rig.
import {T,PI,clamp,sin,cos} from './model.js';

// Parent and pivot of each bone in bind space. Arms and legs mirror in x.
const parents=[0,0,1,1,3,4,0,6,7,1,9,10,0,12,13,1];
const pivots=[[0,.503,0],[0,.503,0],[0,.819,0],[-.129,.749,0],[-.131,.59,0],[-.131,.419,-.017],
  [-.055,.508,0],[-.055,.278,0],[-.055,.052,0],[.129,.749,0],[.131,.59,0],[.131,.419,-.017],
  [.055,.508,0],[.055,.278,0],[.055,.052,0],[-.006,.663,.092]].map(p=>new T.Vector3(...p));
const torso=[1,2,3,4,5,9,10,11,15];
const q=new T.Quaternion(),before=new T.Quaternion(),euler=new T.Euler(),at=new T.Vector3();
const shift=new T.Matrix4(),turn=new T.Matrix4(),moved=new T.Vector3();
let M,W;

// Set a joint relative to its parent, blended with what is there already.
function joint(bone,rx,ry=0,rz=0){
  const parent=M[parents[bone]],m=M[bone],pivot=pivots[bone];
  before.setFromRotationMatrix(m);
  q.setFromRotationMatrix(parent).multiply(tilt(rx,ry,rz));
  if(W<1)q.slerpQuaternions(before,q,W);
  at.copy(pivot).applyMatrix4(parent);
  m.makeRotationFromQuaternion(q).setPosition(at).multiply(shift.makeTranslation(-pivot.x,-pivot.y,-pivot.z));
}
const local=new T.Quaternion();
const tilt=(rx,ry,rz)=>local.setFromEuler(euler.set(rx,ry,rz,'YXZ'));
// Lean a joint and everything above it, added to the current motion.
function lean(bones,rx,ry=0,rz=0){
  const m=M[bones[0]],pivot=pivots[bones[0]];
  before.setFromRotationMatrix(m);
  q.copy(before).multiply(tilt(rx*W,ry*W,rz*W)).multiply(before.invert());
  at.copy(pivot).applyMatrix4(m);
  turn.makeRotationFromQuaternion(q);
  turn.setPosition(at.sub(moved.copy(at).applyMatrix4(turn)));
  for(const b of bones)M[b].premultiply(turn);
}
// s is -1 for the left arm and 1 for the right. Positive spread is outward.
function arm(s,raise,spread,inward,bend,roll=0,wrist=.08,cock=0,twist=0){
  const a=s<0?3:9;
  joint(a,raise,s*inward,s*spread);
  joint(a+1,bend,s*roll,0);
  joint(a+2,wrist,s*twist,s*cock);
}
const nod=(rx,ry=0,rz=0)=>lean([2],rx,ry,rz);
const bow=(rx,ry=0,rz=0)=>lean(torso,rx,ry,rz);

const gestures={
  // Thumbs in the belt, weight on one leg.
  ease(t){
    arm(-1,-.12,.4,0,.93,.72,.2);arm(1,-.12,.4,0,.93,.72,.2);
    bow(.03,0,.018*sin(t*.4));nod(0,.42*sin(t*.31)*sin(t*.13+1));
  },
  // Hands folded in front, like anybody who guards a door.
  folded(t){
    arm(-1,.33,-.02,.5,.62,.5,.1);arm(1,.36,-.02,.5,.66,.5,.1);
    nod(0,.5*sin(t*.23)*sin(t*.11));
  },
  halt(t){arm(1,1.46,.05,.12,.14,.2,1.24);nod(-.03)},
  point(t){arm(1,1.42+.03*sin(t*9),.04,.1,.07,.3,.02);bow(-.05)},
  // One finger, wagged from the elbow.
  scold(t){
    arm(1,.86,.12,.22,1.38+.1*sin(t*8.4),.1,.12,.32*sin(t*8.4));
    arm(-1,-.18,.46,0,1.26,.48,.22);
    bow(-.06,.05*sin(t*2.1));nod(.05*sin(t*4.2),.06*sin(t*2.1));
  },
  // The shoulder microphone.
  radio(t){arm(-1,.5,.26,.22,2.24,.52,.28);nod(-.17,.34,.1)},
  phone(t){arm(1,.82,.34,.1,2.32,.35,.2);arm(-1,.32+.12*sin(t*3.1),.18,0,1.1,.2,.3);nod(-.03,-.08,-.1+.02*sin(t*2.7))},
  look(t){const w=sin(t*1.45);bow(0,.2*w);nod(-.02,.72*w)},
  torch(t){const w=sin(t*1.3);arm(1,.62,.08,.02,.84,.12,-.05);bow(0,.17*w);nod(-.04,.42*w)},
  reach(t){
    arm(-1,1.2+.08*sin(t*13),.12,.2,.46,.1,.2);arm(1,1.24+.08*cos(t*11),.12,.2,.42,.1,.2);bow(-.18);nod(.12);
  },
  hold(t){arm(-1,.74,.05,.2,.82,.2,.1);arm(1,.74,.05,.2,.82,.2,.1);bow(-.05)},
  handlebar(t){bow(-.2);nod(.14,.2*sin(t*.9));arm(-1,1.02,.16,-.05,.5,.1,.1);arm(1,1.02,.16,-.05,.5,.1,.1)},
  // The guard walks on the visitor's left and takes the near elbow.
  leadRight(t){arm(1,.42,.36,-.1,.72,-.2,.1)},
  leadLeft(t){arm(-1,.42,.36,-.1,.72,-.2,.1)},
  // Out of breath, hands on both knees.
  puffed(t){
    const breath=sin(t*4.6);
    bow(-.78-.045*breath);nod(.5+.09*breath);
    arm(-1,1.0,.1,.08,.18,0,.4);arm(1,1.0,.1,.08,.18,0,.4);
  },
  salute(t){arm(1,1.12,1.02,.12,2.2,.42,-.1,0);nod(.02)},
  shrug(t){
    const up=clamp(sin(t*2.6)*1.6);
    arm(-1,.32,.3+.12*up,-.2,1.28+.2*up,-.9,.45);arm(1,.32,.3+.12*up,-.2,1.28+.2*up,-.9,.45);nod(.04,0,.12*up);
  },
  megaphone(t){arm(1,1.12,.2,.36,1.24+.02*sin(t*17),.3,-.1);arm(-1,-.18,.46,0,1.24,.48,.2);bow(.09);nod(.07)},
  dizzy(t){
    bow(.12*sin(t*5.1)-.14,.1*sin(t*3.3),.17*sin(t*4.1));nod(.16*sin(t*6.3),0,.24*sin(t*4.7));
    arm(-1,.3+.4*sin(t*6.1),.75,0,.5);arm(1,.3+.4*cos(t*5.3),.75,0,.5);
  },
  drenched(t){
    bow(-.2);nod(-.1+.05*sin(t*21));
    arm(-1,1.15,.26,.3,1.72+.12*sin(t*12),.35);arm(1,1.05,.26,.3,1.84+.12*cos(t*12),.35);
  },
  sprawl(t){arm(-1,2.4,.5,0,.4);arm(1,1.1,1.1,0,.6);nod(.18*sin(t*3))},
  // Sitting up after a tumble, wondering where the cap went.
  dazed(t){arm(-1,-.5,.35,0,.2,0,.7);arm(1,1.6,.42,.3,2.1,.3,.2);nod(-.1,.2*sin(t*2.3),.12*sin(t*3.1))},
  // The visitor.
  sorry(t){arm(-1,.58,.03,.32,1.48,.25,.42);arm(1,.58,.03,.32,1.48,.25,.42);bow(-.13-.06*clamp(sin(t*3)));nod(-.2-.1*clamp(sin(t*3)))},
  struggle(t){
    bow(-.08+.08*sin(t*17),.34*sin(t*11),.14*sin(t*13));nod(.1*sin(t*19),-.3*sin(t*11));
    arm(-1,.42+.5*sin(t*15),.44,0,1.2+.3*sin(t*21));arm(1,.42+.5*cos(t*14),.44,0,1.2+.3*cos(t*19));
  },
  caught(t){arm(-1,.1,.24,0,.66,.3,.1);arm(1,.1,.24,0,.66,.3,.1);nod(-.16+.02*sin(t*1.4),.12*sin(t*.7))}
};
export const poses=Object.keys(gestures);

// One performer per person. Set `now` to a gesture or null. `then` chains
// whatever pose hook was there before.
export class Gesture{
  constructor(then=null){
    this.now=null;this.layers=[];this.time=0;this.last=null;this.then=then;
    this.act=(matrices,pivot,body,phase)=>{
      this.then?.(matrices,pivot,body,phase);
      this.apply(matrices);
    };
  }
  set(name){
    if(this.now===name)return;
    this.now=name;
    if(!name)return;
    const i=this.layers.findIndex(l=>l.name===name);
    const layer=i>=0?this.layers.splice(i,1)[0]:{name,w:0,age:0};
    layer.age=0;
    this.layers.push(layer);
  }
  update(dt,quick=1){
    this.time+=dt;
    for(let i=this.layers.length-1;i>=0;i--){
      const l=this.layers[i];
      l.age+=dt;
      l.w=clamp(l.w+dt*(l.name===this.now?5.4*quick:-4.6));
      if(!l.w&&l.name!==this.now)this.layers.splice(i,1);
    }
  }
  apply(matrices){
    M=matrices;
    for(const l of this.layers){
      W=l.w*l.w*(3-2*l.w);
      if(W>0)gestures[l.name](l.age+this.time*.0001);
    }
  }
  get active(){return this.layers.length>0}
}

// Fall over, stay down, then sit up. Used only when nothing else in the
// world knows how to tumble. Returns true while the person is on the ground.
const flat=new T.Quaternion(),upright=new T.Quaternion(),axis=new T.Vector3(1,0,0),up=new T.Vector3(0,1,0);
export function topple(puppet,age,length){
  const drop=clamp(age/.42),rise=clamp((length-age)/.7);
  const f=Math.min(drop*drop*(3-2*drop),rise*rise*(3-2*rise));
  const bounce=age>.42&&age<.8?.09*sin((age-.42)/.38*PI):0;
  upright.setFromAxisAngle(up,puppet.heading);
  flat.setFromAxisAngle(axis,(PI*.485-bounce)*f);
  (puppet.orientation??=new T.Quaternion()).copy(upright).multiply(flat);
  puppet.lift=.021*f;puppet.flat=f;
  if(age<length)return true;
  puppet.orientation=null;puppet.lift=0;puppet.flat=0;
  return false;
}

