import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { autoStoryboard, serializeStoryboardYaml } from "../src/auto.js";
import { parseArgv } from "../src/cli.js";
import { formatDoctorReport, runDoctor } from "../src/doctor.js";
import { encodeGifWithinBudget, hasFfmpeg } from "../src/encode/export.js";
import { composeFrame, solidContent } from "../src/render/compositor.js";
import { computeLayout } from "../src/render/layout.js";
import { parseStoryboardText } from "../src/storyboard/parse.js";
import { getTheme } from "../src/themes.js";
import { formatKeyLabel, quadBezier, springEase } from "../src/util.js";

describe("v0.2.0 product craft upgrades", () => {
  it("supports zero-config URL/file CLI parsing and new v0.2 flags", () => {
    const zero = parseArgv(["https://example.com", "--frame", "mobile", "--max-mb", "3.5", "--no-hud"]);
    expect(zero.command).toBe("auto");
    expect(zero.target).toBe("https://example.com");
    expect(zero.options).toMatchObject({
      auto: true,
      frame: "mobile",
      maxMb: 3.5,
      keystrokeHud: false,
    });

    const explicitAuto = parseArgv(["auto", "./index.html", "--theme", "mineral"]);
    expect(explicitAuto.command).toBe("auto");
    expect(explicitAuto.target).toBe("./index.html");
    expect(explicitAuto.options.theme).toBe("mineral");

    const doc = parseArgv(["doctor"]);
    expect(doc.command).toBe("doctor");
  });

  it("synthesizes auto storyboard with command palette hotkey and round-trips YAML", () => {
    const steps = autoStoryboard(
      {
        title: "Lumen Studio",
        heading: "Release v0.2.0",
        buttons: [{ selector: "#ship", label: "Ship" }],
        tabs: [
          { selector: "#tab-all", label: "All" },
          { selector: "#tab-review", label: "In Review" },
        ],
        inputs: [{ selector: "#search", label: "Search" }],
        toggles: [{ selector: "#toggle", label: "Auto" }],
        links: [],
        hasCommandPalette: true,
      },
      "Zero-config demo",
    );

    expect(steps.some((s) => s.kind === "type")).toBe(true);
    expect(steps.some((s) => s.kind === "zoom" && s.scale > 1.3)).toBe(true);
    expect(steps.some((s) => s.kind === "hotkey" && s.keys.join("+") === "Meta+K")).toBe(true);

    const yaml = serializeStoryboardYaml({
      name: "lumen-auto",
      type: "browser",
      theme: "mineral",
      url: "./index.html",
      title: "Lumen Studio",
      width: 1120,
      fps: 16,
      chrome: true,
      maxMb: 4,
      steps,
    });
    const parsed = parseStoryboardText(yaml);
    expect(parsed.theme).toBe("mineral");
    expect(parsed.maxMb).toBe(4);
    expect(parsed.steps.some((s) => s.kind === "hotkey")).toBe(true);
  });

  it("composes mobile bezel frame (390x844) and frosted-glass keystroke HUD", async () => {
    const layout = computeLayout({ width: 680, chrome: true, frame: "mobile", kind: "browser", scale: 1 });
    expect(layout.mobile).toBe(true);
    expect(layout.contentWidth).toBe(390);
    expect(layout.contentHeight).toBe(844);
    expect(layout.bezel).toBeGreaterThan(0);

    const content = await solidContent(layout, "#f8fafc");
    const frame = await composeFrame({
      content,
      layout,
      theme: getTheme("paper"),
      chrome: true,
      title: "Lumen Mobile",
      kind: "browser",
      mobile: true,
      cursor: { x: 195, y: 420, visible: true, pressed: true },
      ripple: { x: 195, y: 420, progress: 0.45 },
      caption: { text: "Mobile studio frame", position: "bottom", opacity: 1 },
      keystroke: { keys: ["Meta", "K"], opacity: 1 },
      camera: { scale: 1, cx: 195, cy: 422 },
    });
    const meta = await sharp(frame).metadata();
    expect(meta.width).toBe(layout.canvasWidth);
    expect(meta.height).toBe(layout.canvasHeight);
    expect(meta.format).toBe("png");
  });

  it("enforces --max-mb GIF size budget with progressive tuning", async () => {
    expect(await hasFfmpeg()).toBe(true);
    const dir = await mkdtemp(path.join(os.tmpdir(), "readme-film-budget-"));
    for (let i = 0; i < 6; i += 1) {
      await sharp({
        create: { width: 480, height: 300, channels: 3, background: { r: 30 + i * 25, g: 50, b: 120 } },
      })
        .png()
        .toFile(path.join(dir, `frame-${String(i).padStart(4, "0")}.png`));
    }
    const out = path.join(dir, "budget.gif");
    const result = await encodeGifWithinBudget(dir, 16, 480, out, 5);
    expect(result.withinBudget).toBe(true);
    expect(result.bytes).toBeGreaterThan(100);
    expect(result.bytes).toBeLessThanOrEqual(5 * 1024 * 1024);
  });

  it("runs doctor diagnostics and formats readable output", () => {
    const report = runDoctor();
    expect(report.checks.map((c) => c.name)).toEqual(["Node.js", "Playwright Chromium", "ffmpeg"]);
    expect(report.ok).toBe(true);
    const text = formatDoctorReport(report);
    expect(text).toContain("✓ Node.js");
    expect(text).toContain("✓ Playwright Chromium");
    expect(text).toContain("✓ ffmpeg");
  });

  it("computes smooth spring easing, curved bezier paths, and macOS key symbols", () => {
    expect(springEase(0)).toBe(0);
    expect(springEase(1)).toBe(1);
    expect(springEase(0.5)).toBeGreaterThan(0.5);
    const mid = quadBezier({ x: 0, y: 0 }, { x: 50, y: 30 }, { x: 100, y: 0 }, 0.5);
    expect(mid.x).toBeCloseTo(50, 5);
    expect(mid.y).toBeCloseTo(15, 5);
    expect(formatKeyLabel("Meta")).toBe("⌘");
    expect(formatKeyLabel("Enter")).toBe("↵");
    expect(formatKeyLabel("k")).toBe("K");
  });
});
