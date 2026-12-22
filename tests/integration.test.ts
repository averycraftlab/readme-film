import { mkdtemp, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { record } from "../src/record.js";

const root = path.resolve(".");

describe("end-to-end recording", () => {
  it("records a browser storyboard into gif, mp4, and poster", async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), "readme-film-e2e-web-"));
    const script = path.join(outDir, "story.yaml");
    await writeFile(
      script,
      `
theme: aurora
url: ${path.join(root, "examples/web/index.html")}
title: Lumen
width: 800
fps: 8
steps:
  - caption: Meet Lumen
  - pause: 0.3
  - click: "#new-task"
  - type:
      selector: "#new-task"
      text: Hi
      delay: 20
  - click: "#add-task"
  - pause: 0.3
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
    const poster = await sharp(result.poster).metadata();
    expect(poster.width).toBeGreaterThan(800);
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
