import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import {asset,discardSceneFiles,preloadScene,sceneFiles} from '../../dist/scene-files.js';

const original=globalThis.fetch,requests=[];
globalThis.fetch=async(url,options={})=>{
  requests.push({url,...options});
  if(url.endsWith('people.bin'))throw Error('Offline');
  if(url.endsWith('bounce.bin'))return new Response(null,{status:503});
  return new Response(url);
};
try{
  assert.equal(new Set(sceneFiles).size,5);
  for(const file of sceneFiles)assert(statSync(new URL('../../dist/assets/'+file,import.meta.url)).isFile());
  preloadScene();
  preloadScene();
  assert.deepEqual(requests.map(r=>r.url),sceneFiles.map(name=>'assets/'+name));
  assert.equal(await (await asset('island.walk')).text(),'assets/island.walk');
  await assert.rejects(asset('people.bin'),/could not load/);
  await assert.rejects(asset('bounce.bin'),/could not load/);
  assert.equal(requests.length,5,'Each decoder takes the original request, even after a failure');
  discardSceneFiles();
  assert.deepEqual(requests.filter(r=>r.signal.aborted).map(r=>r.url).sort(),
    ['assets/reliefs.bin','assets/visibility.bin'],'Only unclaimed streams are abandoned');
  assert.equal(await (await asset('island.walk')).text(),'assets/island.walk');
  assert.equal(requests.length,6,'A second renderer must receive a new response body');
  const fresh=await import('../../dist/scene-files.js?cold');
  await fresh.asset('reliefs.bin');
  fresh.preloadScene();
  assert.equal(requests.length,7,'A late preload cannot start another transfer');
  console.log('Scene streams, failed downloads, gallery cancellation and renderer replacement passed');
}finally{globalThis.fetch=original}
