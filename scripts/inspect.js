// Dev-only: read-only introspection of the active WordPress connection.
// Boots Electron headless (needed for safeStorage/Keychain to decrypt the
// stored app password), asks the site what a post is, and prints a report.
//
// Run with:  env -u ELECTRON_RUN_AS_NODE npx electron scripts/inspect.js
// (ELECTRON_RUN_AS_NODE must be unset or Electron runs as plain Node and
//  safeStorage/app aren't available — see the project's launch gotcha.)
const { app } = require('electron');
// Launched via a script path, Electron would name the app "Electron" and read
// the wrong userData dir. Pin it to the real app name so we read its store.
app.setName('markdrops');
const settings = require('../src/main/settings');
const wp = require('../src/main/wordpress');

function line(label, value) {
  console.log(`${label.padEnd(16)} ${value}`);
}

app.whenReady().then(async () => {
  try {
    const creds = settings.getActiveCreds();
    if (!creds.site) {
      console.error('No active WordPress connection. Open the app and add/select one first.');
      app.exit(1);
      return;
    }

    const info = await wp.inspectConnection(creds);

    console.log('\n=== WordPress connection: what a post is ===\n');
    line('Site', info.site);
    line('User', info.user);
    line('Can upload media', info.media.canUpload ? 'yes' : 'NO — banner upload will 403');

    console.log('\n-- Post type --');
    line('Supports', info.type.supports.join(', ') || '(none reported)');

    console.log('\n-- Taxonomies --');
    for (const t of info.taxonomies) console.log(`  ${t.name} (rest_base: ${t.restBase})`);

    console.log('\n-- Fields we care about (present on this site) --');
    for (const name of info.schema.interesting) {
      const f = info.schema.fields.find((x) => x.name === name) || {};
      console.log(`  ${name.padEnd(16)} ${f.type}  ${f.description || ''}`.trimEnd());
    }

    console.log(`\n-- All writable fields (${info.schema.fields.length}) --`);
    console.log('  ' + info.schema.fields.map((f) => f.name).join(', '));

    console.log('');
    app.exit(0);
  } catch (e) {
    console.error('\nInspection failed:', e.message);
    app.exit(1);
  }
});
