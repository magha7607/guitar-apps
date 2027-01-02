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

const C = { bg: "#14110e", surface: "#241d16", ink: "#f6f0e6", mute: "#cbbba6", gold: "#e0b15a", deep: "#1a140c", curry: "#d9792b", curry2: "#b9561f", leaf: "#6f9e58", leaf2: "#4f7d43", tomato: "#c8452f" };

/** A plate that doubles as a clock set to eight, in a 64-unit box. */
const mark = `
  <circle cx="32" cy="32" r="22" fill="${C.gold}"/>
  <circle cx="32" cy="32" r="16.5" fill="${C.ink}"/>
  <path d="M32 21v11l-8.5 4.9" fill="none" stroke="${C.deep}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M45 9c7 0 11 4 11 11-7 0-11-4-11-11z" fill="${C.leaf}" stroke="${C.bg}" stroke-width="2.5"/>`;

const icon = ({ radius = 0, scale = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${radius}" fill="${C.bg}"/>
  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${mark}</g>
</svg>`;

function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function scatter(n, r, seed, draw) {
  const rand = seeded(seed);
  return Array.from({ length: n }, () => {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r;
    return `<g transform="translate(${(Math.cos(a) * d).toFixed(1)} ${(Math.sin(a) * d).toFixed(1)}) rotate(${Math.round(rand() * 360)})">${draw(rand)}</g>`;
  }).join("");
}

const leaf = (s = 1, fill = C.leaf) => `<g transform="scale(${s})"><path d="M-14 0C-6-11 6-11 14 0 6 11-6 11-14 0z" fill="${fill}"/><path d="M-11 0H10" stroke="${C.leaf2}" stroke-width="2" stroke-linecap="round"/></g>`;

const ticks = Array.from({ length: 12 }, (_, i) => `<rect x="-2.5" y="-62" width="5" height="${i % 3 ? 8 : 13}" rx="2.5" fill="${i % 3 ? "#a89880" : C.deep}" transform="rotate(${i * 30})"/>`).join("");

const pill = (x, w, text) => `<g transform="translate(${x} 500)"><rect width="${w}" height="52" rx="26" fill="${C.surface}" stroke="#4a3d2e" stroke-width="1.5"/><text x="${w / 2}" y="34" text-anchor="middle" font-size="23" font-weight="550" fill="${C.ink}">${text}</text></g>`;

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Outfit">
  <defs>
    <radialGradient id="glow" cx="0.78" cy="0.5" r="0.55"><stop offset="0" stop-color="#5a3a1c"/><stop offset="0.55" stop-color="#2a1e14"/><stop offset="1" stop-color="${C.bg}"/></radialGradient>
    <radialGradient id="curry" cx="0.42" cy="0.38" r="0.7"><stop offset="0" stop-color="#eb9a3c"/><stop offset="0.7" stop-color="${C.curry}"/><stop offset="1" stop-color="${C.curry2}"/></radialGradient>
    <radialGradient id="plate" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#fffaf2"/><stop offset="1" stop-color="#e6d9c4"/></radialGradient>
    <filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#000" flood-opacity="0.5"/></filter>
    <filter id="sh2" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#5a2408" flood-opacity="0.35"/></filter>
  </defs>
  <rect width="1200" height="630" fill="${C.bg}"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <circle cx="930" cy="320" r="300" fill="none" stroke="${C.gold}" stroke-opacity="0.14" stroke-width="2"/>
  <circle cx="930" cy="320" r="360" fill="none" stroke="${C.gold}" stroke-opacity="0.08" stroke-width="2"/>

  <g transform="translate(72 70) scale(1.05)">${mark}</g>
  <text x="150" y="115" font-size="34" font-weight="650" fill="${C.gold}">Cook by Eight</text>
  <text font-size="74" font-weight="700" fill="${C.ink}" letter-spacing="-2">
    <tspan x="76" y="250">Dinner, fitted</tspan>
    <tspan x="76" y="332">to the evening</tspan>
    <tspan x="76" y="414" fill="${C.gold}">you actually have.</tspan>
  </text>
  <text x="78" y="466" font-size="27" fill="${C.mute}">Healthy weeknight meals, planned in a minute.</text>
  ${pill(78, 170, "Weekly plan")}${pill(262, 172, "Grocery list")}${pill(448, 160, "Cook mode")}

  <g transform="translate(1090 150) rotate(18)" filter="url(#sh)">
    <ellipse rx="120" ry="92" fill="#d9a866"/>
    ${scatter(16, 70, 7, (r) => `<ellipse rx="${5 + r() * 7}" ry="${3 + r() * 4}" fill="#a8703a" opacity="0.7"/>`)}
  </g>
  <g transform="translate(920 335)">
    <circle r="205" fill="url(#plate)" filter="url(#sh)"/>
    <circle r="172" fill="#d8c8ae"/>
    <circle r="164" fill="url(#curry)"/>
    ${scatter(22, 140, 11, () => `<circle r="3" fill="#8f3a16" opacity="0.5"/>`)}
    <path d="M-95-40C-60-110 40-115 85-60S70 70 5 70-60 20-25-15 40-25 30 10" fill="none" stroke="#fbe3bd" stroke-width="11" stroke-linecap="round" opacity="0.85"/>
    <g filter="url(#sh2)">
      ${[[-80, 50, 15], [60, -95, -20], [95, 45, 35], [-20, 110, 8], [-105, -55, 50], [10, -70, -8]].map(([x, y, r]) => `<rect x="-20" y="-18" width="40" height="36" rx="9" fill="#f7e6c4" transform="translate(${x} ${y}) rotate(${r})"/>`).join("")}
      ${[[-45, -105], [115, -20], [55, 110], [-120, 15], [30, 45], [-60, -5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#7fae55"/><circle cx="${x - 3}" cy="${y - 3}" r="3" fill="#b5d48f"/>`).join("")}
    </g>
    ${[[0, 0, 20], [-50, 85, 140], [70, 0, 250], [-40, -60, 300], [40, -125, 80], [100, 90, 10]].map(([x, y, r], i) => `<g transform="translate(${x} ${y}) rotate(${r})">${leaf(1.3, i % 2 ? "#5d8f4a" : "#78a85e")}</g>`).join("")}
  </g>
  <g transform="translate(1095 515)" filter="url(#sh)">
    <circle r="82" fill="${C.gold}"/>
    <circle r="70" fill="${C.ink}"/>
    ${ticks}
    <path d="M0 0L-34 20" stroke="${C.deep}" stroke-width="10" stroke-linecap="round"/>
    <path d="M0 0V-50" stroke="${C.deep}" stroke-width="7" stroke-linecap="round"/>
    <circle r="8" fill="${C.tomato}"/>
  </g>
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
