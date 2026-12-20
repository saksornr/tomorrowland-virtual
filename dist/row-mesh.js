import {T,TAU,sin,cos,mix,sides} from './model.js';
import {Trim,scalp} from './wear.js';
import {phone} from './recording.js';

const v=(...args)=>new T.Vector3(...args);

// A lock, lens or trainer is a handful of pixels beyond the front rows.
// Match the larger silhouette and leave fine strand work for groom.js.
function trim(person,style){
  const b=new Trim(false),on=scalp(person),center=on.center.z;
  const high=[.013,.012,.017,.004,.013,.009,.013,.024,.009,.007][style];
  b.panel(16,16,5,(u,h)=>{
    const a=u*TAU;
    const p=on(a,h,.002+high*(.291+.709*sin(h*2.148)));
    p.y+=sin(7*a)*.0029*sin(3.14*h);
    if(style===0||style===2)p.x+=h*.008;
    return [p,.69+.31*h];
  });
  if(style===4||style===6){
    const fall=style===4?.244:.135;
    b.panel(17,12,5,(u,t)=>{
      const a=mix(.826,TAU-.826,u);
      const p=on(a,(1-t)**6*.638,.012);
      const h=t*fall;
      p.y-=h*(.966+.091*cos(4.*a));
      p.x+=.016*t*sin(a);
      p.z+=.031*t;
      if(cos(a)>.12)p.z=mix(p.z,-.117,Math.min(1,t*1.92));
      else p.z+=Math.min(1,t*1.86)*Math.max(0,.078-p.z);
      return [p,.82+.18*t];
    });
  }
  if(style===5||style===8){
    const p=on(Math.PI,style===5?.632:.479,.017);
    if(style===5)b.oval(16,0,p.y+.011,p.z+.021,.026,.026,.029,1,8);
    else b.panel(17,7,5,(u,t)=>{
      const r=.022-.01*t;
      return [v(r*sin(u*TAU),p.y-t*.256,p.z+.067*t+r*cos(u*TAU))];
    });
  }
  if(style===3){
    b.oval(18,0,.958,center,.054,.056,.071,1,10);
    b.oval(18,0,.944,center-.086,.044,.003,.041,1,8);
  }
  const [x,y,z]=person.joints.eye;
  for(const [k,side] of sides.entries()){
    b.bone=4;
    b.panel(21,9,1,(u,r)=>[v(side*x+.017*r*sin(TAU*u),y+.012*r*cos(TAU*u),z-.017)]);
    const [ax,,az]=person.joints.ankle;
    b.bone=11+7*k;
    b.panel(12,8,3,(u,t,i,j)=>{
      const w=[.88,1,.89,.52][j];
      return [v(side*ax+.032*w*sin(TAU*u),[.001,.017,.037,.061][j],
        az-.032*(1-t*t)-.076*w*cos(TAU*u)),.761+.239*t];
    });
    const wrist=v(...person.joints.hand),elbow=v(...person.joints.elbow);
    const delta=elbow.sub(wrist).normalize();
    wrist.x*=side;delta.x*=side;
    b.bone=7+7*k;
    b.cord(k?27:22,[wrist.clone().addScaledVector(delta,.012),
      wrist.clone().addScaledVector(delta,.029)],.0176,.87,6);
  }
  const handset=phone(person).attributes;
  b.bone=15;
  const index=handset.chart.array.findIndex((x,i)=>i%4===0&&x===25)/4;
  if(index>=0)b.panel(25,1,1,(u,t,i,j)=>[v().fromBufferAttribute(handset.position,index+i+2*j)]);
  return b.finish();
}

// Use one indexed instanced mesh per cut and hair silhouette. Only a
// scalar index into the current pose texture changes between instances.
export function rowMesh(person,style,material,limit){
  const body=person.shapes[2](),gear=trim(person,style);
  const g=new T.InstancedBufferGeometry(),offset=body.attributes.position.count;
  for(const name of ['position','normal','chart','bone','strength']){
    const a=body.attributes[name],b=gear.attributes[name];
    const size=a.itemSize,values=new Float32Array(size*(a.count+gear.attributes.position.count));
    for(let i=0;i<a.count;i++)for(let j=0;j<size;j++)values[size*i+j]=a.getComponent(i,j);
    if(b)values.set(b.array,size*offset);
    else for(let i=offset;i<values.length/size;i++)values[i*size]=1;
    g.setAttribute(name,new T.BufferAttribute(values,size));
  }
  const indices=new Uint16Array(body.index.count+gear.index.count);
  indices.set(body.index.array);
  for(let i=0;i<gear.index.count;i++)indices[body.index.count+i]=offset+gear.index.array[i];
  g.setIndex(new T.BufferAttribute(indices,1));
  g.setAttribute('serial',new T.InstancedBufferAttribute(new Float32Array(limit),1).setUsage(T.DynamicDrawUsage));
  g.instanceCount=0;
  const mesh=new T.Mesh(g,material);
  mesh.frustumCulled=false;
  return mesh;
}
