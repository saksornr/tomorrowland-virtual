// Run the actual Windows depot's ASAR inside a local Electron process. This
// checks the packaged app content and bridge, not the native Windows binary.
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');

const profile = fs.mkdtempSync(path.join(os.tmpdir(),'last-set-profile-'));
app.setPath('userData',profile);
app.setPath('sessionData',profile);
let complete = false;
app.on('will-quit', e => {
  if (!complete) {
    e.preventDefault();
    app.exit(1);
  }
});
app.on('quit', () => {
  try { fs.rmSync(profile,{recursive:true,force:true,maxRetries:3}); } catch { console.warn('Temporary profile:',profile); }
});
const timeout = setTimeout(() => {
  console.error('Game did not finish loading');
  app.exit(1);
},120000);

app.on('web-contents-created', (_, tab) => {
  tab.on('console-message', message => {
    if (message.level === 'error') console.error(message.message);
  });
  tab.once('did-finish-load',async () => {
    try {
      const status = await tab.executeJavaScript(`(async () => {
        const select = label => [...document.querySelectorAll('#desktopMenu button')]
          .find(button => button.textContent.startsWith(label)).click();
        select('New game');
        select('Slot 1');
        const canvas = document.querySelector('#island');
        while(!document.body.classList.contains('ready') || !['basic','ready'].includes(canvas.dataset.people)){
          await new Promise(resolve=>setTimeout(resolve,200));
        }
        return {renderer:canvas.dataset.renderer,people:canvas.dataset.people,view:document.body.dataset.view};
      })()`);
      assert(['webgl','webgpu'].includes(status.renderer));
      assert.equal(status.view,'roam');
      assert.equal(status.people,'ready');
      assert(fs.statSync(path.join(profile,'saves','lastset-1.json')).size>0);
      console.log('Packaged client started a new game:',status);
      // The packaged shell only accepts local requests. Exercise a real
      // Blob download without touching the user's Downloads directory.
      const destination = path.join(profile,'exported-story.json');
      const download = new Promise(resolve => {
        tab.session.once('will-download', (_, item) => {
          item.setSavePath(destination);
          item.once('done', (_, state) => resolve(state));
        });
      });
      await tab.executeJavaScript(`(() => {
        document.getElementById('help').click();
        [...document.querySelectorAll('.preferences button')].find(b => b.textContent === 'Story').click();
        document.getElementById('downloadStory').click();
      })()`, true);
      assert.equal(await download,'completed');
      const exported = JSON.parse(fs.readFileSync(destination,'utf8'));
      assert.equal(exported.format,'tmr-lands-story');
      assert.equal(exported.version,1);
      assert.equal(exported.story.cash,250);
      console.log('Packaged story download passed');
      complete = true;
      clearTimeout(timeout);
      await tab.executeJavaScript('islandDesktop.quit()');
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});
require('../build/The Last Set-win32-x64/resources/app.asar/main.cjs');
