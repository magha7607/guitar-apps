import { useEffect, useState } from "react";
import type { AuditEntry } from "../../shared/types";
import { get, message } from "../api";
import { fullClock } from "../format";
import { Icon } from "../icons";
import { Card, Page, useApp } from "../ui";

const ICON: Record<string, string> = { nest: "thermo", ring: "camera", tuya: "drop", garage: "garage", health: "heart" };
const OUTCOME = { ok: "", failed: "Failed", denied: "Blocked", pending: "Unfinished" };

export function Activity() {
  const { state } = useApp();
  const [list, setList] = useState<AuditEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const load = async (before?: number) => {
    try {
      const { entries } = await get<{ entries: AuditEntry[] }>(`/api/audit${before ? `?before=${before}` : ""}`);
      setList((l) => (before && l ? [...l, ...entries] : entries));
      setMore(entries.length === 50);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  };
  useEffect(() => void load(), []);

  return (
    <Page title="Activity log" back="#/" sub="Every action taken through this app">
      {error && <div className="notice" role="alert"><p className="grow">{error}</p><button className="btn small" onClick={() => load()}>Retry</button></div>}
      <Card>
        {!list && !error && <p className="muted">Loading…</p>}
        {list?.length === 0 && <p className="muted">Nothing has happened yet.</p>}
        <ul className="rows">
          {list?.map((e) => (
            <li key={e.id} className="row">
              <span className={`badge ${e.outcome === "ok" ? "tone-grey" : "tone-red"}`}><Icon name={e.outcome === "ok" ? (e.action === "camera.live" ? "camera" : (ICON[e.service] ?? "list")) : "alert"} /></span>
              <span className="grow">
                <strong>{e.summary}</strong>
                <span className="muted block small-text">{fullClock(e.at, state.timezone)} · {e.actor === "schedule" ? "Automatic" : e.actor}</span>
                {e.detail && <span className="block small-text text-danger">{e.detail}</span>}
              </span>
              {OUTCOME[e.outcome] && <span className="pill bad">{OUTCOME[e.outcome]}</span>}
            </li>
          ))}
        </ul>
      </Card>
      {more && list && <button className="btn" onClick={() => load(list.at(-1)!.id)}>Show older</button>}
    </Page>
  );
}
