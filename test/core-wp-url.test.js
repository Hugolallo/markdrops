const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeSite, authHeader, messageForStatus, adminEditUrl } = require('../src/main/core/wp-url');

test('normalizeSite: adds https, strips trailing slashes, keeps paths', () => {
  assert.equal(normalizeSite('blog.com'), 'https://blog.com');
  assert.equal(normalizeSite('https://blog.com/'), 'https://blog.com');
  assert.equal(normalizeSite('https://blog.com///'), 'https://blog.com');
  assert.equal(normalizeSite('  https://a.com/blog  '), 'https://a.com/blog');
});

test('normalizeSite: rejects http and empty', () => {
  assert.throws(() => normalizeSite('http://insecure.com'), /HTTPS/);
  assert.throws(() => normalizeSite(''), /No WordPress site URL/);
});

test('authHeader: base64 of user:password', () => {
  const expected = 'Basic ' + Buffer.from('user:pass').toString('base64');
  assert.equal(authHeader('user', 'pass'), expected);
});

test('messageForStatus: known codes and detail suffix', () => {
  assert.match(messageForStatus(401), /Login failed \(401\)/);
  assert.match(messageForStatus(403), /Forbidden \(403\)/);
  assert.match(messageForStatus(404), /Not found \(404\)/);
  assert.match(messageForStatus(500), /WordPress error 500/);
  assert.match(messageForStatus(401, 'bad password'), /— bad password$/);
  assert.doesNotMatch(messageForStatus(401, ''), /—/);
});

test('adminEditUrl: prefers admin edit, falls back to link then origin', () => {
  assert.equal(adminEditUrl('https://b.com', 12), 'https://b.com/wp-admin/post.php?post=12&action=edit');
  assert.equal(adminEditUrl('https://b.com', null, 'https://b.com/?p=12'), 'https://b.com/?p=12');
  assert.equal(adminEditUrl('https://b.com', null, null), 'https://b.com');
});
