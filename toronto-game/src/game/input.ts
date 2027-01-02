export class Input {
  readonly keys = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  pointerLocked = false;
  private justPressed = new Set<string>();
  private lockAllowed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    document.addEventListener("pointerlockchange", this.onLock);
    window.addEventListener("mousemove", this.onMouse);
    canvas.addEventListener("click", this.onClick);
  }

  consume(code: string): boolean {
    if (!this.justPressed.has(code)) return false;
    this.justPressed.delete(code);
    return true;
  }

  down(code: string): boolean {
    return this.keys.has(code);
  }

  /** Menus need a free cursor, so capture is released and refused while they are open. */
  setLockAllowed(allowed: boolean): void {
    this.lockAllowed = allowed;
    if (!allowed) this.releaseLock();
  }

  private releaseLock(): void {
    this.mouseDX = 0;
    this.mouseDY = 0;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  endFrame(): void {
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.justPressed.clear();
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    document.removeEventListener("pointerlockchange", this.onLock);
    window.removeEventListener("mousemove", this.onMouse);
    this.canvas.removeEventListener("click", this.onClick);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    this.keys.add(event.code);
    this.justPressed.add(event.code);
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
      event.preventDefault();
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private onLock = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    // A capture request can finish after a menu has already opened.
    if (this.pointerLocked && !this.lockAllowed) this.releaseLock();
  };

  private onMouse = (event: MouseEvent): void => {
    if (!this.pointerLocked || !this.lockAllowed) return;
    this.mouseDX += event.movementX;
    this.mouseDY += event.movementY;
  };

  private onClick = (): void => {
    if (this.lockAllowed && document.pointerLockElement !== this.canvas) {
      void this.canvas.requestPointerLock();
    }
  };
}
