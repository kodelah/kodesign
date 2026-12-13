# kodesign

A Figma-style design viewer built for AI agents. Agents write screens as plain HTML and describe flows in one config file. You review them on a canvas, on your phone or laptop, and leave notes the agent reads next session.

## Contents

- [Install](#install)
- [Commands](#commands)
- [A project](#a-project)
- [Review loop](#review-loop)

## Install

Needs [Bun](https://bun.sh) 1.4 or later and an installed Chrome, Chromium, Brave, or Edge for snapshots.

```bash
bunx github:kodelah/kodesign init my-design
cd my-design
bunx github:kodelah/kodesign dev
```

## Commands

| Command | Does |
|---|---|
| `kodesign init [dir]` | Writes a sample project and the agent skill. Never overwrites |
| `kodesign check [dir]` | Validates the config |
| `kodesign snap [dir] [--force]` | Renders every changed frame to an image |
| `kodesign dev [dir] [--host] [--port <n>] [--allow-host <name>]` | Serves the canvas. `--host` opens it to your network and prints a QR code for your phone. `--allow-host` accepts a proxy name such as a Tailscale `.ts.net` host |

Set `KODESIGN_CHROME` to a browser binary when none is found.

## A project

| Path | Holds |
|---|---|
| `kodesign.config.js` | Groups, flows, frames, arrows, components |
| `screens/<app>/index.html` | Screens, one `<section data-view>` each |
| `system/*.html` | One component per file, every state |
| `tokens.css` | Design tokens; the System page draws foundations from them |
| `review.md` | Your notes and each screen's status |
| `.claude/skills/kodesign/SKILL.md` | Everything an agent needs to work here |

## Review loop

Tap a screen to run it. Tap Comment, tap a spot, write a note. Notes land in `review.md`. The agent implements each open note, ticks it, and replies under it. Replies appear on your screen without a reload. The Notes page lists every open note.

On a phone, Add to Home Screen installs the viewer as an app; it opens full screen, without browser bars.

Find a screen from the index (sidebar on desktop, the group button on a phone) or search by ID or name with ⌘K. Phones open in Grid view; the Canvas button switches to the zoomable canvas. The viewer is dark by default; the sun button switches to light and remembers it.

A link can open the viewer at a place. Every parameter is optional:

| Parameter | Value | Example |
|---|---|---|
| `page` | Group ID | `/flow?page=p3` |
| `screen` | Frame ID. The canvas centres it; the grid scrolls to it. `frame` still works | `/flow?page=p3&screen=P3-02` |
| `view` | `canvas` (or `free`) or `grid`. Without it, the viewer uses the last view chosen | `/flow?screen=P3-02&view=grid` |
