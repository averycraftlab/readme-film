# readme-film

**一条命令，把任意网页或 CLI 变成 15 秒工作室级 README 演示。**

![readme-film 网页演示](docs/assets/demo.gif)

<p align="center">
  **展示页：** [averycraftlab.github.io/readme-film](https://averycraftlab.github.io/readme-film/) · **搭配使用：** [og-atelier](https://github.com/averycraftlab/og-atelier) —— 一键生成工作室级 Open Graph 卡片与 GitHub 社交预览图 · [Avery Craft Lab](https://github.com/averycraftlab) 出品
</p>

<p align="center">
  <a href="README.md">English</a>
  ·
  <a href="#快速开始">快速开始</a>
  ·
  <a href="#分镜脚本">分镜脚本</a>
  ·
  <a href="#github-action">GitHub Action</a>
</p>

自己录 README GIF，通常要花很久：构图、光标、缩放、字幕、压缩。`readme-film` 把这些收成一次成片：macOS 窗口外框、动画光标和点击波纹、动作时平滑推进、字幕胶囊，以及适合 GitHub 的体积。

```bash
npx -y github:averycraftlab/readme-film
npx skills add averycraftlab/readme-film
```

## 快速开始

> **安装说明：** `readme-film` 暂未发布到 npm，目前直接 `npx readme-film …` 会 404。请先从 GitHub 运行：`npx -y github:averycraftlab/readme-film …`（命令和参数相同），或克隆仓库后使用 `node bin/readme-film.js`。发布到 npm 后即可直接使用 `npx readme-film`。


```bash
# 录制网址、本地 HTML，或当前目录的 ./readme-film.yaml
npx -y github:averycraftlab/readme-film record http://127.0.0.1:5173

# 根据 package.json / 项目结构生成分镜
npx -y github:averycraftlab/readme-film init

# 录一段 CLI
npx -y github:averycraftlab/readme-film terminal --cmd "npm test"
```

默认输出 `demo.gif`、`demo.mp4` 和 `poster.png`。

需要 Node 18+、`ffmpeg`，以及 Chromium（如果 Playwright 还没装浏览器，运行 `npx playwright install chromium`）。

## 网页演示 + CLI 演示

| 网页应用 | 命令行 |
| --- | --- |
| ![Lumen 网页演示](docs/assets/demo.gif) | ![Lumen CLI 演示](docs/assets/cli-demo.gif) |

上面的画面来自仓库里的 [`examples/web`](examples/web) 和 [`examples/cli`](examples/cli)，由 `readme-film` 自己录出。

## 主题

`--theme midnight | aurora | paper | obsidian`

| midnight | aurora | paper | obsidian |
| --- | --- | --- | --- |
| 深靛蓝工作室 | 青绿到紫罗兰的主视觉 | 暖色纸面 | 接近纯黑的产品片 |

四种主题共用同一套窗口外框、光标、波纹和字幕。`hero-15s` 默认 aurora，终端成片默认 obsidian。

## 分镜脚本

用很短的 YAML / JSON 描述 10–15 秒演示，人和编程助手都能写。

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

支持的步骤：`goto`、`wait`、`click`、`type`、`hover`、`scroll`、`zoom`、`caption`、`pause`、`run`。

预设：`hero-15s`、`cli-quick`、`mobile-showcase`。

## 命令行

```text
readme-film record <url-or-html>
readme-film terminal --cmd "<command>"
readme-film init
```

| 参数 | 作用 |
| --- | --- |
| `--theme` | `midnight`、`aurora`、`paper`、`obsidian` |
| `--fps` | 采集帧率 |
| `--width` | 画布宽度 |
| `--format` | `gif`、`mp4` 或 `both` |
| `--out` | 输出目录 |
| `--script` | 分镜文件 |
| `--caption` | 开场字幕 |
| `--no-chrome` | 隐藏 macOS 窗口外框 |

## Agent Skill

```bash
npx skills add averycraftlab/readme-film
```

Skill 会指导 Cursor、Claude Code、Codex 等编程助手：先看仓库，再写一段 10–15 秒的 `readme-film.yaml`，运行录制，检查 `poster.png`，最后把 GIF 嵌进 `README.md`。

## GitHub Action

```yaml
- uses: averycraftlab/readme-film@v0.1.0
  with:
    script: readme-film.yaml
    out: docs/assets
    theme: aurora
```

这个 composite action 会安装 Chromium 和 ffmpeg，重新生成演示素材；如果缺少 `demo.gif` 或 `poster.png`，任务会失败。

## 为什么看起来像成片

- 按设备像素采集，再用 Lanczos 缩小，文字更利落
- macOS 红绿灯、圆角窗口和柔和投影
- 光标缓动、点击波纹，以及对准刚操作控件的镜头推进
- 面向 GitHub 体积的调色 GIF，外加 H.264 MP4 和 2× 海报帧

## 许可证

MIT
