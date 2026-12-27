// Small questions that jobs and games both ask about the world.
import {T,clamp} from './model.js';

// Did the player do this? Systems name themselves in slightly different ways.
export const mine=(world,by)=>by==null||by==='player'||by===world.journey||by===world.player;
export const talkReach=.48;
export const stars=world=>Number(world.byId.heat?.stars)||0;
// A vehicle system that is present but empty does not count.
export const wheels=world=>{
  const v=world.byId.vehicles;
  return !!v&&(typeof v.spawn==='function'||v.list?.length>0);
};
export const soaking=world=>typeof world.byId.soakers?.update==='function';
export const fighting=world=>typeof world.byId.brawl?.update==='function';
export const policing=world=>typeof world.byId.heat?.update==='function';

// Why nothing new can start right now, or '' when it can.
export function obstacle(world,{sea=false,job=true,game=true}={}){
  const j=world.journey;
  if(world.player.down>0)return 'Catch your breath first';
  if(world.byId.heat?.custody?.active)return 'Security has hold of you';
  if(j.trial)return 'Finish the Coastal Run first';
  if(j.seated)return 'Get up first';
  if(j.mode==='boat'&&!sea)return 'Go ashore first';
  if(stars(world)>0)return 'Lose security first';
  if(world.byId.brawl?.fighting||world.byId.brawl?.ring?.active)return 'Finish the fight first';
  if(world.byId.soakers?.match?.running)return 'Finish Splash Zone first';
  if(job&&world.byId.jobs?.current)return 'Finish your job first';
  if(game&&world.byId.games?.current)return 'Finish your game first';
  return '';
}

// A target that water can hit although it is not a person: a poster, a
// smoking generator, a duck. It joins the list of people, which is where
// the water guns look, and tells the renderer to pass over it.
export function decoy(world,x,z,{y=0,height=.2}={}){
  const p=world.puppets.spawn({height,seed:1});
  p.place(x,z);
  p.lift=y;p.decoy=true;p.crew=true; // A water target is never an offended bystander.
  Object.defineProperty(p,'depth',{get:()=>1e9,set(){}});
  return p;
}

const look=new T.Vector3();
// How far a point is from the middle of the view, in radians.
export function offAxis(journey,x,z){
  look.set(x-journey.x,0,z-journey.z);
  const bearing=Math.atan2(-look.x,-look.z)-journey.yaw;
  return Math.abs(Math.atan2(Math.sin(bearing),Math.cos(bearing)));
}
// The same with a sign: positive to the left.
export function side(journey,x,z){
  const bearing=Math.atan2(journey.x-x,journey.z-z)-journey.yaw;
  return Math.atan2(Math.sin(bearing),Math.cos(bearing));
}

// Take a prop out of the world. Its geometry is shared, its glow is not.
export function discard(mesh){
  mesh.parent?.remove(mesh);
  for(const c of mesh.children){c.geometry.dispose();c.material.dispose()}
}

// A repeatable random stream for errands and events.
export function dice(seed){
  let s=(seed>>>0)||1;
  const next=()=>{s=Math.imul(s^s>>>15,s|1);s^=s+Math.imul(s^s>>>7,s|61);return ((s^s>>>14)>>>0)/4294967296};
  return {next,range:(a,b)=>a+(b-a)*next(),int:n=>Math.min(n-1,Math.floor(next()*n)),
    pick:list=>list[Math.min(list.length-1,Math.floor(next()*list.length))],
    some(list,n){
      const rest=[...list],out=[];
      while(out.length<n&&rest.length)out.push(rest.splice(Math.floor(next()*rest.length),1)[0]);
      return out;
    }};
}
export const whole=(v,min,max,other=min)=>Number.isFinite(v)?clamp(Math.round(v),min,max):other;
export const clock=s=>{
  const n=Math.max(0,s);
  return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')+'.'+Math.floor(n*10%10);
};
