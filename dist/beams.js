import {T,TAU,cos,sin} from './model.js';
import {head} from './lighting.js';

// The mesh only bounds the fragment work. Each instance encloses its entire
// light cone, including the end caps for views looking directly up the beam.
function hull(list){
  const geometry=new T.InstancedBufferGeometry();
  const sides=10,position=[],index=[];
  for(let j=0;j<sides;j++){
    const a=TAU*j/sides;
    const i=j*2,k=(i+2)%(sides*2);
    for(const v of [0,1])position.push(cos(a),sin(a),v);
    index.push(i,k,i+1,i+1,k,k+1);
    if(j>0&&j<sides-1)index.push(0,k,i,1,i+1,k+1);
  }
  geometry.setIndex(index);
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  const data=list.flatMap(({from,to,c,width,intensity,wave,id})=>[...from,...to,...c,width,intensity,wave,id]);
  const instances=new T.InstancedInterleavedBuffer(new Float32Array(data),13);
  for(const [i,name] of ['start','end','lamp','params'].entries())
    geometry.setAttribute(name,new T.InterleavedBufferAttribute(instances,3,i*3));
  geometry.setAttribute('venue',new T.InterleavedBufferAttribute(instances,1,12));
  geometry.instanceCount=list.length;
  return geometry;
}

// Keep programme edits in venue order. Compact only the GPU copy, and
// enclose the full sweep and desk cue so a moving tip cannot pop in.
function beamVisibility(geometry,list){
  const source=geometry.attributes.start.data;
  const live=new T.InstancedInterleavedBuffer(source.array.slice(),13).setUsage(T.DynamicDrawUsage);
  const bounds=list.map(({from,to,width,wave})=>{
    const r=1.06*(.026+width)+.002,w=Math.abs(wave);
    const span=new T.Vector3(r+3.61*w,r+1.28*w,r+1.12*w);
    const end=new T.Vector3().fromArray(to);
    return new T.Box3().setFromCenterAndSize(end,span.multiplyScalar(2))
      .expandByPoint(end.fromArray(from)).expandByScalar(.028);
  });
  geometry.userData.programme={lamp:geometry.attributes.lamp,params:geometry.attributes.params};
  for(const name of ['start','end','lamp','params','venue']){
    const a=geometry.attributes[name];
    geometry.setAttribute(name,new T.InterleavedBufferAttribute(live,a.itemSize,a.offset));
  }
  const order=new Int32Array(list.length).fill(-1);
  let version=-1;
  return frustum=>{
    const data=source.array;
    let n=0,changed=false;
    for(let i=0;i<bounds.length;i++){
      if(!frustum.intersectsBox(bounds[i]))continue;
      if(order[n]!==i||version!==source.version){
        order[n]=i;changed=true;
        for(let k=0;k<13;k++)live.array[n*13+k]=data[i*13+k];
      }
      n++;
    }
    geometry.instanceCount=n;
    if(changed){
      const end=Math.max(live.updateRanges[0]?.count||0,n*13);
      live.clearUpdateRanges();live.addUpdateRange(0,end);live.needsUpdate=true;
    }
    if(version!==source.version)order.fill(-1,n);
    version=source.version;
  };
}

const shared=head+`
  varying vec3 origin,axis,world,tint;
  varying float span,spread;
  const float lensRadius=.026;
`;
const vertexShader=shared+`
  attribute vec3 start,end,lamp,params;
  attribute float venue;
  void main(){
    float featured=1.-step(.4,abs(track+1.-venue));
    float sweep=sin(phase*.31+start.y*.52+venue*1.85)*motion;
    float drift=cos(t*.71+start.x*.57)*motion;
    vec3 delta=end-start+params.z*vec3(sweep*.76+drift*.35,0.,drift*.68+sweep*.43);
    if(deskCue.x>.5){
      delta.x+=deskCue.y*params.z*sign(start.x)*mix(1.71,-2.49,cue);
      delta.y+=deskCue.y*params.z*1.276;
    }
    span=length(delta);
    axis=delta/span;
    origin=start;
    spread=params.x;
    vec3 x=normalize(cross(abs(axis.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.),axis));
    vec3 y=cross(axis,x);
    float radius=lensRadius+spread*position.z;
    world=start+delta*position.z+1.06*radius*(x*position.x+y*position.y);
    float f=mix(.955,1.31,featured)*(.83+.27*energy+.36*thump);
    float stage=1.-step(.3,abs(venue-1.));
    vec3 color=mix(lamp,vec3(.32,.694,1.),stage*cue);
    float gain=mix(.169,1.27,night)*(1.-theater*(1.-cue)*.741);
    if(deskCue.x>.5)gain+=stage*(.286+deskCue.y*.863);
    tint=color*params.y*f*gain;
    vec4 view=viewMatrix*vec4(world,1.);
    tint*=1.-sat(haze)*.894*smoothstep(viewDepth*1.13,viewDepth*2.,-view.z);
    gl_Position=projectionMatrix*view;
  }`;
const fragmentShader=shared+`
  uniform highp sampler2D occluders;
  uniform vec2 invFrame,clip;

  float density(vec3 p){
    vec3 q=p-origin;
    float z=clamp(dot(q,axis)/span,0.,1.);
    float radius=lensRadius+z*spread;
    vec3 offset=(q-axis*(span*z))/radius;
    float r2=dot(offset,offset);
    float core=.49*exp(-r2*6.7)+.51*(1.-smoothstep(.12,.983,r2));
    vec2 air=p.xy*1.321+p.z*vec2(.94,-.516);
    float mist=.553+.83*noise(air+vec2(.31,-.139)*t)+.191*noise(air*4.17-.428*t);
    return core*mist*(1.-smoothstep(.09,1.,z))/(.097+radius);
  }
  void main(){
    vec3 ray=normalize(world-cameraPosition);
    float axial=dot(ray,axis);
    float eyeZ=-(viewMatrix*vec4(ray,0.)).z;
    // Recenter on the plane through the projector to keep small sources
    // numerically stable even from the far side of the island.
    float center=dot(origin-cameraPosition,ray);
    vec3 o=cameraPosition+ray*center-origin;
    float z=dot(o,axis);
    float slope=spread/span;
    float radius=lensRadius+slope*z;
    vec3 d=ray-axial*axis;
    vec3 q=o-z*axis;
    float dr=slope*axial;
    float a=dot(d,d)-dr*dr;
    float b=dot(q,d)-radius*dr;
    float c=dot(q,q)-radius*radius;
    float determinant=b*b-a*c;
    float first=clip.x/eyeZ-center,last=length(world-cameraPosition)-center;
    if(abs(axial)>.00001){
      float front=-z/axial,back=(span-z)/axial;
      first=max(first,min(front,back));
      last=min(last,max(front,back));
    }else if(z<0.||z>span)discard;
    // Clip the viewing segment to the finite positive nappe of the cone.
    if(a>.000001){
      if(determinant<=0.)discard;
      float root=sqrt(determinant);
      first=max(first,(-b-root)/a);
      last=min(last,(-b+root)/a);
    }else if(a<-.000001){
      if(determinant>0.){
        float root=sqrt(determinant);
        if(axial>0.)first=max(first,(-b-root)/a);
        else last=min(last,(-b+root)/a);
      }
    }else if(b>0.)last=min(last,-.5*c/b);
    else if(b<0.)first=max(first,-.5*c/b);
    else if(c>0.)discard;
    if(hdr>.5){
      vec2 screen=gl_FragCoord.xy*invFrame;
      #ifdef GPU
        screen.y=1.-screen.y; // depth from the G-buffer, which starts at the top
      #endif
      float depth=texture2D(occluders,screen).r;
      float limit=clip.x*clip.y/(clip.y-depth*(clip.y-clip.x));
      last=min(last,limit/eyeZ-center);
    }
    if(last<=first)discard;
    // In direct mode the depth test uses the beam entrance, not the hull
    // exit. In HDR the segment already ends at the nearest visible object.
    float nearZ=max(clip.x,(center+first)*eyeZ);
    gl_FragDepth=clip.y*(nearZ-clip.x)/((clip.y-clip.x)*nearZ);
    vec3 start=origin+o+ray*first;
    vec3 path=ray*(last-first);
    float fog=.278*density(start+path*.113)+.444*density(start+path*.5)+.278*density(start+path*.887);
    float phaseGain=1.+1.86*pow(sat(-axial),6.);
    float scatter=1.-exp(-1.53*fog*(last-first));
    gl_FragColor=vec4(tint*phaseGain*scatter,1.);
  }`;

// Render all active cones in one draw per zone, directly on Lite and into
// a half-resolution light buffer on HDR devices.
export function beamRig(camera){
  const uniforms={occluders:{value:null},invFrame:{value:new T.Vector2()},clip:{value:new T.Vector2()}};
  const cones=[],scene=new T.Scene(),frustum=new T.Frustum(),clip=new T.Matrix4();
  return {
    scene,
    add(parent,list,U){
      const material=new T.ShaderMaterial({uniforms:{...U,...uniforms},vertexShader,fragmentShader,
        depthWrite:false,transparent:true,blending:T.AdditiveBlending,side:T.BackSide});
      const mesh=new T.Mesh(hull(list),material);
      mesh.renderOrder=4;
      mesh.frustumCulled=false;
      parent.add(mesh);
      // The HDR pass needs only these few batches. Share the live
      // instance buffers and uniforms without traversing the island again.
      const light=new T.Mesh(mesh.geometry,material);
      light.renderOrder=mesh.renderOrder;light.frustumCulled=false;light.layers.set(2);
      scene.add(light);
      cones.push({mesh,light,cull:beamVisibility(mesh.geometry,list)});
    },
    prepare(depth=null,light=null){
      uniforms.clip.value.set(camera.near,camera.far);
      uniforms.occluders.value=depth;
      if(light)uniforms.invFrame.value.set(1/light.width,1/light.height);
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      let active=false;
      for(const batch of cones){
        const {mesh}=batch;
        mesh.layers.set(light?2:0);
        batch.cull(frustum);
        if(!light)continue;
        let visible=mesh.geometry.instanceCount>0;
        for(let o=mesh;o&&visible;o=o.parent)visible=o.visible;
        batch.light.visible=visible;
        active||=visible;
      }
      return active;
    }
  };
}
