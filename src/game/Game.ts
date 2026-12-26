import * as THREE from 'three';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { PostProcessing } from '../engine/PostProcessing';
import { InputManager } from '../engine/InputManager';
import { AudioEngine } from '../engine/AudioEngine';
import { createStylizedEnvMap } from '../engine/SpiderVerseShader';
import { PlayerController } from './PlayerController';
import { WeaponSystem, WeaponSpec, WeaponId } from './WeaponSystem';
import { BakeryPrologue, Interactable } from './BakeryPrologue';
import { AlienShipBuilder } from './AlienShipBuilder';
import { GrayboxWorld, GrayboxWing } from './GrayboxWorld';
import { EnemySystem } from './EnemySystem';
import { HUD, ChapterId } from './HUD';
import { TouchControls } from './TouchControls';
import { RECIPE_PAGES } from './NarrativeData';

type GameMode = 'title' | 'bakery' | 'ship' | 'graybox' | 'paused' | 'gameover' | 'victory';

export interface GrayboxDebugAPI {
  loadWing: (wing: GrayboxWing) => void;
  openAllDoors: () => void;
  setCameraPose: (pos: [number, number, number], lookAt: [number, number, number]) => void;
  teleportPlayer: (pos: [number, number, number], yaw?: number) => void;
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

declare global {
  interface Window {
    __YYB_GRAYBOX__?: GrayboxDebugAPI;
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
  private graybox: GrayboxWorld;
  private enemies: EnemySystem;
  private hud: HUD;
  private touchControls: TouchControls;

  private mode: GameMode = 'title';
  private previousActiveMode: 'bakery' | 'ship' | 'graybox' = 'bakery';
  private grayboxWing: GrayboxWing = 'bakery';
  private grayboxCameraOverride = false;
  private bootMode: 'normal' | 'graybox' = 'normal';
  private bootWing: GrayboxWing = 'bakery';
  private collectedPages = new Set<number>();
  private kills = 0;
  private lastCheckpoint = new THREE.Vector3(0, 0.2, 1.2);
  private lastCheckpointYaw = 0;

  private raycaster = new THREE.Raycaster();
  private lastTime = performance.now();
  private physicsAccum = 0;
  private hitstopTimer = 0;
  private titleOrbitAngle = 0;
  private wakeUpFade = 0;
  private warmEnvMap!: THREE.Texture;
  private shipEnvMap!: THREE.Texture;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;

    this.warmEnvMap = createStylizedEnvMap(this.renderer, true);
    this.shipEnvMap = createStylizedEnvMap(this.renderer, false);

    this.scene = new THREE.Scene();
    this.scene.environment = this.warmEnvMap;
    this.scene.background = new THREE.Color(0x0c091c);
    // Depth-driven volumetric fog runs in PostProcessing.ts in linear HDR!
    this.scene.fog = null;

    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 280);
    this.scene.add(this.camera);

    const params = new URLSearchParams(window.location.search);
    this.bootMode = params.get('mode') === 'graybox' ? 'graybox' : 'normal';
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
        onRespawn: () => this.respawnAtCheckpoint(),
        onCloseRecipeBook: () => this.toggleRecipeBook(),
        onToggleTouch: (enabled) => {
          this.input.touchMode = enabled;
          if (!enabled) this.input.touchActive = false;
          this.hud.setTouchLayout(enabled);
          this.touchControls.setVisible(
            this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox'
          );
        },
        onSensitivityChange: (sens) => {
          this.input.sensitivity = sens;
        },
        onVolumeChange: (vol) => {
          this.audio.setVolume(vol);
        },
      },
      this.input.touchMode
    );

    this.touchControls = new TouchControls(hudRoot, this.input);
    this.hud.setTouchLayout(this.input.touchMode);
    this.touchControls.onPausePress = () => this.pauseGame();
    this.touchControls.onBookPress = () => this.toggleRecipeBook();
    this.touchControls.onWeaponCycle = () => this.weapons.cycleWeapon(1);

    this.weapons = new WeaponSystem(this.scene, this.camera, this.physics, this.audio, {
      onWeaponFire: (spec, origin, dir, isHeavy) => this.handleWeaponFire(spec, origin, dir, isHeavy),
      onGrenadeExplode: (pos, radius, dmg) => {
        this.enemies.applyAreaDamage(pos, radius, dmg);
        this.player.screenShake = Math.min(0.42, this.player.screenShake + 0.2);
      },
      onComicPopup: (text, pos, color) => this.hud.spawnComicPopup(text, pos, this.camera, color),
    });

    this.bakery = new BakeryPrologue({
      onSubtitle: (s, t, d) => this.hud.showSubtitle(s, t, d),
      onObjective: (o, wp, lbl) => this.hud.setObjective(o, wp, lbl),
      onToast: (m) => this.hud.showToast(m),
      onUnlockTool: (tool) => this.weapons.unlockWeapon(tool, true),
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
      onCellBreakout: () => {
        this.audio.playDoorOpen();
        this.hud.showToast('CELL FORCE-FIELD OVERLOADED!');
        this.hud.showSubtitle(
          'CHEF',
          'Hah! They kept my Chef Knife right outside the cell. Let’s go get my recipes back!',
          5.2
        );
        this.updateShipObjective();
      },
      onBridgeDoorOpen: () => this.tryOpenBridgeDoor(),
      onEscapeShip: () => this.triggerVictory(),
      onSubtitle: (s, t, d) => this.hud.showSubtitle(s, t, d),
      onToast: (m) => this.hud.showToast(m),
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
      onEnemyKilled: (e) => {
        this.kills++;
        this.player.addSuperCharge(e.type === 'boss' ? 100 : e.type === 'brute' ? 24 : 15);
      },
      onBossDefeated: (pos) => {
        this.hitstopTimer = 0.08;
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
        this.ship.spawnPagePickup(7, pos.clone().add(new THREE.Vector3(0, 1.3, 0)));
        this.ship.unlockEscapePod();
        this.audio.setMood('horror');
        this.hud.showToast('OVERLORD GORDON-X9 DEFEATED!');
        this.hud.showSubtitle(
          'CHEF',
          'BOOM! Order up, Gordon! Grab Grandmother’s Sourdough Page #7 and hit the Escape Shuttle!',
          6.5
        );
        this.hud.setObjective(
          'Grab Page #7 & board the Bakery Escape Shuttle [E]',
          new THREE.Vector3(12.5, 2.2, -74.2),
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
        !this.hud.isRecipeBookOpen
      ) {
        this.pauseGame();
      }
    };

    this.input.onCanvasClickRequestLock = () => {
      if (
        (this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox') &&
        !this.hud.isRecipeBookOpen
      ) {
        this.input.requestLock();
      }
    };

    this.installGrayboxDebugApi();
    window.addEventListener('resize', () => this.onResize());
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
        this.touchControls.setVisible(false);
      }
    } else {
      // Build warm cozy Bakery as live-rendered Title Screen backdrop!
      this.bakery.build(this.scene, this.physics);
      this.scene.background = new THREE.Color(0x1f1328);
      this.scene.fog = new THREE.FogExp2(0x281829, 0.025);
      this.hud.showTitle();
      this.touchControls.setVisible(false);
    }
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private clearActiveWorlds(): void {
    this.physicsAccum = 0;
    this.scene.remove(this.bakery.group);
    this.scene.remove(this.ship.group);
    this.graybox?.dispose();
    this.weapons.clearEffects();
    this.weapons.clearAllUnlocked();
    this.enemies.clear();
    this.physics.resetWorld();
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
    this.player.resetVitals();

    if (chapter === 'bakery') {
      this.loadBakeryWorld();
    } else {
      this.loadShipWorld(chapter);
    }

    this.input.requestLock();
    this.touchControls.setVisible(true);
  }

  private loadBakeryWorld(): void {
    this.clearActiveWorlds();
    this.weapons.clearAllUnlocked();
    this.bakery.build(this.scene, this.physics);
    this.scene.environment = this.warmEnvMap;
    this.scene.background = new THREE.Color(0x1c1329);
    this.scene.fog = null;
    this.wakeUpFade = 0;
    this.hud.setScreenFlash('#ffffff', 0);

    this.player.isInBakery = true;
    this.player.initPhysics(new THREE.Vector3(0, 0.2, 4.2), 0);
    this.mode = 'bakery';
    this.previousActiveMode = 'bakery';
    this.hud.setGrayboxMode(false);
    this.hud.setZone("ACT 1 • YUM YUM'S BAKERY");
    this.hud.setCollectedPages(this.collectedPages);
    this.audio.setMood('bakery');
  }

  private loadShipWorld(startWing: 'detention' | 'messhall' | 'hydroponics' | 'bridge'): void {
    this.clearActiveWorlds();
    this.weapons.clearAllUnlocked();
    this.ship.build(this.scene, this.physics);
    this.enemies.populateAlienShip();

    this.scene.environment = this.shipEnvMap;
    this.scene.background = new THREE.Color(0x09081c);
    this.scene.fog = null;
    if (this.wakeUpFade <= 0) {
      this.hud.setScreenFlash('#ffffff', 0);
    }

    this.player.isInBakery = false;
    this.player.resetVitals();

    let spawnPos = new THREE.Vector3(0, 0.2, 1.2);
    let spawnYaw = 0;

    if (startWing === 'messhall') {
      this.ship.openHoldingCell(true);
      this.weapons.unlockWeapon('knife', true);
      this.collectedPages.add(1);
      spawnPos = new THREE.Vector3(-8, 0.2, -32);
      spawnYaw = Math.PI / 2;
      this.hud.showSubtitle('CHEF', 'Mess Hall ahead — I hear my Stand Mixer screaming at Speed 10!', 5);
    } else if (startWing === 'hydroponics') {
      this.ship.openHoldingCell(true);
      this.weapons.unlockWeapon('knife', false);
      this.weapons.unlockWeapon('frosting', true);
      this.collectedPages.add(1);
      this.collectedPages.add(2);
      spawnPos = new THREE.Vector3(9, 0.2, -32);
      spawnYaw = -Math.PI / 2;
    } else if (startWing === 'bridge') {
      this.ship.openHoldingCell(true);
      this.ship.unlockBridgeDoor();
      this.weapons.unlockWeapon('knife', false);
      this.weapons.unlockWeapon('frosting', true);
      this.weapons.unlockWeapon('torch', false);
      this.weapons.unlockWeapon('shotgun', false);
      for (const p of [1, 2, 3, 4, 5, 6]) this.collectedPages.add(p);
      this.player.superCharge = 100;
      spawnPos = new THREE.Vector3(0, 0.2, -46);
      spawnYaw = 0;
      this.hud.showSubtitle('CHEF', 'The Grand Galley Bridge... time to settle the score with Overlord Gordon-X9!', 5);
    } else {
      // Detention Holding Cell start!
      this.hud.showSubtitle(
        'CHEF',
        'Ugh... my head. Am I in an alien holding cell?! Wait — that power panel by the glass is sparking!',
        6.0
      );
    }

    this.lastCheckpoint.copy(spawnPos);
    this.lastCheckpointYaw = spawnYaw;
    this.player.initPhysics(spawnPos, spawnYaw);

    this.mode = 'ship';
    this.previousActiveMode = 'ship';
    this.hud.setGrayboxMode(false);
    this.hud.setCollectedPages(this.collectedPages);
    this.audio.setMood('horror');
    this.updateShipObjective();
  }

  private handleWeaponPickup(id: WeaponId): void {
    this.weapons.unlockWeapon(id, true);
    this.audio.playPickup(false);
    const messages: Record<WeaponId, { toast: string; sub: string }> = {
      knife: {
        toast: 'RECLAIMED: CHEF KNIFE SWORD! [1]',
        sub: 'My Japanese chef knife — welded to an alien plasma capacitor! Right-click to dash-slash!',
      },
      frosting: {
        toast: 'RETROFITTED: FROSTING CANNON MK-IV! [2]',
        sub: 'Pressurized cryo-buttercream! Coats & slows aliens — combo with the Torch for BRÛLÉED SHATTER!',
      },
      torch: {
        toast: 'RETROFITTED: CRÈME BRÛLÉE TORCH! [3]',
        sub: 'Superheated caramelizer! Ignite frosted aliens to shatter them like crème brûlée!',
      },
      shotgun: {
        toast: 'RETROFITTED: FLOUR-BLAST SIFTER 12! [4]',
        sub: 'Twin-barrel flour scattergun! Breads aliens at point-blank range!',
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

  private tryOpenBridgeDoor(): void {
    if (this.collectedPages.size < 4) {
      this.audio.playAlienBark(0.8);
      this.hud.showToast(`BRIDGE LOCKED — NEED ${4 - this.collectedPages.size} MORE RECIPE PAGES!`);
      this.hud.showSubtitle(
        'SHIP COMPUTER',
        `Executive Galley sealed! Recover at least 4 stolen Recipe Pages from Mess Hall & Hydroponics (${this.collectedPages.size}/4).`,
        5.0
      );
      return;
    }
    this.ship.unlockBridgeDoor();
    this.audio.playDoorOpen();
    this.hud.showToast('GRAND GALLEY BRIDGE UNLOCKED!');
    this.hud.showSubtitle('CHEF', 'Time to have a word with whoever runs this flying kitchen.', 4.5);
    this.updateShipObjective();
  }

  private updateShipObjective(): void {
    if (this.mode !== 'ship') return;
    if (!this.ship.cellBroken) {
      this.hud.setObjective(
        'Break out of the Holding Cell: Overload the sparking panel [E]',
        new THREE.Vector3(2.2, 1.5, -2.1),
        'CELL LOCK'
      );
      return;
    }
    if (!this.weapons.unlocked.has('knife')) {
      this.hud.setObjective(
        'Reclaim your Chef Knife Sword from the evidence cart',
        new THREE.Vector3(-2.2, 1.4, -5.8),
        'CHEF KNIFE'
      );
      return;
    }
    if (this.ship.escapeUnlocked) {
      this.hud.setObjective(
        'Board the Bakery Drop-Shuttle & escape to Earth! [E]',
        new THREE.Vector3(12.5, 2.2, -74.2),
        'ESCAPE SHUTTLE'
      );
      return;
    }
    if (this.ship.bossTriggered) {
      this.hud.setObjective('Defeat Grand Overlord Gordon-X9 on the Grand Galley Bridge!');
      return;
    }
    if (this.collectedPages.size < 4) {
      // Guide to nearest uncollected page
      const nextPage = this.ship.pickups.find((p) => p.kind === 'page' && !p.collected && (p.pageId ?? 99) <= 6);
      if (nextPage) {
        this.hud.setObjective(
          `Explore Mess Hall (West) & Hydroponics (East) for Recipe Pages (${this.collectedPages.size}/4 to unlock Bridge)`,
          nextPage.position,
          `RECIPE PAGE #${nextPage.pageId}`
        );
        return;
      }
    }
    if (!this.ship.bridgeDoorOpen) {
      this.hud.setObjective(
        'Return to Central Atrium & unlock the Grand Galley Bridge [E]',
        new THREE.Vector3(3.4, 1.6, -42.6),
        'BRIDGE CONSOLE'
      );
    } else {
      this.hud.setObjective(
        'Advance onto the Grand Galley Bridge & confront Gordon-X9!',
        new THREE.Vector3(0, 2.0, -56),
        'GRAND BRIDGE'
      );
    }
  }

  private handleWeaponFire(spec: WeaponSpec, origin: THREE.Vector3, dir: THREE.Vector3, isHeavyMelee: boolean): void {
    // 1. Check Bakery interactive targets (Cake Frosting & Crème Brûlée Torching!)
    if (this.mode === 'bakery') {
      this.raycaster.set(origin, dir);
      this.raycaster.far = spec.range;

      if (spec.id === 'frosting' && this.bakery.stage === 'cake_frost') {
        const cakeHits = this.raycaster.intersectObject(this.bakery.cakeMesh, true);
        if (cakeHits.length > 0) {
          this.weapons.spawnTracer(origin.clone().add(new THREE.Vector3(0.12, -0.1, 0)), cakeHits[0].point, spec.color, 0.032);
          this.bakery.onCakeHit(cakeHits[0].point);
          this.hud.spawnComicPopup('SWIRL!', cakeHits[0].point, this.camera, '#ff5da2');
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

    // 2. Raycast World Geometry via Rapier
    const worldHit = this.physics.castWorldRay(origin, dir, spec.range, this.player.collider);
    let maxHitDist = worldHit ? worldHit.distance : spec.range;
    let endPoint = worldHit ? worldHit.point : origin.clone().addScaledVector(dir, spec.range);

    // 3. Raycast Alien Enemy Hitboxes (Head / Body / Shield!)
    let hitEnemy = false;
    if (this.mode === 'ship' || (this.mode === 'graybox' && this.grayboxWing === 'ship')) {
      this.raycaster.set(origin, dir);
      this.raycaster.far = maxHitDist;
      const targets = this.enemies.getRaycastTargets();
      const hits = this.raycaster.intersectObjects(targets, false);

      if (hits.length > 0) {
        const h = hits[0];
        const { enemyId, part } = h.object.userData as { enemyId: string; part: 'head' | 'body' | 'shield' };
        const superMult = this.player.superActiveTimer > 0 ? 1.55 : 1.0;
        const dmg = spec.damage * (isHeavyMelee ? 1.75 : 1.0) * superMult;
        this.enemies.damageEnemy(enemyId, part, dmg, spec.id, h.point);
        endPoint = h.point;
        hitEnemy = true;
      } else if (spec.isMelee) {
        // Forgiving melee arc check for Chef Knife Sword so slashes feel ultra-responsive!
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          const toE = e.position.clone().add(new THREE.Vector3(0, 1.1, 0)).sub(origin);
          const dist = toE.length();
          if (dist < spec.range + (isHeavyMelee ? 1.0 : 0.35) && toE.normalize().dot(dir) > 0.68) {
            const superMult = this.player.superActiveTimer > 0 ? 1.55 : 1.0;
            this.enemies.damageEnemy(
              e.id,
              'body',
              spec.damage * (isHeavyMelee ? 1.75 : 1.0) * superMult,
              'knife',
              e.position.clone().add(new THREE.Vector3(0, 1.2, 0))
            );
            hitEnemy = true;
            break;
          }
        }
      }
    }

    // 4. Spawn Tracer & Persistent Kitchen Impact Decal on Walls!
    if (!spec.isMelee) {
      const muzzlePos = origin
        .clone()
        .addScaledVector(dir, 0.55)
        .add(new THREE.Vector3(0, -0.1, 0));
      this.weapons.spawnTracer(muzzlePos, endPoint, spec.color, spec.id === 'torch' ? 0.045 : 0.025);

      if (!hitEnemy && worldHit) {
        const decalColor =
          spec.id === 'frosting'
            ? Math.random() < 0.5
              ? 0xff5da2
              : 0x57f2e5
            : spec.id === 'torch'
              ? 0x3b1808
              : 0xfff6e5;
        this.weapons.spawnImpactDecal(worldHit.point, worldHit.normal, decalColor, spec.id === 'shotgun' ? 0.24 : 0.35);
      }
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
    this.input.requestLock();
    this.touchControls.setVisible(true);
  }

  private toggleRecipeBook(): void {
    if (
      this.mode !== 'bakery' &&
      this.mode !== 'ship' &&
      this.mode !== 'graybox' &&
      this.mode !== 'paused'
    ) {
      return;
    }
    if (this.hud.isRecipeBookOpen) {
      this.hud.setRecipeBookOpen(false);
      if (this.mode === 'paused') {
        this.resumeGame();
      } else {
        this.input.requestLock();
        this.touchControls.setVisible(true);
      }
    } else {
      if (this.mode === 'bakery' || this.mode === 'ship' || this.mode === 'graybox') {
        this.previousActiveMode = this.mode;
        this.mode = 'paused';
      }
      this.input.exitLock();
      this.touchControls.setVisible(false);
      this.hud.showPause(false);
      this.hud.setRecipeBookOpen(true);
    }
  }

  private triggerGameOver(): void {
    this.mode = 'gameover';
    this.input.exitLock();
    this.touchControls.setVisible(false);
    this.hud.showGameOver();
  }

  private respawnAtCheckpoint(): void {
    this.hud.hideAllMenus();
    this.player.resetVitals();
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
          : this.ship.interactables;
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
    let zone = 'M.V. EPICUREAN • DETENTION DECK';
    if (p.z < -44) {
      zone = 'WING 4 • THE GRAND GALLEY BRIDGE';
      if (!this.ship.bossTriggered && p.z < -47) {
        this.ship.bossTriggered = true;
        this.lastCheckpoint.set(0, 0.2, -46.5);
        this.enemies.spawnBoss();
        this.audio.setMood('boss');
        this.updateShipObjective();
      }
    } else if (p.x < -11) {
      zone = 'WING 2 • ALIEN MESS HALL & TEST KITCHEN';
      this.lastCheckpoint.set(-14, 0.2, -32);
    } else if (p.x > 11) {
      zone = 'WING 3 • HYDROPONICS & CRYO STORAGE';
      this.lastCheckpoint.set(14, 0.2, -32);
    } else if (p.z < -20) {
      zone = 'CENTRAL ATRIUM • DECK 4 HUB';
      this.lastCheckpoint.set(0, 0.2, -23);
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
      this.toggleRecipeBook();
      shortcutConsumed = true;
    }
    if (this.input.wasPressed('KeyP') || (this.input.wasPressed('Escape') && this.hud.isRecipeBookOpen)) {
      if (this.hud.isRecipeBookOpen) this.toggleRecipeBook();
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

      const frozen = this.mode === 'bakery' && this.bakery.stage === 'abduction';
      skipGrayboxPhysics = this.mode === 'graybox' && this.grayboxCameraOverride;

      const strikeCombatActive = this.mode === 'ship' || (this.mode === 'graybox' && this.grayboxWing === 'ship' && !this.grayboxCameraOverride);

      // Oven-Timer Super Activation (F)
      if (strikeCombatActive && this.input.wasPressed('KeyF')) {
        if (this.player.activateSuper()) {
          this.hud.showToast('🔥 DING!! 450°F HEAD CHEF OVERDRIVE!! 🔥');
          this.enemies.applyAreaDamage(this.player.position, 8.5, 95);
        }
        shortcutConsumed = true;
      }

      // Check target lock BEFORE applying look so touch aim-assist magnetism activates cleanly over enemies!
      let onTarget = false;
      if (strikeCombatActive) {
        this.raycaster.set(this.player.getEyePosition(), this.player.getForward());
        this.raycaster.far = 58;
        onTarget = this.raycaster.intersectObjects(this.enemies.getRaycastTargets(), false).length > 0;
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
          this.physicsAccum -= fixedStep;
          stepped = true;
        }
      }

      // Refresh onTarget after look + physics for crisp auto-fire lock trigger!
      if (strikeCombatActive) {
        this.raycaster.set(this.player.getEyePosition(), this.player.getForward());
        this.raycaster.far = 58;
        onTarget = this.raycaster.intersectObjects(this.enemies.getRaycastTargets(), false).length > 0;
      }
      this.input.autoFireTrigger = this.input.autoFireArmed && onTarget;

      // Weapons (active in Bakery, Ship, and Gray-Box Ship Strike!)
      const weaponsEnabled = !frozen && (this.mode !== 'graybox' || (this.grayboxWing === 'ship' && !this.grayboxCameraOverride));
      this.weapons.update(dt, this.input, this.player, weaponsEnabled);

      // Interactable Check (E)
      const closest =
        frozen || (this.mode === 'graybox' && (this.grayboxWing !== 'ship' || this.grayboxCameraOverride))
          ? null
          : this.findClosestInteractable();
      this.hud.setInteractPrompt(Boolean(closest), closest?.label ?? '');
      if (closest && this.input.wasPressed('KeyE')) {
        closest.onInteract();
        shortcutConsumed = true;
      }

      // World-specific updates
      if (this.mode === 'graybox') {
        if (!this.grayboxCameraOverride) {
          const gbFx = this.graybox.update(dt, this.player.position);
          if (gbFx.jumpPadBoost > 0 && this.player.velocity.y < 10) {
            this.player.velocity.y = gbFx.jumpPadBoost;
            this.audio.playJump(true);
            this.hud.spawnComicPopup(
              'BOOST!',
              this.player.position.clone().add(new THREE.Vector3(0, 1.5, 0)),
              this.camera,
              '#2cf4e6'
            );
          }
          if (this.grayboxWing === 'ship') {
            this.enemies.update(dt, this.player.position);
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
        const fx = this.bakery.update(dt);
        if (this.mode === 'bakery') {
          if (fx.liftFactor > 0) {
            this.camera.position.y += fx.liftFactor * 2.1;
            this.camera.rotation.z = Math.sin(now * 0.01) * fx.liftFactor * 0.14;
          }
          if (fx.flashWhite > 0) {
            this.hud.setScreenFlash('#e8d6ff', Math.min(1, fx.flashWhite));
          }
        }
      } else {
        if (this.wakeUpFade > 0) {
          this.wakeUpFade = Math.max(0, this.wakeUpFade - dt * 1.15);
          this.hud.setScreenFlash('#e8d6ff', this.wakeUpFade);
        } else {
          this.hud.setScreenFlash('#e8d6ff', 0);
        }
        const shipFx = this.ship.update(dt, this.player.position);
        if (shipFx.jumpPadBoost > 0 && this.player.velocity.y < 10) {
          this.player.velocity.y = shipFx.jumpPadBoost;
          this.audio.playJump(true);
          this.hud.spawnComicPopup('BOOST!', this.player.position.clone().add(new THREE.Vector3(0, 1.5, 0)), this.camera, '#2cf4e6');
        }
        this.enemies.update(dt, this.player.position);
        this.updateShipZoneAndTriggers();

        // Adaptive horror <-> combat <-> boss music!
        const boss = this.enemies.getBoss();
        if (boss) {
          this.audio.setMood('boss');
        } else if (this.enemies.getActiveCombatCount() > 0) {
          this.audio.setMood('combat');
        } else {
          this.audio.setMood('horror');
        }
      }

      // Update Touch Controls button hints
      this.touchControls.updateState({
        showInteract: Boolean(closest),
        interactLabel: closest?.label,
        superReady: this.player.superCharge >= 100,
        grenadeReady: this.player.grenadeCooldown <= 0,
      });

      // Update HUD (reuses onTarget computed right before weapons update!)
      const spec = this.weapons.getCurrentSpec();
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
        bubbles: this.mode === 'ship' ? this.ship.bubbles : [],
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
    if (stepped || !isPhysicsMode || skipGrayboxPhysics || shortcutConsumed) {
      this.input.endFrame();
    }
  }
}
