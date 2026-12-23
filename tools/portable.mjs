// Produce a single double-clickable HTML file without an HTTP server,
// package manager or network requests. The deployed app stays unchanged.
import {readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,posix} from 'node:path';
import './check.mjs';

const output=resolve(process.argv[2]||'TMR-Lands.html');
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const read=file=>readFileSync(root+file);
const encode=file=>read(file).toString('base64');
const source=file=>read(file).toString();
const data=(file,mime)=>'data:'+mime+';base64,'+encode(file);
if(!output.endsWith('.html')||output.startsWith(root))throw Error('Choose an HTML file outside dist');

// Keep infrequently used gallery plates encoded until a guest picks
// that view. Module workers, textures and GZip streams can use blob URLs.
function offlineMedia(){
  const urls=new Map();
  return name=>{
    if(urls.has(name))return urls.get(name);
    const element=document.getElementById('media/'+name);
    if(!element)throw Error('Missing media '+name);
    const encoded=element.textContent;
    const raw=atob(encoded),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    const type=name.endsWith('.webp')?'image/webp':'application/octet-stream';
    const url=URL.createObjectURL(new Blob([bytes],{type}));
    urls.set(name,url);
    element.remove();
    return url;
  };
}

// Keep actual ES module boundaries and import.meta.url for the radio worker.
// Order the local, acyclic graph so each import can refer to a single URL.
const entries=new Map(),visiting=new Set(),bundle=[];
function visit(file){
  if(entries.has(file))return entries.get(file);
  if(visiting.has(file))throw Error('Circular reference in '+file);
  visiting.add(file);
  const code=file==='media.js'?'export const media=('+offlineMedia.toString()+')();':source(file);
  const pieces=[];
  let start=0;
  for(const match of code.matchAll(/['"](\.\.?\/[a-zA-Z0-9_./-]+\.js)['"]/g)){
    pieces.push(code.slice(start,match.index+1),visit(posix.join(posix.dirname(file),match[1])));
    start=match.index+match[0].length-1;
  }
  pieces.push(code.slice(start));
  const index=bundle.push(pieces)-1;
  entries.set(file,index);
  visiting.delete(file);
  return index;
}
const main=visit('app.js');
function openEdition(modules,entry){
  const urls=[];
  for(const parts of modules){
    const body=parts.map(p=>typeof p==='number'?urls[p]:p);
    urls.push(URL.createObjectURL(new Blob(body,{type:'text/javascript'})));
  }
  import(urls[entry]).catch(e=>{
    document.getElementById('loading').textContent='Could not load 3D. Open this file in a current browser.';
    console.error(e);
  });
}
const style=file=>'<style>'+source(file).replace(/vendor\/[\w-]+\.woff2/g,name=>data(name,'font/woff2'))+'</style>';
const icon=data('mark.svg','image/svg+xml');
const html=source('index.html')
  .replace(/<link rel="(?:module)?preload".*?>\s*/g,'')
  .replace(/<script type="module" src="preview.js"><\/script>\s*/,'')
  .replace(/<link rel="stylesheet" href="([\w-]+\.css)">/g,(_,file)=>style(file))
  .replaceAll('mark.svg',icon)
  .replace(' src="assets/record.webp"','');
const media=readdirSync(root+'assets',{recursive:true}).filter(f=>/\.(?:webp|rays|walk|bin)$/.test(f)).sort();
const files=media.map(f=>{
  const name=f.replaceAll('\\','/');
  if(!/^[a-z0-9/-]+\.[a-z]+$/.test(name))throw Error(name);
  return '<script type="application/octet-stream" id="media/'+name+'">'+encode('assets/'+f)+'</script>';
});
const licenses=readdirSync(root+'vendor').filter(f=>f.endsWith('.LICENSE.txt'))
  .map(f=>f+'\n'+source('vendor/'+f)).join('\n');
const scripts=[
  '<script type="text/plain" id="licenses">'+licenses+'</script>',
  ...files,
  '<script>('+openEdition.toString()+')('+JSON.stringify(bundle).replaceAll('<','\\u003c')+','+main+');</script>'
];
const packed=html.replace('<script type="module" src="app.js"></script>',()=>scripts.join('\n'));
if(packed===html||/\b(?:src|href)="(?:vendor|assets)\/|<link rel="stylesheet"/.test(packed))throw Error('External dependency');
writeFileSync(output,packed);
console.log(output,statSync(output).size,'bytes,',bundle.length,'modules,',media.length,'assets');
