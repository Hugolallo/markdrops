const { test } = require('node:test');
const assert = require('node:assert/strict');
const profiles = require('../src/main/core/profiles');

test('hostLabel derives a hostname, tolerating missing scheme', () => {
  assert.equal(profiles.hostLabel('https://blog.com/x'), 'blog.com');
  assert.equal(profiles.hostLabel('blog.com'), 'blog.com');
  assert.equal(profiles.hostLabel(''), 'Connection');
});

test('loadFrom: null/empty -> empty store, not migrated', () => {
  assert.deepEqual(profiles.loadFrom(null), { store: { profiles: [], activeId: null }, migrated: false });
});

test('loadFrom: legacy single connection migrates to one profile', () => {
  const { store, migrated } = profiles.loadFrom({ site: 'https://old.com', user: 'u', appPasswordEnc: 'ENC' });
  assert.equal(migrated, true);
  assert.equal(store.profiles.length, 1);
  assert.equal(store.profiles[0].name, 'old.com');
  assert.equal(store.activeId, store.profiles[0].id);
});

test('loadFrom: profiles array is kept; invalid activeId falls back to first', () => {
  const raw = { profiles: [{ id: 'a' }, { id: 'b' }], activeId: 'zzz' };
  const { store, migrated } = profiles.loadFrom(raw);
  assert.equal(migrated, false);
  assert.equal(store.activeId, 'a');
});

test('toPublic strips the encrypted password and exposes hasPassword', () => {
  const store = { activeId: 'a', profiles: [{ id: 'a', name: 'N', site: 's', user: 'u', appPasswordEnc: 'X' }] };
  const pub = profiles.toPublic(store);
  assert.equal(pub.profiles[0].hasPassword, true);
  assert.equal('appPasswordEnc' in pub.profiles[0], false);
});

test('upsert: new profile is added and becomes active when first', () => {
  const store = { profiles: [], activeId: null };
  const id = profiles.upsert(store, { name: 'Blog', site: 'https://b.com', user: 'me' }, 'ENC');
  assert.equal(store.profiles.length, 1);
  assert.equal(store.activeId, id);
  assert.equal(store.profiles[0].appPasswordEnc, 'ENC');
});

test('upsert: second profile does not steal active', () => {
  const store = { profiles: [], activeId: null };
  const first = profiles.upsert(store, { name: 'A', site: 'a', user: 'x' }, 'E1');
  profiles.upsert(store, { name: 'B', site: 'b', user: 'y' }, 'E2');
  assert.equal(store.activeId, first);
});

test('upsert: update keeps existing password when enc is undefined, replaces when given', () => {
  const store = { profiles: [], activeId: null };
  const id = profiles.upsert(store, { name: 'A', site: 'a', user: 'x' }, 'E1');
  profiles.upsert(store, { id, name: 'A2', site: 'a', user: 'x' }, undefined);
  assert.equal(store.profiles[0].name, 'A2');
  assert.equal(store.profiles[0].appPasswordEnc, 'E1'); // kept
  profiles.upsert(store, { id, name: 'A2', site: 'a', user: 'x' }, 'E2');
  assert.equal(store.profiles[0].appPasswordEnc, 'E2'); // replaced
});

test('upsert: name falls back to host label when blank', () => {
  const store = { profiles: [], activeId: null };
  profiles.upsert(store, { name: '', site: 'https://x.com', user: 'u' }, '');
  assert.equal(store.profiles[0].name, 'x.com');
});

test('remove: deleting the active profile reassigns to the first remaining', () => {
  const store = { profiles: [], activeId: null };
  const a = profiles.upsert(store, { name: 'A', site: 'a', user: 'x' }, '');
  const b = profiles.upsert(store, { name: 'B', site: 'b', user: 'y' }, '');
  profiles.setActive(store, b);
  profiles.remove(store, b);
  assert.equal(store.profiles.length, 1);
  assert.equal(store.activeId, a);
});

test('setActive ignores unknown ids', () => {
  const store = { profiles: [{ id: 'a' }], activeId: 'a' };
  profiles.setActive(store, 'nope');
  assert.equal(store.activeId, 'a');
});
