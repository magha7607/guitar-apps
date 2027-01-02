import * as THREE from "three";
import { sfxBad, sfxClick, sfxOk, sfxSpark, tone, unlockAudio } from "./audio";
import { animateWalk, applyLook, createCharacter, createNpc, type CharacterRig } from "./character";
import { Hud, missionMarker } from "./hud";
import { Input } from "./input";
import { LOC, PHOTO_SPOTS, SPARKS, STATIONS } from "./locations";
import {
  checkBackstage,
  checkOutfit,
  checkPattern,
  FINALE_FOLLOWERS,
  nextDelivery,
  PATTERN_ROUNDS,
  tryDeliver,
  tryFilmShot,
} from "./puzzles";
import { clearSave, defaultSave, hasSave, loadSave, writeSave } from "./save";
import type { Look, MissionId, SaveData, StationId } from "./types";
import { createWorld, resolveCollision, type World } from "./world";

type Mode = "title" | "play";

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly world: World;
  private readonly player: CharacterRig;
  private readonly input: Input;
  private readonly hud: Hud;
  private readonly clock = new THREE.Clock();
  private data: SaveData = defaultSave();
  private mode: Mode = "title";
  private paused = false;
  private yaw = Math.PI;
  private pitch = 0.28;
  private saveTimer = 0;
  private dialogueQueue: { speaker: string; text: string }[] = [];
  private shopCart: string[] = [];
  private patternRound = 0;
  private patternInput: number[] = [];
  private patternLock = false;
  private lila: THREE.Group;
  private cam: THREE.Group;
  private courier: THREE.Group;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 300);
    this.world = createWorld();
    this.player = createCharacter(this.data.look);
    this.world.scene.add(this.player.group);
    this.lila = createNpc("#ff8fb8", "#3b2416");
    this.lila.position.set(LOC.lila.x, 0, LOC.lila.z);
    this.world.scene.add(this.lila);
    this.cam = createNpc("#5ec8c0", "#1a1a1a");
    this.cam.position.set(LOC.cam.x, 0, LOC.cam.z);
    this.world.scene.add(this.cam);
    this.courier = createNpc("#ffd166", "#a33b5a");
    this.courier.position.set(LOC.courier.x, 0, LOC.courier.z);
    this.world.scene.add(this.courier);
    this.input = new Input(canvas);
    this.hud = new Hud(ui, {
      onNewGame: (look) => this.startNew(look),
      onContinue: () => this.continueGame(),
      onResume: () => this.setPaused(false),
      onQuitTitle: () => this.toTitle(),
      onLookChange: (look) => this.changeLook(look),
      onShopToggle: (id) => this.toggleShop(id),
      onShopBuy: () => this.buyOutfit(),
      onCloseModal: () => this.closeModal(),
      onTravel: (id) => this.travel(id),
      onBackstageSubmit: (value) => this.submitBackstage(value),
      onPatternPad: (index) => this.pressPad(index),
      onDialogueNext: () => this.nextDialogue(),
    });
    this.hud.showTitle(hasSave());
    window.addEventListener("resize", this.onResize);
    this.loop();
  }

  private startNew(look: Look): void {
    unlockAudio();
    sfxClick();
    clearSave();
    this.data = defaultSave();
    this.data.look = { ...look };
    applyLook(this.player, this.data.look);
    this.enterPlay();
    this.queueDialogue([
      { speaker: "Lila", text: "Welcome to the city! The Starlight Social is the big concert, and we have to earn our way there." },
      { speaker: "Lila", text: "First job: a sparkle outfit from Sparkle Galleria. Budget is $72. Sale tags matter, so do the price math." },
    ]);
  }

  private continueGame(): void {
    const saved = loadSave();
    if (!saved) return;
    unlockAudio();
    this.data = saved;
    this.hud.setLook(saved.look);
    applyLook(this.player, saved.look);
    this.enterPlay();
  }

  private enterPlay(): void {
    this.mode = "play";
    this.paused = false;
    this.yaw = this.data.yaw;
    this.player.group.position.set(this.data.x, 0, this.data.z);
    this.hud.showGame();
    this.hud.setPaused(false);
    this.hud.setStats(this.data);
    this.refreshSparks();
    this.persist();
  }

  private toTitle(): void {
    this.persist();
    this.mode = "title";
    this.paused = false;
    document.exitPointerLock();
    this.hud.setPaused(false);
    this.hud.hideModal();
    this.hud.showTitle(hasSave());
  }

  private changeLook(look: Look): void {
    this.data.look = { ...look };
    applyLook(this.player, look);
  }

  private setPaused(paused: boolean): void {
    this.paused = paused;
    this.hud.setPaused(paused);
    if (paused) document.exitPointerLock();
  }

  private closeModal(): void {
    this.hud.hideModal();
  }

  private queueDialogue(lines: { speaker: string; text: string }[]): void {
    this.dialogueQueue = lines;
    this.nextDialogue();
  }

  private nextDialogue(): void {
    const line = this.dialogueQueue.shift();
    if (!line) {
      this.hud.hideModal();
      return;
    }
    this.hud.showDialogue(line.speaker, line.text);
  }

  private persist(): void {
    this.data.x = this.player.group.position.x;
    this.data.z = this.player.group.position.z;
    this.data.yaw = this.yaw;
    writeSave(this.data);
  }

  private complete(mission: MissionId, money: number, followers: number, next: MissionId): void {
    if (!this.data.completed.includes(mission)) this.data.completed.push(mission);
    this.data.money = Math.round((this.data.money + money) * 100) / 100;
    this.data.followers += followers;
    this.data.mission = next;
    this.hud.setStats(this.data);
    this.persist();
    sfxOk();
  }

  private dist(x: number, z: number): number {
    const dx = this.player.group.position.x - x;
    const dz = this.player.group.position.z - z;
    return Math.hypot(dx, dz);
  }

  private facing(lookX: number, lookZ: number): boolean {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const toX = lookX - this.player.group.position.x;
    const toZ = lookZ - this.player.group.position.z;
    const len = Math.hypot(toX, toZ) || 1;
    const lookLen = Math.hypot(dir.x, dir.z) || 1;
    const dot = (dir.x / lookLen) * (toX / len) + (dir.z / lookLen) * (toZ / len);
    return dot > 0.45;
  }

  private toggleShop(id: string): void {
    if (this.shopCart.includes(id)) this.shopCart = this.shopCart.filter((item) => item !== id);
    else this.shopCart = [...this.shopCart, id];
    this.hud.showShop(this.shopCart, this.data.money);
  }

  private buyOutfit(): void {
    const result = checkOutfit(this.shopCart, this.data.money);
    if (!result.ok) {
      sfxBad();
      this.hud.toast(result.reason);
      this.hud.showShop(this.shopCart, this.data.money);
      return;
    }
    this.data.money = Math.round((this.data.money - result.total) * 100) / 100;
    this.data.cart = [...this.shopCart];
    this.data.wearingOutfit = true;
    this.complete("outfit", 20, 25, "viral");
    this.hud.hideModal();
    this.queueDialogue([
      { speaker: "Clerk", text: `Sold! $${result.total.toFixed(2)} well spent. You look stage-ready.` },
      { speaker: "Cam", text: "Viral video time. Film Sky Needle, then Spark Square, then the west pier. Stand in the gold rings and face the landmark." },
    ]);
  }

  private travel(id: StationId): void {
    const station = STATIONS.find((stop) => stop.id === id);
    if (!station) return;
    this.player.group.position.set(station.x + 5, 0, station.z);
    this.data.riding = "none";
    this.hud.hideModal();
    this.hud.toast(`Lake Line arrived: ${station.name}`);
    sfxOk();
    this.persist();
  }

  private submitBackstage(value: number): void {
    const result = checkBackstage(value, this.data.clues.length);
    if (!result.ok) {
      sfxBad();
      this.hud.toast(result.reason);
      return;
    }
    this.complete("backstage", 15, 20, "pattern");
    this.hud.hideModal();
    this.queueDialogue([
      { speaker: "Stage manager", text: "11 beats. That's the encore. Wristband is yours." },
      { speaker: "Stage manager", text: "Lantern Grove in Ridge Hill has the last puzzle before the concert." },
    ]);
  }

  private async playPattern(): Promise<void> {
    this.patternLock = true;
    this.patternInput = [];
    const sequence = PATTERN_ROUNDS[this.patternRound] ?? [];
    this.hud.showPattern(`Watch round ${this.patternRound + 1} of ${PATTERN_ROUNDS.length}.`);
    await wait(400);
    for (const pad of sequence) {
      this.hud.flashPad(pad);
      tone(420 + pad * 110, 0.18, "sine", 0.05);
      await wait(420);
    }
    this.patternLock = false;
    this.hud.showPattern("Your turn. Repeat the lights.");
  }

  private pressPad(index: number): void {
    if (this.patternLock || this.data.mission !== "pattern") return;
    this.hud.flashPad(index);
    tone(420 + index * 110, 0.12, "sine", 0.05);
    this.patternInput.push(index);
    const target = PATTERN_ROUNDS[this.patternRound] ?? [];
    const soFar = this.patternInput;
    if (soFar.some((value, i) => value !== target[i])) {
      sfxBad();
      this.hud.toast("Pattern broke. Watch again.");
      void this.playPattern();
      return;
    }
    if (soFar.length === target.length && checkPattern(this.patternRound, soFar)) {
      this.patternRound += 1;
      if (this.patternRound >= PATTERN_ROUNDS.length) {
        this.data.patternCleared = true;
        this.complete("pattern", 20, 25, "finale");
        this.hud.hideModal();
        this.queueDialogue([
          { speaker: "Grove host", text: "You kept the lantern beat. The Starlight Social is waiting at Lakeside Arena." },
        ]);
      } else {
        sfxOk();
        void this.playPattern();
      }
    }
  }

  private refreshSparks(): void {
    for (const spark of SPARKS) {
      const mesh = this.world.sparkMeshes.get(spark.id);
      if (mesh) mesh.visible = !this.data.sparks.includes(spark.id);
    }
  }

  private currentMarker(): { x: number; z: number } {
    if (this.data.mission === "outfit" && this.data.completed.includes("outfit") === false) {
      if (this.dist(LOC.lila.x, LOC.lila.z) < 40 && this.data.money === 80 && this.data.followers === 18) {
        return { x: LOC.lila.x, z: LOC.lila.z };
      }
      return { x: LOC.mallDoor.x, z: LOC.mallDoor.z };
    }
    if (this.data.mission === "viral" && this.data.filmed.length === 0 && this.dist(LOC.cam.x, LOC.cam.z) > 8) {
      return { x: LOC.cam.x, z: LOC.cam.z };
    }
    if (this.data.mission === "route" && this.data.delivered.length === 0 && !this.data.carrying) {
      return { x: LOC.courier.x, z: LOC.courier.z };
    }
    return missionMarker(this.data.mission, this.data);
  }

  private interact(): void {
    if (this.data.riding !== "none") {
      this.data.riding = "none";
      this.hud.toast("Back on foot.");
      return;
    }
    if (this.dist(this.world.scooter.position.x, this.world.scooter.position.z) < 2.4) {
      this.data.riding = "scooter";
      this.hud.toast("Scooter! WASD to ride, E to hop off.");
      return;
    }
    if (this.dist(this.world.car.position.x, this.world.car.position.z) < 3) {
      this.data.riding = "car";
      this.hud.toast("City car! Faster on the highway.");
      return;
    }
    for (const station of STATIONS) {
      if (this.dist(station.x + 5, station.z) < 2.6 || this.dist(station.x, station.z) < 5) {
        this.hud.showTravel(station.id);
        return;
      }
    }
    if (this.dist(LOC.lila.x, LOC.lila.z) < 2.6) {
      this.queueDialogue([{ speaker: "Lila", text: this.lilaLine() }]);
      return;
    }
    if (this.dist(LOC.mallDoor.x, LOC.mallDoor.z) < 3.2) {
      if (this.data.mission !== "outfit" && !this.data.wearingOutfit) {
        this.hud.toast("The concert outfit mission comes first.");
        return;
      }
      this.shopCart = [];
      this.hud.showShop(this.shopCart, this.data.money);
      return;
    }
    if (this.dist(LOC.cam.x, LOC.cam.z) < 2.6) {
      this.queueDialogue([
        { speaker: "Cam", text: "Clue card: Open on the needle that touches the clouds. Then the square of screens. Close on the lake from the west pier." },
      ]);
      return;
    }
    if (this.tryClue()) return;
    if (this.dist(LOC.courier.x, LOC.courier.z) < 2.6) {
      this.startRoute();
      return;
    }
    if (this.tryDeliverStop()) return;
    if (this.dist(LOC.arenaDoor.x, LOC.arenaDoor.z) < 3.4) {
      this.arenaDoor();
      return;
    }
    if (this.dist(LOC.grove.x, LOC.grove.z) < 4) {
      if (this.data.mission !== "pattern") {
        this.hud.toast("Lantern Grove opens after the backstage puzzle.");
        return;
      }
      this.patternRound = 0;
      void this.playPattern();
    }
  }

  private lilaLine(): string {
    if (this.data.mission === "outfit") return "Sparkle Galleria is east of Spark Square. $72 budget, one top, bottoms, shoes, and some Starlight sparkle.";
    if (this.data.mission === "finale") return "You did the hard parts. Lakeside Arena is waiting.";
    return "Check the mission card if you get turned around. Lake Line stations make the long trips easy.";
  }

  private tryClue(): boolean {
    const clues: { id: string; x: number; z: number; text: string }[] = [
      { id: "square", x: LOC.clueSquare.x, z: LOC.clueSquare.z, text: "Poster: The Starlings have 4 members." },
      { id: "mall", x: LOC.clueMall.x, z: LOC.clueMall.z, text: "Poster: Encore song is number 3." },
      { id: "needle", x: LOC.clueNeedle.x, z: LOC.clueNeedle.z, text: "Plaque: Harbour lights tonight: 2." },
    ];
    for (const clue of clues) {
      if (this.dist(clue.x, clue.z) < 2.8) {
        if (this.data.mission !== "backstage" && !this.data.clues.includes(clue.id)) {
          this.hud.toast("A poster, but the backstage mission is not open yet.");
          return true;
        }
        if (!this.data.clues.includes(clue.id)) {
          this.data.clues.push(clue.id);
          this.data.followers += 3;
          this.hud.setStats(this.data);
          this.persist();
          sfxSpark();
        }
        this.queueDialogue([{ speaker: "Clue", text: clue.text }]);
        return true;
      }
    }
    return false;
  }

  private startRoute(): void {
    if (this.data.mission !== "route") {
      this.hud.toast("The courier job unlocks after the viral video.");
      return;
    }
    this.data.carrying = "bags";
    this.persist();
    this.queueDialogue([
      { speaker: "Courier", text: "Three VIP bags. Deliver by showtime: Ridge Hill cafe 4:00, Whitby pier 4:30, Lakeside Arena 5:00." },
      { speaker: "Courier", text: "Wrong order and the host sends you back. Lake Line is faster than walking the 401." },
    ]);
  }

  private tryDeliverStop(): boolean {
    const stops = [
      { id: "ridge", x: LOC.ridgeDrop.x, z: LOC.ridgeDrop.z },
      { id: "whitby", x: LOC.whitbyDrop.x, z: LOC.whitbyDrop.z },
      { id: "arena", x: LOC.arenaDrop.x, z: LOC.arenaDrop.z },
    ];
    for (const stop of stops) {
      if (this.dist(stop.x, stop.z) < 3.2) {
        if (this.data.mission !== "route") {
          this.hud.toast("No delivery for this stop right now.");
          return true;
        }
        if (!this.data.carrying) {
          this.hud.toast("Pick up the bags from the courier at Sparkle Galleria first.");
          return true;
        }
        const result = tryDeliver(this.data.delivered, stop.id);
        if (!result.ok) {
          sfxBad();
          this.hud.toast(result.reason);
          return true;
        }
        this.data.delivered = result.delivered;
        sfxOk();
        if (!nextDelivery(this.data.delivered)) {
          this.data.carrying = null;
          this.complete("route", 30, 30, "backstage");
          this.queueDialogue([
            { speaker: "Courier", text: "All three shows got their bags. Next: find the backstage beat clues." },
          ]);
        } else {
          this.hud.toast("Delivered. Next showtime is on the mission card.");
          this.persist();
        }
        return true;
      }
    }
    return false;
  }

  private arenaDoor(): void {
    if (this.data.mission === "backstage") {
      this.hud.showBackstage(this.data.clues.length);
      return;
    }
    if (this.data.mission === "finale") {
      if (!this.data.wearingOutfit) {
        this.hud.toast("Wear the concert outfit first.");
        return;
      }
      if (this.data.followers < FINALE_FOLLOWERS) {
        this.hud.toast("You need 100 followers to headline the sidewalk cam.");
        return;
      }
      this.complete("finale", 0, 50, "finale");
      this.hud.showFinale();
      return;
    }
    this.hud.toast("The arena doors open for deliveries, backstage, and the finale.");
  }

  private film(): void {
    if (this.data.mission !== "viral") {
      this.hud.toast("Cam has not started the video mission yet.");
      return;
    }
    const spot = PHOTO_SPOTS.find((entry) => this.dist(entry.x, entry.z) <= entry.radius);
    if (!spot) {
      this.hud.toast("Stand inside a gold photo ring to film.");
      return;
    }
    const result = tryFilmShot(this.data.filmed, spot.id, this.facing(spot.lookX, spot.lookZ));
    if (!result.ok) {
      sfxBad();
      this.hud.toast(result.reason);
      return;
    }
    this.data.filmed = result.filmed;
    sfxSpark();
    this.hud.toast(`Filmed ${spot.title}!`);
    if (this.data.filmed.length === 3) {
      this.complete("viral", 15, 40, "route");
      this.queueDialogue([
        { speaker: "Cam", text: "That cut is going to travel. The courier at the mall has a city route puzzle next." },
      ]);
    } else {
      this.persist();
    }
  }

  private promptText(): string | null {
    if (this.data.riding !== "none") return "E  Hop off";
    if (this.dist(this.world.scooter.position.x, this.world.scooter.position.z) < 2.4) return "E  Ride scooter";
    if (this.dist(this.world.car.position.x, this.world.car.position.z) < 3) return "E  Drive car";
    for (const station of STATIONS) {
      if (this.dist(station.x, station.z) < 5) return "E  Lake Line travel";
    }
    if (this.dist(LOC.lila.x, LOC.lila.z) < 2.6) return "E  Talk to Lila";
    if (this.dist(LOC.mallDoor.x, LOC.mallDoor.z) < 3.2) return "E  Enter Sparkle Galleria";
    if (this.dist(LOC.cam.x, LOC.cam.z) < 2.6) return "E  Talk to Cam";
    if (this.dist(LOC.courier.x, LOC.courier.z) < 2.6) return "E  Talk to courier";
    if (this.dist(LOC.arenaDoor.x, LOC.arenaDoor.z) < 3.4) return "E  Lakeside Arena";
    if (this.dist(LOC.grove.x, LOC.grove.z) < 4) return "E  Lantern Grove stage";
    if (this.dist(LOC.ridgeDrop.x, LOC.ridgeDrop.z) < 3.2) return "E  Ridge Hill cafe";
    if (this.dist(LOC.whitbyDrop.x, LOC.whitbyDrop.z) < 3.2) return "E  Whitby pier";
    const spot = PHOTO_SPOTS.find((entry) => this.dist(entry.x, entry.z) <= entry.radius);
    if (spot && this.data.mission === "viral") return `R  Film ${spot.title}`;
    return null;
  }

  private updatePlay(dt: number, time: number): void {
    if (this.input.consume("Escape")) {
      if (this.hud.isModalOpen() && !this.paused) this.hud.hideModal();
      else this.setPaused(!this.paused);
    }

    const blocked = this.paused || this.hud.isModalOpen();
    this.hud.setLockHint(this.mode === "play" && !this.input.pointerLocked && !blocked);

    if (!blocked) {
      this.yaw -= this.input.mouseDX * 0.0022;
      this.pitch = Math.max(0.08, Math.min(0.7, this.pitch + this.input.mouseDY * 0.002));
      if (this.input.consume("KeyE")) this.interact();
      if (this.input.consume("KeyR")) this.film();

      const riding = this.data.riding;
      const speed = riding === "car" ? 22 : riding === "scooter" ? 14 : this.input.down("ShiftLeft") || this.input.down("ShiftRight") ? 10 : 6.2;
      let mx = 0;
      let mz = 0;
      if (this.input.down("KeyW") || this.input.down("ArrowUp")) mz += 1;
      if (this.input.down("KeyS") || this.input.down("ArrowDown")) mz -= 1;
      if (this.input.down("KeyA") || this.input.down("ArrowLeft")) mx -= 1;
      if (this.input.down("KeyD") || this.input.down("ArrowRight")) mx += 1;
      const moving = mx !== 0 || mz !== 0;
      if (moving) {
        const len = Math.hypot(mx, mz);
        mx /= len;
        mz /= len;
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const dx = (mx * cos + mz * sin) * speed * dt;
        const dz = (-mx * sin + mz * cos) * speed * dt;
        const next = resolveCollision(
          this.player.group.position.x + dx,
          this.player.group.position.z + dz,
          riding === "car" ? 1.1 : 0.45,
          this.world.colliders,
        );
        this.player.group.position.x = next.x;
        this.player.group.position.z = next.z;
        this.player.group.rotation.y = Math.atan2(dx, dz);
      }

      for (const spark of SPARKS) {
        if (!this.data.sparks.includes(spark.id) && this.dist(spark.x, spark.z) < 1.4) {
          this.data.sparks.push(spark.id);
          this.data.followers += 3;
          this.hud.setStats(this.data);
          this.hud.toast("+3 followers from a spark note");
          sfxSpark();
          this.refreshSparks();
        }
      }

      if (riding === "scooter") {
        this.world.scooter.position.copy(this.player.group.position);
        this.world.scooter.rotation.y = this.player.group.rotation.y;
        this.player.group.visible = true;
      } else if (riding === "car") {
        this.world.car.position.copy(this.player.group.position);
        this.world.car.rotation.y = this.player.group.rotation.y;
      } else {
        this.world.scooter.position.y = 0;
        this.world.car.position.y = 0;
      }

      this.saveTimer += dt;
      if (this.saveTimer > 6) {
        this.saveTimer = 0;
        this.persist();
      }
    }

    animateWalk(this.player, time, !blocked && (this.input.down("KeyW") || this.input.down("KeyS") || this.input.down("KeyA") || this.input.down("KeyD")));
    this.player.group.visible = this.data.riding !== "car";

    const marker = this.currentMarker();
    this.world.marker.position.x = marker.x;
    this.world.marker.position.z = marker.z;

    const camDist = this.data.riding === "car" ? 9 : 6.4;
    const camHeight = 2.2 + this.pitch * 3;
    const cx = this.player.group.position.x - Math.sin(this.yaw) * camDist;
    const cz = this.player.group.position.z - Math.cos(this.yaw) * camDist;
    this.camera.position.set(cx, camHeight, cz);
    this.camera.lookAt(this.player.group.position.x, 2.4, this.player.group.position.z);

    this.hud.setPrompt(blocked ? null : this.promptText());
    this.hud.setStats(this.data);
    this.hud.drawMinimap(
      { x: this.player.group.position.x, z: this.player.group.position.z, yaw: this.yaw },
      marker,
    );
  }

  private loop = (): void => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const time = this.clock.elapsedTime;
    this.world.update(time);
    if (this.mode === "play") this.updatePlay(dt, time);
    else {
      this.camera.position.set(18, 10, 28);
      this.camera.lookAt(0, 8, -10);
    }
    this.renderer.render(this.world.scene, this.camera);
    this.input.endFrame();
  };

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}
