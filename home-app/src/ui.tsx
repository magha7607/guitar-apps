import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import type { Action, ActionResult, HealthState, HomeState, ServiceId, ServiceStatus } from "../shared/types";
import { Icon } from "./icons";

export interface Ask {
  title: string;
  body: string;
  yes: string;
  danger?: boolean;
}
export interface AppCtx {
  state: HomeState;
  now: number;
  busy: boolean;
  /** Runs an action, asking first when the server requires it. Resolves null if cancelled or failed. */
  act: (a: Action, ask?: Ask) => Promise<ActionResult | null>;
  refresh: () => Promise<void>;
  toast: (msg: string, bad?: boolean) => void;
  health: HealthState | null;
  healthError: string;
  loadHealth: () => Promise<void>;
}
export const Ctx = createContext<AppCtx>(null!);
export const useApp = () => useContext(Ctx);

export function Page({ title, back, sub, action, children }: { title: string; back?: string; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="page">
      <header className="page-head">
        {back && <a className="icon-btn" href={back} aria-label="Back"><Icon name="back" /></a>}
        <div className="grow">
          <h1>{title}</h1>
          {sub && <p className="muted">{sub}</p>}
        </div>
        {action}
      </header>
      {children}
    </div>
  );
}

export function Card({ title, action, className = "", children }: { title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && <div className="card-head"><h2>{title}</h2>{action}</div>}
      {children}
    </section>
  );
}

export function Toggle({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="toggle" disabled={disabled} onClick={() => onChange(!on)}><span /></button>;
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-body">
        <div className="card-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Stepper({ value, min, max, step, onChange, label, unit }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string; unit: string }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="round" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(value - step)}><Icon name="minus" /></button>
      <output><strong>{value}</strong> {unit}</output>
      <button type="button" className="round" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => set(value + step)}><Icon name="plus" /></button>
    </div>
  );
}

export function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn small" onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }).catch(() => {})}>
      <Icon name={done ? "check" : "copy"} size={18} />{done ? "Copied" : label}
    </button>
  );
}

export const SERVICE_NAME: Record<ServiceId, string> = { nest: "Google Nest", ring: "Ring", tuya: "Tuya water tap", garage: "Garage door" };

export function Notice({ s }: { s: ServiceStatus }) {
  if (s.state !== "error") return null;
  return (
    <div className="notice" role="status">
      <Icon name="alert" />
      <p><strong>{SERVICE_NAME[s.id]}:</strong> {s.message}{s.stale && " Showing the last known status."}</p>
    </div>
  );
}

export function Setup({ s, children }: { s: ServiceStatus; children?: ReactNode }) {
  if (s.state === "error") return <Notice s={s} />;
  if (s.state === "authorize") {
    return (
      <Card className="empty">
        <Icon name="thermo" size={36} />
        <h2>Connect Google Nest</h2>
        <p className="muted">Sign in with Google and choose which devices this app can use.</p>
        <a className="btn primary" href="/api/nest/connect">Connect Nest</a>
      </Card>
    );
  }
  return (
    <Card className="empty">
      <Icon name="lock" size={36} />
      <h2>{SERVICE_NAME[s.id]} isn't set up yet</h2>
      <p className="muted">Follow the {SERVICE_NAME[s.id]} section of the README and add these settings:</p>
      <ul className="codes">{s.missing?.map((m) => <li key={m}><code>{m}</code></li>)}</ul>
      {children}
    </Card>
  );
}
