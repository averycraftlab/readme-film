import { spawn } from "node:child_process";
import type { Theme } from "../types.js";
import { FilmError } from "../util.js";
import { ansiToHtml } from "./ansi.js";

export interface TerminalLine {
  html: string;
}

export function terminalDocument(options: {
  theme: Theme;
  title: string;
  width: number;
  height: number;
  lines: TerminalLine[];
  prompt: string;
  typed: string;
  showCaret: boolean;
}): string {
  const { theme } = options;
  const body = options.lines.map((line) => `<div class="line">${line.html || "&nbsp;"}</div>`).join("");
  const caret = options.showCaret ? `<span class="caret"></span>` : "";
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8"/>
  <style>
    html, body { margin: 0; width: 100%; height: 100%; background: ${theme.terminal.bg}; }
    body {
      font-family: "JetBrains Mono", "Cascadia Code", ui-monospace, monospace;
      color: ${theme.terminal.fg};
      font-size: 15px;
      line-height: 1.55;
    }
    .wrap { padding: 22px 24px 28px; height: 100%; box-sizing: border-box; overflow: hidden; }
    .line { white-space: pre-wrap; word-break: break-word; min-height: 1.55em; }
    .prompt { color: ${theme.terminal.prompt}; font-weight: 650; }
    .muted { color: ${theme.terminal.muted}; }
    .caret {
      display: inline-block; width: 8px; height: 1.05em; margin-left: 1px;
      background: ${theme.terminal.fg}; transform: translateY(2px);
    }
  </style>
</head>
<body>
  <div class="wrap">
    ${body}
    <div class="line"><span class="prompt">${options.prompt}</span>${escapeHtml(options.typed)}${caret}</div>
  </div>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export async function runCommand(command: string, cwd: string, timeoutMs = 20_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      cwd,
      shell: true,
      env: { ...process.env, FORCE_COLOR: "1", CLICOLOR_FORCE: "1", TERM: "xterm-256color" },
    });
    let output = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new FilmError(`Command timed out after ${timeoutMs}ms: ${command}`));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      output += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      output += String(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(output.replace(/\s+$/, ""));
    });
  });
}

export function outputLines(output: string, fallback: string): TerminalLine[] {
  if (!output) return [];
  return output.split("\n").map((line) => ({ html: ansiToHtml(line, fallback) }));
}

export function terminalInnerHtml(options: {
  lines: TerminalLine[];
  prompt: string;
  typed: string;
  showCaret: boolean;
}): string {
  const body = options.lines.map((line) => `<div class="line">${line.html || "&nbsp;"}</div>`).join("");
  const caret = options.showCaret ? `<span class="caret"></span>` : "";
  const typed = options.typed
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return `${body}<div class="line"><span class="prompt">${options.prompt}</span>${typed}${caret}</div>`;
}
