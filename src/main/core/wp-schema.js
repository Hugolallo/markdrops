// Pure helpers for making sense of what a WordPress site exposes about its
// posts. No network — these parse the bodies returned by an OPTIONS /posts
// request (and friends) into a readable shape. The fetches live in
// ../wordpress.js. Unit-tested in isolation.

// Fields we specifically care about for Markdrops' publish/metadata plans.
// Presence in the site's writable args is what tells us the feature is usable.
const FIELDS_OF_INTEREST = [
  'featured_media', // the banner / featured image
  'excerpt',
  'slug',
  'categories',
  'tags',
  'meta',
  'format',
  'sticky',
  'status',
  'date',
  'author',
  'comment_status',
];

// From an OPTIONS response, pick the args of the write endpoint (POST/PUT).
// These are the fields the site will actually accept when creating a post.
function writableArgs(optionsBody) {
  const endpoints = (optionsBody && optionsBody.endpoints) || [];
  const writer = endpoints.find(
    (e) => Array.isArray(e.methods) && (e.methods.includes('POST') || e.methods.includes('PUT'))
  );
  return (writer && writer.args) || {};
}

// Summarize an OPTIONS /posts body into { fields, interesting } where each
// field is { name, type, description, required, enum }. `interesting` is the
// subset from FIELDS_OF_INTEREST that this site actually accepts.
function summarizeSchema(optionsBody) {
  const args = writableArgs(optionsBody);
  const props = (optionsBody && optionsBody.schema && optionsBody.schema.properties) || {};

  const fields = Object.keys(args)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => {
      const arg = args[name] || {};
      const prop = props[name] || {};
      return {
        name,
        type: arg.type || prop.type || 'unknown',
        description: arg.description || prop.description || '',
        required: !!arg.required,
        enum: arg.enum || prop.enum || undefined,
      };
    });

  const available = new Set(fields.map((f) => f.name));
  const interesting = FIELDS_OF_INTEREST.filter((n) => available.has(n));

  return { fields, interesting };
}

// Pull the human-facing bits out of a GET /types/post body.
function summarizeType(typeBody) {
  const t = typeBody || {};
  return {
    name: t.name || 'post',
    slug: t.slug || 'post',
    supports: t.supports ? Object.keys(t.supports).filter((k) => t.supports[k]) : [],
    hierarchical: !!t.hierarchical,
  };
}

// Flatten GET /taxonomies into [{ name, slug, restBase }].
function summarizeTaxonomies(taxBody) {
  const t = taxBody || {};
  return Object.keys(t).map((key) => ({
    name: (t[key] && t[key].name) || key,
    slug: (t[key] && t[key].slug) || key,
    restBase: (t[key] && t[key].rest_base) || key,
  }));
}

module.exports = {
  FIELDS_OF_INTEREST,
  writableArgs,
  summarizeSchema,
  summarizeType,
  summarizeTaxonomies,
};
