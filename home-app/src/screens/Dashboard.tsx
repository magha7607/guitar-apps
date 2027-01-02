import { useState } from "react";
import type { ServiceStatus } from "../../shared/types";
import { countdown, dayClock, deg, DOOR_LABEL, duration, eventLine, thermoLine } from "../format";
import { Icon } from "../icons";
import { Notice, useApp } from "../ui";
import { Preview } from "./Cameras";

const waiting = (s: ServiceStatus, none: string) =>
  s.state === "setup" ? "Not set up" : s.state === "authorize" ? "Tap to connect" : s.state === "error" ? "Unavailable" : none;

function Tile({ to, icon, tone, label, value, sub, active }: { to: string; icon: string; tone: string; label: string; value: string; sub: string; active?: boolean }) {
  return (
    <a href={`#/${to}`} className={`tile tone-${tone} ${active ? "active" : ""}`}>
      <span className="badge"><Icon name={icon} size={26} /></span>
      <span className="tile-label">{label}</span>
      <strong className="tile-value">{value}</strong>
      <span className="tile-sub">{sub}</span>
    </a>
  );
}

export function Dashboard() {
  const { state: s, now, refresh, health } = useApp();
  const [spin, setSpin] = useState(false);
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: s.timezone, hour: "numeric", hourCycle: "h23" }).format(now));
  const t = s.thermostats[0];
  const w = s.water;
  const g = s.garage;
  const today = health?.days.find((d) => d.date === health.today);
  const latest = [...s.cameras].sort((a, b) => (b.events[0]?.at ?? 0) - (a.events[0]?.at ?? 0))[0];

  return (
    <div className="page">
      <header className="dash-head">
        <div className="page-head">
        <div className="grow">
          <p className="muted">
            {new Intl.DateTimeFormat("en-US", { timeZone: s.timezone, weekday: "long", month: "long", day: "numeric" }).format(now)}
            {s.demo && <a className="pill" href="#/settings">Demo</a>}
          </p>
        </div>
        <button className={`icon-btn ${spin ? "spin" : ""}`} aria-label="Refresh" onClick={async () => { setSpin(true); await refresh(); setSpin(false); }}><Icon name="refresh" /></button>
        <a className="icon-btn narrow-only" href="#/activity" aria-label="Activity log"><Icon name="list" /></a>
        <a className="icon-btn narrow-only" href="#/settings" aria-label="Settings"><Icon name="settings" /></a>
        </div>
        <h1>{hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}</h1>
      </header>

      {Object.values(s.services).map((x) => <Notice key={x.id} s={x} />)}

      <div className="tiles">
        <Tile to="climate" icon="thermo" tone={t?.hvac === "COOLING" ? "blue" : "orange"} label="Climate" active={Boolean(t && t.hvac !== "OFF")}
          value={t ? deg(t.ambient) : "—"} sub={t ? thermoLine(t) : waiting(s.services.nest, "No thermostat")} />
        <Tile to="water" icon="drop" tone="blue" label="Water" active={w?.on}
          value={w ? (w.on ? (w.endsAt ? countdown(w.endsAt - now) : "On") : "Off") : "—"}
          sub={w ? (w.on ? "Watering now" : w.nextRun ? `Next ${dayClock(w.nextRun.at, s.timezone)}` : "No schedule") : waiting(s.services.tuya, "No tap")} />
        <Tile to="garage" icon="garage" tone="indigo" label="Garage" active={Boolean(g && g.state !== "closed")}
          value={g ? DOOR_LABEL[g.state] : s.services.garage.state === "setup" ? "Set up" : "—"}
          sub={g ? (g.obstructed ? "Something in the way" : "Tap to control") : s.services.garage.state === "setup" ? "Not connected yet" : waiting(s.services.garage, "")} />
        <Tile to="health" icon="heart" tone="red" label="Health"
          value={today?.steps != null ? today.steps.toLocaleString("en-CA") : health?.days.length ? "—" : "Connect"}
          sub={today?.steps != null ? (today.sleep_min ? `steps · slept ${duration(today.sleep_min)}` : "steps today") : health?.days.length ? "No data yet today" : "Link Apple Health"} />
      </div>

      <div className="section-head">
        <h2>Cameras</h2>
        {latest && <a href="#/cameras">See all</a>}
      </div>
      {s.cameras.length ? (
        <div className="cam-strip">
          {s.cameras.map((c) => (
            <a key={c.provider + c.id} className="cam-card" href={`#/cameras/${c.provider}/${c.id}`}>
              <Preview cam={c} />
              <div className="cam-meta"><strong>{c.name}</strong><span className="muted">{c.online ? eventLine(c.events[0], now) : "Offline"}</span></div>
            </a>
          ))}
        </div>
      ) : (
        <a className="card row-link" href="#/cameras"><Icon name="camera" /><span className="grow">No cameras connected</span><Icon name="next" /></a>
      )}
    </div>
  );
}
