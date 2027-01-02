import * as THREE from 'three';
import { derivePBRMapsFromCanvas } from '../engine/ProceduralPBR';

/**
 * Shared singleton comic-illustrated weapon texture library (pure procedural 512x512 CanvasTextures).
 * Matches the hand-inked Borderlands / Hi-Fi Rush graphic-novel look of all 11 weapon turnarounds
 * while guaranteeing zero runtime GPU texture allocations across weapon/wing switches.
 */

let texBrushedSteel: THREE.CanvasTexture | null = null;
let texWeatheredBrass: THREE.CanvasTexture | null = null;
let texCrimsonAnodized: THREE.CanvasTexture | null = null;
let texVintageCream: THREE.CanvasTexture | null = null;
let texWalnutWood: THREE.CanvasTexture | null = null;
let texFlourMaple: THREE.CanvasTexture | null = null;
let texCastIronWaffle: THREE.CanvasTexture | null = null;
let texFrostingSwirl: THREE.CanvasTexture | null = null;
let texPerforatedBarrel: THREE.CanvasTexture | null = null;
let texCryoBubble: THREE.CanvasTexture | null = null;
let texSifterSteel: THREE.CanvasTexture | null = null;

function makeRng(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  repeatS = true,
  repeatT = true,
  pbrOpts?: {
    key: string;
    normalStrength: number;
    baseRoughness: number;
    roughnessSpread: number;
    normalScale?: number;
    invertHeight?: boolean;
  }
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = repeatS ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatT ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.userData.sharedCached = true;
  if (pbrOpts) {
    const derived = derivePBRMapsFromCanvas(`wpn_${pbrOpts.key}`, canvas, {
      normalStrength: pbrOpts.normalStrength,
      baseRoughness: pbrOpts.baseRoughness,
      roughnessSpread: pbrOpts.roughnessSpread,
      invertHeight: pbrOpts.invertHeight,
      downsample: 2,
    });
    tex.userData.derivedPBR = {
      normalMap: derived.normalMap,
      roughnessMap: derived.roughnessMap,
      normalScale: pbrOpts.normalScale ?? 0.9,
    };
  }
  return tex;
}

/** Anisotropic brushed stainless steel w/ comic highlight bands, micro-scratches & faint flour dust */
export function getBrushedSteelTex(): THREE.CanvasTexture {
  if (texBrushedSteel) return texBrushedSteel;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(1041);

  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.0, '#9aa5b2');
  g.addColorStop(0.22, '#dde5ee');
  g.addColorStop(0.36, '#f6f9fc');
  g.addColorStop(0.55, '#aeb8c4');
  g.addColorStop(0.78, '#cfd8e3');
  g.addColorStop(1.0, '#9aa5b2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Fine directional brushed metal streaks
  for (let i = 0; i < 650; i++) {
    const y = rand() * H;
    const len = 60 + rand() * 240;
    const x = rand() * W;
    const bright = rand() > 0.5;
    ctx.strokeStyle = bright ? `rgba(255,255,255,${0.08 + rand() * 0.14})` : `rgba(42,50,62,${0.06 + rand() * 0.12})`;
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rand() - 0.5) * 2.5);
    ctx.stroke();
  }

  // Hand-inked comic surface scuff & hatch marks
  ctx.strokeStyle = 'rgba(30, 34, 42, 0.28)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 42; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const ang = (rand() - 0.5) * 0.7;
    const len = 12 + rand() * 34;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Subtle baker's flour smudge patches near bottom edge
  for (let i = 0; i < 6; i++) {
    const fx = rand() * W;
    const fy = H * (0.65 + rand() * 0.35);
    const fr = 24 + rand() * 48;
    const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
    fg.addColorStop(0, 'rgba(255, 250, 240, 0.26)');
    fg.addColorStop(1, 'rgba(255, 250, 240, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }

  texBrushedSteel = finalizeTex(c, true, true, {
    key: 'brushedSteel',
    normalStrength: 1.55,
    baseRoughness: 0.24,
    roughnessSpread: 0.22,
    normalScale: 0.65,
  });
  return texBrushedSteel;
}

/** Weathered machined brushed-steel Flour Sifter drum w/ stamped measurement lines, comic rivets & flour dust */
export function getSifterSteelTex(): THREE.CanvasTexture {
  if (texSifterSteel) return texSifterSteel;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(2083);

  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.0, '#8d96a2');
  g.addColorStop(0.2, '#cfd6df');
  g.addColorStop(0.35, '#eef2f6');
  g.addColorStop(0.55, '#9ea7b4');
  g.addColorStop(0.8, '#c6ced8');
  g.addColorStop(1.0, '#8d96a2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Horizontal brushed lathe grain
  for (let i = 0; i < 520; i++) {
    const y = rand() * H;
    ctx.strokeStyle = rand() > 0.5 ? `rgba(255,255,255,${0.06 + rand() * 0.12})` : `rgba(38,44,54,${0.06 + rand() * 0.11})`;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Embossed horizontal stainless measurement ribs (3 rings w/ crisp comic ink shadow + highlight)
  for (const ry of [136, 256, 376]) {
    ctx.fillStyle = 'rgba(28, 32, 38, 0.52)';
    ctx.fillRect(0, ry - 2, W, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.fillRect(0, ry + 2, W, 3);
  }

  // Vertical riveted seam line + comic rivets
  ctx.strokeStyle = 'rgba(26, 28, 34, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(42, 0);
  ctx.lineTo(42, H);
  ctx.stroke();
  for (let ry = 44; ry < H; ry += 72) {
    ctx.fillStyle = '#363d48';
    ctx.beginPath();
    ctx.arc(54, ry, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dce3ec';
    ctx.beginPath();
    ctx.arc(53, ry - 1, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tasteful stamped vintage "3 CUP / 2 CUP / 1 CUP" etching in weathered charcoal-steel (NOT garish red!)
  ctx.fillStyle = 'rgba(42, 46, 54, 0.68)';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('3 CUP', W * 0.45, 126);
  ctx.fillText('2 CUP', W * 0.45, 246);
  ctx.fillText('1 CUP', W * 0.45, 366);

  // Subtle flour dust & comic cross-hatch wear
  for (let i = 0; i < 14; i++) {
    const fx = rand() * W;
    const fy = rand() * H;
    const fr = 24 + rand() * 52;
    const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
    fg.addColorStop(0, 'rgba(255, 251, 244, 0.34)');
    fg.addColorStop(1, 'rgba(255, 251, 244, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(32, 34, 42, 0.34)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 48; i++) {
    const x = rand() * W;
    const y = rand() * H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10 + rand() * 20, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }

  texSifterSteel = finalizeTex(c, true, true, {
    key: 'sifterSteel',
    normalStrength: 1.85,
    baseRoughness: 0.28,
    roughnessSpread: 0.26,
    normalScale: 0.72,
  });
  return texSifterSteel;
}

/** Machined weathered brass w/ golden specular ridges, oil patina & comic ink bevel scratches */
export function getWeatheredBrassTex(): THREE.CanvasTexture {
  if (texWeatheredBrass) return texWeatheredBrass;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(3119);

  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.0, '#8f6928');
  g.addColorStop(0.24, '#d9af54');
  g.addColorStop(0.38, '#f5d98a');
  g.addColorStop(0.58, '#a67c32');
  g.addColorStop(0.82, '#cfa34a');
  g.addColorStop(1.0, '#8f6928');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 380; i++) {
    const y = rand() * H;
    ctx.strokeStyle = rand() > 0.45 ? `rgba(255,242,190,${0.08 + rand() * 0.14})` : `rgba(54,34,10,${0.08 + rand() * 0.14})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y + (rand() - 0.5) * 2);
    ctx.stroke();
  }

  // Warm café oil patina smudges + comic ink panel seams
  for (let i = 0; i < 16; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 20 + rand() * 55;
    const pg = ctx.createRadialGradient(x, y, 2, x, y, r);
    pg.addColorStop(0, 'rgba(66, 38, 12, 0.24)');
    pg.addColorStop(1, 'rgba(66, 38, 12, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(38, 22, 8, 0.55)';
  ctx.lineWidth = 2.2;
  for (const ry of [128, 256, 384]) {
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(W, ry);
    ctx.stroke();
  }

  texWeatheredBrass = finalizeTex(c, true, true, {
    key: 'weatheredBrass',
    normalStrength: 1.75,
    baseRoughness: 0.28,
    roughnessSpread: 0.26,
    normalScale: 0.75,
  });
  return texWeatheredBrass;
}

/** Rich ruby-crimson brushed anodized aluminum (Siphon bottle, Mixer lower body, Torch red band) */
export function getCrimsonAnodizedTex(): THREE.CanvasTexture {
  if (texCrimsonAnodized) return texCrimsonAnodized;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(4229);

  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.0, '#781418');
  g.addColorStop(0.22, '#c8262b');
  g.addColorStop(0.36, '#ea5652');
  g.addColorStop(0.55, '#9d1b20');
  g.addColorStop(0.8, '#c22429');
  g.addColorStop(1.0, '#781418');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical brushed anodized streaks + crisp white specular comic glint line
  for (let i = 0; i < 420; i++) {
    const x = rand() * W;
    ctx.strokeStyle = rand() > 0.5 ? `rgba(255,210,200,${0.05 + rand() * 0.1})` : `rgba(48,8,10,${0.06 + rand() * 0.1})`;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  const sheen = ctx.createLinearGradient(W * 0.28, 0, W * 0.42, 0);
  sheen.addColorStop(0, 'rgba(255,220,210,0)');
  sheen.addColorStop(0.5, 'rgba(255,230,220,0.28)');
  sheen.addColorStop(1, 'rgba(255,220,210,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(W * 0.28, 0, W * 0.14, H);

  // Delicate comic wear ticks & chipped-edge micro-scratches
  ctx.strokeStyle = 'rgba(255, 226, 214, 0.34)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 28; i++) {
    const x = rand() * W;
    const y = rand() * H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 26, y + (rand() - 0.5) * 18);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(42, 10, 12, 0.42)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    const x = rand() * W;
    const y = rand() * H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12 + rand() * 18, y + (rand() - 0.5) * 10);
    ctx.stroke();
  }

  texCrimsonAnodized = finalizeTex(c, true, true, {
    key: 'crimsonAnodized',
    normalStrength: 1.45,
    baseRoughness: 0.22,
    roughnessSpread: 0.20,
    normalScale: 0.58,
  });
  return texCrimsonAnodized;
}

/** 1950s vintage cream appliance enamel w/ warm gradient, subtle scuffs & comic ink seam accents */
export function getVintageCreamEnamelTex(): THREE.CanvasTexture {
  if (texVintageCream) return texVintageCream;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(5347);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, '#fbf5e4');
  g.addColorStop(0.45, '#efe4cb');
  g.addColorStop(0.85, '#d5c6a8');
  g.addColorStop(1.0, '#bfa98a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Subtle baked-in kitchen patina & soft warm shading
  for (let i = 0; i < 22; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 24 + rand() * 58;
    const pg = ctx.createRadialGradient(x, y, 2, x, y, r);
    pg.addColorStop(0, 'rgba(138, 112, 82, 0.14)');
    pg.addColorStop(1, 'rgba(138, 112, 82, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp comic ink micro-scratches & panel line accents
  ctx.strokeStyle = 'rgba(54, 42, 30, 0.34)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 36; i++) {
    const x = rand() * W;
    const y = rand() * H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12 + rand() * 24, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }

  texVintageCream = finalizeTex(c, true, true, {
    key: 'vintageCream',
    normalStrength: 1.35,
    baseRoughness: 0.24,
    roughnessSpread: 0.20,
    normalScale: 0.52,
  });
  return texVintageCream;
}

/** Hand-inked dark walnut / Pakkawood grain w/ warm amber highlights (Knife, Steam Wand, Waffle, Boomerang) */
export function getWalnutWoodTex(): THREE.CanvasTexture {
  if (texWalnutWood) return texWalnutWood;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(6421);

  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.0, '#442616');
  g.addColorStop(0.32, '#6d3f24');
  g.addColorStop(0.55, '#7e4a2b');
  g.addColorStop(0.82, '#57311c');
  g.addColorStop(1.0, '#442616');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Flowing comic wood grain ribbons
  for (let i = 0; i < 85; i++) {
    const x = rand() * W;
    const dark = rand() > 0.32;
    ctx.strokeStyle = dark ? `rgba(28, 14, 7, ${0.26 + rand() * 0.36})` : `rgba(176, 114, 68, ${0.18 + rand() * 0.24})`;
    ctx.lineWidth = 1.2 + rand() * 2.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const wave = (rand() - 0.5) * 28;
    ctx.bezierCurveTo(x + wave, H * 0.33, x - wave, H * 0.66, x + (rand() - 0.5) * 10, H);
    ctx.stroke();
  }

  texWalnutWood = finalizeTex(c, true, true, {
    key: 'walnutWood',
    normalStrength: 2.05,
    baseRoughness: 0.54,
    roughnessSpread: 0.24,
    normalScale: 0.85,
  });
  return texWalnutWood;
}

/** Warm golden flour-dusted maple hardwood grain (Heavy Wooden Rolling Pin turnaround!) */
export function getFlourMapleTex(): THREE.CanvasTexture {
  if (texFlourMaple) return texFlourMaple;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(7517);

  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.0, '#b58450');
  g.addColorStop(0.28, '#ddb17a');
  g.addColorStop(0.52, '#eac38f');
  g.addColorStop(0.78, '#c99862');
  g.addColorStop(1.0, '#b58450');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Flowing maple wood grain streaks
  for (let i = 0; i < 95; i++) {
    const y = rand() * H;
    ctx.strokeStyle = rand() > 0.3 ? `rgba(98, 58, 26, ${0.18 + rand() * 0.28})` : `rgba(255, 236, 204, ${0.16 + rand() * 0.22})`;
    ctx.lineWidth = 1.2 + rand() * 2.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    const w = (rand() - 0.5) * 22;
    ctx.bezierCurveTo(W * 0.33, y + w, W * 0.66, y - w, W, y + (rand() - 0.5) * 8);
    ctx.stroke();
  }

  // Chalky white baker's flour smudges & powdery patches (matches rolling_pin_turnaround_v2!)
  for (let i = 0; i < 16; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 24 + rand() * 54;
    const fg = ctx.createRadialGradient(x, y, 4, x, y, r);
    fg.addColorStop(0, 'rgba(255, 250, 240, 0.52)');
    fg.addColorStop(0.6, 'rgba(252, 246, 236, 0.24)');
    fg.addColorStop(1, 'rgba(252, 246, 236, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  texFlourMaple = finalizeTex(c, true, true, {
    key: 'flourMaple',
    normalStrength: 1.85,
    baseRoughness: 0.62,
    roughnessSpread: 0.26,
    normalScale: 0.80,
  });
  return texFlourMaple;
}

/** Pebbled dark charcoal cast-iron surface w/ metallic edge sheen & deep comic cross-hatching (Waffle Iron Shield) */
export function getCastIronWaffleTex(): THREE.CanvasTexture {
  if (texCastIronWaffle) return texCastIronWaffle;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(8623);

  const g = ctx.createRadialGradient(W * 0.45, H * 0.42, 24, W * 0.5, H * 0.5, W * 0.58);
  g.addColorStop(0.0, '#464a52');
  g.addColorStop(0.55, '#2e3138');
  g.addColorStop(1.0, '#1c1e24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Pebbled seasoned cast-iron stipple grain
  for (let i = 0; i < 2400; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 0.8 + rand() * 2.0;
    ctx.fillStyle = rand() > 0.5 ? `rgba(110,118,132,${0.08 + rand() * 0.14})` : `rgba(10,12,16,${0.14 + rand() * 0.2})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle baked-in comic waffle grid lines & bevel highlights
  ctx.strokeStyle = 'rgba(18, 20, 24, 0.65)';
  ctx.lineWidth = 3;
  for (let p = 64; p < W; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, H);
    ctx.moveTo(0, p);
    ctx.lineTo(W, p);
    ctx.stroke();
  }

  texCastIronWaffle = finalizeTex(c, true, true, {
    key: 'castIronWaffle',
    normalStrength: 2.65,
    baseRoughness: 0.44,
    roughnessSpread: 0.28,
    normalScale: 1.05,
  });
  return texCastIronWaffle;
}

/** Vivid diagonal swirled strawberry-and-cream buttercream + crinkled glossy cellophane streaks (Frosting Piping Bag!) */
export function getFrostingSwirlTex(): THREE.CanvasTexture {
  if (texFrostingSwirl) return texFrostingSwirl;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(9127);

  // Clean glossy pastel strawberry-pink buttercream base (ZERO raw bacon striping!)
  const baseGrad = ctx.createLinearGradient(0, 0, W, H);
  baseGrad.addColorStop(0.0, '#ff8eb8');
  baseGrad.addColorStop(0.35, '#ffa6c8');
  baseGrad.addColorStop(0.68, '#ff84b2');
  baseGrad.addColorStop(1.0, '#f472a4');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle soft-blended diagonal whipped-cream sheen ribbons (glossy pastry vinyl pleats!)
  for (let band = -2; band < 10; band++) {
    const yBase = band * 64;
    const sw = ctx.createLinearGradient(0, yBase - 14, 0, yBase + 22);
    sw.addColorStop(0.0, 'rgba(255, 242, 248, 0)');
    sw.addColorStop(0.5, 'rgba(255, 246, 251, 0.34)');
    sw.addColorStop(1.0, 'rgba(255, 242, 248, 0)');
    ctx.fillStyle = sw;
    ctx.beginPath();
    ctx.moveTo(-20, yBase);
    for (let x = -20; x <= W + 20; x += 32) {
      const wy = yBase + Math.sin(x * 0.016 + band * 0.9) * 8 + x * 0.28;
      ctx.lineTo(x, wy);
    }
    for (let x = W + 20; x >= -20; x -= 32) {
      const wy = yBase + 24 + Math.sin(x * 0.016 + band * 0.9) * 8 + x * 0.28;
      ctx.lineTo(x, wy);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Glossy crinkled translucent cellophane plastic crease lines (matches viewmodel_keyframe_v3!)
  for (let i = 0; i < 28; i++) {
    const x0 = rand() * W;
    const y0 = rand() * H;
    const len = 60 + rand() * 160;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 2.2 + rand() * 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + len * 0.5, y0 + (rand() - 0.5) * 32, x0 + len, y0 + (rand() - 0.5) * 24);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(92, 26, 52, 0.38)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0 + 2, y0 + 3);
    ctx.quadraticCurveTo(x0 + len * 0.5 + 2, y0 + (rand() - 0.5) * 28 + 3, x0 + len + 2, y0 + (rand() - 0.5) * 20 + 3);
    ctx.stroke();
  }

  texFrostingSwirl = finalizeTex(c, true, true, {
    key: 'frostingSwirl',
    normalStrength: 1.85,
    baseRoughness: 0.52,
    roughnessSpread: 0.22,
    normalScale: 0.68,
  });
  return texFrostingSwirl;
}

/** Perforated brushed stainless steel heat-shield sleeve w/ crisp circular vent holes (Kitchen Blowtorch!) */
export function getPerforatedBarrelTex(): THREE.CanvasTexture {
  if (texPerforatedBarrel) return texPerforatedBarrel;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.0, '#858f9c');
  g.addColorStop(0.24, '#dbe3ed');
  g.addColorStop(0.42, '#f5f8fc');
  g.addColorStop(0.68, '#9aa5b4');
  g.addColorStop(1.0, '#858f9c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Subtle straw -> violet -> blue heat-temper patina along muzzle top of shroud!
  const heatGrad = ctx.createLinearGradient(0, 0, 0, H * 0.34);
  heatGrad.addColorStop(0.0, 'rgba(64, 96, 178, 0.42)');
  heatGrad.addColorStop(0.45, 'rgba(138, 86, 152, 0.28)');
  heatGrad.addColorStop(0.82, 'rgba(196, 148, 72, 0.22)');
  heatGrad.addColorStop(1.0, 'rgba(196, 148, 72, 0.0)');
  ctx.fillStyle = heatGrad;
  ctx.fillRect(0, 0, W, H * 0.34);

  // Staggered grid of deeply machined circular thermal vent holes w/ directional metallic countersink bevel!
  const cols = 10;
  const rows = 7;
  for (let r = 0; r < rows; r++) {
    const y = 52 + r * 66;
    const xOff = (r % 2) * 25;
    for (let col = 0; col < cols; col++) {
      const x = ((col * 51 + xOff) % W);
      // Outer countersink machined chamfer ring
      ctx.fillStyle = 'rgba(24, 28, 36, 0.45)';
      ctx.beginPath();
      ctx.arc(x, y, 16.5, 0, Math.PI * 2);
      ctx.fill();
      // Deep black recessed vent interior
      ctx.fillStyle = '#0d1016';
      ctx.beginPath();
      ctx.arc(x, y, 13.0, 0, Math.PI * 2);
      ctx.fill();
      // Bright crisp metallic catchlight on lower-right inner countersink lip!
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x, y, 14.2, 0.15, Math.PI * 0.92);
      ctx.stroke();
      // Dark upper-left shadow undercut
      ctx.strokeStyle = 'rgba(12, 14, 20, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, 13.6, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
  }

  texPerforatedBarrel = finalizeTex(c, true, true, {
    key: 'perforatedBarrel',
    normalStrength: 2.95,
    baseRoughness: 0.26,
    roughnessSpread: 0.36,
    normalScale: 1.12,
  });
  return texPerforatedBarrel;
}

/** Pressurized glowing aqua/cyan cryo-liquid w/ effervescent rising bubbles & glass highlight (Steam Wand, Siphon, Mixer) */
export function getCryoBubbleTex(): THREE.CanvasTexture {
  if (texCryoBubble) return texCryoBubble;
  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(9941);

  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0.0, '#16b8c4');
  g.addColorStop(0.35, '#4ef2f0');
  g.addColorStop(0.68, '#28d6dc');
  g.addColorStop(1.0, '#149aa8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Bright vertical glass reflection streak
  ctx.fillStyle = 'rgba(225, 255, 255, 0.45)';
  ctx.fillRect(W * 0.18, 0, W * 0.14, H);

  // Crisp rising pressurized cryo-bubbles
  for (let i = 0; i < 64; i++) {
    const bx = rand() * W;
    const by = rand() * H;
    const br = 2.5 + rand() * 8.5;
    ctx.fillStyle = `rgba(215, 255, 255, ${0.35 + rand() * 0.45})`;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 120, 136, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  texCryoBubble = finalizeTex(c, true, true, {
    key: 'cryoBubble',
    normalStrength: 1.65,
    baseRoughness: 0.14,
    roughnessSpread: 0.14,
    normalScale: 0.55,
  });
  return texCryoBubble;
}

/** Pre-warms every cached procedural weapon texture on the GPU so runtime switching has delta=0 texture leaks. */
export function prewarmWeaponTextures(renderer: THREE.WebGLRenderer): void {
  const all = [
    getBrushedSteelTex(),
    getSifterSteelTex(),
    getWeatheredBrassTex(),
    getCrimsonAnodizedTex(),
    getVintageCreamEnamelTex(),
    getWalnutWoodTex(),
    getFlourMapleTex(),
    getCastIronWaffleTex(),
    getFrostingSwirlTex(),
    getPerforatedBarrelTex(),
    getCryoBubbleTex(),
  ];
  for (const t of all) {
    renderer.initTexture(t);
    const derived = t.userData?.derivedPBR as { normalMap?: THREE.Texture; roughnessMap?: THREE.Texture } | undefined;
    if (derived?.normalMap) renderer.initTexture(derived.normalMap);
    if (derived?.roughnessMap) renderer.initTexture(derived.roughnessMap);
  }
}
