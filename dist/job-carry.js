// Grips in metres on the same models used at pickup. The two hands and
// the prop share a frame in the visitor's bind space (one body height).
import {T,PI,TAU,sin,cos,clamp} from './model.js';
import {metre,grips,model} from './props.js';
import {landmarkLevels} from './landmark-sound.js';
import {stature} from './gait.js';
import {reach,toWorld} from './soak-hold.js';

const up=new T.Vector3(0,1,0),fingers=new T.Vector3(),palm=new T.Vector3();
const rotation=new T.Euler(),offset=new T.Vector3(),unit=new T.Vector3();

// Only the recorder in the player's hands has a live display. The one
// carried by the runner and any pickups keep their shared, idle mesh.
function recorderDisplay(mesh){
  const {geometry,display:{lamp,left,right,end}}=model('recorder');
  const original=geometry.attributes.position;
  mesh.geometry=geometry.clone();
  const position=mesh.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
  let last=-1,on;
  function bar(a,b,level){
    const x=(-.024+.052*clamp(level))*metre;
    for(let i=a;i<b;i++)if(original.getX(i)>-.026*metre)position.setX(i,x);
  }
  return {
    show(ear,recording,reduced){
      const t=ear.time,rolling=!!recording?.rolling&&recording.left>0;
      if(rolling===on&&t>=last&&t-last<1/12)return;
      last=t;
      // Model the signal before the volume control. The two microphones
      // pick up the water and the passing cabins from different sides.
      const {water,pan,motor,side}=landmarkLevels(ear);
      const pass=ear.wheel*24/TAU;
      const jet=water*(reduced?1:1+.12*sin(19*t)+.08*sin(27*t));
      const hub=motor*(reduced?.56:.43+.86*Math.exp(-11*(pass-Math.floor(pass))));
      const level=s=>Math.sqrt(jet*(1+s*pan)+hub*(1+s*side));
      bar(left,right,level(-1));
      bar(right,end,level(1));
      if(on!==rolling){
        on=rolling;
        for(let i=lamp;i<left;i++)position.setZ(i,original.getZ(i)+(on?.005*metre:0));
      }
      position.clearUpdateRanges();
      position.addUpdateRange(lamp*3,(end-lamp)*3);
      position.needsUpdate=true;
    },
    dispose(){mesh.geometry.dispose()}
  };
}

export function carryGrip(id,mesh,height=stature){
  const modelId=id==='fuse'?'cartridge':id;
  if(!grips[modelId])return null;
  const [span,level,support]=grips[modelId],ratio=metre/height;
  const wheels=id==='generator',tall=id==='speaker',mic=id==='recorder';
  const centre=new T.Vector3(),origin=new T.Vector3(),turn=new T.Quaternion();
  let display;
  const fingersClosed=wheels?.83:span?.47-.24*support:id==='gem'?.26:.73;
  function place(body){
    const first=body.first,h=first?body.yaw:body.heading;
    if(wheels){
      // Follow the floor at the axle. Steps and jumps move the shoulders
      // independently of the wheels.
      const d=1.11*metre,y=body.field.floor(body.x-d*sin(h),body.z-d*cos(h));
      origin.set(0,(y-body.y-(body.air||0))/height,-d/height);
      centre.copy(origin).add(offset.set(0,level,.66).multiplyScalar(ratio));
      return;
    }
    const move=clamp((body.speed||0)/.49),beat=body.stride||0,t=body.time||0;
    const sway=move*sin(beat),bounce=.002*sin(1.85*t)-.009*move*Math.abs(cos(beat));
    const look=first?clamp(body.pitch||0,-.36,.58):0;
    const side=span?0:id==='flag'?.211:first?.077:.125;
    const high=tall?.565:mic?(first?.796:.74):id==='fuse'&&first?.797:first?.736:.638;
    const forward=tall?.252:first?.293:span?.248:.255;
    centre.set(side+.01*sway,high+bounce-(tall?.037:.127)*look,-forward+.014*move);
    // Tip the microphones forward so the display faces the wearer.
    // Keep the trailing end of the cable clear of the wearer's chest.
    const pitch=mic?-.54-look*.5:id==='fuse'?-.34:0;
    turn.setFromEuler(rotation.set(pitch,id==='cable'?PI:0,
      id==='bowl'?0:.022*sway,'YXZ'));
    origin.copy(centre).sub(offset.set(0,level*ratio,0).applyQuaternion(turn));
  }
  return {
    pose(matrices,body,attachment){
      place(body);
      for(let i=span?0:1;i<2;i++){
        const s=i?1:-1;
        offset.set(s*span*ratio,0,0).applyQuaternion(turn).add(centre);
        fingers.set(wheels?-.08*s:0,wheels?-.68:span?-.05:-.18,-1);
        palm.set(wheels?0:-s*(1-support),wheels?-1:support,0);
        reach(matrices,i,offset,fingers,palm,1);
      }
      // Cast members attach their props to the spine. Undo its transform
      // once here so walking and breathing don't shift a held object twice.
      if(attachment){
        attachment.compose(origin,turn,unit.setScalar(1/height));
        attachment.premultiply(inverse.copy(matrices[1]).invert());
      }
    },
    frame(body,recording,reduced){
      place(body);
      toWorld(body,height,body.first,origin,mesh.position);
      mesh.quaternion.setFromAxisAngle(up,body.first?body.yaw:body.heading).multiply(turn);
      if(mic)(display??=recorderDisplay(mesh)).show(body,recording,reduced);
    },
    dispose(){display?.dispose()},
    curl(out){
      if(span)out.x=fingersClosed;
      out.y=fingersClosed;
    }
  };
}
const inverse=new T.Matrix4();
