import { describe, expect, it } from "vitest";
import { parseStoryboardText } from "../src/storyboard/parse.js";
import { applyPreset } from "../src/storyboard/presets.js";

describe("storyboard parsing", () => {
  it("parses shorthand YAML steps", () => {
    const board = parseStoryboardText(`
name: hero
theme: aurora
url: ./index.html
steps:
  - caption: Hello
  - click: "#go"
  - type:
      selector: "#q"
      text: Ship it
  - zoom:
      selector: "#card"
      scale: 1.3
  - pause: 1.2
`);
    expect(board.theme).toBe("aurora");
    expect(board.steps.map((step) => step.kind)).toEqual(["caption", "click", "type", "zoom", "pause"]);
    const typed = board.steps[2];
    expect(typed).toMatchObject({ kind: "type", selector: "#q", text: "Ship it" });
  });

  it("parses JSON storyboards and terminal runs", () => {
    const board = parseStoryboardText(
      JSON.stringify({
        type: "terminal",
        theme: "obsidian",
        steps: [{ run: "npm test" }, { pause: 1 }],
      }),
      "storyboard.json",
    );
    expect(board.type).toBe("terminal");
    expect(board.steps[0]).toEqual({ kind: "run", command: "npm test" });
  });

  it("treats small wait values as seconds", () => {
    const board = parseStoryboardText("steps:\n  - wait: 1.5\n");
    expect(board.steps[0]).toEqual({ kind: "wait", ms: 1500 });
  });

  it("rejects unknown themes and actions", () => {
    expect(() => parseStoryboardText("theme: neon\nsteps: []\n")).toThrow(/Unknown theme/);
    expect(() => parseStoryboardText("steps:\n  - dance: true\n")).toThrow(/known action/);
  });

  it("applies built-in presets", () => {
    const board = parseStoryboardText("preset: mobile-showcase\nsteps: []\n");
    expect(board.viewport).toEqual({ width: 390, height: 844 });
    expect(board.frame).toBe("mobile");
    expect(board.theme).toBe("paper");
    const cli = applyPreset(
      {
        type: "browser",
        theme: "midnight",
        width: 1120,
        fps: 16,
        chrome: true,
        steps: [],
      },
      "cli-quick",
    );
    expect(cli.type).toBe("terminal");
  });
});
