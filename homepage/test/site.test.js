import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projects } from '../src/projects.js';
import { site } from '../src/content.js';
import { renderHead, renderBody, projectCard, streakRewards } from '../src/render.js';
import { shareLink } from '../src/share.js';

test('projects have unique ids and valid fields', () => {
  assert.equal(new Set(projects.map((p) => p.id)).size, projects.length);
  for (const p of projects) {
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.equal(new URL(p.url).protocol, 'https:');
    for (const k of ['name', 'category', 'pitch']) assert.ok(p[k], `${p.id} needs ${k}`);
  }
});

test('every project gets a card, a link, and a share button', () => {
  const html = renderBody();
  for (const p of projects) {
    assert.ok(html.includes(`href="${p.url}"`));
    assert.ok(html.includes(`data-share-url="${p.url}"`));
  }
  assert.ok(html.includes(`data-share-url="${site.url}"`));
  assert.ok(html.includes(`data-count="${projects.length}"`));
});

test('a minimal new project renders with fallback art and escaped text', () => {
  const html = projectCard({ id: 'x', name: '<b>X</b>', url: 'https://x.example.com', category: 'c', pitch: 'p', isNew: true });
  assert.ok(html.includes('&lt;b&gt;X'));
  assert.ok(html.includes('<svg'));
  assert.ok(html.includes('badge-new'));
});

test('element ids are unique', () => {
  const ids = [...renderBody().matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test('streak always ends with one locked reward', () => {
  for (const n of [0, 1, 4, 5, 12]) {
    const r = streakRewards(n);
    assert.equal(r.filter((x) => x.locked).length, 1);
    assert.ok(r.at(-1).locked && r.at(-1).at > n);
  }
});

test('social meta uses an absolute 1200x630 image', () => {
  const head = renderHead();
  assert.ok(head.includes('<meta property="og:image" content="https://murtazaagha.com/og-image.png">'));
  assert.ok(head.includes('<meta name="twitter:card" content="summary_large_image">'));
  const png = readFileSync(new URL('../public/og-image.png', import.meta.url));
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

test('no third-party assets are loaded', () => {
  const html = renderHead() + renderBody() + readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /src="https?:/);
});

const data = { url: 'https://example.com/', title: 't', text: 'x' };
test('share prefers the native sheet', async () => {
  let got;
  assert.equal(await shareLink(data, { share: async (d) => { got = d; } }), 'shared');
  assert.deepEqual(got, data);
});
test('cancelling the share sheet does not copy', async () => {
  const nav = { share: async () => { throw Object.assign(new Error(), { name: 'AbortError' }); }, clipboard: { writeText: () => assert.fail() } };
  assert.equal(await shareLink(data, nav), 'cancelled');
});
test('share falls back to copying, then to manual copy', async () => {
  let copied;
  const clipboard = { writeText: async (t) => { copied = t; } };
  assert.equal(await shareLink(data, { clipboard }), 'copied');
  assert.equal(copied, data.url);
  assert.equal(await shareLink(data, { clipboard, share: async () => { throw new Error('nope'); } }), 'copied');
  assert.equal(await shareLink(data, {}), 'manual');
});
