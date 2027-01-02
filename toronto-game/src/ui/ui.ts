import { sound } from "../audio";
import { btn, h } from "./dom";

export type Panel = { el: HTMLElement; body: HTMLElement; foot: HTMLElement; close: () => void; msg: (t: string, bad?: boolean) => void; onKey?: (e: KeyboardEvent) => void };
type Opts = { cls?: string; onClose?: () => void; locked?: boolean; wide?: boolean; icon?: string };

/** Owns the single active panel, toasts, and banners. */
export class UI {
  readonly root: HTMLElement;
  readonly layer = h("div", { id: "layer" });
  private toasts = h("div", { id: "toasts", role: "status", "aria-live": "polite" });
  private current: (Panel & { opts: Opts }) | null = null;
  private openedAt = 0;
  onChange: (open: boolean) => void = () => {};

  constructor(root: HTMLElement) {
    this.root = root;
    root.append(this.layer, this.toasts);
    // Swallow the click that follows the tap which opened a panel.
    this.layer.addEventListener("click", (e) => { if (e.detail && performance.now() - this.openedAt < 280) { e.stopPropagation(); e.preventDefault(); } }, true);
    window.addEventListener("keydown", (e) => {
      const p = this.current;
      if (!p) return;
      if (e.code === "Escape" && !p.opts.locked) { e.preventDefault(); e.stopImmediatePropagation(); p.close(); return; }
      if (e.code === "Tab") {
        const f = [...p.el.querySelectorAll<HTMLElement>("button:not(:disabled), input, select, a[href]")].filter((x) => x.offsetParent);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
        return;
      }
      p.onKey?.(e);
    }, true);
  }

  get open() { return !!this.current; }
  get locked() { return !!this.current?.opts.locked; }

  panel(title: string, opts: Opts = {}): Panel {
    this.clear();
    const body = h("div", "body");
    const foot = h("div", "foot");
    const msg = h("div", { class: "msg", role: "alert" });
    const close = () => { if (this.current === p) { this.clear(); this.onChange(false); opts.onClose?.(); } };
    const card = h("section", { class: `card ${opts.wide ? "wide" : ""} ${opts.cls ?? ""}`, role: "dialog", "aria-modal": "true", "aria-label": title, tabindex: -1 },
      h("header", null, h("h2", null, opts.icon ? h("span", { class: "ico", "aria-hidden": "true" }, opts.icon) : null, title),
        opts.locked ? null : btn("✕", close, "x", { "aria-label": "Close" })),
      body, msg, foot);
    const wrap = h("div", `scrim ${opts.cls ? `s-${opts.cls}` : ""}`, card);
    const p = { el: card, body, foot, close, opts, msg: (t: string, bad = true) => {
      msg.textContent = t; msg.className = `msg ${t ? "show" : ""} ${bad ? "bad" : "good"}`;
      if (t && bad) { card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake"); }
    } } as Panel & { opts: Opts };
    // Stale news should not cover a new menu.
    this.toasts.replaceChildren();
    this.show(p, wrap);
    return p;
  }

  custom(el: HTMLElement, opts: Opts = {}): Panel {
    this.clear();
    const close = () => { if (this.current === p) { this.clear(); this.onChange(false); opts.onClose?.(); } };
    const p = { el, body: el, foot: el, close, opts, msg: (t: string) => this.toast(t) } as Panel & { opts: Opts };
    this.show(p, el);
    return p;
  }

  private show(p: Panel & { opts: Opts }, node: HTMLElement) {
    this.current = p;
    this.openedAt = performance.now();
    this.layer.replaceChildren(node);
    this.onChange(true);
    sound.open();
    if (!document.body.classList.contains("touch")) requestAnimationFrame(() => {
      if (this.current !== p || p.el.contains(document.activeElement)) return;
      (p.el.querySelector<HTMLElement>("[data-focus]") ?? p.el).focus({ preventScroll: true });
    });
  }

  /** Ignore taps briefly after a panel swaps its contents. */
  guard() { this.openedAt = performance.now(); }

  clear() { this.current = null; this.layer.replaceChildren(); }
  closeAll() { if (this.current) { this.clear(); this.onChange(false); } }

  /** Where toasts go during play; null floats them over everything. */
  dock(el: HTMLElement | null) { (el ?? this.root).append(this.toasts); this.toasts.classList.toggle("docked", !!el); }

  toast(text: string, kind: "" | "good" | "bad" = "") {
    const last = this.toasts.lastElementChild;
    if (last?.textContent === text) last.remove();
    const t = h("div", `toast ${kind}`, text);
    this.toasts.append(t);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild!.remove();
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 300); }, 2600 + text.length * 25);
  }

  banner(title: string, sub: string, cls = "") {
    this.root.querySelector(".banner")?.remove();
    const b = h("div", { class: `banner ${cls}`, role: "status" }, h("strong", null, title), h("span", null, sub));
    this.root.append(b);
    setTimeout(() => b.remove(), 3200);
  }

  confirm(title: string, text: string, yes: string, onYes: () => void, onNo?: () => void) {
    const p = this.panel(title, { onClose: onNo, icon: "❓" });
    p.body.append(h("p", null, text));
    p.foot.append(btn("Cancel", p.close, "ghost", { "data-focus": true }), btn(yes, () => { this.closeAll(); onYes(); }, "danger"));
  }
}
