#!/usr/bin/env node
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist", "cli.js");

if (!existsSync(dist)) {
  process.stderr.write("readme-film: dist/cli.js is missing. Run npm run build.\n");
  process.exit(1);
}

const { main } = await import(pathToFileURL(dist).href);
const code = await main(process.argv.slice(2));
process.exit(code);
