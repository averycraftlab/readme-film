import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { FilmError } from "./util.js";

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
    return `# readme-film storyboard — edit selectors and commands, then run: npx readme-film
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

  return `# readme-film storyboard — edit selectors, then run: npx readme-film
name: ${name}-hero
type: browser
preset: hero-15s
theme: aurora
url: ${url}
title: ${name}
steps:
  - caption: Meet ${name}
  - pause: 1.0
  - hover: "button, [role='button'], a"
  - click: "button, [role='button'], a"
  - zoom:
      selector: "main, #app, body"
      scale: 1.18
      duration: 0.7
  - pause: 0.8
  - zoom:
      scale: 1
      duration: 0.55
  - caption: Recorded with readme-film
  - pause: 1.2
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
