import {PI,Batch,lit} from './model.js';
import {lightField} from './lighting.js';
import {decoy} from './job-rules.js';

const use=(world,spot,reach,label,action)=>{
  const distance=world.distance(spot);
  return distance<=reach?{distance,label,use:action}:null;
};

// Keep the handle under the player's hands. Progress comes from walking,
// never from holding the button or waiting next to the trolley.
function cart({world,j,site,place,step,done}){
  const {x,z}=site,goal={x:x+.94,z},trolley=place('trolley',x,z);
  place('flag',goal.x,z-.16);place('cone',x-.15,z-.16);
  const handle={x:x-.13,z};
  let pushing=false;
  step('Release the brake by the handle',handle);
  return {
    offer:()=>!pushing&&use(world,handle,.27,'Release brake',()=>{
      pushing=true;step('Walk behind the cart toward the flag',goal);
    }),
    update(){
      if(!pushing||j.air||Math.abs(j.z-z)>.17)return;
      const next=j.x+.13,p=trolley.position;
      if(next>p.x&&next<p.x+.23){
        p.x=Math.min(goal.x,next);p.y=world.field.floor(p.x,z);
        if(p.x>=goal.x-.01)done();
      }
    }
  };
}

function soundcheck({world,r,site,place,step,done,fail,night,roll}){
  const {x,z}=site,box=place('amp',x,z);
  const speakers=[-.15,.15].map(d=>place('speaker',x+d,z));
  const period=night?2.6:2.2,shift=roll(0,period);
  let channel=0,last=-1,quiet=false;
  const cycle=()=>Math.floor((r.time+shift)/period);
  const safe=()=>cycle()>last&&(r.time+shift)%period>period*.58;
  step('Mute both channels in the quiet gaps');
  return {
    update(){
      if(safe()&&!quiet)world.sounds?.contact?.('clap',0,.1,1);
      quiet=safe();
      box.rotation.z=quiet||world.reduced?0:.04*Math.sin(r.time*25);
      speakers[channel].scale.y=quiet?1:world.reduced?1.18:1.17+.05*Math.sin(r.time*16);
    },
    offer:()=>use(world,site,.4,safe()?'Quiet · mute now':'Loud · wait',()=>{
      if(!safe())return fail('Feedback! Soundcheck stopped');
      if(channel)return done();
      speakers[channel++].rotation.y=PI;last=cycle();
      step('Mute the second channel in the next gap');
    })
  };
}

function dancer({world,j,r,site,place,actor,step,done,roll}){
  const {x,z}=site,guests=world.guests;
  place('bag',x,z);
  const spot={x:x+.54,z:z+(roll()<.5?-.5:.57)};
  let guest;
  // Borrow in place, so the original dancer returns to the same mark.
  if(guests?.borrow&&guests.giveBack)for(const g of guests.around(spot.x,spot.z,.42,world.field.floor(spot.x,spot.z))){
    if(g.staff||!world.field.valid(g.x,g.z,g.y)||world.distance(g,site)<.48)continue;
    guest=guests.borrow(g.id);
    if(guest){r.loans.push([guests,g.id]);break}
  }
  const at=guest??spot,p=actor(at.x,at.z,{shirt:0xff3896,accent:0xffef70,print:3},guest);
  let found=false,dance=0;
  step('Check the bag for a clue');
  return {
    offer:()=>!found&&use(world,site,.32,'Read the dance card',()=>{
      found=true;step('Dance with the guest in pink',p);
    }),
    update(dt){
      p.time+=dt;p.face(j,dt);
      p.dancing=found;p.dance=found?1:0;
      if(!found)return;
      dance=j.dancing&&world.distance(p)<.36?dance+dt:0;
      if(dance>=1.6)done();
    }
  };
}

// Three splashes on the real Bloom mural. A sponge also works on an
// empty tank, and it lets players who haven't used a soaker help.
let paint;
function splatter(){
  if(paint)return paint;
  const b=new Batch(),p=b.root,c=lit(0xff6532,.54);
  p.orb(c,0,0,0,.052,.048,.004,12);
  for(let i=0;i<8;i++){
    const x=.042*Math.cos(i*2.4),y=.038*Math.sin(i*2.4),size=.018+.008*Math.sin(i);
    p.orb(c,x,y,0,size,size,.003,8);
    p.orb(c,x*1.6,y*1.6,0,.006,.006,.002,6);
  }
  for(const x of [-.029,.016])p.orb(c,x,-.064,0,.006,x>0?.048:.036,.003,7);
  lightField([]).illuminate(b.finish());
  return paint=b.geometry;
}
function mural({world,j,site,r,place,on,step,done}){
  const {x,z}=site,y=world.field.floor(x,z);
  const stains=[-.16,0,.16].map((dx,i)=>{
    const target=decoy(world,x+dx,z+.04,{y:.04,height:.23});
    r.actors.push(target);
    const blob=place(splatter(),target.x,z+.012,y+.15+.046*(i%2));
    return {target,blob};
  });
  const remaining=()=>stains.filter(s=>s.blob.visible);
  function clean(s){
    if(!s?.blob.visible)return;
    s.blob.visible=false;
    world.puppets.remove(s.target);
    world.byId.soakers?.forget?.(s.target);
    const left=remaining();
    if(!left.length)return done();
    step('Clear the last '+left.length+' paint splash'+(left.length>1?'es':''),left[0].target);
  }
  on('soak',e=>{if(e.by===j)clean(stains.find(s=>s.target===e.target))});
  step('Spray the splashes or wipe them up close');
  return {offer(){
    const s=remaining().sort((a,b)=>world.distance(a.target)-world.distance(b.target))[0];
    return s&&use(world,s.target,.18,'Wipe paint',()=>clean(s));
  }};
}

function generator({world,site,place,step,done,fail,roll,night,control}){
  const {x,z}=site;
  place('generator',x,z-.2);
  const banks=[1,2,4].map((power,i)=>{
    const at={x:x+(i-1)*.26,z};
    const box=place('fuse',at.x,z),lever=place('lever',at.x,z+.024,box.position.y+.087);
    lever.rotation.x=PI;
    return {...at,power,lever};
  });
  let need=night?6:roll()<.5?3:5;
  if(control==='free')need=7;
  const clue=()=>step('Switch on exactly '+need+' more units',site,banks.filter(b=>!b.on));
  clue();
  return {offer(){
    const b=banks.filter(b=>!b.on).sort((a,b)=>world.distance(a)-world.distance(b))[0];
    return b&&use(world,b,.23,'Add '+b.power+' · need '+need,()=>{
      b.on=true;b.lever.rotation.x=0;
      if(!(need&b.power))return fail('Wrong circuit. The crew cut power');
      need-=b.power;
      if(!need)return done();
      clue();
    });
  }};
}

function ferry({world,j,site,place,actor,step,done,fail}){
  const {x,z}=site,gate={x:-.27,z:16.47};
  place('flag',gate.x,gate.z);place('cone',x,z-.12);
  const group=[actor(x-.15,z,{face:23,shirt:0xffb328}),actor(x-.32,z,{face:16,shirt:0x3187ed})];
  let moving=false,lost=0;
  step('Gather the stranded passengers');
  return {
    offer:()=>!moving&&use(world,site,.38,'Call the passengers over',()=>{
      moving=true;step('Walk both guests to the flag. Stay close',gate);
    }),
    update(dt){
      let far=0,aboard=0;
      for(const [i,p] of group.entries()){
        const dx=j.x-p.x+(i?.08:-.08),dz=j.z-p.z;
        const distance=Math.hypot(dx,dz);
        p.move(dx,dz,moving&&distance>.12?Math.min(.33,distance*2):0,dt);
        if(!moving)p.face(j,dt);
        far=Math.max(far,distance);
        if(world.distance(p,gate)<.41)aboard++;
      }
      if(!moving)return;
      lost=far>.92?lost+dt:0;
      if(lost>2)return fail('The passengers lost sight of you');
      if(aboard===2&&world.distance(gate)<.33)done();
    }
  };
}

export const sites=[
  {id:'cart',title:'Stalled cart',setup:cart,x:-.49,z:9.81,dx:.24,dz:-.19,venue:'afterglow',seconds:38,reward:40,
    result:'Cart back on the market route',miss:'The cart missed lunch service'},
  {id:'soundcheck',title:'Runaway soundcheck',setup:soundcheck,x:-.7,z:1.58,dx:-.31,venue:'sunspire',seconds:38,reward:42,
    result:'Both channels quiet. Ready for the show',miss:'Soundcheck cancelled'},
  {id:'dancer',title:'Missing dancer',setup:dancer,x:-11,z:2.3,dx:-.24,venue:'grove',seconds:46,reward:45,
    result:'The dancer remembers the routine',miss:'The dance crew went on without them'},
  {id:'mural',title:'Mural rescue',setup:mural,x:-10.6,z:9.2,dx:-.36,venue:'bloom',seconds:40,reward:44,
    result:'The mural is clean again',miss:'The paint dried'},
  {id:'generator',title:'Broken generator',setup:generator,x:11.56,z:4.75,dx:-.46,venue:'tidal',seconds:46,reward:48,
    result:'Power restored to the pier',miss:'The crew switched to backup'},
  {id:'ferry',title:'Diverted ferry',setup:ferry,x:.26,z:14.72,dx:.17,venue:'tidal',seconds:52,reward:52,
    result:'Everyone made the ferry',miss:'The ferry left without them'}
];
