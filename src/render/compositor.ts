import sharp from "sharp";
import type {
  CameraState,
  CaptionState,
  CursorState,
  KeystrokeState,
  Layout,
  RippleState,
  StoryboardKind,
  Theme,
} from "../types.js";
import { clamp, escapeXml, formatKeyLabel, measureLabel, mulberry32 } from "../util.js";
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
  keystroke?: KeystrokeState | null;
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
    <radialGradient id="g1" cx="20%" cy="14%" r="58%">
      <stop offset="0" stop-color="${theme.background.glow}"/>
      <stop offset="1" stop-color="rgba(0,0,0,0)"/>
    </radialGradient>
    <radialGradient id="g2" cx="84%" cy="86%" r="52%">
      <stop offset="0" stop-color="${theme.background.glow2}"/>
      <stop offset="1" stop-color="rgba(0,0,0,0)"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <rect width="${w}" height="${h}" fill="url(#g1)"/>
  <rect width="${w}" height="${h}" fill="url(#g2)"/>
</svg>`;
}

function titleBarSvg(layout: Layout, theme: Theme, title: string): string {
  const s = layout.scale;
  const w = layout.windowWidth * s;
  const h = layout.titleBarHeight * s;
  const lights = theme.window.traffic
    .map((color, i) => {
      const cx = (18 + i * 20) * s;
      const cy = h / 2;
      return `<circle cx="${cx}" cy="${cy}" r="${6 * s}" fill="${color}" stroke="rgba(0,0,0,0.12)" stroke-width="${0.75 * s}"/>`;
    })
    .join("");
  const label = escapeXml(title || "readme-film");
  const fontSize = 12.5 * s;
  return `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="${theme.window.titleBar}"/>
  <rect y="${h - s}" width="${w}" height="${s}" fill="${theme.window.titleBarBorder}"/>
  ${lights}
  <text x="${w / 2}" y="${h / 2 + fontSize * 0.35}" text-anchor="middle"
    font-family="Inter, -apple-system, BlinkMacSystemFont, 'Noto Sans', sans-serif" font-size="${fontSize}" font-weight="500"
    fill="${theme.window.titleText}">${label}</text>
</svg>`;
}

/**
 * Crisp macOS-style vector pointer with soft drop shadow and click-down press scale.
 */
function cursorSvg(theme: Theme, scale: number, pressed: boolean): { buffer: Buffer; hotX: number; hotY: number } {
  const s = scale * (pressed ? 0.87 : 1);
  const w = Math.ceil(30 * s);
  const h = Math.ceil(36 * s);
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 30 36">
  <defs>
    <filter id="sh" x="-40%" y="-30%" width="200%" height="200%">
      <feDropShadow dx="0" dy="2.2" stdDeviation="2.1" flood-color="rgba(0,0,0,0.34)"/>
    </filter>
  </defs>
  <g filter="url(#sh)">
    <path d="M5.5 3.2 L5.5 23.8 L10.6 19.1 L14.1 26.8 L17.3 25.3 L13.8 17.7 L20.4 17.7 Z"
      fill="${theme.cursor.fill}" stroke="${theme.cursor.stroke}" stroke-width="1.9"
      stroke-linejoin="round" stroke-linecap="round"/>
  </g>
</svg>`;
  return { buffer: svgBuffer(svg), hotX: Math.round(5.5 * s), hotY: Math.round(3.2 * s) };
}

/**
 * Dual-ring click ripple: crisp inner accent ring + expanding soft outer halo.
 */
function rippleSvg(theme: Theme, scale: number, progress: number): { buffer: Buffer; radius: number } {
  const outerR = Math.round((10 + 30 * progress) * scale);
  const innerR = Math.round((5 + 16 * progress) * scale);
  const size = Math.max(8, Math.ceil((outerR + 8 * scale) * 2));
  const c = size / 2;
  const outerOpacity = clamp((1 - progress) * 0.65, 0, 1);
  const innerOpacity = clamp((1 - progress * 1.15) * 0.95, 0, 1);
  const fillOpacity = clamp((1 - progress) * 0.16, 0, 1);
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <circle cx="${c}" cy="${c}" r="${outerR}" fill="${theme.cursor.ripple}" fill-opacity="${fillOpacity.toFixed(3)}"
    stroke="${theme.cursor.ripple}" stroke-width="${(2 * scale).toFixed(2)}" stroke-opacity="${outerOpacity.toFixed(3)}"/>
  <circle cx="${c}" cy="${c}" r="${innerR}" fill="none"
    stroke="${theme.cursor.ripple}" stroke-width="${(2.4 * scale).toFixed(2)}" stroke-opacity="${innerOpacity.toFixed(3)}"/>
</svg>`;
  return { buffer: svgBuffer(svg), radius: Math.round(size / 2) };
}

function captionSvg(layout: Layout, theme: Theme, caption: CaptionState): { buffer: Buffer; width: number; height: number } {
  const s = layout.scale;
  const fontSize = 14.5 * s;
  const padX = 20 * s;
  const textWidth = measureLabel(caption.text, fontSize);
  const width = Math.min(Math.round(layout.windowWidth * s * 0.9), Math.round(textWidth + padX * 2));
  const height = Math.round(36 * s);
  const radius = Math.round(height / 2);
  const opacity = clamp(caption.opacity, 0, 1).toFixed(3);
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <g opacity="${opacity}">
    <rect x="${s * 0.5}" y="${s * 0.5}" width="${width - s}" height="${height - s}" rx="${radius}" ry="${radius}"
      fill="${theme.caption.bg}" stroke="${theme.caption.border}" stroke-width="${s}"/>
    <text x="${width / 2}" y="${height / 2 + fontSize * 0.35}" text-anchor="middle"
      font-family="Inter, -apple-system, BlinkMacSystemFont, 'Noto Sans', sans-serif" font-size="${fontSize}" font-weight="500"
      fill="${theme.caption.text}">${escapeXml(caption.text)}</text>
  </g>
</svg>`;
  return { buffer: svgBuffer(svg), width, height };
}

/**
 * Frosted-glass macOS keycap HUD pill displayed in lower-right corner when shortcuts/keys fire.
 */
function keystrokeHudSvg(
  layout: Layout,
  theme: Theme,
  keystroke: KeystrokeState,
): { buffer: Buffer; width: number; height: number } {
  const s = layout.scale;
  const labels = keystroke.keys.map(formatKeyLabel).filter(Boolean);
  const fontSize = 14 * s;
  const keyH = Math.round(30 * s);
  const keyGap = Math.round(6 * s);
  const padX = Math.round(10 * s);
  const padY = Math.round(8 * s);

  const keyWidths = labels.map((label) => {
    const textW = measureLabel(label, fontSize);
    return Math.max(Math.round(30 * s), Math.round(textW + 16 * s));
  });

  const totalKeysW = keyWidths.reduce((sum, w) => sum + w, 0) + Math.max(0, labels.length - 1) * keyGap;
  const width = totalKeysW + padX * 2;
  const height = keyH + padY * 2;
  const outerR = Math.round(12 * s);
  const keyR = Math.round(7 * s);
  const opacity = clamp(keystroke.opacity, 0, 1).toFixed(3);

  let cursorX = padX;
  const caps = labels
    .map((label, idx) => {
      const kw = keyWidths[idx] ?? Math.round(30 * s);
      const x = cursorX;
      cursorX += kw + keyGap;
      return `<g>
      <rect x="${x}" y="${padY}" width="${kw}" height="${keyH}" rx="${keyR}" ry="${keyR}"
        fill="${theme.hud.keyBg}" stroke="${theme.hud.keyBorder}" stroke-width="${s}"/>
      <line x1="${x + 4 * s}" y1="${padY + s}" x2="${x + kw - 4 * s}" y2="${padY + s}"
        stroke="rgba(255,255,255,0.22)" stroke-width="${s}"/>
      <text x="${x + kw / 2}" y="${padY + keyH / 2 + fontSize * 0.36}" text-anchor="middle"
        font-family="Inter, -apple-system, BlinkMacSystemFont, 'Noto Sans', sans-serif" font-size="${fontSize}" font-weight="600"
        fill="${theme.hud.text}">${escapeXml(label)}</text>
    </g>`;
    })
    .join("");

  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <g opacity="${opacity}">
    <rect x="${s * 0.5}" y="${s * 0.5}" width="${width - s}" height="${height - s}" rx="${outerR}" ry="${outerR}"
      fill="${theme.hud.bg}" stroke="${theme.hud.border}" stroke-width="${s}"/>
    ${caps}
  </g>
</svg>`;
  return { buffer: svgBuffer(svg), width, height };
}

function roundedMask(width: number, height: number, radius: number): Buffer {
  return svgBuffer(
    `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${radius}" ry="${radius}" fill="#ffffff"/></svg>`,
  );
}

/**
 * Sleek iPhone-style titanium bezel + Dynamic Island + home indicator for frame: mobile.
 */
function mobileBezelSvg(layout: Layout): string {
  const s = layout.scale;
  const w = layout.windowWidth * s;
  const h = layout.windowHeight * s;
  const b = layout.bezel * s;
  const outerR = layout.radius * s;
  const innerR = Math.max(12 * s, outerR - b * 0.85);
  const islandW = Math.round(108 * s);
  const islandH = Math.round(28 * s);
  const islandX = Math.round((w - islandW) / 2);
  const islandY = Math.round(b + 11 * s);
  const homeW = Math.round(128 * s);
  const homeH = Math.round(4.5 * s);
  const homeX = Math.round((w - homeW) / 2);
  const homeY = Math.round(h - b - 12 * s);

  return `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="ti" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4e525c"/>
      <stop offset="0.35" stop-color="#26282e"/>
      <stop offset="0.7" stop-color="#3c4048"/>
      <stop offset="1" stop-color="#1d1f24"/>
    </linearGradient>
    <mask id="screenCut">
      <rect width="${w}" height="${h}" rx="${outerR}" ry="${outerR}" fill="#ffffff"/>
      <rect x="${b}" y="${b}" width="${w - b * 2}" height="${h - b * 2}" rx="${innerR}" ry="${innerR}" fill="#000000"/>
    </mask>
  </defs>
  <!-- Bezel housing -->
  <rect width="${w}" height="${h}" rx="${outerR}" ry="${outerR}" fill="#111216" mask="url(#screenCut)"/>
  <!-- Metallic outer titanium rim -->
  <rect x="${1.5 * s}" y="${1.5 * s}" width="${w - 3 * s}" height="${h - 3 * s}" rx="${outerR - 1.5 * s}" ry="${outerR - 1.5 * s}"
    fill="none" stroke="url(#ti)" stroke-width="${3 * s}"/>
  <!-- Inner glass rim -->
  <rect x="${b}" y="${b}" width="${w - b * 2}" height="${h - b * 2}" rx="${innerR}" ry="${innerR}"
    fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="${s}"/>
  <!-- Dynamic Island -->
  <rect x="${islandX}" y="${islandY}" width="${islandW}" height="${islandH}" rx="${islandH / 2}" ry="${islandH / 2}" fill="#090a0d"/>
  <circle cx="${islandX + islandW - 18 * s}" cy="${islandY + islandH / 2}" r="${5 * s}" fill="#161b26"/>
  <circle cx="${islandX + islandW - 18 * s}" cy="${islandY + islandH / 2}" r="${2.2 * s}" fill="#27344d"/>
  <!-- Home indicator -->
  <rect x="${homeX}" y="${homeY}" width="${homeW}" height="${homeH}" rx="${homeH / 2}" ry="${homeH / 2}" fill="rgba(120,124,135,0.45)"/>
</svg>`;
}

function mobileSideButtonsSvg(layout: Layout): { buffer: Buffer; left: number; top: number } {
  const s = layout.scale;
  const w = layout.canvasWidth * s;
  const h = layout.canvasHeight * s;
  const winX = layout.windowX * s;
  const winY = layout.windowY * s;
  const winW = layout.windowWidth * s;
  const btnW = Math.round(3 * s);

  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <!-- Left action & volume buttons -->
  <rect x="${winX - btnW}" y="${winY + 128 * s}" width="${btnW}" height="${28 * s}" rx="${1.5 * s}" fill="#3a3d45"/>
  <rect x="${winX - btnW}" y="${winY + 178 * s}" width="${btnW}" height="${54 * s}" rx="${1.5 * s}" fill="#3a3d45"/>
  <rect x="${winX - btnW}" y="${winY + 244 * s}" width="${btnW}" height="${54 * s}" rx="${1.5 * s}" fill="#3a3d45"/>
  <!-- Right power button -->
  <rect x="${winX + winW}" y="${winY + 196 * s}" width="${btnW}" height="${82 * s}" rx="${1.5 * s}" fill="#3a3d45"/>
</svg>`;
  return { buffer: svgBuffer(svg), left: 0, top: 0 };
}

async function applyCamera(content: Buffer, layout: Layout, camera: CameraState): Promise<Buffer> {
  const targetW = Math.round(layout.contentWidth * layout.scale);
  const targetH = Math.round(layout.contentHeight * layout.scale);
  const meta = await sharp(content).metadata();
  const srcW = meta.width ?? targetW;
  const srcH = meta.height ?? targetH;
  const zoom = clamp(camera.scale, 1, 2.2);

  if (zoom <= 1.001 && srcW === targetW && srcH === targetH) {
    return content;
  }

  const cropW = Math.max(2, Math.round(srcW / zoom));
  const cropH = Math.max(2, Math.round(srcH / zoom));
  const rx = (camera.cx / layout.contentWidth) * srcW;
  const ry = (camera.cy / layout.contentHeight) * srcH;
  const left = Math.round(clamp(rx - cropW / 2, 0, Math.max(0, srcW - cropW)));
  const top = Math.round(clamp(ry - cropH / 2, 0, Math.max(0, srcH - cropH)));

  return sharp(content)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(targetW, targetH, { kernel: "lanczos3" })
    .png()
    .toBuffer();
}


/**
 * Screen Studio-style focus spotlight: subtle dark vignette outside the zoomed target region,
 * with a soft luminous highlight around the active element when focusRect is provided.
 */
function spotlightOverlaySvg(layout: Layout, camera: CameraState): Buffer | null {
  const intensity = clamp(camera.spotlight ?? 0, 0, 0.75);
  if (intensity <= 0.01 || camera.scale <= 1.02) return null;

  const s = layout.scale;
  const w = Math.round(layout.contentWidth * s);
  const h = Math.round(layout.contentHeight * s);

  if (camera.focusRect && camera.focusRect.width > 4 && camera.focusRect.height > 4) {
    const pad = 16;
    const tl = mapContentPoint(camera.focusRect.x - pad, camera.focusRect.y - pad, camera, layout);
    const br = mapContentPoint(
      camera.focusRect.x + camera.focusRect.width + pad,
      camera.focusRect.y + camera.focusRect.height + pad,
      camera,
      layout,
    );
    const rx = clamp((tl.x - layout.contentX) * s, 4 * s, w - 24 * s);
    const ry = clamp((tl.y - layout.contentY) * s, 4 * s, h - 24 * s);
    const rw = clamp((br.x - tl.x) * s, 28 * s, w - rx);
    const rh = clamp((br.y - tl.y) * s, 24 * s, h - ry);
    const corner = Math.round(14 * s);
    const blur = Math.max(2, Math.round(8 * s));

    const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <filter id="spotBlur" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="${blur}"/>
    </filter>
    <mask id="spotMask">
      <rect width="${w}" height="${h}" fill="#ffffff"/>
      <rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="${corner}" ry="${corner}" fill="#000000" filter="url(#spotBlur)"/>
    </mask>
  </defs>
  <rect width="${w}" height="${h}" fill="rgba(7, 10, 18, ${intensity.toFixed(3)})" mask="url(#spotMask)"/>
</svg>`;
    return svgBuffer(svg);
  }

  const center = mapContentPoint(camera.cx, camera.cy, camera, layout);
  const cxPct = clamp(((center.x - layout.contentX) / layout.contentWidth) * 100, 10, 90);
  const cyPct = clamp(((center.y - layout.contentY) / layout.contentHeight) * 100, 10, 90);
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="spotRad" cx="${cxPct.toFixed(1)}%" cy="${cyPct.toFixed(1)}%" r="58%">
      <stop offset="0" stop-color="rgba(7, 10, 18, 0)"/>
      <stop offset="0.52" stop-color="rgba(7, 10, 18, 0)"/>
      <stop offset="1" stop-color="rgba(7, 10, 18, ${intensity.toFixed(3)})"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#spotRad)"/>
</svg>`;
  return svgBuffer(svg);
}

export async function composeFrame(input: ComposeInput): Promise<Buffer> {
  const { layout, theme } = input;
  const s = layout.scale;
  const mobile = Boolean(input.mobile || layout.mobile);
  const canvasW = layout.canvasWidth * s;
  const canvasH = layout.canvasHeight * s;
  const winW = layout.windowWidth * s;
  const winH = layout.windowHeight * s;
  const winX = layout.windowX * s;
  const winY = layout.windowY * s;
  const radius = layout.radius * s;
  const bezel = layout.bezel * s;

  const background = await sharp(svgBuffer(backgroundSvg(layout, theme))).png().toBuffer();
  const noise = await noiseOverlay(canvasW, canvasH, theme.background.noise);

  const zoomed = await applyCamera(input.content, layout, input.camera);

  const windowLayers: sharp.OverlayOptions[] = [];
  if (!mobile && input.chrome && layout.titleBarHeight > 0) {
    windowLayers.push({
      input: svgBuffer(titleBarSvg(layout, theme, input.title)),
      top: 0,
      left: 0,
    });
  }
  windowLayers.push({
    input: zoomed,
    top: bezel + layout.titleBarHeight * s,
    left: bezel,
  });

  const spotlight = spotlightOverlaySvg(layout, input.camera);
  if (spotlight) {
    windowLayers.push({
      input: spotlight,
      top: bezel + layout.titleBarHeight * s,
      left: bezel,
    });
  }

  if (input.ripple && input.ripple.progress >= 0 && input.ripple.progress <= 1) {
    const pt = mapContentPoint(input.ripple.x, input.ripple.y, input.camera, layout);
    const rx = Math.round((pt.x - layout.windowX) * s);
    const ry = Math.round((pt.y - layout.windowY) * s);
    const rip = rippleSvg(theme, s, input.ripple.progress);
    windowLayers.push({
      input: rip.buffer,
      left: rx - rip.radius,
      top: ry - rip.radius,
    });
  }

  if (input.cursor.visible) {
    const pt = mapContentPoint(input.cursor.x, input.cursor.y, input.camera, layout);
    const cx = Math.round((pt.x - layout.windowX) * s);
    const cy = Math.round((pt.y - layout.windowY) * s);
    const cur = cursorSvg(theme, s, input.cursor.pressed);
    windowLayers.push({
      input: cur.buffer,
      left: cx - cur.hotX,
      top: cy - cur.hotY,
    });
  }

  if (mobile) {
    windowLayers.push({
      input: svgBuffer(mobileBezelSvg(layout)),
      top: 0,
      left: 0,
    });
  }

  const rawWindow = await sharp({
    create: {
      width: winW,
      height: winH,
      channels: 4,
      background: mobile ? "#111216" : theme.window.contentBg,
    },
  })
    .composite(windowLayers)
    .png()
    .toBuffer();

  const rounded = await sharp(rawWindow)
    .composite([{ input: roundedMask(winW, winH, radius), blend: "dest-in" }])
    .png()
    .toBuffer();

  let bordered = rounded;
  if (!mobile) {
    const borderSvg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${winW}" height="${winH}">
  <rect x="${s * 0.5}" y="${s * 0.5}" width="${winW - s}" height="${winH - s}" rx="${radius}" ry="${radius}"
    fill="none" stroke="${theme.window.border}" stroke-width="${s}"/>
  <line x1="${radius}" y1="${s * 1.25}" x2="${winW - radius}" y2="${s * 1.25}"
    stroke="${theme.window.highlight}" stroke-width="${s * 0.9}" stroke-opacity="0.65"/>
</svg>`;
    bordered = await sharp(rounded)
      .composite([{ input: svgBuffer(borderSvg), top: 0, left: 0 }])
      .png()
      .toBuffer();
  }

  // Two-layer ambient studio shadow: wide soft penumbra + grounded contact shadow
  const penumbraRect = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}">
  <rect x="${winX}" y="${winY + Math.round(16 * s)}" width="${winW}" height="${winH}" rx="${radius}" ry="${radius}"
    fill="${theme.window.shadow}"/>
</svg>`;
  const contactRect = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}">
  <rect x="${winX + Math.round(4 * s)}" y="${winY + Math.round(5 * s)}" width="${winW - Math.round(8 * s)}" height="${winH - Math.round(2 * s)}" rx="${radius}" ry="${radius}"
    fill="${theme.window.contactShadow}"/>
</svg>`;

  const [penumbra, contact] = await Promise.all([
    sharp(svgBuffer(penumbraRect))
      .blur(Math.max(0.5, theme.window.shadowBlur * 0.5 * s))
      .png()
      .toBuffer(),
    sharp(svgBuffer(contactRect))
      .blur(Math.max(0.5, 8 * s))
      .png()
      .toBuffer(),
  ]);

  const layers: sharp.OverlayOptions[] = [
    { input: noise, blend: "overlay" },
    { input: penumbra, top: 0, left: 0 },
    { input: contact, top: 0, left: 0 },
  ];

  if (mobile) {
    const sideBtns = mobileSideButtonsSvg(layout);
    layers.push({ input: sideBtns.buffer, left: sideBtns.left, top: sideBtns.top });
  }

  layers.push({ input: bordered, top: winY, left: winX });

  // Frosted-glass Keystroke HUD in lower-right corner of the window
  if (input.keystroke && input.keystroke.keys.length > 0 && input.keystroke.opacity > 0.02) {
    const hud = keystrokeHudSvg(layout, theme, input.keystroke);
    const inset = Math.round((mobile ? bezel + 18 * s : 18 * s));
    const left = Math.round(winX + winW - hud.width - inset);
    const top = Math.round(winY + winH - hud.height - inset - (mobile ? 10 * s : 0));
    layers.push({ input: hud.buffer, left, top });
  }

  if (input.caption && input.caption.text && input.caption.opacity > 0.02) {
    const pill = captionSvg(layout, theme, input.caption);
    const left = Math.round(winX + (winW - pill.width) / 2);
    const top =
      input.caption.position === "top"
        ? Math.round(Math.max(8 * s, winY - pill.height - 12 * s))
        : Math.round(winY + winH + 14 * s);
    layers.push({ input: pill.buffer, left, top });
  }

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
