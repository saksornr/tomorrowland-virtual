// This file contains one Free Roam story. Only a story can be restored,
// never other local settings, friends, album data or arbitrary storage keys.
import {byId} from './missions.js';
import {resumePoint} from './job-checkpoint.js';
import {download,storyProgress} from './journal.js';

const format='tmr-lands-story',version=1;
export const maxBytes=512*1024;
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const sections=['heat','vehicles','games','soakers','brawl','jobs','island','incidents','crew'];
const list=v=>Array.isArray(v)&&v.every(s=>typeof s==='string');
const reserved=s=>s==='prototype'||Object.hasOwn(Object.prototype,s);

// Keep the same accidental-damage check as the desktop save slots.
function checksum(text){
  let h=2166136261;
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  return (h>>>0).toString(16);
}
function bounded(v,depth=0){
  if(depth>10)return false;
  if(v===null||typeof v==='boolean')return true;
  if(typeof v==='number')return Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER;
  if(typeof v==='string')return v.length<=128&&!/[<>\x00-\x1f]/.test(v)&&!reserved(v);
  if(Array.isArray(v))return v.length<=2048&&v.every(x=>bounded(x,depth+1));
  return record(v)&&Object.keys(v).every(k=>k.length<=64&&!reserved(k)&&/^[\w.-]+$/.test(k)&&bounded(v[k],depth+1));
}
function valid(data,field){
  if(!record(data)||!Number.isSafeInteger(data.cash)||data.cash<0||!bounded(data))return false;
  for(const key of Object.keys(data))if(key!=='cash'&&(!sections.includes(key)||!record(data[key])))return false;
  const {jobs,soakers,vehicles,crew}=data;
  for(const a of [soakers?.owned,soakers?.found,crew?.owned,jobs?.done,jobs?.routes,jobs?.unlocks]){
    if(a!==undefined&&!list(a))return false;
  }
  if(vehicles?.parked!==undefined&&(!Array.isArray(vehicles.parked)||!vehicles.parked.every(a=>
    Array.isArray(a)&&a.length>=4&&a.length<=7&&a.every(Number.isFinite))))return false;
  if(crew?.mail!==undefined&&(!Array.isArray(crew.mail)||!crew.mail.every(record)))return false;
  if(!jobs)return true;
  for(const k of ['flags','stats','best','medals'])if(jobs[k]!==undefined&&!record(jobs[k]))return false;
  const done=new Set(jobs.done);
  if(done.size!==(jobs.done?.length??0)||[...done].some(id=>!byId.has(id)))return false;
  const cp=jobs.checkpoint;
  if(cp==null)return true;
  const job=byId.get(cp.job);
  if(!job||job.needs?.some(id=>!done.has(id)))return false;
  // Reuse the game's own checks for the walk mesh, choices and step.
  const point=field&&resumePoint(cp,field,jobs.flags,done.has('finale')?new Set(jobs.routes):null);
  return !!point&&!done.has(job.steps[point.index].unlessDone);
}

export function encodeStory(story){
  const text=JSON.stringify(story);
  const data=JSON.stringify({format,version,story,checksum:checksum(text)});
  if(new TextEncoder().encode(data).length>maxBytes)throw Error('Story too large');
  return data;
}
export function decodeStory(text,field){
  if(typeof text!=='string'||text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes)return null;
  try{
    const file=JSON.parse(text);
    if(file?.format!==format||file.version!==version||!valid(file.story,field))return null;
    return checksum(JSON.stringify(file.story))===file.checksum?file.story:null;
  }catch{return null}
}
export function describeStory(data){
  const title=byId.get(data.jobs?.checkpoint?.job)?.title;
  return storyProgress(data)+(title?' · '+title:'');
}
export function downloadStory(story,field){
  const text=encodeStory(story);
  if(field&&!decodeStory(text,field))throw Error('Invalid story');
  download(new Blob([text],{type:'application/json'}),'TMR-Lands-story-'+new Date().toISOString().slice(0,10)+'.json');
}
