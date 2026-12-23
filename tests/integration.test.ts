import { existsSync } from "node:fs";
import { mkdtemp, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { record } from "../src/record.js";

const root = path.resolve(".");

describe("end-to-end recording", () => {
  it("records a browser storyboard with hotkey HUD into gif, mp4, and poster", async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), "readme-film-e2e-web-"));
    const script = path.join(outDir, "story.yaml");
    await writeFile(
      script,
      `
theme: mineral
url: ${path.join(root, "examples/web/index.html")}
title: Lumen Studio
width: 800
fps: 8
steps:
  - caption: Meet Lumen
  - pause: 0.25
  - click: "#tab-review"
  - hotkey: Meta+K
  - type:
      selector: "#palette-input"
      text: Ship
      delay: 20
  - press: Enter
  - pause: 0.25
`,
    );
    const result = await record({
      script,
      outDir,
      basename: "demo",
      format: "both",
      cwd: root,
      quiet: true,
    });
    expect(result.frames).toBeGreaterThan(8);
    expect((await stat(result.gif!)).size).toBeGreaterThan(1000);
    expect((await stat(result.mp4!)).size).toBeGreaterThan(1000);
    expect((await stat(result.poster)).size).toBeGreaterThan(1000);
    expect(result.markdown).toContain("demo.gif");
    const poster = await sharp(result.poster).metadata();
    expect(poster.width).toBeGreaterThan(800);
  });

  it("auto-generates storyboard and saves readme-film.yaml in zero-config mode", async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), "readme-film-e2e-auto-"));
    const result = await record({
      target: path.join(root, "examples/mobile/index.html"),
      auto: true,
      frame: "mobile",
      theme: "paper",
      width: 600,
      fps: 8,
      format: "gif",
      outDir,
      basename: "auto-demo",
      cwd: root,
      quiet: true,
    });
    expect(result.storyboardPath).toBeTruthy();
    expect(existsSync(result.storyboardPath!)).toBe(true);
    expect((await stat(result.gif!)).size).toBeGreaterThan(1000);
    expect(result.markdown).toContain("auto-demo.gif");
  });

  it("records a terminal command with ANSI output", async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), "readme-film-e2e-cli-"));
    const result = await record({
      command: "node examples/cli/lumen.mjs status",
      outDir,
      basename: "cli-demo",
      format: "both",
      theme: "obsidian",
      width: 800,
      fps: 8,
      cwd: root,
      quiet: true,
      caption: "CLI demo",
    });
    expect(result.frames).toBeGreaterThan(8);
    expect((await stat(result.gif!)).size).toBeGreaterThan(1000);
    expect((await stat(result.mp4!)).size).toBeGreaterThan(1000);
    expect((await stat(result.poster)).size).toBeGreaterThan(1000);
  });
});
