import { itemById, PAINTS, UPGRADES } from "./catalog";
import { CLUES, dist, HOPS, LOC, nearestFree, pathLength, RACES, RAMPS, regionAt, SPARKS, SPOTS, spotById, STATIONS, STOPS } from "./map";
import { checkCode, checkDelivery, checkOrder, checkOutfit, checkShot, clock, concertPass, fail, itemNames, puzzlesFor, TV_SHOW, type Puzzles } from "./puzzles";
import { subRng } from "./rng";
import { RISING_GAP } from "./save";
import { CLUE_IDS, EMOTES, FILTERS, MISSIONS, STOP_IDS, type ClueId, type Emote, type Filter, type MissionId, type Result, type SaveData, type Slot, type SpotId, type Stage, type StationId, type StopId, type Vec2 } from "./types";

export const puzzles = (s: SaveData): Puzzles => puzzlesFor(s.seed, s.difficulty);

export const MISSION_INFO: Record<Stage, { title: string; icon: string; giver: string; money: number; fans: number }> = {
  outfit: { title: "Concert Budget", icon: "🛍️", giver: "Lila", money: 25, fans: 20 },
  viral: { title: "Viral Video", icon: "🎬", giver: "Cam", money: 25, fans: 40 },
  route: { title: "Showtime Route", icon: "🎁", giver: "Courier Max", money: 35, fans: 30 },
  tv: { title: "Lights, Camera, Maple!", icon: "📺", giver: "Producer Juno", money: 35, fans: 40 },
  backstage: { title: "Backstage Code", icon: "🔐", giver: "Stage manager Dee", money: 30, fans: 30 },
  pattern: { title: "Lantern Grove", icon: "🏮", giver: "Grove host Wren", money: 30, fans: 30 },
  rising: { title: "Rising Star", icon: "🌟", giver: "Lila", money: 40, fans: 0 },
  finale: { title: "Starlight Social", icon: "🎤", giver: "The Starlings", money: 100, fans: 200 },
  done: { title: "City Legend", icon: "👑", giver: "Lila", money: 0, fans: 0 },
};

export const EMOTE_NAMES: Record<Emote, string> = { wave: "Wave", dance: "Dance", spin: "Spin", cheer: "Cheer" };
export const FILTER_NAMES: Record<Filter, string> = { clear: "Clear", golden: "Golden hour", mint: "Minty", mono: "Black & white" };
export const CAPTIONS = ["Main character energy ✨", "Toronto, you have my heart 💖", "Nailed it on the first take 🎬", "Golden views only 🌇", "Dream big, city bigger 🌆", "This one's going viral 🚀"];

export type Reward = { money: number; fans: number; bonus: boolean; mission?: MissionId; item?: string; text: string };
export type Outcome = Result<{ reward?: Reward; text?: string }>;

const has = (s: SaveData, up: string) => s.upgrades.includes(up);
export const isDone = (s: SaveData, m: MissionId) => s.completed.includes(m);
export const gigsOpen = (s: SaveData) => isDone(s, "viral");
export const styleScore = (s: SaveData) => Object.values(s.worn).reduce((t, id) => t + (itemById(id)?.style ?? 0), 0);

function grant(s: SaveData, money: number, fans: number) {
  s.money += money;
  s.followers += fans;
  s.stats.earned += money;
}
function give(s: SaveData, id: string) {
  if (!s.owned.includes(id)) s.owned.push(id);
}
function mistake(s: SaveData, r: { ok: false; reason: string }) {
  s.stats.mistakes += 1;
  s.missionMistakes += 1;
  return r;
}

export function completeMission(s: SaveData, m: MissionId): Reward | undefined {
  if (s.stage !== m || s.completed.includes(m)) return undefined;
  const info = MISSION_INFO[m];
  const puzzleMission = !["rising", "finale"].includes(m);
  const bonus = puzzleMission && s.missionMistakes === 0 && !s.hinted.includes(m);
  const money = info.money + (bonus ? 10 : 0);
  grant(s, money, info.fans);
  if (bonus) s.stats.perfect += 1;
  s.completed.push(m);
  s.stage = MISSIONS[MISSIONS.indexOf(m) + 1] ?? "done";
  s.briefed = s.stage === "backstage" || s.stage === "finale";
  s.missionMistakes = 0;
  let item: string | undefined;
  if (m === "tv") item = "director-jacket";
  if (m === "finale") item = "encore-crown";
  if (item) give(s, item);
  if (m === "finale") s.worn.extra = "encore-crown";
  if (s.stage === "rising") s.goal = s.followers + RISING_GAP[s.difficulty];
  return { money, fans: info.fans, bonus, mission: m, item, text: `${info.title} complete!` };
}

export function brief(s: SaveData) {
  s.briefed = true;
}

/* ---------- missions ---------- */
export function buyOutfit(s: SaveData, ids: string[], guess?: number): Outcome {
  if (s.stage !== "outfit") return fail("You already have your concert outfit.");
  const r = checkOutfit(puzzles(s).outfit, ids, s.money, guess);
  if (!r.ok) return mistake(s, r);
  s.money -= r.total;
  s.stats.spent += r.total;
  for (const id of ids) {
    give(s, id);
    s.worn[itemById(id)!.slot] = id;
  }
  return { ok: true, reward: completeMission(s, "outfit"), text: `Paid $${r.total}.` };
}

function addPhoto(s: SaveData, spot: SpotId, emote: Emote | null, filter: Filter, likes: number) {
  s.stats.photos += 1;
  s.photos.unshift({ id: s.stats.photos, spot, emote, filter, likes, caption: (s.stats.photos + s.seed) % CAPTIONS.length });
  s.photos.length = Math.min(s.photos.length, 12);
}

export function film(s: SaveData, spot: SpotId, facing: boolean, emote: Emote | null = null, filter: Filter = "clear"): Outcome {
  const likes = Math.round(s.followers * (1.5 + ((s.stats.photos * 37) % 10) / 10) + styleScore(s) * 5);
  const gig = s.gig;
  if (gig?.kind === "trend" && gig.spot === spot) {
    if (!facing) return fail("Turn the camera toward the landmark first.");
    if (emote !== gig.emote) return fail(`This trend needs the ${EMOTE_NAMES[gig.emote]} pose.`);
    if (filter !== gig.filter) return fail(`This trend needs the ${FILTER_NAMES[gig.filter]} filter.`);
    addPhoto(s, spot, emote, filter, likes * 2);
    s.stats.trends += 1;
    s.gig = null;
    return { ok: true, reward: gigReward(s, 15, 35, "Trend complete!") };
  }
  if (s.stage === "viral") {
    if (!s.briefed) return fail("Talk to Cam at Spark Square to get the shot list.");
    const p = puzzles(s).viral;
    const r = checkShot(p, s.filmed, spot, facing);
    if (!r.ok) return facing && p.order.includes(spot) && !s.filmed.includes(spot) ? mistake(s, r) : r;
    s.filmed = r.filmed;
    addPhoto(s, spot, emote, filter, likes);
    if (s.filmed.length === p.order.length) return { ok: true, reward: completeMission(s, "viral") };
    return { ok: true, text: `Got it! Shot ${s.filmed.length} of ${p.order.length}.` };
  }
  if (!facing) return fail("Turn the camera toward the landmark first.");
  const fresh = !s.photos.some((p) => p.spot === spot);
  addPhoto(s, spot, emote, filter, likes);
  if (fresh && s.stats.photos <= 30) {
    grant(s, 0, 2);
    return { ok: true, text: "Posted to your feed! +2 followers" };
  }
  return { ok: true, text: "Posted to your feed!" };
}

export function deliver(s: SaveData, stop: StopId): Outcome {
  if (s.gig?.kind === "express" && s.gig.stop === stop) {
    s.gig = null;
    s.stats.expresses += 1;
    return { ok: true, reward: gigReward(s, 20, 30, "Express delivery done!") };
  }
  if (s.stage !== "route" || !s.briefed) return fail("You have nothing to deliver here.");
  const p = puzzles(s).route;
  const r = checkDelivery(p, s.delivered, stop);
  if (!r.ok) return s.delivered.includes(stop) ? r : mistake(s, r);
  s.delivered = r.delivered;
  if (s.delivered.length === p.order.length) return { ok: true, reward: completeMission(s, "route") };
  return { ok: true, text: `Delivered for the ${clock(p.times[stop])} show!` };
}

export function solveTv(s: SaveData, given: (string | null)[]): Outcome {
  if (s.stage !== "tv") return fail("The studio doesn't need help right now.");
  const p = puzzles(s);
  const r = checkOrder(s.tvStep === 0 ? p.schedule.answer : p.edit.answer, given);
  if (!r.ok) return given.every(Boolean) ? mistake(s, r) : r;
  if (s.tvStep === 0) {
    s.tvStep = 1;
    return { ok: true, text: "Schedule fixed! Now edit the episode." };
  }
  return { ok: true, reward: completeMission(s, "tv") };
}

export function readClue(s: SaveData, id: ClueId): Outcome {
  if (s.stage !== "backstage") return fail(isDone(s, "backstage") ? "You already cracked this code." : "A Starlings poster. Maybe it'll matter later.");
  if (!s.clues.includes(id)) {
    s.clues.push(id);
    grant(s, 0, 3);
  }
  const c = puzzles(s).code.clues.find((x) => x.id === id)!;
  return { ok: true, text: `${c.label}: ${c.text}` };
}

export function enterCode(s: SaveData, guess: number): Outcome {
  if (s.stage !== "backstage") return fail("The backstage door is already open.");
  const r = checkCode(puzzles(s).code, s.clues, guess);
  if (!r.ok) return s.clues.length === 3 && Number.isFinite(guess) ? mistake(s, r) : r;
  return { ok: true, reward: completeMission(s, "backstage") };
}

export function lanternMiss(s: SaveData) {
  if (s.stage === "pattern") mistake(s, fail(""));
}
export function finishLanterns(s: SaveData): Outcome {
  if (s.stage !== "pattern") return fail("The lanterns are already lit.");
  return { ok: true, reward: completeMission(s, "pattern") };
}

export function checkRising(s: SaveData): Outcome {
  if (s.stage !== "rising") return fail("Not right now.");
  if (s.followers < s.goal) return fail(`You need ${s.goal - s.followers} more followers. Try some gigs!`);
  return { ok: true, reward: completeMission(s, "rising") };
}

export function finishConcert(s: SaveData, accuracy: number): Outcome {
  const pct = Math.round(accuracy * 100);
  s.stats.concertBest = Math.max(s.stats.concertBest, pct);
  if (accuracy < concertPass(s.difficulty)) return fail(`You hit ${pct}% of the notes. Reach ${Math.round(concertPass(s.difficulty) * 100)}% to wow the crowd!`);
  if (s.stage === "finale") return { ok: true, reward: completeMission(s, "finale") };
  if (s.stage === "done") return { ok: true, reward: gigReward(s, 20, 40, `Encore! ${pct}% of notes hit.`) };
  return fail("The concert hasn't started.");
}

/* ---------- hints ---------- */
export const hintCost = (s: SaveData) => (s.difficulty === "relaxed" || s.stage === "outfit" ? 0 : 5);

export function hintText(s: SaveData): string | null {
  const p = puzzles(s);
  if (!s.briefed) return null;
  switch (s.stage) {
    case "outfit": return `Sale prices are now shown. One outfit that works costs $${p.outfit.shelf.filter((x) => p.outfit.example.includes(x.item.id)).reduce((t, x) => t + x.sale, 0)} and includes the ${itemNames([p.outfit.example[0]])}.`;
    case "viral": return `Your next shot is ${spotById(p.viral.order[s.filmed.length]).title}.`;
    case "route": {
      const n = p.route.order[s.delivered.length];
      return `Next stop: ${STOPS[n].name} at ${clock(p.route.times[n])}`;
    }
    case "tv": return s.tvStep === 0 ? `"${p.schedule.answer[0]}" airs at ${p.schedule.slots[0]} and "${p.schedule.answer[1]}" at ${p.schedule.slots[1]}.` : `The episode opens with: "${p.edit.answer[0]}" Then: "${p.edit.answer[1]}"`;
    case "backstage": return s.clues.length ? p.code.clues.filter((c) => s.clues.includes(c.id)).map((c) => `${c.label} = ${c.value}`).join(", ") : null;
    case "pattern": return "The lanterns will play more slowly.";
    case "finale": return "Notes will move more slowly and the timing is more forgiving.";
    default: return null;
  }
}
export function buyHint(s: SaveData): Outcome {
  const text = hintText(s);
  if (!text) return fail("No hint available right now.");
  if (!s.hinted.includes(s.stage)) {
    const cost = Math.min(hintCost(s), s.money);
    s.money -= cost;
    s.stats.spent += cost;
    s.stats.hints += 1;
    s.hinted.push(s.stage);
  }
  return { ok: true, text };
}

/* ---------- economy ---------- */
function spend(s: SaveData, cost: number): boolean {
  if (s.money < cost) return false;
  s.money -= cost;
  s.stats.spent += cost;
  return true;
}
export function buyItem(s: SaveData, id: string): Outcome {
  const item = itemById(id);
  if (!item || item.tier === "reward") return fail("That isn't for sale.");
  if (!isDone(s, "outfit")) return fail("Finish your concert outfit first.");
  if (s.owned.includes(id)) return fail("You already own that.");
  if (!spend(s, item.price)) return fail(`You need $${item.price - s.money} more. Gigs pay well!`);
  give(s, id);
  s.worn[item.slot] = id;
  return { ok: true, text: `You bought the ${item.name}!` };
}
export function wear(s: SaveData, slot: Slot, id: string | null) {
  if (id === null) s.worn[slot] = null;
  else if (s.owned.includes(id) && itemById(id)?.slot === slot) s.worn[slot] = id;
}
export function buyUpgrade(s: SaveData, id: string): Outcome {
  const up = UPGRADES.find((u) => u.id === id);
  if (!up) return fail("Unknown upgrade.");
  if (!isDone(s, "outfit")) return fail("Save your money for the concert outfit first!");
  if (has(s, id)) return fail("You already own that.");
  if (!spend(s, up.price)) return fail(`You need $${up.price - s.money} more.`);
  s.upgrades.push(id);
  return { ok: true, text: `${up.name} unlocked!` };
}
export const ownsPaint = (s: SaveData, id: string) => id === "mint" || has(s, `paint-${id}`);
export function buyPaint(s: SaveData, id: string): Outcome {
  const paint = PAINTS.find((p) => p.id === id);
  if (!paint) return fail("Unknown paint.");
  if (!ownsPaint(s, id)) {
    if (!isDone(s, "outfit")) return fail("Save your money for the concert outfit first!");
    if (!spend(s, paint.price)) return fail(`You need $${paint.price - s.money} more.`);
    s.upgrades.push(`paint-${id}`);
  }
  s.paint = id;
  return { ok: true, text: `Fresh ${paint.name} paint!` };
}

export function speedFor(s: SaveData, run: boolean): number {
  if (s.ride === "car") return has(s, "nitro") ? 36 : 28;
  if (s.ride === "scooter") return has(s, "turbo") ? 24 : 18;
  return run ? 14 : 10;
}

export function collectSpark(s: SaveData, id: string): boolean {
  if (s.sparks.includes(id) || !SPARKS.some((x) => x.id === id)) return false;
  s.sparks.push(id);
  grant(s, 3, 3);
  return true;
}

/* ---------- gigs ---------- */
export function gigReward(s: SaveData, money: number, fans: number, text: string): Reward {
  const f = Math.round(fans * (has(s, "ringlight") ? 1.5 : 1)) + Math.floor(styleScore(s) / 2);
  grant(s, money, f);
  s.stats.gigs += 1;
  return { money, fans: f, bonus: false, text };
}
function gigGate(s: SaveData): { ok: false; reason: string } | null {
  if (!gigsOpen(s)) return fail("Gigs open after you finish the Viral Video.");
  if (s.gig) return fail("Finish or cancel your current gig first.");
  return null;
}
const gigRng = (s: SaveData) => subRng(s.seed, `gig${(s.gigCount += 1)}`);
const timeScale = (s: SaveData) => (s.difficulty === "relaxed" ? 1.5 : s.difficulty === "expert" ? 0.85 : 1.15);

export function startTrend(s: SaveData): Outcome {
  const g = gigGate(s);
  if (g) return g;
  const rng = gigRng(s);
  s.gig = { kind: "trend", spot: rng.pick(SPOTS).id, emote: rng.pick(EMOTES), filter: rng.pick(FILTERS) };
  return { ok: true, text: gigText(s)! };
}
export function startExpress(s: SaveData): Outcome {
  const g = gigGate(s);
  if (g) return g;
  const stop = gigRng(s).pick(STOP_IDS);
  const to = STOPS[stop], far = regionAt(to.x, to.z);
  const len = far === "downtown" ? pathLength(LOC.courier, to) : pathLength(LOC.courier, STATIONS[0]) + pathLength(STATIONS.find((x) => x.id === far)!, to);
  const limit = Math.round((len / 8 + (far === "downtown" ? 15 : 25)) * timeScale(s));
  s.gig = { kind: "express", stop, left: limit, limit };
  return { ok: true, text: gigText(s)! };
}
export function startRace(s: SaveData, id: string): Outcome {
  const g = gigGate(s);
  if (g) return g;
  const race = RACES.find((r) => r.id === id);
  if (!race) return fail("Unknown race.");
  if (race.post && s.stage !== "done") return fail("This race unlocks after the Starlight Social.");
  const limit = Math.round(race.limit * timeScale(s) * 1.1);
  s.gig = { kind: "race", race: id, next: 0, left: limit, limit };
  return { ok: true, text: `${race.name}: go!` };
}
export function gigText(s: SaveData): string | null {
  const g = s.gig;
  if (!g) return null;
  if (g.kind === "trend") return `Film at ${spotById(g.spot).title} with the ${EMOTE_NAMES[g.emote]} pose and ${FILTER_NAMES[g.filter]} filter.`;
  if (g.kind === "express") return `Rush the parcel to ${STOPS[g.stop].name}!`;
  const race = RACES.find((r) => r.id === g.race)!;
  return `${race.name}: gate ${g.next + 1} of ${race.gates.length}`;
}
export function gigTarget(s: SaveData): Vec2 | null {
  const g = s.gig;
  if (!g) return null;
  if (g.kind === "trend") return spotById(g.spot);
  if (g.kind === "express") return STOPS[g.stop];
  return RACES.find((r) => r.id === g.race)!.gates[g.next];
}

/** Advance gig timers. Returns an outcome when something notable happens. */
export function tickGig(s: SaveData, dt: number, pos: Vec2): Outcome | null {
  const g = s.gig;
  if (!g || g.kind === "trend") return null;
  g.left -= dt;
  if (g.left <= 0) {
    s.gig = null;
    return fail("Out of time! No worries, try another gig.");
  }
  if (g.kind === "race") {
    const race = RACES.find((r) => r.id === g.race)!;
    if (dist(pos, race.gates[g.next]) < 7) {
      g.next += 1;
      if (g.next < race.gates.length) return { ok: true, text: `Gate ${g.next}/${race.gates.length}` };
      const time = Math.round((g.limit - g.left) * 10) / 10;
      const best = !s.races[race.id] || time < s.races[race.id];
      if (best) s.races[race.id] = time;
      s.gig = null;
      return { ok: true, reward: gigReward(s, race.reward, 30, `${race.name} in ${time}s${best ? ", new best!" : "!"}`) };
    }
  }
  return null;
}

export function finishQuiz(s: SaveData, kind: "quiz" | "flash", correct: number): Outcome {
  if (!gigsOpen(s)) return fail("Gigs open after you finish the Viral Video.");
  s.gigCount += 1;
  if (correct === 0) return fail("No correct answers this time. Have another go!");
  if (kind === "quiz") s.stats.quizzes += 1;
  else s.stats.flashes += 1;
  return { ok: true, reward: gigReward(s, correct * 5, correct * 10, `${correct} of 3 correct!`) };
}

export function finishEndless(s: SaveData, reached: number): Outcome {
  s.stats.lanternBest = Math.max(s.stats.lanternBest, reached);
  if (reached < 3) return fail("Reach a chain of 3 to earn a prize.");
  return { ok: true, reward: gigReward(s, Math.min(40, reached * 4), Math.min(60, reached * 6), `Lantern chain of ${reached}!`) };
}

export const remixPuzzles = (s: SaveData) => puzzlesFor(s.seed + 7919 * (s.remix + 1), s.difficulty === "relaxed" ? "classic" : "expert");
export function finishRemix(s: SaveData, kind: "schedule" | "edit" | "code", answer: (string | null)[] | number): Outcome {
  if (s.stage !== "done") return fail("Remixes unlock after the Starlight Social.");
  const p = remixPuzzles(s);
  const r = kind === "code" ? checkCode(p.code, [...CLUE_IDS], Number(answer)) : checkOrder(p[kind].answer, answer as (string | null)[]);
  if (!r.ok) return r;
  s.remix += 1;
  s.stats.remixes += 1;
  const reward = gigReward(s, 30, 50, "Remix solved!");
  if (s.stats.remixes >= 3 && !s.owned.includes("legend-top")) {
    give(s, "legend-top");
    reward.item = "legend-top";
  }
  return { ok: true, reward };
}

export type TravelMode = "rail" | "road";
/** Fast travel between areas. The train drops you at the station; the highway brings your car along. */
export function travel(s: SaveData, id: StationId, mode: TravelMode = "rail") {
  const st = (mode === "road" ? RAMPS : STATIONS).find((x) => x.id === id)!;
  s.x = st.x;
  s.z = st.z;
  s.yaw = st.yaw;
  const beside = nearestFree({ x: st.x + Math.cos(st.yaw) * 2.5, z: st.z - Math.sin(st.yaw) * 2.5 });
  if (mode === "road") {
    if (s.ride === "scooter") s.scooter = beside;
    s.ride = "car";
    s.car = { x: st.x, z: st.z };
  } else {
    if (s.ride === "scooter") s.scooter = beside;
    s.ride = "none";
    s.stats.trains += 1;
  }
  return st;
}
export function hop(s: SaveData, i: number) {
  const st = HOPS[i];
  Object.assign(s, { x: st.x, z: st.z, yaw: st.yaw });
  if (s.ride === "scooter") s.scooter = nearestFree({ x: st.x + 2, z: st.z });
  s.ride = "none";
  return st;
}

/* ---------- objectives ---------- */
export type Objective = { title: string; text: string; targets: Vec2[]; steps: { text: string; done?: boolean }[] };

export function objective(s: SaveData): Objective {
  const p = puzzles(s);
  const title = MISSION_INFO[s.stage].title;
  const o = (text: string, targets: Vec2[], steps: Objective["steps"] = []): Objective => ({ title, text, targets, steps });
  switch (s.stage) {
    case "outfit":
      if (!s.briefed) return o("Say hi to Lila in Spark Square, at Yonge and Dundas.", [LOC.lila]);
      return o(`Cross Yonge Street to Sparkle Galleria and build a concert outfit for $${p.outfit.budget} or less.`, [LOC.mall], [
        { text: "One top, one pair of bottoms, one pair of shoes" }, { text: `At least ${p.outfit.stars} Starlight ★ piece${p.outfit.stars > 1 ? "s" : ""}` }, { text: `At least ${p.outfit.style} style points` },
      ]);
    case "viral":
      if (!s.briefed) return o("Meet Cam by the big screens in Spark Square.", [LOC.cam]);
      return o(`Film Cam's shots in the right order (${s.filmed.length}/${p.viral.order.length}).`, p.viral.order.filter((id) => !s.filmed.includes(id)).map(spotById),
        [...p.viral.listed.map((l) => ({ text: l.clue, done: s.filmed.includes(l.id) })), ...p.viral.rules.map((text) => ({ text }))]);
    case "route":
      if (!s.briefed) return o("Find Courier Max outside Sparkle Galleria.", [LOC.courier]);
      return o(`Deliver VIP bags, earliest show first (${s.delivered.length}/${p.route.order.length}).`, p.route.order.filter((id) => !s.delivered.includes(id)).map((id) => STOPS[id]),
        [...p.route.notes.map((text) => ({ text })), ...s.delivered.map((id) => ({ text: `${STOPS[id].name} delivered`, done: true }))]);
    case "tv":
      return o(s.tvStep === 0 ? `Help Producer Juno save ${TV_SHOW} at Channel Maple Studios.` : "Finish editing the episode at Channel Maple Studios.", [LOC.producer]);
    case "backstage": {
      const left = CLUE_IDS.filter((c) => !s.clues.includes(c));
      const steps = [{ text: `Code = ${p.code.formula}` }, ...p.code.clues.map((c) => (s.clues.includes(c.id) ? { text: `${c.label}: ${c.text}`, done: true } : { text: `Find the ${CLUES[c.id].name}` }))];
      return left.length ? o(`Find the clue posters (${s.clues.length}/3).`, left.map((c) => CLUES[c]), steps) : o("Crack the code at the Lakeside Arena door.", [LOC.arena], steps);
    }
    case "pattern":
      return o("Travel north to Lantern Grove in Richmond Hill's Town Park and master the lantern patterns.", [LOC.grove]);
    case "rising":
      if (s.followers >= s.goal) return o("You did it! Tell Lila the news.", [LOC.lila]);
      return o(`Reach ${s.goal} followers (${s.followers}/${s.goal}) by doing gigs around town.`, [LOC.cam, LOC.courier, LOC.mall, LOC.producer, LOC.racer, LOC.grove], [
        { text: "Cam: trend videos" }, { text: "Courier Max: express deliveries" }, { text: "Sparkle Galleria: flash sale math" }, { text: "Channel Maple Studios: TV trivia" }, { text: "Coach Rio in Roundhouse Park: races" }, { text: "Lantern Grove: endless lanterns" }, { text: "Stylish outfits and the Ring Light boost followers" },
      ]);
    case "finale":
      return o("Head to Lakeside Arena for the Starlight Social!", [LOC.arena]);
    default:
      return o("Free roam! Try remix puzzles with Lila, the Grand City Tour, encores, and collect every badge.", []);
  }
}

/* ---------- interaction targets ---------- */
export type TargetId = "lila" | "cam" | "mall" | "courier" | "garage" | "producer" | "arena" | "grove" | "racer" | "cafe" | "harbour" | `clue:${ClueId}` | `station:${StationId}` | `ramp:${StationId}` | "hop" | `spot:${SpotId}` | "scooter" | "car";
export type Target = { id: TargetId; x: number; z: number; r: number; label: string; kind: "use" | "film" | "ride" };

const STOP_TARGET: Partial<Record<TargetId, StopId>> = { cafe: "ridge", harbour: "whitby", arena: "arena", producer: "studio" };
export const stopFor = (id: TargetId) => STOP_TARGET[id];
export function canDeliver(s: SaveData, stop: StopId | undefined): stop is StopId {
  if (!stop) return false;
  if (s.gig?.kind === "express" && s.gig.stop === stop) return true;
  return s.stage === "route" && s.briefed && puzzles(s).route.order.includes(stop) && !s.delivered.includes(stop);
}

export function targets(s: SaveData): Target[] {
  const t = (id: TargetId, p: Vec2, label: string, r = 3.4): Target => {
    const stop = stopFor(id);
    return { id, x: p.x, z: p.z, r, kind: "use", label: canDeliver(s, stop) ? `Deliver to ${STOPS[stop].name}` : label };
  };
  const list: Target[] = [
    t("lila", LOC.lila, "Talk to Lila"),
    t("cam", LOC.cam, "Talk to Cam"),
    t("mall", LOC.mall, "Enter Sparkle Galleria", 4.5),
    t("courier", LOC.courier, "Talk to Courier Max"),
    t("garage", LOC.garage, "Gear Garage", 4),
    t("producer", LOC.producer, "Talk to Producer Juno", 4),
    t("arena", LOC.arena, "Lakeside Arena", 5),
    t("grove", LOC.grove, "Lantern Grove stage", 5),
    t("racer", LOC.racer, "Talk to Coach Rio", 4),
    t("cafe", STOPS.ridge, "Maple Bean Cafe", 4),
    t("harbour", STOPS.whitby, "Talk to Captain Rosa", 4),
    ...STATIONS.map((st) => t(`station:${st.id}`, st, "Ride the Lake Line", 4.5)),
    ...RAMPS.map((st) => t(`ramp:${st.id}`, st, `Highway travel: ${st.place}`, 6)),
    t("hop", HOPS[0], "Subway to Union Station", 4),
    ...SPOTS.map((sp): Target => ({ id: `spot:${sp.id}`, x: sp.x, z: sp.z, r: 3.6, kind: "film", label: `Film ${sp.title}` })),
  ];
  if (s.stage === "backstage") for (const c of CLUE_IDS) list.push(t(`clue:${c}`, CLUES[c], `Read ${CLUES[c].name}`));
  if (s.ride === "none") {
    list.push({ id: "scooter", ...s.scooter, r: 2.6, kind: "ride", label: "Ride scooter" });
    list.push({ id: "car", ...s.car, r: 3.6, kind: "ride", label: "Drive car" });
  }
  return list;
}

/** The single source of truth for prompts and the interact button. Places beat parked rides. */
export function pickTargets(s: SaveData, pos: Vec2): { main: Target | null; ride: Target | null } {
  const near = targets(s).map((t) => ({ t, d: dist(t, pos) })).filter((e) => e.d <= e.t.r).sort((a, b) => a.d / a.t.r - b.d / b.t.r);
  return { main: near.find((e) => e.t.kind !== "ride")?.t ?? null, ride: near.find((e) => e.t.kind === "ride")?.t ?? null };
}

/* ---------- badges ---------- */
export const BADGES: { id: string; icon: string; name: string; desc: string; test: (s: SaveData) => boolean }[] = [
  { id: "stylist", icon: "👗", name: "Stylist", desc: "Finish Concert Budget", test: (s) => isDone(s, "outfit") },
  { id: "viral", icon: "📱", name: "Going Viral", desc: "Finish Viral Video", test: (s) => isDone(s, "viral") },
  { id: "ontime", icon: "⏰", name: "Right on Time", desc: "Finish Showtime Route", test: (s) => isDone(s, "route") },
  { id: "director", icon: "🎬", name: "Director", desc: "Earn the Director's Jacket", test: (s) => s.owned.includes("director-jacket") },
  { id: "decoder", icon: "🔐", name: "Code Breaker", desc: "Finish Backstage Code", test: (s) => isDone(s, "backstage") },
  { id: "legend", icon: "👑", name: "City Legend", desc: "Play the Starlight Social", test: (s) => s.stage === "done" },
  { id: "sharp", icon: "🧠", name: "Sharp Mind", desc: "Solve 3 missions with no hints or mistakes", test: (s) => s.stats.perfect >= 3 },
  { id: "sparks10", icon: "✨", name: "Spark Hunter", desc: "Find 10 sparks", test: (s) => s.sparks.length >= 10 },
  { id: "sparksall", icon: "💎", name: "Spark Master", desc: `Find all ${SPARKS.length} sparks`, test: (s) => s.sparks.length >= SPARKS.length },
  { id: "gigs5", icon: "💼", name: "Go-Getter", desc: "Complete 5 gigs", test: (s) => s.stats.gigs >= 5 },
  { id: "gigs20", icon: "🏆", name: "Local Hero", desc: "Complete 20 gigs", test: (s) => s.stats.gigs >= 20 },
  { id: "closet", icon: "👠", name: "Full Closet", desc: "Own 10 clothing items", test: (s) => s.owned.length >= 10 },
  { id: "geared", icon: "🔧", name: "Geared Up", desc: "Own 4 upgrades", test: (s) => s.upgrades.filter((u) => !u.startsWith("paint")).length >= 4 },
  { id: "racer", icon: "🏁", name: "Speedster", desc: "Finish every race", test: (s) => RACES.every((r) => s.races[r.id]) },
  { id: "memory", icon: "🐘", name: "Super Memory", desc: "Reach a lantern chain of 8", test: (s) => s.stats.lanternBest >= 8 },
  { id: "encore", icon: "🎸", name: "Pitch Perfect", desc: "Hit 90% of notes in concert", test: (s) => s.stats.concertBest >= 90 },
  { id: "remix", icon: "🧩", name: "Puzzle Remixer", desc: "Solve 3 remix puzzles", test: (s) => s.stats.remixes >= 3 },
  { id: "famous", icon: "🌟", name: "Super Famous", desc: "Reach 1,000 followers", test: (s) => s.followers >= 1000 },
  { id: "tourist", icon: "📸", name: "Sightseer", desc: "Photograph all six landmarks", test: (s) => new Set(s.photos.map((p) => p.spot)).size >= 6 },
  { id: "commuter", icon: "🚆", name: "Commuter", desc: "Ride the Lake Line 5 times", test: (s) => s.stats.trains >= 5 },
];
export function awardBadges(s: SaveData) {
  const fresh = BADGES.filter((b) => !s.badges.includes(b.id) && b.test(s));
  s.badges.push(...fresh.map((b) => b.id));
  return fresh;
}
