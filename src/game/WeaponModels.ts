import * as THREE from 'three';
import { createStylizedMaterial } from '../engine/SpiderVerseShader';
import {
  BareChefHandsRig,
  createSeamlessBareChefHands,
  createSeamlessBareChefHandsRig,
} from './SculptedChefHand';
export type { BareChefHandsRig };

// ============================================================================
// Shared Articulated Hand & Weapon Rig Contracts (§2 of SPEC.md)
// ============================================================================

export interface FingerJointAngles {
  /** Inward curl around local X axis (radians, positive = curls toward palm, 0 = straight) */
  mcpCurl: number;
  pipCurl: number;
  dipCurl: number;
  /** Lateral finger spread around local Z/Y (radians, positive = away from middle finger / splay) */
  splay: number;
}

export interface ThumbPose {
  /** Carpometacarpal pitch (forward/across palm) & opposition yaw/roll */
  cmcPitch: number;
  cmcOppose: number;
  mcpCurl: number;
  ipCurl: number;
}

export interface HandPose {
  /** Position of hand root (wrist center) in weapon-rig local space */
  pos: [number, number, number];
  /** Euler XYZ rotation of hand root in weapon-rig local space */
  rot: [number, number, number];
  /** [index, middle, ring, pinky] */
  fingers: [FingerJointAngles, FingerJointAngles, FingerJointAngles, FingerJointAngles];
  thumb: ThumbPose;
  /** Optional wrist flexion (pitch) & radial/ulnar deviation (yaw) */
  wristPitch?: number;
  wristYaw?: number;
  visible?: boolean;
}

export interface FingerRig {
  mcp: THREE.Group;
  pip: THREE.Group;
  dip: THREE.Group;
}

export interface ThumbRig {
  /** Static anatomical opposition mount (holds ~48° opposition plane; never overwritten by applyHandPose) */
  base: THREE.Group;
  cmc: THREE.Group;
  mcp: THREE.Group;
  ip: THREE.Group;
}

export interface ChefHandRig {
  side: 'left' | 'right';
  root: THREE.Group;
  /** Child of root, angled downward/outward (-Y, +s*X) so forearm & sleeve stay clear of near-plane */
  forearmPivot: THREE.Group;
  /** Sibling of forearmPivot under root; wristPitch/wristYaw bend ONLY the hand without twisting the sleeve */
  wristPivot: THREE.Group;
  palm: THREE.Group;
  thumb: ThumbRig;
  /** [index, middle, ring, pinky] — children of wristPivot */
  fingers: [FingerRig, FingerRig, FingerRig, FingerRig];
}

export interface WeaponRigParts {
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftHandRig?: ChefHandRig;
  rightHandRig?: ChefHandRig;
  bladePivot?: THREE.Group;
  magazine?: THREE.Object3D;
  bagBody?: THREE.Object3D;
  flourMound?: THREE.Object3D;
  flourPour?: THREE.Object3D;
  bolt?: THREE.Object3D;
  pump?: THREE.Object3D;
  trigger?: THREE.Object3D;
  safetyLatch?: THREE.Object3D;
  hopperLid?: THREE.Object3D;
  crank?: THREE.Object3D;
  agitator?: THREE.Object3D;
  spinCore?: THREE.Object3D;
  wheel?: THREE.Object3D;
  needle?: THREE.Object3D;
  flame?: THREE.Group;
  muzzleFx?: THREE.Group;
  steamVentFx?: THREE.Group;
  shellPips?: THREE.Mesh[];
  clamshellPivot?: THREE.Group;
  lowerHandle?: THREE.Object3D;
  valveKnob?: THREE.Object3D;
  wandBallJoint?: THREE.Group;
  bladeFlex?: THREE.Group;
  gyroRing?: THREE.Object3D;
  deflectorArcs?: THREE.Mesh[];
  defaultPoses?: { right: HandPose; left: HandPose };
}

export interface WeaponRig {
  group: THREE.Group;
  gauge: THREE.Mesh;
  parts: WeaponRigParts;
}

// ============================================================================
// Material, Geometry & Balanced Spider-Verse Ink Outline Helpers
// ============================================================================

/**
 * Clean, bright Earth-item material helper:
 * Keeps low-to-moderate metalness and capped envMapIntensity (<= 0.34, or <= 0.38 for
 * polished steel/brass) so alien ship neon reflections never tint skin, cloth, or wood.
 */
export function earthMat(opts: {
  color: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  bumpScale?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  envMapIntensity?: number;
  depthWrite?: boolean;
  rimStrength?: number;
  halftoneStrength?: number;
  sssColor?: THREE.ColorRepresentation;
  sssStrength?: number;
}): THREE.MeshStandardMaterial {
  const m = createStylizedMaterial({
    color: opts.color,
    roughness: opts.roughness ?? 0.48,
    metalness: opts.metalness ?? 0.12,
    map: opts.map ?? null,
    bumpMap: opts.bumpMap ?? null,
    bumpScale: opts.bumpScale ?? 0.02,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0.0,
    rimColor: 0xfff4e0,
    rimStrength: opts.rimStrength ?? 0.15,
    halftoneStrength: opts.halftoneStrength ?? 0.14,
    sssColor: opts.sssColor,
    sssStrength: opts.sssStrength ?? 0.0,
  });
  m.envMapIntensity = Math.min(0.38, opts.envMapIntensity ?? 0.24);
  if (opts.depthWrite !== undefined) {
    m.depthWrite = opts.depthWrite;
  }
  return m;
}

/**
 * Balanced inverted-hull comic ink outline computed from geometry bounding box
 * so thin or elongated meshes (palm, knife blade, knife handle, bag) expand
 * uniformly in meters without tip spikes or Z-fighting.
 */
export function addBalancedInkOutline(
  mesh: THREE.Mesh,
  padMeters = 0.002,
  color: THREE.ColorRepresentation = 0x090714
): THREE.Mesh {
  const geo = mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const sx = Math.max(0.004, bb.max.x - bb.min.x);
  const sy = Math.max(0.004, bb.max.y - bb.min.y);
  const sz = Math.max(0.004, bb.max.z - bb.min.z);

  const outlineMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(geo, outlineMat);
  outline.scale.set(1 + (padMeters * 2) / sx, 1 + (padMeters * 2) / sy, 1 + (padMeters * 2) / sz);
  outline.raycast = () => {};
  mesh.add(outline);
  return outline;
}

/**
 * Centers any LatheGeometry along its Y axis around (0, 0, 0) before positioning/outlining.
 */
export function makeCenteredLathe(
  points: [number, number][],
  radialSegments = 16
): { geo: THREE.LatheGeometry; height: number } {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, radialSegments);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const height = maxY - minY;
  geo.translate(0, -(minY + maxY) * 0.5, 0);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return { geo, height };
}

// ============================================================================
// Crisp Procedural Earth Kitchen & Bakery CanvasTextures
// ============================================================================

function makeSifterLabelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, '#d8e0e9');
  g.addColorStop(0.28, '#f5f8fc');
  g.addColorStop(0.55, '#c7d1dc');
  g.addColorStop(0.8, '#eef3f8');
  g.addColorStop(1, '#d8e0e9');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle horizontal brushed-steel micro-lines
  ctx.strokeStyle = 'rgba(110, 125, 145, 0.16)';
  ctx.lineWidth = 1;
  for (let y = 4; y < 256; y += 5) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Embossed measurement lines & "FLOUR / 1-2-3 CUP" stamp
  ctx.strokeStyle = '#2d3748';
  ctx.lineWidth = 3.5;
  for (const y of [84, 142, 200]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  for (const x of [128, 384]) {
    ctx.fillStyle = '#c53030';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('FLOUR', x, 54);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('3 CUP', x, 76);
    ctx.fillText('2 CUP', x, 134);
    ctx.fillText('1 CUP', x, 192);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeButaneCanTexture(): THREE.CanvasTexture {
  // Exact turnaround match (kitchen_blowtorch_turnaround.png): clean cream upper 2/3 + cherry-red lower 1/3!
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const creamG = ctx.createLinearGradient(0, 0, 512, 0);
  creamG.addColorStop(0, '#e8dcc0');
  creamG.addColorStop(0.35, '#fbf3de');
  creamG.addColorStop(0.75, '#e2d4b4');
  creamG.addColorStop(1, '#e8dcc0');
  ctx.fillStyle = creamG;
  ctx.fillRect(0, 0, 512, 336);

  const redG = ctx.createLinearGradient(0, 0, 512, 0);
  redG.addColorStop(0, '#ad2326');
  redG.addColorStop(0.35, '#d63236');
  redG.addColorStop(0.75, '#9d1d21');
  redG.addColorStop(1, '#ad2326');
  ctx.fillStyle = redG;
  ctx.fillRect(0, 336, 512, 176);

  ctx.fillStyle = '#1d1a24';
  ctx.fillRect(0, 332, 512, 6);
  ctx.fillRect(0, 0, 512, 8);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFlourSackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5e8cc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#cf323c';
  ctx.fillRect(0, 22, 256, 26);
  ctx.fillRect(0, 208, 256, 22);
  ctx.strokeStyle = '#3b2e2a';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 56, 236, 142);
  ctx.fillStyle = '#241d29';
  ctx.font = 'bold 25px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('ALL-PURPOSE', 128, 108);
  ctx.fillStyle = '#cf323c';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('FLOUR', 128, 160);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePakkawoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2e221e';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#3d2c26', '#241a17', '#4a352d', '#332520'];
  for (let i = 0; i < 42; i++) {
    ctx.strokeStyle = tones[i % tones.length];
    ctx.lineWidth = 3 + (i % 4);
    const x = (i * 11) % 256;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 9, 85, x - 9, 170, x, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDamascusBladeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#eef5fc');
  g.addColorStop(0.5, '#c2d1e0');
  g.addColorStop(1, '#e6f0f9');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(54, 76, 102, 0.24)';
  ctx.lineWidth = 2.5;
  for (let i = -24; i < 280; i += 13) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.bezierCurveTo(80, i + 11, 176, i - 11, 256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let texSifter: THREE.CanvasTexture | null = null;
let texButane: THREE.CanvasTexture | null = null;
let texFlourSack: THREE.CanvasTexture | null = null;
let texPakkawood: THREE.CanvasTexture | null = null;
let texDamascus: THREE.CanvasTexture | null = null;
let texFlourSkin: THREE.CanvasTexture | null = null;
let texChefSleeve: THREE.CanvasTexture | null = null;
let texPainterlyPuff: THREE.CanvasTexture | null = null;

function getPainterlyPuffTex(): THREE.CanvasTexture {
  if (texPainterlyPuff) return texPainterlyPuff;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  // Airy multi-lobe hand-painted watercolor/gouache mist puff (ZERO hard inner stroke rings!)
  const lobes: [number, number, number, number][] = [
    [128, 128, 96, 0.58],
    [86, 118, 66, 0.42],
    [168, 124, 64, 0.4],
    [122, 84, 58, 0.36],
    [140, 164, 56, 0.34],
    [104, 152, 48, 0.28],
  ];
  for (const [x, y, r, a] of lobes) {
    const g = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
    g.addColorStop(0.0, `rgba(255, 255, 255, ${a})`);
    g.addColorStop(0.45, `rgba(250, 252, 255, ${a * 0.52})`);
    g.addColorStop(0.78, `rgba(240, 245, 252, ${a * 0.14})`);
    g.addColorStop(1.0, 'rgba(240, 245, 252, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texPainterlyPuff = tex;
  return tex;
}

/**
 * Builds a soft multi-sprite painterly puff cloud (flour dust, cryo mist, or steam vent)
 * with zero faceted polygon edges and zero GPU texture leaks (shared cached texture).
 */
export function createPainterlyPuffCloud(
  lobes: readonly [number, number, number, number, number][]
): THREE.Group {
  const grp = new THREE.Group();
  const map = getPainterlyPuffTex();
  for (const [x, y, z, scale, colorHex] of lobes) {
    const mat = new THREE.SpriteMaterial({
      map,
      color: colorHex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.set(scale, scale, 1);
    sp.userData.skipNormalOutline = true;
    grp.add(sp);
  }
  return grp;
}

function makeFlourDustedSkinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Matte graphic-novel illustrated human skin (matches SculptedChefHand & Muse Video 2 references — zero shiny ovals!)
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0.0, '#dcb092');
  g.addColorStop(0.48, '#cc9576');
  g.addColorStop(0.84, '#ad7458');
  g.addColorStop(1.0, '#8e5943');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle warm terracotta blush across knuckle arch
  const rosy = ctx.createRadialGradient(256, 210, 24, 256, 220, 210);
  rosy.addColorStop(0, 'rgba(186, 98, 78, 0.22)');
  rosy.addColorStop(1, 'rgba(186, 98, 78, 0)');
  ctx.fillStyle = rosy;
  ctx.fillRect(0, 0, 512, 512);

  // Delicate hand-inked dorsal tendon shading
  for (let i = 0; i < 4; i++) {
    const tx = 135 + i * 76;
    const tg = ctx.createLinearGradient(tx - 14, 0, tx + 14, 0);
    tg.addColorStop(0, 'rgba(116, 56, 38, 0.14)');
    tg.addColorStop(0.5, 'rgba(244, 216, 192, 0.14)');
    tg.addColorStop(1, 'rgba(116, 56, 38, 0.14)');
    ctx.fillStyle = tg;
    ctx.fillRect(tx - 14, 80, 28, 320);
  }

  // Dry-brushed matte chalky baker's flour strokes & fine powder specks (ZERO glossy radial blobs!)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  ctx.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const x = 110 + rand() * 290;
    const y = 130 + rand() * 250;
    const len = 14 + rand() * 34;
    const ang = -0.35 + (rand() - 0.5) * 0.9;
    ctx.strokeStyle = `rgba(248, 241, 228, ${0.06 + rand() * 0.11})`;
    ctx.lineWidth = 3 + rand() * 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  for (let i = 0; i < 360; i++) {
    const x = 96 + rand() * 320;
    const y = 100 + rand() * 300;
    const dist = Math.hypot(x - 252, y - 245);
    if (dist < 175) {
      ctx.fillStyle = `rgba(252, 246, 236, ${0.12 + rand() * 0.22})`;
      ctx.fillRect(x, y, 1.8 + rand() * 1.6, 1.8 + rand() * 1.6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChefSleeveTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Crisp off-white cotton twill with cool-grey illustrated shadow gradient (matches Arcane / Act 1 concept art!)
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#f2ede2');
  g.addColorStop(0.45, '#e2ddd2');
  g.addColorStop(0.78, '#c8c5c2');
  g.addColorStop(1.0, '#9fa2ab');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Bold angular painterly comic cloth-fold wedges & razor-crisp dark pen-ink crease strokes!
  const folds: [number, number, number, number, number, number][] = [
    [0, 68, 170, 96, 360, 54],
    [40, 152, 220, 126, 460, 168],
    [0, 236, 195, 268, 410, 222],
    [60, 326, 265, 294, 512, 342],
    [0, 418, 210, 444, 480, 404],
  ];
  for (const [x0, y0, cx, cy, x1, y1] of folds) {
    // Soft shadow plane beside fold (tailored clean cotton matching SculptedChefHand!)
    ctx.strokeStyle = 'rgba(132, 136, 148, 0.24)';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0 + 5);
    ctx.quadraticCurveTo(cx, cy + 6, x1, y1 + 5);
    ctx.stroke();

    // Subtle hand-drawn comic ink crease line
    ctx.strokeStyle = 'rgba(34, 24, 20, 0.36)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getFlourSkinTex() {
  return (texFlourSkin ??= makeFlourDustedSkinTexture());
}
function getChefSleeveTex() {
  return (texChefSleeve ??= makeChefSleeveTexture());
}

function getSifterTex() {
  return (texSifter ??= makeSifterLabelTexture());
}
function getButaneTex() {
  return (texButane ??= makeButaneCanTexture());
}
function getFlourSackTex() {
  return (texFlourSack ??= makeFlourSackTexture());
}
export function getPakkawoodTex() {
  return (texPakkawood ??= makePakkawoodTexture());
}
export function getDamascusTex() {
  return (texDamascus ??= makeDamascusBladeTexture());
}

// ============================================================================
// R1 — Sculpted Anatomical Chef Hands & Forearms (§3 of SPEC.md)
// ============================================================================

const _tmpVec = new THREE.Vector3();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _tmpQuat = new THREE.Quaternion();

function createPhalanxMesh(
  length: number,
  baseRadius: number,
  tipRadius: number,
  skinMat: THREE.MeshStandardMaterial,
  _creaseMat: THREE.MeshStandardMaterial,
  nailMat?: THREE.MeshStandardMaterial
): THREE.Group {
  const holder = new THREE.Group();

  // Seamless organic stylized anatomical phalanx (smooth overlap into parent joint, ZERO doll-joint rings or pinch gaps!)
  const midR = THREE.MathUtils.lerp(baseRadius, tipRadius, 0.48) * 0.96;
  const extLen = length * 1.28;
  const { geo } = makeCenteredLathe(
    [
      [0.001, 0],
      [baseRadius * 0.98, extLen * 0.05],
      [baseRadius * 1.04, extLen * 0.18],
      [midR, extLen * 0.54],
      [tipRadius * 0.98, extLen * 0.86],
      [tipRadius * 0.68, extLen * 0.96],
      [0.001, extLen],
    ],
    12
  );
  // Sculpt realistic anatomical finger cross-section (flatter dorsal ridge + softer curved pad underneath)
  const posAttr = geo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const pz = posAttr.getZ(i);
    const yScale = pz > 0 ? 0.84 : 0.94;
    posAttr.setX(i, px * 0.98);
    posAttr.setZ(i, pz * yScale);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();

  const seg = new THREE.Mesh(geo, skinMat);
  seg.rotation.x = -Math.PI / 2; // Extends along -Z
  seg.position.set(0, 0, -length * 0.42);
  addBalancedInkOutline(seg, 0.00085, 0x1e110c);
  holder.add(seg);

  // Smooth un-outlined organic skin bridge sphere at the pivot joint so bending 90° never exposes puppet seams!
  const jointBridge = new THREE.Mesh(new THREE.SphereGeometry(baseRadius * 0.95, 10, 8), skinMat);
  jointBridge.scale.set(0.96, 0.86, 1.04);
  jointBridge.userData.skipNormalOutline = true;
  holder.add(jointBridge);

  // Sculpted inset fingernail bed with delicate warm-ivory sheen on distal phalanges
  if (nailMat) {
    const nailGeo = new THREE.SphereGeometry(tipRadius * 0.68, 10, 8);
    nailGeo.scale(0.84, 0.2, 1.32);
    const nail = new THREE.Mesh(nailGeo, nailMat);
    nail.position.set(0, tipRadius * 0.66, -length * 0.66);
    holder.add(nail);
  }

  return holder;
}

/**
 * Builds a fully articulated anatomical chef hand + forearm + folded French cuff
 * following the exact parenting & sign convention in SPEC.md §2.
 */
export function createArticulatedChefHand(side: 'left' | 'right'): ChefHandRig {
  const s = side === 'right' ? 1 : -1;

  // Matte painterly illustrated human skin matching SculptedChefHand & Muse Video 2 references!
  const skinMat = earthMat({
    color: 0xffffff,
    map: getFlourSkinTex(),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.04,
    rimStrength: 0.08,
    halftoneStrength: 0.16,
    sssColor: 0xc27056,
    sssStrength: 0.06,
  });
  const creaseMat = earthMat({
    color: 0x5c2c1b,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.03,
    rimStrength: 0.02,
    halftoneStrength: 0.05,
  });
  const knuckleMat = earthMat({
    color: 0xd49c7e,
    map: getFlourSkinTex(),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.04,
    rimStrength: 0.06,
    halftoneStrength: 0.1,
    sssColor: 0xc27056,
    sssStrength: 0.06,
  });
  const nailMat = earthMat({
    color: 0xe6c3ae,
    roughness: 0.46,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const jacketMat = earthMat({
    color: 0xffffff,
    map: getChefSleeveTex(),
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  const cuffTrimMat = earthMat({
    color: 0xb8242c,
    roughness: 0.68,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  const buttonMat = earthMat({
    color: 0xdce2ea,
    roughness: 0.26,
    metalness: 0.36,
    envMapIntensity: 0.32,
  });

  const root = new THREE.Group();

  // --- Forearm & Tailored Chef Coat Sleeve (angled outward toward left/right shoulder so sleeves NEVER cross center!) ---
  const forearmPivot = new THREE.Group();
  forearmPivot.rotation.set(-0.22, s * 0.56, 0);
  root.add(forearmPivot);

  // 1. Exposed lower wrist & forearm (graceful anatomical taper extending cleanly into palm heel — ZERO pinch!)
  const { geo: wristGeo } = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.033, 0.005],
      [0.032, 0.028],
      [0.036, 0.056],
      [0.001, 0.062],
    ],
    16
  );
  const wristMesh = new THREE.Mesh(wristGeo, skinMat);
  wristMesh.rotation.x = Math.PI / 2;
  wristMesh.scale.set(1.16, 1.0, 0.7);
  wristMesh.position.set(0, -0.002, 0.012);
  addBalancedInkOutline(wristMesh, 0.0013, 0x160c08);
  forearmPivot.add(wristMesh);

  // 2. Tailored Rolled Chef-Coat Cuff (slim ~28% leaner silhouette matching SculptedChefHand & Muse Video 2!)
  const { geo: cuffGeo } = makeCenteredLathe(
    [
      [0.032, 0.0],
      [0.039, 0.006],
      [0.041, 0.022],
      [0.039, 0.036],
      [0.042, 0.048],
      [0.04, 0.062],
      [0.035, 0.068],
    ],
    22
  );
  const cPos = cuffGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const vx = cPos.getX(i);
    const vy = cPos.getY(i);
    const vz = cPos.getZ(i);
    const th = Math.atan2(vz, vx);
    // Crisp subtle folded-cotton cloth creases (ZERO bulbous Michelin-Man rings!)
    const crease = 1 + Math.sin(th * 4 + vy * 14) * 0.028 + Math.cos(th * 2 - 0.6) * 0.022;
    cPos.setX(i, vx * crease * 1.1);
    cPos.setZ(i, vz * crease * 0.82);
  }
  cuffGeo.computeVertexNormals();
  cuffGeo.computeBoundingBox();

  const cuffMesh = new THREE.Mesh(cuffGeo, jacketMat);
  cuffMesh.rotation.x = Math.PI / 2;
  cuffMesh.position.set(0, -0.004, 0.064);
  addBalancedInkOutline(cuffMesh, 0.0014, 0x160c08);
  forearmPivot.add(cuffMesh);

  // Dark shadowed interior opening inside rolled chef cuff around wrist
  const cuffInner = new THREE.Mesh(
    new THREE.RingGeometry(0.027, 0.039, 18),
    new THREE.MeshBasicMaterial({ color: 0x261e1c, side: THREE.DoubleSide })
  );
  cuffInner.scale.set(1.1, 0.82, 1.0);
  cuffInner.position.set(0, -0.004, 0.032);
  forearmPivot.add(cuffInner);

  // Signature crimson-red chef coat cuff piping + brushed silver snap button
  const piping = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0028, 7, 20), cuffTrimMat);
  piping.scale.set(1.1, 0.82, 1.0);
  piping.position.set(0, -0.004, 0.034);
  forearmPivot.add(piping);

  const cuffBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.0035, 12), buttonMat);
  cuffBtn.rotation.z = Math.PI / 2;
  cuffBtn.position.set(s * 0.044, 0.003, 0.056);
  addBalancedInkOutline(cuffBtn, 0.0007, 0x160c08);
  forearmPivot.add(cuffBtn);

  // 3. Tailored Upper Forearm Cotton-Twill Sleeve (0.46m extended & capped so rear stump NEVER peeks into viewport!)
  const { geo: sleeveGeo } = makeCenteredLathe(
    [
      [0.035, 0.0],
      [0.04, 0.028],
      [0.046, 0.11],
      [0.052, 0.22],
      [0.058, 0.34],
      [0.062, 0.44],
      [0.001, 0.46],
    ],
    20
  );
  const sPos = sleeveGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const vx = sPos.getX(i);
    const vy = sPos.getY(i);
    const vz = sPos.getZ(i);
    const theta = Math.atan2(vz, vx);
    const fold = 1 + Math.sin(theta * 3 + vy * 10) * 0.026 + Math.cos(theta * 5) * 0.012;
    sPos.setX(i, vx * fold * 1.06);
    sPos.setZ(i, vz * fold * 0.82);
  }
  sleeveGeo.computeVertexNormals();
  sleeveGeo.computeBoundingBox();

  const sleeveMesh = new THREE.Mesh(sleeveGeo, jacketMat);
  sleeveMesh.rotation.x = Math.PI / 2;
  sleeveMesh.position.set(0, -0.005, 0.31);
  addBalancedInkOutline(sleeveMesh, 0.0016, 0x160c08);
  forearmPivot.add(sleeveMesh);

  // --- Articulated Hand Assembly (child of root, independent of forearmPivot) ---
  const wristPivot = new THREE.Group();
  root.add(wristPivot);

  // Sculpted Anatomical Palm centered around (0, 0, -0.038)
  const palm = new THREE.Group();
  palm.position.set(0, 0, -0.038);
  wristPivot.add(palm);

  const palmGeo = new THREE.SphereGeometry(0.036, 16, 12);
  const pAttr = palmGeo.attributes.position;
  for (let i = 0; i < pAttr.count; i++) {
    const x = pAttr.getX(i);
    const y = pAttr.getY(i);
    const z = pAttr.getZ(i);
    // tz = 0 at -Z (knuckles), tz = 1 at +Z (wrist heel)
    const tz = THREE.MathUtils.clamp((z / 0.036 + 1) * 0.5, 0, 1);
    const widthScale = THREE.MathUtils.lerp(1.06, 0.72, tz);
    const thickScale = THREE.MathUtils.lerp(0.33, 0.42, tz);
    const nx = x * widthScale;
    // Slight convex dorsal arch across metacarpals & gently cupped palmar hollow
    const arch = (1 - Math.min(1, (nx / 0.038) ** 2)) * 0.0032;
    const ny = y * thickScale + arch;
    const nz = z * 1.18;
    pAttr.setXYZ(i, nx, ny, nz);
  }
  palmGeo.computeVertexNormals();
  palmGeo.computeBoundingBox();

  const palmMesh = new THREE.Mesh(palmGeo, skinMat);
  addBalancedInkOutline(palmMesh, 0.0015, 0x160c08);
  palm.add(palmMesh);

  // Sculpted Dorsal Thumb Web (First Dorsal Interosseous) bridging seamlessly from index knuckle to thumb base!
  const webGeo = new THREE.SphereGeometry(0.019, 12, 10);
  webGeo.scale(1.15, 0.44, 1.48);
  const thumbWeb = new THREE.Mesh(webGeo, skinMat);
  thumbWeb.position.set(-s * 0.025, -0.001, -0.008);
  thumbWeb.rotation.y = s * 0.42;
  addBalancedInkOutline(thumbWeb, 0.0012, 0x160c08);
  palm.add(thumbWeb);

  // Thenar Eminence (meaty radial thumb pad on palmar -Y, -s*X side)
  const thenarGeo = new THREE.SphereGeometry(0.016, 12, 10);
  thenarGeo.scale(0.95, 0.65, 1.42);
  const thenar = new THREE.Mesh(thenarGeo, skinMat);
  thenar.position.set(-s * 0.019, -0.007, 0.012);
  thenar.rotation.y = s * 0.25;
  palm.add(thenar);

  // Hypothenar Pad (ulnar pinky-side heel pad on palmar -Y, +s*X side)
  const hypoGeo = new THREE.SphereGeometry(0.013, 10, 8);
  hypoGeo.scale(0.82, 0.62, 1.54);
  const hypo = new THREE.Mesh(hypoGeo, skinMat);
  hypo.position.set(s * 0.022, -0.005, 0.012);
  palm.add(hypo);

  // 4 Sculpted Longer, Slender Anatomical Fingers along curved metacarpal knuckle arch (graceful concept-art proportions!)
  const mcpConfigs: { x: number; y: number; z: number; len: number; r: number }[] = [
    { x: -s * 0.026, y: 0.001, z: -0.076, len: 0.088, r: 0.0078 }, // Index
    { x: -s * 0.008, y: 0.003, z: -0.081, len: 0.096, r: 0.008 }, // Middle
    { x: s * 0.01, y: 0.001, z: -0.078, len: 0.089, r: 0.0075 }, // Ring
    { x: s * 0.027, y: -0.002, z: -0.07, len: 0.072, r: 0.0066 }, // Pinky
  ];

  const fingersList: FingerRig[] = [];
  for (const cfg of mcpConfigs) {
    const knuck = new THREE.Mesh(new THREE.SphereGeometry(cfg.r * 0.94, 10, 8), knuckleMat);
    knuck.scale.set(1.06, 0.72, 1.18);
    knuck.position.set(cfg.x, cfg.y + 0.0028, cfg.z + 0.039);
    palm.add(knuck);

    const proxLen = cfg.len * 0.49;
    const midLen = cfg.len * 0.29;
    const distLen = cfg.len * 0.22;

    const mcp = new THREE.Group();
    mcp.position.set(cfg.x, cfg.y, cfg.z);
    mcp.add(createPhalanxMesh(proxLen, cfg.r, cfg.r * 0.88, skinMat, creaseMat));

    const pip = new THREE.Group();
    pip.position.set(0, 0, -proxLen);
    pip.add(createPhalanxMesh(midLen, cfg.r * 0.86, cfg.r * 0.76, skinMat, creaseMat));
    mcp.add(pip);

    const dip = new THREE.Group();
    dip.position.set(0, 0, -midLen);
    dip.add(createPhalanxMesh(distLen, cfg.r * 0.74, cfg.r * 0.6, skinMat, creaseMat, nailMat));
    pip.add(dip);

    wristPivot.add(mcp);
    fingersList.push({ mcp, pip, dip });
  }

  // Articulated Opposable Thumb (graceful longer proportions anchored cleanly into dorsal thumb web!)
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-s * 0.03, -0.006, -0.022);
  thumbBase.rotation.set(0.1, s * 0.34, s * 0.56);
  wristPivot.add(thumbBase);

  const thumbCmc = new THREE.Group();
  thumbBase.add(thumbCmc);
  thumbCmc.add(createPhalanxMesh(0.038, 0.0102, 0.009, skinMat, creaseMat));

  const thumbMcp = new THREE.Group();
  thumbMcp.position.set(0, 0, -0.036);
  thumbCmc.add(thumbMcp);
  thumbMcp.add(createPhalanxMesh(0.031, 0.009, 0.0082, skinMat, creaseMat));

  const thumbIp = new THREE.Group();
  thumbIp.position.set(0, 0, -0.029);
  thumbMcp.add(thumbIp);
  thumbIp.add(createPhalanxMesh(0.026, 0.008, 0.0068, skinMat, creaseMat, nailMat));

  return {
    side,
    root,
    forearmPivot,
    wristPivot,
    palm,
    thumb: { base: thumbBase, cmc: thumbCmc, mcp: thumbMcp, ip: thumbIp },
    fingers: fingersList as [FingerRig, FingerRig, FingerRig, FingerRig],
  };
}

/**
 * Preserved companion factory returning `rig.root` with `rig.root.userData.handRig = rig`.
 */
export function createDetailedChefHand(side: 'left' | 'right'): THREE.Group {
  const rig = createArticulatedChefHand(side);
  rig.root.userData.handRig = rig;
  return rig.root;
}

/**
 * Applies (or smoothly blends by `blend` in [0, 1]) an authored HandPose to a ChefHandRig.
 * Never overwrites `thumb.base` static opposition plane.
 */
export function applyHandPose(handRig: ChefHandRig, pose: HandPose, blend = 1): void {
  const b = THREE.MathUtils.clamp(blend, 0, 1);
  const s = handRig.side === 'right' ? 1 : -1;

  if (pose.visible !== undefined) {
    handRig.root.visible = pose.visible;
  }

  _tmpVec.set(pose.pos[0], pose.pos[1], pose.pos[2]);
  _tmpEuler.set(pose.rot[0], pose.rot[1], pose.rot[2], 'XYZ');
  _tmpQuat.setFromEuler(_tmpEuler);

  if (b >= 0.9999) {
    handRig.root.position.copy(_tmpVec);
    handRig.root.quaternion.copy(_tmpQuat);
    handRig.wristPivot.rotation.set(pose.wristPitch ?? 0, pose.wristYaw ?? 0, 0);
  } else {
    handRig.root.position.lerp(_tmpVec, b);
    handRig.root.quaternion.slerp(_tmpQuat, b);
    handRig.wristPivot.rotation.x = THREE.MathUtils.lerp(
      handRig.wristPivot.rotation.x,
      pose.wristPitch ?? 0,
      b
    );
    handRig.wristPivot.rotation.y = THREE.MathUtils.lerp(
      handRig.wristPivot.rotation.y,
      pose.wristYaw ?? 0,
      b
    );
  }

  for (let i = 0; i < 4; i++) {
    const f = pose.fingers[i];
    const rig = handRig.fingers[i];
    const tx = -f.mcpCurl;
    const ty = -s * f.splay;
    if (b >= 0.9999) {
      rig.mcp.rotation.set(tx, ty, 0);
      rig.pip.rotation.x = -f.pipCurl;
      rig.dip.rotation.x = -f.dipCurl;
    } else {
      rig.mcp.rotation.x = THREE.MathUtils.lerp(rig.mcp.rotation.x, tx, b);
      rig.mcp.rotation.y = THREE.MathUtils.lerp(rig.mcp.rotation.y, ty, b);
      rig.mcp.rotation.z = 0;
      rig.pip.rotation.x = THREE.MathUtils.lerp(rig.pip.rotation.x, -f.pipCurl, b);
      rig.dip.rotation.x = THREE.MathUtils.lerp(rig.dip.rotation.x, -f.dipCurl, b);
    }
  }

  const t = pose.thumb;
  const cmcX = -t.cmcPitch;
  const cmcY = s * t.cmcOppose;
  if (b >= 0.9999) {
    handRig.thumb.cmc.rotation.set(cmcX, cmcY, 0);
    handRig.thumb.mcp.rotation.x = -t.mcpCurl;
    handRig.thumb.ip.rotation.x = -t.ipCurl;
  } else {
    handRig.thumb.cmc.rotation.x = THREE.MathUtils.lerp(handRig.thumb.cmc.rotation.x, cmcX, b);
    handRig.thumb.cmc.rotation.y = THREE.MathUtils.lerp(handRig.thumb.cmc.rotation.y, cmcY, b);
    handRig.thumb.cmc.rotation.z = 0;
    handRig.thumb.mcp.rotation.x = THREE.MathUtils.lerp(handRig.thumb.mcp.rotation.x, -t.mcpCurl, b);
    handRig.thumb.ip.rotation.x = THREE.MathUtils.lerp(handRig.thumb.ip.rotation.x, -t.ipCurl, b);
  }
}

// ============================================================================
// Helper for Building Ergonomic Gripped Finger Sets
// ============================================================================

export function makeFingers(
  index: [number, number, number, number],
  middle: [number, number, number, number],
  ring: [number, number, number, number],
  pinky: [number, number, number, number]
): [FingerJointAngles, FingerJointAngles, FingerJointAngles, FingerJointAngles] {
  return [
    { mcpCurl: index[0], pipCurl: index[1], dipCurl: index[2], splay: index[3] },
    { mcpCurl: middle[0], pipCurl: middle[1], dipCurl: middle[2], splay: middle[3] },
    { mcpCurl: ring[0], pipCurl: ring[1], dipCurl: ring[2], splay: ring[3] },
    { mcpCurl: pinky[0], pipCurl: pinky[1], dipCurl: pinky[2], splay: pinky[3] },
  ];
}

// ============================================================================
// R2 — Four Realistic Earth Bakery Weapons + Subtle Alien Tech (< 8%)
// ============================================================================

export const WeaponModels = {
  // =========================================================================
  // 1. CHEF'S KNIFE (8-inch French/Gyuto Forged Chef's Knife)
  // Grip Anchor (rig-local):
  //   bladePivot at (0, -0.08, 0.05) — handle spans y ∈ [-0.155, -0.005], z ∈ [0.033, 0.067], x ∈ [-0.012, 0.012]
  //   Right hand wraps handle at pos=(0.018, -0.082, 0.095), rot=(0.06, -0.14, -1.48)
  // =========================================================================
  createChefKnifeSword(): WeaponRig {
    const g = new THREE.Group();

    const damascusBlade = earthMat({
      color: 0xffffff,
      map: getDamascusTex(),
      metalness: 0.38,
      roughness: 0.24,
      envMapIntensity: 0.36,
    });
    const brightSteel = earthMat({
      color: 0xecf2f8,
      metalness: 0.38,
      roughness: 0.18,
      envMapIntensity: 0.38,
    });
    const pakkawood = earthMat({
      color: 0xffffff,
      map: getPakkawoodTex(),
      metalness: 0.04,
      roughness: 0.52,
      envMapIntensity: 0.16,
    });
    const brassRivet = earthMat({
      color: 0xe3b959,
      metalness: 0.38,
      roughness: 0.25,
      envMapIntensity: 0.34,
    });
    const slateTech = earthMat({ color: 0x2d3652, metalness: 0.34, roughness: 0.36 });

    // Local bladePivot centered around the right-hand grip center for clean reload flourishes
    const bladePivot = new THREE.Group();
    bladePivot.position.set(0, -0.08, 0.05);
    g.add(bladePivot);

    // 1. Contoured Pakkawood Full-Tang Handle (0.155m tall, centered at (0, 0, 0) in bladePivot)
    // Shape X -> -Z after rotation.y = PI/2 (so +shapeX is belly/front -Z, 0 is flat spine +Z)
    const handleShape = new THREE.Shape();
    handleShape.moveTo(0, -0.077);
    handleShape.lineTo(0.036, -0.077); // hooked pommel butt
    handleShape.quadraticCurveTo(0.029, -0.045, 0.031, -0.005); // ergonomic palm swell
    handleShape.quadraticCurveTo(0.033, 0.042, 0.027, 0.078); // finger guard curve
    handleShape.lineTo(0, 0.078);
    handleShape.quadraticCurveTo(-0.004, 0.0, 0, -0.077);

    const handleGeo = new THREE.ExtrudeGeometry(handleShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    handleGeo.center();
    const handle = new THREE.Mesh(handleGeo, pakkawood);
    handle.rotation.y = Math.PI / 2;
    addBalancedInkOutline(handle, 0.0018);
    bladePivot.add(handle);

    // Exposed Full-Tang Steel Spine & Belly Strip + 3 Flush Domed Brass Rivets
    const tangCore = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.152, 0.032), brightSteel);
    bladePivot.add(tangCore);

    for (const ry of [-0.048, 0.0, 0.046]) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.025, 10), brassRivet);
      rivet.rotation.z = Math.PI / 2;
      rivet.position.set(0, ry, 0.0);
      bladePivot.add(rivet);
    }

    // 2. Forged Tapered Bolster & Finger Heel Choil (y = +0.076 to +0.104)
    const bolsterGeo = new THREE.CylinderGeometry(0.012, 0.014, 0.028, 12);
    bolsterGeo.scale(0.85, 1.0, 1.38);
    bolsterGeo.computeBoundingBox();
    const bolster = new THREE.Mesh(bolsterGeo, brightSteel);
    bolster.position.set(0, 0.088, 0.002);
    addBalancedInkOutline(bolster, 0.0016);
    bladePivot.add(bolster);

    // 3. Bevel-Ground 8-Inch French/Gyuto Chef's Blade (0.23m length, 0.058m heel, spine >= 0.005m)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.058, 0.006); // crisp heel & choil
    bladeShape.quadraticCurveTo(0.054, 0.125, 0.008, 0.215); // classic curved chef edge
    bladeShape.lineTo(0.0, 0.23); // needle tip
    bladeShape.lineTo(0.0, 0.0); // straight flat spine

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.0042,
      bevelEnabled: true,
      bevelThickness: 0.0012,
      bevelSize: 0.0012,
      bevelSegments: 2,
    });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, damascusBlade);
    blade.rotation.y = Math.PI / 2;
    // Align straight spine flush with bolster spine (z ≈ +0.014)
    blade.position.set(0, 0.212, -0.012);
    addBalancedInkOutline(blade, 0.0018);
    bladePivot.add(blade);

    // Bright polished cutting-edge bevel strip along the curved belly
    const edgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.1, -0.041),
      new THREE.Vector3(0, 0.18, -0.036),
      new THREE.Vector3(0, 0.265, -0.018),
      new THREE.Vector3(0, 0.326, 0.013),
    ]);
    const edgeStrip = new THREE.Mesh(new THREE.TubeGeometry(edgeCurve, 14, 0.0018, 6, false), brightSteel);
    bladePivot.add(edgeStrip);

    // === SUBTLE ALIEN TECH (< 8%): Twin heel micro-capacitors + spine cyan plasma filament (chef_knife_turnaround.png) ===
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.0042, 0.205, 0.0048),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    gauge.position.set(0, 0.212, 0.0175);
    bladePivot.add(gauge);

    // Clamped twin micro-capacitors on left blade heel with feed wire to spine filament
    const heelCap = new THREE.Group();
    heelCap.position.set(-0.0065, 0.125, 0.002);
    for (const [cz, ch] of [[-0.0045, 0.022], [0.0045, 0.018]] as const) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, ch, 8), slateTech);
      cyl.position.set(0, 0, cz);
      heelCap.add(cyl);
    }
    const clampStrap = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0055, 0.02), brightSteel);
    heelCap.add(clampStrap);
    bladePivot.add(heelCap);

    const spinCore = new THREE.Group();
    spinCore.position.set(0, 0.092, 0.018);
    const capBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.01, 10), slateTech);
    capBody.rotation.z = Math.PI / 2;
    const capRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.0058, 0.0016, 6, 12),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    capRing.rotation.y = Math.PI / 2;
    spinCore.add(capBody, capRing);
    bladePivot.add(spinCore);

    // Authored Grips
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.026, -0.08, 0.104],
        rot: [0.06, -0.16, -1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.0, 1.3, 0.8, -0.04],
          [1.06, 1.34, 0.84, 0.0],
          [1.06, 1.32, 0.82, 0.02],
          [1.0, 1.24, 0.76, 0.04]
        ),
        thumb: { cmcPitch: 0.4, cmcOppose: 0.44, mcpCurl: 0.48, ipCurl: 0.52 },
        visible: true,
      },
      left: {
        pos: [-0.22, -0.16, -0.08],
        rot: [0.18, 0.45, 1.25],
        fingers: makeFingers(
          [0.35, 0.4, 0.25, 0.05],
          [0.45, 0.5, 0.3, 0.0],
          [0.5, 0.55, 0.35, 0.02],
          [0.55, 0.6, 0.4, 0.05]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.24, mcpCurl: 0.2, ipCurl: 0.2 },
        visible: false,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        bladePivot,
        spinCore,
        defaultPoses,
      },
    };
  },

  // =========================================================================
  // 2. FROSTING PIPING BAG (16-inch Pleated Pastry Bag + 12-Point Star Tip)
  // Grip Anchors (rig-local):
  //   Rear cuff/tail pinch: z ∈ [+0.04, +0.09], r ≈ 0.042
  //     Right hand pos=(0.046, -0.024, 0.098), rot=(0.1, -0.28, -1.05)
  //   Front cone cradle behind coupler: z ∈ [-0.24, -0.17], r ≈ 0.042
  //     Left hand pos=(-0.052, -0.038, -0.155), rot=(0.08, 0.26, 1.48)
  // =========================================================================
  createFrostingCannon(): WeaponRig {
    const g = new THREE.Group();

    const clearBagMat = earthMat({
      color: 0xffeef6,
      roughness: 0.24,
      metalness: 0.0,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      envMapIntensity: 0.14,
    });
    const whiteCuffMat = earthMat({
      color: 0xf7f2e8,
      roughness: 0.68,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const brightPinkFrosting = earthMat({
      color: 0xff72b4,
      emissive: 0x8a184a,
      emissiveIntensity: 0.24,
      roughness: 0.28,
      metalness: 0.0,
      sssColor: 0xff9ec7,
      sssStrength: 0.35,
    });
    const brightSilver = earthMat({
      color: 0xeef3f8,
      metalness: 0.38,
      roughness: 0.2,
      envMapIntensity: 0.38,
    });
    const couplerMat = earthMat({ color: 0xfaf7f0, roughness: 0.35, metalness: 0.02 });
    const redElastic = earthMat({ color: 0xd93848, roughness: 0.5 });
    const slateTech = earthMat({ color: 0x2c3756, metalness: 0.32, roughness: 0.34 });

    // === REMOVABLE PLEATED SILICONE PASTRY BAG ===
    const magazine = new THREE.Group();
    const bagBody = new THREE.Group();
    magazine.add(bagBody);
    g.add(magazine);

    // 1. Inner Swirled Strawberry-Pink Buttercream Core (gauge) anchored at front tip z = -0.295 pointing toward +Z
    const gaugeGeo = new THREE.ConeGeometry(0.072, 0.28, 22, 10);
    const gPos = gaugeGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const vx = gPos.getX(i);
      const vy = gPos.getY(i);
      const vz = gPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      // Diagonal buttercream piping swirl ribs (frosting_piping_bag_turnaround.png!)
      const swirl = 1 + Math.sin(ang * 5 + vy * 38) * 0.085;
      gPos.setX(i, vx * swirl);
      gPos.setZ(i, vz * swirl);
    }
    gaugeGeo.computeVertexNormals();
    gaugeGeo.rotateX(-Math.PI / 2); // tip at -Z (-0.14), base at +Z (+0.14)
    gaugeGeo.translate(0, 0, 0.14); // tip pinned at local z = 0, base at z = +0.28
    gaugeGeo.computeBoundingBox();
    const gauge = new THREE.Mesh(gaugeGeo, brightPinkFrosting);
    gauge.position.set(0, 0, -0.295);
    gauge.renderOrder = 1;
    bagBody.add(gauge);

    // 2. Sculpted Pleated Outer Pastry Bag Cone (z = -0.295 to +0.008, length = 0.303m)
    const { geo: bagGeo } = makeCenteredLathe(
      [
        [0.024, 0.0],
        [0.036, 0.045],
        [0.062, 0.128],
        [0.08, 0.212],
        [0.058, 0.265],
        [0.024, 0.303], // tightly gathered at red elastic tie (z = +0.008)
      ],
      24
    );
    const bPos = bagGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const x = bPos.getX(i);
      const y = bPos.getY(i);
      const z = bPos.getZ(i);
      const theta = Math.atan2(z, x);
      const tNorm = THREE.MathUtils.clamp((y + 0.1515) / 0.303, 0, 1);
      // Pleat gathers near the pinched rear tie + subtle heat-sealed seam welt
      const pleat = 1 + Math.sin(theta * 10) * 0.04 * (0.35 + tNorm * 0.65);
      const seam = Math.abs(theta) < 0.18 ? 1.035 : 1.0;
      bPos.setX(i, x * pleat * seam);
      bPos.setZ(i, z * pleat * seam);
    }
    bagGeo.computeVertexNormals();
    bagGeo.computeBoundingBox();

    const outerBag = new THREE.Mesh(bagGeo, clearBagMat);
    outerBag.rotation.x = Math.PI / 2;
    outerBag.position.set(0, 0, -0.1435); // spans z = -0.295 to +0.008
    outerBag.renderOrder = 2;
    addBalancedInkOutline(outerBag, 0.0016);
    bagBody.add(outerBag);

    // 3. Red Silicone Tie Band + Flared Pleated Canvas Pastry Bag Tail (frosting_piping_bag_turnaround.png & Act 2!)
    const rubberBand = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 8, 18), redElastic);
    rubberBand.position.set(0, 0, 0.008);
    bagBody.add(rubberBand);

    const { geo: tailGeo } = makeCenteredLathe(
      [
        [0.022, 0.0],
        [0.026, 0.016],
        [0.042, 0.042],
        [0.056, 0.074],
        [0.052, 0.088],
        [0.001, 0.082],
      ],
      22
    );
    const tailPos = tailGeo.attributes.position;
    for (let i = 0; i < tailPos.count; i++) {
      const tx = tailPos.getX(i);
      const tz = tailPos.getZ(i);
      const theta = Math.atan2(tz, tx);
      const pleat = 1 + Math.sin(theta * 8) * 0.18;
      tailPos.setX(i, tx * pleat);
      tailPos.setZ(i, tz * pleat);
    }
    tailGeo.computeVertexNormals();
    tailGeo.computeBoundingBox();

    const gatheredTail = new THREE.Mesh(tailGeo, whiteCuffMat);
    gatheredTail.rotation.x = Math.PI / 2;
    gatheredTail.position.set(0, 0, 0.048); // flared ruffled canvas cuff
    addBalancedInkOutline(gatheredTail, 0.0014);
    bagBody.add(gatheredTail);

    // 4. White Polymer Coupler + 12-Point Fluted Stainless Star Piping Tip + Swirl Rosette
    const { geo: couplerGeo } = makeCenteredLathe(
      [
        [0.028, 0.0],
        [0.033, 0.006],
        [0.033, 0.028],
        [0.027, 0.034],
      ],
      16
    );
    const coupler = new THREE.Mesh(couplerGeo, couplerMat);
    coupler.rotation.x = Math.PI / 2;
    coupler.position.set(0, 0, -0.305);
    addBalancedInkOutline(coupler, 0.0015);
    g.add(coupler);

    // 12-point fluted star nozzle cone (z = -0.312 to -0.408)
    const { geo: tipGeo } = makeCenteredLathe(
      [
        [0.011, 0.0],
        [0.014, 0.02],
        [0.022, 0.065],
        [0.029, 0.096],
      ],
      24
    );
    const tPos = tipGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vy = tPos.getY(i);
      const vz = tPos.getZ(i);
      const theta = Math.atan2(vz, vx);
      // 12 fluted star points strongest near the front orifice (vy < 0)
      const tipWeight = THREE.MathUtils.clamp((-vy + 0.048) / 0.096, 0, 1);
      const flute = 1 + Math.cos(theta * 12) * 0.16 * tipWeight;
      tPos.setX(i, vx * flute);
      tPos.setZ(i, vz * flute);
    }
    tipGeo.computeVertexNormals();
    tipGeo.computeBoundingBox();

    const metalTip = new THREE.Mesh(tipGeo, brightSilver);
    metalTip.rotation.x = Math.PI / 2;
    metalTip.position.set(0, 0, -0.36);
    addBalancedInkOutline(metalTip, 0.0015);
    g.add(metalTip);

    // Piped strawberry buttercream swirl rosette right at the star orifice
    const rosette = new THREE.Group();
    rosette.position.set(0, 0, -0.415);
    const swirlBase = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0055, 8, 14), brightPinkFrosting);
    const swirlPeak = new THREE.Mesh(new THREE.ConeGeometry(0.0085, 0.02, 12), brightPinkFrosting);
    swirlPeak.rotation.x = -Math.PI / 2;
    swirlPeak.position.z = -0.008;
    rosette.add(swirlBase, swirlPeak);
    g.add(rosette);

    // First-person muzzle burst VFX (soft painterly strawberry-pink buttercream puff + cyan mist — ZERO hard torus rings!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0, -0.43);
    const frostPuff = createPainterlyPuffCloud([
      [0.0, 0.0, -0.015, 0.14, 0xff94cc],
      [-0.022, 0.014, -0.032, 0.1, 0xffd6ec],
      [0.02, -0.012, -0.028, 0.1, 0xff78be],
      [0.0, 0.006, -0.045, 0.09, 0x7ef7ff],
    ]);
    muzzleFx.add(frostPuff);
    muzzleFx.visible = false;
    g.add(muzzleFx);

    // === SUBTLE ALIEN TECH (< 8%): Slim anodized cryo-pressure regulator clip around coupler ===
    // Origin placed at (-0.045, 0.018, -0.31) to stay compatible with WeaponSystem bolt kick
    const bolt = new THREE.Group();
    bolt.position.set(-0.045, 0.018, -0.31);
    const clipHousing = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 0.026), slateTech);
    const psiBead = new THREE.Mesh(
      new THREE.SphereGeometry(0.0055, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    psiBead.position.set(-0.006, 0.008, 0);
    // Thin slim anodized ring offset back to bag centerline (0, 0, -0.31) + signature curved cyan micro-pressure hose!
    const regCollar = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0045, 8, 18), slateTech);
    regCollar.position.set(0.045, -0.018, 0);
    const pressureHoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.045, 0.016, -0.005),
      new THREE.Vector3(0.045, 0.044, 0.025),
      new THREE.Vector3(0.045, 0.036, 0.068),
    ]);
    const pressureHose = new THREE.Mesh(
      new THREE.TubeGeometry(pressureHoseCurve, 10, 0.0042, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x52f6ff })
    );
    bolt.add(clipHousing, psiBead, regCollar, pressureHose);
    g.add(bolt);

    // Authored Two-Hand Pastry Decorator Hold (right hand cleanly pinching gathered red tie, left cradling cone)
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.042, -0.01, 0.088],
        rot: [0.08, -0.32, -1.28],
        wristPitch: 0.05,
        wristYaw: -0.06,
        fingers: makeFingers(
          [0.92, 1.18, 0.78, -0.04],
          [1.02, 1.24, 0.84, 0.0],
          [1.04, 1.26, 0.84, 0.02],
          [0.98, 1.18, 0.78, 0.05]
        ),
        thumb: { cmcPitch: 0.28, cmcOppose: 0.26, mcpCurl: 0.3, ipCurl: 0.34 },
        visible: true,
      },
      left: {
        pos: [-0.056, -0.022, -0.152],
        rot: [0.06, 0.24, 1.48],
        wristPitch: 0.04,
        wristYaw: 0.04,
        fingers: makeFingers(
          [0.68, 0.82, 0.52, -0.04],
          [0.74, 0.88, 0.56, 0.0],
          [0.8, 0.94, 0.6, 0.02],
          [0.82, 0.94, 0.6, 0.05]
        ),
        thumb: { cmcPitch: 0.32, cmcOppose: 0.26, mcpCurl: 0.32, ipCurl: 0.36 },
        visible: true,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        magazine,
        bagBody,
        bolt,
        muzzleFx,
        defaultPoses,
      },
    };
  },

  // =========================================================================
  // 3. KITCHEN BLOWTORCH (Culinary Crème Brûlée Torch)
  // Grip Anchors (rig-local):
  //   Upper butane canister neck: x=0, y ∈ [-0.08, +0.02], z=0, r ≈ 0.048
  //   Red piezo trigger paddle: (0, 0.015, -0.062)
  //   Side flame-adjust wheel: (-0.039, 0.060, 0.0)
  //   Right hand pos=(0.046, -0.018, 0.038), rot=(0.08, -0.18, -1.42)
  // =========================================================================
  createCremeBruleeTorch(): WeaponRig {
    const g = new THREE.Group();

    const brightSilver = earthMat({
      color: 0xebf1f7,
      metalness: 0.38,
      roughness: 0.2,
      envMapIntensity: 0.38,
    });
    const brassMat = earthMat({
      color: 0xe8b648,
      metalness: 0.38,
      roughness: 0.24,
      envMapIntensity: 0.36,
    });
    const matteBlack = earthMat({ color: 0x2c2b35, metalness: 0.08, roughness: 0.58 });
    const redPlastic = earthMat({ color: 0xd93434, roughness: 0.42, metalness: 0.04 });

    // 1. Removable Butane Fuel Canister (parts.magazine at (0, -0.12, 0))
    const magazine = new THREE.Group();
    magazine.position.set(0, -0.12, 0);

    // CylinderGeometry gives perfectly linear V UVs so "KITCHEN / TORCH / BUTANE FUEL" renders unstretched
    const bottleGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.196, 24, 1, false);
    bottleGeo.computeBoundingBox();
    const bottle = new THREE.Mesh(
      bottleGeo,
      earthMat({ color: 0xffffff, map: getButaneTex(), roughness: 0.38, metalness: 0.1 })
    );
    bottle.rotation.y = -0.35; // Center "KITCHEN / TORCH / BUTANE FUEL" cleanly toward camera
    addBalancedInkOutline(bottle, 0.0018);

    const { geo: shoulderGeo } = makeCenteredLathe(
      [
        [0.047, 0.0],
        [0.044, 0.014],
        [0.032, 0.032],
        [0.03, 0.042],
      ],
      18
    );
    const bottleShoulder = new THREE.Mesh(shoulderGeo, brightSilver);
    bottleShoulder.position.y = 0.118;

    const { geo: footGeo } = makeCenteredLathe(
      [
        [0.058, 0.0],
        [0.057, 0.014],
        [0.049, 0.024],
      ],
      20
    );
    const baseFoot = new THREE.Mesh(footGeo, matteBlack);
    baseFoot.position.y = -0.106;
    addBalancedInkOutline(baseFoot, 0.0016);

    // === SUBTLE ALIEN TECH (< 8%): Tiny violet power-cell vial taped visibly on left-side of butane canister (Act 3 concept art!) ===
    const violetCell = new THREE.Group();
    violetCell.position.set(-0.052, 0.005, -0.012);
    violetCell.rotation.z = 0.08;
    const cellGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.068, 10),
      new THREE.MeshBasicMaterial({ color: 0xb678ff })
    );
    const cellCapTop = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.009, 10), brightSilver);
    cellCapTop.position.y = 0.034;
    const cellCapBot = cellCapTop.clone();
    cellCapBot.position.y = -0.034;
    // Crisscross black electrical tape straps + thin copper jumper wire up to regulator knob (kitchen_blowtorch_turnaround.png)
    const tape1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.026), matteBlack);
    tape1.position.set(0.006, 0.014, 0);
    tape1.rotation.z = -0.25;
    const tape2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.026), matteBlack);
    tape2.position.set(0.006, -0.014, 0);
    tape2.rotation.z = 0.25;
    const copperLeadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.034, 0),
      new THREE.Vector3(-0.014, 0.088, 0.012),
      new THREE.Vector3(0.018, 0.145, 0.02),
    ]);
    const copperLead = new THREE.Mesh(
      new THREE.TubeGeometry(copperLeadCurve, 10, 0.0024, 6, false),
      brassMat
    );
    violetCell.add(cellGlass, cellCapTop, cellCapBot, tape1, tape2, copperLead);

    magazine.add(bottle, bottleShoulder, baseFoot, violetCell);
    g.add(magazine);

    // 2. Contoured Matte-Black Cast-Alloy Torch Head Shroud + Upper Grip Collar (mounted to main group!)
    const headShape = new THREE.Shape();
    headShape.moveTo(-0.048, -0.026);
    headShape.lineTo(0.036, -0.026);
    headShape.quadraticCurveTo(0.048, 0.0, 0.042, 0.03);
    headShape.lineTo(-0.056, 0.034);
    headShape.quadraticCurveTo(-0.068, 0.018, -0.06, -0.005);
    headShape.lineTo(-0.048, -0.026);

    const headGeo = new THREE.ExtrudeGeometry(headShape, {
      depth: 0.044,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 2,
    });
    headGeo.center();
    const torchHead = new THREE.Mesh(headGeo, matteBlack);
    torchHead.rotation.y = -Math.PI / 2;
    torchHead.position.set(0, 0.058, -0.008);
    addBalancedInkOutline(torchHead, 0.0018);
    g.add(torchHead);

    // Contoured matte-black upper grip collar/shroud extending down around top of butane canister
    // Attached to main group (NOT parts.magazine) so right hand holds torch head while bottle swaps!
    const { geo: gripCollarGeo } = makeCenteredLathe(
      [
        [0.0515, 0.0],
        [0.0535, 0.018],
        [0.053, 0.044],
        [0.0505, 0.068],
        [0.042, 0.086],
        [0.038, 0.092],
      ],
      20
    );
    const gripCollar = new THREE.Mesh(gripCollarGeo, matteBlack);
    gripCollar.position.set(0, -0.004, 0.0);
    addBalancedInkOutline(gripCollar, 0.0016);
    g.add(gripCollar);

    // 3. Pivoted Red Piezo Ignition Trigger (parts.trigger)
    const trigger = new THREE.Group();
    trigger.position.set(0, 0.032, -0.048);
    const triggerPaddle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.04, 0.028), redPlastic);
    triggerPaddle.position.set(0, -0.016, -0.012);
    triggerPaddle.rotation.x = 0.22;
    addBalancedInkOutline(triggerPaddle, 0.0014);
    trigger.add(triggerPaddle);
    g.add(trigger);

    // Thumb Safety Lock Latch (parts.safetyLatch) positioned where right thumb rests
    const safetyLatch = new THREE.Group();
    safetyLatch.position.set(0.042, 0.04, -0.028);
    const latchTab = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.018), redPlastic);
    safetyLatch.add(latchTab);
    g.add(safetyLatch);

    // Knurled Side Flame-Adjust Wheel (parts.wheel)
    const wheel = new THREE.Group();
    wheel.position.set(-0.039, 0.058, 0.0);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.016, 14), matteBlack);
    knob.rotation.z = Math.PI / 2;
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.006, 0.032), redPlastic);
    wheel.add(knob, mark);
    g.add(wheel);

    // 4. Swept Stainless Burner Pipe + Air-Intake Collar + Brushed-Brass Nozzle
    const burnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.062, -0.048),
      new THREE.Vector3(0, 0.072, -0.13),
      new THREE.Vector3(0, 0.073, -0.255),
    ]);
    const burnerGeo = new THREE.TubeGeometry(burnerCurve, 14, 0.019, 14, false);
    burnerGeo.computeBoundingBox();
    const burnerCenter = new THREE.Vector3();
    burnerGeo.boundingBox!.getCenter(burnerCenter);
    burnerGeo.translate(-burnerCenter.x, -burnerCenter.y, -burnerCenter.z);
    burnerGeo.computeBoundingBox();
    const burnerPipe = new THREE.Mesh(burnerGeo, brightSilver);
    burnerPipe.position.copy(burnerCenter);
    addBalancedInkOutline(burnerPipe, 0.0016);
    g.add(burnerPipe);

    // Perforated Air-Intake Vent Collar on Burner Neck
    const ventCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.042, 14), matteBlack);
    ventCollar.rotation.x = Math.PI / 2;
    ventCollar.position.set(0, 0.072, -0.115);
    g.add(ventCollar);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.048, 8), matteBlack);
      hole.rotation.z = Math.PI / 2;
      hole.position.set(Math.cos(ang) * 0.008, 0.072 + Math.sin(ang) * 0.008, -0.115);
      g.add(hole);
    }

    // Stepped Brushed-Brass Flame Nozzle
    const { geo: nozzleGeo } = makeCenteredLathe(
      [
        [0.021, 0.0],
        [0.025, 0.01],
        [0.025, 0.036],
        [0.022, 0.05],
        [0.017, 0.056],
      ],
      16
    );
    const brassNozzle = new THREE.Mesh(nozzleGeo, brassMat);
    brassNozzle.rotation.x = Math.PI / 2;
    brassNozzle.position.set(0, 0.073, -0.28);
    addBalancedInkOutline(brassNozzle, 0.0016);
    g.add(brassNozzle);

    // === SUBTLE ALIEN TECH (< 8%): Micro plasma-pilot ring inside nozzle + compact top fuel LED ===
    const spinCore = new THREE.Group();
    spinCore.position.set(0, 0.073, -0.308);
    const pilotRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.0175, 0.003, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    spinCore.add(pilotRing);
    g.add(spinCore);

    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.007, 0.078),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    gauge.position.set(0, 0.095, -0.006);
    g.add(gauge);

    // Bright Blue-Core / Amber Outer Jet Flame (additive, depthWrite:false, skipNormalOutline so ZERO black outlines!)
    const flame = new THREE.Group();
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.024, 0.17, 14),
      new THREE.MeshBasicMaterial({
        color: 0xff9429,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    outerFlame.rotation.x = -Math.PI / 2;
    outerFlame.position.z = -0.08;
    outerFlame.userData.skipNormalOutline = true;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.013, 0.115, 12),
      new THREE.MeshBasicMaterial({
        color: 0x3ef3ff,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    innerFlame.rotation.x = -Math.PI / 2;
    innerFlame.position.z = -0.046;
    innerFlame.userData.skipNormalOutline = true;
    const flameGlow = createPainterlyPuffCloud([
      [0, 0, -0.05, 0.085, 0xffaa33],
      [0, 0, -0.03, 0.055, 0x6ef6ff],
    ]);
    flame.add(outerFlame, innerFlame, flameGlow);
    flame.position.set(0, 0.073, -0.32);
    g.add(flame);

    // Authored Grips: Hand holds contoured upper grip collar; index poised on trigger; thumb near safetyLatch
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.066, -0.004, 0.048],
        rot: [0.06, -0.07, -1.44],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.58, 0.84, 0.56, 0.14], // index tip rests directly beside red piezo trigger (<= 8mm, outside collar)
          [0.64, 0.76, 0.5, 0.0],
          [0.68, 0.8, 0.52, 0.02],
          [0.64, 0.76, 0.48, 0.05]
        ),
        thumb: { cmcPitch: 0.16, cmcOppose: 0.16, mcpCurl: 0.24, ipCurl: 0.28 },
        visible: true,
      },
      left: {
        pos: [-0.06, -0.175, 0.032],
        rot: [0.12, 0.28, 1.62],
        fingers: makeFingers(
          [0.74, 0.88, 0.58, -0.04],
          [0.8, 0.94, 0.62, 0.0],
          [0.84, 0.96, 0.64, 0.02],
          [0.82, 0.92, 0.62, 0.05]
        ),
        thumb: { cmcPitch: 0.3, cmcOppose: 0.26, mcpCurl: 0.3, ipCurl: 0.35 },
        visible: false,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        magazine,
        trigger,
        safetyLatch,
        spinCore,
        wheel,
        flame,
        defaultPoses,
      },
    };
  },

  // =========================================================================
  // 4. FLOUR SIFTER (3-Cup Brushed Stainless Sifter Mug + Squeeze Trigger + Crank)
  // Grip Anchor (rig-local):
  //   sifterTilt at (0, -0.04, -0.14), rotation.x = 0.26
  //   D-handle vertical bar in sifterTilt at (0.015, 0, +0.165)
  //   -> rig-local D-handle center: (0.015, -0.082, +0.019)
  //   Right hand pos=(0.046, -0.085, 0.082), rot=(0.24, -0.14, -1.48)
  // =========================================================================
  createFlourShotgun(): WeaponRig {
    const g = new THREE.Group();

    const sifterCupMat = earthMat({
      color: 0xffffff,
      map: getSifterTex(),
      metalness: 0.3,
      roughness: 0.26,
      side: THREE.FrontSide,
      envMapIntensity: 0.36,
    });
    const innerLinerMat = earthMat({
      color: 0xd9e2ec,
      metalness: 0.36,
      roughness: 0.24,
      side: THREE.BackSide,
      envMapIntensity: 0.34,
    });
    const brightSilver = earthMat({
      color: 0xeef3f8,
      metalness: 0.38,
      roughness: 0.2,
      envMapIntensity: 0.38,
    });
    const darkMeshMat = earthMat({ color: 0x3b434f, metalness: 0.35, roughness: 0.4 });
    const whiteFlourMat = earthMat({ color: 0xfbf8f0, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.14 });
    const redWoodMat = earthMat({ color: 0xd4303c, roughness: 0.42, metalness: 0.04, envMapIntensity: 0.18 });
    const slateTech = earthMat({ color: 0x2d3556, metalness: 0.34, roughness: 0.35 });

    // Upright tilted sifter assembly
    const sifterTilt = new THREE.Group();
    sifterTilt.rotation.x = 0.26;
    sifterTilt.position.set(0, -0.04, -0.14);
    g.add(sifterTilt);

    // 1. Brushed Stainless 3-Cup Sifter Mug (r_top=0.105, r_bot=0.095, h=0.22 centered at y=0)
    // Evenly-spaced height samples ensure linear UV V mapping for crisp "FLOUR / 1-2-3 CUP" stamp
    const { geo: cupGeo } = makeCenteredLathe(
      [
        [0.095, 0.0],
        [0.0975, 0.055],
        [0.1, 0.11],
        [0.1025, 0.165],
        [0.105, 0.22],
      ],
      26
    );
    const cup = new THREE.Mesh(cupGeo, sifterCupMat);
    cup.rotation.y = Math.PI * 1.18;
    addBalancedInkOutline(cup, 0.0018);
    sifterTilt.add(cup);

    // Clean brushed-stainless inner mug wall so label never mirrors inside the cup
    const { geo: innerGeo } = makeCenteredLathe(
      [
        [0.0942, 0.0],
        [0.0992, 0.11],
        [0.1042, 0.22],
      ],
      26
    );
    const innerCup = new THREE.Mesh(innerGeo, innerLinerMat);
    sifterTilt.add(innerCup);

    // Rolled Top & Bottom Stainless Beads
    for (const [ry, rr] of [
      [0.11, 0.105],
      [-0.11, 0.095],
    ]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.007, 8, 26), brightSilver);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = ry;
      sifterTilt.add(rim);
    }

    // Internal Fine Wire Mesh Screen (near bottom of cup)
    const screen = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.004, 20), darkMeshMat);
    screen.position.y = -0.068;
    sifterTilt.add(screen);

    // 2. Sculpted Fluffy White Flour Mound (y ∈ [0.005, 0.065], scale.y ∈ [0.16, 0.44])
    const flourGeo = new THREE.SphereGeometry(0.096, 18, 12);
    const fAttr = flourGeo.attributes.position;
    for (let i = 0; i < fAttr.count; i++) {
      const fx = fAttr.getX(i);
      const fy = fAttr.getY(i);
      const fz = fAttr.getZ(i);
      // Soft organic flour heap ripples
      const ripple = 1 + Math.sin(fx * 38) * Math.cos(fz * 34) * 0.055;
      fAttr.setY(i, fy * ripple);
    }
    flourGeo.computeVertexNormals();
    const flourMound = new THREE.Mesh(flourGeo, whiteFlourMat);
    flourMound.scale.set(1.0, 0.44, 1.0);
    flourMound.position.y = 0.065;
    sifterTilt.add(flourMound);

    // 3. 3-Blade Curved Stainless Wire Agitator (parts.agitator)
    const agitator = new THREE.Group();
    agitator.position.y = 0.04;
    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3;
      const bladeGroup = new THREE.Group();
      bladeGroup.rotation.y = ang;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, -0.095, 0),
        new THREE.Vector3(0.075, -0.065, 0.015),
        new THREE.Vector3(0.088, 0.015, 0),
        new THREE.Vector3(0.042, 0.052, -0.01),
      ]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.0032, 6, false), brightSilver);
      bladeGroup.add(wire);
      agitator.add(bladeGroup);
    }
    const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 10), brightSilver);
    centerHub.position.y = -0.025;
    agitator.add(centerHub);
    sifterTilt.add(agitator);

    // 4. Smooth Contoured Stainless Strap D-Handle + Articulated Squeeze Trigger Bar (parts.trigger)
    const dCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.012, 0.082, 0.098),
      new THREE.Vector3(0.015, 0.084, 0.155),
      new THREE.Vector3(0.015, 0.0, 0.168),
      new THREE.Vector3(0.015, -0.084, 0.152),
      new THREE.Vector3(0.012, -0.082, 0.092),
    ]);
    const dGeo = new THREE.TubeGeometry(dCurve, 20, 0.011, 10, false);
    dGeo.computeBoundingBox();
    const dCenter = new THREE.Vector3();
    dGeo.boundingBox!.getCenter(dCenter);
    dGeo.translate(-dCenter.x, -dCenter.y, -dCenter.z);
    dGeo.computeBoundingBox();
    const dHandle = new THREE.Mesh(dGeo, brightSilver);
    dHandle.position.copy(dCenter);
    addBalancedInkOutline(dHandle, 0.0016);
    sifterTilt.add(dHandle);

    // Spring-action squeeze-trigger lever inside the D-loop (pivots around top anchor)
    const trigger = new THREE.Group();
    trigger.position.set(0.014, 0.072, 0.125);
    const trigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.032, 0.024),
      new THREE.Vector3(0, -0.088, 0.022),
      new THREE.Vector3(0, -0.118, 0.005),
    ]);
    const trigMesh = new THREE.Mesh(new THREE.TubeGeometry(trigCurve, 12, 0.0065, 8, false), brightSilver);
    trigger.add(trigMesh);
    sifterTilt.add(trigger);

    // 5. Left-Side Rotary Crank + Turned Red Beechwood Knob (parts.crank)
    const crank = new THREE.Group();
    crank.position.set(-0.102, 0.005, 0);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.034, 8), brightSilver);
    shaft.rotation.z = Math.PI / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.078, 0.011), brightSilver);
    arm.position.set(-0.018, 0.034, 0);

    const { geo: knobGeo } = makeCenteredLathe(
      [
        [0.008, 0.0],
        [0.015, 0.01],
        [0.017, 0.028],
        [0.013, 0.046],
        [0.015, 0.054],
      ],
      14
    );
    const knob = new THREE.Mesh(knobGeo, redWoodMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(-0.046, 0.07, 0);
    addBalancedInkOutline(knob, 0.0016);
    crank.add(shaft, arm, knob);
    sifterTilt.add(crank);

    // === SUBTLE ALIEN TECH (< 8%): Bolted muzzle grav-resonator collar with cyan/amber LEDs + flip-top lid + side dial ===
    const spinCore = new THREE.Group();
    spinCore.position.set(0, -0.092, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.101, 0.024, 24, 1, true), slateTech);
    const pulseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.1025, 0.0032, 6, 24),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    pulseRing.rotation.x = Math.PI / 2;
    spinCore.add(collar, pulseRing);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.008, 0.014, 0.008),
        new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0xffae2b : 0x3ef5ff })
      );
      led.position.set(Math.cos(a) * 0.104, 0, Math.sin(a) * 0.104);
      spinCore.add(led);
    }
    sifterTilt.add(spinCore);

    // Hinged flip-top stainless hopper lid pivot (swings wide open during flour-pour reload, snaps shut!)
    const hopperLid = new THREE.Group();
    hopperLid.position.set(0, 0.114, 0.098);
    const lidHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.036, 10), slateTech);
    lidHinge.rotation.z = Math.PI / 2;
    const flipLid = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.008, 20), brightSilver);
    flipLid.position.set(0, 0.004, -0.098);
    addBalancedInkOutline(flipLid, 0.0014);
    const lidTab = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.01, 0.018), redWoodMat);
    lidTab.position.set(0, 0.01, -0.192);
    hopperLid.add(lidHinge, flipLid, lidTab);
    sifterTilt.add(hopperLid);

    // Side analog pressure gauge dial + animated needle pivot on left side (matches 08_fp_flour_sifter_scattergun!)
    const sifterDialCase = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 16), slateTech);
    sifterDialCase.rotation.z = Math.PI / 2;
    sifterDialCase.position.set(-0.104, 0.012, 0.038);
    const sifterDialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.022, 16),
      earthMat({ color: 0xf6efe0, roughness: 0.35 })
    );
    sifterDialFace.rotation.y = -Math.PI / 2;
    sifterDialFace.position.set(-0.112, 0.012, 0.038);
    const needle = new THREE.Group();
    needle.position.set(-0.114, 0.012, 0.038);
    const sifterNeedleBar = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.016, 0.0035), redWoodMat);
    sifterNeedleBar.position.y = 0.006;
    needle.add(sifterNeedleBar);
    sifterTilt.add(sifterDialCase, sifterDialFace, needle);

    // Explosive painterly white flour-buckshot cloud + airy cyan shock mist (ZERO hard torus rings!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, -0.06, -0.25);
    const flourCloud = createPainterlyPuffCloud([
      [0.0, 0.0, -0.02, 0.26, 0xfcf8ee],
      [-0.065, 0.04, -0.04, 0.2, 0xf5efe0],
      [0.065, -0.03, -0.04, 0.2, 0xfcf8ee],
      [0.0, 0.055, -0.06, 0.18, 0xb8f8ff],
      [-0.04, -0.045, -0.05, 0.16, 0x8ef5ff],
    ]);
    muzzleFx.add(flourCloud);
    muzzleFx.visible = false;
    g.add(muzzleFx);

    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.062, 0.012, 0.01),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6 })
    );
    gauge.position.set(0, 0.094, 0.106);
    sifterTilt.add(gauge);

    // 6. Crinkled Gusseted "ALL-PURPOSE FLOUR" Reload Sack + Pour Cone (visible only on reload)
    const magazine = new THREE.Group();
    const sackShape = new THREE.Shape();
    sackShape.moveTo(-0.048, -0.068);
    sackShape.quadraticCurveTo(-0.054, 0.0, -0.044, 0.066);
    sackShape.lineTo(0.044, 0.066);
    sackShape.quadraticCurveTo(0.054, 0.0, 0.048, -0.068);
    sackShape.closePath();
    const sackGeo = new THREE.ExtrudeGeometry(sackShape, {
      depth: 0.054,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    sackGeo.center();
    sackGeo.computeBoundingBox();
    // Normalize UVs across [0, 1] so "ALL-PURPOSE FLOUR" fills the front/back face crisply!
    const sackBb = sackGeo.boundingBox!;
    const sackPos = sackGeo.attributes.position;
    const sackUv = sackGeo.attributes.uv;
    const sw = Math.max(0.001, sackBb.max.x - sackBb.min.x);
    const sh = Math.max(0.001, sackBb.max.y - sackBb.min.y);
    for (let i = 0; i < sackPos.count; i++) {
      const u = (sackPos.getX(i) - sackBb.min.x) / sw;
      const v = (sackPos.getY(i) - sackBb.min.y) / sh;
      sackUv.setXY(i, u, v);
    }
    sackUv.needsUpdate = true;

    const sackBody = new THREE.Mesh(
      sackGeo,
      earthMat({ color: 0xffffff, map: getFlourSackTex(), roughness: 0.85, metalness: 0.0 })
    );
    addBalancedInkOutline(sackBody, 0.0016);
    const sackTop = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.022, 0.024), redWoodMat);
    sackTop.position.y = 0.076;
    magazine.add(sackBody, sackTop);
    magazine.position.set(-0.08, 0.3, -0.14);
    magazine.visible = false;
    g.add(magazine);

    // Sculpted flour pour stream cone flowing from tilted sack mouth into open sifter cup
    const { geo: pourGeo } = makeCenteredLathe(
      [
        [0.015, 0.0],
        [0.024, 0.05],
        [0.036, 0.11],
        [0.044, 0.155],
      ],
      16
    );
    const pourPos = pourGeo.attributes.position;
    for (let i = 0; i < pourPos.count; i++) {
      const px = pourPos.getX(i);
      const pz = pourPos.getZ(i);
      const theta = Math.atan2(pz, px);
      const rib = 1 + Math.sin(theta * 7) * 0.09;
      pourPos.setX(i, px * rib);
      pourPos.setZ(i, pz * rib);
    }
    pourGeo.computeVertexNormals();
    pourGeo.computeBoundingBox();

    const flourPour = new THREE.Group();
    const flourStreamMesh = new THREE.Mesh(
      pourGeo,
      earthMat({
        color: 0xfffcf2,
        emissive: 0x3b3428,
        emissiveIntensity: 0.28,
        roughness: 0.88,
        metalness: 0.0,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        envMapIntensity: 0.14,
      })
    );
    flourStreamMesh.userData.skipNormalOutline = true;
    const pourSplash = createPainterlyPuffCloud([
      [0, -0.06, 0, 0.12, 0xfffdf6],
      [-0.025, -0.04, 0.01, 0.09, 0xf8f1e2],
      [0.025, -0.05, -0.01, 0.09, 0xfffdf6],
    ]);
    flourPour.add(flourStreamMesh, pourSplash);
    flourPour.position.set(-0.025, 0.155, -0.14);
    flourPour.visible = false;
    g.add(flourPour);

    // Authored Grips: Right hand threads cleanly INSIDE the D-handle loop around the squeeze-trigger bar
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.034, -0.078, 0.062],
        rot: [0.22, -0.16, -1.48],
        wristPitch: 0.06,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.06, 1.28, 0.84, -0.04],
          [1.12, 1.34, 0.88, 0.0],
          [1.14, 1.34, 0.88, 0.02],
          [1.1, 1.28, 0.82, 0.05]
        ),
        thumb: { cmcPitch: 0.44, cmcOppose: 0.42, mcpCurl: 0.5, ipCurl: 0.54 },
        visible: true,
      },
      left: {
        pos: [-0.095, -0.145, -0.075],
        rot: [0.14, 0.3, 1.5],
        fingers: makeFingers(
          [0.75, 0.92, 0.62, -0.04],
          [0.82, 1.0, 0.68, 0.0],
          [0.86, 1.04, 0.7, 0.02],
          [0.84, 1.0, 0.68, 0.05]
        ),
        thumb: { cmcPitch: 0.32, cmcOppose: 0.28, mcpCurl: 0.32, ipCurl: 0.36 },
        visible: false,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        magazine,
        flourMound,
        flourPour,
        trigger,
        hopperLid,
        needle,
        muzzleFx,
        crank,
        agitator,
        spinCore,
        defaultPoses,
      },
    };
  },

  /**
   * Act 1 Bakery & Unarmed Bare Chef Hands (matching Act 1 concept art!):
   * Both realistic articulated flour-dusted hands with rolled white chef sleeves
   * framed naturally in the lower-left and lower-right foreground.
   */
  createBareChefHands(): THREE.Group {
    // Seamless continuous SDF-sculpted anatomical human chef hands + comic-inked rolled cotton sleeves (exact Act 1 concept art!)
    return createSeamlessBareChefHands();
  },

  createBareChefHandsRig(): BareChefHandsRig {
    return createSeamlessBareChefHandsRig();
  },
};
