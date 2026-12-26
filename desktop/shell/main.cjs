const { app, BrowserWindow, crashReporter, ipcMain, Menu, protocol, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { entry, clientPath, serve } = require('./client.cjs');
const { saves } = require('./storage.cjs');

app.enableSandbox();
protocol.registerSchemesAsPrivileged([{
  scheme: 'island',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
}]);
app.setAppLogsPath();
crashReporter.start({ uploadToServer: false });
function report(event, detail) {
  try {
    const folder = app.getPath('logs');
    fs.mkdirSync(folder, { recursive: true });
    const log = path.join(folder, 'desktop.log');
    if (fs.existsSync(log) && fs.statSync(log).size > 1024 * 1024) fs.renameSync(log, log + '.old');
    fs.appendFileSync(log, JSON.stringify({ time: new Date(), version: app.getVersion(), event, detail }) + '\n');
  } catch {
    console.error(event, detail);
  }
}
app.on('child-process-gone', (_, info) => report(info.type, info.reason));
app.on('window-all-closed', () => app.quit());

async function start() {
  const files = saves(path.join(app.getPath('userData'), 'saves'), report);
  const local = session.defaultSession;
  local.protocol.handle('island', serve(path.join(__dirname, 'client')));
  local.webRequest.onBeforeRequest(({ url }, respond) => {
    respond({ cancel: !clientPath(url) && !url.startsWith('blob:island://game/') && !url.startsWith('data:') });
  });
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 800, minHeight: 540,
    backgroundColor: '#111525',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), sandbox: true,
      nodeIntegration: false, contextIsolation: true, webSecurity: true,
      devTools: !app.isPackaged
    }
  });
  const tab = win.webContents;
  const allowed = (sender, permission) => sender === tab && clientPath(tab.getURL()) === 'index.html' &&
    (permission === 'pointerLock' || permission === 'fullscreen');
  local.setPermissionCheckHandler(allowed);
  local.setPermissionRequestHandler((sender, permission, respond) => respond(allowed(sender, permission)));
  tab.setWindowOpenHandler(() => ({ action: 'deny' }));
  tab.on('will-navigate', event => {
    if (clientPath(event.url) !== 'index.html') event.preventDefault();
  });
  tab.on('will-attach-webview', event => event.preventDefault());
  tab.on('render-process-gone', (_, info) => {
    report('renderer', info.reason);
    app.quit();
  });
  const trusted = event => event.sender === tab && event.senderFrame === tab.mainFrame &&
    clientPath(tab.mainFrame.url) === 'index.html';
  ipcMain.on('island:read', (event, key) => {
    event.returnValue = trusted(event) ? files.read(key) : null;
  });
  ipcMain.on('island:write', (event, key, value) => {
    event.returnValue = trusted(event) && files.write(key, value);
  });
  ipcMain.on('island:quit', event => {
    if (trusted(event)) app.quit();
  });
  app.on('second-instance', () => {
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  await win.loadURL(entry);
  report('loaded', process.versions.electron);
}
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(start).catch(error => {
  report('startup', error.message);
  app.quit();
});
