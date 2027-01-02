"use client";

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { PathView, type Track } from "@/components/PathView";
import { plural } from "@/components/basics";
import { setSoundOn, unlockAudio } from "@/lib/audio";
import type { Lesson } from "@/lib/exercises";
import { activeStreak, emptyExtras, emptyProgress, levelForXp, rollDay, todayStamp, type Progress } from "@/lib/progress";
import { createSync, type SyncStatus } from "@/lib/sync";

const Loading = () => <p className="muted center pad" role="status">Loading…</p>;
const loadPlayer = () => import("@/components/LessonPlayer");
const loadPractice = () => import("@/components/PracticeView");
const loadYou = () => import("@/components/YouView");
const LessonPlayer = lazy(loadPlayer);
const PracticeView = lazy(loadPractice);
const YouView = lazy(loadYou);
const loadIntermediate = () => import("@/lib/intermediate");

type Tab = "path" | "practice" | "you";
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "path", label: "Path", icon: "M6 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8 19h8a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h8" },
  { id: "practice", label: "Practice", icon: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" },
  { id: "you", label: "You", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0" },
];

const normalize = (p: Progress): Progress => ({ ...p, extras: { ...emptyExtras(), ...p.extras } });

async function request(init?: RequestInit): Promise<Progress> {
  const res = await fetch("/api/progress", { cache: "no-store", ...init });
  if (!res.ok) throw Object.assign(new Error("request failed"), { status: res.status });
  return normalize((await res.json()) as Progress);
}

export function GuitarApp() {
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [load, setLoad] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [guest, setGuest] = useState(false);
  const guestRef = useRef(false);
  const [openFailed, setOpenFailed] = useState(false);
  const opening = useRef(0);
  const [sync, setSyncStatus] = useState<SyncStatus>("idle");
  const [tab, setTab] = useState<Tab>("path");
  const [track, setTrack] = useState<Track>("main");
  const [open, setOpen] = useState<{ lesson: Lesson; key: number } | null>(null);
  const [today, setToday] = useState("");
  const latest = useRef(progress);
  const opener = useRef<HTMLElement | null>(null);

  const apply = useCallback((p: Progress) => {
    latest.current = p;
    setSoundOn(p.soundOn);
    setProgress(p);
  }, []);

  const queue = useRef<ReturnType<typeof createSync> | null>(null);
  queue.current ??= createSync(
    async (p) => {
      if (!guestRef.current) return request({ method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
      // Guests have no account to save to, so progress lasts only for this visit.
      const { badgesFor } = await import("@/lib/merge");
      return { ...p, badges: badgesFor(p) };
    },
    apply,
    setSyncStatus,
  );

  const update = useCallback((change: (p: Progress) => Progress) => {
    const next = change(rollDay(latest.current, todayStamp()));
    apply(next);
    return queue.current!.save(next);
  }, [apply]);
  const retrySave = useCallback(() => void queue.current!.retry(), []);

  const fetchProgress = useCallback(async () => {
    setLoad("loading");
    try {
      apply(await request());
      setLoad("ready");
    } catch (e) {
      setLoad((e as { status?: number }).status === 401 ? "signed-out" : "error");
    }
  }, [apply]);

  useEffect(() => {
    const unlock = () => void unlockAudio();
    window.addEventListener("click", unlock, { once: true });
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    try {
      if (localStorage.getItem("fret-path-track") === "advanced") setTrack("advanced");
    } catch { /* storage unavailable */ }
    setToday(todayStamp());
    void fetchProgress();
    const refresh = () => {
      setToday(todayStamp());
      if (document.visibilityState === "visible") void queue.current!.retry();
    };
    const online = () => void queue.current!.retry();
    const warn = (e: BeforeUnloadEvent) => { if (queue.current!.hasPending()) e.preventDefault(); };
    const clock = setInterval(() => setToday(todayStamp()), 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", warn);
    return () => {
      clearInterval(clock);
      window.removeEventListener("click", unlock);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", warn);
    };
  }, [fetchProgress]);

  useEffect(() => {
    if (load !== "ready") return;
    // Fetch the other screens early so switching tabs is instant.
    const t = setTimeout(() => void Promise.all([loadPlayer(), loadPractice(), loadYou(), loadIntermediate()]).catch(() => undefined), 800);
    return () => clearTimeout(t);
  }, [load]);

  const chooseTrack = (t: Track) => {
    setTrack(t);
    try { localStorage.setItem("fret-path-track", t); } catch { /* storage unavailable */ }
  };

  const openLesson = useCallback(async (lesson: Lesson) => {
    if (!document.querySelector(".lesson")) opener.current = document.activeElement as HTMLElement | null;
    void unlockAudio();
    const ticket = ++opening.current;
    setOpenFailed(false);
    let full: Lesson | undefined = lesson;
    if (lesson.exercises.length === 0 && !lesson.mode) {
      full = await loadIntermediate().then((m) => m.intermediateLesson(lesson.id), () => undefined);
      if (ticket !== opening.current) return;
      if (!full) {
        setOpen(null);
        setOpenFailed(true);
        return;
      }
    }
    const ready = full;
    setOpen((cur) => ({ lesson: ready, key: (cur?.key ?? 0) + 1 }));
  }, []);

  const closeLesson = useCallback(() => {
    opening.current++;
    setOpen(null);
    setToday(todayStamp());
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : document.getElementById("main"))?.focus({ preventScroll: true }));
  }, []);

  if (load !== "ready") {
    return (
      <main className="app center-screen">
        <h1 className="brand">Fret Path</h1>
        {load === "loading" && <p className="muted" role="status">Loading your path…</p>}
        {load === "error" && (
          <div className="card stack" role="alert">
            <h2>We couldn't load your progress</h2>
            <p className="muted">Your saved progress is safe. Check your connection and try again.</p>
            <button className="primary" onClick={() => void fetchProgress()}>Try again</button>
          </div>
        )}
        {load === "signed-out" && (
          <div className="card stack" role="alert">
            <h2>You're signed out</h2>
            <p className="muted">Saving progress needs a signed-in account. You can still practice as a guest for this visit.</p>
            <button className="primary" onClick={() => { guestRef.current = true; setGuest(true); setLoad("ready"); }}>Practice as a guest</button>
            <button className="ghost wide" onClick={() => window.location.reload()}>Reload</button>
          </div>
        )}
      </main>
    );
  }

  const streak = activeStreak(progress, today);
  return (
    <>
      <div className="frame" inert={Boolean(open)}>
        <header className="topbar">
          <div className="grow">
            <div className="brand">Fret Path</div>
            <div className="muted small ellipsis">Level {levelForXp(progress.xp)}{progress.name ? ` · ${progress.name}` : ""}</div>
          </div>
          <div className="statrow">
            <span className={`pill ${streak > 0 ? "gold" : "muted"}`} title="Current streak"><span aria-hidden="true" className={streak > 0 ? "" : "dim"}>🔥 </span>{plural(streak, "day")}<span className="sr-only"> streak</span></span>
            <span className="pill blue">{progress.xp} XP</span>
          </div>
        </header>
        <main className="app" id="main" tabIndex={-1}>
          {tab === "path" && <h1 className="sr-only">Your learning path</h1>}
          {guest && <p className="note small">Guest mode. Progress lasts until you leave or reload this page.</p>}
          {openFailed && <p className="feedback bad" role="alert">That lesson couldn't load. Check your connection and try again.</p>}
          {sync === "error" && !open && (
            <div className="feedback bad split" role="alert">
              <span>Your latest progress hasn't saved yet.</span>
              <button className="ghost" onClick={retrySave}>Retry</button>
            </div>
          )}
          {tab === "path" && <PathView progress={progress} today={today} track={track} setTrack={chooseTrack} onOpen={openLesson} />}
          <Suspense fallback={<Loading />}>
            {tab === "practice" && <PracticeView progress={progress} today={today} update={update} onOpen={openLesson} />}
            {tab === "you" && <YouView progress={progress} today={today} update={update} />}
          </Suspense>
          {progress.simulated && <p className="muted small center">Local preview uses a simulated sign-in.</p>}
        </main>
        <nav className="nav" aria-label="Main">
          {TABS.map((t) => (
            <button key={t.id} aria-current={tab === t.id ? "page" : undefined} onClick={() => { setTab(t.id); setToday(todayStamp()); window.scrollTo(0, 0); }}>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={t.icon} /></svg>
              {t.label}
            </button>
          ))}
        </nav>
      </div>
      {open && (
        <Suspense fallback={<div className="lesson"><Loading /></div>}>
          <LessonPlayer key={open.key} lesson={open.lesson} progress={progress} guest={guest} saveFailed={sync === "error"} onRetrySave={retrySave}
            update={update} onClose={closeLesson} onOpen={openLesson} />
        </Suspense>
      )}
    </>
  );
}
