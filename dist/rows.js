import {tidalGuests} from './tidal.js';
// Middle-distance guests share draws and a small palette of affine bone
// transforms. This allows the same motion, clothes and faces to carry
// beyond the front rows without repeating the full close-up shader.
import {T} from './model.js';
import {head} from './lighting.js';
import {clothInputs,fabricSurface} from './textiles.js';
import {rowMesh} from './row-mesh.js';

const fields=72,capacity=224;
const outputs=clothInputs('varying')+`
  varying vec4 details,source;
  varying vec3 rest,illumination,base,tee,accent;
  varying vec2 distanceHeight;
  #ifdef GPU
    varying vec3 worldN;
  #endif
`;
const vertex=head+tidalGuests+outputs+`
  attribute vec4 chart;
  attribute vec3 bone,strength;
  attribute float serial;
  uniform highp sampler2D palettes;
  vec4 readData(int i){
    return texelFetch(palettes,ivec2(i,int(serial)),0);
  }
  mat3x4 boneMatrix(float index){
    int i=int(index)*3;
    return mat3x4(readData(i),readData(i+1),readData(i+2));
  }
  void main(){
    vec4 place=readData(57),orient=readData(58);
    vec4 shirt=readData(59),pants=readData(60),hair=readData(61),skin=readData(62);
    vec4 style=readData(63),shelter=readData(64),spill=readData(65),show=readData(66),key=readData(67);
    vec3 p=position,n=normal;
    float kind=chart.x;
    details=chart;rest=p;
    vec3 w=strength/max(.0001,dot(strength,vec3(1.)));
    mat3x4 bind=boneMatrix(bone.x)*w.x;
    if(strength.y>.0)bind+=boneMatrix(bone.y)*w.y;
    if(strength.z>.0)bind+=boneMatrix(bone.z)*w.z;
    if(kind==17.){
      float tail=1.-smoothstep(.651,.919,p.y);
      p+=readData(71).xyz*tail;
      bind=bind*(1.-tail*.756)+boneMatrix(2.)*(tail*.756);
    }
    if(kind==21.&&spill.w<.5||kind==25.&&key.w<.5){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    vec3 local=vec4(p,1.)*bind;
    vec3 axis=vec4(n,.0)*bind;
    mat2 turn=mat2(orient.x,-orient.y,orient.y,orient.x);
    local.xz=turn*(local.xz*orient.zw);
    axis.xz=turn*(axis.xz/orient.zw);
    vec3 N=normalize(axis);
    #ifdef GPU
      worldN=N;
    #endif
    vec3 world=place.xyz+place.w*local;
    vec4 view=viewMatrix*vec4(world,1.);
    distanceHeight=vec2(-view.z,world.y);
    gl_Position=projectionMatrix*view;

    tee=shirt.xyz;trousers=pants.rgb;accent=style.rgb;
    dye=vec4(shirt.w,pants.w,skin.w,hair.w);
    cut=style.w;
    base=skin.rgb;
    source=vec4(.0);
    if(kind==1.){
      vec4 eye=readData(68),mouth=readData(69),swatch=readData(70);
      float blend=smoothstep(.025,.799,chart.w);
      float x=mix(mouth.x,eye.x,blend)+chart.z*mix(mouth.z,eye.z,blend);
      float y=chart.w>.38?mix(eye.w,eye.y,(chart.w-.38)/.62):mix(mouth.y,eye.w,chart.w/.38);
      vec2 tile=vec2(mod(mouth.w,4.),mod(floor(mouth.w*.25),4.));
      vec2 uv=vec2(x,y)/313.5-tile;
      float mask=smoothstep(.023,.17,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
      mask*=smoothstep(.016,.041,swatch.w-p.z);
      source=vec4(.25*(tile+clamp(uv,.019,.981)),mask,mouth.w);
      source.y=1.-source.y;
      base*=mix(vec3(1.),skin.rgb/swatch.rgb,mask*.14);
    }else if(kind==16.||kind==17.)base=hair.rgb*.848;
    else if(kind==18.)base=tee;
    else if(kind==21.||kind==22.||kind==25.)base=vec3(.103,.083,.114);
    else if(kind==27.)base=accent;
    else if(kind==12.){
      base=mix(vec3(.141,.123,.182),vec3(.813,.784,.746),step(.573,fract(dye.z*7.19)));
      if(p.y<.017)base=vec3(.619,.611,.587);
    }else if(kind==0.&&p.y<.139)base=vec3(.257,.259,.293);

    float high=smoothstep(.29,.91,position.y);
    float up=sat(.5+.5*N.y);
    float access=mix(shelter.z,1.,high*.87);
    float sun=smoothstep(-.103,.129,local.y-shelter.x);
    float stage=smoothstep(-.117,.169,local.y-shelter.y)*shelter.w;
    float blue=cue*theater;
    vec3 gel=mix(vec3(1.051,.799,.629),vec3(.18,.753,1.356),blue);
    float pulse=.76+.24*thump+.24*energy;
    vec3 beam=mix(show.rgb,gel,theater);
    vec3 ambient=mix(vec3(.357,.441,.561),vec3(.229,.259,.456),night)+vec3(.222,.246,.247)*up;
    ambient=mix(ambient,vec3(.14,.202,.373)+vec3(.091,.159,.31)*sat(dot(N,moonDirection)),nightfall);
    ambient+=spill.rgb*(.117+.522*night)*(.69-.479*N.y);
    ambient=mix(ambient,vec3(.116,.189,.416)+up*vec3(.071,.234,.376),blue);
    vec3 light=mix(vec3(1.13,.945,.762)*sun,beam*pulse*stage*(.91+.06*theater),night);
    vec3 axisLight=normalize(mix(sunKey,key.xyz,night));
    float wrap=kind<2.?.233:.078;
    vec3 lit=ambient*ambient*access+light*light*sat(dot(N,axisLight)*(1.-wrap)+wrap);
    vec3 bounce=mix(mix(vec3(.346,.352,.434),vec3(.739,.516,.352),night),vec3(.093,.458,1.06),blue);
    float wash=tidalWash(world);
    bounce=mix(bounce,vec3(.157,.546,.731),wash*.83);
    lit+=bounce*bounce*.524*sat(.85*dot(normalize(vec3(-.836,.563,.559)),N)+.15);
    vec3 edge=mix(mix(vec3(.731,.562,.394),vec3(.372,.581,.979),night),vec3(.126,.893,1.504),blue);
    edge=mix(edge,vec3(.247,.911,1.24),wash);
    lit+=edge*edge*.163*high*sat(dot(N,tidalEdge(world,wash)));
    illumination=sqrt(max(vec3(.0),lit))*(.671+.329*high)*chart.y;
  }
`;
const fragment=head+outputs+fabricSurface+`
  uniform sampler2D faces,faces2;
  void main(){
    float kind=floor(details.x+.5);
    vec3 paint=base;
    if(kind==1.){
      vec3 face=source.w<16.?texture2D(faces,source.xy).rgb:texture2D(faces2,source.xy).rgb;
      paint=mix(paint,face,source.z);
    }else if(kind==8.||kind==10.){
      float bump;
      paint=fabric(rest,kind,details.zw,tee,accent,bump);
    }
    vec3 col=paint*illumination;
    if(kind==25.&&gl_FrontFacing)col+=mix(vec3(.662,.342,.253),vec3(.16,.528,.816),cue);
    #ifdef GPU
      gNormal=normalize(worldN)*(gl_FrontFacing?1.:-1.);gRoughness=.72;gSpecular=vec3(.04);gClass=3.;gReflect=0.;
    #endif
    gl_FragColor=vec4(finish(atmosphere(col,distanceHeight.x,distanceHeight.y)),1.);
  }
`;

function guest(){
  const vec=()=>new T.Vector3();
  return {
    mesh:{position:vec(),rotation:{},scale:vec()},
    device:{visible:false},expression:vec(),gaze:new T.Vector2(),
    curl:new T.Vector2(),point:new T.Vector2(),trailing:vec(),
    joints:Array.from({length:19},()=>new T.Matrix4()),
    tone:vec(),tee:vec(),hair:vec(),trousers:vec(),dye:new T.Vector4(),
    key:vec(),show:vec(),spill:vec(),shelter:new T.Vector4(),accent:vec()
  };
}

export function rows(scene,U){
  const group=new T.Group(),batches=new Map(),pool=[];
  group.name='Festival audience in middle distance';
  scene.add(group);
  const table=new Float32Array(fields*capacity*4);
  const texture=new T.DataTexture(table,fields,capacity,T.RGBAFormat,T.FloatType);
  texture.minFilter=texture.magFilter=T.NearestFilter;
  texture.generateMipmaps=false;
  const material=new T.ShaderMaterial({
    uniforms:{...U,palettes:{value:texture}},side:T.DoubleSide,
    vertexShader:vertex,fragmentShader:fragment
  });
  let count=0;
  function clear(){
    count=0;
    for(const m of batches.values())m.geometry.instanceCount=0;
  }
  function take(person,face,style,shades,recording){
    if(count===capacity)return null;
    const key=person.cut*16+style;
    let batch=batches.get(key);
    if(!batch){
      batch=rowMesh(person,style,material,capacity);
      group.add(batch);batches.set(key,batch);
    }
    const g=batch.geometry;
    const serial=g.attributes.serial,slot=g.instanceCount++;
    if(serial.array[slot]!==count){
      serial.array[slot]=count;
      batch.userData.changed=true;
    }
    const actor=pool[count]??=guest();
    actor.face=face;actor.device.visible=recording;actor.shades=shades;
    count++;
    return actor;
  }
  function set(pos,v,w){v.toArray(table,pos);table[pos+3]=w}
  function freeze(){
    group.visible=count>0;
    for(const m of batches.values()){
      m.visible=m.geometry.instanceCount>0;
      if(m.visible&&m.userData.changed){
        const serial=m.geometry.attributes.serial;
        const end=Math.max(serial.updateRanges[0]?.count||0,m.geometry.instanceCount);
        serial.clearUpdateRanges();serial.addUpdateRange(0,end);
        serial.needsUpdate=true;m.userData.changed=false;
      }
    }
    for(let i=0;i<count;i++){
      const actor=pool[i],{mesh,face,source:{data,k},dye}=actor,offset=i*fields*4;
      set(offset+228,mesh.position,mesh.scale.y);
      table[offset+232]=data[k+4];table[offset+233]=data[k+5];
      table[offset+234]=mesh.scale.x/mesh.scale.y;table[offset+235]=mesh.scale.z/mesh.scale.y;
      set(offset+236,actor.tee,dye.x);
      set(offset+240,actor.trousers,dye.y);
      set(offset+244,actor.hair,dye.w);
      set(offset+248,actor.tone,dye.z);
      set(offset+252,actor.accent,actor.person.cut);
      actor.shelter.toArray(table,offset+256);
      set(offset+260,actor.spill,Number(actor.shades));
      set(offset+264,actor.show,0);
      set(offset+268,actor.key,Number(actor.device.visible));
      table.set(face.eye,offset+272);
      table.set(face.mouth,offset+276);
      table.set(face.tone,offset+280);
      table[offset+283]=actor.person.joints.head[2];
    }
  }
  function upload(){
    if(!count)return;
    for(let i=0;i<count;i++){
      const actor=pool[i],offset=i*fields*4;
      // Foot placement follows tread heights after the visibility pass.
      table[offset+229]=actor.mesh.position.y;
      actor.trailing.toArray(table,offset+284);
      let dst=offset;
      for(const joint of actor.joints){
        const m=joint.elements;
        for(let j=0;j<3;j++){
          table[dst++]=m[j];table[dst++]=m[j+4];
          table[dst++]=m[j+8];table[dst++]=m[j+12];
        }
      }
    }
    texture.needsUpdate=true;
  }
  return {take,clear,freeze,upload};
}
