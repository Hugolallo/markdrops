const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  writableArgs,
  summarizeSchema,
  summarizeType,
  summarizeTaxonomies,
} = require('../src/main/core/wp-schema');

// A trimmed but realistic OPTIONS /wp/v2/posts body.
const OPTIONS = {
  endpoints: [
    { methods: ['GET'], args: { context: {} } },
    {
      methods: ['POST'],
      args: {
        title: { type: 'string', required: false },
        content: { type: 'string' },
        featured_media: { type: 'integer', description: 'The ID of the featured media.' },
        status: { type: 'string', enum: ['publish', 'draft', 'pending'] },
        categories: { type: 'array' },
      },
    },
  ],
  schema: {
    properties: {
      featured_media: { type: 'integer', description: 'schema-level desc' },
      excerpt: { type: 'object' }, // present in schema but NOT writable → excluded
    },
  },
};

test('writableArgs: picks the POST/PUT endpoint args', () => {
  const args = writableArgs(OPTIONS);
  assert.ok(args.featured_media);
  assert.ok(!args.context); // that was the GET endpoint's arg
});

test('summarizeSchema: fields are sorted and typed', () => {
  const { fields } = summarizeSchema(OPTIONS);
  assert.deepEqual(fields.map((f) => f.name), ['categories', 'content', 'featured_media', 'status', 'title']);
  const fm = fields.find((f) => f.name === 'featured_media');
  assert.equal(fm.type, 'integer');
  assert.equal(fm.description, 'The ID of the featured media.'); // arg desc wins over schema
  const st = fields.find((f) => f.name === 'status');
  assert.deepEqual(st.enum, ['publish', 'draft', 'pending']);
});

test('summarizeSchema: interesting = only fields the site actually accepts', () => {
  const { interesting } = summarizeSchema(OPTIONS);
  assert.ok(interesting.includes('featured_media'));
  assert.ok(interesting.includes('categories'));
  assert.ok(interesting.includes('status'));
  assert.ok(!interesting.includes('excerpt')); // schema-only, not writable
  assert.ok(!interesting.includes('tags')); // absent entirely
});

test('summarizeSchema: tolerates an empty/garbage body', () => {
  assert.deepEqual(summarizeSchema(null), { fields: [], interesting: [] });
  assert.deepEqual(summarizeSchema({}), { fields: [], interesting: [] });
});

test('summarizeType: extracts supported features', () => {
  const t = summarizeType({ name: 'Posts', slug: 'post', supports: { title: true, editor: true, thumbnail: false } });
  assert.equal(t.slug, 'post');
  assert.deepEqual(t.supports, ['title', 'editor']);
});

test('summarizeTaxonomies: flattens to name/slug/restBase', () => {
  const tax = summarizeTaxonomies({
    category: { name: 'Categories', slug: 'category', rest_base: 'categories' },
    post_tag: { name: 'Tags', slug: 'post_tag', rest_base: 'tags' },
  });
  assert.deepEqual(tax, [
    { name: 'Categories', slug: 'category', restBase: 'categories' },
    { name: 'Tags', slug: 'post_tag', restBase: 'tags' },
  ]);
});
