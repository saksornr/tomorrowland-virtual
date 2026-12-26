// A call for help belongs to one patch of the island. The timer, cast and
// listeners all die together, even if a job takes over during an interaction.
import {T,random} from './model.js';
import {prop} from './props.js';
import {Markers} from './job-marker.js';
import {crewShirt} from './island-crew.js';
import {sites} from './incident-scenes.js';

const pause=60;
export function incidents(world){
  const {journey:j,field}=world,markers=new Markers(world,3);
  let run=null,finished={},seed=8118,cool=12,last=null,scan=0;
  const job=()=>world.byId.jobs?.running||world.byId.jobs?.current;
  const held=()=>world.byId.heat?.custody?.active;
  const playing=()=>world.byId.games?.current||world.byId.brawl?.ring?.active||world.byId.soakers?.match?.running;
  const blocked=()=>!j.walking||j.trial||world.player.down||held()||job()||playing()||
    world.byId.heat?.stars||world.byId.brawl?.fighting||world.guests?.social?.current;
  function finish(state,objective,save=true){
    if(!run)return;
    const {site,off,actors,props,loans,active}=run,{id,title}=site;
    run=null;last=id;cool=pause;
    for(const remove of off)remove();
    for(const p of actors){
      world.byId.brawl?.dismiss?.(p);
      world.byId.soakers?.forget?.(p);
      world.puppets.remove(p);
    }
    for(const [owner,key] of loans)owner.giveBack(key);
    for(const m of props)m.removeFromParent();
    markers.hide();markers.group.removeFromParent();
    // An E press can arrive before Journey's next proximity scan.
    if(world.offer?.incident)world.offer=null;
    const event={id,state,title,objective};
    if(state==='done'){
      finished[id]=(finished[id]??0)+1;
      event.reward=site.reward;
      world.pay(site.reward,title);
      world.sounds?.rally?.();
      const {x,z}=active;
      if(!world.reduced)world.byId.particles?.burst?.({kind:'star',x,z,y:field.floor(x,z)+.24,vy:.15,count:12});
    }else if(save)world.save();
    world.emit('incident',event);
    if(save)world.toast(objective+(event.reward?' +'+event.reward:''));
    world.request?.();
  }
  function start(site){
    const {id,title,x,z,venue}=site,roll=random(seed);
    seed=Math.floor(roll(1,4294967296));
    const control=world.byId.island?.control?.(venue)??'nimbus';
    const night=world.U.nightfall.value>.5;
    const r=run={site,off:[],actors:[],props:[],loans:[],time:0,marks:[],
      left:site.seconds+(control==='free'?8:control==='contested'?4:0),
      active:{id,title,objective:'',x,z,state:'started'}};
    world.parent.add(markers.group);
    function on(type,fn){r.off.push(world.on(type,fn))}
    function actor(x,z,look=crewShirt,guest=null){
      const p=world.puppets.spawn({face:night?19:8,seed:roll(),...guest,...look}).place(x,z,Math.PI);
      p.staff=p.crew=true;
      r.actors.push(p);
      return p;
    }
    function place(model,x,z,y=field.floor(x,z),angle=0){
      const m=typeof model==='string'?prop(world,model,false):new T.Mesh(model,world.material);
      m.position.set(x,y,z);m.rotation.y=angle;
      world.parent.add(m);r.props.push(m);
      return m;
    }
    function step(objective,target=site,marks=[target]){
      const state=r.active.objective?'step':'started';
      r.active={id,title,state,objective,x:target.x,z:target.z};
      r.marks=marks.map(p=>({x:p.x,z:p.z,radius:p.radius??.14,hue:p.hue??'event'}));
      markers.show(r.marks,j);
      world.sounds?.contact?.('clap',0,.18,1);
      world.emit('incident',{id,title,state,objective});
    }
    const gone=()=>finish('gone','The crew took over');
    const fail=text=>finish('failed',text);
    const interrupt=e=>{if(e.state==='started')gone()};
    on('job',interrupt);on('game',interrupt);
    for(const name of ['grabbed','busted','down'])on(name,()=>fail('Help cut short'));
    const helper=actor(x+site.dx,z+(site.dz??.06));
    helper.act=(m,pivot)=>{
      pivot(3,1,-.129,.749,0,2.31,0,-.44);
      pivot(4,3,-.131,.59,0,.66,0,world.reduced?0:.33*Math.sin(r.time*4));
      pivot(5,4,-.131,.419,-.017,.06);
    };
    r.scene=site.setup({world,j,site,r,roll,actor,place,on,step,fail,night,control,
      done:()=>finish('done',site.result)});
    world.save();
  }
  function update(dt){
    if(!run){
      cool=Math.max(0,cool-dt);
      if(cool&&!last||(scan-=dt)>0)return;
      scan=.4;
      const d=s=>world.distance(s);
      if(last&&d(sites.find(s=>s.id===last))>3.6)last=null;
      if(cool||blocked())return;
      let near=null,range=2.85;
      for(const site of sites){
        const gap=d(site);
        if(gap<range&&site.id!==last&&Math.abs(j.y-field.floor(site.x,site.z))<.73){
          near=site;range=gap;
        }
      }
      if(near)start(near);
      return;
    }
    const r=run;
    if(job()||playing()||!j.walking||j.trial)return finish('gone','The crew took over');
    if(held()||world.player.down)return finish('failed','Help cut short');
    if(world.distance(r.site)>3.6)return finish('gone','You left the crew behind');
    r.time+=dt;r.left-=dt;
    if(r.left<=0)return finish('failed',r.site.miss);
    const p=r.actors[0];
    p.face(j,dt);p.time+=dt;
    r.scene.update?.(dt);
    if(run)markers.show(r.marks,j);
  }
  function offer(){
    if(!run||!j.walking||j.air||held()||job()||world.player.down)return null;
    const r=run,o=r.scene.offer?.();
    if(!o)return null;
    const {active}=r;
    return {label:o.label+' · '+Math.ceil(r.left)+'s',distance:o.distance,priority:1.1,incident:true,
      use(){if(run===r&&active===r.active&&!held()&&!job())r.scene.offer?.()?.use()}};
  }
  return {
    id:'incidents',update,offer,
    warm(){
      if(!markers.items.length){markers.build();markers.group.removeFromParent()}
      return markers.group;
    },
    get active(){return run?.active??null},
    get busy(){return !!run},
    ledger:()=>({finished:{...finished},total:Object.values(finished).reduce((a,b)=>a+b,0)}),
    blips(){
      const a=run?.active;
      return a?[{x:a.x,z:a.z,label:a.title+' · '+a.objective,color:'#ff7fb0',size:1.6}]:[];
    },
    leave(){finish('gone','The crew took over',false)},
    save(){return {finished:{...finished},seed,cool:run?pause:cool,last:run?.site.id??last}},
    load(data){
      finish('gone','The crew took over',false);
      finished={};scan=0;
      for(const {id} of sites){
        const n=data?.finished?.[id];
        if(Number.isSafeInteger(n)&&n>0&&n<1e9)finished[id]=n;
      }
      seed=Number.isInteger(data?.seed)&&data.seed>0&&data.seed<=0xffffffff?data.seed:8118;
      cool=Number.isFinite(data?.cool)&&data.cool>=0&&data.cool<=pause?data.cool:12;
      last=sites.some(s=>s.id===data?.last)?data.last:null;
    }
  };
}
