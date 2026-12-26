import * as THREE from 'three';
import { createStylizedMaterial } from '../engine/SpiderVerseShader';
import { AudioEngine } from '../engine/AudioEngine';
import { PhysicsWorld, DynamicBodyRecord } from '../engine/PhysicsWorld';
import { InputManager } from '../engine/InputManager';
import { PlayerController } from './PlayerController';
import {
  applyHandPose,
  HandPose,
  WeaponModels,
  WeaponRig,
} from './WeaponModels';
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
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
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
  maxSleeveZ: number;
  hipPos: [number, number, number];
  adsPos: [number, number, number];
  hipRot: [number, number, number];
  adsRot: [number, number, number];
  maxAdsRecoilZ: number;
}

const WEAPON_ANIM_CONFIG: Record<WeaponId, WeaponAnimConfig> = {
  knife: {
    weight: 0.72,
    maxSleeveZ: 0.289,
    hipPos: [0.27, -0.21, -0.52],
    adsPos: [0.0, -0.17, -0.43],
    hipRot: [-0.44, 0.52, 0.34],
    adsRot: [0, 0, 0],
    maxAdsRecoilZ: 0.05,
  },
  frosting: {
    weight: 1.0,
    maxSleeveZ: 0.292,
    hipPos: [0.25, -0.21, -0.52],
    adsPos: [0.105, -0.155, -0.445],
    hipRot: [0, 0.56, 0],
    adsRot: [0.03, 0.22, 0.08],
    maxAdsRecoilZ: 0.055,
  },
  torch: {
    weight: 1.15,
    maxSleeveZ: 0.253,
    hipPos: [0.25, -0.21, -0.52],
    adsPos: [0.0, -0.135, -0.43],
    hipRot: [0, 0.42, 0],
    adsRot: [0, 0, 0],
    maxAdsRecoilZ: 0.075,
  },
  shotgun: {
    weight: 1.45,
    maxSleeveZ: 0.267,
    hipPos: [0.26, -0.2, -0.49],
    adsPos: [0.05, -0.138, -0.445],
    hipRot: [0, 0.36, 0],
    adsRot: [0, 0, 0],
    maxAdsRecoilZ: 0.055,
  },
  waffle: {
    weight: 1.35,
    maxSleeveZ: 0.26,
    hipPos: [-0.22, -0.15, -0.44],
    adsPos: [-0.01, -0.07, -0.37],
    hipRot: [0.06, -0.68, 0.08],
    adsRot: [0.0, 0.0, 0.0],
    maxAdsRecoilZ: 0.05,
  },
  steam: {
    weight: 1.05,
    maxSleeveZ: 0.26,
    hipPos: [0.24, -0.19, -0.48],
    adsPos: [0.08, -0.14, -0.42],
    hipRot: [0.02, 0.36, 0],
    adsRot: [0, 0.14, 0],
    maxAdsRecoilZ: 0.055,
  },
  boomerang: {
    weight: 0.78,
    maxSleeveZ: 0.26,
    hipPos: [0.26, -0.18, -0.48],
    adsPos: [0.14, -0.14, -0.43],
    hipRot: [0.1, -0.42, -0.32],
    adsRot: [0.04, -0.18, -0.12],
    maxAdsRecoilZ: 0.05,
  },
  mixer: {
    weight: 0.95,
    maxSleeveZ: 0.26,
    hipPos: [0.24, -0.2, -0.48],
    adsPos: [0.0, -0.14, -0.42],
    hipRot: [0.02, 0.36, 0],
    adsRot: [0, 0, 0],
    maxAdsRecoilZ: 0.05,
  },
  cookie: {
    weight: 1.12,
    maxSleeveZ: 0.26,
    hipPos: [0.24, -0.19, -0.48],
    adsPos: [0.0, -0.13, -0.42],
    hipRot: [0.02, 0.32, 0],
    adsRot: [0, 0, 0],
    maxAdsRecoilZ: 0.06,
  },
  siphon: {
    weight: 1.18,
    maxSleeveZ: 0.26,
    hipPos: [0.25, -0.18, -0.46],
    adsPos: [0.06, -0.12, -0.4],
    hipRot: [0.04, 0.34, 0],
    adsRot: [0, 0.1, 0],
    maxAdsRecoilZ: 0.065,
  },
  rollingpin: {
    weight: 1.42,
    maxSleeveZ: 0.26,
    hipPos: [0.06, -0.21, -0.48],
    adsPos: [0.0, -0.17, -0.42],
    hipRot: [-0.18, 0.14, 0.16],
    adsRot: [0, 0, 0],
    maxAdsRecoilZ: 0.05,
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
  private bareHandsGroup: THREE.Group;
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
  private fireCooldown = 0;
  private boltKick = 0;
  private pumpAnim = 0;
  private crankSpin = 0;
  private torchSpinBoost = 0;
  private torchTriggerAnim = 0;
  private swingAnim = 0;
  private swingCombo = 0;
  private isHeavySwing = false;
  private equipProgress = 1.0;

  // Extended weapon mechanical states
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

  // 2nd-order spring physics for authentic Destiny weapon weight, sway & recoil!
  private recoilPosZ = 0;
  private recoilVelZ = 0;
  private recoilPitch = 0;
  private recoilPitchVel = 0;
  private swayX = 0;
  private swayY = 0;
  private strafeTilt = 0;
  private sprintBlend = 0;
  private slideBlend = 0;
  private airDropPos = 0;
  private airDropVel = 0;
  private bobTimer = 0;
  private muzzleLightTimer = 0;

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

    this.muzzleLight = new THREE.PointLight(0xffae2b, 0, 9);
    this.muzzleLight.position.set(0.18, -0.1, -0.9);
    this.camera.add(this.muzzleLight);

    // Dramatic warm-left / cool-right chiaroscuro viewmodel lighting (strong sculpted form shadows on hands & cuffs, zero white blowout!)
    const vmKey = new THREE.PointLight(0xffd4a3, 1.15, 2.8, 1.35);
    vmKey.position.set(-0.55, 0.38, -0.12);
    this.camera.add(vmKey);

    const vmRim = new THREE.PointLight(0x7cb0e6, 0.85, 2.6, 1.35);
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
    this.bareHandsGroup = WeaponModels.createBareChefHands();
    this.bareHandsGroup.visible = true;
    this.root.add(this.bareHandsGroup);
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
    p.hopperLid?.position.set(0, 0.025, -0.295);
    p.hopperLid?.rotation.set(0, 0, 0);
    if (p.deflectorArcs) {
      for (const arc of p.deflectorArcs) arc.visible = false;
    }
    if (p.flourPour) {
      p.flourPour.visible = false;
      p.flourPour.position.set(-0.025, 0.155, -0.14);
      p.flourPour.rotation.set(0, 0, 0);
      p.flourPour.scale.set(1, 1, 1);
    }

    if (id === 'frosting') {
      p.magazine?.position.set(0, 0, 0);
      p.magazine?.rotation.set(0, 0, 0);
      p.bagBody?.scale.set(1, 1, 1);
      p.bolt?.position.set(-0.045, 0.018, -0.31);
    } else if (id === 'torch') {
      p.magazine?.position.set(0, -0.12, 0);
      p.magazine?.rotation.set(0, 0, 0);
    } else if (id === 'shotgun') {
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
      p.magazine?.position.set(0.056, 0.058, -0.01);
      p.magazine?.rotation.set(0, 0, 0);
      if (p.needle) p.needle.rotation.z = 1.4;
    } else if (id === 'boomerang') {
      if (p.bladePivot) {
        p.bladePivot.position.set(0, -0.02, 0.02);
        p.bladePivot.rotation.set(0, 0, 0);
        p.bladePivot.visible = this.boomerangs.length === 0;
      }
    } else if (id === 'mixer') {
      p.magazine?.position.set(0, 0.015, 0.125);
      p.magazine?.rotation.set(-0.52, 0, 0);
      p.bolt?.position.set(0, 0.114, -0.02);
    } else if (id === 'cookie') {
      p.magazine?.position.set(0, 0.025, -0.28);
      p.magazine?.rotation.set(0, 0, 0);
      p.bolt?.position.set(0, 0.025, 0.09);
    } else if (id === 'siphon') {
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
      rig.gauge.scale.set(1, Math.max(0.08, ratio), 1);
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

  public startReload(): void {
    if (!this.currentId || this.isReloading) return;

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
    this.reloadStartRatio = spec.magSize > 0 ? Math.max(0.04, this.ammo[this.currentId] / spec.magSize) : 1.0;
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

  public spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number, radius = 0.028): void {
    const dist = Math.max(0.05, start.distanceTo(end));
    const geom = new THREE.CylinderGeometry(radius, radius, dist, 6);
    geom.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.11, maxLife: 0.11 });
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
      fx.mesh.geometry.dispose();
      (fx.mesh.material as THREE.Material).dispose();
    }
    this.burstFx = [];
  }

  public update(dt: number, input: InputManager, player: PlayerController, allowCombat: boolean): void {
    // Update active tracers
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

    // Update active transient burst FX (slash arcs, shockwaves, cryo-foam puffs)
    for (let i = this.burstFx.length - 1; i >= 0; i--) {
      const fx = this.burstFx[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        (fx.mesh.material as THREE.Material).dispose();
        this.burstFx.splice(i, 1);
      } else {
        const t = 1 - fx.life / fx.maxLife;
        fx.mesh.scale.setScalar(THREE.MathUtils.lerp(fx.startScale, fx.endScale, t));
        (fx.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * fx.startOpacity;
      }
    }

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

    // Update active Pie Server Boomerangs
    this.updateBoomerangs(dt, player);

    // Update active Whipped Cream Siphon canisters
    this.updateSiphonCanisters(dt, player);

    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      this.muzzleLight.intensity = Math.max(0, (this.muzzleLightTimer / 0.07) * 5.2);
    } else {
      this.muzzleLight.intensity = 0;
    }

    // Continuous idle mechanical flourishes
    const torchRig = this.rigs.get('torch');
    if (torchRig?.parts.flame) {
      const pulse = 0.9 + Math.sin(performance.now() * 0.045) * 0.2;
      const jetLen = pulse * (1.0 + this.torchSpinBoost * 1.9);
      const jetWid = pulse * (1.0 + this.torchSpinBoost * 0.45);
      torchRig.parts.flame.scale.set(jetWid, jetWid, jetLen);
    }
    if (torchRig?.parts.spinCore) {
      this.torchSpinBoost = Math.max(0, this.torchSpinBoost - dt * 2.5);
      torchRig.parts.spinCore.rotation.z += dt * (2.5 + this.torchSpinBoost * 16);
    }
    const knifeRig = this.rigs.get('knife');
    if (knifeRig?.parts.spinCore) {
      knifeRig.parts.spinCore.rotation.y += dt * (player.superActiveTimer > 0 ? 12 : 3.5);
      knifeRig.parts.spinCore.rotation.x += dt * 1.8;
    }
    const mixerRig = this.rigs.get('mixer');
    if (mixerRig) {
      this.mixerSpinBoost = Math.max(0, this.mixerSpinBoost - dt * 2.8);
      const rpm = 3.0 + this.mixerSpinBoost * 34.0;
      if (mixerRig.parts.agitator) mixerRig.parts.agitator.rotation.z += dt * rpm;
      if (mixerRig.parts.spinCore) mixerRig.parts.spinCore.rotation.z -= dt * rpm;
    }
    const boomRig = this.rigs.get('boomerang');
    if (boomRig?.parts.gyroRing) {
      boomRig.parts.gyroRing.rotation.z -= dt * (this.boomerangs.length > 0 ? 4.0 : 14.0);
    }

    // Gentle breathing & stride idle for Bare Baking Hands when no weapon is equipped
    if (this.currentId === null) {
      this.bareHandsGroup.visible = true;
      const t = performance.now() * 0.0022;
      const moveSpeed = Math.hypot(player.velocity.x, player.velocity.z);
      const bob = moveSpeed > 0.4 && player.isGrounded ? Math.sin(t * 4.5) * 0.012 : 0;
      this.bareHandsGroup.position.set(Math.sin(t * 0.8) * 0.005, Math.sin(t * 1.4) * 0.006 + bob, 0);
    } else {
      this.bareHandsGroup.visible = false;
    }

    if (!allowCombat || !input.isGameplayActive()) {
      this.isAds = false;
      this.shieldBlocking = false;
      this.shieldParryTimer = 0;
      this.wasWaffleGuardHeld = false;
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

    if (this.fireCooldown > 0) this.fireCooldown -= dt;

    // Reload timer completion
    if (this.isReloading && this.currentId) {
      this.reloadTimer -= dt * (player.superActiveTimer > 0 ? 2.1 : 1.0);
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const spec = WEAPON_SPECS[this.currentId];
        if (!spec.isMelee) {
          this.ammo[this.currentId] = spec.magSize;
        }
        const rig = this.rigs.get(this.currentId);
        if (rig) this.resetRigParts(this.currentId, rig);
        this.updateDiegeticGauge(this.currentId);
      }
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
          // Pressing LMB while boomerang is airborne recalls it if not already returning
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

    this.crosshairBloom = Math.max(0, this.crosshairBloom - dt * 3.8);
    this.boltKick = Math.max(0, this.boltKick - dt * 9.5);
    this.pumpAnim = Math.max(0, this.pumpAnim - dt * 3.8);
    this.crankSpin = Math.max(0, this.crankSpin - dt * 2.2);
    this.torchTriggerAnim = Math.max(0, this.torchTriggerAnim - dt * 11.0);
    this.shieldBashAnim = Math.max(0, this.shieldBashAnim - dt * 4.5);
    this.shieldParryFlash = Math.max(0, this.shieldParryFlash - dt * 3.8);
    this.steamValveAnim = Math.max(0, this.steamValveAnim - dt * 5.2);
    this.cookieTriggerAnim = Math.max(0, this.cookieTriggerAnim - dt * 6.5);
    this.siphonLeverAnim = Math.max(0, this.siphonLeverAnim - dt * 5.0);
    this.pinSlamAnim = Math.max(0, this.pinSlamAnim - dt * 3.4);
    this.boomerangThrowAnim = Math.max(0, this.boomerangThrowAnim - dt * 4.6);
    this.boomerangCatchAnim = Math.max(0, this.boomerangCatchAnim - dt * 4.2);
    this.equipProgress = Math.min(1, this.equipProgress + dt / 0.22);

    this.animateCurrentRig(dt, player);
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
    const maxAllowedRecoilZ = THREE.MathUtils.lerp(0.075, cfg.maxAdsRecoilZ, this.adsBlend);
    this.recoilPosZ = THREE.MathUtils.clamp(this.recoilPosZ, -0.04, maxAllowedRecoilZ);

    this.recoilPitchVel += (-rStiff * this.recoilPitch - rDamp * this.recoilPitchVel) * dt;
    this.recoilPitch += this.recoilPitchVel * dt;
    this.recoilPitch = THREE.MathUtils.clamp(this.recoilPitch, -0.55, 0.2);

    const baseX = THREE.MathUtils.lerp(cfg.hipPos[0], cfg.adsPos[0], this.adsBlend);
    const baseY = THREE.MathUtils.lerp(cfg.hipPos[1], cfg.adsPos[1], this.adsBlend);
    const baseZ = THREE.MathUtils.lerp(cfg.hipPos[2], cfg.adsPos[2], this.adsBlend);

    const bobAmp = (1 - this.adsBlend * 0.82) * (1 + this.sprintBlend * 0.55);
    const bobX = Math.cos(this.bobTimer * 0.5) * 0.02 * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobTimer)) * 0.022 * bobAmp;

    const nowSec = performance.now() * 0.001;
    const breathScale = 1 - this.adsBlend * 0.7;
    const breathY = Math.sin(nowSec * 1.9) * 0.0035 * breathScale;
    const breathPitch = Math.cos(nowSec * 1.9) * 0.006 * breathScale;

    const drawEase = 1 - Math.pow(1 - this.equipProgress, 3);
    const equipDropY = -0.14 * (1 - drawEase);
    const equipPitch = -0.26 * (1 - drawEase) + Math.sin(this.equipProgress * Math.PI) * 0.055;

    const defRight = parts.defaultPoses?.right;
    const defLeft = parts.defaultPoses?.left;
    if (defRight && defLeft) {
      if (!this.poseRightOut) this.poseRightOut = cloneHandPose(defRight);
      else copyHandPose(this.poseRightOut, defRight);
      if (!this.poseLeftOut) this.poseLeftOut = cloneHandPose(defLeft);
      else copyHandPose(this.poseLeftOut, defLeft);
      if (!this.poseTmpA) this.poseTmpA = cloneHandPose(defLeft);

      const fingerBreath = Math.sin(nowSec * 1.9) * 0.022 * breathScale;
      for (let i = 0; i < 4; i++) {
        this.poseRightOut.fingers[i].mcpCurl += fingerBreath;
        this.poseRightOut.fingers[i].pipCurl += fingerBreath * 1.2;
        this.poseLeftOut.fingers[i].mcpCurl += fingerBreath;
        this.poseLeftOut.fingers[i].pipCurl += fingerBreath * 1.2;
      }
    }

    let reloadOffY = 0;
    let reloadOffZ = 0;
    let reloadTiltX = 0;
    let reloadTiltY = 0;
    let reloadTiltZ = 0;

    if (this.isReloading) {
      const p = THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.1, this.reloadDuration), 0, 1);

      if (this.currentId === 'knife') {
        const cantEnv =
          p < 0.2 ? smoothstep(p / 0.2) : p < 0.85 ? 1.0 : 1.0 - smoothstep((p - 0.85) / 0.15);
        reloadTiltZ = 0.34 * cantEnv;
        reloadTiltX = 0.16 * cantEnv;
        reloadOffY = 0.025 * cantEnv;

        if (parts.bladePivot) {
          if (p >= 0.45 && p <= 0.85) {
            const tFlip = smoothstep((p - 0.45) / 0.4);
            parts.bladePivot.rotation.set(0, tFlip * Math.PI * 2, Math.sin(tFlip * Math.PI) * 0.16);
            parts.bladePivot.position.set(0, -0.08 + Math.sin(tFlip * Math.PI) * 0.035, 0.05);
          } else {
            parts.bladePivot.rotation.set(0, 0, 0);
            parts.bladePivot.position.set(0, -0.08, 0.05);
          }
        }

        if (this.poseRightOut && this.poseLeftOut && defRight && defLeft) {
          const relaxEnv =
            p < 0.45 ? 0 : p < 0.55 ? smoothstep((p - 0.45) / 0.1) : p < 0.82 ? 1 : 1 - smoothstep((p - 0.82) / 0.18);
          if (relaxEnv > 0) {
            for (let i = 0; i < 4; i++) {
              this.poseRightOut.fingers[i].mcpCurl *= 1 - 0.36 * relaxEnv;
              this.poseRightOut.fingers[i].pipCurl *= 1 - 0.38 * relaxEnv;
              this.poseRightOut.fingers[i].dipCurl *= 1 - 0.3 * relaxEnv;
            }
            this.poseRightOut.wristPitch = (defRight.wristPitch ?? 0) - 0.12 * relaxEnv;
          }

          if (p < 0.5) {
            this.poseLeftOut.visible = true;
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl = 0.28;
              this.poseLeftOut.fingers[i].pipCurl = 0.34;
              this.poseLeftOut.fingers[i].dipCurl = 0.18;
            }
            this.poseLeftOut.thumb.cmcPitch = 0.32;
            this.poseLeftOut.thumb.cmcOppose = 0.22;

            if (p < 0.14) {
              const t = smoothstep(p / 0.14);
              this.poseLeftOut.pos = [
                THREE.MathUtils.lerp(-0.18, -0.068, t),
                THREE.MathUtils.lerp(-0.14, 0.025, t),
                THREE.MathUtils.lerp(0.05, 0.09, t),
              ];
              this.poseLeftOut.rot = [
                THREE.MathUtils.lerp(0.16, 0.12, t),
                THREE.MathUtils.lerp(0.2, -0.68, t),
                THREE.MathUtils.lerp(1.3, 1.44, t),
              ];
            } else if (p < 0.36) {
              const t = smoothstep((p - 0.14) / 0.22);
              this.poseLeftOut.pos = [
                THREE.MathUtils.lerp(-0.068, -0.062, t),
                THREE.MathUtils.lerp(0.025, 0.18, t),
                THREE.MathUtils.lerp(0.09, 0.07, t),
              ];
              this.poseLeftOut.rot = [0.12, -0.68, 1.44];
            } else {
              const t = smoothstep((p - 0.36) / 0.14);
              this.poseLeftOut.pos = [
                THREE.MathUtils.lerp(-0.062, -0.19, t),
                THREE.MathUtils.lerp(0.18, -0.17, t),
                THREE.MathUtils.lerp(0.07, 0.02, t),
              ];
              this.poseLeftOut.rot = [
                THREE.MathUtils.lerp(0.12, 0.18, t),
                THREE.MathUtils.lerp(-0.68, 0.35, t),
                THREE.MathUtils.lerp(1.44, 1.25, t),
              ];
            }
          } else {
            this.poseLeftOut.visible = false;
          }
        }
      } else if (this.currentId === 'frosting') {
        const cantEnv =
          p < 0.16 ? smoothstep(p / 0.16) : p < 0.86 ? 1.0 : 1.0 - smoothstep((p - 0.86) / 0.14);
        reloadTiltZ = -0.32 * cantEnv;
        reloadTiltX = 0.08 * cantEnv;
        reloadTiltY = -0.14 * cantEnv;
        reloadOffY = -0.02 * cantEnv;

        if (parts.magazine && parts.bolt) {
          if (p < 0.38) {
            const t = smoothstep(p / 0.38);
            parts.magazine.position.set(t * 0.065, -t * 0.2, t * 0.09);
            parts.magazine.rotation.z = -t * Math.PI * 1.1;
            parts.bolt.position.set(-0.045, 0.018, -0.31);

            if (this.poseLeftOut && defLeft) {
              const hold = smoothstep(Math.min(1, p / 0.12));
              this.poseLeftOut.pos = [
                THREE.MathUtils.lerp(defLeft.pos[0], -0.064, hold),
                THREE.MathUtils.lerp(defLeft.pos[1], -0.018, hold),
                THREE.MathUtils.lerp(defLeft.pos[2], -0.165, hold),
              ];
              this.poseLeftOut.rot = [defLeft.rot[0], defLeft.rot[1] + 0.06 * hold, defLeft.rot[2]];
              for (let i = 0; i < 4; i++) {
                this.poseLeftOut.fingers[i].mcpCurl += 0.1 * hold;
                this.poseLeftOut.fingers[i].pipCurl += 0.08 * hold;
              }
            }
            if (this.poseRightOut && defRight) {
              this.poseRightOut.pos = [
                defRight.pos[0] + t * 0.065,
                defRight.pos[1] - t * 0.2,
                defRight.pos[2] + t * 0.09,
              ];
              this.poseRightOut.rot = [defRight.rot[0], defRight.rot[1], defRight.rot[2] - t * 0.34];
              for (let i = 0; i < 4; i++) {
                this.poseRightOut.fingers[i].mcpCurl += 0.1;
                this.poseRightOut.fingers[i].pipCurl += 0.08;
              }
            }
          } else if (p < 0.76) {
            const t = smoothstep((p - 0.38) / 0.38);
            parts.magazine.position.set((1 - t) * 0.065, -(1 - t) * 0.2, (1 - t) * 0.09);
            parts.magazine.rotation.z = -(1 - t) * Math.PI * 1.1;
            parts.bolt.position.set(-0.045, 0.018, -0.31);

            const restoreRatio = THREE.MathUtils.lerp(this.reloadStartRatio, 1.0, smoothstep((t - 0.15) / 0.7));
            rig.gauge.scale.set(restoreRatio * 0.45 + 0.55, restoreRatio * 0.45 + 0.55, Math.max(0.15, restoreRatio));
            if (parts.bagBody) {
              const plump = 0.74 + restoreRatio * 0.26;
              parts.bagBody.scale.set(plump, plump, 1.0);
            }

            if (this.poseLeftOut && defLeft) {
              this.poseLeftOut.pos = [-0.064, -0.018, -0.165];
              this.poseLeftOut.rot = [defLeft.rot[0], defLeft.rot[1] + 0.06, defLeft.rot[2]];
              for (let i = 0; i < 4; i++) {
                this.poseLeftOut.fingers[i].mcpCurl += 0.1;
                this.poseLeftOut.fingers[i].pipCurl += 0.08;
              }
            }
            if (this.poseRightOut && defRight) {
              this.poseRightOut.pos = [
                defRight.pos[0] + (1 - t) * 0.065,
                defRight.pos[1] - (1 - t) * 0.2,
                defRight.pos[2] + (1 - t) * 0.09,
              ];
              this.poseRightOut.rot = [defRight.rot[0], defRight.rot[1], defRight.rot[2] - (1 - t) * 0.34];
              for (let i = 0; i < 4; i++) {
                this.poseRightOut.fingers[i].mcpCurl += 0.1;
                this.poseRightOut.fingers[i].pipCurl += 0.08;
              }
            }
          } else if (p < 0.9) {
            const t = (p - 0.76) / 0.14;
            const snap = Math.sin(t * Math.PI);
            parts.magazine.position.set(0, 0, 0);
            parts.magazine.rotation.set(0, 0, 0);
            rig.gauge.scale.set(1, 1, 1);
            parts.bagBody?.scale.set(1, 1, 1);
            parts.bolt.position.set(-0.045 - snap * 0.014, 0.018, -0.31 + snap * 0.022);

            if (this.poseLeftOut && defLeft) {
              const reach = t < 0.35 ? smoothstep(t / 0.35) : 1.0;
              this.poseLeftOut.pos = [
                THREE.MathUtils.lerp(-0.064, -0.072, reach) + snap * 0.01,
                THREE.MathUtils.lerp(-0.018, -0.004, reach),
                THREE.MathUtils.lerp(-0.165, -0.242, reach) + snap * 0.016,
              ];
              this.poseLeftOut.rot = [
                THREE.MathUtils.lerp(defLeft.rot[0], 0.12, reach),
                THREE.MathUtils.lerp(defLeft.rot[1] + 0.06, 0.28, reach),
                THREE.MathUtils.lerp(defLeft.rot[2], 1.38, reach),
              ];
              this.poseLeftOut.fingers[0].mcpCurl += 0.16 * reach;
              this.poseLeftOut.fingers[0].pipCurl += 0.18 * reach;
              this.poseLeftOut.thumb.cmcPitch += 0.14 * reach;
            }
          } else {
            const settle = smoothstep((p - 0.9) / 0.1);
            parts.magazine.position.set(0, 0, 0);
            parts.magazine.rotation.set(0, 0, 0);
            parts.bolt.position.set(-0.045, 0.018, -0.31);
            rig.gauge.scale.set(1, 1, 1);
            parts.bagBody?.scale.set(1, 1, 1);

            if (this.poseLeftOut && defLeft && this.poseTmpA) {
              copyHandPose(this.poseTmpA, defLeft);
              this.poseTmpA.pos = [-0.072, -0.004, -0.242];
              this.poseTmpA.rot = [0.12, 0.28, 1.38];
              lerpHandPose(this.poseLeftOut, this.poseTmpA, defLeft, settle);
            }
          }
        }
      } else if (this.currentId === 'torch') {
        const cantEnv =
          p < 0.15 ? smoothstep(p / 0.15) : p < 0.88 ? 1.0 : 1.0 - smoothstep((p - 0.88) / 0.12);
        const wheelStageEnv =
          p < 0.64
            ? 0
            : p < 0.72
              ? smoothstep((p - 0.64) / 0.08)
              : p < 0.88
                ? 1.0
                : 1.0 - smoothstep((p - 0.88) / 0.12);
        reloadTiltZ = -0.34 * cantEnv;
        reloadTiltX = 0.16 * cantEnv;
        reloadTiltY = -0.24 * wheelStageEnv;
        reloadOffY = 0.04 * cantEnv;

        if (parts.magazine && parts.wheel && this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = p < 0.985;

          if (p < 0.34) {
            const t = smoothstep(p / 0.34);
            const enter = smoothstep(Math.min(1, p / 0.1));
            parts.magazine.position.set(0, -0.12 - t * 0.24, 0);
            parts.magazine.rotation.y = t * Math.PI * 1.6;
            parts.wheel.rotation.x = 0;

            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(-0.085, -0.058, enter),
              THREE.MathUtils.lerp(-0.24, -0.155, enter) - t * 0.22,
              THREE.MathUtils.lerp(0.045, 0.032, enter),
            ];
            this.poseLeftOut.rot = [0.12, 0.28 - t * 0.12, 1.62];
          } else if (p < 0.68) {
            const t = smoothstep((p - 0.34) / 0.34);
            parts.magazine.position.set(0, -0.12 - (1 - t) * 0.24, 0);
            parts.magazine.rotation.y = (1 - t) * Math.PI * 1.6;
            parts.wheel.rotation.x = 0;

            this.poseLeftOut.pos = [-0.058, -0.155 - (1 - t) * 0.22, 0.032];
            this.poseLeftOut.rot = [0.12, 0.28 - (1 - t) * 0.12, 1.62];
          } else if (p < 0.88) {
            const t = (p - 0.68) / 0.2;
            const moveToWheel = smoothstep(Math.min(1, t / 0.25));
            parts.magazine.position.set(0, -0.12, 0);
            parts.magazine.rotation.y = 0;
            parts.wheel.rotation.x = smoothstep(Math.max(0, (t - 0.15) / 0.85)) * Math.PI * 4;
            this.torchSpinBoost = 1.0;

            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(-0.058, -0.066, moveToWheel),
              THREE.MathUtils.lerp(-0.155, 0.054, moveToWheel),
              THREE.MathUtils.lerp(0.032, 0.072, moveToWheel),
            ];
            this.poseLeftOut.rot = [
              THREE.MathUtils.lerp(0.12, 0.08, moveToWheel),
              THREE.MathUtils.lerp(0.28, 0.16, moveToWheel),
              THREE.MathUtils.lerp(1.62, 1.34, moveToWheel),
            ];
            this.poseLeftOut.fingers[0].mcpCurl = 0.66;
            this.poseLeftOut.fingers[0].pipCurl = 0.82;
            this.poseLeftOut.thumb.cmcPitch = 0.4;
          } else {
            const settle = smoothstep((p - 0.88) / 0.12);
            parts.magazine.position.set(0, -0.12, 0);
            parts.magazine.rotation.y = 0;
            parts.wheel.rotation.x = 0;

            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(-0.066, -0.095, settle),
              THREE.MathUtils.lerp(0.054, -0.275, settle),
              THREE.MathUtils.lerp(0.072, 0.042, settle),
            ];
            this.poseLeftOut.rot = [
              THREE.MathUtils.lerp(0.08, 0.12, settle),
              THREE.MathUtils.lerp(0.16, 0.28, settle),
              THREE.MathUtils.lerp(1.34, 1.62, settle),
            ];
          }
        }
      } else if (this.currentId === 'shotgun') {
        const cantEnv =
          p < 0.18 ? smoothstep(p / 0.18) : p < 0.88 ? 1.0 : 1.0 - smoothstep((p - 0.88) / 0.12);
        reloadTiltX = 0.24 * cantEnv;

        if (parts.magazine && parts.crank && this.poseLeftOut && defLeft) {
          this.poseLeftOut.visible = p < 0.985;

          if (p < 0.2) {
            const t = smoothstep(p / 0.2);
            parts.crank.rotation.x = THREE.MathUtils.lerp(parts.crank.rotation.x % (Math.PI * 2), 0, Math.min(1, dt * 10));
            parts.magazine.visible = true;
            parts.magazine.position.set(
              THREE.MathUtils.lerp(-0.15, -0.115, t),
              THREE.MathUtils.lerp(0.14, 0.23, t),
              -0.12
            );
            parts.magazine.rotation.set(0, -0.22, 0);
            if (parts.flourPour) {
              parts.flourPour.visible = false;
              parts.flourPour.position.set(-0.032, 0.145, -0.125);
              parts.flourPour.rotation.set(0, 0, 0.12);
            }

            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(-0.21, -0.185, t),
              THREE.MathUtils.lerp(-0.08, 0.21, t),
              THREE.MathUtils.lerp(-0.06, -0.05, t),
            ];
            this.poseLeftOut.rot = [0.1, 0.16, 1.48];
          } else if (p < 0.62) {
            const t = (p - 0.2) / 0.42;
            parts.crank.rotation.x = THREE.MathUtils.lerp(parts.crank.rotation.x % (Math.PI * 2), 0, Math.min(1, dt * 10));
            const pourEnv = Math.sin(t * Math.PI);
            const pourTilt = pourEnv * 1.08;
            parts.magazine.visible = true;
            parts.magazine.position.set(-0.115, 0.23 - pourEnv * 0.02, -0.12);
            parts.magazine.rotation.set(0, -0.22, -pourTilt);

            if (parts.flourPour) {
              parts.flourPour.visible = pourEnv > 0.16;
              parts.flourPour.position.set(-0.032, 0.148, -0.122);
              parts.flourPour.rotation.set(0, 0, 0.14);
              const s = 0.72 + pourEnv * 0.35;
              parts.flourPour.scale.set(s, 0.7 + pourEnv * 0.38, s);
            }

            if (parts.flourMound) {
              const fill = smoothstep((t - 0.12) / 0.82);
              const level = THREE.MathUtils.lerp(this.reloadStartRatio, 1.0, fill);
              parts.flourMound.position.y = THREE.MathUtils.lerp(0.005, 0.065, level);
              parts.flourMound.scale.set(1.0, THREE.MathUtils.lerp(0.16, 0.44, level), 1.0);
            }

            this.poseLeftOut.pos = [-0.185 - pourEnv * 0.012, 0.21 - pourEnv * 0.018, -0.05];
            this.poseLeftOut.rot = [0.1, 0.16, 1.48 - pourTilt * 0.42];
          } else if (p < 0.9) {
            const t = (p - 0.62) / 0.28;
            if (parts.flourPour) parts.flourPour.visible = false;

            if (t < 0.24) {
              const exitT = smoothstep(t / 0.24);
              parts.magazine.visible = true;
              parts.magazine.position.set(-0.115 - exitT * 0.09, 0.23 + exitT * 0.14, -0.12);
              parts.magazine.rotation.set(0, -0.22, 0);
            } else {
              parts.magazine.visible = false;
            }

            if (parts.flourMound) {
              parts.flourMound.position.y = 0.065;
              parts.flourMound.scale.set(1.0, 0.44, 1.0);
            }

            const spinProgress = smoothstep(THREE.MathUtils.clamp((t - 0.12) / 0.88, 0, 1));
            const crankTheta = spinProgress * Math.PI * 4;
            parts.crank.rotation.x = crankTheta;
            if (parts.agitator) parts.agitator.rotation.y = crankTheta;

            const sy = 0.005 + 0.07 * Math.cos(crankTheta);
            const sz = 0.07 * Math.sin(crankTheta);
            const knobX = -0.148;
            const knobY = -0.04 + sy * Math.cos(0.26) - sz * Math.sin(0.26);
            const knobZ = -0.14 + sy * Math.sin(0.26) + sz * Math.cos(0.26);

            const targetHandX = knobX - 0.032;
            const targetHandY = knobY - 0.008;
            const targetHandZ = knobZ + 0.058;

            const reachKnob = smoothstep(Math.min(1, t / 0.18));
            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(-0.185, targetHandX, reachKnob),
              THREE.MathUtils.lerp(0.21, targetHandY, reachKnob),
              THREE.MathUtils.lerp(-0.05, targetHandZ, reachKnob),
            ];
            this.poseLeftOut.rot = [
              THREE.MathUtils.lerp(0.1, 0.08, reachKnob),
              THREE.MathUtils.lerp(0.16, 0.24, reachKnob),
              THREE.MathUtils.lerp(1.48, 1.52, reachKnob),
            ];
            for (let i = 0; i < 4; i++) {
              this.poseLeftOut.fingers[i].mcpCurl = 0.85;
              this.poseLeftOut.fingers[i].pipCurl = 1.05;
              this.poseLeftOut.fingers[i].dipCurl = 0.72;
            }
            this.poseLeftOut.thumb.cmcPitch = 0.4;
          } else {
            const settle = smoothstep((p - 0.9) / 0.1);
            parts.magazine.visible = false;
            if (parts.flourPour) parts.flourPour.visible = false;
            parts.crank.rotation.x = 0;
            if (parts.agitator) parts.agitator.rotation.y = 0;

            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(-0.18, -0.14, settle),
              THREE.MathUtils.lerp(0.024, -0.26, settle),
              THREE.MathUtils.lerp(-0.063, -0.04, settle),
            ];
            this.poseLeftOut.rot = [
              THREE.MathUtils.lerp(0.08, 0.14, settle),
              THREE.MathUtils.lerp(0.24, 0.3, settle),
              THREE.MathUtils.lerp(1.52, 1.5, settle),
            ];
          }
        }
      } else if (this.currentId === 'waffle') {
        // Waffle Iron Shield Vent / Capacitor Reset (1.10s): clamshell cracks open 28° to vent heat!
        const ventEnv = Math.sin(p * Math.PI);
        reloadTiltY = 0.35 * ventEnv;
        reloadTiltX = -0.22 * ventEnv;
        if (parts.clamshellPivot) {
          parts.clamshellPivot.rotation.x = -0.49 * ventEnv; // ~28° open!
        }
        if (parts.lowerHandle) {
          parts.lowerHandle.rotation.x = 0.14 * ventEnv;
        }
        if (parts.shellPips) {
          const pop = smoothstep(p);
          parts.shellPips.forEach((pip, i) => {
            const mat = pip.material as THREE.MeshBasicMaterial;
            if (pop > (i + 1) / 5) mat.color.setHex(0x2cf4e6);
          });
        }
      } else if (this.currentId === 'steam') {
        // Espresso Steam Wand (1.25s): close valve -> drop & replace teal condenser vial -> open pressure
        const cantEnv = p < 0.15 ? smoothstep(p / 0.15) : p < 0.85 ? 1.0 : 1.0 - smoothstep((p - 0.85) / 0.15);
        reloadTiltZ = 0.28 * cantEnv;
        reloadTiltY = -0.25 * cantEnv;
        if (parts.valveKnob) {
          parts.valveKnob.rotation.x = p < 0.25 ? -1.4 * (1 - p / 0.25) : 0;
        }
        if (parts.magazine) {
          if (p < 0.48) {
            const t = smoothstep(p / 0.48);
            parts.magazine.position.set(0.056 + t * 0.04, 0.058 - t * 0.16, -0.01);
            parts.magazine.rotation.z = -t * 0.5;
          } else if (p < 0.88) {
            const t = smoothstep((p - 0.48) / 0.4);
            parts.magazine.position.set(0.056 + (1 - t) * 0.04, 0.058 - (1 - t) * 0.16, -0.01);
            parts.magazine.rotation.z = -(1 - t) * 0.5;
            rig.gauge.scale.set(1, THREE.MathUtils.lerp(this.reloadStartRatio, 1, t), 1);
          } else {
            parts.magazine.position.set(0.056, 0.058, -0.01);
            parts.magazine.rotation.set(0, 0, 0);
          }
        }
        if (parts.needle) {
          parts.needle.rotation.z = THREE.MathUtils.lerp(1.8, -1.6, p);
        }
      } else if (this.currentId === 'boomerang') {
        // Gyro spin flourish (0.55s)
        const env = Math.sin(p * Math.PI);
        reloadTiltZ = 0.26 * env;
        if (parts.bladePivot && parts.bladePivot.visible) {
          parts.bladePivot.rotation.y = smoothstep(p) * Math.PI * 2;
        }
      } else if (this.currentId === 'mixer') {
        // Retro Hand Mixer (1.25s): pull rear cyan battery clip back & slam fresh cell in
        const cantEnv = p < 0.18 ? smoothstep(p / 0.18) : p < 0.88 ? 1.0 : 1.0 - smoothstep((p - 0.88) / 0.12);
        reloadTiltY = -0.35 * cantEnv;
        reloadTiltX = 0.16 * cantEnv;
        if (parts.magazine) {
          if (p < 0.42) {
            const t = smoothstep(p / 0.42);
            parts.magazine.position.set(0, 0.015 - t * 0.14, 0.125 + t * 0.14);
          } else if (p < 0.85) {
            const t = smoothstep((p - 0.42) / 0.43);
            parts.magazine.position.set(0, 0.015 - (1 - t) * 0.14, 0.125 + (1 - t) * 0.14);
            rig.gauge.scale.set(1, THREE.MathUtils.lerp(this.reloadStartRatio, 1, t), 1);
          } else {
            parts.magazine.position.set(0, 0.015, 0.125);
          }
        }
      } else if (this.currentId === 'cookie') {
        // Cookie Press (1.40s): unscrew front die cap -> pull plunger rod back -> insert fresh dough stack -> re-cap
        const cantEnv = p < 0.16 ? smoothstep(p / 0.16) : p < 0.88 ? 1.0 : 1.0 - smoothstep((p - 0.88) / 0.12);
        reloadTiltZ = 0.25 * cantEnv;
        reloadTiltY = -0.22 * cantEnv;
        if (parts.hopperLid) {
          if (p < 0.28) {
            const t = smoothstep(p / 0.28);
            parts.hopperLid.position.set(-t * 0.08, 0.025 - t * 0.12, -0.295 - t * 0.05);
            parts.hopperLid.rotation.z = t * Math.PI * 1.2;
          } else if (p > 0.68) {
            const t = smoothstep((p - 0.68) / 0.26);
            parts.hopperLid.position.set(-(1 - t) * 0.08, 0.025 - (1 - t) * 0.12, -0.295 - (1 - t) * 0.05);
            parts.hopperLid.rotation.z = (1 - t) * Math.PI * 1.2;
          }
        }
        if (parts.bolt) {
          const pullBack = p < 0.5 ? smoothstep(p / 0.5) : 1.0;
          parts.bolt.position.z = THREE.MathUtils.lerp(-0.04, 0.11, pullBack);
        }
        if (parts.magazine && p >= 0.3 && p <= 0.72) {
          const t = smoothstep((p - 0.3) / 0.42);
          rig.gauge.scale.set(1, 1, THREE.MathUtils.lerp(this.reloadStartRatio, 1, t));
          parts.magazine.position.set(0, 0.025 + (1 - t) * 0.12, -0.28 - (1 - t) * 0.08);
        } else if (parts.magazine && p > 0.72) {
          parts.magazine.position.set(0, 0.025, -0.28);
          rig.gauge.scale.set(1, 1, 1);
        }
      } else if (this.currentId === 'siphon') {
        // Whipped Cream Siphon (1.50s): twist out side cryo cartridge -> slam in fresh N2O cell
        const cantEnv = p < 0.16 ? smoothstep(p / 0.16) : p < 0.88 ? 1.0 : 1.0 - smoothstep((p - 0.88) / 0.12);
        reloadTiltZ = -0.26 * cantEnv;
        reloadTiltY = 0.24 * cantEnv;
        if (parts.magazine) {
          if (p < 0.42) {
            const t = smoothstep(p / 0.42);
            parts.magazine.position.set(-0.048 - t * 0.09, 0.052 - t * 0.15, -0.01);
            parts.magazine.rotation.y = t * Math.PI * 1.5;
          } else if (p < 0.86) {
            const t = smoothstep((p - 0.42) / 0.44);
            parts.magazine.position.set(-0.048 - (1 - t) * 0.09, 0.052 - (1 - t) * 0.15, -0.01);
            parts.magazine.rotation.y = (1 - t) * Math.PI * 1.5;
            rig.gauge.scale.set(1, THREE.MathUtils.lerp(this.reloadStartRatio, 1, t), 1);
          } else {
            parts.magazine.position.set(-0.048, 0.052, -0.01);
            parts.magazine.rotation.set(0, 0, 0.72);
          }
        }
      } else if (this.currentId === 'rollingpin') {
        // Rolling Pin (0.85s): spin maple barrel fast & flare collar fins briefly
        const env = Math.sin(p * Math.PI);
        reloadOffY = 0.04 * env;
        if (parts.spinCore) {
          parts.spinCore.rotation.x += dt * 24;
        }
        if (parts.shellPips) {
          for (const fin of parts.shellPips) {
            const ang = (fin.userData.baseAngle as number) ?? 0;
            const r = 0.058 + 0.012 * env;
            fin.position.set(0, Math.cos(ang) * r, Math.sin(ang) * r);
            fin.rotation.z = 0.31 * env;
          }
        }
      }
    } else {
      // Non-reloading ADS, Firing, Guard, and Mechanical Part Updates
      if (this.currentId === 'frosting') {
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
            this.poseRightOut.thumb.cmcPitch += 0.08 * tf;
          }
        }
      } else if (this.currentId === 'shotgun') {
        if (parts.crank && this.crankSpin > 0) {
          parts.crank.rotation.x += dt * 22 * this.crankSpin;
          if (parts.agitator) parts.agitator.rotation.y += dt * 22 * this.crankSpin;
        }
        if (parts.trigger) parts.trigger.rotation.x = -0.28 * this.pumpAnim;
        if (this.poseRightOut && this.poseLeftOut && defLeft) {
          if (this.adsBlend > 0.04) {
            this.poseLeftOut.visible = true;
            const tBrace = smoothstep(THREE.MathUtils.clamp((this.adsBlend - 0.08) / 0.65, 0, 1));
            this.poseLeftOut.pos = [
              THREE.MathUtils.lerp(-0.13, -0.122, tBrace),
              THREE.MathUtils.lerp(-0.22, -0.072, tBrace),
              THREE.MathUtils.lerp(-0.07, -0.082, tBrace),
            ];
            this.poseLeftOut.rot = [
              THREE.MathUtils.lerp(defLeft.rot[0], 0.14, tBrace),
              THREE.MathUtils.lerp(defLeft.rot[1], 0.28, tBrace),
              THREE.MathUtils.lerp(defLeft.rot[2], 1.5, tBrace),
            ];
          } else {
            this.poseLeftOut.visible = false;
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
        // Waffle Iron Shield: bash punch + perimeter emitter extension + clamshell vent flash
        if (this.shieldBashAnim > 0) {
          const bash = Math.sin(this.shieldBashAnim * Math.PI);
          reloadOffZ = this.shieldBashAnim > 0.68 ? 0.06 : -0.22 * bash;
          reloadTiltY = -0.28 * bash;
          if (parts.lowerHandle) parts.lowerHandle.rotation.x = Math.sin(this.shieldBashAnim * Math.PI * 2) * 0.14;
        }
        if (parts.clamshellPivot) {
          parts.clamshellPivot.rotation.x = -0.35 * this.shieldParryFlash;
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
        if (parts.valveKnob) {
          parts.valveKnob.rotation.x = -1.5 * this.steamValveAnim;
        }
        if (parts.wandBallJoint) {
          const vib = this.steamValveAnim * 0.025;
          parts.wandBallJoint.rotation.x = Math.sin(nowSec * 52) * vib;
          parts.wandBallJoint.rotation.z = Math.cos(nowSec * 46) * vib;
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
          // Poised open-palm catch stance while blade is airborne!
          for (let i = 0; i < 4; i++) {
            this.poseRightOut.fingers[i].mcpCurl = 0.22;
            this.poseRightOut.fingers[i].pipCurl = 0.24;
            this.poseRightOut.fingers[i].splay = 0.14;
          }
          this.poseRightOut.thumb.mcpCurl = 0.15;
          this.poseRightOut.thumb.ipCurl = 0.12;
        }
      } else if (this.currentId === 'mixer') {
        if (parts.bolt) {
          parts.bolt.position.z = -0.02 - this.mixerSpinBoost * 0.028;
        }
      } else if (this.currentId === 'cookie') {
        if (parts.trigger) {
          parts.trigger.rotation.x = -0.28 * this.cookieTriggerAnim;
        }
        if (parts.spinCore) {
          parts.spinCore.rotation.x = -this.cookieTriggerAnim * 0.65;
        }
        if (this.poseRightOut && this.cookieTriggerAnim > 0.01) {
          this.poseRightOut.fingers[0].mcpCurl += 0.24 * this.cookieTriggerAnim;
          this.poseRightOut.fingers[0].pipCurl += 0.3 * this.cookieTriggerAnim;
        }
      } else if (this.currentId === 'siphon') {
        if (parts.trigger) {
          parts.trigger.rotation.x = 0.24 * this.siphonLeverAnim;
        }
        if (this.poseRightOut && this.siphonLeverAnim > 0.01) {
          this.poseRightOut.thumb.cmcPitch += 0.24 * this.siphonLeverAnim;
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

    // Directional Melee Combo Arc (Knife & Rolling Pin!)
    let slashX = 0;
    let slashY = 0;
    let slashRotZ = 0;
    let slashRotY = 0;
    let slashRotX = 0;
    if (this.swingAnim > 0) {
      this.swingAnim = Math.max(0, this.swingAnim - dt * (this.currentId === 'rollingpin' ? 3.6 : 4.8));
      const s = Math.sin(this.swingAnim * Math.PI);
      if (this.currentId === 'rollingpin' && this.isHeavySwing) {
        // Two-handed overhead Gravity Slam!
        slashY = s * 0.14 - (1 - this.swingAnim) * 0.08;
        slashRotX = -s * 1.15;
      } else {
        const comboStep = this.swingCombo % 3;
        if (comboStep === 0) {
          slashX = -s * 0.24;
          slashY = s * 0.04;
          slashRotZ = s * 1.15;
          slashRotY = s * 0.72;
        } else if (comboStep === 1) {
          slashX = s * 0.08;
          slashY = s * 0.03;
          slashRotZ = -s * 1.05;
          slashRotY = -s * 0.65;
        } else {
          slashY = -s * 0.14;
          slashRotX = -s * 1.25;
        }
      }

      if (this.currentId === 'knife' && this.poseRightOut && this.poseLeftOut && !this.isReloading) {
        for (let i = 0; i < 4; i++) {
          this.poseRightOut.fingers[i].mcpCurl += 0.14 * s;
          this.poseRightOut.fingers[i].pipCurl += 0.16 * s;
        }
        this.poseRightOut.thumb.ipCurl += 0.12 * s;
        this.poseRightOut.wristPitch = (this.poseRightOut.wristPitch ?? 0) - 0.16 * s;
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

    vm.position.x = baseX + bobX + this.swayX + slashX + slideOffsetX;
    vm.position.y = baseY - bobY + this.swayY + this.airDropPos + breathY + equipDropY + reloadOffY + slashY;
    vm.position.z = baseZ + this.recoilPosZ + reloadOffZ;

    const baseRotX = THREE.MathUtils.lerp(cfg.hipRot[0], cfg.adsRot[0], this.adsBlend);
    const baseRotY = THREE.MathUtils.lerp(cfg.hipRot[1], cfg.adsRot[1], this.adsBlend);
    const baseRotZ = THREE.MathUtils.lerp(cfg.hipRot[2], cfg.adsRot[2], this.adsBlend);
    const swayRoll = -this.swayX * 1.8;

    vm.rotation.x = baseRotX + this.recoilPitch + breathPitch + equipPitch + sprintRotX + reloadTiltX + slashRotX;
    vm.rotation.y = baseRotY + sprintRotY + reloadTiltY + slashRotY - this.swayX * 2.0;
    vm.rotation.z = baseRotZ + sprintRotZ + slideCantZ + swayRoll + this.strafeTilt + reloadTiltZ + slashRotZ;

    if (this.currentId === 'knife') {
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(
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
      this.spawnSlashArc(player, isHeavyAlt);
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
      this.spawnSlashArc(player, false, 0xffae2b);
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
        const slamPos = player.position.clone().addScaledVector(fwdXZ, 2.1);
        slamPos.y += 0.35;
        this.spawnBurstSphere(slamPos, 0xa86bff, 0.6, 5.5, 0.72, 0.34);
        this.triggerAreaAttack(slamPos, 5.5, 115 * superMult, 'rollingpin');
        this.callbacks.onComicPopup('GRAVITY SLAM!', slamPos.clone().add(new THREE.Vector3(0, 1.0, 0)), '#a86bff');
      } else {
        this.audio.playRollingPinSwing(false);
        this.spawnSlashArc(player, false, 0xa86bff);
      }
    }

    this.recoilVelZ +=
      spec.id === 'shotgun' || spec.id === 'siphon' ? 2.65 : spec.isMelee || spec.id === 'waffle' ? 0.8 : 1.05;
    this.recoilPitchVel +=
      spec.id === 'shotgun' || spec.id === 'siphon' ? 6.2 : spec.isMelee || spec.id === 'waffle' ? -2.0 : 1.95;
    this.crosshairBloom = Math.min(1.0, this.crosshairBloom + (spec.id === 'shotgun' ? 0.85 : 0.24));

    player.addRecoil(
      spec.recoilPitch * (this.isAds ? 0.62 : 1.0),
      (Math.random() - 0.5) * spec.recoilYaw,
      spec.id === 'shotgun' || spec.id === 'siphon' ? 0.18 : 0.045,
      spec.id === 'shotgun' ? 3.2 : spec.id === 'cookie' ? 1.4 : spec.id === 'frosting' ? 0.55 : 0.25
    );

    if (!spec.isMelee && spec.id !== 'waffle' && spec.id !== 'boomerang') {
      this.muzzleLight.color.setHex(spec.color);
      this.muzzleLightTimer = 0.07;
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
    const group = new THREE.Group();
    const foamMat = createStylizedMaterial({
      color: 0xdffeff,
      emissive: 0x2cf4e6,
      emissiveIntensity: 0.65,
      rimColor: 0xff5da2,
    });
    const capMat = createStylizedMaterial({ color: 0xc9262c, roughness: 0.3, metalness: 0.3 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 12), foamMat);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12), capMat);
    cap.position.y = 0.13;
    group.add(body, cap);

    const startPos = origin.clone().addScaledVector(dir, 0.72);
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
    const geom = new THREE.RingGeometry(0.45, heavy ? 1.15 : 0.82, 18, 1, -Math.PI * 0.38, Math.PI * 0.76);
    const mat = new THREE.MeshBasicMaterial({
      color: customColor ?? (heavy ? 0xffae2b : 0x2cf4e6),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const arc = new THREE.Mesh(geom, mat);
    const pos = player.getEyePosition().addScaledVector(player.getForward(), 1.15);
    arc.position.copy(pos);
    arc.quaternion.copy(this.camera.quaternion);
    arc.rotateX(Math.PI * 0.42);
    arc.rotateZ((this.swingCombo % 2 === 0 ? 1 : -1) * 0.35);
    this.scene.add(arc);

    this.burstFx.push({
      mesh: arc,
      life: 0.17,
      maxLife: 0.17,
      startScale: 1.0,
      endScale: heavy ? 2.45 : 1.85,
      startOpacity: 0.85,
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
    const geom = new THREE.SphereGeometry(radius, 16, 12);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
    });
    const sphere = new THREE.Mesh(geom, mat);
    sphere.position.copy(pos);
    this.scene.add(sphere);

    this.burstFx.push({
      mesh: sphere,
      life: duration,
      maxLife: duration,
      startScale: 1.0,
      endScale,
      startOpacity: opacity,
    });
  }
}
