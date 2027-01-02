import { DurableObject } from "cloudflare:workers";
import { handleApi, handleIngest, json, withHeaders } from "./api";
import { authenticate, KeyCache } from "./auth";
import { type ConfigKey, readConfig } from "./config";
import { type Db, INGEST_PATH, type Stmt, TOKEN_HEADER, TOKEN_PATTERN } from "./health/store";
import { Home } from "./home";
import { type Row, type SqlValue, Store } from "./store";
import { log, logError } from "./util";

/** Optional secrets and bindings on top of the generated Env. */
type AppEnv = Env & Partial<Record<ConfigKey, string>> & { GARAGE_VPC?: Fetcher };

const outbound = (url: string, init?: RequestInit) => fetch(url, init);
const keys = new KeyCache();

const d1 = (db: D1Database): Db => {
  const prep = ([q, ...p]: Stmt) => db.prepare(q).bind(...p);
  return {
    all: async (q, ...p) => (await prep([q, ...p]).all<Row>()).results,
    batch: async (stmts) => {
      if (stmts.length) await db.batch(stmts.map(prep));
    },
  };
};

export class HomeHub extends DurableObject<AppEnv> {
  private store: Store;
  private home: Home;
  private origin: string;

  constructor(ctx: DurableObjectState, env: AppEnv) {
    super(ctx, env);
    const config = readConfig(env);
    this.origin = config.APP_ORIGIN ?? "";
    this.store = new Store(
      { all: (q, ...p: SqlValue[]) => ctx.storage.sql.exec(q, ...p).toArray() as Row[] },
      config.TOKEN_ENCRYPTION_KEY,
    );
    const vpc = env.GARAGE_VPC;
    this.home = new Home(
      { config, fetch: outbound, now: Date.now, healthDb: env.HEALTH_DB ? d1(env.HEALTH_DB) : undefined, garageFetch: vpc ? (url, init) => vpc.fetch(url, init) : undefined },
      this.store,
      async (at) => {
        const current = await ctx.storage.getAlarm();
        if (at === null) {
          if (current !== null) await ctx.storage.deleteAlarm();
        } else if (current === null || Math.abs(current - at) > 1000) await ctx.storage.setAlarm(at);
      },
    );
  }

  async fetch(req: Request): Promise<Response> {
    if (new URL(req.url).pathname === INGEST_PATH) return handleIngest(req, this.home, this.store);
    const user = req.headers.get("x-home-user");
    if (!user) return json({ error: "Forbidden." }, 403);
    const origins = [this.origin];
    if (req.headers.get("x-home-local") === "1") origins.push(new URL(req.url).origin, "http://localhost:5173", "http://127.0.0.1:5173");
    return handleApi(req, user, this.home, this.store, origins);
  }

  async alarm() {
    try {
      await this.home.tick();
    } catch (e) {
      logError("alarm failed", e);
      await this.ctx.storage.setAlarm(Date.now() + 30_000);
    }
  }

  async hourly() {
    await this.home.hourly();
  }
}

const hub = (env: AppEnv) => env.HOME.get(env.HOME.idFromName(String(env.DEMO_MODE) === "true" ? "demo" : "home"));

export default {
  async fetch(req, env, _ctx) {
    const url = new URL(req.url);
    if (url.pathname === "/robots.txt") {
      return withHeaders(new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } }));
    }

    // Exact match only. Anything else under /ingest goes through the normal sign-in check.
    if (url.pathname === INGEST_PATH) {
      if (req.method !== "POST") return withHeaders(json({ error: "Use POST." }, 405), { allow: "POST" });
      const token = req.headers.get(TOKEN_HEADER)?.trim() ?? "";
      if (!TOKEN_PATTERN.test(token)) return json({ error: "Upload token missing or not recognised.", code: "unauthorized" }, 401);
      if (Number(req.headers.get("content-length") ?? 0) > 256_000) return json({ error: "Request too large." }, 413);
      try {
        return await hub(env).fetch(new Request(url.origin + INGEST_PATH, { method: "POST", headers: { [TOKEN_HEADER]: token }, body: req.body }));
      } catch (e) {
        logError("hub unavailable", e);
        return json({ error: "The home service is restarting. Try again in a moment." }, 503);
      }
    }

    const auth = await authenticate(req, readConfig(env), outbound, keys);
    if (!auth.ok) {
      log("info", "access denied", { reason: auth.reason });
      const message = auth.reason === "not_configured" ? "This app is locked until Cloudflare Access is configured." : "Access denied.";
      if (url.pathname.startsWith("/api/")) return json({ error: message }, auth.status);
      return withHeaders(new Response(message, { status: auth.status }), { "content-type": "text/plain", "cache-control": "no-store" });
    }

    if (url.pathname.startsWith("/api/")) {
      const forwarded = new Request(req);
      forwarded.headers.set("x-home-user", auth.email);
      forwarded.headers.set("x-home-local", auth.local ? "1" : "0");
      forwarded.headers.delete("cookie");
      forwarded.headers.delete("cf-access-jwt-assertion");
      try {
        return await hub(env).fetch(forwarded);
      } catch (e) {
        logError("hub unavailable", e);
        return json({ error: "The home service is restarting. Try again in a moment." }, 503);
      }
    }

    const res = await env.ASSETS.fetch(req);
    const immutable = url.pathname.startsWith("/assets/") && res.ok;
    return withHeaders(res, { "cache-control": immutable ? "private, max-age=31536000, immutable" : "private, no-cache" });
  },

  async scheduled(_event, env, ctx) {
    if (String(env.DEMO_MODE) === "true") return;
    ctx.waitUntil(hub(env).hourly());
  },
} satisfies ExportedHandler<AppEnv>;
