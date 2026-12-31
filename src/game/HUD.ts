import * as THREE from 'three';
import { RECIPE_PAGES } from './NarrativeData';
import { WEAPON_ORDER, WEAPON_SPECS, WeaponId, WeaponSpec } from './WeaponSystem';
import { WorldBubbleAnchor } from './AlienShipBuilder';
import { GrayboxWing } from './GrayboxWorld';
import type { StrikeHudStatus, RelicCarryHudStatus } from './StrikeMechanics';

export type ChapterId = 'bakery' | 'dev_bakery' | 'detention' | 'messhall' | 'hydroponics' | 'bridge';

export interface HudCallbacks {
  onStartChapter: (chapter: ChapterId) => void;
  onStartGraybox: (wing?: GrayboxWing) => void;
  onSwitchGrayboxWing: () => void;
  onResume: () => void;
  onRespawn: () => void;
  onCloseRecipeBook: () => void;
  onToggleTouch: (enabled: boolean) => void;
  onSensitivityChange: (sens: number) => void;
  onVolumeChange: (vol: number) => void;
  onSkipCutscene?: () => void;
}

/**
 * Minimal Dead Space-inspired HUD + Spider-Verse Comic Popups + 7-Page Recipe Book Reader + Menus
 */
export class HUD {
  private root: HTMLElement;
  private callbacks: HudCallbacks;

  private titleOverlay!: HTMLDivElement;
  private pauseOverlay!: HTMLDivElement;
  private gameOverOverlay!: HTMLDivElement;
  private victoryOverlay!: HTMLDivElement;
  private recipeModal!: HTMLDivElement;

  private zoneTag!: HTMLDivElement;
  private objectiveText!: HTMLDivElement;
  private pagesCountEl!: HTMLSpanElement;
  private shieldFill!: HTMLDivElement;
  private healthFill!: HTMLDivElement;
  private superFill!: HTMLDivElement;
  private grenadeChip!: HTMLDivElement;
  private superChip!: HTMLDivElement;
  private weaponNameEl!: HTMLDivElement;
  private weaponAmmoEl!: HTMLDivElement;
  private slotPips: HTMLDivElement[] = [];

  private crosshairEl!: HTMLDivElement;
  private crosshairDotEl!: HTMLDivElement | null;
  private hitmarkerEl!: HTMLDivElement;
  private interactPromptEl!: HTMLDivElement;
  private interactTextEl!: HTMLSpanElement;
  private subtitleBox!: HTMLDivElement;
  private subSpeaker!: HTMLSpanElement;
  private subText!: HTMLSpanElement;
  private toastBanner!: HTMLDivElement;
  private screenFx!: HTMLDivElement;
  private bossBar!: HTMLDivElement;
  private bossFill!: HTMLDivElement;
  private bossPhaseText!: HTMLSpanElement;
  private strikeEncounterBar!: HTMLDivElement;
  private strikeEncounterTitle!: HTMLDivElement;
  private strikeEncounterSub!: HTMLDivElement;
  private strikeEncounterTrack!: HTMLDivElement;
  private strikeEncounterFill!: HTMLDivElement;
  private relicCarryPill!: HTMLDivElement;
  private relicCarryLabel!: HTMLDivElement;
  private relicCarryHint!: HTMLDivElement;
  private grayboxWingPill!: HTMLButtonElement;

  private waypointEl!: HTMLDivElement;
  private waypointLabelEl!: HTMLDivElement;
  private worldBubblesLayer!: HTMLDivElement;
  private comicPopsLayer!: HTMLDivElement;
  private cutsceneTopBar!: HTMLDivElement;
  private cutsceneBotBar!: HTMLDivElement;
  private cutsceneTitleCard!: HTMLDivElement;
  private cutsceneTitleMain!: HTMLDivElement;
  private cutsceneTitleSub!: HTMLDivElement;
  private skipCutsceneBtn!: HTMLButtonElement;

  private subtitleTimer = 0;
  private toastTimer = 0;
  private hitmarkerTimer = 0;
  private collectedPages = new Set<number>();
  private selectedPageId = 1;
  private recipeBookDirty = true;
  public isRecipeBookOpen = false;

  // Cached HUD state strings to eliminate 60Hz DOM / innerHTML thrashing!
  private lastZoneText = '';
  private lastInteractVisible = false;
  private lastInteractLabel = '';
  private lastShieldWidth = '';
  private lastHealthWidth = '';
  private lastSuperWidth = '';
  private lastGrenadeHtml = '';
  private lastSuperHtml = '';
  private lastWeaponName = '';
  private lastWeaponAmmo = '';
  private lastCrosshairScale = '';
  private lastOnTarget: boolean | null = null;
  private lastBossPhaseText = '';
  private lastBossWidth = '';
  private lastStrikeKey = '';
  private lastRelicKey = '';
  private lastScreenFlashKey = '';

  private currentWaypoint: { pos: THREE.Vector3; label: string } | null = null;
  private bubbleEls = new Map<string, HTMLDivElement>();

  constructor(root: HTMLElement, callbacks: HudCallbacks, initialTouchMode: boolean) {
    this.root = root;
    this.callbacks = callbacks;
    this.buildDOM(initialTouchMode);
  }

  private buildDOM(initialTouchMode: boolean): void {
    const weaponSlotsHtml = WEAPON_ORDER.map((id) => {
      const spec = WEAPON_SPECS[id];
      return `<div class="slot-pip" data-slot="${spec.slot}" data-weapon="${id}" title="${spec.name} [${spec.keyLabel}]"><span class="pip-key">${spec.keyLabel}</span><span class="pip-name">${spec.shortName}</span></div>`;
    }).join('');

    this.root.innerHTML = `
      <div id="screen-fx"></div>
      <div class="cutscene-bar top" id="cutscene-bar-top"></div>
      <div class="cutscene-bar bottom" id="cutscene-bar-bot"></div>
      <div id="cutscene-title-card">
        <div class="ct-main" id="cutscene-title-main">OVERLORD GORDON-X9</div>
        <div class="ct-sub" id="cutscene-title-sub">GALACTIC HEAD CHEF • M.V. EPICUREAN</div>
      </div>
      <button type="button" id="btn-skip-cutscene">SKIP CUTSCENE <span class="kbd">SPACE</span></button>
      <div id="world-bubbles-layer"></div>
      <div id="comic-pops-layer"></div>

      <div class="world-marker" id="waypoint-marker" style="display:none">
        <div class="waypoint-diamond">
          <div class="waypoint-icon"></div>
          <div class="waypoint-label" id="waypoint-label">OBJECTIVE</div>
        </div>
      </div>

      <div id="crosshair">
        <div class="ch-dot"></div>
        <div class="ch-tick" style="width:2px;height:8px;left:21px;top:6px;"></div>
        <div class="ch-tick" style="width:2px;height:8px;left:21px;bottom:6px;"></div>
        <div class="ch-tick" style="width:8px;height:2px;left:6px;top:21px;"></div>
        <div class="ch-tick" style="width:8px;height:2px;right:6px;top:21px;"></div>
      </div>

      <div id="hitmarker">
        <svg width="28" height="28" viewBox="0 0 28 28">
          <line x1="4" y1="4" x2="10" y2="10" stroke="#fff6e5" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="24" y1="4" x2="18" y2="10" stroke="#fff6e5" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="4" y1="24" x2="10" y2="18" stroke="#fff6e5" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="24" y1="24" x2="18" y2="18" stroke="#fff6e5" stroke-width="2.5" stroke-linecap="round"/>
        </svg>
      </div>

      <div class="hud-top-left">
        <div class="zone-tag" id="zone-tag">ACT 1 • YUM YUM'S BAKERY</div>
        <div class="objective-pill">
          <div class="objective-label">CURRENT ORDER</div>
          <div class="objective-text" id="objective-text">Prepare morning batches</div>
        </div>
      </div>

      <div class="hud-top-right">
        <div class="pages-badge">
          📖 RECIPE BOOK: <span id="pages-count">0 / 7</span> <small style="opacity:0.75">[TAB]</small>
        </div>
      </div>

      <div id="boss-bar">
        <div class="boss-name">
          <span>GRAND OVERLORD GORDON-X9 • GALACTIC CRITIC</span>
          <span id="boss-phase-text">PHASE I</span>
        </div>
        <div class="boss-track"><div class="boss-fill" id="boss-fill" style="width:100%"></div></div>
      </div>

      <div id="strike-encounter-bar">
        <div class="strike-enc-title" id="strike-enc-title">DETENTION AIRLOCK SEALED</div>
        <div class="strike-enc-track" id="strike-enc-track"><div class="strike-enc-fill" id="strike-enc-fill" style="width:0%"></div></div>
        <div class="strike-enc-sub" id="strike-enc-sub">DESTROY BOTH CATWALK TETHER PYLONS</div>
      </div>

      <div id="relic-carry-pill">
        <div class="relic-label" id="relic-carry-label">CARRYING RELIC ORB</div>
        <div class="relic-hint" id="relic-carry-hint">[E] DUNK • [LMB] THROW • [Q] DROP</div>
      </div>

      <button type="button" id="graybox-wing-pill" class="graybox-wing-pill">
        GRAY-BOX: BAKERY <span class="kbd">G</span>
      </button>

      <div id="interact-prompt">
        <span class="kbd">E</span> <span id="interact-text">Interact</span>
      </div>

      <div id="subtitle-box">
        <span class="sub-speaker" id="sub-speaker">CHEF</span>
        <span class="sub-text" id="sub-text"></span>
      </div>

      <div id="toast-banner"></div>

      <div class="hud-bottom-left">
        <div class="rig-spine">
          <div class="spine-bars">
            <div class="bar-track" title="Kinetic Shield"><div class="bar-fill shield" id="shield-fill" style="width:100%"></div></div>
            <div class="bar-track" title="Chef Grit HP"><div class="bar-fill health" id="health-fill" style="width:100%"></div></div>
            <div class="bar-track" title="450°F Oven Super"><div class="bar-fill super" id="super-fill" style="width:35%"></div></div>
          </div>
        </div>
        <div class="ability-row">
          <div class="ability-chip ready" id="grenade-chip"><span class="kbd">Q</span> SOURDOUGH BOMB</div>
          <div class="ability-chip" id="super-chip"><span class="kbd">F</span> 450°F SUPER</div>
        </div>
      </div>

      <div class="hud-bottom-right">
        <div class="weapon-slots" id="weapon-slots">
          ${weaponSlotsHtml}
        </div>
        <div class="weapon-card">
          <div class="weapon-name" id="weapon-name">BARE HANDS</div>
          <div class="weapon-ammo-readout" id="weapon-ammo">BAKERY MODE</div>
        </div>
      </div>

      <!-- TITLE OVERLAY -->
      <div class="overlay-screen" id="title-overlay">
        <div class="title-badge">THREE.JS + RAPIER3D • SPIDER-VERSE SCI-FI HORROR FPS</div>
        <h1 class="comic-title title-main">YUM YUM'S BAKERY</h1>
        <p class="title-sub">
          Bake your finest morning batches, survive an alien abduction, break out of the holding cell aboard the
          <em>M.V. Epicurean</em>, retrofit your stolen kitchen gear into absurdly lethal weapons, and recover all 7 pages of Grandmother’s Recipe Book!
        </p>
        <div class="menu-actions">
          <button class="comic-btn" id="btn-play-campaign">PLAY FULL CAMPAIGN</button>
          <button class="comic-btn secondary" id="btn-skip-to-ship">SKIP TO ALIEN SHIP</button>
          <button class="comic-btn secondary" id="btn-toggle-touch-title">
            MOBILE TOUCH: ${initialTouchMode ? 'ON' : 'OFF'}
          </button>
        </div>
        <div class="chapter-grid">
          <button class="chapter-card" data-chapter="bakery">
            <strong>ACT 1: THE BAKERY</strong>
            <span>Bake at dawn, serve daytime customers &amp; survive night cleanup</span>
          </button>
          <button class="chapter-card" data-chapter="detention">
            <strong>ACT 2: HOLDING CELL</strong>
            <span>Break out, grab Chef Knife Sword & explore the ship</span>
          </button>
          <button class="chapter-card" data-chapter="messhall">
            <strong>ACT 3: MESS HALL</strong>
            <span>Aliens vs Stand Mixer • Reclaim Frosting Cannon</span>
          </button>
          <button class="chapter-card" data-chapter="bridge">
            <strong>FINALE: GRAND BRIDGE</strong>
            <span>All weapons unlocked • Face Overlord Gordon-X9!</span>
          </button>
        </div>
        <button type="button" class="dev-armory-btn" id="btn-dev-bakery">
          <strong>DEV MODE: BAKERY WEAPON ARMORY</strong>
          <span>Pick up &amp; test all 11 weapons + targets in the Bakery — zero aliens!</span>
        </button>
        <div class="controls-strip">
          <span><span class="kbd">WASD</span>Move</span>
          <span><span class="kbd">SHIFT</span>Sprint</span>
          <span><span class="kbd">C/CTRL</span>Destiny Slide</span>
          <span><span class="kbd">SPACE×2</span>Double-Jump / Hold Glide</span>
          <span><span class="kbd">LMB/RMB</span>Fire / ADS / Slash</span>
          <span><span class="kbd">1-9/0/-</span>Weapons</span>
          <span><span class="kbd">Q</span>Sourdough Bomb</span>
          <span><span class="kbd">F</span>450°F Super</span>
          <span><span class="kbd">E</span>Bake / Interact</span>
          <span><span class="kbd">TAB</span>Recipe Book</span>
        </div>
      </div>

      <!-- PAUSE OVERLAY -->
      <div class="overlay-screen hidden" id="pause-overlay">
        <h2 class="comic-title" style="font-size:3.5rem;margin-bottom:14px;">KITCHEN PAUSED</h2>
        <div class="comic-panel" style="padding:20px 26px;width:min(460px,92vw);margin-bottom:18px;">
          <div style="margin-bottom:14px;">
            <label style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:6px;">
              <span>Aim Sensitivity (Mouse & Touch)</span><span id="sens-val">2.1</span>
            </label>
            <input type="range" id="sens-slider" min="0.5" max="5" step="0.1" value="2.1" style="width:100%;" />
          </div>
          <div style="margin-bottom:14px;">
            <label style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:6px;">
              <span>Master Volume</span><span id="vol-val">72%</span>
            </label>
            <input type="range" id="vol-slider" min="0" max="100" step="2" value="72" style="width:100%;" />
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-weight:700;">Landscape Touch Controls</span>
            <button class="comic-btn secondary" id="btn-toggle-touch-pause" style="font-size:1rem;padding:6px 14px;">
              ${initialTouchMode ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
        <div class="menu-actions">
          <button class="comic-btn" id="btn-resume">RESUME BAKING</button>
          <button class="comic-btn secondary" id="btn-open-book-pause">OPEN RECIPE BOOK</button>
          <button class="comic-btn secondary" id="btn-back-title">MAIN MENU</button>
        </div>
      </div>

      <!-- GAME OVER OVERLAY -->
      <div class="overlay-screen hidden" id="gameover-overlay">
        <h2 class="comic-title" style="font-size:4rem;color:#ff2e55;margin-bottom:8px;">ORDER BURNED!</h2>
        <p class="title-sub">The alien crew got the drop on you — dust off the apron and get back in the fight!</p>
        <div class="menu-actions">
          <button class="comic-btn" id="btn-respawn">RESPAWN AT DECK CHECKPOINT</button>
          <button class="comic-btn secondary" id="btn-gameover-menu">MAIN MENU</button>
        </div>
      </div>

      <!-- VICTORY OVERLAY -->
      <div class="overlay-screen hidden" id="victory-overlay">
        <div class="title-badge">GALACTIC CULINARY LEGEND</div>
        <h2 class="comic-title title-main" style="font-size:clamp(3rem,6vw,5rem);">YUM YUM'S SAVED!</h2>
        <p class="title-sub" id="victory-summary">
          You defeated Grand Overlord Gordon-X9, reclaimed Grandmother’s Immortal Sourdough Starter, and blasted the drop-shuttle right back into your bakery parking lot — just in time for the morning rush!
        </p>
        <div class="menu-actions">
          <button class="comic-btn" id="btn-play-again">PLAY AGAIN</button>
          <button class="comic-btn secondary" id="btn-victory-book">READ RECIPE BOOK</button>
        </div>
      </div>

      <!-- 7-PAGE RECIPE BOOK MODAL -->
      <div class="recipe-modal hidden" id="recipe-modal">
        <div class="recipe-book-frame">
          <div class="recipe-sidebar">
            <h3 class="comic-title" style="font-size:1.7rem;color:#ffae2b;margin-bottom:12px;">RECIPE BOOK</h3>
            <div id="recipe-tabs"></div>
            <button class="comic-btn secondary" id="btn-close-book" style="width:100%;margin-top:12px;font-size:1.1rem;">CLOSE [TAB]</button>
          </div>
          <div class="recipe-body" id="recipe-body"></div>
        </div>
      </div>
    `;

    this.titleOverlay = this.root.querySelector('#title-overlay')!;
    this.pauseOverlay = this.root.querySelector('#pause-overlay')!;
    this.gameOverOverlay = this.root.querySelector('#gameover-overlay')!;
    this.victoryOverlay = this.root.querySelector('#victory-overlay')!;
    this.recipeModal = this.root.querySelector('#recipe-modal')!;

    this.zoneTag = this.root.querySelector('#zone-tag')!;
    this.objectiveText = this.root.querySelector('#objective-text')!;
    this.pagesCountEl = this.root.querySelector('#pages-count')!;
    this.shieldFill = this.root.querySelector('#shield-fill')!;
    this.healthFill = this.root.querySelector('#health-fill')!;
    this.superFill = this.root.querySelector('#super-fill')!;
    this.grenadeChip = this.root.querySelector('#grenade-chip')!;
    this.superChip = this.root.querySelector('#super-chip')!;
    this.weaponNameEl = this.root.querySelector('#weapon-name')!;
    this.weaponAmmoEl = this.root.querySelector('#weapon-ammo')!;
    this.slotPips = Array.from(this.root.querySelectorAll('.slot-pip'));

    this.crosshairEl = this.root.querySelector('#crosshair')!;
    this.crosshairDotEl = this.crosshairEl.querySelector('.ch-dot');
    this.hitmarkerEl = this.root.querySelector('#hitmarker')!;
    this.interactPromptEl = this.root.querySelector('#interact-prompt')!;
    this.interactTextEl = this.root.querySelector('#interact-text')!;
    this.subtitleBox = this.root.querySelector('#subtitle-box')!;
    this.subSpeaker = this.root.querySelector('#sub-speaker')!;
    this.subText = this.root.querySelector('#sub-text')!;
    this.toastBanner = this.root.querySelector('#toast-banner')!;
    this.screenFx = this.root.querySelector('#screen-fx')!;
    this.bossBar = this.root.querySelector('#boss-bar')!;
    this.bossFill = this.root.querySelector('#boss-fill')!;
    this.bossPhaseText = this.root.querySelector('#boss-phase-text')!;
    this.strikeEncounterBar = this.root.querySelector('#strike-encounter-bar')!;
    this.strikeEncounterTitle = this.root.querySelector('#strike-enc-title')!;
    this.strikeEncounterSub = this.root.querySelector('#strike-enc-sub')!;
    this.strikeEncounterTrack = this.root.querySelector('#strike-enc-track')!;
    this.strikeEncounterFill = this.root.querySelector('#strike-enc-fill')!;
    this.relicCarryPill = this.root.querySelector('#relic-carry-pill')!;
    this.relicCarryLabel = this.root.querySelector('#relic-carry-label')!;
    this.relicCarryHint = this.root.querySelector('#relic-carry-hint')!;
    this.grayboxWingPill = this.root.querySelector('#graybox-wing-pill')!;

    this.waypointEl = this.root.querySelector('#waypoint-marker')!;
    this.waypointLabelEl = this.root.querySelector('#waypoint-label')!;
    this.worldBubblesLayer = this.root.querySelector('#world-bubbles-layer')!;
    this.comicPopsLayer = this.root.querySelector('#comic-pops-layer')!;
    this.cutsceneTopBar = this.root.querySelector('#cutscene-bar-top')!;
    this.cutsceneBotBar = this.root.querySelector('#cutscene-bar-bot')!;
    this.cutsceneTitleCard = this.root.querySelector('#cutscene-title-card')!;
    this.cutsceneTitleMain = this.root.querySelector('#cutscene-title-main')!;
    this.cutsceneTitleSub = this.root.querySelector('#cutscene-title-sub')!;
    this.skipCutsceneBtn = this.root.querySelector('#btn-skip-cutscene')!;

    this.skipCutsceneBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSkipCutscene?.();
    });

    // Event bindings
    this.root.querySelector('#btn-play-campaign')!.addEventListener('click', () => {
      this.callbacks.onStartChapter('bakery');
    });

    this.root.querySelector('#btn-skip-to-ship')!.addEventListener('click', () => {
      this.callbacks.onStartChapter('detention');
    });

    this.root.querySelector('#btn-dev-bakery')!.addEventListener('click', () => {
      this.callbacks.onStartChapter('dev_bakery');
    });

    this.grayboxWingPill.addEventListener('click', () => {
      this.callbacks.onSwitchGrayboxWing();
    });

    this.root.querySelectorAll('.chapter-card').forEach((card) => {
      card.addEventListener('click', () => {
        const ch = (card as HTMLElement).dataset.chapter as ChapterId;
        this.callbacks.onStartChapter(ch);
      });
    });

    let touchEnabled = initialTouchMode;
    const syncTouchButtons = () => {
      const labelTitle = `MOBILE TOUCH: ${touchEnabled ? 'ON' : 'OFF'}`;
      this.root.querySelector('#btn-toggle-touch-title')!.textContent = labelTitle;
      this.root.querySelector('#btn-toggle-touch-pause')!.textContent = touchEnabled ? 'ON' : 'OFF';
    };
    const toggleTouch = () => {
      touchEnabled = !touchEnabled;
      syncTouchButtons();
      this.callbacks.onToggleTouch(touchEnabled);
    };
    this.root.querySelector('#btn-toggle-touch-title')!.addEventListener('click', toggleTouch);
    this.root.querySelector('#btn-toggle-touch-pause')!.addEventListener('click', toggleTouch);

    this.root.querySelector('#btn-resume')!.addEventListener('click', () => this.callbacks.onResume());
    this.root.querySelector('#btn-open-book-pause')!.addEventListener('click', () => this.setRecipeBookOpen(true));
    this.root.querySelector('#btn-back-title')!.addEventListener('click', () => this.showTitle());
    this.root.querySelector('#btn-respawn')!.addEventListener('click', () => this.callbacks.onRespawn());
    this.root.querySelector('#btn-gameover-menu')!.addEventListener('click', () => this.showTitle());
    this.root.querySelector('#btn-play-again')!.addEventListener('click', () => this.callbacks.onStartChapter('bakery'));
    this.root.querySelector('#btn-victory-book')!.addEventListener('click', () => this.setRecipeBookOpen(true));
    this.root.querySelector('#btn-close-book')!.addEventListener('click', () => this.callbacks.onCloseRecipeBook());

    const sensSlider = this.root.querySelector('#sens-slider') as HTMLInputElement;
    sensSlider.addEventListener('input', () => {
      const v = parseFloat(sensSlider.value);
      this.root.querySelector('#sens-val')!.textContent = v.toFixed(1);
      this.callbacks.onSensitivityChange(v * 0.001);
    });

    const volSlider = this.root.querySelector('#vol-slider') as HTMLInputElement;
    volSlider.addEventListener('input', () => {
      const v = parseInt(volSlider.value, 10);
      this.root.querySelector('#vol-val')!.textContent = `${v}%`;
      this.callbacks.onVolumeChange(v / 100);
    });

    this.renderRecipeBook();
  }

  public setTouchLayout(enabled: boolean): void {
    this.root.classList.toggle('touch-layout', enabled);
  }

  public setGrayboxMode(active: boolean, wing: GrayboxWing = 'bakery'): void {
    this.grayboxWingPill.classList.toggle('visible', active);
    if (active) {
      this.grayboxWingPill.innerHTML =
        wing === 'bakery'
          ? `GRAY-BOX: BAKERY <span class="kbd">G</span>`
          : `GRAY-BOX: M.V. EPICUREAN <span class="kbd">G</span>`;
    }
  }

  public showTitle(): void {
    this.setGrayboxMode(false);
    this.titleOverlay.classList.remove('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.gameOverOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.setRecipeBookOpen(false);
  }

  public hideAllMenus(): void {
    this.titleOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.gameOverOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.setRecipeBookOpen(false);
  }

  public showPause(show: boolean): void {
    this.pauseOverlay.classList.toggle('hidden', !show);
  }

  public showGameOver(): void {
    this.setGrayboxMode(false);
    this.gameOverOverlay.classList.remove('hidden');
  }

  public showVictory(pagesCount: number, kills: number): void {
    this.setGrayboxMode(false);
    this.root.querySelector('#victory-summary')!.textContent = `You defeated Grand Overlord Gordon-X9, neutralized ${kills} confused alien crewmen, recovered ${pagesCount}/7 Recipe Book pages, and dropped your bakery shuttle straight back onto Main Street!`;
    this.victoryOverlay.classList.remove('hidden');
  }

  public setCutsceneMode(active: boolean, titleMain?: string, titleSub?: string): void {
    this.root.classList.toggle('cutscene-active', active);
    this.cutsceneTopBar.classList.toggle('active', active);
    this.cutsceneBotBar.classList.toggle('active', active);
    this.skipCutsceneBtn.classList.toggle('visible', active);
    if (active && titleMain) {
      this.cutsceneTitleMain.textContent = titleMain;
      this.cutsceneTitleSub.textContent = titleSub ?? '';
      this.cutsceneTitleCard.classList.add('visible');
    } else {
      this.cutsceneTitleCard.classList.remove('visible');
    }
    this.crosshairEl.style.opacity = active ? '0' : '1';
  }

  public setZone(zone: string): void {
    if (this.lastZoneText === zone) return;
    this.lastZoneText = zone;
    this.zoneTag.textContent = zone;
  }

  public setObjective(text: string, waypoint?: THREE.Vector3, waypointLabel?: string): void {
    this.objectiveText.textContent = text;
    if (waypoint) {
      this.currentWaypoint = { pos: waypoint.clone(), label: waypointLabel ?? 'OBJECTIVE' };
    } else {
      this.currentWaypoint = null;
      this.waypointEl.style.display = 'none';
    }
  }

  public setCollectedPages(pages: Set<number>): void {
    this.collectedPages = new Set(pages);
    this.pagesCountEl.textContent = `${pages.size} / 7`;
    if (pages.size > 0 && !pages.has(this.selectedPageId)) {
      this.selectedPageId = Math.max(...Array.from(pages));
    }
    this.recipeBookDirty = true;
    if (this.isRecipeBookOpen) {
      this.renderRecipeBook();
    }
  }

  public setRecipeBookOpen(open: boolean): void {
    this.isRecipeBookOpen = open;
    this.recipeModal.classList.toggle('hidden', !open);
    if (open && this.recipeBookDirty) {
      this.renderRecipeBook();
    }
  }

  private renderRecipeBook(): void {
    this.recipeBookDirty = false;
    const tabsEl = this.root.querySelector('#recipe-tabs')!;
    const bodyEl = this.root.querySelector('#recipe-body')!;
    tabsEl.innerHTML = '';

    for (const page of RECIPE_PAGES) {
      const unlocked = this.collectedPages.has(page.id);
      const btn = document.createElement('button');
      btn.className = `recipe-tab ${unlocked ? '' : 'locked'} ${this.selectedPageId === page.id ? 'active' : ''}`;
      btn.textContent = unlocked ? `#${page.id} ${page.title.replace(/^Page \d+: /, '')}` : `#${page.id} ??? (${page.wing})`;
      if (unlocked) {
        btn.addEventListener('click', () => {
          this.selectedPageId = page.id;
          this.renderRecipeBook();
        });
      }
      tabsEl.appendChild(btn);
    }

    const activePage = RECIPE_PAGES.find((p) => p.id === this.selectedPageId);
    if (!activePage || !this.collectedPages.has(activePage.id)) {
      bodyEl.innerHTML = `
        <h2 style="font-family:'Bangers',cursive;font-size:2.2rem;letter-spacing:0.05em;">LOST RECIPE PAGES</h2>
        <p style="margin-top:12px;font-size:1.05rem;">Explore the 6 zones of the <em>M.V. Epicurean</em> to recover Grandmother's 7 stolen recipe pages. Each page unlocks hilarious chef notes and intercepted alien research logs!</p>
      `;
      return;
    }

    bodyEl.innerHTML = `
      <div style="display:inline-block;padding:4px 10px;background:${activePage.accentColor};color:#0a0914;font-weight:700;font-size:0.78rem;border:2px solid #0a0914;margin-bottom:8px;">
        RECOVERED IN ${activePage.wing.toUpperCase()}
      </div>
      <h2 style="font-family:'Bangers',cursive;font-size:2.3rem;letter-spacing:0.04em;color:#140e24;">${activePage.title}</h2>
      <p style="font-style:italic;color:#55486e;margin-bottom:14px;">${activePage.subtitle}</p>
      <h4 style="text-transform:uppercase;font-size:0.82rem;letter-spacing:0.12em;margin-bottom:6px;">Ingredients</h4>
      <ul style="margin-left:20px;line-height:1.7;font-weight:600;">
        ${activePage.ingredients.map((i) => `<li>${i}</li>`).join('')}
      </ul>
      <div class="recipe-handwriting">Chef's Margin Note: ${activePage.chefNote}</div>
      <div class="alien-scribble">${activePage.alienLog}</div>
    `;
  }

  public showSubtitle(speaker: string, text: string, duration = 4.5): void {
    this.subSpeaker.textContent = speaker;
    this.subText.textContent = text;
    this.subtitleBox.classList.add('visible');
    this.subtitleTimer = duration;
  }

  public showToast(msg: string, duration = 2.6): void {
    this.toastBanner.textContent = msg;
    this.toastBanner.classList.add('visible');
    this.toastTimer = duration;
  }

  public clearSubtitle(): void {
    this.subtitleTimer = 0;
    this.subtitleBox.classList.remove('visible');
  }

  public showHitmarker(crit: boolean, kill: boolean): void {
    this.hitmarkerEl.classList.toggle('kill', kill);
    this.hitmarkerEl.classList.toggle('crit', !kill && crit);
    this.hitmarkerEl.classList.add('active');
    this.hitmarkerTimer = 0.16;
  }

  public setInteractPrompt(visible: boolean, label = ''): void {
    if (this.lastInteractVisible !== visible) {
      this.lastInteractVisible = visible;
      this.interactPromptEl.classList.toggle('visible', visible);
    }
    if (visible && this.lastInteractLabel !== label) {
      this.lastInteractLabel = label;
      this.interactTextEl.textContent = label;
    }
  }

  public setScreenFlash(color: string, opacity: number): void {
    const key = `${color}|${opacity.toFixed(3)}`;
    if (this.lastScreenFlashKey === key) return;
    this.lastScreenFlashKey = key;
    this.screenFx.style.background = color;
    this.screenFx.style.opacity = String(opacity);
  }

  public spawnDamageNumber(amount: number, crit: boolean, worldPos: THREE.Vector3, camera: THREE.Camera): void {
    const p = worldPos.clone().project(camera);
    if (p.z > 1) return;
    const jitterX = (Math.random() - 0.5) * 28;
    const x = (p.x * 0.5 + 0.5) * window.innerWidth + jitterX;
    const y = (-p.y * 0.5 + 0.5) * window.innerHeight - 10;
    const el = document.createElement('div');
    el.className = 'comic-pop';
    el.textContent = crit ? `${amount}!` : `${amount}`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.fontSize = crit ? '1.85rem' : '1.35rem';
    el.style.color = crit ? '#ffe03d' : '#fff6e5';
    el.style.textShadow = crit ? '2px 2px 0 #0a0914, 0 0 10px rgba(255,224,61,0.75)' : '2px 2px 0 #0a0914';
    this.comicPopsLayer.appendChild(el);
    setTimeout(() => el.remove(), 620);
  }

  public spawnComicPopup(text: string, worldPos: THREE.Vector3, camera: THREE.Camera, color = '#ffae2b'): void {
    const p = worldPos.clone().project(camera);
    if (p.z > 1) return;
    const x = (p.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-p.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'comic-pop';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    this.comicPopsLayer.appendChild(el);
    setTimeout(() => el.remove(), 750);
  }

  public update(
    dt: number,
    camera: THREE.Camera,
    state: {
      health: number;
      shield: number;
      superCharge: number;
      superActive: boolean;
      grenadeReady: boolean;
      grenadeCd: number;
      weapon: WeaponSpec | null;
      ammo: number;
      isReloading: boolean;
      isAds: boolean;
      crosshairBloom: number;
      onTarget: boolean;
      unlockedWeapons: Set<WeaponId>;
      bossHpRatio: number | null;
      bossPhase: number;
      bossImmune?: boolean;
      strikeStatus?: StrikeHudStatus;
      relicStatus?: RelicCarryHudStatus;
      bubbles: WorldBubbleAnchor[];
      playerPos: THREE.Vector3;
    }
  ): void {
    // Vitals & abilities (diff-checked so DOM only updates when values change!)
    const shieldW = `${Math.max(0, state.shield).toFixed(1)}%`;
    if (this.lastShieldWidth !== shieldW) {
      this.lastShieldWidth = shieldW;
      this.shieldFill.style.width = shieldW;
    }
    const healthW = `${Math.max(0, state.health).toFixed(1)}%`;
    if (this.lastHealthWidth !== healthW) {
      this.lastHealthWidth = healthW;
      this.healthFill.style.width = healthW;
    }
    const superW = `${(state.superActive ? 100 : Math.max(0, state.superCharge)).toFixed(1)}%`;
    if (this.lastSuperWidth !== superW) {
      this.lastSuperWidth = superW;
      this.superFill.style.width = superW;
    }

    this.grenadeChip.classList.toggle('ready', state.grenadeReady);
    const grenadeHtml = state.grenadeReady
      ? `<span class="kbd">Q</span> SOURDOUGH BOMB`
      : `<span class="kbd">Q</span> ${state.grenadeCd.toFixed(1)}s`;
    if (this.lastGrenadeHtml !== grenadeHtml) {
      this.lastGrenadeHtml = grenadeHtml;
      this.grenadeChip.innerHTML = grenadeHtml;
    }

    const superReady = state.superCharge >= 100;
    this.superChip.classList.toggle('ready', superReady || state.superActive);
    const superHtml = state.superActive
      ? `🔥 450°F OVERDRIVE!`
      : superReady
        ? `<span class="kbd">F</span> 450°F READY!`
        : `<span class="kbd">F</span> ${Math.floor(state.superCharge)}%`;
    if (this.lastSuperHtml !== superHtml) {
      this.lastSuperHtml = superHtml;
      this.superChip.innerHTML = superHtml;
    }

    // Weapon info
    let wName = 'CHEF HANDS';
    let wAmmo = 'PRESS [E] TO INTERACT';
    if (state.weapon) {
      wName = state.weapon.name;
      if (state.weapon.isMelee) {
        wAmmo = state.weapon.altLabel ?? 'MELEE • RMB';
      } else if (state.isReloading) {
        wAmmo = 'RELOADING...';
      } else if (state.superActive) {
        wAmmo = '∞ / OVERDRIVE';
      } else if (state.weapon.id === 'boomerang' && state.ammo === 0) {
        wAmmo = 'IN FLIGHT • [R] RECALL';
      } else {
        wAmmo = `${state.ammo} / ${state.weapon.magSize}`;
      }
    }
    if (this.lastWeaponName !== wName) {
      this.lastWeaponName = wName;
      this.weaponNameEl.textContent = wName;
    }
    if (this.lastWeaponAmmo !== wAmmo) {
      this.lastWeaponAmmo = wAmmo;
      this.weaponAmmoEl.textContent = wAmmo;
    }

    const slotsParent = this.slotPips[0]?.parentElement;
    if (slotsParent) {
      slotsParent.style.display = state.unlockedWeapons.size > 0 ? '' : 'none';
    }
    this.slotPips.forEach((pip, i) => {
      const id = WEAPON_ORDER[i];
      if (!id) return;
      pip.classList.toggle('unlocked', state.unlockedWeapons.has(id));
      pip.classList.toggle('active', state.weapon?.id === id);
    });

    const chScale = ((state.isAds ? 0.65 : 1.0) + state.crosshairBloom * 0.52).toFixed(2);
    if (this.lastCrosshairScale !== chScale) {
      this.lastCrosshairScale = chScale;
      this.crosshairEl.style.transform = `translate(-50%, -50%) scale(${chScale})`;
    }
    if (this.crosshairDotEl && this.lastOnTarget !== state.onTarget) {
      this.lastOnTarget = state.onTarget;
      this.crosshairDotEl.style.background = state.onTarget ? '#ff2e55' : '#2cf4e6';
    }

    // Boss bar
    if (state.bossHpRatio !== null) {
      this.bossBar.classList.add('visible');
      const bw = `${Math.max(0, state.bossHpRatio * 100).toFixed(1)}%`;
      if (this.lastBossWidth !== bw) {
        this.lastBossWidth = bw;
        this.bossFill.style.width = bw;
      }
      const bp = state.bossImmune
        ? 'PHASE II • SHIELDED (IMMUNE!)'
        : state.bossPhase === 3
          ? 'PHASE III • ENRAGED'
          : state.bossPhase === 2
            ? 'PHASE II • SUPERNOVA'
            : 'PHASE I';
      if (this.lastBossPhaseText !== bp) {
        this.lastBossPhaseText = bp;
        this.bossPhaseText.textContent = bp;
      }
    } else {
      this.bossBar.classList.remove('visible');
    }

    // Destiny Strike Encounter Tracker Bar
    const st = state.strikeStatus;
    const stPct = st && st.active ? Math.max(0, Math.min(100, Math.round((st.progress ?? 0) * 100))) : -1;
    const stKey = st && st.active ? `${st.title}|${st.sub}|${stPct}|${st.accent}|${state.bossHpRatio !== null ? '1' : '0'}` : 'OFF';
    if (this.lastStrikeKey !== stKey) {
      this.lastStrikeKey = stKey;
      if (st && st.active) {
        this.strikeEncounterBar.classList.add('visible');
        this.strikeEncounterBar.classList.toggle('below-boss', state.bossHpRatio !== null);
        this.strikeEncounterBar.style.borderColor = st.accent;
        this.strikeEncounterTitle.textContent = st.title;
        this.strikeEncounterTitle.style.color = st.accent;
        this.strikeEncounterSub.textContent = st.sub;
        if (st.progress >= 0) {
          this.strikeEncounterTrack.style.display = 'block';
          this.strikeEncounterFill.style.width = `${stPct}%`;
          this.strikeEncounterFill.style.background = st.accent;
        } else {
          this.strikeEncounterTrack.style.display = 'none';
        }
      } else {
        this.strikeEncounterBar.classList.remove('visible', 'below-boss');
      }
    }

    // Destiny Held Relic Orb Banner
    const rc = state.relicStatus;
    const rcKey = rc && rc.carrying ? `${rc.label}|${rc.hint}|${rc.accent}` : 'OFF';
    if (this.lastRelicKey !== rcKey) {
      this.lastRelicKey = rcKey;
      if (rc && rc.carrying) {
        this.relicCarryPill.classList.add('visible');
        this.relicCarryPill.style.borderColor = rc.accent;
        this.relicCarryLabel.textContent = rc.label;
        this.relicCarryLabel.style.color = rc.accent;
        this.relicCarryHint.textContent = rc.hint;
      } else {
        this.relicCarryPill.classList.remove('visible');
      }
    }

    // Timers
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) this.subtitleBox.classList.remove('visible');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastBanner.classList.remove('visible');
    }
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this.hitmarkerEl.classList.remove('active');
    }

    // 3D Projected Objective Waypoint
    if (this.currentWaypoint) {
      const wp = this.currentWaypoint.pos.clone().project(camera);
      const dist = Math.round(state.playerPos.distanceTo(this.currentWaypoint.pos));
      if (wp.z < 1) {
        const padX = Math.max(122, window.innerWidth * 0.1);
        const x = Math.max(padX, Math.min(window.innerWidth - padX, (wp.x * 0.5 + 0.5) * window.innerWidth));
        const y = Math.max(54, Math.min(window.innerHeight - 72, (-wp.y * 0.5 + 0.5) * window.innerHeight));
        this.waypointEl.style.display = 'block';
        this.waypointEl.style.left = `${x}px`;
        this.waypointEl.style.top = `${y}px`;
        this.waypointLabelEl.textContent = `${this.currentWaypoint.label} (${dist}m)`;
      } else {
        this.waypointEl.style.display = 'none';
      }
    }

    // 3D Projected Comedic Alien Speech Bubbles (visible when nearby!)
    const activeIds = new Set<string>();
    for (const b of state.bubbles) {
      if (!b.active) continue;
      const dist = state.playerPos.distanceTo(b.position);
      if (dist > 15) continue;
      const p = b.position.clone().project(camera);
      if (p.z > 1) continue;
      activeIds.add(b.id);
      let el = this.bubbleEls.get(b.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'world-marker alien-bubble';
        el.textContent = b.text;
        this.worldBubblesLayer.appendChild(el);
        this.bubbleEls.set(b.id, el);
      }
      el.style.display = 'block';
      el.style.left = `${(p.x * 0.5 + 0.5) * window.innerWidth}px`;
      el.style.top = `${(-p.y * 0.5 + 0.5) * window.innerHeight}px`;
    }
    for (const [id, el] of this.bubbleEls.entries()) {
      if (!activeIds.has(id)) el.style.display = 'none';
    }
  }
}
