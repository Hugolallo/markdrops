// Integration tests for the Electron adapters (settings.js, recents.js). Electron
// is stubbed so the real modules run against a temp userData dir with a fake,
// reversible safeStorage. This proves the core+adapter split preserves behavior.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'markdrops-adapters-'));

// Install the electron stub before requiring any adapter.
const electronStub = {
  app: { getPath: () => DIR },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from('ENC:' + s),
    decryptString: (b) => b.toString().replace(/^ENC:/, ''),
  },
};
const origLoad = Module._load;
Module._load = (req, ...rest) => (req === 'electron' ? electronStub : origLoad(req, ...rest));

const SETTINGS = path.join(__dirname, '..', 'src', 'main', 'settings.js');
const RECENTS = path.join(__dirname, '..', 'src', 'main', 'recents.js');
const freshRequire = (p) => { delete require.cache[require.resolve(p)]; return require(p); };

test('settings: migrates legacy file and decrypts active creds', () => {
  fs.writeFileSync(path.join(DIR, 'wp-settings.json'), JSON.stringify({
    site: 'https://old.com', user: 'olduser',
    appPasswordEnc: Buffer.from('ENC:oldpass').toString('base64'),
  }));
  const s = freshRequire(SETTINGS);
  const list = s.listProfiles();
  assert.equal(list.profiles.length, 1);
  assert.equal(list.profiles[0].name, 'old.com');
  assert.equal(s.getActiveCreds().appPassword, 'oldpass');
});

test('settings: add, switch, blank-password-keeps-existing, delete-reassigns', () => {
  const s = freshRequire(SETTINGS);
  const r = s.saveProfile({ name: 'Side', site: 'https://side.com', user: 'me', appPassword: 'secret2' });
  assert.ok(r.savedId);
  assert.equal(s.listProfiles().profiles.length, 2);

  s.setActive(r.savedId);
  assert.equal(s.getActiveCreds().appPassword, 'secret2');

  s.saveProfile({ id: r.savedId, name: 'Side2', site: 'https://side.com', user: 'me', appPassword: '' });
  const p = s.listProfiles().profiles.find((x) => x.id === r.savedId);
  assert.equal(p.name, 'Side2');
  assert.equal(p.hasPassword, true);
  assert.equal(s.getCreds(r.savedId).appPassword, 'secret2'); // kept

  const before = s.listProfiles().profiles.length;
  s.deleteProfile(r.savedId);
  const after = s.listProfiles();
  assert.equal(after.profiles.length, before - 1);
  assert.equal(after.activeId, after.profiles[0].id);
});

test('settings: persists to disk across a fresh require', () => {
  const s2 = freshRequire(SETTINGS);
  assert.ok(s2.listProfiles().profiles.length >= 1);
});

test('recents: add/dedupe, prune missing paths, clear', () => {
  const rec = freshRequire(RECENTS);
  const f1 = path.join(DIR, 'a.md'); fs.writeFileSync(f1, 'x');
  const sub = path.join(DIR, 'folder'); fs.mkdirSync(sub);
  rec.add({ type: 'file', path: f1 });
  rec.add({ type: 'folder', path: sub });
  rec.add({ type: 'file', path: f1 }); // re-add -> dedupe, moves to top
  let l = rec.list();
  assert.equal(l.length, 2);
  assert.equal(l[0].path, f1);

  fs.rmSync(sub, { recursive: true });
  assert.equal(rec.list().length, 1); // pruned

  rec.clear();
  assert.equal(rec.list().length, 0);
});

test.after(() => { fs.rmSync(DIR, { recursive: true, force: true }); });
