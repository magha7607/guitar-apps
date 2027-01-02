/**
 * Cloudflare Pages worker, bundled into dist/_worker.js. It only answers /cal/* and
 * turns a calendar link into an inline .ics file, which iOS Safari opens in Calendar.
 * It stores and logs nothing.
 */
import { CALENDAR_PING, CALENDAR_PREFIX, calendarFilePath, decodeRequest, requestEvents, safeFilename } from "./lib/calendarLink";
import { buildIcs, type CalendarEvent } from "./lib/ics";
import { formatClock, formatDayLabel, isoDate } from "./lib/time";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const COMMON = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `body{margin:0;font:17px/1.45 system-ui,sans-serif;background:#14110e;color:#f6f0e6}
main{max-width:400px;margin:0 auto;padding:32px 20px}h1{font-size:28px;line-height:1.15;margin:0 0 12px}
p,li span{color:#cbbba6}ul{list-style:none;padding:0;margin:20px 0}li{background:#1e1914;border-radius:14px;padding:10px 14px;margin-bottom:8px}
li span{display:block;font-size:15px}a.go{display:block;text-align:center;background:#e0b15a;color:#1a140c;font-weight:700;text-decoration:none;border-radius:16px;padding:15px}
a.back{display:inline-block;color:#e0b15a;padding:12px 0}
@media(prefers-color-scheme:light){body{background:#f6f0e6;color:#1c1610}p,li span{color:#6d5e4e}li{background:#fffaf3}a.go{background:#734612;color:#fffaf3}a.back{color:#734612}}`;

function page(status: number, body: string, head: boolean): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Add to Calendar · Cook by Eight</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`;
  return new Response(head ? null : html, {
    status,
    headers: {
      ...COMMON,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}

function listing(events: CalendarEvent[]): string {
  return events.map((e) => `<li>${esc(e.title)}<span>${esc(formatDayLabel(isoDate(e.start)))}, ${formatClock(e.start.getHours() * 60 + e.start.getMinutes())}</span></li>`).join("");
}

export function handleCalendar(request: Request): Response {
  const url = new URL(request.url);
  const head = request.method === "HEAD";
  if (request.method !== "GET" && !head) return new Response("Method not allowed", { status: 405, headers: { ...COMMON, Allow: "GET, HEAD" } });
  const name = url.pathname.slice(CALENDAR_PREFIX.length);
  if (name === "ping") return new Response(head ? null : CALENDAR_PING, { headers: { ...COMMON, "Content-Type": "text/plain; charset=utf-8" } });

  const req = decodeRequest(url.searchParams.get("d"));
  const events = req ? requestEvents(req) : [];
  if (!req || events.length === 0) {
    return page(400, `<h1>This calendar link has expired</h1><p>Go back to Cook by Eight and try again.</p><a class="back" href="/#/week">Back to Cook by Eight</a>`, head);
  }
  if (name === "open") {
    const file = calendarFilePath(safeFilename(url.searchParams.get("f")), req);
    const label = events.length === 1 ? "Add to Calendar" : `Add ${events.length} events to Calendar`;
    return page(200, `<h1>Ready for your calendar</h1><a class="go" href="${esc(file)}">${label}</a><ul>${listing(events)}</ul><p>When you are done, switch back to Cook by Eight. You can close this tab.</p>`, head);
  }
  if (!name.endsWith(".ics")) return page(404, `<h1>Not found</h1><a class="back" href="/#/week">Back to Cook by Eight</a>`, head);
  const body = buildIcs(events, new Date(), url.searchParams.has("sub") ? "Cook by Eight" : undefined);
  return new Response(head ? null : body, {
    headers: {
      ...COMMON,
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${safeFilename(name)}"`,
    },
  });
}

export default {
  fetch(request: Request, env: Env): Response | Promise<Response> {
    return new URL(request.url).pathname.startsWith(CALENDAR_PREFIX) ? handleCalendar(request) : env.ASSETS.fetch(request);
  },
};
