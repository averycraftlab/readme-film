import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { composeFrame, solidContent } from "../src/render/compositor.js";
import { computeLayout, mapContentPoint } from "../src/render/layout.js";
import { getTheme } from "../src/themes.js";
import { ansiToHtml, stripAnsi } from "../src/capture/ansi.js";

describe("frame composition", () => {
  it("builds an even studio canvas with chrome, cursor, and caption", async () => {
    const layout = computeLayout({ width: 960, chrome: true, kind: "browser", scale: 1 });
    expect(layout.canvasWidth % 2).toBe(0);
    expect(layout.canvasHeight % 2).toBe(0);
    const content = await solidContent(layout, "#dbeafe");
    const frame = await composeFrame({
      content,
      layout,
      theme: getTheme("aurora"),
      chrome: true,
      title: "Lumen — Today",
      kind: "browser",
      cursor: { x: 120, y: 80, visible: true, pressed: false },
      ripple: { x: 120, y: 80, progress: 0.4 },
      caption: { text: "Meet Lumen", position: "bottom", opacity: 1 },
      camera: { scale: 1, cx: layout.contentWidth / 2, cy: layout.contentHeight / 2 },
    });
    const meta = await sharp(frame).metadata();
    expect(meta.width).toBe(layout.canvasWidth);
    expect(meta.height).toBe(layout.canvasHeight);
    expect(meta.format).toBe("png");
  });

  it("maps cursor coordinates through a zoom camera", () => {
    const layout = computeLayout({ width: 1000, chrome: true, kind: "browser", scale: 1 });
    const mapped = mapContentPoint(layout.contentWidth / 2, layout.contentHeight / 2, {
      scale: 1.4,
      cx: layout.contentWidth / 2,
      cy: layout.contentHeight / 2,
    }, layout);
    expect(mapped.x).toBeCloseTo(layout.contentX + layout.contentWidth / 2, 5);
    expect(mapped.y).toBeCloseTo(layout.contentY + layout.contentHeight / 2, 5);
  });
});

describe("ANSI rendering", () => {
  it("converts color codes into HTML spans", () => {
    const html = ansiToHtml("\u001b[32mready\u001b[0m");
    expect(html).toContain("ready");
    expect(html).toContain("color:");
    expect(stripAnsi("\u001b[1;36mlumen\u001b[0m")).toBe("lumen");
  });
});
