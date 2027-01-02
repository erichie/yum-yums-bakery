import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { LAYER_SKIP_NORMAL } from '../engine/SceneOptimizer';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { Interactable } from './BakeryPrologue';
import type { EnemyType } from './EnemySystem';

export type RelicKind = 'thermal' | 'bio' | 'bridge';

export interface StrikeHudStatus {
  active: boolean;
  title: string;
  sub: string;
  progress: number; // 0..1 (or -1 to hide bar)
  accent: string;
}

export interface RelicCarryHudStatus {
  carrying: boolean;
  label: string;
  hint: string;
  accent: string;
}

export interface StrikeCallbacks {
  onSpawnEnemy: (type: EnemyType, pos: THREE.Vector3) => void;
  onAreaDamage: (center: THREE.Vector3, radius: number, damage: number) => void;
  queryEnemyHit?: (pos: THREE.Vector3, radius: number) => boolean;
  onToast: (msg: string, duration?: number) => void;
  onSubtitle: (speaker: string, text: string, duration?: number) => void;
  onComicPopup: (text: string, worldPos: THREE.Vector3, color?: string) => void;
  onDamageNumber: (amount: number, crit: boolean, worldPos: THREE.Vector3) => void;
  onHitConfirm: (crit: boolean, kill: boolean) => void;
  onRelicPickup: (kind: RelicKind) => void;
  onRelicDunk: (kind: RelicKind, worldPos: THREE.Vector3) => void;
  onRelicThrow: (kind: RelicKind) => void;
  onRelicExplode: (worldPos: THREE.Vector3, shatteredBoss: boolean) => void;
  onPylonShatter: (worldPos: THREE.Vector3, isFinal: boolean) => void;
  onWestCouplingComplete: () => void;
  onEastCouplingComplete: () => void;
  onGateOpened: (gate: 'detention' | 'cargo') => void;
  onBossShieldShattered: (worldPos: THREE.Vector3) => void;
  onScreenFlash: (color: string, opacity: number) => void;
  onObjectiveDirty: () => void;
}

interface OrbCradle {
  id: string;
  kind: RelicKind;
  zone: 'cargo' | 'west' | 'east' | 'bridge';
  position: THREE.Vector3;
  group: THREE.Group;
  orbMesh: THREE.Group;
  available: boolean;
  respawnTimer: number;
  enabled: boolean;
  interactable: Interactable;
}

interface DunkSocket {
  id: string;
  acceptKind: RelicKind;
  zone: 'cargo' | 'west' | 'east';
  position: THREE.Vector3;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  dunked: boolean;
  interactable: Interactable;
}

interface DestructibleTarget {
  id: string;
  role: 'detention_pylon' | 'boss_drone';
  position: THREE.Vector3;
  basePos: THREE.Vector3;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlashTimer: number;
  baseHex: number;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  hitProxy: THREE.Mesh;
  beamMesh: THREE.Mesh;
  beamTarget: THREE.Vector3;
}

interface ThrownOrb {
  kind: RelicKind;
  sourceCradleId: string;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Group;
  life: number;
}

interface BurstEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

const RELIC_PALETTE: Record<RelicKind, { hex: number; css: string; name: string }> = {
  thermal: { hex: 0xff8c28, css: '#ffae2b', name: 'THERMAL DOUGH-CORE CHARGE' },
  bio: { hex: 0x3effa0, css: '#3effa0', name: 'BIO-SPICE PLASMA CORE' },
  bridge: { hex: 0x48f6ff, css: '#48f6ff', name: 'AEGIS BATTER RELIC ORB' },
};

/**
 * DESTINY-STYLE STRIKE PROGRESSION & RELIC ORB ENGINE (M.V. EPICUREAN)
 * - Zone 1 -> 2: 2 Destructible Catwalk Security Tether Pylons sealing the Detention Airlock Gate
 * - Zone 2 -> 3: 2 Thermal Dough-Core Relic Orbs (carry, combat throw, slam-dunk into sockets) + Cargo wave
 * - Zone 4A West: Cross-room Mess Hall -> Sub-Zero Freezer Thermal Batter Core Carry & Dunk (or 8s Hold-the-Zone Overclock)
 * - Zone 4B East: Hydroponics Sync Capture Plate 2-Wave Hold-the-Line Defense + Sunken Basin Bio-Orb Instant Surge
 * - Zone 5: Orbital Promenade Honor Guard Ambush Wave
 * - Zone 6 Bridge: Overlord Gordon-X9 Phase 2 Tether Immunity Dome + 2 Orbiting Shield Drones + Bridge Relic Orb Shield-Break
 */
export class StrikeMechanics {
  public group = new THREE.Group();
  public interactables: Interactable[] = [];

  // Progression State
  public detentionGateOpen = false;
  public detentionPylonsDestroyed = 0;
  public cargoGateOpen = false;
  public cargoOrbsDunked = 0;
  public westOverclockActive = false;
  public westOverclockProgress = 0;
  public westComplete = false;
  public eastSyncActive = false;
  public eastSyncProgress = 0;
  public eastComplete = false;
  public promenadeAmbushTriggered = false;
  public bossShieldActive = false;
  public bossShieldBrokenCount = 0;
  public bossVulnerableTimer = 0;

  // Carried First-Person Relic Orb State
  public carriedRelic: { kind: RelicKind; sourceCradleId: string } | null = null;
  private heldOrbRoot: THREE.Group | null = null;
  private heldOrbOuter: THREE.Mesh | null = null;
  private heldOrbInner: THREE.Mesh | null = null;
  private heldOrbRingA: THREE.Mesh | null = null;
  private heldOrbRingB: THREE.Mesh | null = null;
  private cameraRef: THREE.Camera | null = null;

  private cradles: OrbCradle[] = [];
  private sockets: DunkSocket[] = [];
  private targets: DestructibleTarget[] = [];
  private thrownOrbs: ThrownOrb[] = [];
  private bursts: BurstEffect[] = [];

  private detentionGateMesh: THREE.Group | null = null;
  private cargoGateMesh: THREE.Group | null = null;
  private westCaptureRing: THREE.Mesh | null = null;
  private westCaptureFill: THREE.Mesh | null = null;
  private eastCaptureRing: THREE.Mesh | null = null;
  private eastCaptureFill: THREE.Mesh | null = null;
  private bossDomeMesh: THREE.Mesh | null = null;
  private bossShieldTimer = 0;
  private westWaveSpawned = false;
  private eastWave1Spawned = false;
  private eastWave2Spawned = false;

  private physicsRef: PhysicsWorld | null = null;
  private callbacks: StrikeCallbacks;
  private animTime = 0;
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();

  constructor(callbacks: StrikeCallbacks) {
    this.callbacks = callbacks;
  }

  public dispose(): void {
    if (this.heldOrbRoot && this.heldOrbRoot.parent) {
      this.heldOrbRoot.parent.remove(this.heldOrbRoot);
    }
    this.disposeTree(this.heldOrbRoot);
    this.heldOrbRoot = null;
    this.heldOrbOuter = null;
    this.heldOrbInner = null;
    this.heldOrbRingA = null;
    this.heldOrbRingB = null;
    this.cameraRef = null;

    this.disposeTree(this.group);
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
    this.group.clear();

    this.interactables = [];
    this.cradles = [];
    this.sockets = [];
    this.targets = [];
    this.thrownOrbs = [];
    this.bursts = [];
    this.detentionGateMesh = null;
    this.cargoGateMesh = null;
    this.westCaptureRing = null;
    this.westCaptureFill = null;
    this.eastCaptureRing = null;
    this.eastCaptureFill = null;
    this.bossDomeMesh = null;
    this.carriedRelic = null;
    this.physicsRef = null;
  }

  private disposeTree(root: THREE.Object3D | null): void {
    if (!root) return;
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry && !geos.has(m.geometry)) {
        geos.add(m.geometry);
        m.geometry.dispose();
      }
      if (m.material) {
        const list = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of list) {
          if (mat && !mat.userData?.sharedCached && !mats.has(mat)) {
            mats.add(mat);
            mat.dispose();
          }
        }
      }
    });
  }

  public build(scene: THREE.Scene, camera: THREE.Camera, physics: PhysicsWorld): void {
    this.dispose();
    this.cameraRef = camera;
    this.physicsRef = physics;
    this.animTime = 0;

    this.detentionGateOpen = false;
    this.detentionPylonsDestroyed = 0;
    this.cargoGateOpen = false;
    this.cargoOrbsDunked = 0;
    this.westOverclockActive = false;
    this.westOverclockProgress = 0;
    this.westComplete = false;
    this.eastSyncActive = false;
    this.eastSyncProgress = 0;
    this.eastComplete = false;
    this.promenadeAmbushTriggered = false;
    this.bossShieldActive = false;
    this.bossShieldBrokenCount = 0;
    this.bossVulnerableTimer = 0;
    this.bossShieldTimer = 0;
    this.westWaveSpawned = false;
    this.eastWave1Spawned = false;
    this.eastWave2Spawned = false;
    this.carriedRelic = null;

    // 1. Build First-Person Held Relic Orb Viewmodel (attached to camera, toggled when carrying!)
    this.buildHeldOrbViewmodel(camera);

    // 2. ZONE 1 -> ZONE 2: Detention Exit Energy Gate (Z = -16.0) + 2 Destructible Catwalk Tether Pylons!
    this.detentionGateMesh = this.buildLaserGate(9.6, 4.45, 0xff3b7a);
    this.detentionGateMesh.position.set(0, 0, -16.0);
    this.group.add(this.detentionGateMesh);
    physics.addStaticBox(0, 2.2, -16.0, 9.8, 4.5, 0.35, 'detention_gate');

    const gateCenter = new THREE.Vector3(0, 2.5, -15.8);
    this.addDestructibleTarget('det_pylon_L', 'detention_pylon', new THREE.Vector3(-9.6, 5.03, -12.0), gateCenter, 75);
    this.addDestructibleTarget('det_pylon_R', 'detention_pylon', new THREE.Vector3(9.6, 5.03, -12.0), gateCenter, 75);

    // 3. ZONE 2 -> ZONE 3: Cargo-to-Atrium Thermal Blast Barrier (Z = -82.0) + 2 Thermal Orb Cradles + 2 Dunk Sockets!
    this.cargoGateMesh = this.buildLaserGate(9.6, 5.1, 0xff9228);
    this.cargoGateMesh.position.set(0, 0, -82.0);
    this.group.add(this.cargoGateMesh);
    physics.addStaticBox(0, 2.55, -82.0, 9.8, 5.1, 0.38, 'cargo_gate');

    this.addOrbCradle('cargo_orb_1', 'thermal', 'cargo', new THREE.Vector3(0.0, 4.64, -56.2), true);
    this.addOrbCradle('cargo_orb_2', 'thermal', 'cargo', new THREE.Vector3(15.2, 4.64, -60.0), true);
    this.addDunkSocket('cargo_socket_L', 'thermal', 'cargo', new THREE.Vector3(-5.8, 0.0, -79.4));
    this.addDunkSocket('cargo_socket_R', 'thermal', 'cargo', new THREE.Vector3(5.8, 0.0, -79.4));

    // 4. ZONE 4A WEST: Cross-Room Mess Hall Thermal Batter Core Cradle -> Sub-Zero Freezer West Coupling Dunk / Overclock Plate!
    this.addOrbCradle('west_mixer_orb', 'thermal', 'west', new THREE.Vector3(-51.6, 0.0, -104.0), true);
    this.addDunkSocket('west_freezer_socket', 'thermal', 'west', new THREE.Vector3(-76.2, 0.0, -120.8));
    const westPlate = this.buildCapturePlate(4.6, 0xff9228);
    westPlate.ring.position.set(-78.0, 0.035, -120.0);
    westPlate.fill.position.set(-78.0, 0.028, -120.0);
    this.westCaptureRing = westPlate.ring;
    this.westCaptureFill = westPlate.fill;
    this.group.add(westPlate.ring, westPlate.fill);

    // 5. ZONE 4B EAST: Sunken Basin Bio-Spice Orb Cradle + Upper Control Deck Sync Capture Plate (2-Wave Defense)!
    this.addOrbCradle('east_basin_orb', 'bio', 'east', new THREE.Vector3(53.5, -2.0, -99.2), true);
    this.addDunkSocket('east_control_socket', 'bio', 'east', new THREE.Vector3(76.2, 6.0, -114.0));
    const eastPlate = this.buildCapturePlate(5.0, 0x3effa0);
    eastPlate.ring.position.set(76.6, 6.035, -114.0);
    eastPlate.fill.position.set(76.6, 6.028, -114.0);
    this.eastCaptureRing = eastPlate.ring;
    this.eastCaptureFill = eastPlate.fill;
    this.group.add(eastPlate.ring, eastPlate.fill);

    // 6. ZONE 6 GRAND BRIDGE: Gordon-X9 Phase 2 Tether Immunity Dome + 2 Orbiting Shield Drones + 2 Bridge Relic Orbs (hidden until Phase 2!)
    const domeGeo = new THREE.SphereGeometry(3.35, 22, 16);
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0x4ef6ff,
      emissive: 0xff3ea8,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.28,
      roughness: 0.12,
      metalness: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      wireframe: false,
    });
    this.bossDomeMesh = new THREE.Mesh(domeGeo, domeMat);
    const domeWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(3.42, 1),
      new THREE.MeshBasicMaterial({
        color: 0x62f8ff,
        wireframe: true,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    domeWire.userData.skipNormalOutline = true;
    domeWire.layers.set(LAYER_SKIP_NORMAL);
    this.bossDomeMesh.add(domeWire);
    this.bossDomeMesh.visible = false;
    this.bossDomeMesh.userData.skipNormalOutline = true;
    this.bossDomeMesh.layers.set(LAYER_SKIP_NORMAL);
    this.group.add(this.bossDomeMesh);

    const bossInit = new THREE.Vector3(0, 6.0, -230);
    this.addDestructibleTarget('boss_drone_L', 'boss_drone', new THREE.Vector3(-11.5, 6.8, -216.0), bossInit, 90, false);
    this.addDestructibleTarget('boss_drone_R', 'boss_drone', new THREE.Vector3(11.5, 6.8, -216.0), bossInit, 90, false);
    this.addOrbCradle('bridge_orb_L', 'bridge', 'bridge', new THREE.Vector3(-13.5, 3.0, -206.0), false);
    this.addOrbCradle('bridge_orb_R', 'bridge', 'bridge', new THREE.Vector3(13.5, 3.0, -206.0), false);

    this.refreshSocketLabels();
    scene.add(this.group);
  }

  private buildHeldOrbViewmodel(camera: THREE.Camera): void {
    const root = new THREE.Group();
    root.position.set(0.0, -0.24, -0.58);
    root.visible = false;

    const inner = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.115, 2),
      new THREE.MeshBasicMaterial({ color: 0xfff5cf })
    );
    const outer = new THREE.Mesh(
      new THREE.SphereGeometry(0.158, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0xff8c28,
        transparent: true,
        opacity: 0.54,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(0.188, 0.015, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x52f6ff })
    );
    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.012, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    ringB.rotation.x = Math.PI / 2;

    // Stylized first-person chef-cuffed hands cupping left & right flanks of the carried Relic Orb (Destiny carry feel!)
    const cuffMat = createStylizedMaterial({ color: 0xf4eee4, roughness: 0.65, rimColor: 0xffae2b, rimStrength: 0.35 });
    const trimMat = createStylizedMaterial({ color: 0xd93850, roughness: 0.5 });
    const skinMat = createStylizedMaterial({ color: 0xe6b492, roughness: 0.58, rimColor: 0xffd280, rimStrength: 0.4 });
    for (const side of [-1, 1]) {
      const handG = new THREE.Group();
      handG.position.set(side * 0.22, -0.09, 0.09);
      handG.rotation.set(0.26, -side * 0.38, -side * 0.34);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.26, 10), cuffMat);
      sleeve.rotation.x = Math.PI * 0.48;
      sleeve.position.set(side * 0.04, -0.06, 0.14);
      addInkOutline(sleeve, 1.04);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.059, 0.06, 0.022, 10), trimMat);
      stripe.rotation.x = Math.PI * 0.48;
      stripe.position.set(side * 0.02, -0.04, 0.04);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.092, 0.095), skinMat);
      palm.position.set(-side * 0.015, 0.01, -0.03);
      addInkOutline(palm, 1.04);
      for (let f = 0; f < 3; f++) {
        const finger = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.062), skinMat);
        finger.position.set(-side * 0.036, 0.036 - f * 0.026, -0.088);
        finger.rotation.y = side * 0.35;
        handG.add(finger);
      }
      handG.add(sleeve, stripe, palm);
      root.add(handG);
    }

    for (const m of [inner, outer, ringA, ringB]) {
      m.userData.skipNormalOutline = true;
      m.layers.set(LAYER_SKIP_NORMAL);
      root.add(m);
    }

    this.heldOrbRoot = root;
    this.heldOrbInner = inner;
    this.heldOrbOuter = outer;
    this.heldOrbRingA = ringA;
    this.heldOrbRingB = ringB;
    camera.add(root);
  }

  private buildOrbMesh(hex: number, scale = 1.0): THREE.Group {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.24 * scale, 1),
      new THREE.MeshBasicMaterial({ color: 0xfff6dc })
    );
    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(0.34 * scale, 16, 12),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.42 * scale, 0.028 * scale, 8, 22),
      new THREE.MeshBasicMaterial({ color: hex })
    );
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.46 * scale, 0.022 * scale, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0x52f6ff })
    );
    ring2.rotation.x = Math.PI / 2;
    for (const m of [core, aura, ring1, ring2]) {
      m.userData.skipNormalOutline = true;
      m.layers.set(LAYER_SKIP_NORMAL);
    }
    g.add(core, aura, ring1, ring2);
    return g;
  }

  private buildLaserGate(width: number, height: number, hex: number): THREE.Group {
    const g = new THREE.Group();
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    pane.position.y = height * 0.5;
    pane.userData.skipNormalOutline = true;
    pane.layers.set(LAYER_SKIP_NORMAL);
    g.add(pane);

    const barMat = new THREE.MeshBasicMaterial({ color: hex });
    const rows = 5;
    for (let i = 0; i < rows; i++) {
      const y = 0.55 + (i / (rows - 1)) * (height - 1.1);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.075, 0.075), barMat);
      bar.position.y = y;
      bar.userData.skipNormalOutline = true;
      g.add(bar);
    }
    // Central armored lock emblem diamond
    const emblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.48, 0),
      createStylizedMaterial({ color: 0x1e2836, emissive: hex, emissiveIntensity: 0.9, roughness: 0.25 })
    );
    emblem.position.set(0, height * 0.5, 0);
    addInkOutline(emblem, 1.05);
    g.add(emblem);
    return g;
  }

  private buildCapturePlate(radius: number, hex: number): { ring: THREE.Mesh; fill: THREE.Mesh } {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.22, radius, 32),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.userData.skipNormalOutline = true;
    ring.layers.set(LAYER_SKIP_NORMAL);

    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(radius - 0.22, 32),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.scale.setScalar(0.05);
    fill.userData.skipNormalOutline = true;
    fill.layers.set(LAYER_SKIP_NORMAL);
    return { ring, fill };
  }

  private addOrbCradle(
    id: string,
    kind: RelicKind,
    zone: OrbCradle['zone'],
    pos: THREE.Vector3,
    enabled: boolean
  ): void {
    const pal = RELIC_PALETTE[kind];
    const g = new THREE.Group();
    g.position.copy(pos);

    const steelPbr = ProceduralPBR.structuralSteelPbr(2, 1);
    const baseMat = createStylizedMaterial({
      color: 0xaabbd0,
      map: steelPbr.map,
      normalMap: steelPbr.normalMap,
      normalScale: 1.0,
      roughnessMap: steelPbr.roughnessMap,
      metalness: 0.72,
      rimColor: pal.hex,
      rimStrength: 0.45,
    });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 0.88, 10), baseMat);
    ped.position.y = 0.44;
    addInkOutline(ped, 1.03);
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.055, 8, 20),
      new THREE.MeshBasicMaterial({ color: pal.hex })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.90;
    collar.userData.skipNormalOutline = true;

    const orbMesh = this.buildOrbMesh(pal.hex, 1.0);
    orbMesh.position.y = 1.48;
    g.add(ped, collar, orbMesh);
    g.visible = enabled;
    this.group.add(g);

    const inter: Interactable = {
      id: `cradle_${id}`,
      label: `PICK UP ${pal.name} [E]`,
      position: pos.clone().add(new THREE.Vector3(0, 1.25, 0)),
      radius: 3.1,
      active: enabled,
      onInteract: () => this.pickupFromCradle(id),
    };
    this.interactables.push(inter);

    this.cradles.push({
      id,
      kind,
      zone,
      position: pos.clone(),
      group: g,
      orbMesh,
      available: true,
      respawnTimer: 0,
      enabled,
      interactable: inter,
    });
  }

  private addDunkSocket(
    id: string,
    acceptKind: RelicKind,
    zone: DunkSocket['zone'],
    pos: THREE.Vector3
  ): void {
    const pal = RELIC_PALETTE[acceptKind];
    const g = new THREE.Group();
    g.position.copy(pos);

    const steelPbr = ProceduralPBR.structuralSteelPbr(2, 1);
    const bodyMat = createStylizedMaterial({
      color: 0x9eb2ca,
      map: steelPbr.map,
      normalMap: steelPbr.normalMap,
      normalScale: 1.0,
      roughnessMap: steelPbr.roughnessMap,
      metalness: 0.75,
      rimColor: pal.hex,
      rimStrength: 0.48,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.86, 1.25, 8), bodyMat);
    base.position.y = 0.625;
    addInkOutline(base, 1.03);
    const ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.065, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xff3b7a })
    );
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 1.28;
    ringMesh.userData.skipNormalOutline = true;

    const coreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x2ee59d })
    );
    coreMesh.position.y = 1.38;
    coreMesh.visible = false;
    coreMesh.userData.skipNormalOutline = true;
    g.add(base, ringMesh, coreMesh);
    this.group.add(g);

    const inter: Interactable = {
      id: `socket_${id}`,
      label: `NEED ${pal.name} TO DUNK`,
      position: pos.clone().add(new THREE.Vector3(0, 1.35, 0)),
      radius: 3.4,
      active: true,
      onInteract: () => this.tryDunkAtSocket(id),
    };
    this.interactables.push(inter);

    this.sockets.push({
      id,
      acceptKind,
      zone,
      position: pos.clone(),
      group: g,
      ringMesh,
      coreMesh,
      dunked: false,
      interactable: inter,
    });
  }

  private addDestructibleTarget(
    id: string,
    role: DestructibleTarget['role'],
    pos: THREE.Vector3,
    beamTarget: THREE.Vector3,
    maxHp: number,
    visible = true
  ): void {
    const isDrone = role === 'boss_drone';
    const accent = isDrone ? 0x52f6ff : 0xff3b7a;
    const g = new THREE.Group();
    g.position.copy(pos);

    const steelPbr = ProceduralPBR.structuralSteelPbr(2, 1);
    const shellMat = createStylizedMaterial({
      color: isDrone ? 0x9eb8d6 : 0xa8b8cc,
      map: steelPbr.map,
      normalMap: steelPbr.normalMap,
      normalScale: 1.05,
      roughnessMap: steelPbr.roughnessMap,
      metalness: 0.78,
      rimColor: accent,
      rimStrength: 0.58,
    });
    const coreMat = new THREE.MeshBasicMaterial({ color: accent });

    if (isDrone) {
      // Orbiting Culinary Shield Servitor Drone (Sepiks Prime style!)
      const chassis = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 1), shellMat);
      addInkOutline(chassis, 1.04);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.08, 8, 22), shellMat);
      halo.rotation.x = Math.PI / 2;
      const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), coreMat);
      coreMesh.userData.skipNormalOutline = true;
      g.add(chassis, halo, coreMesh);

      const hitProxy = new THREE.Mesh(
        new THREE.SphereGeometry(1.45, 10, 8),
        new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
      );
      hitProxy.userData = { strikeTargetId: id, strikeTargetRole: role, strikeTargetHp: maxHp };
      hitProxy.layers.set(LAYER_SKIP_NORMAL);
      g.add(hitProxy);

      const beamMesh = this.buildTetherBeam(accent);
      beamMesh.visible = visible;
      this.group.add(g, beamMesh);
      g.visible = visible;

      this.targets.push({
        id,
        role,
        position: pos.clone(),
        basePos: pos.clone(),
        hp: maxHp,
        maxHp,
        alive: visible,
        hitFlashTimer: 0,
        baseHex: accent,
        group: g,
        coreMesh,
        hitProxy,
        beamMesh,
        beamTarget: beamTarget.clone(),
      });
    } else {
      // Catwalk Armored Security Tether Pylon (Devil's Lair style!)
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 0.85, 8), shellMat);
      base.position.y = -0.62;
      addInkOutline(base, 1.03);
      const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), coreMat);
      coreMesh.scale.set(0.85, 1.45, 0.85);
      addInkOutline(coreMesh, 1.05);
      const cage = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.06, 6, 16), shellMat);
      cage.rotation.x = Math.PI / 2;
      g.add(base, coreMesh, cage);

      const hitProxy = new THREE.Mesh(
        new THREE.CylinderGeometry(1.12, 1.12, 2.25, 10),
        new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
      );
      hitProxy.userData = { strikeTargetId: id, strikeTargetRole: role, strikeTargetHp: maxHp };
      hitProxy.layers.set(LAYER_SKIP_NORMAL);
      g.add(hitProxy);

      const beamMesh = this.buildTetherBeam(accent);
      this.alignBeam(beamMesh, pos, beamTarget);
      this.group.add(g, beamMesh);

      this.targets.push({
        id,
        role,
        position: pos.clone(),
        basePos: pos.clone(),
        hp: maxHp,
        maxHp,
        alive: true,
        hitFlashTimer: 0,
        baseHex: accent,
        group: g,
        coreMesh,
        hitProxy,
        beamMesh,
        beamTarget: beamTarget.clone(),
      });
    }
  }

  private buildTetherBeam(hex: number): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 1.0, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    m.userData.skipNormalOutline = true;
    m.layers.set(LAYER_SKIP_NORMAL);
    return m;
  }

  private alignBeam(beam: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
    this.tmpVecA.subVectors(to, from);
    const len = Math.max(0.05, this.tmpVecA.length());
    beam.position.copy(from).addScaledVector(this.tmpVecA, 0.5);
    beam.scale.set(1, len, 1);
    this.tmpVecB.copy(this.tmpVecA).divideScalar(len);
    beam.quaternion.setFromUnitVectors(this.upVec, this.tmpVecB);
  }

  public getShootableTargets(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const t of this.targets) {
      if (t.alive && t.group.visible) {
        out.push(t.hitProxy);
      }
    }
    return out;
  }

  public damageTarget(targetId: string, rawDmg: number, hitPoint: THREE.Vector3): boolean {
    const t = this.targets.find((item) => item.id === targetId && item.alive);
    if (!t) return false;

    t.hp -= rawDmg;
    t.hitProxy.userData.strikeTargetHp = Math.max(0, t.hp);
    const killed = t.hp <= 0;
    this.callbacks.onDamageNumber(Math.round(rawDmg), true, hitPoint);
    this.callbacks.onHitConfirm(true, killed);

    if (!killed) {
      t.hitFlashTimer = 0.095;
      (t.coreMesh.material as THREE.MeshBasicMaterial).color.setHex(0xffffff);
      if (t.role === 'detention_pylon') {
        t.coreMesh.scale.set(1.16, 1.82, 1.16);
      } else {
        t.coreMesh.scale.setScalar(1.3);
      }
      this.spawnBurst(hitPoint, 0xffffff, 0.85);
      return true;
    }

    t.alive = false;
    t.group.visible = false;
    t.beamMesh.visible = false;
    this.spawnBurst(t.position, t.role === 'boss_drone' ? 0x52f6ff : 0xff3b7a, 3.2);

    if (t.role === 'detention_pylon') {
      this.detentionPylonsDestroyed++;
      const isFinal = this.detentionPylonsDestroyed >= 2;
      this.callbacks.onPylonShatter(t.position, isFinal);
      this.callbacks.onComicPopup(
        isFinal ? 'AIRLOCK UNLOCKED!!' : `PYLON SHATTERED! (${this.detentionPylonsDestroyed}/2)`,
        t.position,
        '#4ef6ff'
      );
      if (isFinal) {
        this.openDetentionGate(false);
      } else {
        this.callbacks.onToast('SECURITY PYLON SHATTERED (1/2) — DESTROY THE SECOND PYLON!');
        // Spawn a crisp 2-enemy response on the cellblock floor!
        this.callbacks.onSpawnEnemy('skitter', new THREE.Vector3(-4.5, 0.0, -7.0));
        this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(4.5, 0.0, -8.5));
        this.callbacks.onObjectiveDirty();
      }
    } else if (t.role === 'boss_drone') {
      const remaining = this.targets.filter((x) => x.role === 'boss_drone' && x.alive).length;
      this.callbacks.onPylonShatter(t.position, remaining === 0);
      this.callbacks.onComicPopup(
        remaining === 0 ? 'SHIELD SHATTERED!!' : 'TETHER DRONE DOWN! (1/2)',
        t.position,
        '#52f6ff'
      );
      if (remaining === 0 && this.bossShieldActive) {
        this.shatterBossShield(t.position);
      } else {
        this.callbacks.onToast('TETHER DRONE DESTROYED (1/2) — BREAK THE SECOND DRONE OR THROW AN ORB!');
      }
    }
    return true;
  }

  public pickupFromCradle(cradleId: string): boolean {
    const cradle = this.cradles.find((c) => c.id === cradleId);
    if (!cradle || !cradle.enabled || !cradle.available) return false;
    if (this.carriedRelic) {
      this.callbacks.onToast('ALREADY CARRYING A CHARGE — DUNK [E] OR THROW [LMB]!');
      return false;
    }

    cradle.available = false;
    cradle.orbMesh.visible = false;
    cradle.interactable.active = false;
    this.carriedRelic = { kind: cradle.kind, sourceCradleId: cradle.id };
    this.syncHeldOrbVisual();
    this.refreshSocketLabels();

    const pal = RELIC_PALETTE[cradle.kind];
    this.callbacks.onRelicPickup(cradle.kind);
    this.callbacks.onToast(`CARRYING ${pal.name} — DUNK [E] OR THROW [LMB]!`, 3.2);

    if (cradle.id === 'west_mixer_orb' && !this.westWaveSpawned && !this.westComplete) {
      this.westWaveSpawned = true;
      this.callbacks.onSubtitle(
        'CHEF',
        "Grabbed the overheated Thermal Batter Core! Sprint it into the Sub-Zero Freezer and DUNK it before it melts my gloves!",
        5.0
      );
      this.callbacks.onSpawnEnemy('stalker', new THREE.Vector3(-64.5, 0.0, -109.5));
      this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(-72.0, 0.0, -106.0));
      this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(-73.5, 0.0, -114.5));
    } else if (cradle.id === 'east_basin_orb' && !this.eastComplete) {
      this.callbacks.onSubtitle(
        'CHEF',
        'Bio-Spice Plasma Core secured! Ride the jump pad up to the Control Deck and SLAM-DUNK it into the East Coupling!',
        4.6
      );
    } else if (cradle.zone === 'bridge') {
      this.callbacks.onSubtitle(
        'CHEF',
        'Aegis Batter Orb charged! HURL IT [LMB] straight into Gordon-X9 to shatter his immunity shield!',
        4.2
      );
    }
    this.callbacks.onObjectiveDirty();
    return true;
  }

  public dropCarriedRelic(): void {
    if (!this.carriedRelic) return;
    const prev = this.carriedRelic;
    this.carriedRelic = null;
    this.syncHeldOrbVisual();
    this.refreshSocketLabels();
    const cradle = this.cradles.find((c) => c.id === prev.sourceCradleId);
    if (cradle && cradle.enabled) {
      cradle.respawnTimer = 0.8;
    }
    this.callbacks.onObjectiveDirty();
  }

  public throwCarriedRelic(origin: THREE.Vector3, dir: THREE.Vector3): boolean {
    if (!this.carriedRelic) return false;
    const { kind, sourceCradleId } = this.carriedRelic;
    this.carriedRelic = null;
    this.syncHeldOrbVisual();
    this.refreshSocketLabels();

    // Schedule fast cradle respawn so player can NEVER soft-lock after throwing an orb in combat!
    const cradle = this.cradles.find((c) => c.id === sourceCradleId);
    if (cradle && cradle.enabled) {
      cradle.respawnTimer = 2.4;
    }

    const pal = RELIC_PALETTE[kind];
    const orbMesh = this.buildOrbMesh(pal.hex, 0.85);
    orbMesh.position.copy(origin).addScaledVector(dir, 0.85);
    this.group.add(orbMesh);

    this.thrownOrbs.push({
      kind,
      sourceCradleId,
      pos: orbMesh.position.clone(),
      vel: dir.clone().normalize().multiplyScalar(32.0).add(new THREE.Vector3(0, 3.2, 0)),
      mesh: orbMesh,
      life: 3.0,
    });
    this.callbacks.onRelicThrow(kind);
    this.callbacks.onObjectiveDirty();
    return true;
  }

  private tryDunkAtSocket(socketId: string): void {
    const sock = this.sockets.find((s) => s.id === socketId);
    if (!sock || sock.dunked) return;

    if (!this.carriedRelic || this.carriedRelic.kind !== sock.acceptKind) {
      // Special Destiny fallback on West & East sockets: start Hold-the-Zone Overclock / Sync if approached empty-handed!
      if (sock.zone === 'west' && !this.westComplete) {
        this.startWestOverclock();
        return;
      }
      if (sock.zone === 'east' && !this.eastComplete) {
        this.startEastSync();
        return;
      }
      const pal = RELIC_PALETTE[sock.acceptKind];
      this.callbacks.onToast(`GRAB A ${pal.name} FIRST!`);
      return;
    }

    // SLAM DUNK!!
    const dunkedKind = this.carriedRelic.kind;
    this.carriedRelic = null;
    this.syncHeldOrbVisual();

    sock.dunked = true;
    sock.coreMesh.visible = true;
    (sock.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(0x2ee59d);
    sock.interactable.active = false;
    this.refreshSocketLabels();

    this.spawnBurst(sock.position.clone().add(new THREE.Vector3(0, 1.3, 0)), RELIC_PALETTE[dunkedKind].hex, 5.2);
    this.callbacks.onRelicDunk(dunkedKind, sock.position);
    this.callbacks.onAreaDamage(sock.position, 6.8, 125);
    this.callbacks.onScreenFlash('#48f6ff', 0.28);
    this.callbacks.onComicPopup('SLAM DUNK!!', sock.position.clone().add(new THREE.Vector3(0, 1.8, 0)), '#ffe03d');

    if (sock.zone === 'cargo') {
      this.cargoOrbsDunked++;
      if (this.cargoOrbsDunked >= 2) {
        this.openCargoGate(false);
      } else {
        this.callbacks.onToast('THERMAL CHARGE DUNKED (1/2) — INCOMING CARGO GUARD WAVE!');
        this.callbacks.onSubtitle(
          'SHIP ALARM',
          'Thermal seal destabilizing! Cargo security squad inbound — grab the second charge from the East Crane Gantry!',
          4.8
        );
        this.callbacks.onSpawnEnemy('skitter', new THREE.Vector3(-4.5, 0.0, -68.0));
        this.callbacks.onSpawnEnemy('skitter', new THREE.Vector3(4.5, 0.0, -68.0));
        this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(-10.5, 0.0, -72.0));
        this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(10.5, 0.0, -72.0));
      }
    } else if (sock.zone === 'west') {
      this.completeWestCoupling();
    } else if (sock.zone === 'east') {
      this.completeEastCoupling();
    }
    this.callbacks.onObjectiveDirty();
  }

  public startWestOverclock(): void {
    if (this.westComplete || this.westOverclockActive) return;
    this.westOverclockActive = true;
    this.callbacks.onToast('OVERCLOCKING WEST CRYO COUPLING — HOLD THE PLATE OR DUNK MESS HALL ORB!', 3.6);
    this.callbacks.onSubtitle(
      'SHIP COMPUTER',
      'Manual Cryo Override engaged! Hold inside the orange ring — or dunk the Mess Hall Thermal Core for instant power!',
      4.8
    );
    if (!this.westWaveSpawned) {
      this.westWaveSpawned = true;
      this.callbacks.onSpawnEnemy('stalker', new THREE.Vector3(-74.0, 0.0, -104.0));
      this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(-72.0, 0.0, -112.0));
      this.callbacks.onSpawnEnemy('skitter', new THREE.Vector3(-78.5, 0.0, -108.0));
    }
    this.refreshSocketLabels();
    this.callbacks.onObjectiveDirty();
  }

  public startEastSync(): void {
    if (this.eastComplete || this.eastSyncActive) return;
    this.eastSyncActive = true;
    this.callbacks.onToast('SYNCING EAST BIO-CONDUIT — HOLD THE CAPTURE PLATE! (WAVE 1/2)', 3.6);
    this.callbacks.onSubtitle(
      'SHIP COMPUTER',
      'Bio-Conduit Sync initiated! Defend the Control Deck plate through incoming alien waves — or dunk the Sunken Basin Bio-Orb!',
      5.0
    );
    this.refreshSocketLabels();
    this.callbacks.onObjectiveDirty();
  }

  public completeWestCoupling(): void {
    if (this.westComplete) return;
    this.westComplete = true;
    this.westOverclockActive = false;
    this.westOverclockProgress = 1;
    const sock = this.sockets.find((s) => s.zone === 'west');
    if (sock) {
      sock.dunked = true;
      sock.coreMesh.visible = true;
      (sock.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(0x2ee59d);
      sock.interactable.active = false;
    }
    const cradle = this.cradles.find((c) => c.id === 'west_mixer_orb');
    if (cradle) {
      cradle.enabled = false;
      cradle.group.visible = false;
      cradle.interactable.active = false;
    }
    if (this.westCaptureRing) (this.westCaptureRing.material as THREE.MeshBasicMaterial).color.setHex(0x2ee59d);
    if (this.westCaptureFill) this.westCaptureFill.scale.setScalar(1);
    this.callbacks.onWestCouplingComplete();
    this.callbacks.onObjectiveDirty();
  }

  public completeEastCoupling(): void {
    if (this.eastComplete) return;
    this.eastComplete = true;
    this.eastSyncActive = false;
    this.eastSyncProgress = 1;
    const sock = this.sockets.find((s) => s.zone === 'east');
    if (sock) {
      sock.dunked = true;
      sock.coreMesh.visible = true;
      (sock.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(0x2ee59d);
      sock.interactable.active = false;
    }
    const cradle = this.cradles.find((c) => c.id === 'east_basin_orb');
    if (cradle) {
      cradle.enabled = false;
      cradle.group.visible = false;
      cradle.interactable.active = false;
    }
    if (this.eastCaptureRing) (this.eastCaptureRing.material as THREE.MeshBasicMaterial).color.setHex(0x2ee59d);
    if (this.eastCaptureFill) this.eastCaptureFill.scale.setScalar(1);
    this.callbacks.onEastCouplingComplete();
    this.callbacks.onObjectiveDirty();
  }

  public openDetentionGate(silent = false): void {
    if (this.detentionGateOpen) return;
    this.detentionGateOpen = true;
    this.detentionPylonsDestroyed = 2;
    if (this.detentionGateMesh) this.detentionGateMesh.visible = false;
    this.physicsRef?.removeTaggedCollider('detention_gate');
    for (const t of this.targets) {
      if (t.role === 'detention_pylon') {
        t.alive = false;
        t.group.visible = false;
        t.beamMesh.visible = false;
      }
    }
    if (!silent) {
      this.callbacks.onGateOpened('detention');
      this.callbacks.onToast('DETENTION AIRLOCK UNLOCKED — PUSH TO CRYO-CARGO TRENCH!', 3.2);
      this.callbacks.onSubtitle('CHEF', 'Both security pylons fried! Storm the Cryo-Cargo Trench and grab those Thermal Charges!', 4.5);
    }
    this.callbacks.onObjectiveDirty();
  }

  public openCargoGate(silent = false): void {
    if (this.cargoGateOpen) return;
    this.cargoGateOpen = true;
    this.cargoOrbsDunked = 2;
    if (this.cargoGateMesh) this.cargoGateMesh.visible = false;
    this.physicsRef?.removeTaggedCollider('cargo_gate');
    for (const s of this.sockets) {
      if (s.zone === 'cargo') {
        s.dunked = true;
        s.coreMesh.visible = true;
        (s.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(0x2ee59d);
        s.interactable.active = false;
      }
    }
    for (const c of this.cradles) {
      if (c.zone === 'cargo') {
        c.enabled = false;
        c.group.visible = false;
        c.interactable.active = false;
      }
    }
    if (!silent) {
      this.callbacks.onGateOpened('cargo');
      this.callbacks.onToast('ATRIUM BLAST GATE OPENED — ENTER THE 3-TIER CULINARY HUB!', 3.4);
      this.callbacks.onSubtitle('CHEF', 'Both thermal charges dunked! The 3-Tier Central Atrium is wide open!', 4.2);
    }
    this.callbacks.onObjectiveDirty();
  }

  public openAllGates(): void {
    this.openDetentionGate(true);
    this.openCargoGate(true);
  }

  public activateBossShield(bossPos: THREE.Vector3): void {
    if (this.bossShieldActive) return;
    this.bossShieldActive = true;
    this.bossShieldTimer = 18.0; // Safety fail-safe cap so players can never stall forever
    if (this.bossDomeMesh) {
      this.bossDomeMesh.visible = true;
      this.bossDomeMesh.position.copy(bossPos).add(new THREE.Vector3(0, 2.3, 0));
    }
    for (const t of this.targets) {
      if (t.role === 'boss_drone') {
        t.alive = true;
        t.hp = t.maxHp;
        t.hitProxy.userData.strikeTargetHp = t.maxHp;
        t.group.visible = true;
        t.beamMesh.visible = true;
      }
    }
    for (const c of this.cradles) {
      if (c.zone === 'bridge') {
        c.enabled = true;
        c.available = true;
        c.respawnTimer = 0;
        c.group.visible = true;
        c.orbMesh.visible = true;
        c.interactable.active = true;
      }
    }
    this.callbacks.onToast('GORDON-X9 IMMUNE SHIELD UP — SHOOT TETHER DRONES OR THROW A BRIDGE ORB!', 4.2);
    this.callbacks.onSubtitle(
      'OVERLORD GORDON-X9',
      'CULINARY AEGIS ENGAGED! My Tether Drones make me IMMUNE — unless you smash them or hurl an Aegis Orb at me!',
      5.5
    );
    this.callbacks.onObjectiveDirty();
  }

  public shatterBossShield(impactPos: THREE.Vector3): void {
    if (!this.bossShieldActive) return;
    this.bossShieldActive = false;
    this.bossShieldBrokenCount++;
    this.bossVulnerableTimer = 7.0;
    if (this.bossDomeMesh) this.bossDomeMesh.visible = false;
    for (const t of this.targets) {
      if (t.role === 'boss_drone') {
        if (t.alive) this.spawnBurst(t.position, 0x52f6ff, 2.8);
        t.alive = false;
        t.group.visible = false;
        t.beamMesh.visible = false;
      }
    }
    for (const c of this.cradles) {
      if (c.zone === 'bridge') {
        c.enabled = false;
        c.group.visible = false;
        c.interactable.active = false;
      }
    }
    this.spawnBurst(impactPos, 0x4ef6ff, 7.5);
    this.callbacks.onScreenFlash('#52f6ff', 0.34);
    this.callbacks.onBossShieldShattered(impactPos);
    this.callbacks.onToast('IMMUNE SHIELD SHATTERED!! DAMAGE PHASE — 1.35× BONUS DPS!', 3.8);
    this.callbacks.onObjectiveDirty();
  }

  private syncHeldOrbVisual(): void {
    if (!this.heldOrbRoot) return;
    if (!this.carriedRelic) {
      this.heldOrbRoot.visible = false;
      return;
    }
    const pal = RELIC_PALETTE[this.carriedRelic.kind];
    this.heldOrbRoot.visible = true;
    if (this.heldOrbOuter) (this.heldOrbOuter.material as THREE.MeshBasicMaterial).color.setHex(pal.hex);
    if (this.heldOrbRingB) (this.heldOrbRingB.material as THREE.MeshBasicMaterial).color.setHex(pal.hex);
  }

  private refreshSocketLabels(): void {
    for (const s of this.sockets) {
      if (s.dunked) {
        s.interactable.active = false;
        continue;
      }
      const hasMatch = this.carriedRelic && this.carriedRelic.kind === s.acceptKind;
      if (hasMatch) {
        s.interactable.label = `SLAM-DUNK ${RELIC_PALETTE[s.acceptKind].name} [E]`;
      } else if (s.zone === 'west') {
        s.interactable.label = this.westOverclockActive
          ? 'HOLD ORANGE PLATE (OR DUNK MESS HALL ORB!)'
          : 'START WEST CRYO OVERCLOCK (OR DUNK MESS HALL ORB) [E]';
      } else if (s.zone === 'east') {
        s.interactable.label = this.eastSyncActive
          ? 'HOLD GREEN SYNC PLATE (OR DUNK BASIN BIO-ORB!)'
          : 'START EAST BIO-CONDUIT SYNC (OR DUNK BASIN ORB) [E]';
      } else {
        s.interactable.label = `DUNK ${RELIC_PALETTE[s.acceptKind].name} HERE`;
      }
    }
  }

  private spawnBurst(pos: THREE.Vector3, hex: number, maxScale: number): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 14, 10),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mesh.position.copy(pos);
    mesh.userData.skipNormalOutline = true;
    mesh.layers.set(LAYER_SKIP_NORMAL);
    this.group.add(mesh);
    this.bursts.push({ mesh, age: 0, maxAge: 0.42, maxScale });
  }

  public getActiveHudStatus(playerPos: THREE.Vector3): StrikeHudStatus {
    if (this.bossShieldActive) {
      const dronesLeft = this.targets.filter((t) => t.role === 'boss_drone' && t.alive).length;
      return {
        active: true,
        title: 'GORDON-X9 IMMUNITY DOME ACTIVE',
        sub: `DESTROY TETHER DRONES (${2 - dronesLeft}/2) OR HURL A BRIDGE AEGIS ORB [LMB]`,
        progress: (2 - dronesLeft) / 2,
        accent: '#52f6ff',
      };
    }
    if (this.bossVulnerableTimer > 0) {
      return {
        active: true,
        title: 'SHIELD SHATTERED — BONUS DAMAGE PHASE (1.35×)',
        sub: `UNLEASH EVERYTHING ON GORDON-X9! (${this.bossVulnerableTimer.toFixed(1)}s)`,
        progress: this.bossVulnerableTimer / 7.0,
        accent: '#ffe03d',
      };
    }
    if (this.westOverclockActive && !this.westComplete) {
      return {
        active: true,
        title: `WEST CRYO OVERCLOCK • ${Math.round(this.westOverclockProgress * 100)}%`,
        sub: 'HOLD INSIDE THE ORANGE RING OR DUNK MESS HALL ORB',
        progress: this.westOverclockProgress,
        accent: '#ffae2b',
      };
    }
    if (this.eastSyncActive && !this.eastComplete) {
      const waveTag = this.eastWave2Spawned ? 'WAVE 2/2' : this.eastWave1Spawned ? 'WAVE 1/2' : 'INBOUND';
      return {
        active: true,
        title: `EAST BIO-CONDUIT SYNC • ${Math.round(this.eastSyncProgress * 100)}% (${waveTag})`,
        sub: 'HOLD THE CONTROL DECK PLATE OR DUNK BASIN BIO-ORB',
        progress: this.eastSyncProgress,
        accent: '#3effa0',
      };
    }
    if (!this.detentionGateOpen && playerPos.z <= 6.2 && playerPos.z >= -20) {
      return {
        active: true,
        title: `DETENTION AIRLOCK SEALED • PYLONS ${this.detentionPylonsDestroyed} / 2`,
        sub: 'DESTROY BOTH CATWALK TETHER PYLONS TO DROP THE LASER GATE',
        progress: this.detentionPylonsDestroyed / 2,
        accent: '#ff3b7a',
      };
    }
    if (this.detentionGateOpen && !this.cargoGateOpen && playerPos.z < -24 && playerPos.z > -84) {
      return {
        active: true,
        title: `CARGO THERMAL GATE • CHARGES DUNKED ${this.cargoOrbsDunked} / 2`,
        sub: 'CARRY THERMAL CHARGES FROM CRANE GANTRIES -> DUNK AT NORTH SOCKETS',
        progress: this.cargoOrbsDunked / 2,
        accent: '#ffae2b',
      };
    }
    return { active: false, title: '', sub: '', progress: -1, accent: '#2cf4e6' };
  }

  public getRelicCarryHudStatus(): RelicCarryHudStatus {
    if (!this.carriedRelic) {
      return { carrying: false, label: '', hint: '', accent: '#ffae2b' };
    }
    const pal = RELIC_PALETTE[this.carriedRelic.kind];
    const hint =
      this.carriedRelic.kind === 'bridge'
        ? '[LMB] HURL AT GORDON-X9 SHIELD • [Q] DROP'
        : '[E] SLAM-DUNK AT SOCKET • [LMB] EXPLOSIVE THROW • [Q] DROP';
    return {
      carrying: true,
      label: `CARRYING: ${pal.name}`,
      hint,
      accent: pal.css,
    };
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    bossPos: THREE.Vector3 | null,
    isMoving: boolean,
    isSprinting: boolean,
    playerCollider?: Parameters<PhysicsWorld['castWorldRay']>[3]
  ): void {
    this.animTime += dt;
    const t = this.animTime;

    if (this.bossVulnerableTimer > 0) {
      this.bossVulnerableTimer = Math.max(0, this.bossVulnerableTimer - dt);
    }

    // 1. Animate First-Person Held Relic Orb Viewmodel
    if (this.heldOrbRoot && this.carriedRelic) {
      const bobFreq = isSprinting ? 12.5 : isMoving ? 8.0 : 2.6;
      const bobAmp = isSprinting ? 0.024 : isMoving ? 0.014 : 0.008;
      this.heldOrbRoot.position.set(
        Math.cos(t * bobFreq * 0.5) * bobAmp,
        -0.23 + Math.sin(t * bobFreq) * bobAmp,
        -0.58
      );
      if (this.heldOrbInner) {
        this.heldOrbInner.rotation.y += dt * 3.4;
        this.heldOrbInner.rotation.x += dt * 2.1;
      }
      if (this.heldOrbRingA) {
        this.heldOrbRingA.rotation.z += dt * 4.2;
        this.heldOrbRingA.rotation.x = Math.sin(t * 2.4) * 0.55;
      }
      if (this.heldOrbRingB) {
        this.heldOrbRingB.rotation.y -= dt * 3.6;
      }
    }

    // 2. Animate Orb Cradles & Respawn Timers
    for (const c of this.cradles) {
      if (!c.enabled) continue;
      if (!c.available && c.respawnTimer > 0) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.available = true;
          c.orbMesh.visible = true;
          c.interactable.active = true;
        }
      }
      if (c.available) {
        c.orbMesh.position.y = 1.48 + Math.sin(t * 3.2 + c.position.x) * 0.12;
        c.orbMesh.rotation.y += dt * 2.4;
      }
    }

    // 3. Animate Dunk Sockets
    for (const s of this.sockets) {
      if (!s.dunked) {
        const pulse = 1.0 + Math.sin(t * 4.5) * 0.08;
        s.ringMesh.scale.setScalar(pulse);
      } else {
        s.coreMesh.rotation.y += dt * 2.6;
      }
    }

    // 4. Animate Destructible Pylons & Orbiting Boss Tether Drones + Live Energy Beams
    for (const tgt of this.targets) {
      if (!tgt.alive || !tgt.group.visible) continue;
      if (tgt.hitFlashTimer > 0) {
        tgt.hitFlashTimer = Math.max(0, tgt.hitFlashTimer - dt);
        if (tgt.hitFlashTimer === 0) {
          (tgt.coreMesh.material as THREE.MeshBasicMaterial).color.setHex(tgt.baseHex);
        }
      }
      tgt.coreMesh.rotation.y += dt * 3.2;
      tgt.coreMesh.scale.lerp(
        new THREE.Vector3(
          tgt.role === 'detention_pylon' ? 0.85 : 1,
          tgt.role === 'detention_pylon' ? 1.45 : 1,
          tgt.role === 'detention_pylon' ? 0.85 : 1
        ),
        Math.min(1, dt * 8)
      );

      if (tgt.role === 'boss_drone' && bossPos) {
        const sideSign = tgt.id.endsWith('_L') ? -1 : 1;
        const orbitAng = t * 0.72 + (sideSign < 0 ? 0 : Math.PI);
        tgt.position.set(
          bossPos.x + Math.cos(orbitAng) * 9.5,
          bossPos.y + 3.4 + Math.sin(t * 2.1 + sideSign) * 0.65,
          Math.min(-194, Math.max(-232, bossPos.z + Math.sin(orbitAng) * 7.5))
        );
        tgt.group.position.copy(tgt.position);
        tgt.group.rotation.y += dt * 1.8;
        tgt.beamTarget.copy(bossPos).add(new THREE.Vector3(0, 2.3, 0));
        this.alignBeam(tgt.beamMesh, tgt.position, tgt.beamTarget);
      }
    }

    // 5. Boss Immunity Dome Tracking & Fail-Safe Overload Timer
    if (this.bossShieldActive) {
      this.bossShieldTimer -= dt;
      if (this.bossDomeMesh && bossPos) {
        this.bossDomeMesh.position.copy(bossPos).add(new THREE.Vector3(0, 2.3, 0));
        this.bossDomeMesh.rotation.y += dt * 1.4;
      }
      if (this.bossShieldTimer <= 0 && bossPos) {
        this.shatterBossShield(bossPos.clone().add(new THREE.Vector3(0, 2.3, 0)));
      }
    }

    // 6. West Cryo Coupling Overclock Capture Plate (if started without orb)
    if (this.westOverclockActive && !this.westComplete) {
      const distW = Math.hypot(playerPos.x - -78.0, playerPos.z - -120.0);
      if (distW <= 5.0 && playerPos.y < 3.0) {
        this.westOverclockProgress = Math.min(1, this.westOverclockProgress + dt / 8.0);
        if (this.westCaptureFill) this.westCaptureFill.scale.setScalar(Math.max(0.05, this.westOverclockProgress));
        if (this.westOverclockProgress >= 1) {
          this.completeWestCoupling();
        }
      }
    }

    // 7. East Hydroponics Sync Capture Plate (Auto-starts when player steps onto the glowing ring!)
    if (!this.eastComplete) {
      const distE = Math.hypot(playerPos.x - 76.6, playerPos.z - -114.0);
      const onPlate = distE <= 5.2 && playerPos.y >= 4.8;
      if (onPlate && !this.eastSyncActive) {
        this.startEastSync();
      }
      if (this.eastSyncActive && onPlate) {
        this.eastSyncProgress = Math.min(1, this.eastSyncProgress + dt / 9.0);
        if (this.eastCaptureFill) this.eastCaptureFill.scale.setScalar(Math.max(0.05, this.eastSyncProgress));
        if (!this.eastWave1Spawned && this.eastSyncProgress >= 0.15) {
          this.eastWave1Spawned = true;
          this.callbacks.onToast('HYDRO DEFENSE WAVE 1/2 INBOUND!');
          this.callbacks.onSpawnEnemy('skitter', new THREE.Vector3(73.0, 6.0, -96.0));
          this.callbacks.onSpawnEnemy('skitter', new THREE.Vector3(79.0, 6.0, -98.0));
          this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(73.0, 6.0, -104.0));
        }
        if (!this.eastWave2Spawned && this.eastSyncProgress >= 0.55) {
          this.eastWave2Spawned = true;
          this.callbacks.onToast('HYDRO DEFENSE WAVE 2/2 — SHEET-PAN BRUTE INBOUND!');
          this.callbacks.onSpawnEnemy('brute', new THREE.Vector3(75.0, 6.0, -97.0));
          this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(71.5, 6.0, -102.0));
          this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(79.5, 6.0, -102.0));
        }
        if (this.eastSyncProgress >= 1) {
          this.completeEastCoupling();
        }
      }
    }

    // 8. Zone 5 Orbital Promenade Honor Guard Ambush Wave
    if (!this.promenadeAmbushTriggered && playerPos.z < -142 && playerPos.z > -184 && Math.abs(playerPos.x) < 16) {
      this.promenadeAmbushTriggered = true;
      this.callbacks.onToast('PROMENADE GAUNTLET — HONOR GUARD REINFORCEMENTS!');
      this.callbacks.onSubtitle('OVERLORD GORDON-X9', 'Honor Guard! Stop that human before they reach my Grand Galley Bridge!', 4.2);
      this.callbacks.onSpawnEnemy('brute', new THREE.Vector3(0.0, 3.0, -173.0));
      this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(-8.5, 3.0, -171.0));
      this.callbacks.onSpawnEnemy('trooper', new THREE.Vector3(8.5, 3.0, -171.0));
    }

    // 9. Update Ballistic Thrown Relic Orbs (impact world, destructible targets, enemies, OR Gordon-X9's Immune Dome!)
    for (let i = this.thrownOrbs.length - 1; i >= 0; i--) {
      const orb = this.thrownOrbs[i];
      orb.life -= dt;
      orb.vel.y -= 10.5 * dt;
      const stepDist = orb.vel.length() * dt;
      const dir = this.tmpVecA.copy(orb.vel).normalize();
      let hit = false;
      let hitBossShield = false;

      // Check direct hit against Gordon-X9's Immunity Dome!
      if (this.bossShieldActive && bossPos) {
        const domeCenter = this.tmpVecB.copy(bossPos).add(new THREE.Vector3(0, 2.3, 0));
        if (orb.pos.distanceTo(domeCenter) < 4.3) {
          hit = true;
          hitBossShield = true;
        }
      }

      // Check direct hit against Destructible Tether Pylons / Shield Drones
      if (!hit) {
        for (const tgt of this.targets) {
          if (tgt.alive && tgt.group.visible && orb.pos.distanceTo(tgt.position) < 2.2) {
            this.damageTarget(tgt.id, 140, tgt.position);
            hit = true;
            break;
          }
        }
      }

      // Check direct hit against regular alien enemies!
      if (!hit && this.callbacks.queryEnemyHit?.(orb.pos, 1.45)) {
        hit = true;
      }

      // Check world geometry raycast (excluding player collider so downward throws never self-detonate!)
      if (!hit && this.physicsRef && stepDist > 0.001) {
        const wHit = this.physicsRef.castWorldRay(orb.pos, dir, stepDist + 0.35, playerCollider);
        if (wHit) {
          orb.pos.copy(wHit.point);
          hit = true;
        }
      }

      if (!hit) {
        orb.pos.addScaledVector(orb.vel, dt);
        orb.mesh.position.copy(orb.pos);
        orb.mesh.rotation.y += dt * 7.5;
        orb.mesh.rotation.x += dt * 4.5;
      }

      if (hit || orb.life <= 0) {
        const pal = RELIC_PALETTE[orb.kind];
        this.spawnBurst(orb.pos, pal.hex, 5.8);
        if (hitBossShield) {
          this.shatterBossShield(orb.pos);
        } else {
          this.callbacks.onAreaDamage(orb.pos, 7.2, 210);
        }
        this.callbacks.onRelicExplode(orb.pos, hitBossShield);
        this.callbacks.onComicPopup(
          hitBossShield ? 'ORB SHATTER!!' : 'KABOOM!!',
          orb.pos.clone().add(new THREE.Vector3(0, 0.8, 0)),
          pal.css
        );
        this.group.remove(orb.mesh);
        this.disposeTree(orb.mesh);
        this.thrownOrbs.splice(i, 1);
      }
    }

    // 10. Animate & Clean Up Expanding Shockwave Bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      const u = Math.min(1, b.age / b.maxAge);
      b.mesh.scale.setScalar(0.5 + u * b.maxScale);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.72;
      if (b.age >= b.maxAge) {
        this.group.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
      }
    }
  }
}
