// Original SVG art for the hero and the social card.

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function stars(w, h, n = 60, seed = 7) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = (r() * w).toFixed(1);
    const y = (r() * h).toFixed(1);
    const rad = (0.5 + r() * 1.2).toFixed(2);
    const o = (0.25 + r() * 0.6).toFixed(2);
    out += `<circle cx="${x}" cy="${y}" r="${rad}" fill="#fff" opacity="${o}"${i % 6 === 0 ? ' class="twinkle"' : ''}/>`;
  }
  return out;
}

/** A stylised lakeside skyline. Origin is the ground line at y=0, x from 0 to w. */
export function skyline(w, { seed = 11, towerX = w * 0.7, scale = 1, back = '#3a2a55', front = '#1a1730', lit = '#ffc56b' } = {}) {
  const r = rng(seed);
  const row = (fill, minH, maxH, windows) => {
    let x = -10;
    let out = '';
    while (x < w) {
      const bw = (22 + r() * 34) * scale;
      const mid = 1 - Math.min(1, Math.abs(x - towerX) / (w * 0.6));
      const bh = (minH + r() * (maxH - minH) * (0.45 + mid * 0.75)) * scale;
      out += `<rect x="${x.toFixed(1)}" y="${(-bh).toFixed(1)}" width="${(bw + 0.6).toFixed(1)}" height="${(bh + 2).toFixed(1)}" fill="${fill}"/>`;
      if (r() > 0.7) out += `<rect x="${(x + bw * 0.3).toFixed(1)}" y="${(-bh - 10 * scale).toFixed(1)}" width="${(bw * 0.4).toFixed(1)}" height="${(11 * scale).toFixed(1)}" fill="${fill}"/>`;
      if (windows) {
        for (let wy = -bh + 8 * scale; wy < -8 * scale; wy += 11 * scale) {
          for (let wx = x + 5 * scale; wx < x + bw - 6 * scale; wx += 8 * scale) {
            if (r() > 0.72) out += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="${(3.4 * scale).toFixed(1)}" height="${(4.6 * scale).toFixed(1)}" fill="${lit}" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`;
          }
        }
      }
      x += bw;
    }
    return out;
  };
  const t = front;
  const tower = `<g transform="translate(${towerX} 0) scale(${scale})">
    <path d="M-13 0 C-7 -70 -5 -150 -4 -215 L4 -215 C5 -150 7 -70 13 0Z" fill="${t}"/>
    <path d="M-3.5 -240 L-2.5 -290 L2.5 -290 L3.5 -240Z" fill="${t}"/>
    <path d="M-1.8 -290 L-0.6 -360 L0.6 -360 L1.8 -290Z" fill="${t}"/>
    <rect x="-6" y="-296" width="12" height="8" rx="2" fill="${t}"/>
    <path d="M-22 -226 Q-24 -238 -12 -244 L12 -244 Q24 -238 22 -226 L12 -214 L-12 -214Z" fill="${t}"/>
    <rect x="-21" y="-233" width="42" height="5" rx="2" fill="${lit}" opacity=".9"/>
    <rect x="-1.2" y="-205" width="2.4" height="190" fill="#ff6f91" opacity=".7"/>
    <circle cx="0" cy="-361" r="3" fill="#ff5d5d" class="beacon"/>
  </g>`;
  const dome = `<path transform="translate(${towerX - 70 * scale} 0) scale(${scale})" d="M-50 0 Q-48 -52 0 -54 Q48 -52 50 0Z" fill="${front}"/>`;
  return row(back, 50, 190, false) + tower + row(front, 25, 120, true) + dome;
}

/** Sunburst single-cut electric guitar, drawn upright around x=0. */
export function guitar() {
  return `<g>
    <rect x="-7" y="-190" width="14" height="170" fill="#3b2418"/>
    <path d="M-9 -188 L-13 -222 L-4 -230 L0 -225 L4 -230 L13 -222 L9 -188Z" fill="#1d1412"/>
    <g fill="#e8d9b5"><circle cx="-15" cy="-216" r="3"/><circle cx="-14" cy="-206" r="3"/><circle cx="-12.5" cy="-196" r="3"/><circle cx="15" cy="-216" r="3"/><circle cx="14" cy="-206" r="3"/><circle cx="12.5" cy="-196" r="3"/></g>
    <path d="M-8 -40 C-30 -58 -46 -36 -36 -14 C-30 -2 -54 6 -52 34 C-50 66 -20 74 0 74 C20 74 50 66 52 34 C54 8 34 2 32 -10 C31 -18 36 -26 30 -30 C24 -32 22 -18 8 -22Z" fill="url(#burst)" stroke="#f3e3c0" stroke-width="3"/>
    <rect x="-7" y="-44" width="14" height="40" fill="#3b2418"/>
    <rect x="-14" y="0" width="28" height="11" rx="2" fill="#f3e3c0"/><rect x="-11" y="2.5" width="22" height="6" fill="#2a2220"/>
    <rect x="-14" y="24" width="28" height="11" rx="2" fill="#f3e3c0"/><rect x="-11" y="26.5" width="22" height="6" fill="#2a2220"/>
    <rect x="-15" y="42" width="30" height="5" rx="2" fill="#d8d8d8"/>
    <g fill="#f5c542"><circle cx="30" cy="44" r="4"/><circle cx="36" cy="30" r="4"/><circle cx="20" cy="56" r="4"/></g>
    <path d="M-3 -186V44M0 -186V44M3 -186V44" stroke="#eee" stroke-width=".8" opacity=".7"/>
  </g>`;
}

export function artDefs() {
  return `
  <radialGradient id="burst" cx="50%" cy="62%" r="60%"><stop offset="0" stop-color="#ffc94a"/><stop offset=".5" stop-color="#f08a24"/><stop offset=".85" stop-color="#9c2f1a"/><stop offset="1" stop-color="#4a1410"/></radialGradient>
  <linearGradient id="vest" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5d6b45"/><stop offset="1" stop-color="#343d29"/></linearGradient>
  <linearGradient id="skin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d49a6a"/><stop offset="1" stop-color="#b0744a"/></linearGradient>
  <linearGradient id="lens" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2350"/><stop offset=".6" stop-color="#c2456b"/><stop offset="1" stop-color="#ffb547"/></linearGradient>`;
}

/** Parachute canopy centred on x=0. Lines meet the risers at (±58, 236). */
export function canopy() {
  const cols = ['#ffb547', '#fff1d6', '#1f9d63', '#fff1d6', '#ffb547'];
  const edges = [-180, -112, -38, 38, 112, 180];
  const by = (x) => 92 + (x / 180) ** 2 * 34;
  let panels = '';
  let lines = '';
  let hem = `M${edges[0]} ${by(edges[0])}`;
  for (let i = 0; i < 5; i++) {
    const a = edges[i];
    const b = edges[i + 1];
    const ya = by(a).toFixed(1);
    const yb = by(b).toFixed(1);
    const q = `Q${(a + b) / 2} ${((by(a) + by(b)) / 2 - 26).toFixed(1)}`;
    hem += ` ${q} ${b} ${yb}`;
    panels += `<path d="M0 -6 C${a * 0.75} -6 ${a} ${ya - 70} ${a} ${ya} ${q} ${b} ${yb} C${b} ${yb - 70} ${b * 0.75} -6 0 -6Z" fill="${cols[i]}" stroke="rgba(60,20,60,.18)" stroke-width="1.5"/>`;
  }
  for (const x of edges) {
    const side = x < 0 ? -58 : 58;
    lines += `<path d="M${x} ${by(x).toFixed(1)} L${side} 236" stroke="#f4ecff" stroke-width="1.6" opacity=".7"/>`;
  }
  return `<g>${lines}
    <clipPath id="canopyClip"><path d="${hem} C180 -50 -180 -50 -180 126Z"/></clipPath>
    <g clip-path="url(#canopyClip)"><rect x="-190" y="-20" width="380" height="160" fill="#ffb547"/>${panels}
      <path d="M-190 140 C-150 60 150 60 190 140Z" fill="#3b1a50" opacity=".16"/>
      <path d="M-130 62 C-110 34 -80 18 -50 12" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".4"/>
    </g></g>`;
}

/** The operator, centred on x=0, head top near y=0, feet near y=330. */
export function operator() {
  return `<g>
    <!-- legs -->
    <path d="M-40 215 L-50 300 L-18 304 L-4 230Z" fill="#2c3350"/>
    <path d="M40 215 L58 286 L28 296 L4 230Z" fill="#252b45"/>
    <rect x="-50" y="252" width="30" height="18" rx="6" fill="#3d4568" transform="rotate(6 -35 260)"/>
    <rect x="22" y="246" width="30" height="18" rx="6" fill="#3d4568" transform="rotate(-14 37 255)"/>
    <path d="M-52 296 L-18 300 L-18 322 L-70 322 C-72 310 -60 306 -52 296Z" fill="#1b1622"/>
    <path d="M28 292 L60 282 L68 302 L20 318 C14 308 24 302 28 292Z" fill="#1b1622"/>
    <path d="M-70 322 H-18M20 318 L68 302" stroke="#ffb547" stroke-width="5" stroke-linecap="round"/>
    <!-- arms up to the risers -->
    <path d="M-58 6 L-80 50M58 6 L80 50" stroke="#1b1622" stroke-width="6" stroke-linecap="round"/>
    <path d="M-44 138 C-84 136 -96 100 -84 58" stroke="#c8553d" stroke-width="25" stroke-linecap="round" fill="none"/>
    <path d="M44 138 C84 136 96 100 84 58" stroke="#b44a35" stroke-width="25" stroke-linecap="round" fill="none"/>
    <circle cx="-83" cy="54" r="14" fill="#2a2433"/><circle cx="83" cy="54" r="14" fill="#2a2433"/>
    <!-- torso -->
    <path d="M-52 128 C-40 112 40 112 52 128 C64 160 62 200 50 226 L-50 226 C-62 200 -64 160 -52 128Z" fill="#c8553d"/>
    <g class="only-solo">
      <path d="M-40 122 L-20 118 C-12 136 12 136 20 118 L40 122 C50 150 50 190 44 216 L-44 216 C-50 190 -50 150 -40 122Z" fill="url(#vest)"/>
      <path d="M-34 146 H34M-38 158 H38" stroke="#2a3121" stroke-width="4" stroke-dasharray="10 5"/>
      <g fill="#6f7d52" stroke="#2a3121" stroke-width="2"><rect x="-36" y="176" width="21" height="30" rx="4"/><rect x="-10.5" y="176" width="21" height="30" rx="4"/><rect x="15" y="176" width="21" height="30" rx="4"/></g>
      <path d="M-30 176 l3 -12 l5 12Z" fill="#fff1d6"/>
      <path d="M22 176 l4 -14 l4 14Z" fill="#ffb547"/>
      <rect x="14" y="128" width="22" height="12" rx="2" fill="#1f9d63"/><rect x="14" y="128" width="6" height="12" fill="#fff"/>
      <circle cx="28" cy="134" r="3.6" fill="#fff"/><circle cx="29.4" cy="133" r="3" fill="#1f9d63"/>
    </g>
    <g class="only-dad">
      <path d="M-22 124 L22 124 L26 160 L44 166 C46 196 44 220 40 240 L-40 240 C-44 220 -46 196 -44 166 L-26 160Z" fill="#fff4e6"/>
      <path d="M-20 126 L-12 110M20 126 L12 110" stroke="#fff4e6" stroke-width="5"/>
      <path d="M0 170 c-6 -10 -20 -6 -16 6 c3 8 16 16 16 16 c0 0 13 -8 16 -16 c4 -12 -10 -16 -16 -6Z" fill="#ff5d8f"/>
      <rect x="-20" y="204" width="40" height="22" rx="5" fill="#ffd3e0"/>
      <path d="M8 206 L16 182" stroke="#b07a45" stroke-width="5" stroke-linecap="round"/><ellipse cx="17" cy="178" rx="7" ry="9" fill="#c98f55" transform="rotate(18 17 178)"/>
    </g>
    <rect x="-48" y="214" width="96" height="12" rx="3" fill="#1b1622" class="only-solo"/>
    <rect x="-8" y="213" width="16" height="14" rx="2" fill="#ffb547" class="only-solo"/>
    <path d="M-40 124 L40 200" stroke="#1b1622" stroke-width="9" class="only-solo"/>
    <g class="only-solo"><g transform="translate(-34 196) rotate(58) scale(.78)">${guitar()}</g></g>
    <!-- head -->
    <rect x="-13" y="92" width="26" height="32" rx="8" fill="#a86c44"/>
    <circle cx="-42" cy="62" r="9" fill="#b0744a"/><circle cx="42" cy="62" r="9" fill="#b0744a"/>
    <path d="M-42 50 C-42 4 42 4 42 50 C42 90 24 112 0 112 C-24 112 -42 90 -42 50Z" fill="url(#skin)"/>
    <!-- beard -->
    <path d="M-42 58 C-38 76 -30 80 -18 78 C-8 74 8 74 18 78 C30 80 38 76 42 58 C44 96 26 118 0 118 C-26 118 -44 96 -42 58Z" fill="#3a3438"/>
    <path d="M-30 92 l4 8M-20 102 l3 7M30 92 l-4 8M20 102 l-3 7M-8 108 l1 6M8 108 l-1 6M0 104v8" stroke="#b9b4b8" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
    <path d="M-14 88 Q0 104 14 88 Q0 92 -14 88Z" fill="#fff"/>
    <path d="M-20 86 C-14 74 -4 76 0 80 C4 76 14 74 20 86 C12 84 6 84 0 84 C-6 84 -12 84 -20 86Z" fill="#2c272b"/>
    <path d="M0 60 C-3 68 -6 72 0 74 C3 74 5 73 5 72" stroke="#8f5634" stroke-width="3" fill="none" stroke-linecap="round"/>
    <!-- hair -->
    <path d="M-44 54 C-52 14 -26 -6 4 -4 C34 -4 52 16 44 54 C40 40 36 30 28 26 C14 32 -10 30 -26 24 C-36 30 -40 40 -44 54Z" fill="#2c272b"/>
    <path d="M-44 54 C-46 44 -44 36 -40 32 L-36 40Z M44 54 C46 44 44 36 40 32 L36 40Z" fill="#b9b4b8"/>
    <path d="M-18 8 C-6 2 10 2 22 8" stroke="#5a535a" stroke-width="4" fill="none" stroke-linecap="round"/>
    <g class="only-solo">
      <path d="M-34 40 L-10 44M34 38 L10 43" stroke="#2c272b" stroke-width="5" stroke-linecap="round"/>
      <path d="M-38 50 H-4 C-4 66 -10 72 -22 72 C-34 72 -38 64 -38 50Z M38 50 H4 C4 66 10 72 22 72 C34 72 38 64 38 50Z" fill="url(#lens)" stroke="#e9c46a" stroke-width="2.4"/>
      <path d="M-6 52 H6" stroke="#e9c46a" stroke-width="2.4"/>
      <path d="M-30 55 l-4 8M14 55 l-4 8" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>
      <path d="M-48 58 C-54 -22 54 -22 48 58" stroke="#15131c" stroke-width="8" fill="none"/>
      <rect x="-58" y="46" width="18" height="32" rx="8" fill="#15131c"/><rect x="40" y="46" width="18" height="32" rx="8" fill="#15131c"/>
      <rect x="-54" y="54" width="5" height="16" rx="2.5" fill="#ffb547"/><rect x="49" y="54" width="5" height="16" rx="2.5" fill="#ffb547"/>
      <path d="M-48 74 C-46 96 -34 100 -20 98" stroke="#15131c" stroke-width="4" fill="none"/><circle cx="-19" cy="98" r="5" fill="#15131c"/>
    </g>
    <g class="only-dad">
      <path d="M-30 42 Q-20 36 -10 41M30 42 Q20 36 10 41" stroke="#2c272b" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <path d="M-28 60 Q-20 51 -12 60M28 60 Q20 51 12 60" stroke="#2c1a12" stroke-width="4" fill="none" stroke-linecap="round"/>
      <g fill="none" stroke="#15131c" stroke-width="3"><rect x="-35" y="47" width="29" height="22" rx="8"/><rect x="6" y="47" width="29" height="22" rx="8"/><path d="M-6 55h12"/></g>
      <path d="M-26 6 L-30 -26 L-14 -12 L0 -32 L14 -12 L30 -26 L26 6Z" fill="#ff7eb0" stroke="#ffd3e0" stroke-width="3" stroke-linejoin="round" transform="rotate(-8)"/>
      <circle cx="-3" cy="-8" r="5" fill="#ffe066"/>
    </g>
  </g>`;
}

/** Sky, skyline and lake for a w x h box. */
export function backdrop(w, h, { ground = h - 70, towerX = w * 0.78, sunX = w / 2, scale = 1, seed = 11 } = {}) {
  return `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#151433"/><stop offset=".4" stop-color="#3b2363"/><stop offset=".72" stop-color="#b4446c"/><stop offset=".92" stop-color="#ff9a4d"/><stop offset="1" stop-color="#ffc56b"/></linearGradient>
    <radialGradient id="sunGlow"><stop offset="0" stop-color="#ffe2a0" stop-opacity=".9"/><stop offset="1" stop-color="#ff9a4d" stop-opacity="0"/></radialGradient>
    <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2c5c"/><stop offset="1" stop-color="#120f22"/></linearGradient>
  </defs>
  <rect width="${w}" height="${ground}" fill="url(#sky)"/>
  ${stars(w, ground * 0.45, Math.round(w / 8))}
  <circle cx="${sunX}" cy="${ground - 50}" r="280" fill="url(#sunGlow)"/>
  <circle cx="${sunX}" cy="${ground - 50}" r="120" fill="#ffd27a"/>
  <g fill="#ffb3a0" opacity=".3" class="clouds" transform="translate(${sunX - 300} ${ground - 560})">
    <rect x="-60" y="330" width="170" height="10" rx="5"/><rect x="-20" y="346" width="90" height="7" rx="3.5"/>
    <rect x="420" y="270" width="170" height="10" rx="5"/><rect x="460" y="286" width="80" height="7" rx="3.5"/>
    <rect x="380" y="380" width="120" height="7" rx="3.5"/>
  </g>
  <g transform="translate(0 ${ground})">${skyline(w, { towerX, scale, seed })}</g>
  <rect y="${ground}" width="${w}" height="${h - ground}" fill="url(#lake)"/>
  <g fill="#ffc56b" opacity=".45" transform="translate(${sunX} ${ground})"><rect x="-70" y="12" width="140" height="3" rx="1.5"/><rect x="-40" y="24" width="80" height="3" rx="1.5"/><rect x="-20" y="36" width="40" height="3" rx="1.5"/></g>
  <g fill="#ff6f91" opacity=".5" transform="translate(${towerX} ${ground})"><rect x="-14" y="14" width="28" height="3" rx="1.5"/><rect x="-8" y="26" width="16" height="3" rx="1.5"/></g>`;
}

export function farChute(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="#2a1c45" opacity=".8"><path d="M-22 0 C-22 -26 22 -26 22 0 Q11 -6 0 0 Q-11 -6 -22 0Z"/><path d="M-20 0L0 30L20 0M0 0V30" stroke="#2a1c45" fill="none"/><circle cy="32" r="4"/><rect x="-4" y="35" width="8" height="12" rx="3"/></g>`;
}

/** Canopy plus operator. About 560 units tall from y=0. */
export function dropper() {
  return `${canopy()}<g transform="translate(0 230)">${operator()}</g>`;
}

export function heroScene() {
  // Drawn wider than the frame so wide and tall crops both stay filled.
  return `<svg class="scene" viewBox="0 0 640 640" overflow="visible" role="img" aria-labelledby="sceneTitle" preserveAspectRatio="xMidYMid slice">
  <title id="sceneTitle">Cartoon of Murtaza parachuting over the Toronto skyline at dusk with an electric guitar</title>
  <defs>${artDefs()}</defs>
  <g transform="translate(-280 0)">${backdrop(1200, 640, { ground: 580, towerX: 280 + 150, sunX: 280 + 330, scale: 0.95 })}</g>
  ${farChute(540, 320, 0.9)}${farChute(40, 360, 0.6)}${farChute(-80, 320, 0.8)}${farChute(720, 340, 0.9)}
  <g transform="translate(350 70) scale(.92)"><g class="dropper"><g class="sway">${dropper()}</g></g></g>
  </svg>`;
}
