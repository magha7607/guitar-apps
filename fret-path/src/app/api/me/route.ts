import { requireIdentity } from "../../../../cursor/identity.js";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return Response.json(
    {
      name: identity.kind === "person" ? identity.name : identity.name,
      simulated: identity.simulated === true,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
