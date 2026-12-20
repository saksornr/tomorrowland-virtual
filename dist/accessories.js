import {T,PI,TAU,sides,sin,cos,clamp} from './model.js';
import {Trim} from './wear.js';
import {necklace} from './neckwear.js';

const V=(...v)=>new T.Vector3(...v);
const power=x=>Math.sign(x)*Math.abs(x)**.74;
function trainer(b,j,m,s){
  const ankle=j('ankle');
  const n=b.fine?22:12;
  b.bone=11+7*m;
  const sole=[[.001,.027,.065,-.031],[.005,.032,.074,-.032],[.012,.0325,.075,-.032],[.0167,.031,.074,-.032]];
  const shoe=[[.015,.03,.073,-.032],[.022,.03,.071,-.031],[.029,.03,.069,-.031],
    [.036,.029,.061,-.025],[.044,.029,.052,-.018],[.059,.028,.039,-.007],
    [.064,.027,.032,.001],[.068,.025,.027,.001],[.064,.018,.021,.001]];
  function panels(rows,kind){
    b.panel(kind,n,rows.length-1,(u,v,i,k)=>{
      const a=u*TAU,[y,w,d,z]=rows[k],toe=cos(a);
      const q=V(ankle.x+w*power(sin(a))-.003*toe*s,y+.002*toe**4,ankle.z+z-d*power(toe));
      return [q,.78+.22*v,u,v];
    });
  }
  panels(sole,13);panels(shoe,12);
  b.oval(22,ankle.x,.003,ankle.z-.031,.032,.003,.073,.723,b.fine?16:9);
  const change=ankle.clone().add(V(.02*s,-.007,-.036));
  if(!b.fine)return;
  b.cord(20,[change.clone().add(V(s*.008,.001,-.024)),
    change.clone().add(V(s*.01,-.005,.001)),change.clone().add(V(.009*s,.008,.051))],.0025);
  for(let i=0;i<4;i++){
    const z=ankle.z-.072+.0105*i,y=.044+.004*i;
    b.cord(26,[V(ankle.x-.018,y-.004,z),V(ankle.x,y+.001,z+.004),V(ankle.x+.017,y-.002,z+.009)],.00139,.948,4);
  }
}

function ticket(b,j,m,style){
  const wrist=j('hand'),d=j('elbow').sub(wrist).normalize();
  const X=V(-d.y,d.x,0).normalize(),Z=X.clone().cross(d);
  const sign=m?-1:1;
  b.bone=7+m*7;
  function band(type,h,width,r){
    const n=b.fine?34:12;
    const rings=b.fine?[[0,.77],[0,.94],[.078,1],[.925,1],[1,.94],[1,.77]]:[[0,.84],[.1,1],[.9,1],[1,.84]];
    b.panel(type,n,rings.length-1,(u,v,i,k)=>{
      const angle=u*TAU;
      const [along,scale]=rings[k];
      const radius=r*scale;
      const p=wrist.clone().addScaledVector(d,h+(along-.5)*width)
        .addScaledVector(X,radius*.916*sin(angle)).addScaledVector(Z,radius*1.057*cos(angle));
      return [p,.61+.39*scale,u,along];
    },true);
  }
  if(style===1||style===3||style===4&&m===0){
    if(m){
      band(27,.018,.0137,.0168);
      band(style===3?37:19,.031,.0028,.01741);
      if(style===3){
        band(20,.041,.00512,.01858);
        band(22,.049,.00412,.01884);
      }
    }else if(style===3||style===1){
      const n=b.fine?21:12;
      for(let i=0;i<n;i++){
        const t=TAU*i/n;
        const p=wrist.clone().addScaledVector(d,.021).addScaledVector(X,.0161*sin(t))
          .addScaledVector(Z,.0179*cos(t));
        const r=b.fine?.00281:.00442;
        b.oval(i%4===0?19:style===1?22:20,p.x,p.y,p.z,r,r,r,.934,b.fine?6:4);
      }
    }
    return;
  }
  if(m&&(style===2||style===5)){
    band(style===5?20:27,.022,.015,.01679);
    return;
  }
  // One fabric access pass, a narrow optical strip and a worn steel bezel.
  band(m?27:22,.019,m?.0144:.0168,.01661);
  if(m)band(28,.033,.0061,.01758);
  if(!b.fine)return;
  band(m?22:27,m?.04:.034,m?.0036:.008,.0181);
  if(m)band(19,.047,.003,.01843);
  const radius=m?.0077:.0121;
  const spot=wrist.clone().addScaledVector(d,.019);
  const rings=[[1,.0141],[1,.0178],[.963,.0191],[.896,.0198],[.78,.0199],[.733,.0194]];
  function center(x,y,z){
    return spot.clone().addScaledVector(Z,x*radius).addScaledVector(d,y*radius).addScaledVector(X,sign*z);
  }
  b.panel(19,29,rings.length-1,(u,v,i,k)=>{
    const [r,h]=rings[k];
    return [center(cos(u*TAU)*r,sin(u*TAU)*r,h),.728+.272*v];
  },m>0);
  b.panel(m?30:29,29,3,(u,v)=>{
    const x=cos(TAU*u)*v,y=sin(TAU*u)*v;
    return [center(x*.756,y*.756,.01973-.00021*v),1,x,y];
  },m>0);
  if(!m){
    const p=center(1.,0,.016);
    b.oval(19,p.x,p.y,p.z,.0021,.0021,.0021,.961,10);
  }
}
export function accessories(person,lod,style=0){
  const cache=person.wardrobe??=[];
  const slot=lod+style*2;
  if(cache[slot])return cache[slot];
  const b=new Trim(lod===0);
  for(const [m,s] of sides.entries()){
    const j=k=>{
      const p=V(...person.joints[k]);p.x*=s;return p;
    };
    trainer(b,j,m,s);ticket(b,j,m,style);
  }
  necklace(b,person,style);
  return cache[slot]=b.finish();
}
