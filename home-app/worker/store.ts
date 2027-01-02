import type { AuditEntry } from "../shared/types";
import { AppError, b64, unb64, utf8 } from "./util";

export type SqlValue = string | number | null | ArrayBuffer;
export type Row = Record<string, SqlValue>;

/** The small slice of SQLite this app needs. Backed by Durable Object storage in production. */
export interface Sql {
  all(query: string, ...params: SqlValue[]): Row[];
}

export interface StoredMedia {
  type: string;
  at: number;
  body: ArrayBuffer;
}

const AUDIT_KEEP = 5000;

export class Store {
  private key?: Promise<CryptoKey>;

  constructor(
    readonly sql: Sql,
    private secret?: string,
  ) {
    sql.all("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    sql.all(`CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor TEXT NOT NULL, service TEXT NOT NULL,
      action TEXT NOT NULL, summary TEXT NOT NULL, outcome TEXT NOT NULL, detail TEXT)`);
    sql.all("CREATE TABLE IF NOT EXISTS media (k TEXT PRIMARY KEY, type TEXT NOT NULL, at INTEGER NOT NULL, body BLOB NOT NULL)");
  }

  get<T>(k: string): T | undefined {
    const row = this.sql.all("SELECT v FROM kv WHERE k = ?", k)[0];
    return row ? (JSON.parse(row.v as string) as T) : undefined;
  }
  set(k: string, v: unknown) {
    this.sql.all("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, JSON.stringify(v));
  }
  del(k: string) {
    this.sql.all("DELETE FROM kv WHERE k = ?", k);
  }
  delPrefix(prefix: string) {
    this.sql.all("DELETE FROM kv WHERE substr(k, 1, ?) = ?", prefix.length, prefix);
  }
  list<T>(prefix: string): [string, T][] {
    return this.sql
      .all("SELECT k, v FROM kv WHERE substr(k, 1, ?) = ?", prefix.length, prefix)
      .map((r) => [r.k as string, JSON.parse(r.v as string) as T]);
  }

  // ---- credentials, encrypted with a key that lives only in Worker secrets ----
  private cryptoKey() {
    if (!this.secret || this.secret.length < 32) {
      throw new AppError("Set TOKEN_ENCRYPTION_KEY (at least 32 characters) before connecting accounts.", 503, "no_key");
    }
    this.key ??= crypto.subtle
      .digest("SHA-256", utf8(this.secret))
      .then((raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]));
    return this.key;
  }
  async getSecret<T>(k: string): Promise<T | undefined> {
    const key = await this.cryptoKey();
    const box = this.get<{ iv: string; data: string }>(`secret:${k}`);
    if (!box) return undefined;
    try {
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv), additionalData: utf8(k) }, key, unb64(box.data));
      return JSON.parse(new TextDecoder().decode(plain)) as T;
    } catch {
      // The encryption key changed. Treat the stored credential as gone.
      return undefined;
    }
  }
  async setSecret(k: string, v: unknown) {
    const key = await this.cryptoKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8(k) }, key, utf8(JSON.stringify(v)));
    this.set(`secret:${k}`, { iv: b64(iv), data: b64(data) });
  }
  delSecret(k: string) {
    this.del(`secret:${k}`);
  }

  // ---- audit log ----
  audit(e: Omit<AuditEntry, "id" | "detail"> & { detail?: string | null }): number {
    const [row] = this.sql.all(
      "INSERT INTO audit (at, actor, service, action, summary, outcome, detail) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
      e.at, e.actor, e.service, e.action, e.summary, e.outcome, e.detail ?? null,
    );
    return row.id as number;
  }
  finishAudit(id: number, outcome: AuditEntry["outcome"], detail?: string) {
    this.sql.all("UPDATE audit SET outcome = ?, detail = ? WHERE id = ?", outcome, detail ?? null, id);
  }
  auditLog(limit = 100, before = Number.MAX_SAFE_INTEGER): AuditEntry[] {
    return this.sql.all("SELECT * FROM audit WHERE id < ? ORDER BY id DESC LIMIT ?", before, limit) as unknown as AuditEntry[];
  }
  pruneAudit() {
    this.sql.all("DELETE FROM audit WHERE id <= (SELECT MAX(id) FROM audit) - ?", AUDIT_KEEP);
  }

  // ---- small media cache ----
  getMedia(k: string): StoredMedia | undefined {
    const r = this.sql.all("SELECT type, at, body FROM media WHERE k = ?", k)[0];
    return r ? { type: r.type as string, at: r.at as number, body: r.body as ArrayBuffer } : undefined;
  }
  mediaInfo(k: string): { type: string; at: number } | undefined {
    const r = this.sql.all("SELECT type, at FROM media WHERE k = ?", k)[0];
    return r ? { type: r.type as string, at: r.at as number } : undefined;
  }
  setMedia(k: string, m: StoredMedia) {
    this.sql.all("INSERT OR REPLACE INTO media (k, type, at, body) VALUES (?, ?, ?, ?)", k, m.type, m.at, m.body);
  }
  delMedia(k: string) {
    this.sql.all("DELETE FROM media WHERE k = ?", k);
  }
  clearMedia() {
    this.sql.all("DELETE FROM media");
  }
  wipe() {
    this.sql.all("DELETE FROM kv");
    this.sql.all("DELETE FROM audit");
    this.clearMedia();
  }
}
