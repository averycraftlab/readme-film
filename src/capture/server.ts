import { createReadStream, existsSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { FilmError, isHttpUrl } from "../util.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

export interface ServedTarget {
  url: string;
  close: () => Promise<void>;
}

function safeJoin(root: string, requestPath: string): string {
  const decoded = decodeURIComponent(requestPath.split("?")[0] ?? "/");
  const resolved = path.normalize(path.join(root, decoded));
  if (!resolved.startsWith(root)) {
    throw new FilmError("Invalid path");
  }
  return resolved;
}

export async function serveTarget(target: string, cwd: string): Promise<ServedTarget> {
  if (isHttpUrl(target)) {
    return { url: target, close: async () => undefined };
  }

  const resolved = path.isAbsolute(target) ? target : path.resolve(cwd, target);
  if (!existsSync(resolved)) {
    throw new FilmError(`Target not found: ${target}`);
  }

  const stats = statSync(resolved);
  const root = stats.isDirectory() ? resolved : path.dirname(resolved);
  const indexName = stats.isDirectory()
    ? existsSync(path.join(resolved, "index.html"))
      ? "index.html"
      : undefined
    : path.basename(resolved);

  if (stats.isDirectory() && !indexName) {
    throw new FilmError(`No index.html found in ${resolved}`);
  }

  const server = http.createServer((req, res) => {
    try {
      const urlPath = req.url === "/" || !req.url ? `/${indexName}` : req.url;
      let filePath = safeJoin(root, urlPath);
      if (existsSync(filePath) && statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      if (!existsSync(filePath) || !statSync(filePath).isFile()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "content-type": MIME[ext] ?? "application/octet-stream" });
      createReadStream(filePath).pipe(res);
    } catch {
      res.writeHead(400);
      res.end("Bad request");
    }
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new FilmError("Failed to bind local preview server");
  }
  const url = `http://127.0.0.1:${address.port}/${stats.isDirectory() ? "" : encodeURIComponent(path.basename(resolved))}`;
  return {
    url,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
