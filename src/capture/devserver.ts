import { spawn, type ChildProcess } from "node:child_process";
import { FilmError, log } from "../util.js";

export interface DevServerOptions {
  command: string;
  url: string;
  cwd: string;
  timeoutMs?: number;
  quiet?: boolean;
}

export interface DevServerHandle {
  pid: number | undefined;
  stop: () => Promise<void>;
}

function killProcessGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  if (!child.pid) return;
  try {
    if (process.platform !== "win32") {
      process.kill(-child.pid, signal);
    } else {
      child.kill(signal);
    }
  } catch {
    try {
      child.kill(signal);
    } catch {
      // already exited
    }
  }
}

async function isUrlReady(url: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const res = await fetch(url, { method: "GET", redirect: "manual", signal: controller.signal });
      return res.status >= 200 && res.status < 400;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

export async function startDevServer(options: DevServerOptions): Promise<DevServerHandle> {
  const timeoutMs = Math.max(1000, options.timeoutMs ?? 30_000);
  const quiet = Boolean(options.quiet);

  log(`Starting dev server: ${options.command}`, quiet);

  const child = spawn(options.command, {
    cwd: options.cwd,
    shell: true,
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, CI: process.env.CI ?? "1" },
  });

  let outputTail = "";
  const appendTail = (chunk: Buffer) => {
    outputTail = (outputTail + chunk.toString("utf8")).slice(-3000);
  };
  child.stdout?.on("data", appendTail);
  child.stderr?.on("data", appendTail);

  let exited = false;
  let exitCode: number | null = null;
  let exitSignal: NodeJS.Signals | null = null;
  const exitPromise = new Promise<void>((resolve) => {
    child.once("exit", (code, signal) => {
      exited = true;
      exitCode = code;
      exitSignal = signal;
      resolve();
    });
  });

  let stopped = false;
  const stop = async (): Promise<void> => {
    if (stopped) return;
    stopped = true;
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
    if (exited) return;

    killProcessGroup(child, "SIGTERM");
    await Promise.race([
      exitPromise,
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);
    if (!exited) {
      killProcessGroup(child, "SIGKILL");
      await Promise.race([
        exitPromise,
        new Promise<void>((resolve) => setTimeout(resolve, 800)),
      ]);
    }
  };

  const onSignal = () => {
    killProcessGroup(child, "SIGTERM");
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (exited) {
      await stop();
      const tail = outputTail.trim();
      throw new FilmError(
        `Dev server exited before ${options.url} became ready (code=${exitCode ?? "null"}, signal=${exitSignal ?? "none"}).${tail ? `\nRecent output:\n${tail}` : ""}`,
      );
    }
    if (await isUrlReady(options.url)) {
      log(`Dev server ready at ${options.url}`, quiet);
      return { pid: child.pid, stop };
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  await stop();
  const tail = outputTail.trim();
  throw new FilmError(
    `Timed out after ${timeoutMs}ms waiting for dev server at ${options.url}.${tail ? `\nRecent output:\n${tail}` : ""}`,
  );
}
