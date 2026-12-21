import {mali} from './mali.js';
import {cj,dre,toni} from './cj.js';

// These rows come after all normal visitors. Their order fixes the
// guest IDs in existing saves. The passport can use a different order.
const nara={
  id:'nara',name:'Nara',look:'Pearl halter · Prism fan',voice:20,
  tag:10,x:1.044,z:10.574,yaw:-2.64,height:.216,shirt:0xffefde,accent:0xcbb6fa,favorite:0,
  job:'Dance teacher',steps:[2,1,0,2],prompt:'Tell me about your fan',origin:'The gold hinge?',topic:/fan|rainbow|your sister/,second:/hinge|earring/,
  face:34,build:8,hair:12,seed:5.16,tone:[.91,.704,.621],roots:[.092,.059,.066]
};
const pim={
  id:'pim',name:'Pim',look:'Marigold silk · Lilac blossoms',voice:21,
  tag:11,x:1.402,z:10.312,yaw:-2.68,height:.214,shirt:0xffc736,accent:0xffcc44,favorite:3,
  job:'Silk florist',steps:[0,1,0,2],prompt:'Why flowers?',origin:'Your first flower?',topic:/flowers?|marigold|petals?/,second:/first flower|purple|silk/,
  face:35,build:8,hair:13,seed:3.432,tone:[.918,.711,.624],roots:[.126,.073,.061]
};
const kit={
  id:'kit',name:'Kit',look:'White Oxford · Black frames',voice:22,
  tag:12,x:-1.46,z:10.784,yaw:2.54,height:.226,shirt:0xf7f7f4,accent:0x94b7d2,favorite:2,
  job:'Cinema technician',steps:[1,0,1,0],prompt:'What echo?',origin:'The last bus?',topic:/echo|recording|recorder|cinema/,second:/bus|noodle/,
  face:36,build:0,hair:14,seed:2.85,tone:[.821,.595,.472],roots:[.081,.071,.083]
};
export const residents=[mali,cj,dre,toni,nara,pim,kit];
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
