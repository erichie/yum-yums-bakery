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

  // Subtle brushed metal / organic chitin micro-grain + comic cross-hatching in lower bevels!
  ctx.fillStyle = 'rgba(14, 34, 38, 0.14)';
  for (let y = 0; y < 512; y += 6) ctx.fillRect(0, y, 512, 2);
  ctx.strokeStyle = 'rgba(12, 26, 32, 0.34)';
  ctx.lineWidth = 2;
  for (let i = -120; i < 540; i += 14) {
    ctx.beginPath();
    ctx.moveTo(i, 360);
    ctx.lineTo(i + 85, 495);
    ctx.stroke();
  }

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

  // Bold Borderlands hand-inked comic drapery folds sweeping down from waist
  ctx.strokeStyle = 'rgba(24, 20, 16, 0.78)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const [x0, y0, cx, cy, x1, y1] of [
    [68, 26, 152, 185, 122, 448],
    [206, 36, 246, 212, 224, 466],
    [438, 30, 344, 178, 372, 452],
    [88, 122, 242, 184, 412, 116],
    [140, 260, 256, 302, 378, 248],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }

  // Bold jagged dark cloth rip holes with crisp black comic ink borders (exact alien_scavenger_rig_sheet.png!)
  ctx.fillStyle = '#24201c';
  ctx.strokeStyle = '#0d0b0a';
  ctx.lineWidth = 5.5;
  for (const pts of [
    [
      [340, 318],
      [388, 294],
      [404, 358],
      [362, 378],
    ],
    [
      [96, 384],
      [132, 362],
      [142, 428],
      [104, 438],
    ],
  ]) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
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
  bg.addColorStop(0, '#2a5c66');
  bg.addColorStop(0.45, '#163740');
  bg.addColorStop(1, '#08161d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Organic biomechanical wet chitin specular mottling (ZERO orthogonal graph-paper grid!)
  for (const [mx, my, mr, col] of [
    [256, 140, 150, 'rgba(66, 152, 164, 0.28)'],
    [130, 260, 110, 'rgba(8, 22, 28, 0.42)'],
    [382, 260, 110, 'rgba(8, 22, 28, 0.42)'],
    [256, 380, 130, 'rgba(10, 26, 34, 0.36)'],
  ] as const) {
    const mg = ctx.createRadialGradient(mx, my, 10, mx, my, mr);
    mg.addColorStop(0, col);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sweeping organic anatomical muscle/tendon striations converging toward sternum V (matches act2_corridor.jpg!)
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const y = 78 + i * 64;
    ctx.strokeStyle = 'rgba(4, 12, 16, 0.72)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(46, y - 24);
    ctx.quadraticCurveTo(160, y + 8, 244, y + 32);
    ctx.moveTo(466, y - 24);
    ctx.quadraticCurveTo(352, y + 8, 268, y + 32);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(92, 232, 244, 0.26)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(56, y - 29);
    ctx.quadraticCurveTo(160, y + 2, 242, y + 26);
    ctx.moveTo(456, y - 29);
    ctx.quadraticCurveTo(352, y + 2, 270, y + 26);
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
 * Prewarm all enemy procedural textures once at boot so switching chapters/wings
 * allocates zero new GPU textures (texDelta = 0).
 */
export function prewarmEnemyTextures(): void {
  getQuiltedOvenMittTex(false);
  getQuiltedOvenMittTex(true);
  getTrooperArmorTex();
  getScavengerSkinTex();
  getScavengerApronTex();
  getStalkerChitinTex();
  getSkitterCarapaceTex();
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
