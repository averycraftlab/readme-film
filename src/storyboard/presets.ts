import type { PresetName, Storyboard, ThemeName } from "../types.js";

export const PRESET_NAMES: PresetName[] = ["hero-15s", "cli-quick", "mobile-showcase"];

export function isPresetName(value: string): value is PresetName {
  return PRESET_NAMES.includes(value as PresetName);
}

export function applyPreset(board: Storyboard, preset: PresetName | undefined): Storyboard {
  if (!preset) return board;
  if (preset === "hero-15s") {
    return {
      ...board,
      preset,
      type: board.type === "terminal" ? "terminal" : "browser",
      theme: board.theme ?? "mineral",
      fps: board.fps || 16,
      width: board.width || 1120,
      chrome: board.chrome,
      frame: board.frame ?? "window",
    };
  }
  if (preset === "cli-quick") {
    return {
      ...board,
      preset,
      type: "terminal",
      theme: board.theme ?? "obsidian",
      fps: board.fps || 16,
      width: board.width || 1080,
      frame: board.frame ?? "window",
    };
  }
  return {
    ...board,
    preset,
    type: "browser",
    theme: board.theme ?? "paper",
    fps: board.fps || 16,
    width: board.width || 720,
    frame: board.frame ?? "mobile",
    viewport: board.viewport ?? { width: 390, height: 844 },
  };
}

export function defaultThemeFor(kind: Storyboard["type"], preset?: PresetName): ThemeName {
  if (preset === "cli-quick" || kind === "terminal") return "obsidian";
  if (preset === "mobile-showcase") return "paper";
  if (preset === "hero-15s") return "mineral";
  return "slate";
}
