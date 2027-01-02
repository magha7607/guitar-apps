import { sound } from "../audio";
import { BOTTOMS, HAIRS, ITEMS, itemById, PAINTS, SKINS, SLOT_NAMES, TOPS, UPGRADES, type Item } from "../core/catalog";
import { CREDITS } from "../core/credits";
import { areaById, RACES, RAMPS, regionAt, SPARKS, spotById, STATIONS, trip } from "../core/map";
import { flashSale, outfitStats, tvQuiz, type CodePuzzle, type EditPuzzle, type SchedulePuzzle } from "../core/puzzles";
import * as R from "../core/rules";
import type { Settings } from "../core/settings";
import { GAME_URL, shareGame } from "../core/share";
import type { Line } from "../core/story";
import { EMOTES, FILTERS, HAIR_STYLES, MISSIONS, type Emote, type Filter, type HairStyle, type Look, type SaveData, type Slot, type SpotId, type StationId, type Worn } from "../core/types";
import { btn, h, icon } from "./dom";
import { drawFullMap, drawRegion, type MapView } from "./mapdraw";
import type { Panel, UI } from "./ui";
import { clueList, itemSwatch, numPad, quiz, sorter } from "./widgets";

export interface Host {
  ui: UI;
  s: SaveData;
  settings: Settings;
  thumbs: Map<number, string>;
  apply: (o: R.Outcome, p?: Panel) => boolean;
  refresh: () => void;
  preview: (w: Worn | null, look?: Look) => void;
  applySettings: () => void;
  mapView: () => MapView;
  travel: (id: StationId, mode?: R.TravelMode) => void;
  hop: (i: number) => void;
  startRace: (id: string) => void;
  summon: (k: "scooter" | "car") => void;
  unstick: () => void;
  quit: () => void;
  shoot: (spot: SpotId, e: Emote | null, f: Filter) => void;
  camPose: (e: Emote | null, f: Filter) => void;
  endCam: () => void;
}

const money = (n: number) => `$${n.toLocaleString("en-CA")}`;

export function dialogue(ui: UI, lines: Line[], done?: () => void, calm = false) {
  let i = 0, timer = 0, full = "";
  const who = h("b", "who"), text = h("p", { "aria-live": "polite" }), more = h("span", "more", "Tap to continue ▸");
  const box = h("button", { type: "button", class: "dialogue", "data-focus": true }, who, text, more);
  const el = h("div", "dialogue-wrap", box);
  const finish = () => { clearInterval(timer); ui.closeAll(); done?.(); };
  const p = ui.custom(el, { onClose: () => { clearInterval(timer); done?.(); } });
  const show = () => {
    [who.textContent, full] = lines[i];
    clearInterval(timer);
    sound.talk();
    if (calm) { text.textContent = full; return; }
    const chars = [...full];
    let n = 0;
    text.textContent = "";
    timer = window.setInterval(() => {
      n += 2; text.textContent = chars.slice(0, n).join("");
      if (n % 8 === 0) sound.talk();
      if (n >= chars.length) { clearInterval(timer); timer = 0; }
    }, 22);
  };
  const next = () => {
    if (timer) { clearInterval(timer); timer = 0; text.textContent = full; return; }
    i += 1;
    if (i >= lines.length) finish(); else show();
  };
  el.addEventListener("click", next);
  p.onKey = (e) => { if (["Enter", "Space", "KeyE"].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) next(); } };
  show();
}

export function choice(ui: UI, title: string, icon: string, text: string, opts: [string, () => void, string?][]) {
  const p = ui.panel(title, { icon, cls: "choice" });
  p.body.append(h("p", null, text), h("div", "stack", opts.map(([l, f, c], i) => btn(l, () => { ui.closeAll(); f(); }, c ?? (i ? "" : "primary"), i ? {} : { "data-focus": true }))));
  return p;
}

function hintBtn(g: Host, after: () => void) {
  if (!R.hintText(g.s)) return null;
  const cost = g.s.hinted.includes(g.s.stage) ? 0 : R.hintCost(g.s);
  return btn(cost ? `💡 Hint $${cost}` : "💡 Hint", () => { const o = R.buyHint(g.s); g.refresh(); if (o.ok) after(); }, "ghost hint");
}
const hintBox = (g: Host) => (g.s.hinted.includes(g.s.stage) && R.hintText(g.s) ? h("p", "hintbox", `💡 ${R.hintText(g.s)}`) : null);

/* ---------- shops ---------- */
function tabs<T extends string>(list: [T, string][], cur: T, pick: (t: T) => void) {
  return h("div", { class: "tabs", role: "tablist" }, list.map(([id, l]) => btn(l, () => pick(id), `tab ${id === cur ? "on" : ""}`, { role: "tab", "aria-selected": String(id === cur) })));
}
const SLOTS: Slot[] = ["top", "bottom", "shoes", "extra"];
const tags = (it: Item) => h("span", "tags", it.starlight ? h("em", "star", "★ Starlight") : null, h("em", null, `✦ ${it.style} style`));

export function outfitShop(g: Host) {
  const pz = R.puzzles(g.s).outfit;
  const cart: Partial<Record<Slot, string>> = {};
  let tab: Slot = "top";
  const p = g.ui.panel("Sparkle Galleria", { icon: "🛍️", cls: "side", wide: true, onClose: () => g.preview(null) });
  const ids = () => Object.values(cart).filter(Boolean) as string[];
  const draw = () => {
    const st = outfitStats(pz, ids());
    const reveal = pz.showSale || g.s.hinted.includes("outfit");
    g.preview({ top: null, bottom: null, shoes: null, extra: null, ...cart });
    const scroll = p.body.scrollTop;
    p.body.replaceChildren(
      h("div", "reqs",
        h("span", null, `Budget ${money(pz.budget)}`),
        h("span", st.stars >= pz.stars ? "met" : "", `★ ${st.stars}/${pz.stars}`),
        h("span", st.style >= pz.style ? "met" : "", `✦ ${st.style}/${pz.style} style`),
        reveal ? h("span", st.total > pz.budget ? "over" : "", `Total ${money(st.total)}`) : null),
      hintBox(g) ?? "",
      tabs(SLOTS.map((s) => [s, `${cart[s] ? "✓ " : ""}${SLOT_NAMES[s]}`]), tab, (t) => { tab = t; draw(); }),
      h("div", "grid", pz.shelf.filter((x) => x.item.slot === tab).map((x) => {
        const on = cart[tab] === x.item.id;
        return h("button", { type: "button", class: `item ${on ? "on" : ""}`, "aria-pressed": String(on), "data-item": x.item.id, on: () => { if (on) delete cart[tab]; else cart[tab] = x.item.id; p.msg(""); draw(); } },
          itemSwatch(x.item), h("b", null, x.item.name), tags(x.item),
          h("span", "price", x.off ? [h("s", reveal ? "" : "plain", money(x.price)), h("em", "sale", `${x.off}% off`), reveal ? h("strong", null, money(x.sale)) : null] : h("strong", null, money(x.price))));
      })),
      tab === "extra" ? h("p", "muted", "Accessories are optional.") : "",
    );
    p.body.scrollTop = scroll;
    const nextTab = SLOTS.slice(0, 3).find((s) => !cart[s]);
    p.foot.replaceChildren(...[hintBtn(g, draw), nextTab && cart[tab] ? btn(`Next: ${SLOT_NAMES[nextTab]}`, () => { tab = nextTab; draw(); }, "primary") : btn("Check out", checkout, "primary")].filter((x): x is HTMLButtonElement => !!x));
  };
  const buy = (guess?: number) => {
    const o = R.buyOutfit(g.s, ids(), guess);
    if (o.ok) { g.preview(null); g.ui.closeAll(); }
    g.apply(o, p);
  };
  const checkout = () => {
    if (!pz.askTotal) return buy();
    const st = outfitStats(pz, ids());
    if (!st.count("top") || !st.count("bottom") || !st.count("shoes") || st.stars < pz.stars || st.style < pz.style) return buy(0);
    const pad = numPad(p, "$", buy);
    g.ui.guard();
    p.el.classList.add("paying");
    p.body.replaceChildren(h("div", "split padded",
      h("div", null, h("p", null, h("b", null, "Cashier: "), "What does your outfit cost after the discounts?"),
        clueList(pz.shelf.filter((x) => ids().includes(x.item.id)).map((x) => `${x.item.name}: ${money(x.price)}${x.off ? `, ${x.off}% off` : ""}`))),
      pad.el));
    p.body.scrollTop = 0;
    p.msg("");
    p.foot.replaceChildren(btn("Back", () => { p.onKey = undefined; p.el.classList.remove("paying"); p.msg(""); draw(); }, "ghost"), btn("Pay", pad.submit, "primary"));
  };
  draw();
}

export function boutique(g: Host, mode: "shop" | "closet" = "shop") {
  let tab: Slot = "top";
  let trying: string | null = null;
  const p = g.ui.panel(mode === "shop" ? "Sparkle Galleria" : "My Closet", { icon: mode === "shop" ? "🛍️" : "👗", cls: "side", wide: true, onClose: () => g.preview(null) });
  const draw = () => {
    const list = ITEMS.filter((i) => i.slot === tab && (mode === "shop" ? i.tier !== "reward" : g.s.owned.includes(i.id)));
    const scroll = p.body.scrollTop;
    p.body.replaceChildren(
      h("div", "reqs", h("span", null, `💰 ${money(g.s.money)}`), h("span", "met", `✦ ${R.styleScore(g.s)} style`), h("span", null, `+${Math.floor(R.styleScore(g.s) / 2)} fans per gig`)),
      tabs(SLOTS.map((s) => [s, SLOT_NAMES[s]]), tab, (t) => { tab = t; trying = null; g.preview(g.s.worn); draw(); }),
      h("div", "grid", [
        mode === "closet" ? h("button", { type: "button", class: `item ${g.s.worn[tab] ? "" : "on"}`, on: () => { R.wear(g.s, tab, null); g.refresh(); g.preview(g.s.worn); draw(); } }, h("span", "swatch", "🙂"), h("b", null, tab === "extra" ? "None" : "Everyday basics")) : null,
        ...list.map((it) => {
          const owned = g.s.owned.includes(it.id), on = g.s.worn[tab] === it.id;
          return h("button", { type: "button", class: `item ${on ? "on" : ""} ${trying === it.id ? "trying" : ""}`, "data-item": it.id, on: () => {
            p.msg("");
            if (owned) { trying = null; R.wear(g.s, tab, on ? null : it.id); g.refresh(); g.preview(g.s.worn); }
            else { trying = it.id; g.preview({ ...g.s.worn, [tab]: it.id }); }
            draw();
          } }, itemSwatch(it), h("b", null, it.name), tags(it), h("span", "price", owned ? h("em", null, on ? "Wearing" : "Owned") : h("strong", null, money(it.price))));
        }),
      ]),
      !list.length ? h("p", "muted", "Nothing here yet. Visit Sparkle Galleria!") : "",
    );
    p.body.scrollTop = scroll;
    const t = itemById(trying);
    p.foot.replaceChildren(t ? btn(`Buy ${t.name} · ${money(t.price)}`, () => { if (g.apply(R.buyItem(g.s, t.id), p)) { sound.coin(); trying = null; g.preview(g.s.worn); draw(); } }, "primary") : btn("Done", p.close, "primary"));
  };
  g.preview(g.s.worn);
  draw();
}

export function garage(g: Host) {
  const p = g.ui.panel("Gear Garage", { icon: "🔧", wide: true });
  const draw = () => {
    const scroll = p.body.scrollTop;
    p.body.replaceChildren(h("div", "reqs", h("span", null, `💰 ${money(g.s.money)}`)),
      h("div", "list", UPGRADES.map((u) => {
        const own = g.s.upgrades.includes(u.id);
        return h("div", "rowitem", h("span", "big", u.icon), h("div", "grow", h("b", null, u.name), h("small", null, u.desc)),
          btn(own ? "✓ Owned" : money(u.price), () => { if (g.apply(R.buyUpgrade(g.s, u.id), p)) { sound.coin(); draw(); } }, own ? "ghost" : "primary", { disabled: own, "aria-label": own ? `${u.name} owned` : `Buy ${u.name} for $${u.price}` }));
      })),
      h("h3", null, "Ride paint"),
      h("div", "paints", PAINTS.map((c) => h("button", { type: "button", class: `paint ${g.s.paint === c.id ? "on" : ""}`, style: `--c:${c.color}`, on: () => { if (g.apply(R.buyPaint(g.s, c.id), p)) draw(); } }, h("i"), `${c.name}`, h("small", null, R.ownsPaint(g.s, c.id) ? (g.s.paint === c.id ? "On" : "Owned") : money(c.price))))));
    p.body.scrollTop = scroll;
  };
  draw();
}

/* ---------- puzzles ---------- */
type OrderOpts = { hint?: boolean; submit: (given: (string | null)[]) => R.Outcome; after: (o: R.Outcome) => void };
function orderPanel(g: Host, title: string, icon: string, intro: Node[], items: string[], slots: string[], o: OrderOpts) {
  const p = g.ui.panel(title, { icon, wide: true, cls: "puzzle" });
  const s = sorter(items, slots);
  const left = h("div", "left");
  const draw = () => {
    left.replaceChildren(...intro, (o.hint && hintBox(g)) || "", s.pool);
    p.foot.replaceChildren(...[o.hint ? hintBtn(g, draw) : null, btn("Check", () => {
      const r = o.submit([...s.given]);
      if (r.ok) { g.ui.closeAll(); o.after(r); } else g.apply(r, p);
    }, "primary")].filter((x): x is HTMLButtonElement => !!x));
  };
  p.body.append(h("div", "split order", left, s.el));
  draw();
}
export const schedulePanel = (g: Host, pz: SchedulePuzzle, o: OrderOpts) =>
  orderPanel(g, "Fix the TV Schedule", "📺", [h("p", null, "Put each show in the right time slot."), clueList(pz.rules)], pz.shows, pz.slots, o);
export const editPanel = (g: Host, pz: EditPuzzle, o: OrderOpts) =>
  orderPanel(g, `Edit: ${pz.title}`, "🎞️", [h("p", null, "Tap the scenes in story order, from first to last.")], pz.scenes, pz.answer.map((_, i) => String(i + 1)), o);


export function codePanel(g: Host, pz: CodePuzzle, o: { hint?: boolean; submit: (n: number) => R.Outcome }) {
  const p = g.ui.panel("Backstage Code", { icon: "🔐", wide: true, cls: "puzzle" });
  const pad = numPad(p, "", (n) => { const r = o.submit(n); if (r.ok) g.ui.closeAll(); g.apply(r, p); }, pz.answer < 0);
  const left = h("div", "left");
  const draw = () => {
    left.replaceChildren(h("p", "formula", pz.formula), clueList(pz.clues.map((c) => `${c.label}: ${c.text}`)), (o.hint && hintBox(g)) || "");
    p.foot.replaceChildren(...[o.hint ? hintBtn(g, draw) : null, btn("Unlock", pad.submit, "primary")].filter((x): x is HTMLButtonElement => !!x));
  };
  p.body.append(h("div", "split padded", left, pad.el));
  draw();
}

export function startQuiz(g: Host, kind: "quiz" | "flash") {
  const seed = g.s.seed + g.s.gigCount * 31 + 1;
  quiz(g.ui, kind === "quiz" ? "TV Trivia" : "Flash Sale", kind === "quiz" ? "📺" : "🏷️", kind === "quiz" ? tvQuiz(seed) : flashSale(seed, g.s.difficulty), (n) => g.apply(R.finishQuiz(g.s, kind, n)));
}

export function travelMenu(g: Host, at: StationId, mode: R.TravelMode = "rail") {
  const icons = { downtown: "🏙️", ridge: "🌳", whitby: "⚓" };
  const road = mode === "road";
  const here = (road ? RAMPS : STATIONS).find((s) => s.id === at)!;
  const p = g.ui.panel(here.place, { icon: road ? "🛣️" : "🚆", cls: "choice" });
  const v = g.mapView();
  const goals = [...v.targets, ...(v.gig ? [v.gig] : [])].map((t) => regionAt(t.x, t.z));
  p.body.append(h("p", null, road ? "Where are we driving? A car is ready for you." : g.s.ride === "scooter" ? "Where to on the Lake Line? Your scooter comes along." : "Where to on the Lake Line? Rides are free."),
    h("div", "stack", [
      ...STATIONS.filter((s) => s.id !== at).map((s) => btn([`${icons[s.id]} ${s.name}${goals.includes(s.id) ? " ★" : ""}`, h("small", null, trip(at, s.id)[mode])], () => { g.ui.closeAll(); g.travel(s.id, mode); }, "primary trip-opt", { "data-to": s.id })),
      ...(!road && at === "downtown" ? [btn(["🚇 Subway to Yonge & Dundas", h("small", null, "Quick hop uptown")], () => { g.ui.closeAll(); g.hop(1); }, "trip-opt", { "data-to": "hop" })] : []),
    ]));
}

export function raceMenu(g: Host) {
  const p = g.ui.panel("City Races", { icon: "🏁" });
  p.body.append(h("p", null, "Ride through every gate before time runs out. I'll lend you a ride!"), h("div", "list", RACES.map((r) => {
    const locked = r.post && g.s.stage !== "done";
    return h("div", "rowitem", h("div", "grow", h("b", null, r.name), h("small", null, locked ? "Unlocks after the Starlight Social" : `${r.gates.length} gates · $${r.reward}${g.s.races[r.id] ? ` · Best ${g.s.races[r.id]}s` : ""}`)),
      btn(locked ? "🔒" : "Race!", () => { g.ui.closeAll(); g.startRace(r.id); }, "primary", { disabled: locked }));
  })));
}

/* ---------- camera ---------- */
export function cameraMode(g: Host, spot: SpotId) {
  let emote: Emote | null = null, filter: Filter = "clear";
  const gig = g.s.gig?.kind === "trend" && g.s.gig.spot === spot ? R.gigText(g.s) : null;
  const bar = h("div", "cambar");
  const draw = () => {
    g.camPose(emote, filter);
    bar.replaceChildren(
      h("div", "chips", EMOTES.map((e) => btn(R.EMOTE_NAMES[e], () => { emote = emote === e ? null : e; draw(); }, `chip ${emote === e ? "on" : ""}`, { "aria-pressed": String(emote === e) }))),
      h("div", "chips", FILTERS.map((f) => btn(R.FILTER_NAMES[f], () => { filter = f; draw(); }, `chip ${filter === f ? "on" : ""}`, { "aria-pressed": String(filter === f) }))));
  };
  const shoot = () => g.shoot(spot, emote, filter);
  const el = h("div", "camui",
    h("div", "camtop", h("b", null, h("i", "rec"), spotById(spot).title), gig ? h("span", null, gig) : null),
    h("div", "frame"),
    bar,
    h("div", "camside", btn("✕", () => p.close(), "round", { "aria-label": "Close camera" }), h("button", { type: "button", class: "shutter", "aria-label": "Take shot", "data-focus": true, on: shoot })));
  const p = g.ui.custom(el, { onClose: () => g.endCam() });
  p.onKey = (e) => { if (["KeyE", "KeyR", "Space"].includes(e.code) || (e.code === "Enter" && document.activeElement === document.body)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) shoot(); } };
  draw();
}

/* ---------- phone ---------- */
type App = "journal" | "map" | "feed" | "badges" | "rides";
export function phone(g: Host, app: App = "journal") {
  const p = g.ui.panel("My Phone", { icon: "📱", wide: true, cls: "phone" });
  const s = g.s;
  let near = false, wide = false;
  const draw = () => {
    const content = h("div", "app");
    let scrollTo = 0;
    p.foot.replaceChildren();
    if (app === "journal") {
      const o = R.objective(s);
      const gig = R.gigText(s);
      content.append(
        h("div", "progress", MISSIONS.map((m) => h("span", { class: R.isDone(s, m) ? "done" : s.stage === m ? "now" : "", title: R.MISSION_INFO[m].title }, R.MISSION_INFO[m].icon))),
        h("h3", null, o.title), h("p", null, o.text), o.steps.length ? clueList(o.steps) : "", hintBox(g) ?? "",
        gig ? h("div", "gigbox", h("b", null, "Current gig"), h("p", null, gig), btn("Cancel gig", () => { s.gig = null; g.refresh(); draw(); }, "ghost")) : "");
      const hb = hintBtn(g, draw);
      if (hb && !s.hinted.includes(s.stage)) p.foot.append(hb);
      p.foot.append(btn("Let's go!", p.close, "primary"));
    } else if (app === "map") {
      const short = innerHeight <= 500;
      const v = g.mapView(), A = areaById(regionAt(v.pos.x, v.pos.z));
      // Phones held sideways get a larger map of the whole area that scrolls.
      const tall = short && !wide;
      const c = h("canvas", { class: tall ? "fullmap tall" : "fullmap", width: tall ? 1000 : short ? 1100 : 840, height: tall ? Math.max(510, Math.round((1000 * A.gh) / A.gw)) : short ? 560 : 740, "aria-label": "City map" });
      if (tall) { content.classList.add("tallmap"); scrollTo = (v.pos.z - A.bounds.minZ) / A.gh; }
      if (wide) drawRegion(c, { here: regionAt(v.pos.x, v.pos.z), goals: [...v.targets, ...(v.gig ? [v.gig] : [])].map((t) => regionAt(t.x, t.z)) });
      else drawFullMap(c, v, near);
      content.classList.add("mapapp");
      p.foot.append(btn(wide ? "Local map" : "Whole region", () => { wide = !wide; draw(); }, "", { id: "region" }));
      if (!wide && !short) p.foot.append(btn(near ? "Whole area" : "Zoom in", () => { near = !near; draw(); }));
      content.append(c, h("p", "muted legend", h("span", null, h("i", { style: "color:#ff2e88" }, "★"), " Mission"), h("span", null, h("i", { style: "color:#00b894" }, "★"), " Gig"), h("span", null, h("i", { style: "color:#f0a800" }, "●"), " Photo spot"), h("span", null, "🚆 Lake Line"), h("span", null, "🛣️ Highway")));
    } else if (app === "feed") {
      content.append(h("div", "profile", h("div", null, h("b", null, s.followers.toLocaleString("en-CA")), "followers"), h("div", null, h("b", null, String(s.stats.photos)), "posts"), h("div", null, h("b", null, String(R.styleScore(s))), "style")));
      if (!s.photos.length) content.append(h("p", "muted", "No posts yet. Find a gold camera ring to film your first shot!"));
      content.append(h("div", "feed", s.photos.map((ph) => {
        const src = g.thumbs.get(ph.id);
        return h("figure", `f-${ph.filter}`, src ? h("img", { src, alt: spotById(ph.spot).title }) : h("div", "noimg", "📸"),
          h("figcaption", null, h("b", null, `♥ ${ph.likes.toLocaleString("en-CA")}`), ` ${spotById(ph.spot).title}`, h("small", null, R.CAPTIONS[ph.caption % R.CAPTIONS.length])));
      })));
    } else if (app === "badges") {
      content.append(h("p", null, `${s.badges.length} of ${R.BADGES.length} badges · ✨ ${s.sparks.length}/${SPARKS.length} sparks`),
        h("div", "badges", R.BADGES.map((b) => h("div", { class: `badge ${s.badges.includes(b.id) ? "got" : ""}` }, h("span", null, b.icon), h("b", null, b.name), h("small", null, b.desc)))));
    } else {
      const can = s.upgrades.includes("summon");
      content.append(h("div", "stack",
        can ? [btn("🛴 Call my scooter", () => { g.ui.closeAll(); g.summon("scooter"); }, "primary"), btn("🚗 Call my car", () => { g.ui.closeAll(); g.summon("car"); }, "primary")] : h("p", "muted", "Buy the Ride Whistle at the Gear Garage to call your rides from anywhere."),
        btn("🧭 Take me to the nearest station", () => { g.ui.closeAll(); g.unstick(); }, "ghost")));
    }
    p.body.replaceChildren(tabs<App | "closet">([["journal", "📓 Journal"], ["map", "🗺️ Map"], ["feed", "📸 Feed"], ["closet", "👗 Closet"], ["badges", "🏅 Badges"], ["rides", "🛴 Rides"]], app, (t) => { if (t === "closet") boutique(g, "closet"); else { app = t; draw(); } }), content);
    p.body.scrollTop = scrollTo ? scrollTo * p.body.scrollHeight - p.body.clientHeight / 2 : 0;
  };
  draw();
}

/* ---------- system ---------- */
export async function share(ui: UI) {
  const r = await shareGame();
  if (r === "copied") ui.toast("🔗 Link copied! Paste it anywhere to share.", "good");
  if (r === "manual") {
    // Never replace a screen that has no way back, such as the credits.
    if (ui.locked) return ui.toast(`Share this link: ${GAME_URL}`);
    const p = ui.panel("Share Toronto Dreams", { icon: "🔗" });
    const inp = h("input", { class: "linkbox", readonly: true, value: GAME_URL, "aria-label": "Game link" });
    p.body.append(h("p", null, "Copy this link to share the game:"), inp);
    p.foot.append(btn("Done", p.close, "primary"));
    inp.select();
  }
}

export function pauseMenu(g: Host) {
  const p = g.ui.panel("Paused", { icon: "⏸️", cls: "choice" });
  p.body.append(h("div", "stack two",
    btn("▶ Resume", p.close, "primary", { "data-focus": true }),
    btn("⚙️ Settings", () => settingsMenu(g, () => pauseMenu(g))),
    btn("❔ How to play", () => helpMenu(g.ui, () => pauseMenu(g))),
    btn([icon("share"), "Share game"], () => void share(g.ui)),
    btn("🗺️ Credits", () => creditsMenu(g.ui, () => pauseMenu(g))),
    btn("🏠 Save & quit", () => { g.ui.closeAll(); g.quit(); }, "ghost")));
}

export function creditsMenu(ui: UI, back?: () => void) {
  const p = ui.panel("Credits", { icon: "🗺️", onClose: back, cls: "about" });
  p.body.append(h("p", null, "Toronto Dreams is built on a real map of Toronto, Richmond Hill, and Whitby, made from free open data."),
    ...CREDITS.map((c) => h("section", null, h("h3", null, c.title), ...c.lines.map((l) => h("p", null, typeof l === "string" ? l : l.map((x) => (typeof x === "string" ? x : h("a", { href: x.href, target: "_blank", rel: "noopener noreferrer" }, x.text))))))));
  p.foot.append(btn("Read the ODbL", () => {
    const q = ui.panel("Open Database License 1.0", { icon: "📄", wide: true, onClose: () => creditsMenu(ui, back) });
    const pre = h("pre", "legal", "Loading…");
    q.body.append(pre);
    void import("../data/odbl.txt?raw").then((m) => { pre.textContent = m.default; }, () => { pre.textContent = "The license text could not be loaded. It is published at opendatacommons.org/licenses/odbl/1-0"; });
    q.foot.append(btn("Back", q.close, "primary"));
  }, "ghost"), btn("Done", p.close, "primary", { "data-focus": true }));
}

export function helpMenu(ui: UI, back?: () => void) {
  const p = ui.panel("How to play", { icon: "❔", onClose: back, wide: true });
  const rows = (r: [string, string][]) => h("dl", "help", r.flatMap(([a, b]) => [h("dt", null, a), h("dd", null, b)]));
  p.body.append(h("p", null, "Follow the pink star to your next goal. Solve puzzles, earn followers, and join The Starlings on stage! To reach Richmond Hill or Whitby, take the train or drive from a highway ramp."),
    h("div", "split even",
      h("div", null, h("h3", null, "Touch"), rows([["Left thumb", "Move. Push all the way to run."], ["Right thumb", "Drag to look around. Pinch to zoom."], ["Big button", "Talk, shop, film, or deliver."], ["Tap the card", "Open your journal and hints."], ["Tap the map", "See the whole map."]])),
      h("div", null, h("h3", null, "Keyboard"), rows([["W A S D", "Move (Shift to run)"], ["← → or drag", "Turn the camera"], ["E", "Interact"], ["F", "Hop on or off a ride"], ["Space", "Jump"], ["J / M", "Journal / Map"], ["G", "Emote"], ["H", "Hint"], ["Esc", "Pause"]]))));
  p.foot.append(btn("Got it", p.close, "primary", { "data-focus": true }));
}

export function settingsMenu(g: Host, back?: () => void) {
  const p = g.ui.panel("Settings", { icon: "⚙️", onClose: back, wide: true });
  const st = g.settings;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => { st[k] = v; g.applySettings(); };
  const range = (label: string, k: "music" | "sfx" | "sensitivity" | "textSize", min = 0, max = 1, step = 0.05) => {
    const i = h("input", { type: "range", min, max, step, value: st[k] });
    i.addEventListener("input", () => set(k, Number(i.value)));
    return h("label", "setting", h("span", null, label), i);
  };
  const toggle = (label: string, k: "calm" | "contrast" | "invertY" | "leftHanded" | "mouseLock" | "autoRun" | "guide") => {
    const i = h("input", { type: "checkbox", role: "switch", checked: st[k] });
    i.addEventListener("change", () => set(k, i.checked));
    return h("label", "setting", h("span", null, label), i);
  };
  const select = <K extends "quality" | "touch">(label: string, k: K, o: [Settings[K], string][]) => {
    const s = h("select", null, o.map(([v, l]) => h("option", { value: v }, l)));
    s.value = st[k];
    s.addEventListener("change", () => set(k, s.value as Settings[K]));
    return h("label", "setting", h("span", null, label), s);
  };
  p.body.append(h("div", "split even",
    h("div", null, h("h3", null, "Sound & picture"), range("Music", "music"), range("Sound effects", "sfx"),
      select("Graphics", "quality", [["auto", "Auto"], ["low", "Battery saver"], ["medium", "Balanced"], ["high", "Fancy"]]),
      range("Text size", "textSize", 0.85, 1.4), toggle("High contrast", "contrast"), toggle("Reduce motion", "calm")),
    h("div", null, h("h3", null, "Controls"), range("Camera speed", "sensitivity", 0.3, 2.5, 0.1), toggle("Invert camera up/down", "invertY"),
      select("Touch controls", "touch", [["auto", "Auto"], ["on", "Always on"], ["off", "Off"]]), toggle("Left-handed layout", "leftHanded"),
      toggle("Always run", "autoRun"), toggle("Guide arrow", "guide"), document.body.classList.contains("touch") ? null : toggle("Mouse lock (desktop)", "mouseLock"))));
  p.foot.append(btn("Done", p.close, "primary"));
}

const STYLE_NAMES: Record<HairStyle, string> = { long: "Long", bob: "Bob", buns: "Space buns", ponytail: "Ponytail", curly: "Curly", short: "Short", scarf: "Headscarf" };
export function lookEditor(look: Look, change: (l: Look) => void) {
  const el = h("div", "looks");
  const cur = { ...look };
  const draw = () => {
    const sw = (label: string, k: "skin" | "hair" | "top" | "bottom", list: string[]) => h("div", "lookrow", h("span", null, label),
      h("div", "swatches", list.map((c, i) => h("button", { type: "button", class: `sw ${cur[k] === c ? "on" : ""}`, style: `--c:${c}`, "aria-label": `${label} ${i + 1}`, "aria-pressed": String(cur[k] === c), on: () => { cur[k] = c; change({ ...cur }); draw(); } }))));
    el.replaceChildren(
      h("div", "lookrow", h("span", null, "Style"), h("div", "chips", HAIR_STYLES.map((s) => btn(STYLE_NAMES[s], () => { cur.style = s; change({ ...cur }); draw(); }, `chip ${cur.style === s ? "on" : ""}`)))),
      sw("Skin", "skin", SKINS), sw("Hair", "hair", HAIRS), sw("Top", "top", TOPS), sw("Bottoms", "bottom", BOTTOMS));
  };
  draw();
  return el;
}
