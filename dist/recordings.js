import {mixes,additionalMixes} from './mixes.js';
import {videoList} from './videos.js';

// Keep the billing from the timetable separate from the performance
// location. One slot can have several uploads, a radio mix and a user link.
export const videoChoices=new Map();
for(const [artist,id,event,channel,seconds,kind='set',solo] of videoList){
  if(!videoChoices.has(artist))videoChoices.set(artist,[]);
  videoChoices.get(artist).push({
    id,event,channel,seconds,kind,solo,local:event==='Thailand 2026'&&kind==='set',
    short:kind==='excerpt'||kind==='track'
  });
}
export const recordings=new Map([...videoChoices].map(([name,options])=>[name,options[0]]));
export const picks=['Lost Frequencies','CamelPhat','Nico Moreno','Laidback Luke','Infected Mushroom','Vegas','Puffer P'];
const featuredIds=new Set(['9npYrvGq5Do','Ev5fQoKlSeI','UaZJislYAjA','8cy5sRCLIXg','aEfsexE1TgY','cF4GBvTe8xU','0o2NiEy_U04']);
export function videoLabel(clip){
  if(!clip)return 'Find a set';
  const label={track:'Track',excerpt:'Clip',solo:'Solo set'}[clip.kind];
  return label?label+' · '+clip.event:clip.event;
}
export function runtime(clip){
  if(clip.minutes)return clip.minutes+' min';
  if(!clip.seconds)return '';
  const s=clip.seconds,hh=Math.floor(s/3600),mm=Math.floor(s/60)%60;
  return (hh?hh+':'+String(mm).padStart(2,'0'):mm)+':'+String(s%60).padStart(2,'0');
}
export const watchURL=(id,at=0)=>'https://www.youtube.com/watch?v='+id+
  (Number.isFinite(at)&&at>=1?'&t='+Math.floor(at)+'s':'');
export const searchURL=artist=>'https://www.youtube.com/results?search_query='+
  encodeURIComponent(artist+' live Tomorrowland Thailand 2026 full set');

// Save just the ID. Never keep tracking parameters or load a pasted URL.
export const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{11}$/.test(id);
export function videoId(input){
  const text=input.trim();
  if(validId(text))return text;
  try{
    const url=new URL(text.includes('://')?text:'https://'+text);
    if(!/^https?:$/.test(url.protocol)||url.username||url.password||url.port)return null;
    const host=url.hostname.replace(/^(www|m|music)\./,'');
    const [,kind,id]=url.pathname.split('/');
    let found;
    if(host==='youtu.be')found=kind;
    if(host==='youtube.com')found=kind==='watch'?url.searchParams.get('v'):
      ['live','embed','shorts'].includes(kind)?id:null;
    if(host==='youtube-nocookie.com'&&kind==='embed')found=id;
    return validId(found)?found:null;
  }catch{return null}
}
export function catalogue(storage){
  function read(key){
    const value=storage.get(key);
    return new Map(Object.entries(value&&typeof value==='object'?value:{}));
  }
  function persist(key,map){return storage.set(key,Object.fromEntries(map))}
  const links=read('setVideos');
  const preferred=read('versions26');
  function choices(set){
    const options=[...videoChoices.get(set.artist)??[]];
    const mix=mixes.get(set.artist);
    if(mix)options.push(...additionalMixes.get(set.artist)??[mix]);
    const id=links.get(set.id);
    if(validId(id)&&!options.some(item=>item.id===id)){
      options.unshift({id,event:'Your link',channel:'YouTube',custom:true});
    }
    return options;
  }
  function get(set,source){
    const list=choices(set);
    const saved=list.find(v=>v.id===preferred.get(set.id));
    if(source==='mixes')return saved?.audio?saved:mixes.get(set.artist);
    if(source==='local')return saved?.local?saved:list.find(v=>v.local);
    if(source==='picks')return list.find(v=>featuredIds.has(v.id));
    if(source==='video')return saved&&!saved.audio?saved:list.find(v=>!v.audio);
    if(source==='full')return saved?.kind==='set'?saved:list.find(v=>v.kind==='set');
    return saved??(list[0]?.short&&mixes.has(set.artist)?mixes.get(set.artist):list[0]);
  }
  function choose(set,id){
    if(!choices(set).some(clip=>clip.id===id))return false;
    preferred.set(set.id,id);
    return persist('versions26',preferred);
  }
  function replace(set,id){
    if(id!==null&&!validId(id))return false;
    if(id&&!videoChoices.get(set.artist)?.some(clip=>clip.id===id))links.set(set.id,id);
    else links.delete(set.id);
    if(id)preferred.set(set.id,id);
    else preferred.delete(set.id);
    const stored=persist('setVideos',links);
    return persist('versions26',preferred)&&stored;
  }
  return {get,choices,choose,replace};
}
