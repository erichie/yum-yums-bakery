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
  let gx = x % period;
  if (gx < 0) gx += period;
  let gy = y % period;
  if (gy < 0) gy += period;
  const ix = gx | 0;
  const iy = gy | 0;
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const ix1 = ix + 1 >= period ? 0 : ix + 1;
  const iy1 = iy + 1 >= period ? 0 : iy + 1;

  const a = hash2(ix, iy, seed);
  const b = hash2(ix1, iy, seed);
  const c = hash2(ix, iy1, seed);
  const d = hash2(ix1, iy1, seed);

  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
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
function bakeNormalAndRoughnessCanvases(
  size: number,
  heightField: Float32Array,
  roughField: Float32Array,
  strength: number
): { nCanvas: HTMLCanvasElement; rCanvas: HTMLCanvasElement } {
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

  const mask = size - 1;
  const isPow2 = (size & mask) === 0;
  const wrap = (v: number) => (isPow2 ? v & mask : ((v % size) + size) % size);

  for (let y = 0; y < size; y++) {
    const ym = wrap(y - 1) * size;
    const y0 = y * size;
    const yp = wrap(y + 1) * size;
    for (let x = 0; x < size; x++) {
      const xm = wrap(x - 1);
      const xp = wrap(x + 1);
      const tl = heightField[ym + xm];
      const t = heightField[ym + x];
      const tr = heightField[ym + xp];
      const l = heightField[y0 + xm];
      const r = heightField[y0 + xp];
      const bl = heightField[yp + xm];
      const b = heightField[yp + x];
      const br = heightField[yp + xp];

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;

      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1.0);
      const nx = -dX * invLen;
      const ny = -dY * invLen;
      const nz = invLen;

      const idx = (y0 + x) * 4;
      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const rv = Math.max(0, Math.min(255, Math.round(roughField[y0 + x] * 255)));
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return { nCanvas, rCanvas };
}

export interface DerivedPBRMaps {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const derivedPbrCache = new Map<string, DerivedPBRMaps>();

/**
 * Derives & caches paired Tangent-Space Normal Map + Roughness Map directly from any existing
 * 2D procedural CanvasTexture (weapons, enemy armor/mitts/chitin, hero props) in ~1ms once at boot!
 * Zero extra draw calls, strictly sharedCached so chapter switches have texDelta = 0.
 */
export function derivePBRMapsFromCanvas(
  key: string,
  sourceCanvas: HTMLCanvasElement,
  opts: {
    normalStrength?: number;
    baseRoughness?: number;
    roughnessSpread?: number;
    invertHeight?: boolean;
    invertRoughness?: boolean;
    repeatX?: number;
    repeatY?: number;
    downsample?: number;
  } = {}
): DerivedPBRMaps {
  const rx = opts.repeatX ?? 1;
  const ry = opts.repeatY ?? 1;
  const fullKey = `${key}:${rx}x${ry}`;
  const cached = derivedPbrCache.get(fullKey);
  if (cached) return cached;

  const scale = opts.downsample ?? 1;
  const w = Math.max(64, Math.floor(sourceCanvas.width / scale));
  const h = Math.max(64, Math.floor(sourceCanvas.height / scale));

  // Read pixel luminance from source canvas (resampling cleanly if downsampled)
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width = w;
  tmpCanvas.height = h;
  const tmpCtx = tmpCanvas.getContext('2d')!;
  tmpCtx.drawImage(sourceCanvas, 0, 0, w, h);
  const srcData = tmpCtx.getImageData(0, 0, w, h).data;

  const heightField = new Float32Array(w * h);
  const roughField = new Float32Array(w * h);
  const baseR = opts.baseRoughness ?? 0.44;
  const spread = opts.roughnessSpread ?? 0.28;
  const invH = opts.invertHeight ?? false;
  const invR = opts.invertRoughness ?? false;

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const lum = (srcData[p] * 0.299 + srcData[p + 1] * 0.587 + srcData[p + 2] * 0.114) / 255;
    const hVal = invH ? 1.0 - lum : lum;
    heightField[i] = hVal;
    // Darker recessed crevices/scratches get rougher; brighter raised highlights catch cleaner specular!
    const rSignal = invR ? hVal : 1.0 - hVal;
    roughField[i] = Math.max(0.08, Math.min(0.96, baseR + (rSignal - 0.5) * spread));
  }

  // Non-square safe Sobel normal + roughness baker
  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(w, h);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(w, h);

  const strength = opts.normalStrength ?? 2.2;
  const wrapX = (x: number) => ((x % w) + w) % w;
  const wrapY = (y: number) => ((y % h) + h) % h;

  for (let y = 0; y < h; y++) {
    const ym = wrapY(y - 1) * w;
    const y0 = y * w;
    const yp = wrapY(y + 1) * w;
    for (let x = 0; x < w; x++) {
      const xm = wrapX(x - 1);
      const xp = wrapX(x + 1);
      const tl = heightField[ym + xm];
      const t = heightField[ym + x];
      const tr = heightField[ym + xp];
      const l = heightField[y0 + xm];
      const r = heightField[y0 + xp];
      const bl = heightField[yp + xm];
      const b = heightField[yp + x];
      const br = heightField[yp + xp];

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1.0);
      const nx = -dX * invLen;
      const ny = -dY * invLen;
      const nz = invLen;

      const idx = (y0 + x) * 4;
      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const rv = Math.max(0, Math.min(255, Math.round(roughField[y0 + x] * 255)));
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
  normalMap.repeat.set(rx, ry);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 8;
  normalMap.userData.sharedCached = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(rx, ry);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 8;
  roughnessMap.userData.sharedCached = true;

  const out: DerivedPBRMaps = { normalMap, roughnessMap };
  derivedPbrCache.set(fullKey, out);
  return out;
}

const pbrBaseCache = new Map<
  string,
  { cCanvas: HTMLCanvasElement; nCanvas: HTMLCanvasElement; rCanvas: HTMLCanvasElement }
>();
const pbrCache = new Map<string, ProceduralPBRSet>();

/**
 * Generates cached paired Albedo (with baked crevice AO + procedural noise) + Tangent-Space Normal Map + Roughness Map.
 * Shares baked canvases across repeatX/repeatY variants so brickWall(4,2) & brickWall(2.4,1.8) bake ONCE instead of twice!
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

  let base = pbrBaseCache.get(key);
  if (!base) {
    const cCanvas = document.createElement('canvas');
    cCanvas.width = size;
    cCanvas.height = size;
    const cCtx = cCanvas.getContext('2d')!;
    const cImg = cCtx.createImageData(size, size);

    const heightField = new Float32Array(size * size);
    const roughField = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const yOff = y * size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const p = pixelFn(u, v, x, y);
        const ao = p.ao ?? 1.0;
        const idx = (yOff + x) * 4;
        cImg.data[idx] = Math.max(0, Math.min(255, Math.round(p.r * ao)));
        cImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(p.g * ao)));
        cImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(p.b * ao)));
        cImg.data[idx + 3] = 255;

        heightField[yOff + x] = p.h;
        roughField[yOff + x] = p.rough;
      }
    }
    cCtx.putImageData(cImg, 0, 0);

    const { nCanvas, rCanvas } = bakeNormalAndRoughnessCanvases(size, heightField, roughField, normalStrength);
    base = { cCanvas, nCanvas, rCanvas };
    pbrBaseCache.set(key, base);
  }

  const map = new THREE.CanvasTexture(base.cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.userData.sharedCached = true;

  const normalMap = new THREE.CanvasTexture(base.nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 8;
  normalMap.userData.sharedCached = true;

  const roughnessMap = new THREE.CanvasTexture(base.rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 8;
  roughnessMap.userData.sharedCached = true;

  const set: ProceduralPBRSet = { map, normalMap, roughnessMap };
  pbrCache.set(fullKey, set);
  return set;
}

export const ProceduralPBR = {
  bakeryTile(rx = 12, ry = 10): ProceduralPBRSet {
    // Concept-matched weathered terracotta-red & dusty-cream quarry tiles with glossy worn faces & matte grime grout!
    return buildPBRSet('pbr_bakeryTile_v2', 512, rx, ry, 2.1, (u, v) => {
      const cu = (u * 2) % 1;
      const cv = (v * 2) % 1;
      const ti = Math.floor(u * 2);
      const tj = Math.floor(v * 2);
      const check = (ti + tj) % 2 === 0;
      const edgeDist = Math.min(cu, 1 - cu, cv, 1 - cv);
      const groutW = 0.028;
      const grout = edgeDist < groutW;
      const bevel = Math.min(1, Math.max(0, (edgeDist - groutW) / 0.06));

      const fbm = tileableFbm(u, v, 8, 3, 11);
      const fine = tileableFbm(u, v, 24, 2, 23);
      const flour = tileableFbm(u, v, 4, 2, 29);
      const flourMask = Math.max(0, (flour - 0.6) * 2.1);

      if (grout) {
        // Deep espresso-charcoal recessed quarry tile grout (anchors floor reflections cleanly!)
        return { r: 36, g: 26, b: 22, h: 0.06 + fine * 0.08, rough: 0.96, ao: 0.52 };
      }

      // Warm vintage antique terracotta-red & rich warm cream-parchment quarry tiles (earthy, authentic, zero muddy dark grey!)
      const tileVar = 0.92 + hash2(ti, tj, 19) * 0.14;
      const baseR = check ? 132 : 208;
      const baseG = check ? 64 : 188;
      const baseB = check ? 52 : 158;
      const brush = 0.87 + fbm * 0.2 + (fine - 0.5) * 0.08;
      const cornerWear = edgeDist < 0.08 ? 0.91 : 1.0;

      const r = baseR * brush * tileVar * cornerWear * (1 - flourMask * 0.24) + 236 * flourMask * 0.24;
      const g = baseG * brush * tileVar * cornerWear * (1 - flourMask * 0.24) + 224 * flourMask * 0.24;
      const b = baseB * brush * tileVar * cornerWear * (1 - flourMask * 0.24) + 204 * flourMask * 0.24;

      // Realistic glossy glazed quarry tile centers (rough 0.11..0.24) catch oven fire & cool blue window reflections vs matte 0.96 grout!
      const rough = Math.min(0.92, 0.11 + (1 - bevel) * 0.38 + flourMask * 0.58 + fbm * 0.13);
      const h = 0.72 + bevel * 0.24 + (fine - 0.5) * 0.05;
      const ao = 0.8 + bevel * 0.2;
      return { r, g, b, h, rough, ao };
    });
  },

  brickWall(rx = 4, ry = 2): ProceduralPBRSet {
    // Concept-matched weathered Brooklyn artisan brickwork with crisp kiln-clay grazing relief vs matte sandy mortar!
    return buildPBRSet('pbr_brickWall_v5', 512, rx, ry, 1.75, (u, v) => {
      const rows = 14;
      const cols = 7;
      const row = Math.floor(v * rows);
      const offset = (row % 2) * 0.5;
      const col = Math.floor(u * cols + offset);
      const bu = (u * cols + offset) % 1;
      const bv = (v * rows) % 1;

      const n = tileableFbm(u, v, 14, 3, 41);
      const macroWear = tileableFbm(u, v, 3, 2, 109);
      const grain = tileableFbm(u, v, 36, 2, 59);

      const wobble = (n - 0.5) * 0.022;
      const mortar = bu < 0.042 + wobble || bu > 0.958 + wobble || bv < 0.088 + wobble || bv > 0.912 + wobble;

      if (mortar) {
        const mVar = 0.85 + grain * 0.3;
        return { r: 68 * mVar, g: 59 * mVar, b: 53 * mVar, h: 0.28 + grain * 0.12, rough: 0.96, ao: 0.72 };
      }
      const h1 = hash2(col % cols, row, 7);
      const h2 = hash2(col % cols, row, 29);
      const h3 = hash2(col % cols, row, 71);
      // Varied antique clay palette: terracotta, burnt sienna, warm ochre, smoky plum-brick, dark kiln-fired clinker!
      let baseR = 96;
      let baseG = 58;
      let baseB = 45;
      if (h3 < 0.22) {
        // Warm aged terracotta
        baseR = 118 + h1 * 24;
        baseG = 66 + h2 * 16;
        baseB = 49 + h2 * 12;
      } else if (h3 < 0.48) {
        // Dusty burnt sienna / ochre clay
        baseR = 104 + h1 * 22;
        baseG = 68 + h1 * 18;
        baseB = 50 + h2 * 14;
      } else if (h3 < 0.76) {
        // Weathered smoky rose-umber
        baseR = 88 + h1 * 18;
        baseG = 56 + h2 * 14;
        baseB = 48 + h2 * 14;
      } else {
        // Dark kiln-charred clinker brick accent
        baseR = 66 + h1 * 16;
        baseG = 46 + h2 * 12;
        baseB = 42 + h2 * 12;
      }
      // Subtle plaster/soot age mottling across whole wall
      const wear = 0.82 + macroWear * 0.28;
      const edge = Math.min((bu - 0.042) / 0.045, (0.958 - bu) / 0.045, (bv - 0.088) / 0.065, (0.912 - bv) / 0.065, 1);
      const paint = (0.86 + n * 0.2 + (grain - 0.5) * 0.12) * wear;
      const h = 0.62 + edge * 0.14 + n * 0.1 + grain * 0.08; // Flat realistic clay faces, crisp subtle mortar step!
      return {
        r: baseR * paint,
        g: baseG * paint,
        b: baseB * paint,
        h,
        rough: Math.min(0.92, 0.64 + grain * 0.16 + (1 - edge) * 0.14),
        ao: 0.80 + edge * 0.20,
      };
    });
  },

  woodCounter(rx = 3, ry = 1): ProceduralPBRSet {
    // Concept-matched satin-oiled European oak butcher-block staves (warm honey-caramel grain, crisp tight joints, ZERO repeating dot seam artifacts!)
    return buildPBRSet('pbr_woodCounter_v3', 512, rx, ry, 1.55, (u, v) => {
      const planks = 8;
      const pv = (v * planks) % 1;
      const plankIdx = Math.floor(v * planks);
      const seam = pv < 0.022 || pv > 0.978;

      const grain = tileableFbm(u * 0.35 + plankIdx * 0.41, v * 5.0, 10, 3, 67);
      const fine = tileableFbm(u * 0.8, v * 14.0, 14, 2, 73);
      const ring = Math.sin((v * 32 + grain * 5.8) * Math.PI) * 0.5 + 0.5;
      const tone = 0.88 + hash2(plankIdx, 1, 9) * 0.22;

      if (seam) {
        return { r: 52, g: 30, b: 16, h: 0.34, rough: 0.9, ao: 0.68 };
      }
      const edgeAO = Math.min(1, Math.min(pv, 1 - pv) / 0.06);
      return {
        r: (152 + ring * 24 + (fine - 0.5) * 14) * tone,
        g: (100 + ring * 17 + (fine - 0.5) * 10) * tone,
        b: (56 + ring * 10 + (fine - 0.5) * 6) * tone,
        h: 0.66 + ring * 0.16 + grain * 0.1 + edgeAO * 0.05,
        rough: 0.48 + (1 - ring) * 0.2 + fine * 0.12, // Rich satin-oiled matte-sheen oak (never glossy plastic!)
        ao: 0.86 + edgeAO * 0.14,
      };
    });
  },

  bakeryCeiling(rx = 3, ry = 3): ProceduralPBRSet {
    // Warm dark-stained antique loft timber ceiling planks & subtle plaster age (256px for ultra-fast boot!)
    return buildPBRSet('pbr_bakeryCeiling_v2', 256, rx, ry, 1.6, (u, v) => {
      const planks = 10;
      const pv = (v * planks) % 1;
      const pIdx = Math.floor(v * planks);
      const groove = pv < 0.032 || pv > 0.968;
      const grain = tileableFbm(u * 0.5 + pIdx * 0.37, v * 6.0, 8, 3, 131);
      const fine = tileableFbm(u, v, 18, 2, 149);
      const tone = 0.84 + hash2(pIdx, 3, 157) * 0.28;
      if (groove) {
        return { r: 30, g: 20, b: 14, h: 0.18, rough: 0.95, ao: 0.52 };
      }
      const mottle = (0.82 + grain * 0.28 + (fine - 0.5) * 0.08) * tone;
      return {
        r: 92 * mottle,
        g: 68 * mottle,
        b: 49 * mottle,
        h: 0.62 + grain * 0.2 + (fine - 0.5) * 0.08,
        rough: 0.84 + fine * 0.12,
        ao: 0.84 + grain * 0.16,
      };
    });
  },

  walnutCabinet(rx = 2, ry = 1): ProceduralPBRSet {
    // Rich hand-inked raised-panel dark walnut cabinetry with recessed bevel frame & warm brass sheen!
    return buildPBRSet('pbr_walnutCab_v1', 256, rx, ry, 2.6, (u, v) => {
      const pu = (u * 2) % 1;
      const pv = v;
      const grain = tileableFbm(u * 2.5, v * 0.6, 8, 3, 91);
      const ring = Math.sin((u * 28 + grain * 4.5) * Math.PI) * 0.5 + 0.5;
      // Outer rail/stile frame + recessed inner beveled door panel + upper drawer line
      const isDrawerGap = Math.abs(pv - 0.24) < 0.015;
      const isDoorGap = pu < 0.025 || pu > 0.975 || pv < 0.02 || pv > 0.98;
      const inPanel = pu > 0.14 && pu < 0.86 && pv > 0.34 && pv < 0.88;
      const panelEdge =
        inPanel && (pu < 0.18 || pu > 0.82 || pv < 0.38 || pv > 0.84);

      if (isDrawerGap || isDoorGap) {
        return { r: 24, g: 13, b: 8, h: 0.08, rough: 0.95, ao: 0.48 };
      }
      const shade = panelEdge ? 0.68 : inPanel ? 0.92 : 1.06;
      const h = panelEdge ? 0.42 : inPanel ? 0.56 : 0.78;
      return {
        r: (118 + ring * 24) * shade,
        g: (68 + ring * 15) * shade,
        b: (34 + ring * 8) * shade,
        h: h + grain * 0.08,
        rough: 0.44 + grain * 0.18,
        ao: panelEdge ? 0.64 : 0.94,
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
    // 512px Crisp Hand-Inked Battleship Gunmetal Armor Bulkheads (exact Swatch #1 + Acts 2-4 concept art — FLAT brushed plates, razor bevels, crisp circular rivets, oil streaks, ZERO blurry plastic specular blobs!)
    return buildPBRSet('pbr_alienHull_v4', 512, rx, ry, 1.9, (u, v) => {
      // Asymmetric monumental armor plating: wide lower bulkhead wainscot + horizontal structural dado channel + twin upper plates with recessed service hatch
      const seamX = u < 0.011 || u > 0.989 || (v > 0.30 && Math.abs(u - 0.56) < 0.008) || (v <= 0.30 && Math.abs(u - 0.38) < 0.008);
      const seamY = v < 0.011 || v > 0.989 || Math.abs(v - 0.30) < 0.009 || Math.abs(v - 0.44) < 0.009 || Math.abs(v - 0.78) < 0.008;
      const inDado = v > 0.30 && v < 0.44;
      const dadoRib = inDado && (Math.abs(v - 0.345) < 0.006 || Math.abs(v - 0.395) < 0.006);

      // Subtle recessed maintenance access panel in upper-right bay
      const hatchX = u > 0.64 && u < 0.92;
      const hatchY = v > 0.50 && v < 0.72;
      const hatchSeam =
        hatchX && hatchY && (u < 0.652 || u > 0.908 || v < 0.512 || v > 0.708);

      // True circular stamped corner bolts (crisp high-res distance check, not blocky squares!)
      let isRivet = false;
      const boltCols = [0.036, 0.345, 0.415, 0.525, 0.595, 0.964];
      const boltRows = [0.04, 0.26, 0.478, 0.742, 0.818, 0.96];
      for (let ci = 0; ci < boltCols.length && !isRivet; ci++) {
        const dx = u - boltCols[ci];
        if (Math.abs(dx) > 0.012) continue;
        for (let ri = 0; ri < boltRows.length; ri++) {
          const dy = v - boltRows[ri];
          if (dx * dx + dy * dy < 0.000085) {
            isRivet = true;
            break;
          }
        }
      }

      // Fine anisotropic horizontal brushed steel + subtle vertical grime drip streaks beneath seams (ZERO blobby wavy normal distortion!)
      const brush = tileableFbm(u * 0.6, v * 5.0, 16, 3, 101);
      const grimeNoise = tileableFbm(u * 1.8, v * 0.6, 12, 3, 127);
      const macroWear = tileableFbm(u, v, 4, 2, 139);

      if (seamX || seamY || hatchSeam) {
        return { r: 10, g: 13, b: 19, h: 0.16, rough: 0.94, ao: 0.38 };
      }
      if (dadoRib) {
        return { r: 18, g: 24, b: 34, h: 0.30, rough: 0.82, ao: 0.56 };
      }
      if (isRivet) {
        return { r: 86, g: 98, b: 114, h: 0.90, rough: 0.30, ao: 1.0 };
      }

      const pulseLine = inDado && Math.abs(v - 0.37) < 0.0038;
      if (pulseLine) {
        return { r: 62, g: 224, b: 242, h: 0.54, rough: 0.22, ao: 1.0 };
      }

      // Crisp edge bevel & dark ink crevice AO
      const dX = Math.min(u, 1 - u, v > 0.30 ? Math.abs(u - 0.56) : Math.abs(u - 0.38));
      const dY = Math.min(v, 1 - v, Math.abs(v - 0.30), Math.abs(v - 0.44), Math.abs(v - 0.78));
      const dSeam = Math.min(dX, dY);
      const bevel = Math.min(1, dSeam / 0.026);
      const edgeHighlight = dSeam > 0.011 && dSeam < 0.020 ? 1.14 : 1.0;

      // Subtle Swatch #1 comic-ink diagonal edge scratches, rust & oil weathering tucked along panel joints
      const diagScratch = Math.abs(((u * 14 + v * 14) % 1) - 0.5) < 0.025 && grimeNoise > 0.62 && dSeam < 0.09;
      const drip = Math.max(0, 1 - dY / 0.085) * Math.max(0, grimeNoise - 0.38);
      const rustMask = Math.min(0.48, drip * 1.05 + Math.max(0, macroWear - 0.66) * 0.55);
      const inkScratch = diagScratch ? 0.52 : 1.0;

      const panelTone =
        (v < 0.30 ? 0.88 : inDado ? 0.80 : v > 0.78 ? 0.92 : 1.0) *
        (u < 0.56 ? 0.96 : 1.03) *
        edgeHighlight *
        inkScratch;

      // Deep slate-gunmetal steel (#2e3b4c - #45566c) with crisp specular bevel edges that catch grazing ship light!
      const baseR = (46 + brush * 14 + macroWear * 11) * (0.86 + bevel * 0.14) * panelTone;
      const baseG = (56 + brush * 16 + macroWear * 12) * (0.86 + bevel * 0.14) * panelTone;
      const baseB = (69 + brush * 18 + macroWear * 14) * (0.86 + bevel * 0.14) * panelTone;

      // Keep plate face nearly flat (h = 0.72..0.76) with glossy worn edge bevels (rough 0.24) vs satin steel centers!
      const edgeSpecDrop = edgeHighlight > 1.05 ? 0.18 : 0.0;
      return {
        r: baseR * (1 - rustMask * 0.45) + 76 * rustMask * 0.45,
        g: baseG * (1 - rustMask * 0.50) + 52 * rustMask * 0.50,
        b: baseB * (1 - rustMask * 0.60) + 34 * rustMask * 0.60,
        h: (inDado ? 0.56 : 0.72 + bevel * 0.06) + (brush - 0.5) * 0.025,
        rough: Math.max(0.20, Math.min(0.86, 0.40 - edgeSpecDrop + (1 - bevel) * 0.28 + rustMask * 0.25 + brush * 0.12)),
        ao: 0.72 + bevel * 0.28,
      };
    });
  },

  alienMessHallWall(rx = 4, ry = 2): ProceduralPBRSet {
    // 512px Exact Act 3 Mess Hall Concept: Gritty Dark Olive-Charcoal Industrial Galley Steel (#323934 / #262c28) with crisp riveted plate seams & oil streaks!
    return buildPBRSet('pbr_alienMessHallWall_v2', 512, rx, ry, 1.85, (u, v) => {
      const seamX = u < 0.011 || u > 0.989 || Math.abs(u - 0.52) < 0.008;
      const seamY = v < 0.011 || v > 0.989 || Math.abs(v - 0.32) < 0.009 || Math.abs(v - 0.74) < 0.008;
      let isRivet = false;
      const bCols = [0.036, 0.485, 0.555, 0.964];
      const bRows = [0.04, 0.28, 0.36, 0.70, 0.78, 0.96];
      for (let ci = 0; ci < bCols.length && !isRivet; ci++) {
        const dx = u - bCols[ci];
        if (Math.abs(dx) > 0.012) continue;
        for (let ri = 0; ri < bRows.length; ri++) {
          const dy = v - bRows[ri];
          if (dx * dx + dy * dy < 0.000085) {
            isRivet = true;
            break;
          }
        }
      }
      const brush = tileableFbm(u * 0.8, v * 4.2, 14, 3, 411);
      const grimeStreak = tileableFbm(u * 2.4, v * 0.45, 12, 3, 421);

      if (seamX || seamY) {
        return { r: 14, g: 16, b: 14, h: 0.16, rough: 0.94, ao: 0.38 };
      }
      if (isRivet) {
        return { r: 84, g: 88, b: 78, h: 0.90, rough: 0.34, ao: 1.0 };
      }

      const dSeam = Math.min(u, 1 - u, Math.abs(u - 0.52), v, 1 - v, Math.abs(v - 0.32), Math.abs(v - 0.74));
      const bevel = Math.min(1, dSeam / 0.026);
      const rust = Math.min(0.42, Math.max(0, 1 - bevel) * 0.45 + Math.max(0, grimeStreak - 0.62) * 0.75);
      const tone = (u < 0.52 ? 0.95 : 1.04) * (v < 0.32 ? 0.84 : 1.0);

      const baseR = (48 + brush * 12 + grimeStreak * 8) * (0.86 + bevel * 0.14) * tone;
      const baseG = (53 + brush * 13 + grimeStreak * 8) * (0.86 + bevel * 0.14) * tone;
      const baseB = (48 + brush * 11 + grimeStreak * 7) * (0.86 + bevel * 0.14) * tone;
      return {
        r: baseR * (1 - rust * 0.38) + 78 * rust * 0.38,
        g: baseG * (1 - rust * 0.42) + 54 * rust * 0.42,
        b: baseB * (1 - rust * 0.50) + 34 * rust * 0.50,
        h: 0.72 + bevel * 0.06 + (brush - 0.5) * 0.025,
        rough: Math.min(0.90, 0.52 + (1 - bevel) * 0.28 + brush * 0.14),
        ao: 0.72 + bevel * 0.28,
      };
    });
  },

  alienMessHallFloor(rx = 6, ry = 6): ProceduralPBRSet {
    // 512px Exact Act 3 Mess Hall Concept: Heavy Bolted Dark Industrial Steel Kitchen Floor Slabs with flour scuffs & wet grease sheen!
    return buildPBRSet('pbr_alienMessHallFloor_v2', 512, rx, ry, 1.75, (u, v) => {
      const seamX = u < 0.012 || u > 0.988 || Math.abs(u - 0.5) < 0.009;
      const seamY = v < 0.012 || v > 0.988 || Math.abs(v - 0.5) < 0.009;
      const fbm = tileableFbm(u, v, 8, 4, 433);
      const scuff = tileableFbm(u * 2.0, v * 2.0, 12, 3, 443);
      const wetGrease = tileableFbm(u, v, 3, 3, 457);

      if (seamX || seamY) {
        return { r: 12, g: 14, b: 14, h: 0.18, rough: 0.94, ao: 0.40 };
      }
      const dSeam = Math.min(u, 1 - u, Math.abs(u - 0.5), v, 1 - v, Math.abs(v - 0.5));
      const bevel = Math.min(1, dSeam / 0.028);
      const flourDust = Math.max(0, scuff - 0.72) * 1.15;
      const baseR = (38 + fbm * 14) * (0.88 + bevel * 0.12) + flourDust * 82;
      const baseG = (42 + fbm * 14) * (0.88 + bevel * 0.12) + flourDust * 80;
      const baseB = (41 + fbm * 13) * (0.88 + bevel * 0.12) + flourDust * 72;
      return {
        r: Math.min(200, baseR),
        g: Math.min(200, baseG),
        b: Math.min(194, baseB),
        h: 0.72 + bevel * 0.06 + (fbm - 0.5) * 0.025,
        rough: wetGrease > 0.54 ? 0.18 : 0.46 + fbm * 0.22,
        ao: 0.76 + bevel * 0.24,
      };
    });
  },

  alienFloor(rx = 6, ry = 6): ProceduralPBRSet {
    // 512px Exact Swatch #2 + Act 2 Corridor: Sleek Dark Wet Industrial Slatted Steel Grating + Glossy Diamond-Plate Runner Borders + Standing Water Puddles!
    return buildPBRSet('pbr_alienFloor_v4', 512, rx, ry, 2.2, (u, v) => {
      const frame = u < 0.15 || u > 0.85 || v < 0.09 || v > 0.91;
      const seam = u < 0.012 || u > 0.988 || v < 0.012 || v > 0.988;
      const fbm = tileableFbm(u, v, 8, 3, 149);
      const wetPatch = tileableFbm(u, v, 2, 3, 173);
      const isWet = wetPatch > 0.46;

      if (seam) {
        return { r: 8, g: 11, b: 16, h: 0.12, rough: 0.94, ao: 0.36 };
      }

      if (frame) {
        const du = ((u * 10) % 1) - 0.5;
        const dv = ((v * 10) % 1) - 0.5;
        const idx = Math.floor(u * 10) + Math.floor(v * 10);
        const rx2 = idx % 2 === 0 ? du * 0.7 + dv * 0.7 : du * 0.7 - dv * 0.7;
        const ry2 = idx % 2 === 0 ? -du * 0.7 + dv * 0.7 : du * 0.7 + dv * 0.7;
        const diamond = Math.abs(rx2) < 0.13 && Math.abs(ry2) < 0.28;
        const rust = Math.max(0, fbm - 0.66) * 1.1;
        const lift = diamond ? 1.20 : 1.0;
        return {
          r: (32 + fbm * 12) * lift * (1 - rust * 0.28) + 68 * rust * 0.28,
          g: (39 + fbm * 14) * lift * (1 - rust * 0.32) + 46 * rust * 0.32,
          b: (49 + fbm * 16) * lift * (1 - rust * 0.42) + 32 * rust * 0.42,
          h: diamond ? 0.86 : 0.72 + (fbm - 0.5) * 0.02,
          rough: isWet ? 0.10 : diamond ? 0.26 : 0.44 + fbm * 0.16,
          ao: diamond ? 1.0 : 0.82,
        };
      }

      // Crisp sleek industrial slatted grating (4 x 12 narrow sharp slots matching Act 2 Corridor deck!)
      const cellU = (((u - 0.15) / 0.70) * 4) % 1;
      const cellV = (((v - 0.09) / 0.82) * 12) % 1;
      const isSlot = cellU > 0.16 && cellU < 0.84 && cellV > 0.26 && cellV < 0.74;
      if (isSlot) {
        return {
          r: 7 + fbm * 4,
          g: 10 + fbm * 5,
          b: 15 + fbm * 7,
          h: 0.12,
          rough: isWet ? 0.14 : 0.90,
          ao: 0.34,
        };
      }
      return {
        r: 36 + fbm * 12,
        g: 44 + fbm * 14,
        b: 56 + fbm * 16,
        h: 0.84 + (fbm - 0.5) * 0.02,
        rough: isWet ? 0.10 : 0.34 + fbm * 0.14,
        ao: 0.92,
      };
    });
  },

  alienCatwalk(rx = 4, ry = 4): ProceduralPBRSet {
    return buildPBRSet('pbr_alienCatwalk_v1', 256, rx, ry, 2.8, (u, v) => {
      // Anti-Moiré Heavy Steel Catwalk Decking: wide chamfered deck ribs + dark recessed cross-channels!
      const edge = u < 0.08 || u > 0.92 || v < 0.06 || v > 0.94;
      const barV = ((v * 4) % 1);
      const isChannel = !edge && barV > 0.38 && barV < 0.62 && u > 0.12 && u < 0.88;
      const fbm = tileableFbm(u, v, 6, 3, 191);
      if (isChannel) {
        return { r: 16, g: 22, b: 30, h: 0.18, rough: 0.84, ao: 0.50 };
      }
      const lift = edge ? 1.16 : 1.0;
      return {
        r: (46 + fbm * 14) * lift,
        g: (56 + fbm * 16) * lift,
        b: (68 + fbm * 18) * lift,
        h: edge ? 0.88 : 0.76 + fbm * 0.06,
        rough: 0.38 + fbm * 0.20,
        ao: 0.88,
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
    // 512px Exact Swatch #4: Heavily Chipped, Scratched & Rust-Stained Industrial Hazard Stripes (NEVER clean fresh tape!)
    return buildPBRSet('pbr_hazardStripe_v2', 512, rx, ry, 2.2, (u, v) => {
      const diag = (((u * 2 + v * 2) % 1) + 1) % 1;
      const isYellow = diag < 0.5;
      const edge = Math.min(diag, Math.abs(diag - 0.5), 1 - diag);
      const paintChip = tileableFbm(u * 2.4, v * 2.4, 10, 4, 241);
      const chipFine = tileableFbm(u * 6.0, v * 6.0, 12, 3, 257);
      const rustNoise = tileableFbm(u * 1.4, v * 1.4, 8, 3, 269);
      const fbm = tileableFbm(u, v, 8, 3, 251);
      const scuff = paintChip * 0.72 + chipFine * 0.28;
      // Diagonal comic ink scratch lines across chipped steel
      const scratch = Math.abs(((u * 11 - v * 7) % 1) - 0.5) < 0.012 && chipFine > 0.58;

      if (scratch) {
        return { r: 16, g: 18, b: 22, h: 0.20, rough: 0.85, ao: 0.45 };
      }
      if (scuff > 0.64) {
        // Flaked-off paint exposing dark scratched steel + burnt-orange rust pit!
        const rust = Math.max(0, (rustNoise - 0.44) * 1.8);
        return {
          r: (54 + fbm * 18) * (1 - rust * 0.55) + 128 * rust * 0.55,
          g: (58 + fbm * 18) * (1 - rust * 0.60) + 68 * rust * 0.60,
          b: (68 + fbm * 20) * (1 - rust * 0.75) + 28 * rust * 0.75,
          h: 0.26 + fbm * 0.08,
          rough: 0.36 + rust * 0.45,
          ao: 0.68,
        };
      }

      const grime = Math.max(0, (rustNoise - 0.52) * 1.1);
      const r = (isYellow ? 228 - fbm * 34 : 22 + fbm * 14) * (1 - grime * 0.35) + 92 * grime * 0.35;
      const g = (isYellow ? 162 - fbm * 28 : 24 + fbm * 14) * (1 - grime * 0.42) + 54 * grime * 0.42;
      const b = (isYellow ? 34 - fbm * 12 : 30 + fbm * 16) * (1 - grime * 0.55) + 26 * grime * 0.55;
      const bevel = Math.min(1, edge / 0.032);
      return {
        r,
        g,
        b,
        h: (isYellow ? 0.68 : 0.52) + bevel * 0.08 + fbm * 0.05,
        rough: (isYellow ? 0.46 : 0.66) + fbm * 0.18 + grime * 0.15,
        ao: 0.74 + bevel * 0.26,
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
    // 512px Walk-In Industrial Cryo Freezer Brushed Cold-Steel Insulated Panels with crisp frost rime along seams & circular bolts!
    return buildPBRSet('pbr_freezerTile_v5', 512, rx, ry, 1.75, (u, v) => {
      const seamX = u < 0.011 || u > 0.989 || Math.abs(u - 0.5) < 0.008;
      const seamY = v < 0.011 || v > 0.989 || Math.abs(v - 0.5) < 0.008;
      const bumper = v > 0.11 && v < 0.18;
      let isRivet = false;
      const bCols = [0.036, 0.464, 0.536, 0.964];
      const bRows = [0.038, 0.462, 0.538, 0.962];
      for (let ci = 0; ci < bCols.length && !isRivet; ci++) {
        const dx = u - bCols[ci];
        if (Math.abs(dx) > 0.012) continue;
        for (let ri = 0; ri < bRows.length; ri++) {
          const dy = v - bRows[ri];
          if (dx * dx + dy * dy < 0.00008) {
            isRivet = true;
            break;
          }
        }
      }
      const fbm = tileableFbm(u, v, 8, 3, 347);
      const fineBrush = tileableFbm(u * 0.7, v * 4.0, 14, 2, 353);
      const dSeam = Math.min(u, 1 - u, Math.abs(u - 0.5), v, 1 - v, Math.abs(v - 0.5));
      const frostDrift = Math.max(0, 1 - dSeam / 0.085) * (0.38 + fbm * 0.55);

      if (seamX || seamY) {
        return { r: 14, g: 22, b: 32, h: 0.16, rough: 0.88, ao: 0.40 };
      }
      if (bumper) {
        return { r: 30, g: 42, b: 54, h: 0.84, rough: 0.36, ao: 0.92 };
      }
      if (isRivet) {
        return { r: 126, g: 152, b: 172, h: 0.90, rough: 0.24, ao: 1.0 };
      }

      const r = 56 + fineBrush * 10 + frostDrift * 82;
      const g = 70 + fineBrush * 12 + frostDrift * 96;
      const b = 86 + fineBrush * 14 + frostDrift * 106;
      return {
        r: Math.min(226, r),
        g: Math.min(242, g),
        b: Math.min(252, b),
        h: 0.72 + (fineBrush - 0.5) * 0.02 + frostDrift * 0.08,
        rough: Math.max(0.18, 0.38 - frostDrift * 0.08 + fbm * 0.16),
        ao: 0.78 + Math.min(1, dSeam / 0.032) * 0.22,
      };
    });
  },

  freezerFloorPbr(rx = 6, ry = 6): ProceduralPBRSet {
    // 512px Dark Ice-Slicked Industrial Slate-Steel Freezer Decking with crisp ice sheen & frosted seams!
    return buildPBRSet('pbr_freezerFloor_v3', 512, rx, ry, 1.85, (u, v) => {
      const seamX = u < 0.011 || u > 0.989 || Math.abs(u - 0.5) < 0.008;
      const seamY = v < 0.011 || v > 0.989 || Math.abs(v - 0.5) < 0.008;
      const fbm = tileableFbm(u, v, 8, 4, 367);
      const iceSlick = tileableFbm(u, v, 3, 3, 379);
      const isIce = iceSlick > 0.48;

      if (seamX || seamY) {
        return { r: 10, g: 18, b: 28, h: 0.16, rough: 0.84, ao: 0.40 };
      }
      const dSeam = Math.min(u, 1 - u, Math.abs(u - 0.5), v, 1 - v, Math.abs(v - 0.5));
      const edgeFrost = Math.max(0, 1 - dSeam / 0.072) * (0.42 + fbm * 0.55);
      const patchFrost = Math.max(0, fbm - 0.68) * 1.9;
      const frostAmt = Math.min(0.76, edgeFrost + patchFrost);

      const baseR = (20 + fbm * 10) * (1 - frostAmt) + 154 * frostAmt;
      const baseG = (31 + fbm * 12) * (1 - frostAmt) + 202 * frostAmt;
      const baseB = (44 + fbm * 14) * (1 - frostAmt) + 224 * frostAmt;
      return {
        r: baseR,
        g: baseG,
        b: baseB,
        h: 0.72 + frostAmt * 0.08 + (isIce ? 0.03 : 0),
        rough: isIce ? 0.07 : frostAmt > 0.35 ? 0.54 : 0.32 + fbm * 0.14,
        ao: 0.76 + Math.min(1, dSeam / 0.035) * 0.24,
      };
    });
  },

  /** Heavy chamfered battleship-steel structural column / I-beam / Strike hardware trim (eliminates flat untextured Ship pillars!) */
  structuralSteelPbr(rx = 1, ry = 3): ProceduralPBRSet {
    return buildPBRSet('pbr_structuralSteel_v1', 256, rx, ry, 2.0, (u, v) => {
      const flange = u < 0.14 || u > 0.86;
      const seamV = v < 0.025 || v > 0.975 || Math.abs(v - 0.5) < 0.016;
      const edgeGroove = Math.abs(u - 0.14) < 0.016 || Math.abs(u - 0.86) < 0.016;
      const brush = tileableFbm(u * 0.6, v * 4.5, 12, 3, 503);
      const wear = tileableFbm(u * 2.0, v * 2.0, 8, 3, 521);

      let isBolt = false;
      const bCols = [0.07, 0.93];
      const bRows = [0.08, 0.42, 0.58, 0.92];
      for (let ci = 0; ci < bCols.length && !isBolt; ci++) {
        const dx = u - bCols[ci];
        if (Math.abs(dx) > 0.028) continue;
        for (let ri = 0; ri < bRows.length; ri++) {
          const dy = v - bRows[ri];
          if (dx * dx + dy * dy < 0.00042) {
            isBolt = true;
            break;
          }
        }
      }

      if (seamV || edgeGroove) {
        return { r: 16, g: 22, b: 30, h: 0.16, rough: 0.90, ao: 0.42 };
      }
      if (isBolt) {
        return { r: 112, g: 128, b: 148, h: 0.92, rough: 0.24, ao: 1.0 };
      }

      const edgeWear = (u > 0.12 && u < 0.17) || (u > 0.83 && u < 0.88) ? 1.18 : 1.0;
      const tone = (flange ? 1.10 : 0.90) * edgeWear;
      return {
        r: (50 + brush * 16 + wear * 12) * tone,
        g: (60 + brush * 18 + wear * 13) * tone,
        b: (74 + brush * 20 + wear * 15) * tone,
        h: (flange ? 0.80 : 0.64) + (brush - 0.5) * 0.04,
        rough: Math.max(0.20, Math.min(0.84, (flange ? 0.30 : 0.46) + wear * 0.20 - (edgeWear > 1 ? 0.12 : 0))),
        ao: flange ? 0.96 : 0.82,
      };
    });
  },

  /** Sculpted vertical fluted bakery cupcake paper / metallic foil liner PBR (used on 3D Loot Cupcakes!) */
  cupcakeLinerPbr(foil: 'paper' | 'legendary' | 'exotic' = 'paper'): ProceduralPBRSet {
    return buildPBRSet(`pbr_cupcakeLiner_${foil}_v1`, 256, 3, 1, 2.8, (u, v) => {
      // 18 crisp accordion paper pleats around cylinder perimeter
      const pleatPhase = Math.sin(u * Math.PI * 12);
      const ridge = pleatPhase * 0.5 + 0.5;
      const fiber = tileableFbm(u * 2, v * 2, 16, 3, 607);
      const topRim = v < 0.08 ? 1.0 - v / 0.08 : 0;

      if (foil === 'exotic') {
        // Hammered 24K burnished gold foil wrapper!
        const r = 236 + ridge * 19 + fiber * 12;
        const g = 186 + ridge * 32 + fiber * 10;
        const b = 74 + ridge * 28 + fiber * 8;
        return {
          r,
          g,
          b,
          h: 0.28 + ridge * 0.62 + topRim * 0.08,
          rough: 0.16 + (1 - ridge) * 0.20 + fiber * 0.08,
          ao: 0.72 + ridge * 0.28,
        };
      }
      if (foil === 'legendary') {
        // Iridescent metallic violet-silver baking foil!
        const r = 184 + ridge * 46 + fiber * 12;
        const g = 148 + ridge * 44 + fiber * 10;
        const b = 228 + ridge * 26 + fiber * 10;
        return {
          r,
          g,
          b,
          h: 0.28 + ridge * 0.62 + topRim * 0.08,
          rough: 0.20 + (1 - ridge) * 0.22 + fiber * 0.08,
          ao: 0.72 + ridge * 0.28,
        };
      }
      // Classic fluted unbleached cream parchment baking liner
      return {
        r: 234 + ridge * 18 - (1 - fiber) * 14,
        g: 212 + ridge * 20 - (1 - fiber) * 14,
        b: 176 + ridge * 20 - (1 - fiber) * 12,
        h: 0.26 + ridge * 0.64 + topRim * 0.06,
        rough: 0.68 + (1 - ridge) * 0.22 + fiber * 0.08,
        ao: 0.68 + ridge * 0.32,
      };
    });
  },

  /** Soft golden baked vanilla sponge-cake crumb PBR for 3D Loot Cupcake muffin dome */
  cupcakeCakePbr(): ProceduralPBRSet {
    return buildPBRSet('pbr_cupcakeCake_v2', 128, 2, 2, 1.35, (u, v) => {
      const pore = tileableVoronoi(u, v, 18, 631);
      const crumb = tileableFbm(u, v, 12, 3, 641);
      const toasted = Math.min(1, crumb * 0.75 + pore * 0.3);
      return {
        r: 204 + toasted * 38,
        g: 146 + toasted * 36,
        b: 76 + toasted * 26,
        h: 0.48 + pore * 0.24 + crumb * 0.18,
        rough: 0.76 + (1 - pore) * 0.18,
        ao: 0.80 + pore * 0.20,
      };
    });
  },

  /** Satin-creamy star-tip piped buttercream ridges PBR (tintable white base so rarity color multiplies cleanly!) */
  cupcakeFrostingPbr(): ProceduralPBRSet {
    return buildPBRSet('pbr_cupcakeFrosting_v2', 256, 2, 2, 2.2, (u, v) => {
      // Ribbed star-nozzle piping ridges spiraling along the frosting swirl!
      const spiral = Math.sin((u * 6.0 + v * 14.0) * Math.PI);
      const flute = Math.pow(spiral * 0.5 + 0.5, 0.75);
      const micro = tileableFbm(u, v, 12, 2, 653);
      return {
        r: 218 + flute * 37,
        g: 218 + flute * 37,
        b: 222 + flute * 33,
        h: 0.22 + flute * 0.68 + micro * 0.06,
        rough: 0.26 + (1 - flute) * 0.18 + micro * 0.06,
        ao: 0.78 + flute * 0.22,
      };
    });
  },
};
