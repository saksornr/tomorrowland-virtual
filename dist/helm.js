import {T,PI} from './model.js';

// The console, driver and camera use the launch's local coordinates. The
// hull origin is on the waterline. All dimensions are in 8 m scene units.
export const pilotSeat=.028,helmHeight=.149,helmDepth=-.065,helmTilt=-.36,rim=.031;
export const steeringAngle=body=>body.mode==='boat'?body.steer*.87:0;
export function attitude(body){
  const pitch=.024*Math.abs(body.speed)+.81*(body.swell?.pitch||0);
  return new T.Euler(pitch,body.heading,body.lean+.73*(body.swell?.roll||0),'YXZ');
}
export function aboard(body,x,y,z){
  const v=new T.Vector3(x,y,z).applyEuler(attitude(body));
  return v.set(body.x+v.x,body.y-.121+v.y,body.z+v.z);
}

// Solve in model space. The elbow lies on the circle where the two
// segment lengths meet. Project a low, outward pole onto that circle so
// the elbows keep a natural bend as the hands follow the turning rim.
export function grip(scale){
  const V=(...v)=>new T.Vector3(...v);
  const shoulder=V(),elbow=V(),wrist=V(),axis=V(),pole=V();
  const R=new T.Quaternion(),local=new T.Matrix4(),rotate=new T.Matrix4();
  const flip=new T.Matrix4().makeRotationX(PI/2+.238);
  const transform=new T.Matrix4(),shift=new T.Matrix4();
  const bind=s=>{
    const a=V(.129*s,.749,0),b=V(.131*s,.59,0),c=V(.131*s,.419,-.017);
    return {a,b,c,arm:b.clone().sub(a).normalize(),fore:c.clone().sub(b).normalize()};
  };
  const left=bind(-1),right=bind(1);
  const l=left.a.distanceTo(left.b),r=left.b.distanceTo(left.c);
  function align(m,base,from,to,dir){
    R.setFromUnitVectors(dir,pole.subVectors(to,from).normalize());
    m.makeRotationFromQuaternion(R).setPosition(from);
    m.multiply(shift.makeTranslation(-base.x,-base.y,-base.z));
  }
  return (pose,body,index,s)=>{
    const {a,b,c,arm,fore}=s<0?left:right;
    const theta=steeringAngle(body)+s*.392;
    local.makeRotationX(helmTilt).multiply(rotate.makeRotationZ(theta));
    local.setPosition(0,(helmHeight-pilotSeat)/scale,helmDepth/scale);
    wrist.set(s*(rim/scale+.016),-.005,.0415).applyMatrix4(local);
    shoulder.copy(a).applyMatrix4(pose[1]);
    axis.subVectors(wrist,shoulder);
    const d=Math.max(.001,axis.length());
    axis.multiplyScalar(1/d);
    const along=(l*l-r*r+d*d)/(2*d);
    pole.set(.53*s,-1,.15);
    pole.addScaledVector(axis,-axis.dot(pole)).normalize();
    elbow.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)));
    align(pose[index],a,shoulder,elbow,arm);
    align(pose[index+1],b,elbow,wrist,fore);
    transform.multiplyMatrices(local,flip).setPosition(wrist);
    pose[index+2].multiplyMatrices(transform,shift.makeTranslation(-c.x,-c.y,-c.z));
  };
}
