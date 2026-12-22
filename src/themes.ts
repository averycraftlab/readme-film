import type { Theme, ThemeName } from "./types.js";

export const THEME_NAMES: ThemeName[] = ["midnight", "aurora", "paper", "obsidian"];

const THEMES: Record<ThemeName, Theme> = {
  midnight: {
    name: "midnight",
    background: {
      stops: [
        { offset: 0, color: "#1b2450" },
        { offset: 0.48, color: "#10162f" },
        { offset: 1, color: "#070914" },
      ],
      glow: "rgba(99, 132, 255, 0.38)",
      glow2: "rgba(168, 85, 247, 0.22)",
      noise: 0.045,
    },
    window: {
      radius: 14,
      border: "rgba(255,255,255,0.14)",
      shadow: "rgba(0,0,0,0.55)",
      shadowBlur: 42,
      titleBar: "#1c1f2b",
      titleBarBorder: "rgba(255,255,255,0.06)",
      titleText: "rgba(232,236,255,0.72)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#0f1117",
    },
    caption: {
      bg: "rgba(10,12,20,0.78)",
      text: "#f6f7fb",
      border: "rgba(255,255,255,0.14)",
    },
    cursor: {
      fill: "#ffffff",
      stroke: "#111318",
      ripple: "rgba(125, 168, 255, 0.9)",
    },
    terminal: {
      bg: "#12141c",
      fg: "#e8ecf8",
      prompt: "#7dd3a7",
      muted: "#8b93a7",
      titleBar: "#1c1f2b",
    },
    chromeStyle: "dark",
  },
  aurora: {
    name: "aurora",
    background: {
      stops: [
        { offset: 0, color: "#12343c" },
        { offset: 0.42, color: "#1a2150" },
        { offset: 1, color: "#2a1240" },
      ],
      glow: "rgba(45, 212, 191, 0.34)",
      glow2: "rgba(232, 121, 249, 0.28)",
      noise: 0.04,
    },
    window: {
      radius: 14,
      border: "rgba(255,255,255,0.16)",
      shadow: "rgba(4, 8, 20, 0.5)",
      shadowBlur: 44,
      titleBar: "#f4f6fb",
      titleBarBorder: "rgba(15,23,42,0.08)",
      titleText: "rgba(30,41,59,0.62)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#ffffff",
    },
    caption: {
      bg: "rgba(12,16,28,0.76)",
      text: "#f8fafc",
      border: "rgba(255,255,255,0.16)",
    },
    cursor: {
      fill: "#ffffff",
      stroke: "#0f172a",
      ripple: "rgba(45, 212, 191, 0.95)",
    },
    terminal: {
      bg: "#10151c",
      fg: "#e7eef8",
      prompt: "#5eead4",
      muted: "#8aa0b8",
      titleBar: "#171d27",
    },
    chromeStyle: "light",
  },
  paper: {
    name: "paper",
    background: {
      stops: [
        { offset: 0, color: "#f7f1e6" },
        { offset: 0.55, color: "#efe6d6" },
        { offset: 1, color: "#e4d8c4" },
      ],
      glow: "rgba(255,255,255,0.7)",
      glow2: "rgba(214, 168, 110, 0.28)",
      noise: 0.035,
    },
    window: {
      radius: 14,
      border: "rgba(80,60,30,0.12)",
      shadow: "rgba(70, 48, 20, 0.22)",
      shadowBlur: 36,
      titleBar: "#fbf8f2",
      titleBarBorder: "rgba(80,60,30,0.08)",
      titleText: "rgba(68,52,32,0.58)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#ffffff",
    },
    caption: {
      bg: "rgba(42,32,20,0.82)",
      text: "#fffaf2",
      border: "rgba(255,255,255,0.12)",
    },
    cursor: {
      fill: "#ffffff",
      stroke: "#1c1917",
      ripple: "rgba(180, 83, 9, 0.85)",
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
  obsidian: {
    name: "obsidian",
    background: {
      stops: [
        { offset: 0, color: "#16171c" },
        { offset: 0.5, color: "#0c0d10" },
        { offset: 1, color: "#050506" },
      ],
      glow: "rgba(255,255,255,0.06)",
      glow2: "rgba(56, 189, 248, 0.12)",
      noise: 0.05,
    },
    window: {
      radius: 14,
      border: "rgba(255,255,255,0.1)",
      shadow: "rgba(0,0,0,0.7)",
      shadowBlur: 48,
      titleBar: "#141518",
      titleBarBorder: "rgba(255,255,255,0.06)",
      titleText: "rgba(228,228,231,0.62)",
      traffic: ["#ff5f57", "#febc2e", "#28c840"],
      contentBg: "#0b0c0f",
    },
    caption: {
      bg: "rgba(8,8,10,0.82)",
      text: "#fafafa",
      border: "rgba(255,255,255,0.12)",
    },
    cursor: {
      fill: "#ffffff",
      stroke: "#09090b",
      ripple: "rgba(56, 189, 248, 0.9)",
    },
    terminal: {
      bg: "#0e0f12",
      fg: "#ececf1",
      prompt: "#67e8f9",
      muted: "#71717a",
      titleBar: "#141518",
    },
    chromeStyle: "dark",
  },
};

export function isThemeName(value: string): value is ThemeName {
  return THEME_NAMES.includes(value as ThemeName);
}

export function getTheme(name: ThemeName | string | undefined): Theme {
  if (name && isThemeName(name)) {
    return THEMES[name];
  }
  return THEMES.midnight;
}
