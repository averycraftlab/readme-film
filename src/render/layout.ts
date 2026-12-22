import type { Layout, StoryboardKind, Viewport } from "../types.js";

export interface LayoutInput {
  width: number;
  chrome: boolean;
  kind: StoryboardKind;
  mobile?: boolean;
  viewport?: Viewport;
  scale?: number;
}

export function computeLayout(input: LayoutInput): Layout {
  const scale = input.scale ?? 2;
  const evenWidth = (value: number) => (value % 2 === 0 ? value : value + 1);
  const canvasWidth = evenWidth(input.width);
  const mobile = Boolean(input.mobile);
  const padding = mobile ? Math.round(canvasWidth * 0.12) : Math.round(canvasWidth * 0.055);
  const windowWidth = canvasWidth - padding * 2;
  const titleBarHeight = input.chrome ? (mobile ? 28 : 42) : 0;

  let contentWidth: number;
  let contentHeight: number;
  if (input.viewport) {
    contentWidth = input.viewport.width;
    contentHeight = input.viewport.height;
  } else if (mobile) {
    contentWidth = 390;
    contentHeight = 780;
  } else if (input.kind === "terminal") {
    contentWidth = windowWidth;
    contentHeight = Math.round(windowWidth * 0.56);
  } else {
    contentWidth = windowWidth;
    contentHeight = Math.round(windowWidth * 0.7);
  }

  const fittedWindowWidth = input.viewport || mobile ? contentWidth : windowWidth;
  const windowHeight = titleBarHeight + contentHeight;
  const captionGutter = 46;
  const even = (value: number) => (value % 2 === 0 ? value : value + 1);
  const canvasHeight = even(windowHeight + padding * 2 + captionGutter);
  const windowX = Math.round((canvasWidth - fittedWindowWidth) / 2);
  const windowY = padding + 8;

  return {
    canvasWidth,
    canvasHeight,
    scale,
    padding,
    windowX,
    windowY,
    windowWidth: fittedWindowWidth,
    windowHeight,
    titleBarHeight,
    contentX: windowX,
    contentY: windowY + titleBarHeight,
    contentWidth,
    contentHeight,
    radius: mobile ? 36 : 14,
  };
}

export function mapContentPoint(
  x: number,
  y: number,
  camera: { scale: number; cx: number; cy: number },
  layout: Layout,
): { x: number; y: number } {
  const scale = Math.max(1, camera.scale);
  const cropW = layout.contentWidth / scale;
  const cropH = layout.contentHeight / scale;
  let left = camera.cx - cropW / 2;
  let top = camera.cy - cropH / 2;
  left = Math.min(Math.max(0, left), Math.max(0, layout.contentWidth - cropW));
  top = Math.min(Math.max(0, top), Math.max(0, layout.contentHeight - cropH));
  return {
    x: layout.contentX + (x - left) * scale,
    y: layout.contentY + (y - top) * scale,
  };
}
