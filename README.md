<div align="center">

# readme-film

**Screen Studio-grade README demos from one command or GitHub Action — never goes stale.**

[![CI](https://github.com/averycraftlab/readme-film/actions/workflows/ci.yml/badge.svg)](https://github.com/averycraftlab/readme-film/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/averycraftlab/readme-film?color=0ea5e9)](https://github.com/averycraftlab/readme-film/releases/tag/v0.4.0)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Studio Playground](https://img.shields.io/badge/playground-live-10b981)](https://averycraftlab.github.io/readme-film/)

[Interactive Playground](https://averycraftlab.github.io/readme-film/) · [GitHub Action](#2-6-line-github-action-never-goes-stale) · [Dual-Theme Embed](#3-dual-theme-picture-auto-embed) · [中文文档](./README.zh-CN.md)

<br />

![readme-film v0.4.0 hero demo](./docs/assets/demo.gif)

</div>

---

Every open-source README needs a crisp 15-second demo — and every manual screen recording goes stale two weeks later.

**`readme-film`** turns any web app, local HTML page, or CLI command into a polished studio demo with **Screen Studio-style auto-zoom**, **feathered focus spotlight**, **curved spring cursor + click ripples**, **frosted-glass keystroke HUD**, **light + dark `<picture>` recording**, and a **drop-in GitHub Action** that re-records on every push or release.

---

## Before vs. After

![Before vs. After — Raw screen capture vs. 1 command with readme-film](./docs/assets/before-after.png)

---

## Three fastest ways to use it

### 1. One-command CLI (zero config — even with a local dev server)

```bash
# Record any live URL with auto-zoom, spotlight, cookie-banner cleanup & README auto-inject
npx -y github:averycraftlab/readme-film https://your-app.com --auto-zoom --spotlight --clean --inject README.md

# Or spin up your local dev server automatically, record, and cleanly tear it down
npx -y github:averycraftlab/readme-film http://127.0.0.1:5173 --serve "npm run dev" --wait-for "#app" --clean

# Generate a tailored storyboard from a live page, then iterate in ~2s with --fast
npx -y github:averycraftlab/readme-film init --from http://127.0.0.1:5173 --serve "npm run dev"
npx -y github:averycraftlab/readme-film --fast
```

Auto-discovers interactive elements, records a smooth studio walkthrough, keeps the GIF under your GitHub size budget, saves an editable `readme-film.yaml`, and prints the ready-to-paste README snippet.

### 2. 6-line GitHub Action (never goes stale)

Add `.github/workflows/readme-film.yml` to keep your README demo automatically up to date on every push or release:

```yaml
- uses: averycraftlab/readme-film@v1
  with:
    url: https://your-app.com # or config: readme-film.yaml
    out: docs/assets/demo.gif
    auto-zoom: "true"
    serve: "npm run dev"        # optional: starts & cleanly stops your local dev server
    clean: "true"               # waits for fonts, dismisses cookie banners & chat widgets
    inject-readme: README.md    # idempotently updates <!-- readme-film:start/end -->
    commit: "true"
```

<details>
<summary>Full workflow example &amp; Action inputs / outputs</summary>

```yaml
name: Update README Demo
on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  demo:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4
      - uses: averycraftlab/readme-film@v1
        id: film
        with:
          config: readme-film.yaml
          out: docs/assets/demo.gif
          formats: gif,mp4,webm
          frame: macos
          theme: auto
          dual-theme: "true"
          auto-zoom: "true"
          spotlight: "true"
          max-mb: "4.5"
          commit: "true"
          commit-message: "chore(demo): update README demo via readme-film"
```

**Outputs:** `gif-path`, `mp4-path`, `webm-path`, `size-kb`, `embed-markdown`.

</details>

### 3. Dual-Theme `<picture>` Auto-Embed

> **Live example below** — recorded with `--dual-theme`. Switch your GitHub appearance between Light and Dark mode to see it adapt automatically:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/dual-dark.gif" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/dual-light.gif" />
  <img alt="Pulse API — Live Dual-Theme Demo" src="./docs/assets/dual-light.gif" />
</picture>

Record both light (`prefers-color-scheme: light`) and dark (`prefers-color-scheme: dark`) passes in a single run and emit GitHub's native theme-aware `<picture>` tag:

```bash
npx -y github:averycraftlab/readme-film https://your-app.com --dual-theme --auto-zoom --embed
```

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/demo-dark.gif" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/demo-light.gif" />
  <img alt="My App Demo" src="./docs/assets/demo-light.gif" />
</picture>
```

---

## How `readme-film` compares

| Capability | **readme-film** | Screen Studio | VHS | OBS / Manual |
| --- | :---: | :---: | :---: | :---: |
| Web apps, mobile web &amp; terminal CLI | **Yes** | Web/Desktop | CLI only | Manual |
| Auto-zoom &amp; focus spotlight | **Yes (scriptable)** | Yes (GUI) | No | No |
| Drop-in GitHub Action (CI auto-update) | **Yes (`@v1`)** | No | Manual setup | No |
| Dual-theme light/dark `<picture>` export | **Yes (1 flag)** | No | No | Record twice |
| Multi-format GIF + MP4 + WebM + 2x Poster | **Yes** | MP4/GIF | GIF/MP4/WebM | Manual |
| Smart GitHub GIF size budget (`--max-mb`) | **Yes (auto-tuned)** | Manual | Manual | Manual |
| Headless Linux / macOS / CI friendly | **Yes (MIT)** | macOS paid app | Yes | Desktop only |

---

## Showcase

| Mobile Web (`--frame mobile`) | Terminal CLI (`terminal --cmd`) |
| :---: | :---: |
| ![Mobile bezel demo](./docs/assets/mobile-demo.gif) | ![Terminal CLI demo](./docs/assets/cli-demo.gif) |

Try the [Interactive Storyboard &amp; GitHub Action Playground →](https://averycraftlab.github.io/readme-film/)

---

## Storyboard YAML (`readme-film.yaml`)

```yaml
name: product-hero
url: ./index.html
title: Lumen Studio — Release v0.4.0
frame: macos        # macos | browser | mobile | minimal
theme: auto         # auto | mineral | obsidian | slate | paper | midnight | aurora
dualTheme: false
formats: [gif, mp4, webm]
maxMb: 3.5
camera:
  autoZoom: true    # smooth spring zoom on clicks & typing
  zoomScale: 1.36
  spotlight: true   # soft feathered vignette around focused element
  holdSeconds: 0.4
steps:
  - caption: "Screen Studio-grade README demos in one command"
  - pause: 0.8
  - click: "#tab-review"
  - hotkey: Meta+K
  - zoom:
      selector: "#palette"
      scale: 1.42
      spotlight: true
      duration: 0.6
  - type:
      selector: "#palette-input"
      text: "Ship v0.4.0"
      zoom: false
  - press: Enter
  - zoom:
      scale: 1
      duration: 0.5
```

---

## CLI Reference

| Flag | Description |
| --- | --- |
| `--auto-zoom` / `--no-auto-zoom` | Smooth Screen Studio camera zoom on clicks &amp; typing |
| `--zoom-scale <n>` | Zoom factor between `1.05` and `2.2` (default `1.36`) |
| `--spotlight` / `--no-spotlight` | Subtle feathered vignette outside the focused target |
| `--dual-theme` | Record light + dark passes &amp; emit GitHub `<picture>` embed |
| `--format <gif,mp4,webm>` | Comma-separated output formats (default `gif,mp4`) |
| `--embed` | Print ready-to-paste Markdown / `<picture>` snippet |
| `--frame <macos|browser|mobile|minimal>` | Window bezel style |
| `--theme <auto|mineral|obsidian|slate|paper|midnight|aurora>` | Studio backdrop preset |
| `--max-mb <n>` | Auto-tune GIF palette/fps/width to fit under `n` MB |
| `--out <dir-or-file>` | Output directory or file path (e.g. `docs/assets/demo.gif`) |
| `--serve "<cmd>"` | Start a dev server before recording and cleanly kill its process group after |
| `--serve-timeout <ms>` | Dev server readiness timeout in ms (default `30000`) |
| `--wait-for "<selector>"` | Wait for a CSS selector to be visible before frame 0 |
| `--clean` / `--no-clean` | Wait for `document.fonts.ready`, dismiss cookie banners &amp; hide chat widgets |
| `--hide "<sel1,sel2>"` | Hide matching selectors via injected CSS (e.g. dev toolbars, debug badges) |
| `--inject <file>` | Idempotently replace content between `<!-- readme-film:start -->` / `<!-- readme-film:end -->` |
| `--inject-id <name>` | Named markers (`<!-- readme-film:start:<name> -->`) for multiple demos in one README |
| `init --from <url>` | Inspect a live page and generate a tailored, runnable `readme-film.yaml` |
| `--fast` | Rapid draft mode (1x scale, half FPS, fast GIF pass — iterates in ~2s) |
| `--dry-run` | Print resolved execution plan &amp; estimated frames without recording |
| `readme-film doctor` | Check Node.js, Playwright Chromium, and `ffmpeg` |

---

## Agent Skill

Give your coding agent studio README demo recording superpowers:

```bash
npx skills add averycraftlab/readme-film
```

---

## License

MIT © [Avery Craft Lab](https://github.com/averycraftlab)
