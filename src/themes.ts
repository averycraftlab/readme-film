import type { Theme, ThemeName } from "./types.js";

export const THEME_NAMES: ThemeName[] = ["mineral", "slate", "obsidian", "paper", "midnight", "aurora"];

const THEMES: Record<ThemeName, Theme> = {
  mineral: {
    name: "mineral",
    background: {
      stops: [
        { offset: 0, color: "#ece6dc" },
        { offset: 0.52, color: "#dfd7ca" },
        { offset: 1, color: "#cfc5b5" },
      ],
      glow: "rgba(255, 252, 245, 0.72)",
      glow2: "rgba(182, 162, 134, 0.24)",
      noise: 0.032,
    },
    window: {
      radius: 14,
      border: "rgba(44, 38, 30, 0.12)",
      highlight: "rgba(255, 255, 255, 0.65)",
      shadow: "rgba(42, 34, 22, 0.24)",
      contactShadow: "rgba(28, 22, 14, 0.34)",
      shadowBlur: 44,
      titleBar: "#f7f5f0",
      titleBarBorder: "rgba(38, 32, 24, 0.08)",
      titleText: "rgba(56, 48, 38, 0.64)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#ffffff",
    },
    caption: {
      bg: "rgba(22, 21, 19, 0.86)",
      text: "#faf8f4",
      border: "rgba(255, 255, 255, 0.14)",
    },
    hud: {
      bg: "rgba(22, 21, 19, 0.84)",
      keyBg: "rgba(255, 255, 255, 0.14)",
      keyBorder: "rgba(255, 255, 255, 0.24)",
      text: "#faf8f4",
      border: "rgba(255, 255, 255, 0.16)",
    },
    cursor: {
      fill: "#111113",
      stroke: "#ffffff",
      ripple: "rgba(37, 99, 235, 0.85)",
    },
    terminal: {
      bg: "#17171a",
      fg: "#f4f3ef",
      prompt: "#86efac",
      muted: "#9ca3af",
      titleBar: "#222226",
    },
    chromeStyle: "light",
  },
  slate: {
    name: "slate",
    background: {
      stops: [
        { offset: 0, color: "#1d2530" },
        { offset: 0.48, color: "#141a23" },
        { offset: 1, color: "#0b0f16" },
      ],
      glow: "rgba(148, 179, 214, 0.18)",
      glow2: "rgba(56, 114, 168, 0.16)",
      noise: 0.04,
    },
    window: {
      radius: 14,
      border: "rgba(226, 236, 248, 0.13)",
      highlight: "rgba(255, 255, 255, 0.16)",
      shadow: "rgba(2, 6, 14, 0.62)",
      contactShadow: "rgba(0, 0, 0, 0.72)",
      shadowBlur: 48,
      titleBar: "#171c24",
      titleBarBorder: "rgba(255, 255, 255, 0.07)",
      titleText: "rgba(218, 226, 238, 0.68)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#0f1218",
    },
    caption: {
      bg: "rgba(10, 13, 19, 0.84)",
      text: "#f1f5f9",
      border: "rgba(255, 255, 255, 0.14)",
    },
    hud: {
      bg: "rgba(13, 17, 24, 0.86)",
      keyBg: "rgba(255, 255, 255, 0.12)",
      keyBorder: "rgba(255, 255, 255, 0.22)",
      text: "#f8fafc",
      border: "rgba(255, 255, 255, 0.16)",
    },
    cursor: {
      fill: "#111318",
      stroke: "#ffffff",
      ripple: "rgba(96, 165, 250, 0.92)",
    },
    terminal: {
      bg: "#10141b",
      fg: "#e8eef7",
      prompt: "#7dd3fc",
      muted: "#8b98ab",
      titleBar: "#171c24",
    },
    chromeStyle: "dark",
  },
  obsidian: {
    name: "obsidian",
    background: {
      stops: [
        { offset: 0, color: "#1c1d21" },
        { offset: 0.5, color: "#111215" },
        { offset: 1, color: "#070709" },
      ],
      glow: "rgba(255, 255, 255, 0.07)",
      glow2: "rgba(120, 140, 165, 0.1)",
      noise: 0.045,
    },
    window: {
      radius: 14,
      border: "rgba(255, 255, 255, 0.11)",
      highlight: "rgba(255, 255, 255, 0.15)",
      shadow: "rgba(0, 0, 0, 0.68)",
      contactShadow: "rgba(0, 0, 0, 0.8)",
      shadowBlur: 50,
      titleBar: "#15161a",
      titleBarBorder: "rgba(255, 255, 255, 0.06)",
      titleText: "rgba(228, 228, 231, 0.64)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#0b0c0f",
    },
    caption: {
      bg: "rgba(9, 9, 11, 0.86)",
      text: "#fafafa",
      border: "rgba(255, 255, 255, 0.13)",
    },
    hud: {
      bg: "rgba(12, 12, 15, 0.88)",
      keyBg: "rgba(255, 255, 255, 0.12)",
      keyBorder: "rgba(255, 255, 255, 0.22)",
      text: "#fafafa",
      border: "rgba(255, 255, 255, 0.15)",
    },
    cursor: {
      fill: "#111113",
      stroke: "#ffffff",
      ripple: "rgba(56, 189, 248, 0.9)",
    },
    terminal: {
      bg: "#0e0f12",
      fg: "#ececf1",
      prompt: "#67e8f9",
      muted: "#71717a",
      titleBar: "#15161a",
    },
    chromeStyle: "dark",
  },
  paper: {
    name: "paper",
    background: {
      stops: [
        { offset: 0, color: "#f6f3ec" },
        { offset: 0.55, color: "#ede8de" },
        { offset: 1, color: "#e2dbd0" },
      ],
      glow: "rgba(255, 255, 255, 0.78)",
      glow2: "rgba(196, 178, 150, 0.22)",
      noise: 0.03,
    },
    window: {
      radius: 14,
      border: "rgba(52, 44, 34, 0.11)",
      highlight: "rgba(255, 255, 255, 0.7)",
      shadow: "rgba(52, 40, 24, 0.2)",
      contactShadow: "rgba(32, 24, 14, 0.28)",
      shadowBlur: 40,
      titleBar: "#faf8f4",
      titleBarBorder: "rgba(52, 44, 34, 0.08)",
      titleText: "rgba(60, 50, 38, 0.6)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#ffffff",
    },
    caption: {
      bg: "rgba(28, 25, 23, 0.86)",
      text: "#fafaf9",
      border: "rgba(255, 255, 255, 0.12)",
    },
    hud: {
      bg: "rgba(28, 25, 23, 0.86)",
      keyBg: "rgba(255, 255, 255, 0.14)",
      keyBorder: "rgba(255, 255, 255, 0.24)",
      text: "#fafaf9",
      border: "rgba(255, 255, 255, 0.15)",
    },
    cursor: {
      fill: "#18181b",
      stroke: "#ffffff",
      ripple: "rgba(217, 119, 6, 0.85)",
    },
    terminal: {
      bg: "#1c1917",
      fg: "#f5f0e8",
      prompt: "#86efac",
      muted: "#a8a29e",
      titleBar: "#292524",
    },
    chromeStyle: "light",
  },
  midnight: {
    name: "midnight",
    background: {
      stops: [
        { offset: 0, color: "#151d30" },
        { offset: 0.48, color: "#0e1424" },
        { offset: 1, color: "#070b14" },
      ],
      glow: "rgba(96, 140, 220, 0.24)",
      glow2: "rgba(56, 118, 178, 0.16)",
      noise: 0.042,
    },
    window: {
      radius: 14,
      border: "rgba(255, 255, 255, 0.13)",
      highlight: "rgba(255, 255, 255, 0.16)",
      shadow: "rgba(0, 4, 14, 0.6)",
      contactShadow: "rgba(0, 0, 0, 0.74)",
      shadowBlur: 46,
      titleBar: "#181e2c",
      titleBarBorder: "rgba(255, 255, 255, 0.07)",
      titleText: "rgba(226, 232, 248, 0.7)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#0f1117",
    },
    caption: {
      bg: "rgba(10, 13, 22, 0.84)",
      text: "#f6f7fb",
      border: "rgba(255, 255, 255, 0.14)",
    },
    hud: {
      bg: "rgba(12, 16, 26, 0.86)",
      keyBg: "rgba(255, 255, 255, 0.12)",
      keyBorder: "rgba(255, 255, 255, 0.22)",
      text: "#f8fafc",
      border: "rgba(255, 255, 255, 0.16)",
    },
    cursor: {
      fill: "#111318",
      stroke: "#ffffff",
      ripple: "rgba(96, 165, 250, 0.9)",
    },
    terminal: {
      bg: "#111520",
      fg: "#e8ecf8",
      prompt: "#7dd3a7",
      muted: "#8b93a7",
      titleBar: "#181e2c",
    },
    chromeStyle: "dark",
  },
  aurora: {
    name: "aurora",
    background: {
      stops: [
        { offset: 0, color: "#152b30" },
        { offset: 0.48, color: "#111f2a" },
        { offset: 1, color: "#0b141e" },
      ],
      glow: "rgba(94, 210, 198, 0.2)",
      glow2: "rgba(186, 212, 232, 0.14)",
      noise: 0.038,
    },
    window: {
      radius: 14,
      border: "rgba(255, 255, 255, 0.15)",
      highlight: "rgba(255, 255, 255, 0.22)",
      shadow: "rgba(4, 10, 18, 0.56)",
      contactShadow: "rgba(2, 6, 12, 0.68)",
      shadowBlur: 46,
      titleBar: "#f4f6f8",
      titleBarBorder: "rgba(15, 23, 42, 0.08)",
      titleText: "rgba(30, 41, 59, 0.64)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#ffffff",
    },
    caption: {
      bg: "rgba(12, 18, 26, 0.84)",
      text: "#f8fafc",
      border: "rgba(255, 255, 255, 0.15)",
    },
    hud: {
      bg: "rgba(14, 20, 28, 0.86)",
      keyBg: "rgba(255, 255, 255, 0.14)",
      keyBorder: "rgba(255, 255, 255, 0.24)",
      text: "#f8fafc",
      border: "rgba(255, 255, 255, 0.16)",
    },
    cursor: {
      fill: "#0f172a",
      stroke: "#ffffff",
      ripple: "rgba(45, 212, 191, 0.92)",
    },
    terminal: {
      bg: "#10161d",
      fg: "#e7eef8",
      prompt: "#5eead4",
      muted: "#8aa0b8",
      titleBar: "#171f29",
    },
    chromeStyle: "light",
  },
};

export function isThemeName(value: string): value is ThemeName {
  return THEME_NAMES.includes(value as ThemeName);
}

export function getTheme(name: ThemeName | string | undefined): Theme {
  if (name && isThemeName(name)) {
    return THEMES[name];
  }
  return THEMES.mineral;
}
