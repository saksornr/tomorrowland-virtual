// What an opponent does next. Everybody keeps some distance, waits for a
// turn, shows the blow that is coming, blocks what they can see and runs
// out of breath.
import {PI,clamp,mix,sin,cos} from './model.js';
import {bearing} from './brawl-fighter.js';

const angle=a=>Math.atan2(sin(a),cos(a));
// Style of an opponent. weights choose the opening blow, reach is how many
// blows follow each other, tempo scales the pauses between attacks.
export const styles={
  brawler:{open:{jab:3,cross:3,haymaker:2},chain:['cross','hook'],most:2,tempo:1,block:.3,dodge:.08,taunt:.22},
  jabber:{open:{jab:6,cross:1},chain:['jab','cross','jab','hook'],most:4,tempo:.72,block:.3,dodge:.32,taunt:.12},
  wall:{open:{cross:3,gut:2,uppercut:1},chain:['cross','uppercut'],most:2,tempo:1.25,block:.8,dodge:0,taunt:.1},
  swinger:{open:{haymaker:5,hook:2},chain:['haymaker','hook'],most:2,tempo:1.15,block:.15,dodge:.05,taunt:.35},
  dancer:{open:{jab:2,gut:3,hook:2},chain:['hook','cross','uppercut'],most:3,tempo:.85,block:.2,dodge:.6,taunt:.4},
  champion:{open:{jab:4,cross:2,gut:2,haymaker:1},chain:['cross','hook','uppercut','gut','jab'],most:4,tempo:.7,block:.6,dodge:.4,taunt:.12},
  guard:{open:{jab:2,cross:3,gut:1},chain:['cross','hook'],most:3,tempo:.95,block:.55,dodge:.12,taunt:.05}
};
const choices=Object.keys(styles).slice(0,5);
export const styleFor=seed=>choices[Math.floor(Math.abs(sin(seed*12.9898)*43758.5453)%1*choices.length)];

function pick(weights,roll){
  let total=0;
  for(const k in weights)total+=weights[k];
  roll*=total;
  for(const k in weights)if((roll-=weights[k])<=0)return k;
  return Object.keys(weights)[0];
}

export class Mind{
  constructor(fighter){
    this.fighter=fighter;
    this.style=styles[fighter.style]??styles.brawler;
    this.drift=0;this.turning=0;
    this.plan=null;       // null, 'attack', 'recover', 'rest', 'gloat'
    this.time=0;
    this.cool=fighter.scene.random(.35,1.1);
    this.left=0;this.follow=0;
    this.stuck=0;this.detour=0;this.way=1;
    this.answer=-1;       // seconds until a planned block or dodge
    this.pressed=0;
  }
  // The other side starts a blow. See it, or do not.
  warn(attacker){
    const f=this.fighter,{scene}=f;
    if(f.busy||f.tired||this.answer>=0)return;
    const d=f.distance(attacker);
    if(d>.3)return;
    const seen=cos(bearing(f,attacker)-f.body.heading)>.3;
    if(!seen)return;
    const {def,slow,charge}=attacker.move;
    const lead=def.hit*slow;
    // The more often somebody is hit, the more careful they get.
    const care=clamp(this.style.block*(.35+.85*f.skill)+.1*this.pressed);
    const step=this.style.dodge*(.4+.8*f.skill)*(charge>.4?1.6:1);
    const roll=scene.random();
    if(roll<step){this.answer=Math.max(0,lead-.13);this.reply='dodge'}
    else if(roll<step+care){this.answer=Math.max(0,lead-scene.random(.05,.26));this.reply='block'}
  }
  think(dt){
    const f=this.fighter,{scene,body,stance}=f,foe=f.target;
    this.time+=dt;this.cool-=dt;
    stance.wantGuard=1;
    if(this.answer>=0){
      this.answer-=dt;
      if(this.answer<0&&!f.busy){
        const away=bearing(foe??f,f);
        if(this.reply==='block'){f.wantBlock(true);f.blockHeld=scene.random(.35,.75)}
        else if(foe){
          const side=scene.chance(.5)?1:-1,a=away+PI+side*scene.random(.7,1.5);
          f.dodge(-sin(a+PI)*1,-cos(a+PI)*1);
        }
      }
    }
    if(f.blocking){
      f.blockHeld-=dt;
      if(f.blockHeld<=0)f.wantBlock(false);
    }
    if(!foe){this.interrupt();this.stand(dt);return}
    if(f.stun>0||f.down){this.stand(dt);return}
    const d=f.distance(foe),turn=angle(bearing(f,foe)-body.heading);
    if(!f.move)body.heading=body.yaw=angle(body.heading+clamp(turn,-8.5*dt,8.5*dt));
    if(f.move||stance.track&&!stance.track.hit&&stance.track.name!=='settle'){
      this.stand(dt);
      // Keep the turn until contact or a miss, even if the target falls
      // during the wind-up. Only a finished blow can chain into another.
      if(!f.move?.done)return;
    }
    if(this.plan==='recover')this.interrupt();
    if(foe.down){
      this.quit();
      if(this.plan!=='gloat'){this.plan='gloat';this.left=scene.random(.2,.9)}
      this.left-=dt;
      if(this.left<0&&d<1.2&&!stance.track){stance.play(scene.chance(.5)?'wide':'beckon');this.left=scene.random(2.5,5)}
      this.keep(foe,.42,dt,.12);
      return;
    }
    if(this.plan==='gloat')this.plan=null;
    if(f.breath<16&&this.plan!=='rest'){this.quit();this.plan='rest';this.left=scene.random(1.7,2.6);this.puffed=false}
    if(this.plan==='rest'){
      this.left-=dt;
      if(d>.24&&!this.puffed&&!stance.track){this.puffed=true;stance.play('pant')}
      if(!stance.track)this.keep(foe,.36,dt,.17);
      if(this.left<0||f.breath>62)this.plan=null;
      return;
    }
    if(this.plan==='attack'){this.press(foe,d,dt);return}
    // Waiting for a turn: walk around the opponent at a safe distance.
    const crowd=scene.count(foe);
    const radius=crowd>1?.32:.225;
    const goal=scene.angle(foe,this,dt);
    const gx=foe.x+sin(goal)*radius,gz=foe.z+cos(goal)*radius;
    const dx=gx-f.x,dz=gz-f.z,far=Math.hypot(dx,dz);
    if(d>.62)this.run(foe,dt);
    else this.step(dx,dz,far>.02?clamp(far*2.6,.05,.19):0,dt);
    if(this.cool<0&&d<.62){
      if(scene.turn(foe,f)){
        this.plan='attack';this.time=0;
        this.follow=1+Math.floor(scene.random(0,this.style.most*(.35+.75*f.skill)+.35));
        this.first=true;
      }else{
        this.cool=scene.random(.25,.6);
        if(!stance.track&&scene.chance(this.style.taunt*.35))stance.play(scene.chance(.6)?'beckon':'wide');
      }
    }
  }
  press(foe,d,dt){
    const f=this.fighter,{scene,stance}=f;
    if(f.move){
      // The next blow of the series starts in the recovery of this one.
      const {def}=f.move;
      if(this.follow>0&&!f.tired&&d<.24&&stance.local()>=def.chain+.03+.12*(1-f.skill)&&f.move.done)this.swing();
      return;
    }
    if(this.follow<=0||this.time>3.2||f.tired){this.quit();return}
    if(d>.172){
      if(d>.62)this.run(foe,dt);
      else this.step(foe.x-f.x,foe.z-f.z,d>.3?.3:.205,dt);
      return;
    }
    this.stand(dt);
    if(cos(bearing(f,foe)-f.body.heading)>.86)this.swing();
  }
  swing(){
    const f=this.fighter,{scene}=f;
    const name=this.first?pick(this.style.open,scene.random()):this.style.chain[Math.floor(scene.random(0,this.style.chain.length-.001))];
    // A beginner winds up for so long that anybody could see it coming.
    const base=name==='haymaker'?3.9:name==='uppercut'?2.1:2.7;
    const slow=(this.first?1:.74)*mix(base,base*.56,f.skill);
    const charge=name==='haymaker'?scene.random(.35,.5+.5*f.skill):0;
    this.first=false;this.follow--;
    f.strike(name,{slow:Math.max(1,slow),charge});
  }
  // A brief stagger cancels the combination but keeps the turn until
  // the flinch ends. Otherwise a new opponent can jump in on every hit.
  get hasTurn(){return this.plan==='attack'||this.plan==='recover'}
  stagger(){this.plan=this.hasTurn?'recover':null}
  // A stun or fall already imposes recovery time.
  interrupt(){
    if(!this.hasTurn)return;
    this.plan=null;
    this.fighter.scene.yield(this.fighter);
  }
  quit(){
    if(this.plan!=='attack')return;
    this.interrupt();
    this.cool=this.style.tempo*this.fighter.scene.random(.7,1.7)*(1.5-.8*this.fighter.skill);
  }
  stand(dt){this.fighter.body.strafe(0,0,0,dt)}
  // Stay at about a distance.
  keep(foe,radius,dt,pace){
    const f=this.fighter,d=f.distance(foe)||.001,k=clamp((radius-d)*9,-1,1);
    this.step((f.x-foe.x)/d*k,(f.z-foe.z)/d*k,Math.abs(k)>.12?pace:0,dt);
  }
  // Guard strides in any direction, sidestepping what is in the way.
  step(dx,dz,pace,dt){
    const {body,scene}=this.fighter;
    const n=Math.hypot(dx,dz)||1;dx/=n;dz/=n;
    if(this.detour>0){
      this.detour-=dt;
      const s=this.way*.95,c=.3;
      [dx,dz]=[dx*c-dz*s,dx*s+dz*c];
    }
    const moved=body.strafe(dx,dz,pace,dt);
    this.stuck=pace>.05&&moved<pace*dt*.22?this.stuck+dt:Math.max(0,this.stuck-dt);
    if(this.stuck>.35){this.stuck=0;this.detour=scene.random(.35,.8);this.way=scene.chance(.5)?1:-1}
  }
  run(goal,dt,pace=.46){
    const f=this.fighter,{body,stance}=f;
    stance.wantGuard=0;
    travel(this,body,goal,pace,dt,f.scene);
  }
}
// Head for a point with collision, trying another way around when stuck.
export function travel(state,body,goal,pace,dt,scene){
  let dx=goal.x-body.x,dz=goal.z-body.z;
  const n=Math.hypot(dx,dz)||1;dx/=n;dz/=n;
  if(state.detour>0){
    state.detour-=dt;
    const a=state.way*1.25,s=sin(a),c=cos(a);
    [dx,dz]=[dx*c-dz*s,dx*s+dz*c];
  }
  const moved=body.move(dx,dz,Math.min(pace,n*4+.03),dt);
  state.stuck=moved<pace*dt*.25&&n>.06?(state.stuck||0)+dt:Math.max(0,(state.stuck||0)-dt*.5);
  if(state.stuck>.4){
    state.stuck=0;state.tries=(state.tries||0)+1;
    state.detour=.35+.25*Math.min(6,state.tries);state.way=scene.chance(.5)?1:-1;
  }
  return n;
}
