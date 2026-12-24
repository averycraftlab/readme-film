import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { FilmError } from "./util.js";

export interface InjectOptions {
  filePath: string;
  embed: string;
  id?: string;
}

export interface InjectResult {
  filePath: string;
  updated: boolean;
  startMarker: string;
  endMarker: string;
}

export function formatInjectMarkers(id?: string): { startMarker: string; endMarker: string } {
  const cleanId = id?.trim();
  if (cleanId) {
    return {
      startMarker: `<!-- readme-film:start:${cleanId} -->`,
      endMarker: `<!-- readme-film:end:${cleanId} -->`,
    };
  }
  return {
    startMarker: "<!-- readme-film:start -->",
    endMarker: "<!-- readme-film:end -->",
  };
}

export async function injectReadmeEmbed(options: InjectOptions): Promise<InjectResult> {
  const { filePath, embed, id } = options;
  if (!existsSync(filePath)) {
    throw new FilmError(`Target README file does not exist: ${filePath}`);
  }

  const { startMarker, endMarker } = formatInjectMarkers(id);
  const original = await readFile(filePath, "utf8");
  const startIdx = original.indexOf(startMarker);
  const endIdx = original.indexOf(endMarker);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new FilmError(
      `Could not find readme-film markers in ${filePath}. Add these two lines where you want the demo embedded:\n\n${startMarker}\n${endMarker}`,
    );
  }

  const before = original.slice(0, startIdx + startMarker.length);
  const after = original.slice(endIdx);
  const next = `${before}\n${embed.trim()}\n${after}`;
  const updated = next !== original;
  if (updated) {
    await writeFile(filePath, next, "utf8");
  }
  return { filePath, updated, startMarker, endMarker };
}
