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
let cachedRainySkyTex: THREE.CanvasTexture | null = null;

function getRainySkyTex(): THREE.CanvasTexture {
  if (cachedRainySkyTex) return cachedRainySkyTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#1e3142');
  g.addColorStop(0.38, '#38576e');
  g.addColorStop(0.72, '#5c7f96');
  g.addColorStop(1.0, '#364d61');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  // Soft misty rain clouds & diagonal rain haze
  for (let i = 0; i < 18; i++) {
    const cx = (i * 97) % 512;
    const cy = 40 + (i * 53) % 340;
    const rg = ctx.createRadialGradient(cx, cy, 12, cx, cy, 120);
    rg.addColorStop(0, 'rgba(130, 168, 194, 0.22)');
    rg.addColorStop(1, 'rgba(130, 168, 194, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx - 120, cy - 120, 240, 240);
  }
  cachedRainySkyTex = new THREE.CanvasTexture(c);
  cachedRainySkyTex.colorSpace = THREE.SRGBColorSpace;
  return cachedRainySkyTex;
}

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
  // Moody misty twilight blue-grey weathered brick facade (matches Act 1 concept art streetscape!)
  ctx.fillStyle = '#2c3645';
  ctx.fillRect(0, 0, 512, 512);
  const brickTones = ['#384252', '#424654', '#2e3846', '#484856'];
  for (let row = 0; row < 32; row++) {
    const y = row * 16;
    const off = (row % 2) * 16;
    for (let x = -16; x < 512; x += 32) {
      ctx.fillStyle = brickTones[(row * 7 + Math.abs(x)) % brickTones.length];
      ctx.fillRect(x + off + 1, y + 1, 30, 14);
    }
  }
  // Stone roofline cornice + horizontal stringcourses
  ctx.fillStyle = '#1e2531';
  ctx.fillRect(0, 0, 512, 26);
  ctx.fillStyle = '#485263';
  ctx.fillRect(0, 26, 512, 8);
  ctx.fillRect(0, 358, 512, 10);

  // Recessed townhouse windows with stone lintels, wrought-iron balcony rails & muted warm/cool interior glow
  const cols = [52, 206, 360];
  const rows = [62, 208];
  for (let ri = 0; ri < rows.length; ri++) {
    for (let ci = 0; ci < cols.length; ci++) {
      const wx = cols[ci];
      const wy = rows[ri];
      const warm = (ri + ci) % 3 === 0;
      // Stone lintel & sill
      ctx.fillStyle = '#495364';
      ctx.fillRect(wx - 8, wy - 12, 114, 12);
      ctx.fillRect(wx - 6, wy + 112, 110, 10);
      // Dark recess frame
      ctx.fillStyle = '#151b26';
      ctx.fillRect(wx, wy, 98, 112);
      // Interior window pane gradient (atmospheric desaturated twilight amber / rainy slate)
      const g = ctx.createLinearGradient(wx, wy, wx, wy + 112);
      if (warm) {
        g.addColorStop(0, '#3a393c');
        g.addColorStop(0.55, '#9e7a4c');
        g.addColorStop(1, '#d6ad72');
      } else {
        g.addColorStop(0, '#253547');
        g.addColorStop(0.65, '#3e5873');
        g.addColorStop(1, '#587896');
      }
      ctx.fillStyle = g;
      ctx.fillRect(wx + 6, wy + 6, 86, 100);
      // Sash crossbars
      ctx.fillStyle = '#18202c';
      ctx.fillRect(wx + 47, wy + 6, 4, 100);
      ctx.fillRect(wx + 6, wy + 52, 86, 5);
      // Subtle wrought-iron fire escape balcony railing on right columns
      if (ci === 2) {
        ctx.strokeStyle = '#121822';
        ctx.lineWidth = 3;
        ctx.strokeRect(wx - 6, wy + 72, 110, 42);
        for (let rx = wx + 4; rx < wx + 100; rx += 12) {
          ctx.beginPath();
          ctx.moveTo(rx, wy + 72);
          ctx.lineTo(rx, wy + 114);
          ctx.stroke();
        }
      }
    }
  }
  // Ground-floor dark emerald café storefront awning + warm misty glowing shop window
  ctx.fillStyle = '#183834';
  ctx.fillRect(14, 372, 484, 48);
  ctx.fillStyle = '#24524b';
  for (let ax = 14; ax < 498; ax += 40) {
    ctx.fillRect(ax, 372, 20, 48);
  }
  const shopG = ctx.createLinearGradient(0, 422, 0, 504);
  shopG.addColorStop(0, '#786244');
  shopG.addColorStop(1, '#cfa972');
  ctx.fillStyle = shopG;
  ctx.fillRect(36, 424, 440, 76);
  ctx.strokeStyle = '#151c26';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 424, 440, 76);

  // Subtle overall twilight blue rain-haze glaze over facade
  ctx.fillStyle = 'rgba(72, 108, 138, 0.24)';
  ctx.fillRect(0, 0, 512, 512);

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
  // Cool rainy blue-grey window glass haze
  ctx.fillStyle = 'rgba(110, 158, 198, 0.16)';
  ctx.fillRect(0, 0, 256, 512);
  // Crisp diagonal wind-driven rain streaks + vertical window droplets
  ctx.strokeStyle = 'rgba(195, 228, 252, 0.34)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 85; i++) {
    const x = (i * 47) % 256;
    const y = (i * 83) % 512;
    const len = 34 + (i % 5) * 18;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.18, y + len);
    ctx.stroke();
  }
  for (let i = 0; i < 64; i++) {
    const x = ((i * 53) % 244) + 6;
    const y = (i * 89) % 470;
    const h = 24 + (i % 5) * 16;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(185, 225, 255, 0.0)');
    g.addColorStop(0.75, 'rgba(205, 235, 255, 0.32)');
    g.addColorStop(1, 'rgba(235, 248, 255, 0.62)');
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
  private ovenDoorTargetAngle = 2.48;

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
    this.ovenDoorTargetAngle = 2.48;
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

    // Room Shell (16m wide x 14m deep x 4.6m tall) — Uniform Painterly 512px Quarry Tiles + Room-Wide Seamless Reflection!
    const tilePbr = ProceduralPBR.bakeryTile(11, 10);
    // Solid physics collider + room-wide seamless planar reflection & quarry tile surface below (zero mini-rug patch!)
    physics.addStaticBox(0, -0.25, 0, 16, 0.5, 14);

    const wallPbr = ProceduralPBR.bakeryWallpaper(5, 2);
    const wallMat = createStylizedMaterial({
      map: wallPbr.map,
      normalMap: wallPbr.normalMap,
      normalScale: 0.75,
      roughnessMap: wallPbr.roughnessMap,
      rimColor: 0xffb36b,
      rimStrength: 0.12,
    });
    const brickPbr = ProceduralPBR.brickWall(4, 2);
    const brickMat = createStylizedMaterial({
      map: brickPbr.map,
      normalMap: brickPbr.normalMap,
      normalScale: 1.25,
      roughnessMap: brickPbr.roughnessMap,
      rimColor: 0xff8c42,
      rimStrength: 0.18,
    });
    const ceilingMat = createStylizedMaterial({
      color: 0x3b2820,
      roughness: 0.85,
      rimColor: 0xffb36b,
      rimStrength: 0.1,
    });

    // Back brick wall (z = -7), left brick wall (x = -6.8), front brick wall (z = +7),
    // AND RIGHT WALL (x = +6.4) = TALL FLOOR-TO-CEILING RAINY STOREFRONT WINDOWS + CAFÉ BAR + HOVERING SAUCER!
    addBox(0, 2.3, -7, 15, 4.6, 0.5, brickMat, true);
    addBox(-6.8, 2.3, 0, 0.5, 4.6, 14, brickMat, true);
    addBox(0, 2.3, 7, 15, 4.6, 0.5, brickMat, true);
    addBox(-6.52, 0.56, 0, 0.08, 1.12, 13.8, wallMat, false);

    // RIGHT WALL (x = +6.4): Exposed brick lower knee wall + narrow upper brick lintel + TALL dark-mullioned rainy storefront windows!
    addBox(6.4, 0.44, 0, 0.5, 0.88, 14, brickMat, true);
    addBox(6.4, 4.32, 0, 0.5, 0.56, 14, brickMat, true);
    addBox(6.4, 2.45, -6.65, 0.5, 3.3, 0.7, brickMat, true);
    addBox(6.4, 2.45, 6.65, 0.5, 3.3, 0.7, brickMat, true);
    const mullionMat = createStylizedMaterial({ color: 0x161a20, roughness: 0.42, metalness: 0.58, rimColor: 0x72b2e0, rimStrength: 0.34 });
    for (const mz of [-6.25, -3.4, -0.4, 2.8, 6.25]) {
      addBox(6.32, 2.48, mz, 0.24, 3.24, 0.16, mullionMat, false);
    }
    addBox(6.32, 0.92, 0, 0.26, 0.14, 12.8, mullionMat, false);
    addBox(6.32, 4.04, 0, 0.26, 0.14, 12.8, mullionMat, false);

    const rainGlassTex = getRainGlassTex();
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x8cc0eb,
      map: rainGlassTex,
      transparent: true,
      opacity: 0.26,
      roughness: 0.06,
      metalness: 0.14,
      depthWrite: false,
    });
    const rightWindowGlass = addBox(6.4, 2.48, 0, 0.1, 3.12, 12.6, glassMat, true);
    rightWindowGlass.userData.skipNormalOutline = true;

    // Cozy Enclosed Warm Timber Ceiling + Dark Stained Loft Beams (no giant blue hole breaking the warm room!)
    addBox(0, 4.6, 0, 16, 0.4, 14, ceilingMat, true);
    for (const bz of [-4.6, -2.0, 0.8, 3.8]) {
      addBox(0, 4.34, bz, 15.6, 0.22, 0.24, ceilingMat, false);
    }

    // Warm Wooden Prep Counters & Hand-Inked Raised-Panel Walnut Cabinetry (concept-matched!)
    const woodPbr = ProceduralPBR.woodCounter(3, 1);
    const woodMat = createStylizedMaterial({
      map: woodPbr.map,
      normalMap: woodPbr.normalMap,
      normalScale: 1.05,
      roughnessMap: woodPbr.roughnessMap,
      rimColor: 0xffcf77,
      rimStrength: 0.18,
    });
    const cabPbr = ProceduralPBR.walnutCabinet(3, 1);
    const baseCabinetMat = createStylizedMaterial({
      map: cabPbr.map,
      normalMap: cabPbr.normalMap,
      normalScale: 1.15,
      roughnessMap: cabPbr.roughnessMap,
      rimColor: 0xffc072,
      rimStrength: 0.15,
    });
    const cabinetTrimMat = createStylizedMaterial({
      color: 0xd8b494,
      map: cabPbr.map,
      normalMap: cabPbr.normalMap,
      normalScale: 1.15,
      roughnessMap: cabPbr.roughnessMap,
      rimColor: 0xffb35c,
      rimStrength: 0.14,
    });
    const darkWalnutMat = createStylizedMaterial({
      color: 0x4a2612,
      roughness: 0.58,
      rimColor: 0xffa852,
      rimStrength: 0.12,
    });
    const brassMat = createStylizedMaterial({
      color: 0xc9963a,
      roughness: 0.28,
      metalness: 0.78,
      rimColor: 0xffe4a8,
    });
    const steelMat = createStylizedMaterial({
      color: 0xe6eef6,
      roughness: 0.2,
      metalness: 0.68,
      rimColor: 0xf2f8ff,
      rimStrength: 0.36,
    });
    steelMat.envMapIntensity = 1.25;

    // Center Butcher-Block Prep Island with Paneled Walnut Drawers & Brass Pulls (sized so reflective checkerboard floor sweeps visibly along left & right aisles!)
    addBox(0, 0.48, -0.5, 5.2, 0.96, 1.66, baseCabinetMat, true);
    addBox(0, 1.0, -0.5, 5.5, 0.12, 1.84, woodMat, true, false);
    for (const faceZ of [0.34, -1.34]) {
      for (const dx of [-1.88, -0.62, 0.62, 1.88]) {
        // Recessed cabinet door panel + upper drawer + brass handle
        addBox(dx, 0.36, faceZ, 1.08, 0.56, 0.04, cabinetTrimMat, false);
        addBox(dx, 0.78, faceZ, 1.08, 0.18, 0.04, cabinetTrimMat, false);
        addBox(dx, 0.78, faceZ + (faceZ > 0 ? 0.035 : -0.035), 0.24, 0.035, 0.035, brassMat, false);
        addBox(dx, 0.42, faceZ + (faceZ > 0 ? 0.035 : -0.035), 0.04, 0.18, 0.035, brassMat, false);
      }
    }

    // Back-Right Glass Storefront Entry Door with Dark Wood Trim & Rainy Transom Panes (concept art back-right corner!)
    const backDoorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 3.15),
      new THREE.MeshBasicMaterial({ map: getRainySkyTex(), transparent: true, opacity: 0.72 })
    );
    backDoorGlass.position.set(4.55, 2.0, -6.72);
    backDoorGlass.userData.skipNormalOutline = true;
    this.group.add(backDoorGlass);
    for (const dx of [3.22, 4.18, 5.88]) {
      addBox(dx, 1.98, -6.68, 0.16, 3.2, 0.18, cabinetTrimMat, false);
    }
    addBox(4.55, 3.55, -6.68, 2.8, 0.16, 0.18, cabinetTrimMat, false);
    addBox(4.55, 2.48, -6.68, 2.8, 0.12, 0.16, cabinetTrimMat, false);
    addBox(5.02, 0.48, -6.68, 1.56, 0.92, 0.14, cabinetTrimMat, false);
    addBox(4.36, 1.15, -6.58, 0.04, 0.24, 0.08, brassMat, false);

    // Island Ceramic Utensil Crock with Wooden Spoons + Commercial Left-Wall Stainless Chef Range!
    const crock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.095, 0.24, 14),
      createStylizedMaterial({ color: 0xe6dfd2, roughness: 0.34 })
    );
    crock.position.set(-0.62, 1.18, -1.05);
    this.group.add(crock);
    for (const [sx, rz] of [[-0.03, 0.18], [0.02, -0.14], [0.0, 0.04]]) {
      const spHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.38, 8), woodMat);
      spHandle.position.set(-0.62 + sx, 1.36, -1.05);
      spHandle.rotation.z = rz;
      this.group.add(spHandle);
    }
    // Left-Wall Commercial Stainless Range Oven & Counter with Cast-Iron Grates, Oven Door & Control Knobs!
    addBox(-5.85, 0.5, -1.7, 1.4, 1.0, 2.5, steelMat, true);
    addBox(-5.12, 0.44, -1.7, 0.06, 0.56, 1.9, mullionMat, false);
    addBox(-5.08, 0.44, -1.7, 0.04, 0.32, 1.25, createStylizedMaterial({ color: 0x1a1c22, roughness: 0.14, metalness: 0.5 }), false);
    addBox(-5.07, 0.78, -1.7, 0.06, 0.045, 1.75, steelMat, false);
    for (let k = -2; k <= 2; k++) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 10), mullionMat);
      knob.rotation.z = Math.PI / 2;
      knob.position.set(-5.12, 0.92, -1.7 + k * 0.36);
      this.group.add(knob);
    }
    // Cast-iron stove burner grates on top of the stainless range
    for (const gz of [-2.45, -1.7, -0.95]) {
      addBox(-5.85, 1.02, gz, 0.85, 0.035, 0.58, mullionMat, false);
    }

    // Island Tabletop Bakery Props (Feathered Flour Dust + Sculpted Lathe Stainless Mixing Bowls + Wire Whisks + Rolling Pin!)
    const flourPatchMat = new THREE.MeshStandardMaterial({
      map: getFlourDustTex(),
      roughness: 0.96,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    for (const [fx, fz, fr, rot] of [
      [-1.55, -0.45, 0.95, 0.4],
      [-2.15, -0.52, 1.15, 1.8],
      [0.95, -0.52, 0.78, 2.6],
    ]) {
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(fr * 2, fr * 1.65), flourPatchMat);
      fp.rotation.x = -Math.PI / 2;
      fp.rotation.z = rot;
      fp.position.set(fx, 1.066, fz);
      this.group.add(fp);
    }
    const bowlPts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.11, 0),
      new THREE.Vector2(0.17, 0.05),
      new THREE.Vector2(0.22, 0.14),
      new THREE.Vector2(0.245, 0.21),
      new THREE.Vector2(0.26, 0.225),
      new THREE.Vector2(0.235, 0.225),
      new THREE.Vector2(0.21, 0.14),
      new THREE.Vector2(0.15, 0.05),
      new THREE.Vector2(0.001, 0.02),
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 24);
    for (const [bx, bz, sc, rotY] of [
      [-1.08, -0.68, 1.0, 0.4],
      [1.08, -0.18, 0.96, -0.55],
      [-0.45, -1.08, 0.68, 1.1],
    ]) {
      const bGrp = new THREE.Group();
      bGrp.position.set(bx, 1.06, bz);
      bGrp.scale.setScalar(sc);
      bGrp.rotation.y = rotY;
      const bowl = new THREE.Mesh(bowlGeo, steelMat);
      const batter = new THREE.Mesh(
        new THREE.CircleGeometry(0.215, 18),
        createStylizedMaterial({ color: 0xf4dfa8, roughness: 0.34, rimColor: 0xfff5d6 })
      );
      batter.rotation.x = -Math.PI / 2;
      batter.position.y = 0.165;
      // Multi-wire stainless balloon whisk leaning naturally out of the bowl!
      const whiskGrp = new THREE.Group();
      whiskGrp.position.set(0.05, 0.16, 0);
      whiskGrp.rotation.z = -0.58;
      const whiskHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.26, 8), steelMat);
      whiskHandle.position.y = 0.15;
      whiskGrp.add(whiskHandle);
      for (let w = 0; w < 3; w++) {
        const wireLoop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.005, 6, 14), steelMat);
        wireLoop.scale.set(0.75, 1.35, 1);
        wireLoop.position.y = -0.02;
        wireLoop.rotation.y = (w / 3) * Math.PI;
        whiskGrp.add(wireLoop);
      }
      bGrp.add(bowl, batter, whiskGrp);
      this.group.add(bGrp);
    }
    const islandPin = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.42, 12), woodMat);
    islandPin.rotation.z = Math.PI / 2;
    islandPin.rotation.y = 0.25;
    islandPin.position.set(-1.32, 1.1, 0.05);
    this.group.add(islandPin);

    // Window Café Counter Bar & Sculpted Wooden Barstools along RIGHT Storefront Window (X = +5.72, 2 barstools clearly framed in bottom-right!)
    addBox(5.72, 1.04, 0.0, 0.76, 0.1, 11.4, woodMat, true, false);
    for (const sz of [-2.4, -0.55, 0.72, 2.4]) {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.075, 16), woodMat);
      seat.position.set(4.78, 0.75, sz);
      this.group.add(seat);
      const rung = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.015, 6, 14), darkWalnutMat);
      rung.rotation.x = Math.PI / 2;
      rung.position.set(4.78, 0.26, sz);
      this.group.add(rung);
      for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.75, 8), darkWalnutMat);
        leg.position.set(4.78 + lx, 0.375, sz + lz);
        leg.rotation.z = lx > 0 ? 0.08 : -0.08;
        leg.rotation.x = lz > 0 ? -0.08 : 0.08;
        this.group.add(leg);
      }
    }
    // Café sugar jar & salt/pepper shakers sitting on the right window bar (concept art detail!)
    for (const [jz, jh, jr, col] of [[-1.1, 0.16, 0.055, 0xd8e0e8], [-0.94, 0.12, 0.04, 0xe8e4dc], [-0.82, 0.12, 0.04, 0xe8e4dc]] as const) {
      const shaker = new THREE.Mesh(new THREE.CylinderGeometry(jr, jr * 0.95, jh, 10), createStylizedMaterial({ color: col, roughness: 0.25 }));
      shaker.position.set(5.6, 1.09 + jh * 0.5, jz);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(jr * 0.9, jr * 0.9, 0.024, 10), steelMat);
      cap.position.y = jh * 0.5 + 0.01;
      shaker.add(cap);
      this.group.add(shaker);
    }

    // Back Brick Wall Shelves Left of Brick Oven Stocked with Flour Jars (clear right-side glass storefront door!)
    for (const sy of [2.15, 2.95]) {
      addBox(-4.5, sy, -6.52, 2.8, 0.08, 0.46, woodMat, false, false);
      for (let j = -1; j <= 1; j++) {
        const jar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10),
          createStylizedMaterial({ color: j === 0 ? 0xf2e4c9 : 0xd6b086, roughness: 0.3, rimColor: 0xffe0a3 })
        );
        jar.position.set(-4.5 + j * 0.72, sy + 0.17, -6.5);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 10), brassMat);
        lid.position.y = 0.14;
        jar.add(lid);
        this.group.add(jar);
      }
    }
    // Tall Sheet-Pan Speed Rack beside Brick Hearth Oven stocked with warm golden sourdough loaves & pastries!
    const breadMat = createStylizedMaterial({ color: 0xc27b3a, roughness: 0.72, rimColor: 0xffd699 });
    for (const [px, pz] of [[-3.1, -6.4], [-2.2, -6.4], [-3.1, -5.8], [-2.2, -5.8]]) {
      addBox(px, 1.05, pz, 0.045, 2.1, 0.045, steelMat, false);
    }
    for (let ty = 0.45; ty <= 1.9; ty += 0.28) {
      addBox(-2.65, ty, -6.1, 0.85, 0.03, 0.56, steelMat, false);
      for (const lx of [-0.22, 0.18]) {
        const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), breadMat);
        loaf.scale.set(1.25, 0.62, 0.9);
        loaf.position.set(-2.65 + lx, ty + 0.065, -6.1);
        this.group.add(loaf);
      }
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

    // Subtle Volumetric Warm Dust Shaft (ultra-delicate so brick oven & fire stay razor-crisp!)
    const shaft = ModelFactory.createVolumetricShaft(1.5, 3.3, 4.6, 0xffe4ad, 0.024);
    shaft.position.set(0, 2.3, -0.5);
    this.group.add(shaft);
    if (shaft.userData.animatedShaderMat) {
      this.animatedShaderMats.push(shaft.userData.animatedShaderMat);
    }

    // Room-Wide Seamless Planar Floor Reflection + Uniform 1:1 Quarry Tile Surface (ZERO mismatched mini-rug patch!)
    const bakeryMirror = new Reflector(new THREE.PlaneGeometry(16, 14), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x705d4e,
    });
    bakeryMirror.rotation.x = -Math.PI / 2;
    bakeryMirror.position.set(0, 0.0, 0);
    bakeryMirror.userData.skipNormalOutline = true;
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
      new THREE.PlaneGeometry(16, 14),
      createStylizedMaterial({
        map: tilePbr.map,
        normalMap: tilePbr.normalMap,
        normalScale: 1.05,
        roughnessMap: tilePbr.roughnessMap,
        transparent: true,
        opacity: 0.76,
        rimColor: 0x6ea8d6,
        rimStrength: 0.12,
      })
    );
    mirrorTint.rotation.x = -Math.PI / 2;
    mirrorTint.position.set(0, 0.008, 0);
    mirrorTint.receiveShadow = true;
    mirrorTint.userData.skipNormalOutline = true;
    this.group.add(bakeryMirror, mirrorTint);

    const flourDust = ModelFactory.createAmbientParticles(
      140,
      new THREE.Vector3(-7, 0.5, -6),
      new THREE.Vector3(7, 4.2, 6),
      [0xfff6e5, 0xffd27d, 0xff9ec7],
      0.075
    );
    this.group.add(flourDust);

    // Rainy Twilight Misty Sky Backdrop + Brick Townhouses + Wet Asphalt + Streetlamp + Alien Saucer OUTSIDE RIGHT WINDOWS (x > +6.4)!
    const skyCurtain = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 22),
      new THREE.MeshBasicMaterial({ map: getRainySkyTex(), depthWrite: false })
    );
    skyCurtain.rotation.y = -Math.PI / 2;
    skyCurtain.position.set(27.5, 7.5, -2.0);
    skyCurtain.userData.skipNormalOutline = true;
    this.group.add(skyCurtain);

    const streetMat = new THREE.MeshStandardMaterial({
      color: 0x1b2838,
      roughness: 0.14,
      metalness: 0.45,
    });
    const wetStreet = new THREE.Mesh(new THREE.PlaneGeometry(22, 36), streetMat);
    wetStreet.rotation.x = -Math.PI / 2;
    wetStreet.position.set(16.0, -0.02, -1);
    this.group.add(wetStreet);

    // Purple-cyan reflection pool on wet asphalt right under the hovering saucer (centered in middle window pane!)
    const saucerStreetGlow = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 24),
      new THREE.MeshBasicMaterial({ color: 0xb66eff, transparent: true, opacity: 0.46, depthWrite: false })
    );
    saucerStreetGlow.rotation.x = -Math.PI / 2;
    saucerStreetGlow.position.set(15.6, 0.02, -5.85);
    this.group.add(saucerStreetGlow);

    const townhouseTex = getTownhouseFacadeTex();
    const buildingFrontMat = new THREE.MeshBasicMaterial({ map: townhouseTex });
    const buildingSideMat = createStylizedMaterial({ color: 0x222c3c, roughness: 0.84, rimColor: 0x52769e, rimStrength: 0.25 });
    // Face -X (index 1) faces directly into the Bakery's right storefront windows!
    const bldMats = [buildingSideMat, buildingFrontMat, buildingSideMat, buildingSideMat, buildingSideMat, buildingSideMat];
    for (const [bz, bw, bh, bx] of [
      [-12.2, 5.2, 10.6, 20.5],
      [-6.0, 5.2, 9.4, 23.2], // Recessed misty street avenue right behind the hovering saucer!
      [0.4, 5.4, 11.4, 19.6],
      [6.8, 5.4, 12.2, 19.4],
    ]) {
      const bld = new THREE.Mesh(new THREE.BoxGeometry(4.8, bh, bw), bldMats);
      bld.position.set(bx, bh * 0.5 - 0.2, bz);
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.35, bw + 0.3), buildingSideMat);
      cornice.position.set(0, bh * 0.5, 0);
      bld.add(cornice);
      this.group.add(bld);
    }

    // Soft Atmospheric Rain-Mist Veil between street and townhouses (subtle depth haze without washing out brick contrast!)
    const mistVeil = new THREE.Mesh(
      new THREE.PlaneGeometry(38, 18),
      new THREE.MeshBasicMaterial({ color: 0x5c7f9c, transparent: true, opacity: 0.14, depthWrite: false })
    );
    mistVeil.rotation.y = -Math.PI / 2;
    mistVeil.position.set(17.4, 6.5, -1.5);
    mistVeil.userData.skipNormalOutline = true;
    this.group.add(mistVeil);

    // Classic Rainy Streetlamp outside the right window with glowing optical rain-mist halo (framed cleanly beside the beam!)
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8), mullionMat);
    lampPost.position.set(13.2, 2.2, -3.4);
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.95), mullionMat);
    lampArm.position.set(13.2, 4.35, -3.85);
    const lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe8ba }));
    lampGlow.position.set(13.2, 4.22, -4.25);
    this.group.add(lampPost, lampArm, lampGlow);

    // Sleek Gunmetal-Metallic Violet-Cyan Alien Saucer Framed DEAD-CENTER Inside the Middle Rainy Window Pane (exact ray math!)
    const streetSaucer = new THREE.Group();
    streetSaucer.position.set(15.8, 4.35, -5.85);
    streetSaucer.scale.setScalar(0.74);
    streetSaucer.rotation.z = 0.07;
    const saucerHullMat = createStylizedMaterial({
      color: 0x26324a,
      metalness: 0.82,
      roughness: 0.22,
      rimColor: 0xc47cff,
      rimStrength: 0.85,
    });
    const sLowerDisk = new THREE.Mesh(new THREE.CylinderGeometry(2.38, 1.28, 0.3, 28), saucerHullMat);
    sLowerDisk.position.y = -0.14;
    const sUpperDisk = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 2.42, 0.34, 28), saucerHullMat);
    sUpperDisk.position.y = 0.14;
    const sDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      createStylizedMaterial({
        color: 0x2c566c,
        emissive: 0x35a8c4,
        emissiveIntensity: 0.24,
        metalness: 0.55,
        roughness: 0.14,
        rimColor: 0x7ef2ff,
        rimStrength: 0.85,
      })
    );
    sDome.position.y = 0.24;
    const sRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.16, 0.055, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xc270ff })
    );
    sRing.rotation.x = Math.PI / 2;
    const rimLightMat = new THREE.MeshBasicMaterial({ color: 0xf8c2ff });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), rimLightMat);
      orb.position.set(Math.cos(a) * 2.02, 0.03, Math.sin(a) * 2.02);
      streetSaucer.add(orb);
    }
    const sCore = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.46, 0.12, 16), new THREE.MeshBasicMaterial({ color: 0xe6f8ff }));
    sCore.position.y = -0.28;
    const sBeamOuter = ModelFactory.createVolumetricShaft(0.55, 2.45, 7.6, 0xb85cff, 0.52);
    sBeamOuter.position.y = -4.0;
    const sBeamCore = ModelFactory.createVolumetricShaft(0.24, 1.05, 7.4, 0xf2dcff, 0.48);
    sBeamCore.position.y = -3.9;
    if (sBeamOuter.userData.animatedShaderMat) this.animatedShaderMats.push(sBeamOuter.userData.animatedShaderMat);
    if (sBeamCore.userData.animatedShaderMat) this.animatedShaderMats.push(sBeamCore.userData.animatedShaderMat);
    streetSaucer.add(sLowerDisk, sUpperDisk, sDome, sRing, sCore, sBeamOuter, sBeamCore);
    streetSaucer.traverse((o) => {
      o.userData.skipNormalOutline = true;
    });
    this.group.add(streetSaucer);

    // Rich Cool Rainy Twilight Blue + Violet Saucer Rim Streaming Sideways Through the Tall Right Storefront Glass!
    const twilightFill = new THREE.PointLight(0x5ea2e8, 8.6, 16, 1.38);
    twilightFill.position.set(5.2, 2.6, -1.2);
    const saucerRimFill = new THREE.PointLight(0xac6cff, 4.2, 14, 1.45);
    saucerRimFill.position.set(5.8, 3.2, -3.4);
    this.group.add(twilightFill, saucerRimFill);
    this.lights.push(twilightFill, saucerRimFill);

    // Chalkboard Menu on Left Wall
    const chalk = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.5),
      new THREE.MeshBasicMaterial({ map: ProceduralTextures.bakeryChalkboard() })
    );
    chalk.position.set(-6.5, 2.4, -1.2);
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

    this.ovenLight = new THREE.PointLight(0xff8a2b, 12.2, 14, 1.45);
    this.ovenLight.position.set(0, 1.65, -4.35);
    this.group.add(this.ovenLight);
    this.lights.push(this.ovenLight);

    // Station 1: Galaxy Cookie Dough Prep (Left-front of center island: x = -1.68, z = -0.22 — right between hands at spawn & within interact radius!)
    this.cookieTrayOnCounter = this.createCookieTray(false);
    this.cookieTrayOnCounter.position.set(-1.68, 1.1, -0.22);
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
    // HERO PROP #2: CHERRY-RED STAND MIXER ON LEFT WALL COUNTER (-5.75, 1.06, -4.3)
    // =========================================================================
    addBox(-5.75, 0.48, -4.3, 1.4, 0.96, 2.2, baseCabinetMat, true);
    addBox(-5.75, 1.0, -4.3, 1.52, 0.1, 2.32, woodMat, true);
    this.standMixerProp = createStandMixer(false);
    this.standMixerProp.group.position.set(-5.6, 1.06, -4.15);
    this.standMixerProp.group.rotation.y = 0.55;
    this.group.add(this.standMixerProp.group);
    this.floatingProps.push(this.standMixerProp.group);

    // =========================================================================
    // HERO PROP #3: GRANDMOTHER'S OPEN RECIPE BOOK ON WOODEN BOOKSTAND (-4.5, 1.06, -5.85) — cozy authentic Earth bakery!
    // =========================================================================
    addBox(-4.5, 0.48, -5.85, 1.7, 0.96, 1.15, baseCabinetMat, true);
    addBox(-4.5, 1.0, -5.85, 1.8, 0.1, 1.25, woodMat, true);
    this.recipePedestalProp = createRecipePedestal(0, 0xffc86b);
    this.recipePedestalProp.group.visible = false;
    this.group.add(this.recipePedestalProp.group);
    // Warm handcrafted wooden cookbook stand & open parchment recipe book (floats during abduction!)
    const bookStand = new THREE.Group();
    bookStand.position.set(-4.5, 1.06, -5.85);
    bookStand.rotation.y = 0.35;
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.32), darkWalnutMat);
    const standBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.03), darkWalnutMat);
    standBack.position.set(0, 0.16, -0.06);
    standBack.rotation.x = -0.38;
    const coverMat = createStylizedMaterial({ color: 0x6b2620, roughness: 0.72, rimColor: 0xffd284 });
    const pageMat = createStylizedMaterial({ color: 0xf4e8ce, roughness: 0.85, rimColor: 0xfff8e6 });
    const bookCover = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.03), coverMat);
    bookCover.position.set(0, 0.17, -0.03);
    bookCover.rotation.x = -0.38;
    const pageL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.27, 0.025), pageMat);
    pageL.position.set(-0.1, 0.175, -0.005);
    pageL.rotation.set(-0.38, 0.12, 0);
    const pageR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.27, 0.025), pageMat);
    pageR.position.set(0.1, 0.175, -0.005);
    pageR.rotation.set(-0.38, -0.12, 0);
    bookStand.add(standBase, standBack, bookCover, pageL, pageR);
    this.group.add(bookStand);
    this.floatingProps.push(bookStand);

    // =========================================================================
    // THIRD-PERSON HUMAN CHEF AVATAR (Shadows + Mirror Reflection)
    // =========================================================================
    this.chefAvatar = ModelFactory.createChefBodyModel();
    this.chefAvatar.headGroup.visible = false;
    this.chefAvatar.group.visible = false;
    this.group.add(this.chefAvatar.group);

    // Iconic Sculpted Spun-Brass Bell-Dome Hanging Pendant Lamps (rich antique bronze outer + glowing warm gold inner!)
    const domePts = [
      new THREE.Vector2(0.045, 0.32),
      new THREE.Vector2(0.085, 0.27),
      new THREE.Vector2(0.24, 0.16),
      new THREE.Vector2(0.37, 0.045),
      new THREE.Vector2(0.41, 0.0),
    ];
    const domeGeo = new THREE.LatheGeometry(domePts, 24);
    const outerBrassMat = createStylizedMaterial({ color: 0x996b24, metalness: 0.82, roughness: 0.24, rimColor: 0xffe4a8, side: THREE.FrontSide });
    outerBrassMat.envMapIntensity = 1.2;
    const innerGlowShadeMat = new THREE.MeshBasicMaterial({ color: 0xffe296, side: THREE.BackSide });
    const bulbPositions = [
      [-1.75, 3.38, -2.55],
      [-3.1, 3.55, -4.35],
      [3.6, 3.65, 2.2],
    ];
    for (const [lx, ly, lz] of bulbPositions) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.25, 8), mullionMat);
      rod.position.set(lx, ly + 0.72, lz);
      const lamp = new THREE.Mesh(domeGeo, outerBrassMat);
      lamp.position.set(lx, ly, lz);
      const lampInner = new THREE.Mesh(domeGeo, innerGlowShadeMat);
      lampInner.scale.setScalar(0.97);
      lampInner.position.set(lx, ly, lz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff8d9 }));
      bulb.position.set(lx, ly + 0.05, lz);
      const cone = ModelFactory.createVolumetricShaft(0.28, 1.15, 2.1, 0xffd284, 0.095);
      cone.position.set(lx, ly - 1.05, lz);
      cone.userData.skipNormalOutline = true;
      if (cone.userData.animatedShaderMat) this.animatedShaderMats.push(cone.userData.animatedShaderMat);
      this.group.add(rod, lamp, lampInner, bulb, cone);
      const pt = new THREE.PointLight(0xffcb78, 6.4, 11.5, 1.7);
      pt.position.set(lx, ly - 0.28, lz);
      this.group.add(pt);
      this.warmLights.push(pt);
      this.lights.push(pt);
    }

    // Moody Pre-Dawn Bakery Chiaroscuro: Deep Shadowed Ceiling & Corners + Glowing Hearth/Pendant Pools + Cool Rainy Right Glass!
    const hemi = new THREE.HemisphereLight(0xb89674, 0x1d110d, 0.19);
    this.group.add(hemi);
    this.lights.push(hemi);

    const sun = new THREE.DirectionalLight(0xffbe75, 0.85);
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

    // Concept-matched luscious pastel rose-pink buttercream 2-tier cake with silky piped shells & scalloped garlands!
    const pinkFrostingMat = createStylizedMaterial({
      color: 0xf79ec0,
      roughness: 0.4,
      rimColor: 0xffe0ee,
      rimStrength: 0.24,
      halftoneStrength: 0.04,
      sssColor: 0xff7da8,
      sssStrength: 0.34,
    });
    const trimFrostingMat = createStylizedMaterial({
      color: 0xffc6df,
      roughness: 0.34,
      rimColor: 0xffffff,
      rimStrength: 0.2,
      halftoneStrength: 0.03,
      sssColor: 0xff9ec4,
      sssStrength: 0.26,
    });

    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.355, 0.24, 28), pinkFrostingMat);
    tier1.position.y = 0.355;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.245, 0.2, 24), pinkFrostingMat);
    tier2.position.y = 0.575;
    g.add(tier1, tier2);

    // Delicate piped buttercream pearl shell borders around base & top rims of Tier 1 & Tier 2 (no harsh outline gaps!)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const bead1 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 7), trimFrostingMat);
      bead1.scale.set(1.15, 0.85, 1.15);
      bead1.position.set(Math.cos(a) * 0.352, 0.252, Math.sin(a) * 0.352);
      const top1 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 7), trimFrostingMat);
      top1.scale.set(1.1, 0.85, 1.1);
      top1.position.set(Math.cos(a) * 0.335, 0.48, Math.sin(a) * 0.335);
      g.add(bead1, top1);
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const bead2 = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 7), trimFrostingMat);
      bead2.scale.set(1.1, 0.85, 1.1);
      bead2.position.set(Math.cos(a) * 0.242, 0.488, Math.sin(a) * 0.242);
      const top2 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 7), trimFrostingMat);
      top2.scale.set(1.1, 0.92, 1.1);
      top2.position.set(Math.cos(a) * 0.222, 0.682, Math.sin(a) * 0.222);
      g.add(bead2, top2);
    }
    // Delicate nestled scalloped buttercream garlands hugging both tiers cleanly
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const swag1 = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0085, 6, 12, Math.PI), trimFrostingMat);
      swag1.position.set(Math.cos(a) * 0.348, 0.435, Math.sin(a) * 0.348);
      swag1.rotation.y = -a + Math.PI / 2;
      swag1.rotation.z = Math.PI;
      swag1.userData.skipNormalOutline = true;
      g.add(swag1);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const swag2 = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0075, 6, 12, Math.PI), trimFrostingMat);
      swag2.position.set(Math.cos(a) * 0.238, 0.635, Math.sin(a) * 0.238);
      swag2.rotation.y = -a + Math.PI / 2;
      swag2.rotation.z = Math.PI;
      swag2.userData.skipNormalOutline = true;
      g.add(swag2);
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
