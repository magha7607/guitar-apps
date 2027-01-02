import { ITEMS, itemById, type Item } from "./catalog";
import { CLUES, SPOTS, STOPS, spotById } from "./map";
import { permutations, subRng, type Rng } from "./rng";
import { CLUE_IDS, STOP_IDS, type ClueId, type Difficulty, type Result, type Slot, type SpotId, type StopId } from "./types";

const lvl = <T>(d: Difficulty, relaxed: T, classic: T, expert: T): T => (d === "relaxed" ? relaxed : d === "classic" ? classic : expert);
export const fail = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

/* ---------------- Ordering logic (shared by viral and TV) ---------------- */

type OrderClue = { text: string; test: (order: number[]) => boolean; weight: number };

function orderClues(n: number, truth: number[], name: (i: number) => string, d: Difficulty, words: { unit: string; first: string; last: string; before: string; after: string; rightBefore: string; slot: (i: number) => string }): OrderClue[] {
  const pos = (o: number[], v: number) => o.indexOf(v);
  const out: OrderClue[] = [];
  for (let a = 0; a < n; a += 1) {
    const pa = pos(truth, a);
    const A = name(a);
    if (d !== "expert") {
      if (pa === 0) out.push({ text: `${A} ${words.first}.`, test: (o) => o[0] === a, weight: 1 });
      if (pa === n - 1) out.push({ text: `${A} ${words.last}.`, test: (o) => o[n - 1] === a, weight: 1 });
    }
    if (pa !== 0) out.push({ text: `${A} ${words.first.replace(/^is /, "is not ")}.`, test: (o) => o[0] !== a, weight: 3 });
    if (pa !== n - 1) out.push({ text: `${A} ${words.last.replace(/^is /, "is not ")}.`, test: (o) => o[n - 1] !== a, weight: 3 });
    for (let s = 1; s < n - 1; s += 1) {
      if (s !== pa) out.push({ text: `${A} is not ${words.slot(s)}.`, test: (o) => o[s] !== a, weight: 3 });
      else if (d === "relaxed") out.push({ text: `${A} is ${words.slot(s)}.`, test: (o) => o[s] === a, weight: 1 });
    }
    for (let b = 0; b < n; b += 1) {
      const pb = pos(truth, b);
      if (pb <= pa) continue;
      const B = name(b);
      out.push({ text: `${A} ${words.before} ${B}.`, test: (o) => pos(o, a) < pos(o, b), weight: 2 });
      out.push({ text: `${B} ${words.after} ${A}.`, test: (o) => pos(o, a) < pos(o, b), weight: 2 });
      if (pb === pa + 1) out.push({ text: `${A} ${words.rightBefore} ${B}.`, test: (o) => pos(o, b) - pos(o, a) === 1, weight: 2 });
      else {
        out.push({ text: `${A} and ${B} are not next to each other.`, test: (o) => Math.abs(pos(o, a) - pos(o, b)) > 1, weight: 3 });
        if (pb === pa + 2) out.push({ text: `Exactly one ${words.unit} sits between ${A} and ${B}.`, test: (o) => Math.abs(pos(o, a) - pos(o, b)) === 2, weight: 3 });
      }
    }
  }
  return out;
}

/** Pick clues until exactly one ordering fits, then drop redundant ones. */
function uniqueClues(rng: Rng, n: number, pool: OrderClue[], d: Difficulty): string[] {
  const all = permutations([...Array(n).keys()]);
  const want = lvl(d, 1, 2, 3);
  const ranked = rng.shuffle(pool).sort((p, q) => Math.abs(p.weight - want) - Math.abs(q.weight - want));
  let left = all;
  let chosen: OrderClue[] = [];
  for (const c of ranked) {
    const next = left.filter(c.test);
    if (next.length < left.length) {
      chosen.push(c);
      left = next;
    }
    if (left.length === 1) break;
  }
  for (const c of [...chosen]) {
    const rest = chosen.filter((x) => x !== c);
    if (all.filter((o) => rest.every((r) => r.test(o))).length === 1) chosen = rest;
  }
  return rng.shuffle(chosen).map((c) => c.text);
}

/* ---------------- 1. Outfit budget ---------------- */

export type Shelf = { item: Item; price: number; off: number; sale: number };
export type OutfitPuzzle = { shelf: Shelf[]; budget: number; stars: number; style: number; askTotal: boolean; showSale: boolean; example: string[] };

const DISCOUNTS: [number, number][] = [[20, 25], [20, 50], [20, 10], [24, 25], [24, 50], [28, 25], [30, 10], [30, 20], [30, 50], [32, 25], [36, 25], [40, 10], [40, 20], [40, 25], [40, 50], [48, 25], [50, 10], [50, 20], [60, 25], [60, 50], [16, 25], [16, 50]];

export function outfitStats(p: OutfitPuzzle, ids: string[]) {
  const picked = p.shelf.filter((s) => ids.includes(s.item.id));
  return {
    total: picked.reduce((t, s) => t + s.sale, 0),
    stars: picked.filter((s) => s.item.starlight).length,
    style: picked.reduce((t, s) => t + s.item.style, 0),
    count: (slot: Slot) => picked.filter((s) => s.item.slot === slot).length,
  };
}

export function outfitSolutions(p: OutfitPuzzle): { ids: string[]; total: number; stars: number; style: number }[] {
  const of = (slot: Slot) => p.shelf.filter((s) => s.item.slot === slot);
  const out: { ids: string[]; total: number; stars: number; style: number }[] = [];
  for (const t of of("top")) for (const b of of("bottom")) for (const s of of("shoes")) for (const e of [null, ...of("extra")]) {
    const set = e ? [t, b, s, e] : [t, b, s];
    out.push({ ids: set.map((x) => x.item.id), total: set.reduce((a, x) => a + x.sale, 0), stars: set.filter((x) => x.item.starlight).length, style: set.reduce((a, x) => a + x.item.style, 0) });
  }
  return out;
}

export function makeOutfit(seed: number, d: Difficulty): OutfitPuzzle {
  const rng = subRng(seed, "outfit");
  const starters = ITEMS.filter((i) => i.tier === "starter");
  const shelf: Shelf[] = starters.map((item) => {
    const near = DISCOUNTS.filter(([p, off]) => Math.abs(p - item.price) <= 8 && (d !== "relaxed" || off !== 20));
    if (rng.next() < 0.55 && near.length) {
      const [price, off] = rng.pick(near);
      return { item, price, off, sale: (price * (100 - off)) / 100 };
    }
    const price = item.price + rng.int(-2, 3) * 2;
    return { item, price, off: 0, sale: price };
  });
  const p: OutfitPuzzle = { shelf, budget: 0, stars: lvl(d, 1, 2, 2), style: 0, askTotal: d !== "relaxed", showSale: d === "relaxed", example: [] };
  const combos = outfitSolutions(p).filter((c) => c.stars >= p.stars);
  // Choose a style bar, then a budget that only a handful of outfits can meet.
  const target = rng.pick(combos.filter((c) => c.total >= 62 && c.total <= 84 && c.style >= lvl(d, 5, 7, 8))) ?? combos.sort((a, b) => a.total - b.total)[0];
  p.style = target.style;
  const fits = combos.filter((c) => c.style >= p.style).sort((a, b) => a.total - b.total);
  const allowed = lvl(d, 8, 4, 2);
  p.budget = fits[Math.min(allowed, fits.length) - 1].total;
  if (d === "relaxed") p.budget += 4;
  p.example = fits[0].ids;
  return p;
}

export function checkOutfit(p: OutfitPuzzle, ids: string[], money: number, guess?: number): Result<{ total: number }> {
  const s = outfitStats(p, ids);
  if (s.count("top") !== 1) return fail("Pick one top.");
  if (s.count("bottom") !== 1) return fail("Pick one pair of bottoms.");
  if (s.count("shoes") !== 1) return fail("Pick one pair of shoes.");
  if (s.count("extra") > 1) return fail("One accessory at most.");
  if (s.stars < p.stars) return fail(`The dress code needs ${p.stars} Starlight piece${p.stars > 1 ? "s" : ""}. You have ${s.stars}.`);
  if (s.style < p.style) return fail(`You need ${p.style} style points. This outfit has ${s.style}.`);
  if (p.askTotal && guess !== s.total) {
    if (guess === undefined || !Number.isFinite(guess)) return fail("Work out the total and type it in.");
    return fail(guess < s.total ? "The cashier frowns. The real total is higher than that." : "The cashier smiles. The real total is lower than that.");
  }
  if (s.total > p.budget) return fail(`That costs $${s.total}, which is $${s.total - p.budget} over budget.`);
  if (s.total > money) return fail("You don't have enough money for that.");
  return { ok: true, total: s.total };
}

/* ---------------- 2. Viral video ---------------- */

export type ViralPuzzle = { order: SpotId[]; listed: { id: SpotId; clue: string }[]; rules: string[] };

export function makeViral(seed: number, d: Difficulty): ViralPuzzle {
  const rng = subRng(seed, "viral");
  const n = lvl(d, 3, 4, 4);
  const chosen = rng.shuffle(SPOTS).slice(0, n);
  const nick: Record<SpotId, string> = { needle: "The tower shot", square: "The screens shot", pier: "The lake shot", sign: "The letters shot", wheel: "The circle shot", mural: "The colours shot" };
  const name = (i: number) => (d === "relaxed" ? chosen[i].title : nick[chosen[i].id]);
  const truth = rng.shuffle([...Array(n).keys()]);
  const pool = orderClues(n, truth, name, d, { unit: "shot", first: "is first", last: "is last", before: "comes sometime before", after: "comes sometime after", rightBefore: "comes right before", slot: (i) => ["first", "second", "third", "fourth"][i] });
  const rules = uniqueClues(rng, n, pool, d).map(lowerInner);
  return {
    order: truth.map((i) => chosen[i].id),
    listed: chosen.map((s) => ({ id: s.id, clue: d === "relaxed" ? `${s.title}: ${rng.pick(s.riddles)}` : `${nick[s.id]}: ${rng.pick(s.riddles)}` })),
    rules,
  };
}
const lowerInner = (t: string) => t.replace(/(?!^)\bThe (?=\w+ shot)/g, "the ");

export function checkShot(p: ViralPuzzle, filmed: SpotId[], spot: SpotId, facing: boolean): Result<{ filmed: SpotId[] }> {
  const expected = p.order[filmed.length];
  if (!expected) return fail("The video is already finished.");
  if (!p.order.includes(spot)) return fail(`${spotById(spot).title} isn't on Cam's shot list.`);
  if (filmed.includes(spot)) return fail("You already filmed this one.");
  if (!facing) return fail("Turn the camera toward the landmark first.");
  if (spot !== expected) return fail("Right place, wrong order. Check the rules in your journal.");
  return { ok: true, filmed: [...filmed, spot] };
}

/* ---------------- 3. Showtime route ---------------- */

export type RoutePuzzle = { order: StopId[]; times: Record<StopId, number>; notes: string[] };

export function clock(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "p.m." : "a.m."}`;
}
export function span(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const hs = h ? `${h} hour${h > 1 ? "s" : ""}` : "";
  const ms = m ? `${m} minutes` : "";
  return hs && ms ? `${hs} ${ms}` : hs || ms;
}

export function makeRoute(seed: number, d: Difficulty): RoutePuzzle {
  const rng = subRng(seed, "route");
  const n = lvl(d, 3, 4, 4);
  const order = rng.shuffle(STOP_IDS).slice(0, n);
  const gaps = lvl(d, [30, 45, 60], [25, 35, 40, 50, 75], [35, 45, 55, 70, 85, 95]);
  const times = {} as Record<StopId, number>;
  let t = rng.pick([13, 14, 15]) * 60 + rng.pick([10, 15, 20, 40, 45]);
  for (const id of order) {
    times[id] = t;
    t += rng.pick(gaps);
  }
  const nm = (id: StopId) => STOPS[id].name;
  const anchor = rng.int(0, n - 1);
  const known = [order[anchor]];
  const notes = [`The show at ${nm(order[anchor])} starts at ${clock(times[order[anchor]])}`];
  for (const id of rng.shuffle(order.filter((o) => o !== order[anchor]))) {
    const ref = d === "relaxed" ? order[anchor] : known[known.length - 1];
    const diff = times[id] - times[ref];
    const rel = `${span(Math.abs(diff))} ${diff > 0 ? "after" : "before"}`;
    if (d === "expert" && rng.next() < 0.6) {
      const len = rng.pick([40, 45, 50, 65, 75]);
      const endDiff = diff - len;
      if (endDiff !== 0) {
        notes.push(`The ${nm(ref)} show lasts ${span(len)}. The ${nm(id)} show starts ${span(Math.abs(endDiff))} ${endDiff > 0 ? "after" : "before"} the ${nm(ref)} show ends.`);
        known.push(id);
        continue;
      }
    }
    if (d !== "relaxed" && rng.next() < 0.4) {
      const inv = `${span(Math.abs(diff))} ${diff > 0 ? "before" : "after"}`;
      notes.push(`The ${nm(ref)} show starts ${inv} the ${nm(id)} show.`);
    } else notes.push(`The ${nm(id)} show starts ${rel} the ${nm(ref)} show.`);
    known.push(id);
  }
  return { order, times, notes: d === "relaxed" ? notes : [notes[0], ...rng.shuffle(notes.slice(1))] };
}

export function checkDelivery(p: RoutePuzzle, delivered: StopId[], stop: StopId): Result<{ delivered: StopId[] }> {
  const expected = p.order[delivered.length];
  if (!expected) return fail("Every bag is delivered.");
  if (delivered.includes(stop)) return fail("This stop already has its bag.");
  if (stop !== expected) return fail(`${STOPS[stop].host}: "Thanks, but another show starts before ours!"`);
  return { ok: true, delivered: [...delivered, stop] };
}

/* ---------------- 4. TV studio ---------------- */

export const TV_SHOW = "Rooftop Rangers";
export const TV_CAST = ["Maya", "Theo", "Priya", "Jules", "Biscuit the dog"];

export type SchedulePuzzle = { shows: string[]; slots: string[]; answer: string[]; rules: string[] };
const EPISODES = ["Garden Party", "The Lost Kite", "Bake-Off", "Talent Night", "Snow Day", "The Big Move", "Pigeon Patrol", "Star Gazers"];

export function makeSchedule(seed: number, d: Difficulty): SchedulePuzzle {
  const rng = subRng(seed, "schedule");
  const n = lvl(d, 3, 4, 5);
  const shows = rng.shuffle(EPISODES).slice(0, n);
  const slots = ["4:00", "4:30", "5:00", "5:30", "6:00"].slice(0, n);
  const truth = rng.shuffle([...Array(n).keys()]);
  const pool = orderClues(n, truth, (i) => `"${shows[i]}"`, d, { unit: "show", first: "is the earliest show", last: "is the latest show", before: "airs sometime before", after: "airs sometime after", rightBefore: "airs right before", slot: (i) => `at ${slots[i]}` });
  return { shows, slots, answer: truth.map((i) => shows[i]), rules: uniqueClues(rng, n, pool, d) };
}

export type EditPuzzle = { title: string; scenes: string[]; answer: string[] };
const STORYLINES: { title: string; scenes: string[] }[] = [
  { title: "The Great Tomato", scenes: [
    "Maya finds a mystery seed packet with no label.",
    "The Rangers plant the mystery seeds in an empty pot.",
    "A tiny green sprout pokes out of the soil.",
    "The sprout grows taller than Theo and sprouts yellow flowers.",
    "One giant tomato hangs where the flowers were.",
    "The Rangers carry the giant tomato to the county fair.",
    "Their tomato wins a blue ribbon at the fair.",
  ] },
  { title: "Biscuit's Big Day", scenes: [
    "Priya notices Biscuit's leash hanging by an empty dog bed.",
    "The Rangers draw 'Lost Dog' posters of Biscuit.",
    "They tape the posters all over the neighbourhood.",
    "A baker sees a poster and phones Priya.",
    "Following the baker's tip, they run to the bakery.",
    "Inside the bakery they find Biscuit covered in flour.",
    "Back home, they give floury Biscuit a bubble bath.",
  ] },
  { title: "The Talent Show", scenes: [
    "Jules reads a flyer calling for talent show acts.",
    "Inspired by the flyer, Jules writes a brand-new song.",
    "Theo hears the new song and offers to play drums.",
    "The duo rehearses until the neighbours complain.",
    "On show night, the duo waits nervously backstage.",
    "They walk on stage and perform the song.",
    "After the final note, the crowd gives a standing ovation.",
  ] },
  { title: "Kite Over the City", scenes: [
    "The Rangers buy paper and string to build a kite.",
    "They glue the paper onto the frame and paint a maple leaf.",
    "With the paint dry, they carry the kite up to the roof.",
    "A gust lifts the kite high above the rooftop.",
    "The string snaps and the kite drifts away.",
    "They chase the drifting kite down to the harbour.",
    "A sailor fishes the soggy kite out of the lake and returns it.",
  ] },
];

export function makeEdit(seed: number, d: Difficulty): EditPuzzle {
  const rng = subRng(seed, "edit");
  const story = rng.pick(STORYLINES);
  const n = lvl(d, 4, 5, 7);
  const keep = n === 7 ? [0, 1, 2, 3, 4, 5, 6] : n === 5 ? [0, 1, 3, 5, 6] : [0, 2, 4, 6];
  const answer = keep.map((i) => story.scenes[i]);
  let scenes = rng.shuffle(answer);
  while (scenes.filter((s, i) => s === answer[i]).length > 1) scenes = rng.shuffle(answer);
  return { title: story.title, scenes, answer };
}

export function checkOrder(answer: string[], given: (string | null)[]): Result {
  if (given.length !== answer.length || given.some((g) => !g)) return fail("Fill every slot first.");
  const right = given.filter((g, i) => g === answer[i]).length;
  return right === answer.length ? { ok: true } : fail(`${right} of ${answer.length} are in the right place. Keep trying!`);
}

/* ---------------- 5. Backstage code ---------------- */

export type Clue = { id: ClueId; label: string; text: string; value: number };
export type CodePuzzle = { clues: Clue[]; formula: string; answer: number; explain: string };

export function makeCode(seed: number, d: Difficulty): CodePuzzle {
  const rng = subRng(seed, "code");
  const a = rng.int(3, 6);
  const b = rng.int(3, 9);
  const c = rng.int(2, 9);
  const riddle = (v: number, thing: string, plain: string): string => {
    if (d === "relaxed") return plain;
    const k = rng.int(2, 9);
    const m = rng.int(2, 5);
    const opts = d === "classic"
      ? [`There are half as many ${thing} as the ${v * 2} balloons outside.`, `There are ${k} fewer ${thing} than the ${v + k} pigeons on the roof.`, `If you doubled the number of ${thing} and added ${k}, you'd get ${v * 2 + k}.`]
      : [`Triple the number of ${thing}, subtract ${k}, and you get ${v * 3 - k}.`, `To count the ${thing}, find the width of a stage with area ${v * m * 3} and length ${m * 3}.`, `${m} groups of ${thing} plus ${k} extra make ${v * m + k}. How many in one group?`];
    return rng.pick(opts);
  };
  const clues: Clue[] = [
    { id: "square", label: "Singers", value: a, text: riddle(a, "singers", `The Starlings have ${a} singers on stage tonight.`) },
    { id: "mall", label: "Lights", value: b, text: riddle(b, "spotlights", `${b} spotlights will shine on the stage.`) },
    { id: "needle", label: "Drums", value: c, text: riddle(c, "drums", `The drum kit has ${c} drums.`) },
  ];
  const forms: [string, number, string][] = lvl(d,
    [["Singers × Lights + Drums", a * b + c, `${a} × ${b} + ${c}`], ["Lights × Drums − Singers", b * c - a, `${b} × ${c} − ${a}`]],
    [["Singers + Lights × Drums", a + b * c, `${a} + ${b} × ${c}`], ["(Singers + Drums) × Lights", (a + c) * b, `(${a} + ${c}) × ${b}`], ["Lights × Singers − Drums + 10", b * a - c + 10, `${b} × ${a} − ${c} + 10`]],
    [["Drums² + Singers × Lights", c * c + a * b, `${c}² + ${a} × ${b}`], ["(Lights + Drums) × (Singers − 1) − Drums", (b + c) * (a - 1) - c, `(${b} + ${c}) × (${a} − 1) − ${c}`], ["100 − Singers × (Lights + Drums)", 100 - a * (b + c), `100 − ${a} × (${b} + ${c})`]],
  );
  const [formula, answer, explain] = rng.pick(forms);
  return { clues, formula, answer, explain: `${explain} = ${answer}` };
}

export function checkCode(p: CodePuzzle, found: ClueId[], guess: number): Result {
  const missing = CLUE_IDS.filter((c) => !found.includes(c));
  if (missing.length) return fail(`You still need the ${CLUES[missing[0]].name}.`);
  if (!Number.isFinite(guess)) return fail("Enter the code first.");
  return guess === p.answer ? { ok: true } : fail("Bzzt. That code doesn't open the door. Remember the order of operations!");
}

/* ---------------- 6. Lanterns ---------------- */

export type LanternRound = { seq: number[]; reverse: boolean };
export const LANTERNS = [
  { name: "Heart", color: "#ff5c8a", shape: "♥" },
  { name: "Star", color: "#ffc93c", shape: "★" },
  { name: "Leaf", color: "#3ccf91", shape: "♣" },
  { name: "Moon", color: "#5aa9ff", shape: "☾" },
];

export function lanternSeq(rng: Rng, len: number): number[] {
  const seq: number[] = [];
  while (seq.length < len) {
    const v = rng.int(0, 3);
    if (seq.length >= 2 && seq[seq.length - 1] === v && seq[seq.length - 2] === v) continue;
    seq.push(v);
  }
  return seq;
}

export function makeLanterns(seed: number, d: Difficulty): LanternRound[] {
  const rng = subRng(seed, "lantern");
  const lens = lvl(d, [3, 4, 5], [4, 5, 4], [5, 6, 5]);
  return lens.map((len, i) => ({ seq: lanternSeq(rng, len), reverse: d !== "relaxed" && i === lens.length - 1 }));
}
export const expectedLanterns = (r: LanternRound) => (r.reverse ? [...r.seq].reverse() : r.seq);

/* ---------------- Gigs ---------------- */

export type Question = { q: string; options: string[]; answer: number };

function mc(rng: Rng, q: string, right: string, wrong: string[]): Question {
  const options = rng.shuffle([right, ...[...new Set(wrong)].filter((w) => w !== right).slice(0, 3)]);
  return { q, options, answer: options.indexOf(right) };
}
const near = (v: number, unit = "") => [v + 2, v - 3, v + 5, v - 1, v + 10].filter((x) => x > 0).map((x) => `${unit}${x}`);

export function flashSale(seed: number, d: Difficulty): Question[] {
  const rng = subRng(seed, "flash");
  return [0, 1, 2].map((i) => {
    const item = rng.pick(ITEMS.filter((x) => x.price > 0)).name;
    const [price, off] = rng.pick(DISCOUNTS);
    const sale = (price * (100 - off)) / 100;
    if (i === 0 || d === "relaxed") return mc(rng, `${item} costs $${price} and is ${off}% off. What's the sale price?`, `$${sale}`, near(sale, "$"));
    if (i === 1) {
      const n = rng.int(3, 6);
      const each = rng.int(4, 12);
      const paid = Math.ceil((n * each + 1) / 20) * 20;
      return mc(rng, `You buy ${n} bracelets at $${each} each and pay with $${paid}. How much change?`, `$${paid - n * each}`, near(paid - n * each, "$"));
    }
    if (d === "expert") {
      const pct = rng.pick([20, 25, 50]);
      const orig = rng.pick([40, 60, 80, 120]);
      return mc(rng, `After ${pct}% off, a jacket costs $${(orig * (100 - pct)) / 100}. What was the original price?`, `$${orig}`, near(orig + 8, "$"));
    }
    const each = rng.int(3, 9);
    return mc(rng, `Stickers are $${each} each, or 3 for $${each * 3 - 4}. How much do you save buying 6 with the deal?`, "$8", ["$4", "$6", "$12"]);
  });
}

const TRIVIA: [string, string, string[]][] = [
  ["What is the board that snaps shut at the start of a take called?", "Clapperboard", ["Surfboard", "Clipboard", "Keyboard"]],
  ["What do you call a surprise ending that makes you wait for the next episode?", "Cliffhanger", ["Crossover", "Rerun", "Blooper"]],
  ["Who calls 'Action!' and 'Cut!' on set?", "The director", ["The caterer", "The audience", "The usher"]],
  ["What is the first test episode of a new show called?", "Pilot", ["Finale", "Sequel", "Trailer"]],
  ["What is the written text of a TV episode called?", "Script", ["Receipt", "Menu", "Atlas"]],
  ["A funny mistake saved from filming is a…", "Blooper", ["Sequel", "Credit", "Cameo"]],
  ["When a character from one show visits another, it's a…", "Crossover", ["Flashback", "Rerun", "Close-up"]],
  ["What does a boom operator hold?", "A microphone", ["A camera", "A ladder", "A costume"]],
  ["A show built around one character from another show is a…", "Spin-off", ["Pilot", "Remake", "Blooper"]],
  ["Which screen lets actors be placed in imaginary worlds later?", "Green screen", ["Touch screen", "Sunscreen", "Split screen"]],
  ["What is the list of names at the end of a show called?", "Credits", ["Captions", "Ratings", "Coupons"]],
  ["A very short appearance by a famous guest is a…", "Cameo", ["Marathon", "Montage", "Monologue"]],
];

export function tvQuiz(seed: number): Question[] {
  const rng = subRng(seed, "quiz");
  const facts = rng.shuffle(TRIVIA).slice(0, 2).map(([q, a, w]) => mc(rng, q, a, w));
  const eps = rng.int(6, 12);
  const len = rng.pick([20, 25, 30]);
  const seasons = rng.int(2, 4);
  const total = (eps * len * seasons) / 60;
  const hrs = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(2).replace(/0$/, "")} hours`;
  return [...facts, mc(rng, `${TV_SHOW} has ${seasons} seasons of ${eps} episodes. Each is ${len} minutes. How long is the whole show?`, hrs(total), [hrs(total + 1), hrs(total + 2.5), hrs(total + 4)])];
}

/* ---------------- Finale rhythm ---------------- */

export type Note = { t: number; lane: number };
export const CONCERT_BPM = 100;
export const CHART_START = 2;
export function makeChart(seed: number, d: Difficulty): Note[] {
  const rng = subRng(seed, "chart");
  const beat = 60 / CONCERT_BPM;
  const notes: Note[] = [];
  const bars = 12;
  let lane = 1;
  for (let bar = 0; bar < bars; bar += 1) {
    for (let i = 0; i < 8; i += 1) {
      const off = i % 2 === 1;
      const chance = off ? lvl(d, 0, bar > 3 ? 0.18 : 0, 0.35) : lvl(d, i % 4 === 0 ? 1 : 0.3, 0.85, 0.9);
      if (rng.next() >= chance) continue;
      lane = (lane + rng.int(1, 3)) % 4;
      notes.push({ t: CHART_START + (bar * 4 + i / 2) * beat, lane });
    }
  }
  return notes;
}
export const concertPass = (d: Difficulty) => lvl(d, 0.3, 0.5, 0.65);

/* ---------------- Bundle ---------------- */

export type Puzzles = { outfit: OutfitPuzzle; viral: ViralPuzzle; route: RoutePuzzle; schedule: SchedulePuzzle; edit: EditPuzzle; code: CodePuzzle; lanterns: LanternRound[] };
const cache = new Map<string, Puzzles>();
export function puzzlesFor(seed: number, d: Difficulty): Puzzles {
  const key = `${seed}:${d}`;
  let p = cache.get(key);
  if (!p) {
    p = { outfit: makeOutfit(seed, d), viral: makeViral(seed, d), route: makeRoute(seed, d), schedule: makeSchedule(seed, d), edit: makeEdit(seed, d), code: makeCode(seed, d), lanterns: makeLanterns(seed, d) };
    if (cache.size > 50) cache.clear();
    cache.set(key, p);
  }
  return p;
}

export const itemNames = (ids: string[]) => ids.map((id) => itemById(id)?.name ?? id).join(", ");
