import {mali} from './mali.js';
import {cj,dre,toni} from './cj.js';

// These rows come after all normal visitors. Their order fixes the
// guest IDs in existing saves. The passport can use a different order.
export const residents=[mali,cj,dre,toni];
// Player-only roles share the recorded question banks. They don't
// occupy a place in the crowd or take over a resident's friendship.
const nara={
  id:'nara',name:'Nara',look:'Pearl halter · Prism fan',voice:mali.voice,
  face:34,build:8,hair:12,seed:5.16,tone:[.91,.704,.621],roots:[.092,.059,.066]
};
const pim={
  id:'pim',name:'Pim',look:'Marigold silk · Lilac blossoms',voice:mali.voice,
  face:35,build:8,hair:13,seed:3.432,tone:[.918,.711,.624],roots:[.126,.073,.061]
};
const kit={
  id:'kit',name:'Kit',look:'White Oxford · Black frames',voice:cj.voice,
  face:36,build:0,hair:14,seed:2.85,tone:[.821,.595,.472],roots:[.081,.071,.083]
};
export const leads=[cj,mali,nara,pim,kit];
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
