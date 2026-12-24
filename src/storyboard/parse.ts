import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { isThemeName } from "../themes.js";
import type {
  CameraConfig,
  CaptionPosition,
  FrameKind,
  PresetName,
  Step,
  StepZoomOption,
  Storyboard,
  ThemeName,
} from "../types.js";
import { FilmError, clamp, normalizeFrameKind, parseFormats } from "../util.js";
import { applyPreset, defaultThemeFor, isPresetName } from "./presets.js";

function asNumber(value: unknown, field: string): number {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new FilmError(`Storyboard field "${field}" must be a number`);
  }
  return num;
}

function asPosition(value: unknown): CaptionPosition {
  return value === "top" ? "top" : "bottom";
}

function parseStepZoom(value: unknown, field: string): boolean | number | StepZoomOption | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return clamp(asNumber(value, field), 1.05, 2.2);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const cfg = value as Record<string, unknown>;
    return {
      scale: cfg.scale === undefined ? undefined : clamp(asNumber(cfg.scale, `${field}.scale`), 1.05, 2.2),
      duration: cfg.duration === undefined ? undefined : asNumber(cfg.duration, `${field}.duration`),
      hold: cfg.hold === undefined ? undefined : asNumber(cfg.hold, `${field}.hold`),
      spotlight: cfg.spotlight === undefined ? undefined : Boolean(cfg.spotlight),
    };
  }
  throw new FilmError(`Storyboard field "${field}" must be boolean, number, or object`);
}

function parseKeys(value: unknown, index: number): string[] {
  if (Array.isArray(value)) {
    const keys = value.map((v) => String(v).trim()).filter(Boolean);
    if (keys.length === 0) throw new FilmError(`Step ${index + 1}: hotkey needs at least one key`);
    return keys;
  }
  if (typeof value === "string") {
    const keys = value.split("+").map((v) => v.trim()).filter(Boolean);
    if (keys.length === 0) throw new FilmError(`Step ${index + 1}: hotkey needs at least one key`);
    return keys;
  }
  throw new FilmError(`Step ${index + 1}: hotkey must be a string like "Meta+K" or string[]`);
}

function parseStep(raw: unknown, index: number): Step {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new FilmError(`Step ${index + 1} must be an object`);
  }
  const obj = raw as Record<string, unknown>;

  if ("goto" in obj) {
    return { kind: "goto", url: String(obj.goto) };
  }
  if ("wait" in obj) {
    const val = asNumber(obj.wait, `steps[${index}].wait`);
    return { kind: "wait", ms: val < 20 ? Math.round(val * 1000) : Math.round(val) };
  }
  if ("pause" in obj) {
    return { kind: "pause", seconds: asNumber(obj.pause, `steps[${index}].pause`) };
  }
  if ("click" in obj) {
    if (typeof obj.click === "string") {
      return {
        kind: "click",
        selector: obj.click,
        zoom: parseStepZoom(obj.zoom, `steps[${index}].zoom`),
      };
    }
    const cfg = obj.click as Record<string, unknown>;
    return {
      kind: "click",
      selector: String(cfg.selector ?? ""),
      zoom: parseStepZoom(cfg.zoom ?? obj.zoom, `steps[${index}].click.zoom`),
    };
  }
  if ("hover" in obj) {
    return { kind: "hover", selector: String(obj.hover) };
  }
  if ("run" in obj) {
    return { kind: "run", command: String(obj.run) };
  }
  if ("hideCaption" in obj || "hide_caption" in obj) {
    return { kind: "hideCaption" };
  }
  if ("hotkey" in obj) {
    if (typeof obj.hotkey === "string" || Array.isArray(obj.hotkey)) {
      return { kind: "hotkey", keys: parseKeys(obj.hotkey, index), hold: 0.75 };
    }
    const cfg = obj.hotkey as Record<string, unknown>;
    return {
      kind: "hotkey",
      keys: parseKeys(cfg.keys, index),
      hold: cfg.hold === undefined ? 0.75 : asNumber(cfg.hold, `steps[${index}].hotkey.hold`),
    };
  }
  if ("press" in obj) {
    if (typeof obj.press === "string") {
      return { kind: "press", key: obj.press, hold: 0.55 };
    }
    const cfg = obj.press as Record<string, unknown>;
    return {
      kind: "press",
      key: String(cfg.key ?? ""),
      hold: cfg.hold === undefined ? 0.55 : asNumber(cfg.hold, `steps[${index}].press.hold`),
    };
  }
  if ("type" in obj) {
    const cfg = obj.type as Record<string, unknown>;
    if (!cfg || typeof cfg !== "object") {
      throw new FilmError(`Step ${index + 1}: "type" must be an object with selector and text`);
    }
    return {
      kind: "type",
      selector: String(cfg.selector ?? ""),
      text: String(cfg.text ?? ""),
      delay: cfg.delay === undefined ? 42 : asNumber(cfg.delay, `steps[${index}].type.delay`),
      clear: cfg.clear === undefined ? true : Boolean(cfg.clear),
      zoom: parseStepZoom(cfg.zoom ?? obj.zoom, `steps[${index}].type.zoom`),
    };
  }
  if ("scroll" in obj) {
    if (typeof obj.scroll === "number") {
      return { kind: "scroll", y: obj.scroll };
    }
    const cfg = obj.scroll as Record<string, unknown>;
    return {
      kind: "scroll",
      y: asNumber(cfg.y ?? 240, `steps[${index}].scroll.y`),
      selector: cfg.selector ? String(cfg.selector) : undefined,
    };
  }
  if ("zoom" in obj) {
    if (typeof obj.zoom === "number") {
      return { kind: "zoom", scale: obj.zoom, duration: 0.6 };
    }
    const cfg = obj.zoom as Record<string, unknown>;
    return {
      kind: "zoom",
      selector: cfg.selector ? String(cfg.selector) : undefined,
      x: cfg.x === undefined ? undefined : asNumber(cfg.x, `steps[${index}].zoom.x`),
      y: cfg.y === undefined ? undefined : asNumber(cfg.y, `steps[${index}].zoom.y`),
      scale: cfg.scale === undefined ? 1.4 : asNumber(cfg.scale, `steps[${index}].zoom.scale`),
      duration: cfg.duration === undefined ? 0.6 : asNumber(cfg.duration, `steps[${index}].zoom.duration`),
      spotlight: cfg.spotlight === undefined ? undefined : Boolean(cfg.spotlight),
      hold: cfg.hold === undefined ? undefined : asNumber(cfg.hold, `steps[${index}].zoom.hold`),
      return: cfg.return === undefined ? undefined : Boolean(cfg.return),
    };
  }
  if ("caption" in obj) {
    if (typeof obj.caption === "string") {
      return { kind: "caption", text: obj.caption, position: "bottom" };
    }
    const cfg = obj.caption as Record<string, unknown>;
    return {
      kind: "caption",
      text: String(cfg.text ?? ""),
      position: asPosition(cfg.position),
      duration: cfg.duration === undefined ? undefined : asNumber(cfg.duration, `steps[${index}].caption.duration`),
    };
  }

  throw new FilmError(`Step ${index + 1} does not match a known action`);
}

function parseCamera(raw: unknown): CameraConfig | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const cfg = raw as Record<string, unknown>;
  const autoZoomRaw = cfg.autoZoom ?? cfg.auto_zoom;
  const zoomScaleRaw = cfg.zoomScale ?? cfg.zoom_scale;
  const spotlightRaw = cfg.spotlight;
  const spotlightOpacityRaw = cfg.spotlightOpacity ?? cfg.spotlight_opacity;
  const holdRaw = cfg.holdSeconds ?? cfg.hold_seconds;
  return {
    autoZoom: autoZoomRaw === undefined ? undefined : Boolean(autoZoomRaw),
    zoomScale: zoomScaleRaw === undefined ? undefined : clamp(asNumber(zoomScaleRaw, "camera.zoomScale"), 1.05, 2.2),
    spotlight: spotlightRaw === undefined ? undefined : Boolean(spotlightRaw),
    spotlightOpacity:
      spotlightOpacityRaw === undefined
        ? undefined
        : clamp(asNumber(spotlightOpacityRaw, "camera.spotlightOpacity"), 0.05, 0.75),
    holdSeconds: holdRaw === undefined ? undefined : Math.max(0.1, asNumber(holdRaw, "camera.holdSeconds")),
  };
}


function parseServe(raw: unknown): import("../types.js").ServeConfig | undefined {
  if (!raw) return undefined;
  if (typeof raw === "string") {
    return { command: raw };
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new FilmError('Storyboard field "serve" must be a command string or object');
  }
  const cfg = raw as Record<string, unknown>;
  const command = String(cfg.command ?? "").trim();
  if (!command) {
    throw new FilmError('Storyboard field "serve.command" is required');
  }
  const timeoutRaw = cfg.timeoutMs ?? cfg.timeout_ms;
  const readyRaw = cfg.readySelector ?? cfg.ready_selector;
  return {
    command,
    url: typeof cfg.url === "string" ? cfg.url : undefined,
    readySelector: typeof readyRaw === "string" ? readyRaw : undefined,
    timeoutMs: timeoutRaw === undefined ? undefined : Math.max(1000, asNumber(timeoutRaw, "serve.timeoutMs")),
  };
}

function parseCapture(raw: unknown): import("../types.js").CaptureConfig | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const cfg = raw as Record<string, unknown>;
  const waitRaw = cfg.waitFor ?? cfg.wait_for;
  let hide: string[] | undefined;
  if (Array.isArray(cfg.hide)) {
    hide = cfg.hide.map(String).map((s) => s.trim()).filter(Boolean);
  } else if (typeof cfg.hide === "string") {
    hide = cfg.hide.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return {
    clean: cfg.clean === undefined ? undefined : Boolean(cfg.clean),
    hide,
    waitFor: typeof waitRaw === "string" ? waitRaw : undefined,
  };
}

export function parseStoryboardObject(raw: unknown, sourcePath?: string): Storyboard {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new FilmError("Storyboard root must be a YAML or JSON object");
  }
  const data = raw as Record<string, unknown>;
  const presetRaw = data.preset === undefined ? undefined : String(data.preset);
  if (presetRaw !== undefined && !isPresetName(presetRaw)) {
    throw new FilmError(`Unknown preset "${presetRaw}". Use hero-15s, cli-quick, or mobile-showcase.`);
  }
  const preset = presetRaw as PresetName | undefined;
  const kind = data.type === "terminal" || preset === "cli-quick" ? "terminal" : "browser";
  const themeRaw =
    data.theme === undefined || String(data.theme) === "auto"
      ? defaultThemeFor(kind, preset)
      : String(data.theme);
  if (!isThemeName(themeRaw)) {
    throw new FilmError(`Unknown theme "${themeRaw}". Use auto, mineral, slate, obsidian, paper, midnight, or aurora.`);
  }
  const frameNormalized: FrameKind | undefined =
    data.frame === undefined ? undefined : normalizeFrameKind(String(data.frame));

  const stepsRaw = data.steps as unknown[] | undefined;
  if (stepsRaw !== undefined && !Array.isArray(stepsRaw)) {
    throw new FilmError("Storyboard field \"steps\" must be a list");
  }
  const steps = (stepsRaw ?? []).map((step, index) => parseStep(step, index));
  const viewport =
    data.viewport && typeof data.viewport === "object"
      ? {
          width: asNumber((data.viewport as Record<string, unknown>).width, "viewport.width"),
          height: asNumber((data.viewport as Record<string, unknown>).height, "viewport.height"),
        }
      : undefined;

  const formatsRaw = data.formats ?? data.format;
  const formats =
    formatsRaw === undefined
      ? undefined
      : Array.isArray(formatsRaw)
        ? parseFormats(formatsRaw.map(String).join(","))
        : parseFormats(String(formatsRaw));

  const board: Storyboard = {
    name: typeof data.name === "string" ? data.name : undefined,
    type: kind,
    theme: themeRaw as ThemeName,
    width: data.width === undefined ? 1120 : asNumber(data.width, "width"),
    fps: data.fps === undefined ? 16 : asNumber(data.fps, "fps"),
    chrome: data.chrome === false || frameNormalized === "none" ? false : true,
    frame: frameNormalized,
    keystrokeHud: data.keystrokeHud === false || data.keystroke_hud === false ? false : true,
    maxMb:
      data.maxMb === undefined && data.max_mb === undefined
        ? 5
        : asNumber(data.maxMb ?? data.max_mb, "maxMb"),
    camera: parseCamera(data.camera),
    serve: parseServe(data.serve),
    capture: parseCapture(data.capture),
    dualTheme: Boolean(data.dualTheme ?? data.dual_theme ?? false),
    formats,
    url: typeof data.url === "string" ? data.url : parseServe(data.serve)?.url,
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
  const raw =
    filename.endsWith(".json") || trimmed.startsWith("{") || trimmed.startsWith("[")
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
