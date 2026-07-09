// Pure helpers for the inline-image upload path. The publish payload is
// rendered HTML; these find the <img> sources that point at LOCAL files,
// resolve them to absolute paths (against the document's folder), and rewrite
// the HTML once the caller has uploaded each and knows its WordPress URL.
// No I/O — the file reads + uploads live in ../index.js / ../wordpress.js.
const path = require('path');

// <img ... src="..."> — captures the src value (double- or single-quoted).
const IMG_SRC = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

// Unique src values in document order (an image reused twice → one entry).
function collectImageSrcs(html) {
  const out = [];
  const seen = new Set();
  const re = new RegExp(IMG_SRC.source, 'gi');
  let m;
  while ((m = re.exec(html || ''))) {
    const src = m[1] != null ? m[1] : m[2];
    if (src && !seen.has(src)) { seen.add(src); out.push(src); }
  }
  return out;
}

// A local reference is one we could upload from disk: relative, an absolute
// filesystem path, or file://. Remote URLs, protocol-relative //, data:/blob:,
// and other schemes (mailto:, etc.) are left untouched.
function isLocalRef(src) {
  if (!src) return false;
  const s = src.trim();
  if (/^(https?:)?\/\//i.test(s)) return false; // remote or protocol-relative
  if (/^(data|blob):/i.test(s)) return false;    // inline / object URL
  if (/^file:/i.test(s)) return true;            // explicit local file
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return false; // some other scheme
  return true; // relative or absolute filesystem path
}

// Just the local srcs from the HTML.
function localImageSrcs(html) {
  return collectImageSrcs(html).filter(isLocalRef);
}

// Turn a local src into an absolute filesystem path (or null if it can't be
// resolved). Handles file:// prefixes, percent-encoding, and query/hash tails;
// relative paths resolve against `fileDir` (the document's folder).
function resolveLocalImage(src, fileDir) {
  if (!isLocalRef(src)) return null;
  let s = src.trim().replace(/^file:\/\//i, '');
  s = s.replace(/[?#].*$/, ''); // drop ?query / #fragment
  try { s = decodeURI(s); } catch { /* leave as-is if not valid encoding */ }
  if (!s) return null;
  if (path.isAbsolute(s)) return s;
  return fileDir ? path.resolve(fileDir, s) : null;
}

// Replace src values inside <img> tags per `map` (oldSrc → newUrl). Sources
// not present in the map are left unchanged.
function rewriteImageSrcs(html, map) {
  return String(html || '').replace(IMG_SRC, (full, dq, sq) => {
    const src = dq != null ? dq : sq;
    const next = map[src];
    if (!next) return full;
    return dq != null ? full.replace(`"${src}"`, `"${next}"`) : full.replace(`'${src}'`, `'${next}'`);
  });
}

module.exports = { collectImageSrcs, isLocalRef, localImageSrcs, resolveLocalImage, rewriteImageSrcs };
