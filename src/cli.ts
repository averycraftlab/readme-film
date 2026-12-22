import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initStoryboard } from "./init.js";
import { record } from "./record.js";
import { findStoryboardFile } from "./storyboard/parse.js";
import { isPresetName } from "./storyboard/presets.js";
import { isThemeName } from "./themes.js";
import type { OutputFormat, PresetName, RecordOptions, ThemeName } from "./types.js";
import { FilmError } from "./util.js";

interface Parsed {
  command: "record" | "terminal" | "init" | "help" | "version";
  target?: string;
  options: RecordOptions & { force?: boolean };
}

const HELP = `readme-film — Turn any app or CLI into a 15-second studio README demo in one command.

Usage
  readme-film                         Record using ./readme-film.yaml or auto-demo
  readme-film record <url-or-html>    Capture a browser walkthrough
  readme-film terminal --cmd "<cmd>"  Capture a studio terminal session
  readme-film init                    Scaffold readme-film.yaml

Flags
  --theme <midnight|aurora|paper|obsidian>
  --fps <n>                           Capture frame rate (default 16)
  --width <px>                        Canvas width (default 1120)
  --format <gif|mp4|both>             Default both
  --out <dir>                         Output directory (default .)
  --basename <name>                   File stem (default demo)
  --script <file>                     Storyboard YAML or JSON
  --preset <hero-15s|cli-quick|mobile-showcase>
  --caption "<text>"                  Opening caption pill
  --no-chrome                         Hide macOS window chrome
  --cmd "<command>"                   Terminal command
  --force                             Overwrite storyboard on init
  --quiet                             Less logging
  -h, --help                          Show help
  -v, --version                       Show version
`;

function readVersion(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const pkgPath = path.resolve(here, "../package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version: string };
  return pkg.version;
}

function takeValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("-")) {
    throw new FilmError(`${flag} needs a value`);
  }
  return value;
}

export function parseArgv(argv: string[]): Parsed {
  const args = [...argv];
  const options: Parsed["options"] = {};
  let command: Parsed["command"] | undefined;
  let target: string | undefined;

  if (args[0] === "record" || args[0] === "terminal" || args[0] === "init" || args[0] === "help") {
    command = args.shift() as Parsed["command"];
  }

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? "";
    if (arg === "-h" || arg === "--help") return { command: "help", options };
    if (arg === "-v" || arg === "--version") return { command: "version", options };
    if (arg === "--theme") {
      const value = takeValue(args, i, arg);
      if (!isThemeName(value)) throw new FilmError(`Unknown theme "${value}"`);
      options.theme = value as ThemeName;
      i += 1;
    } else if (arg === "--fps") {
      options.fps = Number(takeValue(args, i, arg));
      i += 1;
    } else if (arg === "--width") {
      options.width = Number(takeValue(args, i, arg));
      i += 1;
    } else if (arg === "--format") {
      const value = takeValue(args, i, arg);
      if (value !== "gif" && value !== "mp4" && value !== "both") {
        throw new FilmError(`Unknown format "${value}"`);
      }
      options.format = value as OutputFormat;
      i += 1;
    } else if (arg === "--out") {
      options.outDir = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--basename") {
      options.basename = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--script") {
      options.script = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--preset") {
      const value = takeValue(args, i, arg);
      if (!isPresetName(value)) throw new FilmError(`Unknown preset "${value}"`);
      options.preset = value as PresetName;
      i += 1;
    } else if (arg === "--caption") {
      options.caption = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--cmd" || arg === "--command") {
      options.command = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--no-chrome") {
      options.chrome = false;
    } else if (arg === "--force") {
      options.force = true;
    } else if (arg === "--quiet") {
      options.quiet = true;
    } else if (arg.startsWith("-")) {
      throw new FilmError(`Unknown flag ${arg}`);
    } else if (!target) {
      target = arg;
    } else {
      throw new FilmError(`Unexpected argument ${arg}`);
    }
  }

  if (!command) {
    if (options.command) command = "terminal";
    else command = "record";
  }
  return { command, target, options };
}

function defaultTarget(cwd: string): string | undefined {
  if (existsSync(path.join(cwd, "index.html"))) return "./index.html";
  if (existsSync(path.join(cwd, "examples/web/index.html"))) return "./examples/web/index.html";
  return undefined;
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  try {
    const parsed = parseArgv(argv);
    if (parsed.command === "help") {
      process.stdout.write(HELP);
      return 0;
    }
    if (parsed.command === "version") {
      process.stdout.write(`${readVersion()}\n`);
      return 0;
    }
    const cwd = process.cwd();
    if (parsed.command === "init") {
      const dest = await initStoryboard(cwd, Boolean(parsed.options.force));
      process.stdout.write(`Wrote ${path.relative(cwd, dest) || dest}\n`);
      return 0;
    }

    const script = parsed.options.script ?? findStoryboardFile(cwd);
    const options: RecordOptions = { ...parsed.options, cwd, script };

    if (parsed.command === "terminal") {
      if (!options.command && !script) {
        throw new FilmError('Terminal mode needs --cmd "<command>" or a storyboard with run steps');
      }
      await record({ ...options, command: options.command });
      return 0;
    }

    const target = parsed.target ?? options.target ?? defaultTarget(cwd);
    if (!script && !target) {
      process.stdout.write(HELP);
      return 1;
    }
    await record({ ...options, target, script });
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`readme-film: ${message}\n`);
    return 1;
  }
}

const entry = process.argv[1] ? path.resolve(process.argv[1]) : "";
const self = fileURLToPath(import.meta.url);
if (entry === self || entry.endsWith(`${path.sep}cli.js`) || entry.endsWith(`${path.sep}cli.ts`)) {
  main().then((code) => {
    process.exitCode = code;
  });
}
