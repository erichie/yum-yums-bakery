import * as THREE from 'three';
import { derivePBRMapsFromCanvas } from '../engine/ProceduralPBR';

const enemyTexCache = new Map<string, THREE.CanvasTexture>();

const ENEMY_PBR_PROFILES: Record<
  string,
  { normalStrength: number; baseRoughness: number; roughnessSpread: number; normalScale: number }
> = {
  enemy_mitt_yellow: { normalStrength: 2.3, baseRoughness: 0.78, roughnessSpread: 0.22, normalScale: 0.92 },
  enemy_mitt_floury: { normalStrength: 2.0, baseRoughness: 0.84, roughnessSpread: 0.18, normalScale: 0.82 },
  enemy_trooper_armor: { normalStrength: 2.0, baseRoughness: 0.32, roughnessSpread: 0.28, normalScale: 0.85 },
  enemy_scavenger_skin: { normalStrength: 1.6, baseRoughness: 0.62, roughnessSpread: 0.22, normalScale: 0.65 },
  enemy_scavenger_apron: { normalStrength: 2.1, baseRoughness: 0.82, roughnessSpread: 0.20, normalScale: 0.85 },
  enemy_stalker_chitin: { normalStrength: 2.5, baseRoughness: 0.26, roughnessSpread: 0.28, normalScale: 0.98 },
  enemy_skitter_carapace: { normalStrength: 2.4, baseRoughness: 0.24, roughnessSpread: 0.26, normalScale: 0.95 },
  enemy_brute_armor: { normalStrength: 2.4, baseRoughness: 0.34, roughnessSpread: 0.30, normalScale: 0.95 },
  enemy_brute_mallet: { normalStrength: 3.1, baseRoughness: 0.36, roughnessSpread: 0.32, normalScale: 1.15 },
  enemy_cookie_sheet: { normalStrength: 2.2, baseRoughness: 0.28, roughnessSpread: 0.34, normalScale: 0.88 },
  enemy_gordon_coat: { normalStrength: 1.9, baseRoughness: 0.56, roughnessSpread: 0.26, normalScale: 0.78 },
  enemy_gordon_cyber: { normalStrength: 2.5, baseRoughness: 0.28, roughnessSpread: 0.30, normalScale: 0.96 },
  enemy_gordon_cleaver: { normalStrength: 2.6, baseRoughness: 0.24, roughnessSpread: 0.30, normalScale: 0.95 },
  enemy_cupcake_liner: { normalStrength: 2.4, baseRoughness: 0.74, roughnessSpread: 0.22, normalScale: 0.90 },
};

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTex(
  key: string,
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.userData.sharedCached = true;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  const profile = ENEMY_PBR_PROFILES[key];
  if (profile) {
    const derived = derivePBRMapsFromCanvas(key, canvas, {
      normalStrength: profile.normalStrength,
      baseRoughness: profile.baseRoughness,
      roughnessSpread: profile.roughnessSpread,
      repeatX,
      repeatY,
      downsample: canvas.width >= 512 ? 2 : 1,
    });
    tex.userData.derivedPBR = {
      normalMap: derived.normalMap,
      roughnessMap: derived.roughnessMap,
      normalScale: profile.normalScale,
    };
  }
  enemyTexCache.set(key, tex);
  return tex;
}

/**
 * Quilted golden-yellow oven mitt fabric with crisp comic diamond stitching,
 * subtle flour smudge & warm shadow depth (matches alien_trooper_rig_sheet.png).
 */
export function getQuiltedOvenMittTex(floury = false): THREE.CanvasTexture {
  const key = floury ? 'enemy_mitt_floury' : 'enemy_mitt_yellow';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  if (floury) {
    grad.addColorStop(0, '#e5d4b6');
    grad.addColorStop(0.5, '#d5bc96');
    grad.addColorStop(1, '#bca07c');
  } else {
    grad.addColorStop(0, '#ffe169');
    grad.addColorStop(0.55, '#f2bc2e');
    grad.addColorStop(1, '#d9981e');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cotton weave grain
  ctx.fillStyle = 'rgba(110, 72, 18, 0.06)';
  for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);

  // Crisp bold diamond quilting channels + comic ink stitch lines (Trooper = bold golden quilting; Scavenger = soft dusty taupe floury mitt!)
  const step = 28;
  for (let i = -256; i < 512; i += step) {
    ctx.strokeStyle = floury ? 'rgba(116, 98, 78, 0.24)' : 'rgba(128, 68, 8, 0.50)';
    ctx.lineWidth = floury ? 3.5 : 5;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = floury ? 'rgba(92, 76, 60, 0.36)' : 'rgba(64, 30, 4, 0.90)';
    ctx.lineWidth = floury ? 1.5 : 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.restore();
  }

  // Highlight puff centers in each diamond
  for (let y = step / 2; y < 256; y += step) {
    for (let x = step / 2; x < 256; x += step) {
      const hg = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, 12);
      hg.addColorStop(0, 'rgba(255, 252, 232, 0.32)');
      hg.addColorStop(1, 'rgba(255, 252, 232, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft powdery flour clouds (heavy dusty coverage on Scavenger mitt matching alien_scavenger_rig_sheet.png!)
  const puffs = floury
    ? [
        [64, 82, 86, 0.84],
        [182, 152, 92, 0.78],
        [124, 214, 78, 0.72],
        [204, 62, 66, 0.64],
      ]
    : [
        [95, 145, 42, 0.22],
        [180, 90, 34, 0.18],
      ];
  for (const [fx, fy, fr, a] of puffs) {
    const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
    fg.addColorStop(0, `rgba(255, 252, 245, ${a})`);
    fg.addColorStop(1, 'rgba(255, 252, 245, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTex(key, c, 1, 1);
}

/**
 * Gastronome Trooper sleek teal-chitin & armored plate texture
 * with inked panel seams, bevel highlights, rivets & comic halftone shadow.
 */
export function getTrooperArmorTex(): THREE.CanvasTexture {
  const key = 'enemy_trooper_armor';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#499d95');
  bg.addColorStop(0.45, '#357b76');
  bg.addColorStop(1, '#235354');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Sleek brushed organic-metallic teal chitin armor with subtle comic cross-hatching & bevels (ZERO boxy grid seams across chest!)
  ctx.fillStyle = 'rgba(14, 34, 38, 0.12)';
  for (let y = 0; y < 512; y += 6) ctx.fillRect(0, y, 512, 2);
  ctx.strokeStyle = 'rgba(12, 26, 32, 0.30)';
  ctx.lineWidth = 2;
  for (let i = -120; i < 540; i += 14) {
    ctx.beginPath();
    ctx.moveTo(i, 370);
    ctx.lineTo(i + 85, 498);
    ctx.stroke();
  }

  // Subtle curved anatomical armor contour seams + top specular sheen
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(18, 36, 44, 0.72)';
  ctx.beginPath();
  ctx.moveTo(0, 248);
  ctx.quadraticCurveTo(256, 274, 512, 248);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(155, 248, 240, 0.38)';
  ctx.beginPath();
  ctx.moveTo(0, 242);
  ctx.quadraticCurveTo(256, 268, 512, 242);
  ctx.stroke();

  // Corner armor hex rivets along lower plate edges
  for (const [rx, ry] of [
    [48, 62],
    [464, 62],
    [48, 218],
    [464, 218],
    [48, 294],
    [464, 294],
    [48, 456],
    [464, 456],
  ]) {
    ctx.fillStyle = '#182b33';
    ctx.beginPath();
    ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8be4dc';
    ctx.beginPath();
    ctx.arc(rx - 2, ry - 2, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle comic halftone dots along lower bevel shadow
  ctx.fillStyle = 'rgba(14, 28, 36, 0.22)';
  for (let y = 415; y < 490; y += 12) {
    for (let x = 28; x < 488; x += 14) {
      ctx.beginPath();
      ctx.arc(x + ((y / 12) % 2) * 7, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle edge wear scuffs
  ctx.strokeStyle = 'rgba(195, 245, 240, 0.28)';
  ctx.lineWidth = 1.5;
  for (const [sx, sy, len] of [
    [95, 84, 38],
    [340, 145, 44],
    [130, 320, 32],
    [385, 390, 46],
  ]) {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + len, sy - len * 0.28);
    ctx.stroke();
  }

  return finalizeTex(key, c);
}

/**
 * Gaunt olive-gray Alien Scavenger skin with painted comic ribcage & muscle shadows
 * (clean smooth stylized anatomy, zero noisy lumpiness!).
 */
export function getScavengerSkinTex(): THREE.CanvasTexture {
  const key = 'enemy_scavenger_skin';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#9ba284');
  bg.addColorStop(0.5, '#81896b');
  bg.addColorStop(1, '#5e664d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Gaunt comic sternum hollow & sunken abdominal shading
  const stern = ctx.createRadialGradient(256, 210, 12, 256, 210, 120);
  stern.addColorStop(0, 'rgba(38, 44, 30, 0.36)');
  stern.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = stern;
  ctx.beginPath();
  ctx.arc(256, 210, 120, 0, Math.PI * 2);
  ctx.fill();

  // Subtle organic mottling
  for (const [mx, my, mr, col] of [
    [120, 110, 68, 'rgba(176, 186, 150, 0.24)'],
    [380, 150, 74, 'rgba(72, 80, 58, 0.26)'],
    [256, 330, 96, 'rgba(164, 174, 138, 0.20)'],
    [90, 400, 64, 'rgba(64, 72, 52, 0.26)'],
  ] as const) {
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
    mg.addColorStop(0, col);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Prominent gaunt comic ink ribcage contours + collarbone + sunken belly lines (alien_scavenger_rig_sheet.png)
  ctx.strokeStyle = 'rgba(26, 30, 20, 0.72)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  for (let r = 0; r < 5; r++) {
    const ry = 135 + r * 38;
    ctx.beginPath();
    ctx.moveTo(88, ry - 14);
    ctx.quadraticCurveTo(182, ry + 18, 240, ry - 6);
    ctx.moveTo(424, ry - 14);
    ctx.quadraticCurveTo(330, ry + 18, 272, ry - 6);
    ctx.stroke();
    // Highlight upper ridge of each rib
    ctx.strokeStyle = 'rgba(196, 204, 170, 0.34)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(96, ry - 19);
    ctx.quadraticCurveTo(182, ry + 12, 238, ry - 11);
    ctx.moveTo(416, ry - 19);
    ctx.quadraticCurveTo(330, ry + 12, 274, ry - 11);
    ctx.stroke();
    // Under-rib comic cross-hatch shadow strokes
    ctx.strokeStyle = 'rgba(24, 28, 18, 0.42)';
    ctx.lineWidth = 2.0;
    for (let h = 0; h < 7; h++) {
      const hx = 112 + h * 18;
      ctx.beginPath();
      ctx.moveTo(hx, ry + 4);
      ctx.lineTo(hx - 6, ry + 17);
      ctx.moveTo(512 - hx, ry + 4);
      ctx.lineTo(512 - hx + 6, ry + 17);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(26, 30, 20, 0.72)';
    ctx.lineWidth = 4.2;
  }

  // Subtle flour smudges on chest/shoulders from looting the bakery!
  for (const [fx, fy, fr] of [
    [195, 130, 38],
    [340, 290, 44],
  ]) {
    const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
    fg.addColorStop(0, 'rgba(252, 248, 238, 0.26)');
    fg.addColorStop(1, 'rgba(252, 248, 238, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTex(key, c);
}

/**
 * Clean mottled olive-gray Alien Scavenger head & limb skin (NO horizontal ribcage lines on forehead or arms!).
 */
export function getScavengerHeadSkinTex(): THREE.CanvasTexture {
  const key = 'enemy_scavenger_head_skin';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#9fa888');
  bg.addColorStop(0.5, '#838c6d');
  bg.addColorStop(1, '#5e664d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Organic mottled olive-sage skin shading & subtle sunken temple hollows (zero rib stripes!)
  for (const [mx, my, mr, col] of [
    [135, 130, 82, 'rgba(182, 192, 156, 0.28)'],
    [375, 145, 78, 'rgba(68, 76, 54, 0.28)'],
    [256, 260, 110, 'rgba(170, 180, 142, 0.20)'],
    [120, 360, 74, 'rgba(54, 62, 42, 0.30)'],
    [392, 360, 74, 'rgba(54, 62, 42, 0.30)'],
  ] as const) {
    const mg = ctx.createRadialGradient(mx, my, 6, mx, my, mr);
    mg.addColorStop(0, col);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle flour dust smudge on cheek/brow from raiding the kitchen
  const fg = ctx.createRadialGradient(190, 210, 4, 190, 210, 46);
  fg.addColorStop(0, 'rgba(252, 248, 238, 0.24)');
  fg.addColorStop(1, 'rgba(252, 248, 238, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(190, 210, 46, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTex(key, c);
}

/**
 * Pantry Skitter glossy biomechanical violet-indigo chitin carapace
 * with overlapping dorsal armor scute seams & glowing lime bio-veins.
 */
export function getSkitterCarapaceTex(): THREE.CanvasTexture {
  const key = 'enemy_skitter_carapace';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#5a3899');
  bg.addColorStop(0.5, '#3b216b');
  bg.addColorStop(1, '#231344');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Overlapping curved beetle carapace scute bands
  for (let i = 0; i < 5; i++) {
    const y = 76 + i * 86;
    ctx.strokeStyle = '#120826';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(256, y + 36, 512, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(136, 255, 108, 0.34)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y + 6);
    ctx.quadraticCurveTo(256, y + 42, 512, y + 6);
    ctx.stroke();
  }

  // Bioluminescent lime warning speckles along flanks
  for (const [sx, sy, sr] of [
    [96, 128, 12],
    [416, 128, 12],
    [130, 224, 15],
    [382, 224, 15],
    [160, 320, 11],
    [352, 320, 11],
  ]) {
    const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    sg.addColorStop(0, 'rgba(182, 255, 112, 0.85)');
    sg.addColorStop(0.6, 'rgba(98, 224, 72, 0.35)');
    sg.addColorStop(1, 'rgba(98, 224, 72, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTex(key, c);
}

/**
 * Sheet-Pan Brute heavy gunmetal/plum siege armor with hazard chevrons,
 * bolted seam lines & battle-scratched metallic edges.
 */
export function getBruteArmorTex(): THREE.CanvasTexture {
  const key = 'enemy_brute_armor';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#5a326f');
  bg.addColorStop(0.45, '#3c2150');
  bg.addColorStop(1, '#241736');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Heavy riveted forged siege steel plate seams (hazard stripes rendered via crisp 3D waist trim -> ZERO stretched chest UV decals!)
  ctx.strokeStyle = '#120a1c';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 476, 214);
  ctx.strokeRect(18, 248, 476, 246);
  ctx.strokeStyle = 'rgba(205, 168, 235, 0.24)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(24, 24);
  ctx.lineTo(488, 24);
  ctx.moveTo(24, 254);
  ctx.lineTo(488, 254);
  ctx.stroke();

  // Subtle comic cross-hatch shading along lower armor bevel
  ctx.strokeStyle = 'rgba(14, 8, 24, 0.36)';
  ctx.lineWidth = 2;
  for (let i = -80; i < 540; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 410);
    ctx.lineTo(i + 68, 496);
    ctx.stroke();
  }

  // Steel battle scratches & bolts
  ctx.strokeStyle = 'rgba(210, 224, 242, 0.36)';
  ctx.lineWidth = 2;
  for (const [x0, y0, x1, y1] of [
    [60, 70, 145, 92],
    [320, 120, 430, 88],
    [110, 290, 210, 345],
    [360, 310, 455, 285],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  for (let rx = 44; rx <= 468; rx += 84) {
    for (const ry of [40, 176, 240]) {
      ctx.fillStyle = '#181024';
      ctx.beginPath();
      ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b6c4da';
      ctx.beginPath();
      ctx.arc(rx - 2, ry - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTex(key, c);
}

/**
 * Commercial Nordic-Ware Half-Sheet Baking Pan Riot Shield texture:
 * brushed seasoned aluminum, oven-scorch patina corners & 6 baked-on chocolate-chip cookie spots!
 */
export function getCookieSheetTex(): THREE.CanvasTexture {
  const key = 'enemy_cookie_sheet';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#d8e0e8');
  bg.addColorStop(0.5, '#b6c0cc');
  bg.addColorStop(1, '#98a3b2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal brushed aluminum grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let y = 0; y < 512; y += 3) ctx.fillRect(0, y, 512, 1);

  // Baked-on amber/brown oven seasoning patina around corners & edges
  for (const [sx, sy, sr] of [
    [40, 40, 140],
    [472, 40, 130],
    [40, 472, 145],
    [472, 472, 150],
  ]) {
    const sg = ctx.createRadialGradient(sx, sy, 10, sx, sy, sr);
    sg.addColorStop(0, 'rgba(122, 68, 24, 0.56)');
    sg.addColorStop(0.6, 'rgba(154, 96, 38, 0.24)');
    sg.addColorStop(1, 'rgba(154, 96, 38, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, 512, 512);
  }

  // Recessed rolled pan perimeter bevel frame
  ctx.strokeStyle = '#5f6a78';
  ctx.lineWidth = 8;
  ctx.strokeRect(22, 22, 468, 468);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, 452, 452);

  // 6 Organic Baked-On Grease & Caramelization Halos aligned EXACTLY to 3D cookie UV positions + Rivet Rim!
  const cookieSpots = [
    [152, 118, 56],
    [360, 122, 60],
    [146, 258, 58],
    [364, 252, 54],
    [156, 396, 62],
    [354, 390, 56],
  ];
  for (const [cx, cy, rad] of cookieSpots) {
    // Organic baked-on parchment grease & caramelized sugar halo
    const hg = ctx.createRadialGradient(cx, cy, 18, cx, cy, rad + 12);
    hg.addColorStop(0, 'rgba(104, 54, 16, 0.72)');
    hg.addColorStop(0.65, 'rgba(148, 86, 30, 0.34)');
    hg.addColorStop(1, 'rgba(148, 86, 30, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(cx, cy, rad + 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pan perimeter industrial rivets & battle dents
  for (const [rx, ry] of [
    [42, 42],
    [256, 36],
    [470, 42],
    [36, 256],
    [476, 256],
    [42, 470],
    [256, 476],
    [470, 470],
  ]) {
    ctx.fillStyle = '#3c4552';
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dce6f2';
    ctx.beginPath();
    ctx.arc(rx - 2, ry - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Battle scratches & plasma scorch blasts from deflecting chef's weapons!
  ctx.strokeStyle = 'rgba(240, 248, 255, 0.45)';
  ctx.lineWidth = 2;
  for (const [x0, y0, x1, y1] of [
    [95, 190, 215, 168],
    [275, 290, 420, 325],
    [180, 430, 310, 412],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  for (const [bx, by, br] of [
    [256, 178, 34],
    [232, 330, 30],
    [392, 188, 24],
  ]) {
    const bg2 = ctx.createRadialGradient(bx, by, 2, bx, by, br);
    bg2.addColorStop(0, 'rgba(16, 18, 26, 0.80)');
    bg2.addColorStop(0.45, 'rgba(44, 244, 230, 0.28)');
    bg2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bg2;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTex(key, c);
}

/**
 * Grand Overlord Gordon-X9 tailored double-breasted plum-slate armored chef coat
 * with vertical gold trim piping, stitched overlap seam & subtle Spider-Verse halftone shading
 * (exact match to gordon_x9_rig_sheet.png).
 */
export function getGordonCoatTex(): THREE.CanvasTexture {
  const key = 'enemy_gordon_coat';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#3e2954');
  bg.addColorStop(0.55, '#2b1c3d');
  bg.addColorStop(1, '#1c122b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Rich plum-slate tailored chef jacket fabric with subtle double-breasted lapel shadow & comic drapery
  // (3D gold piping tubes & buttons provide crisp piping — ZERO duplicate painted vertical yellow stripes!)
  ctx.strokeStyle = 'rgba(16, 8, 28, 0.56)';
  ctx.lineWidth = 5;
  for (const gx of [176, 336]) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 512);
    ctx.stroke();
  }

  // Horizontal armored waist seam shadow
  ctx.strokeStyle = 'rgba(18, 10, 30, 0.62)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 448);
  ctx.lineTo(512, 448);
  ctx.stroke();

  // Subtle comic cloth drapery & cross-hatching along lower coat flaps (gordon_x9_rig_sheet.png)
  ctx.strokeStyle = 'rgba(14, 8, 24, 0.36)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    const cy = 220 + i * 36;
    ctx.beginPath();
    ctx.moveTo(28, cy);
    ctx.quadraticCurveTo(96, cy + 16, 158, cy + 4);
    ctx.moveTo(484, cy);
    ctx.quadraticCurveTo(416, cy + 16, 354, cy + 4);
    ctx.stroke();
  }

  // Subtle Spider-Verse Ben-Day dots on shaded lower flanks
  ctx.fillStyle = 'rgba(14, 8, 26, 0.34)';
  for (let y = 320; y < 440; y += 12) {
    for (let x = 16; x < 160; x += 14) {
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let x = 352; x < 500; x += 14) {
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTex(key, c);
}

/**
 * Gordon-X9 sculpted magenta-chitin critic face skin (smooth comic musculature, zero golf-ball dimples!).
 */
export function getGordonFaceTex(): THREE.CanvasTexture {
  const key = 'enemy_gordon_face';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#d24082');
  bg.addColorStop(0.52, '#ad2866');
  bg.addColorStop(1, '#721644');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Sculpted cheekbone comic shadow shading & halftone dots (gordon_x9_rig_sheet.png)
  for (const [cx, cy, r] of [
    [138, 308, 72],
    [374, 308, 72],
  ]) {
    const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
    cg.addColorStop(0, 'rgba(62, 10, 38, 0.44)');
    cg.addColorStop(1, 'rgba(62, 10, 38, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bold comic brow furrows, angry frown creases & cheekbone cross-hatching (exact gordon_x9_rig_sheet.png!)
  ctx.strokeStyle = 'rgba(44, 6, 26, 0.78)';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(182, 120 + i * 19);
    ctx.quadraticCurveTo(256, 150 + i * 19, 330, 120 + i * 19);
    ctx.stroke();
  }
  // Angry nasolabial snarl folds & jaw shadow hatching
  ctx.strokeStyle = 'rgba(44, 6, 26, 0.65)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(192, 228);
  ctx.quadraticCurveTo(166, 298, 184, 366);
  ctx.moveTo(320, 228);
  ctx.quadraticCurveTo(346, 298, 328, 366);
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = 'rgba(34, 4, 22, 0.42)';
  for (let y = 360; y < 490; y += 10) {
    ctx.beginPath();
    ctx.moveTo(116, y);
    ctx.lineTo(178, y + 18);
    ctx.moveTo(396, y);
    ctx.lineTo(334, y + 18);
    ctx.stroke();
  }

  // Warm subsurface cheek blush highlights
  for (const cx of [185, 327]) {
    const cg = ctx.createRadialGradient(cx, 275, 6, cx, 275, 58);
    cg.addColorStop(0, 'rgba(255, 166, 210, 0.34)');
    cg.addColorStop(1, 'rgba(255, 166, 210, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, 275, 58, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTex(key, c);
}

/**
 * Gordon-X9 12-pleat translucent cyan holographic Chef's Toque texture
 * with crisp vertical flute creases and fine holographic scanlines (never blown-out white!).
 */
export function getHoloToqueTex(): THREE.CanvasTexture {
  const key = 'enemy_gordon_holo_toque';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 256);
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#c2f8ff');
  bg.addColorStop(0.5, '#72e8f8');
  bg.addColorStop(1, '#32bcd8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Radiant translucent hologram pleats + crisp bright horizontal holographic scanlines (exact gordon_x9_rig_sheet.png!)
  const pleats = 12;
  const pw = 512 / pleats;
  for (let i = 0; i < pleats; i++) {
    const x = i * pw;
    const pg = ctx.createLinearGradient(x, 0, x + pw, 0);
    pg.addColorStop(0.0, 'rgba(20, 128, 172, 0.55)');
    pg.addColorStop(0.25, 'rgba(180, 252, 255, 0.35)');
    pg.addColorStop(0.52, 'rgba(255, 255, 255, 0.52)');
    pg.addColorStop(0.84, 'rgba(28, 142, 188, 0.42)');
    pg.addColorStop(1.0, 'rgba(20, 128, 172, 0.55)');
    ctx.fillStyle = pg;
    ctx.fillRect(x, 0, pw, 256);
  }

  // Distinct glowing holographic scanlines & subtle glitch bands
  for (let y = 0; y < 256; y += 5) {
    ctx.fillStyle = y % 20 === 0 ? 'rgba(255, 255, 255, 0.42)' : 'rgba(14, 92, 134, 0.24)';
    ctx.fillRect(0, y, 512, 2);
  }

  // Crisp bright horizontal hatband rim near bottom
  ctx.fillStyle = 'rgba(210, 254, 255, 0.65)';
  ctx.fillRect(0, 206, 512, 6);
  ctx.fillStyle = 'rgba(14, 90, 130, 0.55)';
  ctx.fillRect(0, 212, 512, 4);

  return finalizeTex(key, c);
}

/**
 * Iconic cyan-to-magenta gradient energy Butcher's Cleaver blade (gordon_x9_rig_sheet.png).
 */
export function getCleaverEnergyTex(): THREE.CanvasTexture {
  const key = 'enemy_gordon_cleaver';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 256);
  // Forged dark brushed Damascus gunmetal cleaver body + blazing cyan-to-magenta plasma cutting bevel ONLY along edge!
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0.0, '#121824');
  bg.addColorStop(0.14, '#242e40');
  bg.addColorStop(0.45, '#334056');
  bg.addColorStop(0.68, '#1e283a');
  bg.addColorStop(0.76, '#148cb8');
  bg.addColorStop(0.86, '#38f2ff');
  bg.addColorStop(0.94, '#ff2696');
  bg.addColorStop(1.0, '#ffafe4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Fine forged Damascus steel horizontal brush grain & hammered fuller groove
  for (let y = 26; y < 185; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(180, 210, 238, 0.10)' : 'rgba(8, 12, 20, 0.18)';
    ctx.fillRect(0, y, 256, 1.5);
  }
  // Recessed dark fuller channel with bright machined lower lip
  ctx.fillStyle = 'rgba(10, 14, 22, 0.65)';
  ctx.fillRect(14, 52, 228, 14);
  ctx.fillStyle = 'rgba(165, 220, 245, 0.42)';
  ctx.fillRect(14, 66, 228, 3);

  // Bold diagonal metallic brushed sheen bands across forged steel flat
  ctx.fillStyle = 'rgba(200, 236, 255, 0.24)';
  ctx.beginPath();
  ctx.moveTo(42, 16);
  ctx.lineTo(86, 16);
  ctx.lineTo(22, 215);
  ctx.lineTo(-10, 215);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(170, 212, 240, 0.18)';
  ctx.beginPath();
  ctx.moveTo(154, 16);
  ctx.lineTo(182, 16);
  ctx.lineTo(118, 215);
  ctx.lineTo(90, 215);
  ctx.closePath();
  ctx.fill();

  // Heavy bolted gunmetal spine along top + glowing plasma induction strip + razor plasma cutting bevel + battle nicks!
  ctx.fillStyle = '#121622';
  ctx.fillRect(0, 0, 256, 24);
  for (let rx = 24; rx < 240; rx += 42) {
    ctx.fillStyle = '#5c6c84';
    ctx.beginPath();
    ctx.arc(rx, 12, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8ddf0';
    ctx.beginPath();
    ctx.arc(rx - 1.5, 10.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#52f6ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.lineTo(256, 26);
  ctx.stroke();

  // Glowing plasma energy edge seam separating forged blade from razor superheated edge
  ctx.fillStyle = '#ff1a8c';
  ctx.fillRect(0, 224, 256, 18);
  ctx.fillStyle = '#ffe0f4';
  ctx.fillRect(0, 242, 256, 14);
  ctx.fillStyle = '#0e121e';
  for (const [nx, nw] of [
    [76, 12],
    [168, 10],
  ]) {
    ctx.beginPath();
    ctx.moveTo(nx, 256);
    ctx.lineTo(nx + nw * 0.5, 234);
    ctx.lineTo(nx + nw, 256);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeTex(key, c);
}

/**
 * Crinkled pink fluted paper cupcake liner texture (Pantry Skitter hat!).
 */
export function getCupcakeLinerTex(): THREE.CanvasTexture {
  const key = 'enemy_cupcake_liner';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#ff7eb8';
  ctx.fillRect(0, 0, 256, 128);

  const flutes = 24;
  const fw = 256 / flutes;
  for (let i = 0; i < flutes; i++) {
    const x = i * fw;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 244, 0.35)' : 'rgba(168, 36, 98, 0.36)';
    ctx.fillRect(x, 0, fw, 128);
  }
  // White scalloped top border
  ctx.fillStyle = '#fff5fa';
  ctx.fillRect(0, 0, 256, 10);

  return finalizeTex(key, c);
}

/**
 * Torn flour-and-batter-stained baker's apron canvas with comic cloth folds
 * (exact match to alien_scavenger_rig_sheet.png & act3_mess_hall_v2).
 */
export function getScavengerApronTex(): THREE.CanvasTexture {
  const key = 'enemy_scavenger_apron';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#e8e1d2');
  bg.addColorStop(0.55, '#d5ccb8');
  bg.addColorStop(1, '#b8ad96');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle woven canvas texture
  ctx.fillStyle = 'rgba(72, 58, 40, 0.08)';
  for (let y = 0; y < 512; y += 5) ctx.fillRect(0, y, 512, 1);

  // Bold brown batter, cocoa & oven-grease smudges + dusty flour clouds (alien_scavenger_rig_sheet.png!)
  for (const [sx, sy, sr, col] of [
    [130, 355, 108, 'rgba(116, 78, 44, 0.66)'],
    [372, 388, 118, 'rgba(104, 68, 36, 0.72)'],
    [252, 290, 86, 'rgba(128, 88, 50, 0.48)'],
    [195, 445, 92, 'rgba(98, 66, 36, 0.56)'],
    [168, 158, 72, 'rgba(255, 253, 246, 0.68)'],
    [348, 212, 78, 'rgba(255, 253, 246, 0.58)'],
  ] as const) {
    const g = ctx.createRadialGradient(sx, sy, 8, sx, sy, sr);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Flowing organic vertical drapery fold shadows radiating from waist gathers (ZERO grid lines — exact alien_scavenger_rig_sheet.png!)
  for (const [fx, fw, alpha] of [
    [118, 42, 0.22],
    [228, 36, 0.18],
    [348, 44, 0.24],
    [438, 32, 0.18],
  ]) {
    const fg = ctx.createLinearGradient(fx - fw, 0, fx + fw, 0);
    fg.addColorStop(0, 'rgba(64, 52, 38, 0)');
    fg.addColorStop(0.45, `rgba(48, 38, 28, ${alpha})`);
    fg.addColorStop(0.7, 'rgba(255, 250, 240, 0.14)');
    fg.addColorStop(1, 'rgba(64, 52, 38, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx - fw, 0, fw * 2, 512);
  }

  // Soft curved waist-gather comic ink folds (strictly flowing downward — NO horizontal grid lines!)
  ctx.strokeStyle = 'rgba(26, 22, 18, 0.68)';
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  for (const [x0, y0, cx, cy, x1, y1] of [
    [92, 18, 132, 175, 108, 455],
    [186, 24, 218, 205, 206, 468],
    [326, 22, 304, 195, 322, 462],
    [422, 18, 378, 185, 398, 448],
    [110, 48, 256, 82, 402, 48],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }

  // True transparent ragged cloth rip holes (destination-out alpha cutouts with frayed dark comic ink rims — ZERO opaque grey sticker squares!)
  for (const pts of [
    [
      [340, 318],
      [368, 304],
      [392, 312],
      [404, 358],
      [378, 382],
      [352, 366],
    ],
    [
      [96, 384],
      [124, 362],
      [142, 398],
      [130, 434],
      [102, 428],
    ],
    [
      [252, 432],
      [274, 418],
      [288, 456],
      [258, 464],
    ],
  ]) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.strokeStyle = '#1b1612';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.restore();
  }

  return finalizeTex(key, c);
}

/**
 * Bipedal Vent Stalker dark-teal bioluminescent chitin exoskeleton texture
 * (exact match to act2_corridor predator!).
 */
export function getStalkerChitinTex(): THREE.CanvasTexture {
  const key = 'enemy_stalker_chitin';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#1e424c');
  bg.addColorStop(0.45, '#102830');
  bg.addColorStop(1, '#061016');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // High-contrast organic sinewy biomechanical chitin striations (matte-wet xenomorph shell — ZERO vinyl plastic!)
  for (const [mx, my, mr, col] of [
    [256, 140, 150, 'rgba(48, 124, 138, 0.24)'],
    [130, 260, 110, 'rgba(5, 14, 18, 0.56)'],
    [382, 260, 110, 'rgba(5, 14, 18, 0.56)'],
    [256, 380, 130, 'rgba(6, 16, 22, 0.52)'],
  ] as const) {
    const mg = ctx.createRadialGradient(mx, my, 10, mx, my, mr);
    mg.addColorStop(0, col);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep chitin plate seam striations & fine muscle fiber cross-etching converging toward sternum V
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const y = 52 + i * 54;
    ctx.strokeStyle = 'rgba(2, 8, 12, 0.85)';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(32, y - 28);
    ctx.quadraticCurveTo(156, y + 6, 244, y + 34);
    ctx.moveTo(480, y - 28);
    ctx.quadraticCurveTo(356, y + 6, 268, y + 34);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(72, 210, 224, 0.22)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(44, y - 33);
    ctx.quadraticCurveTo(156, y, 242, y + 28);
    ctx.moveTo(468, y - 33);
    ctx.quadraticCurveTo(356, y, 270, y + 28);
    ctx.stroke();
  }

  // Subtle glowing bioluminescent cyan dorsal/sternum nerve filaments
  ctx.strokeStyle = 'rgba(62, 246, 255, 0.44)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(256, 36);
  ctx.bezierCurveTo(246, 170, 266, 310, 256, 476);
  ctx.stroke();

  return finalizeTex(key, c);
}

/**
 * Gordon-X9 Phase 2/3 Inner Cyber-Chitin Exoskeleton texture
 * (exact match to gordon_x9_rig_sheet.png right side & act4_galley_bridge_boss!).
 */
export function getGordonCyberTex(): THREE.CanvasTexture {
  const key = 'enemy_gordon_cyber';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#504b64');
  bg.addColorStop(0.5, '#332e46');
  bg.addColorStop(1, '#1a1728');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Bold sculpted cyber-armor chest & ab plating (exact right half of gordon_x9_rig_sheet.png!)
  ctx.strokeStyle = '#0c0916';
  ctx.lineWidth = 7;
  ctx.strokeRect(22, 26, 468, 196);
  ctx.strokeRect(48, 242, 416, 74);
  ctx.strokeRect(64, 332, 384, 68);
  ctx.strokeRect(86, 414, 340, 72);

  // Bright metallic bevel highlights on upper cyber-plates
  ctx.strokeStyle = 'rgba(180, 198, 232, 0.36)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(28, 32);
  ctx.lineTo(484, 32);
  ctx.moveTo(54, 248);
  ctx.lineTo(458, 248);
  ctx.moveTo(70, 338);
  ctx.lineTo(442, 338);
  ctx.stroke();

  // Glowing magenta-to-cyan power circuit veins radiating from chest core
  ctx.strokeStyle = '#ff42b6';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(256, 170);
  ctx.lineTo(106, 78);
  ctx.moveTo(256, 170);
  ctx.lineTo(406, 78);
  ctx.moveTo(256, 170);
  ctx.lineTo(256, 476);
  ctx.stroke();

  ctx.strokeStyle = '#58f9ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(256, 170);
  ctx.lineTo(106, 78);
  ctx.moveTo(256, 170);
  ctx.lineTo(406, 78);
  ctx.moveTo(256, 170);
  ctx.lineTo(256, 476);
  ctx.stroke();

  // Gold collar & shoulder armor inlays
  ctx.fillStyle = '#e8b848';
  ctx.fillRect(22, 16, 468, 28);
  ctx.strokeStyle = '#120c1c';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 16, 468, 28);

  return finalizeTex(key, c);
}

/**
 * Cast-iron pyramidal-tooth meat tenderizer hammer head texture for Sheet-Pan Brute!
 */
export function getBruteMalletTex(): THREE.CanvasTexture {
  const key = 'enemy_brute_mallet';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 256);
  const bg = ctx.createLinearGradient(0, 0, 256, 256);
  bg.addColorStop(0, '#5a6475');
  bg.addColorStop(0.5, '#3c4352');
  bg.addColorStop(1, '#252a36');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Waffle-grid meat-tenderizer spikes with inked facets
  const step = 32;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = '#6c778a';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + step, y);
      ctx.lineTo(x + step / 2, y + step / 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#202530';
      ctx.beginPath();
      ctx.moveTo(x, y + step);
      ctx.lineTo(x + step, y + step);
      ctx.lineTo(x + step / 2, y + step / 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#10141c';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, step, step);
    }
  }
  return finalizeTex(key, c);
}

/**
 * Glossy multi-layered arachnid compound amber-gold eye texture (Pantry Skitter — NO flat yellow circle!).
 */
export function getSkitterEyeTex(): THREE.CanvasTexture {
  const key = 'enemy_skitter_eye';
  const cached = enemyTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(54, 48, 6, 64, 64, 60);
  g.addColorStop(0.0, '#fff7b8');
  g.addColorStop(0.28, '#ffd438');
  g.addColorStop(0.68, '#e88210');
  g.addColorStop(0.92, '#5c1e04');
  g.addColorStop(1.0, '#1e0804');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Crisp dark vertical arachnid slit pupil (solid dark so emissiveMap keeps pupil razor-sharp!) + glossy catchlight
  ctx.fillStyle = '#080204';
  ctx.beginPath();
  ctx.ellipse(64, 64, 15, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.ellipse(46, 40, 12, 9, -0.4, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTex(key, c);
}

/**
 * Prewarm all enemy procedural textures once at boot so switching chapters/wings
 * allocates zero new GPU textures (texDelta = 0).
 */
export function prewarmEnemyTextures(): void {
  getQuiltedOvenMittTex(false);
  getQuiltedOvenMittTex(true);
  getTrooperArmorTex();
  getScavengerSkinTex();
  getScavengerHeadSkinTex();
  getScavengerApronTex();
  getStalkerChitinTex();
  getSkitterCarapaceTex();
  getSkitterEyeTex();
  getBruteArmorTex();
  getBruteMalletTex();
  getCookieSheetTex();
  getGordonCoatTex();
  getGordonFaceTex();
  getGordonCyberTex();
  getHoloToqueTex();
  getCleaverEnergyTex();
  getCupcakeLinerTex();
}
