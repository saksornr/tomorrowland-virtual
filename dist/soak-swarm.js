// Many small moving things in one draw: a fixed instance buffer that is
// refilled every frame and uploads only the part in use.
import {T} from './model.js';

export class Swarm{
  // fields: {name: floats per instance}
  constructor(shape,material,fields,capacity,order=4){
    const stride=Object.values(fields).reduce((a,b)=>a+b,0);
    this.stride=stride;this.capacity=capacity;this.count=0;
    this.data=new Float32Array(stride*capacity);
    this.buffer=new T.InstancedInterleavedBuffer(this.data,stride).setUsage(T.DynamicDrawUsage);
    const g=new T.InstancedBufferGeometry();
    for(const [name,attribute] of Object.entries(shape.attributes))g.setAttribute(name,attribute);
    g.setIndex(shape.index);
    let offset=0;
    for(const [name,size] of Object.entries(fields)){
      g.setAttribute(name,new T.InterleavedBufferAttribute(this.buffer,size,offset));offset+=size;
    }
    g.instanceCount=0;
    this.mesh=new T.Mesh(g,material);
    this.mesh.frustumCulled=false;this.mesh.visible=false;
    this.mesh.renderOrder=order;
  }
  begin(){this.count=0}
  // The offset of the next instance, or -1 once the buffer is full.
  next(){return this.count<this.capacity?this.stride*this.count++:-1}
  end(){
    const {mesh,buffer,count}=this;
    mesh.visible=count>0;
    mesh.geometry.instanceCount=count;
    if(!count)return;
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0,count*this.stride);
    buffer.needsUpdate=true;
  }
}
export function plane(ground=false){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(
    ground?[-1,0,-1,1,0,-1,-1,0,1,1,0,1]:[-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
  g.setIndex(ground?[0,2,1,2,3,1]:[0,1,2,2,1,3]);
  return g;
}
// Turns a direction into two axes across it.
export const basisShader=`
  void across(vec3 n,out vec3 a,out vec3 b){
    a=normalize(abs(n.y)<.94?cross(vec3(0.,1.,0.),n):cross(vec3(1.,0.,0.),n));
    b=cross(n,a);
  }
`;
