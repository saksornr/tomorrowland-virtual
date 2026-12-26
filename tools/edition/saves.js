// Each save is one snapshot. The desktop bridge atomically replaces files.
// A localStorage adapter exercises the same protocol in the browser harness.
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fields={sandbox:object,passport:object,friends:Array.isArray,hints:Array.isArray,tally:object,mapLayers:Array.isArray,localPlan:Array.isArray};
function valid(data){
  if(!object(data))return false;
  for(const [key,value] of Object.entries(data)){
    if(!Object.hasOwn(fields,key)||!fields[key](value))return false;
  }
  const world=data.sandbox;
  if(!world)return true;
  if(world.cash!==undefined&&(!Number.isSafeInteger(world.cash)||world.cash<0))return false;
  for(const type of ['jobs','games','vehicles','soakers','heat','brawl']){
    if(world[type]!==undefined&&!object(world[type]))return false;
  }
  return world.jobs?.done===undefined||Array.isArray(world.jobs.done)&&world.jobs.done.every(id=>typeof id==='string');
}
// FNV-1a detects accidental damage. Saves are editable by the player.
function checksum(text){
  let h=2166136261;
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  return (h>>>0).toString(16);
}
function encode(data,album=crypto.randomUUID()){
  const payload=JSON.stringify({version:1,album,updated:Date.now(),data});
  return JSON.stringify({payload,checksum:checksum(payload)});
}
function decode(raw){
  try{
    const envelope=JSON.parse(raw);
    if(typeof envelope.payload!=='string'||checksum(envelope.payload)!==envelope.checksum)return null;
    const save=JSON.parse(envelope.payload);
    return save.version===1&&typeof save.album==='string'&&Number.isSafeInteger(save.updated)&&valid(save.data)?save:null;
  }catch{return null}
}
export function saveSlots(local,bridge,onError=()=>{}){
  const read=key=>bridge?bridge.readSave(key):local.getItem(key);
  function write(key,text){
    if(bridge)return bridge.writeSave(key,text);
    local.setItem(key,text);
    return true;
  }
  function inspect(id){
    if(!Number.isInteger(id)||id<1||id>3)throw RangeError('Invalid save slot');
    const key='lastset-'+id,raw=read(key),primary=decode(raw);
    const backup=primary?null:read(key+'-backup');
    const save=primary||decode(backup);
    return {key,save,raw:primary?raw:backup,occupied:raw!=null||backup!=null,recovered:!primary&&!!save};
  }
  function slots(){
    return [1,2,3].map(id=>{
      const {save,occupied,recovered}=inspect(id);
      const world=save?.data.sandbox;
      return {id,occupied,recovered,damaged:occupied&&!save,updated:save?.updated||0,
        cash:world?.cash??250,jobs:world?.jobs?.done?.length||0};
    });
  }
  function legacy(key){
    try{return JSON.parse(local.getItem('tmr.'+key))}catch{return null}
  }
  // Only migrate same-origin progress. Never delete the browser's originals.
  function migrate(){
    if(inspect(1).occupied)return;
    const data={};
    for(const [key,accept] of Object.entries(fields)){
      const value=legacy(key);
      if(accept(value)&&valid({[key]:value}))data[key]=value;
    }
    if(Object.keys(data).length&&!write('lastset-1',encode(data)))throw Error('Could not import progress');
  }
  function open(id,fresh=false){
    let {key,save,raw}=inspect(id);
    if(fresh){
      const blank=encode({});
      // Never restore a deleted playthrough into a newly created one.
      if(!write(key+'-backup',blank)||!write(key,blank))return null;
      raw=blank;save=decode(raw);
    }
    if(!save)return null;
    let data=save.data;
    return {
      get(name){
        if(name==='station')return 'radio';
        if(Object.hasOwn(fields,name))return structuredClone(data[name]??null);
        if(name.startsWith('album.'))return legacy(key+'.'+save.album+'.'+name);
        return legacy(name);
      },
      set(name,value){
        try{
          if(!Object.hasOwn(fields,name)){
            const target=name.startsWith('album.')?key+'.'+save.album+'.'+name:name;
            local.setItem('tmr.'+target,JSON.stringify(value));
            return true;
          }
          const next={...data,[name]:value};
          if(!valid(next))throw Error('Invalid progress');
          const text=encode(next,save.album);
          if(!write(key+'-backup',raw)||!write(key,text))throw Error('Save failed');
          data=decode(text).data;raw=text;
          return true;
        }catch(error){onError(error);return false}
      }
    };
  }
  return {slots,migrate,open};
}
