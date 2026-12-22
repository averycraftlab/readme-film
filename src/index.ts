export { record } from "./record.js";
export { parseArgv, main } from "./cli.js";
export { initStoryboard, starterYaml } from "./init.js";
export { loadStoryboard, parseStoryboardObject, parseStoryboardText } from "./storyboard/parse.js";
export { composeFrame } from "./render/compositor.js";
export { computeLayout } from "./render/layout.js";
export { getTheme, THEME_NAMES } from "./themes.js";
export { ansiToHtml, stripAnsi } from "./capture/ansi.js";
export type { RecordOptions, RecordResult, Storyboard, ThemeName } from "./types.js";
