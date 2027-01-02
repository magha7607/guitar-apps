// Renders the page to static HTML at build time, so it works before (and without) JavaScript.
import { projects } from './projects.js';
import { site, modes, squad, rewards, about } from './content.js';
import { heroScene, skyline, stars } from './art/scene.js';
import { thumb } from './art/thumbs.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const icon = (d, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
export const icons = {
  share: icon('<path d="M12 15V3M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
  arrow: icon('<path d="M7 17 17 7M8 7h9v9"/>'),
  down: icon('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  bolt: icon('<path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="currentColor"/>'),
  shield: icon('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
  guitar: icon('<path d="m14 10 6-6M18 3l3 3"/><path d="M14 10c-2-2-5-1.5-5.5 1C8 13 5 12.5 4 15c-1.5 3.5 1.5 6.5 5 5 2.5-1 2-4 4-4.5 2.5-.5 3-3.5 1-5.5z"/><path d="m8 16 .01 0"/>'),
  ball: icon('<path d="M8 4h8v6a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8"/>'),
  spark: icon('<path d="M12 3c.8 5 3 7.2 8 8-5 .8-7.2 3-8 8-.8-5-3-7.2-8-8 5-.8 7.2-3 8-8z"/>'),
  lock: icon('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  motion: icon('<path d="M3 12h4l3-7 4 14 3-7h4"/>'),
  replay: icon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
};

export const logo = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 4 56 13v18c0 14-10 24-24 29C18 55 8 45 8 31V13z" fill="#ffb547"/><path d="M19 42V21l13 13 13-13v21" fill="none" stroke="#15112a" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/></svg>`;

const shareBtn = ({ url, title, text, label, cls = '' }) =>
  `<button type="button" class="share ${cls}" data-share-url="${esc(url)}" data-share-title="${esc(title)}" data-share-text="${esc(text)}" aria-label="Share ${esc(label)}" hidden>${icons.share}<span class="share-label">Share</span></button>`;

const homeShare = (cls) => shareBtn({ url: site.url, title: site.title, text: site.shareText, label: 'this site', cls });

function modeBlock(key) {
  const m = modes[key];
  return `<div class="op-mode" data-mode-panel="${key}"${key === 'dad' ? ' hidden' : ''}>
    <p class="op-callsign">${esc(m.callsign)}</p>
    <p class="op-status"><span class="dot" aria-hidden="true"></span>${esc(m.status)}</p>
    <dl class="stats">${m.stats.map((s) => `<div class="stat"><dt>${esc(s.k)}</dt><dd><strong>${esc(s.v)}</strong><span>${esc(s.n)}</span></dd></div>`).join('')}</dl>
    <ul class="perks" aria-label="Perks">${m.perks.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
  </div>`;
}

function uniqueIds(svg, prefix) {
  return svg.replace(/id="([^"]+)"/g, `id="${prefix}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}-$1)`);
}

export function projectCard(p) {
  const host = new URL(p.url).host;
  return `<li class="card" id="${esc(p.id)}" style="--accent:${esc(p.accent || '#ffb547')}">
    <article aria-labelledby="${esc(p.id)}-title">
      <div class="card-art">${uniqueIds(thumb(p.art), esc(p.id))}${p.isNew ? '<span class="badge-new">New</span>' : ''}</div>
      <div class="card-body">
        <p class="card-cat">${esc(p.category)}</p>
        <h3 id="${esc(p.id)}-title">${esc(p.name)}</h3>
        <p class="card-pitch">${esc(p.pitch)}</p>
        ${p.note ? `<p class="card-note">${esc(p.note)}</p>` : ''}
        <ul class="tags" aria-label="Features">${(p.tags || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <div class="card-actions">
          <a class="card-link" href="${esc(p.url)}" aria-label="${esc(p.cta || 'Open')}: ${esc(p.name)}">${esc(p.cta || 'Open')}${icons.arrow}</a>
          <span class="card-host" aria-hidden="true">${esc(host)}</span>
          ${shareBtn({ url: p.url, title: p.name, text: p.pitch, label: p.name, cls: 'share-card' })}
        </div>
      </div>
    </article>
  </li>`;
}

export function streakRewards(count) {
  const list = rewards.filter((r) => r.at <= count).slice(-4);
  const next = rewards.find((r) => r.at > count) || { at: count + 1, name: 'Next app', line: rewards[rewards.length - 1].line };
  return [...list.filter((r) => r.name !== 'Next app').map((r) => ({ ...r, locked: false })), { ...next, locked: true }];
}

export function renderHead() {
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', name: site.name, url: site.url, description: site.description },
      { '@type': 'Person', name: site.name, url: site.url, homeLocation: { '@type': 'Place', name: 'Toronto, Ontario, Canada' } },
      { '@type': 'ItemList', name: 'Projects', itemListElement: projects.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, url: p.url })) },
    ],
  };
  return `<title>${esc(site.title)}</title>
<meta name="description" content="${esc(site.description)}">
<link rel="canonical" href="${site.url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:locale" content="en_CA">
<meta property="og:url" content="${site.url}">
<meta property="og:title" content="${esc(site.title)}">
<meta property="og:description" content="${esc(site.description)}">
<meta property="og:image" content="${site.ogImage}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(site.ogAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(site.title)}">
<meta name="twitter:description" content="${esc(site.description)}">
<meta name="twitter:image" content="${site.ogImage}">
<meta name="twitter:image:alt" content="${esc(site.ogAlt)}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}

export function renderBody() {
  const n = projects.length;
  return `
<a class="skip-link" href="#projects">Skip to projects</a>

<div class="intro" id="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
  <div class="intro-inner">
    <svg class="intro-chute" viewBox="0 0 80 80" aria-hidden="true" focusable="false"><path d="M6 34C6-4 74-4 74 34Q65 28 57 34Q48 28 40 34Q32 28 23 34Q15 28 6 34Z" fill="#ffb547"/><path d="M40 6C30 10 24 20 23 34Q32 28 40 34ZM40 6C50 10 56 20 57 34Q48 28 40 34Z" fill="#fff1d6"/><path d="M8 34 40 64 72 34M24 34l16 30 16-30" stroke="#f4ecff" stroke-width="1.5" fill="none"/><circle cx="40" cy="64" r="5" fill="#f4ecff"/><rect x="35" y="69" width="10" height="10" rx="4" fill="#f4ecff"/></svg>
    <p class="intro-kicker">Now entering</p>
    <h2 class="intro-title" id="intro-title">The Greater Toronto Area</h2>
    <div class="intro-alt" aria-hidden="true"><span id="intro-alt">1,500</span><small>m</small></div>
    <div class="intro-bar" aria-hidden="true"><span></span></div>
    <p class="intro-tip">Tip: the safe zone is wherever dinner is ready by&nbsp;8.</p>
    <button type="button" class="btn btn-ghost intro-skip" id="intro-skip">Skip intro</button>
  </div>
</div>

<div id="page">
<header class="topbar">
  <div class="wrap topbar-in">
    <a class="brand" href="#top"><span class="brand-mark">${logo}</span><span>Murtaza Agha</span></a>
    <nav aria-label="Main">
      <a href="#projects">Projects</a>
      <a href="#squad" class="nav-wide">Squad</a>
      <a href="#about" class="nav-wide">About</a>
    </nav>
    ${homeShare('share-top')}
  </div>
</header>

<main id="top" tabindex="-1">
<section class="hero" aria-labelledby="hero-title">
  <svg class="hero-bg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    ${stars(1600, 500, 90, 21)}
    <g transform="translate(0 900)" opacity=".5">${skyline(1600, { seed: 4, towerX: 1500, scale: 1.3, back: '#1d1838', front: '#120f24', lit: '#6b5a8a' })}</g>
  </svg>
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="kicker"><span class="dot" aria-hidden="true"></span>Now dropping in · Toronto</p>
      <h1 id="hero-title"><span class="h1-name">Murtaza Agha</span> <span class="h1-big">Certified <em>Warzone</em> crack<span class="ast">*</span></span></h1>
      <p class="fine">*Self-certified. Witnesses unavailable.</p>
      <p class="lede">I’m a Pakistani-Canadian dad in Toronto who fights fraud by day, chases ’90s guitar riffs by night, and builds apps with AI somewhere in between.</p>
      <div class="ctas">
        <a class="btn btn-primary" href="#projects">See what I’ve built ${icons.down}</a>
        <a class="btn btn-ghost" href="#squad">Squad up</a>
      </div>
      <a class="streak" href="#rewards">
        <span class="streak-num"><span data-count="${n}">${n}</span></span>
        <span class="streak-text"><strong>${n}-app ship streak</strong><span>${n} shipped in a row. Zero rage quits.</span></span>
        <span class="pips" aria-hidden="true">${'<i class="on"></i>'.repeat(Math.min(n, 8))}<i></i></span>
      </a>
    </div>

    <div class="showcase">
    <div class="stage">
      <div class="stage-frame">
        ${heroScene()}
        <div class="hud hud-tl" aria-hidden="true"><span>Drop zone</span>43.65° N, 79.38° W</div>
        <div class="hud hud-br" aria-hidden="true"><span>Threat level</span><b class="only-solo">Mild</b><b class="only-dad">Snack run</b></div>
        <span class="corner c1"></span><span class="corner c4"></span>
      </div>
    </div>

    <aside class="op" aria-labelledby="op-title">
      <div class="op-head">
        <h2 id="op-title">Operator card</h2>
        <span class="lvl">LVL 50</span>
      </div>
      <div class="modes" role="group" aria-label="Operator mode" hidden>
        ${Object.entries(modes).map(([k, m]) => `<button type="button" data-mode="${k}" aria-pressed="${k === 'solo'}">${esc(m.label)}</button>`).join('')}
      </div>
      <div>${modeBlock('solo')}${modeBlock('dad')}</div>
    </aside>
    </div>
  </div>
</section>

<section class="section projects" id="projects" aria-labelledby="projects-title" tabindex="-1">
  <div class="wrap">
    <div class="sec-head">
      <p class="eyebrow">The arsenal</p>
      <h2 id="projects-title">Things I’ve built</h2>
      <p>Each one fixes something in my own week. Pick a drop and jump in.</p>
    </div>
    <ul class="grid" role="list">${projects.map(projectCard).join('')}</ul>
  </div>
</section>

<section class="section squad-sec" id="squad" aria-labelledby="squad-title">
  <div class="wrap duo">
    <div>
      <div class="sec-head">
        <p class="eyebrow">Lobby</p>
        <h2 id="squad-title">Squad up</h2>
        <p>We don’t always win, but we always have a plan for whose fault it was.</p>
      </div>
      <ul class="squad" role="list">
        ${squad.map((s) => `<li class="mate tone-${s.tone}"><span class="avatar" aria-hidden="true">${esc(s.name.replace(/^xX_/, '')[0])}</span><div><h3>${esc(s.name)} <small>${esc(s.role)}</small></h3><p>${esc(s.line)}</p></div><span class="ready">${esc(s.state)}</span></li>`).join('')}
        <li class="mate mate-open"><span class="avatar" aria-hidden="true">${icons.plus}</span><div><h3>You? <small>Open slot</small></h3><p id="slot-msg" aria-live="polite">Must be okay with “one more game” meaning four.</p></div><button type="button" class="btn btn-small" id="join" hidden>Join squad</button></li>
      </ul>
    </div>
    <div id="rewards">
      <div class="sec-head">
        <p class="eyebrow">Ship streak: ${n}</p>
        <h2>Streak rewards</h2>
        <p>Every app I ship unlocks something completely useless.</p>
      </div>
      <ol class="rewards" role="list">
        ${streakRewards(n).map((r) => `<li class="${r.locked ? 'locked' : ''}"><span class="rw-icon">${r.locked ? icons.lock : icons.bolt}</span><div><h3>${esc(r.name)}</h3><p>${esc(r.line)}</p></div><span class="rw-at">${r.locked ? 'Locked · ' : ''}${r.at} ${r.at === 1 ? 'app' : 'apps'}</span></li>`).join('')}
      </ol>
    </div>
  </div>
</section>

<section class="section about" id="about" aria-labelledby="about-title">
  <div class="wrap">
    <div class="sec-head">
      <p class="eyebrow">Behind the headset</p>
      <h2 id="about-title">Player profile</h2>
      <p>Three hours of commuting a day leaves a lot of time for ideas. This is where they end up.</p>
    </div>
    <ul class="about-grid" role="list">
      ${about.map((a) => `<li><span class="about-icon">${icons[a.icon]}</span><h3>${esc(a.title)}</h3><p>${esc(a.text)}</p></li>`).join('')}
    </ul>
  </div>
</section>
</main>

<footer class="footer">
  <div class="wrap footer-in">
    <div>
      <p class="foot-big">GG. Thanks for dropping in.</p>
      <p class="foot-small">© ${new Date().getFullYear()} Murtaza Agha · Made in the Greater Toronto Area. A loving parody, not affiliated with any game or publisher.</p>
    </div>
    <div class="foot-actions">
      ${homeShare('share-foot')}
      <button type="button" class="chip-btn" id="replay" hidden>${icons.replay}Replay intro</button>
      <button type="button" class="chip-btn" id="motion" aria-pressed="false" hidden>${icons.motion}Reduce motion</button>
    </div>
  </div>
</footer>
</div>

<div class="toast" id="toast" role="status" aria-live="polite"></div>
<dialog class="copy-dialog" id="copy-dialog" aria-labelledby="copy-title">
  <form method="dialog">
    <h2 id="copy-title">Copy this link</h2>
    <label for="copy-input" class="sr-only">Link</label>
    <input id="copy-input" type="text" readonly>
    <button class="btn btn-primary">Done</button>
  </form>
</dialog>`;
}
