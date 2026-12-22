#!/usr/bin/env node

const command = process.argv[2] ?? "status";

const paint = (code, text) => `\u001b[${code}m${text}\u001b[0m`;

if (command === "status") {
  process.stdout.write(
    [
      `${paint("1;36", "lumen")}  ${paint("90", "studio pipeline")}`,
      `${paint("32", "●")} capture     ${paint("90", "playwright  ·  16 fps")}`,
      `${paint("32", "●")} compose     ${paint("90", "chrome  ·  cursor  ·  zoom")}`,
      `${paint("33", "●")} export      ${paint("90", "gif  ·  mp4  ·  poster")}`,
      "",
      `${paint("1", "ready")}  ${paint("90", "npx readme-film")}`,
      "",
    ].join("\n"),
  );
} else if (command === "ship") {
  process.stdout.write(
    [
      `${paint("1;35", "shipping README assets")}`,
      `${paint("32", "✓")} demo.gif     ${paint("90", "palette optimized")}`,
      `${paint("32", "✓")} demo.mp4     ${paint("90", "h.264  ·  faststart")}`,
      `${paint("32", "✓")} poster.png   ${paint("90", "2× hero frame")}`,
      "",
    ].join("\n"),
  );
} else {
  process.stdout.write(`${paint("1", "lumen")} <status|ship>\n`);
}
