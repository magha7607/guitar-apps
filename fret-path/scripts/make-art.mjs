// Draws the app icons and the link preview card as SVG, then renders them to PNG.
// Usage: CHROME_PATH=/path/to/chrome npm run icons
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const FONT = "Inter, 'Avenir Next', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

/** A short stretch of neck with a path climbing across the strings. Drawn on a 512 grid. */
function icon({ rounded, inset }) {
  const s = 1 - inset * 2;
  const xs = [136, 216, 296, 376];
  const ys = [150, 256, 362];
  const path = [[xs[0], ys[2]], [xs[1], ys[1]], [xs[2], ys[1]], [xs[3], ys[0]]];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="#10181c"/>
<g transform="(${512 * inset} ${512 * inset}) scale(${s})">
<rect x="96" y="72" width="320" height="368" rx="36" fill="#7a4326"/>
${[203, 309].map((y) => `<rect x="96" y="${y - 5}" width="320" height="10" fill="#d5dde6"/>`).join("")}
${xs.map((x, i) => `<rect x="${x - 7 + i}" y="72" width="${14 - i * 2}" height="368" fill="#f6efe2"/>`).join("")}
<polyline points="${path.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#10181c" stroke-width="34" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="${path.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#62d40c" stroke-width="18" stroke-linejoin="round" stroke-linecap="round"/>
${path.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === 3 ? 44 : 34}" fill="${i === 3 ? "#ffc800" : "#62d40c"}" stroke="#10181c" stroke-width="10"/>`).join("")}
</g></svg>`;
}

function card() {
  // A horizontal neck showing frets 5 to 12, high E on top as in tab. The path climbs an A major arpeggio.
  const x0 = 712, y0 = 160, fw = 55, sh = 52, firstFret = 5;
  const open = [40, 45, 50, 55, 59, 64];
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const name = (s, f) => names[(open[s] + f) % 12];
  const fx = (f) => x0 + (f - firstFret + 0.5) * fw;
  const sy = (s) => y0 + 30 + (5 - s) * sh;
  const h = sh * 5 + 60;
  const route = [[0, 5], [1, 7], [2, 7], [3, 9], [4, 10], [5, 12]];
  const ghosts = [];
  for (let s = 0; s < 6; s++) for (let f = firstFret; f < firstFret + 10; f++) {
    if ([9, 1, 4].includes((open[s] + f) % 12) && !route.some(([a, b]) => a === s && b === f)) ghosts.push([s, f]);
  }
  const pts = route.map(([s, f], i) => {
    if (i === 0) return `M${fx(f)} ${sy(s)}`;
    const [ps, pf] = route[i - 1];
    const my = (sy(ps) + sy(s)) / 2;
    return `C${fx(pf)} ${my} ${fx(f)} ${my} ${fx(f)} ${sy(s)}`;
  }).join(" ");
  let cx = 72;
  const chips = [["Fretboard", 132], ["Intervals", 122], ["Ear training", 150], ["Technique", 134]].map(([c, w]) => {
    const out = `<rect x="${cx}" y="470" width="${w}" height="46" rx="23" fill="#1b2a31" stroke="#3d5661" stroke-width="2"/><text x="${cx + w / 2}" y="500" text-anchor="middle" font-size="20" font-weight="600" fill="#dbe6ea">${c}</text>`;
    cx += w + 10;
    return out;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="${FONT}">
<defs>
<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4c2a"/><stop offset="1" stop-color="#5e3019"/></linearGradient>
<radialGradient id="glow" cx="0.82" cy="0.45" r="0.6"><stop offset="0" stop-color="#24404a"/><stop offset="1" stop-color="#10181c"/></radialGradient>
<filter id="shadow" x="-20%" y="-30%" width="140%" height="160%"><feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#000" flood-opacity="0.55"/></filter>
</defs>
<rect width="1200" height="630" fill="url(#glow)"/>
<g transform="rotate(-8 960 315)">
<rect x="${x0 - 20}" y="${y0}" width="900" height="${h}" rx="16" fill="url(#wood)" filter="url(#shadow)"/>
${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `<rect x="${x0 + i * fw - 3}" y="${y0}" width="6" height="${h}" fill="#cfd6de"/>`).join("")}
${[5, 7, 9].map((f) => `<circle cx="${fx(f)}" cy="${sy(2.5)}" r="10" fill="#e9dcc4" opacity="0.3"/>`).join("")}
${open.map((_, s) => `<line x1="${x0 - 20}" x2="1600" y1="${sy(s)}" y2="${sy(s)}" stroke="#f6efe2" stroke-width="${6 - s * 0.7}" opacity="0.9"/>`).join("")}
${ghosts.map(([s, f]) => `<circle cx="${fx(f)}" cy="${sy(s)}" r="10" fill="#ffe9a8" opacity="0.4"/>`).join("")}
<path d="${pts}" fill="none" stroke="#10181c" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"/>
<path d="${pts}" fill="none" stroke="#62d40c" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>
${route.map(([s, f]) => `<circle cx="${fx(f)}" cy="${sy(s)}" r="22" fill="${name(s, f) === "A" ? "#ffc800" : "#62d40c"}" stroke="#10181c" stroke-width="5"/><text x="${fx(f)}" y="${sy(s) + 7}" text-anchor="middle" font-size="20" font-weight="800" fill="#10181c">${name(s, f)}</text>`).join("")}
</g>
<rect x="72" y="130" width="262" height="46" rx="23" fill="#3a2f0c"/>
<text x="203" y="161" text-anchor="middle" font-size="22" font-weight="700" fill="#ffd23f">Daily guitar practice</text>
<text x="66" y="292" font-size="118" font-weight="800" letter-spacing="-4" fill="#f4f7f8">Fret Path</text>
<text x="72" y="360" font-size="34" font-weight="500" fill="#c3d3d9">Learn the neck, train your ear,</text>
<text x="72" y="406" font-size="34" font-weight="500" fill="#c3d3d9">and keep your streak going.</text>
${chips}
</svg>`;
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function render(svg, w, h, path) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px}</style>${svg}`);
  const buf = await page.screenshot({ path, omitBackground: true });
  await page.close();
  return buf;
}

const favicon = icon({ rounded: true, inset: 0 });
await writeFile("public/favicon.svg", favicon);
const png32 = await render(favicon, 32, 32, "public/icons/favicon-32.png");
// An .ico file wrapping the 32px PNG, for browsers that ask for /favicon.ico.
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
header[6] = 32; header[7] = 32;
header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
header.writeUInt32LE(png32.length, 14); header.writeUInt32LE(22, 18);
await writeFile("public/favicon.ico", Buffer.concat([header, png32]));

await render(icon({ rounded: false, inset: 0.04 }), 180, 180, "public/icons/apple-touch-icon.png");
await render(favicon, 192, 192, "public/icons/icon-192.png");
await render(favicon, 512, 512, "public/icons/icon-512.png");
await render(icon({ rounded: false, inset: 0.1 }), 512, 512, "public/icons/icon-maskable-512.png");
await render(card(), 1200, 630, "public/og.png");
await browser.close();
console.log("art written");
