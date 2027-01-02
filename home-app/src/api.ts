export class ApiError extends Error {
  constructor(message: string, readonly code = "") {
    super(message);
  }
}

async function call(path: string, body?: unknown, keepalive = false): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? {} : { "content-type": "application/json", "x-home-app": "1" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      redirect: "manual",
      keepalive,
    });
  } catch {
    throw new ApiError("Can't reach home. Check your connection.", "offline");
  }
  // An expired Cloudflare Access session answers with a redirect to its login page.
  if (res.type === "opaqueredirect") throw new ApiError("Your session ended. Sign in again.", "signed_out");
  if (!res.ok) {
    const e = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new ApiError(e.error ?? "Something went wrong. Try again.", e.code ?? (res.status === 403 ? "signed_out" : ""));
  }
  return res;
}

export const get = async <T,>(path: string) => (await (await call(path)).json()) as T;
export const post = async <T,>(path: string, body: unknown = {}, keepalive = false) => (await (await call(path, body, keepalive)).json()) as T;
export async function postBlob(path: string) {
  const res = await call(path, {});
  return { blob: await res.blob(), at: Number(res.headers.get("x-captured-at")) || Date.now() };
}
export const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
