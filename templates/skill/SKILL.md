---
name: kodesign
description: Use when creating or changing screens, components, tokens, or the flow config in a kodesign design project, and at the start of every session to act on the reviewer's notes in review.md.
---

# kodesign

This folder is a design project. You write screens as plain HTML and describe how they connect in one config file. A human reviews them on a canvas and leaves notes. You never place pixels: the canvas layout is computed.

## Contents

- [Folder](#folder)
- [Screen contract](#screen-contract)
- [Config](#config)
- [Tokens and components](#tokens-and-components)
- [Review loop](#review-loop)
- [Verifying](#verifying)

## Folder

| Path | Holds | You edit it |
|---|---|---|
| `kodesign.config.js` | Groups, flows, frames, edges, links, components | Yes |
| `screens/<app>/index.html` | One screen app per flow, or shared by several flows | Yes |
| `system/<name>.html` | One component, every state | Yes |
| `tokens.css` | Design tokens as CSS custom properties in `:root` | Yes |
| `styles.css` | Shared component CSS | Yes |
| `review.md` | The reviewer's notes and screen status | Only as the review loop says |
| `.kodesign/` | Snapshot cache | Never |

## Screen contract

Every screen app's `index.html` honours these URLs.

| URL | Must do |
|---|---|
| `index.html?screen=<view>` | Render that one view, static, no animation or timers. The canvas snapshot loads this. |
| `index.html?start=<view>` | Run interactively from that view. The live preview loads this. |
| `index.html` | Run from the first view. |

Rules:

1. Each view is one `<section class="scr" data-view="<view>" data-screen-root>`. Every frame `view` in the config needs a matching section. `check` does not read screen HTML: a missing section silently shows the first view, so compare the snapshots after `snap`.
2. Keep `.scr[hidden] { display: none; }` in `styles.css`. Without it, a `display` rule on `.scr` shows every view at once.
3. Navigation uses `data-go="<view>"` on a button or link.
4. Link `tokens.css` and `styles.css` relative to the app folder: `../../` for `screens/<app>/`. Use no CDN, no external fonts, no network calls.
5. The page must finish loading with no console errors and no missing files. A console error fails the snapshot.
6. Fonts load before capture. Keep them local and referenced from CSS.

End every screen app with this script:

```html
<script>
  const q = new URLSearchParams(location.search);
  const views = [...document.querySelectorAll('.scr')];
  const show = v => views.forEach(s => { s.hidden = s.dataset.view !== v; });
  const want = q.get('screen') || q.get('start');
  show(views.some(s => s.dataset.view === want) ? want : views[0].dataset.view);
  if (!q.get('screen')) document.addEventListener('click', e => {
    const go = e.target.closest('[data-go]');
    if (go) show(go.dataset.go);
  });
</script>
```

## Config

```js
export default {
  name: 'My App',
  frame: { w: 390, h: 760 },            // default size of every frame
  styles: ['tokens.css', 'styles.css'],  // loaded in order on the System page
  groups: [{ id: 'app', title: 'App', flows: [{
    key: 'onboarding', title: 'Onboarding', subtitle: 'S-01 to S-04',
    app: 'screens/onboarding',
    frame: { w: 1280, h: 2400 },         // optional, for desktop pages
    frames: [
      { id: 'S-01', name: 'Welcome', view: 'welcome', note: 'Test OTP is 1234.' },
      { id: 'S-05', name: 'Login', view: 'login', row: 1, col: 0 },
    ],
    edges: [{ from: 'welcome', to: 'login', label: 'Log in', alt: true, fromSide: 'bottom', toSide: 'top' }],
  }] }],
  links: [{ from: 'onboarding', to: 'home', label: 'Done', fromView: 'done', toView: 'feed' }],
  system: [{ file: 'system/button.html', name: 'Button' }],
};
```

| Field | Rule |
|---|---|
| `frames[]` | Left to right in order. `row: 1` starts a branch row below. `col` overrides the column. |
| `flows[].key` | Unique. Letters, digits, `-` and `_` only. |
| `frames[].id` | Unique across the project, no spaces, such as `S-01`. The reviewer refers to screens by it. |
| `frames[].view` | Unique in the flow. Letters, digits, `-` and `_` only. One frame is one view. A carousel slide is its own view. |
| `frames[].note` | A caption for the reviewer, such as a test code. Not a review note. |
| `edges[]` | `from` and `to` are views in the same flow. `alt: true` draws a dashed alternate path. Sides are `left`, `right`, `top`, `bottom`. |
| `links[]` | Arrows between flows, by flow `key`. |

## Tokens and components

The System page draws foundations from the `:root` block of `tokens.css` by prefix. Never write a swatch by hand.

| Prefix | Shown as |
|---|---|
| `--color-*` | Swatch |
| `--font-*` | Font sample |
| `--text-*` | Type scale row |
| `--space-*` | Spacing bar |
| `--radius-*` | Rounded square |
| anything else | Name and value |

A component fragment in `system/` is body content only: no `html`, `head` or `body`. Show every state, each under a short `<p class="state">` label. Use the project's CSS classes, the same ones the screens use. List each fragment in `system[]` in the order the reviewer should read them. Give each entry a `category`: `components` (the default) for single parts such as buttons and fields, `patterns` for groups of parts such as a product sheet, `states` for state variants of whole screens. Tokens appear under Foundations without config.

## Review loop

`review.md` is how the reviewer talks to you. Its grammar:

```markdown
## K-04 Pay · approved 3f9a1c

- [x] 1 · 62%,40% · Button should say "Pay RM 12"
  - agent 2026-11-01 · Changed the label.
- [ ] 2 · Footer overlaps the home indicator
```

Each heading is a frame id, its name, and its status: `draft`, `review`, or `approved`. The viewer no longer has an Approve button, so new headings stay `draft`; keep any status already there. Each note is a box, an id, an optional pin position, and the reviewer's text. Replies are indented two spaces.

At the start of every session:

1. Read `review.md`.
2. Implement every open `- [ ]` note on its screen.
3. Tick the note `- [x]` and add one reply line under it: `  - agent <YYYY-MM-DD> · <what you changed>`.
4. Never edit the reviewer's text, note ids, pins, headings, or statuses. A changed approved screen returns to review by itself.
5. If a note is unclear or you disagree, leave it open and reply with the question.
6. Run `kodesign check`, then `kodesign snap`. Fix every problem they print.
7. End your summary with one link per changed screen: `/flow?frame=<id>`.

## Verifying

| Command | Does | Success |
|---|---|---|
| `kodesign check` | Validates the config: edge and link views, files, duplicates, names, overlapping frames | Prints `ok: ...`, exit 0 |
| `kodesign snap` | Renders every changed frame in Chromium, reports console errors | Last line ends `failed 0`, exit 0 |
| `kodesign snap --force` | Renders every frame again | Same |
| `kodesign dev` | Serves the canvas at `http://127.0.0.1:4321` | Leave it to the reviewer |

A failed snapshot prints the first console error. Fix the screen, not the check.

If `snap` prints `no chromium found`, do not retry. Tell the reviewer to install Chrome or set `KODESIGN_CHROME` to a browser binary.
