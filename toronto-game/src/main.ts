import "./styles.css";
import { Game } from "./game";

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const ui = document.querySelector<HTMLElement>("#ui")!;

// Keep iOS Safari from zooming, scrolling, or bouncing the page.
for (const ev of ["gesturestart", "gesturechange", "gestureend", "dblclick"]) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener("touchmove", (e) => {
  const t = e.target as HTMLElement;
  if (e.touches.length > 1 || !t.closest?.(".body, .tabs, .chips, input[type=range], #title")) e.preventDefault();
}, { passive: false });

function fallback() {
  ui.innerHTML = `<div class="nogl"><h1>Toronto Dreams</h1><p>This browser couldn't start 3D graphics (WebGL).</p><p>Try the latest Safari, Chrome, Edge, or Firefox, and make sure hardware acceleration is turned on.</p></div>`;
}

let ok = false;
try { ok = !!document.createElement("canvas").getContext("webgl2"); } catch { /* unsupported */ }
if (!ok) fallback();
else {
  try {
    const game = new Game(canvas, ui);
    document.getElementById("boot")?.remove();
    if (import.meta.env.DEV) (window as unknown as { __td: Game }).__td = game;
  } catch (err) {
    console.error(err);
    document.getElementById("boot")?.remove();
    fallback();
  }
}
