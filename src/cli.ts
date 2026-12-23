import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatDoctorReport, runDoctor } from "./doctor.js";
import { initStoryboard } from "./init.js";
import { record } from "./record.js";
import { findStoryboardFile } from "./storyboard/parse.js";
import { isPresetName } from "./storyboard/presets.js";
import { isThemeName } from "./themes.js";
import type { FrameKind, OutputFormat, PresetName, RecordOptions, ThemeName } from "./types.js";
import { FilmError } from "./util.js";

interface Parsed {
  command: "record" | "auto" | "terminal" | "init" | "doctor" | "help" | "version";
  target?: string;
  options: RecordOptions & { force?: boolean };
}

const HELP = `readme-film — Turn any app or CLI into a 15-second studio README demo in one command.

Usage
  readme-film <url-or-html>           Zero-config magic: auto-storyboard + record + save YAML
  readme-film auto <url-or-html>      Explicit zero-config mode
  readme-film                         Record using ./readme-film.yaml
  readme-film record <url-or-html>    Capture a browser walkthrough
  readme-film terminal --cmd "<cmd>"  Capture a studio terminal session
  readme-film doctor                  Check Node.js, Playwright Chromium, and ffmpeg
  readme-film init                    Scaffold readme-film.yaml

Flags
  --theme <mineral|slate|obsidian|paper|midnight|aurora>
  --frame <window|mobile|none>        Window bezel (mobile = iPhone 390x844 frame)
  --max-mb <n>                        Smart GitHub GIF size budget in MB (default 5)
  --fps <n>                           Capture frame rate (default 16)
  --width <px>                        Canvas width (default 1120)
  --format <gif|mp4|both>             Default both
  --out <dir>                         Output directory (default .)
  --basename <name>                   File stem (default demo)
  --script <file>                     Storyboard YAML or JSON
  --preset <hero-15s|cli-quick|mobile-showcase>
  --caption "<text>"                  Opening caption pill
  --no-chrome                         Hide window chrome
  --no-hud                            Disable keystroke HUD pill
  --cmd "<command>"                   Terminal command
  --force                             Overwrite storyboard on init/auto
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

  if (
    args[0] === "record" ||
    args[0] === "auto" ||
    args[0] === "terminal" ||
    args[0] === "init" ||
    args[0] === "doctor" ||
    args[0] === "help"
  ) {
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
    } else if (arg === "--frame") {
      const value = takeValue(args, i, arg);
      if (value !== "window" && value !== "mobile" && value !== "none") {
        throw new FilmError(`Unknown frame "${value}". Use window, mobile, or none.`);
      }
      options.frame = value as FrameKind;
      i += 1;
    } else if (arg === "--max-mb") {
      const value = Number(takeValue(args, i, arg));
      if (!Number.isFinite(value) || value <= 0) throw new FilmError("--max-mb must be a positive number");
      options.maxMb = value;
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
    } else if (arg === "--cmd") {
      options.command = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--no-chrome") {
      options.chrome = false;
    } else if (arg === "--no-hud") {
      options.keystrokeHud = false;
    } else if (arg === "--force") {
      options.force = true;
    } else if (arg === "--quiet" || arg === "-q") {
      options.quiet = true;
    } else if (!arg.startsWith("-") && !target) {
      target = arg;
    } else {
      throw new FilmError(`Unknown argument: ${arg}`);
    }
  }

  if (!command) {
    if (options.command) command = "terminal";
    else if (target && !options.script) command = "auto";
    else command = "record";
  }

  if (command === "auto") {
    options.auto = true;
  }

  return { command, target, options };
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
    if (parsed.command === "doctor") {
      const report = runDoctor();
      process.stdout.write(`${formatDoctorReport(report)}\n`);
      return report.ok ? 0 : 1;
    }

    const cwd = process.cwd();
    if (parsed.command === "init") {
      const file = await initStoryboard(cwd, Boolean(parsed.options.force));
      process.stdout.write(`Created ${path.relative(cwd, file) || "readme-film.yaml"}\n`);
      return 0;
    }

    const options: RecordOptions = { ...parsed.options, cwd };
    if (parsed.target) options.target = parsed.target;

    if (parsed.command !== "auto" && !options.script && !options.command) {
      const found = findStoryboardFile(cwd);
      if (found) {
        options.script = found;
      } else if (!options.target) {
        const localIndex = path.join(cwd, "index.html");
        if (existsSync(localIndex)) {
          options.target = localIndex;
          options.auto = true;
        } else {
          throw new FilmError(
            "No readme-film.yaml found. Pass a URL or HTML file (readme-film https://your-app.com), --cmd, or run readme-film init.",
          );
        }
      }
    }

    const result = await record(options);
    if (!options.quiet) {
      const files = [result.gif, result.mp4, result.poster, result.storyboardPath]
        .filter((f): f is string => Boolean(f))
        .map((f) => path.relative(cwd, f) || path.basename(f));
      const sizeStr = result.gifBytes ? ` · GIF ${(result.gifBytes / (1024 * 1024)).toFixed(2)} MB` : "";
      process.stdout.write(
        `\nDone (${result.frames} frames, ${(result.durationMs / 1000).toFixed(1)}s${sizeStr}):\n${files.map((f) => `  - ${f}`).join("\n")}\n\nREADME snippet:\n  ${result.markdown}\n`,
      );
    }
    return 0;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`readme-film: ${message}\n`);
    return 1;
  }
}
