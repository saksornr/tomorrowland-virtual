// The background is a still from the same camera, loaded before Three.js.
// It doubles as the gallery for browsers that cannot create a GL context.
import {stages,cameraList} from './data.js';
import {media} from './media.js';
import {atGate,playing} from './leads.js';
import {nearestLight,readTime} from './daylight.js';
export const routes=['mainstage',...stages.slice(1).map(s=>s.id)];
export const urlStage=()=>routes.indexOf(location.hash.slice(1).toLowerCase().split('/')[0]);
export const scenes=cameraList(0).map(c=>c.id);
export const lighting={sunset:'gold',midnight:'blue',daylight:'day',day:'day'};
export function preset(dusk){
  const stage=urlStage();
  const [place,time,angle,stop]=location.hash.slice(1).toLowerCase().split('/');
  const value=Object.hasOwn(lighting,time)?lighting[time]:readTime(time)?.link;
  const roaming=place==='roam';
  const map=place==='island'&&(value==='day'||value==='gold');
  const light=(stage>=0||roaming||map)&&value?value:dusk?'gold':'day';
  const shot=stage<0?0:Math.max(0,cameraList(stage).findIndex(c=>c.id===angle));
  const first=roaming&&angle==='eyes';
  const arrival=roaming&&(first?stop:angle);
  const facingCrowd=stage>=0&&angle==='pov'&&stop==='people';
  return {stage,shot,light,roaming,first,facingCrowd,arrival:arrival||-1};
}
const layout={
  wide:[1.6,[[.5,.445],[.2678,.487],[.7593,.5896],[.2993,.7147],[.6645,.7396]]],
  square:[1,[[.5,.4585],[.2344,.4888],[.7894,.5641],[.2832,.6512],[.6765,.6679]]],
  tall:[504/1092,[[.5,.471],[.1607,.4891],[.8602,.5398],[.2389,.5963],[.7113,.6067]]]
};
const backdrop=document.getElementById('backdrop');
let requested,kicked=false;
export function preview(stage,shot,light,pins,facingCrowd=false){
  if(document.body.classList.contains('ready')&&!document.body.classList.contains('still'))return;
  light=nearestLight(light);
  const w=backdrop.clientWidth||innerWidth,h=backdrop.clientHeight||innerHeight;
  const roam=document.body.dataset.view==='roam';
  const eyes=document.body.dataset.camera==='eyes';
  const stop=roam&&light==='gold'?preset(true).arrival:null;
  const featured=eyes?atGate(stop):playing(stop);
  const name=featured?stop:roam?
    'roam'+(light==='gold'?'':'-'+light)+(eyes?'-eyes':''):
    stage<0?light==='day'?'island-day':'island':routes[stage]+'-'+light+'-'+(facingCrowd?'people':shot);
  const map=document.body.dataset.view==='map';
  const type=w/h<(map?.688:.802)?'tall':map&&w/h<1.223?'square':'wide';
  const src=media('gallery/'+type+'/'+name+'.webp');
  if(src!==requested){
    requested=src;
    const img=new Image();
    img.fetchPriority='high';
    img.onload=()=>{
      if(src!==requested)return;
      backdrop.style.backgroundImage='url('+src+')';
      document.body.classList.add('poster');
    };
    img.onerror=()=>{if(src===requested)requested=undefined};
    img.src=src;
    if(!kicked){kicked=true;backdrop.style.backgroundImage='url('+src+')'}
  }
  if(map&&pins){
    const [ratio,coords]=layout[type];
    const imageWidth=Math.max(w,h*ratio),imageHeight=imageWidth/ratio;
    pins(coords.map(([x,y])=>[w*.5+(x-.5)*imageWidth,h*.5+(y-.5)*imageHeight,true]),0,1);
  }
}
let dusk=true;
try{dusk=localStorage.getItem('tmr.dusk')!=='false'}catch{}
const initial=preset(dusk);
document.body.dataset.view=initial.roaming?'roam':initial.stage<0?'map':'stage';
if(initial.roaming)document.body.dataset.camera=initial.first?'eyes':'follow';
preview(initial.stage,initial.shot,initial.light,null,initial.facingCrowd);
