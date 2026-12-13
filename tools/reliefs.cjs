// Optional offline geometry preparation. Requires sharp 0.34 and onnxruntime-node 1.20.
// node tools/reliefs.cjs /path/to/depth-anything-v2-small/onnx/model_quantized.onnx
// The browser consumes height fields only. Nothing is sent for remote inference.
const ort=require('onnxruntime-node');
const sharp=require('sharp');
const fs=require('node:fs');
const {resolve}=require('node:path');
const dir=resolve(__dirname,'../dist/assets');
const clamp=x=>Math.max(0,Math.min(1,x));
async function make(id,session){
  const center=id===0;
  const {data,info}=await sharp(resolve(dir,center?'fragment.webp':'sculptures.webp')).raw().toBuffer({resolveWithObject:true});
  const sx=center?0:((id-1)%3)*512,sy=center?0:Math.floor((id-1)/3)*512;
  const width=center?1024:512,height=center?1536:512;
  function sample(u,v){return ((Math.max(0,Math.min(height-1,Math.floor(v*height)))+sy)*info.width+Math.max(0,Math.min(width-1,Math.floor(u*width)))+sx)*4}
  const W=518,H=center?770:518;
  const mean=[.485,.456,.406],sd=[.229,.224,.225];
  const inputs=new Float32Array(3*W*H);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const idx=sample((i+.5)/W,(j+.5)/H),alpha=data[idx+3]/255;
    for(let k=0;k<3;k++)inputs[(k*H+j)*W+i]=((data[idx+k]/255*alpha+(1-alpha)*.605)-mean[k])/sd[k];
  }
  const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',inputs,[1,3,H,W])});
  const {data:D,dims}=out[session.outputNames[0]];
  if(dims.at(-1)!==W||dims.at(-2)!==H)throw new Error('Unexpected output size '+dims.join());
  const inside=[];
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    if(data[sample((i+.5)/W,(j+.5)/H)+3]>225)inside.push(D[j*W+i]);
  }
  inside.sort((a,b)=>a-b);
  const lo=inside[Math.floor(.05*inside.length)],hi=inside[Math.floor(.992*inside.length)];
  const nx=center?159:69,ny=center?239:69;
  const bytes=Buffer.alloc(2+nx*ny);
  bytes[0]=nx;bytes[1]=ny;
  const raw=new Float32Array(nx*ny),covered=new Uint8Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const u=i/(nx-1),v=j/(ny-1),offset=i+j*nx;
    if(data[sample(u,v)+3]<131)continue;
    const a=Math.floor(u*(W-1)),b=Math.floor(v*(H-1));
    let depth=0,w=0;
    for(let t=-2;t<=2;t++)for(let s=-2;s<=2;s++){
      const x=a+s,y=b+t;
      if(x<0||x>=W||y<0||y>=H)continue;
      if(data[sample(x/W,y/H)+3]<128)continue;
      depth+=D[x+y*W];w++;
    }
    covered[offset]=1;
    raw[offset]=clamp((depth/w-lo)/(hi-lo));
  }
  // Smooth only inside the contour to remove checkerboard noise without
  // pulling the lips, nose ridge and chipped edges back towards the wall.
  for(let s=0;s<3;s++){
    const src=raw.slice();
    for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
      const k=i+j*nx;if(!covered[k])continue;
      let total=src[k]*4,count=4;
      for(const off of [-1,1,-nx,nx]){
        if(covered[k+off]){total+=src[k+off];count++}
      }
      raw[k]=total/count;
    }
  }
  for(let i=0;i<raw.length;i++)if(covered[i])bytes[i+2]=1+Math.round(raw[i]*254);
  console.log('Relief',id,lo,hi,inside.length);
  for(let j=1;j<ny;j+=center?9:5){
    let line='';
    for(let i=1;i<nx;i+=center?4:2){
      const h=bytes[i+nx*j+2];line+=h?'·-:+#%$@'[h>>5]:' ';
    }
    console.log(line);
  }
  return bytes;
}
(async()=>{
  const session=await ort.InferenceSession.create(process.argv[2],{intraOpNumThreads:5,interOpNumThreads:1,executionProviders:['cpu']});
  const bytes=[];
  for(let i=0;i<=6;i++)bytes.push(await make(i,session));
  fs.writeFileSync(resolve(dir,'reliefs.bin'),Buffer.concat(bytes));
  await session.release();
})().catch(e=>{console.error(e);process.exit(1)});

