import { sound } from "../audio";

type Child = Node | string | number | null | undefined | false;
type Props = { class?: string; on?: (e: MouseEvent) => void; [k: string]: unknown };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | string | null = null, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (typeof props === "string") el.className = props;
  else if (props) for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "on") el.addEventListener("click", (e) => { sound.unlock(); sound.click(); (v as (e: Event) => void)(e); });
    else if (k === "class") el.className = String(v);
    else if (k === "value" || k === "checked" || k === "disabled") (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const btn = (label: Child | Child[], on: () => void, cls = "", extra: Props = {}) =>
  h("button", { type: "button", class: `btn ${cls}`, on, ...extra }, label);

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;

const ICONS = {
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="7"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.2 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4M12 17.5v.1"/>',
  share: '<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M8 11H5v10h14V11h-3"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14" stroke-width="4"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M11 18h2"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14.5c1 1.5 2.4 2.2 4 2.2s3-.7 4-2.2M9 9.5v.5M15 9.5v.5"/>',
  jump: '<path d="M12 20V5M5.5 11.5L12 5l6.5 6.5" stroke-width="3.2"/>',
};
export function icon(name: keyof typeof ICONS) {
  const s = document.createElement("span");
  s.className = "svg";
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return s;
}
