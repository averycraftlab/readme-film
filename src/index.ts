export { record, scorePosterFrame, buildDryRunPlan, formatDryRunPlan } from "./record.js";
export { parseArgv, main } from "./cli.js";
export { initStoryboard, initFromUrl, starterYaml } from "./init.js";
export { runDoctor, formatDoctorReport } from "./doctor.js";
export { autoStoryboard, discoverPage, serializeStoryboardYaml } from "./auto.js";
export { startDevServer } from "./capture/devserver.js";
export { applyPageHygiene } from "./capture/hygiene.js";
export { injectReadmeEmbed, formatInjectMarkers } from "./inject.js";
export { loadStoryboard, parseStoryboardObject, parseStoryboardText } from "./storyboard/parse.js";
export { composeFrame } from "./render/compositor.js";
export { computeLayout } from "./render/layout.js";
export {
  encodeGifWithinBudget,
  encodeGifFfmpeg,
  encodeMp4,
  encodeWebm,
  hasFfmpeg,
  writePoster,
} from "./encode/export.js";
export { getTheme, THEME_NAMES } from "./themes.js";
export { ansiToHtml, stripAnsi } from "./capture/ansi.js";
export {
  springEase,
  quadBezier,
  formatKeyLabel,
  normalizeFrameKind,
  parseFormats,
  buildEmbedMarkdown,
} from "./util.js";
export type {
  CameraConfig,
  CameraState,
  CaptureConfig,
  DryRunPlan,
  FrameKind,
  KeystrokeState,
  RecordOptions,
  RecordResult,
  ServeConfig,
  SingleFormat,
  SingleRecordArtifacts,
  Storyboard,
  ThemeName,
  ThemeOption,
} from "./types.js";
