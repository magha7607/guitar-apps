import { useCallback, useEffect, useRef, useState } from "react";
import { setPrefs, toggleMetronome, useBeat, useMedia, useMetroRunning, type Orientation } from "./app/hooks";
import { NAV, NAV_LABEL, hrefFor, parseHash, type Dest, type Route } from "./app/router";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Logo } from "./components/Logo";
import { MetronomeMark } from "./components/MetronomeMark";
import { pluck, setClickVolume, setNoteVolume } from "./audio/engine";
import { metronome } from "./audio/metronome";
import { applyUpdate, onUpdateReady } from "./pwa/update";
import { STORAGE_KEY, TEXT_SIZES, addPracticeTime, loadStore, parseStore, saveStore, type Store, type TextSizePref, type ThemePref } from "./storage/progress";
import { ChordsView } from "./views/ChordsView";
import { CircleView } from "./views/CircleView";
import { ExploreView } from "./views/ExploreView";
import { MetronomeView } from "./views/MetronomeView";
import { PentatonicView } from "./views/PentatonicView";
import { PracticeView } from "./views/PracticeView";
import { ProgressView } from "./views/ProgressView";
import { TabsView } from "./views/TabsView";
import { TrainView } from "./views/TrainView";
import { TunerView } from "./views/TunerView";

const TICK_SECONDS = 15;
const IDLE_LIMIT_MS = 5 * 60 * 1000;

function forcedTheme(): "dark" | "light" | null {
  const value = new URLSearchParams(location.search).get("theme");
  return value === "light" || value === "dark" ? value : null;
}

export default function App() {
  const [store, setStore] = useState<Store>(() => loadStore());
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const [before, setBefore] = useState<Route>({ dest: "explore", param: null });
  const [override, setOverride] = useState(forcedTheme);
  const [saveFailed, setSaveFailed] = useState(false);
  const running = useMetroRunning();
  const mobile = useMedia("(max-width: 760px)");
  const portraitTablet = useMedia("(max-width: 1024px) and (orientation: portrait)");
  const landscape = useMedia("(max-height: 500px) and (orientation: landscape)");
  const systemDark = useMedia("(prefers-color-scheme: dark)");
  const mainRef = useRef<HTMLElement | null>(null);
  const routeRef = useRef(route);
  const { dest, param } = route;
  const { prefs } = store;

  const theme = override ?? (prefs.theme === "system" ? (systemDark ? "dark" : "light") : prefs.theme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0D1014" : "#F3EFE6");
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.textSize = prefs.textSize;
  }, [prefs.textSize]);

  const show = useCallback((next: Route) => {
    const prev = routeRef.current;
    if (prev.dest === next.dest && prev.param === next.param) return;
    if (next.dest === "metronome" && prev.dest !== "metronome") setBefore(prev);
    routeRef.current = next;
    setRoute(next);
  }, []);

  const go = useCallback((next: Dest, nextParam?: string) => {
    const hash = hrefFor(next, nextParam);
    if (location.hash !== hash) location.hash = hash;
    show({ dest: next, param: nextParam ?? null });
  }, [show]);

  useEffect(() => {
    const onHash = () => show(parseHash(location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [show]);

  useEffect(() => {
    setSaveFailed(!saveStore(store));
  }, [store]);

  // Pick up progress written by another tab instead of overwriting it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      const incoming = parseStore(e.newValue);
      if (incoming) setStore(incoming);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    metronome.setBpm(prefs.metroBpm);
    metronome.meter = prefs.metroMeter;
    metronome.accent = prefs.metroAccent;
    setClickVolume(prefs.metroVolume);
    setNoteVolume(prefs.noteVolume);
  }, [prefs.metroBpm, prefs.metroMeter, prefs.metroAccent, prefs.metroVolume, prefs.noteVolume]);

  useEffect(() => {
    metronome.onRamp = (bpm) => setPrefs(setStore, { metroBpm: bpm });
    return () => {
      metronome.onRamp = null;
    };
  }, []);

  // Count practice time only while the app is visible and in use.
  useEffect(() => {
    let lastInput = Date.now();
    const touch = () => {
      lastInput = Date.now();
    };
    window.addEventListener("pointerdown", touch, true);
    window.addEventListener("keydown", touch, true);
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const handsFree = metronome.running || routeRef.current.dest === "practice" || routeRef.current.dest === "tabs" || routeRef.current.dest === "tuner";
      if (!handsFree && Date.now() - lastInput > IDLE_LIMIT_MS) return;
      setStore((prev) => addPracticeTime(prev, TICK_SECONDS));
    }, TICK_SECONDS * 1000);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("pointerdown", touch, true);
      window.removeEventListener("keydown", touch, true);
    };
  }, []);

  useEffect(() => {
    document.title = `${NAV_LABEL[dest]} · Fretboard Trainer`;
    mainRef.current?.scrollTo({ top: 0 });
    document.querySelectorAll<HTMLElement>(".dest, .tabbar").forEach((nav) => {
      const button = nav.querySelector<HTMLElement>("[aria-current='page']");
      if (!button || nav.scrollWidth <= nav.clientWidth) return;
      nav.scrollTo({ left: button.offsetLeft - nav.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2 });
    });
  }, [dest]);

  const orientation: Orientation = prefs.orientation !== "auto"
    ? prefs.orientation
    : landscape ? "horizontal" : mobile || portraitTablet ? "vertical" : "horizontal";

  const play = useCallback((s: number, f: number) => {
    if (prefs.sound) pluck(s, f);
  }, [prefs.sound]);

  const pauseMetro = useCallback(() => metronome.pause(), []);

  const navItems = NAV.map((d) => (
    <button key={d} type="button" aria-current={dest === d ? "page" : undefined} onClick={() => go(d)}>
      {NAV_LABEL[d]}
    </button>
  ));

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>Skip to content</a>
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div className="brand-lockup">
            <strong>Fretboard</strong>
            <span>Studio</span>
          </div>
        </div>
        <nav className="dest" aria-label="Primary">{navItems}</nav>
        <div className="top-actions">
          <div className={`metro-chip ${running ? "running" : ""}`}>
            <button type="button" className="quiet metro-bpm" onClick={() => go("metronome")}>
              <MetronomeMark />{" "}
              <b>{prefs.metroBpm}</b><span className="sr-only"> BPM, open settings</span>
            </button>
            <BeatDots meter={prefs.metroMeter} />
            <button type="button" className="quiet metro-toggle" onClick={toggleMetronome} aria-label={running ? "Pause metronome" : "Play metronome"}>{running ? "Pause" : "Play"}</button>
          </div>
          <div className="header-sub">
            <button type="button" className="icon-btn sound-btn" onClick={() => setPrefs(setStore, { sound: !prefs.sound })}>
              <SoundIcon on={prefs.sound} />
              <span className="sound-label">{prefs.sound ? "Sound on" : "Sound off"}</span>
            </button>
            <label className="text-size">
              <span>Text size</span>
              <select value={prefs.textSize} onChange={(event) => setPrefs(setStore, { textSize: event.target.value as TextSizePref })}>
                {TEXT_SIZES.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
            <ThemeSwitch value={override ?? prefs.theme} onChange={(next) => {
              if (override) {
                const url = new URL(location.href);
                url.searchParams.delete("theme");
                history.replaceState(null, "", url);
                setOverride(null);
              }
              setPrefs(setStore, { theme: next });
            }} />
          </div>
        </div>
      </header>

      <main ref={mainRef} id="main" tabIndex={-1} className={`stage ${dest === "explore" || dest === "train" ? "fixed" : "scroll"}`}>
        <UpdateBanner />
        {saveFailed ? <p className="banner" role="alert">This browser is blocking storage, so progress will not be saved.</p> : null}
        <ErrorBoundary key={dest}>
          {dest === "explore" ? <ExploreView store={store} setStore={setStore} orientation={orientation} play={play} /> : null}
          {dest === "train" ? <TrainView key={param ?? ""} store={store} setStore={setStore} orientation={orientation} play={play} mobile={mobile} drillWeak={param === "weak"} /> : null}
          {dest === "practice" ? <PracticeView store={store} setStore={setStore} orientation={orientation} play={play} param={param} /> : null}
          {dest === "tuner" ? <TunerView store={store} metroRunning={running} onPauseMetro={pauseMetro} initialTuning={param} /> : null}
          {dest === "scales" ? <PentatonicView store={store} setStore={setStore} orientation={orientation} running={running} /> : null}
          {dest === "chords" ? <ChordsView store={store} orientation={orientation} focusId={param} /> : null}
          {dest === "circle" ? <CircleView store={store} setStore={setStore} orientation={orientation} running={running} onOpenChord={(id) => go("chords", id)} /> : null}
          {dest === "tabs" ? <TabsView store={store} setStore={setStore} running={running} /> : null}
          {dest === "progress" ? <ProgressView store={store} setStore={setStore} onContinue={() => go(store.lastPractice?.dest === "practice" ? "practice" : "train")} /> : null}
          {dest === "metronome" ? <MetronomeView store={store} setStore={setStore} onClose={() => go(before.dest, before.param ?? undefined)} /> : null}
        </ErrorBoundary>
      </main>

      <nav className="tabbar" aria-label="Primary">{navItems}</nav>
    </div>
  );
}

function BeatDots({ meter }: { meter: number }) {
  const beat = useBeat();
  return (
    <span className="beats" aria-hidden="true">
      {Array.from({ length: meter }, (_, i) => (
        <i key={i} className={beat === i + 1 ? "on" : ""} />
      ))}
    </span>
  );
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg className="sound-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {on ? <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="m16 9.5 5 5m0-5-5 5" />}
    </svg>
  );
}

function UpdateBanner() {
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => onUpdateReady(setReady), []);
  if (!ready || hidden) return null;
  return (
    <div className="banner update-banner" role="status">
      <span>A new version is ready.</span>
      <button type="button" className="primary" onClick={applyUpdate}>Update</button>
      <button type="button" className="quiet" onClick={() => setHidden(true)}>Later</button>
    </div>
  );
}

const THEME_LABEL: Record<ThemePref, string> = { system: "Auto", dark: "Dark", light: "Light" };

function ThemeSwitch({ value, onChange }: { value: ThemePref; onChange: (v: ThemePref) => void }) {
  const next = value === "dark" ? "light" : value === "light" ? "system" : "dark";
  return (
    <button type="button" className="icon-btn theme-btn" onClick={() => onChange(next)} aria-label={`${THEME_LABEL[value]} theme. Switch to ${THEME_LABEL[next]}.`}>
      {THEME_LABEL[value]}
    </button>
  );
}
