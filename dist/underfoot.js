import {T,TAU,random,cos,sin} from './model.js';
import {head} from './lighting.js';
import {solarShader} from './sunlight.js';
import {groundingShader} from './grounding.js';
import {shoreIslands,groundSheets} from './routes.js';
import {scale,width,height,clear,ground} from './terrain.js';

// The walkable surface cells form a stable world grid. Refill the nearby
// patch in quarter-unit increments. A cell always produces the same tuft,
// including when the observer turns around or changes graphics quality.
const span=80;
// Reject entire tufts before evaluating local lamps or sending any blades
// to the GPU. The guard band covers the bend of a blade plus the allowed
// displacement and rotation of the camera between buffer updates.
export function lawnWindow(){
  const frustum=new T.Frustum(),eye=new T.Vector3(),rotation=new T.Quaternion();
  const lens=new T.Matrix4(),clip=new T.Matrix4();
  return {
    update(camera){
      if(eye.distanceToSquared(camera.position)<.05**2&&
        Math.abs(rotation.dot(camera.quaternion))>.99969&&lens.equals(camera.projectionMatrix))return false;
      eye.copy(camera.position);rotation.copy(camera.quaternion);lens.copy(camera.projectionMatrix);
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(lens,camera.matrixWorldInverse));
      return true;
    },
    includes(x,y,z){
      const margin=.094+.054*Math.sqrt((x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2);
      for(let i=0;i<6;i++){
        const p=frustum.planes[i],n=p.normal;
        if(n.x*x+n.y*y+n.z*z+p.constant< -margin)return false;
      }
      return true;
    }
  };
}

// Omit roots under the ground sheets and stand bases, allowing for a
// leaning blade at the edge. The rest of the seeded lawn is unchanged.
const coveredRows=new Map();
for(const {x,z,w,d} of groundSheets){
  const row={left:x-w-.013,right:x+w+.013};
  for(let j=Math.floor((z-d-.013)*scale);j<(z+d+.013)*scale;j++){
    const k=j+height/2;
    if(!coveredRows.has(k))coveredRows.set(k,[]);
    coveredRows.get(k).push(row);
  }
}
export function lawn(field,lights,centerX,centerZ,radius,roots,spill,view){
  let n=0;
  const cx=centerX+width/2,cz=centerZ+height/2,r=radius*scale+10;
  const extent=Math.ceil(r);
  for(let v=-extent;v<=extent;v++){
    const j=cz+v;
    if(j<0||j>=height)continue;
    const cover=coveredRows.get(j);
    const edge=Math.floor(Math.sqrt(Math.max(0,r*r-v*v)));
    root:for(let i=Math.max(0,cx-edge);i<=Math.min(width-1,cx+edge);i++){
      const k=j*width+i,word=field.grid[k];
      if(word>>14!==2||!clear(word))continue;
      let seed=Math.imul(k^(k>>>11),0x45d9f3b);
      seed=Math.imul(seed^(seed>>>16),0x45d9f3b)>>>0;
      const x=(i+.14+(seed&255)*.00281-width/2)/scale;
      if(cover)for(const r of cover)if(x>=r.left&&x<=r.right)continue root;
      const z=(j+.14+((seed>>>8)&255)*.00281-height/2)/scale;
      const y=ground(word);
      if(view&&!view.includes(x,y,z))continue;
      roots[4*n]=x;roots[4*n+1]=y;roots[4*n+2]=z;roots[4*n+3]=(seed>>>16)/65536;
      const rgb=lights.at(x,y+.006,z);
      for(let q=0;q<3;q++)spill[n*3+q]=Math.min(255,rgb[q]*118);
      n++;
    }
  }
  return n;
}

function blades(parent,U,field,lights){
  const geo=new T.InstancedBufferGeometry(),points=[],indices=[];
  const rand=random(81743);
  // Curved ribbons, each with its own heel width, bend and tapered tip.
  for(let i=0;i<6;i++){
    const a=TAU*i/6+rand(-.37,.37),s=sin(a),c=cos(a);
    const dist=rand(.002,.009),w=rand(.00057,.00113);
    const lean=rand(.001,.007),h=rand(.0063,.0126),k=points.length/3;
    const vertex=(side,v)=>{
      const d=dist+lean*v*v;
      points.push(d*s+side*w*c,h*v,d*c-side*w*s);
    };
    vertex(-1,0);vertex(1,0);vertex(-.693,.54);vertex(.693,.54);vertex(0,1);
    indices.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4);
  }
  geo.setIndex(indices);
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const count=(2*span+1)**2;
  const roots=new T.InstancedBufferAttribute(new Float32Array(4*count),4).setUsage(T.DynamicDrawUsage);
  const spill=new T.InstancedBufferAttribute(new Uint8Array(3*count),3,true).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('root',roots);geo.setAttribute('spill',spill);
  const steps=Array.from({length:4},()=>new T.Vector3(0,0,0));
  const uniforms={...U,extent:{value:0},bends:{value:steps}};
  const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:`
    attribute vec4 root;
    attribute vec3 spill;
    uniform float t,motion,extent;
    uniform vec4 bodyOrigin;
    uniform vec3 soles[2],bends[4];
    varying vec3 P,lamp,data;
    float load(vec2 d){return max(0.,1.-dot(d,d)*1584.);}
    void main(){
      vec2 d=root.xz-cameraPosition.xz;
      float visibility=1.-smoothstep(.48*extent,extent,length(d));
      float a=root.w*6.2832;
      vec2 r=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xz;
      vec2 p=root.xz+r;
      float press=0.;
      vec2 push=vec2(0.);
      if(bodyOrigin.w>=0.&&length(root.xz-bodyOrigin.xz)<.413){
        vec2 rel=p-bodyOrigin.xz;
        for(int i=0;i<2;i++){
          vec2 offset=rel-soles[i].xz;
          float weight=load(offset)*(1.-smoothstep(.001,.021,bodyOrigin.y+soles[i].y-root.y));
          press=max(press,weight);
          push+=offset*weight*.55;
        }
        for(int i=0;i<4;i++)press=max(press,load(p-bends[i].xy)*bends[i].z);
      }
      float height=position.y*(.76+.51*fract(231.54*root.w));
      float wind=sin(p.x*7.2+p.y*4.+motion*t*1.84)+.51*sin(p.y*16.3-p.x*8.2+motion*t*2.74);
      float tip=height*79.;
      p+=(push+vec2(.0018+.0015*wind,.0006*wind))*tip*tip;
      P=vec3(p.x,root.y-.00148+height*(1.-.844*press)*visibility,p.y);
      data=vec3(tip*visibility,fract(67.41*root.w),root.w);
      lamp=spill*2.161;
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,fragmentShader:head+solarShader+groundingShader+`
    varying vec3 P,lamp,data;
    void main(){
      float tip=min(1.,data.x);
      float sun=directVisibility(P,vec3(0.,1.,0.),1.);
      float back=pow(max(0.,dot(normalize(P-cameraPosition),sunKey)),4.);
      vec3 blade=mix(vec3(.208,.374,.156),vec3(.453,.557,.221),data.y);
      blade=mix(blade,vec3(.594,.539,.297),smoothstep(.96,1.,data.z));
      blade*=.625+.67*tip;
      vec3 daylight=vec3(.55,.654,.729)+vec3(.706,.632,.526)*sun*(.71+back*.54);
      vec3 dusk=mix(vec3(.273,.342,.514),vec3(.123,.202,.436),nightfall)+lamp*.85;
      vec3 light=mix(daylight,dusk,night);
      vec3 col=blade*light+.074*sun*tip*tip*(1.-night)*vec3(.973,1.,.572);
      #ifdef GPU
        gNormal=vec3(0.,1.,0.);gRoughness=.9;gSpecular=vec3(.03);gClass=3.;gReflect=0.;
      #endif
      gl_FragColor=vec4(finish(col*bodyShade(P,sun)*baseShade(P)),1.);
    }`});
  const mesh=new T.Mesh(geo,material);
  mesh.frustumCulled=false;mesh.visible=false;
  parent.add(mesh);
  const grassView=lawnWindow();
  let lastX,lastZ;
  return (j,camera,quality,quick)=>{
    const p=camera.position;
    if(!j.walking||p.y>j.y+1.31){mesh.visible=false;return}
    const radius=quick?.513:[.771,1.08,1.394][quality];
    const x=Math.round(p.x*4)*12,z=Math.round(p.z*4)*12;
    if(grassView.update(camera)||x!==lastX||z!==lastZ||radius!==uniforms.extent.value){
      lastX=x;lastZ=z;
      uniforms.extent.value=radius;
      geo.instanceCount=lawn(field,lights,x,z,radius,roots.array,spill.array,grassView);
      if(geo.instanceCount)for(const a of [roots,spill]){
        a.clearUpdateRanges();
        a.addUpdateRange(0,geo.instanceCount*a.itemSize);a.needsUpdate=true;
      }
    }
    mesh.visible=geo.instanceCount>0;
    if(!mesh.visible)return;
    for(let i=0;i<steps.length;i++){
      const m=j.marks.at(-1-i);
      if(m&&m.surface===2)steps[i].set(m.x,m.z,.874*Math.max(0,1-(j.time-m.time)*.72));
      else steps[i].z=0;
    }
  };
}

// Imprinted soles modulate the existing sand so its grain, shadow and
// lantern colours show through. The heel, arch, toe and tread use local
// coordinates for each shoe. The lip catches light on the downhill side.
function impressions(parent,U){
  const elevation=shoreIslands.find(i=>i.dock===4).y;
  const geom=new T.InstancedBufferGeometry();
  geom.setIndex([0,1,2,2,1,3]);
  geom.setAttribute('position',new T.Float32BufferAttribute([-1,0,-1,1,0,-1,-1,0,1,1,0,1],3));
  const stamps=new T.InstancedBufferAttribute(new Float32Array(40*4),4).setUsage(T.DynamicDrawUsage);
  geom.setAttribute('printInfo',stamps);
  const mat=new T.ShaderMaterial({
    uniforms:{...U,sandY:{value:elevation}},side:T.DoubleSide,transparent:true,forceSinglePass:true,
    blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.ZeroFactor,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      attribute vec4 printInfo;
      uniform float sandY;
      uniform vec3 sunKey;
      varying vec2 uvSole,axis;
      varying float pressure;
      void main(){
        vec2 d=position.xz*vec2(.0124,.021);
        float a=printInfo.z,c=cos(a),s=sin(a);
        mat2 turn=mat2(c,-s,s,c);
        vec2 p=printInfo.xy+turn*d;
        uvSole=d*vec2(125.*sign(printInfo.w),57.);
        pressure=abs(printInfo.w);
        axis=(sunKey.xz*turn)*vec2(sign(printInfo.w),1.);
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,sandY+.00014,p.y,1.);
      }`,fragmentShader:head+`
      varying vec2 uvSole,axis;
      varying float pressure;
      void main(){
        vec2 p=uvSole;
        float arch=exp(-48.*(p.y-.23)*(p.y-.23));
        p.x+=.097-.16*p.y-.176*arch;
        float edge=length(vec2(p.x*(1.22+arch*.29+p.y*.13),max(.0,abs(p.y)-.582)*2.36));
        float grain=noise(p*vec2(36.,71.));
        float q=edge+.178*(grain-.5);
        float depth=1.-smoothstep(.65,1.08,q);
        float rib=smoothstep(.1,.92,cos(37.*p.y+3.*abs(p.x)));
        float relief=dot(normalize(vec2(p.x,p.y*.33)+.0001),axis);
        float lip=exp(-26.*(q-.938)*(q-.938));
        float mark=depth*(.16+.141*rib+.127*grain)-.31*lip*relief;
        gl_FragColor=vec4(vec3(1.)-vec3(.907,1.,1.05)*mark*pressure,1.);
      }`
  });
  const mesh=new T.Mesh(geom,mat);mesh.frustumCulled=false;
  parent.add(mesh);
  return j=>{
    let n=0;
    if(j.island===4&&j.mode!=='boat')for(const m of j.marks){
      if(m.surface!==3)continue;
      const amount=Math.min(1,(90-(j.time-m.time))/26);
      if(amount>.001)stamps.setXYZW(n++,m.x,m.z,m.angle,m.side*amount);
    }
    mesh.visible=n>0;
    if(n){geom.instanceCount=n;stamps.needsUpdate=true}
  };
}

export function underfoot(parent,U,field,lights){
  const grass=blades(parent,U,field,lights),sand=impressions(parent,U);
  return (body,camera,quality,quick)=>{
    grass(body,camera,quality,quick);
    sand(body);
  };
}
