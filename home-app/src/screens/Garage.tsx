import { DOOR_LABEL } from "../format";
import { Icon } from "../icons";
import { Card, Notice, Page, Toggle, useApp } from "../ui";

const STEPS: [string, string][] = [
  ["Check your opener", "Look at the colour of the Learn button on the motor. Yellow, purple, brown, red, or orange works with ratgdo. A white button (Security+ 3.0) does not."],
  ["Install a ratgdo", "Wire a ratgdo32 board to the opener's wall-button terminals and flash the ESPHome firmware from ratgdo.github.io/esphome-ratgdo."],
  ["Give it a fixed address", "Join it to your Wi-Fi and reserve its IP address in your router."],
  ["Connect it privately", "Run a Cloudflare Tunnel on an always-on device at home, then add the GARAGE_VPC binding. The README has the exact commands."],
];

export function GarageScreen() {
  const { state: s, act, busy } = useApp();
  const g = s.garage;
  const st = s.services.garage;

  if (!g) {
    return (
      <Page title="Garage">
        <Notice s={st} />
        {st.state === "setup" && (
          <div className="split">
            <Card className="empty tone-indigo">
              <span className="badge xl"><Icon name="garage" size={40} /></span>
              <h2>Not connected yet</h2>
              <p className="muted">myQ doesn't let other apps control the door. A small local controller called ratgdo does, and this screen is ready for it.</p>
              {s.demo && <button className="btn big primary" disabled={busy} onClick={() => act({ type: "demo.garage", on: true })}>Try the demo door</button>}
            </Card>
            <Card title="How to connect it">
              <ol className="steps">{STEPS.map(([t, d]) => <li key={t}><strong>{t}</strong><p className="muted">{d}</p></li>)}</ol>
            </Card>
          </div>
        )}
      </Page>
    );
  }

  const moving = g.state === "opening" || g.state === "closing";
  const pos = g.position ?? (g.state === "closed" ? 0 : 1);
  return (
    <Page title="Garage">
      <Notice s={st} />
      {g.obstructed && <div className="notice" role="alert"><Icon name="alert" /><p>Something is blocking the door sensor.</p></div>}
      <div className={`split ${g.state === "closed" ? "tone-green" : "tone-orange"}`}>
        <Card className="thermo">
          <div className="door" aria-hidden="true"><div className="door-panel" style={{ transform: `translateY(${-pos * 92}%)` }} /></div>
          <h2 className="door-state" aria-live="polite">{DOOR_LABEL[g.state]}</h2>
        </Card>
        <div className="stack">
          {moving && <button className="btn big danger" disabled={busy} onClick={() => act({ type: "garage.stop" })}><Icon name="stop" />Stop</button>}
          {!moving && g.state !== "open" && (
            <button className="btn big primary" disabled={busy} onClick={() => act({ type: "garage.open" }, { title: "Open the garage?", body: "Anyone nearby will be able to walk in until you close it.", yes: "Open garage" })}><Icon name="up" />Open door</button>
          )}
          {!moving && g.state !== "closed" && (
            <button className="btn big primary" disabled={busy || Boolean(g.obstructed)} onClick={() => act({ type: "garage.close" }, { title: "Close the garage?", body: "Make sure nothing and no one is under the door.", yes: "Close garage" })}><Icon name="down" />Close door</button>
          )}
          {g.light !== null && (
            <Card className="row">
              <span className="badge tone-amber"><Icon name="bulb" /></span>
              <strong className="grow">Light</strong>
              <Toggle on={g.light} label="Garage light" disabled={busy} onChange={(on) => act({ type: "garage.light", on })} />
            </Card>
          )}
          {s.demo && <button className="btn" onClick={() => act({ type: "demo.garage", on: false })}>Disconnect demo door</button>}
        </div>
      </div>
    </Page>
  );
}
