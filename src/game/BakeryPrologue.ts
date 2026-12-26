import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { ModelFactory } from './ModelFactory';
import { createStandMixer, createBrickHearthOven, createRecipePedestal } from './HeroProps';

let cachedFlourDustTex: THREE.CanvasTexture | null = null;
let cachedTownhouseTex: THREE.CanvasTexture | null = null;
let cachedRainGlassTex: THREE.CanvasTexture | null = null;

function getFlourDustTex(): THREE.CanvasTexture {
  if (cachedFlourDustTex) return cachedFlourDustTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  const blobs = [
    [128, 128, 112, 0.62],
    [92, 112, 68, 0.45],
    [164, 142, 64, 0.42],
    [118, 166, 56, 0.36],
  ];
  for (const [bx, by, br, ba] of blobs) {
    const g = ctx.createRadialGradient(bx, by, 6, bx, by, br);
    g.addColorStop(0, `rgba(255, 250, 240, ${ba})`);
    g.addColorStop(0.55, `rgba(248, 240, 224, ${ba * 0.45})`);
    g.addColorStop(1, 'rgba(248, 240, 224, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  // Fine powdery specks
  for (let i = 0; i < 240; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = ((i * 37) % 108) + 8;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    ctx.fillStyle = `rgba(255, 252, 244, ${0.15 + (i % 5) * 0.08})`;
    ctx.fillRect(x, y, 2, 2);
  }
  cachedFlourDustTex = new THREE.CanvasTexture(c);
  cachedFlourDustTex.colorSpace = THREE.SRGBColorSpace;
  return cachedFlourDustTex;
}

function getTownhouseFacadeTex(): THREE.CanvasTexture {
  if (cachedTownhouseTex) return cachedTownhouseTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Weathered twilight brick facade
  ctx.fillStyle = '#312b38';
  ctx.fillRect(0, 0, 512, 512);
  const brickTones = ['#3d2f3a', '#48343d', '#332934', '#4d383f'];
  for (let row = 0; row < 32; row++) {
    const y = row * 16;
    const off = (row % 2) * 16;
    for (let x = -16; x < 512; x += 32) {
      ctx.fillStyle = brickTones[(row * 7 + Math.abs(x)) % brickTones.length];
      ctx.fillRect(x + off + 1, y + 1, 30, 14);
    }
  }
  // Stone roofline cornice + horizontal stringcourses
  ctx.fillStyle = '#21222e';
  ctx.fillRect(0, 0, 512, 26);
  ctx.fillStyle = '#4c4959';
  ctx.fillRect(0, 26, 512, 8);
  ctx.fillRect(0, 360, 512, 10);

  // Recessed townhouse windows with dark stone lintels, sills & soft interior glow
  const cols = [52, 206, 360];
  const rows = [62, 210];
  for (let ri = 0; ri < rows.length; ri++) {
    for (let ci = 0; ci < cols.length; ci++) {
      const wx = cols[ci];
      const wy = rows[ri];
      const warm = (ri + ci) % 3 !== 1;
      // Stone lintel & sill
      ctx.fillStyle = '#4e4c5c';
      ctx.fillRect(wx - 8, wy - 12, 114, 12);
      ctx.fillRect(wx - 6, wy + 112, 110, 10);
      // Dark recess frame
      ctx.fillStyle = '#151822';
      ctx.fillRect(wx, wy, 98, 112);
      // Interior window pane gradient
      const g = ctx.createLinearGradient(wx, wy, wx, wy + 112);
      if (warm) {
        g.addColorStop(0, '#4a3d35');
        g.addColorStop(0.55, '#c98e46');
        g.addColorStop(1, '#f4c678');
      } else {
        g.addColorStop(0, '#2a3d52');
        g.addColorStop(0.65, '#4c7194');
        g.addColorStop(1, '#6893b8');
      }
      ctx.fillStyle = g;
      ctx.fillRect(wx + 6, wy + 6, 86, 100);
      // Sash crossbars
      ctx.fillStyle = '#1a1e29';
      ctx.fillRect(wx + 47, wy + 6, 4, 100);
      ctx.fillRect(wx + 6, wy + 52, 86, 5);
    }
  }
  // Ground-floor bakery/café storefront awning + warm shop window
  ctx.fillStyle = '#193b33';
  ctx.fillRect(16, 376, 480, 44);
  ctx.fillStyle = '#255246';
  for (let ax = 16; ax < 496; ax += 40) {
    ctx.fillRect(ax, 376, 20, 44);
  }
  const shopG = ctx.createLinearGradient(0, 422, 0, 504);
  shopG.addColorStop(0, '#966b38');
  shopG.addColorStop(1, '#e6b267');
  ctx.fillStyle = shopG;
  ctx.fillRect(36, 424, 440, 76);
  ctx.strokeStyle = '#181a24';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 424, 440, 76);

  cachedTownhouseTex = new THREE.CanvasTexture(c);
  cachedTownhouseTex.colorSpace = THREE.SRGBColorSpace;
  return cachedTownhouseTex;
}

function getRainGlassTex(): THREE.CanvasTexture {
  if (cachedRainGlassTex) return cachedRainGlassTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);
  // Subtle rainy twilight tint
  ctx.fillStyle = 'rgba(115, 165, 215, 0.14)';
  ctx.fillRect(0, 0, 256, 512);
  // Vertical sliding rain streaks & droplets
  for (let i = 0; i < 68; i++) {
    const x = ((i * 53) % 244) + 6;
    const y = (i * 89) % 470;
    const h = 24 + (i % 5) * 16;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(185, 225, 255, 0.0)');
    g.addColorStop(0.75, 'rgba(205, 235, 255, 0.28)');
    g.addColorStop(1, 'rgba(235, 248, 255, 0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 2, h);
    ctx.beginPath();
    ctx.arc(x + 1, y + h, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  cachedRainGlassTex = new THREE.CanvasTexture(c);
  cachedRainGlassTex.wrapS = THREE.RepeatWrapping;
  cachedRainGlassTex.wrapT = THREE.RepeatWrapping;
  cachedRainGlassTex.repeat.set(4, 1);
  cachedRainGlassTex.colorSpace = THREE.SRGBColorSpace;
  return cachedRainGlassTex;
}

export interface Interactable {
  id: string;
  label: string;
  position: THREE.Vector3;
  radius: number;
  active: boolean;
  mesh?: THREE.Object3D;
  onInteract: () => void;
}

export interface BakeryStageCallbacks {
  onSubtitle: (speaker: string, text: string, duration?: number) => void;
  onObjective: (title: string, waypoint?: THREE.Vector3, waypointLabel?: string) => void;
  onToast: (msg: string) => void;
  onUnlockTool: (tool: 'frosting' | 'torch') => void;
  onBakingSuccess: () => void;
  onAbductionStart: () => void;
  onAbductionComplete: () => void;
}

/**
 * ACT 1: YUM YUM'S BAKERY (PROLOGUE + ABDUCTION SEQUENCE)
 * Warm Spider-Verse artisan bakery where the player completes 3 quick interactive baking batches
 * (Cookies in Oven -> Pipe Frosting onto Velvet Cake -> Torch Crème Brûlée),
 * triggering a dramatic alien invasion & tractor-beam abduction!
 */
export class BakeryPrologue {
  public group = new THREE.Group();
  public interactables: Interactable[] = [];
  public stage: 'cookies_mix' | 'cookies_oven' | 'cake_frost' | 'brulee_torch' | 'abduction' | 'done' = 'cookies_mix';

  public cakeMesh!: THREE.Group;
  public cakeDollops = 0;
  public bruleeMeshes: THREE.Mesh[] = [];
  public bruleeTorched = [false, false, false];

  private ovenLight!: THREE.PointLight;
  private warmLights: THREE.PointLight[] = [];
  private lights: THREE.Light[] = [];
  private bakeryMirror: Reflector | null = null;
  private tractorBeams: THREE.Mesh[] = [];
  private floatingProps: THREE.Object3D[] = [];
  private alienSilhouettes: THREE.Group[] = [];
  private saucerGroup!: THREE.Group;
  private cookieTrayOnCounter!: THREE.Group;
  private cookieTrayInOven!: THREE.Group;
  private animatedShaderMats: THREE.ShaderMaterial[] = [];

  // Articulated Hero Props
  private standMixerProp: ReturnType<typeof createStandMixer> | null = null;
  private brickOvenProp: ReturnType<typeof createBrickHearthOven> | null = null;
  private recipePedestalProp: ReturnType<typeof createRecipePedestal> | null = null;
  private ovenDoorTargetAngle = 2.15;

  // Third-Person Human Chef Avatar (shadows + mirror reflection)
  private chefAvatar: ReturnType<typeof ModelFactory.createChefBodyModel> | null = null;
  private prevPlayerPos = new THREE.Vector3();
  private hasPrevPlayerPos = false;
  private chefStridePhase = 0;

  private abductionTimer = 0;
  private abductionTriggered = false;
  private animTime = 0;

  private callbacks: BakeryStageCallbacks;

  constructor(callbacks: BakeryStageCallbacks) {
    this.callbacks = callbacks;
  }

  public dispose(): void {
    if (this.bakeryMirror) {
      this.bakeryMirror.dispose();
      this.bakeryMirror = null;
    }

    for (const l of this.lights) {
      const dir = l as THREE.DirectionalLight;
      if (dir.shadow?.map) {
        dir.shadow.map.dispose();
        dir.shadow.map = null;
      }
      l.dispose();
    }
    this.lights = [];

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
          if (m && !disposedMats.has(m)) {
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

    this.interactables = [];
    this.warmLights = [];
    this.tractorBeams = [];
    this.floatingProps = [];
    this.alienSilhouettes = [];
    this.bruleeMeshes = [];
    this.animatedShaderMats = [];
    this.standMixerProp = null;
    this.brickOvenProp = null;
    this.recipePedestalProp = null;
    this.chefAvatar = null;
    this.hasPrevPlayerPos = false;
  }

  public build(scene: THREE.Scene, physics: PhysicsWorld): void {
    this.dispose();

    this.bruleeTorched = [false, false, false];
    this.cakeDollops = 0;
    this.stage = 'cookies_mix';
    this.abductionTimer = 0;
    this.abductionTriggered = false;
    this.ovenDoorTargetAngle = 2.15;
    this.animTime = 0;
    this.chefStridePhase = 0;

    const addBox = (
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      mat: THREE.Material,
      solid = true,
      outline = false
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      if (outline) addInkOutline(m, 1.025);
      this.group.add(m);
      if (solid) physics.addStaticBox(x, y, z, sx, sy, sz);
      return m;
    };

    // Room Shell (16m wide x 14m deep x 4.6m tall) — Procedural PBR + Normal + Roughness + Crevice AO
    const tilePbr = ProceduralPBR.bakeryTile(7, 6);
    const floorMat = createStylizedMaterial({
      map: tilePbr.map,
      normalMap: tilePbr.normalMap,
      normalScale: 1.15,
      roughnessMap: tilePbr.roughnessMap,
      rimColor: 0xffc77d,
      rimStrength: 0.12,
    });
    addBox(0, -0.25, 0, 16, 0.5, 14, floorMat, true);

    const wallPbr = ProceduralPBR.bakeryWallpaper(5, 2);
    const wallMat = createStylizedMaterial({
      map: wallPbr.map,
      normalMap: wallPbr.normalMap,
      normalScale: 0.75,
      roughnessMap: wallPbr.roughnessMap,
      rimColor: 0xffb36b,
      rimStrength: 0.14,
    });
    const brickPbr = ProceduralPBR.brickWall(4, 2);
    const brickMat = createStylizedMaterial({
      map: brickPbr.map,
      normalMap: brickPbr.normalMap,
      normalScale: 1.35,
      roughnessMap: brickPbr.roughnessMap,
      rimColor: 0xff8c42,
      rimStrength: 0.24,
    });
    const ceilingMat = createStylizedMaterial({
      color: 0x3b2621,
      roughness: 0.8,
      rimColor: 0xffb36b,
    });

    // Back brick wall (z = -7), exposed red brick side walls with warm walnut wainscoting, and tall brick-framed storefront!
    addBox(0, 2.3, -7, 16, 4.6, 0.5, brickMat, true);
    addBox(-8, 2.3, 0, 0.5, 4.6, 14, brickMat, true);
    addBox(8, 2.3, 0, 0.5, 4.6, 14, brickMat, true);
    // Warm walnut wainscoting + chair rail along lower perimeter walls
    addBox(-7.72, 0.56, 0, 0.08, 1.12, 13.8, wallMat, false);
    addBox(7.72, 0.56, 0, 0.08, 1.12, 13.8, wallMat, false);
    // Front wall lower exposed brick + tall mullioned storefront windows (concept-matched!)
    addBox(0, 0.55, 7, 16, 1.1, 0.5, brickMat, true);
    addBox(0, 4.15, 7, 16, 0.9, 0.5, brickMat, true);
    const mullionMat = createStylizedMaterial({ color: 0x1b2028, roughness: 0.45, metalness: 0.58, rimColor: 0x6ea8d6, rimStrength: 0.3 });
    for (const mx of [-7.2, -3.6, 0, 3.6, 7.2]) {
      addBox(mx, 2.4, 6.95, 0.16, 2.7, 0.24, mullionMat, false);
    }
    addBox(0, 1.12, 6.95, 15.2, 0.14, 0.26, mullionMat, false);
    addBox(0, 3.68, 6.95, 15.2, 0.14, 0.26, mullionMat, false);
    // Dark stained ceiling timber beams for cozy artisan loft depth
    for (const bz of [-4.6, -2.0, 2.0, 4.8]) {
      addBox(0, 4.35, bz, 15.6, 0.22, 0.24, ceilingMat, false);
    }
    const rainGlassTex = getRainGlassTex();
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x8eb8e0,
      map: rainGlassTex,
      transparent: true,
      opacity: 0.32,
      roughness: 0.08,
      metalness: 0.14,
      depthWrite: false,
    });
    addBox(0, 2.4, 7, 15, 2.55, 0.1, glassMat, true);

    // Ceiling with skylight cutout framing
    addBox(-5.2, 4.6, 0, 5.6, 0.4, 14, ceilingMat, true);
    addBox(5.2, 4.6, 0, 5.6, 0.4, 14, ceilingMat, true);
    addBox(0, 4.6, -4.5, 4.8, 0.4, 5, ceilingMat, true);
    addBox(0, 4.6, 4.5, 4.8, 0.4, 5, ceilingMat, true);

    // Warm Wooden Prep Counters & Dark Walnut Paneled Cabinetry (concept-matched!)
    const woodPbr = ProceduralPBR.woodCounter(3, 1);
    const woodMat = createStylizedMaterial({
      map: woodPbr.map,
      normalMap: woodPbr.normalMap,
      normalScale: 1.05,
      roughnessMap: woodPbr.roughnessMap,
      rimColor: 0xffcf77,
      rimStrength: 0.2,
    });
    const baseCabinetMat = createStylizedMaterial({
      color: 0x462b1c,
      roughness: 0.54,
      metalness: 0.08,
      rimColor: 0xffc072,
      rimStrength: 0.18,
    });
    const cabinetTrimMat = createStylizedMaterial({
      color: 0x331d12,
      roughness: 0.62,
      rimColor: 0xffb35c,
      rimStrength: 0.15,
    });
    const brassMat = createStylizedMaterial({
      color: 0xc9963a,
      roughness: 0.28,
      metalness: 0.78,
      rimColor: 0xffe4a8,
    });
    const steelMat = createStylizedMaterial({
      color: 0xc2cbd6,
      roughness: 0.24,
      metalness: 0.82,
      rimColor: 0xe6f2ff,
    });

    // Center Butcher-Block Prep Island with Paneled Walnut Drawers & Brass Pulls!
    addBox(0, 0.48, -0.5, 6.2, 0.96, 1.8, baseCabinetMat, true);
    addBox(0, 1.0, -0.5, 6.5, 0.12, 2.0, woodMat, true, true);
    for (const faceZ of [0.41, -1.41]) {
      for (const dx of [-2.2, -0.74, 0.74, 2.2]) {
        // Recessed cabinet door panel + upper drawer + brass handle
        addBox(dx, 0.36, faceZ, 1.24, 0.56, 0.04, cabinetTrimMat, false);
        addBox(dx, 0.78, faceZ, 1.24, 0.18, 0.04, cabinetTrimMat, false);
        addBox(dx, 0.78, faceZ + (faceZ > 0 ? 0.035 : -0.035), 0.26, 0.035, 0.035, brassMat, false);
        addBox(dx, 0.42, faceZ + (faceZ > 0 ? 0.035 : -0.035), 0.04, 0.18, 0.035, brassMat, false);
      }
    }

    // Island Tabletop Bakery Props (Feathered Flour Dust + Stainless Mixing Bowls + Whisks + Rolling Pin!)
    const flourPatchMat = new THREE.MeshStandardMaterial({
      map: getFlourDustTex(),
      roughness: 0.96,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    for (const [fx, fz, fr, rot] of [
      [-1.55, -0.45, 0.95, 0.4],
      [-2.15, -0.52, 1.1, 1.8],
      [0.95, -0.52, 0.75, 2.6],
    ]) {
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(fr * 2, fr * 1.65), flourPatchMat);
      fp.rotation.x = -Math.PI / 2;
      fp.rotation.z = rot;
      fp.position.set(fx, 1.066, fz);
      this.group.add(fp);
    }
    for (const [bx, bz, sc] of [[-1.05, -0.72, 1.0], [1.02, -0.25, 0.88]]) {
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.24 * sc, 16, 12, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), steelMat);
      bowl.position.set(bx, 1.2 * sc, bz);
      addInkOutline(bowl, 1.04);
      const batter = new THREE.Mesh(new THREE.CircleGeometry(0.2 * sc, 14), createStylizedMaterial({ color: 0xf5dfb3, roughness: 0.38 }));
      batter.rotation.x = -Math.PI / 2;
      batter.position.set(bx, 1.17 * sc, bz);
      const whiskHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.32, 8), steelMat);
      whiskHandle.position.set(bx + 0.1, 1.3 * sc, bz);
      whiskHandle.rotation.z = -0.62;
      this.group.add(bowl, batter, whiskHandle);
    }
    const islandPin = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.42, 12), woodMat);
    islandPin.rotation.z = Math.PI / 2;
    islandPin.rotation.y = 0.25;
    islandPin.position.set(-1.32, 1.1, 0.05);
    addInkOutline(islandPin, 1.05);
    this.group.add(islandPin);

    // Window Café Counter Bar & Wooden Barstools along Storefront Window (Z = +6.15, concept-matched!)
    addBox(3.4, 1.05, 6.2, 6.2, 0.1, 0.72, woodMat, true, true);
    for (const sx of [1.4, 3.4, 5.4]) {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.07, 14), woodMat);
      seat.position.set(sx, 0.72, 5.45);
      addInkOutline(seat, 1.04);
      this.group.add(seat);
      for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.72, 8), cabinetTrimMat);
        leg.position.set(sx + lx, 0.36, 5.45 + lz);
        this.group.add(leg);
      }
    }

    // Back Brick Wall Shelves Stocked with Flour Jars + Commercial Stainless Speed Rack!
    for (const sx of [-4.5, 4.4]) {
      for (const sy of [2.15, 2.95]) {
        addBox(sx, sy, -6.52, 2.8, 0.08, 0.46, woodMat, false, true);
        for (let j = -1; j <= 1; j++) {
          const jar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10),
            createStylizedMaterial({ color: j === 0 ? 0xf2e4c9 : 0xd6b086, roughness: 0.3, rimColor: 0xffe0a3 })
          );
          jar.position.set(sx + j * 0.72, sy + 0.17, -6.5);
          addInkOutline(jar, 1.04);
          const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 10), brassMat);
          lid.position.y = 0.14;
          jar.add(lid);
          this.group.add(jar);
        }
      }
    }
    // Tall Sheet-Pan Speed Rack left of Brick Hearth Oven (x = -2.65, z = -6.1)
    for (const [px, pz] of [[-3.1, -6.4], [-2.2, -6.4], [-3.1, -5.8], [-2.2, -5.8]]) {
      addBox(px, 1.05, pz, 0.045, 2.1, 0.045, steelMat, false);
    }
    for (let ty = 0.45; ty <= 1.9; ty += 0.28) {
      addBox(-2.65, ty, -6.1, 0.85, 0.03, 0.56, steelMat, false);
    }

    // Pastry Display Counter near front window — stocked with 3D croissants, donuts, macarons!
    addBox(-4.2, 0.52, 3.6, 4.2, 1.04, 1.2, baseCabinetMat, true);
    addBox(-4.2, 1.04, 3.6, 4.3, 0.08, 1.28, woodMat, false, true);
    addBox(-4.2, 1.38, 3.6, 4.1, 0.65, 1.05, glassMat, false);
    const pastries = ModelFactory.createPastryAssortment();
    pastries.position.set(-4.2, 1.09, 3.6);
    this.group.add(pastries);

    // Hanging Copper Pots & Pans Rack over the central island!
    const panRack = ModelFactory.createCopperPanRack();
    panRack.position.set(0, 3.45, -0.5);
    this.group.add(panRack);

    // Subtle Volumetric Warm Skylight Shaft (animated FBM dust glow — keeps brick oven sharp & vibrant!)
    const shaft = ModelFactory.createVolumetricShaft(1.5, 3.3, 4.6, 0xffe4ad, 0.055);
    shaft.position.set(0, 2.3, -0.5);
    this.group.add(shaft);
    if (shaft.userData.animatedShaderMat) {
      this.animatedShaderMats.push(shaft.userData.animatedShaderMat);
    }

    // Real-Time Planar Reflection on Polished Marble Bakery Showroom Floor Strip
    // Wrap onBeforeRender so the Chef's headGroup is visible in mirror reflections without blocking FP camera!
    const bakeryMirror = new Reflector(new THREE.PlaneGeometry(7.2, 3.2), {
      clipBias: 0.003,
      textureWidth: 256,
      textureHeight: 256,
      color: 0x5c4a3e,
    });
    bakeryMirror.rotation.x = -Math.PI / 2;
    bakeryMirror.position.set(0, 0.006, 2.6);
    const origMirrorBeforeRender = bakeryMirror.onBeforeRender;
    bakeryMirror.onBeforeRender = (renderer, scn, cam, geometry, material, group) => {
      if (this.chefAvatar) {
        this.chefAvatar.headGroup.visible = true;
      }
      try {
        origMirrorBeforeRender.call(bakeryMirror, renderer, scn, cam, geometry, material, group);
      } finally {
        if (this.chefAvatar) {
          this.chefAvatar.headGroup.visible = false;
        }
      }
    };
    this.bakeryMirror = bakeryMirror;

    const mirrorTint = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 3.2),
      new THREE.MeshStandardMaterial({
        map: tilePbr.map,
        normalMap: tilePbr.normalMap,
        roughness: 0.18,
        transparent: true,
        opacity: 0.72,
      })
    );
    mirrorTint.rotation.x = -Math.PI / 2;
    mirrorTint.position.set(0, 0.011, 2.6);
    mirrorTint.receiveShadow = true;
    this.group.add(bakeryMirror, mirrorTint);

    const flourDust = ModelFactory.createAmbientParticles(
      140,
      new THREE.Vector3(-7, 0.5, -6),
      new THREE.Vector3(7, 4.2, 6),
      [0xfff6e5, 0xffd27d, 0xff9ec7],
      0.075
    );
    this.group.add(flourDust);

    // Rainy Twilight City Streetscape + Detailed Brick Townhouses + Wet Asphalt + Streetlamp + Alien Saucer!
    const streetMat = new THREE.MeshStandardMaterial({
      color: 0x161d29,
      roughness: 0.16,
      metalness: 0.38,
    });
    const wetStreet = new THREE.Mesh(new THREE.PlaneGeometry(36, 22), streetMat);
    wetStreet.rotation.x = -Math.PI / 2;
    wetStreet.position.set(0, -0.02, 17);
    this.group.add(wetStreet);

    // Purple-cyan reflection pool on wet asphalt right under the hovering saucer
    const saucerStreetGlow = new THREE.Mesh(
      new THREE.CircleGeometry(3.6, 24),
      new THREE.MeshBasicMaterial({ color: 0xa45eff, transparent: true, opacity: 0.28, depthWrite: false })
    );
    saucerStreetGlow.rotation.x = -Math.PI / 2;
    saucerStreetGlow.position.set(2.2, 0.01, 15.2);
    this.group.add(saucerStreetGlow);

    const townhouseTex = getTownhouseFacadeTex();
    const buildingFrontMat = createStylizedMaterial({
      map: townhouseTex,
      roughness: 0.72,
      rimColor: 0x6288b5,
      rimStrength: 0.32,
    });
    const buildingSideMat = createStylizedMaterial({ color: 0x222330, roughness: 0.82, rimColor: 0x52769e, rimStrength: 0.25 });
    const bldMats = [buildingSideMat, buildingSideMat, buildingSideMat, buildingSideMat, buildingSideMat, buildingFrontMat];
    for (const [bx, bw, bh, bz] of [
      [-8.2, 5.2, 10.5, 19.5],
      [-2.4, 5.0, 12.2, 20.5],
      [3.8, 5.2, 11.0, 21.0],
      [9.8, 5.4, 12.5, 19.8],
    ]) {
      const bld = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 4.8), bldMats);
      bld.position.set(bx, bh * 0.5 - 0.2, bz);
      addInkOutline(bld, 1.015);
      // Roof cornice ledge
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, 0.35, 5.1), buildingSideMat);
      cornice.position.set(0, bh * 0.5, 0);
      bld.add(cornice);
      this.group.add(bld);
    }

    // Classic Rainy Streetlamp outside the right window pane
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8), mullionMat);
    lampPost.position.set(4.8, 2.2, 12.8);
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), mullionMat);
    lampArm.position.set(4.35, 4.35, 12.8);
    const lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe4b2 }));
    lampGlow.position.set(3.95, 4.22, 12.8);
    this.group.add(lampPost, lampArm, lampGlow);

    // Ominous Violet-Cyan Alien Saucer Visible Hovering Down the Rainy Twilight Street (Act 1 concept art!)
    const streetSaucer = new THREE.Group();
    streetSaucer.position.set(2.2, 3.25, 15.4);
    streetSaucer.scale.setScalar(0.76);
    const saucerHullMat = createStylizedMaterial({
      color: 0x2c3650,
      metalness: 0.78,
      roughness: 0.24,
      rimColor: 0xb66bff,
      rimStrength: 0.9,
    });
    const sLowerDisk = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 1.25, 0.32, 24), saucerHullMat);
    sLowerDisk.position.y = -0.14;
    const sUpperDisk = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.38, 0.38, 24), saucerHullMat);
    sUpperDisk.position.y = 0.16;
    const sDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.98, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshBasicMaterial({ color: 0x62f6ff })
    );
    sDome.position.y = 0.28;
    const sRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.075, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xc86bff })
    );
    sRing.rotation.x = Math.PI / 2;
    // 10 glowing perimeter porthole lights around saucer rim
    const rimLightMat = new THREE.MeshBasicMaterial({ color: 0xf08cff });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), rimLightMat);
      orb.position.set(Math.cos(a) * 1.98, 0.05, Math.sin(a) * 1.98);
      streetSaucer.add(orb);
    }
    const sCore = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.52, 0.12, 16), new THREE.MeshBasicMaterial({ color: 0x9cfaff }));
    sCore.position.y = -0.3;
    const sBeamOuter = ModelFactory.createVolumetricShaft(0.75, 2.5, 6.2, 0xb86bff, 0.24);
    sBeamOuter.position.y = -3.35;
    const sBeamCore = ModelFactory.createVolumetricShaft(0.32, 1.05, 6.0, 0x70f8ff, 0.2);
    sBeamCore.position.y = -3.25;
    if (sBeamOuter.userData.animatedShaderMat) this.animatedShaderMats.push(sBeamOuter.userData.animatedShaderMat);
    if (sBeamCore.userData.animatedShaderMat) this.animatedShaderMats.push(sBeamCore.userData.animatedShaderMat);
    streetSaucer.add(sLowerDisk, sUpperDisk, sDome, sRing, sCore, sBeamOuter, sBeamCore);
    this.group.add(streetSaucer);

    // Cool Rainy Twilight Fill Streaming Gently Through the Storefront Glass!
    const twilightFill = new THREE.PointLight(0x5288c9, 3.6, 14, 1.5);
    twilightFill.position.set(1.5, 2.8, 5.6);
    this.group.add(twilightFill);
    this.lights.push(twilightFill);

    // Chalkboard Menu on Left Wall
    const chalk = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.5),
      new THREE.MeshBasicMaterial({ map: ProceduralTextures.bakeryChalkboard() })
    );
    chalk.position.set(-7.7, 2.4, -1.2);
    chalk.rotation.y = Math.PI / 2;
    this.group.add(chalk);

    // =========================================================================
    // HERO PROP #1: ARTICULATED BRICK HEARTH OVEN (0, 0, -6.0)
    // =========================================================================
    this.brickOvenProp = createBrickHearthOven();
    this.brickOvenProp.group.position.set(0, 0, -6.0);
    this.brickOvenProp.group.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh && m.material !== this.brickOvenProp!.emberLightMat) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    this.group.add(this.brickOvenProp.group);
    physics.addStaticBox(0, 1.3, -6.0, 3.2, 2.6, 1.7);
    physics.addStaticBox(0, 3.3, -5.42, 0.7, 1.6, 0.7);

    this.ovenLight = new THREE.PointLight(0xff7d29, 6.2, 13, 1.55);
    this.ovenLight.position.set(0, 1.45, -4.5);
    this.group.add(this.ovenLight);
    this.lights.push(this.ovenLight);

    // Station 1: Galaxy Cookie Dough Prep (Left side of center island: x = -2.1, z = -0.5)
    this.cookieTrayOnCounter = this.createCookieTray(false);
    this.cookieTrayOnCounter.position.set(-2.1, 1.1, -0.5);
    this.group.add(this.cookieTrayOnCounter);
    this.floatingProps.push(this.cookieTrayOnCounter);

    this.cookieTrayInOven = this.createCookieTray(true);
    this.cookieTrayInOven.position.set(0, 1.25, -5.2);
    this.cookieTrayInOven.visible = false;
    this.group.add(this.cookieTrayInOven);

    // Station 2: Triple-Tier Velvet Cake Turntable (Center of island: x = 0, z = -0.5)
    this.cakeMesh = this.createVelvetCake();
    this.cakeMesh.position.set(0, 1.08, -0.5);
    this.group.add(this.cakeMesh);
    this.floatingProps.push(this.cakeMesh);

    // Station 3: Crème Brûlée Ramekins (Right side of island: x = 2.1, z = -0.5)
    for (let i = 0; i < 3; i++) {
      const ram = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.16, 0.14, 14),
        createStylizedMaterial({ color: 0xfff3d4, rimColor: 0xffae2b })
      );
      ram.position.set(1.75 + i * 0.42, 1.13, -0.5 + (i % 2) * 0.22);
      addInkOutline(ram, 1.05);
      const custard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155, 0.155, 0.03, 14),
        createStylizedMaterial({ color: 0xffe8a3, roughness: 0.4, rimColor: 0xffc857 })
      );
      custard.position.y = 0.07;
      custard.userData.bruleeIdx = i;
      ram.add(custard);
      this.group.add(ram);
      this.bruleeMeshes.push(custard);
      this.floatingProps.push(ram);
    }

    // =========================================================================
    // HERO PROP #2: CHERRY-RED STAND MIXER (-5.8, 1.06, -5.6)
    // =========================================================================
    addBox(-5.8, 0.5, -5.6, 2.2, 1.0, 1.2, woodMat, true);
    this.standMixerProp = createStandMixer(false);
    this.standMixerProp.group.position.set(-5.8, 1.06, -5.6);
    this.standMixerProp.group.rotation.y = 0.35;
    this.group.add(this.standMixerProp.group);
    this.floatingProps.push(this.standMixerProp.group);

    // =========================================================================
    // HERO PROP #3: RECIPE BOOK & PEDESTAL (4.5, 1.0, -5.6)
    // =========================================================================
    addBox(4.5, 0.5, -5.6, 2.0, 1.0, 1.2, woodMat, true);
    this.recipePedestalProp = createRecipePedestal(0, 0x2cf4e6);
    this.recipePedestalProp.group.position.set(4.5, 1.0, -5.6);
    this.recipePedestalProp.group.rotation.y = -0.3;
    this.group.add(this.recipePedestalProp.group);
    this.floatingProps.push(this.recipePedestalProp.group);

    // =========================================================================
    // THIRD-PERSON HUMAN CHEF AVATAR (Shadows + Mirror Reflection)
    // =========================================================================
    this.chefAvatar = ModelFactory.createChefBodyModel();
    this.chefAvatar.headGroup.visible = false;
    this.chefAvatar.group.visible = false;
    this.group.add(this.chefAvatar.group);

    // Cozy Brass-Domed Hanging Pendant Lamps on Dark Rods (warm pools of golden light against rich cozy shadows!)
    const bulbPositions = [
      [-2.8, 3.65, -0.8],
      [2.8, 3.65, -0.8],
      [-3.2, 3.65, 3.4],
    ];
    for (const [lx, ly, lz] of bulbPositions) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.95, 8), mullionMat);
      rod.position.set(lx, ly + 0.52, lz);
      const lamp = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.24, 16, 1, true),
        createStylizedMaterial({ color: 0xb8812d, metalness: 0.72, roughness: 0.3, side: THREE.DoubleSide })
      );
      lamp.position.set(lx, ly, lz);
      addInkOutline(lamp, 1.04);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe4a3 }));
      bulb.position.set(lx, ly - 0.08, lz);
      this.group.add(rod, lamp, bulb);
      const pt = new THREE.PointLight(0xffc978, 5.2, 12.5, 1.65);
      pt.position.set(lx, ly - 0.35, lz);
      this.group.add(pt);
      this.warmLights.push(pt);
      this.lights.push(pt);
    }

    // Moody Pre-Dawn Bakery Contrast: Low Ambient Hemisphere + Warm Hearth/Pendant Pools + Soft Directional Shadows!
    const hemi = new THREE.HemisphereLight(0xd4b28a, 0x261612, 0.28);
    this.group.add(hemi);
    this.lights.push(hemi);

    const sun = new THREE.DirectionalLight(0xffc47e, 0.92);
    sun.position.set(4.5, 8.5, 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1.0;
    sun.shadow.camera.far = 26.0;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3.5;
    this.group.add(sun);
    this.lights.push(sun);

    // Hidden Abduction Saucer & Tractor Beams (activated after Batch 3!)
    this.buildAbductionAssets();

    // Register Interactive Baking Stations
    this.interactables.push(
      {
        id: 'bake_cookies_prep',
        label: 'Scoop Galaxy Chocolate Chip Cookies',
        position: new THREE.Vector3(-2.1, 1.15, -0.5),
        radius: 2.5,
        active: true,
        onInteract: () => this.handleCookieMix(),
      },
      {
        id: 'bake_cookies_oven',
        label: 'Slide Cookies into Brick Oven',
        position: new THREE.Vector3(0, 1.25, -4.8),
        radius: 2.8,
        active: false,
        onInteract: () => this.handleCookieOven(),
      },
      {
        id: 'bake_cake_start',
        label: 'Grab Piping Bag & Frost Velvet Cake',
        position: new THREE.Vector3(0, 1.35, -0.5),
        radius: 2.6,
        active: false,
        onInteract: () => this.handleCakeStart(),
      },
      {
        id: 'bake_brulee_start',
        label: 'Grab Crème Brûlée Torch & Caramelize',
        position: new THREE.Vector3(2.1, 1.2, -0.5),
        radius: 2.6,
        active: false,
        onInteract: () => this.handleBruleeStart(),
      }
    );

    scene.add(this.group);

    this.callbacks.onSubtitle(
      'CHEF',
      'Morning rush at Yum Yum’s! Let’s knock out three quick batches before opening the doors.',
      5.5
    );
    this.callbacks.onObjective(
      'Batch 1/3: Scoop Galaxy Cookies at the prep island [E]',
      new THREE.Vector3(-2.1, 1.5, -0.5),
      'COOKIE DOUGH'
    );
  }

  private createCookieTray(baked: boolean): THREE.Group {
    const g = new THREE.Group();
    // Concept-matched criss-cross stainless wire cooling rack with corner feet!
    const wireMat = createStylizedMaterial({ color: 0x8e99a8, metalness: 0.84, roughness: 0.26, rimColor: 0xe6f0fa });
    const frameW = 0.94;
    const frameD = 0.68;
    // Outer wire perimeter
    for (const fz of [-frameD / 2, frameD / 2]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, frameW, 8), wireMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 0.032, fz);
      g.add(bar);
    }
    for (const fx of [-frameW / 2, frameW / 2]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, frameD, 8), wireMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(fx, 0.032, 0);
      g.add(bar);
    }
    // Criss-cross wire grid bars
    for (let i = -4; i <= 4; i++) {
      const wBar = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, frameD, 6), wireMat);
      wBar.rotation.x = Math.PI / 2;
      wBar.position.set(i * 0.105, 0.03, 0);
      g.add(wBar);
    }
    for (let j = -2; j <= 2; j++) {
      const lBar = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, frameW, 6), wireMat);
      lBar.rotation.z = Math.PI / 2;
      lBar.position.set(0, 0.026, j * 0.13);
      g.add(lBar);
    }
    // 4 tiny wire rack feet
    for (const [fx, fz] of [[-0.42, -0.3], [0.42, -0.3], [-0.42, 0.3], [0.42, 0.3]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6), wireMat);
      foot.position.set(fx, 0.015, fz);
      g.add(foot);
    }

    const doughMat = createStylizedMaterial({
      color: baked ? 0xc77d38 : 0xdca766,
      emissive: baked ? 0x6b2f08 : 0x000000,
      emissiveIntensity: baked ? 0.35 : 0,
      roughness: 0.72,
      rimColor: 0xffd27d,
    });
    const chipMat = createStylizedMaterial({ color: 0x2b1610, roughness: 0.42 });

    // 9 plump golden-brown chocolate chip cookies with multiple chips each!
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const cookie = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 8), doughMat);
        cookie.scale.set(1.0, 0.34, 1.0);
        cookie.position.set(-0.28 + c * 0.28, 0.056, -0.2 + r * 0.2);
        addInkOutline(cookie, 1.045);
        for (const [cx, cz] of [[-0.045, -0.025], [0.04, -0.035], [0.008, 0.015], [-0.035, 0.045], [0.05, 0.035]]) {
          const chip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), chipMat);
          chip.scale.set(1, 2.2, 1);
          chip.position.set(cx, 0.082, cz);
          cookie.add(chip);
        }
        g.add(cookie);
      }
    }
    return g;
  }

  private createVelvetCake(): THREE.Group {
    const g = new THREE.Group();
    // Concept-matched sculpted white porcelain cake pedestal (LatheGeometry!)
    const porcelainMat = createStylizedMaterial({
      color: 0xf4f0e8,
      roughness: 0.22,
      metalness: 0.08,
      rimColor: 0xffe8c2,
    });
    const standPts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.17, 0),
      new THREE.Vector2(0.15, 0.035),
      new THREE.Vector2(0.055, 0.065),
      new THREE.Vector2(0.045, 0.145),
      new THREE.Vector2(0.075, 0.175),
      new THREE.Vector2(0.41, 0.205),
      new THREE.Vector2(0.43, 0.235),
      new THREE.Vector2(0.39, 0.24),
      new THREE.Vector2(0.001, 0.235),
    ];
    const stand = new THREE.Mesh(new THREE.LatheGeometry(standPts, 24), porcelainMat);
    addInkOutline(stand, 1.025);
    g.add(stand);

    // Concept-matched pastel-pink buttercream frosted 2-tier cake with piped pearls, swags & rosettes!
    const pinkFrostingMat = createStylizedMaterial({
      color: 0xf28db4,
      roughness: 0.42,
      rimColor: 0xffd1e6,
      sssColor: 0xff6e9e,
      sssStrength: 0.38,
    });
    const trimFrostingMat = createStylizedMaterial({
      color: 0xffb3d2,
      roughness: 0.36,
      rimColor: 0xffffff,
      sssColor: 0xff8ab8,
      sssStrength: 0.3,
    });

    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.355, 0.24, 24), pinkFrostingMat);
    tier1.position.y = 0.355;
    addInkOutline(tier1, 1.025);
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.245, 0.2, 22), pinkFrostingMat);
    tier2.position.y = 0.575;
    addInkOutline(tier2, 1.025);
    g.add(tier1, tier2);

    // Piped buttercream pearl bead borders around base of Tier 1 & Tier 2
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const bead1 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 7), trimFrostingMat);
      bead1.position.set(Math.cos(a) * 0.355, 0.255, Math.sin(a) * 0.355);
      g.add(bead1);
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const bead2 = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 7), trimFrostingMat);
      bead2.position.set(Math.cos(a) * 0.245, 0.49, Math.sin(a) * 0.245);
      g.add(bead2);
    }
    // Piped rosettes around top rim of Tier 1 & Tier 2 + scalloped side garland swags!
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const ros1 = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.05, 8), trimFrostingMat);
      ros1.position.set(Math.cos(a) * 0.315, 0.495, Math.sin(a) * 0.315);
      const ros2 = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.048, 8), trimFrostingMat);
      ros2.position.set(Math.cos(a) * 0.2, 0.695, Math.sin(a) * 0.2);
      g.add(ros1, ros2);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const swag = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 6, 12, Math.PI), trimFrostingMat);
      swag.position.set(Math.cos(a) * 0.355, 0.42, Math.sin(a) * 0.355);
      swag.rotation.y = -a + Math.PI / 2;
      swag.rotation.z = Math.PI;
      g.add(swag);
    }

    g.userData.isBakeryCake = true;
    return g;
  }

  private buildAbductionAssets(): void {
    // Giant alien tractor beam shafts crashing down through the skylight
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x3ef3ff,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    });
    const centerBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.6, 10, 18, 1, true), beamMat);
    centerBeam.position.set(0, 4.2, -0.5);
    centerBeam.visible = false;
    this.group.add(centerBeam);
    this.tractorBeams.push(centerBeam);

    // Alien Saucer hovering above skylight
    this.saucerGroup = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 6.2, 1.3, 24),
      createStylizedMaterial({ color: 0x26294a, emissive: 0x7b4dff, emissiveIntensity: 0.6, rimColor: 0x2cf4e6 })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.8, 0.22, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x7dff5b })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.4;
    this.saucerGroup.add(disc, ring);
    this.saucerGroup.position.set(0, 9.5, -0.5);
    this.saucerGroup.visible = false;
    this.group.add(this.saucerGroup);

    // Creepy-funny alien silhouettes pressing faces against the front window
    for (const sx of [-2.4, 2.2]) {
      const ag = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 0.85, 6, 12),
        createStylizedMaterial({ color: 0x1e3832, emissive: 0x2cf4e6, emissiveIntensity: 0.25 })
      );
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: 0x7dff5b }));
      eyeL.position.set(-0.11, 0.42, -0.28);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.11;
      ag.add(body, eyeL, eyeR);
      ag.position.set(sx, 1.9, 7.65);
      ag.visible = false;
      this.group.add(ag);
      this.alienSilhouettes.push(ag);
    }
  }

  private handleCookieMix(): void {
    this.stage = 'cookies_oven';
    this.ovenDoorTargetAngle = 1.62;
    this.setInteractable('bake_cookies_prep', false);
    this.setInteractable('bake_cookies_oven', true);
    this.cookieTrayOnCounter.visible = false;
    this.callbacks.onBakingSuccess();
    this.callbacks.onToast('DOUGH SCOOPED! TO THE BRICK OVEN!');
    this.callbacks.onObjective(
      'Batch 1/3: Slide cookies into the Brick Oven [E]',
      new THREE.Vector3(0, 1.5, -5.2),
      'BRICK OVEN'
    );
  }

  private handleCookieOven(): void {
    this.stage = 'cake_frost';
    this.ovenDoorTargetAngle = 0.18;
    this.setInteractable('bake_cookies_oven', false);
    this.setInteractable('bake_cake_start', true);
    this.cookieTrayInOven.visible = true;
    this.callbacks.onBakingSuccess();
    this.callbacks.onToast('DING! GALAXY COOKIES PERFECTED!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Smells like pure heaven! Next up: grab the Piping Bag and frost the Triple-Tier Velvet Cake.',
      5
    );
    this.callbacks.onObjective(
      'Batch 2/3: Grab Piping Bag at the Velvet Cake [E]',
      new THREE.Vector3(0, 1.6, -0.5),
      'VELVET CAKE'
    );
  }

  private handleCakeStart(): void {
    this.setInteractable('bake_cake_start', false);
    this.callbacks.onUnlockTool('frosting');
    this.callbacks.onToast('PIPING BAG EQUIPPED! SHOOT FROSTING ONTO THE CAKE!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Aim at the Velvet Cake and fire 4 frosting swirls onto it! (Left-Click / FIRE)',
      5.5
    );
    this.callbacks.onObjective(
      'Batch 2/3: Pipe 4 Frosting Swirls onto the Velvet Cake (0/4)',
      new THREE.Vector3(0, 1.65, -0.5),
      'FROST CAKE'
    );
  }

  public onCakeHit(hitPoint: THREE.Vector3): void {
    if (this.stage !== 'cake_frost') return;
    const dollop = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.14, 10),
      createStylizedMaterial({
        color: this.cakeDollops % 2 === 0 ? 0xff5da2 : 0x57f2e5,
        emissive: 0x3b0b22,
        emissiveIntensity: 0.25,
        rimColor: 0xffffff,
      })
    );
    addInkOutline(dollop, 1.05);
    const localPos = this.cakeMesh.worldToLocal(hitPoint.clone());
    dollop.position.copy(localPos);
    this.cakeMesh.add(dollop);

    this.cakeDollops++;
    this.callbacks.onBakingSuccess();
    this.callbacks.onObjective(
      `Batch 2/3: Pipe Frosting Swirls onto the Velvet Cake (${Math.min(4, this.cakeDollops)}/4)`,
      new THREE.Vector3(0, 1.65, -0.5),
      'FROST CAKE'
    );

    if (this.cakeDollops >= 4) {
      this.stage = 'brulee_torch';
      this.setInteractable('bake_brulee_start', true);
      this.callbacks.onToast('VELVET CAKE DECORATED! GORGEOUS!');
      this.callbacks.onSubtitle(
        'CHEF',
        'Flawless swirls! One last batch — grab the Crème Brûlée Torch on the right side of the island.',
        5
      );
      this.callbacks.onObjective(
        'Batch 3/3: Grab Crème Brûlée Torch [E]',
        new THREE.Vector3(2.1, 1.5, -0.5),
        'CRÈME BRÛLÉE'
      );
    }
  }

  private handleBruleeStart(): void {
    this.setInteractable('bake_brulee_start', false);
    this.callbacks.onUnlockTool('torch');
    this.callbacks.onToast('CRÈME BRÛLÉE TORCH EQUIPPED! TORCH THE 3 RAMEKINS!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Fire the torch at the 3 Crème Brûlée ramekins until they caramelize golden-amber!',
      5.5
    );
    this.callbacks.onObjective(
      'Batch 3/3: Caramelize the 3 Crème Brûlée Ramekins (0/3)',
      new THREE.Vector3(2.1, 1.4, -0.5),
      'TORCH BRÛLÉE'
    );
  }

  public onBruleeHit(idx: number): void {
    if (this.stage !== 'brulee_torch' || this.bruleeTorched[idx]) return;
    this.bruleeTorched[idx] = true;
    const custard = this.bruleeMeshes[idx];
    if (custard) {
      const mat = custard.material as THREE.MeshStandardMaterial;
      mat.color.setHex(0xb85814);
      mat.emissive.setHex(0xff7b1c);
      mat.emissiveIntensity = 0.5;
    }
    const doneCount = this.bruleeTorched.filter(Boolean).length;
    this.callbacks.onBakingSuccess();
    this.callbacks.onObjective(
      `Batch 3/3: Caramelize Crème Brûlée Ramekins (${doneCount}/3)`,
      new THREE.Vector3(2.1, 1.4, -0.5),
      'TORCH BRÛLÉE'
    );

    if (doneCount >= 3) {
      this.triggerAbduction();
    }
  }

  private triggerAbduction(): void {
    if (this.abductionTriggered) return;
    this.abductionTriggered = true;
    this.stage = 'abduction';
    this.abductionTimer = 0;

    for (const b of this.tractorBeams) b.visible = true;
    this.saucerGroup.visible = true;
    for (const a of this.alienSilhouettes) a.visible = true;

    this.callbacks.onAbductionStart();
    this.callbacks.onToast('WAIT... WHAT IS THAT NOISE?!');
    this.callbacks.onObjective('DEFEND YUM YUM’S BAKERY?!');
    this.callbacks.onSubtitle(
      'ALIEN TRANSMISSION',
      '<< SCANNERS LOCKED! THIS EARTHLING IS THE GREATEST BAKER IN THE GALAXY! SEIZE THE RECIPE BOOK AND STAND MIXER! >>',
      5.5
    );
  }

  private setInteractable(id: string, active: boolean): void {
    const found = this.interactables.find((i) => i.id === id);
    if (found) found.active = active;
  }

  public update(dt: number, playerPos?: THREE.Vector3, playerYaw?: number): { liftFactor: number; flashWhite: number } {
    this.animTime += dt;

    // Animate volumetric skylight FBM fog wisps & gentle scrolling rain on storefront glass
    for (const mat of this.animatedShaderMats) {
      mat.uniforms.uTime.value += dt;
    }
    if (cachedRainGlassTex) {
      cachedRainGlassTex.offset.y = (cachedRainGlassTex.offset.y + dt * 0.18) % 1;
    }

    // Flicker cozy brick oven fire & swing cast-iron hearth door smoothly
    const firePulse = Math.sin(this.animTime * 9.5) * 0.5 + Math.sin(this.animTime * 17.3) * 0.4;
    if (this.ovenLight) {
      this.ovenLight.intensity = 5.8 + firePulse;
    }
    if (this.brickOvenProp) {
      this.brickOvenProp.doorPivot.rotation.y = THREE.MathUtils.lerp(
        this.brickOvenProp.doorPivot.rotation.y,
        this.ovenDoorTargetAngle,
        Math.min(1, dt * 6.5)
      );
      const emberStrength = 0.85 + firePulse * 0.15;
      this.brickOvenProp.emberLightMat.color.setRGB(
        1.0 * emberStrength,
        0.48 * emberStrength,
        0.11 * emberStrength
      );
    }

    // Spin Stand Mixer planetary whisk gently (and tilt head slightly during abduction)
    if (this.standMixerProp) {
      this.standMixerProp.whiskPivot.rotation.y += dt * (this.stage === 'abduction' ? 14.0 : 4.2);
      if (this.stage === 'abduction') {
        this.standMixerProp.headPivot.rotation.z = THREE.MathUtils.lerp(
          this.standMixerProp.headPivot.rotation.z,
          0.32,
          Math.min(1, dt * 4)
        );
      }
    }

    // Hover & spin Recipe Pedestal glowing page + containment ring
    if (this.recipePedestalProp) {
      this.recipePedestalProp.pageMesh.rotation.y += dt * 0.85;
      this.recipePedestalProp.pageMesh.position.y = 1.05 + Math.sin(this.animTime * 2.4) * 0.05;
      this.recipePedestalProp.ringMesh.rotation.z += dt * 1.4;
    }

    // Gently spin velvet cake turntable
    if (this.cakeMesh && this.stage !== 'abduction') {
      this.cakeMesh.rotation.y += dt * 0.55;
    }

    // Position & animate Third-Person Human Chef Avatar (shadows + mirror reflection)
    if (this.chefAvatar) {
      if (playerPos) {
        const yaw = playerYaw ?? 0;
        this.chefAvatar.group.visible = true;
        this.chefAvatar.group.position.set(
          playerPos.x + Math.sin(yaw) * 0.26,
          playerPos.y,
          playerPos.z + Math.cos(yaw) * 0.26
        );
        this.chefAvatar.group.rotation.y = yaw + Math.PI;

        let horizSpeed = 0;
        if (this.hasPrevPlayerPos && dt > 0.0001) {
          horizSpeed = Math.hypot(playerPos.x - this.prevPlayerPos.x, playerPos.z - this.prevPlayerPos.z) / dt;
        }
        this.prevPlayerPos.copy(playerPos);
        this.hasPrevPlayerPos = true;

        const [legL, armL, legR, armR] = this.chefAvatar.limbs;
        if (horizSpeed > 0.45 && this.stage !== 'abduction') {
          this.chefStridePhase += dt * Math.min(14, horizSpeed * 1.9);
          const swing = Math.sin(this.chefStridePhase) * Math.min(0.55, horizSpeed * 0.075);
          if (legL) legL.rotation.x = swing;
          if (legR) legR.rotation.x = -swing;
          if (armL) armL.rotation.x = -swing * 0.65;
          if (armR) armR.rotation.x = swing * 0.65;
        } else {
          for (const limb of [legL, armL, legR, armR]) {
            if (limb) limb.rotation.x = THREE.MathUtils.lerp(limb.rotation.x, 0, Math.min(1, dt * 10));
          }
        }
      } else {
        this.chefAvatar.group.visible = false;
      }
    }

    if (this.stage === 'abduction') {
      this.abductionTimer += dt;
      // Flicker bakery lights to spooky violet-green!
      const flicker = Math.sin(this.abductionTimer * 32) > 0 ? 1 : 0.15;
      for (const l of this.warmLights) {
        l.color.setHex(this.abductionTimer > 1.2 ? 0x7b4dff : 0xff4040);
        l.intensity = 3.2 * flicker;
      }

      // Spin saucer & beams
      this.saucerGroup.rotation.y += dt * 1.8;
      this.saucerGroup.position.y = Math.max(5.6, 9.5 - this.abductionTimer * 1.1);
      for (const b of this.tractorBeams) {
        b.rotation.y -= dt * 2.5;
      }

      // Float all your bakery gear & recipe book toward the skylight!
      for (const prop of this.floatingProps) {
        prop.position.y += dt * 0.95;
        prop.rotation.x += dt * 0.7;
        prop.rotation.z += dt * 0.5;
      }

      if (this.abductionTimer > 2.6 && this.abductionTimer < 3.0) {
        this.callbacks.onSubtitle(
          'CHEF',
          'HEY!! PUT DOWN MY GRANDMOTHER’S RECIPE BOOK!! AND THAT MIXER WAS $600!!',
          3.2
        );
      }

      if (this.abductionTimer >= 5.2) {
        this.stage = 'done';
        this.callbacks.onAbductionComplete();
        return { liftFactor: 0, flashWhite: 0 };
      }

      return {
        liftFactor: Math.max(0, (this.abductionTimer - 1.6) / 3.6),
        flashWhite: Math.max(0, (this.abductionTimer - 4.1) / 1.1),
      };
    }

    return { liftFactor: 0, flashWhite: 0 };
  }
}
