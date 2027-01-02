import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Stamp the service worker with this build's hashed files so the app works offline after one visit. */
function precache(): Plugin {
  return {
    name: "cook-precache",
    apply: "build",
    async generateBundle(_, bundle) {
      const fs = await import(/* @vite-ignore */ "node:fs" as string);
      const files = Object.keys(bundle).filter((f) => f.startsWith("assets/")).sort().map((f) => `/${f}`);
      let hash = 0;
      for (const ch of files.join()) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0;
      const source: string = fs.readFileSync("public/sw.js", "utf8");
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: source
          .replace('const BUILD = "dev";', `const BUILD = "v2-${hash.toString(36)}";`)
          .replace("const ASSETS = [];", `const ASSETS = ${JSON.stringify(files)};`),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), precache()],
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
