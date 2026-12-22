import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initStoryboard } from "../src/init.js";

describe("init", () => {
  it("scaffolds a browser storyboard when index.html exists", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "readme-film-init-"));
    await writeFile(path.join(dir, "index.html"), "<html><title>Hi</title></html>");
    await writeFile(path.join(dir, "package.json"), JSON.stringify({ name: "lumen" }));
    const dest = await initStoryboard(dir);
    const yaml = await readFile(dest, "utf8");
    expect(yaml).toContain("type: browser");
    expect(yaml).toContain("url: ./index.html");
    expect(yaml).toContain("lumen");
  });

  it("scaffolds a terminal storyboard for CLI packages", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "readme-film-init-cli-"));
    await writeFile(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "lumen", bin: { lumen: "./cli.js" } }),
    );
    const dest = await initStoryboard(dir);
    const yaml = await readFile(dest, "utf8");
    expect(yaml).toContain("type: terminal");
    expect(yaml).toContain("cli-quick");
  });
});
