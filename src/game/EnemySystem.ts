import * as THREE from 'three';
import { AudioEngine } from '../engine/AudioEngine';
import { COMEDY_ALIEN_BARKS, BOSS_BARKS } from './NarrativeData';
import { ModelFactory, type EnemyRig } from './ModelFactory';
import { prewarmEnemyTextures } from './EnemyTextures';
import { createCachedOptimizedEnemyRig, type EnemySubLimbs } from './EnemyModels';
import { LAYER_SKIP_NORMAL } from '../engine/SceneOptimizer';
import type { WeaponId } from './WeaponTypes';

let sharedBurstOctGeo: THREE.OctahedronGeometry | null = null;
let sharedProjSphereGeo: THREE.SphereGeometry | null = null;
let sharedShockRingGeo: THREE.RingGeometry | null = null;

function getSharedBurstOctGeo(): THREE.OctahedronGeometry {
  if (!sharedBurstOctGeo) {
    sharedBurstOctGeo = new THREE.OctahedronGeometry(0.16, 0);
    sharedBurstOctGeo.userData.sharedCached = true;
  }
  return sharedBurstOctGeo;
}

function getSharedProjSphereGeo(): THREE.SphereGeometry {
  if (!sharedProjSphereGeo) {
    sharedProjSphereGeo = new THREE.SphereGeometry(1.0, 10, 8);
    sharedProjSphereGeo.userData.sharedCached = true;
  }
  return sharedProjSphereGeo;
}

function getSharedShockRingGeo(): THREE.RingGeometry {
  if (!sharedShockRingGeo) {
    sharedShockRingGeo = new THREE.RingGeometry(0.7, 1.35, 32);
    sharedShockRingGeo.userData.sharedCached = true;
  }
  return sharedShockRingGeo;
}

export type EnemyType = 'skitter' | 'trooper' | 'brute' | 'stalker' | 'scavenger' | 'boss';

export type VignettePose = 'mixer_panic' | 'rolling_pin_binoculars' | 'mitt_admire' | 'cactus_frost';

export type EnemyAIState =
  | 'idle'
  | 'alert'
  | 'engage'
  | 'flank'
  | 'strafe'
  | 'cloak_stalk'
  | 'shield_advance'
  | 'telegraph'
  | 'attack'
  | 'recover'
  | 'stagger'
  | 'phase_roar'
  | 'dying';

export type BossAttackKind = 'fondue_fan' | 'shockwave_slam' | 'cleaver_sweep';

export interface EnemyProjectile {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  life: number;
  friendly?: boolean;
}

export interface ShockwaveRing {
  mesh: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  maxRadius: number;
  speed: number;
  hitPlayer: boolean;
}

interface DeathBurst {
  group: THREE.Group;
  pieces: { m: THREE.Mesh; v: THREE.Vector3 }[];
  elapsed: number;
}

export interface EnemyInstance {
  id: string;
  type: EnemyType;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  shieldMesh?: THREE.Mesh;
  innerChestMesh?: THREE.Object3D;
  jawMesh?: THREE.Object3D;
  hatMesh?: THREE.Object3D;
  apronMesh?: THREE.Object3D;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  subLimbs: EnemySubLimbs;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  vignettePose?: VignettePose;
  limbs: THREE.Object3D[];
  homePos: THREE.Vector3;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  hp: number;
  maxHp: number;
  speed: number;
  aggroRange: number;
  alerted: boolean;
  alive: boolean;
  attackCooldown: number;
  frostedTimer: number;
  burnTimer: number;
  flinchTimer: number;
  animPhase: number;
  stridePhase: number;
  bossPhase: number;
  barkCooldown: number;
  hitMeshes: THREE.Object3D[];

  // Tactical AI & Animation State Machine
  aiState: EnemyAIState;
  stateTimer: number;
  telegraphTimer: number;
  telegraphDuration: number;
  staggerTimer: number;
  poiseDamage: number;
  flankSign: number;
  strafeTimer: number;
  burstShotsLeft: number;
  burstShotTimer: number;
  lungeDir: THREE.Vector3;
  attackLanded: boolean;
  bossAttackKind: BossAttackKind;
  bossAttackIndex: number;
  scavengerAttackKind: 'melee' | 'fling';
  telegraphRing?: THREE.Mesh;
  deathTimer: number;
  deathDir: THREE.Vector3;
  moveSpeedRatio: number;
  yaw: number;
  patrolTarget: THREE.Vector3;
  patrolPauseTimer: number;
  stuckTimer: number;
  lastPosCheck: THREE.Vector3;
  repositionTimer: number;
  chargeTimer: number;
  lastKnownPlayerPos: THREE.Vector3;
  hasLastKnownPos: boolean;
}

export interface EnemySystemCallbacks {
  onPlayerDamage: (amount: number) => void;
  onPlayerIncomingAttack?: (origin: THREE.Vector3, damage: number, isProjectile: boolean) => {
    finalDamage: number;
    parried: boolean;
    reflectDir?: THREE.Vector3;
  };
  castWorldRay?: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => { distance: number } | null;
  isZoneVisible?: (x: number, z: number) => boolean;
  onEnemyKilled: (enemy: EnemyInstance) => void;
  onBossDefeated: (pos: THREE.Vector3) => void;
  onSubtitle: (speaker: string, text: string, duration?: number) => void;
  onComicPopup: (text: string, worldPos: THREE.Vector3, color?: string) => void;
  onDamageNumber: (amount: number, crit: boolean, worldPos: THREE.Vector3) => void;
  onHitConfirm: (crit: boolean, kill: boolean) => void;
}

function wrapAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function turnAngleTowards(current: number, target: number, maxStep: number): number {
  const diff = wrapAngle(target - current);
  if (Math.abs(diff) <= maxStep) return target;
  return wrapAngle(current + Math.sign(diff) * maxStep);
}

/**
 * AAA Alien Enemy AI, Procedural 2-Bone Animation & Grand Overlord Gordon-X9 Boss System
 * - Tactical squad alert propagation, inter-enemy separation & 5-feeler obstacle steering
 * - Role-distinct Destiny/Halo/Prey AI states (flankers, strafe gunners, cloak stalkers, shield phalanx, 3-phase boss)
 * - Readable visual & audio attack telegraphs, precision-crit staggers & animated death collapses
 * - Full elemental Frosting/Siphon/Steam + Torch "BRÛLÉED SHATTER!" combos & Waffle Shield parrying
 */
export class EnemySystem {
  public enemies: EnemyInstance[] = [];
  private projectiles: EnemyProjectile[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private deathBursts: DeathBurst[] = [];
  private scene: THREE.Scene;
  private audio: AudioEngine;
  private callbacks: EnemySystemCallbacks;
  private idCounter = 0;
  private prevPlayerPos = new THREE.Vector3();
  private playerVelEst = new THREE.Vector3();
  private hasPrevPlayerPos = false;
  private cachedRaycastTargets: THREE.Object3D[] = [];
  private raycastTargetsDirty = true;
  // Zero-GC scratch vectors reused across hot update() loops
  private readonly _toPlayer = new THREE.Vector3();
  private readonly _dirToPlayer = new THREE.Vector3();
  private readonly _rightPerp = new THREE.Vector3();
  private readonly _desiredDir = new THREE.Vector3();
  private readonly _sepDirA = new THREE.Vector3();
  private readonly _sepDirB = new THREE.Vector3();
  private readonly _rayOrigin = new THREE.Vector3();
  private readonly _rayTarget = new THREE.Vector3();
  private readonly _rayDiff = new THREE.Vector3();
  private readonly _muzzleWorld = new THREE.Vector3();
  public telemetry = {
    telegraphCancelledByStaggerCount: 0,
    bruteFrontalShieldBlocks: 0,
    bruteFlankBypassHits: 0,
    trooperLoSChecksBlocked: 0,
    stalkerUncloakRanges: [] as number[],
    telegraphDurationsMs: {} as Record<string, number[]>,
    bossAttacksByPhase: { 1: 0, 2: 0, 3: 0 } as Record<number, number>,
  };

  private enemyTexturesPrewarmed = false;

  constructor(scene: THREE.Scene, audio: AudioEngine, callbacks: EnemySystemCallbacks) {
    this.scene = scene;
    this.audio = audio;
    this.callbacks = callbacks;
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (
        mesh.geometry &&
        !mesh.geometry.userData?.sharedCached &&
        !disposedGeos.has(mesh.geometry) &&
        typeof mesh.geometry.dispose === 'function'
      ) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          for (const m of mesh.material) {
            if (m && !m.userData?.sharedCached && !disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          }
        } else if (
          !mesh.material.userData?.sharedCached &&
          !disposedMats.has(mesh.material) &&
          typeof mesh.material.dispose === 'function'
        ) {
          disposedMats.add(mesh.material);
          mesh.material.dispose();
        }
      }
    });
  }

  public clear(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      this.disposeObjectTree(e.group);
      if (e.telegraphRing) {
        this.scene.remove(e.telegraphRing);
        this.disposeObjectTree(e.telegraphRing);
      }
    }
    this.enemies = [];
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      this.disposeObjectTree(p.mesh);
    }
    this.projectiles = [];
    for (const s of this.shockwaves) {
      this.scene.remove(s.mesh);
      this.disposeObjectTree(s.mesh);
    }
    this.shockwaves = [];
    for (const b of this.deathBursts) {
      this.scene.remove(b.group);
      this.disposeObjectTree(b.group);
    }
    this.deathBursts = [];
    this.hasPrevPlayerPos = false;
    this.raycastTargetsDirty = true;
    this.cachedRaycastTargets.length = 0;
    this.telemetry = {
      telegraphCancelledByStaggerCount: 0,
      bruteFrontalShieldBlocks: 0,
      bruteFlankBypassHits: 0,
      trooperLoSChecksBlocked: 0,
      stalkerUncloakRanges: [],
      telegraphDurationsMs: {},
      bossAttacksByPhase: { 1: 0, 2: 0, 3: 0 },
    };
  }

  public populateAlienShip(): void {
    this.clear();

    // Wing 1: Detention Corridor (first encounters after grabbing Chef Knife!)
    this.spawn('skitter', new THREE.Vector3(0.5, 0, -10.5), 11);
    this.spawn('trooper', new THREE.Vector3(-1.8, 0, -16.5), 14);

    // Central Atrium Guards
    this.spawn('skitter', new THREE.Vector3(-5, 0, -28), 15);
    this.spawn('trooper', new THREE.Vector3(5, 0, -35), 16);

    // Wing 2 (West): Mess Hall & Test Kitchen (comedy aliens inspecting your gear!)
    this.spawn('trooper', new THREE.Vector3(-25, 0, -26.8), 15);
    this.spawn('trooper', new THREE.Vector3(-29, 0, -33.2), 16);
    this.spawn('skitter', new THREE.Vector3(-21, 0, -37), 15);
    this.spawn('brute', new THREE.Vector3(-34, 0, -34), 17);

    // Wing 3 (East): Hydroponics & Cryo Storage (horror stalkers + vertical combat!)
    this.spawn('stalker', new THREE.Vector3(18, 0, -32), 16);
    this.spawn('skitter', new THREE.Vector3(26, 0, -28), 15);
    this.spawn('brute', new THREE.Vector3(31, 0, -37), 17);
    this.spawn('trooper', new THREE.Vector3(34, 4.05, -29), 18);
    this.spawn('stalker', new THREE.Vector3(35, 4.05, -38), 16);
  }

  public populateStrikeGraybox(): void {
    this.clear();

    // Encounter 1: Zone 1 Detention Block & Security Concourse (4 enemies)
    this.spawn('skitter', new THREE.Vector3(-3, 0, -4), 16);
    this.spawn('skitter', new THREE.Vector3(4, 0, -7), 16);
    this.spawn('trooper', new THREE.Vector3(0, 0, -11.5), 18);
    this.spawn('trooper', new THREE.Vector3(-8, 4.05, -14), 22);

    // Encounter 2: Zone 2 Cryo-Cargo Conveyor Trench (6 enemies)
    this.spawn('skitter', new THREE.Vector3(-4, 0, -40), 22);
    this.spawn('skitter', new THREE.Vector3(5, 0, -44), 22);
    this.spawn('trooper', new THREE.Vector3(-6, 4.65, -54), 26);
    this.spawn('trooper', new THREE.Vector3(6, 4.65, -54), 26);
    this.spawn('stalker', new THREE.Vector3(12, 0, -62), 20);
    this.spawn('brute', new THREE.Vector3(0, 0, -70), 22);

    // Encounter 3: Zone 3 3-Tier Central Culinary Atrium (6 enemies)
    this.spawn('skitter', new THREE.Vector3(-8, 0, -94), 20);
    this.spawn('skitter', new THREE.Vector3(8, 0, -98), 20);
    this.spawn('trooper', new THREE.Vector3(-19.5, 4.45, -104), 26);
    this.spawn('trooper', new THREE.Vector3(19.5, 4.45, -108), 26);
    this.spawn('brute', new THREE.Vector3(0, 0, -114), 20);
    this.spawn('stalker', new THREE.Vector3(10, 0, -118), 20);

    // Encounter 4A: Zone 4A West Mess Hall, Test Kitchen & Sub-Zero Freezer (8 enemies)
    this.spawn('trooper', new THREE.Vector3(-46, 0, -98), 18);
    this.spawn('trooper', new THREE.Vector3(-53, 0, -104), 18);
    this.spawn('skitter', new THREE.Vector3(-44, 0, -110), 18);
    this.spawn('skitter', new THREE.Vector3(-58, 0, -112), 18);
    this.spawn('brute', new THREE.Vector3(-64, 0, -106), 19);
    this.spawn('stalker', new THREE.Vector3(-73, 0, -104), 18);
    this.spawn('stalker', new THREE.Vector3(-79, 0, -114), 18);
    this.spawn('brute', new THREE.Vector3(-75, 0, -120), 18);

    // Encounter 4B: Zone 4B East Hydroponics Bio-Dome Chasm & Control Deck (7 enemies)
    this.spawn('stalker', new THREE.Vector3(46, -2.0, -100), 20);
    this.spawn('stalker', new THREE.Vector3(52, -2.0, -112), 20);
    this.spawn('trooper', new THREE.Vector3(55, 4.82, -88.2), 24);
    this.spawn('trooper', new THREE.Vector3(66.2, 4.82, -108), 24);
    this.spawn('skitter', new THREE.Vector3(73, 6.05, -100), 20);
    this.spawn('skitter', new THREE.Vector3(75, 6.05, -110), 20);
    this.spawn('brute', new THREE.Vector3(76, 6.05, -116), 20);

    // Encounter 5: Zone 5 Orbital Viewing Promenade Honor Guard Gauntlet (7 enemies)
    this.spawn('skitter', new THREE.Vector3(-6, 0, -138), 22);
    this.spawn('skitter', new THREE.Vector3(6, 0, -140), 22);
    this.spawn('trooper', new THREE.Vector3(-13.5, 4.75, -158), 28);
    this.spawn('trooper', new THREE.Vector3(13.5, 4.75, -158), 28);
    this.spawn('stalker', new THREE.Vector3(0, 1.5, -158), 22);
    this.spawn('brute', new THREE.Vector3(-5, 3.0, -176), 22);
    this.spawn('brute', new THREE.Vector3(5, 3.0, -176), 22);
  }

  public populateStrikeCampaign(): void {
    this.clear();

    // Encounter 1: Zone 1 Detention Block & Security Concourse (4 enemies)
    this.spawn('skitter', new THREE.Vector3(-3, 0, -4), 16);
    this.spawn('skitter', new THREE.Vector3(4, 0, -7), 16);
    this.spawn('scavenger', new THREE.Vector3(0, 0, -11.5), 18, 'mitt_admire');
    this.spawn('trooper', new THREE.Vector3(-8, 4.05, -14), 22);

    // Encounter 2: Zone 2 Cryo-Cargo Conveyor Trench (7 enemies)
    this.spawn('skitter', new THREE.Vector3(-4, 0, -40), 22);
    this.spawn('skitter', new THREE.Vector3(5, 0, -44), 22);
    this.spawn('scavenger', new THREE.Vector3(-8.5, 0, -48), 20);
    this.spawn('trooper', new THREE.Vector3(-6, 4.65, -54), 26);
    this.spawn('trooper', new THREE.Vector3(6, 4.65, -54), 26);
    this.spawn('stalker', new THREE.Vector3(12, 0, -62), 20);
    this.spawn('brute', new THREE.Vector3(0, 0, -70), 22);

    // Encounter 3: Zone 3 3-Tier Central Culinary Atrium (7 enemies)
    this.spawn('skitter', new THREE.Vector3(-8, 0, -94), 20);
    this.spawn('skitter', new THREE.Vector3(8, 0, -98), 20);
    this.spawn('scavenger', new THREE.Vector3(-6.5, 0, -96), 20, 'mitt_admire');
    this.spawn('trooper', new THREE.Vector3(-19.5, 4.45, -104), 26);
    this.spawn('trooper', new THREE.Vector3(19.5, 4.45, -108), 26);
    this.spawn('brute', new THREE.Vector3(0, 0, -114), 20);
    this.spawn('stalker', new THREE.Vector3(10, 0, -118), 20);

    // Encounter 4A: Zone 4A West Mess Hall, Test Kitchen & Sub-Zero Freezer (9 enemies + Comedy Vignettes!)
    this.spawn('scavenger', new THREE.Vector3(-48, 0, -98), 16, 'rolling_pin_binoculars');
    this.spawn('scavenger', new THREE.Vector3(-54, 0, -101.2), 16, 'mixer_panic');
    this.spawn('scavenger', new THREE.Vector3(-44, 0, -106), 18, 'mitt_admire');
    this.spawn('skitter', new THREE.Vector3(-44, 0, -110), 18);
    this.spawn('skitter', new THREE.Vector3(-58, 0, -112), 18);
    this.spawn('brute', new THREE.Vector3(-64, 0, -106), 19);
    this.spawn('stalker', new THREE.Vector3(-73, 0, -104), 18);
    this.spawn('stalker', new THREE.Vector3(-79, 0, -114), 18);
    this.spawn('brute', new THREE.Vector3(-75, 0, -120), 18);

    // Encounter 4B: Zone 4B East Hydroponics Bio-Dome Chasm & Control Deck (8 enemies)
    this.spawn('stalker', new THREE.Vector3(46, -2.0, -100), 20);
    this.spawn('stalker', new THREE.Vector3(52, -2.0, -112), 20);
    this.spawn('scavenger', new THREE.Vector3(48.5, -2.0, -94.5), 18, 'cactus_frost');
    this.spawn('trooper', new THREE.Vector3(55, 4.82, -88.2), 24);
    this.spawn('trooper', new THREE.Vector3(66.2, 4.82, -108), 24);
    this.spawn('skitter', new THREE.Vector3(73, 6.05, -100), 20);
    this.spawn('skitter', new THREE.Vector3(75, 6.05, -110), 20);
    this.spawn('brute', new THREE.Vector3(76, 6.05, -116), 20);

    // Encounter 5: Zone 5 Orbital Viewing Promenade Honor Guard Gauntlet (7 enemies)
    this.spawn('skitter', new THREE.Vector3(-6, 0, -138), 22);
    this.spawn('skitter', new THREE.Vector3(6, 0, -140), 22);
    this.spawn('trooper', new THREE.Vector3(-13.5, 4.75, -158), 28);
    this.spawn('trooper', new THREE.Vector3(13.5, 4.75, -158), 28);
    this.spawn('stalker', new THREE.Vector3(0, 1.5, -158), 22);
    this.spawn('brute', new THREE.Vector3(-5, 3.0, -176), 22);
    this.spawn('brute', new THREE.Vector3(5, 3.0, -176), 22);
  }

  public spawnBoss(pos = new THREE.Vector3(0, 0.9, -73)): EnemyInstance {
    const boss = this.spawn('boss', pos.clone(), 46);
    boss.alerted = true;
    boss.aiState = 'engage';
    boss.attackCooldown = 1.45;
    this.audio.playAlienBark(0.58);
    this.callbacks.onSubtitle('OVERLORD GORDON-X9', BOSS_BARKS[0], 5.0);
    return boss;
  }

  public spawn(
    type: EnemyType,
    pos: THREE.Vector3,
    aggroRange = 16,
    vignettePose?: VignettePose
  ): EnemyInstance {
    if (!this.enemyTexturesPrewarmed) {
      this.enemyTexturesPrewarmed = true;
      prewarmEnemyTextures();
    }
    let hp = 85;
    let speed = 4.2;
    let rig: EnemyRig;

    if (type === 'skitter') {
      hp = 60;
      speed = 7.4;
      rig = createCachedOptimizedEnemyRig('skitter', () => ModelFactory.createSkitterModel());
    } else if (type === 'trooper') {
      hp = 105;
      speed = 4.9;
      rig = createCachedOptimizedEnemyRig('trooper', () => ModelFactory.createTrooperModel());
    } else if (type === 'scavenger') {
      hp = 75;
      speed = 5.9;
      const propType =
        vignettePose === 'rolling_pin_binoculars'
          ? 'rollingPin'
          : vignettePose === 'mixer_panic' || vignettePose === 'cactus_frost'
            ? 'ladle'
            : 'whisk';
      rig = createCachedOptimizedEnemyRig(`scavenger:${propType}`, () => ModelFactory.createScavengerModel(propType));
    } else if (type === 'brute') {
      hp = 210;
      speed = 3.85;
      rig = createCachedOptimizedEnemyRig('brute', () => ModelFactory.createBruteModel());
    } else if (type === 'stalker') {
      hp = 125;
      speed = 7.0;
      rig = createCachedOptimizedEnemyRig('stalker', () => ModelFactory.createStalkerModel());
    } else {
      hp = 1450;
      speed = 5.4;
      rig = createCachedOptimizedEnemyRig('boss', () => ModelFactory.createBossGordonX9Model());
    }

    rig.group.position.copy(pos);

    const id = `enemy_${++this.idCounter}`;
    const hitMeshes: THREE.Object3D[] = [];
    rig.body.userData = { enemyId: id, part: 'body' };
    rig.head.userData = { enemyId: id, part: 'head' };
    hitMeshes.push(rig.body, rig.head);

    // Generous zero-render Destiny/Halo raycast hit proxies covering full pauldrons/torso/hips & precision head bubble!
    const proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const bodyProxyGeo =
      type === 'boss'
        ? new THREE.CylinderGeometry(1.42, 1.14, 2.32, 10)
        : type === 'brute'
          ? new THREE.CylinderGeometry(0.92, 0.84, 1.85, 8)
          : type === 'skitter'
            ? new THREE.SphereGeometry(0.60, 8, 6)
            : new THREE.CylinderGeometry(0.50, 0.42, 1.32, 8);
    const bodyProxy = new THREE.Mesh(bodyProxyGeo, proxyMat);
    bodyProxy.position.set(
      0,
      type === 'boss' ? 1.18 : type === 'brute' ? 0.56 : type === 'skitter' ? 0.08 : 0.36,
      type === 'skitter' ? -0.08 : 0
    );
    bodyProxy.layers.set(LAYER_SKIP_NORMAL);
    bodyProxy.userData = { enemyId: id, part: 'body' };
    rig.torsoPivot.add(bodyProxy);
    hitMeshes.push(bodyProxy);

    const headProxyR = type === 'boss' ? 0.84 : type === 'brute' ? 0.46 : type === 'skitter' ? 0.34 : 0.32;
    const headProxy = new THREE.Mesh(new THREE.SphereGeometry(headProxyR, 8, 6), proxyMat);
    headProxy.position.set(0, type === 'boss' ? 0.14 : 0.04, 0);
    headProxy.layers.set(LAYER_SKIP_NORMAL);
    headProxy.userData = { enemyId: id, part: 'head' };
    rig.headPivot.add(headProxy);
    hitMeshes.push(headProxy);

    if (rig.shield) {
      rig.shield.userData = { enemyId: id, part: 'shield' };
      hitMeshes.push(rig.shield);
    }

    // Ground telegraph warning ring for heavy AoE/slam enemies (Brute & Gordon-X9!)
    let telegraphRing: THREE.Mesh | undefined;
    if (type === 'brute' || type === 'boss') {
      telegraphRing = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.72, 28),
        new THREE.MeshBasicMaterial({
          color: type === 'boss' ? 0xffae2b : 0xff5a2b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        })
      );
      telegraphRing.rotation.x = -Math.PI / 2;
      telegraphRing.visible = false;
      telegraphRing.layers.set(LAYER_SKIP_NORMAL);
      this.scene.add(telegraphRing);
    }

    const inst: EnemyInstance = {
      id,
      type,
      group: rig.group,
      bodyMesh: rig.body,
      headMesh: rig.head,
      shieldMesh: rig.shield,
      innerChestMesh: rig.innerChest,
      jawMesh: rig.jaw,
      hatMesh: rig.hat,
      apronMesh: rig.apron,
      torsoPivot: rig.torsoPivot,
      headPivot: rig.headPivot,
      subLimbs: rig.subLimbs,
      hitFlashMaterials: rig.hitFlashMaterials,
      vignettePose,
      limbs: rig.limbs,
      homePos: pos.clone(),
      position: pos.clone(),
      velocity: new THREE.Vector3(),
      hp,
      maxHp: hp,
      speed,
      aggroRange,
      alerted: false,
      alive: true,
      attackCooldown: 0.9 + Math.random() * 0.75,
      frostedTimer: 0,
      burnTimer: 0,
      flinchTimer: 0,
      animPhase: Math.random() * 10,
      stridePhase: Math.random() * Math.PI * 2,
      bossPhase: 1,
      barkCooldown: 3 + Math.random() * 5,
      hitMeshes,
      aiState: 'idle',
      stateTimer: 0,
      telegraphTimer: 0,
      telegraphDuration: 0,
      staggerTimer: 0,
      poiseDamage: 0,
      flankSign: this.idCounter % 2 === 0 ? 1 : -1,
      strafeTimer: 1.4 + Math.random() * 1.4,
      burstShotsLeft: 0,
      burstShotTimer: 0,
      lungeDir: new THREE.Vector3(0, 0, 1),
      attackLanded: false,
      bossAttackKind: 'fondue_fan',
      bossAttackIndex: 0,
      scavengerAttackKind: 'fling',
      telegraphRing,
      deathTimer: 0,
      deathDir: new THREE.Vector3(0, 0, -1),
      moveSpeedRatio: 0,
      yaw: 0,
      patrolTarget: pos.clone(),
      patrolPauseTimer: Math.random() * 1.1,
      stuckTimer: 0,
      lastPosCheck: pos.clone(),
      repositionTimer: 1.5 + Math.random() * 1.8,
      chargeTimer: 0,
      lastKnownPlayerPos: pos.clone(),
      hasLastKnownPos: false,
    };

    this.scene.add(rig.group);
    this.enemies.push(inst);
    this.raycastTargetsDirty = true;
    return inst;
  }

  public getRaycastTargets(): THREE.Object3D[] {
    if (this.raycastTargetsDirty) {
      this.cachedRaycastTargets.length = 0;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        for (const m of e.hitMeshes) this.cachedRaycastTargets.push(m);
      }
      this.raycastTargetsDirty = false;
    }
    return this.cachedRaycastTargets;
  }

  public getBoss(): EnemyInstance | null {
    return this.enemies.find((e) => e.type === 'boss' && e.alive) ?? null;
  }

  public getActiveCombatCount(): number {
    return this.enemies.filter((e) => e.alive && e.alerted).length;
  }

  private resetVignettePose(e: EnemyInstance): void {
    e.group.rotation.z = 0;
    e.torsoPivot.rotation.set(0, 0, 0);
    e.headPivot.rotation.set(0, 0, 0);
    e.headMesh.rotation.set(0, 0, 0);
    if (e.jawMesh) e.jawMesh.rotation.set(0, 0, 0);
    if (e.subLimbs.elbowL) e.subLimbs.elbowL.rotation.x = e.type === 'trooper' ? -1.18 : -0.78;
    if (e.subLimbs.elbowR) e.subLimbs.elbowR.rotation.x = e.type === 'trooper' ? -1.05 : -0.78;
    for (const limb of e.limbs) {
      limb.rotation.set(0, 0, 0);
    }
  }

  private recordTelegraph(e: EnemyInstance, baseDurationSec: number): void {
    // Organic ±8% pacing variance so telegraphs stay human-readable without robotic identical timings!
    const variance = 0.92 + Math.random() * 0.16;
    const durationSec = baseDurationSec * variance;
    e.aiState = 'telegraph';
    e.telegraphDuration = durationSec;
    e.telegraphTimer = durationSec;
    const ms = Math.round(durationSec * 1000);
    if (!this.telemetry.telegraphDurationsMs[e.type]) {
      this.telemetry.telegraphDurationsMs[e.type] = [];
    }
    this.telemetry.telegraphDurationsMs[e.type].push(ms);
  }

  private countActiveAttackers(category: 'melee' | 'ranged', excludeId: string): number {
    let n = 0;
    for (const other of this.enemies) {
      if (!other.alive || other.id === excludeId) continue;
      if (other.aiState !== 'telegraph' && other.aiState !== 'attack') continue;
      const isRanged =
        other.type === 'trooper' ||
        other.type === 'boss' ||
        (other.type === 'scavenger' && other.scavengerAttackKind === 'fling');
      if ((category === 'ranged' && isRanged) || (category === 'melee' && !isRanged)) {
        n++;
      }
    }
    return n;
  }

  private getWeaponMuzzlePos(e: EnemyInstance, fallbackY: number): THREE.Vector3 {
    if (e.subLimbs.weaponPivot) {
      e.group.updateMatrixWorld(true);
      e.subLimbs.weaponPivot.getWorldPosition(this._muzzleWorld);
      if (this._muzzleWorld.distanceToSquared(e.position) < 25) {
        return this._muzzleWorld.clone();
      }
    }
    return e.position.clone().add(new THREE.Vector3(0, fallbackY, 0));
  }

  /**
   * Gunfire, Explosion & Breakout Sound Propagation:
   * Alerts nearby enemies within hearing radius so rooms erupt into dynamic squad combat!
   */
  public alertSound(origin: THREE.Vector3, radius = 22.0): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.position.x - origin.x, e.position.z - origin.z);
      const dy = Math.abs(e.position.y - origin.y);
      if (d <= radius && dy < 7.5) {
        e.lastKnownPlayerPos.copy(origin);
        e.hasLastKnownPos = true;
        if (!e.alerted) {
          e.alerted = true;
          e.aiState = 'alert';
          e.stateTimer = 0.20 + Math.random() * 0.12;
          this.resetVignettePose(e);
          this.alertSquadAround(e.position, 15.0, e.id);
        }
      }
    }
  }

  private alertSquadAround(origin: THREE.Vector3, radius = 15.5, sourceId?: string): void {
    for (const ally of this.enemies) {
      if (!ally.alive || ally.alerted || ally.id === sourceId) continue;
      const d = Math.hypot(ally.position.x - origin.x, ally.position.z - origin.z);
      const dy = Math.abs(ally.position.y - origin.y);
      if (d <= radius && dy < 6.5) {
        ally.alerted = true;
        ally.aiState = 'alert';
        ally.stateTimer = 0.20 + Math.random() * 0.14;
        this.resetVignettePose(ally);
      }
    }
  }

  private triggerStagger(e: EnemyInstance, duration = 1.05): void {
    if (!e.alive || e.aiState === 'phase_roar') return;
    if (e.aiState === 'telegraph') {
      this.telemetry.telegraphCancelledByStaggerCount++;
    }
    this.resetVignettePose(e);
    e.aiState = 'stagger';
    e.staggerTimer = Math.max(e.staggerTimer, duration);
    e.telegraphTimer = 0;
    e.telegraphDuration = 0;
    if (e.subLimbs.telegraphGlow) e.subLimbs.telegraphGlow.visible = false;
    if (e.subLimbs.exhaustFlames) e.subLimbs.exhaustFlames.visible = false;
    if (e.telegraphRing) e.telegraphRing.visible = false;
    e.attackCooldown = Math.max(e.attackCooldown, 0.75);
  }

  public damageEnemy(
    enemyId: string,
    part: 'head' | 'body' | 'shield',
    rawDamage: number,
    weaponId: WeaponId | 'grenade',
    hitPoint: THREE.Vector3
  ): void {
    const e = this.enemies.find((x) => x.id === enemyId && x.alive);
    if (!e) return;

    if (!e.alerted) {
      e.alerted = true;
      e.aiState = 'alert';
      e.stateTimer = 0.22;
      this.resetVignettePose(e);
      this.alertSquadAround(e.position, 13.5, e.id);
    }
    e.flinchTimer = 0.065;

    let dmg = rawDamage;
    let isCrit = part === 'head';

    // Sheet-Pan Brute shield deflection (flanking or heat/explosive weapons bypass!)
    const bypassShield =
      weaponId === 'torch' ||
      weaponId === 'grenade' ||
      weaponId === 'siphon' ||
      weaponId === 'rollingpin' ||
      weaponId === 'waffle';
    if (part === 'shield' && !bypassShield && e.aiState !== 'stagger' && e.aiState !== 'recover') {
      dmg *= 0.2;
      this.telemetry.bruteFrontalShieldBlocks++;
      this.callbacks.onComicPopup('CLANG!', hitPoint, '#2cf4e6');
    } else {
      if (e.type === 'brute' && (part !== 'shield' || bypassShield || e.aiState === 'stagger')) {
        this.telemetry.bruteFlankBypassHits++;
      }
      if (isCrit) {
        dmg *= 1.95;
      }
    }

    // Elemental Frosting / Siphon / Steam + Torch "BRÛLÉED SHATTER!" Combo!!
    let triggeredShatter = false;
    if (weaponId === 'frosting' || weaponId === 'siphon' || weaponId === 'steam') {
      const chillDur = weaponId === 'siphon' ? 5.5 : weaponId === 'steam' ? 3.0 : 5.0;
      e.frostedTimer = Math.max(e.frostedTimer, chillDur);
      if (Math.random() < 0.35) {
        const tag = weaponId === 'steam' ? 'STEAMED!' : weaponId === 'siphon' ? 'WHIPPED!' : 'GLAZED!';
        this.callbacks.onComicPopup(tag, hitPoint, weaponId === 'steam' ? '#2cf4e6' : '#ff5da2');
      }
    } else if (weaponId === 'torch') {
      if (e.frostedTimer > 0) {
        e.frostedTimer = 0;
        dmg += 68;
        isCrit = true;
        triggeredShatter = true;
        this.audio.playShatterCombo();
        this.callbacks.onComicPopup('BRÛLÉED SHATTER!!', hitPoint.clone().add(new THREE.Vector3(0, 0.5, 0)), '#ffae2b');
      } else {
        e.burnTimer = 3.2;
      }
    } else if (weaponId === 'knife' && isCrit) {
      this.callbacks.onComicPopup('SLICED!', hitPoint, '#2cf4e6');
    } else if (weaponId === 'shotgun' && rawDamage > 15 && Math.random() < 0.25) {
      this.callbacks.onComicPopup('BREADED!', hitPoint, '#fff3d6');
    } else if (weaponId === 'rollingpin') {
      this.callbacks.onComicPopup('FLATTENED!', hitPoint, '#ffae2b');
    } else if (weaponId === 'waffle') {
      this.callbacks.onComicPopup('WAFFLED!', hitPoint, '#2cf4e6');
    } else if (weaponId === 'boomerang' && isCrit) {
      this.callbacks.onComicPopup('SLICE RETURN!', hitPoint, '#2cf4e6');
    } else if (weaponId === 'cookie' && isCrit) {
      this.callbacks.onComicPopup('CRISPED!', hitPoint, '#ffae2b');
    }

    e.hp -= dmg;
    this.callbacks.onDamageNumber(Math.round(dmg), isCrit, hitPoint);

    // Tactical reactions: Rewarding Precision Headshot Staggers (0.95s–1.65s), Cloak Break & Evasive Sidestep!
    if (e.hp > 0) {
      if (e.type === 'stalker' && e.aiState === 'cloak_stalk') {
        this.triggerStagger(e, 1.15);
        this.callbacks.onComicPopup('UNCLOAKED!', hitPoint.clone().add(new THREE.Vector3(0, 0.4, 0)), '#52f6ff');
      } else if (triggeredShatter) {
        this.triggerStagger(e, e.type === 'boss' ? 1.55 : e.type === 'brute' ? 1.5 : 1.15);
      } else if (isCrit) {
        e.poiseDamage += dmg;
        if (e.type === 'boss') {
          if (e.poiseDamage >= 220) {
            e.poiseDamage = 0;
            this.triggerStagger(e, 1.65);
          }
        } else if (dmg >= 20 || e.poiseDamage >= 36) {
          e.poiseDamage = 0;
          this.triggerStagger(e, e.type === 'brute' ? 1.48 : 1.05);
        }
      } else if (e.type === 'trooper' && e.aiState === 'strafe' && Math.random() < 0.35) {
        e.flankSign *= -1;
        e.strafeTimer = 0.85;
      }
    }

    // Physical knockback kick on heavy hits
    const kb =
      weaponId === 'rollingpin'
        ? 1.15
        : weaponId === 'waffle'
          ? 0.95
          : weaponId === 'grenade'
            ? 0.85
            : weaponId === 'siphon'
              ? 0.65
              : weaponId === 'shotgun'
                ? 0.55
                : weaponId === 'knife'
                  ? 0.45
                  : weaponId === 'boomerang' || weaponId === 'steam'
                    ? 0.35
                    : 0;
    if (e.type !== 'boss' && kb > 0) {
      const away = e.position.clone().sub(hitPoint);
      away.y = 0;
      if (away.lengthSq() > 0.001) {
        away.normalize();
        if (!this.isBlockedByWorld(e.position, away, kb + 0.4)) {
          e.position.addScaledVector(away, kb);
        }
      }
    }

    // Boss Multi-Phase Transitions (with dramatic phase roar + exposed cyber-chassis!)
    if (e.type === 'boss' && e.hp > 0) {
      const ratio = e.hp / e.maxHp;
      const arenaFloorY = e.homePos.y > 2.5 ? 3.0 : 0.0;
      const addZ = e.homePos.z + 10;
      if (e.bossPhase === 1 && ratio < 0.65) {
        e.bossPhase = 2;
        if (e.subLimbs.phase1Armor) e.subLimbs.phase1Armor.visible = false;
        if (e.apronMesh) e.apronMesh.visible = false;
        if (e.innerChestMesh) e.innerChestMesh.visible = true;
        this.spawnDeathBurst(e.position.clone().add(new THREE.Vector3(0, 2.8, 0)), 0xe6b646);
        e.aiState = 'phase_roar';
        e.stateTimer = 0.85;
        e.telegraphTimer = 0;
        e.telegraphDuration = 0;
        if (e.telegraphRing) e.telegraphRing.visible = false;
        this.audio.playAlienBark(0.5);
        this.callbacks.onSubtitle('OVERLORD GORDON-X9', BOSS_BARKS[3], 5.0);
        this.spawn('skitter', new THREE.Vector3(-8, arenaFloorY, addZ), 40);
        this.spawn('skitter', new THREE.Vector3(8, arenaFloorY, addZ), 40);
        this.spawnShockwave(new THREE.Vector3(e.position.x, arenaFloorY, e.position.z));
      } else if (e.bossPhase === 2 && ratio < 0.32) {
        e.bossPhase = 3;
        if (e.subLimbs.phase1Armor) e.subLimbs.phase1Armor.visible = false;
        if (e.apronMesh) e.apronMesh.visible = false;
        if (e.innerChestMesh) e.innerChestMesh.visible = true;
        e.aiState = 'phase_roar';
        e.stateTimer = 0.85;
        e.telegraphTimer = 0;
        e.telegraphDuration = 0;
        if (e.telegraphRing) e.telegraphRing.visible = false;
        this.audio.playAlienBark(0.45);
        this.callbacks.onSubtitle('OVERLORD GORDON-X9', BOSS_BARKS[4], 5.0);
        this.spawn('trooper', new THREE.Vector3(-9, arenaFloorY, addZ + 5), 40);
        this.spawn('trooper', new THREE.Vector3(9, arenaFloorY, addZ + 5), 40);
        this.spawnShockwave(new THREE.Vector3(e.position.x, arenaFloorY, e.position.z));
      }
    }

    const killed = e.hp <= 0;
    this.audio.playHitmarker(isCrit, killed);
    this.callbacks.onHitConfirm(isCrit, killed);

    if (killed) {
      const knockDir = e.position.clone().sub(hitPoint);
      knockDir.y = 0;
      if (knockDir.lengthSq() > 0.001) knockDir.normalize();
      else knockDir.set(0, 0, -1);
      this.killEnemy(e, knockDir);
    }
  }

  public applyAreaDamage(
    center: THREE.Vector3,
    radius: number,
    maxDamage: number,
    source: 'grenade' | 'siphon' | 'rollingpin' | 'steam' = 'grenade'
  ): void {
    for (const e of [...this.enemies]) {
      if (!e.alive) continue;
      const enemyMid = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 2.6 : 0.95, 0));
      const dist = enemyMid.distanceTo(center);
      if (dist <= radius + (e.type === 'boss' ? 1.55 : 0.45)) {
        const falloff = Math.max(0.35, 1 - (dist / Math.max(0.5, radius)) * 0.55);
        this.damageEnemy(e.id, 'body', maxDamage * falloff, source, enemyMid);
      }
    }
  }

  public damageAlongSegment(
    prevPos: THREE.Vector3,
    nextPos: THREE.Vector3,
    damage: number,
    weaponId: WeaponId,
    alreadyHitIds: Set<string>
  ): void {
    const seg = nextPos.clone().sub(prevPos);
    const segLenSq = seg.lengthSq();
    for (const e of [...this.enemies]) {
      if (!e.alive || alreadyHitIds.has(e.id)) continue;
      const bodyCenter = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 2.65 : 1.05, 0));
      const headCenter = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 4.45 : 1.85, 0));

      const closestOnSeg = (pt: THREE.Vector3) => {
        if (segLenSq < 1e-6) return prevPos.clone();
        const t = THREE.MathUtils.clamp(pt.clone().sub(prevPos).dot(seg) / segLenSq, 0, 1);
        return prevPos.clone().addScaledVector(seg, t);
      };

      const hitRadius = e.type === 'boss' ? 2.25 : 1.15;
      const headPt = closestOnSeg(headCenter);
      if (headPt.distanceTo(headCenter) <= hitRadius * 0.72) {
        alreadyHitIds.add(e.id);
        this.damageEnemy(e.id, 'head', damage, weaponId, headPt);
        continue;
      }
      const bodyPt = closestOnSeg(bodyCenter);
      if (bodyPt.distanceTo(bodyCenter) <= hitRadius) {
        alreadyHitIds.add(e.id);
        this.damageEnemy(e.id, 'body', damage, weaponId, bodyPt);
      }
    }
  }

  public findNearestEnemyHit(pos: THREE.Vector3, radius: number): EnemyInstance | null {
    let best: EnemyInstance | null = null;
    let bestDist = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const center = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 2.6 : 1.0, 0));
      const d = pos.distanceTo(center);
      const hitThreshold = radius + (e.type === 'boss' ? 1.75 : 0.78);
      if (d <= hitThreshold && d < bestDist) {
        best = e;
        bestDist = d;
      }
    }
    return best;
  }

  private isBlockedByWorld(pos: THREE.Vector3, dir: THREE.Vector3, maxDist: number): boolean {
    if (!this.callbacks.castWorldRay) return false;
    this._rayOrigin.set(pos.x, pos.y + 0.9, pos.z);
    const hit = this.callbacks.castWorldRay(this._rayOrigin, dir, maxDist);
    return Boolean(hit && hit.distance < maxDist);
  }

  private hasLineOfSight(fromPos: THREE.Vector3, toPos: THREE.Vector3, eyeH = 1.35): boolean {
    if (!this.callbacks.castWorldRay) return true;
    const checks: [number, number][] = [
      [eyeH, 1.25],
      [Math.max(eyeH, 1.62), 1.56],
    ];
    for (const [hFrom, hTo] of checks) {
      this._rayOrigin.set(fromPos.x, fromPos.y + hFrom, fromPos.z);
      this._rayTarget.set(toPos.x, toPos.y + hTo, toPos.z);
      this._rayDiff.subVectors(this._rayTarget, this._rayOrigin);
      const dist = this._rayDiff.length();
      if (dist < 0.05) return true;
      this._rayDiff.divideScalar(dist);
      const hit = this.callbacks.castWorldRay(this._rayOrigin, this._rayDiff, dist);
      if (!(hit && hit.distance < dist - 0.35)) return true;
    }
    return false;
  }

  /**
   * 9-Feeler Wall-Slide Steering + Inter-Enemy Separation + Stuck-Recovery:
   * Lets enemies smoothly flow around crates, pillars, doorways & corners without EVER stalling!
   */
  private steerAndMove(
    e: EnemyInstance,
    desiredDir: THREE.Vector3,
    moveSpeed: number,
    dt: number,
    leashDist: number
  ): number {
    const steer = desiredDir.clone();
    steer.y = 0;

    const myRad = e.type === 'boss' ? 1.55 : e.type === 'brute' ? 0.92 : 0.56;
    for (const other of this.enemies) {
      if (!other.alive || other.id === e.id) continue;
      if (Math.abs(other.position.y - e.position.y) > 2.2) continue;
      const dx = e.position.x - other.position.x;
      const dz = e.position.z - other.position.z;
      const d = Math.hypot(dx, dz);
      const otherRad = other.type === 'boss' ? 1.55 : other.type === 'brute' ? 0.92 : 0.56;
      const minR = myRad + otherRad + 0.62;
      if (d < minR && d > 0.001) {
        const push = ((minR - d) / minR) * 2.2;
        steer.x += (dx / d) * push;
        steer.z += (dz / d) * push;
      } else if (d <= 0.001) {
        steer.x += e.flankSign * 0.9;
      }
    }

    const mag = Math.hypot(steer.x, steer.z);
    if (mag < 0.02 || moveSpeed <= 0.01) return 0;
    steer.x /= mag;
    steer.z /= mag;

    // 9-Feeler Fan Obstacle Avoidance (0°, ±28°, ±56°, ±88°, ±122°) with stuck-escape priority!
    const probeDist = e.type === 'boss' ? 1.45 : e.type === 'brute' ? 1.12 : 0.86;
    let chosenDir: THREE.Vector3 | null = null;
    const sgn = e.flankSign || 1;
    const angles =
      e.stuckTimer > 0.35
        ? [1.05 * sgn, 1.52 * sgn, 0.52 * sgn, -1.05 * sgn, -1.52 * sgn, 2.1 * sgn, 0]
        : [0, 0.49 * sgn, -0.49 * sgn, 0.98 * sgn, -0.98 * sgn, 1.54 * sgn, -1.54 * sgn, 2.12 * sgn, -2.12 * sgn];

    for (const ang of angles) {
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const test = new THREE.Vector3(steer.x * c - steer.z * s, 0, steer.x * s + steer.z * c);
      if (!this.isBlockedByWorld(e.position, test, probeDist)) {
        chosenDir = test;
        break;
      }
    }

    if (!chosenDir) {
      e.stuckTimer += dt;
      if (e.stuckTimer > 0.45) {
        e.flankSign *= -1;
        e.stuckTimer = 0.2;
      }
      return 0;
    }

    const step = moveSpeed * dt;
    const nextX = e.position.x + chosenDir.x * step;
    const nextZ = e.position.z + chosenDir.z * step;
    const curHomeD = Math.hypot(e.position.x - e.homePos.x, e.position.z - e.homePos.z);
    const nextHomeD = Math.hypot(nextX - e.homePos.x, nextZ - e.homePos.z);

    if (nextHomeD <= leashDist || nextHomeD < curHomeD) {
      e.position.x = nextX;
      e.position.z = nextZ;
      const movedSinceCheck = Math.hypot(e.position.x - e.lastPosCheck.x, e.position.z - e.lastPosCheck.z);
      if (movedSinceCheck > 0.25) {
        e.lastPosCheck.copy(e.position);
        e.stuckTimer = Math.max(0, e.stuckTimer - dt * 2.0);
      } else {
        e.stuckTimer += dt;
        if (e.stuckTimer > 0.55) {
          e.flankSign *= -1;
          e.stuckTimer = 0.15;
          e.lastPosCheck.copy(e.position);
        }
      }
      return Math.min(1, step / Math.max(0.001, e.speed * dt));
    }
    return 0;
  }

  private killEnemy(e: EnemyInstance, knockDir?: THREE.Vector3): void {
    e.alive = false;
    this.raycastTargetsDirty = true;
    e.aiState = 'dying';
    e.deathTimer = 0.44;
    if (knockDir) e.deathDir.copy(knockDir);
    if (e.subLimbs.telegraphGlow) e.subLimbs.telegraphGlow.visible = false;
    if (e.telegraphRing) {
      this.scene.remove(e.telegraphRing);
      this.disposeObjectTree(e.telegraphRing);
      e.telegraphRing = undefined;
    }

    const deathPos = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 2.2 : 1.1, 0));
    this.callbacks.onComicPopup(
      e.type === 'boss' ? 'ORDER UP!!' : ['86’D!', 'BAKED!', 'TOASTED!', 'WHISKED!'][Math.floor(Math.random() * 4)],
      deathPos,
      '#ffae2b'
    );
    this.callbacks.onEnemyKilled(e);
    if (e.type === 'boss') {
      this.callbacks.onBossDefeated(e.position.clone());
    }
  }

  private spawnDeathBurst(pos: THREE.Vector3, color: number): void {
    const group = new THREE.Group();
    group.position.copy(pos);
    const pieces: { m: THREE.Mesh; v: THREE.Vector3 }[] = [];
    const burstGeo = getSharedBurstOctGeo();
    const matA = new THREE.MeshBasicMaterial({ color });
    const matB = new THREE.MeshBasicMaterial({ color: 0x2cf4e6 });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(burstGeo, i % 2 === 0 ? matA : matB);
      m.layers.set(LAYER_SKIP_NORMAL);
      const v = new THREE.Vector3((Math.random() - 0.5) * 8.5, 2.2 + Math.random() * 6.2, (Math.random() - 0.5) * 8.5);
      group.add(m);
      pieces.push({ m, v });
    }
    this.scene.add(group);
    this.deathBursts.push({ group, pieces, elapsed: 0 });
  }

  private spawnProjectile(
    origin: THREE.Vector3,
    target: THREE.Vector3,
    speed: number,
    damage: number,
    color = 0x7dff5b,
    radius = 0.22
  ): void {
    const dir = target.clone().sub(origin).normalize();
    const mesh = new THREE.Mesh(
      getSharedProjSphereGeo(),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.scale.setScalar(radius);
    mesh.layers.set(LAYER_SKIP_NORMAL);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      position: origin.clone(),
      velocity: dir.multiplyScalar(speed),
      damage,
      life: 4.0,
    });
  }

  private spawnShockwave(center: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      getSharedShockRingGeo(),
      new THREE.MeshBasicMaterial({ color: 0xffae2b, side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.layers.set(LAYER_SKIP_NORMAL);
    mesh.position.set(center.x, center.y + 0.22, center.z);
    this.scene.add(mesh);
    this.shockwaves.push({
      mesh,
      center: center.clone(),
      radius: 1.0,
      maxRadius: 28,
      speed: 11.2,
      hitPlayer: false,
    });
  }

  private deliverMeleeStrike(e: EnemyInstance, playerPos: THREE.Vector3, rawDmg: number, reach = 2.85): void {
    const dist = Math.hypot(playerPos.x - e.position.x, playerPos.z - e.position.z);
    const verticalDiff = Math.abs(playerPos.y - e.position.y);
    if (dist > reach || verticalDiff > 2.4) return;
    if (!this.hasLineOfSight(e.position, playerPos, 1.1)) return;

    let finalDmg = rawDmg;
    if (this.callbacks.onPlayerIncomingAttack) {
      const res = this.callbacks.onPlayerIncomingAttack(
        e.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
        rawDmg,
        false
      );
      finalDmg = res.finalDamage;
      if (res.parried) {
        this.triggerStagger(e, 0.72);
        this.callbacks.onComicPopup('PARRIED!', e.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '#2cf4e6');
      }
    }
    if (finalDmg > 0) {
      this.callbacks.onPlayerDamage(finalDmg);
    }
    this.audio.playAlienBark(e.type === 'brute' ? 0.68 : 1.35);
  }

  /**
   * Hard pairwise depenetration pass guaranteeing zero body stacking (minSep >= 1.35m!).
   */
  private resolveInterEnemySeparation(): void {
    const living = this.enemies.filter((e) => e.alive);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < living.length; i++) {
        const a = living[i];
        const radA = a.type === 'boss' ? 1.5 : a.type === 'brute' ? 0.92 : 0.60;
        for (let j = i + 1; j < living.length; j++) {
          const b = living[j];
          if (Math.abs(a.position.y - b.position.y) > 2.2) continue;
          const radB = b.type === 'boss' ? 1.5 : b.type === 'brute' ? 0.92 : 0.60;
          const minDist = radA + radB + 0.58; // Radius-aware clearance (>= 1.78m regular, >= 2.10m around Brute!)
          let dx = a.position.x - b.position.x;
          let dz = a.position.z - b.position.z;
          let d = Math.hypot(dx, dz);
          if (d < minDist) {
            if (d < 0.001) {
              dx = a.flankSign * 0.1;
              dz = 0.05;
              d = Math.hypot(dx, dz);
            }
            const overlap = (minDist - d) * 0.52;
            const nx = dx / d;
            const nz = dz / d;
            this._sepDirA.set(nx, 0, nz);
            this._sepDirB.set(-nx, 0, -nz);
            const aElevated = a.type === 'trooper' && a.homePos.y > 3.5;
            const bElevated = b.type === 'trooper' && b.homePos.y > 3.5;
            if (!aElevated && !this.isBlockedByWorld(a.position, this._sepDirA, overlap + 0.55)) {
              a.position.x += nx * overlap;
              a.position.z += nz * overlap;
              a.group.position.x = a.position.x;
              a.group.position.z = a.position.z;
            }
            if (!bElevated && !this.isBlockedByWorld(b.position, this._sepDirB, overlap + 0.55)) {
              b.position.x -= nx * overlap;
              b.position.z -= nz * overlap;
              b.group.position.x = b.position.x;
              b.group.position.z = b.position.z;
            }
          }
        }
      }
    }
  }

  private updateEnemyVisualFeedback(e: EnemyInstance, dt: number): void {
    // Preserve full underlying armor/skin contrast! NEVER wash enemies into flat white/cream clay!
    const flash = e.flinchTimer > 0;
    const frosted = e.frostedTimer > 0;
    const burning = e.burnTimer > 0;
    if (e.subLimbs.frostSplatters) {
      e.subLimbs.frostSplatters.visible = frosted;
    }
    if (e.subLimbs.exhaustFlames) {
      e.subLimbs.exhaustFlames.visible =
        e.aiState === 'telegraph' || e.aiState === 'attack' || (e.type === 'brute' && e.chargeTimer > 0);
      if (e.subLimbs.exhaustFlames.visible) {
        const s = 0.85 + Math.sin(e.animPhase * 6.0) * 0.25;
        e.subLimbs.exhaustFlames.scale.set(1, s, 1);
      }
    }

    for (const mat of e.hitFlashMaterials) {
      if (flash) {
        mat.emissive.setHex(0x4c1e2e);
        mat.emissiveIntensity = 0.16;
      } else if (burning) {
        mat.emissive.setHex(0xb84810);
        mat.emissiveIntensity = 0.26 + Math.sin(e.animPhase * 4.0) * 0.08;
      } else if (frosted) {
        mat.emissive.setHex(0x521234);
        mat.emissiveIntensity = 0.12;
      } else if (e.type === 'stalker') {
        mat.emissive.setHex(0x0a2e38);
        mat.emissiveIntensity = e.aiState === 'telegraph' ? 0.38 : 0.12;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }

    // True Prey-style Optical-Camo Phase Cloak (fades meshes + hides dark outlines + dims core/eyes to ghostly shimmer!)
    if (e.type === 'stalker' && e.subLimbs.cloakMeshes) {
      const targetOp =
        e.aiState === 'cloak_stalk'
          ? 0.20 + Math.sin(e.animPhase * 1.6) * 0.04
          : e.aiState === 'telegraph' || e.aiState === 'attack' || e.aiState === 'stagger'
            ? 0.98
            : 0.94;
      for (const cm of e.subLimbs.cloakMeshes) {
        const m = cm.material as THREE.MeshStandardMaterial;
        if (m && m.transparent) {
          m.opacity = THREE.MathUtils.lerp(m.opacity, targetOp, Math.min(1, dt * 12));
          m.depthWrite = m.opacity > 0.65;
        }
      }
      const isStealthy = targetOp < 0.45;
      if (e.subLimbs.cloakOutlines) {
        for (const ol of e.subLimbs.cloakOutlines) {
          ol.visible = !isStealthy;
        }
      }
      if (e.subLimbs.cloakCoreMats) {
        for (const coreMat of e.subLimbs.cloakCoreMats) {
          coreMat.opacity = THREE.MathUtils.lerp(coreMat.opacity, isStealthy ? 0.34 : 1.0, Math.min(1, dt * 12));
        }
      }
    }

    if (e.subLimbs.weaponSpinner) {
      const spinMult =
        e.aiState === 'telegraph' || e.aiState === 'attack'
          ? 20.0
          : e.type === 'boss' && e.bossPhase === 3
            ? 14.0
            : 5.5;
      e.subLimbs.weaponSpinner.rotation.z += dt * spinMult;
    }
    if (e.subLimbs.toqueHalo) {
      e.subLimbs.toqueHalo.rotation.z += dt * (e.bossPhase === 3 ? 3.8 : 1.6);
      const flareScale = e.type === 'boss' && e.bossPhase >= 2 ? 1.12 + Math.sin(e.animPhase * 3.0) * 0.05 : 1.0;
      e.subLimbs.toqueHalo.scale.setScalar(flareScale);
    }
  }

  private applyProceduralPose(e: EnemyInstance, dt: number): void {
    const t = e.animPhase;
    const sp = e.stridePhase;
    const moveR = e.moveSpeedRatio;
    const lerpRate = Math.min(1, dt * 14);
    const telP =
      e.aiState === 'telegraph' && e.telegraphDuration > 0
        ? THREE.MathUtils.clamp(1 - e.telegraphTimer / e.telegraphDuration, 0, 1)
        : 0;

    // Reset telegraph glow visibility unless actively telegraphing
    if (e.subLimbs.telegraphGlow) {
      const showTel = e.aiState === 'telegraph' || (e.type === 'boss' && e.aiState === 'phase_roar');
      e.subLimbs.telegraphGlow.visible = showTel;
      if (showTel) {
        const pulse = 0.55 + telP * 0.75 + Math.sin(t * 7.5) * 0.14;
        e.subLimbs.telegraphGlow.scale.setScalar(pulse);
      }
    }

    // Ground warning ring pulse for Brute mallet slam & Gordon-X9 shockwave slam!
    if (e.telegraphRing) {
      const showRing =
        e.aiState === 'telegraph' &&
        (e.type === 'brute' || (e.type === 'boss' && e.bossAttackKind === 'shockwave_slam'));
      e.telegraphRing.visible = showRing;
      if (showRing) {
        const floorY = e.type === 'boss' && e.homePos.y > 2.5 ? 3.05 : e.position.y + 0.08;
        e.telegraphRing.position.set(e.position.x, floorY, e.position.z);
        const maxR = e.type === 'boss' ? 4.4 : 2.6;
        e.telegraphRing.scale.setScalar(0.8 + telP * maxR);
        (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + telP * 0.55;
      }
    }

    // 1. PANTRY SKITTER — 6-Legged Tripod Gait, Dramatic +35° Rear-Up Telegraph & Curled-Back Stagger!
    if (e.type === 'skitter') {
      const rearY = e.aiState === 'telegraph' ? 0.16 * telP : e.aiState === 'attack' ? 0.24 : e.aiState === 'stagger' ? -0.06 : 0;
      const walkBob = Math.abs(Math.sin(sp)) * 0.06 * moveR;
      e.group.position.set(e.position.x, e.position.y + walkBob + Math.max(0, rearY), e.position.z);
      e.torsoPivot.position.y = THREE.MathUtils.lerp(e.torsoPivot.position.y, 0.56 + Math.min(0, rearY), lerpRate);
      e.torsoPivot.rotation.x = THREE.MathUtils.lerp(
        e.torsoPivot.rotation.x,
        e.aiState === 'stagger'
          ? -0.52
          : e.aiState === 'telegraph'
            ? -0.58 * telP
            : e.aiState === 'attack'
              ? 0.24
              : 0.06 * moveR,
        lerpRate
      );
      e.torsoPivot.rotation.z = THREE.MathUtils.lerp(
        e.torsoPivot.rotation.z,
        e.aiState === 'stagger' ? 0.34 * e.flankSign : Math.sin(sp) * 0.06 * moveR,
        lerpRate
      );
      if (e.subLimbs.mandibleL && e.subLimbs.mandibleR) {
        const spread =
          e.aiState === 'telegraph'
            ? 0.68 * telP
            : e.aiState === 'stagger'
              ? 0.52
              : e.aiState === 'attack'
                ? -0.25
                : Math.sin(t * 2.2) * 0.10;
        e.subLimbs.mandibleL.rotation.y = -spread;
        e.subLimbs.mandibleR.rotation.y = spread;
      }
      if (e.hatMesh) {
        e.hatMesh.rotation.z = -0.24 + Math.sin(sp) * 0.10 * moveR + (e.aiState === 'stagger' ? 0.42 : 0);
      }
      e.limbs.forEach((leg, i) => {
        const side = i < 3 ? -1 : 1;
        const isFrontLeg = i === 0 || i === 3;
        if (e.aiState === 'telegraph' && isFrontLeg) {
          leg.rotation.z = THREE.MathUtils.lerp(leg.rotation.z, side * 0.72 * telP, lerpRate);
          leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, -0.55 * telP, lerpRate);
        } else if (e.aiState === 'stagger') {
          leg.rotation.z = THREE.MathUtils.lerp(leg.rotation.z, side * (isFrontLeg ? 0.62 : 0.28), lerpRate);
          leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, isFrontLeg ? -0.42 : 0.22, lerpRate);
        } else {
          const tripod = i % 2 === 0 ? 1 : -1;
          const swing = Math.sin(sp * 1.45 + tripod * Math.PI * 0.5) * 0.32 * (0.2 + moveR * 0.8);
          leg.rotation.z = THREE.MathUtils.lerp(leg.rotation.z, swing * 0.55, lerpRate);
          leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, swing * 0.40, lerpRate);
        }
      });
      return;
    }

    // 2. VENT STALKER — Grounded Bipedal Digitigrade Predator Stride, Crossed-Claw Ambush & Wide Reeling Stagger!
    if (e.type === 'stalker') {
      const [legL, armL, legR, armR] = e.limbs;
      const isStaggered = e.aiState === 'stagger';
      const prowlBob = Math.abs(Math.sin(sp)) * 0.10 * moveR - (isStaggered ? 0.14 : 0);
      e.group.position.set(e.position.x, e.position.y + prowlBob, e.position.z);

      const strideAmp = 0.58;
      const baseLegX = isStaggered ? -0.36 : -0.52;
      const baseKneeX = isStaggered ? 0.78 : 1.04;
      if (legL) legL.rotation.x = THREE.MathUtils.lerp(legL.rotation.x, baseLegX + Math.sin(sp) * strideAmp * moveR, lerpRate);
      if (legR) legR.rotation.x = THREE.MathUtils.lerp(legR.rotation.x, baseLegX - Math.sin(sp) * strideAmp * moveR, lerpRate);
      if (e.subLimbs.kneeL) {
        e.subLimbs.kneeL.rotation.x = THREE.MathUtils.lerp(
          e.subLimbs.kneeL.rotation.x,
          baseKneeX + Math.max(0, Math.cos(sp) * 0.64) * moveR,
          lerpRate
        );
      }
      if (e.subLimbs.kneeR) {
        e.subLimbs.kneeR.rotation.x = THREE.MathUtils.lerp(
          e.subLimbs.kneeR.rotation.x,
          baseKneeX + Math.max(0, -Math.cos(sp) * 0.64) * moveR,
          lerpRate
        );
      }

      const leanX =
        isStaggered
          ? -0.44
          : e.aiState === 'telegraph'
            ? 0.36 * telP
            : e.aiState === 'attack'
              ? 0.48
              : 0.18 + 0.16 * moveR;
      e.torsoPivot.rotation.x = THREE.MathUtils.lerp(e.torsoPivot.rotation.x, leanX, lerpRate);
      e.torsoPivot.rotation.z = THREE.MathUtils.lerp(
        e.torsoPivot.rotation.z,
        isStaggered ? 0.32 * e.flankSign : Math.sin(sp) * 0.08 * moveR,
        lerpRate
      );
      e.headPivot.rotation.x = THREE.MathUtils.lerp(e.headPivot.rotation.x, isStaggered ? -0.42 : -0.14, lerpRate);
      e.headPivot.rotation.y = Math.sin(t * 1.1) * 0.14;

      if (armL && armR) {
        let axL = -0.34 + Math.sin(sp) * 0.42 * moveR;
        let axR = -0.34 - Math.sin(sp) * 0.42 * moveR;
        let azL = 0.24;
        let azR = -0.24;
        if (e.aiState === 'telegraph') {
          axL = -1.25 * telP;
          axR = -1.25 * telP;
          azL = -0.72 * telP;
          azR = 0.72 * telP;
        } else if (e.aiState === 'attack') {
          axL = 0.74;
          axR = 0.74;
          azL = 0.48;
          azR = -0.48;
        } else if (isStaggered) {
          axL = -0.14;
          axR = -0.14;
          azL = -0.88;
          azR = 0.88;
        }
        armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, axL, lerpRate);
        armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, axR, lerpRate);
        armL.rotation.z = THREE.MathUtils.lerp(armL.rotation.z, azL, lerpRate);
        armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, azR, lerpRate);
      }
      return;
    }

    // 3. BIPED HUMANOID RIGS (Trooper, Scavenger, Brute, Gordon-X9) — Grounded 2-Bone Stride, Aim, Telegraph & High-Priority Stagger!
    const [legL, armL, legR, armR] = e.limbs;
    const isStaggered = e.aiState === 'stagger';
    const staggerDropY = isStaggered ? (e.type === 'boss' ? -0.18 : -0.12) : 0;
    const walkBob = Math.abs(Math.sin(sp)) * (e.type === 'boss' ? 0.12 : 0.08) * moveR;
    e.group.position.set(e.position.x, e.position.y + walkBob + staggerDropY, e.position.z);

    const strideAmp = e.type === 'brute' ? 0.42 : e.type === 'boss' ? 0.38 : 0.56;
    const baseLegX = e.type === 'scavenger' ? -0.22 : isStaggered ? -0.34 : -0.06;
    const baseKneeX = e.type === 'scavenger' ? 0.36 : isStaggered ? 0.64 : 0.12;
    const legAngL = baseLegX + Math.sin(sp) * strideAmp * moveR;
    const legAngR = baseLegX - Math.sin(sp) * strideAmp * moveR;
    if (legL) legL.rotation.x = THREE.MathUtils.lerp(legL.rotation.x, legAngL, lerpRate);
    if (legR) legR.rotation.x = THREE.MathUtils.lerp(legR.rotation.x, legAngR, lerpRate);
    if (e.subLimbs.kneeL) {
      const kBendL = baseKneeX + Math.max(0, Math.cos(sp) * 0.62) * moveR;
      e.subLimbs.kneeL.rotation.x = THREE.MathUtils.lerp(e.subLimbs.kneeL.rotation.x, kBendL, lerpRate);
    }
    if (e.subLimbs.kneeR) {
      const kBendR = baseKneeX + Math.max(0, -Math.cos(sp) * 0.62) * moveR;
      e.subLimbs.kneeR.rotation.x = THREE.MathUtils.lerp(e.subLimbs.kneeR.rotation.x, kBendR, lerpRate);
    }

    const baseTorsoX = e.type === 'scavenger' ? 0.28 : 0.06;
    let torsoX = baseTorsoX + 0.08 * moveR;
    let torsoY = Math.sin(sp) * 0.08 * moveR;
    let torsoZ = 0;
    let headX = e.type === 'scavenger' ? -0.22 : 0;
    let headY = 0;

    if (isStaggered) {
      torsoX = -0.38;
      torsoZ = 0.22 * e.flankSign;
      headX = -0.44;
      headY = -0.26 * e.flankSign;
    } else if (e.aiState === 'alert') {
      torsoX = baseTorsoX - 0.14;
      headX = -0.16;
    } else if (e.aiState === 'phase_roar') {
      torsoX = -0.24;
      headX = -0.34;
    } else if (e.aiState === 'telegraph') {
      torsoX = e.type === 'trooper' ? 0.10 : -0.20 * telP;
      torsoY = e.type === 'brute' ? -0.34 * telP : e.type === 'boss' ? -0.28 * telP : 0.16 * telP;
    } else if (e.aiState === 'attack') {
      torsoX = e.type === 'trooper' ? -0.14 : 0.30;
      torsoY = e.type === 'brute' ? 0.36 : 0;
    }

    e.torsoPivot.rotation.x = THREE.MathUtils.lerp(e.torsoPivot.rotation.x, torsoX, lerpRate);
    e.torsoPivot.rotation.y = THREE.MathUtils.lerp(e.torsoPivot.rotation.y, torsoY, lerpRate);
    e.torsoPivot.rotation.z = THREE.MathUtils.lerp(e.torsoPivot.rotation.z, torsoZ, lerpRate);
    e.headPivot.rotation.x = THREE.MathUtils.lerp(e.headPivot.rotation.x, headX, lerpRate);
    e.headPivot.rotation.y = THREE.MathUtils.lerp(e.headPivot.rotation.y, headY, lerpRate);

    if (e.hatMesh) {
      e.hatMesh.rotation.z = -0.32 + Math.sin(sp) * 0.10 * moveR + (isStaggered ? 0.38 : 0);
    }
    if (e.apronMesh) {
      const targetApronX =
        e.type === 'scavenger'
          ? Math.min(legAngL, legAngR) - 0.14
          : -0.04 - 0.14 * moveR;
      e.apronMesh.rotation.x = THREE.MathUtils.lerp(e.apronMesh.rotation.x, targetApronX, lerpRate);
    }

    if (e.jawMesh) {
      const jawTarget =
        e.aiState === 'phase_roar'
          ? 0.62 + Math.sin(t * 5.0) * 0.12
          : e.aiState === 'telegraph' || e.aiState === 'alert' || isStaggered
            ? 0.52
            : e.type === 'scavenger'
              ? 0.32 + Math.abs(Math.sin(t * 1.4)) * 0.16
              : e.type === 'boss' && e.bossPhase >= 2
                ? 0.22 + Math.abs(Math.sin(t * 1.1)) * 0.18
                : 0.10 + Math.abs(Math.sin(t * 0.8)) * 0.06;
      e.jawMesh.rotation.x = THREE.MathUtils.lerp(e.jawMesh.rotation.x, jawTarget, lerpRate);
    }

    if (e.type === 'trooper' && armL && armR) {
      // True two-handed braced rifle carry (left mitt wraps snugly onto foregrip; cyan chest core 100% unobstructed!)
      let axL = -0.34;
      let ayL = 0.68;
      let azL = 0.16;
      let axR = -0.24;
      let ayR = -0.06;
      let azR = -0.06;
      if (e.aiState === 'telegraph') {
        axR = -0.74;
        ayR = -0.06;
        axL = -0.68;
        ayL = 0.52;
        azL = 0.24;
      } else if (e.aiState === 'attack') {
        axR = -1.00;
        axL = -0.92;
        ayL = 0.50;
      } else if (isStaggered) {
        // True outward right-hand-rule stagger (armR=+X rolls +Z outward, armL=-X rolls -Z outward) -> ZERO chest/helmet clipping!
        axR = -0.18;
        ayR = 0.46;
        azR = 0.86;
        axL = -0.52;
        ayL = -0.34;
        azL = -0.84;
      }
      armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, axL, lerpRate);
      armL.rotation.y = THREE.MathUtils.lerp(armL.rotation.y, ayL, lerpRate);
      armL.rotation.z = THREE.MathUtils.lerp(armL.rotation.z, azL, lerpRate);
      armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, axR, lerpRate);
      armR.rotation.y = THREE.MathUtils.lerp(armR.rotation.y, ayR, lerpRate);
      armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, azR, lerpRate);
    } else if (e.type === 'scavenger' && armL && armR) {
      let axL = -0.58 + Math.sin(sp) * 0.36 * moveR;
      let axR = -0.46 - Math.sin(sp) * 0.36 * moveR;
      let azL = 0.08;
      let azR = -0.10;
      if (e.subLimbs.elbowL) e.subLimbs.elbowL.rotation.x = THREE.MathUtils.lerp(e.subLimbs.elbowL.rotation.x, -0.74, lerpRate);
      if (e.subLimbs.elbowR) e.subLimbs.elbowR.rotation.x = THREE.MathUtils.lerp(e.subLimbs.elbowR.rotation.x, -0.74, lerpRate);
      if (isStaggered) {
        // Violent backward reeling recoil — arms flung wide & back!
        axL = 0.22;
        axR = 0.22;
        azL = 1.06;
        azR = -1.06;
      } else if (e.aiState === 'alert') {
        axL = -1.75;
        axR = -1.65;
        azL = 0.55;
        azR = -0.55;
      } else if (e.aiState === 'telegraph') {
        // Raised forward-right whisk windup cleanly clear of chin & chef hat!
        axR = -1.78 * telP;
        azR = -0.48 * telP;
        axL = -0.92 * telP;
        azL = 0.65 * telP;
      } else if (e.aiState === 'attack') {
        axR = 0.58;
        axL = -0.45;
      }
      armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, axL, lerpRate);
      armL.rotation.y = THREE.MathUtils.lerp(armL.rotation.y, 0, lerpRate);
      armL.rotation.z = THREE.MathUtils.lerp(armL.rotation.z, azL, lerpRate);
      armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, axR, lerpRate);
      armR.rotation.y = THREE.MathUtils.lerp(armR.rotation.y, 0, lerpRate);
      armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, azR, lerpRate);
    } else if (e.type === 'brute' && armL && armR) {
      let shieldArmX = -0.10;
      let shieldArmY = 0.04;
      let shieldArmZ = 0.02;
      let malletArmX = -0.18 + Math.sin(sp) * 0.24 * moveR;
      let malletArmZ = -0.22;
      if (e.aiState === 'telegraph') {
        malletArmX = -1.94 * telP;
        malletArmZ = -0.44 * telP;
        shieldArmX = 0.22 * telP;
        shieldArmY = -0.58 * telP;
        shieldArmZ = 0.26 * telP;
      } else if (e.aiState === 'attack') {
        malletArmX = 0.66;
        malletArmZ = 0.14;
        shieldArmX = -0.24;
      } else if (isStaggered || e.aiState === 'recover') {
        shieldArmY = -1.22;
        shieldArmZ = 0.56;
        shieldArmX = 0.18;
        malletArmX = 0.44;
        malletArmZ = -0.58;
      }
      armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, shieldArmX, lerpRate);
      armL.rotation.y = THREE.MathUtils.lerp(armL.rotation.y, shieldArmY, lerpRate);
      armL.rotation.z = THREE.MathUtils.lerp(armL.rotation.z, shieldArmZ, lerpRate);
      armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, malletArmX, lerpRate);
      armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, malletArmZ, lerpRate);
    } else if (e.type === 'boss' && armL && armR) {
      let axL = -0.16 + Math.sin(sp) * 0.24 * moveR;
      let azL = 0.24;
      let axR = -0.24 - Math.sin(sp) * 0.24 * moveR;
      let azR = -0.22;
      if (e.aiState === 'phase_roar') {
        axL = -1.55;
        azL = 0.78;
        axR = -1.55;
        azR = -0.78;
      } else if (e.aiState === 'telegraph') {
        if (e.bossAttackKind === 'shockwave_slam') {
          axR = -2.25 * telP;
          axL = -1.75 * telP;
          azR = -0.34 * telP;
          azL = 0.34 * telP;
        } else if (e.bossAttackKind === 'cleaver_sweep') {
          axL = -1.85 * telP;
          azL = 0.78 * telP;
          axR = -0.35;
        } else {
          axR = -1.02;
          azR = -0.22;
          axL = -1.28 * telP;
          azL = 0.52 * telP;
        }
      } else if (e.aiState === 'attack') {
        if (e.bossAttackKind === 'shockwave_slam') {
          axR = 0.62;
          axL = 0.25;
        } else if (e.bossAttackKind === 'cleaver_sweep') {
          axL = 0.68;
          azL = -0.45;
        } else {
          axR = -1.28;
          azR = -0.24;
        }
      } else if (isStaggered) {
        // True outward right-hand-rule stagger (armL=-X rolls -Z outward, armR=+X rolls +Z outward) -> 100% open frosted chest & reactor!
        axL = -0.12;
        azL = -0.84;
        axR = -0.16;
        azR = 0.94;
      }
      armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, axL, lerpRate);
      armL.rotation.z = THREE.MathUtils.lerp(armL.rotation.z, azL, lerpRate);
      armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, axR, lerpRate);
      armR.rotation.y = THREE.MathUtils.lerp(armR.rotation.y, isStaggered ? 0.32 : 0, lerpRate);
      armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, azR, lerpRate);
    }
  }

  private applyIdleComedyVignette(e: EnemyInstance, dt: number): void {
    const t = e.animPhase;
    const [legL, armL, legR, armR] = e.limbs;
    if (legL) legL.rotation.x = 0;
    if (legR) legR.rotation.x = 0;

    if (e.vignettePose === 'mixer_panic') {
      e.group.rotation.y = Math.PI;
      e.group.rotation.z = Math.sin(t * 2.2) * 0.08;
      e.group.position.set(e.position.x, e.position.y + Math.abs(Math.sin(t * 1.6)) * 0.14, e.position.z);
      if (armL) {
        armL.rotation.set(-2.15 + Math.sin(t * 2.4) * 0.35, 0, 0.42);
      }
      if (armR) {
        armR.rotation.set(-2.15 - Math.sin(t * 2.4) * 0.35, 0, -0.42);
      }
      if (e.jawMesh) e.jawMesh.rotation.x = 0.46 + Math.sin(t * 2.0) * 0.18;
    } else if (e.vignettePose === 'rolling_pin_binoculars') {
      // Both hands tightly grip the rolling-pin handles right across his 3 eyes!
      e.group.rotation.y = Math.sin(t * 0.25) * 0.45;
      e.group.position.set(e.position.x, e.position.y + Math.sin(t * 0.5) * 0.03, e.position.z);
      e.headPivot.rotation.set(-0.06, 0, Math.sin(t * 0.35) * 0.06);
      if (armL) {
        armL.rotation.set(-1.58, 0.14, -0.16);
      }
      if (armR) {
        armR.rotation.set(-1.58, -0.14, 0.16);
      }
      if (e.subLimbs.elbowL) e.subLimbs.elbowL.rotation.x = -1.28;
      if (e.subLimbs.elbowR) e.subLimbs.elbowR.rotation.x = -1.28;
    } else if (e.vignettePose === 'mitt_admire') {
      e.group.position.set(e.position.x, e.position.y + Math.sin(t * 0.45) * 0.04, e.position.z);
      e.headPivot.rotation.y = Math.sin(t * 0.45) * 0.35;
      if (armL) {
        armL.rotation.set(-1.25 + Math.sin(t * 0.55) * 0.16, 0, -0.24);
      }
      if (armR) {
        armR.rotation.set(-1.12 - Math.sin(t * 0.55) * 0.16, 0, 0.24);
      }
      if (e.jawMesh) e.jawMesh.rotation.x = 0.18 + Math.abs(Math.sin(t * 0.6)) * 0.14;
    } else if (e.vignettePose === 'cactus_frost') {
      e.group.rotation.y = Math.PI * 0.75 + Math.sin(t * 0.2) * 0.15;
      e.group.position.set(e.position.x, e.position.y + Math.abs(Math.sin(t * 0.6)) * 0.06, e.position.z);
      if (armL) armL.rotation.x = -0.58;
      if (armR) armR.rotation.x = -1.22 + Math.sin(t * 0.85) * 0.28;
      if (e.jawMesh) e.jawMesh.rotation.x = 0.28;
    } else {
      // ACTIVE MULTI-POINT PATROLLING: Non-vignette guards walk routes, pace catwalks, and scan corridors!
      const isPerch = e.type === 'trooper' && (e.homePos.y > 3.5 || (e.homePos.y > 1.8 && e.homePos.z > -180));
      const patrolRadius = isPerch ? 2.8 : e.type === 'brute' ? 4.2 : 6.2;

      if (e.patrolPauseTimer > 0) {
        e.patrolPauseTimer -= dt;
        e.moveSpeedRatio = 0;
        e.headPivot.rotation.y = Math.sin(t * 0.85) * 0.48;
        if (e.patrolPauseTimer <= 0) {
          if (isPerch) {
            const sideSign = e.position.x >= e.homePos.x ? -1 : 1;
            e.patrolTarget.set(e.homePos.x + sideSign * (1.8 + Math.random() * 1.2), e.homePos.y, e.homePos.z);
          } else {
            const ang = Math.random() * Math.PI * 2;
            const r = 2.4 + Math.random() * (patrolRadius - 2.4);
            e.patrolTarget.set(e.homePos.x + Math.cos(ang) * r, e.homePos.y, e.homePos.z + Math.sin(ang) * r);
          }
        }
      } else {
        const toPatrol = this._desiredDir.set(
          e.patrolTarget.x - e.position.x,
          0,
          e.patrolTarget.z - e.position.z
        );
        const pDist = toPatrol.length();
        if (pDist < 0.75 || e.stuckTimer > 0.45) {
          e.patrolPauseTimer = 0.7 + Math.random() * 1.1;
          e.stuckTimer = 0;
          e.moveSpeedRatio = 0;
        } else {
          toPatrol.divideScalar(pDist);
          const pYaw = Math.atan2(toPatrol.x, toPatrol.z);
          e.yaw = turnAngleTowards(e.yaw, pYaw, 4.8 * dt);
          e.group.rotation.y = e.yaw;
          const patrolSpeed = e.speed * (isPerch ? 0.36 : 0.46);
          e.moveSpeedRatio = this.steerAndMove(e, toPatrol, patrolSpeed, dt, patrolRadius + 1.5);
          e.headPivot.rotation.y = Math.sin(t * 0.6) * 0.25;
        }
      }
      const strideRate = e.type === 'skitter' ? 11.0 : e.type === 'brute' ? 5.6 : 8.2;
      e.stridePhase += dt * strideRate * (0.06 + e.moveSpeedRatio * 0.94);
      this.applyProceduralPose(e, dt);
    }
  }

  public update(dt: number, playerPos: THREE.Vector3): void {
    // Estimate player velocity for smart Trooper/Boss lead targeting
    if (this.hasPrevPlayerPos && dt > 0.001) {
      const vx = (playerPos.x - this.prevPlayerPos.x) / dt;
      const vz = (playerPos.z - this.prevPlayerPos.z) / dt;
      this.playerVelEst.x = THREE.MathUtils.lerp(this.playerVelEst.x, THREE.MathUtils.clamp(vx, -12, 12), Math.min(1, dt * 8));
      this.playerVelEst.z = THREE.MathUtils.lerp(this.playerVelEst.z, THREE.MathUtils.clamp(vz, -12, 12), Math.min(1, dt * 8));
    }
    this.prevPlayerPos.copy(playerPos);
    this.hasPrevPlayerPos = true;

    // Update All Enemies (including animated dying collapses!)
    for (let idx = this.enemies.length - 1; idx >= 0; idx--) {
      const e = this.enemies[idx];

      // Animated Death Collapse -> Burst Cleanup!
      if (!e.alive) {
        if (e.aiState === 'dying') {
          e.deathTimer -= dt;
          const p = THREE.MathUtils.clamp(1 - e.deathTimer / 0.44, 0, 1);
          e.group.rotation.x = -p * 1.38;
          e.group.rotation.z = p * 0.42 * e.flankSign;
          e.position.addScaledVector(e.deathDir, dt * (1 - p) * 2.2);
          e.group.position.set(e.position.x, e.position.y - p * 0.28, e.position.z);
          const sc = Math.max(0.05, 1 - Math.max(0, (p - 0.55) / 0.45) * 0.85);
          e.group.scale.setScalar(sc);
          if (e.deathTimer <= 0) {
            const burstPos = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 1.8 : 0.85, 0));
            this.scene.remove(e.group);
            this.disposeObjectTree(e.group);
            this.spawnDeathBurst(burstPos, e.type === 'boss' ? 0xffae2b : 0xff5da2);
            this.enemies.splice(idx, 1);
          }
        }
        continue;
      }

      const slowMult = e.frostedTimer > 0 ? 0.45 : 1.0;
      e.animPhase += dt * (e.frostedTimer > 0 ? 3.2 : 6.8);

      // Status effects (Frosting slow + Torch burn DoT)
      if (e.frostedTimer > 0) e.frostedTimer = Math.max(0, e.frostedTimer - dt);
      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.hp -= 14 * dt;
        if (e.hp <= 0) {
          this.killEnemy(e);
          continue;
        }
      }
      if (e.flinchTimer > 0) e.flinchTimer = Math.max(0, e.flinchTimer - dt);

      const toPlayer = this._toPlayer.set(playerPos.x - e.position.x, 0, playerPos.z - e.position.z);
      const dist = toPlayer.length();
      const verticalDiff = Math.abs(playerPos.y - e.position.y);

      // Lossless Off-Wing Bulkhead & Distance Culling: hide & pause unalerted enemies in occluded zones or > 78m away!
      const occludedZone =
        !e.alerted &&
        this.callbacks.isZoneVisible !== undefined &&
        !this.callbacks.isZoneVisible(e.position.x, e.position.z);
      if ((!e.alerted && dist > 78) || occludedZone) {
        if (e.group.visible) e.group.visible = false;
        continue;
      }
      if (!e.group.visible) e.group.visible = true;

      this.updateEnemyVisualFeedback(e, dt);

      // Proximity Alert + Close-Range Footstep Sense + Squad Alert Propagation!
      const closeSense = dist < 5.5 && this.hasLineOfSight(e.position, playerPos);
      if (
        !e.alerted &&
        verticalDiff < 6.0 &&
        (e.type === 'boss' ||
          closeSense ||
          (dist < e.aggroRange + 4.0 && this.hasLineOfSight(e.position, playerPos)))
      ) {
        e.alerted = true;
        e.aiState = 'alert';
        e.stateTimer = 0.22;
        e.lastKnownPlayerPos.copy(playerPos);
        e.hasLastKnownPos = true;
        this.resetVignettePose(e);
        this.alertSquadAround(e.position, 16.0, e.id);
        this.audio.playAlienBark(e.type === 'boss' ? 0.55 : e.type === 'brute' ? 0.75 : 1.15);
        if (Math.random() < 0.55 && e.type !== 'boss') {
          const line = COMEDY_ALIEN_BARKS[Math.floor(Math.random() * COMEDY_ALIEN_BARKS.length)];
          this.callbacks.onSubtitle('ALIEN CREW', line, 3.6);
        }
      }

      if (!e.alerted) {
        this.applyIdleComedyVignette(e, dt);
        continue;
      }

      const hasLoSNow = e.type === 'boss' || this.hasLineOfSight(e.position, playerPos);
      if (hasLoSNow) {
        e.lastKnownPlayerPos.copy(playerPos);
        e.hasLastKnownPos = true;
      }

      const targetYaw = dist > 0.05 ? Math.atan2(toPlayer.x, toPlayer.z) : e.yaw;
      const turnSpeed =
        e.aiState === 'stagger'
          ? 0.8
          : e.type === 'brute'
            ? 3.8
            : e.type === 'boss'
              ? 5.2
              : e.type === 'skitter'
                ? 12.0
                : 8.5;
      e.yaw = turnAngleTowards(e.yaw, targetYaw, turnSpeed * slowMult * dt);
      e.group.rotation.y = e.yaw;

      const moveSpeed = e.speed * slowMult * (e.type === 'boss' && e.bossPhase === 3 ? 1.28 : 1.0);
      const isElevatedPerch = e.type === 'trooper' && (e.homePos.y > 3.5 || (e.homePos.y > 1.8 && e.homePos.z > -180));
      const leashDist = isElevatedPerch
        ? 4.6
        : e.type === 'boss'
          ? 22.0
          : e.type === 'skitter' || e.type === 'stalker'
            ? 32.0
            : 26.0;
      const dirToPlayer = dist > 0.01 ? this._dirToPlayer.copy(toPlayer).divideScalar(dist) : this._dirToPlayer.set(0, 0, 1);
      const rightPerp = this._rightPerp.set(-dirToPlayer.z, 0, dirToPlayer.x);

      e.attackCooldown = Math.max(0, e.attackCooldown - dt * slowMult);
      e.repositionTimer = Math.max(0, e.repositionTimer - dt);
      e.chargeTimer = Math.max(0, e.chargeTimer - dt);
      e.moveSpeedRatio = 0;

      // ---- STATE MACHINE EXECUTION (Zero-Dead-Time Movement During Alert, Telegraph, Attack & Recover!) ----
      if (e.aiState === 'alert') {
        e.stateTimer -= dt;
        if (!isElevatedPerch) {
          this._desiredDir.copy(dirToPlayer).multiplyScalar(0.55).addScaledVector(rightPerp, 0.75 * e.flankSign);
          e.moveSpeedRatio = this.steerAndMove(e, this._desiredDir, moveSpeed * 0.75, dt, leashDist);
        }
        if (e.stateTimer <= 0) {
          e.aiState =
            e.type === 'trooper'
              ? 'strafe'
              : e.type === 'stalker'
                ? 'cloak_stalk'
                : e.type === 'brute'
                  ? 'shield_advance'
                  : e.type === 'skitter' || e.type === 'scavenger'
                    ? 'flank'
                    : 'engage';
        }
      } else if (e.aiState === 'stagger') {
        e.staggerTimer -= dt;
        if (e.staggerTimer <= 0) {
          e.aiState = e.type === 'trooper' ? 'strafe' : e.type === 'brute' ? 'shield_advance' : 'engage';
        }
      } else if (e.aiState === 'phase_roar') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.aiState = 'engage';
          e.attackCooldown = 0.85;
        }
      } else if (e.aiState === 'recover') {
        e.stateTimer -= dt;
        if (!isElevatedPerch && e.type !== 'boss') {
          const recDir = this._desiredDir
            .copy(rightPerp)
            .multiplyScalar(e.flankSign)
            .addScaledVector(dirToPlayer, e.type === 'trooper' || e.type === 'scavenger' ? -0.35 : 0.25);
          e.moveSpeedRatio = this.steerAndMove(e, recDir, moveSpeed * 0.62, dt, leashDist);
        }
        if (e.stateTimer <= 0) {
          e.aiState =
            e.type === 'trooper'
              ? 'strafe'
              : e.type === 'stalker'
                ? 'cloak_stalk'
                : e.type === 'brute'
                  ? 'shield_advance'
                  : e.type === 'skitter' || e.type === 'scavenger'
                    ? 'flank'
                    : 'engage';
        }
      } else if (e.aiState === 'telegraph') {
        e.telegraphTimer -= dt * slowMult;
        if (e.type === 'trooper') {
          const strafeVec = isElevatedPerch
            ? this._desiredDir.set(e.flankSign, 0, 0)
            : this._desiredDir.copy(rightPerp).multiplyScalar(e.flankSign);
          e.moveSpeedRatio = this.steerAndMove(e, strafeVec, moveSpeed * (isElevatedPerch ? 0.36 : 0.52), dt, leashDist);
        } else if (e.type === 'brute' && dist > 2.3) {
          e.moveSpeedRatio = this.steerAndMove(e, dirToPlayer, moveSpeed * 0.65, dt, leashDist);
        } else if (e.type === 'scavenger') {
          if (e.scavengerAttackKind === 'fling') {
            // Skirmish kite/strafe during ranged flour-bomb windup (NEVER blindly charge into melee!)
            this._desiredDir.copy(rightPerp).multiplyScalar(e.flankSign).addScaledVector(dirToPlayer, dist < 5.2 ? -0.45 : 0.0);
            e.moveSpeedRatio = this.steerAndMove(e, this._desiredDir, moveSpeed * 0.64, dt, leashDist);
          } else if (dist > 2.1) {
            this._desiredDir.copy(dirToPlayer).multiplyScalar(0.65).addScaledVector(rightPerp, 0.45 * e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, this._desiredDir, moveSpeed * 0.62, dt, leashDist);
          }
        } else if ((e.type === 'skitter' || e.type === 'stalker') && dist > 2.0) {
          this._desiredDir.copy(dirToPlayer).multiplyScalar(0.6).addScaledVector(rightPerp, 0.55 * e.flankSign);
          e.moveSpeedRatio = this.steerAndMove(e, this._desiredDir, moveSpeed * 0.55, dt, leashDist);
        } else if (e.type === 'boss' && e.bossAttackKind === 'cleaver_sweep' && dist > 3.6) {
          e.moveSpeedRatio = this.steerAndMove(e, dirToPlayer, moveSpeed * 0.92, dt, leashDist);
        }
        if (e.telegraphTimer <= 0) {
          e.aiState = 'attack';
          e.attackLanded = false;
          e.lungeDir.copy(dirToPlayer);
          if (e.type === 'trooper') {
            e.burstShotsLeft = 3;
            e.burstShotTimer = 0;
            e.stateTimer = 0.42;
          } else if (e.type === 'boss') {
            e.stateTimer = 0.34;
          } else if (e.type === 'brute') {
            e.stateTimer = 0.30;
          } else {
            e.stateTimer = 0.26;
          }
        }
      } else if (e.aiState === 'attack') {
        e.stateTimer -= dt;

        if (e.type === 'trooper') {
          const strafeVec = isElevatedPerch
            ? this._desiredDir.set(e.flankSign, 0, 0)
            : this._desiredDir.copy(rightPerp).multiplyScalar(e.flankSign);
          e.moveSpeedRatio = this.steerAndMove(e, strafeVec, moveSpeed * (isElevatedPerch ? 0.34 : 0.50), dt, leashDist);
          e.burstShotTimer -= dt;
          if (e.burstShotsLeft > 0 && e.burstShotTimer <= 0) {
            const muzzle = this.getWeaponMuzzlePos(e, 1.38);
            const leadTime = THREE.MathUtils.clamp(dist / 18.0, 0, 0.38);
            const aimPos = playerPos
              .clone()
              .add(new THREE.Vector3(this.playerVelEst.x * leadTime * 0.55, 1.15, this.playerVelEst.z * leadTime * 0.55));
            this.spawnProjectile(muzzle, aimPos, 17.5, 11, 0x8eff58, 0.20);
            e.burstShotsLeft--;
            e.burstShotTimer = 0.14;
          }
          if (e.stateTimer <= 0) {
            e.aiState = 'recover';
            e.stateTimer = 0.32;
            e.attackCooldown = 1.25 + Math.random() * 0.45;
            e.flankSign *= -1;
          }
        } else if (e.type === 'boss') {
          if (e.bossAttackKind === 'cleaver_sweep') {
            e.moveSpeedRatio = this.steerAndMove(e, e.lungeDir, moveSpeed * 1.45, dt, leashDist);
          } else if (e.bossAttackKind === 'fondue_fan') {
            e.moveSpeedRatio = this.steerAndMove(e, rightPerp.clone().multiplyScalar(e.flankSign), moveSpeed * 0.55, dt, leashDist);
          }
          if (!e.attackLanded) {
            e.attackLanded = true;
            this.telemetry.bossAttacksByPhase[e.bossPhase] = (this.telemetry.bossAttacksByPhase[e.bossPhase] ?? 0) + 1;
            const aimPos = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
            if (e.bossAttackKind === 'shockwave_slam') {
              const arenaFloorY = e.homePos.y > 2.5 ? 3.0 : 0.0;
              this.spawnShockwave(new THREE.Vector3(e.position.x, arenaFloorY, e.position.z));
              this.audio.playAlienBark(0.46);
            } else if (e.bossAttackKind === 'cleaver_sweep') {
              this.deliverMeleeStrike(e, playerPos, 24, 5.6);
            } else {
              const muzzle = this.getWeaponMuzzlePos(e, 2.55);
              const count = e.bossPhase === 3 ? 5 : e.bossPhase === 2 ? 4 : 3;
              for (let i = 0; i < count; i++) {
                const spreadOffset = (i - (count - 1) / 2) * 1.65;
                const target = aimPos.clone().addScaledVector(rightPerp, spreadOffset);
                this.spawnProjectile(muzzle, target, 17.0, 13, 0xffae2b, 0.26);
              }
            }
          }
          if (e.stateTimer <= 0) {
            e.aiState = 'recover';
            e.stateTimer = e.bossPhase === 3 ? 0.34 : 0.52;
            e.attackCooldown = e.bossPhase === 3 ? 0.80 : 1.24;
          }
        } else if (e.type === 'scavenger') {
          e.moveSpeedRatio = this.steerAndMove(
            e,
            this._desiredDir.copy(rightPerp).multiplyScalar(e.flankSign),
            moveSpeed * 0.72,
            dt,
            leashDist
          );
          if (!e.attackLanded) {
            e.attackLanded = true;
            if (e.scavengerAttackKind === 'melee') {
              this.deliverMeleeStrike(e, playerPos, 12, 3.6);
            } else if (dist < 18 && hasLoSNow) {
              const muzzle = this.getWeaponMuzzlePos(e, 1.45);
              const leadTime = THREE.MathUtils.clamp(dist / 15.0, 0, 0.34);
              const aimPos = playerPos
                .clone()
                .add(new THREE.Vector3(this.playerVelEst.x * leadTime * 0.45, 1.15, this.playerVelEst.z * leadTime * 0.45));
              this.spawnProjectile(muzzle, aimPos, 14.8, 9, 0xfff0c2, 0.22);
              this.audio.playAlienBark(1.42);
            }
          }
          if (e.stateTimer <= 0) {
            e.aiState = 'recover';
            e.stateTimer = 0.34;
            e.attackCooldown = 1.05 + Math.random() * 0.40;
            e.flankSign *= -1;
          }
        } else {
          const lungeSpeed = e.type === 'skitter' ? 12.2 : e.type === 'stalker' ? 12.6 : 5.4;
          e.moveSpeedRatio = this.steerAndMove(e, e.lungeDir, lungeSpeed * slowMult, dt, leashDist);
          if (!e.attackLanded && e.stateTimer < 0.17) {
            e.attackLanded = true;
            const dmg = e.type === 'brute' ? 22 : e.type === 'stalker' ? 18 : 13;
            const reach = e.type === 'brute' ? 3.5 : 3.1;
            this.deliverMeleeStrike(e, playerPos, dmg, reach);
          }
          if (e.stateTimer <= 0) {
            e.aiState = 'recover';
            e.stateTimer = e.type === 'brute' ? 0.50 : 0.34;
            e.attackCooldown = e.type === 'brute' ? 1.28 : e.type === 'stalker' ? 1.20 : 0.85;
            if (e.type === 'stalker' || e.type === 'skitter') e.flankSign *= -1;
          }
        }
      } else {
        // ---- ACTIVE MOVEMENT & TACTICAL ENGAGEMENT STATES ----
        e.strafeTimer -= dt;
        if (e.strafeTimer <= 0) {
          e.strafeTimer = 1.25 + Math.random() * 1.15;
          e.flankSign *= -1;
        }

        const desiredDir = this._desiredDir.set(0, 0, 0);

        if (e.type === 'trooper') {
          e.aiState = 'strafe';
          if (isElevatedPerch) {
            desiredDir.set(e.flankSign, 0, 0);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.45, dt, leashDist);
          } else if (!hasLoSNow) {
            desiredDir.copy(dirToPlayer).multiplyScalar(0.68).addScaledVector(rightPerp, 0.92 * e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 1.12, dt, leashDist);
          } else if (dist > 14.0) {
            desiredDir.copy(dirToPlayer).addScaledVector(rightPerp, 0.42 * e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 1.05, dt, leashDist);
          } else if (dist < 6.0) {
            desiredDir.copy(dirToPlayer).multiplyScalar(-0.78).addScaledVector(rightPerp, 0.82 * e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.90, dt, leashDist);
          } else {
            desiredDir.copy(rightPerp).multiplyScalar(e.flankSign).addScaledVector(dirToPlayer, 0.16);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.82, dt, leashDist);
          }
          if (e.attackCooldown <= 0 && dist < 28 && this.countActiveAttackers('ranged', e.id) < 3) {
            if (this.hasLineOfSight(e.position, playerPos, 1.4)) {
              this.recordTelegraph(e, 0.50);
            } else {
              this.telemetry.trooperLoSChecksBlocked++;
            }
          }
        } else if (e.type === 'stalker') {
          // Fixed < 3.35m blind spot: any close predator ambush within 5.15m triggers slash when ready!
          if (dist < 5.15 && verticalDiff < 2.6 && hasLoSNow) {
            if (e.attackCooldown <= 0 && this.countActiveAttackers('melee', e.id) < 3) {
              this.telemetry.stalkerUncloakRanges.push(Number(dist.toFixed(2)));
              this.recordTelegraph(e, 0.48);
              this.audio.playAlienBark(1.48);
            } else {
              e.aiState = 'flank';
              desiredDir.copy(dirToPlayer).multiplyScalar(dist < 3.2 ? -0.45 : 0.0).addScaledVector(rightPerp, 0.95 * e.flankSign);
              e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.96, dt, leashDist);
            }
          } else {
            e.aiState = 'cloak_stalk';
            const flankWeight = verticalDiff >= 3.5 ? 0.92 : dist > 5.4 ? 0.72 : 0.34;
            desiredDir.copy(dirToPlayer).addScaledVector(rightPerp, flankWeight * e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 1.05, dt, leashDist);
          }
        } else if (e.type === 'brute') {
          e.aiState = 'shield_advance';
          const bullRush = dist > 5.8 && dist < 14.5 && hasLoSNow && e.repositionTimer <= 0;
          if (bullRush) {
            e.chargeTimer = 1.15;
            e.repositionTimer = 4.2;
            this.audio.playAlienBark(0.62);
          }
          const isCharging = e.chargeTimer > 0 && dist > 2.6;
          if (dist > 2.3) {
            desiredDir.copy(dirToPlayer).addScaledVector(rightPerp, (isCharging ? 0.08 : 0.24) * e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * (isCharging ? 1.72 : 1.08), dt, leashDist);
          } else {
            desiredDir.copy(rightPerp).multiplyScalar(e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.55, dt, leashDist);
          }
          if (e.attackCooldown <= 0 && dist < 3.8 && verticalDiff < 2.6 && this.countActiveAttackers('melee', e.id) < 3) {
            this.recordTelegraph(e, 0.74);
            this.audio.playAlienBark(0.68);
          }
        } else if (e.type === 'skitter') {
          e.aiState = 'flank';
          const zig = Math.sin(e.animPhase * 0.52) * 0.68 + 0.38 * e.flankSign;
          if (dist > 2.2) {
            desiredDir.copy(dirToPlayer).addScaledVector(rightPerp, verticalDiff >= 3.5 ? 0.95 * e.flankSign : zig);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 1.05, dt, leashDist);
          } else {
            desiredDir.copy(rightPerp).multiplyScalar(e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.85, dt, leashDist);
          }
          if (e.attackCooldown <= 0 && dist < 3.7 && verticalDiff < 2.5 && this.countActiveAttackers('melee', e.id) < 3) {
            this.recordTelegraph(e, 0.38);
          }
        } else if (e.type === 'scavenger') {
          // Skirmish Mid-Range AI (5.2m–10.8m): orbits/flanks & hurls flour bombs, only meleeing if player rushes inside 3.6m!
          e.aiState = dist > 7.5 ? 'flank' : 'strafe';
          if (dist > 10.5) {
            desiredDir.copy(dirToPlayer).multiplyScalar(verticalDiff >= 3.5 ? 0.35 : 0.85).addScaledVector(rightPerp, 0.65 * e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.98, dt, leashDist);
          } else if (dist < 5.0 && e.attackCooldown > 0.25) {
            desiredDir.copy(dirToPlayer).multiplyScalar(-0.55).addScaledVector(rightPerp, 0.88 * e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.92, dt, leashDist);
          } else {
            desiredDir.copy(rightPerp).multiplyScalar(e.flankSign).addScaledVector(dirToPlayer, dist > 7.8 ? 0.22 : -0.10);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.88, dt, leashDist);
          }
          if (e.attackCooldown <= 0) {
            if (dist < 3.6 && verticalDiff < 2.4 && this.countActiveAttackers('melee', e.id) < 3) {
              e.scavengerAttackKind = 'melee';
              this.recordTelegraph(e, 0.42);
            } else if (dist < 17.0 && hasLoSNow && this.countActiveAttackers('ranged', e.id) < 3) {
              e.scavengerAttackKind = 'fling';
              this.recordTelegraph(e, 0.44);
            }
          }
        } else if (e.type === 'boss') {
          e.aiState = 'engage';
          if (verticalDiff >= 3.0) {
            const anchorX = Math.sin(e.animPhase * 0.34) * 5.2;
            const anchorZ = -227.5 + Math.cos(e.animPhase * 0.22) * 3.0;
            const toDais = new THREE.Vector3(anchorX - e.position.x, 0, anchorZ - e.position.z);
            if (toDais.length() > 0.6) {
              toDais.normalize();
              e.moveSpeedRatio = this.steerAndMove(e, toDais, moveSpeed * 0.92, dt, leashDist);
            }
          } else if (dist > 8.5) {
            desiredDir.copy(dirToPlayer).addScaledVector(rightPerp, 0.38 * e.flankSign);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 1.08, dt, leashDist);
          } else {
            desiredDir.copy(rightPerp).multiplyScalar(e.flankSign).addScaledVector(dirToPlayer, 0.25);
            e.moveSpeedRatio = this.steerAndMove(e, desiredDir, moveSpeed * 0.78, dt, leashDist);
          }
          if (e.attackCooldown <= 0) {
            e.bossAttackIndex++;
            if ((dist < 6.4 || (e.bossPhase === 1 && e.bossAttackIndex % 3 === 0 && dist < 10.5)) && verticalDiff < 2.8) {
              e.bossAttackKind = 'cleaver_sweep';
              this.recordTelegraph(e, e.bossPhase === 3 ? 0.56 : 0.64);
            } else if ((e.bossPhase >= 2 && e.bossAttackIndex % 2 === 0) || (e.bossPhase === 1 && e.bossAttackIndex % 4 === 0)) {
              e.bossAttackKind = 'shockwave_slam';
              this.recordTelegraph(e, e.bossPhase === 3 ? 0.66 : 0.76);
            } else {
              e.bossAttackKind = 'fondue_fan';
              this.recordTelegraph(e, e.bossPhase === 3 ? 0.58 : 0.66);
            }
          }
        }
      }

      // Gordon-X9 Zone 6 Dais (Y = 3.90m) vs Bridge Arena Floor (Y = 3.0m) height tracking
      if (e.type === 'boss' && e.homePos.y > 2.5) {
        const onDais = Math.abs(e.position.x) <= 6.2 && e.position.z <= -226.3 && e.position.z >= -233.7;
        const targetFloorY = onDais ? 3.9 : 3.0;
        e.position.y = THREE.MathUtils.lerp(e.position.y, targetFloorY, Math.min(1, dt * 8));
      }

      // Advance gait stride phase smoothly proportional to actual ground speed!
      const strideRate = e.type === 'skitter' ? 11.0 : e.type === 'brute' ? 5.8 : e.type === 'boss' ? 5.2 : 8.2;
      e.stridePhase += dt * strideRate * (0.08 + e.moveSpeedRatio * 0.92) * slowMult;

      // Apply full articulated 2-bone procedural pose!
      this.applyProceduralPose(e, dt);

      // Boss comedic trash-talk barks
      if (e.type === 'boss') {
        e.barkCooldown -= dt;
        if (e.barkCooldown <= 0) {
          e.barkCooldown = 9.5;
          const line = BOSS_BARKS[1 + Math.floor(Math.random() * 2)];
          this.audio.playAlienBark(0.55);
          this.callbacks.onSubtitle('OVERLORD GORDON-X9', line, 4.2);
        }
      }
    }

    // Hard pairwise separation depenetration so squads NEVER stack or clip into one another!
    this.resolveInterEnemySeparation();

    // Update Enemy & Reflected Projectiles (with World Occlusion + Waffle Shield Parry!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const stepVec = p.velocity.clone().multiplyScalar(dt);
      const stepDist = stepVec.length();

      if (stepDist > 1e-4 && this.callbacks.castWorldRay) {
        const stepDir = stepVec.clone().divideScalar(stepDist);
        const worldHit = this.callbacks.castWorldRay(p.position, stepDir, stepDist + 0.15);
        if (worldHit) {
          this.scene.remove(p.mesh);
          this.disposeObjectTree(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      p.position.add(stepVec);
      p.mesh.position.copy(p.position);

      if (p.friendly) {
        let hitEnemy = false;
        for (const e of [...this.enemies]) {
          if (!e.alive) continue;
          const enemyCenter = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 1.9 : 1.1, 0));
          const hitRad = e.type === 'boss' ? 2.1 : 1.15;
          if (p.position.distanceTo(enemyCenter) < hitRad) {
            this.damageEnemy(e.id, 'body', p.damage, 'waffle', p.position.clone());
            hitEnemy = true;
            break;
          }
        }
        if (hitEnemy || p.life <= 0) {
          this.scene.remove(p.mesh);
          this.disposeObjectTree(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      const playerCenter = playerPos.clone().add(new THREE.Vector3(0, 1.0, 0));
      if (p.position.distanceTo(playerCenter) < 0.95) {
        if (this.callbacks.onPlayerIncomingAttack) {
          const res = this.callbacks.onPlayerIncomingAttack(p.position.clone(), p.damage, true);
          if (res.parried) {
            p.friendly = true;
            p.damage *= 2.2;
            const reflectDir = res.reflectDir
              ? res.reflectDir.clone().normalize()
              : p.velocity.clone().negate().normalize();
            const speed = Math.max(24, p.velocity.length() * 1.45);
            p.velocity.copy(reflectDir.multiplyScalar(speed));
            p.life = 2.8;
            (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(0x2cf4e6);
            this.callbacks.onComicPopup('PARRY!!', p.position.clone(), '#2cf4e6');
            continue;
          }
          if (res.finalDamage > 0) {
            this.callbacks.onPlayerDamage(res.finalDamage);
          }
        } else {
          this.callbacks.onPlayerDamage(p.damage);
        }
        this.scene.remove(p.mesh);
        this.disposeObjectTree(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.disposeObjectTree(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update Jumpable Boss Shockwave Rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += sw.speed * dt;
      sw.mesh.scale.setScalar(sw.radius);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - sw.radius / sw.maxRadius);

      if (!sw.hitPlayer) {
        const horizDist = Math.hypot(playerPos.x - sw.center.x, playerPos.z - sw.center.z);
        if (Math.abs(horizDist - sw.radius) < 0.95 && playerPos.y < sw.center.y + 1.15) {
          sw.hitPlayer = true;
          let swDmg = 20;
          if (this.callbacks.onPlayerIncomingAttack) {
            const res = this.callbacks.onPlayerIncomingAttack(sw.center.clone(), swDmg, false);
            swDmg = res.finalDamage;
          }
          if (swDmg > 0) {
            this.callbacks.onPlayerDamage(swDmg);
            this.callbacks.onComicPopup('JUMP OVER IT!', playerPos.clone().add(new THREE.Vector3(0, 1.6, 0)), '#ff2e55');
          }
        }
      }

      if (sw.radius >= sw.maxRadius) {
        this.scene.remove(sw.mesh);
        this.disposeObjectTree(sw.mesh);
        this.shockwaves.splice(i, 1);
      }
    }

    // Update Death-Burst Particle Effects
    for (let i = this.deathBursts.length - 1; i >= 0; i--) {
      const b = this.deathBursts[i];
      b.elapsed += dt;
      if (b.elapsed >= 0.65) {
        this.scene.remove(b.group);
        this.disposeObjectTree(b.group);
        this.deathBursts.splice(i, 1);
        continue;
      }
      const scale = Math.max(0.01, 1 - b.elapsed / 0.65);
      for (const p of b.pieces) {
        p.m.position.addScaledVector(p.v, dt);
        p.v.y -= 18 * dt;
        p.m.scale.setScalar(scale);
      }
    }
  }
}
