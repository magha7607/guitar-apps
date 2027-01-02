// Draws the app icon and the Open Graph card, then renders them to PNG with headless Chrome.
// Usage: node build/brand-assets.mjs   (set CHROME_PATH if Chrome is not on the PATH)
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");
const C = { bg: "#0D1014", ivory: "#F5F2EB", mute: "#C4BDB0", gold: "#D8AB63", teal: "#38D9B4", ink: "#1A140C" };

const defs = `
<linearGradient id="wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3A2114"/><stop offset=".5" stop-color="#6E3F25"/><stop offset="1" stop-color="#341D12"/></linearGradient>
<linearGradient id="woodv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A2114"/><stop offset=".15" stop-color="#5A3320"/><stop offset=".5" stop-color="#7A4528"/><stop offset=".85" stop-color="#5C3420"/><stop offset="1" stop-color="#2E1A10"/></linearGradient>
<linearGradient id="metal" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6D7276"/><stop offset=".35" stop-color="#F4F1EA"/><stop offset=".65" stop-color="#C5C8CA"/><stop offset="1" stop-color="#5C6164"/></linearGradient>
<radialGradient id="pearl" cx=".38" cy=".32" r=".7"><stop offset="0" stop-color="#FFFDF6"/><stop offset=".6" stop-color="#F0E4C8"/><stop offset="1" stop-color="#CBB892"/></radialGradient>
<radialGradient id="tile" cx=".5" cy=".1" r="1"><stop offset="0" stop-color="#2A2F38"/><stop offset=".6" stop-color="#14181E"/><stop offset="1" stop-color="${C.bg}"/></radialGradient>`;

/** The mark on a 64-unit grid: a stretch of neck with a gold root and a teal fifth. */
const mark = `
<rect x="11" y="6" width="42" height="52" rx="6" fill="url(#wood)" stroke="${C.gold}" stroke-width="2"/>
<path d="M12 23h40M12 41h40" stroke="#D9D6CF" stroke-width="2.2"/>
<path d="M22 7v50" stroke="#E2C79A" stroke-width="3"/>
<path d="M32 7v50" stroke="#E2C79A" stroke-width="2.2"/>
<path d="M42 7v50" stroke="#ECEEEF" stroke-width="1.6"/>
<circle cx="22" cy="32" r="8" fill="${C.gold}" stroke="${C.ink}" stroke-width="1.8"/>
<circle cx="42" cy="14.8" r="6.8" fill="${C.teal}" stroke="${C.ink}" stroke-width="1.8"/>
<circle cx="22" cy="32" r="2.6" fill="${C.ink}"/>`;

function icon({ round = 14, scale = 1 } = {}) {
  const t = 32 - 32 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${defs}</defs><rect width="64" height="64" rx="${round}" fill="url(#tile)"/><g transform="translate(${t} ${t}) scale(${scale})">${mark}</g></svg>\n`;
}

function card() {
  const W = 1200, H = 630;
  // Frets 3 to 10 with true equal-temperament spacing. A minor pentatonic, box 1.
  const x0 = 470, top = 250, bottom = 570, len = 2350;
  const pos = (f) => len * (1 - 2 ** (-f / 12));
  const fx = (f) => x0 + pos(f) - pos(3);
  const mid = (f) => (fx(f - 1) + fx(f)) / 2;
  const gap = (bottom - top) / 6;
  const sy = (s) => top + gap * (5 - s + 0.5);
  const box = [[5, "A"], [8, "C"], [5, "D"], [7, "E"], [5, "G"], [7, "A"], [5, "C"], [7, "D"], [5, "E"], [8, "G"], [5, "A"], [8, "C"]];
  let neck = `<rect x="${x0 - 200}" y="${top - 14}" width="1400" height="${bottom - top + 28}" fill="#120E0C"/>
<rect x="${x0 - 200}" y="${top}" width="1400" height="${bottom - top}" fill="url(#woodv)"/>
<rect x="${x0 - 200}" y="${top}" width="1400" height="${bottom - top}" filter="url(#grain)" opacity=".5"/>`;
  for (const f of [7, 9]) neck += `<circle cx="${mid(f)}" cy="${(top + bottom) / 2}" r="11" fill="url(#pearl)" opacity=".85"/>`;
  for (let f = 3; f <= 11; f++) neck += `<rect x="${fx(f) - 4}" y="${top}" width="8" height="${bottom - top}" fill="url(#metal)"/><text x="${mid(f)}" y="${bottom + 44}" text-anchor="middle" font-family="IBM Plex Mono" font-size="20" fill="${C.mute}">${f}</text>`;
  [5.5, 4.6, 3.8, 3, 2.3, 1.8].forEach((w, s) => {
    neck += `<path d="M${x0 - 200} ${sy(s) + 3}h1400" stroke="#1A100A" stroke-width="${w + 2}" opacity=".5"/><path d="M${x0 - 200} ${sy(s)}h1400" stroke="${s < 4 ? "#E2C79A" : "#ECEEEF"}" stroke-width="${w}"/>`;
  });
  box.forEach(([f, n], i) => {
    const x = mid(f), y = sy(Math.floor(i / 2)), r = n === "A";
    neck += `<circle cx="${x}" cy="${y + 3}" r="24" fill="#000" opacity=".35"/><circle cx="${x}" cy="${y}" r="23" fill="${r ? C.gold : C.teal}" stroke="#FFF8EA" stroke-width="2.5"/><text x="${x}" y="${y + 8.5}" text-anchor="middle" font-family="DM Sans" font-weight="700" font-size="25" fill="${r ? C.ink : "#06241C"}">${n}</text>`;
  });
  const tags = ["Notes", "Scales", "Chords", "Tuner", "Rock licks"];
  let tx = 72;
  const chips = tags.map((t) => {
    const w = t.length * 11 + 30;
    const out = `<rect x="${tx}" y="470" width="${w}" height="44" rx="12" fill="#181D24" stroke="#3A3F47"/><text x="${tx + w / 2}" y="499" text-anchor="middle" font-family="DM Sans" font-weight="600" font-size="20" fill="${C.ivory}">${t}</text>`;
    tx += w + 10;
    return out;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}
<radialGradient id="glow" cx=".78" cy=".45" r=".6"><stop offset="0" stop-color="${C.gold}" stop-opacity=".22"/><stop offset="1" stop-color="${C.gold}" stop-opacity="0"/></radialGradient>
<linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${x0 + 130}" y1="0" y2="0"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
<mask id="m" maskUnits="userSpaceOnUse" x="${x0}" y="0" width="1200" height="900"><rect x="${x0}" y="0" width="1200" height="900" fill="url(#fade)"/></mask>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".012 .35" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .18 0 0 0 0 .09 0 0 0 0 .04 0 0 0 .6 -.1"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="${C.bg}"/><rect width="${W}" height="${H}" fill="url(#glow)"/>
<g transform="translate(120 -105) rotate(-12 800 400)"><g mask="url(#m)">${neck}</g></g>
<g transform="translate(68 62) scale(1.05)"><rect width="64" height="64" rx="14" fill="url(#tile)" stroke="#3A3F47"/>${mark}</g>
<text x="152" y="103" font-family="DM Sans" font-weight="700" font-size="19" letter-spacing="4" fill="${C.gold}">STUDIO</text>
<text x="68" y="236" font-family="Instrument Serif" font-size="118" fill="${C.ivory}">Fretboard</text>
<text x="68" y="340" font-family="Instrument Serif" font-style="italic" font-size="118" fill="${C.gold}">Trainer</text>
<text x="72" y="398" font-family="DM Sans" font-size="27" fill="${C.mute}">Learn every note on the neck.</text>
<text x="72" y="434" font-family="DM Sans" font-size="27" fill="${C.mute}">Tune up, drill scales, play rock licks.</text>
${chips}
<text x="72" y="574" font-family="IBM Plex Mono" font-size="19" fill="${C.mute}">trainer.murtazaagha.com</text>
</svg>`;
}

const chrome = process.env.CHROME_PATH || "google-chrome";
const tmp = mkdtempSync(join(tmpdir(), "ft-brand-"));
const font = (family, file, extra = "") => `@font-face{font-family:"${family}";src:url("${pathToFileURL(join(file.includes("italic") ? join(pub, "..", "build") : pub, "fonts", file))}");${extra}}`;
const fonts = font("DM Sans", "DMSans-normal-400.woff2", "font-weight:400") + font("DM Sans", "DMSans-normal-600.woff2", "font-weight:600") + font("DM Sans", "DMSans-normal-700.woff2", "font-weight:700")
  + font("IBM Plex Mono", "IBMPlexMono-normal-500.woff2") + font("Instrument Serif", "InstrumentSerif-normal-400.woff2") + font("Instrument Serif", "InstrumentSerif-italic-400.woff2", "font-style:italic");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = join(tmp, "profile");
const browser = spawn(chrome, ["--headless=new", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
browser.on("error", (e) => { console.error(`Could not start ${chrome}: ${e.message}`); process.exit(1); });

async function connect() {
  const portFile = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  const port = readFileSync(portFile, "utf8").split("\n")[0];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const waiting = new Map();
  let id = 0;
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    const done = waiting.get(msg.id);
    if (!done) return;
    waiting.delete(msg.id);
    if (msg.error) done.j(new Error(msg.error.message)); else done.r(msg.result);
  };
  return (method, params = {}) => new Promise((r, j) => { waiting.set(++id, { r, j }); ws.send(JSON.stringify({ id, method, params })); });
}

try {
  const send = await connect();
  await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  const render = async (name, svg, w, h = w) => {
    const page = join(tmp, `${name}.html`);
    writeFileSync(page, `<!doctype html><style>${fonts}html,body{margin:0;background:transparent;overflow:hidden}svg{display:block;width:${w}px;height:${h}px}</style>${svg}`);
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: pathToFileURL(page).href });
    await sleep(300);
    await send("Runtime.evaluate", { expression: "document.fonts.ready.then(() => true)", awaitPromise: true });
    const { data } = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    writeFileSync(join(pub, name), Buffer.from(data, "base64"));
    console.log(`wrote public/${name}`);
  };
  writeFileSync(join(pub, "favicon.svg"), icon({ scale: 1.08 }));
  await render("favicon-32.png", icon({ scale: 1.08 }), 32);
  await render("apple-touch-icon.png", icon({ round: 0, scale: 0.95 }), 180);
  await render("icon-192.png", icon({ scale: 0.95 }), 192);
  await render("icon-512.png", icon({ scale: 0.95 }), 512);
  await render("icon-maskable-512.png", icon({ round: 0, scale: 0.78 }), 512);
  await render("og-image.png", card(), 1200, 630);
} finally {
  const closed = new Promise((r) => browser.once("exit", r));
  browser.kill();
  await closed;
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
