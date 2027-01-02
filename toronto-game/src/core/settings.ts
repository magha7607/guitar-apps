import { getStore, type Store } from "./save";

export type Quality = "auto" | "low" | "medium" | "high";
export type Settings = {
  music: number; sfx: number; quality: Quality; textSize: number; calm: boolean; contrast: boolean;
  sensitivity: number; invertY: boolean; touch: "auto" | "on" | "off"; leftHanded: boolean; mouseLock: boolean; autoRun: boolean; guide: boolean;
};
const KEY = "toronto-dreams-settings";

export function defaultSettings(calm = false): Settings {
  return { music: 0.5, sfx: 0.7, quality: "auto", textSize: 1, calm, contrast: false, sensitivity: 1, invertY: false, touch: "auto", leftHanded: false, mouseLock: false, autoRun: false, guide: true };
}

export function loadSettings(calm = false, store: Store = getStore()): Settings {
  const d = defaultSettings(calm);
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? "{}") as Record<string, unknown>;
    const out = d as Record<string, unknown>;
    for (const k of Object.keys(d)) if (typeof raw[k] === typeof out[k] && (typeof raw[k] !== "number" || Number.isFinite(raw[k]))) out[k] = raw[k];
  } catch { /* defaults */ }
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  d.music = clamp(d.music, 0, 1); d.sfx = clamp(d.sfx, 0, 1); d.textSize = clamp(d.textSize, 0.85, 1.4); d.sensitivity = clamp(d.sensitivity, 0.3, 2.5);
  if (!["auto", "low", "medium", "high"].includes(d.quality)) d.quality = "auto";
  if (!["auto", "on", "off"].includes(d.touch)) d.touch = "auto";
  return d;
}
export function saveSettings(s: Settings, store: Store = getStore()) {
  try { store.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}
