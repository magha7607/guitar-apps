import type { Config } from "./config";
import { type Fetch, obj, unb64, utf8 } from "./util";

export type AuthResult = { ok: true; email: string; local: boolean } | { ok: false; status: number; reason: string };

type Jwk = JsonWebKey & { kid?: string };

/** Public signing keys only. Safe to share across requests in one isolate. */
export class KeyCache {
  private keys = new Map<string, CryptoKey>();
  private fetchedAt = 0;
  private team = "";

  async get(team: string, kid: string, fetcher: Fetch, now: number): Promise<CryptoKey | undefined> {
    const age = now - this.fetchedAt;
    const stale = this.team !== team || age > 3600_000;
    // Refetch for an unknown key (rotation), at most once every 30 seconds.
    if (stale || (!this.keys.has(kid) && age > 30_000)) {
      const res = await fetcher(`https://${team}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`certs ${res.status}`);
      const { keys } = (await res.json()) as { keys?: Jwk[] };
      const next = new Map<string, CryptoKey>();
      for (const k of keys ?? []) {
        if (k.kty !== "RSA" || !k.kid) continue;
        next.set(k.kid, await crypto.subtle.importKey("jwk", { kty: "RSA", n: k.n, e: k.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
      }
      this.keys = next;
      this.fetchedAt = now;
      this.team = team;
    }
    return this.keys.get(kid);
  }
}

const deny = (reason: string, status = 403): AuthResult => ({ ok: false, status, reason });
const decode = (part: string) => obj(JSON.parse(new TextDecoder().decode(unb64(part))));

export function teamDomain(raw: string | undefined): string | null {
  const host = (raw ?? "").toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return /^[a-z0-9-]+\.cloudflareaccess\.com$/.test(host) ? host : null;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Verify the Cloudflare Access token on every request and admit exactly one email address.
 * Fails closed: with no Access settings, nothing is served.
 */
export async function authenticate(req: Request, c: Config, fetcher: Fetch, cache: KeyCache, now = Date.now()): Promise<AuthResult> {
  if (c.LOCAL_DEV_BYPASS === "true" && !c.ACCESS_AUD && LOOPBACK.has(new URL(req.url).hostname)) {
    return { ok: true, email: "demo@localhost", local: true };
  }
  const team = teamDomain(c.ACCESS_TEAM_DOMAIN);
  const owner = c.OWNER_EMAIL?.toLowerCase();
  if (!team || !c.ACCESS_AUD || !owner || !/^[^@\s,*]+@[^@\s,*]+$/.test(owner)) return deny("not_configured", 503);

  const token = req.headers.get("cf-access-jwt-assertion");
  if (!token) return deny("missing_token");
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return deny("malformed");
    const header = decode(parts[0]);
    if (header.alg !== "RS256" || typeof header.kid !== "string") return deny("bad_alg");
    let key: CryptoKey | undefined;
    try {
      key = await cache.get(team, header.kid, fetcher, now);
    } catch {
      return deny("keys_unavailable", 503);
    }
    if (!key) return deny("unknown_key");
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64(parts[2]), utf8(`${parts[0]}.${parts[1]}`));
    if (!valid) return deny("bad_signature");

    const claims = decode(parts[1]);
    const sec = now / 1000;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== `https://${team}`) return deny("bad_issuer");
    if (!aud.includes(c.ACCESS_AUD)) return deny("bad_audience");
    if (typeof claims.exp !== "number" || claims.exp <= sec) return deny("expired");
    if (typeof claims.nbf === "number" && claims.nbf > sec + 30) return deny("not_yet_valid");
    // Service tokens carry no email, so they never pass.
    if (typeof claims.email !== "string" || claims.email.toLowerCase() !== owner) return deny("wrong_user");
    return { ok: true, email: owner, local: false };
  } catch {
    return deny("malformed");
  }
}
