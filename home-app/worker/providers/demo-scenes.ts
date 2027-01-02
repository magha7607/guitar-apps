/** Illustrated stand-ins for camera snapshots in demo mode. */

const frame = (sky: [string, string], body: string, glow = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
<radialGradient id="v" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
<radialGradient id="g" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#fff3c4" stop-opacity=".75"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></radialGradient></defs>
<rect width="640" height="400" fill="url(#s)"/>${body}${glow}<rect width="640" height="400" fill="url(#v)"/></svg>`;

const tree = (x: number, y: number, s: number, c = "#3f6b4a", d = "#2f5539") =>
  `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-6" y="-70" width="12" height="70" fill="#5b4636"/><circle cy="-95" r="42" fill="${d}"/><circle cx="-24" cy="-75" r="28" fill="${d}"/><circle cx="24" cy="-78" r="30" fill="${c}"/><circle cx="-6" cy="-104" r="32" fill="${c}"/></g>`;

const house = (x: number, y: number, w: number, wall: string, roof: string) =>
  `<g transform="translate(${x} ${y})"><rect width="${w}" height="90" fill="${wall}"/><path d="M-10 4L${w / 2} -44L${w + 10} 4z" fill="${roof}"/><rect x="${w * 0.15}" y="22" width="${w * 0.22}" height="24" fill="#f3d9a4"/><rect x="${w * 0.62}" y="22" width="${w * 0.22}" height="24" fill="#f3d9a4"/><rect x="${w * 0.42}" y="50" width="${w * 0.16}" height="40" fill="${roof}"/></g>`;

const fence = (y: number, c: string) =>
  Array.from({ length: 34 }, (_, i) => `<path d="M${i * 20} ${y + 80}V${y + 8}l9-8 9 8v72z" fill="${c}" opacity="${i % 2 ? 0.92 : 1}"/>`).join("");

export function demoScene(id: string, lit = false): string {
  switch (id) {
    case "front":
      return frame(["#8fb8d8", "#f1dcc0"], `
${house(40, 120, 150, "#b98a72", "#5a4a48")}${house(250, 110, 170, "#c9b79c", "#4d5560")}${house(470, 125, 150, "#9aa7a8", "#5b4b45")}
${tree(215, 215, 1.05)}${tree(445, 212, 0.9, "#5d7f45", "#47693a")}
<rect y="205" width="640" height="40" fill="#6d7076"/><path d="M0 226h640" stroke="#e8d9a8" stroke-width="3" stroke-dasharray="30 26"/>
<rect y="245" width="640" height="160" fill="#6f9455"/><path d="M0 252h640v18H0z" fill="#cfc8bb"/>
<path d="M300 270h50l90 130H210z" fill="#cfc8bb"/><path d="M285 300h80M265 335h120" stroke="#b3ab9d" stroke-width="3"/>
<ellipse cx="120" cy="320" rx="90" ry="30" fill="#4c7443"/><ellipse cx="530" cy="318" rx="95" ry="30" fill="#4c7443"/>
<path d="M0 370h640v30H0z" fill="#8a6f5c"/><rect x="0" y="0" width="34" height="400" fill="#e9e2d6"/><rect x="606" y="0" width="34" height="400" fill="#e9e2d6"/>
<g transform="translate(420 330)"><path d="M0 10l40-14 40 14v44l-40 14-40-14z" fill="#b98b5a"/><path d="M0 10l40 14 40-14-40-14z" fill="#d3a874"/><path d="M40 24v44l40-14V10z" fill="#a07749"/><path d="M20 3l40 14" stroke="#efe2c8" stroke-width="6"/></g>`);
    case "driveway":
      return frame(["#33415e", "#c98f7a"], `
${tree(80, 190, 1.2, "#2f4a44", "#263d39")}${tree(560, 190, 1.3, "#2f4a44", "#263d39")}${tree(330, 180, 0.8, "#2f4a44", "#263d39")}
<rect y="180" width="640" height="220" fill="#3f5a44"/><rect y="185" width="640" height="26" fill="#4a4e58"/>
<path d="M230 211h180l170 189H60z" fill="#6b6d74"/>
<g transform="translate(320 300)"><ellipse cy="62" rx="120" ry="16" fill="#000" opacity=".3"/>
<path d="M-105 50v-40q0-18 20-24l20-40q6-10 20-10h90q14 0 20 10l20 40q20 6 20 24v40z" fill="#9c3b3b"/>
<path d="M-55 -14l14-32q3-6 10-6h62q7 0 10 6l14 32z" fill="#2b3442"/><rect x="-95" y="6" width="40" height="14" rx="6" fill="#f4e7c5"/><rect x="55" y="6" width="40" height="14" rx="6" fill="#f4e7c5"/>
<rect x="-35" y="22" width="70" height="14" rx="4" fill="#2a2a2e"/><rect x="-95" y="48" width="34" height="20" rx="5" fill="#1d1d20"/><rect x="61" y="48" width="34" height="20" rx="5" fill="#1d1d20"/></g>`,
        lit ? `<rect width="640" height="400" fill="url(#g)"/>` : "");
    default:
      return frame(["#a9cfe0", "#eaf0dc"], `
${tree(110, 170, 1.3, "#5b8a4c", "#46733f")}${tree(300, 160, 1, "#6c9650", "#557f45")}${tree(520, 170, 1.4, "#5b8a4c", "#46733f")}
${fence(140, "#a8835e")}<rect y="218" width="640" height="182" fill="#78a35a"/>
<path d="M0 218h640v34q-320 30-640 0z" fill="#6a4e3a"/>
${[40, 90, 150, 480, 540, 600].map((x, i) => `<circle cx="${x}" cy="232" r="16" fill="#3f7a45"/><circle cx="${x + 4}" cy="226" r="6" fill="${["#f2c14e", "#e86f68", "#f4f1e8"][i % 3]}"/>`).join("")}
<ellipse cx="320" cy="400" rx="300" ry="80" fill="#c8bba8"/>
<g transform="translate(320 330)"><rect x="-4" y="-10" width="8" height="50" fill="#3d3a38"/><ellipse cy="-10" rx="70" ry="18" fill="#55504b"/>
<rect x="-120" y="-20" width="36" height="50" rx="8" fill="#d8cfc0"/><rect x="84" y="-20" width="36" height="50" rx="8" fill="#d8cfc0"/></g>
<path d="M640 300q-80 10-110 40t-90 10" fill="none" stroke="#2f6f4f" stroke-width="6" stroke-linecap="round"/>`);
  }
}
