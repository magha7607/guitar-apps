import { requireIdentity } from "../../../../cursor/identity.js";
import { isDateStamp } from "@/lib/progress";
import { loadProgress, saveProgress, type Owner } from "@/lib/store";

export const dynamic = "force-dynamic";

const MAX_BODY = 200_000;
const HEADERS = { "cache-control": "private, no-store" };

function ownerOf(identity: { sub: string; name: string; stage?: string; simulated?: boolean }): Owner {
  return {
    sub: identity.sub,
    stage: identity.stage === "preview" ? "preview" : "production",
    name: identity.name,
    simulated: identity.simulated === true,
  };
}

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: HEADERS });
}

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  try {
    return Response.json(await loadProgress(ownerOf(identity)), { headers: HEADERS });
  } catch (error) {
    console.error("progress load failed", error instanceof Error ? error.name : "unknown");
    return fail("unavailable", 503);
  }
}

export async function PUT(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const text = await request.text().catch(() => "");
  if (text.length > MAX_BODY) return fail("too_large", 413);
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    return fail("invalid", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid", 400);

  const input = body as Record<string, unknown>;
  if (!isDateStamp(input.dailyDate)) return fail("date", 400);

  try {
    return Response.json(await saveProgress(ownerOf(identity), input, input.dailyDate), { headers: HEADERS });
  } catch (error) {
    console.error("progress save failed", error instanceof Error ? error.name : "unknown");
    return fail("unavailable", 503);
  }
}
