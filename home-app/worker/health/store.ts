import { type HealthDay, type HealthDevice, type HealthState, METRICS, type Workout } from "../../shared/types";
import type { Row, Sql, SqlValue } from "../store";
import { AppError, bad, randomToken, sha256 } from "../util";
import { addDays, localDate, type Parsed, parseHealth } from "./parse";

export const INGEST_PATH = "/ingest/health";
export const TOKEN_HEADER = "x-health-token";
export const TOKEN_PATTERN = /^hh_[A-Za-z0-9_-]{43}$/;
const MAX_DEVICES = 5;
const HISTORY_DAYS = 60;

export type Stmt = [string, ...SqlValue[]];

/** Async SQL. Backed by D1 in production. */
export interface Db {
  all(q: string, ...p: SqlValue[]): Promise<Row[]>;
  batch(stmts: Stmt[]): Promise<void>;
}

/** Demo and test storage, kept apart from the real database. */
export function localDb(sql: Sql): Db {
  return {
    all: async (q, ...p) => sql.all(q, ...p),
    batch: async (stmts) => {
      for (const [q, ...p] of stmts) sql.all(q, ...p);
    },
  };
}

const SCHEMA = [
  // One row per calendar day: sending the same day again updates it.
  `CREATE TABLE IF NOT EXISTS health_days (date TEXT PRIMARY KEY, ${METRICS.map((m) => `${m} REAL`).join(", ")}, updated_at INTEGER NOT NULL, device TEXT)`,
  `CREATE TABLE IF NOT EXISTS health_workouts (id TEXT PRIMARY KEY, date TEXT NOT NULL, type TEXT NOT NULL, minutes INTEGER NOT NULL,
    kcal REAL, distance_km REAL, manual INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS health_workouts_date ON health_workouts (date)",
  // Only a hash of each device token is kept.
  "CREATE TABLE IF NOT EXISTS health_devices (id TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, last_used_at INTEGER)",
];

// Metrics missing from an upload keep their stored value.
const UPSERT_DAY = `INSERT INTO health_days (date, ${METRICS.join(", ")}, updated_at, device) VALUES (?${", ?".repeat(METRICS.length + 2)})
  ON CONFLICT(date) DO UPDATE SET ${METRICS.map((m) => `${m} = COALESCE(excluded.${m}, health_days.${m})`).join(", ")},
  updated_at = excluded.updated_at, device = excluded.device`;
const UPSERT_WORKOUT = `INSERT INTO health_workouts (id, date, type, minutes, kcal, distance_km, manual, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET type = excluded.type, minutes = excluded.minutes, kcal = excluded.kcal, distance_km = excluded.distance_km, updated_at = excluded.updated_at`;

export interface IngestResult {
  ok: true;
  days: number;
  workouts: number;
  skipped: string[];
}

export class Health {
  private ready?: Promise<void>;
  private recent: number[] = [];

  constructor(
    private db: Db,
    private now: () => number,
    private tz: string,
    private origin: string,
    private demo = false,
  ) {}

  private init() {
    this.ready ??= this.db.batch(SCHEMA.map((q) => [q])).catch((e) => {
      this.ready = undefined;
      throw e;
    });
    return this.ready;
  }
  private today = () => localDate(this.now(), this.tz);

  // ---------- device tokens ----------

  async addDevice(name: string): Promise<string> {
    await this.init();
    const [{ n }] = await this.db.all("SELECT COUNT(*) AS n FROM health_devices");
    if (Number(n) >= MAX_DEVICES) throw bad(`You can have up to ${MAX_DEVICES} devices. Remove one first.`);
    const token = `hh_${randomToken()}`;
    await this.db.all("INSERT INTO health_devices (id, name, token_hash, created_at) VALUES (?, ?, ?, ?)", crypto.randomUUID(), name, await sha256(token), this.now());
    return token;
  }
  async revokeDevice(id: string) {
    await this.init();
    await this.db.all("DELETE FROM health_devices WHERE id = ?", id);
  }
  async device(token: string | null): Promise<{ id: string; name: string; lastUsedAt: number | null }> {
    const denied = new AppError("Upload token missing or not recognised.", 401, "unauthorized");
    if (!token || !TOKEN_PATTERN.test(token)) throw denied;
    await this.init();
    const [d] = await this.db.all("SELECT id, name, last_used_at FROM health_devices WHERE token_hash = ?", await sha256(token));
    if (!d) throw denied;
    return { id: d.id as string, name: d.name as string, lastUsedAt: d.last_used_at as number | null };
  }

  // ---------- writing ----------

  async ingest(device: { id: string }, payload: unknown): Promise<IngestResult> {
    const now = this.now();
    this.recent = this.recent.filter((t) => now - t < 60_000);
    if (this.recent.length >= 60) throw new AppError("Too many uploads. Wait a minute and try again.", 429, "rate_limited");
    this.recent.push(now);
    const parsed = parseHealth(payload, now, this.tz);
    if (!parsed.days.size && !parsed.workouts.length) {
      throw bad(parsed.skipped.length ? `Nothing saved. ${parsed.skipped.join("; ")}` : "Nothing saved. The upload had no health values.");
    }
    await this.write(parsed, device.id, [["UPDATE health_devices SET last_used_at = ? WHERE id = ?", now, device.id]]);
    // The reply never echoes stored data: this path is write-only.
    return { ok: true, days: parsed.days.size, workouts: parsed.workouts.length, skipped: parsed.skipped };
  }

  private async write(p: Pick<Parsed, "days" | "workouts">, device: string, extra: Stmt[] = []) {
    await this.init();
    const now = this.now();
    const stmts: Stmt[] = [...p.days].map(([date, v]) => [UPSERT_DAY, date, ...METRICS.map((m) => v[m] ?? null), now, device]);
    for (const w of p.workouts) {
      stmts.push([UPSERT_WORKOUT, (await sha256(w.key)).slice(0, 32), w.date, w.type, w.minutes, w.kcal, w.distance_km, 0, now]);
    }
    await this.db.batch([...stmts, ...extra]);
  }

  async addWorkout(date: string, type: string, minutes: number) {
    await this.init();
    const today = this.today();
    if (date > today || date < addDays(today, -400)) throw bad("Choose a date in the past year.");
    await this.db.all(UPSERT_WORKOUT, crypto.randomUUID(), date, type, minutes, null, null, 1, this.now());
  }
  async deleteWorkout(id: string) {
    await this.init();
    await this.db.all("DELETE FROM health_workouts WHERE id = ?", id);
  }
  async clear() {
    await this.init();
    await this.db.batch([["DELETE FROM health_days"], ["DELETE FROM health_workouts"]]);
  }

  // ---------- reading ----------

  async state(): Promise<HealthState> {
    await this.init();
    const today = this.today();
    if (this.demo) await this.seed(today);
    const from = addDays(today, 1 - HISTORY_DAYS);
    const [days, workouts, devices, [sync], [weight]] = await Promise.all([
      this.db.all(`SELECT date, ${METRICS.join(", ")} FROM health_days WHERE date >= ? AND date <= ? ORDER BY date`, from, today),
      this.db.all("SELECT id, date, type, minutes, kcal, distance_km, manual FROM health_workouts WHERE date >= ? ORDER BY date DESC, updated_at DESC", from),
      this.db.all("SELECT id, name, created_at, last_used_at FROM health_devices ORDER BY created_at"),
      this.db.all("SELECT MAX(t) AS t FROM (SELECT MAX(updated_at) AS t FROM health_days UNION ALL SELECT MAX(updated_at) FROM health_workouts WHERE manual = 0)"),
      this.db.all("SELECT date, weight_kg FROM health_days WHERE weight_kg IS NOT NULL ORDER BY date DESC LIMIT 1"),
    ]);
    return {
      today,
      days: days as unknown as HealthDay[],
      workouts: workouts.map((w) => ({ ...w, manual: Boolean(w.manual) })) as unknown as Workout[],
      lastSync: (sync?.t as number | null) ?? null,
      latestWeight: weight ? { date: weight.date as string, kg: weight.weight_kg as number } : null,
      devices: devices.map((d): HealthDevice => ({ id: d.id as string, name: d.name as string, createdAt: d.created_at as number, lastUsedAt: d.last_used_at as number | null })),
      ingestUrl: `${this.origin}${INGEST_PATH}`,
      stepGoal: 8000,
    };
  }

  // ---------- demo ----------

  async resetDemo() {
    await this.clear();
    await this.db.all("DELETE FROM health_devices");
  }

  private async seed(today: string) {
    const [have] = await this.db.all("SELECT date FROM health_days WHERE date = ?", today);
    if (have) return;
    const p: Pick<Parsed, "days" | "workouts"> = { days: new Map(), workouts: [] };
    const kinds: [string, number, number, number | null][] = [["Run", 32, 340, 5.2], ["Strength", 45, 260, null], ["Cycle", 50, 420, 16.4], ["Walk", 40, 180, 3.4], ["Yoga", 25, 90, null]];
    for (let i = 0; i < HISTORY_DAYS; i++) {
      const date = addDays(today, -i);
      // Stable pseudo-random values per date.
      const seed = Math.floor(Date.parse(date) / 86_400_000);
      const r = (k: number) => {
        const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
        return x - Math.floor(x);
      };
      const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
      const active = i === 0 || [1, 3, 5, 6].includes(dow);
      const [type, base, kcal, km] = kinds[i === 0 ? 0 : seed % kinds.length];
      const minutes = Math.round(base + (r(1) - 0.5) * 12);
      const steps = i === 0 ? 7412 : Math.round(5200 + r(2) * 5200 + (active ? 2200 : 0) - i * 25);
      const sleep = i === 0 ? 438 : Math.round(370 + r(3) * 110 + (dow === 0 || dow === 6 ? 25 : 0));
      p.days.set(date, {
        steps,
        distance_km: Math.round(steps * 0.076) / 100,
        active_kcal: Math.round(steps * 0.042 + (active ? kcal * 0.6 : 0)),
        exercise_min: active ? minutes + Math.round(r(4) * 10) : Math.round(6 + r(4) * 16),
        sleep_min: sleep,
        resting_hr: Math.round(57 + r(5) * 6 + i / 20),
        avg_hr: Math.round(70 + r(6) * 8 + (active ? 4 : 0)),
        ...((i === 0 || seed % 3 === 0) && { weight_kg: Math.round((78.4 + i * 0.025 + (r(7) - 0.5) * 0.5) * 10) / 10 }),
      });
      if (active) p.workouts.push({ date, type, minutes, kcal: Math.round(kcal * (minutes / base)), distance_km: km, key: `demo|${date}` });
    }
    await this.write(p, "demo", [["INSERT OR IGNORE INTO health_devices (id, name, token_hash, created_at, last_used_at) VALUES ('demo', 'iPhone', 'demo', ?, ?)", this.now() - 40 * 86_400_000, this.now()]]);
  }
}
