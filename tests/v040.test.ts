import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import YAML from "yaml";
import { describe, expect, it } from "vitest";
import {
  applyPageHygiene,
  buildDryRunPlan,
  formatDryRunPlan,
  initFromUrl,
  injectReadmeEmbed,
  parseArgv,
  parseStoryboardText,
  record,
} from "../src/index.js";
import { openPage } from "../src/capture/browser.js";

describe("v0.4.0 — Dev Server Orchestration, Page Hygiene, Smart Init, Fast/Dry-Run & README Auto-Inject", () => {
  it("parses all v0.4.0 CLI flags and YAML serve/capture blocks", () => {
    const parsed = parseArgv([
      "http://127.0.0.1:4173",
      "--serve",
      "npm run dev",
      "--serve-timeout",
      "15000",
      "--wait-for",
      "#app-ready",
      "--clean",
      "--hide",
      ".dev-toolbar,#debug-badge",
      "--inject",
      "README.md",
      "--inject-id",
      "hero",
      "--fast",
      "--dry-run",
    ]);

    expect(parsed.target).toBe("http://127.0.0.1:4173");
    expect(parsed.options.serve).toBe("npm run dev");
    expect(parsed.options.serveTimeout).toBe(15000);
    expect(parsed.options.waitFor).toBe("#app-ready");
    expect(parsed.options.clean).toBe(true);
    expect(parsed.options.hide).toEqual([".dev-toolbar", "#debug-badge"]);
    expect(parsed.options.inject).toBe("README.md");
    expect(parsed.options.injectId).toBe("hero");
    expect(parsed.options.fast).toBe(true);
    expect(parsed.options.dryRun).toBe(true);

    const board = parseStoryboardText(`
name: serve-yaml-test
serve:
  command: "npm run dev"
  url: "http://127.0.0.1:3000"
  readySelector: "#app"
  timeoutMs: 25000
capture:
  clean: true
  hide: [".debug-bar", "#chat"]
  waitFor: "#hero"
steps:
  - pause: 0.5
`);
    expect(board.serve).toEqual({
      command: "npm run dev",
      url: "http://127.0.0.1:3000",
      readySelector: "#app",
      timeoutMs: 25000,
    });
    expect(board.url).toBe("http://127.0.0.1:3000");
    expect(board.capture).toEqual({
      clean: true,
      hide: [".debug-bar", "#chat"],
      waitFor: "#hero",
    });
  });

  it("validates v0.4.0 inputs in action.yml", async () => {
    const raw = await readFile(path.resolve(process.cwd(), "action.yml"), "utf8");
    const doc = YAML.parse(raw) as { inputs: Record<string, { default?: string }> };
    for (const key of ["serve", "serve-timeout", "wait-for", "clean", "hide", "inject-readme", "inject-id"]) {
      expect(doc.inputs[key], `missing action.yml input ${key}`).toBeDefined();
    }
    expect(doc.inputs["serve-timeout"]?.default).toBe("30000");
    expect(doc.inputs.clean?.default).toBe("true");
  });

  it("builds a structured dry-run plan without launching Playwright or ffmpeg", async () => {
    const plan = await buildDryRunPlan({
      target: "http://127.0.0.1:5173",
      serve: "npm run dev",
      waitFor: "#app",
      clean: true,
      hide: [".devtools"],
      dualTheme: true,
      fast: true,
      formats: ["gif", "webm"],
      outDir: "docs/assets",
      basename: "hero",
      inject: "README.md",
      injectId: "main",
      cwd: process.cwd(),
    });

    expect(plan.serveCommand).toBe("npm run dev");
    expect(plan.waitFor).toBe("#app");
    expect(plan.clean).toBe(true);
    expect(plan.hide).toEqual([".devtools"]);
    expect(plan.fast).toBe(true);
    expect(plan.fps).toBe(8);
    expect(plan.outputs).toContain("docs/assets/hero-light.gif");
    expect(plan.outputs).toContain("docs/assets/hero-dark.webm");

    const text = formatDryRunPlan(plan);
    expect(text).toContain("readme-film dry-run plan");
    expect(text).toContain("[FAST DRAFT]");
    expect(text).toContain("README sync: README.md (id: main)");
  });

  it("idempotently injects default, named, and dual-theme embeds into README without corrupting missing markers", async () => {
    const tmp = path.join(os.tmpdir(), `rf-inject-${Date.now()}`);
    await mkdir(tmp, { recursive: true });
    const readmePath = path.join(tmp, "README.md");

    try {
      const initial = [
        "# My Repo",
        "",
        "<!-- readme-film:start -->",
        "![old](./old.gif)",
        "<!-- readme-film:end -->",
        "",
        "## Mobile",
        "<!-- readme-film:start:mobile -->",
        "<!-- readme-film:end:mobile -->",
        "",
        "Footer stays intact.",
      ].join("\n");
      await writeFile(readmePath, initial, "utf8");

      const pictureEmbed = [
        "<picture>",
        '  <source media="(prefers-color-scheme: dark)" srcset="./docs/demo-dark.gif" />',
        '  <source media="(prefers-color-scheme: light)" srcset="./docs/demo-light.gif" />',
        '  <img alt="Demo" src="./docs/demo-light.gif" />',
        "</picture>",
      ].join("\n");

      const r1 = await injectReadmeEmbed({ filePath: readmePath, embed: pictureEmbed });
      expect(r1.updated).toBe(true);

      // Idempotent second run
      const r2 = await injectReadmeEmbed({ filePath: readmePath, embed: pictureEmbed });
      expect(r2.updated).toBe(false);

      // Named marker update leaves default marker untouched
      const r3 = await injectReadmeEmbed({
        filePath: readmePath,
        embed: "![Mobile](./docs/mobile.gif)",
        id: "mobile",
      });
      expect(r3.updated).toBe(true);

      const finalText = await readFile(readmePath, "utf8");
      expect(finalText).toContain('srcset="./docs/demo-dark.gif"');
      expect(finalText).toContain("![Mobile](./docs/mobile.gif)");
      expect(finalText).toContain("Footer stays intact.");
      expect(finalText).not.toContain("./old.gif");

      // Missing markers must throw helpful error and leave file untouched
      const noMarkersPath = path.join(tmp, "NO_MARKERS.md");
      await writeFile(noMarkersPath, "# Untouched README\n", "utf8");
      await expect(
        injectReadmeEmbed({ filePath: noMarkersPath, embed: "![x](./x.gif)" }),
      ).rejects.toThrow("<!-- readme-film:start -->");
      expect(await readFile(noMarkersPath, "utf8")).toBe("# Untouched README\n");
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });

  it("applies --clean (dismisses cookie banner + hides chat widgets) and --hide selectors", async () => {
    const session = await openPage({ width: 800, height: 600, scale: 1 });
    try {
      await session.page.setContent(`<!doctype html><html><body>
        <main id="main-app"><h1>Clean App</h1></main>
        <div id="cookie-consent"><button onclick="this.parentElement.remove()">Accept All</button></div>
        <div class="intercom-lightweight-app">Chat Widget</div>
        <div id="debug-toolbar">DevTools</div>
      </body></html>`);

      const res = await applyPageHygiene(session.page, {
        clean: true,
        hide: ["#debug-toolbar"],
        waitFor: "#main-app",
      });

      expect(res.dismissedConsent).toBe(true);
      expect(res.hiddenSelectors).toEqual(["#debug-toolbar"]);

      const states = await session.page.evaluate(() => ({
        cookieExists: Boolean(document.querySelector("#cookie-consent")),
        intercomDisplay: getComputedStyle(document.querySelector(".intercom-lightweight-app")!).display,
        debugDisplay: getComputedStyle(document.querySelector("#debug-toolbar")!).display,
      }));
      expect(states.cookieExists).toBe(false);
      expect(states.intercomDisplay).toBe("none");
      expect(states.debugDisplay).toBe("none");
    } finally {
      await session.close();
    }
  }, 30_000);

  it("discovers a live local page with init --from and writes a valid runnable readme-film.yaml", async () => {
    const tmp = path.join(os.tmpdir(), `rf-init-from-${Date.now()}`);
    await mkdir(tmp, { recursive: true });
    try {
      const sampleHtml = path.resolve(process.cwd(), "examples/web/index.html");
      const out = await initFromUrl({
        url: sampleHtml,
        cwd: tmp,
        clean: true,
        quiet: true,
      });
      expect(out.stepsCount).toBeGreaterThanOrEqual(3);
      const raw = await readFile(out.filePath, "utf8");
      expect(raw).toContain("# Generated by readme-film init --from");
      const parsed = parseStoryboardText(raw);
      expect(parsed.type).toBe("browser");
      expect(parsed.steps.length).toBeGreaterThanOrEqual(3);
      expect(parsed.camera?.autoZoom).toBe(true);
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }, 30_000);

  it("orchestrates --serve dev server, waits for readiness, records in --fast mode, injects README, and cleanly stops the server", async () => {
    const tmp = path.join(os.tmpdir(), `rf-serve-e2e-${Date.now()}`);
    await mkdir(tmp, { recursive: true });
    const port = 34000 + Math.floor(Math.random() * 10000);
    const serverScript = path.join(tmp, "server.mjs");
    const readmePath = path.join(tmp, "README.md");

    await writeFile(
      serverScript,
      `import http from "node:http";
const html = \`<!doctype html><html><head><title>Serve E2E</title></head><body>
  <div id="ready"><h1>Live Dev Server</h1><button id="act" onclick="this.textContent='Done'">Go</button></div>
  <div id="noise-bar">Hide Me</div>
</body></html>\`;
const srv = http.createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
});
srv.listen(${port}, "127.0.0.1");
`,
      "utf8",
    );

    await writeFile(
      readmePath,
      "# Demo\n\n<!-- readme-film:start -->\n<!-- readme-film:end -->\n",
      "utf8",
    );

    const yamlPath = path.join(tmp, "film.yaml");
    await writeFile(
      yamlPath,
      `name: serve-e2e
url: http://127.0.0.1:${port}
width: 640
fps: 16
steps:
  - click: "#act"
  - pause: 0.2
`,
      "utf8",
    );

    try {
      const res = await record({
        script: yamlPath,
        serve: `node ${serverScript}`,
        serveTimeout: 15_000,
        waitFor: "#ready",
        clean: true,
        hide: ["#noise-bar"],
        fast: true,
        formats: ["gif"],
        outDir: path.join(tmp, "assets"),
        basename: "live",
        inject: readmePath,
        cwd: tmp,
        quiet: true,
      });

      expect(res.gif).toBeDefined();
      expect((await stat(res.gif!)).size).toBeGreaterThan(500);

      const readmeUpdated = await readFile(readmePath, "utf8");
      expect(readmeUpdated).toContain("./assets/live.gif");

      // Verify dev server was cleanly terminated (no orphan server left listening)
      let stillListening = false;
      try {
        const probe = await fetch(`http://127.0.0.1:${port}`);
        stillListening = probe.ok;
      } catch {
        stillListening = false;
      }
      expect(stillListening).toBe(false);
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }, 60_000);
});
