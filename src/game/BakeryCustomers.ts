import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline } from '../engine/SpiderVerseShader';
import { PhysicsWorld } from '../engine/PhysicsWorld';

let cachedOrderSignTex: THREE.CanvasTexture | null = null;
let cachedOpenSignTex: THREE.CanvasTexture | null = null;
let cachedClosedSignTex: THREE.CanvasTexture | null = null;
let cachedAFrameTex: THREE.CanvasTexture | null = null;
let cachedWelcomeMatTex: THREE.CanvasTexture | null = null;
let cachedRegisterDialTex: THREE.CanvasTexture | null = null;
let cachedPoster1Tex: THREE.CanvasTexture | null = null;
let cachedPoster2Tex: THREE.CanvasTexture | null = null;
let cachedSteamWispTex: THREE.CanvasTexture | null = null;
let cachedCafeMarbleTex: THREE.CanvasTexture | null = null;
let cachedFernFrondTex: THREE.CanvasTexture | null = null;
let cachedTipLabelTex: THREE.CanvasTexture | null = null;
let cachedCafeRugTex: THREE.CanvasTexture | null = null;
let cachedSconceGlowTex: THREE.CanvasTexture | null = null;

function getFernFrondTex(): THREE.CanvasTexture {
  if (cachedFernFrondTex) return cachedFernFrondTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);
  // Central arched botanical fern stem
  ctx.strokeStyle = '#255234';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 12);
  ctx.quadraticCurveTo(132, 256, 128, 496);
  ctx.stroke();
  // 14 pairs of lush serrated fern leaflets tapering cleanly toward tip!
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const y = 34 + t * 435;
    const span = (1.0 - t * 0.68) * (0.45 + Math.sin(t * Math.PI) * 0.65) * 108;
    const leafH = 15 + (1 - t) * 8;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(128, y);
      ctx.rotate(side * (0.28 + t * 0.16));
      const g = ctx.createLinearGradient(0, 0, side * span, 0);
      g.addColorStop(0.0, '#1e4d30');
      g.addColorStop(0.55, '#347a4a');
      g.addColorStop(1.0, '#5ea86a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * span * 0.5, -leafH, side * span, -2);
      ctx.quadraticCurveTo(side * span * 0.5, leafH * 0.72, 0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  cachedFernFrondTex = new THREE.CanvasTexture(c);
  cachedFernFrondTex.colorSpace = THREE.SRGBColorSpace;
  return cachedFernFrondTex;
}

function getTipLabelTex(): THREE.CanvasTexture {
  if (cachedTipLabelTex) return cachedTipLabelTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff5dc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#2d180a';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#140a04';
  ctx.font = 'bold 62px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TIPS', 128, 52);
  ctx.fillStyle = '#7c2418';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('★ THANK YOU! ★', 128, 98);
  cachedTipLabelTex = new THREE.CanvasTexture(c);
  cachedTipLabelTex.colorSpace = THREE.SRGBColorSpace;
  return cachedTipLabelTex;
}

function getCafeRugTex(): THREE.CanvasTexture {
  if (cachedCafeRugTex) return cachedCafeRugTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6b2228';
  ctx.fillRect(0, 0, 512, 512);
  // Warm Persian/Parisian bistro woven border
  ctx.strokeStyle = '#d4a254';
  ctx.lineWidth = 18;
  ctx.strokeRect(24, 24, 464, 464);
  ctx.strokeStyle = '#1f3b38';
  ctx.lineWidth = 14;
  ctx.strokeRect(52, 52, 408, 408);
  ctx.strokeStyle = '#e5c686';
  ctx.lineWidth = 5;
  ctx.strokeRect(72, 72, 368, 368);
  // Subtle geometric diamond weave in center
  ctx.strokeStyle = 'rgba(229, 198, 134, 0.28)';
  ctx.lineWidth = 3;
  for (let y = 96; y <= 416; y += 64) {
    for (let x = 96; x <= 416; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y - 22);
      ctx.lineTo(x + 22, y);
      ctx.lineTo(x, y + 22);
      ctx.lineTo(x - 22, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  cachedCafeRugTex = new THREE.CanvasTexture(c);
  cachedCafeRugTex.colorSpace = THREE.SRGBColorSpace;
  return cachedCafeRugTex;
}

function getSconceGlowTex(): THREE.CanvasTexture {
  if (cachedSconceGlowTex) return cachedSconceGlowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 224, 148, 0.72)');
  g.addColorStop(0.45, 'rgba(242, 168, 72, 0.28)');
  g.addColorStop(1.0, 'rgba(220, 130, 40, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedSconceGlowTex = new THREE.CanvasTexture(c);
  cachedSconceGlowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedSconceGlowTex;
}

function getSteamWispTex(): THREE.CanvasTexture {
  if (cachedSteamWispTex) return cachedSteamWispTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 58);
  g.addColorStop(0.0, 'rgba(255, 250, 240, 0.55)');
  g.addColorStop(0.45, 'rgba(246, 240, 232, 0.24)');
  g.addColorStop(1.0, 'rgba(240, 236, 230, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedSteamWispTex = new THREE.CanvasTexture(c);
  cachedSteamWispTex.colorSpace = THREE.SRGBColorSpace;
  return cachedSteamWispTex;
}

function getOrderSignTex(): THREE.CanvasTexture {
  if (cachedOrderSignTex) return cachedOrderSignTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b2c26';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#d6a44c';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 228);
  ctx.strokeStyle = 'rgba(214, 164, 76, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(26, 26, 972, 204);
  ctx.fillStyle = '#fff5dc';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ORDER HERE', 512, 102);
  ctx.fillStyle = '#f2b862';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('★  FRESH ARTISAN PASTRIES & ESPRESSO  ★', 512, 182);
  cachedOrderSignTex = new THREE.CanvasTexture(c);
  cachedOrderSignTex.colorSpace = THREE.SRGBColorSpace;
  cachedOrderSignTex.anisotropy = 8;
  return cachedOrderSignTex;
}

function getOpenSignTex(): THREE.CanvasTexture {
  if (cachedOpenSignTex) return cachedOpenSignTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#144233';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#e8ba58';
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.fillStyle = '#fff7e0';
  ctx.font = 'bold 104px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OPEN', 256, 108);
  ctx.fillStyle = '#ffcf72';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('COME ON IN • FRESH BATCHES!', 256, 192);
  cachedOpenSignTex = new THREE.CanvasTexture(c);
  cachedOpenSignTex.colorSpace = THREE.SRGBColorSpace;
  return cachedOpenSignTex;
}

function getClosedSignTex(): THREE.CanvasTexture {
  if (cachedClosedSignTex) return cachedClosedSignTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5c1b22';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#e6c48c';
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.fillStyle = '#fff3df';
  ctx.font = 'bold 90px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CLOSED', 256, 108);
  ctx.fillStyle = '#f4c890';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('BAKING MORE MAGIC AT 6 AM', 256, 192);
  cachedClosedSignTex = new THREE.CanvasTexture(c);
  cachedClosedSignTex.colorSpace = THREE.SRGBColorSpace;
  return cachedClosedSignTex;
}

function getAFrameTex(): THREE.CanvasTexture {
  if (cachedAFrameTex) return cachedAFrameTex;
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 1152;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#182321';
  ctx.fillRect(0, 0, 768, 1152);
  ctx.strokeStyle = 'rgba(245, 236, 214, 0.65)';
  ctx.lineWidth = 9;
  ctx.strokeRect(32, 32, 704, 1088);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd47e';
  ctx.font = 'bold 68px Georgia, serif';
  ctx.fillText("TODAY'S SPECIALS", 384, 142);
  ctx.strokeStyle = '#e8a852';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(92, 194);
  ctx.lineTo(676, 194);
  ctx.stroke();

  const items = [
    ['GALAXY COOKIES', '$4 / $12 BOX'],
    ['VELVET STAR CAKE', '$28 WHOLE'],
    ['TORCHED BRÛLÉE', '$9 FRESH'],
    ['ESPRESSO & LATTE', '$5 HOT'],
  ];
  items.forEach(([name, price], i) => {
    const y = 324 + i * 176;
    ctx.fillStyle = '#fbf5e8';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText(name, 384, y);
    ctx.fillStyle = '#f8c370';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText(price, 384, y + 60);
  });
  ctx.fillStyle = '#92e2d2';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('★ VOTED BEST IN THE GALAXY ★', 384, 1044);
  cachedAFrameTex = new THREE.CanvasTexture(c);
  cachedAFrameTex.colorSpace = THREE.SRGBColorSpace;
  cachedAFrameTex.anisotropy = 8;
  return cachedAFrameTex;
}

function getWelcomeMatTex(): THREE.CanvasTexture {
  if (cachedWelcomeMatTex) return cachedWelcomeMatTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9a6c3c';
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(32,18,8,0.22)' : 'rgba(224,186,132,0.16)';
    ctx.fillRect((i * 53) % 512, (i * 89) % 256, 6, 3);
  }
  ctx.strokeStyle = '#0d0602';
  ctx.lineWidth = 18;
  ctx.strokeRect(16, 16, 480, 224);
  ctx.fillStyle = '#0d0602';
  ctx.font = 'bold 74px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText("YUM YUM'S", 256, 102);
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('WELCOME IN!', 256, 182);
  cachedWelcomeMatTex = new THREE.CanvasTexture(c);
  cachedWelcomeMatTex.colorSpace = THREE.SRGBColorSpace;
  return cachedWelcomeMatTex;
}

function getRegisterDialTex(): THREE.CanvasTexture {
  if (cachedRegisterDialTex) return cachedRegisterDialTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181410';
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#f8f0d4';
  ctx.fillRect(14, 14, 228, 68);
  ctx.fillStyle = '#1c1814';
  ctx.font = 'bold 44px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$12.00', 128, 50);
  cachedRegisterDialTex = new THREE.CanvasTexture(c);
  cachedRegisterDialTex.colorSpace = THREE.SRGBColorSpace;
  return cachedRegisterDialTex;
}

function getVintagePosterTex(variant: 1 | 2): THREE.CanvasTexture {
  if (variant === 1 && cachedPoster1Tex) return cachedPoster1Tex;
  if (variant === 2 && cachedPoster2Tex) return cachedPoster2Tex;
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Warm aged vintage Parisian parchment paper (zero harsh sterile white!)
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, variant === 1 ? '#e2caa0' : '#d8cab0');
  bg.addColorStop(1, variant === 1 ? '#cfa97a' : '#c4b092');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 384, 512);

  // Ornate Art-Nouveau double frame with corner rosettes
  ctx.strokeStyle = variant === 1 ? '#6e231c' : '#1b3e3a';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 352, 480);
  ctx.strokeStyle = '#a87c3b';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 328, 456);

  // Warm sunburst medallion backdrop
  ctx.fillStyle = variant === 1 ? '#8c3126' : '#244d47';
  ctx.beginPath();
  ctx.arc(192, 246, 114, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e5bd6e';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Top & bottom curved banner ribbons
  ctx.fillStyle = '#241610';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(variant === 1 ? 'PÂTISSERIE' : 'CAFÉ CRÈME', 192, 84);
  ctx.fillStyle = variant === 1 ? '#7c2b22' : '#1f4a44';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText(variant === 1 ? '— MAISON YUM YUM —' : '— TORRÉFACTION —', 192, 114);

  if (variant === 1) {
    // Multi-layered sculpted golden flaky French croissant illustration!
    ctx.fillStyle = '#d98c36';
    ctx.beginPath();
    ctx.arc(192, 266, 76, Math.PI * 1.12, Math.PI * 1.88);
    ctx.arc(192, 286, 48, Math.PI * 1.88, Math.PI * 1.12, true);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2b85c';
    ctx.beginPath();
    ctx.ellipse(192, 224, 38, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6e3412';
    ctx.lineWidth = 3;
    for (const dx of [-36, -16, 16, 36]) {
      ctx.beginPath();
      ctx.moveTo(192 + dx * 0.7, 206);
      ctx.quadraticCurveTo(192 + dx, 232, 192 + dx * 1.15, 256);
      ctx.stroke();
    }
  } else {
    // Steaming porcelain espresso cup & saucer illustration!
    ctx.fillStyle = '#f4ead6';
    ctx.beginPath();
    ctx.ellipse(192, 294, 72, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(148, 224, 88, 62);
    ctx.beginPath();
    ctx.arc(192, 284, 44, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#f4ead6';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(242, 254, 18, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    // Golden rising coffee aroma curls
    ctx.strokeStyle = '#f2d084';
    ctx.lineWidth = 4;
    for (const sx of [172, 192, 212]) {
      ctx.beginPath();
      ctx.moveTo(sx, 212);
      ctx.bezierCurveTo(sx - 12, 192, sx + 12, 174, sx, 154);
      ctx.stroke();
    }
  }

  ctx.fillStyle = '#2d1c14';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillText(variant === 1 ? 'FRESH CROISSANTS' : 'ROASTED DAILY', 192, 422);
  ctx.fillStyle = '#6b4226';
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText('★ EST. BROOKLYN ★', 192, 456);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (variant === 1) cachedPoster1Tex = tex;
  else cachedPoster2Tex = tex;
  return tex;
}

function getCafeMarbleTex(): THREE.CanvasTexture {
  if (cachedCafeMarbleTex) return cachedCafeMarbleTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ebe3d5';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    let vx = (i * 47) % 256;
    let vy = (i * 29) % 256;
    ctx.moveTo(vx, vy);
    for (let s = 0; s < 6; s++) {
      vx += 24 + ((i + s) % 3) * 14;
      vy += ((i + s) % 2 === 0 ? 1 : -1) * 18;
      ctx.lineTo(vx, vy);
    }
    ctx.strokeStyle = 'rgba(112, 104, 96, 0.28)';
    ctx.lineWidth = i % 3 === 0 ? 2.4 : 1.1;
    ctx.stroke();
  }
  cachedCafeMarbleTex = new THREE.CanvasTexture(c);
  cachedCafeMarbleTex.colorSpace = THREE.SRGBColorSpace;
  return cachedCafeMarbleTex;
}

export type CustomerPresetId = 'mrs_higgins' | 'officer_barnaby' | 'zoe_stargazer';

export interface CustomerRig {
  id: CustomerPresetId;
  name: string;
  orderItem: string;
  orderBoxLabel: string;
  tipAmount: number;
  orderLine: string;
  servedLine: string;
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  head: THREE.Group;
  heldBox: THREE.Group;
  state: 'hidden' | 'walking_in' | 'waiting_order' | 'waiting_food' | 'walking_out' | 'seated';
  targetPos: THREE.Vector3;
  walkPhase: number;
  waveTimer: number;
  bubbleText: string;
  bubbleActive: boolean;
}

export function createCustomerCharacter(preset: CustomerPresetId): CustomerRig {
  const g = new THREE.Group();

  const configs: Record<
    CustomerPresetId,
    {
      name: string;
      orderItem: string;
      orderBoxLabel: string;
      tipAmount: number;
      orderLine: string;
      servedLine: string;
      skin: number;
      coat: number;
      pants: number;
      hair: number;
      accent: number;
      heightScale: number;
    }
  > = {
    mrs_higgins: {
      name: 'Mrs. Higgins',
      orderItem: 'Galaxy Cookies',
      orderBoxLabel: 'Pack Galaxy Cookies Box',
      tipAmount: 12,
      orderLine: 'Ooh, smell those! One box of Galaxy Cookies, dearie!',
      servedLine: 'Warm and gooey! Best cookies in the universe, Chef!',
      skin: 0xe6b694,
      coat: 0x8e6aa8, // Cozy lavender cardigan
      pants: 0x2b344a, // Navy skirt
      hair: 0xd8dce4, // Silver bun
      accent: 0xf7f0dc, // Pearls & blouse
      heightScale: 0.94,
    },
    officer_barnaby: {
      name: 'Officer Barnaby',
      orderItem: 'Velvet Star Cake',
      orderBoxLabel: 'Pack Velvet Star Cake Slice',
      tipAmount: 28,
      orderLine: 'Night beat fuel! Gimme a big slice of Velvet Star Cake!',
      servedLine: 'Whoa! Should be illegal how good your frosting is!',
      skin: 0xd99e7c,
      coat: 0x1e304c, // Crisp navy uniform
      pants: 0x162236,
      hair: 0x5c361e, // Bushy brown mustache
      accent: 0xe2b046, // Gold badge & buttons
      heightScale: 1.06,
    },
    zoe_stargazer: {
      name: 'Zoe the Stargazer',
      orderItem: 'Crème Brûlée',
      orderBoxLabel: 'Pack Torched Crème Brûlée',
      tipAmount: 15,
      orderLine: 'One Crème Brûlée! Psst... weird purple lights in the sky lately!',
      servedLine: 'Stay safe Chef — those lights were hovering right over your roof!',
      skin: 0xc98b66,
      coat: 0x4b3466, // Plum zip hoodie
      pants: 0x243448, // Dark denim
      hair: 0x1c1822,
      accent: 0x2eb8b0, // Teal knit beanie
      heightScale: 0.98,
    },
  };

  const cfg = configs[preset];
  g.scale.setScalar(cfg.heightScale);

  const skinMat = createStylizedMaterial({ color: cfg.skin, roughness: 0.58, rimColor: 0xffdfc4, rimStrength: 0.16 });
  const coatMat = createStylizedMaterial({ color: cfg.coat, roughness: 0.72, rimColor: 0xffe4c4, rimStrength: 0.14 });
  const pantsMat = createStylizedMaterial({ color: cfg.pants, roughness: 0.78, rimColor: 0xaac4de, rimStrength: 0.12 });
  const hairMat = createStylizedMaterial({ color: cfg.hair, roughness: 0.8 });
  const accentMat = createStylizedMaterial({ color: cfg.accent, roughness: 0.36, metalness: preset === 'officer_barnaby' ? 0.75 : 0.1 });
  const shoeMat = createStylizedMaterial({ color: 0x1c1614, roughness: 0.55 });

  // Seamless Sculpted Pelvis & Coat-Tail Hip Bridge (eliminates 100% of leg/waist air gap from every angle!)
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.215, 16, 12), pantsMat);
  pelvis.scale.set(1.06, 0.72, 0.84);
  pelvis.position.set(0, 0.78, 0);
  g.add(pelvis);

  // Articulated Sculpted Legs + Multi-Part Rounded Leather Shoes (ZERO Lego brick feet, ZERO hip air gap!)
  const soleMat = createStylizedMaterial({ color: 0x0e0c0c, roughness: 0.92 });
  const makeLeg = (side: -1 | 1) => {
    const lg = new THREE.Group();
    lg.position.set(side * 0.115, 0.78, 0);
    // Upper thigh overlapping deeply inside pelvis + tapered shin + trouser cuff!
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.28, 6, 12), pantsMat);
    thigh.position.y = -0.18;
    addInkOutline(thigh, 1.035);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.28, 6, 12), pantsMat);
    shin.position.y = -0.49;
    addInkOutline(shin, 1.035);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.082, 0.045, 12), pantsMat);
    cuff.position.y = -0.65;
    // Sculpted Multi-Part Leather Shoe (ankle collar + heel + rounded leather vamp + toe cap + sole welt!)
    const shoeGrp = new THREE.Group();
    shoeGrp.position.set(0, -0.73, 0.02);
    const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.082, 12), shoeMat);
    heel.position.set(0, 0.015, -0.02);
    const vamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.095, 6, 10), shoeMat);
    vamp.rotation.x = Math.PI / 2;
    vamp.scale.set(1.06, 1.0, 0.76);
    vamp.position.set(0, -0.005, 0.055);
    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.11, 6, 10), soleMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.08, 1.0, 0.34);
    sole.position.set(0, -0.036, 0.038);
    shoeGrp.add(heel, vamp, sole);
    lg.add(thigh, shin, cuff, shoeGrp);
    return lg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  g.add(leftLeg, rightLeg);

  // Sculpted Tapered Spider-Verse Torso + Coat Hem seamlessly overlapping pelvis!
  const torsoPts = [
    new THREE.Vector2(0.01, -0.06),
    new THREE.Vector2(0.22, -0.05), // Coat hem overlapping hip!
    new THREE.Vector2(0.21, 0.04),
    new THREE.Vector2(0.185, 0.18), // Tapered waist
    new THREE.Vector2(0.225, 0.42), // Chest/ribcage
    new THREE.Vector2(0.245, 0.56), // Broad sculpted shoulders
    new THREE.Vector2(0.19, 0.64), // Rounded trapezius slope
    new THREE.Vector2(0.095, 0.67), // Collar base
    new THREE.Vector2(0.01, 0.67),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), coatMat);
  torso.scale.set(1.06, 1.0, 0.84);
  torso.position.y = 0.78;
  addInkOutline(torso, 1.028);
  g.add(torso);

  // Smooth Inset Shoulder Caps bridging torso & articulated arms organically (ZERO bulbous mannequin shoulder balls!)
  for (const sx of [-1, 1]) {
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), coatMat);
    deltoid.scale.set(0.9, 0.9, 0.88);
    deltoid.position.set(sx * 0.198, 1.325, 0);
    g.add(deltoid);
  }

  if (preset === 'mrs_higgins') {
    // Graceful flared A-line pleated skirt cleanly seated below cardigan hem (zero z-fighting!)
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.31, 0.46, 18), pantsMat);
    skirt.scale.set(1.04, 1.0, 0.88);
    skirt.position.y = 0.58;
    addInkOutline(skirt, 1.028);
    // Clean cream cardigan front blouse + scalloped collar + pearl necklace seated cleanly forward of torso!
    const blouse = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42, 0.03), accentMat);
    blouse.position.set(0, 1.15, 0.195);
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.04), accentMat);
    collarL.position.set(-0.06, 1.4, 0.14);
    collarL.rotation.z = -0.35;
    const collarR = collarL.clone();
    collarR.position.x = 0.06;
    collarR.rotation.z = 0.35;
    for (let i = 0; i < 7; i++) {
      const a = -0.78 + (i / 6) * 1.56;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), accentMat);
      pearl.position.set(Math.sin(a) * 0.125, 1.385 - Math.cos(a) * 0.04, 0.06 + Math.cos(a) * 0.145);
      g.add(pearl);
    }
    g.add(skirt, blouse, collarL, collarR);
  } else if (preset === 'officer_barnaby') {
    // Tailored uniform collar, crisp navy tie, shoulder epaulettes, brass badge & utility belt!
    const shirtCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.065, 14), createStylizedMaterial({ color: 0xe6eef6, roughness: 0.6 }));
    shirtCollar.position.set(0, 1.44, 0.01);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.03), shoeMat);
    tie.position.set(0, 1.22, 0.195);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.016, 6), accentMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(-0.11, 1.25, 0.195);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.065, 16), shoeMat);
    belt.scale.set(1.06, 1.0, 0.84);
    belt.position.y = 0.85;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.068, 0.04), accentMat);
    buckle.position.set(0, 0.85, 0.19);
    for (const sx of [-0.19, 0.19]) {
      const ep = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.05), accentMat);
      ep.position.set(sx, 1.41, 0);
      g.add(ep);
    }
    g.add(shirtCollar, tie, badge, belt, buckle);
  } else {
    // Zoe's mustard canvas backpack, cozy hoodie hood collar & drawstrings
    const packMat = createStylizedMaterial({ color: 0xc98a2e, roughness: 0.76, rimColor: 0xffe4a8 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.16), packMat);
    pack.position.set(0, 1.12, -0.22);
    addInkOutline(pack, 1.035);
    const hoodRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.042, 8, 16), coatMat);
    hoodRing.rotation.x = Math.PI / 2 + 0.25;
    hoodRing.position.set(0, 1.43, -0.04);
    g.add(pack, hoodRing);
    for (const sx of [-0.05, 0.05]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), accentMat);
      cord.position.set(sx, 1.24, 0.2);
      g.add(cord);
    }
  }

  // Articulated Upper Arm + Bent Elbow Joint + Forearm + Cuff + Hand (natural human elbow bend — ZERO rigid stick arms!)
  const makeArm = (side: -1 | 1) => {
    const ag = new THREE.Group();
    ag.position.set(side * 0.226, 1.32, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.17, 6, 10), coatMat);
    upper.position.y = -0.11;
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.22, 0);
    elbowPivot.rotation.x = -0.44; // Natural organic 25° forward elbow bend!
    elbowPivot.rotation.z = side * -0.12;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.17, 6, 10), coatMat);
    fore.position.set(0, -0.12, 0);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.049, 0.032, 10), accentMat);
    cuff.position.set(0, -0.22, 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), skinMat);
    hand.scale.set(0.92, 1.15, 0.88);
    hand.position.set(0, -0.27, 0.01);
    elbowPivot.add(fore, cuff, hand);
    ag.add(upper, elbowPivot);
    return { group: ag, elbow: elbowPivot };
  };
  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);
  const leftArm = leftArmRig.group;
  const rightArm = rightArmRig.group;
  const leftElbow = leftArmRig.elbow;
  const rightElbow = rightArmRig.elbow;
  g.add(leftArm, rightArm);

  // Expressive Sculpted Spider-Verse Head Group (contoured Lathe jawline/chin + expressive iris/catchlight eyes + layered hair!)
  const head = new THREE.Group();
  head.position.set(0, 1.54, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.084, 0.15, 12), skinMat);
  neck.position.y = -0.05;
  const headPts = [
    new THREE.Vector2(0.001, -0.085), // Chin
    new THREE.Vector2(0.068, -0.072), // Jawline taper
    new THREE.Vector2(0.118, -0.022), // Lower cheeks
    new THREE.Vector2(0.145, 0.052),  // Cheekbones
    new THREE.Vector2(0.152, 0.128),  // Temples/brow
    new THREE.Vector2(0.132, 0.205),  // Forehead crown
    new THREE.Vector2(0.072, 0.248),
    new THREE.Vector2(0.001, 0.258),
  ];
  const skull = new THREE.Mesh(new THREE.LatheGeometry(headPts, 20), skinMat);
  skull.scale.set(0.95, 1.0, 1.02);
  skull.position.y = 0.015;
  addInkOutline(skull, 1.03);
  head.add(neck, skull);

  // Sculpted ears (omitted on Mrs. Higgins whose soft silver coiffure covers her ears cleanly — ZERO dark side-hair knobs!)
  if (preset !== 'mrs_higgins') {
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), skinMat);
      ear.scale.set(0.55, 1.15, 0.75);
      ear.position.set(sx * 0.142, 0.095, -0.01);
      head.add(ear);
    }
  }

  // Expressive Spider-Verse eyes (sclera + colored iris + dark pupil + bright catchlight + upper lash arc!) + eyebrows + blush + smile!
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xfbf8f2 });
  const irisMat = new THREE.MeshBasicMaterial({ color: preset === 'mrs_higgins' ? 0x3b6e8c : preset === 'officer_barnaby' ? 0x4c3a28 : 0x2e6e5e });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x16121a });
  const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const browMat = preset === 'mrs_higgins' ? createStylizedMaterial({ color: 0x5c5866, roughness: 0.82 }) : hairMat;
  const smileMat = preset === 'mrs_higgins' ? new THREE.MeshBasicMaterial({ color: 0x6e2430 }) : eyeMat;
  const blushMat = new THREE.MeshBasicMaterial({
    color: 0xe6727a,
    transparent: true,
    opacity: preset === 'mrs_higgins' ? 0.56 : 0.36,
    depthWrite: false,
  });
  for (const sx of [-0.048, 0.048]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), scleraMat);
    sclera.scale.set(1.05, 0.96, 0.45);
    sclera.position.set(sx, 0.112, 0.138);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), irisMat);
    iris.scale.set(1, 1, 0.5);
    iris.position.set(sx, 0.112, 0.146);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), eyeMat);
    pupil.position.set(sx, 0.112, 0.151);
    const catchLight = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), catchMat);
    catchLight.position.set(sx + 0.005, 0.117, 0.156);
    const lash = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.004, 6, 10, Math.PI), eyeMat);
    lash.position.set(sx, 0.116, 0.144);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.011, 0.012), browMat);
    brow.position.set(sx, 0.148, 0.142);
    brow.rotation.z = sx < 0 ? 0.1 : -0.1;
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.026, 10), blushMat);
    cheek.position.set(sx * 1.56, 0.068, 0.134);
    cheek.rotation.y = sx * 5.2;
    head.add(sclera, iris, pupil, catchLight, lash, brow, cheek);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), skinMat);
  nose.scale.set(0.85, 1.15, 1.0);
  nose.position.set(0, 0.078, 0.156);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0065, 6, 12, Math.PI), smileMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, 0.042, 0.136);
  head.add(nose, smile);

  if (preset === 'mrs_higgins') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.scale.set(1.12, 1.06, 1.12);
    hairCap.position.set(0, 0.128, -0.016);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), hairMat);
    bun.scale.set(1.12, 0.92, 1.05);
    bun.position.set(0, 0.254, -0.075);
    const glassMat = createStylizedMaterial({ color: 0x5c3c14, metalness: 0.62, roughness: 0.34 });
    for (const sx of [-0.048, 0.048]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0068, 8, 16), glassMat);
      rim.position.set(sx, 0.112, 0.158);
      head.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.0065, 0.0065), glassMat);
    bridge.position.set(0, 0.116, 0.158);
    head.add(hairCap, bun, bridge);
  } else if (preset === 'officer_barnaby') {
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.15, 0.105, 18), coatMat);
    capCrown.position.set(0, 0.23, 0);
    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.154, 0.026, 18), shoeMat);
    capBand.position.set(0, 0.184, 0);
    const capBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.016, 16, 1, false, -Math.PI * 0.35, Math.PI * 0.7), shoeMat);
    capBrim.position.set(0, 0.178, 0.082);
    const capBadge = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), accentMat);
    capBadge.position.set(0, 0.236, 0.162);
    // Crisp trimmed sideburns & nape hair beneath police cap
    for (const sx of [-1, 1]) {
      const burn = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.085, 0.055), hairMat);
      burn.position.set(sx * 0.136, 0.13, 0.015);
      head.add(burn);
    }
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), hairMat);
    backHair.position.set(0, 0.125, -0.032);
    // Sculpted dual-curled bushy handlebar mustache!
    for (const sx of [-0.034, 0.034]) {
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), hairMat);
      st.scale.set(1.55, 0.58, 0.75);
      st.position.set(sx, 0.052, 0.154);
      st.rotation.z = sx < 0 ? 0.2 : -0.2;
      head.add(st);
    }
    head.add(capCrown, capBand, capBrim, capBadge, backHair);
  } else {
    // Zoe's teal knit beanie + layered bob hair
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.166, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), accentMat);
    beanie.position.set(0, 0.13, -0.01);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.024, 8, 18), accentMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.155, -0.005);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), accentMat);
    pom.position.set(0, 0.31, -0.04);
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.152, 12, 10), hairMat);
    hairBack.position.set(0, 0.075, -0.055);
    head.add(beanie, cuff, pom, hairBack);
  }
  g.add(head);

  // Cute Pink-Ribbon Bakery To-Go Box held in customer's hands once served!
  const heldBox = new THREE.Group();
  heldBox.position.set(0, 1.02, 0.36);
  const boxMat = createStylizedMaterial({ color: 0xf9dae6, roughness: 0.56, rimColor: 0xffffff });
  const ribbonMat = createStylizedMaterial({ color: 0xd94678, roughness: 0.42 });
  const boxBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.24), boxMat);
  addInkOutline(boxBody, 1.04);
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.17, 0.028), ribbonMat);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.17, 0.25), ribbonMat);
  heldBox.add(boxBody, rib1, rib2);
  heldBox.visible = false;
  g.add(heldBox);

  g.visible = false;

  return {
    id: preset,
    name: cfg.name,
    orderItem: cfg.orderItem,
    orderBoxLabel: cfg.orderBoxLabel,
    tipAmount: cfg.tipAmount,
    orderLine: cfg.orderLine,
    servedLine: cfg.servedLine,
    group: g,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    head,
    heldBox,
    state: 'hidden',
    targetPos: new THREE.Vector3(),
    walkPhase: 0,
    waveTimer: 0,
    bubbleText: '',
    bubbleActive: false,
  };
}

export function updateCustomerRig(rig: CustomerRig, dt: number, time: number): boolean {
  if (rig.state === 'hidden') {
    rig.group.visible = false;
    return false;
  }
  rig.group.visible = true;

  if (rig.state === 'walking_in' || rig.state === 'walking_out') {
    const dx = rig.targetPos.x - rig.group.position.x;
    const dz = rig.targetPos.z - rig.group.position.z;
    const dist = Math.hypot(dx, dz);
    const speed = 2.6;
    if (dist > 0.12) {
      const step = Math.min(dist, speed * dt);
      rig.group.position.x += (dx / dist) * step;
      rig.group.position.z += (dz / dist) * step;
      const desiredYaw = Math.atan2(dx, dz);
      const yawDelta = Math.atan2(Math.sin(desiredYaw - rig.group.rotation.y), Math.cos(desiredYaw - rig.group.rotation.y));
      rig.group.rotation.y += yawDelta * Math.min(1, dt * 8);
      rig.walkPhase += dt * 9.5;
      const swing = Math.sin(rig.walkPhase) * 0.52;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      if (rig.heldBox.visible) {
        rig.leftArm.rotation.x = -0.82;
        rig.rightArm.rotation.x = -0.82;
      } else {
        rig.leftArm.rotation.x = -swing * 0.65;
        rig.rightArm.rotation.x = swing * 0.65;
      }
      rig.leftElbow.rotation.set(-0.44, 0, 0.12);
      rig.rightElbow.rotation.set(-0.44, 0, -0.12);
      rig.group.position.y = Math.abs(Math.sin(rig.walkPhase)) * 0.045;
      return false;
    } else {
      rig.group.position.x = rig.targetPos.x;
      rig.group.position.z = rig.targetPos.z;
      rig.group.position.y = 0;
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
      return true; // Arrived!
    }
  }

  // Idle at counter facing the baker (-Z -> rotation.y = Math.PI) using shortest-angle wrap!
  rig.group.position.y = 0;
  const idleDelta = Math.atan2(Math.sin(Math.PI - rig.group.rotation.y), Math.cos(Math.PI - rig.group.rotation.y));
  rig.group.rotation.y += idleDelta * Math.min(1, dt * 7);
  rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, Math.min(1, dt * 8));
  rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, Math.min(1, dt * 8));
  rig.head.rotation.y = Math.sin(time * 1.4) * 0.12;
  rig.head.rotation.z = Math.sin(time * 2.1) * 0.04;

  if (rig.state === 'waiting_order') {
    // Expressive bent-elbow left-hand wave (upper arm angled 45° out, forearm bent 78° UPWARD waving cheerily beside head — ZERO straight stick arm!)
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.16, dt * 6);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.12, dt * 6);
    rig.rightElbow.rotation.set(-0.44, 0, -0.12);
    rig.leftArm.rotation.z = -0.82;
    rig.leftArm.rotation.x = -0.24;
    rig.leftElbow.rotation.z = -1.38 + Math.sin(time * 6.5) * 0.22;
    rig.leftElbow.rotation.x = -0.2;
  } else if (rig.state === 'waiting_food') {
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.08, dt * 6);
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.08, dt * 6);
    rig.rightArm.rotation.x = -0.35 + Math.sin(time * 3.0) * 0.08;
    rig.leftArm.rotation.x = -0.35 - Math.sin(time * 3.0) * 0.08;
    rig.leftElbow.rotation.set(-0.44, 0, 0.12);
    rig.rightElbow.rotation.set(-0.44, 0, -0.12);
  } else if (rig.state === 'seated') {
    rig.leftArm.rotation.x = -0.6;
    rig.rightArm.rotation.x = -0.6;
    rig.leftElbow.rotation.set(-0.44, 0, 0.12);
    rig.rightElbow.rotation.set(-0.44, 0, -0.12);
  }
  return false;
}

export interface FrontCafeRig {
  serviceBellMesh: THREE.Object3D;
  openClosedSignPivot: THREE.Group;
  tableMessMeshes: THREE.Object3D[];
  updateDetails: (dt: number, animTime: number, bellBounce: number, isOpen: boolean) => void;
}

export function buildFrontCafeAndHeroDetails(
  group: THREE.Group,
  physics: PhysicsWorld,
  mats: {
    woodMat: THREE.Material;
    baseCabinetMat: THREE.Material;
    cabinetTrimMat: THREE.Material;
    darkWalnutMat: THREE.Material;
    brassMat: THREE.Material;
    steelMat: THREE.Material;
    mullionMat: THREE.Material;
    copperPotMat: THREE.Material;
    ceramicPlateMat: THREE.Material;
  },
  addRectAOShadow: (x: number, y: number, z: number, sx: number, sz: number, opacity?: number) => void,
  addContactShadow: (x: number, y: number, z: number, sx: number, sz: number, opacity?: number) => void
): FrontCafeRig {
  const { woodMat, baseCabinetMat, cabinetTrimMat, darkWalnutMat, brassMat, steelMat, mullionMat, copperPotMat, ceramicPlateMat } = mats;
  const steamWisps: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number; rise: number }[] = [];
  const steamMat = new THREE.MeshBasicMaterial({
    map: getSteamWispTex(),
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const addSteamSource = (x: number, y: number, z: number, count = 3, rise = 0.55, size = 0.24) => {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), steamMat);
      m.position.set(x, y, z);
      m.renderOrder = 8;
      m.userData.skipNormalOutline = true;
      m.userData.dynamic = true;
      group.add(m);
      steamWisps.push({ mesh: m, baseX: x, baseY: y, baseZ: z, phase: i * (1 / count), rise });
    }
  };

  // =========================================================================
  // 1. FRONT ORDER COUNTER, VINTAGE BRASS CASH REGISTER, ESPRESSO MACHINE,
  //    CHROME SERVICE BELL, STACKED PASTRY BOXES & OVERHEAD "ORDER HERE" SIGN!
  //    Located right beside the Pastry Showcase at x ∈ [-2.05, +0.25], z = 4.4
  // =========================================================================
  const regX = -1.05;
  const regZ = 4.4;
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.96, 1.16), baseCabinetMat);
  counterBase.position.set(regX, 0.48, regZ);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.09, 1.28), woodMat);
  counterTop.position.set(regX, 1.0, regZ);
  physics.addStaticBox(regX, 0.52, regZ, 2.2, 1.04, 1.22);
  addRectAOShadow(regX, 0.014, regZ, 2.65, 1.72, 0.92);
  // Front-facing decorative raised cabinet panels facing customers (+Z)
  for (const dx of [-0.52, 0.52]) {
    const pan = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.66, 0.035), cabinetTrimMat);
    pan.position.set(regX + dx, 0.52, regZ + 0.59);
    group.add(pan);
  }
  group.add(counterBase, counterTop);

  // Ornate Victorian Brass Cash Register (fluted corner pilasters, curved top pediment arch, stepped metallic drawer, brass-trimmed marquee & terraced key rows!)
  const regBrassMat = createStylizedMaterial({
    color: 0xdca742,
    metalness: 0.74,
    roughness: 0.26,
    rimColor: 0xfff0be,
    rimStrength: 0.28,
  });
  const regGrp = new THREE.Group();
  regGrp.position.set(regX - 0.36, 1.045, regZ + 0.04);
  regGrp.rotation.y = Math.PI;
  const drawerBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.46), darkWalnutMat);
  drawerBase.position.y = 0.06;
  const drawerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.022, 0.48), regBrassMat);
  drawerTrim.position.y = 0.125;
  const drawerPull = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.026, 0.032), regBrassMat);
  drawerPull.position.set(0, 0.062, 0.242);
  const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 10), regBrassMat);
  keyhole.rotation.x = Math.PI / 2;
  keyhole.position.set(0.17, 0.062, 0.232);
  const brassBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.23, 0.34), regBrassMat);
  brassBody.position.set(0, 0.245, -0.03);
  addInkOutline(brassBody, 1.025);
  // Fluted Victorian corner brass pilasters & curved arch pediment over marquee!
  for (const [px, pz] of [[-0.23, -0.2], [0.23, -0.2], [-0.23, 0.14], [0.23, 0.14]]) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.26, 10), regBrassMat);
    pil.position.set(px, 0.25, pz);
    regGrp.add(pil);
  }
  const brassTop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.135, 0.19), regBrassMat);
  brassTop.position.set(0, 0.425, -0.075);
  const pedimentArch = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.042, 0.175), regBrassMat);
  pedimentArch.position.set(0, 0.506, -0.075);
  const topFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.028, 0.04, 10), regBrassMat);
  topFinial.position.set(0, 0.538, -0.075);
  const dialFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.125, 0.205), darkWalnutMat);
  dialFrame.position.set(0, 0.425, -0.075);
  const dialFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.095),
    new THREE.MeshBasicMaterial({ map: getRegisterDialTex() })
  );
  dialFace.position.set(0, 0.425, 0.032);
  dialFace.userData.skipNormalOutline = true;
  const dialFaceBack = dialFace.clone();
  dialFaceBack.rotation.y = Math.PI;
  dialFaceBack.position.z = -0.182;
  // Terraced stepped brass key-deck with 3 rows of ivory & obsidian push-keys!
  const keySlope = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.19), darkWalnutMat);
  keySlope.position.set(0, 0.19, 0.155);
  keySlope.rotation.x = 0.44;
  regGrp.add(keySlope);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const kRing = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 8), regBrassMat);
      kRing.position.set(-0.14 + col * 0.07, 0.178 + row * 0.036, 0.22 - row * 0.044);
      const key = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.028, 8), row === 0 ? mullionMat : ceramicPlateMat);
      key.position.set(-0.14 + col * 0.07, 0.188 + row * 0.036, 0.22 - row * 0.044);
      regGrp.add(kRing, key);
    }
  }
  // Ornate side crank with turned walnut handle
  const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), regBrassMat);
  crank.rotation.z = Math.PI / 2;
  crank.position.set(0.28, 0.24, -0.02);
  const crankGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.075, 8), darkWalnutMat);
  crankGrip.rotation.x = Math.PI / 2;
  crankGrip.position.set(0.34, 0.24, 0.035);
  regGrp.add(drawerBase, drawerTrim, drawerPull, keyhole, brassBody, brassTop, pedimentArch, topFinial, dialFrame, dialFace, dialFaceBack, crank, crankGrip);
  group.add(regGrp);

  // Gleaming Chrome Service Order Bell right at front edge of order counter!
  const serviceBell = new THREE.Group();
  serviceBell.position.set(regX + 0.34, 1.045, regZ + 0.34);
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.088, 0.024, 16), mullionMat);
  bellBase.position.y = 0.012;
  const bellDome = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), steelMat);
  bellDome.position.y = 0.022;
  const bellBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.022, 10), regBrassMat);
  bellBtn.position.y = 0.095;
  serviceBell.add(bellBase, bellDome, bellBtn);
  group.add(serviceBell);

  // Stacked Pink-Ribbon To-Go Pastry Boxes (cleanly proud ribbons + ZERO z-fighting + sculpted top bow & gold wax seal!)
  const pinkBoxMat = createStylizedMaterial({ color: 0xfadce8, roughness: 0.54, rimColor: 0xffffff });
  const pinkLidMat = createStylizedMaterial({ color: 0xf3c8da, roughness: 0.5, rimColor: 0xffffff });
  const ribMat = createStylizedMaterial({ color: 0xd94678, roughness: 0.42 });
  for (let i = 0; i < 3; i++) {
    const bx = new THREE.Group();
    bx.position.set(regX + 0.68, 1.11 + i * 0.138, regZ - 0.18);
    bx.rotation.y = 0.18 - i * 0.14;
    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.125, 0.26), pinkBoxMat);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.028, 0.27), pinkLidMat);
    lid.position.y = 0.052;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.346, 0.144, 0.026), ribMat);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.144, 0.286), ribMat);
    r1.userData.skipNormalOutline = true;
    r2.userData.skipNormalOutline = true;
    bx.add(bMesh, lid, r1, r2);
    if (i === 2) {
      // Sculpted satin bow loops + circular gold bakery seal on the top box!
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.01, 6, 12), ribMat);
        loop.position.set(side * 0.036, 0.088, 0);
        loop.rotation.y = side * 0.35;
        loop.rotation.x = 0.65;
        loop.userData.skipNormalOutline = true;
        bx.add(loop);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), ribMat);
      knot.position.y = 0.082;
      const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.008, 12), regBrassMat);
      seal.position.set(0.08, 0.068, 0.06);
      bx.add(knot, seal);
    }
    group.add(bx);
  }

  // Authentic Sculpted Mason Tip Jar offset cleanly away from customer centerline (+ "TIPS" parchment label + brass collar + folded bills & coins!)
  const jarGrp = new THREE.Group();
  jarGrp.position.set(regX + 0.14, 1.045, regZ + 0.34);
  const jarGlassMat = new THREE.MeshBasicMaterial({ color: 0xf4f7f2, transparent: true, opacity: 0.24, depthWrite: false });
  const jarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, 0.15, 16), jarGlassMat);
  jarBody.position.y = 0.075;
  jarBody.userData.skipNormalOutline = true;
  const jarRim = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.01, 8, 16), regBrassMat);
  jarRim.rotation.x = Math.PI / 2;
  jarRim.position.y = 0.155;
  const tipLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.069, 0.062, 16, 1, true, -0.95, 1.9),
    new THREE.MeshBasicMaterial({ map: getTipLabelTex() })
  );
  tipLabel.position.y = 0.078;
  tipLabel.rotation.y = Math.PI; // Readable from baker & angled views
  tipLabel.userData.skipNormalOutline = true;
  const tipLabelFront = tipLabel.clone();
  tipLabelFront.rotation.y = 0; // Also readable to customers!
  const billMat = createStylizedMaterial({ color: 0x56844e, roughness: 0.85 });
  for (let b = 0; b < 4; b++) {
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.085, 0.006), billMat);
    bill.position.set((b - 1.5) * 0.016, 0.062, (b % 2 - 0.5) * 0.02);
    bill.rotation.set(0.15 * (b - 1), b * 0.9, 0.22 * (b - 1.5));
    jarGrp.add(bill);
  }
  const coins = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.056, 0.022, 12), regBrassMat);
  coins.position.y = 0.015;
  jarGrp.add(jarBody, jarRim, tipLabel, tipLabelFront, coins);
  group.add(jarGrp);

  // Vintage Brass & Copper Italian Espresso Machine at back-left end of front service bar (-6.15, 1.06, 4.4) with RISING STEAM!
  const espGrp = new THREE.Group();
  espGrp.position.set(-6.12, 1.06, 3.65);
  espGrp.rotation.y = Math.PI / 2;
  const espBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.48), mullionMat);
  espBase.position.y = 0.06;
  const espBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.44), copperPotMat);
  espBody.position.set(0, 0.32, -0.02);
  addInkOutline(espBody, 1.03);
  const espDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), brassMat);
  espDome.position.set(0, 0.52, -0.02);
  const espEagle = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), brassMat);
  espEagle.position.set(0, 0.78, -0.02);
  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), ceramicPlateMat);
  gauge.rotation.x = Math.PI / 2;
  gauge.position.set(0, 0.38, 0.21);
  for (const gx of [-0.18, 0.18]) {
    const grpHead = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.1, 12), steelMat);
    grpHead.position.set(gx, 0.32, 0.24);
    const pfHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.2, 8), darkWalnutMat);
    pfHandle.rotation.x = Math.PI / 2;
    pfHandle.position.set(gx, 0.28, 0.34);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.068, 12), ceramicPlateMat);
    cup.position.set(gx, 0.155, 0.2);
    espGrp.add(grpHead, pfHandle, cup);
  }
  espGrp.add(espBase, espBody, espDome, espEagle, gauge);
  group.add(espGrp);
  addSteamSource(-5.86, 1.48, 3.65, 4, 0.58, 0.26);

  // Simmering Copper Stockpot on the Commercial Gas Range (-5.56, 1.05, -1.7) with RISING AROMATIC STEAM!
  const stockPot = new THREE.Group();
  stockPot.position.set(-5.56, 1.05, -1.7);
  const potBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.175, 0.24, 18), copperPotMat);
  potBody.position.y = 0.12;
  addInkOutline(potBody, 1.035);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 8, 20), brassMat);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.24;
  const broth = new THREE.Mesh(new THREE.CircleGeometry(0.168, 16), createStylizedMaterial({ color: 0xc27b2e, roughness: 0.2 }));
  broth.rotation.x = -Math.PI / 2;
  broth.position.y = 0.21;
  stockPot.add(potBody, potRim, broth);
  group.add(stockPot);
  addSteamSource(-5.56, 1.36, -1.7, 4, 0.72, 0.34);
  // Subtle warm steam rising from the freshly baked cookies on the center prep island!
  addSteamSource(-1.68, 1.24, -0.2, 3, 0.42, 0.26);

  // Overhead Hanging Wooden "ORDER HERE" Sign centered cleanly over Front Service Counter (NEVER overlaps left-wall chalkboard!)
  const orderSignGrp = new THREE.Group();
  orderSignGrp.position.set(-1.05, 3.38, 4.42);
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.56, 0.07), darkWalnutMat);
  const signFront = new THREE.Mesh(
    new THREE.PlaneGeometry(2.04, 0.48),
    new THREE.MeshBasicMaterial({ map: getOrderSignTex() })
  );
  signFront.position.z = 0.038;
  signFront.userData.skipNormalOutline = true;
  const signBack = signFront.clone();
  signBack.rotation.y = Math.PI;
  signBack.position.z = -0.038;
  orderSignGrp.add(signBoard, signFront, signBack);
  for (const sx of [-0.82, 0.82]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.92, 8), mullionMat);
    rod.position.set(sx, 0.72, 0);
    orderSignGrp.add(rod);
  }
  group.add(orderSignGrp);

  // =========================================================================
  // 2. FRONT CAFÉ DINING HALL PROPS (z ∈ [5.0, 13.0]):
  //    3 Marble Bistro Tables + Sculpted Bentwood Chairs + Wipeable Table Mess,
  //    Velvet Queue Stanchions, A-Frame Specials Board, Welcome Mat, Posters & Ferns!
  // =========================================================================
  const cafeMarbleMat = createStylizedMaterial({
    color: 0xffffff,
    map: getCafeMarbleTex(),
    roughness: 0.2,
    metalness: 0.06,
    rimColor: 0xfff8ec,
    rimStrength: 0.18,
  });
  const flowerMat = createStylizedMaterial({ color: 0xf47a9e, roughness: 0.5 });
  const leafMat = createStylizedMaterial({ color: 0x2e6b48, roughness: 0.65, rimColor: 0x8cd29e, rimStrength: 0.14 });
  const crumbMat = createStylizedMaterial({ color: 0xc28a46, roughness: 0.85 });
  const tableMessMeshes: THREE.Object3D[] = [];

  const bistroCoords: [number, number][] = [
    [3.65, 7.25],
    [3.65, 10.45],
    [-4.35, 9.85],
    [-4.35, 6.75], // 4th cozy café bistro table anchoring the left dining side!
  ];
  // Warm Parisian Woven Café Runner Rug cleanly centered in Front Café hall (100% clear of front stanchion base!)
  const cafeRug = new THREE.Mesh(
    new THREE.PlaneGeometry(2.45, 4.3),
    createStylizedMaterial({ map: getCafeRugTex(), roughness: 0.96, rimStrength: 0.04 })
  );
  cafeRug.rotation.x = -Math.PI / 2;
  cafeRug.position.set(0.35, 0.017, 9.6);
  cafeRug.userData.skipNormalOutline = true;
  group.add(cafeRug);

  const coffeeSpillMat = createStylizedMaterial({ color: 0x3b1f0e, roughness: 0.14, metalness: 0.06 });
  const darkMugMat = createStylizedMaterial({ color: 0x24465e, roughness: 0.24, rimColor: 0x9ad0f0, rimStrength: 0.22 });
  const napkinMat = createStylizedMaterial({ color: 0xf48da8, roughness: 0.88 });
  const darkPlateMat = createStylizedMaterial({ color: 0x2a2422, roughness: 0.32 });
  for (const [tx, tz] of bistroCoords) {
    const tg = new THREE.Group();
    tg.position.set(tx, 0, tz);
    // Cast-iron café pedestal + 3 clawed feet
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 0.76, 12), mullionMat);
    ped.position.y = 0.4;
    for (let f = 0; f < 3; f++) {
      const a = (f / 3) * Math.PI * 2;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.34), mullionMat);
      foot.position.set(Math.sin(a) * 0.18, 0.03, Math.cos(a) * 0.18);
      foot.rotation.y = a;
      tg.add(foot);
    }
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.048, 24), cafeMarbleMat);
    tableTop.position.y = 0.78;
    const brassRim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.015, 8, 28), brassMat);
    brassRim.rotation.x = Math.PI / 2;
    brassRim.position.y = 0.78;
    // Tiny ceramic bud vase + pink blossom centerpiece
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.13, 10), ceramicPlateMat);
    vase.position.set(0, 0.865, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 6), leafMat);
    stem.position.set(0, 0.96, 0);
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), flowerMat);
    bloom.position.set(0.01, 1.02, 0);
    tg.add(ped, tableTop, brassRim, vase, stem, bloom);

    // High-contrast wipeable after-hours café clutter (glossy dark espresso spill + coffee rings, tilted navy mug, crumpled pink napkin, dark plate & pastry crumbs!)
    const messGrp = new THREE.Group();
    const spill = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), coffeeSpillMat);
    spill.rotation.x = -Math.PI / 2;
    spill.scale.set(1.28, 0.85, 1);
    spill.position.set(0.16, 0.808, 0.16);
    spill.userData.skipNormalOutline = true;
    const coffeeRing = new THREE.Mesh(new THREE.RingGeometry(0.052, 0.068, 16), coffeeSpillMat);
    coffeeRing.rotation.x = -Math.PI / 2;
    coffeeRing.position.set(-0.22, 0.809, 0.22);
    coffeeRing.userData.skipNormalOutline = true;
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.105, 12), darkMugMat);
    mug.position.set(0.28, 0.85, 0.08);
    mug.rotation.z = 0.78; // Tipped coffee mug!
    const napkin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.14), napkinMat);
    napkin.position.set(-0.06, 0.818, 0.25);
    napkin.rotation.y = 0.55;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.12, 0.02, 16), darkPlateMat);
    plate.position.set(-0.22, 0.814, -0.15);
    const croissant = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), crumbMat);
    croissant.scale.set(1.38, 0.65, 0.85);
    croissant.position.set(-0.22, 0.842, -0.15);
    messGrp.add(spill, coffeeRing, mug, napkin, plate, croissant);
    for (let cr = 0; cr < 8; cr++) {
      const crumb = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 5), crumbMat);
      crumb.position.set(-0.2 + (cr - 3.5) * 0.042, 0.825, -0.12 + (cr % 2) * 0.075);
      messGrp.add(crumb);
    }
    messGrp.visible = false; // Appears after Daytime Rush!
    tg.add(messGrp);
    tableMessMeshes.push(messGrp);

    // 2 Sculpted Bentwood Café Chairs flanking each table (slightly natural lived-in angle on one chair!)
    for (const side of [-1, 1] as const) {
      const ch = new THREE.Group();
      const askew = side === 1 ? 0.28 : -0.12;
      ch.position.set(side === 1 ? 0.08 : 0, 0, side * (side === 1 ? 0.84 : 0.78));
      ch.rotation.y = (side > 0 ? Math.PI : 0) + askew;
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.04, 16), woodMat);
      seat.position.y = 0.46;
      const backHoops = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 8, 18, Math.PI), darkWalnutMat);
      backHoops.position.set(0, 0.72, -0.18);
      const innerHoop = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.014, 6, 14, Math.PI), darkWalnutMat);
      innerHoop.position.set(0, 0.66, -0.18);
      for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.013, 0.46, 8), darkWalnutMat);
        leg.position.set(lx, 0.23, lz);
        ch.add(leg);
      }
      for (const bx of [-0.19, 0.19]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), darkWalnutMat);
        post.position.set(bx, 0.61, -0.18);
        ch.add(post);
      }
      ch.add(seat, backHoops, innerHoop);
      tg.add(ch);
      addContactShadow(tx, 0.013, tz + side * 0.78, 0.56, 0.56, 0.8);
    }

    group.add(tg);
    physics.addStaticBox(tx, 0.42, tz, 1.08, 0.84, 1.08);
    addContactShadow(tx, 0.014, tz, 1.18, 1.18, 0.86);
  }

  // Brass & Burgundy Velvet-Rope Queue Stanchions forming clean customer queue lane beside runner rug (100% clear of ALL bistro tables AND clear of cash register in 04!)
  const velvetMat = createStylizedMaterial({ color: 0x7c1c2e, roughness: 0.75, rimColor: 0xff98aa, rimStrength: 0.16 });
  const stanchionPos: [number, number][] = [
    [0.24, 5.45],
    [0.24, 7.1],
  ];
  for (const [sx, sz] of stanchionPos) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.04, 14), regBrassMat);
    base.position.set(sx, 0.02, sz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.88, 10), regBrassMat);
    pole.position.set(sx, 0.46, sz);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), regBrassMat);
    finial.position.set(sx, 0.92, sz);
    group.add(base, pole, finial);
    addContactShadow(sx, 0.013, sz, 0.4, 0.4, 0.8);
  }
  const ropeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.82, 5.45),
    new THREE.Vector3(0.24, 0.62, 6.28),
    new THREE.Vector3(0.24, 0.82, 7.1),
  ]);
  const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 14, 0.022, 8, false), velvetMat);
  group.add(rope);

  // Watertight Hinged Double-Sided Wooden A-Frame "TODAY'S SPECIALS" Chalkboard (true ^ apex hinge + brass spreader chains — ZERO detached panels!)
  const aFrame = new THREE.Group();
  aFrame.position.set(-1.35, 0, 11.45);
  aFrame.rotation.y = 0.28;
  const aFrameArtMat = new THREE.MeshBasicMaterial({ map: getAFrameTex() });
  const boardF = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.08, 0.045), darkWalnutMat);
  boardF.position.set(0, 0.535, 0.102);
  boardF.rotation.x = -0.19; // Top tilts cleanly inward to meet z = 0 apex!
  const faceF = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.98), aFrameArtMat);
  faceF.position.set(0, 0, 0.026);
  faceF.userData.skipNormalOutline = true;
  boardF.add(faceF);
  const boardB = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.08, 0.045), darkWalnutMat);
  boardB.position.set(0, 0.535, -0.102);
  boardB.rotation.x = 0.19; // Top tilts cleanly inward to meet z = 0 apex!
  const faceB = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.98), aFrameArtMat);
  faceB.position.set(0, 0, -0.026);
  faceB.rotation.y = Math.PI;
  faceB.userData.skipNormalOutline = true;
  boardB.add(faceB);
  // Solid wooden apex hinge bar & brass side spreader struts locking the ^ frame watertight!
  const topHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.74, 10), darkWalnutMat);
  topHinge.rotation.z = Math.PI / 2;
  topHinge.position.set(0, 1.06, 0);
  for (const sx of [-0.36, 0.36]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.28, 6), regBrassMat);
    strut.rotation.x = Math.PI / 2;
    strut.position.set(sx, 0.34, 0);
    aFrame.add(strut);
  }
  aFrame.add(boardF, boardB, topHinge);
  group.add(aFrame);
  addRectAOShadow(-1.35, 0.013, 11.45, 0.92, 0.68, 0.82);

  // "YUM YUM'S" Woven Welcome Mat directly inside Front Double Entrance Doors (x = 1.8, z = 12.25)
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.018, 0.92),
    createStylizedMaterial({ map: getWelcomeMatTex(), roughness: 0.94 })
  );
  matMesh.position.set(1.8, 0.016, 12.25);
  matMesh.userData.skipNormalOutline = true;
  group.add(matMesh);

  // Framed Vintage French Pastry & Café Posters along the Front-Left Brick Wall!
  for (const [pz, variant] of [[7.15, 1], [10.35, 2]] as const) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.24, 0.94), darkWalnutMat);
    frame.position.set(-6.52, 2.32, pz);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 1.14),
      new THREE.MeshBasicMaterial({ map: getVintagePosterTex(variant) })
    );
    art.rotation.y = Math.PI / 2;
    art.position.set(-6.485, 2.32, pz);
    art.userData.skipNormalOutline = true;
    group.add(frame, art);
  }

  // Lush Botanical Hanging Potted Ferns with 3-Chain Brass Hangers & Alpha-Painted Serrated Fern Fronds (ZERO spiky blob spheres!)
  const terraPotMat = createStylizedMaterial({ color: 0xa45032, roughness: 0.78, rimColor: 0xffc89c });
  const fernLightMat = createStylizedMaterial({ color: 0x428858, roughness: 0.62, rimColor: 0xa6e8b4, rimStrength: 0.18 });
  const fernCardMat = new THREE.MeshStandardMaterial({
    map: getFernFrondTex(),
    alphaTest: 0.35,
    color: 0xd8f4da,
    emissive: 0x16381e,
    emissiveIntensity: 0.45,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  // Shifted middle hanging fern cleanly left (-2.05) so its brass chain never drops into Mrs. Higgins' speech bubble!
  for (const [fx, fz] of [[-4.35, 12.55], [-2.05, 12.55], [4.9, 12.55]]) {
    const fg = new THREE.Group();
    fg.position.set(fx, 3.06, fz);
    // Visible brass ceiling ring + 3 angled macramé/brass hanger chains attaching to terracotta rim!
    const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.01, 6, 12), regBrassMat);
    topRing.position.y = 0.82;
    const stemChain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 8), regBrassMat);
    stemChain.position.y = 1.12;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.14, 0.25, 16), terraPotMat);
    const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.022, 8, 18), terraPotMat);
    potRim.rotation.x = Math.PI / 2;
    potRim.position.y = 0.115;
    fg.add(topRing, stemChain, pot, potRim);
    for (let c = 0; c < 3; c++) {
      const a = (c / 3) * Math.PI * 2;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.74, 6), regBrassMat);
      chain.position.set(Math.cos(a) * 0.105, 0.46, Math.sin(a) * 0.105);
      chain.rotation.z = Math.cos(a) * 0.27;
      chain.rotation.x = -Math.sin(a) * 0.27;
      fg.add(chain);
    }
    // 14 graceful arched botanical serrated fern fronds spilling naturally over pot rim!
    for (let l = 0; l < 14; l++) {
      const a = (l / 14) * Math.PI * 2;
      const tier = l % 2;
      const frondCard = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.56), fernCardMat);
      const rad = tier === 0 ? 0.24 : 0.29;
      frondCard.position.set(Math.cos(a) * rad, tier === 0 ? 0.12 : -0.06, Math.sin(a) * rad);
      frondCard.rotation.order = 'YXZ';
      frondCard.rotation.y = -a + Math.PI / 2;
      frondCard.rotation.x = tier === 0 ? 0.85 : 0.42;
      frondCard.userData.skipNormalOutline = true;
      fg.add(frondCard);
    }
    group.add(fg);
  }

  // 2 Boutique Ceramic Floor Planters with Sculpted Indoor Fiddle-Leaf Fig Trees framing the Front Café corners!
  for (const [px, pz] of [[-5.6, 12.15], [5.25, 12.15]]) {
    const pg = new THREE.Group();
    pg.position.set(px, 0, pz);
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.44, 16), ceramicPlateMat);
    planter.position.y = 0.22;
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.25, 14), darkWalnutMat);
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.42;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.042, 1.05, 8), darkWalnutMat);
    trunk.position.y = 0.88;
    pg.add(planter, soil, trunk);
    for (let b = 0; b < 9; b++) {
      const a = (b / 9) * Math.PI * 2;
      const ly = 0.92 + (b % 3) * 0.22;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), b % 2 === 0 ? leafMat : fernLightMat);
      leaf.scale.set(1.35, 0.32, 0.95);
      leaf.position.set(Math.cos(a) * 0.22, ly, Math.sin(a) * 0.22);
      leaf.rotation.y = -a;
      leaf.rotation.z = -0.35;
      pg.add(leaf);
    }
    group.add(pg);
    addContactShadow(px, 0.013, pz, 0.68, 0.68, 0.84);
  }

  // 3 Ornate Vintage Brass Wall Sconces with Warm Wall-Wash Glow Halos along Front-Left Brick Wall!
  const sconceGlassMat = new THREE.MeshBasicMaterial({ color: 0xfff0c4 });
  const sconceWashMat = new THREE.MeshBasicMaterial({
    map: getSconceGlowTex(),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const sz of [5.55, 8.75, 11.85]) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 14), regBrassMat);
    plate.rotation.z = Math.PI / 2;
    plate.position.set(-6.52, 2.52, sz);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8), regBrassMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-6.39, 2.52, sz);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.045, 12), regBrassMat);
    collar.position.set(-6.27, 2.55, sz);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), sconceGlassMat);
    globe.position.set(-6.27, 2.66, sz);
    globe.userData.skipNormalOutline = true;
    const wash = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), sconceWashMat);
    wash.rotation.y = Math.PI / 2;
    wash.position.set(-6.49, 2.64, sz);
    wash.userData.skipNormalOutline = true;
    group.add(plate, arm, collar, globe, wash);
  }

  // Interactive Flipping OPEN / CLOSED Hanging Sign on the Front Glass Entrance Door (x = 1.8, y = 1.72, z = 13.08)
  const openClosedPivot = new THREE.Group();
  openClosedPivot.position.set(1.8, 1.74, 13.06);
  const signPlate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.3, 0.025), darkWalnutMat);
  // Front (+Z facing street & back -Z facing inside; start at CLOSED -> rotation.y = Math.PI shows CLOSED inside!)
  const openFace = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.26), new THREE.MeshBasicMaterial({ map: getOpenSignTex() }));
  openFace.position.z = -0.015;
  openFace.rotation.y = Math.PI;
  openFace.userData.skipNormalOutline = true;
  const closedFace = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.26), new THREE.MeshBasicMaterial({ map: getClosedSignTex() }));
  closedFace.position.z = 0.015;
  closedFace.userData.skipNormalOutline = true;
  const signStringL = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.28, 6), brassMat);
  signStringL.position.set(-0.14, 0.26, 0);
  signStringL.rotation.z = -0.45;
  const signStringR = signStringL.clone();
  signStringR.position.x = 0.14;
  signStringR.rotation.z = 0.45;
  openClosedPivot.add(signPlate, openFace, closedFace, signStringL, signStringR);
  openClosedPivot.rotation.y = Math.PI; // Starts CLOSED during Morning Prep!
  group.add(openClosedPivot);

  const updateDetails = (_dt: number, animTime: number, bellBounce: number, isOpen: boolean) => {
    // Animate rising warm steam wisps (espresso machine, stockpot, fresh cookies)
    for (const st of steamWisps) {
      const t = (animTime * 0.42 + st.phase) % 1.0;
      st.mesh.position.y = st.baseY + t * st.rise;
      st.mesh.position.x = st.baseX + Math.sin(animTime * 2.2 + st.phase * 6.28) * 0.045;
      st.mesh.position.z = st.baseZ + Math.cos(animTime * 1.9 + st.phase * 6.28) * 0.035;
      const sc = 0.55 + t * 0.95;
      st.mesh.scale.set(sc, sc, 1);
    }
    // Service bell spring hop when rung!
    serviceBell.scale.y = 1.0 - bellBounce * 0.16;
    serviceBell.position.y = 1.045 + Math.sin(bellBounce * Math.PI) * 0.025;
    // Smoothly flip OPEN / CLOSED sign 180° with gentle pendulum sway!
    const targetY = isOpen ? 0 : Math.PI;
    openClosedPivot.rotation.y = THREE.MathUtils.lerp(openClosedPivot.rotation.y, targetY, 0.12);
    openClosedPivot.rotation.z = Math.sin(animTime * 1.8) * 0.025;
  };

  return {
    serviceBellMesh: serviceBell,
    openClosedSignPivot: openClosedPivot,
    tableMessMeshes,
    updateDetails,
  };
}
