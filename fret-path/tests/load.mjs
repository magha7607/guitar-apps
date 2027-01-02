// Loads the app's TypeScript modules for `node --test` without extra dependencies.
// Modules are transpiled to CommonJS in a cache folder inside node_modules.
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "node_modules", ".cache", "fret-path-tests");
const nodeRequire = createRequire(path.join(root, "package.json"));
const built = new Set();

function resolveFile(base) {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`Cannot resolve ${base}`);
}

function outPath(file) {
  return path.join(outDir, path.relative(root, file)).replace(/\.tsx?$/, ".cjs");
}

function build(file) {
  const target = outPath(file);
  if (built.has(file)) return target;
  built.add(file);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const rewritten = outputText.replace(/require\("([^"]+)"\)/g, (match, specifier) => {
    let dep;
    if (specifier.startsWith("@/")) dep = resolveFile(path.join(root, "src", specifier.slice(2)));
    else if (specifier.startsWith(".")) dep = resolveFile(path.resolve(path.dirname(file), specifier));
    else return match;
    return `require(${JSON.stringify(build(dep))})`;
  });
  mkdirSync(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.tmp`;
  writeFileSync(temp, rewritten);
  renameSync(temp, target);
  return target;
}

export function load(relative) {
  return nodeRequire(build(resolveFile(path.join(root, relative))));
}
