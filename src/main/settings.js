// Electron adapter for the connection store. Persists to userData and encrypts
// each profile's application password via safeStorage (macOS Keychain). All the
// store logic lives in ./core/profiles (pure, unit-tested); this file only adds
// I/O and encryption. Raw passwords never leave the main process.
const { app, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const core = require('./core/profiles');

const FILE = () => path.join(app.getPath('userData'), 'wp-settings.json');

function readRaw() {
  try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return null; }
}
function writeRaw(obj) {
  fs.writeFileSync(FILE(), JSON.stringify(obj, null, 2), 'utf8');
}
function decrypt(enc) {
  if (enc && safeStorage.isEncryptionAvailable()) {
    try { return safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch { return ''; }
  }
  return '';
}
function encrypt(pw) {
  if (pw && safeStorage.isEncryptionAvailable()) return safeStorage.encryptString(pw).toString('base64');
  return '';
}

function loadStore() {
  const { store, migrated } = core.loadFrom(readRaw());
  if (migrated) writeRaw(store); // persist the one-time legacy conversion
  return store;
}

// --- Public API ------------------------------------------------------------

function listProfiles() {
  return core.toPublic(loadStore());
}

// Decrypted creds for a specific profile (main-process only, for test/publish).
function getCreds(id) {
  const p = loadStore().profiles.find((x) => x.id === id);
  if (!p) return { site: '', user: '', appPassword: '' };
  return { site: p.site, user: p.user, appPassword: decrypt(p.appPasswordEnc) };
}

function getActiveCreds() {
  const { activeId } = loadStore();
  return activeId ? getCreds(activeId) : { site: '', user: '', appPassword: '' };
}

// Blank appPassword keeps the existing one (on update).
function saveProfile({ id, name, site, user, appPassword }) {
  const store = loadStore();
  const enc = appPassword && appPassword.length ? encrypt(appPassword) : undefined;
  const savedId = core.upsert(store, { id, name, site, user }, enc);
  writeRaw(store);
  return { savedId, ...core.toPublic(store) };
}

function deleteProfile(id) {
  const store = loadStore();
  core.remove(store, id);
  writeRaw(store);
  return core.toPublic(store);
}

function setActive(id) {
  const store = loadStore();
  core.setActive(store, id);
  writeRaw(store);
  return core.toPublic(store);
}

module.exports = { listProfiles, getCreds, getActiveCreds, saveProfile, deleteProfile, setActive };
