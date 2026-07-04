// Electron adapter for the recent files/folders list. Persists to
// userData/recents.json and prunes paths that no longer exist. The list logic
// (dedupe, ordering, cap) lives in ./core/recents (pure, unit-tested).
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const core = require('./core/recents');

const FILE = () => path.join(app.getPath('userData'), 'recents.json');

function read() {
  try { const a = JSON.parse(fs.readFileSync(FILE(), 'utf8')); return Array.isArray(a) ? a : []; }
  catch { return []; }
}
function write(a) { fs.writeFileSync(FILE(), JSON.stringify(a, null, 2), 'utf8'); }

// Record an open. `type` is 'folder' | 'file'. Moves an existing entry to top.
function add({ type, path: p }) {
  write(core.withEntry(read(), { type, path: p }));
}

// Existing entries only (prunes and rewrites if anything vanished).
function list() {
  const all = read();
  const alive = all.filter((r) => { try { return fs.existsSync(r.path); } catch { return false; } });
  if (alive.length !== all.length) write(alive);
  return alive;
}

function clear() { write([]); }

module.exports = { add, list, clear };
