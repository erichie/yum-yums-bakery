import * as THREE from 'three';
import { RECIPE_PAGES } from './NarrativeData';
import { WEAPON_ORDER, WEAPON_SPECS, WeaponId, WeaponSpec } from './WeaponSystem';
import { WorldBubbleAnchor } from './AlienShipBuilder';
import { GrayboxWing } from './GrayboxWorld';
import type { StrikeHudStatus, RelicCarryHudStatus } from './StrikeMechanics';
import {
  LootWeaponItem,
  MAX_INVENTORY_SIZE,
  PERK_SPECS,
  RARITY_META,
} from './LootSystem';
import { WeaponPreviewStudio } from './WeaponPreviewStudio';

export type ChapterId = 'bakery' | 'dev_bakery' | 'detention' | 'messhall' | 'hydroponics' | 'bridge';

export interface HudCallbacks {
  onStartChapter: (chapter: ChapterId) => void;
  onStartGraybox: (wing?: GrayboxWing) => void;
  onSwitchGrayboxWing: () => void;
  onResume: () => void;
  onRespawn: () => void;
  onReturnToTitle?: () => void;
  onOpenInventory?: () => void;
  onCloseRecipeBook: () => void;
  onCloseInventory?: () => void;
  onEquipFromInventory?: (uid: string, slotIdx: number) => void;
  onSelectLoadoutSlot?: (slotIdx: number) => void;
  onDismantleFromInventory?: (uid: string) => void;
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
  private inventoryModal!: HTMLDivElement;
  private invFrameEl!: HTMLDivElement;
  private invLoadoutList!: HTMLDivElement;
  private invInspector!: HTMLDivElement;
  private invBackpackList!: HTMLDivElement;
  private invHeaderMeta!: HTMLSpanElement;
  private inv3dStageEl!: HTMLDivElement;
  private inv3dCanvas!: HTMLCanvasElement;
  private invExpand3dBtn!: HTMLButtonElement;
  private previewStudio = new WeaponPreviewStudio();
  private invFullInspect = false;
  private lootFeedEl!: HTMLDivElement;
  private loadoutStripEl!: HTMLDivElement;
  private perkBuffStripEl!: HTMLDivElement;
  private weaponCardEl!: HTMLDivElement;
  private weaponRarityEl!: HTMLDivElement;
  private weaponPerksEl!: HTMLDivElement;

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
  public isInventoryOpen = false;
  private invSelectedSlot = 0;
  private invSelectedUid: string | null = null;
  private invSnapshot: {
    loadout: (LootWeaponItem | null)[];
    activeSlot: number;
    inventory: LootWeaponItem[];
    shards: number;
  } = { loadout: [null, null, null], activeSlot: 0, inventory: [], shards: 0 };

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
  private lastLoadoutKey = '';
  private lastBuffKey = '';
  private lastRarityKey = '';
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
      <div id="loot-feed"></div>

      <div class="hud-bottom-left">
        <div id="perk-buff-strip"></div>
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
        <div class="loadout-strip" id="loadout-strip" style="display:none"></div>
        <div class="weapon-slots" id="weapon-slots">
          ${weaponSlotsHtml}
        </div>
        <div class="weapon-card" id="weapon-card">
          <div class="weapon-rarity-line" id="weapon-rarity-line" style="display:none"></div>
          <div class="weapon-name" id="weapon-name">BARE HANDS</div>
          <div class="weapon-ammo-readout" id="weapon-ammo">BAKERY MODE</div>
          <div class="weapon-perks-line" id="weapon-perks-line" style="display:none"></div>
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
          <span><span class="kbd">1-3</span>3-Weapon Loadout</span>
          <span><span class="kbd">I</span>Inventory &amp; Gear</span>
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
          <button class="comic-btn secondary" id="btn-open-inv-pause">LOADOUT &amp; GEAR [I]</button>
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

      <!-- DESTINY-STYLE 3-SLOT LOADOUT & BACKPACK INVENTORY MODAL -->
      <div class="inv-modal hidden" id="inventory-modal">
        <div class="inv-frame" id="inv-frame">
          <div class="inv-header">
            <div>
              <h3 class="comic-title inv-title">CHEF LOADOUT &amp; ARMORY</h3>
              <span class="inv-meta" id="inv-header-meta">3 EQUIPPED SLOTS • BACKPACK 0 / 18 • 0 SHARDS</span>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button class="comic-btn secondary" id="btn-inv-expand-3d" style="font-size:0.9rem;padding:6px 12px;">EXPAND 3D INSPECT</button>
              <button class="comic-btn secondary" id="btn-close-inv" style="font-size:1rem;padding:6px 14px;">CLOSE [I]</button>
            </div>
          </div>
          <div class="inv-grid">
            <div class="inv-col-left">
              <div class="inv-section-label">EQUIPPED LOADOUT (HOLD UP TO 3 WEAPONS)</div>
              <div id="inv-loadout-list" class="inv-loadout-list"></div>
              <div class="inv-section-label" style="margin-top:10px;">BACKPACK INVENTORY (CLICK TO INSPECT &amp; COMPARE)</div>
              <div id="inv-backpack-list" class="inv-backpack-list"></div>
            </div>
            <div class="inv-col-right">
              <div class="inv-section-label">3D WEAPON INSPECTOR (DRAG TO ROTATE 360° • SCROLL TO ZOOM)</div>
              <div class="inv-3d-stage" id="inv-3d-stage">
                <canvas id="inv-3d-canvas" class="inv-3d-canvas"></canvas>
                <div class="inv-3d-hint">↻ DRAG TO TURN 360°</div>
                <div class="inv-3d-controls">
                  <button type="button" class="inv-3d-btn" id="btn-3d-zoom-in" title="Zoom In">+</button>
                  <button type="button" class="inv-3d-btn" id="btn-3d-zoom-out" title="Zoom Out">−</button>
                  <button type="button" class="inv-3d-btn" id="btn-3d-reset" title="Reset View">RESET</button>
                </div>
              </div>
              <div id="inv-inspector" class="inv-inspector"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.titleOverlay = this.root.querySelector('#title-overlay')!;
    this.pauseOverlay = this.root.querySelector('#pause-overlay')!;
    this.gameOverOverlay = this.root.querySelector('#gameover-overlay')!;
    this.victoryOverlay = this.root.querySelector('#victory-overlay')!;
    this.recipeModal = this.root.querySelector('#recipe-modal')!;
    this.inventoryModal = this.root.querySelector('#inventory-modal')!;
    this.invFrameEl = this.root.querySelector('#inv-frame')!;
    this.invLoadoutList = this.root.querySelector('#inv-loadout-list')!;
    this.invInspector = this.root.querySelector('#inv-inspector')!;
    this.invBackpackList = this.root.querySelector('#inv-backpack-list')!;
    this.invHeaderMeta = this.root.querySelector('#inv-header-meta')!;
    this.inv3dStageEl = this.root.querySelector('#inv-3d-stage')!;
    this.inv3dCanvas = this.root.querySelector('#inv-3d-canvas')!;
    this.invExpand3dBtn = this.root.querySelector('#btn-inv-expand-3d')!;
    this.lootFeedEl = this.root.querySelector('#loot-feed')!;
    this.loadoutStripEl = this.root.querySelector('#loadout-strip')!;
    this.perkBuffStripEl = this.root.querySelector('#perk-buff-strip')!;
    this.weaponCardEl = this.root.querySelector('#weapon-card')!;
    this.weaponRarityEl = this.root.querySelector('#weapon-rarity-line')!;
    this.weaponPerksEl = this.root.querySelector('#weapon-perks-line')!;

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
    this.root.querySelector('#btn-open-inv-pause')!.addEventListener('click', () => {
      if (this.callbacks.onOpenInventory) {
        this.callbacks.onOpenInventory();
      } else {
        this.showPause(false);
        this.setInventoryOpen(true);
      }
    });
    this.root.querySelector('#btn-open-book-pause')!.addEventListener('click', () => this.setRecipeBookOpen(true));
    this.root.querySelector('#btn-back-title')!.addEventListener('click', () => {
      if (this.callbacks.onReturnToTitle) this.callbacks.onReturnToTitle();
      else this.showTitle();
    });
    this.root.querySelector('#btn-respawn')!.addEventListener('click', () => this.callbacks.onRespawn());
    this.root.querySelector('#btn-gameover-menu')!.addEventListener('click', () => {
      if (this.callbacks.onReturnToTitle) this.callbacks.onReturnToTitle();
      else this.showTitle();
    });
    this.root.querySelector('#btn-play-again')!.addEventListener('click', () => this.callbacks.onStartChapter('bakery'));
    this.root.querySelector('#btn-victory-book')!.addEventListener('click', () => this.setRecipeBookOpen(true));
    this.root.querySelector('#btn-close-book')!.addEventListener('click', () => this.callbacks.onCloseRecipeBook());
    this.root.querySelector('#btn-close-inv')!.addEventListener('click', () => this.callbacks.onCloseInventory?.());

    // Interactive 3D Weapon Inspector Turntable Controls (Mouse + Touch drag orbit, wheel zoom & expand!)
    this.previewStudio.attachDisplayCanvas(this.inv3dCanvas);
    let dragPtr: number | null = null;
    let lastX = 0;
    let lastY = 0;
    this.inv3dStageEl.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      dragPtr = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      this.previewStudio.setDragging(true);
      this.inv3dStageEl.classList.add('dragging');
      try {
        this.inv3dStageEl.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer
      }
    });
    this.inv3dStageEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== dragPtr) return;
      e.preventDefault();
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      this.previewStudio.orbitBy(dx, dy);
    });
    const endOrbit = (e: PointerEvent) => {
      if (e.pointerId !== dragPtr) return;
      dragPtr = null;
      this.previewStudio.setDragging(false);
      this.inv3dStageEl.classList.remove('dragging');
    };
    this.inv3dStageEl.addEventListener('pointerup', endOrbit);
    this.inv3dStageEl.addEventListener('pointercancel', endOrbit);
    this.inv3dStageEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.previewStudio.zoomBy(e.deltaY < 0 ? 0.14 : -0.14);
      },
      { passive: false }
    );
    this.root.querySelector('#btn-3d-zoom-in')!.addEventListener('click', () => this.previewStudio.zoomBy(0.2));
    this.root.querySelector('#btn-3d-zoom-out')!.addEventListener('click', () => this.previewStudio.zoomBy(-0.2));
    this.root.querySelector('#btn-3d-reset')!.addEventListener('click', () => this.previewStudio.resetView());
    this.invExpand3dBtn.addEventListener('click', () => {
      this.invFullInspect = !this.invFullInspect;
      this.invFrameEl.classList.toggle('full-inspect', this.invFullInspect);
      this.invExpand3dBtn.textContent = this.invFullInspect ? 'BACK TO LOADOUT' : 'EXPAND 3D INSPECT';
      requestAnimationFrame(() => {
        this.previewStudio.syncDisplayDimensions();
        this.previewStudio.renderSingleFrame();
      });
    });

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
    this.setInventoryOpen(false);
  }

  public hideAllMenus(): void {
    this.titleOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.gameOverOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.setRecipeBookOpen(false);
    this.setInventoryOpen(false);
  }

  public setInventoryOpen(open: boolean): void {
    this.isInventoryOpen = open;
    this.inventoryModal.classList.toggle('hidden', !open);
    if (open) {
      this.setRecipeBookOpen(false);
      this.invFullInspect = false;
      this.invFrameEl.classList.remove('full-inspect');
      this.invExpand3dBtn.textContent = 'EXPAND 3D INSPECT';
      this.invSelectedSlot = this.invSnapshot.activeSlot;
      this.renderInventoryModal();
      this.previewStudio.start();
      requestAnimationFrame(() => {
        this.previewStudio.syncDisplayDimensions();
        this.previewStudio.renderSingleFrame();
      });
    } else {
      this.previewStudio.stop();
    }
  }

  public getPreviewOrbitState() {
    return this.previewStudio.getOrbitState();
  }

  public orbitPreview3D(dx: number, dy: number): void {
    this.previewStudio.orbitBy(dx, dy);
    this.previewStudio.renderSingleFrame();
  }

  public setFullInspectMode(expanded: boolean): void {
    this.invFullInspect = expanded;
    this.invFrameEl.classList.toggle('full-inspect', expanded);
    this.invExpand3dBtn.textContent = expanded ? 'BACK TO LOADOUT' : 'EXPAND 3D INSPECT';
    this.previewStudio.syncDisplayDimensions();
    this.previewStudio.renderSingleFrame();
  }

  public syncLootInventory(data: {
    loadout: (LootWeaponItem | null)[];
    activeSlot: number;
    inventory: LootWeaponItem[];
    shards: number;
  }): void {
    this.invSnapshot = {
      loadout: [...data.loadout],
      activeSlot: data.activeSlot,
      inventory: [...data.inventory],
      shards: data.shards,
    };
    if (this.isInventoryOpen) {
      this.renderInventoryModal();
    }
  }

  public showLootFeedDrop(item: LootWeaponItem, autoEquippedSlot: number | null): void {
    const meta = RARITY_META[item.rarity];
    const el = document.createElement('div');
    el.className = 'loot-feed-card';
    el.style.borderColor = meta.css;
    el.style.background = `linear-gradient(90deg, ${meta.bgTint}, rgba(10, 9, 24, 0.94))`;
    const perksStr =
      item.perks.length > 0
        ? item.perks.map((p) => PERK_SPECS[p].name.toUpperCase()).join(' • ')
        : 'STANDARD ISSUE';
    const iconUrl = this.previewStudio.getWeaponIconUrl(item.weaponId);
    const destTag =
      autoEquippedSlot !== null
        ? `EQUIPPED SLOT ${autoEquippedSlot + 1}`
        : 'SENT TO BACKPACK [I]';
    el.innerHTML = `
      <div class="lf-row">
        ${iconUrl ? `<img class="lf-icon" src="${iconUrl}" alt="${item.weaponId}" style="border-color:${meta.css};" />` : ''}
        <div class="lf-body">
          <div class="lf-top" style="color:${meta.css}">
            <span>${meta.label}</span>
            <span>PWR ${item.power}</span>
          </div>
          <div class="lf-name">${item.displayName}</div>
          <div class="lf-sub">${perksStr} • ${destTag}</div>
        </div>
      </div>
    `;
    this.lootFeedEl.appendChild(el);
    while (this.lootFeedEl.children.length > 3) {
      this.lootFeedEl.firstElementChild?.remove();
    }
    setTimeout(() => {
      el.classList.add('fade-out');
      setTimeout(() => el.remove(), 300);
    }, 4000);
  }

  private renderInventoryModal(): void {
    const { loadout, activeSlot, inventory, shards } = this.invSnapshot;
    const filledCount = loadout.filter(Boolean).length;
    this.invHeaderMeta.textContent = `LOADOUT ${filledCount} / 3 • BACKPACK ${inventory.length} / ${MAX_INVENTORY_SIZE} • ${shards} CULINARY SHARDS`;

    // 1. Render 3 Equipped Loadout Slots
    this.invLoadoutList.innerHTML = loadout
      .map((item, idx) => {
        const isSelected = this.invSelectedSlot === idx;
        const isActive = activeSlot === idx;
        if (!item) {
          return `
            <button type="button" class="inv-slot-card empty ${isSelected ? 'selected' : ''}" data-slot="${idx}">
              <div class="inv-slot-num">[${idx + 1}] SLOT ${idx + 1}</div>
              <div class="inv-slot-empty-txt">EMPTY — DEFEAT ALIENS FOR ENGRAM DROPS</div>
            </button>
          `;
        }
        const meta = RARITY_META[item.rarity];
        const iconUrl = this.previewStudio.getWeaponIconUrl(item.weaponId);
        const perkPills = item.perks
          .map((p) => `<span class="inv-perk-mini">${PERK_SPECS[p].shortTag}</span>`)
          .join('');
        return `
          <button type="button" class="inv-slot-card ${isSelected ? 'selected' : ''}" data-slot="${idx}" style="border-left:5px solid ${meta.css};background:linear-gradient(90deg,${meta.bgTint},rgba(14,12,30,0.92));">
            <div class="inv-card-media-row">
              ${iconUrl ? `<div class="inv-icon-frame" style="border-color:${meta.css};background:${meta.bgTint};"><img class="inv-weapon-icon" src="${iconUrl}" alt="${item.weaponId}" /></div>` : ''}
              <div class="inv-card-info">
                <div class="inv-slot-top">
                  <span class="inv-slot-num">[${idx + 1}] ${isActive ? '★ ACTIVE' : `SLOT ${idx + 1}`}</span>
                  <span style="color:${meta.css};font-weight:800;">${meta.label} • PWR ${item.power}</span>
                </div>
                <div class="inv-slot-name">${item.displayName}</div>
                <div class="inv-slot-bottom">
                  <span>DMG ${item.rolledSpec.damage} • ${item.rolledSpec.isMelee ? 'MELEE' : `${item.rolledSpec.falloffStart}–${item.rolledSpec.falloffEnd}m`}</span>
                  <span>${perkPills}</span>
                </div>
              </div>
            </div>
          </button>
        `;
      })
      .join('');

    this.invLoadoutList.querySelectorAll<HTMLButtonElement>('.inv-slot-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = Number(btn.dataset.slot);
        this.invSelectedSlot = s;
        this.invSelectedUid = null;
        if (loadout[s]) {
          this.callbacks.onSelectLoadoutSlot?.(s);
        }
        this.renderInventoryModal();
      });
    });

    // 2. Render Backpack Inventory Cards
    if (inventory.length === 0) {
      this.invBackpackList.innerHTML = `
        <div class="inv-empty-backpack">
          Backpack is empty. Eliminate alien guards, Brutes &amp; complete Strike encounters to earn Rare, Legendary &amp; Exotic weapon Engrams!
        </div>
      `;
    } else {
      this.invBackpackList.innerHTML = inventory
        .map((item) => {
          const meta = RARITY_META[item.rarity];
          const iconUrl = this.previewStudio.getWeaponIconUrl(item.weaponId);
          const isSel = this.invSelectedUid === item.uid;
          const perks = item.perks.map((p) => PERK_SPECS[p].shortTag).join(' • ') || 'BASE';
          return `
            <div class="inv-bp-card ${isSel ? 'selected' : ''}" data-uid="${item.uid}" style="border-left:5px solid ${meta.css};background:linear-gradient(90deg,${meta.bgTint},rgba(14,12,30,0.92));">
              <div class="inv-card-media-row compact">
                ${iconUrl ? `<div class="inv-icon-frame small" style="border-color:${meta.css};background:${meta.bgTint};"><img class="inv-weapon-icon" src="${iconUrl}" alt="${item.weaponId}" /></div>` : ''}
                <div class="inv-card-info">
                  <div class="inv-slot-top">
                    <span style="color:${meta.css};font-weight:800;">${meta.label}</span>
                    <span style="color:#ffae2b;font-weight:800;">PWR ${item.power}</span>
                  </div>
                  <div class="inv-slot-name compact">${item.displayName}</div>
                  <div class="inv-bp-meta">DMG ${item.rolledSpec.damage} • ${perks}</div>
                </div>
              </div>
              <div class="inv-bp-actions">
                <button type="button" class="inv-mini-btn equip" data-equip-uid="${item.uid}" data-slot="0">SLOT 1</button>
                <button type="button" class="inv-mini-btn equip" data-equip-uid="${item.uid}" data-slot="1">SLOT 2</button>
                <button type="button" class="inv-mini-btn equip" data-equip-uid="${item.uid}" data-slot="2">SLOT 3</button>
                <button type="button" class="inv-mini-btn dismantle" data-dis-uid="${item.uid}">SHARD</button>
              </div>
            </div>
          `;
        })
        .join('');

      this.invBackpackList.querySelectorAll<HTMLDivElement>('.inv-bp-card').forEach((card) => {
        card.addEventListener('click', () => {
          this.invSelectedUid = card.dataset.uid ?? null;
          this.renderInventoryModal();
        });
      });
      this.invBackpackList.querySelectorAll<HTMLButtonElement>('[data-equip-uid]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const uid = btn.dataset.equipUid!;
          const slot = Number(btn.dataset.slot);
          this.invSelectedSlot = slot;
          this.invSelectedUid = null;
          this.callbacks.onEquipFromInventory?.(uid, slot);
        });
      });
      this.invBackpackList.querySelectorAll<HTMLButtonElement>('[data-dis-uid]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const uid = btn.dataset.disUid!;
          if (this.invSelectedUid === uid) this.invSelectedUid = null;
          this.callbacks.onDismantleFromInventory?.(uid);
        });
      });
    }

    // 3. Render Detailed Stat Inspector (with +/- Comparison against currently selected Loadout slot!)
    const inspected =
      (this.invSelectedUid ? inventory.find((i) => i.uid === this.invSelectedUid) : null) ??
      loadout[this.invSelectedSlot] ??
      loadout.find(Boolean) ??
      null;
    const compareBase =
      this.invSelectedUid && loadout[this.invSelectedSlot] ? loadout[this.invSelectedSlot] : null;

    if (!inspected) {
      this.invInspector.innerHTML = `<div class="inv-empty-backpack">No weapon equipped yet. Reforge your Chef's Knife or collect a Loot Cupcake!</div>`;
      return;
    }

    // Mount & update live interactive 3D Weapon Model Turntable to match the inspected weapon & rarity!
    this.previewStudio.setInspectedWeapon(inspected.weaponId, inspected.rarity, false);
    const meta = RARITY_META[inspected.rarity];
    this.inv3dStageEl.style.borderColor = meta.css;
    const renderStatRow = (label: string, val: number, cmpVal?: number) => {
      let deltaHtml = '';
      if (cmpVal !== undefined && val !== cmpVal) {
        const diff = val - cmpVal;
        deltaHtml = `<span style="color:${diff > 0 ? '#36c968' : '#ff4d6d'};margin-left:6px;">${diff > 0 ? '+' : ''}${diff}</span>`;
      }
      return `
        <div class="inv-stat-row">
          <span class="inv-stat-lbl">${label}</span>
          <div class="inv-stat-track"><div class="inv-stat-fill" style="width:${val}%;background:${meta.css};"></div></div>
          <span class="inv-stat-num">${val}${deltaHtml}</span>
        </div>
      `;
    };

    const falloffLine = inspected.rolledSpec.isMelee
      ? `MELEE REACH: ${inspected.rolledSpec.range.toFixed(1)}m (NO DROP-OFF)`
      : `FULL DMG TO ${inspected.rolledSpec.falloffStart}m • DROP-OFF TO ${inspected.rolledSpec.falloffEnd}m (${Math.round(inspected.rolledSpec.minFalloffMult * 100)}% FLOOR)`;

    const perksHtml =
      inspected.perks.length > 0
        ? inspected.perks
            .map((pid) => {
              const p = PERK_SPECS[pid];
              return `<div class="inv-perk-row"><strong>${p.name}</strong> — ${p.description}</div>`;
            })
            .join('')
        : `<div class="inv-perk-row" style="opacity:0.7;">No bonus perks on Common gear — hunt Rare, Legendary &amp; Exotic Engrams!</div>`;

    this.invInspector.innerHTML = `
      <div class="inv-insp-head" style="border-bottom:2px solid ${meta.css};">
        <div>
          <div style="color:${meta.css};font-size:0.72rem;font-weight:800;letter-spacing:0.08em;">${meta.label} • ${inspected.weaponId.toUpperCase()}</div>
          <div class="inv-insp-name">${inspected.displayName}</div>
        </div>
        <div class="inv-insp-pwr" style="color:${meta.css};">PWR ${inspected.power}</div>
      </div>
      ${inspected.exoticTrait ? `<div class="inv-exotic-trait">${inspected.exoticTrait}</div>` : ''}
      <div class="inv-stat-bars">
        ${renderStatRow('IMPACT', inspected.stats.impact, compareBase?.stats.impact)}
        ${renderStatRow('RANGE', inspected.stats.range, compareBase?.stats.range)}
        ${renderStatRow('STABILITY', inspected.stats.stability, compareBase?.stats.stability)}
        ${renderStatRow('RELOAD', inspected.stats.reload, compareBase?.stats.reload)}
        ${renderStatRow('HANDLING', inspected.stats.handling, compareBase?.stats.handling)}
      </div>
      <div class="inv-falloff-note">${falloffLine}</div>
      <div class="inv-perks-box">${perksHtml}</div>
    `;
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
      lootMode?: boolean;
      loadout?: (LootWeaponItem | null)[];
      activeLoadoutSlot?: number;
      activeLootItem?: LootWeaponItem | null;
      activeBuffTags?: string[];
      backpackCount?: number;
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

    // Weapon info + Destiny Rarity / Perk / Range Roll Banner
    let wName = 'CHEF HANDS';
    let wAmmo = 'PRESS [E] TO INTERACT';
    const activeLoot = state.lootMode ? (state.activeLootItem ?? null) : null;
    if (state.weapon) {
      wName = activeLoot ? activeLoot.displayName : state.weapon.name;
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

    const rKey = activeLoot
      ? `${activeLoot.uid}|${activeLoot.rarity}|${activeLoot.power}|${activeLoot.perks.join(',')}`
      : 'NONE';
    if (this.lastRarityKey !== rKey) {
      this.lastRarityKey = rKey;
      if (activeLoot) {
        const meta = RARITY_META[activeLoot.rarity];
        this.weaponCardEl.style.borderColor = meta.css;
        this.weaponRarityEl.style.display = 'flex';
        this.weaponRarityEl.style.color = meta.css;
        const rangeTag = activeLoot.rolledSpec.isMelee
          ? 'MELEE'
          : `${activeLoot.rolledSpec.falloffStart}m`;
        this.weaponRarityEl.innerHTML = `<span>${meta.label}</span><span>PWR ${activeLoot.power} • RNG ${rangeTag}</span>`;
        if (activeLoot.perks.length > 0) {
          this.weaponPerksEl.style.display = 'flex';
          this.weaponPerksEl.innerHTML = activeLoot.perks
            .map((p) => `<span class="hud-perk-tag">${PERK_SPECS[p].shortTag}</span>`)
            .join('');
        } else {
          this.weaponPerksEl.style.display = 'none';
        }
      } else {
        this.weaponCardEl.style.borderColor = '';
        this.weaponRarityEl.style.display = 'none';
        this.weaponPerksEl.style.display = 'none';
      }
    }

    // 3-Slot Destiny Loadout Strip (Ship Mode) vs 11-Weapon Dev/Bakery Slot Strip
    const slotsParent = this.slotPips[0]?.parentElement;
    if (state.lootMode && state.loadout) {
      if (slotsParent) slotsParent.style.display = 'none';
      this.loadoutStripEl.style.display = 'flex';
      const lKey = `${state.activeLoadoutSlot ?? 0}|${state.backpackCount ?? 0}|${state.loadout
        .map((i) => (i ? `${i.uid}:${i.rarity}` : '-'))
        .join('|')}`;
      if (this.lastLoadoutKey !== lKey) {
        this.lastLoadoutKey = lKey;
        const slotsHtml = state.loadout
          .map((item, idx) => {
            const active = idx === (state.activeLoadoutSlot ?? 0) && Boolean(item);
            if (!item) {
              return `<div class="loadout-pip empty"><span class="lp-key">${idx + 1}</span><span class="lp-name">EMPTY</span></div>`;
            }
            const meta = RARITY_META[item.rarity];
            return `<div class="loadout-pip ${active ? 'active' : ''}" style="border-left:4px solid ${meta.css};"><span class="lp-key">${idx + 1}</span><span class="lp-name">${item.rolledSpec.shortName}</span><span class="lp-pwr" style="color:${meta.css}">${item.power}</span></div>`;
          })
          .join('');
        const bagHint = `<div class="loadout-bag-pill"><span class="kbd">I</span> GEAR (${state.backpackCount ?? 0})</div>`;
        this.loadoutStripEl.innerHTML = slotsHtml + bagHint;
      }
    } else {
      this.loadoutStripEl.style.display = 'none';
      if (slotsParent) {
        slotsParent.style.display = state.unlockedWeapons.size > 0 ? '' : 'none';
      }
      this.slotPips.forEach((pip, i) => {
        const id = WEAPON_ORDER[i];
        if (!id) return;
        pip.classList.toggle('unlocked', state.unlockedWeapons.has(id));
        pip.classList.toggle('active', state.weapon?.id === id);
      });
    }

    // Live Active Destiny Perk Buffs (Bottom-Left)
    const buffTags = state.activeBuffTags ?? [];
    const bKey = buffTags.join('|');
    if (this.lastBuffKey !== bKey) {
      this.lastBuffKey = bKey;
      if (buffTags.length > 0) {
        this.perkBuffStripEl.style.display = 'flex';
        this.perkBuffStripEl.innerHTML = buffTags
          .map((t) => `<div class="perk-buff-chip">✦ ${t}</div>`)
          .join('');
      } else {
        this.perkBuffStripEl.style.display = 'none';
      }
    }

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
