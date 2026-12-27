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
const RIGHT_FINGER_SPECS: readonly FingerBindSpec[] = [
  // Index: strong expressive baker's finger
  {
    mcp: [-0.0285, 0.002, -0.074],
    proxLen: 0.04,
    midLen: 0.025,
    distLen: 0.021,
    radii: [0.0096, 0.0085, 0.0076, 0.0063],
  },
  // Middle: longest, natural knuckle crown
  {
    mcp: [-0.0085, 0.004, -0.079],
    proxLen: 0.044,
    midLen: 0.027,
    distLen: 0.022,
    radii: [0.01, 0.0088, 0.0079, 0.0065],
  },
  // Ring
  {
    mcp: [0.0115, 0.002, -0.076],
    proxLen: 0.04,
    midLen: 0.025,
    distLen: 0.021,
    radii: [0.0094, 0.0082, 0.0073, 0.0061],
  },
  // Pinky
  {
    mcp: [0.0295, -0.002, -0.068],
    proxLen: 0.032,
    midLen: 0.021,
    distLen: 0.018,
    radii: [0.0083, 0.0073, 0.0065, 0.0055],
  },
];

// Thumb static opposition mount (graceful natural adult proportions — sleek tapered tip, expressive C-curve!)
const THUMB_BASE_POS_RIGHT: [number, number, number] = [-0.029, -0.008, -0.02];
const THUMB_BASE_ROT_RIGHT: [number, number, number] = [0.09, 0.34, 0.56];
const THUMB_PROX_LEN = 0.039;
const THUMB_MID_LEN = 0.032;
const THUMB_DIST_LEN = 0.026;
const THUMB_RADII: [number, number, number, number] = [0.0122, 0.0102, 0.0086, 0.0068];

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

// SDF Grid Bounds (covers exposed wrist z=+0.072 -> fingertips z=-0.184 & thumb x=-0.088 -> pinky x=+0.056)
const X_MIN = -0.092;
const X_MAX = 0.058;
const Y_MIN = -0.044;
const Y_MAX = 0.036;
const Z_MIN = -0.19;
const Z_MAX = 0.078;

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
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
  // Subtle anatomical phalanx waisting in mid-shaft (-4.5%) + bony condyle fullness at ends (+3.5%)
  const waist = 1.0 - 0.048 * Math.sin(t * Math.PI) + 0.03 * Math.cos(t * Math.PI * 2);
  // Flatter dorsal nail bed on distal tip (+dy) & fuller fleshy palmar pad (-dy)
  const yScale = dy > 0 ? (isDistalTip ? 1.28 : 1.18) : 0.98;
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
  // 1. Sculpted Muscular Lower Forearm & Anatomical Wrist (z = +0.072 -> +0.002)
  let d = sdEllipsoid(x, y, z, 0.001, -0.004, 0.036, 0.0305, 0.0218, 0.048);
  // Pronounced bony ulnar styloid bump on outer pinky wrist & radial wrist tendon fullness
  const ulnarBump = sdEllipsoid(x, y, z, 0.0245, 0.0062, 0.005, 0.0095, 0.0082, 0.0145);
  d = smin(d, ulnarBump, 0.0065);

  // 2. Broad Muscular Baker's Palm (stronger triangular dorsal arch + cupped palmar hollow)
  const archY = 0.0042 * (1 - Math.min(1, (x / 0.042) ** 2));
  const palmCore = sdEllipsoid(x, y - archY, z, 0.0, -0.0032, -0.038, 0.0425, 0.0168, 0.047);
  d = smin(d, palmCore, 0.015);

  // Sculpted dorsal metacarpal knuckle ridge + 4 crisp bony MCP knuckle domes & radiating extensor tendons!
  const knuckBar = sdTaperedCapsule(x, y, z, -0.029, 0.0025, -0.071, 0.03, -0.002, -0.066, 0.012, 0.01);
  d = smin(d, knuckBar, 0.011);
  const knuckArchBoost = [0.0042, 0.0048, 0.0034, 0.0026];
  for (let f = 0; f < 4; f++) {
    const m = RIGHT_FINGER_SPECS[f].mcp;
    const knuck = sdEllipsoid(x, y, z, m[0], m[1] + knuckArchBoost[f], m[2] + 0.004, 0.0086, 0.0074, 0.0098);
    d = smin(d, knuck, 0.0048);
    // Crisp sculpted dorsal extensor tendon cord fanning from wrist to each MCP knuckle
    const tendon = sdTaperedCapsule(
      x,
      y,
      z,
      m[0] * 0.36,
      0.0102,
      -0.008,
      m[0],
      m[1] + knuckArchBoost[f] + 0.0012,
      m[2] + 0.005,
      0.0046,
      0.0052
    );
    d = smin(d, tendon, 0.0045);
  }

  // Meaty radial Thenar Eminence (pear-shaped muscular thumb-base pad) & Hypothenar Heel Pad for real cupped open palm!
  const thenar = sdEllipsoid(x, y, z, -0.024, -0.014, -0.027, 0.0245, 0.0195, 0.033);
  const hypo = sdEllipsoid(x, y, z, 0.026, -0.0118, -0.032, 0.0185, 0.016, 0.034);
  d = smin(d, thenar, 0.014);
  d = smin(d, hypo, 0.012);

  // Sculpted Fleshy First-Dorsal-Interosseous Thumb Web bridging index knuckle smoothly to thumb shaft!
  const t1 = RIGHT_THUMB_PTS[1];
  const t2 = RIGHT_THUMB_PTS[2];
  const webMuscle = sdTaperedCapsule(x, y, z, -0.028, -0.0015, -0.056, t1[0] + 0.004, t1[1] + 0.002, t1[2] + 0.004, 0.0114, 0.0092);
  const webEdge = sdTaperedCapsule(x, y, z, -0.03, -0.001, -0.068, t1[0] + 0.002, t1[1], t1[2] - 0.006, 0.0078, 0.0078);
  d = smin(d, webMuscle, 0.013);
  d = smin(d, webEdge, 0.01);

  // 3. Opposable Muscular Thumb with sculpted MCP/IP bony knuckles (aligned 100% with RIGHT_THUMB_PTS!)
  let dThumb = 99;
  for (let i = 0; i < 3; i++) {
    const a = RIGHT_THUMB_PTS[i];
    const b = RIGHT_THUMB_PTS[i + 1];
    const seg = sdFlattenedFingerCapsule(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], THUMB_RADII[i], THUMB_RADII[i + 1], i === 2);
    dThumb = Math.min(dThumb, seg);
  }
  const thumbMcpNode = sdEllipsoid(x, y, z, t1[0], t1[1] + 0.0012, t1[2], 0.0108, 0.0094, 0.0092);
  const thumbIpNode = sdEllipsoid(x, y, z, t2[0], t2[1] + 0.0008, t2[2], 0.0092, 0.0082, 0.0078);
  dThumb = smin(dThumb, thumbMcpNode, 0.0038);
  dThumb = smin(dThumb, thumbIpNode, 0.0032);
  d = smin(d, dThumb, 0.01);

  // 4. Four Strong Tapered Anatomical Fingers with bony PIP/DIP condyles & flattened distal nail beds!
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
    // Crisp anatomical bony condyles at PIP & DIP joints
    const pipNode = sdEllipsoid(x, y, z, mx, my + 0.0012, z1, sp.radii[1] * 1.07, sp.radii[1] * 0.96, 0.0068);
    const dipNode = sdEllipsoid(x, y, z, mx, my + 0.0009, z2, sp.radii[2] * 1.06, sp.radii[2] * 0.94, 0.0058);
    dF = smin(dF, pipNode, 0.0028);
    dF = smin(dF, dipNode, 0.0024);
    dAllFingers = Math.min(dAllFingers, dF);
  }
  d = smin(d, dAllFingers, 0.0042);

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
  if (bestFinger >= 0) {
    const sp = RIGHT_FINGER_SPECS[bestFinger];
    const mz = sp.mcp[2];
    if (rz < mz + 0.008 && bestFingerDist < 0.009 && bestFingerDist < bestThumbDist) {
      const bMcp = 2 + bestFinger * 3;
      const bPip = bMcp + 1;
      const bDip = bMcp + 2;
      const zPip = mz - sp.proxLen;
      const zDip = zPip - sp.midLen;

      // Smooth skin transitions across MCP, PIP, DIP joints
      const palmToMcp = smoothstep01((mz + 0.007 - rz) / 0.016);
      const mcpToPip = smoothstep01((zPip + 0.0075 - rz) / 0.015);
      const pipToDip = smoothstep01((zDip + 0.0065 - rz) / 0.013);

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

  // Case B: Vertex is on Thumb or Fleshy Thumb Web (blends Palm + Thumb CMC/MCP/IP smoothly!)
  if (bestThumbDist < 0.018 && rx < -0.028) {
    // Web falloff: deeper inside palm/index stays anchored to palmBone, outer thumb belongs to thumb chain!
    const webInfluence = smoothstep01((-0.028 - rx) / 0.024) * smoothstep01((0.018 - bestThumbDist) / 0.016);
    const cmcToMcp = smoothstep01((thumbArcT - 0.72) / 0.56);
    const mcpToIp = smoothstep01((thumbArcT - 1.72) / 0.56);

    const wThumbTotal = clamp01(webInfluence * (thumbArcT > 0.35 ? 1.0 : smoothstep01(thumbArcT / 0.45)));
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

  // Case C: Forearm / Wrist / Palm core (seamless wrist bend across z ∈ [-0.015, +0.020]!)
  const wForearm = smoothstep01((rz - -0.015) / 0.035);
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
  const nx = 64;
  const ny = 38;
  const nz = 92;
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

  for (let iz = 0; iz < nz - 1; iz++) {
    for (let iy = 0; iy < ny - 1; iy++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        let mask = 0;
        const cv = new Float32Array(8);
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
  for (let p = 0; p < 3; p++) {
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
    const ao = clamp01(1 - occ * 0.68);
    // Warm burnt-sienna shadow bounce instead of muddy grey AO
    outColor.push(0.68 + 0.32 * ao, 0.52 + 0.48 * ao, 0.46 + 0.54 * ao);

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
    const isPalmar = avgNy < -0.18;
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

// ============================================================================
// 1024x1024 Comic-Realism Dorsal/Palmar Hand Texture + 512x512 Bump + Linen Sleeve
// ============================================================================

let cachedRightBundle: SkinnedHandGeoBundle | null = null;
let cachedLeftBundle: SkinnedHandGeoBundle | null = null;
let cachedSkinnedHandTex: THREE.CanvasTexture | null = null;
let cachedSkinnedHandBump: THREE.CanvasTexture | null = null;
let cachedDrapedSleeveTex: THREE.CanvasTexture | null = null;
let cachedDrapedCuffGeo: THREE.BufferGeometry | null = null;
let cachedDrapedSleeveGeo: THREE.BufferGeometry | null = null;
let cachedCuffInkGeo: THREE.BufferGeometry | null = null;
let cachedSleeveInkGeo: THREE.BufferGeometry | null = null;
let cachedNailGeo: THREE.BufferGeometry | null = null;
let cachedNailRimGeo: THREE.BufferGeometry | null = null;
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

  // --- LEFT HALF (DORSAL BACK OF HAND): Crisp Pen-and-Ink Illustrated Baker's Skin (Matches Act 1 & Weapon Keyframes!) ---
  const dGrad = ctx.createLinearGradient(0, 0, W * 0.5, H);
  dGrad.addColorStop(0.0, '#f8d4b5');
  dGrad.addColorStop(0.36, '#e8ac89');
  dGrad.addColorStop(0.74, '#c77f5e');
  dGrad.addColorStop(1.0, '#96543d');
  ctx.fillStyle = dGrad;
  ctx.fillRect(0, 0, W * 0.5, H);

  // Rosy coral-terracotta subsurface blush across MCP knuckles & fingertip pads
  const [kx, ky] = mapAtlasXY(-0.004, -0.075, false, W, H);
  const rosy = ctx.createRadialGradient(kx, ky, 14, kx, ky, 195);
  rosy.addColorStop(0, 'rgba(218, 86, 66, 0.34)');
  rosy.addColorStop(1, 'rgba(218, 86, 66, 0)');
  ctx.fillStyle = rosy;
  ctx.fillRect(0, 0, W * 0.5, H);

  // Sculpted dorsal extensor tendon highlight + crisp dark-sepia pen-ink tendon contour lines!
  for (let fi = 0; fi < RIGHT_FINGER_SPECS.length; fi++) {
    const sp = RIGHT_FINGER_SPECS[fi];
    const [x0, y0] = mapAtlasXY(sp.mcp[0] * 0.38, -0.01, false, W, H);
    const [x1, y1] = mapAtlasXY(sp.mcp[0], sp.mcp[2] + 0.004, false, W, H);
    const tg = ctx.createLinearGradient(x0 - 9, y0, x0 + 11, y0);
    tg.addColorStop(0, 'rgba(110, 44, 26, 0.24)');
    tg.addColorStop(0.45, 'rgba(255, 234, 214, 0.22)');
    tg.addColorStop(1, 'rgba(110, 44, 26, 0.28)');
    ctx.strokeStyle = tg;
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Confident comic pen-ink tendon edge stroke (bold ink weight matching act1_concept_v2!)
    ctx.strokeStyle = 'rgba(44, 18, 10, 0.62)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x0 + 5, y0 + 10);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + 4, (y0 + y1) * 0.5, x1 + 4, y1 - 8);
    ctx.stroke();

    // Crisp sunlit knuckle crown highlight crescent
    const [mkx, mky] = mapAtlasXY(sp.mcp[0], sp.mcp[2] + 0.004, false, W, H);
    const kh = ctx.createRadialGradient(mkx - 2, mky - 2, 2, mkx, mky, 18);
    kh.addColorStop(0, 'rgba(255, 236, 218, 0.36)');
    kh.addColorStop(1, 'rgba(255, 236, 218, 0)');
    ctx.fillStyle = kh;
    ctx.beginPath();
    ctx.arc(mkx, mky, 18, 0, Math.PI * 2);
    ctx.fill();

    // Rosy coral fingertip blush
    const zTip = sp.mcp[2] - (sp.proxLen + sp.midLen + sp.distLen * 0.55);
    const [fx, fy] = mapAtlasXY(sp.mcp[0], zTip, false, W, H);
    const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, 26);
    fg.addColorStop(0, 'rgba(220, 88, 68, 0.28)');
    fg.addColorStop(1, 'rgba(220, 88, 68, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx - 28, fy - 28, 56, 56);
  }

  // Deep burnt-sienna AO shadow gutters + delicate comic cross-hatch ticks along inter-finger crevices & webs!
  for (let i = 0; i < 3; i++) {
    const midX = (RIGHT_FINGER_SPECS[i].mcp[0] + RIGHT_FINGER_SPECS[i + 1].mcp[0]) * 0.5;
    const zBase = (RIGHT_FINGER_SPECS[i].mcp[2] + RIGHT_FINGER_SPECS[i + 1].mcp[2]) * 0.5;
    const [wx, wy] = mapAtlasXY(midX, zBase - 0.004, false, W, H);
    const [ex, ey] = mapAtlasXY(midX, zBase - 0.088, false, W, H);
    const gutter = ctx.createLinearGradient(wx, wy, ex, ey);
    gutter.addColorStop(0, 'rgba(74, 26, 15, 0.66)');
    gutter.addColorStop(0.5, 'rgba(86, 32, 18, 0.48)');
    gutter.addColorStop(1, 'rgba(86, 32, 18, 0.28)');
    ctx.strokeStyle = gutter;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wx, wy + 8);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Fine comic pen shadow ticks in knuckle valley
    ctx.strokeStyle = 'rgba(46, 18, 10, 0.48)';
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(wx - 5, wy + 12 - k * 7);
      ctx.lineTo(wx + 5, wy + 8 - k * 7);
      ctx.stroke();
    }
  }

  // Deep warm ulnar edge & cuff-entry wrist ambient occlusion shadow + subtle pen hatching right at cuff entry!
  const [ux, uy] = mapAtlasXY(0.03, -0.032, false, W, H);
  const ulnar = ctx.createRadialGradient(ux, uy, 12, ux, uy, 142);
  ulnar.addColorStop(0, 'rgba(102, 40, 24, 0.38)');
  ulnar.addColorStop(1, 'rgba(102, 40, 24, 0)');
  ctx.fillStyle = ulnar;
  ctx.fillRect(0, 0, W * 0.5, H);

  const [, cuffY] = mapAtlasXY(0, 0.036, false, W, H);
  const cuffAo = ctx.createLinearGradient(0, cuffY - 62, 0, cuffY + 22);
  cuffAo.addColorStop(0, 'rgba(64, 24, 14, 0)');
  cuffAo.addColorStop(1, 'rgba(54, 20, 11, 0.52)');
  ctx.fillStyle = cuffAo;
  ctx.fillRect(0, cuffY - 62, W * 0.5, 98);

  // Crisp deep-sepia (#2c130b) comic pen-ink anatomical joint creases (bold triple-curved PIP/DIP & thumb knuckles!)
  const drawDorsalCrease = (x: number, z: number, widthPx: number, angle = 0, alpha = 0.84) => {
    const [px, py] = mapAtlasXY(x, z, false, W, H);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.strokeStyle = `rgba(44, 18, 10, ${alpha})`;
    ctx.lineWidth = 2.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-widthPx * 0.56, -3.0);
    ctx.quadraticCurveTo(0, -7.2, widthPx * 0.56, -3.0);
    ctx.stroke();
    ctx.strokeStyle = `rgba(58, 24, 14, ${alpha * 0.78})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-widthPx * 0.44, 2.0);
    ctx.quadraticCurveTo(0, 5.2, widthPx * 0.44, 2.0);
    ctx.stroke();
    ctx.strokeStyle = `rgba(74, 32, 18, ${alpha * 0.48})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-widthPx * 0.3, 6.2);
    ctx.quadraticCurveTo(0, 8.6, widthPx * 0.3, 6.2);
    ctx.stroke();
    ctx.restore();
  };

  for (const sp of RIGHT_FINGER_SPECS) {
    const zPip = sp.mcp[2] - sp.proxLen;
    const zDip = zPip - sp.midLen;
    drawDorsalCrease(sp.mcp[0], sp.mcp[2] + 0.002, 22, 0, 0.62);
    drawDorsalCrease(sp.mcp[0], zPip, 21, 0, 0.88);
    drawDorsalCrease(sp.mcp[0], zDip, 17, 0, 0.78);
  }
  drawDorsalCrease(RIGHT_THUMB_PTS[1][0], RIGHT_THUMB_PTS[1][2], 22, -0.42, 0.72);
  drawDorsalCrease(RIGHT_THUMB_PTS[2][0], RIGHT_THUMB_PTS[2][2], 20, -0.42, 0.86);

  // Sculpted dorsal thumb-web C-fold line + radial crease ticks in deep sepia ink (smooth graceful curve matching Act 1 concept!)
  const [tw0x, tw0y] = mapAtlasXY(-0.036, -0.056, false, W, H);
  const [tw1x, tw1y] = mapAtlasXY(RIGHT_THUMB_PTS[1][0] + 0.004, RIGHT_THUMB_PTS[1][2] + 0.008, false, W, H);
  ctx.strokeStyle = 'rgba(54, 24, 14, 0.56)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tw0x, tw0y);
  ctx.quadraticCurveTo((tw0x + tw1x) * 0.5 - 6, (tw0y + tw1y) * 0.5 + 4, tw1x, tw1y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(64, 28, 16, 0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(tw0x - 4, tw0y + 10);
  ctx.quadraticCurveTo((tw0x + tw1x) * 0.5 - 10, (tw0y + tw1y) * 0.5 + 10, tw1x - 2, tw1y + 10);
  ctx.stroke();

  // Warm terracotta cuticle bed shadow beneath the 3D sculpted fingernail plates (doubles crispness!)
  for (const sp of RIGHT_FINGER_SPECS) {
    const zTip = sp.mcp[2] - (sp.proxLen + sp.midLen + sp.distLen * 0.52);
    const [nxp, nyp] = mapAtlasXY(sp.mcp[0], zTip, false, W, H);
    ctx.fillStyle = 'rgba(132, 48, 32, 0.42)';
    ctx.beginPath();
    ctx.ellipse(nxp, nyp + 4, 15, 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tTip = RIGHT_THUMB_PTS[3];
  const tIp = RIGHT_THUMB_PTS[2];
  const [tnx, tny] = mapAtlasXY(tTip[0] * 0.64 + tIp[0] * 0.36, tTip[2] * 0.64 + tIp[2] * 0.36, false, W, H);
  ctx.fillStyle = 'rgba(132, 48, 32, 0.44)';
  ctx.beginPath();
  ctx.ellipse(tnx, tny + 4, 17, 22, -0.45, 0, Math.PI * 2);
  ctx.fill();

  // Painterly Dry-Brush Baker's Flour Dusting (broad soft flour sweeps along outer hand & thumb web, matching act1_concept_v2!)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const flourSweeps: [number, number, number, number, number, number][] = [
    [-0.022, -0.052, 82, 42, -0.35, 0.50],
    [-0.040, -0.044, 62, 32, -0.52, 0.42],
    [0.012, -0.056, 68, 34, 0.22, 0.36],
    [-0.006, -0.026, 74, 38, -0.18, 0.28],
  ];
  for (const [fx, fz, rx, ry, rot, fa] of flourSweeps) {
    const [cx, cy] = mapAtlasXY(fx, fz, false, W, H);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const fg = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
    fg.addColorStop(0, `rgba(255, 250, 242, ${fa})`);
    fg.addColorStop(0.55, `rgba(250, 244, 234, ${fa * 0.52})`);
    fg.addColorStop(1, 'rgba(250, 244, 234, 0)');
    ctx.fillStyle = fg;
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 190; i++) {
    const [cx, cy] = mapAtlasXY(-0.016 + (rand() - 0.5) * 0.08, -0.048 + (rand() - 0.5) * 0.088, false, W, H);
    ctx.fillStyle = `rgba(255, 250, 242, ${0.06 + rand() * 0.14})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 0.8 + rand() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- RIGHT HALF (PALMAR INSIDE OF HAND): Rich Cupped Palm Flesh + Clean Lifelines (ZERO stray dots or wrist π!) ---
  const pGrad = ctx.createLinearGradient(W * 0.5, 0, W, H);
  pGrad.addColorStop(0.0, '#ecb79a');
  pGrad.addColorStop(0.48, '#d99577');
  pGrad.addColorStop(1.0, '#a66047');
  ctx.fillStyle = pGrad;
  ctx.fillRect(W * 0.5, 0, W * 0.5, H);

  // Warm rosy highlight on meaty Thenar & Hypothenar pads + rich sienna cupped center hollow
  const [thx, thy] = mapAtlasXY(-0.024, -0.028, true, W, H);
  const thenarGlow = ctx.createRadialGradient(thx, thy, 8, thx, thy, 72);
  thenarGlow.addColorStop(0, 'rgba(255, 220, 198, 0.28)');
  thenarGlow.addColorStop(1, 'rgba(255, 220, 198, 0)');
  ctx.fillStyle = thenarGlow;
  ctx.fillRect(W * 0.5, 0, W * 0.5, H);

  const [phx, phy] = mapAtlasXY(0.002, -0.042, true, W, H);
  const hollow = ctx.createRadialGradient(phx, phy, 10, phx, phy, 105);
  hollow.addColorStop(0, 'rgba(104, 42, 26, 0.36)');
  hollow.addColorStop(1, 'rgba(104, 42, 26, 0)');
  ctx.fillStyle = hollow;
  ctx.fillRect(W * 0.5, 0, W * 0.5, H);

  // Inter-finger AO shadow gutters on palmar side too!
  for (let i = 0; i < 3; i++) {
    const midX = (RIGHT_FINGER_SPECS[i].mcp[0] + RIGHT_FINGER_SPECS[i + 1].mcp[0]) * 0.5;
    const zBase = (RIGHT_FINGER_SPECS[i].mcp[2] + RIGHT_FINGER_SPECS[i + 1].mcp[2]) * 0.5;
    const [wx, wy] = mapAtlasXY(midX, zBase - 0.004, true, W, H);
    const [ex, ey] = mapAtlasXY(midX, zBase - 0.086, true, W, H);
    ctx.strokeStyle = 'rgba(84, 30, 18, 0.44)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wx, wy + 6);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }

  // Clean anatomical comic-book palmar lines (Thenar life line, head line, heart line, double wrist flexion crease!)
  ctx.strokeStyle = 'rgba(52, 20, 12, 0.74)';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  const [l0x, l0y] = mapAtlasXY(-0.025, -0.058, true, W, H);
  const [l1x, l1y] = mapAtlasXY(-0.004, -0.036, true, W, H);
  const [l2x, l2y] = mapAtlasXY(-0.008, -0.008, true, W, H);
  ctx.beginPath();
  ctx.moveTo(l0x, l0y);
  ctx.quadraticCurveTo(l1x, l1y, l2x, l2y);
  ctx.stroke();

  const [hd0x, hd0y] = mapAtlasXY(-0.024, -0.056, true, W, H);
  const [hd1x, hd1y] = mapAtlasXY(0.024, -0.044, true, W, H);
  ctx.strokeStyle = 'rgba(66, 26, 16, 0.52)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(hd0x, hd0y);
  ctx.quadraticCurveTo((hd0x + hd1x) * 0.5, hd0y + 10, hd1x, hd1y);
  ctx.stroke();

  const [h0x, h0y] = mapAtlasXY(0.029, -0.058, true, W, H);
  const [h1x, h1y] = mapAtlasXY(-0.016, -0.064, true, W, H);
  ctx.beginPath();
  ctx.moveTo(h0x, h0y);
  ctx.quadraticCurveTo((h0x + h1x) * 0.5, h0y + 12, h1x, h1y);
  ctx.stroke();

  // Palmar finger-pad flexion creases at MCP / PIP / DIP underside
  for (const sp of RIGHT_FINGER_SPECS) {
    for (const zc of [sp.mcp[2] - 0.006, sp.mcp[2] - sp.proxLen, sp.mcp[2] - sp.proxLen - sp.midLen]) {
      const [px, py] = mapAtlasXY(sp.mcp[0], zc, true, W, H);
      ctx.strokeStyle = 'rgba(68, 26, 16, 0.54)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(px - 11, py);
      ctx.quadraticCurveTo(px, py + 2.5, px + 11, py);
      ctx.stroke();
    }
  }
  // Clean curved wrist flexion creases & soft flexor tendon shading (ZERO stray π marks!)
  const [wx, wy] = mapAtlasXY(0.0, 0.006, true, W, H);
  ctx.strokeStyle = 'rgba(66, 26, 16, 0.48)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(wx - 26, wy);
  ctx.quadraticCurveTo(wx, wy + 7, wx + 26, wy);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(66, 26, 16, 0.34)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(wx - 22, wy + 9);
  ctx.quadraticCurveTo(wx, wy + 15, wx + 22, wy + 9);
  ctx.stroke();

  // Powdery baker's flour smudge on palm heel (like Refs A & B)
  const [pflx, pfly] = mapAtlasXY(-0.018, -0.022, true, W, H);
  const pfg = ctx.createRadialGradient(pflx, pfly, 4, pflx, pfly, 48);
  pfg.addColorStop(0, 'rgba(252, 246, 236, 0.16)');
  pfg.addColorStop(1, 'rgba(252, 246, 236, 0)');
  ctx.fillStyle = pfg;
  ctx.beginPath();
  ctx.arc(pflx, pfly, 48, 0, Math.PI * 2);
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

  // Organic asymmetric linen bunching & crisp hand-inked comic fabric folds + cool blue-slate shadow wedges!
  const folds: [number, number, number, number, number, number][] = [
    [18, 20, 210, 152, 82, 255],
    [255, 48, 465, 202, 322, 305],
    [88, 218, 304, 364, 158, 476],
    [315, 278, 502, 412, 362, 504],
    [148, 36, 308, 134, 204, 212],
    [40, 340, 210, 445, 92, 508],
  ];
  for (const [x0, y0, x1, y1, x2, y2] of folds) {
    const fg = ctx.createLinearGradient(x0, y0, x1, y1);
    fg.addColorStop(0.0, 'rgba(98, 112, 134, 0.0)');
    fg.addColorStop(0.45, 'rgba(92, 108, 132, 0.42)');
    fg.addColorStop(1.0, 'rgba(98, 112, 134, 0.0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + 16, (y0 + y1) * 0.5 - 10, x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5 - 12, (y1 + y2) * 0.5 + 10, x2, y2);
    ctx.closePath();
    ctx.fill();

    // Bold tapered comic pen-ink cloth crease strokes + crisp fine cross-hatching (matches act1_concept_v2 & steam_wand!)
    ctx.strokeStyle = 'rgba(26, 18, 16, 0.78)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 + 10, y0 + 6);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + 8, (y0 + y1) * 0.5 - 4, x1 - 8, y1 - 5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(36, 26, 24, 0.42)';
    ctx.lineWidth = 1.3;
    for (let k = 0.18; k <= 0.82; k += 0.11) {
      const px = x0 + (x1 - x0) * k;
      const py = y0 + (y1 - y0) * k;
      ctx.beginPath();
      ctx.moveTo(px, py + 2);
      ctx.lineTo(px - 9, py + 19);
      ctx.stroke();
    }
  }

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

  // 1. Tailored Turn-Back French Chef Cuff hugging wrist cleanly (tightened ~13%, zero peg-in-bucket gap!)
  const cuffPts = [
    new THREE.Vector2(0.032, 0.0),
    new THREE.Vector2(0.0392, 0.005),
    new THREE.Vector2(0.0418, 0.022),
    new THREE.Vector2(0.0422, 0.056),
    new THREE.Vector2(0.0385, 0.07),
  ];
  const cuffGeo = new THREE.LatheGeometry(cuffPts, 28);
  const cp = cuffGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const vx = cp.getX(i);
    const vy = cp.getY(i);
    const vz = cp.getZ(i);
    const th = Math.atan2(vz, vx);
    // Tailored oval folded linen cuff with subtle organic cloth silhouette undulation
    const subtle = 1 + Math.sin(th * 3 + vy * 16) * 0.036 + Math.cos(th * 2 - 0.5) * 0.024;
    cp.setX(i, vx * subtle * 1.14);
    cp.setZ(i, vz * subtle * 0.85);
  }
  cuffGeo.computeVertexNormals();
  cachedDrapedCuffGeo = cuffGeo;
  cachedCuffInkGeo = makeNormalOffsetGeo(cuffGeo, 0.0012);

  // 2. High-Segment Draped Linen Forearm Sleeve with Asymmetric Spiral Cloth Folds & Bunching (ZERO PVC tubes!)
  const sleevePts: THREE.Vector2[] = [];
  const segs = 18;
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    const y = t * 0.39;
    // Natural bunching wave near the cuff transitioning into loose draped linen toward elbow
    const baseR = 0.0385 + t * 0.024 + Math.sin(t * Math.PI * 3.2) * 0.0036 * (1 - t * 0.4);
    sleevePts.push(new THREE.Vector2(baseR, y));
  }
  sleevePts.push(new THREE.Vector2(0.001, 0.4));

  const sleeveGeo = new THREE.LatheGeometry(sleevePts, 28);
  const sp = sleeveGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const vx = sp.getX(i);
    const vy = sp.getY(i);
    const vz = sp.getZ(i);
    const th = Math.atan2(vz, vx);
    // Asymmetric spiral diagonal cloth drape folds so inverted-hull outline ripples organically like real cotton!
    const wristBunch = Math.exp(-vy * 8.0) * 0.045;
    const drape =
      1 +
      Math.sin(th * 2 - vy * 14.0) * (0.078 + wristBunch) +
      Math.cos(th * 3 + vy * 9.5) * 0.042 +
      Math.sin(th * 5 - vy * 22.0) * 0.018;
    sp.setX(i, vx * drape * 1.12);
    sp.setZ(i, vz * drape * 0.85);
  }
  sleeveGeo.computeVertexNormals();
  cachedDrapedSleeveGeo = sleeveGeo;
  cachedSleeveInkGeo = makeNormalOffsetGeo(sleeveGeo, 0.0014);

  // 3. Real 3D Arched Shield Fingernail Plate + Crisp Dark Cuticle Rim (shared singleton — zero GPU leak!)
  const buildCurvedNailGeo = (scaleW: number, scaleL: number, yOff: number): THREE.BufferGeometry => {
    const segU = 8;
    const segV = 6;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = cuticle base (+Z), 1 = free tip (-Z)
      const zNorm = 0.5 - v; // +0.5 -> -0.5
      // Rounded-square anatomical nail silhouette: slightly narrower at cuticle base, fuller near tip
      const widthEnv = Math.sin(Math.pow(v, 0.72) * Math.PI * 0.86 + 0.22);
      const halfW = 0.5 * scaleW * (0.68 + 0.34 * widthEnv);
      for (let iu = 0; iu <= segU; iu++) {
        const u = (iu / segU) * 2 - 1; // -1..+1
        const x = u * halfW;
        // Natural transverse arch across finger width + slight longitudinal dome
        const y = yOff + 0.16 * (1 - u * u) - 0.06 * (zNorm * zNorm * 4);
        const z = zNorm * scaleL;
        pos.push(x, y, z);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        // Outward +Y dorsal winding: (b - a) x (c - a) = (+X) x (-Z) = +Y!
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  cachedNailGeo = buildCurvedNailGeo(1.0, 1.0, 0.0);
  cachedNailRimGeo = buildCurvedNailGeo(1.09, 1.07, -0.015);
}

/**
 * Pre-warms cached hand, sleeve, and SkinnedMesh skeleton bone textures on the GPU
 * so zero runtime frame hitch or lazy boneTexture allocation occurs on weapon/wing switch.
 */
export function prewarmSkinnedChefHandTextures(renderer: THREE.WebGLRenderer): void {
  renderer.initTexture(getSkinnedHandTex());
  renderer.initTexture(getSkinnedHandBumpTex());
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
  if (!cachedLeftBundle) cachedLeftBundle = buildSkinnedHandGeometry(true);
  ensureDrapedSleeveGeometries();

  const bundle = isLeft ? cachedLeftBundle : cachedRightBundle;

  // Matte illustrated comic-realism skin shader with baked 3D SDF vertex AO + warm SSS wrap + micro bump relief
  const skinMat = createStylizedMaterial({
    color: 0xffffff,
    map: getSkinnedHandTex(),
    bumpMap: getSkinnedHandBumpTex(),
    bumpScale: 0.011,
    roughness: 0.9,
    metalness: 0.0,
    rimColor: 0xffe4cc,
    rimStrength: 0.12,
    halftoneStrength: 0.2,
    sssColor: 0xc9684e,
    sssStrength: 0.11,
  });
  skinMat.vertexColors = true;
  skinMat.envMapIntensity = 0.05;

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

  // Natural warm peach-tan 3D fingernail plate (+10% over base skin, NEVER stark white acrylic!) + subtle dark-sepia cuticle rim
  const nailMat = createStylizedMaterial({
    color: 0xebbfa4,
    roughness: 0.42,
    metalness: 0.0,
    rimColor: 0xffe8d8,
    rimStrength: 0.14,
    halftoneStrength: 0.05,
    sssColor: 0xc9684e,
    sssStrength: 0.08,
  });
  nailMat.envMapIntensity = 0.14;
  const nailRimMat = new THREE.MeshBasicMaterial({ color: 0x5c3326 });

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

    // Real 3D curved shield fingernail plate + subtle sepia cuticle rim parented directly to distal bone!
    const nailGroup = new THREE.Group();
    nailGroup.position.set(0, sp.radii[3] * 0.76, -sp.distLen * 0.54);
    nailGroup.rotation.x = 0.08;
    nailGroup.scale.set(sp.radii[3] * 1.22, sp.radii[3] * 0.34, sp.distLen * 0.50);
    const nailPlate = new THREE.Mesh(cachedNailGeo!, nailMat);
    const nailRim = new THREE.Mesh(cachedNailRimGeo!, nailRimMat);
    nailPlate.userData.skipNormalOutline = true;
    nailRim.userData.skipNormalOutline = true;
    nailGroup.add(nailRim, nailPlate);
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

  // Real 3D curved thumbnail plate seated flush ABOVE circular distal thumb capsule (ZERO z-fighting specks!)
  const thumbNailGroup = new THREE.Group();
  thumbNailGroup.position.set(0, THUMB_RADII[3] * 0.98, -THUMB_DIST_LEN * 0.48);
  thumbNailGroup.rotation.x = 0.12;
  thumbNailGroup.scale.set(THUMB_RADII[3] * 1.32, THUMB_RADII[3] * 0.36, THUMB_DIST_LEN * 0.50);
  const thumbNailPlate = new THREE.Mesh(cachedNailGeo!, nailMat);
  const thumbNailRim = new THREE.Mesh(cachedNailRimGeo!, nailRimMat);
  thumbNailPlate.userData.skipNormalOutline = true;
  thumbNailRim.userData.skipNormalOutline = true;
  thumbNailGroup.add(thumbNailRim, thumbNailPlate);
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

  // Dark recessed shadowed interior air-gap cavity inside tailored chef cuff around wrist (Refs A & C!)
  const cuffInner = new THREE.Mesh(
    new THREE.RingGeometry(0.023, 0.040, 22),
    new THREE.MeshBasicMaterial({ color: 0x1a1312, side: THREE.DoubleSide })
  );
  cuffInner.scale.set(1.14, 0.85, 1.0);
  cuffInner.position.set(0, -0.004, 0.039);
  forearmBone.add(cuffInner);

  // Authentic French Chef Coat Cuff Detail (Matches Concept Art Refs A, B, C & Siphon!):
  // Crisp off-white folded wrist edge with dark comic ink lip + flush ~3mm crimson piping along the BACK fold seam & outer placket!
  const frontInkLip = new THREE.Mesh(
    new THREE.TorusGeometry(0.0392, 0.0014, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x1a0e0a })
  );
  frontInkLip.scale.set(1.14, 0.85, 1.0);
  frontInkLip.position.set(0, -0.004, 0.039);
  forearmBone.add(frontInkLip);

  // Flush ~2.8mm crimson piping tucked cleanly into the rear turn-back cuff fold seam (ZERO bulky O-ring overhang!)
  const backFoldPiping = new THREE.Mesh(new THREE.TorusGeometry(0.0414, 0.0014, 8, 24), cuffTrimMat);
  backFoldPiping.scale.set(1.14, 0.85, 1.0);
  backFoldPiping.position.set(0, -0.004, 0.098);
  forearmBone.add(backFoldPiping);

  // Outer-side cuff placket slit + slim crimson piping welt running back along the split
  const placketSlit = new THREE.Mesh(
    new THREE.BoxGeometry(0.0032, 0.0042, 0.060),
    new THREE.MeshBasicMaterial({ color: 0x1e1615 })
  );
  placketSlit.position.set(s * 0.0435, 0.008, 0.068);
  forearmBone.add(placketSlit);

  const placketPiping = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.0032, 0.062), cuffTrimMat);
  placketPiping.position.set(s * 0.0448, 0.010, 0.068);
  forearmBone.add(placketPiping);

  // Prominent 3D beveled pearl/silver chef cuff button with dark comic ink bezel right beside the placket (Refs A & C!)
  const btnGroup = new THREE.Group();
  btnGroup.position.set(s * 0.041, 0.020, 0.064);
  btnGroup.rotation.set(0, 0, -s * 0.52);
  const btnBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0084, 0.0084, 0.0034, 14),
    new THREE.MeshBasicMaterial({ color: 0x1a0e0a })
  );
  const cuffBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.0044, 14), buttonMat);
  cuffBtn.position.y = 0.0008;
  btnGroup.add(btnBezel, cuffBtn);
  forearmBone.add(btnGroup);

  // Organic Draped Linen Upper Sleeve (extends 0.40m capped behind camera so rear stump NEVER shows!)
  const sleeveMesh = new THREE.Mesh(cachedDrapedSleeveGeo!, jacketMat);
  sleeveMesh.rotation.x = Math.PI / 2;
  sleeveMesh.position.set(0, -0.005, 0.098);
  const sleeveInk = new THREE.Mesh(cachedSleeveInkGeo!, inkMat);
  sleeveInk.rotation.x = Math.PI / 2;
  sleeveInk.position.copy(sleeveMesh.position);
  sleeveInk.raycast = () => {};
  forearmBone.add(sleeveMesh, sleeveInk);

  // Tuck forearmBone steeper downward toward bent elbow/ribs (Destiny cheek-weld anchor — eliminates long noodle arms!)
  forearmBone.rotation.set(-0.34, s * 0.22, 0);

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
