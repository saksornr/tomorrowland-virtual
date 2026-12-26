// Exercise the real sandbox, custom protocol and preload without touching a
// player's profile or requiring a commercial client build.
import { mkdtemp, cp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import electron from 'electron';

const temp = await mkdtemp(join(tmpdir(), 'last-set-smoke-'));
const shell = join(temp, 'app');
const client = join(shell, 'client');
const profile = join(temp, 'profile');
try {
  await cp(new URL('../shell/', import.meta.url), shell, {recursive:true});
  await writeFile(join(shell,'package.json'),JSON.stringify({ name:'last-set-smoke',main:'main.cjs' }));
  await mkdir(client);
  await writeFile(join(client,'index.html'), '<!doctype html><script type="module" src="check.js"></script>');
  await writeFile(join(client,'worker.js'), "postMessage('ready')");
  await writeFile(join(client,'check.js'), `
    localStorage.setItem('local','ok');
    const result = {
      secure: isSecureContext,
      storage: localStorage.getItem('local'),
      isolated: typeof process === 'undefined' && typeof require === 'undefined',
      worker: await new Promise(resolve => {
        const worker = new Worker('./worker.js',{type:'module'});
        worker.onmessage = event => resolve(event.data);
        worker.onerror = () => resolve('failed');
      }),
      write: islandDesktop.writeSave('lastset-2','test'),
      read: islandDesktop.readSave('lastset-2'),
      restricted: islandDesktop.writeSave('other','test')
    };
    islandDesktop.writeSave('lastset-1',JSON.stringify(result));
    islandDesktop.quit();
  `);
  const flags = process.platform === 'linux' ? ['--ozone-platform=headless','--disable-gpu'] : [];
  const app = spawn(electron,[...flags,'--user-data-dir='+profile,shell], {stdio:'inherit', timeout:30000});
  const [code] = await once(app,'exit');
  assert.equal(code,0);
  const report = JSON.parse(await readFile(join(profile,'saves','lastset-1.json'),'utf8'));
  assert.deepEqual(report,{secure:true,storage:'ok',isolated:true,worker:'ready',write:true,read:'test',restricted:false});
  console.log('Sandbox, local origin, worker, native save and quit passed');
} finally {
  await rm(temp,{recursive:true,force:true,maxRetries:5});
}
