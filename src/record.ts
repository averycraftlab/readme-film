import { existsSync } from "node:fs";
import { readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Page } from "playwright";
import { autoStoryboard, discoverPage } from "./auto.js";
import { openPage, screenshotPage, selectorCenter } from "./capture/browser.js";
import { serveTarget } from "./capture/server.js";
import { outputLines, runCommand, terminalDocument, terminalInnerHtml, type TerminalLine } from "./capture/terminal.js";
import { downscaleFrame, composeFrame } from "./render/compositor.js";
import { computeLayout } from "./render/layout.js";
import { encodeGifFallback, encodeGifFfmpeg, encodeMp4, hasFfmpeg, writePoster } from "./encode/export.js";
import { loadStoryboard } from "./storyboard/parse.js";
import { applyPreset } from "./storyboard/presets.js";
import { getTheme } from "./themes.js";
import type {
  CameraState,
  CaptionState,
  CursorState,
  Layout,
  RecordOptions,
  RecordResult,
  RippleState,
  Step,
  Storyboard,
  Theme,
} from "./types.js";
import {
  FilmError,
  clamp,
  easeInOutCubic,
  easeOutCubic,
  ensureDir,
  isHttpUrl,
  lerp,
  log,
  mulberry32,
  resetDir,
  resolveFrom,
} from "./util.js";
import { stat } from "node:fs/promises";

interface Visual {
  content: Buffer;
  cursor: CursorState;
  ripple: RippleState | null;
  caption: CaptionState | null;
  camera: CameraState;
}

class FrameWriter {
  frames: string[] = [];
  posterSource: string | undefined;
  posterScore = -1;

  constructor(
    private readonly dir: string,
    private readonly layout: Layout,
    private readonly theme: Theme,
    private readonly chrome: boolean,
    private title: string,
    private readonly kind: Storyboard["type"],
    private readonly mobile: boolean,
  ) {}

  setTitle(title: string): void {
    this.title = title.slice(0, 64);
  }

  async push(visual: Visual, posterBoost = 0): Promise<void> {
    const hi = await composeFrame({
      content: visual.content,
      layout: this.layout,
      theme: this.theme,
      chrome: this.chrome,
      title: this.title,
      kind: this.kind,
      mobile: this.mobile,
      cursor: visual.cursor,
      ripple: visual.ripple,
      caption: visual.caption,
      camera: visual.camera,
    });
    const lo = await downscaleFrame(hi, this.layout);
    const index = this.frames.length;
    const file = path.join(this.dir, `frame-${String(index).padStart(4, "0")}.png`);
    await writeFile(file, lo);
    this.frames.push(file);
    const captionScore = visual.caption?.opacity ?? 0;
    const progress = this.frames.length / 240;
    const score = captionScore + posterBoost + progress + (visual.camera.scale > 1.05 ? 0.15 : 0);
    if (score >= this.posterScore) {
      this.posterScore = score;
      const posterHi = path.join(this.dir, "poster-source.png");
      await writeFile(posterHi, hi);
      this.posterSource = posterHi;
    }
  }

  async hold(visual: Visual, frames: number, posterBoost = 0): Promise<void> {
    const count = Math.max(1, frames);
    await this.push(visual, posterBoost);
    const last = this.frames[this.frames.length - 1];
    if (!last) return;
    const bytes = await import("node:fs/promises").then((fs) => fs.readFile(last));
    for (let i = 1; i < count; i += 1) {
      const file = path.join(this.dir, `frame-${String(this.frames.length).padStart(4, "0")}.png`);
      await writeFile(file, bytes);
      this.frames.push(file);
    }
  }
}

function framesFor(seconds: number, fps: number): number {
  return Math.max(1, Math.round(seconds * fps));
}

async function resolveBoard(options: RecordOptions, cwd: string): Promise<Storyboard> {
  let board: Storyboard;
  if (options.script) {
    board = await loadStoryboard(resolveFrom(cwd, options.script));
  } else {
    board = {
      type: options.command ? "terminal" : "browser",
      theme: options.theme ?? (options.command ? "obsidian" : "midnight"),
      width: options.width ?? 1120,
      fps: options.fps ?? 16,
      chrome: options.chrome ?? true,
      steps: [],
    };
  }
  if (options.preset) board = applyPreset(board, options.preset);
  if (options.theme) board.theme = options.theme;
  if (options.fps) board.fps = options.fps;
  if (options.width) board.width = options.width;
  if (options.chrome === false) board.chrome = false;
  if (options.caption) board.caption = options.caption;
  if (options.command) board.type = "terminal";
  if (options.target && !board.url) board.url = options.target;
  board.fps = clamp(board.fps, 8, 30);
  board.width = clamp(board.width, 640, 1600);
  return board;
}

async function animateCursor(
  writer: FrameWriter,
  visual: Visual,
  to: { x: number; y: number },
  fps: number,
): Promise<void> {
  const from = { x: visual.cursor.x, y: visual.cursor.y };
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const seconds = clamp(0.28 + dist / 1400, 0.28, 0.62);
  const n = framesFor(seconds, fps);
  visual.cursor.visible = true;
  for (let i = 1; i <= n; i += 1) {
    const t = easeInOutCubic(i / n);
    visual.cursor.x = lerp(from.x, to.x, t);
    visual.cursor.y = lerp(from.y, to.y, t);
    await writer.push(visual);
  }
}

async function playRipple(writer: FrameWriter, visual: Visual, fps: number): Promise<void> {
  const n = framesFor(0.34, fps);
  visual.cursor.pressed = true;
  for (let i = 0; i < n; i += 1) {
    visual.ripple = {
      x: visual.cursor.x,
      y: visual.cursor.y,
      progress: easeOutCubic(i / Math.max(1, n - 1)),
    };
    await writer.push(visual);
  }
  visual.cursor.pressed = false;
  visual.ripple = null;
}

async function fadeCaption(
  writer: FrameWriter,
  visual: Visual,
  next: CaptionState | null,
  fps: number,
): Promise<void> {
  const n = framesFor(0.22, fps);
  if (visual.caption && visual.caption.opacity > 0) {
    const start = visual.caption.opacity;
    for (let i = 1; i <= n; i += 1) {
      visual.caption = { ...visual.caption, opacity: start * (1 - i / n) };
      await writer.push(visual);
    }
  }
  if (!next || !next.text) {
    visual.caption = null;
    return;
  }
  for (let i = 1; i <= n; i += 1) {
    visual.caption = { ...next, opacity: i / n };
    await writer.push(visual, 0.4);
  }
  visual.caption = { ...next, opacity: 1 };
}

async function animateCamera(
  writer: FrameWriter,
  visual: Visual,
  target: CameraState,
  seconds: number,
  fps: number,
): Promise<void> {
  const from = { ...visual.camera };
  const n = framesFor(seconds, fps);
  for (let i = 1; i <= n; i += 1) {
    const t = easeInOutCubic(i / n);
    visual.camera = {
      scale: lerp(from.scale, target.scale, t),
      cx: lerp(from.cx, target.cx, t),
      cy: lerp(from.cy, target.cy, t),
    };
    await writer.push(visual, 0.2);
  }
}

async function refresh(page: Page, visual: Visual): Promise<void> {
  visual.content = await screenshotPage(page);
}

async function runBrowserSteps(
  page: Page,
  writer: FrameWriter,
  visual: Visual,
  steps: Step[],
  fps: number,
  layout: Layout,
): Promise<void> {
  for (const step of steps) {
    if (step.kind === "goto") {
      await page.goto(step.url, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(180);
      await refresh(page, visual);
      await writer.hold(visual, framesFor(0.45, fps));
    } else if (step.kind === "wait") {
      await page.waitForTimeout(step.ms);
      await refresh(page, visual);
      await writer.hold(visual, framesFor(Math.max(0.12, step.ms / 1000), fps));
    } else if (step.kind === "pause") {
      await writer.hold(visual, framesFor(step.seconds, fps), visual.caption ? 0.5 : 0);
    } else if (step.kind === "caption") {
      await fadeCaption(
        writer,
        visual,
        { text: step.text, position: step.position, opacity: 1 },
        fps,
      );
      if (step.duration) await writer.hold(visual, framesFor(step.duration, fps), 0.6);
    } else if (step.kind === "hideCaption") {
      await fadeCaption(writer, visual, null, fps);
    } else if (step.kind === "hover" || step.kind === "click") {
      const point = await selectorCenter(page, step.selector);
      await animateCursor(writer, visual, point, fps);
      if (step.kind === "hover") {
        await page.locator(step.selector).first().hover();
        await refresh(page, visual);
        await writer.hold(visual, framesFor(0.35, fps));
      } else {
        await playRipple(writer, visual, fps);
        await page.locator(step.selector).first().click({ timeout: 8000 });
        await page.waitForTimeout(120);
        await refresh(page, visual);
        await writer.hold(visual, framesFor(0.38, fps), 0.25);
      }
    } else if (step.kind === "type") {
      const point = await selectorCenter(page, step.selector);
      await animateCursor(writer, visual, point, fps);
      await playRipple(writer, visual, fps);
      const locator = page.locator(step.selector).first();
      await locator.click();
      if (step.clear) {
        await locator.fill("");
        await refresh(page, visual);
      }
      for (const char of step.text) {
        await page.keyboard.type(char, { delay: 0 });
        await refresh(page, visual);
        const hold = Math.max(1, Math.round((step.delay / 1000) * fps));
        await writer.hold(visual, hold);
      }
      await writer.hold(visual, framesFor(0.28, fps), 0.2);
    } else if (step.kind === "scroll") {
      const n = framesFor(0.7, fps);
      if (step.selector) {
        await page.locator(step.selector).first().scrollIntoViewIfNeeded();
      }
      const start = await page.evaluate(() => window.scrollY);
      for (let i = 1; i <= n; i += 1) {
        const y = start + step.y * easeInOutCubic(i / n);
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await refresh(page, visual);
        await writer.push(visual);
      }
    } else if (step.kind === "zoom") {
      let cx = step.x ?? layout.contentWidth / 2;
      let cy = step.y ?? layout.contentHeight / 2;
      if (step.selector) {
        const point = await selectorCenter(page, step.selector);
        cx = point.x;
        cy = point.y;
        await animateCursor(writer, visual, point, fps);
      }
      await animateCamera(
        writer,
        visual,
        { scale: Math.max(1, step.scale), cx, cy },
        step.duration,
        fps,
      );
      await writer.hold(visual, framesFor(0.35, fps), 0.3);
    } else if (step.kind === "run") {
      throw new FilmError("run steps belong in a terminal storyboard");
    }
  }
}

async function renderTerminalPage(
  page: Page,
  theme: Theme,
  layout: Layout,
  title: string,
  lines: TerminalLine[],
  typed: string,
  showCaret: boolean,
  mounted: { current: boolean },
): Promise<void> {
  if (!mounted.current) {
    const html = terminalDocument({
      theme,
      title,
      width: layout.contentWidth,
      height: layout.contentHeight,
      lines,
      prompt: "➜  ",
      typed,
      showCaret,
    });
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    mounted.current = true;
    return;
  }
  const inner = terminalInnerHtml({ lines, prompt: "➜  ", typed, showCaret });
  await page.evaluate((markup) => {
    const wrap = document.querySelector(".wrap");
    if (wrap) wrap.innerHTML = markup;
  }, inner);
}

async function runTerminal(
  page: Page,
  writer: FrameWriter,
  visual: Visual,
  board: Storyboard,
  commands: string[],
  cwd: string,
  theme: Theme,
  layout: Layout,
): Promise<void> {
  const fps = board.fps;
  const title = board.title ?? "zsh — readme-film";
  const lines: TerminalLine[] = [];
  const rand = mulberry32(42);
  visual.cursor.visible = false;
  visual.camera = { scale: 1, cx: layout.contentWidth / 2, cy: layout.contentHeight / 2 };

  const mounted = { current: false };
  const paint = async (typed: string, caret: boolean) => {
    await renderTerminalPage(page, theme, layout, title, lines, typed, caret, mounted);
    await refresh(page, visual);
  };

  await paint("", true);
  await writer.hold(visual, framesFor(0.45, fps));

  if (board.caption) {
    await fadeCaption(writer, visual, { text: board.caption, position: "bottom", opacity: 1 }, fps);
  }

  const typeAndRun = async (command: string) => {
    let typed = "";
    for (const char of command) {
      typed += char;
      await paint(typed, true);
      const jitter = 0.028 + rand() * 0.04 + (char === " " ? 0.02 : 0);
      await writer.hold(visual, framesFor(jitter, fps));
    }
    await paint(typed, false);
    await writer.hold(visual, framesFor(0.22, fps));
    lines.push({ html: `<span class="prompt">➜  </span>${typed.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}` });
    const output = await runCommand(command, cwd);
    lines.push(...outputLines(output, theme.terminal.fg));
    await paint("", true);
    await writer.hold(visual, framesFor(1.15, fps), 0.45);
  };

  const steps: Step[] = [
    ...commands.map((command) => ({ kind: "run" as const, command })),
    ...board.steps,
  ];
  if (!steps.some((step) => step.kind === "run")) {
    throw new FilmError("Terminal mode needs --cmd or a storyboard run step");
  }

  for (const step of steps) {
    if (step.kind === "caption") {
      await fadeCaption(writer, visual, { text: step.text, position: step.position, opacity: 1 }, fps);
    } else if (step.kind === "hideCaption") {
      await fadeCaption(writer, visual, null, fps);
    } else if (step.kind === "pause") {
      await writer.hold(visual, framesFor(step.seconds, fps), 0.4);
    } else if (step.kind === "wait") {
      await writer.hold(visual, framesFor(step.ms / 1000, fps));
    } else if (step.kind === "run") {
      await typeAndRun(step.command);
    }
  }

  await fadeCaption(writer, visual, null, fps);
  await writer.hold(visual, framesFor(0.4, fps));
}

async function encodeOutputs(
  framesDir: string,
  frames: string[],
  board: Storyboard,
  options: RecordOptions,
  outDir: string,
  basename: string,
  posterSource: string | undefined,
): Promise<RecordResult> {
  const format = options.format ?? "both";
  const gifPath = path.join(outDir, `${basename}.gif`);
  const mp4Path = path.join(outDir, `${basename}.mp4`);
  const posterPath = path.join(outDir, basename === "demo" ? "poster.png" : `${basename}-poster.png`);
  const ffmpeg = await hasFfmpeg();

  if (format === "gif" || format === "both") {
    if (ffmpeg) {
      await encodeGifFfmpeg(framesDir, board.fps, Math.min(board.width, 1080), gifPath);
      const info = await stat(gifPath);
      if (info.size > 4.5 * 1024 * 1024) {
        await encodeGifFfmpeg(framesDir, board.fps, 880, gifPath, 128);
      }
    } else {
      await encodeGifFallback(frames, Math.min(board.fps, 12), gifPath);
    }
  }

  let mp4: string | undefined;
  if (format === "mp4" || format === "both") {
    if (!ffmpeg) {
      throw new FilmError("MP4 export needs ffmpeg on PATH. Install ffmpeg or pass --format gif.");
    }
    await encodeMp4(framesDir, board.fps, mp4Path);
    mp4 = mp4Path;
  }

  const posterFrame = posterSource ?? frames[Math.floor(frames.length * 0.4)] ?? frames[0];
  if (!posterFrame) throw new FilmError("No frames were captured");
  await writePoster(posterFrame, posterPath);

  return {
    gif: format === "mp4" ? undefined : gifPath,
    mp4,
    poster: posterPath,
    frames: frames.length,
    durationMs: Math.round((frames.length / board.fps) * 1000),
    outDir,
  };
}

export async function record(options: RecordOptions = {}): Promise<RecordResult> {
  const cwd = options.cwd ?? process.cwd();
  const board = await resolveBoard(options, cwd);
  const theme = getTheme(board.theme);
  const mobile = board.preset === "mobile-showcase" || Boolean(board.viewport && board.viewport.width <= 430);
  const layout = computeLayout({
    width: board.width,
    chrome: board.chrome,
    kind: board.type,
    mobile,
    viewport: board.viewport,
    scale: 2,
  });
  const outDir = resolveFrom(cwd, options.outDir ?? ".");
  const basename = options.basename ?? "demo";
  await ensureDir(outDir);
  const framesDir = path.join(os.tmpdir(), `readme-film-${basename}-${Date.now()}`);
  await resetDir(framesDir);

  const session = await openPage({
    width: layout.contentWidth,
    height: layout.contentHeight,
    scale: layout.scale,
  });

  let closer: (() => Promise<void>) | undefined;
  try {
    log(`readme-film  ·  ${board.type}  ·  ${theme.name}  ·  ${board.fps} fps`, options.quiet);
    const visual: Visual = {
      content: Buffer.alloc(0),
      cursor: {
        x: layout.contentWidth * 0.72,
        y: layout.contentHeight * 0.78,
        visible: board.type === "browser",
        pressed: false,
      },
      ripple: null,
      caption: null,
      camera: { scale: 1, cx: layout.contentWidth / 2, cy: layout.contentHeight / 2 },
    };
    const writer = new FrameWriter(
      framesDir,
      layout,
      theme,
      board.chrome,
      board.title ?? (board.type === "terminal" ? "zsh — readme-film" : "readme-film"),
      board.type,
      mobile,
    );

    if (board.type === "terminal") {
      const commands = options.command ? [options.command] : [];
      await runTerminal(session.page, writer, visual, board, commands, cwd, theme, layout);
    } else {
      const target = board.url ?? options.target;
      if (!target) {
        throw new FilmError("Pass a URL or HTML file, or set url in readme-film.yaml");
      }
      const storyboardDir = board.sourcePath ? path.dirname(path.resolve(cwd, board.sourcePath)) : cwd;
      let pageUrl = target;
      if (!isHttpUrl(target)) {
        const localTarget = path.isAbsolute(target)
          ? target
          : [path.resolve(storyboardDir, target), path.resolve(cwd, target)].find((candidate) =>
              existsSync(candidate),
            ) ?? path.resolve(cwd, target);
        const served = await serveTarget(localTarget, cwd);
        closer = served.close;
        pageUrl = served.url;
      }
      await session.page.goto(pageUrl, { waitUntil: "domcontentloaded" });
      await session.page.waitForTimeout(220);
      const pageTitle = await session.page.title();
      const title = board.title ?? (pageTitle || target);
      writer.setTitle(title);
      await refresh(session.page, visual);

      let steps = board.steps;
      if (steps.length === 0) {
        const discovered = await discoverPage(session.page);
        steps = autoStoryboard(discovered, board.caption);
        log(`auto-demo  ·  ${discovered.heading}`, options.quiet);
      } else if (board.caption) {
        steps = [{ kind: "caption", text: board.caption, position: "bottom" }, ...steps];
      }

      if (steps[0]?.kind !== "goto") {
        await writer.hold(visual, framesFor(0.4, board.fps));
      }
      await runBrowserSteps(session.page, writer, visual, steps, board.fps, layout);
      if (visual.caption) await fadeCaption(writer, visual, null, board.fps);
      await writer.hold(visual, framesFor(0.35, board.fps));
    }

    const result = await encodeOutputs(
      framesDir,
      writer.frames,
      board,
      options,
      outDir,
      basename,
      writer.posterSource,
    );
    log(
      `wrote  ${[result.gif, result.mp4, result.poster].filter(Boolean).join("  ")}  (${result.frames} frames)`,
      options.quiet,
    );
    return result;
  } finally {
    await session.close();
    if (closer) await closer();
    if (!process.env.README_FILM_KEEP_FRAMES) {
      await rm(framesDir, { recursive: true, force: true });
    }
  }
}

export async function listFrameFiles(dir: string): Promise<string[]> {
  const names = (await readdir(dir)).filter((name) => name.startsWith("frame-") && name.endsWith(".png")).sort();
  return names.map((name) => path.join(dir, name));
}
