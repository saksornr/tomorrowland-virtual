const fs = require('node:fs');
const path = require('node:path');

const maxBytes = 16 * 1024 * 1024;
function saves(directory, report) {
  const file = key => typeof key === 'string' && /^lastset-[123](-backup)?$/.test(key)
    ? path.join(directory, key + '.json') : null;
  return {
    read(key) {
      const name = file(key);
      if (!name) return null;
      try {
        if (fs.statSync(name).size > maxBytes) return null;
        return fs.readFileSync(name, 'utf8');
      } catch (error) {
        if (error.code !== 'ENOENT') report('read-save', error.code);
        return null;
      }
    },
    write(key, value) {
      const name = file(key);
      if (!name || typeof value !== 'string' || Buffer.byteLength(value) > maxBytes) return false;
      // Only the main process writes. An interrupted temporary file never
      // shadows a committed generation or the client's separate backup.
      const pending = name + '.pending';
      try {
        fs.mkdirSync(directory, { recursive: true });
        fs.writeFileSync(pending, value, { mode: 0o600, flush: true });
        fs.renameSync(pending, name);
        return true;
      } catch (error) {
        report('write-save', error.code);
        return false;
      }
    }
  };
}
module.exports = { saves };
