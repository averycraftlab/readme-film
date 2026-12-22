import sharp from "sharp";
import type {
  CameraState,
  CaptionState,
  CursorState,
  Layout,
  RippleState,
  StoryboardKind,
  Theme,
} from "../types.js";
import { clamp, escapeXml, measureLabel, mulberry32 } from "../util.js";
import { mapContentPoint } from "./layout.js";

export interface ComposeInput {
  content: Buffer;
  layout: Layout;
  theme: Theme;
  chrome: boolean;
  title: string;
  kind: StoryboardKind;
  mobile?: boolean;
  cursor: CursorState;
  ripple?: RippleState | null;
  caption?: CaptionState | null;
  camera: CameraState;
}

const noiseCache = new Map<string, Buffer>();

function svgBuffer(svg: string): Buffer {
  return Buffer.from(svg);
}

async function noiseOverlay(width: number, height: number, amount: number): Promise<Buffer> {
  const key = `${width}x${height}:${amount}`;
  const cached = noiseCache.get(key);
  if (cached) return cached;
  const rand = mulberry32(0x51f15e);
  const pixels = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const n = Math.floor(rand() * 255);
    const a = Math.floor(amount * 255);
    const o = i * 4;
    pixels[o] = n;
    pixels[o + 1] = n;
    pixels[o + 2] = n;
    pixels[o + 3] = a;
  }
  const png = await sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer();
  noiseCache.set(key, png);
  return png;
}

function backgroundSvg(layout: Layout, theme: Theme): string {
  const w = layout.canvasWidth * layout.scale;
  const h = layout.canvasHeight * layout.scale;
  const stops = theme.background.stops
    .map((stop) => `<stop offset="${stop.offset}" stop-color="${stop.color}"/>`)
    .join("");
  return `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient>
    <radialGradient id="g1" cx="18%" cy="12%" r="55%">
      <stop offset="0" stop-color="${theme.background.glow}"/>
      <stop offset="1" stop-color="rgba(0,0,0,0)"/>
    </radialGradient>
    <radialGradient id="g2" cx="86%" cy="88%" r="50%">
      <stop offset="0" stop-color="${theme.background.glow2}"/>
      <stop offset="1" stop-color="rgba(0,0,0,0)"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <rect width="${w}" height="${h}" fill="url(#g1)"/>
  <rect width="${w}" height="${h}" fill="url(#g2)"/>
</svg>`;
}

function titleBarSvg(layout: Layout, theme: Theme, title: string, mobile: boolean): string {
  const s = layout.scale;
  const w = layout.windowWidth * s;
  const h = layout.titleBarHeight * s;
  const lights = theme.window.traffic
    .map((color, i) => {
      const cx = (18 + i * 20) * s;
      const cy = h / 2;
      return `<circle cx="${cx}" cy="${cy}" r="${6 * s}" fill="${color}"/>`;
    })
    .join("");
  const label = escapeXml(title || (mobile ? "" : "readme-film"));
  const fontSize = 12.5 * s;
  return `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="${theme.window.titleBar}"/>
  <rect y="${h - s}" width="${w}" height="${s}" fill="${theme.window.titleBarBorder}"/>
  ${mobile ? "" : lights}
  <text x="${w / 2}" y="${h / 2 + fontSize * 0.35}" text-anchor="middle"
    font-family="Inter, 'Noto Sans', sans-serif" font-size="${fontSize}" font-weight="500"
    fill="${theme.window.titleText}">${label}</text>
</svg>`;
}

function cursorSvg(theme: Theme, scale: number, pressed: boolean): { buffer: Buffer; hotX: number; hotY: number } {
  const s = scale * (pressed ? 0.92 : 1);
  const w = Math.ceil(22 * s);
  const h = Math.ceil(28 * s);
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 22 28">
  <defs>
    <filter id="sh" x="-40%" y="-40%" width="180%" height="180%">
      <feDropShadow dx="0" dy="1.1" stdDeviation="1.1" flood-color="#000" flood-opacity="0.45"/>
    </filter>
  </defs>
  <path filter="url(#sh)" d="M2.1 1.6 L2.1 22.4 L7.2 17.6 L10.7 25.6 L13.8 24.2 L10.2 16.1 L17.6 16.1 Z"
    fill="${theme.cursor.fill}" stroke="${theme.cursor.stroke}" stroke-width="1.35" stroke-linejoin="round"/>
</svg>`;
  return { buffer: svgBuffer(svg), hotX: 2.1 * s, hotY: 1.6 * s };
}

function rippleSvg(theme: Theme, scale: number, progress: number): Buffer {
  const p = clamp(progress, 0, 1);
  const size = Math.ceil(72 * scale);
  const r = (8 + p * 24) * scale;
  const opacity = (1 - p) * 0.85;
  const cx = size / 2;
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${theme.cursor.ripple}" stroke-width="${2.4 * scale}" opacity="${opacity}"/>
  <circle cx="${cx}" cy="${cx}" r="${r * 0.45}" fill="${theme.cursor.ripple}" opacity="${opacity * 0.18}"/>
</svg>`;
  return svgBuffer(svg);
}

function captionSvg(layout: Layout, theme: Theme, caption: CaptionState): { buffer: Buffer; width: number; height: number } {
  const s = layout.scale;
  const fontSize = 15 * s;
  const padX = 18 * s;
  const padY = 10 * s;
  const textW = measureLabel(caption.text, fontSize);
  const width = Math.ceil(Math.min(layout.windowWidth * s - 32 * s, textW + padX * 2));
  const height = Math.ceil(fontSize + padY * 2);
  const radius = height / 2;
  const opacity = clamp(caption.opacity, 0, 1);
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <rect x="${0.5 * s}" y="${0.5 * s}" width="${width - s}" height="${height - s}" rx="${radius}"
    fill="${theme.caption.bg}" stroke="${theme.caption.border}" stroke-width="${s}" opacity="${opacity}"/>
  <text x="${width / 2}" y="${height / 2 + fontSize * 0.35}" text-anchor="middle"
    font-family="Inter, 'Noto Sans', sans-serif" font-size="${fontSize}" font-weight="560"
    fill="${theme.caption.text}" opacity="${opacity}">${escapeXml(caption.text)}</text>
</svg>`;
  return { buffer: svgBuffer(svg), width, height };
}

async function applyCamera(content: Buffer, layout: Layout, camera: CameraState): Promise<Buffer> {
  const s = layout.scale;
  const width = Math.round(layout.contentWidth * s);
  const height = Math.round(layout.contentHeight * s);
  const resized = await sharp(content).resize(width, height, { fit: "fill" }).png().toBuffer();
  const scale = Math.max(1, camera.scale);
  if (scale <= 1.001) {
    return resized;
  }
  const cropW = Math.max(1, Math.round(width / scale));
  const cropH = Math.max(1, Math.round(height / scale));
  let left = Math.round(camera.cx * s - cropW / 2);
  let top = Math.round(camera.cy * s - cropH / 2);
  left = clamp(left, 0, Math.max(0, width - cropW));
  top = clamp(top, 0, Math.max(0, height - cropH));
  return sharp(resized)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(width, height, { kernel: "lanczos3" })
    .png()
    .toBuffer();
}

async function roundedMask(width: number, height: number, radius: number): Promise<Buffer> {
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <rect width="${width}" height="${height}" rx="${radius}" ry="${radius}" fill="#fff"/>
</svg>`;
  return sharp(svgBuffer(svg)).png().toBuffer();
}

export async function composeFrame(input: ComposeInput): Promise<Buffer> {
  const { layout, theme } = input;
  const s = layout.scale;
  const canvasW = Math.round(layout.canvasWidth * s);
  const canvasH = Math.round(layout.canvasHeight * s);
  const winW = Math.round(layout.windowWidth * s);
  const winH = Math.round(layout.windowHeight * s);
  const radius = Math.round(layout.radius * s);
  const winX = Math.round(layout.windowX * s);
  const winY = Math.round(layout.windowY * s);

  const background = await sharp(svgBuffer(backgroundSvg(layout, theme))).png().toBuffer();
  const noise = await noiseOverlay(canvasW, canvasH, theme.background.noise);

  const content = await applyCamera(input.content, layout, input.camera);
  const contentLayer = await sharp({
    create: {
      width: winW,
      height: winH,
      channels: 4,
      background: theme.window.contentBg,
    },
  })
    .composite([
      ...(input.chrome && layout.titleBarHeight > 0
        ? [{ input: svgBuffer(titleBarSvg(layout, theme, input.title, Boolean(input.mobile))), top: 0, left: 0 }]
        : []),
      { input: content, top: Math.round(layout.titleBarHeight * s), left: 0 },
    ])
    .png()
    .toBuffer();

  const overlays: sharp.OverlayOptions[] = [];

  if (input.ripple && input.ripple.progress < 1) {
    const mapped = mapContentPoint(input.ripple.x, input.ripple.y, input.camera, layout);
    const ripple = rippleSvg(theme, s, input.ripple.progress);
    const size = Math.ceil(72 * s);
    overlays.push({
      input: ripple,
      left: Math.round(mapped.x * s - size / 2),
      top: Math.round(mapped.y * s - size / 2),
    });
  }

  if (input.cursor.visible) {
    const mapped = mapContentPoint(input.cursor.x, input.cursor.y, input.camera, layout);
    const cursor = cursorSvg(theme, s, input.cursor.pressed);
    overlays.push({
      input: cursor.buffer,
      left: Math.round(mapped.x * s - cursor.hotX),
      top: Math.round(mapped.y * s - cursor.hotY),
    });
  }

  let framed = contentLayer;
  if (overlays.length > 0) {
    framed = await sharp(contentLayer).composite(overlays).png().toBuffer();
  }

  const mask = await roundedMask(winW, winH, radius);
  const rounded = await sharp(framed).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();

  const borderSvg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${winW}" height="${winH}">
  <rect x="${0.5 * s}" y="${0.5 * s}" width="${winW - s}" height="${winH - s}" rx="${radius}" ry="${radius}"
    fill="none" stroke="${theme.window.border}" stroke-width="${s}"/>
</svg>`;
  const bordered = await sharp(rounded)
    .composite([{ input: svgBuffer(borderSvg), top: 0, left: 0 }])
    .png()
    .toBuffer();

  const shadowPad = Math.round(theme.window.shadowBlur * s);
  const shadowCanvasW = canvasW;
  const shadowCanvasH = canvasH;
  const shadowRect = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${shadowCanvasW}" height="${shadowCanvasH}">
  <rect x="${winX}" y="${winY + Math.round(10 * s)}" width="${winW}" height="${winH}" rx="${radius}" ry="${radius}"
    fill="${theme.window.shadow}"/>
</svg>`;
  const shadow = await sharp(svgBuffer(shadowRect)).blur(Math.max(0.3, theme.window.shadowBlur * 0.45 * s)).png().toBuffer();

  const layers: sharp.OverlayOptions[] = [
    { input: noise, blend: "overlay" },
    { input: shadow, top: 0, left: 0 },
    { input: bordered, top: winY, left: winX },
  ];

  if (input.caption && input.caption.text && input.caption.opacity > 0.02) {
    const pill = captionSvg(layout, theme, input.caption);
    const left = Math.round(winX + (winW - pill.width) / 2);
    const top =
      input.caption.position === "top"
        ? Math.round(Math.max(8 * s, winY - pill.height - 12 * s))
        : Math.round(winY + winH + 12 * s);
    layers.push({ input: pill.buffer, left, top });
  }

  void shadowPad;
  return sharp(background).composite(layers).png().toBuffer();
}

export async function downscaleFrame(frame: Buffer, layout: Layout): Promise<Buffer> {
  return sharp(frame)
    .resize(layout.canvasWidth, layout.canvasHeight, { kernel: "lanczos3" })
    .png()
    .toBuffer();
}

export async function solidContent(layout: Layout, color = "#dbe4f0"): Promise<Buffer> {
  return sharp({
    create: {
      width: Math.round(layout.contentWidth * layout.scale),
      height: Math.round(layout.contentHeight * layout.scale),
      channels: 4,
      background: color,
    },
  })
    .png()
    .toBuffer();
}
