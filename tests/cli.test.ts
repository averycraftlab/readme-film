import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgv } from "../src/cli.js";

const bin = path.resolve("bin/readme-film.js");

describe("CLI flags", () => {
  it("parses record flags", () => {
    const parsed = parseArgv([
      "record",
      "./index.html",
      "--theme",
      "paper",
      "--fps",
      "12",
      "--width",
      "960",
      "--format",
      "gif",
      "--out",
      "docs/assets",
      "--script",
      "readme-film.yaml",
      "--caption",
      "Hello",
      "--no-chrome",
    ]);
    expect(parsed.command).toBe("record");
    expect(parsed.target).toBe("./index.html");
    expect(parsed.options).toMatchObject({
      theme: "paper",
      fps: 12,
      width: 960,
      format: "gif",
      outDir: "docs/assets",
      script: "readme-film.yaml",
      caption: "Hello",
      chrome: false,
    });
  });

  it("treats --cmd as terminal mode", () => {
    const parsed = parseArgv(["--cmd", "npm test", "--theme", "obsidian"]);
    expect(parsed.command).toBe("terminal");
    expect(parsed.options.command).toBe("npm test");
  });

  it("rejects unknown themes", () => {
    expect(() => parseArgv(["--theme", "neon"])).toThrow(/Unknown theme/);
  });

  it("prints help and version", () => {
    const help = spawnSync("node", [bin, "--help"], { encoding: "utf8" });
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("15-second studio README demo");
    const version = spawnSync("node", [bin, "--version"], { encoding: "utf8" });
    expect(version.status).toBe(0);
    expect(version.stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
