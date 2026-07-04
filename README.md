# Markdrops

**Write in Markdown. Publish to WordPress in one click. All from your Mac — nothing leaves your machine.**

Markdrops is a tiny, local macOS app for people who draft in Markdown but publish
on WordPress. Open a `.md` file, see it rendered exactly as it'll read, and send
it straight to your blog as a **draft** — no copy-paste gymnastics, no browser
tabs, no plugins in your WordPress admin.

And when you're posting somewhere *other* than WordPress? One button copies your
post as **rich text** that pastes cleanly into Word, Google Docs, or LinkedIn.

---

## Why it exists

Markdown previewers are a solved problem. What isn't solved cleanly: getting a
local Markdown file onto your **self-hosted WordPress** blog without a detour
through the block editor, a paste that mangles your formatting, or yet another
plugin.

Markdrops does one thing well: **your local Markdown → a WordPress draft, in one
click.** The same clean HTML it shows you in the preview is exactly what it sends
to WordPress — what you see is what you publish.

## Features

- 📝 **Live Markdown preview** — headings, bold, code, lists, links, emoji, all
  rendered on a clean white page as you'll actually read it.
- 🚀 **Publish to WordPress as a draft** — one click creates a draft on your
  self-hosted site, titled from your first heading. Review and hit publish in WP
  when you're ready. *Draft-only by design — no accidental live posts.*
- 📋 **Copy as Rich Text** — paste formatted into Word, Google Docs, LinkedIn,
  Substack. This is your "export to Word" without ever touching a `.docx`.
- 🔗 **Copy HTML** / **Save HTML** — grab the raw HTML snippet, or export a
  standalone styled `.html` file.
- 📄 **Create & save** — start a **New File** (⌘N), write, and **Save As** a new
  `.md` anywhere. Existing files save in place with ⌘S.
- ✍️ **Three view modes** — **Preview** (read-only), **Source** (edit Markdown
  with live preview), and **Visual** (edit the rendered piece directly, WYSIWYG
  with a formatting toolbar; saves back to clean Markdown). ⌘S to save.
- ♻️ **Auto-refresh** — edit the file in Obsidian, VS Code, or any editor; the
  preview updates the moment you save (and warns before overwriting unsaved
  in-app edits).
- 🌐 **Multiple WordPress connections** — save several sites, switch the active
  one from a toolbar chip that always shows where you're publishing.
- 🕘 **Recent files & folders** — reopen what you were working on in one click.
- 🔒 **Private by default** — your posts stay local, and each WordPress
  application password is **encrypted on disk via the macOS Keychain**. Nothing
  is sent anywhere except the draft you choose to publish, to your own site.

## How it works

1. **Open** a folder of `.md` files (or a single file). They list in the sidebar.
2. **Preview** — click a file to see it rendered.
3. **Connect** your WordPress site once in Settings (site URL, username, and an
   Application Password). Hit **Test Connection** to confirm.
4. **Publish Draft** — the post lands in your WordPress admin as a draft, ready
   to review and go live on your schedule.
5. Or **Copy Rich Text / Copy HTML / Save HTML** for anywhere that isn't
   WordPress.

## Setting up WordPress (one time)

Markdrops talks to **self-hosted WordPress** (WordPress.org) over the standard
REST API using an **Application Password** — no plugins required.

1. Your site must use **HTTPS** (WordPress hides Application Passwords on plain
   HTTP).
2. In WordPress admin, go to **Users → Profile → Application Passwords**.
3. Enter a name like `Markdrops`, click **Add New Application Password**, and copy
   the generated password (it looks like `xxxx xxxx xxxx xxxx`).
4. In Markdrops, open **Settings** and enter your site URL, your username, and
   that Application Password. Click **Test Connection**.

Your login password is never used or stored — only the revocable Application
Password, encrypted on your machine.

## Install

Grab the latest **`Markdrops-<version>-universal.dmg`** from the
[**Releases page**](https://github.com/Hugolallo/markdrops/releases/latest),
open it, and drag **Markdrops** into your Applications folder.

> **First launch:** because the app isn't code-signed with an Apple Developer ID
> yet, macOS Gatekeeper may block it the first time. **Right-click the app →
> Open → Open.** You only need to do this once.

The build is **universal** — runs natively on both Apple Silicon and Intel Macs.

Releases are built automatically: pushing a `v*` tag triggers a GitHub Actions
workflow that runs the tests, builds the universal `.dmg`, and attaches it to a
new Release (see [.github/workflows/release.yml](.github/workflows/release.yml)).

## Build from source

```bash
git clone https://github.com/Hugolallo/markdrops.git
cd markdrops
npm install        # also vendors the browser libs (postinstall)
npm start          # run in development
npm test           # run the unit tests (Node's built-in test runner)
npm run dist       # build the distributable .dmg into dist/
```

No bundler — the renderer loads plain scripts, so there's nothing to compile.
`npm install` copies the two browser libraries into `src/renderer/vendor/`.

Built with [Electron](https://www.electronjs.org/),
[markdown-it](https://github.com/markdown-it/markdown-it) (Markdown → HTML) and
[turndown](https://github.com/mixmark-io/turndown) (HTML → Markdown, for Visual
mode).

## Project structure

```
src/
  main/                Electron main process
    index.js           app lifecycle, window, IPC handlers
    settings.js        connection store adapter (Keychain-encrypted passwords)
    recents.js         recent files/folders adapter
    wordpress.js       WordPress REST client (fetch)
    core/              pure, Electron-free logic (unit-tested)
      profiles.js      connection store operations + legacy migration
      recents.js       recent-list dedupe/cap
      wp-url.js        URL normalization, auth header, error mapping
  preload/
    index.js           the security bridge (contextBridge allowlist)
  renderer/            the UI (no build step)
    index.html
    js/renderer.js     view modes, editor, dropdowns, publish wiring
    css/               app + preview styles
    vendor/            markdown-it & turndown (git-ignored; regenerated on install)
test/                  node:test suites for core/ and the adapters
```

The **core/** modules hold all the testable business logic with no Electron or
filesystem dependency; the sibling adapters add I/O and encryption. The app runs
with Electron's hardened settings (context isolation, sandbox, no Node in the
UI) — the kind of setup that keeps a credential-handling app honest.

## Tests

`npm test` runs Node's built-in runner (`node --test`) over `test/` — no test
framework dependency. It covers the connection store (including legacy
migration and password handling), the recents list, and the WordPress URL/error
helpers, plus an integration pass over the real adapters with Electron stubbed.

## Roadmap

See [ROADMAP.md](ROADMAP.md) for the full plan. Highlights:

- **Front-matter mapping** — title, tags, categories, slug, featured image
- **Draft / publish / schedule** toggle at publish time
- **Update existing posts** instead of duplicating (remembers the post ID)
- **Local image auto-upload** to the WordPress media library
- **Multi-site profiles** — publish to several blogs from one dropdown
- **Markdown editor** — edit in-app, not just preview

Also planned: code signing + notarization, and more publish targets (Ghost,
Medium, dev.to).

## License

MIT
