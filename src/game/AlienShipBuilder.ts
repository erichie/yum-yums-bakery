import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { createWaterCausticsMaterial, createVolumetricBeamMaterial } from '../engine/CausticsShader';
import { optimizeStaticHierarchy, optimizeRigidBone, assignRenderLayers, wrapSmartReflector } from '../engine/SceneOptimizer';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { Interactable } from './BakeryPrologue';
import { WEAPON_SPECS, WeaponId } from './WeaponTypes';
import { RECIPE_PAGES } from './NarrativeData';
import { ModelFactory } from './ModelFactory';
import type { EnemyRig } from './EnemyModels';
import { createHoldingCellLaserLock, createRecipePedestal, createStandMixer } from './HeroProps';
import {
  createAtriumReactorCore,
  createBioSpiceVat,
  createBoltedVentGrate,
  createBridgeSideBalconyBay,
  createCathedralBulkheadArch,
  createCatwalkSupportGirder,
  createCellWorkbench,
  createConveyorDeckSpine,
  createDiegeticWeaponPickup,
  createEvidenceCart,
  createFreezerEvaporatorUnit,
  createFreezerFrostRack,
  createFreezerStripCurtain,
  createFreightContainer,
  createFrostedBioCactus,
  createHangingPotHookRack,
  createHoldingCellBunk,
  createIndustrialPrepTable,
  createKnifePartProp,
  createLowGroundMistPlane,
  createOctagonalPortalFrame,
  createShatteredCellBarrier,
  createShipPaletteMats,
  createVolumetricMistBank,
  createWallMonitorBank,
  getBioDiagnosticScreenTex,
  getFlourDustFloorTex,
  getRecipeParchmentTex,
} from './ShipArchitecture';

let cachedGasGiantTex: THREE.CanvasTexture | null = null;
let cachedPlanetRingTex: THREE.CanvasTexture | null = null;
let cachedNebulaTex: THREE.CanvasTexture | null = null;

function getGasGiantTex(): THREE.CanvasTexture {
  if (cachedGasGiantTex) return cachedGasGiantTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Rich crisp Saturn/Jupiter golden-cream, ochre & burnt-umber atmospheric cloud belts (exact Act 4 Bridge concept art — sharp cel-inked banding, ZERO horizontal smudge!)
  const bands = [
    [0.0, '#4f3a2c'],
    [0.09, '#9c7c5c'],
    [0.16, '#dfc69e'],
    [0.22, '#7c593e'],
    [0.28, '#e8d4b0'],
    [0.35, '#a87b52'],
    [0.42, '#f4e3c2'],
    [0.49, '#885f3e'],
    [0.56, '#e2c598'],
    [0.64, '#704e36'],
    [0.72, '#caa67e'],
    [0.82, '#8b6548'],
    [0.92, '#5a3f2e'],
    [1.0, '#36261d'],
  ] as const;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [stop, col] of bands) g.addColorStop(stop, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  // Crisp banded atmospheric ridges & subtle cel-shaded storm vortices
  for (let i = 0; i < 64; i++) {
    const y = (i * 19) % 504;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 248, 230, 0.34)' : i % 3 === 1 ? 'rgba(68, 42, 24, 0.34)' : 'rgba(214, 174, 122, 0.24)';
    ctx.lineWidth = 1.5 + (i % 4);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(310, y + Math.sin(i * 1.1) * 10, 700, y - Math.cos(i * 0.9) * 10, 1024, y);
    ctx.stroke();
  }
  const storm = ctx.createRadialGradient(540, 290, 5, 540, 290, 48);
  storm.addColorStop(0, 'rgba(204, 118, 66, 0.85)');
  storm.addColorStop(0.55, 'rgba(244, 214, 168, 0.45)');
  storm.addColorStop(1, 'rgba(244, 214, 168, 0)');
  ctx.fillStyle = storm;
  ctx.fillRect(475, 235, 130, 110);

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
  // Delicate icy-gold & translucent ivory concentric Saturn rings with crisp Cassini gap!
  const stripes = [
    [0.02, 0.08, 'rgba(190, 206, 224, 0.14)'],
    [0.10, 0.17, 'rgba(232, 220, 198, 0.44)'],
    [0.18, 0.30, 'rgba(248, 238, 216, 0.72)'],
    [0.31, 0.36, 'rgba(198, 182, 156, 0.36)'],
    [0.39, 0.56, 'rgba(246, 236, 214, 0.78)'],
    [0.57, 0.62, 'rgba(214, 198, 174, 0.46)'],
    [0.64, 0.70, 'rgba(18, 24, 38, 0.04)'], // Cassini division gap
    [0.71, 0.84, 'rgba(226, 214, 192, 0.58)'],
    [0.86, 0.92, 'rgba(198, 208, 220, 0.32)'],
    [0.94, 0.99, 'rgba(170, 190, 212, 0.14)'],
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
  // Deep void-black space skybox (exact Act 4 Grand Galley Bridge concept art!)
  const bg = ctx.createLinearGradient(0, 0, 1024, 512);
  bg.addColorStop(0, '#02040a');
  bg.addColorStop(0.5, '#040814');
  bg.addColorStop(1, '#020409');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Luminous diagonal Milky Way nebula & cosmic dust lane sweeping cleanly across the LEFT half behind Gordon-X9!
  ctx.save();
  ctx.translate(330, 270);
  ctx.rotate(-0.44);
  const mw = ctx.createLinearGradient(0, -140, 0, 140);
  mw.addColorStop(0, 'rgba(12, 22, 48, 0)');
  mw.addColorStop(0.24, 'rgba(54, 72, 138, 0.42)');
  mw.addColorStop(0.46, 'rgba(132, 178, 238, 0.56)');
  mw.addColorStop(0.54, 'rgba(148, 96, 186, 0.44)');
  mw.addColorStop(0.76, 'rgba(42, 76, 128, 0.28)');
  mw.addColorStop(1, 'rgba(10, 18, 36, 0)');
  ctx.fillStyle = mw;
  ctx.fillRect(-680, -140, 1360, 280);
  // Subtle dark cosmic dust rift along Milky Way spine
  const rift = ctx.createLinearGradient(0, -24, 0, 24);
  rift.addColorStop(0, 'rgba(4, 7, 16, 0)');
  rift.addColorStop(0.5, 'rgba(4, 7, 16, 0.62)');
  rift.addColorStop(1, 'rgba(4, 7, 16, 0)');
  ctx.fillStyle = rift;
  ctx.fillRect(-580, -24, 1160, 48);
  ctx.restore();

  // Crisp dense pinpoint starfield (tiny sharp stars, ZERO giant blurry dots!)
  for (let i = 0; i < 1400; i++) {
    const x = (i * 197.3 + (i % 7) * 11) % 1024;
    const y = (i * 313.7 + (i % 5) * 17) % 512;
    const r = i % 41 === 0 ? 1.55 : i % 9 === 0 ? 1.0 : 0.58;
    ctx.fillStyle = i % 11 === 0 ? '#a8ecff' : i % 13 === 0 ? '#ffe6b8' : '#ffffff';
    ctx.globalAlpha = 0.28 + (i % 7) * 0.11;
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

export type KnifePartId = 'handle' | 'blade' | 'capacitor';

export interface AlienShipCallbacks {
  onPickupWeapon: (id: WeaponId) => void;
  onPickupPage: (pageId: number) => void;
  onPickupMedkit: () => void;
  onCellBreakout: (method: 'lock' | 'vent') => void;
  onKnifePartCollected?: (part: KnifePartId, count: number) => void;
  onCraftChefKnife?: () => void;
  onCellHitEffect?: (kind: 'lock' | 'vent', isFinal: boolean, worldPos: THREE.Vector3) => void;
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
  public ventCut = false;
  public knifeAssembled = false;
  public knifePartsCollected = new Set<KnifePartId>();
  public ventHits = 0;
  public lockHits = 0;
  public westCouplingActive = false;
  public eastCouplingActive = false;
  public northDoorOpen = false;
  public bossTriggered = false;
  public escapeUnlocked = false;

  public get cellEscaped(): boolean {
    return this.cellBroken || this.ventCut;
  }

  private cellBarrierMeshes: THREE.Object3D[] = [];
  private cellLaserLock: ReturnType<typeof createHoldingCellLaserLock> | null = null;
  private cellLockHitProxy: THREE.Mesh | null = null;
  private ventGrate: ReturnType<typeof createBoltedVentGrate> | null = null;
  private cellWorkbench: ReturnType<typeof createCellWorkbench> | null = null;
  private knifePartMeshes: Partial<Record<KnifePartId, THREE.Group>> = {};
  private cellCutsceneBossRig: EnemyRig | null = null;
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
    this.cellLockHitProxy = null;
    this.ventGrate = null;
    this.cellWorkbench = null;
    this.knifePartMeshes = {};
    this.cellCutsceneBossRig = null;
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
    this.ventCut = false;
    this.knifeAssembled = false;
    this.knifePartsCollected.clear();
    this.ventHits = 0;
    this.lockHits = 0;
    this.westCouplingActive = false;
    this.eastCouplingActive = false;
    this.northDoorOpen = false;
    this.bossTriggered = false;
    this.escapeUnlocked = false;
    this.animTime = 0;

    // =========================================================================
    // PROCEDURAL PBR MATERIALS (Swatch-Matched + 1:1 World-Space UV Tiling!)
    // =========================================================================
    const shipMats = createShipPaletteMats();

    const hullPbr = ProceduralPBR.alienHull(1, 1);
    const hullMat = createStylizedMaterial({
      map: hullPbr.map,
      normalMap: hullPbr.normalMap,
      normalScale: 1.05,
      roughnessMap: hullPbr.roughnessMap,
      metalness: 0.44,
      rimColor: 0x7bc8e2,
      rimStrength: 0.22,
    });
    hullMat.userData.worldTileMeters = 6.2;

    const floorPbr = ProceduralPBR.alienFloor(1, 1);
    const floorMat = createStylizedMaterial({
      map: floorPbr.map,
      normalMap: floorPbr.normalMap,
      normalScale: 1.15,
      roughnessMap: floorPbr.roughnessMap,
      metalness: 0.54,
      rimColor: 0x6298b5,
      rimStrength: 0.18,
    });
    floorMat.userData.worldTileMeters = 2.6;

    // Dark wet gunmetal-slate slabs for Holding Cell #4 floor (exact concept_holding_cell_cryo_wing.png!)
    const cellFloorMat = createStylizedMaterial({
      map: ProceduralPBR.alienMessHallFloor(1, 1).map,
      normalMap: ProceduralPBR.alienMessHallFloor(1, 1).normalMap,
      normalScale: 0.9,
      roughnessMap: ProceduralPBR.alienMessHallFloor(1, 1).roughnessMap,
      color: 0x485c6e,
      metalness: 0.52,
      roughness: 0.28,
      rimColor: 0x52e8ff,
      rimStrength: 0.20,
    });
    cellFloorMat.userData.worldTileMeters = 3.2;

    const darkMetalMat = createStylizedMaterial({
      color: 0x263140,
      roughness: 0.40,
      metalness: 0.62,
      rimColor: 0x7cb8d4,
      rimStrength: 0.26,
    });

    const pipeMat = shipMats.pipeSteel;
    const steelTableMat = shipMats.stainlessSteel;

    const catwalkPbr = ProceduralPBR.alienCatwalk(1, 1);
    const catwalkMat = createStylizedMaterial({
      map: catwalkPbr.map,
      normalMap: catwalkPbr.normalMap,
      normalScale: 1.15,
      roughnessMap: catwalkPbr.roughnessMap,
      metalness: 0.54,
      rimColor: 0x76cce0,
      rimStrength: 0.24,
    });
    catwalkMat.userData.worldTileMeters = 2.8;

    const messWallPbr = ProceduralPBR.alienMessHallWall(1, 1);
    const messWallMat = createStylizedMaterial({
      map: messWallPbr.map,
      normalMap: messWallPbr.normalMap,
      normalScale: 1.0,
      roughnessMap: messWallPbr.roughnessMap,
      color: 0x9ca296,
      metalness: 0.34,
      rimColor: 0xffd28c,
      rimStrength: 0.18,
    });
    messWallMat.userData.worldTileMeters = 5.6;

    const messFloorPbr = ProceduralPBR.alienMessHallFloor(1, 1);
    const messFloorMat = createStylizedMaterial({
      map: messFloorPbr.map,
      normalMap: messFloorPbr.normalMap,
      normalScale: 0.95,
      roughnessMap: messFloorPbr.roughnessMap,
      color: 0x949a94,
      metalness: 0.40,
      rimColor: 0xffcf88,
      rimStrength: 0.14,
    });
    messFloorMat.userData.worldTileMeters = 3.8;

    const hazardPbr = ProceduralPBR.hazardStripePbr(1, 1);
    const hazardMat = createStylizedMaterial({
      map: hazardPbr.map,
      normalMap: hazardPbr.normalMap,
      normalScale: 1.1,
      roughnessMap: hazardPbr.roughnessMap,
      metalness: 0.25,
      rimColor: 0xffae2b,
      rimStrength: 0.32,
    });
    hazardMat.userData.worldTileMeters = 1.8;

    const freezerPbr = ProceduralPBR.freezerTilePbr(1, 1);
    const cryoMat = createStylizedMaterial({
      map: freezerPbr.map,
      normalMap: freezerPbr.normalMap,
      normalScale: 1.0,
      roughnessMap: freezerPbr.roughnessMap,
      metalness: 0.44,
      rimColor: 0x9cf6ff,
      rimStrength: 0.36,
    });
    cryoMat.userData.worldTileMeters = 5.2;

    const freezerFloorPbr = ProceduralPBR.freezerFloorPbr(1, 1);
    const cryoFloorMat = createStylizedMaterial({
      map: freezerFloorPbr.map,
      normalMap: freezerFloorPbr.normalMap,
      normalScale: 0.95,
      roughnessMap: freezerFloorPbr.roughnessMap,
      color: 0x7692a4,
      metalness: 0.50,
      rimColor: 0x9ef0ff,
      rimStrength: 0.12,
    });
    cryoFloorMat.userData.worldTileMeters = 3.8;

    // Hydroponics structural bulkheads use weathered slate-gunmetal (with emerald rim!) matching concept_holding_cell_cryo_wing.png —
    // NEVER stretched polka-dot slime walls! Organic bio-bark lives inside the glass containment vats!
    const hydroWallMat = createStylizedMaterial({
      map: hullPbr.map,
      normalMap: hullPbr.normalMap,
      normalScale: 1.05,
      roughnessMap: hullPbr.roughnessMap,
      color: 0x9ec4c2,
      metalness: 0.46,
      rimColor: 0x52ffa8,
      rimStrength: 0.30,
    });
    hydroWallMat.userData.worldTileMeters = 5.8;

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
      opacity: 0.10,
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
    // GEOMETRY & LIGHT HELPERS (1:1 World-Space UV Box Projection!)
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
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      const tileM = (mat.userData?.worldTileMeters as number) ?? 0;
      if (tileM > 0) {
        const uv = geo.attributes.uv;
        const norm = geo.attributes.normal;
        for (let i = 0; i < uv.count; i++) {
          const nx = Math.abs(norm.getX(i));
          const ny = Math.abs(norm.getY(i));
          const faceW = nx > 0.5 ? sz : sx;
          const faceH = ny > 0.5 ? sz : sy;
          uv.setXY(i, uv.getX(i) * (faceW / tileM), uv.getY(i) * (faceH / tileM));
        }
        uv.needsUpdate = true;
      }
      const m = new THREE.Mesh(geo, mat);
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
      flicker = false,
      showFixture = true
    ): void => {
      this.lightAnchors.push({
        position: new THREE.Vector3(x, y, z),
        color,
        intensity: intensity * 3.1,
        distance: distance * 1.45,
        flicker,
        speed: 9 + Math.random() * 12,
        phase: Math.random() * 10,
      });
      if (showFixture) {
        // Visible glowing fixture strip (only when physically mounted to a ceiling!)
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 0.1, 0.34),
          new THREE.MeshBasicMaterial({ color })
        );
        strip.position.set(x, y + 0.12, z);
        this.group.add(strip);
      }
    };

    const addSign = (x: number, y: number, z: number, ry: number, title: string, sub: string, accent: string): void => {
      // Heavy bolted dark gunmetal armored sign housing + twin mounting struts (ZERO floating naked planes!)
      const signGroup = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.BoxGeometry(3.48, 1.72, 0.22), shipMats.gunmetalRib);
      addInkOutline(housing, 1.02);
      const s = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 1.46),
        new THREE.MeshBasicMaterial({ map: ProceduralTextures.alienSign(title, sub, accent) })
      );
      s.position.z = 0.12;
      for (const sx of [-1.25, 1.25]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.1, 8), shipMats.pipeSteel);
        strut.position.set(sx, 1.35, -0.02);
        signGroup.add(strut);
      }
      signGroup.add(housing, s);
      signGroup.position.set(x, y, z);
      signGroup.rotation.y = ry;
      this.group.add(signGroup);
    };

    const addPagePedestalBase = (pageId: number, x: number, floorY: number, z: number, accentHex: number): void => {
      const ped = createRecipePedestal(pageId, accentHex);
      ped.pageMesh.visible = false; // Collectible ShipPickup renders hovering page above the ring
      ped.group.position.set(x, floorY, z);
      this.group.add(ped.group);
      this.spinProps.push(ped.ringMesh);
    };

    // Industrial Wall Pipe Bundle Helper with Bolted Clamp Collars (exact Act 2 Corridor industrial plumbing!)
    const addWallPipeRun = (x: number, y: number, z: number, length: number, axis: 'z' | 'x'): void => {
      for (let i = 0; i < 3; i++) {
        const pipe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.115, 0.115, length, 8),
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
      const clampCount = Math.max(2, Math.floor(length / 4.2));
      for (let c = 0; c < clampCount; c++) {
        const off = -length * 0.44 + (c / Math.max(1, clampCount - 1)) * (length * 0.88);
        const clamp = new THREE.Mesh(
          axis === 'z' ? new THREE.BoxGeometry(0.32, 0.82, 0.16) : new THREE.BoxGeometry(0.16, 0.82, 0.32),
          shipMats.gunmetalTrim
        );
        clamp.position.set(axis === 'z' ? x : x + off, y + 0.28, axis === 'z' ? z + off : z);
        this.group.add(clamp);
      }
    };

    // 3D Armored Wall Dado Beam & Vertical Structural Pilasters (breaks up large wall spans so ZERO walls look like flat wallpaper!)
    const addWallArchitecturalRibbing = (
      x: number,
      z: number,
      length: number,
      height: number,
      axis: 'z' | 'x',
      normalDir: -1 | 1,
      mat = shipMats.gunmetalRib
    ): void => {
      const dadoYs = height > 9 ? [1.6, 4.5, 8.6] : [1.5, height * 0.58];
      for (const dy of dadoYs) {
        const beam = new THREE.Mesh(
          axis === 'z' ? new THREE.BoxGeometry(0.26, 0.34, length) : new THREE.BoxGeometry(length, 0.34, 0.26),
          mat
        );
        beam.position.set(
          axis === 'z' ? x + normalDir * 0.36 : x,
          dy,
          axis === 'z' ? z : z + normalDir * 0.36
        );
        this.group.add(beam);
      }
      const pilCount = Math.max(3, Math.floor(length / 7.0));
      for (let i = 1; i < pilCount; i++) {
        const off = -length * 0.5 + (i / pilCount) * length;
        const pil = new THREE.Mesh(
          axis === 'z' ? new THREE.BoxGeometry(0.42, height - 0.6, 0.58) : new THREE.BoxGeometry(0.58, height - 0.6, 0.42),
          mat
        );
        pil.position.set(
          axis === 'z' ? x + normalDir * 0.44 : x + off,
          height * 0.5,
          axis === 'z' ? z + off : z + normalDir * 0.44
        );
        this.group.add(pil);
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
    // Concept-matched readable moody battleship gunmetal ambient (all pipes, ribs & bevels read crisply!)
    const hemi = new THREE.HemisphereLight(0x7092ad, 0x1c2636, 0.72);
    this.group.add(hemi);
    this.extraLights.push(hemi);

    const keyDir = new THREE.DirectionalLight(0xd6eeff, 1.18);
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
    // Holding Cell #4 (X: -5..+5, Z: +6..+16, H: 4.5m) — Dark wet slate slabs matching concept_holding_cell_cryo_wing.png!
    addBox(0, -0.25, 11, 10, 0.5, 10, cellFloorMat, true);
    addBox(0, 4.5, 11, 10, 0.5, 10, darkMetalMat, true);
    addBox(0, 2.25, 16, 10, 4.5, 0.6, hullMat, true);
    addBox(5, 2.25, 11, 0.6, 4.5, 10, hullMat, true);
    // West cell wall with Secret Vent Opening at Z = +9.5..+12.5 (3.0m wide x 2.15m clear!)
    addBox(-5, 2.25, 7.75, 0.6, 4.5, 3.5, hullMat, true);
    addBox(-5, 2.25, 14.25, 0.6, 4.5, 3.5, hullMat, true);
    addBox(-5, 3.35, 11, 0.6, 2.3, 3.0, hullMat, true);
    const ventLintl = addBox(-5, 2.22, 11, 0.72, 0.18, 3.04, hazardMat, false);
    addInkOutline(ventLintl, 1.02);

    // West Secret Flank Vent Alley (X: -13..-5, Z: +6..+13, H: 3.6m)
    addBox(-9, -0.25, 9.5, 8, 0.5, 7, floorMat, true);
    addBox(-9, 3.6, 9.5, 8, 0.4, 7, darkMetalMat, true);
    addBox(-13, 1.8, 9.5, 0.6, 3.6, 7, hullMat, true);
    addBox(-9, 1.8, 13, 8, 3.6, 0.6, hullMat, true);

    // Holding Cell Shattered Cyan Force-Field Doorway + Solid Right Armored Bulkhead Pier mounting the Sparking Laser Lock!
    // (Exact concept_holding_cell_cryo_wing.png: solid steel pier behind keypad, tall fractured cyan doorway on left, warm amber overhead beacon!)
    addBox(3.75, 2.25, 6.0, 2.5, 4.5, 0.72, hullMat, true);
    const { frame: cellPortalFrame, barrierMeshes: shatteredBarrierMeshes } = createShatteredCellBarrier(7.0, 4.25, shipMats);
    cellPortalFrame.position.set(-1.1, 0, 6.0);
    this.group.add(cellPortalFrame);
    physics.addStaticBox(-1.1, 2.1, 6.0, 7.0, 4.2, 0.18, 'cell_barrier');
    for (const bm of shatteredBarrierMeshes) {
      bm.position.x -= 1.1;
      bm.position.z += 6.0;
      this.group.add(bm);
      this.cellBarrierMeshes.push(bm);
    }

    // Holding Cell Interior Rib + Dense Overhead Industrial Ceiling Pipe Canopy (catches warm orange beacon rim-light — exact concept_holding_cell_cryo_wing!)
    const cellRib = createCathedralBulkheadArch(9.6, 4.35, 'corridor', shipMats, 4.5);
    cellRib.position.set(0, 0, 14.3);
    this.group.add(cellRib);
    for (let pi = 0; pi < 6; pi++) {
      const px = -3.8 + pi * 1.52;
      const rad = pi % 2 === 0 ? 0.14 : 0.105;
      const ceilPipe = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 9.4, 8), pipeMat);
      ceilPipe.rotation.x = Math.PI / 2;
      ceilPipe.position.set(px, 4.18, 10.9);
      this.group.add(ceilPipe);
    }
    const cellPipeClamp = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.16, 0.24), shipMats.gunmetalTrim);
    cellPipeClamp.position.set(0, 4.12, 8.6);
    this.group.add(cellPipeClamp);

    const cellCausticMat = createWaterCausticsMaterial({
      baseColor: 0x04121c,
      causticColor: 0x52f8ff,
      opacity: 0.64,
      scale: 2.6,
      speed: 0.65,
      additive: true,
      puddleMin: 0.16,
      puddleMax: 0.56,
    });
    const cellCausticFloor = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.4), cellCausticMat);
    cellCausticFloor.rotation.x = -Math.PI / 2;
    cellCausticFloor.position.set(0, 0.018, 10.6);
    this.group.add(cellCausticFloor);
    this.animatedShaderMats.push(cellCausticMat);

    // Industrial Pipe Runs inside Holding Cell, Cellblock & Airlock Corridor walls (Act 2 Corridor concept match!)
    addWallPipeRun(4.55, 0.65, 11, 9.2, 'z');
    addWallPipeRun(4.55, 2.65, 11, 9.2, 'z');
    addWallPipeRun(-13.55, 0.8, -5, 20, 'z');
    addWallPipeRun(-13.55, 2.7, -5, 20, 'z');
    addWallPipeRun(13.55, 0.8, -5, 20, 'z');
    addWallPipeRun(13.55, 2.7, -5, 20, 'z');
    addWallPipeRun(-4.58, 0.65, -21, 9.4, 'z');
    addWallPipeRun(-4.58, 2.55, -21, 9.4, 'z');
    addWallPipeRun(4.58, 0.65, -21, 9.4, 'z');
    addWallPipeRun(4.58, 2.55, -21, 9.4, 'z');
    addWallPipeRun(-17.55, 0.9, -54, 52, 'z');
    addWallPipeRun(-17.55, 3.1, -54, 52, 'z');
    addWallPipeRun(17.55, 0.9, -54, 52, 'z');
    addWallPipeRun(17.55, 3.1, -54, 52, 'z');

    // HERO PROP #4: Holding Cell Laser Lock bolted SOLIDLY onto the right-hand armored bulkhead pier at (3.25, 1.45, 6.46)!
    this.cellLaserLock = createHoldingCellLaserLock();
    this.cellLaserLock.group.position.set(3.25, 1.45, 6.46);
    this.group.add(this.cellLaserLock.group);
    physics.addStaticBox(3.25, 1.45, 6.46, 0.62, 0.78, 0.28);
    // Invisible melee/stab hit proxy right over the Laser Lock Power Cell so swinging/stabbing it with the Chef's Knife registers cleanly!
    this.cellLockHitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.15, 0.65),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.cellLockHitProxy.position.set(3.25, 1.45, 6.56);
    this.cellLockHitProxy.userData.cellTarget = 'lock';
    this.group.add(this.cellLockHitProxy);
    this.interactables.push({
      id: 'cell_override',
      label: 'POWER CELL LOCKED — NEED PLASMA CHEF KNIFE',
      position: new THREE.Vector3(2.8, 1.45, 6.6),
      radius: 3.4,
      active: true,
      onInteract: () => {
        if (!this.knifeAssembled) {
          this.callbacks.onToast(`NEED CHEF'S KNIFE! (${this.knifePartsCollected.size}/3 PARTS)`);
          this.callbacks.onSubtitle(
            'CHEF',
            `Armored power cell is fused shut! I need to piece together my Plasma Chef's Knife (${this.knifePartsCollected.size}/3 parts) to jam straight into it!`,
            4.5
          );
          return;
        }
        this.hitCellPowerCell(2);
      },
    });

    // =========================================================================
    // HOLDING CELL #4 ESCAPE PUZZLE PROPS:
    // Bolted West Vent Grate + Cell Bunk + Scrap Assembly Workbench + 3 Scattered Knife Parts!
    // =========================================================================
    // 1. Heavy Bolted West Vent Grate physically sealing X = -5.0, Z = 11.0 until sliced with the Plasma Chef's Knife!
    this.ventGrate = createBoltedVentGrate(shipMats);
    this.ventGrate.group.position.set(-4.92, 1.09, 11.0);
    this.group.add(this.ventGrate.group);
    physics.addStaticBox(-5.0, 1.1, 11.0, 0.45, 2.2, 3.0, 'vent_grate');
    this.interactables.push({
      id: 'cell_vent_grate',
      label: 'BOLTED VENT GRATE — NEED PLASMA CHEF KNIFE',
      position: new THREE.Vector3(-4.5, 1.1, 11.0),
      radius: 2.8,
      active: true,
      onInteract: () => {
        if (!this.knifeAssembled) {
          this.callbacks.onToast(`WELDED SHUT! NEED CHEF'S KNIFE (${this.knifePartsCollected.size}/3 PARTS)`);
          this.callbacks.onSubtitle(
            'CHEF',
            `Heavy titanium weld-bolts! Once I reforge my Plasma Chef's Knife (${this.knifePartsCollected.size}/3 parts), I can slice straight through this grate!`,
            4.5
          );
          return;
        }
        this.hitCellVentGrate(2);
      },
    });

    // 2. Armored Steel Prison Bunk (SW corner) + Walnut Knife Handle & Brass Tang (Part 1/3)
    const cellBunk = createHoldingCellBunk(shipMats);
    cellBunk.position.set(-3.2, 0, 14.55);
    this.group.add(cellBunk);
    physics.addStaticBox(-3.2, 0.38, 14.55, 2.35, 0.76, 1.05);

    const handleProp = createKnifePartProp('handle');
    handleProp.position.set(-3.35, 0.84, 14.48);
    handleProp.rotation.y = 0.42;
    this.group.add(handleProp);
    this.knifePartMeshes.handle = handleProp;
    this.interactables.push({
      id: 'knife_part_handle',
      label: 'SCAVENGE WALNUT KNIFE HANDLE',
      position: new THREE.Vector3(-3.35, 0.9, 14.48),
      radius: 2.6,
      active: true,
      onInteract: () => this.collectKnifePart('handle'),
    });

    // 3. Snapped Forged Steel Blade resting on floor tray where Overlord Gordon-X9 tosses it! (Part 2/3)
    const bladeProp = createKnifePartProp('blade');
    bladeProp.position.set(0.35, 0.14, 8.85);
    bladeProp.rotation.y = -0.65;
    this.group.add(bladeProp);
    this.knifePartMeshes.blade = bladeProp;
    this.interactables.push({
      id: 'knife_part_blade',
      label: 'SCAVENGE SNAPPED STEEL BLADE',
      position: new THREE.Vector3(0.35, 0.45, 8.85),
      radius: 2.6,
      active: true,
      onInteract: () => this.collectKnifePart('blade'),
    });

    // 4. Cracked East Wall Conduit Junction Box + Glowing Alien Plasma Capacitor Core! (Part 3/3)
    const eastJunction = addBox(4.56, 1.15, 13.2, 0.34, 0.72, 0.62, shipMats.gunmetalTrim, false);
    addInkOutline(eastJunction, 1.03);
    const capProp = createKnifePartProp('capacitor');
    capProp.position.set(4.24, 1.15, 13.2);
    capProp.rotation.y = Math.PI / 2;
    this.group.add(capProp);
    this.knifePartMeshes.capacitor = capProp;
    this.interactables.push({
      id: 'knife_part_capacitor',
      label: 'PRY LOOSE ALIEN PLASMA CAPACITOR',
      position: new THREE.Vector3(4.1, 1.15, 13.2),
      radius: 2.8,
      active: true,
      onInteract: () => this.collectKnifePart('capacitor'),
    });

    // 5. South Wall Scrap Assembly Workbench — Reforge all 3 parts into the Plasma Chef's Knife!
    this.cellWorkbench = createCellWorkbench(shipMats);
    this.cellWorkbench.group.position.set(0.3, 0, 15.1);
    this.group.add(this.cellWorkbench.group);
    physics.addStaticBox(0.3, 0.48, 15.1, 2.2, 0.96, 0.92);
    this.interactables.push({
      id: 'cell_assemble_knife',
      label: 'CELL WORKBENCH — SCAVENGE KNIFE PARTS (0/3)',
      position: new THREE.Vector3(0.3, 1.05, 14.8),
      radius: 2.8,
      active: true,
      onInteract: () => this.assembleChefKnife(),
    });
    // Balanced cool-slate ambient fill inside Holding Cell #4 (FIXES the 93.0 white blowout on hands, walls & doorframe!)
    addLightAnchor(0.1, 3.35, 13.4, 0x9ec8e4, 2.0, 14, false, false);

    // 6. In-Engine Cutscene Overlord Gordon-X9 Actor (stands right outside Cell #4 glass during Act 2 opening taunt!)
    this.cellCutsceneBossRig = ModelFactory.createBossGordonX9Model();
    this.cellCutsceneBossRig.group.position.set(-1.05, 0.0, 2.45);
    this.cellCutsceneBossRig.group.scale.setScalar(0.74);
    this.cellCutsceneBossRig.group.visible = false;
    this.group.add(this.cellCutsceneBossRig.group);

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

    // Wheeled Stainless-Steel Culinary Evidence Cart parked left of Cell #4 holding the iconic Forged Steel Chef's Knife (exact concept_holding_cell_cryo_wing!)
    const evidenceCart = createEvidenceCart(shipMats);
    evidenceCart.position.set(-4.35, 0, 2.2);
    evidenceCart.rotation.y = 0.34;
    this.group.add(evidenceCart);
    physics.addStaticBox(-4.35, 0.5, 2.2, 1.8, 1.0, 1.2);
    const cartKnifeProp = createDiegeticWeaponPickup('knife', 0x52f6ff);
    cartKnifeProp.scale.setScalar(1.45);
    cartKnifeProp.position.set(-4.32, 1.02, 2.2);
    cartKnifeProp.rotation.y = 0.25;
    // Remove ground ring from decorative display knife on cart top
    if (cartKnifeProp.children.length > 0) {
      const last = cartKnifeProp.children[cartKnifeProp.children.length - 1];
      if ((last as THREE.Mesh).geometry?.type === 'RingGeometry') last.visible = false;
    }
    this.group.add(cartKnifeProp);
    // Tuck Cryo-Medkit cleanly into the East detention alcove so ZERO yellow croissant photobombs the Evidence Cart!
    this.spawnMedkit(new THREE.Vector3(6.2, 0.65, 1.4));
    // Twin Illuminated Emerald Cryo-Specimen Columns flanking the Cellblock vista beyond Holding Cell #4 (exact concept_holding_cell_cryo_wing.png sightline!)
    for (const [vx, vz, seed] of [[-8.6, -2.5, 11], [8.6, -2.5, 12]] as [number, number, number][]) {
      const detVat = createBioSpiceVat(6.4, 1.15, seed, shipMats);
      detVat.position.set(vx, 0, vz);
      this.group.add(detVat);
      physics.addStaticBox(vx, 1.8, vz, 2.4, 3.6, 2.4);
    }
    const detCrate1 = createFreightContainer(2.2, 1.4, 1.8, 'hazard', shipMats);
    detCrate1.position.set(3.6, 0.7, -3.5);
    this.group.add(detCrate1);
    physics.addStaticBox(3.6, 0.7, -3.5, 2.2, 1.4, 1.8);
    const detCrate2 = createFreightContainer(2.4, 1.4, 1.8, 'cryo', shipMats);
    detCrate2.position.set(-4.2, 0.7, -8.5);
    this.group.add(detCrate2);
    physics.addStaticBox(-4.2, 0.7, -8.5, 2.4, 1.4, 1.8);
    addBox(0, 0.65, -11.5, 4.2, 1.3, 1.2, hazardMat, true);
    // Tuck Recipe Page #1 neatly around the East alcove so no stray hoop clutters the Holding Cell sightline!
    addPagePedestalBase(1, 11.2, 0.0, -7.5, 0xffae2b);
    this.spawnPagePickup(1, new THREE.Vector3(11.2, 1.2, -7.5));

    // Upper Security Catwalk (Y = 3.8m) + Bright Edge Trim + Industrial Handrails + West Stepped Ramp + East Jump Pad
    addBox(0, 3.8, -14, 28, 0.42, 4.0, catwalkMat, true);
    addBox(0, 3.82, -11.98, 28, 0.14, 0.12, cyanHoloMat, false);
    addBox(-11.75, 3.8, -8, 4.5, 0.42, 8.0, catwalkMat, true);
    addBox(-9.52, 3.82, -8, 0.12, 0.14, 8.0, cyanHoloMat, false);
    addBox(11.75, 3.8, -5.5, 4.5, 0.42, 13.0, catwalkMat, true);
    addBox(9.52, 3.82, -5.5, 0.12, 0.14, 13.0, cyanHoloMat, false);
    addHandrail(-9.6, -12.05, 9.6, -12.05, 4.01);
    addHandrail(-9.55, -12.05, -9.55, -4.1, 4.01);
    addHandrail(9.55, -12.05, 9.55, 0.9, 4.01);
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

    // Detention Stylization: Heavy Cathedral Corridor Arches, Octagonal Airlock Portal, Console, Cryo Caustics & Floor Mist!
    const cellShaft = ModelFactory.createVolumetricShaft(0.85, 1.8, 4.2, 0xc8e4f5, 0.045);
    cellShaft.position.set(0, 2.2, 9.2);
    this.group.add(cellShaft);
    if (cellShaft.userData.animatedShaderMat) this.animatedShaderMats.push(cellShaft.userData.animatedShaderMat);

    for (const az of [-2.0, -8.5, -14.5]) {
      const arch = createCathedralBulkheadArch(27.2, 7.6, 'corridor', shipMats, 6.2);
      arch.position.set(0, 0, az);
      this.group.add(arch);
    }
    const detExitPortal = createOctagonalPortalFrame(9.6, 4.45, 0.6, shipMats, 0x62f6ff, 0xff58b4);
    detExitPortal.position.set(0, 0, -16.0);
    this.group.add(detExitPortal);
    const detConsole = ModelFactory.createSciFiConsole('CELL-04 LOCK', '#2cf4e6');
    detConsole.position.set(12.2, 0, 0.5);
    detConsole.rotation.y = -Math.PI / 2;
    this.group.add(detConsole);

    // Localized Wet Cryo Puddle Caustics (75%+ dark wet steel grating visible — exact Act 2 Corridor & Swatch #3!)
    const cryoPuddleMat = createWaterCausticsMaterial({
      baseColor: 0x051520,
      causticColor: 0x4ef6ff,
      opacity: 0.56,
      scale: 2.6,
      speed: 0.68,
      puddleMin: 0.42,
      puddleMax: 0.72,
    });
    const cryoPuddle = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 8.6), cryoPuddleMat);
    cryoPuddle.rotation.x = -Math.PI / 2;
    cryoPuddle.position.set(0.0, 0.022, -7.2);
    this.group.add(cryoPuddle);
    this.animatedShaderMats.push(cryoPuddleMat);

    const detMist = createLowGroundMistPlane(16, 18, 0x9ad4ee, 0.22);
    detMist.position.set(0, 0.36, -6.5);
    this.group.add(detMist);

    for (let i = 0; i < 6; i++) {
      const flour = new THREE.Mesh(
        new THREE.CircleGeometry(0.42 + (i % 3) * 0.18, 10),
        new THREE.MeshBasicMaterial({ color: 0xfff3d6, transparent: true, opacity: 0.42, depthWrite: false })
      );
      flour.rotation.x = -Math.PI / 2;
      flour.position.set(Math.sin(i) * 1.6, 0.02, -3.5 - i * 2.5);
      this.group.add(flour);
    }

    // Detention Exit Airlock Corridor (X: -5..+5, Z: -16..-26, H: 4.6m) — EXACT ACT 2 CORRIDOR CONCEPT MATCH!
    // Unobstructed center sightline, cyan-left / magenta-right angled sconces, localized wet cryo puddles, rolling low floor mist!
    addBox(0, -0.25, -21, 10, 0.5, 10, floorMat, true);
    addBox(0, 4.6, -21, 10, 0.5, 10, darkMetalMat, true);
    addBox(-5, 2.3, -21, 0.6, 4.6, 10, hullMat, true);
    addBox(5, 2.3, -21, 0.6, 4.6, 10, hullMat, true);
    for (const cz of [-17.4, -20.8, -24.2]) {
      const cArch = createCathedralBulkheadArch(9.5, 4.4, 'corridor', shipMats, 3.4);
      cArch.position.set(0, 0, cz);
      this.group.add(cArch);
    }
    const corrMistLow = createLowGroundMistPlane(8.8, 9.6, 0x9cdcf5, 0.32);
    corrMistLow.position.set(0, 0.24, -21.0);
    const corrMistBank = createVolumetricMistBank(8.8, 1.45, 0xb8e0f4, 0.30, 4);
    corrMistBank.position.set(0, 0.04, -21.4);
    // Exact Act 2 Corridor Concept: ONLY ONE subtle localized broken-puddle caustic pocket in the bottom-left foreground grate (NO full-corridor Voronoi web!)
    const corrCornerPuddleMat = createWaterCausticsMaterial({
      baseColor: 0x04121c,
      causticColor: 0x52f6ff,
      opacity: 0.52,
      scale: 2.8,
      speed: 0.62,
      additive: true,
      puddleMin: 0.36,
      puddleMax: 0.68,
    });
    const corrCaustic = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.0), corrCornerPuddleMat);
    corrCaustic.rotation.x = -Math.PI / 2;
    corrCaustic.position.set(-1.9, 0.02, -17.6);
    this.animatedShaderMats.push(corrCornerPuddleMat);
    this.group.add(corrMistLow, corrMistBank, corrCaustic);
    // Tuck the Frosting Piping Bag cleanly onto a side workbench crate on the LEFT alcove so center corridor is 100% dread-filled!
    const frostCrate = createFreightContainer(1.1, 0.78, 1.3, 'cryo', shipMats);
    frostCrate.position.set(-3.45, 0.39, -21.0);
    this.group.add(frostCrate);
    physics.addStaticBox(-3.45, 0.39, -21.0, 1.1, 0.78, 1.3);
    this.spawnWeaponPickup('frosting', new THREE.Vector3(-3.45, 0.98, -21.0));
    addSign(0, 3.65, -25.4, 0, 'CRYO-CARGO TRENCH', 'SECTOR 2 CONVEYOR BAY', '#2cf4e6');

    // Warm amber beacon rim glow bathing top of Cell #4 doorframe & ceiling pipes (offset clear of lintel -> ZERO white specular dot!) + cool blue-cyan Detention atmosphere
    addLightAnchor(-1.1, 3.85, 7.65, 0xff8c28, 1.35, 9.5, false, false);
    addLightAnchor(-2.2, 2.8, 3.2, 0xbce6ff, 1.85, 12, false, false);
    addLightAnchor(-3.2, 3.9, -19.5, 0x4ef6ff, 3.0, 16, false);
    addLightAnchor(3.2, 3.9, -22.5, 0xff44c4, 2.8, 16, false);
    addLightAnchor(0, 7.2, -5.0, 0x9cd8ee, 3.2, 26, true);
    addLightAnchor(0, 4.1, -21.0, 0x76dcf8, 2.0, 16, false);

    // =========================================================================
    // ZONE 2: CRYO-CARGO CONVEYOR TRENCH (X: -18..+18, Z: -26..-82, H: 11.0m)
    // =========================================================================
    addBox(0, -0.25, -54, 36, 0.5, 56, floorMat, true);
    addBox(0, 11.0, -54, 36, 0.5, 56, darkMetalMat, true);
    addBox(-18, 5.5, -54, 0.7, 11.0, 56, hullMat, true);
    addBox(18, 5.5, -54, 0.7, 11.0, 56, hullMat, true);
    // South & North bulkhead walls with 10m central portals framed by beveled octagonal portals!
    addBox(-11.5, 5.5, -26, 13, 11.0, 0.7, hullMat, true);
    addBox(11.5, 5.5, -26, 13, 11.0, 0.7, hullMat, true);
    addBox(0, 7.8, -26, 10, 6.4, 0.7, hullMat, true);
    addBox(-11.5, 5.5, -82, 13, 11.0, 0.7, hullMat, true);
    addBox(11.5, 5.5, -82, 13, 11.0, 0.7, hullMat, true);
    addBox(0, 8.2, -82, 10, 5.6, 0.7, hullMat, true);
    const cargoPortalS = createOctagonalPortalFrame(9.6, 4.5, 0.7, shipMats, 0x62f6ff, 0xff58b4);
    cargoPortalS.position.set(0, 0, -26.0);
    const cargoPortalN = createOctagonalPortalFrame(9.6, 5.2, 0.7, shipMats, 0x62f6ff, 0xffae2b);
    cargoPortalN.position.set(0, 0, -82.0);
    this.group.add(cargoPortalS, cargoPortalN);

    // Sculpted Center Raised Conveyor Spine + 6 Corrugated Industrial Freight Containers!
    const conveyorSpine = createConveyorDeckSpine(42, 4.8, shipMats);
    conveyorSpine.position.set(0, 0, -53);
    this.group.add(conveyorSpine);
    physics.addStaticBox(0, 0.42, -53, 4.8, 0.85, 42);
    for (const [cx, cz] of [
      [-8.5, -38],
      [8.5, -38],
      [-8.5, -50],
      [8.5, -50],
      [-8.5, -62],
      [8.5, -62],
    ]) {
      const container = createFreightContainer(3.2, 2.3, 5.4, cx < 0 ? 'cryo' : 'hazard', shipMats);
      container.position.set(cx, 1.15, cz);
      this.group.add(container);
      physics.addStaticBox(cx, 1.15, cz, 3.2, 2.3, 5.4);
    }
    const cargoBarricade = createFreightContainer(8.4, 1.7, 1.6, 'hazard', shipMats);
    cargoBarricade.position.set(0, 0.85, -75);
    this.group.add(cargoBarricade);
    physics.addStaticBox(0, 0.85, -75, 8.4, 1.7, 1.6);

    // Elevated West & East Crane Gantries (Y = 4.4m) + Handrails + Mid-Trench Cross-Bridge (Z = -54)
    addBox(-15.25, 4.4, -56, 5.5, 0.45, 40, catwalkMat, true);
    addBox(15.25, 4.4, -56, 5.5, 0.45, 40, catwalkMat, true);
    addBox(0, 4.4, -54, 25.0, 0.45, 5.0, catwalkMat, true);
    addBox(-5.5, 5.2, -51.7, 3.6, 1.15, 0.35, darkMetalMat, true);
    addBox(5.5, 5.2, -51.7, 3.6, 1.15, 0.35, darkMetalMat, true);
    addHandrail(-12.55, -36.5, -12.55, -51.5, 4.62);
    addHandrail(-12.55, -56.5, -12.55, -75.5, 4.62);
    addHandrail(12.55, -36.5, 12.55, -51.5, 4.62);
    addHandrail(12.55, -56.5, 12.55, -75.5, 4.62);
    addHandrail(-12.2, -56.4, 12.2, -56.4, 4.62);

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

    // Heavy Overhead X-Braced Cargo Gantry Trusses + 3D Wall Pilasters/Dado + Articulated Steel I-Beam Overhead Crane Carriage + Wet Deck Puddles!
    addWallArchitecturalRibbing(-18, -54, 52, 11.0, 'z', 1);
    addWallArchitecturalRibbing(18, -54, 52, 11.0, 'z', -1);
    // Articulated Industrial Overhead Gantry Crane Bridge, Twin Pulley Drums, Hydraulic Hoist Cylinders & Chipped Hazard Bumpers (ZERO floating cube!)
    const craneGroup = new THREE.Group();
    craneGroup.position.set(0, 8.75, -44);
    const craneBridgeL = new THREE.Mesh(new THREE.BoxGeometry(26.0, 0.56, 0.42), shipMats.gunmetalRib);
    craneBridgeL.position.z = -0.85;
    const craneBridgeR = craneBridgeL.clone();
    craneBridgeR.position.z = 0.85;
    const trolleyChassis = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.44, 2.15), shipMats.gunmetalTrim);
    addInkOutline(trolleyChassis, 1.02);
    const trolleyBumperF = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.24, 0.14), hazardMat);
    trolleyBumperF.position.set(0, -0.04, 1.10);
    const trolleyBumperB = trolleyBumperF.clone();
    trolleyBumperB.position.z = -1.10;
    craneGroup.add(craneBridgeL, craneBridgeR, trolleyChassis, trolleyBumperF, trolleyBumperB);
    // Twin cylindrical steel hoist winch drums + side hydraulic cylinders + dual braided hoist cables
    for (const dx of [-0.88, 0.88]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.45, 14), shipMats.pipeSteel);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(dx, 0.28, 0);
      addInkOutline(drum, 1.02);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 3.2, 6), shipMats.pipeSteel);
      cable.position.set(dx * 0.65, -1.75, 0);
      craneGroup.add(drum, cable);
    }
    const hoistBlock = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.52, 0.56), shipMats.gunmetalRib);
    hoistBlock.position.set(0, -3.45, 0);
    addInkOutline(hoistBlock, 1.02);
    const hoistHazard = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.18, 0.59), hazardMat);
    hoistHazard.position.set(0, -3.45, 0);
    const craneHook = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.085, 8, 14, Math.PI * 1.45), shipMats.stainlessSteel);
    craneHook.position.set(0, -4.05, 0);
    craneHook.rotation.z = Math.PI * 0.78;
    craneGroup.add(hoistBlock, hoistHazard, craneHook);
    this.group.add(craneGroup);
    for (const tz of [-34, -44, -54, -64, -74]) {
      const tArch = createCathedralBulkheadArch(35.0, 10.6, 'cargo', shipMats, 9.8);
      tArch.position.set(0, 0, tz);
      this.group.add(tArch);
    }
    // Frozen bakery cargo crates & cryo canisters riding the center conveyor belt + flanking stacked barrels!
    for (const [bx, bz] of [[-1.1, -39], [0.9, -48], [-0.8, -60]]) {
      const box = createFreightContainer(1.4, 0.95, 1.6, bx < 0 ? 'cryo' : 'hazard', shipMats);
      box.position.set(bx, 1.32, bz);
      this.group.add(box);
    }
    for (const [bx, bz] of [[-5.6, -42], [5.8, -44], [-5.4, -57], [5.6, -65]]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12), shipMats.pipeSteel);
      barrel.position.set(bx, 0.58, bz);
      addInkOutline(barrel, 1.03);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.435, 0.435, 0.14, 12), bx < 0 ? cyanHoloMat : hazardMat);
      band.position.set(bx, 0.72, bz);
      this.group.add(barrel, band);
    }
    const cargoMist = createLowGroundMistPlane(30, 48, 0x8cc8e6, 0.24);
    cargoMist.position.set(0, 0.42, -54);
    this.group.add(cargoMist);
    addSign(0, 4.7, -81.3, 0, 'CENTRAL ATRIUM', '3-TIER REACTOR HUB • W: MESS • E: HYDRO', '#62f6ff');
    addLightAnchor(0, 9.8, -38, 0x62ecff, 4.6, 32, false);
    addLightAnchor(0, 9.8, -54, 0xffcb78, 4.8, 34, false);
    addLightAnchor(0, 9.8, -72, 0x62ecff, 4.4, 30, true);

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

    // Sculpted Octagonal Atrium Culinary Reactor Core + Glazed Holo-Donut + Orbital Scan Rings + Volumetric Shaft!
    const { pedestal: atriumPedestal, holoSpinner: holoDonut } = createAtriumReactorCore(shipMats);
    atriumPedestal.position.set(0, 0, -104);
    holoDonut.position.set(0, 4.4, -104);
    this.group.add(atriumPedestal, holoDonut);
    physics.addStaticBox(0, 0.7, -104, 8.0, 1.4, 8.0);
    this.spinProps.push(holoDonut);

    const atriumShaft = ModelFactory.createVolumetricShaft(2.4, 5.4, 13.8, 0x6ce8ff, 0.14);
    atriumShaft.position.set(0, 6.9, -104);
    this.group.add(atriumShaft);
    if (atriumShaft.userData.animatedShaderMat) this.animatedShaderMats.push(atriumShaft.userData.animatedShaderMat);

    // Real-time Planar Mirror Deck around Atrium Core framed cleanly by a Beveled Gunmetal Curb Ring + Subtle Cyan Rim!
    this.atriumReflector = new Reflector(new THREE.CircleGeometry(8.2, 36), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x4a5a74,
      multisample: 0,
    });
    this.atriumReflector.rotation.x = -Math.PI / 2;
    this.atriumReflector.position.set(0, 0.014, -104);
    this.atriumReflector.visible = false;
    this.atriumReflector.userData.skipNormalOutline = true;
    const mirrorCurb = new THREE.Mesh(new THREE.TorusGeometry(8.24, 0.15, 8, 48), shipMats.gunmetalTrim);
    mirrorCurb.rotation.x = Math.PI / 2;
    mirrorCurb.position.set(0, 0.08, -104);
    const mirrorAccent = new THREE.Mesh(
      new THREE.TorusGeometry(8.08, 0.035, 6, 48),
      new THREE.MeshBasicMaterial({ color: 0x4ef6ff })
    );
    mirrorAccent.rotation.x = Math.PI / 2;
    mirrorAccent.position.set(0, 0.05, -104);
    this.group.add(this.atriumReflector, mirrorCurb, mirrorAccent);

    const atriumMist = createLowGroundMistPlane(28, 28, 0x8cc8e6, 0.18);
    atriumMist.position.set(0, 0.35, -104);
    this.group.add(atriumMist);

    // 3D Armored Wall Pilasters, Horizontal Dado Beams & Overhead Structural Ceiling Cross-Beams + Pipes (eliminates empty warehouse walls & black void ceiling!)
    addWallArchitecturalRibbing(-14, -126, 14, 14.0, 'x', 1);
    addWallArchitecturalRibbing(14, -126, 14, 14.0, 'x', 1);
    addWallArchitecturalRibbing(-22, -90.5, 16, 14.0, 'z', 1);
    addWallArchitecturalRibbing(22, -90.5, 16, 14.0, 'z', -1);
    for (const cx of [-6.0, 6.0]) {
      const ceilLongBeam = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 42.0), shipMats.gunmetalRib);
      ceilLongBeam.position.set(cx, 13.5, -104);
      this.group.add(ceilLongBeam);
    }
    for (const cz of [-96, -112]) {
      const ceilCross = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.65, 0.72), shipMats.gunmetalTrim);
      ceilCross.position.set(0, 13.55, cz);
      this.group.add(ceilCross);
    }

    for (const az of [-90, -104, -118]) {
      const aArch = createCathedralBulkheadArch(43.2, 13.5, 'atrium', shipMats, 11.5);
      aArch.position.set(0, 0, az);
      this.group.add(aArch);
    }
    const atrWestPortal = createOctagonalPortalFrame(9.6, 5.8, 0.7, shipMats, 0xff5da2, 0xffb248);
    atrWestPortal.rotation.y = Math.PI / 2;
    atrWestPortal.position.set(-22, 0, -104);
    const atrEastPortal = createOctagonalPortalFrame(9.6, 5.8, 0.7, shipMats, 0x3eff96, 0x62f6ff);
    atrEastPortal.rotation.y = Math.PI / 2;
    atrEastPortal.position.set(22, 0, -104);
    const atrNorthPortal = createOctagonalPortalFrame(11.6, 5.5, 0.8, shipMats, 0xffae2b, 0x62f6ff);
    atrNorthPortal.position.set(0, 0, -126);
    this.group.add(atrWestPortal, atrEastPortal, atrNorthPortal);

    for (const [bx, bz] of [
      [-11, -94],
      [11, -94],
      [-11, -114],
      [11, -114],
    ]) {
      const bar = createFreightContainer(4.0, 1.6, 1.6, bx < 0 ? 'hazard' : 'cryo', shipMats);
      bar.position.set(bx, 0.8, bz);
      this.group.add(bar);
      physics.addStaticBox(bx, 0.8, bz, 4.0, 1.6, 1.6);
    }
    // Move Atrium medkit onto the West freight crate so zero bright-green ring overlaps the hero Holo-Donut silhouette!
    this.spawnMedkit(new THREE.Vector3(-11, 2.05, -94));

    // Tier 2 Mezzanine Ring (Y = 4.2m) + Full Industrial Handrails + 4 Corner Jump Pads + Weapon #5 (Waffle Shield)
    addBox(-19.75, 4.2, -104, 4.5, 0.45, 44, catwalkMat, true);
    addBox(19.75, 4.2, -104, 4.5, 0.45, 44, catwalkMat, true);
    addBox(0, 4.2, -84.25, 35, 0.45, 4.5, catwalkMat, true);
    addBox(0, 4.2, -123.75, 35, 0.45, 4.5, catwalkMat, true);
    addHandrail(-17.55, -86.6, -17.55, -121.4, 4.42);
    addHandrail(17.55, -86.6, 17.55, -121.4, 4.42);
    addHandrail(-17.5, -86.55, 17.5, -86.55, 4.42);
    addHandrail(-17.5, -121.45, 17.5, -121.45, 4.42);
    for (const [jx, jz] of [
      [-15.2, -88],
      [15.2, -88],
      [-15.2, -120],
      [15.2, -120],
    ]) {
      addJumpPad(jx, 0.12, jz, 5.2, 15.6);
    }
    this.spawnWeaponPickup('waffle', new THREE.Vector3(-19.75, 4.95, -104.0));

    // Tier 3 Upper Reactor Gantry (Y = 8.4m) + Structural Steel I-Beam Support Girders + Guardrails + Tier-2 Jump Pads + Recipe Page #3
    addBox(0, 8.4, -104, 35.0, 0.45, 4.2, catwalkMat, true);
    for (const gz of [-102.2, -105.8]) {
      const girder = createCatwalkSupportGirder(35.0, 4.2, shipMats);
      girder.position.set(0, 8.2, gz);
      this.group.add(girder);
    }
    // Structural steel gusset brackets under Tier 2 Mezzanine Ring so nothing ever floats!
    for (const mz of [-90, -104, -118]) {
      for (const side of [-1, 1]) {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.36), shipMats.gunmetalTrim);
        bracket.position.set(side * 19.8, 2.8, mz);
        bracket.rotation.z = side * 0.68;
        this.group.add(bracket);
      }
    }
    addHandrail(-17.0, -101.95, 17.0, -101.95, 8.62);
    addHandrail(-17.0, -106.05, 17.0, -106.05, 8.62);
    addJumpPad(-19.5, 4.52, -97.5, 5.2, 15.6);
    addJumpPad(19.5, 4.52, -97.5, 5.2, 15.6);
    addPagePedestalBase(3, 0.0, 8.625, -104.0, 0x2cf4e6);
    this.spawnPagePickup(3, new THREE.Vector3(0, 9.5, -104));

    addSign(-21.4, 6.2, -104, Math.PI / 2, 'MESS HALL', '← TEST KITCHEN & WEST COUPLING', '#ff5da2');
    addSign(21.4, 6.2, -104, -Math.PI / 2, 'HYDROPONICS', 'BIO-DOME & EAST COUPLING →', '#7dff5b');
    addSign(0, 6.8, -125.3, 0, 'ORBITAL PROMENADE', 'NEEDS WEST + EAST COUPLINGS', '#ffae2b');

    addLightAnchor(0, 12.2, -104, 0xa8e2ff, 5.4, 42, false);
    addLightAnchor(-14, 7.6, -104, 0xff5da2, 3.0, 26, false);
    addLightAnchor(14, 7.6, -104, 0x62ff9e, 3.6, 26, false);
    addLightAnchor(0, 6.6, -122, 0xffbe55, 4.2, 26, true);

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
    // EXACT ACT 3 MESS HALL CONCEPT ART: Warm Weathered Olive-Gunmetal Galley Steel + Solid Stained Steel Deck Plates!
    addBox(-53, -0.25, -101.5, 30, 0.5, 31, messFloorMat, true);
    addBox(-53, 8.5, -101.5, 30, 0.5, 31, darkMetalMat, true);
    addBox(-53, 4.25, -117, 30, 8.5, 0.6, messWallMat, true);
    addBox(-38, 4.25, -113.5, 0.6, 8.5, 7, messWallMat, true);
    // North wall (Z = -86) with Secret Pantry Vent Opening at X = -57.6..-54.4 (3.2m wide x 2.15m clear!)
    addBox(-46.2, 4.25, -86, 16.4, 8.5, 0.6, messWallMat, true);
    addBox(-62.8, 4.25, -86, 10.4, 8.5, 0.6, messWallMat, true);
    addBox(-56, 5.35, -86, 3.2, 6.3, 0.6, messWallMat, true);
    addBox(-56, 2.22, -86, 3.2, 0.16, 0.72, amberVentMat, false);
    // West wall (X = -68) with 8m Freezer portal at Z = -106..-114
    addBox(-68, 4.25, -96, 0.6, 8.5, 20, messWallMat, true);
    addBox(-68, 4.25, -115.5, 0.6, 8.5, 3, messWallMat, true);
    addBox(-68, 6.5, -110, 0.6, 4.0, 8, messWallMat, true);

    // Hidden Dry Goods Pantry Vault (X: -64..-48, Z: -76..-86, H: 4.5m) + Recipe Page #4
    addBox(-56, -0.25, -81, 16, 0.5, 10, floorMat, true);
    addBox(-56, 4.5, -81, 16, 0.5, 10, copperMat, true);
    addBox(-56, 2.25, -76, 16, 4.5, 0.6, hullMat, true);
    addBox(-64, 2.25, -81, 0.6, 4.5, 10, hullMat, true);
    addBox(-48, 2.25, -81, 0.6, 4.5, 10, hullMat, true);
    addPagePedestalBase(4, -56.0, 0.0, -80.0, 0xff7b29);
    this.spawnPagePickup(4, new THREE.Vector3(-56, 1.25, -80));

    // Test Kitchen Comedy Prep Islands — EXACT ACT 3 MESS HALL CONCEPT ART!
    const addStainlessPrepTable = (tx: number, tz: number, sx: number, sz: number, withChaos = false): void => {
      physics.addStaticBox(tx, 0.55, tz, sx, 1.1, sz);
      const tbl = createIndustrialPrepTable(sx, sz, shipMats, withChaos);
      tbl.position.set(tx, 0, tz);
      // Orient the front cabinet/drawers facing the player's entry from East (+X) when in main kitchen!
      tbl.rotation.y = Math.PI / 2;
      this.group.add(tbl);
    };

    // 1. Speed-10 Stand Mixer Arena (-54, 1.12, -104) — Proper Counter-Depth Table (sx=4.2 width along Z, sz=2.1 depth along X) with Continuous Mixer-to-Floor Batter Cascade!
    addStainlessPrepTable(-54, -104, 4.2, 2.1, true);
    this.chaoticMixerProp = createStandMixer(true);
    this.chaoticMixerProp.group.position.set(-53.25, 1.09, -103.2);
    this.chaoticMixerProp.group.rotation.y = Math.PI * 0.42; // Iconic red silhouette right at front-left lip above drips & puddle!
    this.chaoticMixerProp.group.scale.setScalar(1.48);
    this.chaoticMixerProp.headPivot.rotation.z = 0.22;
    this.group.add(this.chaoticMixerProp.group);

    // Overhead Stainless Pot & Utensil Hook Rack (beefy twin-rail rack perpendicular to camera!)
    const potHookRack = createHangingPotHookRack(4.6, shipMats);
    potHookRack.position.set(-54, 3.72, -104);
    potHookRack.rotation.y = Math.PI / 2;
    this.group.add(potHookRack);

    // Crisp Neutral-White Dusty Kitchen Spotlight Beam cutting through dark slate-olive galley (ZERO opaque mustard-yellow fog washing out cherry-red Stand Mixer!)
    const mixerShaftMat = createVolumetricBeamMaterial(0xf4f2e8, 0.095, { topFade: 0.90, bottomFade: 0.25, edgePower: 2.35 });
    const mixerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 2.85, 8.2, 20, 1, true), mixerShaftMat);
    mixerShaft.position.set(-53.4, 4.1, -103.8);
    mixerShaft.rotation.z = -0.14;
    mixerShaft.userData.skipNormalOutline = true;
    this.group.add(mixerShaft);
    this.animatedShaderMats.push(mixerShaftMat);
    // Crisp neutral-white overhead keylight so the glossy cherry-red Stand Mixer & golden batter pop with 100% Concept 3 saturation!
    addLightAnchor(-52.8, 4.8, -103.6, 0xfff8ec, 2.4, 15, false, false);
    const flourMotes = ModelFactory.createAmbientParticles(
      155,
      new THREE.Vector3(-57, 0.8, -107.5),
      new THREE.Vector3(-49.5, 6.6, -100),
      [0xffffff, 0xf8f2e4],
      0.062
    );
    this.group.add(flourMotes);
    // Soft radial-feathered powdery white flour scatter dusting the steel deck around the floor batter spill (ZERO square border!)
    const floorFlourScatter = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.8),
      new THREE.MeshStandardMaterial({
        map: getFlourDustFloorTex(),
        color: 0xfaf4e8,
        transparent: true,
        opacity: 0.72,
        roughness: 0.94,
        depthWrite: false,
      })
    );
    floorFlourScatter.rotation.x = -Math.PI / 2;
    floorFlourScatter.position.set(-52.8, 0.014, -103.5);
    floorFlourScatter.userData.skipNormalOutline = true;
    this.group.add(floorFlourScatter);
    this.bubbles.push({
      id: 'bubble_mixer',
      position: new THREE.Vector3(-54, 3.1, -104),
      text: '🛸 "IT’S AT SPEED 10! MY TENTACLE IS STUCK IN THE DOUGH HOOK!"',
      active: true,
    });

    // 2. Rolling Pin Binoculars Vignette (-48, 0.55, -96) + Weapon #7 (Rolling Pin)
    addStainlessPrepTable(-48, -96, 1.8, 3.2, false);
    this.spawnWeaponPickup('rollingpin', new THREE.Vector3(-48.0, 1.65, -96.0));
    this.bubbles.push({
      id: 'bubble_rollingpin',
      position: new THREE.Vector3(-48, 2.7, -96),
      text: '🛸 "BROKEN EARTH TELESCOPE! EVERYTHING LOOKS LIKE WOOD!"',
      active: true,
    });

    // 3. Stolen Microwave Plasma Vignette (-60, 0.55, -112) + Weapon #8 (Blowtorch)
    addStainlessPrepTable(-60, -112, 1.8, 3.2, false);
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
    addStainlessPrepTable(-48, -112, 1.8, 3.2, false);
    this.spawnMedkit(new THREE.Vector3(-48, 1.45, -112));
    this.bubbles.push({
      id: 'bubble_mitts',
      position: new THREE.Vector3(-44, 2.7, -106),
      text: '🛸 "BEHOLD! EMPEROR OF SOFT HANDS! ZERO PLASMA DEFENSE, MAXIMUM COZY!"',
      active: true,
    });

    // Act 3 Mess Hall Architectural Dressings: Prominent LEFT-Wall Angled CRT Monitor Bank (South Z = -116, facing +Z/North-East!), Rear Fridge & Octagonal Entry!
    const monBankLeft = createWallMonitorBank(7.2, shipMats);
    monBankLeft.position.set(-56.5, 0, -115.6);
    const monBankLeft2 = createWallMonitorBank(5.6, shipMats);
    monBankLeft2.position.set(-64.5, 0, -113.2);
    monBankLeft2.rotation.y = 0.55;
    const monBankBack = createWallMonitorBank(5.6, shipMats);
    monBankBack.position.set(-67.0, 0, -97.5);
    monBankBack.rotation.y = Math.PI / 2;
    this.group.add(monBankLeft, monBankLeft2, monBankBack);

    // Commercial Dual-Door Brushed Dark Stainless Pantry Fridge + Upper Louver Grille + Chrome Vertical Handles + Wall Shelving (exact Act 3 background — ZERO bright white box!)
    const fridgeSteelMat = createStylizedMaterial({
      color: 0x4b5864,
      metalness: 0.72,
      roughness: 0.34,
      rimColor: 0xd8c8a8,
      rimStrength: 0.20,
    });
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.9, 2.6), fridgeSteelMat);
    fridge.position.set(-66.7, 1.95, -103.5);
    addInkOutline(fridge, 1.02);
    const fridgeSeam = new THREE.Mesh(new THREE.BoxGeometry(1.54, 3.1, 0.06), darkMetalMat);
    fridgeSeam.position.set(-66.7, 1.65, -103.5);
    const fridgeVent = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.48, 2.3), shipMats.gunmetalRib);
    fridgeVent.position.set(-66.7, 3.52, -103.5);
    for (const hz of [-103.30, -103.70]) {
      const fHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.25, 8), shipMats.stainlessSteel);
      fHandle.position.set(-65.86, 2.0, hz);
      this.group.add(fHandle);
    }
    this.group.add(fridge, fridgeSeam, fridgeVent);

    // Commercial Back-Wall Steel Shelving + Copper Stockpot & Stacked Flour Canisters (fills Mess Hall rear depth!)
    for (const sy of [2.1, 3.1]) {
      const wShelf = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 4.6), shipMats.gunmetalTrim);
      wShelf.position.set(-67.2, sy, -107.6);
      this.group.add(wShelf);
    }
    const backPot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.34, 14), copperMat);
    backPot.position.set(-67.15, 2.31, -106.8);
    addInkOutline(backPot, 1.03);
    const backCanister = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.38, 12), shipMats.stainlessSteel);
    backCanister.position.set(-67.15, 2.33, -108.1);
    addInkOutline(backCanister, 1.03);
    this.group.add(backPot, backCanister);

    // Glowing Floating Illustrated Golden Parchment Recipe Page on the RIGHT negative space (z = -107.2, exact Act 3 concept art, ZERO chef-hat overlap!)
    const decoPageGroup = new THREE.Group();
    const parchmentTex = getRecipeParchmentTex();
    const decoPage = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.72, 0.56),
      createStylizedMaterial({
        map: parchmentTex,
        emissive: 0xffb242,
        emissiveIntensity: 0.36,
        rimColor: 0xffe8a0,
        rimStrength: 0.52,
      })
    );
    decoPage.rotation.x = 0.14;
    decoPage.rotation.z = -0.10;
    addInkOutline(decoPage, 1.04);
    const decoGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe07a, transparent: true, opacity: 0.85, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), decoGlowMat);
      sp.position.set(Math.sin(a) * 0.14, Math.sin(a * 1.5) * 0.42, Math.cos(a) * 0.48);
      sp.userData.skipNormalOutline = true;
      decoPageGroup.add(sp);
    }
    decoPageGroup.add(decoPage);
    decoPageGroup.position.set(-54.2, 2.38, -107.0);
    this.group.add(decoPageGroup);
    this.spinProps.push(decoPageGroup);

    // Prominent Octagonal Entry Doorway framing the player's approach into the Mess Hall (exact Act 3 foreground framing!)
    const messEntryPortal = createOctagonalPortalFrame(9.6, 5.4, 0.7, shipMats, 0xffb248, 0x62f6ff);
    messEntryPortal.rotation.y = Math.PI / 2;
    messEntryPortal.position.set(-38.0, 0, -104.0);
    const messInnerFrame = createOctagonalPortalFrame(11.4, 6.2, 0.8, shipMats, 0xffb248, 0xffd280);
    messInnerFrame.rotation.y = Math.PI / 2;
    messInnerFrame.position.set(-44.8, 0, -104.0);
    const freezerPortal = createOctagonalPortalFrame(7.8, 4.4, 0.6, shipMats, 0x76f0ff, 0x76f0ff);
    freezerPortal.rotation.y = Math.PI / 2;
    freezerPortal.position.set(-68.0, 0, -110.0);
    this.group.add(messEntryPortal, messInnerFrame, freezerPortal);

    const messMist = createLowGroundMistPlane(24, 24, 0xd8d6c8, 0.16);
    messMist.position.set(-54, 0.30, -104);
    this.group.add(messMist);

    addWallPipeRun(-53, 5.2, -116.5, 28, 'x');
    addWallPipeRun(-67.5, 1.4, -101.5, 28, 'z');
    addWallPipeRun(-67.5, 4.6, -101.5, 28, 'z');
    for (const mx of [-42, -50, -58, -65]) {
      const mArch = createCathedralBulkheadArch(30.4, 8.2, 'messhall', shipMats, 7.6);
      mArch.rotation.y = Math.PI / 2;
      mArch.position.set(mx, 0, -101.5);
      this.group.add(mArch);
    }
    const messConsole = ModelFactory.createSciFiConsole('MIXER LAB', '#ffb248');
    messConsole.position.set(-40, 0, -114);
    messConsole.rotation.y = Math.PI;
    this.group.add(messConsole);

    // 4A-3 Sub-Zero Walk-In Cryo Freezer (X: -68..-84, Z: -94..-126, H: 7.0m)
    // Brushed-Stainless Insulated Panels + Ice-Slicked Dark Steel Floor + Sheet-Pan & Cryo-Canister Racks + Evaporator Fan Units + PVC Strip Curtain + Dense Cryo Vapor!
    addBox(-76, -0.25, -110, 16, 0.5, 32, cryoFloorMat, true);
    addBox(-76, 7.0, -110, 16, 0.5, 32, darkMetalMat, true);
    addBox(-84, 3.5, -110, 0.7, 7.0, 32, cryoMat, true);
    addBox(-76, 3.5, -94, 16, 7.0, 0.7, cryoMat, true);
    addBox(-76, 3.5, -126, 16, 7.0, 0.7, cryoMat, true);
    for (const fz of [-103, -115]) {
      const rack = createFreezerFrostRack(1.5, 3.1, 6.2, shipMats);
      rack.position.set(-76, 0, fz);
      this.group.add(rack);
      physics.addStaticBox(-76, 1.55, fz, 1.5, 3.1, 6.2);
    }
    // Offset Freezer arches cleanly around Z = -110 using icy-cyan 'freezer' style (KILLS the purple/magenta wall cast!)
    for (const fz of [-98.5, -106.2, -113.8, -121.5]) {
      const fArch = createCathedralBulkheadArch(15.2, 6.7, 'freezer', shipMats, 7.6);
      fArch.position.set(-76, 0, fz);
      this.group.add(fArch);
    }
    // Heavy Frosted Chiller Coolant Pipe Manifolds & Pressure Gauges on Back Freezer Wall (breaks up flat wall grid!)
    addWallPipeRun(-83.4, 1.2, -110, 28, 'z');
    addWallPipeRun(-83.4, 3.0, -110, 28, 'z');
    for (const gz of [-103.5, -116.5]) {
      const chillerBox = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.4, 2.2), shipMats.gunmetalRib);
      chillerBox.position.set(-83.4, 1.6, gz);
      addInkOutline(chillerBox, 1.02);
      const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 14), new THREE.MeshBasicMaterial({ color: 0x8ef4ff }));
      gauge.rotation.z = Math.PI / 2;
      gauge.position.set(-83.02, 2.15, gz);
      this.group.add(chillerBox, gauge);
    }
    // 2 Heavy Ceiling-Mounted Industrial Cryo Evaporator Fan Coil Units + Hanging Icicles!
    for (const ez of [-102, -116]) {
      const evap = createFreezerEvaporatorUnit(shipMats);
      evap.position.set(-76, 5.75, ez);
      this.group.add(evap);
    }
    // Translucent Walk-In Freezer PVC Strip Curtain across the Mess Hall -> Freezer doorway + Frosted -40C Thermostat!
    const stripCurtain = createFreezerStripCurtain(7.2, 4.2, shipMats);
    stripCurtain.rotation.y = Math.PI / 2;
    stripCurtain.position.set(-68.4, 0, -110.0);
    this.group.add(stripCurtain);
    addSign(-83.4, 4.6, -110, Math.PI / 2, 'CRYO-VAULT -40°C', 'SUB-ZERO DOUGH STORAGE', '#7ef4ff');

    // Subtle Ground-Hugging Dry-Ice Freezer Fog Sheets (lets the glossy dark ice-slicked slate floor reflections shine cleanly!)
    const freezerMistLow = createLowGroundMistPlane(14.5, 28, 0xb8f0ff, 0.16);
    freezerMistLow.position.set(-76, 0.12, -110);
    const freezerMistMid = createLowGroundMistPlane(13.5, 26, 0xd4f8ff, 0.10);
    freezerMistMid.position.set(-76, 0.34, -110);
    this.group.add(freezerMistLow, freezerMistMid);
    const freezerSnowMotes = ModelFactory.createAmbientParticles(
      110,
      new THREE.Vector3(-83, 0.3, -124),
      new THREE.Vector3(-69, 5.8, -96),
      [0xe4faff, 0x8ef2ff],
      0.06
    );
    this.group.add(freezerSnowMotes);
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

    // Moody neutral-cool dark slate galley lighting with focused spotlight on the prep island (exact Act 3 concept art contrast!)
    addLightAnchor(-32, 6.2, -104, 0x9ac6dc, 3.0, 24, false);
    addLightAnchor(-54, 7.8, -101.5, 0xe8eff4, 2.8, 28, false);
    addLightAnchor(-56, 3.8, -81, 0xffbe55, 3.0, 18, false);
    addLightAnchor(-76, 6.2, -110, 0x80ecff, 4.2, 28, true);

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

    // Sunken Bio-Dome Deep Dark Wet Obsidian-Slate Reflector (1024px) + Selective Organic Liquid Cyan Voronoi Caustics (exact concept_holding_cell_cryo_wing!)
    this.hydroReflector = new Reflector(new THREE.PlaneGeometry(30.4, 29.6), {
      clipBias: 0.003,
      textureWidth: 1024,
      textureHeight: 1024,
      color: 0x26444e,
      multisample: 0,
    });
    this.hydroReflector.rotation.x = -Math.PI / 2;
    this.hydroReflector.position.set(54, -1.94, -101.5);
    this.hydroReflector.visible = false;
    this.hydroReflector.userData.skipNormalOutline = true;
    this.group.add(this.hydroReflector);

    // Puddle-modulated fine Swatch #3 organic cyan caustics so wet obsidian deck reflects emerald vats & central plasma beam cleanly!
    const hydroCausticsMat = createWaterCausticsMaterial({
      baseColor: 0x000000,
      causticColor: 0x4ef6ff,
      opacity: 0.48,
      scale: 2.3,
      speed: 0.62,
      additive: true,
      puddleMin: 0.28,
      puddleMax: 0.68,
    });
    const hydroWater = new THREE.Mesh(new THREE.PlaneGeometry(30.4, 29.6), hydroCausticsMat);
    hydroWater.rotation.x = -Math.PI / 2;
    hydroWater.position.set(54, -1.86, -101.5);
    this.group.add(hydroWater);
    this.animatedShaderMats.push(hydroCausticsMat);

    // 6 Giant Illuminated Emerald-Turquoise Cylindrical Bio-Spice Containment Vats flanking the central cyan beam (exact concept symmetry!)
    const vatCoords: [number, number][] = [
      [46, -93],
      [46, -111],
      [56, -92],
      [56, -113],
      [64, -93],
      [64, -111],
    ];
    vatCoords.forEach(([vx, vz], idx) => {
      const vat = createBioSpiceVat(6.8, 1.28, idx + 1, shipMats);
      vat.position.set(vx, -2.0, vz);
      this.group.add(vat);
      physics.addStaticBox(vx, -1.3, vz, 2.5, 1.4, 2.5);
    });

    // Cathedral Hydroponics Overhead Spotlight Arches + Draping Power Cables + Unobstructed Floor-to-Ceiling Cyan Energy Core Beam!
    const hydroEntryPortal = createOctagonalPortalFrame(9.6, 5.4, 0.7, shipMats, 0xff9b42, 0x52f6ff);
    hydroEntryPortal.rotation.y = Math.PI / 2;
    hydroEntryPortal.position.set(38.0, 0, -104.0);
    this.group.add(hydroEntryPortal);
    for (const hx of [46, 54, 63]) {
      const hArch = createCathedralBulkheadArch(30.2, 14.0, 'hydro', shipMats, 8.6);
      hArch.rotation.y = Math.PI / 2;
      hArch.position.set(hx, -2.0, -101.5);
      this.group.add(hArch);
    }
    // Recessed Rear Octagonal Armored Bulkhead Airlock Door + Glowing Magenta Bio-Diagnostic Wall Screens (exact concept_holding_cell_cryo_wing focal wall!)
    const hydroRearPortal = createOctagonalPortalFrame(5.6, 4.6, 0.7, shipMats, 0xff4ec2, 0x4ef6ff);
    hydroRearPortal.rotation.y = Math.PI / 2;
    hydroRearPortal.position.set(69.4, -2.0, -102.5);
    const hydroRearDoor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.4, 5.2), shipMats.gunmetalRib);
    hydroRearDoor.position.set(69.6, 0.2, -102.5);
    const hydroRearSeam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.2, 0.10), new THREE.MeshBasicMaterial({ color: 0x3ef2ff }));
    hydroRearSeam.position.set(69.56, 0.2, -102.5);
    this.group.add(hydroRearPortal, hydroRearDoor, hydroRearSeam);
    // Flanking Vivid Glowing Magenta/Pink Bio-Diagnostic Wall Terminals (crucial Concept 1 color accent!)
    const bioTex = getBioDiagnosticScreenTex();
    const bioScreenMat = new THREE.MeshStandardMaterial({
      map: bioTex,
      emissiveMap: bioTex,
      emissive: 0xff52cc,
      emissiveIntensity: 1.45,
      roughness: 0.20,
      metalness: 0.12,
    });
    for (const mz of [-96.8, -108.2]) {
      const mFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.35, 2.9), shipMats.gunmetalTrim);
      mFrame.position.set(69.4, 0.42, mz);
      addInkOutline(mFrame, 1.02);
      const mGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 1.85), bioScreenMat);
      mGlow.rotation.y = -Math.PI / 2;
      mGlow.position.set(69.16, 0.42, mz);
      const mDesk = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.92, 2.85), shipMats.gunmetalRib);
      mDesk.position.set(69.2, -1.52, mz);
      const mKeyboard = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.10, 2.4), shipMats.gunmetalTrim);
      mKeyboard.position.set(68.96, -1.04, mz);
      mKeyboard.rotation.z = -0.25;
      this.group.add(mFrame, mGlow, mDesk, mKeyboard);
    }

    // Ceiling Armored Emitter Collar where the Hydroponics Cyan Core Beam exits the pipe-packed roof!
    const hydroCeilEmitter = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 0.72, 16), shipMats.gunmetalRib);
    hydroCeilEmitter.position.set(53.5, 12.1, -102.5);
    addInkOutline(hydroCeilEmitter, 1.02);
    const hydroCeilRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.09, 8, 24), new THREE.MeshBasicMaterial({ color: 0x6efaff }));
    hydroCeilRing.rotation.x = Math.PI / 2;
    hydroCeilRing.position.set(53.5, 11.72, -102.5);
    this.group.add(hydroCeilEmitter, hydroCeilRing);

    // Soft Layered Luminous Floor-to-Ceiling Cyan Energy Core Beam (slim white-hot core + rich volumetric cyan plasma aura + swirling emitter mist!)
    const hydroCoreBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.115, 14.4, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 2.5, 2.6) })
    );
    hydroCoreBeam.position.set(53.5, 5.2, -102.5);
    hydroCoreBeam.userData.skipNormalOutline = true;
    const hydroCoreMidHalo = ModelFactory.createVolumetricShaft(0.38, 0.58, 14.4, 0x52f8ff, 0.34);
    hydroCoreMidHalo.position.set(53.5, 5.2, -102.5);
    if (hydroCoreMidHalo.userData.animatedShaderMat) this.animatedShaderMats.push(hydroCoreMidHalo.userData.animatedShaderMat);
    const hydroCoreHalo = ModelFactory.createVolumetricShaft(0.75, 1.95, 14.4, 0x38e8ff, 0.18);
    hydroCoreHalo.position.set(53.5, 5.2, -102.5);
    if (hydroCoreHalo.userData.animatedShaderMat) this.animatedShaderMats.push(hydroCoreHalo.userData.animatedShaderMat);
    const hydroBeamRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.14, 8, 28),
      shipMats.gunmetalTrim
    );
    hydroBeamRing.rotation.x = Math.PI / 2;
    hydroBeamRing.position.set(53.5, -1.86, -102.5);
    const hydroBeamGlow = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 1.32, 24),
      new THREE.MeshBasicMaterial({ color: 0x62faff, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    hydroBeamGlow.rotation.x = -Math.PI / 2;
    hydroBeamGlow.position.set(53.5, -1.84, -102.5);
    hydroBeamGlow.userData.skipNormalOutline = true;
    // Eye-level visible billowing mist banks hugging the central beam emitter & rear emerald vat bases (exact concept_holding_cell_cryo_wing!)
    const hydroMistBeam = createVolumetricMistBank(12.5, 2.5, 0xb8f6ff, 0.34, 4);
    hydroMistBeam.rotation.y = Math.PI / 2;
    hydroMistBeam.position.set(53.5, -1.85, -102.5);
    const hydroMistRear = createVolumetricMistBank(19.0, 2.3, 0x94eee6, 0.28, 4);
    hydroMistRear.rotation.y = Math.PI / 2;
    hydroMistRear.position.set(64.5, -1.85, -102.5);
    this.group.add(hydroCoreBeam, hydroCoreMidHalo, hydroCoreHalo, hydroBeamRing, hydroBeamGlow, hydroMistBeam, hydroMistRear);

    // Tuck comedy Frosted Bio-Cactus cleanly into the SW basin corner alcove so main Bio-Dome vista maintains pure Alien: Isolation atmosphere!
    const cactus = createFrostedBioCactus(shipMats);
    cactus.position.set(42.2, -2.0, -90.5);
    this.group.add(cactus);
    this.bubbles.push({
      id: 'bubble_cactus',
      position: new THREE.Vector3(42.2, 0.5, -90.5),
      text: '🛸 "I PIPED ICING ON THE VENOM-CACTUS! WHY IS IT HISSING?!"',
      active: true,
    });

    addBox(56, -1.55, -114, 4.4, 0.9, 4.0, catwalkMat, true);
    addPagePedestalBase(6, 56.0, -1.1, -114.0, 0x7dff5b);
    this.spawnPagePickup(6, new THREE.Vector3(56, -0.5, -114));

    // OPEN U-SHAPED UPPER PERIMETER MEZZANINE (Y = 4.6m) wrapping North, South & East walls so central cavern & cyan beam are 100% UNOBSTRUCTED!
    addBox(54.5, 4.6, -88.2, 27, 0.42, 4.2, catwalkMat, true);
    addBox(54.5, 4.6, -114.8, 27, 0.42, 4.2, catwalkMat, true);
    addBox(66.5, 4.6, -101.5, 4.4, 0.42, 23, catwalkMat, true);
    addHandrail(41.5, -90.3, 64.5, -90.3, 4.82);
    addHandrail(41.5, -112.7, 64.5, -112.7, 4.82);
    addHandrail(64.35, -90.3, 64.35, -112.7, 4.82);
    // Structural steel wall brackets under U-shaped Hydroponics mezzanine
    for (const bx of [45, 55, 64]) {
      for (const bz of [-88.2, -114.8]) {
        const supp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.36), shipMats.gunmetalTrim);
        supp.position.set(bx, 3.0, bz + (bz < -100 ? -1.4 : 1.4));
        supp.rotation.x = bz < -100 ? -0.52 : 0.52;
        this.group.add(supp);
      }
    }
    addJumpPad(41.5, -1.88, -104, 5.8, 17.6);
    // Tuck East basin jump pad cleanly into the NE corner bay so central aisle to rear airlock door stays 100% pure!
    addJumpPad(66.5, -1.88, -90.5, 5.8, 17.6);
    this.spawnWeaponPickup('steam', new THREE.Vector3(55.0, 5.35, -88.2));
    this.spawnMedkit(new THREE.Vector3(66.5, 5.35, -101.5));

    // 4B-3 Upper Irrigation Control Deck (X: +68..+84, Z: -88..-125, Floor Y = 6.0m) + Handrail + Weapon #10 (Shotgun)
    addBox(76, 5.75, -106.5, 16, 0.5, 37, catwalkMat, true);
    addBox(76, 12.5, -106.5, 16, 0.6, 37, darkMetalMat, true);
    addBox(84, 9.25, -106.5, 0.7, 7.0, 37, cryoMat, true);
    addBox(76, 9.25, -88, 16, 7.0, 0.7, cryoMat, true);
    addBox(76, 9.25, -125, 16, 7.0, 0.7, cryoMat, true);
    addHandrail(68.2, -89.0, 68.2, -117.0, 6.02);
    // Ground both mezzanine boost pads SOLIDLY onto the Y=4.6m East Perimeter Mezzanine Deck (ZERO floating jump pads in midair!)
    addJumpPad(66.5, 4.82, -94, 5.2, 13.8);
    addJumpPad(66.5, 4.82, -110, 5.2, 13.8);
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

    for (const pz of [-136, -150, -164, -176]) {
      const pArch = createCathedralBulkheadArch(31.2, 11.4, 'bridge', shipMats, 11.0);
      pArch.position.set(0, 0, pz);
      this.group.add(pArch);
    }
    const bridgeEntryPortal = createOctagonalPortalFrame(11.6, 6.8, 0.8, shipMats, 0x58f4ff, 0xff58b4);
    bridgeEntryPortal.position.set(0, 3.0, -184.0);
    this.group.add(bridgeEntryPortal);
    addSign(0, 7.8, -183.3, 0, 'GRAND GALLEY BRIDGE', 'OVERLORD GORDON-X9', '#ffae2b');
    addLightAnchor(0, 10.5, -140, 0x52f2ff, 4.6, 32, false);
    addLightAnchor(0, 10.5, -165, 0xff5da2, 4.8, 34, false);

    // =========================================================================
    // ZONE 6: 2-STORY GRAND GALLEY BRIDGE SANCTUM & ESCAPE HANGAR (Z: -184..-248)
    // EXACT ACT 4 CONCEPT ART: Cathedral Chamfered Arches, 2-Story Porthole Balconies,
    // Unobstructed Obsidian Mirror Runway + Hairline Cyan Caustics, Right-Offset Ringed Gas Giant!
    // =========================================================================
    addBox(0, 2.75, -210, 48, 0.5, 52, floorMat, true);
    addBox(0, 15.0, -210, 48, 0.6, 52, darkMetalMat, true);
    addBox(-24, 9.0, -210, 0.8, 12.0, 52, hullMat, true);
    // East wall split cleanly at Z = -224..-232 (Y: 3.0..7.2) for East Escape Shuttle Hangar access!
    addBox(24, 9.0, -204, 0.8, 12.0, 40, hullMat, true);
    addBox(24, 9.0, -234, 0.8, 12.0, 4, hullMat, true);
    addBox(24, 11.1, -228, 0.8, 7.8, 8, hullMat, true);
    addBox(-20, 9.0, -184, 8, 12.0, 0.8, hullMat, true);
    addBox(20, 9.0, -184, 8, 12.0, 0.8, hullMat, true);

    // Full Symmetric 48m Panoramic Bridge Space Viewport framed by Sweeping Chamfered Cathedral Arch Haunches (exact Act 4 concept art!)
    addBox(0, 9.0, -236, 48, 12.0, 0.3, glassMat, true);
    addBox(0, 3.40, -235.5, 48, 0.85, 0.95, shipMats.gunmetalRib, false);
    addBox(0, 14.35, -235.5, 48, 1.15, 0.95, shipMats.gunmetalRib, false);
    for (const side of [-1, 1]) {
      const vpPier = new THREE.Mesh(new THREE.BoxGeometry(3.2, 12.0, 1.25), shipMats.gunmetalRib);
      vpPier.position.set(side * 22.4, 9.0, -235.4);
      addInkOutline(vpPier, 1.015);
      const vpHaunch = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.2, 1.20), shipMats.gunmetalRib);
      vpHaunch.position.set(side * 19.8, 12.2, -235.4);
      vpHaunch.rotation.z = side * 0.78;
      addInkOutline(vpHaunch, 1.015);
      this.group.add(vpPier, vpHaunch);
    }

    // Wide Unobstructed High-Res 1024px Obsidian Mirror Runway (razor-clear reflection of Gordon-X9, Plasma Cleaver, Holo-Toque & Ringed Gas Giant!)
    this.bridgeReflector = new Reflector(new THREE.PlaneGeometry(15.6, 42.0), {
      clipBias: 0.003,
      textureWidth: 1024,
      textureHeight: 1024,
      color: 0x7c92aa,
      multisample: 0,
    });
    this.bridgeReflector.rotation.x = -Math.PI / 2;
    this.bridgeReflector.position.set(0, 3.012, -206);
    this.bridgeReflector.visible = false;
    this.bridgeReflector.userData.skipNormalOutline = true;
    this.group.add(this.bridgeReflector);

    // Fine Swatch #3 Soft Electric-Cyan Voronoi Caustics across the obsidian mirror floor (Boss + Ringed Planet reflections dominate cleanly!)
    const bridgeCausticMat = createWaterCausticsMaterial({
      baseColor: 0x000000,
      causticColor: 0x38d8f0,
      opacity: 0.20,
      scale: 2.3,
      speed: 0.34,
      additive: true,
      puddleMin: 0.30,
      puddleMax: 0.70,
    });
    const bridgeSheen = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 42.0), bridgeCausticMat);
    bridgeSheen.rotation.x = -Math.PI / 2;
    bridgeSheen.position.set(0, 3.024, -206);
    this.group.add(bridgeSheen);
    this.animatedShaderMats.push(bridgeCausticMat);

    // Sleek Dark Beveled Gunmetal Runway Curbs & Recessed Floor Gutters (exact Act 4 concept — ZERO gaudy neon pink/cyan laser rails!)
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 42.4), shipMats.gunmetalTrim);
      curb.position.set(side * 8.05, 3.08, -206);
      addInkOutline(curb, 1.015);
      const innerBevel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 42.4), shipMats.gunmetalRib);
      innerBevel.position.set(side * 7.66, 3.05, -206);
      this.group.add(curb, innerBevel);
    }

    // Sleek Low-Profile Sloped Tactical Cover Consoles tucked cleanly outside the mirror runway (x = ±15.6) so cathedral vista stays 100% sweeping & open!
    for (const [px, pz] of [
      [-15.6, -198],
      [15.6, -198],
      [-15.6, -214],
      [15.6, -214],
    ]) {
      const cover = addBox(px, 3.72, pz, 1.8, 1.44, 3.2, shipMats.gunmetalRib, true);
      addInkOutline(cover, 1.018);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.18, 3.36), shipMats.gunmetalTrim);
      cap.position.set(px, 4.5, pz);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.22, 3.28), hazardMat);
      strip.position.set(px, 3.34, pz);
      this.group.add(cap, strip);
    }
    // Tuck boss medkits cleanly behind the rear entry side-balcony alcoves (z = -188) so ZERO bright-green rings photobomb the cathedral vista!
    this.spawnMedkit(new THREE.Vector3(-21.6, 3.85, -187.5));
    this.spawnMedkit(new THREE.Vector3(21.6, 3.85, -187.5));

    // Wraparound 2-Story Observation Side Balconies (Y = 7.4m) — Rear cross-balcony moved back to Z = -185.8 so 0% of upper cathedral vault is blocked!
    addBox(-19.5, 7.4, -209, 4.5, 0.45, 36, catwalkMat, true);
    addBox(19.5, 7.4, -209, 4.5, 0.45, 36, catwalkMat, true);
    addBox(0, 7.4, -185.8, 34.5, 0.45, 3.4, catwalkMat, true);
    addHandrail(-17.3, -188, -17.3, -226, 7.62);
    addHandrail(17.3, -188, 17.3, -226, 7.62);
    addHandrail(-17.3, -187.5, 17.3, -187.5, 7.62);
    const balcL = createBridgeSideBalconyBay(40, -1, shipMats);
    balcL.position.set(-23.4, 0, -209);
    const balcR = createBridgeSideBalconyBay(40, 1, shipMats);
    balcR.position.set(23.4, 0, -209);
    this.group.add(balcL, balcR);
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

    // Executive Chef Boss Dais (0, 3.45, -230): 5-Step Metallic Staircase + Golden Step Strips + Weathered Hazard Flanks + Twin Floor Spotlights!
    addBox(0, 3.45, -230, 12.8, 0.9, 7, shipMats.gunmetalRib, true);
    addBox(-4.85, 3.46, -226.45, 3.1, 0.88, 0.18, hazardMat, false);
    addBox(4.85, 3.46, -226.45, 3.1, 0.88, 0.18, hazardMat, false);
    const stepAmberMat = new THREE.MeshBasicMaterial({ color: 0xffb84d });
    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.17, 0.34), shipMats.gunmetalTrim);
      step.position.set(0, 3.08 + s * 0.18, -225.45 - s * 0.28);
      const riserGlow = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.025, 0.03), stepAmberMat);
      riserGlow.position.set(0, 3.15 + s * 0.18, -225.27 - s * 0.28);
      this.group.add(step, riserGlow);
    }
    // Twin angled floor spotlight housings flanking Gordon-X9 on the dais (exact Act 4 concept!)
    for (const sx of [-3.6, 3.6]) {
      const spotBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.65), shipMats.gunmetalTrim);
      spotBox.position.set(sx, 4.12, -227.3);
      spotBox.rotation.x = -0.42;
      const spotLens = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.28), new THREE.MeshBasicMaterial({ color: 0xe6f8ff }));
      spotLens.position.set(sx, 4.22, -227.58);
      spotLens.rotation.x = -0.42;
      spotLens.rotation.y = Math.PI;
      this.group.add(spotBox, spotLens);
    }
    const bossOculus = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.16, 24), new THREE.MeshBasicMaterial({ color: 0xe6f8ff }));
    bossOculus.position.set(0, 14.68, -230.6);
    const bossOculusRing = new THREE.Mesh(new THREE.TorusGeometry(2.26, 0.20, 8, 24), shipMats.gunmetalTrim);
    bossOculusRing.rotation.x = Math.PI / 2;
    bossOculusRing.position.set(0, 14.58, -230.6);
    this.group.add(bossOculus, bossOculusRing);
    // Theatrical Backlit Volumetric Oculus Halo positioned cleanly behind Gordon-X9 (z = -230.8) so his dark armor, holo-toque & plasma cleaver POP with 100% contrast (ZERO front fog washout!)
    const bossCoreMat = createVolumetricBeamMaterial(0xe6f8ff, 0.16, { topFade: 0.90, bottomFade: 0.26, edgePower: 1.9 });
    const bossCoreShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 3.6, 11.6, 24, 1, true), bossCoreMat);
    bossCoreShaft.position.set(0, 8.9, -230.8);
    bossCoreShaft.userData.skipNormalOutline = true;
    const bossOuterMat = createVolumetricBeamMaterial(0x88e4ff, 0.08, { topFade: 0.88, bottomFade: 0.28, edgePower: 2.1 });
    const bossOuterShaft = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 6.2, 11.6, 24, 1, true), bossOuterMat);
    bossOuterShaft.position.set(0, 8.9, -230.8);
    bossOuterShaft.userData.skipNormalOutline = true;
    this.group.add(bossCoreShaft, bossOuterShaft);
    this.animatedShaderMats.push(bossCoreMat, bossOuterMat);

    // Eye-level Billowing Dry-Ice Stage Mist Banks flanking Gordon-X9's stepped hazard dais & softening the viewport floor sill!
    const daisMistCenter = createVolumetricMistBank(19.0, 2.7, 0xdcf0ff, 0.34, 4);
    daisMistCenter.position.set(0, 3.15, -230.8);
    const daisMistL = createVolumetricMistBank(12.0, 2.4, 0xc6e4fa, 0.28, 3);
    daisMistL.position.set(-9.5, 3.15, -232.2);
    const daisMistR = createVolumetricMistBank(12.0, 2.4, 0xc6e4fa, 0.28, 3);
    daisMistR.position.set(9.5, 3.15, -232.2);
    this.group.add(daisMistCenter, daisMistL, daisMistR);

    // 6 Cathedral-Scale Curved Octagonal Grand Bridge Arch Ribs (85% dark moody steel + sleek recessed cyan/magenta slits!)
    for (const bz of [-188, -196, -204, -212, -220, -228]) {
      const bArch = createCathedralBulkheadArch(46.8, 12.0, 'bridge', shipMats, 8.2);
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

    // East Side Escape Shuttle Hangar Alcove (X: +24..+36, Z: -222..-234, Y = 3.0m) — completely OUTSIDE the panoramic space viewport!
    addBox(30, 2.75, -228, 12, 0.5, 12, floorMat, true);
    addBox(30, 10.0, -228, 12, 0.5, 12, darkMetalMat, true);
    addBox(36, 6.5, -228, 0.6, 7.0, 12, hullMat, true);
    addBox(30, 6.5, -222, 12, 7.0, 0.6, hullMat, true);
    addBox(30, 6.5, -234, 12, 7.0, 0.6, hullMat, true);
    addSign(23.5, 7.8, -228, -Math.PI / 2, 'ESCAPE SHUTTLE', 'EAST HANGAR • EARTH RETURN', '#2ee59d');

    const shuttleGroup = new THREE.Group();
    const shuttleHull = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.35, 2.2, 8, 16),
      createStylizedMaterial({
        color: 0xdbe6f2,
        emissive: 0x165e68,
        emissiveIntensity: 0.22,
        rimColor: 0xffae2b,
        metalness: 0.55,
      })
    );
    addInkOutline(shuttleHull, 1.03);
    const shuttleFinL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.3, 0.22), copperMat);
    shuttleFinL.position.set(-1.3, -0.6, 0);
    shuttleFinL.rotation.z = 0.25;
    const shuttleFinR = shuttleFinL.clone();
    shuttleFinR.position.x = 1.3;
    shuttleFinR.rotation.z = -0.25;
    const shuttleGlow = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.12, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    shuttleGlow.rotation.x = Math.PI / 2;
    shuttleGlow.position.y = -1.5;
    shuttleGroup.add(shuttleHull, shuttleFinL, shuttleFinR, shuttleGlow);
    shuttleGroup.position.set(31, 5.3, -228);
    this.group.add(shuttleGroup);
    physics.addStaticBox(31, 5.3, -228, 3.0, 4.6, 3.0);

    this.escapeBeaconMesh = addBox(27, 4.1, -228, 1.2, 2.2, 1.5, cyanHoloMat, false);
    this.interactables.push({
      id: 'escape_shuttle',
      label: 'BOARD ESCAPE SHUTTLE & FINISH STRIKE [E]',
      position: new THREE.Vector3(24.5, 4.1, -228),
      radius: 4.8,
      active: false,
      onInteract: () => this.callbacks.onEscapeShip(),
    });

    // Balanced dramatic rim lighting on Gordon-X9 (keeps dark cel-inked armor rich & his cyan holo-toque + plasma cleaver blazing — ZERO pale grey blowout!)
    addLightAnchor(0, 12.6, -196, 0x3ad6ec, 3.6, 36, false, false);
    addLightAnchor(0, 12.6, -214, 0xd84ca8, 3.2, 36, false, false);
    addLightAnchor(0, 13.4, -229, 0xdff6ff, 3.2, 32, false, false);
    addLightAnchor(32.5, 7.2, -228, 0x2ee59d, 2.0, 6.4, false, false);

    // Smart 30Hz/stationary-cached planar reflectors (50%-75% fewer mirror draw calls, >40 dB visual parity!)
    if (this.atriumReflector) wrapSmartReflector(this.atriumReflector, 4, 2);
    if (this.hydroReflector) wrapSmartReflector(this.hydroReflector, 4, 2);
    if (this.bridgeReflector) wrapSmartReflector(this.bridgeReflector, 4, 2);

    // Lossless Spatial Zone Static Batching + Material Deduplication
    const excludeRoots: (THREE.Object3D | null | undefined)[] = [
      ...this.cellBarrierMeshes,
      this.cellLaserLock?.group,
      this.cellLockHitProxy,
      this.ventGrate?.group,
      this.cellWorkbench?.group,
      this.knifePartMeshes.handle,
      this.knifePartMeshes.blade,
      this.knifePartMeshes.capacitor,
      this.cellCutsceneBossRig?.group,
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

    // Giant Banded Golden-Cream & Ochre Ringed Gas Giant positioned CLEANLY in the RIGHT THIRD of the panoramic Bridge viewport!
    // (Exact Act 4 Grand Galley Bridge concept art: Gordon-X9 silhouetted against dark starry Milky Way on left-center, colossal Saturn planet sweeping right!)
    this.planetMesh = new THREE.Group();
    const planetRadius = 24.5;
    const planetCenter = new THREE.Vector3(42, 16.5, -315);
    const sunDir = new THREE.Vector3(-0.88, 0.34, -0.20).normalize();

    const planetMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: getGasGiantTex() },
        uSunDir: { value: sunDir },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uSunDir;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 albedo = texture2D(uMap, vUv).rgb;
          float ndl = dot(N, uSunDir);
          // Sharp dramatic curved solar terminator: luminous golden-cream upper-left lit limb -> deep void-indigo night shadow!
          float lit = smoothstep(-0.08, 0.30, ndl);
          vec3 warmScatter = vec3(1.10, 0.72, 0.38) * smoothstep(-0.14, 0.06, ndl) * (1.0 - smoothstep(0.06, 0.36, ndl)) * 0.32;
          vec3 nightTint = albedo * vec3(0.035, 0.05, 0.11);
          float rim = pow(max(1.0 - max(dot(N, V), 0.0), 1e-4), 3.4) * smoothstep(-0.10, 0.30, ndl);
          vec3 col = mix(nightTint, albedo * 1.24, lit) + warmScatter + vec3(1.0, 0.88, 0.62) * rim * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(planetRadius, 48, 36), planetMat);
    sphere.userData.skipNormalOutline = true;

    const ringGeo = new THREE.RingGeometry(31, 56, 96, 1);
    const ringPos = ringGeo.attributes.position;
    const ringUv = ringGeo.attributes.uv;
    for (let i = 0; i < ringPos.count; i++) {
      const vx = ringPos.getX(i);
      const vy = ringPos.getY(i);
      const r = Math.hypot(vx, vy);
      ringUv.setXY(i, (r - 31) / (56 - 31), 0.5);
    }
    const ringMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: getPlanetRingTex() },
        uPlanetCenter: { value: planetCenter },
        uPlanetRadius: { value: planetRadius },
        uSunDir: { value: sunDir },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uPlanetCenter;
        uniform float uPlanetRadius;
        uniform vec3 uSunDir;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vec4 tex = texture2D(uMap, vUv);
          // Cast crisp cylindrical shadow from the Gas Giant onto the rear rings!
          vec3 rel = vWorldPos - uPlanetCenter;
          float proj = dot(rel, uSunDir);
          float shadow = 1.0;
          if (proj < 0.0) {
            float perp = length(rel - uSunDir * proj);
            shadow = smoothstep(uPlanetRadius * 0.94, uPlanetRadius * 1.04, perp);
          }
          vec3 col = tex.rgb * mix(0.10, 0.96, shadow);
          gl_FragColor = vec4(col, tex.a * 0.72);
        }
      `,
    });
    const rings = new THREE.Mesh(ringGeo, ringMat);
    // Sweep gracefully UP-RIGHT to DOWN-LEFT behind Gordon-X9 (exact Act 4 Bridge concept art!)
    rings.rotation.set(1.30, 0.34, -0.34);
    rings.userData.skipNormalOutline = true;
    this.planetMesh.add(sphere, rings);
    this.planetMesh.position.copy(planetCenter);
    this.group.add(this.planetMesh);
  }

  public spawnWeaponPickup(weaponId: WeaponId, pos: THREE.Vector3): void {
    if (this.pickups.some((p) => p.kind === 'weapon' && p.weaponId === weaponId)) return;
    const spec = WEAPON_SPECS[weaponId];
    const c = spec?.color ?? 0x2cf4e6;

    // Grounded Diegetic 3D Bakery Weapon Props (ZERO giant neon arcade diamonds or white floating bars!)
    const g = createDiegeticWeaponPickup(weaponId, c);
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
      new THREE.BoxGeometry(0.48, 0.64, 0.025),
      createStylizedMaterial({
        color: 0xfff0c8,
        emissive: accent,
        emissiveIntensity: 0.46,
        rimColor: 0xffe49c,
        rimStrength: 0.55,
      })
    );
    sheet.rotation.z = -0.08;
    addInkOutline(sheet, 1.04);
    // Warm golden sparkle motes orbiting the parchment (NO clunky solid torus hoop!)
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffe07a });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), sparkMat);
      sp.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.36, Math.sin(a * 2) * 0.14);
      sp.userData.skipNormalOutline = true;
      g.add(sp);
    }
    g.add(sheet);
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

  public getCellMeleeTargets(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    if (!this.cellBroken && this.cellLockHitProxy) {
      out.push(this.cellLockHitProxy);
    }
    if (!this.ventCut && this.ventGrate) {
      out.push(...this.ventGrate.hitMeshes);
    }
    return out;
  }

  public getNextCellPartObjective(): { pos: THREE.Vector3; label: string } | null {
    if (!this.knifePartsCollected.has('blade')) {
      return { pos: new THREE.Vector3(0.35, 0.5, 8.85), label: 'BROKEN BLADE' };
    }
    if (!this.knifePartsCollected.has('handle')) {
      return { pos: new THREE.Vector3(-3.35, 0.9, 14.48), label: 'KNIFE HANDLE' };
    }
    if (!this.knifePartsCollected.has('capacitor')) {
      return { pos: new THREE.Vector3(4.1, 1.15, 13.2), label: 'PLASMA CORE' };
    }
    return null;
  }

  public collectKnifePart(part: KnifePartId): void {
    if (this.knifePartsCollected.has(part)) return;
    this.knifePartsCollected.add(part);
    const mesh = this.knifePartMeshes[part];
    if (mesh) mesh.visible = false;
    const inter = this.interactables.find((i) => i.id === `knife_part_${part}`);
    if (inter) inter.active = false;

    const count = this.knifePartsCollected.size;
    const benchInter = this.interactables.find((i) => i.id === 'cell_assemble_knife');
    if (benchInter) {
      benchInter.label =
        count >= 3
          ? 'REFORGE PLASMA CHEF KNIFE AT BENCH'
          : `CELL WORKBENCH — SCAVENGE KNIFE PARTS (${count}/3)`;
    }
    if (count >= 3) {
      this.cellWorkbench?.setReady(true);
    }
    const partNames: Record<KnifePartId, string> = {
      handle: 'Walnut Handle & Brass Tang',
      blade: 'Snapped Forged Steel Blade',
      capacitor: 'Alien Plasma Capacitor Core',
    };
    this.callbacks.onToast(`KNIFE PART (${count}/3): ${partNames[part].toUpperCase()}`);
    if (count < 3) {
      this.callbacks.onSubtitle(
        'CHEF',
        `Got the ${partNames[part]} (${count}/3)! Search Cell #4 for the remaining pieces.`,
        4.0
      );
    } else {
      this.callbacks.onSubtitle(
        'CHEF',
        "All 3 pieces! Now get to the Cell Workbench on the back wall to reforge my Plasma Chef's Knife!",
        4.8
      );
    }
    this.callbacks.onKnifePartCollected?.(part, count);
  }

  public assembleChefKnife(silent = false): boolean {
    if (this.knifeAssembled) return true;
    if (this.knifePartsCollected.size < 3 && !silent) {
      const missing: string[] = [];
      if (!this.knifePartsCollected.has('blade')) missing.push('Snapped Blade (front floor)');
      if (!this.knifePartsCollected.has('handle')) missing.push('Walnut Handle (SW bunk)');
      if (!this.knifePartsCollected.has('capacitor')) missing.push('Plasma Core (East wall box)');
      this.callbacks.onToast(`NEED ALL 3 PARTS (${this.knifePartsCollected.size}/3)`);
      this.callbacks.onSubtitle('CHEF', `Still missing: ${missing.join(', ')}!`, 4.4);
      return false;
    }
    this.knifeAssembled = true;
    for (const part of ['handle', 'blade', 'capacitor'] as KnifePartId[]) {
      this.knifePartsCollected.add(part);
      const m = this.knifePartMeshes[part];
      if (m) m.visible = false;
      const pInter = this.interactables.find((i) => i.id === `knife_part_${part}`);
      if (pInter) pInter.active = false;
    }
    const benchInter = this.interactables.find((i) => i.id === 'cell_assemble_knife');
    if (benchInter) benchInter.active = false;
    this.cellWorkbench?.setReady(false);

    // Upgrade both exit interact prompts now that the player wields the Plasma Chef's Knife!
    const lockInter = this.interactables.find((i) => i.id === 'cell_override');
    if (lockInter && !this.cellBroken) lockInter.label = 'STAB POWER CELL WITH CHEF KNIFE [LMB / E]';
    const ventInter = this.interactables.find((i) => i.id === 'cell_vent_grate');
    if (ventInter && !this.ventCut) ventInter.label = 'SLICE OPEN BOLTED WEST VENT GRATE [LMB / E]';

    if (!silent) {
      this.callbacks.onCraftChefKnife?.();
    }
    return true;
  }

  public hitCellPowerCell(hits = 1): boolean {
    if (this.cellBroken || !this.knifeAssembled) return false;
    this.lockHits = Math.min(2, this.lockHits + hits);
    const isFinal = this.lockHits >= 2;
    this.callbacks.onCellHitEffect?.('lock', isFinal, new THREE.Vector3(3.25, 1.45, 6.5));
    if (!isFinal) {
      // Pop open the glass safety cover on Hit 1!
      if (this.cellLaserLock) this.cellLaserLock.coverPivot.rotation.x = -0.85;
      this.callbacks.onToast('POWER CELL CRACKED! STAB AGAIN TO SHORT-CIRCUIT!');
      return true;
    }
    this.openHoldingCell(false);
    return true;
  }

  public hitCellVentGrate(hits = 1): boolean {
    if (this.ventCut || !this.knifeAssembled) return false;
    this.ventHits = Math.min(2, this.ventHits + hits);
    const isFinal = this.ventHits >= 2;
    this.callbacks.onCellHitEffect?.('vent', isFinal, new THREE.Vector3(-4.85, 1.1, 11.0));
    if (!isFinal) {
      // Shear off top 2 glowing red titanium weld-bolts on Hit 1!
      if (this.ventGrate) {
        if (this.ventGrate.bolts[0]) this.ventGrate.bolts[0].visible = false;
        if (this.ventGrate.bolts[1]) this.ventGrate.bolts[1].visible = false;
        this.ventGrate.group.rotation.z = 0.06;
      }
      this.callbacks.onToast('TOP WELDS SLICED! SLASH AGAIN TO BREACH VENT!');
      return true;
    }
    this.openVentGrate(false);
    return true;
  }

  public openVentGrate(silent = false): void {
    if (this.ventCut) return;
    this.ventCut = true;
    this.physicsRef?.removeTaggedCollider('vent_grate');
    if (this.ventGrate) {
      for (const b of this.ventGrate.bolts) b.visible = false;
      // Topple the heavy sheared steel vent grate dramatically onto the flank alley floor!
      this.ventGrate.group.position.set(-6.45, 0.12, 11.0);
      this.ventGrate.group.rotation.set(0, 0.14, Math.PI / 2);
    }
    const inter = this.interactables.find((i) => i.id === 'cell_vent_grate');
    if (inter) inter.active = false;
    if (!silent) {
      this.callbacks.onCellBreakout('vent');
    }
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
      this.callbacks.onCellBreakout('lock');
    }
  }

  public getPrecompileObjects(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    if (this.cellCutsceneBossRig) out.push(this.cellCutsceneBossRig.group);
    return out;
  }

  public getCellCutsceneBossPosition(): THREE.Vector3 | null {
    return this.cellCutsceneBossRig ? this.cellCutsceneBossRig.group.position : null;
  }

  public setCellCutsceneProgress(t: number): void {
    const rig = this.cellCutsceneBossRig;
    if (!rig) return;
    rig.group.visible = true;
    const g = rig.group;
    // Exact EnemyModels createSculptedBossGordonX9Rig() limbs order:
    // [0] = Left Leg (-X), [1] = Left Arm (-X, Plasma Butcher's Cleaver), [2] = Right Leg (+X), [3] = Right Arm (+X, Plasma Whisk)
    const legL = rig.limbs[0];
    const armL = rig.limbs[1];
    const legR = rig.limbs[2];
    const armR = rig.limbs[3];
    const torso = rig.torsoPivot;
    const head = rig.headPivot;
    const jaw = rig.jaw;
    const spinner = rig.subLimbs?.weaponSpinner;
    const halo = rig.subLimbs?.toqueHalo;
    if (spinner) spinner.rotation.z = t * 5.2;
    if (halo) halo.rotation.z = t * 1.4;

    // Phase A (0..2.4s): Gordon-X9 strides from z=-2.4 right up to Holding Cell #4 cyan force-field (z=2.55) facing player (+Z)!
    if (t < 2.4) {
      const u = Math.min(1, t / 2.2);
      const ease = 1 - Math.pow(1 - u, 3);
      g.position.set(-1.05, 0.0, THREE.MathUtils.lerp(-2.6, 2.55, ease));
      g.rotation.y = 0.08;
      const walk = u < 0.96 ? Math.sin(t * 7.5) * 0.42 : 0;
      if (legL) legL.rotation.x = walk;
      if (legR) legR.rotation.x = -walk;
      if (armL) armL.rotation.x = -0.35 - Math.sin(t * 3.5) * 0.16;
      if (armR) armR.rotation.x = -0.25 + walk * 0.35;
      if (torso) torso.rotation.z = Math.sin(t * 7.5) * 0.04 * (1 - u * 0.6);
      if (head) head.rotation.set(0.05, Math.sin(t * 2.0) * 0.08, 0);
      if (jaw) jaw.rotation.x = Math.max(0, Math.sin(t * 9.0) * 0.12);
      if (this.knifePartMeshes.blade) this.knifePartMeshes.blade.visible = false;
    } else if (t < 6.4) {
      // Phase B (2.4..6.4s): Gordon looms at the cyan barrier, mocks the Chef, & tosses the snapped steel blade onto the cell floor at t=4.2s!
      g.position.set(-1.05, 0.0, 2.55);
      g.rotation.y = 0.08 + Math.sin(t * 1.4) * 0.07;
      if (legL) legL.rotation.x = 0;
      if (legR) legR.rotation.x = 0;
      if (torso) torso.rotation.z = Math.sin(t * 2.2) * 0.04;
      if (head) head.rotation.set(0.08 + Math.sin(t * 4.5) * 0.05, Math.sin(t * 1.8) * 0.12, 0);
      if (jaw) jaw.rotation.x = 0.08 + Math.abs(Math.sin(t * 11.0)) * 0.22;
      if (t < 4.2) {
        // Raises Plasma Cleaver menacingly while pointing right whisk cannon at the glass
        if (armL) armL.rotation.x = -0.95 - Math.sin(t * 4.5) * 0.22;
        if (armR) armR.rotation.x = -0.55 + Math.sin(t * 3.2) * 0.16;
        if (this.knifePartMeshes.blade) this.knifePartMeshes.blade.visible = false;
      } else {
        // High-contrast parabolic toss of the snapped forged steel blade right across the camera sightline onto the cell floor!
        const tossU = Math.min(1, (t - 4.2) / 0.72);
        if (armR) armR.rotation.x = THREE.MathUtils.lerp(-1.35, 0.35, tossU);
        if (armL) armL.rotation.x = -0.65 - Math.sin(t * 5.0) * 0.14;
        if (this.knifePartMeshes.blade && !this.knifePartsCollected.has('blade')) {
          this.knifePartMeshes.blade.visible = true;
          const bx = THREE.MathUtils.lerp(-0.42, 0.35, tossU);
          const bz = THREE.MathUtils.lerp(5.4, 8.85, tossU);
          const by = 0.24 + Math.sin(tossU * Math.PI) * 2.38;
          this.knifePartMeshes.blade.position.set(bx, by, bz);
          this.knifePartMeshes.blade.rotation.set(
            Math.sin(tossU * Math.PI) * 0.95,
            -0.65 + (1 - tossU) * Math.PI * 3.0,
            Math.sin(tossU * Math.PI) * 0.45
          );
        }
      }
    } else if (t < 7.8) {
      // Phase C (6.4..7.8s): Booming villain laugh + cleaver flourish!
      g.position.set(-1.05, 0.0, 2.55);
      g.rotation.y = 0.08 + Math.sin(t * 8.5) * 0.04;
      if (armL) armL.rotation.x = -1.25 + Math.sin(t * 11.0) * 0.18;
      if (armR) armR.rotation.x = -0.82 + Math.cos(t * 11.0) * 0.18;
      if (torso) torso.rotation.x = -0.10 + Math.sin(t * 12.0) * 0.06;
      if (head) head.rotation.set(-0.18 + Math.sin(t * 12.0) * 0.08, 0, 0);
      if (jaw) jaw.rotation.x = 0.24 + Math.abs(Math.sin(t * 14.0)) * 0.18;
      if (this.knifePartMeshes.blade && !this.knifePartsCollected.has('blade')) {
        this.knifePartMeshes.blade.visible = true;
        this.knifePartMeshes.blade.position.set(0.35, 0.14, 8.85);
        this.knifePartMeshes.blade.rotation.set(0, -0.65, 0);
      }
    } else {
      // Phase D (7.8..10.8s): Turns 180° north and strides down the Cellblock Arena!
      const u = Math.min(1, (t - 7.8) / 3.0);
      const turn = Math.min(1, (t - 7.8) / 0.55);
      g.rotation.y = THREE.MathUtils.lerp(0.08, Math.PI, turn);
      g.position.set(-1.05, 0.0, THREE.MathUtils.lerp(2.55, -11.8, u));
      const walk = Math.sin(t * 7.8) * 0.48;
      if (legL) legL.rotation.x = walk;
      if (legR) legR.rotation.x = -walk;
      if (armL) armL.rotation.x = -0.35 - walk * 0.35;
      if (armR) armR.rotation.x = -0.25 + walk * 0.4;
      if (torso) {
        torso.rotation.x = 0;
        torso.rotation.z = Math.sin(t * 7.8) * 0.04;
      }
      if (head) head.rotation.set(0, 0, 0);
      if (jaw) jaw.rotation.x = 0;
    }
  }

  public finishCellCutscene(): void {
    if (this.cellCutsceneBossRig) {
      this.cellCutsceneBossRig.group.visible = false;
    }
    if (this.knifePartMeshes.blade && !this.knifePartsCollected.has('blade')) {
      this.knifePartMeshes.blade.visible = true;
      this.knifePartMeshes.blade.position.set(0.35, 0.14, 8.85);
      this.knifePartMeshes.blade.rotation.set(0, -0.65, 0);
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
    this.assembleChefKnife(true);
    this.openHoldingCell(true);
    this.openVentGrate(true);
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
      this.chaoticMixerProp.group.rotation.y = Math.PI * 0.42 + Math.sin(now * 16) * 0.06;
    }
    if (this.planetMesh && this.planetMesh.children[0]) {
      // Gently spin ONLY the banded Gas Giant sphere while keeping the inclined Saturn rings rock-steady!
      this.planetMesh.children[0].rotation.y += dt * 0.03;
    }

    // 6. Pickups animation & reliable waist-centered proximity check (< 2.15m)
    this.pickupEyeScratch.set(playerPos.x, playerPos.y + 0.9, playerPos.z);
    for (const p of this.pickups) {
      if (p.collected) continue;
      if (p.kind === 'weapon' && p.weaponId === 'knife') {
        // Keep Chef's Knife resting diegetically on the Stainless Evidence Cart tray!
        p.mesh.position.y = p.position.y + Math.sin(now * 2.2) * 0.015;
      } else {
        p.mesh.rotation.y += dt * 1.4;
        p.mesh.position.y = p.position.y + Math.sin(now * 2.6 + p.position.x) * 0.08;
      }

      const pickupRadius = p.kind === 'page' && p.pageId === 7 ? 3.8 : 2.15;
      if (this.pickupEyeScratch.distanceTo(p.position) < pickupRadius) {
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
