export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseButtons = new Set<number>();
  private mouseJustPressed = new Set<number>();

  // Virtual touch state (for landscape mobile play)
  public touchMode = false;
  public touchActive = false;
  public desktopGameplayActive = false;
  private pointerLockFailed = false;
  private lastFallbackMouse: { x: number; y: number } | null = null;

  public virtualMoveX = 0; // -1..1 (right)
  public virtualMoveY = 0; // -1..1 (forward)
  public virtualLookX = 0; // -1..1 (right stick yaw rate)
  public virtualLookY = 0; // -1..1 (right stick pitch rate)
  public virtualSprint = false;
  public virtualCrouchToggled = false;
  public autoFireArmed = false; // true when player dragged FIRE into the right aim stick
  public autoFireTrigger = false; // true when autoFireArmed AND reticle is over a valid target
  private virtualButtons = new Set<string>();
  private virtualJustPressed = new Set<string>();

  public mouseDeltaX = 0;
  public mouseDeltaY = 0;
  public wheelDelta = 0;
  public isPointerLocked = false;
  public sensitivity = 0.0021;

  private canvas: HTMLCanvasElement;
  public onPointerLockChange?: (locked: boolean) => void;
  public onCanvasClickRequestLock?: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    // Only auto-enable touch controls on genuine phones/tablets (NOT Windows touchscreen PCs with a mouse!)
    const isPhoneOrTablet =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse) and (hover: none)').matches);
    this.touchMode = isPhoneOrTablet;

    canvas.addEventListener('mousedown', (e) => {
      if (!this.touchMode && !this.isPointerLocked && this.desktopGameplayActive) {
        this.onCanvasClickRequestLock?.();
        // If pointer lock is unavailable in an embedded tab, still register firing immediately
        if (this.pointerLockFailed) {
          if (!this.mouseButtons.has(e.button)) this.mouseJustPressed.add(e.button);
          this.mouseButtons.add(e.button);
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        if (this.isGameplayActive() || e.code === 'Tab') {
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
      if (!this.isPointerLocked && !(this.desktopGameplayActive && this.pointerLockFailed)) return;
      if ((e.target as HTMLElement)?.closest?.('button, input, .overlay-screen, .recipe-modal')) return;
      if (!this.mouseButtons.has(e.button)) {
        this.mouseJustPressed.add(e.button);
      }
      this.mouseButtons.add(e.button);
    });

    window.addEventListener('mouseup', (e) => {
      this.mouseButtons.delete(e.button);
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isPointerLocked) {
        const dx = Math.max(-180, Math.min(180, e.movementX));
        const dy = Math.max(-180, Math.min(180, e.movementY));
        this.mouseDeltaX += dx;
        this.mouseDeltaY += dy;
      } else if (this.desktopGameplayActive && !this.touchMode && this.pointerLockFailed) {
        if (this.lastFallbackMouse) {
          const dx = Math.max(-120, Math.min(120, e.clientX - this.lastFallbackMouse.x));
          const dy = Math.max(-120, Math.min(120, e.clientY - this.lastFallbackMouse.y));
          this.mouseDeltaX += dx * 1.4;
          this.mouseDeltaY += dy * 1.4;
        }
        this.lastFallbackMouse = { x: e.clientX, y: e.clientY };
      }
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.isGameplayActive()) return;
        this.wheelDelta += Math.sign(e.deltaY);
      },
      { passive: true }
    );

    window.addEventListener('contextmenu', (e) => {
      if (this.isGameplayActive()) e.preventDefault();
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseButtons.clear();
      this.virtualButtons.clear();
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
      this.virtualLookX = 0;
      this.virtualLookY = 0;
      this.autoFireArmed = false;
      this.autoFireTrigger = false;
      this.lastFallbackMouse = null;
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
      if (this.isPointerLocked) {
        this.pointerLockFailed = false;
      } else {
        this.keys.clear();
        this.mouseButtons.clear();
      }
      this.onPointerLockChange?.(this.isPointerLocked);
    });

    document.addEventListener('pointerlockerror', () => {
      this.pointerLockFailed = true;
    });
  }

  public isGameplayActive(): boolean {
    return this.isPointerLocked || this.touchActive || (this.desktopGameplayActive && this.pointerLockFailed);
  }

  public requestLock(): void {
    if (this.touchMode) {
      this.touchActive = true;
      this.desktopGameplayActive = false;
      return;
    }
    this.desktopGameplayActive = true;
    this.lastFallbackMouse = null;
    try {
      const maybePromise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          this.pointerLockFailed = true;
        });
      }
    } catch {
      this.pointerLockFailed = true;
    }
  }

  public exitLock(): void {
    this.touchActive = false;
    this.desktopGameplayActive = false;
    this.lastFallbackMouse = null;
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
    // Calm, controlled 1:1 touch tracking with gentle sub-linear cap on fast swipes (zero wild acceleration spikes!)
    const shape = (v: number): number => {
      const a = Math.abs(v);
      if (a <= 14) return v;
      // Softly compress fast flicks instead of accelerating out of control
      return Math.sign(v) * (14 + Math.pow(a - 14, 0.78));
    };
    this.mouseDeltaX += shape(dx) * 2.15;
    this.mouseDeltaY += shape(dy) * 1.55;
  }

  public getMoveAxes(): { forward: number; right: number } {
    const kbFwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const kbRight = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    let forward = kbFwd + this.virtualMoveY;
    let right = kbRight + this.virtualMoveX;
    const len = Math.hypot(forward, right);
    if (len > 1) {
      forward /= len;
      right /= len;
    }
    return { forward, right };
  }

  public isDown(code: string): boolean {
    return this.keys.has(code) || this.virtualButtons.has(code);
  }

  public wasPressed(code: string): boolean {
    return this.justPressed.has(code) || this.virtualJustPressed.has(code);
  }

  public isMouseDown(button: number): boolean {
    if (button === 0 && (this.virtualButtons.has('Fire') || this.autoFireTrigger)) return true;
    if (button === 2 && this.virtualButtons.has('Ads')) return true;
    return this.mouseButtons.has(button);
  }

  public wasMousePressed(button: number): boolean {
    if (button === 0 && (this.virtualJustPressed.has('Fire') || this.autoFireTrigger)) return true;
    if (button === 2 && this.virtualButtons.has('Ads') && this.virtualJustPressed.has('Ads')) return true;
    if (button === 2 && this.virtualJustPressed.has('Ads')) return true;
    return this.mouseJustPressed.has(button);
  }

  public consumeLook(): { dx: number; dy: number } {
    // Also support Arrow keys for camera look as backup
    const arrowYaw = ((this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0)) * 16;
    const arrowPitch = ((this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0)) * 12;
    const res = {
      dx: (this.mouseDeltaX + arrowYaw) * this.sensitivity,
      dy: (this.mouseDeltaY + arrowPitch) * this.sensitivity,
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

  public consumePhysicsEdges(): void {
    const physicsKeys = ['Space', 'ControlLeft', 'KeyC', 'MobileSlide'];
    for (const k of physicsKeys) {
      this.justPressed.delete(k);
      this.virtualJustPressed.delete(k);
    }
  }

  public endFrame(preservePhysicsEdges = false): void {
    this.mouseJustPressed.clear();
    if (!preservePhysicsEdges) {
      this.justPressed.clear();
      this.virtualJustPressed.clear();
      return;
    }
    const keepKeys = new Set(['Space', 'ControlLeft', 'KeyC', 'MobileSlide']);
    for (const k of Array.from(this.justPressed)) {
      if (!keepKeys.has(k)) this.justPressed.delete(k);
    }
    for (const k of Array.from(this.virtualJustPressed)) {
      if (!keepKeys.has(k)) this.virtualJustPressed.delete(k);
    }
  }
}
