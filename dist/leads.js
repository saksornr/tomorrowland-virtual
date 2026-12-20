import {mali} from './mali.js';
import {cj,dre,toni} from './cj.js';

// These rows come after all normal visitors. Their order fixes the
// guest IDs in existing saves. The passport can use a different order.
export const residents=[mali,cj,dre,toni];
export const leads=[cj,mali];
export const byVoice=new Map(residents.map(p=>[p.voice,p]));
export const byTag=new Map(residents.map(p=>[p.tag,p]));
export const atGate=slug=>residents.find(p=>p.id===slug);
export const playing=slug=>leads.find(p=>'play-'+p.id===slug);
export function savedLead(saved){
  if(saved.character==='visitor')return null;
  if(saved.character)return leads.find(p=>p.id===saved.character)??null;
  // Old passports store a boolean. Pre-character saves keep their outfits.
  if(saved.asMali===true)return mali;
  return Object.keys(saved).length?null:cj;
}
