import { type CSSProperties, type PointerEvent, useEffect, useState } from "react";
import { type HealthState, METRICS, type Metric, WORKOUT_TYPES } from "../../shared/types";
import { addDays, ago, dateLabel, duration, METRIC_INFO, type Point, relDate, trend, withUnit } from "../format";
import { Icon } from "../icons";
import { Card, Copy, Page, Sheet, Stepper, useApp } from "../ui";

const ICON: Record<Metric, string> = { steps: "steps", distance_km: "route", active_kcal: "flame", exercise_min: "bolt", sleep_min: "moon", resting_hr: "heart", avg_hr: "pulse", weight_kg: "scale" };
const tint = (m: Metric) => ({ "--tone": METRIC_INFO[m].color }) as CSSProperties;

export function Health() {
  const { health: h, healthError, loadHealth, now } = useApp();
  const [range, setRange] = useState(7);
  const [metric, setMetric] = useState<Metric>("steps");
  const [logging, setLogging] = useState(false);
  useEffect(() => {
    void loadHealth();
    const t = setInterval(() => document.visibilityState === "visible" && void loadHealth(), 30_000);
    return () => clearInterval(t);
  }, [loadHealth]);
  // Keep the chosen metric visible in the scrolling strip on phones.
  useEffect(() => {
    const strip = document.querySelector<HTMLElement>("#trends .chips");
    const chip = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (strip && chip && strip.scrollWidth > strip.clientWidth) {
      strip.scrollTo({ left: chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
    }
  }, [metric]);

  if (!h) {
    return (
      <Page title="Health">
        <Card className="empty">{healthError ? <><p>{healthError}</p><button className="btn" onClick={loadHealth}>Try again</button></> : <p className="muted">Loading…</p>}</Card>
      </Page>
    );
  }

  const today = h.days.find((d) => d.date === h.today);
  const present = METRICS.filter((m) => h.days.some((d) => d[m] !== null));
  const shown = present.includes(metric) ? metric : present[0];
  const empty = !present.length && !h.workouts.length;
  const steps = today?.steps ?? null;
  const workouts = h.workouts.filter((w) => w.date > addDays(h.today, -range));

  const latest = (m: Metric) => {
    if (m === "weight_kg") return h.latestWeight && { date: h.latestWeight.date, value: h.latestWeight.kg };
    for (let i = h.days.length - 1; i >= 0; i--) {
      const v = h.days[i][m];
      // Totals only count for today; readings can be a little older.
      if (METRIC_INFO[m].cumulative && h.days[i].date !== h.today) return null;
      if (v !== null) return { date: h.days[i].date, value: v };
    }
    return null;
  };

  const logCard = (
    <Card title="Workouts" action={<button className="btn small" onClick={() => setLogging(true)}><Icon name="plus" size={18} />Log</button>}>
      {workouts.length ? <Workouts h={h} list={workouts} /> : <p className="muted">No workouts in the last {range} days.</p>}
    </Card>
  );

  return (
    <Page title="Health" sub={h.lastSync ? `Synced ${ago(h.lastSync, now).toLowerCase()}` : "From Apple Health on your iPhone"}>
      {empty ? (
        <div className="split">
          <Card className="empty tone-red">
            <span className="badge xl"><Icon name="heart" size={40} /></span>
            <h2>Bring in your activity</h2>
            <p className="muted">Apple Health keeps your data on your iPhone. A Shortcut sends it straight here once a day, or whenever you tap it.</p>
            <ol className="steps left">
              <li><strong>Create an upload token</strong><p className="muted">Use the button on this page.</p></li>
              <li><strong>Add the Shortcut</strong><p className="muted">Follow “Apple Health” in the README and paste in the token.</p></li>
              <li><strong>Run it once</strong><p className="muted">Allow access to Health. Your numbers appear here.</p></li>
            </ol>
          </Card>
          <div className="stack"><Devices h={h} />{logCard}</div>
        </div>
      ) : (
        <div className="split health-split">
          <div className="stack">
            <Card className="hero">
              <div className="ring">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <circle className="dial-track" cx="60" cy="60" r="52" />
                  <circle className="dial-fill" cx="60" cy="60" r="52" pathLength="100" strokeDasharray={`${Math.min(100, ((steps ?? 0) / h.stepGoal) * 100)} 100`} transform="rotate(-90 60 60)" />
                </svg>
                <span className="ring-pct">{Math.round(((steps ?? 0) / h.stepGoal) * 100)}%</span>
              </div>
              <div>
                <p className="hero-label">Steps today</p>
                <p className="hero-value">{steps === null ? "—" : steps.toLocaleString("en-CA")}</p>
                <p className="hero-label">{steps === null ? "Run your Shortcut to sync" : steps >= h.stepGoal ? "Goal reached" : `${(h.stepGoal - steps).toLocaleString("en-CA")} to go · goal ${h.stepGoal.toLocaleString("en-CA")}`}</p>
              </div>
            </Card>
            <div className="metrics">
              {present.filter((m) => m !== "steps").map((m) => {
                const v = latest(m);
                const info = METRIC_INFO[m];
                return (
                  <button key={m} className="metric" style={tint(m)} onClick={() => { setMetric(m); document.getElementById("trends")?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }}>
                    <span className="metric-label"><Icon name={ICON[m]} size={18} />{info.label}</span>
                    <strong>{v ? info.fmt(v.value) : "—"}{v && info.unit && <small> {info.unit}</small>}</strong>
                    {(!v || v.date !== h.today) && <span className="muted small-text">{v ? relDate(v.date, h.today) : "None yet today"}</span>}
                  </button>
                );
              })}
            </div>
            <div className="wide-flex">{logCard}</div>
          </div>

          <div className="stack">
            <section className="card" id="trends">
              <div className="card-head">
                <h2>Trends</h2>
                <div className="seg" role="group" aria-label="Range">
                  {[7, 30].map((n) => <button key={n} aria-pressed={range === n} onClick={() => setRange(n)}>{n} days</button>)}
                </div>
              </div>
              {shown ? (
                <>
                  <div className="chips scroll">
                    {present.map((m) => <button key={m} className="chip" style={tint(m)} aria-pressed={shown === m} onClick={() => setMetric(m)}>{METRIC_INFO[m].label}</button>)}
                  </div>
                  <Chart key={`${shown}${range}`} h={h} m={shown} n={range} />
                </>
              ) : <p className="muted">Trends appear after your first sync.</p>}
            </section>
            {present.length > 1 && (
              <Card title={`${range}-day averages`}>
                <ul className="rows compact">
                  {present.map((m) => {
                    const t = trend(h.days, m, h.today, range);
                    return (
                      <li key={m}>
                        <button className="row" style={tint(m)} onClick={() => { setMetric(m); document.getElementById("trends")?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }}>
                          <span className="dot" /><span className="grow">{METRIC_INFO[m].label}</span>
                          <Spark points={t.points} />
                          <strong className="avg">{t.avg === null ? "—" : withUnit(m, t.avg)}</strong>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
            <div className="narrow-flex">{logCard}</div>
            <Devices h={h} />
          </div>
        </div>
      )}
      {logging && <LogWorkout today={h.today} onClose={() => setLogging(false)} />}
    </Page>
  );
}

function change(m: Metric, c: number | null, avg: number, n: number) {
  if (c === null) return `No earlier data to compare`;
  const info = METRIC_INFO[m];
  const prev = avg - c;
  const text = info.cumulative ? `${Math.round(Math.abs(c / (prev || 1)) * 100)}%` : withUnit(m, Math.abs(c));
  if (/^0(\.0)?(%| | min)/.test(text)) return `Same as the previous ${n} days`;
  return `${c > 0 ? "↑" : "↓"} ${text} vs previous ${n} days`;
}

function bounds(points: Point[], line: boolean): [number, number] {
  const v = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  if (!v.length) return [0, 1];
  const hi = Math.max(...v);
  if (!line) return [0, hi || 1];
  const lo = Math.min(...v);
  const pad = Math.max((hi - lo) * 0.25, hi * 0.01);
  return [lo - pad, hi + pad];
}
function path(points: Point[], x: (i: number) => number, y: (v: number) => number) {
  return points.flatMap((p, i) => (p.value === null ? [] : [`${x(i).toFixed(1)},${y(p.value).toFixed(1)}`])).map((p, i) => `${i ? "L" : "M"}${p}`).join("");
}

function Spark({ points }: { points: Point[] }) {
  const [lo, hi] = bounds(points, true);
  return <svg className="spark" viewBox="0 0 64 24" aria-hidden="true"><path d={path(points, (i) => 2 + (i / (points.length - 1)) * 60, (v) => 21 - ((v - lo) / (hi - lo)) * 18)} /></svg>;
}

function Chart({ h, m, n }: { h: HealthState; m: Metric; n: number }) {
  const info = METRIC_INFO[m];
  const { points, avg, change: diff } = trend(h.days, m, h.today, n);
  const [sel, setSel] = useState<number | null>(null);
  if (avg === null) return <p className="muted chart-empty">No {info.label.toLowerCase()} data in the last {n} days.</p>;

  const line = info.kind === "line";
  const [lo, hi] = bounds(points, line);
  const W = 340, H = 160, slot = W / n;
  const x = (i: number) => slot * i + slot / 2;
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * (H - 8);
  const pick = sel === null ? null : points[sel];
  const choose = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setSel(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))));
  };
  const labels = n === 7 ? points.map((p) => ({ k: p.date, t: dateLabel(p.date, { weekday: "short" }) })) : [0, 10, 20, 29].map((i) => ({ k: points[i].date, t: dateLabel(points[i].date, { month: "short", day: "numeric" }) }));

  return (
    <div style={tint(m)}>
      <div className="chart-read" aria-live="polite">
        <span className="muted">{pick ? relDate(pick.date, h.today) : "Daily average"}</span>
        <strong>{pick ? (pick.value === null ? "No data" : withUnit(m, pick.value)) : withUnit(m, avg)}</strong>
        <span className="muted small-text">{pick ? <button className="link" onClick={() => setSel(null)}>Back to average</button> : change(m, diff, avg, n)}</span>
      </div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0} aria-label={`${info.label} over ${n} days, average ${withUnit(m, avg)}. Use arrow keys to inspect days.`}
        onPointerDown={choose} onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && choose(e)} onPointerLeave={(e) => e.pointerType === "mouse" && setSel(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setSel(Math.max(0, (sel ?? n) - 1));
          if (e.key === "ArrowRight") setSel(Math.min(n - 1, (sel ?? n - 2) + 1));
          if (e.key === "Escape") setSel(null);
        }}>
        {sel !== null && <rect className="chart-sel" x={slot * sel} y="0" width={slot} height={H} rx="4" />}
        {line && <path className="chart-line" d={path(points, x, y)} />}
        {points.map((p, i) => p.value === null ? null : line
          ? <circle key={p.date} className="chart-dot" cx={x(i)} cy={y(p.value)} r={sel === i ? 6 : n === 7 ? 4.5 : 3} />
          : <rect key={p.date} className={`chart-bar ${sel !== null && sel !== i ? "faded" : ""}`} x={x(i) - slot * 0.32} width={slot * 0.64} y={y(p.value)} height={Math.max(2, H - y(p.value))} rx={n === 7 ? 7 : 3} />)}
        <line className="chart-avg" x1="0" x2={W} y1={y(avg)} y2={y(avg)} />
      </svg>
      <div className={`chart-x ${n === 7 ? "even" : ""}`} aria-hidden="true">{labels.map((l) => <span key={l.k}>{l.t}</span>)}</div>
      {info.cumulative && <p className="muted small-text">Averages leave out today, since the day isn't over.</p>}
    </div>
  );
}

function Workouts({ h, list }: { h: HealthState; list: HealthState["workouts"] }) {
  const { act, busy } = useApp();
  const [all, setAll] = useState(false);
  const total = list.reduce((a, w) => a + w.minutes, 0);
  return (
    <>
      <p className="muted">{list.length} {list.length === 1 ? "workout" : "workouts"} · {duration(total)}</p>
      <ul className="rows">
        {(all ? list : list.slice(0, 4)).map((w) => (
          <li key={w.id} className="row">
            <span className="badge tone-lime"><Icon name="bolt" /></span>
            <span className="grow"><strong>{w.type}</strong><span className="muted block">{relDate(w.date, h.today)}{w.distance_km ? ` · ${w.distance_km} km` : ""}{w.kcal ? ` · ${w.kcal} kcal` : ""}</span></span>
            <strong>{duration(w.minutes)}</strong>
            {w.manual && <button className="icon-btn" aria-label={`Delete ${w.type} workout`} disabled={busy} onClick={() => act({ type: "health.workout.delete", id: w.id })}><Icon name="trash" size={18} /></button>}
          </li>
        ))}
      </ul>
      {list.length > 4 && <button className="link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length}`}</button>}
    </>
  );
}

function LogWorkout({ today, onClose }: { today: string; onClose: () => void }) {
  const { act, busy } = useApp();
  const [workout, setWorkout] = useState("Walk");
  const [minutes, setMinutes] = useState(30);
  const [date, setDate] = useState(today);
  return (
    <Sheet title="Log a workout" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await act({ type: "health.workout", date, workout, minutes })) onClose(); }}>
        <div className="chips">{WORKOUT_TYPES.map((w) => <button type="button" key={w} className="chip" aria-pressed={workout === w} onClick={() => setWorkout(w)}>{w}</button>)}</div>
        <Stepper value={minutes} min={5} max={300} step={5} onChange={setMinutes} label="minutes" unit="min" />
        <label className="field">Date<input type="date" required max={today} min={addDays(today, -365)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <p className="muted small-text">Apple doesn't let Shortcuts read past workouts, so log them here. This stays in this app.</p>
        <button className="btn big primary" disabled={busy}>Save workout</button>
      </form>
    </Sheet>
  );
}

function Devices({ h }: { h: HealthState }) {
  const { act, busy, now, state } = useApp();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("iPhone");
  const [token, setToken] = useState("");
  const create = async () => {
    setAdding(false);
    const r = await act({ type: "health.device.add", name }, { title: `Create a token for ${name}?`, body: "Anyone holding this token can add health data here. It can't read anything or control your home.", yes: "Create token" });
    if (r?.newToken) setToken(r.newToken);
  };
  return (
    <Card title="Sync from iPhone">
      <ul className="rows">
        {h.devices.map((d) => (
          <li key={d.id} className="row">
            <span className="badge tone-grey"><Icon name="phone" /></span>
            <span className="grow"><strong>{d.name}</strong><span className="muted block">{d.lastUsedAt ? `Last upload ${ago(d.lastUsedAt, now).toLowerCase()}` : "Waiting for first upload"}</span></span>
            <button className="btn small" disabled={busy} onClick={() => act({ type: "health.device.revoke", id: d.id }, { title: `Remove ${d.name}?`, body: "Its Shortcut will stop uploading. Data already here is kept.", yes: "Remove", danger: true })}>Remove</button>
          </li>
        ))}
      </ul>
      <div className="stack tight">
        {!state.demo && h.devices.length > 0 && <a className="btn" href="shortcuts://run-shortcut?name=Sync%20Health"><Icon name="refresh" />Run Sync Health now</a>}
        <button className={`btn ${h.devices.length ? "" : "primary"}`} disabled={busy} onClick={() => setAdding(true)}><Icon name="plus" />Create upload token</button>
        {!state.demo && (h.days.length > 0 || h.workouts.length > 0) && (
          <button className="btn text-danger" disabled={busy} onClick={() => act({ type: "health.clear" }, { title: "Delete all health data?", body: "This erases every reading and workout stored in this app. Apple Health on your iPhone is untouched.", yes: "Delete everything", danger: true })}>Delete all health data</button>
        )}
      </div>
      {adding && (
        <Sheet title="New upload token" onClose={() => setAdding(false)}>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); void create(); }}>
            <label className="field">Device name<input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="btn big primary" disabled={!name.trim()}>Continue</button>
          </form>
        </Sheet>
      )}
      {token && (
        <Sheet title="Copy your token" onClose={() => setToken("")}>
          <div className="stack">
            <p>Paste this into your Shortcut. You won't be able to see it again.</p>
            {[["Header value (X-Health-Token)", token, "Copy token"], ["Upload address", h.ingestUrl, "Copy address"]].map(([l, v, c]) => (
              <div key={l} className="secret"><span className="muted small-text">{l}</span><code>{v}</code><Copy text={v} label={c} /></div>
            ))}
            <button className="btn big primary" onClick={() => setToken("")}>Done</button>
          </div>
        </Sheet>
      )}
    </Card>
  );
}
