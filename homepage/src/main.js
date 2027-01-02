import '@fontsource/big-shoulders-display/latin-800.css';
import '@fontsource/big-shoulders-display/latin-900.css';
import '@fontsource-variable/figtree/wght.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './styles.css';
import { openSlot } from './content.js';
import { shareLink } from './share.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const root = document.documentElement;
const store = (kind, k, v) => { try { window[kind].setItem(k, v); } catch { /* storage blocked */ } };
const reduced = () => root.dataset.motion === 'reduce';

/* Intro */
const page = $('#page');
const skip = $('#intro-skip');
const alt = $('#intro-alt');
let raf = 0;
window.__introReady = true;

function countUp() {
  const el = $('[data-count]');
  const end = Number(el.dataset.count);
  if (reduced()) { el.textContent = end; return; }
  const t0 = performance.now();
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / 900);
    el.textContent = Math.round(end * p);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function endIntro() {
  if (!root.classList.contains('intro-on')) return;
  cancelAnimationFrame(raf);
  root.classList.remove('intro-on');
  page.inert = false;
  store('sessionStorage', 'ma-intro', '1');
  $('#top').focus({ preventScroll: true });
  if (!reduced()) {
    root.classList.remove('landed');
    void root.offsetWidth;
    root.classList.add('landed');
    countUp();
  }
}

function startIntro() {
  const ms = window.matchMedia('(max-width: 700px)').matches ? 1400 : 2200;
  root.style.setProperty('--intro-ms', `${ms}ms`);
  root.classList.add('intro-on');
  page.inert = true;
  skip.focus({ preventScroll: true });
  const t0 = performance.now();
  const tick = (t) => {
    const p = Math.min(1, Math.max(0, (t - t0) / ms));
    alt.textContent = Math.round(1500 * (1 - p) ** 2).toLocaleString('en-CA');
    if (p < 1) raf = requestAnimationFrame(tick);
    else endIntro();
  };
  raf = requestAnimationFrame(tick);
}

skip.addEventListener('click', endIntro);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') endIntro(); });
if (root.classList.contains('intro-on')) startIntro();

const replay = $('#replay');
replay.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'instant' });
  startIntro();
});

/* Motion */
const motion = $('#motion');
function syncMotion() {
  motion.setAttribute('aria-pressed', String(reduced()));
  replay.hidden = reduced();
}
motion.hidden = false;
syncMotion();
motion.addEventListener('click', () => {
  root.dataset.motion = reduced() ? 'full' : 'reduce';
  root.classList.remove('landed');
  store('localStorage', 'ma-motion', root.dataset.motion);
  syncMotion();
});
window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
  let pref = null;
  try { pref = localStorage.getItem('ma-motion'); } catch { /* ignore */ }
  if (pref) return;
  root.dataset.motion = e.matches ? 'reduce' : 'full';
  if (e.matches) endIntro();
  syncMotion();
});

/* Operator mode */
$('.modes').hidden = false;
$$('button[data-mode]').forEach((b) => b.addEventListener('click', () => {
  root.dataset.mode = b.dataset.mode;
  $$('button[data-mode]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
  $$('[data-mode-panel]').forEach((p) => { p.hidden = p.dataset.modePanel !== b.dataset.mode; });
}));

/* Squad */
const join = $('#join');
let joins = 0;
join.hidden = false;
join.addEventListener('click', () => {
  $('#slot-msg').textContent = openSlot[joins % openSlot.length];
  joins++;
  join.textContent = 'Try again';
});

/* Sharing */
const toast = $('#toast');
let toastTimer;
function say(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.classList.remove('show'); toast.textContent = ''; }, 2600);
}

$$('[data-share-url]').forEach((btn) => {
  btn.hidden = false;
  const label = btn.querySelector('.share-label');
  let timer;
  btn.addEventListener('click', async () => {
    const { shareUrl: url, shareTitle: title, shareText: text } = btn.dataset;
    const result = await shareLink({ url, title, text }, navigator);
    if (result === 'copied') {
      label.textContent = 'Copied!';
      btn.classList.add('copied');
      say('Link copied to your clipboard');
      clearTimeout(timer);
      timer = setTimeout(() => { label.textContent = 'Share'; btn.classList.remove('copied'); }, 2000);
    } else if (result === 'manual') {
      const input = $('#copy-input');
      input.value = url;
      $('#copy-dialog').showModal();
      input.select();
    }
  });
});
