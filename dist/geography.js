import {T,TAU,sin,cos,mix,random} from './model.js';
// The same closed coastline drives the relief mesh and the reef distance map.
export const coast=[[-18.8,-3],[-18.84,-5.34],[-17.2,-6.66],[-16.95,-8.34],[-14.01,-10.42],[-11.5,-10.96],[-9.21,-13.04],[-6.27,-13.06],[-2.92,-14.4],[.97,-14.53],[3.78,-15.24],[6.29,-14.62],[8.34,-13.3],[11.12,-13.13],[13.98,-11.51],[16.1,-10.71],[16.95,-9.33],[16.94,-6.97],[16.11,-5.31],[17.26,-3.11],[19.01,-1.25],[19.17,1.21],[18.31,2.25],[18.18,4.43],[16.63,5.95],[14.66,6.66],[13.15,8.8],[12.46,11.21],[10.47,12.48],[8.47,12.39],[6.4,13.37],[3.89,12.84],[1.53,13.67],[-1.22,13.62],[-2.7,13.02],[-5.03,12.51],[-7.55,12.17],[-9.76,12.45],[-11.91,11.33],[-13.42,9.76],[-15.54,9.1],[-16.81,7.08],[-16.46,5.72],[-17.43,3.68],[-17.35,1.49],[-18.26,.15],[-17.97,-1.63]];
export const ridge=[[-7.16,-4.2],[-8.1,-6.3],[-7.51,-10.24],[-4.3,-12],[-1.21,-11.97],[.76,-12.42],[4.93,-12],[7.08,-10.64],[7.64,-7.8],[7.28,-4.53],[6.51,-2.57],[5.14,-1.98],[3.49,-1.92],[1.81,-1.43],[0,-1.38],[-2.14,-1.41],[-3.57,-1.93],[-5.41,-2.04],[-6.81,-2.77]];
export const groveHill=[[-16.16,-4.31],[-15.45,-7.34],[-13.64,-8.18],[-10.43,-7.81],[-9.39,-5.02],[-8.72,-2.66],[-8.61,-1.02],[-10.05,.14],[-12.25,.11],[-14.19,-.22],[-15.18,-1.49]];
export const islets=[[-20.49,6.72,1.09],[19.57,-6.76,1.76],[-17.51,-12.81,1.29],[13.66,12.58,.74],[-14.91,13.19,.57],[-22.03,-3.34,.92],[22.3,3.35,.68],[-9.24,-17.79,1.34],[16.37,-16.4,1.83]];
export function contour(pts,n=pts.length*6){
  const path=new T.CatmullRomCurve3(pts.map(([x,z])=>new T.Vector3(x,0,z)),true,'catmullrom');
  return path.getPoints(n).slice(0,-1).map(({x,z})=>[x,z]);
}
export function fieldMap(){
  const canvas=document.createElement('canvas');
  const res=1024;
  canvas.width=canvas.height=res;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='black';ctx.fillRect(0,0,res,res);
  ctx.translate(res/2,res/2);ctx.scale(res/64,-res/64);ctx.lineJoin='round';
  function outline(){
    ctx.beginPath();
    contour(coast).forEach(([x,z])=>ctx.lineTo(x*1.045,z*1.048));
    ctx.closePath();
    for(const [x,z,r] of islets){ctx.moveTo(x+r,z);ctx.arc(x,z,r,0,TAU)}
  }
  outline();
  for(let i=56;i>0;i--){
    ctx.lineWidth=i*.223;
    const l=Math.round(255-i*4.5);
    ctx.strokeStyle='rgb('+l+','+l+','+l+')';ctx.stroke();
  }
  ctx.fillStyle='white';ctx.fill();
  const t=new T.CanvasTexture(canvas);
  return t;
}


// Local coordinates in the concert field, relative to the centre stage.
// Everyone, including the camera, follows the same shallow terraced slope.
export function rake(x,z){
  return Math.min(6,Math.max(0,z-9.21))*.059+Math.max(0,Math.min(1,(Math.abs(x)-4.89)*.38))*Math.min(1,Math.max(0,z-4)*.184)*.205;
}
export function lane(x,z){
  return z>1.761&&z<4.585&&Math.abs(x-1.076)<.196||
    z>.948&&z<9.63&&Math.abs(x-(2.139+.339*z))<.211||
    z>1.791&&z<7.87&&Math.abs(x-(-4.89-.249*z))<.146;
}

