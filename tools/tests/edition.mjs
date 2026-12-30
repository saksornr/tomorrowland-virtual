// The desktop adapter follows the game's module graph and replaces web-only
// artwork. Exercise the real build without installing Electron or touching
// an existing depot, profile or save slot.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {clientPath,entry} from '../../desktop/shell/client.cjs';

const build=fileURLToPath(new URL('../dev/edition.mjs',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'last-set-client-'));
const read=name=>readFileSync(join(dir,name),'utf8');
try{
  execFileSync(process.execPath,[build,dir]);
  const html=read('index.html');
  assert(!/<script(?![^>]*\bsrc=)|\son\w+\s*=/i.test(html),'Inline code is blocked by the desktop shell');
  for(const [,source] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)){
    assert.equal(clientPath(new URL(source,entry).href),source);
    assert(statSync(join(dir,source)).isFile(),source);
  }
  assert.match(read('bootstrap.js'),/loadProblem/);
  assert.match(read('view.js'),/sunspire/);
  assert.doesNotMatch(html+read('view.js'),/reliefs\.bin|consciencia|image\('monitors'\)/i);
  for(const file of ['story-file.js','saves.js','assets/album-2.webp','assets/island.walk','assets/voices/sidecast.bin']){
    assert(statSync(join(dir,file)).size>0,file);
  }
  console.log('Staged desktop client, local resources and loader passed');
}finally{rmSync(dir,{recursive:true,force:true})}
