// Build the offline client into an empty staging directory. Do not edit dist.
import {mkdirSync,readFileSync,writeFileSync,readdirSync,existsSync,copyFileSync} from 'node:fs';
import {resolve,join,dirname,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const dist=fileURLToPath(new URL('../../dist/',import.meta.url));
const overrides=fileURLToPath(new URL('../edition/',import.meta.url));
assert(process.argv[2],'Pass a new or empty client directory');
const out=resolve(process.argv[2]);
mkdirSync(out,{recursive:true});
assert.equal(readdirSync(out).length,0,'Staging directory must be empty');
const built=new Set();
function put(file,data){
  const dest=join(out,file);
  mkdirSync(dirname(dest),{recursive:true});
  if(data===undefined)copyFileSync(join(dist,file),dest);
  else writeFileSync(dest,data);
}
function compile(file){
  if(built.has(file))return;
  assert(!file.startsWith('..')&&!posix.isAbsolute(file));
  built.add(file);
  const base=existsSync(join(overrides,file))?overrides:dist;
  let text=readFileSync(join(base,file),'utf8');
  function replace(needle,replacement){
    const changed=text.replace(needle,replacement);
    assert(changed!==text,'Update edition adapter for '+file+' '+needle);
    text=changed;
  }
  if(file==='index.html'){
    // Electron only permits scripts from the local protocol. Keep the
    // retry handler available even if the main module fails to load.
    replace(/<script>([\s\S]*?)<\/script>/,(_,source)=>{
      put('bootstrap.js',source);
      return '<script src="bootstrap.js"></script>';
    });
    replace(/<meta name="description".*?>/,'<meta name="description" content="Explore five venues and keep the last song playing.">');
    replace(/<aside id="concert"[\s\S]*?<\/aside>/,'');
    // The client opens a slot picker before starting the world. Load
    // the local files on demand and never request the web-only reliefs.
    replace(/<script id="streamScene">[\s\S]*?<\/script>\n/,'');
    replace('src="app.js"','src="start.js"');
    replace('</head>','<link rel="stylesheet" href="desktop-menu.css"></head>');
  }
  if(file==='style.css')text+='\n'+readFileSync(join(overrides,'schedule.css'),'utf8');
  if(file==='app.js'){
    replace(/<div><dt>Set controls<\/dt>.*?<\/div>/,'');
    replace(/<p>An independent festival island[\s\S]*?<\/a>/,'<p>Explore five island stages. Visit a show through Lineup or listen to Island Radio while you roam. Progress stays on this device.</p>');
    replace(/<dt>DJ sets<\/dt><dd>.*?<\/dd>/,'<dt>Shows</dt><dd>Open Lineup to visit a stage, save a performance or play its Island Radio track.</dd>');
    replace(/\+\(promo\?\(videos.get\(promo\).*?''\)/,'');
    replace('Escape returns to the map.','Escape pauses the game.');
  }
  if(file==='data.js')replace('Seven stone faces watch over the crowd at Consciencia.', 'A brass observatory catches the last light above the stage.');
  if(file==='venues.js'||file==='view.js')replace(/consciencia/g,'sunspire');
  if(file==='view.js'){
    replace("import {reliefs} from './reliefs.js';",'');
    replace(/  const depth=asset\('reliefs.bin'\).*;/,'');
    replace('const [images,batches,relief]=await Promise.all([loadImages,island(),depth]);',
      'const [images,batches]=await Promise.all([loadImages,island()]);');
    replace('reliefs(relief),','');
    replace("'fragment','sculptures'","'limestone','limestone'");
    replace("image('monitors')","image('album-2')");
    // Browser voxel grids contain the old building. WebGPU builds its BVH
    // from live geometry. WebGL falls back to the environment probe.
    replace(/  function streamGrid\(index\)\{[\s\S]*?\n  \}/,`  function streamGrid(index){
    grids[index]=false;
    return loading[index]=Promise.resolve();
  }`);
  }
  if(file==='preview.js')replace("media('gallery/'+type+'/'+name+'.webp')","media('album-'+(stage>0?stage:2)+'.webp')");
  if(file==='dictation.js')replace('window.SpeechRecognition||window.webkitSpeechRecognition','null');
  text=text.replaceAll('TMR Lands','The Last Set').replaceAll('TMR LANDS','THE LAST SET')
    .replaceAll('YouTube iframe','embedded player').replaceAll('MainStage','Sunspire').replaceAll('Browse DJ sets','Browse shows');
  assert(!/tomorrowland|youtube|soundcloud|saksorn|consciencia/i.test(text),'Check external reference in '+file);
  put(file,text);
  if(file.endsWith('.js'))for(const [,dep] of text.matchAll(/['"](\.\.?\/[^'"\n]+\.js)['"]/g))
    compile(posix.join(posix.dirname(file),dep));
}
for(const name of ['index.html','start.js','style.css','hud.css','desktop-menu.css','mark.svg'])compile(name);
for(const name of readdirSync(dist+'vendor'))if(/\.(woff2|LICENSE.txt)$/.test(name))put('vendor/'+name);
for(const name of ['album-1','album-2','album-3','album-4','botanical','cj','cj-portrait','day','dusk','expressions','faces','faces2','kit-portrait','limestone','mali','mali-portrait','nara-portrait','pim-portrait','prints-woven','prints','terrain','visitors','visions'])put('assets/'+name+'.webp');
for(const name of ['bounce.bin','island.walk','people.bin','visibility.bin'])put('assets/'+name);
for(const name of readdirSync(dist+'assets/voices'))if(name.endsWith('.bin'))put('assets/voices/'+name);
copyFileSync(out+'/assets/album-2.webp',out+'/assets/record.webp');
console.log('Offline client built with',built.size,'source files');
