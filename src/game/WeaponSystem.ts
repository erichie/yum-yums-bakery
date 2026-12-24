import * as THREE from 'three';
import { createStylizedMaterial } from '../engine/SpiderVerseShader';
import { AudioEngine } from '../engine/AudioEngine';
import { PhysicsWorld, DynamicBodyRecord } from '../engine/PhysicsWorld';
import { InputManager } from '../engine/InputManager';
import { PlayerController } from './PlayerController';
import { WeaponModels, WeaponRig } from './WeaponModels';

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
    name: "CHEF'S KNIFE (ARC-CLIP)",
    shortName: 'KNIFE',
    slot: 1,
    magSize: 0,
    fireRate: 0.34,
    reloadTime: 0.75,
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
    name: 'PASTRY PIPING BAG (CRYO-MOD)',
    shortName: 'PIPING BAG',
    slot: 2,
    magSize: 24,
    fireRate: 0.145,
    reloadTime: 1.45,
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
    name: 'CRÈME BRÛLÉE TORCH (LENS-MOD)',
    shortName: 'TORCH',
    slot: 3,
    magSize: 36,
    fireRate: 0.095,
    reloadTime: 1.55,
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
    name: 'FLOUR SIFTER (PULSE-MOD)',
    shortName: 'SIFTER',
    slot: 4,
    magSize: 6,
    fireRate: 0.72,
    reloadTime: 1.8,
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

/**
 * Articulated First-Person Weapon System
 * Drives 2nd-order Destiny spring inertia, moving bolts/valves/cranks/pumps/gauges,
 * and full 4-stage mechanical reload choreography with left & right chef hands!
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
  private fireCooldown = 0;
  private boltKick = 0;
  private pumpAnim = 0;
  private crankSpin = 0;
  private torchSpinBoost = 0;
  private swingAnim = 0;
  private swingCombo = 0;

  // 2nd-order spring physics for authentic Destiny weapon weight, sway & recoil!
  private recoilPosZ = 0;
  private recoilVelZ = 0;
  private recoilPitch = 0;
  private recoilPitchVel = 0;
  private swayX = 0;
  private swayY = 0;
  private airDropPos = 0;
  private airDropVel = 0;
  private bobTimer = 0;
  private muzzleLightTimer = 0;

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

    // Dedicated soft first-person viewmodel fill light so wooden handles, copper collars,
    // embossed sifter markings, and butane labels stay crisp even in moody horror corridors!
    const vmFill = new THREE.PointLight(0xfff0dd, 1.55, 2.6, 1.2);
    vmFill.position.set(-0.35, 0.28, -0.22);
    this.camera.add(vmFill);

    this.mountRig('knife', WeaponModels.createChefKnifeSword(), new THREE.Vector3(0.28, -0.24, -0.52));
    this.mountRig('frosting', WeaponModels.createFrostingCannon(), new THREE.Vector3(0.28, -0.23, -0.55));
    this.mountRig('torch', WeaponModels.createCremeBruleeTorch(), new THREE.Vector3(0.29, -0.23, -0.54));
    this.mountRig('shotgun', WeaponModels.createFlourShotgun(), new THREE.Vector3(0.3, -0.23, -0.56));
  }

  private mountRig(id: WeaponId, rig: WeaponRig, pos: THREE.Vector3): void {
    rig.group.position.copy(pos);
    rig.group.visible = false;
    this.root.add(rig.group);
    this.rigs.set(id, rig);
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
    this.hideAllModels();
    const rig = this.rigs.get(id);
    if (rig) {
      rig.group.visible = true;
      this.resetRigParts(id, rig);
    }
    this.recoilPitch = -0.52;
    this.recoilPitchVel = 3.2;
    this.airDropPos = -0.12;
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
    if (id === 'frosting') {
      p.magazine?.position.set(0, 0.05, -0.29);
      p.magazine?.rotation.set(0, 0, 0);
      p.bagBody?.scale.set(1, 1, 1);
      p.bolt?.position.set(-0.098, 0.075, -0.32);
      p.leftHand.position.set(-0.092, -0.02, -0.11);
      p.leftHand.rotation.set(0.1, 0.25, 0.45);
    } else if (id === 'torch') {
      p.magazine?.position.set(0, -0.155, 0.02);
      p.magazine?.rotation.set(0, 0, 0);
      p.leftHand.visible = false;
    } else if (id === 'shotgun') {
      p.hopperLid?.rotation.set(0, 0, 0);
      if (p.magazine) {
        p.magazine.visible = false;
        p.magazine.position.set(-0.04, 0.38, -0.18);
        p.magazine.rotation.set(0, 0, 0);
      }
      p.pump?.position.set(0, -0.088, -0.24);
      p.leftHand.position.set(-0.068, -0.105, -0.23);
      p.leftHand.rotation.set(0.08, 0.2, 0.52);
    } else if (id === 'knife') {
      p.leftHand.visible = false;
    }
  }

  private updateDiegeticGauge(id: WeaponId): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    const spec = WEAPON_SPECS[id];
    const ratio = spec.magSize > 0 ? Math.max(0.04, this.ammo[id] / spec.magSize) : 1.0;

    if (id === 'frosting') {
      rig.gauge.scale.set(1, ratio, 1);
      (rig.gauge.material as THREE.MeshStandardMaterial).emissive.setHex(ratio < 0.25 ? 0xff2e55 : 0xd62474);
      // Piping bag visibly deflates as buttercream empties!
      if (rig.parts.bagBody) {
        const plump = 0.68 + ratio * 0.32;
        rig.parts.bagBody.scale.set(plump, plump, 1.0);
      }
      if (rig.parts.needle) {
        rig.parts.needle.rotation.z = THREE.MathUtils.lerp(2.0, -2.0, ratio);
      }
    } else if (id === 'torch') {
      rig.gauge.scale.set(1, 1, ratio);
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.25 ? 0xff2e55 : 0xffae2b);
    } else if (id === 'shotgun') {
      rig.gauge.scale.set(ratio, 1, 1);
      (rig.gauge.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.34 ? 0xff2e55 : 0xfff3d6);
      rig.parts.shellPips?.forEach((pip, idx) => {
        const active = idx < this.ammo.shotgun;
        const m = pip.material as THREE.MeshStandardMaterial;
        m.emissiveIntensity = active ? 0.55 : 0.02;
        m.color.setHex(active ? 0xffd24d : 0x3b3847);
      });
    }
  }

  public startReload(): void {
    if (!this.currentId || this.isReloading) return;
    const spec = WEAPON_SPECS[this.currentId];
    if (!spec.isMelee && this.ammo[this.currentId] >= spec.magSize) return;
    this.isReloading = true;
    this.reloadTimer = spec.reloadTime;
    this.reloadDuration = spec.reloadTime;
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
    this.crankSpin = Math.max(0, this.crankSpin - dt * 2.2);

    // Animate current weapon rig & all moving mechanical sub-parts!
    if (this.currentId) {
      const rig = this.rigs.get(this.currentId)!;
      const vm = rig.group;
      const parts = rig.parts;

      const horizSpeed = Math.hypot(player.velocity.x, player.velocity.z);
      if (player.isGrounded && horizSpeed > 1) {
        this.bobTimer += dt * horizSpeed * 1.48;
      }

      const weight =
        this.currentId === 'shotgun' ? 1.45 : this.currentId === 'torch' ? 1.15 : this.currentId === 'frosting' ? 1.0 : 0.72;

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
      this.recoilPitchVel += (-rStiff * this.recoilPitch - rDamp * this.recoilPitchVel) * dt;
      this.recoilPitch += this.recoilPitchVel * dt;

      const hipX = this.currentId === 'knife' ? 0.28 : this.currentId === 'shotgun' ? 0.31 : 0.28;
      const hipY = this.currentId === 'knife' ? -0.23 : -0.23;
      const hipZ = this.currentId === 'knife' ? -0.52 : -0.55;
      const adsX = 0.0;
      const adsY = this.currentId === 'frosting' ? -0.18 : -0.172;
      const adsZ = -0.38;

      const baseX = THREE.MathUtils.lerp(hipX, adsX, this.adsBlend);
      const baseY = THREE.MathUtils.lerp(hipY, adsY, this.adsBlend);
      const baseZ = THREE.MathUtils.lerp(hipZ, adsZ, this.adsBlend);

      const bobAmp = (1 - this.adsBlend * 0.82) * (player.isSprinting ? 1.55 : 1.0);
      const bobX = Math.cos(this.bobTimer * 0.5) * 0.02 * bobAmp;
      const bobY = Math.abs(Math.sin(this.bobTimer)) * 0.022 * bobAmp;

      // === FULL ARTICULATED 4-STAGE MECHANICAL RELOAD ANIMATIONS ===
      let reloadOffY = 0;
      let reloadTiltX = 0;
      let reloadTiltZ = 0;
      let reloadSpinY = 0;

      if (this.isReloading) {
        const p = THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.1, this.reloadDuration), 0, 1);

        if (this.currentId === 'frosting') {
          // PASTRY PIPING BAG RELOAD:
          // Stage 1: Left hand twists & pulls deflated empty piping bag off the plastic coupler!
          // Stage 2: Left hand brings up a fresh plump striped piping bag & twists it onto the coupler!
          // Stage 3: Left hand snaps the tiny alien cryo-CO2 pressurizer clip -> PSI dial bounces!
          const cant = Math.sin(Math.min(1, p / 0.85) * Math.PI);
          reloadTiltZ = -0.48 * cant;
          reloadTiltX = 0.12 * cant;
          reloadOffY = -0.03 * cant;

          if (parts.magazine && parts.bolt) {
            if (p < 0.36) {
              const t = p / 0.36;
              parts.magazine.position.set(0, 0.05 - t * 0.25, -0.29 + t * 0.14);
              parts.magazine.rotation.z = t * Math.PI * 1.4;
              parts.leftHand.position.set(-0.08, -0.02 - t * 0.22, -0.09 + t * 0.1);
            } else if (p < 0.72) {
              const t = (p - 0.36) / 0.36;
              parts.magazine.position.set(0, 0.05 - (1 - t) * 0.25, -0.29 + (1 - t) * 0.14);
              parts.magazine.rotation.z = (1 - t) * Math.PI * 1.4;
              parts.leftHand.position.set(-0.08, -0.02 - (1 - t) * 0.22, -0.09 + (1 - t) * 0.1);
              if (parts.bagBody) parts.bagBody.scale.set(1, 1, 1);
              if (t > 0.8) rig.gauge.scale.set(1, 1, 1);
            } else if (p < 0.92) {
              const t = (p - 0.72) / 0.2;
              const snap = Math.sin(t * Math.PI);
              parts.magazine.position.set(0, 0.05, -0.29);
              parts.magazine.rotation.z = 0;
              parts.bolt.position.z = -0.32 + snap * 0.045;
              parts.leftHand.position.set(-0.1, 0.05, -0.3 + snap * 0.04);
            } else {
              this.resetRigParts('frosting', rig);
            }
          }
        } else if (this.currentId === 'torch') {
          const cant = Math.sin(Math.min(1, p / 0.88) * Math.PI);
          reloadTiltZ = -0.42 * cant;
          reloadTiltX = 0.22 * cant;
          reloadOffY = 0.04 * cant; // Lift slightly so canister swap is cleanly framed above bottom HUD!
          if (parts.magazine && parts.wheel) {
            parts.leftHand.visible = true;
            if (p < 0.36) {
              const t = p / 0.36;
              parts.magazine.position.set(0, -0.155 - t * 0.24, 0.02);
              parts.magazine.rotation.y = t * Math.PI * 1.6;
              parts.leftHand.position.set(-0.04, -0.18 - t * 0.22, 0.04);
            } else if (p < 0.7) {
              const t = (p - 0.36) / 0.34;
              parts.magazine.position.set(0, -0.155 - (1 - t) * 0.24, 0.02);
              parts.magazine.rotation.y = (1 - t) * Math.PI * 1.6;
              parts.leftHand.position.set(-0.04, -0.18 - (1 - t) * 0.22, 0.04);
            } else if (p < 0.92) {
              const t = (p - 0.7) / 0.22;
              parts.magazine.position.set(0, -0.155, 0.02);
              parts.magazine.rotation.y = 0;
              parts.wheel.rotation.x = t * Math.PI * 4;
              parts.leftHand.position.set(-0.09, 0.1, 0.02);
              this.torchSpinBoost = 1.0;
            } else {
              this.resetRigParts('torch', rig);
            }
          }
        } else if (this.currentId === 'shotgun') {
          const cant = Math.sin(Math.min(1, p / 0.86) * Math.PI);
          reloadTiltZ = 0.22 * cant;
          reloadOffY = -0.05 * cant;
          if (parts.hopperLid && parts.magazine && parts.pump && parts.crank) {
            if (p < 0.2) {
              const t = p / 0.2;
              parts.hopperLid.rotation.x = t * 1.5;
              parts.leftHand.position.set(-0.06, 0.16 + t * 0.08, -0.16);
            } else if (p < 0.62) {
              const t = (p - 0.2) / 0.42;
              parts.hopperLid.rotation.x = 1.5;
              parts.magazine.visible = true;
              // Folded "PASTRY FLOUR" paper sack hovers cleanly ABOVE the open lid and tilts to pour (zero clipping!)
              const pourTilt = Math.sin(t * Math.PI) * 1.15;
              parts.magazine.position.set(-0.06, 0.34 - Math.sin(t * Math.PI) * 0.03, -0.18);
              parts.magazine.rotation.set(0, 0.45, -pourTilt);
              parts.leftHand.position.set(-0.12, 0.31, -0.18);
            } else if (p < 0.74) {
              const t = (p - 0.62) / 0.12;
              parts.magazine.visible = false;
              parts.hopperLid.rotation.x = (1 - t) * 1.5;
              parts.leftHand.position.set(-0.06, 0.18, -0.16);
            } else if (p < 0.94) {
              const t = (p - 0.74) / 0.2;
              const rack = Math.sin(t * Math.PI);
              parts.hopperLid.rotation.x = 0;
              parts.pump.position.z = -0.24 + rack * 0.13;
              parts.leftHand.position.set(-0.068, -0.105, -0.23 + rack * 0.13);
              parts.crank.rotation.x += dt * 24;
              if (parts.agitator) parts.agitator.rotation.z += dt * 26;
            } else {
              this.resetRigParts('shotgun', rig);
            }
          }
        } else if (this.currentId === 'knife') {
          reloadSpinY = p * Math.PI * 2;
          reloadOffY = Math.sin(p * Math.PI) * 0.06;
        }
      } else {
        if (this.currentId === 'frosting') {
          if (parts.bolt) {
            parts.bolt.position.z = -0.32 + this.boltKick * 0.035;
          }
          if (parts.bagBody) {
            const ratio = Math.max(0.04, this.ammo.frosting / WEAPON_SPECS.frosting.magSize);
            const plump = 0.68 + ratio * 0.32;
            const squish = this.boltKick * 0.16;
            parts.bagBody.scale.set(plump + squish * 0.6, plump - squish, 1.0 - squish * 0.3);
            parts.leftHand.position.x = -0.092 + squish * 0.12;
          }
        }
        if (this.currentId === 'shotgun' && parts.pump && parts.crank) {
          if (this.pumpAnim > 0) {
            this.pumpAnim = Math.max(0, this.pumpAnim - dt * 3.8);
            const p = Math.sin(this.pumpAnim * Math.PI);
            parts.pump.position.z = -0.24 + p * 0.13;
            parts.leftHand.position.z = -0.23 + p * 0.13;
          }
          if (this.crankSpin > 0) {
            parts.crank.rotation.x += dt * 20 * this.crankSpin;
            if (parts.agitator) parts.agitator.rotation.z += dt * 22 * this.crankSpin;
          }
        }
      }

      // 3-Hit Directional Chef Knife Combo Arc!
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
          slashX = -s * 0.42;
          slashRotZ = s * 1.35;
          slashRotY = s * 0.95;
        } else if (comboStep === 1) {
          slashX = s * 0.25 - 0.15 * s;
          slashRotZ = -s * 1.2;
          slashRotY = -s * 0.8;
        } else {
          slashY = -s * 0.22;
          slashRotX = -s * 1.45;
        }
      }

      const slideCantZ = player.isSliding ? 0.46 : 0;
      const slideOffsetX = player.isSliding ? -0.05 : 0;
      const sprintRotY = player.isSprinting && !this.isAds && !player.isSliding && !this.isReloading ? 0.38 : 0;
      const sprintRotX = player.isSprinting && !this.isAds && !player.isSliding && !this.isReloading ? -0.22 : 0;
      const sprintRotZ = player.isSprinting && !this.isAds && !player.isSliding && !this.isReloading ? 0.14 : 0;

      vm.position.x = baseX + bobX + this.swayX + slashX + slideOffsetX;
      vm.position.y = baseY - bobY + this.swayY + this.airDropPos + reloadOffY + slashY;
      vm.position.z = baseZ + this.recoilPosZ;

      // Hero 3/4 FPS showcase angles per bakery tool (fades cleanly to 0 when ADS!)
      const idleScale = 1 - this.adsBlend;
      const baseRotX = (this.currentId === 'knife' ? -0.42 : 0) * idleScale;
      const baseRotY =
        (this.currentId === 'knife'
          ? 0.44
          : this.currentId === 'shotgun'
            ? 0.28
            : this.currentId === 'frosting'
              ? 0.22
              : 0.2) * idleScale;
      const baseRotZ = (this.currentId === 'knife' ? 0.36 : 0) * idleScale;

      vm.rotation.x = baseRotX + this.recoilPitch + sprintRotX + reloadTiltX + slashRotX;
      vm.rotation.y = baseRotY + sprintRotY + slashRotY + reloadSpinY - this.swayX * 2.2;
      vm.rotation.z = baseRotZ + sprintRotZ + slideCantZ + reloadTiltZ + slashRotZ;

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
