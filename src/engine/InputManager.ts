export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseButtons = new Set<number>();
  private mouseJustPressed = new Set<number>();

  // Virtual touch state (for landscape mobile play)
  public touchMode = false;
  public touchActive = false; // true when playing in touch mode (bypasses pointer lock gate)
  public virtualMoveX = 0; // -1..1 (right)
  public virtualMoveY = 0; // -1..1 (forward)
  public virtualSprint = false;
  private virtualButtons = new Set<string>();
  private virtualJustPressed = new Set<string>();

  public mouseDeltaX = 0;
  public mouseDeltaY = 0;
  public wheelDelta = 0;
  public isPointerLocked = false;
  public sensitivity = 0.0021;

  private canvas: HTMLCanvasElement;
  public onPointerLockChange?: (locked: boolean) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    // Detect touch-capable devices automatically
    const isCoarse =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches);
    this.touchMode = Boolean(isCoarse);

    window.addEventListener('keydown', (e) => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        if (this.isPointerLocked || e.code === 'Tab') {
          e.preventDefault();
        }
      }
      if (!this.keys.has(e.code)) {
        this.justPressed.add(e.code);
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('mousedown', (e) => {
      if (!this.isPointerLocked) return;
      if (!this.mouseButtons.has(e.button)) {
        this.mouseJustPressed.add(e.button);
      }
      this.mouseButtons.add(e.button);
    });

    window.addEventListener('mouseup', (e) => {
      this.mouseButtons.delete(e.button);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked) return;
      const dx = Math.max(-180, Math.min(180, e.movementX));
      const dy = Math.max(-180, Math.min(180, e.movementY));
      this.mouseDeltaX += dx;
      this.mouseDeltaY += dy;
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.isPointerLocked) return;
        this.wheelDelta += Math.sign(e.deltaY);
      },
      { passive: true }
    );

    window.addEventListener('contextmenu', (e) => {
      if (this.isPointerLocked || this.touchActive) e.preventDefault();
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseButtons.clear();
      this.virtualButtons.clear();
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
      if (!this.isPointerLocked) {
        this.keys.clear();
        this.mouseButtons.clear();
      }
      this.onPointerLockChange?.(this.isPointerLocked);
    });
  }

  public isGameplayActive(): boolean {
    return this.isPointerLocked || this.touchActive;
  }

  public requestLock(): void {
    if (this.touchMode) {
      this.touchActive = true;
      return;
    }
    try {
      this.canvas.requestPointerLock();
    } catch {
      // Fallback if browser denies pointer lock
    }
  }

  public exitLock(): void {
    this.touchActive = false;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  public setVirtualButton(name: string, down: boolean): void {
    if (down) {
      if (!this.virtualButtons.has(name)) {
        this.virtualJustPressed.add(name);
      }
      this.virtualButtons.add(name);
    } else {
      this.virtualButtons.delete(name);
    }
  }

  public pulseVirtualButton(name: string): void {
    this.virtualJustPressed.add(name);
  }

  public addTouchLook(dx: number, dy: number): void {
    this.mouseDeltaX += dx * 2.15;
    this.mouseDeltaY += dy * 2.15;
  }

  public getMoveAxes(): { forward: number; right: number } {
    const kbFwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const kbRight = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const forward = Math.max(-1, Math.min(1, kbFwd + this.virtualMoveY));
    const right = Math.max(-1, Math.min(1, kbRight + this.virtualMoveX));
    return { forward, right };
  }

  public isDown(code: string): boolean {
    return this.keys.has(code) || this.virtualButtons.has(code);
  }

  public wasPressed(code: string): boolean {
    return this.justPressed.has(code) || this.virtualJustPressed.has(code);
  }

  public isMouseDown(button: number): boolean {
    if (button === 0 && this.virtualButtons.has('Fire')) return true;
    if (button === 2 && this.virtualButtons.has('Ads')) return true;
    return this.mouseButtons.has(button);
  }

  public wasMousePressed(button: number): boolean {
    if (button === 0 && this.virtualJustPressed.has('Fire')) return true;
    if (button === 2 && this.virtualJustPressed.has('Ads')) return true;
    return this.mouseJustPressed.has(button);
  }

  public consumeLook(): { dx: number; dy: number } {
    const res = {
      dx: this.mouseDeltaX * this.sensitivity,
      dy: this.mouseDeltaY * this.sensitivity,
    };
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    return res;
  }

  public consumeWheel(): number {
    const w = this.wheelDelta;
    this.wheelDelta = 0;
    return w;
  }

  public endFrame(): void {
    this.justPressed.clear();
    this.mouseJustPressed.clear();
    this.virtualJustPressed.clear();
  }
}
