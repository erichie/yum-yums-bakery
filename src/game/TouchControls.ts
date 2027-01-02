import { InputManager } from '../engine/InputManager';

/**
 * True Twin-Stick Mobile FPS Controls (Landscape Phone Optimized)
 * - LEFT STICK: Floating-origin smooth movement stick (no off-center lurching; outer rim = sprint!)
 * - RIGHT STICK: Smooth rate-based twin-stick FPS aim joystick
 * - RADIAL ACTION RING AROUND RIGHT STICK (AUTO-HIDES IMMEDIATELY WHILE AIMING!):
 *     • TOP (12 o'clock): FIRE — press & hold to immediately fire AND aim 1:1 with the same thumb
 *       (no drag-down required; sibling buttons auto-hide while holding FIRE).
 *     • TOP-LEFT (10:30): RELOAD
 *     • LEFT (9 o'clock): SLIDE
 *     • BOTTOM (6 o'clock): JUMP (tap/hold for Destiny double-jump & glide)
 *     • RIGHT (3 o'clock): CROUCH (toggle)
 * - Compact out-of-the-way utility pills (SWAP, DOUGH, 450°F, ADS, USE, BOOK, MENU)
 */
export class TouchControls {
  private root: HTMLDivElement;

  // Left movement stick
  private leftZone: HTMLDivElement;
  private leftBase: HTMLDivElement;
  private leftKnob: HTMLDivElement;
  private leftPointerId: number | null = null;
  private leftOrigin = { x: 0, y: 0 };
  private readonly leftRest = { left: 26, bottom: 26 };

  // Right aim stick + radial action cluster
  private rightCluster: HTMLDivElement;
  private rightBase: HTMLDivElement;
  private rightKnob: HTMLDivElement;
  private rightAutoBadge: HTMLDivElement;
  private radialRing: HTMLDivElement;
  private fireBtn: HTMLButtonElement;
  private crouchBtn: HTMLButtonElement;

  private rightPointerId: number | null = null;
  private rightOrigin = { x: 0, y: 0 };
  private rightLast = { x: 0, y: 0 };
  private firePointerId: number | null = null;
  private fireOrigin = { x: 0, y: 0 };
  private fireLast = { x: 0, y: 0 };
  private isAimingStickActive = false;

  // Compact utility buttons
  private interactBtn: HTMLButtonElement;
  private superBtn: HTMLButtonElement;
  private grenadeBtn: HTMLButtonElement;
  private adsBtn: HTMLButtonElement;
  private rotateNotice: HTMLDivElement;
  private adsToggled = false;

  private input: InputManager;
  public onPausePress?: () => void;
  public onBookPress?: () => void;
  public onInventoryPress?: () => void;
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
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
      -webkit-tap-highlight-color: transparent;
    `;
    this.root.addEventListener('selectstart', (e) => e.preventDefault());
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());

    // =========================================================================
    // 1. LEFT FLOATING-ORIGIN MOVEMENT STICK
    // =========================================================================
    this.leftZone = document.createElement('div');
    this.leftZone.style.cssText = `
      position: absolute;
      left: 0;
      bottom: 0;
      width: 40%;
      height: 66%;
      pointer-events: auto;
      touch-action: none;
    `;
    this.root.appendChild(this.leftZone);

    this.leftBase = document.createElement('div');
    this.leftBase.style.cssText = `
      position: absolute;
      left: ${this.leftRest.left}px;
      bottom: ${this.leftRest.bottom}px;
      width: 102px;
      height: 102px;
      border-radius: 50%;
      background: rgba(11, 10, 24, 0.42);
      border: 2.5px solid rgba(44, 244, 230, 0.72);
      box-shadow: 0 0 12px rgba(44, 244, 230, 0.16), 3px 3px 0 rgba(10, 9, 20, 0.78);
      pointer-events: none;
      transition: opacity 0.12s ease;
    `;
    this.leftKnob = document.createElement('div');
    this.leftKnob.style.cssText = `
      position: absolute;
      left: 50%;
      top: 50%;
      width: 42px;
      height: 42px;
      margin-left: -21px;
      margin-top: -21px;
      border-radius: 50%;
      background: rgba(255, 174, 43, 0.9);
      border: 2.5px solid #0a0914;
      box-shadow: 0 0 10px rgba(255, 174, 43, 0.45);
    `;
    this.leftBase.appendChild(this.leftKnob);
    this.root.appendChild(this.leftBase);

    this.leftZone.addEventListener('pointerdown', (e) => {
      if (this.leftPointerId !== null) return;
      e.preventDefault();
      this.leftPointerId = e.pointerId;
      try {
        this.leftZone.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or detached pointerId
      }

      // Anchor logical origin EXACTLY where the thumb lands (zero off-center lurch!)
      this.leftOrigin = { x: e.clientX, y: e.clientY };
      const visualX = Math.max(58, Math.min(window.innerWidth * 0.36, e.clientX));
      const visualY = Math.max(window.innerHeight * 0.38, Math.min(window.innerHeight - 58, e.clientY));
      this.leftBase.style.left = `${visualX - 51}px`;
      this.leftBase.style.bottom = `${window.innerHeight - visualY - 51}px`;
      this.updateLeftStick(e.clientX, e.clientY);
    });

    this.leftZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.leftPointerId) return;
      e.preventDefault();
      this.updateLeftStick(e.clientX, e.clientY);
    });

    const endLeft = (e: PointerEvent) => {
      if (e.pointerId !== this.leftPointerId) return;
      this.leftPointerId = null;
      this.input.virtualMoveX = 0;
      this.input.virtualMoveY = 0;
      this.input.virtualSprint = false;
      this.leftKnob.style.transform = 'translate(0px, 0px)';
      this.leftBase.style.left = `${this.leftRest.left}px`;
      this.leftBase.style.bottom = `${this.leftRest.bottom}px`;
      this.leftBase.style.borderColor = 'rgba(44, 244, 230, 0.72)';
      this.leftBase.style.boxShadow = '0 0 12px rgba(44, 244, 230, 0.16), 3px 3px 0 rgba(10, 9, 20, 0.78)';
    };
    this.leftZone.addEventListener('pointerup', endLeft);
    this.leftZone.addEventListener('pointercancel', endLeft);

    // =========================================================================
    // 2. RIGHT TWIN-STICK AIM JOYSTICK + AUTO-HIDING RADIAL ACTION RING
    // =========================================================================
    // Container centered on the right thumb arc (204x204 invisible circular aim zone enclosing stick + radial buttons)
    // Pressing ANYWHERE inside this entire big circle engages aiming cleanly without visual clutter!
    this.rightCluster = document.createElement('div');
    this.rightCluster.style.cssText = `
      position: absolute;
      right: 12px;
      bottom: 8px;
      width: 204px;
      height: 204px;
      border-radius: 50%;
      background: transparent;
      border: none;
      pointer-events: auto;
      touch-action: none;
    `;
    this.root.appendChild(this.rightCluster);

    // Right Aim Stick Base (centered inside rightCluster: center at 102, 102)
    this.rightBase = document.createElement('div');
    this.rightBase.style.cssText = `
      position: absolute;
      left: 53px;
      top: 53px;
      width: 98px;
      height: 98px;
      border-radius: 50%;
      background: rgba(11, 10, 24, 0.48);
      border: 2.5px solid rgba(44, 244, 230, 0.78);
      box-shadow: 0 0 14px rgba(44, 244, 230, 0.18), 3px 3px 0 rgba(10, 9, 20, 0.8);
      pointer-events: auto;
      touch-action: none;
      transition: border-color 0.12s ease, box-shadow 0.12s ease;
    `;
    this.rightKnob = document.createElement('div');
    this.rightKnob.style.cssText = `
      position: absolute;
      left: 50%;
      top: 50%;
      width: 40px;
      height: 40px;
      margin-left: -20px;
      margin-top: -20px;
      border-radius: 50%;
      background: rgba(44, 244, 230, 0.88);
      border: 2.5px solid #0a0914;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Bangers', cursive;
      font-size: 0.72rem;
      color: #0a0914;
      pointer-events: none;
    `;
    this.rightKnob.textContent = 'AIM';
    this.rightBase.appendChild(this.rightKnob);

    this.rightAutoBadge = document.createElement('div');
    this.rightAutoBadge.style.cssText = `
      position: absolute;
      top: -22px;
      left: 50%;
      transform: translateX(-50%);
      padding: 2px 7px;
      border-radius: 6px;
      background: #ff5da2;
      color: #0a0914;
      border: 2px solid #0a0914;
      font-family: 'Bangers', cursive;
      font-size: 0.72rem;
      letter-spacing: 0.06em;
      white-space: nowrap;
      display: none;
      pointer-events: none;
    `;
    this.rightAutoBadge.textContent = 'AUTO-FIRE LOCK';
    this.rightBase.appendChild(this.rightAutoBadge);
    this.rightCluster.appendChild(this.rightBase);

    // Radial Action Ring (ALL buttons around right stick — auto-hides while aiming!)
    this.radialRing = document.createElement('div');
    this.radialRing.style.cssText = `
      position: absolute;
      inset: 0;
      pointer-events: none;
      transition: opacity 0.12s ease, transform 0.12s ease;
    `;
    this.rightCluster.appendChild(this.radialRing);

    const makeRadialBtn = (
      label: string,
      left: number,
      top: number,
      size: number,
      opts: { bg?: string; color?: string; fontSize?: string; holdKey?: string; tapKey?: string; onTap?: () => void }
    ): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.style.cssText = `
        position: absolute;
        left: ${left}px;
        top: ${top}px;
        width: ${size}px;
        height: ${size}px;
        border-radius: 50%;
        pointer-events: auto;
        touch-action: none;
        font-family: 'Bangers', cursive;
        font-size: ${opts.fontSize ?? '0.8rem'};
        letter-spacing: 0.04em;
        border: 2px solid #0a0914;
        box-shadow: 2.5px 2.5px 0 #0a0914;
        background: ${opts.bg ?? 'rgba(15, 13, 30, 0.84)'};
        color: ${opts.color ?? '#fff6e5'};
        display: flex;
        align-items: center;
        justify-content: center;
        user-select: none;
        padding: 0;
      `;

      if (opts.holdKey || opts.tapKey || opts.onTap) {
        btn.addEventListener('pointerdown', (e) => {
          if (this.isAimingStickActive) return;
          e.stopPropagation();
          e.preventDefault();
          try {
            btn.setPointerCapture(e.pointerId);
          } catch {
            // Synthetic touch/pointer events may not support capture
          }
          btn.style.transform = 'scale(0.9)';
          if (opts.holdKey) this.input.setVirtualButton(opts.holdKey, true);
          if (opts.tapKey) this.input.pulseVirtualButton(opts.tapKey);
          opts.onTap?.();
        });
        const rel = (e: PointerEvent) => {
          e.stopPropagation();
          btn.style.transform = 'scale(1)';
          if (opts.holdKey) this.input.setVirtualButton(opts.holdKey, false);
        };
        btn.addEventListener('pointerup', rel);
        btn.addEventListener('pointercancel', rel);
        btn.addEventListener('lostpointercapture', rel);
      }

      this.radialRing.appendChild(btn);
      return btn;
    };

    // 12 o'clock (Directly ABOVE right stick): FIRE — drag down into stick to engage AUTO-FIRE!
    this.fireBtn = makeRadialBtn('FIRE', 77, 0, 50, {
      bg: 'rgba(255, 93, 162, 0.94)',
      color: '#0a0914',
      fontSize: '0.95rem',
    });

    // 10:30 (Top-Left just outside radial joystick area): RELOAD
    makeRadialBtn('RLD', 20, 18, 42, {
      tapKey: 'KeyR',
      bg: 'rgba(255, 174, 43, 0.9)',
      color: '#0a0914',
      fontSize: '0.78rem',
    });

    // 9 o'clock (Left of right stick): SLIDE
    makeRadialBtn('SLIDE', 2, 80, 44, {
      tapKey: 'MobileSlide',
      bg: 'rgba(123, 77, 255, 0.88)',
      color: '#fff6e5',
      fontSize: '0.74rem',
    });

    // 6 o'clock (Below right stick): JUMP (hold/double-tap to glide)
    makeRadialBtn('JUMP', 79, 156, 46, {
      holdKey: 'Space',
      bg: 'rgba(44, 244, 230, 0.9)',
      color: '#0a0914',
      fontSize: '0.82rem',
    });

    // 3 o'clock (Right of right stick): CROUCH toggle
    this.crouchBtn = makeRadialBtn('CRCH', 158, 80, 44, {
      bg: 'rgba(20, 18, 38, 0.88)',
      color: '#fff6e5',
      fontSize: '0.72rem',
      onTap: () => {
        this.input.virtualCrouchToggled = !this.input.virtualCrouchToggled;
        this.syncCrouchVisual();
      },
    });

    // --- FIRE Button Direct Shoot + Aim Handler: Press & Hold to Shoot AND Aim immediately (no drag-down required!) ---
    this.fireBtn.addEventListener('pointerdown', (e) => {
      if (this.firePointerId !== null) return;
      e.stopPropagation();
      e.preventDefault();
      this.firePointerId = e.pointerId;
      this.fireOrigin = { x: e.clientX, y: e.clientY };
      this.fireLast = { x: e.clientX, y: e.clientY };
      try {
        this.fireBtn.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or detached pointerId
      }
      this.fireBtn.style.transform = 'scale(0.92)';
      this.fireBtn.style.boxShadow = '0 0 16px rgba(255, 93, 162, 0.85), 2.5px 2.5px 0 #0a0914';
      this.input.setVirtualButton('Fire', true);
      this.setSiblingRadialButtonsVisible(false, this.fireBtn);
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.firePointerId) return;
      e.preventDefault();

      // Immediate 1:1 direct aim while holding FIRE — no dragging into the stick needed!
      const stepX = e.clientX - this.fireLast.x;
      const stepY = e.clientY - this.fireLast.y;
      this.fireLast.x = e.clientX;
      this.fireLast.y = e.clientY;
      if (Math.abs(stepX) > 0.05 || Math.abs(stepY) > 0.05) {
        this.input.addTouchLook(
          Math.max(-55, Math.min(55, stepX)),
          Math.max(-45, Math.min(45, stepY))
        );
      }

      // Two-stage outer rim: calm 1:1 inside 50px, smooth slow-turn circle 50..88px, FAST QUICK-TURN SPIN 88..138px!
      const dx = e.clientX - this.fireOrigin.x;
      const dy = e.clientY - this.fireOrigin.y;
      const rim = this.computeTwoStageRim(dx, dy, 50, 88, 138);
      this.input.virtualLookX = rim.x;
      this.input.virtualLookY = rim.y;
      this.fireBtn.style.boxShadow =
        rim.tier === 2
          ? '0 0 22px rgba(255, 174, 43, 0.98), 0 0 10px rgba(255, 93, 162, 0.9), 2.5px 2.5px 0 #0a0914'
          : '0 0 16px rgba(255, 93, 162, 0.85), 2.5px 2.5px 0 #0a0914';
    });

    const endFire = (e: PointerEvent) => {
      if (e.pointerId !== this.firePointerId) return;
      this.firePointerId = null;
      this.fireBtn.style.transform = 'scale(1)';
      this.fireBtn.style.boxShadow = '2.5px 2.5px 0 #0a0914';
      this.input.setVirtualButton('Fire', false);
      this.input.virtualLookX = 0;
      this.input.virtualLookY = 0;
      if (!this.isAimingStickActive) {
        this.setSiblingRadialButtonsVisible(true);
      }
      if (this.rightPointerId === e.pointerId) {
        this.endRightStickAim();
      }
    };
    window.addEventListener('pointerup', endFire);
    window.addEventListener('pointercancel', endFire);

    // --- Direct Right Aim Stick Handler: Press ANYWHERE inside the entire 204px big circle to aim! ---
    // (Radial buttons stopPropagation on pointerdown so tapping FIRE/RLD/SLIDE/JUMP/CRCH still works cleanly.)
    this.rightCluster.addEventListener('pointerdown', (e) => {
      if (this.rightPointerId !== null) return;
      e.stopPropagation();
      e.preventDefault();
      try {
        this.rightCluster.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or detached pointerId
      }
      // Anchor origin where thumb lands so tapping anywhere in the big circle starts with zero camera jump!
      this.beginRightStickAim(e.pointerId, e.clientX, e.clientY, e.clientX, e.clientY, false);
    });

    this.rightCluster.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.rightPointerId) return;
      e.preventDefault();
      this.updateRightStick(e.clientX, e.clientY);
    });

    const endRight = (e: PointerEvent) => {
      if (e.pointerId !== this.rightPointerId) return;
      this.endRightStickAim();
    };
    this.rightCluster.addEventListener('pointerup', endRight);
    this.rightCluster.addEventListener('pointercancel', endRight);

    // =========================================================================
    // 3. COMPACT OUT-OF-THE-WAY UTILITY BUTTONS (Clear of Both Thumb Zones!)
    // =========================================================================
    const makeMiniPill = (
      label: string,
      css: string,
      opts: { tapKey?: string; onTap?: () => void; bg?: string; color?: string }
    ): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.style.cssText = `
        position: absolute;
        pointer-events: auto;
        touch-action: none;
        font-family: 'Bangers', cursive;
        letter-spacing: 0.05em;
        border: 2px solid #0a0914;
        box-shadow: 2px 2px 0 #0a0914;
        background: ${opts.bg ?? 'rgba(14, 12, 28, 0.84)'};
        color: ${opts.color ?? '#fff6e5'};
        display: flex;
        align-items: center;
        justify-content: center;
        user-select: none;
        border-radius: 7px;
        ${css}
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        btn.style.transform = 'scale(0.92)';
        if (opts.tapKey) this.input.pulseVirtualButton(opts.tapKey);
        opts.onTap?.();
      });
      const rel = (e: PointerEvent) => {
        e.stopPropagation();
        btn.style.transform = 'scale(1)';
      };
      btn.addEventListener('pointerup', rel);
      btn.addEventListener('pointercancel', rel);
      this.root.appendChild(btn);
      return btn;
    };

    // Compact row neatly along lower-left-center (clear of left stick!)
    this.grenadeBtn = makeMiniPill(
      'DOUGH',
      'left: 142px; bottom: 18px; width: 52px; height: 32px; font-size: 0.78rem;',
      { tapKey: 'KeyQ', bg: 'rgba(255, 174, 43, 0.88)', color: '#0a0914' }
    );
    this.superBtn = makeMiniPill(
      '450°F',
      'left: 200px; bottom: 18px; width: 50px; height: 32px; font-size: 0.8rem;',
      { tapKey: 'KeyF', bg: 'rgba(255, 46, 85, 0.88)', color: '#fff6e5' }
    );

    // Compact weapon swap & ADS toggles neatly stacked top-right below MENU/BOOK
    makeMiniPill('SWAP', 'right: 12px; top: 72px; width: 52px; height: 28px; font-size: 0.78rem;', {
      onTap: () => this.onWeaponCycle?.(),
      bg: 'rgba(123, 77, 255, 0.88)',
    });
    this.adsBtn = makeMiniPill('ADS', 'right: 70px; top: 72px; width: 46px; height: 28px; font-size: 0.78rem;', {
      onTap: () => {
        if (this.adsPulseMode) {
          this.adsToggled = false;
          this.input.setVirtualButton('Ads', false);
          this.input.pulseVirtualButton('Ads');
          this.syncAdsVisual();
          return;
        }
        this.adsToggled = !this.adsToggled;
        this.input.setVirtualButton('Ads', this.adsToggled);
        this.syncAdsVisual();
      },
    });

    // Top-right compact GEAR, BOOK & MENU pills
    makeMiniPill('MENU', 'right: 12px; top: 40px; width: 52px; height: 26px; font-size: 0.76rem;', {
      onTap: () => this.onPausePress?.(),
    });
    makeMiniPill('BOOK', 'right: 70px; top: 40px; width: 46px; height: 26px; font-size: 0.76rem;', {
      onTap: () => this.onBookPress?.(),
      bg: 'rgba(255, 174, 43, 0.9)',
      color: '#0a0914',
    });
    makeMiniPill('GEAR', 'right: 122px; top: 40px; width: 48px; height: 26px; font-size: 0.76rem;', {
      onTap: () => this.onInventoryPress?.(),
      bg: 'rgba(181, 92, 255, 0.92)',
      color: '#fff6e5',
    });

    // Center-bottom compact Interact prompt button
    this.interactBtn = makeMiniPill(
      'USE / BAKE',
      'left: 50%; bottom: 56px; transform: translateX(-50%); width: 112px; height: 36px; font-size: 0.88rem; display: none;',
      { tapKey: 'KeyE', bg: 'rgba(44, 244, 230, 0.94)', color: '#0a0914' }
    );

    // Portrait orientation gentle suggestion banner
    this.rotateNotice = document.createElement('div');
    this.rotateNotice.style.cssText = `
      position: fixed;
      top: 6px;
      left: 50%;
      transform: translateX(-50%);
      padding: 4px 10px;
      background: rgba(255, 174, 43, 0.95);
      color: #0a0914;
      border: 2px solid #0a0914;
      font-weight: 700;
      font-size: 0.7rem;
      z-index: 60;
      display: none;
      pointer-events: none;
      white-space: nowrap;
    `;
    this.rotateNotice.textContent = '↻ Rotate phone to LANDSCAPE for dual-stick controls';
    this.root.appendChild(this.rotateNotice);

    container.appendChild(this.root);

    window.addEventListener('resize', () => this.checkOrientation());
    this.checkOrientation();
  }

  private setSiblingRadialButtonsVisible(visible: boolean, keepVisibleBtn?: HTMLElement): void {
    Array.from(this.radialRing.children).forEach((el) => {
      const h = el as HTMLElement;
      if (keepVisibleBtn && h === keepVisibleBtn) {
        h.style.opacity = '1';
        h.style.pointerEvents = 'auto';
      } else {
        h.style.opacity = visible ? '1' : '0';
        h.style.pointerEvents = visible ? 'auto' : 'none';
      }
    });
  }

  private beginRightStickAim(
    pointerId: number,
    originX: number,
    originY: number,
    clientX: number,
    clientY: number,
    autoFire: boolean
  ): void {
    this.rightPointerId = pointerId;
    this.rightOrigin = { x: originX, y: originY };
    this.rightLast = { x: clientX, y: clientY };
    this.isAimingStickActive = true;
    this.input.autoFireArmed = autoFire;

    // IMMEDIATELY HIDE ALL SURROUNDING RADIAL BUTTONS SO PLAYER NEVER ACCIDENTALLY HITS THEM WHILE AIMING!
    this.radialRing.style.opacity = '0';
    this.radialRing.style.transform = 'scale(0.86)';
    this.radialRing.style.pointerEvents = 'none';
    Array.from(this.radialRing.children).forEach((el) => {
      (el as HTMLElement).style.pointerEvents = 'none';
    });

    if (autoFire) {
      this.rightBase.style.borderColor = '#ff5da2';
      this.rightBase.style.boxShadow = '0 0 18px rgba(255, 93, 162, 0.75), 3px 3px 0 #0a0914';
      this.rightKnob.style.background = '#ff5da2';
      this.rightKnob.textContent = 'AUTO';
      this.rightAutoBadge.style.display = 'block';
    } else {
      this.rightBase.style.borderColor = '#2cf4e6';
      this.rightBase.style.boxShadow = '0 0 14px rgba(44, 244, 230, 0.45), 3px 3px 0 #0a0914';
      this.rightKnob.style.background = '#2cf4e6';
      this.rightKnob.textContent = 'AIM';
      this.rightAutoBadge.style.display = 'none';
    }

    this.updateRightStick(clientX, clientY);
  }

  private endRightStickAim(): void {
    this.rightPointerId = null;
    this.isAimingStickActive = false;
    this.input.virtualLookX = 0;
    this.input.virtualLookY = 0;
    this.input.autoFireArmed = false;
    this.input.autoFireTrigger = false;

    this.rightKnob.style.transform = 'translate(0px, 0px)';
    this.rightKnob.style.background = 'rgba(44, 244, 230, 0.88)';
    this.rightKnob.textContent = 'AIM';
    this.rightBase.style.borderColor = 'rgba(44, 244, 230, 0.78)';
    this.rightBase.style.boxShadow = '0 0 14px rgba(44, 244, 230, 0.18), 3px 3px 0 rgba(10, 9, 20, 0.8)';
    this.rightAutoBadge.style.display = 'none';

    // Restore radial action ring cleanly when player stops aiming!
    this.radialRing.style.opacity = '1';
    this.radialRing.style.transform = 'scale(1)';
    this.setSiblingRadialButtonsVisible(true);
  }

  private updateLeftStick(clientX: number, clientY: number): void {
    const maxR = 44;
    const dx = clientX - this.leftOrigin.x;
    const dy = clientY - this.leftOrigin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    this.leftKnob.style.transform = `translate(${kx}px, ${ky}px)`;

    const rawMag = clamped / maxR;
    if (rawMag < 0.06) {
      this.input.virtualMoveX = 0;
      this.input.virtualMoveY = 0;
      this.input.virtualSprint = false;
      this.leftBase.style.borderColor = 'rgba(44, 244, 230, 0.72)';
      this.leftBase.style.boxShadow = '0 0 12px rgba(44, 244, 230, 0.16), 3px 3px 0 rgba(10, 9, 20, 0.78)';
      return;
    }
    // Crisp, direct analog walk inside the circle; SPRINT only when intentionally pushing clearly PAST the outer rim!
    const rescaled = (rawMag - 0.06) / 0.94;
    const curved = Math.pow(rescaled, 1.05);
    const dirX = Math.cos(angle);
    const dirY = -Math.sin(angle); // up is forward (+1)
    this.input.virtualMoveX = dirX * curved;
    this.input.virtualMoveY = dirY * curved;

    // Push past walk rim (68px+) & straight ahead (within ~30° of up) to sprint; hysteresis prevents flicker!
    if (this.input.virtualSprint) {
      if (dist < 56 || dirY < 0.72) {
        this.input.virtualSprint = false;
      }
    } else if (dist >= 68 && dirY >= 0.86) {
      this.input.virtualSprint = true;
    }

    if (this.input.virtualSprint) {
      this.leftBase.style.borderColor = '#ffae2b';
      this.leftBase.style.boxShadow = '0 0 18px rgba(255, 174, 43, 0.65), 3px 3px 0 rgba(10, 9, 20, 0.78)';
    } else {
      this.leftBase.style.borderColor = 'rgba(44, 244, 230, 0.72)';
      this.leftBase.style.boxShadow = '0 0 12px rgba(44, 244, 230, 0.16), 3px 3px 0 rgba(10, 9, 20, 0.78)';
    }
  }

  /**
   * Two-stage outer rim turn curve with ergonomic right-edge bezel compensation:
   * - Pushing LEFT/UP/DOWN keeps the full roomy innerR / rimR / turboR thresholds
   * - Pushing RIGHT (dx > 0, closer to the phone's right screen edge!) smoothly brings
   *   fast-turn ~22px closer so rightward quick-turns trigger effortlessly before hitting the bezel.
   */
  private computeTwoStageRim(
    dx: number,
    dy: number,
    innerR: number,
    rimR: number,
    turboR: number
  ): { x: number; y: number; tier: 0 | 1 | 2 } {
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) {
      return { x: 0, y: 0, tier: 0 };
    }
    const angle = Math.atan2(dy, dx);
    // Smooth rightward bezel pull-in (0 when dragging left/up/down, 1 when dragging straight right)
    const rightBias = Math.max(0, Math.cos(angle));
    const effInnerR = innerR - 6 * rightBias;
    const effRimR = rimR - 22 * rightBias;
    const effTurboR = turboR - 34 * rightBias;

    if (dist <= effInnerR) {
      return { x: 0, y: 0, tier: 0 };
    }
    if (dist <= effRimR) {
      const t1 = (dist - effInnerR) / Math.max(1, effRimR - effInnerR);
      const mag = Math.pow(t1, 1.3) * 0.9;
      return {
        x: Math.cos(angle) * mag,
        y: Math.sin(angle) * mag * 0.4,
        tier: 1,
      };
    }
    const t2 = Math.min(1, (dist - effRimR) / Math.max(1, effTurboR - effRimR));
    const yawMag = 0.9 + Math.pow(t2, 1.35) * 2.25; // up to 3.15x fast quick-turn spin!
    return {
      x: Math.cos(angle) * yawMag,
      y: Math.sin(angle) * 0.45, // keep vertical pitch steady during fast horizontal 180s
      tier: 2,
    };
  }

  private updateRightStick(clientX: number, clientY: number): void {
    // 1. IMMEDIATE 1:1 DIRECT TOUCH DELTA — steady, non-accelerating precision tracking!
    const stepX = clientX - this.rightLast.x;
    const stepY = clientY - this.rightLast.y;
    this.rightLast.x = clientX;
    this.rightLast.y = clientY;
    if (Math.abs(stepX) > 0.05 || Math.abs(stepY) > 0.05) {
      this.input.addTouchLook(
        Math.max(-55, Math.min(55, stepX)),
        Math.max(-45, Math.min(45, stepY))
      );
    }

    // 2. Visual knob displacement + smooth slow-turn circle (46..84px) before FAST QUICK-TURN SPIN (84..134px)!
    const maxR = 46;
    const dx = clientX - this.rightOrigin.x;
    const dy = clientY - this.rightOrigin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    this.rightKnob.style.transform = `translate(${kx}px, ${ky}px)`;

    const rim = this.computeTwoStageRim(dx, dy, 46, 84, 134);
    this.input.virtualLookX = rim.x;
    this.input.virtualLookY = rim.y;

    if (rim.tier === 2) {
      this.rightBase.style.borderColor = '#ffae2b';
      this.rightBase.style.boxShadow = '0 0 22px rgba(255, 174, 43, 0.85), 3px 3px 0 #0a0914';
      this.rightKnob.style.background = '#ffae2b';
      this.rightKnob.textContent = 'FAST';
    } else if (this.input.autoFireArmed) {
      this.rightBase.style.borderColor = '#ff5da2';
      this.rightBase.style.boxShadow = '0 0 18px rgba(255, 93, 162, 0.75), 3px 3px 0 #0a0914';
      this.rightKnob.style.background = '#ff5da2';
      this.rightKnob.textContent = 'AUTO';
    } else {
      this.rightBase.style.borderColor = '#2cf4e6';
      this.rightBase.style.boxShadow = '0 0 14px rgba(44, 244, 230, 0.45), 3px 3px 0 #0a0914';
      this.rightKnob.style.background = '#2cf4e6';
      this.rightKnob.textContent = 'AIM';
    }
  }

  private adsPulseMode = false;

  private syncCrouchVisual(): void {
    const on = this.input.virtualCrouchToggled;
    this.crouchBtn.style.background = on ? 'rgba(255, 174, 43, 0.94)' : 'rgba(20, 18, 38, 0.88)';
    this.crouchBtn.style.color = on ? '#0a0914' : '#fff6e5';
  }

  private syncAdsVisual(): void {
    if (!this.adsPulseMode && this.adsToggled && !this.input.isDown('Ads')) {
      this.adsToggled = false;
    }
    const on = !this.adsPulseMode && this.adsToggled;
    this.adsBtn.textContent = this.adsPulseMode ? 'ALT' : 'ADS';
    this.adsBtn.style.background = on ? 'rgba(255, 174, 43, 0.94)' : 'rgba(14, 12, 28, 0.84)';
    this.adsBtn.style.color = on ? '#0a0914' : '#fff6e5';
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
      this.input.virtualCrouchToggled = false;
      this.syncCrouchVisual();
      this.input.setVirtualButton('Ads', false);
      this.syncAdsVisual();
      this.input.setVirtualButton('Fire', false);
      this.input.setVirtualButton('Space', false);
      this.input.virtualMoveX = 0;
      this.input.virtualMoveY = 0;
      this.input.virtualSprint = false;
      this.endRightStickAim();
      this.leftPointerId = null;
      this.firePointerId = null;
      this.leftKnob.style.transform = 'translate(0px, 0px)';
    }
    this.checkOrientation();
  }

  public updateState(opts: {
    showInteract: boolean;
    interactLabel?: string;
    superReady: boolean;
    grenadeReady: boolean;
    adsPulseMode?: boolean;
  }): void {
    if (!this.input.touchMode) return;
    if (opts.adsPulseMode !== undefined && opts.adsPulseMode !== this.adsPulseMode) {
      this.adsPulseMode = opts.adsPulseMode;
      if (this.adsPulseMode && this.adsToggled) {
        this.adsToggled = false;
        this.input.setVirtualButton('Ads', false);
      }
    }
    this.interactBtn.style.display = opts.showInteract ? 'flex' : 'none';
    if (opts.interactLabel) {
      this.interactBtn.textContent = opts.interactLabel.slice(0, 14).toUpperCase();
    }
    this.superBtn.style.opacity = opts.superReady ? '1' : '0.42';
    this.superBtn.style.boxShadow = opts.superReady
      ? '2px 2px 0 #0a0914, 0 0 12px rgba(255, 174, 43, 0.9)'
      : '2px 2px 0 #0a0914';
    this.grenadeBtn.style.opacity = opts.grenadeReady ? '1' : '0.42';
    this.syncCrouchVisual();
    this.syncAdsVisual();
  }
}
