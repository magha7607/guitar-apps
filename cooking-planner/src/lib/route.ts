import { clampServings } from "./share";
import { isValidISODate } from "./time";

export type Dest = "tonight" | "week" | "shop" | "recipes" | "settings" | "cook" | "plan" | "add-store" | "menu";

export interface Route {
  dest: Dest;
  id: string | null;
  servings: number | null;
  date: string | null;
  shared: boolean;
}

const SIMPLE: Dest[] = ["tonight", "week", "shop", "settings", "plan", "add-store"];

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#\/?/, "");
  const q = raw.indexOf("?");
  const path = q < 0 ? raw : raw.slice(0, q);
  const params = new URLSearchParams(q < 0 ? "" : raw.slice(q + 1));
  const [head = "", rawId] = path.split("/");
  const id = rawId ? decode(rawId) : null;
  const date = params.get("d");
  const route: Route = {
    dest: "tonight",
    id: null,
    servings: clampServings(params.get("s")),
    date: isValidISODate(date) ? date : null,
    shared: params.get("shared") === "1",
  };
  if (SIMPLE.includes(head as Dest)) return { ...route, dest: head as Dest };
  if (head === "recipes" || head === "cook") return { ...route, dest: head, id };
  if (head === "recipe" && id) return { ...route, dest: "recipes", id };
  if (head === "menu" && id) return { ...route, dest: "menu", id };
  return route;
}

export function routeHash(dest: Dest, id?: string, opts: { servings?: number; date?: string } = {}): string {
  const params = new URLSearchParams();
  if (opts.servings) params.set("s", String(opts.servings));
  if (opts.date) params.set("d", opts.date);
  const query = params.toString();
  return `#/${dest}${id ? `/${encodeURIComponent(id)}` : ""}${query ? `?${query}` : ""}`;
}
