import { sound } from "../audio";
import type { Item } from "../core/catalog";
import { expectedLanterns, LANTERNS, lanternSeq, type LanternRound, type Question } from "../core/puzzles";
import { makeRng, randomSeed } from "../core/rng";
import { btn, h } from "./dom";
import type { Panel, UI } from "./ui";

/** On-screen number pad, so the iOS keyboard never covers a puzzle. */
export function numPad(p: Panel, prefix: string, onSubmit: (n: number) => void, negative = false) {
  let v = "";
  const out = h("output", { class: "readout", "aria-live": "polite" });
  const draw = () => { out.textContent = `${prefix}${v || "?"}`; };
  const press = (k: string) => {
    if (k === "⌫") v = v.slice(0, -1);
    else if (k === "±") v = v.startsWith("-") ? v.slice(1) : `-${v}`;
    else if (v.length < 5) v += k;
    draw();
  };
  const submit = () => onSubmit(v === "" || v === "-" ? NaN : Number(v));
  draw();
  p.onKey = (e) => {
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === "Backspace") press("⌫");
    else if (e.key === "-" && negative) press("±");
    else if (e.key === "Enter") { e.preventDefault(); submit(); }
  };
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "⌫", ...(negative ? ["±"] : [])];
  const el = h("div", "numpad", out, h("div", "keys", keys.map((k) => btn(k, () => press(k), "key", { "aria-label": k === "⌫" ? "Delete" : k === "±" ? "Minus" : k }))));
  return { el, submit };
}

/** Tap an item to drop it in the next free slot; tap a slot to remove it. */
export function sorter(items: string[], slots: string[], given: (string | null)[] = slots.map(() => null)) {
  const el = h("div", "sorter");
  const pool = h("div", "pool");
  const draw = () => {
    el.replaceChildren(
      h("ol", "slots", slots.map((s, i) => h("li", null, h("button", { type: "button", class: `slot ${given[i] ? "full" : ""}`, "aria-label": `${s}: ${given[i] ?? "empty"}`, on: () => { given[i] = null; draw(); } }, h("b", null, s), h("span", null, given[i] ?? "Empty"))))),
    );
    const left = items.filter((it) => !given.includes(it));
    pool.replaceChildren(...left.map((it) => btn(it, () => { const i = given.indexOf(null); if (i >= 0) { given[i] = it; draw(); } }, "chip")));
    if (!left.length) pool.append(h("p", "muted", "All placed. Tap Check, or tap a slot to change it."));
  };
  draw();
  return { el, pool, given };
}

export function clueList(lines: (string | { text: string; done?: boolean })[]) {
  return h("ul", "clues", lines.map((l) => (typeof l === "string" ? h("li", null, l) : h("li", l.done ? "done" : "", l.text))));
}

export function itemSwatch(it: Item) {
  const icon: Record<string, string> = { tee: "👕", hoodie: "🧥", jacket: "🧥", sequin: "👚", pants: "👖", skirt: "👗", shorts: "🩳", sneakers: "👟", boots: "👢", flats: "🥿", clip: "⭐", shades: "🕶️", headphones: "🎧", backpack: "🎒", crown: "👑", beret: "👒", wings: "🧚" };
  return h("span", { class: "swatch", style: `--a:${it.color};--b:${it.accent}`, "aria-hidden": "true" }, icon[it.shape]);
}

export function quiz(ui: UI, title: string, icon: string, qs: Question[], done: (score: number) => void) {
  let i = 0, score = 0;
  const p = ui.panel(title, { icon, cls: "quiz" });
  const show = () => {
    const q = qs[i];
    let answered = false;
    const opts = q.options.map((o, k) => btn(o, () => {
      if (answered) return;
      answered = true;
      opts[q.answer].classList.add("right");
      if (k === q.answer) { score += 1; sound.ok(); p.msg("Correct!", false); } else { opts[k].classList.add("wrong"); sound.bad(); p.msg(`Not quite. It was ${q.options[q.answer]}.`); }
      ui.guard();
      p.foot.replaceChildren(btn(i < qs.length - 1 ? "Next" : "Finish", () => { i += 1; if (i < qs.length) show(); else { ui.closeAll(); done(score); } }, "primary", { "data-focus": true }));
      (p.foot.firstChild as HTMLElement).focus({ preventScroll: true });
    }, "opt"));
    p.msg("");
    p.foot.replaceChildren();
    p.body.replaceChildren(h("p", "eyebrow", `Question ${i + 1} of ${qs.length}`), h("p", "question", q.q), h("div", "opts", opts));
  };
  show();
}

export function lanternGame(ui: UI, opts: { rounds?: LanternRound[]; slow?: boolean; onMiss?: () => void; onLit?: (i: number) => void; done: (reached: number) => void }) {
  let alive = true, round = 0, input = 0, accepting = false;
  const timers: number[] = [];
  const later = (f: () => void, ms: number) => timers.push(window.setTimeout(() => alive && f(), ms));
  const rng = makeRng(randomSeed());
  const endless: LanternRound = { seq: lanternSeq(rng, 3), reverse: false };
  const cur = () => opts.rounds?.[round] ?? endless;
  const p = ui.panel(opts.rounds ? "Lantern Grove" : "Endless Lanterns", { icon: "🏮", cls: "lanterns", onClose: () => { alive = false; timers.forEach(clearTimeout); } });
  const status = h("p", { class: "status", "aria-live": "assertive" });
  const dots = h("div", "dots");
  const pads = LANTERNS.map((l, i) => h("button", { type: "button", class: "pad", style: `--c:${l.color}`, "aria-label": `${l.name} (${i + 1})`, "data-pad": i }, h("span", null, l.shape), h("small", null, l.name)));
  const light = (i: number, ms = 320) => {
    pads[i].classList.add("lit"); sound.note(i); opts.onLit?.(i);
    later(() => pads[i].classList.remove("lit"), ms);
  };
  const drawDots = () => dots.replaceChildren(...cur().seq.map((_, i) => h("i", i < input ? "on" : "")));
  const gap = opts.slow ? 950 : 650;
  const play = () => {
    accepting = false; input = 0; drawDots();
    const r = cur();
    const head = opts.rounds ? `Round ${round + 1} of ${opts.rounds.length}` : `Chain of ${r.seq.length}`;
    status.textContent = `${head}: watch closely…${r.reverse ? " then play it BACKWARDS!" : ""}`;
    p.el.classList.toggle("reverse", r.reverse);
    p.el.dataset.state = "watch";
    r.seq.forEach((n, i) => later(() => light(n, gap * 0.65), 800 + i * gap));
    later(() => { accepting = true; p.el.dataset.state = "play"; status.textContent = r.reverse ? "↩ Your turn. Play it backwards!" : "Your turn!"; }, 800 + r.seq.length * gap);
  };
  const press = (i: number) => {
    if (!accepting) return;
    light(i, 220);
    const want = expectedLanterns(cur());
    if (want[input] !== i) {
      accepting = false; p.el.dataset.state = "wait"; sound.bad(); opts.onMiss?.();
      if (!opts.rounds) { status.textContent = "The lanterns flicker out."; later(() => { alive = false; ui.closeAll(); opts.done(round === 0 ? 0 : endless.seq.length - 1); }, 900); return; }
      status.textContent = "Oops! Watch again.";
      later(play, 1000);
      return;
    }
    input += 1; drawDots();
    if (input < want.length) return;
    accepting = false; p.el.dataset.state = "wait"; round += 1;
    later(() => sound.ok(), 250);
    if (opts.rounds && round >= opts.rounds.length) { status.textContent = "Perfect!"; later(() => { alive = false; ui.closeAll(); opts.done(round); }, 900); return; }
    if (!opts.rounds) endless.seq.push(rng.int(0, 3));
    status.textContent = "Lovely!";
    later(play, 1000);
  };
  pads.forEach((b, i) => {
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); press(i); });
    b.addEventListener("click", (e) => { if (e.detail === 0) press(i); });
  });
  p.onKey = (e) => { const n = Number(e.key); if (n >= 1 && n <= 4 && !e.repeat) press(n - 1); };
  p.body.append(status, dots, h("div", "pads", pads));
  play();
}
