import * as THREE from 'three';
import { createStylizedMaterial, getSharedInkOutlineMaterial } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import {
  BareChefHandsRig,
  createSeamlessBareChefHands,
  createSeamlessBareChefHandsRig,
} from './SculptedChefHand';
import { createSkinnedChefHand } from './SkinnedChefHand';
import {
  getBrushedSteelTex,
  getCrimsonAnodizedTex,
  getFrostingSwirlTex,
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
  pilotFlame?: THREE.Group;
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
  normalMap?: THREE.Texture | null;
  normalScale?: number;
  roughnessMap?: THREE.Texture | null;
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
  const metal = opts.metalness ?? 0.12;
  const isMetallic = metal >= 0.30;
  // Let polished stainless steel, weathered brass & cast-iron weapon hardware reflect crisp HDR IBL while keeping skin/cloth/wood pure & warm!
  const targetEnv = isMetallic
    ? Math.min(0.76, Math.max(opts.envMapIntensity ?? 0.52, 0.54))
    : Math.min(0.36, opts.envMapIntensity ?? 0.24);
  const m = createStylizedMaterial({
    color: opts.color,
    roughness: opts.roughness ?? 0.48,
    metalness: isMetallic ? Math.min(0.82, metal + 0.16) : metal,
    map: opts.map ?? null,
    normalMap: opts.normalMap,
    normalScale: opts.normalScale,
    roughnessMap: opts.roughnessMap,
    bumpMap: opts.bumpMap ?? null,
    bumpScale: opts.bumpScale ?? 0.02,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0.0,
    envMapIntensity: targetEnv,
    rimColor: 0xfff4e0,
    rimStrength: opts.rimStrength ?? 0.15,
    halftoneStrength: opts.halftoneStrength ?? 0.14,
    sssColor: opts.sssColor,
    sssStrength: opts.sssStrength ?? 0.0,
  });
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

  const outlineMat = getSharedInkOutlineMaterial(color);
  const outline = new THREE.Mesh(geo, outlineMat);
  outline.scale.set(1 + (padMeters * 2) / sx, 1 + (padMeters * 2) / sy, 1 + (padMeters * 2) / sz);
  outline.userData.skipNormalOutline = true;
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
  // Retro culinary "YUM YUM'S • BUTANE 450°F" bakery fuel canister label printed cleanly on BOTH faces (0° & 180°)!
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const creamG = ctx.createLinearGradient(0, 0, 512, 0);
  creamG.addColorStop(0, '#e0d2b2');
  creamG.addColorStop(0.28, '#fcf5e2');
  creamG.addColorStop(0.55, '#eadcc0');
  creamG.addColorStop(0.82, '#f8eed6');
  creamG.addColorStop(1, '#e0d2b2');
  ctx.fillStyle = creamG;
  ctx.fillRect(0, 0, 512, 336);

  const redG = ctx.createLinearGradient(0, 0, 512, 0);
  redG.addColorStop(0, '#9e1c20');
  redG.addColorStop(0.32, '#db3238');
  redG.addColorStop(0.68, '#981b1f');
  redG.addColorStop(1, '#9e1c20');
  ctx.fillStyle = redG;
  ctx.fillRect(0, 336, 512, 176);

  // Crisp gold & charcoal retro bakery fuel trim stripes
  ctx.fillStyle = '#1d1a24';
  ctx.fillRect(0, 330, 512, 8);
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(0, 318, 512, 8);
  ctx.fillRect(0, 14, 512, 6);

  // Compact centered culinary butane typography (~62° arc width -> 100% uncropped between purple sight tube & right cuff!)
  ctx.textAlign = 'center';
  for (const cx of [128, 384]) {
    ctx.strokeStyle = '#9e1c20';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(cx - 72, 46, 144, 246);
    ctx.fillStyle = '#9e1c20';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText("YUM YUM'S", cx, 94);
    ctx.fillStyle = '#1f232e';
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText('BUTANE', cx, 142);
    ctx.fillStyle = '#d96b1c';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('★ 450°F PRO ★', cx, 188);
    ctx.fillStyle = '#2a2d38';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('CRÈME BRÛLÉE FUEL', cx, 232);
    ctx.fillStyle = '#fdf4de';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('NET WT 8 OZ', cx, 420);
  }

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
      map: getDamascusTex(),
      emissive: 0x223244,
      emissiveIntensity: 0.22,
      metalness: 0.44,
      roughness: 0.14,
      envMapIntensity: 0.68,
      rimStrength: 0.34,
    });
    const brightSteel = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.48,
      roughness: 0.14,
      envMapIntensity: 0.52,
    });
    const pakkawood = earthMat({
      color: 0xffd8bc,
      map: getWalnutWoodTex(),
      metalness: 0.04,
      roughness: 0.40,
      envMapIntensity: 0.24,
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

    // 1. Slim Ergonomic Pakkawood Full-Tang Handle (~25% slimmer profile so right fingers wrap fully around wood!)
    const handleShape = new THREE.Shape();
    handleShape.moveTo(0, -0.077);
    handleShape.lineTo(0.029, -0.077); // hooked pommel butt
    handleShape.quadraticCurveTo(0.024, -0.045, 0.025, -0.005); // ergonomic palm swell
    handleShape.quadraticCurveTo(0.026, 0.042, 0.022, 0.078); // finger guard curve
    handleShape.lineTo(0, 0.078);
    handleShape.quadraticCurveTo(-0.003, 0.0, 0, -0.077);

    const handleGeo = new THREE.ExtrudeGeometry(handleShape, {
      depth: 0.013,
      bevelEnabled: true,
      bevelThickness: 0.0024,
      bevelSize: 0.0024,
      bevelSegments: 2,
    });
    handleGeo.center();
    const handle = new THREE.Mesh(handleGeo, pakkawood);
    handle.rotation.y = Math.PI / 2;
    addBalancedInkOutline(handle, 0.0017);
    bladePivot.add(handle);

    // Exposed Full-Tang Steel Spine & Belly Strip + 3 Flush Domed Brass Rivets
    const tangCore = new THREE.Mesh(new THREE.BoxGeometry(0.0044, 0.152, 0.025), brightSteel);
    bladePivot.add(tangCore);

    for (const ry of [-0.048, 0.0, 0.046]) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.0050, 0.0050, 0.0195, 12), brassRivet);
      rivet.rotation.z = Math.PI / 2;
      rivet.position.set(0, ry, 0.0);
      const rivetRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.021, 10), brightSteel);
      rivetRing.rotation.z = Math.PI / 2;
      rivetRing.position.set(0, ry, 0.0);
      bladePivot.add(rivet, rivetRing);
    }

    // Contoured Machined Brass Pommel End-Cap & Forged Stepped Brass/Steel Bolster Guard!
    const pommelCap = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.013, 0.030), brassRivet);
    pommelCap.position.set(0, -0.078, -0.001);
    addBalancedInkOutline(pommelCap, 0.0013);
    bladePivot.add(pommelCap);

    // 2. Forged Tapered Bolster & Brass Accent Collar (y = +0.076 to +0.104)
    const bolsterGeo = new THREE.CylinderGeometry(0.010, 0.0115, 0.028, 14);
    bolsterGeo.scale(0.84, 1.0, 1.38);
    bolsterGeo.computeBoundingBox();
    const bolster = new THREE.Mesh(bolsterGeo, brightSteel);
    bolster.position.set(0, 0.088, 0.002);
    addBalancedInkOutline(bolster, 0.0015);
    const bolsterCollar = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.007, 0.029), brassRivet);
    bolsterCollar.position.set(0, 0.076, 0.001);
    bladePivot.add(bolster, bolsterCollar);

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

    // Glowing Electric-Cyan Plasma Cutting Edge seated directly along the CURVED RAZOR BELLY (exact chef_knife_turnaround!)
    const edgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.100, -0.041),
      new THREE.Vector3(0, 0.180, -0.036),
      new THREE.Vector3(0, 0.265, -0.018),
      new THREE.Vector3(0, 0.326, 0.013),
    ]);
    const gauge = new THREE.Mesh(
      new THREE.TubeGeometry(edgeCurve, 18, 0.0028, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    bladePivot.add(gauge);

    // Sleek forged steel fuller groove along upper blade flat (removed dark distracting Granton oval dots for crisp gleaming French chef's steel!)
    const fullerMat = earthMat({ color: 0xb8c8d8, metalness: 0.52, roughness: 0.18 });
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.0062, 0.175, 0.0028), fullerMat);
    fuller.position.set(0, 0.212, 0.004);
    bladePivot.add(fuller);

    // Sleek forged steel & brass spine channel + heat-sink micro-fins along straight back spine
    const spineChannel = new THREE.Mesh(new THREE.BoxGeometry(0.0062, 0.208, 0.0046), brassRivet);
    spineChannel.position.set(0, 0.212, 0.0155);
    bladePivot.add(spineChannel);
    for (let fi = 0; fi < 6; fi++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.0078, 0.0045, 0.0072), slateTech);
      fin.position.set(0, 0.128 + fi * 0.032, 0.0168);
      bladePivot.add(fin);
    }

    // Compact recessed brass bolster micro-capacitor (replaces stray dark heel squares!)
    const heelCap = new THREE.Group();
    heelCap.position.set(-0.0045, 0.112, 0.010);
    const capCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.018, 10), brassRivet);
    const clampStrap = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.0045, 0.014), brightSteel);
    heelCap.add(capCyl, clampStrap);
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

    // Authored Grips (snug full-finger wrap around slimmed Pakkawood handle & bolster — zero index air gap!)
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.013, -0.072, 0.080],
        rot: [0.06, -0.14, -1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.38, 1.60, 1.02, -0.02],
          [1.42, 1.64, 1.04, 0.0],
          [1.42, 1.64, 1.04, 0.01],
          [1.38, 1.58, 1.00, 0.02]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.48, mcpCurl: 0.44, ipCurl: 0.46 },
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

    const whiteCuffMat = earthMat({
      color: 0xf9f3e8,
      roughness: 0.62,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const brightPinkFrosting = earthMat({
      color: 0xff94c8,
      map: getFrostingSwirlTex(),
      emissive: 0x7c1646,
      emissiveIntensity: 0.18,
      roughness: 0.24,
      metalness: 0.0,
      sssColor: 0xff9ec7,
      sssStrength: 0.38,
    });
    const spentFrostingMat = earthMat({
      color: 0xff82bc,
      map: getFrostingSwirlTex(),
      emissive: 0x7c1646,
      emissiveIntensity: 0.12,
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

    // === UNIFIED DEFORMABLE PLEATED SILICONE PASTRY BAG (ZERO separate grey outer shell / pink egg!) ===
    const magazine = new THREE.Group();
    const bagBody = new THREE.Group();
    // Anchor bagBody pivot squarely at coupler mouth (z = -0.295) so squeezing/draining flattens & shortens the ENTIRE unified bag + tie + ruffled tail together!
    bagBody.position.set(0, 0, -0.295);
    magazine.add(bagBody);
    g.add(magazine);

    // 1. Unified 36-Segment Pleated Glossy Buttercream Piping Bag Mesh (gauge) — closed smoothly at BOTH ends, textured w/ swirled buttercream + cellophane pleats!
    const { geo: gaugeGeo } = makeCenteredLathe(
      [
        [0.0001, 0.0],
        [0.022, 0.003],
        [0.036, 0.045],
        [0.060, 0.120],
        [0.075, 0.192],
        [0.070, 0.244],
        [0.044, 0.278],
        [0.022, 0.302], // tightly cinched directly into red silicone tie collar!
        [0.0001, 0.305],
      ],
      36
    );
    const gPos = gaugeGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const vx = gPos.getX(i);
      const vy = gPos.getY(i);
      const vz = gPos.getZ(i);
      const theta = Math.atan2(vz, vx);
      const tNorm = THREE.MathUtils.clamp((vy + 0.1525) / 0.305, 0, 1);
      // Crisp radial gather pleats converging organically into the cinched red tie collar + subtle side heat-seam!
      const pleat = 1 + Math.sin(theta * 12) * 0.036 * (0.22 + tNorm * 0.78) + Math.cos(theta * 5 + vy * 16) * 0.020;
      const seam = Math.abs(theta) < 0.16 ? 1.03 : 1.0;
      gPos.setX(i, vx * pleat * seam);
      gPos.setZ(i, vz * pleat * seam * 0.94);
    }
    gaugeGeo.computeVertexNormals();
    gaugeGeo.rotateX(Math.PI / 2); // narrow coupler tip at -Z, wide belly toward +Z
    gaugeGeo.translate(0, 0, 0.1525); // tip pinned at local z = 0, cinched tie end at z = +0.305!
    gaugeGeo.computeBoundingBox();
    const gauge = new THREE.Mesh(gaugeGeo, brightPinkFrosting);
    gauge.position.set(0, 0, 0);
    addBalancedInkOutline(gauge, 0.0017);
    // Translucent cream-tinted silicone pastry bag skin over swirled strawberry buttercream (matches frosting_piping_bag_turnaround!)
    const outerBagSkin = new THREE.Mesh(
      gaugeGeo,
      earthMat({
        color: 0xfff8ee,
        transparent: true,
        opacity: 0.26,
        roughness: 0.20,
        metalness: 0.04,
        depthWrite: false,
        rimStrength: 0.36,
      })
    );
    outerBagSkin.scale.set(1.032, 1.032, 1.005);
    outerBagSkin.userData.skipNormalOutline = true;
    bagBody.add(gauge, outerBagSkin);

    // 2. Red Silicone Tie Band + Multi-Pleat Ruffled Flared Pastry Bag Tail (anchored cleanly to unified bag neck!)
    const rubberBand = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0052, 10, 22), redElastic);
    rubberBand.position.set(0, 0, 0.303);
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
    gatheredTail.scale.setScalar(0.72);
    gatheredTail.position.set(-0.008, 0.002, 0.339);
    addBalancedInkOutline(gatheredTail, 0.0014);
    bagBody.add(gatheredTail);

    // 3. Dedicated Unified Crumpled/Twisted Deflated Spent Piping Bag (ZERO grey translucent shell around an inner egg!)
    const spentMagazine = new THREE.Group();
    spentMagazine.visible = false;
    const spentBagGeo = gaugeGeo.clone();
    const sPos = spentBagGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const sx = sPos.getX(i);
      const sy = sPos.getY(i);
      const sz = sPos.getZ(i);
      const th = Math.atan2(sy, sx);
      // Visibly squeezed-flat, wrung-out, twisted empty buttercream-stained pastry bag!
      const twistAng = sz * 4.2;
      const rx = sx * Math.cos(twistAng) - sy * Math.sin(twistAng);
      const ry = sx * Math.sin(twistAng) + sy * Math.cos(twistAng);
      const crinkle = 1 + Math.sin(th * 6 + sz * 36) * 0.22 + Math.cos(th * 3 - sz * 24) * 0.14;
      sPos.setX(i, rx * 0.56 * crinkle);
      sPos.setY(i, ry * 0.34 * crinkle);
    }
    spentBagGeo.computeVertexNormals();
    spentBagGeo.computeBoundingBox();
    const spentBagMesh = new THREE.Mesh(spentBagGeo, spentFrostingMat);
    spentBagMesh.position.set(0, 0, -0.295);
    addBalancedInkOutline(spentBagMesh, 0.0015);

    const spentTie = new THREE.Mesh(new THREE.TorusGeometry(0.020, 0.0048, 8, 18), redElastic);
    spentTie.position.set(0, 0, 0.008);
    const spentTail = new THREE.Mesh(tailGeo, whiteCuffMat);
    spentTail.rotation.set(Math.PI / 2, -0.28, 0.45);
    spentTail.scale.set(0.76, 0.72, 0.76);
    spentTail.position.set(-0.006, 0.002, 0.044);
    addBalancedInkOutline(spentTail, 0.0014);

    spentMagazine.add(spentBagMesh, spentTie, spentTail);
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
    metalTip.scale.set(1.30, 1.32, 1.30);
    metalTip.position.set(0, 0, -0.372);
    addBalancedInkOutline(metalTip, 0.0016);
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

    // First-person muzzle burst VFX: Opaque-glossy 3D helical piped buttercream frosting ribbon stream + chunky icing droplets (unmistakably pressurized cake frosting!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0, -0.42);
    const swirlPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      const r = 0.008 + t * 0.026;
      const a = t * Math.PI * 5.0;
      swirlPts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -t * 0.95));
    }
    const swirlCurve = new THREE.CatmullRomCurve3(swirlPts);
    const swirlRibbon = new THREE.Mesh(new THREE.TubeGeometry(swirlCurve, 32, 0.017, 10, false), brightPinkFrosting);
    addBalancedInkOutline(swirlRibbon, 0.0014);
    muzzleFx.add(swirlRibbon);
    // Chunky glossy piped frosting droplets & star-tip splashes flying forward along aim vector!
    const dropSpecs: [number, number, number, number][] = [
      [-0.042, 0.034, -0.22, 0.018],
      [0.048, -0.028, -0.34, 0.016],
      [-0.056, -0.032, -0.52, 0.020],
      [0.052, 0.044, -0.66, 0.017],
      [-0.026, 0.052, -0.82, 0.015],
      [0.024, -0.048, -0.92, 0.014],
    ];
    for (const [dx, dy, dz, dr] of dropSpecs) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(dr, 10, 8), brightPinkFrosting);
      drop.scale.set(1.0, 0.9, 1.45);
      drop.position.set(dx, dy, dz);
      addBalancedInkOutline(drop, 0.0011);
      muzzleFx.add(drop);
    }
    const frostPuff = createPainterlyPuffCloud([
      [0.0, 0.0, -0.05, 0.14, 0xffe4f4],
      [0.0, 0.0, -0.18, 0.12, 0xff8ac8],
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

    // Authored Two-Hand Pastry Decorator Hold: left forearm enters naturally from bottom-left cupping coupler; right thumb & fingers wrap tightly around red collar & ruffled tail!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.036, 0.002, 0.104],
        rot: [0.10, -0.18, -1.36],
        wristPitch: 0.04,
        wristYaw: -0.02,
        fingers: makeFingers(
          [1.28, 1.52, 0.96, -0.02],
          [1.32, 1.56, 0.98, 0.0],
          [1.34, 1.56, 0.98, 0.01],
          [1.28, 1.48, 0.94, 0.03]
        ),
        thumb: { cmcPitch: 0.28, cmcOppose: 0.44, mcpCurl: 0.52, ipCurl: 0.54 },
        visible: true,
      },
      left: {
        pos: [-0.048, -0.042, -0.145],
        rot: [0.24, 0.52, 1.15],
        wristPitch: 0.04,
        wristYaw: 0.04,
        fingers: makeFingers(
          [0.78, 0.94, 0.60, -0.03],
          [0.84, 1.00, 0.64, 0.0],
          [0.88, 1.04, 0.66, 0.02],
          [0.86, 0.98, 0.62, 0.04]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.34, mcpCurl: 0.36, ipCurl: 0.38 },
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
    const matteBlack = earthMat({ color: 0x353948, metalness: 0.24, roughness: 0.42, envMapIntensity: 0.34 });
    const redPlastic = earthMat({ color: 0xffffff, map: getCrimsonAnodizedTex(), roughness: 0.34, metalness: 0.10 });

    // 1. Removable Butane Fuel Canister (parts.magazine at (0, -0.12, 0))
    const magazine = new THREE.Group();
    magazine.position.set(0, -0.12, 0);

    // CylinderGeometry gives perfectly linear V UVs so "KITCHEN / TORCH / BUTANE FUEL" renders unstretched & faces camera!
    const bottleGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.196, 24, 1, false);
    bottleGeo.computeBoundingBox();
    const bottle = new THREE.Mesh(
      bottleGeo,
      earthMat({ color: 0xffffff, map: getButaneTex(), roughness: 0.32, metalness: 0.16, envMapIntensity: 0.34 })
    );
    bottle.rotation.y = Math.PI * 1.04; // Center compact "YUM YUM'S / BUTANE ★ 450°F PRO ★ / CRÈME BRÛLÉE FUEL" label squarely at camera with clean left & right margins!
    addBalancedInkOutline(bottle, 0.0018);
    // Machined top & bottom crimped tin canister rim beads
    for (const ry of [0.096, -0.096]) {
      const bead = new THREE.Mesh(new THREE.TorusGeometry(0.0485, 0.0032, 8, 24), brightSilver);
      bead.rotation.x = Math.PI / 2;
      bead.position.y = ry;
      magazine.add(bead);
    }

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

    // === SUBTLE ALIEN TECH (< 8%): Compact violet power-cell vial mounted cleanly on FRONT-LEFT silhouette flank (-X, -Z) so ALL 4 label lines stay 100% unoccluded! ===
    const violetCell = new THREE.Group();
    violetCell.position.set(-0.056, -0.008, -0.032);
    violetCell.rotation.set(0, 0.45, 0.06);
    const cellGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.068, 10),
      new THREE.MeshBasicMaterial({ color: 0xb678ff })
    );
    const cellCapTop = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.009, 10), brightSilver);
    cellCapTop.position.y = 0.034;
    const cellCapBot = cellCapTop.clone();
    cellCapBot.position.y = -0.034;
    // Machined brushed-steel clamp brackets & brass hex bolts locking violet alien cell snugly to canister (ZERO floating noodle wire!)
    for (const cy of [0.016, -0.016]) {
      const clampRing = new THREE.Mesh(new THREE.TorusGeometry(0.0135, 0.0028, 8, 16), brightSilver);
      clampRing.rotation.x = Math.PI / 2;
      clampRing.position.y = cy;
      const bracketArm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.009, 0.014), brightSilver);
      bracketArm.position.set(0.012, cy, 0);
      const boltHead = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.018, 6), brassMat);
      boltHead.rotation.x = Math.PI / 2;
      boltHead.position.set(0.008, cy, 0);
      violetCell.add(clampRing, bracketArm, boltHead);
    }
    // Compact brass fuel-feed elbow tucked right onto torch shroud (stays solidly mounted during canister swap!)
    const copperLeadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.040, 0.016, -0.012),
      new THREE.Vector3(-0.048, 0.034, -0.004),
      new THREE.Vector3(-0.028, 0.046, 0.004),
    ]);
    const copperLead = new THREE.Mesh(
      new THREE.TubeGeometry(copperLeadCurve, 10, 0.0034, 8, false),
      brassMat
    );
    g.add(copperLead);
    violetCell.add(cellGlass, cellCapTop, cellCapBot);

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
    spentCell.position.set(-0.056, -0.008, -0.032);
    spentCell.rotation.set(0, 0.45, 0.06);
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

    // 2B. Sculpted Ergonomic Culinary Rear Pistol-Grip Handle (slim r=0.015 behind butane canister -> ALL 4 curled right fingers wrap VISIBLY around left/front of grip & red trigger!)
    const walnutGripMat = earthMat({
      color: 0xffffff,
      map: getWalnutWoodTex(),
      roughness: 0.44,
      metalness: 0.04,
      envMapIntensity: 0.18,
    });
    const gripNeckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.054, 0.022),
      new THREE.Vector3(0, 0.050, 0.056),
      new THREE.Vector3(0, 0.036, 0.075),
      new THREE.Vector3(0, -0.024, 0.088),
      new THREE.Vector3(0, -0.096, 0.104),
    ]);
    const gripSpine = new THREE.Mesh(new THREE.TubeGeometry(gripNeckCurve, 22, 0.0145, 14, false), matteBlack);
    addBalancedInkOutline(gripSpine, 0.0014);
    g.add(gripSpine);

    // Sculpted dark-walnut side grip scales + brass pommel cap & mounting bolt
    const gripScaleGeo = new THREE.BoxGeometry(0.031, 0.092, 0.018);
    const gripScale = new THREE.Mesh(gripScaleGeo, walnutGripMat);
    gripScale.position.set(0, -0.032, 0.090);
    gripScale.rotation.x = -0.21;
    addBalancedInkOutline(gripScale, 0.0012);
    const gripPommel = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.018, 0.014, 14), brassMat);
    gripPommel.position.set(0, -0.098, 0.105);
    gripPommel.rotation.x = -0.21;
    addBalancedInkOutline(gripPommel, 0.0012);
    const gripBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.035, 8), brassMat);
    gripBolt.rotation.z = Math.PI / 2;
    gripBolt.position.set(0, 0.044, 0.056);
    g.add(gripScale, gripPommel, gripBolt);

    // 3. Pivoted Red Piezo Ignition Trigger + Protective Matte-Black Trigger Guard Loop nestled right in front of pistol grip (parts.trigger)
    const trigger = new THREE.Group();
    trigger.position.set(0, 0.024, 0.064);
    const triggerPaddle = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.034, 0.018), redPlastic);
    triggerPaddle.position.set(0, -0.016, -0.004);
    triggerPaddle.rotation.x = 0.28;
    addBalancedInkOutline(triggerPaddle, 0.0013);
    trigger.add(triggerPaddle);
    g.add(trigger);
    const guardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.034, 0.048),
      new THREE.Vector3(0, 0.010, 0.044),
      new THREE.Vector3(0, -0.018, 0.054),
      new THREE.Vector3(0, -0.018, 0.082),
    ]);
    const triggerGuard = new THREE.Mesh(new THREE.TubeGeometry(guardCurve, 12, 0.0034, 8, false), matteBlack);
    addBalancedInkOutline(triggerGuard, 0.0011);
    g.add(triggerGuard);

    // Thumb Safety Lock Latch (parts.safetyLatch) positioned cleanly on pistol-grip bridge where right thumb rests
    const safetyLatch = new THREE.Group();
    safetyLatch.position.set(-0.016, 0.046, 0.054);
    const latchTab = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.012, 0.018), redPlastic);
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

    // Heat-blued titanium burnish band behind nozzle + recessed brass housing bolts + crisp rear ADS notch sight!
    const heatBluedMat = earthMat({ color: 0x5c6eb8, metalness: 0.62, roughness: 0.22, envMapIntensity: 0.56 });
    const blueBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0212, 0.0212, 0.026, 20), heatBluedMat);
    blueBand.rotation.x = Math.PI / 2;
    blueBand.position.set(0, 0.068, -0.244);
    g.add(blueBand);
    for (const sx of [-0.025, 0.025]) {
      for (const sz of [-0.032, 0.012]) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.006, 6), brassMat);
        screw.rotation.z = Math.PI / 2;
        screw.position.set(sx, 0.062, sz);
        g.add(screw);
      }
    }
    for (const sx of [-0.014, 0.014]) {
      const sightPost = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.014, 0.008), matteBlack);
      sightPost.position.set(sx, 0.098, 0.022);
      const sightDot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), new THREE.MeshBasicMaterial({ color: 0x3ef5ff }));
      sightDot.position.set(sx, 0.103, 0.026);
      g.add(sightPost, sightDot);
    }

    // Unmistakable Self-Luminous Electric-Blue Idle Butane Pilot Teardrop Cone protruding 17.5cm IN FRONT OF brass nozzle (NormalBlending cobalt outer shell pops against bright wood, steel bowls & ADS sightline!)
    const pilotFlame = new THREE.Group();
    pilotFlame.position.set(0, 0.068, -0.308);
    const buildPilotTeardrop = (maxR: number, len: number, liftY: number): THREE.BufferGeometry => {
      const pts: THREE.Vector2[] = [
        new THREE.Vector2(maxR * 0.56, 0.0),
        new THREE.Vector2(maxR * 0.94, len * 0.16),
        new THREE.Vector2(maxR * 1.0, len * 0.30),
        new THREE.Vector2(maxR * 0.80, len * 0.52),
        new THREE.Vector2(maxR * 0.44, len * 0.76),
        new THREE.Vector2(maxR * 0.12, len * 0.94),
        new THREE.Vector2(0.0005, len),
      ];
      const geo = new THREE.LatheGeometry(pts, 18);
      geo.rotateX(-Math.PI / 2); // +Y extends straight forward along -Z
      const pAttr = geo.attributes.position;
      for (let i = 0; i < pAttr.count; i++) {
        const z = pAttr.getZ(i);
        const t = THREE.MathUtils.clamp(-z / Math.max(0.001, len), 0, 1);
        pAttr.setY(i, pAttr.getY(i) + liftY * t * t);
      }
      geo.computeVertexNormals();
      return geo;
    };
    const pilotOuter = new THREE.Mesh(
      buildPilotTeardrop(0.026, 0.175, 0.008),
      new THREE.MeshBasicMaterial({
        color: 0x008cff,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    pilotOuter.userData.skipNormalOutline = true;
    const pilotMid = new THREE.Mesh(
      buildPilotTeardrop(0.0175, 0.128, 0.005),
      new THREE.MeshBasicMaterial({
        color: 0x26f0ff,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    pilotMid.userData.skipNormalOutline = true;
    const pilotInner = new THREE.Mesh(
      buildPilotTeardrop(0.0095, 0.076, 0.002),
      new THREE.MeshBasicMaterial({
        color: 0xeaffff,
      })
    );
    pilotInner.userData.skipNormalOutline = true;
    const pilotHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 12, 10),
      new THREE.MeshBasicMaterial({
        color: 0x24d8ff,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    pilotHalo.scale.set(1.0, 1.0, 2.7);
    pilotHalo.position.set(0, 0.003, -0.068);
    pilotHalo.userData.skipNormalOutline = true;
    pilotFlame.add(pilotOuter, pilotMid, pilotInner, pilotHalo);
    g.add(pilotFlame);

    // True Elongated 3D Directional Blowtorch Flame Jet: Electric-Blue Mach-Diamond Core + Incandescent Gold Mid-Jet + Roaring Orange Outer Plume!
    const flame = new THREE.Group();
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.068, 0.98, 16),
      new THREE.MeshBasicMaterial({
        color: 0xff6a10,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    outerFlame.rotation.x = -Math.PI / 2;
    outerFlame.position.z = -0.48;
    outerFlame.userData.skipNormalOutline = true;
    const midFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.042, 0.68, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffc83c,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    midFlame.rotation.x = -Math.PI / 2;
    midFlame.position.z = -0.33;
    midFlame.userData.skipNormalOutline = true;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.022, 0.44, 14),
      new THREE.MeshBasicMaterial({
        color: 0x3ef5ff,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    innerFlame.rotation.x = -Math.PI / 2;
    innerFlame.position.z = -0.21;
    innerFlame.userData.skipNormalOutline = true;
    for (const [mz, mr, col] of [[-0.14, 0.018, 0xc8ffff], [-0.30, 0.024, 0xffe484], [-0.52, 0.032, 0xff8424]] as const) {
      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(mr, 0),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.90,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      diamond.scale.set(0.8, 0.8, 2.2);
      diamond.position.z = mz;
      diamond.userData.skipNormalOutline = true;
      flame.add(diamond);
    }
    flame.add(outerFlame, midFlame, innerFlame);
    flame.position.set(0, 0.068, -0.312);
    g.add(flame);

    // Authored Grips: Right hand seated strictly on the rear pistol handle (zero finger clipping into butane canister!); Left hand cradling lower butane canister!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.022, -0.022, 0.126],
        rot: [0.06, 0.02, -1.44],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.94, 1.20, 0.76, 0.01], // index seated cleanly on red piezo trigger shoe
          [1.42, 1.62, 1.04, 0.0],
          [1.44, 1.64, 1.04, 0.0],
          [1.38, 1.58, 1.00, 0.02]
        ),
        thumb: { cmcPitch: 0.30, cmcOppose: 0.44, mcpCurl: 0.54, ipCurl: 0.56 },
        visible: true,
      },
      left: {
        pos: [-0.046, -0.094, 0.024],
        rot: [0.14, 0.30, 1.42],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.86, 1.04, 0.66, -0.04],
          [0.92, 1.10, 0.70, 0.0],
          [0.96, 1.12, 0.72, 0.02],
          [0.92, 1.06, 0.68, 0.05]
        ),
        thumb: { cmcPitch: 0.30, cmcOppose: 0.38, mcpCurl: 0.42, ipCurl: 0.44 },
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
        pilotFlame,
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
    const perfBarrelMat = earthMat({
      color: 0xffffff,
      map: getPerforatedBarrelTex(),
      metalness: 0.38,
      roughness: 0.24,
      envMapIntensity: 0.36,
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
    const redWoodMat = earthMat({ color: 0xffffff, map: getCrimsonAnodizedTex(), roughness: 0.36, metalness: 0.08, envMapIntensity: 0.26, normalScale: 0.95 });
    const gunmetalPbr = ProceduralPBR.structuralSteelPbr(1, 1);
    const slateTech = earthMat({
      color: 0x7a8ca4,
      map: gunmetalPbr.map,
      normalMap: gunmetalPbr.normalMap,
      normalScale: 0.95,
      roughnessMap: gunmetalPbr.roughnessMap,
      metalness: 0.62,
      envMapIntensity: 0.72,
    });

    // Lower-Slung Compact Rotary-Drum Flour Sifter Hopper (0.82x compact so LONG BOLD Twin Vented Barrels, Right Grip & Ghost-Ring Sight dominate!)
    const sifterTilt = new THREE.Group();
    sifterTilt.rotation.x = 0.14;
    sifterTilt.position.set(0, -0.118, -0.118);
    sifterTilt.scale.setScalar(0.84);
    g.add(sifterTilt);

    // 1. Sleek Brushed Stainless 3-Cup Sifter Hopper Drum (compact r=0.068, h=0.142 so twin barrels & ghost-ring sight dominate!)
    const { geo: cupGeo } = makeCenteredLathe(
      [
        [0.062, 0.0],
        [0.064, 0.036],
        [0.066, 0.071],
        [0.068, 0.106],
        [0.070, 0.142],
      ],
      26
    );
    const cup = new THREE.Mesh(cupGeo, sifterCupMat);
    cup.rotation.y = Math.PI * 1.18;
    addBalancedInkOutline(cup, 0.0017);
    sifterTilt.add(cup);

    const { geo: innerGeo } = makeCenteredLathe(
      [
        [0.0612, 0.0],
        [0.0652, 0.071],
        [0.0692, 0.142],
      ],
      26
    );
    const innerCup = new THREE.Mesh(innerGeo, innerLinerMat);
    sifterTilt.add(innerCup);

    for (const [ry, rr] of [
      [0.071, 0.070],
      [-0.071, 0.062],
    ]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.0056, 8, 26), brightSilver);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = ry;
      sifterTilt.add(rim);
    }

    const screen = new THREE.Mesh(new THREE.CylinderGeometry(0.061, 0.061, 0.004, 20), darkMeshMat);
    screen.position.y = -0.042;
    sifterTilt.add(screen);
    for (let mi = -3; mi <= 3; mi++) {
      const off = mi * 0.015;
      const chord = Math.sqrt(Math.max(0.0001, 0.060 * 0.060 - off * off)) * 2;
      const wX = new THREE.Mesh(new THREE.BoxGeometry(chord, 0.0020, 0.0020), brightSilver);
      wX.position.set(0, -0.039, off);
      const wZ = new THREE.Mesh(new THREE.BoxGeometry(0.0020, 0.0020, chord), brightSilver);
      wZ.position.set(off, -0.039, 0);
      sifterTilt.add(wX, wZ);
    }

    // === HEROIC LONG TWIN PERFORATED SCATTER-BARRELS + FLARED WIRE-MESH BLAST DIFFUSER + GHOST-RING SIGHT (mounted cleanly FORWARD of the sifter hopper z = -0.180..-0.505 so sideways-hinged lid NEVER intersects barrels!) ===
    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.022, -0.180);
    for (const bx of [-0.034, 0.034]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.325, 18), perfBarrelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(bx, 0, -0.158);
      addBalancedInkOutline(barrel, 0.0016);
      const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.029, 0.032, 18), crankBrassMat);
      muzzleRing.rotation.x = Math.PI / 2;
      muzzleRing.position.set(bx, 0, -0.312);
      addBalancedInkOutline(muzzleRing, 0.0014);
      const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.034, 14), new THREE.MeshBasicMaterial({ color: 0x0e1018 }));
      bore.rotation.x = Math.PI / 2;
      bore.position.set(bx, 0, -0.314);
      barrelGroup.add(barrel, muzzleRing, bore);
    }
    const diffuserFrame = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.062, 0.022), slateTech);
    diffuserFrame.position.set(0, 0, -0.328);
    addBalancedInkOutline(diffuserFrame, 0.0014);
    barrelGroup.add(diffuserFrame);
    for (let gi = -4; gi <= 4; gi++) {
      const vWire = new THREE.Mesh(new THREE.BoxGeometry(0.0026, 0.052, 0.004), brightSilver);
      vWire.position.set(gi * 0.015, 0, -0.339);
      barrelGroup.add(vWire);
    }
    for (let gj = -1; gj <= 1; gj++) {
      const hWire = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.0026, 0.004), brightSilver);
      hWire.position.set(0, gj * 0.016, -0.339);
      barrelGroup.add(hWire);
    }
    const barrelClamp = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.036, 0.044), slateTech);
    barrelClamp.position.set(0, 0, -0.165);
    addBalancedInkOutline(barrelClamp, 0.0014);
    const pumpForend = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.135, 16), redWoodMat);
    pumpForend.rotation.x = Math.PI / 2;
    pumpForend.position.set(0, -0.042, -0.175);
    addBalancedInkOutline(pumpForend, 0.0014);
    const topRib = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.29), brightSilver);
    topRib.position.set(0, 0.030, -0.155);
    addBalancedInkOutline(topRib, 0.0012);
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.024, 0.010), crankBrassMat);
    frontPost.position.set(0, 0.046, -0.292);
    const frontRing = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0034, 8, 22), crankBrassMat);
    frontRing.position.set(0, 0.064, -0.292);
    const frontBead = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 8), new THREE.MeshBasicMaterial({ color: 0x3ef5ff }));
    frontBead.position.set(0, 0.064, -0.292);
    const rearRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0036, 8, 22), crankBrassMat);
    rearRing.position.set(0, 0.064, -0.015);
    // Solid bolted steel breech manifold & brass feed chute physically welding twin barrels to the sifter hopper!
    const breechBlock = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.068, 0.056), slateTech);
    breechBlock.position.set(0, -0.024, 0.002);
    addBalancedInkOutline(breechBlock, 0.0014);
    const feedChute = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.072, 16), crankBrassMat);
    feedChute.position.set(0, -0.078, 0.008);
    feedChute.rotation.x = 0.20;
    addBalancedInkOutline(feedChute, 0.0014);
    barrelGroup.add(barrelClamp, pumpForend, topRib, frontPost, frontRing, frontBead, rearRing, breechBlock, feedChute);
    g.add(barrelGroup);

    // 2. Sculpted Fluffy White Flour Mound (y ∈ [0.004, 0.042])
    const flourGeo = new THREE.SphereGeometry(0.062, 18, 12);
    const fAttr = flourGeo.attributes.position;
    for (let i = 0; i < fAttr.count; i++) {
      const fx = fAttr.getX(i);
      const fy = fAttr.getY(i);
      const fz = fAttr.getZ(i);
      const ripple = 1 + Math.sin(fx * 38) * Math.cos(fz * 34) * 0.055;
      fAttr.setY(i, fy * ripple);
    }
    flourGeo.computeVertexNormals();
    const flourMound = new THREE.Mesh(flourGeo, whiteFlourMat);
    flourMound.scale.set(1.0, 0.44, 1.0);
    flourMound.position.y = 0.042;
    sifterTilt.add(flourMound);

    // 3. 3-Blade Curved Stainless Wire Agitator (parts.agitator)
    const agitator = new THREE.Group();
    agitator.position.y = 0.026;
    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3;
      const bladeGroup = new THREE.Group();
      bladeGroup.rotation.y = ang;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, -0.062, 0),
        new THREE.Vector3(0.048, -0.042, 0.010),
        new THREE.Vector3(0.058, 0.010, 0),
        new THREE.Vector3(0.028, 0.034, -0.008),
      ]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.0028, 6, false), brightSilver);
      bladeGroup.add(wire);
      agitator.add(bladeGroup);
    }
    const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.11, 10), brightSilver);
    centerHub.position.y = -0.016;
    agitator.add(centerHub);
    sifterTilt.add(agitator);

    // 4. Clean Prominent Rear Stainless D-Handle + Articulated Squeeze Trigger Bar
    const dCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.012, 0.056, 0.068),
      new THREE.Vector3(0.015, 0.058, 0.136),
      new THREE.Vector3(0.015, 0.0, 0.148),
      new THREE.Vector3(0.015, -0.058, 0.134),
      new THREE.Vector3(0.012, -0.056, 0.064),
    ]);
    const dGeo = new THREE.TubeGeometry(dCurve, 20, 0.0105, 10, false);
    dGeo.computeBoundingBox();
    const dCenter = new THREE.Vector3();
    dGeo.boundingBox!.getCenter(dCenter);
    dGeo.translate(-dCenter.x, -dCenter.y, -dCenter.z);
    dGeo.computeBoundingBox();
    const dHandle = new THREE.Mesh(dGeo, brightSilver);
    dHandle.position.copy(dCenter);
    addBalancedInkOutline(dHandle, 0.0016);
    sifterTilt.add(dHandle);

    const trigger = new THREE.Group();
    trigger.position.set(0.014, 0.048, 0.106);
    const trigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.024, 0.020),
      new THREE.Vector3(0, -0.062, 0.018),
      new THREE.Vector3(0, -0.084, 0.005),
    ]);
    const trigMesh = new THREE.Mesh(new THREE.TubeGeometry(trigCurve, 12, 0.0060, 8, false), brightSilver);
    trigger.add(trigMesh);
    sifterTilt.add(trigger);

    // 5. Lower-Rear Forged Brass Rotary Crank + Red Beechwood Knob (dropped -3.4cm lower & +3.2cm rearward -> >2cm clean air clearance from left cuff/wrist in Idle, ADS & Fire!)
    const crank = new THREE.Group();
    crank.position.set(-0.070, -0.034, 0.034);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.028, 10), crankBrassMat);
    shaft.rotation.z = Math.PI / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.048, 0.010), crankBrassMat);
    arm.position.set(-0.015, 0.022, 0);
    addBalancedInkOutline(arm, 0.0012);

    const { geo: knobGeo } = makeCenteredLathe(
      [
        [0.008, 0.0],
        [0.013, 0.01],
        [0.015, 0.024],
        [0.011, 0.038],
        [0.013, 0.044],
      ],
      14
    );
    const knob = new THREE.Mesh(knobGeo, redWoodMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(-0.038, 0.044, 0);
    addBalancedInkOutline(knob, 0.0015);
    crank.add(shaft, arm, knob);
    sifterTilt.add(crank);

    // === SUBTLE ALIEN TECH (< 8%): Segmented gunmetal cryo-resonator collar around lower sifter chamber ===
    const spinCore = new THREE.Group();
    spinCore.position.set(0, -0.058, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.069, 0.022, 26, 1, true), slateTech);
    const pulseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.071, 0.0032, 8, 26),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    pulseRing.rotation.x = Math.PI / 2;
    spinCore.add(collar, pulseRing);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const segPlate = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.020, 0.018), slateTech);
      segPlate.position.set(Math.cos(a) * 0.072, 0, Math.sin(a) * 0.072);
      segPlate.rotation.y = -a;
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.0045, 0.011, 0.009),
        new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0xffae2b : 0x3ef5ff })
      );
      led.position.set(Math.cos(a) * 0.076, 0, Math.sin(a) * 0.076);
      led.rotation.y = -a;
      spinCore.add(segPlate, led);
    }
    sifterTilt.add(spinCore);

    // RIGHT-RIM SIDEWAYS-HINGED stainless hopper lid (swings open smoothly to the RIGHT -> mathematically ZERO barrel-through-lid clipping at any angle 0°..95°!)
    const hopperLid = new THREE.Group();
    hopperLid.position.set(0.068, 0.073, 0.0);
    const lidHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.036, 12), crankBrassMat);
    lidHinge.rotation.x = Math.PI / 2;
    addBalancedInkOutline(lidHinge, 0.0012);
    const flipLid = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.070, 0.008, 24), brightSilver);
    flipLid.position.set(-0.068, 0.004, 0.0);
    addBalancedInkOutline(flipLid, 0.0014);
    const lidBead = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0036, 8, 24), crankBrassMat);
    lidBead.rotation.x = Math.PI / 2;
    lidBead.position.set(-0.068, 0.008, 0.0);
    for (let ri = 0; ri < 6; ri++) {
      const a = (ri / 6) * Math.PI * 2;
      const lRiv = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.005, 8), crankBrassMat);
      lRiv.position.set(-0.068 + Math.cos(a) * 0.056, 0.008, Math.sin(a) * 0.056);
      hopperLid.add(lRiv);
    }
    const lidTab = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.009, 0.022), redWoodMat);
    lidTab.position.set(-0.136, 0.008, 0.0);
    hopperLid.add(lidHinge, flipLid, lidBead, lidTab);
    sifterTilt.add(hopperLid);

    // Side brass-bezel analog pressure gauge dial + animated needle pivot on left side
    const sifterDialCase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 18), crankBrassMat);
    sifterDialCase.rotation.z = Math.PI / 2;
    sifterDialCase.position.set(-0.071, 0.010, 0.026);
    addBalancedInkOutline(sifterDialCase, 0.0012);
    const sifterDialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.018, 16),
      earthMat({ color: 0xf6efe0, roughness: 0.35 })
    );
    sifterDialFace.rotation.y = -Math.PI / 2;
    sifterDialFace.position.set(-0.078, 0.010, 0.026);
    const needle = new THREE.Group();
    needle.position.set(-0.080, 0.010, 0.026);
    const sifterNeedleBar = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.014, 0.0030), redWoodMat);
    sifterNeedleBar.position.y = 0.005;
    needle.add(sifterNeedleBar);
    sifterTilt.add(sifterDialCase, sifterDialFace, needle);

    // Crisp Directional Twin-Barrel Buckshot Muzzle Flash + Concentric Shock Rings positioned right at twin muzzles (y = +0.022, z = -0.52)!
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0.022, -0.52);
    for (const bx of [-0.034, 0.034]) {
      const jetCore = new THREE.Mesh(
        new THREE.ConeGeometry(0.048, 0.48, 12),
        new THREE.MeshBasicMaterial({
          color: 0xffd068,
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      jetCore.rotation.x = -Math.PI / 2;
      jetCore.position.set(bx, 0, -0.22);
      jetCore.userData.skipNormalOutline = true;
      muzzleFx.add(jetCore);
    }
    for (const [rz, rr, col] of [[-0.08, 0.072, 0xfff8e6], [-0.22, 0.115, 0x6ef7ff]] as const) {
      const shockRing = new THREE.Mesh(
        new THREE.TorusGeometry(rr, 0.0065, 8, 22),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      shockRing.position.z = rz;
      shockRing.userData.skipNormalOutline = true;
      muzzleFx.add(shockRing);
    }
    const flourCloud = createPainterlyPuffCloud([
      [-0.036, 0.012, -0.06, 0.15, 0xfffbf0],
      [0.036, -0.012, -0.06, 0.15, 0xfffbf0],
      [0.0, 0.022, -0.16, 0.14, 0x9cf8ff],
    ]);
    muzzleFx.add(flourCloud);
    muzzleFx.visible = false;
    g.add(muzzleFx);

    // Generous Luminous Bungie Tritium Ghost-Ring ADS Iron Sight atop twin scattergun barrel shroud (crystal-clear wide sight picture!)
    const ghostRingBase = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.014, 0.022), slateTech);
    ghostRingBase.position.set(0, 0.068, -0.220);
    const ghostRing = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.0036, 8, 28), slateTech);
    ghostRing.position.set(0, 0.100, -0.220);
    const ghostRingGlow = new THREE.Mesh(
      new THREE.TorusGeometry(0.0255, 0.0022, 6, 26),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    ghostRingGlow.position.set(0, 0.100, -0.220);
    const frontFiberPost = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.024, 0.008), slateTech);
    frontFiberPost.position.set(0, 0.088, -0.475);
    const frontFiberBead = new THREE.Mesh(
      new THREE.SphereGeometry(0.0054, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    frontFiberBead.position.set(0, 0.100, -0.475);
    g.add(ghostRingBase, ghostRing, ghostRingGlow, frontFiberPost, frontFiberBead);

    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.034, 0.007, 0.006),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6 })
    );
    gauge.position.set(0, 0.058, 0.068);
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

    // Authored 2-Hand Hero Hold: Right hand visibly wrapped around rear D-handle; Left hand firmly anchored on under-barrel red pump forend in Idle & ADS!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.040, -0.108, 0.086],
        rot: [0.16, -0.18, -1.46],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.08, 1.32, 0.88, -0.03],
          [1.14, 1.38, 0.92, 0.0],
          [1.16, 1.38, 0.92, 0.01],
          [1.10, 1.32, 0.86, 0.04]
        ),
        thumb: { cmcPitch: 0.18, cmcOppose: 0.34, mcpCurl: 0.32, ipCurl: 0.34 },
        visible: true,
      },
      left: {
        pos: [-0.042, -0.068, -0.172],
        rot: [0.16, 0.24, 1.66],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.20, 1.44, 0.94, -0.02],
          [1.26, 1.50, 0.98, 0.0],
          [1.28, 1.50, 0.98, 0.01],
          [1.22, 1.42, 0.92, 0.03]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.38, mcpCurl: 0.48, ipCurl: 0.50 },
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
