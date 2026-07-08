// WordPress REST client for self-hosted (WordPress.org) sites using Application
// Passwords over HTTP Basic Auth. Uses Node's built-in fetch. Pure helpers
// (URL/auth/error mapping) live in ./core/wp-url.
const { normalizeSite, authHeader, messageForStatus, adminEditUrl } = require('./core/wp-url');
const { summarizeSchema, summarizeType, summarizeTaxonomies } = require('./core/wp-schema');
const { safeFilename } = require('./core/media');

// Map an unhappy Response to a thrown Error with a human message.
async function fail(res) {
  let detail = '';
  try {
    const body = await res.json();
    detail = body && body.message ? body.message : '';
  } catch { /* non-JSON body */ }
  throw new Error(messageForStatus(res.status, detail));
}

async function withTimeout(run, ms = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await run(ctl.signal);
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('WordPress request timed out. Check the URL and your connection.');
    throw e;
  } finally {
    clearTimeout(t);
  }
}

// GET /wp/v2/users/me — confirms creds work. Returns the WP user's name.
async function testConnection({ site, user, appPassword }) {
  const origin = normalizeSite(site);
  if (!user || !appPassword) throw new Error('Enter both a username and an application password.');
  const res = await withTimeout((signal) =>
    fetch(`${origin}/wp-json/wp/v2/users/me?context=edit`, {
      headers: { Authorization: authHeader(user, appPassword) },
      signal,
    })
  );
  if (!res.ok) await fail(res);
  const me = await res.json();
  return { name: me.name || me.slug || user, id: me.id };
}

// POST /wp/v2/media — upload a file to the Media Library. `buffer` is the raw
// bytes; `mime`/`filename` become the Content-Type and Content-Disposition.
// Returns the new media's id and public source URL. Used for the featured
// image (banner) and, later, inline images.
async function uploadMedia({ site, user, appPassword }, { buffer, filename, mime }) {
  const origin = normalizeSite(site);
  if (!user || !appPassword) throw new Error('WordPress credentials are not set. Open Settings first.');
  if (!buffer || !buffer.length) throw new Error('The image file is empty or unreadable.');
  if (!mime) throw new Error('Unsupported image type. Use PNG, JPEG, GIF, WebP, SVG, or AVIF.');
  const name = safeFilename(filename);
  const res = await withTimeout((signal) =>
    fetch(`${origin}/wp-json/wp/v2/media`, {
      method: 'POST',
      headers: {
        Authorization: authHeader(user, appPassword),
        'Content-Type': mime,
        'Content-Disposition': `attachment; filename="${name}"`,
      },
      body: buffer,
      signal,
    })
  , 30000); // media uploads can be larger/slower than a JSON post
  if (!res.ok) await fail(res);
  const media = await res.json();
  return { id: media.id, sourceUrl: media.source_url };
}

// POST /wp/v2/posts with status:"draft". Optionally sets the featured image
// (banner) via `featuredMedia` (a media id from uploadMedia). Returns the
// draft's edit URL.
async function publishDraft({ site, user, appPassword }, { title, html, featuredMedia }) {
  const origin = normalizeSite(site);
  if (!user || !appPassword) throw new Error('WordPress credentials are not set. Open Settings first.');
  const payload = { title: title || 'Untitled', content: html, status: 'draft' };
  if (featuredMedia) payload.featured_media = featuredMedia;
  const res = await withTimeout((signal) =>
    fetch(`${origin}/wp-json/wp/v2/posts`, {
      method: 'POST',
      headers: {
        Authorization: authHeader(user, appPassword),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal,
    })
  );
  if (!res.ok) await fail(res);
  const post = await res.json();
  return { id: post.id, editUrl: adminEditUrl(origin, post.id, post.link), featuredMedia: post.featured_media };
}

// Read-only introspection: ask the site what a post actually is, so we can
// build the publish/metadata UI against ground truth rather than assumptions.
// OPTIONS /posts → the writable field schema; GET /types/post → supported
// features; GET /taxonomies → available taxonomies. Also confirms whether the
// user can upload media (the capability the banner/featured-image work needs).
async function inspectConnection({ site, user, appPassword }) {
  const origin = normalizeSite(site);
  if (!user || !appPassword) throw new Error('WordPress credentials are not set. Open Settings first.');
  const headers = { Authorization: authHeader(user, appPassword) };

  async function getJson(pathAndQuery, method = 'GET') {
    const res = await withTimeout((signal) =>
      fetch(`${origin}${pathAndQuery}`, { method, headers, signal })
    );
    if (!res.ok) await fail(res);
    return res.json();
  }

  const [optionsBody, typeBody, taxBody, me] = await Promise.all([
    getJson('/wp-json/wp/v2/posts', 'OPTIONS'),
    getJson('/wp-json/wp/v2/types/post?context=edit'),
    getJson('/wp-json/wp/v2/taxonomies?context=edit'),
    getJson('/wp-json/wp/v2/users/me?context=edit'),
  ]);

  const caps = (me && me.capabilities) || {};
  return {
    site: origin,
    user: me.name || me.slug || user,
    schema: summarizeSchema(optionsBody),
    type: summarizeType(typeBody),
    taxonomies: summarizeTaxonomies(taxBody),
    media: { canUpload: !!caps.upload_files },
  };
}

module.exports = { testConnection, publishDraft, uploadMedia, inspectConnection, normalizeSite };
