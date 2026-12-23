import {T,PI,TAU,cos,sin} from './model.js';
import {head} from './lighting.js';

// Dial marks and gauge needles share one calibration. The compass points
// along the boat's heading, even when the driver is looking over a shoulder.
const span=2.43;
const scales=[
  ['DRIVE',['R','N','F'],10],
  ['RPM × 1k',['0','1','2','3','4','5','6'],5],
  ['',['N','W','S','E'],9],
  ['RUDDER',['P','0','S'],8],
  ['km/h',['0','20','40','60','80','100'],5]
];
export function dialAngles(v,speed){
  const revs=.81+speed*1.54+Math.abs(v.forward)*.48;
  return [-v.forward*span,span*(1-revs/3),v.heading,v.steer*span,
    span*(1-28.8*speed/50)];
}

// Generate a small shared faceplate texture on first boarding. No image
// download or per-frame canvas painting is needed for the instrumentation.
export function faceplates(U){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  canvas.width=1280;canvas.height=256;
  const vertices=[],uv=[];
  const ink='#fff3d2',cyan='#8cf5ff',red='#ff754d';
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const [i,[name,labels,steps]] of scales.entries()){
    ctx.save();ctx.translate(128+i*256,128);
    const face=ctx.createRadialGradient(-22,-73,0,0,0,125);
    face.addColorStop(0,'#283f51');face.addColorStop(.67,'#081629');face.addColorStop(1,'#050910');
    ctx.fillStyle=face;ctx.fillRect(-128,-128,256,256);
    const compass=i===2,n=steps*(labels.length-(compass?0:1));
    for(let k=0;k<(compass?n:n+1);k++){
      const a=compass?TAU*k/n:span*(1-2*k/n),major=k%steps===0;
      const tint=compass&&k===0||i===1&&k>n*.83||i===3&&k<n*.26?red:
        i===3&&k>n*.74?'#75ffb6':major?ink:cyan;
      ctx.save();ctx.rotate(-a);ctx.fillStyle=tint;
      ctx.fillRect(major?-3:-1.6,-117,major?6:3.2,major?21:10);
      ctx.restore();
      if(major){
        ctx.fillStyle=tint;ctx.font=compass?'bold 33px sans-serif':'bold 24px sans-serif';
        ctx.fillText(labels[k/steps],-sin(a)*76,-cos(a)*76);
      }
    }
    if(!compass){
      ctx.fillStyle=cyan;ctx.font='bold 19px sans-serif';
      ctx.fillText(name,0,85);
    }
    for(const r of [45,120]){
      ctx.strokeStyle=r===45?'#396174':'#89e1f5';ctx.lineWidth=r===45?1.6:3;
      ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke();
    }
    ctx.restore();
    function add(x,y){
      vertices.push((i-2)*.029+x*.0101,y*.0101,.01257);
      uv.push((i+.5+x*.5)/5,.5+y*.5);
    }
    for(let k=0;k<48;k++){
      add(0,0);
      for(const theta of [k*TAU/48,(k+1)*TAU/48])add(cos(theta),sin(theta));
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const faces=new T.CanvasTexture(canvas);
  const material=new T.ShaderMaterial({
    uniforms:{...U,faces:{value:faces}},
    vertexShader:`
      varying vec2 coord;
      varying vec3 N,P;
      void main(){
        N=normalize(mat3(modelMatrix)*vec3(0.,0.,1.));
        P=(modelMatrix*vec4(position,1.)).xyz;
        coord=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:head+`
      varying vec2 coord;
      varying vec3 N,P;
      uniform sampler2D faces;
      void main(){
        vec3 V=normalize(cameraPosition-P);
        vec3 R=reflect(-V,N);
        vec3 ink=texture2D(faces,coord).rgb;
        float sheen=pow(1.-sat(dot(N,V)),4.);
        float glow=smoothstep(.21,.59,ink.g);
        vec3 color=ink*mix(vec3(.86),vec3(.79,1.04,1.24),night*glow);
        color+=vec3(.37,.57,.76)*sat(R.y)*(.21+.61*sheen)*(1.-night*.64);
        color+=vec3(1.,.83,.62)*pow(sat(dot(R,sunsetSun)),143.)*(1.-nightfall);
        #ifdef GPU
          gNormal=normalize(N);gRoughness=.12;gSpecular=vec3(.045);gClass=1.;gReflect=.8;
        #endif
        gl_FragColor=vec4(finish(color),1.);
      }`
  });
  return new T.Mesh(geometry,material);
}
