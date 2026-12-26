import * as THREE from 'three';
import { createStylizedMaterial } from '../engine/SpiderVerseShader';

// ============================================================================
// Pure-JS Seamless Anatomical Human Chef Hand Sculptor (SDF + Surface Nets)
// Builds ONE continuous watertight organic human hand mesh (wrist -> dorsal
// metacarpals -> fleshy thumb web -> 4 slender arched fingers + opposable thumb)
// with Taubin smoothing, analytical SDF normals, exact UV-aligned comic pen-ink
// knuckle/fingernail/flour illustration texture, and sculpted rolled cotton cuff!
// ============================================================================

type Vec3 = [number, number, number];

interface FingerChain {
  pts: Vec3[];
  radii: number[];
}

// Right-hand anatomical skeleton in local space (-Z = forward toward cookies, +Y = dorsal back of hand, -X = radial/thumb side, +X = ulnar/pinky side)
// Relaxed, gracefully curved fingers (less jazz-hand splay, natural baker's C-arch matching Act 1 concept art!)
const RIGHT_THUMB: FingerChain = {
  pts: [
    [-0.025, -0.004, -0.012],
    [-0.046, -0.007, -0.044],
    [-0.062, -0.014, -0.076],
    [-0.068, -0.024, -0.102],
  ],
  radii: [0.0118, 0.0094, 0.008, 0.0062],
};

const RIGHT_FINGERS: FingerChain[] = [
  // Index: graceful slender baker's arch curving gently inward/downward
  {
    pts: [
      [-0.029, 0.001, -0.074],
      [-0.036, -0.003, -0.118],
      [-0.038, -0.02, -0.146],
      [-0.037, -0.04, -0.163],
    ],
    radii: [0.0078, 0.0068, 0.0059, 0.0047],
  },
  // Middle: longest, gentle parallel arch beside index
  {
    pts: [
      [-0.009, 0.003, -0.079],
      [-0.011, -0.004, -0.128],
      [-0.011, -0.024, -0.157],
      [-0.01, -0.046, -0.173],
    ],
    radii: [0.008, 0.007, 0.0061, 0.0048],
  },
  // Ring: tucked gracefully in natural curl
  {
    pts: [
      [0.011, 0.001, -0.076],
      [0.014, -0.009, -0.119],
      [0.016, -0.03, -0.143],
      [0.016, -0.05, -0.156],
    ],
    radii: [0.0075, 0.0066, 0.0057, 0.0045],
  },
  // Pinky: slender, curled naturally underneath
  {
    pts: [
      [0.029, -0.003, -0.068],
      [0.036, -0.014, -0.102],
      [0.039, -0.032, -0.121],
      [0.039, -0.049, -0.132],
    ],
    radii: [0.0067, 0.0058, 0.005, 0.0041],
  },
];

// Grid bounding box (meters)
const X_MIN = -0.088;
const X_MAX = 0.058;
const Y_MIN = -0.064;
const Y_MAX = 0.032;
const Z_MIN = -0.194;
const Z_MAX = 0.078;

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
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
  const t = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / baLenSq));
  const dx = pax - bax * t;
  const dy = pay - bay * t;
  const dz = paz - baz * t;
  const r = ra + (rb - ra) * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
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

function evalRightHandSdf(x: number, y: number, z: number): number {
  // 1. Tapered oval wrist & lower forearm (z = +0.072 -> 0.002)
  let d = sdEllipsoid(x, y, z, 0.002, -0.005, 0.036, 0.029, 0.0195, 0.048);

  // 2. Sculpted anatomical dorsal metacarpal palm (slightly wider across knuckles, gently arched dorsally!)
  const archY = 0.0025 * (1 - Math.min(1, (x / 0.04) ** 2));
  const palmCenter = sdEllipsoid(x, y - archY, z, 0.0, -0.003, -0.038, 0.041, 0.0155, 0.046);
  d = smin(d, palmCenter, 0.016);

  // Sculpted knuckle ridge across all 4 MCP joints
  const knuckBar = sdTaperedCapsule(x, y, z, -0.029, 0.001, -0.072, 0.029, -0.003, -0.066, 0.0108, 0.0092);
  d = smin(d, knuckBar, 0.012);

  // Fleshy radial thenar pad & sculpted dorsal thumb web bridging smoothly to index base!
  const thenar = sdEllipsoid(x, y, z, -0.024, -0.009, -0.026, 0.021, 0.015, 0.028);
  const thumbWeb = sdTaperedCapsule(x, y, z, -0.027, -0.003, -0.048, -0.047, -0.009, -0.056, 0.0115, 0.0085);
  const webBridge = sdTaperedCapsule(x, y, z, -0.03, -0.002, -0.068, -0.048, -0.008, -0.048, 0.008, 0.0085);
  d = smin(d, thenar, 0.014);
  d = smin(d, thumbWeb, 0.015);
  d = smin(d, webBridge, 0.012);

  // Ulnar hypothenar muscle heel pad on pinky side
  const hypo = sdEllipsoid(x, y, z, 0.025, -0.008, -0.03, 0.015, 0.013, 0.032);
  d = smin(d, hypo, 0.012);

  // 3. Opposable Thumb (continuous 3-segment smooth blend)
  let dThumb = 99;
  for (let i = 0; i < RIGHT_THUMB.pts.length - 1; i++) {
    const a = RIGHT_THUMB.pts[i];
    const b = RIGHT_THUMB.pts[i + 1];
    const seg = sdTaperedCapsule(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], RIGHT_THUMB.radii[i], RIGHT_THUMB.radii[i + 1]);
    dThumb = Math.min(dThumb, seg);
  }
  d = smin(d, dThumb, 0.011);

  // 4. Four Slender Anatomical Fingers (crisp hard-min between adjacent fingers so ZERO webbing/mitten merging, smooth web into palm!)
  let dAllFingers = 99;
  for (let f = 0; f < RIGHT_FINGERS.length; f++) {
    const chain = RIGHT_FINGERS[f];
    let dF = 99;
    for (let i = 0; i < chain.pts.length - 1; i++) {
      const a = chain.pts[i];
      const b = chain.pts[i + 1];
      const seg = sdTaperedCapsule(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], chain.radii[i], chain.radii[i + 1]);
      dF = Math.min(dF, seg);
    }
    dAllFingers = Math.min(dAllFingers, dF);
  }
  d = smin(d, dAllFingers, 0.0052);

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

function extractSurfaceNetsHand(mirrorX: boolean): THREE.BufferGeometry {
  const nx = 54;
  const ny = 32;
  const nz = 76;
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
        vals[vIdx(ix, iy, iz)] = evalRightHandSdf(x, y, z);
      }
    }
  }

  // Allocate 1 Surface Nets vertex per sign-changing cell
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

  // Emit quads across every interior sign-changing grid edge
  const indices: number[] = [];
  const pushQuad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) {
      indices.push(a, d, c, a, c, b);
    } else {
      indices.push(a, b, c, a, c, d);
    }
  };

  // X-aligned edges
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
  // Y-aligned edges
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
  // Z-aligned edges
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

  // 3 Passes of Volume-Preserving Taubin Smoothing (eliminates voxel stair-stepping completely!)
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

  // Analytical SDF Gradient Normals + Exact Planar Dorsal UVs (so painted knuckles, tendons, flour & nails align to the millimeter!)
  const normArr = new Float32Array(vCount * 3);
  const uvArr = new Float32Array(vCount * 2);
  const eps = 0.0014;
  for (let i = 0; i < vCount; i++) {
    const rx = posArr[i * 3];
    const ry = posArr[i * 3 + 1];
    const rz = posArr[i * 3 + 2];

    let gx = evalRightHandSdf(rx + eps, ry, rz) - evalRightHandSdf(rx - eps, ry, rz);
    const gy = evalRightHandSdf(rx, ry + eps, rz) - evalRightHandSdf(rx, ry - eps, rz);
    const gz = evalRightHandSdf(rx, ry, rz + eps) - evalRightHandSdf(rx, ry, rz - eps);
    const invLen = 1 / Math.max(1e-6, Math.hypot(gx, gy, gz));

    if (mirrorX) {
      posArr[i * 3] = -rx;
      gx = -gx;
    }
    normArr[i * 3] = gx * invLen;
    normArr[i * 3 + 1] = gy * invLen;
    normArr[i * 3 + 2] = gz * invLen;

    // Dorsal planar UV mapped directly from right-hand canonical (rx, rz) bounds!
    uvArr[i * 2] = (rx - X_MIN) / (X_MAX - X_MIN);
    uvArr[i * 2 + 1] = 1 - (rz - Z_MIN) / (Z_MAX - Z_MIN);
  }

  // Guarantee 100% outward-facing triangle winding by aligning every triangle face normal with the analytical SDF gradient normal!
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
    const nxSum = normArr[ia * 3] + normArr[ib * 3] + normArr[ic * 3];
    const nySum = normArr[ia * 3 + 1] + normArr[ib * 3 + 1] + normArr[ic * 3 + 1];
    const nzSum = normArr[ia * 3 + 2] + normArr[ib * 3 + 2] + normArr[ic * 3 + 2];
    if (fx * nxSum + fy * nySum + fz * nzSum < 0) {
      indices[i + 1] = ic;
      indices[i + 2] = ib;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

let cachedRightHandGeo: THREE.BufferGeometry | null = null;
let cachedLeftHandGeo: THREE.BufferGeometry | null = null;
let cachedAnatomicalHandTex: THREE.CanvasTexture | null = null;
let cachedComicSleeveTex: THREE.CanvasTexture | null = null;

function toCanvasXY(x: number, z: number, size: number): [number, number] {
  const u = (x - X_MIN) / (X_MAX - X_MIN);
  const v = (z - Z_MIN) / (Z_MAX - Z_MIN);
  return [u * size, v * size];
}

function getAnatomicalHandTex(): THREE.CanvasTexture {
  if (cachedAnatomicalHandTex) return cachedAnatomicalHandTex;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  // 1. Graphic-novel illustrated human skin base (warm sunlit peach top-outer -> rich warm terracotta-umber shadow flank!)
  const bg = ctx.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0.0, '#dcb092');
  bg.addColorStop(0.48, '#cc9576');
  bg.addColorStop(0.84, '#ad7458');
  bg.addColorStop(1.0, '#8e5943');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Warm rose-terracotta tone across knuckles & finger tips
  const [kx, ky] = toCanvasXY(0.0, -0.072, S);
  const rosy = ctx.createRadialGradient(kx, ky, 14, kx, ky, 148);
  rosy.addColorStop(0, 'rgba(186, 98, 78, 0.22)');
  rosy.addColorStop(1, 'rgba(186, 98, 78, 0)');
  ctx.fillStyle = rosy;
  ctx.fillRect(0, 0, S, S);

  // 2. Subtle anatomical ulnar/palm shadow plane (smooth painted skin — zero straight scratch lines!)
  const [palmCx, palmCy] = toCanvasXY(0.022, -0.028, S);
  const ulnarShade = ctx.createRadialGradient(palmCx, palmCy, 14, palmCx, palmCy, 136);
  ulnarShade.addColorStop(0, 'rgba(124, 62, 42, 0.2)');
  ulnarShade.addColorStop(1, 'rgba(124, 62, 42, 0)');
  ctx.fillStyle = ulnarShade;
  ctx.fillRect(0, 0, S, S);

  // Subtle hand-inked wrist bone & dorsal tendon ticks (graphic-novel pen accent like Act 1 concept art!)
  const [wrx, wry] = toCanvasXY(-0.004, 0.008, S);
  ctx.strokeStyle = 'rgba(72, 34, 22, 0.38)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(wrx - 16, wry + 6);
  ctx.quadraticCurveTo(wrx, wry + 11, wrx + 18, wry + 5);
  ctx.stroke();

  // 3. Crisp comic pen-ink knuckle wrinkle strokes right at every PIP & DIP joint + thumb IP + wrist crease!
  const drawKnuckleCrease = (x: number, z: number, widthPx: number, angle = 0) => {
    const [px, py] = toCanvasXY(x, z, S);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(62, 26, 16, 0.62)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-widthPx * 0.52, -2);
    ctx.quadraticCurveTo(0, -4.5, widthPx * 0.52, -2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(72, 30, 18, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-widthPx * 0.36, 2.5);
    ctx.quadraticCurveTo(0, 4.5, widthPx * 0.36, 2.5);
    ctx.stroke();
    ctx.restore();
  };
  for (const chain of RIGHT_FINGERS) {
    drawKnuckleCrease(chain.pts[1][0], chain.pts[1][2], 14);
    drawKnuckleCrease(chain.pts[2][0], chain.pts[2][2], 11);
  }
  drawKnuckleCrease(RIGHT_THUMB.pts[2][0], RIGHT_THUMB.pts[2][2], 14, -0.48);

  // Subtle dorsal thumb-web comic pen-ink contour & wrist tendon tick
  const [twx0, twy0] = toCanvasXY(-0.032, -0.064, S);
  const [twx1, twy1] = toCanvasXY(-0.048, -0.044, S);
  ctx.strokeStyle = 'rgba(54, 22, 14, 0.52)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(twx0, twy0);
  ctx.quadraticCurveTo(twx0 - 9, (twy0 + twy1) * 0.5, twx1, twy1);
  ctx.stroke();

  // 4. Clean anatomical painted fingernails right at the exact 5 fingertip locations!
  const drawNail = (tip: Vec3, prev: Vec3, w: number, h: number) => {
    const nx = tip[0] * 0.72 + prev[0] * 0.28;
    const nz = tip[2] * 0.72 + prev[2] * 0.28;
    const [px, py] = toCanvasXY(nx, nz, S);
    const ang = Math.atan2(tip[0] - prev[0], -(tip[2] - prev[2]));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = '#efc9b4';
    ctx.beginPath();
    ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 32, 20, 0.56)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  };
  for (const chain of RIGHT_FINGERS) {
    drawNail(chain.pts[3], chain.pts[2], 7.0, 10.0);
  }
  drawNail(RIGHT_THUMB.pts[3], RIGHT_THUMB.pts[2], 9.0, 11.0);

  // 5. Dry-brushed matte baker's flour chalk streaks along dorsal knuckle ridge & thumb web (NO shiny oval blobs!)
  const [flx, fly] = toCanvasXY(-0.018, -0.048, S);
  ctx.save();
  ctx.translate(flx, fly);
  ctx.rotate(-0.55);
  for (let i = 0; i < 42; i++) {
    const sx = ((i * 23) % 92) - 46;
    const sy = ((i * 17) % 64) - 32;
    const len = 18 + (i % 5) * 9;
    const w = 1.6 + (i % 3) * 1.1;
    const alpha = 0.08 + (i % 4) * 0.045;
    ctx.strokeStyle = `rgba(244, 238, 228, ${alpha})`;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + len * 0.5, sy + ((i % 2) ? 4 : -4), sx + len, sy + ((i % 3) - 1) * 3);
    ctx.stroke();
  }
  ctx.restore();

  cachedAnatomicalHandTex = new THREE.CanvasTexture(c);
  cachedAnatomicalHandTex.colorSpace = THREE.SRGBColorSpace;
  cachedAnatomicalHandTex.anisotropy = 8;
  return cachedAnatomicalHandTex;
}

function getComicSleeveTex(): THREE.CanvasTexture {
  if (cachedComicSleeveTex) return cachedComicSleeveTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#f4efe4');
  g.addColorStop(0.45, '#e5dfd3');
  g.addColorStop(0.78, '#cbc7c2');
  g.addColorStop(1.0, '#a2a5af');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp asymmetrical graphic-novel cloth folds (V-shaped angular origami crease wedges — ZERO parallel tube stripes!)
  const wedges: [number, number, number, number, number, number][] = [
    [40, 28, 210, 145, 92, 225],
    [290, 60, 465, 190, 340, 280],
    [18, 255, 195, 365, 80, 470],
    [260, 295, 480, 410, 330, 495],
  ];
  for (const [x0, y0, x1, y1, x2, y2] of wedges) {
    ctx.fillStyle = 'rgba(122, 126, 140, 0.22)';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(24, 17, 14, 0.72)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(28, 20, 16, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  cachedComicSleeveTex = new THREE.CanvasTexture(c);
  cachedComicSleeveTex.colorSpace = THREE.SRGBColorSpace;
  return cachedComicSleeveTex;
}

/**
 * Adds a clean normal-extruded single-piece ink outline (uniform thickness along analytical normals,
 * zero pinching or internal seam rings!).
 */
function createNormalExtrudedInkMesh(geo: THREE.BufferGeometry, thicknessMeters: number, color = 0x160c08): THREE.Mesh {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const outPos = new Float32Array(pos.array.length);
  for (let i = 0; i < pos.count; i++) {
    outPos[i * 3] = pos.getX(i) + norm.getX(i) * thicknessMeters;
    outPos[i * 3 + 1] = pos.getY(i) + norm.getY(i) * thicknessMeters;
    outPos[i * 3 + 2] = pos.getZ(i) + norm.getZ(i) * thicknessMeters;
  }
  const outGeo = new THREE.BufferGeometry();
  outGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  if (geo.index) outGeo.setIndex(geo.index);
  const outMat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  const m = new THREE.Mesh(outGeo, outMat);
  m.raycast = () => {};
  return m;
}

function buildOneSculptedHand(side: 'left' | 'right'): THREE.Group {
  const isLeft = side === 'left';
  if (!cachedRightHandGeo) cachedRightHandGeo = extractSurfaceNetsHand(false);
  if (!cachedLeftHandGeo) cachedLeftHandGeo = extractSurfaceNetsHand(true);
  const handGeo = isLeft ? cachedLeftHandGeo : cachedRightHandGeo;

  const skinMat = createStylizedMaterial({
    color: 0xffffff,
    map: getAnatomicalHandTex(),
    roughness: 0.98,
    metalness: 0.0,
    rimColor: 0xd9c7b6,
    rimStrength: 0.04,
    halftoneStrength: 0.22,
    sssColor: 0xc27056,
    sssStrength: 0.05,
  });
  skinMat.envMapIntensity = 0.02;

  const sleeveMat = createStylizedMaterial({
    color: 0xffffff,
    map: getComicSleeveTex(),
    roughness: 0.84,
    metalness: 0.0,
    rimColor: 0xfff6e8,
    rimStrength: 0.12,
    halftoneStrength: 0.14,
  });
  sleeveMat.envMapIntensity = 0.14;

  const g = new THREE.Group();

  // 1. Single-Piece Seamless Sculpted Organic Human Hand + Razor-Fine Pen-Ink Silhouette (0.00075m = delicate ~1.2px ink pen!)
  const handMesh = new THREE.Mesh(handGeo, skinMat);
  const handInk = createNormalExtrudedInkMesh(handGeo, 0.00075, 0x1a100c);
  g.add(handMesh, handInk);

  // 2. Sculpted Angular Rolled White Cotton Chef Coat Cuff & Forearm Sleeve (z = +0.025 -> +0.22)
  const cuffPts = [
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.053, 0.007),
    new THREE.Vector2(0.058, 0.026),
    new THREE.Vector2(0.052, 0.044),
    new THREE.Vector2(0.062, 0.064),
    new THREE.Vector2(0.066, 0.118),
    new THREE.Vector2(0.074, 0.182),
    new THREE.Vector2(0.001, 0.188),
  ];
  const cuffGeo = new THREE.LatheGeometry(cuffPts, 24);
  const cp = cuffGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const vx = cp.getX(i);
    const vy = cp.getY(i);
    const vz = cp.getZ(i);
    const th = Math.atan2(vz, vx);
    const fold = 1 + Math.sin(th * 3 + vy * 26) * 0.095 + Math.cos(th * 5 - vy * 14) * 0.04;
    cp.setX(i, vx * fold * 1.15);
    cp.setZ(i, vz * fold * 0.82);
  }
  cuffGeo.computeVertexNormals();

  const sleeveGroup = new THREE.Group();
  sleeveGroup.position.set(isLeft ? -0.002 : 0.002, -0.006, 0.028);
  sleeveGroup.rotation.set(-0.14, isLeft ? -0.1 : 0.1, 0);

  const sleeveMesh = new THREE.Mesh(cuffGeo, sleeveMat);
  sleeveMesh.rotation.x = Math.PI / 2;
  const sleeveInk = createNormalExtrudedInkMesh(cuffGeo, 0.001, 0x1a100c);
  sleeveInk.rotation.x = Math.PI / 2;

  // Dark shadowed interior opening inside rolled chef cuff around wrist!
  const cuffHole = new THREE.Mesh(
    new THREE.RingGeometry(0.028, 0.052, 20),
    new THREE.MeshBasicMaterial({ color: 0x221916, side: THREE.DoubleSide })
  );
  cuffHole.scale.set(1.15, 0.82, 1.0);
  cuffHole.position.set(0, 0, 0.004);

  // Crimson chef coat cuff trim band + brushed silver cuff snap button (matches Muse Video 2 & NB3 keyframes!)
  const trimMat = createStylizedMaterial({ color: 0xb8242c, roughness: 0.72, metalness: 0.0, rimColor: 0xe68888, rimStrength: 0.1 });
  const cuffTrim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0036, 7, 22), trimMat);
  cuffTrim.scale.set(1.15, 0.82, 1.0);
  cuffTrim.position.set(0, 0, 0.011);

  const btnMat = createStylizedMaterial({ color: 0xd8dee6, roughness: 0.28, metalness: 0.45, rimColor: 0xffffff, rimStrength: 0.2 });
  const cuffBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0068, 0.004, 12), btnMat);
  cuffBtn.rotation.z = Math.PI / 2;
  cuffBtn.position.set(isLeft ? -0.059 : 0.059, 0.006, 0.036);

  sleeveGroup.add(sleeveMesh, sleeveInk, cuffHole, cuffTrim, cuffBtn);
  g.add(sleeveGroup);

  return g;
}

export function prewarmSculptedHandTextures(renderer: THREE.WebGLRenderer): void {
  renderer.initTexture(getAnatomicalHandTex());
  renderer.initTexture(getComicSleeveTex());
}

export interface BareChefHandsRig {
  root: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftBasePos: THREE.Vector3;
  rightBasePos: THREE.Vector3;
  leftBaseRot: THREE.Euler;
  rightBaseRot: THREE.Euler;
}

/**
 * Builds the Act 1 Bakery seamless sculpted anatomical chef hands pair
 * with exposed left/right pivots for breathing, sprint arm-pump, interact reach/grab,
 * and baker flour-dust clap/rub flourish animations.
 */
export function createSeamlessBareChefHandsRig(): BareChefHandsRig {
  const root = new THREE.Group();

  const leftHand = buildOneSculptedHand('left');
  const leftBasePos = new THREE.Vector3(-0.17, -0.14, -0.266);
  const leftBaseRot = new THREE.Euler(0.29, -0.44, 0.24, 'XYZ');
  leftHand.position.copy(leftBasePos);
  leftHand.rotation.copy(leftBaseRot);
  leftHand.scale.setScalar(1.08);

  const rightHand = buildOneSculptedHand('right');
  const rightBasePos = new THREE.Vector3(0.18, -0.146, -0.263);
  const rightBaseRot = new THREE.Euler(0.26, 0.42, -0.26, 'XYZ');
  rightHand.position.copy(rightBasePos);
  rightHand.rotation.copy(rightBaseRot);
  rightHand.scale.setScalar(1.08);

  root.add(leftHand, rightHand);
  return { root, leftHand, rightHand, leftBasePos, rightBasePos, leftBaseRot, rightBaseRot };
}

export function createSeamlessBareChefHands(): THREE.Group {
  return createSeamlessBareChefHandsRig().root;
}
