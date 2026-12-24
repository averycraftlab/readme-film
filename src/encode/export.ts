import { spawn } from "node:child_process";
import { stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import gifenc from "gifenc";
const { GIFEncoder, applyPalette, quantize } = gifenc;
import { FilmError } from "../util.js";

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new FilmError(`${cmd} exited with code ${code}: ${stderr.slice(-400)}`));
    });
  });
}

export async function hasFfmpeg(): Promise<boolean> {
  try {
    await run("ffmpeg", ["-version"]);
    return true;
  } catch {
    return false;
  }
}

export async function encodeMp4(framesDir: string, fps: number, outFile: string): Promise<void> {
  await run("ffmpeg", [
    "-y",
    "-framerate",
    String(fps),
    "-i",
    path.join(framesDir, "frame-%04d.png"),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "18",
    "-preset",
    "medium",
    "-movflags",
    "+faststart",
    outFile,
  ]);
}

export async function encodeWebm(framesDir: string, fps: number, outFile: string): Promise<void> {
  await run("ffmpeg", [
    "-y",
    "-framerate",
    String(fps),
    "-i",
    path.join(framesDir, "frame-%04d.png"),
    "-c:v",
    "libvpx-vp9",
    "-crf",
    "30",
    "-b:v",
    "0",
    "-pix_fmt",
    "yuv420p",
    "-row-mt",
    "1",
    "-deadline",
    "good",
    "-cpu-used",
    "4",
    outFile,
  ]);
}

export async function encodeGifFfmpeg(
  framesDir: string,
  fps: number,
  width: number,
  outFile: string,
  colors = 224,
  gifFpsOverride?: number,
  bayerScale = 2,
): Promise<void> {
  const gifFps = gifFpsOverride ?? Math.min(fps, 15);
  const evenW = width % 2 === 0 ? width : width - 1;
  const vf = `fps=${gifFps},scale=${evenW}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=${colors}:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=${bayerScale}:diff_mode=rectangle`;
  await run("ffmpeg", [
    "-y",
    "-framerate",
    String(fps),
    "-i",
    path.join(framesDir, "frame-%04d.png"),
    "-vf",
    vf,
    "-loop",
    "0",
    outFile,
  ]);
}

export interface GifBudgetResult {
  bytes: number;
  attempts: number;
  width: number;
  fps: number;
  colors: number;
  withinBudget: boolean;
}

/**
 * Two-pass palettegen/paletteuse GIF encoder that enforces a GitHub size budget (--max-mb).
 * Progressively tunes fps, palette colors, and width until the GIF fits cleanly under budget.
 */
export async function encodeGifWithinBudget(
  framesDir: string,
  fps: number,
  width: number,
  outFile: string,
  maxMb = 5,
): Promise<GifBudgetResult> {
  const maxBytes = Math.max(0.2, maxMb) * 1024 * 1024;
  const ladder: Array<{ fps: number; colors: number; scaleRatio: number; bayerScale: number }> = [
    { fps: Math.min(fps, 15), colors: 224, scaleRatio: 1.0, bayerScale: 2 },
    { fps: Math.min(fps, 12), colors: 192, scaleRatio: 1.0, bayerScale: 3 },
    { fps: Math.min(fps, 11), colors: 160, scaleRatio: 0.9, bayerScale: 3 },
    { fps: Math.min(fps, 10), colors: 128, scaleRatio: 0.8, bayerScale: 3 },
    { fps: Math.min(fps, 8), colors: 96, scaleRatio: 0.7, bayerScale: 4 },
  ];

  let last: GifBudgetResult = {
    bytes: 0,
    attempts: 0,
    width,
    fps,
    colors: 224,
    withinBudget: false,
  };

  for (let i = 0; i < ladder.length; i += 1) {
    const step = ladder[i]!;
    const targetW = Math.max(360, Math.round((width * step.scaleRatio) / 2) * 2);
    await encodeGifFfmpeg(framesDir, fps, targetW, outFile, step.colors, step.fps, step.bayerScale);
    const { size } = await stat(outFile);
    last = {
      bytes: size,
      attempts: i + 1,
      width: targetW,
      fps: step.fps,
      colors: step.colors,
      withinBudget: size <= maxBytes,
    };
    if (last.withinBudget) {
      return last;
    }
  }

  return last;
}

export async function encodeGifFallback(frameFiles: string[], fps: number, outFile: string): Promise<void> {
  const gif = GIFEncoder();
  const delay = Math.round(1000 / Math.min(fps, 14));
  for (const file of frameFiles) {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const rgba = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const palette = quantize(rgba, 192);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, info.width, info.height, { palette, delay });
  }
  gif.finish();
  await writeFile(outFile, Buffer.from(gif.bytes()));
}

export async function writePoster(frameFile: string, outFile: string): Promise<void> {
  await sharp(frameFile).png({ compressionLevel: 9 }).toFile(outFile);
}

export async function gifSizeOk(file: string, maxBytes = 5 * 1024 * 1024): Promise<boolean> {
  const { size } = await stat(file);
  return size <= maxBytes;
}
