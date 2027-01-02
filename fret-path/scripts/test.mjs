// Compiles the tests and the app logic they import, then runs them with node:test.
import { spawnSync } from "node:child_process";
import { readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const out = ".test-build";
rmSync(out, { recursive: true, force: true });
const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
const run = (args) => spawnSync(process.execPath, args, { stdio: "inherit" }).status ?? 1;

if (run(["scripts/check-theory.mjs"]) !== 0) process.exit(1);
if (run([tsc, "-p", "tests/tsconfig.json"]) !== 0) process.exit(1);
writeFileSync(`${out}/package.json`, '{"type":"commonjs"}');
const files = readdirSync(`${out}/tests`).filter((f) => f.endsWith(".test.js")).map((f) => `${out}/tests/${f}`);
process.exit(run(["--test", ...files]));
