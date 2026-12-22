import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import gifenc from "gifenc";

const { GIFEncoder, applyPalette, quantize } = gifenc;
import sharp from "sharp";
import { FilmError } from "../util.js";

export function hasFfmpeg(): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn("ffmpeg", ["-version"], { stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new FilmError(`${command} failed (${code}): ${stderr.slice(-800)}`));
    });
  });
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

export async function encodeGifFfmpeg(
  framesDir: string,
  fps: number,
  width: number,
  outFile: string,
  colors = 192,
): Promise<void> {
  const gifFps = Math.min(fps, 14);
  const vf = `fps=${gifFps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=${colors}:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`;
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

export async function gifSizeOk(file: string, maxBytes = 4.5 * 1024 * 1024): Promise<boolean> {
  const meta = await sharp(file).metadata();
  const { size } = await import("node:fs/promises").then((fs) => fs.stat(file));
  void meta;
  return size <= maxBytes;
}
