# Markdrops — Roadmap

Future features, ordered by how they depend on each other. Architect's notes
call out complexity, prerequisites, and the real decisions each one forces.

## 1. Front-matter mapping  ·  _foundational, build first_

Read YAML front matter at the top of the `.md` (title, tags, categories, slug,
featured image) and map it to WordPress fields — control post metadata without
leaving your editor.

- **Why first:** it's the plumbing everything else rides on. #2 (schedule date),
  #3 (stored post ID), and #4 (featured image) all live naturally in front
  matter.
- **How:** parse with a small lib (`gray-matter`) or a minimal YAML parse; send
  `tags`/`categories` as term IDs (resolve names → IDs via the WP API, creating
  missing ones if desired), `slug`, and `featured_media`.
- **Complexity:** low–medium. Term name→ID resolution is the fiddly part.

## 2. Draft vs. publish toggle (+ schedule)  ·  _small, once #1 exists_

Choose draft / publish-now / schedule-for-later at publish time.

- **How:** WP already supports it — `status: "draft" | "publish" | "future"`
  plus a `date` (ISO) for scheduled posts. A toolbar toggle + optional
  date-time picker.
- **Complexity:** low. Mostly UI. Keep **draft as the default** so the current
  no-accidental-live-posts safety holds.

## 3. Update existing posts (no duplicates)  ·  _needs #1_

Remember the post ID after first publish so re-pushing the same file **edits**
the live post instead of creating a duplicate.

- **How:** on create, write the returned `id` back into the file's front matter
  (e.g. `wp_id: 123`). On next publish, if `wp_id` is present, `POST
  /wp/v2/posts/{id}` (update) instead of creating.
- **Decision / caution:** this means the app **writes to the user's `.md`
  file**. Do it surgically (only touch the front-matter block), and reconcile
  with the live file-watcher so the auto-refresh doesn't fight the write.
- **Complexity:** medium.

## 4. Local image auto-upload  ·  _highest value, prioritize_

Detect image links pointing to local files, upload them to the WP media library
on publish, and rewrite the URLs in the post. The most common
paste-and-lose-your-images pain.

- **How:** scan rendered HTML / Markdown for `img` srcs that resolve to local
  paths → `POST /wp/v2/media` (multipart upload) → replace each local src with
  the returned media URL before sending `content`. Ties into #1's featured
  image (upload it too, set `featured_media`).
- **Complexity:** medium–high (multipart upload, path resolution relative to the
  `.md` file, dedupe already-uploaded images).

## 5. Multi-site profiles  ·  ✅ SHIPPED

Save several WordPress endpoints and pick the target from a toolbar dropdown at
publish time — credentials per profile kept separately in the Keychain.

- `settings.js` now stores `{ profiles: [{id,name,site,user,appPasswordEnc}],
  activeId }`, migrating the old single-connection format automatically. Each
  profile's app password is encrypted independently via `safeStorage`.
- A **connection chip** in the toolbar shows the active site (green dot =
  password saved, amber = none) with a quick-switch dropdown; a **Manage
  connections** modal adds/edits/deletes/tests profiles.
- `wp:test` targets any profile by id; `wp:publish` always uses the active one.
- Verified: legacy migration, add/switch/delete, blank-password-keeps-existing,
  and persistence across restart.

## Persistence: recent files & folders  ·  ✅ SHIPPED

`recents.js` tracks the last 10 opened files/folders (most-recent-first,
de-duplicated, pruned when a path no longer exists). Surfaced as a **Recent**
section in the Open dropdown for one-click reopen.
_Possible follow-up: auto-reopen the last folder on launch._

## 6. Editing — markup editor + editor on the completed piece  ·  _needs a decision_

Today Markdrops is a **read-only previewer**. Adding editing is a real shift, and
there are two very different things bundled in the request:

### 6a. Markdown (markup) editor — ✅ SHIPPED
A split view: edit the raw `.md` on the left, live preview on the right, save to
disk. Markdown stays the single source of truth. Implemented with a plain
textarea + the existing `markdown-it` render, an in-memory document model
(`doc = {path, text, dirty}`), ⌘S to save, and a dirty-aware file-watcher that
warns before an external change clobbers unsaved edits (with a "Reload &
discard" option). Publish/copy/save-HTML all derive from the live in-memory
source, so they reflect unsaved edits.

_Next: an editor upgrade to CodeMirror (syntax highlighting, line numbers) is
optional polish, not required._

### 6b. "Text editor on the completed piece" — _the hard fork_
Editing the **rendered/finished** piece (WYSIWYG) collides with keeping Markdown
as the source of truth. Three honest models — this is a decision, not a detail:

- **Model A — Markdown-only:** no WYSIWYG; 6a is the whole feature. Simplest,
  fully coherent. What most Markdown tools do.
- **Model B — WYSIWYG that writes back to Markdown:** edit visually, file stays
  `.md` via an HTML→Markdown conversion on save. Nice UX, but the round-trip is
  **lossy** (custom HTML, some formatting won't survive cleanly).
- **Model C — WYSIWYG on a final HTML artifact:** the "completed piece" becomes
  HTML that you publish directly; Markdown is just the drafting stage. Clean
  separation, but you now maintain two representations.

**Model B — WYSIWYG that writes back to Markdown — ✅ SHIPPED.**
Implemented as a third view mode (**Preview / Source / Visual**). Visual mode
makes the rendered article `contenteditable`; on Save (or mode-switch) the
edited HTML is converted back to Markdown via `turndown` (ATX headings, fenced
code, `-` bullets). Verified round-trip on real posts: headings, bold, ordered
lists, inline code, and emoji all survive 1:1.

Known trade-offs (by design, acceptable for standard blog content):
- `typographer` "smartens" quotes/dashes in the render, so round-tripping
  through Visual mode rewrites straight quotes as curly ones in the source.
- Complex/custom HTML and tables are lossy — Visual mode targets normal prose,
  not arbitrary HTML. Use Source mode for anything exotic.

---

## Suggested build order
1. **Front-matter mapping** (#1) — unlocks 2, 3, 4.
2. **Draft/publish/schedule toggle** (#2) — quick win on top of #1.
3. **Local image auto-upload** (#4) — highest user value.
4. **Update existing posts** (#3) — depends on #1, pairs with the file-writer.
5. **Multi-site profiles** (#5) — independent; do when you need a second site.
6. **Markdown editor** (6a) — parallel track; the finished-piece editor (6b/6c)
   only after the source-of-truth decision.
