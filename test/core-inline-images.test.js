const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {
  collectImageSrcs,
  isLocalRef,
  localImageSrcs,
  resolveLocalImage,
  rewriteImageSrcs,
} = require('../src/main/core/inline-images');

test('collectImageSrcs: unique, in order, single & double quotes', () => {
  const html = `<img src="a.png"><p>x</p><img src='b.png' alt="y"><img src="a.png">`;
  assert.deepEqual(collectImageSrcs(html), ['a.png', 'b.png']);
});

test('isLocalRef: remote/data/scheme are not local; relative/abs/file are', () => {
  assert.equal(isLocalRef('https://x.com/a.png'), false);
  assert.equal(isLocalRef('//cdn.com/a.png'), false);
  assert.equal(isLocalRef('data:image/png;base64,AAAA'), false);
  assert.equal(isLocalRef('mailto:a@b.com'), false);
  assert.equal(isLocalRef('./img/a.png'), true);
  assert.equal(isLocalRef('img/a.png'), true);
  assert.equal(isLocalRef('/abs/a.png'), true);
  assert.equal(isLocalRef('file:///abs/a.png'), true);
});

test('localImageSrcs: filters an HTML doc down to local images', () => {
  const html = `<img src="https://cdn/x.png"><img src="./local.png"><img src="data:foo">`;
  assert.deepEqual(localImageSrcs(html), ['./local.png']);
});

test('resolveLocalImage: relative resolves against fileDir', () => {
  assert.equal(resolveLocalImage('./img/a.png', '/posts/2026'), path.resolve('/posts/2026', './img/a.png'));
  assert.equal(resolveLocalImage('a.png', '/posts'), path.resolve('/posts', 'a.png'));
});

test('resolveLocalImage: absolute, file://, encoding, and query/hash', () => {
  assert.equal(resolveLocalImage('/abs/a.png', '/posts'), '/abs/a.png');
  assert.equal(resolveLocalImage('file:///abs/a.png', '/posts'), '/abs/a.png');
  assert.equal(resolveLocalImage('./my%20pic.png', '/p'), path.resolve('/p', './my pic.png'));
  assert.equal(resolveLocalImage('./a.png?v=2#top', '/p'), path.resolve('/p', './a.png'));
});

test('resolveLocalImage: remote or no fileDir for relative → null', () => {
  assert.equal(resolveLocalImage('https://x/a.png', '/p'), null);
  assert.equal(resolveLocalImage('./a.png', null), null);
});

test('rewriteImageSrcs: replaces mapped srcs, leaves others', () => {
  const html = `<img src="./a.png" alt="A"><img src='./b.png'><img src="https://x/c.png">`;
  const out = rewriteImageSrcs(html, {
    './a.png': 'https://site/wp/a.png',
    './b.png': 'https://site/wp/b.png',
  });
  assert.ok(out.includes('src="https://site/wp/a.png"'));
  assert.ok(out.includes("src='https://site/wp/b.png'"));
  assert.ok(out.includes('alt="A"')); // other attrs untouched
  assert.ok(out.includes('src="https://x/c.png"')); // unmapped untouched
});

test('rewriteImageSrcs: a src reused twice is rewritten everywhere', () => {
  const html = `<img src="./a.png"><img src="./a.png">`;
  const out = rewriteImageSrcs(html, { './a.png': 'https://site/a.png' });
  assert.equal(out, `<img src="https://site/a.png"><img src="https://site/a.png">`);
});
