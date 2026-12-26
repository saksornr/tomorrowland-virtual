import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saves } from '../shell/storage.cjs';
import { clientPath, entry, serve } from '../shell/client.cjs';
import { inventory } from '../manifest.mjs';

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lastset-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('only local, unambiguous client paths can be served', async t => {
  const dir = temp(t);
  writeFileSync(join(dir, 'index.html'), '<!doctype html>');
  const get = serve(dir);
  const home = await get(new Request(entry));
  assert.equal(home.status, 200);
  assert.equal(await home.text(), '<!doctype html>');
  assert.match(home.headers.get('Content-Security-Policy'), /script-src 'self'/);
  assert.equal(clientPath('island://game/assets/voices/sidecast.bin'), 'assets/voices/sidecast.bin');
  for (const url of ['https://game/index.html','island://game:99/index.html','island://a@game/index.html',
    'file:///etc/passwd','island://game/%2e%2e%2fshell.cjs','island://game/C:%5cWindows',
    'island://game/%00','island://game/%fc','island://game/..%5csecret','island://bad/index.html']) {
    assert.equal(clientPath(url), null, url);
  }
  assert.equal((await get(new Request('island://game/main.cjs'))).status, 403);
  assert.equal((await get(new Request(entry, {method:'POST'}))).status, 403);
  assert.equal((await get(new Request('island://game/not-found.js'))).status, 404);
});

test('save keys, value types and byte limit are enforced in the main process', t => {
  const store = saves(temp(t), assert.fail);
  for (const key of ['lastset-0','lastset-4','lastset-1/../2','lastset-2-extra',null,{}]) {
    assert.equal(store.write(key,'{}'), false);
    assert.equal(store.read(key), null);
  }
  assert.equal(store.write('lastset-1',{}), false);
  assert.equal(store.write('lastset-1','é'.repeat(8388609)), false);
  for (const n of [1,2,3]) for (const suffix of ['', '-backup']) {
    const key = 'lastset-' + n + suffix;
    assert.equal(store.read(key), null);
    assert(store.write(key, key));
    assert.equal(store.read(key), key);
  }
});

test('an interrupted write and a failed replacement preserve the committed save', t => {
  const dir = temp(t), errors = [], store = saves(dir, (...e) => errors.push(e));
  const key = 'lastset-2';
  const pending = join(dir, key+'.json.pending');
  assert(store.write(key,'previous'));
  writeFileSync(pending,'partial');
  assert.equal(store.read(key),'previous');
  assert(store.write(key,'complete'));
  mkdirSync(pending);
  assert.equal(store.write(key,'uncommitted'),false);
  assert.equal(store.read(key),'complete');
  assert.equal(errors[0][0],'write-save');
});

test('depot inventory hashes file content, with portable relative paths', async t => {
  const dir = temp(t), folder = join(dir,'resources');
  mkdirSync(folder);
  const file = join(folder,'app.asar');
  writeFileSync(file,'one');
  const [first] = await inventory(dir);
  assert.equal(first.path,'resources/app.asar');
  assert.equal(first.bytes,3);
  writeFileSync(file,'two');
  assert.notEqual((await inventory(dir))[0].sha256,first.sha256);
});
