import { describe, expect, it } from "vitest";
import html from "../index.html?raw";
import manifestRaw from "../public/manifest.json?raw";
import { defaultSettings, loadSettings, saveSettings } from "../src/core/settings";
import { GAME_URL, shareGame } from "../src/core/share";
import type { Store } from "../src/core/save";

const mem = (init?: string): Store => {
  const m = new Map<string, string>(init ? [["toronto-dreams-settings", init]] : []);
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const assets = Object.keys(import.meta.glob("../public/*")).map((k) => k.replace("../public", ""));
const meta = (name: string) => html.match(new RegExp(`(?:property|name)="${name}" content="([^"]*)"`))?.[1];

describe("sharing", () => {
  it("shares only the public link", async () => {
    let sent: ShareData = {};
    expect(await shareGame({ share: async (d) => { sent = d; } })).toBe("shared");
    expect(sent.url).toBe(GAME_URL);
    expect(Object.keys(sent).sort()).toEqual(["text", "title", "url"]);
  });
  it("respects cancelling", async () => {
    let copied = false;
    const r = await shareGame({ share: async () => { throw Object.assign(new Error(), { name: "AbortError" }); }, clipboard: { writeText: async () => { copied = true; } } });
    expect(r).toBe("cancelled");
    expect(copied).toBe(false);
  });
  it("falls back to copying, then to showing the link", async () => {
    let text = "";
    const clipboard = { writeText: async (t: string) => { text = t; } };
    expect(await shareGame({ clipboard })).toBe("copied");
    expect(text).toBe(GAME_URL);
    expect(await shareGame({ share: async () => { throw new Error("nope"); }, clipboard })).toBe("copied");
    expect(await shareGame({ clipboard: { writeText: async () => { throw new Error("denied"); } } })).toBe("manual");
    expect(await shareGame({})).toBe("manual");
  });
});

describe("settings", () => {
  it("round-trips", () => {
    const s = mem();
    const v = { ...defaultSettings(), music: 0.2, leftHanded: true };
    saveSettings(v, s);
    expect(loadSettings(false, s)).toEqual(v);
  });
  it("repairs bad values", () => {
    expect(loadSettings(true, mem("{oops"))).toEqual(defaultSettings(true));
    const s = loadSettings(false, mem(JSON.stringify({ music: 9, quality: "ultra", touch: 3, textSize: 100 })));
    expect(s).toMatchObject({ music: 1, quality: "auto", touch: "auto", textSize: 1.4 });
  });
});

describe("page metadata", () => {
  it("has a complete link preview", () => {
    expect(meta("og:url")).toBe(GAME_URL);
    expect(meta("og:title")).toBeTruthy();
    expect(meta("og:description")).toBeTruthy();
    expect(meta("og:image")).toBe(`${GAME_URL}og-card.png`);
    expect([meta("og:image:width"), meta("og:image:height")]).toEqual(["1200", "630"]);
    expect(meta("twitter:card")).toBe("summary_large_image");
  });
  it("installs to the Home Screen", () => {
    const m = JSON.parse(manifestRaw);
    expect(["fullscreen", "standalone"]).toContain(m.display);
    expect(m.start_url).toBe("/");
    for (const i of m.icons) expect(assets).toContain(i.src);
    expect(meta("apple-mobile-web-app-capable")).toBe("yes");
    expect(meta("viewport")).toContain("viewport-fit=cover");
  });
  it("links only to files that exist", () => {
    const links = [...html.matchAll(/<link rel="[^"]+"[^>]*href="(\/[^"]+)"/g)].map((x) => x[1]);
    expect(links).toContain("/apple-touch-icon.png");
    for (const l of [...links, "/og-card.png"]) expect(assets).toContain(l);
  });
  it("has links only on the Credits screen", () => {
    const src = import.meta.glob("../src/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const withLinks = Object.keys(src).filter((k) => /h\("a"|<a[ >]|createElement\("a"\)|window\.open/.test(src[k]));
    expect(withLinks).toEqual(["../src/ui/menus.ts"]);
    const made = src["../src/ui/menus.ts"].match(/h\("a".*/g)!;
    expect(made).toHaveLength(1);
    expect(made[0]).toContain('target: "_blank", rel: "noopener noreferrer"');
    expect(html).not.toMatch(/<a[ >]/);
  });
  it("loads nothing from other sites", () => {
    expect(html).not.toMatch(/(src|href)="https?:\/\/(?!torontodreams\.murtazaagha\.com\/)/);
  });
});
