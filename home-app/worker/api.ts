import { TOKEN_HEADER } from "./health/store";
import type { Home } from "./home";
import type { Store, StoredMedia } from "./store";
import { AppError, bad, logError, obj, readLimited, safeMessage } from "./util";

export const SECURITY_HEADERS: Record<string, string> = {
  "x-robots-tag": "noindex, nofollow, noarchive",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "strict-transport-security": "max-age=31536000",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "content-security-policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

export function withHeaders(res: Response, extra: Record<string, string> = {}): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...SECURITY_HEADERS, ...extra })) out.headers.set(k, v);
  return out;
}

export const json = (body: unknown, status = 200) =>
  withHeaders(Response.json(body, { status }), { "cache-control": "no-store" });

/** Browsers can't add this header cross-site without a CORS preflight, which this app never grants. */
export function checkCsrf(req: Request, allowedOrigins: string[]) {
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  if (req.headers.get("x-home-app") !== "1") throw new AppError("Request blocked.", 403, "csrf");
  if (origin && !allowedOrigins.includes(origin)) throw new AppError("Request blocked.", 403, "csrf");
  if (site && site !== "same-origin") throw new AppError("Request blocked.", 403, "csrf");
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw bad("Expected JSON.");
}

async function body(req: Request, max = 40_000) {
  const raw = await readLimited(new Response(req.body), max).catch(() => {
    throw new AppError("Request too large.", 413, "too_large");
  });
  try {
    return obj(JSON.parse(new TextDecoder().decode(raw)));
  } catch {
    throw bad("Invalid JSON.");
  }
}

/** Serve stored media, with byte ranges because Safari requires them for video. */
export function mediaResponse(req: Request, m: StoredMedia): Response {
  const size = m.body.byteLength;
  const headers: Record<string, string> = {
    "content-type": m.type,
    "cache-control": "private, no-store",
    "accept-ranges": "bytes",
    "x-captured-at": String(m.at),
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  };
  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) return withHeaders(new Response(null, { status: 416 }), { ...headers, "content-range": `bytes */${size}` });
    return withHeaders(new Response(m.body.slice(start, end + 1), { status: 206 }), {
      ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1),
    });
  }
  return withHeaders(new Response(m.body), { ...headers, "content-length": String(size) });
}

const redirect = (to: string) => withHeaders(new Response(null, { status: 302 }), { location: to, "cache-control": "no-store" });

/**
 * The one route outside Cloudflare Access. It accepts a device token and nothing else,
 * and it can only add health data. No stored value is ever returned here.
 */
export async function handleIngest(req: Request, home: Home, store: Store, now = Date.now()): Promise<Response> {
  try {
    if (req.method !== "POST") return withHeaders(json({ error: "Use POST." }, 405), { allow: "POST" });
    if (!home.health) throw new AppError("Health storage is not set up.", 503, "no_db");
    const device = await home.health.device(req.headers.get(TOKEN_HEADER)?.trim() ?? null);
    const result = await home.health.ingest(device, await body(req, 256_000));
    // A Shortcut sends several small uploads per run; log the run once.
    if (!device.lastUsedAt || now - device.lastUsedAt > 10 * 60_000) {
      store.audit({ at: now, actor: device.name, service: "health", action: "health.ingest", summary: "Received health data", outcome: "ok" });
    }
    return json(result);
  } catch (e) {
    if (e instanceof AppError) return json({ error: e.message, code: e.code }, e.status);
    logError("health upload failed", new Error("storage error"));
    return json({ error: safeMessage(e) }, 500);
  }
}

export async function handleApi(req: Request, user: string, home: Home, store: Store, origins: string[]): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  try {
    if (req.method === "GET") {
      if (path === "/api/state") return json(await home.state(user, url.searchParams.has("refresh")));
      if (path === "/api/health") {
        if (!home.health) throw new AppError("Health storage is not set up. Add the HEALTH_DB binding.", 503, "no_db");
        return json(await home.health.state());
      }
      if (path === "/api/audit") {
        const before = Number(url.searchParams.get("before")) || undefined;
        return json({ entries: store.auditLog(50, before) });
      }
      if (path === "/api/nest/connect") {
        if (req.headers.get("sec-fetch-site") === "cross-site") throw new AppError("Request blocked.", 403, "csrf");
        return redirect(home.nestAuthorize());
      }
      if (path === "/api/nest/callback") {
        try {
          await home.nestCallback(user, url.searchParams.get("code"), url.searchParams.get("state"));
          return redirect("/#/settings?nest=connected");
        } catch (e) {
          logError("nest connect failed", e);
          return redirect("/#/settings?nest=failed");
        }
      }
      let m = path.match(/^\/api\/cameras\/(nest|ring)\/([\w-]+)\/snapshot$/);
      if (m) return mediaResponse(req, await home.snapshot(m[1], m[2], false));
      m = path.match(/^\/api\/nest\/clip\/([\w-]+)$/);
      if (m) return mediaResponse(req, await home.clip(m[1]));
    } else if (req.method === "POST") {
      checkCsrf(req, origins);
      const b = await body(req);
      if (path === "/api/confirm") return json(home.confirm(b.action));
      if (path === "/api/action") {
        const newToken = await home.act(user, b.action, b.token);
        const state = await home.state(user);
        return json(newToken ? { ...state, newToken } : state);
      }
      let m = path.match(/^\/api\/cameras\/(nest|ring)\/([\w-]+)\/(live|snapshot)$/);
      if (m?.[3] === "live") return json(await home.startLive(user, m[1], m[2], b.sdp));
      if (m) return mediaResponse(req, await home.snapshot(m[1], m[2], true));
      m = path.match(/^\/api\/live\/([\w-]+)\/stop$/);
      if (m) {
        await home.stopLive(m[1]);
        return json({ ok: true });
      }
    }
    return json({ error: "Not found." }, 404);
  } catch (e) {
    if (e instanceof AppError) return json({ error: e.message, code: e.code }, e.status);
    logError("unhandled api error", e, { path });
    return json({ error: safeMessage(e) }, 500);
  }
}
