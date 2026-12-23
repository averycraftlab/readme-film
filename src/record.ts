import { existsSync } from "node:fs";
import { readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Page } from "playwright";
import { autoStoryboard, discoverPage, serializeStoryboardYaml } from "./auto.js";
import { openPage, screenshotPage, selectorCenter } from "./capture/browser.js";
import { serveTarget } from "./capture/server.js";
import { outputLines, runCommand, terminalDocument, terminalInnerHtml, type TerminalLine } from "./capture/terminal.js";
import { composeFrame, downscaleFrame } from "./render/compositor.js";
import { computeLayout } from "./render/layout.js";
import {
  encodeGifFallback,
  encodeGifWithinBudget,
  encodeMp4,
  hasFfmpeg,
  writePoster,
} from "./encode/export.js";
import { loadStoryboard } from "./storyboard/parse.js";
import { applyPreset } from "./storyboard/presets.js";
import { getTheme } from "./themes.js";
import type {
  CameraState,
  CaptionState,
  CursorState,
  KeystrokeState,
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
  easeOutCubic,
  ensureDir,
  isHttpUrl,
  lerp,
  log,
  mulberry32,
  quadBezier,
  resetDir,
  resolveFrom,
  springEase,
  toPlaywrightKey,
} from "./util.js";

interface Visual {
  content: Buffer;
  cursor: CursorState;
  ripple: RippleState | null;
  caption: CaptionState | null;
  keystroke: KeystrokeState | null;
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
      keystroke: visual.keystroke,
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
    const bytes = await readFile(last);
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
      theme: options.theme ?? (options.command ? "obsidian" : "mineral"),
      width: options.width ?? 1120,
      fps: options.fps ?? 16,
      chrome: options.chrome ?? true,
      frame: options.frame,
      keystrokeHud: options.keystrokeHud ?? true,
      maxMb: options.maxMb ?? 5,
      steps: [],
    };
  }
  if (options.preset) board = applyPreset(board, options.preset);
  if (options.theme) board.theme = options.theme;
  if (options.fps) board.fps = options.fps;
  if (options.width) board.width = options.width;
  if (options.frame) {
    board.frame = options.frame;
    if (options.frame === "none") board.chrome = false;
    if (options.frame === "mobile" && !board.viewport) {
      board.viewport = { width: 390, height: 844 };
      if (!options.width && board.width === 1120) board.width = 720;
    }
  }
  if (options.chrome === false) board.chrome = false;
  if (options.keystrokeHud !== undefined) board.keystrokeHud = options.keystrokeHud;
  if (options.maxMb !== undefined) board.maxMb = options.maxMb;
  if (options.caption) board.caption = options.caption;
  if (options.command) board.type = "terminal";
  if (options.target && !board.url) board.url = options.target;
  board.fps = clamp(board.fps, 8, 30);
  board.width = clamp(board.width, 540, 1600);
  return board;
}

/**
 * Screen Studio-class curved quadratic bezier cursor motion with spring settle.
 */
async function animateCursor(
  writer: FrameWriter,
  visual: Visual,
  to: { x: number; y: number },
  fps: number,
): Promise<void> {
  const from = { x: visual.cursor.x, y: visual.cursor.y };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    visual.cursor.visible = true;
    visual.cursor.x = to.x;
    visual.cursor.y = to.y;
    return;
  }

  const seconds = clamp(0.28 + dist / 1450, 0.28, 0.62);
  const n = framesFor(seconds, fps);
  // Perpendicular subtle arc control point (like natural wrist motion)
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const bend = clamp(dist * 0.14, 12, 56) * (dx >= 0 ? -1 : 1);
  const nx = -dy / dist;
  const ny = dx / dist;
  const control = { x: midX + nx * bend, y: midY + ny * bend };

  visual.cursor.visible = true;
  for (let i = 1; i <= n; i += 1) {
    const t = springEase(i / n, 0.86, 7.6);
    const pt = quadBezier(from, control, to, t);
    visual.cursor.x = pt.x;
    visual.cursor.y = pt.y;
    await writer.push(visual);
  }
  visual.cursor.x = to.x;
  visual.cursor.y = to.y;
}

async function playRipple(writer: FrameWriter, visual: Visual, fps: number): Promise<void> {
  const n = framesFor(0.36, fps);
  for (let i = 0; i < n; i += 1) {
    visual.cursor.pressed = i < Math.max(2, Math.floor(n * 0.35));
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

async function showKeystroke(
  writer: FrameWriter,
  visual: Visual,
  keys: string[],
  holdSeconds: number,
  fps: number,
  onTrigger?: () => Promise<void>,
): Promise<void> {
  const fadeIn = framesFor(0.14, fps);
  for (let i = 1; i <= fadeIn; i += 1) {
    visual.keystroke = { keys, opacity: i / fadeIn };
    await writer.push(visual, 0.25);
  }
  visual.keystroke = { keys, opacity: 1 };
  if (onTrigger) {
    await onTrigger();
  }
  await writer.hold(visual, framesFor(Math.max(0.25, holdSeconds), fps), 0.35);
  const fadeOut = framesFor(0.18, fps);
  for (let i = 1; i <= fadeOut; i += 1) {
    visual.keystroke = { keys, opacity: 1 - i / fadeOut };
    await writer.push(visual);
  }
  visual.keystroke = null;
}

/**
 * Spring-eased camera pan & zoom for crisp Screen Studio focus transitions.
 */
async function animateCamera(
  writer: FrameWriter,
  visual: Visual,
  target: CameraState,
  seconds: number,
  fps: number,
): Promise<void> {
  const from = { ...visual.camera };
  const n = framesFor(seconds, fps);
  const zoomingIn = target.scale > from.scale;
  const damping = zoomingIn ? 0.78 : 0.88;
  const freq = zoomingIn ? 7.0 : 6.8;
  for (let i = 1; i <= n; i += 1) {
    const t = springEase(i / n, damping, freq);
    visual.camera = {
      scale: clamp(lerp(from.scale, target.scale, t), 1, 2.2),
      cx: lerp(from.cx, target.cx, t),
      cy: lerp(from.cy, target.cy, t),
    };
    await writer.push(visual, 0.2);
  }
  visual.camera = { ...target };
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
  keystrokeHud: boolean,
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
      await refresh(page, visual);
      await writer.hold(visual, framesFor(step.seconds, fps));
    } else if (step.kind === "caption") {
      await fadeCaption(writer, visual, { text: step.text, position: step.position, opacity: 1 }, fps);
      if (step.duration) {
        await writer.hold(visual, framesFor(step.duration, fps), 0.35);
      }
    } else if (step.kind === "hideCaption") {
      await fadeCaption(writer, visual, null, fps);
    } else if (step.kind === "hover") {
      const pt = await selectorCenter(page, step.selector);
      await animateCursor(writer, visual, pt, fps);
      await page.mouse.move(pt.x, pt.y);
      await page.waitForTimeout(60);
      await refresh(page, visual);
      await writer.hold(visual, framesFor(0.24, fps));
    } else if (step.kind === "click") {
      const pt = await selectorCenter(page, step.selector);
      await animateCursor(writer, visual, pt, fps);
      await page.mouse.move(pt.x, pt.y);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(90);
      await refresh(page, visual);
      await playRipple(writer, visual, fps);
      await writer.hold(visual, framesFor(0.18, fps));
    } else if (step.kind === "type") {
      const pt = await selectorCenter(page, step.selector);
      await animateCursor(writer, visual, pt, fps);
      await page.mouse.click(pt.x, pt.y);
      if (step.clear) {
        await page.locator(step.selector).first().fill("");
      }
      const stride = Math.max(1, Math.round((1000 / fps) / Math.max(16, step.delay)));
      for (let i = 0; i < step.text.length; i += 1) {
        await page.keyboard.type(step.text[i] ?? "", { delay: 0 });
        if ((i + 1) % stride === 0 || i === step.text.length - 1) {
          await refresh(page, visual);
          await writer.push(visual);
        }
      }
      await writer.hold(visual, framesFor(0.25, fps));
    } else if (step.kind === "hotkey") {
      const combo = step.keys.map(toPlaywrightKey).join("+");
      const fire = async () => {
        await page.keyboard.press(combo);
        await page.waitForTimeout(140);
        await refresh(page, visual);
      };
      if (keystrokeHud) {
        await showKeystroke(writer, visual, step.keys, step.hold ?? 0.75, fps, fire);
      } else {
        await fire();
        await writer.hold(visual, framesFor(step.hold ?? 0.55, fps));
      }
    } else if (step.kind === "press") {
      const pwKey = toPlaywrightKey(step.key);
      const fire = async () => {
        await page.keyboard.press(pwKey);
        await page.waitForTimeout(120);
        await refresh(page, visual);
      };
      if (keystrokeHud) {
        await showKeystroke(writer, visual, [step.key], step.hold ?? 0.55, fps, fire);
      } else {
        await fire();
        await writer.hold(visual, framesFor(step.hold ?? 0.45, fps));
      }
    } else if (step.kind === "scroll") {
      const n = framesFor(0.45, fps);
      const delta = step.y / n;
      for (let i = 0; i < n; i += 1) {
        if (step.selector) {
          await page.locator(step.selector).first().evaluate((el, d) => {
            el.scrollTop += d;
          }, delta);
        } else {
          await page.mouse.wheel(0, delta);
        }
        await refresh(page, visual);
        await writer.push(visual);
      }
      await writer.hold(visual, framesFor(0.25, fps));
    } else if (step.kind === "zoom") {
      let cx = step.x ?? layout.contentWidth / 2;
      let cy = step.y ?? layout.contentHeight / 2;
      if (step.selector) {
        const pt = await selectorCenter(page, step.selector);
        cx = pt.x;
        cy = pt.y;
      }
      await refresh(page, visual);
      await animateCamera(writer, visual, { scale: step.scale, cx, cy }, step.duration, fps);
    }
  }
}

async function runTerminalSteps(
  page: Page,
  writer: FrameWriter,
  visual: Visual,
  steps: Step[],
  fps: number,
  cwd: string,
  theme: Theme,
  quiet: boolean,
): Promise<void> {
  const lines: TerminalLine[] = [];
  const prompt = "❯ ";
  const rand = mulberry32(42);
  const esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

  const paint = async (typed = "", showCaret = true) => {
    const html = terminalInnerHtml({ lines, prompt, typed, showCaret });
    await page.evaluate((markup) => {
      const root = document.querySelector(".wrap");
      if (root) {
        root.innerHTML = markup;
        root.scrollTop = root.scrollHeight;
      }
    }, html);
    await refresh(page, visual);
  };

  await paint("", true);
  await writer.hold(visual, framesFor(0.45, fps));

  for (const step of steps) {
    if (step.kind === "caption") {
      await fadeCaption(writer, visual, { text: step.text, position: step.position, opacity: 1 }, fps);
      if (step.duration) {
        await writer.hold(visual, framesFor(step.duration, fps), 0.35);
      }
    } else if (step.kind === "hideCaption") {
      await fadeCaption(writer, visual, null, fps);
    } else if (step.kind === "pause") {
      await writer.hold(visual, framesFor(step.seconds, fps));
    } else if (step.kind === "wait") {
      await writer.hold(visual, framesFor(Math.max(0.15, step.ms / 1000), fps));
    } else if (step.kind === "run") {
      const cmd = step.command;
      const stride = Math.max(1, Math.ceil(cmd.length / 26));
      for (let i = stride; i <= cmd.length; i += stride) {
        await paint(cmd.slice(0, i), true);
        await writer.push(visual);
      }
      if (cmd.length % stride !== 0) {
        await paint(cmd, true);
        await writer.push(visual);
      }
      lines.push({ html: `<span class="prompt">${prompt}</span>${esc(cmd)}` });
      await paint("", false);
      await writer.hold(visual, framesFor(0.22, fps));

      log(`  $ ${cmd}`, quiet);
      const output = await runCommand(cmd, cwd);
      const out = outputLines(output, theme.terminal.fg);
      const batch = Math.max(1, Math.ceil(out.length / 18));
      for (let i = 0; i < out.length; i += batch) {
        for (const line of out.slice(i, i + batch)) {
          lines.push(line);
        }
        await paint("", true);
        await writer.push(visual, 0.3);
        if (rand() > 0.7) {
          await writer.push(visual);
        }
      }
      await writer.hold(visual, framesFor(0.55, fps), 0.35);
    }
  }
}

export async function record(options: RecordOptions = {}): Promise<RecordResult> {
  const cwd = options.cwd ?? process.cwd();
  const quiet = Boolean(options.quiet);
  const board = await resolveBoard(options, cwd);
  const theme = getTheme(board.theme);
  const mobile = board.frame === "mobile" || board.preset === "mobile-showcase";
  const layout = computeLayout({
    width: board.width,
    chrome: board.chrome,
    frame: board.frame,
    kind: board.type,
    mobile,
    viewport: board.viewport,
    scale: 2,
  });

  const outDir = resolveFrom(cwd, options.outDir ?? ".");
  const basename = options.basename ?? "demo";
  const format = options.format ?? "both";
  await ensureDir(outDir);

  const tmpDir = path.join(os.tmpdir(), `readme-film-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await resetDir(tmpDir);

  let stopServer: (() => Promise<void>) | undefined;
  let storyboardPath: string | undefined;

  try {
    const session = await openPage({
      width: layout.contentWidth,
      height: layout.contentHeight,
      scale: layout.scale,
    });

    try {
      const writer = new FrameWriter(
        tmpDir,
        layout,
        theme,
        board.chrome,
        board.title ?? board.name ?? "readme-film",
        board.type,
        mobile,
      );

      const visual: Visual = {
        content: Buffer.alloc(0),
        cursor: { x: layout.contentWidth * 0.78, y: layout.contentHeight * 0.74, visible: false, pressed: false },
        ripple: null,
        caption: null,
        keystroke: null,
        camera: { scale: 1, cx: layout.contentWidth / 2, cy: layout.contentHeight / 2 },
      };

      if (board.type === "terminal") {
        const html = terminalDocument({
          theme,
          title: board.title ?? board.name ?? "terminal",
          width: layout.contentWidth,
          height: layout.contentHeight,
          lines: [],
          prompt: "❯ ",
          typed: "",
          showCaret: true,
        });
        await session.page.setContent(html, { waitUntil: "load" });
        const steps: Step[] =
          board.steps.length > 0
            ? board.steps
            : [
                ...(board.caption ? [{ kind: "caption" as const, text: board.caption, position: "bottom" as const }] : []),
                { kind: "run", command: options.command ?? "echo 'Pass --cmd to record a CLI command'" },
                { kind: "pause", seconds: 1.2 },
              ];
        log(`Recording terminal demo (${board.theme}, ${layout.canvasWidth}x${layout.canvasHeight} @ ${board.fps}fps)...`, quiet);
        await runTerminalSteps(session.page, writer, visual, steps, board.fps, cwd, theme, quiet);
      } else {
        const rawTarget = board.url ?? options.target;
        if (!rawTarget) {
          throw new FilmError("No target URL, HTML file, or storyboard url provided.");
        }
        const baseDir = board.sourcePath ? path.dirname(board.sourcePath) : cwd;
        let url = rawTarget;
        if (!isHttpUrl(rawTarget) && !rawTarget.startsWith("file://")) {
          const resolved = resolveFrom(baseDir, rawTarget);
          if (!existsSync(resolved)) {
            throw new FilmError(`Target file does not exist: ${resolved}`);
          }
          const server = await serveTarget(resolved, baseDir);
          url = server.url;
          stopServer = server.close;
        }
        log(`Opening ${url}...`, quiet);
        await session.page.goto(url, { waitUntil: "networkidle" }).catch(async () => {
          await session.page.goto(url, { waitUntil: "domcontentloaded" });
        });
        await session.page.waitForTimeout(260);
        const pageTitle = await session.page.title();
        if (!board.title && pageTitle) {
          writer.setTitle(pageTitle);
          board.title = pageTitle;
        }
        await refresh(session.page, visual);
        await writer.hold(visual, framesFor(0.45, board.fps));

        const isAutoMode = Boolean(options.auto) || board.steps.length === 0;
        let steps = board.steps;
        if (isAutoMode) {
          const discovered = await discoverPage(session.page);
          steps = autoStoryboard(discovered, board.caption);
          board.steps = steps;
          if (!board.name && discovered.heading) {
            board.name = discovered.heading
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "")
              .slice(0, 32) || "auto-demo";
          }
          if (options.saveStoryboard !== false && !options.script) {
            const candidate = path.join(outDir, "readme-film.yaml");
            if (!existsSync(candidate) || options.force) {
              await writeFile(candidate, serializeStoryboardYaml(board), "utf8");
              storyboardPath = candidate;
              log(`Saved editable storyboard → ${path.relative(cwd, candidate) || "readme-film.yaml"}`, quiet);
            }
          }
        } else if (board.caption && steps[0]?.kind !== "caption") {
          steps = [{ kind: "caption", text: board.caption, position: "bottom" }, ...steps];
        }

        log(
          `Recording browser demo (${board.theme}${mobile ? ", mobile" : ""}, ${layout.canvasWidth}x${layout.canvasHeight} @ ${board.fps}fps)...`,
          quiet,
        );
        await runBrowserSteps(
          session.page,
          writer,
          visual,
          steps,
          board.fps,
          layout,
          board.keystrokeHud !== false,
        );
      }

      const posterPath = path.join(outDir, basename === "demo" ? "poster.png" : `${basename}-poster.png`);
      const posterInput = writer.posterSource ?? writer.frames[Math.floor(writer.frames.length * 0.7)];
      if (!posterInput) {
        throw new FilmError("No frames were captured.");
      }
      await writePoster(posterInput, posterPath);

      const ffmpegOk = await hasFfmpeg();
      let gifPath: string | undefined;
      let mp4Path: string | undefined;
      let gifBytes: number | undefined;
      const maxMb = board.maxMb ?? 5;

      if (format === "gif" || format === "both") {
        gifPath = path.join(outDir, `${basename}.gif`);
        if (ffmpegOk) {
          const budget = await encodeGifWithinBudget(tmpDir, board.fps, layout.canvasWidth, gifPath, maxMb);
          gifBytes = budget.bytes;
          if (budget.attempts > 1) {
            log(
              `  Auto-tuned GIF to fit ${maxMb} MB budget (${(budget.bytes / (1024 * 1024)).toFixed(2)} MB @ ${budget.width}px, ${budget.fps}fps, ${budget.colors} colors)`,
              quiet,
            );
          }
        } else {
          await encodeGifFallback(writer.frames, board.fps, gifPath);
          gifBytes = (await stat(gifPath)).size;
        }
      }

      if (format === "mp4" || format === "both") {
        if (ffmpegOk) {
          mp4Path = path.join(outDir, `${basename}.mp4`);
          await encodeMp4(tmpDir, board.fps, mp4Path);
        } else if (format === "mp4") {
          throw new FilmError("ffmpeg is required for --format mp4. Install ffmpeg or use --format gif.");
        } else {
          log("ffmpeg not found — exported GIF and poster only.", quiet);
        }
      }

      const primaryAsset = gifPath ?? mp4Path ?? posterPath;
      const relAsset = path.relative(cwd, primaryAsset).replaceAll("\\", "/") || path.basename(primaryAsset);
      const altText = board.title ?? board.name ?? "Demo";
      const markdown = `![${altText}](${relAsset.startsWith(".") ? relAsset : `./${relAsset}`})`;

      return {
        gif: gifPath,
        mp4: mp4Path,
        poster: posterPath,
        storyboardPath,
        gifBytes,
        markdown,
        frames: writer.frames.length,
        durationMs: Math.round((writer.frames.length / board.fps) * 1000),
        outDir,
      };
    } finally {
      await session.close();
    }
  } finally {
    if (stopServer) await stopServer();
    await rm(tmpDir, { recursive: true, force: true });
  }
}
