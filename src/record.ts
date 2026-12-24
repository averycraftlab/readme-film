import { existsSync } from "node:fs";
import { appendFile, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Page } from "playwright";
import { autoStoryboard, discoverPage, serializeStoryboardYaml } from "./auto.js";
import { openPage, screenshotPage, selectorBox, selectorCenter } from "./capture/browser.js";
import { startDevServer } from "./capture/devserver.js";
import { applyPageHygiene } from "./capture/hygiene.js";
import { serveTarget } from "./capture/server.js";
import { injectReadmeEmbed } from "./inject.js";
import { outputLines, runCommand, terminalDocument, terminalInnerHtml, type TerminalLine } from "./capture/terminal.js";
import { composeFrame, downscaleFrame } from "./render/compositor.js";
import { computeLayout } from "./render/layout.js";
import {
  encodeGifFallback,
  encodeGifFfmpeg,
  encodeGifWithinBudget,
  encodeMp4,
  encodeWebm,
  hasFfmpeg,
  writePoster,
} from "./encode/export.js";
import { loadStoryboard } from "./storyboard/parse.js";
import { applyPreset } from "./storyboard/presets.js";
import { getTheme } from "./themes.js";
import type {
  CameraConfig,
  CameraState,
  CaptionState,
  CursorState,
  DryRunPlan,
  KeystrokeState,
  Layout,
  RecordOptions,
  RecordResult,
  Rect,
  RippleState,
  SingleFormat,
  SingleRecordArtifacts,
  Step,
  StepZoomOption,
  Storyboard,
  Theme,
  ThemeName,
} from "./types.js";
import {
  FilmError,
  buildEmbedMarkdown,
  clamp,
  easeOutCubic,
  ensureDir,
  isHttpUrl,
  lerp,
  log,
  mulberry32,
  parseFormats,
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

export function scorePosterFrame(input: {
  scale: number;
  captionOpacity: number;
  posterBoost: number;
  frameIndex: number;
}): number {
  const unzoomedBonus = input.scale <= 1.02 ? 0.85 : -0.6 * (input.scale - 1);
  const captionScore = input.captionOpacity * 0.45;
  const progress = Math.min(0.45, input.frameIndex / 240);
  return unzoomedBonus + captionScore + input.posterBoost * 0.5 + progress;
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
    const score = scorePosterFrame({
      scale: visual.camera.scale,
      captionOpacity: visual.caption?.opacity ?? 0,
      posterBoost,
      frameIndex: this.frames.length,
    });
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

function resolveThemeName(theme: RecordOptions["theme"], fallback: ThemeName): ThemeName {
  if (!theme || theme === "auto") return fallback;
  return theme;
}

function resolveDualThemePair(baseTheme: ThemeName): { light: ThemeName; dark: ThemeName } {
  const lightThemes: ThemeName[] = ["mineral", "paper"];
  const darkThemes: ThemeName[] = ["obsidian", "midnight", "aurora", "slate"];
  return {
    light: lightThemes.includes(baseTheme) ? baseTheme : "mineral",
    dark: darkThemes.includes(baseTheme) ? baseTheme : "obsidian",
  };
}

function resolveCameraConfig(board: Storyboard, options: RecordOptions): Required<CameraConfig> {
  const base = board.camera ?? {};
  return {
    autoZoom: options.autoZoom ?? base.autoZoom ?? false,
    zoomScale: clamp(options.zoomScale ?? base.zoomScale ?? 1.36, 1.05, 2.2),
    spotlight: options.spotlight ?? base.spotlight ?? false,
    spotlightOpacity: clamp(base.spotlightOpacity ?? 0.34, 0.05, 0.75),
    holdSeconds: Math.max(0.12, base.holdSeconds ?? 0.42),
  };
}

function resolveStepZoom(
  stepZoom: boolean | number | StepZoomOption | undefined,
  cameraConfig: Required<CameraConfig>,
): { enabled: boolean; scale: number; duration: number; hold: number; spotlight: boolean } {
  if (stepZoom === false) {
    return { enabled: false, scale: 1, duration: 0.45, hold: 0.35, spotlight: false };
  }
  if (stepZoom === undefined) {
    return {
      enabled: cameraConfig.autoZoom,
      scale: cameraConfig.zoomScale,
      duration: 0.48,
      hold: cameraConfig.holdSeconds,
      spotlight: cameraConfig.spotlight,
    };
  }
  if (stepZoom === true) {
    return {
      enabled: true,
      scale: cameraConfig.zoomScale,
      duration: 0.48,
      hold: cameraConfig.holdSeconds,
      spotlight: cameraConfig.spotlight,
    };
  }
  if (typeof stepZoom === "number") {
    return {
      enabled: true,
      scale: clamp(stepZoom, 1.05, 2.2),
      duration: 0.48,
      hold: cameraConfig.holdSeconds,
      spotlight: cameraConfig.spotlight,
    };
  }
  return {
    enabled: true,
    scale: clamp(stepZoom.scale ?? cameraConfig.zoomScale, 1.05, 2.2),
    duration: Math.max(0.18, stepZoom.duration ?? 0.48),
    hold: Math.max(0.1, stepZoom.hold ?? cameraConfig.holdSeconds),
    spotlight: stepZoom.spotlight ?? cameraConfig.spotlight,
  };
}

async function resolveBoard(options: RecordOptions, cwd: string): Promise<Storyboard> {
  let board: Storyboard;
  if (options.script) {
    board = await loadStoryboard(resolveFrom(cwd, options.script));
  } else {
    board = {
      type: options.command ? "terminal" : "browser",
      theme: resolveThemeName(options.theme, options.command ? "obsidian" : "mineral"),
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
  if (options.theme && options.theme !== "auto") board.theme = options.theme;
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
  if (options.dualTheme !== undefined) board.dualTheme = options.dualTheme;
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
  visual.cursor.pressed = true;
  for (let i = 1; i <= n; i += 1) {
    if (i > Math.ceil(n * 0.28)) {
      visual.cursor.pressed = false;
    }
    visual.ripple = {
      x: visual.cursor.x,
      y: visual.cursor.y,
      progress: i / n,
    };
    await writer.push(visual, 0.1);
  }
  visual.cursor.pressed = false;
  visual.ripple = null;
}

async function fadeCaption(
  writer: FrameWriter,
  visual: Visual,
  target: CaptionState | null,
  fps: number,
): Promise<void> {
  const n = framesFor(0.22, fps);
  if (target) {
    for (let i = 1; i <= n; i += 1) {
      visual.caption = { ...target, opacity: easeOutCubic(i / n) };
      await writer.push(visual, 0.25);
    }
  } else if (visual.caption) {
    const start = visual.caption;
    for (let i = 1; i <= n; i += 1) {
      visual.caption = { ...start, opacity: 1 - easeOutCubic(i / n) };
      await writer.push(visual);
    }
    visual.caption = null;
  }
}

async function showKeystroke(
  writer: FrameWriter,
  visual: Visual,
  keys: string[],
  holdSeconds: number,
  fps: number,
  onMidpoint?: () => Promise<void>,
): Promise<void> {
  const fadeIn = framesFor(0.16, fps);
  for (let i = 1; i <= fadeIn; i += 1) {
    visual.keystroke = { keys, opacity: easeOutCubic(i / fadeIn) };
    await writer.push(visual, 0.2);
  }
  if (onMidpoint) {
    await onMidpoint();
  }
  visual.keystroke = { keys, opacity: 1 };
  await writer.hold(visual, framesFor(Math.max(0.2, holdSeconds), fps), 0.25);
  const fadeOut = framesFor(0.18, fps);
  for (let i = 1; i <= fadeOut; i += 1) {
    visual.keystroke = { keys, opacity: 1 - easeOutCubic(i / fadeOut) };
    await writer.push(visual);
  }
  visual.keystroke = null;
}

async function animateCamera(
  writer: FrameWriter,
  visual: Visual,
  target: CameraState,
  seconds: number,
  fps: number,
): Promise<void> {
  const from: CameraState = { ...visual.camera };
  const n = framesFor(seconds, fps);
  const zoomingIn = target.scale > from.scale;
  const damping = zoomingIn ? 0.78 : 0.88;
  const freq = zoomingIn ? 7.0 : 6.8;
  const fromSpot = from.spotlight ?? 0;
  const targetSpot = target.spotlight ?? 0;
  const activeFocusRect: Rect | undefined = target.focusRect ?? from.focusRect;

  for (let i = 1; i <= n; i += 1) {
    const t = springEase(i / n, damping, freq);
    const s = clamp(lerp(from.scale, target.scale, t), 1, 2.2);
    const spot = clamp(lerp(fromSpot, targetSpot, clamp(i / n, 0, 1)), 0, 0.75);
    visual.camera = {
      scale: s,
      cx: lerp(from.cx, target.cx, t),
      cy: lerp(from.cy, target.cy, t),
      spotlight: spot,
      focusRect: spot > 0.01 ? activeFocusRect : undefined,
    };
    await writer.push(visual, zoomingIn ? 0.24 : 0.12);
  }
  visual.camera = {
    scale: clamp(target.scale, 1, 2.2),
    cx: target.cx,
    cy: target.cy,
    spotlight: targetSpot,
    focusRect: targetSpot > 0.01 ? target.focusRect : undefined,
  };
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
  cameraConfig: Required<CameraConfig>,
): Promise<void> {
  const restCamera = (): CameraState => ({
    scale: 1,
    cx: layout.contentWidth / 2,
    cy: layout.contentHeight / 2,
    spotlight: 0,
    focusRect: undefined,
  });

  for (let idx = 0; idx < steps.length; idx += 1) {
    const step = steps[idx]!;
    const nextStep = steps[idx + 1];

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
      const box = await selectorBox(page, step.selector);
      const pt = { x: box.cx, y: box.cy };
      await animateCursor(writer, visual, pt, fps);

      const zoomCfg = resolveStepZoom(step.zoom, cameraConfig);
      const wasZoomed = visual.camera.scale > 1.04;
      const shouldAutoZoom = zoomCfg.enabled && (!wasZoomed || step.zoom !== undefined);

      if (shouldAutoZoom) {
        await animateCamera(
          writer,
          visual,
          {
            scale: zoomCfg.scale,
            cx: pt.x,
            cy: pt.y,
            spotlight: zoomCfg.spotlight ? cameraConfig.spotlightOpacity : 0,
            focusRect: box,
          },
          zoomCfg.duration,
          fps,
        );
      }

      await page.mouse.move(pt.x, pt.y);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(90);
      await refresh(page, visual);
      await playRipple(writer, visual, fps);
      await writer.hold(visual, framesFor(shouldAutoZoom ? zoomCfg.hold : 0.18, fps));

      if (shouldAutoZoom && !wasZoomed && nextStep?.kind !== "zoom") {
        await animateCamera(writer, visual, restCamera(), 0.46, fps);
      }
    } else if (step.kind === "type") {
      const box = await selectorBox(page, step.selector);
      const pt = { x: box.cx, y: box.cy };
      await animateCursor(writer, visual, pt, fps);

      const zoomCfg = resolveStepZoom(step.zoom, cameraConfig);
      const wasZoomed = visual.camera.scale > 1.04;
      const shouldAutoZoom = zoomCfg.enabled && (!wasZoomed || step.zoom !== undefined);

      if (shouldAutoZoom) {
        await animateCamera(
          writer,
          visual,
          {
            scale: zoomCfg.scale,
            cx: pt.x,
            cy: pt.y,
            spotlight: zoomCfg.spotlight ? cameraConfig.spotlightOpacity : 0,
            focusRect: box,
          },
          zoomCfg.duration,
          fps,
        );
      }

      await page.mouse.click(pt.x, pt.y);
      if (step.clear) {
        await page.locator(step.selector).first().fill("");
      }
      const stride = Math.max(1, Math.round(1000 / fps / Math.max(16, step.delay)));
      for (let i = 0; i < step.text.length; i += 1) {
        await page.keyboard.type(step.text[i] ?? "", { delay: 0 });
        if ((i + 1) % stride === 0 || i === step.text.length - 1) {
          await refresh(page, visual);
          await writer.push(visual);
        }
      }
      await writer.hold(visual, framesFor(shouldAutoZoom ? zoomCfg.hold : 0.25, fps));

      if (shouldAutoZoom && !wasZoomed && nextStep?.kind !== "zoom") {
        await animateCamera(writer, visual, restCamera(), 0.46, fps);
      }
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
      let focusRect: Rect | undefined;
      if (step.selector) {
        const box = await selectorBox(page, step.selector);
        cx = box.cx;
        cy = box.cy;
        focusRect = box;
      }
      const useSpotlight = step.scale > 1.04 && (step.spotlight ?? cameraConfig.spotlight);
      await refresh(page, visual);
      await animateCamera(
        writer,
        visual,
        {
          scale: step.scale,
          cx,
          cy,
          spotlight: useSpotlight ? cameraConfig.spotlightOpacity : 0,
          focusRect: useSpotlight ? focusRect : undefined,
        },
        step.duration,
        fps,
      );
      if (step.hold && step.hold > 0) {
        await writer.hold(visual, framesFor(step.hold, fps), 0.25);
      }
      if (step.return && step.scale > 1.04) {
        await animateCamera(writer, visual, restCamera(), 0.48, fps);
      }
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

async function recordSinglePass(params: {
  board: Storyboard;
  options: RecordOptions;
  cwd: string;
  outDir: string;
  basename: string;
  formats: SingleFormat[];
  colorScheme: "light" | "dark";
  themeName: ThemeName;
  quiet: boolean;
  cameraConfig: Required<CameraConfig>;
  fast: boolean;
  clean: boolean;
  hide: string[];
  waitFor?: string;
}): Promise<{ artifacts: SingleRecordArtifacts; storyboardPath?: string; title: string }> {
  const { board, options, cwd, outDir, basename, formats, colorScheme, themeName, quiet, cameraConfig, fast, clean, hide, waitFor } = params;
  const theme = getTheme(themeName);
  const mobile = board.frame === "mobile" || board.preset === "mobile-showcase";
  const effectiveFps = fast ? Math.max(8, Math.round(board.fps / 2)) : board.fps;
  const layout = computeLayout({
    width: board.width,
    chrome: board.chrome,
    frame: board.frame,
    kind: board.type,
    mobile,
    viewport: board.viewport,
    scale: fast ? 1 : 2,
  });

  const tmpDir = path.join(os.tmpdir(), `readme-film-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await resetDir(tmpDir);

  let stopServer: (() => Promise<void>) | undefined;
  let storyboardPath: string | undefined;
  let finalTitle = board.title ?? board.name ?? "Demo";

  try {
    const session = await openPage({
      width: layout.contentWidth,
      height: layout.contentHeight,
      scale: layout.scale,
      colorScheme,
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
        camera: { scale: 1, cx: layout.contentWidth / 2, cy: layout.contentHeight / 2, spotlight: 0 },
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
        log(`Recording terminal demo (${themeName}, ${layout.canvasWidth}x${layout.canvasHeight} @ ${board.fps}fps)...`, quiet);
        await runTerminalSteps(session.page, writer, visual, steps, effectiveFps, cwd, theme, quiet);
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
        log(`Opening ${url} (${colorScheme})...`, quiet);
        await session.page.goto(url, { waitUntil: "networkidle" }).catch(async () => {
          await session.page.goto(url, { waitUntil: "domcontentloaded" });
        });
        await applyPageHygiene(session.page, {
          clean,
          hide,
          waitFor,
        });
        await session.page.waitForTimeout(fast ? 80 : 220);
        const pageTitle = await session.page.title();
        if (!board.title && pageTitle) {
          writer.setTitle(pageTitle);
          finalTitle = pageTitle;
        }
        await refresh(session.page, visual);
        await writer.hold(visual, framesFor(fast ? 0.25 : 0.45, effectiveFps));

        const isAutoMode = Boolean(options.auto) || board.steps.length === 0;
        let steps = board.steps;
        if (isAutoMode) {
          const discovered = await discoverPage(session.page);
          steps = autoStoryboard(discovered, board.caption);
          board.steps = steps;
          if (!board.name && discovered.heading) {
            board.name =
              discovered.heading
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

        const flagsLabel = [
          themeName,
          colorScheme,
          mobile ? "mobile" : null,
          cameraConfig.autoZoom ? "auto-zoom" : null,
          cameraConfig.spotlight ? "spotlight" : null,
        ]
          .filter(Boolean)
          .join(", ");
        log(
          `Recording browser demo (${flagsLabel}, ${layout.canvasWidth}x${layout.canvasHeight} @ ${board.fps}fps)...`,
          quiet,
        );
        await runBrowserSteps(
          session.page,
          writer,
          visual,
          steps,
          effectiveFps,
          layout,
          board.keystrokeHud !== false,
          cameraConfig,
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
      let webmPath: string | undefined;
      let gifBytes: number | undefined;
      const maxMb = board.maxMb ?? 5;

      if (formats.includes("gif")) {
        gifPath = path.join(outDir, `${basename}.gif`);
        if (ffmpegOk) {
          if (fast) {
            await encodeGifFfmpeg(tmpDir, effectiveFps, layout.canvasWidth, gifPath, 128, effectiveFps, 4);
            gifBytes = (await stat(gifPath)).size;
          } else {
            const budget = await encodeGifWithinBudget(tmpDir, effectiveFps, layout.canvasWidth, gifPath, maxMb);
          gifBytes = budget.bytes;
          if (budget.attempts > 1) {
            log(
              `  Auto-tuned GIF to fit ${maxMb} MB budget (${(budget.bytes / (1024 * 1024)).toFixed(2)} MB @ ${budget.width}px, ${budget.fps}fps, ${budget.colors} colors)`,
              quiet,
            );
          }
          }
        } else {
          await encodeGifFallback(writer.frames, board.fps, gifPath);
          gifBytes = (await stat(gifPath)).size;
        }
      }

      if (formats.includes("mp4")) {
        if (ffmpegOk) {
          mp4Path = path.join(outDir, `${basename}.mp4`);
          await encodeMp4(tmpDir, effectiveFps, mp4Path);
        } else if (formats.length === 1) {
          throw new FilmError("ffmpeg is required for --format mp4. Install ffmpeg or use --format gif.");
        } else {
          log("ffmpeg not found — skipped MP4 export.", quiet);
        }
      }

      if (formats.includes("webm")) {
        if (ffmpegOk) {
          webmPath = path.join(outDir, `${basename}.webm`);
          await encodeWebm(tmpDir, effectiveFps, webmPath);
        } else if (formats.length === 1) {
          throw new FilmError("ffmpeg is required for --format webm. Install ffmpeg or use --format gif.");
        } else {
          log("ffmpeg not found — skipped WebM export.", quiet);
        }
      }

      return {
        artifacts: {
          gif: gifPath,
          mp4: mp4Path,
          webm: webmPath,
          poster: posterPath,
          gifBytes,
          frames: writer.frames.length,
          durationMs: Math.round((writer.frames.length / effectiveFps) * 1000),
        },
        storyboardPath,
        title: finalTitle,
      };
    } finally {
      await session.close();
    }
  } finally {
    if (stopServer) await stopServer();
    await rm(tmpDir, { recursive: true, force: true });
  }
}

async function writeGithubOutput(filePath: string, result: RecordResult, cwd: string): Promise<void> {
  const rel = (p?: string) => (p ? path.relative(cwd, p).replaceAll("\\", "/") || path.basename(p) : "");
  const sizeKb = result.gifBytes ? String(Math.round(result.gifBytes / 1024)) : "0";
  const delimiter = `README_FILM_EOF_${Date.now()}`;
  const lines = [
    `gif-path=${rel(result.gif)}`,
    `mp4-path=${rel(result.mp4)}`,
    `webm-path=${rel(result.webm)}`,
    `size-kb=${sizeKb}`,
    `embed-markdown<<${delimiter}`,
    result.embedMarkdown,
    delimiter,
    "",
  ].join("\n");
  await appendFile(filePath, lines, "utf8");
}


function estimateDurationSeconds(steps: Step[], kind: Storyboard["type"]): number {
  if (steps.length === 0) return kind === "terminal" ? 4.5 : 8.5;
  let total = 0.6;
  for (const s of steps) {
    if (s.kind === "pause") total += s.seconds;
    else if (s.kind === "wait") total += Math.max(0.15, s.ms / 1000);
    else if (s.kind === "caption") total += 0.25 + (s.duration ?? 0);
    else if (s.kind === "click") total += 0.9;
    else if (s.kind === "type") total += 0.5 + s.text.length * (s.delay / 1000);
    else if (s.kind === "hover") total += 0.55;
    else if (s.kind === "hotkey") total += 0.35 + (s.hold ?? 0.75);
    else if (s.kind === "press") total += 0.3 + (s.hold ?? 0.55);
    else if (s.kind === "zoom") total += s.duration + (s.hold ?? 0) + (s.return ? 0.5 : 0);
    else if (s.kind === "scroll") total += 0.7;
    else if (s.kind === "run") total += 2.2;
    else total += 0.4;
  }
  return Math.round(total * 10) / 10;
}

export async function buildDryRunPlan(options: RecordOptions = {}): Promise<DryRunPlan> {
  const cwd = options.cwd ?? process.cwd();
  const board = await resolveBoard(options, cwd);
  const outDir = resolveFrom(cwd, options.outDir ?? ".");
  const basename = options.basename ?? "demo";
  const formats: SingleFormat[] =
    options.formats ?? (options.format ? parseFormats(options.format) : board.formats ?? ["gif", "mp4"]);
  const cameraConfig = resolveCameraConfig(board, options);
  const dualTheme = Boolean(options.dualTheme ?? board.dualTheme);
  const fast = Boolean(options.fast);
  const fps = fast ? Math.max(8, Math.round(board.fps / 2)) : board.fps;
  const mobile = board.frame === "mobile" || board.preset === "mobile-showcase";
  const layout = computeLayout({
    width: board.width,
    chrome: board.chrome,
    frame: board.frame,
    kind: board.type,
    mobile,
    viewport: board.viewport,
    scale: fast ? 1 : 2,
  });

  const serveCommand = options.serve ?? board.serve?.command;
  const serveTimeoutMs = options.serveTimeout ?? board.serve?.timeoutMs ?? (serveCommand ? 30_000 : undefined);
  const waitFor = options.waitFor ?? board.capture?.waitFor ?? board.serve?.readySelector;
  const clean = options.clean ?? board.capture?.clean ?? false;
  const hide = [...(board.capture?.hide ?? []), ...(options.hide ?? [])];
  const target = board.type === "terminal"
    ? (options.command ?? "storyboard terminal steps")
    : (board.url ?? board.serve?.url ?? options.target ?? "(auto-detect)");

  const stems = dualTheme ? [`${basename}-light`, `${basename}-dark`] : [basename];
  const outputs: string[] = [];
  for (const stem of stems) {
    for (const fmt of formats) {
      outputs.push(path.relative(cwd, path.join(outDir, `${stem}.${fmt}`)).replaceAll("\\", "/"));
    }
    const posterName = stem === "demo" ? "poster.png" : `${stem}-poster.png`;
    outputs.push(path.relative(cwd, path.join(outDir, posterName)).replaceAll("\\", "/"));
  }

  const estSec = estimateDurationSeconds(board.steps, board.type);
  const estFrames = Math.round(estSec * fps) * (dualTheme ? 2 : 1);

  return {
    kind: board.type,
    target,
    serveCommand,
    serveTimeoutMs,
    waitFor,
    clean,
    hide,
    theme: board.theme,
    dualTheme,
    frame: board.frame ?? (mobile ? "mobile" : board.chrome ? "window" : "none"),
    viewport: { width: layout.contentWidth, height: layout.contentHeight },
    canvas: { width: layout.canvasWidth, height: layout.canvasHeight },
    fps,
    fast,
    autoZoom: cameraConfig.autoZoom,
    spotlight: cameraConfig.spotlight,
    formats,
    maxMb: board.maxMb ?? 5,
    stepsCount: board.steps.length,
    estimatedDurationSec: estSec,
    estimatedFrames: estFrames,
    outputs,
    injectFile: options.inject,
    injectId: options.injectId,
  };
}

export function formatDryRunPlan(plan: DryRunPlan): string {
  const lines = [
    "readme-film dry-run plan (no browser or ffmpeg launched):",
    `  Kind:        ${plan.kind}`,
    `  Target:      ${plan.target}`,
    ...(plan.serveCommand ? [`  Dev server:  ${plan.serveCommand} (timeout ${plan.serveTimeoutMs}ms)`] : []),
    ...(plan.waitFor ? [`  Wait for:    ${plan.waitFor}`] : []),
    `  Hygiene:     clean=${plan.clean}${plan.hide.length ? `, hide=[${plan.hide.join(", ")}]` : ""}`,
    `  Style:       theme=${plan.theme}${plan.dualTheme ? " (dual-theme light+dark)" : ""}, frame=${plan.frame}`,
    `  Camera:      autoZoom=${plan.autoZoom}, spotlight=${plan.spotlight}`,
    `  Canvas:      ${plan.canvas.width}x${plan.canvas.height} (viewport ${plan.viewport.width}x${plan.viewport.height}) @ ${plan.fps}fps${plan.fast ? " [FAST DRAFT]" : ""}`,
    `  Formats:     ${plan.formats.join(", ")} (GIF budget <= ${plan.maxMb} MB)`,
    `  Estimate:    ~${plan.estimatedDurationSec}s (~${plan.estimatedFrames} frames, ${plan.stepsCount} explicit steps)`,
    `  Outputs:`,
    ...plan.outputs.map((o) => `    - ${o}`),
    ...(plan.injectFile
      ? [`  README sync: ${plan.injectFile}${plan.injectId ? ` (id: ${plan.injectId})` : ""}`]
      : []),
  ];
  return lines.join("\n");
}

export async function record(options: RecordOptions = {}): Promise<RecordResult> {
  const cwd = options.cwd ?? process.cwd();
  const quiet = Boolean(options.quiet);
  const board = await resolveBoard(options, cwd);
  const outDir = resolveFrom(cwd, options.outDir ?? ".");
  const basename = options.basename ?? "demo";
  const formats: SingleFormat[] =
    options.formats ?? (options.format ? parseFormats(options.format) : board.formats ?? ["gif", "mp4"]);
  const cameraConfig = resolveCameraConfig(board, options);
  const dualTheme = Boolean(options.dualTheme ?? board.dualTheme);
  const fast = Boolean(options.fast);
  const clean = options.clean ?? board.capture?.clean ?? false;
  const hide = [...(board.capture?.hide ?? []), ...(options.hide ?? [])];
  const waitFor = options.waitFor ?? board.capture?.waitFor ?? board.serve?.readySelector;
  const serveCommand = options.serve ?? board.serve?.command;
  const serveTimeoutMs = options.serveTimeout ?? board.serve?.timeoutMs ?? 30_000;

  if (!board.url && board.serve?.url) {
    board.url = board.serve.url;
  }

  await ensureDir(outDir);

  let stopDevServer: (() => Promise<void>) | undefined;
  if (serveCommand && board.type === "browser") {
    const targetUrl = board.url ?? options.target;
    if (!targetUrl || !isHttpUrl(targetUrl)) {
      throw new FilmError("--serve requires an http(s) URL (e.g. http://127.0.0.1:3000)");
    }
    const handle = await startDevServer({
      command: serveCommand,
      url: targetUrl,
      cwd,
      timeoutMs: serveTimeoutMs,
      quiet,
    });
    stopDevServer = handle.stop;
  }

  let result: RecordResult;

  try {
    if (dualTheme) {
      const pair = resolveDualThemePair(board.theme);
      const lightPass = await recordSinglePass({
        board,
        options,
        cwd,
        outDir,
        basename: `${basename}-light`,
        formats,
        colorScheme: "light",
        themeName: pair.light,
        quiet,
        cameraConfig,
        fast,
        clean,
        hide,
        waitFor,
      });
      const darkPass = await recordSinglePass({
        board,
        options: { ...options, saveStoryboard: false },
        cwd,
        outDir,
        basename: `${basename}-dark`,
        formats,
        colorScheme: "dark",
        themeName: pair.dark,
        quiet,
        cameraConfig,
        fast,
        clean,
        hide,
        waitFor,
      });

      const embedMarkdown = buildEmbedMarkdown({
        alt: lightPass.title,
        lightGif: lightPass.artifacts.gif,
        darkGif: darkPass.artifacts.gif,
        lightPoster: lightPass.artifacts.poster,
        darkPoster: darkPass.artifacts.poster,
        cwd,
      });

      result = {
        gif: lightPass.artifacts.gif,
        mp4: lightPass.artifacts.mp4,
        webm: lightPass.artifacts.webm,
        poster: lightPass.artifacts.poster,
        storyboardPath: lightPass.storyboardPath,
        gifBytes: lightPass.artifacts.gifBytes,
        markdown: embedMarkdown,
        embedMarkdown,
        dualTheme: true,
        light: lightPass.artifacts,
        dark: darkPass.artifacts,
        frames: lightPass.artifacts.frames + darkPass.artifacts.frames,
        durationMs: lightPass.artifacts.durationMs,
        outDir,
      };
    } else {
      const pass = await recordSinglePass({
        board,
        options,
        cwd,
        outDir,
        basename,
        formats,
        colorScheme: options.colorScheme ?? (getTheme(board.theme).chromeStyle === "dark" ? "dark" : "light"),
        themeName: board.theme,
        quiet,
        cameraConfig,
        fast,
        clean,
        hide,
        waitFor,
      });

      const embedMarkdown = buildEmbedMarkdown({
        alt: pass.title,
        gif: pass.artifacts.gif,
        mp4: pass.artifacts.mp4,
        webm: pass.artifacts.webm,
        poster: pass.artifacts.poster,
        cwd,
      });

      result = {
        gif: pass.artifacts.gif,
        mp4: pass.artifacts.mp4,
        webm: pass.artifacts.webm,
        poster: pass.artifacts.poster,
        storyboardPath: pass.storyboardPath,
        gifBytes: pass.artifacts.gifBytes,
        markdown: embedMarkdown,
        embedMarkdown,
        dualTheme: false,
        frames: pass.artifacts.frames,
        durationMs: pass.artifacts.durationMs,
        outDir,
      };
    }
  } finally {
    if (stopDevServer) {
      await stopDevServer();
    }
  }

  if (options.inject) {
    const injectTarget = resolveFrom(cwd, options.inject);
    const inj = await injectReadmeEmbed({
      filePath: injectTarget,
      embed: result.embedMarkdown,
      id: options.injectId,
    });
    log(
      inj.updated
        ? `Injected demo embed into ${path.relative(cwd, inj.filePath) || inj.filePath}`
        : `README embed already up to date in ${path.relative(cwd, inj.filePath) || inj.filePath}`,
      quiet,
    );
  }

  if (options.githubOutput) {
    await writeGithubOutput(options.githubOutput, result, cwd);
  }

  return result;
}
