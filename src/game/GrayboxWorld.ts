import * as THREE from 'three';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { Interactable } from './BakeryPrologue';

export type GrayboxWing = 'bakery' | 'ship';

export interface GrayboxJumpPad {
  position: THREE.Vector3;
  boostY: number;
  radius: number;
}

export interface GrayboxPickup {
  id: string;
  kind: 'page' | 'medkit';
  pageId?: number;
  position: THREE.Vector3;
  mesh: THREE.Object3D;
  collected: boolean;
}

export interface GrayboxCallbacks {
  onPickupPage?: (pageId: number) => void;
  onPickupMedkit?: () => void;
  onCellBreakout?: () => void;
  onCouplingActivated?: (side: 'west' | 'east', total: number) => void;
  onNorthDoorOpen?: () => void;
  onEscapeShip?: () => void;
}

/**
 * Untextured Three.js + Rapier3D Gray-Box Blockout for Yum Yum's Bakery.
 * Strictly uses THREE.MeshStandardMaterial with zero textures (map/normalMap/roughnessMap all null).
 *
 * Act 1: Yum Yum's Bakery (16m x 14m x 4.6m)
 * Acts 2-4: M.V. Epicurean 6-Zone Halo/Destiny Strike (168m E-W x 264m N-S x 4 Vertical Tiers)
 *   - Zone 1: Detention Block & 2-Tier Cellblock Pit (+ Secret Cell Vent Bypass)
 *   - Zone 2: Cryo-Cargo Conveyor Trench (3 lanes + Overhead Crane Gantries & Cross-Bridge)
 *   - Zone 3: 3-Tier Central Culinary Atrium Hub (0m / 4.2m / 8.4m Reactor Gantry)
 *   - Zone 4A (West): Mess Hall Overlook, Test Kitchen, Dry Goods Pantry Vault, Sub-Zero Freezer + Zero-Backtrack Return
 *   - Zone 4B (East): Sunken Hydroponics Bio-Dome (-2m), Mid Chasm Bridges (+2.2m), Upper Control Deck (+6m) + High Return Walkway
 *   - Zone 5: Stepped Orbital Viewing Promenade Gauntlet (0m -> 1.5m -> 3.0m + Sniper Alcoves)
 *   - Zone 6: 2-Story Grand Galley Bridge Boss Sanctum (3.0m / 7.4m Wraparound U-Catwalks + Escape Shuttle Hangar)
 */
export class GrayboxWorld {
  public group = new THREE.Group();
  public jumpPads: GrayboxJumpPad[] = [];
  public interactables: Interactable[] = [];
  public pickups: GrayboxPickup[] = [];
  public currentWing: GrayboxWing = 'bakery';

  public cellBroken = false;
  public westCouplingActive = false;
  public eastCouplingActive = false;
  public northDoorOpen = false;
  public bossTriggered = false;
  public escapeUnlocked = false;

  private callbacks: GrayboxCallbacks;
  private physicsRef: PhysicsWorld | null = null;
  private cellBarrierMeshes: THREE.Object3D[] = [];
  private northDoorMesh: THREE.Object3D | null = null;
  private westCouplingMesh: THREE.Mesh | null = null;
  private eastCouplingMesh: THREE.Mesh | null = null;
  private escapeBeaconMesh: THREE.Mesh | null = null;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private lights: THREE.Light[] = [];
  private animTime = 0;

  private floorMat!: THREE.MeshStandardMaterial;
  private wallMat!: THREE.MeshStandardMaterial;
  private ceilingMat!: THREE.MeshStandardMaterial;
  private coverMat!: THREE.MeshStandardMaterial;
  private catwalkMat!: THREE.MeshStandardMaterial;
  private cyanVolMat!: THREE.MeshStandardMaterial;
  private cyanShaftMat!: THREE.MeshStandardMaterial;
  private amberVolMat!: THREE.MeshStandardMaterial;
  private magentaVolMat!: THREE.MeshStandardMaterial;
  private greenVolMat!: THREE.MeshStandardMaterial;
  private glassMat!: THREE.MeshStandardMaterial;
  private edgeMat!: THREE.LineBasicMaterial;

  constructor(callbacks: GrayboxCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public build(scene: THREE.Scene, physics: PhysicsWorld, wing: GrayboxWing): void {
    this.dispose();
    this.physicsRef = physics;
    this.currentWing = wing;
    this.jumpPads = [];
    this.interactables = [];
    this.pickups = [];
    this.cellBarrierMeshes = [];
    this.northDoorMesh = null;
    this.westCouplingMesh = null;
    this.eastCouplingMesh = null;
    this.escapeBeaconMesh = null;
    this.cellBroken = false;
    this.westCouplingActive = false;
    this.eastCouplingActive = false;
    this.northDoorOpen = false;
    this.bossTriggered = false;
    this.escapeUnlocked = false;
    this.animTime = 0;

    this.initMaterials();

    if (wing === 'bakery') {
      this.buildBakery(physics);
    } else {
      this.buildShipStrike(physics);
    }

    scene.add(this.group);
  }

  public dispose(): void {
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
    this.group.clear();
    for (const l of this.lights) {
      const shadowLight = l as THREE.DirectionalLight;
      if (shadowLight.shadow?.map) {
        shadowLight.shadow.map.dispose();
        shadowLight.shadow.map = null;
      }
      l.dispose();
    }
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.lights = [];
    this.geometries = [];
    this.materials = [];
    this.jumpPads = [];
    this.interactables = [];
    this.pickups = [];
    this.cellBarrierMeshes = [];
    this.northDoorMesh = null;
    this.westCouplingMesh = null;
    this.eastCouplingMesh = null;
    this.escapeBeaconMesh = null;
    this.physicsRef = null;
  }

  private initMaterials(): void {
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    const baseStd = (
      color: number,
      roughness: number,
      metalness: number,
      extra: Partial<THREE.MeshStandardMaterialParameters> = {}
    ) =>
      regMat(
        new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          map: null,
          normalMap: null,
          roughnessMap: null,
          ...extra,
        })
      );

    this.floorMat = baseStd(0xd6dae0, 0.85, 0.05);
    this.wallMat = baseStd(0x9aa3b0, 0.82, 0.08);
    this.ceilingMat = baseStd(0x5a6270, 0.88, 0.12);
    this.coverMat = baseStd(0x707987, 0.78, 0.1);
    this.catwalkMat = baseStd(0xbfc6d1, 0.75, 0.16);
    this.cyanVolMat = baseStd(0x2cf4e6, 0.4, 0.1, {
      emissive: 0x2cf4e6,
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cyanShaftMat = baseStd(0x2cf4e6, 0.5, 0.0, {
      emissive: 0x2cf4e6,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.amberVolMat = baseStd(0xffae2b, 0.42, 0.12, {
      emissive: 0xffae2b,
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.magentaVolMat = baseStd(0xff5da2, 0.4, 0.15, {
      emissive: 0xff5da2,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.greenVolMat = baseStd(0x2ee59d, 0.4, 0.12, {
      emissive: 0x2ee59d,
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.glassMat = baseStd(0x9fc5db, 0.18, 0.1, {
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    this.edgeMat = regMat(
      new THREE.LineBasicMaterial({
        color: 0x3b4252,
        transparent: true,
        opacity: 0.32,
      })
    );
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private addBox(
    physics: PhysicsWorld,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    mat: THREE.Material,
    solid = true,
    withEdges = false,
    tag?: string
  ): THREE.Mesh {
    const geo = this.trackGeo(new THREE.BoxGeometry(sx, sy, sz));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    const isTransparent = (mat as THREE.MeshStandardMaterial).transparent;
    mesh.castShadow = !isTransparent;
    mesh.receiveShadow = !isTransparent;

    if (withEdges) {
      const edges = this.trackGeo(new THREE.EdgesGeometry(geo));
      const line = new THREE.LineSegments(edges, this.edgeMat);
      mesh.add(line);
    }

    this.group.add(mesh);
    if (solid) {
      physics.addStaticBox(x, y, z, sx, sy, sz, tag);
    }
    return mesh;
  }

  /**
   * Builds a smooth Rapier3D-autostepped staircase/ramp along either the Z or X axis.
   * Each step rises <= 0.30m so Rapier's 0.45m autostep glides up and down effortlessly!
   */
  private addSteppedRamp(
    physics: PhysicsWorld,
    opts: {
      axis: 'z' | 'x';
      startCoord: number;
      endCoord: number;
      fixedCoord: number;
      width: number;
      yStart: number;
      yEnd: number;
      steps?: number;
    }
  ): void {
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
        this.addBox(physics, opts.fixedCoord, cy, coord, opts.width, h, tread + 0.08, this.catwalkMat, true, true);
      } else {
        this.addBox(physics, coord, cy, opts.fixedCoord, tread + 0.08, h, opts.width, this.catwalkMat, true, true);
      }
    }
  }

  private addCylinder(
    x: number,
    y: number,
    z: number,
    rt: number,
    rb: number,
    h: number,
    mat: THREE.Material,
    radialSegs = 18,
    openEnded = false
  ): THREE.Mesh {
    const geo = this.trackGeo(new THREE.CylinderGeometry(rt, rb, h, radialSegs, 1, openEnded));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    const isTransparent = (mat as THREE.MeshStandardMaterial).transparent;
    mesh.castShadow = !isTransparent;
    mesh.receiveShadow = !isTransparent;
    this.group.add(mesh);
    return mesh;
  }

  private addStudioLights(center: THREE.Vector3, shadowExtent: number, sunPos: THREE.Vector3): void {
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x64748b, 0.95);
    this.group.add(hemi);
    this.lights.push(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.12);
    key.position.copy(sunPos);
    key.target.position.copy(center);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = shadowExtent * 3.2;
    key.shadow.camera.left = -shadowExtent;
    key.shadow.camera.right = shadowExtent;
    key.shadow.camera.top = shadowExtent;
    key.shadow.camera.bottom = -shadowExtent;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.04;
    key.shadow.radius = 2.5;
    this.group.add(key, key.target);
    this.lights.push(key);

    const fill = new THREE.DirectionalLight(0xdce6f5, 0.45);
    fill.position.set(center.x - 40, center.y + 32, center.z + 45);
    fill.target.position.copy(center);
    this.group.add(fill, fill.target);
    this.lights.push(fill);
  }

  private addJumpPad(x: number, y: number, z: number, shaftHeight = 4.6, boostY = 15.2): void {
    this.addCylinder(x, y, z, 1.35, 1.55, 0.25, this.cyanVolMat, 18, false);
    this.addCylinder(x, y + shaftHeight * 0.5, z, 1.1, 1.45, shaftHeight, this.cyanShaftMat, 16, true);
    this.jumpPads.push({
      position: new THREE.Vector3(x, y + 0.08, z),
      boostY,
      radius: 1.75,
    });
  }

  public spawnPagePickup(pageId: number, pos: THREE.Vector3): void {
    if (this.pickups.some((p) => p.kind === 'page' && p.pageId === pageId)) return;
    const geo = this.trackGeo(new THREE.BoxGeometry(0.52, 0.68, 0.1));
    const mesh = new THREE.Mesh(geo, this.amberVolMat);
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.pickups.push({
      id: `gb_page_${pageId}`,
      kind: 'page',
      pageId,
      position: pos.clone(),
      mesh,
      collected: false,
    });
  }

  private addMedkit(id: string, pos: THREE.Vector3): void {
    const geo = this.trackGeo(new THREE.OctahedronGeometry(0.38, 0));
    const mesh = new THREE.Mesh(geo, this.greenVolMat);
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.pickups.push({
      id,
      kind: 'medkit',
      position: pos.clone(),
      mesh,
      collected: false,
    });
  }

  public openHoldingCell(silent = false): void {
    if (this.cellBroken) return;
    this.cellBroken = true;
    this.physicsRef?.removeTaggedCollider('gb_cell_door');
    for (const m of this.cellBarrierMeshes) m.visible = false;
    const item = this.interactables.find((i) => i.id === 'gb_cell_lock');
    if (item) item.active = false;
    if (!silent) this.callbacks.onCellBreakout?.();
  }

  public unlockNorthDoor(silent = false): void {
    if (this.northDoorOpen) return;
    this.northDoorOpen = true;
    this.physicsRef?.removeTaggedCollider('gb_north_door');
    if (this.northDoorMesh) this.northDoorMesh.visible = false;
    const item = this.interactables.find((i) => i.id === 'gb_north_console');
    if (item) item.active = false;
    if (!silent) this.callbacks.onNorthDoorOpen?.();
  }

  public unlockEscapePod(): void {
    this.escapeUnlocked = true;
    if (this.escapeBeaconMesh) {
      this.escapeBeaconMesh.material = this.greenVolMat;
    }
    const item = this.interactables.find((i) => i.id === 'gb_escape_shuttle');
    if (item) item.active = true;
  }

  public openAllDoors(): void {
    this.openHoldingCell(true);
    this.unlockNorthDoor(true);
  }

  // ===========================================================================
  // ACT 1: YUM YUM'S BAKERY GRAY-BOX (16m x 14m x 4.6m)
  // ===========================================================================
  private buildBakery(physics: PhysicsWorld): void {
    this.addStudioLights(new THREE.Vector3(0, 1.5, 0), 14, new THREE.Vector3(8, 15, 9));

    this.addBox(physics, 0, -0.25, 0, 16, 0.5, 14, this.floorMat, true);
    this.addBox(physics, 0, 2.3, -7, 16, 4.6, 0.5, this.wallMat, true, true);
    this.addBox(physics, -8, 2.3, 0, 0.5, 4.6, 14, this.wallMat, true, true);
    this.addBox(physics, 8, 2.3, 0, 0.5, 4.6, 14, this.wallMat, true, true);

    this.addBox(physics, 0, 0.65, 7, 16, 1.3, 0.5, this.wallMat, true, true);
    this.addBox(physics, 0, 4.0, 7, 16, 1.2, 0.5, this.wallMat, true, true);
    this.addBox(physics, 0, 2.4, 7, 15, 2.3, 0.12, this.glassMat, true, true);

    this.addBox(physics, -5.2, 4.6, 0, 5.6, 0.4, 14, this.ceilingMat, true, true);
    this.addBox(physics, 5.2, 4.6, 0, 5.6, 0.4, 14, this.ceilingMat, true, true);
    this.addBox(physics, 0, 4.6, -4.5, 4.8, 0.4, 5, this.ceilingMat, true, true);
    this.addBox(physics, 0, 4.6, 4.5, 4.8, 0.4, 5, this.ceilingMat, true, true);

    this.addCylinder(0, 3.0, -0.5, 1.45, 2.9, 5.8, this.cyanShaftMat, 20, true);
    this.addCylinder(0, 7.2, -0.5, 2.8, 5.4, 1.1, this.ceilingMat, 24, false);

    this.addBox(physics, 0, 0.48, -0.5, 6.2, 0.96, 1.8, this.coverMat, true, true);
    this.addBox(physics, 0, 1.0, -0.5, 6.5, 0.12, 2.0, this.catwalkMat, true, true);
    this.addBox(physics, 0, 3.45, -0.5, 3.2, 0.1, 0.9, this.ceilingMat, false, true);

    this.addBox(physics, -2.1, 1.11, -0.5, 0.9, 0.1, 0.65, this.amberVolMat, false, true);
    this.addCylinder(0, 1.28, -0.5, 0.36, 0.38, 0.42, this.amberVolMat, 16, false);
    for (let i = 0; i < 3; i++) {
      this.addCylinder(1.75 + i * 0.42, 1.14, -0.5 + (i % 2) * 0.22, 0.18, 0.16, 0.14, this.amberVolMat, 12, false);
    }

    this.addBox(physics, -4.2, 0.52, 3.6, 4.2, 1.04, 1.2, this.coverMat, true, true);
    this.addBox(physics, -4.2, 1.35, 3.6, 4.1, 0.65, 1.05, this.cyanVolMat, false, true);

    this.addBox(physics, 0, 1.3, -6.0, 3.2, 2.6, 1.7, this.coverMat, true, true);
    this.addBox(physics, 0, 3.55, -6.0, 1.2, 1.9, 1.0, this.ceilingMat, true, true);
    this.addBox(physics, 0, 1.25, -5.12, 1.5, 0.9, 0.25, this.amberVolMat, false, true);

    this.addBox(physics, -5.8, 0.5, -5.6, 2.2, 1.0, 1.2, this.coverMat, true, true);
    this.addBox(physics, -5.8, 1.25, -5.6, 0.48, 0.48, 0.34, this.amberVolMat, false, true);

    this.addBox(physics, 4.5, 0.5, -5.6, 2.0, 1.0, 1.2, this.coverMat, true, true);
    this.addBox(physics, 4.5, 1.12, -5.6, 0.48, 0.14, 0.62, this.amberVolMat, false, true);

    for (const [bx, bh, bz] of [
      [-8, 9, 16],
      [-2, 13, 18],
      [5, 10, 17],
      [11, 12, 16],
    ]) {
      this.addBox(physics, bx, bh * 0.5 - 0.5, bz, 4.8, bh, 4.5, this.wallMat, false, true);
    }
  }

  // ===========================================================================
  // ACTS 2-4: M.V. EPICUREAN — 6-ZONE HALO / DESTINY STRIKE (168m x 264m)
  // ===========================================================================
  private buildShipStrike(physics: PhysicsWorld): void {
    this.addStudioLights(new THREE.Vector3(0, 4, -110), 140, new THREE.Vector3(55, 85, -55));

    // =========================================================================
    // ZONE 1: DETENTION BLOCK & 2-TIER CELLBLOCK PIT (Z: +16 .. -26)
    // =========================================================================
    // Holding Cell #4 (X: -5..+5, Z: +6..+16, H: 4.5m)
    this.addBox(physics, 0, -0.25, 11, 10, 0.5, 10, this.floorMat, true);
    this.addBox(physics, 0, 4.5, 11, 10, 0.5, 10, this.ceilingMat, true, true);
    this.addBox(physics, 0, 2.25, 16, 10, 4.5, 0.6, this.wallMat, true, true);
    this.addBox(physics, 5, 2.25, 11, 0.6, 4.5, 10, this.wallMat, true, true);
    // West cell wall with Secret Vent Opening at Z = +9.5..+12.5 (3.0m wide x 2.15m tall!)
    this.addBox(physics, -5, 2.25, 7.75, 0.6, 4.5, 3.5, this.wallMat, true, true);
    this.addBox(physics, -5, 2.25, 14.25, 0.6, 4.5, 3.5, this.wallMat, true, true);
    this.addBox(physics, -5, 3.35, 11, 0.6, 2.3, 3.0, this.wallMat, true, true);
    this.addBox(physics, -5, 2.22, 11, 0.72, 0.16, 3.0, this.amberVolMat, false, true);

    // West Secret Flank Vent Alley (X: -13..-5, Z: +6..+13, H: 3.6m)
    this.addBox(physics, -9, -0.25, 9.5, 8, 0.5, 7, this.floorMat, true);
    this.addBox(physics, -9, 3.6, 9.5, 8, 0.4, 7, this.ceilingMat, true, true);
    this.addBox(physics, -13, 1.8, 9.5, 0.6, 3.6, 7, this.wallMat, true, true);
    this.addBox(physics, -9, 1.8, 13, 8, 3.6, 0.6, this.wallMat, true, true);

    // Holding Cell Laser Barrier at Z = +6 (solid until overloaded via [E] OR bypassed via West Vent!)
    const cellPane = this.addBox(physics, 0, 2.1, 6.0, 9.4, 4.2, 0.18, this.cyanVolMat, true, true, 'gb_cell_door');
    this.cellBarrierMeshes.push(cellPane);
    for (let bx = -3.6; bx <= 3.6; bx += 1.2) {
      this.cellBarrierMeshes.push(this.addCylinder(bx, 2.1, 6.0, 0.04, 0.04, 4.2, this.cyanVolMat, 8, false));
    }
    this.addBox(physics, 2.4, 1.35, 6.6, 0.55, 0.9, 0.35, this.amberVolMat, true, true);
    this.interactables.push({
      id: 'gb_cell_lock',
      label: 'OVERLOAD CELL FORCE-FIELD [E]',
      position: new THREE.Vector3(2.4, 1.35, 6.6),
      radius: 3.0,
      active: true,
      onInteract: () => this.openHoldingCell(),
    });

    // Main 2-Tier Cellblock Arena (X: -14..+14, Z: +6..-16, H: 8.0m)
    this.addBox(physics, 0, -0.25, -5, 28, 0.5, 22, this.floorMat, true);
    this.addBox(physics, 0, 8.0, -5, 28, 0.5, 22, this.ceilingMat, true, true);
    this.addBox(physics, -14, 4.0, -5, 0.6, 8.0, 22, this.wallMat, true, true);
    this.addBox(physics, 14, 4.0, -5, 0.6, 8.0, 22, this.wallMat, true, true);
    // South wall east of Holding Cell (+5..+14) and west lip (-14..-13)
    this.addBox(physics, 9.5, 4.0, 6, 9, 8.0, 0.6, this.wallMat, true, true);
    this.addBox(physics, 0, 6.25, 6, 10, 3.5, 0.6, this.wallMat, true, true);
    this.addBox(physics, -9, 5.8, 6, 8, 4.4, 0.6, this.wallMat, true, true);
    // North wall with 10m central Airlock portal (X: -5..+5)
    this.addBox(physics, -9.5, 4.0, -16, 9, 8.0, 0.6, this.wallMat, true, true);
    this.addBox(physics, 9.5, 4.0, -16, 9, 8.0, 0.6, this.wallMat, true, true);
    this.addBox(physics, 0, 6.3, -16, 10, 3.4, 0.6, this.wallMat, true, true);

    // Cellblock Evidence Cart, Cover Crates & Recipe Page #1 (East side cell)
    this.addBox(physics, -3.5, 0.5, 1.5, 1.8, 1.0, 1.2, this.coverMat, true, true);
    this.addBox(physics, 3.6, 0.7, -3.5, 2.2, 1.4, 1.8, this.coverMat, true, true);
    this.addBox(physics, -4.2, 0.7, -8.5, 2.4, 1.4, 1.8, this.coverMat, true, true);
    this.addBox(physics, 0, 0.65, -11.5, 4.2, 1.3, 1.2, this.coverMat, true, true);
    this.spawnPagePickup(1, new THREE.Vector3(10.5, 1.2, -3.5));

    // Upper Security Catwalk (Y = 3.8m) + West Ramp + East Jump Pad
    this.addBox(physics, 0, 3.8, -14, 28, 0.42, 4.0, this.catwalkMat, true, true);
    this.addBox(physics, -11.75, 3.8, -8, 4.5, 0.42, 8.0, this.catwalkMat, true, true);
    this.addBox(physics, 11.75, 3.8, -5.5, 4.5, 0.42, 13.0, this.catwalkMat, true, true);
    this.addSteppedRamp(physics, {
      axis: 'z',
      startCoord: 4.5,
      endCoord: -4.0,
      fixedCoord: -11.75,
      width: 3.6,
      yStart: 0,
      yEnd: 3.8,
    });
    this.addJumpPad(11.5, 0.12, 3.5, 5.2, 15.2);

    // Detention Exit Airlock Chokepoint (X: -5..+5, Z: -16..-26, H: 4.6m)
    this.addBox(physics, 0, -0.25, -21, 10, 0.5, 10, this.floorMat, true);
    this.addBox(physics, 0, 4.6, -21, 10, 0.5, 10, this.ceilingMat, true, true);
    this.addBox(physics, -5, 2.3, -21, 0.6, 4.6, 10, this.wallMat, true, true);
    this.addBox(physics, 5, 2.3, -21, 0.6, 4.6, 10, this.wallMat, true, true);

    // =========================================================================
    // ZONE 2: CRYO-CARGO CONVEYOR TRENCH (X: -18..+18, Z: -26..-82, H: 11.0m)
    // =========================================================================
    this.addBox(physics, 0, -0.25, -54, 36, 0.5, 56, this.floorMat, true);
    this.addBox(physics, 0, 11.0, -54, 36, 0.5, 56, this.ceilingMat, true, true);
    this.addBox(physics, -18, 5.5, -54, 0.7, 11.0, 56, this.wallMat, true, true);
    this.addBox(physics, 18, 5.5, -54, 0.7, 11.0, 56, this.wallMat, true, true);
    // South & North bulkhead walls with 10m central portals
    this.addBox(physics, -11.5, 5.5, -26, 13, 11.0, 0.7, this.wallMat, true, true);
    this.addBox(physics, 11.5, 5.5, -26, 13, 11.0, 0.7, this.wallMat, true, true);
    this.addBox(physics, 0, 7.8, -26, 10, 6.4, 0.7, this.wallMat, true, true);
    this.addBox(physics, -11.5, 5.5, -82, 13, 11.0, 0.7, this.wallMat, true, true);
    this.addBox(physics, 11.5, 5.5, -82, 13, 11.0, 0.7, this.wallMat, true, true);
    this.addBox(physics, 0, 8.2, -82, 10, 5.6, 0.7, this.wallMat, true, true);

    // Center Raised Conveyor Spine + Staggered Freight Shipping Containers
    this.addBox(physics, 0, 0.42, -53, 4.8, 0.85, 42, this.coverMat, true, true);
    for (const [cx, cz] of [
      [-8.5, -38],
      [8.5, -38],
      [-8.5, -50],
      [8.5, -50],
      [-8.5, -62],
      [8.5, -62],
    ]) {
      this.addBox(physics, cx, 1.15, cz, 3.2, 2.3, 5.4, this.coverMat, true, true);
    }
    // North Barricade Cover
    this.addBox(physics, 0, 0.85, -75, 8.4, 1.7, 1.6, this.coverMat, true, true);

    // Elevated West & East Crane Gantries (Y = 4.4m) + Mid-Trench Cross-Bridge (Z = -54)
    this.addBox(physics, -15.25, 4.4, -56, 5.5, 0.45, 40, this.catwalkMat, true, true);
    this.addBox(physics, 15.25, 4.4, -56, 5.5, 0.45, 40, this.catwalkMat, true, true);
    this.addBox(physics, 0, 4.4, -54, 25.0, 0.45, 5.0, this.catwalkMat, true, true);
    // Low cover rails on Cross-Bridge
    this.addBox(physics, -5.5, 5.2, -51.7, 3.6, 1.15, 0.35, this.coverMat, true, true);
    this.addBox(physics, 5.5, 5.2, -51.7, 3.6, 1.15, 0.35, this.coverMat, true, true);

    // West Gantry Ramp + East Gantry Jump Pad + Recipe Page #2 + Medkit
    this.addSteppedRamp(physics, {
      axis: 'z',
      startCoord: -27.5,
      endCoord: -36.0,
      fixedCoord: -15.25,
      width: 4.4,
      yStart: 0,
      yEnd: 4.4,
    });
    this.addJumpPad(15.0, 0.12, -31.5, 5.8, 16.0);
    this.spawnPagePickup(2, new THREE.Vector3(-15.5, 5.5, -72));
    this.addMedkit('gb_med_cargo', new THREE.Vector3(15.2, 5.3, -72));

    // =========================================================================
    // ZONE 3: 3-TIER CENTRAL CULINARY ATRIUM HUB (X: -22..+22, Z: -82..-126, H: 14m)
    // =========================================================================
    this.addBox(physics, 0, -0.25, -104, 44, 0.5, 44, this.floorMat, true);
    this.addBox(physics, -14, 14.0, -104, 16, 0.6, 44, this.ceilingMat, true, true);
    this.addBox(physics, 14, 14.0, -104, 16, 0.6, 44, this.ceilingMat, true, true);
    this.addBox(physics, 0, 14.0, -86, 12, 0.6, 8, this.ceilingMat, true, true);
    this.addBox(physics, 0, 14.0, -122, 12, 0.6, 8, this.ceilingMat, true, true);

    // West & East Atrium Walls with Main Wing Portals (Z = -99..-109) + Return Shortcuts (Z = -117..-125)
    for (const wx of [-22, 22]) {
      this.addBox(physics, wx, 7.0, -90.5, 0.7, 14.0, 17, this.wallMat, true, true);
      this.addBox(physics, wx, 7.0, -113, 0.7, 14.0, 8, this.wallMat, true, true);
      this.addBox(physics, wx, 7.0, -125.5, 0.7, 14.0, 1, this.wallMat, true, true);
      // Headers above portals
      this.addBox(physics, wx, 10.25, -104, 0.7, 7.5, 10, this.wallMat, true, true);
      if (wx < 0) {
        // West Cryo Return enters at Y = 0..4.2
        this.addBox(physics, wx, 9.1, -121, 0.7, 9.8, 8, this.wallMat, true, true);
      } else {
        // East High Return enters at Tier 2 Y = 4.2..8.6
        this.addBox(physics, wx, 2.1, -121, 0.7, 4.2, 8, this.wallMat, true, true);
        this.addBox(physics, wx, 11.3, -121, 0.7, 5.4, 8, this.wallMat, true, true);
      }
    }

    // North Atrium Wall (Z = -126) with 12m Blast Door Portal (X = -6..+6)
    this.addBox(physics, -14, 7.0, -126, 16, 14.0, 0.8, this.wallMat, true, true);
    this.addBox(physics, 14, 7.0, -126, 16, 14.0, 0.8, this.wallMat, true, true);
    this.addBox(physics, 0, 9.75, -126, 12, 8.5, 0.8, this.wallMat, true, true);

    // North Blast Door (solid until unlocked via 2 couplings OR manual override at console!)
    this.northDoorMesh = this.addBox(
      physics,
      0,
      2.75,
      -126,
      12.0,
      5.5,
      0.5,
      this.amberVolMat,
      true,
      true,
      'gb_north_door'
    );
    this.addBox(physics, 7.5, 0.9, -124.2, 1.0, 1.8, 0.7, this.coverMat, true, true);
    this.addBox(physics, 7.5, 1.55, -123.8, 0.55, 0.55, 0.16, this.amberVolMat, false, true);
    this.interactables.push({
      id: 'gb_north_console',
      label: 'ACTIVATE PROMENADE BLAST DOOR [E]',
      position: new THREE.Vector3(7.5, 1.4, -124.2),
      radius: 3.4,
      active: true,
      onInteract: () => this.unlockNorthDoor(),
    });

    // Central Holo-Donut Culinary Reactor Core + Ground Cover Barricades
    this.addBox(physics, 0, 0.7, -104, 8.0, 1.4, 8.0, this.coverMat, true, true);
    const donutGeo = this.trackGeo(new THREE.TorusGeometry(2.1, 0.72, 14, 28));
    const holoDonut = new THREE.Mesh(donutGeo, this.magentaVolMat);
    holoDonut.position.set(0, 4.2, -104);
    this.group.add(holoDonut);
    this.addCylinder(0, 7.0, -104, 0.55, 0.55, 13.5, this.cyanShaftMat, 14, true);
    for (const [bx, bz] of [
      [-11, -94],
      [11, -94],
      [-11, -114],
      [11, -114],
    ]) {
      this.addBox(physics, bx, 0.8, bz, 4.0, 1.6, 1.6, this.coverMat, true, true);
    }
    this.addMedkit('gb_med_atrium', new THREE.Vector3(0, 1.9, -99.5));

    // Tier 2 Mezzanine Ring (Y = 4.2m) + 4 Corner Jump Pads
    this.addBox(physics, -19.75, 4.2, -104, 4.5, 0.45, 44, this.catwalkMat, true, true);
    this.addBox(physics, 19.75, 4.2, -104, 4.5, 0.45, 44, this.catwalkMat, true, true);
    this.addBox(physics, 0, 4.2, -84.25, 35, 0.45, 4.5, this.catwalkMat, true, true);
    this.addBox(physics, 0, 4.2, -123.75, 35, 0.45, 4.5, this.catwalkMat, true, true);
    for (const [jx, jz] of [
      [-15.2, -88],
      [15.2, -88],
      [-15.2, -120],
      [15.2, -120],
    ]) {
      this.addJumpPad(jx, 0.12, jz, 5.2, 15.6);
    }

    // Tier 3 Upper Reactor Gantry (Y = 8.4m) + Tier-2 Jump Pads + Recipe Page #3
    this.addBox(physics, 0, 8.4, -104, 35.0, 0.45, 4.2, this.catwalkMat, true, true);
    this.addJumpPad(-19.5, 4.52, -97.5, 5.2, 15.6);
    this.addJumpPad(19.5, 4.52, -97.5, 5.2, 15.6);
    this.spawnPagePickup(3, new THREE.Vector3(0, 9.5, -104));

    // =========================================================================
    // ZONE 4A (WEST): MESS HALL, TEST KITCHEN, PANTRY VAULT & SUB-ZERO FREEZER
    // =========================================================================
    // 4A-1 Entry Corridor (X: -22..-38, Z: -98..-110, H: 6.5m)
    this.addBox(physics, -30, -0.25, -104, 16, 0.5, 12, this.floorMat, true);
    this.addBox(physics, -30, 6.5, -104, 16, 0.5, 12, this.ceilingMat, true, true);
    this.addBox(physics, -30, 3.25, -110, 16, 6.5, 0.6, this.wallMat, true, true);
    // North entry wall splits open at X = -26..-38 into the Cafeteria Overlook Ramp Bay (Z = -86..-98)
    this.addBox(physics, -24, 3.25, -98, 4, 6.5, 0.6, this.wallMat, true, true);
    this.addBox(physics, -32, -0.25, -92, 12, 0.5, 12, this.floorMat, true);
    this.addBox(physics, -32, 8.5, -92, 12, 0.5, 12, this.ceilingMat, true, true);
    this.addBox(physics, -26, 4.25, -92, 0.6, 8.5, 12, this.wallMat, true, true);
    this.addBox(physics, -32, 4.25, -86, 12, 8.5, 0.6, this.wallMat, true, true);

    // Ramp climbing East->West onto Cafeteria Overlook Balcony (Y = 3.8m)
    this.addSteppedRamp(physics, {
      axis: 'x',
      startCoord: -27.5,
      endCoord: -36.0,
      fixedCoord: -90.5,
      width: 4.5,
      yStart: 0,
      yEnd: 3.8,
    });
    this.addBox(physics, -42, 3.8, -89.5, 12, 0.45, 7.0, this.catwalkMat, true, true);

    // 4A-2 Test Kitchen Comedy Arena (X: -38..-68, Z: -86..-117, H: 8.5m)
    this.addBox(physics, -53, -0.25, -101.5, 30, 0.5, 31, this.floorMat, true);
    this.addBox(physics, -53, 8.5, -101.5, 30, 0.5, 31, this.ceilingMat, true, true);
    // South wall (divides Test Kitchen from Cryo Return Tunnel at Z = -117)
    this.addBox(physics, -53, 4.25, -117, 30, 8.5, 0.6, this.wallMat, true, true);
    // East wall south of entry corridor
    this.addBox(physics, -38, 4.25, -113.5, 0.6, 8.5, 7, this.wallMat, true, true);
    // North wall (Z = -86) with Secret Pantry Vent Opening at X = -57.6..-54.4 (3.2m wide x 2.15m tall!)
    this.addBox(physics, -46.2, 4.25, -86, 16.4, 8.5, 0.6, this.wallMat, true, true);
    this.addBox(physics, -62.8, 4.25, -86, 10.4, 8.5, 0.6, this.wallMat, true, true);
    this.addBox(physics, -56, 5.35, -86, 3.2, 6.3, 0.6, this.wallMat, true, true);
    this.addBox(physics, -56, 2.22, -86, 3.2, 0.16, 0.72, this.amberVolMat, false, true);
    // West wall (X = -68) with 8m Freezer portal at Z = -106..-114
    this.addBox(physics, -68, 4.25, -96, 0.6, 8.5, 20, this.wallMat, true, true);
    this.addBox(physics, -68, 4.25, -115.5, 0.6, 8.5, 3, this.wallMat, true, true);
    this.addBox(physics, -68, 6.5, -110, 0.6, 4.0, 8, this.wallMat, true, true);

    // Hidden Dry Goods Pantry Vault (X: -64..-48, Z: -76..-86, H: 4.5m) + Recipe Page #4
    this.addBox(physics, -56, -0.25, -81, 16, 0.5, 10, this.floorMat, true);
    this.addBox(physics, -56, 4.5, -81, 16, 0.5, 10, this.ceilingMat, true, true);
    this.addBox(physics, -56, 2.25, -76, 16, 4.5, 0.6, this.wallMat, true, true);
    this.addBox(physics, -64, 2.25, -81, 0.6, 4.5, 10, this.wallMat, true, true);
    this.addBox(physics, -48, 2.25, -81, 0.6, 4.5, 10, this.wallMat, true, true);
    this.spawnPagePickup(4, new THREE.Vector3(-56, 1.25, -80));

    // Test Kitchen Comedy Prep Islands (Speed-10 Stand Mixer, Rolling Pin, Microwave)
    this.addBox(physics, -54, 0.55, -104, 4.2, 1.1, 2.6, this.coverMat, true, true);
    this.addCylinder(-54, 1.48, -104, 0.36, 0.28, 0.7, this.magentaVolMat, 14, false);
    this.addBox(physics, -48, 0.55, -96, 3.2, 1.1, 1.8, this.coverMat, true, true);
    this.addBox(physics, -60, 0.55, -112, 3.2, 1.1, 1.8, this.coverMat, true, true);
    this.addBox(physics, -48, 0.55, -112, 3.2, 1.1, 1.8, this.coverMat, true, true);
    this.addMedkit('gb_med_mess', new THREE.Vector3(-48, 1.45, -112));

    // 4A-3 Sub-Zero Walk-In Cryo Freezer (X: -68..-84, Z: -94..-126, H: 7.0m)
    this.addBox(physics, -76, -0.25, -110, 16, 0.5, 32, this.floorMat, true);
    this.addBox(physics, -76, 7.0, -110, 16, 0.5, 32, this.ceilingMat, true, true);
    this.addBox(physics, -84, 3.5, -110, 0.7, 7.0, 32, this.wallMat, true, true);
    this.addBox(physics, -76, 3.5, -94, 16, 7.0, 0.7, this.wallMat, true, true);
    this.addBox(physics, -76, 3.5, -126, 16, 7.0, 0.7, this.wallMat, true, true);
    // Tall Hanging Frost-Rack Cover Fins
    this.addBox(physics, -76, 1.5, -103, 1.4, 3.0, 6.0, this.coverMat, true, true);
    this.addBox(physics, -76, 1.5, -115, 1.4, 3.0, 6.0, this.coverMat, true, true);
    this.spawnPagePickup(5, new THREE.Vector3(-80, 1.25, -98));

    // West Power Coupling Console (-78, 1.3, -121)
    this.addBox(physics, -78, 0.65, -121, 1.6, 1.3, 1.6, this.coverMat, true, true);
    this.westCouplingMesh = this.addCylinder(-78, 2.2, -121, 0.45, 0.45, 1.8, this.magentaVolMat, 14, false);
    this.interactables.push({
      id: 'gb_west_coupling',
      label: 'POWER WEST CRYO COUPLING [E]',
      position: new THREE.Vector3(-78, 1.5, -121),
      radius: 3.4,
      active: true,
      onInteract: () => {
        if (this.westCouplingActive) return;
        this.westCouplingActive = true;
        if (this.westCouplingMesh) this.westCouplingMesh.material = this.greenVolMat;
        const item = this.interactables.find((i) => i.id === 'gb_west_coupling');
        if (item) item.active = false;
        const total = (this.westCouplingActive ? 1 : 0) + (this.eastCouplingActive ? 1 : 0);
        this.callbacks.onCouplingActivated?.('west', total);
      },
    });

    // Zero-Backtrack Cryo Service Return Tunnel (X: -68..-22, Z: -117..-125, H: 4.2m)
    this.addBox(physics, -45, -0.25, -121, 46, 0.5, 8, this.floorMat, true);
    this.addBox(physics, -45, 4.2, -121, 46, 0.5, 8, this.ceilingMat, true, true);
    this.addBox(physics, -45, 2.1, -125, 46, 4.2, 0.6, this.wallMat, true, true);

    // =========================================================================
    // ZONE 4B (EAST): HYDROPONICS BIO-DOME CHASM & UPPER CONTROL DECK
    // =========================================================================
    // 4B-1 Entry Overlook (X: +22..+38, Z: -98..-110, Y: 0, H: 6.5m)
    this.addBox(physics, 30, -0.25, -104, 16, 0.5, 12, this.floorMat, true);
    this.addBox(physics, 30, 6.5, -104, 16, 0.5, 12, this.ceilingMat, true, true);
    this.addBox(physics, 30, 3.25, -98, 16, 6.5, 0.6, this.wallMat, true, true);
    this.addBox(physics, 30, 3.25, -110, 16, 6.5, 0.6, this.wallMat, true, true);

    // Descending Wide Ramp into Sunken Bio-Dome Basin (X: +35..+42, Y: 0 -> -2.0m)
    this.addSteppedRamp(physics, {
      axis: 'x',
      startCoord: 36.0,
      endCoord: 42.0,
      fixedCoord: -104,
      width: 7.5,
      yStart: 0,
      yEnd: -2.0,
    });

    // 4B-2 Sunken Bio-Dome Basin (X: +38..+70, Z: -86..-117, Floor Y = -2.0m, Ceiling Y = 12.5m)
    this.addBox(physics, 54, -2.25, -101.5, 32, 0.5, 31, this.floorMat, true);
    this.addBox(physics, 54, -1.86, -101.5, 31.2, 0.08, 30.2, this.cyanVolMat, false);
    this.addBox(physics, 54, 12.5, -101.5, 32, 0.6, 31, this.ceilingMat, true, true);
    this.addBox(physics, 54, 5.25, -86, 32, 14.5, 0.7, this.wallMat, true, true);
    this.addBox(physics, 54, 5.25, -117, 32, 14.5, 0.7, this.wallMat, true, true);
    // West basin walls flanking entry portal
    this.addBox(physics, 38, 5.25, -92, 0.7, 14.5, 12, this.wallMat, true, true);
    this.addBox(physics, 38, 5.25, -113.5, 0.7, 14.5, 7, this.wallMat, true, true);
    this.addBox(physics, 38, 9.5, -104, 0.7, 6.0, 12, this.wallMat, true, true);
    // East under-deck support wall (below Y = 6.0m Control Deck)
    this.addBox(physics, 70, 2.0, -101.5, 0.8, 8.0, 31, this.wallMat, true, true);

    // 6 Bioluminescent Spice Vats + Northern Sunken Island with Recipe Page #6
    for (const [vx, vz] of [
      [46, -93],
      [46, -111],
      [55, -104],
      [64, -93],
      [64, -111],
      [55, -91],
    ]) {
      this.addBox(physics, vx, -1.3, vz, 2.4, 1.4, 2.4, this.coverMat, true, true);
      this.addCylinder(vx, 0.7, vz, 0.82, 0.82, 2.8, this.cyanVolMat, 14, false);
    }
    this.addBox(physics, 56, -1.55, -114, 4.4, 0.9, 4.0, this.catwalkMat, true, true);
    this.spawnPagePickup(6, new THREE.Vector3(56, -0.5, -114));

    // Mid-Tier Suspended Chasm Bridges (Y = 2.2m) + Basin Jump Pads
    this.addBox(physics, 55, 2.2, -104, 24, 0.45, 4.6, this.catwalkMat, true, true);
    this.addBox(physics, 55, 2.2, -102, 4.6, 0.45, 24, this.catwalkMat, true, true);
    this.addJumpPad(41.5, -1.88, -104, 5.8, 16.4);
    this.addJumpPad(66.5, -1.88, -104, 5.8, 16.4);
    this.addMedkit('gb_med_hydro', new THREE.Vector3(55, 3.0, -104));

    // 4B-3 Upper Irrigation Control Deck (X: +68..+84, Z: -88..-125, Floor Y = 6.0m, Ceiling Y = 12.5m)
    this.addBox(physics, 76, 5.75, -106.5, 16, 0.5, 37, this.catwalkMat, true, true);
    this.addBox(physics, 76, 12.5, -106.5, 16, 0.6, 37, this.ceilingMat, true, true);
    this.addBox(physics, 84, 9.25, -106.5, 0.7, 7.0, 37, this.wallMat, true, true);
    this.addBox(physics, 76, 9.25, -88, 16, 7.0, 0.7, this.wallMat, true, true);
    this.addBox(physics, 76, 9.25, -125, 16, 7.0, 0.7, this.wallMat, true, true);
    // Mid-bridge Jump Pads launching onto Upper Control Deck (Y = 6.0m)
    this.addJumpPad(63.5, 2.45, -96, 5.2, 15.8);
    this.addJumpPad(63.5, 2.45, -112, 5.2, 15.8);

    // East Power Coupling Console (78, 7.3, -114)
    this.addBox(physics, 78, 6.65, -114, 1.6, 1.3, 1.6, this.coverMat, true, true);
    this.eastCouplingMesh = this.addCylinder(78, 8.2, -114, 0.45, 0.45, 1.8, this.magentaVolMat, 14, false);
    this.interactables.push({
      id: 'gb_east_coupling',
      label: 'POWER EAST HYDROPONICS COUPLING [E]',
      position: new THREE.Vector3(78, 7.5, -114),
      radius: 3.4,
      active: true,
      onInteract: () => {
        if (this.eastCouplingActive) return;
        this.eastCouplingActive = true;
        if (this.eastCouplingMesh) this.eastCouplingMesh.material = this.greenVolMat;
        const item = this.interactables.find((i) => i.id === 'gb_east_coupling');
        if (item) item.active = false;
        const total = (this.westCouplingActive ? 1 : 0) + (this.eastCouplingActive ? 1 : 0);
        this.callbacks.onCouplingActivated?.('east', total);
      },
    });

    // Zero-Backtrack High Return Walkway (X: +22..+68, Z: -117..-125, Y = 4.2m -> Atrium Tier 2!)
    this.addSteppedRamp(physics, {
      axis: 'x',
      startCoord: 68.0,
      endCoord: 61.5,
      fixedCoord: -121,
      width: 7.4,
      yStart: 6.0,
      yEnd: 4.2,
    });
    this.addBox(physics, 42, 4.0, -121, 40, 0.45, 8, this.catwalkMat, true, true);
    this.addBox(physics, 45, 8.6, -121, 46, 0.5, 8, this.ceilingMat, true, true);
    this.addBox(physics, 45, 6.4, -125, 46, 4.6, 0.6, this.wallMat, true, true);

    // =========================================================================
    // ZONE 5: ORBITAL VIEWING PROMENADE GAUNTLET (X: -16..+16, Z: -126..-184)
    // Stepped Climb: Y=0.0m -> Y=1.5m -> Y=3.0m with panoramic space windows!
    // =========================================================================
    // South Plaza (Z: -126..-142, Y = 0.0)
    this.addBox(physics, 0, -0.25, -134, 32, 0.5, 16, this.floorMat, true);
    // Mid-Promenade (Z: -142..-164, Y = 1.5, ramped from -142..-150)
    this.addSteppedRamp(physics, {
      axis: 'z',
      startCoord: -142,
      endCoord: -150,
      fixedCoord: 0,
      width: 18,
      yStart: 0.0,
      yEnd: 1.5,
    });
    this.addBox(physics, 0, 1.25, -157, 32, 0.5, 14, this.floorMat, true);
    this.addBox(physics, -12.5, 0.5, -146, 7, 1.5, 8, this.coverMat, true, true);
    this.addBox(physics, 12.5, 0.5, -146, 7, 1.5, 8, this.coverMat, true, true);
    // Upper Airlock Terrace (Z: -164..-184, Y = 3.0, ramped from -164..-172)
    this.addSteppedRamp(physics, {
      axis: 'z',
      startCoord: -164,
      endCoord: -172,
      fixedCoord: 0,
      width: 18,
      yStart: 1.5,
      yEnd: 3.0,
    });
    this.addBox(physics, 0, 2.75, -178, 32, 0.5, 12, this.floorMat, true);
    this.addBox(physics, -12.5, 2.0, -168, 7, 1.5, 8, this.coverMat, true, true);
    this.addBox(physics, 12.5, 2.0, -168, 7, 1.5, 8, this.coverMat, true, true);

    // Ceiling & Panoramic Space Window Walls (X = +-16)
    this.addBox(physics, 0, 12.0, -155, 32, 0.6, 58, this.ceilingMat, true, true);
    for (const sx of [-16, 16]) {
      this.addBox(physics, sx, 2.0, -155, 0.7, 4.0, 58, this.wallMat, true, true);
      this.addBox(physics, sx, 10.5, -155, 0.7, 3.0, 58, this.wallMat, true, true);
      this.addBox(physics, sx, 6.5, -155, 0.25, 5.2, 58, this.glassMat, true, true);
    }
    // North Promenade Bulkhead (Z = -184) with 12m Grand Bridge Portal
    this.addBox(physics, -11, 7.5, -184, 10, 9.0, 0.8, this.wallMat, true, true);
    this.addBox(physics, 11, 7.5, -184, 10, 9.0, 0.8, this.wallMat, true, true);
    this.addBox(physics, 0, 10.2, -184, 12, 3.8, 0.8, this.wallMat, true, true);

    // Cover Shields + Elevated Sniper Alcoves (Y = 4.5m) + Pre-Boss Armory Medkit
    this.addBox(physics, -7.5, 0.75, -136, 4.6, 1.5, 1.4, this.coverMat, true, true);
    this.addBox(physics, 7.5, 0.75, -136, 4.6, 1.5, 1.4, this.coverMat, true, true);
    this.addBox(physics, -6.5, 2.25, -157, 4.6, 1.5, 1.4, this.coverMat, true, true);
    this.addBox(physics, 6.5, 2.25, -157, 4.6, 1.5, 1.4, this.coverMat, true, true);
    this.addBox(physics, -13.5, 4.5, -159, 5.0, 0.45, 14, this.catwalkMat, true, true);
    this.addBox(physics, 13.5, 4.5, -159, 5.0, 0.45, 14, this.catwalkMat, true, true);
    this.addMedkit('gb_med_promenade', new THREE.Vector3(-11.5, 3.85, -178));

    // =========================================================================
    // ZONE 6: 2-STORY GRAND GALLEY BRIDGE SANCTUM & ESCAPE HANGAR (Z: -184..-248)
    // Base Floor Y = 3.0m, Wraparound U-Catwalks Y = 7.4m, Ceiling Y = 15.0m
    // =========================================================================
    this.addBox(physics, 0, 2.75, -210, 48, 0.5, 52, this.floorMat, true);
    this.addBox(physics, 0, 15.0, -210, 48, 0.6, 52, this.ceilingMat, true, true);
    this.addBox(physics, -24, 9.0, -210, 0.8, 12.0, 52, this.wallMat, true, true);
    this.addBox(physics, 24, 9.0, -210, 0.8, 12.0, 52, this.wallMat, true, true);
    // South Bridge walls flanking the Zone 5 entry (X = -24..-16 and +16..+24)
    this.addBox(physics, -20, 9.0, -184, 8, 12.0, 0.8, this.wallMat, true, true);
    this.addBox(physics, 20, 9.0, -184, 8, 12.0, 0.8, this.wallMat, true, true);

    // Panoramic Bridge Space Viewport (Z = -236, X = -24..+12) + Giant Ringed Planet
    this.addBox(physics, -6, 9.0, -236, 36, 12.0, 0.4, this.glassMat, true, true);
    const planetGeo = this.trackGeo(new THREE.SphereGeometry(34, 28, 24));
    const planet = new THREE.Mesh(planetGeo, this.wallMat);
    planet.position.set(-14, 24, -310);
    const ringMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbfc6d1,
        roughness: 0.75,
        metalness: 0.16,
        side: THREE.DoubleSide,
        map: null,
        normalMap: null,
        roughnessMap: null,
      })
    );
    const ringGeo = this.trackGeo(new THREE.RingGeometry(42, 64, 48));
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.42;
    ring.rotation.y = 0.25;
    ring.position.copy(planet.position);
    this.group.add(planet, ring);

    // Center Mirror Runway Volume + 6 Tactical Cover Pillars + Side Medkits
    this.addBox(physics, 0, 3.04, -206, 9.0, 0.06, 38, this.cyanVolMat, false, true);
    for (const [px, pz] of [
      [-10, -196],
      [10, -196],
      [-10, -210],
      [10, -210],
      [-10, -224],
      [10, -224],
    ]) {
      this.addBox(physics, px, 5.2, pz, 2.5, 4.4, 2.5, this.coverMat, true, true);
    }
    this.addMedkit('gb_med_bridge_w', new THREE.Vector3(-21, 3.85, -208));
    this.addMedkit('gb_med_bridge_e', new THREE.Vector3(21, 3.85, -208));

    // Wraparound Upper U-Catwalks (Y = 7.4m) + 4 Anti-Grav Jump Pads
    this.addBox(physics, -19.5, 7.4, -209, 4.5, 0.45, 34, this.catwalkMat, true, true);
    this.addBox(physics, 19.5, 7.4, -209, 4.5, 0.45, 34, this.catwalkMat, true, true);
    this.addBox(physics, 0, 7.4, -192, 34.5, 0.45, 4.2, this.catwalkMat, true, true);
    for (const [jx, jz] of [
      [-19.5, -188],
      [19.5, -188],
      [-19.5, -230],
      [19.5, -230],
    ]) {
      this.addJumpPad(jx, 3.12, jz, 6.2, 16.6);
    }

    // Executive Chef Boss Dais (0, 3.45, -230)
    this.addBox(physics, 0, 3.45, -230, 12, 0.9, 7, this.catwalkMat, true, true);

    // Rear NE Escape Shuttle Hangar Bay (X: +12..+24, Z: -236..-248, Y = 3.0m)
    this.addBox(physics, 18, 2.75, -242, 12, 0.5, 12, this.floorMat, true);
    this.addBox(physics, 18, 10.0, -242, 12, 0.5, 12, this.ceilingMat, true, true);
    this.addBox(physics, 12, 6.5, -242, 0.6, 7.0, 12, this.wallMat, true, true);
    this.addBox(physics, 24, 6.5, -242, 0.6, 7.0, 12, this.wallMat, true, true);
    this.addBox(physics, 18, 6.5, -248, 12, 7.0, 0.6, this.wallMat, true, true);

    const shuttleGeo = this.trackGeo(new THREE.CapsuleGeometry(1.6, 2.4, 8, 16));
    const shuttle = new THREE.Mesh(shuttleGeo, this.catwalkMat);
    shuttle.position.set(18, 5.3, -242);
    shuttle.castShadow = true;
    shuttle.receiveShadow = true;
    this.group.add(shuttle);
    physics.addStaticBox(18, 5.3, -242, 3.2, 4.6, 3.2);
    this.escapeBeaconMesh = this.addBox(physics, 18, 4.1, -239.2, 1.5, 2.2, 1.0, this.amberVolMat, false, true);
    this.interactables.push({
      id: 'gb_escape_shuttle',
      label: 'BOARD ESCAPE SHUTTLE & FINISH STRIKE [E]',
      position: new THREE.Vector3(18, 4.1, -239.2),
      radius: 3.6,
      active: false,
      onInteract: () => this.callbacks.onEscapeShip?.(),
    });
  }

  public update(dt: number, playerPos: THREE.Vector3): { jumpPadBoost: number } {
    this.animTime += dt;

    // Spin floating pickups & check auto-collection
    for (const p of this.pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += dt * 2.2;
      p.mesh.position.y = p.position.y + Math.sin(this.animTime * 3.2 + p.position.x) * 0.12;
      const dist = playerPos.clone().add(new THREE.Vector3(0, 0.9, 0)).distanceTo(p.position);
      if (dist < 1.85) {
        p.collected = true;
        p.mesh.visible = false;
        if (p.kind === 'page' && p.pageId !== undefined) {
          this.callbacks.onPickupPage?.(p.pageId);
        } else if (p.kind === 'medkit') {
          this.callbacks.onPickupMedkit?.();
        }
      }
    }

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
