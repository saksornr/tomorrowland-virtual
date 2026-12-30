import {icon} from './icons.js';

export const moments=[
  {id:'hands',place:'sunspire',title:'MainStage',hint:'Join the crowd and raise your hands in Attendee POV.'},
  {id:'jets',place:'fountain',title:'Sun Fountain',hint:'Start the water show and frame the jets.'},
  {id:'ride',place:'wheel',title:'Sky Wheel',hint:'Take a photo from a gondola.'},
  {id:'wake',place:'port0',title:'Open Water',hint:'Photograph a boat ride at 20 km/h or faster.'},
  {id:'signal',place:'light',title:'Beacon Key',hint:'Light the beacon and capture the signal.'},
  {id:'rest',place:'sunset',title:'Palm Retreat',hint:'Lie back in the hammock for a beach photo.'}
];

// Evaluate the subject on the frame the camera actually rendered. A
// delayed PNG callback may run after the visitor has left a ride.
export function subject(journey,hands,inFrame){
  if(hands)return 'hands';
  if(!journey)return null;
  const j=journey;
  if(j.mode==='boat'&&Math.abs(j.speed)*28.8>=20)return 'wake';
  if(j.mode==='light'&&j.beacon>0)return 'signal';
  if(j.mode==='beach')return 'rest';
  if(j.mode==='wheel')return 'ride';
  if(j.walking&&j.show>0&&Math.hypot(j.x,j.z-4.291)<3.7&&inFrame(0,1.54,4.291))return 'jets';
  return null;
}

export function storyProgress(data){
  const count=data.jobs?.done?.length??0;
  return count+(count===1?' job':' jobs')+' complete · '+data.cash+(data.cash===1?' coin':' coins');
}

export function download(blob,name){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
export const savePhoto=(image,location)=>download(image,'TMR Lands '+location+' '+Date.now()+'.png');

async function loadImage(src){
  const image=new Image();
  image.src=src;
  await image.decode();
  return image;
}
async function compact(blob){
  const url=URL.createObjectURL(blob);
  try{
    const image=await loadImage(url);
    const canvas=document.createElement('canvas');
    const k=Math.min(1,1024/Math.max(image.width,image.height));
    canvas.width=Math.max(1,Math.round(k*image.width));canvas.height=Math.max(1,Math.round(k*image.height));
    const c=canvas.getContext('2d');
    c.imageSmoothingQuality='high';
    c.drawImage(image,0,0,canvas.width,canvas.height);
    for(const q of [.86,.74,.58]){
      const data=canvas.toDataURL('image/jpeg',q);
      if(data.length<415000)return data;
    }
    throw Error('Image too large');
  }finally{URL.revokeObjectURL(url)}
}

// Use the median aspect of the dominant orientation to size the print.
// A shot taken with the phone turned sideways still keeps its full frame.
export async function souvenir(photos){
  const images=await Promise.all(moments.map(m=>loadImage(photos.get(m.id))));
  const portrait=images.filter(v=>v.width<v.height).length>3;
  const aspects=images.filter(v=>(v.width<v.height)===portrait).map(v=>v.width/v.height).sort((a,b)=>a-b);
  const aspect=Math.max(.44,Math.min(2.14,aspects[Math.floor(aspects.length/2)]));
  const columns=portrait?3:2,top=305,margin=86;
  const sheet=document.createElement('canvas');
  sheet.width=2048;
  const slot=Math.floor((sheet.width-2*margin+30)/columns-30);
  const h=Math.round(slot/aspect),row=h+117;
  sheet.height=top+(6/columns)*row+102;
  const c=sheet.getContext('2d');
  c.imageSmoothingQuality='high';
  const shade=c.createLinearGradient(0,0,0,sheet.height);
  shade.addColorStop(0,'#241b30');shade.addColorStop(.39,'#111525');shade.addColorStop(1,'#0b1020');
  c.fillStyle=shade;c.fillRect(0,0,sheet.width,sheet.height);
  const gold='#ffcf82',ivory='#fff4dd';
  c.strokeStyle='#a98960';c.lineWidth=2;c.strokeRect(33,33,sheet.width-66,sheet.height-66);
  c.fillStyle=gold;c.font='bold 31px DM, sans-serif';c.letterSpacing='6px';
  c.fillText('FESTIVAL PASSPORT',margin,111);
  c.fillStyle=ivory;c.font='108px Cinzel, Georgia, serif';c.letterSpacing='3px';
  c.fillText('TMR LANDS',margin,231);
  c.save();c.translate(1858,166);c.strokeStyle=gold;c.lineWidth=3;
  for(let i=0;i<12;i++){
    c.rotate(Math.PI/6);
    c.beginPath();c.moveTo(0,-96);c.quadraticCurveTo(53,-34,0,-15);c.quadraticCurveTo(-53,-34,0,-96);c.stroke();
  }
  c.restore();
  images.forEach((image,i)=>{
    const x=margin+(i%columns)*(slot+30);
    const y=top+Math.floor(i/columns)*row;
    const scale=Math.min(slot/image.width,h/image.height);
    const W=Math.round(image.width*scale),H=Math.round(image.height*scale);
    c.save();
    c.fillStyle='#050712';c.fillRect(x,y,slot,h);
    c.drawImage(image,Math.round(x+(slot-W)/2),Math.round(y+(h-H)/2),W,H);
    c.strokeStyle='#54465a';c.strokeRect(x,y,slot,h);
    c.fillStyle=gold;c.font='bold 27px DM, sans-serif';c.letterSpacing='2px';
    c.fillText('0'+(i+1),x,y+h+54);
    c.font='36px DM, sans-serif';c.fillStyle=ivory;c.letterSpacing='0px';
    c.fillText(moments[i].title,x+73,y+h+55);
    c.restore();
  });
  c.fillStyle=gold;c.font='bold 25px DM, sans-serif';c.letterSpacing='5px';
  c.fillText('ISLAND ALBUM',margin,sheet.height-74);
  c.textAlign='right';c.fillText('06   /   06',sheet.width-margin,sheet.height-74);
  return new Promise((resolve,reject)=>sheet.toBlob(
    b=>b?resolve(b):reject(Error('Export failed')),'image/jpeg',.947));
}

export function journal(storage,toast){
  const photos=new Map(),pending=new Map();
  for(const {id} of moments){
    const data=storage.get('album.'+id);
    if(typeof data==='string'&&data.length<415000&&data.startsWith('data:image/jpeg;base64,'))photos.set(id,data);
  }
  const progress=()=>photos.size+' of '+moments.length+' photos';
  const label=()=>photos.size===moments.length?'Souvenir unlocked':progress();
  let session=false,refresh;
  async function remember(id,blob){
    if(!moments.some(m=>m.id===id))return;
    pending.set(id,blob);
    try{
      const data=await compact(blob);
      if(pending.get(id)!==blob)return;
      photos.set(id,data);
      if(!storage.set('album.'+id,data))session=true;
      const count=document.querySelector('#openAlbum small');
      if(count)count.textContent=label();
      refresh?.();
      toast('Island album · '+label());
    }catch{toast('PNG saved · Album copy unavailable')}
    finally{if(pending.get(id)===blob)pending.delete(id)}
  }
  function display(panel,back,travel){
    const list=document.createElement('div');
    list.className='scroller journal';
    panel.append(list);
    const draw=()=>{
      if(!list.isConnected){refresh=null;return}
      const scroll=list.scrollTop;
      const active=document.activeElement?.dataset.moment;
      list.innerHTML='<div class="journalTop"><button class="travel" id="passportBack">'+icon('passport',16)+
        ' Passport</button><strong>'+progress()+'</strong></div>'+
        '<p>Choose a location to travel there. Use the camera button or press P during each activity. Collect all six for a souvenir print.</p>'+
        '<div class="filmstrip"></div>';
      list.querySelector('#passportBack').onclick=back;
      const grid=list.querySelector('.filmstrip');
      for(const [n,m] of moments.entries()){
        const entry=document.createElement('button');
        const collected=photos.has(m.id),number=String(n+1).padStart(2,'0');
        entry.className='moment';entry.dataset.moment=m.id;
        entry.innerHTML='<span class="unseen">Travel to </span><span class="albumShot">'+(collected?'<img alt="">':number)+
          '</span><span><b>'+m.title+'</b><small>'+m.hint+'</small></span>'+icon(collected?'checkCircle':'right',18);
        if(collected){
          entry.querySelector('img').src=photos.get(m.id);
          entry.insertAdjacentHTML('beforeend','<span class="unseen">Photo collected.</span>');
        }
        entry.onclick=()=>travel(m);
        grid.append(entry);
      }
      const print=document.createElement('button');
      print.id='saveAlbum';print.disabled=photos.size!==moments.length;
      print.innerHTML=icon('camera',19)+' Save souvenir print';
      print.onclick=async()=>{
        print.disabled=true;
        try{download(await souvenir(photos),'TMR Lands Island Album.jpg');toast('Souvenir saved')}
        catch{toast('Could not make the print. Try retaking the photos.')}
        finally{print.disabled=false}
      };
      if(print.disabled)list.append(print);
      else list.insertBefore(print,grid);
      const detail=document.createElement('p');
      detail.textContent=(session?'Some shots are only available until you close this page. ':'Photos stay in this browser. ')+
        'Retaking a photo replaces its album copy. Your PNG downloads stay separate.';
      list.append(detail);
      list.scrollTop=scroll;
      if(active)list.querySelector('[data-moment="'+active+'"]')?.focus({preventScroll:true});
    };
    refresh=draw;draw();
  }
  return {remember,label,display};
}
