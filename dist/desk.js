import {T,Batch,clamp,paint,sides,random} from './model.js';
import {head} from './lighting.js';
import {brdf} from './materials.js';

// Centre bay of the elevated mix position, just outside the front rail.
export const boothEye={x:0,y:3.779,z:7.912};
export function deskFrame(width,height){
  const tall=clamp((1.27-width/height)*1.31),tilt=-.034+.069*tall;
  const d=boothEye.z+7.6;
  return {x:0,y:boothEye.y-d*Math.tan(tilt),z:-7.6,tilt,angle:0,dist:d/Math.cos(tilt),
    fov:49+24*tall,shift:0,lift:0,map:0,cut:0,room:1,fan:0};
}

// Silkscreen and monitor graphics stay in UV space while the lens moves.
// Timecode, level meters and the playhead are shaded on the glass itself.
function graphics(){
  const page=document.createElement('canvas');
  page.width=1024;page.height=512;
  const c=page.getContext('2d'),r=random(473);
  c.fillStyle='#081322';c.fillRect(0,0,1024,512);
  for(let j=0;j<2;j++){
    c.save();c.translate(0,256*j);
    c.fillStyle=j?'#77d4ff':'#ffcc7e';
    c.font='bold 32px monospace';
    c.fillText(j?'02   /   BEAM MATRIX':'01   /   MAINSTAGE',26,43);
    c.textAlign='right';c.fillText(j?'LIVE':'TMR   •   LX',994,43);
    for(let k=0;k<16;k++){
      const x=k*64;
      c.fillStyle=k%4?'#253042':'#425569';c.fillRect(x,58,2,150);
      c.fillStyle='#a1abbb';c.font='23px monospace';c.fillText(String(k+1).padStart(2,'0'),x+48,242);
      const col=j?['#73dfff','#54a7ee','#7e94fc','#b998ff']:['#ffb855','#f8a470','#fb896f','#ffc190'];
      c.fillStyle=col[k>>2];
      for(let n=0;n<16;n++){
        const h=(k%4===0?59:36)*Math.exp(-n*.189)+r(1,24);
        c.fillRect(x+n*4,134-h,3,h*1.93);
      }
      c.fillRect(x+4,208,56,5);
    }
    c.restore();
  }
  const tex=new T.CanvasTexture(page);
  tex.anisotropy=4;
  return tex;
}

export function consoleMesh(U){
  // The console is a single extra draw call and only exists in this view.
  const b=new Batch(32000),p=b.root,r=random(716);
  const black=0x121422,carbon=0x2b3039,chrome=paint(0x9cabb7,1),brushed=paint(0x414454,1);
  const colors=[0xffa135,0x39baff,0x3befbe,0xff5772];
  const led=(color,pad=0)=>paint(color,2,pad/50);
  const glass=new T.PlaneGeometry(1,1).translate(0,.5,0);
  p.box(carbon,0,-.103,-.102,.387,.051,.156);
  p.box(black,0,-.0773,-.102,.382,.002,.153);
  p.box(brushed,0,-.077,-.027,.386,.004,.006);
  p.box(led(0xff9964),0,-.0766,-.026,.363,.003,.001);
  p.box(black,0,-.061,-.156,.26,.041,.017);
  for(const s of sides){
    const sign=s>0?1:0;
    const display=p.at(.053*s,-.075,-.135,-s*.085,0,-.518);
    display.box(brushed,0,.019,0,.103,.042,.006);
    display.box(black,0,.019,.003,.101,.04,.002);
    display.put(glass,paint(s<0?0:0xffffff,13,1,1),0,.006,.0044,.095,.027);
    display.box(led(colors[sign]),s*.046,.0028,.0042,.005,.0007,.0003);
    p.box(chrome,s*.191,-.083,-.102,.003,.017,.164);
    for(let i=0;i<16;i++){
      const x=s*(.0072+.008*i+Math.floor(i/4)*.0031);
      const zone=Math.floor(i/4),c=colors[(zone+sign)%4];
      const k=p.at(x,-.0756,0);
      k.box(carbon,0,0,-.086,.0076,.001,.088);
      k.box(black,0,.0006,-.088,.0012,.0008,.037);
      const z=r(-.104,-.073);
      k.box(brushed,0,.0018,z,.0065,.0024,.006);
      k.box(chrome,0,.0031,z,.0065,.00035,.004);
      k.box(black,0,.0034,z,.0067,.00031,.00081);
      for(let j=0;j<9;j++){
        k.box(j%4?brushed:chrome,.0025,.00074,-.104+j*.004,.0019,.00034,.00021);
      }
      k.box(led(c,zone+1),0,.001,-.11,.0058,.001,.0022);
      for(let row=0;row<2;row++){
        const f=k.at(0,0,-.118-.0085*row,r(-2,2));
        f.cyl(black,0,.002,0,.0034,.00284,.0049,10);
        f.cyl(row?brushed:carbon,0,.0046,0,.00275,.00221,.0011,10);
        f.box(led(row?0xe9eeff:c),0,.0053,.0017,.00068,.0003,.0026);
      }
      for(let j=0;j<3;j++){
        k.box(j===2||r()<.26?led(c,zone+1):brushed,0,.0017,-.063+.007*j,.0061,.0028,.005);
      }
    }
    for(let j=0;j<3;j++){
      const knob=p.at(s*.162,-.075,-.131+.032*j);
      knob.cyl(black,0,.002,0,.0135,.012,.006,24);
      knob.cyl(brushed,0,.005,0,.011,.011,.005,24);
      knob.ring(led(colors[sign]),0,.007,0,.011,.0007,false,32);
      knob.cyl(carbon,0,.0072,0,.009,.009,.002,24);
      for(let k=0;k<20;k++)knob.at(0,0,0,k*.31416).box(chrome,0,.0084,.008,.00051,.0004,.001);
    }
  }
  const mesh=new T.Mesh(b.finish().geometry,new T.ShaderMaterial({
    uniforms:{...U,readout:{value:graphics()}},
    vertexShader:`
      attribute vec3 pigment,surface;
      varying vec3 pos,n,ink,code;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        pos=p.xyz;n=normal;ink=pigment;code=surface;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:head+brdf+`
      uniform sampler2D readout;
      varying vec3 pos,n,ink,code;
      void main(){
        vec3 tint=mix(vec3(1.,.521,.227),vec3(.163,.661,1.),cue);
        vec3 v=normalize(cameraPosition-pos);
        vec3 l=normalize(vec3(-.37,.42,-1.));
        vec3 col=ink*(vec3(.252,.294,.368)+.49*(1.-night)+tint*(.361+.23*thump)*sat(dot(n,l)));
        // Triangle interpolation can move a material ID a fraction of
        // a unit. Round the discrete channels, keeping UVs continuous.
        float material=floor(code.x+.5);
        if(material==13.){
          vec2 uv=code.yz/255.;
          col=texture2D(readout,vec2(uv.x,(uv.y+1.-ink.r)*.5)).rgb;
          float cursor=1.-smoothstep(.002,.007,abs(uv.x-fract(phase/16.)));
          col*=.893+.18*thump+.123*step(uv.x,fract(phase/16.));
          col+=vec3(.791,.945,1.)*cursor;
          col+=tint*(.064+.068*pow(1.-sat(dot(n,v)),2.));
        }else if(material==2.){
          float key=floor(code.y+.5);
          float value=key==1.?1.-cue:key==2.?cue:key==3.?1.-smoothstep(1.,3.,deskCue.z):
                      key==4.?1.-smoothstep(.31,1.75,deskCue.w):.527;
          col=ink*(.37+.842*value+.114*thump);
        }else{
          float metal=step(.5,code.x);
          vec3 f=mix(vec3(.057),ink*ink,metal);
          col+=tint*ggx(n,v,l,f,.477)*.49;
          col+=vec3(.312,.399,.585)*ggx(n,v,normalize(vec3(.63,.79,.31)),f,.406)*.689;
          col*=.89+.22*noise(pos.xz*1632.);
        }
        #ifdef GPU
          gNormal=n;gRoughness=.42;gSpecular=mix(vec3(.05),ink*ink,step(.5,code.x));gClass=1.;gReflect=.55;
        #endif
        gl_FragColor=vec4(finish(col),1.);
      }`
  }));
  mesh.position.copy(boothEye);
  return mesh;
}
