import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {portableGraph} from '../portable-graph.mjs';

const cwd=fileURLToPath(new URL('../../',import.meta.url));
const read=path=>readFileSync(cwd+path,'utf8');
// The single-file client assigns a blob URL once for each dependency,
// including lazy imports and workers. Check the order without packing art.
const {entries,bundle,main}=portableGraph(file=>file==='media.js'?'':read('dist/'+file));
assert.equal(main,bundle.length-1);
assert(entries.has('story-file.js'));
for(const [file,i] of entries)for(const part of bundle[i]){
  if(typeof part==='number')assert(part<i,'Later dependency in '+file);
}
assert.throws(()=>portableGraph(()=>`import('./app.js')`),/Circular reference/);
const rows=read('docs/ASSETS.md').split('\n').filter(s=>s.startsWith('| `'));
const patterns=rows.flatMap(row=>[...row.split('|')[1].matchAll(/`([^`]+)`/g)].map(m=>m[1]));
const matches=new Set();
const manifest=execFileSync(process.execPath,['tools/dev/release.mjs','manifest'],{cwd,encoding:'utf8'});
const files=manifest.trim().split('\n').map(line=>{
  const [digest,size,name]=line.split('\t');
  const data=readFileSync(cwd+'dist/'+name);
  assert.equal(Number(size),data.length,name);
  assert.equal(digest,createHash('sha256').update(data).digest('hex'),name);
  const entries=patterns.filter(p=>new RegExp('^'+p.replaceAll('.','\\.').replaceAll('*','[^/]*')+'$').test(name));
  assert.equal(entries.length,1,'Expected one inventory entry for '+name);
  matches.add(entries[0]);
  return name;
});
assert.deepEqual(matches,new Set(patterns));
assert.deepEqual(files,readdirSync(cwd+'dist',{recursive:true,withFileTypes:true}).filter(f=>f.isFile())
  .map(f=>(f.parentPath+'/'+f.name).slice((cwd+'dist/').length).replaceAll('\\','/')).sort());

const html=read('dist/index.html'),config=JSON.parse(read('vercel.json'));
const base=html.match(/base.href='(\/[^/]+\/)'/)?.[1];
assert(base&&html.indexOf('base.href')<html.indexOf('<link'));
assert.equal(config.outputDirectory,'dist');
assert.equal(base,'/festival-r7/');
const resolve=url=>{
  for(const rule of config.routes){
    const re=new RegExp('^'+rule.src+'$');
    if(re.test(url))return rule.status??url.replace(re,rule.dest);
  }
  return url;
};
assert.equal(resolve('/'),'/');
assert.equal(resolve('/festival-r4/app.js'),410);
assert.equal(resolve('/festival-r5/app.js'),410);
assert.equal(resolve('/festival-r6/app.js'),410);
const headers=path=>config.routes.find(rule=>new RegExp('^'+rule.src+'$').test(base+path)).headers;
for(const name of ['app.js','assets/people.bin','assets/hall.rays','assets/reliefs.bin']){
  assert.match(headers(name)['Cache-Control'],/max-age=31536000, immutable/);
  assert.equal(headers(name)['Content-Encoding'],undefined);
}
assert.equal(headers('app.js')['Content-Type'],'text/javascript; charset=utf-8');
assert.equal(headers('assets/people.bin')['Content-Type'],'application/gzip');
assert.equal(headers('assets/reliefs.bin')['Content-Type'],'application/octet-stream');
for(const [,href] of html.matchAll(/<link rel="(?:module)?preload" href="([^"]+)"/g))assert(files.includes(href),href);
for(const name of files){
  assert.equal(resolve(base+name),'/'+name);
  if(!['index.html','mark.svg'].includes(name))assert.equal(resolve('/'+name),410,name);
}
assert.match(html,/<dialog id="loadProblem">[\s\S]*<button[^>]*>Reload<\/button>/);
assert.match(html,/dialog\.querySelector\('button'\)\.onclick=\(\)=>location\.reload\(\)/);
const credits=read('dist/credits.js');
for(const name of files.filter(n=>n.endsWith('.LICENSE.txt'))){
  assert(credits.includes(name),'Guide is missing '+name);
  assert(read('dist/'+name).trim().length>200,name);
}
assert.match(read('dist/app.js'),/\$\{notices\(\)\}/);
console.log(files.length,'release files, deployment routes and credit links verified');
