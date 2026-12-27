// Poses, their timing, and the controller that plays them on a person.
// Everything is written for a fighter who faces -z with the left foot in
// front. mirror() turns that into a southpaw.
import {T,TAU,PI,clamp,mix,sin,cos} from './model.js';
import {stature} from './gait.js';
import {Pose,pose,blend,mirror,turn,channel as C,channels,bones} from './brawl-rig.js';

const smooth=u=>u*u*(3-2*u);
const eases={
  io:smooth,
  out:u=>1-(1-u)**3,
  // A blow accelerates all the way into the target.
  hit:u=>u*u*(.35+.65*u),
  line:u=>u
};
const angle=a=>Math.atan2(sin(a),cos(a));

// --- Poses -------------------------------------------------------------
const stand=pose(null,{lx:-.15,ly:.43,lz:-.03,rx:.15,ry:.43,rz:-.03,le:.3,re:.3,hy:-.008,
  ax:-.012,az:-.02,bx:.012,bz:.02,aw:.12,bw:-.12,plant:1,look:.6,grip:.35});
const guard=pose(null,{hy:-.04,hw:-.32,cw:-.2,cp:-.11,lx:-.072,ly:.825,lz:-.225,lt:.35,
  rx:.052,ry:.815,rz:-.142,rt:.35,le:.14,re:.12,ax:-.025,az:-.125,aw:-.12,bx:.035,bz:.13,bw:-.52,bp:-.22,by:.014,
  plant:1,look:1,grip:1});
const block=pose(guard,{hy:-.066,cp:-.24,cw:-.06,hw:-.22,lx:-.046,ly:.905,lz:-.152,rx:.046,ry:.9,rz:-.146,
  lt:.9,rt:.9,le:.05,re:.05,np:-.16});
const g=changes=>pose(guard,changes);
const s=changes=>pose(stand,changes);

const jabWind=g({hw:-.24,cw:-.02,lx:-.09,ly:.81,lz:-.165,hz:.012,cp:-.07});
const jabHit=g({hw:-.42,cw:-.52,lx:.004,ly:.838,lz:-.475,lf:1,le:.34,lt:1.35,hz:-.055,hy:-.052,cp:-.13,rx:.058,ry:.845,rz:-.12});
const crossWind=g({hw:-.5,cw:-.32,rx:.085,ry:.79,rz:-.085,re:.26,hz:.014,lx:-.06,ly:.84,lz:-.2});
const crossHit=g({hw:.2,cw:.5,rx:-.004,ry:.84,rz:-.5,rf:1,re:.42,rt:1.35,hz:-.075,hy:-.058,cp:-.17,
  lx:-.045,ly:.84,lz:-.135,bw:.42,bp:-.62,by:.045});
const hookWind=g({hw:.06,cw:.24,cr:.05,lx:-.205,ly:.8,lz:-.105,le:.72,hy:-.066,rx:.05,ry:.85,rz:-.12});
const hookPass=g({hw:-.3,cw:-.32,lx:-.15,ly:.842,lz:-.345,lf:1,le:1,lt:.4,hy:-.058,rx:.055,ry:.86,rz:-.115,ap:-.2,ay:.014});
const hookHit=g({hw:-.56,cw:-.62,cr:-.04,lx:.012,ly:.842,lz:-.385,lf:1,le:1.02,lt:.5,hz:-.045,hy:-.056,
  rx:.055,ry:.86,rz:-.115,aw:-.55,ap:-.42,ay:.03});
const hookOver=g({hw:-.66,cw:-.8,lx:.12,ly:.83,lz:-.29,lf:1,le:.95,lt:.5,hy:-.06,rx:.055,ry:.85,rz:-.12,aw:-.6,ap:-.4,ay:.028});
const upperWind=g({hy:-.125,hw:-.52,cw:-.2,cp:-.26,cr:-.17,rx:.13,ry:.585,rz:-.115,re:.12,rt:-.3,lx:-.07,ly:.84,lz:-.19});
const upperPass=g({hy:-.075,hw:-.12,cw:.1,cp:-.18,rx:.045,ry:.71,rz:-.32,rf:1,re:.06,rt:-1.3,lx:-.06,ly:.8,lz:-.15,bp:-.4,by:.03});
const upperHit=g({hy:.004,hw:.2,cw:.3,cp:.1,cr:.06,rx:-.004,ry:.965,rz:-.35,rf:1,re:.05,rt:-1.6,lx:-.075,ly:.74,lz:-.12,
  bw:.4,bp:-.72,by:.055,hz:-.05,np:.1});
const upperOver=g({hy:.012,hw:.26,cw:.36,cp:.15,rx:-.02,ry:1.09,rz:-.23,rf:1,re:.05,rt:-1.7,lx:-.09,ly:.7,lz:-.1,
  bw:.4,bp:-.72,by:.055,hz:-.04,np:.16});
const load=g({hw:-.72,cw:-.62,cp:-.03,cr:-.1,hy:-.075,hz:.045,rx:.215,ry:.86,rz:.05,re:.75,rt:.7,
  lx:-.11,ly:.8,lz:-.27,le:.1,bw:-.75});
const loadFull=g({hw:-.86,cw:-.76,cp:.02,cr:-.15,hy:-.095,hz:.06,rx:.23,ry:.9,rz:.1,re:.85,rt:.7,
  lx:-.14,ly:.79,lz:-.3,le:.1,bw:-.8});
const hayPass=g({hw:-.16,cw:.02,cp:-.1,rx:.2,ry:.94,rz:-.24,rf:1,re:.95,rt:.8,lx:-.15,ly:.7,lz:-.1,hy:-.06,bw:.1,bp:-.5,by:.04});
const hayHit=g({hw:.3,cw:.6,cp:-.2,cr:.08,rx:.0,ry:.838,rz:-.49,rf:1,re:.86,rt:1.1,lx:-.17,ly:.64,lz:-.02,hy:-.066,hz:-.085,
  bw:.5,bp:-.75,by:.058});
const hayOver=g({hw:.62,cw:.92,cp:-.36,cr:.12,rx:-.2,ry:.7,rz:-.33,rf:1,re:.7,rt:1.1,lx:-.2,ly:.6,lz:.04,hy:-.105,hz:-.07,
  bw:.6,bp:-.85,by:.06});
const ram=g({hy:-.05,hp:-.3,hw:.3,cp:-.42,cw:.5,cr:-.12,rx:.045,ry:.665,rz:-.155,re:.35,lx:-.13,ly:.6,lz:-.06,le:.4,plant:1});

const dodgeLeft=g({hx:-.075,hy:-.105,hr:.18,cr:.3,cp:-.24,nr:-.18,lx:-.055,ly:.86,lz:-.17,rx:.05,ry:.86,rz:-.14});
const dodgeBack=g({hz:.06,hy:-.05,cp:.24,hp:.08,np:-.12,lx:-.08,ly:.84,lz:-.2,rx:.07,ry:.83,rz:-.14});
const dodgeFore=g({hy:-.15,hp:-.24,cp:-.42,cr:.18,lx:-.055,ly:.86,lz:-.16,rx:.05,ry:.87,rz:-.15});

// Reactions. Sides are for a blow that lands on the person's left.
const reelBack=s({hz:.05,hy:-.05,hp:.1,cp:.34,np:.42,nr:.1,look:0,lx:-.26,ly:.64,lz:-.16,rx:.24,ry:.68,rz:-.19,le:.6,re:.6,grip:.2,ap:.2,az:-.1,bz:.1});
const reelTurn=s({hx:.03,hy:-.05,hw:-.3,cw:-.55,cr:-.24,cp:.05,nw:-.6,nr:-.35,np:.1,look:0,lx:-.14,ly:.74,lz:-.2,rx:.26,ry:.62,rz:-.02,le:.4,re:.7,grip:.3,az:-.09,bz:.09});
const reelUp=s({hz:.05,hy:-.02,hp:.14,cp:.5,np:.62,look:0,lx:-.24,ly:.56,lz:-.02,rx:.24,ry:.56,rz:-.02,le:.6,re:.6,grip:.15,ap:.1,bp:-.4,by:.03,az:-.07,bz:.1});
const fold=s({hz:.06,hy:-.1,hp:-.28,cp:-.62,np:.18,look:0,lx:-.03,ly:.545,lz:-.13,rx:.045,ry:.565,rz:-.13,le:.5,re:.5,grip:.6,az:-.08,bz:.08});
const thrown=g({hw:-.2,cw:0,cp:.2,np:.1,lx:-.3,ly:.83,lz:-.06,rx:.3,ry:.85,rz:-.04,le:.7,re:.7,grip:.4,hz:.03});
const cover=s({hy:-.07,cp:-.3,np:-.3,look:.2,lx:-.035,ly:.92,lz:-.15,rx:.04,ry:.945,rz:-.12,le:.45,re:.45,cw:.25,grip:.3,az:-.06,bz:.06});

// On the ground. `plant` is 0: feet follow the pose.
const supine=pose(null,{hy:-.432,hz:.1,hp:PI/2,cp:.02,np:-.08,lx:-.29,ly:.62,lz:.055,rx:.27,ry:.5,rz:.055,le:.9,re:.9,
  ax:-.045,ay:-.012,az:-.35,ap:1.25,aw:.3,bx:.05,by:-.012,bz:-.335,bp:1.2,bw:-.35,grip:.3});
const sitUp=pose(null,{hy:-.415,hz:.1,hp:.34,cp:-.2,np:-.12,lx:-.17,ly:.052,lz:.25,lf:1,rx:.17,ry:.052,rz:.25,rf:1,le:.35,re:.35,lb:1.1,rb:1.1,
  ax:-.05,az:-.27,ap:.16,aw:.2,bx:.05,bz:-.27,bp:.16,bw:-.2,grip:.12,look:.4});
const slump=pose(sitUp,{hp:.1,cp:-.42,np:-.2,lx:-.12,ly:.27,lz:-.12,lb:.3,le:.5,rx:.1,ry:.2,rz:-.06,rb:.3,re:.5,look:0,
  az:-.3,bz:-.31,aw:.35,bw:-.35,ax:-.08,bx:.08,grip:.3});
const headHold=pose(slump,{cp:-.3,np:-.16,rx:.065,ry:.925,rz:-.045,rf:0,re:.55,rt:.3,rb:0});
const waveA=pose(slump,{cp:-.16,np:.1,rx:.22,ry:1.02,rz:-.04,rf:0,re:.5,rt:1.2,rb:0,grip:.05,cr:.08,look:.4});
const waveB=pose(waveA,{rx:.1,ry:1.06,cr:-.02});
const squat=pose(null,{hy:-.3,hz:.045,hp:-.42,cp:-.42,np:.2,lx:-.12,ly:.11,lz:-.22,lf:1,rx:.12,ry:.27,rz:-.2,rf:1,le:.45,re:.45,lb:.5,
  ax:-.03,az:-.06,ap:-.12,ay:.012,aw:.25,bx:.03,bz:.02,bp:-.35,by:.03,bw:-.25,look:.5,grip:.25});
const stoop=pose(stand,{hy:-.13,hz:.03,hp:-.3,cp:-.34,np:.2,lx:-.085,ly:.33,lz:-.17,lf:1,rx:.1,ry:.35,rz:-.15,rf:1,le:.4,re:.4,plant:.5});
const prone=pose(null,{hy:-.44,hz:-.02,hp:-PI/2+.02,cp:.03,np:.12,nw:.75,lx:-.23,ly:.055,lz:-.32,lf:1,rx:.24,ry:.055,rz:-.21,rf:1,le:.9,re:.9,lt:1.2,rt:1.2,
  ax:-.03,ay:.01,az:.42,ap:-2.5,aw:.15,bx:.03,by:.01,bz:.43,bp:-2.5,bw:-.15,grip:.2});
const push=pose(prone,{hy:-.34,hz:.03,hp:-1.22,cp:.12,np:.3,nw:0,lx:-.16,rx:.16,lz:-.25,rz:-.24,le:.55,re:.55,lb:1.1,rb:1.1,lt:.6,rt:.6});
const allFours=pose(null,{hy:-.232,hz:.075,hp:-1.12,cp:.1,np:.35,lx:-.14,ly:.052,lz:-.24,lf:1,rx:.14,ry:.052,rz:-.24,rf:1,le:.3,re:.3,lb:1.2,rb:1.2,lt:.4,rt:.4,
  ax:-.02,ay:-.004,az:.3,ap:-2.2,bx:.02,by:-.004,bz:.3,bp:-2.2,grip:.12});
const kneel=pose(null,{hy:-.215,hz:.05,hp:-.32,cp:-.3,np:.15,lx:-.075,ly:.315,lz:-.2,lf:1,rx:.11,ry:.23,rz:-.06,rf:1,le:.4,re:.3,
  ax:-.01,az:-.15,aw:.1,bx:.02,by:.018,bz:.26,bp:-1.1,look:.5,grip:.3});

// Emotes.
const beckonA=g({lx:-.09,ly:.76,lz:-.36,lf:.6,lt:-1.6,le:.1,grip:.1,hy:-.03,np:.08});
const beckonB=g({lx:-.09,ly:.83,lz:-.29,lf:.6,lt:-1.6,lb:.9,le:.1,grip:.6,hy:-.03,np:.08});
const wideA=s({cp:.1,np:.06,lx:-.34,ly:.66,lz:-.12,rx:.34,ry:.66,rz:-.12,lt:-1.2,rt:-1.2,le:.35,re:.35,grip:.1,az:-.05,bz:.06});
const wideB=s({cp:.16,np:.02,lx:-.31,ly:.78,lz:-.14,rx:.31,ry:.78,rz:-.14,lt:-1.2,rt:-1.2,le:.35,re:.35,grip:.1,hy:.0,az:-.05,bz:.06});
const shakeA=s({cp:-.12,np:-.05,rx:.155,ry:1.03,rz:-.15,re:.55,rt:.2,grip:1,lx:-.13,ly:.5,lz:-.03,az:-.06,bz:.05,cw:.15});
const shakeB=s({cp:-.18,np:-.08,rx:.12,ry:.965,rz:-.225,re:.5,rt:.2,grip:1,lx:-.13,ly:.5,lz:-.03,az:-.06,bz:.05,cw:.2});
const laughA=s({cp:-.38,hp:-.12,hy:-.035,np:.05,lx:-.02,ly:.56,lz:-.13,rx:.05,ry:.59,rz:-.13,le:.6,re:.6,look:.3,grip:.4});
const laughB=s({cp:.2,hp:.05,hy:-.015,np:.32,lx:-.03,ly:.57,lz:-.125,rx:.05,ry:.59,rz:-.125,le:.6,re:.6,look:.2,grip:.4});
const rubA=s({cp:-.1,nr:.12,nw:.1,lx:-.055,ly:.885,lz:-.09,le:.55,lt:.3,grip:.2,look:.5});
const rubB=s({cp:-.12,nr:.16,nw:.14,lx:-.06,ly:.9,lz:-.072,le:.6,lt:.3,grip:.3,look:.5});
const pantA=s({hy:-.075,hp:-.36,cp:-.42,np:.2,lx:-.09,ly:.35,lz:-.19,lf:1,rx:.1,ry:.35,rz:-.17,rf:1,le:.55,re:.55,lt:.6,rt:.6,look:.5,az:-.05,bz:.03,grip:.35});
const pantB=pose(pantA,{hy:-.066,cp:-.33,np:.24});
const cheerA=s({cp:.1,np:.12,lx:-.17,ly:1.13,lz:-.05,rx:.17,ry:1.13,rz:-.05,le:.6,re:.6,grip:1,look:.3,hy:0});
const cheerB=s({cp:.02,np:.06,lx:-.2,ly:.98,lz:-.09,rx:.2,ry:.98,rz:-.09,le:.7,re:.7,grip:1,look:.3,hy:-.04});
const panicA=s({cp:-.06,np:.1,lx:-.19,ly:1.08,lz:-.1,rx:.24,ry:.98,rz:-.13,le:.7,re:.7,grip:.05,cr:.1,look:.2});
const panicB=s({cp:-.06,np:.1,lx:-.24,ly:.98,lz:-.13,rx:.19,ry:1.08,rz:-.1,le:.7,re:.7,grip:.05,cr:-.1,look:.2});
const reel=s({hy:-.07,cp:-.24,np:-.16,look:0,lx:-.17,ly:.45,lz:-.1,rx:.17,ry:.45,rz:-.1,le:.4,re:.4,az:-.03,bz:.03,ax:-.05,bx:.05,grip:.2});
const salute=g({hy:-.012,hw:-.1,cw:0,cp:0,rx:.03,ry:.86,rz:-.31,rf:.5,re:.3,rt:1.2,lx:-.12,ly:.5,lz:-.06});

// --- Moves -------------------------------------------------------------
// Times are seconds. The blow lands at `hit`. A press before `chain` is
// remembered and the next blow starts there. Range is measured between the
// two people in world units.
const move=(name,hand,times,keys,stats)=>({name,hand,...times,keys,...stats});
export const moves={
  jab:move('jab',0,{hit:.1,chain:.19,end:.36},[
    [.045,jabWind,'out'],[.1,jabHit,'hit'],[.135,jabHit,'line'],[.36,null,'io']],
  {damage:7,reach:.158,push:.2,stun:.26,stop:.045,shake:.22,spot:'head',tire:5}),
  cross:move('cross',1,{hit:.125,chain:.235,end:.44},[
    [.055,crossWind,'out'],[.125,crossHit,'hit'],[.17,crossHit,'line'],[.44,null,'io']],
  {damage:11,reach:.166,push:.32,stun:.32,stop:.06,shake:.32,spot:'head',tire:8}),
  hook:move('hook',0,{hit:.165,chain:.29,end:.5},[
    [.075,hookWind,'out'],[.125,hookPass,'hit'],[.165,hookHit,'line'],[.215,hookOver,'out'],[.5,null,'io']],
  {damage:14,reach:.152,push:.4,stun:.42,stop:.075,shake:.42,spot:'side',tire:11}),
  uppercut:move('uppercut',1,{hit:.205,chain:.42,end:.66},[
    [.11,upperWind,'out'],[.16,upperPass,'hit'],[.205,upperHit,'line'],[.27,upperOver,'out'],[.36,upperOver,'line'],[.66,null,'io']],
  {damage:20,reach:.146,push:.46,stun:.62,stop:.1,shake:.6,spot:'chin',tire:16,launch:.4}),
  // Released from the charging pose.
  haymaker:move('haymaker',1,{hit:.13,chain:.42,end:.74},[
    [.08,hayPass,'hit'],[.13,hayHit,'line'],[.21,hayOver,'out'],[.34,hayOver,'line'],[.74,null,'io']],
  {damage:18,reach:.18,push:.62,stun:.7,stop:.12,shake:.7,spot:'side',tire:20,smash:true,launch:.36}),
  ram:move('ram',1,{hit:.09,chain:.5,end:.66},[
    [.09,ram,'out'],[.36,ram,'line'],[.66,null,'io']],
  {damage:15,reach:.142,push:.85,stun:.6,stop:.09,shake:.6,spot:'body',tire:18,smash:true,launch:.42,sweep:.24}),
  gut:move('gut',1,{hit:.15,chain:.27,end:.47},[
    [.07,upperWind,'out'],[.15,g({hw:.1,cw:.34,hy:-.115,cp:-.24,rx:.0,ry:.64,rz:-.45,rf:1,re:.2,rt:.7,lx:-.06,ly:.84,lz:-.15,bw:.3,bp:-.5,by:.04,hz:-.06}),'hit'],[.2,null,'line'],[.47,null,'io']],
  {damage:12,reach:.156,push:.24,stun:.46,stop:.065,shake:.34,spot:'body',tire:10})
};
moves.gut.keys[2][1]=moves.gut.keys[1][1];
export const combo=['jab','cross','hook','uppercut'];
// Seconds of holding for a full haymaker, and when the arm gives out.
export const fullCharge=.85,longestCharge=1.9;

const clip=(keys,extra={})=>({keys,end:keys.at(-1)[0],...extra});
export const clips={
  headBack:clip([[.055,reelBack,'out'],[.16,reelBack,'line'],[.44,null,'io']]),
  headTurn:clip([[.06,reelTurn,'out'],[.17,reelTurn,'line'],[.48,null,'io']]),
  headUp:clip([[.07,reelUp,'out'],[.26,reelUp,'line'],[.62,null,'io']]),
  fold:clip([[.07,fold,'out'],[.28,fold,'line'],[.56,null,'io']]),
  broken:clip([[.07,thrown,'out'],[.42,thrown,'line'],[.7,null,'io']]),
  cover:clip([[.12,cover,'out'],[.62,cover,'line'],[.95,null,'io']]),
  dodgeLeft:clip([[.07,dodgeLeft,'out'],[.2,dodgeLeft,'line'],[.36,null,'io']]),
  dodgeRight:clip([[.07,mirror(dodgeLeft),'out'],[.2,mirror(dodgeLeft),'line'],[.36,null,'io']]),
  dodgeBack:clip([[.07,dodgeBack,'out'],[.2,dodgeBack,'line'],[.38,null,'io']]),
  dodgeFore:clip([[.08,dodgeFore,'out'],[.2,dodgeFore,'line'],[.38,null,'io']]),
  load:clip([[.2,load,'out'],[.85,loadFull,'io'],[9,loadFull,'line']]),
  beckon:clip([[.22,beckonA,'io'],[.38,beckonB,'io'],[.56,beckonA,'io'],[.72,beckonB,'io'],[.9,beckonA,'io'],[1.2,null,'io']]),
  wide:clip([[.25,wideA,'io'],[.5,wideB,'io'],[.8,wideA,'io'],[1.05,wideB,'io'],[1.45,null,'io']]),
  shake:clip([[.24,shakeA,'io'],[.4,shakeB,'io'],[.56,shakeA,'io'],[.72,shakeB,'io'],[.88,shakeA,'io'],[1.04,shakeB,'io'],[1.2,shakeA,'io'],[1.6,null,'io']]),
  laugh:clip([[.25,laughA,'io'],[.45,laughB,'io'],[.7,laughA,'io'],[.88,laughB,'io'],[1.12,laughA,'io'],[1.3,laughB,'io'],[1.55,laughA,'io'],[2,null,'io']]),
  rub:clip([[.28,rubA,'io'],[.45,rubB,'io'],[.62,rubA,'io'],[.8,rubB,'io'],[1,rubA,'io'],[1.35,null,'io']]),
  pant:clip([[.35,pantA,'io'],[.8,pantB,'io'],[1.25,pantA,'io'],[1.7,pantB,'io'],[2.15,pantA,'io'],[2.55,null,'io']]),
  cheer:clip([[.22,cheerB,'io'],[.42,cheerA,'out'],[.66,cheerB,'io'],[.86,cheerA,'out'],[1.1,cheerB,'io'],[1.3,cheerA,'out'],[1.9,cheerA,'line'],[2.3,null,'io']]),
  salute:clip([[.25,salute,'io'],[.6,salute,'line'],[.9,null,'io']]),
  panic:clip([[.16,panicA,'io'],[.32,panicB,'io'],[.48,panicA,'io']],{loop:.16,upper:true}),
  reel:clip([[.25,reel,'io'],[60,reel,'line']],{wobble:1}),
  // Straight from a fall, or starting in the seat of the trousers.
  sit:clip([[.55,sitUp,'io'],[1.05,slump,'io'],[1.6,headHold,'io'],[60,headHold,'line']],{wobble:1,ground:true}),
  wave:clip([[.3,waveA,'io'],[.5,waveB,'io'],[.7,waveA,'io'],[.9,waveB,'io'],[1.1,waveA,'io'],[1.3,waveB,'io'],[1.55,slump,'io']],{wobble:.5,ground:true}),
  riseBack:clip([[.02,supine,'line'],[.42,sitUp,'io'],[.82,squat,'io'],[1.1,stoop,'io'],[1.42,null,'io']],{ground:true}),
  riseSit:clip([[.3,sitUp,'io'],[.7,squat,'io'],[.98,stoop,'io'],[1.3,null,'io']],{ground:true}),
  riseFront:clip([[.02,prone,'line'],[.3,push,'io'],[.58,allFours,'io'],[.92,kneel,'io'],[1.18,stoop,'io'],[1.48,null,'io']],{ground:true}),
  // Kick up to the feet, for the visitor and for good fighters.
  quickBack:clip([[.02,supine,'line'],[.24,sitUp,'io'],[.48,squat,'io'],[.8,null,'io']],{ground:true}),
  quickFront:clip([[.02,prone,'line'],[.2,push,'io'],[.5,kneel,'io'],[.82,null,'io']],{ground:true})
};
// The same reaction from the other side.
const flip=c=>({...c,keys:c.keys.map(([t,p,e])=>[t,p&&mirror(p),e])});
clips.headTurnRight=flip(clips.headTurn);
// Render-only offsets. The original contact poses also seed falls and
// must produce the same trajectories whether or not a frame was drawn.
const recoil={
  headBack:pose(null,{cw:.23,cr:-.12,lx:.14,ly:.15,lz:-.01,rx:-.06,ry:-.13,rz:.07,le:-.38,re:-.29}),
  headTurn:pose(null,{rx:-.07,ry:-.07,rz:-.04,le:-.16,re:-.39}),
  headUp:pose(null,{lx:.07,ly:-.06,lz:-.04,rx:-.13,ry:.17,rz:-.17,le:-.26,re:-.41}),
  broken:pose(null,{cw:-.31,cr:.16,lx:.12,ly:-.22,lz:-.09,rx:-.18,ry:-.01,rz:-.1,le:-.36,re:-.41}),
  reel:pose(null,{lx:.095,ly:.09,lz:-.07,rx:-.014,ry:-.02,rz:.03,le:-.16,re:-.25})
};
recoil.headTurnRight=mirror(recoil.headTurn);
const reaction=new Float32Array(channels);
export const lying={back:supine,front:prone};
export const library={stand,guard,block,...Object.fromEntries(Object.entries(moves).flatMap(([n,m])=>m.keys.map((k,i)=>[n+i,k[1]]))),
  ...Object.fromEntries(Object.entries(clips).flatMap(([n,m])=>m.keys.map((k,i)=>[n+i,k[1]])))};

// --- Player of poses -----------------------------------------------------
const spring=(state,k,damping,dt)=>{
  state.v+=(-k*state.x-damping*state.v)*dt;
  state.x+=state.v*dt;
};
const scratch=Array.from({length:bones},()=>new T.Matrix4());

// Drives one person. `body` is the journey or a puppet. update() runs with
// the simulation, act() with the picture.
export class Stance{
  constructor(body){
    this.body=body;
    this.time=0;
    this.guard=this.block=0;
    this.wantGuard=this.wantBlock=0;
    this.weight=this.lower=0;
    this.track=null;this.t=0;this.rate=1;this.slow=1;
    this.southpaw=false;
    this.tired=0;
    this.wobble=0;
    this.anchor=null;
    this.ragdoll=null;
    this.mix=1;
    this.core=Float32Array.from(guard);
    this.from=new Float32Array(channels);
    this.base=new Float32Array(channels);
    this.out=new Float32Array(channels);
    this.flipped=new Float32Array(channels);
    // Head and chest carry on after a blow and swing back.
    this.jolt=Object.fromEntries(['np','nw','nr','cp','cw','cr','hy'].map(n=>[n,{x:0,v:0}]));
    this.feet=[0,1].map(()=>({x:0,y:0,z:0,yaw:0,pitch:0}));
    this.plants=[0,1].map(()=>({x:0,z:0,yaw:0,step:1,fx:0,fz:0,fyaw:0,length:.2}));
    this.placed=false;
    this.vx=this.vz=0;
    this.pose=new Pose();this.mixed=new Pose();this.snapshot=new Pose();
    this.armed=false;
  }
  get scale(){return this.body.look?.height??stature}
  get yaw(){return this.body.first?this.body.yaw:this.body.heading}
  get playing(){return this.track?.name}
  // Start a move or a clip from the pose of this moment.
  play(track,{rate=1,slow=1}={}){
    const item=typeof track==='string'?clips[track]??moves[track]:track;
    if(!item)throw Error('Unknown clip '+track);
    item.name??=track;
    this.from.set(this.core);
    this.track=item;this.t=0;this.rate=rate;this.slow=slow;
    this.done=false;
  }
  stop(blendOut=.22){
    if(!this.track)return;
    this.play({name:'settle',keys:[[blendOut,null,'io']],end:blendOut});
  }
  // A blow or a jerk. Values are rotations per second about each axis.
  kick(name,speed){this.jolt[name].v+=speed}
  // Seconds of the strike animation at simulated time t. The wind-up of a
  // telegraphed blow is stretched, the blow itself is not.
  local(t=this.t){
    const {track,slow}=this;
    if(slow===1||!track?.hit)return t;
    // Hold the cocked arm, then let go at full speed.
    const cocked=track.keys[0][0],strike=track.hit-cocked,wind=track.hit*slow-strike;
    if(t<wind)return cocked*eases.out(clamp(t/wind));
    return cocked+t-wind;
  }
  sample(){
    const {base,core,track}=this;
    blend(base,stand,guard,smooth(this.guard));
    if(this.block>0)blend(base,base,block,smooth(this.block));
    if(!track){core.set(base);return}
    const t=this.local(),{keys}=track;
    let i=0;
    while(i<keys.length-1&&t>=keys[i][0])i++;
    const [end,target,ease]=keys[i],start=i?keys[i-1][0]:0;
    const a=i?keys[i-1][1]??base:this.from,b=target??base;
    blend(core,a,b,eases[ease](clamp((t-start)/Math.max(.001,end-start))));
  }
  update(dt){
    const {body}=this;
    this.time+=dt;
    if(!(dt>0))return;
    const ease=(v,target,k)=>mix(v,target,1-Math.exp(-k*dt));
    this.guard=ease(this.guard,this.wantGuard,this.wantGuard?17:6);
    this.block=ease(this.block,this.wantBlock,24);
    if(this.guard<.002)this.guard=0;
    if(this.block<.002)this.block=0;
    if(this.track){
      this.t+=dt*this.rate;
      const {track}=this;
      if(this.local()>=track.end){
        if(track.loop!=null){
          this.t=track.loop+(this.t-track.end)%(track.end-track.loop);
          this.from.set(track.keys.at(-1)[1]);
        }else{this.track=null;this.slow=this.rate=1}
      }
    }
    const busy=!!(this.track||this.ragdoll||this.wantGuard||this.wantBlock||this.guard>.02);
    this.weight=busy?ease(this.weight,1.02,this.track?.hit?46:24):ease(this.weight,-.02,9);
    this.weight=clamp(this.weight);
    // Running keeps its own legs under the arms of the pose.
    const speed=body.speed||0,free=this.track?.upper||(body.air||0)>.004;
    const stride=free?0:1-smooth(clamp((speed-.27)/.12));
    const pinned=this.track?.ground||this.ragdoll?1:stride;
    this.lower=ease(this.lower,pinned,18);
    this.wobble=ease(this.wobble,this.track?.wobble||0,5);
    for(let left=dt;left>0;left-=.02){
      const h=Math.min(left,.02);
      for(const n in this.jolt)spring(this.jolt[n],260,19,h);
    }
    if(this.mix<1)this.mix=Math.min(1,this.mix+dt/.42);
    if(this.anchor)this.settle(dt);
    body.fist=this.weight*(this.armed?0:clamp(1.25*this.out[C.grip]-.25));
    this.sample();
    if(this.southpaw)this.core.set(mirror(this.core,this.flipped));
    this.walk(dt);
    // The own copy stays unmirrored so that the next clip can start from it.
    if(this.southpaw){this.out.set(this.core);this.core.set(mirror(this.core,this.flipped))}
    else this.out.set(this.core);
    this.finish();
  }
  // Layers that never feed back into the next clip.
  finish(){
    const c=this.out,j=this.jolt,t=this.time;
    const alive=this.track?.ground?0:this.guard*(1-this.block*.6);
    const beat=t*(1.55-.45*this.tired)*TAU;
    c[C.bob]+=alive*(.0065*sin(beat)-.004)-(.02*this.tired)*this.guard;
    c[C.cp]+=alive*.022*cos(beat)-.12*this.tired*this.guard;
    c[C.ly]+=alive*.007*sin(beat+.8)-.05*this.tired*this.guard;
    c[C.ry]+=alive*.007*sin(beat+1.4)-.06*this.tired*this.guard;
    c[C.cw]+=alive*.03*sin(t*1.9);
    const breath=(.012+.03*this.tired)*sin(t*(2.2+3*this.tired));
    c[C.cp]+=breath*(1-alive*.5);
    if(this.wobble>.01){
      const a=t*3.1,w=this.wobble;
      c[C.cp]+=.13*w*sin(a);c[C.cr]+=.15*w*cos(a);
      c[C.np]+=.2*w*sin(a-.9);c[C.nr]+=.24*w*cos(a-.9);
    }
    c[C.np]+=clamp(j.np.x,-.9,1);c[C.nw]+=clamp(j.nw.x,-1.1,1.1);c[C.nr]+=clamp(j.nr.x,-.7,.7);
    c[C.cp]+=clamp(j.cp.x,-.7,.7);c[C.cw]+=clamp(j.cw.x,-.8,.8);c[C.cr]+=clamp(j.cr.x,-.6,.6);
    c[C.hy]+=clamp(j.hy.x,-.12,.05);
  }
  // Leave each shoe where it is until the body has moved on, then step.
  // This works in any direction: guard strides, lunges, shoves and turns.
  walk(dt){
    const {body,plants,feet,core}=this,h=this.scale,yaw=this.yaw;
    const cy=cos(yaw),sy=sin(yaw),field=body.field;
    if(this.placed&&dt<.2){
      const k=1-Math.exp(-14*dt);
      this.vx+=((body.x-this.px)/dt-this.vx)*k;this.vz+=((body.z-this.pz)/dt-this.vz)*k;
    }else this.vx=this.vz=0;
    this.px=body.x;this.pz=body.z;
    const speed=Math.hypot(this.vx,this.vz);
    let pick=-1,worst=0;
    for(let m=0;m<2;m++){
      const o=m?C.bx:C.ax,s=m?1:-1,p=plants[m];
      const x=(s*.055+core[o])*h,z=core[o+2]*h,lead=.09;
      p.tx=body.x+cy*x+sy*z+clamp(this.vx,-.5,.5)*lead;
      p.tz=body.z-sy*x+cy*z+clamp(this.vz,-.5,.5)*lead;
      const gap=Math.hypot(p.tx-p.x,p.tz-p.z);
      if(!this.placed||gap>1.1*h||this.lower<.05||body.air>.004){
        p.x=p.tx;p.z=p.tz;p.yaw=yaw;p.step=1;
        continue;
      }
      if(p.step<1)continue;
      const error=gap/h+.16*Math.abs(angle(yaw-p.yaw));
      if(error>worst){worst=error;pick=m}
    }
    this.placed=true;
    const other=plants[1-pick];
    if(pick>=0&&worst>(speed>.03?.085:.052)&&(other.step>=1||other.step>.62&&speed>.2)){
      const p=plants[pick];
      p.step=0;p.fx=p.x;p.fz=p.z;p.fyaw=p.yaw;
      p.length=clamp(.235-.32*speed,.11,.235);
      p.rise=clamp(.028+.16*worst,.03,.075);
    }
    for(let m=0;m<2;m++){
      const p=plants[m],f=feet[m];
      let lift=0,roll=0;
      if(p.step<1){
        p.step=Math.min(1,p.step+dt/p.length);
        const u=smooth(p.step);
        p.x=mix(p.fx,p.tx,u);p.z=mix(p.fz,p.tz,u);p.yaw=p.fyaw+angle(yaw-p.fyaw)*u;
        lift=p.rise*sin(PI*p.step);roll=-.35*sin(PI*p.step);
      }
      const dx=(p.x-body.x)/h,dz=(p.z-body.z)/h;
      f.x=cy*dx-sy*dz;f.z=sy*dx+cy*dz;
      const step=field?(field.floor(p.x,p.z)-body.y)/h:0;
      f.y=(Math.abs(step)<.2?step:0)+lift;
      f.yaw=angle(p.yaw-yaw);f.pitch=roll;
    }
  }
  // Slide the person to the spot where they will be standing again. The
  // pose is counter-shifted, so nothing appears to move.
  settle(dt){
    const {body,anchor}=this;
    const f=1-Math.exp(-7*dt);
    body.x+=(anchor.x-body.x)*f;body.z+=(anchor.z-body.z)*f;
    body.y=mix(body.y,anchor.y,f);
    if(Math.hypot(anchor.x-body.x,anchor.z-body.z)<.0004&&!this.track?.ground)this.anchor=null;
  }
  apply(matrices,person=this.body){
    const {ragdoll,mixed}=this,first=!!person.first;
    const yaw=first?person.yaw:person.heading,h=this.scale;
    const y=person.y+(person.air||0)+(person.lift||0);
    if(ragdoll){
      ragdoll.pose(mixed,person.x,y,person.z,yaw,h);
      mixed.write(matrices);
      return;
    }
    if((this.armed||this.weight<=.001)&&this.mix>=1&&!this.track?.ground){
      // A shove can land outside a fight or with both hands on a toy.
      if(!this.shaken)return;
      const j=this.jolt;
      mixed.read(matrices);
      turn(jerk,.5*j.cp.x,.5*j.cw.x,.5*j.cr.x);mixed.local[1].multiply(jerk);
      turn(jerk,.7*j.np.x,.7*j.nw.x,.7*j.nr.x);mixed.local[2].multiply(jerk);
      mixed.write(matrices);
      return;
    }
    if(this.weight<=.001)return;
    let shape=this.out;
    const hit=recoil[this.playing];
    if(hit){
      const delta=this.southpaw?mirror(hit,this.flipped):hit;
      const [[peak],[hold]]=this.track.keys;
      const weight=eases.out(clamp(this.t/peak))*smooth(clamp((this.track.end-this.t)/Math.max(.01,this.track.end-hold)));
      for(let i=0;i<channels;i++)reaction[i]=shape[i]+delta[i]*weight;
      shape=reaction;
    }
    this.pose.solve(shape,this.feet,first);
    // Coming out of a fall, start from the shape in which it ended.
    if(this.mix<1)this.pose.copy(between.copy(this.snapshot).toward(this.pose,smooth(this.mix)));
    if(this.anchor){
      const dx=(this.anchor.x-person.x)/h,dz=(this.anchor.z-person.z)/h;
      const x=cos(yaw)*dx-sin(yaw)*dz,z=sin(yaw)*dx+cos(yaw)*dz;
      this.pose.hip.x+=x;this.pose.hip.z+=z;this.pose.hip.y+=(this.anchor.y-y)/h;
    }
    mixed.read(matrices);
    const w=smooth(this.weight);
    mixed.toward(this.pose,w,w*this.lower);
    mixed.write(matrices);
  }
  get shaken(){for(const n in this.jolt)if(Math.abs(this.jolt[n].x)>.002)return true;return false}
  // Where the head is in the world, for the stars around it.
  head(out){
    const {body}=this,yaw=this.yaw,h=this.scale;
    crown.set(0,.17,0).applyQuaternion(this.mixed.world[2]).add(this.mixed.at[2]).multiplyScalar(h);
    out.x=body.x+cos(yaw)*crown.x+sin(yaw)*crown.z;
    out.y=body.y+(body.air||0)+crown.y;
    out.z=body.z-sin(yaw)*crown.x+cos(yaw)*crown.z;
    return out;
  }
  // The person as matrices right now, whether or not they are on screen.
  matrices(){
    this.pose.solve(this.out,this.placed?this.feet:null);
    this.pose.write(scratch);
    return scratch;
  }
  // Fall. The ragdoll starts from the present pose.
  fall(ragdoll,velocity,blow,seed){
    const {body}=this;
    ragdoll.start(this.matrices(),{x:body.x,y:body.y+(body.air||0),z:body.z,yaw:this.yaw,scale:this.scale},velocity,blow,seed);
    this.ragdoll=ragdoll;this.track=null;this.anchor=null;this.mix=1;
    this.weight=this.lower=1;this.placed=false;
  }
  // Leave the ragdoll and continue with a clip on the ground. Returns the
  // heading that lines the clip up with the body.
  land(track,options){
    const {ragdoll,body}=this,rest=ragdoll.rest(),h=this.scale,hips=ragdoll.hips(crown);
    const key=lying[rest.back?'back':'front'],along=key[C.hz]*h;
    let x=hips.x-sin(rest.heading)*along,z=hips.z-cos(rest.heading)*along;
    const {field}=body;
    if(!field.valid(x,z)||Math.abs(field.floor(x,z)-field.floor(hips.x,hips.z))>.05){
      const safe=field.nearest(hips.x,hips.z,.6);
      if(safe){x=safe.x;z=safe.z}
    }
    this.anchor={x,y:field.floor(x,z),z};
    ragdoll.pose(this.snapshot,x,this.anchor.y,z,rest.heading,h);
    this.mix=0;
    this.ragdoll=null;
    this.core.set(key);
    body.heading=rest.heading;
    if(body.yaw!=null&&body.look)body.yaw=rest.heading;
    this.play(typeof track==='function'?track(rest.back):track,options);
    this.placed=false;
    return rest;
  }
}
const between=new Pose(),jerk=new T.Quaternion(),crown=new T.Vector3();
