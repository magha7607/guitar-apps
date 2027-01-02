import { missionHint, missionTitle, salePrice, SHOP_ITEMS, cartTotal, OUTFIT_BUDGET } from "./puzzles";
import { LOC } from "./locations";
import { minimapArrowRotation, toMinimap } from "./orientation";
import { DEFAULT_LOOK } from "./save";
import type { Look, MissionId, SaveData, StationId } from "./types";

const SKINS = ["#f1c7a5", "#c68642", "#8d5524", "#f6d7c3"];
const HAIRS = ["#3b2416", "#1a1a1a", "#c9a227", "#a33b5a", "#f2e6d8"];
const TOPS = ["#ff6fae", "#5ec8c0", "#7c6cff", "#ffd166", "#ffffff"];
const BOTTOMS = ["#3d5a80", "#2c3e50", "#7a2d5a", "#3f8f4a", "#f4d27a"];

export type HudHandlers = {
  onNewGame: (look: Look) => void;
  onContinue: () => void;
  onResume: () => void;
  onQuitTitle: () => void;
  onLookChange: (look: Look) => void;
  onShopToggle: (id: string) => void;
  onShopBuy: () => void;
  onCloseModal: () => void;
  onModalOpen: () => void;
  onTravel: (id: StationId) => void;
  onBackstageSubmit: (value: number) => void;
  onPatternPad: (index: number) => void;
  onDialogueNext: () => void;
};

export class Hud {
  readonly root: HTMLElement;
  look: Look = { ...DEFAULT_LOOK };
  private modalOpen = false;

  constructor(root: HTMLElement, private readonly handlers: HudHandlers) {
    this.root = root;
    this.root.innerHTML = this.template();
    this.bind();
  }

  isModalOpen(): boolean {
    return this.modalOpen;
  }

  showTitle(canContinue: boolean): void {
    this.el("title-screen").classList.remove("hidden");
    this.el("hud").classList.add("hidden");
    this.el("continue-btn").toggleAttribute("disabled", !canContinue);
    this.hideModal();
  }

  showGame(): void {
    this.el("title-screen").classList.add("hidden");
    this.el("hud").classList.remove("hidden");
  }

  setPaused(paused: boolean): void {
    this.el("pause-screen").classList.toggle("hidden", !paused);
    this.modalOpen = paused || !this.el("modal").classList.contains("hidden");
  }

  setStats(data: SaveData): void {
    this.el("money").textContent = `$${data.money.toFixed(2)}`;
    this.el("followers").textContent = `${data.followers}`;
    this.el("mission-name").textContent = missionTitle(data.mission);
    this.el("mission-hint").textContent = missionHint(data.mission);
  }

  setPrompt(text: string | null): void {
    const prompt = this.el("prompt");
    prompt.textContent = text ?? "";
    prompt.classList.toggle("hidden", !text);
  }

  setLockHint(show: boolean): void {
    this.el("lock-hint").classList.toggle("hidden", !show);
  }

  toast(text: string): void {
    const toast = this.el("toast");
    toast.textContent = text;
    toast.classList.remove("hidden");
    window.setTimeout(() => toast.classList.add("hidden"), 2600);
  }

  drawMinimap(
    player: { x: number; z: number; yaw: number },
    marker: { x: number; z: number } | null,
  ): void {
    const canvas = this.el("minimap") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = "#6aa35c";
    ctx.fillRect(0, 0, w, h);
    const mapX = (x: number) => toMinimap(x, 0, w, h).x;
    const mapZ = (z: number) => toMinimap(0, z, w, h).y;
    ctx.fillStyle = "#3a8fbf";
    ctx.fillRect(0, mapZ(-34), w, h - mapZ(-34));
    ctx.strokeStyle = "#3d424c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mapX(-8), mapZ(-20));
    ctx.lineTo(mapX(-8), mapZ(180));
    ctx.moveTo(mapX(70), mapZ(12));
    ctx.lineTo(mapX(-80), mapZ(12));
    ctx.moveTo(mapX(60), mapZ(94));
    ctx.lineTo(mapX(-160), mapZ(94));
    ctx.stroke();
    ctx.fillStyle = "#f4d27a";
    ctx.fillRect(mapX(8), mapZ(-26), 7, 7);
    ctx.fillStyle = "#ff8fb8";
    ctx.fillRect(mapX(-44), mapZ(32), 7, 7);
    ctx.fillStyle = "#9be7ff";
    ctx.fillRect(mapX(44), mapZ(8), 7, 7);
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(mapX(-18), mapZ(16), 6, 6);
    ctx.fillStyle = "#d9b48f";
    ctx.fillRect(mapX(-10), mapZ(176), 6, 6);
    ctx.fillRect(mapX(-150), mapZ(104), 6, 6);
    if (marker) {
      ctx.fillStyle = "#ff4f8b";
      ctx.beginPath();
      ctx.arc(mapX(marker.x), mapZ(marker.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(mapX(player.x), mapZ(player.z));
    ctx.rotate(minimapArrowRotation(player.yaw));
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 5);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  showDialogue(speaker: string, text: string): void {
    this.openModal(`
      <p class="speaker">${speaker}</p>
      <p>${text}</p>
      <button data-action="dialogue-next">Continue</button>
    `);
  }

  showShop(cart: string[], money: number): void {
    const items = SHOP_ITEMS.map((item) => {
      const price = salePrice(item);
      const on = cart.includes(item.id);
      const sale = item.discount ? `<span class="sale">${Math.round(item.discount * 100)}% off</span>` : "";
      const star = item.starlight ? `<span class="star">Starlight</span>` : "";
      return `<button class="shop-item ${on ? "on" : ""}" data-shop="${item.id}">
        <strong>${item.name}</strong>
        <span>${item.kind}</span>
        <span>$${price.toFixed(2)} ${sale}</span>
        ${star}
      </button>`;
    }).join("");
    this.openModal(`
      <h2>Sparkle Galleria</h2>
      <p>Budget $${OUTFIT_BUDGET}. Wallet $${money.toFixed(2)}. Need one top, bottoms, and shoes. At least one Starlight piece. Sale prices are already marked down.</p>
      <div class="shop-grid">${items}</div>
      <p class="total">Bag total: $${cartTotal(cart).toFixed(2)}</p>
      <div class="row">
        <button data-action="shop-buy">Buy outfit</button>
        <button data-action="close" class="ghost">Leave</button>
      </div>
    `);
  }

  showTravel(current: StationId): void {
    const stops: { id: StationId; name: string }[] = [
      { id: "downtown", name: "Downtown" },
      { id: "ridge", name: "Ridge Hill" },
      { id: "whitby", name: "Whitby" },
    ];
    const buttons = stops
      .map((stop) => `<button data-travel="${stop.id}" ${stop.id === current ? "disabled" : ""}>${stop.name}</button>`)
      .join("");
    this.openModal(`<h2>Lake Line</h2><p>Fast travel across the city.</p><div class="row">${buttons}</div><button data-action="close" class="ghost">Stay here</button>`);
  }

  showBackstage(clues: number): void {
    this.openModal(`
      <h2>Backstage door</h2>
      <p>Clue posters found: ${clues}/3</p>
      <p>The encore beat count is <strong>members × harbour lights + encore song</strong>.</p>
      <label>Beat count <input id="beat-input" type="number" min="0" max="99" /></label>
      <div class="row">
        <button data-action="backstage">Try code</button>
        <button data-action="close" class="ghost">Step back</button>
      </div>
    `);
  }

  showPattern(status: string): void {
    this.openModal(`
      <h2>Lantern Grove lights</h2>
      <p>${status}</p>
      <div class="pads">
        <button data-pad="0" class="pad p0">Rose</button>
        <button data-pad="1" class="pad p1">Gold</button>
        <button data-pad="2" class="pad p2">Mint</button>
        <button data-pad="3" class="pad p3">Sky</button>
      </div>
      <button data-action="close" class="ghost">Leave stage</button>
    `);
  }

  flashPad(index: number): void {
    const pad = this.root.querySelector(`[data-pad="${index}"]`);
    if (!pad) return;
    pad.classList.add("lit");
    window.setTimeout(() => pad.classList.remove("lit"), 280);
  }

  showFinale(): void {
    this.openModal(`
      <h2>Starlight Social</h2>
      <p>The Starlings take the Lakeside Arena stage. Your video, outfit, and puzzle wins got you here. The crowd lights up for you.</p>
      <p>You finished Toronto Dreams. Keep exploring, or start a new adventure from the title screen.</p>
      <button data-action="close">Keep exploring</button>
    `);
  }

  hideModal(): void {
    this.el("modal").classList.add("hidden");
    this.modalOpen = !this.el("pause-screen").classList.contains("hidden");
  }

  private openModal(html: string): void {
    const modal = this.el("modal");
    modal.innerHTML = `<div class="card">${html}</div>`;
    modal.classList.remove("hidden");
    this.modalOpen = true;
    this.handlers.onModalOpen();
  }

  private bind(): void {
    this.root.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const button = target.closest("button");
      if (!button) return;
      const action = button.getAttribute("data-action");
      const shop = button.getAttribute("data-shop");
      const travel = button.getAttribute("data-travel") as StationId | null;
      const pad = button.getAttribute("data-pad");
      if (shop) this.handlers.onShopToggle(shop);
      if (travel) this.handlers.onTravel(travel);
      if (pad) this.handlers.onPatternPad(Number(pad));
      if (action === "new-game") this.handlers.onNewGame(this.look);
      if (action === "continue") this.handlers.onContinue();
      if (action === "resume") this.handlers.onResume();
      if (action === "quit") this.handlers.onQuitTitle();
      if (action === "close") this.handlers.onCloseModal();
      if (action === "shop-buy") this.handlers.onShopBuy();
      if (action === "dialogue-next") this.handlers.onDialogueNext();
      if (action === "backstage") {
        const input = this.root.querySelector("#beat-input") as HTMLInputElement | null;
        this.handlers.onBackstageSubmit(Number(input?.value ?? NaN));
      }
    });

    this.root.querySelectorAll<HTMLButtonElement>("[data-look]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.getAttribute("data-look") as keyof Look;
        const value = button.getAttribute("data-color") ?? "";
        this.look = { ...this.look, [key]: value };
        this.paintLook();
        this.handlers.onLookChange(this.look);
      });
    });
    this.paintLook();
  }

  private paintLook(): void {
    this.root.querySelectorAll<HTMLButtonElement>("[data-look]").forEach((button) => {
      const key = button.getAttribute("data-look") as keyof Look;
      button.classList.toggle("on", button.getAttribute("data-color") === this.look[key]);
    });
    const preview = this.el("preview");
    preview.style.setProperty("--skin", this.look.skin);
    preview.style.setProperty("--hair", this.look.hair);
    preview.style.setProperty("--top", this.look.top);
    preview.style.setProperty("--bottom", this.look.bottom);
  }

  setLook(look: Look): void {
    this.look = { ...look };
    this.paintLook();
  }

  private el(id: string): HTMLElement {
    const node = this.root.querySelector(`#${id}`);
    if (!node) throw new Error(`Missing #${id}`);
    return node as HTMLElement;
  }

  private swatches(kind: keyof Look, colors: string[]): string {
    return colors
      .map((color) => `<button class="swatch" data-look="${kind}" data-color="${color}" style="background:${color}" aria-label="${kind} ${color}"></button>`)
      .join("");
  }

  private template(): string {
    return `
      <section id="title-screen" class="overlay">
        <div class="title-card">
          <p class="eyebrow">A kid-friendly city adventure</p>
          <h1>Toronto Dreams</h1>
          <p class="lede">Shop the mall, film a viral clip, plan a city route, and solve your way to the Starlight Social. No combat, no chat, progress stays on this device.</p>
          <div id="preview" class="preview" aria-hidden="true">
            <div class="hair"></div><div class="head"></div><div class="shirt"></div><div class="pants"></div>
          </div>
          <div class="custom">
            <div><span>Skin</span>${this.swatches("skin", SKINS)}</div>
            <div><span>Hair</span>${this.swatches("hair", HAIRS)}</div>
            <div><span>Top</span>${this.swatches("top", TOPS)}</div>
            <div><span>Bottoms</span>${this.swatches("bottom", BOTTOMS)}</div>
          </div>
          <div class="row">
            <button data-action="new-game">New game</button>
            <button data-action="continue" id="continue-btn">Continue</button>
          </div>
          <ul class="controls">
            <li><strong>WASD</strong> move</li>
            <li><strong>Mouse</strong> look</li>
            <li><strong>Shift</strong> run</li>
            <li><strong>E</strong> interact / ride</li>
            <li><strong>R</strong> film</li>
            <li><strong>Esc</strong> pause</li>
          </ul>
        </div>
      </section>
      <div id="hud" class="hidden">
        <div class="stat"><span>Wallet</span><strong id="money">$80.00</strong></div>
        <div class="stat followers"><span>Followers</span><strong id="followers">18</strong></div>
        <canvas id="minimap" width="148" height="148"></canvas>
        <div class="mission">
          <span>Mission</span>
          <strong id="mission-name">Concert budget</strong>
          <p id="mission-hint"></p>
        </div>
        <div id="prompt" class="prompt hidden"></div>
        <div id="lock-hint" class="lock-hint">Click the city to look around</div>
        <div id="toast" class="toast hidden"></div>
      </div>
      <section id="pause-screen" class="overlay hidden">
        <div class="card">
          <h2>Paused</h2>
          <p>Progress saves on this device.</p>
          <div class="row">
            <button data-action="resume">Resume</button>
            <button data-action="quit" class="ghost">Title screen</button>
          </div>
        </div>
      </section>
      <section id="modal" class="overlay hidden"></section>
    `;
  }
}

export function missionMarker(mission: MissionId, data: SaveData): { x: number; z: number } {
  switch (mission) {
    case "outfit":
      return data.completed.includes("outfit") ? { ...LOC.cam } : { ...LOC.lila };
    case "viral":
      if (data.filmed.length === 0) return { x: LOC.needleLook.x, z: LOC.needleLook.z - 6 };
      if (data.filmed.length === 1) return { x: LOC.squareLook.x, z: LOC.squareLook.z - 2 };
      return { ...LOC.pierLook };
    case "route":
      if (data.delivered.length === 0) return { ...LOC.ridgeDrop };
      if (data.delivered.length === 1) return { ...LOC.whitbyDrop };
      return { ...LOC.arenaDoor };
    case "backstage":
      if (!data.clues.includes("square")) return { ...LOC.clueSquare };
      if (!data.clues.includes("mall")) return { ...LOC.clueMall };
      if (!data.clues.includes("needle")) return { ...LOC.clueNeedle };
      return { ...LOC.arenaDoor };
    case "pattern":
      return { ...LOC.grove };
    case "finale":
      return { ...LOC.arenaDoor };
    default:
      return { ...LOC.lila };
  }
}
