// Minimal YAML front-matter support. Markdrops only needs flat scalar keys
// (e.g. `featured_image: ./banner.png`, `title: My Post`) plus simple inline
// lists (`tags: [a, b]`), so this is a deliberately small parser rather than a
// YAML dependency — anything more exotic is left as a raw string. Pure and
// unit-tested; no I/O. The image path is resolved against the file's dir by
// the caller (main), not here.

const FENCE = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

// Strip surrounding quotes and trailing inline comments from a scalar value.
function scalar(raw) {
  let v = raw.trim();
  if (!v) return '';
  const quoted = /^(['"])([\s\S]*)\1$/.exec(v);
  if (quoted) return quoted[2];
  // Drop an unquoted trailing " # comment".
  const hash = v.indexOf(' #');
  if (hash !== -1) v = v.slice(0, hash).trim();
  return v;
}

// Parse a value that may be an inline list `[a, b]` or a plain scalar.
function value(raw) {
  const t = raw.trim();
  const list = /^\[(.*)\]$/.exec(t);
  if (list) {
    return list[1].split(',').map((s) => scalar(s)).filter((s) => s.length);
  }
  return scalar(t);
}

// { data, body, raw } — `data` is the parsed map (empty if no block), `body`
// is the document with the front-matter block removed, `raw` is the block text.
function parseFrontMatter(text) {
  const src = text || '';
  const m = FENCE.exec(src);
  if (!m) return { data: {}, body: src, raw: '' };

  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue; // blank or comment
    const kv = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(line);
    if (!kv) continue; // nested/complex lines are ignored, not fatal
    data[kv[1]] = value(kv[2]);
  }
  return { data, body: src.slice(m[0].length), raw: m[0] };
}

// Convenience: just the body with any front-matter removed (for rendering).
function stripFrontMatter(text) {
  return parseFrontMatter(text).body;
}

const path = require('path');

// Decide which LOCAL image to use as the featured image (banner). An explicit
// picked `imagePath` wins; otherwise the `featured_image`/`banner` front-matter
// value, resolved against the document's folder. Remote URLs and non-strings
// return null (nothing local to upload). Path only — the file read/upload is
// the caller's job.
function resolveFeaturedImage({ markdown, fileDir, imagePath }) {
  if (imagePath) return imagePath;
  const fm = parseFrontMatter(markdown || '').data;
  const ref = fm.featured_image || fm.banner;
  if (!ref || typeof ref !== 'string') return null;
  if (/^https?:\/\//i.test(ref)) return null; // remote URL — not a local upload
  if (path.isAbsolute(ref)) return ref;
  return fileDir ? path.resolve(fileDir, ref) : null;
}

module.exports = { parseFrontMatter, stripFrontMatter, resolveFeaturedImage };
