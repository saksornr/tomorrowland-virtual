import {T,Batch,PI,TAU,paint,brass,timber,lit,sides} from './model.js';
import {head} from './lighting.js';
import {shadowLayer,solarShader} from './sunlight.js';
import {ports,stops} from './routes.js';

// Paint the engraved faces into one atlas. Lettering stays attached to
// the enamel under perspective, occlusion, zoom and photo capture.
function lettering(rows){
  const page=document.createElement('canvas');
  page.width=1024;page.height=2048;
  const c=page.getContext('2d');
  const foil='#ffda8e';
  function ornament(x,arrow){
    c.save();c.translate(x,0);
    c.strokeStyle=foil;c.fillStyle=foil;c.lineWidth=3;
    if(arrow!==undefined){
      c.rotate(arrow);c.lineWidth=8;c.lineCap='round';c.lineJoin='round';
      c.beginPath();c.moveTo(-31,0);c.lineTo(30,0);c.moveTo(2,-29);c.lineTo(31,0);c.lineTo(2,29);c.stroke();
    }else{
      c.beginPath();c.arc(0,0,26,0,TAU);c.stroke();
      for(let i=0;i<8;i++){
        c.rotate(PI/4);
        c.beginPath();c.moveTo(0,0);c.lineTo(-6,13);c.lineTo(0,i%2?36:24);c.lineTo(6,13);c.fill();
      }
    }
    c.restore();
  }
  for(const [i,[name,color,arrow]] of rows.entries()){
    c.save();c.translate(0,i*128+64);
    c.fillStyle=color;c.fillRect(0,-64,1024,128);
    const shade=c.createLinearGradient(0,-64,0,64);
    shade.addColorStop(0,'#00000099');shade.addColorStop(.32,'#ffffff15');
    shade.addColorStop(.51,'#eb994e13');shade.addColorStop(1,'#080b2a85');
    c.fillStyle=shade;c.fillRect(0,-64,1024,128);
    c.strokeStyle=foil;c.lineWidth=2;c.strokeRect(9,-57,1006,114);
    c.textBaseline='middle';c.textAlign='center';
    c.font=i<2?'bold 79px Cinzel, Georgia, serif':'bold 81px DM, sans-serif';
    c.letterSpacing='5px';
    const label=name.toUpperCase();
    c.fillStyle='#160c16';c.fillText(label,514,9,775);
    c.fillStyle='#ffeed0';c.fillText(label,512,5,775);
    ornament(65,arrow);ornament(959,arrow);
    c.restore();
  }
  const map=new T.CanvasTexture(page);
  map.anisotropy=4;
  return map;
}

export function signFrames(batches){
  const batch=new Batch(11500),p=batch.root;
  const oak=timber(0x623725),stripe=lit(0xffc568,1.17);
  const plane=new T.PlaneGeometry(1,1);
  function panel(frame,index,w,h,both=false){
    frame.box(oak,0,0,0,w+.011,h+.011,.023);
    for(const s of sides){
      frame.box(brass,s*(w*.5+.002),0,0,.004,h+.009,.027);
      frame.box(brass,0,s*(h*.5+.002),0,w+.005,.004,.027);
      if(!both&&s<0)continue;
      const face=s>0?frame:frame.at(0,0,0,PI);
      // Material 16 preserves the plane's original UV coordinates.
      const start=batch.count;
      face.put(plane,paint(0xffffff,16),0,0,.012,w,h);
      for(let k=start;k<batch.count;k++)batch.data.m[k*3]=40+index;
    }
  }
  for(const {x,y,z,s,angle} of batches.flatMap(b=>b.shops||[])){
    const q=p.at(x,y,z,angle).scale(s);
    for(let j=0;j<3;j++){
      const a=(4*j+(angle>0?-.5:.5))*PI/6;
      const mount=q.at(0,0,0,a);
      for(const side of sides){
        mount.rod(brass,[side*.187,.493,.698],[side*.279,.55,.985],.009,.006,6);
        mount.rod(brass,[side*.184,.379,.687],[side*.28,.509,.984],.007,.005,6);
      }
      const face=mount.at(0,.543,.986);
      panel(face,x<0?0:1,.79,.125);
      for(const side of sides){
        face.box(stripe,0,side*.073,.009,.794,.005,.008);
        for(let i=-5;i<=5;i++)face.orb(stripe,.073*i,side*.077,.014,.005,.005,.006,6);
      }
    }
    // Individually stitched edges follow the undulating canvas overhang.
    for(let j=0;j<12;j++){
      const k=q.at(0,.532,0,j*PI/6);
      const points=Array.from({length:7},(_,i)=>{
        const a=i*PI/36;
        return [.967*Math.sin(a),-.05-.03*Math.sin(a*6),.967*Math.cos(a)];
      });
      k.path(brass,points,.0035,8,4);
      k.rod(brass,[0,-.049,.964],[0,-.086,.964],.003);
      k.orb(stripe,0,-.094,.964,.012,.016,.012,8);
      k.ring(brass,0,-.162,.501,.027,.003,true,12);
    }
  }
  for(const [i,port] of ports.entries()){
    const q=p.at(port.base[0],.327,port.base[1],port.angle);
    for(const s of sides){
      const d=.164*(6*Math.floor((port.planks-1)/6)-3);
      const fix=q.at(s*(port.w*.5-.071),.151,d,-s*PI/2);
      fix.box(oak,0,0,-.015,.983,.022,.019);
      panel(fix,i+2,.699,.103,true);
    }
  }
  for(const {x,y,z} of batches.flatMap(b=>b.posts||[])){
    const q=p.at(x,y,z,x<0?.184:-.184);
    panel(q.at(0,.303,.031),x<0?7:10,.397,.059);
    panel(q.at(0,.229,.031),x<0?8:9,.394,.059);
    panel(q.at(0,.278,-.032,PI),2,.417,.065);
  }
  return batch.finish();
}

export function wayfinding(parent,U,batches){
  const shops=stops.filter(v=>v.type==='market');
  const rows=[
    [shops[0].name,'#75283b'],[shops[1].name,'#126060'],
    ...ports.map((p,i)=>[p.name,i>=3?'#12495e':'#1f3654']),
    ['MainStage','#533337',-PI/2],['Bloom','#762949',PI],
    ['Afterglow','#46286e',0],['Tidal','#0c5361',-.585]
  ];
  const mesh=new T.Mesh(signFrames(batches).geometry,new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{...U,atlas:{value:lettering(rows)}},
    vertexShader:`
      attribute vec3 surface,pigment;
      varying vec3 P,N,info,dye;
      void main(){
        P=position;N=normal;info=surface;dye=pigment;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:head+solarShader+`
      uniform sampler2D atlas;
      varying vec3 P,N,info,dye;
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P);
        vec3 base=dye;
        float type=floor(info.x+.5);
        float glow=0.;
        if(type>=40.){
          vec2 uv=info.yz/255.;
          uv.y=1.-((type-40.)+.029+.942*(1.-uv.y))/16.;
          base=texture2D(atlas,uv).rgb;
          glow=base.r*.794+.189;
        }else if(type==1.)glow=1.67;
        else if(type==4.)base*=.846+.285*noise(vec2(P.x+P.z,P.y*9.)*71.);
        float sun=directVisibility(P,n,1.)*sat(dot(n,sunKey));
        vec3 day=vec3(.672,.749,.872)+vec3(.879,.776,.553)*sun;
        vec3 dark=vec3(.551,.447,.352)+vec3(.176,.241,.42)*sat(n.y)*nightfall;
        vec3 col=base*(mix(day,dark,night)+glow*(.19+.45*night));
        float reflection=pow(sat(dot(reflect(-v,n),sunKey)),24.);
        col+=vec3(1.,.88,.635)*reflection*sun*(1.-night)*(type==2.?.541:.094);
        #ifdef GPU
          gNormal=n;gRoughness=type==2.?.28:.55;gSpecular=type==2.?vec3(.4):vec3(.04);gClass=1.;gReflect=type==2.?.7:.12;
        #endif
        gl_FragColor=vec4(finish(atmosphere(col,distance(cameraPosition,P),P.y)),1.);
      }`
  }));
  mesh.layers.enable(shadowLayer);
  parent.add(mesh);
  return mesh;
}
