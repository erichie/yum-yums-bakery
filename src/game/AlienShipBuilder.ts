import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { createWaterCausticsMaterial } from '../engine/CausticsShader';
import { optimizeStaticHierarchy, optimizeRigidBone, assignRenderLayers, wrapSmartReflector } from '../engine/SceneOptimizer';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { Interactable } from './BakeryPrologue';
import { WEAPON_SPECS, WeaponId } from './WeaponTypes';
import { RECIPE_PAGES } from './NarrativeData';
import { ModelFactory } from './ModelFactory';
import { createHoldingCellLaserLock, createRecipePedestal, createStandMixer } from './HeroProps';

let cachedGasGiantTex: THREE.CanvasTexture | null = null;
let cachedPlanetRingTex: THREE.CanvasTexture | null = null;
let cachedNebulaTex: THREE.CanvasTexture | null = null;

function getGasGiantTex(): THREE.CanvasTexture {
  if (cachedGasGiantTex) return cachedGasGiantTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bands = [
    [0.0, '#735a45'],
    [0.14, '#c4a47e'],
    [0.24, '#8d6a4d'],
    [0.36, '#e0c69e'],
    [0.46, '#a87d56'],
    [0.54, '#e9d3b0'],
    [0.64, '#8a6244'],
    [0.76, '#cfa982'],
    [0.88, '#7a573e'],
    [1.0, '#5a4130'],
  ] as const;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [stop, col] of bands) g.addColorStop(stop, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 42; i++) {
    const y = (i * 19) % 248;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 240, 210, 0.22)' : 'rgba(90, 56, 36, 0.24)';
    ctx.lineWidth = 2 + (i % 5);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + Math.sin(i) * 14, 340, y - Math.cos(i) * 12, 512, y);
    ctx.stroke();
  }
  const storm = ctx.createRadialGradient(310, 148, 4, 310, 148, 32);
  storm.addColorStop(0, 'rgba(205, 118, 72, 0.85)');
  storm.addColorStop(0.55, 'rgba(235, 195, 145, 0.45)');
  storm.addColorStop(1, 'rgba(235, 195, 145, 0)');
  ctx.fillStyle = storm;
  ctx.fillRect(260, 110, 100, 76);

  cachedGasGiantTex = new THREE.CanvasTexture(c);
  cachedGasGiantTex.wrapS = THREE.RepeatWrapping;
  cachedGasGiantTex.colorSpace = THREE.SRGBColorSpace;
  return cachedGasGiantTex;
}

function getPlanetRingTex(): THREE.CanvasTexture {
  if (cachedPlanetRingTex) return cachedPlanetRingTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 64);
  const stripes = [
    [0.02, 0.08, 'rgba(180, 200, 218, 0.22)'],
    [0.12, 0.28, 'rgba(238, 224, 198, 0.78)'],
    [0.31, 0.38, 'rgba(195, 178, 150, 0.52)'],
    [0.43, 0.64, 'rgba(244, 232, 208, 0.86)'],
    [0.68, 0.72, 'rgba(40, 48, 62, 0.08)'],
    [0.74, 0.91, 'rgba(218, 205, 182, 0.65)'],
    [0.93, 0.99, 'rgba(165, 185, 205, 0.25)'],
  ] as const;
  for (const [s, e, col] of stripes) {
    ctx.fillStyle = col;
    ctx.fillRect(s * 512, 0, (e - s) * 512, 64);
  }
  cachedPlanetRingTex = new THREE.CanvasTexture(c);
  cachedPlanetRingTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPlanetRingTex;
}

function getNebulaBackdropTex(): THREE.CanvasTexture {
  if (cachedNebulaTex) return cachedNebulaTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#040812';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.save();
  ctx.translate(512, 256);
  ctx.rotate(-0.34);
  const mw = ctx.createLinearGradient(0, -140, 0, 140);
  mw.addColorStop(0, 'rgba(14, 28, 52, 0)');
  mw.addColorStop(0.32, 'rgba(38, 72, 118, 0.38)');
  mw.addColorStop(0.5, 'rgba(128, 178, 226, 0.45)');
  mw.addColorStop(0.68, 'rgba(54, 42, 92, 0.34)');
  mw.addColorStop(1, 'rgba(14, 28, 52, 0)');
  ctx.fillStyle = mw;
  ctx.fillRect(-680, -140, 1360, 280);
  ctx.restore();
  for (let i = 0; i < 650; i++) {
    const x = (i * 197.3) % 1024;
    const y = (i * 313.7) % 512;
    const r = i % 17 === 0 ? 1.9 : i % 5 === 0 ? 1.2 : 0.75;
    ctx.fillStyle = i % 11 === 0 ? '#a8ecff' : i % 13 === 0 ? '#ffe6b8' : '#ffffff';
    ctx.globalAlpha = 0.35 + (i % 7) * 0.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  cachedNebulaTex = new THREE.CanvasTexture(c);
  cachedNebulaTex.colorSpace = THREE.SRGBColorSpace;
  return cachedNebulaTex;
}

export interface WorldBubbleAnchor {
  id: string;
  position: THREE.Vector3;
  text: string;
  active: boolean;
}

export interface ShipPickup {
  id: string;
  kind: 'weapon' | 'page' | 'medkit';
  weaponId?: WeaponId;
  pageId?: number;
  mesh: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
}

export interface AlienShipCallbacks {
  onPickupWeapon: (id: WeaponId) => void;
  onPickupPage: (pageId: number) => void;
  onPickupMedkit: () => void;
  onCellBreakout: () => void;
  onCouplingActivated: (side: 'west' | 'east', total: number) => void;
  onNorthDoorOpen: () => void;
  onEscapeShip: () => void;
  onSubtitle: (speaker: string, text: string, duration?: number) => void;
  onToast: (msg: string) => void;
}

interface LightAnchor {
  position: THREE.Vector3;
  color: number;
  intensity: number;
  distance: number;
  flicker: boolean;
  speed: number;
  phase: number;
}

/**
 * ACTS 2–4: M.V. EPICUREAN — FULL-GRAPHICS 6-ZONE HALO / DESTINY STRIKE SHIP
 * 168m E-W (X: -84..+84) x 264m N-S (Z: +16..-248) x 4 Vertical Tiers (Y: -2.0m..+15.0m)
 * Matching GrayboxWorld.ts geometry, colliders, ramps, jump pads, vents, and zero-backtrack loops 1:1,
 * textured & lit under the 12-feature Spider-Verse stylized PBR pipeline with a strict <= 8 PointLight pool
 * and single-Reflector per-frame visibility gate.
 */
export class AlienShipBuilder {
  public group = new THREE.Group();
  public interactables: Interactable[] = [];
  public pickups: ShipPickup[] = [];
  public bubbles: WorldBubbleAnchor[] = [];
  public jumpPads: { position: THREE.Vector3; boostY: number; radius: number }[] = [];

  public cellBroken = false;
  public westCouplingActive = false;
  public eastCouplingActive = false;
  public northDoorOpen = false;
  public bossTriggered = false;
  public escapeUnlocked = false;

  private cellBarrierMeshes: THREE.Object3D[] = [];
  private cellLaserLock: ReturnType<typeof createHoldingCellLaserLock> | null = null;
  private northDoorMesh: THREE.Object3D | null = null;
  private westCouplingMesh: THREE.Mesh | null = null;
  private eastCouplingMesh: THREE.Mesh | null = null;
  private escapeBeaconMesh: THREE.Mesh | null = null;
  private greenActiveMat: THREE.MeshBasicMaterial | null = null;

  private chaoticMixerProp: ReturnType<typeof createStandMixer> | null = null;
  private spinProps: THREE.Object3D[] = [];
  private animatedShaderMats: THREE.ShaderMaterial[] = [];
  private planetMesh: THREE.Group | null = null;

  // 12-Feature Graphics Budget Management
  private pointLightPool: THREE.PointLight[] = [];
  private lightAnchors: LightAnchor[] = [];
  private keyDirLight: THREE.DirectionalLight | null = null;
  private extraLights: THREE.Light[] = [];
  private atriumReflector: Reflector | null = null;
  private hydroReflector: Reflector | null = null;
  private bridgeReflector: Reflector | null = null;

  private physicsRef: PhysicsWorld | null = null;
  private callbacks: AlienShipCallbacks;
  private animTime = 0;

  // Spatial Zone static-batch groups (0:Detention, 1:Cargo, 2:Atrium, 3:Mess/Freezer, 4:Hydro, 5:Promenade/Bridge, 6:Backdrop)
  private zoneGroups = new Map<number, THREE.Group>();
  private lastLightSortPos = new THREE.Vector3(1e9, 1e9, 1e9);
  private topLightIndices: number[] = [];

  // Reusable scratch vector to avoid GC pressure in update()
  private readonly pickupEyeScratch = new THREE.Vector3();

  constructor(callbacks: AlienShipCallbacks) {
    this.callbacks = callbacks;
  }

  public dispose(): void {
    for (const r of [this.atriumReflector, this.hydroReflector, this.bridgeReflector]) {
      if (r) r.dispose();
    }
    this.atriumReflector = null;
    this.hydroReflector = null;
    this.bridgeReflector = null;

    for (const pt of this.pointLightPool) {
      pt.dispose();
    }
    this.pointLightPool = [];

    for (const l of this.extraLights) {
      const dir = l as THREE.DirectionalLight;
      if (dir.shadow?.map) {
        dir.shadow.map.dispose();
        dir.shadow.map = null;
      }
      l.dispose();
    }
    this.extraLights = [];
    this.keyDirLight = null;

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && !m.userData?.sharedCached && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });

    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
    this.group.clear();
    this.zoneGroups.clear();
    this.topLightIndices = [];
    this.lastLightSortPos.set(1e9, 1e9, 1e9);

    this.interactables = [];
    this.pickups = [];
    this.bubbles = [];
    this.jumpPads = [];
    this.cellBarrierMeshes = [];
    this.cellLaserLock = null;
    this.northDoorMesh = null;
    this.westCouplingMesh = null;
    this.eastCouplingMesh = null;
    this.escapeBeaconMesh = null;
    this.greenActiveMat = null;
    this.chaoticMixerProp = null;
    this.spinProps = [];
    this.animatedShaderMats = [];
    this.planetMesh = null;
    this.lightAnchors = [];
    this.physicsRef = null;
  }

  public build(scene: THREE.Scene, physics: PhysicsWorld): void {
    this.dispose();
    this.physicsRef = physics;
    this.cellBroken = false;
    this.westCouplingActive = false;
    this.eastCouplingActive = false;
    this.northDoorOpen = false;
    this.bossTriggered = false;
    this.escapeUnlocked = false;
    this.animTime = 0;

    // =========================================================================
    // PROCEDURAL PBR MATERIALS (Swatch-Matched + Tangent Normal + Roughness)
    // =========================================================================
    const hullPbr = ProceduralPBR.alienHull(4, 2);
    const hullMat = createStylizedMaterial({
      map: hullPbr.map,
      normalMap: hullPbr.normalMap,
      normalScale: 1.45,
      roughnessMap: hullPbr.roughnessMap,
      metalness: 0.46,
      rimColor: 0x62a8c2,
      rimStrength: 0.22,
    });

    const floorPbr = ProceduralPBR.alienFloor(6, 6);
    const floorMat = createStylizedMaterial({
      map: floorPbr.map,
      normalMap: floorPbr.normalMap,
      normalScale: 1.35,
      roughnessMap: floorPbr.roughnessMap,
      metalness: 0.48,
      rimColor: 0x4b748f,
      rimStrength: 0.16,
    });

    const darkMetalMat = createStylizedMaterial({
      color: 0x1b232e,
      roughness: 0.42,
      metalness: 0.64,
      rimColor: 0x6ca2bd,
      rimStrength: 0.24,
    });

    const pipeMat = createStylizedMaterial({
      color: 0x2a3644,
      roughness: 0.32,
      metalness: 0.72,
      rimColor: 0x7cb8cc,
      rimStrength: 0.26,
    });

    const steelTableMat = createStylizedMaterial({
      color: 0x9aa6b5,
      roughness: 0.28,
      metalness: 0.78,
      rimColor: 0xdff2ff,
      rimStrength: 0.24,
    });

    const catwalkMat = createStylizedMaterial({
      map: floorPbr.map,
      normalMap: floorPbr.normalMap,
      normalScale: 1.1,
      roughnessMap: floorPbr.roughnessMap,
      color: 0x7b8ca1,
      metalness: 0.58,
      rimColor: 0x65b8cc,
      rimStrength: 0.26,
    });

    const hazardPbr = ProceduralPBR.hazardStripePbr(4, 1);
    const hazardMat = createStylizedMaterial({
      map: hazardPbr.map,
      normalMap: hazardPbr.normalMap,
      normalScale: 1.15,
      roughnessMap: hazardPbr.roughnessMap,
      metalness: 0.25,
      rimColor: 0xffae2b,
      rimStrength: 0.36,
    });

    const freezerPbr = ProceduralPBR.freezerTilePbr(4, 4);
    const cryoMat = createStylizedMaterial({
      map: freezerPbr.map,
      normalMap: freezerPbr.normalMap,
      normalScale: 1.25,
      roughnessMap: freezerPbr.roughnessMap,
      metalness: 0.22,
      rimColor: 0x6cf7ff,
      rimStrength: 0.55,
    });

    const hydroPbr = ProceduralPBR.hydroBarkPbr(2, 2);
    const hydroWallMat = createStylizedMaterial({
      map: hydroPbr.map,
      normalMap: hydroPbr.normalMap,
      normalScale: 1.3,
      roughnessMap: hydroPbr.roughnessMap,
      metalness: 0.18,
      rimColor: 0x7dff5b,
      rimStrength: 0.48,
      sssColor: 0x45ff9a,
      sssStrength: 0.22,
    });

    const copperPbr = ProceduralPBR.copperPbr(2, 2);
    const copperMat = createStylizedMaterial({
      map: copperPbr.map,
      normalMap: copperPbr.normalMap,
      normalScale: 1.15,
      roughnessMap: copperPbr.roughnessMap,
      metalness: 0.72,
      rimColor: 0xffd27d,
      rimStrength: 0.34,
    });

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x52c8ff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.15,
      depthWrite: false,
    });

    const amberVentMat = new THREE.MeshBasicMaterial({ color: 0xffae2b });
    const cyanHoloMat = createStylizedMaterial({
      color: 0x2cf4e6,
      emissive: 0x16808a,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
    cyanHoloMat.depthWrite = false;
    const magentaCoreMat = new THREE.MeshBasicMaterial({ color: 0xff2e88 });
    this.greenActiveMat = new THREE.MeshBasicMaterial({ color: 0x2ee59d });

    // =========================================================================
    // GEOMETRY & LIGHT HELPERS
    // =========================================================================
    const addBox = (
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      mat: THREE.Material,
      solid = true,
      tag?: string
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z);
      const isTrans = (mat as THREE.MeshStandardMaterial).transparent;
      m.castShadow = !isTrans;
      m.receiveShadow = !isTrans;
      this.group.add(m);
      if (solid) physics.addStaticBox(x, y, z, sx, sy, sz, tag);
      return m;
    };

    const addSteppedRamp = (opts: {
      axis: 'z' | 'x';
      startCoord: number;
      endCoord: number;
      fixedCoord: number;
      width: number;
      yStart: number;
      yEnd: number;
      steps?: number;
    }): void => {
      const rise = Math.abs(opts.yEnd - opts.yStart);
      const steps = opts.steps ?? Math.max(6, Math.ceil(rise / 0.26));
      const totalLen = Math.abs(opts.endCoord - opts.startCoord);
      const tread = totalLen / steps;
      const dir = opts.endCoord >= opts.startCoord ? 1 : -1;
      const minY = Math.min(opts.yStart, opts.yEnd);

      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const topY = opts.yStart + (opts.yEnd - opts.yStart) * ((i + 1) / steps);
        const h = Math.max(0.25, topY - minY + 0.25);
        const cy = topY - h * 0.5;
        const coord = opts.startCoord + dir * t * totalLen;

        if (opts.axis === 'z') {
          addBox(opts.fixedCoord, cy, coord, opts.width, h, tread + 0.08, catwalkMat, true);
        } else {
          addBox(coord, cy, opts.fixedCoord, tread + 0.08, h, opts.width, catwalkMat, true);
        }
      }
    };

    const addJumpPad = (x: number, y: number, z: number, shaftHeight = 5.2, boostY = 15.6): void => {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.55, 0.25, 18),
        createStylizedMaterial({
          color: 0x1c2842,
          emissive: 0x2cf4e6,
          emissiveIntensity: 0.65,
          rimColor: 0x2cf4e6,
          metalness: 0.6,
        })
      );
      base.position.set(x, y, z);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.38, 0.06, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, y + 0.14, z);
      const shaft = ModelFactory.createVolumetricShaft(1.05, 1.45, shaftHeight, 0x2cf4e6, 0.13);
      shaft.position.set(x, y + shaftHeight * 0.5, z);
      if (shaft.userData.animatedShaderMat) this.animatedShaderMats.push(shaft.userData.animatedShaderMat);

      this.group.add(base, ring, shaft);
      this.jumpPads.push({
        position: new THREE.Vector3(x, y + 0.08, z),
        boostY,
        radius: 1.75,
      });
    };

    const addLightAnchor = (
      x: number,
      y: number,
      z: number,
      color: number,
      intensity: number,
      distance: number,
      flicker = false
    ): void => {
      this.lightAnchors.push({
        position: new THREE.Vector3(x, y, z),
        color,
        intensity: intensity * 2.5,
        distance: distance * 1.35,
        flicker,
        speed: 9 + Math.random() * 12,
        phase: Math.random() * 10,
      });
      // Visible glowing fixture strip (blooms cleanly even when PointLight pool is elsewhere)
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.1, 0.34),
        new THREE.MeshBasicMaterial({ color })
      );
      strip.position.set(x, y + 0.12, z);
      this.group.add(strip);
    };

    const addSign = (x: number, y: number, z: number, ry: number, title: string, sub: string, accent: string): void => {
      const s = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 1.5),
        new THREE.MeshBasicMaterial({ map: ProceduralTextures.alienSign(title, sub, accent) })
      );
      s.position.set(x, y, z);
      s.rotation.y = ry;
      this.group.add(s);
    };

    const addPagePedestalBase = (pageId: number, x: number, floorY: number, z: number, accentHex: number): void => {
      const ped = createRecipePedestal(pageId, accentHex);
      ped.pageMesh.visible = false; // Collectible ShipPickup renders hovering page above the ring
      ped.group.position.set(x, floorY, z);
      this.group.add(ped.group);
      this.spinProps.push(ped.ringMesh);
    };

    // Industrial Wall Pipe Bundle Helper (adds Prey/Dead Space 3D pipe silhouettes along flat walls!)
    const addWallPipeRun = (x: number, y: number, z: number, length: number, axis: 'z' | 'x'): void => {
      for (let i = 0; i < 3; i++) {
        const pipe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, length, 8),
          pipeMat
        );
        if (axis === 'z') {
          pipe.rotation.x = Math.PI / 2;
          pipe.position.set(x, y + i * 0.28, z);
        } else {
          pipe.rotation.z = Math.PI / 2;
          pipe.position.set(x, y + i * 0.28, z);
        }
        this.group.add(pipe);
      }
    };

    // Industrial Catwalk Handrail Helper (matches Act 4 Grand Galley Bridge concept art!)
    const addHandrail = (x1: number, z1: number, x2: number, z2: number, deckY: number): void => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const cx = (x1 + x2) * 0.5;
      const cz = (z1 + z2) * 0.5;
      const angle = Math.atan2(x2 - x1, z2 - z1);
      for (const ry of [0.55, 1.02]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, len), pipeMat);
        rail.position.set(cx, deckY + ry, cz);
        rail.rotation.y = angle;
        this.group.add(rail);
      }
      const posts = Math.max(2, Math.floor(len / 3.5) + 1);
      for (let i = 0; i < posts; i++) {
        const t = i / (posts - 1);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.08, 0.08), darkMetalMat);
        post.position.set(x1 + (x2 - x1) * t, deckY + 0.54, z1 + (z2 - z1) * t);
        this.group.add(post);
      }
    };

    // =========================================================================
    // GLOBAL SPACE BACKDROP, DYNAMIC SHADOW LIGHT & <= 8 POINTLIGHT POOL
    // =========================================================================
    // Moody Prey/Dead Space gunmetal ambient (replaces purple disco flood!)
    const hemi = new THREE.HemisphereLight(0x52738c, 0x0e141e, 0.36);
    this.group.add(hemi);
    this.extraLights.push(hemi);

    const keyDir = new THREE.DirectionalLight(0xcbe6f5, 0.94);
    keyDir.position.set(26, 48, 18);
    keyDir.target.position.set(0, 0, 0);
    keyDir.castShadow = true;
    keyDir.shadow.mapSize.set(2048, 2048);
    keyDir.shadow.camera.near = 2;
    keyDir.shadow.camera.far = 140;
    keyDir.shadow.camera.left = -34;
    keyDir.shadow.camera.right = 34;
    keyDir.shadow.camera.top = 34;
    keyDir.shadow.camera.bottom = -34;
    keyDir.shadow.bias = -0.0006;
    keyDir.shadow.normalBias = 0.04;
    keyDir.shadow.radius = 2.8;
    this.group.add(keyDir, keyDir.target);
    this.extraLights.push(keyDir);
    this.keyDirLight = keyDir;

    // Strict <= 8 active PointLights pooled across the 168m x 264m Strike Ship
    for (let i = 0; i < 8; i++) {
      const pt = new THREE.PointLight(0x2cf4e6, 0, 32, 1.35);
      pt.position.set(0, 4, 0);
      this.group.add(pt);
      this.pointLightPool.push(pt);
    }

    this.buildSpaceBackdrop();

    // Floating Zero-G Spores / Dust Motes across full 168m x 264m Strike footprint
    const shipParticles = ModelFactory.createAmbientParticles(
      520,
      new THREE.Vector3(-82, -2, -246),
      new THREE.Vector3(82, 14, 14),
      [0x2cf4e6, 0xff5da2, 0xffae2b, 0x7dff5b],
      0.11
    );
    this.group.add(shipParticles);

    // =========================================================================
    // ZONE 1: DETENTION BLOCK & 2-TIER CELLBLOCK PIT (Z: +16 .. -26)
    // =========================================================================
    // Holding Cell #4 (X: -5..+5, Z: +6..+16, H: 4.5m)
    addBox(0, -0.25, 11, 10, 0.5, 10, floorMat, true);
    addBox(0, 4.5, 11, 10, 0.5, 10, darkMetalMat, true);
    addBox(0, 2.25, 16, 10, 4.5, 0.6, hullMat, true);
    addBox(5, 2.25, 11, 0.6, 4.5, 10, hullMat, true);
    // West cell wall with Secret Vent Opening at Z = +9.5..+12.5 (3.0m wide x 2.15m clear!)
    addBox(-5, 2.25, 7.75, 0.6, 4.5, 3.5, hullMat, true);
    addBox(-5, 2.25, 14.25, 0.6, 4.5, 3.5, hullMat, true);
    addBox(-5, 3.35, 11, 0.6, 2.3, 3.0, hullMat, true);
    addBox(-5, 2.22, 11, 0.72, 0.16, 3.0, amberVentMat, false);

    // West Secret Flank Vent Alley (X: -13..-5, Z: +6..+13, H: 3.6m)
    addBox(-9, -0.25, 9.5, 8, 0.5, 7, floorMat, true);
    addBox(-9, 3.6, 9.5, 8, 0.4, 7, darkMetalMat, true);
    addBox(-13, 1.8, 9.5, 0.6, 3.6, 7, hullMat, true);
    addBox(-9, 1.8, 13, 8, 3.6, 0.6, hullMat, true);

    // Holding Cell Laser Barrier at Z = +6 — crystal-clear laser bars (no murky cyan screen wash!)
    const barrierMat = new THREE.MeshStandardMaterial({
      color: 0x3ef3ff,
      emissive: 0x1a8da0,
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cellPane = addBox(0, 2.1, 6.0, 9.4, 4.2, 0.18, barrierMat, true, 'cell_barrier');
    this.cellBarrierMeshes.push(cellPane);
    const laserBarMat = new THREE.MeshBasicMaterial({ color: 0x52f7ff, transparent: true, opacity: 0.85 });
    for (let bx = -3.6; bx <= 3.6; bx += 1.2) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 4.2, 8), laserBarMat);
      bar.position.set(bx, 2.1, 6.0);
      this.group.add(bar);
      this.cellBarrierMeshes.push(bar);
    }
    // Industrial Pipe Runs inside Holding Cell & Cellblock walls (Act 2 Corridor concept match!)
    addWallPipeRun(4.55, 0.65, 11, 9.2, 'z');
    addWallPipeRun(-13.55, 0.8, -5, 20, 'z');
    addWallPipeRun(13.55, 0.8, -5, 20, 'z');
    addWallPipeRun(-17.55, 0.9, -54, 52, 'z');
    addWallPipeRun(17.55, 0.9, -54, 52, 'z');

    // HERO PROP #4: Holding Cell Laser Lock at (2.4, 1.35, 6.6)
    this.cellLaserLock = createHoldingCellLaserLock();
    this.cellLaserLock.group.position.set(2.4, 1.35, 6.6);
    this.group.add(this.cellLaserLock.group);
    physics.addStaticBox(2.4, 1.35, 6.6, 0.62, 0.78, 0.28);
    this.interactables.push({
      id: 'cell_override',
      label: 'OVERLOAD CELL FORCE-FIELD [E]',
      position: new THREE.Vector3(2.4, 1.35, 6.6),
      radius: 3.0,
      active: true,
      onInteract: () => this.openHoldingCell(),
    });

    // Main 2-Tier Cellblock Arena (X: -14..+14, Z: +6..-16, H: 8.0m)
    addBox(0, -0.25, -5, 28, 0.5, 22, floorMat, true);
    addBox(0, 8.0, -5, 28, 0.5, 22, darkMetalMat, true);
    addBox(-14, 4.0, -5, 0.6, 8.0, 22, hullMat, true);
    addBox(14, 4.0, -5, 0.6, 8.0, 22, hullMat, true);
    addBox(9.5, 4.0, 6, 9, 8.0, 0.6, hullMat, true);
    addBox(0, 6.25, 6, 10, 3.5, 0.6, hullMat, true);
    addBox(-9, 5.8, 6, 8, 4.4, 0.6, hullMat, true);
    // North wall with 10m central Airlock portal (X: -5..+5)
    addBox(-9.5, 4.0, -16, 9, 8.0, 0.6, hullMat, true);
    addBox(9.5, 4.0, -16, 9, 8.0, 0.6, hullMat, true);
    addBox(0, 6.3, -16, 10, 3.4, 0.6, hullMat, true);

    // Evidence Cart + Weapon #1 (Chef's Knife), Cover Crates & Recipe Page #1
    addBox(-3.5, 0.5, 1.5, 1.8, 1.0, 1.2, darkMetalMat, true);
    this.spawnWeaponPickup('knife', new THREE.Vector3(-3.5, 1.35, 1.5));
    addBox(3.6, 0.7, -3.5, 2.2, 1.4, 1.8, hazardMat, true);
    addBox(-4.2, 0.7, -8.5, 2.4, 1.4, 1.8, darkMetalMat, true);
    addBox(0, 0.65, -11.5, 4.2, 1.3, 1.2, hazardMat, true);
    addPagePedestalBase(1, 10.5, 0.0, -3.5, 0xffae2b);
    this.spawnPagePickup(1, new THREE.Vector3(10.5, 1.2, -3.5));

    // Upper Security Catwalk (Y = 3.8m) + West Stepped Ramp + East Jump Pad
    addBox(0, 3.8, -14, 28, 0.42, 4.0, catwalkMat, true);
    addBox(-11.75, 3.8, -8, 4.5, 0.42, 8.0, catwalkMat, true);
    addBox(11.75, 3.8, -5.5, 4.5, 0.42, 13.0, catwalkMat, true);
    addSteppedRamp({
      axis: 'z',
      startCoord: 4.5,
      endCoord: -4.0,
      fixedCoord: -11.75,
      width: 3.6,
      yStart: 0,
      yEnd: 3.8,
    });
    addJumpPad(11.5, 0.12, 3.5, 5.2, 15.2);

    // Detention Stylization: Subtle cool industrial overhead shaft (no blinding teal wash!), Arches, Console, Cryo Caustic Puddle
    const cellShaft = ModelFactory.createVolumetricShaft(0.85, 1.8, 4.2, 0xc8e4f5, 0.045);
    cellShaft.position.set(0, 2.2, 9.2);
    this.group.add(cellShaft);
    if (cellShaft.userData.animatedShaderMat) this.animatedShaderMats.push(cellShaft.userData.animatedShaderMat);

    for (const az of [-2.0, -8.5, -14.5]) {
      const arch = ModelFactory.createSciFiCorridorArch(27.2, 7.6, az === -8.5 ? 0xff5da2 : 0x2cf4e6);
      arch.position.set(0, 0, az);
      this.group.add(arch);
    }
    const detConsole = ModelFactory.createSciFiConsole('CELL-04 LOCK', '#2cf4e6');
    detConsole.position.set(12.2, 0, 0.5);
    detConsole.rotation.y = -Math.PI / 2;
    this.group.add(detConsole);

    const cryoPuddleMat = createWaterCausticsMaterial({
      baseColor: 0x0b2a3d,
      causticColor: 0x4ef6ff,
      opacity: 0.44,
      scale: 5.5,
      speed: 0.9,
    });
    const cryoPuddle = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.4), cryoPuddleMat);
    cryoPuddle.rotation.x = -Math.PI / 2;
    cryoPuddle.position.set(0.2, 0.024, -7.2);
    this.group.add(cryoPuddle);
    this.animatedShaderMats.push(cryoPuddleMat);

    for (let i = 0; i < 6; i++) {
      const flour = new THREE.Mesh(
        new THREE.CircleGeometry(0.42 + (i % 3) * 0.18, 10),
        new THREE.MeshBasicMaterial({ color: 0xfff3d6, transparent: true, opacity: 0.52 })
      );
      flour.rotation.x = -Math.PI / 2;
      flour.position.set(Math.sin(i) * 1.6, 0.02, -3.5 - i * 2.5);
      this.group.add(flour);
    }

    // Detention Exit Airlock Chokepoint (X: -5..+5, Z: -16..-26, H: 4.6m) + Weapon #2 (Frosting)
    addBox(0, -0.25, -21, 10, 0.5, 10, floorMat, true);
    addBox(0, 4.6, -21, 10, 0.5, 10, darkMetalMat, true);
    addBox(-5, 2.3, -21, 0.6, 4.6, 10, hullMat, true);
    addBox(5, 2.3, -21, 0.6, 4.6, 10, hullMat, true);
    addBox(0, 0.45, -21.0, 1.6, 0.9, 1.2, hazardMat, true);
    this.spawnWeaponPickup('frosting', new THREE.Vector3(0.0, 1.25, -21.0));
    addSign(0, 3.6, -25.4, 0, 'CRYO-CARGO TRENCH', 'SECTOR 2 CONVEYOR BAY', '#2cf4e6');

    addLightAnchor(0, 4.1, 10.5, 0xc8e4f5, 2.4, 15, false);
    addLightAnchor(0, 7.2, -5.0, 0xb8dcf0, 3.4, 24, true);
    addLightAnchor(0, 4.1, -21.0, 0xffb85c, 2.8, 16, false);

    // =========================================================================
    // ZONE 2: CRYO-CARGO CONVEYOR TRENCH (X: -18..+18, Z: -26..-82, H: 11.0m)
    // =========================================================================
    addBox(0, -0.25, -54, 36, 0.5, 56, floorMat, true);
    addBox(0, 11.0, -54, 36, 0.5, 56, darkMetalMat, true);
    addBox(-18, 5.5, -54, 0.7, 11.0, 56, hullMat, true);
    addBox(18, 5.5, -54, 0.7, 11.0, 56, hullMat, true);
    // South & North bulkhead walls with 10m central portals
    addBox(-11.5, 5.5, -26, 13, 11.0, 0.7, hullMat, true);
    addBox(11.5, 5.5, -26, 13, 11.0, 0.7, hullMat, true);
    addBox(0, 7.8, -26, 10, 6.4, 0.7, hullMat, true);
    addBox(-11.5, 5.5, -82, 13, 11.0, 0.7, hullMat, true);
    addBox(11.5, 5.5, -82, 13, 11.0, 0.7, hullMat, true);
    addBox(0, 8.2, -82, 10, 5.6, 0.7, hullMat, true);

    // Center Raised Conveyor Spine + Staggered Freight Shipping Containers
    addBox(0, 0.42, -53, 4.8, 0.85, 42, darkMetalMat, true);
    for (const [cx, cz] of [
      [-8.5, -38],
      [8.5, -38],
      [-8.5, -50],
      [8.5, -50],
      [-8.5, -62],
      [8.5, -62],
    ]) {
      const container = addBox(cx, 1.15, cz, 3.2, 2.3, 5.4, cx < 0 ? cryoMat : hazardMat, true);
      addInkOutline(container, 1.015);
    }
    addBox(0, 0.85, -75, 8.4, 1.7, 1.6, hazardMat, true);

    // Elevated West & East Crane Gantries (Y = 4.4m) + Mid-Trench Cross-Bridge (Z = -54)
    addBox(-15.25, 4.4, -56, 5.5, 0.45, 40, catwalkMat, true);
    addBox(15.25, 4.4, -56, 5.5, 0.45, 40, catwalkMat, true);
    addBox(0, 4.4, -54, 25.0, 0.45, 5.0, catwalkMat, true);
    addBox(-5.5, 5.2, -51.7, 3.6, 1.15, 0.35, darkMetalMat, true);
    addBox(5.5, 5.2, -51.7, 3.6, 1.15, 0.35, darkMetalMat, true);

    // West Gantry Ramp + East Gantry Jump Pad
    addSteppedRamp({
      axis: 'z',
      startCoord: -27.5,
      endCoord: -36.0,
      fixedCoord: -15.25,
      width: 4.4,
      yStart: 0,
      yEnd: 4.4,
    });
    addJumpPad(15.0, 0.12, -31.5, 5.8, 16.0);

    // Weapon #3 (Hand Mixer) on Mid-Trench Cross-Bridge, Weapon #4 (Boomerang) on East Crane Gantry
    this.spawnWeaponPickup('mixer', new THREE.Vector3(0.0, 5.15, -54.0));
    this.spawnWeaponPickup('boomerang', new THREE.Vector3(15.25, 5.15, -64.0));

    // Recipe Page #2 (West Gantry) + Medkit
    addPagePedestalBase(2, -15.5, 4.625, -72.0, 0xff5da2);
    this.spawnPagePickup(2, new THREE.Vector3(-15.5, 5.5, -72.0));
    this.spawnMedkit(new THREE.Vector3(15.2, 5.3, -72.0));

    for (const tz of [-36, -54, -72]) {
      const tArch = ModelFactory.createSciFiCorridorArch(35.0, 10.6, tz === -54 ? 0xffae2b : 0x2cf4e6);
      tArch.position.set(0, 0, tz);
      this.group.add(tArch);
    }
    addSign(0, 4.5, -81.3, 0, 'CENTRAL ATRIUM', '3-TIER REACTOR HUB • W: MESS HALL • E: HYDRO', '#7b4dff');
    addLightAnchor(0, 9.8, -38, 0x2cf4e6, 4.6, 30, false);
    addLightAnchor(0, 9.8, -54, 0xffae2b, 4.8, 32, false);
    addLightAnchor(0, 9.8, -72, 0xff5da2, 4.4, 28, true);

    // =========================================================================
    // ZONE 3: 3-TIER CENTRAL CULINARY ATRIUM HUB (X: -22..+22, Z: -82..-126, H: 14m)
    // =========================================================================
    addBox(0, -0.25, -104, 44, 0.5, 44, floorMat, true);
    addBox(-14, 14.0, -104, 16, 0.6, 44, darkMetalMat, true);
    addBox(14, 14.0, -104, 16, 0.6, 44, darkMetalMat, true);
    addBox(0, 14.0, -86, 12, 0.6, 8, darkMetalMat, true);
    addBox(0, 14.0, -122, 12, 0.6, 8, darkMetalMat, true);

    // West & East Atrium Walls with Main Wing Portals (Z = -99..-109) + Return Shortcuts (Z = -117..-125)
    for (const wx of [-22, 22]) {
      addBox(wx, 7.0, -90.5, 0.7, 14.0, 17, hullMat, true);
      addBox(wx, 7.0, -113, 0.7, 14.0, 8, hullMat, true);
      addBox(wx, 7.0, -125.5, 0.7, 14.0, 1, hullMat, true);
      addBox(wx, 10.25, -104, 0.7, 7.5, 10, hullMat, true);
      if (wx < 0) {
        addBox(wx, 9.1, -121, 0.7, 9.8, 8, hullMat, true);
      } else {
        addBox(wx, 2.1, -121, 0.7, 4.2, 8, hullMat, true);
        addBox(wx, 11.3, -121, 0.7, 5.4, 8, hullMat, true);
      }
    }

    // North Atrium Wall (Z = -126) with 12m Blast Door Portal (X = -6..+6)
    addBox(-14, 7.0, -126, 16, 14.0, 0.8, hullMat, true);
    addBox(14, 7.0, -126, 16, 14.0, 0.8, hullMat, true);
    addBox(0, 9.75, -126, 12, 8.5, 0.8, hullMat, true);

    // North Blast Door (locked until West & East Power Couplings activated!)
    this.northDoorMesh = addBox(0, 2.75, -126, 12.0, 5.5, 0.5, hazardMat, true, 'north_door');
    const northConsole = ModelFactory.createSciFiConsole('PROMENADE SEAL', '#ffae2b');
    northConsole.position.set(7.5, 0, -124.2);
    this.group.add(northConsole);
    physics.addStaticBox(7.5, 0.9, -124.2, 1.4, 1.8, 0.9);
    this.interactables.push({
      id: 'north_console',
      label: 'OPEN PROMENADE BLAST DOOR [E]',
      position: new THREE.Vector3(7.5, 1.4, -124.2),
      radius: 3.4,
      active: true,
      onInteract: () => {
        if (this.westCouplingActive && this.eastCouplingActive) {
          this.unlockNorthDoor();
        } else {
          const total = (this.westCouplingActive ? 1 : 0) + (this.eastCouplingActive ? 1 : 0);
          this.callbacks.onToast(`NEED WEST & EAST COUPLINGS (${total}/2)`);
          this.callbacks.onSubtitle(
            'SHIP COMPUTER',
            `Promenade Blast Door sealed! Power both West Freezer & East Hydroponics couplings (${total}/2).`,
            4.8
          );
        }
      },
    });

    // Central Holo-Donut Culinary Reactor Core + Volumetric Shaft + Ground Cover Barricades
    const corePlinth = addBox(0, 0.7, -104, 8.0, 1.4, 8.0, darkMetalMat, true);
    addInkOutline(corePlinth, 1.02);
    const holoDonut = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.72, 14, 28),
      createStylizedMaterial({
        color: 0xff5da2,
        emissive: 0xff5da2,
        emissiveIntensity: 0.78,
        rimColor: 0x2cf4e6,
      })
    );
    holoDonut.position.set(0, 4.2, -104);
    addInkOutline(holoDonut, 1.03);
    this.group.add(holoDonut);
    this.spinProps.push(holoDonut);

    const atriumShaft = ModelFactory.createVolumetricShaft(2.4, 5.2, 13.8, 0x7b4dff, 0.14);
    atriumShaft.position.set(0, 6.9, -104);
    this.group.add(atriumShaft);
    if (atriumShaft.userData.animatedShaderMat) this.animatedShaderMats.push(atriumShaft.userData.animatedShaderMat);

    // Real-time Planar Mirror Deck around Atrium Core (single-Reflector gated in update!)
    this.atriumReflector = new Reflector(new THREE.CircleGeometry(7.6, 32), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x4c4875,
      multisample: 0,
    });
    this.atriumReflector.rotation.x = -Math.PI / 2;
    this.atriumReflector.position.set(0, 0.012, -104);
    this.atriumReflector.visible = false;
    this.atriumReflector.userData.skipNormalOutline = true;
    this.group.add(this.atriumReflector);

    for (const [bx, bz] of [
      [-11, -94],
      [11, -94],
      [-11, -114],
      [11, -114],
    ]) {
      addBox(bx, 0.8, bz, 4.0, 1.6, 1.6, darkMetalMat, true);
    }
    this.spawnMedkit(new THREE.Vector3(0, 1.9, -99.5));

    // Tier 2 Mezzanine Ring (Y = 4.2m) + 4 Corner Jump Pads + Weapon #5 (Waffle Shield)
    addBox(-19.75, 4.2, -104, 4.5, 0.45, 44, catwalkMat, true);
    addBox(19.75, 4.2, -104, 4.5, 0.45, 44, catwalkMat, true);
    addBox(0, 4.2, -84.25, 35, 0.45, 4.5, catwalkMat, true);
    addBox(0, 4.2, -123.75, 35, 0.45, 4.5, catwalkMat, true);
    for (const [jx, jz] of [
      [-15.2, -88],
      [15.2, -88],
      [-15.2, -120],
      [15.2, -120],
    ]) {
      addJumpPad(jx, 0.12, jz, 5.2, 15.6);
    }
    this.spawnWeaponPickup('waffle', new THREE.Vector3(-19.75, 4.95, -104.0));

    // Tier 3 Upper Reactor Gantry (Y = 8.4m) + Tier-2 Jump Pads + Recipe Page #3
    addBox(0, 8.4, -104, 35.0, 0.45, 4.2, catwalkMat, true);
    addJumpPad(-19.5, 4.52, -97.5, 5.2, 15.6);
    addJumpPad(19.5, 4.52, -97.5, 5.2, 15.6);
    addPagePedestalBase(3, 0.0, 8.625, -104.0, 0x2cf4e6);
    this.spawnPagePickup(3, new THREE.Vector3(0, 9.5, -104));

    addSign(-21.4, 5.5, -104, Math.PI / 2, 'MESS HALL & FREEZER', '← TEST KITCHEN & WEST COUPLING', '#ff5da2');
    addSign(21.4, 5.5, -104, -Math.PI / 2, 'HYDROPONICS CHASM', 'BIO-DOME & EAST COUPLING →', '#7dff5b');
    addSign(0, 6.6, -125.3, 0, 'ORBITAL PROMENADE', 'REQUIRES WEST + EAST POWER COUPLINGS', '#ffae2b');

    addLightAnchor(0, 11.5, -104, 0x7b4dff, 5.4, 38, false);
    addLightAnchor(-14, 7.2, -104, 0xff5da2, 4.2, 26, false);
    addLightAnchor(14, 7.2, -104, 0x7dff5b, 4.2, 26, false);
    addLightAnchor(0, 6.2, -122, 0xffae2b, 3.8, 22, true);

    // =========================================================================
    // ZONE 4A (WEST): MESS HALL, TEST KITCHEN, PANTRY VAULT & SUB-ZERO FREEZER
    // =========================================================================
    // 4A-1 Entry Corridor (X: -22..-38, Z: -98..-110, H: 6.5m)
    addBox(-30, -0.25, -104, 16, 0.5, 12, floorMat, true);
    addBox(-30, 6.5, -104, 16, 0.5, 12, darkMetalMat, true);
    addBox(-30, 3.25, -110, 16, 6.5, 0.6, hullMat, true);
    addBox(-24, 3.25, -98, 4, 6.5, 0.6, hullMat, true);
    addBox(-32, -0.25, -92, 12, 0.5, 12, floorMat, true);
    addBox(-32, 8.5, -92, 12, 0.5, 12, darkMetalMat, true);
    addBox(-26, 4.25, -92, 0.6, 8.5, 12, hullMat, true);
    addBox(-32, 4.25, -86, 12, 8.5, 0.6, hullMat, true);

    // Cafeteria Overlook Ramp & Balcony (Y = 3.8m) + Weapon #6 (Cookie Press)
    addSteppedRamp({
      axis: 'x',
      startCoord: -27.5,
      endCoord: -36.0,
      fixedCoord: -90.5,
      width: 4.5,
      yStart: 0,
      yEnd: 3.8,
    });
    addBox(-42, 3.8, -89.5, 12, 0.45, 7.0, catwalkMat, true);
    this.spawnWeaponPickup('cookie', new THREE.Vector3(-42.0, 4.55, -89.5));

    // 4A-2 Test Kitchen Comedy Arena (X: -38..-68, Z: -86..-117, H: 8.5m)
    addBox(-53, -0.25, -101.5, 30, 0.5, 31, floorMat, true);
    addBox(-53, 8.5, -101.5, 30, 0.5, 31, darkMetalMat, true);
    addBox(-53, 4.25, -117, 30, 8.5, 0.6, hullMat, true);
    addBox(-38, 4.25, -113.5, 0.6, 8.5, 7, hullMat, true);
    // North wall (Z = -86) with Secret Pantry Vent Opening at X = -57.6..-54.4 (3.2m wide x 2.15m clear!)
    addBox(-46.2, 4.25, -86, 16.4, 8.5, 0.6, hullMat, true);
    addBox(-62.8, 4.25, -86, 10.4, 8.5, 0.6, hullMat, true);
    addBox(-56, 5.35, -86, 3.2, 6.3, 0.6, hullMat, true);
    addBox(-56, 2.22, -86, 3.2, 0.16, 0.72, amberVentMat, false);
    // West wall (X = -68) with 8m Freezer portal at Z = -106..-114
    addBox(-68, 4.25, -96, 0.6, 8.5, 20, hullMat, true);
    addBox(-68, 4.25, -115.5, 0.6, 8.5, 3, hullMat, true);
    addBox(-68, 6.5, -110, 0.6, 4.0, 8, hullMat, true);

    // Hidden Dry Goods Pantry Vault (X: -64..-48, Z: -76..-86, H: 4.5m) + Recipe Page #4
    addBox(-56, -0.25, -81, 16, 0.5, 10, floorMat, true);
    addBox(-56, 4.5, -81, 16, 0.5, 10, copperMat, true);
    addBox(-56, 2.25, -76, 16, 4.5, 0.6, hullMat, true);
    addBox(-64, 2.25, -81, 0.6, 4.5, 10, hullMat, true);
    addBox(-48, 2.25, -81, 0.6, 4.5, 10, hullMat, true);
    addPagePedestalBase(4, -56.0, 0.0, -80.0, 0xff7b29);
    this.spawnPagePickup(4, new THREE.Vector3(-56, 1.25, -80));

    // Test Kitchen Comedy Prep Islands — Commercial Stainless-Steel Tables + Batter Splatters + Overhead Pot Rack!
    const addStainlessPrepTable = (tx: number, tz: number, sx: number, sz: number): void => {
      // Solid collider matching exact GrayboxWorld footprint
      physics.addStaticBox(tx, 0.55, tz, sx, 1.1, sz);
      // Brushed stainless steel top + lower rack shelf + 4 legs + industrial cabinet base
      const top = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.1, sz), steelTableMat);
      top.position.set(tx, 1.05, tz);
      top.castShadow = true;
      top.receiveShadow = true;
      addInkOutline(top, 1.02);
      const body = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.9, 0.78, sz * 0.86), darkMetalMat);
      body.position.set(tx, 0.56, tz);
      body.castShadow = true;
      body.receiveShadow = true;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.94, 0.06, sz * 0.9), pipeMat);
      shelf.position.set(tx, 0.2, tz);
      this.group.add(top, body, shelf);
    };

    // 1. Speed-10 Stand Mixer Arena (-54, 1.12, -104) with Splattered Batter + Overhead Pot Hook Rack + White Spotlight!
    addStainlessPrepTable(-54, -104, 4.2, 2.6);
    this.chaoticMixerProp = createStandMixer(true);
    this.chaoticMixerProp.group.position.set(-54, 1.12, -104);
    this.chaoticMixerProp.headPivot.rotation.z = 0.24;
    this.group.add(this.chaoticMixerProp.group);
    // Creamy batter splatter puddles, tabletop whisk, rolling pin & dripping batter edge (Act 3 concept art!)
    const batterSplatterMat = new THREE.MeshStandardMaterial({ color: 0xf0ddb3, roughness: 0.28, metalness: 0.05 });
    for (const [bx, by, bz, br] of [
      [-53.2, 1.11, -103.6, 0.52],
      [-54.8, 1.11, -104.3, 0.36],
      [-52.6, 0.02, -102.5, 0.82],
      [-55.2, 0.02, -105.4, 0.58],
    ]) {
      const sp = new THREE.Mesh(new THREE.CircleGeometry(br, 14), batterSplatterMat);
      sp.rotation.x = -Math.PI / 2;
      sp.position.set(bx, by, bz);
      this.group.add(sp);
    }
    const messPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.48, 12),
      createStylizedMaterial({ color: 0xba7c42, roughness: 0.62 })
    );
    messPin.rotation.z = Math.PI / 2;
    messPin.rotation.y = 0.32;
    messPin.position.set(-52.5, 1.15, -103.5);
    addInkOutline(messPin, 1.04);
    const messWhisk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.34, 8), steelTableMat);
    messWhisk.rotation.z = Math.PI / 2;
    messWhisk.rotation.y = -0.45;
    messWhisk.position.set(-53.0, 1.13, -104.6);
    this.group.add(messPin, messWhisk);
    // Overhead Stainless Pot-Hook Rack & Crisp White Volumetric Spotlight cutting through Flour Mist!
    const hookBar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.08), steelTableMat);
    hookBar.position.set(-54, 4.1, -104);
    this.group.add(hookBar);
    for (const hx of [-55.6, -54.5, -53.4, -52.4]) {
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 6, 12, Math.PI * 1.4), steelTableMat);
      hook.position.set(hx, 3.92, -104);
      this.group.add(hook);
    }
    const mixerShaft = ModelFactory.createVolumetricShaft(1.1, 3.0, 8.2, 0xfff0d4, 0.15);
    mixerShaft.position.set(-54, 4.1, -104);
    this.group.add(mixerShaft);
    if (mixerShaft.userData.animatedShaderMat) this.animatedShaderMats.push(mixerShaft.userData.animatedShaderMat);
    this.bubbles.push({
      id: 'bubble_mixer',
      position: new THREE.Vector3(-54, 3.1, -104),
      text: '🛸 "IT’S AT SPEED 10! MY TENTACLE IS STUCK IN THE DOUGH HOOK!"',
      active: true,
    });

    // 2. Rolling Pin Binoculars Vignette (-48, 0.55, -96) + Weapon #7 (Rolling Pin)
    addStainlessPrepTable(-48, -96, 3.2, 1.8);
    this.spawnWeaponPickup('rollingpin', new THREE.Vector3(-48.0, 1.65, -96.0));
    this.bubbles.push({
      id: 'bubble_rollingpin',
      position: new THREE.Vector3(-48, 2.7, -96),
      text: '🛸 "BROKEN EARTH TELESCOPE! EVERYTHING LOOKS LIKE WOOD!"',
      active: true,
    });

    // 3. Stolen Microwave Plasma Vignette (-60, 0.55, -112) + Weapon #8 (Blowtorch)
    addStainlessPrepTable(-60, -112, 3.2, 1.8);
    const micro = addBox(
      -60.6,
      1.42,
      -112.4,
      0.95,
      0.62,
      0.68,
      createStylizedMaterial({ color: 0xe8e9f2, rimColor: 0x7dff5b }),
      false
    );
    addInkOutline(micro, 1.03);
    const microGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.34),
      new THREE.MeshBasicMaterial({ color: 0x7dff5b })
    );
    microGlass.position.set(-60.11, 1.42, -112.4);
    microGlass.rotation.y = Math.PI / 2;
    this.group.add(microGlass);
    this.spawnWeaponPickup('torch', new THREE.Vector3(-60.0, 1.65, -112.0));
    this.bubbles.push({
      id: 'bubble_microwave',
      position: new THREE.Vector3(-60, 2.7, -112),
      text: '🛸 "9000 WATTS! THE GLOWING PLASMA ROCK IS ALMOST AL DENTE!"',
      active: true,
    });

    // 4. Oven Mitt Admiration Vignette + Medkit (-48, 0.55, -112)
    addStainlessPrepTable(-48, -112, 3.2, 1.8);
    this.spawnMedkit(new THREE.Vector3(-48, 1.45, -112));
    this.bubbles.push({
      id: 'bubble_mitts',
      position: new THREE.Vector3(-44, 2.7, -106),
      text: '🛸 "BEHOLD! EMPEROR OF SOFT HANDS! ZERO PLASMA DEFENSE, MAXIMUM COZY!"',
      active: true,
    });

    addWallPipeRun(-53, 5.2, -116.5, 28, 'x');
    addWallPipeRun(-67.5, 1.4, -101.5, 28, 'z');
    for (const mx of [-42, -54, -64]) {
      const mArch = ModelFactory.createSciFiCorridorArch(30.4, 8.2, mx === -54 ? 0xdff2ff : 0x56c8e0);
      mArch.rotation.y = Math.PI / 2;
      mArch.position.set(mx, 0, -101.5);
      this.group.add(mArch);
    }
    const messConsole = ModelFactory.createSciFiConsole('MIXER LAB', '#ff5da2');
    messConsole.position.set(-40, 0, -114);
    messConsole.rotation.y = Math.PI;
    this.group.add(messConsole);

    // 4A-3 Sub-Zero Walk-In Cryo Freezer (X: -68..-84, Z: -94..-126, H: 7.0m)
    addBox(-76, -0.25, -110, 16, 0.5, 32, cryoMat, true);
    addBox(-76, 7.0, -110, 16, 0.5, 32, darkMetalMat, true);
    addBox(-84, 3.5, -110, 0.7, 7.0, 32, cryoMat, true);
    addBox(-76, 3.5, -94, 16, 7.0, 0.7, cryoMat, true);
    addBox(-76, 3.5, -126, 16, 7.0, 0.7, cryoMat, true);
    addBox(-76, 1.5, -103, 1.4, 3.0, 6.0, cryoMat, true);
    addBox(-76, 1.5, -115, 1.4, 3.0, 6.0, cryoMat, true);
    addPagePedestalBase(5, -80.0, 0.0, -98.0, 0xc77dff);
    this.spawnPagePickup(5, new THREE.Vector3(-80, 1.25, -98));

    // West Power Coupling Console (-78, 1.5, -121)
    addBox(-78, 0.65, -121, 1.6, 1.3, 1.6, hazardMat, true);
    this.westCouplingMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 1.8, 14),
      magentaCoreMat
    );
    this.westCouplingMesh.position.set(-78, 2.2, -121);
    this.group.add(this.westCouplingMesh);
    this.interactables.push({
      id: 'west_coupling',
      label: 'POWER WEST CRYO COUPLING [E]',
      position: new THREE.Vector3(-78, 1.5, -121),
      radius: 3.4,
      active: true,
      onInteract: () => {
        if (this.westCouplingActive) return;
        this.westCouplingActive = true;
        if (this.westCouplingMesh && this.greenActiveMat) {
          this.westCouplingMesh.material = this.greenActiveMat;
        }
        const item = this.interactables.find((i) => i.id === 'west_coupling');
        if (item) item.active = false;
        const total = (this.westCouplingActive ? 1 : 0) + (this.eastCouplingActive ? 1 : 0);
        this.callbacks.onCouplingActivated('west', total);
        if (total >= 2) this.unlockNorthDoor();
      },
    });

    // Zero-Backtrack Cryo Service Return Tunnel (X: -68..-22, Z: -117..-125, H: 4.2m)
    addBox(-45, -0.25, -121, 46, 0.5, 8, floorMat, true);
    addBox(-45, 4.2, -121, 46, 0.5, 8, darkMetalMat, true);
    addBox(-45, 2.1, -125, 46, 4.2, 0.6, hullMat, true);

    // Crisp industrial overhead spotlights in Mess Hall (replaces pink flood — exact Act 3 concept match!)
    addLightAnchor(-32, 6.2, -104, 0xcce8f5, 4.2, 26, false);
    addLightAnchor(-54, 7.8, -101.5, 0xfff0d4, 5.2, 32, false);
    addLightAnchor(-56, 3.8, -81, 0xffbe55, 3.6, 18, false);
    addLightAnchor(-76, 6.2, -110, 0x74e8ff, 4.4, 28, true);

    // =========================================================================
    // ZONE 4B (EAST): HYDROPONICS BIO-DOME CHASM & UPPER CONTROL DECK
    // =========================================================================
    addBox(30, -0.25, -104, 16, 0.5, 12, floorMat, true);
    addBox(30, 6.5, -104, 16, 0.5, 12, darkMetalMat, true);
    addBox(30, 3.25, -98, 16, 6.5, 0.6, hullMat, true);
    addBox(30, 3.25, -110, 16, 6.5, 0.6, hullMat, true);

    // Descending Wide Ramp into Sunken Bio-Dome Basin (X: +35..+42, Y: 0 -> -2.0m)
    addSteppedRamp({
      axis: 'x',
      startCoord: 36.0,
      endCoord: 42.0,
      fixedCoord: -104,
      width: 7.5,
      yStart: 0,
      yEnd: -2.0,
    });

    // 4B-2 Sunken Bio-Dome Basin (X: +38..+70, Z: -86..-117, Floor Y = -2.0m, Ceiling Y = 12.5m)
    addBox(54, -2.25, -101.5, 32, 0.5, 31, floorMat, true);
    addBox(54, 12.5, -101.5, 32, 0.6, 31, darkMetalMat, true);
    addBox(54, 5.25, -86, 32, 14.5, 0.7, hydroWallMat, true);
    addBox(54, 5.25, -117, 32, 14.5, 0.7, hydroWallMat, true);
    addBox(38, 5.25, -92, 0.7, 14.5, 12, hydroWallMat, true);
    addBox(38, 5.25, -113.5, 0.7, 14.5, 7, hydroWallMat, true);
    addBox(38, 9.5, -104, 0.7, 6.0, 12, hydroWallMat, true);
    addBox(70, 2.0, -101.5, 0.8, 8.0, 31, hydroWallMat, true);

    // Sunken Bio-Dome Planar Reflector + Animated Voronoi Water Caustics + Wall Caustics!
    this.hydroReflector = new Reflector(new THREE.PlaneGeometry(30.4, 29.6), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x2f6b66,
      multisample: 0,
    });
    this.hydroReflector.rotation.x = -Math.PI / 2;
    this.hydroReflector.position.set(54, -1.94, -101.5);
    this.hydroReflector.visible = false;
    this.group.add(this.hydroReflector);

    const hydroCausticsMat = createWaterCausticsMaterial({
      baseColor: 0x0a383a,
      causticColor: 0x6dffcf,
      opacity: 0.36,
      scale: 9.0,
      speed: 1.05,
    });
    const hydroWater = new THREE.Mesh(new THREE.PlaneGeometry(30.4, 29.6), hydroCausticsMat);
    hydroWater.rotation.x = -Math.PI / 2;
    hydroWater.position.set(54, -1.86, -101.5);
    this.group.add(hydroWater);
    this.animatedShaderMats.push(hydroCausticsMat);

    const wallCausticMat = createWaterCausticsMaterial({
      baseColor: 0x000000,
      causticColor: 0x4ef6c8,
      opacity: 0.24,
      scale: 7.0,
      speed: 0.95,
      additive: true,
    });
    const wallCausticN = new THREE.Mesh(new THREE.PlaneGeometry(30, 4.4), wallCausticMat);
    wallCausticN.position.set(54, 0.2, -116.55);
    const wallCausticS = new THREE.Mesh(new THREE.PlaneGeometry(30, 4.4), wallCausticMat);
    wallCausticS.rotation.y = Math.PI;
    wallCausticS.position.set(54, 0.2, -86.45);
    this.group.add(wallCausticN, wallCausticS);
    this.animatedShaderMats.push(wallCausticMat);

    // 6 Bioluminescent SSS Spice Vats + Northern Sunken Island + Recipe Page #6
    const podMat = createStylizedMaterial({
      color: 0x39ff9c,
      emissive: 0x16b874,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.8,
      rimColor: 0x2cf4e6,
      sssColor: 0x7dff9a,
      sssStrength: 0.55,
    });
    for (const [vx, vz] of [
      [46, -93],
      [46, -111],
      [55, -104],
      [64, -93],
      [64, -111],
      [55, -91],
    ]) {
      const vatBase = addBox(vx, -1.3, vz, 2.4, 1.4, 2.4, darkMetalMat, true);
      addInkOutline(vatBase, 1.02);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 2.8, 14), podMat);
      pod.position.set(vx, 0.7, vz);
      this.group.add(pod);
    }

    // Cactus / Spice-Pod Frosting Comedy Vignette in Sunken Basin
    const cactus = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 1.3, 6, 12),
      createStylizedMaterial({ color: 0x52ff78, emissive: 0x1e6633, emissiveIntensity: 0.45, rimColor: 0xff5da2 })
    );
    cactus.position.set(48.5, -1.0, -94.5);
    addInkOutline(cactus, 1.04);
    this.group.add(cactus);
    this.bubbles.push({
      id: 'bubble_cactus',
      position: new THREE.Vector3(48.5, 0.5, -94.5),
      text: '🛸 "I PIPED ICING ON THE VENOM-CACTUS! WHY IS IT HISSING?!"',
      active: true,
    });

    addBox(56, -1.55, -114, 4.4, 0.9, 4.0, catwalkMat, true);
    addPagePedestalBase(6, 56.0, -1.1, -114.0, 0x7dff5b);
    this.spawnPagePickup(6, new THREE.Vector3(56, -0.5, -114));

    // Mid-Tier Suspended Chasm Bridges (Y = 2.2m) + Basin Jump Pads + Weapon #9 (Steam Wand)
    addBox(55, 2.2, -104, 24, 0.45, 4.6, catwalkMat, true);
    addBox(55, 2.2, -102, 4.6, 0.45, 24, catwalkMat, true);
    addJumpPad(41.5, -1.88, -104, 5.8, 16.4);
    addJumpPad(66.5, -1.88, -104, 5.8, 16.4);
    this.spawnWeaponPickup('steam', new THREE.Vector3(55.0, 2.95, -94.0));
    this.spawnMedkit(new THREE.Vector3(55, 3.0, -104));

    // 4B-3 Upper Irrigation Control Deck (X: +68..+84, Z: -88..-125, Floor Y = 6.0m) + Weapon #10 (Shotgun)
    addBox(76, 5.75, -106.5, 16, 0.5, 37, catwalkMat, true);
    addBox(76, 12.5, -106.5, 16, 0.6, 37, darkMetalMat, true);
    addBox(84, 9.25, -106.5, 0.7, 7.0, 37, cryoMat, true);
    addBox(76, 9.25, -88, 16, 7.0, 0.7, cryoMat, true);
    addBox(76, 9.25, -125, 16, 7.0, 0.7, cryoMat, true);
    addJumpPad(63.5, 2.45, -96, 5.2, 15.8);
    addJumpPad(63.5, 2.45, -112, 5.2, 15.8);
    this.spawnWeaponPickup('shotgun', new THREE.Vector3(74.0, 6.75, -96.0));

    // East Power Coupling Console (78, 7.5, -114)
    addBox(78, 6.65, -114, 1.6, 1.3, 1.6, hazardMat, true);
    this.eastCouplingMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 1.8, 14),
      magentaCoreMat
    );
    this.eastCouplingMesh.position.set(78, 8.2, -114);
    this.group.add(this.eastCouplingMesh);
    this.interactables.push({
      id: 'east_coupling',
      label: 'POWER EAST HYDROPONICS COUPLING [E]',
      position: new THREE.Vector3(78, 7.5, -114),
      radius: 3.4,
      active: true,
      onInteract: () => {
        if (this.eastCouplingActive) return;
        this.eastCouplingActive = true;
        if (this.eastCouplingMesh && this.greenActiveMat) {
          this.eastCouplingMesh.material = this.greenActiveMat;
        }
        const item = this.interactables.find((i) => i.id === 'east_coupling');
        if (item) item.active = false;
        const total = (this.westCouplingActive ? 1 : 0) + (this.eastCouplingActive ? 1 : 0);
        this.callbacks.onCouplingActivated('east', total);
        if (total >= 2) this.unlockNorthDoor();
      },
    });

    // Zero-Backtrack High Return Walkway (X: +22..+68, Z: -117..-125, Y = 4.2m -> Atrium Tier 2)
    addSteppedRamp({
      axis: 'x',
      startCoord: 68.0,
      endCoord: 61.5,
      fixedCoord: -121,
      width: 7.4,
      yStart: 6.0,
      yEnd: 4.2,
    });
    addBox(42, 4.0, -121, 40, 0.45, 8, catwalkMat, true);
    addBox(45, 8.6, -121, 46, 0.5, 8, darkMetalMat, true);
    addBox(45, 6.4, -125, 46, 4.6, 0.6, hullMat, true);

    addLightAnchor(50, 9.5, -102, 0x7dff5b, 4.8, 32, false);
    addLightAnchor(64, 9.5, -104, 0x2cf4e6, 4.6, 30, false);
    addLightAnchor(76, 11.2, -110, 0x2cf4e6, 4.6, 28, false);

    // =========================================================================
    // ZONE 5: ORBITAL VIEWING PROMENADE GAUNTLET (X: -16..+16, Z: -126..-184)
    // Stepped Climb: Y=0.0m -> Y=1.5m -> Y=3.0m with panoramic space viewports
    // =========================================================================
    addBox(0, -0.25, -134, 32, 0.5, 16, floorMat, true);
    addSteppedRamp({
      axis: 'z',
      startCoord: -142,
      endCoord: -150,
      fixedCoord: 0,
      width: 18,
      yStart: 0.0,
      yEnd: 1.5,
    });
    addBox(0, 1.25, -157, 32, 0.5, 14, floorMat, true);
    addBox(-12.5, 0.5, -146, 7, 1.5, 8, darkMetalMat, true);
    addBox(12.5, 0.5, -146, 7, 1.5, 8, darkMetalMat, true);

    addSteppedRamp({
      axis: 'z',
      startCoord: -164,
      endCoord: -172,
      fixedCoord: 0,
      width: 18,
      yStart: 1.5,
      yEnd: 3.0,
    });
    addBox(0, 2.75, -178, 32, 0.5, 12, floorMat, true);
    addBox(-12.5, 2.0, -168, 7, 1.5, 8, darkMetalMat, true);
    addBox(12.5, 2.0, -168, 7, 1.5, 8, darkMetalMat, true);

    addBox(0, 12.0, -155, 32, 0.6, 58, darkMetalMat, true);
    for (const sx of [-16, 16]) {
      addBox(sx, 2.0, -155, 0.7, 4.0, 58, hullMat, true);
      addBox(sx, 10.5, -155, 0.7, 3.0, 58, hullMat, true);
      addBox(sx, 6.5, -155, 0.25, 5.2, 58, glassMat, true);
    }
    // North Promenade Bulkhead (Z = -184) with 12m Grand Bridge Portal
    addBox(-11, 7.5, -184, 10, 9.0, 0.8, hullMat, true);
    addBox(11, 7.5, -184, 10, 9.0, 0.8, hullMat, true);
    addBox(0, 10.2, -184, 12, 3.8, 0.8, hullMat, true);

    // Cover Shields + Elevated Sniper Alcoves (Y = 4.5m) + Weapon #11 (Siphon) + Medkit
    addBox(-7.5, 0.75, -136, 4.6, 1.5, 1.4, hazardMat, true);
    addBox(7.5, 0.75, -136, 4.6, 1.5, 1.4, hazardMat, true);
    addBox(-6.5, 2.25, -157, 4.6, 1.5, 1.4, hazardMat, true);
    addBox(6.5, 2.25, -157, 4.6, 1.5, 1.4, hazardMat, true);
    addBox(-13.5, 4.5, -159, 5.0, 0.45, 14, catwalkMat, true);
    addBox(13.5, 4.5, -159, 5.0, 0.45, 14, catwalkMat, true);

    this.spawnWeaponPickup('siphon', new THREE.Vector3(-11.5, 3.85, -174.0));
    this.spawnMedkit(new THREE.Vector3(-11.5, 3.85, -178.0));

    for (const pz of [-138, -156, -174]) {
      const pArch = ModelFactory.createSciFiCorridorArch(31.2, 11.4, pz === -174 ? 0xffae2b : 0x2cf4e6);
      pArch.position.set(0, 0, pz);
      this.group.add(pArch);
    }
    addSign(0, 7.6, -183.3, 0, 'GRAND GALLEY BRIDGE', 'EXECUTIVE OVERLORD GORDON-X9', '#ffae2b');
    addLightAnchor(0, 10.5, -140, 0x2cf4e6, 4.4, 30, false);
    addLightAnchor(0, 10.5, -165, 0xff5da2, 4.6, 32, false);

    // =========================================================================
    // ZONE 6: 2-STORY GRAND GALLEY BRIDGE SANCTUM & ESCAPE HANGAR (Z: -184..-248)
    // Base Floor Y = 3.0m, Wraparound U-Catwalks Y = 7.4m, Ceiling Y = 15.0m
    // =========================================================================
    addBox(0, 2.75, -210, 48, 0.5, 52, floorMat, true);
    addBox(0, 15.0, -210, 48, 0.6, 52, darkMetalMat, true);
    addBox(-24, 9.0, -210, 0.8, 12.0, 52, hullMat, true);
    addBox(24, 9.0, -210, 0.8, 12.0, 52, hullMat, true);
    addBox(-20, 9.0, -184, 8, 12.0, 0.8, hullMat, true);
    addBox(20, 9.0, -184, 8, 12.0, 0.8, hullMat, true);

    // Panoramic Bridge Space Viewport (Z = -236, X = -24..+12) facing Ringed Gas Giant (-14, 24, -310)
    addBox(-6, 9.0, -236, 36, 12.0, 0.4, glassMat, true);

    // Bridge Center Dark Obsidian Mirror Runway (razor-sharp reflection of Gordon-X9 + Gas Giant + delicate hairline cyan caustics!)
    this.bridgeReflector = new Reflector(new THREE.PlaneGeometry(10.8, 39.0), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x6c8299,
      multisample: 0,
    });
    this.bridgeReflector.rotation.x = -Math.PI / 2;
    this.bridgeReflector.position.set(0, 3.012, -206);
    this.bridgeReflector.visible = false;
    this.bridgeReflector.userData.skipNormalOutline = true;
    this.group.add(this.bridgeReflector);

    const bridgeCausticMat = createWaterCausticsMaterial({
      baseColor: 0x040912,
      causticColor: 0x22b8cc,
      opacity: 0.24,
      scale: 7.2,
      speed: 0.55,
    });
    const bridgeSheen = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 39.0), bridgeCausticMat);
    bridgeSheen.rotation.x = -Math.PI / 2;
    bridgeSheen.position.set(0, 3.024, -206);
    this.group.add(bridgeSheen);
    this.animatedShaderMats.push(bridgeCausticMat);

    // Metallic Runway Curb Rails framing the dark mirror cryo-glass deck (Act 4 concept art!)
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 39.4), pipeMat);
      curb.position.set(side * 5.55, 3.08, -206);
      this.group.add(curb);
    }

    // Sculpted Armored Bridge Cover Pillars (beveled base plinth + gunmetal shaft + hazard collar + vertical accent slit!)
    for (const [px, pz] of [
      [-10, -196],
      [10, -196],
      [-10, -210],
      [10, -210],
      [-10, -224],
      [10, -224],
    ]) {
      const pil = addBox(px, 5.2, pz, 2.5, 4.4, 2.5, darkMetalMat, true);
      addInkOutline(pil, 1.018);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.55, 2.9), pipeMat);
      plinth.position.set(px, 3.28, pz);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.34, 2.62), hazardMat);
      collar.position.set(px, 4.0, pz);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.35, 2.85), pipeMat);
      cap.position.set(px, 7.35, pz);
      const slit = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 2.2, 2.56),
        new THREE.MeshBasicMaterial({ color: pz === -210 ? 0xff4fa0 : 0x3ef3ff })
      );
      slit.position.set(px, 5.65, pz);
      this.group.add(plinth, collar, cap, slit);
    }
    this.spawnMedkit(new THREE.Vector3(-21, 3.85, -208));
    this.spawnMedkit(new THREE.Vector3(21, 3.85, -208));

    // Wraparound Upper U-Catwalks (Y = 7.4m) + Industrial Guardrails + Wall Pipe Bundles + 4 Anti-Grav Jump Pads!
    addBox(-19.5, 7.4, -209, 4.5, 0.45, 34, catwalkMat, true);
    addBox(19.5, 7.4, -209, 4.5, 0.45, 34, catwalkMat, true);
    addBox(0, 7.4, -192, 34.5, 0.45, 4.2, catwalkMat, true);
    addHandrail(-17.3, -194, -17.3, -226, 7.62);
    addHandrail(17.3, -194, 17.3, -226, 7.62);
    addHandrail(-17.3, -194.1, 17.3, -194.1, 7.62);
    addWallPipeRun(-23.4, 4.2, -210, 48, 'z');
    addWallPipeRun(23.4, 4.2, -210, 48, 'z');
    for (const [jx, jz] of [
      [-19.5, -188],
      [19.5, -188],
      [-19.5, -230],
      [19.5, -230],
    ]) {
      addJumpPad(jx, 3.12, jz, 6.2, 16.6);
    }

    // Dual-Row Recessed Ceiling Cyan & Magenta Rib Light Louvers (exact Act 4 Bridge concept art!)
    const cyanCeilingMat = new THREE.MeshBasicMaterial({ color: 0x52f2ff });
    const magCeilingMat = new THREE.MeshBasicMaterial({ color: 0xff4fa8 });
    for (let rz = -190; rz >= -230; rz -= 6.5) {
      for (const side of [-1, 1]) {
        const cStrip = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.36), cyanCeilingMat);
        cStrip.position.set(side * 11.5, 14.55, rz);
        const mStrip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.32), magCeilingMat);
        mStrip.position.set(side * 6.8, 14.55, rz);
        this.group.add(cStrip, mStrip);
      }
    }

    // Executive Chef Boss Dais (0, 3.45, -230) with Stepped Front Stairs + Hazard Flanks + Bright Volumetric Spotlight!
    addBox(0, 3.45, -230, 12, 0.9, 7, darkMetalMat, true);
    addBox(-4.6, 3.46, -226.45, 2.8, 0.88, 0.16, hazardMat, false);
    addBox(4.6, 3.46, -226.45, 2.8, 0.88, 0.16, hazardMat, false);
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 0.42), pipeMat);
      step.position.set(0, 3.12 + s * 0.26, -225.8 - s * 0.36);
      this.group.add(step);
    }
    const bossOculus = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.2, 20), new THREE.MeshBasicMaterial({ color: 0xeaf9ff }));
    bossOculus.position.set(0, 14.62, -230);
    this.group.add(bossOculus);
    const bossShaft = ModelFactory.createVolumetricShaft(2.1, 6.0, 11.6, 0xd8f4ff, 0.24);
    bossShaft.position.set(0, 9.0, -230);
    this.group.add(bossShaft);
    if (bossShaft.userData.animatedShaderMat) this.animatedShaderMats.push(bossShaft.userData.animatedShaderMat);

    // Grand Bridge Sweeping Chamfered Arch Ribs framing the Arena (exact Act 4 concept art!)
    for (const bz of [-194, -205, -216, -226]) {
      const bArch = ModelFactory.createSciFiCorridorArch(46.5, 11.6, 0x52f2ff);
      bArch.position.set(0, 3.0, bz);
      this.group.add(bArch);
    }
    const helmL = ModelFactory.createSciFiConsole('GALLEY NAV', '#2cf4e6');
    helmL.position.set(-19, 3.0, -204);
    helmL.rotation.y = Math.PI * 0.4;
    const helmR = ModelFactory.createSciFiConsole('OVEN CORE', '#ff5da2');
    helmR.position.set(19, 3.0, -204);
    helmR.rotation.y = -Math.PI * 0.4;
    this.group.add(helmL, helmR);

    // Rear NE Escape Shuttle Hangar Bay (X: +12..+24, Z: -236..-248, Y = 3.0m)
    addBox(18, 2.75, -242, 12, 0.5, 12, floorMat, true);
    addBox(18, 10.0, -242, 12, 0.5, 12, darkMetalMat, true);
    addBox(12, 6.5, -242, 0.6, 7.0, 12, hullMat, true);
    addBox(24, 6.5, -242, 0.6, 7.0, 12, hullMat, true);
    addBox(18, 6.5, -248, 12, 7.0, 0.6, hullMat, true);
    addSign(18, 8.2, -235.7, 0, 'ESCAPE SHUTTLE BAY', 'NE HANGAR • EARTH RETURN', '#2ee59d');

    const shuttleGroup = new THREE.Group();
    const shuttleHull = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.55, 2.4, 8, 16),
      createStylizedMaterial({
        color: 0xfff3d6,
        emissive: 0x2cf4e6,
        emissiveIntensity: 0.25,
        rimColor: 0xffae2b,
        metalness: 0.45,
      })
    );
    addInkOutline(shuttleHull, 1.03);
    const shuttleFinL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.22), copperMat);
    shuttleFinL.position.set(-1.5, -0.7, 0);
    shuttleFinL.rotation.z = 0.25;
    const shuttleFinR = shuttleFinL.clone();
    shuttleFinR.position.x = 1.5;
    shuttleFinR.rotation.z = -0.25;
    const shuttleGlow = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.14, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    shuttleGlow.rotation.x = Math.PI / 2;
    shuttleGlow.position.y = -1.6;
    shuttleGroup.add(shuttleHull, shuttleFinL, shuttleFinR, shuttleGlow);
    shuttleGroup.position.set(18, 5.3, -242);
    this.group.add(shuttleGroup);
    physics.addStaticBox(18, 5.3, -242, 3.2, 4.6, 3.2);

    this.escapeBeaconMesh = addBox(18, 4.1, -239.2, 1.5, 2.2, 1.0, cyanHoloMat, false);
    this.interactables.push({
      id: 'escape_shuttle',
      label: 'BOARD ESCAPE SHUTTLE & FINISH STRIKE [E]',
      position: new THREE.Vector3(18, 4.1, -239.2),
      radius: 3.6,
      active: false,
      onInteract: () => this.callbacks.onEscapeShip(),
    });

    addLightAnchor(0, 12.6, -196, 0x2cf4e6, 5.4, 38, false);
    addLightAnchor(0, 12.6, -214, 0xff5da2, 5.4, 38, false);
    addLightAnchor(0, 12.6, -230, 0xffae2b, 6.4, 40, false);
    addLightAnchor(18, 8.2, -241, 0x2ee59d, 4.8, 24, false);

    // Smart 30Hz/stationary-cached planar reflectors (50%-75% fewer mirror draw calls, >40 dB visual parity!)
    if (this.atriumReflector) wrapSmartReflector(this.atriumReflector, 4, 2);
    if (this.hydroReflector) wrapSmartReflector(this.hydroReflector, 4, 2);
    if (this.bridgeReflector) wrapSmartReflector(this.bridgeReflector, 4, 2);

    // Lossless Spatial Zone Static Batching + Material Deduplication
    const excludeRoots: (THREE.Object3D | null | undefined)[] = [
      ...this.cellBarrierMeshes,
      this.cellLaserLock?.group,
      this.northDoorMesh,
      this.westCouplingMesh,
      this.eastCouplingMesh,
      this.escapeBeaconMesh,
      this.chaoticMixerProp?.group,
      ...this.spinProps,
      this.planetMesh,
      ...this.pickups.map((p) => p.mesh),
      this.atriumReflector,
      this.hydroReflector,
      this.bridgeReflector,
    ];
    const mutableMaterials: (THREE.Material | null | undefined)[] = [
      this.greenActiveMat,
      ...this.animatedShaderMats,
    ];
    const res = optimizeStaticHierarchy(this.group, {
      excludeRoots,
      mutableMaterials,
      getZoneId: (wp) => {
        if (wp.z < -260 || Math.abs(wp.x) > 120) return 6; // Space nebula / backdrop
        if (wp.z <= -130) return 5; // Zone 5/6: Orbital Promenade & Grand Bridge (MUST check before |x| > 22 so Bridge hull walls at x=±24 stay in Zone 5!)
        if (wp.z > -26) return 0; // Zone 1: Detention
        if (wp.z > -78) return 1; // Zone 2: Cargo Trench
        if (wp.x < -22) return 3; // Zone 4A: Mess Hall & Sub-Zero Freezer
        if (wp.x > 22) return 4; // Zone 4B: Hydroponics Bio-Dome
        return 2; // Zone 3: 3-Tier Atrium Hub
      },
    });
    this.zoneGroups = res.zoneGroups;

    // Lossless rigid-bone batching on dynamic ship props (pickups, chaotic stand mixer, gas giant)
    if (this.planetMesh) optimizeRigidBone(this.planetMesh);
    if (this.chaoticMixerProp) {
      optimizeRigidBone(this.chaoticMixerProp.group, [this.chaoticMixerProp.whiskPivot, this.chaoticMixerProp.headPivot]);
    }
    for (const p of this.pickups) {
      optimizeRigidBone(p.mesh);
    }

    assignRenderLayers(this.group);

    scene.add(this.group);
  }

  private buildSpaceBackdrop(): void {
    // 900-star skybox centered at (0, 0, -120) with r = 260..410 (never inside Zones 1..6!)
    const starCount = 900;
    const pos = new Float32Array(starCount * 3);
    const col = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color(0xfff6e5),
      new THREE.Color(0x2cf4e6),
      new THREE.Color(0xff5da2),
      new THREE.Color(0xffae2b),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 260 + Math.random() * 150;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 120;
      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.9, vertexColors: true }));
    this.group.add(stars);

    // Deep-Space Starry Milky Way Nebula Curtain behind the Grand Bridge Viewport (exact Act 4 concept art!)
    const nebulaBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 160),
      new THREE.MeshBasicMaterial({ map: getNebulaBackdropTex(), depthWrite: false })
    );
    nebulaBackdrop.position.set(-4, 22, -395);
    this.group.add(nebulaBackdrop);

    // Giant Banded Golden-Cream & Ochre Ringed Gas Giant positioned right-of-center behind Gordon-X9!
    this.planetMesh = new THREE.Group();
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(36, 40, 36),
      new THREE.MeshBasicMaterial({ map: getGasGiantTex() })
    );
    const ringGeo = new THREE.RingGeometry(44, 78, 80, 1);
    const ringPos = ringGeo.attributes.position;
    const ringUv = ringGeo.attributes.uv;
    for (let i = 0; i < ringPos.count; i++) {
      const vx = ringPos.getX(i);
      const vy = ringPos.getY(i);
      const r = Math.hypot(vx, vy);
      ringUv.setXY(i, (r - 44) / (78 - 44), 0.5);
    }
    const rings = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        map: getPlanetRingTex(),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      })
    );
    rings.rotation.set(1.24, -0.32, 0.24);
    this.planetMesh.add(sphere, rings);
    this.planetMesh.position.set(22, 16, -322);
    this.group.add(this.planetMesh);
  }

  public spawnWeaponPickup(weaponId: WeaponId, pos: THREE.Vector3): void {
    if (this.pickups.some((p) => p.kind === 'weapon' && p.weaponId === weaponId)) return;
    const spec = WEAPON_SPECS[weaponId];
    const c = spec?.color ?? 0x2cf4e6;

    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.4, 0),
      createStylizedMaterial({ color: c, emissive: c, emissiveIntensity: 0.72, rimColor: 0xffffff })
    );
    addInkOutline(core, 1.06);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.048, 8, 22),
      new THREE.MeshBasicMaterial({ color: c })
    );
    ring.rotation.x = Math.PI / 2;
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.14, 0.14),
      createStylizedMaterial({ color: 0xffffff, emissive: c, emissiveIntensity: 0.35 })
    );
    badge.position.y = 0.52;
    g.add(core, ring, badge);
    g.position.copy(pos);
    this.group.add(g);

    this.pickups.push({
      id: `weapon_${weaponId}`,
      kind: 'weapon',
      weaponId,
      mesh: g,
      position: pos.clone(),
      collected: false,
    });
  }

  public spawnPagePickup(pageId: number, pos: THREE.Vector3): void {
    if (this.pickups.some((p) => p.kind === 'page' && p.pageId === pageId)) return;
    const pageData = RECIPE_PAGES.find((p) => p.id === pageId);
    const accent = pageData ? new THREE.Color(pageData.accentColor).getHex() : 0xffae2b;

    const g = new THREE.Group();
    const sheet = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.62, 0.04),
      createStylizedMaterial({
        color: 0xfff2cf,
        emissive: accent,
        emissiveIntensity: 0.58,
        rimColor: 0xffffff,
      })
    );
    addInkOutline(sheet, 1.06);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.04, 8, 18),
      new THREE.MeshBasicMaterial({ color: accent })
    );
    g.add(sheet, halo);
    g.position.copy(pos);
    this.group.add(g);

    this.pickups.push({
      id: `page_${pageId}`,
      kind: 'page',
      pageId,
      mesh: g,
      position: pos.clone(),
      collected: false,
    });
  }

  private spawnMedkit(pos: THREE.Vector3): void {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.13, 10, 16, Math.PI * 1.45),
      createStylizedMaterial({
        color: 0xffb347,
        emissive: 0x7dff5b,
        emissiveIntensity: 0.45,
        rimColor: 0x7dff5b,
      })
    );
    addInkOutline(box, 1.06);
    g.add(box);
    g.position.copy(pos);
    this.group.add(g);

    this.pickups.push({
      id: `med_${pos.x}_${pos.z}`,
      kind: 'medkit',
      mesh: g,
      position: pos.clone(),
      collected: false,
    });
  }

  public openHoldingCell(silent = false): void {
    if (this.cellBroken) return;
    this.cellBroken = true;
    for (const m of this.cellBarrierMeshes) m.visible = false;
    this.physicsRef?.removeTaggedCollider('cell_barrier');
    this.cellLaserLock?.setUnlocked(true);
    const inter = this.interactables.find((i) => i.id === 'cell_override');
    if (inter) inter.active = false;
    if (!silent) {
      this.callbacks.onCellBreakout();
    }
  }

  public unlockNorthDoor(silent = false): void {
    if (this.northDoorOpen) return;
    this.northDoorOpen = true;
    if (this.northDoorMesh) this.northDoorMesh.visible = false;
    this.physicsRef?.removeTaggedCollider('north_door');
    const inter = this.interactables.find((i) => i.id === 'north_console');
    if (inter) inter.active = false;
    if (!silent) {
      this.callbacks.onNorthDoorOpen();
    }
  }

  public openAllDoors(): void {
    this.openHoldingCell(true);
    this.unlockNorthDoor(true);
  }

  public unlockEscape(): void {
    this.escapeUnlocked = true;
    this.spawnPagePickup(7, new THREE.Vector3(0, 4.5, -230));
    if (this.escapeBeaconMesh && this.greenActiveMat) {
      this.escapeBeaconMesh.material = this.greenActiveMat;
    }
    const inter = this.interactables.find((i) => i.id === 'escape_shuttle');
    if (inter) inter.active = true;
  }

  public isPointInVisibleZone(x: number, z: number): boolean {
    if (this.zoneGroups.size === 0) return true;
    const zoneId =
      z < -260 || Math.abs(x) > 120
        ? 6
        : z <= -130
          ? 5
          : z > -26
            ? 0
            : z > -78
              ? 1
              : x < -22
                ? 3
                : x > 22
                  ? 4
                  : 2;
    const g = this.zoneGroups.get(zoneId);
    return g ? g.visible : true;
  }

  public update(dt: number, playerPos: THREE.Vector3): { jumpPadBoost: number } {
    this.animTime += dt;
    const now = this.animTime;

    // 1. Animate Voronoi water caustics & FBM volumetric shafts
    for (const mat of this.animatedShaderMats) {
      mat.uniforms.uTime.value += dt;
    }

    // 2. Spatial Zone Visibility Culling (lossless occlusion across solid bulkheads — zero visible pop-in!)
    if (this.zoneGroups.size > 0) {
      const px = playerPos.x;
      const pz = playerPos.z;
      const inDetention = pz > -34;
      const inCargo = pz <= -20 && pz >= -86 && Math.abs(px) < 26;
      const inAtrium = pz <= -72 && pz >= -134 && Math.abs(px) < 30;
      const inMess = px < -16 && pz <= -72 && pz >= -136;
      const inHydro = px > 16 && pz <= -72 && pz >= -136;
      const inBridge = pz < -122;

      const setZone = (id: number, vis: boolean) => {
        const g = this.zoneGroups.get(id);
        if (g) g.visible = vis;
      };
      const deepBridge = pz < -186;
      const deepMess = px < -38;
      const deepHydro = px > 38;
      setZone(0, !deepBridge && (inDetention || inCargo));
      setZone(1, !deepBridge && (inDetention || inCargo || inAtrium));
      setZone(2, !deepBridge && (inCargo || inAtrium || inMess || inHydro || pz > -186));
      setZone(3, !deepBridge && !deepHydro && (inAtrium || inMess));
      setZone(4, !deepBridge && !deepMess && (inAtrium || inHydro));
      // Zone 5 (Promenade/Bridge) is 100% occluded behind the closed North Blast Door until opened!
      setZone(5, inBridge || (inAtrium && this.northDoorOpen));
      setZone(6, true); // Space backdrop always visible through viewports
    }

    // 2b. Single-Reflector per-frame visibility gate with generous archway hysteresis (zero pop-in!)
    const showAtrium = playerPos.z <= -74 && playerPos.z >= -132 && playerPos.x >= -28 && playerPos.x <= 28;
    const showHydro = !showAtrium && playerPos.x > 22;
    const showBridge = !showAtrium && !showHydro && playerPos.z < -176;
    if (this.atriumReflector) this.atriumReflector.visible = showAtrium;
    if (this.hydroReflector) this.hydroReflector.visible = showHydro;
    if (this.bridgeReflector) this.bridgeReflector.visible = showBridge;

    // 3. Dynamic 2048x2048 shadow camera following playerPos (quantized to 0.5m)
    if (this.keyDirLight) {
      const qx = Math.round(playerPos.x * 2) * 0.5;
      const qy = Math.round(playerPos.y * 2) * 0.5;
      const qz = Math.round(playerPos.z * 2) * 0.5;
      this.keyDirLight.target.position.set(qx, qy, qz);
      this.keyDirLight.position.set(qx + 26, qy + 48, qz + 18);
      this.keyDirLight.target.updateMatrixWorld();
    }

    // 4. Pooled <= 8 PointLights assigned to nearest zone light anchors (zero-allocation selection!)
    if (this.pointLightPool.length > 0 && this.lightAnchors.length > 0) {
      if (this.lastLightSortPos.distanceToSquared(playerPos) > 0.25 || this.topLightIndices.length === 0) {
        this.lastLightSortPos.copy(playerPos);
        const k = Math.min(this.pointLightPool.length, this.lightAnchors.length);
        this.topLightIndices.length = 0;
        const bestD2: number[] = [];
        for (let idx = 0; idx < this.lightAnchors.length; idx++) {
          const d2 = this.lightAnchors[idx].position.distanceToSquared(playerPos);
          let pos = this.topLightIndices.length;
          while (pos > 0 && d2 < bestD2[pos - 1]) pos--;
          if (pos < k) {
            this.topLightIndices.splice(pos, 0, idx);
            bestD2.splice(pos, 0, d2);
            if (this.topLightIndices.length > k) {
              this.topLightIndices.pop();
              bestD2.pop();
            }
          }
        }
      }

      for (let i = 0; i < this.pointLightPool.length; i++) {
        const pt = this.pointLightPool[i];
        const anchorIdx = this.topLightIndices[i];
        if (anchorIdx === undefined) {
          pt.intensity = 0;
          continue;
        }
        const a = this.lightAnchors[anchorIdx];
        pt.position.copy(a.position);
        pt.color.setHex(a.color);
        pt.distance = a.distance;
        if (a.flicker) {
          const wave = Math.sin(now * a.speed + a.phase) * Math.sin(now * (a.speed * 0.37));
          pt.intensity = wave > -0.35 ? a.intensity : a.intensity * 0.14;
        } else {
          pt.intensity = a.intensity;
        }
      }
    }

    // 5. Spin holographic props, Speed-10 Stand Mixer & Gas Giant
    for (const sp of this.spinProps) {
      sp.rotation.y += dt * 3.2;
    }
    if (this.chaoticMixerProp) {
      this.chaoticMixerProp.whiskPivot.rotation.y += dt * 22.0;
      this.chaoticMixerProp.group.rotation.y = Math.sin(now * 16) * 0.08;
    }
    if (this.planetMesh) {
      this.planetMesh.rotation.y += dt * 0.04;
    }

    // 6. Pickups animation & reliable waist-centered proximity check (< 2.15m)
    this.pickupEyeScratch.set(playerPos.x, playerPos.y + 0.9, playerPos.z);
    for (const p of this.pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += dt * 2.1;
      p.mesh.position.y = p.position.y + Math.sin(now * 3.0 + p.position.x) * 0.14;

      if (this.pickupEyeScratch.distanceTo(p.position) < 2.15) {
        p.collected = true;
        p.mesh.visible = false;
        if (p.kind === 'weapon' && p.weaponId) {
          this.callbacks.onPickupWeapon(p.weaponId);
        } else if (p.kind === 'page' && p.pageId !== undefined) {
          this.callbacks.onPickupPage(p.pageId);
        } else if (p.kind === 'medkit') {
          this.callbacks.onPickupMedkit();
        }
      }
    }

    // 7. Anti-Grav Jump Pads across Zones 1, 3, 4B, 6
    let jumpPadBoost = 0;
    for (const jp of this.jumpPads) {
      const dx = playerPos.x - jp.position.x;
      const dz = playerPos.z - jp.position.z;
      if (Math.hypot(dx, dz) < jp.radius && Math.abs(playerPos.y - jp.position.y) < 1.35) {
        jumpPadBoost = jp.boostY;
        break;
      }
    }

    return { jumpPadBoost };
  }
}
