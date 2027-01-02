"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LessonPlayer, type Commit } from "@/components/LessonPlayer";
import { PathView, type Track } from "@/components/PathView";
import { PracticeView } from "@/components/PracticeView";
import { SaveError } from "@/components/ui";
import { YouView } from "@/components/YouView";
import { setSoundOn, unlockAudio } from "@/lib/audio";
import type { Lesson } from "@/lib/exercises";
import { activeStreak, emptyProgress, plural, todayStamp, type Progress } from "@/lib/progress";
import { applyChange, createSync, type SyncStatus } from "@/lib/sync";

type Tab = "path" | "practice" | "you";
const TABS: { id: Tab; label: string }[] = [
  { id: "path", label: "Path" },
  { id: "practice", label: "Practice" },
  { id: "you", label: "You" },
];

async function request(init?: RequestInit): Promise<Progress> {
  const response = await fetch("/api/progress", { cache: "no-store", ...init });
  if (!response.ok) throw Object.assign(new Error("request failed"), { status: response.status });
  return (await response.json()) as Progress;
}

export function GuitarApp() {
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [load, setLoad] = useState<"loading" | "ready" | "error" | "signed-out">("loading");
  const [status, setStatus] = useState<SyncStatus>("idle");
  const [tab, setTab] = useState<Tab>("path");
  const [track, setTrack] = useState<Track>("main");
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [today, setToday] = useState(todayStamp);
  const opener = useRef<HTMLElement | null>(null);

  const [sync] = useState(() =>
    createSync(
      (payload) => {
        const body = JSON.stringify(payload);
        return request({
          method: "PUT",
          headers: { "content-type": "application/json" },
          body,
          // Lets a save finish if the tab closes. Browsers cap keepalive bodies at 64 KB.
          keepalive: body.length < 60_000,
        });
      },
      (next, nextStatus) => {
        setSoundOn(next.soundOn);
        setProgress(next);
        setStatus(nextStatus);
      },
      () => todayStamp(),
    ),
  );

  const fetchProgress = useCallback(async () => {
    setLoad("loading");
    try {
      sync.load(await request());
      setLoad("ready");
    } catch (error) {
      setLoad((error as { status?: number }).status === 401 ? "signed-out" : "error");
    }
  }, [sync]);

  useEffect(() => {
    const unlock = () => void unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    void fetchProgress();
    return () => window.removeEventListener("pointerdown", unlock);
  }, [fetchProgress]);

  useEffect(() => {
    if (load !== "ready") return;
    const refresh = () => {
      setToday(todayStamp());
      if (document.visibilityState !== "visible" || sync.pending()) return;
      const before = sync.get();
      // Pick up progress made on another device.
      request()
        .then((fresh) => {
          if (!sync.pending() && sync.get() === before) sync.load(fresh);
        })
        .catch(() => undefined);
    };
    const retry = () => {
      if (sync.pending()) void sync.retry();
    };
    const timer = window.setInterval(() => setToday(todayStamp()), 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", retry);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", retry);
    };
  }, [load, sync]);

  const commit: Commit = useCallback(
    (change, gained) => {
      const day = todayStamp();
      setToday(day);
      void sync.update((current) => applyChange(current, change(current, day), gained, day));
    },
    [sync],
  );
  const retrySave = useCallback(() => void sync.retry(), [sync]);
  const setSound = useCallback((on: boolean) => commit(() => ({ soundOn: on }), 0), [commit]);

  function open(next: Lesson) {
    if (!lesson) opener.current = document.activeElement as HTMLElement | null;
    setLesson(next);
  }

  function close() {
    setLesson(null);
    window.setTimeout(() => {
      const target = opener.current?.isConnected ? opener.current : document.querySelector<HTMLElement>("main");
      target?.focus({ preventScroll: true });
    }, 0);
  }

  if (load !== "ready") {
    return (
      <main className="app">
        <p className="brand">Fret Path</p>
        {load === "loading" && (
          <div role="status">
            <p className="muted">Loading your path…</p>
            <div className="skeleton" />
            <div className="skeleton short" />
          </div>
        )}
        {load === "error" && (
          <div className="card" role="alert">
            <h1>Progress could not be loaded</h1>
            <p className="muted">Your saved progress is safe. Check your connection and try again.</p>
            <button className="primary" onClick={() => void fetchProgress()}>
              Try again
            </button>
          </div>
        )}
        {load === "signed-out" && (
          <div className="card" role="alert">
            <h1>Sign in to continue</h1>
            <p className="muted">Your session has ended. Reload the page to sign in again.</p>
            <button className="primary" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        )}
      </main>
    );
  }

  const streak = activeStreak(progress, today);

  return (
    <>
      <main className="app" tabIndex={-1} inert={Boolean(lesson)}>
        <header className="topbar">
          <div className="grow">
            <div className="brand">Fret Path</div>
            <div className="muted small ellipsis">{progress.name ? `Hi, ${progress.name}` : "Guitar practice"}</div>
          </div>
          <div className="statrow">
            <span className={`pill gold ${streak ? "" : "zero"}`} role="img" aria-label={`${streak}-day streak`}>
              <span aria-hidden="true">🔥 {plural(streak, "day")}</span>
            </span>
            <span className="pill blue">{progress.xp} XP</span>
          </div>
        </header>
        {progress.simulated && <p className="muted small sim">Local preview uses a simulated sign-in.</p>}
        {status === "error" && !lesson && (
          <SaveError onRetry={retrySave} />
        )}
        {tab === "path" && <PathView progress={progress} today={today} track={track} onTrack={setTrack} onOpen={open} />}
        {tab === "practice" && <PracticeView progress={progress} today={today} onOpen={open} />}
        {tab === "you" && <YouView progress={progress} today={today} onSound={setSound} />}
      </main>
      <nav className="nav" aria-label="Main" inert={Boolean(lesson)}>
        {TABS.map((item) => (
          <button
            key={item.id}
            className={tab === item.id ? "active" : ""}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => {
              setTab(item.id);
              setToday(todayStamp());
              window.scrollTo({ top: 0 });
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {lesson && (
        <LessonPlayer
          key={lesson.id}
          lesson={lesson}
          progress={progress}
          sync={status}
          onCommit={commit}
          onRetrySave={retrySave}
          onSound={setSound}
          onClose={close}
          onOpen={open}
        />
      )}
    </>
  );
}
