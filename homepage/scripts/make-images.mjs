// Renders the social card (1200x630) and PNG icons from code into public/.
// Run `npm run og` after changing the art or the project list.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Resvg } from '@resvg/resvg-js';
import { artDefs, backdrop, dropper, farChute } from '../src/art/scene.js';
import { projects } from '../src/projects.js';
import { logo } from '../src/render.js';

const require = createRequire(import.meta.url);
const font = (p) => require.resolve(`@expo-google-fonts/${p}`);
const fontFiles = [
  font('big-shoulders-display/BigShouldersDisplay_900Black.ttf'),
  font('big-shoulders-display/BigShouldersDisplay_800ExtraBold.ttf'),
  font('figtree/600SemiBold/Figtree_600SemiBold.ttf'),
  font('jetbrains-mono/700Bold/JetBrainsMono_700Bold.ttf'),
];
const out = (name, data) => writeFileSync(new URL(`../public/${name}`, import.meta.url), data);
const png = (svg, width) =>
  new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Figtree' } }).render().asPng();

const D = `font-family="Big Shoulders Display" font-weight="900"`;
const M = `font-family="JetBrains Mono" font-weight="700"`;
const B = `font-family="Figtree" font-weight="600"`;
const mark = logo.replace(/^<svg[^>]*>|<\/svg>$/g, '');

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<style>.only-dad{display:none}</style>
<defs>${artDefs()}
  <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0f0c1f"/><stop offset=".42" stop-color="#0f0c1f" stop-opacity=".96"/><stop offset=".66" stop-color="#0f0c1f" stop-opacity="0"/></linearGradient>
</defs>
${backdrop(1200, 630, { ground: 575, towerX: 1110, sunX: 900, scale: 1.05, seed: 8 })}
${farChute(700, 330, 0.8)}
<rect width="1200" height="630" fill="url(#fade)"/>
<g transform="translate(905 62) scale(.98)">${dropper()}</g>
<g transform="translate(68 58) scale(.8)">${mark}</g>
<text x="132" y="97" ${D} font-size="40" letter-spacing="2" fill="#f7f2ff">MURTAZA AGHA</text>
<text x="66" y="250" ${D} font-size="132" fill="#f7f2ff">CERTIFIED</text>
<text x="66" y="364" ${D} font-size="132" fill="#ffb547">WARZONE</text>
<text x="66" y="478" ${D} font-size="132" fill="#f7f2ff">CRACK</text>
<text x="70" y="530" ${B} font-size="27" fill="#e4dcf5">Dad, guitarist, and builder of ${projects.length} apps.</text>
<text x="70" y="578" ${M} font-size="20" letter-spacing="1.5" fill="#ffb547">MURTAZAAGHA.COM</text>
</svg>`;
out('og-image.png', png(og, 1200));

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${mark}</svg>\n`;
out('favicon.svg', favicon);
out('favicon-32.png', png(favicon, 32));
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#15112a"/><g transform="translate(10 10) scale(.6875)">${mark}</g></svg>`;
out('apple-touch-icon.png', png(tile, 180));
out('icon-192.png', png(tile, 192));
out('icon-512.png', png(tile, 512));
console.log('Wrote og-image.png and icons to public/');
