import { audit } from './assets.mjs';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { packager } from '@electron/packager';
import { root, record } from './manifest.mjs';

const config = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const stage = join(root, 'build', 'app');
const client = join(stage, 'client');
const name = 'The Last Set';
await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
await cp(join(root, 'shell'), stage, { recursive: true });
await writeFile(join(stage, 'package.json'), JSON.stringify({
  name: config.name, productName: name, version: config.version, main: 'main.cjs', private: true
}));
execFileSync(process.execPath, [join(root, '..', 'tools', 'dev', 'edition.mjs'), client], {
  cwd: join(root, '..'), stdio: 'inherit'
});
await readFile(join(client, 'index.html'));
await audit(client);
if (!process.argv.includes('--stage')) {
  await packager({
    name, platform: 'win32', arch: 'x64', electronVersion: config.devDependencies.electron,
    dir: stage, out: join(root, 'build'), asar: true, prune: false, overwrite: true
  });
  await record();
}
