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

export type WeaponId = 'knife' | 'frosting' | 'torch' | 'shotgun';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  slot: number;
  magSize: number;
  fireRate: number;
  reloadTime: number;
  damage: number;
  range: number;
  spread: number;
  adsSpread: number;
  pellets: number;
  recoilPitch: number;
  recoilYaw: number;
  isMelee?: boolean;
  automatic?: boolean;
  color: number;
}

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  knife: {
    id: 'knife',
    name: "CHEF'S KNIFE",
    shortName: 'KNIFE',
    slot: 1,
    magSize: 0,
    fireRate: 0.34,
    reloadTime: 0.7,
    damage: 58,
    range: 3.4,
    spread: 0,
    adsSpread: 0,
    pellets: 1,
    recoilPitch: 0.025,
    recoilYaw: 0.015,
    isMelee: true,
    automatic: true,
    color: 0x2cf4e6,
  },
  frosting: {
    id: 'frosting',
    name: 'FROSTING PIPING BAG',
    shortName: 'PIPING BAG',
    slot: 2,
    magSize: 24,
    fireRate: 0.145,
    reloadTime: 1.35,
    damage: 22,
    range: 55,
    spread: 0.024,
    adsSpread: 0.006,
    pellets: 1,
    recoilPitch: 0.022,
    recoilYaw: 0.008,
    automatic: true,
    color: 0xff5da2,
  },
  torch: {
    id: 'torch',
    name: 'KITCHEN BLOWTORCH',
    shortName: 'TORCH',
    slot: 3,
    magSize: 36,
    fireRate: 0.095,
    reloadTime: 1.45,
    damage: 18,
    range: 32,
    spread: 0.018,
    adsSpread: 0.005,
    pellets: 1,
    recoilPitch: 0.014,
    recoilYaw: 0.007,
    automatic: true,
    color: 0xffae2b,
  },
  shotgun: {
    id: 'shotgun',
    name: 'FLOUR SIFTER',
    shortName: 'SIFTER',
    slot: 4,
    magSize: 6,
    fireRate: 0.68,
    reloadTime: 1.55,
    damage: 17,
    range: 24,
    spread: 0.088,
    adsSpread: 0.052,
    pellets: 8,
    recoilPitch: 0.11,
    recoilYaw: 0.032,
    automatic: false,
    color: 0xfff3d6,
  },
};

export interface ShotHitCallback {
  onWeaponFire: (
    weapon: WeaponSpec,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    isHeavyMelee: boolean
  ) => void;
  onGrenadeExplode: (pos: THREE.Vector3, radius: number, damage: number) => void;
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
};

/**
 * Articulated First-Person Weapon System
 * Drives 2nd-order Destiny spring inertia, articulated ChefHandRig finger/wrist poses,
 * trigger/squeeze/crank mechanics, and smooth non-snapping multi-stage reload choreography.
 */
export class WeaponSystem {
  public root = new THREE.Group();
  private rigs = new Map<WeaponId, WeaponRig>();
  private muzzleLight: THREE.PointLight;

  public unlocked = new Set<WeaponId>();
  public currentId: WeaponId | null = null;
  public ammo: Record<WeaponId, number> = {
    knife: 0,
    frosting: 24,
    torch: 36,
    shotgun: 6,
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

    // Clean Studio Key + Fill lights mounted to camera so Earth kitchen items ALWAYS look bright,
    // crisp, and true-to-color even in moody dark sci-fi corridors!
    const vmKey = new THREE.PointLight(0xfff7eb, 2.8, 3.0, 1.0);
    vmKey.position.set(-0.42, 0.35, -0.18);
    this.camera.add(vmKey);

    const vmRim = new THREE.PointLight(0xeef6ff, 1.35, 2.8, 1.0);
    vmRim.position.set(0.45, 0.18, -0.35);
    this.camera.add(vmRim);

    this.mountRig('knife', WeaponModels.createChefKnifeSword(), new THREE.Vector3(0.28, -0.22, -0.52));
    this.mountRig('frosting', WeaponModels.createFrostingCannon(), new THREE.Vector3(0.26, -0.21, -0.52));
    this.mountRig('torch', WeaponModels.createCremeBruleeTorch(), new THREE.Vector3(0.27, -0.21, -0.52));
    this.mountRig('shotgun', WeaponModels.createFlourShotgun(), new THREE.Vector3(0.27, -0.2, -0.5));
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
    const order: WeaponId[] = ['knife', 'frosting', 'torch', 'shotgun'].filter((w) =>
      this.unlocked.has(w as WeaponId)
    ) as WeaponId[];
    if (order.length <= 1 || !this.currentId) return;
    const idx = order.indexOf(this.currentId);
    const next = order[(idx + dir + order.length) % order.length];
    this.equip(next);
  }

  public getCurrentSpec(): WeaponSpec | null {
    return this.currentId ? WEAPON_SPECS[this.currentId] : null;
  }

  private hideAllModels(): void {
    for (const r of this.rigs.values()) r.group.visible = false;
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
        // Fluffy white flour mound inside the sifter cup drops visibly as you blast shots!
        rig.parts.flourMound.position.y = THREE.MathUtils.lerp(0.005, 0.065, ratio);
        rig.parts.flourMound.scale.set(1.0, THREE.MathUtils.lerp(0.16, 0.44, ratio), 1.0);
      }
    }
  }

  public startReload(): void {
    if (!this.currentId || this.isReloading) return;
    const spec = WEAPON_SPECS[this.currentId];
    if (!spec.isMelee && this.ammo[this.currentId] >= spec.magSize) return;
    this.isReloading = true;
    this.reloadTimer = spec.reloadTime;
    this.reloadDuration = spec.reloadTime;
    this.reloadStartRatio = spec.magSize > 0 ? Math.max(0.04, this.ammo[this.currentId] / spec.magSize) : 1.0;
    if (spec.isMelee) {
      this.audio.playKnifeSlash(true);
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

  public spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number, radius = 0.028): void {
    const dist = start.distanceTo(end);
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
    }
  }

  public clearEffects(): void {
    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
    }
    this.tracers = [];
    for (const d of this.decals) {
      this.scene.remove(d);
      d.geometry.dispose();
    }
    this.decals = [];
    for (const g of this.grenades) {
      this.scene.remove(g.mesh);
    }
    this.grenades = [];
  }

  public update(dt: number, input: InputManager, player: PlayerController, allowCombat: boolean): void {
    // Update active tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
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
        this.physics.removeDynamicBody(gr.rec);
        this.grenades.splice(i, 1);
        this.audio.playSourdoughExplosion();
        this.spawnDoughShockwave(pos);
        this.callbacks.onGrenadeExplode(pos, 6.2, 135);
        this.callbacks.onComicPopup('YEAST BOOM!', pos.clone().add(new THREE.Vector3(0, 1.0, 0)), '#ffae2b');
      }
    }

    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      this.muzzleLight.intensity = Math.max(0, (this.muzzleLightTimer / 0.07) * 5.2);
    } else {
      this.muzzleLight.intensity = 0;
    }

    // Continuous idle mechanical flourishes (Torch roaring blue-gold flame + lens, Knife arc crystal!)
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

    if (!allowCombat || !input.isGameplayActive()) {
      this.isAds = false;
      return;
    }

    // Weapon switching
    if (input.wasPressed('Digit1')) this.equip('knife');
    if (input.wasPressed('Digit2')) this.equip('frosting');
    if (input.wasPressed('Digit3')) this.equip('torch');
    if (input.wasPressed('Digit4')) this.equip('shotgun');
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
    this.isAds = Boolean(spec && !spec.isMelee && !this.isReloading && input.isMouseDown(2));

    // Fire / Slash trigger
    if (spec && !this.isReloading && this.fireCooldown <= 0) {
      const superRate = player.superActiveTimer > 0 ? 0.65 : 1.0;
      const primaryTrigger = spec.automatic ? input.isMouseDown(0) : input.wasMousePressed(0);
      const heavyMeleeTrigger = Boolean(spec.isMelee && input.wasMousePressed(2));

      if (primaryTrigger || heavyMeleeTrigger) {
        if (!spec.isMelee && this.ammo[spec.id] <= 0) {
          this.startReload();
        } else {
          this.fireWeapon(spec, player, heavyMeleeTrigger);
          this.fireCooldown = spec.fireRate * superRate * (heavyMeleeTrigger ? 1.45 : 1.0);
        }
      }
    }

    this.crosshairBloom = Math.max(0, this.crosshairBloom - dt * 3.8);
    this.boltKick = Math.max(0, this.boltKick - dt * 9.5);
    this.pumpAnim = Math.max(0, this.pumpAnim - dt * 3.8);
    this.crankSpin = Math.max(0, this.crankSpin - dt * 2.2);
    this.torchTriggerAnim = Math.max(0, this.torchTriggerAnim - dt * 11.0);
    this.equipProgress = Math.min(1, this.equipProgress + dt / 0.22);

    // Animate current weapon rig, articulated chef hands & moving mechanical sub-parts!
    if (this.currentId) {
      const rig = this.rigs.get(this.currentId)!;
      const vm = rig.group;
      const parts = rig.parts;
      const cfg = WEAPON_ANIM_CONFIG[this.currentId];
      const weight = cfg.weight;

      const horizSpeed = Math.hypot(player.velocity.x, player.velocity.z);
      if (player.isGrounded && horizSpeed > 1) {
        this.bobTimer += dt * horizSpeed * 1.48;
      }

      const adsTarget = this.isAds ? 1.0 : 0.0;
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

      // Strafe roll tilt from lateral velocity
      this.fwdScratch.copy(player.getForward());
      const strafeSpeed = player.velocity.x * -this.fwdScratch.z + player.velocity.z * this.fwdScratch.x;
      const targetStrafeTilt = THREE.MathUtils.clamp(
        -strafeSpeed * 0.0065 * (1 - this.adsBlend * 0.65),
        -0.08,
        0.08
      );
      this.strafeTilt = THREE.MathUtils.lerp(this.strafeTilt, targetStrafeTilt, Math.min(1, dt * 10));

      const sprintActive = player.isSprinting && !this.isAds && !player.isSliding && !this.isReloading ? 1 : 0;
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

      // Idle breathing & equip draw curve (§5.3)
      const nowSec = performance.now() * 0.001;
      const breathScale = 1 - this.adsBlend * 0.7;
      const breathY = Math.sin(nowSec * 1.9) * 0.0035 * breathScale;
      const breathPitch = Math.cos(nowSec * 1.9) * 0.006 * breathScale;

      const drawEase = 1 - Math.pow(1 - this.equipProgress, 3);
      const equipDropY = -0.14 * (1 - drawEase);
      const equipPitch = -0.26 * (1 - drawEase) + Math.sin(this.equipProgress * Math.PI) * 0.055;

      // Prepare target HandPose buffers from defaultPoses
      const defRight = parts.defaultPoses?.right;
      const defLeft = parts.defaultPoses?.left;
      if (defRight && defLeft) {
        if (!this.poseRightOut) this.poseRightOut = cloneHandPose(defRight);
        else copyHandPose(this.poseRightOut, defRight);
        if (!this.poseLeftOut) this.poseLeftOut = cloneHandPose(defLeft);
        else copyHandPose(this.poseLeftOut, defLeft);
        if (!this.poseTmpA) this.poseTmpA = cloneHandPose(defLeft);

        // Subtle finger breathing modulation in idle/hip
        const fingerBreath = Math.sin(nowSec * 1.9) * 0.022 * breathScale;
        for (let i = 0; i < 4; i++) {
          this.poseRightOut.fingers[i].mcpCurl += fingerBreath;
          this.poseRightOut.fingers[i].pipCurl += fingerBreath * 1.2;
          this.poseLeftOut.fingers[i].mcpCurl += fingerBreath;
          this.poseLeftOut.fingers[i].pipCurl += fingerBreath * 1.2;
        }
      }

      // === FULL ARTICULATED MULTI-STAGE NON-SNAPPING RELOADS & ACTION POSES ===
      let reloadOffY = 0;
      let reloadTiltX = 0;
      let reloadTiltY = 0;
      let reloadTiltZ = 0;

      if (this.isReloading) {
        const p = THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.1, this.reloadDuration), 0, 1);

        if (this.currentId === 'knife') {
          // Chef's Knife (0.70s): 0.00-0.45 cant & left hand blade wipe; 0.45-0.85 local bladePivot 360° flip; 0.85-1.00 smooth settle
          const cantEnv =
            p < 0.2
              ? smoothstep(p / 0.2)
              : p < 0.85
                ? 1.0
                : 1.0 - smoothstep((p - 0.85) / 0.15);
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
            // Relax right grip during 0.45..0.85 local twirl, then smoothly re-clamp over 0.85..1.00
            const relaxEnv =
              p < 0.45
                ? 0
                : p < 0.55
                  ? smoothstep((p - 0.45) / 0.1)
                  : p < 0.82
                    ? 1
                    : 1 - smoothstep((p - 0.82) / 0.18);
            if (relaxEnv > 0) {
              for (let i = 0; i < 4; i++) {
                this.poseRightOut.fingers[i].mcpCurl *= 1 - 0.36 * relaxEnv;
                this.poseRightOut.fingers[i].pipCurl *= 1 - 0.38 * relaxEnv;
                this.poseRightOut.fingers[i].dipCurl *= 1 - 0.3 * relaxEnv;
              }
              this.poseRightOut.wristPitch = (defRight.wristPitch ?? 0) - 0.12 * relaxEnv;
            }

            // Left hand visible wipe along steel blade flat (0.00..0.48)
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
          // Frosting Piping Bag (1.35s):
          // 0.00-0.38 left hand holds front coupler steady while right hand twists/pulls deflated bag down-right;
          // 0.38-0.76 right hand raises & twists fresh plump bag onto coupler;
          // 0.76-0.90 right hand holds rear tail while left hand snaps cryo-clip (bolt);
          // 0.90-1.00 smooth blend back to hipPose
          const cantEnv =
            p < 0.16
              ? smoothstep(p / 0.16)
              : p < 0.86
                ? 1.0
                : 1.0 - smoothstep((p - 0.86) / 0.14);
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

              // Left hand holds front coupler collar steady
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
              // Right hand pulls & twists deflated rear bag down-right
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

              // Fresh plump piping bag restores smoothly as it seats
              const restoreRatio = THREE.MathUtils.lerp(this.reloadStartRatio, 1.0, smoothstep((t - 0.15) / 0.7));
              rig.gauge.scale.set(
                restoreRatio * 0.45 + 0.55,
                restoreRatio * 0.45 + 0.55,
                Math.max(0.15, restoreRatio)
              );
              if (parts.bagBody) {
                const plump = 0.74 + restoreRatio * 0.26;
                parts.bagBody.scale.set(plump, plump, 1.0);
              }

              // Left hand holds front coupler steady
              if (this.poseLeftOut && defLeft) {
                this.poseLeftOut.pos = [-0.064, -0.018, -0.165];
                this.poseLeftOut.rot = [defLeft.rot[0], defLeft.rot[1] + 0.06, defLeft.rot[2]];
                for (let i = 0; i < 4; i++) {
                  this.poseLeftOut.fingers[i].mcpCurl += 0.1;
                  this.poseLeftOut.fingers[i].pipCurl += 0.08;
                }
              }
              // Right hand raises & twists fresh bag onto coupler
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
              // 0.90-1.00 smooth non-snapping blend back to hipPose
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
          // Kitchen Blowtorch (1.45s):
          // 0.00-0.34 unscrew & drop canister; 0.34-0.68 raise & twist fresh canister;
          // 0.68-0.88 angle torch & turn side flame-adjust wheel cleanly on camera-facing left side;
          // 0.88-1.00 smooth blend out
          const cantEnv =
            p < 0.15
              ? smoothstep(p / 0.15)
              : p < 0.88
                ? 1.0
                : 1.0 - smoothstep((p - 0.88) / 0.12);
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

              // Left hand clearly visible on camera-facing left side of flame-adjust wheel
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
              // 0.88-1.00 smooth drop out of frame before hiding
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
          // Flour Sifter (1.55s):
          // 0.00-0.20 level sifter & position flour sack high-left with label facing camera;
          // 0.20-0.62 pour flour stream from tilted sack mouth into cup & raise flourMound;
          // 0.62-0.90 orbit left hand with crank knob for 2 full rotations (4*PI);
          // 0.90-1.00 smooth blend out
          const cantEnv =
            p < 0.18
              ? smoothstep(p / 0.18)
              : p < 0.88
                ? 1.0
                : 1.0 - smoothstep((p - 0.88) / 0.12);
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

              // Left hand on outer-left side of sack, sleeve completely clear of cup rim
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

              // Spin crank & agitator 2 full rotations (4 * PI) cleanly
              const spinProgress = smoothstep(THREE.MathUtils.clamp((t - 0.12) / 0.88, 0, 1));
              const crankTheta = spinProgress * Math.PI * 4;
              parts.crank.rotation.x = crankTheta;
              if (parts.agitator) parts.agitator.rotation.y = crankTheta;

              // Exact rig-local crank knob orbit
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
              // 0.90-1.00 smooth non-snapping exit of left hand & sifter level return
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
        }
      } else {
        // Non-reloading ADS, Firing, and Mechanical Part Updates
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
            // ADS bracing
            if (this.adsBlend > 0.01) {
              this.poseLeftOut.pos[0] += 0.006 * this.adsBlend;
              this.poseLeftOut.pos[2] -= 0.016 * this.adsBlend;
              this.poseRightOut.pos[0] -= 0.004 * this.adsBlend;
              for (let i = 0; i < 4; i++) {
                this.poseLeftOut.fingers[i].mcpCurl += 0.07 * this.adsBlend;
                this.poseRightOut.fingers[i].mcpCurl += 0.06 * this.adsBlend;
              }
            }
            // Firing inward squeeze on piping bag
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
          if (parts.trigger) {
            parts.trigger.rotation.x = -0.34 * this.torchTriggerAnim;
          }
          if (parts.safetyLatch) {
            parts.safetyLatch.rotation.x = -0.26 * Math.max(this.torchTriggerAnim, this.adsBlend * 0.45);
          }
          if (this.poseRightOut && this.poseLeftOut && defLeft) {
            // Left hand rises cleanly to cup upper-mid butane bottle in ADS (visible above bottom HUD)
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
            // Right index finger curls onto red piezo trigger on fire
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
          if (parts.trigger) {
            parts.trigger.rotation.x = -0.28 * this.pumpAnim;
          }
          if (this.poseRightOut && this.poseLeftOut && defLeft) {
            // Left hand rises cleanly to steady lower sifter cup rim in ADS (visible above bottom HUD)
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
            // Right fingers pull squeeze-trigger bar inside D-handle on fire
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
        }
      }

      // 3-Hit Directional Chef Knife Combo Arc + Finger Clench!
      let slashX = 0;
      let slashY = 0;
      let slashRotZ = 0;
      let slashRotY = 0;
      let slashRotX = 0;
      if (this.swingAnim > 0) {
        this.swingAnim = Math.max(0, this.swingAnim - dt * 4.8);
        const s = Math.sin(this.swingAnim * Math.PI);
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

        if (this.currentId === 'knife' && this.poseRightOut && this.poseLeftOut && !this.isReloading) {
          for (let i = 0; i < 4; i++) {
            this.poseRightOut.fingers[i].mcpCurl += 0.14 * s;
            this.poseRightOut.fingers[i].pipCurl += 0.16 * s;
          }
          this.poseRightOut.thumb.ipCurl += 0.12 * s;
          this.poseRightOut.wristPitch = (this.poseRightOut.wristPitch ?? 0) - 0.16 * s;
          // Keep left hand hidden during RMB heavy lunge so cuff never points into camera
          if (this.isHeavySwing) {
            this.poseLeftOut.visible = false;
          }
        }
        if (this.swingAnim <= 0) {
          this.isHeavySwing = false;
        }
      }

      // Drive articulated hands smoothly every frame via applyHandPose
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
      vm.position.z = baseZ + this.recoilPosZ;

      // Iconic recognizable Earth-tool 3/4 side-showcase angles (fading smoothly to adsRot when ADS!)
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
  }

  private fireWeapon(spec: WeaponSpec, player: PlayerController, isHeavyMelee: boolean): void {
    const infinite = player.superActiveTimer > 0;
    if (!spec.isMelee && !infinite) {
      this.ammo[spec.id] = Math.max(0, this.ammo[spec.id] - 1);
      this.updateDiegeticGauge(spec.id);
    }

    if (spec.id === 'knife') {
      this.swingAnim = 1.0;
      this.swingCombo++;
      this.isHeavySwing = isHeavyMelee;
      this.audio.playKnifeSlash(isHeavyMelee);
      this.spawnSlashArc(player, isHeavyMelee);
      if (isHeavyMelee) {
        const fwd = player.getForward();
        player.velocity.x += fwd.x * 11.2;
        player.velocity.z += fwd.z * 11.2;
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
    }

    this.recoilVelZ += spec.id === 'shotgun' ? 2.65 : spec.isMelee ? 0.8 : 1.05;
    this.recoilPitchVel += spec.id === 'shotgun' ? 6.2 : spec.isMelee ? -2.2 : 1.95;
    this.crosshairBloom = Math.min(1.0, this.crosshairBloom + (spec.id === 'shotgun' ? 0.85 : 0.24));

    player.addRecoil(
      spec.recoilPitch * (this.isAds ? 0.62 : 1.0),
      (Math.random() - 0.5) * spec.recoilYaw,
      spec.id === 'shotgun' ? 0.18 : 0.045,
      spec.id === 'shotgun' ? 3.2 : spec.id === 'frosting' ? 0.55 : 0.25
    );

    if (!spec.isMelee) {
      this.muzzleLight.color.setHex(spec.color);
      this.muzzleLightTimer = 0.07;
    }

    const origin = player.getEyePosition();
    const baseFwd = player.getForward();
    const spread = this.isAds ? spec.adsSpread : spec.spread;

    for (let p = 0; p < spec.pellets; p++) {
      const dir = baseFwd.clone();
      if (spread > 0) {
        dir.x += (Math.random() - 0.5) * spread * 2;
        dir.y += (Math.random() - 0.5) * spread * 2;
        dir.z += (Math.random() - 0.5) * spread * 2;
        dir.normalize();
      }
      this.callbacks.onWeaponFire(spec, origin, dir, isHeavyMelee);
    }

    if (!spec.isMelee && this.ammo[spec.id] <= 0 && !infinite) {
      this.startReload();
    }
  }

  private spawnSlashArc(player: PlayerController, heavy: boolean): void {
    const geom = new THREE.RingGeometry(0.45, heavy ? 1.15 : 0.82, 18, 1, -Math.PI * 0.38, Math.PI * 0.76);
    const mat = new THREE.MeshBasicMaterial({
      color: heavy ? 0xffae2b : 0x2cf4e6,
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

    const start = performance.now();
    const anim = () => {
      const t = (performance.now() - start) / 170;
      if (t >= 1) {
        this.scene.remove(arc);
        geom.dispose();
        mat.dispose();
        return;
      }
      arc.scale.setScalar(1 + t * (heavy ? 1.45 : 0.85));
      mat.opacity = (1 - t) * 0.85;
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  private spawnDoughShockwave(pos: THREE.Vector3): void {
    const geom = new THREE.SphereGeometry(0.6, 16, 12);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd58a,
      transparent: true,
      opacity: 0.78,
    });
    const sphere = new THREE.Mesh(geom, mat);
    sphere.position.copy(pos);
    this.scene.add(sphere);

    const start = performance.now();
    const animate = () => {
      const t = (performance.now() - start) / 360;
      if (t >= 1) {
        this.scene.remove(sphere);
        geom.dispose();
        mat.dispose();
        return;
      }
      sphere.scale.setScalar(1 + t * 9.2);
      mat.opacity = (1 - t) * 0.72;
      requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }
}
