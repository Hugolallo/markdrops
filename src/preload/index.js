// The entire trust boundary. The renderer can only reach main-process
// capabilities through this allowlisted API — no Node, no fs, no network.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openFolder: () => ipcRenderer.invoke('dialog:openFolder'),
  openFile: () => ipcRenderer.invoke('dialog:openFile'),
  openPath: (type, p) => ipcRenderer.invoke('open:path', { type, path: p }),
  listRecents: () => ipcRenderer.invoke('recents:list'),
  clearRecents: () => ipcRenderer.invoke('recents:clear'),
  readFile: (p) => ipcRenderer.invoke('file:read', p),
  writeFile: (filePath, content) => ipcRenderer.invoke('file:write', { filePath, content }),
  saveAs: (content, suggestedName, dir) => ipcRenderer.invoke('file:saveAs', { content, suggestedName, dir }),
  watch: (p) => ipcRenderer.invoke('watch:start', p),

  copyRich: (html, text) => ipcRenderer.invoke('clip:copyRich', { html, text }),
  copyHtml: (html) => ipcRenderer.invoke('clip:copyHtml', html),
  saveHtml: (fullHtml, suggestedName) => ipcRenderer.invoke('file:saveHtml', { fullHtml, suggestedName }),

  listProfiles: () => ipcRenderer.invoke('wp:listProfiles'),
  saveProfile: (p) => ipcRenderer.invoke('wp:saveProfile', p),
  deleteProfile: (id) => ipcRenderer.invoke('wp:deleteProfile', id),
  setActiveProfile: (id) => ipcRenderer.invoke('wp:setActive', id),
  testWp: (id) => ipcRenderer.invoke('wp:test', id),
  inspectWp: () => ipcRenderer.invoke('wp:inspect'),
  publishWp: (payload) => ipcRenderer.invoke('wp:publish', payload),
  pickImage: () => ipcRenderer.invoke('dialog:pickImage'),

  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),

  onFileChanged: (cb) => ipcRenderer.on('file:changed', (_e, p) => cb(p)),
});
