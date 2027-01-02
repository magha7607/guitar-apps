import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const SKIP = new Set(["/sw.js", "/_headers", "/_redirects", "/404.html", "/og-image.png"]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Stamps the built service worker with a content hash and the full precache list. */
export function stampServiceWorker(outDir) {
  const swPath = join(outDir, "sw.js");
  const source = readFileSync(swPath, "utf8");
  const files = walk(outDir)
    .map((full) => ({ full, path: "/" + relative(outDir, full).split(sep).join("/") }))
    .filter((f) => !SKIP.has(f.path) && !f.path.split("/").some((part) => part.startsWith(".")))
    .sort((a, b) => (a.path < b.path ? -1 : 1));
  const hash = createHash("sha256").update(source);
  for (const f of files) hash.update(f.path).update(readFileSync(f.full));
  const version = hash.digest("hex").slice(0, 12);
  const list = files.map((f) => (f.path === "/index.html" ? "/" : f.path));
  const stamped = source
    .replace('"__SW_VERSION__"', JSON.stringify(version))
    .replace(/\[[^\]]*\]; \/\* __SW_PRECACHE__ \*\//, `${JSON.stringify(list)};`);
  if (stamped.includes("__SW_")) throw new Error("Service worker placeholders were not replaced");
  writeFileSync(swPath, stamped);
  return { version, list };
}

export function serviceWorkerPlugin() {
  let outDir = "dist";
  return {
    name: "fretboard-service-worker",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      stampServiceWorker(outDir);
    },
  };
}
