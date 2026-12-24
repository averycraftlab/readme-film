export type ThemeName = "midnight" | "aurora" | "paper" | "obsidian" | "mineral" | "slate";
export type ThemeOption = ThemeName | "auto";
export type SingleFormat = "gif" | "mp4" | "webm";
export type OutputFormat = SingleFormat | "both" | string;
export type CaptionPosition = "top" | "bottom";
export type StoryboardKind = "browser" | "terminal";
export type PresetName = "hero-15s" | "cli-quick" | "mobile-showcase";
export type FrameKind = "window" | "mobile" | "none";

export interface Viewport {
  width: number;
  height: number;
}

export interface ServeConfig {
  command: string;
  url?: string;
  readySelector?: string;
  timeoutMs?: number;
}

export interface CaptureConfig {
  clean?: boolean;
  hide?: string[];
  waitFor?: string;
}

export interface DryRunPlan {
  kind: StoryboardKind;
  target: string;
  serveCommand?: string;
  serveTimeoutMs?: number;
  waitFor?: string;
  clean: boolean;
  hide: string[];
  theme: ThemeName;
  dualTheme: boolean;
  frame: FrameKind;
  viewport: Viewport;
  canvas: Viewport;
  fps: number;
  fast: boolean;
  autoZoom: boolean;
  spotlight: boolean;
  formats: SingleFormat[];
  maxMb: number;
  stepsCount: number;
  estimatedDurationSec: number;
  estimatedFrames: number;
  outputs: string[];
  injectFile?: string;
  injectId?: string;
}

export interface CameraConfig {
  autoZoom?: boolean;
  zoomScale?: number;
  spotlight?: boolean;
  spotlightOpacity?: number;
  holdSeconds?: number;
}

export interface CameraState {
  scale: number;
  cx: number;
  cy: number;
  spotlight?: number;
  focusRect?: Rect;
}

export interface CursorState {
  x: number;
  y: number;
  visible: boolean;
  pressed: boolean;
}

export interface RippleState {
  x: number;
  y: number;
  progress: number;
}

export interface CaptionState {
  text: string;
  position: CaptionPosition;
  opacity: number;
}

export interface KeystrokeState {
  keys: string[];
  opacity: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StepZoomOption {
  scale?: number;
  duration?: number;
  hold?: number;
  spotlight?: boolean;
}

export type Step =
  | { kind: "goto"; url: string }
  | { kind: "wait"; ms: number }
  | { kind: "click"; selector: string; zoom?: boolean | number | StepZoomOption }
  | { kind: "type"; selector: string; text: string; delay: number; clear: boolean; zoom?: boolean | number | StepZoomOption }
  | { kind: "hover"; selector: string }
  | { kind: "scroll"; y: number; selector?: string }
  | { kind: "zoom"; selector?: string; x?: number; y?: number; scale: number; duration: number; spotlight?: boolean; hold?: number; return?: boolean }
  | { kind: "hotkey"; keys: string[]; hold?: number }
  | { kind: "press"; key: string; hold?: number }
  | { kind: "caption"; text: string; position: CaptionPosition; duration?: number }
  | { kind: "pause"; seconds: number }
  | { kind: "run"; command: string }
  | { kind: "hideCaption" };

export interface Storyboard {
  name?: string;
  type: StoryboardKind;
  theme: ThemeName;
  width: number;
  fps: number;
  chrome: boolean;
  frame?: FrameKind;
  keystrokeHud?: boolean;
  maxMb?: number;
  camera?: CameraConfig;
  serve?: ServeConfig;
  capture?: CaptureConfig;
  dualTheme?: boolean;
  formats?: SingleFormat[];
  url?: string;
  viewport?: Viewport;
  preset?: PresetName;
  caption?: string;
  title?: string;
  steps: Step[];
  sourcePath?: string;
}

export interface RecordOptions {
  target?: string;
  command?: string;
  script?: string;
  theme?: ThemeOption;
  fps?: number;
  width?: number;
  format?: OutputFormat;
  formats?: SingleFormat[];
  outDir?: string;
  basename?: string;
  chrome?: boolean;
  frame?: FrameKind;
  keystrokeHud?: boolean;
  maxMb?: number;
  autoZoom?: boolean;
  zoomScale?: number;
  spotlight?: boolean;
  dualTheme?: boolean;
  embed?: boolean;
  githubOutput?: string;
  serve?: string;
  serveTimeout?: number;
  waitFor?: string;
  clean?: boolean;
  hide?: string[];
  fast?: boolean;
  dryRun?: boolean;
  inject?: string;
  injectId?: string;
  from?: string;
  colorScheme?: "light" | "dark";
  caption?: string;
  preset?: PresetName;
  auto?: boolean;
  saveStoryboard?: boolean;
  force?: boolean;
  cwd?: string;
  quiet?: boolean;
}

export interface SingleRecordArtifacts {
  gif?: string;
  mp4?: string;
  webm?: string;
  poster: string;
  gifBytes?: number;
  frames: number;
  durationMs: number;
}

export interface RecordResult {
  gif?: string;
  mp4?: string;
  webm?: string;
  poster: string;
  storyboardPath?: string;
  gifBytes?: number;
  markdown: string;
  embedMarkdown: string;
  dualTheme?: boolean;
  light?: SingleRecordArtifacts;
  dark?: SingleRecordArtifacts;
  frames: number;
  durationMs: number;
  outDir: string;
}

export interface Theme {
  name: ThemeName;
  background: {
    stops: Array<{ offset: number; color: string }>;
    glow: string;
    glow2: string;
    noise: number;
  };
  window: {
    radius: number;
    border: string;
    highlight: string;
    shadow: string;
    contactShadow: string;
    shadowBlur: number;
    titleBar: string;
    titleBarBorder: string;
    titleText: string;
    traffic: [string, string, string];
    contentBg: string;
  };
  caption: {
    bg: string;
    text: string;
    border: string;
  };
  hud: {
    bg: string;
    keyBg: string;
    keyBorder: string;
    text: string;
    border: string;
  };
  cursor: {
    fill: string;
    stroke: string;
    ripple: string;
  };
  terminal: {
    bg: string;
    fg: string;
    prompt: string;
    muted: string;
    titleBar: string;
  };
  chromeStyle: "light" | "dark";
}

export interface Layout {
  canvasWidth: number;
  canvasHeight: number;
  scale: number;
  padding: number;
  windowX: number;
  windowY: number;
  windowWidth: number;
  windowHeight: number;
  titleBarHeight: number;
  contentX: number;
  contentY: number;
  contentWidth: number;
  contentHeight: number;
  radius: number;
  bezel: number;
  mobile: boolean;
}
