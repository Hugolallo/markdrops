// Pure logic for the WordPress connection store. No Electron, no filesystem —
// operates on plain objects so it can be unit-tested directly. The Electron
// adapter (../settings.js) supplies persistence and password encryption.
//
// Store shape: { profiles: [ { id, name, site, user, appPasswordEnc } ], activeId }
const crypto = require('crypto');

function hostLabel(site) {
  const s = (site || '').trim();
  try { return new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s).hostname || 'Connection'; }
  catch { return s || 'Connection'; }
}

// Normalize raw on-disk JSON into a store. Handles the legacy single-connection
// format. Returns { store, migrated } — `migrated` true means the caller should
// persist the converted store.
function loadFrom(raw) {
  if (!raw) return { store: { profiles: [], activeId: null }, migrated: false };

  if (Array.isArray(raw.profiles)) {
    const activeId = raw.activeId && raw.profiles.some((p) => p.id === raw.activeId)
      ? raw.activeId
      : (raw.profiles[0] ? raw.profiles[0].id : null);
    return { store: { profiles: raw.profiles, activeId }, migrated: false };
  }

  // Legacy { site, user, appPasswordEnc } -> one profile.
  if (raw.site || raw.user || raw.appPasswordEnc) {
    const id = crypto.randomUUID();
    const store = {
      profiles: [{
        id, name: hostLabel(raw.site),
        site: raw.site || '', user: raw.user || '', appPasswordEnc: raw.appPasswordEnc || '',
      }],
      activeId: id,
    };
    return { store, migrated: true };
  }

  return { store: { profiles: [], activeId: null }, migrated: false };
}

// Renderer-safe view: drops the encrypted password, exposes only hasPassword.
function toPublic(store) {
  return {
    activeId: store.activeId,
    profiles: store.profiles.map((p) => ({
      id: p.id, name: p.name, site: p.site, user: p.user, hasPassword: !!p.appPasswordEnc,
    })),
  };
}

// Add (no id) or update (with id). `appPasswordEnc` is an already-encrypted
// string to store, or undefined/null to keep the existing one on update.
// The first profile added becomes active. Mutates `store`; returns the id.
function upsert(store, { id, name, site, user }, appPasswordEnc) {
  const clean = {
    name: (name || '').trim() || hostLabel(site),
    site: (site || '').trim(),
    user: (user || '').trim(),
  };
  const existing = id && store.profiles.find((p) => p.id === id);
  if (existing) {
    Object.assign(existing, clean);
    if (appPasswordEnc) existing.appPasswordEnc = appPasswordEnc;
    return existing.id;
  }
  const saved = { id: crypto.randomUUID(), ...clean, appPasswordEnc: appPasswordEnc || '' };
  store.profiles.push(saved);
  if (!store.activeId) store.activeId = saved.id;
  return saved.id;
}

// Remove a profile; reassign active to the first remaining if needed.
function remove(store, id) {
  store.profiles = store.profiles.filter((p) => p.id !== id);
  if (store.activeId === id) store.activeId = store.profiles[0] ? store.profiles[0].id : null;
}

function setActive(store, id) {
  if (store.profiles.some((p) => p.id === id)) store.activeId = id;
}

module.exports = { hostLabel, loadFrom, toPublic, upsert, remove, setActive };
