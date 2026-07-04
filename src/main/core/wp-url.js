// Pure helpers for the WordPress REST client: URL normalization, Basic-Auth
// header, HTTP-status → message mapping, and the admin edit URL. No network —
// unit-testable in isolation. The network calls live in ../wordpress.js.

// Normalize a user-entered site URL to an https origin with no trailing slash.
// Throws a friendly error if it isn't https (WP hides app passwords on http).
function normalizeSite(site) {
  let s = (site || '').trim().replace(/\/+$/, '');
  if (!s) throw new Error('No WordPress site URL set. Add it in Settings.');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  if (!/^https:\/\//i.test(s)) {
    throw new Error('WordPress site must use HTTPS — application passwords are disabled on http.');
  }
  return s;
}

function authHeader(user, appPassword) {
  return `Basic ${Buffer.from(`${user}:${appPassword}`).toString('base64')}`;
}

// Human message for an unhappy HTTP status. `detail` is the WP error message.
function messageForStatus(status, detail = '') {
  const d = detail ? ` — ${detail}` : '';
  if (status === 401) return `Login failed (401): check username & application password${d}`;
  if (status === 403) return `Forbidden (403): this user can't do that${d}`;
  if (status === 404) return `Not found (404): is the REST API enabled at this URL?${d}`;
  return `WordPress error ${status}${d}`;
}

// Prefer the admin edit screen; fall back to the post link, then the origin.
function adminEditUrl(origin, id, link) {
  return id ? `${origin}/wp-admin/post.php?post=${id}&action=edit` : (link || origin);
}

module.exports = { normalizeSite, authHeader, messageForStatus, adminEditUrl };
