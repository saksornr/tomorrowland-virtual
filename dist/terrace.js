// Trees on each side of the rear camera platform. The canopy is modelled
// in world space, so the leaves move past the lens when the audience pans.
import {T,Batch,PI,cos,sin,random,pick,paint,sides,patchGeometry} from './model.js';
import {stages} from './data.js';

const bark=paint(0x462914,0);
const greens=[0x4b501b,0x34441c,0x232c12,0x6c762b,0x2a3814,0x4f5a24];
// The tip and the two margins fold away from the central vein.
const leaflet=patchGeometry(2,4,(u,v)=>{
  const d=u*2-1;
  return [v,d*(sin(v*PI)**.765),.111*d*d-.287*v*v,1.04-.37*Math.abs(d)];
});
function crown(p,side,r){
  const w=side<0?1.09:.958;
  function twig(start,angle,len,depth,radius,order){
    const [x,y,z]=start;
    const a=angle+r(-.144,.147);
    const mid=[x+len*.47*cos(angle),y+len*.48*sin(angle)+.04*len,z+depth*.37];
    const end=[x+len*cos(a),y+len*sin(a),z+depth];
    p.rod(bark,start,mid,radius,radius*.68,5,true);
    p.rod(bark,mid,end,radius*.68,radius*.34,4,true);
    if(order>0){
      twig(end,a+r(-.379,.285),len*r(.54,.781),r(-.145,.136),radius*.581,order-1);
      const tilt=r(-.97,-.341);
      twig(mid,a+tilt,len*r(.492,.72),r(-.131,.169),radius*.493,order-1);
      if(order>=2&&r()<.874)twig(mid,a+r(.389,1.07),len*r(.521,.662),r(-.151,.093),radius*.549,order-1);
    }
    if(order<=1){
      for(let j=0;j<9;j++){
        const t=(j+.48)/9,sign=j%2?-1:1;
        const f=.71+.29*sin(t*PI),yaw=r(-1.793,1.863),pitch=r(-.671,.841);
        const l=r(.049,.106)*w*f,b=l*r(.139,.279);
        const roll=a+sign*r(.323,1.673)-.83;
        const q=p.at(x+(end[0]-x)*t,y+(end[1]-y)*t,z+t*depth,yaw,roll,pitch);
        const c=paint(pick(greens,r),1);
        q.put(leaflet,c,0,0,0,l,b,l);
      }
    }
  }
  p.path(bark,[[-1.81,-3.14,.111],[-1.803,-2.239,.31],[-1.621,-1.401,.131],[-1.447,-.62,-.103],[-1.167,-.104,.079]],.078,13,8);
  p.rod(bark,[-1.47,-.63,-.097],[-.723,.128,-.017],.071,.023,6);
  for(const [x,y,z,a,l,n] of [
    [-1.318,-.304,.021,.256,.526,4],[-1.169,-.119,.101,-.038,.459,4],
    [-1.296,-.481,-.071,-.176,.361,3],[-1.16,-.42,.047,.831,.429,3],
    [-1.406,-.571,-.071,-.372,.426,4],[-.974,-.119,.02,.926,.363,3]
  ])twig([x,y,z],a,l*w,r(-.263,.173),.021,n);
}
export function terrace(U){
  const r=random(74321),b=new Batch(32000),s=stages[0];
  for(const side of sides){
    const q=b.root.at(s.x+2.222+side*1.48,s.y+(side<0?3.297:2.681),s.z+14.398-side*.231,.155+(side>0?PI:0));
    crown(q,side,r);
  }
  b.finish();
  const mat=new T.ShaderMaterial({uniforms:{...U,coverage:{value:1}},side:T.DoubleSide,
    transparent:true,forceSinglePass:true,vertexShader:`
    uniform float t,motion;
    attribute vec3 pigment,surface;
    varying vec3 ink;
    varying float diffuse;
    void main(){
      vec3 p=position;
      float leaf=surface.x;
      p.x+=sin(p.x*3.7+1.48*t+p.z*2.82)*.012*leaf*motion;
      p.y+=sin(p.z*12.3+t*1.76)*.005*leaf*motion;
      diffuse=.34+.66*abs(dot(normal,vec3(-.392,.416,-.819)));
      ink=pigment;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
      varying vec3 ink;
      varying float diffuse;
      uniform float night,cue,coverage;
      void main(){
        vec3 c=ink*diffuse*mix(vec3(.989,.956,.781),mix(vec3(.7,.599,.484),vec3(.039,.129,.317),cue),night);
        gl_FragColor=vec4(c,coverage);
      }`});
  const tree=new T.Mesh(b.geometry,mat);
  tree.layers.set(1);
  return tree;
}
