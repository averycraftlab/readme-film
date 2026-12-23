import type { FrameKind, Layout, StoryboardKind, Viewport } from "../types.js";

export interface LayoutInput {
  width: number;
  chrome: boolean;
  frame?: FrameKind;
  kind: StoryboardKind;
  mobile?: boolean;
  viewport?: Viewport;
  scale?: number;
}

export function computeLayout(input: LayoutInput): Layout {
  const scale = input.scale ?? 2;
  const even = (value: number) => (value % 2 === 0 ? value : value + 1);
  const mobile = Boolean(input.mobile || input.frame === "mobile");
  const showChrome = input.frame === "none" ? false : input.chrome;

  let contentWidth: number;
  let contentHeight: number;
  let bezel = 0;
  let titleBarHeight = 0;
  let padding: number;
  let canvasWidth = even(input.width);

  if (mobile) {
    contentWidth = input.viewport?.width ?? 390;
    contentHeight = input.viewport?.height ?? 844;
    bezel = 14;
    titleBarHeight = 0;
    const minCanvas = contentWidth + bezel * 2 + 120;
    canvasWidth = even(Math.max(input.width, minCanvas));
    padding = Math.round(Math.max(44, (canvasWidth - (contentWidth + bezel * 2)) / 2));
  } else {
    padding = Math.round(canvasWidth * 0.055);
    const windowWidth = canvasWidth - padding * 2;
    titleBarHeight = showChrome ? 40 : 0;
    if (input.viewport) {
      contentWidth = input.viewport.width;
      contentHeight = input.viewport.height;
    } else if (input.kind === "terminal") {
      contentWidth = windowWidth;
      contentHeight = Math.round(windowWidth * 0.56);
    } else {
      contentWidth = windowWidth;
      contentHeight = Math.round(windowWidth * 0.66);
    }
  }

  const windowWidth = contentWidth + bezel * 2;
  const windowHeight = titleBarHeight + contentHeight + bezel * 2;
  const captionGutter = 50;
  const verticalPad = mobile ? 44 : padding;
  const canvasHeight = even(windowHeight + verticalPad * 2 + captionGutter);
  const windowX = Math.round((canvasWidth - windowWidth) / 2);
  const windowY = verticalPad + 4;

  return {
    canvasWidth,
    canvasHeight,
    scale,
    padding: verticalPad,
    windowX,
    windowY,
    windowWidth,
    windowHeight,
    titleBarHeight,
    contentX: windowX + bezel,
    contentY: windowY + bezel + titleBarHeight,
    contentWidth,
    contentHeight,
    radius: mobile ? 48 : 14,
    bezel,
    mobile,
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
