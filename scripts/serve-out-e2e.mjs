import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "out");
const INDEX_FILE = path.join(OUT_DIR, "index.html");
const PORT = Number(process.env.E2E_PORT || 4173);

if (!fs.existsSync(INDEX_FILE)) {
  const isWin = process.platform === "win32";
  const buildResult = spawnSync(
    isWin ? "cmd.exe" : "npm",
    isWin ? ["/c", "npm", "run", "build"] : ["run", "build"],
    { cwd: ROOT, stdio: "inherit" }
  );
  if (buildResult.status !== 0) {
    process.exit(buildResult.status ?? 1);
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const server = http.createServer((req, res) => {
  const rawPath = (req.url || "/").split("?")[0];
  const decoded = decodeURIComponent(rawPath);
  const safeRel = path.normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, "");
  let target = path.join(OUT_DIR, safeRel === "/" || safeRel === "\\" ? "index.html" : safeRel);

  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    target = path.join(target, "index.html");
  } else if (!fs.existsSync(target) && fs.existsSync(`${target}.html`)) {
    target = `${target}.html`;
  }

  if (!target.startsWith(OUT_DIR) || !fs.existsSync(target)) {
    const custom404 = path.join(OUT_DIR, "404.html");
    if (fs.existsSync(custom404)) {
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      fs.createReadStream(custom404).pipe(res);
      return;
    }
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }

  const ext = path.extname(target);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(target).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Serving NisVoice static out/ at http://127.0.0.1:${PORT}/`);
});

process.on("SIGINT", () => server.close(() => process.exit(0)));
process.on("SIGTERM", () => server.close(() => process.exit(0)));
