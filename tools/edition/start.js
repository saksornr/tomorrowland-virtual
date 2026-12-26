import {desktopMenu} from './desktop-menu.js';
import {saveSlots} from './saves.js';
import {session} from './session.js';

function warn(error){
  console.error(error);
  const notice=document.getElementById('save-warning')||document.createElement('div');
  notice.id='save-warning';
  notice.setAttribute('role','alert');
  notice.style.cssText='position:fixed;bottom:2rem;left:50%;transform:translateX(-50%);z-index:2147483647;background:#411b28;color:white;padding:1rem';
  notice.textContent='Could not save progress. Check available disk space.';
  document.body.append(notice);
  setTimeout(()=>notice.remove(),8000);
}
const bridge=window.islandDesktop;
const saves=saveSlots(localStorage,bridge,warn);
try{saves.migrate()}catch(error){warn(error)}
session.menu=desktopMenu({
  slots:saves.slots,
  start(id,fresh){
    try{
      const storage=saves.open(id,fresh);
      if(!storage)return false;
      session.storage=storage;
      import('./app.js').catch(error=>{
        console.error(error);
        document.getElementById('app').textContent='The island could not load. Restart the game to try again.';
      });
      return true;
    }catch(error){warn(error);return false}
  },
  pause:()=>session.pause?.(true),
  resume:()=>session.pause?.(false),
  quit:()=>bridge?bridge.quit():window.close()
});
