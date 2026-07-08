const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mimeForImage, safeFilename } = require('../src/main/core/media');

test('mimeForImage: known image extensions', () => {
  assert.equal(mimeForImage('banner.png'), 'image/png');
  assert.equal(mimeForImage('photo.JPG'), 'image/jpeg');
  assert.equal(mimeForImage('a.jpeg'), 'image/jpeg');
  assert.equal(mimeForImage('loop.gif'), 'image/gif');
  assert.equal(mimeForImage('shot.webp'), 'image/webp');
  assert.equal(mimeForImage('logo.svg'), 'image/svg+xml');
});

test('mimeForImage: non-images and junk → null', () => {
  assert.equal(mimeForImage('notes.md'), null);
  assert.equal(mimeForImage('archive.zip'), null);
  assert.equal(mimeForImage(''), null);
  assert.equal(mimeForImage(null), null);
});

test('safeFilename: strips directories and unsafe chars', () => {
  assert.equal(safeFilename('/Users/me/pics/my banner!.png'), 'my-banner-.png');
  assert.equal(safeFilename('C:\\images\\shot.jpg'), 'shot.jpg');
  assert.equal(safeFilename('clean.png'), 'clean.png');
});

test('safeFilename: empty/garbage falls back to a default', () => {
  assert.equal(safeFilename(''), 'image');
  assert.equal(safeFilename('///'), 'image');
  assert.equal(safeFilename('***'), 'image');
});
