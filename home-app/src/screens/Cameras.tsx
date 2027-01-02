import { useEffect, useRef, useState } from "react";
import type { Camera, CameraEvent, EventKind, LiveAnswer } from "../../shared/types";
import { message, post, postBlob } from "../api";
import { ago, clock, countdown, EVENT_LABEL, eventLine } from "../format";
import { Icon } from "../icons";
import { Card, Notice, Page, Setup, Sheet, useApp } from "../ui";

const EVENT_ICON: Record<EventKind, string> = { motion: "motion", person: "person", doorbell: "bell", sound: "sound", live: "play", other: "motion" };
const brand = (c: Camera) => (c.provider === "ring" ? "Ring" : "Nest");

export function Preview({ cam, src, className = "" }: { cam: Camera; src?: string; className?: string }) {
  const url = src ?? cam.snapshot?.url;
  const [failed, setFailed] = useState<string>();
  return (
    <div className={`preview ${className}`}>
      {!url || failed === url ? (
        <div className="no-preview"><Icon name={cam.doorbell ? "bell" : "camera"} size={32} /><span>{cam.online ? "No preview yet" : "Offline"}</span></div>
      ) : cam.snapshot?.type === "video" && !src ? (
        <video src={`${url}#t=0.1`} muted playsInline preload="metadata" onError={() => setFailed(url)} />
      ) : (
        <img src={url} alt={`${cam.name} camera`} onError={() => setFailed(url)} />
      )}
    </div>
  );
}

export function Cameras() {
  const { state: s, now } = useApp();
  return (
    <Page title="Cameras">
      {(["ring", "nest"] as const).map((id) => {
        const st = s.services[id];
        return st.state === "setup" || st.state === "authorize" ? <Setup key={id} s={st} /> : <Notice key={id} s={st} />;
      })}
      <div className="cam-grid">
        {s.cameras.map((c) => (
          <a key={c.provider + c.id} className="cam-card" href={`#/cameras/${c.provider}/${c.id}`}>
            <Preview cam={c} />
            <div className="cam-meta">
              <strong>{c.name}</strong>
              <span className="muted">{brand(c)} · {c.online ? eventLine(c.events[0], now) : "Offline"}</span>
            </div>
          </a>
        ))}
      </div>
      {!s.cameras.length && (s.services.ring.state === "connected" || s.services.nest.state === "connected") && <Card className="empty"><p>No cameras found on your accounts.</p></Card>}
    </Page>
  );
}

/** Wait briefly for network candidates so the offer is complete. */
function gathered(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((done) => {
    const t = setTimeout(done, 2500);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(t);
        done();
      }
    });
  });
}

export function CameraDetail({ provider, id }: { provider: string; id: string }) {
  const { state: s, now, act, busy, toast } = useApp();
  const cam = s.cameras.find((c) => c.provider === provider && c.id === id);
  const [live, setLive] = useState<"off" | "starting" | "on">("off");
  const [ends, setEnds] = useState(0);
  const [muted, setMuted] = useState(true);
  const [shot, setShot] = useState<{ src: string; at: number } | null>(null);
  const [snapping, setSnapping] = useState(false);
  const [clip, setClip] = useState<CameraEvent | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const session = useRef<{ id?: string; pc?: RTCPeerConnection; cancelled?: boolean } | null>(null);
  const base = `/api/cameras/${provider}/${id}`;

  const stop = () => {
    const cur = session.current;
    session.current = null;
    if (cur) {
      cur.cancelled = true;
      cur.pc?.close();
      if (cur.id) void post(`/api/live/${cur.id}/stop`, {}, true).catch(() => {});
    }
    setLive("off");
  };
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && stop();
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, []);
  useEffect(() => () => void (shot && URL.revokeObjectURL(shot.src)), [shot]);
  useEffect(() => {
    if (live === "on" && now > ends) stop();
  }, [live, now, ends]);

  if (!cam) {
    return <Page title="Camera" back="#/cameras"><Card className="empty"><p>This camera isn't available right now.</p></Card></Page>;
  }

  const start = async () => {
    const cur: NonNullable<typeof session.current> = {};
    session.current = cur;
    setLive("starting");
    setMuted(true);
    try {
      let sdp = "";
      if (!s.demo) {
        const pc = (cur.pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }));
        // Nest requires audio, then video, then a data channel.
        pc.addTransceiver("audio", { direction: "recvonly" });
        pc.addTransceiver("video", { direction: "recvonly" });
        if (cam.provider === "nest") pc.createDataChannel("dataSendChannel");
        const stream = new MediaStream();
        pc.ontrack = (e) => {
          stream.addTrack(e.track);
          if (video.current) video.current.srcObject = stream;
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "failed" && !cur.cancelled) {
            toast("The live stream dropped.", true);
            stop();
          }
        };
        await pc.setLocalDescription(await pc.createOffer());
        await gathered(pc);
        sdp = pc.localDescription!.sdp;
      }
      const ans = await post<LiveAnswer>(`${base}/live`, { sdp });
      cur.id = ans.session;
      if (cur.cancelled) return void post(`/api/live/${ans.session}/stop`, {}).catch(() => {});
      if (cur.pc) await cur.pc.setRemoteDescription({ type: "answer", sdp: ans.sdp });
      setEnds(ans.expiresAt);
      setLive("on");
    } catch (e) {
      if (cur.cancelled) return;
      toast(message(e), true);
      stop();
    }
  };

  const snap = async () => {
    setSnapping(true);
    try {
      const { blob, at } = await postBlob(`${base}/snapshot`);
      setShot({ src: URL.createObjectURL(blob), at });
    } catch (e) {
      toast(message(e), true);
    } finally {
      setSnapping(false);
    }
  };

  const takenAt = shot?.at ?? cam.snapshot?.at;
  const full = () => {
    const v = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (stage.current?.requestFullscreen) void stage.current.requestFullscreen().catch(() => {});
    else v?.webkitEnterFullscreen?.();
  };

  return (
    <Page title={cam.name} back="#/cameras" sub={`${brand(cam)} · ${cam.online ? "Online" : "Offline"}${cam.battery !== null ? ` · Battery ${cam.battery}%` : ""}`}>
      <Notice s={s.services[cam.provider]} />
      <div className="split cam-split">
        <div className="stack">
          <div className="stage" ref={stage}>
            {live !== "off" && !s.demo
              ? <div className="preview"><video ref={video} autoPlay playsInline muted={muted} /></div>
              : <Preview cam={cam} src={shot?.src} className={live === "on" ? "drifting" : ""} />}
            {live === "on" && <span className="overlay live"><i />Live · {countdown(ends - now)}</span>}
            {live === "starting" && <span className="overlay">Connecting…</span>}
            {live === "off" && takenAt && <span className="overlay">{ago(takenAt, now)}</span>}
            {live === "on" && (
              <div className="stage-tools">
                <button className="icon-btn" aria-label={muted ? "Unmute" : "Mute"} onClick={() => setMuted(!muted)}><Icon name={muted ? "mute" : "sound"} /></button>
                <button className="icon-btn" aria-label="Full screen" onClick={full}><Icon name="expand" /></button>
              </div>
            )}
          </div>
          {cam.live
            ? <button className={`btn big ${live === "off" ? "primary" : ""}`} disabled={!cam.online} onClick={live === "off" ? start : stop}><Icon name={live === "off" ? "play" : "stop"} />{live === "off" ? "Watch live" : "Stop live view"}</button>
            : <p className="muted">{cam.liveNote}</p>}
          <div className="actions">
            {cam.canRefreshSnapshot && (
              <button className="action" disabled={snapping || !cam.online} onClick={snap}><Icon name="refresh" size={26} />{snapping ? "Taking…" : "New snapshot"}</button>
            )}
            {cam.light !== null && (
              <button className="action tone-amber" aria-pressed={cam.light} disabled={busy} onClick={() => act({ type: "camera.light", id: cam.id, on: !cam.light })}>
                <Icon name="bulb" size={26} />Light {cam.light ? "on" : "off"}
              </button>
            )}
            {cam.siren !== null && (
              <button className="action tone-red" aria-pressed={cam.siren} disabled={busy}
                onClick={() => act({ type: "camera.siren", id: cam.id, on: !cam.siren }, { title: "Sound the siren?", body: `The ${cam.name} siren is very loud and your neighbours will hear it.`, yes: "Sound siren", danger: true })}>
                <Icon name="siren" size={26} />{cam.siren ? "Stop siren" : "Siren"}
              </button>
            )}
          </div>
        </div>

        <Card title="Recent events">
          {cam.eventsNote && <p className="muted">{cam.eventsNote}</p>}
          {!cam.events.length && !cam.eventsNote && <p className="muted">Nothing yet.</p>}
          <ul className="rows">
            {cam.events.map((e) => {
              const inner = (
                <>
                  <span className={`badge ${e.kind === "doorbell" ? "tone-orange" : e.kind === "person" ? "tone-blue" : "tone-grey"}`}><Icon name={EVENT_ICON[e.kind]} /></span>
                  <span className="grow"><strong>{EVENT_LABEL[e.kind]}</strong><span className="muted block">{clock(e.at, s.timezone)}</span></span>
                  <span className="muted">{ago(e.at, now)}</span>
                  {e.media && <Icon name="play" size={18} />}
                </>
              );
              return <li key={e.id}>{e.media ? <button className="row" onClick={() => setClip(e)}>{inner}</button> : <div className="row">{inner}</div>}</li>;
            })}
          </ul>
        </Card>
      </div>
      {clip?.media && (
        <Sheet title={`${EVENT_LABEL[clip.kind]} at ${clock(clip.at, s.timezone)}`} onClose={() => setClip(null)}>
          <div className="preview">{clip.media.type === "video" ? <video src={clip.media.url} autoPlay loop muted playsInline controls /> : <img src={clip.media.url} alt="" />}</div>
        </Sheet>
      )}
    </Page>
  );
}
