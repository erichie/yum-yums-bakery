import * as THREE from 'three';
import { createStylizedMaterial } from '../engine/SpiderVerseShader';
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
    scale: 1.14,
    maxSleeveZ: 0.289,
    hipPos: [0.174, -0.132, -0.312],
    adsPos: [0.02, -0.158, -0.345],
    hipRot: [-0.36, 0.24, 0.26],
    adsRot: [-0.14, 0.06, 0.08],
    reloadStage: [-0.04, -0.01, -0.05],
    maxAdsRecoilZ: 0.045,
  },
  frosting: {
    weight: 1.0,
    scale: 1.14,
    maxSleeveZ: 0.292,
    hipPos: [0.185, -0.162, -0.335],
    adsPos: [0.024, -0.168, -0.345],
    hipRot: [0.02, 0.18, 0.03],
    adsRot: [0.09, 0.04, 0.02],
    reloadStage: [-0.06, -0.02, -0.035],
    maxAdsRecoilZ: 0.045,
  },
  torch: {
    weight: 1.15,
    scale: 1.14,
    maxSleeveZ: 0.253,
    hipPos: [0.185, -0.098, -0.355],
    adsPos: [0.0, -0.112, -0.365],
    hipRot: [0.02, 0.08, 0.01],
    adsRot: [0.01, 0.01, 0],
    reloadStage: [-0.04, 0.035, -0.045],
    maxAdsRecoilZ: 0.05,
  },
  shotgun: {
    weight: 1.45,
    scale: 1.16,
    maxSleeveZ: 0.267,
    hipPos: [0.24, -0.19, -0.325],
    adsPos: [0.035, -0.155, -0.355],
    hipRot: [0.02, 0.18, 0.02],
    adsRot: [0, 0.02, 0],
    reloadStage: [-0.05, -0.055, -0.045],
    maxAdsRecoilZ: 0.045,
  },
  waffle: {
    weight: 1.35,
    scale: 0.98,
    maxSleeveZ: 0.26,
    // Right-side Destiny carry matching all other weapons (swings cleanly to center 2-hand guard on ADS!)
    hipPos: [0.245, -0.185, -0.355],
    adsPos: [0.015, -0.215, -0.34],
    hipRot: [0.04, 0.48, -0.05],
    adsRot: [0.05, 0.10, -0.02],
    reloadStage: [-0.14, -0.05, -0.03],
    maxAdsRecoilZ: 0.045,
  },
  steam: {
    weight: 1.05,
    scale: 1.14,
    maxSleeveZ: 0.26,
    hipPos: [0.182, -0.148, -0.315],
    adsPos: [0.052, -0.188, -0.325],
    hipRot: [0.04, 0.14, 0.02],
    adsRot: [0, 0.03, 0],
    reloadStage: [-0.08, -0.015, -0.045],
    maxAdsRecoilZ: 0.045,
  },
  boomerang: {
    weight: 0.78,
    scale: 1.32,
    maxSleeveZ: 0.26,
    hipPos: [0.198, -0.135, -0.305],
    adsPos: [0.082, -0.135, -0.325],
    hipRot: [0.14, 0.28, -0.40],
    adsRot: [0.02, 0.14, -1.02],
    reloadStage: [-0.03, -0.01, -0.03],
    maxAdsRecoilZ: 0.045,
  },
  mixer: {
    weight: 0.95,
    scale: 1.12,
    maxSleeveZ: 0.26,
    hipPos: [0.185, -0.168, -0.345],
    adsPos: [0.0, -0.168, -0.365],
    hipRot: [0.03, 0.24, 0.02],
    adsRot: [0.02, 0.02, 0.0],
    reloadStage: [-0.11, -0.02, -0.05],
    maxAdsRecoilZ: 0.045,
  },
  cookie: {
    weight: 1.12,
    scale: 1.14,
    maxSleeveZ: 0.26,
    hipPos: [0.165, -0.152, -0.345],
    adsPos: [0.0, -0.158, -0.388],
    hipRot: [0.04, 0.22, 0.02],
    adsRot: [0, 0.01, 0],
    reloadStage: [-0.06, -0.02, -0.085],
    maxAdsRecoilZ: 0.048,
  },
  siphon: {
    weight: 1.18,
    scale: 1.14,
    maxSleeveZ: 0.26,
    hipPos: [0.205, -0.145, -0.335],
    adsPos: [0.018, -0.154, -0.352],
    hipRot: [0.0, 0.04, 0.02],
    adsRot: [0.03, 0.04, -0.06],
    reloadStage: [-0.08, -0.025, -0.035],
    maxAdsRecoilZ: 0.05,
  },
  rollingpin: {
    weight: 1.42,
    scale: 1.12,
    maxSleeveZ: 0.26,
    hipPos: [0.095, -0.158, -0.345],
    adsPos: [0.0, -0.165, -0.33],
    hipRot: [-0.14, 0.20, 0.24],
    adsRot: [0, 0, 0],
    reloadStage: [-0.05, -0.01, -0.04],
    maxAdsRecoilZ: 0.045,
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

    // 4 Original Refined Earth Bakery Weapons
    this.mountRig('knife', WeaponModels.createChefKnifeSword(), new THREE.Vector3(0.28, -0.22, -0.52));
    this.mountRig('frosting', WeaponModels.createFrostingCannon(), new THREE.Vector3(0.26, -0.21, -0.52));
    this.mountRig('torch', WeaponModels.createCremeBruleeTorch(), new THREE.Vector3(0.27, -0.21, -0.52));
    this.mountRig('shotgun', WeaponModels.createFlourShotgun(), new THREE.Vector3(0.27, -0.2, -0.5));

    // 7 Newly Concepted Retrofitted Bakery Weapons
    this.mountRig('waffle', WeaponModelsExtended.createWaffleIronShield(), new THREE.Vector3(-0.22, -0.15, -0.44));
    this.mountRig('steam', WeaponModelsExtended.createEspressoSteamWand(), new THREE.Vector3(0.24, -0.19, -0.48));
    this.mountRig('boomerang', WeaponModelsExtended.createPieServerBoomerang(), new THREE.Vector3(0.26, -0.18, -0.48));
    this.mountRig('mixer', WeaponModelsExtended.createRetroHandMixer(), new THREE.Vector3(0.24, -0.2, -0.48));
    this.mountRig('cookie', WeaponModelsExtended.createCookiePressRailgun(), new THREE.Vector3(0.24, -0.19, -0.48));
    this.mountRig('siphon', WeaponModelsExtended.createWhippedCreamSiphon(), new THREE.Vector3(0.25, -0.18, -0.46));
    this.mountRig('rollingpin', WeaponModelsExtended.createHeavyRollingPin(), new THREE.Vector3(0.06, -0.21, -0.48));

    // Unarmed Flour-Dusted Baking Hands (Act 1 Bakery & Holding Cell before picking up first weapon!)
    this.bareHandsRig = WeaponModels.createBareChefHandsRig();
    this.bareHandsGroup = this.bareHandsRig.root;
    this.bareHandsGroup.visible = true;
    this.root.add(this.bareHandsGroup);

    // Delicate airy baker's flour dust puffs drifting gently ABOVE palms (zero opaque clipping pill!)
    this.bareFlourPuff = createPainterlyPuffCloud([
      [0.0, 0.028, -0.02, 0.09, 0xfcf7eb],
      [-0.048, 0.042, -0.025, 0.075, 0xf7efe0],
      [0.052, 0.036, -0.028, 0.078, 0xfcf7eb],
      [-0.018, 0.068, -0.018, 0.068, 0xfffaf0],
      [0.028, 0.062, -0.02, 0.064, 0xf3ead8],
      [-0.068, 0.018, -0.03, 0.058, 0xfaf3e5],
      [0.07, 0.016, -0.03, 0.058, 0xfaf3e5],
    ]);
    this.bareFlourPuff.position.set(0.0, -0.055, -0.32);
    this.bareFlourPuff.visible = false;
    this.root.add(this.bareFlourPuff);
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
    const spec = WEAPON_SPECS[this.currentId];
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
    this.shieldBlocking = false;
    this.shieldParryTimer = 0;
    this.wasWaffleGuardHeld = false;
    this.hideAllModels();
  }

  public unlockWeapon(id: WeaponId, equipNow = true): void {
    this.unlocked.add(id);
    this.ammo[id] = WEAPON_SPECS[id].magSize;
    if (equipNow || !this.currentId) {
      this.equip(id);
    }
  }

  public equip(id: WeaponId): void {
    if (!this.unlocked.has(id)) return;
    this.currentId = id;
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
    const rig = this.rigs.get(id);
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
    return this.currentId ? WEAPON_SPECS[this.currentId] : null;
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
        p.hopperLid.position.set(0, 0.114, 0.098);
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
      p.magazine?.position.set(-0.052, 0.008, 0.042);
      p.magazine?.rotation.set(-0.36, -0.35, 0.58);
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

  private updateDiegeticGauge(id: WeaponId): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    const spec = WEAPON_SPECS[id];
    const ratio = spec.magSize > 0 ? Math.max(0.04, this.ammo[id] / spec.magSize) : 1.0;

    if (id === 'knife') {
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(0x2cf4e6);
    } else if (id === 'frosting') {
      rig.gauge.scale.set(ratio * 0.45 + 0.55, ratio * 0.45 + 0.55, Math.max(0.15, ratio));
      if (rig.parts.bagBody) {
        const plump = 0.74 + ratio * 0.26;
        rig.parts.bagBody.scale.set(plump, plump, 1.0);
      }
    } else if (id === 'torch') {
      rig.gauge.scale.set(1, 1, ratio);
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.25 ? 0xff2e55 : 0xffae2b);
    } else if (id === 'shotgun') {
      rig.gauge.scale.set(ratio, 1, 1);
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.34 ? 0xff2e55 : 0xfff3d6);
      if (rig.parts.flourMound) {
        rig.parts.flourMound.position.y = THREE.MathUtils.lerp(0.005, 0.065, ratio);
        rig.parts.flourMound.scale.set(1.0, THREE.MathUtils.lerp(0.16, 0.44, ratio), 1.0);
      }
      if (rig.parts.needle) {
        rig.parts.needle.rotation.x = THREE.MathUtils.lerp(1.45, -1.25, ratio);
      }
    } else if (id === 'waffle') {
      const charges = this.ammo.waffle;
      rig.gauge.scale.set(Math.max(0.08, charges / 4), 1, 1);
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

    const spec = WEAPON_SPECS[this.currentId];
    if (!spec.isMelee && this.ammo[this.currentId] >= spec.magSize) return;
    this.isReloading = true;
    this.reloadTimer = spec.reloadTime;
    this.reloadDuration = spec.reloadTime;
    this.prevReloadP = 0;
    this.reloadStartRatio = spec.magSize > 0 ? Math.max(0.04, this.ammo[this.currentId] / spec.magSize) : 1.0;
    if (spec.id === 'frosting') {
      this.nextFrostingFlavor = this.frostingFlavor === 'pink' ? 'blue' : 'pink';
      this.applyFrostingFlavorVisuals(this.frostingFlavor, this.frostingFlavor);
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
    const geom = new THREE.CylinderGeometry(r * 0.45, r, segLen, 8, 1, true);
    geom.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.userData.skipNormalOutline = true;
    mesh.position.copy(segStart).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.085, maxLife: 0.085 });
  }

  public spawnImpactDecal(pos: THREE.Vector3, normal: THREE.Vector3, color: number, size = 0.34): void {
    const geom = new THREE.CircleGeometry(size, 10);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const decal = new THREE.Mesh(geom, mat);
    decal.position.copy(pos).addScaledVector(normal, 0.015);
    decal.lookAt(pos.clone().add(normal));
    decal.rotation.z = Math.random() * Math.PI * 2;
    this.scene.add(decal);
    this.decals.push(decal);
    if (this.decals.length > 75) {
      const oldest = this.decals.shift()!;
      this.scene.remove(oldest);
      oldest.geometry.dispose();
      (oldest.material as THREE.Material).dispose();
    }
  }

  private disposeObject3D(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          for (const mat of mesh.material) mat.dispose();
        } else if (mesh.material) {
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
      t.mesh.geometry.dispose();
      (t.mesh.material as THREE.Material).dispose();
    }
    this.tracers = [];
    for (const d of this.decals) {
      this.scene.remove(d);
      d.geometry.dispose();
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

    // 11-Weapon Hotkey Switching + Mouse Wheel Cycle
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
        t.mesh.geometry.dispose();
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
      this.muzzleLight.intensity = Math.max(0, (this.muzzleLightTimer / 0.07) * 2.25);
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
        const spec = WEAPON_SPECS[this.currentId];
        if (this.currentId === 'frosting') {
          this.frostingFlavor = this.nextFrostingFlavor;
        }
        if (!spec.isMelee) {
          this.ammo[this.currentId] = spec.magSize;
        }
        const rig = this.rigs.get(this.currentId);
        if (rig) this.resetRigParts(this.currentId, rig);
        this.updateDiegeticGauge(this.currentId);
      }
    }

    // Continuous idle mechanical flourishes
    const torchRig = this.rigs.get('torch');
    if (torchRig?.parts.flame) {
      torchRig.parts.flame.visible = !(this.isReloading && this.currentId === 'torch');
      const pulse = 0.88 + Math.sin(this.animTimeSec * 44) * 0.18 + Math.cos(this.animTimeSec * 71) * 0.08;
      const jetLen = pulse * (0.95 + this.torchSpinBoost * 2.35);
      const jetWid = pulse * (0.92 + this.torchSpinBoost * 0.62);
      torchRig.parts.flame.scale.set(jetWid, jetWid, jetLen);
      torchRig.parts.flame.rotation.z = this.animTimeSec * 9.5;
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

    // Update reusable flour-dust puff VFX (airy translucent baker's dust rising cleanly above palms!)
    if (this.bareHandFlourTimer > 0) {
      this.bareHandFlourTimer = Math.max(0, this.bareHandFlourTimer - dt);
      const t = clamp01(1 - this.bareHandFlourTimer / 0.52);
      this.bareFlourPuff.visible = this.bareHandFlourTimer > 0;
      const sc = 0.65 + applyEase(t, 'outCubic') * 1.10;
      this.bareFlourPuff.scale.set(sc, sc * 0.92, sc);
      this.bareFlourPuff.position.y = -0.055 + t * 0.052;
      const op = clamp01((1 - t) * 0.54);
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

    // Base asymmetric idle breathing + balanced athletic opposite-phase sprint arm-pump on BOTH fists!
    let lx = rig.leftBasePos.x + Math.sin(t * 1.5) * 0.003 + this.swayX * 0.7 - this.sprintBlend * 0.016;
    let ly =
      rig.leftBasePos.y +
      Math.sin(t * 2.1) * 0.0045 +
      this.swayY * 0.7 +
      this.airDropPos +
      pumpWave * (0.01 * walkAmt + 0.088 * this.sprintBlend) +
      0.046 * this.sprintBlend -
      this.slideBlend * 0.035;
    let lz =
      rig.leftBasePos.z +
      pumpCos * (0.01 * walkAmt + 0.054 * this.sprintBlend) +
      this.slideBlend * 0.02;

    let rx = rig.rightBasePos.x + Math.cos(t * 1.4) * 0.003 + this.swayX * 0.7 + this.sprintBlend * 0.016;
    let ry =
      rig.rightBasePos.y +
      Math.sin(t * 2.1 + 0.65) * 0.0045 +
      this.swayY * 0.7 +
      this.airDropPos -
      pumpWave * (0.01 * walkAmt + 0.082 * this.sprintBlend) +
      0.018 * this.sprintBlend +
      this.slideBlend * 0.022;
    let rz =
      rig.rightBasePos.z -
      pumpCos * (0.01 * walkAmt + 0.054 * this.sprintBlend) -
      this.slideBlend * 0.025;

    let lrx = rig.leftBaseRot.x + Math.cos(t * 2.1) * 0.02 + (0.18 + pumpWave * 0.22) * this.sprintBlend;
    let lry = rig.leftBaseRot.y - (0.10 + pumpCos * 0.14) * this.sprintBlend;
    let lrz = rig.leftBaseRot.z + this.strafeTilt + this.slideBlend * 0.28 + (0.24 + pumpWave * 0.12) * this.sprintBlend;

    let rrx = rig.rightBaseRot.x + Math.cos(t * 2.1 + 0.65) * 0.02 + (0.18 - pumpWave * 0.22) * this.sprintBlend;
    let rry = rig.rightBaseRot.y + (0.10 + pumpCos * 0.14) * this.sprintBlend;
    let rrz = rig.rightBaseRot.z + this.strafeTilt + this.slideBlend * 0.28 - (0.24 + pumpWave * 0.12) * this.sprintBlend;

    // Drive live anatomical finger articulation on the SkinnedChefHand bare hands
    // (4-finger step-down cascade matching act1_concept_v2, athletic sprint fists, crisp grab & flush flour clap!)
    const airFan = player.isGrounded ? 0 : clamp01(-this.airDropPos * 16);
    const landCatch = player.isGrounded ? clamp01(this.airDropPos * 20) : 0;
    let leftCurl = 0.26 + this.sprintBlend * 1.24 - airFan * 0.12 + landCatch * 0.16;
    let rightCurl = 0.26 + this.sprintBlend * 1.24 - airFan * 0.12 + landCatch * 0.16;
    let leftSplay = 0.095 + airFan * 0.065 - this.sprintBlend * 0.095;
    let rightSplay = 0.095 + airFan * 0.065 - this.sprintBlend * 0.095;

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
        const clench = pulseBell(clamp01((p - 0.35) / 0.55), 0.25);
        rx -= reach * 0.065;
        ry += reach * 0.036 - clench * 0.012;
        rz -= reach * 0.068;
        rrx += reach * 0.08 - clench * 0.14;
        rry += reach * 0.18;
        rrz -= clench * 0.26;
        rightCurl = 0.14 + clench * 0.92;
        rightSplay = (1 - clench) * 0.12;
        // Natural torso counter-balance pullback on left hand
        const cb = Math.max(0, reach);
        lx -= cb * 0.022;
        ly -= cb * 0.024;
        lz += cb * 0.028;
        lrx += cb * 0.08;
      } else if (this.bareHandAction === 'flour_rub') {
        // Hero-scale close-foreground clap & flush palm rub w/ flour puff (ZERO distant tiny hands or air gap!)
        const meet = evalScalarTrack(
          [
            { t: 0.0, v: 0.0 },
            { t: 0.22, v: 1.0, ease: 'outBack' },
            { t: 0.76, v: 1.0, ease: 'linear' },
            { t: 1.0, v: 0.0, ease: 'inOutQuart' },
          ],
          p
        );
        const rubCycle = p >= 0.24 && p <= 0.74 ? Math.sin(((p - 0.24) / 0.5) * Math.PI * 4) : 0;
        const clapImpact = pulseBell(clamp01((p - 0.18) / 0.18), 0.3);

        if (crossedBeat(prevP, p, 0.24) || crossedBeat(prevP, p, 0.52)) {
          this.bareHandFlourTimer = 0.52;
        }

        // Distinct 2-beat Baker Clap (26%: sharp palm-to-palm clap impact) -> Brush-Off Follow-Through (55%: hands sliding cleanly apart w/ splayed fingers!)
        const brushOff = p >= 0.36 && p <= 0.78 ? pulseBell((p - 0.36) / 0.42, 0.45) : 0;
        lx += meet * 0.096 - brushOff * 0.036;
        ly += meet * 0.044 + brushOff * 0.026 + rubCycle * 0.014 - clapImpact * 0.006;
        lz += meet * 0.026 - brushOff * 0.018;
        lrx += meet * 0.10 - brushOff * 0.14;
        lry += meet * 0.12 - brushOff * 0.18;
        lrz += meet * 0.56 - brushOff * 0.24;

        rx -= meet * 0.098 - brushOff * 0.036;
        ry += meet * 0.046 - brushOff * 0.022 - rubCycle * 0.014 - clapImpact * 0.006;
        rz += meet * 0.026 + brushOff * 0.016;
        rrx += meet * 0.10 + brushOff * 0.12;
        rry -= meet * 0.12 - brushOff * 0.18;
        rrz -= meet * 0.56 - brushOff * 0.24;

        leftCurl = THREE.MathUtils.lerp(0.34, 0.10, meet);
        rightCurl = THREE.MathUtils.lerp(0.34, 0.10, meet);
        leftSplay = 0.04 * meet + 0.09 * brushOff;
        rightSplay = 0.04 * meet + 0.09 * brushOff;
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
        f.mcp.rotation.set(-Math.min(1.46, c * 0.78), -(hRig.side === 'right' ? 1 : -1) * (i - 1.35) * (splay + 0.036), 0);
        f.pip.rotation.x = -Math.min(1.66, c * 1.04);
        f.dip.rotation.x = -Math.min(1.12, c * 0.68);
      }
      const sSign = hRig.side === 'right' ? 1 : -1;
      const thumbBreath = Math.sin(t * 2.1 + breathOffset - 0.35) * 0.018;
      // Exact palm-space CMC saddle opposition conjugated into thumb.base:
      // Natural open relaxed thumb in Act 1 idle -> authentic THUMB-OVER-INDEX-MIDDLE athletic fist clamp in sprint (ZERO tucking underneath!)
      const thumbPitch = 0.04 + curl * 0.075 + thumbBreath;
      const thumbOppose = 0.04 + curl * 0.22 + this.sprintBlend * 0.24;
      const qBase = hRig.thumb.base.quaternion;
      const qBaseInv = qBase.clone().invert();
      const qPalm = new THREE.Quaternion().setFromEuler(new THREE.Euler(-thumbPitch, -sSign * thumbOppose, 0, 'YXZ'));
      const qPron = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sSign * thumbOppose * 1.15);
      hRig.thumb.cmc.quaternion.copy(qBaseInv).multiply(qPalm).multiply(qBase).multiply(qPron);
      hRig.thumb.mcp.rotation.x = -(0.10 + curl * 0.20 + this.sprintBlend * 0.14);
      hRig.thumb.ip.rotation.x = -(0.10 + curl * 0.18 + this.sprintBlend * 0.14);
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
    const maxAllowedRecoilZ = THREE.MathUtils.lerp(0.055, cfg.maxAdsRecoilZ, this.adsBlend);
    this.recoilPosZ = THREE.MathUtils.clamp(this.recoilPosZ, -0.04, maxAllowedRecoilZ);

    this.recoilPitchVel += (-rStiff * this.recoilPitch - rDamp * this.recoilPitchVel) * dt;
    this.recoilPitch += this.recoilPitchVel * dt;
    this.recoilPitch = THREE.MathUtils.clamp(this.recoilPitch, -0.55, 0.2);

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
          const s = 0.45 + applyEase(k, 'outCubic') * 0.95;
          parts.muzzleFx.scale.set(s, s, 0.6 + k * 1.1);
          parts.muzzleFx.rotation.z = nowSec * 22;
        }
      }
    }
    if (parts.steamVentFx && !this.isReloading) {
      if (this.currentId === 'waffle' && this.shieldParryFlash > 0.1) {
        parts.steamVentFx.visible = true;
        const s = 0.75 + this.shieldParryFlash * 0.85;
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
        reloadTiltZ = (0.54 * wipePhase + 0.22 * (1 - wipePhase)) * cantEnv;
        reloadTiltY = -0.24 * wipePhase * cantEnv;
        reloadTiltX = 0.16 * cantEnv;
        reloadOffY += 0.024 * cantEnv;

        if (parts.bladePivot) {
          if (p >= 0.44 && p <= 0.84) {
            const tFlip = applyEase((p - 0.44) / 0.4, 'inOutQuart');
            const arc = Math.sin(tFlip * Math.PI);
            // Full 360° end-over-end pitch + yaw flourish clearly airborne above relaxed right hand!
            parts.bladePivot.rotation.set(tFlip * Math.PI * 2, arc * 0.55, arc * 0.28);
            parts.bladePivot.position.set(-arc * 0.025, -0.08 + arc * 0.095, 0.05 - arc * 0.02);
          } else {
            parts.bladePivot.rotation.set(0, 0, 0);
            parts.bladePivot.position.set(0, -0.08, 0.05);
          }
        }

        if (this.poseRightOut && this.poseLeftOut && defRight && defLeft) {
          const relaxEnv =
            p < 0.42 ? 0 : p < 0.52 ? smoothstep((p - 0.42) / 0.1) : p < 0.82 ? 1 : 1 - smoothstep((p - 0.82) / 0.18);
          if (relaxEnv > 0) {
            for (let i = 0; i < 4; i++) {
              this.poseRightOut.fingers[i].mcpCurl *= 1 - 0.5 * relaxEnv;
              this.poseRightOut.fingers[i].pipCurl *= 1 - 0.52 * relaxEnv;
              this.poseRightOut.fingers[i].dipCurl *= 1 - 0.4 * relaxEnv;
            }
            this.poseRightOut.wristPitch = (defRight.wristPitch ?? 0) - 0.18 * relaxEnv;
          }

          if (p < 0.48) {
            this.poseLeftOut.visible = true;
            evalVec3Track(
              [
                { t: 0.0, v: [-0.22, -0.16, 0.06] },
                { t: 0.14, v: [-0.068, 0.044, 0.088], ease: 'outCubic' }, // wipe cleanly along BLUNT dorsal spine (never grabbing razor edge!)
                { t: 0.34, v: [-0.054, 0.164, 0.084], ease: 'smooth' },
                { t: 0.48, v: [-0.24, -0.18, 0.04], ease: 'inOutQuart' },
              ],
              p,
              this.trackPosScratch
            );
            this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
            this.poseLeftOut.rot = [0.22, -0.16, 1.18];
            setPrecisionPinch(this.poseLeftOut, 0.92);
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
        reloadTiltX = 0.12 * cantEnv;
        reloadTiltY = -0.20 * cantEnv;
        reloadOffX += -0.022 * cantEnv;
        reloadOffY += 0.028 * cantEnv;
        reloadOffZ += 0.068 * cantEnv; // keep waiting coupler & left hand large and heroic in frame across 25% & 55%!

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
            rig.gauge.scale.set(d * 0.45 + 0.55, d * 0.45 + 0.55, Math.max(0.15, d));
            parts.bagBody?.scale.set(0.72 + d * 0.28, 0.66 + d * 0.34, 1.0);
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
            // FETCH & SEAT BRAND-NEW PLUMP FRESH BAG in NEW color — positioned so blue belly + RED TIE RING + WHITE RUFFLE TAIL are ALL 100% visible at 55%!
            this.applyFrostingFlavorVisuals(this.nextFrostingFlavor, this.frostingFlavor);
            if (spent) spent.visible = false;
            parts.magazine.visible = true;
            rig.gauge.scale.set(1, 1, 1);
            parts.bagBody?.scale.set(1, 1, 1);
            const ins = smoothstep(clamp01((p - 0.44) / 0.30));
            const rem = 1 - ins;
            parts.magazine.position.set(rem * 0.125, -rem * 0.016, rem * 0.032);
            parts.magazine.rotation.set(rem * 0.14, -rem * 0.42, rem * 0.14);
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
                { t: 0.42, v: [defRight.pos[0] + 0.135, defRight.pos[1] - 0.068, defRight.pos[2] + 0.056], ease: 'inCubic' }, // dip down-right for fresh bag
                { t: 0.55, v: [defRight.pos[0] + 0.095, defRight.pos[1] - 0.012, defRight.pos[2] + 0.028], ease: 'smooth' }, // right hand clearly grips red tie & white tail of incoming plump blue bag!
                { t: 0.74, v: [defRight.pos[0] + 0.008, defRight.pos[1] + 0.004, defRight.pos[2] + 0.006], ease: 'outBack' }, // seat fresh bag solidly into coupler!
                { t: 0.84, v: [defRight.pos[0] - 0.006, defRight.pos[1] + 0.006, defRight.pos[2] - 0.004], ease: 'smooth' }, // priming squeeze!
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
                { t: 0.12, v: [-0.048, -0.042, -0.228], ease: 'outCubic' }, // steady white coupler visibly on left across 25% & 55%!
                { t: 0.72, v: [-0.048, -0.042, -0.228], ease: 'linear' },
                { t: 0.80, v: [-0.056, -0.036, -0.242], ease: 'outBack' }, // snap regulator collar locked!
                { t: 0.90, v: [-0.056, -0.062, -0.132], ease: 'smooth' }, // glide back onto fresh plump belly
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
        reloadTiltZ = -0.14 * cantEnv;
        reloadTiltX = 0.08 * cantEnv;
        reloadTiltY = -0.20 * wheelStageEnv;
        reloadOffY += 0.020 * cantEnv;

        // Kill pilot jet flame while propane canister is detached; ignite a crisp blue-amber flash when flint wheel flicks at 82%!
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
          // Beat 1 (0..12%): grasp spent can; Beat 2 (12..44%): unscrew & TOSS scorched spent canister down-left while fingers open!
          // Beat 3 (44..72%): lift gleaming fresh red-striped butane canister from below-left & twist-lock home; Beat 4 (72..92%): flick spark wheel & ignite!
          if (p < 0.12) {
            if (spent) {
              spent.visible = true;
              spent.position.set(0, -0.12, 0);
              spent.rotation.set(0, (p / 0.12) * 0.7, 0);
            }
            parts.magazine.visible = false;
          } else if (p < 0.44) {
            parts.magazine.visible = false;
            if (spent) {
              spent.visible = true;
              const u = clamp01((p - 0.12) / 0.32);
              const unscrew = clamp01(u / 0.35);
              const drop = clamp01((u - 0.25) / 0.75);
              spent.position.set(
                -0.18 * drop,
                -0.12 - 0.065 * unscrew - 0.24 * drop * drop,
                0.04 * drop
              );
              spent.rotation.set(drop * 1.45, 0.7 + unscrew * Math.PI * 1.2, drop * 2.1);
            }
          } else {
            if (spent) spent.visible = false;
            parts.magazine.visible = true;
            const loadT = p < 0.70 ? smoothstep(clamp01((p - 0.44) / 0.26)) : 1.0;
            const rem = 1 - loadT;
            parts.magazine.position.set(-rem * 0.105, -0.12 - rem * 0.140, rem * 0.036);
            parts.magazine.rotation.set(rem * 0.12, rem * 0.55, rem * 0.18); // keep side purple cell facing left consistently!
          }

          if (p >= 0.68 && p <= 0.88) {
            const wt = (p - 0.68) / 0.2;
            parts.wheel.rotation.x = smoothstep(Math.max(0, (wt - 0.12) / 0.88)) * Math.PI * 4;
            this.torchSpinBoost = 1.0;
          } else {
            parts.wheel.rotation.x = 0;
          }

          // Continuous left-hand track: unscrew & flick-release spent canister -> bring up fresh red-striped canister -> twist-lock & flick regulator wheel!
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.12, v: [-0.058, -0.132, 0.036], ease: 'outCubic' },
              { t: 0.28, v: [-0.118, -0.175, 0.052], ease: 'outBack' }, // flick-toss spent canister down-left!
              { t: 0.44, v: [-0.145, -0.225, 0.054], ease: 'inCubic' }, // reach below-left for fresh butane can
              { t: 0.56, v: [-0.098, -0.165, 0.044], ease: 'smooth' }, // lift gleaming fresh can into clear view!
              { t: 0.70, v: [-0.058, -0.132, 0.036], ease: 'outBack' }, // twist-lock fresh canister home!
              { t: 0.80, v: [-0.066, -0.095, 0.042], ease: 'outCubic' }, // flick spark wheel!
              { t: 0.88, v: [-0.062, -0.102, 0.042], ease: 'linear' },
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]] },
              { t: 0.28, v: [0.22, 0.34, 1.24], ease: 'smooth' },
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
            // Keep right hand clearly visible & angled cleanly outward on upper torch collar (no tall vertical right sleeve wall!)
            const holdHead = p < 0.12 ? applyEase(p / 0.12, 'outCubic') : p < 0.86 ? 1.0 : 1.0 - applyEase((p - 0.86) / 0.14, 'inOutQuart');
            this.poseRightOut.pos = [
              defRight.pos[0] + holdHead * 0.004,
              defRight.pos[1] + holdHead * 0.022,
              defRight.pos[2] - holdHead * 0.008,
            ];
            this.poseRightOut.rot = [
              defRight.rot[0] - holdHead * 0.08,
              defRight.rot[1] - holdHead * 0.14,
              defRight.rot[2] + holdHead * 0.08,
            ];
            setHandGrip(this.poseRightOut, 1.24, 0.0, 0.34, 0.52);
          }

          const releaseToss = p >= 0.20 && p <= 0.38 ? pulseBell((p - 0.20) / 0.18, 0.45) : 0;
          if (releaseToss > 0.15) {
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl = THREE.MathUtils.lerp(1.16, 0.28 + i * 0.06, releaseToss);
              this.poseLeftOut.fingers[i].pipCurl = THREE.MathUtils.lerp(1.32, 0.24 + i * 0.06, releaseToss);
              this.poseLeftOut.fingers[i].splay = (i - 1.5) * 0.07 * releaseToss;
            }
          } else if (p >= 0.72 && p <= 0.9) {
            setPrecisionPinch(this.poseLeftOut, 0.92);
          } else {
            setHandGrip(this.poseLeftOut, 1.16, 0.0, 0.34, 0.50);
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

        // Hinged stainless top lid swings open 98° during pour (0.04..0.50), visibly closing under left palm at 55% and snapping shut by 64%!
        if (parts.hopperLid) {
          const lidOpen = evalScalarTrack(
            [
              { t: 0.0, v: 0.0 },
              { t: 0.05, v: 0.0, ease: 'linear' },
              { t: 0.16, v: 1.0, ease: 'outBack' },
              { t: 0.50, v: 1.0, ease: 'linear' },
              { t: 0.58, v: 0.38, ease: 'smooth' },
              { t: 0.65, v: 0.0, ease: 'inCubic' },
              { t: 1.0, v: 0.0, ease: 'linear' },
            ],
            p
          );
          parts.hopperLid.rotation.x = lidOpen * 1.72;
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

          // Compute live red crank knob hand target for p in [0.70, 0.90]
          const sy = 0.005 + 0.07 * Math.cos(crankTheta);
          const sz = 0.07 * Math.sin(crankTheta);
          const knobX = -0.172;
          const knobY = -0.046 + sy * Math.cos(0.26) - sz * Math.sin(0.26);
          const knobZ = -0.088 + sy * Math.sin(0.26) + sz * Math.cos(0.26);

          // Single continuous left-hand position track from crank hold -> flour pour -> compact lid slap -> crank spin -> idle!
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.16, v: [-0.158, 0.088, -0.055], ease: 'outCubic' },
              { t: 0.32, v: [-0.162, 0.082, -0.058], ease: 'smooth' },
              { t: 0.48, v: [-0.158, 0.086, -0.056], ease: 'smooth' },
              { t: 0.56, v: [-0.156, 0.086, -0.068], ease: 'smooth' },
              { t: 0.64, v: [-0.126, 0.092, -0.074], ease: 'smooth' },
              { t: 0.7, v: [knobX, knobY, knobZ], ease: 'inOutQuart' },
              { t: 0.9, v: [knobX, knobY, knobZ], ease: 'linear' },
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
              { t: 0.56, v: [0.14, -0.3, 1.12], ease: 'smooth' },
              { t: 0.64, v: [0.14, -0.28, 1.18], ease: 'smooth' },
              { t: 0.7, v: [0.12, -0.24, 1.38], ease: 'inOutQuart' },
              { t: 0.9, v: [0.12, -0.24, 1.38], ease: 'linear' },
              { t: 1.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackRotScratch
          );
          this.poseLeftOut.rot = [this.trackRotScratch[0], this.trackRotScratch[1], this.trackRotScratch[2]];

          // Flour box cradled squarely inside separated left fingers so all 4 digits visibly grip carton (NO potato mitten!)
          const pourEnv = p >= 0.16 && p <= 0.48 ? Math.sin(((p - 0.16) / 0.32) * Math.PI) : 0;
          parts.magazine.visible = p > 0.06 && p < 0.55;
          if (parts.magazine.visible) {
            parts.magazine.position.set(
              this.poseLeftOut.pos[0] + 0.056,
              this.poseLeftOut.pos[1] + 0.056,
              this.poseLeftOut.pos[2] - 0.094
            );
            parts.magazine.rotation.set(0, -0.22, -pourEnv * 1.12);
          }

          if (parts.flourPour) {
            parts.flourPour.visible = pourEnv > 0.1;
            if (parts.flourPour.visible) {
              // Origin strictly INSIDE open mouth of tilted ALL-PURPOSE FLOUR bag, streaming cleanly down into sifter pot!
              parts.flourPour.position.set(-0.022, 0.072, -0.122);
              parts.flourPour.rotation.set(0, 0, 0.24);
              const s = 0.72 + pourEnv * 0.26;
              parts.flourPour.scale.set(s, 0.56 + pourEnv * 0.22, s);
            }
          }

          if (parts.flourMound && p >= 0.16 && p <= 0.5) {
            const fill = applyEase(clamp01((p - 0.18) / 0.28), 'smooth');
            const level = THREE.MathUtils.lerp(this.reloadStartRatio, 1.0, fill);
            parts.flourMound.position.y = THREE.MathUtils.lerp(0.005, 0.065, level);
            parts.flourMound.scale.set(1.0, THREE.MathUtils.lerp(0.16, 0.44, level), 1.0);
          }

          if (p >= 0.58 && p <= 0.67) {
            setHandGrip(this.poseLeftOut, 0.36, 0.06);
          } else if (p >= 0.14 && p <= 0.52) {
            setHandGrip(this.poseLeftOut, 0.76, 0.045, 0.28, 0.38);
          } else {
            setHandGrip(this.poseLeftOut, 1.18, 0.0, 0.34, 0.50);
          }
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
        reloadTiltY = (0.14 + ventPeak * 0.46 - slamShock * 0.34) * cantEnv;
        reloadTiltX = (-0.06 - ventPeak * 0.15 + slamShock * 0.26) * cantEnv;
        reloadTiltZ = (0.06 - ventPeak * 0.12 + slamShock * 0.14) * cantEnv;
        reloadOffX = (-0.025 - ventPeak * 0.03) * cantEnv;
        reloadOffY = (ventPeak * 0.032 - slamShock * 0.036) * cantEnv;
        reloadOffZ = (-0.045 * ventPeak) * cantEnv;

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
          parts.steamVentFx.visible = openCurve > 0.22;
          if (parts.steamVentFx.visible) {
            const sc = 0.68 + openCurve * 0.72;
            parts.steamVentFx.scale.set(sc, sc * 1.08, sc);
            parts.steamVentFx.rotation.z = nowSec * 4.2;
          }
        }
        if (parts.shellPips) {
          const pop = smoothstep(p);
          parts.shellPips.forEach((pip, i) => {
            const mat = pip.material as THREE.MeshBasicMaterial;
            if (pop > (i + 1) / 5) mat.color.setHex(0x2cf4e6);
          });
        }

        // Keep right palm cleanly behind the compact side knob during angled vent (ZERO dorsal knob pass-through!)
        if (this.poseRightOut && defRight) {
          this.poseRightOut.pos = [defRight.pos[0] + 0.004 * ventPeak, defRight.pos[1], defRight.pos[2] + 0.014 * ventPeak];
        }

        // Left hand enters cleanly from LOWER-LEFT onto left handle -> holds steady while clamshell vents forward -> slams shut (ZERO sky-sleeve!)
        if (this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = p < 0.94;
          evalVec3Track(
            [
              { t: 0.0, v: [-0.26, -0.16, 0.08] },
              { t: 0.22, v: [-0.220, -0.016, 0.048], ease: 'outCubic' },
              { t: 0.52, v: [-0.218, 0.006, 0.044], ease: 'outBack' },
              { t: 0.78, v: [-0.224, -0.024, 0.048], ease: 'inCubic' },
              { t: 1.0, v: [-0.26, -0.16, 0.08], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          this.poseLeftOut.rot = [0.14, 0.16, 1.48];
          setHandGrip(this.poseLeftOut, 1.24, 0.0, 0.34, 0.52);
        }
      } else if (this.currentId === 'steam') {
        // Espresso Steam Wand — ZERO telekinetic floating! Vial position mathematically locked to left palm socket during p=0.22..0.76!
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.9 ? 1.0 : 1.0 - applyEase((p - 0.9) / 0.1, 'inOutQuart');
        reloadTiltZ = 0.24 * cantEnv;
        reloadTiltY = -0.22 * cantEnv;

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
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.12, v: [-0.056, 0.052, 0.048], ease: 'outCubic' }, // pop depleted frosted vial off manifold
              { t: 0.25, v: [-0.142, 0.128, 0.068], ease: 'outBack' }, // flick-release up-left with crisp air gap!
              { t: 0.44, v: [-0.175, -0.025, 0.082], ease: 'inCubic' }, // dip down-left for fresh cyan vial
              { t: 0.55, v: [-0.145, 0.078, 0.062], ease: 'smooth' }, // present fresh bright-cyan vial BROADSIDE in clear view!
              { t: 0.72, v: [-0.046, 0.058, 0.052], ease: 'outBack' }, // slam fresh vial home!
              { t: 0.84, v: [-0.078, 0.022, 0.045], ease: 'outCubic' }, // flick rotary valve open!
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          const valveFlick = p >= 0.74 && p <= 0.88 ? Math.sin(((p - 0.74) / 0.14) * Math.PI) * 0.35 : 0;
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]] },
              { t: 0.14, v: [0.16, -0.26, 1.08], ease: 'outCubic' },
              { t: 0.86, v: [0.16, -0.26, 1.08], ease: 'linear' },
              { t: 1.0, v: [defLeft.rot[0], defLeft.rot[1], defLeft.rot[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackRotScratch
          );
          this.poseLeftOut.rot = [this.trackRotScratch[0], this.trackRotScratch[1], this.trackRotScratch[2] - valveFlick];
          const steamToss = p >= 0.18 && p <= 0.36 ? pulseBell((p - 0.18) / 0.18, 0.42) : 0;
          if (steamToss > 0.15) {
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl = THREE.MathUtils.lerp(1.30, 0.24 + i * 0.06, steamToss);
              this.poseLeftOut.fingers[i].pipCurl = THREE.MathUtils.lerp(1.42, 0.20 + i * 0.06, steamToss);
              this.poseLeftOut.fingers[i].splay = (i - 1.5) * 0.08 * steamToss;
            }
          } else if (p > 0.44 && p < 0.74) {
            setPrecisionPinch(this.poseLeftOut, 0.94);
          } else if (p > 0.1 && p < 0.88) {
            setHandGrip(this.poseLeftOut, 1.32, 0.0, 0.36, 0.58);
          }

          // Physical vial eject (crisp mid-air separation at 25%!) & broadside bright-cyan cryo-vial swap at 55%!
          if (parts.magazine) {
            const spent = parts.spentMagazine;
            if (p < 0.12) {
              if (spent) {
                spent.visible = true;
                spent.position.set(0.0, 0.084, -0.025);
                spent.rotation.set(0, 0, 0);
              }
              parts.magazine.visible = false;
            } else if (p < 0.44) {
              // Pop depleted frosted gray vial cleanly airborne UP-LEFT with unmistakable air gap!
              parts.magazine.visible = false;
              if (spent) {
                spent.visible = true;
                const u = clamp01((p - 0.12) / 0.32);
                const lift = clamp01(u / 0.30);
                const fling = clamp01((u - 0.22) / 0.78);
                spent.position.set(
                  -0.085 * lift - 0.24 * fling,
                  0.084 + 0.095 * lift + 0.055 * Math.sin(fling * Math.PI) - 0.26 * fling * fling,
                  -0.025 + 0.03 * fling
                );
                spent.rotation.set(0.26 * lift + fling * 2.0, 0.95 * lift + fling * 1.4, -0.45 * lift + fling * 2.8);
              }
            } else if (p <= 0.72) {
              // Fresh bright glowing cyan cryo-vial angled ~60° BROADSIDE inside left pinch so glowing blue fluid reads instantly!
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              rig.gauge.scale.set(1, 1, 1);
              const seatT = smoothstep(clamp01((p - 0.58) / 0.14));
              parts.magazine.position.set(
                THREE.MathUtils.lerp(this.poseLeftOut.pos[0] + 0.048, 0.0, seatT),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[1] + 0.018, 0.084, seatT),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[2] - 0.082, -0.025, seatT)
              );
              const showBroad = 1 - seatT;
              parts.magazine.rotation.set(0.18 * showBroad, 1.18 * showBroad, -0.34 * showBroad);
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
        // Pie Server Boomerang Mid-Air Toss Flip Flourish (0.55s): bold +9.2cm airborne 360° flip cleanly above lowered open catching palm -> crisp catch!
        const toss = pulseBell(p, 0.45);
        reloadTiltZ = 0.24 * toss;
        reloadOffY = 0.02 * toss;
        if (crossedBeat(prevP, p, 0.82)) {
          this.recoilPitchVel -= 1.2;
          this.recoilRollVel += 0.9;
        }
        if (parts.bladePivot && parts.bladePivot.visible) {
          parts.bladePivot.rotation.y = applyEase(p, 'outBack') * Math.PI * 2;
          parts.bladePivot.rotation.x = toss * 0.28;
          parts.bladePivot.position.set(-toss * 0.018, -0.012 + toss * 0.092, 0.01 - toss * 0.024);
        }
        if (this.poseRightOut && defRight) {
          const open = pulseBell(p, 0.45);
          this.poseRightOut.pos[1] -= open * 0.048;
          this.poseRightOut.pos[2] += open * 0.016;
          for (let i = 0; i < 4; i++) {
            this.poseRightOut.fingers[i].mcpCurl *= 1 - 0.72 * open;
            this.poseRightOut.fingers[i].pipCurl *= 1 - 0.72 * open;
            this.poseRightOut.fingers[i].splay = (i - 1.5) * 0.06 * open;
          }
          this.poseRightOut.wristPitch = (defRight.wristPitch ?? 0) - 0.22 * open;
        }
      } else if (this.currentId === 'mixer') {
        // Retro Electric Hand Mixer — tilt battery bay toward left hand so left arm enters steeply from bottom-left (zero horizontal sleeve beam!)
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.88 ? 1.0 : 1.0 - applyEase((p - 0.88) / 0.12, 'inOutQuart');
        reloadTiltY = 0.08 * cantEnv;
        reloadTiltX = 0.16 * cantEnv;
        reloadTiltZ = 0.24 * cantEnv;
        reloadOffY += 0.025 * cantEnv;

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
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.14, v: [-0.092, 0.016, 0.068], ease: 'outCubic' }, // grab hose-clamped flank cryo-battery!
              { t: 0.32, v: [-0.175, 0.112, 0.095], ease: 'inBack' }, // visibly pull spent cyan cell UP-LEFT into clear view!
              { t: 0.56, v: [-0.185, 0.065, 0.088], ease: 'smooth' }, // bring fresh glowing cell clearly inside frame!
              { t: 0.78, v: [-0.092, 0.016, 0.068], ease: 'outBack' }, // slam fresh cell home!
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          this.poseLeftOut.rot = [0.34, -0.06, 1.32];
          const mixerToss = p >= 0.24 && p <= 0.42 ? pulseBell((p - 0.24) / 0.18, 0.45) : 0;
          if (mixerToss > 0.15) {
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl = THREE.MathUtils.lerp(1.12, 0.26 + i * 0.06, mixerToss);
              this.poseLeftOut.fingers[i].pipCurl = THREE.MathUtils.lerp(1.24, 0.22 + i * 0.06, mixerToss);
              this.poseLeftOut.fingers[i].splay = (i - 1.5) * 0.07 * mixerToss;
            }
          } else if (p > 0.1 && p < 0.86) {
            setPrecisionPinch(this.poseLeftOut, 0.96);
          }

          if (parts.magazine) {
            const spent = parts.spentMagazine;
            if (p < 0.14) {
              if (spent) {
                spent.visible = true;
                spent.position.set(-0.052, 0.008, 0.042);
                spent.rotation.set(-0.36, -0.35, 0.58);
              }
              parts.magazine.visible = false;
            } else if (p < 0.44) {
              // Pop drained dark battery cell out & flick-toss tumbling up-left!
              parts.magazine.visible = false;
              if (spent) {
                spent.visible = true;
                const u = clamp01((p - 0.14) / 0.30);
                const pull = clamp01(u / 0.38);
                const fling = clamp01((u - 0.32) / 0.68);
                spent.position.set(
                  -0.052 - 0.065 * pull - 0.22 * fling,
                  0.008 + 0.095 * pull + 0.05 * Math.sin(fling * Math.PI) - 0.24 * fling * fling,
                  0.042 + 0.03 * pull + 0.04 * fling
                );
                spent.rotation.set(-0.36 + fling * 2.4, -0.35 - fling * 1.6, 0.58 + fling * 3.1);
              }
            } else if (p <= 0.78) {
              // Fresh glowing cyan cryo-cell seated cleanly inside thumb-index pinch & slammed into clamp!
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              rig.gauge.scale.set(1, 1, 1);
              parts.magazine.position.set(
                this.poseLeftOut.pos[0] + 0.052,
                this.poseLeftOut.pos[1] + 0.002,
                this.poseLeftOut.pos[2] - 0.042
              );
              parts.magazine.rotation.set(-0.36, -0.35, 0.58);
            } else {
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              parts.magazine.position.set(-0.052, 0.008, 0.042);
              parts.magazine.rotation.set(-0.36, -0.35, 0.58);
              rig.gauge.scale.set(1, 1, 1);
            }
          }
        }
      } else if (this.currentId === 'cookie') {
        // Cookie Press / Spritz Gun — heroic 3/4 broad-profile Destiny side-reload:
        // Turns clear dough barrel & chrome die cap cleanly into 3/4 side view as left hand pops cap, loads golden cookie stack & locks!
        const cantEnv =
          p < 0.14 ? applyEase(p / 0.14, 'outCubic') : p < 0.88 ? 1.0 : 1.0 - applyEase((p - 0.88) / 0.12, 'inOutQuart');
        reloadTiltZ = 0.26 * cantEnv;
        reloadTiltY = 0.30 * cantEnv;
        reloadTiltX = 0.12 * cantEnv;
        reloadOffX = -0.036 * cantEnv;
        reloadOffY = 0.032 * cantEnv;
        reloadOffZ += 0.020 * cantEnv;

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
        // Clear 3-beat dough visibility: EMPTY clear tube at 25% (cap off) -> golden dough stack halfway feeding into open muzzle at 55% -> FULL seated barrel at 80% (cap re-threaded)!
        if (parts.magazine) {
          if (p < 0.34) {
            parts.magazine.visible = false;
            rig.gauge.scale.set(1, 1, 1);
          } else if (p <= 0.72) {
            parts.magazine.visible = true;
            rig.gauge.scale.set(1, 1, 1);
            const ins = smoothstep(clamp01((p - 0.34) / 0.38));
            const rem = 1 - ins;
            parts.magazine.position.set(
              -rem * 0.092,
              0.025 + rem * 0.072,
              -0.28 - rem * 0.185
            );
            parts.magazine.rotation.set(rem * 0.24, -rem * 0.32, 0);
          } else {
            parts.magazine.visible = true;
            rig.gauge.scale.set(1, 1, 1);
            parts.magazine.position.set(0, 0.025, -0.28);
            parts.magazine.rotation.set(0, 0, 0);
          }
        }

        if (this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = true;
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.14, v: [-0.052, 0.004, -0.215], ease: 'outCubic' }, // grasp chrome muzzle die cap cleanly!
              { t: 0.32, v: [-0.145, -0.095, -0.225], ease: 'smooth' }, // unscrew & lower cap out of frame
              { t: 0.46, v: [-0.125, 0.068, -0.265], ease: 'outCubic' }, // bring fresh golden cookie dough stack up to open barrel
              { t: 0.56, v: [-0.088, 0.044, -0.258], ease: 'smooth' }, // actively slide dough stack halfway into open clear tube!
              { t: 0.70, v: [-0.054, 0.014, -0.228], ease: 'outBack' }, // push dough stack fully home!
              { t: 0.84, v: [-0.048, 0.008, -0.220], ease: 'outBack' }, // thread chrome cap back onto muzzle & lock!
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          const twist = p < 0.30 ? (p / 0.30) * 0.44 : p > 0.70 && p < 0.88 ? ((0.88 - p) / 0.18) * 0.44 : 0;
          const loadElbow = p >= 0.34 && p <= 0.72 ? pulseBell((p - 0.34) / 0.38, 0.5) : 0;
          // Negative rot.y (-0.42) roots left forearm cleanly in BOTTOM-LEFT (-X) corner — ZERO cross-over onto right sleeve!
          this.poseLeftOut.rot = [0.20 + loadElbow * 0.08, -0.44 - loadElbow * 0.08, 1.34 - twist * 0.6];
          if (p > 0.1 && p < 0.9) {
            if (p >= 0.34 && p <= 0.72) {
              setHandGrip(this.poseLeftOut, 1.18, 0.0, 0.32, 0.48);
            } else {
              setPrecisionPinch(this.poseLeftOut, 0.94);
            }
          }

          // Lock chrome die cap strictly inside left hand fingers during unscrew (14..32%) & re-thread (72..90%); hide while tucked away (32..72%) -> ZERO floating detached cap!
          if (parts.hopperLid) {
            if (p < 0.14 || p >= 0.90) {
              parts.hopperLid.visible = true;
              parts.hopperLid.position.set(0, 0.025, -0.295);
              parts.hopperLid.rotation.z = 0;
            } else if (p < 0.32) {
              parts.hopperLid.visible = true;
              const u = applyEase((p - 0.14) / 0.18, 'outCubic');
              parts.hopperLid.position.set(
                THREE.MathUtils.lerp(0, this.poseLeftOut.pos[0] + 0.026, u),
                THREE.MathUtils.lerp(0.025, this.poseLeftOut.pos[1] + 0.012, u),
                THREE.MathUtils.lerp(-0.295, this.poseLeftOut.pos[2] - 0.070, u)
              );
              parts.hopperLid.rotation.z = u * Math.PI * 1.4;
            } else if (p < 0.72) {
              parts.hopperLid.visible = false;
            } else {
              parts.hopperLid.visible = true;
              const u = applyEase((p - 0.72) / 0.18, 'outBack');
              parts.hopperLid.position.set(
                THREE.MathUtils.lerp(this.poseLeftOut.pos[0] + 0.026, 0, u),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[1] + 0.012, 0.025, u),
                THREE.MathUtils.lerp(this.poseLeftOut.pos[2] - 0.070, -0.295, u)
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
          evalVec3Track(
            [
              { t: 0.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]] },
              { t: 0.14, v: [-0.104, 0.044, 0.068], ease: 'outCubic' }, // exact thumb+index pad pinch pocket on seated N2O cartridge!
              { t: 0.38, v: [-0.195, 0.105, 0.082], ease: 'inBack' }, // visibly unscrew UP-LEFT into clear view!
              { t: 0.56, v: [-0.205, -0.015, 0.082], ease: 'smooth' }, // fetch fresh bright cyan charger from lower-left!
              { t: 0.78, v: [-0.104, 0.044, 0.068], ease: 'outBack' }, // thread & hiss-lock fresh charger home!
              { t: 1.0, v: [defLeft.pos[0], defLeft.pos[1], defLeft.pos[2]], ease: 'inOutQuart' },
            ],
            p,
            this.trackPosScratch
          );
          this.poseLeftOut.pos = [this.trackPosScratch[0], this.trackPosScratch[1], this.trackPosScratch[2]];
          const spinTwist = p > 0.14 && p < 0.8 ? Math.sin(p * Math.PI * 6) * 0.16 : 0;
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
          const siphonToss = p >= 0.26 && p <= 0.44 ? pulseBell((p - 0.26) / 0.18, 0.45) : 0;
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
              // Unscrew dull-steel spent N2O charger & toss tumbling out-left!
              parts.magazine.visible = false;
              if (spent) {
                spent.visible = true;
                const u = clamp01((p - 0.14) / 0.30);
                const unscrew = clamp01(u / 0.42);
                const fling = clamp01((u - 0.36) / 0.64);
                spent.position.set(
                  -0.048 - 0.088 * unscrew - 0.22 * fling,
                  0.052 + 0.058 * unscrew + 0.05 * Math.sin(fling * Math.PI) - 0.26 * fling * fling,
                  -0.01 + 0.02 * fling
                );
                spent.rotation.set(fling * 2.1, unscrew * Math.PI * 2.0, 0.72 + fling * 2.8);
              }
            } else if (p <= 0.78) {
              // Fresh bright glowing cyan N2O bulb held cleanly inside thumb+index pinch & threaded home!
              if (spent) spent.visible = false;
              parts.magazine.visible = true;
              rig.gauge.scale.set(1, 1, 1);
              parts.magazine.position.set(
                this.poseLeftOut.pos[0] + 0.056,
                this.poseLeftOut.pos[1] + 0.004,
                this.poseLeftOut.pos[2] - 0.096
              );
              const spin = ((0.78 - p) / 0.34) * Math.PI * 2;
              parts.magazine.rotation.set(0, spin, 0.34);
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
            (p >= 0.22 && p <= 0.44 ? pulseBell((p - 0.22) / 0.22, 0.32) : 0) +
            (p >= 0.74 && p <= 0.88 ? pulseBell((p - 0.74) / 0.14, 0.32) * 0.8 : 0);
          parts.steamVentFx.visible = hiss > 0.05;
          if (parts.steamVentFx.visible) {
            parts.steamVentFx.scale.setScalar(0.55 + hiss * 1.15);
            parts.steamVentFx.rotation.z = nowSec * 10;
          }
        }
        if (parts.needle) {
          parts.needle.rotation.z = THREE.MathUtils.lerp(1.7, -1.5, applyEase(clamp01((p - 0.62) / 0.28), 'outBack'));
        }
      } else if (this.currentId === 'rollingpin') {
        // Heavy Wooden Rolling Pin Flourish — bold unmistakable 3-beat diagonal chef power-roll + orbital wrist-crank & violet fin flare!
        // Stage 1 (25%): high +32° right-up lift; Stage 2 (55%): snappy -42° reverse left-up roll + flour burst; Stage 3 (80%): crisp snap-down!
        const liftBeat = p < 0.42 ? pulseBell(p / 0.42, 0.55) : 0;
        const revBeat = p >= 0.34 && p <= 0.82 ? pulseBell((p - 0.34) / 0.48, 0.45) : 0;
        const snapBeat = p >= 0.70 ? pulseBell((p - 0.70) / 0.30, 0.40) : 0;
        const env = Math.sin(p * Math.PI);
        reloadOffY = 0.068 * liftBeat + 0.026 * revBeat - 0.032 * snapBeat;
        reloadOffZ = -0.048 * env;
        reloadTiltZ = 0.32 * liftBeat - 0.64 * revBeat - 0.08 * snapBeat;
        reloadTiltX = 0.22 * liftBeat + 0.34 * revBeat - 0.18 * snapBeat;
        reloadTiltY = 0.16 * liftBeat - 0.24 * revBeat;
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
          const ratio = Math.max(0.04, this.ammo.frosting / WEAPON_SPECS.frosting.magSize);
          const plump = 0.74 + ratio * 0.26;
          const squish = this.boltKick * 0.16;
          parts.bagBody.scale.set(plump + squish * 0.5, plump - squish, 1.0 - squish * 0.25);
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
          // Keep left hand mathematically locked onto the live red wooden crank knob in Hip, ADS, AND Fire recoil (ZERO detachment!)
          this.poseLeftOut.visible = true;
          if (parts.crank && this.crankSpin > 0.02) {
            const cTheta = parts.crank.rotation.x;
            const sy = 0.005 + 0.07 * Math.cos(cTheta);
            const sz = 0.07 * Math.sin(cTheta);
            this.poseLeftOut.pos = [
              -0.166,
              -0.044 + sy * Math.cos(0.26) - sz * Math.sin(0.26),
              -0.082 + sy * Math.sin(0.26) + sz * Math.cos(0.26),
            ];
          } else if (this.adsBlend > 0.01) {
            const tBrace = smoothstep(THREE.MathUtils.clamp(this.adsBlend, 0, 1));
            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(defLeft.pos[0], -0.160, tBrace),
              THREE.MathUtils.lerp(defLeft.pos[1], 0.002, tBrace),
              THREE.MathUtils.lerp(defLeft.pos[2], -0.064, tBrace),
            ];
            this.poseLeftOut.rot = [
              THREE.MathUtils.lerp(defLeft.rot[0], 0.14, tBrace),
              THREE.MathUtils.lerp(defLeft.rot[1], -0.20, tBrace),
              THREE.MathUtils.lerp(defLeft.rot[2], 1.44, tBrace),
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
          parts.magazine.position.set(-0.052, 0.008, 0.042);
          parts.magazine.rotation.set(-0.36, -0.35, 0.58);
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
          const ratio = this.ammo.cookie / Math.max(1, WEAPON_SPECS.cookie.magSize);
          // Notched stainless plunger rod visibly advances forward as cookie discs are fired!
          parts.bolt.position.z = THREE.MathUtils.lerp(0.015, 0.095, ratio) - this.cookieTriggerAnim * 0.012;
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
          parts.magazine.position.set(-0.048, 0.052, -0.01);
          parts.magazine.rotation.set(0, 0, 0.72);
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
        // Bold two-handed overhead windup -> commanding center-screen diagonal slam apex (BOTH hands & rolling pin stay 100% ON-SCREEN!)
        slashY = windup * 0.082 - strike * 0.036;
        slashRotX = windup * 0.32 - strike * 0.28;
        slashRotZ = -windup * 0.10 + strike * 0.16;
      } else {
        const comboStep = this.swingCombo % 3;
        if (comboStep === 0) {
          slashX = windup * 0.09 - strike * 0.13;
          slashY = windup * 0.07 - strike * 0.02;
          slashRotZ = -windup * 0.42 + strike * 0.72;
          slashRotY = -windup * 0.20 + strike * 0.42;
        } else if (comboStep === 1) {
          slashX = -windup * 0.08 + strike * 0.11;
          slashY = windup * 0.06 + strike * 0.01;
          slashRotZ = windup * 0.40 - strike * 0.68;
          slashRotY = windup * 0.20 - strike * 0.40;
        } else {
          slashY = windup * 0.10 - strike * 0.06;
          slashRotX = windup * 0.36 - strike * 0.64;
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
    const superMult = infinite ? 1.55 : 1.0;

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
      this.spawnSlashArc(player, false, 0x3ef5ff);
    } else if (spec.id === 'steam') {
      this.steamValveAnim = 1.0;
      if (isHeavyAlt) {
        this.audio.playSteamPurge();
        const purgePos = origin.clone().addScaledVector(baseFwd, 2.8);
        this.spawnBurstSphere(purgePos, 0x4ef6ff, 0.5, 3.6, 0.65, 0.28);
        this.triggerAreaAttack(purgePos, 3.6, 42 * superMult, 'steam');
        this.callbacks.onComicPopup('STEAM PURGE!', purgePos, '#4ef6ff');
      } else {
        this.audio.playSteamHiss();
      }
    } else if (spec.id === 'boomerang') {
      this.audio.playBoomerangThrow();
      this.boomerangThrowAnim = 1.0;
      this.launchBoomerang(player, origin, baseFwd, spec.damage * superMult);
    } else if (spec.id === 'mixer') {
      this.audio.playMixerZap();
      this.mixerSpinBoost = 1.0;
    } else if (spec.id === 'cookie') {
      this.audio.playCookieRailSnap();
      this.cookieTriggerAnim = 1.0;
    } else if (spec.id === 'siphon') {
      this.audio.playSiphonPop();
      this.siphonLeverAnim = 1.0;
      this.launchSiphonCanister(origin, baseFwd, spec.damage * superMult);
    } else if (spec.id === 'rollingpin') {
      this.swingAnim = 1.0;
      this.swingCombo++;
      this.isHeavySwing = isHeavyAlt;
      if (isHeavyAlt) {
        this.pinSlamAnim = 1.0;
        this.audio.playRollingPinSlam();
        const fwdXZ = new THREE.Vector3(baseFwd.x, 0, baseFwd.z);
        if (fwdXZ.lengthSq() > 0.001) fwdXZ.normalize();
        const slamPos = player.position.clone().addScaledVector(fwdXZ, 2.4);
        slamPos.y = player.position.y + 0.08;
        this.spawnBurstSphere(slamPos, 0xa86bff, 0.55, 4.2, 0.72, 0.34);
        this.triggerAreaAttack(slamPos, 5.5, 115 * superMult, 'rollingpin');
        this.callbacks.onComicPopup('GRAVITY SLAM!', slamPos.clone().add(new THREE.Vector3(0, 1.0, 0)), '#a86bff');
      } else {
        this.audio.playRollingPinSwing(false);
        this.pendingSlashArc = { heavy: false, customColor: 0xa86bff };
      }
    }

    this.recoilVelZ +=
      spec.id === 'shotgun' || spec.id === 'siphon' ? 2.65 : spec.isMelee || spec.id === 'waffle' ? 0.8 : 1.05;
    this.recoilPitchVel +=
      spec.id === 'shotgun' || spec.id === 'siphon' ? 6.2 : spec.isMelee || spec.id === 'waffle' ? -2.0 : 1.95;
    this.recoilRollVel +=
      spec.id === 'shotgun' || spec.id === 'siphon'
        ? -2.2
        : spec.id === 'cookie'
          ? -1.4
          : spec.id === 'mixer' || spec.id === 'frosting'
            ? (Math.random() - 0.5) * 1.4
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
      this.muzzleLightTimer = 0.07;
      this.muzzleFxDuration = spec.id === 'shotgun' || spec.id === 'siphon' ? 0.14 : 0.09;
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

  private launchSiphonCanister(origin: THREE.Vector3, dir: THREE.Vector3, damage: number): void {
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

    const startPos = origin.clone().addScaledVector(dir, 1.25).add(new THREE.Vector3(0, -0.06, 0));
    group.position.copy(startPos);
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
    // Feathered painterly curved blade-smear plane (ZERO flat untextured ring wedge!)
    const geom = new THREE.PlaneGeometry(heavy ? 1.35 : 1.05, heavy ? 0.58 : 0.44);
    const mat = new THREE.MeshBasicMaterial({
      map: getSlashArcTex(),
      color: customColor ?? (heavy ? 0xffae2b : 0x4ef6ff),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const arc = new THREE.Mesh(geom, mat);
    arc.userData.skipNormalOutline = true;
    const pos = player.getEyePosition().addScaledVector(player.getForward(), 1.32);
    arc.position.copy(pos);
    arc.quaternion.copy(this.camera.quaternion);
    arc.rotateZ((this.swingCombo % 2 === 0 ? 1 : -1) * 0.42);
    this.scene.add(arc);

    this.burstFx.push({
      mesh: arc,
      life: 0.14,
      maxLife: 0.14,
      startScale: 0.78,
      endScale: heavy ? 1.45 : 1.25,
      startOpacity: 0.72,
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

    const ringGeo = new THREE.PlaneGeometry(radius * 2.2, radius * 2.2);
    const ringMat = new THREE.MeshBasicMaterial({
      map: getShockRingTex(),
      color,
      transparent: true,
      opacity: Math.min(opacity, 0.78),
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.userData.skipNormalOutline = true;

    const mist = createPainterlyPuffCloud([
      [0, 0.18, 0, radius * 0.9, color],
      [-radius * 0.5, 0.24, radius * 0.3, radius * 0.65, 0xf8f3eb],
      [radius * 0.5, 0.22, -radius * 0.25, radius * 0.65, 0xf8f3eb],
    ]);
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
