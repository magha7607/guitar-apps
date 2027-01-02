export type Action = "use" | "ride" | "jump" | "phone" | "map" | "pause" | "emote" | "hint";
const KEYMAP: Record<string, Action> = { KeyE: "use", Enter: "use", KeyF: "ride", KeyR: "use", Space: "jump", KeyJ: "phone", Tab: "phone", KeyM: "map", Escape: "pause", KeyP: "pause", KeyG: "emote", KeyH: "hint" };

export class Input {
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  look = { x: 0, y: 0 };
  zoom = 0;
  enabled = false;
  mouseLock = false;
  onAction: (a: Action) => void = () => {};
  onTouch: () => void = () => {};
  private drags = new Map<number, { x: number; y: number }>();
  private pinch = 0;

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = KEYMAP[e.code];
      if (a || e.code.startsWith("Arrow")) e.preventDefault();
      this.keys.add(e.code);
      if (a && !e.repeat) this.onAction(a);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.reset());
    document.addEventListener("visibilitychange", () => this.reset());

    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") this.onTouch();
      if (!this.enabled) return;
      if (e.pointerType === "mouse" && this.mouseLock && !this.locked) {
        try { void Promise.resolve(canvas.requestPointerLock()).catch(() => {}); } catch { /* unsupported */ }
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      this.drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pinch = this.spread();
    });
    canvas.addEventListener("pointermove", (e) => {
      const d = this.drags.get(e.pointerId);
      if (!d) return;
      const k = e.pointerType === "touch" ? 1.5 : 1.2;
      if (this.drags.size === 1) { this.look.x += (e.clientX - d.x) * k; this.look.y += (e.clientY - d.y) * k; }
      d.x = e.clientX; d.y = e.clientY;
      if (this.drags.size === 2) { const s = this.spread(); this.zoom -= (s - this.pinch) * 0.03; this.pinch = s; }
    });
    const up = (e: PointerEvent) => { this.drags.delete(e.pointerId); };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom += Math.sign(e.deltaY) * 0.8; }, { passive: false });
    document.addEventListener("mousemove", (e) => { if (this.locked && this.enabled) { this.look.x += e.movementX * 0.6; this.look.y += e.movementY * 0.6; } });
    document.addEventListener("pointerlockchange", () => { if (!this.locked && this.enabled && this.mouseLock) this.onAction("pause"); });
  }

  get locked() { return document.pointerLockElement === this.canvas; }
  private spread() { const [a, b] = [...this.drags.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) { this.reset(); if (this.locked) document.exitPointerLock(); }
  }
  reset() { this.keys.clear(); this.drags.clear(); this.stick.x = this.stick.y = 0; this.look.x = this.look.y = 0; this.zoom = 0; }

  private k(...codes: string[]) { return codes.some((c) => this.keys.has(c)) ? 1 : 0; }
  get move() {
    let x = this.k("KeyD") - this.k("KeyA") + this.stick.x;
    let y = this.k("KeyW", "ArrowUp") - this.k("KeyS", "ArrowDown") + this.stick.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  get turn() { return this.k("ArrowRight", "KeyC") - this.k("ArrowLeft", "KeyZ"); }
  get run() { return !!this.k("ShiftLeft", "ShiftRight") || Math.hypot(this.stick.x, this.stick.y) > 0.92; }
  endFrame() { this.look.x = this.look.y = 0; this.zoom = 0; }

  bindStick(zone: HTMLElement, base: HTMLElement, knob: HTMLElement) {
    let id: number | null = null, cx = 0, cy = 0;
    const R = 52;
    const set = (e: PointerEvent) => {
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const dead = l < 6;
      this.stick.x = dead ? 0 : dx / R;
      this.stick.y = dead ? 0 : -dy / R;
    };
    zone.addEventListener("pointerdown", (e) => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId;
      zone.setPointerCapture(id);
      const r = zone.getBoundingClientRect();
      cx = Math.min(Math.max(e.clientX, r.left + 60), r.right - 60);
      cy = Math.min(Math.max(e.clientY, r.top + 60), r.bottom - 60);
      base.style.left = `${cx - r.left}px`; base.style.top = `${cy - r.top}px`; base.style.bottom = "auto"; base.style.right = "auto"; base.style.margin = "0";
      base.classList.add("active");
      set(e);
    });
    zone.addEventListener("pointermove", (e) => { if (e.pointerId === id) set(e); });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      this.stick.x = this.stick.y = 0;
      knob.style.transform = ""; base.removeAttribute("style"); base.classList.remove("active");
    };
    zone.addEventListener("pointerup", end);
    zone.addEventListener("pointercancel", end);
    zone.addEventListener("lostpointercapture", end);
  }
}
