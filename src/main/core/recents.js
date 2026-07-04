// Pure logic for the recent-items list. No Electron, no filesystem — the
// adapter (../recents.js) supplies persistence and path existence checks.
const path = require('path');

const MAX = 10;

// Return a new list with the entry moved/added to the front, de-duplicated by
// path and capped at `max`. Does not mutate the input.
function withEntry(list, { type, path: p }, max = MAX) {
  const next = list.filter((r) => r.path !== p);
  next.unshift({ type, path: p, name: path.basename(p) });
  return next.slice(0, max);
}

module.exports = { withEntry, MAX };
