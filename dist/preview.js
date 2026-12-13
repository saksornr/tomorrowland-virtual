// The background is a still from the same camera, loaded before Three.js.
// It doubles as the gallery for browsers that cannot create a GL context.
import {stages} from './data.js';
export const routes=['mainstage',...stages.slice(1).map(s=>s.id)];
export const urlStage=()=>routes.indexOf(location.hash.slice(1).toLowerCase().split('/')[0]);
export const scenes=['front','crowd','wide','aerial'];
export const lighting={sunset:'gold',midnight:'blue',daylight:'day'};
export function preset(dusk){
  const stage=urlStage();
  const [,time,angle]=location.hash.slice(1).toLowerCase().split('/');
  const value=Object.hasOwn(lighting,time)?lighting[time]:null;
  const light=stage>=0&&value&&(stage===0||value!=='blue')?value:dusk?'gold':'day';
  const shot=stage<0?0:Math.max(0,scenes.indexOf(angle));
  return {stage,shot,light};
}
const layout={
  wide:[1.6,[[.5,.445],[.2678,.487],[.7593,.5896],[.2993,.7147],[.6645,.7396]]],
  square:[1,[[.5,.4585],[.2344,.4888],[.7894,.5641],[.2832,.6512],[.6765,.6679]]],
  tall:[504/1092,[[.5,.471],[.1607,.4891],[.8602,.5398],[.2389,.5963],[.7113,.6067]]]
};
const backdrop=document.getElementById('backdrop');
let requested,kicked=false;
export function preview(stage,shot,light,pins){
  if(document.body.classList.contains('ready')&&!document.body.classList.contains('still'))return;
  const w=innerWidth,h=innerHeight;
  const name=stage<0?light==='day'?'island-day':'island':routes[stage]+'-'+light+'-'+shot;
  const type=w/h<(stage<0?.688:.802)?'tall':stage<0&&w/h<1.223?'square':'wide';
  const src='assets/gallery/'+type+'/'+name+'.webp';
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
  if(stage<0&&pins){
    const [ratio,coords]=layout[type];
    const imageWidth=Math.max(w,h*ratio),imageHeight=imageWidth/ratio;
    pins(coords.map(([x,y])=>[w*.5+(x-.5)*imageWidth,h*.5+(y-.5)*imageHeight,true]),0,1);
  }
}
let dusk=true;
try{dusk=localStorage.getItem('tmr.dusk')!=='false'}catch{}
const initial=preset(dusk);
document.body.dataset.view=initial.stage<0?'map':'stage';
preview(initial.stage,initial.shot,initial.light);

