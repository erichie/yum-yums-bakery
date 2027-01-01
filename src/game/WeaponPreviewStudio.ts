import * as THREE from 'three';
import { WeaponId } from './WeaponTypes';
import { WeaponModels, WeaponRig } from './WeaponModels';
import { WeaponModelsExtended } from './WeaponModelsExtended';
import { LootRarity, RARITY_META } from './LootSystem';
import { createStylizedEnvMap } from '../engine/SpiderVerseShader';

/**
 * Per-weapon heroic showcase orientation (yaw, pitch, roll) so both inventory icons
 * and the interactive 3D Inspector start at the cleanest Destiny side-3/4 silhouette!
 */
const HERO_VIEW_ANGLES: Record<WeaponId, { yaw: number; pitch: number; roll: number; zoom?: number }> = {
  knife: { yaw: 1.15, pitch: 0.16, roll: -0.25, zoom: 1.05 },
  frosting: { yaw: 1.38, pitch: 0.14, roll: 0.04, zoom: 1.0 },
  torch: { yaw: 1.35, pitch: 0.12, roll: 0.02, zoom: 1.02 },
  shotgun: { yaw: 1.38, pitch: 0.14, roll: 0.02, zoom: 1.04 },
  waffle: { yaw: 0.52, pitch: 0.12, roll: 0.0, zoom: 1.05 },
  steam: { yaw: 1.35, pitch: 0.15, roll: 0.02, zoom: 1.04 },
  boomerang: { yaw: 0.78, pitch: 0.55, roll: -0.18, zoom: 1.05 },
  mixer: { yaw: 1.32, pitch: 0.16, roll: 0.02, zoom: 1.02 },
  cookie: { yaw: 1.38, pitch: 0.12, roll: 0.02, zoom: 1.04 },
  siphon: { yaw: 1.35, pitch: 0.14, roll: 0.02, zoom: 1.02 },
  rollingpin: { yaw: 0.62, pitch: 0.22, roll: -0.35, zoom: 1.05 },
};

/**
 * Lightweight 3D Weapon Preview Studio:
 * 1. Lazily renders & caches crisp transparent PNG icons of all 11 actual procedural weapon models (hands stripped!).
 * 2. Powers the live interactive 360° turntable 3D Weapon Inspector inside the Destiny Loadout & Armory modal
 *    with mouse/touch orbit drag, inertia, zoom in/out, rarity holographic plinth & dynamic rim lighting.
 */
export class WeaponPreviewStudio {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pivot: THREE.Group;
  private plinthGroup: THREE.Group;
  private plinthRing: THREE.Mesh;
  private plinthGlow: THREE.Mesh;
  private rimLight: THREE.PointLight;
  private keyLight: THREE.DirectionalLight;

  private iconCache = new Map<WeaponId, string>();
  private modelCache = new Map<WeaponId, THREE.Group>();
  private activeWeaponId: WeaponId | null = null;
  private activeRarity: LootRarity = 'common';

  // Interactive orbit + zoom state
  private targetYaw = 1.32;
  private targetPitch = 0.14;
  private currentYaw = 1.32;
  private currentPitch = 0.14;
  private targetZoom = 1.0;
  private currentZoom = 1.0;
  private isDragging = false;
  private autoRotateIdleTimer = 0;

  private rafId: number | null = null;
  private lastTs = 0;
  private running = false;
  private displayCanvas: HTMLCanvasElement | null = null;
  private displayCtx: CanvasRenderingContext2D | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.05, 30);
    this.camera.position.set(0, 0.16, 2.35);
    this.camera.lookAt(0, 0, 0);

    // 3-point Spider-Verse Destiny Armory studio lighting (warm front-right key + cool cyan rim + deep contrast!)
    const hemi = new THREE.HemisphereLight(0xdff2ff, 0x1a1428, 1.15);
    this.keyLight = new THREE.DirectionalLight(0xfff0d4, 2.65);
    this.keyLight.position.set(2.8, 3.4, 3.0);
    const fillLight = new THREE.DirectionalLight(0x52c8ff, 0.85);
    fillLight.position.set(-2.8, 1.0, 1.4);
    this.rimLight = new THREE.PointLight(0x4ef6ff, 6.8, 14, 1.2);
    this.rimLight.position.set(-1.8, 1.6, -2.2);
    this.scene.add(hemi, this.keyLight, fillLight, this.rimLight);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    // Rarity holographic turntable ring beneath weapon (hidden during icon thumbnail snapshots!)
    this.plinthGroup = new THREE.Group();
    this.plinthGroup.position.set(0, -0.68, 0);
    this.plinthRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.016, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0x4ef6ff, transparent: true, opacity: 0.84 })
    );
    this.plinthRing.rotation.x = Math.PI / 2;
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.008, 6, 36),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28 })
    );
    innerRing.rotation.x = Math.PI / 2;
    this.plinthGlow = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.66, 40),
      new THREE.MeshBasicMaterial({
        color: 0x4ef6ff,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.plinthGlow.rotation.x = -Math.PI / 2;
    this.plinthGroup.add(this.plinthRing, innerRing, this.plinthGlow);
    this.scene.add(this.plinthGroup);
  }

  private ensureRenderer(): THREE.WebGLRenderer | null {
    if (this.renderer) return this.renderer;
    try {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCanvas.width = 512;
      this.offscreenCanvas.height = 320;
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.offscreenCanvas,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(512, 320, false);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      // Dedicated Destiny Armory HDR studio IBL so brushed steel, brass & anodized enamel gleam on all 11 icons & 360° Inspector!
      this.scene.environment = createStylizedEnvMap(this.renderer, 'studio');
      return this.renderer;
    } catch {
      return null;
    }
  }

  private buildCleanWeaponModel(id: WeaponId): THREE.Group {
    const cached = this.modelCache.get(id);
    if (cached) return cached;

    let rig: WeaponRig;
    switch (id) {
      case 'knife':
        rig = WeaponModels.createChefKnifeSword();
        break;
      case 'frosting':
        rig = WeaponModels.createFrostingCannon();
        break;
      case 'torch':
        rig = WeaponModels.createCremeBruleeTorch();
        break;
      case 'shotgun':
        rig = WeaponModels.createFlourShotgun();
        break;
      case 'waffle':
        rig = WeaponModelsExtended.createWaffleIronShield();
        break;
      case 'steam':
        rig = WeaponModelsExtended.createEspressoSteamWand();
        break;
      case 'boomerang':
        rig = WeaponModelsExtended.createPieServerBoomerang();
        break;
      case 'mixer':
        rig = WeaponModelsExtended.createRetroHandMixer();
        break;
      case 'cookie':
        rig = WeaponModelsExtended.createCookiePressRailgun();
        break;
      case 'siphon':
        rig = WeaponModelsExtended.createWhippedCreamSiphon();
        break;
      case 'rollingpin':
        rig = WeaponModelsExtended.createHeavyRollingPin();
        break;
    }

    // Strip chef hands, muzzle sprites, active flame/steam VFX & spent magazines so ONLY the pure hero 3D weapon remains!
    const stripObjs: (THREE.Object3D | undefined)[] = [
      rig.parts.leftHand,
      rig.parts.rightHand,
      rig.parts.leftHandRig?.root,
      rig.parts.rightHandRig?.root,
      rig.parts.muzzleFx,
      rig.parts.spentMagazine,
      rig.parts.flame,
      rig.parts.pilotFlame,
      rig.parts.steamVentFx,
      rig.parts.flourPour,
    ];
    for (const obj of stripObjs) {
      if (obj) {
        obj.visible = false;
        obj.parent?.remove(obj);
      }
    }
    // Also hide any leftover SkinnedMesh / arm sleeve nodes by userData
    rig.group.traverse((ch) => {
      if (ch.userData?.handRig || (ch as THREE.SkinnedMesh).isSkinnedMesh) {
        ch.visible = false;
      }
    });

    // Center and normalize bounding box cleanly into a 1.32m hero framing volume!
    rig.group.position.set(0, 0, 0);
    rig.group.rotation.set(0, 0, 0);
    rig.group.scale.set(1, 1, 1);
    rig.group.updateMatrixWorld(true);

    const box = new THREE.Box3();
    rig.group.traverse((ch) => {
      const m = ch as THREE.Mesh;
      if (m.isMesh && m.visible && m.geometry) {
        const mb = new THREE.Box3().setFromObject(m);
        if (!mb.isEmpty()) box.union(mb);
      }
    });

    const wrapper = new THREE.Group();
    if (!box.isEmpty()) {
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(0.05, size.x, size.y, size.z);
      const normScale = 1.36 / maxDim;
      rig.group.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
      rig.group.scale.setScalar(normScale);
    }
    wrapper.add(rig.group);
    this.modelCache.set(id, wrapper);
    return wrapper;
  }

  /**
   * Renders and caches a crisp 192x128 transparent PNG icon of the actual 3D weapon model!
   */
  public getWeaponIconUrl(id: WeaponId): string {
    const existing = this.iconCache.get(id);
    if (existing) return existing;

    const renderer = this.ensureRenderer();
    if (!renderer || !this.offscreenCanvas) return '';

    const prevWeapon = this.activeWeaponId;
    const prevYaw = this.pivot.rotation.y;
    const prevPitch = this.pivot.rotation.x;
    const prevRoll = this.pivot.rotation.z;
    const prevCamZ = this.camera.position.z;
    const prevPlinth = this.plinthGroup.visible;

    // Render pure clean silhouette thumbnail with zero plinth clutter
    this.plinthGroup.visible = false;
    this.mountWeaponMesh(id);
    const hero = HERO_VIEW_ANGLES[id];
    this.pivot.rotation.set(hero.pitch, hero.yaw, hero.roll);
    this.rimLight.color.setHex(0x88f4ff);
    this.camera.aspect = 192 / 128;
    this.camera.position.set(0, 0.08, 2.08 / (hero.zoom ?? 1));
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();

    renderer.setSize(192, 128, false);
    renderer.render(this.scene, this.camera);
    const dataUrl = this.offscreenCanvas.toDataURL('image/png');
    this.iconCache.set(id, dataUrl);

    // Restore live turntable state
    this.plinthGroup.visible = prevPlinth;
    if (prevWeapon) {
      this.mountWeaponMesh(prevWeapon);
    }
    this.pivot.rotation.set(prevPitch, prevYaw, prevRoll);
    this.camera.position.set(0, 0.14, prevCamZ);
    this.syncDisplayDimensions();
    return dataUrl;
  }

  private mountWeaponMesh(id: WeaponId): void {
    this.pivot.clear();
    const model = this.buildCleanWeaponModel(id);
    this.pivot.add(model);
  }

  public attachDisplayCanvas(canvas: HTMLCanvasElement): void {
    this.displayCanvas = canvas;
    this.displayCtx = canvas.getContext('2d');
    this.syncDisplayDimensions();
  }

  public syncDisplayDimensions(): void {
    if (!this.displayCanvas) return;
    const rect = this.displayCanvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 420));
    const h = Math.max(150, Math.round(rect.height || 230));
    if (this.displayCanvas.width !== w || this.displayCanvas.height !== h) {
      this.displayCanvas.width = w;
      this.displayCanvas.height = h;
    }
    const renderer = this.ensureRenderer();
    if (renderer) {
      renderer.setSize(w, h, false);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  public setInspectedWeapon(id: WeaponId, rarity: LootRarity, resetAngles = true): void {
    const changed = this.activeWeaponId !== id;
    this.activeWeaponId = id;
    this.activeRarity = rarity;
    const meta = RARITY_META[rarity];

    this.mountWeaponMesh(id);
    this.plinthGroup.visible = true;
    (this.plinthRing.material as THREE.MeshBasicMaterial).color.setHex(meta.hex);
    (this.plinthGlow.material as THREE.MeshBasicMaterial).color.setHex(meta.hex);
    this.rimLight.color.setHex(meta.hex);

    if (changed || resetAngles) {
      this.resetView();
    }
    this.renderSingleFrame();
  }

  public resetView(): void {
    const hero = this.activeWeaponId ? HERO_VIEW_ANGLES[this.activeWeaponId] : { yaw: 1.32, pitch: 0.14, roll: 0, zoom: 1.0 };
    this.targetYaw = hero.yaw;
    this.targetPitch = hero.pitch;
    this.targetZoom = hero.zoom ?? 1.0;
    this.autoRotateIdleTimer = 1.6;
  }

  public orbitBy(deltaX: number, deltaY: number): void {
    this.targetYaw += deltaX * 0.011;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + deltaY * 0.0085, -1.18, 1.18);
    this.autoRotateIdleTimer = 2.6;
  }

  public zoomBy(delta: number): void {
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom + delta, 0.65, 1.85);
  }

  public setDragging(dragging: boolean): void {
    this.isDragging = dragging;
    if (dragging) this.autoRotateIdleTimer = 2.6;
  }

  public getOrbitState(): { yaw: number; pitch: number; zoom: number; weaponId: WeaponId | null; rarity: LootRarity } {
    return {
      yaw: Number(this.targetYaw.toFixed(3)),
      pitch: Number(this.targetPitch.toFixed(3)),
      zoom: Number(this.targetZoom.toFixed(3)),
      weaponId: this.activeWeaponId,
      rarity: this.activeRarity,
    };
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    this.syncDisplayDimensions();
    const tick = (now: number) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;

      if (!this.isDragging) {
        if (this.autoRotateIdleTimer > 0) {
          this.autoRotateIdleTimer -= dt;
        } else {
          this.targetYaw += dt * 0.48;
        }
      }

      const k = Math.min(1, dt * 11);
      this.currentYaw = THREE.MathUtils.lerp(this.currentYaw, this.targetYaw, k);
      this.currentPitch = THREE.MathUtils.lerp(this.currentPitch, this.targetPitch, k);
      this.currentZoom = THREE.MathUtils.lerp(this.currentZoom, this.targetZoom, k);
      this.pivot.position.y = 0.08 + Math.sin(now * 0.0022) * 0.028;
      this.plinthRing.rotation.z += dt * 0.65;

      this.renderSingleFrame();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public renderSingleFrame(): void {
    const renderer = this.ensureRenderer();
    if (!renderer || !this.offscreenCanvas || !this.displayCanvas || !this.displayCtx || !this.activeWeaponId) return;

    const w = this.displayCanvas.width;
    const h = this.displayCanvas.height;
    if (this.offscreenCanvas.width !== w || this.offscreenCanvas.height !== h) {
      renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    const hero = HERO_VIEW_ANGLES[this.activeWeaponId];
    this.pivot.rotation.set(this.currentPitch, this.currentYaw, hero.roll * 0.35);
    this.camera.position.set(0, 0.08, 2.32 / this.currentZoom);
    this.camera.lookAt(0, 0.04, 0);

    renderer.render(this.scene, this.camera);
    this.displayCtx.clearRect(0, 0, w, h);
    this.displayCtx.drawImage(this.offscreenCanvas, 0, 0, w, h);
  }
}
