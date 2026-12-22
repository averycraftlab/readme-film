import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { encodeGifFfmpeg, encodeMp4, hasFfmpeg, writePoster } from "../src/encode/export.js";

async function writeFrames(dir: string, count: number): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    const file = path.join(dir, `frame-${String(i).padStart(4, "0")}.png`);
    await sharp({
      create: {
        width: 320,
        height: 200,
        channels: 3,
        background: { r: 20 + i * 8, g: 40, b: 90 },
      },
    })
      .png()
      .toFile(file);
  }
}

describe("export", () => {
  it("encodes GIF, MP4, and poster from frames", async () => {
    expect(await hasFfmpeg()).toBe(true);
    const dir = await mkdtemp(path.join(os.tmpdir(), "readme-film-encode-"));
    await writeFrames(dir, 8);
    const gif = path.join(dir, "demo.gif");
    const mp4 = path.join(dir, "demo.mp4");
    const poster = path.join(dir, "poster.png");
    await encodeGifFfmpeg(dir, 8, 320, gif);
    await encodeMp4(dir, 8, mp4);
    await writePoster(path.join(dir, "frame-0003.png"), poster);
    const gifMeta = await sharp(gif).metadata();
    const posterMeta = await sharp(poster).metadata();
    expect(gifMeta.format).toBe("gif");
    expect(posterMeta.format).toBe("png");
    const { stat } = await import("node:fs/promises");
    expect((await stat(gif)).size).toBeGreaterThan(100);
    expect((await stat(mp4)).size).toBeGreaterThan(100);
    expect((await stat(poster)).size).toBeGreaterThan(100);
  });
});
