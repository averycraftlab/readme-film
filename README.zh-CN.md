<div align="center">

# readme-film

**一行命令或一个 GitHub Action，自动录制 Screen Studio 级 README 演示视频——永不过时。**

[![CI](https://github.com/averycraftlab/readme-film/actions/workflows/ci.yml/badge.svg)](https://github.com/averycraftlab/readme-film/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/averycraftlab/readme-film?color=0ea5e9)](https://github.com/averycraftlab/readme-film/releases/tag/v0.4.0)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![在线工作室](https://img.shields.io/badge/playground-live-10b981)](https://averycraftlab.github.io/readme-film/)

[交互式在线工作室](https://averycraftlab.github.io/readme-film/) · [GitHub Action](#2-6-行-github-action演示永不过时) · [双主题适配](#3-双主题-picture-自动录制) · [English](./README.md)

<br />

![readme-film v0.4.0 演示](./docs/assets/demo.gif)

</div>

---

每个开源项目 README 都需要一段精致的 15 秒演示，但手动录屏两周后就会过时。

**`readme-film`** 把任意 Web 应用、本地 HTML 或终端 CLI 一键渲染为工作室级演示：**Screen Studio 风格自动缩放（Auto-Zoom）**、**羽化聚焦聚光灯（Spotlight）**、**弹簧曲线光标与涟漪**、**毛玻璃快捷键 HUD**、**浅色/深色双主题 `<picture>` 自动录制**，以及可嵌入 CI 的 **GitHub Action**。

---

## 效果对比：原始录屏 vs. readme-film

![原始录屏 vs. readme-film 一行命令效果对比](./docs/assets/before-after.png)

---

## 三种最快上手方式

### 1. 一行 CLI（零配置）

```bash
# 录制线上页面：自动缩放 + 聚光灯 + 清理 Cookie/客服浮窗 + 自动写入 README
npx -y github:averycraftlab/readme-film https://your-app.com --auto-zoom --spotlight --clean --inject README.md

# 一键拉起本地开发服务器录制，录完自动清理整个进程组
npx -y github:averycraftlab/readme-film http://127.0.0.1:5173 --serve "npm run dev" --wait-for "#app" --clean

# 扫描页面自动生成可编辑分镜，并用 --fast 草稿模式 2 秒快速迭代
npx -y github:averycraftlab/readme-film init --from http://127.0.0.1:5173 --serve "npm run dev"
npx -y github:averycraftlab/readme-film --fast
```

自动探索页面交互元素、录制工作室级动画、按体积预算压缩 GIF、导出可编辑 `readme-film.yaml`，并输出可直接粘贴的 README 代码。

### 2. 6 行 GitHub Action（演示永不过时）

在仓库中加入 `.github/workflows/readme-film.yml`，每次 push 或发版自动刷新 README 演示：

```yaml
- uses: averycraftlab/readme-film@v1
  with:
    url: https://your-app.com # 或 config: readme-film.yaml
    out: docs/assets/demo.gif
    auto-zoom: "true"
    serve: "npm run dev"        # 可选：自动启动并安全回收本地开发服务器
    clean: "true"               # 等待字体加载、自动关闭 Cookie 横幅与客服浮窗
    inject-readme: README.md    # 幂等更新 <!-- readme-film:start/end --> 标记区
    commit: "true"
```

支持导出 `gif-path`、`mp4-path`、`webm-path`、`size-kb`、`embed-markdown` 五个标准 Action Outputs。

### 3. 双主题 `<picture>` 自动录制

> **下方即为实时效果**（由 `--dual-theme` 自动生成）——切换 GitHub 浅色/深色外观即可看到动图自动适配：

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/dual-dark.gif" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/dual-light.gif" />
  <img alt="Pulse API — 双主题自适应演示" src="./docs/assets/dual-light.gif" />
</picture>

一次运行分别在浅色和深色 `prefers-color-scheme` 下录制，自动生成 GitHub 原生深浅色自适应 `<picture>` 代码：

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

## 工具对比

| 能力 | **readme-film** | Screen Studio | VHS | OBS / 手动录屏 |
| --- | :---: | :---: | :---: | :---: |
| Web 应用 + 移动端 + 终端 CLI | **全部支持** | 桌面录屏 | 仅 CLI | 手动 |
| 自动缩放 + 聚光灯聚焦 | **支持（可脚本化）** | 支持（GUI） | 不支持 | 不支持 |
| 开箱即用 GitHub Action | **支持（`@v1`）** | 不支持 | 需自行配置 | 不支持 |
| 浅/深双主题 `<picture>` 导出 | **一行参数** | 不支持 | 不支持 | 需录两次 |
| GIF + MP4 + WebM + 2x 封面 | **一次导出** | MP4/GIF | GIF/MP4/WebM | 手动转码 |
| GitHub GIF 体积自动预算 | **支持（`--max-mb`）** | 手动 | 手动 | 手动 |

---

## Agent Skill

```bash
npx skills add averycraftlab/readme-film
```

---

## 许可证

MIT © [Avery Craft Lab](https://github.com/averycraftlab)
