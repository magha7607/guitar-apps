import { useEffect, useRef, useState } from "react";
import { TEMP_GAP, TEMP_MAX, TEMP_MIN, type Thermostat, type ThermoMode } from "../../shared/types";
import { deg, MODE_LABEL, thermoLine } from "../format";
import { Icon } from "../icons";
import { Card, Notice, Page, Setup, Toggle, useApp } from "../ui";

const MODE_ICON: Record<ThermoMode, string> = { HEAT: "flame", COOL: "snow", HEATCOOL: "range", OFF: "power" };
const clamp = (n: number) => Math.min(TEMP_MAX, Math.max(TEMP_MIN, n));

export function Climate() {
  const { state: s } = useApp();
  const st = s.services.nest;
  return (
    <Page title="Climate" sub={s.thermostats.length === 1 ? s.thermostats[0].name : undefined}>
      {st.state === "setup" || st.state === "authorize" ? <Setup s={st} /> : <Notice s={st} />}
      {s.thermostats.map((t) => <Control key={t.id} t={t} named={s.thermostats.length > 1} />)}
      {!s.thermostats.length && st.state === "connected" && <Card className="empty"><p>No thermostat was shared with this app.</p></Card>}
    </Page>
  );
}

function Control({ t, named }: { t: Thermostat; named: boolean }) {
  const { act, busy } = useApp();
  const [draft, setDraft] = useState<{ heat?: number; cool?: number } | null>(null);
  const timer = useRef<number>(0);
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    clearTimeout(timer.current);
    pending.current?.();
  }, []);

  const heat = draft?.heat ?? t.heat;
  const cool = draft?.cool ?? t.cool;
  const range = t.mode === "HEATCOOL";
  const locked = t.eco || t.mode === "OFF" || !t.online;

  // Collect several taps into one command.
  const nudge = (which: "heat" | "cool", by: number) => {
    const cur = which === "heat" ? heat : cool;
    if (cur === null) return;
    const next: { heat?: number; cool?: number } = { ...draft, [which]: clamp(Math.round(cur * 2) / 2 + by) };
    if (range && heat !== null && cool !== null) {
      next.heat ??= heat;
      next.cool ??= cool;
      if (which === "heat") {
        next.heat = Math.min(next.heat, TEMP_MAX - TEMP_GAP);
        next.cool = Math.max(next.cool, next.heat + TEMP_GAP);
      } else {
        next.cool = Math.max(next.cool, TEMP_MIN + TEMP_GAP);
        next.heat = Math.min(next.heat, next.cool - TEMP_GAP);
      }
    }
    setDraft(next);
    clearTimeout(timer.current);
    pending.current = () => {
      pending.current = null;
      void act({ type: "thermo.set", id: t.id, ...next }).then(() => !pending.current && setDraft(null));
    };
    timer.current = window.setTimeout(() => pending.current?.(), 900);
  };
  const cancel = () => {
    clearTimeout(timer.current);
    pending.current = null;
    setDraft(null);
  };

  const tone = t.eco ? "green" : t.mode === "HEAT" ? "orange" : t.mode === "COOL" ? "blue" : t.mode === "HEATCOOL" ? "indigo" : "grey";
  const single = t.mode === "COOL" ? "cool" : "heat";
  const target = single === "heat" ? heat : cool;
  const pct = target === null ? 0 : (target - TEMP_MIN) / (TEMP_MAX - TEMP_MIN);

  const pair = (which: "heat" | "cool", v: number | null, name: string) => (
    <div className="nudge">
      <button className="round big" aria-label={`Lower ${name}`} disabled={locked || v === null || v <= TEMP_MIN} onClick={() => nudge(which, -0.5)}><Icon name="minus" size={28} /></button>
      <button className="round big" aria-label={`Raise ${name}`} disabled={locked || v === null || v >= TEMP_MAX} onClick={() => nudge(which, 0.5)}><Icon name="plus" size={28} /></button>
    </div>
  );

  return (
    <div className={`split tone-${tone}`}>
      <Card className="thermo" title={named ? t.name : undefined}>
        <div className="dial">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <circle className="dial-track" cx="100" cy="100" r="88" pathLength="100" strokeDasharray="75 100" transform="rotate(135 100 100)" />
            {!locked && !range && <circle className="dial-fill" cx="100" cy="100" r="88" pathLength="100" strokeDasharray={`${pct * 75} 100`} transform="rotate(135 100 100)" />}
          </svg>
          <div className="dial-text">
            <span className="muted">{locked || range ? "Inside" : draft ? "Setting to" : "Set to"}</span>
            <strong aria-live="polite">{deg(locked || range ? t.ambient : target)}</strong>
            <span className="status">{thermoLine(t)}</span>
          </div>
        </div>
        {!locked && !range && pair(single, target, "temperature")}
        {!locked && range && (
          <div className="stack full">
            {([["heat", heat, "Heat to"], ["cool", cool, "Cool to"]] as const).map(([k, v, l]) => (
              <div key={k} className="range-row"><div><span className="muted">{l}</span><strong>{deg(v)}</strong></div>{pair(k, v, l.toLowerCase())}</div>
            ))}
          </div>
        )}
        {t.eco && <p className="muted center">Turn off Eco to change the temperature.</p>}
        {t.mode === "OFF" && <p className="muted center">Choose a mode to start heating or cooling.</p>}
      </Card>

      <div className="stack">
        <div className="facts">
          <div className="fact"><span className="muted">Inside</span><strong>{deg(t.ambient)}</strong></div>
          <div className="fact"><span className="muted">Humidity</span><strong>{t.humidity === null ? "–" : `${Math.round(t.humidity)}%`}</strong></div>
        </div>
        <Card title="Mode">
          <div className="modes">
            {t.modes.map((m) => (
              <button key={m} className={`mode mode-${m}`} aria-pressed={t.mode === m} disabled={busy || !t.online}
                onClick={() => { if (t.mode !== m) { cancel(); void act({ type: "thermo.mode", id: t.id, mode: m }); } }}>
                <Icon name={MODE_ICON[m]} size={26} />{MODE_LABEL[m]}
              </button>
            ))}
          </div>
        </Card>
        {t.ecoAvailable && (
          <Card className="row">
            <span className="badge tone-green"><Icon name="leaf" /></span>
            <div className="grow"><strong>Eco</strong><p className="muted">Save energy while you're away</p></div>
            <Toggle on={t.eco} label="Eco" disabled={busy || !t.online || t.mode === "OFF"} onChange={(on) => { cancel(); void act({ type: "thermo.eco", id: t.id, on }); }} />
          </Card>
        )}
      </div>
    </div>
  );
}
