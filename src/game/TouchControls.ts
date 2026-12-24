import { InputManager } from '../engine/InputManager';

/**
 * Landscape Mobile Touch Controls
 * - Left thumbstick (push past 78% radius = auto-sprint!)
 * - Right touch-drag area for crisp FPS aiming
 * - Ergonomic Destiny-style thumb cluster: FIRE, ADS toggle/hold, JUMP (hold to glide), SLIDE, RELOAD, INTERACT, GRENADE, SUPER, WEAPON CYCLE
 * - Pause & Recipe Book buttons + Portrait-rotate hint
 */
export class TouchControls {
  private root: HTMLDivElement;
  private joyBase: HTMLDivElement;
  private joyKnob: HTMLDivElement;
  private lookZone: HTMLDivElement;
  private interactBtn: HTMLButtonElement;
  private superBtn: HTMLButtonElement;
  private grenadeBtn: HTMLButtonElement;
  private rotateNotice: HTMLDivElement;

  private joyPointerId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private lookPointerId: number | null = null;
  private lastLook = { x: 0, y: 0 };
  private adsToggled = false;

  private input: InputManager;
  public onPausePress?: () => void;
  public onBookPress?: () => void;
  public onWeaponCycle?: () => void;

  constructor(container: HTMLElement, input: InputManager) {
    this.input = input;

    this.root = document.createElement('div');
    this.root.id = 'touch-controls';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 25;
      display: none;
      touch-action: none;
    `;

    // Left movement zone — tightly scoped around the bottom-left joystick so stray taps never trigger sprint
    const leftZone = document.createElement('div');
    leftZone.style.cssText = `
      position: absolute;
      left: 8px;
      bottom: 8px;
      width: 180px;
      height: 180px;
      pointer-events: auto;
      touch-action: none;
    `;
    this.root.appendChild(leftZone);

    this.joyBase = document.createElement('div');
    this.joyBase.style.cssText = `
      position: absolute;
      left: 34px;
      bottom: 34px;
      width: 124px;
      height: 124px;
      border-radius: 50%;
      background: rgba(11, 10, 24, 0.45);
      border: 3px solid rgba(44, 244, 230, 0.7);
      box-shadow: 4px 4px 0 rgba(10, 9, 20, 0.85);
      pointer-events: none;
    `;
    this.joyKnob = document.createElement('div');
    this.joyKnob.style.cssText = `
      position: absolute;
      left: 50%;
      top: 50%;
      width: 52px;
      height: 52px;
      margin-left: -26px;
      margin-top: -26px;
      border-radius: 50%;
      background: rgba(255, 174, 43, 0.88);
      border: 3px solid #0a0914;
      box-shadow: 0 0 12px rgba(255, 174, 43, 0.55);
    `;
    this.joyBase.appendChild(this.joyKnob);
    this.root.appendChild(this.joyBase);

    // Right look-drag zone
    this.lookZone = document.createElement('div');
    this.lookZone.style.cssText = `
      position: absolute;
      right: 0;
      top: 12%;
      width: 56%;
      height: 88%;
      pointer-events: auto;
      touch-action: none;
    `;
    this.root.appendChild(this.lookZone);

    // Joystick touch handling
    leftZone.addEventListener('pointerdown', (e) => {
      if (this.joyPointerId !== null) return;
      e.preventDefault();
      this.joyPointerId = e.pointerId;
      leftZone.setPointerCapture(e.pointerId);
      const rect = this.joyBase.getBoundingClientRect();
      this.joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this.updateJoystick(e.clientX, e.clientY);
    });

    leftZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.updateJoystick(e.clientX, e.clientY);
    });

    const endJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.input.virtualMoveX = 0;
      this.input.virtualMoveY = 0;
      this.input.virtualSprint = false;
      this.joyKnob.style.transform = 'translate(0px, 0px)';
    };
    leftZone.addEventListener('pointerup', endJoy);
    leftZone.addEventListener('pointercancel', endJoy);

    // Right look pad handling
    this.lookZone.addEventListener('pointerdown', (e) => {
      if (this.lookPointerId !== null) return;
      e.preventDefault();
      this.lookPointerId = e.pointerId;
      this.lastLook = { x: e.clientX, y: e.clientY };
    });

    this.lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this.lastLook.x;
      const dy = e.clientY - this.lastLook.y;
      this.lastLook = { x: e.clientX, y: e.clientY };
      this.input.addTouchLook(dx, dy);
    });

    const endLook = (e: PointerEvent) => {
      if (e.pointerId !== this.lookPointerId) return;
      this.lookPointerId = null;
    };
    this.lookZone.addEventListener('pointerup', endLook);
    this.lookZone.addEventListener('pointercancel', endLook);

    // Helper for Spider-Verse stylized touch buttons
    const makeBtn = (
      label: string,
      css: string,
      opts: { holdKey?: string; tapKey?: string; onTap?: () => void; bg?: string; color?: string }
    ): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.style.cssText = `
        position: absolute;
        pointer-events: auto;
        touch-action: none;
        font-family: 'Bangers', cursive;
        letter-spacing: 0.06em;
        border: 2.5px solid #0a0914;
        box-shadow: 3px 3px 0 #0a0914;
        background: ${opts.bg ?? 'rgba(15, 13, 30, 0.78)'};
        color: ${opts.color ?? '#fff6e5'};
        display: flex;
        align-items: center;
        justify-content: center;
        user-select: none;
        ${css}
      `;

      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        btn.style.transform = 'scale(0.92)';
        if (opts.holdKey) this.input.setVirtualButton(opts.holdKey, true);
        if (opts.tapKey) this.input.pulseVirtualButton(opts.tapKey);
        opts.onTap?.();
      });

      const release = (e: PointerEvent) => {
        e.stopPropagation();
        btn.style.transform = 'scale(1)';
        if (opts.holdKey) this.input.setVirtualButton(opts.holdKey, false);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      this.root.appendChild(btn);
      return btn;
    };

    // Main Fire button (big pink-amber comic circle)
    makeBtn('FIRE', 'right: 26px; bottom: 82px; width: 84px; height: 84px; border-radius: 50%; font-size: 1.35rem;', {
      holdKey: 'Fire',
      bg: 'rgba(255, 93, 162, 0.88)',
      color: '#0a0914',
    });

    // Jump / Hold to Glide
    makeBtn('JUMP', 'right: 122px; bottom: 132px; width: 64px; height: 64px; border-radius: 50%; font-size: 1.05rem;', {
      holdKey: 'Space',
      bg: 'rgba(44, 244, 230, 0.82)',
      color: '#0a0914',
    });

    // Slide / Crouch
    makeBtn('SLIDE', 'right: 124px; bottom: 54px; width: 62px; height: 54px; border-radius: 12px; font-size: 0.95rem;', {
      holdKey: 'KeyC',
    });

    // ADS toggle
    const adsBtn = makeBtn(
      'AIM',
      'right: 28px; bottom: 178px; width: 62px; height: 52px; border-radius: 12px; font-size: 0.95rem;',
      {
        onTap: () => {
          this.adsToggled = !this.adsToggled;
          this.input.setVirtualButton('Ads', this.adsToggled);
          adsBtn.style.background = this.adsToggled ? 'rgba(255, 174, 43, 0.92)' : 'rgba(15, 13, 30, 0.78)';
          adsBtn.style.color = this.adsToggled ? '#0a0914' : '#fff6e5';
        },
      }
    );

    // Reload & Swap neatly stacked on far right edge so they never obscure center-right weapon silhouettes
    makeBtn('RELOAD', 'right: 118px; bottom: 18px; width: 64px; height: 40px; border-radius: 10px; font-size: 0.85rem;', {
      tapKey: 'KeyR',
    });

    makeBtn('SWAP', 'right: 190px; bottom: 18px; width: 64px; height: 40px; border-radius: 10px; font-size: 0.88rem;', {
      onTap: () => this.onWeaponCycle?.(),
      bg: 'rgba(123, 77, 255, 0.84)',
    });

    // Grenade (Q)
    this.grenadeBtn = makeBtn(
      'DOUGH',
      'right: 26px; bottom: 20px; width: 82px; height: 46px; border-radius: 10px; font-size: 0.92rem;',
      {
        tapKey: 'KeyQ',
        bg: 'rgba(255, 174, 43, 0.85)',
        color: '#0a0914',
      }
    );

    // Oven Super (F)
    this.superBtn = makeBtn(
      '450°F',
      'left: 174px; bottom: 38px; width: 72px; height: 56px; border-radius: 14px; font-size: 1.05rem;',
      {
        tapKey: 'KeyF',
        bg: 'rgba(255, 46, 85, 0.85)',
        color: '#fff6e5',
      }
    );

    // Interact (E) — prominent center-bottom when available
    this.interactBtn = makeBtn(
      'USE / BAKE',
      'left: 50%; bottom: 112px; transform: translateX(-50%); width: 132px; height: 48px; border-radius: 12px; font-size: 1.05rem; display: none;',
      {
        tapKey: 'KeyE',
        bg: 'rgba(44, 244, 230, 0.94)',
        color: '#0a0914',
      }
    );

    // Top-right quick utility buttons (neatly below Recipe Book badge — zero overlap!)
    makeBtn('MENU', 'right: 16px; top: 62px; width: 66px; height: 34px; border-radius: 8px; font-size: 0.9rem;', {
      onTap: () => this.onPausePress?.(),
    });
    makeBtn('BOOK', 'right: 90px; top: 62px; width: 66px; height: 34px; border-radius: 8px; font-size: 0.9rem;', {
      onTap: () => this.onBookPress?.(),
      bg: 'rgba(255, 174, 43, 0.88)',
      color: '#0a0914',
    });

    // Portrait orientation gentle suggestion banner
    this.rotateNotice = document.createElement('div');
    this.rotateNotice.style.cssText = `
      position: fixed;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      padding: 6px 14px;
      background: rgba(255, 174, 43, 0.95);
      color: #0a0914;
      border: 2.5px solid #0a0914;
      font-weight: 700;
      font-size: 0.78rem;
      z-index: 60;
      display: none;
      pointer-events: none;
      white-space: nowrap;
    `;
    this.rotateNotice.textContent = '↻ Rotate phone to LANDSCAPE for best FPS controls';
    this.root.appendChild(this.rotateNotice);

    container.appendChild(this.root);

    window.addEventListener('resize', () => this.checkOrientation());
    this.checkOrientation();
  }

  private updateJoystick(clientX: number, clientY: number): void {
    const maxR = 48;
    const dx = clientX - this.joyOrigin.x;
    const dy = clientY - this.joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    this.joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;

    const normX = kx / maxR;
    const normY = -ky / maxR; // up is forward (+1)
    this.input.virtualMoveX = Math.abs(normX) < 0.12 ? 0 : normX;
    this.input.virtualMoveY = Math.abs(normY) < 0.12 ? 0 : normY;
    this.input.virtualSprint = normY > 0.76;
  }

  private checkOrientation(): void {
    if (!this.input.touchMode) {
      this.rotateNotice.style.display = 'none';
      return;
    }
    const isPortrait = window.innerHeight > window.innerWidth;
    this.rotateNotice.style.display = isPortrait ? 'block' : 'none';
  }

  public setVisible(visible: boolean): void {
    this.root.style.display = visible && this.input.touchMode ? 'block' : 'none';
    if (!visible) {
      this.adsToggled = false;
      this.input.setVirtualButton('Ads', false);
      this.input.setVirtualButton('Fire', false);
      this.input.setVirtualButton('Space', false);
      this.input.setVirtualButton('KeyC', false);
      this.input.virtualMoveX = 0;
      this.input.virtualMoveY = 0;
    }
    this.checkOrientation();
  }

  public updateState(opts: {
    showInteract: boolean;
    interactLabel?: string;
    superReady: boolean;
    grenadeReady: boolean;
  }): void {
    if (!this.input.touchMode) return;
    this.interactBtn.style.display = opts.showInteract ? 'flex' : 'none';
    if (opts.interactLabel) {
      this.interactBtn.textContent = opts.interactLabel.slice(0, 14).toUpperCase();
    }
    this.superBtn.style.opacity = opts.superReady ? '1' : '0.45';
    this.superBtn.style.boxShadow = opts.superReady
      ? '3px 3px 0 #0a0914, 0 0 14px rgba(255, 174, 43, 0.9)'
      : '3px 3px 0 #0a0914';
    this.grenadeBtn.style.opacity = opts.grenadeReady ? '1' : '0.45';
  }
}
