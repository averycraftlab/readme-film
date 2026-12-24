import { mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutQuad(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - (1 - x) * (1 - x);
}

/**
 * Analytically solved underdamped spring curve normalized to f(0)=0, f(1)=1.
 * Produces Screen Studio-style crisp acceleration with subtle 3-5% settle overshoot.
 */
export function springEase(t: number, damping = 0.78, frequency = 7.2): number {
  const x = clamp(t, 0, 1);
  if (x === 0) return 0;
  if (x === 1) return 1;
  const decay = Math.exp(-damping * frequency * x);
  const wd = frequency * Math.sqrt(Math.max(0.01, 1 - damping * damping));
  const raw = 1 - decay * (Math.cos(wd * x) + (damping * frequency / wd) * Math.sin(wd * x));
  const endDecay = Math.exp(-damping * frequency);
  const endRaw = 1 - endDecay * (Math.cos(wd) + (damping * frequency / wd) * Math.sin(wd));
  return endRaw !== 0 ? raw / endRaw : raw;
}

/**
 * Evaluate a quadratic bezier point at parameter t (can slightly exceed 1 for spring settle).
 */
export function quadBezier(
  from: { x: number; y: number },
  control: { x: number; y: number },
  to: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
  };
}

export function formatKeyLabel(raw: string): string {
  const key = raw.trim();
  const lower = key.toLowerCase();
  if (lower === "meta" || lower === "cmd" || lower === "command" || lower === "super") return "⌘";
  if (lower === "shift") return "⇧";
  if (lower === "alt" || lower === "option") return "⌥";
  if (lower === "control" || lower === "ctrl") return "⌃";
  if (lower === "enter" || lower === "return") return "↵";
  if (lower === "escape" || lower === "esc") return "Esc";
  if (lower === "backspace") return "⌫";
  if (lower === "tab") return "⇥";
  if (lower === "space" || lower === " ") return "Space";
  if (lower === "arrowup") return "↑";
  if (lower === "arrowdown") return "↓";
  if (lower === "arrowleft") return "←";
  if (lower === "arrowright") return "→";
  return key.length === 1 ? key.toUpperCase() : key;
}

export function toPlaywrightKey(raw: string): string {
  const key = raw.trim();
  const lower = key.toLowerCase();
  if (lower === "cmd" || lower === "command" || lower === "super" || lower === "⌘") return "Meta";
  if (lower === "ctrl" || lower === "⌃") return "Control";
  if (lower === "option" || lower === "⌥") return "Alt";
  if (lower === "⇧") return "Shift";
  if (lower === "return" || lower === "↵") return "Enter";
  if (lower === "esc") return "Escape";
  if (lower === "space") return "Space";
  if (key.length === 1) return key.toLowerCase();
  return key;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

export function isProbablyUrl(value: string): boolean {
  return isHttpUrl(value) || value.startsWith("file://");
}

export async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
}

export async function resetDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
}

export function resolveFrom(cwd: string, maybeRelative: string): string {
  return path.isAbsolute(maybeRelative) ? maybeRelative : path.resolve(cwd, maybeRelative);
}

export function fileExists(filePath: string): boolean {
  return existsSync(filePath);
}

export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function measureLabel(text: string, size: number): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    width += code > 255 ? size * 0.98 : size * 0.56;
  }
  return width;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  };
}

export function log(message: string, quiet = false): void {
  if (!quiet) {
    process.stderr.write(`${message}\n`);
  }
}

export class FilmError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FilmError";
  }
}


export function normalizeFrameKind(value: string): "window" | "mobile" | "none" {
  const lower = value.trim().toLowerCase();
  if (lower === "window" || lower === "macos" || lower === "browser") return "window";
  if (lower === "mobile" || lower === "phone" || lower === "iphone") return "mobile";
  if (lower === "none" || lower === "minimal") return "none";
  throw new FilmError(`Unknown frame "${value}". Use macos, browser, window, mobile, minimal, or none.`);
}

export function parseFormats(value: string | undefined): Array<"gif" | "mp4" | "webm"> {
  if (!value) return ["gif", "mp4"];
  const raw = value.trim().toLowerCase();
  if (raw === "both") return ["gif", "mp4"];
  const parts = raw
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    throw new FilmError("Format list cannot be empty. Use gif, mp4, webm, or both.");
  }
  const result: Array<"gif" | "mp4" | "webm"> = [];
  for (const part of parts) {
    if (part === "both") {
      if (!result.includes("gif")) result.push("gif");
      if (!result.includes("mp4")) result.push("mp4");
    } else if (part === "gif" || part === "mp4" || part === "webm") {
      if (!result.includes(part)) result.push(part);
    } else {
      throw new FilmError(`Unknown format "${part}". Use gif, mp4, webm, or both.`);
    }
  }
  return result;
}

export function formatRelativeAssetPath(cwd: string, filePath: string): string {
  const rel = path.relative(cwd, filePath).replaceAll("\\", "/") || path.basename(filePath);
  return rel.startsWith(".") ? rel : `./${rel}`;
}

export function buildEmbedMarkdown(options: {
  alt: string;
  gif?: string;
  mp4?: string;
  webm?: string;
  poster?: string;
  lightGif?: string;
  darkGif?: string;
  lightPoster?: string;
  darkPoster?: string;
  cwd: string;
}): string {
  const alt = options.alt || "Demo";
  if (options.lightGif && options.darkGif) {
    const lightSrc = formatRelativeAssetPath(options.cwd, options.lightGif);
    const darkSrc = formatRelativeAssetPath(options.cwd, options.darkGif);
    return [
      "<picture>",
      `  <source media="(prefers-color-scheme: dark)" srcset="${darkSrc}" />`,
      `  <source media="(prefers-color-scheme: light)" srcset="${lightSrc}" />`,
      `  <img alt="${alt}" src="${lightSrc}" />`,
      "</picture>",
    ].join("\n");
  }
  if (options.lightPoster && options.darkPoster && !options.gif) {
    const lightSrc = formatRelativeAssetPath(options.cwd, options.lightPoster);
    const darkSrc = formatRelativeAssetPath(options.cwd, options.darkPoster);
    return [
      "<picture>",
      `  <source media="(prefers-color-scheme: dark)" srcset="${darkSrc}" />`,
      `  <source media="(prefers-color-scheme: light)" srcset="${lightSrc}" />`,
      `  <img alt="${alt}" src="${lightSrc}" />`,
      "</picture>",
    ].join("\n");
  }
  if (options.gif) {
    const src = formatRelativeAssetPath(options.cwd, options.gif);
    return `![${alt}](${src})`;
  }
  if (options.mp4) {
    const src = formatRelativeAssetPath(options.cwd, options.mp4);
    const posterAttr = options.poster
      ? ` poster="${formatRelativeAssetPath(options.cwd, options.poster)}"`
      : "";
    return `<video src="${src}"${posterAttr} autoplay loop muted playsinline></video>`;
  }
  if (options.webm) {
    const src = formatRelativeAssetPath(options.cwd, options.webm);
    return `<video src="${src}" autoplay loop muted playsinline></video>`;
  }
  if (options.poster) {
    const src = formatRelativeAssetPath(options.cwd, options.poster);
    return `![${alt}](${src})`;
  }
  return `![${alt}](./demo.gif)`;
}
