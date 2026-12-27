import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { ModelFactory } from './ModelFactory';
import { createStandMixer, createBrickHearthOven, createRecipePedestal } from './HeroProps';
import { WEAPON_ORDER, WEAPON_SPECS, WeaponId } from './WeaponTypes';

let cachedFlourDustTex: THREE.CanvasTexture | null = null;
let cachedTownhouseTex: THREE.CanvasTexture | null = null;
let cachedRainGlassTex: THREE.CanvasTexture | null = null;
let cachedRainySkyTex: THREE.CanvasTexture | null = null;
let cachedContactShadowTex: THREE.CanvasTexture | null = null;
let cachedPaintedBowlTex: THREE.CanvasTexture | null = null;
let cachedSpunBrassTex: THREE.CanvasTexture | null = null;

function getPaintedSteelBowlTex(): THREE.CanvasTexture {
  if (cachedPaintedBowlTex) return cachedPaintedBowlTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Hand-painted brushed stainless-steel studio reflection (luminous warm ivory left + dark steel contrast ribbon + cool rainy window gleam right!)
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0.0, '#969fa8');
  g.addColorStop(0.14, '#dfe3e6');
  g.addColorStop(0.26, '#fffcf4');
  g.addColorStop(0.39, '#b8c0c8');
  g.addColorStop(0.54, '#6d7680');
  g.addColorStop(0.7, '#a8bccf');
  g.addColorStop(0.84, '#e2ebf2');
  g.addColorStop(0.94, '#b4bec8');
  g.addColorStop(1.0, '#969fa8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  // Subtle underside grounding reflection + bright specular lip highlight at top rim
  const vg = ctx.createLinearGradient(0, 0, 0, 256);
  vg.addColorStop(0.0, 'rgba(32, 30, 36, 0.24)');
  vg.addColorStop(0.32, 'rgba(32, 30, 36, 0.06)');
  vg.addColorStop(0.72, 'rgba(255, 255, 255, 0.12)');
  vg.addColorStop(1.0, 'rgba(255, 252, 245, 0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 512, 256);
  // Fine horizontal brushed stainless micro-grooves
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  for (let y = 4; y < 256; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  cachedPaintedBowlTex = new THREE.CanvasTexture(c);
  cachedPaintedBowlTex.wrapS = THREE.RepeatWrapping;
  cachedPaintedBowlTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPaintedBowlTex;
}

function getSpunBrassTex(): THREE.CanvasTexture {
  if (cachedSpunBrassTex) return cachedSpunBrassTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Rich antique aged burnished brass exterior (dark bronze shadow -> warm burnished gold specular band -> dark bronze!)
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0.0, '#4a3518');
  g.addColorStop(0.22, '#926f32');
  g.addColorStop(0.38, '#dfc06e');
  g.addColorStop(0.56, '#7a5924');
  g.addColorStop(0.78, '#422e14');
  g.addColorStop(0.92, '#a67f3a');
  g.addColorStop(1.0, '#4a3518');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  const vg = ctx.createLinearGradient(0, 0, 0, 256);
  vg.addColorStop(0.0, 'rgba(24, 16, 8, 0.34)');
  vg.addColorStop(0.45, 'rgba(255, 236, 175, 0.14)');
  vg.addColorStop(1.0, 'rgba(20, 13, 6, 0.38)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 512, 256);
  cachedSpunBrassTex = new THREE.CanvasTexture(c);
  cachedSpunBrassTex.wrapS = THREE.RepeatWrapping;
  cachedSpunBrassTex.colorSpace = THREE.SRGBColorSpace;
  return cachedSpunBrassTex;
}

function getContactShadowTex(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(18, 10, 6, 0.72)');
  g.addColorStop(0.5, 'rgba(22, 12, 8, 0.42)');
  g.addColorStop(0.82, 'rgba(26, 14, 9, 0.12)');
  g.addColorStop(1.0, 'rgba(26, 14, 9, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedContactShadowTex = new THREE.CanvasTexture(c);
  cachedContactShadowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedContactShadowTex;
}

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
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  // Crisp 1024px hand-illustrated twilight rainy brick townhouse facade (Arcane / Act 1 concept art!)
  ctx.fillStyle = '#28313f';
  ctx.fillRect(0, 0, 1024, 1024);
  const brickTones = ['#39404f', '#464552', '#313948', '#4c4652', '#3d3c4a'];
  for (let row = 0; row < 64; row++) {
    const y = row * 16;
    const off = (row % 2) * 20;
    for (let x = -20; x < 1024; x += 40) {
      ctx.fillStyle = brickTones[(row * 7 + Math.abs(x) * 3) % brickTones.length];
      ctx.fillRect(x + off + 1, y + 1, 38, 14);
    }
  }
  // Ornate stepped stone roofline cornice, dentils & horizontal stringcourses
  ctx.fillStyle = '#1b222e';
  ctx.fillRect(0, 0, 1024, 52);
  ctx.fillStyle = '#4a5568';
  ctx.fillRect(0, 52, 1024, 16);
  for (let dx = 10; dx < 1024; dx += 28) {
    ctx.fillStyle = '#242d3c';
    ctx.fillRect(dx, 68, 14, 14);
  }
  ctx.fillStyle = '#485263';
  ctx.fillRect(0, 712, 1024, 22);
  ctx.fillStyle = '#181f2b';
  ctx.fillRect(0, 734, 1024, 6);

  // Recessed multi-pane townhouse apartment windows with stone lintels, sills, curtains & glowing warm lamps!
  const cols = [94, 410, 726];
  const rows = [124, 412];
  for (let ri = 0; ri < rows.length; ri++) {
    for (let ci = 0; ci < cols.length; ci++) {
      const wx = cols[ci];
      const wy = rows[ri];
      const warm = (ri + ci) % 2 === 0;
      // Stone lintel & molded sill with ink outline
      ctx.fillStyle = '#535e70';
      ctx.fillRect(wx - 16, wy - 24, 228, 22);
      ctx.fillRect(wx - 12, wy + 224, 220, 20);
      ctx.strokeStyle = '#141922';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx - 16, wy - 24, 228, 22);
      ctx.strokeRect(wx - 12, wy + 224, 220, 20);
      // Dark window recess
      ctx.fillStyle = '#121822';
      ctx.fillRect(wx, wy, 196, 224);
      // Interior window glass gradient
      const g = ctx.createLinearGradient(wx, wy, wx, wy + 224);
      if (warm) {
        g.addColorStop(0.0, '#30343e');
        g.addColorStop(0.45, '#8a6c48');
        g.addColorStop(0.85, '#d6aa6b');
        g.addColorStop(1.0, '#f2cc85');
      } else {
        g.addColorStop(0.0, '#1e2c3d');
        g.addColorStop(0.6, '#344c66');
        g.addColorStop(1.0, '#4d6c8a');
      }
      ctx.fillStyle = g;
      ctx.fillRect(wx + 12, wy + 12, 172, 200);
      // Soft draped curtain silhouettes inside lit rooms
      if (warm) {
        ctx.fillStyle = 'rgba(28, 26, 36, 0.45)';
        ctx.fillRect(wx + 12, wy + 12, 32, 200);
        ctx.fillRect(wx + 152, wy + 12, 32, 200);
      }
      // Crisp 6-pane sash mullions
      ctx.fillStyle = '#161d29';
      ctx.fillRect(wx + 94, wy + 12, 8, 200);
      ctx.fillRect(wx + 12, wy + 104, 172, 10);
      ctx.fillRect(wx + 12, wy + 56, 172, 4);
      ctx.fillRect(wx + 12, wy + 158, 172, 4);

      // Wrought-iron New York fire escape balcony + diagonal ladder on right column!
      if (ci === 2) {
        ctx.strokeStyle = '#11161f';
        ctx.lineWidth = 5;
        ctx.strokeRect(wx - 18, wy + 136, 232, 88);
        for (let rx = wx - 2; rx < wx + 210; rx += 20) {
          ctx.beginPath();
          ctx.moveTo(rx, wy + 136);
          ctx.lineTo(rx, wy + 224);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(wx + 24, wy + 224);
        ctx.lineTo(wx + 158, wy + 408);
        ctx.moveTo(wx + 46, wy + 224);
        ctx.lineTo(wx + 180, wy + 408);
        ctx.stroke();
      }
    }
  }

  // Ground-floor dark emerald-green striped café awning with scalloped edge + warm glowing bakery-street storefront!
  ctx.fillStyle = '#153630';
  ctx.fillRect(24, 742, 976, 98);
  ctx.fillStyle = '#205046';
  for (let ax = 24; ax < 1000; ax += 72) {
    ctx.fillRect(ax, 742, 36, 98);
  }
  ctx.strokeStyle = '#0e181a';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 742, 976, 98);

  const shopG = ctx.createLinearGradient(0, 846, 0, 1008);
  shopG.addColorStop(0.0, '#68543a');
  shopG.addColorStop(0.5, '#ba935a');
  shopG.addColorStop(1.0, '#e8c482');
  ctx.fillStyle = shopG;
  ctx.fillRect(68, 848, 888, 158);
  // Café window interior dividers & warm pendant lamp silhouettes
  ctx.fillStyle = '#161c26';
  ctx.fillRect(356, 848, 14, 158);
  ctx.fillRect(654, 848, 14, 158);
  ctx.strokeStyle = '#131922';
  ctx.lineWidth = 10;
  ctx.strokeRect(68, 848, 888, 158);

  // Subtle rainy twilight blue atmospheric wash over facade
  ctx.fillStyle = 'rgba(62, 98, 130, 0.22)';
  ctx.fillRect(0, 0, 1024, 1024);

  cachedTownhouseTex = new THREE.CanvasTexture(c);
  cachedTownhouseTex.colorSpace = THREE.SRGBColorSpace;
  cachedTownhouseTex.anisotropy = 8;
  return cachedTownhouseTex;
}

function getRainGlassTex(): THREE.CanvasTexture {
  if (cachedRainGlassTex) return cachedRainGlassTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 1024);
  // Subtle rainy glass mist vignette
  const bg = ctx.createLinearGradient(0, 0, 0, 1024);
  bg.addColorStop(0.0, 'rgba(128, 174, 212, 0.22)');
  bg.addColorStop(0.5, 'rgba(98, 146, 188, 0.12)');
  bg.addColorStop(1.0, 'rgba(130, 176, 215, 0.24)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 1024);

  // Crisp wind-blown diagonal falling rain sheets (unmistakably pouring rain across twilight glass!)
  for (let i = 0; i < 320; i++) {
    const x = (i * 73) % 512;
    const y = (i * 119) % 1024;
    const len = 78 + (i % 6) * 38;
    const alpha = 0.22 + (i % 5) * 0.1;
    ctx.strokeStyle = `rgba(210, 236, 255, ${alpha})`;
    ctx.lineWidth = i % 3 === 0 ? 2.0 : 1.25;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.15, y + len);
    ctx.stroke();
  }
  // Glistening vertical water rivulets & specular raindrops clinging to window glass!
  for (let i = 0; i < 95; i++) {
    const x = ((i * 89) % 496) + 8;
    const y = (i * 149) % 940;
    const h = 42 + (i % 6) * 28;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(190, 228, 255, 0.0)');
    g.addColorStop(0.7, 'rgba(212, 238, 255, 0.36)');
    g.addColorStop(1, 'rgba(242, 250, 255, 0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 2.5, h);
    ctx.beginPath();
    ctx.arc(x + 1.2, y + h, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  cachedRainGlassTex = new THREE.CanvasTexture(c);
  cachedRainGlassTex.wrapS = THREE.RepeatWrapping;
  cachedRainGlassTex.wrapT = THREE.RepeatWrapping;
  cachedRainGlassTex.repeat.set(3, 1);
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
  onDevPickupWeapon?: (tool: WeaponId) => void;
  onDevUnlockAll?: () => void;
  onDevEquipBareHands?: () => void;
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
  public stage: 'cookies_mix' | 'cookies_oven' | 'cake_frost' | 'brulee_torch' | 'abduction' | 'done' | 'dev_range' =
    'cookies_mix';

  public cakeMesh!: THREE.Group;
  public cakeDollops = 0;
  public bruleeMeshes: THREE.Mesh[] = [];
  public bruleeTorched = [false, false, false];
  public devTargetMeshes: THREE.Mesh[] = [];
  private devTargetRigs: { group: THREE.Group; hitWobble: number; pos: THREE.Vector3 }[] = [];
  private devPedestalSpinners: { obj: THREE.Object3D; baseY: number; phase: number }[] = [];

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
    this.devTargetMeshes = [];
    this.devTargetRigs = [];
    this.devPedestalSpinners = [];
    this.animatedShaderMats = [];
    this.standMixerProp = null;
    this.brickOvenProp = null;
    this.recipePedestalProp = null;
    this.chefAvatar = null;
    this.hasPrevPlayerPos = false;
  }

  public build(scene: THREE.Scene, physics: PhysicsWorld, devRange = false): void {
    this.dispose();

    this.bruleeTorched = [false, false, false];
    this.cakeDollops = 0;
    this.stage = devRange ? 'dev_range' : 'cookies_mix';
    this.abductionTimer = 0;
    this.abductionTriggered = devRange;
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
    const ceilingPbr = ProceduralPBR.bakeryCeiling(3, 3);
    const ceilingMat = createStylizedMaterial({
      map: ceilingPbr.map,
      normalMap: ceilingPbr.normalMap,
      normalScale: 0.7,
      roughnessMap: ceilingPbr.roughnessMap,
      rimColor: 0xc29e74,
      rimStrength: 0.06,
    });
    const ceilingBeamMat = createStylizedMaterial({
      color: 0x2a1c15,
      roughness: 0.88,
      rimColor: 0x997856,
      rimStrength: 0.06,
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
    // Unlit translucent rain-streak storefront glass so pouring diagonal rain & droplets stay crisp against dark twilight!
    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xb8d4eb,
      map: rainGlassTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const rightWindowGlass = addBox(6.4, 2.48, 0, 0.1, 3.12, 12.6, glassMat, true);
    rightWindowGlass.userData.skipNormalOutline = true;

    // Cozy Enclosed Aged Smoky Plaster Ceiling + Dark Timber Loft Beams
    addBox(0, 4.6, 0, 16, 0.4, 14, ceilingMat, true);
    for (const bz of [-4.6, -2.0, 0.8, 3.8]) {
      addBox(0, 4.34, bz, 15.6, 0.22, 0.24, ceilingBeamMat, false);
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
      color: 0xbcc4cc,
      roughness: 0.28,
      metalness: 0.62,
      rimColor: 0xd8e0e8,
      rimStrength: 0.16,
    });
    steelMat.envMapIntensity = 0.95;

    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTex(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const addContactShadow = (x: number, y: number, z: number, sx: number, sz: number, opacity = 1.0) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        opacity < 0.99 ? contactShadowMat.clone() : contactShadowMat
      );
      if (opacity < 0.99) (m.material as THREE.MeshBasicMaterial).opacity = opacity;
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.userData.skipNormalOutline = true;
      this.group.add(m);
    };

    // Center Butcher-Block Prep Island with Paneled Walnut Drawers, Deep Lip Shadow & Curved Iron Pulls!
    addBox(0, 0.48, -0.5, 5.2, 0.96, 1.66, baseCabinetMat, true);
    addBox(0, 1.0, -0.5, 5.5, 0.12, 1.84, woodMat, true, false);
    // Grounding shadow under prep island base onto reflective checkerboard floor!
    addContactShadow(0, 0.012, -0.5, 6.2, 2.55, 0.72);
    // Deep crisp overhang shadow band directly beneath butcher-block countertop lip!
    for (const faceZ of [0.34, -1.34]) {
      const lipShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x120905, transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide })
      );
      lipShadow.position.set(0, 0.88, faceZ + (faceZ > 0 ? 0.018 : -0.018));
      lipShadow.userData.skipNormalOutline = true;
      this.group.add(lipShadow);

      for (const dx of [-1.88, -0.62, 0.62, 1.88]) {
        // Recessed cabinet door panel + upper drawer + curved antique cast-iron cup pull!
        addBox(dx, 0.36, faceZ, 1.08, 0.56, 0.04, cabinetTrimMat, false);
        addBox(dx, 0.78, faceZ, 1.08, 0.18, 0.04, cabinetTrimMat, false);
        const pull = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 7, 14, Math.PI), mullionMat);
        pull.rotation.z = Math.PI;
        pull.position.set(dx, 0.78, faceZ + (faceZ > 0 ? 0.032 : -0.032));
        this.group.add(pull);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), mullionMat);
        knob.position.set(dx + 0.42, 0.48, faceZ + (faceZ > 0 ? 0.04 : -0.04));
        this.group.add(knob);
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
    // Cast-iron stove burner grates on top of the stainless range + Left-Wall Shelves Stocked with Ceramic Plates & Jars!
    for (const gz of [-2.45, -1.7, -0.95]) {
      addBox(-5.85, 1.02, gz, 0.85, 0.035, 0.58, mullionMat, false);
    }
    const ceramicPlateMat = createStylizedMaterial({ color: 0xe6dfd0, roughness: 0.32, rimColor: 0xfff5e4, rimStrength: 0.12 });
    for (const sy of [2.05, 2.78]) {
      addBox(-6.28, sy, -3.2, 0.48, 0.07, 4.2, woodMat, false);
      // Stacked ceramic plates & pantry canisters above the stove & burgundy stand mixer (exact left edge of concept art!)
      for (let p = 0; p < 4; p++) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.025, 14), ceramicPlateMat);
        plate.position.set(-6.22, sy + 0.05 + p * 0.03, -2.05);
        this.group.add(plate);
      }
      for (const jz of [-4.4, -3.7, -2.95, -1.35]) {
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.24, 10), ceramicPlateMat);
        jar.position.set(-6.22, sy + 0.16, jz);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.035, 10), brassMat);
        lid.position.y = 0.13;
        jar.add(lid);
        this.group.add(jar);
      }
    }

    // Island Tabletop Bakery Props (Generous Painterly Flour Clouds + Sculpted Lathe Stainless Bowls + Wire Whisks + Rolling Pin + Pastry Board!)
    const flourPatchMat = new THREE.MeshStandardMaterial({
      map: getFlourDustTex(),
      roughness: 0.98,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    for (const [fx, fz, fr, rot] of [
      [-1.45, -0.35, 1.15, 0.4],
      [-2.05, -0.58, 1.25, 1.8],
      [-0.85, -0.15, 0.92, 0.9],
      [0.85, -0.45, 0.84, 2.6],
    ]) {
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(fr * 2, fr * 1.65), flourPatchMat);
      fp.rotation.x = -Math.PI / 2;
      fp.rotation.z = rot;
      fp.position.set(fx, 1.066, fz);
      this.group.add(fp);
    }
    // Small wooden pastry board with unbaked dough biscuits at far-left corner of island (concept art detail!)
    addBox(-2.22, 1.075, -0.96, 0.52, 0.03, 0.36, woodMat, false);
    for (const [bx, bz] of [[-2.34, -0.92], [-2.18, -0.98], [-2.06, -0.91]]) {
      const bisc = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 7), createStylizedMaterial({ color: 0xd9be94, roughness: 0.86 }));
      bisc.scale.set(1.1, 0.42, 0.95);
      bisc.position.set(bx, 1.105, bz);
      this.group.add(bisc);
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
    // Hand-Painted Brushed Chrome Stainless Mixing Bowls (gleaming silver-ivory & cool blue reflections — NEVER muddy grey!)
    const paintedBowlTex = getPaintedSteelBowlTex();
    const bowlChromeMat = createStylizedMaterial({
      color: 0xffffff,
      map: paintedBowlTex,
      emissive: 0xbcc4cc,
      emissiveIntensity: 0.42,
      roughness: 0.22,
      metalness: 0.18,
      rimColor: 0xf8fbff,
      rimStrength: 0.28,
    });
    bowlChromeMat.emissiveMap = paintedBowlTex;
    bowlChromeMat.envMapIntensity = 0.65;

    const bowlGeo = new THREE.LatheGeometry(bowlPts, 24);
    for (const [bx, bz, sc, rotY] of [
      [-1.02, -0.66, 1.18, 0.4],
      [1.06, -0.14, 1.15, -0.55],
      [-0.42, -1.06, 0.82, 1.1],
    ]) {
      const bGrp = new THREE.Group();
      bGrp.position.set(bx, 1.06, bz);
      bGrp.scale.setScalar(sc);
      bGrp.rotation.y = rotY;
      const bowl = new THREE.Mesh(bowlGeo, bowlChromeMat);
      // 3D Domed Whipped Yellow-Ivory Cake Batter visible right over the gleaming rim!
      const batter = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
        createStylizedMaterial({ color: 0xf2de9e, roughness: 0.38, rimColor: 0xfff8de, rimStrength: 0.14 })
      );
      batter.scale.set(1.0, 0.28, 1.0);
      batter.position.y = 0.178;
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
      // Soft grounded dark contact shadow anchoring every stainless bowl onto the butcher-block!
      addContactShadow(bx, 1.064, bz, 0.56 * sc, 0.56 * sc, 0.85);
    }
    const islandPin = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.46, 12), woodMat);
    islandPin.rotation.z = Math.PI / 2;
    islandPin.rotation.y = 0.25;
    islandPin.position.set(-1.28, 1.1, 0.06);
    this.group.add(islandPin);
    addContactShadow(-1.28, 1.064, 0.06, 0.56, 0.18, 0.78);
    addContactShadow(-0.62, 1.064, -1.05, 0.34, 0.34, 0.78);
    addContactShadow(0, 1.064, -0.5, 0.85, 0.85, 0.82);
    addContactShadow(-1.68, 1.064, -0.22, 1.25, 0.96, 0.74);

    // Window Café Counter Bar & 2 Sculpted Wooden Barstools Clearly Framed on Right Checkerboard Floor!
    addBox(5.72, 1.08, 0.0, 0.78, 0.1, 11.4, woodMat, true, false);
    for (const sz of [-2.4, 0.42, 1.48, 2.8]) {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.075, 16), woodMat);
      seat.position.set(4.7, 0.75, sz);
      this.group.add(seat);
      const rung = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.015, 6, 14), darkWalnutMat);
      rung.rotation.x = Math.PI / 2;
      rung.position.set(4.7, 0.26, sz);
      this.group.add(rung);
      for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.75, 8), darkWalnutMat);
        leg.position.set(4.7 + lx, 0.375, sz + lz);
        leg.rotation.z = lx > 0 ? 0.08 : -0.08;
        leg.rotation.x = lz > 0 ? -0.08 : 0.08;
        this.group.add(leg);
      }
      addContactShadow(4.7, 0.014, sz, 0.74, 0.74, 0.72);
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

    // Room-Wide Seamless Planar Floor Reflection + Uniform 1:1 Quarry Tile Surface (muted antique quarry stone sheen — ZERO neon reflection!)
    const bakeryMirror = new Reflector(new THREE.PlaneGeometry(16, 14), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x52463d,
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
        opacity: 0.82,
        rimColor: 0x64788c,
        rimStrength: 0.06,
      })
    );
    mirrorTint.rotation.x = -Math.PI / 2;
    mirrorTint.position.set(0, 0.008, 0);
    mirrorTint.receiveShadow = true;
    mirrorTint.userData.skipNormalOutline = true;
    this.group.add(bakeryMirror, mirrorTint);

    // Ultra-subtle muted kitchen flour dust motes (ZERO neon pink/yellow confetti sparkles!)
    const flourDust = ModelFactory.createAmbientParticles(
      65,
      new THREE.Vector3(-7, 0.6, -6),
      new THREE.Vector3(7, 3.8, 6),
      [0xd8ccb8, 0xbdb09c],
      0.032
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

    // Subtle misty lilac reflection pool on wet asphalt right under the hovering saucer (muted rainy street reflection!)
    const saucerStreetGlow = new THREE.Mesh(
      new THREE.CircleGeometry(3.8, 24),
      new THREE.MeshBasicMaterial({ color: 0x8a72a8, transparent: true, opacity: 0.28, depthWrite: false })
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

    // Classic Rainy Streetlamp positioned cleanly to the RIGHT of the saucer beam (NEVER overlapping the saucer rim!)
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.6, 8), mullionMat);
    lampPost.position.set(14.6, 1.8, -2.0);
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.8), mullionMat);
    lampArm.position.set(14.6, 3.55, -2.4);
    const lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe2b2 }));
    lampGlow.position.set(14.6, 3.45, -2.74);
    this.group.add(lampPost, lampArm, lampGlow);

    // Silhouetted Rain-Soaked Parked Vintage Sedan down on the Wet Street below the Saucer & Streetlamp (concept art detail!)
    const parkedCar = new THREE.Group();
    parkedCar.position.set(16.6, -0.18, -4.6);
    parkedCar.scale.setScalar(0.82);
    const carMat = createStylizedMaterial({ color: 0x182232, metalness: 0.72, roughness: 0.22, rimColor: 0x82a4cc, rimStrength: 0.42 });
    const carBody = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 3.2), carMat);
    carBody.position.y = 0.48;
    const carCabin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.44, 1.65), carMat);
    carCabin.position.set(0, 0.9, -0.15);
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff5a52 });
    for (const tx of [-0.5, 0.5]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.08), tailMat);
      tail.position.set(tx, 0.54, 1.62);
      parkedCar.add(tail);
    }
    parkedCar.add(carBody, carCabin);
    parkedCar.traverse((o) => {
      o.userData.skipNormalOutline = true;
    });
    this.group.add(parkedCar);

    // Sleek Multi-Tier Gunmetal-Metallic Violet-Cyan Alien Saucer Tilted Slightly Toward Window so Glowing Underside Ring & 14 Portholes Shine Clearly!
    const streetSaucer = new THREE.Group();
    streetSaucer.position.set(16.0, 4.3, -6.1);
    streetSaucer.scale.setScalar(0.82);
    streetSaucer.rotation.set(0.06, 0.0, 0.22);
    const saucerHullMat = createStylizedMaterial({
      color: 0x222c42,
      metalness: 0.86,
      roughness: 0.18,
      rimColor: 0x9ed8ff,
      rimStrength: 0.92,
    });
    const saucerPts = [
      new THREE.Vector2(0.01, -0.34),
      new THREE.Vector2(0.92, -0.3),
      new THREE.Vector2(1.96, -0.16),
      new THREE.Vector2(2.48, -0.02),
      new THREE.Vector2(2.4, 0.1),
      new THREE.Vector2(1.74, 0.24),
      new THREE.Vector2(1.06, 0.32),
      new THREE.Vector2(0.01, 0.34),
    ];
    const sHull = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 32), saucerHullMat);
    const sDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.98, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      createStylizedMaterial({
        color: 0x2e5c72,
        emissive: 0x42bcd2,
        emissiveIntensity: 0.38,
        metalness: 0.52,
        roughness: 0.14,
        rimColor: 0x9cf4ff,
        rimStrength: 0.78,
      })
    );
    sDome.position.y = 0.22;
    const sRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.26, 0.06, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0xc280f0 })
    );
    sRing.rotation.x = Math.PI / 2;
    sRing.position.y = -0.06;
    const rimLightMat = new THREE.MeshBasicMaterial({ color: 0xf8e2ff });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), rimLightMat);
      orb.position.set(Math.cos(a) * 1.92, -0.15, Math.sin(a) * 1.92);
      streetSaucer.add(orb);
    }
    const sCore = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.46, 0.12, 16), new THREE.MeshBasicMaterial({ color: 0xf0f8ff }));
    sCore.position.y = -0.3;
    // Luminous misty lilac-violet tractor beam veiled in rain (matches Act 1 concept art eerie alien glow without tinting bakery floor!)
    const sBeamOuter = ModelFactory.createVolumetricShaft(0.52, 2.45, 7.8, 0xb886e6, 0.4);
    sBeamOuter.position.y = -4.1;
    const sBeamCore = ModelFactory.createVolumetricShaft(0.24, 1.02, 7.6, 0xf2e8ff, 0.36);
    sBeamCore.position.y = -4.0;
    if (sBeamOuter.userData.animatedShaderMat) this.animatedShaderMats.push(sBeamOuter.userData.animatedShaderMat);
    if (sBeamCore.userData.animatedShaderMat) this.animatedShaderMats.push(sBeamCore.userData.animatedShaderMat);
    streetSaucer.add(sHull, sDome, sRing, sCore, sBeamOuter, sBeamCore);
    streetSaucer.traverse((o) => {
      o.userData.skipNormalOutline = true;
    });
    streetSaucer.visible = !devRange;
    this.group.add(streetSaucer);

    // Desaturated Rainy Storm-Slate Blue + Whisper of Twilight Lavender (keeps right checkerboard tiles cool rainy grey-blue, ZERO neon pink floor!)
    const twilightFill = new THREE.PointLight(0x7592ab, 4.8, 16, 1.45);
    twilightFill.position.set(5.2, 2.6, -1.2);
    const saucerRimFill = new THREE.PointLight(0x7d7ea6, 1.2, 12, 1.6);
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
    // HERO PROP #1: ARTICULATED BRICK HEARTH OVEN (-0.32, 0, -5.85, commanding concept-art scale!)
    // =========================================================================
    this.brickOvenProp = createBrickHearthOven();
    this.brickOvenProp.group.position.set(-0.32, 0, -5.85);
    this.brickOvenProp.group.scale.set(1.14, 1.12, 1.0);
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

    this.ovenLight = new THREE.PointLight(0xeb9246, 8.6, 13.5, 1.48);
    this.ovenLight.position.set(0, 1.65, -4.35);
    this.group.add(this.ovenLight);
    this.lights.push(this.ovenLight);

    // Station 1: Galaxy Cookie Dough Prep (Left-front of center island: x = -1.68, z = -0.22 — angled naturally between hands!)
    this.cookieTrayOnCounter = this.createCookieTray(false);
    this.cookieTrayOnCounter.position.set(-1.68, 1.08, -0.2);
    this.cookieTrayOnCounter.scale.setScalar(1.16);
    this.cookieTrayOnCounter.rotation.y = 0.16;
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

    // Deep Sculpted Vintage Spun-Brass Industrial Barn-Dome Hanging Pendant Lamps (bottom-to-top Lathe points = outward normals!)
    const domePts = [
      new THREE.Vector2(0.455, 0.005),
      new THREE.Vector2(0.475, 0.0),
      new THREE.Vector2(0.46, 0.025),
      new THREE.Vector2(0.39, 0.1),
      new THREE.Vector2(0.28, 0.2),
      new THREE.Vector2(0.14, 0.27),
      new THREE.Vector2(0.082, 0.31),
      new THREE.Vector2(0.075, 0.4),
      new THREE.Vector2(0.04, 0.42),
    ];
    const domeGeo = new THREE.LatheGeometry(domePts, 28);
    // Rich dark antique burnished brass outside (FrontSide) + BRIGHT warm glowing gold inner reflector (BackSide)!
    const spunBrassTex = getSpunBrassTex();
    const outerBrassMat = createStylizedMaterial({
      color: 0xffffff,
      map: spunBrassTex,
      emissive: 0xa8823c,
      emissiveIntensity: 0.36,
      metalness: 0.32,
      roughness: 0.34,
      rimColor: 0xd9bd7a,
      rimStrength: 0.18,
      side: THREE.FrontSide,
    });
    outerBrassMat.emissiveMap = spunBrassTex;
    outerBrassMat.envMapIntensity = 0.28;
    const innerGlowShadeMat = new THREE.MeshBasicMaterial({ color: 0xfff0bc, side: THREE.BackSide });
    const bulbPositions = [
      [-1.75, 3.28, -2.55],
      [-3.1, 3.46, -4.35],
      [3.6, 3.65, 2.2],
    ];
    for (const [lx, ly, lz] of bulbPositions) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.35, 8), mullionMat);
      rod.position.set(lx, ly + 0.85, lz);
      const lamp = new THREE.Mesh(domeGeo, outerBrassMat);
      lamp.position.set(lx, ly, lz);
      const lampInner = new THREE.Mesh(domeGeo, innerGlowShadeMat);
      lampInner.scale.setScalar(0.96);
      lampInner.position.set(lx, ly, lz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c8 }));
      bulb.position.set(lx, ly + 0.07, lz);
      const cone = ModelFactory.createVolumetricShaft(0.28, 1.15, 2.0, 0xdcc08e, 0.036);
      cone.position.set(lx, ly - 1.02, lz);
      cone.userData.skipNormalOutline = true;
      if (cone.userData.animatedShaderMat) this.animatedShaderMats.push(cone.userData.animatedShaderMat);
      this.group.add(rod, lamp, lampInner, bulb, cone);
      const pt = new THREE.PointLight(0xe6be82, 4.8, 11.0, 1.75);
      pt.position.set(lx, ly - 0.28, lz);
      this.group.add(pt);
      this.warmLights.push(pt);
      this.lights.push(pt);
    }

    // Moody Pre-Dawn Bakery Chiaroscuro: Deep Shadowed Ceiling & Corners + Glowing Hearth/Pendant Pools + Cool Rainy Right Glass!
    const hemi = new THREE.HemisphereLight(0xa68666, 0x170d0a, 0.14);
    this.group.add(hemi);
    this.lights.push(hemi);

    const sun = new THREE.DirectionalLight(0xffb668, 0.62);
    sun.position.set(-4.2, 7.2, -2.8);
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
    if (devRange) {
      this.buildDevWeaponArmory();
      scene.add(this.group);
      this.callbacks.onSubtitle(
        'DEV ARMORY',
        'Peaceful Bakery Testing Range — zero aliens! Walk up to any glowing weapon stand [E] to pick up & test all 11 weapons, or hit the gold stand to unlock everything at once.',
        6.5
      );
      this.callbacks.onObjective(
        'DEV ARMORY: Walk up to any weapon stand [E] • Test Fire, ADS, Reload & Targets!',
        new THREE.Vector3(-0.7, 1.45, 0.22),
        'ALL 11 WEAPONS'
      );
    } else {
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
  }

  private buildDevWeaponArmory(): void {
    const standMat = createStylizedMaterial({ color: 0x26293a, metalness: 0.45, roughness: 0.32, rimColor: 0x7a90a8 });
    const brassRingMat = createStylizedMaterial({ color: 0xdca84e, metalness: 0.55, roughness: 0.25 });
    const rackWoodMat = createStylizedMaterial({ color: 0x7c4e28, roughness: 0.58, rimColor: 0xe6b576, rimStrength: 0.14 });

    // Dedicated East Armory Display Table so East-side weapon stands sit solidly grounded on wood!
    const eastTableBase = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.96, 4.2), standMat);
    eastTableBase.position.set(4.85, 0.48, -0.5);
    const eastTableTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 4.4), rackWoodMat);
    eastTableTop.position.set(4.85, 1.01, -0.5);
    addInkOutline(eastTableTop, 1.02);
    this.group.add(eastTableBase, eastTableTop);

    // Arrange all 11 weapons cleanly on grounded Prep Island, West Range & East Armory Table!
    const weaponPlacements: [WeaponId, number, number, number][] = [
      // Prep Island (5 primary classics right in front of you! z = -1.12 behind cake/cookies)
      ['knife', -2.25, 1.06, -1.05],
      ['frosting', -1.12, 1.06, -1.05],
      ['torch', 0.0, 1.06, -1.05],
      ['shotgun', 1.12, 1.06, -1.05],
      ['waffle', 2.25, 1.06, -1.05],
      // West Stainless Range Counter (x = -5.55, y = 1.02)
      ['steam', -5.55, 1.02, -2.45],
      ['boomerang', -5.55, 1.02, -1.7],
      ['mixer', -5.55, 1.02, -0.95],
      // East Armory Table (x = 4.85, y = 1.06)
      ['cookie', 4.85, 1.06, -1.9],
      ['siphon', 4.85, 1.06, -0.5],
      ['rollingpin', 4.85, 1.06, 0.9],
    ];

    weaponPlacements.forEach(([weaponId, x, y, z], idx) => {
      const spec = WEAPON_SPECS[weaponId];
      const accent = spec.color;

      const plinth = new THREE.Group();
      plinth.position.set(x, y, z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.07, 14), standMat);
      base.position.y = 0.035;
      addInkOutline(base, 1.04);

      const glowRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.018, 8, 20),
        new THREE.MeshBasicMaterial({ color: accent })
      );
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.y = 0.075;

      const spinner = new THREE.Group();
      spinner.position.y = 0.32;
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        createStylizedMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.62, rimColor: 0xffffff })
      );
      addInkOutline(crystal, 1.06);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.19, 0.016, 8, 16),
        new THREE.MeshBasicMaterial({ color: accent })
      );
      halo.rotation.x = Math.PI * 0.35;
      spinner.add(crystal, halo);
      plinth.add(base, glowRing, spinner);
      this.group.add(plinth);
      this.devPedestalSpinners.push({ obj: spinner, baseY: 0.32, phase: idx * 0.65 });

      this.interactables.push({
        id: `dev_weapon_${weaponId}`,
        label: `Pick Up ${spec.name} [${spec.keyLabel}]`,
        position: new THREE.Vector3(x, y + 0.28, z),
        radius: 2.35,
        active: true,
        onInteract: () => {
          this.callbacks.onDevPickupWeapon?.(weaponId);
        },
      });
    });

    // Utility Station 1: GRAB ALL 11 WEAPONS (front-left of prep island)
    const allPlinth = new THREE.Group();
    allPlinth.position.set(-0.7, 1.06, 0.22);
    const allBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16), brassRingMat);
    allBase.position.y = 0.04;
    addInkOutline(allBase, 1.04);
    const allSpinner = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.16, 0),
      createStylizedMaterial({ color: 0xffae2b, emissive: 0xffae2b, emissiveIntensity: 0.72, rimColor: 0xffffff })
    );
    allSpinner.position.y = 0.36;
    addInkOutline(allSpinner, 1.06);
    allPlinth.add(allBase, allSpinner);
    this.group.add(allPlinth);
    this.devPedestalSpinners.push({ obj: allSpinner, baseY: 0.36, phase: 0 });
    this.interactables.push({
      id: 'dev_unlock_all',
      label: 'Unlock ALL 11 Weapons (1-9/0/- or SWAP)',
      position: new THREE.Vector3(-0.7, 1.36, 0.22),
      radius: 2.5,
      active: true,
      onInteract: () => {
        this.callbacks.onDevUnlockAll?.();
      },
    });

    // Utility Station 2: BARE CHEF HANDS (front-right of prep island)
    const barePlinth = new THREE.Group();
    barePlinth.position.set(0.7, 1.06, 0.22);
    const bareBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.07, 14), standMat);
    bareBase.position.y = 0.035;
    addInkOutline(bareBase, 1.04);
    const bareSpinner = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.13, 0),
      createStylizedMaterial({ color: 0xfff0dc, emissive: 0x2cf4e6, emissiveIntensity: 0.45, rimColor: 0xffffff })
    );
    bareSpinner.position.y = 0.32;
    addInkOutline(bareSpinner, 1.06);
    barePlinth.add(bareBase, bareSpinner);
    this.group.add(barePlinth);
    this.devPedestalSpinners.push({ obj: bareSpinner, baseY: 0.32, phase: 2.1 });
    this.interactables.push({
      id: 'dev_bare_hands',
      label: 'Holster Weapons (Test Bare Chef Hands)',
      position: new THREE.Vector3(0.7, 1.36, 0.22),
      radius: 2.5,
      active: true,
      onInteract: () => {
        this.callbacks.onDevEquipBareHands?.();
      },
    });

    // 3 Harmless Non-Hostile Cardboard Bullseye Practice Targets (never move or attack — pure shooting fun!)
    const targetCoords: [number, number, number][] = [
      [-3.3, 0, -4.35],
      [2.6, 0, -4.35],
      [4.9, 0, -4.15],
    ];
    const postMat = createStylizedMaterial({ color: 0x6b472b, roughness: 0.72 });
    const outerTargetMat = createStylizedMaterial({ color: 0xfff3de, roughness: 0.55 });
    const midTargetMat = createStylizedMaterial({ color: 0xff3b5c, roughness: 0.48 });
    const bullTargetMat = createStylizedMaterial({
      color: 0x2cf4e6,
      emissive: 0x2cf4e6,
      emissiveIntensity: 0.42,
      roughness: 0.35,
    });

    targetCoords.forEach(([tx, ty, tz], idx) => {
      const tg = new THREE.Group();
      tg.position.set(tx, ty, tz);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 12), postMat);
      foot.position.y = 0.04;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.35, 10), postMat);
      post.position.y = 0.72;

      const board = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.07, 20), outerTargetMat);
      board.rotation.x = Math.PI / 2;
      board.position.set(0, 1.48, 0);
      addInkOutline(board, 1.04);
      board.userData.devTargetIdx = idx;

      const ringMid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 18), midTargetMat);
      ringMid.rotation.x = Math.PI / 2;
      ringMid.position.set(0, 1.48, 0.005);
      ringMid.userData.devTargetIdx = idx;

      const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 14), bullTargetMat);
      bull.rotation.x = Math.PI / 2;
      bull.position.set(0, 1.48, 0.01);
      bull.userData.devTargetIdx = idx;

      tg.add(foot, post, board, ringMid, bull);
      this.group.add(tg);
      this.devTargetMeshes.push(board, ringMid, bull);
      this.devTargetRigs.push({ group: tg, hitWobble: 0, pos: new THREE.Vector3(tx, 1.48, tz) });
    });
  }

  public onDevTargetHit(idx: number): THREE.Vector3 | null {
    const rig = this.devTargetRigs[idx];
    if (!rig) return null;
    rig.hitWobble = 1.0;
    return rig.pos.clone();
  }

  public queryDevTargetsInRadius(center: THREE.Vector3, radius: number): THREE.Vector3[] {
    const hits: THREE.Vector3[] = [];
    for (const rig of this.devTargetRigs) {
      if (rig.pos.distanceTo(center) <= radius + 0.55) {
        rig.hitWobble = 1.0;
        hits.push(rig.pos.clone());
      }
    }
    return hits;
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
      color: baked ? 0xb56d2c : 0xc27c3a,
      emissive: baked ? 0x5c2606 : 0x000000,
      emissiveIntensity: baked ? 0.28 : 0,
      roughness: 0.78,
      rimColor: 0xe6be82,
      rimStrength: 0.16,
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

    // Concept-matched luminous pastel rose-pink matte buttercream 2-tier cake with continuous touching scalloped swags & rosette knots!
    const pinkFrostingMat = createStylizedMaterial({
      color: 0xf599b8,
      roughness: 0.56,
      rimColor: 0xffebf2,
      rimStrength: 0.16,
      halftoneStrength: 0.04,
      sssColor: 0xe884a4,
      sssStrength: 0.16,
    });
    const trimFrostingMat = createStylizedMaterial({
      color: 0xffc4d8,
      roughness: 0.5,
      rimColor: 0xffffff,
      rimStrength: 0.14,
      halftoneStrength: 0.03,
      sssColor: 0xf2a6bf,
      sssStrength: 0.14,
    });

    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.355, 0.24, 28), pinkFrostingMat);
    tier1.position.y = 0.355;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.245, 0.2, 24), pinkFrostingMat);
    tier2.position.y = 0.575;
    g.add(tier1, tier2);

    // Plush piped buttercream pearl shell borders around base & top rims of Tier 1 & Tier 2
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const bead1 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 7), trimFrostingMat);
      bead1.scale.set(1.2, 0.9, 1.2);
      bead1.position.set(Math.cos(a) * 0.354, 0.255, Math.sin(a) * 0.354);
      const top1 = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 7), trimFrostingMat);
      top1.scale.set(1.16, 0.95, 1.16);
      top1.position.set(Math.cos(a) * 0.335, 0.484, Math.sin(a) * 0.335);
      g.add(bead1, top1);
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const bead2 = new THREE.Mesh(new THREE.SphereGeometry(0.027, 8, 7), trimFrostingMat);
      bead2.scale.set(1.16, 0.9, 1.16);
      bead2.position.set(Math.cos(a) * 0.244, 0.492, Math.sin(a) * 0.244);
      const top2 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 7), trimFrostingMat);
      top2.scale.set(1.14, 1.08, 1.14);
      top2.position.set(Math.cos(a) * 0.222, 0.688, Math.sin(a) * 0.222);
      g.add(bead2, top2);
    }
    // Continuous touching buttercream scalloped garlands with piped rosette knots at EVERY meeting point!
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const swag1 = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.015, 7, 14, Math.PI), trimFrostingMat);
      swag1.position.set(Math.cos(a) * 0.352, 0.436, Math.sin(a) * 0.352);
      swag1.rotation.y = -a + Math.PI / 2;
      swag1.rotation.z = Math.PI;
      swag1.userData.skipNormalOutline = true;
      const ka = ((i + 0.5) / 10) * Math.PI * 2;
      const knot1 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 7), trimFrostingMat);
      knot1.position.set(Math.cos(ka) * 0.358, 0.436, Math.sin(ka) * 0.358);
      g.add(swag1, knot1);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const swag2 = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.013, 7, 14, Math.PI), trimFrostingMat);
      swag2.position.set(Math.cos(a) * 0.242, 0.634, Math.sin(a) * 0.242);
      swag2.rotation.y = -a + Math.PI / 2;
      swag2.rotation.z = Math.PI;
      swag2.userData.skipNormalOutline = true;
      const ka = ((i + 0.5) / 8) * Math.PI * 2;
      const knot2 = new THREE.Mesh(new THREE.SphereGeometry(0.02, 7, 7), trimFrostingMat);
      knot2.position.set(Math.cos(ka) * 0.248, 0.634, Math.sin(ka) * 0.248);
      g.add(swag2, knot2);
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

    // Animate Dev Armory floating weapon plinths & target dummy spring wobble!
    for (const sp of this.devPedestalSpinners) {
      sp.obj.rotation.y += dt * 1.45;
      sp.obj.position.y = sp.baseY + Math.sin(this.animTime * 2.6 + sp.phase) * 0.045;
    }
    for (const tr of this.devTargetRigs) {
      if (tr.hitWobble > 0.001) {
        tr.hitWobble = Math.max(0, tr.hitWobble - dt * 2.4);
        tr.group.rotation.x = -Math.sin(tr.hitWobble * Math.PI * 3.5) * 0.34 * tr.hitWobble;
      } else {
        tr.group.rotation.x = 0;
      }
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
