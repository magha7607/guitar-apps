declare module "node:fs" {
  export function readFileSync(path: string | URL, encoding: "utf8"): string;
  export function readFileSync(path: string | URL): Uint8Array;
  export function writeFileSync(path: string, data: string): void;
  export function mkdtempSync(prefix: string): string;
  export function mkdirSync(path: string): void;
  export function existsSync(path: string | URL): boolean;
  export function rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
declare module "node:os" {
  export function tmpdir(): string;
}
declare module "node:vm" {
  export function runInNewContext(code: string, context: object): unknown;
}
declare module "*/sw-plugin.mjs" {
  export function stampServiceWorker(outDir: string): { version: string; list: string[] };
}
