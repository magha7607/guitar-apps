#!/usr/bin/env node
// Runs the Worker locally on 127.0.0.1 with sign-in skipped. Defaults to demo mode.
// `npm run dev -- --live` uses real credentials from .dev.vars instead.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";

const preview = process.argv.includes("--preview");
const live = process.argv.includes("--live");
if (!existsSync("dist")) mkdirSync("dist");

const children = [];
const run = (cmd, args) => {
  const child = spawn(cmd, args, { stdio: "inherit", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  child.on("exit", (code) => stop(code ?? 0));
  children.push(child);
};
function stop(code) {
  for (const c of children) c.kill();
  process.exit(code);
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

run("node_modules/.bin/wrangler", [
  "dev", "--ip", "127.0.0.1", "--port", "8787", "--local-upstream", "127.0.0.1:8787",
  "--var", `DEMO_MODE:${live ? "false" : "true"}`, "--var", "LOCAL_DEV_BYPASS:true",
  ...(live ? ["--var", "APP_ORIGIN:http://127.0.0.1:8787"] : []),
]);
if (!preview) run("node_modules/.bin/vite", []);
