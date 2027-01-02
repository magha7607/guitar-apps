import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Gives the service worker this build's asset list and its own cache name. */
function precacheAssets(): Plugin {
  let assets: string[] = [];
  let outDir = "dist";
  return {
    name: "precache-assets",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    generateBundle(_options, bundle) {
      assets = Object.keys(bundle).filter((file) => file.startsWith("assets/")).map((file) => `/${file}`).sort();
    },
    closeBundle() {
      const file = resolve(outDir, "sw.js");
      const version = createHash("sha256").update(assets.join(",")).digest("hex").slice(0, 10);
      const source = readFileSync(file, "utf8")
        .replace("self.__BUILD_ASSETS__ || []", JSON.stringify(assets))
        .replace('"cook-by-eight-v2"', `"cook-by-eight-${version}"`);
      writeFileSync(file, source);
    },
  };
}

export default defineConfig({
  plugins: [react(), precacheAssets()],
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
