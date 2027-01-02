import * as THREE from 'three';
import { createStylizedMaterial } from '../engine/SpiderVerseShader';
import { assignRenderLayers, LAYER_SKIP_NORMAL } from '../engine/SceneOptimizer';
import { AudioEngine } from '../engine/AudioEngine';
import { PhysicsWorld, DynamicBodyRecord } from '../engine/PhysicsWorld';
import { InputManager } from '../engine/InputManager';
import { PlayerController } from './PlayerController';
import {
  applyHandPose,
  BareChefHandsRig,
  createPainterlyPuffCloud,
  HandPose,
  WeaponModels,
  WeaponRig,
} from './WeaponModels';
import {
  applyEase,
  clamp01,
  crossedBeat,
  evalMeleeSwingCurve,
  evalScalarTrack,
  evalVec3Track,
  pulseBell,
  setHandGrip,
  setPrecisionPinch,
} from './WeaponAnimationCurves';
import { createPieServerWorldMesh, WeaponModelsExtended } from './WeaponModelsExtended';
import { WEAPON_ORDER, WEAPON_SPECS, WEAPONS, WeaponId, WeaponSpec } from './WeaponTypes';

export { WEAPON_ORDER, WEAPON_SPECS, WEAPONS };
export type { WeaponId, WeaponSpec };

export interface ShotHitCallback {
  onWeaponFire: (
    weapon: WeaponSpec,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    isHeavyAlt: boolean
  ) => void;
  onAreaAttack?: (
    pos: THREE.Vector3,
    radius: number,
    damage: number,
    source: 'grenade' | 'siphon' | 'rollingpin' | 'steam'
  ) => void;
  onGrenadeExplode?: (pos: THREE.Vector3, radius: number, damage: number) => void;
  onBoomerangSweep?: (prevPos: THREE.Vector3, nextPos: THREE.Vector3, damage: number, passId: number) => void;
  queryEnemyHit?: (pos: THREE.Vector3, radius: number) => boolean;
  onComicPopup: (text: string, worldPos: THREE.Vector3, color?: string) => void;
  onSelectLoadoutSlot?: (slotIdx: number) => void;
  onCycleLoadout?: (dir: number) => void;
  onReloadComplete?: (id: WeaponId) => void;
}

interface ActiveTracer {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ActiveGrenade {
  rec: DynamicBodyRecord;
  mesh: THREE.Group;
  fuse: number;
}

interface ActiveBoomerang {
  group: THREE.Group;
  spinPivot: THREE.Group;
  gyroRing: THREE.Object3D;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rightAxis: THREE.Vector3;
  returning: boolean;
  recalled: boolean;
  passId: number;
  outDist: number;
  flightTime: number;
  damage: number;
}

interface ActiveSiphonCanister {
  mesh: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  damage: number;
}

interface ActiveBurstFx {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
}

let texSlashArc: THREE.CanvasTexture | null = null;
let texShockRing: THREE.CanvasTexture | null = null;

// Shared unit geometries for transient combat VFX (eliminates per-shot WebGL VBO creation/disposal hitches!)
let sharedTracerGeo: THREE.CylinderGeometry | null = null;
let sharedDecalGeo: THREE.CircleGeometry | null = null;
let sharedPlaneGeo: THREE.PlaneGeometry | null = null;

function getSharedTracerGeo(): THREE.CylinderGeometry {
  if (!sharedTracerGeo) {
    sharedTracerGeo = new THREE.CylinderGeometry(0.45, 1.0, 1.0, 8, 1, true);
    sharedTracerGeo.rotateX(Math.PI / 2);
    sharedTracerGeo.userData.sharedCached = true;
  }
  return sharedTracerGeo;
}

function getSharedDecalGeo(): THREE.CircleGeometry {
  if (!sharedDecalGeo) {
    sharedDecalGeo = new THREE.CircleGeometry(1.0, 10);
    sharedDecalGeo.userData.sharedCached = true;
  }
  return sharedDecalGeo;
}

function getSharedPlaneGeo(): THREE.PlaneGeometry {
  if (!sharedPlaneGeo) {
    sharedPlaneGeo = new THREE.PlaneGeometry(1.0, 1.0);
    sharedPlaneGeo.userData.sharedCached = true;
  }
  return sharedPlaneGeo;
}

function getSlashArcTex(): THREE.CanvasTexture {
  if (texSlashArc) return texSlashArc;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  // Sweeping feathered crescent blade-smear arc (bright leading edge, soft tapered tips!)
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.2, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.92, 'rgba(255,255,255,0.35)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(8, 108);
  ctx.quadraticCurveTo(132, 10, 248, 92);
  ctx.quadraticCurveTo(138, 44, 8, 108);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texSlashArc = tex;
  return tex;
}

function getShockRingTex(): THREE.CanvasTexture {
  if (texShockRing) return texShockRing;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  const g = ctx.createRadialGradient(128, 128, 52, 128, 128, 124);
  g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.12)');
  g.addColorStop(0.78, 'rgba(255,255,255,0.88)');
  g.addColorStop(0.9, 'rgba(255,255,255,0.42)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texShockRing = tex;
  return tex;
}

function smoothstep(x: number): number {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

function cloneHandPose(src: HandPose): HandPose {
  return {
    pos: [src.pos[0], src.pos[1], src.pos[2]],
    rot: [src.rot[0], src.rot[1], src.rot[2]],
    fingers: [
      { ...src.fingers[0] },
      { ...src.fingers[1] },
      { ...src.fingers[2] },
      { ...src.fingers[3] },
    ],
    thumb: { ...src.thumb },
    wristPitch: src.wristPitch ?? 0,
    wristYaw: src.wristYaw ?? 0,
    visible: src.visible,
  };
}

function copyHandPose(dst: HandPose, src: HandPose): void {
  dst.pos[0] = src.pos[0];
  dst.pos[1] = src.pos[1];
  dst.pos[2] = src.pos[2];
  dst.rot[0] = src.rot[0];
  dst.rot[1] = src.rot[1];
  dst.rot[2] = src.rot[2];
  for (let i = 0; i < 4; i++) {
    dst.fingers[i].mcpCurl = src.fingers[i].mcpCurl;
    dst.fingers[i].pipCurl = src.fingers[i].pipCurl;
    dst.fingers[i].dipCurl = src.fingers[i].dipCurl;
    dst.fingers[i].splay = src.fingers[i].splay;
  }
  dst.thumb.cmcPitch = src.thumb.cmcPitch;
  dst.thumb.cmcOppose = src.thumb.cmcOppose;
  dst.thumb.mcpCurl = src.thumb.mcpCurl;
  dst.thumb.ipCurl = src.thumb.ipCurl;
  dst.wristPitch = src.wristPitch ?? 0;
  dst.wristYaw = src.wristYaw ?? 0;
  dst.visible = src.visible;
}

function lerpHandPose(out: HandPose, a: HandPose, b: HandPose, t: number): void {
  const k = THREE.MathUtils.clamp(t, 0, 1);
  for (let i = 0; i < 3; i++) {
    out.pos[i] = THREE.MathUtils.lerp(a.pos[i], b.pos[i], k);
    out.rot[i] = THREE.MathUtils.lerp(a.rot[i], b.rot[i], k);
  }
  for (let i = 0; i < 4; i++) {
    out.fingers[i].mcpCurl = THREE.MathUtils.lerp(a.fingers[i].mcpCurl, b.fingers[i].mcpCurl, k);
    out.fingers[i].pipCurl = THREE.MathUtils.lerp(a.fingers[i].pipCurl, b.fingers[i].pipCurl, k);
    out.fingers[i].dipCurl = THREE.MathUtils.lerp(a.fingers[i].dipCurl, b.fingers[i].dipCurl, k);
    out.fingers[i].splay = THREE.MathUtils.lerp(a.fingers[i].splay, b.fingers[i].splay, k);
  }
  out.thumb.cmcPitch = THREE.MathUtils.lerp(a.thumb.cmcPitch, b.thumb.cmcPitch, k);
  out.thumb.cmcOppose = THREE.MathUtils.lerp(a.thumb.cmcOppose, b.thumb.cmcOppose, k);
  out.thumb.mcpCurl = THREE.MathUtils.lerp(a.thumb.mcpCurl, b.thumb.mcpCurl, k);
  out.thumb.ipCurl = THREE.MathUtils.lerp(a.thumb.ipCurl, b.thumb.ipCurl, k);
  out.wristPitch = THREE.MathUtils.lerp(a.wristPitch ?? 0, b.wristPitch ?? 0, k);
  out.wristYaw = THREE.MathUtils.lerp(a.wristYaw ?? 0, b.wristYaw ?? 0, k);
  if (b.visible !== undefined) {
    out.visible = b.visible;
  } else if (a.visible !== undefined) {
    out.visible = a.visible;
  }
}

interface WeaponAnimConfig {
  weight: number;
  scale: number;
  maxSleeveZ: number;
  hipPos: [number, number, number];
  adsPos: [number, number, number];
  hipRot: [number, number, number];
  adsRot: [number, number, number];
  /** Center-lower staging offset [x, y, z] applied during reload so weapon stays chunky & sleeves enter steeply from bottom (zero long horizontal arms!) */
  reloadStage: [number, number, number];
  maxAdsRecoilZ: number;
}

// Destiny 2 heroic shoulder-stock framing: chunky weapon anchored tight at bottom-right,
// barrel aimed nearly straight forward toward crosshair, minimal cuffs/arms, clean reload staging!
const WEAPON_ANIM_CONFIG: Record<WeaponId, WeaponAnimConfig> = {
  knife: {
    weight: 0.72,
    scale: 1.16,
    maxSleeveZ: 0.289,
    // Predatory forward-angled Destiny tactical knife ready hold showing full grip + gleaming brushed steel + cyan cutting belly!
    hipPos: [0.205, -0.112, -0.312],
    adsPos: [0.04, -0.135, -0.340],
    hipRot: [-0.34, 0.28, 0.24],
    adsRot: [-0.28, 0.16, 0.18],
    reloadStage: [-0.04, -0.01, -0.05],
    maxAdsRecoilZ: 0.045,
  },
  frosting: {
    weight: 1.0,
    scale: 1.14,
    maxSleeveZ: 0.292,
    hipPos: [0.182, -0.148, -0.335],
    adsPos: [0.022, -0.160, -0.345],
    hipRot: [0.03, 0.04, 0.03],
    adsRot: [0.06, 0.02, 0.01],
    reloadStage: [-0.05, -0.015, -0.03],
    maxAdsRecoilZ: 0.045,
  },
  torch: {
    weight: 1.15,
    scale: 1.12,
    maxSleeveZ: 0.253,
    // Aimed DEAD-STRAIGHT down-range toward crosshair in perspective (right-third Destiny framing — ZERO sideways left angle!)
    hipPos: [0.172, -0.132, -0.388],
    adsPos: [0.0, -0.142, -0.395],
    hipRot: [0.02, -0.16, 0.02],
    adsRot: [0.01, 0.0, 0],
    reloadStage: [-0.04, 0.025, -0.025],
    maxAdsRecoilZ: 0.06,
  },
  shotgun: {
    weight: 1.45,
    scale: 1.10,
    maxSleeveZ: 0.267,
    // True Bungie shotgun right-third pocket (both hands & twin barrels dominant) + generous close Ghost-Ring ADS sightline!
    hipPos: [0.242, -0.152, -0.335],
    adsPos: [0.0, -0.098, -0.258],
    hipRot: [0.02, 0.02, 0.02],
    adsRot: [0.0, 0.0, 0],
    reloadStage: [-0.04, -0.018, 0.025],
    maxAdsRecoilZ: 0.065,
  },
  waffle: {
    weight: 1.35,
    scale: 1.02,
    maxSleeveZ: 0.26,
    hipPos: [0.258, -0.158, -0.345],
    // Guard Block centers the generous REAL SEE-THROUGH crystal viewport cutout (y=+0.086) DEAD-CENTER on screen crosshair!
    adsPos: [0.0, -0.086, -0.315],
    hipRot: [0.04, 0.34, -0.04],
    adsRot: [0.0, 0.0, 0.0],
    reloadStage: [-0.14, -0.04, 0.01],
    maxAdsRecoilZ: 0.05,
  },
  steam: {
    weight: 1.05,
    scale: 1.14,
    maxSleeveZ: 0.26,
    hipPos: [0.192, -0.142, -0.315],
    adsPos: [0.0, -0.184, -0.330],
    hipRot: [0.03, 0.02, 0.02],
    adsRot: [0.01, 0.0, 0],
    reloadStage: [-0.05, -0.02, 0.035],
    maxAdsRecoilZ: 0.055,
  },
  boomerang: {
    weight: 0.78,
    scale: 1.36,
    maxSleeveZ: 0.26,
    // Bold broad brushed-steel triangular pie-server wedge opened toward camera in aggressive side-arm throw cant!
    hipPos: [0.178, -0.102, -0.300],
    adsPos: [0.068, -0.105, -0.330],
    hipRot: [0.54, -0.28, 0.48],
    adsRot: [0.24, -0.12, 0.24],
    reloadStage: [-0.03, -0.01, 0.01],
    maxAdsRecoilZ: 0.05,
  },
  mixer: {
    weight: 0.95,
    scale: 1.14,
    maxSleeveZ: 0.26,
    // Aimed DEAD-STRAIGHT down-range so twin chrome beaters point right at the reticle & right hand shows cleanly!
    hipPos: [0.182, -0.148, -0.375],
    adsPos: [0.0, -0.196, -0.358],
    hipRot: [0.02, -0.14, 0.02],
    adsRot: [0.01, 0.0, 0.0],
    reloadStage: [-0.06, -0.008, 0.03],
    maxAdsRecoilZ: 0.055,
  },
  cookie: {
    weight: 1.12,
    scale: 1.15,
    maxSleeveZ: 0.26,
    // Destiny Linear Fusion / Railgun: generous crystal-clear Holographic Reflex Sight dead-center at (0.5, 0.5) in ADS!
    hipPos: [0.184, -0.142, -0.335],
    adsPos: [0.0, -0.102, -0.258],
    hipRot: [0.02, 0.04, 0.02],
    adsRot: [0.0, 0.0, 0.0],
    reloadStage: [-0.03, -0.018, 0.042],
    maxAdsRecoilZ: 0.06,
  },
  siphon: {
    weight: 1.18,
    scale: 1.14,
    maxSleeveZ: 0.26,
    // Forward-aimed compact cryo launcher converging straight down-range on reticle (extended tulip nozzle forward, tucked side N2O cartridge!)
    hipPos: [0.184, -0.148, -0.355],
    adsPos: [0.0, -0.168, -0.355],
    hipRot: [0.06, -0.10, -0.02],
    adsRot: [0.04, 0.0, 0.0],
    reloadStage: [-0.04, -0.02, 0.025],
    maxAdsRecoilZ: 0.065,
  },
  rollingpin: {
    weight: 1.42,
    scale: 1.04,
    maxSleeveZ: 0.26,
    // Grounded two-handed Destiny Titan / Gravity Hammer diagonal carry (balanced bottom-left & bottom-right cuffs — ZERO ceiling arm!)
    hipPos: [0.095, -0.195, -0.355],
    adsPos: [0.02, -0.155, -0.325],
    hipRot: [0.16, 0.24, -0.36],
    adsRot: [0.10, 0.14, -0.22],
    reloadStage: [-0.01, -0.01, 0.02],
    maxAdsRecoilZ: 0.055,
  },
};

/**
 * Articulated 11-Weapon First-Person Arsenal System
 * Drives 2nd-order Destiny spring inertia, articulated ChefHandRig finger/wrist poses,
 * Waffle Shield block/parry, Pie Server Boomerang flight/recall, Cream Siphon arcs,
 * Espresso Steam purge, Rolling Pin Gravity Slam, and smooth non-snapping reloads.
 */
export class WeaponSystem {
  public root = new THREE.Group();
  private rigs = new Map<WeaponId, WeaponRig>();
  private bareHandsRig: BareChefHandsRig;
  private bareHandsGroup: THREE.Group;
  private bareFlourPuff: THREE.Group;
  private muzzleLight: THREE.PointLight;

  public unlocked = new Set<WeaponId>();
  public currentId: WeaponId | null = null;
  public ammo: Record<WeaponId, number> = {
    knife: 0,
    frosting: 24,
    torch: 36,
    shotgun: 6,
    waffle: 4,
    steam: 40,
    boomerang: 1,
    mixer: 42,
    cookie: 10,
    siphon: 5,
    rollingpin: 0,
  };

  public isAds = false;
  public adsBlend = 0;
  public crosshairBloom = 0;
  public activeSpecOverride: WeaponSpec | null = null;
  public loadoutMode = false;
  public reloadSpeedMult = 1.0;
  public isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.0;
  private reloadStartRatio = 0;
  private prevReloadP = 0;
  private fireCooldown = 0;
  private muzzleFxTimer = 0;
  private muzzleFxDuration = 0.09;
  private boltKick = 0;
  private pumpAnim = 0;
  private crankSpin = 0;
  private torchSpinBoost = 0;
  private torchTriggerAnim = 0;
  private swingAnim = 0;
  private swingCombo = 0;
  private isHeavySwing = false;
  private pendingSlashArc: { heavy: boolean; customColor?: number } | null = null;
  private equipProgress = 1.0;

  // Bare Chef Hands interactive choreography (idle breathing, sprint pump, grab reach, flour-rub clap!)
  private bareHandAction: 'none' | 'grab' | 'flour_rub' = 'none';
  private bareHandTimer = 0;
  private bareHandDuration = 0.52;
  private bareHandFlourTimer = 0;

  // Extended weapon mechanical states
  private frostingFlavor: 'pink' | 'blue' = 'pink';
  private nextFrostingFlavor: 'pink' | 'blue' = 'blue';
  private shieldBlocking = false;
  private shieldParryTimer = 0;
  private wasWaffleGuardHeld = false;
  private shieldGuardBlend = 0;
  private shieldBashAnim = 0;
  private shieldParryFlash = 0;
  private steamValveAnim = 0;
  private mixerSpinBoost = 0;
  private cookieTriggerAnim = 0;
  private siphonLeverAnim = 0;
  private pinSlamAnim = 0;
  private boomerangThrowAnim = 0;
  private boomerangCatchAnim = 0;
  private nextBoomerangPassId = 1;

  // 2nd-order 3-axis spring physics for authentic Destiny weapon weight, sway, recoil & reload clicks!
  private recoilPosZ = 0;
  private recoilVelZ = 0;
  private recoilPitch = 0;
  private recoilPitchVel = 0;
  private recoilRoll = 0;
  private recoilRollVel = 0;
  private swayX = 0;
  private swayY = 0;
  private strafeTilt = 0;
  private sprintBlend = 0;
  private slideBlend = 0;
  private airDropPos = 0;
  private airDropVel = 0;
  private bobTimer = 0;
  private animTimeSec = 0;
  private muzzleLightTimer = 0;

  // Scratch vectors to avoid per-frame GC allocations
  private readonly trackPosScratch: [number, number, number] = [0, 0, 0];
  private readonly trackRotScratch: [number, number, number] = [0, 0, 0];

  // Reusable pose buffers to avoid per-frame allocations
  private poseRightOut?: HandPose;
  private poseLeftOut?: HandPose;
  private poseTmpA?: HandPose;
  private readonly fwdScratch = new THREE.Vector3();

  private tracers: ActiveTracer[] = [];
  private decals: THREE.Mesh[] = [];
  private grenades: ActiveGrenade[] = [];
  private boomerangs: ActiveBoomerang[] = [];
  private siphonCanisters: ActiveSiphonCanister[] = [];
  private burstFx: ActiveBurstFx[] = [];

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private physics: PhysicsWorld;
  private audio: AudioEngine;
  private callbacks: ShotHitCallback;

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    physics: PhysicsWorld,
    audio: AudioEngine,
    callbacks: ShotHitCallback
  ) {
    this.scene = scene;
    this.camera = camera;
    this.physics = physics;
    this.audio = audio;
    this.callbacks = callbacks;

    this.camera.add(this.root);

    this.muzzleLight = new THREE.PointLight(0xffae2b, 0, 2.8);
    this.muzzleLight.position.set(0.18, -0.1, -0.82);
    this.camera.add(this.muzzleLight);

    // Muted natural warm-left / cool-rainy-right viewmodel chiaroscuro (zero shiny orange hotspots on hands!)
    const vmKey = new THREE.PointLight(0xede0ce, 0.72, 2.8, 1.45);
    vmKey.position.set(-0.55, 0.38, -0.12);
    this.camera.add(vmKey);

    const vmRim = new THREE.PointLight(0x88a4bd, 0.46, 2.6, 1.45);
    vmRim.position.set(0.55, 0.16, -0.36);
    this.camera.add(vmRim);

    // Lazy-on-first-equip weapon rigs: builds each sculpted weapon + SkinnedChefHands ONLY when first equipped
    // (cuts cold boot startup time & initial GPU VRAM dramatically with zero gameplay difference!)

    // Unarmed Flour-Dusted Baking Hands (Act 1 Bakery & Holding Cell before picking up first weapon!)
    this.bareHandsRig = WeaponModels.createBareChefHandsRig();
    this.bareHandsGroup = this.bareHandsRig.root;
    this.bareHandsGroup.visible = true;
    assignRenderLayers(this.bareHandsGroup);
    this.root.add(this.bareHandsGroup);

    // Crisp, readable chalky baker's flour puff cloud + scattered drifting motes bursting around rubbing palms!
    this.bareFlourPuff = createPainterlyPuffCloud([
      [0.0, 0.026, -0.015, 0.18, 0xffffff],
      [-0.062, 0.048, -0.020, 0.15, 0xfffbf2],
      [0.066, 0.042, -0.022, 0.15, 0xffffff],
      [-0.024, 0.088, -0.016, 0.13, 0xfffcf6],
      [0.034, 0.082, -0.018, 0.12, 0xfcf6ea],
      [-0.092, 0.018, -0.026, 0.10, 0xfffaf0],
      [0.094, 0.016, -0.026, 0.10, 0xfffaf0],
      [-0.048, 0.112, -0.012, 0.065, 0xffffff],
      [0.052, 0.106, -0.014, 0.060, 0xffffff],
      [0.008, 0.124, -0.012, 0.055, 0xffffff],
    ]);
    this.bareFlourPuff.position.set(0.0, -0.065, -0.29);
    this.bareFlourPuff.visible = false;
    assignRenderLayers(this.bareFlourPuff);
    this.bareHandsGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.frustumCulled = false;
    });
    this.root.add(this.bareFlourPuff);

    // Pre-generate shared VFX textures & unit geometries at boot so first slash/burst/shot never hitches!
    getSlashArcTex();
    getShockRingTex();
    getSharedTracerGeo();
    getSharedDecalGeo();
    getSharedPlaneGeo();
  }

  /** Pre-builds & caches weapon rigs ahead of gameplay so equipping or picking up weapons NEVER hitches mid-interaction! */
  public prewarmRigs(ids: WeaponId[]): THREE.Object3D[] {
    const groups: THREE.Object3D[] = [];
    for (const id of ids) {
      const rig = this.ensureRig(id);
      if (rig) groups.push(rig.group);
    }
    return groups;
  }

  public triggerBareHandAction(action: 'grab' | 'flour_rub'): void {
    if (this.currentId !== null) return;
    this.bareHandAction = action;
    this.bareHandDuration = action === 'grab' ? 0.52 : 1.35;
    this.bareHandTimer = this.bareHandDuration;
  }

  /**
   * Deterministic animation inspection driver used by automated visual verification
   * (zero runtime overhead in normal gameplay).
   */
  public debugTriggerAction(
    action: 'idle' | 'fire' | 'heavy' | 'reload' | 'grab' | 'flour_rub' | 'ads_on' | 'ads_off',
    player: PlayerController
  ): void {
    if (action === 'idle') {
      this.clearEffects();
      this.isReloading = false;
      this.reloadTimer = 0;
      this.prevReloadP = 0;
      this.swingAnim = 0;
      this.pendingSlashArc = null;
      this.muzzleFxTimer = 0;
      this.bareHandAction = 'none';
      this.bareHandTimer = 0;
      this.bareHandFlourTimer = 0;
      this.bareFlourPuff.visible = false;
      this.isAds = false;
      this.shieldBlocking = false;
      this.recoilPosZ = 0;
      this.recoilVelZ = 0;
      this.recoilPitch = 0;
      this.recoilPitchVel = 0;
      this.recoilRoll = 0;
      this.recoilRollVel = 0;
      this.ammo.boomerang = 1;
      if (this.currentId) {
        const rig = this.rigs.get(this.currentId);
        if (rig) this.resetRigParts(this.currentId, rig);
      }
      return;
    }
    if (action === 'grab' || action === 'flour_rub') {
      this.clearAllUnlocked();
      this.triggerBareHandAction(action);
      return;
    }
    if (action === 'ads_on' || action === 'ads_off') {
      this.isAds = action === 'ads_on';
      this.shieldBlocking = this.currentId === 'waffle' && action === 'ads_on';
      return;
    }
    if (!this.currentId) return;
    const spec = this.getCurrentSpec() ?? WEAPON_SPECS[this.currentId];
    if (action === 'reload') {
      if (!spec.isMelee && this.ammo[this.currentId] >= spec.magSize) {
        this.ammo[this.currentId] = Math.max(0, Math.floor(spec.magSize * 0.35));
        this.updateDiegeticGauge(this.currentId);
      }
      this.isReloading = false;
      this.startReload();
    } else if (action === 'fire' || action === 'heavy') {
      this.isReloading = false;
      this.fireCooldown = 0;
      this.fireWeapon(spec, player, action === 'heavy');
    }
  }

  public debugStep(dt: number, player: PlayerController, sprint = false, slide = false): void {
    const prevSprint = player.isSprinting;
    const prevSlide = player.isSliding;
    const prevVx = player.velocity.x;
    const prevVz = player.velocity.z;
    if (sprint) {
      player.isSprinting = true;
      player.velocity.z = -9.5;
    }
    if (slide) {
      player.isSliding = true;
    }
    this.stepSimulation(dt, player);
    player.isSprinting = prevSprint;
    player.isSliding = prevSlide;
    player.velocity.x = prevVx;
    player.velocity.z = prevVz;
  }

  private mountRig(id: WeaponId, rig: WeaponRig, pos: THREE.Vector3): void {
    rig.group.position.copy(pos);
    rig.group.visible = false;
    this.root.add(rig.group);
    this.rigs.set(id, rig);
  }

  public setViewmodelVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public clearAllUnlocked(): void {
    this.unlocked.clear();
    this.currentId = null;
    this.activeSpecOverride = null;
    this.shieldBlocking = false;
    this.shieldParryTimer = 0;
    this.wasWaffleGuardHeld = false;
    this.hideAllModels();
  }

  public unlockWeapon(id: WeaponId, equipNow = true, rolledSpec?: WeaponSpec): void {
    this.unlocked.add(id);
    const spec = rolledSpec ?? WEAPON_SPECS[id];
    this.ammo[id] = spec.magSize;
    if (equipNow || !this.currentId) {
      this.activeSpecOverride = rolledSpec ?? null;
      this.equip(id, rolledSpec);
    }
  }

  private ensureRig(id: WeaponId): WeaponRig | undefined {
    const existing = this.rigs.get(id);
    if (existing) return existing;
    switch (id) {
      case 'knife':
        this.mountRig('knife', WeaponModels.createChefKnifeSword(), new THREE.Vector3(0.28, -0.22, -0.52));
        break;
      case 'frosting':
        this.mountRig('frosting', WeaponModels.createFrostingCannon(), new THREE.Vector3(0.26, -0.21, -0.52));
        break;
      case 'torch':
        this.mountRig('torch', WeaponModels.createCremeBruleeTorch(), new THREE.Vector3(0.27, -0.21, -0.52));
        break;
      case 'shotgun':
        this.mountRig('shotgun', WeaponModels.createFlourShotgun(), new THREE.Vector3(0.27, -0.2, -0.5));
        break;
      case 'waffle':
        this.mountRig('waffle', WeaponModelsExtended.createWaffleIronShield(), new THREE.Vector3(-0.22, -0.15, -0.44));
        break;
      case 'steam':
        this.mountRig('steam', WeaponModelsExtended.createEspressoSteamWand(), new THREE.Vector3(0.24, -0.19, -0.48));
        break;
      case 'boomerang':
        this.mountRig('boomerang', WeaponModelsExtended.createPieServerBoomerang(), new THREE.Vector3(0.26, -0.18, -0.48));
        break;
      case 'mixer':
        this.mountRig('mixer', WeaponModelsExtended.createRetroHandMixer(), new THREE.Vector3(0.24, -0.2, -0.48));
        break;
      case 'cookie':
        this.mountRig('cookie', WeaponModelsExtended.createCookiePressRailgun(), new THREE.Vector3(0.24, -0.19, -0.48));
        break;
      case 'siphon':
        this.mountRig('siphon', WeaponModelsExtended.createWhippedCreamSiphon(), new THREE.Vector3(0.25, -0.18, -0.46));
        break;
      case 'rollingpin':
        this.mountRig('rollingpin', WeaponModelsExtended.createHeavyRollingPin(), new THREE.Vector3(0.06, -0.21, -0.48));
        break;
    }
    const created = this.rigs.get(id);
    if (created) {
      assignRenderLayers(created.group);
      // Viewmodel rigs sit close to the camera and animate rapidly (recoil/reload/skinned bones) — disable frustum culling so they never flicker!
      created.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.frustumCulled = false;
      });
    }
    return created;
  }

  public equip(id: WeaponId, rolledSpec?: WeaponSpec): void {
    if (!this.unlocked.has(id)) return;
    this.currentId = id;
    if (rolledSpec) {
      this.activeSpecOverride = rolledSpec;
      if (!rolledSpec.isMelee && this.ammo[id] > rolledSpec.magSize) {
        this.ammo[id] = rolledSpec.magSize;
      }
    } else if (this.activeSpecOverride && this.activeSpecOverride.id !== id) {
      this.activeSpecOverride = null;
    }
    this.isReloading = false;
    this.reloadTimer = 0;
    this.boltKick = 0;
    this.pumpAnim = 0;
    this.crankSpin = 0;
    this.torchSpinBoost = 0;
    this.torchTriggerAnim = 0;
    this.swingAnim = 0;
    this.isHeavySwing = false;
    this.shieldBlocking = false;
    this.shieldParryTimer = 0;
    this.wasWaffleGuardHeld = false;
    this.shieldGuardBlend = 0;
    this.shieldBashAnim = 0;
    this.shieldParryFlash = 0;
    this.steamValveAnim = 0;
    this.mixerSpinBoost = 0;
    this.cookieTriggerAnim = 0;
    this.siphonLeverAnim = 0;
    this.pinSlamAnim = 0;
    this.boomerangThrowAnim = 0;
    this.boomerangCatchAnim = 0;
    this.equipProgress = 0;
    this.prevReloadP = 0;
    this.muzzleFxTimer = 0;
    this.bareHandAction = 'none';
    this.bareHandTimer = 0;
    this.bareFlourPuff.visible = false;
    this.hideAllModels();
    const rig = this.ensureRig(id);
    if (rig) {
      rig.group.visible = true;
      this.resetRigParts(id, rig);
    }
    this.recoilPosZ = 0;
    this.recoilVelZ = 0;
    this.recoilPitch = -0.14;
    this.recoilPitchVel = 1.4;
    this.recoilRoll = 0.08;
    this.recoilRollVel = -0.9;
    this.airDropPos = -0.03;
    this.updateDiegeticGauge(id);
  }

  public cycleWeapon(dir = 1): void {
    const order = WEAPON_ORDER.filter((w) => this.unlocked.has(w));
    if (order.length <= 1 || !this.currentId) return;
    const idx = order.indexOf(this.currentId);
    const next = order[(idx + dir + order.length) % order.length];
    this.equip(next);
  }

  public getCurrentSpec(): WeaponSpec | null {
    if (!this.currentId) return null;
    if (this.activeSpecOverride && this.activeSpecOverride.id === this.currentId) {
      return this.activeSpecOverride;
    }
    return WEAPON_SPECS[this.currentId];
  }

  public refillAmmoFraction(fraction: number): void {
    const spec = this.getCurrentSpec();
    if (!spec || spec.isMelee || spec.magSize <= 0) return;
    const add = Math.max(1, Math.round(spec.magSize * fraction));
    this.ammo[spec.id] = Math.min(spec.magSize, this.ammo[spec.id] + add);
    this.updateDiegeticGauge(spec.id);
  }

  /**
   * Waffle Iron Shield guard & timed parry state queried by Game/EnemySystem.
   */
  public getShieldBlockState(): { blocking: boolean; parrying: boolean } {
    return {
      blocking: this.shieldBlocking,
      parrying: this.shieldBlocking && this.shieldParryTimer > 0,
    };
  }

  /**
   * Consumes 1 Waffle Shield deflector charge when blocking/parrying an incoming attack.
   */
  public consumeShieldBlockCharge(): boolean {
    if (this.currentId !== 'waffle' || !this.shieldBlocking) return false;
    const parried = this.shieldParryTimer > 0;
    if (this.ammo.waffle <= 0) return false;
    this.ammo.waffle = Math.max(0, this.ammo.waffle - 1);
    this.shieldParryFlash = parried ? 1.0 : 0.45;
    this.recoilVelZ += parried ? 0.85 : 1.35;
    this.audio.playWaffleBlock(parried);
    this.updateDiegeticGauge('waffle');
    if (this.ammo.waffle <= 0) {
      this.startReload();
    }
    return true;
  }

  private hideAllModels(): void {
    for (const r of this.rigs.values()) r.group.visible = false;
    this.bareHandsGroup.visible = this.currentId === null;
  }

  private resetRigParts(id: WeaponId, rig: WeaponRig): void {
    const p = rig.parts;
    p.bladePivot?.position.set(0, -0.08, 0.05);
    p.bladePivot?.rotation.set(0, 0, 0);
    p.trigger?.rotation.set(0, 0, 0);
    p.safetyLatch?.rotation.set(0, 0, 0);
    p.wheel?.rotation.set(0, 0, 0);
    p.crank?.rotation.set(0, 0, 0);
    p.agitator?.rotation.set(0, 0, 0);
    p.valveKnob?.rotation.set(0, 0, 0);
    p.wandBallJoint?.rotation.set(0, 0, 0);
    p.clamshellPivot?.rotation.set(0, 0, 0);
    p.lowerHandle?.rotation.set(0, 0, 0);
    p.bladeFlex?.rotation.set(0, 0, 0);
    p.hopperLid?.rotation.set(0, 0, 0);
    if (p.muzzleFx) p.muzzleFx.visible = false;
    if (p.steamVentFx) p.steamVentFx.visible = false;
    if (p.deflectorArcs) {
      for (const arc of p.deflectorArcs) arc.visible = false;
    }
    if (p.flourPour) {
      p.flourPour.visible = false;
      p.flourPour.position.set(-0.025, 0.155, -0.14);
      p.flourPour.rotation.set(0, 0, 0);
      p.flourPour.scale.set(1, 1, 1);
    }

    if (p.spentMagazine) {
      p.spentMagazine.visible = false;
      p.spentMagazine.position.set(0, 0, 0);
      p.spentMagazine.rotation.set(0, 0, 0);
    }
    if (id === 'frosting') {
      p.magazine?.position.set(0, 0, 0);
      p.magazine?.rotation.set(0, 0, 0);
      if (p.magazine) p.magazine.visible = true;
      if (p.rosette) p.rosette.scale.setScalar(1);
      p.bagBody?.scale.set(1, 1, 1);
      p.bolt?.position.set(-0.045, 0.018, -0.31);
      this.applyFrostingFlavorVisuals(this.frostingFlavor);
    } else if (id === 'torch') {
      if (p.magazine) p.magazine.visible = true;
      p.magazine?.position.set(0, -0.12, 0);
      p.magazine?.rotation.set(0, 0, 0);
    } else if (id === 'shotgun') {
      if (p.hopperLid) {
        p.hopperLid.position.set(0.068, 0.073, 0.0);
        p.hopperLid.rotation.set(0, 0, 0);
      }
      if (p.magazine) {
        p.magazine.visible = false;
        p.magazine.position.set(-0.08, 0.3, -0.14);
        p.magazine.rotation.set(0, 0, 0);
      }
    } else if (id === 'waffle') {
      if (p.shellPips) {
        for (const pip of p.shellPips) {
          pip.position.set(pip.userData.baseX ?? 0, pip.userData.baseY ?? 0, 0);
        }
      }
    } else if (id === 'steam') {
      if (p.magazine) p.magazine.visible = true;
      p.magazine?.position.set(0.0, 0.084, -0.025);
      p.magazine?.rotation.set(0, 0, 0);
      if (p.needle) p.needle.rotation.z = 1.4;
    } else if (id === 'boomerang') {
      if (p.bladePivot) {
        p.bladePivot.position.set(0, -0.02, 0.02);
        p.bladePivot.rotation.set(0, 0, 0);
        p.bladePivot.visible = this.boomerangs.length === 0;
      }
    } else if (id === 'mixer') {
      if (p.magazine) p.magazine.visible = true;
      p.magazine?.position.set(-0.056, 0.014, -0.012);
      p.magazine?.rotation.set(0, 0, Math.PI / 2);
      p.bolt?.position.set(0, 0.104, -0.016);
    } else if (id === 'cookie') {
      if (p.hopperLid) {
        p.hopperLid.visible = true;
        p.hopperLid.position.set(0, 0.025, -0.295);
        p.hopperLid.rotation.set(0, 0, 0);
      }
      if (p.magazine) p.magazine.visible = true;
      p.magazine?.position.set(0, 0.025, -0.28);
      p.magazine?.rotation.set(0, 0, 0);
      p.bolt?.position.set(0, 0.025, 0.09);
    } else if (id === 'siphon') {
      if (p.magazine) p.magazine.visible = true;
      p.magazine?.position.set(-0.048, 0.052, -0.01);
      p.magazine?.rotation.set(0, 0, 0.72);
      if (p.needle) p.needle.rotation.z = 1.1;
    } else if (id === 'rollingpin') {
      if (p.shellPips) {
        for (const fin of p.shellPips) {
          const ang = (fin.userData.baseAngle as number) ?? 0;
          fin.position.set(0, Math.cos(ang) * 0.058, Math.sin(ang) * 0.058);
          fin.rotation.set(ang, 0, 0);
        }
      }
    }

    if (p.defaultPoses) {
      if (p.rightHandRig) {
        applyHandPose(p.rightHandRig, p.defaultPoses.right, 1);
      }
      if (p.leftHandRig) {
        applyHandPose(p.leftHandRig, p.defaultPoses.left, 1);
      }
    }
  }

  private getSpec(id: WeaponId): WeaponSpec {
    return this.activeSpecOverride && this.activeSpecOverride.id === id ? this.activeSpecOverride : WEAPON_SPECS[id];
  }

  private updateDiegeticGauge(id: WeaponId): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    const spec = this.getSpec(id);
    const ratio = spec.magSize > 0 ? Math.max(0.04, this.ammo[id] / spec.magSize) : 1.0;

    if (id === 'knife') {
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(0x2cf4e6);
    } else if (id === 'frosting') {
      // Expressive unified deformable piping bag: unmistakably flattens ~48% cross-section as buttercream drains (ZERO pink egg in grey shell!)
      rig.gauge.scale.set(1, 1, 1);
      if (rig.parts.bagBody) {
        const fillCurve = Math.pow(ratio, 1.85);
        const plumpX = 0.48 + fillCurve * 0.52;
        const plumpY = 0.34 + fillCurve * 0.66;
        const lenZ = 0.88 + fillCurve * 0.12;
        rig.parts.bagBody.scale.set(plumpX, plumpY, lenZ);
      }
    } else if (id === 'torch') {
      rig.gauge.scale.set(1, 1, ratio);
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.25 ? 0xff2e55 : 0xffae2b);
    } else if (id === 'shotgun') {
      rig.gauge.scale.set(ratio, 1, 1);
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.34 ? 0xff9b26 : 0xfff3d6);
      if (rig.parts.flourMound) {
        rig.parts.flourMound.position.y = THREE.MathUtils.lerp(0.004, 0.042, ratio);
        rig.parts.flourMound.scale.set(1.0, THREE.MathUtils.lerp(0.16, 0.44, ratio), 1.0);
      }
      if (rig.parts.needle) {
        rig.parts.needle.rotation.x = THREE.MathUtils.lerp(1.45, -1.25, ratio);
      }
    } else if (id === 'waffle') {
      const charges = this.ammo.waffle;
      const waffleMax = Math.max(1, this.getSpec('waffle').magSize);
      rig.gauge.scale.set(Math.max(0.08, Math.min(1, charges / waffleMax)), 1, 1);
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(charges <= 1 ? 0xff5a2b : 0x2cf4e6);
      if (rig.parts.shellPips) {
        rig.parts.shellPips.forEach((pip, i) => {
          const mat = pip.material as THREE.MeshBasicMaterial;
          if (i < charges) {
            mat.color.setHex(charges === 1 ? 0xffae2b : 0x2cf4e6);
          } else {
            mat.color.setHex(0x282634);
          }
        });
      }
    } else if (id === 'steam') {
      rig.gauge.scale.set(1, 1, Math.max(0.08, ratio));
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.22 ? 0xff5da2 : 0x2cf4e6);
      if (rig.parts.needle) {
        rig.parts.needle.rotation.z = THREE.MathUtils.lerp(1.8, -1.6, ratio);
      }
    } else if (id === 'boomerang') {
      const ready = this.ammo.boomerang > 0 && this.boomerangs.length === 0;
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ready ? 0x2cf4e6 : 0x3b2c5e);
    } else if (id === 'mixer') {
      rig.gauge.scale.set(1, Math.max(0.1, ratio), 1);
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.25 ? 0xff2e55 : 0x2cf4e6);
    } else if (id === 'cookie') {
      rig.gauge.scale.set(1, 1, Math.max(0.05, ratio));
      if (rig.parts.bolt) {
        // Notched plunger rod advances forward into tube as dough discs are fired!
        rig.parts.bolt.position.z = THREE.MathUtils.lerp(-0.08, 0.09, ratio);
      }
    } else if (id === 'siphon') {
      rig.gauge.scale.set(1, Math.max(0.08, ratio), 1);
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ratio <= 0.2 ? 0xff5da2 : 0x2cf4e6);
      if (rig.parts.needle) {
        rig.parts.needle.rotation.z = THREE.MathUtils.lerp(1.7, -1.5, ratio);
      }
    } else if (id === 'rollingpin') {
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(0xa86bff);
    }
  }

  public getFrostingFlavor(): 'pink' | 'blue' {
    return this.frostingFlavor;
  }

  public getFrostingColor(): number {
    return this.frostingFlavor === 'blue' ? 0x48e5ff : 0xff5da2;
  }

  private applyFrostingFlavorVisuals(activeFlavor: 'pink' | 'blue', spentFlavor?: 'pink' | 'blue'): void {
    const rig = this.rigs.get('frosting');
    if (!rig) return;
    const p = rig.parts;
    const setMat = (mat: THREE.MeshStandardMaterial | undefined, flavor: 'pink' | 'blue', spent = false) => {
      if (!mat) return;
      if (flavor === 'blue') {
        mat.color.setHex(spent ? 0x2db2e0 : 0x2cd4ff);
        mat.emissive.setHex(0x0c5582);
        mat.emissiveIntensity = spent ? 0.16 : 0.28;
      } else {
        mat.color.setHex(spent ? 0xe064a0 : 0xff72b4);
        mat.emissive.setHex(0x7c1646);
        mat.emissiveIntensity = spent ? 0.14 : 0.22;
      }
    };
    setMat(p.frostingCoreMat, activeFlavor, false);
    if (spentFlavor) {
      setMat(p.spentFrostingMat, spentFlavor, true);
    }
    if (p.muzzleFx) {
      const palette =
        activeFlavor === 'blue'
          ? [0x62e8ff, 0xcbfaff, 0x35c8f5, 0x9efaff]
          : [0xff94cc, 0xffd6ec, 0xff78be, 0x7ef7ff];
      let idx = 0;
      p.muzzleFx.traverse((ch) => {
        if ((ch as THREE.Sprite).isSprite) {
          const mat = (ch as THREE.Sprite).material as THREE.SpriteMaterial;
          mat.color.setHex(palette[idx % palette.length]);
          idx++;
        }
      });
    }
  }

  public startReload(): void {
    if (!this.currentId) {
      // Unarmed baker flour-dust clap/rub flourish on pressing R!
      if (this.bareHandAction === 'none') {
        this.triggerBareHandAction('flour_rub');
      }
      return;
    }
    if (this.isReloading) return;

    // Pressing R while Pie Server Boomerang is airborne recalls it instantly!
    if (this.currentId === 'boomerang' && this.boomerangs.length > 0) {
      let recalledAny = false;
      for (const b of this.boomerangs) {
        if (!b.recalled) {
          b.returning = true;
          b.recalled = true;
          b.passId = this.nextBoomerangPassId++;
          recalledAny = true;
        }
      }
      if (recalledAny) {
        this.audio.playBoomerangThrow();
      }
      return;
    }

    const spec = this.getCurrentSpec() ?? WEAPON_SPECS[this.currentId];
    if (!spec.isMelee && this.ammo[this.currentId] >= spec.magSize) return;
    const effReload = spec.reloadTime / Math.max(0.5, this.reloadSpeedMult);
    this.isReloading = true;
    this.reloadTimer = effReload;
    this.reloadDuration = effReload;
    this.prevReloadP = 0;
    this.reloadStartRatio = spec.magSize > 0 ? Math.max(0.04, this.ammo[this.currentId] / spec.magSize) : 1.0;
    if (spec.id === 'frosting') {
      // Consistent vibrant signature strawberry-pink buttercream (eliminates washed-out pale-blue balloon during reload!)
      this.nextFrostingFlavor = 'pink';
      this.applyFrostingFlavorVisuals('pink', 'pink');
    }
    if (spec.id === 'knife') {
      this.audio.playKnifeSlash(true);
    } else if (spec.id === 'rollingpin') {
      this.audio.playRollingPinSwing(false);
    } else {
      this.audio.playReload();
    }
  }

  public throwSourdoughGrenade(player: PlayerController): boolean {
    if (player.grenadeCooldown > 0 || player.isInBakery) return false;
    player.grenadeCooldown = player.grenadeMaxCooldown;
    this.audio.playGrenadeThrow();

    const jarGroup = new THREE.Group();
    const jarMat = createStylizedMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.65, rimColor: 0x2cf4e6 });
    const doughMat = createStylizedMaterial({
      color: 0xffd58a,
      emissive: 0xff9b26,
      emissiveIntensity: 0.75,
      rimColor: 0xff5da2,
    });
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 12), jarMat);
    const dough = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), doughMat);
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.05, 12),
      createStylizedMaterial({ color: 0xd93848 })
    );
    lid.position.y = 0.15;
    jarGroup.add(jar, dough, lid);
    this.scene.add(jarGroup);

    const origin = player.getEyePosition().addScaledVector(player.getForward(), 0.75);
    const vel = player.getForward().multiplyScalar(17.5);
    vel.y += 4.2;
    const rec = this.physics.addDynamicSphere(origin, vel, 0.18, jarGroup, 0.45, 'grenade');
    this.grenades.push({ rec, mesh: jarGroup, fuse: 1.55 });
    return true;
  }

  private triggerAreaAttack(
    pos: THREE.Vector3,
    radius: number,
    damage: number,
    source: 'grenade' | 'siphon' | 'rollingpin' | 'steam'
  ): void {
    if (this.callbacks.onAreaAttack) {
      this.callbacks.onAreaAttack(pos, radius, damage, source);
    } else if (this.callbacks.onGrenadeExplode) {
      this.callbacks.onGrenadeExplode(pos, radius, damage);
    }
  }

  public getMuzzleWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    const xOff = THREE.MathUtils.lerp(0.18, 0.04, this.adsBlend);
    const yOff = THREE.MathUtils.lerp(-0.1, -0.085, this.adsBlend);
    out.set(xOff, yOff, -0.82);
    this.camera.updateMatrixWorld();
    return out.applyMatrix4(this.camera.matrixWorld);
  }

  public spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number, radius = 0.022): void {
    const dir = end.clone().sub(start);
    const totalDist = dir.length();
    if (totalDist < 0.25) return;
    dir.divideScalar(totalDist);
    // Start slightly ahead of barrel tip & taper sleekly so tracer never distorts into a flat vertical pyramid!
    const segStart = start.clone().addScaledVector(dir, Math.min(0.18, totalDist * 0.25));
    const segLen = Math.max(0.1, segStart.distanceTo(end));
    const r = Math.max(0.004, radius * 0.36);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(getSharedTracerGeo(), mat);
    mesh.scale.set(r, r, segLen);
    mesh.userData.skipNormalOutline = true;
    mesh.layers.set(LAYER_SKIP_NORMAL);
    mesh.position.copy(segStart).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.085, maxLife: 0.085 });
  }

  public spawnImpactDecal(pos: THREE.Vector3, normal: THREE.Vector3, color: number, size = 0.34): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const decal = new THREE.Mesh(getSharedDecalGeo(), mat);
    decal.scale.setScalar(size);
    decal.userData.skipNormalOutline = true;
    decal.layers.set(LAYER_SKIP_NORMAL);
    decal.position.copy(pos).addScaledVector(normal, 0.015);
    decal.lookAt(pos.clone().add(normal));
    decal.rotation.z = Math.random() * Math.PI * 2;
    this.scene.add(decal);
    this.decals.push(decal);
    if (this.decals.length > 75) {
      const oldest = this.decals.shift()!;
      this.scene.remove(oldest);
      if (oldest.geometry && !oldest.geometry.userData?.sharedCached) oldest.geometry.dispose();
      (oldest.material as THREE.Material).dispose();
    }
  }

  private disposeObject3D(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry && !mesh.geometry.userData?.sharedCached) {
          mesh.geometry.dispose();
        }
        if (Array.isArray(mesh.material)) {
          for (const mat of mesh.material) {
            if (mat && !mat.userData?.sharedCached) mat.dispose();
          }
        } else if (mesh.material && !mesh.material.userData?.sharedCached) {
          mesh.material.dispose();
        }
      } else if ((child as THREE.Sprite).isSprite) {
        (child as THREE.Sprite).material?.dispose();
      }
    });
  }

  public clearEffects(): void {
    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
      if (t.mesh.geometry && !t.mesh.geometry.userData?.sharedCached) t.mesh.geometry.dispose();
      (t.mesh.material as THREE.Material).dispose();
    }
    this.tracers = [];
    for (const d of this.decals) {
      this.scene.remove(d);
      if (d.geometry && !d.geometry.userData?.sharedCached) d.geometry.dispose();
      (d.material as THREE.Material).dispose();
    }
    this.decals = [];
    for (const g of this.grenades) {
      this.scene.remove(g.mesh);
      this.disposeObject3D(g.mesh);
      this.physics.removeDynamicBody(g.rec);
    }
    this.grenades = [];
    for (const b of this.boomerangs) {
      this.scene.remove(b.group);
      this.disposeObject3D(b.group);
    }
    this.boomerangs = [];
    for (const c of this.siphonCanisters) {
      this.scene.remove(c.mesh);
      this.disposeObject3D(c.mesh);
    }
    this.siphonCanisters = [];
    for (const fx of this.burstFx) {
      this.scene.remove(fx.mesh);
      this.disposeObject3D(fx.mesh);
    }
    this.burstFx = [];
  }

  public update(dt: number, input: InputManager, player: PlayerController, allowCombat: boolean): void {
    // Update active Sourdough Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const gr = this.grenades[i];
      gr.fuse -= dt;
      const swell = 1 + (1.55 - gr.fuse) * 0.65;
      gr.mesh.scale.setScalar(swell);
      if (gr.fuse <= 0) {
        const pos = gr.mesh.position.clone();
        this.scene.remove(gr.mesh);
        this.disposeObject3D(gr.mesh);
        this.physics.removeDynamicBody(gr.rec);
        this.grenades.splice(i, 1);
        this.audio.playSourdoughExplosion();
        this.spawnBurstSphere(pos, 0xffd58a, 0.6, 5.8, 0.78, 0.36);
        this.triggerAreaAttack(pos, 6.2, 135, 'grenade');
        this.callbacks.onComicPopup('YEAST BOOM!', pos.clone().add(new THREE.Vector3(0, 1.0, 0)), '#ffae2b');
      }
    }

    if (!allowCombat || !input.isGameplayActive()) {
      this.isAds = false;
      this.shieldBlocking = false;
      this.shieldParryTimer = 0;
      this.wasWaffleGuardHeld = false;
      this.stepSimulation(dt, player);
      return;
    }

    // Weapon Switching: Destiny 3-Slot Loadout Mode [1/2/3] in Ship Strike, or 11-Weapon Dev/Bakery Hotkeys!
    if (this.loadoutMode) {
      if (input.wasPressed('Digit1')) this.callbacks.onSelectLoadoutSlot?.(0);
      if (input.wasPressed('Digit2')) this.callbacks.onSelectLoadoutSlot?.(1);
      if (input.wasPressed('Digit3')) this.callbacks.onSelectLoadoutSlot?.(2);
      const wheel = input.consumeWheel();
      if (wheel !== 0) this.callbacks.onCycleLoadout?.(wheel > 0 ? 1 : -1);
    } else {
      if (input.wasPressed('Digit1')) this.equip('knife');
      if (input.wasPressed('Digit2')) this.equip('frosting');
      if (input.wasPressed('Digit3')) this.equip('torch');
      if (input.wasPressed('Digit4')) this.equip('shotgun');
      if (input.wasPressed('Digit5')) this.equip('waffle');
      if (input.wasPressed('Digit6')) this.equip('steam');
      if (input.wasPressed('Digit7')) this.equip('boomerang');
      if (input.wasPressed('Digit8')) this.equip('mixer');
      if (input.wasPressed('Digit9')) this.equip('cookie');
      if (input.wasPressed('Digit0')) this.equip('siphon');
      if (input.wasPressed('Minus')) this.equip('rollingpin');

      const wheel = input.consumeWheel();
      if (wheel !== 0) this.cycleWeapon(wheel > 0 ? 1 : -1);
    }

    if (input.wasPressed('KeyR')) this.startReload();
    if (input.wasPressed('KeyQ')) this.throwSourdoughGrenade(player);

    // Unarmed LMB triggers crisp bare-hand reach/grab gesture!
    if (this.currentId === null && input.wasMousePressed(0) && this.bareHandAction === 'none') {
      this.triggerBareHandAction('grab');
    }

    const spec = this.getCurrentSpec();

    // RMB vs Mobile ADS Toggle invariant (§3 R2 of SPEC.md)
    this.isAds = Boolean(
      spec &&
        !spec.isMelee &&
        spec.id !== 'steam' &&
        spec.id !== 'waffle' &&
        spec.id !== 'rollingpin' &&
        !this.isReloading &&
        input.isMouseDown(2)
    );

    // Waffle Shield Guard / Timed Parry (RMB hold)
    if (spec?.id === 'waffle' && !this.isReloading && input.isMouseDown(2)) {
      this.shieldBlocking = true;
      if (!this.wasWaffleGuardHeld) {
        this.shieldParryTimer = 0.22;
      } else {
        this.shieldParryTimer = Math.max(0, this.shieldParryTimer - dt);
      }
      this.wasWaffleGuardHeld = true;
    } else {
      this.shieldBlocking = false;
      this.shieldParryTimer = 0;
      this.wasWaffleGuardHeld = false;
    }

    // Fire / Slash / Alt-Burst trigger
    if (spec && !this.isReloading && this.fireCooldown <= 0) {
      const superRate = player.superActiveTimer > 0 ? 0.65 : 1.0;
      const primaryTrigger = spec.automatic ? input.isMouseDown(0) : input.wasMousePressed(0);
      const heavyAltTrigger = Boolean(
        (spec.isMelee || spec.id === 'steam' || spec.id === 'rollingpin') && input.wasMousePressed(2)
      );

      if (primaryTrigger || heavyAltTrigger) {
        if (spec.id === 'boomerang' && this.boomerangs.length > 0) {
          if (primaryTrigger) {
            for (const b of this.boomerangs) {
              if (!b.recalled) {
                b.returning = true;
                b.recalled = true;
                b.passId = this.nextBoomerangPassId++;
                this.audio.playBoomerangThrow();
              }
            }
          }
        } else if (!spec.isMelee && this.ammo[spec.id] <= 0 && player.superActiveTimer <= 0) {
          this.startReload();
        } else {
          this.fireWeapon(spec, player, heavyAltTrigger);
          this.fireCooldown = spec.fireRate * superRate * (heavyAltTrigger ? 1.45 : 1.0);
        }
      }
    }

    this.stepSimulation(dt, player);
  }

  private stepSimulation(dt: number, player: PlayerController): void {
    this.animTimeSec += dt;

    // Update active transient burst FX & tracers so both live gameplay and deterministic stepping stay clean
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        if (t.mesh.geometry && !t.mesh.geometry.userData?.sharedCached) t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }
    for (let i = this.burstFx.length - 1; i >= 0; i--) {
      const fx = this.burstFx[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        this.disposeObject3D(fx.mesh);
        this.burstFx.splice(i, 1);
      } else {
        const t = 1 - fx.life / fx.maxLife;
        fx.mesh.scale.setScalar(THREE.MathUtils.lerp(fx.startScale, fx.endScale, applyEase(t, 'outCubic')));
        const op = (1 - t) * fx.startOpacity;
        fx.mesh.traverse((ch) => {
          const mat = (ch as THREE.Mesh | THREE.Sprite).material as THREE.Material | undefined;
          if (mat && 'opacity' in mat) {
            (mat as THREE.MeshBasicMaterial).opacity = op;
          }
        });
      }
    }
    this.updateBoomerangs(dt, player);
    this.updateSiphonCanisters(dt, player);

    if (this.fireCooldown > 0) this.fireCooldown -= dt;

    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      this.muzzleLight.intensity = Math.max(0, (this.muzzleLightTimer / 0.085) * 5.2);
    } else {
      this.muzzleLight.intensity = 0;
    }

    if (this.muzzleFxTimer > 0) {
      this.muzzleFxTimer = Math.max(0, this.muzzleFxTimer - dt);
    }

    // Reload timer completion
    if (this.isReloading && this.currentId) {
      this.reloadTimer -= dt * (player.superActiveTimer > 0 ? 2.1 : 1.0);
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.prevReloadP = 0;
        const spec = this.getCurrentSpec() ?? WEAPON_SPECS[this.currentId];
        if (this.currentId === 'frosting') {
          this.frostingFlavor = this.nextFrostingFlavor;
        }
        if (!spec.isMelee) {
          this.ammo[this.currentId] = spec.magSize;
        }
        const rig = this.rigs.get(this.currentId);
        if (rig) this.resetRigParts(this.currentId, rig);
        this.updateDiegeticGauge(this.currentId);
        this.callbacks.onReloadComplete?.(this.currentId);
      }
    }

    // Continuous idle mechanical flourishes: crisp electric-blue pilot teardrop at Idle & ADS (hidden while reloading canister!) -> roaring directional Mach-diamond jet on Fire!
    const torchRig = this.rigs.get('torch');
    if (torchRig?.parts.pilotFlame) {
      const torchReloading = this.isReloading && this.currentId === 'torch';
      if (!torchReloading) {
        torchRig.parts.pilotFlame.visible = true;
        const pp = 0.94 + Math.sin(this.animTimeSec * 36) * 0.08 + Math.cos(this.animTimeSec * 57) * 0.04;
        torchRig.parts.pilotFlame.scale.set(0.96 + Math.sin(this.animTimeSec * 29) * 0.05, 0.96 + Math.cos(this.animTimeSec * 33) * 0.05, pp);
      }
    }
    if (torchRig?.parts.flame) {
      const fireSurge = clamp01(this.torchSpinBoost);
      torchRig.parts.flame.visible = !(this.isReloading && this.currentId === 'torch') && fireSurge > 0.04;
      if (torchRig.parts.flame.visible) {
        const pulse = 0.90 + Math.sin(this.animTimeSec * 44) * 0.14 + Math.cos(this.animTimeSec * 71) * 0.06;
        const jetLen = pulse * (0.45 + fireSurge * 1.45);
        const jetWid = pulse * (0.46 + fireSurge * 0.72);
        torchRig.parts.flame.scale.set(jetWid, jetWid, jetLen);
        torchRig.parts.flame.rotation.z = this.animTimeSec * 24;
      }
    }
    if (torchRig?.parts.spinCore) {
      this.torchSpinBoost = Math.max(0, this.torchSpinBoost - dt * 2.4);
      torchRig.parts.spinCore.rotation.z += dt * (2.5 + this.torchSpinBoost * 18);
    }
    const knifeRig = this.rigs.get('knife');
    if (knifeRig?.parts.spinCore) {
      knifeRig.parts.spinCore.rotation.y += dt * (player.superActiveTimer > 0 ? 12 : 3.5);
      knifeRig.parts.spinCore.rotation.x += dt * 1.8;
    }
    const mixerRig = this.rigs.get('mixer');
    if (mixerRig) {
      this.mixerSpinBoost = Math.max(0, this.mixerSpinBoost - dt * 2.6);
      const rpm = 3.2 + this.mixerSpinBoost * 38.0;
      if (mixerRig.parts.agitator) mixerRig.parts.agitator.rotation.z += dt * rpm;
      if (mixerRig.parts.spinCore) mixerRig.parts.spinCore.rotation.z -= dt * rpm;
    }
    const boomRig = this.rigs.get('boomerang');
    if (boomRig?.parts.gyroRing) {
      boomRig.parts.gyroRing.rotation.z -= dt * (this.boomerangs.length > 0 ? 4.0 : 15.0);
    }

    this.crosshairBloom = Math.max(0, this.crosshairBloom - dt * 3.8);
    this.boltKick = Math.max(0, this.boltKick - dt * 9.2);
    this.pumpAnim = Math.max(0, this.pumpAnim - dt * 3.6);
    this.crankSpin = Math.max(0, this.crankSpin - dt * 2.2);
    this.torchTriggerAnim = Math.max(0, this.torchTriggerAnim - dt * 10.5);
    this.shieldBashAnim = Math.max(0, this.shieldBashAnim - dt * 4.2);
    this.shieldParryFlash = Math.max(0, this.shieldParryFlash - dt * 3.6);
    this.steamValveAnim = Math.max(0, this.steamValveAnim - dt * 4.6);
    this.cookieTriggerAnim = Math.max(0, this.cookieTriggerAnim - dt * 6.2);
    this.siphonLeverAnim = Math.max(0, this.siphonLeverAnim - dt * 4.8);
    this.pinSlamAnim = Math.max(0, this.pinSlamAnim - dt * 3.2);
    this.boomerangThrowAnim = Math.max(0, this.boomerangThrowAnim - dt * 4.2);
    this.boomerangCatchAnim = Math.max(0, this.boomerangCatchAnim - dt * 3.8);
    this.equipProgress = Math.min(1, this.equipProgress + dt / 0.24);

    // Update reusable flour-dust puff VFX (crisp chalky baker's dust cloud rising cleanly around rubbing palms!)
    if (this.bareHandFlourTimer > 0) {
      this.bareHandFlourTimer = Math.max(0, this.bareHandFlourTimer - dt);
      const t = clamp01(1 - this.bareHandFlourTimer / 0.56);
      this.bareFlourPuff.visible = this.bareHandFlourTimer > 0;
      const sc = 0.88 + applyEase(t, 'outCubic') * 0.95;
      this.bareFlourPuff.scale.set(sc, sc * 0.94, sc);
      this.bareFlourPuff.position.set(0, -0.068 + t * 0.055, -0.29);
      const op = clamp01((1 - t * 0.65) * 0.92);
      for (const ch of this.bareFlourPuff.children) {
        const mat = (ch as THREE.Sprite).material as THREE.SpriteMaterial;
        mat.opacity = op;
      }
    } else {
      this.bareFlourPuff.visible = false;
    }

    if (this.currentId === null) {
      this.bareHandsGroup.visible = true;
      this.animateBareHands(dt, player);
    } else {
      this.bareHandsGroup.visible = false;
      this.animateCurrentRig(dt, player);
    }
  }

  private animateBareHands(dt: number, player: PlayerController): void {
    const rig = this.bareHandsRig;
    const horizSpeed = Math.hypot(player.velocity.x, player.velocity.z);
    if (player.isGrounded && horizSpeed > 0.6) {
      this.bobTimer += dt * horizSpeed * 1.55;
    }

    this.swayX = THREE.MathUtils.lerp(
      this.swayX,
      THREE.MathUtils.clamp(-player.lastLookDeltaX * 1.15, -0.06, 0.06),
      Math.min(1, dt * 11)
    );
    this.swayY = THREE.MathUtils.lerp(
      this.swayY,
      THREE.MathUtils.clamp(player.lastLookDeltaY * 1.0, -0.045, 0.045),
      Math.min(1, dt * 11)
    );

    this.fwdScratch.copy(player.getForward());
    const strafeSpeed = player.velocity.x * -this.fwdScratch.z + player.velocity.z * this.fwdScratch.x;
    this.strafeTilt = THREE.MathUtils.lerp(
      this.strafeTilt,
      THREE.MathUtils.clamp(-strafeSpeed * 0.0055, -0.07, 0.07),
      Math.min(1, dt * 10)
    );

    const sprintActive = player.isSprinting && !player.isSliding && horizSpeed > 3.5 ? 1 : 0;
    this.sprintBlend = THREE.MathUtils.lerp(this.sprintBlend, sprintActive, Math.min(1, dt * 10));
    this.slideBlend = THREE.MathUtils.lerp(this.slideBlend, player.isSliding ? 1 : 0, Math.min(1, dt * 12));

    if (player.landingImpulse > 0) {
      this.airDropVel -= player.landingImpulse * 1.1;
    }
    const airTarget = player.isGrounded ? 0 : THREE.MathUtils.clamp(-player.velocity.y * 0.005, -0.045, 0.04);
    this.airDropVel += (135 * (airTarget - this.airDropPos) - 14 * this.airDropVel) * dt;
    this.airDropPos += this.airDropVel * dt;

    const t = this.animTimeSec;
    const walkAmt = player.isGrounded ? clamp01(horizSpeed / 6.0) : 0;
    const pumpWave = Math.sin(this.bobTimer * 1.15);
    const pumpCos = Math.cos(this.bobTimer * 1.15);

    // Agile asymmetric baker-fighter idle poise (breaks symmetrical zombie/piano-typing look!) + opposite-phase sprint pump!
    const idleAsym = 1 - this.sprintBlend;
    let lx = rig.leftBasePos.x - 0.012 * idleAsym + Math.sin(t * 1.5) * 0.003 + this.swayX * 0.7 - this.sprintBlend * 0.016;
    let ly =
      rig.leftBasePos.y +
      0.014 * idleAsym +
      Math.sin(t * 2.1) * 0.0045 +
      this.swayY * 0.7 +
      this.airDropPos +
      pumpWave * (0.01 * walkAmt + 0.088 * this.sprintBlend) +
      0.046 * this.sprintBlend -
      this.slideBlend * 0.035;
    let lz =
      rig.leftBasePos.z +
      0.016 * idleAsym +
      pumpCos * (0.01 * walkAmt + 0.054 * this.sprintBlend) +
      this.slideBlend * 0.02;

    let rx = rig.rightBasePos.x + 0.008 * idleAsym + Math.cos(t * 1.4) * 0.003 + this.swayX * 0.7 + this.sprintBlend * 0.016;
    let ry =
      rig.rightBasePos.y -
      0.012 * idleAsym +
      Math.sin(t * 2.1 + 0.65) * 0.0045 +
      this.swayY * 0.7 +
      this.airDropPos -
      pumpWave * (0.01 * walkAmt + 0.082 * this.sprintBlend) +
      0.018 * this.sprintBlend +
      this.slideBlend * 0.022;
    let rz =
      rig.rightBasePos.z -
      0.012 * idleAsym -
      pumpCos * (0.01 * walkAmt + 0.054 * this.sprintBlend) -
      this.slideBlend * 0.025;

    // Strong asymmetric athletic sprint pump with STRAIGHT neutral boxer wrist alignment (ZERO inward left wrist pinch!)
    const sprintPumpY = Math.sin(this.bobTimer * 1.15 + 0.85) * 0.088 * this.sprintBlend;
    const sprintPumpZ = Math.cos(this.bobTimer * 1.15 + 0.85) * 0.066 * this.sprintBlend;
    let lrx = rig.leftBaseRot.x + 0.05 * idleAsym + Math.cos(t * 2.1) * 0.02 + (0.14 + pumpWave * 0.18) * this.sprintBlend;
    let lry = rig.leftBaseRot.y - 0.08 * idleAsym - (0.06 + pumpCos * 0.08) * this.sprintBlend;
    let lrz = rig.leftBaseRot.z + 0.14 * idleAsym + this.strafeTilt + this.slideBlend * 0.28 + (0.16 + pumpWave * 0.10) * this.sprintBlend;

    let rrx = rig.rightBaseRot.x - 0.04 * idleAsym + Math.cos(t * 2.1 + 0.65) * 0.02 + (0.10 - pumpWave * 0.18) * this.sprintBlend;
    let rry = rig.rightBaseRot.y + 0.06 * idleAsym + (0.08 + pumpCos * 0.08) * this.sprintBlend;
    let rrz = rig.rightBaseRot.z - 0.08 * idleAsym + this.strafeTilt + this.slideBlend * 0.28 - (0.18 + pumpWave * 0.10) * this.sprintBlend;
    ly += sprintPumpY + 0.026 * this.sprintBlend;
    ry -= sprintPumpY + 0.020 * this.sprintBlend;
    lz -= sprintPumpZ + 0.028 * this.sprintBlend;
    rz += sprintPumpZ + 0.022 * this.sprintBlend;

    // Drive live anatomical finger articulation (expressive curved baker rest -> tight organic athletic sprint fists!)
    const airFan = player.isGrounded ? 0 : clamp01(-this.airDropPos * 16);
    const landCatch = player.isGrounded ? clamp01(this.airDropPos * 20) : 0;
    let leftCurl = 0.42 + this.sprintBlend * 1.16 - airFan * 0.14 + landCatch * 0.16;
    let rightCurl = 0.48 + this.sprintBlend * 1.16 - airFan * 0.14 + landCatch * 0.16;
    let leftSplay = 0.062 + airFan * 0.065 - this.sprintBlend * 0.072;
    let rightSplay = 0.058 + airFan * 0.065 - this.sprintBlend * 0.072;

    // Interactive Bare-Hand Actions: 'grab' (Baking/Interact Reach) & 'flour_rub' (Baker Clap & Flour Dust!)
    if (this.bareHandAction !== 'none' && this.bareHandTimer > 0) {
      const prevP = clamp01(1 - this.bareHandTimer / this.bareHandDuration);
      this.bareHandTimer = Math.max(0, this.bareHandTimer - dt);
      const p = clamp01(1 - this.bareHandTimer / this.bareHandDuration);

      if (this.bareHandAction === 'grab') {
        // Right-hand anticipation pull-back -> snappy forward grab reach (fingers open!) -> real clench pull w/ left counter-balance!
        const reach = evalScalarTrack(
          [
            { t: 0.0, v: 0.0 },
            { t: 0.16, v: -0.22, ease: 'outCubic' },
            { t: 0.46, v: 1.0, ease: 'outBack' },
            { t: 0.68, v: 0.78, ease: 'smooth' },
            { t: 1.0, v: 0.0, ease: 'inOutQuart' },
          ],
          p
        );
        const clench = pulseBell(clamp01((p - 0.28) / 0.62), 0.35);
        rx -= reach * 0.068;
        ry += reach * 0.038 - clench * 0.012;
        rz -= reach * 0.064;
        rrx += reach * 0.10 - clench * 0.16;
        rry += reach * 0.20;
        rrz -= clench * 0.34;
        // Active clutching grab curl (clearly grasping fingers & opposed thumb — NOT flat palm push!)
        rightCurl = 0.56 + clench * 0.78;
        rightSplay = (1 - clench) * 0.08;
        // Natural torso counter-balance pullback on left hand with active clutching curl (ZERO stiff flat-poking fingers!)
        const cb = Math.max(0, reach);
        lx -= cb * 0.018;
        ly -= cb * 0.018;
        lz += cb * 0.022;
        lrx += cb * 0.12;
        lrz += cb * 0.14;
        leftCurl = 0.66 + clench * 0.42;
        leftSplay = 0.045;
      } else if (this.bareHandAction === 'flour_rub') {
        // Hero-scale close-foreground brisk baker flour-rub w/ clean 2cm inter-palm clearance (ZERO clipping!) & visible chalky flour puff cloud!
        const meet = evalScalarTrack(
          [
            { t: 0.0, v: 0.0 },
            { t: 0.20, v: 1.0, ease: 'outBack' },
            { t: 0.78, v: 1.0, ease: 'linear' },
            { t: 1.0, v: 0.0, ease: 'inOutQuart' },
          ],
          p
        );
        const rubCycle = p >= 0.20 && p <= 0.76 ? Math.sin(((p - 0.20) / 0.56) * Math.PI * 4) : 0;
        const clapImpact = pulseBell(clamp01((p - 0.16) / 0.18), 0.3);

        if (crossedBeat(prevP, p, 0.16) || crossedBeat(prevP, p, 0.48)) {
          this.bareHandFlourTimer = 0.56;
        }

        // Clean asymmetric diagonal rub: left hand slightly higher/forward, right hand sliding briskly underneath with 1.8cm clearance (ZERO mesh interpenetration or parallel robot forearms!)
        const brushOff = p >= 0.34 && p <= 0.78 ? pulseBell((p - 0.34) / 0.44, 0.45) : 0;
        lx += meet * 0.106 - brushOff * 0.012;
        ly += meet * 0.056 + brushOff * 0.012 + rubCycle * 0.020 - clapImpact * 0.004;
        lz -= meet * 0.016 + brushOff * 0.006;
        lrx += meet * 0.22 - brushOff * 0.06;
        lry += meet * 0.38 - brushOff * 0.10;
        lrz += meet * 0.74 - brushOff * 0.14;

        rx -= meet * 0.102 - brushOff * 0.012;
        ry += meet * 0.026 - brushOff * 0.010 - rubCycle * 0.020 - clapImpact * 0.004;
        rz += meet * 0.026 + brushOff * 0.008;
        rrx += meet * 0.10 + brushOff * 0.06;
        rry -= meet * 0.36 - brushOff * 0.10;
        rrz -= meet * 0.56 - brushOff * 0.12;

        leftCurl = THREE.MathUtils.lerp(0.42, 0.28, meet);
        rightCurl = THREE.MathUtils.lerp(0.46, 0.30, meet);
        leftSplay = 0.024 * meet + 0.055 * brushOff;
        rightSplay = 0.024 * meet + 0.055 * brushOff;
      }

      if (this.bareHandTimer <= 0) {
        this.bareHandAction = 'none';
      }
    }

    const applyBareFingers = (
      hRig: typeof rig.leftHandRig,
      curl: number,
      splay: number,
      breathOffset: number,
      wristDragPitch: number,
      wristDragYaw: number
    ) => {
      // Natural resting finger cascade matching act1_concept_v2 (index gently curved -> pinky softly tucked) -> tight fists in sprint!
      const grad = [0.58, 0.88, 1.20, 1.50];
      for (let i = 0; i < 4; i++) {
        const wave = Math.sin(t * 2.1 + breathOffset + i * 0.46) * 0.024 * (1 - this.sprintBlend * 0.8);
        const g = THREE.MathUtils.lerp(grad[i], 1.28, this.sprintBlend);
        const c = Math.max(0.06, (curl + wave) * g);
        const f = hRig.fingers[i];
        f.mcp.rotation.set(-Math.min(1.58, c * 0.84), -(hRig.side === 'right' ? 1 : -1) * (i - 1.35) * (splay + 0.036), 0);
        f.pip.rotation.x = -Math.min(1.78, c * 1.12);
        f.dip.rotation.x = -Math.min(1.22, c * 0.74);
      }
      const sSign = hRig.side === 'right' ? 1 : -1;
      const thumbBreath = Math.sin(t * 2.1 + breathOffset - 0.35) * 0.018;
      // Tight athletic THUMB-OVER-INDEX-MIDDLE fist clamp in sprint w/ smooth organic thumb knuckle silhouette!
      const thumbPitch = 0.12 + curl * 0.10 + this.sprintBlend * 0.14 + thumbBreath;
      const thumbOppose = 0.12 + curl * 0.24 + this.sprintBlend * 0.34;
      const qBase = hRig.thumb.base.quaternion;
      const qBaseInv = qBase.clone().invert();
      const qPalm = new THREE.Quaternion().setFromEuler(new THREE.Euler(-thumbPitch, -sSign * thumbOppose, 0, 'YXZ'));
      const qPron = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sSign * thumbOppose * 1.15);
      hRig.thumb.cmc.quaternion.copy(qBaseInv).multiply(qPalm).multiply(qBase).multiply(qPron);
      hRig.thumb.mcp.rotation.x = -(0.16 + curl * 0.26 + this.sprintBlend * 0.32);
      hRig.thumb.ip.rotation.x = -(0.14 + curl * 0.24 + this.sprintBlend * 0.36);
      // Natural clamped wrist follow-through drag (zero swan-neck wrist drop!)
      hRig.wristPivot.rotation.set(THREE.MathUtils.clamp(wristDragPitch, -0.10, 0.16), wristDragYaw, 0);
    };
    const lWristPitch = THREE.MathUtils.clamp(-this.airDropPos * 4.5 + this.swayY * 2.8 - pumpWave * 0.08 * (walkAmt + this.sprintBlend), -0.26, 0.26);
    const rWristPitch = THREE.MathUtils.clamp(-this.airDropPos * 4.5 + this.swayY * 2.8 + pumpWave * 0.08 * (walkAmt + this.sprintBlend), -0.26, 0.26);
    const wristYawDrag = THREE.MathUtils.clamp(-this.swayX * 3.4, -0.22, 0.22);
    applyBareFingers(rig.leftHandRig, leftCurl, leftSplay, 0.0, lWristPitch, wristYawDrag);
    applyBareFingers(rig.rightHandRig, rightCurl, rightSplay, 0.65, rWristPitch, wristYawDrag);

    rig.leftHand.position.set(lx, ly, lz);
    rig.leftHand.rotation.set(lrx, lry, lrz);
    rig.rightHand.position.set(rx, ry, rz);
    rig.rightHand.rotation.set(rrx, rry, rrz);
    this.bareHandsGroup.position.set(0, 0, 0);
  }

  private updateBoomerangs(dt: number, player: PlayerController): void {
    const playerHandPos = player.getEyePosition().addScaledVector(
      new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw)),
      0.24
    );

    for (let i = this.boomerangs.length - 1; i >= 0; i--) {
      const b = this.boomerangs[i];
      b.flightTime += dt;
      const prevPos = b.position.clone();

      // Spin pie server rapidly around local Y & counter-spin gyro ring
      b.spinPivot.rotation.y += dt * 32;
      b.spinPivot.rotation.x = 0.31; // 18° aerodynamic boomerang bank
      b.gyroRing.rotation.z -= dt * 45;

      if (!b.returning) {
        // Curved outbound flight
        const stepSpeed = 26.0;
        const curveForce = b.rightAxis.clone().multiplyScalar(-9.5 * dt);
        b.velocity.add(curveForce).normalize().multiplyScalar(stepSpeed);
        const stepVec = b.velocity.clone().multiplyScalar(dt);
        const stepDist = stepVec.length();
        const stepDir = stepDist > 0.0001 ? stepVec.clone().divideScalar(stepDist) : b.velocity.clone().normalize();

        const wallHit = this.physics.castWorldRay(b.position, stepDir, stepDist + 0.2, player.collider);
        if (wallHit) {
          b.position.copy(wallHit.point).addScaledVector(wallHit.normal, 0.25);
          b.returning = true;
          b.passId = this.nextBoomerangPassId++;
          this.spawnImpactDecal(wallHit.point, wallHit.normal, 0x2cf4e6, 0.24);
          this.audio.playWaffleBlock(false);
        } else {
          b.position.add(stepVec);
          b.outDist += stepDist;
          if (b.outDist >= 24.0 || b.flightTime >= 0.85) {
            b.returning = true;
            b.passId = this.nextBoomerangPassId++;
          }
        }
      } else {
        // Homing return arc back to Chef's open palm
        const toHand = playerHandPos.clone().sub(b.position);
        const distToHand = toHand.length();
        if (distToHand < 1.65 || b.flightTime > 3.2) {
          this.scene.remove(b.group);
          this.disposeObject3D(b.group);
          this.boomerangs.splice(i, 1);
          this.ammo.boomerang = 1;
          this.fireCooldown = 0; // Instant-catch cooldown reset!
          this.boomerangCatchAnim = 1.0;
          this.audio.playBoomerangCatch();
          const rig = this.rigs.get('boomerang');
          if (rig?.parts.bladePivot) {
            rig.parts.bladePivot.visible = true;
          }
          this.updateDiegeticGauge('boomerang');
          continue;
        }
        const returnSpeed = b.recalled ? 36.0 : 28.0;
        const desiredDir = toHand.normalize();
        const perp = new THREE.Vector3(-desiredDir.z, 0, desiredDir.x).multiplyScalar(b.recalled ? 0 : 0.28);
        b.velocity.lerp(desiredDir.add(perp).normalize().multiplyScalar(returnSpeed), Math.min(1, dt * 10));
        b.position.addScaledVector(b.velocity, dt);
      }

      b.group.position.copy(b.position);
      this.callbacks.onBoomerangSweep?.(prevPos, b.position, b.damage, b.passId);
    }
  }

  private updateSiphonCanisters(dt: number, player: PlayerController): void {
    for (let i = this.siphonCanisters.length - 1; i >= 0; i--) {
      const c = this.siphonCanisters[i];
      c.life -= dt;
      c.velocity.y -= 18.0 * dt;
      const step = c.velocity.clone().multiplyScalar(dt);
      const stepDist = step.length();
      const stepDir = stepDist > 0.0001 ? step.clone().divideScalar(stepDist) : new THREE.Vector3(0, -1, 0);

      const worldHit = this.physics.castWorldRay(c.position, stepDir, stepDist + 0.15, player.collider);
      const nextPos = worldHit ? worldHit.point : c.position.clone().add(step);
      const enemyHit = Boolean(this.callbacks.queryEnemyHit?.(nextPos, 0.7));

      c.mesh.rotation.x += dt * 10;
      c.mesh.rotation.z += dt * 7;

      if (worldHit || enemyHit || c.life <= 0) {
        const hitPos = nextPos.clone();
        this.scene.remove(c.mesh);
        this.disposeObject3D(c.mesh);
        this.siphonCanisters.splice(i, 1);
        this.audio.playSiphonDetonate();
        this.spawnBurstSphere(hitPos, 0x6cf7e8, 0.45, 4.2, 0.76, 0.34);
        this.triggerAreaAttack(hitPos, 4.2, c.damage, 'siphon');
        this.callbacks.onComicPopup('WHIPPED!', hitPos.clone().add(new THREE.Vector3(0, 0.8, 0)), '#6cf7e8');
      } else {
        c.position.copy(nextPos);
        c.mesh.position.copy(nextPos);
      }
    }
  }

  private animateCurrentRig(dt: number, player: PlayerController): void {
    if (!this.currentId) return;
    const rig = this.rigs.get(this.currentId)!;
    const vm = rig.group;
    const parts = rig.parts;
    const cfg = WEAPON_ANIM_CONFIG[this.currentId];
    const weight = cfg.weight;

    const horizSpeed = Math.hypot(player.velocity.x, player.velocity.z);
    if (player.isGrounded && horizSpeed > 1) {
      this.bobTimer += dt * horizSpeed * 1.48;
    }

    // Waffle Shield uses shieldGuardBlend to smoothly raise into eye-level block!
    const guardTarget = this.currentId === 'waffle' ? (this.shieldBlocking ? 1.0 : 0.0) : 0.0;
    this.shieldGuardBlend = THREE.MathUtils.lerp(this.shieldGuardBlend, guardTarget, Math.min(1, dt * 16));

    const adsTarget = this.currentId === 'waffle' ? this.shieldGuardBlend : this.isAds ? 1.0 : 0.0;
    this.adsBlend = THREE.MathUtils.lerp(this.adsBlend, adsTarget, Math.min(1, dt * (15 / weight)));

    const swayScale = (1 - this.adsBlend * 0.72) * weight;
    this.swayX = THREE.MathUtils.lerp(
      this.swayX,
      THREE.MathUtils.clamp(-player.lastLookDeltaX * 1.5 * swayScale, -0.09, 0.09),
      Math.min(1, dt * 11)
    );
    this.swayY = THREE.MathUtils.lerp(
      this.swayY,
      THREE.MathUtils.clamp(player.lastLookDeltaY * 1.3 * swayScale, -0.07, 0.07),
      Math.min(1, dt * 11)
    );

    this.fwdScratch.copy(player.getForward());
    const strafeSpeed = player.velocity.x * -this.fwdScratch.z + player.velocity.z * this.fwdScratch.x;
    const targetStrafeTilt = THREE.MathUtils.clamp(
      -strafeSpeed * 0.0065 * (1 - this.adsBlend * 0.65),
      -0.08,
      0.08
    );
    this.strafeTilt = THREE.MathUtils.lerp(this.strafeTilt, targetStrafeTilt, Math.min(1, dt * 10));

    const sprintActive =
      player.isSprinting && !this.isAds && !this.shieldBlocking && !player.isSliding && !this.isReloading ? 1 : 0;
    this.sprintBlend = THREE.MathUtils.lerp(this.sprintBlend, sprintActive, Math.min(1, dt * 10));
    this.slideBlend = THREE.MathUtils.lerp(this.slideBlend, player.isSliding ? 1 : 0, Math.min(1, dt * 12));

    if (player.landingImpulse > 0) {
      this.airDropVel -= player.landingImpulse * 1.35 * weight;
    }
    const airTarget = player.isGrounded ? 0 : THREE.MathUtils.clamp(-player.velocity.y * 0.006, -0.06, 0.05);
    this.airDropVel += (140 * (airTarget - this.airDropPos) - 15 * this.airDropVel) * dt;
    this.airDropPos += this.airDropVel * dt;

    const rStiff = 165 / weight;
    const rDamp = 18;
    this.recoilVelZ += (-rStiff * this.recoilPosZ - rDamp * this.recoilVelZ) * dt;
    this.recoilPosZ += this.recoilVelZ * dt;
    const maxAllowedRecoilZ = THREE.MathUtils.lerp(0.088, cfg.maxAdsRecoilZ, this.adsBlend);
    this.recoilPosZ = THREE.MathUtils.clamp(this.recoilPosZ, -0.045, maxAllowedRecoilZ);

    this.recoilPitchVel += (-rStiff * this.recoilPitch - rDamp * this.recoilPitchVel) * dt;
    this.recoilPitch += this.recoilPitchVel * dt;
    this.recoilPitch = THREE.MathUtils.clamp(this.recoilPitch, -0.62, 0.36);

    this.recoilRollVel += (-rStiff * 1.15 * this.recoilRoll - rDamp * 0.92 * this.recoilRollVel) * dt;
    this.recoilRoll += this.recoilRollVel * dt;
    this.recoilRoll = THREE.MathUtils.clamp(this.recoilRoll, -0.35, 0.35);

    // Subtle mobile ultrawide lift so weapons clear the bottom subtitle bar & tuck neatly beside touch controls
    const wideT = clamp01((this.camera.aspect - 1.86) / 0.35);
    const baseX = THREE.MathUtils.lerp(cfg.hipPos[0], cfg.adsPos[0], this.adsBlend) + (cfg.hipPos[0] > 0 ? 0.012 : -0.012) * wideT;
    const baseY = THREE.MathUtils.lerp(cfg.hipPos[1], cfg.adsPos[1], this.adsBlend) + 0.024 * wideT;
    const baseZ = THREE.MathUtils.lerp(cfg.hipPos[2], cfg.adsPos[2], this.adsBlend) - 0.018 * wideT;
    vm.scale.setScalar(cfg.scale * (1 - 0.04 * wideT));

    const bobAmp = (1 - this.adsBlend * 0.82) * (1 + this.sprintBlend * 0.55);
    const bobX = Math.cos(this.bobTimer * 0.5) * 0.02 * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobTimer)) * 0.022 * bobAmp;

    const nowSec = this.animTimeSec;
    const breathScale = 1 - this.adsBlend * 0.7;
    const breathY = Math.sin(nowSec * 1.9) * 0.0035 * breathScale;
    const breathPitch = Math.cos(nowSec * 1.9) * 0.006 * breathScale;

    const drawEase = applyEase(this.equipProgress, 'outBack');
    const equipDropY = -0.14 * (1 - drawEase);
    const equipPitch = -0.26 * (1 - drawEase) + Math.sin(this.equipProgress * Math.PI) * 0.055;
    const equipRoll = -0.16 * (1 - drawEase);

    const defRight = parts.defaultPoses?.right;
    const defLeft = parts.defaultPoses?.left;
    if (defRight && defLeft) {
      if (!this.poseRightOut) this.poseRightOut = cloneHandPose(defRight);
      else copyHandPose(this.poseRightOut, defRight);
      if (!this.poseLeftOut) this.poseLeftOut = cloneHandPose(defLeft);
      else copyHandPose(this.poseLeftOut, defLeft);
      if (!this.poseTmpA) this.poseTmpA = cloneHandPose(defLeft);

      // Staggered micro-breathing, equip-draw finger catch, reactive recoil grip clench, and living wrist counter-torque
      const drawOpen = (1 - clamp01(this.equipProgress * 1.45)) * 0.30;
      const recoilClench = clamp01(-this.recoilPitch * 2.1 + this.recoilPosZ * 9.0) * 0.20;
      for (let i = 0; i < 4; i++) {
        const waveR = Math.sin(nowSec * 1.9 + i * 0.42) * 0.024 * breathScale;
        const waveL = Math.sin(nowSec * 1.9 + 0.7 + i * 0.42) * 0.024 * breathScale;
        this.poseRightOut.fingers[i].mcpCurl = Math.max(0.08, this.poseRightOut.fingers[i].mcpCurl + waveR - drawOpen * 0.75 + recoilClench);
        this.poseRightOut.fingers[i].pipCurl = Math.max(0.10, this.poseRightOut.fingers[i].pipCurl + waveR * 1.2 - drawOpen * 0.95 + recoilClench * 1.15);
        this.poseLeftOut.fingers[i].mcpCurl = Math.max(0.08, this.poseLeftOut.fingers[i].mcpCurl + waveL - drawOpen * 0.9 + recoilClench * 0.85);
        this.poseLeftOut.fingers[i].pipCurl = Math.max(0.10, this.poseLeftOut.fingers[i].pipCurl + waveL * 1.2 - drawOpen * 1.1 + recoilClench);
      }
      this.poseRightOut.thumb.ipCurl += recoilClench * 0.75;
      this.poseLeftOut.thumb.ipCurl += recoilClench * 0.6;

      // Living wrist inertia / recoil absorption counter-torque (non-reload)
      if (!this.isReloading) {
        const wristFlex = THREE.MathUtils.clamp(
          -this.recoilPitch * 0.32 - this.airDropPos * 2.6 + this.swayY * 1.8 - drawOpen * 0.28,
          -0.22,
          0.22
        );
        const wristTurn = THREE.MathUtils.clamp(-this.swayX * 2.4, -0.18, 0.18);
        this.poseRightOut.wristPitch = (this.poseRightOut.wristPitch ?? 0) + wristFlex;
        this.poseRightOut.wristYaw = (this.poseRightOut.wristYaw ?? 0) + wristTurn;
        this.poseLeftOut.wristPitch = (this.poseLeftOut.wristPitch ?? 0) + wristFlex * 0.85;
        this.poseLeftOut.wristYaw = (this.poseLeftOut.wristYaw ?? 0) + wristTurn * 0.85;

        // AAA sprint trigger discipline: extend right index finger neatly off the trigger while sprinting on ranged weapons
        const isRangedTriggerWeapon =
          this.currentId === 'frosting' ||
          this.currentId === 'torch' ||
          this.currentId === 'shotgun' ||
          this.currentId === 'steam' ||
          this.currentId === 'mixer' ||
          this.currentId === 'cookie' ||
          this.currentId === 'siphon';
        if (isRangedTriggerWeapon && this.sprintBlend > 0.05 && this.muzzleFxTimer <= 0) {
          const td = this.sprintBlend;
          this.poseRightOut.fingers[0].mcpCurl = THREE.MathUtils.lerp(this.poseRightOut.fingers[0].mcpCurl, 0.24, td);
          this.poseRightOut.fingers[0].pipCurl = THREE.MathUtils.lerp(this.poseRightOut.fingers[0].pipCurl, 0.34, td);
          this.poseRightOut.fingers[0].dipCurl = THREE.MathUtils.lerp(this.poseRightOut.fingers[0].dipCurl, 0.18, td);
        }
      }
    }

    let reloadOffX = 0;
    let reloadOffY = 0;
    let reloadOffZ = 0;
    let reloadTiltX = 0;
    let reloadTiltY = 0;
    let reloadTiltZ = 0;

    // Weapon-local muzzle flash / steam jet / plasma arc VFX update
    if (parts.muzzleFx) {
      if (this.currentId === 'steam') {
        const active = this.steamValveAnim > 0.05 && !this.isReloading;
        parts.muzzleFx.visible = active;
        if (active) {
          const s = 0.55 + this.steamValveAnim * 0.95;
          parts.muzzleFx.scale.set(s, s, 0.65 + this.steamValveAnim * 1.15);
          parts.muzzleFx.rotation.z = nowSec * 16;
        }
      } else if (this.currentId === 'mixer') {
        const active = (this.mixerSpinBoost > 0.14 || this.muzzleFxTimer > 0) && !this.isReloading;
        parts.muzzleFx.visible = active;
        if (active) {
          const s = 0.65 + Math.max(this.mixerSpinBoost, this.muzzleFxTimer / Math.max(0.01, this.muzzleFxDuration)) * 0.75;
          parts.muzzleFx.scale.set(s, s, s);
          parts.muzzleFx.rotation.z = nowSec * 28;
        }
      } else {
        const active = this.muzzleFxTimer > 0 && !this.isReloading;
        parts.muzzleFx.visible = active;
        if (active) {
          const k = clamp01(this.muzzleFxTimer / Math.max(0.01, this.muzzleFxDuration));
          const s = 0.78 + applyEase(k, 'outCubic') * 1.15;
          parts.muzzleFx.scale.set(s, s, 0.85 + k * 1.25);
          parts.muzzleFx.rotation.z = nowSec * 22;
        }
      }
    }
    if (parts.steamVentFx && !this.isReloading) {
      if (this.currentId === 'waffle' && this.shieldParryFlash > 0.1) {
        parts.steamVentFx.visible = true;
        const s = 1.15 + this.shieldParryFlash * 0.95;
        parts.steamVentFx.scale.setScalar(s);
      } else {
        parts.steamVentFx.visible = false;
      }
    }

    if (this.isReloading) {
      const prevP = this.prevReloadP;
      const p = THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.1, this.reloadDuration), 0, 1);
      this.prevReloadP = p;
      // Destiny-style reload staging: slide weapon gently inward-lower while keeping heroic scale (zero stretched horizontal sleeves!)
      const reloadStageEnv =
        p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.86 ? 1.0 : 1.0 - applyEase((p - 0.86) / 0.14, 'inOutQuart');
      reloadOffX = cfg.reloadStage[0] * reloadStageEnv;
      reloadOffY = cfg.reloadStage[1] * reloadStageEnv;
      reloadOffZ = cfg.reloadStage[2] * reloadStageEnv;

      if (this.currentId === 'knife') {
        // Bold horizontal cant + left-hand blade wipe (0..44%) -> dramatic high-arc 360° end-over-end toss & flip (44..84%) -> crisp palm catch!
        if (crossedBeat(prevP, p, 0.44)) {
          this.recoilPitchVel += 1.05;
          this.recoilRollVel -= 0.85;
        }
        if (crossedBeat(prevP, p, 0.84)) {
          this.recoilVelZ += 0.42;
          this.recoilPitchVel -= 1.25;
          this.recoilRollVel += 0.95;
        }
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.86 ? 1.0 : 1.0 - applyEase((p - 0.86) / 0.14, 'inOutQuart');
        const wipePhase = p < 0.44 ? 1.0 : 1.0 - applyEase(clamp01((p - 0.44) / 0.14), 'outCubic');
        // Cant blade flat (~50° roll + yaw) so WIDE FLAT DAMASCUS CHEEK faces left hand & sharp cyan edge faces strictly AWAY!
        reloadTiltZ = (0.86 * wipePhase + 0.22 * (1 - wipePhase)) * cantEnv;
        reloadTiltY = -0.44 * wipePhase * cantEnv;
        reloadTiltX = 0.16 * cantEnv;
        reloadOffY += 0.024 * cantEnv;

        if (parts.bladePivot) {
          if (p >= 0.44 && p <= 0.84) {
            const tFlip = applyEase((p - 0.44) / 0.4, 'inOutQuart');
            const arc = Math.sin(tFlip * Math.PI);
            // Full 360° end-over-end pitch + yaw flourish clearly airborne above right hand!
            parts.bladePivot.rotation.set(tFlip * Math.PI * 2, arc * 0.55, arc * 0.28);
            parts.bladePivot.position.set(-arc * 0.025, -0.08 + arc * 0.095, 0.05 - arc * 0.02);
          } else {
            parts.bladePivot.rotation.set(0, 0, 0);
            parts.bladePivot.position.set(0, -0.08, 0.05);
          }
        }

        if (this.poseRightOut && this.poseLeftOut && defRight && defLeft) {
          // Tighten handle return so right fingers stay firmly closed on walnut handle by 72% (zero loose splay at 80%!)
          const relaxEnv =
            p < 0.46 ? 0 : p < 0.54 ? smoothstep((p - 0.46) / 0.08) : p < 0.68 ? 1 : 1 - smoothstep((p - 0.68) / 0.08);
          if (relaxEnv > 0) {
            for (let i = 0; i < 4; i++) {
              this.poseRightOut.fingers[i].mcpCurl *= 1 - 0.45 * relaxEnv;
              this.poseRightOut.fingers[i].pipCurl *= 1 - 0.48 * relaxEnv;
              this.poseRightOut.fingers[i].dipCurl *= 1 - 0.36 * relaxEnv;
            }
            this.poseRightOut.wristPitch = (defRight.wristPitch ?? 0) - 0.16 * relaxEnv;
          }

          if (p < 0.48) {
            this.poseLeftOut.visible = true;
            // Open flat-hand palm swipe cleanly +2cm IN FRONT OF the flat Damascus cheek (z = +0.165 -> ZERO blade slicing into thumb/fingers!)
            evalVec3Track(
              [
                { t: 0.0, v: [-0.22, -0.16, 0.14] },
                { t: 0.14, v: [-0.072, 0.074, 0.168], ease: 'outCubic' },
                { t: 0.34, v: [-0.064, 0.194, 0.164], ease: 'smooth' },
                { t: 0.48, v: [-0.24, -0.18, 0.12], ease: 'inOutQuart' },
              ],
              p,
              this.trackPosScratch
            );
            this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
            this.poseLeftOut.rot = [0.22, 0.06, 1.48];
            setHandGrip(this.poseLeftOut, 0.24, 0.03, 0.18, 0.16);
          } else {
            this.poseLeftOut.visible = false;
          }
        }
      } else if (this.currentId === 'frosting') {
        // Frosting Piping Bag — TRUE Physical Bag-Toss & Flavor-Swap Reload (Pink ↔ Blue):
        // Beat 1 (0..14%): Left hand steadies white coupler & unlocks collar;
        // Beat 2 (14..44%): Right hand yanks off crumpled deflated OLD-color bag & TOSSES it tumbling away down-left while fingers open!
        // Beat 3 (44..74%): Right hand brings up BRAND-NEW plump NEW-color bag & seats it solidly into open coupler!
        // Beat 4 (74..100%): Left hand snaps regulator clip & returns to belly while right hand burp-squeezes a fresh matching swirl rosette!
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.88 ? 1.0 : 1.0 - applyEase((p - 0.88) / 0.12, 'inOutQuart');
        reloadTiltZ = -0.14 * cantEnv;
        reloadTiltX = 0.10 * cantEnv;
        reloadTiltY = -0.18 * cantEnv;
        reloadOffX += -0.020 * cantEnv;
        reloadOffY += 0.024 * cantEnv;
        reloadOffZ += 0.105 * cantEnv; // pull coupler close to chest so left forearm stays muscular & NEVER stretches into a noodle!

        if (crossedBeat(prevP, p, 0.18)) {
          this.recoilRollVel -= 0.85;
          this.recoilPitchVel -= 0.55;
        }
        if (crossedBeat(prevP, p, 0.74)) {
          this.recoilVelZ += 0.58;
          this.recoilPitchVel += 0.98;
          this.recoilRollVel += 0.95;
        }
        if (crossedBeat(prevP, p, 0.82)) {
          this.recoilVelZ += 0.36;
          this.recoilRollVel -= 0.85;
        }

        if (parts.magazine && parts.bolt) {
          const spent = parts.spentMagazine;
          const isTossPhase = p >= 0.10 && p < 0.44;
          const isInsertPhase = p >= 0.44 && p < 0.74;
          const isLockPhase = p >= 0.74;

          if (p < 0.10) {
            // Brief unlock while old bag still attached & deflated
            this.applyFrostingFlavorVisuals(this.frostingFlavor, this.frostingFlavor);
            parts.magazine.visible = true;
            parts.magazine.position.set(0, 0, 0);
            parts.magazine.rotation.set(0, 0, 0);
            if (spent) spent.visible = false;
            const d = THREE.MathUtils.lerp(this.reloadStartRatio, 0.24, p / 0.10);
            rig.gauge.scale.set(1, 1, 1);
            parts.bagBody?.scale.set(0.72 + d * 0.28, 0.58 + d * 0.42, 0.78 + d * 0.22);
            if (parts.rosette) parts.rosette.scale.setScalar(1 - p * 4);
          } else if (isTossPhase) {
            // DETACH & PHYSICALLY TOSS crumpled deflated OLD-flavor bag cleanly UPWARD-FORWARD above open right hand (ZERO wrist/collar clip!)
            this.applyFrostingFlavorVisuals(this.frostingFlavor, this.frostingFlavor);
            parts.magazine.visible = false;
            if (parts.rosette) parts.rosette.scale.setScalar(0.01);
            if (spent) {
              spent.visible = true;
              const u = clamp01((p - 0.10) / 0.34);
              const yank = clamp01(u / 0.24);
              const toss = clamp01((u - 0.16) / 0.84);
              const tx = 0.035 * yank + 0.16 * toss;
              const ty = 0.075 * yank + 0.115 * Math.sin(toss * Math.PI) - 0.12 * toss * toss;
              const tz = -0.045 * yank - 0.075 * toss;
              spent.position.set(tx, ty, tz);
              spent.rotation.set(0.32 * yank + toss * 1.35, -0.35 * yank - toss * 0.95, -0.45 * yank - toss * 1.85);
            }
          } else if (isInsertPhase) {
            // FETCH & SEAT BRAND-NEW STRAWBERRY-PINK BAG mathematically anchored inside right hand (ZERO detached floating bag!)
            this.applyFrostingFlavorVisuals('pink', 'pink');
            if (spent) spent.visible = false;
            parts.magazine.visible = true;
            rig.gauge.scale.set(1, 1, 1);
            const ins = smoothstep(clamp01((p - 0.44) / 0.30));
            const rem = 1 - ins;
            parts.bagBody?.scale.setScalar(THREE.MathUtils.lerp(0.86, 1.0, ins));
            parts.magazine.position.set(rem * 0.048, -rem * 0.016, -rem * 0.022);
            parts.magazine.rotation.set(rem * 0.08, -rem * 0.16, rem * 0.10);
            if (parts.rosette) parts.rosette.scale.setScalar(0.01);
          } else {
            // LOCK REGULATOR COLLAR + PRIMING BURP SQUEEZE (fresh matching swirl blooms on star tip!)
            this.applyFrostingFlavorVisuals(this.nextFrostingFlavor, this.frostingFlavor);
            if (spent) spent.visible = false;
            parts.magazine.visible = true;
            parts.magazine.position.set(0, 0, 0);
            parts.magazine.rotation.set(0, 0, 0);
            rig.gauge.scale.set(1, 1, 1);
            const sq = p >= 0.76 && p <= 0.94 ? pulseBell((p - 0.76) / 0.18, 0.45) : 0;
            parts.bagBody?.scale.set(1 + sq * 0.07, 1 - sq * 0.12, 1 - sq * 0.04);
            if (parts.rosette) {
              const bloom = applyEase(clamp01((p - 0.75) / 0.14), 'outBack');
              parts.rosette.scale.setScalar(Math.max(0.01, bloom));
            }
            if (parts.muzzleFx && p >= 0.78 && p <= 0.88) {
              const puff = pulseBell((p - 0.78) / 0.10, 0.45);
              parts.muzzleFx.visible = puff > 0.08;
              parts.muzzleFx.scale.setScalar(0.32 + puff * 0.45);
            }
          }

          const snap = isLockPhase && p <= 0.88 ? pulseBell((p - 0.74) / 0.14, 0.45) : 0;
          parts.bolt.position.set(-0.045 - snap * 0.018, 0.018, -0.31 + snap * 0.024);

          if (this.poseRightOut && defRight) {
            // Right hand tracks: yank & toss-flick old bag (fingers fan open on release!) -> dip to fetch fresh plump bag -> seat & priming squeeze!
            evalVec3Track(
              [
                { t: 0.0, v: [defRight.pos[0], defRight.pos[1], defRight.pos[2]] },
                { t: 0.16, v: [defRight.pos[0] + 0.044, defRight.pos[1] - 0.022, defRight.pos[2] + 0.046], ease: 'outCubic' }, // yank off coupler
                { t: 0.28, v: [defRight.pos[0] + 0.068, defRight.pos[1] - 0.026, defRight.pos[2] + 0.052], ease: 'outBack' }, // crisp upward toss release cleanly BELOW airborne spent bag!
                { t: 0.42, v: [defRight.pos[0] + 0.046, defRight.pos[1] - 0.020, defRight.pos[2] - 0.008], ease: 'inCubic' }, // dip cleanly in-frame for fresh bag!
                { t: 0.55, v: [defRight.pos[0] + 0.028, defRight.pos[1] - 0.008, defRight.pos[2] - 0.014], ease: 'smooth' }, // right hand firmly framed gripping red tie & ruffled tail on incoming strawberry bag!
                { t: 0.74, v: [defRight.pos[0] + 0.004, defRight.pos[1] + 0.002, defRight.pos[2] + 0.004], ease: 'outBack' }, // seat fresh bag solidly into coupler!
                { t: 0.84, v: [defRight.pos[0] - 0.004, defRight.pos[1] + 0.004, defRight.pos[2] - 0.002], ease: 'smooth' }, // priming squeeze on red tie!
                { t: 1.0, v: [defRight.pos[0], defRight.pos[1], defRight.pos[2]], ease: 'inOutQuart' },
              ],
              p,
              this.trackPosScratch
            );
            this.poseRightOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
            const tossFlick = p >= 0.18 && p <= 0.36 ? pulseBell((p - 0.18) / 0.18, 0.42) : 0;
            const loadTilt = isInsertPhase ? 1 - smoothstep(clamp01((p - 0.44) / 0.30)) : 0;
            this.poseRightOut.rot = [
              defRight.rot[0] + tossFlick * 0.24 + loadTilt * 0.18,
              defRight.rot[1] - tossFlick * 0.28 - loadTilt * 0.22,
              defRight.rot[2] + tossFlick * 0.32 + loadTilt * 0.18,
            ];
            if (tossFlick > 0.15) {
              // Fingers visibly open & splay as right hand flick-releases the spent empty bag!
              const open = tossFlick;
              for (let i = 0; i < 4; i++) {
                this.poseRightOut.fingers[i].mcpCurl = THREE.MathUtils.lerp(1.18, 0.26 + i * 0.06, open);
                this.poseRightOut.fingers[i].pipCurl = THREE.MathUtils.lerp(1.36, 0.24 + i * 0.06, open);
                this.poseRightOut.fingers[i].dipCurl = THREE.MathUtils.lerp(0.88, 0.16, open);
                this.poseRightOut.fingers[i].splay = (i - 1.5) * 0.08 * open;
              }
              this.poseRightOut.thumb.mcpCurl = THREE.MathUtils.lerp(0.48, 0.14, open);
              this.poseRightOut.thumb.ipCurl = THREE.MathUtils.lerp(0.50, 0.12, open);
            } else {
              const squeezeBoost = p >= 0.76 && p <= 0.92 ? pulseBell((p - 0.76) / 0.16, 0.45) * 0.22 : 0;
              setHandGrip(this.poseRightOut, 1.18 + squeezeBoost, 0.0, 0.32, 0.50 + squeezeBoost * 0.4);
            }
          }

          if (this.poseLeftOut && defLeft) {
            // Left hand moves cleanly forward to hold & steady the fluted white polymer coupler during bag swap -> snaps regulator clip -> slides back to cradle plump belly!
            evalVec3Track(
              [
                { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
                { t: 0.12, v: [-0.048, -0.042, -0.172], ease: 'outCubic' }, // steady coupler compactly close to camera (ZERO stretched noodle sleeve!)
                { t: 0.72, v: [-0.048, -0.042, -0.172], ease: 'linear' },
                { t: 0.80, v: [-0.056, -0.036, -0.184], ease: 'outBack' }, // snap regulator collar locked!
                { t: 0.90, v: [-0.056, -0.060, -0.126], ease: 'smooth' }, // glide back onto fresh plump belly
                { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
              ],
              p,
              this.trackPosScratch
            );
            this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
            const holdCoupler = p >= 0.10 && p <= 0.84 ? 1.0 : 0.0;
            this.poseLeftOut.rot = [
              defLeft.rot[0] + snap * 0.08,
              defLeft.rot[1] + holdCoupler * 0.08,
              defLeft.rot[2] - holdCoupler * 0.24 - snap * 0.14,
            ];
            if (holdCoupler > 0.5) {
              setHandGrip(this.poseLeftOut, 1.08, 0.0, 0.30, 0.44);
            }
          }
        }
      } else if (this.currentId === 'torch') {
        // Raised cleanly into viewport so red/cream butane canister + taped violet vial stay 100% visible & left sleeve stays on LEFT!
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.88 ? 1.0 : 1.0 - applyEase((p - 0.88) / 0.12, 'inOutQuart');
        const wheelStageEnv =
          p < 0.64
            ? 0
            : p < 0.72
              ? applyEase((p - 0.64) / 0.08, 'outCubic')
              : p < 0.88
                ? 1.0
                : 1.0 - applyEase((p - 0.88) / 0.12, 'inOutQuart');
        reloadTiltZ = 0.24 * cantEnv;
        reloadTiltX = 0.10 * cantEnv;
        reloadTiltY = -0.22 * wheelStageEnv;
        reloadOffY += 0.032 * cantEnv;

        // Kill pilot teardrop & main flame while butane canister is detached; re-ignite bright blue pilot + brief amber flare when flint wheel flicks at 80%!
        if (parts.pilotFlame) {
          parts.pilotFlame.visible = p >= 0.80;
          if (p >= 0.80) {
            const igP = applyEase(clamp01((p - 0.80) / 0.10), 'outBack');
            parts.pilotFlame.scale.set(igP, igP, igP * 1.12);
          }
        }
        if (parts.flame) {
          if (p < 0.80) {
            parts.flame.visible = false;
          } else if (p <= 0.94) {
            const ig = pulseBell((p - 0.80) / 0.14, 0.35);
            parts.flame.visible = ig > 0.05;
            parts.flame.scale.set(0.75 + ig * 0.6, 0.75 + ig * 0.6, 0.65 + ig * 0.8);
          }
        }

        if (crossedBeat(prevP, p, 0.3)) {
          this.recoilPitchVel -= 0.75;
          this.recoilRollVel -= 0.6;
        }
        if (crossedBeat(prevP, p, 0.66)) {
          this.recoilPitchVel += 1.25;
          this.recoilVelZ += 0.42;
        }
        if (crossedBeat(prevP, p, 0.78)) {
          this.recoilRollVel += 0.9;
        }

        if (parts.magazine && parts.wheel && this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = p < 0.985;
          const spent = parts.spentMagazine;

          // Continuous left-hand track FIRST so canister mathematically locks directly to left palm (ZERO 3cm floating claw air gap!)
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.12, v: [-0.054, -0.128, 0.034], ease: 'outCubic' }, // firmly grasp spent canister!
              { t: 0.28, v: [-0.072, -0.178, 0.044], ease: 'smooth' }, // unscrew & pull downward IN HAND!
              { t: 0.38, v: [-0.118, -0.205, 0.050], ease: 'outBack' }, // flick-toss spent canister!
              { t: 0.46, v: [-0.115, -0.175, 0.044], ease: 'inCubic' }, // grab fresh butane canister!
              { t: 0.56, v: [-0.072, -0.118, 0.036], ease: 'smooth' }, // lift gleaming cream/red YUM YUM'S butane can clearly in lower-center frame!
              { t: 0.70, v: [-0.054, -0.118, 0.034], ease: 'outBack' }, // twist-lock fresh canister home!
              { t: 0.80, v: [-0.062, -0.088, 0.038], ease: 'outCubic' }, // flick spark wheel!
              { t: 0.88, v: [-0.060, -0.096, 0.038], ease: 'linear' },
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];

          // Beat 1 (0..28%): spent can stays LOCKED inside left hand while unscrewing; Beat 2 (28..44%): flick-tosses away!
          // Beat 3 (44..70%): fresh red-striped butane can stays LOCKED inside left hand as it lifts & twist-locks home!
          if (p < 0.28) {
            if (spent) {
              spent.visible = true;
              const u = clamp01(p / 0.28);
              spent.position.set(
                THREE.MathUtils.lerp(0, this.poseLeftOut.pos[0] + 0.054, u),
                THREE.MathUtils.lerp(-0.12, this.poseLeftOut.pos[1] + 0.008, u),
                THREE.MathUtils.lerp(0, this.poseLeftOut.pos[2] - 0.034, u)
              );
              spent.rotation.set(0, u * Math.PI * 1.4, u * 0.14);
            }
            parts.magazine.visible = false;
          } else if (p < 0.44) {
            parts.magazine.visible = false;
            if (spent) {
              spent.visible = true;
              const drop = clamp01((p - 0.28) / 0.16);
              spent.position.set(
                -0.018 - 0.18 * drop,
                -0.170 - 0.22 * drop * drop,
                0.010 + 0.04 * drop
              );
              spent.rotation.set(drop * 1.45, Math.PI * 1.4 + drop * 1.2, 0.14 + drop * 2.1);
            }
          } else {
            if (spent) spent.visible = false;
            parts.magazine.visible = true;
            const loadT = p < 0.70 ? smoothstep(clamp01((p - 0.44) / 0.26)) : 1.0;
            const rem = 1 - loadT;
            parts.magazine.position.set(
              THREE.MathUtils.lerp(this.poseLeftOut.pos[0] + 0.050, 0, loadT),
              THREE.MathUtils.lerp(this.poseLeftOut.pos[1] + 0.012, -0.12, loadT),
              THREE.MathUtils.lerp(this.poseLeftOut.pos[2] - 0.032, 0, loadT)
            );
            // Keep YUM YUM'S BUTANE cream/red label cleanly facing camera throughout reload lift!
            parts.magazine.rotation.set(rem * 0.06, rem * 0.32, rem * 0.14);
          }

          if (p >= 0.68 && p <= 0.88) {
            const wt = (p - 0.68) / 0.2;
            parts.wheel.rotation.x = smoothstep(Math.max(0, (wt - 0.12) / 0.88)) * Math.PI * 4;
            this.torchSpinBoost = 1.0;
          } else {
            parts.wheel.rotation.x = 0;
          }

          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]] },
              { t: 0.28, v: [0.18, 0.28, 1.32], ease: 'smooth' },
              { t: 0.56, v: [0.16, 0.22, 1.42], ease: 'smooth' },
              { t: 0.70, v: [0.16, 0.22, 1.38], ease: 'smooth' },
              { t: 0.80, v: [0.18, 0.20, 1.34], ease: 'outCubic' },
              { t: 0.88, v: [0.18, 0.20, 1.34], ease: 'linear' },
              { t: 1.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackRotScratch
          );
          this.poseLeftOut.rot = [this.trackRotScratch[0], this.trackRotScratch[1], this.trackRotScratch[2]];
          if (this.poseRightOut && defRight) {
            const holdHead = p < 0.12 ? applyEase(p / 0.12, 'outCubic') : p < 0.86 ? 1.0 : 1.0 - applyEase((p - 0.86) / 0.14, 'inOutQuart');
            // Keep right hand & all 4 curled fingers locked squarely onto slim rear pistol grip throughout canister swap!
            this.poseRightOut.pos = [
              defRight.pos[0] + holdHead * 0.004,
              defRight.pos[1] + holdHead * 0.003,
              defRight.pos[2] + holdHead * 0.002,
            ];
            this.poseRightOut.rot = [
              defRight.rot[0] + holdHead * 0.04,
              defRight.rot[1] + holdHead * 0.05,
              defRight.rot[2] - holdHead * 0.03,
            ];
            setHandGrip(this.poseRightOut, 1.36, 0.0, 0.36, 0.50);
            this.poseRightOut.fingers[0].mcpCurl = THREE.MathUtils.lerp(0.78, 0.96, holdHead);
            this.poseRightOut.fingers[0].pipCurl = THREE.MathUtils.lerp(1.04, 1.18, holdHead);
          }

          const releaseToss = p >= 0.30 && p <= 0.42 ? pulseBell((p - 0.30) / 0.12, 0.45) : 0;
          if (releaseToss > 0.15) {
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl = THREE.MathUtils.lerp(1.16, 0.28 + i * 0.06, releaseToss);
              this.poseLeftOut.fingers[i].pipCurl = THREE.MathUtils.lerp(1.32, 0.24 + i * 0.06, releaseToss);
              this.poseLeftOut.fingers[i].splay = (i - 1.5) * 0.07 * releaseToss;
            }
          } else if (p >= 0.72 && p <= 0.9) {
            setPrecisionPinch(this.poseLeftOut, 0.92);
          } else {
            setHandGrip(this.poseLeftOut, 1.18, 0.0, 0.34, 0.52);
          }
        }
      } else if (this.currentId === 'shotgun') {
        // Flour Sifter Scattergun — SINGLE continuous evalVec3Track across p=0..1 (MATHEMATICALLY ZERO 1-frame teleports!)
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.9 ? 1.0 : 1.0 - applyEase((p - 0.9) / 0.1, 'inOutQuart');
        reloadTiltX = 0.22 * cantEnv;
        reloadTiltZ = -0.14 * cantEnv;
        reloadOffY += 0.008 * cantEnv;

        if (crossedBeat(prevP, p, 0.12)) {
          this.recoilPitchVel += 0.95;
          this.recoilRollVel -= 0.65;
        }
        if (crossedBeat(prevP, p, 0.62)) {
          this.recoilPitchVel -= 1.35;
          this.recoilVelZ += 0.5;
          this.recoilRollVel += 0.85;
          this.bareHandFlourTimer = 0.36;
        }
        if (crossedBeat(prevP, p, 0.76) || crossedBeat(prevP, p, 0.86)) {
          this.recoilRollVel -= 0.55;
        }

        // Right-rim sideways-hinged stainless top lid swings cleanly open to the RIGHT (rotation.z = -1.65 -> ZERO twin-barrel clipping at any angle!)
        if (parts.hopperLid) {
          const lidOpen = evalScalarTrack(
            [
              { t: 0.0, v: 0.0 },
              { t: 0.05, v: 0.0, ease: 'linear' },
              { t: 0.16, v: 1.0, ease: 'outBack' },
              { t: 0.48, v: 1.0, ease: 'linear' },
              { t: 0.54, v: 0.72, ease: 'smooth' },
              { t: 0.60, v: 0.34, ease: 'smooth' },
              { t: 0.66, v: 0.0, ease: 'inCubic' },
              { t: 1.0, v: 0.0, ease: 'linear' },
            ],
            p
          );
          parts.hopperLid.rotation.set(0, 0, -lidOpen * 1.65);
        }

        if (parts.magazine && parts.crank && this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = true;

          // Crank & dial drive cleanly during 0.70..0.90
          const crankT = p >= 0.7 && p <= 0.9 ? applyEase((p - 0.7) / 0.2, 'inOutQuart') : p > 0.9 ? 1.0 : 0.0;
          const crankTheta = p >= 0.7 && p <= 0.9 ? crankT * Math.PI * 4 : 0;
          parts.crank.rotation.x = crankTheta;
          if (parts.agitator) parts.agitator.rotation.y = crankTheta;
          if (parts.needle) {
            parts.needle.rotation.x = THREE.MathUtils.lerp(1.35, -1.25, crankT);
          }

          // Compute live red crank knob hand target matching lower-rear crank (-0.070, -0.034, 0.034) w/ snug finger closure directly around knob head!
          const sy = -0.034 + 0.044 * Math.cos(crankTheta);
          const sz = 0.034 + 0.044 * Math.sin(crankTheta);
          const knobX = -0.134;
          const knobY = -0.102 + sy * Math.cos(0.14) - sz * Math.sin(0.14);
          const knobZ = -0.078 + sy * Math.sin(0.14) + sz * Math.cos(0.14);

          // Butter-smooth continuous left-hand curve staying strictly OUTSIDE lid rim across 52%->66% -> crank -> under-barrel forend (ZERO snap/pop!)
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.16, v: [-0.142, 0.072, -0.048], ease: 'outCubic' },
              { t: 0.32, v: [-0.146, 0.068, -0.052], ease: 'smooth' },
              { t: 0.48, v: [-0.144, 0.068, -0.054], ease: 'smooth' },
              { t: 0.54, v: [-0.148, 0.046, -0.064], ease: 'smooth' },
              { t: 0.60, v: [-0.146, 0.012, -0.076], ease: 'smooth' },
              { t: 0.66, v: [-0.136, -0.020, -0.086], ease: 'smooth' },
              { t: 0.70, v: [knobX, knobY, knobZ], ease: 'smooth' },
              { t: 0.90, v: [knobX, knobY, knobZ], ease: 'linear' },
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          if (p >= 0.7 && p <= 0.9) {
            this.poseLeftOut.pos = [knobX, knobY, knobZ];
          } else {
            this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          }

          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]] },
              { t: 0.16, v: [0.22, -0.06, 0.78], ease: 'smooth' },
              { t: 0.32, v: [0.22, -0.06, 0.72], ease: 'smooth' },
              { t: 0.48, v: [0.22, -0.06, 0.78], ease: 'smooth' },
              { t: 0.55, v: [0.18, -0.16, 0.98], ease: 'smooth' },
              { t: 0.62, v: [0.16, -0.20, 1.20], ease: 'smooth' },
              { t: 0.70, v: [0.14, -0.22, 1.42], ease: 'smooth' },
              { t: 0.90, v: [0.14, -0.22, 1.42], ease: 'linear' },
              { t: 1.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackRotScratch
          );
          this.poseLeftOut.rot = [this.trackRotScratch[0], this.trackRotScratch[1], this.trackRotScratch[2]];

          // Flour box cradled squarely inside separated left fingers + BOLD visible white flour cascade streaming into open upright hopper!
          const pourEnv = p >= 0.16 && p <= 0.48 ? Math.sin(((p - 0.16) / 0.32) * Math.PI) : 0;
          parts.magazine.visible = p > 0.06 && p < 0.55;
          if (parts.magazine.visible) {
            parts.magazine.position.set(
              this.poseLeftOut.pos[0] + 0.052,
              this.poseLeftOut.pos[1] + 0.058,
              this.poseLeftOut.pos[2] - 0.088
            );
            parts.magazine.rotation.set(0, -0.22, -pourEnv * 1.12);
          }

          if (parts.flourPour) {
            parts.flourPour.visible = pourEnv > 0.08;
            if (parts.flourPour.visible) {
              parts.flourPour.position.set(
                parts.magazine.position.x + 0.052,
                parts.magazine.position.y - 0.062,
                parts.magazine.position.z - 0.008
              );
              parts.flourPour.rotation.set(0, 0, 0.24);
              const s = 0.95 + pourEnv * 0.36;
              parts.flourPour.scale.set(s, 0.85 + pourEnv * 0.35, s);
            }
          }

          if (parts.flourMound && p >= 0.16 && p <= 0.5) {
            const fill = applyEase(clamp01((p - 0.18) / 0.28), 'smooth');
            const level = THREE.MathUtils.lerp(this.reloadStartRatio, 1.0, fill);
            parts.flourMound.position.y = THREE.MathUtils.lerp(0.004, 0.042, level);
            parts.flourMound.scale.set(1.0, THREE.MathUtils.lerp(0.16, 0.44, level), 1.0);
          }

          // Smooth continuous finger-curl curve across lid slap -> crank grab (ZERO single-frame fist snap between 59%->62%!)
          const smoothCurl = evalScalarTrack(
            [
              { t: 0.0, v: 1.18 },
              { t: 0.14, v: 0.76, ease: 'smooth' },
              { t: 0.50, v: 0.76, ease: 'linear' },
              { t: 0.57, v: 0.44, ease: 'smooth' },
              { t: 0.63, v: 0.78, ease: 'smooth' },
              { t: 0.70, v: 1.18, ease: 'smooth' },
              { t: 1.0, v: 1.18, ease: 'linear' },
            ],
            p
          );
          const smoothSplay = p >= 0.52 && p <= 0.65 ? pulseBell((p - 0.52) / 0.13, 0.45) * 0.055 : p >= 0.14 && p <= 0.50 ? 0.04 : 0.0;
          setHandGrip(this.poseLeftOut, smoothCurl, smoothSplay, 0.30, smoothCurl * 0.42);
        }
      } else if (this.currentId === 'waffle') {
        // Waffle Iron Shield Vent — distinct 3-stage mechanical reload:
        // Stage 1 (0..32%): cant 3/4 & visibly crack clamshell forward 22°; Stage 2 (32..68%): hinge WIDE open FORWARD 45° (+X) showing steam vent w/ ZERO hand clip; Stage 3 (68..100%): SLAM shut w/ cyan charge flash!
        const openCurve = evalScalarTrack(
          [
            { t: 0.0, v: 0.0 },
            { t: 0.25, v: 0.50, ease: 'outCubic' },
            { t: 0.52, v: 1.0, ease: 'outBack' },
            { t: 0.66, v: 0.94, ease: 'smooth' },
            { t: 0.78, v: 0.0, ease: 'inCubic' },
            { t: 1.0, v: 0.0, ease: 'linear' },
          ],
          p
        );
        const slamShock = p >= 0.75 && p <= 0.94 ? pulseBell((p - 0.75) / 0.19, 0.35) : 0;
        const ventPeak = p >= 0.35 && p <= 0.72 ? pulseBell((p - 0.35) / 0.37, 0.5) : 0;
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.88 ? 1.0 : 1.0 - applyEase((p - 0.88) / 0.12, 'inOutQuart');
        // Cant LEFT edge slightly away (-Y yaw) & pull shield gently forward so BOTH hands stay cleanly framed on their cylindrical rear handles (ZERO huge sideways left hand smashing into handle/hub!)
        reloadTiltY = (-0.24 - ventPeak * 0.12 + slamShock * 0.16) * cantEnv;
        reloadTiltX = (-0.04 - ventPeak * 0.08 + slamShock * 0.18) * cantEnv;
        reloadTiltZ = (0.02 - ventPeak * 0.04 + slamShock * 0.08) * cantEnv;
        reloadOffX = (-0.08 - ventPeak * 0.02) * cantEnv;
        reloadOffY = (ventPeak * 0.018 - slamShock * 0.026) * cantEnv;
        reloadOffZ = (-0.048 * cantEnv);

        if (crossedBeat(prevP, p, 0.24)) {
          this.recoilPitchVel -= 0.7;
          this.recoilRollVel += 0.65;
        }
        if (crossedBeat(prevP, p, 0.78)) {
          this.recoilVelZ += 0.75;
          this.recoilPitchVel += 1.45;
          this.recoilRollVel -= 0.95;
        }

        if (parts.clamshellPivot) {
          // Positive +X rotation swings the top-hinged front waffle plate FORWARD (-Z) away from camera!
          parts.clamshellPivot.rotation.x = 0.78 * openCurve;
        }
        if (parts.lowerHandle) {
          parts.lowerHandle.rotation.x = 0.24 * openCurve;
        }
        if (parts.steamVentFx) {
          parts.steamVentFx.visible = openCurve > 0.18;
          if (parts.steamVentFx.visible) {
            const sc = 1.05 + openCurve * 0.95;
            parts.steamVentFx.scale.set(sc, sc * 1.12, sc);
            parts.steamVentFx.rotation.z = nowSec * 4.8;
          }
        }
        if (parts.shellPips) {
          const pop = smoothstep(p);
          parts.shellPips.forEach((pip, i) => {
            const mat = pip.material as THREE.MeshBasicMaterial;
            if (pop > (i + 1) / 5) mat.color.setHex(0x2cf4e6);
          });
        }

        // Keep right hand squarely locked on our right rear cylindrical walnut handle (ZERO sideways hand clip!)
        if (this.poseRightOut && defRight) {
          this.poseRightOut.pos = [defRight.pos[0], defRight.pos[1], defRight.pos[2]];
        }

        // Left hand enters cleanly onto our left rear cylindrical wooden handle & stays strictly ON the wooden grip (ZERO smashing across hub/bracket!)
        if (this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = p < 0.94;
          evalVec3Track(
            [
              { t: 0.0, v: [-0.21, -0.14, 0.11] },
              { t: 0.22, v: [-0.168, -0.010, 0.094], ease: 'outCubic' },
              { t: 0.52, v: [-0.168, -0.010, 0.094], ease: 'linear' },
              { t: 0.78, v: [-0.168, -0.012, 0.094], ease: 'smooth' },
              { t: 1.0, v: [-0.21, -0.14, 0.11], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          this.poseLeftOut.rot = [0.10, 0.14, 1.48];
          setHandGrip(this.poseLeftOut, 1.36, 0.0, 0.34, 0.52);
        }
      } else if (this.currentId === 'steam') {
        // Espresso Steam Wand — Counter-clockwise roll (+0.44) exposes wide-open top-left breech while right-mounted gauge & copper loops stay >7cm away!
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.9 ? 1.0 : 1.0 - applyEase((p - 0.9) / 0.1, 'inOutQuart');
        reloadTiltZ = 0.44 * cantEnv;
        reloadTiltY = -0.16 * cantEnv;
        reloadOffZ += 0.032 * cantEnv;

        if (crossedBeat(prevP, p, 0.16)) {
          this.recoilRollVel -= 0.55;
        }
        if (crossedBeat(prevP, p, 0.42)) {
          this.recoilPitchVel += 0.95;
          this.recoilRollVel += 0.75;
        }
        if (crossedBeat(prevP, p, 0.72)) {
          this.recoilVelZ += 0.65;
          this.recoilPitchVel -= 1.45;
          this.recoilRollVel -= 0.95;
        }

        if (this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = true;
          // Single butter-smooth continuous overhead drop-in arc across 48%->72% (ZERO F+2 62% -> F+3 66% abrupt snap!)
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.14, v: [-0.096, 0.128, 0.018], ease: 'outCubic' },
              { t: 0.26, v: [-0.168, 0.162, 0.036], ease: 'outBack' },
              { t: 0.44, v: [-0.172, 0.068, 0.040], ease: 'inCubic' },
              { t: 0.52, v: [-0.146, 0.156, 0.020], ease: 'smooth' },
              { t: 0.59, v: [-0.124, 0.152, 0.016], ease: 'smooth' },
              { t: 0.66, v: [-0.100, 0.136, 0.014], ease: 'smooth' },
              { t: 0.72, v: [-0.082, 0.114, 0.014], ease: 'smooth' },
              { t: 0.84, v: [-0.094, 0.036, 0.028], ease: 'outCubic' },
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          const valveFlick = p >= 0.76 && p <= 0.88 ? Math.sin(((p - 0.76) / 0.12) * Math.PI) * 0.35 : 0;
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]] },
              { t: 0.14, v: [0.14, -0.22, 1.14], ease: 'outCubic' },
              { t: 0.52, v: [0.18, -0.18, 1.12], ease: 'smooth' },
              { t: 0.72, v: [0.14, -0.22, 1.16], ease: 'smooth' },
              { t: 0.86, v: [0.14, -0.22, 1.14], ease: 'linear' },
              { t: 1.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackRotScratch
          );
          this.poseLeftOut.rot = [this.trackRotScratch[0], this.trackRotScratch[1], this.trackRotScratch[2] - valveFlick];
          const steamToss = p >= 0.22 && p <= 0.38 ? pulseBell((p - 0.22) / 0.16, 0.42) : 0;
          if (steamToss > 0.15) {
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl = THREE.MathUtils.lerp(1.24, 0.24 + i * 0.06, steamToss);
              this.poseLeftOut.fingers[i].pipCurl = THREE.MathUtils.lerp(1.36, 0.20 + i * 0.06, steamToss);
              this.poseLeftOut.fingers[i].splay = (i - 1.5) * 0.08 * steamToss;
            }
          } else if (p > 0.44 && p < 0.76) {
            setPrecisionPinch(this.poseLeftOut, 0.94);
          } else if (p > 0.1 && p < 0.88) {
            setHandGrip(this.poseLeftOut, 1.24, 0.0, 0.36, 0.54);
          }

          // Spent vial stays IN HAND during lift (0.14..0.24) then flicks cleanly up-left; fresh vial glides on ONE continuous smooth slerp 46%->72% displaying bright cyan glass tube!
          if (parts.magazine) {
            const spent = parts.spentMagazine;
            if (p < 0.14) {
              if (spent) {
                spent.visible = true;
                spent.position.set(0.0, 0.084, -0.025);
                spent.rotation.set(0, 0, 0);
              }
              parts.magazine.visible = false;
            } else if (p < 0.24) {
              parts.magazine.visible = false;
              if (spent) {
                spent.visible = true;
                const u = clamp01((p - 0.14) / 0.10);
                spent.position.set(
                  THREE.MathUtils.lerp(0.0, this.poseLeftOut.pos[0] + 0.066, u),
                  THREE.MathUtils.lerp(0.084, this.poseLeftOut.pos[1] - 0.004, u),
                  THREE.MathUtils.lerp(-0.025, this.poseLeftOut.pos[2] - 0.056, u)
                );
                spent.rotation.set(0.18 * u, 0.75 * u, -0.25 * u);
              }
            } else if (p < 0.44) {
              parts.magazine.visible = false;
              if (spent) {
                spent.visible = true;
                const fling = clamp01((p - 0.24) / 0.20);
                spent.position.set(
                  -0.092 - 0.24 * fling,
                  0.144 + 0.055 * Math.sin(fling * Math.PI) - 0.26 * fling * fling,
                  -0.012 + 0.03 * fling
                );
                spent.rotation.set(0.18 + fling * 2.0, 0.75 + fling * 1.4, -0.25 + fling * 2.8);
              }
            } else if (p <= 0.72) {
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              rig.gauge.scale.set(1, 1, 1);
              // Single unified smoothstep slerp 46%->72% with readable glowing cyan broadside angle (ZERO end-on cap / ZERO 62%->66% jump!)
              const insT = smoothstep(clamp01((p - 0.46) / 0.26));
              const rem = 1 - insT;
              const arcLift = Math.sin(insT * Math.PI) * 0.028;
              parts.magazine.position.set(
                THREE.MathUtils.lerp(-0.086, 0.0, insT),
                THREE.MathUtils.lerp(0.152, 0.084, insT) + arcLift,
                -0.025
              );
              parts.magazine.rotation.set(0.24 * rem, 0.46 * rem, -0.18 * rem);
            } else {
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              parts.magazine.position.set(0.0, 0.084, -0.025);
              parts.magazine.rotation.set(0, 0, 0);
              rig.gauge.scale.set(1, 1, 1);
            }
          }
        }

        if (parts.valveKnob) {
          if (p < 0.2) {
            parts.valveKnob.rotation.x = -1.4 * applyEase(p / 0.2, 'outCubic');
          } else if (p >= 0.74 && p <= 0.88) {
            parts.valveKnob.rotation.x = -1.4 * (1 - applyEase((p - 0.74) / 0.14, 'outBack'));
          } else if (p > 0.88) {
            parts.valveKnob.rotation.x = 0;
          }
        }
        if (parts.steamVentFx) {
          const hiss = p >= 0.28 && p <= 0.52 ? pulseBell((p - 0.28) / 0.24, 0.32) : 0;
          parts.steamVentFx.visible = hiss > 0.05;
          if (parts.steamVentFx.visible) {
            const s = 0.55 + hiss * 1.15;
            parts.steamVentFx.scale.setScalar(s);
            parts.steamVentFx.rotation.y = nowSec * 8;
          }
        }
        if (parts.needle) {
          parts.needle.rotation.z = THREE.MathUtils.lerp(1.8, -1.6, applyEase(clamp01((p - 0.65) / 0.25), 'outBack'));
        }
      } else if (this.currentId === 'boomerang') {
        // Pie Server Boomerang True Index-Finger-Through-Ring Spin inside Violet-Cyan Kinetic Halo!
        const spinEnv = pulseBell(p, 0.45);
        reloadTiltZ = 0.22 * spinEnv;
        reloadOffY = 0.012 * spinEnv;
        if (crossedBeat(prevP, p, 0.80)) {
          this.recoilPitchVel -= 1.35;
          this.recoilRollVel += 1.05;
        }
        if (parts.bladePivot && parts.bladePivot.visible) {
          // Orbit bladePivot cleanly around the brass ring center (z = -0.030) so ring stays FIXED right on extended right index finger!
          const theta = applyEase(p, 'outBack') * Math.PI * 2;
          const rOff = 0.030;
          parts.bladePivot.rotation.set(0, theta, spinEnv * 0.18);
          parts.bladePivot.position.set(
            -Math.sin(theta) * rOff,
            -0.016 + spinEnv * 0.010,
            0.020 + (Math.cos(theta) - 1) * rOff
          );
        }
        if (parts.muzzleFx) {
          parts.muzzleFx.visible = p > 0.08 && p < 0.88;
          if (parts.muzzleFx.visible) {
            const sc = 0.72 + spinEnv * 0.44;
            parts.muzzleFx.scale.setScalar(sc);
            parts.muzzleFx.rotation.y = nowSec * 18;
          }
        }
        if (this.poseRightOut && defRight) {
          const open = pulseBell(p, 0.45);
          this.poseRightOut.pos[1] -= open * 0.012;
          this.poseRightOut.pos[2] += open * 0.010;
          // Extend right INDEX finger straight THROUGH the brass ring hole while curling middle/ring/pinky cleanly out of the way into the palm!
          this.poseRightOut.fingers[0].mcpCurl = THREE.MathUtils.lerp(defRight.fingers[0].mcpCurl, 0.14, open);
          this.poseRightOut.fingers[0].pipCurl = THREE.MathUtils.lerp(defRight.fingers[0].pipCurl, 0.18, open);
          this.poseRightOut.fingers[0].dipCurl = THREE.MathUtils.lerp(defRight.fingers[0].dipCurl, 0.10, open);
          for (let i = 1; i < 4; i++) {
            this.poseRightOut.fingers[i].mcpCurl = THREE.MathUtils.lerp(defRight.fingers[i].mcpCurl, 1.48, open);
            this.poseRightOut.fingers[i].pipCurl = THREE.MathUtils.lerp(defRight.fingers[i].pipCurl, 1.62, open);
            this.poseRightOut.fingers[i].dipCurl = THREE.MathUtils.lerp(defRight.fingers[i].dipCurl, 1.05, open);
          }
          this.poseRightOut.wristPitch = (defRight.wristPitch ?? 0) - 0.16 * open;
        }
      } else if (this.currentId === 'mixer') {
        // Retro Electric Hand Mixer — cant clockwise (-0.18 Z, -0.26 Y) so left battery port faces camera & fresh glowing cyan battery shines PROMINENTLY above left pinch across 44%..80% (Siphon-style clarity!)
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.88 ? 1.0 : 1.0 - applyEase((p - 0.88) / 0.12, 'inOutQuart');
        reloadTiltY = -0.26 * cantEnv;
        reloadTiltX = 0.08 * cantEnv;
        reloadTiltZ = -0.18 * cantEnv;
        reloadOffX += 0.028 * cantEnv;
        reloadOffY += 0.036 * cantEnv;

        if (crossedBeat(prevP, p, 0.32)) {
          this.recoilVelZ -= 0.45;
          this.recoilPitchVel -= 0.8;
        }
        if (crossedBeat(prevP, p, 0.78)) {
          this.recoilVelZ += 0.68;
          this.recoilPitchVel += 1.3;
          this.recoilRollVel += 1.0;
          this.mixerSpinBoost = 0.75;
        }

        if (this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = true;
          // Keep left hand slightly LOWER & OUTWARD (-X) so the glowing cyan battery sits clearly VISIBLE above thumb/index tips from 44% -> 76% and remains visible seated at 80%!
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.14, v: [-0.148, -0.008, 0.072], ease: 'outCubic' },
              { t: 0.30, v: [-0.215, 0.032, 0.082], ease: 'inBack' },
              { t: 0.50, v: [-0.210, -0.012, 0.076], ease: 'smooth' }, // hold glowing cyan battery prominently out-left in open air!
              { t: 0.64, v: [-0.168, -0.006, 0.074], ease: 'smooth' }, // slide glowing cyan cell smoothly toward port!
              { t: 0.76, v: [-0.138, -0.006, 0.072], ease: 'outBack' }, // push silver cap flush (leaving cyan battery clearly protruding to -X at 80%!)
              { t: 0.86, v: [-0.142, -0.014, 0.074], ease: 'smooth' },
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          this.poseLeftOut.rot = [0.20, -0.10, 1.24];
          const mixerToss = p >= 0.24 && p <= 0.42 ? pulseBell((p - 0.24) / 0.18, 0.45) : 0;
          if (mixerToss > 0.15) {
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl = THREE.MathUtils.lerp(1.12, 0.26 + i * 0.06, mixerToss);
              this.poseLeftOut.fingers[i].pipCurl = THREE.MathUtils.lerp(1.24, 0.22 + i * 0.06, mixerToss);
              this.poseLeftOut.fingers[i].splay = (i - 1.5) * 0.07 * mixerToss;
            }
          } else if (p > 0.1 && p < 0.86) {
            // Firm cylindrical battery wrap around cyan power cell (thumb + index/middle securely gripping cylinder barrel!)
            setHandGrip(this.poseLeftOut, 1.06, 0.0, 0.34, 0.48);
          }

          if (parts.magazine) {
            const spent = parts.spentMagazine;
            if (p < 0.14) {
              if (spent) {
                spent.visible = true;
                spent.position.set(-0.056, 0.014, -0.012);
                spent.rotation.set(0, 0, Math.PI / 2);
              }
              parts.magazine.visible = false;
            } else if (p < 0.44) {
              parts.magazine.visible = false;
              if (spent) {
                spent.visible = true;
                const u = clamp01((p - 0.14) / 0.30);
                const pull = clamp01(u / 0.38);
                const fling = clamp01((u - 0.32) / 0.68);
                spent.position.set(
                  -0.056 - 0.078 * pull - 0.22 * fling,
                  0.014 + 0.036 * pull + 0.05 * Math.sin(fling * Math.PI) - 0.24 * fling * fling,
                  -0.012 + 0.02 * pull + 0.03 * fling
                );
                spent.rotation.set(fling * 2.2, -fling * 1.4, Math.PI / 2 + fling * 2.8);
              }
            } else if (p <= 0.76) {
              // Fresh glowing cyan battery prominently VISIBLE above/between left thumb & index fingertips sliding laterally (-0.165 -> -0.056) into side port!
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              rig.gauge.scale.set(1, 1, 1);
              const slideIn = smoothstep(clamp01((p - 0.48) / 0.28));
              parts.magazine.position.set(
                THREE.MathUtils.lerp(-0.168, -0.056, slideIn),
                THREE.MathUtils.lerp(0.034, 0.014, slideIn),
                -0.012
              );
              // Tilt battery cylinder ~35° upward while pinched so full glowing cyan tube reads heroically, rotating flush to Math.PI/2 as it docks!
              parts.magazine.rotation.set(0, 0, THREE.MathUtils.lerp(0.55, Math.PI / 2, slideIn));
            } else {
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              parts.magazine.position.set(-0.056, 0.014, -0.012);
              parts.magazine.rotation.set(0, 0, Math.PI / 2);
              rig.gauge.scale.set(1, 1, 1);
            }
          }
        }
      } else if (this.currentId === 'cookie') {
        // Cookie Press / Spritz Gun — heroic 3/4 broad-profile Destiny side-reload:
        // Turns clear dough barrel & chrome die cap cleanly into 3/4 side view as left hand pops cap, loads golden cookie stack & locks!
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.88 ? 1.0 : 1.0 - applyEase((p - 0.88) / 0.12, 'inOutQuart');
        reloadTiltZ = 0.24 * cantEnv;
        reloadTiltY = 0.26 * cantEnv;
        reloadTiltX = 0.10 * cantEnv;
        reloadOffX = -0.028 * cantEnv;
        reloadOffY = 0.024 * cantEnv;
        reloadOffZ += 0.072 * cantEnv; // pull press closer to chest so left forearm stays muscular & NEVER stretches!

        if (crossedBeat(prevP, p, 0.24)) {
          this.recoilRollVel -= 0.7;
        }
        if (crossedBeat(prevP, p, 0.62)) {
          this.recoilVelZ += 0.5;
          this.recoilPitchVel += 0.9;
        }
        if (crossedBeat(prevP, p, 0.84)) {
          this.recoilVelZ += 0.6;
          this.recoilRollVel += 1.05;
        }

        if (parts.bolt) {
          const pullBack = p < 0.35 ? applyEase(p / 0.35, 'outCubic') : p < 0.74 ? 1.0 : 1.0 - applyEase((p - 0.74) / 0.20, 'outBack') * 0.32;
          parts.bolt.position.z = THREE.MathUtils.lerp(0.015, 0.115, pullBack);
        }
        if (this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = true;
          // Left hand VISIBLY unscrews chrome front cap (14..32%), brings golden dough cylinder up from bottom-left (40..55%), pushes it COAXIALLY straight into open tube (55..70%), and threads cap back on (75..90%)!
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.14, v: [-0.044, 0.016, -0.195], ease: 'outCubic' }, // grasp chrome muzzle die cap!
              { t: 0.28, v: [-0.095, -0.035, -0.185], ease: 'smooth' }, // unscrew & pull cap away IN LEFT HAND!
              { t: 0.42, v: [-0.088, -0.055, -0.245], ease: 'inCubic' }, // dip down-left for fresh golden dough stack!
              { t: 0.55, v: [-0.048, 0.020, -0.255], ease: 'outCubic' }, // actively hold & push golden dough cylinder straight into open muzzle!
              { t: 0.70, v: [-0.044, 0.018, -0.185], ease: 'outBack' }, // push dough cylinder fully home!
              { t: 0.84, v: [-0.044, 0.016, -0.195], ease: 'outBack' }, // thread chrome cap back onto muzzle!
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          const twist = p < 0.30 ? (p / 0.30) * 0.44 : p > 0.70 && p < 0.88 ? ((0.88 - p) / 0.18) * 0.44 : 0;
          const loadElbow = p >= 0.34 && p <= 0.72 ? pulseBell((p - 0.34) / 0.38, 0.5) : 0;
          this.poseLeftOut.rot = [0.18 + loadElbow * 0.06, -0.36 - loadElbow * 0.06, 1.38 - twist * 0.55];
          if (p > 0.1 && p < 0.9) {
            if (p >= 0.34 && p <= 0.72) {
              setHandGrip(this.poseLeftOut, 1.18, 0.0, 0.32, 0.48);
            } else {
              setPrecisionPinch(this.poseLeftOut, 0.94);
            }
          }

          // Lock golden dough stack directly to left fingers during coaxial load (42..72%)!
          if (parts.magazine) {
            if (p < 0.40) {
              parts.magazine.visible = false;
              rig.gauge.scale.set(1, 1, 1);
            } else if (p <= 0.72) {
              parts.magazine.visible = true;
              rig.gauge.scale.set(1, 1, 1);
              const ins = smoothstep(clamp01((p - 0.48) / 0.24));
              parts.magazine.position.set(
                THREE.MathUtils.lerp(this.poseLeftOut.pos[0] + 0.046, 0, ins),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[1] + 0.008, 0.025, ins),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[2] - 0.155, -0.28, ins)
              );
              parts.magazine.rotation.set(0, 0, 0);
            } else {
              parts.magazine.visible = true;
              rig.gauge.scale.set(1, 1, 1);
              parts.magazine.position.set(0, 0.025, -0.28);
              parts.magazine.rotation.set(0, 0, 0);
            }
          }

          // Lock chrome die cap strictly inside left fingertips during unscrew (14..32%) & re-thread (72..90%)!
          if (parts.hopperLid) {
            if (p < 0.14 || p >= 0.90) {
              parts.hopperLid.visible = true;
              parts.hopperLid.position.set(0, 0.025, -0.295);
              parts.hopperLid.rotation.z = 0;
            } else if (p < 0.34) {
              parts.hopperLid.visible = true;
              const u = applyEase((p - 0.14) / 0.20, 'outCubic');
              parts.hopperLid.position.set(
                THREE.MathUtils.lerp(0, this.poseLeftOut.pos[0] + 0.044, u),
                THREE.MathUtils.lerp(0.025, this.poseLeftOut.pos[1] + 0.008, u),
                THREE.MathUtils.lerp(-0.295, this.poseLeftOut.pos[2] - 0.102, u)
              );
              parts.hopperLid.rotation.z = u * Math.PI * 1.4;
            } else if (p < 0.72) {
              parts.hopperLid.visible = false;
            } else {
              parts.hopperLid.visible = true;
              const u = applyEase((p - 0.72) / 0.18, 'outBack');
              parts.hopperLid.position.set(
                THREE.MathUtils.lerp(this.poseLeftOut.pos[0] + 0.044, 0, u),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[1] + 0.008, 0.025, u),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[2] - 0.102, -0.295, u)
              );
              parts.hopperLid.rotation.z = (1 - u) * Math.PI * 1.4;
            }
          }
        }
      } else if (this.currentId === 'siphon') {
        // Café Whipped Cream Siphon — LEFT-facing cant (-0.30 yaw) so left arm enters cleanly from bottom-LEFT (kills double-right-arm stacking!)
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.88 ? 1.0 : 1.0 - applyEase((p - 0.88) / 0.12, 'inOutQuart');
        reloadTiltZ = -0.14 * cantEnv;
        reloadTiltY = -0.3 * cantEnv;
        reloadOffY += 0.012 * cantEnv;

        if (crossedBeat(prevP, p, 0.34)) {
          this.recoilRollVel -= 0.8;
          this.recoilPitchVel -= 0.55;
        }
        if (crossedBeat(prevP, p, 0.78)) {
          this.recoilVelZ += 0.55;
          this.recoilRollVel += 1.1;
          this.recoilPitchVel += 0.95;
        }

        if (this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = true;
          // Widen fresh N2O insertion arc by ~2cm outward-left at F+2..F+4 so capsule clears gauge & collar cleanly before slotting in!
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.14, v: [-0.120, 0.042, 0.080], ease: 'outCubic' }, // cleanly pinch outer chrome cap of N2O bulb
              { t: 0.36, v: [-0.198, 0.098, 0.088], ease: 'inBack' },
              { t: 0.56, v: [-0.205, 0.014, 0.086], ease: 'smooth' },
              { t: 0.68, v: [-0.172, 0.048, 0.082], ease: 'smooth' }, // clear outer arc past gauge bezel!
              { t: 0.78, v: [-0.132, 0.046, 0.082], ease: 'outBack' }, // 1cm thumb clearance off silver siphon head on lock-in!
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          const spinTwist = p > 0.14 && p < 0.82 ? Math.sin(p * Math.PI * 6) * 0.24 : 0;
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]] },
              { t: 0.14, v: [0.3, -0.06, 1.18], ease: 'outCubic' },
              { t: 0.84, v: [0.3, -0.06, 1.18], ease: 'linear' },
              { t: 1.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackRotScratch
          );
          this.poseLeftOut.rot = [this.trackRotScratch[0], this.trackRotScratch[1], this.trackRotScratch[2] + spinTwist];
          const siphonToss = p >= 0.22 && p <= 0.42 ? pulseBell((p - 0.22) / 0.20, 0.45) : 0;
          if (siphonToss > 0.15) {
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl = THREE.MathUtils.lerp(1.10, 0.26 + i * 0.06, siphonToss);
              this.poseLeftOut.fingers[i].pipCurl = THREE.MathUtils.lerp(1.22, 0.22 + i * 0.06, siphonToss);
              this.poseLeftOut.fingers[i].splay = (i - 1.5) * 0.07 * siphonToss;
            }
          } else if (p > 0.12 && p < 0.84) {
            setPrecisionPinch(this.poseLeftOut, 0.96);
          }

          if (parts.magazine) {
            const spent = parts.spentMagazine;
            if (p < 0.14) {
              if (spent) {
                spent.visible = true;
                spent.position.set(-0.048, 0.052, -0.01);
                spent.rotation.set(0, 0, 0.72);
              }
              parts.magazine.visible = false;
            } else if (p < 0.44) {
              // Pop dull-steel spent N2O charger briskly UP-AND-LEFT w/ lively spin + gas vent puff (NEVER hovers upright on top of thumb at 25%!)
              parts.magazine.visible = false;
              if (spent) {
                spent.visible = true;
                const u = clamp01((p - 0.14) / 0.30);
                const pop = clamp01(u / 0.28);
                const fling = clamp01((u - 0.18) / 0.82);
                spent.position.set(
                  -0.048 - 0.115 * pop - 0.26 * fling,
                  0.052 + 0.105 * pop + 0.06 * Math.sin(fling * Math.PI) - 0.26 * fling * fling,
                  -0.01 + 0.02 * fling
                );
                spent.rotation.set(0.65 * pop + fling * 2.4, pop * Math.PI * 1.4, 0.72 + 1.1 * pop + fling * 3.2);
              }
            } else if (p <= 0.78) {
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              rig.gauge.scale.set(1, 1, 1);
              const seatT = smoothstep(clamp01((p - 0.68) / 0.10));
              parts.magazine.position.set(
                THREE.MathUtils.lerp(this.poseLeftOut.pos[0] + 0.044, -0.048, seatT),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[1] + 0.022, 0.052, seatT),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[2] - 0.088, -0.01, seatT)
              );
              const spin = ((0.78 - p) / 0.34) * Math.PI * 2;
              const angleT = smoothstep(clamp01((p - 0.60) / 0.14));
              parts.magazine.rotation.set(0, spin, THREE.MathUtils.lerp(0.58, 0.72, angleT));
            } else {
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              parts.magazine.position.set(-0.048, 0.052, -0.01);
              parts.magazine.rotation.set(0, 0, 0.72);
              rig.gauge.scale.set(1, 1, 1);
            }
          }
        }
        if (parts.steamVentFx) {
          const hiss =
            (p >= 0.15 && p <= 0.42 ? pulseBell((p - 0.15) / 0.27, 0.32) : 0) +
            (p >= 0.74 && p <= 0.88 ? pulseBell((p - 0.74) / 0.14, 0.32) * 0.8 : 0);
          parts.steamVentFx.visible = hiss > 0.05;
          if (parts.steamVentFx.visible) {
            parts.steamVentFx.scale.setScalar(0.65 + hiss * 1.25);
            parts.steamVentFx.rotation.z = nowSec * 10;
          }
        }
        if (parts.needle) {
          parts.needle.rotation.z = THREE.MathUtils.lerp(1.7, -1.5, applyEase(clamp01((p - 0.62) / 0.28), 'outBack'));
        }
      } else if (this.currentId === 'rollingpin') {
        // Heavy Wooden Rolling Pin Flourish — bold kinetic two-beat double-tap barrel spin-flick + flour burst!
        const liftBeat = p < 0.40 ? pulseBell(p / 0.40, 0.50) : 0;
        const revBeat = p >= 0.34 && p <= 0.78 ? pulseBell((p - 0.34) / 0.44, 0.45) : 0;
        const snapBeat = p >= 0.68 ? pulseBell((p - 0.68) / 0.32, 0.38) : 0;
        const env = Math.sin(p * Math.PI);
        reloadOffY = 0.068 * liftBeat + 0.032 * revBeat - 0.036 * snapBeat;
        reloadOffZ = 0.025 * env;
        reloadTiltZ = 0.28 * liftBeat - 0.42 * revBeat - 0.10 * snapBeat;
        reloadTiltX = 0.24 * liftBeat + 0.38 * revBeat - 0.20 * snapBeat;
        reloadTiltY = 0.18 * liftBeat - 0.24 * revBeat;
        if (crossedBeat(prevP, p, 0.47)) {
          this.recoilPitchVel -= 1.35;
          this.recoilRollVel += 0.95;
          this.bareHandFlourTimer = 0.46;
        }
        if (parts.spinCore) {
          parts.spinCore.rotation.x += dt * 32;
        }
        if (parts.shellPips) {
          for (const fin of parts.shellPips) {
            const ang = (fin.userData.baseAngle as number) ?? 0;
            const r = 0.058 + 0.018 * env;
            fin.position.set(0, Math.cos(ang) * r, Math.sin(ang) * r);
            fin.rotation.z = 0.38 * env;
          }
        }
        if (this.poseLeftOut && defLeft && this.poseRightOut && defRight) {
          // Kinetic alternating power-roll wrist-crank while hands stay heroically locked on both red handles!
          const crankA = Math.sin(p * Math.PI * 3);
          this.poseLeftOut.wristPitch = (defLeft.wristPitch ?? 0) - 0.20 * env + crankA * 0.16 * env;
          this.poseRightOut.wristPitch = (defRight.wristPitch ?? 0) - 0.20 * env - crankA * 0.16 * env;
        }
      }
    } else {
      // Non-reloading ADS, Firing, Guard, and Mechanical Part Updates
      if (this.currentId === 'frosting') {
        if (parts.spentMagazine) parts.spentMagazine.visible = false;
        if (parts.magazine) {
          parts.magazine.visible = true;
          parts.magazine.position.set(0, 0, 0);
          parts.magazine.rotation.set(0, 0, 0);
        }
        if (parts.rosette) parts.rosette.scale.setScalar(1);
        if (parts.bolt) {
          parts.bolt.position.set(-0.045, 0.018, -0.31 + this.boltKick * 0.028);
        }
        if (parts.bagBody) {
          const frostingMax = Math.max(1, this.getSpec('frosting').magSize);
          const ratio = Math.max(0.04, Math.min(1, this.ammo.frosting / frostingMax));
          const fillCurve = Math.pow(ratio, 1.85);
          const plumpX = 0.48 + fillCurve * 0.52;
          const plumpY = 0.34 + fillCurve * 0.66;
          const lenZ = 0.88 + fillCurve * 0.12;
          const squish = this.boltKick * 0.16;
          parts.bagBody.scale.set(plumpX + squish * 0.5, plumpY - squish, lenZ - squish * 0.18);
          // Track red tie collar position dynamically so right hand stays glued directly onto the red tie ring as bag drains!
          if (this.poseRightOut) {
            this.poseRightOut.pos[2] -= (1 - lenZ) * 0.30;
          }
        }
        if (this.poseRightOut && this.poseLeftOut) {
          if (this.adsBlend > 0.01) {
            this.poseLeftOut.pos[0] += 0.006 * this.adsBlend;
            this.poseLeftOut.pos[2] -= 0.016 * this.adsBlend;
            this.poseRightOut.pos[0] -= 0.004 * this.adsBlend;
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl += 0.07 * this.adsBlend;
              this.poseRightOut.fingers[i].mcpCurl += 0.06 * this.adsBlend;
            }
          }
          if (this.boltKick > 0.001) {
            const sq = this.boltKick;
            this.poseRightOut.pos[0] -= 0.008 * sq;
            this.poseRightOut.pos[1] += 0.003 * sq;
            this.poseLeftOut.pos[0] += 0.009 * sq;
            for (let i = 0; i < 4; i++) {
              this.poseRightOut.fingers[i].mcpCurl += 0.16 * sq;
              this.poseRightOut.fingers[i].pipCurl += 0.16 * sq;
              this.poseLeftOut.fingers[i].mcpCurl += 0.18 * sq;
              this.poseLeftOut.fingers[i].pipCurl += 0.16 * sq;
            }
            this.poseRightOut.thumb.ipCurl += 0.14 * sq;
            this.poseLeftOut.thumb.ipCurl += 0.14 * sq;
          }
        }
      } else if (this.currentId === 'torch') {
        if (parts.spentMagazine) parts.spentMagazine.visible = false;
        if (parts.magazine) {
          parts.magazine.visible = true;
          parts.magazine.position.set(0, -0.12, 0);
          parts.magazine.rotation.set(0, 0, 0);
        }
        if (parts.trigger) parts.trigger.rotation.x = -0.34 * this.torchTriggerAnim;
        if (parts.safetyLatch) {
          parts.safetyLatch.rotation.x = -0.26 * Math.max(this.torchTriggerAnim, this.adsBlend * 0.45);
        }
        if (this.poseRightOut && this.poseLeftOut && defLeft) {
          if (this.adsBlend > 0.04) {
            this.poseLeftOut.visible = true;
            const tCup = smoothstep(THREE.MathUtils.clamp((this.adsBlend - 0.08) / 0.65, 0, 1));
            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(-0.072, -0.062, tCup),
              THREE.MathUtils.lerp(-0.22, -0.088, tCup),
              THREE.MathUtils.lerp(0.042, 0.03, tCup),
            ];
            this.poseLeftOut.rot = [
              THREE.MathUtils.lerp(defLeft.rot[0], 0.12, tCup),
              THREE.MathUtils.lerp(defLeft.rot[1], 0.24, tCup),
              THREE.MathUtils.lerp(defLeft.rot[2], 1.56, tCup),
            ];
          } else {
            this.poseLeftOut.visible = false;
          }
          if (this.torchTriggerAnim > 0.001) {
            const tf = this.torchTriggerAnim;
            this.poseRightOut.fingers[0].mcpCurl += 0.28 * tf;
            this.poseRightOut.fingers[0].pipCurl += 0.36 * tf;
            this.poseRightOut.fingers[0].dipCurl += 0.22 * tf;
            this.poseRightOut.thumb.cmcPitch += 0.10 * tf;
            this.poseRightOut.wristPitch = (this.poseRightOut.wristPitch ?? 0) - 0.06 * tf;
          }
        }
      } else if (this.currentId === 'shotgun') {
        if (parts.crank && this.crankSpin > 0) {
          parts.crank.rotation.x += dt * 16 * this.crankSpin;
          if (parts.agitator) parts.agitator.rotation.y += dt * 16 * this.crankSpin;
        }
        if (parts.trigger) parts.trigger.rotation.x = -0.28 * this.pumpAnim;
        if (this.poseRightOut && this.poseLeftOut && defLeft) {
          // Keep left hand 1:1 IK-LOCKED to the under-barrel red pump forend during Hip, Fire Recoil AND ADS (ZERO detached floating fist during fire recoil!)
          this.poseLeftOut.visible = true;
          if (this.adsBlend > 0.01) {
            const tBrace = smoothstep(THREE.MathUtils.clamp(this.adsBlend, 0, 1));
            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(defLeft.pos[0], -0.046, tBrace),
              THREE.MathUtils.lerp(defLeft.pos[1], -0.052, tBrace),
              THREE.MathUtils.lerp(defLeft.pos[2], -0.205, tBrace),
            ];
            this.poseLeftOut.rot = [
              THREE.MathUtils.lerp(defLeft.rot[0], 0.14, tBrace),
              THREE.MathUtils.lerp(defLeft.rot[1], -0.14, tBrace),
              THREE.MathUtils.lerp(defLeft.rot[2], 1.54, tBrace),
            ];
          }
          if (this.pumpAnim > 0.001) {
            const pf = this.pumpAnim;
            this.poseRightOut.fingers[0].mcpCurl += 0.12 * pf;
            for (let i = 1; i < 4; i++) {
              this.poseRightOut.fingers[i].mcpCurl += 0.22 * pf;
              this.poseRightOut.fingers[i].pipCurl += 0.22 * pf;
              this.poseRightOut.fingers[i].dipCurl += 0.14 * pf;
            }
            this.poseRightOut.thumb.ipCurl += 0.1 * pf;
          }
        }
      } else if (this.currentId === 'waffle') {
        // Waffle Iron Shield: heavy inward bash slam across center crosshair from right carry!
        if (this.shieldBashAnim > 0) {
          const bash = Math.sin(this.shieldBashAnim * Math.PI);
          reloadOffX = -0.14 * bash;
          reloadOffZ = this.shieldBashAnim > 0.72 ? 0.075 : -0.24 * bash;
          reloadTiltY = -0.34 * bash;
          reloadTiltZ = 0.16 * bash;
          if (parts.lowerHandle) parts.lowerHandle.rotation.x = Math.sin(this.shieldBashAnim * Math.PI * 2) * 0.16;
        }
        if (parts.clamshellPivot) {
          parts.clamshellPivot.rotation.x = 0.35 * this.shieldParryFlash;
        }
        if (parts.shellPips) {
          const ext = (this.shieldBlocking ? 0.008 : 0) + this.shieldParryFlash * 0.006;
          for (const pip of parts.shellPips) {
            const bx = (pip.userData.baseX as number) ?? 0;
            const by = (pip.userData.baseY as number) ?? 0;
            const dx = (pip.userData.dirX as number) ?? 0;
            const dy = (pip.userData.dirY as number) ?? 0;
            pip.position.set(bx + dx * ext, by + dy * ext, 0);
          }
        }
        if (parts.deflectorArcs) {
          for (const arc of parts.deflectorArcs) {
            arc.visible = this.shieldBlocking || this.shieldParryFlash > 0.1;
          }
        }
        if (this.poseLeftOut) {
          this.poseLeftOut.visible = this.shieldGuardBlend > 0.25;
        }
      } else if (this.currentId === 'steam') {
        if (parts.spentMagazine) parts.spentMagazine.visible = false;
        if (parts.magazine) {
          parts.magazine.visible = true;
          parts.magazine.position.set(0.0, 0.084, -0.025);
          parts.magazine.rotation.set(0, 0, 0);
        }
        if (parts.valveKnob) {
          parts.valveKnob.rotation.x = -1.5 * this.steamValveAnim;
        }
        if (parts.wandBallJoint) {
          const vib = this.steamValveAnim * 0.025;
          parts.wandBallJoint.rotation.x = Math.sin(nowSec * 52) * vib;
          parts.wandBallJoint.rotation.z = Math.cos(nowSec * 46) * vib;
        }
        if (this.poseRightOut && this.poseLeftOut && this.steamValveAnim > 0.01) {
          const sv = this.steamValveAnim;
          this.poseRightOut.fingers[0].mcpCurl += 0.26 * sv;
          this.poseRightOut.fingers[0].pipCurl += 0.34 * sv;
          this.poseRightOut.fingers[0].dipCurl += 0.22 * sv;
          this.poseRightOut.thumb.cmcPitch += 0.08 * sv;
          // Left support palm subtly tightens against pressurized cryo-steam recoil
          for (let i = 0; i < 4; i++) {
            this.poseLeftOut.fingers[i].mcpCurl += 0.08 * sv;
            this.poseLeftOut.fingers[i].pipCurl += 0.10 * sv;
          }
        }
      } else if (this.currentId === 'boomerang') {
        if (parts.bladePivot) {
          parts.bladePivot.visible = this.boomerangs.length === 0;
        }
        if (parts.bladeFlex) {
          parts.bladeFlex.rotation.x = Math.sin(this.boomerangCatchAnim * Math.PI * 2) * 0.09 * this.boomerangCatchAnim;
        }
        if (this.boomerangThrowAnim > 0) {
          const tw = Math.sin(this.boomerangThrowAnim * Math.PI);
          reloadTiltY = 0.95 * tw;
          reloadTiltZ = -0.35 * tw;
        }
        if (this.poseRightOut && this.boomerangs.length > 0) {
          // Poised open-palm catch stance with natural progressive human finger cascade & cupped opposable thumb!
          const catchMcp = [0.14, 0.24, 0.36, 0.48];
          const catchPip = [0.16, 0.28, 0.40, 0.52];
          const catchDip = [0.10, 0.18, 0.26, 0.34];
          const catchSplay = [-0.14, -0.04, 0.06, 0.18];
          for (let i = 0; i < 4; i++) {
            this.poseRightOut.fingers[i].mcpCurl = catchMcp[i];
            this.poseRightOut.fingers[i].pipCurl = catchPip[i];
            this.poseRightOut.fingers[i].dipCurl = catchDip[i];
            this.poseRightOut.fingers[i].splay = catchSplay[i];
          }
          this.poseRightOut.thumb.cmcPitch = 0.22;
          this.poseRightOut.thumb.cmcOppose = 0.28;
          this.poseRightOut.thumb.mcpCurl = 0.18;
          this.poseRightOut.thumb.ipCurl = 0.16;
        }
      } else if (this.currentId === 'mixer') {
        if (parts.spentMagazine) parts.spentMagazine.visible = false;
        if (parts.magazine) {
          parts.magazine.visible = true;
          parts.magazine.position.set(-0.056, 0.014, -0.012);
          parts.magazine.rotation.set(0, 0, Math.PI / 2);
        }
        if (parts.bolt) {
          parts.bolt.position.z = -0.016 - this.mixerSpinBoost * 0.028;
        }
        if (this.poseRightOut && this.poseLeftOut && this.mixerSpinBoost > 0.05) {
          const mb = clamp01(this.mixerSpinBoost);
          this.poseRightOut.fingers[0].mcpCurl += 0.20 * mb;
          this.poseRightOut.fingers[0].pipCurl += 0.26 * mb;
          this.poseRightOut.thumb.cmcPitch += 0.14 * mb;
          for (let i = 0; i < 4; i++) {
            this.poseLeftOut.fingers[i].mcpCurl += 0.10 * mb;
            this.poseLeftOut.fingers[i].pipCurl += 0.12 * mb;
          }
        }
      } else if (this.currentId === 'cookie') {
        if (parts.hopperLid) {
          parts.hopperLid.visible = true;
          parts.hopperLid.position.set(0, 0.025, -0.295);
          parts.hopperLid.rotation.z = 0;
        }
        if (parts.magazine) {
          parts.magazine.visible = true;
          parts.magazine.position.set(0, 0.025, -0.28);
          parts.magazine.rotation.set(0, 0, 0);
        }
        if (parts.trigger) {
          parts.trigger.rotation.x = -0.28 * this.cookieTriggerAnim;
        }
        if (parts.spinCore) {
          parts.spinCore.rotation.x = -this.cookieTriggerAnim * 0.85;
        }
        if (parts.bolt) {
          const cookieMax = Math.max(1, this.getSpec('cookie').magSize);
          const ratio = Math.min(1, this.ammo.cookie / cookieMax);
          // Compact notched plunger retracts completely below/clear of the crystal Holographic Optic during ADS (ZERO lower-reticle blocker!)
          parts.bolt.position.z =
            THREE.MathUtils.lerp(-0.014, 0.044, ratio) - this.adsBlend * 0.085 - this.cookieTriggerAnim * 0.012;
          parts.bolt.position.y = 0.025 - this.adsBlend * 0.062;
          parts.bolt.scale.setScalar(1 - this.adsBlend * 0.78);
        }
        if (this.poseRightOut && this.cookieTriggerAnim > 0.01) {
          const ct = this.cookieTriggerAnim;
          this.poseRightOut.fingers[0].mcpCurl += 0.26 * ct;
          this.poseRightOut.fingers[0].pipCurl += 0.34 * ct;
          this.poseRightOut.fingers[0].dipCurl += 0.18 * ct;
          this.poseRightOut.wristPitch = (this.poseRightOut.wristPitch ?? 0) - 0.08 * ct;
        }
      } else if (this.currentId === 'siphon') {
        if (parts.spentMagazine) parts.spentMagazine.visible = false;
        if (parts.magazine) {
          parts.magazine.visible = true;
          parts.magazine.position.set(-0.058, -0.018, -0.008);
          parts.magazine.rotation.set(0, 0, 0.14);
        }
        if (parts.trigger) {
          parts.trigger.rotation.x = 0.24 * this.siphonLeverAnim;
        }
        if (this.poseRightOut && this.siphonLeverAnim > 0.01) {
          const sl = this.siphonLeverAnim;
          this.poseRightOut.thumb.cmcPitch += 0.28 * sl;
          this.poseRightOut.thumb.ipCurl += 0.18 * sl;
          this.poseRightOut.wristPitch = (this.poseRightOut.wristPitch ?? 0) - 0.09 * sl;
        }
      } else if (this.currentId === 'rollingpin') {
        if (parts.spinCore) {
          parts.spinCore.rotation.x += dt * (1.2 + this.pinSlamAnim * 24 + this.swingAnim * 18);
        }
        if (parts.shellPips) {
          const flare = Math.max(this.pinSlamAnim, this.isHeavySwing ? this.swingAnim : 0);
          for (const fin of parts.shellPips) {
            const ang = (fin.userData.baseAngle as number) ?? 0;
            const r = 0.058 + 0.014 * flare;
            fin.position.set(0, Math.cos(ang) * r, Math.sin(ang) * r);
            fin.rotation.z = 0.314 * flare; // 18° fin flare!
          }
        }
      }
    }

    // Directional Melee Combo Arc with Bold Anticipation -> Strike Apex (delayed smear!) -> Heroic Follow-Through
    let slashX = 0;
    let slashY = 0;
    let slashRotZ = 0;
    let slashRotY = 0;
    let slashRotX = 0;
    if (this.swingAnim > 0) {
      this.swingAnim = Math.max(0, this.swingAnim - dt * (this.currentId === 'rollingpin' ? 3.2 : 4.2));
      if (this.pendingSlashArc && this.swingAnim <= 0.64) {
        this.spawnSlashArc(player, this.pendingSlashArc.heavy, this.pendingSlashArc.customColor);
        this.pendingSlashArc = null;
      }
      const { windup, strike } = evalMeleeSwingCurve(this.swingAnim);
      if (this.currentId === 'rollingpin' && this.isHeavySwing) {
        // Heavy Reinhardt/Destiny two-handed overhead windup -> powerful downward gravity slam keeping BOTH hands visibly committed!
        slashY = windup * 0.155 - strike * 0.065;
        slashRotX = windup * 0.62 - strike * 0.44;
        slashRotZ = -windup * 0.14 + strike * 0.18;
      } else {
        const heavyBoost = this.currentId === 'knife' && this.isHeavySwing ? 1.85 : 1.0;
        const comboStep = this.swingCombo % 3;
        if (comboStep === 0) {
          // Wide Destiny Spectral-Blades diagonal follow-through sweep keeping glowing blade + forearm framed cleanly!
          slashX = windup * 0.14 * heavyBoost - strike * 0.34 * (this.isHeavySwing ? 1.25 : 1.0);
          slashY = windup * 0.12 * heavyBoost - strike * 0.04;
          slashRotZ = -windup * 0.62 * heavyBoost + strike * 1.26;
          slashRotY = -windup * 0.30 * heavyBoost + strike * 0.76;
          slashRotX = -strike * 0.38;
        } else if (comboStep === 1) {
          slashX = -windup * 0.13 * heavyBoost + strike * 0.14;
          slashY = windup * 0.10 * heavyBoost + strike * 0.02;
          slashRotZ = windup * 0.56 * heavyBoost - strike * 0.88;
          slashRotY = windup * 0.28 * heavyBoost - strike * 0.52;
        } else {
          slashY = windup * 0.15 * heavyBoost - strike * 0.05;
          slashRotX = windup * 0.56 * heavyBoost - strike * 0.60;
        }
      }

      if (this.currentId === 'knife' && this.poseRightOut && this.poseLeftOut && !this.isReloading) {
        const gripT = clamp01(strike + windup * 0.5);
        for (let i = 0; i < 4; i++) {
          this.poseRightOut.fingers[i].mcpCurl += 0.15 * gripT;
          this.poseRightOut.fingers[i].pipCurl += 0.18 * gripT;
        }
        this.poseRightOut.thumb.ipCurl += 0.14 * gripT;
        this.poseRightOut.wristPitch = (this.poseRightOut.wristPitch ?? 0) - 0.18 * strike + 0.12 * windup;
        if (this.isHeavySwing) {
          this.poseLeftOut.visible = false;
        }
      }
      if (this.swingAnim <= 0) {
        this.isHeavySwing = false;
      }
    }

    const handBlend = this.isReloading ? Math.min(1, dt * 36) : Math.min(1, dt * 20);
    if (parts.rightHandRig && this.poseRightOut) {
      applyHandPose(parts.rightHandRig, this.poseRightOut, handBlend);
    }
    if (parts.leftHandRig && this.poseLeftOut) {
      applyHandPose(parts.leftHandRig, this.poseLeftOut, handBlend);
    }

    const slideCantZ = 0.46 * this.slideBlend;
    const slideOffsetX = -0.05 * this.slideBlend;
    const sprintRotY = 0.38 * this.sprintBlend;
    const sprintRotX = -0.22 * this.sprintBlend;
    const sprintRotZ = 0.14 * this.sprintBlend;

    vm.position.x = baseX + bobX + this.swayX + slashX + slideOffsetX + reloadOffX;
    vm.position.y = baseY - bobY + this.swayY + this.airDropPos + breathY + equipDropY + reloadOffY + slashY;
    vm.position.z = baseZ + this.recoilPosZ + reloadOffZ;

    const baseRotX = THREE.MathUtils.lerp(cfg.hipRot[0], cfg.adsRot[0], this.adsBlend);
    const baseRotY = THREE.MathUtils.lerp(cfg.hipRot[1], cfg.adsRot[1], this.adsBlend);
    const baseRotZ = THREE.MathUtils.lerp(cfg.hipRot[2], cfg.adsRot[2], this.adsBlend);
    const swayRoll = -this.swayX * 1.8;

    vm.rotation.x = baseRotX + this.recoilPitch + breathPitch + equipPitch + sprintRotX + reloadTiltX + slashRotX;
    vm.rotation.y = baseRotY + sprintRotY + reloadTiltY + slashRotY - this.swayX * 2.0;
    vm.rotation.z =
      baseRotZ + sprintRotZ + slideCantZ + swayRoll + this.strafeTilt + this.recoilRoll + reloadTiltZ + slashRotZ + equipRoll;

    if (this.currentId === 'knife') {
      ((rig.gauge as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(
        player.superActiveTimer > 0 ? 0xffae2b : 0x2cf4e6
      );
    }
  }

  private fireWeapon(spec: WeaponSpec, player: PlayerController, isHeavyAlt: boolean): void {
    const infinite = player.superActiveTimer > 0;

    if (!spec.isMelee && !infinite) {
      if (spec.id === 'steam' && isHeavyAlt) {
        this.ammo.steam = Math.max(0, this.ammo.steam - 8);
      } else {
        this.ammo[spec.id] = Math.max(0, this.ammo[spec.id] - 1);
      }
      this.updateDiegeticGauge(spec.id);
    }

    const origin = player.getEyePosition();
    const baseFwd = player.getForward();

    if (spec.id === 'knife') {
      this.swingAnim = 1.0;
      this.swingCombo++;
      this.isHeavySwing = isHeavyAlt;
      this.audio.playKnifeSlash(isHeavyAlt);
      this.pendingSlashArc = { heavy: isHeavyAlt };
      if (isHeavyAlt) {
        player.velocity.x += baseFwd.x * 11.2;
        player.velocity.z += baseFwd.z * 11.2;
        player.velocity.y = Math.max(player.velocity.y, 2.2);
      }
    } else if (spec.id === 'frosting') {
      this.audio.playFrostingShot();
      this.boltKick = 1.0;
    } else if (spec.id === 'torch') {
      this.audio.playTorchBurst();
      this.torchSpinBoost = 1.0;
      this.torchTriggerAnim = 1.0;
    } else if (spec.id === 'shotgun') {
      this.audio.playShotgunBlast();
      this.pumpAnim = 1.0;
      this.crankSpin = 1.0;
    } else if (spec.id === 'waffle') {
      this.audio.playWaffleBash();
      this.shieldBashAnim = 1.0;
      this.shieldParryFlash = 0.65; // triggers golden superheated steam shimmer behind cyan shockwave arc!
      this.spawnSlashArc(player, true, 0x3ef5ff);
    } else if (spec.id === 'steam') {
      this.steamValveAnim = 1.0;
      if (isHeavyAlt) {
        this.audio.playSteamPurge();
        const purgePos = origin.clone().addScaledVector(baseFwd, 2.8);
        this.spawnBurstSphere(purgePos, 0x4ef6ff, 0.5, 3.6, 0.65, 0.28);
        this.triggerAreaAttack(purgePos, 3.6, spec.damage * 3.0, 'steam');
        this.callbacks.onComicPopup('STEAM PURGE!', purgePos, '#4ef6ff');
      } else {
        this.audio.playSteamHiss();
      }
    } else if (spec.id === 'boomerang') {
      this.audio.playBoomerangThrow();
      this.boomerangThrowAnim = 1.0;
      this.launchBoomerang(player, origin, baseFwd, spec.damage);
    } else if (spec.id === 'mixer') {
      this.audio.playMixerZap();
      this.mixerSpinBoost = 1.0;
    } else if (spec.id === 'cookie') {
      this.audio.playCookieRailSnap();
      this.cookieTriggerAnim = 1.0;
    } else if (spec.id === 'siphon') {
      this.audio.playSiphonPop();
      this.siphonLeverAnim = 1.0;
      this.launchSiphonCanister(player, origin, baseFwd, spec.damage);
    } else if (spec.id === 'rollingpin') {
      this.swingAnim = 1.0;
      this.swingCombo++;
      this.isHeavySwing = isHeavyAlt;
      if (isHeavyAlt) {
        this.pinSlamAnim = 1.0;
        this.audio.playRollingPinSlam();
        // Trigger bold cross-screen purple kinetic smash arc RIGHT ON strike apex (03 STRIKE APEX), NOT prematurely under 02 HEAVY WINDUP!
        this.pendingSlashArc = { heavy: true, customColor: 0xb870ff };
        const fwdXZ = new THREE.Vector3(baseFwd.x, 0, baseFwd.z);
        if (fwdXZ.lengthSq() > 0.001) fwdXZ.normalize();
        const slamPos = player.position.clone().addScaledVector(fwdXZ, 2.4);
        slamPos.y = player.position.y + 0.08;
        this.triggerAreaAttack(slamPos, 5.5, spec.damage * 1.34, 'rollingpin');
        this.callbacks.onComicPopup('GRAVITY SLAM!', slamPos.clone().add(new THREE.Vector3(0, 1.0, 0)), '#a86bff');
      } else {
        this.audio.playRollingPinSwing(false);
        this.pendingSlashArc = { heavy: false, customColor: 0xa86bff };
      }
    }

    this.recoilVelZ +=
      spec.id === 'shotgun' || spec.id === 'siphon'
        ? 3.85
        : spec.id === 'cookie'
          ? 2.55
          : spec.isMelee || spec.id === 'waffle'
            ? 1.15
            : 1.75;
    this.recoilPitchVel +=
      spec.id === 'shotgun' || spec.id === 'siphon'
        ? 8.4
        : spec.id === 'cookie'
          ? 4.8
          : spec.isMelee || spec.id === 'waffle'
            ? -2.8
            : 3.35;
    this.recoilRollVel +=
      spec.id === 'shotgun' || spec.id === 'siphon'
        ? -2.85
        : spec.id === 'cookie'
          ? -2.2
          : spec.id === 'mixer' || spec.id === 'frosting' || spec.id === 'torch' || spec.id === 'steam'
            ? (Math.random() - 0.5) * 2.1
            : 0;
    this.crosshairBloom = Math.min(1.0, this.crosshairBloom + (spec.id === 'shotgun' ? 0.85 : 0.24));

    player.addRecoil(
      spec.recoilPitch * (this.isAds ? 0.62 : 1.0),
      (Math.random() - 0.5) * spec.recoilYaw,
      spec.id === 'shotgun' || spec.id === 'siphon' ? 0.18 : 0.045,
      spec.id === 'shotgun' ? 3.2 : spec.id === 'cookie' ? 1.4 : spec.id === 'frosting' ? 0.55 : 0.25
    );

    if (!spec.isMelee && spec.id !== 'waffle' && spec.id !== 'boomerang') {
      this.muzzleLight.color.setHex(spec.id === 'frosting' ? this.getFrostingColor() : spec.color);
      this.muzzleLightTimer = 0.085;
      this.muzzleFxDuration = spec.id === 'shotgun' || spec.id === 'siphon' ? 0.16 : 0.11;
      this.muzzleFxTimer = this.muzzleFxDuration;
    }

    // Physical projectile and alt-area weapons handle their own hit detection
    if (
      spec.id !== 'boomerang' &&
      spec.id !== 'siphon' &&
      !(spec.id === 'rollingpin' && isHeavyAlt) &&
      !(spec.id === 'steam' && isHeavyAlt)
    ) {
      const spread = this.isAds ? spec.adsSpread : spec.spread;
      for (let p = 0; p < spec.pellets; p++) {
        const dir = baseFwd.clone();
        if (spread > 0) {
          dir.x += (Math.random() - 0.5) * spread * 2;
          dir.y += (Math.random() - 0.5) * spread * 2;
          dir.z += (Math.random() - 0.5) * spread * 2;
          dir.normalize();
        }
        this.callbacks.onWeaponFire(spec, origin, dir, isHeavyAlt);
      }
    }

    if (!spec.isMelee && spec.id !== 'boomerang' && this.ammo[spec.id] <= 0 && !infinite) {
      this.startReload();
    }
  }

  private launchBoomerang(player: PlayerController, origin: THREE.Vector3, dir: THREE.Vector3, damage: number): void {
    const meshRig = createPieServerWorldMesh();
    const startPos = origin.clone().addScaledVector(dir, 0.7);
    meshRig.group.position.copy(startPos);
    this.scene.add(meshRig.group);

    const rightAxis = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw)).normalize();
    const rig = this.rigs.get('boomerang');
    if (rig?.parts.bladePivot) {
      rig.parts.bladePivot.visible = false;
    }

    this.boomerangs.push({
      group: meshRig.group,
      spinPivot: meshRig.spinPivot,
      gyroRing: meshRig.gyroRing,
      position: startPos,
      velocity: dir.clone().normalize().multiplyScalar(26.0),
      rightAxis,
      returning: false,
      recalled: false,
      passId: this.nextBoomerangPassId++,
      outDist: 0,
      flightTime: 0,
      damage,
    });
  }

  private launchSiphonCanister(
    player: PlayerController,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    damage: number
  ): void {
    // Sleek swirling cryo-whipped-cream orb launched cleanly forward from nozzle (NEVER a giant mason jar blocking camera!)
    const group = new THREE.Group();
    const foamMat = createStylizedMaterial({
      color: 0xe6feff,
      emissive: 0x2cf4e6,
      emissiveIntensity: 0.55,
      rimColor: 0x8ef7ff,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), foamMat);
    orb.userData.skipNormalOutline = true;
    const swirlHalo = createPainterlyPuffCloud([
      [0, 0, 0, 0.24, 0x9ef8ff],
      [0.04, 0.03, 0, 0.16, 0xf2feff],
      [-0.04, -0.02, 0, 0.16, 0x56f5ff],
    ]);
    group.add(orb, swirlHalo);

    // Prevent canister from spawning past a thin barrier when standing < 1.25m from a wall/gate
    const spawnCheck = this.physics.castWorldRay(origin, dir, 1.25, player.collider);
    const spawnDist = spawnCheck ? Math.max(0.18, spawnCheck.distance - 0.16) : 1.25;
    const startPos = origin.clone().addScaledVector(dir, spawnDist).add(new THREE.Vector3(0, -0.06, 0));
    group.position.copy(startPos);
    assignRenderLayers(group);
    this.scene.add(group);

    const vel = dir.clone().multiplyScalar(28.0);
    vel.y += 2.6;

    this.siphonCanisters.push({
      mesh: group,
      position: startPos,
      velocity: vel,
      life: 3.0,
      damage,
    });
  }

  private spawnSlashArc(player: PlayerController, heavy: boolean, customColor?: number): void {
    // Bold Spider-Verse dual-layered electric CYAN plasma crescent blade-smear ribbon matching Chef Knife's cyan edge!
    const group = new THREE.Group();
    const planeGeo = getSharedPlaneGeo();
    const mat = new THREE.MeshBasicMaterial({
      map: getSlashArcTex(),
      color: customColor ?? (heavy ? 0x3ef5ff : 0x4ef6ff),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const arc = new THREE.Mesh(planeGeo, mat);
    arc.scale.set(heavy ? 1.92 : 1.45, heavy ? 0.88 : 0.64, 1);
    arc.userData.skipNormalOutline = true;
    arc.layers.set(LAYER_SKIP_NORMAL);
    const innerMat = new THREE.MeshBasicMaterial({
      map: getSlashArcTex(),
      color: customColor ? 0xe0c4ff : 0xe8feff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerArc = new THREE.Mesh(planeGeo, innerMat);
    innerArc.scale.set(heavy ? 1.52 : 1.18, heavy ? 0.42 : 0.32, 1);
    innerArc.position.z = 0.02;
    innerArc.userData.skipNormalOutline = true;
    innerArc.layers.set(LAYER_SKIP_NORMAL);
    group.add(arc, innerArc);

    const pos = player.getEyePosition().addScaledVector(player.getForward(), 1.24);
    group.position.copy(pos);
    group.quaternion.copy(this.camera.quaternion);
    group.rotateZ((this.swingCombo % 2 === 0 ? 1 : -1) * 0.42);
    this.scene.add(group);

    this.burstFx.push({
      mesh: group,
      life: 0.18,
      maxLife: 0.18,
      startScale: 0.85,
      endScale: heavy ? 1.62 : 1.38,
      startOpacity: 0.94,
    });
  }

  private spawnBurstSphere(
    pos: THREE.Vector3,
    color: number,
    radius: number,
    endScale: number,
    opacity: number,
    duration: number
  ): void {
    // Ground-hugging glowing radial shockwave ring + soft rising painterly dust/energy mist (ZERO giant faceted domes!)
    const group = new THREE.Group();
    group.position.copy(pos);

    const ringMat = new THREE.MeshBasicMaterial({
      map: getShockRingTex(),
      color,
      transparent: true,
      opacity: Math.min(opacity, 0.78),
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(getSharedPlaneGeo(), ringMat);
    ring.scale.set(radius * 2.2, radius * 2.2, 1);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.userData.skipNormalOutline = true;
    ring.layers.set(LAYER_SKIP_NORMAL);

    const mist = createPainterlyPuffCloud([
      [0, 0.18, 0, radius * 0.9, color],
      [-radius * 0.5, 0.24, radius * 0.3, radius * 0.65, 0xf8f3eb],
      [radius * 0.5, 0.22, -radius * 0.25, radius * 0.65, 0xf8f3eb],
    ]);
    assignRenderLayers(mist);
    group.add(ring, mist);
    this.scene.add(group);

    this.burstFx.push({
      mesh: group,
      life: duration,
      maxLife: duration,
      startScale: 0.45,
      endScale: Math.min(endScale, 3.4),
      startOpacity: Math.min(opacity, 0.72),
    });
  }
}
