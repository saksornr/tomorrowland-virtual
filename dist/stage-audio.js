import {stages} from './data.js';
import {stageFeed} from './radio.js';

const unit=x=>Math.max(0,Math.min(1,x));
// Measure the direct path to a suspended speaker cluster, including the
// ridge, stalls and pier walls in the elevation grid. Bass diffracts past
// these obstructions much more easily than a snare or a lead synth.
function pathTo(ear,stage){
  const dx=ear.x-stage.x,dz=ear.z-stage.z;
  const speaker=stage.y+(stage.rig?1.4:.595),y=ear.y+.207+(ear.air||0);
  const d=Math.hypot(dx,dz,y-speaker);
  if(d>=19)return {level:0};
  const azimuth=Math.atan2(dx,dz);
  const facing=unit(.42+.73*Math.cos(azimuth-stage.angle));
  let obstruction=0;
  if(ear.field?.top){
    const steps=Math.ceil((stage.rig?15:5)*d);
    for(let i=1;i<steps-2;i++){
      const t=i/steps;
      const top=ear.field.top(ear.x-dx*t,ear.z-dz*t);
      obstruction=Math.max(obstruction,top-(y+(speaker-y)*t));
    }
  }
  const path=facing*(1-.91*unit(obstruction*3.2));
  const radius=stage===stages[0]?5.9:4.48;
  const pressure=unit((19-d)/6)/(1+(d/radius)**3);
  return {level:pressure*(.28+.72*path),clarity:unit(pressure*1.41)*(.16+.84*path),
    angle:ear.yaw-azimuth,distance:d};
}

// Tidal's suspended line arrays flank the pearl. A source inside the
// booth is intermittently hidden by its own deck when walking past it.
// Mix the two visible paths in power, with a single delay for the PA feed.
const tidal=stages.find(s=>s.id==='tidal');
const arrays=[-1,1].map(side=>{
  const a=side*2.185*.835,b=1.112*.56+.282,c=Math.cos(tidal.angle),s=Math.sin(tidal.angle);
  return {x:tidal.x+c*a+s*b,z:tidal.z-s*a+c*b,y:tidal.y,angle:tidal.angle-side*.14,rig:true};
});
export function acousticPath(ear,stage){
  if(stage!==tidal)return pathTo(ear,stage);
  const a=pathTo(ear,arrays[0]),b=pathTo(ear,arrays[1]);
  const power=a.level*a.level+b.level*b.level;
  if(!power)return {level:0};
  const w=a.level*a.level/power;
  const blend=key=>w*(a[key]??0)+(1-w)*(b[key]??0);
  // Average directions on the circle so the pan stays continuous across north.
  const x=a.level*Math.sin(a.angle??0)+b.level*Math.sin(b.angle??0);
  const z=a.level*Math.cos(a.angle??0)+b.level*Math.cos(b.angle??0);
  return {level:Math.sqrt(.5*power),clarity:blend('clarity'),distance:blend('distance'),angle:Math.atan2(x,z)};
}

// Keep the five PA systems on one audio clock, even between visits. Their
// oscillators and arrangements are the same as those on Island Radio.
export function venueSound(ctx,output,prepare=stageFeed){
  const group=ctx.createGain();
  group.gain.value=0;group.connect(output);
  const channels=stages.map((stage,i)=>{
    const delay=ctx.createDelay(.5),filter=ctx.createBiquadFilter();
    const pan=ctx.createStereoPanner(),amp=ctx.createGain();
    filter.type='lowpass';filter.Q.value=-2.49;
    amp.gain.value=0;
    delay.connect(filter).connect(pan).connect(amp).connect(group);
    return {stage,i,delay,filter,pan,amp,level:0};
  });
  let loading=null,enabled=false,updated=-1,primary=null,lastRoom=-2;
  function load(){
    if(loading||!enabled)return;
    // Synthesise only audible venues, closest first and one at a time.
    const next=channels.filter(c=>!c.source&&c.level>.009).sort((a,b)=>b.level-a.level)[0];
    if(!next)return;
    const job=loading=prepare(ctx,next.i);
    job.result.then(buffer=>{
      if(loading!==job||!buffer)return;
      const source=ctx.createBufferSource(),fade=ctx.createGain();
      source.loop=true;source.buffer=buffer;source.connect(fade).connect(next.delay);
      next.source=source;next.bpm=job.bpm;
      const start=ctx.currentTime+.02;
      fade.gain.setValueAtTime(0,start);
      fade.gain.linearRampToValueAtTime(1,start+.24);
      source.start(start,start%buffer.duration);
      loading=null;
      load();
    });
  }
  function live(allow){
    if(enabled===allow)return;
    enabled=allow;
    group.gain.setTargetAtTime(allow?.423:0,ctx.currentTime,allow?.146:.024);
    if(!enabled){
      loading?.cancel();loading=null;
    }else{
      updated=-1;
      load();
    }
  }
  function update(ear,room=-1,angle=0){
    const now=ctx.currentTime;
    if(!enabled||room===lastRoom&&now-updated<.04)return;
    updated=now;lastRoom=room;primary=null;
    for(const c of channels){
      const path=room<0?acousticPath(ear,c.stage):
        room===c.i?{level:.98,clarity:1,angle,distance:Math.hypot(ear.x,ear.z)}:{level:0};
      const audible=path.level>.003;
      if(audible){
        if(!primary||path.level>primary.level)primary=c;
        const forward=.5+.5*Math.cos(path.angle);
        const cutoff=139+5130*(.45+.55*forward)*path.clarity**2;
        c.filter.frequency.setTargetAtTime(cutoff,now,.067);
        c.pan.pan.setTargetAtTime(Math.sin(path.angle)*(room<0?.73:.5),now,.057);
        // Propagation delay gives a small Doppler shift at sea. A teleport
        // must reset the delay without a prolonged pitch sweep.
        const seconds=Math.min(.49,path.distance*8/343);
        if(!c.level||Math.abs(c.delay.delayTime.value-seconds)>.043){
          c.delay.delayTime.cancelScheduledValues(now);
          c.delay.delayTime.setValueAtTime(seconds,now);
        }else c.delay.delayTime.setTargetAtTime(seconds,now,.115);
      }
      const level=audible?path.level:0;
      if(c.level!==level)c.amp.gain.setTargetAtTime(level,now,.113);
      c.level=level;
    }
    load();
  }
  function program(){
    if(!enabled||!primary?.source||primary.level<.133)return null;
    const {bpm,i,source}=primary;
    const position=ctx.currentTime%source.buffer.duration;
    return {active:true,index:i,bpm,position};
  }
  return {live,update,program};
}
