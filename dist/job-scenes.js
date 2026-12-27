// Scenes that need live actors, clues or equipment. All controls use the
// ordinary movement stick, choices and interaction prompt.
import {clamp} from './model.js';
import {side} from './job-rules.js';
import {SwitchHandle} from './props.js';
import {ports} from './routes.js';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ring=(p,hue='job',radius=.16)=>({x:p.x,z:p.z,hue,radius});
const use=(label,distance,action)=>({label,distance,priority:2,use:action});
const ashore=(j,p,r=.36)=>j.walking&&gap(j,p)<r;
const route=(run,points)=>{
  const nav=run.world.byId.heat;
  return points.flatMap((p,i)=>{
    if(!i)return [p];
    const path=nav?.route?.(run.where(points[i-1]),run.where(p));
    return path?.points.slice(1).map(q=>[q.x,q.z])??[p];
  });
};

export const scenes={
  // The radar only gets you into range. Bearings and metres are sufficient
  // to find the source with the audio off.
  tune(run,d){
    const start=run.where(d.at),source=run.where(d.of);
    let live=false,done=false;
    return {
      get target(){return !live?start:gap(run.me,source)<.6?source:null},
      get marks(){return this.target?[ring(this.target)]:[]},
      get objective(){
        if(!live)return d.text;
        const j=run.me,angle=side(j,source.x,source.z);
        if(gap(j,source)<.36)return d.verb;
        return d.signal+' · '+Math.ceil(gap(j,source)*8)+' m · '+(Math.abs(angle)<.28?'straight ahead':angle>0?'turn left':'turn right');
      },
      get progress(){return live?clamp(1-gap(run.me,source)/gap(start,source)):0},total:1,
      enter(){run.put(d.prop,source.x,source.z);run.carry('recorder')},
      offer(j){
        if(!live||!ashore(j,source))return null;
        return use(d.verb,gap(j,source),()=>{done=true});
      },
      update(){
        if(!live&&ashore(run.me,start,.45))live=true;
        return done;
      }
    };
  },

  // Each switch changes a different combination of outputs. The prompt
  // names the affected lamps before a press. Flipping twice undoes it.
  circuit(run,d){
    const posts=d.items.map(p=>run.where(p)),names='ABCD';
    const handles=posts.map((_,i)=>new SwitchHandle(i));
    let lights=d.start??0,dirty=true;
    const label=mask=>posts.map((p,i)=>mask&1<<i?names[i]:'').join('');
    const circuit={text:d.text,letters:names.slice(0,posts.length),lit:label(lights),goal:label(d.goal)};
    // A switch can power several lamps, even ones across the plaza.
    // Work back from the goal once. There are at most 16 combinations.
    // The route shows one useful stop. All the switches remain playable.
    const distance=new Int8Array(1<<posts.length).fill(-1),queue=[d.goal];
    distance[d.goal]=0;
    for(const state of queue)for(const change of d.links){
      const next=state^change;
      if(distance[next]!==-1)continue;
      distance[next]=distance[state]+1;
      queue.push(next);
    }
    const nearest=j=>posts.map((p,i)=>({i,far:gap(j,p)})).sort((a,b)=>a.far-b.far)[0];
    return {
      circuit,posts,
      get objective(){return d.text+' · lit '+(circuit.lit||'none')+' · want '+circuit.goal},
      get target(){
        if(lights===d.goal)return null;
        return posts.find((p,i)=>distance[lights^d.links[i]]===distance[lights]-1);
      },
      get marks(){return posts.map((p,i)=>ring(p,lights&1<<i?'game':'danger'))},
      enter(){
        for(const p of posts){
          p.mesh=run.put('lever',p.x,p.z);
          p.y=p.mesh.position.y;
        }
      },
      frame(){
        if(!dirty)return;
        dirty=false;
        for(const [i,p] of posts.entries()){
          p.mesh.geometry=handles[i].geometry(!!(lights&1<<i),run.world.time,run.world.reduced);
          if(handles[i].moving)dirty=true;
        }
      },
      leave(){for(const h of handles)h.dispose()},
      offer(j){
        const {i,far}=nearest(j);
        if(lights===d.goal||!j.walking||far>.38)return null;
        const action=use(names[i]+' · flip '+label(d.links[i]).split('').join(' + '),far,()=>{
          if(lights===d.goal||run.data!==d||gap(j,posts[i])>.38)return;
          handles[i].flip(run.world.time,run.world.reduced);dirty=true;
          lights^=d.links[i];circuit.lit=label(lights);
          run.world.emit('switch',{x:posts[i].x,z:posts[i].z});
          // A second input can arrive before the next simulation tick.
          // The objective and route must agree with the lamps immediately.
          run.refresh();
        });
        // The player may choose a different handle from the route.
        action.switchPost=posts[i];
        return action;
      },
      update:()=>lights===d.goal
    };
  },

  // The lookouts only recognise movement. Red means freeze. A working
  // disguise survives a look, but never a collision.
  sneak(run,d){
    const goal=run.where(d.to);
    let alarm=0,elapsed=0;
    const eyes=d.eyes.map(([x,z])=>({x,z,watch:false}));
    const s={target:goal,strict:true,cargo:1,marks:[ring(goal)],
      get objective(){
        if(s.bump)return 'Step away from the lookout';
        if(s.hidden)return 'In disguise · '+d.text;
        return s.seen?'Freeze in the red ring':d.text;
      },
      enter(){
        if(d.prop)run.carry(d.prop);
        for(const p of eyes){
          p.actor=run.spawn('nimbus',p.x,p.z);
          p.mark=ring(p,'side',d.reach??.92);s.marks.push(p.mark);
        }
      },
      update(dt){
        elapsed+=dt;
        s.hidden=run.world.byId.heat?.awareness?.disguised>0;
        s.seen=false;
        let bump=false;
        for(const [i,p] of eyes.entries()){
          p.watch=(elapsed+i*2.4)%6>3.4;
          p.actor.gesture=p.watch?'fold':'phone';
          p.mark.hue=p.watch?'danger':'side';
          const distance=gap(run.me,p);
          if(distance<.15)bump=true;
          if(p.watch&&distance<p.mark.radius&&!s.hidden)s.seen=true;
        }
        s.bump=bump;
        alarm=clamp(alarm+dt*(bump?1:s.seen&&run.me.speed>.04?.65:-.5));
        s.cargo=1-alarm;
        if(alarm>=1)return 'The lookout recognised you';
        return ashore(run.me,goal);
      },
      leave(){for(const p of eyes)run.dismiss(p.actor)}
    };
    return s;
  },

  // Follow the company on stage. Only the current pool of light counts.
  // Moving off the stage between cues is fine.
  marks(run,d){
    const pads=d.items.map(p=>run.where(p));
    let n=0;
    return {total:d.order.length,get progress(){return n},
      get objective(){return d.text+' · '+d.names[d.order[n]]},
      get target(){return pads[d.order[n]]},
      get marks(){return pads.map(p=>ring(p,p===this.target?'job':'side',.23))},
      enter(){for(const p of pads)run.put(d.prop??'star',p.x,p.z)},
      update(){
        if(ashore(run.me,this.target,.22)){
          const line=d.each?.[n];n++;
          if(line)run.talk.say([line],{radio:true});
        }
        return n===d.order.length;
      }
    };
  },

  // Suitcases have changed hands. Both owners and their belongings are
  // visible. Asking the wrong person gives a more specific clue.
  identify(run,d){
    const area=run.where(d.at);
    let found=false,hint=false;
    const people=d.people.map(([id,x,z,prop])=>({id,x,z,prop}));
    const owner=people.find(p=>p.id===d.who);
    // Once someone points out the owner, the route, ring and prompt all
    // follow that lead. A second press cannot repeat the same wrong guess.
    return {get objective(){return hint?d.hint:d.text},
      get target(){return hint?owner:gap(run.me,area)>3?area:null},
      get marks(){return (hint?[owner]:people).map(p=>ring(p,'job',.1))},
      enter(){
        for(const p of people){
          p.actor=run.spawn(p.id,p.x,p.z);p.actor.carry(p.prop);
        }
      },
      offer(j){
        let near;
        for(const p of people){
          if(hint&&p!==owner||!ashore(j,p,.32))continue;
          if(!near||gap(j,p)<gap(j,near))near=p;
        }
        if(!near||found)return null;
        return use('Ask '+near.actor.name,gap(j,near),()=>{
          if(near.id===d.who)found=true;
          else{hint=true;run.world.toast(d.hint)}
        });
      },
      update:()=>found,
      leave(){for(const p of people)run.dismiss(p.actor)}
    };
  },

  // Run the launch through the floating handoff, then dock. A missed
  // buoy stays available. Returning to either quay gives a fresh launch.
  ferry(run,d){
    const from=ports[d.from],to=ports[d.to],buoy=run.where(d.at);
    let sent=false;
    return {total:2,get progress(){return +sent},
      get target(){return run.me.mode==='boat'?sent?{x:to.bx,z:to.bz,sea:true}:{...buoy,sea:true}:sent?to:from},
      get objective(){
        if(run.me.mode==='boat')return sent?'Dock at '+to.name:'Steer through the gold buoy';
        return sent?'Land at '+to.name:'Board the launch at '+from.name;
      },
      get marks(){return [ring(this.target,'job',run.me.mode==='boat'?1.2:.25)]},
      enter(){this.buoy=run.put('buoy',buoy.x,buoy.z);this.buoy.position.y=.02},
      update(){
        if(!sent&&run.me.mode==='boat'&&gap(run.me,buoy)<1.35){
          sent=true;this.buoy.visible=false;run.talk.say([d.line],{radio:true});
        }
        return sent&&ashore(run.me,to,1.2);
      }
    };
  },

  // A chain of walkers follows the leader's actual track. Tag never takes
  // a straight shortcut through a stall. Stragglers can catch up at a bend.
  procession(run,d){
    const path=d.route.map(p=>run.where(p)),people=[];
    let wait=0,n=0;
    const s={total:path.length,get progress(){return n},cargo:1,strict:true,
      get target(){return wait>1?people.at(-1):path[n]},
      get marks(){return [ring(path[n]),...(d.sprays??[]).map(p=>ring(run.where(p),'danger',.48))]},
      get objective(){return wait>1?'Go back for the tail of the line':d.text},
      enter(){
        for(const [id,x,z] of d.people){
          const a=run.spawn(id,x,z);
          a.after=people.at(-1)??run.me;a.pace=.38;
          if(d.prop)a.carry(d.prop);
          people.push(a);
        }
        for(const [x,z] of d.sprays??[])run.put('cone',x,z);
      },
      update(dt){
        const far=gap(run.me,people.at(-1));
        wait=far>1.65?wait+dt:0;
        if(wait>10)return 'The line split up';
        if(d.sprays?.some(p=>[run.me,...people].some(a=>gap(a,run.where(p))<.48))){
          s.cargo=clamp(s.cargo-dt*.36);
          if(!s.cargo)return 'The sprinklers got the lanterns';
        }
        if(ashore(run.me,path[n],.35)&&far<1.3){
          const line=d.each?.[n];n++;
          if(line)run.talk.say([line],{radio:true});
        }
        return n===path.length;
      },
      leave(){for(const a of people)run.dismiss(a)}
    };
    return s;
  },

  // A new strand runs between pins. Leave the newest one clear to
  // walk away from the pin, then test the full length of older strands.
  weave(run,d){
    const path=d.route.map(p=>run.where(p)),laid=[];
    let next=0,previous=null;
    const crossed=(j,p,q)=>{
      const dx=q.x-p.x,dz=q.z-p.z;
      const f=clamp(((j.x-p.x)*dx+(j.z-p.z)*dz)/(dx*dx+dz*dz));
      return Math.hypot(j.x-p.x-f*dx,j.z-p.z-f*dz)<.12;
    };
    const s={total:path.length,progress:0,strict:true,objective:d.text,
      get target(){return path[next]},
      get marks(){return path.slice(next).map((p,i)=>ring(p,i?'side':'job',.22))},
      enter(){
        for(const p of path)run.put(d.prop,p.x,p.z);
        run.carry(d.thread);
      },
      update(){
        const j=run.me;
        if(!j.walking)return false;
        if(ashore(j,path[next],.24)){
          const p=path[next];
          if(previous){
            const h=Math.atan2(p.x-previous.x,p.z-previous.z);
            const n=Math.ceil(gap(p,previous)/.5);
            for(let i=1;i<n;i++){
              const f=i/n;
              run.put('gem',previous.x+(p.x-previous.x)*f,previous.z+(p.z-previous.z)*f,{angle:h});
            }
          }
          laid.push(p);previous=p;s.progress=++next;
        }else{
          for(let i=1;i<laid.length-1;i++)if(crossed(j,laid[i-1],laid[i]))return 'You crossed an old stitch';
        }
        return next===path.length;
      }
    };
    return s;
  },

  // Mirror a rehearsal partner across the centre line. A missed mark
  // pauses the partner there, so the move can be read without a timer.
  mirror(run,d){
    const path=d.route.map(p=>run.where(p));
    let who,next=0;
    const s={total:path.length,progress:0,strict:true,
      get objective(){return who?.route?d.text:'Match the opposite gold mark'},
      get target(){const p=path[next];return {x:2*d.axis-p.x,z:p.z}},
      get marks(){return [ring(s.target),ring(path[next],'side')]},
      enter(){
        who=run.spawn(d.who,...d.route[0]);
        who.gesture='cheer';
      },
      update(){
        if(!who.route&&ashore(run.me,s.target,.3)){
          s.progress=++next;
          if(next===path.length)return true;
          who.walk([d.route[next]],.35);
        }
        return false;
      },
      leave(){run.dismiss(who)}
    };
    return s;
  },

  // Read a witness statement, then decide which detail contradicts it.
  // Unlike a route this is a puzzle, with a fresh clue on a wrong guess.
  deduce(run,d){
    let solved=false;
    const at=run.where(d.at);
    const s={objective:d.text,marks:[ring(at)],
      get target(){return gap(run.me,at)>.45?at:null},
      get options(){return s.target||solved?null:d.answers.map(([label])=>({label}))},
      choose(i){
        if(!s.options?.[i])return false;
        const [,hint]=d.answers[i];
        if(hint)s.objective=hint;
        else solved=true;
        return true;
      },
      offer(j){
        if(!j.walking||!s.options)return null;
        const i=Math.min(d.answers.length-1,Math.floor((side(j,at.x,at.z)/Math.PI+1)*d.answers.length/2));
        return use(d.answers[i][0]+' (turn to choose)',0,()=>s.choose(i));
      },
      update:()=>solved
    };
    return s;
  },

  // A rolling soundcheck. Either horn can trigger the microphone. The
  // push button beside it also works if the loan is gone after a reload.
  soundcheck(run,d){
    const from=run.where(d.from),mic=run.where(d.to);
    let sent=false;
    const s={strict:true,
      get objective(){
        if(run.me.riding)return 'Drive to the mic. Sound the horn in the ring';
        return 'Borrow the test cart or press the button at the mic';
      },
      get target(){return run.me.riding||!run.lent||gap(run.me,mic)<gap(run.me,from)?mic:run.lent},
      get marks(){return [ring(mic,'game',.65),...(run.lent&&!run.me.riding?[ring(run.lent)]:[])]},
      enter(){
        run.put('speaker',mic.x,mic.z);
        if(!run.me.riding)run.lend('cart',from,-Math.PI/2);
        run.listen('horn',e=>{if(run.me.ride===e.vehicle&&gap(run.me,mic)<.65)sent=true});
      },
      offer(j){
        if(ashore(j,mic))return use('Test the mic',gap(j,mic),()=>{sent=true});
        const ride=run.world.byId.vehicles?.offer?.(j);
        return ride&&ride.vehicle===run.lent?{...ride,priority:1.5}:null;
      },
      update:()=>sent
    };
    return s;
  },

  // Carry the aerial together. Bo walks the rail. The other end must
  // stay beside him, with some slack on corners and a visible condition bar.
  span(run,d){
    const path=route(run,d.route);
    let who,done=false,ready=false;
    const s={strict:true,cargo:1,
      get objective(){return !ready?'Meet Bo at the aerial':s.cargo<.6?'Catch up with Bo. Mind the aerial':d.text},
      get target(){return {x:who.x,z:who.z+d.offset}},
      get marks(){return [ring(s.target,'job',.32)]},
      enter(){
        who=run.spawn('bo',...path[0]);who.carry('cable');run.carry('cable');
        if(gap(run.me,s.target)<.8)start();
      },
      update(dt){
        const far=gap(run.me,s.target);
        if(!ready){
          if(far>=.8)return false;
          start();
        }
        s.cargo=clamp(s.cargo+dt*(far>1?-.21:.17));
        if(!s.cargo)return 'The aerial came loose';
        return done&&ashore(run.me,s.target,.45);
      },
      leave(){run.dismiss(who)}
    };
    function start(){ready=true;who.walk(path,.24,()=>{done=true})}
    return s;
  },

  // A ferry rolling against the quay floods alternate sides. Signal a
  // clear lane in person. Once sent, the team has priority until ashore.
  evacuate(run,d){
    const posts=[{x:-.48,z:15.35},{x:.48,z:15.35}],people=[];
    let clock=0,lane=0,sent=false,safe=0;
    const s={total:d.party.length,get progress(){return safe},
      get objective(){
        if(sent)return 'Meet '+d.name+' on dry land';
        return 'Signal '+d.name+' down the dry '+(lane?'right':'left')+' lane';
      },
      get target(){return sent?{x:0,z:12.4}:posts[lane]},
      get marks(){return sent?[ring(s.target)]:posts.map((p,i)=>ring(p,i===lane?'game':'danger',.3))},
      enter(){
        for(const [i,id] of d.party.entries()){
          const a=run.spawn(id,0,16.55+i*.28);
          a.carry(d.prop);people.push(a);
        }
        for(const p of posts)run.put('flag',p.x,p.z);
      },
      offer(j){
        if(sent||!ashore(j,posts[lane],.42))return null;
        return use('Signal the all-clear',gap(j,posts[lane]),()=>{
          sent=true;
          const x=posts[lane].x;
          for(const a of people)a.walk([[x,15.35],[x,13.94],[0,12.4]],.42,()=>{safe++});
        });
      },
      update(dt){
        if(!sent){
          clock+=dt;
          if(clock>6){
            clock=0;
            run.world.emit('splash',{...posts[lane],speed:.4});lane=1-lane;
          }
        }
        return sent&&safe===people.length&&ashore(run.me,s.target,.45);
      },
      leave(){for(const a of people)run.dismiss(a)}
    };
    return s;
  },

  // The porters take the marked road, with or without you. Clear fallen
  // crates ahead of the lead cart before the load hits them.
  convoy(run,d){
    const path=route(run,d.route);
    const carts=[],obstacles=d.blocks.map(p=>run.where(p));
    let done=false;
    const s={strict:true,cargo:1,total:obstacles.length,progress:0,
      get objective(){return s.progress===s.total?'Stay with the last cart':d.text},
      get target(){return obstacles.find(p=>!p.clear)??carts.at(-1)?.actor},
      get marks(){return obstacles.filter(p=>!p.clear).map(p=>ring(p,'danger',.29))},
      enter(){
        for(const p of obstacles)p.mesh=run.put('crate',p.x,p.z);
        for(const [i,id] of ['arun','bo'].entries()){
          const actor=run.spawn(id,...path[0]);
          actor.gesture='push';actor.pause=i*3;
          actor.walk(path,.29,()=>{if(i)done=true});
          carts.push({actor,cart:run.put('trolley',actor.x,actor.z)});
        }
      },
      offer(j){
        const p=obstacles.find(p=>!p.clear&&ashore(j,p,.43));
        return p&&use('Lift the crate',gap(j,p),()=>{p.clear=true;run.drop(p.mesh);s.progress++});
      },
      update(){
        for(const {actor,cart} of carts){
          const h=actor.puppet.heading;
          run.move(cart,actor.x-.13*Math.sin(h),actor.z-.13*Math.cos(h),h);
          for(const p of obstacles)if(!p.clear&&gap(p,actor)<.39)return 'A cart hit a crate';
        }
        return done&&s.progress===s.total&&gap(run.me,carts.at(-1).actor)<.6;
      },
      leave(){for(const {actor} of carts)run.dismiss(actor)}
    };
    return s;
  }
};
