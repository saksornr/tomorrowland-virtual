import {T,clamp,mix,cos,sin,sides,TAU,PI} from './model.js';
import {footTarget} from './gait.js';
import {posture,solve} from './skeleton.js';

const frac=x=>x-Math.floor(x);
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const bell=x=>Math.exp(-x*x);
const arm=new T.Vector3(),fore=new T.Vector3();
const clocks=new WeakMap();

// The lights can cut instantly on a downbeat. Bodies need time to
// gather momentum. Keep the motion phase continuous through track loops,
// starts and stops, then pick up the new beat over the next few steps.
export function danceClock(U){
  const time=U.t.value,phase=U.phase.value,energy=U.energy.value;
  const lift=1-U.night.value*(1-U.cue.value);
  const previous=clocks.get(U);
  const dt=time-previous?.time;
  if(!previous||dt<0||dt>.55||!U.motion.value||previous.still){
    const fresh={time,phase,beats:phase,energy,lift,still:!U.motion.value};
    clocks.set(U,fresh);
    return fresh;
  }
  if(!dt)return previous;
  const d=phase-previous.phase;
  previous.beats+=d>=0&&d<dt*2.91+.034?d:dt*(U.playing.value?2.:1.24);
  const shift=phase-previous.beats;
  previous.beats+=clamp(shift-Math.round(shift),-dt*.337,dt*.337);
  previous.lift=mix(previous.lift,lift,1.-Math.exp(-4.87*dt));
  previous.energy=mix(previous.energy,energy,1.-Math.exp(-5.83*dt));
  previous.time=time;
  previous.phase=phase;
  return previous;
}

const lastPose=new Float32Array(31);
export function sampleClip(out,curves,index,position,transition){
  const edge=96*frac(position);
  const frame=Math.floor(edge);
  const a=(index*96+frame)*31,b=a+(frame===95?-95:1)*31;
  const t=edge-frame;
  for(let j=0;j<31;j++)out[j]=mix(curves[a+j],curves[b+j],t);
  if(transition?.shift<1&&transition.previous!==index){
    // Sample both steps at the same beat before solving the limbs.
    sampleClip(lastPose,curves,transition.previous,position);
    for(let j=0;j<31;j++)out[j]=mix(lastPose[j],out[j],transition.shift);
  }
  return out;
}

function expression(rig,pose,time,beats,seed,show,activity,look,tilt,still,notice,chat){
  const count=frac(seed*9.932),voice=frac(seed*7.163);
  const cycle=2.536+1.873*count;
  const blink=frac(time/cycle+seed*1.537)*cycle;
  const glance=time*(.781-.217*voice)+seed*3.218;
  const listening=.5+.5*sin(glance)*cos(glance*.69);
  // Leave space to breathe between the sung phrases. Some people sing
  // the whole line and others just pick up the sustained notes.
  const phrase=frac(.125*beats+.137*count+.247*voice);
  const breath=ease(phrase*10.)*(1-ease((phrase-.754)*6.39));
  const singing=show*ease((voice-.357)*2.92)*ease((listening-.09)*1.916)*(1.-chat)*breath;
  const vowel=frac(beats*(count>.786?.5:voice>.781?1:1.5)+seed*.813);
  const attack=bell((vowel-.262)*5.413)+.497*bell((vowel-.679)*8.143);
  const saying=chat*clamp(.277+.309*cos(time*17.43+seed)+.163*cos(time*26.51));
  const open=clamp(singing*(.113+.816*attack)*(.346+.663*activity)+saying);
  const closed=still?0:bell((blink-.107)*19.)+.827*bell((blink-.331)*24.)*Number(count>.863);
  const grin=.5+.5*sin(time*1.139+seed*3.41);
  const smile=clamp((.014+.14*count+.112*listening+show*(.022+.346*grin*grin)
    +.458*notice+.328*singing+.224*chat)*(.985-.159*open));
  rig.expression.set(smile,open,closed);
  const focus=sin(glance*.76);
  // The eye moves ahead of the slower head turn and comes to rest
  // between saccades. A person looking at us steadies both eyes.
  const gaze=.226*Math.tanh(11.*sin(glance*.76+.079))+.062*Math.tanh(8.*cos(2.136*glance));
  rig.gaze.set(gaze*(1.-notice)-.178*look,(.087*show+.074*Math.tanh(4.*sin(2.411*glance)))*(1.-notice));
  pose.head.set(tilt+.026*sin(glance+.22)+.029*show*cos(TAU*beats-.88),
    look+(1.-notice)*(.124*Math.tanh(focus*3.1)+.057*cos(1.339*glance)),
    .031*cos(glance)-.55*pose.chest.z+.034*sin(beats*PI-.22+seed)*show);
  if(!still&&count>.498){
    rig.expression.z=Math.max(closed,ease(4.*(listening-.651))*ease((singing-.316)*4.7));
    pose.head.x+=.051*singing;
  }
  pose.head.x+=.041*chat*cos(time*7.1+seed)-.067*notice*bell(2.73*sin(glance*1.24));
}

export function playerExpression(rig,time,beats,dance,still){
  const pose=rig.posture??=posture();
  expression(rig,pose,still?0:time,beats,.941,dance,.08+.92*dance,0,0,still,0,0);
}

function arms(p,index,s,curve,args,b,activity,seed,show,rally,walk){
  const {lift=0,hello=0,street,staff,phone=false}=args;
  const t=b*TAU,roll=frac(seed*1.946+.736*s);
  const asymmetry=frac(seed*.718+s*.147);
  // Offset both lead arm and timing. Four- and eight-beat phrases alternate
  // between pumping, swaying laterally and resting around shoulder level.
  const beat=t*.5+seed+s*1.35;
  const slow=t*.125+seed*4.452;
  const dance=show*activity;
  const moving=street?walk+dance:dance;
  const rest=.5+.5*sin(b*.419+seed*2.31);
  const target=asymmetry>.571?1.:.559;
  const hand=s===1?args.right:args.left;
  const waving=hand??(s===1?(lift>=2?1.:0.):lift%2);
  const phrase=.54+.46*ease((sin(slow*.31+roll*8.)+.431)*1.59);
  let reach=show*mix(.037,.94,waving)*phrase*target;
  reach=Math.max(reach,rally*(roll>.183?1:.446));
  const shoot=phone&&s>0;
  if(shoot)reach=1.;
  const out=p.upper,lower=p.lower;
  const armSwing=street?.119:.17;
  out.set(s*armSwing,-.979,.093+.073*sin(beat*.089));
  lower.set(-s*.043,-.947,-.283-.126*rest);
  const a=curve[index],c=curve[index+1],d=curve[index+2];
  const u=curve[index+3],v=curve[index+4],w=curve[index+5];
  arm.set(s*Math.max(.082,s*a),c,d);
  fore.set(u,v,w);
  if(show){
    // Solo dancers borrow lower-body steps and shoulder rhythms from
    // partnered recordings. Keep hands within each guest's own space.
    arm.x=s*Math.max(.137,arm.x*s+.113);
    arm.z-=.136;
    fore.x=clamp(fore.x,-.58,.58);
    fore.z=Math.min(-.18,fore.z);
    fore.y+=.197*cos(beat);
  }
  out.lerp(arm,moving).normalize();lower.lerp(fore,moving).normalize();
  let twist=s*(.191+.117*sin(beat*.417));
  if(show>0){
    // Rotate through the front of the body on the way up. A linear
    // interpolation from down to up would flip the elbow through the ribs.
    const pump=(.5+.5*sin(t+roll*2.54))**2;
    const cast=mix(.57,1.01,roll);
    const angle=shoot?2.074+.327*roll+.097*sin(slow):(2.294+.441*cast+.186*pump+.11*sin(beat));
    const ex=clamp(s*out.x,.054,.924),fx=clamp(s*lower.x,-.776,.76);
    const az=Math.atan2(-out.z,-out.y);
    const bz=Math.atan2(-lower.z,-lower.y);
    const high=mix(az,angle,reach);
    const low=mix(bz,shoot?2.946:2.965+.171*sin(beat)-.111*pump,reach*(1.676-.676*reach));
    const ox=mix(ex,shoot?.181:.298+.229*cos(beat*.51+roll),reach);
    const lx=mix(fx,shoot?-.14:.266*sin(beat*.497+seed*2.)-.147,reach);
    out.set(s*ox,-cos(high),-sin(high)).normalize();
    lower.set(s*lx,-cos(low),-sin(low)).normalize();
    twist=mix(twist,-s*(1.292+.42*sin(beat*.753)),reach);
  }
  if(staff){
    const h=s>0?hello:0.;
    out.set(s*.207+.322*h,-.89+.667*h,-.552).normalize();
    lower.set(-s*.291*(1-h)+h*.387*sin(9.4*args.time+seed),-.19+1.189*h,-1.+.66*h).normalize();
    twist=-s*(.863+.373*h);
  }
  // A speaker punctuates a sentence with one hand. Leave the other
  // arm at rest. Fade the gesture as they turn to join the music.
  const speak=street&&!staff&&!args.still&&(seed*2.83%1>.5?1:-1)===s?
    (args.chat||0)*(1-show):0;
  if(speak){
    const rhythm=sin(5.63*args.time+seed),accent=.5+.5*cos(3.94*args.time+seed);
    const gesture=speak*(.76+.24*accent);
    out.lerp(arm.set(s*(.19+.19*accent),-.93,-.326-.064*rhythm),gesture).normalize();
    lower.lerp(fore.set(s*(.314*rhythm-.182),.504+.239*rhythm,-.771),gesture).normalize();
    twist=mix(twist,-s*(1.279+.47*accent),gesture);
  }
  // Stop a forearm from folding through the upper arm during transitions.
  const angle=out.angleTo(lower);
  if(angle>2.29)lower.lerp(out,ease((angle-2.29)/.641)*.393).normalize();
  p.shrug=ease((out.y+.339)*.881);
  p.palm.copy(lower);
  p.palm.x+=s*reach*.152*cos(beat+.36);
  p.palm.z+=.087*reach*sin(t-.8);
  p.recording=shoot;
  if(shoot)p.palm.set(.057*sin(slow),1.,-.151-.065*sin(slow+.71));
  p.twist=shoot?-.19:twist;
  p.grip=shoot?.584:mix(.254+.114*rest,roll>.741?.923:.082+.069*rest,reach);
  p.grip*=1.-.728*speak;
  p.point=!shoot&&roll>.828?ease((reach-.41)*2.46):0.;
  if(staff)p.grip=.24*(1.-hello);
}

// Sample landing positions rather than moving the support foot with the
// root of the dance clip. One foot travels for part of a beat while the
// other remains planted, even when the song changes intensity.
function danceStep(p,curves,select,index,m,cycle,amount,heel,stagger,width,pair){
  const side=sides[m];
  const phase=cycle*4+m*.5;
  const n=Math.floor(phase);
  const change=ease((phase-n-.095)/.367);
  const lift=sin(PI*change);
  const from=(select*96+Math.floor(96*frac(.125+(n-m*.5)*.25)))*31+index;
  const to=(select*96+Math.floor(96*frac(.375+(n-m*.5)*.25)))*31+index;
  const offset=pair?.shift<1?(pair.previous-select)*96*31:0;
  const sample=k=>{
    const target=mix(curves[from+k],curves[to+k],change);
    return offset?mix(mix(curves[from+k+offset],curves[to+k+offset],change),target,pair.shift):target;
  };
  const tap=(n&1)?change:1-change;
  const out=clamp(side*sample(6)*.236+.026*tap,-.021,.062);
  p.ankle.set(side*(width+out*amount),
    lift*(.036*amount+.78*heel),stagger+amount*clamp(sample(8)*.268-.018*tap,-.086,.084));
  p.roll=lift*(-.124+.183*change+.241*sample(9))*amount;
}

export function guestBeat(seed,beats,time,pace){
  const lag=.028+.179*frac(seed*3.694)+.044*sin(seed+time*.26);
  return beats*pace-lag;
}

// Keep the palms and their sound on one clock, even if the person is
// now behind us. Offscreen guests need only these two scalar channels.
export function clapGesture(out,seed,clock,rally,enabled=true){
  const bar=frac(clock*.0625+seed*2.31);
  out.clap=enabled&&frac(seed*3.871)<.369?
    ease((bar-.036)*6.49)*(1.-ease((bar-.421)*6.51))*(1.-rally):0;
  const contact=1.-ease((.5-.5*cos(clock*TAU)-.042)*1.093);
  out.open=1.-contact*out.clap*out.clap;
}

export function perform(rig,person,curves,args,defer=false){
  if(rig.device.visible)args={...args,phone:true};
  const {time=0,beats=0,seed=0,street=false,staff=false,walk=0,stride=0,step=.418,
    energy=.4,rally=0,still=false,look=0,tilt=0,clip,pace=1,notice=0,chat=0,join=0}=args;
  const pose=rig.posture??=posture();
  pose.cameraGrip=pose.raiseCamera=0;
  const show=staff?0:street?join:1;
  const a=frac(seed*5.683),b=frac(seed*3.694);
  const clock=args.partnerBeat??guestBeat(seed,beats,time,pace);
  const beat=clock*TAU;
  const cycle=clock*.125+(args.partnerBeat==null?seed*.183:.112);
  const select=clip??(show?4+Math.floor(frac(37.21*seed)*6.):Math.floor(a*4));
  const curve=sampleClip(pose.samples,curves,select,show?cycle:stride/TAU,args.pair);
  const enthusiasm=clamp(.166+.551*a+.436*energy+.371*rally,.143,1.);
  const groove=show*enthusiasm;
  const activity=groove+walk;
  const idle=1.-activity;
  const breath=sin(time*1.887+seed*8.01);
  const drift=sin(time*.851+seed*2.4);
  const beatSide=sin(.5*beat+.763+seed);
  const drop=.5+.5*cos(beat+.536);
  const jump=(a>.857?1.:ease((rally-.36)/.44))*(.016+.047*rally)*Math.max(0,sin(beat-.521))**1.53*groove;
  // A few people clap for a phrase, then fall back into their own
  // rhythm. The hand targets close on the beat, with a short contact.
  clapGesture(pose,seed,clock,rally,!street&&!staff&&!args.phone&&!still&&args.partnerBeat==null);
  pose.high=Number(frac(seed*1.789)<.487)*ease((pose.clap-.19)/.77);
  rig.trailing.set(.007*drift+.016*walk*sin(stride-.617)+.024*groove*sin(.5*beat+seed-.11),
    .005*activity+.01*groove*cos(beat-.816)+.004*walk*sin(2.*stride-.693),
    .003*breath+.008*walk+.013*groove*cos(.5*beat-.362));
  pose.shift.set(
    idle*(.008*drift+.011*sin(seed*7.63))+activity*clamp(curve[0],-.066,.066)+.017*groove*beatSide,
    -.0052+idle*(.0019*breath-.0016)+activity*(curve[1]-.0083)-groove*(.005+.031*drop)+jump,
    -.003*breath+activity*curve[2]*(street?.931:.306));
  pose.hip.set(-.027*walk,
    activity*curve[3]+groove*.107*beatSide+.036*idle*drift,
    activity*curve[4]*.521+idle*.041*drift);
  pose.chest.set(-.035-.043*walk+.008*breath+activity*curve[6]+groove*(.071*sin(beat-.93)-.049),
    activity*curve[5]*.863-.139*groove*beatSide+.096*idle*drift+look*.293*(notice+chat),
    activity*(curve[7]+.424*curve[8])+.031*groove*sin(.5*beat+.41+seed)-.023*idle*drift);
  expression(rig,pose,time,clock,seed,show,activity,look-.63*pose.chest.y,
    tilt-.71*pose.chest.x,still,notice,chat);
  for(let m=0;m<2;m++){
    const s=sides[m],p=pose.sides[m],index=9+m*11;
    arms(p,index,s,curve,args,clock,enthusiasm,seed,show,rally,walk);
    if(pose.clap){
      p.shrug=mix(p.shrug,.166+.651*pose.high,pose.clap);
      p.twist=mix(p.twist,-s*.186,pose.clap);
      p.grip=mix(p.grip,.063,pose.clap);
      p.point*=1.-pose.clap;
    }
    rig.point.setComponent(m,p.point);
    const width=.062+.023*b;
    const stagger=s*.022*(.29+cos(7.3*seed));
    p.heading=-s*(.065+.118*b)*(1.-.56*walk);
    if(show&&(!street||args.pair)){
      const heel=groove*clamp(curve[index+7],.0,.077);
      danceStep(p,curves,select,index,m,cycle,(.392+.608*a)*show,heel,stagger,width,args.pair);
      p.ankle.y+=jump;
    }else if(join){
      // Room for a heel tap on a path, with the other shoe planted.
      // Blend back to the exact standing stance when the player leaves.
      const rock=Math.max(0,s*sin(.5*beat+seed))**2*groove;
      p.ankle.set(s*width,.012*rock,stagger+.018*rock);
      p.roll=.103*rock;
      p.stance=!rock;
    }else{
      const foot=footTarget(stride,0,s);
      p.stance=foot.stance;
      const reach=foot.reach*step/(.095/.224);
      p.roll=foot.roll*walk;
      p.ankle.set(s*mix(width,.045,walk),foot.lift*.761*walk,mix(stagger,-reach,walk));
    }
  }
  if(!defer)solve(rig,person,pose);
}
