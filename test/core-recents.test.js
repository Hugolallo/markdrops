const { test } = require('node:test');
const assert = require('node:assert/strict');
const recents = require('../src/main/core/recents');

test('withEntry adds to the front and derives name from basename', () => {
  const out = recents.withEntry([], { type: 'file', path: '/a/b/post.md' });
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], { type: 'file', path: '/a/b/post.md', name: 'post.md' });
});

test('withEntry de-duplicates by path, moving the existing entry to the top', () => {
  let out = recents.withEntry([], { type: 'file', path: '/x/1.md' });
  out = recents.withEntry(out, { type: 'folder', path: '/x/f' });
  out = recents.withEntry(out, { type: 'file', path: '/x/1.md' });
  assert.equal(out.length, 2);
  assert.equal(out[0].path, '/x/1.md');
});

test('withEntry caps the list at max', () => {
  let out = [];
  for (let i = 0; i < 15; i++) out = recents.withEntry(out, { type: 'file', path: `/p/${i}.md` }, 10);
  assert.equal(out.length, 10);
  assert.equal(out[0].path, '/p/14.md'); // most recent first
});

test('withEntry does not mutate the input array', () => {
  const input = [{ type: 'file', path: '/keep.md', name: 'keep.md' }];
  const out = recents.withEntry(input, { type: 'file', path: '/new.md' });
  assert.equal(input.length, 1);
  assert.notEqual(out, input);
});
