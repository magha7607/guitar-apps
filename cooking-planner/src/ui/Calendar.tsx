import { useEffect, useMemo, useState } from "react";
import { detectPlatform, downloadIcs, icsBlob, icsPlatform, shareableIcsFile, shareIcs, type IcsPlatform } from "../lib/download";
import { buildIcs, googleCalendarUrl, type CalendarEvent } from "../lib/ics";
import { formatClock } from "../lib/time";
import { Icon, Sheet, SheetHeader } from "./common";

let cachedPlatform: IcsPlatform | null = null;
function platform(): IcsPlatform {
  cachedPlatform ??= icsPlatform(detectPlatform());
  return cachedPlatform;
}

function useBlobUrl(content: string | null): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (content == null) return;
    const next = URL.createObjectURL(icsBlob(content));
    setUrl(next);
    // Safari may read the file after the user confirms a prompt.
    return () => { window.setTimeout(() => URL.revokeObjectURL(next), 120_000); };
  }, [content]);
  return url;
}

function eventWhen(event: CalendarEvent): string {
  const day = event.start.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" });
  return `${day}, ${formatClock(event.start.getHours() * 60 + event.start.getMinutes())}`;
}

/**
 * One control for saving calendar events.
 * iOS Safari gets a real link the user taps. The installed iOS app and other
 * iOS browsers often ignore downloads, so they get a sheet of alternatives.
 */
export function IcsButton({ events, filename, label, ariaLabel, primary = false }: {
  events: CalendarEvent[];
  filename: string;
  label: string;
  ariaLabel?: string;
  primary?: boolean;
}) {
  const kind = platform();
  const [open, setOpen] = useState(false);
  const className = primary ? "solid" : "ghost";
  const safariContent = useMemo(() => (kind === "ios-safari" ? buildIcs(events) : null), [kind, events]);
  const href = useBlobUrl(safariContent);
  const inner = <><Icon name="calendar" />{label}</>;

  if (kind === "ios-safari") {
    return <a className={className} href={href} download={filename} target="_self" aria-label={ariaLabel}>{inner}</a>;
  }
  if (kind === "standard") {
    return <button type="button" className={className} aria-label={ariaLabel} onClick={() => downloadIcs(filename, buildIcs(events))}>{inner}</button>;
  }
  return (
    <>
      <button type="button" className={className} aria-label={ariaLabel} onClick={() => setOpen(true)}>{inner}</button>
      {open ? <IcsSheet events={events} filename={filename} kind={kind} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function IcsSheet({ events, filename, kind, onClose }: { events: CalendarEvent[]; filename: string; kind: IcsPlatform; onClose: () => void }) {
  const content = useMemo(() => buildIcs(events), [events]);
  const href = useBlobUrl(content);
  const canShare = useMemo(() => shareableIcsFile(filename, content) !== null, [filename, content]);
  const [failed, setFailed] = useState(false);
  const single = events.length === 1 ? events[0] : undefined;
  return (
    <Sheet titleId="ics-title" onClose={onClose}>
      <SheetHeader eyebrow="Calendar" onClose={onClose} />
      <h2 id="ics-title">{single ? single.title : `Add ${events.length} events`}</h2>
      {single ? <p className="meta">{eventWhen(single)}</p> : null}
      <p className="lede">
        {kind === "ios-app"
          ? "iPhone home screen apps cannot always hand files to Calendar. "
          : "This browser cannot always hand files to Calendar. "}
        {canShare ? "Share the file, then choose Calendar or Save to Files and open it there." : "Try opening the file, or add each event with Google Calendar."}
      </p>
      <div className="stack">
        {canShare ? (
          <button type="button" className="solid" onClick={async () => {
            const result = await shareIcs(filename, content);
            setFailed(result === "failed");
          }}><Icon name="share" />Share or save file</button>
        ) : null}
        <a className={canShare ? "ghost" : "solid"} href={href} download={filename} target="_self"><Icon name="calendar" />Open calendar file</a>
        {failed ? <p className="error" role="alert">Sharing did not work. Try another option.</p> : null}
        {single ? (
          <a className="ghost" href={googleCalendarUrl(single)} target="_blank" rel="noreferrer">Add to Google Calendar</a>
        ) : (
          <>
            <h3 className="subhead">Or add one at a time to Google Calendar</h3>
            <ul className="pick-list">
              {events.map((event) => (
                <li key={event.uid}>
                  <a href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">
                    <strong>{event.title}</strong><span>{eventWhen(event)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Sheet>
  );
}

export function CalendarButtons({ event, filename, label = "Calendar file" }: { event: CalendarEvent; filename: string; label?: string }) {
  const events = useMemo(() => [event], [event]);
  return (
    <div className="row-actions">
      <IcsButton events={events} filename={filename} label={label} ariaLabel={`${label} for ${event.title}`} />
      <a className="ghost" href={googleCalendarUrl(event)} target="_blank" rel="noreferrer" aria-label={`Google Calendar for ${event.title}`}>Google Calendar</a>
    </div>
  );
}
