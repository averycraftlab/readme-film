---
name: readme-film
description: Record a studio-grade 15-second README demo GIF/MP4 of a web app, mobile UI, local HTML file, or CLI command with zero-config auto-storyboarding, spring cursor/camera physics, keystroke HUD, iPhone mobile bezel, and automatic GitHub GIF size budgeting.
license: MIT
compatibility: Requires Node.js 18.18+, ffmpeg, and Playwright Chromium or Google Chrome.
---

# readme-film (v0.2.0)

Turn any web app, mobile UI, or CLI into a crisp, Screen Studio-class README demo in one command: curved spring cursor, dual-ring click ripples, spring camera zoom-on-action, frosted-glass macOS keystroke HUD, iPhone bezel (`frame: mobile`), and smart GitHub GIF size budgeting (`--max-mb`).

## When to use

- The user asks for a README GIF, demo video, mobile app clip, or Product Hunt / X launch video
- You just built or polished a web UI or CLI and the README needs a visual demo
- A PR should regenerate `docs/assets/demo.gif` reproducibly

## Workflow

1. **Check environment first (if unsure)**
   ```bash
   npx -y github:averycraftlab/readme-film doctor
   ```

2. **Fastest path — Zero-Config Auto Mode**
   Pass any URL or local HTML file directly. `readme-film` inspects interactive controls, synthesizes a 10–15s storyboard, records `demo.gif` + `demo.mp4` + `poster.png`, saves an editable `readme-film.yaml`, and prints a ready-to-paste Markdown embed:
   ```bash
   npx -y github:averycraftlab/readme-film https://your-app.com --out docs/assets --max-mb 3.5
   # Mobile web app inside an iPhone 390x844 titanium bezel:
   npx -y github:averycraftlab/readme-film ./index.html --frame mobile --theme paper --out docs/assets
   ```

3. **Custom Choreographed Storyboard (`readme-film.yaml`)**
   Customize the generated YAML or author one with `hotkey`, `press`, `zoom`, and `caption` steps:
   ```yaml
   name: hero
   type: browser
   preset: hero-15s
   theme: mineral        # mineral | slate | obsidian | paper | midnight | aurora
   frame: window         # window | mobile | none
   url: ./index.html
   title: My App
   width: 1120
   fps: 16
   maxMb: 3.5
   steps:
     - caption: One-line product hook
     - pause: 0.9
     - click: "#primary-tab"
     - hotkey: Meta+K    # Shows frosted-glass ⌘ K keystroke HUD
     - zoom:
         selector: "#palette"
         scale: 1.38
         duration: 0.65
     - type:
         selector: "#palette-input"
         text: Ship release
         delay: 42
     - press: Enter      # Shows ↵ keystroke HUD
     - zoom:
         scale: 1
         duration: 0.55
     - caption: Studio output under 3.5 MB
     - pause: 1.2
   ```

4. **Record CLI sessions**
   ```bash
   npx -y github:averycraftlab/readme-film terminal --cmd "npm test" --theme obsidian --out docs/assets --basename cli-demo
   ```

5. **Visually verify the output**
   Always inspect `docs/assets/poster.png` and key frames of `docs/assets/demo.gif` before committing to confirm clean framing, zero text overlap, and crisp palette quality.
