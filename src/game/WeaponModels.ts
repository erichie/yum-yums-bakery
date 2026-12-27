import * as THREE from 'three';
import { createStylizedMaterial } from '../engine/SpiderVerseShader';
import {
  BareChefHandsRig,
  createSeamlessBareChefHands,
  createSeamlessBareChefHandsRig,
} from './SculptedChefHand';
import { createSkinnedChefHand } from './SkinnedChefHand';
import {
  getBrushedSteelTex,
  getCrimsonAnodizedTex,
  getPerforatedBarrelTex,
  getSifterSteelTex,
  getWalnutWoodTex,
  getWeatheredBrassTex,
} from './WeaponTextures';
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
  mcp: THREE.Object3D;
  pip: THREE.Object3D;
  dip: THREE.Object3D;
}

export interface ThumbRig {
  /** Static anatomical opposition mount (holds ~48° opposition plane; never overwritten by applyHandPose) */
  base: THREE.Object3D;
  cmc: THREE.Object3D;
  mcp: THREE.Object3D;
  ip: THREE.Object3D;
}

export interface ChefHandRig {
  side: 'left' | 'right';
  root: THREE.Group;
  /** Child of root, angled downward/outward (-Y, +s*X) so forearm & sleeve stay clear of near-plane */
  forearmPivot: THREE.Object3D;
  /** Sibling of forearmPivot under root; wristPitch/wristYaw bend ONLY the hand without twisting the sleeve */
  wristPivot: THREE.Object3D;
  palm: THREE.Object3D;
  thumb: ThumbRig;
  /** [index, middle, ring, pinky] — children of wristPivot/palm */
  fingers: [FingerRig, FingerRig, FingerRig, FingerRig];
}

export interface WeaponRigParts {
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftHandRig?: ChefHandRig;
  rightHandRig?: ChefHandRig;
  bladePivot?: THREE.Group;
  magazine?: THREE.Object3D;
  spentMagazine?: THREE.Object3D;
  bagBody?: THREE.Object3D;
  rosette?: THREE.Object3D;
  frostingCoreMat?: THREE.MeshStandardMaterial;
  spentFrostingMat?: THREE.MeshStandardMaterial;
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
const _tmpThumbBase = new THREE.Quaternion();
const _tmpThumbBaseInv = new THREE.Quaternion();
const _tmpThumbPalm = new THREE.Quaternion();
const _tmpThumbPronate = new THREE.Quaternion();
const _thumbZAxis = new THREE.Vector3(0, 0, 1);

/**
 * Builds a true-skinned single-piece seamless anatomical chef hand + draped red-piped chef coat sleeve
 * (ZERO segmented doll-joint seams or wrist cracks; 17-bone THREE.Skeleton + 1024x1024 dorsal/palmar atlas).
 */
export function createArticulatedChefHand(side: 'left' | 'right'): ChefHandRig {
  return createSkinnedChefHand(side);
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
  // Exact palm-space CMC saddle opposition conjugated into thumb.base local frame:
  // qPalmMove drops thumb palmarly (-cmcPitch) & swings inward across palm (-s*cmcOppose),
  // while qPronate twists axially (+s*cmcOppose*1.15) so the thumb pad squares directly onto the opposing fingers!
  _tmpThumbBase.copy(handRig.thumb.base.quaternion);
  _tmpThumbBaseInv.copy(_tmpThumbBase).invert();
  _tmpEuler.set(-t.cmcPitch, -s * t.cmcOppose, 0, 'YXZ');
  _tmpThumbPalm.setFromEuler(_tmpEuler);
  _tmpThumbPronate.setFromAxisAngle(_thumbZAxis, s * t.cmcOppose * 1.15);
  _tmpQuat.copy(_tmpThumbBaseInv).multiply(_tmpThumbPalm).multiply(_tmpThumbBase).multiply(_tmpThumbPronate);

  if (b >= 0.9999) {
    handRig.thumb.cmc.quaternion.copy(_tmpQuat);
    handRig.thumb.mcp.rotation.x = -t.mcpCurl;
    handRig.thumb.ip.rotation.x = -t.ipCurl;
  } else {
    handRig.thumb.cmc.quaternion.slerp(_tmpQuat, b);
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
      map: getBrushedSteelTex(),
      metalness: 0.40,
      roughness: 0.22,
      envMapIntensity: 0.40,
    });
    const brightSteel = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.40,
      roughness: 0.18,
      envMapIntensity: 0.40,
    });
    const pakkawood = earthMat({
      color: 0xffffff,
      map: getWalnutWoodTex(),
      metalness: 0.04,
      roughness: 0.48,
      envMapIntensity: 0.18,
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

    // Subtle machined fuller groove along upper Damascus blade flat for realistic specular catch
    const fuller = new THREE.Mesh(
      new THREE.BoxGeometry(0.0076, 0.165, 0.0038),
      earthMat({ color: 0x6b7786, metalness: 0.42, roughness: 0.34 })
    );
    fuller.position.set(0, 0.210, 0.006);
    bladePivot.add(fuller);

    // === SUBTLE ALIEN TECH (< 8%): Twin heel micro-capacitors + spine cyan plasma filament (chef_knife_turnaround.png) ===
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.0042, 0.205, 0.0048),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    gauge.position.set(0, 0.212, 0.0175);
    bladePivot.add(gauge);

    // Clamped twin micro-capacitors on left blade heel with coiled feed wire to spine filament (chef_knife_turnaround.png)
    const heelCap = new THREE.Group();
    heelCap.position.set(-0.0065, 0.125, 0.002);
    for (const [cz, ch] of [[-0.0045, 0.022], [0.0045, 0.018]] as const) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, ch, 10), slateTech);
      cyl.position.set(0, 0, cz);
      heelCap.add(cyl);
    }
    const clampStrap = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0055, 0.022), brightSteel);
    const feedCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.011, 0.004),
      new THREE.Vector3(-0.003, 0.022, 0.012),
      new THREE.Vector3(0.004, 0.028, 0.015),
    ]);
    const feedWire = new THREE.Mesh(new THREE.TubeGeometry(feedCurve, 8, 0.0014, 6, false), slateTech);
    heelCap.add(clampStrap, feedWire);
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

    // Authored Grips (tight confident chef pinch-grip around Pakkawood handle & bolster)
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.025, -0.078, 0.098],
        rot: [0.06, -0.16, -1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.1, 1.38, 0.88, -0.04],
          [1.14, 1.4, 0.9, 0.0],
          [1.14, 1.38, 0.88, 0.02],
          [1.12, 1.34, 0.84, 0.04]
        ),
        thumb: { cmcPitch: 0.42, cmcOppose: 0.54, mcpCurl: 0.52, ipCurl: 0.56 },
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
      color: 0xfff6fa,
      roughness: 0.18,
      metalness: 0.02,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      envMapIntensity: 0.24,
    });
    const whiteCuffMat = earthMat({
      color: 0xf9f3e8,
      roughness: 0.62,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const brightPinkFrosting = earthMat({
      color: 0xff72b4,
      emissive: 0x7c1646,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.0,
      sssColor: 0xff9ec7,
      sssStrength: 0.34,
    });
    const spentFrostingMat = earthMat({
      color: 0xff72b4,
      emissive: 0x7c1646,
      emissiveIntensity: 0.14,
      roughness: 0.42,
      metalness: 0.0,
    });
    const brightSilver = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.38,
      roughness: 0.22,
      envMapIntensity: 0.38,
    });
    const couplerMat = earthMat({ color: 0xfaf7f0, roughness: 0.32, metalness: 0.02 });
    const redElastic = earthMat({ color: 0xd93848, roughness: 0.46 });
    const slateTech = earthMat({ color: 0x2c3756, metalness: 0.36, roughness: 0.32 });

    // === REMOVABLE PLEATED SILICONE PASTRY BAG ===
    const magazine = new THREE.Group();
    const bagBody = new THREE.Group();
    magazine.add(bagBody);
    g.add(magazine);

    // 1. Watertight Solid Pink Buttercream Core (gauge) — CLOSED at BOTH ends (radius 0.0001) so ZERO rear hole ever shows as ammo drains!
    const { geo: gaugeGeo } = makeCenteredLathe(
      [
        [0.0001, 0.0],
        [0.018, 0.004],
        [0.032, 0.045],
        [0.056, 0.115],
        [0.072, 0.185],
        [0.068, 0.238],
        [0.046, 0.270],
        [0.024, 0.286],
        [0.0001, 0.292],
      ],
      32
    );
    const gPos = gaugeGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const vx = gPos.getX(i);
      const vy = gPos.getY(i);
      const vz = gPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      // Soft creamy buttercream contours inside the pleated clear pastry bag
      const swirl = 1 + Math.sin(ang * 5 + vy * 24) * 0.026 + Math.cos(ang * 3 - vy * 14) * 0.014;
      gPos.setX(i, vx * swirl);
      gPos.setZ(i, vz * swirl * 0.94);
    }
    gaugeGeo.computeVertexNormals();
    gaugeGeo.rotateX(Math.PI / 2); // narrow tip at -Z, wide belly toward +Z
    gaugeGeo.translate(0, 0, 0.146); // tip pinned at local z = 0, closed rounded rear dome at z = +0.292
    gaugeGeo.computeBoundingBox();
    const gauge = new THREE.Mesh(gaugeGeo, brightPinkFrosting);
    gauge.position.set(0, 0, -0.295);
    gauge.renderOrder = 1;
    bagBody.add(gauge);

    // 2. Smoothly Sculpted 36-Segment Pleated Translucent Pastry Bag Cone (closed at rear tie — ZERO open tube hole!)
    const { geo: bagGeo } = makeCenteredLathe(
      [
        [0.023, 0.0],
        [0.035, 0.045],
        [0.060, 0.120],
        [0.076, 0.195],
        [0.072, 0.245],
        [0.046, 0.278],
        [0.022, 0.303], // tightly cinched at red elastic tie (z = +0.008)
        [0.0001, 0.306],
      ],
      36
    );
    const bPos = bagGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const x = bPos.getX(i);
      const y = bPos.getY(i);
      const z = bPos.getZ(i);
      const theta = Math.atan2(z, x);
      const tNorm = THREE.MathUtils.clamp((y + 0.1515) / 0.303, 0, 1);
      // Crisp radial gather pleats converging into the cinched red tie collar
      const pleat = 1 + Math.sin(theta * 12) * 0.036 * (0.25 + tNorm * 0.75) + Math.cos(theta * 5 + y * 14) * 0.018;
      const seam = Math.abs(theta) < 0.16 ? 1.03 : 1.0;
      bPos.setX(i, x * pleat * seam);
      bPos.setZ(i, z * pleat * seam * 0.94);
    }
    bagGeo.computeVertexNormals();
    bagGeo.computeBoundingBox();

    const outerBag = new THREE.Mesh(bagGeo, clearBagMat);
    outerBag.rotation.x = Math.PI / 2;
    outerBag.position.set(0, 0, -0.1435); // spans z = -0.295 to +0.008
    outerBag.renderOrder = 2;
    addBalancedInkOutline(outerBag, 0.0016);
    bagBody.add(outerBag);

    // 3. Red Silicone Tie Band + Multi-Pleat Ruffled Flared Pastry Bag Tail (viewmodel_keyframe_v3!)
    const rubberBand = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0052, 10, 22), redElastic);
    rubberBand.position.set(0, 0, 0.008);
    addBalancedInkOutline(rubberBand, 0.0012);
    bagBody.add(rubberBand);

    const { geo: tailGeo } = makeCenteredLathe(
      [
        [0.016, 0.0],
        [0.022, 0.016],
        [0.036, 0.038],
        [0.048, 0.062],
        [0.052, 0.076],
        [0.046, 0.078],
        [0.018, 0.046],
        [0.001, 0.038],
      ],
      32
    );
    const tailPos = tailGeo.attributes.position;
    for (let i = 0; i < tailPos.count; i++) {
      const tx = tailPos.getX(i);
      const ty = tailPos.getY(i);
      const tz = tailPos.getZ(i);
      const theta = Math.atan2(tz, tx);
      const flare = THREE.MathUtils.clamp((ty + 0.035) / 0.078, 0, 1);
      // Dramatic wavy ruffled fabric pleats fanning open behind the chef's right fist!
      const ruffle = 1 + Math.sin(theta * 7) * 0.22 * flare + Math.cos(theta * 3) * 0.09 * flare;
      tailPos.setX(i, tx * ruffle);
      tailPos.setZ(i, tz * ruffle);
    }
    tailGeo.computeVertexNormals();
    tailGeo.computeBoundingBox();

    const gatheredTail = new THREE.Mesh(tailGeo, whiteCuffMat);
    gatheredTail.rotation.set(Math.PI / 2, 0.18, 0);
    gatheredTail.scale.setScalar(0.84);
    gatheredTail.position.set(-0.008, 0.003, 0.048);
    addBalancedInkOutline(gatheredTail, 0.0014);
    bagBody.add(gatheredTail);

    // 3b. Dedicated Crumpled/Deflated Spent Piping Bag (detached & tossed away during reload!)
    const spentMagazine = new THREE.Group();
    spentMagazine.visible = false;
    const spentOuterGeo = bagGeo.clone();
    const sPos = spentOuterGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const sx = sPos.getX(i);
      const sy = sPos.getY(i);
      const sz = sPos.getZ(i);
      const th = Math.atan2(sz, sx);
      // Visibly squeezed-flat, twisted, wrinkled empty pastry bag silhouette!
      const crinkle = 1 + Math.sin(th * 6 + sy * 34) * 0.24 + Math.cos(th * 3 - sy * 22) * 0.16;
      sPos.setX(i, sx * 0.56 * crinkle);
      sPos.setZ(i, sz * 0.34 * crinkle);
    }
    spentOuterGeo.computeVertexNormals();
    spentOuterGeo.computeBoundingBox();
    const spentOuter = new THREE.Mesh(spentOuterGeo, clearBagMat);
    spentOuter.rotation.x = Math.PI / 2;
    spentOuter.position.set(0, 0, -0.1435);
    spentOuter.renderOrder = 2;
    addBalancedInkOutline(spentOuter, 0.0016);

    const spentSmear = new THREE.Mesh(gaugeGeo, spentFrostingMat);
    spentSmear.scale.set(0.46, 0.28, 0.72);
    spentSmear.position.set(0, 0, -0.295);
    spentSmear.renderOrder = 1;

    const spentTie = new THREE.Mesh(new THREE.TorusGeometry(0.020, 0.0048, 8, 18), redElastic);
    spentTie.position.set(0, 0, 0.008);
    const spentTail = new THREE.Mesh(tailGeo, whiteCuffMat);
    spentTail.rotation.set(Math.PI / 2, -0.28, 0.45);
    spentTail.scale.set(0.76, 0.72, 0.76);
    spentTail.position.set(-0.006, 0.002, 0.044);
    addBalancedInkOutline(spentTail, 0.0014);

    spentMagazine.add(spentSmear, spentOuter, spentTie, spentTail);
    g.add(spentMagazine);

    // 4. Fluted Ribbed White Polymer Coupler + 12-Point Fluted Stainless Star Piping Tip + Swirl Rosette
    const { geo: couplerGeo } = makeCenteredLathe(
      [
        [0.028, 0.0],
        [0.034, 0.005],
        [0.034, 0.032],
        [0.027, 0.038],
      ],
      32
    );
    const cPos = couplerGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const cx = cPos.getX(i);
      const cz = cPos.getZ(i);
      const th = Math.atan2(cz, cx);
      const rib = 1 + Math.cos(th * 24) * 0.042;
      cPos.setX(i, cx * rib);
      cPos.setZ(i, cz * rib);
    }
    couplerGeo.computeVertexNormals();
    couplerGeo.computeBoundingBox();
    const coupler = new THREE.Mesh(couplerGeo, couplerMat);
    coupler.rotation.x = Math.PI / 2;
    coupler.position.set(0, 0, -0.312);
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

    // Authored Two-Hand Pastry Decorator Hold (Matches Ref A: left hand SUPINATED palm-up cradling pink belly, right hand cleanly OUTSIDE bag gripping cinched red tie collar!)
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.048, 0.008, 0.056],
        rot: [0.14, -0.18, -1.28],
        wristPitch: 0.04,
        wristYaw: -0.04,
        fingers: makeFingers(
          [1.24, 1.48, 0.96, -0.02],
          [1.28, 1.52, 0.98, 0.0],
          [1.30, 1.52, 0.98, 0.01],
          [1.24, 1.44, 0.92, 0.03]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.36, mcpCurl: 0.52, ipCurl: 0.56 },
        visible: true,
      },
      left: {
        pos: [-0.058, -0.068, -0.118],
        rot: [0.18, -0.26, 2.08],
        wristPitch: 0.04,
        wristYaw: 0.04,
        fingers: makeFingers(
          [0.64, 0.78, 0.52, -0.03],
          [0.70, 0.84, 0.56, 0.0],
          [0.74, 0.88, 0.58, 0.02],
          [0.76, 0.88, 0.58, 0.04]
        ),
        thumb: { cmcPitch: 0.20, cmcOppose: 0.30, mcpCurl: 0.28, ipCurl: 0.30 },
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
        spentMagazine,
        bagBody,
        rosette,
        frostingCoreMat: brightPinkFrosting,
        spentFrostingMat,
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
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.38,
      roughness: 0.22,
      envMapIntensity: 0.38,
    });
    const perfBarrelMat = earthMat({
      color: 0xffffff,
      map: getPerforatedBarrelTex(),
      metalness: 0.38,
      roughness: 0.24,
      envMapIntensity: 0.36,
    });
    const brassMat = earthMat({
      color: 0xffffff,
      map: getWeatheredBrassTex(),
      metalness: 0.38,
      roughness: 0.24,
      envMapIntensity: 0.36,
    });
    const matteBlack = earthMat({ color: 0x262630, metalness: 0.10, roughness: 0.54 });
    const redPlastic = earthMat({ color: 0xffffff, map: getCrimsonAnodizedTex(), roughness: 0.38, metalness: 0.08 });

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
        [0.026, 0.040],
        [0.011, 0.044],
        [0.008, 0.052],
        [0.0005, 0.053],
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
    // Anchor copper fuel line to main manifold group so it NEVER floats disconnected during canister swap!
    const copperLeadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.048, -0.082, -0.012),
      new THREE.Vector3(-0.060, -0.028, 0.002),
      new THREE.Vector3(-0.028, 0.028, 0.008),
    ]);
    const copperLead = new THREE.Mesh(
      new THREE.TubeGeometry(copperLeadCurve, 12, 0.0026, 6, false),
      brassMat
    );
    g.add(copperLead);
    violetCell.add(cellGlass, cellCapTop, cellCapBot, tape1, tape2);

    magazine.add(bottle, bottleShoulder, baseFoot, violetCell);
    g.add(magazine);

    // Dedicated scorched/depleted spent butane canister (visibly unscrewed & tossed away during reload!)
    const spentMagazine = new THREE.Group();
    spentMagazine.visible = false;
    const spentBottle = new THREE.Mesh(
      bottleGeo,
      earthMat({ color: 0x8a827a, map: getButaneTex(), roughness: 0.68, metalness: 0.08 })
    );
    spentBottle.rotation.y = -0.35;
    addBalancedInkOutline(spentBottle, 0.0016);
    const spentShoulder = new THREE.Mesh(shoulderGeo, brightSilver);
    spentShoulder.position.y = 0.118;
    const spentFoot = new THREE.Mesh(footGeo, matteBlack);
    spentFoot.position.y = -0.106;
    const spentCell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.068, 8),
      earthMat({ color: 0x463a5c, roughness: 0.65 })
    );
    spentCell.position.set(-0.052, 0.005, -0.012);
    spentCell.rotation.z = 0.08;
    spentMagazine.add(spentBottle, spentShoulder, spentFoot, spentCell);
    g.add(spentMagazine);

    // 2. Slim Sleek Matte-Black Culinary Torch Head Shroud (0.72x slimmer so canister & purple vial stay heroically visible!)
    const headShape = new THREE.Shape();
    headShape.moveTo(-0.038, -0.020);
    headShape.lineTo(0.028, -0.020);
    headShape.quadraticCurveTo(0.038, 0.0, 0.032, 0.024);
    headShape.lineTo(-0.046, 0.026);
    headShape.quadraticCurveTo(-0.054, 0.014, -0.048, -0.004);
    headShape.lineTo(-0.038, -0.020);

    const headGeo = new THREE.ExtrudeGeometry(headShape, {
      depth: 0.034,
      curveSegments: 16,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 3,
    });
    headGeo.center();
    const torchHead = new THREE.Mesh(headGeo, matteBlack);
    torchHead.rotation.y = -Math.PI / 2;
    torchHead.position.set(0, 0.058, -0.008);
    addBalancedInkOutline(torchHead, 0.0016);
    g.add(torchHead);

    // Sleek compact upper grip collar leaving cream/red butane canister & taped purple vial clearly exposed!
    const { geo: gripCollarGeo } = makeCenteredLathe(
      [
        [0.049, 0.0],
        [0.048, 0.018],
        [0.044, 0.036],
        [0.036, 0.052],
      ],
      20
    );
    const gripCollar = new THREE.Mesh(gripCollarGeo, matteBlack);
    gripCollar.position.set(0, 0.024, 0.0);
    addBalancedInkOutline(gripCollar, 0.0015);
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

    // 4. Dead-Straight Horizontal Perforated Stainless Heat-Shield Burner Barrel + Brass Collar + Level Stepped Nozzle
    const burnerGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.214, 20);
    burnerGeo.rotateX(Math.PI / 2);
    const burnerPipe = new THREE.Mesh(burnerGeo, perfBarrelMat);
    burnerPipe.position.set(0, 0.068, -0.152);
    addBalancedInkOutline(burnerPipe, 0.0016);
    g.add(burnerPipe);

    // Machined knurled brass barrel-to-housing mounting collar
    const barrelCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.0245, 0.0255, 0.022, 18), brassMat);
    barrelCollar.rotation.x = Math.PI / 2;
    barrelCollar.position.set(0, 0.068, -0.052);
    addBalancedInkOutline(barrelCollar, 0.0014);
    g.add(barrelCollar);

    // Sculpted Cooling Grip Ribs on Matte-Black Torch Shroud + Rear Knurled Flame Dial
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.024, 0.006), brightSilver);
      rib.position.set(0, 0.058, -0.036 + r * 0.012);
      g.add(rib);
    }
    const rearDial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 16), matteBlack);
    rearDial.rotation.x = Math.PI / 2;
    rearDial.position.set(0, 0.054, 0.036);
    addBalancedInkOutline(rearDial, 0.0013);
    g.add(rearDial);

    // Stepped Machined Brass Flame Nozzle Collar & Tip aligned dead-straight on y = 0.068
    const { geo: nozzleGeo } = makeCenteredLathe(
      [
        [0.022, 0.0],
        [0.028, 0.008],
        [0.028, 0.024],
        [0.023, 0.028],
        [0.023, 0.050],
        [0.018, 0.058],
      ],
      18
    );
    const brassNozzle = new THREE.Mesh(nozzleGeo, brassMat);
    brassNozzle.rotation.x = Math.PI / 2;
    brassNozzle.position.set(0, 0.068, -0.278);
    addBalancedInkOutline(brassNozzle, 0.0016);
    g.add(brassNozzle);

    // === SUBTLE ALIEN TECH (< 8%): Micro plasma-pilot ring inside nozzle + sleek recessed top fuel LED strip ===
    const spinCore = new THREE.Group();
    spinCore.position.set(0, 0.068, -0.308);
    const pilotRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.0175, 0.003, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    spinCore.add(pilotRing);
    g.add(spinCore);

    const gaugeBezel = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.006, 0.068), matteBlack);
    gaugeBezel.position.set(0, 0.091, -0.008);
    g.add(gaugeBezel);
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.005, 0.056),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    gauge.position.set(0, 0.093, -0.008);
    g.add(gauge);

    // Dramatic 3x Bolder Blue-Core / Blazing Amber-Orange Culinary Jet Flame (aligned straight on y = 0.068!)
    const flame = new THREE.Group();
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.042, 0.36, 16),
      new THREE.MeshBasicMaterial({
        color: 0xff8c24,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    outerFlame.rotation.x = -Math.PI / 2;
    outerFlame.position.z = -0.175;
    outerFlame.userData.skipNormalOutline = true;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.020, 0.24, 14),
      new THREE.MeshBasicMaterial({
        color: 0x38f3ff,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    innerFlame.rotation.x = -Math.PI / 2;
    innerFlame.position.z = -0.115;
    innerFlame.userData.skipNormalOutline = true;
    const flameGlow = createPainterlyPuffCloud([
      [0, 0, -0.08, 0.14, 0xffaa33],
      [0, 0, -0.16, 0.18, 0xff7a1a],
      [0, 0, -0.05, 0.10, 0x52f6ff],
    ]);
    flame.add(outerFlame, innerFlame, flameGlow);
    flame.position.set(0, 0.068, -0.312);
    g.add(flame);

    // Authored Grips: Hand seated down on upper canister grip collar so fingers wrap visibly around front/side & index reaches trigger!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.044, -0.028, 0.046],
        rot: [0.10, -0.18, -1.42],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.74, 1.02, 0.66, 0.06], // index curved cleanly onto red piezo trigger
          [1.14, 1.38, 0.90, 0.0],
          [1.18, 1.40, 0.92, 0.01],
          [1.12, 1.34, 0.86, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.42, ipCurl: 0.46 },
        visible: true,
      },
      left: {
        pos: [-0.056, -0.132, 0.028],
        rot: [0.14, 0.24, 1.38],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.74, 0.90, 0.58, -0.04],
          [0.80, 0.96, 0.62, 0.0],
          [0.84, 0.98, 0.64, 0.02],
          [0.80, 0.92, 0.60, 0.05]
        ),
        thumb: { cmcPitch: 0.30, cmcOppose: 0.32, mcpCurl: 0.32, ipCurl: 0.36 },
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
        spentMagazine,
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
      map: getSifterSteelTex(),
      metalness: 0.34,
      roughness: 0.26,
      side: THREE.FrontSide,
      envMapIntensity: 0.38,
    });
    const innerLinerMat = earthMat({
      color: 0xc2ccd8,
      map: getBrushedSteelTex(),
      metalness: 0.36,
      roughness: 0.24,
      side: THREE.BackSide,
      envMapIntensity: 0.34,
    });
    const brightSilver = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.38,
      roughness: 0.22,
      envMapIntensity: 0.38,
    });
    const crankBrassMat = earthMat({
      color: 0xffffff,
      map: getWeatheredBrassTex(),
      metalness: 0.38,
      roughness: 0.24,
      envMapIntensity: 0.36,
    });
    const darkMeshMat = earthMat({ color: 0x3b434f, metalness: 0.35, roughness: 0.4 });
    const whiteFlourMat = earthMat({ color: 0xfbf8f0, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.14 });
    const redWoodMat = earthMat({ color: 0xffffff, map: getCrimsonAnodizedTex(), roughness: 0.40, metalness: 0.06, envMapIntensity: 0.20 });
    const slateTech = earthMat({ color: 0x2a3146, metalness: 0.36, roughness: 0.32 });

    // Forward-pitched drum-shotgun sifter assembly (matches sifter_keyframe_v3 horizontal barrel silhouette!)
    const sifterTilt = new THREE.Group();
    sifterTilt.rotation.x = 0.56;
    sifterTilt.position.set(0, -0.025, -0.14);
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

    // 5. Left-Side Forged Brass Rotary Crank + Turned Red Beechwood Knob (sifter_keyframe_v3!)
    const crank = new THREE.Group();
    crank.position.set(-0.102, 0.005, 0);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.034, 10), crankBrassMat);
    shaft.rotation.z = Math.PI / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.078, 0.011), crankBrassMat);
    arm.position.set(-0.018, 0.034, 0);
    addBalancedInkOutline(arm, 0.0012);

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

    // === SUBTLE ALIEN TECH (< 8%): Segmented gunmetal muzzle cryo-resonator collar w/ recessed cyan vents + flip-top lid + brass dial ===
    const spinCore = new THREE.Group();
    spinCore.position.set(0, -0.092, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.103, 0.028, 28, 1, true), slateTech);
    const pulseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.1045, 0.0036, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    pulseRing.rotation.x = Math.PI / 2;
    spinCore.add(collar, pulseRing);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const segPlate = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.026, 0.024), slateTech);
      segPlate.position.set(Math.cos(a) * 0.106, 0, Math.sin(a) * 0.106);
      segPlate.rotation.y = -a;
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.005, 0.014, 0.012),
        new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0xffae2b : 0x3ef5ff })
      );
      led.position.set(Math.cos(a) * 0.111, 0, Math.sin(a) * 0.111);
      led.rotation.y = -a;
      spinCore.add(segPlate, led);
    }
    sifterTilt.add(spinCore);

    // Hinged flip-top stainless hopper lid pivot w/ beveled brushed-steel hinge knuckle (ZERO flat white box!)
    const hopperLid = new THREE.Group();
    hopperLid.position.set(0, 0.114, 0.098);
    const lidHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.038, 12), brightSilver);
    lidHinge.rotation.z = Math.PI / 2;
    addBalancedInkOutline(lidHinge, 0.0012);
    const flipLid = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.008, 24), brightSilver);
    flipLid.position.set(0, 0.004, -0.098);
    addBalancedInkOutline(flipLid, 0.0014);
    const lidTab = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.01, 0.018), redWoodMat);
    lidTab.position.set(0, 0.01, -0.192);
    hopperLid.add(lidHinge, flipLid, lidTab);
    sifterTilt.add(hopperLid);

    // Side brass-bezel analog pressure gauge dial + animated needle pivot on left side (sifter_keyframe_v3!)
    const sifterDialCase = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 18), crankBrassMat);
    sifterDialCase.rotation.z = Math.PI / 2;
    sifterDialCase.position.set(-0.104, 0.012, 0.038);
    addBalancedInkOutline(sifterDialCase, 0.0012);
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
    flourPour.position.set(-0.028, 0.128, -0.138);
    flourPour.visible = false;
    g.add(flourPour);

    // Authored 2-Hand Hero Hold (Matches Ref B!): Right hand cleanly rearward on D-handle w/ thumb tucked atop spine (clear of drum); Left support hand supinated under lower-left drum wall (clear of crank rod)!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.038, -0.066, 0.080],
        rot: [0.20, -0.16, -1.46],
        wristPitch: 0.06,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.04, 1.26, 0.84, -0.04],
          [1.08, 1.30, 0.88, 0.0],
          [1.10, 1.30, 0.88, 0.02],
          [1.06, 1.24, 0.82, 0.05]
        ),
        thumb: { cmcPitch: 0.18, cmcOppose: 0.34, mcpCurl: 0.26, ipCurl: 0.28 },
        visible: true,
      },
      left: {
        pos: [-0.166, 0.004, -0.066],
        rot: [0.14, -0.22, 1.42],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.22, 1.46, 0.94, -0.02],
          [1.26, 1.50, 0.96, 0.0],
          [1.28, 1.50, 0.96, 0.01],
          [1.22, 1.42, 0.90, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.54, ipCurl: 0.56 },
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
