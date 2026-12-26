const { readFile } = require('node:fs/promises');
const path = require('node:path');

const entry = 'island://game/index.html?desktop=1#roam/sunset';
const mime = new Map(Object.entries({
  html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript',
  json: 'application/json', txt: 'text/plain', woff2: 'font/woff2',
  webp: 'image/webp', svg: 'image/svg+xml', bin: 'application/octet-stream',
  walk: 'application/octet-stream', rays: 'application/octet-stream'
}));
const policy = "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; " +
  "img-src 'self' data: blob:; font-src 'self'; style-src 'self' 'unsafe-inline'; " +
  "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function clientPath(url) {
  try {
    const target = new URL(url);
    if (target.protocol !== 'island:' || target.host !== 'game' || target.username || target.password) return null;
    const parts = decodeURIComponent(target.pathname).slice(1).split('/');
    if (parts.some(p => !/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(p))) return null;
    return parts.join('/');
  } catch {
    return null;
  }
}
function serve(root) {
  return async request => {
    const file = clientPath(request.url);
    const type = file && mime.get(path.extname(file).slice(1));
    if (!type || request.method !== 'GET') return new Response(null, { status: 403 });
    try {
      const data = await readFile(path.join(root, file));
      return new Response(data, { headers: {
        'Content-Type': type, 'Content-Security-Policy': policy,
        'X-Content-Type-Options': 'nosniff'
      } });
    } catch {
      return new Response(null, { status: 404 });
    }
  };
}
module.exports = { entry, clientPath, serve };
