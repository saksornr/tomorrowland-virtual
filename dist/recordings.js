import {mixes} from './mixes.js';
// YouTube video IDs only. A different performance always carries its own
// event label. Never infer the recording location from a lineup slot.
const list=[
  // Thailand 2026
  ['Agents Of Time','DqJmrvojkkw','Thailand 2026','Tomorrowland'],
  ['Alan Walker','sAPtNhG5Nxs','Thailand 2026','Walkers Full Set Station'],
  ['Alok','-IE6re6Z29c','Thailand 2026','Tomorrowland'],
  ['Amber Broos b2b Space 92','l-9yjlOsrz0','Thailand 2026','Tomorrowland'],
  ['ARTBAT','V4TpEPXum7Q','Thailand 2026','Tomorrowland'],
  ['BOTCASH','Zl5fqUx1ur8','Thailand 2026','Tomorrowland'],
  ['Dimitri Vegas & Like Mike','EvJ47EzyZOk','Thailand 2026','VIBE KOREA MUSIC'],
  ['Elfigo','EYTrvj4M2uw','Thailand 2026','Tomorrowland'],
  ['HALŌ','mbKcxYhGCsI','Thailand 2026','Tomorrowland'],
  ['Henri Bergmann','Ha-Dq8JNlHU','Thailand 2026','Tomorrowland'],
  ['Henri PFR','VjIxTbPkfDY','Thailand 2026','Tomorrowland'],
  ['Ian Asher','UJpmg2J_Fuo','Thailand 2026','Tomorrowland'],
  ['John Newman','ZC7-dMC-gFo','Thailand 2026','Tomorrowland'],
  ['Kevin de Vries','PF77fSzKqsw','Thailand 2026','Tomorrowland'],
  ['Kevin de Vries b2b MORTEN','RfG5aoFUJFs','Thailand 2026','Tomorrowland'],
  ['Kölsch','yBeNAMKkybk','Thailand 2026','Tomorrowland'],
  ['Lilly Palmer','U58A-53yeMg','Thailand 2026','Tomorrowland'],
  ['Martin Garrix','QkGIWwEzhrY','Thailand 2026','Joey Garrix'],
  ['MATTN','3G5jGq4wF4c','Thailand 2026','Tomorrowland'],
  ['Meaghan','rX4jo9qI1GI','Thailand 2026','Tomorrowland'],
  ['Meguru','rv_t3maoWqY','Thailand 2026','Tomorrowland'],
  ['Miss Monique','SqO8iMshFFs','Thailand 2026','Tomorrowland'],
  ['Nakadia','BC-rUZSWO08','Thailand 2026','Tomorrowland'],
  ['Pegassi','HAG9CbU3HpU','Thailand 2026','Tomorrowland'],
  ['R3HAB','dP93t4PCaEQ','Thailand 2026','Tomorrowland'],
  ['Saint Ludo','P4_LatwKIpk','Thailand 2026','Tomorrowland'],
  ['Steve Aoki','j7fcrK_ARq8','Thailand 2026','Tomorrowland'],
  ['Sub Zero Project','cN05dDx37bY','Thailand 2026','Tomorrowland'],
  ['Swedish House Mafia','eIJeQEgc3NY','Thailand 2026','Vanto TV'],
  ['Vini Vici','ddSQF_FUuwg','Thailand 2026','Tomorrowland'],
  ['YOUNA','Lf2fHeooPDI','Thailand 2026','Tomorrowland'],
  // Other events
  ['22 Bullets','oo781p99_cQ','VOID Bangkok','VOID TV'],
  ['Afrojack','7eAPdPGdyhg','Winter 2025','Tomorrowland'],
  ['Aly & Fila','Vll2odeqCbk','Luminosity Beach 2023','Aly & Fila'],
  ['Amy Wiles','9ur0nAZxX24','Anjunadeep • London','Anjunadeep'],
  ['Andromedik','SehFODQq_B4','Belgium 2025','Tomorrowland'],
  ['Angemi','-wt0BI615l4','Belgium 2026','Tomorrowland'],
  ['APASHE','q0x813VEZDo','Roman Theatre of Orange','Apashe'],
  ['Bassjackers','BG3Lr9EdWVY','Belgium 2026','Tomorrowland'],
  ['Bibi Seck','D4jgu_fOlng','DGTL Amsterdam 2024','Boiler Room'],
  ['Blastoyz b2b WHITENO1SE','qem34xgQ9T0','Transmission','United Music Events'],
  ['Blazy','pEKTfLbbamg','Terratronic 2025','Psycologic'],
  ['Brennan Heart','GUr-uosP6q0','Defqon.1 2025','Q-dance'],
  ['CamelPhat','Ev5fQoKlSeI','Defected • Tower Bridge','Defected Records'],
  ['Camila Jun','8Oq0TMeaY4I','Belgium 2026','Tomorrowland'],
  ['Carly Wilford','lE2qjd1l-bM','Future of Dance • with Max Low','1001Tracklists'],
  ['Cosmic Gate','yClxCRg6b-8','EDC Colombia 2026','Cosmic Gate'],
  ['Da Tweekaz','pE789ZRbByo','Belgium 2026','Tomorrowland'],
  ['Dennis Gold','VRIX4HNRN4k','TRIBE Bangkok 2026','Dennis Gold'],
  ['Dino Lenny','8b8UcRKdtAE','Winter 2024','Tomorrowland'],
  ['DJ Boring','p2w1tHnB8fw','AVA Festival 2019','Boiler Room'],
  ['DJ Licious','oxY37PmK5OI','Belgium 2019','Tomorrowland'],
  ['DJ Sally','lNm4PpvgXPs','S2O Bangkok 2025','S2O Festival'],
  ['DJ Tennis','_7_r18rw-mg','Belgium 2025','Tomorrowland'],
  ['DubVision','Ks0cK7j04hs','Belgium 2022','DubVision'],
  ['DVBBS','5dBdUBMt70Q','Belgium 2015','Tomorrowland'],
  ['Eli & Fur b2b Yotto','65dLci0zbIw','Anjunadeep • Seattle','Anjunadeep'],
  ['Ferry Corsten','lD0WInjupxw','A State of Trance 2026','Ferry Corsten'],
  ['Flosstradamus b2b Yellow Claw','KZU5dNmFGpQ','LA Coliseum 2024','Yellow Claw'],
  ['Funk Tribu','qJpoCdji3mI','Belgium 2025','Tomorrowland'],
  ['Ghost Rider','e0LvYEy2EY0','Unite','Ghost Rider'],
  ['GoldFish','kS6s7meH1Mc','ADE 2025','GoldFishLive'],
  ['Hannah Laing','wNsIKT99uT0','Belgium 2026','Tomorrowland'],
  ['Honey Gee','_0MTbgpTPhg','Elysium Bangkok 2026','Honey Gee'],
  ['Hyalyte','6NiVQeZbUz4','Pukkelpop 2023','HYALYTE'],
  ['Infected Mushroom','aEfsexE1TgY','Seoul','Infected Mushroom'],
  ['KARTY','iDULHKO6QiU','Four Four • with PAST12','1001Tracklists'],
  ['Kryder','TTfXyAlcFFo','Belgium 2025','Tomorrowland'],
  ['Laidback Luke','8cy5sRCLIXg','Brasil 2016','Laidback Luke'],
  ['Linska','5qwR6AVlHNE','Miami Rooftop 2025','1001Tracklists'],
  ['Lost Frequencies','9npYrvGq5Do','Belgium 2017','Lost Frequencies'],
  ['Lucas & Steve','LE-byccuovI','Belgium 2026','Tomorrowland'],
  ['Luuk van Dijk','JifvniEqaoE','DGTL Amsterdam 2026','DGTL Festival'],
  ['MANDY','NejgEM7O98M','Belgium 2025','Tomorrowland'],
  ['Marsh','oeiUVmMPjus','Anjunadeep London 2025','Anjunadeep'],
  ['Matisse & Sadko','PwtLyHgmrXg','Belgium 2025','Tomorrowland'],
  ['Maxi Meraki','2tVL-GRQnq8','ARCANA Argentina','MAXI MERAKI'],
  ['Meltmode','y1WdVSNfXbU','TheFav1 Session 03','TheFav1'],
  ['Merow','cGJ9aAAS6Kg','Belgium 2026','Tomorrowland'],
  ['Mind Against','3GtO-a4iTG4','Winter 2025','Tomorrowland'],
  ['NERVO','JKM0Gy0lxYE','Belgium 2026','Tomorrowland'],
  ['Netsky','_e1H9pkcjsQ','Belgium 2026','Tomorrowland'],
  ['Nico Moreno','UaZJislYAjA','Belgium 2025','Tomorrowland'],
  ['NOME.','qTlRJv8qCdc','SLAM! 2026','SLAM! - Music'],
  ['Novah','sFPyP_qgLGU','Belgium 2026','Tomorrowland'],
  ['Onfaya','c218lBNE9L0','Antarctica','ONFAYA'],
  ['Oppidan','IxNXZLkmuQw','DJ Mag HQ','DJ Mag'],
  ['Pixzy','ITg36PzPrgg','LEO Live EDM','EDM Addicts'],
  ['Puffer P','0o2NiEy_U04','Birthday Set 2025','Dacru Records'],
  ['Quintino','PkR_7x-7oYY','Belgium 2025','Tomorrowland'],
  ['Raiden','XKwxa4t9RgA','Ultra Korea 2016','Raiden'],
  ['Rave Republic','6ShhD6JaPj4','Rave Culture ADE 2023','Rave Culture'],
  ['RayRay','m8LEFD7jfhY','808 Festival 2024','RayRay'],
  ['Riviere','acPtqcYGWro','EDM Addicts • Pattaya','EDM Addicts'],
  ['Romeo Blanco','cU2mPIqvHdI','KYVO • Interstellar','KYVO'],
  ['Sabai','WgrjwR0Qvr8','Lost in Dreams 2026','SABAI'],
  ['Solardo','HHSRDihSK14','elrow • Drumsheds','Capital Dance'],
  ['Somnia','73X4NZ48HTY','Belgium 2022','Somnia'],
  ['Third Party','YLhLDGXPjJ8','Winter 2026','Tomorrowland'],
  ['Tiger Drama','ct-UFUg4uKY','Roam Shanghai','tigerdrama303'],
  ['Vegas','cF4GBvTe8xU','Universo Paralello 2018','Vegas Live'],
  ['Whisnu Santika','6KcrmZgiMLw','Scream or Dance 2025','Whisnu Santika'],
  ['WUKONG','PT_IBAfbPo8','EDC Thailand 2026','WUKONG'],
  ['X CLUB.','w0YzIGk1rVw','AVA Festival 2023','Boiler Room'],
  ['Xenia Dia','riZAVELEHpk','Ocean Vibes • Koh Phangan','XENIA DIA'],
  ['XY','qVKY-Slw1f8','Waterzonic 2020','ZAAP Party'],
  ['Yellow Claw','Gdj6CZ3DbcA','EDC Las Vegas 2023','Yellow Claw'],
  ['Yukio','mhz8Z0DB0d0','Fullmoon Party Bangkok','ZAAP Party'],
  ['Yves V','XCHjHS_DsJ0','Brasil 2025','Tomorrowland'],
];

export const recordings=new Map(list.map(([artist,id,event,channel])=>
  [artist,{id,event,channel,local:event==='Thailand 2026'}]));
// Explicit alternatives for a restricted upload. A highlight is never
// counted as a full recording or substituted without the listener choosing.
export const otherVideos=new Map([
  ['Martin Garrix',{id:'MRId0sYF0No',event:'TomorrowWorld 2014 · 10 min',channel:'Tomorrowland',short:true}]
]);
export const picks=['Lost Frequencies','CamelPhat','Nico Moreno','Laidback Luke','Infected Mushroom','Vegas','Puffer P'];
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
  const videos=storage.get('setVideos');
  const links=new Map(Object.entries(videos&&typeof videos==='object'?videos:{})
    .filter(([,id])=>validId(id)));
  return {
    get(set,source){
      if(source==='mixes')return mixes.get(set.artist);
      const id=links.get(set.id);
      return id?{id,event:'Your link',channel:'YouTube',custom:true}:recordings.get(set.artist)??mixes.get(set.artist);
    },
    replace(set,id){
      if(id!==null&&!validId(id))return false;
      if(!id||id===recordings.get(set.artist)?.id)links.delete(set.id);
      else links.set(set.id,id);
      return storage.set('setVideos',Object.fromEntries(links));
    }
  };
}
