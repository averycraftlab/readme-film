import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { autoStoryboard, discoverPage } from "./auto.js";
import { openPage } from "./capture/browser.js";
import { startDevServer } from "./capture/devserver.js";
import { applyPageHygiene } from "./capture/hygiene.js";
import { serveTarget } from "./capture/server.js";
import { FilmError, isHttpUrl, log, resolveFrom } from "./util.js";

interface PackageJson {
  name?: string;
  bin?: string | Record<string, string>;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

async function readPackage(cwd: string): Promise<PackageJson | undefined> {
  const file = path.join(cwd, "package.json");
  if (!existsSync(file)) return undefined;
  return JSON.parse(await readFile(file, "utf8")) as PackageJson;
}

function detectKind(cwd: string, pkg: PackageJson | undefined): "terminal" | "browser" {
  if (pkg?.bin) return "terminal";
  if (existsSync(path.join(cwd, "index.html"))) return "browser";
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies };
  if (deps.vite || deps.next || deps.react || deps.vue || deps.svelte) return "browser";
  if (pkg?.scripts?.start || pkg?.scripts?.dev) return "browser";
  return pkg ? "terminal" : "browser";
}

export function starterYaml(kind: "terminal" | "browser", pkg: PackageJson | undefined, cwd: string): string {
  const name = pkg?.name ?? path.basename(cwd);
  if (kind === "terminal") {
    const cmd =
      typeof pkg?.bin === "string"
        ? `npx ${name} --help`
        : pkg?.bin
          ? `npx ${name} --help`
          : pkg?.scripts?.start
            ? "npm start"
            : "node --version";
    return `# readme-film storyboard — edit selectors and commands, then run: npx -y github:averycraftlab/readme-film
name: ${name}-cli
type: terminal
preset: cli-quick
theme: obsidian
title: ${name}
steps:
  - caption: ${name} in one command
  - run: ${cmd}
  - pause: 1.2
  - caption: Studio-framed, GitHub-ready
  - pause: 1.0
`;
  }

  const url = existsSync(path.join(cwd, "index.html"))
    ? "./index.html"
    : pkg?.scripts?.dev
      ? "http://127.0.0.1:5173"
      : "http://127.0.0.1:3000";

  return `# readme-film storyboard — edit selectors, then run: npx -y github:averycraftlab/readme-film
name: ${name}-hero
type: browser
preset: hero-15s
theme: mineral
url: ${url}
title: ${name}
camera:
  autoZoom: true
  zoomScale: 1.36
  spotlight: true
capture:
  clean: true
steps:
  - caption: Meet ${name}
  - pause: 0.9
  - hover: "button, [role='button'], a"
  - click: "button, [role='button'], a"
  - pause: 0.8
  - caption: Recorded with readme-film
  - pause: 1.1
`;
}

export async function initStoryboard(cwd: string, force = false): Promise<string> {
  const dest = path.join(cwd, "readme-film.yaml");
  if (existsSync(dest) && !force) {
    throw new FilmError("readme-film.yaml already exists. Pass --force to overwrite.");
  }
  const pkg = await readPackage(cwd);
  const kind = detectKind(cwd, pkg);
  const yaml = starterYaml(kind, pkg, cwd);
  await writeFile(dest, yaml, "utf8");
  return dest;
}

export interface InitFromOptions {
  url: string;
  cwd: string;
  force?: boolean;
  serve?: string;
  serveTimeout?: number;
  waitFor?: string;
  clean?: boolean;
  hide?: string[];
  quiet?: boolean;
}

export async function initFromUrl(
  options: InitFromOptions,
): Promise<{ filePath: string; stepsCount: number; title: string }> {
  const dest = path.join(options.cwd, "readme-film.yaml");
  if (existsSync(dest) && !options.force) {
    throw new FilmError("readme-film.yaml already exists. Pass --force to overwrite.");
  }

  let stopDev: (() => Promise<void>) | undefined;
  let stopStatic: (() => Promise<void>) | undefined;

  try {
    let targetUrl = options.url;
    if (options.serve) {
      if (!isHttpUrl(targetUrl)) {
        throw new FilmError("--serve requires an http(s) URL for --from (e.g. http://127.0.0.1:3000)");
      }
      const handle = await startDevServer({
        command: options.serve,
        url: targetUrl,
        cwd: options.cwd,
        timeoutMs: options.serveTimeout,
        quiet: options.quiet,
      });
      stopDev = handle.stop;
    } else if (!isHttpUrl(targetUrl) && !targetUrl.startsWith("file://")) {
      const resolved = resolveFrom(options.cwd, targetUrl);
      if (!existsSync(resolved)) {
        throw new FilmError(`Target file does not exist: ${resolved}`);
      }
      const server = await serveTarget(resolved, options.cwd);
      targetUrl = server.url;
      stopStatic = server.close;
    }

    const session = await openPage({ width: 1000, height: 660, scale: 1 });
    try {
      log(`Inspecting ${options.url}...`, Boolean(options.quiet));
      await session.page.goto(targetUrl, { waitUntil: "networkidle" }).catch(async () => {
        await session.page.goto(targetUrl, { waitUntil: "domcontentloaded" });
      });
      await applyPageHygiene(session.page, {
        clean: options.clean ?? true,
        hide: options.hide,
        waitFor: options.waitFor,
      });

      const discovered = await discoverPage(session.page);
      const steps = autoStoryboard(discovered);
      const title = discovered.title || discovered.heading || path.basename(options.cwd);
      const slug =
        title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 32) || "app-demo";

      const doc: Record<string, unknown> = {
        name: slug,
        type: "browser",
        theme: "mineral",
        frame: "macos",
        url: options.url,
        title,
        width: 1120,
        fps: 16,
        maxMb: 3.5,
        camera: {
          autoZoom: true,
          zoomScale: 1.36,
          spotlight: true,
        },
        capture: {
          clean: options.clean ?? true,
          ...(options.waitFor ? { waitFor: options.waitFor } : {}),
          ...(options.hide && options.hide.length > 0 ? { hide: options.hide } : {}),
        },
      };

      if (options.serve) {
        doc.serve = {
          command: options.serve,
          url: options.url,
          ...(options.waitFor ? { readySelector: options.waitFor } : {}),
          timeoutMs: options.serveTimeout ?? 30_000,
        };
      }

      doc.steps = steps.map((step) => {
        if (step.kind === "caption") return { caption: step.text };
        if (step.kind === "pause") return { pause: step.seconds };
        if (step.kind === "click") return { click: step.selector };
        if (step.kind === "hover") return { hover: step.selector };
        if (step.kind === "hotkey") return { hotkey: step.keys.join("+") };
        if (step.kind === "press") return { press: step.key };
        if (step.kind === "scroll") return { scroll: step.selector ? { y: step.y, selector: step.selector } : step.y };
        if (step.kind === "wait") return { wait: step.ms };
        if (step.kind === "goto") return { goto: step.url };
        if (step.kind === "run") return { run: step.command };
        if (step.kind === "hideCaption") return { hideCaption: true };
        if (step.kind === "type") return { type: { selector: step.selector, text: step.text, delay: step.delay } };
        if (step.kind === "zoom") {
          return {
            zoom: {
              ...(step.selector ? { selector: step.selector } : {}),
              scale: step.scale,
              duration: step.duration,
            },
          };
        }
        return step;
      });

      const header = [
        "# Generated by readme-film init --from",
        `# Source: ${options.url}`,
        "# Run: npx -y github:averycraftlab/readme-film",
        "# Fast draft: npx -y github:averycraftlab/readme-film --fast",
        "",
      ].join("\n");

      await writeFile(dest, header + YAML.stringify(doc, { indent: 2 }), "utf8");
      return { filePath: dest, stepsCount: steps.length, title };
    } finally {
      await session.close();
    }
  } finally {
    if (stopStatic) await stopStatic();
    if (stopDev) await stopDev();
  }
}
