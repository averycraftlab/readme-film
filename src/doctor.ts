import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

export interface DoctorCheck {
  name: string;
  ok: boolean;
  detail: string;
  fix?: string;
}

export interface DoctorReport {
  ok: boolean;
  checks: DoctorCheck[];
}

const CHROME_FALLBACKS = [
  process.env.README_FILM_CHROME,
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter((value): value is string => Boolean(value));

function parseNodeVersion(raw: string): [number, number, number] {
  const parts = raw.replace(/^v/, "").split(".").map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function nodeVersionOk(raw: string): boolean {
  const [major, minor] = parseNodeVersion(raw);
  return major > 18 || (major === 18 && minor >= 18);
}

export function runDoctor(): DoctorReport {
  const checks: DoctorCheck[] = [];

  // 1. Node.js check
  const nodeOk = nodeVersionOk(process.version);
  checks.push({
    name: "Node.js",
    ok: nodeOk,
    detail: process.version,
    fix: nodeOk ? undefined : "Install Node.js >= 18.18.0 (https://nodejs.org)",
  });

  // 2. Playwright Chromium check
  let chromePath: string | undefined;
  try {
    const bundled = chromium.executablePath();
    if (bundled && existsSync(bundled)) {
      chromePath = bundled;
    }
  } catch {
    // ignore
  }
  if (!chromePath) {
    chromePath = CHROME_FALLBACKS.find((candidate) => existsSync(candidate));
  }
  checks.push({
    name: "Playwright Chromium",
    ok: Boolean(chromePath),
    detail: chromePath ?? "Not found",
    fix: chromePath ? undefined : "npx playwright install chromium",
  });

  // 3. ffmpeg check
  const ff = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  const ffOk = ff.status === 0;
  const ffLine = ffOk ? (ff.stdout.split("\n")[0] ?? "available").trim() : "Not found in PATH";
  const ffFix =
    process.platform === "darwin"
      ? "brew install ffmpeg"
      : process.platform === "win32"
        ? "winget install Gyan.FFmpeg"
        : "sudo apt-get update && sudo apt-get install -y ffmpeg";
  checks.push({
    name: "ffmpeg",
    ok: ffOk,
    detail: ffLine,
    fix: ffOk ? undefined : ffFix,
  });

  return {
    ok: checks.every((c) => c.ok),
    checks,
  };
}

export function formatDoctorReport(report: DoctorReport): string {
  const lines = ["readme-film doctor", ""];
  for (const check of report.checks) {
    const badge = check.ok ? "✓" : "✗";
    lines.push(`  ${badge} ${check.name.padEnd(20)} ${check.detail}`);
    if (!check.ok && check.fix) {
      lines.push(`    Fix: ${check.fix}`);
    }
  }
  lines.push("");
  lines.push(report.ok ? "All systems ready to film." : "Install the missing dependency above and re-run readme-film doctor.");
  return lines.join("\n");
}
