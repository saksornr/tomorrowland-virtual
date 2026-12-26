// Inventory the unpacked client separately. The depot manifest only sees
// one ASAR and cannot identify individual files awaiting rights review.
import {inventory,root} from './manifest.mjs';
import {join} from 'node:path';
import {writeFile} from 'node:fs/promises';
export async function audit(client){
  const files=await inventory(client);
  const assets=files.filter(f=>f.path.startsWith('assets/')||f.path.startsWith('vendor/')||f.path==='mark.svg');
  const rows=assets.map(file=>{
    const p=file.path;
    const notice=p.startsWith('assets/voices/')?'Voices':p==='assets/people.bin'?'Characters':
      p==='vendor/three.js'?'three':p.endsWith('cinzel.woff2')?'Cinzel':p.endsWith('dm-sans.woff2')?'DM-Sans':null;
    return {...file,notice:notice?'vendor/'+notice+'.LICENSE.txt':null,
      status:p.endsWith('.LICENSE.txt')?'included notice':'pending review'};
  });
  if(rows.some(r=>r.notice&&!rows.some(n=>n.path===r.notice)))throw Error('Missing credit notice');
  const pending=rows.filter(r=>r.status==='pending review').length;
  await writeFile(join(root,'build','asset-review.json'),JSON.stringify({pending,rows},null,2)+'\n');
  console.log('Asset review inventory:',pending,'files awaiting review');
}
