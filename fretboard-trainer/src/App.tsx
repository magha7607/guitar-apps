import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { FilterSheet } from "./components/FilterSheet";
import { Logo } from "./components/Logo";
import { MetronomeIcon } from "./components/MetronomeMark";
import { NavIcon } from "./components/NavIcon";
import { Field } from "./components/NeckControls";
import { Chip, ChipGroup, ShareButton } from "./components/ui";
import { pluck, pluckHz, setClickVolume, setNoteVolume } from "./audio/engine";
import { metronome } from "./audio/metronome";
import { toggleMetronome, useBeat, useMedia, useMetroRunning, usePrefs, useWakeLock, type Orientation } from "./hooks";
import { freqOf } from "./music/theory";
import { updates } from "./pwa/updates";
import { MORE_NAV, NAV, NAV_LABEL, TAB_NAV, hrefFor, parseHash, type Dest, type Route } from "./router";
import { appShare } from "./share";
import { ExploreView } from "./views/ExploreView";
import { TrainView } from "./views/TrainView";
import { STORE_KEY, TEXT_SIZES, addPracticeTime, loadStore, migrateStore, saveStore, type Prefs, type Store, type TextSizePref, type ThemePref } from "./storage/progress";

/** Loads a screen on demand. If its file is gone after a deploy, reload once to pick up the new build. */
function screen<P>(load: () => Promise<ComponentType<P>>) {
  const View = lazy(async () => {
    try {
      const component = await load();
      try { sessionStorage.removeItem("ft-reloaded"); } catch { /* storage blocked */ }
      return { default: component };
    } catch (error) {
      try {
        if (!sessionStorage.getItem("ft-reloaded") && navigator.onLine) {
          sessionStorage.setItem("ft-reloaded", "1");
          location.reload();
          return new Promise<never>(() => undefined);
        }
      } catch { /* storage blocked */ }
      throw error;
    }
  });
  return { View, load };
}

const SCREENS = {
  practice: screen(() => import("./views/PracticeView").then((m) => m.PracticeView)),
  tuner: screen(() => import("./views/TunerView").then((m) => m.TunerView)),
  scales: screen(() => import("./views/PentatonicView").then((m) => m.PentatonicView)),
  chords: screen(() => import("./views/ChordsView").then((m) => m.ChordsView)),
  circle: screen(() => import("./views/CircleView").then((m) => m.CircleView)),
  tabs: screen(() => import("./views/TabsView").then((m) => m.TabsView)),
  progress: screen(() => import("./views/ProgressView").then((m) => m.ProgressView)),
  metronome: screen(() => import("./views/MetronomeView").then((m) => m.MetronomeView)),
};
const PracticeView = SCREENS.practice.View;
const TunerView = SCREENS.tuner.View;
const PentatonicView = SCREENS.scales.View;
const CircleView = SCREENS.circle.View;
const ChordsView = SCREENS.chords.View;
const TabsView = SCREENS.tabs.View;
const ProgressView = SCREENS.progress.View;
const MetronomeView = SCREENS.metronome.View;

class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="panel stack" role="alert">
        <h1>This screen didn't load</h1>
        <p className="stats">Your progress is safe. Reload to try again.</p>
        <div><button type="button" className="primary" onClick={() => location.reload()}>Reload</button></div>
      </div>
    );
  }
}

const TICK_SECONDS = 15;
const IDLE_LIMIT_MS = 15 * 60 * 1000;

export default function App() {
  const [store, setStore] = useState<Store>(() => loadStore());
  const setPrefs = usePrefs(setStore);
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const [sheet, setSheet] = useState(false);
  const [menu, setMenu] = useState<"settings" | "more" | null>(null);
  const settings = menu === "settings";
  const setSettings = (open: boolean) => setMenu(open ? "settings" : null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [themeParam, setThemeParam] = useState(() => new URLSearchParams(location.search).get("theme"));
  const before = useRef<Route>({ dest: "explore", param: null });
  const stage = useRef<HTMLElement>(null);
  const running = useMetroRunning();
  const applyUpdate = useSyncExternalStore(updates.subscribe, updates.get);
  const mobile = useMedia("(max-width: 760px)");
  const portraitTablet = useMedia("(max-width: 1024px) and (orientation: portrait)");
  const landscape = useMedia("(max-height: 500px) and (orientation: landscape)");
  const systemDark = useMedia("(prefers-color-scheme: dark)");
  const { dest, param } = route;
  const prefs = store.prefs;
  useWakeLock(running);

  const theme: "dark" | "light" =
    themeParam === "light" || themeParam === "dark" ? themeParam : prefs.theme === "system" ? (systemDark ? "dark" : "light") : prefs.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0D1014" : "#F3EFE6");
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.textSize = prefs.textSize;
  }, [prefs.textSize]);

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash(location.hash));
      setSheet(false);
      setSettings(false);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    setSaveFailed(!saveStore(store));
  }, [store]);

  // Another open tab saved progress; adopt it so this tab doesn't overwrite it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORE_KEY || !e.newValue) return;
      try {
        setStore(migrateStore(JSON.parse(e.newValue)));
      } catch { /* ignore unreadable writes */ }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    metronome.setBpm(prefs.metroBpm);
    metronome.meter = prefs.metroMeter;
    metronome.accent = prefs.metroAccent;
    metronome.subdivision = prefs.metroSubdivision;
    metronome.trainer = prefs.trainerOn ? { step: prefs.trainerStep, everyBars: prefs.trainerBars, target: prefs.trainerTarget } : null;
    setClickVolume(prefs.metroVolume);
    setNoteVolume(prefs.noteVolume);
  }, [prefs]);

  useEffect(() => {
    const off = metronome.onTempo((bpm) => setPrefs({ metroBpm: bpm }));
    return () => {
      off();
    };
  }, [setPrefs]);

  // Count practice time only while the app is visible and in use.
  useEffect(() => {
    let lastInput = Date.now();
    const seen = () => (lastInput = Date.now());
    const events = ["pointerdown", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, seen, { passive: true }));
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (!metronome.running && Date.now() - lastInput > IDLE_LIMIT_MS) return;
      setStore((prev) => addPracticeTime(prev, TICK_SECONDS));
    }, TICK_SECONDS * 1000);
    return () => {
      window.clearInterval(id);
      events.forEach((e) => window.removeEventListener(e, seen));
    };
  }, []);

  // Fetch the other screens once the first one is up.
  useEffect(() => {
    const id = window.setTimeout(() => Object.values(SCREENS).forEach((s) => s.load().catch(() => undefined)), 1500);
    return () => window.clearTimeout(id);
  }, []);

  const go = (next: Dest) => {
    if (next === "metronome" && dest !== "metronome") before.current = parseHash(location.hash);
    location.hash = hrefFor(next);
    setRoute({ dest: next, param: null });
    setSheet(false);
    setSettings(false);
  };

  useEffect(() => {
    document.title = dest === "explore" ? "Fretboard Trainer" : `${NAV_LABEL[dest]} · Fretboard Trainer`;
    if (stage.current) stage.current.scrollTop = 0;
    const link = document.querySelector<HTMLElement>(".dest [aria-current='page']");
    const bar = link?.parentElement;
    if (link && bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = link.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2;
  }, [dest]);

  const orientation: Orientation =
    prefs.orientation !== "auto" ? prefs.orientation : landscape ? "horizontal" : mobile || portraitTablet ? "vertical" : "horizontal";

  const play = useCallback((s: number, f: number) => {
    if (prefs.sound) pluck(s, f);
  }, [prefs.sound]);
  const playNeck = useCallback((s: number, f: number) => {
    if (!prefs.sound) return;
    if (prefs.halfStepDown) pluckHz(freqOf(s, f - 1), s < 2);
    else pluck(s, f);
  }, [prefs.sound, prefs.halfStepDown]);

  const setTheme = (value: ThemePref) => {
    setThemeParam(null);
    setPrefs({ theme: value });
  };

  const onNav = (d: Dest) => {
    setSheet(false);
    setMenu(null);
    if (d === "metronome" && dest !== "metronome") before.current = parseHash(location.hash);
    if (dest === d) stage.current?.scrollTo({ top: 0, behavior: "smooth" });
  };
  const inMore = !(TAB_NAV as readonly string[]).includes(dest);
  const neck = { store, setStore, orientation, play: playNeck, sheet, setSheet };
  const fixed = dest === "explore" || dest === "train";

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); stage.current?.focus(); }}>Skip to content</a>
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div className="brand-lockup">
            <strong>Fretboard</strong>
            <span>Studio</span>
          </div>
        </div>
        <nav className="dest" aria-label="Primary">
          {NAV.map((d) => <a key={d} href={hrefFor(d)} aria-current={dest === d ? "page" : undefined} onClick={() => onNav(d)}>{NAV_LABEL[d]}</a>)}
        </nav>
        <div className="top-actions">
          <div className={`metro-chip ${running ? "running" : ""}`}>
            <button type="button" className="quiet metro-bpm" onClick={() => go("metronome")} aria-label={`Metronome, ${prefs.metroBpm} BPM. Open controls`}>
              <MetronomeIcon />
              <b>{prefs.metroBpm}</b>
            </button>
            <BeatDots meter={prefs.metroMeter} />
            <button type="button" className="quiet metro-toggle" onClick={toggleMetronome} aria-label={running ? "Pause metronome" : "Play metronome"}>
              <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                {running ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" /> : <path d="M8 5.2v13.6a.6.6 0 0 0 .9.5l10.6-6.8a.6.6 0 0 0 0-1L8.9 4.7a.6.6 0 0 0-.9.5z" fill="currentColor" />}
              </svg>
              <span className="wide-only">{running ? "Pause" : "Play"}</span>
            </button>
          </div>
          <button type="button" className="icon-btn sound-btn" aria-label={prefs.sound ? "Sound on" : "Sound off"} title={prefs.sound ? "Sound on" : "Sound off"} onClick={() => setPrefs({ sound: !prefs.sound })}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
              <path d={prefs.sound ? "M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" : "m16 9.5 5 5m0-5-5 5"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span className="wide-only">{prefs.sound ? "Sound on" : "Sound off"}</span>
          </button>
          <ShareButton compact label="Share Fretboard Trainer" payload={appShare} />
          <button type="button" className="icon-btn" aria-label="Settings" aria-haspopup="dialog" aria-expanded={settings} onClick={() => { setSheet(false); setSettings(true); }}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h9m4 0h3M4 17h3m4 0h9" /><circle cx="15" cy="7" r="2.2" /><circle cx="9" cy="17" r="2.2" />
            </svg><span className="wide-only">Settings</span>
          </button>
        </div>
      </header>

      <main id="main" ref={stage} tabIndex={-1} className={`stage ${fixed ? "fixed" : "scroll"}`}>
        {saveFailed ? <p className="notice" role="alert">This browser isn't saving progress. Check private browsing or storage settings.</p> : null}
        <ScreenBoundary key={dest}>
          <Suspense fallback={<p className="stats loading" role="status">Loading…</p>}>
            {dest === "explore" ? <ExploreView {...neck} /> : null}
            {dest === "train" ? <TrainView {...neck} mobile={mobile} drill={param === "weak"} /> : null}
            {dest === "practice" ? <PracticeView store={store} setStore={setStore} orientation={orientation} play={play} initial={param} /> : null}
            {dest === "tuner" ? <TunerView store={store} initial={param} /> : null}
            {dest === "scales" ? <PentatonicView store={store} setStore={setStore} orientation={orientation} running={running} initial={param} /> : null}
            {dest === "chords" ? <ChordsView store={store} orientation={orientation} focusId={param} /> : null}
            {dest === "circle" ? <CircleView store={store} setStore={setStore} orientation={orientation} running={running} onOpenChord={(id) => { location.hash = hrefFor("chords", id); }} /> : null}
            {dest === "tabs" ? <TabsView store={store} setStore={setStore} running={running} initial={param} /> : null}
            {dest === "progress" ? <ProgressView store={store} setStore={setStore} onContinue={() => go(store.lastPractice?.dest === "practice" ? "practice" : "train")} /> : null}
            {dest === "metronome" ? <MetronomeView store={store} setStore={setStore} onClose={() => { location.hash = hrefFor(before.current.dest, before.current.param); }} /> : null}
          </Suspense>
        </ScreenBoundary>
      </main>

      <nav className="tabbar" aria-label="Primary">
        {TAB_NAV.map((d) => (
          <a key={d} href={hrefFor(d)} aria-current={dest === d ? "page" : undefined} onClick={() => onNav(d)}><NavIcon name={d} /><span>{NAV_LABEL[d]}</span></a>
        ))}
        <button type="button" className={inMore ? "current" : ""} aria-haspopup="dialog" aria-expanded={menu === "more"} aria-label={inMore ? `${NAV_LABEL[dest]}, more screens` : "More screens"} onClick={() => { setSheet(false); setMenu("more"); }}>
          <NavIcon name={inMore ? dest : "more"} /><span>{inMore ? NAV_LABEL[dest] : "More"}</span>
        </button>
      </nav>

      {applyUpdate ? (
        <div className="update-bar" role="status">
          <span>A new version is ready.</span>
          <button type="button" className="primary" onClick={applyUpdate}>Update</button>
          <button type="button" className="quiet" onClick={() => updates.set(null)}>Later</button>
        </div>
      ) : null}

      <FilterSheet id="more-sheet" title="More" done="Close" open={menu === "more"} onApply={() => setMenu(null)}>
        <nav className="more-grid" aria-label="More screens">
          {MORE_NAV.map((item) => (
            <a key={item.dest} href={hrefFor(item.dest)} aria-current={dest === item.dest ? "page" : undefined} onClick={() => onNav(item.dest)}>
              <NavIcon name={item.dest} />
              <span><b>{NAV_LABEL[item.dest]}</b><small>{item.hint}</small></span>
            </a>
          ))}
        </nav>
        <div className="more-share"><ShareButton label="Share Fretboard Trainer" payload={appShare} /></div>
      </FilterSheet>

      <FilterSheet id="settings-sheet" title="Settings" done="Done" open={settings} onApply={() => setSettings(false)}>
        <Settings prefs={prefs} setPrefs={setPrefs} setTheme={setTheme} />
      </FilterSheet>
    </div>
  );
}

function BeatDots({ meter }: { meter: number }) {
  const beat = useBeat();
  return (
    <span className="beats" aria-hidden="true">
      {Array.from({ length: meter }, (_, i) => <i key={i} className={beat === i + 1 ? "on" : ""} />)}
    </span>
  );
}

const THEMES: [ThemePref, string][] = [["dark", "Dark"], ["light", "Light"], ["system", "Auto"]];

function Settings({ prefs, setPrefs, setTheme }: { prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; setTheme: (t: ThemePref) => void }) {
  return (
    <>
      <Field label="Text size">
        <ChipGroup label="Text size">
          {TEXT_SIZES.map((t) => <Chip key={t.id} on={prefs.textSize === t.id} onClick={() => setPrefs({ textSize: t.id as TextSizePref })}>{t.label}</Chip>)}
        </ChipGroup>
      </Field>
      <Field label="Theme">
        <ChipGroup label="Theme">
          {THEMES.map(([id, label]) => <Chip key={id} on={prefs.theme === id} onClick={() => setTheme(id)}>{label}</Chip>)}
        </ChipGroup>
      </Field>
      <Field label="Sound and feel">
        <ChipGroup label="Sound and feel">
          <Chip on={prefs.sound} onClick={() => setPrefs({ sound: !prefs.sound })}>Note sounds</Chip>
          {"vibrate" in navigator ? <Chip on={prefs.haptics} onClick={() => setPrefs({ haptics: !prefs.haptics })}>Vibration</Chip> : null}
        </ChipGroup>
        <label className="slider stats">
          Note volume
          <input type="range" min={0.1} max={1} step={0.05} value={prefs.noteVolume} aria-valuetext={`${Math.round(prefs.noteVolume * 100)}%`} onChange={(e) => setPrefs({ noteVolume: Number(e.target.value) })} />
        </label>
      </Field>
      <div className="more-share"><ShareButton label="Share Fretboard Trainer" payload={appShare} /></div>
    </>
  );
}
