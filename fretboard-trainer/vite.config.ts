import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { renderServiceWorker } from "./src/pwa/manifest.ts";

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

/** Writes dist/sw.js with every built file in its precache and a version derived from their contents. */
function serviceWorker(): Plugin {
  let outDir = "dist";
  let root = ".";
  return {
    name: "fretboard-service-worker",
    apply: "build",
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const template = readFileSync(resolve(root, "sw/sw.js"), "utf8");
      const files = listFiles(outDir).map((file) => relative(outDir, file).replace(/\\/g, "/")).filter((file) => file !== "sw.js").sort();
      const hash = createHash("sha256").update(template);
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
      const version = hash.digest("hex").slice(0, 12);
      writeFileSync(join(outDir, "sw.js"), renderServiceWorker(template, version, files));
      const indexPath = join(outDir, "index.html");
      const html = readFileSync(indexPath, "utf8");
      writeFileSync(indexPath, html.replace("</head>", `  <meta name="app-version" content="${version}" />\n  </head>`));
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  base: "/",
  build: {
    sourcemap: false,
    assetsInlineLimit: 0,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
