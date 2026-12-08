# Leafmark

A small Chrome (MV3) extension that shows raw markdown files as clean, readable pages.

- GitHub-flavored markdown: tables, task lists, strikethrough, autolinks, footnotes
- Syntax-highlighted code blocks (highlight.js)
- Math with KaTeX (`$inline$`, `$$block$$`) and Mermaid diagrams (` ```mermaid `), loaded only when a page uses them
- Mermaid diagrams: zoom (Ctrl/Cmd + wheel, +/− buttons, `+` `-` `0` keys), drag or arrow keys to pan, fullscreen (Esc to exit)
- Table of contents (H1-H3) on the left with the current heading highlighted. Docked on wide windows (open/closed state is remembered); a drawer on narrow windows
- Light and dark theme (follows the system by default)
- Toolbar (top right, collapsible): width, theme, raw/rendered view. These apply to the current tab only.
- Settings page: default width

## When does it run?

On `file://`, `http://` and `https://` pages whose path ends in `.md`, `.markdown`, `.mdown` or
`.mkd`, and only when the browser shows the file as plain text (`text/plain` or `text/markdown`),
for example `raw.githubusercontent.com` links or local files.

## Build

Requires Node.js 20+ and pnpm.

```bash
pnpm install
pnpm build       # outputs dist/chrome
pnpm dev         # rebuilds dist/chrome on change
pnpm typecheck
pnpm test        # renders samples/demo.md in jsdom
pnpm icons       # regenerates public/icons/*.png from assets/icon.svg
```

## Load in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select `dist/chrome`.
4. For local files: open the extension's **Details** and turn on **Allow access to file URLs**.
   Without it, Leafmark does not run on `file://` pages.
5. Open `samples/demo.md` (drag it into a tab) to see every feature.

The settings page is in the extension's **Details** > **Extension options**.

## Project layout

```
manifest/base.json      shared manifest
manifest/chrome.json    Chrome-only manifest keys
src/platform/ext.ts     the only file that uses the extension API (chrome / browser)
src/content/loader.ts   tiny content script: detects markdown pages, imports the viewer
src/viewer/             rendering, toolbar, KaTeX and Mermaid
src/options/            settings page
src/styles/             CSS (typography ported from the author's blog)
samples/demo.md         test document
```

## Adding Firefox later

The source does not use Chrome-only APIs; `src/platform/ext.ts` uses `browser` when it exists
and falls back to `chrome`. To add a Firefox build:

1. Add `manifest/firefox.json` with Firefox keys (for example
   `browser_specific_settings.gecko.id`). It is merged over `manifest/base.json`.
2. Build with `BROWSER=firefox pnpm build`. The output goes to `dist/firefox`.
3. Optionally add a `build:firefox` script.
