# readme-film

**Turn any web app, mobile UI, or CLI into a 15-second studio README demo — in one command.**

![readme-film hero demo](docs/assets/demo.gif)

<p align="center">
  <strong>Showcase:</strong> <a href="https://averycraftlab.github.io/readme-film/">averycraftlab.github.io/readme-film</a> ·
  <strong>Pairs with:</strong> <a href="https://github.com/averycraftlab/og-atelier">og-atelier</a> (studio Open Graph &amp; GitHub social cards) ·
  Part of <a href="https://github.com/averycraftlab">Avery Craft Lab</a>
</p>

<p align="center">
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="#zero-config-quick-start">Quick start</a> ·
  <a href="#why-readme-film">Comparison</a> ·
  <a href="#desktop-mobile--cli">Demos</a> ·
  <a href="#storyboard">Storyboard</a> ·
  <a href="#github-action">GitHub Action</a>
</p>

Recording a great README GIF by hand means re-shooting clicks, faking zooms in an editor, adding keycap overlays, and fighting GitHub's file-size limit. **`readme-film`** automates the entire studio pass from a single command or declarative YAML:

- **Zero-config magic** — point it at any URL or local HTML file; it inspects interactive elements, synthesizes a 10–15s storyboard, records the film, saves an editable `readme-film.yaml`, and prints a ready-to-paste Markdown snippet.
- **Screen Studio-class motion** — curved spring-physics cursor arcs, crisp macOS pointer with dual-ring click ripples, and spring-eased camera zoom-on-action.
- **Frosted-glass Keystroke HUD** — `hotkey: Meta+K` and `press: Enter` render tactile macOS keycap pills (`⌘ K`, `↵`) in the lower corner.
- **Desktop, iPhone Mobile & CLI** — macOS window chrome, `frame: mobile` iPhone titanium bezel (`390×844`), and ANSI terminal recording from the same pipeline.
- **Smart GitHub size budget (`--max-mb`)** — two-pass `ffmpeg` palette encoder automatically tunes FPS, colors, and scale until your GIF fits cleanly under budget (default `5 MB`).
- **Art-directed studio backdrops** — `mineral`, `slate`, `obsidian`, `paper`, `midnight`, and `aurora` with two-layer ambient + contact shadows.

---

## Zero-Config Quick Start

> **Install note:** `readme-film` is not published to npm yet, so run it directly from GitHub with `npx -y github:averycraftlab/readme-film`.

```bash
# 1. Check your environment (Node.js, Playwright Chromium, ffmpeg)
npx -y github:averycraftlab/readme-film doctor

# 2. Film any URL or local HTML file — zero YAML required
npx -y github:averycraftlab/readme-film https://your-app.com

# 3. Film a mobile web app inside an iPhone bezel
npx -y github:averycraftlab/readme-film https://your-app.com --frame mobile --theme paper

# 4. Film a CLI command with ANSI colors
npx -y github:averycraftlab/readme-film terminal --cmd "npm test" --theme obsidian

# 5. Install as an Agent Skill (Claude Code / Cursor / Codex)
npx skills add averycraftlab/readme-film
```

Zero-config mode exports `demo.gif`, `demo.mp4`, `poster.png`, and an editable `readme-film.yaml` so you can tweak timing or selectors and re-run in seconds.

---

## Why `readme-film`?

| Capability | Manual Screen Recording | Screen Studio (macOS) | VHS (CLI) | **`readme-film`** |
| :--- | :---: | :---: | :---: | :---: |
| One-command zero-config from URL | ✗ | ✗ | ✗ | **✓** |
| Deterministic & CI-reproducible (YAML) | ✗ | ✗ | ✓ (CLI only) | **✓ (Web + Mobile + CLI)** |
| Spring cursor, ripples & camera zoom | ✗ | ✓ | ✗ | **✓** |
| Frosted-glass macOS Keystroke HUD | ✗ | ✓ | ✗ | **✓** |
| iPhone bezel frame (`frame: mobile`) | ✗ | ✗ | ✗ | **✓** |
| Auto GitHub GIF size budget (`--max-mb`) | ✗ | Manual | Manual | **✓ Automatic** |
| Runs headless on Linux / GitHub Actions | ✗ | ✗ (macOS only) | ✓ | **✓** |
| Price & license | Time | Paid app | MIT | **MIT / Free** |

---

## Desktop, Mobile & CLI

### Mobile Device Frame (`frame: mobile`, `390×844`)

<p align="center">
  <img src="docs/assets/mobile-demo.gif" alt="readme-film mobile demo" width="420" />
</p>

### Studio Terminal Recorder (`type: terminal`)

![readme-film CLI demo](docs/assets/cli-demo.gif)

---

## Storyboard

Save `readme-film.yaml` in your repo and run `npx -y github:averycraftlab/readme-film` with no arguments:

```yaml
name: lumen-hero
type: browser
preset: hero-15s
theme: mineral           # mineral | slate | obsidian | paper | midnight | aurora
frame: window            # window | mobile | none
url: ./index.html
title: Lumen Studio — Release v0.2.0
width: 1120
fps: 16
maxMb: 3.5               # Smart GitHub GIF budget (default 5)
steps:
  - caption: Meet Lumen — studio demos in one command
  - pause: 0.9
  - click: "#tab-review"
  - click: "#toggle-theme"
  - caption: Spring cursor, keystroke HUD, zero editing
  - hotkey: Meta+K       # Fires ⌘K + displays frosted-glass keycap HUD
  - zoom:
      selector: "#palette"
      scale: 1.38
      duration: 0.65
  - type:
      selector: "#palette-input"
      text: Ship v0.2.0
      delay: 42
  - press: Enter         # Fires Enter + displays ↵ keycap HUD
  - zoom:
      scale: 1
      duration: 0.55
  - caption: GIF < 3.5 MB · MP4 · 2x Poster — ready for GitHub
  - pause: 1.3
```

### CLI Reference

```text
readme-film <url-or-html>           Zero-config magic: auto-storyboard + record + save YAML
readme-film auto <url-or-html>      Explicit zero-config mode
readme-film                         Record using ./readme-film.yaml
readme-film record <url-or-html>    Capture a browser walkthrough
readme-film terminal --cmd "<cmd>"  Capture a studio terminal session
readme-film doctor                  Check Node.js, Playwright Chromium, and ffmpeg
readme-film init                    Scaffold readme-film.yaml
```

Key flags: `--theme`, `--frame <window|mobile|none>`, `--max-mb <n>`, `--fps <n>`, `--width <px>`, `--format <gif|mp4|both>`, `--out <dir>`, `--basename <name>`, `--script <file>`, `--preset <hero-15s|cli-quick|mobile-showcase>`, `--no-hud`, `--no-chrome`.

---

## GitHub Action

Refresh your README demo automatically on every release or UI PR:

```yaml
- uses: averycraftlab/readme-film@v0.2.0
  with:
    script: readme-film.yaml
    out: docs/assets
```

## License

MIT © [Avery Craft Lab](https://github.com/averycraftlab)
