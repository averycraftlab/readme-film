import { readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import YAML from "yaml";
import { describe, expect, it } from "vitest";
import {
  buildEmbedMarkdown,
  composeFrame,
  computeLayout,
  getTheme,
  normalizeFrameKind,
  parseArgv,
  parseFormats,
  parseStoryboardText,
  record,
  scorePosterFrame,
} from "../src/index.js";
import { solidContent } from "../src/render/compositor.js";

describe("v0.3.0 — Action, Auto-Zoom Spotlight, Dual-Theme & Multi-Format", () => {
  it("validates action.yml composite schema, inputs, and outputs", async () => {
    const raw = await readFile(path.resolve(process.cwd(), "action.yml"), "utf8");
    const doc = YAML.parse(raw) as {
      name: string;
      inputs: Record<string, { default?: string }>;
      outputs: Record<string, { value: string }>;
      runs: { using: string; steps: unknown[] };
    };

    expect(doc.runs.using).toBe("composite");
    expect(Array.isArray(doc.runs.steps)).toBe(true);
    expect(doc.runs.steps.length).toBeGreaterThanOrEqual(5);

    const requiredInputs = [
      "url",
      "config",
      "out",
      "formats",
      "frame",
      "theme",
      "dual-theme",
      "auto-zoom",
      "max-mb",
      "commit",
      "commit-message",
      "node-version",
    ];
    for (const key of requiredInputs) {
      expect(doc.inputs[key], `missing input ${key}`).toBeDefined();
    }
    expect(doc.inputs.out?.default).toBe("docs/assets/demo.gif");
    expect(doc.inputs["auto-zoom"]?.default).toBe("true");
    expect(doc.inputs["max-mb"]?.default).toBe("4.5");

    const requiredOutputs = ["gif-path", "mp4-path", "webm-path", "size-kb", "embed-markdown"];
    for (const key of requiredOutputs) {
      expect(doc.outputs[key], `missing output ${key}`).toBeDefined();
      expect(doc.outputs[key]?.value).toContain("steps.record.outputs.");
    }
  });

  it("parses v0.3.0 CLI flags: auto-zoom, spotlight, dual-theme, multi-format, frame aliases, smart --out", () => {
    const parsed = parseArgv([
      "https://example.com",
      "--auto-zoom",
      "--zoom-scale",
      "1.45",
      "--spotlight",
      "--dual-theme",
      "--format",
      "gif,mp4,webm",
      "--frame",
      "macos",
      "--theme",
      "auto",
      "--embed",
      "--out",
      "docs/assets/hero.gif",
    ]);

    expect(parsed.target).toBe("https://example.com");
    expect(parsed.options.autoZoom).toBe(true);
    expect(parsed.options.zoomScale).toBe(1.45);
    expect(parsed.options.spotlight).toBe(true);
    expect(parsed.options.dualTheme).toBe(true);
    expect(parsed.options.formats).toEqual(["gif", "mp4", "webm"]);
    expect(parsed.options.frame).toBe("window");
    expect(parsed.options.theme).toBe("auto");
    expect(parsed.options.embed).toBe(true);
    expect(parsed.options.outDir).toBe("docs/assets");
    expect(parsed.options.basename).toBe("hero");

    const disabled = parseArgv(["--no-auto-zoom", "--frame", "minimal"]);
    expect(disabled.options.autoZoom).toBe(false);
    expect(disabled.options.frame).toBe("none");

    expect(normalizeFrameKind("browser")).toBe("window");
    expect(normalizeFrameKind("mobile")).toBe("mobile");
    expect(parseFormats("both")).toEqual(["gif", "mp4"]);
    expect(parseFormats("webm,gif")).toEqual(["webm", "gif"]);
  });

  it("parses camera.autoZoom, camera.spotlight, and per-step zoom in YAML storyboards", () => {
    const yaml = `
name: zoom-test
theme: auto
frame: macos
dualTheme: true
formats: [gif, webm]
camera:
  autoZoom: true
  zoomScale: 1.42
  spotlight: true
  holdSeconds: 0.4
steps:
  - click: "#btn"
    zoom: 1.5
  - type:
      selector: "#q"
      text: "hello"
      zoom:
        scale: 1.35
        spotlight: true
  - zoom:
      selector: "#card"
      scale: 1.4
      spotlight: true
      hold: 0.5
      return: true
`;
    const board = parseStoryboardText(yaml);
    expect(board.camera?.autoZoom).toBe(true);
    expect(board.camera?.zoomScale).toBe(1.42);
    expect(board.camera?.spotlight).toBe(true);
    expect(board.dualTheme).toBe(true);
    expect(board.formats).toEqual(["gif", "webm"]);
    expect(board.steps[0]).toMatchObject({ kind: "click", selector: "#btn", zoom: 1.5 });
    expect(board.steps[1]).toMatchObject({ kind: "type", selector: "#q", zoom: { scale: 1.35, spotlight: true } });
    expect(board.steps[2]).toMatchObject({ kind: "zoom", selector: "#card", spotlight: true, hold: 0.5, return: true });
  });

  it("generates GitHub-native <picture> embed for dual-theme and clean snippets for single assets", () => {
    const cwd = "/repo";
    const dual = buildEmbedMarkdown({
      alt: "My App Demo",
      lightGif: "/repo/docs/assets/demo-light.gif",
      darkGif: "/repo/docs/assets/demo-dark.gif",
      cwd,
    });
    expect(dual).toContain("<picture>");
    expect(dual).toContain('(prefers-color-scheme: dark)" srcset="./docs/assets/demo-dark.gif"');
    expect(dual).toContain('(prefers-color-scheme: light)" srcset="./docs/assets/demo-light.gif"');
    expect(dual).toContain('<img alt="My App Demo" src="./docs/assets/demo-light.gif" />');

    const single = buildEmbedMarkdown({
      alt: "Demo",
      gif: "/repo/docs/assets/demo.gif",
      cwd,
    });
    expect(single).toBe("![Demo](./docs/assets/demo.gif)");

    const mp4Only = buildEmbedMarkdown({
      alt: "Video",
      mp4: "/repo/docs/assets/demo.mp4",
      poster: "/repo/docs/assets/poster.png",
      cwd,
    });
    expect(mp4Only).toContain("<video ");
    expect(mp4Only).toContain('poster="./docs/assets/poster.png"');
  });

  it("prefers unzoomed full-composition hero frames over mid-zoom cropped frames for static posters", () => {
    const zoomedMidFrame = scorePosterFrame({
      scale: 1.42,
      captionOpacity: 1,
      posterBoost: 0.25,
      frameIndex: 130,
    });
    const unzoomedHeroFrame = scorePosterFrame({
      scale: 1.0,
      captionOpacity: 1,
      posterBoost: 0,
      frameIndex: 170,
    });
    const earlyUnzoomedFrame = scorePosterFrame({
      scale: 1.0,
      captionOpacity: 1,
      posterBoost: 0,
      frameIndex: 20,
    });
    expect(unzoomedHeroFrame).toBeGreaterThan(zoomedMidFrame);
    expect(earlyUnzoomedFrame).toBeGreaterThan(zoomedMidFrame);
    expect(unzoomedHeroFrame).toBeGreaterThan(earlyUnzoomedFrame);
  });

  it("renders focus spotlight overlay during zoomed frames without errors", async () => {
    const layout = computeLayout({ width: 720, chrome: true, frame: "window", kind: "browser", scale: 1 });
    const theme = getTheme("mineral");
    const content = await solidContent(layout, "#f1f5f9");

    const plain = await composeFrame({
      content,
      layout,
      theme,
      chrome: true,
      title: "Spotlight Test",
      kind: "browser",
      cursor: { x: 240, y: 180, visible: true, pressed: false },
      camera: { scale: 1.4, cx: 240, cy: 180, spotlight: 0 },
    });

    const lit = await composeFrame({
      content,
      layout,
      theme,
      chrome: true,
      title: "Spotlight Test",
      kind: "browser",
      cursor: { x: 240, y: 180, visible: true, pressed: false },
      camera: {
        scale: 1.4,
        cx: 240,
        cy: 180,
        spotlight: 0.36,
        focusRect: { x: 180, y: 150, width: 120, height: 60 },
      },
    });

    expect(lit.length).toBeGreaterThan(2000);
    expect(lit.equals(plain)).toBe(false);
  });

  it(
    "records dual-theme + auto-zoom + spotlight + webm + github-output end-to-end",
    async () => {
      const tmp = path.join(os.tmpdir(), `rf-v030-${Date.now()}`);
      await rm(tmp, { recursive: true, force: true });
      const htmlPath = path.join(tmp, "app.html");
      const outDir = path.join(tmp, "out");
      const ghOut = path.join(tmp, "github-output.txt");

      const html = `<!doctype html><html><head><title>Dual App</title><style>
        body { margin:0; padding:32px; font-family:sans-serif; background:#fff; color:#111; }
        @media (prefers-color-scheme: dark) { body { background:#0b0f17; color:#f8fafc; } }
        button { padding:10px 18px; border-radius:8px; background:#2563eb; color:#fff; border:0; }
      </style></head><body><h1>Dual App</h1><button id="go" onclick="this.textContent='Clicked!'">Run</button></body></html>`;

      const { mkdir } = await import("node:fs/promises");
      await mkdir(tmp, { recursive: true });
      await writeFile(htmlPath, html, "utf8");
      await writeFile(ghOut, "", "utf8");

      const yamlPath = path.join(tmp, "film.yaml");
      await writeFile(
        yamlPath,
        `name: dual-e2e
url: ./app.html
width: 640
fps: 10
camera:
  autoZoom: true
  zoomScale: 1.32
  spotlight: true
steps:
  - click: "#go"
  - pause: 0.2
`,
        "utf8",
      );

      try {
        const res = await record({
          script: yamlPath,
          outDir,
          basename: "hero",
          formats: ["gif", "webm"],
          dualTheme: true,
          githubOutput: ghOut,
          cwd: tmp,
          quiet: true,
        });

        expect(res.dualTheme).toBe(true);
        expect(res.light?.gif).toBeDefined();
        expect(res.dark?.gif).toBeDefined();
        expect(res.light?.webm).toBeDefined();
        expect(res.dark?.webm).toBeDefined();
        expect((await stat(res.light!.gif!)).size).toBeGreaterThan(500);
        expect((await stat(res.dark!.gif!)).size).toBeGreaterThan(500);
        expect((await stat(res.light!.webm!)).size).toBeGreaterThan(500);
        expect((await stat(res.dark!.webm!)).size).toBeGreaterThan(500);
        expect(res.embedMarkdown).toContain("<picture>");
        expect(res.embedMarkdown).toContain("hero-dark.gif");
        expect(res.embedMarkdown).toContain("hero-light.gif");

        const ghText = await readFile(ghOut, "utf8");
        expect(ghText).toContain("gif-path=out/hero-light.gif");
        expect(ghText).toContain("webm-path=out/hero-light.webm");
        expect(ghText).toContain("embed-markdown<<");
      } finally {
        await rm(tmp, { recursive: true, force: true });
      }
    },
    60_000,
  );
});
