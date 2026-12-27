import {T} from './model.js';
import {shadowLayer} from './sunlight.js';

// The same cells can be visible to the sun but outside the eye camera.
// Rebuild runs for the current pass, leaving the packed GPU indices alone.
// Trim long offscreen runs at both ends of dense cells without extra
// meshes, index uploads or changes to the order within a cell.
const chunk=256*3;
const scenery=new WeakMap();
function register(parent,cells){
  let scene=parent;
  while(scene.parent)scene=scene.parent;
  if(!scene.isScene)return;
  let groups=scenery.get(scene);
  if(!groups){
    scenery.set(scene,groups=[]);
    const clip=new T.Matrix4(),frustum=new T.Frustum(),before=scene.onBeforeRender;
    scene.onBeforeRender=function(renderer,world,camera,target){
      before.call(this,renderer,world,camera,target);
      if(!(camera.layers.mask&((1<<shadowLayer)|3)))return;
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for(const group of groups){
        if(!group.parent.visible)continue;
        let run=null;
        for(const cell of group.cells){
          const {mesh,geometry,parts}=cell;
          if(!mesh.layers.test(camera.layers))continue;
          mesh.visible=frustum.intersectsBox(geometry.boundingBox);
          if(!mesh.visible||mesh.geometry!==geometry){run=null;continue}
          let {start,count}=cell;
          if(parts){
            let first=0,last=parts.length-1;
            while(first<=last&&!frustum.intersectsBox(parts[first]))first++;
            if(first>last){mesh.visible=false;run=null;continue}
            while(last>first&&!frustum.intersectsBox(parts[last]))last--;
            start+=first*chunk;
            count=Math.min(count,(last+1)*chunk)-first*chunk;
          }
          if(run&&run.material===mesh.material&&run.layers.mask===mesh.layers.mask&&
            run.geometry.drawRange.start+run.geometry.drawRange.count===start){
            run.geometry.drawRange.count+=count;
            mesh.visible=false;
          }else{
            geometry.setDrawRange(start,count);
            run=mesh;
          }
        }
      }
    };
  }
  groups.push({parent,cells});
}

// Partition only the index buffers. Triangles at cell boundaries retain all
// three vertices in one draw, including the original smooth normals, transfer
// weights and UVs. The island bake and the ray field keep their own ordering.
export function addArchitecture(parent,batch,material,solid=material,cover){
  const geometry=batch.geometry,indices=geometry.index.array;
  const {position,surface}=geometry.attributes;
  const p=position.array,props=surface.array;
  const bins=new Map(),awning=new Set();
  const distant=[],cells=[];
  const radius=geometry.boundingSphere.radius;
  const step=radius<6?0:radius>12?1/6:1/4;
  for(let j=0;j<indices.length;j+=3){
    const a=indices[j]*3,b=indices[j+1]*3,c=indices[j+2]*3;
    const type=props[a];
    const animated=type===13||type===8||type===9;
    // Alpha-tested leaves, masked trunks and partially submerged shoreline
    // use discard. Solid architecture can take the early depth path.
    const cut=type>=16&&type<=19||type===21||p[a+1]<0||p[b+1]<0||p[c+1]<0;
    const x=Math.floor((p[a]+p[b]+p[c])*step/3+.5);
    const z=Math.floor((p[a+2]+p[b+2]+p[c+2])*step/3+.5);
    const ground=type===6||type===22||type===23||type===24;
    const id=animated?1:8*(x+64*z)+Number(cut)*2+Number(ground)*4;
    if(batch.awnings&&j>=batch.awnings[0]&&j<batch.awnings[1])awning.add(id);
    let list=bins.get(id);
    if(!list)bins.set(id,list=[]);
    list.push(indices[j],indices[j+1],indices[j+2]);
  }
  const vertex=new T.Vector3();
  for(const [id,list] of bins){
    const g=new T.BufferGeometry();
    for(const [name,attribute] of Object.entries(geometry.attributes))g.setAttribute(name,attribute);
    const box=new T.Box3(),parts=list.length>2*chunk?[]:null;
    for(let i=0;i<list.length;i+=chunk){
      const piece=parts?new T.Box3():box,end=Math.min(i+chunk,list.length);
      for(let j=i;j<end;j++)piece.expandByPoint(vertex.fromBufferAttribute(position,list[j]));
      if(parts){box.union(piece);parts.push(piece.expandByScalar(.146))}
    }
    // Include vertex displacement by gusts and the rippling standards.
    g.boundingBox=box.expandByScalar(.146);
    g.boundingSphere=box.getBoundingSphere(new T.Sphere());
    // Keep the original spatial batches. Only the pieces containing
    // a market tent need the same sightline treatment as a sign.
    const roof=cover&&awning.has(id);
    const mesh=new T.Mesh(g,roof?cover.near:id%4===0?solid:material);
    mesh.layers.set(id===1?0:1);
    mesh.layers.enable(shadowLayer);
    mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false;
    mesh.frustumCulled=false;
    parent.add(mesh);
    const cell={mesh,geometry:g,id,list,parts,start:0,count:list.length};
    cells.push(cell);
    if(id!==1)distant.push({
      mesh,geometry:g,cell,level:0,material:mesh.material,travel:roof?cover.far:null,simplify:!(id&4)&&!batch.relief,levels:[g]
    });
  }
  // Adjacent cells with the same shader can then share one draw. Each
  // batch still refers to its original, asynchronously lit vertex arrays.
  cells.sort((a,b)=>a.mesh.material.id-b.mesh.material.id||a.id-b.id);
  const packed=new T.BufferAttribute(position.count<65536?new Uint16Array(indices.length):new Uint32Array(indices.length),1);
  let cursor=0;
  for(const cell of cells){
    cell.start=cursor;
    packed.array.set(cell.list,cursor);cell.list=null;
    cell.geometry.setIndex(packed);
    cell.geometry.setDrawRange(cursor,cell.count);
    cursor+=cell.count;
  }
  register(parent,cells);
  return distant;
}

// Weld nearby vertices only within a material, keeping a real source
// vertex (including its UV and light transfer). The full buffers used by
// photographs, the walking grid and ray queries remain untouched.
export function cluster(geometry,scale,range=geometry.drawRange){
  const index=geometry.index.array.subarray(range.start,range.start+range.count);
  if(index.length<900)return geometry;
  const {position,surface}=geometry.attributes;
  const p=position.array,material=surface.array;
  const table=new Map(),result=new Uint32Array(index.length);
  function pick(i){
    const k=i*3;
    const x=Math.round(p[k]*scale),y=Math.round(p[k+1]*scale),z=Math.round(p[k+2]*scale);
    const key=x+4096*(y+4096*(z+4096*material[k]));
    const old=table.get(key);
    if(old!==undefined)return old;
    table.set(key,i);
    return i;
  }
  let n=0;
  for(let j=0;j<index.length;j+=3){
    const a=pick(index[j]),b=pick(index[j+1]),c=pick(index[j+2]);
    if(a===b||a===c||b===c)continue;
    result[n++]=a;result[n++]=b;result[n++]=c;
  }
  if(n>index.length*.87)return geometry;
  const g=new T.BufferGeometry();
  for(const [key,value] of Object.entries(geometry.attributes))g.setAttribute(key,value);
  g.boundingBox=geometry.boundingBox;
  g.boundingSphere=geometry.boundingSphere;
  g.setIndex(new T.BufferAttribute(result.slice(0,n),1));
  return g;
}

// Two reusable sets of indices, selected by projected error. Keep the full
// geometry around the visitor and re-evaluate when the camera advances.
export function travelDetail(entries,camera,pixels,material){
  const eye=camera.position;
  for(const entry of entries){
    const {mesh,geometry,levels}=entry;
    let level=0;
    if(material){
      const {center,radius}=geometry.boundingSphere;
      const depth=center.distanceTo(eye)-radius*.68;
      const units=depth/Math.max(pixels,1);
      // A small dead band avoids repeated switches while walking.
      level=units>.039*(entry.level===2?.94:1)?2:units>.013*(entry.level?.94:1)?1:0;
      levels[level]??=cluster(geometry,level===2?12:36,entry.cell);
    }
    const next=material&&entry.simplify?entry.travel||material:entry.material;
    if(mesh.material!==next)mesh.material=next;
    if(entry.level!==level){entry.level=level;mesh.geometry=levels[level]}
  }
}

// Preserve the exact color and depth of stationary scenery on slow GPUs.
// Screens, light beams, sparks, rides and nearby dancers stay in the live
// pass and meet the silhouettes at their true depth.
export function sceneryCache(renderer,scene,camera,U){
  const canvas=renderer.domElement;
  const gl=renderer.isWebGPU?null:renderer.getContext();
  const uniforms={cacheColor:{value:null},cacheDepth:{value:null},
    pulse:U.thump,sync:U.playing,level:U.energy};
  const material=new T.ShaderMaterial({uniforms,depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth,
    vertexShader:`
    varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
    varying vec2 coord;
    uniform sampler2D cacheColor,cacheDepth;
    uniform float pulse,sync,level;
    void main(){
      vec4 pixel=texture2D(cacheColor,coord);
      if(pixel.a<.04)discard;
      gl_FragDepth=texture2D(cacheDepth,coord).r;
      vec3 c=min(pixel.rgb/max(.57,pixel.a),vec3(1.));
      c*=1.+(.024+.053*sync)*(pulse-.26)+.023*(level-.39);
      gl_FragColor=vec4(c,1.);
    }`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  quad.renderOrder=-94;
  quad.visible=false;
  scene.add(quad);
  let target,base=-2,night=-2,moon=-2;
  const orientation=new T.Matrix4(),projection=new T.Matrix4();
  const moonAxis=new T.Vector3(),sunAxis=new T.Vector3();
  return (enabled,refresh)=>{
    if(!enabled){
      if(target){target.dispose();target=null}
      quad.visible=false;
      camera.layers.enable(1);
      renderer.render(scene,camera);
      return;
    }
    if(!target||target.width!==canvas.width||target.height!==canvas.height){
      target?.dispose();
      const d=new T.DepthTexture(canvas.width,canvas.height,T.UnsignedIntType);
      target=new T.WebGLRenderTarget(canvas.width,canvas.height,{
        depthBuffer:true,depthTexture:d,
        minFilter:T.NearestFilter,magFilter:T.NearestFilter,
        samples:gl?Math.min(4,gl.getParameter(gl.MAX_SAMPLES)):0
      });
      uniforms.cacheColor.value=target.texture;
      uniforms.cacheDepth.value=d;
      refresh=true;
    }
    // Dancing and moving fountain jets do not move the lens. Check the
    // actual view and projection before rebuilding the background, including
    // the first frame after a teleport, a jump or a camera collision.
    if(refresh||!orientation.equals(camera.matrixWorld)||!projection.equals(camera.projectionMatrix)||
      Math.abs(U.cue.value-base)>.49||Math.abs(U.night.value-night)>.006||Math.abs(U.nightfall.value-moon)>.006||
      moon>.01&&moonAxis.dot(U.moonDirection.value)<.99997||
      moon<.99&&sunAxis.dot(U.sunsetSun.value)<.99997){
      base=U.cue.value;
      night=U.night.value;moon=U.nightfall.value;
      sunAxis.copy(U.sunsetSun.value);moonAxis.copy(U.moonDirection.value);
      orientation.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);
      const destination=renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      camera.layers.set(1);
      renderer.setClearColor(0,0);
      renderer.render(scene,camera);
      renderer.setRenderTarget(destination);
      renderer.setClearColor(0,1);
    }
    quad.visible=true;
    camera.layers.set(0);
    renderer.render(scene,camera);
  };
}
