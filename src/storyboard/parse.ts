import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import type {
  CaptionPosition,
  Step,
  Storyboard,
  StoryboardKind,
  ThemeName,
} from "../types.js";
import { FilmError } from "../util.js";
import { isThemeName } from "../themes.js";
import { applyPreset, defaultThemeFor, isPresetName } from "./presets.js";

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new FilmError(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new FilmError(`${label} must be a non-empty string`);
  }
  return value;
}

function asNumber(value: unknown, label: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  throw new FilmError(`${label} must be a number`);
}

function captionPosition(value: unknown): CaptionPosition {
  return value === "top" ? "top" : "bottom";
}

function parseStep(raw: unknown, index: number): Step {
  const label = `steps[${index}]`;
  if (typeof raw === "string") {
    throw new FilmError(`${label} must be an object or shorthand mapping, got a string`);
  }
  const step = asRecord(raw, label);

  if ("goto" in step) return { kind: "goto", url: asString(step.goto, `${label}.goto`) };
  if ("wait" in step) {
    const wait = asNumber(step.wait, `${label}.wait`);
    return { kind: "wait", ms: wait <= 20 ? wait * 1000 : wait };
  }
  if ("click" in step) {
    if (typeof step.click === "string") return { kind: "click", selector: step.click };
    const click = asRecord(step.click, `${label}.click`);
    return { kind: "click", selector: asString(click.selector, `${label}.click.selector`) };
  }
  if ("type" in step) {
    if (typeof step.type === "string") {
      throw new FilmError(`${label}.type needs a selector; use { selector, text }`);
    }
    const typed = asRecord(step.type, `${label}.type`);
    return {
      kind: "type",
      selector: asString(typed.selector, `${label}.type.selector`),
      text: typeof typed.text === "string" ? typed.text : asString(typed.value, `${label}.type.text`),
      delay: typed.delay === undefined ? 42 : asNumber(typed.delay, `${label}.type.delay`),
      clear: typed.clear === true,
    };
  }
  if ("hover" in step) {
    if (typeof step.hover === "string") return { kind: "hover", selector: step.hover };
    const hover = asRecord(step.hover, `${label}.hover`);
    return { kind: "hover", selector: asString(hover.selector, `${label}.hover.selector`) };
  }
  if ("scroll" in step) {
    if (typeof step.scroll === "number") return { kind: "scroll", y: step.scroll };
    const scroll = asRecord(step.scroll, `${label}.scroll`);
    return {
      kind: "scroll",
      y: scroll.y === undefined ? 240 : asNumber(scroll.y, `${label}.scroll.y`),
      selector: typeof scroll.selector === "string" ? scroll.selector : undefined,
    };
  }
  if ("zoom" in step) {
    if (typeof step.zoom === "number") {
      return { kind: "zoom", scale: step.zoom, duration: 0.7 };
    }
    const zoom = asRecord(step.zoom, `${label}.zoom`);
    return {
      kind: "zoom",
      selector: typeof zoom.selector === "string" ? zoom.selector : undefined,
      x: zoom.x === undefined ? undefined : asNumber(zoom.x, `${label}.zoom.x`),
      y: zoom.y === undefined ? undefined : asNumber(zoom.y, `${label}.zoom.y`),
      scale: zoom.scale === undefined ? 1.35 : asNumber(zoom.scale, `${label}.zoom.scale`),
      duration: zoom.duration === undefined ? 0.7 : asNumber(zoom.duration, `${label}.zoom.duration`),
    };
  }
  if ("caption" in step) {
    if (typeof step.caption === "string") {
      return { kind: "caption", text: step.caption, position: "bottom" };
    }
    if (step.caption === null || step.caption === false) {
      return { kind: "hideCaption" };
    }
    const caption = asRecord(step.caption, `${label}.caption`);
    return {
      kind: "caption",
      text: asString(caption.text, `${label}.caption.text`),
      position: captionPosition(caption.position),
      duration: caption.duration === undefined ? undefined : asNumber(caption.duration, `${label}.caption.duration`),
    };
  }
  if ("pause" in step) return { kind: "pause", seconds: asNumber(step.pause, `${label}.pause`) };
  if ("run" in step) return { kind: "run", command: asString(step.run, `${label}.run`) };
  if (step.action === "hideCaption") return { kind: "hideCaption" };

  throw new FilmError(
    `${label} is missing a known action (goto, wait, click, type, hover, scroll, zoom, caption, pause, run)`,
  );
}

export function parseStoryboardObject(raw: unknown, sourcePath?: string): Storyboard {
  const data = Array.isArray(raw) ? { steps: raw } : asRecord(raw, "storyboard");
  const kind: StoryboardKind = data.type === "terminal" ? "terminal" : "browser";
  const preset = typeof data.preset === "string" && isPresetName(data.preset) ? data.preset : undefined;
  if (typeof data.preset === "string" && !preset) {
    throw new FilmError(`Unknown preset "${data.preset}". Use hero-15s, cli-quick, or mobile-showcase.`);
  }
  const themeRaw = typeof data.theme === "string" ? data.theme : defaultThemeFor(kind, preset);
  if (!isThemeName(themeRaw)) {
    throw new FilmError(`Unknown theme "${themeRaw}". Use midnight, aurora, paper, or obsidian.`);
  }
  const stepsRaw = data.steps;
  if (stepsRaw !== undefined && !Array.isArray(stepsRaw)) {
    throw new FilmError("storyboard.steps must be an array");
  }
  const steps = (stepsRaw ?? []).map((step, index) => parseStep(step, index));
  const viewport =
    data.viewport && typeof data.viewport === "object"
      ? {
          width: asNumber((data.viewport as Record<string, unknown>).width, "viewport.width"),
          height: asNumber((data.viewport as Record<string, unknown>).height, "viewport.height"),
        }
      : undefined;

  const board: Storyboard = {
    name: typeof data.name === "string" ? data.name : undefined,
    type: kind,
    theme: themeRaw as ThemeName,
    width: data.width === undefined ? 1120 : asNumber(data.width, "width"),
    fps: data.fps === undefined ? 16 : asNumber(data.fps, "fps"),
    chrome: data.chrome === false ? false : true,
    url: typeof data.url === "string" ? data.url : undefined,
    viewport,
    preset,
    caption: typeof data.caption === "string" ? data.caption : undefined,
    title: typeof data.title === "string" ? data.title : undefined,
    steps,
    sourcePath,
  };
  return applyPreset(board, preset);
}

export function parseStoryboardText(text: string, filename = "storyboard.yaml"): Storyboard {
  const trimmed = text.trim();
  if (!trimmed) throw new FilmError(`${filename} is empty`);
  const raw = filename.endsWith(".json") || trimmed.startsWith("{") || trimmed.startsWith("[")
    ? JSON.parse(trimmed)
    : YAML.parse(trimmed);
  return parseStoryboardObject(raw, filename);
}

export async function loadStoryboard(filePath: string): Promise<Storyboard> {
  const text = await readFile(filePath, "utf8");
  const board = parseStoryboardText(text, path.basename(filePath));
  board.sourcePath = filePath;
  return board;
}

export function findStoryboardFile(cwd: string, explicit?: string): string | undefined {
  if (explicit) return path.resolve(cwd, explicit);
  const candidates = ["readme-film.yaml", "readme-film.yml", "readme-film.json"];
  return candidates.map((name) => path.join(cwd, name)).find((file) => existsSync(file));
}
