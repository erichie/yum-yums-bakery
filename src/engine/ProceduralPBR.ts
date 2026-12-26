import * as THREE from 'three';

export interface ProceduralPBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

// --- Deterministic Fast 2D Procedural Noise (Value FBM + Voronoi Cellular) ---

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function tileableValueNoise(x: number, y: number, period: number, seed = 1): number {
  const gx = ((x % period) + period) % period;
  const gy = ((y % period) + period) % period;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const ix1 = (ix + 1) % period;
  const iy1 = (iy + 1) % period;

  const a = hash2(ix, iy, seed);
  const b = hash2(ix1, iy, seed);
  const c = hash2(ix, iy1, seed);
  const d = hash2(ix1, iy1, seed);

  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

export function tileableFbm(u: number, v: number, basePeriod = 8, octaves = 4, seed = 1): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += tileableValueNoise(u * period, v * period, period, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

export function tileableVoronoi(u: number, v: number, cells = 6, seed = 7): number {
  const gx = u * cells;
  const gy = v * cells;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let minD = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = (((ix + dx) % cells) + cells) % cells;
      const cy = (((iy + dy) % cells) + cells) % cells;
      const px = ix + dx + hash2(cx, cy, seed);
      const py = iy + dy + hash2(cx, cy, seed + 31);
      const dist = Math.hypot(gx - px, gy - py);
      if (dist < minD) minD = dist;
    }
  }
  return Math.min(1, minD);
}

/**
 * Bakes a true Tangent-Space Normal Map (RGB) + Roughness Map from a grayscale heightfield + roughness array.
 */
function bakeNormalAndRoughness(
  size: number,
  heightField: Float32Array,
  roughField: Float32Array,
  strength: number,
  repeatX: number,
  repeatY: number
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const sampleH = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightField[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Sobel gradient for crisp tangent-space normal
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;

      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const rv = Math.max(0, Math.min(255, Math.round(roughField[y * size + x] * 255)));
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 8;

  return { normalMap, roughnessMap };
}

const pbrCache = new Map<string, ProceduralPBRSet>();

/**
 * Generates cached paired Albedo (with baked crevice AO + procedural noise) + Tangent-Space Normal Map + Roughness Map
 */
function buildPBRSet(
  key: string,
  size: number,
  repeatX: number,
  repeatY: number,
  normalStrength: number,
  pixelFn: (
    u: number,
    v: number,
    x: number,
    y: number
  ) => { r: number; g: number; b: number; h: number; rough: number; ao?: number }
): ProceduralPBRSet {
  const fullKey = `${key}:${repeatX}x${repeatY}`;
  const cached = pbrCache.get(fullKey);
  if (cached) return cached;

  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const p = pixelFn(u, v, x, y);
      const ao = p.ao ?? 1.0;
      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.max(0, Math.min(255, Math.round(p.r * ao)));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(p.g * ao)));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(p.b * ao)));
      cImg.data[idx + 3] = 255;

      heightField[y * size + x] = p.h;
      roughField[y * size + x] = p.rough;
    }
  }
  cCtx.putImageData(cImg, 0, 0);

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const { normalMap, roughnessMap } = bakeNormalAndRoughness(
    size,
    heightField,
    roughField,
    normalStrength,
    repeatX,
    repeatY
  );

  const set: ProceduralPBRSet = { map, normalMap, roughnessMap };
  pbrCache.set(fullKey, set);
  return set;
}

export const ProceduralPBR = {
  bakeryTile(rx = 7, ry = 6): ProceduralPBRSet {
    return buildPBRSet('pbr_bakeryTile', 256, rx, ry, 2.2, (u, v) => {
      const cu = (u * 2) % 1;
      const cv = (v * 2) % 1;
      const check = (Math.floor(u * 2) + Math.floor(v * 2)) % 2 === 0;
      const edgeDist = Math.min(cu, 1 - cu, cv, 1 - cv);
      const grout = edgeDist < 0.036;
      const bevel = Math.min(1, Math.max(0, (edgeDist - 0.036) / 0.055));

      const fbm = tileableFbm(u, v, 8, 3, 11);
      const flour = tileableFbm(u, v, 4, 3, 29);
      const flourMask = Math.max(0, (flour - 0.62) * 2.2);

      if (grout) {
        return { r: 34, g: 26, b: 24, h: 0.1 + fbm * 0.06, rough: 0.94, ao: 0.58 };
      }

      const baseR = check ? 142 : 210;
      const baseG = check ? 54 : 188;
      const baseB = check ? 44 : 154;
      const noiseTint = 0.88 + fbm * 0.18;

      const r = baseR * noiseTint * (1 - flourMask * 0.3) + 240 * flourMask * 0.3;
      const g = baseG * noiseTint * (1 - flourMask * 0.3) + 230 * flourMask * 0.3;
      const b = baseB * noiseTint * (1 - flourMask * 0.3) + 210 * flourMask * 0.3;

      // Glossy worn ceramic tile faces (rough ~0.18..0.34) catching warm oven + cool twilight reflections!
      const rough = Math.min(0.88, 0.17 + (1 - bevel) * 0.24 + flourMask * 0.58 + fbm * 0.14);
      const h = 0.72 + bevel * 0.24 + fbm * 0.04;
      const ao = 0.82 + bevel * 0.18;
      return { r, g, b, h, rough, ao };
    });
  },

  brickWall(rx = 4, ry = 2): ProceduralPBRSet {
    return buildPBRSet('pbr_brickWall', 256, rx, ry, 3.2, (u, v) => {
      const rows = 8;
      const cols = 4;
      const row = Math.floor(v * rows);
      const offset = (row % 2) * 0.5;
      const bu = (u * cols + offset) % 1;
      const bv = (v * rows) % 1;
      const mortar = bu < 0.055 || bu > 0.945 || bv < 0.1 || bv > 0.9;
      const n = tileableFbm(u, v, 12, 4, 41);
      const cell = tileableVoronoi(u, v, 10, 53);

      if (mortar) {
        return { r: 44, g: 34, b: 30, h: 0.12 + n * 0.12, rough: 0.96, ao: 0.55 };
      }
      const shade = 0.76 + hash2(Math.floor(u * cols + offset) % cols, row, 7) * 0.34;
      const edge = Math.min((bu - 0.055) / 0.08, (0.945 - bu) / 0.08, (bv - 0.1) / 0.12, (0.9 - bv) / 0.12, 1);
      const h = 0.58 + edge * 0.28 + n * 0.12 + cell * 0.06;
      return {
        r: 148 * shade * (0.88 + n * 0.22),
        g: 64 * shade * (0.88 + n * 0.22),
        b: 46 * shade * (0.88 + n * 0.22),
        h,
        rough: 0.74 + n * 0.18,
        ao: 0.74 + edge * 0.26,
      };
    });
  },

  woodCounter(rx = 3, ry = 1): ProceduralPBRSet {
    return buildPBRSet('pbr_woodCounter', 256, rx, ry, 2.0, (u, v) => {
      const planks = 6;
      const pv = (v * planks) % 1;
      const plankIdx = Math.floor(v * planks);
      const seam = pv < 0.045 || pv > 0.955;
      // Stretched directional FBM for realistic butcher-block wood fibers!
      const grain = tileableFbm(u * 0.4 + plankIdx * 0.37, v * 3.5, 8, 4, 67);
      const ring = Math.sin((v * 26 + grain * 5.2) * Math.PI) * 0.5 + 0.5;
      const tone = 0.88 + hash2(plankIdx, 1, 9) * 0.22;

      if (seam) {
        return { r: 66, g: 38, b: 20, h: 0.2, rough: 0.92, ao: 0.68 };
      }
      return {
        r: (172 + ring * 26) * tone,
        g: (112 + ring * 18) * tone,
        b: (62 + ring * 12) * tone,
        h: 0.65 + ring * 0.22 + grain * 0.12,
        rough: 0.36 + (1 - ring) * 0.26 + grain * 0.12,
        ao: 0.9 + Math.min(pv, 1 - pv) * 0.6,
      };
    });
  },

  bakeryWallpaper(rx = 5, ry = 2): ProceduralPBRSet {
    return buildPBRSet('pbr_bakeryWall', 256, rx, ry, 2.0, (u, v) => {
      // Cozy warm aged bakery brick-plaster upper wall + dark walnut wood paneling wainscoting (concept-matched!)
      const plaster = tileableFbm(u, v, 8, 4, 83);
      if (v > 0.64) {
        // Warm dark walnut wainscoting paneling along lower wall
        const panelU = (u * 4) % 1;
        const recess = panelU > 0.12 && panelU < 0.88 && v > 0.7 && v < 0.94;
        const rail = Math.abs(v - 0.65) < 0.025;
        const grain = tileableFbm(u * 2.5, v * 0.6, 8, 3, 97);
        const shade = rail ? 1.18 : recess ? 0.78 : 0.96;
        return {
          r: (74 + grain * 18) * shade,
          g: (46 + grain * 12) * shade,
          b: (30 + grain * 8) * shade,
          h: rail ? 0.9 : recess ? 0.38 : 0.68,
          rough: 0.42 + grain * 0.22,
          ao: recess ? 0.76 : 0.95,
        };
      }
      // Upper cozy warm aged plaster & subtle muted vintage stripe
      const stripe = Math.floor(u * 6) % 2 === 0;
      const baseR = stripe ? 132 : 122;
      const baseG = stripe ? 98 : 88;
      const baseB = stripe ? 74 : 66;
      return {
        r: baseR * (0.88 + plaster * 0.2),
        g: baseG * (0.88 + plaster * 0.2),
        b: baseB * (0.88 + plaster * 0.2),
        h: 0.48 + plaster * 0.32,
        rough: 0.78 + plaster * 0.18,
        ao: 0.88 + plaster * 0.12,
      };
    });
  },

  alienHull(rx = 4, ry = 2): ProceduralPBRSet {
    return buildPBRSet('pbr_alienHull', 256, rx, ry, 3.6, (u, v) => {
      // Gritty Prey/Dead Space industrial gunmetal slate bulkheads — weathered seams, rivets, vents, oil grime!
      const seamX = u < 0.028 || u > 0.972 || (v > 0.48 && Math.abs(u - 0.5) < 0.022);
      const seamY = v < 0.028 || v > 0.972 || Math.abs(v - 0.48) < 0.026;
      const inVent = u > 0.14 && u < 0.40 && v > 0.16 && v < 0.34 && Math.floor(u * 34) % 2 === 0;
      const rivet =
        ((Math.abs(u - 0.07) < 0.016 || Math.abs(u - 0.93) < 0.016) &&
          (Math.abs(v - 0.07) < 0.016 || Math.abs(v - 0.42) < 0.016 || Math.abs(v - 0.54) < 0.016 || Math.abs(v - 0.93) < 0.016));
      const fbm = tileableFbm(u, v, 10, 4, 101);
      const scratch = tileableFbm(u * 2.5, v * 0.45, 12, 3, 127);

      if (seamX || seamY) {
        return { r: 14, g: 17, b: 22, h: 0.06, rough: 0.92, ao: 0.48 };
      }
      if (inVent) {
        return { r: 10, g: 13, b: 18, h: 0.14, rough: 0.9, ao: 0.54 };
      }
      if (rivet) {
        return { r: 66, g: 76, b: 88, h: 0.94, rough: 0.24, ao: 1.0 };
      }

      const dSeam = Math.min(u, 1 - u, v, 1 - v, Math.abs(v - 0.48));
      const bevel = Math.min(1, dSeam / 0.065);
      const grime = Math.max(0, 1 - bevel);
      // Warm oil/rust edge grime contrasting with cool gunmetal slate panel centers (exact concept art match!)
      const rustMask = Math.max(0, grime * 0.7 + (fbm - 0.58) * 0.9);

      const baseR = (38 + fbm * 18 + scratch * 12) * (0.86 + bevel * 0.18);
      const baseG = (46 + fbm * 20 + scratch * 12) * (0.86 + bevel * 0.18);
      const baseB = (56 + fbm * 22 + scratch * 14) * (0.86 + bevel * 0.18);

      return {
        r: baseR * (1 - rustMask * 0.3) + 52 * rustMask * 0.3,
        g: baseG * (1 - rustMask * 0.35) + 38 * rustMask * 0.35,
        b: baseB * (1 - rustMask * 0.45) + 30 * rustMask * 0.45,
        h: 0.62 + bevel * 0.28 + scratch * 0.09,
        rough: 0.28 + grime * 0.46 + fbm * 0.2,
        ao: 0.68 + bevel * 0.32,
      };
    });
  },

  alienFloor(rx = 6, ry = 6): ProceduralPBRSet {
    return buildPBRSet('pbr_alienFloor', 256, rx, ry, 3.2, (u, v) => {
      // Dark industrial steel deck grating (concept-matched: deep charcoal-slate slots + wet brushed steel bars!)
      const border = u < 0.04 || u > 0.96 || v < 0.04 || v > 0.96;
      const cellU = (u * 6) % 1;
      const cellV = (v * 8) % 1;
      const isHole = !border && cellU > 0.22 && cellU < 0.78 && cellV > 0.22 && cellV < 0.78;
      const fbm = tileableFbm(u, v, 10, 3, 149);
      const wetPatch = tileableFbm(u, v, 4, 3, 173);

      if (border) {
        return { r: 16, g: 20, b: 26, h: 0.22, rough: 0.86, ao: 0.56 };
      }
      if (isHole) {
        return {
          r: 8 + fbm * 6,
          g: 11 + fbm * 7,
          b: 15 + fbm * 9,
          h: 0.12,
          rough: 0.92,
          ao: 0.45,
        };
      }
      // Brushed gunmetal steel grating bars catching crisp wet specular reflections!
      const wet = wetPatch > 0.56 ? 0.14 : 0.34;
      return {
        r: 38 + fbm * 18,
        g: 46 + fbm * 20,
        b: 56 + fbm * 22,
        h: 0.84 + fbm * 0.1,
        rough: wet + fbm * 0.14,
        ao: 0.92,
      };
    });
  },

  alienChitin(rx = 2, ry = 2): ProceduralPBRSet {
    return buildPBRSet('pbr_alienChitin', 128, rx, ry, 2.8, (u, v) => {
      const vor = tileableVoronoi(u, v, 8, 211);
      const fbm = tileableFbm(u, v, 8, 3, 223);
      return {
        r: 215 + vor * 35,
        g: 215 + vor * 35,
        b: 225 + vor * 30,
        h: 0.35 + vor * 0.52 + fbm * 0.13,
        rough: 0.22 + (1 - vor) * 0.52,
        ao: 0.72 + vor * 0.28,
      };
    });
  },

  hazardStripePbr(rx = 4, ry = 1): ProceduralPBRSet {
    return buildPBRSet('pbr_hazardStripe', 256, rx, ry, 2.4, (u, v) => {
      const diag = (((u * 2 + v * 2) % 1) + 1) % 1;
      const isYellow = diag < 0.5;
      const edge = Math.min(diag, Math.abs(diag - 0.5), 1 - diag);
      const paintChip = tileableFbm(u * 2, v * 2, 10, 4, 241);
      const scuff = paintChip > 0.68 ? (paintChip - 0.68) * 3.0 : 0;
      const fbm = tileableFbm(u, v, 8, 3, 251);

      if (scuff > 0.35) {
        return {
          r: 68 + fbm * 22,
          g: 72 + fbm * 22,
          b: 84 + fbm * 24,
          h: 0.22 + fbm * 0.12,
          rough: 0.32 + fbm * 0.2,
          ao: 0.75,
        };
      }

      const r = isYellow ? 236 - fbm * 28 : 26 + fbm * 14;
      const g = isYellow ? 172 - fbm * 24 : 25 + fbm * 14;
      const b = isYellow ? 38 - fbm * 12 : 36 + fbm * 18;
      const bevel = Math.min(1, edge / 0.04);
      return {
        r,
        g,
        b,
        h: (isYellow ? 0.64 : 0.48) + bevel * 0.12 + fbm * 0.08,
        rough: (isYellow ? 0.44 : 0.62) + fbm * 0.18,
        ao: 0.8 + bevel * 0.2,
      };
    });
  },

  hydroBarkPbr(rx = 2, ry = 2): ProceduralPBRSet {
    return buildPBRSet('pbr_hydroBark', 256, rx, ry, 3.0, (u, v) => {
      const warp = tileableFbm(u, v, 6, 3, 263) * 0.18;
      const ridge = Math.sin((u + warp) * Math.PI * 12) * 0.5 + 0.5;
      const vor = tileableVoronoi(u, v, 5, 277);
      const spore = Math.max(0, 1 - vor * 3.1);
      const fbm = tileableFbm(u, v, 10, 3, 283);

      if (spore > 0.25) {
        return {
          r: 68 + spore * 86,
          g: 225 + spore * 30,
          b: 158 + spore * 45,
          h: 0.72 + spore * 0.24,
          rough: 0.18 + (1 - spore) * 0.2,
          ao: 1.0,
        };
      }

      return {
        r: 42 + ridge * 34 + fbm * 16,
        g: 34 + ridge * 46 + fbm * 18,
        b: 70 + ridge * 38 + fbm * 22,
        h: 0.26 + ridge * 0.48 + fbm * 0.1,
        rough: 0.56 + (1 - ridge) * 0.28,
        ao: 0.68 + ridge * 0.32,
      };
    });
  },

  copperPbr(rx = 2, ry = 2): ProceduralPBRSet {
    return buildPBRSet('pbr_copper', 256, rx, ry, 2.2, (u, v) => {
      const vor = tileableVoronoi(u, v, 12, 307);
      const fbm = tileableFbm(u, v, 10, 3, 313);
      const dimple = Math.min(1, vor * 1.45);
      return {
        r: 198 + dimple * 34 + fbm * 12,
        g: 108 + dimple * 26 + fbm * 10,
        b: 62 + dimple * 18 + fbm * 8,
        h: 0.34 + dimple * 0.52 + fbm * 0.08,
        rough: 0.18 + (1 - dimple) * 0.22 + fbm * 0.08,
        ao: 0.78 + dimple * 0.22,
      };
    });
  },

  freezerTilePbr(rx = 4, ry = 4): ProceduralPBRSet {
    return buildPBRSet('pbr_freezerTile', 256, rx, ry, 2.8, (u, v) => {
      const vor = tileableVoronoi(u, v, 7, 331);
      const fbm = tileableFbm(u, v, 10, 4, 347);
      const crack = vor > 0.42 ? Math.min(1, (vor - 0.42) * 5.2) : 0;
      const border = u < 0.035 || u > 0.965 || v < 0.035 || v > 0.965;

      if (border) {
        return { r: 24, g: 58, b: 86, h: 0.15, rough: 0.58, ao: 0.65 };
      }

      return {
        r: 48 + crack * 115 + fbm * 22,
        g: 132 + crack * 98 + fbm * 24,
        b: 186 + crack * 62 + fbm * 18,
        h: 0.58 + crack * 0.34 + fbm * 0.08,
        rough: 0.14 + (1 - crack) * 0.22 + fbm * 0.12,
        ao: 0.78 + crack * 0.22,
      };
    });
  },
};
