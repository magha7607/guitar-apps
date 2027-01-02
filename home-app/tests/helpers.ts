import { DatabaseSync } from "node:sqlite";
import type { Config } from "../worker/config";
import { localDb } from "../worker/health/store";
import { Home } from "../worker/home";
import { type Row, type SqlValue, Store } from "../worker/store";
import type { Fetch } from "../worker/util";

export const KEY = "k".repeat(40);

export function memoryStore(secret = KEY) {
  const db = new DatabaseSync(":memory:");
  return new Store(
    {
      all(q, ...p: SqlValue[]): Row[] {
        const rows = db.prepare(q).all(...p.map((v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v)));
        return rows.map((r) => {
          const out: Row = {};
          for (const [k, v] of Object.entries(r)) out[k] = v instanceof Uint8Array ? (v.slice().buffer as ArrayBuffer) : (v as SqlValue);
          return out;
        });
      },
    },
    secret,
  );
}

export interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}
type Reply = unknown | Response | ((c: Call) => unknown);

/** Fake upstream. The first route whose key is contained in "METHOD url" answers. */
export function fakeFetch(routes: Record<string, Reply>) {
  const calls: Call[] = [];
  const fn: Fetch = async (url, init = {}) => {
    const call: Call = {
      url,
      method: init.method ?? "GET",
      headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v])),
      body: init.body === undefined ? "" : String(init.body),
    };
    calls.push(call);
    const key = Object.keys(routes).find((k) => `${call.method} ${url}`.includes(k));
    if (!key) return new Response("not found", { status: 404 });
    let r = routes[key];
    if (typeof r === "function") r = await r(call);
    return r instanceof Response ? r.clone() : Response.json(r);
  };
  return { fn, calls, routes };
}

export function makeHome(config: Config, fetcher: Fetch = async () => new Response("", { status: 500 }), garageFetch?: Fetch) {
  const store = memoryStore();
  const clock = { now: Date.parse("2027-06-01T12:00:00Z") };
  const alarm = { at: null as number | null };
  const deps = { config: { APP_ORIGIN: "https://home.example.com", TOKEN_ENCRYPTION_KEY: KEY, ...config }, fetch: fetcher, now: () => clock.now, garageFetch, healthDb: localDb(memoryStore().sql) };
  const home = new Home(deps, store, async (at) => void (alarm.at = at));
  const confirmed = (action: unknown) => home.act("me@example.com", action, home.confirm(action).token);
  return { store, clock, alarm, deps, home, confirmed };
}
