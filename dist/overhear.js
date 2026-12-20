// Nearby voices for Island sounds. Work from stable people and places,
// never the draw-order indices of the shared crowd meshes.
import {clamp,mix,sin,cos} from './model.js';
import {articulate,readBank} from './speech.js';
import {calls,exchanges,sideKey,sideLines} from './sidecast.js';
import {media} from './media.js';

const ease=t=>clamp(t)**2*(3-2*clamp(t));
const idOf=({visitor,i,k})=>visitor?.id??(i<<20)+k;
const turn=(a,x,z)=>Math.atan2(x*a.data[a.k+4]-z*a.data[a.k+5],x*a.data[a.k+5]+z*a.data[a.k+4]);

// Start with an existing pair in the crowd. On an open path, let a
// second stationary neighbour answer if they can both turn comfortably.
export function nearbyPair(actors,social,camera,recent){
  const candidates=[];
  const {x,y,z}=camera.position;
  for(const actor of actors){
    const a=actor.source;
    if(a.d2>.59**2||actor.device.visible||a.visitor||a.data[a.k+20]===5)continue;
    if(a.i===5&&a.data[a.k+18]>=.347)continue;
    if(Math.abs(y-a.data[a.k+1]-.202)>.105)continue;
    const id=idOf(a);
    if(social.known?.has(id)||recent.has(id))continue;
    candidates.push(a);
    if(candidates.length>=21)break;
  }
  let best=Infinity,pair;
  for(let n=0;n<candidates.length;n++){
    const a=candidates[n],r=a.data,k=a.k;
    for(let j=0;j<n;j++){
      const b=candidates[j],l=b.k;
      if(a.i!==b.i||Math.abs(r[k+1]-r[l+1])>.055)continue;
      const dx=r[k]-r[l],dz=r[k+2]-r[l+2];
      const d=Math.hypot(dx,dz);
      if(d<.064||d>(a.i===5?.264:.176))continue;
      const together=a.friend===l;
      if(!together&&(a.friend>=0||b.friend>=0))continue;
      const angle=Math.max(Math.abs(turn(a,dx,dz)),Math.abs(turn(b,-dx,-dz)));
      if(angle>1.977)continue;
      const distance=Math.hypot(.5*(r[k]+r[l])-x,.5*(r[k+2]+r[l+2])-z);
      const score=distance+.091*angle+(together?0:.19);
      if(score<best){best=score;pair=[a,b]}
    }
  }
  return pair;
}

export function atEar(ctx,out){
  const gain=ctx.createGain(),pan=ctx.createStereoPanner(),filter=ctx.createBiquadFilter();
  filter.type='lowpass';filter.Q.value=-2.2;
  gain.gain.value=0;
  filter.connect(gain).connect(pan).connect(out);
  return {
    input:filter,
    move(camera,a,loud){
      const {data:r,k}=a,v=camera.matrixWorld.elements;
      const x=r[k]-camera.position.x,z=r[k+2]-camera.position.z;
      const d=Math.max(.02,Math.hypot(x,z));
      const side=clamp((x*v[0]+z*v[2])/d,-1,1);
      const behind=clamp((x*v[8]+z*v[10])/d);
      const away=clamp((x*r[k+5]+z*r[k+4])/d,-1,1);
      const far=clamp((d-.126)/.729);
      const direct=loud?.735:.405+.056*away;
      const t=ctx.currentTime;
      pan.pan.setTargetAtTime(.94*side,t,.036);
      filter.frequency.setTargetAtTime((10670-6010*behind-1710*far)*(loud?1:.81+.17*away),t,.035);
      gain.gain.setTargetAtTime(direct*(1-far)**1.57*(1-.34*behind),t,.052);
    },
    hush(){gain.gain.setTargetAtTime(0,ctx.currentTime,.012)}
  };
}

export function overhear(ctx,out){
  const ears=[atEar(ctx,out),atEar(ctx,out)];
  const recent=new Map(),present=new Set();
  let bank,loading=false,retry=0,visit,next=0,nextCall=0,lastPlace;
  let topic=Math.floor(Math.random()*exchanges.length),salute=0;
  function stop(id){
    if(id!=null)recent.set(id,ctx.currentTime+30);
    if(!visit)return;
    for(const line of visit.lines){
      if(!line.player)continue;
      line.ear.hush();
      try{line.player.stop(ctx.currentTime+.047)}catch{}
    }
    visit=null;
  }
  async function prepare(){
    loading=true;
    try{
      const response=await fetch(media('voices/sidecast.bin'),{priority:'low'});
      if(!response.ok)throw Error('Unavailable');
      bank=readBank(await response.arrayBuffer());
    }catch{retry=ctx.currentTime+45}
    finally{loading=false}
  }
  async function prepareLines(social,actors,called){
    const now=ctx.currentTime;
    const scene=visit={called,lines:[]};
    const subject=called?calls[salute++%calls.length]:exchanges[topic++%exchanges.length];
    if(called)nextCall=now+12;
    next=now+10+Math.random()*7;
    try{
      const lines=await Promise.all(actors.map(async(a,i)=>{
        const who=a.visitor??social.identify(a.i,a.k);
        const key=sideKey(who.voice,i?subject+'Back':subject);
        const clip=bank(key);
        const buffer=await ctx.decodeAudioData(clip.bytes());
        return {a,id:who.id,ear:ears[i],clip,buffer,rate:who.rate,text:sideLines(who.voice)[key]};
      }));
      if(visit!==scene)return;
      if(ctx.currentTime-now>.95){stop();return}
      scene.lines=lines;
    }catch{if(visit===scene)stop()}
  }

  // Schedule on the first frame that can actually display the speaker.
  // A slow GPU may have spent the entire decode between two draws.
  function schedule(scene,social,time){
    const now=ctx.currentTime;
    if(scene.called){
      social.greetings.set(scene.lines[0].id,{start:time,last:time});
    }
    scene.first=now+.248;
    let at=scene.first;
    for(const line of scene.lines){
      const player=line.player=ctx.createBufferSource();
      player.buffer=line.buffer;
      player.playbackRate.value=line.rate;
      player.connect(line.ear.input);
      line.at=at;
      line.duration=line.clip.duration/line.rate;
      const pad=line.buffer.duration-line.clip.duration;
      player.start(at,pad>.041?Math.min(pad,.046):0);
      at+=line.duration+.14+Math.random()*.17;
      recent.set(line.id,now+(scene.called?55:38));
    }
    scene.end=at+.233;
  }

  function update(camera,actors,social,time){
    const now=ctx.currentTime;
    if(!social?.enabled||social.current||!social.canHear||ctx.state!=='running'){
      stop();return;
    }
    if(lastPlace!==social.stage){
      lastPlace=social.stage;
      stop();present.clear();next=now+1.47;
    }
    if(!bank){
      if(!loading&&now>=retry&&!globalThis.navigator?.connection?.saveData)prepare();
      return;
    }
    if(visit?.end<=now)visit=null;
    // Greet once as a friend comes into view. Don't repeat the greeting
    // for turning the camera, or immediately after leaving a conversation.
    if(now>=nextCall&&!visit?.called){
      for(const [id,until] of recent)if(now>until)recent.delete(id);
      for(const id of present)if(!social.list.some(s=>s.id===id))present.delete(id);
      for(const face of social.list){
        if(!social.known?.has(face.id)||present.has(face.id)||face.distance>.56)continue;
        const a=actors.find(m=>idOf(m.source)===face.id&&!m.device.visible)?.source;
        if(!a||recent.has(face.id)||social.upset?.has(face.id))continue;
        if(Math.abs(turn(a,a.data[a.k]-camera.position.x,a.data[a.k+2]-camera.position.z))>1.31)continue;
        if(visit){stop();nextCall=now+.143;break}
        present.add(face.id);
        prepareLines(social,[a],true);
        break;
      }
    }
    if(!visit&&now>=next){
      next=now+1.19;
      const pair=nearbyPair(actors,social,camera,recent);
      if(pair)prepareLines(social,pair,false);
    }
    if(!visit?.lines.length)return;
    const age=now-(ctx.outputLatency||0);
    if(visit.first==null)schedule(visit,social,time);
    for(const line of visit.lines)line.ear.move(camera,line.a,visit.called);
    visit.now=age;
    return visit;
  }
  return {stop,update};
}

// Follow the audio clock even when a frame took longer than a syllable.
// Both speakers look towards one another throughout their exchange.
export function aside(scene,source,args){
  const index=scene.lines.findIndex(l=>l.id===idOf(source));
  if(index<0)return;
  const {lines,called,now}=scene,line=lines[index];
  const age=(now-line.at)*line.rate;
  const {jaw,round,accent}=articulate(line.clip.frames,age);
  const weight=ease((now-scene.first+.24)*4.1)*ease((scene.end-now)*2.83);
  const active=age>=0&&age<line.clip.duration;
  if(called)args.notice=mix(args.notice,1,weight);
  else{
    const {data,k}=source,other=lines[1-index].a.k;
    const angle=turn(source,data[k]-data[other],data[k+2]-data[other+2]);
    args.look=mix(args.look,clamp(angle,-1.17,1.17),weight);
    args.tilt=mix(args.tilt,clamp((data[other+1]-data[k+1])*3,-.17,.17),weight);
    args.chat=mix(args.chat,active?.76:0,weight);
    args.notice*=1-weight;
  }
  return {jaw,round,accent,weight,age,active};
}

export function speakAside(actor,line){
  const {weight:w,age,accent}=line;
  actor.expression.y=mix(actor.expression.y,.93*line.jaw,w);
  actor.articulation?.set(w*line.round,w*(.28+.54*accent),.14*w);
  actor.posture.head.x+=w*(.033*accent-.031*sin(age*6.2));
  actor.posture.head.z+=w*.043*cos(age*3.2);
}
