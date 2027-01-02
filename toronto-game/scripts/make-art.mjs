// Draws the icons and the 1200x630 link preview card, then saves PNGs into public/.
// Usage: CHROME=/path/to/chrome node scripts/make-art.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const out = resolve(import.meta.dirname, "../public");
const chrome = process.env.CHROME ?? "google-chrome";
const FONT = "Cantarell, Arial Rounded MT Bold, Trebuchet MS, sans-serif";

let seed = 416;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const n = (v) => Math.round(v * 10) / 10;

const star = (x, y, r, fill, inner = 0.45, pts = 5, extra = "") => {
  const d = Array.from({ length: pts * 2 }, (_, i) => {
    const a = (i * Math.PI) / pts - Math.PI / 2, k = i % 2 ? r * inner : r;
    return `${n(x + Math.cos(a) * k)},${n(y + Math.sin(a) * k)}`;
  }).join(" ");
  return `<polygon points="${d}" fill="${fill}" stroke="${fill}" stroke-width="${n(r * 0.18)}" stroke-linejoin="round" ${extra}/>`;
};
const sparkle = (x, y, r, fill = "#fff", o = 1) => `<path transform="translate(${x} ${y}) scale(${r / 10})" d="M0-10Q1.5-1.5 10 0Q1.5 1.5 0 10Q-1.5 1.5-10 0Q-1.5-1.5 0-10Z" fill="${fill}" opacity="${o}"/>`;

/** The Sky Needle, drawn 100 units tall with its base at (x, y). */
const needle = (x, y, h, body = "#fff4fb", pod = "#ff3d8b") => `<g transform="translate(${x} ${y}) scale(${h / 100})">
<path d="M-1-100h2l1 22h-4z" fill="${body}"/>
<path d="M-3-80h6l1 40h-8z" fill="${body}"/>
<path d="M-4-40h8c1 18 3 30 9 40h-26c6-10 8-22 9-40z" fill="${body}"/>
<path d="M0-40h4c1 18 3 30 9 40H3z" fill="#000" opacity=".12"/>
<rect x="-6" y="-78" width="12" height="4" rx="2" fill="${pod}"/>
<path d="M-14-52h28l-5 9h-18z" fill="${body}"/>
<path d="M-9-60h18l4 6h-26z" fill="${body}"/>
<rect x="-15" y="-56" width="30" height="7" rx="3.5" fill="${pod}"/>
<rect x="-11" y="-53.5" width="22" height="2" rx="1" fill="#ffe08a"/>
</g>`;

const defs = `<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1b5a"/><stop offset=".45" stop-color="#7b4dff"/><stop offset=".75" stop-color="#ff3d8b"/><stop offset="1" stop-color="#ffb347"/></linearGradient>
<linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a7bd5"/><stop offset="1" stop-color="#1d2b7a"/></linearGradient>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c2"/><stop offset="1" stop-color="#ffc93c"/></linearGradient>
<radialGradient id="sun"><stop offset="0" stop-color="#fff1b8"/><stop offset=".5" stop-color="#ffc56b" stop-opacity=".8"/><stop offset="1" stop-color="#ff8a7a" stop-opacity="0"/></radialGradient>
</defs>`;

function icon({ round = true, inset = 0 } = {}) {
  const k = 1 - inset * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}
<clipPath id="c"><rect width="512" height="512" rx="${round ? 112 : 0}"/></clipPath>
<g clip-path="url(#c)">
<rect width="512" height="512" fill="url(#sky)"/>
<circle cx="256" cy="400" r="220" fill="url(#sun)"/>
<g transform="translate(${256 * (1 - k)} ${256 * (1 - k)}) scale(${k})">
<path d="M-200 420V330H20V300h70v-50h60v80h40v90zM330 420V320h50v-40h60v50h60v-40h200v130z" fill="#3b2580"/>
${needle(236, 420, 370)}
${star(372, 150, 62, "#ffd23f")}
${sparkle(110, 140, 30)}
</g>
<rect y="${420 - inset * 330}" width="512" height="300" fill="url(#lake)"/>
<g fill="#7ef9ff" opacity=".7"><rect x="150" y="${446 - inset * 330}" width="170" height="12" rx="6"/><rect x="200" y="${474 - inset * 330}" width="90" height="10" rx="5"/></g>
</g></svg>`;
}

function card() {
  const W = 1200, H = 630, shore = 500;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}
<rect width="${W}" height="${shore}" fill="url(#sky)"/>`;
  for (let i = 0; i < 70; i++) s += `<circle cx="${n(rnd() * W)}" cy="${n(rnd() * 260)}" r="${n(rnd() * 1.8 + 0.6)}" fill="#fff" opacity="${n(0.3 + rnd() * 0.6)}"/>`;
  s += `<circle cx="880" cy="470" r="300" fill="url(#sun)"/><circle cx="880" cy="470" r="120" fill="#ffe9a8"/>`;
  // fireworks
  const burst = (x, y, r, c) => Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2, p = (k) => `${n(x + Math.cos(a) * r * k)} ${n(y + Math.sin(a) * r * k)}`;
    return `<path d="M${p(0.35)}L${p(1)}" stroke="${c}" stroke-width="4" stroke-linecap="round"/><circle cx="${p(1.18).split(" ")[0]}" cy="${p(1.18).split(" ")[1]}" r="3.5" fill="${c}"/>`;
  }).join("");
  s += burst(720, 120, 52, "#7ef9ff") + burst(1090, 110, 62, "#ffe08a") + burst(1010, 230, 30, "#ffb3d1");
  const row = (color, minH, maxH, lit) => {
    for (let x = -10; x < W; ) {
      const w = 34 + rnd() * 46, near = 1 - Math.min(1, Math.abs(x - 900) / 700);
      const h = minH + rnd() * (maxH - minH) * (0.35 + near * 0.65) * (x < 560 ? 0.6 : 1);
      s += `<rect x="${n(x)}" y="${n(shore - h)}" width="${n(w)}" height="${n(h + 1)}" fill="${color}"/>`;
      if (rnd() < 0.3) s += `<rect x="${n(x + w * 0.25)}" y="${n(shore - h - 18)}" width="${n(w * 0.5)}" height="19" fill="${color}"/>`;
      if (lit) for (let wy = shore - h + 12; wy < shore - 12; wy += 16) for (let wx = x + 8; wx < x + w - 10; wx += 12)
        if (rnd() < 0.4) s += `<rect x="${n(wx)}" y="${n(wy)}" width="6" height="8" rx="1" fill="${rnd() < 0.8 ? "#ffd98a" : "#9ff5ff"}" opacity=".85"/>`;
      x += w - 2;
    }
  };
  row("#8a4fc0", 60, 250, false);
  row("#5a35a0", 40, 190, true);
  s += needle(900, shore, 440);
  row("#2b1b5a", 20, 80, true);
  // stadium dome
  s += `<path d="M660 ${shore}v-24q95-100 190 0v24z" fill="#e9e4ff"/><path d="M700 ${shore - 24}q55-70 110 0M755 ${shore - 74}v50" fill="none" stroke="#b9a8dd" stroke-width="5"/><rect x="660" y="${shore - 24}" width="190" height="24" fill="#b9a8dd"/>`;
  // ferris wheel
  s += `<g transform="translate(1080 420)" stroke="#fff" stroke-width="4" fill="none"><path d="M-36 80L0 0L36 80" stroke="#ffe08a" stroke-width="7"/><circle r="70"/>${Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2, x = n(Math.cos(a) * 70), y = n(Math.sin(a) * 70);
    return `<path d="M0 0L${x} ${y}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="9" stroke="none" fill="${["#ff4f8b", "#ffd23f", "#3ccf91", "#3a9bff", "#ff8c42"][i % 5]}"/>`;
  }).join("")}</g>`;
  s += `<rect y="${shore}" width="${W}" height="${H - shore}" fill="url(#lake)"/>`;
  for (let i = 0; i < 46; i++) {
    const y = shore + 8 + rnd() * 115, w = 20 + rnd() * 90, x = rnd() < 0.5 ? 780 + rnd() * 200 - w / 2 : rnd() * W;
    s += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="4" rx="2" fill="${x > 740 && x < 1000 ? "#ffc56b" : "#9fd8ff"}" opacity="${n(0.25 + rnd() * 0.4)}"/>`;
  }
  s += `<g transform="translate(790 600) scale(.9)"><path d="M-40 0h80l-12 14h-56z" fill="#ff4f8b"/><path d="M-2-6v-70l-34 70z" fill="#fff"/><path d="M4-6v-56l28 56z" fill="#ffe08a"/></g>`;
  // title
  const word = (t, y, fill) => {
    const at = (dy, c) => `<text x="70" y="${y + dy}" font-family="${FONT}" font-weight="800" font-size="132" letter-spacing="-3" fill="${c}" stroke="${c}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${t}</text>`;
    return at(14, "#5a2fd0") + at(7, "#e0246f") + at(0, fill);
  };
  s += `<g transform="rotate(-4 300 260)">
<text x="76" y="112" font-family="${FONT}" font-weight="800" font-size="26" letter-spacing="4" fill="#ffe08a">A 3D CITY ADVENTURE</text>
${word("Toronto", 245, "#fff")}${word("Dreams", 372, "url(#gold)")}</g>`;
  s += sparkle(605, 285, 30, "#fff") + sparkle(640, 350, 14, "#ffe08a") + star(585, 385, 20, "#ffd23f");
  s += `<g transform="translate(70 528)"><rect width="560" height="64" rx="32" fill="#fff"/><text x="280" y="42" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="28" fill="#2b1b5a">Shop · Film · Solve · Take the stage</text></g>`;
  return s + "</svg>";
}

const tmp = mkdtempSync(join(tmpdir(), "td-art-"));
function png(name, svg, w, h = w) {
  const page = join(tmp, "p.html");
  writeFileSync(page, `<style>html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px}</style>${svg}`);
  execFileSync(chrome, ["--headless", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000", `--user-data-dir=${join(tmp, "u")}`, `--window-size=${w},${h}`, `--screenshot=${join(out, name)}`, `file://${page}`], { stdio: "ignore" });
  console.log("wrote", name);
}
writeFileSync(join(out, "favicon.svg"), icon());
png("favicon-32.png", icon(), 32);
png("apple-touch-icon.png", icon({ round: false }), 180);
png("icon-192.png", icon(), 192);
png("icon-512.png", icon(), 512);
png("icon-maskable-512.png", icon({ round: false, inset: 0.14 }), 512);
png("og-card.png", card(), 1200, 630);
rmSync(tmp, { recursive: true, force: true });
