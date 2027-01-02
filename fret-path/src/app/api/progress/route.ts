import { requireIdentity } from "../../../../cursor/identity.js";
import { sql } from "@/lib/db";
import { isStamp } from "@/lib/progress";
import { loadProgress, saveProgress, type Viewer } from "@/lib/store";

export const dynamic = "force-dynamic";

const MAX_BODY = 200_000;
const headers = { "cache-control": "private, no-store" };

function viewerOf(identity: { sub: string; stage?: string; name: string; simulated?: boolean }): Viewer {
  return {
    sub: identity.sub,
    stage: identity.stage === "preview" ? "preview" : "production",
    name: identity.name,
    simulated: identity.simulated === true,
  };
}

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  try {
    return Response.json(await loadProgress(sql, viewerOf(identity)), { headers });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503, headers });
  }
}

export async function PUT(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const text = await request.text().catch(() => "");
  if (text.length > MAX_BODY) return Response.json({ error: "too large" }, { status: 413 });
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const snapshot = body as Record<string, unknown>;
  if (!isStamp(snapshot.dailyDate)) return Response.json({ error: "date" }, { status: 400 });

  try {
    return Response.json(await saveProgress(sql, viewerOf(identity), snapshot, snapshot.dailyDate), { headers });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503, headers });
  }
}
