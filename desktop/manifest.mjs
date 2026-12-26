import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

export const root = fileURLToPath(new URL('.', import.meta.url));
export const depot = join(root, 'build', 'The Last Set-win32-x64');
const manifestFile = join(root, 'build', 'manifest.json');

export async function inventory(directory) {
  const records = [];
  async function walk(dir, prefix) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path, relative + '/');
      else {
        assert(entry.isFile(), 'Unexpected link or special file in depot: ' + relative);
        const hash = createHash('sha256');
        let bytes = 0;
        for await (const chunk of createReadStream(path)) {
          hash.update(chunk);
          bytes += chunk.length;
        }
        records.push({ path: relative, bytes, sha256: hash.digest('hex') });
      }
    }
  }
  await walk(directory, '');
  return records.sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}

export async function record() {
  const files = await inventory(depot);
  for (const path of ['The Last Set.exe', 'resources/app.asar']) {
    assert(files.some(f => f.path === path && f.bytes), 'Missing ' + path);
  }
  await writeFile(manifestFile, JSON.stringify(files, null, 2) + '\n');
  console.log('Inventoried', files.length, 'files in', depot + sep);
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const expected = JSON.parse(await readFile(manifestFile, 'utf8'));
  assert.deepEqual(await inventory(depot), expected);
  console.log('Verified', expected.length, 'depot files');
}
