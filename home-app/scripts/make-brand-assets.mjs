#!/usr/bin/env node
/**
 * Draws the favicon, app icons, and Open Graph card from SVG and writes them to public/.
 * The outputs are committed, so a normal build does not need this. To regenerate:
 *
 *   npm i --no-save playwright && npx playwright install chromium
 *   node scripts/make-brand-assets.mjs
 *
 * Set CHROME_PATH to use an installed Chrome.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = (name) => join(root, "public", name);
const font = readFileSync(join(root, "src/fonts/outfit-latin.woff2")).toString("base64");

const C = { bg: "#12332c", deep: "#0c241f", ink: "#f4efe4", warm: "#f2b45a", mute: "#a9c2b8" };

/** A house with one lit window, in a 64-unit box. */
const mark = `
  <path d="M32 12 11 30.5V50a3 3 0 0 0 3 3h36a3 3 0 0 0 3-3V30.5z" fill="${C.ink}" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round"/>
  <rect x="24" y="31" width="16" height="16" rx="4" fill="${C.warm}"/>
  <path d="M32 31v16M24 39h16" stroke="${C.bg}" stroke-width="2.6"/>`;

const icon = ({ radius = 0, scale = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${radius}" fill="${C.bg}"/>
  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${mark}</g>
</svg>`;

// Deliberately plain: this is a private app.
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Outfit">
  <rect width="1200" height="630" fill="${C.bg}"/>
  <circle cx="600" cy="260" r="260" fill="${C.deep}"/>
  <g transform="translate(472 120) scale(4)">${mark}</g>
  <text x="600" y="470" text-anchor="middle" font-size="84" font-weight="700" fill="${C.ink}">Home</text>
  <text x="600" y="530" text-anchor="middle" font-size="32" fill="${C.mute}">Private</text>
</svg>`;

/** Wrap one PNG in an .ico container. */
function ico(png, size) {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head[6] = size;
  head[7] = size;
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
async function render(svg, width, height = width) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<style>@font-face{font-family:Outfit;font-weight:400 700;src:url(data:font/woff2;base64,${font})}html,body{margin:0;background:transparent}svg{display:block;width:${width}px;height:${height}px}</style>${svg}`);
  await page.evaluate(() => Promise.all([400, 700].map((w) => document.fonts.load(`${w} 20px Outfit`))));
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  return png;
}

const favicon = icon({ radius: 14, scale: 1.08 });
writeFileSync(out("favicon.svg"), favicon + "\n");
writeFileSync(out("favicon.ico"), ico(await render(favicon, 32), 32));
// iOS rounds the corners itself and fills transparency with black.
writeFileSync(out("apple-touch-icon.png"), await render(icon({ scale: 0.95 }), 180));
writeFileSync(out("icon-192.png"), await render(icon({ radius: 14 }), 192));
writeFileSync(out("icon-512.png"), await render(icon({ radius: 14 }), 512));
writeFileSync(out("icon-maskable-512.png"), await render(icon({ scale: 0.78 }), 512));
writeFileSync(out("og-image.png"), await render(og, 1200, 630));
await browser.close();
console.log("Wrote brand assets to public/");
