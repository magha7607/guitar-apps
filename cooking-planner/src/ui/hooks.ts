import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { parseRoute, routeHash, type Dest, type Route } from "../lib/route";
import { isoDate } from "../lib/time";
import type { Notify } from "./common";

/** Today's date, refreshed when an installed app comes back after midnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => isoDate(new Date()));
  useEffect(() => {
    const check = () => setToday(isoDate(new Date()));
    const id = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
    };
  }, []);
  return today;
}

export interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

export function useToast(): [Toast | null, Notify, () => void] {
  const [toast, setToast] = useState<Toast | null>(null);
  const counter = useRef(0);
  const notify = useCallback<Notify>((message, action) => setToast({ id: ++counter.current, message, action }), []);
  const dismiss = useCallback(() => setToast(null), []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.action ? 6000 : 2600);
    return () => window.clearTimeout(id);
  }, [toast]);
  return [toast, notify, dismiss];
}

export type Go = (dest: Dest, id?: string, opts?: { servings?: number; date?: string }) => void;

function currentHash(): string {
  return location.hash || "#/tonight";
}

/** Sheets sit over the screen beneath them, so they share its scroll position. */
export function screenUnder(route: Route, from: Route | null): Dest {
  if (route.dest === "add-store") return "shop";
  if (route.dest !== "plan") return route.dest;
  return from && (from.dest === "week" || from.dest === "shop") ? from.dest : "tonight";
}

function screenKey(route: Route, from: Route | null): string {
  if (route.dest === "plan") return `${screenUnder(route, from)}/`;
  if (route.dest === "add-store") return "shop";
  return `${route.dest}/${route.id ?? ""}`;
}

export function useRouter() {
  const [state, setState] = useState<{ route: Route; from: Route | null }>(() => ({ route: parseRoute(location.hash), from: null }));
  const stack = useRef<string[]>([currentHash()]);
  const replacing = useRef(false);
  const scrolls = useRef(new Map<string, number>());
  const key = screenKey(state.route, state.from);

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const onHash = () => {
      const next = currentHash();
      const s = stack.current;
      if (replacing.current) {
        replacing.current = false;
        s[s.length - 1] = next;
        if (s.length > 1 && s[s.length - 2] === next) s.pop();
      } else if (s.length > 1 && s[s.length - 2] === next) {
        s.pop();
      } else if (s[s.length - 1] !== next) {
        s.push(next);
      }
      const prev = s[s.length - 2];
      setState({ route: parseRoute(next), from: prev ? parseRoute(prev) : null });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useLayoutEffect(() => {
    const restore = !key.startsWith("cook/") && !/^recipes\/.+/.test(key);
    window.scrollTo(0, restore ? scrolls.current.get(key) ?? 0 : 0);
    const onScroll = () => scrolls.current.set(key, window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [key]);

  const go = useCallback<Go>((dest, id, opts) => {
    const hash = routeHash(dest, id, opts);
    if (hash === currentHash()) return;
    if (dest !== "plan" && dest !== "add-store") scrolls.current.delete(screenKey(parseRoute(hash), null));
    location.hash = hash;
  }, []);

  /** Swap the current entry, so Back does not reopen a finished sheet. */
  const replace = useCallback<Go>((dest, id, opts) => {
    const hash = routeHash(dest, id, opts);
    if (hash === currentHash()) return;
    replacing.current = true;
    scrolls.current.delete(screenKey(parseRoute(hash), null));
    location.replace(hash);
  }, []);

  const back = useCallback((fallback: Dest) => {
    if (stack.current.length > 1) history.back();
    else replace(fallback);
  }, [replace]);

  return { route: state.route, from: state.from, go, replace, back };
}
