import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build, defineConfig, type Plugin } from "vite";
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

type Handler = (request: Request) => Response;

function calendarMiddleware(load: () => Promise<Handler>) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith("/cal/")) return next();
    try {
      const out = (await load())(new Request(new URL(req.url, "http://localhost"), { method: req.method }));
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.end(await out.text());
    } catch {
      res.writeHead(500).end();
    }
  };
}

/** Bundles src/worker.ts into dist/_worker.js, which Cloudflare Pages runs for /cal/* only. */
function calendarWorker(): Plugin {
  let root = "";
  let outDir = "dist";
  let building = false;
  return {
    name: "calendar-worker",
    configResolved(config) {
      root = config.root;
      outDir = resolve(root, config.build.outDir);
      building = config.command === "build";
    },
    configureServer(server) {
      server.middlewares.use(calendarMiddleware(async () => (await server.ssrLoadModule("/src/worker.ts")).handleCalendar));
    },
    configurePreviewServer(server) {
      server.middlewares.use(calendarMiddleware(async () => (await import(pathToFileURL(resolve(outDir, "_worker.js")).href)).handleCalendar));
    },
    async closeBundle() {
      if (!building) return;
      await build({
        configFile: false,
        root,
        logLevel: "warn",
        publicDir: false,
        build: {
          outDir,
          emptyOutDir: false,
          ssr: resolve(root, "src/worker.ts"),
          target: "es2022",
          minify: true,
          rollupOptions: { output: { entryFileNames: "_worker.js", codeSplitting: false } },
        },
      });
      writeFileSync(resolve(outDir, "_routes.json"), JSON.stringify({ version: 1, include: ["/cal/*"], exclude: [] }, null, 2) + "\n");
    },
  };
}

export default defineConfig({
  plugins: [react(), precacheAssets(), calendarWorker()],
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
