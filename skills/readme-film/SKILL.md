---
name: readme-film
description: Record a studio-grade 15-second README demo GIF/MP4 of a web app, local HTML file, or CLI command. Use when a repo needs a polished README demo, after shipping a UI or CLI feature, or when the user asks for a demo GIF, Product Hunt video, or GitHub README recording.
license: MIT
compatibility: Requires Node.js 18+, ffmpeg, and Chromium or Google Chrome.
---

# readme-film

Turn the current project into a crisp README demo: macOS window chrome, animated cursor, click ripples, zoom-on-action, caption pills, and GitHub-ready compression.

## When to use

- The user asks for a README GIF, demo video, or Product Hunt / X clip
- You just built or changed a web UI or CLI and the README has no demo
- A PR should refresh `docs/assets/demo.gif`

## Workflow

1. **Inspect the repo**
   - Read `README.md`, `package.json`, and the main UI or CLI entry.
   - Prefer a local HTML file, a running localhost URL, or a short CLI command that shows the happy path.
   - If `readme-film.yaml` already exists, reuse and tighten it instead of starting over.

2. **Write a 10–15s storyboard** at `readme-film.yaml`

```yaml
name: hero
type: browser
preset: hero-15s
theme: aurora
url: http://127.0.0.1:5173
title: App — Home
steps:
  - caption: Meet the product
  - pause: 1.0
  - click: "#primary-action"
  - type:
      selector: "#query"
      text: Ship the demo
  - zoom:
      selector: "#result"
      scale: 1.25
  - pause: 0.8
  - zoom:
      scale: 1
  - caption: One command. Studio output.
  - pause: 1.2
```

Terminal projects:

```yaml
type: terminal
preset: cli-quick
theme: obsidian
steps:
  - caption: One command
  - run: npx my-cli --help
  - pause: 1.0
```

Keep it tight: 4–8 actions, one idea per caption, no long waits.

3. **Record**

```bash
npx -y github:averycraftlab/readme-film --script readme-film.yaml --out docs/assets
```

Useful flags: `--theme midnight|aurora|paper|obsidian`, `--fps`, `--width`, `--format gif|mp4|both`, `--caption "..."`, `--no-chrome`.

If dependencies are missing:

```bash
npx playwright install chromium
```

`ffmpeg` must be on `PATH` for MP4 and palette-optimized GIFs.

4. **Visually inspect**
   - Open `docs/assets/poster.png` and a few GIF frames.
   - Check chrome, cursor aim, caption contrast, zoom crop, and that the UI is not clipped.
   - If a selector missed, fix the storyboard and re-record. Do not ship a broken demo.

5. **Embed in README.md** above the fold:

```md
![Demo](docs/assets/demo.gif)
```

Also keep `docs/assets/demo.mp4` for GitHub drag-and-drop video and `docs/assets/poster.png` as the social preview.

## Quality bar

- Duration stays near 10–15 seconds
- GIF stays under ~4–5 MB
- Captions are short and readable
- Cursor clicks the real control, then the UI updates
- Do not invent UI that the app does not have
