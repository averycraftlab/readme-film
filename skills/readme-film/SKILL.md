---
name: readme-film
description: Record Screen Studio-grade README demos (web apps, mobile web, terminal CLIs) with auto-zoom, focus spotlight, dual-theme light/dark <picture> embeds, multi-format GIF/MP4/WebM output, and a drop-in GitHub Action.
---

# readme-film (v0.4.0)

Use `readme-film` whenever a repository needs a polished, deterministic README demo without manual screen recording.

## Quick Commands

### Zero-config web demo with auto-zoom & spotlight
```bash
npx -y github:averycraftlab/readme-film https://your-app.com \
  --auto-zoom --spotlight --max-mb 3.5 --out docs/assets/demo.gif --embed
```

### Dual-theme light/dark recording + GitHub `<picture>` embed
```bash
npx -y github:averycraftlab/readme-film https://your-app.com \
  --dual-theme --auto-zoom --format gif,mp4,webm --out docs/assets/demo.gif --embed
```

### Mobile iPhone bezel demo
```bash
npx -y github:averycraftlab/readme-film ./index.html \
  --frame mobile --theme paper --spotlight --out docs/assets/mobile-demo.gif
```

### Terminal CLI demo
```bash
npx -y github:averycraftlab/readme-film terminal \
  --cmd "npx vitest run" --theme obsidian --out docs/assets/cli-demo.gif
```

## Drop-in GitHub Action

Add `.github/workflows/readme-film.yml` to keep README demos fresh automatically:

```yaml
- uses: averycraftlab/readme-film@v1
  with:
    url: https://your-app.com # or config: readme-film.yaml
    out: docs/assets/demo.gif
    formats: gif,mp4
    frame: macos
    theme: auto
    dual-theme: "false"
    auto-zoom: "true"
    spotlight: "true"
    max-mb: "4.5"
    commit: "true"
```

### Local dev server orchestration + page hygiene + README auto-inject
```bash
npx -y github:averycraftlab/readme-film http://127.0.0.1:5173 \
  --serve "npm run dev" --wait-for "#app" --clean --hide ".dev-toolbar" \
  --auto-zoom --spotlight --inject README.md
```

### Smart storyboard discovery + rapid iteration
```bash
npx -y github:averycraftlab/readme-film init --from http://127.0.0.1:5173 --serve "npm run dev"
npx -y github:averycraftlab/readme-film --dry-run
npx -y github:averycraftlab/readme-film --fast
```

## Storyboard YAML Highlights

- `camera.autoZoom`: `true` to smoothly spring-zoom into clicked/typed elements.
- `camera.zoomScale`: zoom factor `1.05`–`2.2` (default `1.36`).
- `camera.spotlight`: `true` for a subtle feathered vignette outside the focused target.
- Per-step `zoom`: override on any `click`, `type`, or explicit `zoom` step (`zoom: false`, `zoom: 1.45`, or `{ scale, spotlight, hold, return }`).
- `dualTheme: true` and `formats: [gif, mp4, webm]`.
- `serve: { command, url, readySelector, timeoutMs }`: built-in dev server lifecycle with clean process-group teardown.
- `capture: { clean: true, hide: [".dev-toolbar"], waitFor: "#app" }`: real-world page hygiene before frame 0.
