import {garden,oxford} from './details.js';
import {T,PI,TAU,sides,sin,cos,clamp} from './model.js';
import {Trim} from './wear.js';
import {necklace} from './neckwear.js';

const V=(...v)=>new T.Vector3(...v);
const power=x=>Math.sign(x)*Math.abs(x)**.74;
function trainer(b,j,m,s,boot=false,court=false){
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
  panels(sole,boot?22:13);panels(shoe,boot?45:12);
  b.oval(22,ankle.x,.003,ankle.z-.031,.032,.003,.073,.723,b.fine?16:9);
  if(boot){
    // The boot rim follows the shin. Overlap the instep flex panel so
    // the ankle stays closed at the extremes of the dance steps.
    b.bone=10+7*m;
    const knee=j('knee');
    const point=(u,h,r)=>{
      const a=TAU*u;
      return ankle.clone().lerp(knee,(h-ankle.y)/(knee.y-ankle.y))
        .add(V(r*sin(a),0,-r*1.09*cos(a)));
    };
    const cuff=(kind,rings)=>b.panel(kind,n,rings.length-1,(u,v,i,k)=>{
      const [h,r]=rings[k];
      return [point(u,h,r),.8+.2*v,u,v];
    });
    cuff(45,[[.027,.019],[.045,.027],[.062,.028],[.069,.026],[.075,.0285],[.086,.027],
      [.093,.0295],[.097,.0285],[.115,.0318],[.123,.034],[.126,.033],[.127,.022]]);
    cuff(22,[[.104,.03],[.105,.032],[.115,.034],[.117,.032]]);
    cuff(41,[[.062,.027],[.064,.029],[.066,.028]]);
    for(let i=0;i<(b.fine?7:4);i++){
      const a=.049+i*(b.fine?.009:.016);
      for(const sign of [-1,1]){
        const u=.063*sign;
        const hole=point(u,a,.03+.004*clamp((a-.071)/.04));
        b.oval(41,hole.x,hole.y,hole.z,.0026,.00255,.00186,.9,6);
        b.cord(22,[hole,point(0,a+.003,.037),point(-u,a+.008,.032)],.0015);
      }
    }
    return;
  }
  if(court){
    // A layered leather heel, toe piping, and crossed flat laces. Keep
    // the footprint shared with the locomotion and stair solver.
    panels([[.015,.0321,.075,-.032],[.018,.0326,.074,-.032],[.019,.031,.072,-.032]],26);
    // The little bit of sock above the padded collar follows the lower
    // leg. It covers the instep when the toe pushes off a stair tread.
    const knee=j('knee');
    b.bone=10+7*m;
    b.panel(14,n,4,(u,v)=>{
      const y=.037+.064*v,a=TAU*u,r=.019+.0026*v;
      const p=ankle.clone().lerp(knee,(y-ankle.y)/(knee.y-ankle.y));
      return [p.add(V(r*sin(a),0,-r*1.06*cos(a))),.57+.24*v,u,v];
    });
    b.bone=11+7*m;
    if(!b.fine)return;
    // Sample each eyelet on the leather upper. Lace ends follow the
    // curved sides and one row passes over the other at every crossing.
    const upper=(a,row,lift)=>{
      const k=Math.floor(row),t=row-k;
      const [y,w,d,z]=shoe[k].map((x,i)=>x+(shoe[k+1][i]-x)*t);
      const toe=cos(a);
      return V(ankle.x+(w+lift)*power(sin(a))-.003*s*toe,
        y+.002*toe**4+.83*lift,ankle.z+z-(d+.56*lift)*power(toe));
    };
    for(let i=0;i<=5;i++){
      const row=3.08+.437*i;
      for(const side of [-1,1]){
        const eye=upper(side*.483,row,.00054);
        b.oval(37,eye.x,eye.y,eye.z,.00219,.00204,.00231,.914,8);
        if(i===5)continue;
        const points=Array.from({length:9},(_,j)=>{
          const t=j/8;
          return upper(side*.483*(1-2*t),row+.437*t,.00168+(.00138+side*.00082)*sin(t*PI));
        });
        b.cord(26,points,.00139,.958,6);
      }
    }
    return;
  }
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
    const silver=person.cut===8;
    trainer(b,j,m,s,silver,person.cut===9);
    ticket(b,j,m,style===36?0:style===34?3:silver||style>=6?1:style);
  }
  if(style===35)garden(b,person);
  if(style===36)oxford(b,person);
  else if(person.cut<8)necklace(b,person,style);
  return cache[slot]=b.finish();
}
