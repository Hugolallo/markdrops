/* global markdownit, TurndownService */
const md = window.markdownit({ html: false, linkify: true, typographer: true });

// HTML -> Markdown for Visual (WYSIWYG) saves. ATX headings + fenced code +
// dash bullets keep the output close to how the source was originally written.
const td = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
  hr: '---',
});

const $ = (id) => document.getElementById(id);
const preview = $('preview');
const editor = $('editor');
const fileList = $('fileList');
const sidebarHead = $('sidebarHead');
const body = $('body');

// The open document. `text` is the in-memory Markdown source (what the editor
// shows and what publish/copy/save all derive from — not necessarily disk).
// `banner` is a picked featured-image override ({path,name}); null means fall
// back to the `featured_image` front-matter value at publish time.
const doc = { path: null, text: '', dirty: false, banner: null };

// Front matter: strip a leading `---...---` block before rendering so it never
// shows up as body text, and read the featured_image / banner key so the Banner
// menu can show what will be used by default. The authoritative parse (and path
// resolution + upload) happens in the main process.
const FM_BLOCK = /^﻿?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
function stripFrontMatter(text) { return String(text || '').replace(FM_BLOCK, ''); }
function frontMatterImage(text) {
  const m = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n---/.exec(String(text || ''));
  if (!m) return null;
  const line = m[1].split(/\r?\n/).find((l) => /^\s*(featured_image|banner)\s*:/.test(l));
  if (!line) return null;
  const v = line.replace(/^\s*\w+\s*:\s*/, '').trim().replace(/^['"]|['"]$/g, '');
  return v || null;
}
let currentDir = null;  // folder the sidebar is showing; default location for new files
let previewCss = '';    // cached preview.css text, for standalone/saved HTML

const exportButtons = ['btnExport', 'btnPublish', 'btnBanner',
  'modePreview', 'modeSource', 'modeVisual'];
function setExportEnabled(on) { exportButtons.forEach((id) => { $(id).disabled = !on; }); }

// View mode: 'preview' (read-only) | 'source' (markdown textarea) | 'visual' (WYSIWYG).
let mode = 'preview';

// Re-render the preview from the current Markdown source (front matter stripped).
function renderPreview() {
  preview.innerHTML = md.render(stripFrontMatter(doc.text));
  updateBannerMenu();
}

// Reflect the effective banner in the Banner menu: an explicit override wins,
// else the front-matter value, else none.
function updateBannerMenu() {
  const cur = $('bannerCurrent');
  const btn = $('btnBanner');
  if (!cur || !btn) return;
  const fm = frontMatterImage(doc.text);
  if (doc.banner) cur.textContent = `Banner: ${doc.banner.name} (override)`;
  else if (fm) cur.textContent = `Banner: ${fm} (front-matter)`;
  else cur.textContent = 'Banner: none';
  btn.classList.toggle('set', !!(doc.banner || fm));
  $('btnClearBanner').disabled = !doc.banner;
}

// Pull the current view's content back into doc.text (the Markdown source of
// truth). Source mode already mirrors on input; Visual mode converts HTML->MD.
function syncDocFromView() {
  if (mode === 'source') doc.text = editor.value;
  else if (mode === 'visual') {
    // The Visual view renders the body only (front matter is stripped for
    // display), so re-attach the original front-matter block after turndown
    // or it would be silently dropped from the source.
    const fm = doc.text.match(FM_BLOCK);
    doc.text = (fm ? fm[0].replace(/\r?\n?$/, '\n') : '') + td.turndown(preview.innerHTML).trim() + '\n';
  }
}

function setMode(next) {
  if (next === mode) return;
  syncDocFromView();               // capture edits from the view we're leaving
  mode = next;
  body.classList.remove('mode-preview', 'mode-source', 'mode-visual');
  body.classList.add('mode-' + next);
  ['modePreview', 'modeSource', 'modeVisual'].forEach((id) =>
    $(id).classList.toggle('active', id.toLowerCase().endsWith(next)));

  if (next === 'source') {
    editor.value = doc.text;
    renderPreview();
    editor.focus();
  } else if (next === 'visual') {
    renderPreview();               // fresh HTML from the (possibly updated) source
    preview.setAttribute('contenteditable', 'true');
    preview.focus();
  } else { // preview
    renderPreview();
    preview.removeAttribute('contenteditable');
  }
}

function setDirty(on) {
  doc.dirty = on;
  $('btnSave').disabled = !on;
  $('btnSave').classList.toggle('dirty', on);
}

function status(msg, kind = '') {
  const el = $('status');
  el.textContent = msg;
  el.className = kind;
  if (msg && kind === 'ok') setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 4000);
}

// Title = first level-1 heading text, else the filename without extension.
function deriveTitle(markdown, path) {
  const m = stripFrontMatter(markdown).match(/^\s*#\s+(.+?)\s*$/m);
  if (m) return m[1].replace(/[*_`#]/g, '').trim();
  const base = (path || 'Untitled').split('/').pop();
  return base.replace(/\.(md|markdown)$/i, '');
}

async function loadPreviewCss() {
  try {
    const res = await fetch('css/preview.css');
    previewCss = await res.text();
  } catch { previewCss = ''; }
}

function renderFileList(files, selected) {
  fileList.innerHTML = '';
  files.forEach((f) => {
    const li = document.createElement('li');
    li.textContent = f.name;
    li.title = f.path;
    li.dataset.path = f.path;
    if (f.path === selected) li.classList.add('active');
    li.addEventListener('click', () => openFile(f.path));
    fileList.appendChild(li);
  });
}

// Load Markdown text into the document (from disk or a reload).
function loadContent(path, text) {
  doc.path = path;
  doc.text = text;
  doc.banner = null; // picked override doesn't carry across documents
  editor.value = text;
  // Reset to read-only Preview on load, regardless of the previous mode.
  mode = 'preview';
  body.classList.remove('mode-source', 'mode-visual');
  body.classList.add('mode-preview');
  preview.removeAttribute('contenteditable');
  ['modePreview', 'modeSource', 'modeVisual'].forEach((id) =>
    $(id).classList.toggle('active', id === 'modePreview'));
  renderPreview();
  setDirty(false);
  [...fileList.children].forEach((li) =>
    li.classList.toggle('active', li.dataset.path === path));
  setExportEnabled(true);
}

async function openFile(path) {
  // Guard against losing unsaved edits when switching files.
  if (doc.dirty && doc.path && doc.path !== path) {
    if (!confirm('You have unsaved changes. Discard them and open another file?')) return;
  }
  try {
    const text = await window.api.readFile(path);
    loadContent(path, text);
    window.api.watch(path);
    status('');
  } catch (e) {
    status(`Could not open file: ${e.message}`, 'error');
  }
}

async function openFolderResult(result) {
  if (!result) return;
  currentDir = result.dir;
  sidebarHead.textContent = result.dir.split('/').pop() || result.dir;
  sidebarHead.title = result.dir;
  renderFileList(result.files, result.selected || null);
  if (result.selected) openFile(result.selected);
  else if (result.files.length === 0 && !result.selected) status('No .md files in that folder.', '');
  refreshRecents();
}

// Build a standalone HTML document (inline CSS) for Save HTML.
function standaloneHtml(title) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" />
<title>${title.replace(/[<>&]/g, '')}</title>
<style>${previewCss}</style></head>
<body><article class="markdown-body">${preview.innerHTML}</article></body></html>`;
}

// --- Toolbar wiring --------------------------------------------------------

$('btnOpenFolder').addEventListener('click', async () => {
  openFolderResult(await window.api.openFolder());
});
$('btnOpenFile').addEventListener('click', async () => {
  openFolderResult(await window.api.openFile());
});

// --- Toolbar dropdowns (Open, Export) --------------------------------------

function closeAllMenus() {
  document.querySelectorAll('.dropdown .menu').forEach((m) => { m.hidden = true; });
  document.querySelectorAll('.dropdown > button').forEach((b) => b.classList.remove('active'));
  const emoji = document.getElementById('emojiPanel');
  if (emoji) emoji.hidden = true; // not inside a .dropdown wrapper
}

function setupDropdown(btnId, menuId) {
  const btn = $(btnId);
  const menu = $(menuId);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const wasClosed = menu.hidden;
    closeAllMenus();
    if (wasClosed) { menu.hidden = false; btn.classList.add('active'); }
  });
  // Choosing an item closes the menu (the item's own handler still runs).
  menu.querySelectorAll('.menu-item').forEach((el) => el.addEventListener('click', closeAllMenus));
}

setupDropdown('btnFile', 'openMenu');
setupDropdown('btnExport', 'exportMenu');
setupDropdown('btnConn', 'connMenu');
setupDropdown('btnBanner', 'bannerMenu');

// Banner (featured image) override: pick a local image, or clear back to the
// front-matter default. The upload happens at publish time in main.
$('btnPickBanner').addEventListener('click', async () => {
  const picked = await window.api.pickImage();
  if (picked) { doc.banner = picked; updateBannerMenu(); status(`Banner set: ${picked.name}`, 'ok'); }
});
$('btnClearBanner').addEventListener('click', () => {
  doc.banner = null;
  updateBannerMenu();
});

// --- Recent files/folders --------------------------------------------------

async function refreshRecents() {
  const items = await window.api.listRecents();
  const box = $('recentList');
  box.innerHTML = '';
  items.forEach((r) => {
    const b = document.createElement('button');
    b.className = 'menu-item recent-item';
    b.title = r.path;
    b.innerHTML = `<span class="ic">${r.type === 'folder' ? '📁' : '📄'}</span>` +
      `<span class="rname">${escapeHtml(r.name)}</span>`;
    b.addEventListener('click', async () => {
      closeAllMenus();
      try {
        openFolderResult(await window.api.openPath(r.type, r.path));
      } catch (e) {
        status(e.message, 'error');
        refreshRecents(); // prune the entry that just failed
      }
    });
    box.appendChild(b);
  });
}

$('btnClearRecents').addEventListener('click', async () => {
  await window.api.clearRecents();
  refreshRecents();
});

document.addEventListener('click', closeAllMenus);           // click outside closes
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAllMenus(); });

$('btnCopyRich').addEventListener('click', async () => {
  await window.api.copyRich(preview.innerHTML, preview.innerText);
  status('Copied rich text — paste into Word, Docs, or LinkedIn.', 'ok');
});
$('btnCopyHtml').addEventListener('click', async () => {
  await window.api.copyHtml(preview.innerHTML);
  status('Copied HTML source.', 'ok');
});
$('btnSaveHtml').addEventListener('click', async () => {
  const title = document.title;
  const name = (doc.path ? doc.path.split('/').pop().replace(/\.(md|markdown)$/i, '') : 'document') + '.html';
  const saved = await window.api.saveHtml(standaloneHtml(title), name);
  if (saved) status(`Saved ${saved}`, 'ok');
});

$('btnPublish').addEventListener('click', async () => {
  if (!doc.path) return;
  syncDocFromView();  // reflect unsaved Visual/Source edits in the title
  $('btnPublish').disabled = true;
  status('Publishing draft to WordPress…');
  try {
    const title = deriveTitle(doc.text, doc.path);
    const fileDir = doc.path ? doc.path.slice(0, doc.path.lastIndexOf('/')) : null;
    const { editUrl, bannerUploaded, inlineUploaded, inlineSkipped } = await window.api.publishWp({
      title,
      html: preview.innerHTML,
      markdown: doc.text,
      fileDir,
      imagePath: doc.banner ? doc.banner.path : null,
    });
    const bits = ['Draft created'];
    if (bannerUploaded) bits.push('banner set');
    if (inlineUploaded) bits.push(`${inlineUploaded} image${inlineUploaded === 1 ? '' : 's'} uploaded`);
    let msg = bits.join(' — ') + '.';
    if (inlineSkipped) msg += ` ${inlineSkipped} local image${inlineSkipped === 1 ? '' : 's'} skipped (missing or unsupported).`;
    status(msg, inlineSkipped ? 'warn' : 'ok');
    if (editUrl) {
      const el = $('status');
      const a = document.createElement('a');
      a.href = '#'; a.textContent = '  Open draft →';
      a.style.color = '#4f8cff';
      a.addEventListener('click', (ev) => { ev.preventDefault(); window.api.openExternal(editUrl); });
      el.appendChild(a);
    }
  } catch (e) {
    status(`Publish failed: ${e.message}`, 'error');
  } finally {
    $('btnPublish').disabled = false;
  }
});

// --- Connections (multi-site profiles) -------------------------------------

const overlay = $('settingsOverlay');
let connState = { profiles: [], activeId: null };
let selectedConnId = null; // profile being edited in the manager; null = new

function escapeHtml(s) {
  return (s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function activeProfile() {
  return connState.profiles.find((p) => p.id === connState.activeId) || null;
}

async function refreshConnections() {
  connState = await window.api.listProfiles();
  renderConnChip();
  if (!overlay.classList.contains('hidden')) renderConnManagerList();
}

// The always-visible toolbar chip + quick-switch menu.
function renderConnChip() {
  const active = activeProfile();
  $('connName').textContent = active ? active.name : 'No connection';
  $('connDot').className = 'dot' + (active ? (active.hasPassword ? ' connected' : ' nocreds') : '');
  $('btnConn').title = active ? `${active.name} — ${active.site}` : 'No WordPress connection';

  const list = $('connList');
  list.innerHTML = '';
  connState.profiles.forEach((p) => {
    const b = document.createElement('button');
    b.className = 'menu-item conn-item';
    b.innerHTML = `<span class="check">${p.id === connState.activeId ? '✓' : ''}</span><span>${escapeHtml(p.name)}</span>`;
    b.addEventListener('click', async () => {
      await window.api.setActiveProfile(p.id);
      closeAllMenus();
      await refreshConnections();
      status(`Switched to ${p.name}.`, 'ok');
    });
    list.appendChild(b);
  });
}

// The manager modal: list + edit form.
function renderConnManagerList() {
  const ul = $('connManagerList');
  ul.innerHTML = '';
  connState.profiles.forEach((p) => {
    const li = document.createElement('li');
    if (p.id === selectedConnId) li.classList.add('selected');
    const activeMark = p.id === connState.activeId ? ' • active' : '';
    li.innerHTML = `<span>${escapeHtml(p.name)}${activeMark}<span class="sub">${escapeHtml(p.site || 'no URL')}</span></span>`;
    li.addEventListener('click', () => selectConn(p.id));
    ul.appendChild(li);
  });
}

function fillForm({ name = '', site = '', user = '', hasPassword = false } = {}) {
  $('setName').value = name;
  $('setSite').value = site;
  $('setUser').value = user;
  $('setPass').value = '';
  $('passHint').textContent = hasPassword
    ? 'A password is saved. Leave blank to keep it, or type a new one to replace.'
    : 'No password saved yet.';
  $('testResult').textContent = ''; $('testResult').className = '';
}

function selectConn(id) {
  selectedConnId = id;
  fillForm(connState.profiles.find((x) => x.id === id) || {});
  $('btnDeleteConn').disabled = false;
  renderConnManagerList();
}

function newConn() {
  selectedConnId = null;
  fillForm();
  $('btnDeleteConn').disabled = true;
  renderConnManagerList();
}

async function openSettings() {
  await refreshConnections();
  if (connState.profiles.length) selectConn(connState.activeId || connState.profiles[0].id);
  else newConn();
  overlay.classList.remove('hidden');
}

async function saveConn() {
  const res = await window.api.saveProfile({
    id: selectedConnId || undefined,
    name: $('setName').value,
    site: $('setSite').value,
    user: $('setUser').value,
    appPassword: $('setPass').value,
  });
  selectedConnId = res.savedId;
  await refreshConnections();
  selectConn(selectedConnId);
  return res.savedId;
}

$('btnManageConns').addEventListener('click', openSettings);
$('btnAddConn').addEventListener('click', newConn);
$('btnCloseSettings').addEventListener('click', () => overlay.classList.add('hidden'));

$('btnSaveConn').addEventListener('click', async () => {
  await saveConn();
  status('Connection saved.', 'ok');
});

$('btnDeleteConn').addEventListener('click', async () => {
  if (!selectedConnId) return;
  const p = connState.profiles.find((x) => x.id === selectedConnId);
  if (!confirm(`Delete connection "${p ? p.name : ''}"?`)) return;
  await window.api.deleteProfile(selectedConnId);
  await refreshConnections();
  if (connState.profiles.length) selectConn(connState.profiles[0].id); else newConn();
  status('Connection deleted.', 'ok');
});

$('btnTest').addEventListener('click', async () => {
  const id = await saveConn(); // persist current form values, then test them
  const res = $('testResult');
  res.textContent = 'Testing…'; res.className = '';
  try {
    const me = await window.api.testWp(id);
    res.textContent = `Connected as ${me.name}`; res.className = 'ok';
  } catch (e) {
    res.textContent = e.message; res.className = 'error';
  }
});

// --- Editing: mode buttons, type-to-render, visual edits, save -------------

let renderTimer = null;

// Source mode: textarea edits drive doc.text + debounced preview.
editor.addEventListener('input', () => {
  doc.text = editor.value;
  if (!doc.dirty) setDirty(true);
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderPreview, 120);
});

// Visual mode: mark dirty on edit. Conversion to Markdown happens on save /
// mode-switch (converting on every keystroke would fight the caret).
preview.addEventListener('input', () => {
  if (mode === 'visual' && !doc.dirty) setDirty(true);
});

$('modePreview').addEventListener('click', () => setMode('preview'));
$('modeSource').addEventListener('click', () => setMode('source'));
$('modeVisual').addEventListener('click', () => setMode('visual'));

// --- Visual-mode formatting toolbar ----------------------------------------

const EMOJIS = ['🧠','⚡','🤖','🔥','✅','❌','⭐','💡','🚀','🎯','📈','📉','🔒','🔑','🛠️','🧩',
  '📝','📌','🔗','💬','👍','👎','🙌','👀','🎉','✨','⚠️','❓','❗','💯','🤔','😅',
  '😂','😍','🙏','💪','👋','🧵','📚','🗂️','🖥️','💻','📱','☁️','🔍','⏱️','💰','🎨'];

(function buildEmojiPanel() {
  const panel = $('emojiPanel');
  EMOJIS.forEach((e) => {
    const b = document.createElement('button');
    b.className = 'emoji'; b.textContent = e; b.title = e;
    panel.appendChild(b);
  });
})();

function afterFormat() {
  preview.focus();
  if (mode === 'visual' && !doc.dirty) setDirty(true);
}
function toggleEmojiPanel() {
  const p = $('emojiPanel');
  const willOpen = p.hidden;
  closeAllMenus();          // close any other open menus first
  p.hidden = !willOpen;
}

// One mousedown handler for the whole bar. mousedown + preventDefault keeps the
// caret/selection inside the contenteditable preview (a plain click would blur
// it and collapse the selection before the command runs).
$('visualBar').addEventListener('mousedown', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  e.preventDefault();

  if (btn.id === 'btnEmoji') { toggleEmojiPanel(); return; }
  if (btn.classList.contains('emoji')) {
    document.execCommand('insertText', false, btn.textContent);
    afterFormat();
    return;
  }
  if (btn.id === 'fmtLink') {
    const url = prompt('Link URL:');
    if (url) document.execCommand('createLink', false, url);
    afterFormat();
    return;
  }
  if (btn.dataset.cmd) {
    document.execCommand(btn.dataset.cmd, false, btn.dataset.val || null);
    afterFormat();
  }
});
// Keep bar clicks from reaching the document-level "close all menus" handler.
$('visualBar').addEventListener('click', (e) => e.stopPropagation());

// ⌘S saves (Save As for new files); ⌘N starts a new file.
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey)) return;
  if (e.key === 's') { e.preventDefault(); saveFile(); }
  else if (e.key === 'n') { e.preventDefault(); newFile(); }
});

$('btnSave').addEventListener('click', saveFile);
$('btnNewFile').addEventListener('click', newFile);
$('btnSaveAs').addEventListener('click', saveFileAs);

async function saveFile() {
  if (!doc.path) return saveFileAs(); // untitled/new document → prompt for a name
  if (!doc.dirty) return;
  try {
    syncDocFromView();  // in Visual mode this converts the edited HTML back to Markdown
    // After writing, doc.text mirrors disk, so the watcher's own change event
    // is a no-op (see the file-changed handler below).
    await window.api.writeFile(doc.path, doc.text);
    editor.value = doc.text;  // keep the source view in sync with the saved MD
    setDirty(false);
    status('Saved.', 'ok');
  } catch (e) {
    status(`Save failed: ${e.message}`, 'error');
  }
}

// Suggest a filename from the document's title (first heading), else "untitled".
function suggestedName() {
  const t = deriveTitle(doc.text, 'untitled') || 'untitled';
  const slug = t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return (slug || 'untitled') + '.md';
}

async function saveFileAs() {
  syncDocFromView();
  const res = await window.api.saveAs(doc.text, suggestedName(), currentDir);
  if (!res) return; // canceled
  doc.path = res.path;
  currentDir = res.dir;
  editor.value = doc.text;
  setDirty(false);
  // Point the sidebar at the containing folder and select the new file.
  sidebarHead.textContent = res.dir.split('/').pop() || res.dir;
  sidebarHead.title = res.dir;
  renderFileList(res.files, res.path);
  window.api.watch(res.path);
  refreshRecents();
  status(`Saved ${res.path}`, 'ok');
}

// Start a blank document. Forced into Source mode WITHOUT syncing the old view
// (which would clobber the new empty text via turndown).
function newFile() {
  if (doc.dirty && !confirm('You have unsaved changes. Discard them and start a new file?')) return;
  doc.path = null;
  doc.text = '';
  doc.banner = null;
  editor.value = '';
  mode = 'source';
  body.classList.remove('mode-preview', 'mode-visual');
  body.classList.add('mode-source');
  ['modePreview', 'modeSource', 'modeVisual'].forEach((id) => $(id).classList.toggle('active', id === 'modeSource'));
  preview.removeAttribute('contenteditable');
  renderPreview();
  setExportEnabled(true);
  [...fileList.children].forEach((li) => li.classList.remove('active'));
  document.title = 'Untitled';
  setDirty(false);
  editor.focus();
  status('New file — type, then Save (⌘S) to name it.', '');
}

// --- Live refresh (dirty-aware) --------------------------------------------

window.api.onFileChanged(async (changedPath) => {
  if (changedPath !== doc.path) return;
  let disk;
  try { disk = await window.api.readFile(doc.path); } catch { return; }
  if (disk === doc.text) return; // no real change (incl. our own save)
  if (doc.dirty) {
    status('File changed on disk — you have unsaved edits.', 'error');
    const el = $('status');
    const a = document.createElement('a');
    a.href = '#'; a.textContent = '  Reload & discard →'; a.style.color = '#4f8cff';
    a.addEventListener('click', (ev) => { ev.preventDefault(); loadContent(doc.path, disk); status('Reloaded from disk.', 'ok'); });
    el.appendChild(a);
  } else {
    loadContent(doc.path, disk); // external edit, nothing to lose — refresh
  }
});

// Keep document.title in sync so Save HTML / tab reflect the current post.
const observer = new MutationObserver(() => {
  const h1 = preview.querySelector('h1');
  if (h1) document.title = h1.textContent.trim();
});
observer.observe(preview, { childList: true, subtree: true });

loadPreviewCss();
refreshConnections(); // populate the toolbar connection chip on launch
refreshRecents();     // populate the Recent submenu on launch
