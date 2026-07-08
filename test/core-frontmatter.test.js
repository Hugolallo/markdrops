const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { parseFrontMatter, stripFrontMatter, resolveFeaturedImage } = require('../src/main/core/frontmatter');

test('parseFrontMatter: extracts scalars and leaves the body', () => {
  const src = '---\ntitle: My Post\nfeatured_image: ./banner.png\n---\n# Heading\n\nBody.\n';
  const { data, body } = parseFrontMatter(src);
  assert.equal(data.title, 'My Post');
  assert.equal(data.featured_image, './banner.png');
  assert.equal(body, '# Heading\n\nBody.\n');
});

test('parseFrontMatter: quotes and inline lists', () => {
  const { data } = parseFrontMatter('---\ntitle: "Quoted: with colon"\ntags: [wordpress, markdown]\n---\nx');
  assert.equal(data.title, 'Quoted: with colon');
  assert.deepEqual(data.tags, ['wordpress', 'markdown']);
});

test('parseFrontMatter: ignores comments and nested lines without failing', () => {
  const { data } = parseFrontMatter('---\n# a comment\nslug: hello # trailing\nnested:\n  a: 1\n---\nbody');
  assert.equal(data.slug, 'hello');
  assert.equal(data.nested, ''); // "nested:" with empty value → empty scalar
  assert.ok(!('a' in data)); // the indented line is ignored, not fatal
});

test('parseFrontMatter: no block → empty data, body unchanged', () => {
  const src = '# Just a heading\n\nNo front matter.\n';
  const { data, body, raw } = parseFrontMatter(src);
  assert.deepEqual(data, {});
  assert.equal(body, src);
  assert.equal(raw, '');
});

test('parseFrontMatter: requires the block at the very start', () => {
  const src = '\n\n---\ntitle: x\n---\nbody'; // leading blank lines → not front matter
  assert.deepEqual(parseFrontMatter(src).data, {});
});

test('parseFrontMatter: tolerates CRLF and a BOM', () => {
  const { data, body } = parseFrontMatter('﻿---\r\nslug: post\r\n---\r\nBody\r\n');
  assert.equal(data.slug, 'post');
  assert.equal(body, 'Body\r\n');
});

test('stripFrontMatter: returns just the body', () => {
  assert.equal(stripFrontMatter('---\ntitle: x\n---\nHello'), 'Hello');
  assert.equal(stripFrontMatter('Hello'), 'Hello');
});

test('resolveFeaturedImage: picked path wins over front matter', () => {
  const md = '---\nfeatured_image: ./banner.png\n---\nx';
  assert.equal(
    resolveFeaturedImage({ markdown: md, fileDir: '/posts', imagePath: '/tmp/picked.jpg' }),
    '/tmp/picked.jpg'
  );
});

test('resolveFeaturedImage: relative front matter resolves against fileDir', () => {
  const md = '---\nfeatured_image: ./img/banner.png\n---\nx';
  assert.equal(
    resolveFeaturedImage({ markdown: md, fileDir: '/posts/2026' }),
    path.resolve('/posts/2026', './img/banner.png')
  );
});

test('resolveFeaturedImage: absolute front-matter path is kept as-is', () => {
  const md = '---\nbanner: /abs/hero.jpg\n---\nx';
  assert.equal(resolveFeaturedImage({ markdown: md, fileDir: '/posts' }), '/abs/hero.jpg');
});

test('resolveFeaturedImage: remote URLs and missing refs → null', () => {
  assert.equal(resolveFeaturedImage({ markdown: '---\nfeatured_image: https://x.com/a.png\n---\nx', fileDir: '/p' }), null);
  assert.equal(resolveFeaturedImage({ markdown: '# no front matter', fileDir: '/p' }), null);
  assert.equal(resolveFeaturedImage({ markdown: '---\nfeatured_image: ./a.png\n---\nx', fileDir: null }), null);
});
