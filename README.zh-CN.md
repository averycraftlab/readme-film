# readme-film

**一条命令，把任意网页应用、移动端界面或 CLI 录制成 15 秒工作室级 README 演示大片。**

![readme-film 桌面端演示](docs/assets/demo.gif)

<p align="center">
  <strong>在线体验页：</strong><a href="https://averycraftlab.github.io/readme-film/">averycraftlab.github.io/readme-film</a> ·
  <strong>生态搭档：</strong><a href="https://github.com/averycraftlab/og-atelier">og-atelier</a>（GitHub 社交头图与发版海报生成器） ·
  <a href="https://github.com/averycraftlab">Avery Craft Lab</a> 出品
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="#零配置快速上手">快速上手</a> ·
  <a href="#为什么选择-readme-film">对比</a> ·
  <a href="#桌面端移动端与终端演示">演示效果</a> ·
  <a href="#分镜脚本">分镜脚本</a> ·
  <a href="#github-action">GitHub Action</a>
</p>

手动录一个好看的 README GIF 往往要反复重录、后期补镜头缩放、加快捷键提示、再手动压缩体积。**`readme-film`** 把整套工作室后期流程收进一条命令：

- **零配置自动出片** — 直接传入 URL 或本地 HTML 文件，自动识别页面交互控件、合成 10–15 秒分镜、录制成片、导出可微调的 `readme-film.yaml` 并输出可直接粘贴的 Markdown 代码。
- **Screen Studio 级物理动效** — 二次贝塞尔曲线弹簧光标、带阴影的 macOS 矢量指针、双环点击波纹、以及聚焦控件的弹簧镜头缩放与平滑回拉。
- **毛玻璃 macOS 快捷键 HUD** — `hotkey: Meta+K` 与 `press: Enter` 自动在窗口右下角弹出精致键帽（`⌘ K`、`↵`）。
- **桌面端、iPhone 真机框与终端一体化** — 支持 macOS 窗口、`frame: mobile` 钛金属 iPhone 边框（`390×844`）及 ANSI 彩色终端录制。
- **GitHub 智能体积预算（`--max-mb`）** — 双通道 `ffmpeg` 调色板编码器自动检测体积，超标时阶梯式微调帧率、色数与分辨率，确保 GIF 清晰且稳稳低于预算（默认 `5 MB`）。
- **艺术指导级工作室背景** — 内置 `mineral`、`slate`、`obsidian`、`paper`、`midnight`、`aurora` 六套主题与双层环境+接触阴影。

---

## 零配置快速上手

> **安装说明：** 包暂未发布至 npm，当前直接通过 GitHub 运行 `npx -y github:averycraftlab/readme-film` 即可。

```bash
# 1. 一键环境自检（Node.js、Playwright Chromium、ffmpeg）
npx -y github:averycraftlab/readme-film doctor

# 2. 零配置直接录制任意网址或本地 HTML
npx -y github:averycraftlab/readme-film https://your-app.com

# 3. 使用 iPhone 真机边框录制移动端网页
npx -y github:averycraftlab/readme-film https://your-app.com --frame mobile --theme paper

# 4. 录制带 ANSI 彩色的命令行演示
npx -y github:averycraftlab/readme-film terminal --cmd "npm test" --theme obsidian

# 5. 安装为 Agent Skill（Claude Code / Cursor / Codex）
npx skills add averycraftlab/readme-film
```

---

## 为什么选择 `readme-film`？

| 能力 | 手动录屏 | Screen Studio (macOS) | VHS (终端) | **`readme-film`** |
| :--- | :---: | :---: | :---: | :---: |
| 传入 URL 零配置自动出片 | ✗ | ✗ | ✗ | **✓** |
| YAML 可复现 / CI 自动更新 | ✗ | ✗ | ✓（仅终端） | **✓（桌面 + 移动 + 终端）** |
| 弹簧光标、双环波纹与镜头缩放 | ✗ | ✓ | ✗ | **✓** |
| 毛玻璃 macOS 快捷键 HUD | ✗ | ✓ | ✗ | **✓** |
| iPhone 钛金属真机框（`frame: mobile`） | ✗ | ✗ | ✗ | **✓** |
| 自动控制 GitHub GIF 体积（`--max-mb`） | ✗ | 手动 | 手动 | **✓ 全自动** |
| Linux / GitHub Actions 无头运行 | ✗ | ✗（仅 macOS） | ✓ | **✓** |
| 开源协议 | 耗时间 | 付费软件 | MIT | **MIT 免费开源** |

---

## 桌面端、移动端与终端演示

### iPhone 真机边框（`frame: mobile`，`390×844`）

<p align="center">
  <img src="docs/assets/mobile-demo.gif" alt="readme-film 移动端演示" width="420" />
</p>

### 工作室终端录制（`type: terminal`）

![readme-film 终端演示](docs/assets/cli-demo.gif)

---

## 分镜脚本

在项目根目录保存 `readme-film.yaml`，运行 `npx -y github:averycraftlab/readme-film` 即可确定性复现：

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
maxMb: 3.5               # GitHub 智能 GIF 体积上限（默认 5 MB）
steps:
  - caption: Meet Lumen — studio demos in one command
  - pause: 0.9
  - click: "#tab-review"
  - click: "#toggle-theme"
  - caption: Spring cursor, keystroke HUD, zero editing
  - hotkey: Meta+K       # 触发 ⌘K 并弹出毛玻璃键帽 HUD
  - zoom:
      selector: "#palette"
      scale: 1.38
      duration: 0.65
  - type:
      selector: "#palette-input"
      text: Ship v0.2.0
      delay: 42
  - press: Enter         # 触发 Enter 并弹出 ↵ 键帽 HUD
  - zoom:
      scale: 1
      duration: 0.55
  - caption: GIF < 3.5 MB · MP4 · 2x Poster — ready for GitHub
  - pause: 1.3
```

## GitHub Action

```yaml
- uses: averycraftlab/readme-film@v0.2.0
  with:
    script: readme-film.yaml
    out: docs/assets
```

## 开源协议

MIT © [Avery Craft Lab](https://github.com/averycraftlab)
