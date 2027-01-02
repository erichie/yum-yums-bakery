import * as THREE from 'three';
import { createStylizedMaterial } from '../engine/SpiderVerseShader';
import type { ChefHandRig, FingerRig } from './WeaponModels';

// ============================================================================
// AAA True-Skinned Single-Piece Seamless Anatomical Chef Hand & Draped Sleeve
//
// Replaces segmented primitive doll-joint hands with ONE continuous watertight
// Surface-Nets SDF organic human hand bound to a 17-bone THREE.Skeleton:
//   - Bone 0: forearmBone (lower wrist + layered red-piped cuff & draped sleeve)
//   - Bone 1: palmBone (sculpted metacarpals, tendons, thenar/hypothenar pads)
//   - Bones 2..13: 4 strong tapered fingers (MCP -> PIP -> DIP each)
//   - Bones 14..16: opposable thumb (CMC -> MCP -> IP, exact bind alignment)
// Plus:
//   - Single-piece normal-extruded SkinnedMesh pen-ink outer silhouette
//     (ZERO black seam rings across wrist, knuckles, phalanges, or thumb base!)
//   - 1024x1024 Dorsal/Palmar Split UV Atlas + paired 512x512 anatomical bump map
//   - Tailored stepped red-piped chef cuff + diagonally draped linen sleeve
// ============================================================================

interface FingerBindSpec {
  mcp: [number, number, number];
  proxLen: number;
  midLen: number;
  distLen: number;
  radii: [number, number, number, number]; // [mcp, pip, dip, tip]
}

// Canonical RIGHT-hand bind skeleton (s = +1; mirrored cleanly across X for LEFT hand s = -1)
// Real sturdy adult baker's hand proportions (18.6cm length, 8.8cm knuckle width):
// Parabolic MCP knuckle arch sloping down to pinky + sturdy full phalanges with >=2.4mm inter-digit clearance (zero voxel bridges!)
const RIGHT_FINGER_SPECS: readonly FingerBindSpec[] = [
  // Index: strong expressive baker's finger (8.2cm; sturdy fuller shaft & tip)
  {
    mcp: [-0.0312, 0.0025, -0.075],
    proxLen: 0.039,
    midLen: 0.024,
    distLen: 0.019,
    radii: [0.0102, 0.0094, 0.0084, 0.0071],
  },
  // Middle: longest, keystone peak of parabolic knuckle arch (9.0cm)
  {
    mcp: [-0.0090, 0.0062, -0.081],
    proxLen: 0.043,
    midLen: 0.027,
    distLen: 0.020,
    radii: [0.0105, 0.0097, 0.0087, 0.0073],
  },
  // Ring: gently stepped down from middle crown (8.4cm)
  {
    mcp: [0.0132, 0.0015, -0.077],
    proxLen: 0.040,
    midLen: 0.025,
    distLen: 0.019,
    radii: [0.0100, 0.0092, 0.0082, 0.0069],
  },
  // Pinky: natural downward ulnar drop & sturdy taper (6.6cm; tip aligns with ring DIP crease)
  {
    mcp: [0.0332, -0.0055, -0.066],
    proxLen: 0.031,
    midLen: 0.019,
    distLen: 0.016,
    radii: [0.0089, 0.0081, 0.0073, 0.0062],
  },
];

// True anatomical adult thumb CMC saddle mount:
// -0.28 rad (16°) natural palmar drop, +0.52 rad (30°) radial abduction, +1.18 rad (68°) real human rest thumbnail plane!
const THUMB_BASE_POS_RIGHT: [number, number, number] = [-0.0275, -0.010, -0.014];
const THUMB_BASE_ROT_RIGHT: [number, number, number] = [-0.28, 0.52, 1.18];
const THUMB_PROX_LEN = 0.041;
const THUMB_MID_LEN = 0.029;
const THUMB_DIST_LEN = 0.022;
const THUMB_RADII: [number, number, number, number] = [0.0122, 0.0106, 0.0093, 0.0076];

// Compute exact bind-pose world/hand-local coordinates of the 4 right-thumb joints
function computeRightThumbBindPoints(): [number, number, number][] {
  const m = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(THUMB_BASE_ROT_RIGHT[0], THUMB_BASE_ROT_RIGHT[1], THUMB_BASE_ROT_RIGHT[2], 'XYZ')
  );
  m.setPosition(THUMB_BASE_POS_RIGHT[0], THUMB_BASE_POS_RIGHT[1], THUMB_BASE_POS_RIGHT[2]);
  const zOffsets = [0, -THUMB_PROX_LEN, -(THUMB_PROX_LEN + THUMB_MID_LEN), -(THUMB_PROX_LEN + THUMB_MID_LEN + THUMB_DIST_LEN)];
  return zOffsets.map((z) => {
    const v = new THREE.Vector3(0, 0, z).applyMatrix4(m);
    return [v.x, v.y, v.z];
  });
}

const RIGHT_THUMB_PTS = computeRightThumbBindPoints();

// SDF Grid Bounds (covers exposed wrist z=+0.072 -> fingertips z=-0.184 & fuller baker hand width)
const X_MIN = -0.100;
const X_MAX = 0.062;
const Y_MIN = -0.052;
const Y_MAX = 0.038;
const Z_MIN = -0.19;
const Z_MAX = 0.078;

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smoothstep01(x: number): number {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

function sdTaperedCapsule(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  ra: number,
  rb: number
): number {
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const baLenSq = bax * bax + bay * bay + baz * baz;
  const t = clamp01((pax * bax + pay * bay + paz * baz) / baLenSq);
  const dx = pax - bax * t;
  const dy = pay - bay * t;
  const dz = paz - baz * t;
  const r = ra + (rb - ra) * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

function sdFlattenedFingerCapsule(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  ra: number,
  rb: number,
  isDistalTip = false
): number {
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const baLenSq = bax * bax + bay * bay + baz * baz;
  const t = clamp01((pax * bax + pay * bay + paz * baz) / baLenSq);
  const dx = pax - bax * t;
  const dy = pay - bay * t;
  const dz = paz - baz * t;
  // Gentle anatomical phalanx waisting (-2.2%) + subtle condyle fullness (+1.8%) — sturdy organic fingers, never spindly!
  const waist = 1.0 - 0.022 * Math.sin(t * Math.PI) + 0.018 * Math.cos(t * Math.PI * 2);
  // Natural rounded-oval cross section (gentle anatomical nail-bed contour without flat flipper paddles!)
  const yScale = dy > 0 ? (isDistalTip ? 1.07 : 1.04) : 0.96;
  const r = (ra + (rb - ra) * t) * waist;
  return Math.sqrt(dx * dx + dy * yScale * (dy * yScale) + dz * dz) - r;
}

function sdEllipsoid(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number
): number {
  const qx = (px - cx) / rx;
  const qy = (py - cy) / ry;
  const qz = (pz - cz) / rz;
  const k0 = Math.sqrt(qx * qx + qy * qy + qz * qz);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const k1 = Math.sqrt((qx / rx) ** 2 + (qy / ry) ** 2 + (qz / rz) ** 2);
  return (k0 * (k0 - 1.0)) / k1;
}

function distToSegment(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): { dist: number; t: number } {
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const baLenSq = bax * bax + bay * bay + baz * baz;
  const t = clamp01((pax * bax + pay * bay + paz * baz) / baLenSq);
  const dx = pax - bax * t;
  const dy = pay - bay * t;
  const dz = paz - baz * t;
  return { dist: Math.sqrt(dx * dx + dy * dy + dz * dz), t };
}

function evalRightHandBindSdf(x: number, y: number, z: number): number {
  // 1. Sculpted Anatomical Wrist & Lower Forearm (snug wrist-to-cuff proportion, zero thin wrist pinch!)
  let d = sdEllipsoid(x, y, z, 0.001, -0.0035, 0.042, 0.0298, 0.0212, 0.044);
  const wristNeck = sdEllipsoid(x, y, z, 0.0, -0.0032, 0.004, 0.0282, 0.0192, 0.024);
  d = smin(d, wristNeck, 0.010);
  // Crisp bony ulnar styloid knob on outer pinky wrist & subtle radial styloid
  const ulnarBump = sdEllipsoid(x, y, z, 0.0238, 0.0052, 0.006, 0.0084, 0.0074, 0.012);
  const radialBump = sdEllipsoid(x, y, z, -0.0230, 0.0016, 0.004, 0.0078, 0.0066, 0.0105);
  d = smin(d, ulnarBump, 0.0055);
  d = smin(d, radialBump, 0.0055);

  // 2. Sculpted Trapezoidal Adult Palm (parabolic transverse dorsal arch sloping smoothly down toward pinky!)
  const archY = 0.0056 * (1 - Math.min(1, ((x + 0.006) / 0.046) ** 2));
  const palmCore = sdEllipsoid(x, y - archY, z, 0.001, -0.0032, -0.041, 0.0448, 0.0164, 0.045);
  d = smin(d, palmCore, 0.012);

  // Sloped dorsal metacarpal knuckle arch + 4 crisp bony MCP knuckle domes & sculpted extensor tendon ridges
  const knuckBar = sdTaperedCapsule(x, y, z, -0.0315, 0.0032, -0.072, 0.0335, -0.0052, -0.064, 0.0116, 0.0096);
  d = smin(d, knuckBar, 0.0095);
  // Softly blended palmar metacarpal cushion (zero harsh horizontal ledge shadow!)
  const palmarMound = sdTaperedCapsule(x, y, z, -0.0295, -0.0064, -0.069, 0.0310, -0.0088, -0.062, 0.0092, 0.0082);
  d = smin(d, palmarMound, 0.0135);

  const knuckArchBoost = [0.0042, 0.0048, 0.0036, 0.0028];
  for (let f = 0; f < 4; f++) {
    const m = RIGHT_FINGER_SPECS[f].mcp;
    const knuck = sdEllipsoid(x, y, z, m[0], m[1] + knuckArchBoost[f], m[2] + 0.004, 0.0086, 0.0070, 0.0096);
    d = smin(d, knuck, 0.0058);
    // Subtle softly-blended dorsal extensor tendon planes (organic Bungie lighting glide — zero sharp polygon ridge seams!)
    const tendon = sdTaperedCapsule(
      x,
      y,
      z,
      m[0] * 0.36,
      0.0076,
      -0.012,
      m[0],
      m[1] + knuckArchBoost[f] - 0.0008,
      m[2] + 0.005,
      0.0032,
      0.0038
    );
    d = smin(d, tendon, 0.0082);
  }

  // Lush pear-shaped Thenar Eminence following palmar-dropped 1st metacarpal + Hypothenar Heel Pad
  const thenar = sdEllipsoid(x, y, z, -0.0260, -0.0145, -0.030, 0.0250, 0.0188, 0.033);
  const hypo = sdEllipsoid(x, y, z, 0.0248, -0.0118, -0.034, 0.0175, 0.0150, 0.032);
  d = smin(d, thenar, 0.0125);
  d = smin(d, hypo, 0.0115);

  // Subtle organic cupped palmar contour (shallow & wide — NEVER a dark circular bruise crater!)
  const palmHollow = sdEllipsoid(x, y, z, 0.002, -0.0268, -0.044, 0.022, 0.0082, 0.023);
  d = smax(d, -palmHollow, 0.012);

  // Real Anatomical Sloped Palmar Inter-Digital Webs (Commissures) extending 10.5mm distal on palmar side (crisp separation!)
  for (let f = 0; f < 3; f++) {
    const mA = RIGHT_FINGER_SPECS[f].mcp;
    const mB = RIGHT_FINGER_SPECS[f + 1].mcp;
    const wx = (mA[0] + mB[0]) * 0.5;
    const wy = (mA[1] + mB[1]) * 0.5;
    const wz = (mA[2] + mB[2]) * 0.5;
    const webBridge = sdTaperedCapsule(
      x,
      y,
      z,
      wx,
      wy - 0.0034,
      wz + 0.004,
      wx,
      wy - 0.0052,
      wz - 0.0105,
      0.0056,
      0.0038
    );
    d = smin(d, webBridge, 0.0052);
  }

  // Sculpted Fleshy First-Dorsal-Interosseous Thumb Web anchored PROXIMAL to Index MCP (z=-0.048..-0.058)
  const t1 = RIGHT_THUMB_PTS[1];
  const t2 = RIGHT_THUMB_PTS[2];
  const webMuscle = sdTaperedCapsule(
    x,
    y,
    z,
    -0.0265,
    -0.0035,
    -0.048,
    t1[0] + 0.007,
    t1[1] + 0.003,
    t1[2] + 0.008,
    0.0106,
    0.0088
  );
  const webEdge = sdTaperedCapsule(
    x,
    y,
    z,
    -0.0280,
    -0.0042,
    -0.058,
    t1[0] + 0.005,
    t1[1] + 0.001,
    t1[2] + 0.002,
    0.0068,
    0.0060
  );
  d = smin(d, webMuscle, 0.0105);
  d = smin(d, webEdge, 0.0085);

  // 3. Opposable Anatomical Thumb with sculpted MCP/IP knuckles (aligned 100% with RIGHT_THUMB_PTS!)
  let dThumb = 99;
  for (let i = 0; i < 3; i++) {
    const a = RIGHT_THUMB_PTS[i];
    const b = RIGHT_THUMB_PTS[i + 1];
    const seg = sdFlattenedFingerCapsule(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], THUMB_RADII[i], THUMB_RADII[i + 1], i === 2);
    dThumb = Math.min(dThumb, seg);
  }
  const thumbMcpNode = sdEllipsoid(x, y, z, t1[0], t1[1] + 0.0008, t1[2], 0.0110, 0.0098, 0.0092);
  const thumbIpNode = sdEllipsoid(x, y, z, t2[0], t2[1] + 0.0006, t2[2], 0.0096, 0.0086, 0.0080);
  dThumb = smin(dThumb, thumbMcpNode, 0.0032);
  dThumb = smin(dThumb, thumbIpNode, 0.0028);
  d = smin(d, dThumb, 0.0085);

  // 4. Four Cleanly Separated Tapered Anatomical Fingers with subtle PIP/DIP condyles & flattened nail beds!
  let dAllFingers = 99;
  for (let f = 0; f < 4; f++) {
    const sp = RIGHT_FINGER_SPECS[f];
    const [mx, my, mz] = sp.mcp;
    const z1 = mz - sp.proxLen;
    const z2 = z1 - sp.midLen;
    const z3 = z2 - sp.distLen;
    let dF = sdFlattenedFingerCapsule(x, y, z, mx, my, mz, mx, my, z1, sp.radii[0], sp.radii[1], false);
    dF = Math.min(dF, sdFlattenedFingerCapsule(x, y, z, mx, my, z1, mx, my, z2, sp.radii[1], sp.radii[2], false));
    dF = Math.min(dF, sdFlattenedFingerCapsule(x, y, z, mx, my, z2, mx, my, z3, sp.radii[2], sp.radii[3], true));
    // Subtle anatomical bony condyles at PIP & DIP joints (never bulbous beads!)
    const pipNode = sdEllipsoid(x, y, z, mx, my + 0.0008, z1, sp.radii[1] * 1.045, sp.radii[1] * 0.94, 0.0062);
    const dipNode = sdEllipsoid(x, y, z, mx, my + 0.0006, z2, sp.radii[2] * 1.04, sp.radii[2] * 0.92, 0.0052);
    dF = smin(dF, pipNode, 0.0024);
    dF = smin(dF, dipNode, 0.0020);
    dAllFingers = Math.min(dAllFingers, dF);
  }
  d = smin(d, dAllFingers, 0.0036);

  return d;
}

const CUBE_CORNERS: [number, number, number][] = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];

const CUBE_EDGES: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

/**
 * Computes exact anatomical skinning weights (top-4 bones, normalized sum=1) for a canonical right-hand vertex.
 * Strict finger isolation prevents adjacent-finger weight bleeding when curling tightly around weapon handles!
 */
function computeRightHandSkinWeights(
  rx: number,
  ry: number,
  rz: number
): { indices: [number, number, number, number]; weights: [number, number, number, number] } {
  // Bone indices:
  // 0 = forearmBone, 1 = palmBone
  // 2,3,4 = index mcp,pip,dip | 5,6,7 = middle | 8,9,10 = ring | 11,12,13 = pinky
  // 14,15,16 = thumb cmc,mcp,ip

  // 1. Check proximity to the 4 fingers (distal to palm)
  let bestFinger = -1;
  let bestFingerDist = Infinity;
  for (let f = 0; f < 4; f++) {
    const sp = RIGHT_FINGER_SPECS[f];
    const [mx, my, mz] = sp.mcp;
    const zEnd = mz - (sp.proxLen + sp.midLen + sp.distLen);
    const { dist } = distToSegment(rx, ry, rz, mx, my, mz, mx, my, zEnd);
    const normDist = dist - sp.radii[0];
    if (normDist < bestFingerDist) {
      bestFingerDist = normDist;
      bestFinger = f;
    }
  }

  // 2. Check proximity to thumb chain
  let bestThumbDist = Infinity;
  let thumbArcT = 0; // 0..3 across [cmc->mcp, mcp->ip, ip->tip]
  for (let i = 0; i < 3; i++) {
    const a = RIGHT_THUMB_PTS[i];
    const b = RIGHT_THUMB_PTS[i + 1];
    const { dist, t } = distToSegment(rx, ry, rz, a[0], a[1], a[2], b[0], b[1], b[2]);
    const normDist = dist - THUMB_RADII[i];
    if (normDist < bestThumbDist) {
      bestThumbDist = normDist;
      thumbArcT = i + t;
    }
  }

  // Case A: Vertex is on a Finger (strictly isolated to Palm + THAT finger's 3 bones!)
  // Starts cleanly distal to palm (mz + 0.0045) so palm=1.0 along the entire palm/web ridge -> ZERO seam cliff!
  if (bestFinger >= 0) {
    const sp = RIGHT_FINGER_SPECS[bestFinger];
    const mz = sp.mcp[2];
    if (rz < mz + 0.0045 && bestFingerDist < 0.011 && bestFingerDist < bestThumbDist) {
      const bMcp = 2 + bestFinger * 3;
      const bPip = bMcp + 1;
      const bDip = bMcp + 2;
      const zPip = mz - sp.proxLen;
      const zDip = zPip - sp.midLen;

      // Crisp anatomical hinge transitions (prevents LBS rubber-straw collapse at 90°-110° bends!)
      const palmToMcp = smoothstep01((mz + 0.0045 - rz) / 0.0105);
      const mcpToPip = smoothstep01((zPip + 0.0042 - rz) / 0.0085);
      const pipToDip = smoothstep01((zDip + 0.0036 - rz) / 0.0072);

      const wPalm = 1 - palmToMcp;
      const wMcp = palmToMcp * (1 - mcpToPip);
      const wPip = palmToMcp * mcpToPip * (1 - pipToDip);
      const wDip = palmToMcp * mcpToPip * pipToDip;

      const sum = wPalm + wMcp + wPip + wDip;
      return {
        indices: [1, bMcp, bPip, bDip],
        weights: [wPalm / sum, wMcp / sum, wPip / sum, wDip / sum],
      };
    }
  }

  // Case B: Vertex is on Thumb or Fleshy Thumb Web — C1-continuous fade to wPalm=1.0 BEFORE any finger boundary!
  // Wider smooth web transition eliminates harsh thumb-to-index web pinching during tight pistol/handle grips!
  const palmCoreDist =
    distToSegment(rx, ry, rz, -0.024, -0.002, -0.018, -0.0275, 0.001, -0.075).dist - 0.011;
  const sep = palmCoreDist - bestThumbDist;
  const thumbVsFingerFade = smoothstep01((bestFingerDist - bestThumbDist - 0.001) / 0.022);
  const radialGuard = smoothstep01((-0.016 - rx) / 0.028);
  const webInfluence = smoothstep01((sep + 0.012) / 0.028) * radialGuard;
  const baseAnchor = smoothstep01((thumbArcT - 0.08) / 0.34);
  const distalLock = smoothstep01((thumbArcT - 0.64) / 0.28) * smoothstep01((0.015 - bestThumbDist) / 0.010);
  const wThumbTotal = clamp01(Math.max(webInfluence * baseAnchor, distalLock) * thumbVsFingerFade);

  if (wThumbTotal > 0.001) {
    // Crisp anatomical thumb MCP & IP hinge bands
    const cmcToMcp = smoothstep01((thumbArcT - 0.85) / 0.30);
    const mcpToIp = smoothstep01((thumbArcT - 1.85) / 0.30);

    const wPalm = 1 - wThumbTotal;
    const wCmc = wThumbTotal * (1 - cmcToMcp);
    const wMcp = wThumbTotal * cmcToMcp * (1 - mcpToIp);
    const wIp = wThumbTotal * cmcToMcp * mcpToIp;

    const sum = wPalm + wCmc + wMcp + wIp;
    return {
      indices: [1, 14, 15, 16],
      weights: [wPalm / sum, wCmc / sum, wMcp / sum, wIp / sum],
    };
  }

  // Case C: Forearm / Wrist / Palm core (smooth anatomical wrist bend across z ∈ [-0.014, +0.018])
  const wForearm = smoothstep01((rz - -0.014) / 0.032);
  const wPalm = 1 - wForearm;
  return {
    indices: [0, 1, 0, 0],
    weights: [wForearm, wPalm, 0, 0],
  };
}

interface SkinnedHandGeoBundle {
  handGeo: THREE.BufferGeometry;
  inkGeo: THREE.BufferGeometry;
}

function buildSkinnedHandGeometry(mirrorX: boolean): SkinnedHandGeoBundle {
  const nx = 72;
  const ny = 42;
  const nz = 100;
  const dx = (X_MAX - X_MIN) / (nx - 1);
  const dy = (Y_MAX - Y_MIN) / (ny - 1);
  const dz = (Z_MAX - Z_MIN) / (nz - 1);

  const vals = new Float32Array(nx * ny * nz);
  const vIdx = (ix: number, iy: number, iz: number) => (iz * ny + iy) * nx + ix;

  for (let iz = 0; iz < nz; iz++) {
    const z = Z_MIN + iz * dz;
    for (let iy = 0; iy < ny; iy++) {
      const y = Y_MIN + iy * dy;
      for (let ix = 0; ix < nx; ix++) {
        const x = X_MIN + ix * dx;
        vals[vIdx(ix, iy, iz)] = evalRightHandBindSdf(x, y, z);
      }
    }
  }

  const cellToVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cIdx = (ix: number, iy: number, iz: number) => (iz * (ny - 1) + iy) * (nx - 1) + ix;
  const positions: number[] = [];
  const cv = new Float32Array(8);

  for (let iz = 0; iz < nz - 1; iz++) {
    for (let iy = 0; iy < ny - 1; iy++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = CUBE_CORNERS[c];
          const v = vals[vIdx(ix + ox, iy + oy, iz + oz)];
          cv[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        for (let e = 0; e < 12; e++) {
          const [a, b] = CUBE_EDGES[e];
          const va = cv[a];
          const vb = cv[b];
          if ((va < 0) !== (vb < 0)) {
            const t = va / (va - vb);
            const ca = CUBE_CORNERS[a];
            const cb = CUBE_CORNERS[b];
            sx += ix + ca[0] + (cb[0] - ca[0]) * t;
            sy += iy + ca[1] + (cb[1] - ca[1]) * t;
            sz += iz + ca[2] + (cb[2] - ca[2]) * t;
            count++;
          }
        }
        const vertId = positions.length / 3;
        cellToVert[cIdx(ix, iy, iz)] = vertId;
        positions.push(X_MIN + (sx / count) * dx, Y_MIN + (sy / count) * dy, Z_MIN + (sz / count) * dz);
      }
    }
  }

  const indices: number[] = [];
  const pushQuad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) {
      indices.push(a, d, c, a, c, b);
    } else {
      indices.push(a, b, c, a, c, d);
    }
  };

  for (let iz = 1; iz < nz - 1; iz++) {
    for (let iy = 1; iy < ny - 1; iy++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        const v0 = vals[vIdx(ix, iy, iz)];
        const v1 = vals[vIdx(ix + 1, iy, iz)];
        if ((v0 < 0) !== (v1 < 0)) {
          pushQuad(
            cellToVert[cIdx(ix, iy - 1, iz - 1)],
            cellToVert[cIdx(ix, iy, iz - 1)],
            cellToVert[cIdx(ix, iy, iz)],
            cellToVert[cIdx(ix, iy - 1, iz)],
            v0 < 0
          );
        }
      }
    }
  }
  for (let iz = 1; iz < nz - 1; iz++) {
    for (let iy = 0; iy < ny - 1; iy++) {
      for (let ix = 1; ix < nx - 1; ix++) {
        const v0 = vals[vIdx(ix, iy, iz)];
        const v1 = vals[vIdx(ix, iy + 1, iz)];
        if ((v0 < 0) !== (v1 < 0)) {
          pushQuad(
            cellToVert[cIdx(ix - 1, iy, iz - 1)],
            cellToVert[cIdx(ix - 1, iy, iz)],
            cellToVert[cIdx(ix, iy, iz)],
            cellToVert[cIdx(ix, iy, iz - 1)],
            v0 < 0
          );
        }
      }
    }
  }
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let iy = 1; iy < ny - 1; iy++) {
      for (let ix = 1; ix < nx - 1; ix++) {
        const v0 = vals[vIdx(ix, iy, iz)];
        const v1 = vals[vIdx(ix, iy, iz + 1)];
        if ((v0 < 0) !== (v1 < 0)) {
          pushQuad(
            cellToVert[cIdx(ix - 1, iy - 1, iz)],
            cellToVert[cIdx(ix, iy - 1, iz)],
            cellToVert[cIdx(ix, iy, iz)],
            cellToVert[cIdx(ix - 1, iy, iz)],
            v0 < 0
          );
        }
      }
    }
  }

  // 3 Passes of Volume-Preserving Taubin Smoothing (silk-smooth organic flesh!)
  const vCount = positions.length / 3;
  const posArr = new Float32Array(positions);
  const adj: number[][] = Array.from({ length: vCount }, () => []);
  const addEdge = (u: number, v: number) => {
    if (!adj[u].includes(v)) adj[u].push(v);
    if (!adj[v].includes(u)) adj[v].push(u);
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i];
    const b = indices[i + 1];
    const c = indices[i + 2];
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  }
  const tmpArr = new Float32Array(posArr.length);
  const taubinStep = (factor: number) => {
    for (let i = 0; i < vCount; i++) {
      const nbrs = adj[i];
      if (!nbrs.length) {
        tmpArr[i * 3] = posArr[i * 3];
        tmpArr[i * 3 + 1] = posArr[i * 3 + 1];
        tmpArr[i * 3 + 2] = posArr[i * 3 + 2];
        continue;
      }
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (let j = 0; j < nbrs.length; j++) {
        const n = nbrs[j] * 3;
        ax += posArr[n];
        ay += posArr[n + 1];
        az += posArr[n + 2];
      }
      const inv = 1 / nbrs.length;
      const ox = posArr[i * 3];
      const oy = posArr[i * 3 + 1];
      const oz = posArr[i * 3 + 2];
      tmpArr[i * 3] = ox + (ax * inv - ox) * factor;
      tmpArr[i * 3 + 1] = oy + (ay * inv - oy) * factor;
      tmpArr[i * 3 + 2] = oz + (az * inv - oz) * factor;
    }
    posArr.set(tmpArr);
  };
  for (let p = 0; p < 4; p++) {
    taubinStep(0.5);
    taubinStep(-0.52);
  }

  // Analytical SDF normals, clean per-triangle Dorsal/Palmar UV split (ZERO stretched seam triangles!), Skin Weights & Ink!
  const rawNormArr = new Float32Array(vCount * 3);
  const rawSkinIdx = new Uint16Array(vCount * 4);
  const rawSkinWgt = new Float32Array(vCount * 4);
  const rawRx = new Float32Array(vCount);
  const rawRz = new Float32Array(vCount);
  const eps = 0.0014;
  const inkPad = 0.00078;

  for (let i = 0; i < vCount; i++) {
    const rx = posArr[i * 3];
    const ry = posArr[i * 3 + 1];
    const rz = posArr[i * 3 + 2];
    rawRx[i] = rx;
    rawRz[i] = rz;

    let gx = evalRightHandBindSdf(rx + eps, ry, rz) - evalRightHandBindSdf(rx - eps, ry, rz);
    const gy = evalRightHandBindSdf(rx, ry + eps, rz) - evalRightHandBindSdf(rx, ry - eps, rz);
    const gz = evalRightHandBindSdf(rx, ry, rz + eps) - evalRightHandBindSdf(rx, ry, rz - eps);
    const invLen = 1 / Math.max(1e-6, Math.hypot(gx, gy, gz));

    const { indices: sIdx, weights: sWgt } = computeRightHandSkinWeights(rx, ry, rz);
    rawSkinIdx[i * 4] = sIdx[0];
    rawSkinIdx[i * 4 + 1] = sIdx[1];
    rawSkinIdx[i * 4 + 2] = sIdx[2];
    rawSkinIdx[i * 4 + 3] = sIdx[3];
    rawSkinWgt[i * 4] = sWgt[0];
    rawSkinWgt[i * 4 + 1] = sWgt[1];
    rawSkinWgt[i * 4 + 2] = sWgt[2];
    rawSkinWgt[i * 4 + 3] = sWgt[3];

    if (mirrorX) {
      posArr[i * 3] = -rx;
      gx = -gx;
    }
    rawNormArr[i * 3] = gx * invLen;
    rawNormArr[i * 3 + 1] = gy * invLen;
    rawNormArr[i * 3 + 2] = gz * invLen;
  }

  // Align every triangle winding outward using analytical SDF normals
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i];
    const ib = indices[i + 1];
    const ic = indices[i + 2];
    const ax = posArr[ia * 3];
    const ay = posArr[ia * 3 + 1];
    const az = posArr[ia * 3 + 2];
    const ux = posArr[ib * 3] - ax;
    const uy = posArr[ib * 3 + 1] - ay;
    const uz = posArr[ib * 3 + 2] - az;
    const vx = posArr[ic * 3] - ax;
    const vy = posArr[ic * 3 + 1] - ay;
    const vz = posArr[ic * 3 + 2] - az;
    const fx = uy * vz - uz * vy;
    const fy = uz * vx - ux * vz;
    const fz = ux * vy - uy * vx;
    const nxSum = rawNormArr[ia * 3] + rawNormArr[ib * 3] + rawNormArr[ic * 3];
    const nySum = rawNormArr[ia * 3 + 1] + rawNormArr[ib * 3 + 1] + rawNormArr[ic * 3 + 1];
    const nzSum = rawNormArr[ia * 3 + 2] + rawNormArr[ib * 3 + 2] + rawNormArr[ic * 3 + 2];
    if (fx * nxSum + fy * nySum + fz * nzSum < 0) {
      indices[i + 1] = ic;
      indices[i + 2] = ib;
    }
  }

  // Duplicate ONLY equator-straddling vertices so every triangle stays 100% inside Dorsal OR Palmar UV half (ZERO seam streaks!)
  // PLUS bake analytical 3D SDF Ambient Occlusion into vertex colors so inter-finger valleys, palm hollow & thumb web pop crisply!
  const dorsalMap = new Int32Array(vCount).fill(-1);
  const palmarMap = new Int32Array(vCount).fill(-1);
  const outPos: number[] = [];
  const outInkPos: number[] = [];
  const outNorm: number[] = [];
  const outColor: number[] = [];
  const outUv: number[] = [];
  const outSkinIdx: number[] = [];
  const outSkinWgt: number[] = [];
  const outIndices: number[] = [];

  const emitVertex = (srcIdx: number, isPalmar: boolean): number => {
    const map = isPalmar ? palmarMap : dorsalMap;
    if (map[srcIdx] >= 0) return map[srcIdx];
    const newId = outPos.length / 3;
    map[srcIdx] = newId;
    const px = posArr[srcIdx * 3];
    const py = posArr[srcIdx * 3 + 1];
    const pz = posArr[srcIdx * 3 + 2];
    const nx = rawNormArr[srcIdx * 3];
    const ny = rawNormArr[srcIdx * 3 + 1];
    const nz = rawNormArr[srcIdx * 3 + 2];
    outPos.push(px, py, pz);
    outInkPos.push(px + nx * inkPad, py + ny * inkPad, pz + nz * inkPad);
    outNorm.push(nx, ny, nz);

    // 3-tap analytical SDF ambient occlusion in canonical right-hand space -> warm burnt-sienna crease darkening!
    const crx = rawRx[srcIdx];
    const crz = rawRz[srcIdx];
    const cnx = mirrorX ? -nx : nx;
    let occ = 0;
    const aoSteps = [0.005, 0.012, 0.022];
    for (let k = 0; k < 3; k++) {
      const st = aoSteps[k];
      const sd = evalRightHandBindSdf(crx + cnx * st, py + ny * st, crz + nz * st);
      occ += clamp01((st - sd) / st) * (0.45 - k * 0.1);
    }
    const ao = clamp01(1 - occ * 0.78);
    // Rich Spider-Verse warm burnt-sienna/rose crevice darkening (zero flat grey/beige marzipan!)
    outColor.push(0.58 + 0.42 * ao, 0.40 + 0.60 * ao, 0.34 + 0.66 * ao);

    const uLocal = clamp01((crx - X_MIN) / (X_MAX - X_MIN));
    const vLocal = 1 - clamp01((crz - Z_MIN) / (Z_MAX - Z_MIN));
    outUv.push(isPalmar ? 0.52 + uLocal * 0.46 : 0.02 + uLocal * 0.46, vLocal);
    outSkinIdx.push(
      rawSkinIdx[srcIdx * 4],
      rawSkinIdx[srcIdx * 4 + 1],
      rawSkinIdx[srcIdx * 4 + 2],
      rawSkinIdx[srcIdx * 4 + 3]
    );
    outSkinWgt.push(
      rawSkinWgt[srcIdx * 4],
      rawSkinWgt[srcIdx * 4 + 1],
      rawSkinWgt[srcIdx * 4 + 2],
      rawSkinWgt[srcIdx * 4 + 3]
    );
    return newId;
  };

  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i];
    const ib = indices[i + 1];
    const ic = indices[i + 2];
    const avgNy = (rawNormArr[ia * 3 + 1] + rawNormArr[ib * 3 + 1] + rawNormArr[ic * 3 + 1]) / 3;
    // Hide UV split cleanly on lower palmar curve (avgNy < -0.42) so radial/dorsal finger silhouettes stay 100% seamless!
    const isPalmar = avgNy < -0.42;
    outIndices.push(emitVertex(ia, isPalmar), emitVertex(ib, isPalmar), emitVertex(ic, isPalmar));
  }

  const skinIndexAttr = new THREE.Uint16BufferAttribute(new Uint16Array(outSkinIdx), 4);
  const skinWeightAttr = new THREE.Float32BufferAttribute(new Float32Array(outSkinWgt), 4);

  const handGeo = new THREE.BufferGeometry();
  handGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(outPos), 3));
  handGeo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(outNorm), 3));
  handGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(outColor), 3));
  handGeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(outUv), 2));
  handGeo.setAttribute('skinIndex', skinIndexAttr);
  handGeo.setAttribute('skinWeight', skinWeightAttr);
  handGeo.setIndex(outIndices);
  handGeo.computeBoundingBox();
  handGeo.computeBoundingSphere();

  const inkGeo = new THREE.BufferGeometry();
  inkGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(outInkPos), 3));
  inkGeo.setAttribute('skinIndex', skinIndexAttr);
  inkGeo.setAttribute('skinWeight', skinWeightAttr);
  inkGeo.setIndex(outIndices);
  inkGeo.computeBoundingSphere();

  return { handGeo, inkGeo };
}

/** Derives exact X-mirrored left-hand bundle from canonical right-hand bundle in <1ms (0 redundant SDF voxel work!) */
function mirrorSkinnedHandBundle(src: SkinnedHandGeoBundle): SkinnedHandGeoBundle {
  const mirrorXAttr = (attr: THREE.BufferAttribute): THREE.Float32BufferAttribute => {
    const arr = new Float32Array(attr.array as Float32Array);
    for (let i = 0; i < arr.length; i += 3) arr[i] = -arr[i];
    return new THREE.Float32BufferAttribute(arr, 3);
  };
  const srcIdx = src.handGeo.index!;
  const flipIdx = new Uint32Array(srcIdx.count);
  for (let i = 0; i < srcIdx.count; i += 3) {
    flipIdx[i] = srcIdx.getX(i);
    flipIdx[i + 1] = srcIdx.getX(i + 2);
    flipIdx[i + 2] = srcIdx.getX(i + 1);
  }
  const indexAttr = new THREE.BufferAttribute(flipIdx, 1);

  const handGeo = new THREE.BufferGeometry();
  handGeo.setAttribute('position', mirrorXAttr(src.handGeo.attributes.position as THREE.BufferAttribute));
  handGeo.setAttribute('normal', mirrorXAttr(src.handGeo.attributes.normal as THREE.BufferAttribute));
  handGeo.setAttribute('color', src.handGeo.attributes.color);
  handGeo.setAttribute('uv', src.handGeo.attributes.uv);
  handGeo.setAttribute('skinIndex', src.handGeo.attributes.skinIndex);
  handGeo.setAttribute('skinWeight', src.handGeo.attributes.skinWeight);
  handGeo.setIndex(indexAttr);
  handGeo.computeBoundingBox();
  handGeo.computeBoundingSphere();

  const inkGeo = new THREE.BufferGeometry();
  inkGeo.setAttribute('position', mirrorXAttr(src.inkGeo.attributes.position as THREE.BufferAttribute));
  inkGeo.setAttribute('skinIndex', src.inkGeo.attributes.skinIndex);
  inkGeo.setAttribute('skinWeight', src.inkGeo.attributes.skinWeight);
  inkGeo.setIndex(indexAttr);
  inkGeo.computeBoundingSphere();

  return { handGeo, inkGeo };
}

// ============================================================================
// 1024x1024 Comic-Realism Dorsal/Palmar Hand Texture + 512x512 Bump + Linen Sleeve
// ============================================================================

let cachedRightBundle: SkinnedHandGeoBundle | null = null;
let cachedLeftBundle: SkinnedHandGeoBundle | null = null;
let cachedSkinnedHandTex: THREE.CanvasTexture | null = null;
let cachedSkinnedHandBump: THREE.CanvasTexture | null = null;
let cachedFingernailTex: THREE.CanvasTexture | null = null;
let cachedDrapedSleeveTex: THREE.CanvasTexture | null = null;
let cachedDrapedCuffGeo: THREE.BufferGeometry | null = null;
let cachedDrapedSleeveGeo: THREE.BufferGeometry | null = null;
let cachedCuffInkGeo: THREE.BufferGeometry | null = null;
let cachedSleeveInkGeo: THREE.BufferGeometry | null = null;
let cachedNailGeo: THREE.BufferGeometry | null = null;
const createdHandSkeletons: THREE.Skeleton[] = [];

function mapAtlasXY(x: number, z: number, palmar: boolean, W: number, H: number): [number, number] {
  const uLocal = clamp01((x - X_MIN) / (X_MAX - X_MIN));
  const vLocal = clamp01((z - Z_MIN) / (Z_MAX - Z_MIN));
  const u = palmar ? 0.52 + uLocal * 0.46 : 0.02 + uLocal * 0.46;
  return [u * W, vLocal * H];
}

function getSkinnedHandTex(): THREE.CanvasTexture {
  if (cachedSkinnedHandTex) return cachedSkinnedHandTex;
  const W = 1024;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // --- LEFT HALF (DORSAL BACK OF HAND): Vibrant Spider-Verse / Overwatch Tonal Skin Modeling ---
  const dGrad = ctx.createLinearGradient(0, 0, 0, H);
  dGrad.addColorStop(0.0, '#f2bfa0');
  dGrad.addColorStop(0.42, '#eaac8a');
  dGrad.addColorStop(0.78, '#da9272');
  dGrad.addColorStop(1.0, '#c2795c');
  ctx.fillStyle = dGrad;
  ctx.fillRect(0, 0, W * 0.5, H);

  // Warm coral-rose subsurface flush across MCP knuckle bridge & lateral outer blade of hand
  const [kx, ky] = mapAtlasXY(-0.004, -0.075, false, W, H);
  const rosy = ctx.createRadialGradient(kx, ky, 14, kx, ky, 195);
  rosy.addColorStop(0, 'rgba(222, 82, 62, 0.38)');
  rosy.addColorStop(0.55, 'rgba(216, 94, 72, 0.16)');
  rosy.addColorStop(1, 'rgba(216, 94, 72, 0)');
  ctx.fillStyle = rosy;
  ctx.fillRect(0, 0, W * 0.5, H);

  // Sculpted dorsal extensor tendon ridges + warm peachy-rose knuckle & fingertip tonal zoning!
  for (let fi = 0; fi < RIGHT_FINGER_SPECS.length; fi++) {
    const sp = RIGHT_FINGER_SPECS[fi];
    const [t0x, t0y] = mapAtlasXY(sp.mcp[0] * 0.36, -0.006, false, W, H);
    const [t1x, t1y] = mapAtlasXY(sp.mcp[0], sp.mcp[2] + 0.004, false, W, H);
    // Subtle dark shadow flank beside each extensor tendon for crisp 3D comic pop
    ctx.strokeStyle = 'rgba(122, 48, 30, 0.24)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(t0x + 4, t0y);
    ctx.lineTo(t1x + 4, t1y);
    ctx.stroke();

    const tGrad = ctx.createLinearGradient(t0x, t0y, t1x, t1y);
    tGrad.addColorStop(0, 'rgba(255, 240, 224, 0.08)');
    tGrad.addColorStop(0.65, 'rgba(255, 240, 224, 0.36)');
    tGrad.addColorStop(1, 'rgba(255, 240, 224, 0.12)');
    ctx.strokeStyle = tGrad;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(t0x, t0y);
    ctx.lineTo(t1x, t1y);
    ctx.stroke();

    const [mkx, mky] = mapAtlasXY(sp.mcp[0], sp.mcp[2] + 0.004, false, W, H);
    const kh = ctx.createRadialGradient(mkx - 2, mky - 2, 2, mkx, mky, 20);
    kh.addColorStop(0, 'rgba(255, 242, 226, 0.38)');
    kh.addColorStop(0.48, 'rgba(222, 86, 66, 0.34)');
    kh.addColorStop(1, 'rgba(222, 86, 66, 0)');
    ctx.fillStyle = kh;
    ctx.beginPath();
    ctx.arc(mkx, mky, 20, 0, Math.PI * 2);
    ctx.fill();

    // Vibrant rosy-coral fingertip & distal nail-bed flush (breaks flat beige tips!)
    const zTip = sp.mcp[2] - (sp.proxLen + sp.midLen + sp.distLen * 0.52);
    const [fx, fy] = mapAtlasXY(sp.mcp[0], zTip, false, W, H);
    const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, 26);
    fg.addColorStop(0, 'rgba(222, 80, 62, 0.42)');
    fg.addColorStop(0.6, 'rgba(218, 92, 74, 0.18)');
    fg.addColorStop(1, 'rgba(218, 92, 74, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx - 28, fy - 28, 56, 56);
  }
  // Rosy thumb distal pad flush
  const [tfx, tfy] = mapAtlasXY(RIGHT_THUMB_PTS[3][0], RIGHT_THUMB_PTS[3][2] + 0.006, false, W, H);
  const tfg = ctx.createRadialGradient(tfx, tfy, 4, tfx, tfy, 28);
  tfg.addColorStop(0, 'rgba(222, 82, 64, 0.40)');
  tfg.addColorStop(1, 'rgba(222, 82, 64, 0)');
  ctx.fillStyle = tfg;
  ctx.fillRect(tfx - 30, tfy - 30, 60, 60);

  // Rich burnt-sienna AO valleys between metacarpals & inter-finger crevices
  for (let i = 0; i < 3; i++) {
    const midX = (RIGHT_FINGER_SPECS[i].mcp[0] + RIGHT_FINGER_SPECS[i + 1].mcp[0]) * 0.5;
    const zBase = (RIGHT_FINGER_SPECS[i].mcp[2] + RIGHT_FINGER_SPECS[i + 1].mcp[2]) * 0.5;
    const [mv0x, mv0y] = mapAtlasXY(midX * 0.42, -0.014, false, W, H);
    const [mv1x, mv1y] = mapAtlasXY(midX, zBase + 0.006, false, W, H);
    ctx.strokeStyle = 'rgba(120, 48, 30, 0.24)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mv0x, mv0y);
    ctx.lineTo(mv1x, mv1y);
    ctx.stroke();

    const startOffset = i === 2 ? 0.016 : 0.010;
    const [wx, wy] = mapAtlasXY(midX, zBase - startOffset, false, W, H);
    const [ex, ey] = mapAtlasXY(midX, zBase - 0.092, false, W, H);
    const gutter = ctx.createLinearGradient(wx, wy, ex, ey);
    gutter.addColorStop(0, 'rgba(62, 18, 10, 0.62)');
    gutter.addColorStop(0.5, 'rgba(78, 26, 14, 0.44)');
    gutter.addColorStop(1, 'rgba(88, 32, 18, 0.24)');
    ctx.strokeStyle = gutter;
    ctx.lineWidth = 9.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    // Crisp dark Spider-Verse inter-finger comic separation ink hairline (eliminates mitten fusion!)
    ctx.strokeStyle = 'rgba(42, 12, 8, 0.56)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(wx, wy - 2);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }

  // Warm ulnar edge & deep cuff-entry wrist ambient occlusion shadow
  const [ux, uy] = mapAtlasXY(0.03, -0.032, false, W, H);
  const ulnar = ctx.createRadialGradient(ux, uy, 12, ux, uy, 138);
  ulnar.addColorStop(0, 'rgba(136, 48, 34, 0.34)');
  ulnar.addColorStop(1, 'rgba(136, 48, 34, 0)');
  ctx.fillStyle = ulnar;
  ctx.fillRect(0, 0, W * 0.5, H);

  const [, cuffY] = mapAtlasXY(0, 0.036, false, W, H);
  const cuffAo = ctx.createLinearGradient(0, cuffY - 62, 0, cuffY + 22);
  cuffAo.addColorStop(0, 'rgba(64, 24, 14, 0)');
  cuffAo.addColorStop(1, 'rgba(54, 18, 12, 0.56)');
  ctx.fillStyle = cuffAo;
  ctx.fillRect(0, cuffY - 62, W * 0.5, 92);

  // Crisp Spider-Verse Comic Pen-Ink Skin-Fold Creases over PIP/DIP/MCP & thumb joints (with subtle light highlight ridge!)
  const drawDorsalCrease = (x: number, z: number, widthPx: number, angle = 0, alpha = 0.62) => {
    const [px, py] = mapAtlasXY(x, z, false, W, H);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    // Warm subcutaneous knuckle blush
    const kb = ctx.createRadialGradient(0, 0, 1, 0, 0, widthPx * 0.72);
    kb.addColorStop(0, `rgba(202, 74, 54, ${alpha * 0.48})`);
    kb.addColorStop(1, 'rgba(202, 74, 54, 0)');
    ctx.fillStyle = kb;
    ctx.beginPath();
    ctx.ellipse(0, 0, widthPx * 0.72, widthPx * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle warm specular ridge catching top light right above the knuckle fold
    ctx.strokeStyle = `rgba(255, 240, 224, ${alpha * 0.42})`;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-widthPx * 0.42, -5.0);
    ctx.quadraticCurveTo(0, -6.6, widthPx * 0.42, -5.0);
    ctx.stroke();

    // Crisp Spider-Verse fine ink knuckle crease arcs (bold comic readability matching Bible fp_arms_rig_sheet!)
    ctx.strokeStyle = `rgba(54, 18, 10, ${Math.min(0.95, alpha * 1.25)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-widthPx * 0.50, -2.5);
    ctx.quadraticCurveTo(0, -4.8, widthPx * 0.50, -2.5);
    ctx.stroke();

    ctx.strokeStyle = `rgba(72, 26, 14, ${Math.min(0.88, alpha * 1.05)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-widthPx * 0.52, 1.4);
    ctx.quadraticCurveTo(0, 0.2, widthPx * 0.52, 1.4);
    ctx.stroke();

    ctx.strokeStyle = `rgba(98, 42, 26, ${alpha * 0.58})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-widthPx * 0.36, 4.8);
    ctx.quadraticCurveTo(0, 6.0, widthPx * 0.36, 4.8);
    ctx.stroke();
    ctx.restore();
  };

  for (const sp of RIGHT_FINGER_SPECS) {
    const zPip = sp.mcp[2] - sp.proxLen;
    const zDip = zPip - sp.midLen;
    drawDorsalCrease(sp.mcp[0], sp.mcp[2] + 0.002, 20, 0, 0.42);
    drawDorsalCrease(sp.mcp[0], zPip, 20, 0, 0.72);
    drawDorsalCrease(sp.mcp[0], zDip, 16, 0, 0.62);
  }
  drawDorsalCrease(RIGHT_THUMB_PTS[1][0], RIGHT_THUMB_PTS[1][2], 20, -0.52, 0.56);
  drawDorsalCrease(RIGHT_THUMB_PTS[2][0], RIGHT_THUMB_PTS[2][2], 18, -0.52, 0.70);

  // Crisp dorsal thumb-web C-fold comic ink crease
  const [tw0x, tw0y] = mapAtlasXY(-0.032, -0.052, false, W, H);
  const [tw1x, tw1y] = mapAtlasXY(RIGHT_THUMB_PTS[1][0] + 0.006, RIGHT_THUMB_PTS[1][2] + 0.008, false, W, H);
  ctx.strokeStyle = 'rgba(84, 32, 18, 0.52)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tw0x, tw0y);
  ctx.quadraticCurveTo((tw0x + tw1x) * 0.5 - 5, (tw0y + tw1y) * 0.5 + 3, tw1x, tw1y);
  ctx.stroke();

  // Authentic Painterly Chalk-Cloud Baker's Flour Dusting rubbed boldly & symmetrically across knuckles, metacarpals & radial thumb web (exact Bible rig sheet!)
  const flourClouds: [number, number, number, number, number, number][] = [
    [-0.018, -0.064, 86, 56, -0.28, 0.72],
    [0.012, -0.068, 76, 50, 0.22, 0.66],
    [-0.040, -0.042, 68, 42, -0.48, 0.62],
    [-0.008, -0.098, 64, 38, -0.14, 0.58],
    [0.004, -0.036, 78, 48, 0.10, 0.52],
    [-0.028, -0.118, 48, 32, -0.18, 0.48],
    [0.018, -0.108, 46, 30, 0.16, 0.46],
    [0.024, -0.052, 56, 36, 0.30, 0.54],
  ];
  for (const [fx, fz, rx, ry, rot, fa] of flourClouds) {
    const [cx, cy] = mapAtlasXY(fx, fz, false, W, H);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const fg = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
    fg.addColorStop(0.0, `rgba(255, 253, 248, ${fa})`);
    fg.addColorStop(0.45, `rgba(253, 248, 240, ${fa * 0.62})`);
    fg.addColorStop(0.78, `rgba(250, 244, 234, ${fa * 0.22})`);
    fg.addColorStop(1.0, 'rgba(250, 244, 234, 0)');
    ctx.fillStyle = fg;
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Subtle micro-mist chalk dust haze (ultra-fine blurred powder wash, NEVER circular white dots!)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 65; i++) {
    const [cx, cy] = mapAtlasXY(-0.010 + (rand() - 0.5) * 0.072, -0.068 + (rand() - 0.5) * 0.088, false, W, H);
    const rad = 6 + rand() * 14;
    const mg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    mg.addColorStop(0, `rgba(255, 253, 248, ${0.10 + rand() * 0.10})`);
    mg.addColorStop(1, 'rgba(255, 252, 246, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- RIGHT HALF (PALMAR INSIDE OF HAND): Warm Rosy Heel/Pads + Crisp Comic Palm Creases ---
  const pGrad = ctx.createLinearGradient(0, 0, 0, H);
  pGrad.addColorStop(0.0, '#f2bfa0');
  pGrad.addColorStop(0.42, '#eaac8a');
  pGrad.addColorStop(0.78, '#da9272');
  pGrad.addColorStop(1.0, '#c2795c');
  ctx.fillStyle = pGrad;
  ctx.fillRect(W * 0.5, 0, W * 0.5, H);

  // Warm rosy subsurface flush on Thenar & Hypothenar pads + fingertip pads!
  const [thx, thy] = mapAtlasXY(-0.024, -0.028, true, W, H);
  const thenarGlow = ctx.createRadialGradient(thx, thy, 8, thx, thy, 78);
  thenarGlow.addColorStop(0, 'rgba(226, 98, 82, 0.32)');
  thenarGlow.addColorStop(1, 'rgba(226, 98, 82, 0)');
  ctx.fillStyle = thenarGlow;
  ctx.fillRect(W * 0.5, 0, W * 0.5, H);

  const [hyx, hyy] = mapAtlasXY(0.024, -0.036, true, W, H);
  const hypoGlow = ctx.createRadialGradient(hyx, hyy, 8, hyx, hyy, 68);
  hypoGlow.addColorStop(0, 'rgba(220, 92, 76, 0.28)');
  hypoGlow.addColorStop(1, 'rgba(220, 92, 76, 0)');
  ctx.fillStyle = hypoGlow;
  ctx.fillRect(W * 0.5, 0, W * 0.5, H);

  const [phx, phy] = mapAtlasXY(0.002, -0.042, true, W, H);
  const hollow = ctx.createRadialGradient(phx, phy, 12, phx, phy, 115);
  hollow.addColorStop(0, 'rgba(128, 54, 34, 0.18)');
  hollow.addColorStop(1, 'rgba(128, 54, 34, 0)');
  ctx.fillStyle = hollow;
  ctx.fillRect(W * 0.5, 0, W * 0.5, H);

  // Inter-finger AO gutters on palmar side
  for (let i = 0; i < 3; i++) {
    const midX = (RIGHT_FINGER_SPECS[i].mcp[0] + RIGHT_FINGER_SPECS[i + 1].mcp[0]) * 0.5;
    const zBase = (RIGHT_FINGER_SPECS[i].mcp[2] + RIGHT_FINGER_SPECS[i + 1].mcp[2]) * 0.5;
    const [wx, wy] = mapAtlasXY(midX, zBase - 0.004, true, W, H);
    const [ex, ey] = mapAtlasXY(midX, zBase - 0.086, true, W, H);
    ctx.strokeStyle = 'rgba(98, 38, 22, 0.28)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wx, wy + 4);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }

  // Crisp, expressive comic-ink palmar flexion creases (Life, Head, Heart + finger pad folds)
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(78, 30, 18, 0.58)';
  ctx.lineWidth = 2.2;
  const [l0x, l0y] = mapAtlasXY(-0.028, -0.054, true, W, H);
  const [l1x, l1y] = mapAtlasXY(-0.008, -0.036, true, W, H);
  const [l2x, l2y] = mapAtlasXY(-0.010, -0.008, true, W, H);
  ctx.beginPath();
  ctx.moveTo(l0x, l0y);
  ctx.quadraticCurveTo(l1x, l1y, l2x, l2y);
  ctx.stroke();

  const [hd0x, hd0y] = mapAtlasXY(-0.025, -0.054, true, W, H);
  const [hd1x, hd1y] = mapAtlasXY(0.020, -0.044, true, W, H);
  ctx.strokeStyle = 'rgba(82, 32, 20, 0.54)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(hd0x, hd0y);
  ctx.quadraticCurveTo((hd0x + hd1x) * 0.5, hd0y + 9, hd1x, hd1y);
  ctx.stroke();

  const [h0x, h0y] = mapAtlasXY(0.028, -0.058, true, W, H);
  const [h1x, h1y] = mapAtlasXY(-0.014, -0.065, true, W, H);
  ctx.strokeStyle = 'rgba(82, 32, 20, 0.50)';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(h0x, h0y);
  ctx.quadraticCurveTo((h0x + h1x) * 0.5, h0y + 11, h1x, h1y);
  ctx.stroke();

  for (const sp of RIGHT_FINGER_SPECS) {
    for (const zc of [sp.mcp[2] - 0.006, sp.mcp[2] - sp.proxLen, sp.mcp[2] - sp.proxLen - sp.midLen]) {
      const [px, py] = mapAtlasXY(sp.mcp[0], zc, true, W, H);
      ctx.strokeStyle = 'rgba(78, 30, 18, 0.62)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(px - 11, py);
      ctx.quadraticCurveTo(px, py + 2.4, px + 11, py);
      ctx.stroke();
    }
  }
  const [tipx, tipy] = mapAtlasXY(RIGHT_THUMB_PTS[2][0], RIGHT_THUMB_PTS[2][2], true, W, H);
  ctx.strokeStyle = 'rgba(78, 30, 18, 0.58)';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(tipx - 9, tipy - 4);
  ctx.quadraticCurveTo(tipx, tipy, tipx + 9, tipy + 4);
  ctx.stroke();

  // Clean curved wrist flexion creases & soft powdery flour heel
  const [wx, wy] = mapAtlasXY(0.0, 0.006, true, W, H);
  ctx.strokeStyle = 'rgba(74, 28, 16, 0.56)';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(wx - 26, wy);
  ctx.quadraticCurveTo(wx, wy + 6, wx + 26, wy);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(74, 28, 16, 0.38)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(wx - 22, wy + 8);
  ctx.quadraticCurveTo(wx, wy + 13, wx + 22, wy + 8);
  ctx.stroke();

  // Powdery baker's flour trace on palm heel & thenar pad
  const [pflx, pfly] = mapAtlasXY(-0.018, -0.022, true, W, H);
  const pfg = ctx.createRadialGradient(pflx, pfly, 4, pflx, pfly, 52);
  pfg.addColorStop(0, 'rgba(255, 250, 242, 0.28)');
  pfg.addColorStop(1, 'rgba(252, 246, 236, 0)');
  ctx.fillStyle = pfg;
  ctx.beginPath();
  ctx.arc(pflx, pfly, 52, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedSkinnedHandTex = tex;
  return tex;
}

function getSkinnedHandBumpTex(): THREE.CanvasTexture {
  if (cachedSkinnedHandBump) return cachedSkinnedHandBump;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, W, H);

  // Raised dorsal tendons & knuckles
  for (const sp of RIGHT_FINGER_SPECS) {
    const [x0, y0] = mapAtlasXY(sp.mcp[0] * 0.38, -0.008, false, W, H);
    const [x1, y1] = mapAtlasXY(sp.mcp[0], sp.mcp[2] + 0.004, false, W, H);
    ctx.strokeStyle = '#a8a8a8';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Recessed PIP & DIP crease lines
    for (const zc of [sp.mcp[2] - sp.proxLen, sp.mcp[2] - sp.proxLen - sp.midLen]) {
      const [cx, cy] = mapAtlasXY(sp.mcp[0], zc, false, W, H);
      ctx.strokeStyle = '#484848';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy);
      ctx.lineTo(cx + 7, cy);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  cachedSkinnedHandBump = tex;
  return tex;
}

function getDrapedSleeveTex(): THREE.CanvasTexture {
  if (cachedDrapedSleeveTex) return cachedDrapedSleeveTex;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  // Tailored French chef-coat cotton linen (soft warm cream -> cool slate-taupe shadow folds, NEVER chalk-white glowing!)
  const g = ctx.createLinearGradient(0, 0, S, 0);
  g.addColorStop(0.0, '#ddd6ca');
  g.addColorStop(0.28, '#ebe5da');
  g.addColorStop(0.55, '#d2cbc1');
  g.addColorStop(0.82, '#b4b8c2');
  g.addColorStop(1.0, '#ddd6ca');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Subtle vertical cotton-twill weave grain + delicate lived-in warm bakery shading
  ctx.strokeStyle = 'rgba(116, 110, 102, 0.07)';
  ctx.lineWidth = 1;
  for (let x = 0; x < S; x += 5) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, S);
    ctx.stroke();
  }

  // Hand-inked Spider-Verse cotton linen sleeve folds & tailored wrinkle creases (eliminates smooth PVC-pipe sleeve look!)
  const folds: [number, number, number, number, number, number][] = [
    [22, 18, 152, 204, 72, 326],
    [186, 12, 304, 188, 226, 302],
    [292, 46, 412, 232, 332, 360],
    [92, 212, 228, 392, 144, 496],
    [336, 254, 458, 422, 378, 508],
    [18, 340, 122, 462, 54, 510],
  ];
  for (const [x0, y0, x1, y1, x2, y2] of folds) {
    const fg = ctx.createLinearGradient(x0, y0, x1, y1);
    fg.addColorStop(0.0, 'rgba(92, 98, 118, 0.0)');
    fg.addColorStop(0.45, 'rgba(84, 92, 112, 0.24)');
    fg.addColorStop(0.75, 'rgba(255, 252, 245, 0.16)');
    fg.addColorStop(1.0, 'rgba(92, 98, 118, 0.0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + 14, (y0 + y1) * 0.5 - 8, x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5 - 10, (y1 + y2) * 0.5 + 8, x2, y2);
    ctx.closePath();
    ctx.fill();

    // Crisp dark comic pen-ink cloth fold crease line (matches chef_protagonist_fp_arms_rig_sheet.png!)
    ctx.strokeStyle = 'rgba(42, 36, 42, 0.42)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 + 8, y0 + 6);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + 5, (y0 + y1) * 0.5 - 4, x1 - 6, y1 - 5);
    ctx.stroke();

    // Companion secondary fine cross-hatch wrinkle stroke
    ctx.strokeStyle = 'rgba(54, 48, 56, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0 + 22, y0 + 20);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + 12, (y0 + y1) * 0.5 + 6, x2 + 6, y2 - 14);
    ctx.stroke();
  }

  // Subtle tailored French chef coat cuff topstitching (soft contrast so no harsh dashed bands on extended sleeves)
  ctx.save();
  ctx.strokeStyle = 'rgba(84, 70, 62, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([6, 6]);
  for (const sy of [28, 480]) {
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(512, sy);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedDrapedSleeveTex = tex;
  return tex;
}

function makeNormalOffsetGeo(src: THREE.BufferGeometry, pad: number): THREE.BufferGeometry {
  const pos = src.attributes.position as THREE.BufferAttribute;
  const norm = src.attributes.normal as THREE.BufferAttribute;
  const outPos = new Float32Array(pos.array.length);
  for (let i = 0; i < pos.count; i++) {
    outPos[i * 3] = pos.getX(i) + norm.getX(i) * pad;
    outPos[i * 3 + 1] = pos.getY(i) + norm.getY(i) * pad;
    outPos[i * 3 + 2] = pos.getZ(i) + norm.getZ(i) * pad;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  if (src.index) g.setIndex(src.index);
  return g;
}

function ensureDrapedSleeveGeometries(): void {
  if (cachedDrapedCuffGeo && cachedDrapedSleeveGeo && cachedCuffInkGeo && cachedSleeveInkGeo) return;

  // 1. Tailored Turn-Back French Chef Cuff hugging wrist snugly (36 smooth radial segments, zero faceting!)
  const cuffPts = [
    new THREE.Vector2(0.0308, 0.0),
    new THREE.Vector2(0.0352, 0.005),
    new THREE.Vector2(0.0368, 0.022),
    new THREE.Vector2(0.0366, 0.056),
    new THREE.Vector2(0.0356, 0.068),
  ];
  const cuffGeo = new THREE.LatheGeometry(cuffPts, 36);
  const cp = cuffGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const vx = cp.getX(i);
    const vy = cp.getY(i);
    const vz = cp.getZ(i);
    const th = Math.atan2(vz, vx);
    const subtle = 1 + Math.sin(th * 3 + vy * 16) * 0.026 + Math.cos(th * 2 - 0.5) * 0.018;
    cp.setX(i, vx * subtle * 1.12);
    cp.setZ(i, vz * subtle * 0.86);
  }
  cuffGeo.computeVertexNormals();
  cachedDrapedCuffGeo = cuffGeo;
  cachedCuffInkGeo = makeNormalOffsetGeo(cuffGeo, 0.00088);

  // 2. Silk-Smooth 44x28 Muscular Draped Linen Forearm Sleeve flush-matched to cuff (ZERO faceting or diamond banding!)
  const sleevePts: THREE.Vector2[] = [];
  const segs = 28;
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    const y = t * 0.36;
    const baseR = 0.0356 + t * 0.024 + Math.sin(t * Math.PI * 3.0) * 0.0020 * (1 - t * 0.5);
    sleevePts.push(new THREE.Vector2(baseR, y));
  }
  sleevePts.push(new THREE.Vector2(0.001, 0.37));

  const sleeveGeo = new THREE.LatheGeometry(sleevePts, 44);
  const sp = sleeveGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const vx = sp.getX(i);
    const vy = sp.getY(i);
    const vz = sp.getZ(i);
    const th = Math.atan2(vz, vx);
    const blendStart = Math.min(1, vy / 0.055);
    // Tailored 3D gathered cotton linen sleeve folds bunching organically near the French cuff (eliminates smooth PVC-pipe sleeve!)
    const cuffGather = Math.exp(-Math.pow((vy - 0.058) / 0.062, 2)) * (Math.sin(vy * 82) * 0.048 + Math.cos(th * 4 + vy * 18) * 0.032);
    const elbowSoft = Math.sin(vy * 36) * 0.018 * blendStart;
    const drape = 1 + blendStart * Math.cos(th * 2) * 0.016 + cuffGather + elbowSoft;
    sp.setX(i, vx * drape * 1.12);
    sp.setZ(i, vz * drape * 0.86);
  }
  sleeveGeo.computeVertexNormals();
  cachedDrapedSleeveGeo = sleeveGeo;
  cachedSleeveInkGeo = makeNormalOffsetGeo(sleeveGeo, 0.00088);

  // 3. Realistic 3D Curved Anatomical Fingernail Plate with UV coordinates (NO harsh dark sticker outline!)
  const buildCurvedNailGeo = (): THREE.BufferGeometry => {
    const segU = 10;
    const segV = 8;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = cuticle base (+Z), 1 = free tip (-Z)
      const zNorm = 0.5 - v; // +0.5 -> -0.5
      // Authentic almond-oval fingernail silhouette: rounded cuticle base, clean parallel sides, smooth curved free edge
      const baseRound = Math.pow(Math.sin(Math.min(1, v / 0.25) * Math.PI * 0.5), 0.55);
      const tipRound = Math.pow(Math.sin(Math.min(1, (1 - v) / 0.22) * Math.PI * 0.5), 0.55);
      const widthEnv = v < 0.25 ? baseRound : v > 0.78 ? tipRound : 1.0;
      const halfW = 0.5 * (0.28 + 0.72 * widthEnv);
      for (let iu = 0; iu <= segU; iu++) {
        const uFrac = iu / segU;
        const u = uFrac * 2 - 1; // -1..+1
        const x = u * halfW;
        // True cylindrical wrap hugging the finger top (sides curve smoothly down into nail folds!)
        const y = 0.14 * (1 - u * u * 1.15) - 0.045 * (zNorm * zNorm * 4);
        const z = zNorm;
        pos.push(x, y, z);
        uv.push(uFrac, 1 - v);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  cachedNailGeo = buildCurvedNailGeo();
}

/** Realistic 128x128 procedural fingernail texture: soft rosy-peach bed, subtle lunula crescent & thin pale free edge */
function getFingernailTex(): THREE.CanvasTexture {
  if (cachedFingernailTex) return cachedFingernailTex;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  // Warm translucent rose-peach nail bed with crisp recessed cuticle rim, creamy lunula & glossy highlight!
  const grad = ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0.0, '#fff7ef'); // clean crisp ivory free edge tip (v=1 -> y=0)
  grad.addColorStop(0.18, '#f6d8c8');
  grad.addColorStop(0.55, '#e29884'); // warm rosy nail plate
  grad.addColorStop(0.80, '#f4d8c8'); // creamy lunula zone
  grad.addColorStop(0.92, '#8e422e'); // crisp recessed cuticle shadow groove
  grad.addColorStop(1.0, '#6e2e1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Clear pale half-moon lunula near cuticle base
  const lunula = ctx.createRadialGradient(S * 0.5, S * 0.90, 4, S * 0.5, S * 0.90, S * 0.36);
  lunula.addColorStop(0, 'rgba(255, 248, 240, 0.84)');
  lunula.addColorStop(0.65, 'rgba(255, 240, 230, 0.36)');
  lunula.addColorStop(1, 'rgba(255, 240, 230, 0)');
  ctx.fillStyle = lunula;
  ctx.fillRect(0, 0, S, S);

  // Lateral nail-fold recess shading + sharp glossy specular highlight streak!
  const sideShadow = ctx.createLinearGradient(0, 0, S, 0);
  sideShadow.addColorStop(0.0, 'rgba(84, 32, 18, 0.72)');
  sideShadow.addColorStop(0.16, 'rgba(84, 32, 18, 0.0)');
  sideShadow.addColorStop(0.36, 'rgba(255, 255, 255, 0.44)');
  sideShadow.addColorStop(0.46, 'rgba(255, 255, 255, 0.14)');
  sideShadow.addColorStop(0.84, 'rgba(84, 32, 18, 0.0)');
  sideShadow.addColorStop(1.0, 'rgba(84, 32, 18, 0.72)');
  ctx.fillStyle = sideShadow;
  ctx.fillRect(0, 0, S, S);

  // Subtle dark comic cuticle outline arc at base so nails read unmistakably at FPS scale
  ctx.strokeStyle = 'rgba(72, 26, 14, 0.68)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(8, S - 6);
  ctx.quadraticCurveTo(S * 0.5, S - 22, S - 8, S - 6);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFingernailTex = tex;
  return tex;
}

/**
 * Pre-warms cached hand, sleeve, and SkinnedMesh skeleton bone textures on the GPU
 * so zero runtime frame hitch or lazy boneTexture allocation occurs on weapon/wing switch.
 */
export function prewarmSkinnedChefHandTextures(renderer: THREE.WebGLRenderer): void {
  renderer.initTexture(getSkinnedHandTex());
  renderer.initTexture(getSkinnedHandBumpTex());
  renderer.initTexture(getFingernailTex());
  renderer.initTexture(getDrapedSleeveTex());
  for (const skel of createdHandSkeletons) {
    if (!skel.boneTexture) {
      skel.computeBoneTexture();
    }
    skel.update();
    if (skel.boneTexture) {
      renderer.initTexture(skel.boneTexture);
    }
  }
}

/**
 * Builds ONE complete AAA Skinned Single-Piece Anatomical Chef Hand + Tailored Red-Piped Chef Cuff & Draped Sleeve.
 * Drop-in replacement for `createArticulatedChefHand()` — 100% compatible with `ChefHandRig` & `applyHandPose()`.
 */
export function createSkinnedChefHand(side: 'left' | 'right'): ChefHandRig {
  const s = side === 'right' ? 1 : -1;
  const isLeft = side === 'left';

  if (!cachedRightBundle) cachedRightBundle = buildSkinnedHandGeometry(false);
  if (!cachedLeftBundle) cachedLeftBundle = mirrorSkinnedHandBundle(cachedRightBundle);
  ensureDrapedSleeveGeometries();

  const bundle = isLeft ? cachedLeftBundle : cachedRightBundle;

  // Living Spider-Verse illustrated skin shader with baked 3D SDF vertex AO + warm coral SSS wrap + crisp bump relief
  const skinMat = createStylizedMaterial({
    color: 0xffffff,
    map: getSkinnedHandTex(),
    bumpMap: getSkinnedHandBumpTex(),
    bumpScale: 0.017,
    roughness: 0.74,
    metalness: 0.0,
    rimColor: 0xffe2c4,
    rimStrength: 0.2,
    halftoneStrength: 0.22,
    sssColor: 0xdc5840,
    sssStrength: 0.22,
  });
  skinMat.vertexColors = true;
  skinMat.envMapIntensity = 0.08;

  const inkMat = new THREE.MeshBasicMaterial({
    color: 0x1a0e0a,
    side: THREE.BackSide,
  });

  const jacketMat = createStylizedMaterial({
    color: 0xf4efe6,
    map: getDrapedSleeveTex(),
    roughness: 0.88,
    metalness: 0.0,
    rimColor: 0xe6dfd4,
    rimStrength: 0.06,
    halftoneStrength: 0.16,
  });
  jacketMat.envMapIntensity = 0.08;

  const cuffTrimMat = createStylizedMaterial({
    color: 0xbe242c,
    roughness: 0.68,
    metalness: 0.0,
    rimColor: 0xe68888,
    rimStrength: 0.08,
    halftoneStrength: 0.1,
  });
  cuffTrimMat.envMapIntensity = 0.1;

  const buttonMat = createStylizedMaterial({
    color: 0xdde3eb,
    roughness: 0.24,
    metalness: 0.38,
    rimColor: 0xffffff,
    rimStrength: 0.2,
    halftoneStrength: 0.05,
  });
  buttonMat.envMapIntensity = 0.32;

  // Glossy translucent peach-rose fingernail material with crisp cuticle, lunula & distinct specular sheen!
  const nailMat = createStylizedMaterial({
    color: 0xffffff,
    map: getFingernailTex(),
    roughness: 0.22,
    metalness: 0.04,
    rimColor: 0xfff8f2,
    rimStrength: 0.28,
    halftoneStrength: 0.02,
    sssColor: 0xe06c56,
    sssStrength: 0.14,
  });
  nailMat.envMapIntensity = 0.34;

  const root = new THREE.Group();

  // --- 17-Bone Skeleton in Exact Identity Bind Pose ---
  // Bone 0: forearmBone (drives exposed lower wrist + holds the tailored chef coat cuff/sleeve!)
  const forearmBone = new THREE.Bone();
  forearmBone.position.set(0, 0, 0);
  root.add(forearmBone);

  // Wrist pivot -> Bone 1: palmBone (bending wristPivot smoothly bends the continuous wrist skin!)
  const wristPivot = new THREE.Group();
  root.add(wristPivot);

  const palmBone = new THREE.Bone();
  palmBone.position.set(0, 0, 0);
  wristPivot.add(palmBone);

  const bones: THREE.Bone[] = [forearmBone, palmBone];

  // Bones 2..13: 4 Articulated Fingers (children of palmBone)
  const fingersList: FingerRig[] = [];
  for (let f = 0; f < 4; f++) {
    const sp = RIGHT_FINGER_SPECS[f];
    const mcp = new THREE.Bone();
    mcp.position.set(s * sp.mcp[0], sp.mcp[1], sp.mcp[2]);
    palmBone.add(mcp);

    const pip = new THREE.Bone();
    pip.position.set(0, 0, -sp.proxLen);
    mcp.add(pip);

    const dip = new THREE.Bone();
    dip.position.set(0, 0, -sp.midLen);
    pip.add(dip);

    // Real 3D curved anatomical fingernail plate seated cleanly proud of Taubin-smoothed finger surface!
    const nailMidR = 0.48 * (sp.radii[2] + sp.radii[3]);
    const nailSurfY = nailMidR / 1.07;
    const nailGroup = new THREE.Group();
    nailGroup.position.set(0, nailSurfY + 0.00065, -sp.distLen * 0.56);
    nailGroup.rotation.x = 0.06;
    const widthMult = f === 3 ? 1.28 : 1.46;
    nailGroup.scale.set(sp.radii[3] * widthMult, sp.radii[3] * 0.46, sp.distLen * 0.64);
    const nailPlate = new THREE.Mesh(cachedNailGeo!, nailMat);
    nailPlate.userData.skipNormalOutline = true;
    nailGroup.add(nailPlate);
    dip.add(nailGroup);

    bones.push(mcp, pip, dip);
    fingersList.push({ mcp, pip, dip });
  }

  // Bones 14..16: Opposable Thumb (mounted on static thumbBase matching bind-pose SDF!)
  const thumbBase = new THREE.Group();
  thumbBase.position.set(s * THUMB_BASE_POS_RIGHT[0], THUMB_BASE_POS_RIGHT[1], THUMB_BASE_POS_RIGHT[2]);
  thumbBase.rotation.set(THUMB_BASE_ROT_RIGHT[0], s * THUMB_BASE_ROT_RIGHT[1], s * THUMB_BASE_ROT_RIGHT[2]);
  palmBone.add(thumbBase);

  const thumbCmc = new THREE.Bone();
  thumbCmc.position.set(0, 0, 0);
  thumbBase.add(thumbCmc);

  const thumbMcp = new THREE.Bone();
  thumbMcp.position.set(0, 0, -THUMB_PROX_LEN);
  thumbCmc.add(thumbMcp);

  const thumbIp = new THREE.Bone();
  thumbIp.position.set(0, 0, -THUMB_MID_LEN);
  thumbMcp.add(thumbIp);

  // Real 3D curved thumbnail plate seated cleanly proud on distal thumb nail bed!
  const thumbMidR = 0.48 * (THUMB_RADII[2] + THUMB_RADII[3]);
  const thumbSurfY = thumbMidR / 1.07;
  const thumbNailGroup = new THREE.Group();
  thumbNailGroup.position.set(0, thumbSurfY + 0.00075, -THUMB_DIST_LEN * 0.54);
  thumbNailGroup.rotation.x = 0.07;
  thumbNailGroup.scale.set(THUMB_RADII[3] * 1.54, THUMB_RADII[3] * 0.48, THUMB_DIST_LEN * 0.64);
  const thumbNailPlate = new THREE.Mesh(cachedNailGeo!, nailMat);
  thumbNailPlate.userData.skipNormalOutline = true;
  thumbNailGroup.add(thumbNailPlate);
  thumbIp.add(thumbNailGroup);

  bones.push(thumbCmc, thumbMcp, thumbIp);

  // Compute bind pose matrices cleanly at identity before angling forearmBone toward shoulder!
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  createdHandSkeletons.push(skeleton);

  const handMesh = new THREE.SkinnedMesh(bundle.handGeo, skinMat);
  handMesh.frustumCulled = false;
  handMesh.bind(skeleton);
  root.add(handMesh);

  const handInk = new THREE.SkinnedMesh(bundle.inkGeo, inkMat);
  handInk.frustumCulled = false;
  handInk.raycast = () => {};
  handInk.bind(skeleton);
  root.add(handInk);

  // --- Layered Tailored Chef Coat Cuff & Draped Linen Sleeve (child of forearmBone!) ---
  const cuffMesh = new THREE.Mesh(cachedDrapedCuffGeo!, jacketMat);
  cuffMesh.rotation.x = Math.PI / 2;
  cuffMesh.position.set(0, -0.004, 0.036);
  const cuffInk = new THREE.Mesh(cachedCuffInkGeo!, inkMat);
  cuffInk.rotation.x = Math.PI / 2;
  cuffInk.position.copy(cuffMesh.position);
  cuffInk.raycast = () => {};
  forearmBone.add(cuffMesh, cuffInk);

  // Deep shadowed 3D recessed hollow French cuff cavity (wrist emerges organically FROM INSIDE the tailored cloth cuff!)
  const cuffCavity = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.0285, 0.024, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x261a16, side: THREE.BackSide })
  );
  cuffCavity.rotation.x = Math.PI / 2;
  cuffCavity.scale.set(1.12, 1.0, 0.84);
  cuffCavity.position.set(0, -0.004, 0.048);
  forearmBone.add(cuffCavity);

  // Tailored French Chef Coat Cuff Lip: crisp rolled fabric bevel + CLEAN PROUD 3D crimson piping (ZERO z-fighting or aliasing!)
  const frontFoldLip = new THREE.Mesh(
    new THREE.TorusGeometry(0.0352, 0.0022, 10, 28),
    jacketMat
  );
  frontFoldLip.scale.set(1.12, 0.84, 1.0);
  frontFoldLip.position.set(0, -0.004, 0.038);
  forearmBone.add(frontFoldLip);

  const frontInkLip = new THREE.Mesh(
    new THREE.TorusGeometry(0.0342, 0.0010, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x1e120e })
  );
  frontInkLip.scale.set(1.12, 0.84, 1.0);
  frontInkLip.position.set(0, -0.004, 0.0365);
  forearmBone.add(frontInkLip);

  // Clean 3D proud crimson piping welt seated outside cuff undulation radius (0.0384 > 0.0377 -> ZERO broken red dashes!)
  const backFoldPiping = new THREE.Mesh(new THREE.TorusGeometry(0.0384, 0.0022, 10, 28), cuffTrimMat);
  backFoldPiping.scale.set(1.12, 0.84, 1.0);
  backFoldPiping.position.set(0, -0.004, 0.056);
  forearmBone.add(backFoldPiping);

  // Flush Tailored French Cuff Placket V-Slit + Subtle Red Piping + Twin Flat Circular Silver Chef Buttons (seated FLUSH on cuff — ZERO protruding wristwatch bulge!)
  const placketSlit = new THREE.Mesh(
    new THREE.BoxGeometry(0.0020, 0.0022, 0.046),
    new THREE.MeshBasicMaterial({ color: 0x261816 })
  );
  placketSlit.position.set(s * 0.0345, 0.0185, 0.062);
  placketSlit.rotation.z = -s * 0.56;
  forearmBone.add(placketSlit);

  const placketPiping = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0022, 0.048), cuffTrimMat);
  placketPiping.position.set(s * 0.0355, 0.0200, 0.062);
  placketPiping.rotation.z = -s * 0.56;
  forearmBone.add(placketPiping);

  const silverRimMat = createStylizedMaterial({ color: 0xc2ccd8, metalness: 0.56, roughness: 0.28, rimColor: 0xffffff });
  for (const bz of [0.052, 0.070]) {
    const btnGroup = new THREE.Group();
    btnGroup.position.set(s * 0.0255, 0.0242, bz);
    btnGroup.rotation.set(0, 0, -s * 0.52);
    const btnBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0060, 0.0018, 14), silverRimMat);
    const cuffBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.0024, 14), buttonMat);
    cuffBtn.position.y = 0.0005;
    btnGroup.add(btnBezel, cuffBtn);
    forearmBone.add(btnGroup);
  }

  // Flush seamless sleeve-to-cuff overlap (eliminates harsh circumferential step seam behind cuff!)
  const sleeveMesh = new THREE.Mesh(cachedDrapedSleeveGeo!, jacketMat);
  sleeveMesh.rotation.x = Math.PI / 2;
  sleeveMesh.position.set(0, -0.004, 0.098);
  const sleeveInk = new THREE.Mesh(cachedSleeveInkGeo!, inkMat);
  sleeveInk.rotation.x = Math.PI / 2;
  sleeveInk.position.copy(sleeveMesh.position);
  sleeveInk.raycast = () => {};
  forearmBone.add(sleeveMesh, sleeveInk);

  // Tuck forearmBone steeply downward toward bent elbow/ribs (Destiny cheek-weld anchor — eliminates stretched noodle arms!)
  forearmBone.rotation.set(-0.46, s * 0.28, 0);

  return {
    side,
    root,
    forearmPivot: forearmBone,
    wristPivot,
    palm: palmBone,
    thumb: { base: thumbBase, cmc: thumbCmc, mcp: thumbMcp, ip: thumbIp },
    fingers: fingersList as [FingerRig, FingerRig, FingerRig, FingerRig],
  };
}
