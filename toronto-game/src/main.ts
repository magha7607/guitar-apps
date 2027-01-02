import { Game } from "./game/Game";
import "./styles.css";

const canvas = document.querySelector("#view");
const ui = document.querySelector("#ui");
if (!(canvas instanceof HTMLCanvasElement) || !(ui instanceof HTMLElement)) {
  throw new Error("Toronto Dreams could not find its canvas.");
}

new Game(canvas, ui);
