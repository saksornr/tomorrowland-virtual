// What guards say and think, floating over their heads: speech bubbles and
// small marks for noticing, searching, reporting and seeing stars.
import {T,clamp,sin} from './model.js';
import {head} from './lighting.js';

const paper='#fffaf0',ink='#141b2a',marks=['!','?','*','phone'];
const quad=new T.PlaneGeometry(1,1);
const face='"Avenir Next","Segoe UI",system-ui,sans-serif';
function canvas(width,height){
  const c=document.createElement('canvas');
  c.width=width;c.height=height;
  return c;
}
function texture(c){
  const t=new T.CanvasTexture(c);
  t.minFilter=T.LinearFilter;t.generateMipmaps=false;
  return t;
}
function panel(U,map,cell){
  // Keep the size steady on screen up close and let it shrink far away.
  const mesh=new T.Mesh(quad,new T.ShaderMaterial({
    uniforms:{...U,map:{value:map},cell:{value:cell},opacity:{value:0},ring:{value:-1},size:{value:new T.Vector2(.1,.1)}},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform vec2 size;
      varying vec2 at;
      void main(){
        at=uv;
        vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.);
        float zoom=clamp(-v.z*.92,.36,2.1);
        v.xy+=vec2(position.x,position.y+.5)*size*zoom;
        v.z+=.03;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:head+`
      uniform sampler2D map;
      uniform vec4 cell;
      uniform float opacity,ring;
      varying vec2 at;
      void main(){
        vec4 c=texture2D(map,cell.xy+at*cell.zw);
        float a=c.a*opacity;
        vec3 color=c.rgb/max(.02,c.a);
        if(ring>=0.){
          vec2 p=at-.5;
          float r=length(p),turn=fract(atan(p.x,p.y)*.15915494+1.);
          float band=smoothstep(.4,.42,r)*(1.-smoothstep(.47,.49,r));
          color=mix(color,turn<ring?vec3(1.,.31,.22):vec3(.17,.2,.29),band);
          a=max(a,band*opacity);
        }
        if(a<.004)discard;
        gl_FragColor=vec4(finish(color*color*(.92-.14*night)),a);
      }`
  }));
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=7;
  return mesh;
}
function drawMarks(){
  const c=canvas(512,128),g=c.getContext('2d');
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  const colors=['#ffcf33','#8fe3ff','#ffe27a','#ff6b52'];
  marks.forEach((mark,i)=>{
    const x=i*128+64;
    if(mark==='phone'){
      g.fillStyle=paper;g.beginPath();g.arc(x,64,46,0,7);g.fill();
      g.save();g.translate(x,64);g.rotate(-.6);g.strokeStyle=colors[i];g.lineWidth=13;g.lineCap='round';
      g.beginPath();g.moveTo(-17,-20);g.quadraticCurveTo(-30,0,-17,20);g.stroke();
      g.lineWidth=18;g.beginPath();g.moveTo(-15,-22);g.lineTo(-6,-20);g.moveTo(-15,22);g.lineTo(-6,20);g.stroke();
      g.lineWidth=5;
      for(const r of [13,23]){g.beginPath();g.arc(-2,0,r,-.8,.8);g.stroke()}
      g.restore();
      return;
    }
    if(mark==='*'){
      for(const [dx,dy,r] of [[-28,10,20],[4,-22,25],[32,14,17]]){
        g.beginPath();
        for(let k=0;k<10;k++){
          const a=k*Math.PI/5-Math.PI/2,q=k%2?r*.46:r;
          g.lineTo(x+dx+Math.cos(a)*q,64+dy+Math.sin(a)*q);
        }
        g.closePath();g.strokeStyle=ink;g.lineWidth=7;g.stroke();g.fillStyle=colors[i];g.fill();
      }
      return;
    }
    g.font='900 116px '+face;g.strokeStyle=ink;g.lineWidth=20;
    g.strokeText(mark,x,68);g.fillStyle=colors[i];g.fillText(mark,x,68);
  });
  return texture(c);
}
// Break a sentence into at most two balanced lines.
function split(g,text,width){
  if(g.measureText(text).width<=width)return [text];
  const words=text.split(' ');
  let best=null,least=Infinity;
  for(let i=1;i<words.length;i++){
    const a=words.slice(0,i).join(' '),b=words.slice(i).join(' ');
    const w=Math.max(g.measureText(a).width,g.measureText(b).width);
    if(w<least){least=w;best=[a,b]}
  }
  return best;
}
function write(bubble,text,loud){
  const c=bubble.canvas,g=c.getContext('2d');
  g.clearRect(0,0,c.width,c.height);
  g.font=(loud?'900 40px ':'700 36px ')+face;
  const rows=split(g,loud?text.toUpperCase():text,c.width*.62);
  const wide=Math.min(c.width-24,Math.max(...rows.map(r=>g.measureText(r).width))+58);
  const tall=rows.length*46+36,x=(c.width-wide)/2,y=c.height-26-tall;
  g.beginPath();
  g.roundRect(x,y,wide,tall,loud?8:28);
  g.moveTo(c.width/2-15,y+tall-1);g.lineTo(c.width/2,c.height-4);g.lineTo(c.width/2+15,y+tall-1);
  g.fillStyle=loud?'#ffd23c':paper;g.fill();
  g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';
  rows.forEach((r,i)=>g.fillText(r,c.width/2,y+18+23+i*46,c.width-60));
  bubble.map.needsUpdate=true;
}

export function signs(world){
  const {parent,U}=world,visual=typeof document!=='undefined'&&!!world.renderer;
  const bubbles=[],icons=[];
  let atlas=null;
  function make(list,limit,create){
    let item=list.find(e=>e.left<=0);
    if(!item&&list.length<limit){item=create();list.push(item);if(item.mesh)parent.add(item.mesh)}
    // Replace the one that has been up the longest.
    return item||list.reduce((a,b)=>a.left<b.left?a:b);
  }
  function say(who,text,seconds=2,loud=false){
    let b=bubbles.find(e=>e.who===who&&e.left>0);
    b||=make(bubbles,4,()=>{
      if(!visual)return {};
      const c=canvas(640,176),map=texture(c),mesh=panel(U,map,new T.Vector4(0,0,1,1));
      return {canvas:c,map,mesh};
    });
    Object.assign(b,{who,text,left:seconds,age:0,loud});
    if(!b.mesh)return;
    write(b,text,loud);
    b.mesh.material.uniforms.size.value.set(loud?.46:.35,loud?.1265:.0963);
  }
  function mark(who,glyph,seconds=1.2){
    let m=icons.find(e=>e.who===who&&e.left>0);
    m||=make(icons,12,()=>visual?{mesh:panel(U,atlas??=drawMarks(),new T.Vector4(0,0,.25,1))}:{});
    if(m.who!==who||m.glyph!==glyph||m.left<=0)m.age=0;
    Object.assign(m,{who,glyph,left:seconds,ring:-1});
    if(m.mesh)m.mesh.material.uniforms.cell.value.x=marks.indexOf(glyph)*.25;
    return m;
  }
  function clear(who,only=''){
    if(only!=='mark')for(const b of bubbles)if(b.who===who)b.left=0;
    for(const m of icons)if(m.who===who)m.left=0;
  }
  function update(dt){
    for(const e of bubbles)if(e.left>0){e.left-=dt;e.age+=dt}
    for(const e of icons)if(e.left>0){e.left-=dt;e.age+=dt}
  }
  function place(e,high,pop){
    const {mesh,who}=e;
    if(!mesh)return;
    mesh.visible=e.left>0&&(who.visible??true);
    if(!mesh.visible)return;
    const tall=who.look?.height??.222;
    mesh.position.set(who.x,who.y+(who.air||0)+(who.lift||0)+(who.flat?.1:tall*1.04)+high,who.z);
    const u=mesh.material.uniforms,f=clamp(e.age*7);
    u.opacity.value=Math.min(f,clamp(e.left*5));
    if(u.ring)u.ring.value=e.ring??-1;
    if(pop){
      const spring=world.reduced?1:1+.5*Math.exp(-e.age*9)*sin(e.age*26);
      u.size.value.set(.062*spring,.062*spring);
    }
  }
  function frame(){
    for(const e of icons){
      const talking=bubbles.some(b=>b.who===e.who&&b.left>0);
      place(e,talking?.098:.014,true);
    }
    for(const b of bubbles)place(b,.012,false);
  }
  function hide(){
    for(const e of [...bubbles,...icons]){e.left=0;e.who=null;if(e.mesh)e.mesh.visible=false}
  }
  return {say,mark,clear,update,frame,hide,bubbles,icons};
}
