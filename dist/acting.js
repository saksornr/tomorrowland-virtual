// A partner continues to use the actor's own gait, body proportions,
// recorded dances and two-bone IK. Layer attention and intention on top.
import {T,sin,cos,mix,clamp,PI,sides} from './model.js';

const ease=x=>clamp(x)**2*(3-2*clamp(x));
const bell=x=>Math.exp(-x*x);
const vector=new T.Vector3();
const speaking=r=>r?.active?ease(r.age/.224)*ease(((r.duration??10)-r.age)/.358):0;

// Unvoiced story lines use the subtitle clock. Vowel groups open the jaw,
// punctuation leaves a rest, and the listener nods just after a phrase.
// Compile once per line and reuse the result on all three character rigs.
export class Delivery{
  constructor(text,speaker,duration){
    this.speaker=speaker;
    this.duration=duration;
    this.question=text.endsWith('?');
    this.beats=[];
    let t=0;
    for(const word of text.toLowerCase().match(/[a-z0-9’']+|[.,!?…:—]/g)??[]){
      if(!/\w/.test(word)){
        t+=/[,—:]/.test(word)?.77:1.24;
        continue;
      }
      const sounds=word.match(/[aeiouy]+/g)??[''];
      if(sounds.length>1&&/[^aeioul]e$/.test(word))sounds.pop();
      for(const [i,sound] of sounds.entries()){
        const stress=i===0&&word.length>3;
        const span=stress?1.22:.92;
        this.beats.push({at:t+.5*span,span,stress,round:/[ou]/.test(sound),
          jaw:/[aou]/.test(sound)?.56:.36});
        t+=span;
      }
      t+=.19;
    }
    this.rate=t/(duration-.27);
  }
  sample(left,still){
    const age=this.duration-left;
    const t=(age-.115)*this.rate;
    let open=0,round=0,accent=0;
    if(!still)for(const b of this.beats){
      const d=t-b.at;
      if(d< -2)break;
      if(d>2)continue;
      const amount=bell(2.21*d/b.span);
      open=Math.max(open,amount*b.jaw);
      if(b.round)round=Math.max(round,amount*.69);
      if(b.stress)accent=Math.max(accent,bell(d*1.52));
    }
    const weight=still?0:ease(age/.22)*ease(left/.29);
    this.open=weight*open;
    this.round=weight*round;
    this.accent=weight*accent;
    this.brow=.11+.37*this.accent+(this.question?.46*weight*ease((.84-left)*2):0);
    this.hand=weight*(.62+.31*accent);
    this.nod=still?0:bell((left-.28)*7)-.34*bell((left-.46)*8);
  }
}

export const jobDelivery=world=>world?.byId?.jobs?.active?.talk?.delivery;
export function deliver(actor,cue){
  actor.expression.x=.23+.06*cue.accent;
  actor.expression.y=.035+cue.open;
  actor.articulation?.set(cue.round,cue.brow,.057*cue.accent);
  actor.gaze.x*=.22;
  actor.gaze.y*=.22;
}

export function engage(actor,args,camera,s){
  const {data,k}=actor.source,eye=camera.position;
  const listener=s.listener??eye;
  const dx=data[k]-listener.x,dz=data[k+2]-listener.z;
  const start=Math.atan2(data[k+5],data[k+4]);
  const delta=Math.atan2(dx,dz)-start;
  // The eyes lead the head, and the feet turn last. Keep the sign of
  // a half turn fixed as the camera settles on the opposite shoulder.
  s.turn??=Math.atan2(sin(delta),cos(delta));
  actor.mesh.rotation.y=start+s.turn*s.pivot;
  if(s.touch?.forward){
    actor.mesh.position.x-=sin(actor.mesh.rotation.y)*s.touch.forward;
    actor.mesh.position.z-=cos(actor.mesh.rotation.y)*s.touch.forward;
  }
  const {weight:w,reply:r,dance,pair}=s;
  const sight=Math.atan2(eye.y-data[k+1]-.92*data[k+3],Math.max(.09,Math.hypot(dx,dz)-.01));
  args.tilt=mix(args.tilt,clamp(sight,-.43,.43),w);
  args.look=mix(args.look,clamp((1-s.pivot)*s.turn,-1.12,1.12),w);
  args.notice=mix(args.notice,1,w);
  args.walk*=1-w;
  args.rally*=1-w;
  args.chat=mix(args.chat,.83*speaking(r),w);
  if(!args.street)args.join=1-w;
  args.street=true;
  args.join=mix(args.join,dance,w);
  if(pair){
    args.pair=pair;
    args.partnerBeat=pair.beats;
    args.energy=.87;
    args.clip=pair.clip;
    args.stride=0;
    args.right=args.left=pair.high;
  }
}

function gesture(p,side,amount,lift,cycle,open){
  if(amount<.0001)return;
  const up=.11+.89*lift;
  p.upper.lerp(vector.set(side*(.21+.32*lift),-.913+.96*up,-.432-.364*up).normalize(),amount).normalize();
  p.lower.lerp(vector.set(side*(-.2+.26*sin(cycle)),.237+.713*up,-.88+.55*up).normalize(),amount).normalize();
  p.palm.lerp(vector.set(side*(-.23+.52*cos(cycle)),.29+.634*up,-.78+.633*up).normalize(),amount).normalize();
  p.twist=mix(p.twist,-side*(1.074+.492*up+.19*cos(cycle)),amount);
  p.grip=mix(p.grip,.347-.317*open,amount);
  p.point*=1-amount;
  p.shrug=mix(p.shrug,.13+.335*up,amount);
}

// Waiting by the entrance, Mali rests one hand at the side of her
// skirt. Let the wrist lead as she swaps between that and a loose arm.
// Her feet stay planted while the hip carries the change of weight.
export function waitingPose(actor,args,session){
  const hold=(1-args.join)*(1-args.walk)*(1-(session?.weight??0));
  if(hold<.0001)return;
  const pose=actor.posture;
  const shift=args.still?1:ease(.572+.697*cos(args.time*.877));
  const weight=hold*(.15+.85*shift),p=pose.sides[0];
  pose.hip.z-=.069*weight;
  pose.hip.y+=.071*weight;
  pose.chest.z+=.041*weight;
  pose.chest.y-=.107*weight;
  pose.shift.x-=.022*weight;
  pose.head.z-=.053*weight;
  pose.head.y+=.083*weight;
  p.upper.lerp(vector.set(-.709,-.693,.146),weight).normalize();
  p.lower.lerp(vector.set(.394,-.823,-.413),weight).normalize();
  p.palm.lerp(vector.set(.589,-.714,-.379),weight).normalize();
  p.twist=mix(p.twist,.517,weight);
  p.grip=mix(p.grip,.154,weight);
  actor.expression.x=mix(actor.expression.x,.467,hold*.76);
}

// Relax into one hip. His free hand marks a half-time backbeat. Lose
// the pose as soon as he turns to talk, moves aside or joins a dance.
export function listenPose(actor,args,session){
  const w=(1-args.join)*(1-args.walk)*(1-(session?.weight??0));
  if(w<=.001)return;
  const p=actor.posture,arm=p.sides[1];
  const sway=args.still?.6:sin(.914*args.time);
  const beat=args.still?0:sin(6.04*args.time+.35);
  p.hip.y-=.097*w;
  p.chest.y+=.104*w;
  p.chest.z-=.051*sway*w;
  p.shift.x+=.013*sway*w;
  p.head.x+=.038*beat*w;
  p.head.y-=.035*w;
  arm.upper.lerp(vector.set(.379,-.907,.183).normalize(),w).normalize();
  arm.lower.lerp(vector.set(-.27,-.757,-.588+.13*beat).normalize(),w).normalize();
  arm.palm.lerp(vector.set(-.421,-.806,-.404).normalize(),w).normalize();
  arm.grip=mix(arm.grip,.338-.09*beat,w);
  actor.expression.x=mix(actor.expression.x,.262+.041*sway,w);
}

export function recognize(actor,args,age){
  const weight=ease((age-.16)/.396)*ease((2.54-age)/.72);
  if(!weight)return;
  const pose=actor.posture;
  const side=sin(args.seed*2.847)<0?-1:1;
  const p=pose.sides[side===1?1:0];
  const swing=age*10.71+args.seed;
  const amount=ease((age-.47)/.483)*ease((2.23-age)/.58);
  pose.head.x+=weight*(.036+.073*cos(8.74*age));
  pose.head.z+=side*.086*weight;
  actor.expression.x=mix(actor.expression.x,.84,weight);
  actor.expression.y=mix(actor.expression.y,.153,weight);
  actor.articulation?.set(0,.64*weight,.17*weight);
  pose.clap*=1-weight;
  gesture(p,side,amount,.996,swing,.99);
  p.palm.x+=amount*.32*sin(swing);
  p.palm.normalize();
  actor.point.setComponent(side===1?1:0,p.point);
}

function duet(pose,pair,w){
  const {beats,high,swing,bounce}=pair;
  const step=sin(beats*PI*.5);
  const pump=.5-.5*cos(beats*2*PI);
  pose.shift.x+=w*.016*step*swing;
  pose.shift.y+=w*(.021*pump-.012)*bounce;
  pose.chest.y+=w*(.122*swing*step+.048*sin(beats*PI));
  pose.chest.z+=w*.053*step;
  for(const [i,side] of sides.entries()){
    const p=pose.sides[i];
    const lift=clamp(.19+.812*high+.31*swing*side*step+.201*pump*bounce);
    const cycle=beats*PI*.5+side*1.27;
    gesture(p,side,w*(.56+.329*high),lift,cycle,.8*high+.166);
    p.upper.x+=w*(swing*.24*step+side*.087*bounce*pump);
    p.lower.x+=w*(swing*.41*step+side*.149*bounce*pump);
    p.upper.normalize();p.lower.normalize();
    p.palm.lerp(vector.set(.34*step,1,-.134).normalize(),w*high*.897).normalize();
    p.point=w*high*ease(2*(side*step-.362));
  }
}

export function react(actor,args,s){
  const {weight:w,reply:r,pair,dance}=s;
  const pose=actor.posture,seed=args.seed;
  const t=args.still?0:s.time,age=r?.age??10;
  const key=r?.key??'';
  const open=r?.jaw||0,accent=r?.accent||0;
  const role=actor.source?.featured?.id;
  const first=key.startsWith('hello')||key.startsWith('remember')||['meet','partner','friend','welcome','again','encore','part','later'].includes(key);
  const laugh=['laugh','joke','finish','moves','style','play','join','five','encore','photo','caughtSmile','caughtDance','drumFinish','doubleClap','fourClaps','reminisce','kind','kindred','quick','high','different'].includes(key);
  const jewellery=actor.source?.featured?.id==='mali'&&(key==='crystal'||key==='style'||key==='make');
  const soft=['comfort','sorry','soon','gentle','flower'].includes(key);
  const defensive=key==='boundary',question=['ask','checkIn','musicTalk','noise','invite'].includes(key);
  const spoken=speaking(r);
  const listener=s.attention||0;
  const listening=listener*(.47+.53*cos(t*3.28+seed));
  // A brief smile and double shoulder lift at the punchline. Time it
  // from the end of each take, independent of the voice's pace.
  const after=age-(r?.duration??0);
  const chuckle=['joke','laugh','different'].includes(key)&&!args.still?
    bell(3.06*(after-.12))*(.5+.5*cos(23.6*after)):0;
  const emphasis=ease(age*7)*(1-ease((age-1.48)*.96));
  const attention=(key==='photo'?1:emphasis)*(1-dance);
  const rock=sin(t*1.337+seed*.83);
  const side=sin(seed*2.847)<0?-1:1;
  const rise=bell((age-.232)*4.787)+.477*bell((age-.673)*6.11);
  const dip=bell((age-.429)*6.128)+.449*bell((age-.819)*6.063);
  const breathe=sin(t*1.869+seed*.45);
  const grin=defensive?.046:soft?.229:question?.291:key==='photo'?.77:
    .327+.061*rock+.236*attention+.316*Number(laugh)*emphasis+.291*dance+.466*chuckle;
  const smile=clamp(grin*(1-.41*open));
  actor.expression.x=mix(actor.expression.x,smile,w);
  actor.expression.y=mix(actor.expression.y,clamp(open*.91+.207*chuckle),w);
  actor.expression.z=clamp(actor.expression.z+w*.149*emphasis*Number(laugh));
  const arch=(defensive?-.71:question?.819:soft?.23:first?.518:.343)*attention;
  actor.articulation?.set(w*(r?.round||0),w*(arch+.367*accent-.19*dance+.194*listener),
    w*side*(.19+.571*attention));
  // Brief glances to the music. Hold a listener's gaze between phrases.
  const aside=(1-.7*spoken)*(1-listener)*ease((cos(t*1.79+seed)+.14)*1.39)*ease((sin(t*2.304+seed)-.419)*3);
  const glance=s=>Math.tanh(12*sin(s));
  actor.gaze.x=mix(actor.gaze.x,-.189*args.look+.049*glance(1.93*t+seed)+side*.255*aside,w);
  actor.gaze.y=mix(actor.gaze.y,.035*glance(t*1.633+seed+.64)+.084*args.tilt-.079*aside,w);
  // The eyes lead the turn to the watch or the other band members.
  const watch=key==='watch'&&!args.still?w*(1-dance)*ease((age-.056)*2.14)*ease((2.389-age)*1.7):0;
  const crew=(key==='band'||key==='partnerBand')&&args.street&&!args.still?w*(1-dance)*bell((age-.89)*2.45):0;
  actor.gaze.x+=.159*watch-.198*crew;
  actor.gaze.y-=.287*watch;
  // She glances down at her beadwork for a beat, then reconnects.
  const embroidery=jewellery&&!args.still?w*(1-dance)*bell((age-.733)*2.252):0;
  actor.gaze.y-=.288*embroidery;
  const lean=defensive?.09:question?-.119:key==='five'?-.177:-.042;
  pose.chest.x+=w*((lean+.008*breathe)*attention+.021*accent-.119*listener+.039*chuckle);
  pose.shift.y+=w*.005*chuckle;
  pose.chest.z+=w*side*.036*attention;
  pose.shift.z+=w*.022*lean*attention;
  if(pair)duet(pose,pair,w*dance);
  const rhythm=pair?.claps;
  if(rhythm){
    pose.clap=w*dance;
    pose.open=rhythm.partner;
    pose.high=-.104+.067*sin(pair.beats*PI*.5);
    // He checks the other pair of hands briefly on each downbeat.
    const watchHands=pose.clap*bell(2.84*sin(pair.beats*PI*.25-.44));
    actor.gaze.y-=.235*watchHands;
    actor.expression.x+=.138*pose.clap*(1-pose.open);
    pose.chest.x+=.023*pose.clap*(1-pose.open);
  }
  const bow=(defensive?.026:.069)*(rise-1.212*dip)+.025*accent+.012*breathe-.06*listening+.087*chuckle;
  const shake=defensive?sin(age*12.33)*.149*attention:0;
  pose.head.x=mix(pose.head.x,args.tilt-.949*pose.chest.x+bow+.058*dance*sin(pair?.beats*PI||0),w);
  pose.head.y=mix(pose.head.y,args.look-.881*pose.chest.y-.061*aside*side+shake,w);
  pose.head.z=mix(pose.head.z,-.53*pose.chest.z+side*(.026*rock+(question?.128:.059)*attention+.092*listener),w);
  pose.head.x-=.128*embroidery+.247*watch;
  pose.head.y+=.169*watch-.309*crew;
  pose.head.z+=.053*embroidery;
  if(key==='portrait'&&actor.source?.featured?.id==='toni'){
    const hold=w*(1-dance)*ease(age/.57);
    const raise=args.still?0:hold*ease((age-.52)/.861);
    pose.cameraGrip=hold;
    pose.raiseCamera=raise;
    pose.head.z+=.074*raise;
    pose.head.x-=.097*bell((age-.489)*3.766)*hold;
    actor.gaze.y-=.234*bell((age-.423)*3.035)*hold;
    actor.expression.z+=.173*raise;
  }
  // Pim turns to show the silk flower. Kit tips an ear towards the
  // water when he describes the echo. Release the pose before a duet.
  const show=w*attention*Number(!s.touch);
  if(role==='pim'&&['hello0','detail1','style'].includes(key)){
    pose.head.z+=.126*show;
    pose.head.y+=.171*show;
  }
  if(role==='kit'&&['hello0','more0','tip'].includes(key)){
    pose.head.y-=.248*show;
    pose.head.z-=.088*show;
    actor.gaze.x-=.159*show;
  }
  pose.chest.y+=.121*side*embroidery;
  for(const [i,sign] of sides.entries()){
    const p=pose.sides[i];
    // Shift weight onto the planted foot while pivoting to face us.
    const steps=clamp(Math.abs(s.turn)*1.41,1,4);
    const lift=sin(PI*s.pivot)*Math.max(0,sign*sin(PI*s.pivot*steps));
    p.ankle.y+=.032*lift;
    p.roll-=.082*lift;
    if(s.touch){
      p.ankle.z+=.101*s.touch.step*sign;
      p.ankle.y+=.048*(sign===-1?Math.sin(PI*s.touch.step):s.touch.step);
    }
    const wave=key==='photo'&&sign===side?.78*ease(age*2.59):
      first&&sign===side?ease(age*5.64)*ease((1.55-age)*2.01):0;
    const raise=Math.max(wave,s.hands);
    const tell=spoken*(sign===side?.61:.196)*(.78+.22*rock);
    const gestureWeight=w*(1-dance)*Math.max(raise,tell);
    gesture(p,sign,gestureWeight,raise,age*(raise?9.6:3.24)+seed,.946);
    if(role==='nara'&&sign===1&&['hello0','style','story0','more0','detail0','comfort'].includes(key)){
      const flick=args.still?0:sin(10*t);
      p.upper.lerp(vector.set(.52,-.82,-.23).normalize(),show).normalize();
      p.lower.lerp(vector.set(.38,.7,-.6).normalize(),show).normalize();
      p.palm.lerp(vector.set(.45+.24*flick,.88,-.15).normalize(),show).normalize();
      p.twist=mix(p.twist,.26+.33*flick,show);
    }
    if(watch&&i===0){
      // His watch case is fixed to the forearm. Bring it into the
      // lower part of the shot and roll the wrist towards the lens.
      p.upper.lerp(vector.set(-.423,-.795,-.449),watch).normalize();
      p.lower.lerp(vector.set(.712,.638,-.293),watch).normalize();
      p.palm.lerp(vector.set(.872,.419,-.249),watch).normalize();
      p.grip=mix(p.grip,.616,watch);
      p.twist=mix(p.twist,-.572,watch);
      p.point*=1-watch;
    }
    if(rhythm){
      p.shrug=mix(p.shrug,.156+.073*pose.open,pose.clap);
      p.twist=mix(p.twist,-sign*.182,pose.clap);
      p.grip=mix(p.grip,.024+.11*pose.open,pose.clap);
      p.point*=1-pose.clap;
    }
    if(pose.cameraGrip){
      p.grip=mix(p.grip,sign<0?.804:.533,pose.cameraGrip);
      p.point*=1-pose.cameraGrip;
      p.shrug+=.166*pose.raiseCamera;
    }
    actor.point.setComponent(i,p.point);
  }
}
