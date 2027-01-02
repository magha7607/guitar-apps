// Project thumbnails, all drawn on a 640x360 canvas.
import { skyline, stars } from './scene.js';

const wrap = (body) => `<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${body}</svg>`;

function fretboard() {
  let frets = '';
  let x = 70;
  const xs = [x];
  for (let i = 0; i < 12; i++) {
    x += 92 * Math.pow(0.944, i);
    xs.push(x);
    frets += `<rect x="${x.toFixed(1)}" y="0" width="5" height="150" fill="#cfc6b8"/>`;
  }
  const mid = (i) => (xs[i - 1] + xs[i]) / 2;
  const inlays = [3, 5, 7, 9].map((i) => `<circle cx="${mid(i)}" cy="75" r="9" fill="#e9dcc3" opacity=".5"/>`).join('');
  let strings = '';
  for (let i = 0; i < 6; i++) strings += `<rect x="-100" y="${15 + i * 24}" width="1100" height="${1.4 + i * 0.5}" fill="#f1e6d0" opacity=".85"/>`;
  const notes = [[3, 5, 'G', 1], [2, 4, 'B'], [5, 3, 'G', 1], [4, 2, 'B'], [3, 1, 'D'], [3, 0, 'G', 1], [7, 5, 'B'], [7, 3, 'A'], [8, 1, 'G', 1]];
  const dots = notes.map(([f, s, n, root]) => `<g transform="translate(${mid(f)} ${16 + s * 24})"><circle r="14" fill="${root ? '#ffb547' : '#fff4e0'}" stroke="#1a120c" stroke-width="3"/><text y="5.5" text-anchor="middle" font-family="Figtree Variable, sans-serif" font-weight="800" font-size="15" fill="#1a120c">${n}</text></g>`).join('');
  let wheel = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    wheel += `<circle cx="${(Math.cos(a) * 92).toFixed(1)}" cy="${(Math.sin(a) * 92).toFixed(1)}" r="${i === 9 ? 13 : 9}" fill="${i === 9 ? '#ffb547' : '#5a3d22'}"/>`;
  }
  return wrap(`<defs><radialGradient id="t1" cx="70%" cy="20%" r="90%"><stop offset="0" stop-color="#6b3d17"/><stop offset=".6" stop-color="#2a1a10"/><stop offset="1" stop-color="#140d09"/></radialGradient>
  <linearGradient id="t1b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2c1c"/><stop offset="1" stop-color="#2b180f"/></linearGradient></defs>
  <rect width="640" height="360" fill="url(#t1)"/>
  <g transform="translate(540 70)"><circle r="92" fill="none" stroke="#5a3d22" stroke-width="2"/><circle r="58" fill="none" stroke="#5a3d22" stroke-width="2" stroke-dasharray="4 8"/>${wheel}</g>
  <g transform="translate(-20 140) rotate(-9)"><rect x="-100" y="12" width="1100" height="150" fill="#000" opacity=".35"/><rect x="-100" y="0" width="1100" height="150" fill="url(#t1b)"/>${inlays}${frets}<rect x="62" y="-2" width="10" height="154" fill="#f3e6cc"/>${strings}${dots}</g>`);
}

function kitchen() {
  let ticks = '';
  for (let i = 0; i < 12; i++) ticks += `<rect x="-3" y="-92" width="6" height="${i % 3 ? 10 : 18}" rx="3" fill="#5b2a1c" transform="rotate(${i * 30})"/>`;
  return wrap(`<defs><linearGradient id="t2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9d6c"/><stop offset="1" stop-color="#d9503f"/></linearGradient></defs>
  <rect width="640" height="360" fill="url(#t2)"/>
  <circle cx="120" cy="60" r="140" fill="#fff" opacity=".08"/><circle cx="600" cy="330" r="160" fill="#7a1f1a" opacity=".15"/>
  <g transform="translate(190 160)"><circle cy="10" r="112" fill="#7a1f1a" opacity=".25"/><circle r="112" fill="#5b2a1c"/><circle r="100" fill="#fff6ea"/>${ticks}
    <path d="M0 0 L0 -72" stroke="#5b2a1c" stroke-width="9" stroke-linecap="round"/><path d="M0 0 L-44 25" stroke="#d9503f" stroke-width="12" stroke-linecap="round"/><circle r="10" fill="#5b2a1c"/></g>
  <rect y="300" width="640" height="60" fill="#5b2a1c"/><rect y="300" width="640" height="8" fill="#7d3b28"/>
  <g transform="translate(430 300)">
    <g fill="none" stroke="#fff6ea" stroke-width="8" stroke-linecap="round" opacity=".85"><path d="M-40 -130 c-16 -20 16 -30 0 -52"/><path d="M0 -136 c-16 -22 16 -34 0 -60"/><path d="M40 -130 c-16 -20 16 -30 0 -52"/></g>
    <rect x="-128" y="-96" width="256" height="16" rx="8" fill="#2e2a3a"/>
    <path d="M-104 -100 H104 V-30 C104 -10 90 0 70 0 H-70 C-90 0 -104 -10 -104 -30Z" fill="#2e2a3a"/>
    <path d="M-84 -80 V-34" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".15"/>
    <ellipse cy="-100" rx="108" ry="18" fill="#3d3850"/><ellipse cy="-100" rx="96" ry="12" fill="#f6b73c"/>
    <g fill="#3f9b5a"><circle cx="-40" cy="-101" r="5"/><circle cx="-30" cy="-97" r="4"/><circle cx="30" cy="-102" r="5"/><circle cx="8" cy="-96" r="4"/></g>
    <g fill="#c8452d"><circle cx="-6" cy="-103" r="4"/><circle cx="56" cy="-99" r="4"/></g>
  </g>
  <g transform="translate(548 40) rotate(8)"><rect width="78" height="100" rx="8" fill="#fff6ea"/><path d="M14 24h50M14 44h50M14 64h36" stroke="#e2b9a4" stroke-width="6" stroke-linecap="round"/><path d="M14 82l8 7 14-14" stroke="#3f9b5a" stroke-width="5" fill="none" stroke-linecap="round"/></g>`);
}

function path() {
  const pts = [[120, 300], [220, 250], [180, 170], [290, 120], [400, 170], [470, 250], [540, 150]];
  const d = 'M120 300 C200 300 240 270 220 250 C200 225 160 200 180 170 C200 130 250 110 290 120 C340 130 370 150 400 170 C440 200 440 260 470 250 C510 240 540 200 540 150';
  const nodes = pts.map(([x, y], i) => {
    const done = i < 4;
    const cur = i === 4;
    const top = done ? '#ffc94a' : cur ? '#5ee39b' : '#3c5a55';
    const side = done ? '#c98a1c' : cur ? '#2a9d63' : '#263d3a';
    const icon = done
      ? '<path d="M-12 0l8 9 16-17" stroke="#7a4a08" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
      : cur ? '<path d="M-4 10V-14l18-4v22" stroke="#0d3b26" stroke-width="5" fill="none"/><circle cx="-9" cy="10" r="6" fill="#0d3b26"/><circle cx="9" cy="5" r="6" fill="#0d3b26"/>'
        : '<rect x="-9" y="-4" width="18" height="14" rx="3" fill="#6d8f88"/><path d="M-5 -4v-5a5 5 0 0 1 10 0v5" stroke="#6d8f88" stroke-width="4" fill="none"/>';
    return `<g transform="translate(${x} ${y})">${cur ? '<ellipse cy="4" rx="50" ry="40" fill="none" stroke="#5ee39b" stroke-width="4" stroke-dasharray="10 8"/>' : ''}<ellipse cy="10" rx="34" ry="26" fill="${side}"/><ellipse rx="34" ry="26" fill="${top}"/>${icon}</g>`;
  }).join('');
  return wrap(`<defs><linearGradient id="t3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f3d33"/><stop offset="1" stop-color="#0a1f24"/></linearGradient></defs>
  <rect width="640" height="360" fill="url(#t3)"/>
  <g fill="#16493d"><circle cx="60" cy="80" r="90"/><circle cx="330" cy="380" r="110"/><circle cx="620" cy="330" r="80"/></g>
  <path d="${d}" fill="none" stroke="#2b6b5a" stroke-width="16" stroke-linecap="round" stroke-dasharray="2 26"/>
  ${nodes}
  <g transform="translate(400 92)"><rect x="-46" y="-22" width="92" height="38" rx="12" fill="#fff"/><path d="M-8 15l8 12 8-12z" fill="#fff"/><text y="4" text-anchor="middle" font-family="Figtree Variable, sans-serif" font-weight="800" font-size="18" fill="#0d3b26">+20 XP</text></g>
  <g transform="translate(78 70)"><path d="M0 -40 C10 -20 30 -12 28 12 C26 32 12 40 0 40 C-14 40 -28 30 -28 12 C-28 0 -20 -8 -16 -14 C-14 -6 -10 -2 -6 -2 C-8 -18 -4 -30 0 -40Z" fill="#ff8a3d"/><path d="M2 0 C8 10 16 14 14 24 C12 34 6 38 0 38 C-8 38 -14 32 -14 24 C-14 16 -4 12 2 0Z" fill="#ffd166"/></g>`);
}

function city() {
  const sparkle = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -14 Q2 -2 14 0 Q2 2 0 14 Q-2 2 -14 0 Q-2 -2 0 -14Z" fill="#fff"/>`;
  return wrap(`<defs><linearGradient id="t4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b3fd1"/><stop offset=".55" stop-color="#d77bd8"/><stop offset="1" stop-color="#ffc2b4"/></linearGradient></defs>
  <rect width="640" height="360" fill="url(#t4)"/>
  ${stars(640, 140, 40, 3)}
  <circle cx="150" cy="110" r="44" fill="#ffe9f6"/>
  <g fill="#fff" opacity=".75"><ellipse cx="520" cy="90" rx="60" ry="16"/><ellipse cx="500" cy="78" rx="30" ry="18"/><ellipse cx="250" cy="150" rx="44" ry="10"/></g>
  ${sparkle(260, 60, 1)}${sparkle(600, 160, 0.7)}${sparkle(60, 190, 0.8)}
  <g transform="translate(0 270)">${skyline(640, { seed: 5, towerX: 380, scale: 0.68, back: '#a46ad8', front: '#5a3a9e', lit: '#ffe08a' })}</g>
  <rect y="270" width="640" height="90" fill="#3fbfa5"/>
  <path d="M0 318 C160 296 300 330 640 300 V326 C300 356 160 322 0 344Z" fill="#ffe7c2"/>
  <g fill="#2a9d84"><circle cx="70" cy="270" r="26"/><circle cx="104" cy="276" r="18"/><circle cx="580" cy="268" r="24"/></g>
  <g transform="translate(250 300) scale(1.15)"><circle cx="-26" cy="14" r="9" fill="#3a2a6a"/><circle cx="26" cy="14" r="9" fill="#3a2a6a"/><path d="M-26 10H22L18 -40H8" stroke="#ff5d8f" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M-8 6V-22" stroke="#3a2a6a" stroke-width="10" stroke-linecap="round"/><path d="M-18 -14 L-8 -44 L4 -14Z" fill="#ffd166"/><path d="M-6 -36 L10 -38" stroke="#c98a5e" stroke-width="6" stroke-linecap="round"/><circle cx="-8" cy="-54" r="12" fill="#c98a5e"/><path d="M-21 -54 C-22 -72 4 -72 5 -58 C-4 -60 -10 -58 -12 -50 C-20 -40 -26 -40 -30 -44 C-24 -46 -22 -50 -21 -54Z" fill="#2c1d3a"/></g>`);
}

function crate() {
  return wrap(`<rect width="640" height="360" fill="#1d1a33"/>
  <g transform="translate(320 200)"><circle r="130" fill="#ffb547" opacity=".1"/><path d="M0 -90 L90 -45 L0 0 L-90 -45Z" fill="#ffc96b"/><path d="M-90 -45 L0 0 V100 L-90 55Z" fill="#e0922a"/><path d="M90 -45 L0 0 V100 L90 55Z" fill="#b86d1c"/><path d="M-45 -67 L45 -22 V78" stroke="#1d1a33" stroke-width="14" fill="none" opacity=".5"/></g>`);
}

export const thumbs = { fretboard, kitchen, path, city, crate };
export const thumb = (key) => (thumbs[key] || crate)();
