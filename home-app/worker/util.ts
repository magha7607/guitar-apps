export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** An error whose message is safe to show in the browser. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly status = 502,
    readonly code = "upstream",
  ) {
    super(message);
  }
}

export const bad = (message: string) => new AppError(message, 400, "invalid");

export function safeMessage(e: unknown): string {
  return e instanceof AppError ? e.message : "Something went wrong. Try again in a moment.";
}

export function log(level: "info" | "error", message: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ message, ...fields });
  if (level === "error") console.error(line);
  else console.log(line);
}

/** Log an unexpected failure without dumping request details. */
export function logError(message: string, e: unknown, fields: Record<string, unknown> = {}) {
  const error = e instanceof AppError ? `${e.code}: ${e.message}` : e instanceof Error ? `${e.name}: ${e.message.slice(0, 200)}` : "unknown";
  log("error", message, { ...fields, error });
}

// ---- loose JSON access for upstream payloads ----
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

export const obj = (v: unknown): Record<string, Json> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, Json>) : {});
export const arr = (v: unknown): Json[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
export const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

export async function readJson(res: Response): Promise<Json> {
  try {
    return JSON.parse(await res.text());
  } catch {
    return null;
  }
}

export async function send(fetcher: Fetch, service: string, url: string, init: RequestInit = {}, timeout = 12000): Promise<Response> {
  try {
    return await fetcher(url, { ...init, signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new AppError(`${service} did not respond. Try again in a moment.`, 504, "timeout");
  }
}

export async function readLimited(res: Response, max: number): Promise<ArrayBuffer> {
  if (Number(res.headers.get("content-length") ?? 0) > max) throw new AppError("That file is too large.", 502);
  if (!res.body) return new ArrayBuffer(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new AppError("That file is too large.", 502);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out.buffer;
}

// ---- encoding and crypto ----
const enc = new TextEncoder();
export const utf8 = (s: string) => enc.encode(s);
export const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export function b64(b: ArrayBuffer | Uint8Array): string {
  const bytes = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s);
}
export function unb64(s: string): Uint8Array<ArrayBuffer> {
  const norm = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(norm + "=".repeat((4 - (norm.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
export const b64url = (b: ArrayBuffer | Uint8Array) => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const randomToken = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
export const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", utf8(s)));

export async function hmac256(secret: string, s: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", utf8(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, utf8(s)));
}

/** Share one in-flight call per key, so concurrent requests never refresh the same token twice. */
export class SingleFlight {
  private flights = new Map<string, Promise<unknown>>();
  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.flights.get(key);
    if (existing) return existing as Promise<T>;
    const p = fn().finally(() => this.flights.delete(key));
    this.flights.set(key, p);
    return p;
  }
}

/** Run tasks with the same key one after another. */
export class Queue {
  private tails = new Map<string, Promise<unknown>>();
  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const p = (this.tails.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
    this.tails.set(key, p);
    return p;
  }
}
