import type { ServiceState } from "../../shared/types";
import { Icon } from "../icons";
import { Card, Page, SERVICE_NAME, useApp } from "../ui";

const LABEL: Record<ServiceState, string> = { connected: "Connected", demo: "Demo data", setup: "Not set up", authorize: "Needs sign-in", error: "Problem" };

export function Settings({ nest }: { nest: string | null }) {
  const { state: s, act, busy, toast } = useApp();
  return (
    <Page title="Settings" back="#/">
      {nest === "connected" && <div className="notice good" role="status"><Icon name="check" /><p>Google Nest is connected.</p></div>}
      {nest === "failed" && <div className="notice" role="alert"><Icon name="alert" /><p>Nest couldn't be connected. Check the activity log for details and try again.</p></div>}
      <div className="split">
        <Card title="Connections">
          <ul className="rows">
            {Object.values(s.services).map((x) => (
              <li key={x.id} className="row wrap">
                <span className="grow">
                  <strong>{SERVICE_NAME[x.id]}</strong>
                  <span className="muted block">{LABEL[x.state]}{x.message ? ` · ${x.message}` : ""}</span>
                  {x.missing?.length ? <span className="muted block small-text">Needs {x.missing.join(", ")}</span> : null}
                </span>
                {x.id === "nest" && x.state === "authorize" && <a className="btn small primary" href="/api/nest/connect">Connect</a>}
                {x.id === "nest" && (x.state === "connected" || x.state === "error") && (
                  <button className="btn small" disabled={busy} onClick={() => act({ type: "nest.disconnect" }, { title: "Disconnect Nest?", body: "This removes the app's access to your Nest devices and deletes saved Nest events.", yes: "Disconnect", danger: true })}>Disconnect</button>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <div className="stack">
          {s.demo && (
            <Card title="Demo mode">
              <p className="muted">Everything here is simulated. Nothing touches a real device.</p>
              <button className="btn full gap-top" disabled={busy} onClick={async () => { if (await act({ type: "demo.reset" })) toast("Demo data reset"); }}>Reset demo data</button>
            </Card>
          )}
          <Card title="Install on iPhone or iPad">
            <p className="muted">In Safari, tap Share, then Add to Home Screen.</p>
          </Card>
          <Card title="Account">
            <p className="muted">Signed in as {s.user}. Time zone {s.timezone}.</p>
            <div className="stack tight gap-top">
              <a className="btn" href="#/activity"><Icon name="list" />Activity log</a>
              {!s.demo && <a className="btn" href="/cdn-cgi/access/logout"><Icon name="lock" />Sign out</a>}
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}
