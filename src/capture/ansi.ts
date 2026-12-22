import { escapeXml } from "../util.js";

const BASIC: Record<number, string> = {
  30: "#3f3f46",
  31: "#f87171",
  32: "#4ade80",
  33: "#facc15",
  34: "#60a5fa",
  35: "#e879f9",
  36: "#22d3ee",
  37: "#e4e4e7",
  90: "#71717a",
  91: "#fca5a5",
  92: "#86efac",
  93: "#fde047",
  94: "#93c5fd",
  95: "#f0abfc",
  96: "#67e8f9",
  97: "#fafafa",
};

const BG: Record<number, string> = {
  40: "#18181b",
  41: "#7f1d1d",
  42: "#14532d",
  43: "#713f12",
  44: "#1e3a8a",
  45: "#701a75",
  46: "#155e75",
  47: "#e4e4e7",
};

function xterm256(index: number): string {
  if (index < 16) {
    const table = [
      "#18181b", "#ef4444", "#22c55e", "#eab308", "#3b82f6", "#d946ef", "#06b6d4", "#e4e4e7",
      "#71717a", "#f87171", "#4ade80", "#facc15", "#60a5fa", "#e879f9", "#22d3ee", "#fafafa",
    ];
    return table[index] ?? "#e4e4e7";
  }
  if (index >= 232) {
    const v = 8 + (index - 232) * 10;
    return `rgb(${v},${v},${v})`;
  }
  const n = index - 16;
  const r = Math.floor(n / 36);
  const g = Math.floor((n % 36) / 6);
  const b = n % 6;
  const conv = (c: number) => (c === 0 ? 0 : 55 + c * 40);
  return `rgb(${conv(r)},${conv(g)},${conv(b)})`;
}

interface Style {
  fg?: string;
  bg?: string;
  bold: boolean;
  dim: boolean;
}

function applyCodes(style: Style, codes: number[]): Style {
  const next = { ...style };
  for (let i = 0; i < codes.length; i += 1) {
    const code = codes[i] ?? 0;
    if (code === 0) {
      next.fg = undefined;
      next.bg = undefined;
      next.bold = false;
      next.dim = false;
    } else if (code === 1) next.bold = true;
    else if (code === 2) next.dim = true;
    else if (code === 22) {
      next.bold = false;
      next.dim = false;
    } else if (BASIC[code]) next.fg = BASIC[code];
    else if (BG[code]) next.bg = BG[code];
    else if (code === 39) next.fg = undefined;
    else if (code === 49) next.bg = undefined;
    else if (code === 38 && codes[i + 1] === 5) {
      next.fg = xterm256(codes[i + 2] ?? 7);
      i += 2;
    } else if (code === 38 && codes[i + 1] === 2) {
      next.fg = `rgb(${codes[i + 2] ?? 255},${codes[i + 3] ?? 255},${codes[i + 4] ?? 255})`;
      i += 4;
    } else if (code === 48 && codes[i + 1] === 5) {
      next.bg = xterm256(codes[i + 2] ?? 0);
      i += 2;
    } else if (code === 48 && codes[i + 1] === 2) {
      next.bg = `rgb(${codes[i + 2] ?? 0},${codes[i + 3] ?? 0},${codes[i + 4] ?? 0})`;
      i += 4;
    }
  }
  return next;
}

export function ansiToHtml(input: string, fallback = "#e8ecf8"): string {
  const text = input.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
  let style: Style = { bold: false, dim: false };
  let html = "";
  const re = /\u001b\[([0-9;]*)m/g;
  let last = 0;
  let match: RegExpExecArray | null;
  const flush = (chunk: string) => {
    if (!chunk) return;
    const color = style.fg ?? fallback;
    const weight = style.bold ? "700" : "450";
    const opacity = style.dim ? "0.7" : "1";
    const bg = style.bg ? `background:${style.bg};` : "";
    html += `<span style="color:${color};font-weight:${weight};opacity:${opacity};${bg}">${escapeXml(chunk)}</span>`;
  };
  while ((match = re.exec(text))) {
    flush(text.slice(last, match.index));
    const codes = (match[1] || "0").split(";").map((part) => Number(part || "0"));
    style = applyCodes(style, codes);
    last = match.index + match[0].length;
  }
  flush(text.slice(last));
  return html.replaceAll("\n", "<br/>");
}

export function stripAnsi(input: string): string {
  return input.replace(/\u001b\[[0-9;]*m/g, "");
}
