export { record } from "./record.js";
export { parseArgv, main } from "./cli.js";
export { initStoryboard, starterYaml } from "./init.js";
export { runDoctor, formatDoctorReport } from "./doctor.js";
export { autoStoryboard, discoverPage, serializeStoryboardYaml } from "./auto.js";
export { loadStoryboard, parseStoryboardObject, parseStoryboardText } from "./storyboard/parse.js";
export { composeFrame } from "./render/compositor.js";
export { computeLayout } from "./render/layout.js";
export { encodeGifWithinBudget, encodeGifFfmpeg, encodeMp4, hasFfmpeg, writePoster } from "./encode/export.js";
export { getTheme, THEME_NAMES } from "./themes.js";
export { ansiToHtml, stripAnsi } from "./capture/ansi.js";
export { springEase, quadBezier, formatKeyLabel } from "./util.js";
export type {
  FrameKind,
  KeystrokeState,
  RecordOptions,
  RecordResult,
  Storyboard,
  ThemeName,
} from "./types.js";
