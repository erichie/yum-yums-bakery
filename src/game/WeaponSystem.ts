import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline } from '../engine/SpiderVerseShader';
import { AudioEngine } from '../engine/AudioEngine';
import { PhysicsWorld, DynamicBodyRecord } from '../engine/PhysicsWorld';
import { InputManager } from '../engine/InputManager';
import { PlayerController } from './PlayerController';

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
  private flameTip: THREE.Mesh | null = null;

  public unlocked = new Set<WeaponId>();
  public currentId: WeaponId | null = null;
  public ammo: Record<WeaponId, number> = {
    knife: 0,
    frosting: 24,
    torch: 36,
    shotgun: 6,
  };

  public isAds = false;
  public isReloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private swingAnim = 0;
  private swingCombo = 0;
  private recoilOffsetZ = 0;
  private recoilRotX = 0;
  private swayX = 0;
  private swayY = 0;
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
    this.recoilRotX = -0.35; // snappy equip raise animation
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

  // --- Procedural Stylized Viewmodels with Mounted 3D Diegetic Gauges ---

  private buildKnifeModel(): void {
    const g = new THREE.Group();
    const steelMat = createStylizedMaterial({ color: 0xd9e6f2, metalness: 0.78, roughness: 0.22, rimColor: 0x2cf4e6 });
    const handleMat = createStylizedMaterial({ color: 0x261a1b, roughness: 0.65, rimColor: 0xffae2b });
    const brassMat = createStylizedMaterial({ color: 0xf0b23a, metalness: 0.7, roughness: 0.3 });

    // Ergonomic chef handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.16, 0.065), handleMat);
    handle.position.set(0, -0.1, 0.08);
    addInkOutline(handle, 1.05);
    g.add(handle);

    // Brass bolster + alien capacitor ring
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.1), brassMat);
    guard.position.set(0, -0.01, 0.05);
    addInkOutline(guard, 1.05);
    g.add(guard);

    // Wide Damascus-style Chef Blade welded to plasma-edge spine
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.48, 0.12), steelMat);
    blade.position.set(0, 0.24, 0.02);
    blade.rotation.x = -0.14;
    addInkOutline(blade, 1.04);
    g.add(blade);

    // Glowing diegetic plasma-edge charge strip along knife spine
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0x2cf4e6 });
    const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.44, 0.018), edgeMat);
    edgeStrip.position.set(0, 0.24, -0.045);
    edgeStrip.rotation.x = -0.14;
    g.add(edgeStrip);
    this.diegeticBars.set('knife', edgeStrip);

    g.position.set(0.32, -0.26, -0.52);
    g.rotation.set(0.18, -0.22, 0.12);
    g.visible = false;
    this.root.add(g);
    this.viewModels.set('knife', g);
  }

  private buildFrostingGunModel(): void {
    const g = new THREE.Group();
    const metalMat = createStylizedMaterial({ color: 0x2f3454, metalness: 0.6, roughness: 0.35, rimColor: 0xff5da2 });
    const brassMat = createStylizedMaterial({ color: 0xffb83c, metalness: 0.72, roughness: 0.28 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdff8ff,
      transparent: true,
      opacity: 0.32,
      roughness: 0.1,
      metalness: 0.1,
    });

    // Main pneumatic piping-gun receiver
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.42), metalMat);
    body.position.set(0, 0, -0.1);
    addInkOutline(body, 1.04);
    g.add(body);

    // Clear glass pressurized frosting tube on top
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 14), glassMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.095, -0.1);
    g.add(tube);

    // DIEGETIC AMMO BAR: Glowing pink frosting column inside the glass chamber!
    const icingMat = new THREE.MeshStandardMaterial({
      color: 0xff5da2,
      emissive: 0xff3f91,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    const icingCore = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.32, 12), icingMat);
    icingCore.rotation.x = Math.PI / 2;
    icingCore.position.set(0, 0.095, -0.1);
    g.add(icingCore);
    this.diegeticBars.set('frosting', icingCore);

    // Star-Tip #1M Brass Piping Nozzle
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 8), brassMat);
    nozzle.rotation.x = -Math.PI / 2;
    nozzle.position.set(0, 0.03, -0.41);
    addInkOutline(nozzle, 1.05);
    g.add(nozzle);

    // Alien cryo-coil side rings
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.012, 8, 16), new THREE.MeshBasicMaterial({ color: 0x2cf4e6 }));
      ring.position.set(0, 0.095, -0.2 + i * 0.18);
      g.add(ring);
    }

    g.position.set(0.28, -0.25, -0.48);
    g.visible = false;
    this.root.add(g);
    this.viewModels.set('frosting', g);
  }

  private buildTorchModel(): void {
    const g = new THREE.Group();
    const copperMat = createStylizedMaterial({ color: 0xc96b38, metalness: 0.72, roughness: 0.28, rimColor: 0xffae2b });
    const darkMat = createStylizedMaterial({ color: 0x1d1f35, metalness: 0.5, roughness: 0.45, rimColor: 0x2cf4e6 });

    // Culinary butane tank grip
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.3, 14), copperMat);
    tank.position.set(0, -0.08, 0.02);
    addInkOutline(tank, 1.04);
    g.add(tank);

    // Retrofitted plasma focusing barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.48, 12), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.06, -0.18);
    addInkOutline(barrel, 1.04);
    g.add(barrel);

    // Diegetic heat/fuel bar mounted right along the top rail
    const fuelGauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.024, 0.34),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    fuelGauge.position.set(0, 0.115, -0.15);
    g.add(fuelGauge);
    this.diegeticBars.set('torch', fuelGauge);

    // Pilot flame cone at muzzle
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.036, 0.18, 10),
      new THREE.MeshBasicMaterial({ color: 0x3ef3ff, transparent: true, opacity: 0.85 })
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0, 0.06, -0.49);
    g.add(flame);
    this.flameTip = flame;

    g.position.set(0.28, -0.24, -0.46);
    g.visible = false;
    this.root.add(g);
    this.viewModels.set('torch', g);
  }

  private buildShotgunModel(): void {
    const g = new THREE.Group();
    const steelMat = createStylizedMaterial({ color: 0x9aa7ba, metalness: 0.68, roughness: 0.32, rimColor: 0xfff3d6 });
    const woodMat = createStylizedMaterial({ color: 0x8f502a, roughness: 0.6, rimColor: 0xffae2b });
    const redMat = createStylizedMaterial({ color: 0xd93848, roughness: 0.4, rimColor: 0x2cf4e6 });

    // Twin pressurized barrels
    for (const sx of [-0.038, 0.038]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.56, 12), steelMat);
      b.rotation.x = Math.PI / 2;
      b.position.set(sx, 0.04, -0.24);
      addInkOutline(b, 1.04);
      g.add(b);
    }

    // Retrofitted Stainless Flour-Sifter Hopper on top!
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.055, 0.14, 14), steelMat);
    hopper.position.set(0, 0.13, -0.08);
    addInkOutline(hopper, 1.04);
    g.add(hopper);

    // Wooden rolling-pin pump foregrip
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.22, 12), woodMat);
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, -0.02, -0.24);
    addInkOutline(pump, 1.04);
    g.add(pump);

    // Receiver block
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.24), redMat);
    rec.position.set(0, 0.01, 0.04);
    addInkOutline(rec, 1.04);
    g.add(rec);

    // Diegetic pressure & shell strip mounted on rear sight block
    const shellBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.024, 0.022),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6 })
    );
    shellBar.position.set(0, 0.085, 0.11);
    g.add(shellBar);
    this.diegeticBars.set('shotgun', shellBar);

    g.position.set(0.3, -0.27, -0.45);
    g.visible = false;
    this.root.add(g);
    this.viewModels.set('shotgun', g);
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

    // Animate current weapon viewmodel (Destiny sway, ADS centering, recoil, reload dip, melee slash)
    if (this.currentId) {
      const vm = this.viewModels.get(this.currentId)!;
      const horizSpeed = Math.hypot(player.velocity.x, player.velocity.z);
      if (player.isGrounded && horizSpeed > 1) {
        this.bobTimer += dt * horizSpeed * 1.45;
      }

      const baseX = this.isAds ? 0.0 : this.currentId === 'knife' ? 0.32 : 0.28;
      const baseY = this.isAds ? -0.175 : -0.25;
      const baseZ = this.isAds ? -0.36 : -0.48;

      const bobX = Math.cos(this.bobTimer * 0.5) * (this.isAds ? 0.004 : 0.018);
      const bobY = Math.abs(Math.sin(this.bobTimer)) * (this.isAds ? 0.004 : 0.02);

      this.recoilOffsetZ = THREE.MathUtils.lerp(this.recoilOffsetZ, 0, Math.min(1, dt * 15));
      this.recoilRotX = THREE.MathUtils.lerp(this.recoilRotX, 0, Math.min(1, dt * 13));

      let reloadDipY = 0;
      let reloadTilt = 0;
      if (this.isReloading) {
        reloadDipY = -0.18;
        reloadTilt = -0.65;
      }

      let slashX = 0;
      let slashRotZ = 0;
      let slashRotY = 0;
      if (this.swingAnim > 0) {
        this.swingAnim = Math.max(0, this.swingAnim - dt * 4.5);
        const s = Math.sin(this.swingAnim * Math.PI);
        const dirSign = this.swingCombo % 2 === 0 ? 1 : -1;
        slashX = -s * 0.36 * dirSign;
        slashRotZ = s * 1.25 * dirSign;
        slashRotY = s * 0.85 * dirSign;
      }

      const sprintRotY = player.isSprinting && !this.isAds ? 0.34 : 0;
      const sprintRotX = player.isSprinting && !this.isAds ? -0.18 : 0;

      vm.position.x = THREE.MathUtils.lerp(vm.position.x, baseX + bobX + slashX, Math.min(1, dt * 16));
      vm.position.y = THREE.MathUtils.lerp(vm.position.y, baseY - bobY + reloadDipY, Math.min(1, dt * 16));
      vm.position.z = THREE.MathUtils.lerp(vm.position.z, baseZ + this.recoilOffsetZ, Math.min(1, dt * 18));

      vm.rotation.x = THREE.MathUtils.lerp(
        vm.rotation.x,
        (this.currentId === 'knife' ? 0.18 : 0) + this.recoilRotX + sprintRotX + reloadTilt,
        Math.min(1, dt * 16)
      );
      vm.rotation.y = THREE.MathUtils.lerp(
        vm.rotation.y,
        (this.currentId === 'knife' ? -0.22 : 0) + sprintRotY + slashRotY,
        Math.min(1, dt * 16)
      );
      vm.rotation.z = THREE.MathUtils.lerp(
        vm.rotation.z,
        (this.currentId === 'knife' ? 0.12 : 0) + slashRotZ,
        Math.min(1, dt * 16)
      );

      // Update Knife glow pulse during Super Overdrive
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

    // Audio & Viewmodel animation
    if (spec.id === 'knife') {
      this.swingAnim = 1.0;
      this.swingCombo++;
      this.audio.playKnifeSlash(isHeavyMelee);
      if (isHeavyMelee) {
        // Destiny Sword Dash-Lunge!
        const fwd = player.getForward();
        player.velocity.x += fwd.x * 8.5;
        player.velocity.z += fwd.z * 8.5;
      }
    } else if (spec.id === 'frosting') {
      this.audio.playFrostingShot();
    } else if (spec.id === 'torch') {
      this.audio.playTorchBurst();
    } else if (spec.id === 'shotgun') {
      this.audio.playShotgunBlast();
    }

    this.recoilOffsetZ = spec.id === 'shotgun' ? 0.14 : spec.isMelee ? 0.06 : 0.055;
    this.recoilRotX = spec.id === 'shotgun' ? 0.34 : spec.isMelee ? -0.18 : 0.1;

    player.addRecoil(
      spec.recoilPitch * (this.isAds ? 0.65 : 1),
      (Math.random() - 0.5) * spec.recoilYaw,
      spec.id === 'shotgun' ? 0.14 : 0.04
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
