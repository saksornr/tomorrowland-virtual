// Build the small in-world phone screens from the game's own crowd camera.
// One sampler contains all venues and all three light cues.
const sharp=require('sharp');
const path=require('node:path');
const assets=path.resolve(__dirname,'../../dist/assets');
const w=128,h=256;
(async()=>{
  const tiles=[];
  for(const [x,stage] of ['mainstage','grove','tidal','bloom','afterglow'].entries()){
    for(const [y,sky] of ['day','gold','blue'].entries()){
      const file=path.join(assets,'gallery/tall',stage+'-'+sky+'-1.webp');
      const input=await sharp(file).resize(w,h).png().toBuffer();
      tiles.push({input,left:x*w,top:y*h});
    }
  }
  await sharp({create:{width:w*5,height:h*3,channels:3,background:'black'}}).composite(tiles)
    .webp({quality:85}).toFile(path.join(assets,'monitors.webp'));
})().catch(err=>{console.error(err);process.exitCode=1});
