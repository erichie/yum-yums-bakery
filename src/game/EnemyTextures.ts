import * as THREE from 'three';

const enemyTexCache = new Map<string, THREE.CanvasTexture>();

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
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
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

  // Crisp bold diamond quilting channels + comic ink stitch lines (reads clearly at gameplay distance!)
  const step = 28;
  for (let i = -256; i < 512; i += step) {
    ctx.strokeStyle = floury ? 'rgba(72, 54, 36, 0.42)' : 'rgba(128, 68, 8, 0.50)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = floury ? 'rgba(42, 30, 20, 0.85)' : 'rgba(64, 30, 4, 0.90)';
    ctx.lineWidth = 2.2;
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

  // Flour smudges (heavier on Scavenger mitt)
  const puffs = floury
    ? [
        [72, 90, 62, 0.65],
        [185, 165, 68, 0.58],
        [120, 210, 52, 0.50],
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

  // Subtle brushed metal / organic chitin micro-grain
  ctx.fillStyle = 'rgba(18, 42, 46, 0.08)';
  for (let y = 0; y < 512; y += 6) ctx.fillRect(0, y, 512, 2);

  // Armored panel plate lines + crisp edge highlight + comic ink seam
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#14262b';
  ctx.strokeRect(20, 20, 472, 216);
  ctx.strokeRect(20, 256, 472, 236);
  ctx.beginPath();
  ctx.moveTo(256, 20);
  ctx.lineTo(256, 492);
  ctx.stroke();

  // Top edge specular bevel
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(145, 245, 236, 0.42)';
  ctx.beginPath();
  ctx.moveTo(24, 24);
  ctx.lineTo(488, 24);
  ctx.moveTo(24, 260);
  ctx.lineTo(488, 260);
  ctx.stroke();

  // Corner armor hex rivets
  for (const [rx, ry] of [
    [42, 42],
    [234, 42],
    [278, 42],
    [470, 42],
    [42, 214],
    [470, 214],
    [42, 278],
    [470, 278],
    [42, 470],
    [470, 470],
  ]) {
    ctx.fillStyle = '#182b33';
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8be4dc';
    ctx.beginPath();
    ctx.arc(rx - 2, ry - 2, 2.6, 0, Math.PI * 2);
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
  bg.addColorStop(0, '#9ba385');
  bg.addColorStop(0.5, '#869072');
  bg.addColorStop(1, '#687158');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle organic mottling
  for (const [mx, my, mr, col] of [
    [120, 110, 68, 'rgba(176, 186, 150, 0.24)'],
    [380, 150, 74, 'rgba(84, 92, 68, 0.22)'],
    [256, 320, 96, 'rgba(170, 180, 144, 0.18)'],
    [90, 400, 64, 'rgba(72, 80, 58, 0.22)'],
  ] as const) {
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
    mg.addColorStop(0, col);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate comic ink ribcage contours & clavicle strokes (matches alien_scavenger_rig_sheet.png)
  ctx.strokeStyle = 'rgba(42, 46, 34, 0.42)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let r = 0; r < 4; r++) {
    const ry = 170 + r * 42;
    ctx.beginPath();
    ctx.moveTo(118, ry - 12);
    ctx.quadraticCurveTo(188, ry + 14, 240, ry - 4);
    ctx.moveTo(394, ry - 12);
    ctx.quadraticCurveTo(324, ry + 14, 272, ry - 4);
    ctx.stroke();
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

  // Heavy riveted armor plate panels
  ctx.strokeStyle = '#120a1c';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 476, 180);
  ctx.strokeRect(18, 218, 476, 276);

  // Industrial kitchen-oven amber/black hazard stripe along waist band
  ctx.save();
  ctx.beginPath();
  ctx.rect(20, 412, 472, 48);
  ctx.clip();
  ctx.fillStyle = '#e89d24';
  ctx.fillRect(20, 412, 472, 48);
  ctx.fillStyle = '#1a1426';
  for (let x = -60; x < 560; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 412);
    ctx.lineTo(x + 22, 412);
    ctx.lineTo(x - 6, 460);
    ctx.lineTo(x - 28, 460);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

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

  // 6 Baked-On Chocolate Chip Cookie Silhouettes (3 rows x 2 cols)!
  const cookieSpots = [
    [152, 118],
    [360, 118],
    [152, 256],
    [360, 256],
    [152, 394],
    [360, 394],
  ];
  for (const [cx, cy] of cookieSpots) {
    // Caramelized grease halo
    const hg = ctx.createRadialGradient(cx, cy, 24, cx, cy, 58);
    hg.addColorStop(0, 'rgba(128, 72, 26, 0.65)');
    hg.addColorStop(0.7, 'rgba(160, 104, 42, 0.25)');
    hg.addColorStop(1, 'rgba(160, 104, 42, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();

    // Baked cookie imprint disc
    const cg = ctx.createRadialGradient(cx - 8, cy - 8, 6, cx, cy, 42);
    cg.addColorStop(0, '#c6843c');
    cg.addColorStop(0.75, '#995c22');
    cg.addColorStop(1, '#683a14');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3e210c';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Chocolate chips
    ctx.fillStyle = '#2c170b';
    for (const [dx, dy, r] of [
      [-14, -10, 5.5],
      [12, -14, 5],
      [2, 4, 6],
      [-16, 14, 4.5],
      [15, 12, 5.5],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Blaster scorch marks from deflecting chef's weapons!
  for (const [bx, by] of [
    [256, 178],
    [232, 330],
  ]) {
    const bg2 = ctx.createRadialGradient(bx, by, 2, bx, by, 28);
    bg2.addColorStop(0, 'rgba(20, 22, 30, 0.72)');
    bg2.addColorStop(0.5, 'rgba(44, 244, 230, 0.24)');
    bg2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bg2;
    ctx.beginPath();
    ctx.arc(bx, by, 28, 0, Math.PI * 2);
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

  // Crisp double-breasted vertical gold-piped armor jacket trim
  ctx.strokeStyle = '#e0b144';
  ctx.lineWidth = 8;
  for (const gx of [176, 336]) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 512);
    ctx.stroke();
  }
  ctx.strokeStyle = '#140b20';
  ctx.lineWidth = 3;
  for (const gx of [170, 182, 330, 342]) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 512);
    ctx.stroke();
  }

  // Horizontal armored waist & pocket seam trim
  ctx.strokeStyle = '#e0b144';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 448);
  ctx.lineTo(512, 448);
  ctx.stroke();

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
  bg.addColorStop(0, '#ea5698');
  bg.addColorStop(0.55, '#c93c7c');
  bg.addColorStop(1, '#8e2458');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sculpted comic brow & cheekbone contour shading
  ctx.strokeStyle = 'rgba(68, 12, 38, 0.38)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(196, 132 + i * 16);
    ctx.quadraticCurveTo(256, 148 + i * 16, 316, 132 + i * 16);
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

  // 12 crisp vertical toque pleats
  const pleats = 12;
  const pw = 512 / pleats;
  for (let i = 0; i < pleats; i++) {
    const x = i * pw;
    const pg = ctx.createLinearGradient(x, 0, x + pw, 0);
    pg.addColorStop(0.0, 'rgba(18, 92, 128, 0.48)');
    pg.addColorStop(0.22, 'rgba(230, 253, 255, 0.25)');
    pg.addColorStop(0.55, 'rgba(255, 255, 255, 0.38)');
    pg.addColorStop(0.85, 'rgba(24, 118, 152, 0.32)');
    pg.addColorStop(1.0, 'rgba(18, 92, 128, 0.48)');
    ctx.fillStyle = pg;
    ctx.fillRect(x, 0, pw, 256);
  }

  // Fine holographic scanlines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  for (let y = 0; y < 256; y += 6) ctx.fillRect(0, y, 512, 2);

  // Horizontal hatband rim near bottom
  ctx.fillStyle = 'rgba(12, 72, 108, 0.45)';
  ctx.fillRect(0, 206, 512, 5);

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
  // Vivid cyan-top to hot-magenta cutting-edge plasma gradient (exact gordon_x9_rig_sheet.png!)
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0.0, '#1e4268');
  bg.addColorStop(0.18, '#38d8f8');
  bg.addColorStop(0.52, '#7ef4ff');
  bg.addColorStop(0.76, '#ff68c8');
  bg.addColorStop(0.92, '#ff2a94');
  bg.addColorStop(1.0, '#ffe8f8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal metallic plasma sheen bands + edge nicks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
  ctx.beginPath();
  ctx.moveTo(42, 0);
  ctx.lineTo(94, 0);
  ctx.lineTo(24, 256);
  ctx.lineTo(-14, 256);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(156, 0);
  ctx.lineTo(186, 0);
  ctx.lineTo(116, 256);
  ctx.lineTo(86, 256);
  ctx.closePath();
  ctx.fill();

  // Dark spine edge & comic battle nicks
  ctx.fillStyle = '#141828';
  ctx.fillRect(0, 0, 256, 14);
  ctx.fillStyle = '#ff2a94';
  ctx.fillRect(0, 224, 256, 18);
  ctx.fillStyle = '#fff5fc';
  ctx.fillRect(0, 240, 256, 16);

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
 * Prewarm all enemy procedural textures once at boot so switching chapters/wings
 * allocates zero new GPU textures (texDelta = 0).
 */
export function prewarmEnemyTextures(): void {
  getQuiltedOvenMittTex(false);
  getQuiltedOvenMittTex(true);
  getTrooperArmorTex();
  getScavengerSkinTex();
  getSkitterCarapaceTex();
  getBruteArmorTex();
  getCookieSheetTex();
  getGordonCoatTex();
  getGordonFaceTex();
  getHoloToqueTex();
  getCleaverEnergyTex();
  getCupcakeLinerTex();
}
