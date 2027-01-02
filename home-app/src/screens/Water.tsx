import { useState } from "react";
import { DAYS, describeDays, formatClock, MAX_SCHEDULES, type WaterSchedule, type WaterTap } from "../../shared/types";
import { countdown, dayClock, duration, runLength } from "../format";
import { Icon } from "../icons";
import { Card, Notice, Page, Setup, Sheet, Stepper, Toggle, useApp } from "../ui";

type Draft = Omit<WaterSchedule, "id"> & { id?: string };
const WEEK = [1, 2, 3, 4, 5, 6, 0];

export function Water() {
  const { state: s } = useApp();
  const st = s.services.tuya;
  return (
    <Page title="Water" sub={s.water?.name}>
      {st.state === "setup" ? <Setup s={st} /> : <Notice s={st} />}
      {s.water && <Tap w={s.water} />}
    </Page>
  );
}

function Tap({ w }: { w: WaterTap }) {
  const { state, now, act, busy } = useApp();
  const [mins, setMins] = useState(Math.min(10, w.maxMinutes));
  const [edit, setEdit] = useState<Draft | null>(null);
  const save = (schedule: Draft) =>
    act({ type: "schedule.save", schedule }, {
      title: "Save this schedule?",
      body: `Water will turn on by itself: ${describeDays(schedule.days)} at ${formatClock(schedule.time)} for ${duration(schedule.minutes)}.`,
      yes: "Save schedule",
    });
  const left = w.endsAt ? w.endsAt - now : 0;
  const frac = w.endsAt && w.startedAt ? Math.max(0, left / (w.endsAt - w.startedAt)) : 1;

  return (
    <>
      {w.warning && <div className="notice" role="alert"><Icon name="alert" /><p>{w.warning}</p></div>}
      <div className="split tone-blue">
        <div className="stack">
          <Card className={`thermo ${w.on ? "flowing" : ""}`}>
            {w.on ? (
              <>
                <div className="dial">
                  <svg viewBox="0 0 200 200" aria-hidden="true">
                    <circle className="dial-track" cx="100" cy="100" r="88" />
                    <circle className="dial-fill" cx="100" cy="100" r="88" pathLength="100" strokeDasharray={`${frac * 100} 100`} transform="rotate(-90 100 100)" />
                  </svg>
                  <div className="dial-text">
                    <span className="status">Watering</span>
                    <strong>{w.endsAt ? countdown(left) : "On"}</strong>
                    <span className="muted">{w.endsAt ? "left" : "Started outside this app"}</span>
                  </div>
                </div>
                <button className="btn big danger full" disabled={busy} onClick={() => act({ type: "water.stop" })}><Icon name="stop" />Stop water</button>
              </>
            ) : (
              <>
                <span className="badge xl"><Icon name="drop" size={40} /></span>
                <h2>{w.online ? "Water is off" : "Tap is offline"}</h2>
                <Stepper value={mins} min={1} max={w.maxMinutes} step={mins > 5 ? 5 : 1} onChange={(v) => setMins(mins === 5 && v > 5 ? 10 : v)} label="minutes" unit="min" />
                <div className="chips">
                  {[5, 10, 15, 30].filter((m) => m <= w.maxMinutes).map((m) => <button key={m} className="chip" aria-pressed={mins === m} onClick={() => setMins(m)}>{m} min</button>)}
                </div>
                <button className="btn big primary full" disabled={busy || !w.online}
                  onClick={() => act({ type: "water.start", minutes: mins }, { title: "Turn on the water?", body: `${w.name} will run for ${duration(mins)} and then shut off.`, yes: `Start for ${duration(mins)}` })}>
                  <Icon name="play" />Start watering
                </button>
              </>
            )}
          </Card>
          <div className="facts">
            <div className="fact"><span className="muted">Battery</span><strong className="cap">{w.battery !== null ? `${w.battery}%` : (w.batteryState ?? "–")}</strong></div>
            <div className="fact"><span className="muted">Last run</span><strong>{w.lastRunSeconds ? runLength(w.lastRunSeconds) : "–"}</strong></div>
          </div>
          {!w.deviceTimer && <p className="muted small-text">This tap has no built-in timer the app can use, so only the app's own timer shuts it off.</p>}
        </div>

        <Card title="Schedules" action={<button className="btn small" disabled={w.schedules.length >= MAX_SCHEDULES} onClick={() => setEdit({ time: "07:00", days: [1, 3, 5], minutes: Math.min(10, w.maxMinutes), enabled: true })}><Icon name="plus" size={18} />Add</button>}>
          <p className="muted">{w.nextRun ? `Next run ${dayClock(w.nextRun.at, state.timezone)} for ${duration(w.nextRun.minutes)}` : "No upcoming runs"}</p>
          <ul className="rows">
            {w.schedules.map((x) => (
              <li key={x.id} className={`row ${x.enabled ? "" : "dim"}`}>
                <button className="grow plain" onClick={() => setEdit(x)} aria-label={`Edit ${formatClock(x.time)} schedule`}>
                  <strong className="sched-time">{formatClock(x.time)}</strong>
                  <span className="muted block">{describeDays(x.days)} · {duration(x.minutes)}</span>
                </button>
                <Toggle on={x.enabled} label={`${formatClock(x.time)} schedule`} disabled={busy} onChange={(enabled) => save({ ...x, enabled })} />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {edit && (
        <Sheet title={edit.id ? "Edit schedule" : "New schedule"} onClose={() => setEdit(null)}>
          <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await save({ ...edit, enabled: true })) setEdit(null); }}>
            <label className="field">Start time<input type="time" required value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })} /></label>
            <fieldset className="field">
              <legend>Days</legend>
              <div className="week">
                {WEEK.map((d) => (
                  <button type="button" key={d} aria-label={DAYS[d]} aria-pressed={edit.days.includes(d)}
                    onClick={() => setEdit({ ...edit, days: edit.days.includes(d) ? edit.days.filter((x) => x !== d) : [...edit.days, d] })}>{DAYS[d].slice(0, 2)}</button>
                ))}
              </div>
            </fieldset>
            <div className="field">Run for<Stepper value={edit.minutes} min={1} max={w.maxMinutes} step={edit.minutes > 5 ? 5 : 1} onChange={(v) => setEdit({ ...edit, minutes: edit.minutes === 5 && v > 5 ? 10 : v })} label="run time" unit="min" /></div>
            <button className="btn big primary" disabled={busy || !edit.days.length}>Save schedule</button>
            {edit.id && <button type="button" className="btn text-danger" onClick={async () => { if (await act({ type: "schedule.delete", id: edit.id! })) setEdit(null); }}><Icon name="trash" />Delete</button>}
          </form>
        </Sheet>
      )}
    </>
  );
}
