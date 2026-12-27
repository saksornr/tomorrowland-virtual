// People within conversational distance keep a full rig. Farther away the
// crowd shader takes over with the same height, palette and outfit family.
import {T,clamp,mix,cos,sin,rgb} from './model.js';
import {stages} from './data.js';
import {faces} from './faces.js';
import {byTag,byVoice} from './leads.js';
import {foldingFan} from './details.js';
import {mali} from './mali.js';
import {veil} from './camera-visibility.js';
import {participant} from './ensemble.js';
import {perform,danceClock,guestBeat,clapGesture} from './choreography.js';
import {footfall} from './gait.js';
import {solve,meetPalm} from './skeleton.js';
import {walkingStep,walkingPace} from './passages.js';
import {plant,turnFoot,yieldStep,slopeFeet} from './footwork.js';
import {rows} from './rows.js';
import {engage,react,recognize,waitingPose,listenPose,deliver,jobDelivery} from './acting.js';
import {aside,speakAside} from './overhear.js';

const frac=x=>x-Math.floor(x);
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const denim=[0x232334,0x374863,0x55637a,0x24242a,0x514743,0x435063,0x20232c,0x333d40].map(rgb);
const brown=[0x311e19,0x201719,0x523525,0x291c17,0x1d171a,0x633820,0x402720,0x43302a].map(rgb);
const ash=[0x93683c,0xab8357,0x68482d,0x482f25].map(rgb);

export function dressAudience(rows,stride,street=false){
  // Give a face some separation from its nearest repeat. Use position
  // only while distributing the audience so crossing a street cannot
  // change a pedestrian's identity.
  const buckets=new Map(),looks=new Uint8Array(rows.length/stride*3);
  const stamps=new Float32Array(32),ink=new Float32Array(16);
  const prints=new Uint8Array(rows.length/stride);
  const voices=new Uint8Array(prints.length),cast=new Float32Array(16);
  const friends=new Int32Array(rows.length/stride).fill(-1);
  for(let k=0;k<rows.length;k+=stride){
    const seed=rows[k+19],extra=rows[k+20],style=frac(seed*7.491);
    const guest=byTag.get(extra);
    if(guest){
      looks.set([guest.face,guest.hair,0],k/stride*3);
      voices[k/stride]=guest.voice;
      continue;
    }
    const female=extra===1||extra===2||style<.156;
    const freq=street?1.:4.;
    const bin=512*Math.floor(rows[k+2]*freq)+Math.floor(rows[k]*freq);
    let friend=-1,closest=street?.0324:.018;
    const chatting=extra!==5&&(street?rows[k+18]<.347:rows[k+18]<.338);
    stamps.fill(0);ink.fill(0);cast.fill(0);
    for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
      const nearby=buckets.get(bin+x+z*512);
      if(!nearby)continue;
      for(const i of nearby){
        const d2=(rows[i]-rows[k])**2+(rows[i+2]-rows[k+2])**2;
        const weight=Math.max(0,(street?1.682:.132)-d2);
        stamps[looks[i/stride*3]]+=weight;
        ink[prints[i/stride]]+=weight;
        cast[voices[i/stride]]+=weight;
        if(!chatting||d2>=closest||friends[i/stride]>=0||rows[i+20]===5||
          rows[i+18]>(street?.347:.821)||Math.abs(rows[i+1]-rows[k+1])>.041)continue;
        const x0=rows[k]-rows[i],z0=rows[k+2]-rows[i+2];
        const reach=-.363*Math.sqrt(d2);
        if(x0*rows[k+5]+z0*rows[k+4]<reach||-x0*rows[i+5]-z0*rows[i+4]<reach)continue;
        friend=i;closest=d2;
      }
    }
    if(friend>=0){
      friends[k/stride]=friend;
      friends[friend/stride]=k;
    }
    const start=Math.floor(frac(seed*21.756)*16);
    let best=Infinity,index;
    for(let i=0;i<16;i++){
      const u=(start+5*i)%16;
      const n=u%8+(female?8:0)+(u>7?16:0);
      const weight=stamps[n];
      if(weight<best){best=weight;index=n;}
      if(!weight)break;
    }
    if(!buckets.has(bin))buckets.set(bin,[]);
    buckets.get(bin).push(k);
    // Keep adjacent shirts from repeating the same large back graphic
    // or floral print. The choice travels with the guest all day.
    const first=Math.floor(frac(seed*9.966)*16);
    let stamp=first;
    for(let i=1;i<16&&ink[stamp];i++){
      const alternative=(first+i*7)%16;
      if(ink[alternative]<ink[stamp])stamp=alternative;
    }
    prints[k/stride]=stamp;
    // Separate similar voices in the same way as adjacent faces. A
    // pedestrian's original place in the parade is stable across visits.
    const voice=Math.floor(frac(seed*31.021)*8);
    let role=(female?8:0)+voice;
    for(let j=1;j<8&&cast[role];j++){
      const other=(female?8:0)+(voice+5*j)%8;
      if(cast[other]<cast[role])role=other;
    }
    voices[k/stride]=role;
    const face=faces[index],kind=face.build;
    const cap=extra===3||extra===5;
    const choice=frac(seed*4.336);
    let hair=kind===1||kind===5?1:0;
    if(female)hair=choice<.317?4:choice<.537?5:choice<.751?6:choice<.866||kind===5?7:8;
    else if(kind!==1||choice>.746)hair=choice<.417?0:choice<.571?1:choice<.831?2:9;
    if(cap)hair=3;
    const shades=!cap&&style>.812;
    looks.set([index,hair,Number(shades)],k/stride*3);
    const shade=.864+.222*frac(seed*4.12);
    const light=index===2||index===7||index===15||index===19||index===31;
    const roots=index===7?ash[0]:index===19?ash[3]:
      light?ash[Math.floor(choice*4)]:brown[Math.floor((face.beard>.45?5:8)*frac(seed*5.13))];
    for(let j=0;j<3;j++){
      rows[k+11+j]=clamp(face.tone[j]*shade);
      rows[k+14+j]=roots[j]*((kind===1||kind===5)?.669:1.);
    }
  }
  return {looks,friends,prints,voices};
}

const paceOf=seed=>frac(seed*8.31)<.137?.5:1;
const filmingAt=(U,data,k)=>data[k+18]>.821&&data[k+17]>=8&&!!U.monitors?.value;

function wave(response,time,seed,x,z){
  if(response.w<.5)return 0;
  const dist=Math.hypot(x-response.x,z-response.y);
  const lag=time-response.z-.17-.598*dist-.314*frac(seed*2.913);
  return ease(lag/.513)*(1-ease((lag-1.64)/1.15))*(1-ease((dist-1.26)/1.91))*Number(frac(seed*5.71)>.187);
}

// An invitation on the promenade outlasts the first wave at a stage.
// Keep the exchange on the world clock so glancing away or switching
// to the follow camera does not start the response over.
function invitation(){
  const playerEye=new T.Vector3();
  let start=0,end=-Infinity;
  return (player,time,motion)=>{
    if(!player?.walking||!motion||time<start){
      end=-Infinity;
      return null;
    }
    playerEye.set(player.x,player.y+.2075+(player.air||0),player.z);
    if(player.dancing&&end!==Infinity){
      start=time;
      end=Infinity;
    }else if(!player.dancing&&end===Infinity)end=time;
    return {eye:playerEye,age:time-start,release:time-end};
  };
}

function action(actor,U,response,camera,rhythm,host){
  const {data:r,k,i}=actor;
  const x=r[k],z=r[k+2],s=r[k+5],c=r[k+4];
  const state=r[k+17],seed=r[k+19],staff=r[k+20]===5,street=i===5;
  const still=!U.motion.value,time=still?0:U.t.value;
  const active=rhythm.lift;
  const watching=state%4,dancing=Math.floor(state/4);
  const right=mix(Number(watching>=2),Number(dancing>=2),active);
  const left=mix(watching%2,dancing%2,active);
  const rally=still||street?0:wave(response,time,seed,x,z);
  const ux=r[k+34],uy=r[k+35];
  const walk=street&&!staff?clamp(Math.hypot(ux,uy)):0;
  const eye=street&&host?host.eye:camera.position;
  const dx=x-eye.x,dz=z-eye.z,distance=Math.hypot(dx,dz);
  const near=1-ease((distance-.128)/.477);
  const bearing=Math.atan2(dx*c-dz*s,dx*s+dz*c);
  let notice=Math.max(rally,street?.87:.614)*near*(1-ease((Math.abs(bearing)-.55)/.89))*
    Math.max(rally,ease((sin(seed*1.34+time*1.097)+.151)*1.417));
  if(actor.featured&&street){
    // Return a nearby visitor's glance without staring down the path.
    const welcome=ease((.57-distance)/.27)*ease((1.09-Math.abs(bearing))/.68);
    notice=Math.max(notice,welcome*(.888+.062*cos(time*2.13)));
  }
  let join=0;
  if(street&&host&&!staff&&host.release<2.1&&Math.abs(eye.y-.2075-r[k+1])<.094){
    // First look up, then pick up the rhythm. People passing by can
    // acknowledge the player without interrupting their route.
    const facing=1-ease((Math.abs(bearing)-.841)/1.248);
    const amount=facing*(1-ease((distance-.55)/.61));
    const lag=.134+.519*distance+.358*frac(seed*2.371);
    const attention=amount*ease((host.age-lag)*3.15)*(1-ease((host.release-lag)*1.2));
    notice=Math.max(notice,attention*(.768-.214*walk));
    if(r[k+18]<.347){
      join=amount*ease((host.age-lag-.226)*1.386)*(1-ease((host.release-.61*lag)*.831));
    }
  }
  const stage=stages[i===6?0:i]??stages[0];
  const aim=Math.atan2(x-stage.x,z-stage.z);
  const off=Math.atan2(sin(aim)*c-cos(aim)*s,cos(aim)*c+sin(aim)*s);
  const pitch=street?.016:.084+.201*frac(seed*3.87);
  const sightline=clamp(Math.atan2(eye.y-r[k+1]-.929*r[k+3],distance),-.312,.309);
  let focus=street?.079*cos(seed*2.378):clamp(off*.66,-.634,.634);
  const friend=actor.friend;
  let chat=0;
  if(friend>=0){
    // Both people use the same conversation clock, taking turns to speak.
    // They look back at the music when a wave arrives at this row.
    const fx=x-r[friend],fz=z-r[friend+2];
    const angle=Math.atan2(fx*c-fz*s,fx*s+fz*c);
    const rhythm=time+(seed+r[friend+19])*4.781;
    const beat=frac(rhythm/(street?6.92:12.837));
    const exchange=ease(beat*17.)*(1.-ease((beat-(street?.587:.262))*15.))*(1.-notice)*(1.-rally);
    chat=exchange*(.288+.712*ease(.5+sin(rhythm*2.849)*(k>friend?1.6:-1.6)));
    focus=mix(focus,clamp(angle,-1.121,1.121),exchange);
  }
  const lead=frac(seed*7.23),face=street?clamp(bearing,-1.114,1.114):bearing;
  return {seed,street,staff,still,time,walk,beats:rhythm.beats,energy:rhythm.energy,stage,
    bearing,sightline,
    right:join&&lead<.67?1:right,left:join&&lead>.46?1:left,join,
    notice,chat,look:staff?uy:mix(focus,face,notice),hello:staff?ux:0,
    tilt:mix(staff?.018:pitch*(1.-chat),sightline,notice),
    stride:Math.atan2(uy,ux),step:walkingStep(r[k+18]),speed:walkingPace(r[k+18]),rally,
    pace:paceOf(seed)};
}

// Build the listening radius before frustum culling. A person walking
// past one shoulder keeps the same cadence after leaving the picture.
// A separate history also survives switches between drawing budgets.
function earshot(U,regions,stride,response,turns){
  const pool=[],strikes=[],gesture={};
  const states=regions.map(a=>new Int8Array(a.length/stride));
  const seen=regions.map(a=>new Uint32Array(a.length/stride));
  let n=0,last=-1,frame=0;
  function hear(i,k){
    const data=regions[i];
    if(i===5){
      if(data[k+20]===5||data[k+18]<.347)return;
    }else if(frac(data[k+19]*3.871)>=.369||filmingAt(U,data,k))return;
    pool[n++]=i;pool[n++]=k;
  }
  function play(camera,sounds,terrain,rhythm){
    if(!sounds?.contact||sounds.listening===false||!U.motion.value||!n){last=-1;return}
    const {time,beats}=rhythm,axis=camera.matrixWorld.elements;
    const follow=last>=0&&time>last&&time-last<.274;
    last=time;frame++;
    for(let j=0;j<n;j+=2){
      const i=pool[j],k=pool[j+1],a=regions[i],index=k/stride;
      const was=states[i][index],street=i===5;
      const seed=a[k+19],x=a[k],z=a[k+2];
      let value;
      if(street){
        const u=a[k+34],v=a[k+35];
        value=u*u+v*v>.47*.47?1-2*(footfall(Math.atan2(v,u),0)&1):turnFoot(turns[index]);
      }else{
        const b=guestBeat(seed,beats,time,paceOf(seed));
        clapGesture(gesture,seed,b,wave(response,time,seed,x,z));
        value=gesture.clap>.976&&gesture.open<.086?1:-1;
      }
      const inRangeLastFrame=seen[i][index]===frame-1;
      seen[i][index]=frame;states[i][index]=value;
      if(!follow||!inRangeLastFrame||was*value>=0||!street&&value!==1)continue;
      const dx=x-camera.position.x,dz=z-camera.position.z;
      const d=Math.max(.001,Math.hypot(dx,dz));
      const side=clamp((dx*axis[0]+dz*axis[2])/d,-1,1);
      const behind=clamp((dx*axis[8]+dz*axis[10])/d);
      strikes.push([street?'step':'clap',side,d,street?terrain?.surface(x,z)??0:0,behind]);
    }
    // Prioritise close strikes in the mixer if many hands meet together.
    if(strikes.length){
      strikes.sort((a,b)=>a[2]-b[2]);
      for(const strike of strikes)sounds.contact(...strike);
      strikes.length=0;
    }
  }
  return {hear,play,reset(){n=0}};
}

export function neighbors(scene,U,people,regions,stride,response,turns,social){
  const sound=earshot(U,regions,stride,response,turns);
  const invite=invitation();
  let host,conversation,walker;
  const choices=regions.map((rows,i)=>dressAudience(rows,stride,i===5));
  if(social)social.roles=choices;
  const active=[],waiting=[],offers=[],close=[],middle=rows(scene,U);
  let previous=new Map(),current=new Map();
  let count=0;
  const group=new T.Group();
  group.name='Nearby festival guests';
  scene.add(group);
  const priority=(a,b)=>Number(b.partner)-Number(a.partner)||Number(b.detailed)-Number(a.detailed)||a.d2-b.d2;
  let sorted=true;
  function offer(data,k,i,depth,height,batch,q,d2,fade){
    // Vendors and walking groups are much more sparsely spaced than the
    // floor crowd. Cover the entire width of a path and across the counter.
    const position=(i<<20)+k;
    const visitor=position===social?.visitor?.position?social.visitor.face:null;
    const partner=social?.current?.position===position;
    if(partner&&social.current.portrait)return true; // behind her own lens
    const staff=data[k+20]===5;
    const threshold=staff?2.3:i===5?[1.12,1.47,1.87][q]:[.618,.841,1.054][q];
    const area=i===5?[2.36,3.51,4.17][q]:[1.174,1.82,2.324][q];
    if(!partner&&(d2>area*area||!staff&&height<[60,50,42][q]*(i===5?.83:1)))return false;
    const featured=visitor?byVoice.get(visitor.voice):byTag.get(data[k+20]);
    const detailed=partner||featured||d2<=threshold*threshold&&(staff||height>=[94,78,65][q]*(i===5?.63:1));
    const n=waiting.length,item=offers[n]??={};
    item.data=data;item.k=k;item.i=i;item.depth=depth;item.height=height;item.batch=batch;
    item.d2=d2;item.detailed=detailed;item.partner=partner;item.visitor=visitor;item.featured=featured;item.fade=fade;
    if(sorted&&n&&priority(waiting[n-1],item)>0)sorted=false;
    waiting.push(item);
    return true;
  }
  function update(quality,player){
    walker=player;
    host=invite(player,U.t.value,U.motion.value);
    conversation=player?.world?.conversation;
    [current,previous]=[previous,current];
    current.clear();
    if(!sorted)waiting.sort(priority);
    sorted=true;
    const budget=[32,51,73][quality],fine=[8,14,21][quality];
    const radius=[.337,.443,.562][quality];
    const extra=[68,141,219][quality];
    let n=0;
    active.length=0;
    middle.clear();
    for(const other of waiting){
      const {data,k,i,height,d2,batch,detailed}=other;
      const near=other.featured||detailed&&n<budget;
      if(!near&&other.fade>.5)continue;
      if(!near&&active.length-n>=extra){batch.add(i,k);continue}
      const outfit=other.visitor??other;
      const original=regions[outfit.i],key=outfit.k;
      const at=key/stride*3,identity=choices[outfit.i].looks,index=identity[at];
      other.friend=choices[i].friends[k/stride];
      const person=people[faces[index].build],style=identity[at+1];
      const lod=other.partner||other.featured&&d2<.81||n<fine&&d2<radius*radius&&height>196?0:1;
      const seed=original[key+19],staff=data[k+20]===5,stage=stages[i===6?0:i]??stages[0];
      const pick=frac(seed*17.792);
      const jewels=staff?5:pick<.164?0:pick<.436?1:pick<.61?2:pick<.743?3:4;
      const shades=!!identity[at+2];
      const filming=!other.partner&&!other.featured&&i!==5&&filmingAt(U,data,k);
      let actor;
      if(near){
        actor=close[n]??=participant(U);
        if(!actor.mesh.parent)group.add(actor.mesh);
        actor.select(person,index,lod,style,shades,seed,other.featured?.accessory??(other.featured?1:jewels));
        actor.record(person,filming?(i===6?0:i):-1);
        n++;
      }else{
        actor=middle.take(person,faces[index],style,shades,filming);
        if(!actor){batch.add(i,k);continue}
      }
      active.push(actor);
      actor.source=other;
      // Order changes with the view. Preserve arm inertia by the
      // person's immutable index, independent of the current mesh.
      const id=other.visitor?.id??(i<<20)+k;
      actor.history=previous.get(id)??{};
      current.set(id,actor.history);
      actor.person=person;
      const model=actor.mesh;
      if(near)veil(actor,other.fade);
      else model.visible=true;
      const h=original[key+3];
      model.position.fromArray(data,k);
      model.rotation.y=Math.atan2(data[k+5],data[k+4]);
      model.scale.set(h*(.91+.121*original[key+6]),h,h*(.899+.119*original[key+7]));
      actor.tone.fromArray(original,key+11);
      actor.tee.fromArray(original,key+8);
      actor.hair.fromArray(original,key+14);
      actor.accent.fromArray(original,key+21);
      actor.spill.fromArray(data,k+24);
      actor.shelter.fromArray(data,k+27);
      actor.show.fromArray(data,k+31);
      actor.key.set(stage.x-data[k],stage.y+1.641-data[k+1],stage.z-data[k+2]).normalize();
      const pattern=frac(seed*15.824),stamp=choices[outfit.i].prints[key/stride];
      const side=Number(frac(seed*5.761)>.508);
      actor.trousers.fromArray(denim[Math.floor(frac(seed*7.671)*8)]);
      const camp=person.cut===3,plain=person.cut===2||camp;
      const woven=pattern>(camp?.17:plain?.944:.856);
      actor.dye.set(staff||plain||pattern<.26?-1:stamp,staff||!woven?-1:stamp,seed,staff?3:side);
      if(other.featured?.id==='kit'){
        actor.trousers.set(.128,.142,.179);
        actor.dye.set(-1,-1,4.61,0);
      }
      if(other.featured?.id==='dre')actor.dye.set(11,-1,seed,0);
      if(other.featured?.id==='toni')actor.dye.set(-1,13,seed,0);
      if(i===5){
        actor.show.set(.693,.627,.55);
        actor.key.set(-data[k+5]*.72,.813,-data[k+4]*.72).normalize();
      }
    }
    middle.freeze();
    for(let i=n;i<close.length;i++)close[i].mesh.visible=false;
    waiting.length=0;
    count=active.length;
    group.visible=n>0;
  }
  // A stationary eye-level camera reuses its visibility list. Performance
  // and facial cues still advance once per displayed frame, after score().
  function animate(camera,sounds,terrain){
    const rhythm=danceClock(U);
    sound.play(camera,sounds,terrain,rhythm);
    const company=sounds?.company;
    if(company&&!U.motion.value)company.stop();
    const exchange=company&&U.motion.value&&company.update(camera,active,social,U.t.value);
    const cue=jobDelivery(walker?.world);
    if(social)social.call=exchange?.called?exchange.lines[0]:null;
    for(let i=0;i<count;i++){
      const actor=active[i];
      const args=action(actor.source,U,response,camera,rhythm,host);
      const session=actor.source.partner&&social?.current;
      actor.articulation?.set(0,0,0);
      if(session)engage(actor,args,camera,session);
      let wave=0;
      const {source}=actor;
      // Gate friends face the visitor, even if approached from behind.
      const partner=source.featured&&conversation?.people?.some(p=>p.id===source.featured.id);
      const speaking=source.featured&&cue?.speaker===source.featured.id&&!session;
      if(partner&&!session){
        const {mesh}=actor,{position}=mesh,visitor=conversation.people[0];
        const a=source.featured.yaw,d=Math.atan2(position.x-visitor.x,position.z-visitor.z)-a;
        const w=ease(conversation.weight);
        mesh.rotation.y=a+w*Math.atan2(sin(d),cos(d));
        args.look*=1-w;args.tilt*=1-w;args.notice=mix(args.notice,1,w);
        args.chat*=1-w;
      }
      if(speaking)args.chat=cue.hand;
      if(source.visitor)args.seed=regions[source.visitor.i][source.visitor.k+19];
      const welcome=source.featured&&source.featured.id===social?.welcome?.id;
      if(!args.still&&social?.enabled&&!social.current&&(source.d2<.504||welcome&&source.d2<3.9)&&
        Math.abs(args.bearing)<1.37&&!actor.device.visible){
        const age=welcome?walker.world.time-social.welcome.start:Infinity;
        wave=age<2.54?age:social.wave(source.visitor?.id??(source.i<<20)+source.k,args.time);
        if(wave>0&&wave<2.54){
          const w=ease(wave/.432)*ease((2.54-wave)/.82);
          args.notice=mix(args.notice,1,w);
          args.look=mix(args.look,args.bearing,w);
          args.tilt=mix(args.tilt,args.sightline,w);
          args.chat*=1-w;
        }
      }
      const line=exchange&&!partner&&!speaking&&aside(exchange,source,args);
      perform(actor,actor.person,people.curves,args,true);
      const {mesh,posture:p,source:{data,k,i:zone}}=actor;
      if(source.featured===mali&&zone===5)waitingPose(actor,args,session);
      if(source.featured?.id==='cj'&&zone===5)listenPose(actor,args,session);
      if(session)react(actor,args,session);
      else if(wave>0&&wave<2.54)recognize(actor,args,wave);
      if(line)speakAside(actor,line);
      if(speaking){
        deliver(actor,cue);
        p.head.x+=.055*cue.accent;
      }else if(partner&&cue)p.head.x+=.074*cue.nod;
      if(source.featured?.id==='nara'&&!session?.touch&&!session?.duet?.claps){
        actor.device.geometry=foldingFan(actor.person);
        actor.device.visible=true;
        p.sides[1].grip=.68;
        p.sides[1].point=0;
      }
      const c=actor.c=session||partner?cos(mesh.rotation.y):data[k+4];
      const s=actor.s=session||partner?sin(mesh.rotation.y):data[k+5];
      if(zone!==5||data[k+18]<.347&&!args.staff)yieldStep(actor,args,c,s);
      if(zone===6)slopeFeet(actor,args.stage,c,s);
      if(zone===5&&!args.staff)plant(actor,terrain,args,turns[k/stride]);
      const a=p.shift.x-.151*p.chest.z,b=p.shift.z+.151*p.chest.x;
      actor.centerX=mesh.position.x+mesh.scale.y*(a*c+b*s);
      actor.centerZ=mesh.position.z+mesh.scale.y*(b*c-a*s);
    }
    // Compute every torso before posing any arm. Proximity corrections
    // then agree even when sorting swaps the two dancers' drawing order.
    for(let i=0;i<count;i++){
      const actor=active[i];
      const {mesh,c,s}=actor;
      const height=mesh.scale.y;
      const space=actor.posture.space;
      space.length=0;
      for(let j=0;j<count;j++){
        if(i===j)continue;
        const other=active[j];
        const dx=(other.centerX-mesh.position.x)/height,dz=(other.centerZ-mesh.position.z)/height;
        if(dx*dx+dz*dz>.617)continue;
        const h=other.mesh.scale.y/height;
        const y=(other.mesh.position.y-mesh.position.y)/height+other.posture.shift.y*h;
        space.push(c*dx-s*dz,s*dx+c*dz,y,h);
      }
      solve(actor,actor.person,actor.posture,actor.history,U.t.value);
      if(actor.source.partner){
        meetPalm(actor,actor.person,social.current?.touch,-1);
        social.focus(actor,camera);
      }
      actor.measure?.(actor.person.bind);
    }
    middle.upload();
    social?.scan(camera,active,walker);
  }
  return {offer,update,animate,sound};
}
