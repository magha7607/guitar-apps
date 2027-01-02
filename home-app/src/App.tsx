import { useCallback, useEffect, useRef, useState } from "react";
import { type Action, type ActionResult, type HealthState, type HomeState, needsConfirmation } from "../shared/types";
import { ApiError, get, message, post } from "./api";
import { Icon } from "./icons";
import { Activity } from "./screens/Activity";
import { CameraDetail, Cameras } from "./screens/Cameras";
import { Climate } from "./screens/Climate";
import { Dashboard } from "./screens/Dashboard";
import { GarageScreen } from "./screens/Garage";
import { Health } from "./screens/Health";
import { Settings } from "./screens/Settings";
import { Water } from "./screens/Water";
import { type Ask, Ctx, Sheet } from "./ui";

const NAV: [string, string, string][] = [
  ["", "Home", "home"], ["climate", "Climate", "thermo"], ["cameras", "Cameras", "camera"],
  ["water", "Water", "drop"], ["garage", "Garage", "garage"], ["health", "Health", "heart"],
];

function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, "");
  const [hash, setHash] = useState(read);
  useEffect(() => {
    const on = () => {
      setHash(read());
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const [path, query = ""] = hash.split("?");
  return { parts: path.split("/").map(decodeURIComponent), query: new URLSearchParams(query) };
}

export function App() {
  const { parts, query } = useRoute();
  const [page, ...rest] = parts;
  const [state, setState] = useState<HomeState | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<(Ask & { done: (ok: boolean) => void }) | null>(null);
  const [note, setNote] = useState<{ msg: string; bad: boolean } | null>(null);
  const [health, setHealth] = useState<HealthState | null>(null);
  const [healthError, setHealthError] = useState("");
  const [tick, setTick] = useState(Date.now());
  const skew = useRef(0);
  const seq = useRef(0);
  const timer = useRef<number>(0);

  const accept = (s: HomeState) => {
    skew.current = s.now - Date.now();
    setTick(Date.now());
    setState(s);
    setError(null);
  };
  const toast = useCallback((msg: string, bad = false) => {
    setNote({ msg, bad });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNote(null), bad ? 6000 : 3000);
  }, []);
  const load = useCallback(async (force = false) => {
    const mine = ++seq.current;
    try {
      const s = await get<HomeState>(`/api/state${force ? "?refresh=1" : ""}`);
      if (mine === seq.current) accept(s);
    } catch (e) {
      if (mine === seq.current) setError(e instanceof ApiError ? e : new ApiError(message(e)));
    }
  }, []);
  const loadHealth = useCallback(async () => {
    try {
      setHealth(await get<HealthState>("/api/health"));
      setHealthError("");
    } catch (e) {
      setHealthError(message(e));
    }
  }, []);

  const moving = state?.garage?.state === "opening" || state?.garage?.state === "closing";
  const every = moving ? 1000 : page === "garage" && state?.garage ? 5000 : state?.water?.on ? 10000 : 30000;
  useEffect(() => {
    void load();
    void loadHealth();
    const vis = () => {
      if (document.visibilityState === "visible") {
        void load();
        void loadHealth();
      }
    };
    document.addEventListener("visibilitychange", vis);
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      clearInterval(t);
    };
  }, [load, loadHealth]);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && void load(), every);
    return () => clearInterval(t);
  }, [every, load]);

  const act = async (action: Action, prompt?: Ask) => {
    let token: string | undefined;
    try {
      if (needsConfirmation(action)) {
        const ok = await new Promise<boolean>((done) => setAsk({ ...(prompt ?? { title: "Are you sure?", body: "", yes: "Confirm" }), done }));
        setAsk(null);
        if (!ok) return null;
        setBusy(true);
        token = (await post<{ token: string }>("/api/confirm", { action })).token;
      }
      setBusy(true);
      seq.current++;
      const res = await post<ActionResult>("/api/action", { action, token });
      seq.current++;
      const { newToken: _, ...s } = res;
      accept(s);
      if (action.type.startsWith("health.") || action.type === "demo.reset") await loadHealth();
      return res;
    } catch (e) {
      toast(message(e), true);
      void load();
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (!state) {
    return (
      <div className="splash">
        <img src="/favicon.svg" alt="" width="72" height="72" />
        {error ? (
          <>
            <p>{error.message}</p>
            <button className="btn primary" onClick={() => (error.code === "signed_out" ? location.reload() : void load())}>{error.code === "signed_out" ? "Sign in" : "Try again"}</button>
          </>
        ) : <p className="muted" role="status">Loading…</p>}
      </div>
    );
  }

  const screen = (() => {
    switch (page) {
      case "climate": return <Climate />;
      case "cameras": return rest[1] ? <CameraDetail key={rest.join("/")} provider={rest[0]} id={rest[1]} /> : <Cameras />;
      case "water": return <Water />;
      case "garage": return <GarageScreen />;
      case "health": return <Health />;
      case "activity": return <Activity />;
      case "settings": return <Settings nest={query.get("nest")} />;
      default: return <Dashboard />;
    }
  })();
  const link = ([to, label, icon]: [string, string, string], extra = "") => (
    <a key={to} href={`#/${to}`} className={extra} aria-current={page === to ? "page" : undefined}><Icon name={icon} /><span>{label}</span></a>
  );

  return (
    <Ctx.Provider value={{ state, now: tick + skew.current, busy, act, refresh: () => load(true), toast, health, healthError, loadHealth }}>
      <div className="shell">
        <nav className="nav" aria-label="Main">
          <div className="brand"><img src="/favicon.svg" alt="" width="36" height="36" />Home</div>
          {NAV.map((n) => link(n))}
          <div className="nav-gap" />
          {link(["activity", "Activity log", "list"], "wide-only")}
          {link(["settings", "Settings", "settings"], "wide-only")}
        </nav>
        <main>
          {error && (
            <div className="notice" role="alert">
              <Icon name="alert" /><p className="grow">{error.message}</p>
              {error.code === "signed_out" && <button className="btn small" onClick={() => location.reload()}>Sign in</button>}
            </div>
          )}
          {screen}
        </main>
      </div>
      {note && <div className={`toast ${note.bad ? "bad" : ""}`} role={note.bad ? "alert" : "status"}>{note.msg}</div>}
      {ask && (
        <Sheet title={ask.title} onClose={() => ask.done(false)}>
          <p className="confirm-body">{ask.body}</p>
          <div className="stack">
            <button className={`btn big ${ask.danger ? "danger" : "primary"}`} onClick={() => ask.done(true)}>{ask.yes}</button>
            <button className="btn big" onClick={() => ask.done(false)}>Cancel</button>
          </div>
        </Sheet>
      )}
    </Ctx.Provider>
  );
}
