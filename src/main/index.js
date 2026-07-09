const { app, BrowserWindow, ipcMain, dialog, clipboard, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const settings = require('./settings');
const recents = require('./recents');
const wp = require('./wordpress');
const { resolveFeaturedImage } = require('./core/frontmatter');
const { mimeForImage } = require('./core/media');
const { localImageSrcs, resolveLocalImage, rewriteImageSrcs } = require('./core/inline-images');

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'];

let mainWindow = null;
let currentWatcher = null; // fs.watch handle for the open file

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 720,
    minHeight: 480,
    title: 'Markdrops',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

// --- File dialogs & reading ------------------------------------------------

function listMarkdown(dir) {
  return fs.readdirSync(dir)
    .filter((n) => /\.(md|markdown)$/i.test(n))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ name, path: path.join(dir, name) }));
}

ipcMain.handle('dialog:openFolder', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  if (canceled || !filePaths[0]) return null;
  recents.add({ type: 'folder', path: filePaths[0] });
  return { dir: filePaths[0], files: listMarkdown(filePaths[0]) };
});

ipcMain.handle('dialog:openFile', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }],
  });
  if (canceled || !filePaths[0]) return null;
  const p = filePaths[0];
  recents.add({ type: 'file', path: p });
  return { dir: path.dirname(p), files: listMarkdown(path.dirname(p)), selected: p };
});

// Reopen a known path from the Recent list.
ipcMain.handle('open:path', async (_e, { type, path: p }) => {
  if (!fs.existsSync(p)) throw new Error('That location no longer exists.');
  if (type === 'folder') {
    recents.add({ type: 'folder', path: p });
    return { dir: p, files: listMarkdown(p) };
  }
  const dir = path.dirname(p);
  recents.add({ type: 'file', path: p });
  return { dir, files: listMarkdown(dir), selected: p };
});

ipcMain.handle('recents:list', async () => recents.list());
ipcMain.handle('recents:clear', async () => { recents.clear(); return []; });

// Save a new (or untitled) document: prompt for a location, write it, and
// return the new path plus the refreshed folder listing.
ipcMain.handle('file:saveAs', async (_e, { content, suggestedName, dir }) => {
  const opts = { filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }] };
  if (suggestedName) opts.defaultPath = dir ? path.join(dir, suggestedName) : suggestedName;
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, opts);
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, content, 'utf8');
  recents.add({ type: 'file', path: filePath });
  const d = path.dirname(filePath);
  return { path: filePath, dir: d, files: listMarkdown(d) };
});

ipcMain.handle('file:read', async (_e, filePath) => {
  return fs.readFileSync(filePath, 'utf8');
});

ipcMain.handle('file:write', async (_e, { filePath, content }) => {
  fs.writeFileSync(filePath, content, 'utf8');
  return true;
});

// Watch the currently open file; notify renderer when it changes on disk.
ipcMain.handle('watch:start', async (_e, filePath) => {
  if (currentWatcher) { currentWatcher.close(); currentWatcher = null; }
  if (!filePath) return;
  let debounce = null;
  try {
    currentWatcher = fs.watch(filePath, () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        if (mainWindow && fs.existsSync(filePath)) {
          mainWindow.webContents.send('file:changed', filePath);
        }
      }, 120);
    });
  } catch { /* file may be unwatchable; ignore */ }
});

// --- Clipboard & HTML export ----------------------------------------------

ipcMain.handle('clip:copyRich', async (_e, { html, text }) => {
  clipboard.write({ html, text: text || '' });
  return true;
});

ipcMain.handle('clip:copyHtml', async (_e, html) => {
  clipboard.writeText(html);
  return true;
});

ipcMain.handle('file:saveHtml', async (_e, { fullHtml, suggestedName }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    defaultPath: suggestedName || 'document.html',
    filters: [{ name: 'HTML', extensions: ['html'] }],
  });
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, fullHtml, 'utf8');
  return filePath;
});

// --- WordPress -------------------------------------------------------------

// Connection profiles (multi-site). The renderer never receives raw passwords.
ipcMain.handle('wp:listProfiles', async () => settings.listProfiles());
ipcMain.handle('wp:saveProfile', async (_e, profile) => settings.saveProfile(profile));
ipcMain.handle('wp:deleteProfile', async (_e, id) => settings.deleteProfile(id));
ipcMain.handle('wp:setActive', async (_e, id) => settings.setActive(id));

// Test a specific profile (by id) or the active one.
ipcMain.handle('wp:test', async (_e, id) => {
  const creds = id ? settings.getCreds(id) : settings.getActiveCreds();
  return wp.testConnection(creds);
});

// Read-only: introspect the active connection (what a post is, media cap).
ipcMain.handle('wp:inspect', async () => {
  const creds = settings.getActiveCreds();
  if (!creds.site) throw new Error('No active WordPress connection. Add or select one in Settings.');
  return wp.inspectConnection(creds);
});

// Pick a local image for the banner. Returns { path, name } or null.
ipcMain.handle('dialog:pickImage', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: IMAGE_EXTS }],
  });
  if (canceled || !filePaths[0]) return null;
  return { path: filePaths[0], name: path.basename(filePaths[0]) };
});

// Upload a local image and return its media id, or throw a clear error.
async function uploadFeaturedImage(creds, absPath) {
  if (!fs.existsSync(absPath)) throw new Error(`Banner image not found: ${absPath}`);
  const mime = mimeForImage(absPath);
  if (!mime) throw new Error('Banner must be an image (PNG, JPEG, GIF, WebP, SVG, or AVIF).');
  const buffer = fs.readFileSync(absPath);
  const { id } = await wp.uploadMedia(creds, { buffer, filename: path.basename(absPath), mime });
  return id;
}

// Upload every local <img> referenced in the HTML to the Media Library and
// rewrite its src to the returned WordPress URL. Same-src duplicates upload
// once. Images that can't be resolved, don't exist, or aren't a supported type
// are skipped (left pointing at their original src) and counted; a genuine
// upload error propagates and aborts the publish. Returns { html, uploaded,
// skipped }.
async function uploadInlineImages(creds, html, fileDir) {
  const srcs = localImageSrcs(html);
  if (!srcs.length) return { html, uploaded: 0, skipped: 0 };

  const map = {};
  let uploaded = 0;
  let skipped = 0;
  for (const src of srcs) {
    const abs = resolveLocalImage(src, fileDir);
    const mime = abs && mimeForImage(abs);
    if (!abs || !mime || !fs.existsSync(abs)) { skipped++; continue; }
    const { sourceUrl } = await wp.uploadMedia(creds, {
      buffer: fs.readFileSync(abs),
      filename: path.basename(abs),
      mime,
    });
    map[src] = sourceUrl;
    uploaded++;
  }
  return { html: rewriteImageSrcs(html, map), uploaded, skipped };
}

// Publish always uses the active connection. Local images are handled before
// the post is created: any inline <img> pointing at a local file is uploaded
// to the Media Library and its src rewritten to the live URL, and a resolved
// banner (picked path or front-matter) is uploaded and set as the featured
// image. A failed upload aborts before the post is created.
ipcMain.handle('wp:publish', async (_e, { title, html, markdown, fileDir, imagePath }) => {
  const creds = settings.getActiveCreds();
  if (!creds.site) throw new Error('No active WordPress connection. Add or select one in Settings.');

  const inline = await uploadInlineImages(creds, html, fileDir);

  let featuredMedia;
  const bannerPath = resolveFeaturedImage({ markdown, fileDir, imagePath });
  if (bannerPath) featuredMedia = await uploadFeaturedImage(creds, bannerPath);

  const result = await wp.publishDraft(creds, { title, html: inline.html, featuredMedia });
  return {
    ...result,
    bannerUploaded: !!featuredMedia,
    inlineUploaded: inline.uploaded,
    inlineSkipped: inline.skipped,
  };
});

ipcMain.handle('shell:openExternal', async (_e, url) => {
  await shell.openExternal(url);
});

// --- App lifecycle ---------------------------------------------------------

app.whenReady().then(() => {
  // Dock icon for the dev instance (packaged builds get it from the bundle).
  if (process.platform === 'darwin' && app.dock) {
    try {
      app.dock.setIcon(nativeImage.createFromPath(path.join(__dirname, '..', '..', 'assets', 'icon.png')));
    } catch { /* icon optional */ }
  }
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
