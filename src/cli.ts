import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatDoctorReport, runDoctor } from "./doctor.js";
import { initFromUrl, initStoryboard } from "./init.js";
import { buildDryRunPlan, formatDryRunPlan, record } from "./record.js";
import { findStoryboardFile } from "./storyboard/parse.js";
import { isPresetName } from "./storyboard/presets.js";
import { isThemeName } from "./themes.js";
import type { PresetName, RecordOptions, ThemeOption } from "./types.js";
import { FilmError, normalizeFrameKind, parseFormats } from "./util.js";

interface Parsed {
  command: "record" | "auto" | "terminal" | "init" | "doctor" | "help" | "version";
  target?: string;
  options: RecordOptions & { force?: boolean };
}

const HELP = `readme-film — Turn any app or CLI into a 15-second studio README demo (CLI + GitHub Action).

Usage
  readme-film <url-or-html>           Zero-config magic: auto-storyboard + record + save YAML
  readme-film auto <url-or-html>      Explicit zero-config mode
  readme-film                         Record using ./readme-film.yaml
  readme-film record <url-or-html>    Capture a browser walkthrough
  readme-film terminal --cmd "<cmd>"  Capture a studio terminal session
  readme-film doctor                  Check Node.js, Playwright Chromium, and ffmpeg
  readme-film init                    Scaffold readme-film.yaml
  readme-film init --from <url>       Inspect live page & generate tailored readme-film.yaml

Flags
  --theme <auto|mineral|slate|obsidian|paper|midnight|aurora>
  --frame <macos|browser|window|mobile|minimal|none>
  --auto-zoom / --no-auto-zoom        Smooth Screen Studio camera zoom on clicks & typing
  --zoom-scale <n>                    Auto-zoom scale factor (1.05 - 2.2, default 1.36)
  --spotlight / --no-spotlight        Subtle focus vignette around zoomed target
  --dual-theme                        Record light & dark passes + GitHub <picture> embed
  --format <gif,mp4,webm|both>        Comma-separated output formats (default gif,mp4)
  --embed                             Print ready-to-paste GitHub README Markdown snippet
  --serve "<cmd>"                     Start dev server before recording & clean up after
  --serve-timeout <ms>                Dev server readiness timeout (default 30000)
  --wait-for "<selector>"             Wait for CSS selector to be visible before frame 0
  --clean / --no-clean                Auto-dismiss cookie banners, hide chat widgets & wait fonts
  --hide "<sel1,sel2>"                Hide matching elements via injected CSS
  --inject <file>                     Idempotently update <!-- readme-film:start/end --> in README
  --inject-id <name>                  Named marker id (<!-- readme-film:start:<name> -->)
  --fast                              Rapid draft mode (1x scale, half FPS, fast GIF pass)
  --dry-run                           Print resolved execution plan without recording
  --max-mb <n>                        Smart GitHub GIF size budget in MB (default 5)
  --fps <n>                           Capture frame rate (default 16)
  --width <px>                        Canvas width (default 1120)
  --out <dir-or-file>                 Output directory or file path (default .)
  --basename <name>                   File stem (default demo)
  --script <file>                     Storyboard YAML or JSON
  --preset <hero-15s|cli-quick|mobile-showcase>
  --caption "<text>"                  Opening caption pill
  --no-chrome                         Hide window chrome
  --no-hud                            Disable keystroke HUD pill
  --cmd "<command>"                   Terminal command
  --github-output <file>              Write GitHub Action outputs to $GITHUB_OUTPUT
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
      if (value !== "auto" && !isThemeName(value)) throw new FilmError(`Unknown theme "${value}"`);
      options.theme = value as ThemeOption;
      i += 1;
    } else if (arg === "--frame") {
      const value = takeValue(args, i, arg);
      options.frame = normalizeFrameKind(value);
      i += 1;
    } else if (arg === "--max-mb") {
      const value = Number(takeValue(args, i, arg));
      if (!Number.isFinite(value) || value <= 0) throw new FilmError("--max-mb must be a positive number");
      options.maxMb = value;
      i += 1;
    } else if (arg === "--auto-zoom") {
      options.autoZoom = true;
    } else if (arg === "--no-auto-zoom") {
      options.autoZoom = false;
    } else if (arg === "--zoom-scale") {
      const value = Number(takeValue(args, i, arg));
      if (!Number.isFinite(value) || value < 1.05 || value > 2.2) {
        throw new FilmError("--zoom-scale must be a number between 1.05 and 2.2");
      }
      options.zoomScale = value;
      i += 1;
    } else if (arg === "--spotlight") {
      options.spotlight = true;
    } else if (arg === "--no-spotlight") {
      options.spotlight = false;
    } else if (arg === "--dual-theme") {
      options.dualTheme = true;
    } else if (arg === "--embed") {
      options.embed = true;
    } else if (arg === "--serve") {
      options.serve = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--serve-timeout") {
      const value = Number(takeValue(args, i, arg));
      if (!Number.isFinite(value) || value < 1000) throw new FilmError("--serve-timeout must be >= 1000 ms");
      options.serveTimeout = value;
      i += 1;
    } else if (arg === "--wait-for") {
      options.waitFor = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--clean") {
      options.clean = true;
    } else if (arg === "--no-clean") {
      options.clean = false;
    } else if (arg === "--hide") {
      const value = takeValue(args, i, arg);
      const list = value.split(",").map((s) => s.trim()).filter(Boolean);
      options.hide = [...(options.hide ?? []), ...list];
      i += 1;
    } else if (arg === "--inject") {
      options.inject = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--inject-id") {
      options.injectId = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--from") {
      options.from = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--fast") {
      options.fast = true;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--github-output") {
      options.githubOutput = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--fps") {
      options.fps = Number(takeValue(args, i, arg));
      i += 1;
    } else if (arg === "--width") {
      options.width = Number(takeValue(args, i, arg));
      i += 1;
    } else if (arg === "--format") {
      const value = takeValue(args, i, arg);
      options.formats = parseFormats(value);
      options.format = value;
      i += 1;
    } else if (arg === "--out") {
      const value = takeValue(args, i, arg);
      if (/\.(gif|mp4|webm)$/i.test(value)) {
        options.outDir = path.dirname(value) || ".";
        if (!options.basename) {
          options.basename = path.basename(value, path.extname(value));
        }
      } else {
        options.outDir = value;
      }
      i += 1;
    } else if (arg === "--basename") {
      options.basename = takeValue(args, i, arg);
      i += 1;
    } else if (arg === "--script" || arg === "--config") {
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
      const fromUrl = parsed.options.from ?? parsed.target;
      if (fromUrl) {
        const res = await initFromUrl({
          url: fromUrl,
          cwd,
          force: Boolean(parsed.options.force),
          serve: parsed.options.serve,
          serveTimeout: parsed.options.serveTimeout,
          waitFor: parsed.options.waitFor,
          clean: parsed.options.clean,
          hide: parsed.options.hide,
          quiet: parsed.options.quiet,
        });
        process.stdout.write(
          `Created ${path.relative(cwd, res.filePath) || "readme-film.yaml"} (${res.stepsCount} steps discovered from ${fromUrl})\n`,
        );
        return 0;
      }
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

    if (options.dryRun) {
      const plan = await buildDryRunPlan(options);
      process.stdout.write(`${formatDryRunPlan(plan)}\n`);
      return 0;
    }

    const result = await record(options);
    if (options.embed) {
      process.stdout.write(`${result.embedMarkdown}\n`);
      return 0;
    }
    if (!options.quiet) {
      const artifacts = result.dualTheme
        ? [
            result.light?.gif,
            result.dark?.gif,
            result.light?.mp4,
            result.dark?.mp4,
            result.light?.webm,
            result.dark?.webm,
            result.light?.poster,
            result.dark?.poster,
            result.storyboardPath,
          ]
        : [result.gif, result.mp4, result.webm, result.poster, result.storyboardPath];

      const files = artifacts
        .filter((f): f is string => Boolean(f))
        .map((f) => path.relative(cwd, f) || path.basename(f));
      const sizeStr = result.gifBytes ? ` · GIF ${(result.gifBytes / (1024 * 1024)).toFixed(2)} MB` : "";
      process.stdout.write(
        `\nDone (${result.frames} frames, ${(result.durationMs / 1000).toFixed(1)}s${sizeStr}):\n${files.map((f) => `  - ${f}`).join("\n")}\n\nREADME snippet:\n${result.embedMarkdown}\n`,
      );
    }
    return 0;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`readme-film: ${message}\n`);
    return 1;
  }
}
