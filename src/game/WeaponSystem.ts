import * as THREE from 'three';
import { createStylizedMaterial } from '../engine/SpiderVerseShader';
import { AudioEngine } from '../engine/AudioEngine';
import { PhysicsWorld, DynamicBodyRecord } from '../engine/PhysicsWorld';
import { InputManager } from '../engine/InputManager';
import { PlayerController } from './PlayerController';
import { ModelFactory } from './ModelFactory';

export type WeaponId = 'knife' | 'frosting' | 'torch' | 'shotgun';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  slot: number;
  magSize: number;
  fireRate: number; // seconds between shots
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
    name: 'CHEF KNIFE SWORD',
    shortName: 'KNIFE',
    slot: 1,
    magSize: 0,
    fireRate: 0.34,
    reloadTime: 0,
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
    name: 'FROSTING CANNON MK-IV',
    shortName: 'FROSTING',
    slot: 2,
    magSize: 24,
    fireRate: 0.145,
    reloadTime: 1.15,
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
    name: 'CRÈME BRÛLÉE TORCH',
    shortName: 'TORCH',
    slot: 3,
    magSize: 36,
    fireRate: 0.095,
    reloadTime: 1.35,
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
    name: 'FLOUR-BLAST SIFTER 12',
    shortName: 'FLOUR SG',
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

/**
 * Custom First-Person Weapon Viewmodel & Combat Rig
 * Features Dead Space-inspired 3D diegetic gauges directly mounted onto each retrofitted kitchen tool:
 * - Chef Knife Sword: glowing plasma edge charge strip
 * - Frosting Gun: translucent glass piping chamber whose pink icing level drops live with ammo!
 * - Crème Brûlée Torch: copper fuel canister emissive gauge + flickering blue-amber flame cone
 * - Flour-Blast Shotgun: pressurized flour hopper dial + live shell bar
 */
export class WeaponSystem {
  public root = new THREE.Group();
  private viewModels = new Map<WeaponId, THREE.Group>();
  private diegeticBars = new Map<WeaponId, THREE.Mesh>();
  private muzzleLight: THREE.PointLight;
  private flameTip: THREE.Object3D | null = null;
  private shotgunPump: THREE.Object3D | null = null;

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
  private pumpAnim = 0;
  private swingAnim = 0;
  private swingCombo = 0;

  // 2nd-order spring physics for authentic Destiny weapon weight, sway, and recoil kick!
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

    this.buildKnifeModel();
    this.buildFrostingGunModel();
    this.buildTorchModel();
    this.buildShotgunModel();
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
    const vm = this.viewModels.get(id);
    if (vm) vm.visible = true;
    // Heavy draw-up inertia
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
    for (const g of this.viewModels.values()) g.visible = false;
  }

  // --- Sculpted High-Craft Viewmodels with Chef Hands & 3D Diegetic Gauges ---

  private buildKnifeModel(): void {
    const { group, gauge } = ModelFactory.createChefKnifeSword();
    this.diegeticBars.set('knife', gauge);
    group.position.set(0.32, -0.26, -0.52);
    group.rotation.set(0.18, -0.22, 0.12);
    group.visible = false;
    this.root.add(group);
    this.viewModels.set('knife', group);
  }

  private buildFrostingGunModel(): void {
    const { group, gauge } = ModelFactory.createFrostingCannon();
    this.diegeticBars.set('frosting', gauge);
    group.position.set(0.28, -0.25, -0.48);
    group.visible = false;
    this.root.add(group);
    this.viewModels.set('frosting', group);
  }

  private buildTorchModel(): void {
    const { group, gauge, flame } = ModelFactory.createCremeBruleeTorch();
    this.diegeticBars.set('torch', gauge);
    this.flameTip = flame;
    group.position.set(0.28, -0.24, -0.46);
    group.visible = false;
    this.root.add(group);
    this.viewModels.set('torch', group);
  }

  private buildShotgunModel(): void {
    const { group, gauge } = ModelFactory.createFlourShotgun();
    this.diegeticBars.set('shotgun', gauge);
    // Find the rolling-pin pump child for animated rack motion between shots
    this.shotgunPump = group.children.find(
      (c) => c instanceof THREE.Mesh && c.position.y < -0.01 && c.position.z < -0.2
    ) ?? null;
    group.position.set(0.3, -0.27, -0.45);
    group.visible = false;
    this.root.add(group);
    this.viewModels.set('shotgun', group);
  }

  private updateDiegeticGauge(id: WeaponId): void {
    const bar = this.diegeticBars.get(id);
    if (!bar) return;
    const spec = WEAPON_SPECS[id];
    const ratio = spec.magSize > 0 ? Math.max(0.04, this.ammo[id] / spec.magSize) : 1.0;

    if (id === 'frosting') {
      bar.scale.set(1, ratio, 1);
      (bar.material as THREE.MeshStandardMaterial).emissive.setHex(ratio < 0.25 ? 0xff2e55 : 0xff3f91);
    } else if (id === 'torch') {
      bar.scale.set(1, 1, ratio);
      (bar.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.25 ? 0xff2e55 : 0xffae2b);
    } else if (id === 'shotgun') {
      bar.scale.set(ratio, 1, 1);
      (bar.material as THREE.MeshBasicMaterial).color.setHex(ratio < 0.34 ? 0xff2e55 : 0xfff3d6);
    }
  }

  public startReload(): void {
    if (!this.currentId || this.isReloading) return;
    const spec = WEAPON_SPECS[this.currentId];
    if (spec.isMelee || this.ammo[this.currentId] >= spec.magSize) return;
    this.isReloading = true;
    this.reloadTimer = spec.reloadTime;
    this.reloadDuration = spec.reloadTime;
    this.audio.playReload();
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

    // Update active Sourdough Grenades (swelling before yeasty detonation!)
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

    // Muzzle flash decay
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      this.muzzleLight.intensity = Math.max(0, (this.muzzleLightTimer / 0.07) * 5.5);
    } else {
      this.muzzleLight.intensity = 0;
    }

    // Flame tip flicker on Torch
    if (this.flameTip) {
      const f = 0.85 + Math.sin(performance.now() * 0.04) * 0.25;
      this.flameTip.scale.set(f, f * 1.25, f);
    }

    if (!allowCombat || !input.isGameplayActive()) {
      this.isAds = false;
      return;
    }

    // Weapon switching (1-4 & scroll wheel)
    if (input.wasPressed('Digit1')) this.equip('knife');
    if (input.wasPressed('Digit2')) this.equip('frosting');
    if (input.wasPressed('Digit3')) this.equip('torch');
    if (input.wasPressed('Digit4')) this.equip('shotgun');
    const wheel = input.consumeWheel();
    if (wheel !== 0) this.cycleWeapon(wheel > 0 ? 1 : -1);

    // Reload
    if (input.wasPressed('KeyR')) this.startReload();

    // Sourdough Grenade (Q)
    if (input.wasPressed('KeyQ')) {
      this.throwSourdoughGrenade(player);
    }

    // Fire cooldown & reload progress
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.isReloading && this.currentId) {
      this.reloadTimer -= dt * (player.superActiveTimer > 0 ? 2.2 : 1.0);
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.ammo[this.currentId] = WEAPON_SPECS[this.currentId].magSize;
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

    // Animate current weapon viewmodel (2nd-Order Spring Destiny Weight, Sway Lag, Tactical Slide Cant, Pump Rack, Multi-Stage Reload!)
    this.crosshairBloom = Math.max(0, this.crosshairBloom - dt * 3.8);

    if (this.currentId) {
      const vm = this.viewModels.get(this.currentId)!;
      const horizSpeed = Math.hypot(player.velocity.x, player.velocity.z);
      if (player.isGrounded && horizSpeed > 1) {
        this.bobTimer += dt * horizSpeed * 1.48;
      }

      // Per-weapon weight mass (Shotgun feels chunky & heavy, Knife feels crisp & agile)
      const weight =
        this.currentId === 'shotgun' ? 1.45 : this.currentId === 'torch' ? 1.15 : this.currentId === 'frosting' ? 1.0 : 0.72;

      // Smooth ADS S-curve blend
      const adsTarget = this.isAds ? 1.0 : 0.0;
      this.adsBlend = THREE.MathUtils.lerp(this.adsBlend, adsTarget, Math.min(1, dt * (15 / weight)));

      // Mouse-look rotational lag sway (iconic Destiny heavy gun feel!)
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

      // Jump / Fall / Heavy Landing vertical weapon spring inertia!
      if (player.landingImpulse > 0) {
        this.airDropVel -= player.landingImpulse * 1.35 * weight;
      }
      const airTarget = player.isGrounded ? 0 : THREE.MathUtils.clamp(-player.velocity.y * 0.006, -0.06, 0.05);
      this.airDropVel += (140 * (airTarget - this.airDropPos) - 15 * this.airDropVel) * dt;
      this.airDropPos += this.airDropVel * dt;

      // 2nd-Order Spring Recoil Recovery (snappy kick + weighty settle!)
      const rStiff = 165 / weight;
      const rDamp = 18;
      this.recoilVelZ += (-rStiff * this.recoilPosZ - rDamp * this.recoilVelZ) * dt;
      this.recoilPosZ += this.recoilVelZ * dt;
      this.recoilPitchVel += (-rStiff * this.recoilPitch - rDamp * this.recoilPitchVel) * dt;
      this.recoilPitch += this.recoilPitchVel * dt;

      const hipX = this.currentId === 'knife' ? 0.33 : 0.29;
      const hipY = -0.25;
      const hipZ = -0.49;
      const adsX = 0.0;
      const adsY = this.currentId === 'frosting' ? -0.185 : -0.172;
      const adsZ = -0.35;

      const baseX = THREE.MathUtils.lerp(hipX, adsX, this.adsBlend);
      const baseY = THREE.MathUtils.lerp(hipY, adsY, this.adsBlend);
      const baseZ = THREE.MathUtils.lerp(hipZ, adsZ, this.adsBlend);

      const bobAmp = (1 - this.adsBlend * 0.82) * (player.isSprinting ? 1.55 : 1.0);
      const bobX = Math.cos(this.bobTimer * 0.5) * 0.02 * bobAmp;
      const bobY = Math.abs(Math.sin(this.bobTimer)) * 0.022 * bobAmp;

      // Multi-stage weighted reload choreography (tilt -> dip & swap -> crisp snap-back)
      let reloadDipY = 0;
      let reloadTiltX = 0;
      let reloadTiltZ = 0;
      if (this.isReloading) {
        const progress = 1 - this.reloadTimer / Math.max(0.1, this.reloadDuration);
        const curve = Math.sin(progress * Math.PI);
        reloadDipY = -0.19 * curve;
        reloadTiltX = -0.58 * curve;
        reloadTiltZ = 0.42 * curve;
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
          // Heavy Overhead Cleaver Finisher!
          slashY = -s * 0.22;
          slashRotX = -s * 1.45;
        }
      }

      // Flour Shotgun Rolling-Pin Foregrip Pump-Action Rack!
      if (this.pumpAnim > 0 && this.shotgunPump) {
        this.pumpAnim = Math.max(0, this.pumpAnim - dt * 3.8);
        const p = Math.sin(this.pumpAnim * Math.PI);
        this.shotgunPump.position.z = -0.37 + p * 0.14;
      }

      // Destiny Tactical Slide Cant (28-degree angled badass gun tilt during slide!)
      const slideCantZ = player.isSliding ? 0.46 : 0;
      const slideOffsetX = player.isSliding ? -0.05 : 0;
      const sprintRotY = player.isSprinting && !this.isAds && !player.isSliding ? 0.38 : 0;
      const sprintRotX = player.isSprinting && !this.isAds && !player.isSliding ? -0.22 : 0;
      const sprintRotZ = player.isSprinting && !this.isAds && !player.isSliding ? 0.14 : 0;

      vm.position.x = baseX + bobX + this.swayX + slashX + slideOffsetX;
      vm.position.y = baseY - bobY + this.swayY + this.airDropPos + reloadDipY + slashY;
      vm.position.z = baseZ + this.recoilPosZ;

      vm.rotation.x =
        (this.currentId === 'knife' ? 0.18 : 0) + this.recoilPitch + sprintRotX + reloadTiltX + slashRotX;
      vm.rotation.y =
        (this.currentId === 'knife' ? -0.22 : 0) + sprintRotY + slashRotY - this.swayX * 2.2;
      vm.rotation.z =
        (this.currentId === 'knife' ? 0.12 : 0) + sprintRotZ + slideCantZ + reloadTiltZ + slashRotZ;

      if (this.currentId === 'knife') {
        const edge = this.diegeticBars.get('knife');
        if (edge) {
          (edge.material as THREE.MeshBasicMaterial).color.setHex(
            player.superActiveTimer > 0 ? 0xffae2b : 0x2cf4e6
          );
        }
      }
    }
  }

  private fireWeapon(spec: WeaponSpec, player: PlayerController, isHeavyMelee: boolean): void {
    const infinite = player.superActiveTimer > 0;
    if (!spec.isMelee && !infinite) {
      this.ammo[spec.id] = Math.max(0, this.ammo[spec.id] - 1);
      this.updateDiegeticGauge(spec.id);
    }

    // Audio & Tactile Destiny Weapon Impulse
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
    } else if (spec.id === 'torch') {
      this.audio.playTorchBurst();
    } else if (spec.id === 'shotgun') {
      this.audio.playShotgunBlast();
      this.pumpAnim = 1.0;
    }

    // 2nd-Order Spring Recoil Velocity Impulses (massive shotgun kick vs crisp rifle kick)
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

    // Auto-reload if mag empty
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
      wireframe: false,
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
