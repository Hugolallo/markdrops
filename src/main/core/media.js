// Pure helpers for the image-upload path: map a filename to an image MIME type
// and sanitize the name WordPress will store. No I/O. The upload itself lives
// in ../wordpress.js and the file read in ../index.js.

const IMAGE_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
};

// MIME for an image filename, or null if the extension isn't a known image.
function mimeForImage(filename) {
  const ext = String(filename || '').split('.').pop().toLowerCase();
  return IMAGE_MIME[ext] || null;
}

// A safe basename for the Content-Disposition header: strip any directory,
// keep it ASCII-ish, and fall back to a default. Prevents header injection
// via odd filenames.
function safeFilename(p) {
  const base = String(p || '').split(/[\\/]/).pop().trim();
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned || 'image';
}

module.exports = { IMAGE_MIME, mimeForImage, safeFilename };
