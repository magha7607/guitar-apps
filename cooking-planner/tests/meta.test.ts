import { describe, expect, it } from "vitest";
import html from "../index.html?raw";
import manifest from "../public/manifest.webmanifest?raw";
import { SITE_URL } from "../src/lib/share";

const files = Object.keys(import.meta.glob("../public/*")).map((f) => f.replace("../public", ""));
const meta = (key: string) => html.match(new RegExp(`(?:property|name)="${key}" content="([^"]+)"`))?.[1];

describe("link previews and icons", () => {
  it("declares Open Graph and Twitter tags with absolute URLs", () => {
    expect(meta("og:title")).toBeTruthy();
    expect(meta("og:description")).toBeTruthy();
    expect(meta("og:url")).toBe(SITE_URL);
    expect(meta("og:image")).toBe(`${SITE_URL}/og-image.png`);
    expect(meta("twitter:card")).toBe("summary_large_image");
    expect(meta("twitter:image")).toBe(meta("og:image"));
  });

  it("ships every referenced icon", () => {
    const linked = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon|manifest)" href="([^"]+)"/g)].map((m) => m[1]);
    expect(linked).toContain("/apple-touch-icon.png");
    const icons = (JSON.parse(manifest) as { icons: { src: string }[] }).icons.map((i) => i.src);
    for (const f of [...linked, ...icons, "/og-image.png"]) expect(files).toContain(f);
  });
});
