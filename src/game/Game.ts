import * as THREE from 'three';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { PostProcessing } from '../engine/PostProcessing';
import { InputManager } from '../engine/InputManager';
import { AudioEngine } from '../engine/AudioEngine';
import { createStylizedEnvMap } from '../engine/SpiderVerseShader';
import { assignRenderLayers, LAYER_DEFAULT, LAYER_SKIP_NORMAL } from '../engine/SceneOptimizer';
import { PlayerController } from './PlayerController';
import { WeaponSystem, WeaponSpec, WeaponId, WEAPON_ORDER } from './WeaponSystem';
import { computeRangeDamageMult, WEAPON_SPECS } from './WeaponTypes';
import { LootSystem, LootRarity, RARITY_META, MAX_LOADOUT_SLOTS } from './LootSystem';
import { prewarmSculptedHandTextures } from './SculptedChefHand';
import { prewarmSkinnedChefHandTextures } from './SkinnedChefHand';
import { BakeryPrologue, BakeryTimeOfDay, Interactable } from './BakeryPrologue';
import { AlienShipBuilder } from './AlienShipBuilder';
import { StrikeMechanics, type RelicKind } from './StrikeMechanics';
import { GrayboxWorld, GrayboxWing } from './GrayboxWorld';
import { EnemySystem, type EnemyType, type VignettePose } from './EnemySystem';
import { HUD, ChapterId } from './HUD';
import { TouchControls } from './TouchControls';
import { RECIPE_PAGES } from './NarrativeData';

type GameMode = 'title' | 'bakery' | 'ship' | 'graybox' | 'paused' | 'gameover' | 'victory';

export interface GrayboxDebugAPI {
  loadWing: (wing: GrayboxWing) => void;
  openAllDoors: () => void;
  setCameraPose: (pos: [number, number, number], lookAt: [number, number, number]) => void;
  teleportPlayer: (pos: [number, number, number], yaw?: number, pitch?: number) => void;
  getPlayerState: () => {
    position: [number, number, number];
    isGrounded: boolean;
    velocity: [number, number, number];
    wing: GrayboxWing;
  };
  getEnemyCount: () => number;
  getHudState: () => {
    touchLayout: boolean;
    visibleControls: string[];
  };
  getRenderMemory: () => {
    geometries: number;
    textures: number;
  };
}

export interface CampaignDebugAPI {
  getMode: () => GameMode;
  getState: () => {
    mode: GameMode;
    bakeryStage: BakeryPrologue['stage'];
    bakeryTimeOfDay: BakeryTimeOfDay;
    position: [number, number, number];
    velocity: [number, number, number];
    yaw: number;
    pitch: number;
    isGrounded: boolean;
    health: number;
    shield: number;
    superCharge: number;
    collectedPages: number[];
    unlockedWeapons: WeaponId[];
    currentWeapon: WeaponId | null;
    kills: number;
    cellCutsceneActive: boolean;
    knifePartsFound: number;
    knifeAssembled: boolean;
    cellBroken: boolean;
    ventCut: boolean;
    cellEscaped: boolean;
    westCouplingActive: boolean;
    eastCouplingActive: boolean;
    northDoorOpen: boolean;
    bossTriggered: boolean;
    escapeUnlocked: boolean;
    detentionGateOpen: boolean;
    detentionPylonsDestroyed: number;
    cargoGateOpen: boolean;
    cargoOrbsDunked: number;
    carriedRelic: RelicKind | null;
    westOverclockActive: boolean;
    eastSyncActive: boolean;
    bossShieldActive: boolean;
    bossShieldBrokenCount: number;
  };
  skipCellCutscene: () => void;
  setCellCutsceneTime: (t: number) => void;
  teleportPlayer: (pos: [number, number, number], yaw?: number, pitch?: number) => void;
  unlockAllWeapons: () => void;
  equipWeapon: (id: WeaponId) => boolean;
  getUnlockedWeapons: () => WeaponId[];
  getWeaponCount: () => number;
  triggerInteract: () => boolean;
  throwCarriedRelic: () => boolean;
  damageStrikeTarget: (id: string, amount: number) => boolean;
  getStrikeTargets: () => Array<{
    id: string;
    role: string;
    alive: boolean;
    hp: number;
    position: [number, number, number];
  }>;
  getLootState: () => {
    loadoutSize: number;
    activeSlot: number;
    loadout: Array<{ uid: string; weaponId: WeaponId; rarity: LootRarity; power: number; perks: string[]; damage: number; falloffStart: number; falloffEnd: number } | null>;
    inventory: Array<{ uid: string; weaponId: WeaponId; rarity: LootRarity; power: number; perks: string[]; damage: number; falloffStart: number; falloffEnd: number }>;
    engramsInWorld: number;
    shards: number;
    shipFloorWeaponPickups: number;
    lastShotDistance: number;
    lastShotFalloffMult: number;
    inventoryOpen: boolean;
  };
  spawnTestEngram: (pos: [number, number, number], weaponId?: WeaponId, rarity?: LootRarity) => boolean;
  selectLoadoutSlot: (slotIdx: number) => boolean;
  equipFromInventory: (uid: string, slotIdx: number) => boolean;
  dismantleFromInventory: (uid: string) => boolean;
  toggleInventory: () => boolean;
  getInspector3DState: () => { yaw: number; pitch: number; zoom: number; weaponId: WeaponId | null; rarity: LootRarity };
  orbitInspector3D: (dx: number, dy: number) => void;
  setFullInspectMode: (expanded: boolean) => void;
  computeRangeFalloff: (weaponId: WeaponId, distMeters: number, isAds?: boolean) => number;
  openAllDoors: () => void;
  getEnemyCount: () => number;
  getBossState: () => {
    exists: boolean;
    alive: boolean;
    hp: number;
    maxHp: number;
    phase: number;
    position: [number, number, number] | null;
  };
  triggerVictoryCheck: () => {
    victory: boolean;
    mode: GameMode;
    pages: number;
    kills: number;
  };
  setBakeryTimeOfDay: (phase: BakeryTimeOfDay) => void;
  debugShowcaseCustomer: () => void;
  debugShowcaseNightCleanup: () => void;
}

export interface AnimDebugAPI {
  equip: (id: WeaponId | null) => void;
  trigger: (action: 'idle' | 'fire' | 'heavy' | 'reload' | 'grab' | 'flour_rub' | 'ads_on' | 'ads_off') => void;
  step: (dt: number, sprint?: boolean, slide?: boolean) => void;
  setFreezeLoop: (frozen: boolean) => void;
  renderNow: () => void;
}

export interface EnemyAuditAPI {
  enterShip: () => void;
  clearEnemies: () => void;
  spawnEnemy: (type: EnemyType, pos: [number, number, number], vignette?: VignettePose) => string;
  setEnemyPose: (
    id: string,
    opts: {
      alerted?: boolean;
      frosted?: number;
      burn?: number;
      flinch?: number;
      bossPhase?: number;
      triggerTelegraph?: boolean;
      triggerStagger?: boolean;
      triggerCloak?: boolean;
      aiState?: string;
      telegraphTimer?: number;
      telegraphDuration?: number;
      bossAttackKind?: string;
      chargeTimer?: number;
      lockPos?: [number, number, number];
    }
  ) => void;
  damageEnemy: (id: string, part: 'head' | 'body' | 'shield', amount: number, weaponId?: WeaponId) => void;
  getAiTelemetry: () => {
    telegraphCancelledByStaggerCount: number;
    bruteFrontalShieldBlocks: number;
    bruteFlankBypassHits: number;
    trooperLoSChecksBlocked: number;
    stalkerUncloakRanges: number[];
    telegraphDurationsMs: Record<string, number[]>;
    bossAttacksByPhase: Record<number, number>;
  };
  stepEnemies: (dt: number, playerPos?: [number, number, number]) => void;
  getEnemiesSnapshot: () => Array<{
    id: string;
    type: EnemyType;
    alive: boolean;
    alerted: boolean;
    hp: number;
    maxHp: number;
    position: [number, number, number];
    yaw: number;
    bossPhase: number;
    aiState: string;
    telegraphProgress: number;
    staggerTimer: number;
    frostedTimer: number;
    burnTimer: number;
  }>;
  getProjectileCount: () => number;
  getShockwaveCount: () => number;
  setStudioLight: (enabled: boolean, focus?: [number, number, number]) => void;
  setCamera: (pos: [number, number, number], lookAt: [number, number, number], fov?: number) => void;
  renderNow: () => void;
}

export interface PerfAuditAPI {
  loadBakery: (phase?: BakeryTimeOfDay) => { loadMs: number };
  loadShip: () => { loadMs: number };
  spawnBridgeBoss: () => void;
  setView: (pos: [number, number, number], yaw: number, pitch?: number, weapon?: WeaponId | null) => void;
  measureFrames: (count: number) => {
    callsPerFrame: number;
    trianglesPerFrame: number;
    geometries: number;
    textures: number;
    programs: number;
    visibleMeshes: number;
    shadowCasters: number;
    cpuUpdateMsAvg: number;
    renderMsAvg: number;
    totalMsP50: number;
    totalMsP95: number;
    fpsApprox: number;
  };
  setHudHidden: (hidden: boolean) => void;
}

declare global {
  interface Window {
    __YYB_GRAYBOX__?: GrayboxDebugAPI;
    __YYB_CAMPAIGN__?: CampaignDebugAPI;
    __YYB_ANIM__?: AnimDebugAPI;
    __YYB_ENEMY_AUDIT__?: EnemyAuditAPI;
    __YYB_PERF__?: PerfAuditAPI;
  }
}

export class Game {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private post: PostProcessing;
  private physics: PhysicsWorld;
  private input: InputManager;
  private audio: AudioEngine;
  private player: PlayerController;
  private weapons: WeaponSystem;
  private bakery: BakeryPrologue;
  private ship: AlienShipBuilder;
  private strike: StrikeMechanics;
  private loot: LootSystem;
  private graybox: GrayboxWorld;
  private lastShotDistance = 0;
  private lastShotFalloffMult = 1.0;
  private enemies: EnemySystem;
  private readonly _playerFwd = new THREE.Vector3(0, 0, -1);
  private hud: HUD;
  private touchControls: TouchControls;

  private mode: GameMode = 'title';
  private previousActiveMode: 'bakery' | 'ship' | 'graybox' = 'bakery';
  private grayboxWing: GrayboxWing = 'bakery';
  private grayboxCameraOverride = false;
  private bootMode: 'normal' | 'graybox' | 'dev' = 'normal';
  private bootWing: GrayboxWing = 'bakery';
  private collectedPages = new Set<number>();
  private kills = 0;
  private lastCheckpoint = new THREE.Vector3(0, 0.2, 1.2);
  private lastCheckpointYaw = 0;

  private raycaster = new THREE.Raycaster();
  private boomerangPassHits = new Map<number, Set<string>>();
  private activeLootUid: string | null = null;
  private lootAmmoByUid = new Map<string, number>();
  private lastTime = performance.now();
  private physicsAccum = 0;
  private hitstopTimer = 0;
  private titleOrbitAngle = 0;
  private wakeUpFade = 0;
  private strikeFlashAlpha = 0;
  private strikeFlashColor = '#e8d6ff';
  private suppressFireUntilRelease = false;
  private cellCutsceneActive = false;
  private cellCutsceneTimer = 0;
  private cellCutsceneBeat = 0;
  private cellCutsceneClangPlayed = false;
  private readonly cellCutsceneDuration = 10.8;
  private animFreezeLoop = false;
  private warmEnvMap!: THREE.Texture;
  private shipEnvMap: THREE.Texture | null = null;
  private bootTimings: Record<string, number> = {};

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.canvas = canvas;

    const tBoot0 = performance.now();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.bootTimings.rendererMs = Number((performance.now() - tBoot0).toFixed(1));

    const tEnv0 = performance.now();
    this.warmEnvMap = createStylizedEnvMap(this.renderer, true);
    this.bootTimings.warmEnvMs = Number((performance.now() - tEnv0).toFixed(1));

    this.scene = new THREE.Scene();
    this.scene.environment = this.warmEnvMap;
    this.scene.background = new THREE.Color(0x0c091c);
    // Depth-driven volumetric fog runs in PostProcessing.ts in linear HDR!
    this.scene.fog = null;

    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.045, 460);
    this.scene.add(this.camera);
    // Allow weapon & crosshair raycasts to hit BOTH Layer 0 (enemies/world) AND Layer 1 (Strike Pylon / Boss Shield Drone hitProxies)!
    this.raycaster.layers.enable(LAYER_DEFAULT);
    this.raycaster.layers.enable(LAYER_SKIP_NORMAL);

    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    this.bootMode = modeParam === 'graybox' ? 'graybox' : modeParam === 'dev' ? 'dev' : 'normal';
    this.bootWing = params.get('wing') === 'ship' ? 'ship' : 'bakery';
    const urlTouch = params.get('touch') === '1';

    this.post = new PostProcessing(this.renderer, this.scene, this.camera);
    this.physics = new PhysicsWorld();
    this.input = new InputManager(canvas);
    if (urlTouch) {
      this.input.touchMode = true;
    }
    this.audio = new AudioEngine();
    this.player = new PlayerController(this.camera, this.physics, this.audio);

    this.hud = new HUD(
      hudRoot,
      {
        onStartChapter: (ch) => this.startChapter(ch),
        onStartGraybox: (wing) => this.startGraybox(wing ?? 'ship'),
        onSwitchGrayboxWing: () => this.switchGrayboxWing(),
        onResume: () => this.resumeGame(),
        onReturnToTitle: () => this.returnToTitle(),
        onOpenInventory: () => this.toggleInventory(),
        onRespawn: () => this.respawnAtCheckpoint(),
        onCloseRecipeBook: () => this.toggleRecipeBook(),
        onCloseInventory: () => this.toggleInventory(),
        onSelectLoadoutSlot: (slotIdx) => {
          this.loot.selectSlot(slotIdx);
        },
        onEquipFromInventory: (uid, slotIdx) => {
          if (this.loot.equipFromInventory(uid, slotIdx)) {
            this.audio.playPickup(false);
          }
        },
        onDismantleFromInventory: (uid) => {
          const res = this.loot.dismantleFromInventory(uid);
          if (res.dismantled) {
            this.audio.playMetalClang();
            this.player.addSuperCharge(6);
            this.hud.showToast(`DISMANTLED FOR +${res.shardsGained} CULINARY SHARDS`);
          }
        },
        onToggleTouch: (enabled) => {
          this.input.touchMode = enabled;
          if (!enabled) this.input.touchActive = false;
          this.hud.setTouchLayout(enabled);
          this.touchControls.setVisible(
            !this.cellCutsceneActive &&
              (this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox')
          );
        },
        onSensitivityChange: (sens) => {
          this.input.sensitivity = sens;
        },
        onVolumeChange: (vol) => {
          this.audio.setVolume(vol);
        },
        onSkipCutscene: () => this.endCellCutscene(false),
      },
      this.input.touchMode
    );

    this.touchControls = new TouchControls(hudRoot, this.input);
    this.hud.setTouchLayout(this.input.touchMode);
    this.touchControls.onPausePress = () => this.pauseGame();
    this.touchControls.onBookPress = () => this.toggleRecipeBook();
    this.touchControls.onInventoryPress = () => this.toggleInventory();
    this.touchControls.onWeaponCycle = () => {
      if (this.mode === 'ship') {
        this.loot.cycleSlot(1);
      } else {
        this.weapons.cycleWeapon(1);
      }
    };

    this.loot = new LootSystem({
      onEngramDropped: (drop) => {
        this.audio.playEngramDrop(RARITY_META[drop.item.rarity].tier);
      },
      onEngramCollected: (item, autoEquippedSlot) => {
        this.audio.playEngramPickup(RARITY_META[item.rarity].tier);
        this.hud.showLootFeedDrop(item, autoEquippedSlot);
        if (autoEquippedSlot !== null && (!this.loot.getActiveItem() || this.loot.activeSlot === autoEquippedSlot || this.weapons.currentId === null)) {
          this.loot.activeSlot = autoEquippedSlot;
          this.syncActiveLootWeapon(true);
        }
        this.syncLootHudSnapshot();
      },
      onLoadoutChanged: () => {
        this.syncActiveLootWeapon(false);
        this.syncLootHudSnapshot();
      },
    });

    this.weapons = new WeaponSystem(this.scene, this.camera, this.physics, this.audio, {
      onWeaponFire: (spec, origin, dir, isHeavy) => this.handleWeaponFire(spec, origin, dir, isHeavy),
      onAreaAttack: (pos, radius, damage, source) => {
        const superMult = this.player.superActiveTimer > 0 ? 1.55 : 1.0;
        const activeSpec = this.weapons.getCurrentSpec();
        const ammoRatio = activeSpec && activeSpec.magSize > 0 ? this.weapons.ammo[activeSpec.id] / activeSpec.magSize : 1.0;
        const perkMultFn = (isEliteOrBoss: boolean) =>
          this.mode === 'ship' && source !== 'grenade'
            ? this.loot.getActiveDamageBonusMult({ isEliteOrBoss, ammoRatio })
            : 1.0;
        if (this.mode === 'bakery' && this.bakery.stage === 'dev_range') {
          const targetHits = this.bakery.queryDevTargetsInRadius(pos, radius);
          for (const hitPos of targetHits) {
            this.hud.showHitmarker(false, false);
            this.hud.spawnDamageNumber(Math.round(damage * superMult), false, hitPos, this.camera);
          }
        } else {
          this.enemies.applyAreaDamage(pos, radius, damage * superMult, source, perkMultFn);
          if (this.mode === 'ship') {
            for (const proxy of this.strike.getShootableTargets()) {
              const targetPos = proxy.getWorldPosition(new THREE.Vector3());
              if (targetPos.distanceTo(pos) <= radius + 1.4) {
                this.strike.damageTarget(
                  proxy.userData.strikeTargetId as string,
                  damage * superMult * perkMultFn(true),
                  targetPos
                );
              }
            }
          }
          if (!(this.mode === 'ship' && this.player.position.z > 6.0 && !this.ship.cellEscaped)) {
            this.enemies.alertSound(pos, 26);
          }
        }
        const shake = source === 'grenade' ? 0.2 : source === 'rollingpin' ? 0.18 : source === 'siphon' ? 0.12 : 0.08;
        this.player.screenShake = Math.min(0.42, this.player.screenShake + shake);
        if (source === 'rollingpin') {
          this.hud.showToast('GRAVITY SLAM!');
        } else if (source === 'steam') {
          this.hud.showToast('PRESSURIZED STEAM PURGE!');
        }
      },
      onBoomerangSweep: (prevPos, nextPos, damage, passId) => {
        let hitSet = this.boomerangPassHits.get(passId);
        if (!hitSet) {
          while (this.boomerangPassHits.size >= 16) {
            const firstKey = this.boomerangPassHits.keys().next().value;
            if (firstKey === undefined) break;
            this.boomerangPassHits.delete(firstKey);
          }
          hitSet = new Set<string>();
          this.boomerangPassHits.set(passId, hitSet);
        }
        const superMult = this.player.superActiveTimer > 0 ? 1.55 : 1.0;
        const perkMultFn = (isEliteOrBoss: boolean) =>
          this.mode === 'ship' ? this.loot.getActiveDamageBonusMult({ isEliteOrBoss, ammoRatio: 1.0 }) : 1.0;
        if (this.mode === 'bakery' && this.bakery.stage === 'dev_range') {
          const mid = prevPos.clone().add(nextPos).multiplyScalar(0.5);
          const targetHits = this.bakery.queryDevTargetHitsInRadius(mid, 0.9);
          for (const hit of targetHits) {
            const key = `dev_${hit.idx}`;
            if (!hitSet.has(key)) {
              hitSet.add(key);
              this.hud.showHitmarker(true, false);
              this.hud.spawnDamageNumber(Math.round(damage * superMult), true, hit.pos, this.camera);
            }
          }
        } else {
          this.enemies.damageAlongSegment(prevPos, nextPos, damage * superMult, 'boomerang', hitSet, perkMultFn);
          if (this.mode === 'ship') {
            const seg = nextPos.clone().sub(prevPos);
            const segLenSq = Math.max(1e-6, seg.lengthSq());
            for (const proxy of this.strike.getShootableTargets()) {
              const targetId = proxy.userData.strikeTargetId as string;
              const hitKey = `strike_${targetId}`;
              if (hitSet.has(hitKey)) continue;
              const tPos = proxy.getWorldPosition(new THREE.Vector3());
              const t = THREE.MathUtils.clamp(tPos.clone().sub(prevPos).dot(seg) / segLenSq, 0, 1);
              const closestPt = prevPos.clone().addScaledVector(seg, t);
              const hitRad = proxy.userData.strikeTargetRole === 'boss_drone' ? 1.65 : 1.35;
              if (closestPt.distanceTo(tPos) <= hitRad) {
                hitSet.add(hitKey);
                this.strike.damageTarget(targetId, damage * superMult * perkMultFn(true), closestPt);
              }
            }
          }
        }
      },
      queryEnemyHit: (pos, radius) => {
        if (this.mode === 'bakery' && this.bakery.stage === 'dev_range') {
          return this.bakery.queryDevTargetsInRadius(pos, radius).length > 0;
        }
        if (this.enemies.findNearestEnemyHit(pos, radius)) return true;
        if (this.mode === 'ship') {
          for (const proxy of this.strike.getShootableTargets()) {
            const tPos = proxy.getWorldPosition(new THREE.Vector3());
            const hitRad = proxy.userData.strikeTargetRole === 'boss_drone' ? radius + 1.45 : radius + 1.15;
            if (tPos.distanceTo(pos) <= hitRad) return true;
          }
        }
        return false;
      },
      onComicPopup: (text, pos, color) => this.hud.spawnComicPopup(text, pos, this.camera, color),
      onSelectLoadoutSlot: (slotIdx) => {
        this.loot.selectSlot(slotIdx);
      },
      onCycleLoadout: (dir) => {
        this.loot.cycleSlot(dir);
      },
      onReloadComplete: () => {
        if (this.mode === 'ship' && this.loot.onReloadCompleted()) {
          this.hud.showToast('DOUBLE BATCH ACTIVE (+28% DMG • 5s)!', 2.0);
        }
      },
    });
    prewarmSculptedHandTextures(this.renderer);
    prewarmSkinnedChefHandTextures(this.renderer);

    this.bakery = new BakeryPrologue({
      onSubtitle: (s, t, d) => this.hud.showSubtitle(s, t, d),
      onObjective: (o, wp, lbl) => this.hud.setObjective(o, wp, lbl),
      onToast: (m) => this.hud.showToast(m),
      onUnlockTool: (tool) => this.weapons.unlockWeapon(tool, true),
      onZoneChange: (zoneTitle) => this.hud.setZone(zoneTitle),
      onComicPopup: (text, pos, color) => this.hud.spawnComicPopup(text, pos, this.camera, color),
      onDevPickupWeapon: (tool) => {
        this.weapons.unlockWeapon(tool, true);
        this.audio.playPickup(true);
        const spec = this.weapons.getCurrentSpec();
        this.hud.showToast(`EQUIPPED: ${spec ? spec.name.toUpperCase() : tool.toUpperCase()}`);
      },
      onDevUnlockAll: () => {
        for (const id of WEAPON_ORDER) {
          this.weapons.unlockWeapon(id, false);
        }
        this.weapons.equip('frosting');
        this.audio.playPickup(true);
        this.hud.showToast('ALL 11 WEAPONS UNLOCKED! USE 1-9 / 0 / - OR SWAP');
      },
      onDevEquipBareHands: () => {
        this.weapons.clearAllUnlocked();
        this.audio.playPickup(false);
        this.hud.showToast('WEAPONS HOLSTERED — BARE CHEF HANDS');
      },
      onBakingSuccess: () => this.audio.playBakingChime(),
      onAbductionStart: () => {
        this.audio.setMood('abduction');
        this.audio.playAbductionBeam();
      },
      onAbductionComplete: () => {
        this.wakeUpFade = 1.0;
        this.loadShipWorld('detention');
      },
    });

    this.ship = new AlienShipBuilder({
      onPickupWeapon: (id) => this.handleWeaponPickup(id),
      onPickupPage: (pageId) => this.handlePagePickup(pageId),
      onPickupMedkit: () => {
        this.player.heal(45);
        this.audio.playPickup(false);
        this.hud.showToast('FRESH CROISSANT! +45 HP');
      },
      onCellBreakout: (method) => {
        this.audio.playDoorOpen();
        if (method === 'vent') {
          this.hud.showToast('WEST VENT GRATE BREACHED! CROUCH TO FLANK!');
          this.hud.showSubtitle(
            'CHEF',
            'Clean slice! Now crouch through this maintenance vent and ambush the Detention guards from the flank!',
            5.4
          );
        } else {
          this.hud.showToast('CELL FORCE-FIELD OVERLOADED!');
          // Loud front force-field overload immediately puts Detention guards on alert!
          this.enemies.alertSound(new THREE.Vector3(0, 0.5, 4.0), 18);
          this.hud.showSubtitle(
            'CHEF',
            'Force-field fried! Plasma Chef Knife in hand — let’s go get my recipes back!',
            5.2
          );
        }
        this.updateShipObjective();
      },
      onKnifePartCollected: (_part, count) => {
        this.audio.playPickup(false);
        if (count >= 3) {
          this.hud.showToast('ALL 3 KNIFE PARTS FOUND! REFORGE AT WORKBENCH!');
        }
        this.updateShipObjective();
      },
      onCraftChefKnife: () => {
        this.audio.playKnifeForge();
        const starterKnife = this.loot.ensureWeaponInLoadout('knife', 'common', true);
        this.weapons.unlockWeapon('knife', true, starterKnife.rolledSpec);
        this.hud.showLootFeedDrop(starterKnife, 0);
        this.hud.showToast("REFORGED: PLASMA CHEF'S KNIFE! [1]");
        this.hud.showSubtitle(
          'CHEF',
          "Back in business! STAB the Power Cell or SLICE the West Vent — then eliminate alien guards for Destiny Weapon Engrams!",
          5.8
        );
        this.updateShipObjective();
      },
      onCellHitEffect: (kind, isFinal, worldPos) => {
        this.audio.playPlasmaCut(isFinal);
        if (kind === 'vent' && isFinal) {
          this.audio.playMetalClang();
        }
        this.player.screenShake = Math.min(0.32, this.player.screenShake + (isFinal ? 0.16 : 0.08));
        this.hud.showHitmarker(isFinal, isFinal);
        if (!isFinal) {
          this.hud.spawnComicPopup(
            kind === 'lock' ? 'ZAP!' : 'SPARK!',
            worldPos.clone().add(new THREE.Vector3(0, 0.55, 0)),
            this.camera,
            '#ffae2b'
          );
        }
      },
      onCouplingActivated: (side, total) => {
        this.audio.playPickup(true);
        this.hud.showToast(`${side.toUpperCase()} POWER COUPLING ONLINE (${total}/2)`);
        if (total >= 2) {
          this.ship.unlockNorthDoor();
        }
        this.updateShipObjective();
      },
      onNorthDoorOpen: () => {
        this.audio.playDoorOpen();
        this.hud.showToast('ORBITAL PROMENADE BLAST DOOR OPEN!');
        this.hud.showSubtitle(
          'CHEF',
          'North Blast Door is open! Push up the Orbital Promenade to the Grand Galley Bridge!',
          4.8
        );
        this.updateShipObjective();
      },
      onEscapeShip: () => this.triggerVictory(),
      onSubtitle: (s, t, d) => this.hud.showSubtitle(s, t, d),
      onToast: (m) => this.hud.showToast(m),
    });

    this.strike = new StrikeMechanics({
      onSpawnEnemy: (type, pos) => {
        const spawned = this.enemies.spawn(type, pos, 36);
        spawned.alerted = true;
      },
      onAreaDamage: (center, radius, damage) => {
        this.enemies.applyAreaDamage(center, radius, damage, 'grenade');
        this.enemies.alertSound(center, 28);
      },
      queryEnemyHit: (pos, radius) => Boolean(this.enemies.findNearestEnemyHit(pos, radius)),
      onToast: (msg, dur) => this.hud.showToast(msg, dur),
      onSubtitle: (s, t, d) => this.hud.showSubtitle(s, t, d),
      onComicPopup: (text, pos, color) => this.hud.spawnComicPopup(text, pos, this.camera, color),
      onDamageNumber: (amt, crit, pos) => this.hud.spawnDamageNumber(amt, crit, pos, this.camera),
      onHitConfirm: (crit, kill) => {
        this.hud.showHitmarker(crit, kill);
        if (crit || kill) this.hitstopTimer = 0.024;
      },
      onRelicPickup: () => {
        this.audio.playRelicPickup();
        this.weapons.setViewmodelVisible(false);
      },
      onRelicDunk: () => {
        this.audio.playRelicDunk();
        this.weapons.setViewmodelVisible(true);
        this.player.screenShake = Math.min(0.42, this.player.screenShake + 0.24);
      },
      onRelicThrow: () => {
        this.audio.playRelicThrow();
        this.weapons.setViewmodelVisible(true);
        this.player.screenShake = Math.min(0.32, this.player.screenShake + 0.14);
      },
      onRelicExplode: () => {
        this.audio.playSourdoughExplosion();
        this.player.screenShake = Math.min(0.42, this.player.screenShake + 0.22);
      },
      onPylonShatter: (_pos, isFinal) => {
        this.audio.playPlasmaCut(isFinal);
        this.audio.playSourdoughExplosion();
        this.player.screenShake = Math.min(0.38, this.player.screenShake + 0.18);
      },
      onWestCouplingComplete: () => {
        this.ship.activateWestCouplingVisual();
        this.loot.spawnEngramAt(new THREE.Vector3(-74.5, 0.2, -118.5), { rarity: 'legendary', zoneDepth: 4 });
      },
      onEastCouplingComplete: () => {
        this.ship.activateEastCouplingVisual();
        this.loot.spawnEngramAt(new THREE.Vector3(74.5, 6.2, -112.5), { rarity: 'legendary', zoneDepth: 4 });
      },
      onGateOpened: (gate) => {
        this.audio.playDoorOpen();
        if (gate === 'detention') {
          this.loot.spawnEngramAt(new THREE.Vector3(0, 0.2, -14.0), { rarity: 'rare', zoneDepth: 2 });
        } else if (gate === 'cargo') {
          this.loot.spawnEngramAt(new THREE.Vector3(0, 0.2, -79.0), { rarity: 'legendary', zoneDepth: 3 });
        }
      },
      onBossShieldShattered: () => {
        this.audio.playShieldShatter();
        this.enemies.bossImmune = false;
        this.enemies.bossVulnerable = true;
        this.enemies.staggerBossFromShieldBreak();
        this.player.screenShake = Math.min(0.42, this.player.screenShake + 0.3);
      },
      onScreenFlash: (color, opacity) => {
        this.strikeFlashColor = color;
        this.strikeFlashAlpha = Math.max(this.strikeFlashAlpha, opacity);
        this.hud.setScreenFlash(color, this.strikeFlashAlpha);
      },
      onObjectiveDirty: () => {
        this.updateShipObjective();
      },
    });

    this.graybox = new GrayboxWorld({
      onPickupPage: (pageId) => this.handlePagePickup(pageId),
      onPickupMedkit: () => {
        this.player.heal(45);
        this.audio.playPickup(false);
        this.hud.showToast('FRESH CROISSANT! +45 HP');
      },
      onCellBreakout: () => {
        this.audio.playDoorOpen();
        this.hud.showToast('HOLDING CELL #4 BREACHED!');
        this.updateGrayboxStrikeObjective();
      },
      onCouplingActivated: (side, total) => {
        this.audio.playPickup(true);
        this.hud.showToast(`${side.toUpperCase()} POWER COUPLING ONLINE (${total}/2)`);
        if (total >= 2) {
          this.graybox.unlockNorthDoor();
        }
        this.updateGrayboxStrikeObjective();
      },
      onNorthDoorOpen: () => {
        this.audio.playDoorOpen();
        this.hud.showToast('ORBITAL PROMENADE BLAST DOOR OPEN!');
        this.hud.showSubtitle(
          'CHEF',
          'North Blast Door is open! Push up the Orbital Promenade to the Grand Galley Bridge!',
          4.8
        );
        this.updateGrayboxStrikeObjective();
      },
      onEscapeShip: () => this.triggerVictory(),
    });

    this.enemies = new EnemySystem(this.scene, this.audio, {
      onPlayerDamage: (amt) => {
        const died = this.player.takeDamage(amt);
        if (died) this.triggerGameOver();
      },
      onPlayerIncomingAttack: (origin, damage, _isProjectile) => {
        const shieldState = this.weapons.getShieldBlockState();
        if (shieldState.blocking) {
          const forward3D = this.camera.getWorldDirection(new THREE.Vector3());
          // Evaluate frontal guard cone in horizontal XZ plane so ground shockwaves and chest-level bolts block reliably!
          const fwdXZ = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
          const toAttackXZ = new THREE.Vector3(origin.x - this.player.position.x, 0, origin.z - this.player.position.z);
          const inFrontalCone = toAttackXZ.lengthSq() <= 0.04 || fwdXZ.dot(toAttackXZ.normalize()) >= 0.45;
          if (inFrontalCone) {
            if (shieldState.parrying) {
              if (!this.weapons.consumeShieldBlockCharge()) {
                this.audio.playWaffleBlock(true);
              }
              this.player.shield = Math.min(this.player.maxShield, this.player.shield + 25);
              this.hud.spawnComicPopup(
                'PARRIED! 2.2x',
                this.player.getEyePosition().addScaledVector(forward3D, 1.4),
                this.camera,
                '#2cf4e6'
              );
              return {
                finalDamage: 0,
                parried: true,
                reflectDir: forward3D,
              };
            }
            if (this.weapons.consumeShieldBlockCharge()) {
              this.hud.spawnComicPopup(
                'BLOCKED!',
                this.player.getEyePosition().addScaledVector(forward3D, 1.4),
                this.camera,
                '#ffae2b'
              );
              return {
                finalDamage: damage * 0.15,
                parried: false,
              };
            }
          }
        }
        return { finalDamage: damage, parried: false };
      },
      castWorldRay: (origin, dir, maxDist) => this.physics.castWorldRay(origin, dir, maxDist, this.player.collider),
      isZoneVisible: (x, z) => (this.mode === 'ship' ? this.ship.isPointInVisibleZone(x, z) : true),
      onEnemyKilled: (e, wasCrit = false) => {
        this.kills++;
        this.player.addSuperCharge(e.type === 'boss' ? 100 : e.type === 'brute' ? 24 : 15);
        if (this.mode === 'ship') {
          const perkFx = this.loot.onWeaponKill(wasCrit);
          // Immediately refresh reloadSpeedMult so last-bullet Outlaw auto-reloads get the buff on the same frame!
          this.weapons.reloadSpeedMult = this.loot.getReloadSpeedMult();
          if (perkFx.refillFraction > 0) {
            this.weapons.refillAmmoFraction(perkFx.refillFraction);
          }
          if (perkFx.grenadeRefundFraction > 0) {
            this.player.grenadeCooldown = Math.max(
              0,
              this.player.grenadeCooldown - this.player.grenadeMaxCooldown * perkFx.grenadeRefundFraction
            );
          }
          if (perkFx.superBonus > 0) {
            this.player.addSuperCharge(perkFx.superBonus);
          }
          if (perkFx.healHp > 0) {
            this.player.heal(perkFx.healHp);
          }
          if (perkFx.healShield > 0) {
            this.player.shield = Math.min(this.player.maxShield, this.player.shield + perkFx.healShield);
          }
          if (perkFx.triggerDragonfly) {
            const blastPos = e.position.clone().add(new THREE.Vector3(0, 1.1, 0));
            this.enemies.applyAreaDamage(blastPos, 4.5, 85, 'grenade');
            this.audio.playSourdoughExplosion();
            this.hud.spawnComicPopup('SUGAR RUSH!!', blastPos.clone().add(new THREE.Vector3(0, 0.8, 0)), this.camera, '#ffcb3d');
          } else if (perkFx.triggeredLabels.length > 0) {
            this.hud.spawnComicPopup(
              perkFx.triggeredLabels[0],
              e.position.clone().add(new THREE.Vector3(0, 1.8, 0)),
              this.camera,
              '#4ef6ff'
            );
          }
          // Roll & drop a glowing 3D Destiny Engram from the defeated alien!
          this.loot.handleEnemyDeathDrop(e.type, e.position, this.getShipZoneDepth());
        }
      },
      onBossPhase2: (pos) => {
        if (this.mode === 'ship') {
          this.strike.activateBossShield(pos);
          this.enemies.bossImmune = true;
        }
      },
      onBossDefeated: (pos) => {
        this.hitstopTimer = 0.08;
        if (this.mode === 'ship' && this.strike.bossShieldActive) {
          this.strike.shatterBossShield(pos);
        }
        if (this.mode === 'graybox') {
          this.graybox.spawnPagePickup(7, pos.clone().add(new THREE.Vector3(0, 1.3, 0)));
          this.graybox.unlockEscapePod();
          this.hud.showToast('OVERLORD GORDON-X9 DEFEATED!');
          this.hud.setObjective(
            'Grab Page #7 & board the Escape Shuttle in NE Hangar [E]',
            new THREE.Vector3(18, 4.5, -239.2),
            'ESCAPE SHUTTLE'
          );
          return;
        }
        this.ship.spawnPagePickup(7, new THREE.Vector3(pos.x, Math.min(pos.y + 1.0, 4.2), pos.z));
        this.ship.unlockEscape();
        this.audio.setMood('horror');
        this.hud.showToast('OVERLORD GORDON-X9 DEFEATED!');
        this.hud.showSubtitle(
          'CHEF',
          'BOOM! Order up, Gordon! Grab Grandmother’s Sourdough Page #7 and hit the Escape Shuttle!',
          6.5
        );
        this.hud.setObjective(
          'Grab Page #7 & board the Escape Shuttle in East Hangar [E]',
          new THREE.Vector3(24.5, 4.5, -228.0),
          'ESCAPE SHUTTLE'
        );
      },
      onSubtitle: (s, t, d) => this.hud.showSubtitle(s, t, d),
      onComicPopup: (text, pos, color) => this.hud.spawnComicPopup(text, pos, this.camera, color),
      onDamageNumber: (amt, crit, pos) => this.hud.spawnDamageNumber(amt, crit, pos, this.camera),
      onHitConfirm: (crit, kill) => {
        this.hud.showHitmarker(crit, kill);
        if (crit || kill) this.hitstopTimer = 0.025;
      },
    });

    this.input.onPointerLockChange = (locked) => {
      if (
        !locked &&
        !this.input.touchMode &&
        (this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox') &&
        !this.hud.isRecipeBookOpen &&
        !this.hud.isInventoryOpen
      ) {
        this.pauseGame();
      }
    };

    this.input.onCanvasClickRequestLock = () => {
      if (
        (this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox') &&
        !this.hud.isRecipeBookOpen &&
        !this.hud.isInventoryOpen
      ) {
        this.input.requestLock();
      }
    };

    this.installGrayboxDebugApi();
    this.installCampaignDebugApi();
    window.addEventListener('resize', () => this.onResize());
  }

  private installCampaignDebugApi(): void {
    window.__YYB_CAMPAIGN__ = {
      getMode: () => this.mode,
      getState: () => ({
        mode: this.mode,
        bakeryStage: this.bakery.stage,
        bakeryTimeOfDay: this.bakery.timeOfDay,
        position: [this.player.position.x, this.player.position.y, this.player.position.z],
        velocity: [this.player.velocity.x, this.player.velocity.y, this.player.velocity.z],
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        isGrounded: this.player.isGrounded,
        health: this.player.health,
        shield: this.player.shield,
        superCharge: this.player.superCharge,
        collectedPages: Array.from(this.collectedPages).sort((a, b) => a - b),
        unlockedWeapons: WEAPON_ORDER.filter((w) => this.weapons.unlocked.has(w)),
        currentWeapon: this.weapons.currentId,
        kills: this.kills,
        cellCutsceneActive: this.cellCutsceneActive,
        knifePartsFound: this.ship.knifePartsCollected.size,
        knifeAssembled: this.ship.knifeAssembled,
        cellBroken: this.ship.cellBroken,
        ventCut: this.ship.ventCut,
        cellEscaped: this.ship.cellEscaped,
        westCouplingActive: this.ship.westCouplingActive,
        eastCouplingActive: this.ship.eastCouplingActive,
        northDoorOpen: this.ship.northDoorOpen,
        bossTriggered: this.ship.bossTriggered,
        escapeUnlocked: this.ship.escapeUnlocked,
        detentionGateOpen: this.strike.detentionGateOpen,
        detentionPylonsDestroyed: this.strike.detentionPylonsDestroyed,
        cargoGateOpen: this.strike.cargoGateOpen,
        cargoOrbsDunked: this.strike.cargoOrbsDunked,
        carriedRelic: this.strike.carriedRelic ? this.strike.carriedRelic.kind : null,
        westOverclockActive: this.strike.westOverclockActive,
        eastSyncActive: this.strike.eastSyncActive,
        bossShieldActive: this.strike.bossShieldActive,
        bossShieldBrokenCount: this.strike.bossShieldBrokenCount,
      }),
      skipCellCutscene: () => this.endCellCutscene(true),
      setCellCutsceneTime: (t: number) => {
        if (!this.cellCutsceneActive) {
          this.startCellCutscene();
        }
        this.cellCutsceneTimer = Math.max(0, Math.min(this.cellCutsceneDuration - 0.05, t));
        this.updateCellCutsceneFrame(0);
      },
      teleportPlayer: (pos: [number, number, number], yaw = 0, pitch = 0) => {
        this.player.teleport(new THREE.Vector3(pos[0], pos[1], pos[2]), yaw);
        this.player.pitch = pitch;
        this.camera.position.set(pos[0], pos[1] + 1.62, pos[2]);
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.set(pitch, yaw, 0);
      },
      unlockAllWeapons: () => {
        if (this.mode === 'ship') {
          const keep = this.weapons.currentId ?? 'knife';
          // Put knife, frosting, torch into the 3 active Destiny Loadout slots, and the remaining 8 rolled weapons in Backpack!
          this.loot.loadout = [
            this.loot.rollWeapon('knife', 'uncommon', 2),
            this.loot.rollWeapon('frosting', 'rare', 3),
            this.loot.rollWeapon('torch', 'legendary', 4),
          ];
          this.loot.inventory = WEAPON_ORDER.filter((w) => w !== 'knife' && w !== 'frosting' && w !== 'torch').map(
            (w, idx) => this.loot.rollWeapon(w, idx % 3 === 0 ? 'exotic' : idx % 2 === 0 ? 'legendary' : 'rare', 4)
          );
          this.loot.sortInventory();
          const keepSlot = this.loot.loadout.findIndex((i) => i?.weaponId === keep);
          this.loot.activeSlot = keepSlot >= 0 ? keepSlot : 0;
          this.syncActiveLootWeapon(true);
          this.syncLootHudSnapshot();
          return;
        }
        const keep = this.weapons.currentId ?? 'knife';
        for (const w of WEAPON_ORDER) {
          this.weapons.unlockWeapon(w, false);
        }
        this.weapons.equip(keep);
      },
      equipWeapon: (id: WeaponId) => {
        if (this.mode === 'ship') {
          // Check active 3-slot loadout first, then backpack inventory!
          const lIdx = this.loot.loadout.findIndex((i) => i?.weaponId === id);
          if (lIdx !== -1) {
            this.loot.selectSlot(lIdx);
            return this.weapons.currentId === id;
          }
          const invItem = this.loot.inventory.find((i) => i.weaponId === id);
          if (invItem) {
            this.loot.equipFromInventory(invItem.uid, this.loot.activeSlot);
            return this.weapons.currentId === id;
          }
          return false;
        }
        if (!this.weapons.unlocked.has(id)) return false;
        this.weapons.equip(id);
        return this.weapons.currentId === id;
      },
      getUnlockedWeapons: () => {
        if (this.mode === 'ship') {
          const owned = new Set<WeaponId>();
          for (const item of this.loot.loadout) if (item) owned.add(item.weaponId);
          for (const item of this.loot.inventory) owned.add(item.weaponId);
          return WEAPON_ORDER.filter((w) => owned.has(w));
        }
        return WEAPON_ORDER.filter((w) => this.weapons.unlocked.has(w));
      },
      getWeaponCount: () => {
        if (this.mode === 'ship') {
          const owned = new Set<WeaponId>();
          for (const item of this.loot.loadout) if (item) owned.add(item.weaponId);
          for (const item of this.loot.inventory) owned.add(item.weaponId);
          return owned.size;
        }
        return this.weapons.unlocked.size;
      },
      triggerInteract: () => {
        const closest = this.findClosestInteractable();
        if (!closest) return false;
        this.weapons.triggerBareHandAction('grab');
        closest.onInteract();
        return true;
      },
      throwCarriedRelic: () => {
        if (!this.strike.carriedRelic) return false;
        return this.strike.throwCarriedRelic(this.player.getEyePosition(), this.player.getForward());
      },
      damageStrikeTarget: (id: string, amount: number) => {
        const proxy = this.strike.getShootableTargets().find((m) => m.userData.strikeTargetId === id);
        if (!proxy) return false;
        const pos = proxy.getWorldPosition(new THREE.Vector3());
        return this.strike.damageTarget(id, amount, pos);
      },
      getStrikeTargets: () =>
        this.strike.getShootableTargets().map((m) => {
          const p = m.getWorldPosition(new THREE.Vector3());
          return {
            id: m.userData.strikeTargetId as string,
            role: (m.userData.strikeTargetRole as string) ?? 'unknown',
            alive: true,
            hp: (m.userData.strikeTargetHp as number) ?? 0,
            position: [p.x, p.y, p.z] as [number, number, number],
          };
        }),
      getLootState: () => {
        const fmt = (i: ReturnType<LootSystem['getActiveItem']>) =>
          i
            ? {
                uid: i.uid,
                weaponId: i.weaponId,
                rarity: i.rarity,
                power: i.power,
                perks: [...i.perks],
                damage: i.rolledSpec.damage,
                falloffStart: i.rolledSpec.falloffStart,
                falloffEnd: i.rolledSpec.falloffEnd,
              }
            : null;
        return {
          loadoutSize: MAX_LOADOUT_SLOTS,
          activeSlot: this.loot.activeSlot,
          loadout: this.loot.loadout.map((i) => fmt(i)),
          inventory: this.loot.inventory.map((i) => fmt(i)!),
          engramsInWorld: this.loot.engrams.length,
          shards: this.loot.shards,
          shipFloorWeaponPickups: this.ship.pickups.filter((p) => p.kind === 'weapon').length,
          lastShotDistance: this.lastShotDistance,
          lastShotFalloffMult: this.lastShotFalloffMult,
          inventoryOpen: this.hud.isInventoryOpen,
        };
      },
      spawnTestEngram: (pos, weaponId, rarity) => {
        return Boolean(
          this.loot.spawnEngramAt(new THREE.Vector3(pos[0], pos[1], pos[2]), {
            weaponId,
            rarity,
            zoneDepth: this.getShipZoneDepth(),
          })
        );
      },
      selectLoadoutSlot: (slotIdx) => Boolean(this.loot.selectSlot(slotIdx)),
      equipFromInventory: (uid, slotIdx) => this.loot.equipFromInventory(uid, slotIdx),
      dismantleFromInventory: (uid) => this.loot.dismantleFromInventory(uid).dismantled,
      toggleInventory: () => {
        this.toggleInventory();
        return this.hud.isInventoryOpen;
      },
      getInspector3DState: () => this.hud.getPreviewOrbitState(),
      orbitInspector3D: (dx, dy) => this.hud.orbitPreview3D(dx, dy),
      setFullInspectMode: (expanded) => this.hud.setFullInspectMode(expanded),
      computeRangeFalloff: (weaponId, distMeters, isAds = false) => {
        const active = this.loot.getActiveItem();
        const spec = active && active.weaponId === weaponId ? active.rolledSpec : WEAPON_SPECS[weaponId];
        const rf = active && active.weaponId === weaponId ? this.loot.getRangefinderAdsBonus(isAds) : 1.0;
        return computeRangeDamageMult(spec, distMeters, isAds, rf);
      },
      openAllDoors: () => {
        if (this.mode === 'graybox') {
          this.graybox.openAllDoors();
        } else {
          this.ship.openAllDoors();
          this.strike.openAllGates();
        }
      },
      getEnemyCount: () => this.enemies.enemies.filter((e) => e.alive).length,
      getBossState: () => {
        const boss = this.enemies.enemies.find((e) => e.type === 'boss') ?? null;
        return {
          exists: Boolean(boss),
          alive: Boolean(boss?.alive),
          hp: boss ? boss.hp : 0,
          maxHp: boss ? boss.maxHp : 0,
          phase: boss ? boss.bossPhase : 0,
          position: boss ? [boss.position.x, boss.position.y, boss.position.z] : null,
        };
      },
      triggerVictoryCheck: () => ({
        victory: this.mode === 'victory',
        mode: this.mode,
        pages: this.collectedPages.size,
        kills: this.kills,
      }),
      setBakeryTimeOfDay: (phase: BakeryTimeOfDay) => {
        this.bakery.setTimeOfDay(phase, true);
      },
      debugShowcaseCustomer: () => {
        this.bakery.debugShowcaseCustomer();
      },
      debugShowcaseNightCleanup: () => {
        this.bakery.debugShowcaseNightCleanup();
      },
    };

    window.__YYB_ANIM__ = {
      equip: (id: WeaponId | null) => {
        if (id === null) {
          this.weapons.clearAllUnlocked();
        } else {
          if (!this.weapons.unlocked.has(id)) {
            this.weapons.unlockWeapon(id, true);
          } else {
            this.weapons.equip(id);
          }
        }
      },
      trigger: (action) => {
        this.weapons.debugTriggerAction(action, this.player);
      },
      step: (dt: number, sprint = false, slide = false) => {
        this.weapons.debugStep(dt, this.player, sprint, slide);
      },
      setFreezeLoop: (frozen: boolean) => {
        this.animFreezeLoop = frozen;
      },
      renderNow: () => {
        this.post.update(0.016, {
          speedlines: 0,
          damageFlash: 0,
          superGlow: 0,
          vignette: 0.25,
          bloomStrength: this.mode === 'bakery' ? 0.14 : 0.22,
          isBakery: this.mode === 'bakery',
        });
        this.post.render();
      },
    };

    let auditLightGroup: THREE.Group | null = null;
    window.__YYB_ENEMY_AUDIT__ = {
      enterShip: () => {
        this.hud.hideAllMenus();
        this.loadShipWorld('detention');
        this.endCellCutscene(true);
        // Step Rapier once so all static wall/pillar colliders populate the query pipeline BVH for LoS raycasts!
        this.physics.step(0.016);
        const hudRoot = document.getElementById('hud-root');
        if (hudRoot) hudRoot.style.display = 'none';
        this.weapons.setViewmodelVisible(false);
        this.animFreezeLoop = true;
      },
      clearEnemies: () => {
        this.enemies.clear();
      },
      spawnEnemy: (type: EnemyType, pos: [number, number, number], vignette?: VignettePose) => {
        const inst = this.enemies.spawn(type, new THREE.Vector3(pos[0], pos[1], pos[2]), 24, vignette);
        return inst.id;
      },
      setEnemyPose: (id, opts) => {
        const e = this.enemies.enemies.find((x) => x.id === id);
        if (!e) return;
        if (opts.alerted !== undefined) e.alerted = opts.alerted;
        if (opts.frosted !== undefined) e.frostedTimer = opts.frosted;
        if (opts.burn !== undefined) e.burnTimer = opts.burn;
        if (opts.flinch !== undefined) e.flinchTimer = opts.flinch;
        if (opts.bossPhase !== undefined) {
          e.bossPhase = opts.bossPhase;
          if (e.subLimbs.phase1Armor) e.subLimbs.phase1Armor.visible = opts.bossPhase < 2;
          if (e.apronMesh) e.apronMesh.visible = opts.bossPhase < 2;
          if (e.innerChestMesh) e.innerChestMesh.visible = opts.bossPhase >= 2;
        }
        const ext = e as unknown as {
          aiState?: string;
          telegraphTimer?: number;
          telegraphDuration?: number;
          staggerTimer?: number;
        };
        if (opts.triggerTelegraph) {
          e.aiState = 'telegraph';
          e.telegraphDuration = 0.72;
          e.telegraphTimer = 0.14; // Near peak windup (80% telegraph!)
          if (e.type === 'boss') e.bossAttackKind = 'fondue_fan';
        }
        if (opts.triggerStagger) {
          e.aiState = 'stagger';
          e.staggerTimer = 1.2;
          e.flinchTimer = 0; // Do NOT overwrite frosted with hit-flash!
        }
        if (opts.triggerCloak) {
          e.aiState = 'cloak_stalk';
        }
        if (opts.aiState !== undefined) {
          ext.aiState = opts.aiState;
          if (opts.aiState === 'phase_roar') e.stateTimer = 2.0;
        }
        if (opts.telegraphDuration !== undefined) ext.telegraphDuration = opts.telegraphDuration;
        if (opts.telegraphTimer !== undefined) ext.telegraphTimer = opts.telegraphTimer;
        if (opts.bossAttackKind !== undefined) {
          (e as unknown as { bossAttackKind?: string }).bossAttackKind = opts.bossAttackKind;
        }
        if (opts.chargeTimer !== undefined) {
          (e as unknown as { chargeTimer?: number }).chargeTimer = opts.chargeTimer;
        }
        if (opts.lockPos !== undefined) {
          e.position.set(opts.lockPos[0], opts.lockPos[1], opts.lockPos[2]);
          e.group.position.set(opts.lockPos[0], opts.lockPos[1], opts.lockPos[2]);
        }
      },
      damageEnemy: (id, part, amount, weaponId = 'knife') => {
        const e = this.enemies.enemies.find((x) => x.id === id);
        if (!e) return;
        const hitPos = e.position.clone().add(new THREE.Vector3(0, part === 'head' ? 1.9 : 1.1, 0.3));
        this.enemies.damageEnemy(id, part, amount, weaponId, hitPos);
      },
      getAiTelemetry: () => ({
        ...this.enemies.telemetry,
        stalkerUncloakRanges: [...this.enemies.telemetry.stalkerUncloakRanges],
        telegraphDurationsMs: Object.fromEntries(
          Object.entries(this.enemies.telemetry.telegraphDurationsMs).map(([k, v]) => [k, [...v]])
        ),
        bossAttacksByPhase: { ...this.enemies.telemetry.bossAttacksByPhase },
      }),
      stepEnemies: (dt: number, playerPos?: [number, number, number], playerFwd?: [number, number, number]) => {
        const p = playerPos
          ? new THREE.Vector3(playerPos[0], playerPos[1], playerPos[2])
          : this.player.position.clone();
        const f = playerFwd
          ? this._playerFwd.set(playerFwd[0], playerFwd[1], playerFwd[2])
          : this._playerFwd.set(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
        this.enemies.update(dt, p, f);
      },
      getEnemiesSnapshot: () =>
        this.enemies.enemies.map((e) => {
          const ext = e as unknown as {
            aiState?: string;
            telegraphTimer?: number;
            telegraphDuration?: number;
            staggerTimer?: number;
          };
          const tDur = ext.telegraphDuration ?? 0;
          const tRem = ext.telegraphTimer ?? 0;
          return {
            id: e.id,
            type: e.type,
            alive: e.alive,
            alerted: e.alerted,
            hp: e.hp,
            maxHp: e.maxHp,
            position: [e.position.x, e.position.y, e.position.z],
            yaw: e.group.rotation.y,
            bossPhase: e.bossPhase,
            aiState: ext.aiState ?? (e.alerted ? 'engage' : 'idle'),
            telegraphProgress: tDur > 0 ? Math.max(0, Math.min(1, 1 - tRem / tDur)) : 0,
            staggerTimer: ext.staggerTimer ?? 0,
            frostedTimer: e.frostedTimer,
            burnTimer: e.burnTimer,
          };
        }),
      getProjectileCount: () => (this.enemies as unknown as { projectiles: unknown[] }).projectiles.length,
      getShockwaveCount: () => (this.enemies as unknown as { shockwaves: unknown[] }).shockwaves.length,
      setStudioLight: (enabled: boolean, focus: [number, number, number] = [0, 1.5, -104]) => {
        if (auditLightGroup) {
          this.scene.remove(auditLightGroup);
          auditLightGroup = null;
        }
        if (enabled) {
          auditLightGroup = new THREE.Group();
          const key = new THREE.PointLight(0xfff5e4, 24, 18, 1.5);
          key.position.set(focus[0] + 2.4, focus[1] + 2.6, focus[2] + 3.2);
          const rim = new THREE.PointLight(0x64f4ff, 14, 16, 1.5);
          rim.position.set(focus[0] - 2.6, focus[1] + 2.0, focus[2] - 2.8);
          const fill = new THREE.PointLight(0xffe0cc, 10, 14, 1.5);
          fill.position.set(focus[0] - 2.2, focus[1] + 0.8, focus[2] + 2.8);
          auditLightGroup.add(key, rim, fill);
          this.scene.add(auditLightGroup);
        }
      },
      setCamera: (pos, lookAt, fov = 46) => {
        this.grayboxCameraOverride = true;
        this.weapons.setViewmodelVisible(false);
        this.camera.fov = fov;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(pos[0], pos[1], pos[2]);
        this.camera.rotation.order = 'XYZ';
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
        this.camera.updateMatrixWorld();
      },
      renderNow: () => {
        this.post.update(0.016, {
          speedlines: 0,
          damageFlash: 0,
          superGlow: 0,
          vignette: 0.16,
          bloomStrength: 0.22,
          isBakery: false,
        });
        this.post.render();
      },
    };

    window.__YYB_PERF__ = {
      loadBakery: (phase: BakeryTimeOfDay = 'morning') => {
        this.hud.hideAllMenus();
        const t0 = performance.now();
        this.loadBakeryWorld(false);
        if (phase === 'daytime') {
          this.bakery.debugShowcaseCustomer();
        } else if (phase === 'night') {
          this.bakery.debugShowcaseNightCleanup();
        } else {
          this.bakery.setTimeOfDay('morning', true);
        }
        const loadMs = performance.now() - t0;
        this.animFreezeLoop = true;
        return { loadMs: Number(loadMs.toFixed(2)) };
      },
      loadShip: () => {
        this.hud.hideAllMenus();
        const t0 = performance.now();
        this.loadShipWorld('detention');
        this.endCellCutscene(true);
        this.physics.step(0.016);
        const loadMs = performance.now() - t0;
        this.animFreezeLoop = true;
        return { loadMs: Number(loadMs.toFixed(2)) };
      },
      spawnBridgeBoss: () => {
        if (!this.ship.bossTriggered) {
          this.ship.bossTriggered = true;
          this.enemies.spawn('boss', new THREE.Vector3(0, 3.9, -230), 42);
        }
      },
      setView: (pos, yaw, pitch = 0, weapon = null) => {
        this.grayboxCameraOverride = false;
        this.player.teleport(new THREE.Vector3(pos[0], pos[1], pos[2]), yaw);
        this.player.pitch = pitch;
        this.camera.position.copy(this.player.getEyePosition());
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.set(pitch, yaw, 0);
        this.camera.updateMatrixWorld();
        if (weapon) {
          if (!this.weapons.unlocked.has(weapon)) this.weapons.unlockWeapon(weapon, true);
          else this.weapons.equip(weapon);
          this.weapons.setViewmodelVisible(true);
        } else {
          this.weapons.setViewmodelVisible(true);
        }
        assignRenderLayers(this.camera);
        this.post.invalidateShadows();
      },
      setHudHidden: (hidden: boolean) => {
        const hudRoot = document.getElementById('hud-root');
        if (hudRoot) hudRoot.style.display = hidden ? 'none' : '';
      },
      measureFrames: (count: number) => {
        const dt = 1 / 60;
        const cpuTimes: number[] = [];
        const renderTimes: number[] = [];
        const totalTimes: number[] = [];
        let lastCalls = 0;
        let lastTris = 0;
        const prevAutoReset = this.renderer.info.autoReset;
        this.renderer.info.autoReset = false;

        try {
          for (let i = 0; i < count; i++) {
            const t0 = performance.now();
            if (this.mode === 'bakery') {
              this.bakery.update(dt, this.player.position, this.player.yaw);
            } else if (this.mode === 'ship') {
              this.ship.update(dt, this.player.position);
              this._playerFwd.set(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
              this.enemies.update(dt, this.player.position, this._playerFwd);
            }
            this.weapons.debugStep(dt, this.player, false, false);
            this.post.update(dt, {
              speedlines: 0,
              damageFlash: 0,
              superGlow: 0,
              vignette: this.mode === 'ship' ? 0.38 : 0.26,
              bloomStrength: this.mode === 'bakery' ? 0.14 : 0.28,
              isBakery: this.mode === 'bakery',
            });
            const t1 = performance.now();
            this.renderer.info.reset();
            this.post.render();
            const t2 = performance.now();
            // Skip first 3 warmup frames from timing averages
            if (i >= 3) {
              cpuTimes.push(t1 - t0);
              renderTimes.push(t2 - t1);
              totalTimes.push(t2 - t0);
            }
            lastCalls = this.renderer.info.render.calls;
            lastTris = this.renderer.info.render.triangles;
          }
        } finally {
          this.renderer.info.autoReset = prevAutoReset;
        }

        let visibleMeshes = 0;
        let shadowCasters = 0;
        this.scene.traverseVisible((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            visibleMeshes++;
            if (obj.castShadow) shadowCasters++;
          }
        });

        const sorted = [...totalTimes].sort((a, b) => a - b);
        const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
        const p50 = sorted.length ? sorted[Math.floor(sorted.length * 0.5)] : 0;
        const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;

        return {
          callsPerFrame: lastCalls,
          trianglesPerFrame: lastTris,
          geometries: this.renderer.info.memory.geometries,
          textures: this.renderer.info.memory.textures,
          programs: this.renderer.info.programs?.length ?? 0,
          visibleMeshes,
          shadowCasters,
          cpuUpdateMsAvg: Number(avg(cpuTimes).toFixed(3)),
          renderMsAvg: Number(avg(renderTimes).toFixed(3)),
          totalMsP50: Number(p50.toFixed(3)),
          totalMsP95: Number(p95.toFixed(3)),
          fpsApprox: p50 > 0 ? Number((1000 / p50).toFixed(1)) : 0,
        };
      },
    };
  }

  private installGrayboxDebugApi(): void {
    window.__YYB_GRAYBOX__ = {
      loadWing: (wing: GrayboxWing) => {
        this.hud.hideAllMenus();
        this.loadGrayboxWorld(wing);
        this.touchControls.setVisible(this.input.touchMode);
      },
      openAllDoors: () => {
        this.graybox.openAllDoors();
      },
      setCameraPose: (pos: [number, number, number], lookAt: [number, number, number]) => {
        this.grayboxCameraOverride = true;
        this.weapons.setViewmodelVisible(false);
        this.camera.fov = 74;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(pos[0], pos[1], pos[2]);
        this.camera.rotation.order = 'XYZ';
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
        this.camera.updateMatrixWorld();
      },
      teleportPlayer: (pos: [number, number, number], yaw = 0) => {
        this.grayboxCameraOverride = false;
        this.weapons.setViewmodelVisible(true);
        this.camera.rotation.order = 'YXZ';
        this.player.teleport(new THREE.Vector3(pos[0], pos[1], pos[2]), yaw);
        this.camera.position.set(pos[0], pos[1] + 1.62, pos[2]);
        this.camera.rotation.set(0, yaw, 0);
      },
      getPlayerState: () => ({
        position: [this.player.position.x, this.player.position.y, this.player.position.z],
        isGrounded: this.player.isGrounded,
        velocity: [this.player.velocity.x, this.player.velocity.y, this.player.velocity.z],
        wing: this.grayboxWing,
      }),
      getEnemyCount: () => this.enemies.enemies.filter((e) => e.alive).length,
      getHudState: () => {
        const hudRoot = document.getElementById('hud-root');
        const touchEl = document.getElementById('touch-controls');
        const visibleControls: string[] = [];
        if (touchEl && getComputedStyle(touchEl).display !== 'none') {
          visibleControls.push('touch-controls');
        }
        for (const id of ['zone-tag', 'crosshair', 'boss-bar', 'graybox-wing-pill']) {
          const el = document.getElementById(id);
          if (el && getComputedStyle(el).display !== 'none') {
            visibleControls.push(id);
          }
        }
        return {
          touchLayout: Boolean(hudRoot?.classList.contains('touch-layout')),
          visibleControls,
        };
      },
      getRenderMemory: () => ({
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
      }),
    };
  }

  public async start(): Promise<void> {
    await this.physics.init();
    if (this.bootMode === 'graybox') {
      this.hud.hideAllMenus();
      this.loadGrayboxWorld(this.bootWing);
      if (this.input.touchMode) {
        this.input.requestLock();
        this.touchControls.setVisible(true);
      } else {
        this.input.desktopGameplayActive = true;
        this.touchControls.setVisible(false);
      }
    } else if (this.bootMode === 'dev') {
      this.hud.hideAllMenus();
      this.loadBakeryWorld(true);
      if (this.input.touchMode) {
        this.input.requestLock();
        this.touchControls.setVisible(true);
      } else {
        this.input.desktopGameplayActive = true;
        this.touchControls.setVisible(false);
      }
    } else {
      // Build dramatic Rainy Night Bakery + Hovering UFO as live-rendered Title Screen backdrop!
      this.bakery.build(this.scene, this.physics, false, 'night');
      this.scene.background = new THREE.Color(0x1f1328);
      this.scene.fog = new THREE.FogExp2(0x281829, 0.025);
      this.hud.showTitle();
      this.touchControls.setVisible(false);
    }
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private clearActiveWorlds(): void {
    this.cellCutsceneActive = false;
    this.cellCutsceneTimer = 0;
    this.cellCutsceneBeat = 0;
    this.cellCutsceneClangPlayed = false;
    this.hud.setCutsceneMode(false);
    this.physicsAccum = 0;
    this.strikeFlashAlpha = 0;
    this.boomerangPassHits.clear();
    this.activeLootUid = null;
    this.lootAmmoByUid.clear();
    this.scene.remove(this.bakery.group);
    this.bakery.dispose();
    this.scene.remove(this.ship.group);
    this.ship.dispose();
    this.strike.dispose();
    this.loot.dispose();
    this.graybox?.dispose();
    this.weapons.loadoutMode = false;
    this.weapons.reloadSpeedMult = 1.0;
    this.weapons.setViewmodelVisible(true);
    this.weapons.clearEffects();
    this.weapons.clearAllUnlocked();
    this.enemies.clear();
    this.physics.resetWorld();
  }

  private returnToTitle(): void {
    this.clearActiveWorlds();
    this.mode = 'title';
    this.input.exitLock();
    this.touchControls.setVisible(false);
    this.hud.hideAllMenus();
    this.hud.setScreenFlash('#ffffff', 0);
    this.hud.setGrayboxMode(false, 'bakery');
    this.bakery.build(this.scene, this.physics, false, 'night');
    this.scene.background = new THREE.Color(0x1f1328);
    this.scene.fog = new THREE.FogExp2(0x281829, 0.025);
    this.scene.environment = this.warmEnvMap;
    this.hud.showTitle();
  }

  public startGraybox(wing: GrayboxWing = 'bakery'): void {
    this.audio.unlock();
    this.hud.hideAllMenus();
    this.hud.setScreenFlash('#ffffff', 0);
    this.collectedPages.clear();
    this.kills = 0;
    this.loadGrayboxWorld(wing);
    this.input.requestLock();
    this.touchControls.setVisible(true);
  }

  private switchGrayboxWing(): void {
    if (this.mode !== 'graybox') return;
    const next: GrayboxWing = this.grayboxWing === 'bakery' ? 'ship' : 'bakery';
    this.loadGrayboxWorld(next);
    this.hud.showToast(next === 'bakery' ? 'GRAY-BOX: BAKERY' : 'GRAY-BOX: M.V. EPICUREAN');
  }

  private loadGrayboxWorld(wing: GrayboxWing): void {
    this.clearActiveWorlds();
    this.weapons.clearAllUnlocked();
    this.weapons.setViewmodelVisible(true);
    this.grayboxCameraOverride = false;
    this.grayboxWing = wing;
    this.graybox.build(this.scene, this.physics, wing);

    this.scene.environment = null;
    this.scene.fog = null;
    this.scene.background = new THREE.Color(0xd0d5dd);
    this.wakeUpFade = 0;
    this.hud.setScreenFlash('#ffffff', 0);

    this.player.isInBakery = wing === 'bakery';
    this.player.resetVitals();

    const spawnPos = wing === 'bakery' ? new THREE.Vector3(0, 0.2, 4.2) : new THREE.Vector3(0, 0.2, 12.0);
    this.lastCheckpoint.copy(spawnPos);
    this.lastCheckpointYaw = 0;
    this.player.initPhysics(spawnPos, 0);

    if (wing === 'ship') {
      // Unlock all 4 Earth bakery weapons + spawn all 6 Strike encounters for immediate Halo/Destiny playtesting!
      this.weapons.unlockWeapon('knife', false);
      this.weapons.unlockWeapon('frosting', true);
      this.weapons.unlockWeapon('torch', false);
      this.weapons.unlockWeapon('shotgun', false);
      this.enemies.populateStrikeGraybox();
    }

    this.mode = 'graybox';
    this.previousActiveMode = 'graybox';
    this.hud.setCollectedPages(this.collectedPages);
    this.hud.setGrayboxMode(true, wing);
    this.hud.setInteractPrompt(false);
    this.hud.setZone(wing === 'bakery' ? 'GRAY-BOX • ACT 1: BAKERY' : 'GRAY-BOX • Z1: DETENTION BLOCK');
    if (wing === 'bakery') {
      this.hud.setObjective('Inspect counters, oven & skylight');
    } else {
      this.updateGrayboxStrikeObjective();
    }
    this.touchControls.setVisible(this.input.touchMode);
  }

  private updateGrayboxStrikeObjective(): void {
    if (this.mode !== 'graybox' || this.grayboxWing !== 'ship') return;
    if (!this.graybox.cellBroken && this.player.position.z > 6.2) {
      this.hud.setObjective(
        'Break out of Cell #4 [E] or flank through the West Vent!',
        new THREE.Vector3(2.4, 1.4, 6.6),
        'CELL LOCK'
      );
      return;
    }
    if (this.graybox.escapeUnlocked) {
      this.hud.setObjective(
        'Grab Page #7 & board the Escape Shuttle in NE Hangar [E]',
        new THREE.Vector3(18, 4.5, -239.2),
        'ESCAPE SHUTTLE'
      );
      return;
    }
    if (this.graybox.bossTriggered) {
      this.hud.setObjective('Defeat Grand Overlord Gordon-X9 on the Grand Galley Bridge!');
      return;
    }
    const powered = (this.graybox.westCouplingActive ? 1 : 0) + (this.graybox.eastCouplingActive ? 1 : 0);
    if (!this.graybox.northDoorOpen && powered < 2) {
      const targetPos = !this.graybox.westCouplingActive
        ? new THREE.Vector3(-78, 2.2, -121)
        : new THREE.Vector3(78, 8.2, -114);
      const targetLbl = !this.graybox.westCouplingActive ? 'WEST COUPLING' : 'EAST COUPLING';
      this.hud.setObjective(
        `Strike Push: Fight through Cargo Trench & Atrium — Power West & East Couplings (${powered}/2) or override North Door`,
        targetPos,
        targetLbl
      );
      return;
    }
    if (!this.graybox.northDoorOpen) {
      this.hud.setObjective(
        'Return via shortcut & open North Blast Door to Orbital Promenade [E]',
        new THREE.Vector3(7.5, 1.5, -124.2),
        'PROMENADE DOOR'
      );
    } else {
      this.hud.setObjective(
        'Push up the Orbital Promenade Gauntlet & storm the Grand Galley Bridge!',
        new THREE.Vector3(0, 4.5, -210),
        'GRAND BRIDGE'
      );
    }
  }

  public startChapter(chapter: ChapterId): void {
    this.audio.unlock();
    this.hud.hideAllMenus();
    this.hud.setScreenFlash('#ffffff', 0);
    this.collectedPages.clear();
    this.kills = 0;
    this.player.resetVitals(true);

    if (chapter === 'bakery') {
      this.loadBakeryWorld(false);
    } else if (chapter === 'dev_bakery') {
      this.loadBakeryWorld(true);
    } else {
      this.loadShipWorld(chapter);
    }

    this.input.requestLock();
    this.touchControls.setVisible(!this.cellCutsceneActive);
  }

  /**
   * Pre-uploads deferred textures and compiles ALL main + normal-pass GLSL shaders for active & initially-hidden
   * gameplay objects (weapon rigs, customers, UFO, beams, oven tray, enemies) at world load so gameplay interactions
   * NEVER suffer synchronous 50-750ms WebGL shader compilation hitches!
   */
  private precompileWorld(weaponIds: WeaponId[], hiddenObjects: THREE.Object3D[] = [], textures: THREE.Texture[] = []): void {
    const rigGroups = this.weapons.prewarmRigs(weaponIds);
    const allRoots: THREE.Object3D[] = [...rigGroups, ...hiddenObjects];
    const savedVis: [THREE.Object3D, boolean][] = [];
    const texSet = new Set<THREE.Texture>(textures);
    const collectMatTex = (m: THREE.Material | null | undefined) => {
      if (!m) return;
      const anyM = m as unknown as Record<string, unknown>;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'alphaMap']) {
        const t = anyM[k];
        if (t && (t as THREE.Texture).isTexture) texSet.add(t as THREE.Texture);
      }
    };
    for (const root of allRoots) {
      root.traverse((obj) => {
        if (!obj.visible) {
          savedVis.push([obj, false]);
          obj.visible = true;
        }
        const mesh = obj as THREE.Mesh | THREE.Sprite;
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            for (const m of mesh.material) collectMatTex(m);
          } else {
            collectMatTex(mesh.material);
          }
        }
      });
    }
    try {
      for (const tex of texSet) {
        this.renderer.initTexture(tex);
      }
      this.scene.updateMatrixWorld(true);
      this.post.precompileScene();
    } finally {
      for (let i = savedVis.length - 1; i >= 0; i--) {
        savedVis[i][0].visible = savedVis[i][1];
      }
    }
  }

  private loadBakeryWorld(devRange = false): void {
    this.clearActiveWorlds();
    this.grayboxCameraOverride = false;
    this.weapons.setViewmodelVisible(true);
    this.weapons.clearAllUnlocked();
    this.bakery.build(this.scene, this.physics, devRange, devRange ? 'night' : 'morning');
    assignRenderLayers(this.camera);
    this.post.invalidateShadows();
    this.scene.environment = this.warmEnvMap;
    this.scene.background = new THREE.Color(devRange ? 0x182536 : 0x382824);
    this.scene.fog = null;
    this.wakeUpFade = 0;
    this.hud.setScreenFlash('#ffffff', 0);

    const { textures, hiddenObjects } = this.bakery.getPrecompileAssets();
    this.precompileWorld(devRange ? [...WEAPON_ORDER] : ['frosting', 'torch'], hiddenObjects, textures);

    this.player.isInBakery = true;
    if (devRange) {
      this.player.superCharge = 100;
    }
    // Exact concept-art framing: full left range + mixer, overhead copper pot rack, roaring brick oven, foreground butcher-block workspace + cookies + cake + bowls, and BOTH right-aisle barstools under the unobstructed rainy-window saucer!
    this.player.initPhysics(new THREE.Vector3(-2.62, 0.2, 1.94), -0.44, -0.11);
    this.mode = 'bakery';
    this.previousActiveMode = 'bakery';
    this.hud.setGrayboxMode(false);
    this.hud.setZone(devRange ? 'DEV MODE • BAKERY WEAPON ARMORY' : "ACT 1 • YUM YUM'S BAKERY");
    this.hud.setCollectedPages(this.collectedPages);
    this.audio.setMood('bakery');
  }

  private loadShipWorld(startWing: 'detention' | 'messhall' | 'hydroponics' | 'bridge'): void {
    this.clearActiveWorlds();
    this.weapons.clearAllUnlocked();
    this.ship.build(this.scene, this.physics);
    this.strike.build(this.scene, this.camera, this.physics);
    this.loot.reset(this.scene);
    this.weapons.loadoutMode = true;
    this.enemies.populateStrikeCampaign();
    assignRenderLayers(this.camera);
    this.post.invalidateShadows();

    if (!this.shipEnvMap) {
      this.shipEnvMap = createStylizedEnvMap(this.renderer, false);
    }
    this.scene.environment = this.shipEnvMap;
    this.scene.background = new THREE.Color(0x050912);
    this.scene.fog = null;
    if (this.wakeUpFade <= 0) {
      this.hud.setScreenFlash('#ffffff', 0);
    }

    // Pre-build & pre-compile all 11 weapon rigs + cutscene boss rig + enemy shaders once on ship load -> 0ms hitches!
    this.precompileWorld([...WEAPON_ORDER], this.ship.getPrecompileObjects());

    this.player.isInBakery = false;
    this.player.resetVitals();

    let spawnPos = new THREE.Vector3(0, 0.2, 10.6);
    let spawnYaw = 0;

    if (startWing === 'messhall') {
      this.ship.assembleChefKnife(true);
      this.ship.openHoldingCell(true);
      this.ship.openVentGrate(true);
      this.strike.openAllGates();
      this.loot.loadout = [
        this.loot.rollWeapon('knife', 'uncommon', 2),
        this.loot.rollWeapon('frosting', 'rare', 3),
        this.loot.rollWeapon('mixer', 'rare', 3),
      ];
      this.loot.inventory = [
        this.loot.rollWeapon('boomerang', 'uncommon', 2),
        this.loot.rollWeapon('waffle', 'rare', 3),
      ];
      this.loot.activeSlot = 1;
      this.syncActiveLootWeapon(true);
      this.syncLootHudSnapshot();
      this.collectedPages.add(1);
      this.collectedPages.add(2);
      this.collectedPages.add(3);
      spawnPos = new THREE.Vector3(-26, 0.2, -104);
      spawnYaw = Math.PI / 2;
      this.hud.showSubtitle('CHEF', 'Mess Hall ahead — I hear my Stand Mixer screaming at Speed 10!', 5);
    } else if (startWing === 'hydroponics') {
      this.ship.assembleChefKnife(true);
      this.ship.openHoldingCell(true);
      this.ship.openVentGrate(true);
      this.strike.openAllGates();
      this.loot.loadout = [
        this.loot.rollWeapon('frosting', 'rare', 4),
        this.loot.rollWeapon('torch', 'legendary', 4),
        this.loot.rollWeapon('cookie', 'legendary', 4),
      ];
      this.loot.inventory = [
        this.loot.rollWeapon('knife', 'rare', 3),
        this.loot.rollWeapon('mixer', 'rare', 3),
        this.loot.rollWeapon('rollingpin', 'legendary', 4),
      ];
      this.loot.activeSlot = 1;
      this.syncActiveLootWeapon(true);
      this.syncLootHudSnapshot();
      for (const p of [1, 2, 3, 4, 5]) this.collectedPages.add(p);
      spawnPos = new THREE.Vector3(26, 0.2, -104);
      spawnYaw = -Math.PI / 2;
    } else if (startWing === 'bridge') {
      this.ship.assembleChefKnife(true);
      this.ship.openHoldingCell(true);
      this.ship.openVentGrate(true);
      this.strike.openAllGates();
      this.ship.unlockNorthDoor(true);
      this.loot.loadout = [
        this.loot.rollWeapon('frosting', 'exotic', 6),
        this.loot.rollWeapon('torch', 'legendary', 6),
        this.loot.rollWeapon('cookie', 'exotic', 6),
      ];
      this.loot.inventory = [
        this.loot.rollWeapon('knife', 'legendary', 5),
        this.loot.rollWeapon('shotgun', 'legendary', 5),
        this.loot.rollWeapon('mixer', 'legendary', 5),
        this.loot.rollWeapon('siphon', 'exotic', 6),
        this.loot.rollWeapon('boomerang', 'rare', 4),
      ];
      this.loot.activeSlot = 0;
      this.syncActiveLootWeapon(true);
      this.syncLootHudSnapshot();
      for (const p of [1, 2, 3, 4, 5, 6]) this.collectedPages.add(p);
      this.player.superCharge = 100;
      spawnPos = new THREE.Vector3(0, 3.2, -189.2);
      spawnYaw = 0;
      this.hud.showSubtitle('CHEF', 'The Grand Galley Bridge... time to settle the score with Overlord Gordon-X9!', 5);
    }

    this.lastCheckpoint.copy(spawnPos);
    this.lastCheckpointYaw = spawnYaw;
    this.player.initPhysics(spawnPos, spawnYaw);

    this.mode = 'ship';
    this.previousActiveMode = 'ship';
    this.hud.setGrayboxMode(false);
    this.hud.setZone('M.V. EPICUREAN • Z1: DETENTION BLOCK');
    this.hud.setCollectedPages(this.collectedPages);
    this.audio.setMood('horror');

    if (startWing === 'detention') {
      this.startCellCutscene();
    } else {
      this.updateShipObjective();
    }
  }

  private startCellCutscene(): void {
    this.cellCutsceneActive = true;
    this.cellCutsceneTimer = 0;
    this.cellCutsceneBeat = 0;
    this.cellCutsceneClangPlayed = false;
    this.weapons.setViewmodelVisible(false);
    this.touchControls.setVisible(false);
    this.hud.setInteractPrompt(false);
    this.hud.setCutsceneMode(true, 'OVERLORD GORDON-X9', 'GALACTIC HEAD CHEF • M.V. EPICUREAN');
    this.hud.setObjective('HOLDING CELL #4 • Listen to Overlord Gordon-X9 (Press SPACE to skip)');
    this.audio.playBossTauntSting();
    this.updateCellCutsceneFrame(0);
  }

  private updateCellCutsceneFrame(dt: number): void {
    this.cellCutsceneTimer += dt;
    const t = this.cellCutsceneTimer;
    this.ship.setCellCutsceneProgress(t);

    // Dialogue & SFX beats synchronized to Gordon-X9's performance
    if (this.cellCutsceneBeat === 0 && t >= 0.15) {
      this.cellCutsceneBeat = 1;
      this.hud.showSubtitle(
        'OVERLORD GORDON-X9',
        'Ah, the legendary Earth baker awakens! Your sourdough recipe is RAW — and now it belongs to the M.V. Epicurean!',
        3.5
      );
    } else if (this.cellCutsceneBeat === 1 && t >= 3.65) {
      this.cellCutsceneBeat = 2;
      this.hud.showSubtitle(
        'OVERLORD GORDON-X9',
        'We snapped your pathetic Earth knife in pieces! Good luck chewing through a titanium force-field or a welded vent!',
        3.5
      );
    } else if (this.cellCutsceneBeat === 2 && t >= 7.2) {
      this.cellCutsceneBeat = 3;
      this.audio.playBossTauntSting();
      this.hud.showSubtitle(
        'OVERLORD GORDON-X9',
        'Guards! Bring me their frosting bag — I have a seven-course conquest to plate on the Bridge! HAHAHAHA!',
        3.6
      );
    }

    if (!this.cellCutsceneClangPlayed && t >= 4.92) {
      this.cellCutsceneClangPlayed = true;
      this.audio.playMetalClang();
    }

    // Smooth cinematic first-person wake-up camera rising from the cell floor toward Gordon-X9 outside the cyan glass!
    const riseU = Math.min(1, t / 2.4);
    const riseEase = 1 - Math.pow(1 - riseU, 3);
    const camY = THREE.MathUtils.lerp(0.84, 1.62, riseEase);
    const camZ = THREE.MathUtils.lerp(11.9, 11.15, riseEase);
    const camX = THREE.MathUtils.lerp(-0.15, -0.35, riseEase) + Math.sin(t * 0.7) * 0.06;
    const bossPos = this.ship.getCellCutsceneBossPosition();
    const lookX = bossPos ? bossPos.x : -1.05;
    const lookZ = bossPos ? bossPos.z : 2.55;
    // Subtle glance toward the spinning blade arcing onto the floor while keeping Gordon-X9 framed above!
    const bladeGlance = t > 4.35 && t < 5.55 ? Math.sin(((t - 4.35) / 1.2) * Math.PI) : 0;
    const targetX = THREE.MathUtils.lerp(lookX, 0.05, bladeGlance * 0.32);
    const targetY = THREE.MathUtils.lerp(2.05, 1.15, bladeGlance * 0.45);
    const targetZ = THREE.MathUtils.lerp(lookZ, 7.6, bladeGlance * 0.25);

    this.camera.position.set(camX, camY, camZ);
    this.camera.up.set(0, 1, 0);
    this.camera.rotation.order = 'XYZ';
    this.camera.lookAt(targetX, targetY, targetZ);
    // Subtle groggy wake-up head tilt that levels out as the Chef stands up
    this.camera.rotation.z += (1 - riseEase) * 0.12;
    this.camera.updateMatrixWorld();

    if (t >= this.cellCutsceneDuration) {
      this.endCellCutscene(false);
    }
  }

  private endCellCutscene(silent = false): void {
    const wasActive = this.cellCutsceneActive;
    this.cellCutsceneActive = false;
    this.cellCutsceneTimer = 0;
    this.hud.setCutsceneMode(false);
    this.hud.clearSubtitle();
    this.ship.finishCellCutscene();
    if (!wasActive) return;

    this.camera.rotation.order = 'YXZ';
    this.player.teleport(new THREE.Vector3(0, 0.2, 10.6), 0);
    this.weapons.setViewmodelVisible(true);
    if (this.mode === 'ship' || (this.mode === 'paused' && this.previousActiveMode === 'ship')) {
      if (this.mode === 'ship') {
        this.touchControls.setVisible(true);
        if (!silent) {
          this.hud.showSubtitle(
            'CHEF',
            'Snapped my knife in pieces, huh? Let’s scavenge all 3 parts in this cell, reforge my blade at the bench, and cut my way out!',
            5.8
          );
        }
      }
      this.updateShipObjective(true);
    }
  }

  private handleWeaponPickup(id: WeaponId): void {
    this.weapons.unlockWeapon(id, true);
    this.audio.playPickup(false);
    const messages: Record<WeaponId, { toast: string; sub: string }> = {
      knife: {
        toast: "RECLAIMED: CHEF'S KNIFE! [1]",
        sub: 'My Japanese chef knife — welded to an alien plasma capacitor! Right-click to dash-slash!',
      },
      frosting: {
        toast: 'RETROFITTED: FROSTING PIPING BAG! [2]',
        sub: 'Pressurized cryo-buttercream! Coats & slows aliens — combo with the Torch for BRÛLÉED SHATTER!',
      },
      torch: {
        toast: 'RETROFITTED: KITCHEN BLOWTORCH! [3]',
        sub: 'Superheated caramelizer! Ignite frosted aliens to shatter them like crème brûlée!',
      },
      shotgun: {
        toast: 'RETROFITTED: FLOUR SIFTER SCATTERGUN! [4]',
        sub: '8-pellet flour scattergun! Breads aliens at point-blank range!',
      },
      waffle: {
        toast: 'RETROFITTED: WAFFLE IRON SHIELD! [5]',
        sub: 'Cast-iron deflector! Hold Right-Click to block (85% DR) or time it to PARRY & REFLECT 2.2×!',
      },
      steam: {
        toast: 'RETROFITTED: ESPRESSO STEAM WAND! [6]',
        sub: 'Pressurized cryo-steam beam! Right-click for a concussive Steam Purge blast!',
      },
      boomerang: {
        toast: 'RETROFITTED: PIE SERVER BOOMERANG! [7]',
        sub: 'Gyro-balanced piercing slicer! Curves back to your palm — press [R] anytime for instant recall!',
      },
      mixer: {
        toast: 'RETROFITTED: RETRO HAND MIXER! [8]',
        sub: 'Twin-beater plasma SMG! Shreds alien armor at 750 RPM!',
      },
      cookie: {
        toast: 'RETROFITTED: COOKIE PRESS RAILGUN! [9]',
        sub: 'High-velocity dough-disc railgun! Pierces up to 2 targets with 2.2× headshot crits!',
      },
      siphon: {
        toast: 'RETROFITTED: WHIPPED CREAM SIPHON! [0]',
        sub: 'Cryo-foam grenade launcher! Coats clusters in 4.2m freezing cream!',
      },
      rollingpin: {
        toast: 'RETROFITTED: HEAVY ROLLING PIN! [-]',
        sub: 'Gravity-collared kinetic maul! Right-click for a 5.5m Gravity Slam shockwave!',
      },
    };
    this.hud.showToast(messages[id].toast);
    this.hud.showSubtitle('CHEF', messages[id].sub, 5.5);
    this.updateShipObjective();
  }

  private handlePagePickup(pageId: number): void {
    this.collectedPages.add(pageId);
    this.audio.playPickup(true);
    this.hud.setCollectedPages(this.collectedPages);
    const data = RECIPE_PAGES.find((p) => p.id === pageId);
    this.hud.showToast(`RECIPE PAGE #${pageId} RECOVERED! (${this.collectedPages.size}/7)`);
    if (data) {
      this.hud.showSubtitle('RECIPE NOTE', `${data.title} — Press [TAB] to read alien research notes!`, 5.0);
    }
    this.updateShipObjective();
  }

  private updateShipObjective(force = false): void {
    if (!force && this.mode !== 'ship') return;
    if (this.cellCutsceneActive) {
      this.hud.setObjective('HOLDING CELL #4 • Listen to Overlord Gordon-X9 (Press SPACE to skip)');
      return;
    }
    if (!this.ship.knifeAssembled) {
      const nextPart = this.ship.getNextCellPartObjective();
      if (nextPart) {
        this.hud.setObjective(
          `Holding Cell #4: Scavenge Knife Parts (${this.ship.knifePartsCollected.size}/3) — ${nextPart.label} [E]`,
          nextPart.pos,
          nextPart.label
        );
      } else {
        this.hud.setObjective(
          "Reforge Plasma Chef's Knife at the South Cell Workbench [E]",
          new THREE.Vector3(0.3, 1.05, 15.1),
          'REFORGE KNIFE'
        );
      }
      return;
    }
    if (!this.ship.cellEscaped && this.player.position.z > 6.2 && this.player.position.x > -5.1) {
      this.hud.setObjective(
        "Escape Cell #4: STAB the Laser Lock Power Cell [LMB / E] OR SLICE the West Vent Grate!",
        new THREE.Vector3(3.25, 1.45, 6.5),
        'POWER CELL / VENT'
      );
      return;
    }
    if (this.ship.escapeUnlocked) {
      this.hud.setObjective(
        'Grab Page #7 & board the Escape Shuttle in East Hangar [E]',
        new THREE.Vector3(27.0, 4.5, -228.0),
        'ESCAPE SHUTTLE'
      );
      return;
    }
    if (this.ship.bossTriggered) {
      if (this.strike.bossShieldActive) {
        this.hud.setObjective(
          'Gordon-X9 IMMUNE! Destroy Tether Drones OR grab & HURL a Bridge Aegis Orb [LMB]!',
          new THREE.Vector3(-13.5, 4.5, -206.0),
          'AEGIS ORB'
        );
      } else {
        this.hud.setObjective('Defeat Grand Overlord Gordon-X9 on the Grand Galley Bridge!');
      }
      return;
    }
    if (!this.strike.detentionGateOpen) {
      const livePylon = this.strike.getShootableTargets().find((m) => m.userData.strikeTargetRole === 'detention_pylon');
      const pPos = livePylon ? livePylon.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(-9.6, 5.2, -12.0);
      this.hud.setObjective(
        `Break Detention Airlock Seal: Destroy Catwalk Security Tether Pylons (${this.strike.detentionPylonsDestroyed}/2)`,
        pPos,
        'TETHER PYLON'
      );
      return;
    }
    if (!this.strike.cargoGateOpen) {
      if (this.strike.carriedRelic?.kind === 'thermal') {
        const targetSocket = this.strike.interactables.find((i) => i.active && i.id.startsWith('socket_cargo_socket'));
        this.hud.setObjective(
          `SLAM-DUNK Thermal Dough-Core into North Cargo Gate Socket [E] (${this.strike.cargoOrbsDunked}/2)`,
          targetSocket ? targetSocket.position.clone() : new THREE.Vector3(-5.8, 1.5, -79.4),
          'DUNK SOCKET'
        );
      } else {
        const nextCradle = this.strike.interactables.find((i) => i.active && i.id.startsWith('cradle_cargo_orb'));
        this.hud.setObjective(
          `Cryo-Cargo Trench: Grab Thermal Dough-Core Charges from Gantries & Dunk at North Gate (${this.strike.cargoOrbsDunked}/2)`,
          nextCradle ? nextCradle.position.clone() : new THREE.Vector3(0, 5.8, -56.2),
          'THERMAL ORB'
        );
      }
      return;
    }
    const powered = (this.ship.westCouplingActive ? 1 : 0) + (this.ship.eastCouplingActive ? 1 : 0);
    if (!this.ship.northDoorOpen && powered < 2) {
      if (this.strike.carriedRelic?.kind === 'thermal' && !this.ship.westCouplingActive) {
        this.hud.setObjective(
          'Carry Thermal Batter Core into Sub-Zero Freezer & SLAM-DUNK at West Coupling [E]!',
          new THREE.Vector3(-76.2, 1.5, -120.8),
          'FREEZER DUNK'
        );
        return;
      }
      if (this.strike.carriedRelic?.kind === 'bio' && !this.ship.eastCouplingActive) {
        this.hud.setObjective(
          'Ride Jump Pad to Control Deck & SLAM-DUNK Bio-Spice Core into East Coupling [E]!',
          new THREE.Vector3(76.2, 7.5, -114.0),
          'CONTROL DUNK'
        );
        return;
      }
      if (!this.ship.westCouplingActive) {
        this.hud.setObjective(
          `West Wing (${powered}/2): Grab Thermal Core in Mess Hall & dunk in Freezer (or hold Cryo Overclock Plate)`,
          new THREE.Vector3(-51.6, 1.5, -104.0),
          'MESS HALL ORB'
        );
      } else {
        this.hud.setObjective(
          `East Wing (${powered}/2): Defend Hydroponics Sync Plate (2 Waves) OR dunk Sunken Basin Bio-Orb`,
          new THREE.Vector3(53.5, -0.5, -99.2),
          'BIO-SPICE ORB'
        );
      }
      return;
    }
    if (!this.ship.northDoorOpen) {
      this.hud.setObjective(
        'Return via shortcut & open North Blast Door to Orbital Promenade [E]',
        new THREE.Vector3(7.5, 1.5, -124.2),
        'PROMENADE DOOR'
      );
    } else {
      this.hud.setObjective(
        'Push up the Orbital Promenade Gauntlet & storm the Grand Galley Bridge!',
        new THREE.Vector3(0, 4.5, -210),
        'GRAND BRIDGE'
      );
    }
  }

  private handleWeaponFire(spec: WeaponSpec, origin: THREE.Vector3, dir: THREE.Vector3, isHeavyAlt: boolean): void {
    // 1. Check Bakery interactive targets (Cake Frosting & Crème Brûlée Torching!)
    if (this.mode === 'bakery') {
      this.raycaster.set(origin, dir);
      this.raycaster.far = spec.range;

      if (this.bakery.stage === 'dev_range' && this.bakery.devTargetMeshes.length > 0) {
        const targetHits = this.raycaster.intersectObjects(this.bakery.devTargetMeshes, false);
        const superMult = this.player.superActiveTimer > 0 ? 1.55 : 1.0;
        const dmg = Math.round(spec.damage * (isHeavyAlt ? 1.75 : 1.0) * superMult);
        if (targetHits.length > 0) {
          const hit = targetHits[0];
          const idx = hit.object.userData.devTargetIdx as number;
          this.bakery.onDevTargetHit(idx);
          const isCrit = hit.point.distanceTo(new THREE.Vector3(hit.object.parent!.position.x, 1.48, hit.object.parent!.position.z)) < 0.16;
          if (!spec.isMelee && spec.id !== 'waffle') {
            this.weapons.spawnTracer(this.weapons.getMuzzleWorldPosition(), hit.point, spec.color, 0.024);
          }
          this.hud.showHitmarker(isCrit, false);
          this.hud.spawnDamageNumber(isCrit ? Math.round(dmg * 1.5) : dmg, isCrit, hit.point, this.camera);
          if (isCrit) {
            this.hud.spawnComicPopup('BULLSEYE!', hit.point, this.camera, '#2cf4e6');
          }
          return;
        }
        if (spec.isMelee || spec.id === 'waffle') {
          const swingPos = origin.clone().addScaledVector(dir, spec.range * 0.65);
          const meleeHits = this.bakery.queryDevTargetsInRadius(swingPos, 1.15);
          for (const hp of meleeHits) {
            this.hud.showHitmarker(true, false);
            this.hud.spawnDamageNumber(dmg, true, hp, this.camera);
            this.hud.spawnComicPopup('SMACK!', hp, this.camera, '#ffae2b');
          }
          if (meleeHits.length > 0) return;
        }
      }
      if (spec.id === 'frosting' && this.bakery.stage === 'cake_frost') {
        const cakeHits = this.raycaster.intersectObject(this.bakery.cakeMesh, true);
        if (cakeHits.length > 0) {
          const fColor = this.weapons.getFrostingColor();
          const fHex = this.weapons.getFrostingFlavor() === 'blue' ? '#48e5ff' : '#ff5da2';
          this.weapons.spawnTracer(origin.clone().add(new THREE.Vector3(0.12, -0.1, 0)), cakeHits[0].point, fColor, 0.032);
          this.bakery.onCakeHit(cakeHits[0].point);
          this.hud.spawnComicPopup('SWIRL!', cakeHits[0].point, this.camera, fHex);
          return;
        }
      }
      if (spec.id === 'torch' && this.bakery.stage === 'brulee_torch') {
        const bruleeHits = this.raycaster.intersectObjects(this.bakery.bruleeMeshes, false);
        if (bruleeHits.length > 0) {
          const idx = bruleeHits[0].object.userData.bruleeIdx as number;
          this.weapons.spawnTracer(origin.clone().add(new THREE.Vector3(0.12, -0.1, 0)), bruleeHits[0].point, spec.color, 0.04);
          this.bakery.onBruleeHit(idx);
          this.hud.spawnComicPopup('CRISP!', bruleeHits[0].point, this.camera, '#ffae2b');
          return;
        }
      }
    }

    // 2. Raycast Holding Cell #4 Destructible Targets (Stab Power Cell OR Slice Bolted West Vent Grate with Chef's Knife!)
    // Gate by wall occlusion / cell interior so melee fights outside Cell #4 can't slash through solid walls!
    if (this.mode === 'ship' && spec.id === 'knife' && this.ship.knifeAssembled) {
      const cellTargets = this.ship.getCellMeleeTargets();
      if (cellTargets.length > 0) {
        const reach = spec.range + (isHeavyAlt ? 1.15 : 0.75);
        const cellWallHit = this.physics.castWorldRay(origin, dir, reach, this.player.collider);
        this.raycaster.set(origin, dir);
        this.raycaster.far = reach;
        const cellHits = this.raycaster.intersectObjects(cellTargets, false);
        let hitKind: 'lock' | 'vent' | null = null;
        if (cellHits.length > 0 && (!cellWallHit || cellHits[0].distance <= cellWallHit.distance + 0.35)) {
          hitKind = (cellHits[0].object.userData.cellTarget as 'lock' | 'vent') ?? null;
        }
        if (!hitKind) {
          // Forgiving melee arc check (with line-of-sight check) so slashing/stabbing close to Power Cell or Vent connects cleanly!
          for (const obj of cellTargets) {
            const worldCenter = obj.getWorldPosition(new THREE.Vector3());
            const toTarget = worldCenter.clone().sub(origin);
            const dist = toTarget.length();
            if (dist < spec.range + (isHeavyAlt ? 1.25 : 0.85)) {
              const normDir = toTarget.clone().divideScalar(Math.max(1e-5, dist));
              const dot = normDir.dot(dir);
              if (dot > 0.58) {
                const losHit = this.physics.castWorldRay(origin, normDir, dist, this.player.collider);
                if (!losHit || losHit.distance >= dist - 0.55) {
                  hitKind = (obj.userData.cellTarget as 'lock' | 'vent') ?? null;
                  break;
                }
              }
            }
          }
        }
        if (hitKind === 'lock') {
          this.ship.hitCellPowerCell(isHeavyAlt ? 2 : 1);
          return;
        }
        if (hitKind === 'vent') {
          this.ship.hitCellVentGrate(isHeavyAlt ? 2 : 1);
          return;
        }
      }
    }

    // 2b. Raycast World Geometry via Rapier (extended by Rangefinder perk when ADS!)
    const rangefinderMult = this.mode === 'ship' ? this.loot.getRangefinderAdsBonus(this.weapons.isAds) : 1.0;
    const effectiveRange = spec.isMelee ? spec.range : spec.range * rangefinderMult;
    const worldHit = this.physics.castWorldRay(origin, dir, effectiveRange, this.player.collider);
    const maxHitDist = worldHit ? worldHit.distance : effectiveRange;
    let endPoint = worldHit ? worldHit.point : origin.clone().addScaledVector(dir, effectiveRange);
    const isMeleeSwing = Boolean(spec.isMelee || spec.id === 'waffle');

    // 3. Raycast Alien Enemy Hitboxes (Head / Body / Shield!) + Propagate Weapon Sound!
    let hitEnemy = false;
    if (this.mode === 'ship' || (this.mode === 'graybox' && this.grayboxWing === 'ship')) {
      const sealedInsideCell = this.mode === 'ship' && this.player.position.z > 6.0 && !this.ship.cellEscaped;
      if (!sealedInsideCell) {
        const soundRadius = spec.isMelee ? 5.5 : spec.id === 'shotgun' || spec.id === 'cookie' ? 26.0 : 20.0;
        this.enemies.alertSound(origin, soundRadius);
      }
      this.raycaster.set(origin, dir);
      this.raycaster.far = maxHitDist;
      const targets = this.enemies.getRaycastTargets();
      const hits = this.raycaster.intersectObjects(targets, false);
      const strikeTargets = this.mode === 'ship' ? this.strike.getShootableTargets() : [];
      this.raycaster.far = Math.min(effectiveRange, maxHitDist + 0.3);
      const strikeHits = strikeTargets.length > 0 ? this.raycaster.intersectObjects(strikeTargets, false) : [];
      this.raycaster.far = maxHitDist;
      const superMult = this.player.superActiveTimer > 0 ? 1.55 : 1.0;
      const ammoRatio = spec.magSize > 0 ? this.weapons.ammo[spec.id] / spec.magSize : 1.0;
      const computeShotDamage = (hitPoint: THREE.Vector3, isEliteOrBoss: boolean, multOverride = 1.0): number => {
        const dist = origin.distanceTo(hitPoint);
        const falloff = computeRangeDamageMult(spec, dist, this.weapons.isAds, rangefinderMult);
        this.lastShotDistance = dist;
        this.lastShotFalloffMult = falloff;
        const perkMult =
          this.mode === 'ship' ? this.loot.getActiveDamageBonusMult({ isEliteOrBoss, ammoRatio }) : 1.0;
        return spec.damage * (isHeavyAlt ? 1.75 : 1.0) * superMult * falloff * perkMult * multOverride;
      };

      // Prioritize closer hit between Strike Pylons/Shield Drones and Alien Enemies!
      const strikeCloser =
        strikeHits.length > 0 && (hits.length === 0 || strikeHits[0].distance <= hits[0].distance);

      if (strikeCloser) {
        const sh = strikeHits[0];
        const targetId = sh.object.userData.strikeTargetId as string;
        const dmg = computeShotDamage(sh.point, true);
        this.strike.damageTarget(targetId, dmg, sh.point);
        endPoint = sh.point;
        hitEnemy = true;
      } else if (spec.id === 'cookie' && hits.length > 0) {
        const pierced = new Set<string>();
        for (const h of hits) {
          const { enemyId, part } = h.object.userData as { enemyId: string; part: 'head' | 'body' | 'shield' };
          if (pierced.has(enemyId)) continue;
          pierced.add(enemyId);
          const critAdjust = part === 'head' ? 2.2 / 1.95 : 1.0;
          const targetEnemy = this.enemies.enemies.find((en) => en.id === enemyId);
          const isElite = targetEnemy?.type === 'boss' || targetEnemy?.type === 'brute';
          const dmg = computeShotDamage(h.point, Boolean(isElite), critAdjust);
          this.enemies.damageEnemy(enemyId, part, dmg, 'cookie', h.point);
          endPoint = h.point;
          hitEnemy = true;
          if (pierced.size >= 2) break;
        }
      } else if (hits.length > 0) {
        const h = hits[0];
        const { enemyId, part } = h.object.userData as { enemyId: string; part: 'head' | 'body' | 'shield' };
        const targetEnemy = this.enemies.enemies.find((en) => en.id === enemyId);
        const isElite = targetEnemy?.type === 'boss' || targetEnemy?.type === 'brute';
        const dmg = computeShotDamage(h.point, Boolean(isElite));
        this.enemies.damageEnemy(enemyId, part, dmg, spec.id, h.point);
        endPoint = h.point;
        hitEnemy = true;
      } else if (isMeleeSwing) {
        // Forgiving melee arc check for Chef's Knife, Waffle Shield Bash & Heavy Rolling Pin!
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          const targetCenter = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 1.8 : 1.1, 0));
          const toE = targetCenter.clone().sub(origin);
          const dist = toE.length();
          const reach = spec.range + (isHeavyAlt ? 1.0 : 0.45) + (e.type === 'boss' ? 0.9 : 0);
          if (dist < reach) {
            const toEDir = toE.clone().divideScalar(Math.max(1e-5, dist));
            if (toEDir.dot(dir) > 0.65) {
              if (dist > 0.25) {
                const meleeWallHit = this.physics.castWorldRay(origin, toEDir, dist - 0.15, this.player.collider);
                if (meleeWallHit) continue;
              }
              const isElite = e.type === 'boss' || e.type === 'brute';
              this.enemies.damageEnemy(
                e.id,
                'body',
                computeShotDamage(targetCenter, isElite),
                spec.id,
                targetCenter
              );
              hitEnemy = true;
              break;
            }
          }
        }
        // Also allow close-quarters melee strikes on Detention Tether Pylons or low Shield Drones!
        if (!hitEnemy && strikeTargets.length > 0) {
          for (const st of strikeTargets) {
            const stPos = st.getWorldPosition(new THREE.Vector3());
            const toSt = stPos.clone().sub(origin);
            const dist = toSt.length();
            if (dist < spec.range + (isHeavyAlt ? 1.2 : 0.7)) {
              if (toSt.divideScalar(Math.max(1e-5, dist)).dot(dir) > 0.58) {
                this.strike.damageTarget(
                  st.userData.strikeTargetId as string,
                  computeShotDamage(stPos, true),
                  stPos
                );
                hitEnemy = true;
                break;
              }
            }
          }
        }
      }
    }

    // 4. Spawn Barrel-Aligned Tracer & Distinct Persistent Kitchen Impact Decal on Walls for all 11 Weapons!
    if (!isMeleeSwing) {
      const muzzlePos = this.weapons.getMuzzleWorldPosition();
      const tracerRadius =
        spec.id === 'torch'
          ? 0.03
          : spec.id === 'cookie'
            ? 0.028
            : spec.id === 'steam'
              ? 0.026
              : spec.id === 'shotgun'
                ? 0.014
                : 0.02;
      const tracerColor = spec.id === 'frosting' ? this.weapons.getFrostingColor() : spec.color;
      this.weapons.spawnTracer(muzzlePos, endPoint, tracerColor, tracerRadius);
    }

    if (!hitEnemy && worldHit) {
      const decalMap: Record<WeaponId, { color: number; size: number }> = {
        knife: { color: 0x2cf4e6, size: 0.22 },
        frosting: { color: this.weapons.getFrostingColor(), size: 0.35 },
        torch: { color: 0x3b1808, size: 0.36 },
        shotgun: { color: 0xfff3d6, size: 0.24 },
        waffle: { color: 0xffae2b, size: 0.3 },
        steam: { color: 0xa8f9ff, size: 0.32 },
        boomerang: { color: 0x7b4dff, size: 0.26 },
        mixer: { color: 0x3ef3ff, size: 0.25 },
        cookie: { color: 0xff5da2, size: 0.3 },
        siphon: { color: 0x6cf7e8, size: 0.42 },
        rollingpin: { color: 0xa86bff, size: 0.36 },
      };
      const decal = decalMap[spec.id];
      this.weapons.spawnImpactDecal(worldHit.point, worldHit.normal, decal.color, decal.size);
    }
  }

  private pauseGame(): void {
    if (this.mode !== 'bakery' && this.mode !== 'ship' && this.mode !== 'graybox') return;
    this.previousActiveMode = this.mode;
    this.mode = 'paused';
    this.input.exitLock();
    this.touchControls.setVisible(false);
    this.hud.showPause(true);
  }

  private resumeGame(): void {
    if (this.mode !== 'paused') return;
    this.mode = this.previousActiveMode;
    this.hud.showPause(false);
    this.hud.setRecipeBookOpen(false);
    this.hud.setInventoryOpen(false);
    if (this.mode === 'ship') {
      this.updateShipObjective();
    }
    this.input.requestLock();
    this.touchControls.setVisible(!this.cellCutsceneActive);
  }

  private getShipZoneDepth(): number {
    const p = this.player.position;
    if (p.z < -184) return 6;
    if (p.z < -126) return 5;
    if (p.x < -22 || p.x > 22) return 4;
    if (p.z < -82) return 3;
    if (p.z < -26) return 2;
    return 1;
  }

  private syncActiveLootWeapon(refillMag = false): void {
    const active = this.loot.getActiveItem();
    if (!active) {
      this.activeLootUid = null;
      this.weapons.clearAllUnlocked();
      return;
    }
    // Persist outgoing item's magazine count per unique uid so swapping between two rolls preserves each roll's mag!
    if (this.activeLootUid && this.activeLootUid !== active.uid && this.weapons.currentId) {
      this.lootAmmoByUid.set(this.activeLootUid, this.weapons.ammo[this.weapons.currentId]);
    }
    // If the same equipped uid is still active (e.g. picking up/dismantling backpack loot), do NOT interrupt reload/guard!
    if (this.activeLootUid === active.uid && this.weapons.currentId === active.weaponId && !refillMag) {
      this.weapons.unlocked.add(active.weaponId);
      return;
    }
    this.activeLootUid = active.uid;
    this.weapons.unlocked.add(active.weaponId);
    const savedAmmo = this.lootAmmoByUid.get(active.uid);
    if (refillMag || savedAmmo === undefined) {
      this.weapons.ammo[active.weaponId] = active.rolledSpec.magSize;
    } else {
      this.weapons.ammo[active.weaponId] = Math.min(savedAmmo, active.rolledSpec.magSize);
    }
    this.lootAmmoByUid.set(active.uid, this.weapons.ammo[active.weaponId]);
    this.weapons.equip(active.weaponId, active.rolledSpec);
  }

  private syncLootHudSnapshot(): void {
    this.hud.syncLootInventory({
      loadout: this.loot.loadout,
      activeSlot: this.loot.activeSlot,
      inventory: this.loot.inventory,
      shards: this.loot.shards,
    });
  }

  private toggleInventory(): void {
    // Always allow closing an open modal regardless of mode!
    if (this.hud.isInventoryOpen) {
      this.hud.setInventoryOpen(false);
      if (this.mode === 'paused') {
        this.resumeGame();
      } else if (this.mode === 'ship') {
        this.input.requestLock();
        this.touchControls.setVisible(!this.cellCutsceneActive);
      }
      return;
    }
    if (this.mode !== 'ship' && !(this.mode === 'paused' && this.previousActiveMode === 'ship')) {
      this.hud.showToast('GEAR LOADOUT UNLOCKS ABOARD THE M.V. EPICUREAN!', 2.2);
      return;
    }
    if (this.mode === 'ship') {
      this.previousActiveMode = 'ship';
      this.mode = 'paused';
    }
    this.input.exitLock();
    this.touchControls.setVisible(false);
    this.hud.showPause(false);
    this.syncLootHudSnapshot();
    this.hud.setInventoryOpen(true);
  }

  private toggleRecipeBook(): void {
    // Always allow closing an open modal regardless of mode (including Victory/GameOver)!
    if (this.hud.isRecipeBookOpen) {
      this.hud.setRecipeBookOpen(false);
      if (this.mode === 'paused') {
        this.resumeGame();
      } else if (this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox') {
        this.input.requestLock();
        this.touchControls.setVisible(true);
      }
      return;
    }
    if (
      this.mode !== 'bakery' &&
      this.mode !== 'ship' &&
      this.mode !== 'graybox' &&
      this.mode !== 'paused' &&
      this.mode !== 'victory'
    ) {
      return;
    }
    if (this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox') {
      this.previousActiveMode = this.mode;
      this.mode = 'paused';
    }
    this.input.exitLock();
    this.touchControls.setVisible(false);
    this.hud.showPause(false);
    this.hud.setRecipeBookOpen(true);
  }

  private triggerGameOver(): void {
    this.mode = 'gameover';
    this.input.exitLock();
    this.touchControls.setVisible(false);
    this.hud.showGameOver();
  }

  private respawnAtCheckpoint(): void {
    this.hud.hideAllMenus();
    this.strike.dropCarriedRelic();
    this.weapons.setViewmodelVisible(true);
    this.weapons.clearEffects();
    this.enemies.clearTransientHazards();
    this.loot.resetBuffs();
    this.player.resetVitals();
    const curSpec = this.weapons.getCurrentSpec();
    if (curSpec) {
      this.weapons.ammo[curSpec.id] = curSpec.magSize;
      if (this.activeLootUid) {
        this.lootAmmoByUid.set(this.activeLootUid, curSpec.magSize);
      }
    }
    this.weapons.ammo.boomerang = 1;
    this.player.teleport(this.lastCheckpoint, this.lastCheckpointYaw);
    this.mode = this.previousActiveMode === 'graybox' ? 'graybox' : 'ship';
    this.input.requestLock();
    this.touchControls.setVisible(true);
    this.hud.showToast('BACK IN THE KITCHEN!');
  }

  private triggerVictory(): void {
    this.mode = 'victory';
    this.audio.setMood('bakery');
    this.audio.playOvenTimerSuper();
    this.input.exitLock();
    this.touchControls.setVisible(false);
    this.hud.showVictory(this.collectedPages.size, this.kills);
  }

  private findClosestInteractable(): Interactable | null {
    const list =
      this.mode === 'bakery'
        ? this.bakery.interactables
        : this.mode === 'graybox'
          ? this.graybox.interactables
          : [...this.ship.interactables, ...this.strike.interactables];
    let best: Interactable | null = null;
    let bestDist = Infinity;
    const pPos = this.player.getEyePosition();
    for (const item of list) {
      if (!item.active) continue;
      const d = pPos.distanceTo(item.position);
      if (d <= item.radius && d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    return best;
  }

  private updateShipZoneAndTriggers(): void {
    const p = this.player.position;
    let zone = 'M.V. EPICUREAN • Z1: DETENTION BLOCK';
    if (p.z < -184) {
      zone = 'Z6 • THE GRAND GALLEY BRIDGE';
      this.lastCheckpoint.set(0, 3.2, -186);
      this.lastCheckpointYaw = 0;
      if (!this.ship.bossTriggered && p.z < -188) {
        this.ship.bossTriggered = true;
        this.lastCheckpoint.set(0, 3.2, -186);
        this.enemies.spawnBoss(new THREE.Vector3(0, 4.0, -230));
        this.audio.setMood('boss');
        this.updateShipObjective();
      }
    } else if (p.z < -126) {
      zone = 'Z5 • ORBITAL VIEWING PROMENADE';
      this.lastCheckpoint.set(0, 0.2, -130);
      this.lastCheckpointYaw = 0;
    } else if (p.x < -22) {
      zone = p.x < -68 ? 'Z4A • SUB-ZERO WALK-IN FREEZER' : 'Z4A • MESS HALL & TEST KITCHEN';
      this.lastCheckpoint.set(-26, 0.2, -104);
      this.lastCheckpointYaw = Math.PI * 0.5;
    } else if (p.x > 22) {
      zone = p.x > 68 ? 'Z4B • UPPER IRRIGATION CONTROL' : 'Z4B • HYDROPONICS BIO-DOME';
      this.lastCheckpoint.set(26, 0.2, -104);
      this.lastCheckpointYaw = -Math.PI * 0.5;
    } else if (p.z < -82) {
      zone = 'Z3 • 3-TIER CULINARY ATRIUM HUB';
      this.lastCheckpoint.set(0, 0.2, -88);
      this.lastCheckpointYaw = 0;
    } else if (p.z < -26) {
      zone = 'Z2 • CRYO-CARGO CONVEYOR TRENCH';
      this.lastCheckpoint.set(0, 0.2, -30);
      this.lastCheckpointYaw = 0;
    } else {
      // Once escaped from Cell #4, checkpoint sits outside in Detention Bay instead of re-trapping player inside!
      this.lastCheckpoint.set(0, 0.2, this.ship.cellEscaped ? 2.0 : 10.6);
      this.lastCheckpointYaw = 0;
    }
    this.hud.setZone(zone);
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.post.setSize(w, h);
  }

  private loop(now: number): void {
    requestAnimationFrame((t) => this.loop(t));
    if (this.animFreezeLoop) return;
    const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    // Spider-Verse crisp micro-hitstop on crits/combos
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      if (this.mode === 'graybox' || (this.mode === 'paused' && this.previousActiveMode === 'graybox')) {
        this.renderer.render(this.scene, this.camera);
      } else {
        this.post.render();
      }
      return;
    }

    const dt = rawDt;
    this.audio.update(dt);

    // Global menu shortcuts
    let shortcutConsumed = false;
    if (this.input.wasPressed('Tab') || this.input.wasPressed('KeyJ')) {
      if (this.hud.isInventoryOpen) this.hud.setInventoryOpen(false);
      this.toggleRecipeBook();
      shortcutConsumed = true;
    }
    if (this.input.wasPressed('KeyI')) {
      if (this.hud.isRecipeBookOpen) this.hud.setRecipeBookOpen(false);
      this.toggleInventory();
      shortcutConsumed = true;
    }
    if (
      this.input.wasPressed('KeyP') ||
      (this.input.wasPressed('Escape') && (this.hud.isRecipeBookOpen || this.hud.isInventoryOpen))
    ) {
      if (this.hud.isInventoryOpen) this.toggleInventory();
      else if (this.hud.isRecipeBookOpen) this.toggleRecipeBook();
      else if (this.mode === 'paused') this.resumeGame();
      else if (this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox') this.pauseGame();
      shortcutConsumed = true;
    }

    if (this.mode === 'title') {
      // Cinematic Spider-Verse bakery orbit behind Title Screen!
      this.titleOrbitAngle += dt * 0.24;
      this.camera.position.set(Math.sin(this.titleOrbitAngle) * 5.6, 2.4, Math.cos(this.titleOrbitAngle) * 4.8);
      this.camera.lookAt(0, 1.25, -1.2);
      this.bakery.update(dt);
      this.post.update(dt, {
        speedlines: 0,
        damageFlash: 0,
        superGlow: 0,
        vignette: 0.3,
        bloomStrength: 0.28,
        isBakery: true,
      });
      this.post.render();
      this.input.endFrame();
      return;
    }

    let stepped = false;
    let skipGrayboxPhysics = false;

    if (this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox') {
      if (this.mode === 'graybox' && this.input.wasPressed('KeyG')) {
        this.switchGrayboxWing();
        shortcutConsumed = true;
      }

      if (this.mode === 'ship' && this.cellCutsceneActive) {
        if (this.input.wasPressed('Space') || this.input.wasPressed('Enter')) {
          this.endCellCutscene(false);
          shortcutConsumed = true;
        }
      }

      const frozen = (this.mode === 'bakery' && this.bakery.stage === 'abduction') || (this.mode === 'ship' && this.cellCutsceneActive);
      skipGrayboxPhysics =
        ((this.mode === 'graybox' || this.mode === 'bakery') && this.grayboxCameraOverride) ||
        (this.mode === 'ship' && this.cellCutsceneActive);

      const strikeCombatActive =
        (this.mode === 'ship' && !this.cellCutsceneActive) ||
        (this.mode === 'graybox' && this.grayboxWing === 'ship' && !this.grayboxCameraOverride);

      // Oven-Timer Super Activation (F)
      if (strikeCombatActive && this.input.wasPressed('KeyF')) {
        if (this.player.activateSuper()) {
          this.hud.showToast('🔥 DING!! 450°F HEAD CHEF OVERDRIVE!! 🔥');
          this.enemies.applyAreaDamage(this.player.position, 8.5, 95);
        }
        shortcutConsumed = true;
      }

      // Check target lock BEFORE applying look so touch aim-assist magnetism activates cleanly over visible enemies (never through walls)!
      let onTarget = false;
      if (strikeCombatActive) {
        const eyePos = this.player.getEyePosition();
        const fwd = this.player.getForward();
        const wHit = this.physics.castWorldRay(eyePos, fwd, 58, this.player.collider);
        this.raycaster.set(eyePos, fwd);
        this.raycaster.far = wHit ? wHit.distance : 58;
        const aimTargets =
          this.mode === 'ship'
            ? [...this.enemies.getRaycastTargets(), ...this.strike.getShootableTargets()]
            : this.enemies.getRaycastTargets();
        onTarget = this.raycaster.intersectObjects(aimTargets, false).length > 0;
      } else if (this.mode === 'bakery') {
        this.raycaster.set(this.player.getEyePosition(), this.player.getForward());
        this.raycaster.far = 16;
        if (this.bakery.stage === 'cake_frost') {
          onTarget = this.raycaster.intersectObject(this.bakery.cakeMesh, true).length > 0;
        } else if (this.bakery.stage === 'brulee_torch') {
          onTarget = this.raycaster.intersectObjects(this.bakery.bruleeMeshes, false).length > 0;
        }
      }

      // Zero-latency per-frame Look Update (runs every render frame outside fixed 60Hz physics!)
      if (!skipGrayboxPhysics) {
        this.player.applyLook(dt, this.input, this.weapons.isAds, onTarget, frozen);
      }

      // Fixed-timestep Rapier Physics + Player Controller (frozen when grayboxCameraOverride is active!)
      if (!skipGrayboxPhysics) {
        this.physicsAccum += dt;
        const fixedStep = 1 / 60;
        while (this.physicsAccum >= fixedStep) {
          this.player.update(fixedStep, this.input, this.weapons.isAds, frozen);
          this.physics.step(fixedStep);
          this.input.consumePhysicsEdges();
          this.physicsAccum -= fixedStep;
          stepped = true;
        }
        // Void fall safety net: if player ever clips below level bounds, recover cleanly to last checkpoint!
        if (!frozen && this.player.position.y < -14.0) {
          const fallbackPos = this.mode === 'bakery' ? new THREE.Vector3(0, 0.2, 3.0) : this.lastCheckpoint;
          this.player.teleport(fallbackPos, this.mode === 'bakery' ? 0 : this.lastCheckpointYaw);
          this.hud.showToast('TELEPORTED BACK ON DECK!');
        }
      }

      // Refresh onTarget after look + physics with wall-occlusion clamp so auto-fire NEVER shoots through solid walls!
      if (strikeCombatActive) {
        const eyePos = this.player.getEyePosition();
        const fwd = this.player.getForward();
        const wHit = this.physics.castWorldRay(eyePos, fwd, 58, this.player.collider);
        this.raycaster.set(eyePos, fwd);
        this.raycaster.far = wHit ? wHit.distance : 58;
        const aimTargets =
          this.mode === 'ship'
            ? [...this.enemies.getRaycastTargets(), ...this.strike.getShootableTargets()]
            : this.enemies.getRaycastTargets();
        onTarget = this.raycaster.intersectObjects(aimTargets, false).length > 0;
      }

      // Destiny Relic Orb Carry Actions: [LMB]/FIRE throws explosive Relic Orb, [Q] drops cleanly!
      let carryingRelic = this.mode === 'ship' && !frozen && this.strike.carriedRelic !== null;
      const wasCarryingRelic = carryingRelic;
      this.input.autoFireTrigger = this.input.autoFireArmed && onTarget && !carryingRelic && !this.suppressFireUntilRelease;
      if (carryingRelic) {
        if (this.input.wasMousePressed(0)) {
          this.strike.throwCarriedRelic(this.player.getEyePosition(), this.player.getForward());
          this.suppressFireUntilRelease = true;
          carryingRelic = false;
          shortcutConsumed = true;
        } else if (this.input.wasPressed('KeyQ')) {
          this.strike.dropCarriedRelic();
          this.weapons.setViewmodelVisible(true);
          carryingRelic = false;
          shortcutConsumed = true;
        }
      } else if (this.suppressFireUntilRelease && !this.input.isMouseDown(0)) {
        this.suppressFireUntilRelease = false;
      }

      // Weapons (active in Bakery, Ship when not carrying/just-throwing a Relic Orb, and Gray-Box Ship Strike!)
      const weaponsEnabled =
        !frozen &&
        !carryingRelic &&
        !wasCarryingRelic &&
        !this.suppressFireUntilRelease &&
        (this.mode !== 'graybox' || (this.grayboxWing === 'ship' && !this.grayboxCameraOverride));
      this.weapons.update(dt, this.input, this.player, weaponsEnabled);

      // Interactable Check (E)
      const closest =
        frozen || (this.mode === 'graybox' && (this.grayboxWing !== 'ship' || this.grayboxCameraOverride))
          ? null
          : this.findClosestInteractable();
      this.hud.setInteractPrompt(Boolean(closest), closest?.label ?? '');
      if (closest && this.input.wasPressed('KeyE')) {
        this.weapons.triggerBareHandAction('grab');
        closest.onInteract();
        shortcutConsumed = true;
      }

      // World-specific updates
      if (this.mode === 'graybox') {
        if (!this.grayboxCameraOverride) {
          const gbFx = this.graybox.update(dt, this.player.position);
          if (gbFx.jumpPadBoost > 0 && this.player.velocity.y < 12) {
            this.player.applyJumpPadBoost(gbFx.jumpPadBoost * 1.15);
            this.audio.playJump(true);
            this.hud.spawnComicPopup(
              'BOOST!',
              this.player.position.clone().add(new THREE.Vector3(0, 1.5, 0)),
              this.camera,
              '#2cf4e6'
            );
          }
          if (this.grayboxWing === 'ship') {
            this._playerFwd.set(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
            this.enemies.update(dt, this.player.position, this._playerFwd);
            const p = this.player.position;
            let zone = 'GRAY-BOX • Z1: DETENTION BLOCK';
            if (p.z < -184) {
              zone = 'GRAY-BOX • Z6: GRAND GALLEY BRIDGE';
              this.lastCheckpoint.set(0, 3.2, -186);
              if (!this.graybox.bossTriggered && p.z < -188) {
                this.graybox.bossTriggered = true;
                this.enemies.spawnBoss(new THREE.Vector3(0, 4.0, -230));
                this.updateGrayboxStrikeObjective();
              }
            } else if (p.z < -126) {
              zone = 'GRAY-BOX • Z5: ORBITAL PROMENADE';
              this.lastCheckpoint.set(0, 0.2, -130);
            } else if (p.x < -22) {
              zone = p.x < -68 ? 'GRAY-BOX • Z4A: SUB-ZERO FREEZER' : 'GRAY-BOX • Z4A: MESS HALL & KITCHEN';
              this.lastCheckpoint.set(-28, 0.2, -104);
            } else if (p.x > 22) {
              zone = p.x > 68 ? 'GRAY-BOX • Z4B: IRRIGATION CONTROL' : 'GRAY-BOX • Z4B: HYDROPONICS BIO-DOME';
              this.lastCheckpoint.set(28, 0.2, -104);
            } else if (p.z < -82) {
              zone = 'GRAY-BOX • Z3: 3-TIER ATRIUM HUB';
              this.lastCheckpoint.set(0, 0.2, -88);
            } else if (p.z < -26) {
              zone = 'GRAY-BOX • Z2: CRYO-CARGO TRENCH';
              this.lastCheckpoint.set(0, 0.2, -30);
            }
            this.hud.setZone(zone);
          }
        }
      } else if (this.mode === 'bakery') {
        const fx = this.bakery.update(dt, this.player.position, this.player.yaw);
        if (this.mode === 'bakery') {
          if (fx.liftFactor > 0) {
            this.camera.position.y = this.player.getEyePosition().y + fx.liftFactor * 2.1;
            this.camera.rotation.z = Math.sin(now * 0.01) * fx.liftFactor * 0.14;
          }
          if (fx.flashWhite > 0) {
            this.hud.setScreenFlash('#e8d6ff', Math.min(1, fx.flashWhite));
          }
        }
      } else {
        if (this.wakeUpFade > 0) {
          this.wakeUpFade = Math.max(0, this.wakeUpFade - dt * 1.15);
        }
        if (this.strikeFlashAlpha > 0) {
          this.strikeFlashAlpha = Math.max(0, this.strikeFlashAlpha - dt * 2.1);
        }
        if (this.wakeUpFade >= this.strikeFlashAlpha) {
          this.hud.setScreenFlash('#e8d6ff', this.wakeUpFade);
        } else {
          this.hud.setScreenFlash(this.strikeFlashColor, this.strikeFlashAlpha);
        }
        const shipFx = this.ship.update(dt, this.player.position);
        if (this.cellCutsceneActive) {
          this.updateCellCutsceneFrame(dt);
          this.audio.setMood('boss');
        } else {
          if (shipFx.jumpPadBoost > 0 && this.player.velocity.y < 12) {
            this.player.applyJumpPadBoost(shipFx.jumpPadBoost * 1.15);
            this.audio.playJump(true);
            this.hud.spawnComicPopup('BOOST!', this.player.position.clone().add(new THREE.Vector3(0, 1.5, 0)), this.camera, '#2cf4e6');
          }
          this._playerFwd.set(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
          this.enemies.bossImmune = this.strike.bossShieldActive;
          this.enemies.bossVulnerable = this.strike.bossVulnerableTimer > 0;
          this.weapons.reloadSpeedMult = this.loot.getReloadSpeedMult();
          this.enemies.update(dt, this.player.position, this._playerFwd);
          const activeBoss = this.enemies.getBoss();
          const moveSpeedSq = this.player.velocity.x * this.player.velocity.x + this.player.velocity.z * this.player.velocity.z;
          this.strike.update(
            dt,
            this.player.position,
            activeBoss ? activeBoss.position : null,
            moveSpeedSq > 0.3,
            this.player.isSprinting,
            this.player.collider
          );
          this.loot.update(dt, this.player.position);
          this.updateShipZoneAndTriggers();

          // Adaptive horror <-> combat <-> boss music!
          const boss = activeBoss;
          if (boss) {
            this.audio.setMood('boss');
          } else if (this.enemies.getActiveCombatCount() > 0) {
            this.audio.setMood('combat');
          } else {
            this.audio.setMood('horror');
          }
        }
      }

      // Update HUD + Touch Controls button hints (reuses onTarget computed right before weapons update!)
      const spec = this.weapons.getCurrentSpec();
      this.touchControls.updateState({
        showInteract: !this.cellCutsceneActive && Boolean(closest),
        interactLabel: closest?.label,
        superReady: this.player.superCharge >= 100,
        grenadeReady: this.player.grenadeCooldown <= 0,
        adsPulseMode: spec?.id === 'knife' || spec?.id === 'steam' || spec?.id === 'rollingpin',
      });

      const boss = this.mode === 'ship' || (this.mode === 'graybox' && this.grayboxWing === 'ship') ? this.enemies.getBoss() : null;
      this.hud.update(dt, this.camera, {
        health: this.player.health,
        shield: this.player.shield,
        superCharge: this.player.superCharge,
        superActive: this.player.superActiveTimer > 0,
        grenadeReady: this.player.grenadeCooldown <= 0,
        grenadeCd: this.player.grenadeCooldown,
        weapon: spec,
        ammo: spec ? this.weapons.ammo[spec.id] : 0,
        isReloading: this.weapons.isReloading,
        isAds: this.weapons.isAds,
        crosshairBloom: this.weapons.crosshairBloom,
        onTarget,
        unlockedWeapons: this.weapons.unlocked,
        bossHpRatio: boss ? boss.hp / boss.maxHp : null,
        bossPhase: boss ? boss.bossPhase : 1,
        bossImmune: this.mode === 'ship' ? this.enemies.bossImmune : false,
        strikeStatus:
          this.mode === 'ship' && !this.cellCutsceneActive
            ? this.strike.getActiveHudStatus(this.player.position)
            : undefined,
        relicStatus:
          this.mode === 'ship' && !this.cellCutsceneActive
            ? this.strike.getRelicCarryHudStatus()
            : undefined,
        lootMode: this.mode === 'ship',
        loadout: this.mode === 'ship' ? this.loot.loadout : undefined,
        activeLoadoutSlot: this.mode === 'ship' ? this.loot.activeSlot : 0,
        activeLootItem: this.mode === 'ship' ? this.loot.getActiveItem() : null,
        activeBuffTags: this.mode === 'ship' ? this.loot.getActiveBuffTags() : [],
        backpackCount: this.mode === 'ship' ? this.loot.inventory.length : 0,
        bubbles: this.mode === 'ship' ? this.ship.bubbles : this.mode === 'bakery' ? this.bakery.bubbles : [],
        playerPos: this.player.position,
      });

      if (this.mode !== 'graybox') {
        this.post.update(dt, {
          speedlines: this.player.speedlinesIntensity,
          damageFlash: this.player.damageFlash,
          superGlow: this.player.superActiveTimer > 0 ? 1.0 : 0.0,
          vignette: this.mode === 'ship' ? 0.38 : 0.26,
          bloomStrength: this.player.superActiveTimer > 0 ? 0.52 : 0.28,
          isBakery: this.mode === 'bakery',
        });
      }
    }

    if (this.mode === 'graybox' || (this.mode === 'paused' && this.previousActiveMode === 'graybox')) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.post.render();
    }
    const isPhysicsMode = this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox';
    const preservePhysicsEdges = isPhysicsMode && !skipGrayboxPhysics && !stepped && !shortcutConsumed;
    this.input.endFrame(preservePhysicsEdges);
  }
}
