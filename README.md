# readme-film

**Turn any app or CLI into a 15-second studio README demo in one command.**

![readme-film web demo](docs/assets/demo.gif)

<p align="center">
  **Showcase:** [averycraftlab.github.io/readme-film](https://averycraftlab.github.io/readme-film/) · **Pairs with:** [og-atelier](https://github.com/averycraftlab/og-atelier) — studio Open Graph cards & GitHub social previews · Part of [Avery Craft Lab](https://github.com/averycraftlab)
</p>

<p align="center">
  <a href="README.zh-CN.md">简体中文</a>
  ·
  <a href="#quick-start">Quick start</a>
  ·
  <a href="#storyboard">Storyboard</a>
  ·
  <a href="#github-action">GitHub Action</a>
</p>

Recording a README GIF by hand means framing, cursor motion, zooms, captions, and compression. `readme-film` does the studio pass for you: macOS window chrome, animated cursor + click ripples, smooth zoom-on-action, caption pills, and GitHub-ready output.

```bash
npx -y github:averycraftlab/readme-film
npx skills add averycraftlab/readme-film
```

## Quick start

> **Install note:** `readme-film` is not on the npm registry yet, so `npx readme-film …` will 404 for now. Run it straight from GitHub instead — `npx -y github:averycraftlab/readme-film …` (same commands and flags), or clone the repo and use `node bin/readme-film.js`. Once published, the short `npx readme-film` form works unchanged.


```bash
# Record a URL, local HTML file, or ./readme-film.yaml
npx -y github:averycraftlab/readme-film record http://127.0.0.1:5173

# Scaffold a storyboard from package.json / project shape
npx -y github:averycraftlab/readme-film init

# Film a CLI
npx -y github:averycraftlab/readme-film terminal --cmd "npm test"
```

Outputs land as `demo.gif`, `demo.mp4`, and `poster.png`.

Needs Node 18+, `ffmpeg`, and Chromium (`npx playwright install chromium` if Playwright has not downloaded a browser yet).

## Web demo + CLI demo

| Web app | CLI |
| --- | --- |
| ![Lumen web demo](docs/assets/demo.gif) | ![Lumen CLI demo](docs/assets/cli-demo.gif) |

The frames above are dogfooded from [`examples/web`](examples/web) and [`examples/cli`](examples/cli).

## Themes

`--theme midnight | aurora | paper | obsidian`

| midnight | aurora | paper | obsidian |
| --- | --- | --- | --- |
| Deep indigo studio | Teal-to-violet hero | Warm editorial light | Near-black product film |

Every theme ships the same chrome, cursor, ripple, and caption system. Aurora is the default for `hero-15s`; obsidian is the default for terminal films.

## Storyboard

Write a short YAML or JSON script. Agents can do this too.

```yaml
name: lumen-hero
type: browser
preset: hero-15s
theme: aurora
url: ./index.html
title: Lumen — Today
steps:
  - caption: Meet Lumen — a calmer today view
  - click: "#new-task"
  - type:
      selector: "#new-task"
      text: Film the README in one take
  - click: "#add-task"
  - zoom:
      selector: "#task-list"
      scale: 1.22
  - pause: 0.9
  - zoom:
      scale: 1
  - caption: One command. Studio output.
```

Supported steps: `goto`, `wait`, `click`, `type`, `hover`, `scroll`, `zoom`, `caption`, `pause`, `run`.

Presets: `hero-15s`, `cli-quick`, `mobile-showcase`.

## CLI

```text
readme-film record <url-or-html>
readme-film terminal --cmd "<command>"
readme-film init
```

| Flag | Purpose |
| --- | --- |
| `--theme` | `midnight`, `aurora`, `paper`, `obsidian` |
| `--fps` | Capture frame rate |
| `--width` | Canvas width |
| `--format` | `gif`, `mp4`, or `both` |
| `--out` | Output directory |
| `--script` | Storyboard file |
| `--caption` | Opening caption pill |
| `--no-chrome` | Hide macOS window chrome |

## Agent Skill

```bash
npx skills add averycraftlab/readme-film
```

The skill tells Cursor, Claude Code, Codex, and other coding agents to inspect the repo, write a 10–15s `readme-film.yaml`, run the recorder, visually check `poster.png`, and embed the GIF in `README.md`.

## GitHub Action

```yaml
- uses: averycraftlab/readme-film@v0.1.0
  with:
    script: readme-film.yaml
    out: docs/assets
    theme: aurora
```

The composite action installs Chromium + ffmpeg, regenerates the demo assets, and fails if `demo.gif` or `poster.png` is missing.

## Programmatic API

```js
import { record } from "readme-film";

await record({
  target: "./index.html",
  script: "./readme-film.yaml",
  theme: "aurora",
  outDir: "docs/assets",
});
```

## Why it looks expensive

- Device-scale capture, then Lanczos downscale for crisp type
- macOS traffic lights, rounded window, and a soft studio shadow
- Cursor easing, click ripples, and camera zoom onto the control that just fired
- Palette-optimized GIFs aimed at GitHub's size sweet spot, plus H.264 MP4 and a 2× poster

## License

MIT
