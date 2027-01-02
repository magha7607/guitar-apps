import { useEffect, useState, type ReactNode } from "react";
import { calendarFilePath, calendarPagePath, type CalendarRequest } from "../lib/calendarLink";
import {
  calendarServerReady, canHandOffToSafari, canShareIcs, copyText, currentPlatform, downloadIcs, icsDelivery,
  safariHandoffUrl, shareIcs, webcalUrl, type IcsDelivery, type PlatformInfo,
} from "../lib/download";
import { buildIcs, googleCalendarUrl, type CalendarEvent } from "../lib/ics";
import { Sheet } from "./common";

export interface CalendarJob {
  filename: string;
  events: CalendarEvent[];
  request: () => CalendarRequest;
}

export interface CalendarTools {
  mode: IcsDelivery;
  platform: PlatformInfo;
  /** null while checking whether the host serves calendar links. */
  server: boolean | null;
  download: (job: CalendarJob) => void;
  more: (job: CalendarJob) => void;
  sheet: ReactNode;
}

let known: boolean | null = null;

export function useCalendar(notify: (msg: string) => void): CalendarTools {
  const [platform] = useState(currentPlatform);
  const mode = icsDelivery(platform);
  const [server, setServer] = useState<boolean | null>(known);
  const [job, setJob] = useState<CalendarJob | null>(null);

  useEffect(() => {
    if (mode === "download") return;
    let live = true;
    const check = () => void calendarServerReady().then((ok) => {
      known = ok;
      if (live) setServer(ok);
    });
    const offline = () => { known = false; setServer(false); };
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", offline);
    return () => {
      live = false;
      window.removeEventListener("online", check);
      window.removeEventListener("offline", offline);
    };
  }, [mode]);

  const download = (j: CalendarJob) => {
    try {
      downloadIcs(j.filename, buildIcs(j.events));
      notify("Calendar file downloaded. Open it to add the events.");
    } catch {
      notify("Could not create the calendar file. Try the Google Calendar link.");
    }
  };

  return {
    mode, platform, server, download, more: setJob,
    sheet: job && <CalendarSheet job={job} mode={mode} platform={platform} server={server} onDownload={download} onClose={() => setJob(null)} />,
  };
}

/** The main way to add these events on this device. */
export function CalendarAction({ tools, job, className, children }: { tools: CalendarTools; job: CalendarJob; className: string; children: ReactNode }) {
  if (tools.mode === "safari" && tools.server) {
    // A plain link with no download attribute is what makes iOS Safari offer Add to Calendar.
    return <a className={className} href={calendarFilePath(job.filename, job.request())}>{children}</a>;
  }
  const direct = tools.mode === "download" || (tools.mode === "safari" && tools.server === false);
  return <button type="button" className={className} onClick={() => (direct ? tools.download(job) : tools.more(job))}>{children}</button>;
}

function CalendarSheet({ job, mode, platform, server, onDownload, onClose }: {
  job: CalendarJob;
  mode: IcsDelivery;
  platform: PlatformInfo;
  server: boolean | null;
  onDownload: (job: CalendarJob) => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState("");
  const [shareable] = useState(canShareIcs);
  const request = server ? job.request() : null;
  const file = request ? new URL(calendarFilePath(job.filename, request), location.href).href : null;
  const landing = request ? new URL(calendarPagePath(job.filename, request), location.href).href : null;
  const handoff = mode === "handoff" && landing && canHandOffToSafari(platform, landing);
  const single = job.events.length === 1 ? job.events[0]! : null;

  return (
    <Sheet labelledBy="cal-title" onClose={onClose}>
      <div className="sheet">
        <div className="sheet-handle" />
        <div className="sheet-top">
          <h2 id="cal-title" tabIndex={-1} data-autofocus>Add to Calendar</h2>
          <button type="button" className="text-btn" onClick={onClose}>Close</button>
        </div>
        <p className="meta">{single ? single.title : `${job.events.length} events`}</p>
        <div className="cal-options">
          {server === null && <p className="hint" role="status">Getting the calendar link ready…</p>}
          {mode === "safari" && file && <a className="solid" href={file}>Add to Calendar</a>}
          {handoff && (
            <>
              <a className="solid" href={safariHandoffUrl(landing)}>Open in Safari</a>
              <p className="hint">Safari adds events to Apple Calendar. Switch back here when you are done.</p>
            </>
          )}
          {mode === "handoff" && landing && (
            <button type="button" className={handoff ? "ghost" : "solid"} onClick={async () => setStatus((await copyText(landing)) ? "Link copied. Paste it into Safari." : "Could not copy the link.")}>
              Copy link for Safari
            </button>
          )}
          {file && (
            <>
              <a className="ghost" href={webcalUrl(file)}>Subscribe in Calendar</a>
              <p className="hint small">Adds these events as a separate, read-only calendar.</p>
            </>
          )}
          {single && <a className={server === false && mode === "handoff" ? "solid" : "ghost"} href={googleCalendarUrl(single)} target="_blank" rel="noreferrer">Add to Google Calendar</a>}
          {shareable && (
            <button type="button" className="ghost" onClick={async () => {
              if ((await shareIcs(job.filename, buildIcs(job.events))) === "unavailable") setStatus("Sharing did not work. Try another option.");
            }}>Share the file</button>
          )}
          {!platform.standalone && !/FxiOS/i.test(platform.userAgent) && (
            <button type="button" className="ghost" onClick={() => { onDownload(job); onClose(); }}>Download the file</button>
          )}
          {server === false && mode === "handoff" && (
            <>
              <p className="hint">Calendar links are unavailable right now. Check your connection{single ? "." : ", or add events one at a time to Google Calendar."}</p>
              {!single && job.events.map((e) => <a key={e.uid} className="ghost" href={googleCalendarUrl(e)} target="_blank" rel="noreferrer">{e.title}<span className="sr-only"> in Google Calendar</span></a>)}
            </>
          )}
          <p className="timing" role="status">{status}</p>
          {file && <p className="hint small">The link carries these meals and times to this site’s server, which builds the file and keeps nothing.</p>}
        </div>
      </div>
    </Sheet>
  );
}
