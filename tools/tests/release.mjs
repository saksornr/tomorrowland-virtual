import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const cwd=fileURLToPath(new URL('../../',import.meta.url));
const read=path=>readFileSync(cwd+path,'utf8');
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
assert.equal(base,'/festival-r5/');
const resolve=url=>{
  for(const rule of config.routes){
    const re=new RegExp('^'+rule.src+'$');
    if(re.test(url))return rule.status??url.replace(re,rule.dest);
  }
  return url;
};
assert.equal(resolve('/'),'/');
assert.equal(resolve('/festival-r4/app.js'),410);
for(const name of files){
  assert.equal(resolve(base+name),'/'+name);
  if(!['index.html','mark.svg'].includes(name))assert.equal(resolve('/'+name),410,name);
}
assert.match(html,/<dialog id="loadProblem">[\s\S]*location\.reload\(\)/);
const credits=read('dist/credits.js');
for(const name of files.filter(n=>n.endsWith('.LICENSE.txt'))){
  assert(credits.includes(name),'Guide is missing '+name);
  assert(read('dist/'+name).trim().length>200,name);
}
assert.match(read('dist/app.js'),/\$\{notices\(\)\}/);
console.log(files.length,'release files, deployment routes and credit links verified');
