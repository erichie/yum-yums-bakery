import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { optimizeStaticHierarchy, optimizeRigidBone, assignRenderLayers, wrapSmartReflector } from '../engine/SceneOptimizer';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { ModelFactory } from './ModelFactory';
import { createStandMixer, createBrickHearthOven, createRecipePedestal } from './HeroProps';
import { getWalnutWoodTex, getWeatheredBrassTex } from './WeaponTextures';
import { WEAPON_ORDER, WEAPON_SPECS, WeaponId } from './WeaponTypes';
import {
  CustomerRig,
  FrontCafeRig,
  createCustomerCharacter,
  updateCustomerRig,
  buildFrontCafeAndHeroDetails,
} from './BakeryCustomers';
import type { WorldBubbleAnchor } from './AlienShipBuilder';

let cachedMorningSkyTex: THREE.CanvasTexture | null = null;
let cachedDaytimeSkyTex: THREE.CanvasTexture | null = null;
let cachedDayTownhouseWarmTex: THREE.CanvasTexture | null = null;
let cachedDayTownhouseCafeTex: THREE.CanvasTexture | null = null;
let cachedDayTownhouseDistTex: THREE.CanvasTexture | null = null;
let cachedDayStreetTex: THREE.CanvasTexture | null = null;
let cachedVanLogoTex: THREE.CanvasTexture | null = null;

function getVanLogoTex(): THREE.CanvasTexture {
  if (cachedVanLogoTex) return cachedVanLogoTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  // High-contrast deep emerald banner with double gold border & bold cream lettering (razor-crisp in both Daytime & Rainy Night!)
  ctx.fillStyle = '#14382c';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#f0c05a';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.strokeStyle = 'rgba(255, 232, 170, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 472, 152);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#081812';
  ctx.font = 'bold 78px Georgia, serif';
  ctx.fillText("YUM YUM'S", 259, 80);
  ctx.fillStyle = '#fff4d4';
  ctx.fillText("YUM YUM'S", 256, 77);
  ctx.fillStyle = '#ffd670';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('★ ARTISAN BAKERY ★', 256, 140);
  cachedVanLogoTex = new THREE.CanvasTexture(c);
  cachedVanLogoTex.colorSpace = THREE.SRGBColorSpace;
  cachedVanLogoTex.anisotropy = 8;
  return cachedVanLogoTex;
}

function drawDayTownhouseWindow(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
  arched = false,
  lintelCol = '#c4b8aa'
) {
  ctx.fillStyle = lintelCol;
  if (arched) {
    ctx.beginPath();
    ctx.arc(wx + ww * 0.5, wy + 18, ww * 0.56, Math.PI, 0);
    ctx.fill();
  } else {
    ctx.fillRect(wx - 14, wy - 22, ww + 28, 20);
    ctx.strokeStyle = '#3b332e';
    ctx.lineWidth = 3;
    ctx.strokeRect(wx - 14, wy - 22, ww + 28, 20);
  }
  ctx.fillStyle = lintelCol;
  ctx.fillRect(wx - 12, wy + wh, ww + 24, 18);
  ctx.strokeStyle = '#3b332e';
  ctx.lineWidth = 3;
  ctx.strokeRect(wx - 12, wy + wh, ww + 24, 18);

  // Crisp sunlit recessed window frame & bright daytime sky-reflecting blue glass (ZERO glowing yellow night lamps!)
  ctx.fillStyle = '#2c2826';
  ctx.fillRect(wx, wy, ww, wh);
  const g = ctx.createLinearGradient(wx, wy, wx + ww * 0.4, wy + wh);
  g.addColorStop(0.0, '#7eb2de');
  g.addColorStop(0.42, '#b8dbf2');
  g.addColorStop(0.76, '#6e98be');
  g.addColorStop(1.0, '#4a6884');
  ctx.fillStyle = g;
  ctx.fillRect(wx + 10, wy + 10, ww - 20, wh - 20);

  // Diagonal sunlit white-sky specular reflection across daytime glass
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.moveTo(wx + 16, wy + 10);
  ctx.lineTo(wx + 62, wy + 10);
  ctx.lineTo(wx + 28, wy + wh - 10);
  ctx.lineTo(wx + 10, wy + wh - 10);
  ctx.closePath();
  ctx.fill();

  // Crisp ivory/espresso window sashes
  ctx.fillStyle = '#ece6dc';
  ctx.fillRect(wx + ww * 0.5 - 4, wy + 10, 8, wh - 20);
  ctx.fillRect(wx + 10, wy + wh * 0.48, ww - 20, 8);
  ctx.fillRect(wx + 10, wy + wh * 0.26, ww - 20, 4);
  ctx.fillRect(wx + 10, wy + wh * 0.72, ww - 20, 4);
}

/** Sunlit Daytime/Morning Brooklyn Brownstone Townhouse Facade (warm terracotta brick + sky-reflecting daytime windows!) */
function getDayTownhouseWarmTex(): THREE.CanvasTexture {
  if (cachedDayTownhouseWarmTex) return cachedDayTownhouseWarmTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  drawBrickBackdrop(ctx, ['#b66b52', '#c4795d', '#a45d46', '#c98266', '#ae654d'], '#785a4c');

  ctx.fillStyle = '#685950';
  ctx.fillRect(0, 0, 1024, 54);
  ctx.fillStyle = '#c8baa8';
  ctx.fillRect(0, 54, 1024, 18);
  for (let dx = 14; dx < 1024; dx += 36) {
    ctx.fillStyle = '#8b7b6c';
    ctx.fillRect(dx, 72, 16, 18);
  }
  ctx.fillStyle = '#c6b8a6';
  ctx.fillRect(0, 692, 1024, 24);

  const cols = [84, 412, 740];
  const rows = [132, 416];
  for (let ri = 0; ri < rows.length; ri++) {
    for (let ci = 0; ci < cols.length; ci++) {
      drawDayTownhouseWindow(ctx, cols[ci], rows[ri], 200, 218, ri === 0, '#cfc2b0');
    }
  }

  // Sunlit emerald-painted Brooklyn shopfront with cozy shadowed interior depth & subtle sky-reflecting daytime glass (ZERO flat pale-blue void!)
  ctx.fillStyle = '#284a44';
  ctx.fillRect(0, 724, 1024, 300);
  ctx.fillStyle = '#1b3530';
  for (const px of [12, 332, 672, 984]) {
    ctx.fillRect(px, 724, 28, 300);
  }
  for (const [sx, sw] of [[54, 264], [374, 284], [714, 256]]) {
    const sg = ctx.createLinearGradient(sx, 770, sx, 986);
    sg.addColorStop(0.0, '#2c3d48');
    sg.addColorStop(0.45, '#4c6678');
    sg.addColorStop(0.85, '#3b4a52');
    sg.addColorStop(1.0, '#222b30');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 772, sw, 214);
    // Cozy shop interior shelves, cafe tables & draped curtain valance inside the window!
    ctx.fillStyle = 'rgba(24, 22, 20, 0.55)';
    ctx.fillRect(sx, 916, sw, 70);
    ctx.fillRect(sx + 18, 845, sw - 36, 10);
    ctx.fillRect(sx + 18, 882, sw - 36, 10);
    ctx.fillStyle = '#d4b484';
    ctx.fillRect(sx + 38, 824, 24, 21);
    ctx.fillRect(sx + 84, 828, 18, 17);
    ctx.fillRect(sx + sw - 78, 824, 28, 21);
    // Crisp translucent daytime sky diagonal sheen
    ctx.fillStyle = 'rgba(196, 228, 252, 0.28)';
    ctx.beginPath();
    ctx.moveTo(sx + 20, 772);
    ctx.lineTo(sx + 98, 772);
    ctx.lineTo(sx + 48, 986);
    ctx.lineTo(sx, 986);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ece6dc';
    ctx.lineWidth = 8;
    ctx.strokeRect(sx, 772, sw, 214);
    ctx.fillStyle = '#ece6dc';
    ctx.fillRect(sx + sw * 0.5 - 4, 772, 8, 214);
    ctx.fillRect(sx, 816, sw, 6);
  }
  cachedDayTownhouseWarmTex = new THREE.CanvasTexture(c);
  cachedDayTownhouseWarmTex.colorSpace = THREE.SRGBColorSpace;
  cachedDayTownhouseWarmTex.anisotropy = 8;
  return cachedDayTownhouseWarmTex;
}

/** Sunlit Daytime/Morning Warm Limestone & Red-Brick Corner Café Facade */
function getDayTownhouseCafeTex(): THREE.CanvasTexture {
  if (cachedDayTownhouseCafeTex) return cachedDayTownhouseCafeTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  drawBrickBackdrop(ctx, ['#c68868', '#d29674', '#b4785a', '#ca8d6c', '#be8162'], '#886a58');
  ctx.fillStyle = '#62564e';
  ctx.fillRect(0, 0, 1024, 48);
  ctx.fillStyle = '#d4c6b4';
  ctx.fillRect(0, 48, 1024, 18);
  ctx.fillStyle = '#ccbca8';
  ctx.fillRect(0, 680, 1024, 24);

  const cols = [120, 586];
  const rows = [110, 396];
  for (let ri = 0; ri < rows.length; ri++) {
    for (let ci = 0; ci < cols.length; ci++) {
      drawDayTownhouseWindow(ctx, cols[ci], rows[ri], 284, 232, false, '#d8cab8');
    }
  }

  ctx.fillStyle = '#254a42';
  ctx.fillRect(0, 704, 1024, 320);
  // Detailed sunlit mahogany door with brass handle, mail slot & interior shadowed glass!
  ctx.fillStyle = '#52301e';
  ctx.fillRect(88, 756, 232, 260);
  const dg = ctx.createLinearGradient(0, 774, 0, 942);
  dg.addColorStop(0.0, '#364d5e');
  dg.addColorStop(0.6, '#5c7c94');
  dg.addColorStop(1.0, '#2a3944');
  ctx.fillStyle = dg;
  ctx.fillRect(108, 774, 192, 168);
  ctx.fillStyle = 'rgba(210, 234, 252, 0.28)';
  ctx.fillRect(122, 774, 42, 168);
  ctx.fillStyle = '#3e2214';
  ctx.fillRect(108, 946, 192, 68);
  ctx.strokeStyle = '#7c5238';
  ctx.lineWidth = 4;
  ctx.strokeRect(124, 958, 160, 44);
  ctx.fillStyle = '#deb252';
  ctx.fillRect(274, 892, 10, 38);

  // Detailed daytime Parisian bistro window with interior wood shelving, potted plants, counter silhouette & crisp glass sheen!
  const cg = ctx.createLinearGradient(0, 764, 0, 1002);
  cg.addColorStop(0.0, '#2b3d4a');
  cg.addColorStop(0.48, '#4e6c82');
  cg.addColorStop(0.84, '#364652');
  cg.addColorStop(1.0, '#1e272e');
  ctx.fillStyle = cg;
  ctx.fillRect(368, 764, 586, 236);
  ctx.fillStyle = 'rgba(22, 18, 16, 0.62)';
  ctx.fillRect(368, 922, 586, 78);
  ctx.fillRect(390, 848, 540, 10);
  ctx.fillRect(390, 888, 540, 10);
  ctx.fillStyle = '#c89b62';
  for (const ix of [420, 470, 610, 665, 810, 875]) {
    ctx.fillRect(ix, 822, 26, 26);
  }
  ctx.fillStyle = 'rgba(204, 232, 255, 0.28)';
  ctx.beginPath();
  ctx.moveTo(410, 764);
  ctx.lineTo(545, 764);
  ctx.lineTo(445, 1000);
  ctx.lineTo(368, 1000);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#efe8dc';
  ctx.lineWidth = 10;
  ctx.strokeRect(368, 764, 586, 236);
  ctx.fillStyle = '#efe8dc';
  ctx.fillRect(560, 764, 10, 236);
  ctx.fillRect(758, 764, 10, 236);
  ctx.fillRect(368, 808, 586, 7);

  cachedDayTownhouseCafeTex = new THREE.CanvasTexture(c);
  cachedDayTownhouseCafeTex.colorSpace = THREE.SRGBColorSpace;
  cachedDayTownhouseCafeTex.anisotropy = 8;
  return cachedDayTownhouseCafeTex;
}

/** Sunlit Distant City Brownstone Skyline Texture (replaces flat untextured lavender/grey blocks in Morning & Daytime!) */
function getDayTownhouseDistTex(): THREE.CanvasTexture {
  if (cachedDayTownhouseDistTex) return cachedDayTownhouseDistTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b4927c';
  ctx.fillRect(0, 0, 512, 1024);
  const tones = ['#c49d86', '#b88f78', '#cca892', '#ae8670'];
  for (let row = 0; row < 64; row++) {
    const y = row * 16;
    const off = (row % 2) * 16;
    for (let x = -16; x < 512; x += 32) {
      ctx.fillStyle = tones[(row * 7 + Math.abs(x) * 3) % tones.length];
      ctx.fillRect(x + off + 1, y + 1, 30, 14);
    }
  }
  ctx.fillStyle = '#8b7a72';
  ctx.fillRect(0, 0, 512, 38);
  ctx.fillStyle = '#ded2c4';
  ctx.fillRect(0, 38, 512, 12);
  const cols = [48, 204, 360];
  const rows = [76, 244, 412, 580];
  for (const wy of rows) {
    for (const wx of cols) {
      ctx.fillStyle = '#ded2c4';
      ctx.fillRect(wx - 8, wy - 10, 114, 10);
      ctx.fillStyle = '#7ba8ce';
      ctx.fillRect(wx, wy, 98, 120);
      ctx.fillStyle = '#eee6da';
      ctx.fillRect(wx + 46, wy, 6, 120);
      ctx.fillRect(wx, wy + 58, 98, 6);
    }
  }
  ctx.fillStyle = '#4c6864';
  ctx.fillRect(0, 740, 512, 284);
  for (const sx of [34, 276]) {
    ctx.fillStyle = '#8cb6d6';
    ctx.fillRect(sx, 778, 200, 190);
    ctx.strokeStyle = '#eee6da';
    ctx.lineWidth = 7;
    ctx.strokeRect(sx, 778, 200, 190);
  }
  // Soft sunlit atmospheric aerial perspective haze
  ctx.fillStyle = 'rgba(210, 224, 240, 0.22)';
  ctx.fillRect(0, 0, 512, 1024);
  cachedDayTownhouseDistTex = new THREE.CanvasTexture(c);
  cachedDayTownhouseDistTex.colorSpace = THREE.SRGBColorSpace;
  return cachedDayTownhouseDistTex;
}

/** Sunlit Daytime Dry Brooklyn Street & Pale Granite Sidewalks */
function getDayStreetTex(): THREE.CanvasTexture {
  if (cachedDayStreetTex) return cachedDayStreetTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  const roadG = ctx.createLinearGradient(0, 0, 1024, 0);
  roadG.addColorStop(0.0, '#c2bab0');
  roadG.addColorStop(0.16, '#d6cfc4');
  roadG.addColorStop(0.18, '#6e7278');
  roadG.addColorStop(0.5, '#7c8288');
  roadG.addColorStop(0.76, '#6a7076');
  roadG.addColorStop(0.78, '#d4cdc2');
  roadG.addColorStop(1.0, '#beb6ac');
  ctx.fillStyle = roadG;
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.strokeStyle = 'rgba(84, 78, 72, 0.36)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 1024; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(170, y);
    ctx.moveTo(795, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(242, 212, 108, 0.72)';
  for (let y = 24; y < 1024; y += 96) {
    ctx.fillRect(472, y, 8, 52);
    ctx.fillRect(488, y, 8, 52);
  }
  cachedDayStreetTex = new THREE.CanvasTexture(c);
  cachedDayStreetTex.colorSpace = THREE.SRGBColorSpace;
  cachedDayStreetTex.anisotropy = 8;
  return cachedDayStreetTex;
}

let cachedFlourDustTex: THREE.CanvasTexture | null = null;
let cachedTownhouseWarmTex: THREE.CanvasTexture | null = null;
let cachedTownhouseCafeTex: THREE.CanvasTexture | null = null;
let cachedTownhouseDistantTex: THREE.CanvasTexture | null = null;
let cachedTownhouseSideTex: THREE.CanvasTexture | null = null;
let cachedWetStreetTex: THREE.CanvasTexture | null = null;
let cachedRainGlassTex: THREE.CanvasTexture | null = null;
let cachedExteriorRainTex: THREE.CanvasTexture | null = null;
let cachedDisplayGlassTex: THREE.CanvasTexture | null = null;
let cachedBrushedSteelTex: THREE.CanvasTexture | null = null;
let cachedTreeFoliageTex: THREE.CanvasTexture | null = null;
let cachedLampHaloTex: THREE.CanvasTexture | null = null;
let cachedRainySkyTex: THREE.CanvasTexture | null = null;
let cachedContactShadowTex: THREE.CanvasTexture | null = null;
let cachedPaintedBowlTex: THREE.CanvasTexture | null = null;
let cachedSpunBrassTex: THREE.CanvasTexture | null = null;
let cachedMarbleTex: THREE.CanvasTexture | null = null;
let cachedSpeedLoafTex: THREE.CanvasTexture | null = null;
let cachedRectAOShadowTex: THREE.CanvasTexture | null = null;
let cachedPendantGlowTex: THREE.CanvasTexture | null = null;
let cachedBatterSwirlTex: THREE.CanvasTexture | null = null;

/** Custom GLSL Fresnel + Studio Reflection Display Case Glass Shader (crystal-clear center, delicate Fresnel glass sheen & studio streaks — ZERO flat invisible or milky planes!) */
function createDisplayGlassShaderMat(glareTex: THREE.CanvasTexture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uGlareTex: { value: glareTex },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uGlareTex;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(abs(dot(normalize(vNormalW + vec3(0.0, 1e-6, 0.0)), normalize(vViewDir + vec3(0.0, 1e-6, 0.0)))), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndv, 1e-4), 2.6);
        vec4 glare = texture2D(uGlareTex, vUv);
        vec3 col = mix(vec3(0.86, 0.94, 0.96), vec3(1.0, 0.98, 0.94), glare.a * 0.8 + 0.2);
        float alpha = clamp(0.035 + fresnel * 0.24 + glare.a * 0.34, 0.0, 0.42);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function getRectAOShadowTex(): THREE.CanvasTexture {
  if (cachedRectAOShadowTex) return cachedRectAOShadowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  // Layered rich rounded-rectangle Gaussian AO shadow anchoring ALL 4 corners & edges firmly onto bright reflective floor tiles!
  const layers: [number, number][] = [
    [6, 0.22],
    [14, 0.34],
    [22, 0.48],
    [30, 0.66],
    [38, 0.84],
    [46, 0.96],
  ];
  for (const [inset, a] of layers) {
    ctx.fillStyle = `rgba(10, 5, 3, ${a})`;
    const r = Math.max(8, 28 - inset * 0.4);
    const x = inset;
    const y = inset;
    const w = 256 - inset * 2;
    const h = 256 - inset * 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  }
  cachedRectAOShadowTex = new THREE.CanvasTexture(c);
  cachedRectAOShadowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedRectAOShadowTex;
}

function getPendantGlowTex(): THREE.CanvasTexture {
  if (cachedPendantGlowTex) return cachedPendantGlowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Vertical V maps from apex (v=1 -> y=0) to outer lip (v=0 -> y=256): warm incandescent white-gold center -> rich glowing burnished gold rim!
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#fffce6');
  g.addColorStop(0.32, '#fff0b2');
  g.addColorStop(0.68, '#f0c66c');
  g.addColorStop(1.0, '#c68b38');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  cachedPendantGlowTex = new THREE.CanvasTexture(c);
  cachedPendantGlowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPendantGlowTex;
}

function getBatterSwirlTex(): THREE.CanvasTexture {
  if (cachedBatterSwirlTex) return cachedBatterSwirlTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  bg.addColorStop(0.0, '#fbf0be');
  bg.addColorStop(0.65, '#f0d88c');
  bg.addColorStop(1.0, '#dfc170');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  // Creamy whisked spiral batter ribbons & vanilla bean specks
  ctx.strokeStyle = 'rgba(255, 252, 232, 0.45)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let t = 0; t < 38; t++) {
    const a = t * 0.42;
    const r = t * 2.8;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(182, 146, 72, 0.25)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let t = 0; t < 36; t++) {
    const a = t * 0.42 + 0.45;
    const r = t * 2.8 + 4;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  cachedBatterSwirlTex = new THREE.CanvasTexture(c);
  cachedBatterSwirlTex.colorSpace = THREE.SRGBColorSpace;
  return cachedBatterSwirlTex;
}

/** Custom GLSL Volumetric Fresnel Tractor Beam Shader (ultra-silky radial mist dissolution, scrolling rain-mist wisps, ZERO hard geometric cone borders!) */
function createVolumetricBeamMat(colorHex: number, peakOpacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: peakOpacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        float ndv = abs(dot(normalize(vWorldNormal + vec3(0.0, 1e-6, 0.0)), normalize(vViewDir + vec3(0.0, 1e-6, 0.0))));
        float radialFade = pow(clamp(ndv, 1e-4, 1.0), 3.15);
        float topFade = smoothstep(1.0, 0.80, vUv.y);
        float botFade = smoothstep(0.0, 0.28, vUv.y);
        float wisp1 = sin(vUv.x * 18.84 + vUv.y * 6.0 - uTime * 2.2) * 0.16 + 0.84;
        float wisp2 = sin(vUv.x * 31.4 - vUv.y * 10.0 + uTime * 3.1) * 0.12 + 0.88;
        float alpha = radialFade * topFade * botFade * wisp1 * wisp2 * uOpacity;
        gl_FragColor = vec4(uColor * (0.88 + radialFade * 0.42), alpha);
      }
    `,
  });
}

function getMarbleTex(): THREE.CanvasTexture {
  if (cachedMarbleTex) return cachedMarbleTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0.0, '#ede6d8');
  g.addColorStop(0.45, '#e0d6c5');
  g.addColorStop(0.78, '#eae2d4');
  g.addColorStop(1.0, '#dcd2c0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  // Soft organic stone mineral clouds
  for (let i = 0; i < 18; i++) {
    const cx = (i * 89) % 512;
    const cy = (i * 61) % 512;
    const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 86);
    rg.addColorStop(0, i % 2 === 0 ? 'rgba(155, 145, 134, 0.16)' : 'rgba(255, 252, 245, 0.18)');
    rg.addColorStop(1, 'rgba(155, 145, 134, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx - 86, cy - 86, 172, 172);
  }
  // Distinct elegant Calacatta grey-taupe marble veining (primary & feathery secondary veins!)
  for (let v = 0; v < 22; v++) {
    ctx.beginPath();
    let vx = (v * 67) % 512;
    let vy = (v * 39) % 512;
    ctx.moveTo(vx, vy);
    for (let s = 0; s < 10; s++) {
      vx += 26 + ((v * 13 + s * 19) % 40);
      vy += ((v + s) % 2 === 0 ? 1 : -1) * (12 + ((s * 23) % 24));
      ctx.lineTo(vx, vy);
    }
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(92, 86, 82, 0.34)' : 'rgba(128, 120, 112, 0.22)';
    ctx.lineWidth = v % 4 === 0 ? 3.2 : 1.4;
    ctx.stroke();
  }
  cachedMarbleTex = new THREE.CanvasTexture(c);
  cachedMarbleTex.wrapS = THREE.RepeatWrapping;
  cachedMarbleTex.wrapT = THREE.RepeatWrapping;
  cachedMarbleTex.repeat.set(3, 1);
  cachedMarbleTex.colorSpace = THREE.SRGBColorSpace;
  return cachedMarbleTex;
}

function getSpeedLoafTex(): THREE.CanvasTexture {
  if (cachedSpeedLoafTex) return cachedSpeedLoafTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 112, 16, 128, 128, 130);
  g.addColorStop(0.0, '#d89b52');
  g.addColorStop(0.55, '#b66c2d');
  g.addColorStop(1.0, '#784018');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Crisp artisanal flour dusting + bold scored golden sourdough ear slashes
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = `rgba(255, 246, 228, ${0.11 + (i % 4) * 0.05})`;
    ctx.fillRect((i * 53) % 256, (i * 89) % 256, 6, 5);
  }
  ctx.strokeStyle = '#fff0cc';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  for (const sy of [86, 130, 174]) {
    ctx.beginPath();
    ctx.moveTo(48, sy - 14);
    ctx.quadraticCurveTo(128, sy + 6, 208, sy - 10);
    ctx.stroke();
  }
  cachedSpeedLoafTex = new THREE.CanvasTexture(c);
  cachedSpeedLoafTex.colorSpace = THREE.SRGBColorSpace;
  return cachedSpeedLoafTex;
}

function getBrushedSteelTex(): THREE.CanvasTexture {
  if (cachedBrushedSteelTex) return cachedBrushedSteelTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0.0, '#9ea8b2');
  g.addColorStop(0.28, '#cdd5dc');
  g.addColorStop(0.55, '#89939e');
  g.addColorStop(0.8, '#bfc8d2');
  g.addColorStop(1.0, '#7c8690');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  // Crisp horizontal brushed stainless steel grain lines + subtle seam rivets
  for (let y = 0; y < 512; y += 2) {
    const a = 0.04 + ((y * 17) % 10) * 0.012;
    ctx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${a})` : `rgba(28,34,42,${a})`;
    ctx.fillRect(0, y, 512, 1);
  }
  ctx.strokeStyle = 'rgba(25, 30, 38, 0.32)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 496, 496);
  cachedBrushedSteelTex = new THREE.CanvasTexture(c);
  cachedBrushedSteelTex.colorSpace = THREE.SRGBColorSpace;
  cachedBrushedSteelTex.anisotropy = 8;
  return cachedBrushedSteelTex;
}

function getTreeFoliageTex(): THREE.CanvasTexture {
  if (cachedTreeFoliageTex) return cachedTreeFoliageTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  // Delicate wispy twilight rainy street-tree leaf cluster (organic alpha leaves — NEVER solid broccoli!)
  for (let i = 0; i < 85; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = Math.sqrt(i / 85) * 96;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r * 0.85;
    const lw = 11 + (i % 5) * 4;
    const lh = 6 + (i % 3) * 3;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + (i % 4) * 0.4);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(32, 48, 62, 0.72)' : 'rgba(20, 31, 42, 0.66)';
    ctx.beginPath();
    ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  cachedTreeFoliageTex = new THREE.CanvasTexture(c);
  cachedTreeFoliageTex.colorSpace = THREE.SRGBColorSpace;
  return cachedTreeFoliageTex;
}

function getTownhouseSideBrickTex(): THREE.CanvasTexture {
  if (cachedTownhouseSideTex) return cachedTownhouseSideTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  // Weathered dark twilight brick side wall with faint muted side windows & rain grime (ZERO flat untextured gray boxes!)
  ctx.fillStyle = '#1b232e';
  ctx.fillRect(0, 0, 512, 1024);
  const tones = ['#2c3340', '#353946', '#252c38', '#3c3b48'];
  for (let row = 0; row < 64; row++) {
    const y = row * 16;
    const off = (row % 2) * 18;
    for (let x = -18; x < 512; x += 36) {
      ctx.fillStyle = tones[(row * 5 + Math.abs(x) * 3) % tones.length];
      ctx.fillRect(x + off + 1, y + 1, 34, 14);
    }
  }
  // Subtle recessed dark-slate side windows & vertical rain-grime streaks
  for (const wy of [150, 420, 680]) {
    for (const wx of [96, 312]) {
      ctx.fillStyle = '#131a24';
      ctx.fillRect(wx, wy, 92, 148);
      ctx.fillStyle = (wx + wy) % 3 === 0 ? '#5c4b38' : '#223142';
      ctx.fillRect(wx + 8, wy + 8, 76, 132);
    }
  }
  ctx.fillStyle = 'rgba(30, 46, 66, 0.34)';
  ctx.fillRect(0, 0, 512, 1024);
  cachedTownhouseSideTex = new THREE.CanvasTexture(c);
  cachedTownhouseSideTex.colorSpace = THREE.SRGBColorSpace;
  return cachedTownhouseSideTex;
}

function getPaintedSteelBowlTex(): THREE.CanvasTexture {
  if (cachedPaintedBowlTex) return cachedPaintedBowlTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // High-contrast studio brushed stainless-steel reflection (warm champagne-gold oven reflection left + razor-crisp pure white specular gleam + deep gunmetal charcoal core + cool rainy-blue window bounce right!)
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0.0, '#464d56');
  g.addColorStop(0.11, '#d8bc94');
  g.addColorStop(0.22, '#ffffff');
  g.addColorStop(0.32, '#a8b2be');
  g.addColorStop(0.49, '#242a33');
  g.addColorStop(0.66, '#7d9db8');
  g.addColorStop(0.80, '#eef6ff');
  g.addColorStop(0.91, '#687380');
  g.addColorStop(1.0, '#464d56');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  // Grounded dark underside bounce + luminous crisp rolled-steel lip highlight at top rim
  const vg = ctx.createLinearGradient(0, 0, 0, 256);
  vg.addColorStop(0.0, 'rgba(14, 10, 14, 0.56)');
  vg.addColorStop(0.28, 'rgba(20, 16, 22, 0.18)');
  vg.addColorStop(0.76, 'rgba(255, 254, 250, 0.14)');
  vg.addColorStop(1.0, 'rgba(255, 254, 250, 0.58)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 512, 256);
  // Delicate silky spun stainless micro-brush sheen (ZERO dark horizontal ribbing at grazing angles!)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let y = 4; y < 256; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  cachedPaintedBowlTex = new THREE.CanvasTexture(c);
  cachedPaintedBowlTex.wrapS = THREE.RepeatWrapping;
  cachedPaintedBowlTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPaintedBowlTex;
}

function getSpunBrassTex(): THREE.CanvasTexture {
  if (cachedSpunBrassTex) return cachedSpunBrassTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Rich antique aged burnished brass exterior (dark bronze shadow -> warm burnished gold specular band -> dark bronze!)
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0.0, '#4a3518');
  g.addColorStop(0.22, '#926f32');
  g.addColorStop(0.38, '#dfc06e');
  g.addColorStop(0.56, '#7a5924');
  g.addColorStop(0.78, '#422e14');
  g.addColorStop(0.92, '#a67f3a');
  g.addColorStop(1.0, '#4a3518');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  const vg = ctx.createLinearGradient(0, 0, 0, 256);
  vg.addColorStop(0.0, 'rgba(24, 16, 8, 0.34)');
  vg.addColorStop(0.45, 'rgba(255, 236, 175, 0.14)');
  vg.addColorStop(1.0, 'rgba(20, 13, 6, 0.38)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 512, 256);
  cachedSpunBrassTex = new THREE.CanvasTexture(c);
  cachedSpunBrassTex.wrapS = THREE.RepeatWrapping;
  cachedSpunBrassTex.colorSpace = THREE.SRGBColorSpace;
  return cachedSpunBrassTex;
}

function getContactShadowTex(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(18, 10, 6, 0.72)');
  g.addColorStop(0.5, 'rgba(22, 12, 8, 0.42)');
  g.addColorStop(0.82, 'rgba(26, 14, 9, 0.12)');
  g.addColorStop(1.0, 'rgba(26, 14, 9, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedContactShadowTex = new THREE.CanvasTexture(c);
  cachedContactShadowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedContactShadowTex;
}

function getRainySkyTex(): THREE.CanvasTexture {
  if (cachedRainySkyTex) return cachedRainySkyTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Deep atmospheric rainy twilight storm sky with distant misty city skyline silhouette along lower horizon (ZERO bare pale blue horizon void!)
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#13202e');
  g.addColorStop(0.32, '#21364a');
  g.addColorStop(0.62, '#354f66');
  g.addColorStop(0.84, '#2d4156');
  g.addColorStop(1.0, '#1b2838');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  // Moody layered storm clouds
  for (let i = 0; i < 24; i++) {
    const cx = (i * 97) % 512;
    const cy = 24 + (i * 47) % 260;
    const rad = 88 + (i % 4) * 34;
    const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, rad);
    rg.addColorStop(0, i % 3 === 0 ? 'rgba(116, 152, 178, 0.16)' : 'rgba(16, 26, 38, 0.24)');
    rg.addColorStop(1, 'rgba(34, 52, 70, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  // Distant misty twilight city skyline silhouettes + faint glowing distant apartment specks sealing the horizon!
  const skyHeights = [195, 225, 175, 245, 210, 260, 185, 230, 200, 250, 190, 220, 240, 180, 215, 235];
  for (let i = 0; i < skyHeights.length; i++) {
    const bx = i * 32;
    const bh = skyHeights[i];
    ctx.fillStyle = i % 2 === 0 ? '#1d2c3c' : '#243548';
    ctx.fillRect(bx, 512 - bh, 34, bh);
    for (let wy = 512 - bh + 14; wy < 496; wy += 18) {
      for (let wx = bx + 6; wx < bx + 28; wx += 10) {
        if ((wx * 7 + wy * 3 + i) % 5 === 0) {
          ctx.fillStyle = 'rgba(222, 182, 118, 0.34)';
          ctx.fillRect(wx, wy, 4, 7);
        }
      }
    }
  }
  cachedRainySkyTex = new THREE.CanvasTexture(c);
  cachedRainySkyTex.colorSpace = THREE.SRGBColorSpace;
  return cachedRainySkyTex;
}

function getMorningSkyTex(): THREE.CanvasTexture {
  if (cachedMorningSkyTex) return cachedMorningSkyTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Crisp golden-rose 6:00 AM sunrise sky with soft pastel morning clouds & distant skyline
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#3a5d8e');
  g.addColorStop(0.35, '#7e8db6');
  g.addColorStop(0.65, '#d99e7e');
  g.addColorStop(0.88, '#f6c890');
  g.addColorStop(1.0, '#e0a070');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18; i++) {
    const cx = (i * 89) % 512;
    const cy = 48 + (i * 41) % 230;
    const rad = 76 + (i % 4) * 28;
    const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad);
    rg.addColorStop(0, 'rgba(255, 224, 184, 0.34)');
    rg.addColorStop(1, 'rgba(255, 210, 170, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  const skyHeights = [180, 210, 165, 225, 195, 240, 170, 215, 185, 230, 175, 205, 220, 165, 200, 215];
  for (let i = 0; i < skyHeights.length; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#6a657c' : '#7b7186';
    ctx.fillRect(i * 32, 512 - skyHeights[i], 34, skyHeights[i]);
  }
  cachedMorningSkyTex = new THREE.CanvasTexture(c);
  cachedMorningSkyTex.colorSpace = THREE.SRGBColorSpace;
  return cachedMorningSkyTex;
}

function getDaytimeSkyTex(): THREE.CanvasTexture {
  if (cachedDaytimeSkyTex) return cachedDaytimeSkyTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Cheerful bright 12:30 PM sunny sky with fluffy painterly clouds & crisp city horizon!
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#2e72be');
  g.addColorStop(0.38, '#66a8e0');
  g.addColorStop(0.72, '#a8d4f2');
  g.addColorStop(1.0, '#d2eaf8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 20; i++) {
    const cx = (i * 93) % 512;
    const cy = 40 + (i * 43) % 240;
    const rad = 64 + (i % 4) * 26;
    const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, rad);
    rg.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
    rg.addColorStop(0.6, 'rgba(246, 250, 255, 0.24)');
    rg.addColorStop(1, 'rgba(240, 248, 255, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  const skyHeights = [175, 205, 160, 220, 190, 235, 165, 210, 180, 225, 170, 200, 215, 160, 195, 210];
  for (let i = 0; i < skyHeights.length; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#7494b4' : '#85a2c0';
    ctx.fillRect(i * 32, 512 - skyHeights[i], 34, skyHeights[i]);
  }
  cachedDaytimeSkyTex = new THREE.CanvasTexture(c);
  cachedDaytimeSkyTex.colorSpace = THREE.SRGBColorSpace;
  return cachedDaytimeSkyTex;
}

function getLampHaloTex(): THREE.CanvasTexture {
  if (cachedLampHaloTex) return cachedLampHaloTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
  g.addColorStop(0.0, 'rgba(255, 246, 210, 0.92)');
  g.addColorStop(0.22, 'rgba(255, 210, 128, 0.52)');
  g.addColorStop(0.55, 'rgba(235, 166, 78, 0.18)');
  g.addColorStop(1.0, 'rgba(235, 166, 78, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  cachedLampHaloTex = new THREE.CanvasTexture(c);
  cachedLampHaloTex.colorSpace = THREE.SRGBColorSpace;
  return cachedLampHaloTex;
}

function getDisplayCaseGlassTex(): THREE.CanvasTexture {
  if (cachedDisplayGlassTex) return cachedDisplayGlassTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  // Ultra-clear museum display glass (96% transparent center, ZERO flat white haze band, ONLY delicate razor-sharp diagonal reflection streaks & thin bevel edge!)
  ctx.save();
  const glare1 = ctx.createLinearGradient(65, 0, 140, 512);
  glare1.addColorStop(0.0, 'rgba(255, 252, 244, 0.0)');
  glare1.addColorStop(0.45, 'rgba(255, 252, 244, 0.22)');
  glare1.addColorStop(0.55, 'rgba(255, 255, 255, 0.34)');
  glare1.addColorStop(0.66, 'rgba(255, 252, 244, 0.08)');
  glare1.addColorStop(1.0, 'rgba(255, 252, 244, 0.0)');
  ctx.fillStyle = glare1;
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(110, 0);
  ctx.lineTo(192, 512);
  ctx.lineTo(148, 512);
  ctx.closePath();
  ctx.fill();

  const glare2 = ctx.createLinearGradient(340, 0, 388, 512);
  glare2.addColorStop(0.0, 'rgba(224, 242, 255, 0.0)');
  glare2.addColorStop(0.5, 'rgba(232, 246, 255, 0.18)');
  glare2.addColorStop(1.0, 'rgba(224, 242, 255, 0.0)');
  ctx.fillStyle = glare2;
  ctx.beginPath();
  ctx.moveTo(342, 0);
  ctx.lineTo(364, 0);
  ctx.lineTo(430, 512);
  ctx.lineTo(408, 512);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp subtle polished bevel glass rim
  ctx.strokeStyle = 'rgba(232, 246, 244, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 506, 506);

  cachedDisplayGlassTex = new THREE.CanvasTexture(c);
  cachedDisplayGlassTex.colorSpace = THREE.SRGBColorSpace;
  return cachedDisplayGlassTex;
}

function getFlourDustTex(): THREE.CanvasTexture {
  if (cachedFlourDustTex) return cachedFlourDustTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  // Rich powdery-white hand-dusted baker's flour clouds strictly inside r <= 88px (ZERO rectangular decal clip — reads unmistakably as real baking flour!)
  const blobs = [
    [128, 128, 84, 0.84],
    [102, 116, 54, 0.66],
    [154, 140, 50, 0.62],
    [120, 154, 44, 0.56],
    [142, 108, 36, 0.48],
  ];
  for (const [bx, by, br, ba] of blobs) {
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, br);
    g.addColorStop(0, `rgba(255, 253, 248, ${ba})`);
    g.addColorStop(0.45, `rgba(252, 248, 238, ${ba * 0.54})`);
    g.addColorStop(0.78, `rgba(250, 245, 232, ${ba * 0.14})`);
    g.addColorStop(1, 'rgba(250, 245, 232, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  // Crisp powdery flour granules & scattered dust specks around perimeter
  for (let i = 0; i < 360; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = Math.pow(((i * 37) % 100) / 100, 0.68) * 102;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    const edgeFade = Math.max(0, 1 - r / 106);
    ctx.fillStyle = `rgba(255, 254, 250, ${(0.28 + (i % 5) * 0.12) * edgeFade})`;
    const sz = i % 5 === 0 ? 3.2 : 1.8;
    ctx.fillRect(x, y, sz, sz);
  }
  cachedFlourDustTex = new THREE.CanvasTexture(c);
  cachedFlourDustTex.colorSpace = THREE.SRGBColorSpace;
  return cachedFlourDustTex;
}

function drawBrickBackdrop(ctx: CanvasRenderingContext2D, tones: string[], mortar: string) {
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, 1024, 1024);
  for (let row = 0; row < 64; row++) {
    const y = row * 16;
    const off = (row % 2) * 20;
    for (let x = -20; x < 1024; x += 40) {
      ctx.fillStyle = tones[(row * 7 + Math.abs(x) * 3) % tones.length];
      ctx.fillRect(x + off + 1, y + 1, 38, 14);
    }
  }
}

function drawTownhouseWindow(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
  warm: boolean,
  arched = false,
  lintelCol = '#5c5856'
) {
  // Molded stone lintel / arched keystone & recessed window sill
  ctx.fillStyle = lintelCol;
  if (arched) {
    ctx.beginPath();
    ctx.arc(wx + ww * 0.5, wy + 18, ww * 0.56, Math.PI, 0);
    ctx.fill();
  } else {
    ctx.fillRect(wx - 14, wy - 22, ww + 28, 20);
    ctx.strokeStyle = '#14171f';
    ctx.lineWidth = 3;
    ctx.strokeRect(wx - 14, wy - 22, ww + 28, 20);
  }
  ctx.fillStyle = lintelCol;
  ctx.fillRect(wx - 12, wy + wh, ww + 24, 18);
  ctx.strokeStyle = '#14171f';
  ctx.lineWidth = 3;
  ctx.strokeRect(wx - 12, wy + wh, ww + 24, 18);

  // Deep recessed shadow box
  ctx.fillStyle = '#11161f';
  ctx.fillRect(wx, wy, ww, wh);

  // Glowing interior apartment glass vs cool twilight reflection glass
  const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
  if (warm) {
    g.addColorStop(0.0, '#2a2b34');
    g.addColorStop(0.35, '#8a623c');
    g.addColorStop(0.75, '#dda45d');
    g.addColorStop(1.0, '#f8d690');
  } else {
    g.addColorStop(0.0, '#182433');
    g.addColorStop(0.55, '#2b425c');
    g.addColorStop(1.0, '#446380');
  }
  ctx.fillStyle = g;
  ctx.fillRect(wx + 10, wy + 10, ww - 20, wh - 20);

  if (warm) {
    // Draped curtains + warm lamp silhouette inside apartment
    ctx.fillStyle = 'rgba(26, 22, 30, 0.48)';
    ctx.fillRect(wx + 10, wy + 10, ww * 0.16, wh - 20);
    ctx.fillRect(wx + ww - 10 - ww * 0.16, wy + 10, ww * 0.16, wh - 20);
    const lg = ctx.createRadialGradient(wx + ww * 0.5, wy + wh * 0.65, 4, wx + ww * 0.5, wy + wh * 0.65, ww * 0.48);
    lg.addColorStop(0, 'rgba(255, 240, 190, 0.72)');
    lg.addColorStop(1, 'rgba(255, 210, 120, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(wx + 10, wy + 10, ww - 20, wh - 20);
  }
  // Crisp sash mullions
  ctx.fillStyle = '#141a24';
  ctx.fillRect(wx + ww * 0.5 - 4, wy + 10, 8, wh - 20);
  ctx.fillRect(wx + 10, wy + wh * 0.48, ww - 20, 9);
  ctx.fillRect(wx + 10, wy + wh * 0.26, ww - 20, 4);
  ctx.fillRect(wx + 10, wy + wh * 0.72, ww - 20, 4);
}

/** Building Style A: Classic warm weathered Brooklyn brick townhouse (left-center across street in concept art!) */
function getTownhouseWarmBrickTex(): THREE.CanvasTexture {
  if (cachedTownhouseWarmTex) return cachedTownhouseWarmTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  drawBrickBackdrop(ctx, ['#4a373a', '#573e3e', '#3d3036', '#614644', '#45353a'], '#231c22');

  // Heavy brownstone roofline cornice + carved brackets + stringcourse belt
  ctx.fillStyle = '#24222b';
  ctx.fillRect(0, 0, 1024, 54);
  ctx.fillStyle = '#5c5358';
  ctx.fillRect(0, 54, 1024, 18);
  for (let dx = 14; dx < 1024; dx += 36) {
    ctx.fillStyle = '#312b34';
    ctx.fillRect(dx, 72, 16, 18);
  }
  ctx.fillStyle = '#564f56';
  ctx.fillRect(0, 692, 1024, 24);
  ctx.fillStyle = '#181822';
  ctx.fillRect(0, 716, 1024, 8);

  // 3 columns x 2 stories of arched-lintel warm brick townhouse windows
  const cols = [84, 412, 740];
  const rows = [132, 416];
  const litMask = [
    [true, true, false],
    [false, true, true],
  ];
  for (let ri = 0; ri < rows.length; ri++) {
    for (let ci = 0; ci < cols.length; ci++) {
      drawTownhouseWindow(ctx, cols[ci], rows[ri], 200, 218, litMask[ri][ci], ri === 0, '#6a5e5e');
    }
  }

  // Ground-floor dark emerald-slate bistro façade with DEEP warm-shadowed leaded café windows (ZERO flat pale-yellow emissive slabs!)
  ctx.fillStyle = '#1b262c';
  ctx.fillRect(0, 724, 1024, 300);
  ctx.fillStyle = '#121b20';
  for (const px of [12, 332, 672, 984]) {
    ctx.fillRect(px, 724, 28, 300);
  }
  for (const [sx, sw] of [[54, 264], [374, 284], [714, 256]]) {
    const sg = ctx.createLinearGradient(sx, 770, sx, 986);
    sg.addColorStop(0.0, '#181412');
    sg.addColorStop(0.32, '#3d2c1b');
    sg.addColorStop(0.75, '#7c5a2e');
    sg.addColorStop(1.0, '#a67b42');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 772, sw, 214);
    // Warm hanging Edison bulb + soft golden localized pool inside dark cozy bistro
    ctx.fillStyle = '#141212';
    ctx.fillRect(sx + sw * 0.5 - 2, 772, 4, 46);
    const orb = ctx.createRadialGradient(sx + sw * 0.5, 824, 3, sx + sw * 0.5, 824, 72);
    orb.addColorStop(0, 'rgba(255, 232, 168, 0.92)');
    orb.addColorStop(0.35, 'rgba(218, 152, 66, 0.42)');
    orb.addColorStop(1, 'rgba(180, 112, 42, 0)');
    ctx.fillStyle = orb;
    ctx.fillRect(sx, 772, sw, 140);
    // Dark silhouetted café tables, chair backs & shelving inside room
    ctx.fillStyle = 'rgba(16, 14, 16, 0.78)';
    ctx.fillRect(sx, 930, sw, 56);
    ctx.fillRect(sx + 28, 898, 56, 36);
    ctx.fillRect(sx + sw - 92, 902, 64, 32);
    // Subtle cool rainy glass diagonal reflection sheen across window
    ctx.fillStyle = 'rgba(110, 152, 188, 0.08)';
    ctx.beginPath();
    ctx.moveTo(sx + 18, 772);
    ctx.lineTo(sx + 74, 772);
    ctx.lineTo(sx + 38, 986);
    ctx.lineTo(sx, 986);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#11181e';
    ctx.lineWidth = 8;
    ctx.strokeRect(sx, 772, sw, 214);
    ctx.fillStyle = '#11181e';
    ctx.fillRect(sx + sw * 0.5 - 4, 772, 8, 214);
    ctx.fillRect(sx, 816, sw, 6);
  }

  // Soft rainy twilight atmospheric cool tint
  ctx.fillStyle = 'rgba(42, 68, 96, 0.16)';
  ctx.fillRect(0, 0, 1024, 1024);

  cachedTownhouseWarmTex = new THREE.CanvasTexture(c);
  cachedTownhouseWarmTex.colorSpace = THREE.SRGBColorSpace;
  cachedTownhouseWarmTex.anisotropy = 8;
  return cachedTownhouseWarmTex;
}

/** Building Style B: Close right-hand red-brown brick café corner (matches right window bay of concept art with 3D emerald awning!) */
function getTownhouseCafeAwningTex(): THREE.CanvasTexture {
  if (cachedTownhouseCafeTex) return cachedTownhouseCafeTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  drawBrickBackdrop(ctx, ['#55393a', '#63413f', '#463136', '#5a3f3e', '#4c3438'], '#241a20');

  ctx.fillStyle = '#201d26';
  ctx.fillRect(0, 0, 1024, 48);
  ctx.fillStyle = '#5c5258';
  ctx.fillRect(0, 48, 1024, 18);
  ctx.fillStyle = '#4e4850';
  ctx.fillRect(0, 680, 1024, 24);

  // Two tall bold columns of upper apartment windows (larger scale matching close right townhouse in concept art!)
  const cols = [120, 586];
  const rows = [110, 396];
  const litMask = [
    [false, true],
    [true, false],
  ];
  for (let ri = 0; ri < rows.length; ri++) {
    for (let ci = 0; ci < cols.length; ci++) {
      drawTownhouseWindow(ctx, cols[ci], rows[ri], 284, 232, litMask[ri][ci], false, '#5e5860');
    }
  }

  // Rich cozy glowing ground-floor café storefront beneath the 3D projecting emerald awning (DEEP warm moody café interior — ZERO bright yellow slabs!)
  ctx.fillStyle = '#141e24';
  ctx.fillRect(0, 704, 1024, 320);
  // Left entry door with dark wood panels & warm recessed glass
  ctx.fillStyle = '#1a1618';
  ctx.fillRect(88, 756, 232, 260);
  const doorG = ctx.createLinearGradient(0, 768, 0, 960);
  doorG.addColorStop(0.0, '#1c1612');
  doorG.addColorStop(0.45, '#543c22');
  doorG.addColorStop(1.0, '#8f6636');
  ctx.fillStyle = doorG;
  ctx.fillRect(108, 774, 192, 168);
  ctx.fillStyle = '#151920';
  ctx.fillRect(108, 946, 192, 68);
  ctx.fillStyle = '#cfa048';
  ctx.fillRect(272, 896, 8, 34);

  // Right panoramic moody golden-amber café interior with warm Edison bulbs, back shelves, espresso bar & silhouettes!
  const cafeG = ctx.createLinearGradient(0, 764, 0, 1002);
  cafeG.addColorStop(0.0, '#181412');
  cafeG.addColorStop(0.32, '#4a351e');
  cafeG.addColorStop(0.74, '#8d6634');
  cafeG.addColorStop(1.0, '#b28446');
  ctx.fillStyle = cafeG;
  ctx.fillRect(368, 764, 586, 236);
  // Back wall café shelving & warm hanging Edison globes
  ctx.fillStyle = 'rgba(22, 16, 14, 0.52)';
  ctx.fillRect(390, 845, 540, 8);
  ctx.fillRect(390, 885, 540, 8);
  for (const lx of [468, 658, 846]) {
    ctx.fillStyle = '#181414';
    ctx.fillRect(lx - 2, 764, 4, 52);
    const glow = ctx.createRadialGradient(lx, 822, 3, lx, 822, 78);
    glow.addColorStop(0, 'rgba(255, 236, 178, 0.94)');
    glow.addColorStop(0.38, 'rgba(224, 158, 70, 0.44)');
    glow.addColorStop(1, 'rgba(180, 118, 44, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 78, 764, 156, 148);
    ctx.fillStyle = '#fff4cc';
    ctx.beginPath();
    ctx.arc(lx, 820, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Café foreground counter, bistro tables & seated silhouettes
  ctx.fillStyle = 'rgba(18, 14, 16, 0.8)';
  ctx.fillRect(368, 926, 586, 74);
  ctx.fillStyle = 'rgba(24, 18, 18, 0.65)';
  ctx.fillRect(410, 886, 115, 42);
  ctx.fillRect(722, 892, 165, 36);
  // Diagonal cool twilight glass reflection across shopfront
  ctx.fillStyle = 'rgba(116, 158, 194, 0.09)';
  ctx.beginPath();
  ctx.moveTo(410, 764);
  ctx.lineTo(485, 764);
  ctx.lineTo(430, 1000);
  ctx.lineTo(368, 1000);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#121820';
  ctx.lineWidth = 12;
  ctx.strokeRect(368, 764, 586, 236);
  ctx.fillStyle = '#121820';
  ctx.fillRect(560, 764, 10, 236);
  ctx.fillRect(758, 764, 10, 236);
  ctx.fillRect(368, 808, 586, 7);

  ctx.fillStyle = 'rgba(34, 56, 80, 0.18)';
  ctx.fillRect(0, 0, 1024, 1024);

  cachedTownhouseCafeTex = new THREE.CanvasTexture(c);
  cachedTownhouseCafeTex.colorSpace = THREE.SRGBColorSpace;
  cachedTownhouseCafeTex.anisotropy = 8;
  return cachedTownhouseCafeTex;
}

/** Building Style C: Moody weathered twilight indigo-brick avenue apartment block (ZERO pale cream/grey ground-floor voids!) */
function getTownhouseDistantSlateTex(): THREE.CanvasTexture {
  if (cachedTownhouseDistantTex) return cachedTownhouseDistantTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  // Dark weathered rainy twilight brick masonry instead of flat untextured pale-blue gradient!
  ctx.fillStyle = '#1b2430';
  ctx.fillRect(0, 0, 512, 1024);
  const tones = ['#2c3544', '#343c4c', '#262f3e', '#383d4d'];
  for (let row = 0; row < 64; row++) {
    const y = row * 16;
    const off = (row % 2) * 16;
    for (let x = -16; x < 512; x += 32) {
      ctx.fillStyle = tones[(row * 7 + Math.abs(x) * 3) % tones.length];
      ctx.fillRect(x + off + 1, y + 1, 30, 14);
    }
  }

  // Heavy dark cornice + architectural stone stringcourses
  ctx.fillStyle = '#141c28';
  ctx.fillRect(0, 0, 512, 38);
  ctx.fillStyle = '#3d495a';
  ctx.fillRect(0, 38, 512, 12);
  for (let y = 190; y < 740; y += 172) {
    ctx.fillStyle = '#1a2330';
    ctx.fillRect(0, y, 512, 10);
  }

  // 4 stories x 3 recessed townhouse windows with stone lintels & warm moody apartment glows
  const cols = [48, 204, 360];
  const rows = [76, 244, 412, 580];
  for (let ri = 0; ri < rows.length; ri++) {
    for (let ci = 0; ci < cols.length; ci++) {
      const lit = (ri * 3 + ci * 2) % 3 === 0;
      const wx = cols[ci];
      const wy = rows[ri];
      ctx.fillStyle = '#404a58';
      ctx.fillRect(wx - 8, wy - 12, 114, 10);
      ctx.fillRect(wx - 6, wy + 122, 110, 8);
      ctx.fillStyle = '#121a24';
      ctx.fillRect(wx - 3, wy - 3, 104, 126);
      if (lit) {
        const g = ctx.createLinearGradient(wx, wy, wx, wy + 120);
        g.addColorStop(0.0, '#2a2832');
        g.addColorStop(0.45, '#7a5c3c');
        g.addColorStop(1.0, '#c89b5a');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = '#1d2d3f';
      }
      ctx.fillRect(wx, wy, 98, 120);
      ctx.fillStyle = '#121924';
      ctx.fillRect(wx + 46, wy, 6, 120);
      ctx.fillRect(wx, wy + 58, 98, 6);
    }
  }
  // Moody dark-slate ground-floor bistro storefront with deep warm-shadowed leaded bays (ZERO pale beige/cream voids!)
  ctx.fillStyle = '#141c26';
  ctx.fillRect(0, 740, 512, 284);
  for (const sx of [34, 276]) {
    const sg = ctx.createLinearGradient(0, 778, 0, 968);
    sg.addColorStop(0.0, '#161418');
    sg.addColorStop(0.45, '#3b2d1f');
    sg.addColorStop(1.0, '#785832');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 778, 200, 190);
    // Warm pendant glow orb + dark tabletop silhouettes + dark muntin grid
    const orb = ctx.createRadialGradient(sx + 100, 832, 3, sx + 100, 832, 54);
    orb.addColorStop(0, 'rgba(255, 228, 164, 0.85)');
    orb.addColorStop(1, 'rgba(180, 120, 46, 0)');
    ctx.fillStyle = orb;
    ctx.fillRect(sx, 778, 200, 120);
    ctx.fillStyle = 'rgba(14, 16, 22, 0.82)';
    ctx.fillRect(sx, 916, 200, 52);
    ctx.strokeStyle = '#0e141c';
    ctx.lineWidth = 8;
    ctx.strokeRect(sx, 778, 200, 190);
    ctx.fillStyle = '#0e141c';
    ctx.fillRect(sx + 97, 778, 6, 190);
    ctx.fillRect(sx, 822, 200, 6);
  }
  // Subtle rainy twilight mist wash (dark moody slate-blue — never bright cream!)
  ctx.fillStyle = 'rgba(32, 52, 76, 0.28)';
  ctx.fillRect(0, 0, 512, 1024);

  cachedTownhouseDistantTex = new THREE.CanvasTexture(c);
  cachedTownhouseDistantTex.colorSpace = THREE.SRGBColorSpace;
  cachedTownhouseDistantTex.anisotropy = 4;
  return cachedTownhouseDistantTex;
}

/** Rich 1024px Rain-Slicked Asphalt, Wet Granite Sidewalks & Shimmering Golden/Lavender Reflections! */
function getWetStreetTex(): THREE.CanvasTexture {
  if (cachedWetStreetTex) return cachedWetStreetTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  // Base dark rain-soaked asphalt across center roadway (U: x from near bakery curb -> far townhouse sidewalk!)
  const roadG = ctx.createLinearGradient(0, 0, 1024, 0);
  roadG.addColorStop(0.0, '#2a3542'); // Near sidewalk flags
  roadG.addColorStop(0.16, '#394654'); // Near granite curb highlight
  roadG.addColorStop(0.18, '#16202c'); // Gutter shadow
  roadG.addColorStop(0.5, '#1e2c3c'); // Wet reflective asphalt center
  roadG.addColorStop(0.76, '#16212e'); // Far gutter shadow
  roadG.addColorStop(0.78, '#3a4756'); // Far granite curb
  roadG.addColorStop(1.0, '#283340'); // Far café sidewalk
  ctx.fillStyle = roadG;
  ctx.fillRect(0, 0, 1024, 1024);

  // Paving stone joints on near & far sidewalks
  ctx.strokeStyle = 'rgba(14, 19, 28, 0.42)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 1024; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(170, y);
    ctx.moveTo(795, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }
  // Subtle wet cobblestone / rain-rippled asphalt specular noise streaks
  for (let i = 0; i < 420; i++) {
    const rx = 185 + ((i * 73) % 590);
    const ry = (i * 107) % 1024;
    const rw = 22 + (i % 6) * 14;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(130, 168, 200, 0.08)' : 'rgba(16, 22, 32, 0.16)';
    ctx.fillRect(rx, ry, rw, 4 + (i % 3) * 2);
  }
  // Faint double rain-washed street centerline dashes
  ctx.fillStyle = 'rgba(165, 148, 108, 0.16)';
  for (let y = 24; y < 1024; y += 96) {
    ctx.fillRect(472, y, 8, 52);
    ctx.fillRect(488, y, 8, 52);
  }

  // Shimmering wet-pavement puddle reflection streaks of warm amber café windows & golden streetlamp (ZERO stretched horizontal magenta curb stripe!)
  const goldenSpots: [number, number, number, number][] = [
    [680, 220, 240, 110],
    [660, 620, 270, 130],
    [670, 820, 250, 120],
    [515, 495, 200, 96], // Warm streetlamp wet-road shimmer!
  ];
  for (const [gx, gy, rx, ry] of goldenSpots) {
    const gg = ctx.createRadialGradient(gx, gy, 12, gx, gy, rx);
    gg.addColorStop(0.0, 'rgba(255, 212, 124, 0.72)');
    gg.addColorStop(0.45, 'rgba(218, 158, 78, 0.34)');
    gg.addColorStop(1.0, 'rgba(210, 152, 74, 0.0)');
    ctx.fillStyle = gg;
    ctx.fillRect(gx - rx, gy - ry, rx * 2, ry * 2);
  }

  cachedWetStreetTex = new THREE.CanvasTexture(c);
  cachedWetStreetTex.colorSpace = THREE.SRGBColorSpace;
  cachedWetStreetTex.anisotropy = 8;
  return cachedWetStreetTex;
}

/** 1024px Organic Non-Repeating Rainy Storefront Glass (delicate irregular diagonal rain streaks & subtle glass edge condensation — ZERO repeating white dashes on bottom sill!) */
function getRainGlassTex(): THREE.CanvasTexture {
  if (cachedRainGlassTex) return cachedRainGlassTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 1024);

  // Subtle top/bottom misty cool rain condensation vignette
  const bg = ctx.createLinearGradient(0, 0, 0, 1024);
  bg.addColorStop(0.0, 'rgba(98, 146, 188, 0.14)');
  bg.addColorStop(0.16, 'rgba(92, 138, 178, 0.02)');
  bg.addColorStop(0.86, 'rgba(92, 138, 178, 0.02)');
  bg.addColorStop(1.0, 'rgba(104, 152, 194, 0.12)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  // Organic irregular diagonal rain streaks across full window height
  for (let i = 0; i < 240; i++) {
    const x = (i * 173 + (i % 7) * 29) % 1024;
    const y = (i * 211 + (i % 5) * 41) % 920;
    const len = 54 + (i % 6) * 32;
    const alpha = 0.09 + (i % 4) * 0.05;
    ctx.strokeStyle = `rgba(198, 228, 252, ${alpha})`;
    ctx.lineWidth = i % 5 === 0 ? 1.35 : 0.85;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.16, y + len);
    ctx.stroke();
  }
  // Delicate varied beaded condensation droplets scattered organically (kept above y = 890 so ZERO bright dashes line up on bottom sill!)
  for (let i = 0; i < 82; i++) {
    const x = ((i * 197 + (i % 11) * 37) % 996) + 14;
    const y = 36 + ((i * 263 + (i % 7) * 53) % 790);
    const h = 28 + (i % 5) * 20;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(186, 220, 248, 0.0)');
    g.addColorStop(0.75, 'rgba(202, 230, 252, 0.18)');
    g.addColorStop(1, 'rgba(232, 246, 255, 0.44)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1.5, h);
    ctx.fillStyle = 'rgba(226, 244, 255, 0.56)';
    ctx.beginPath();
    ctx.arc(x + 0.7, y + h, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  cachedRainGlassTex = new THREE.CanvasTexture(c);
  cachedRainGlassTex.wrapS = THREE.RepeatWrapping;
  cachedRainGlassTex.wrapT = THREE.RepeatWrapping;
  cachedRainGlassTex.repeat.set(1.35, 1);
  cachedRainGlassTex.colorSpace = THREE.SRGBColorSpace;
  return cachedRainGlassTex;
}

/** 3D Exterior Falling Rain Sheet Texture for atmospheric depth outside the bakery windows! */
function getExteriorRainCurtainTex(): THREE.CanvasTexture {
  if (cachedExteriorRainTex) return cachedExteriorRainTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  for (let i = 0; i < 210; i++) {
    const x = (i * 67) % 512;
    const y = (i * 113) % 512;
    const len = 42 + (i % 5) * 20;
    const alpha = 0.14 + (i % 4) * 0.06;
    ctx.strokeStyle = `rgba(196, 224, 248, ${alpha})`;
    ctx.lineWidth = i % 3 === 0 ? 1.4 : 0.85;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.18, y + len);
    ctx.stroke();
  }
  cachedExteriorRainTex = new THREE.CanvasTexture(c);
  cachedExteriorRainTex.wrapS = THREE.RepeatWrapping;
  cachedExteriorRainTex.wrapT = THREE.RepeatWrapping;
  cachedExteriorRainTex.repeat.set(6, 2);
  cachedExteriorRainTex.colorSpace = THREE.SRGBColorSpace;
  return cachedExteriorRainTex;
}

export interface Interactable {
  id: string;
  label: string;
  position: THREE.Vector3;
  radius: number;
  active: boolean;
  mesh?: THREE.Object3D;
  onInteract: () => void;
}

export type BakeryTimeOfDay = 'morning' | 'daytime' | 'night';

export interface BakeryStageCallbacks {
  onSubtitle: (speaker: string, text: string, duration?: number) => void;
  onObjective: (title: string, waypoint?: THREE.Vector3, waypointLabel?: string) => void;
  onToast: (msg: string) => void;
  onUnlockTool: (tool: 'frosting' | 'torch') => void;
  onZoneChange?: (zoneTitle: string) => void;
  onComicPopup?: (text: string, worldPos: THREE.Vector3, color: string) => void;
  onDevPickupWeapon?: (tool: WeaponId) => void;
  onDevUnlockAll?: () => void;
  onDevEquipBareHands?: () => void;
  onBakingSuccess: () => void;
  onAbductionStart: () => void;
  onAbductionComplete: () => void;
}

/**
 * ACT 1: YUM YUM'S BAKERY — TWO-ZONE KITCHEN & FRONT STOREFRONT 3-PART PROLOGUE!
 * Part 1 (6:00 AM Morning Prep): Bake Galaxy Cookies, frost Velvet Star Cake, torch Crème Brûlée.
 * Part 2 (12:30 PM Daytime Rush): Open doors, take orders & serve 3 animated neighborhood customers behind the front counter.
 * Part 3 (9:45 PM Rainy Night Cleanup): Flip sign to CLOSED, wipe café tables, clean kitchen -> Alien UFO Invasion & Abduction!
 */
export class BakeryPrologue {
  public group = new THREE.Group();
  public interactables: Interactable[] = [];
  public bubbles: WorldBubbleAnchor[] = [];
  public timeOfDay: BakeryTimeOfDay = 'morning';
  public stage:
    | 'cookies_mix'
    | 'cookies_oven'
    | 'cake_frost'
    | 'brulee_torch'
    | 'open_shop'
    | 'serve_customers'
    | 'cleanup_lock'
    | 'cleanup_tables'
    | 'cleanup_kitchen'
    | 'abduction'
    | 'done'
    | 'dev_range' = 'cookies_mix';

  public cakeMesh!: THREE.Group;
  public cakeDollops = 0;
  public bruleeMeshes: THREE.Mesh[] = [];
  public bruleeTorched = [false, false, false];
  public devTargetMeshes: THREE.Mesh[] = [];
  private devTargetRigs: { group: THREE.Group; hitWobble: number; pos: THREE.Vector3 }[] = [];
  private devPedestalSpinners: { obj: THREE.Object3D; baseY: number; phase: number }[] = [];

  private ovenLight!: THREE.PointLight;
  private warmLights: THREE.PointLight[] = [];
  private lights: THREE.Light[] = [];
  private bakeryMirror: Reflector | null = null;
  private tractorBeams: THREE.Mesh[] = [];
  private floatingProps: THREE.Object3D[] = [];
  private alienSilhouettes: THREE.Group[] = [];
  private saucerGroup!: THREE.Group;
  private cookieTrayOnCounter!: THREE.Group;
  private cookieTrayInOven!: THREE.Group;
  private animatedShaderMats: THREE.ShaderMaterial[] = [];

  // Dynamic 3-Phase Day/Night Environment Refs
  private skyMats: THREE.MeshBasicMaterial[] = [];
  private exteriorTintMats: THREE.MeshBasicMaterial[] = [];
  private dayNightMatSwaps: { mat: THREE.MeshBasicMaterial; dayTex: THREE.CanvasTexture; nightTex: THREE.CanvasTexture }[] = [];
  private daySunbeamMeshes: THREE.Object3D[] = [];
  private pendantHalos: THREE.Sprite[] = [];
  private mirrorHiddenObjs: THREE.Object3D[] = [];
  private mirrorTintMat: THREE.MeshStandardMaterial | null = null;
  private windowGlassMat: THREE.MeshBasicMaterial | null = null;
  private extRainMeshes: THREE.Mesh[] = [];
  private streetSaucerRef: THREE.Group | null = null;
  private ufoPuddleRef: THREE.Mesh | null = null;
  private streetLampGlowObjs: THREE.Object3D[] = [];
  private hemiLightRef: THREE.HemisphereLight | null = null;
  private sunLightRef: THREE.DirectionalLight | null = null;
  private twilightDirRef: THREE.DirectionalLight | null = null;
  private twilightFillRef: THREE.PointLight | null = null;
  private saucerRimFillRef: THREE.PointLight | null = null;
  private ufoRevealProgress = 0;
  private ufoShouldShow = false;
  private shopIsOpen = false;
  private bellBounce = 0;

  // Front Café & Animated Customers (Part 2)
  private frontCafeRig: FrontCafeRig | null = null;
  private customers: CustomerRig[] = [];
  private activeCustomerIdx = 0;
  private customerOrderStep: 'take' | 'pack' | 'serve' = 'take';
  private totalTipsEarned = 0;

  // Articulated Hero Props
  private standMixerProp: ReturnType<typeof createStandMixer> | null = null;
  private brickOvenProp: ReturnType<typeof createBrickHearthOven> | null = null;
  private recipePedestalProp: ReturnType<typeof createRecipePedestal> | null = null;
  private ovenDoorTargetAngle = 2.48;

  // Third-Person Human Chef Avatar (shadows + mirror reflection)
  private chefAvatar: ReturnType<typeof ModelFactory.createChefBodyModel> | null = null;
  private prevPlayerPos = new THREE.Vector3();
  private hasPrevPlayerPos = false;
  private chefStridePhase = 0;

  private abductionTimer = 0;
  private abductionTriggered = false;
  private animTime = 0;
  private sharedDollopGeo: THREE.ConeGeometry | null = null;
  private sharedDollopMats: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] | null = null;

  private callbacks: BakeryStageCallbacks;

  constructor(callbacks: BakeryStageCallbacks) {
    this.callbacks = callbacks;
  }

  public dispose(): void {
    if (this.bakeryMirror) {
      this.bakeryMirror.dispose();
      this.bakeryMirror = null;
    }

    for (const l of this.lights) {
      const dir = l as THREE.DirectionalLight;
      if (dir.shadow?.map) {
        dir.shadow.map.dispose();
        dir.shadow.map = null;
      }
      l.dispose();
    }
    this.lights = [];

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.sharedCached && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && !m.userData?.sharedCached && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });

    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
    this.group.clear();

    this.interactables = [];
    this.bubbles = [];
    this.warmLights = [];
    this.tractorBeams = [];
    this.floatingProps = [];
    this.alienSilhouettes = [];
    this.bruleeMeshes = [];
    this.devTargetMeshes = [];
    this.devTargetRigs = [];
    this.devPedestalSpinners = [];
    this.animatedShaderMats = [];
    this.skyMats = [];
    this.exteriorTintMats = [];
    this.dayNightMatSwaps = [];
    this.daySunbeamMeshes = [];
    this.pendantHalos = [];
    this.mirrorHiddenObjs = [];
    this.mirrorTintMat = null;
    this.extRainMeshes = [];
    this.streetLampGlowObjs = [];
    this.customers = [];
    this.frontCafeRig = null;
    this.windowGlassMat = null;
    this.streetSaucerRef = null;
    this.ufoPuddleRef = null;
    this.hemiLightRef = null;
    this.sunLightRef = null;
    this.twilightDirRef = null;
    this.twilightFillRef = null;
    this.saucerRimFillRef = null;
    this.standMixerProp = null;
    this.brickOvenProp = null;
    this.recipePedestalProp = null;
    this.chefAvatar = null;
    this.hasPrevPlayerPos = false;
  }

  public build(scene: THREE.Scene, physics: PhysicsWorld, devRange = false, initialPhase?: BakeryTimeOfDay): void {
    this.dispose();

    this.bruleeTorched = [false, false, false];
    this.cakeDollops = 0;
    this.stage = devRange ? 'dev_range' : 'cookies_mix';
    this.abductionTimer = 0;
    this.abductionTriggered = devRange;
    this.ovenDoorTargetAngle = 2.48;
    this.animTime = 0;
    this.chefStridePhase = 0;
    this.activeCustomerIdx = 0;
    this.customerOrderStep = 'take';
    this.totalTipsEarned = 0;
    this.shopIsOpen = false;
    this.bellBounce = 0;
    this.timeOfDay = initialPhase ?? (devRange ? 'night' : 'morning');
    this.ufoShouldShow = this.timeOfDay === 'night' && !devRange;
    this.ufoRevealProgress = this.ufoShouldShow ? 1 : 0;

    const addBox = (
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      mat: THREE.Material,
      solid = true,
      outline = false
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      if (outline) addInkOutline(m, 1.025);
      this.group.add(m);
      if (solid) physics.addStaticBox(x, y, z, sx, sy, sz);
      return m;
    };

    // Two-Zone Room Shell (13.2m wide x 20.6m deep x 4.6m tall): Back Artisan Kitchen (z ∈ [-7, 4.4]) + Front Storefront Café (z ∈ [4.4, 13.6])!
    const tilePbr = ProceduralPBR.bakeryTile(11, 15);
    // Solid physics floor collider covering both Kitchen & Front Storefront Café
    physics.addStaticBox(0, -0.25, 3.3, 16, 0.5, 22);

    const wallPbr = ProceduralPBR.bakeryWallpaper(5, 2);
    const wallMat = createStylizedMaterial({
      map: wallPbr.map,
      normalMap: wallPbr.normalMap,
      normalScale: 0.75,
      roughnessMap: wallPbr.roughnessMap,
      rimColor: 0xffb36b,
      rimStrength: 0.12,
    });
    const brickPbr = ProceduralPBR.brickWall(4, 2);
    // Slightly deeper smoked-brick room shell tint so the warmer golden-terracotta brick hearth oven separates boldly in depth!
    const brickMat = createStylizedMaterial({
      color: 0xb6a094,
      map: brickPbr.map,
      normalMap: brickPbr.normalMap,
      normalScale: 1.65,
      roughnessMap: brickPbr.roughnessMap,
      rimColor: 0xff8c42,
      rimStrength: 0.18,
    });
    const ceilingPbr = ProceduralPBR.bakeryCeiling(3, 3);
    const ceilingMat = createStylizedMaterial({
      map: ceilingPbr.map,
      normalMap: ceilingPbr.normalMap,
      normalScale: 0.7,
      roughnessMap: ceilingPbr.roughnessMap,
      rimColor: 0xc29e74,
      rimStrength: 0.06,
    });
    const ceilingBeamMat = createStylizedMaterial({
      color: 0x261812,
      roughness: 0.94,
      metalness: 0.0,
      rimStrength: 0.0,
    });

    // Helper: Uniform World-Space Brick Box so EVERY wall pier, lintel & knee wall matches the exact masonry course scale!
    const addBrickBox = (x: number, y: number, z: number, w: number, h: number, d: number, solid = true) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const uv = geo.attributes.uv;
      const norm = geo.attributes.normal;
      // Reference wall scale: 15m wide -> 4 repeats, 4.6m tall -> 2 repeats (uScale = 1/15, vScale = 1/4.6 because brickMat already repeats 4x2!)
      for (let i = 0; i < uv.count; i++) {
        const nx = Math.abs(norm.getX(i));
        const ny = Math.abs(norm.getY(i));
        const faceW = nx > 0.5 ? d : w;
        const faceH = ny > 0.5 ? d : h;
        uv.setXY(i, uv.getX(i) * (faceW / 15.0), uv.getY(i) * (faceH / 4.6));
      }
      const m = new THREE.Mesh(geo, brickMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.group.add(m);
      if (solid) physics.addStaticBox(x, y, z, w, h, d);
      return m;
    };

    // Back brick wall (z = -7) WITH TRUE OPEN STOREFRONT ENTRY DOORWAY CUTOUT at x ∈ [3.15, 5.95], y ∈ [0, 3.62]
    // (Single continuous solid physics collider keeps player collision 100% sealed!)
    addBrickBox(-2.175, 2.3, -7, 10.65, 4.6, 0.5, false);
    addBrickBox(6.725, 2.3, -7, 1.55, 4.6, 0.5, false);
    addBrickBox(4.55, 4.11, -7, 2.8, 0.98, 0.5, false);
    physics.addStaticBox(0, 2.3, -7, 15, 4.6, 0.5);

    // Left brick wall extended cleanly through BOTH Kitchen & Front Storefront (z ∈ [-7.0, +13.6])
    addBrickBox(-6.8, 2.3, 3.3, 0.5, 4.6, 20.6, true);
    addBox(-6.52, 0.56, 3.3, 0.08, 1.12, 20.4, wallMat, false);

    // RIGHT WALL (x = +6.4): Extended 6-Bay Panoramic Storefront Windows spanning Kitchen & Front Dining Café (z ∈ [-7.0, +13.6])!
    addBrickBox(6.4, 0.37, 3.3, 0.5, 0.74, 20.6, true);
    addBrickBox(6.4, 4.32, 3.3, 0.5, 0.56, 20.6, true);
    addBrickBox(6.4, 2.42, -6.65, 0.5, 3.36, 0.7, true);
    addBrickBox(6.4, 2.42, 13.25, 0.5, 3.36, 0.7, true);
    const mullionMat = createStylizedMaterial({ color: 0x161a20, roughness: 0.64, metalness: 0.34, rimColor: 0x6296be, rimStrength: 0.12 });
    for (const mz of [-6.28, -2.95, 0.45, 3.85, 7.25, 10.65, 12.92]) {
      addBox(6.32, 2.41, mz, 0.24, 3.38, 0.16, mullionMat, false);
    }
    addBox(6.32, 0.78, 3.32, 0.26, 0.14, 19.35, mullionMat, false);
    addBox(6.32, 4.04, 3.32, 0.26, 0.14, 19.35, mullionMat, false);

    // GRAND FRONT STREET ENTRANCE WALL (z = +13.4): Panoramic Picture Windows + Double Walnut/Glass Customer Entry Doors (x ∈ [0.25, 3.35])!
    addBrickBox(-6.55, 2.3, 13.4, 0.7, 4.6, 0.5, false);
    addBrickBox(6.15, 2.3, 13.4, 0.7, 4.6, 0.5, false);
    addBrickBox(-3.0, 0.37, 13.4, 6.5, 0.74, 0.5, false); // Left picture window knee wall
    addBrickBox(4.75, 0.37, 13.4, 2.9, 0.74, 0.5, false); // Right picture window knee wall
    addBrickBox(-0.2, 4.32, 13.4, 13.4, 0.56, 0.5, false); // Upper brick lintel
    physics.addStaticBox(0, 2.3, 13.5, 15, 4.6, 0.4);
    for (const fx of [-6.2, -3.0, 0.25, 3.35, 5.95]) {
      addBox(fx, 2.41, 13.32, 0.18, 3.38, 0.24, mullionMat, false);
    }
    addBox(-3.0, 0.78, 13.32, 6.5, 0.14, 0.26, mullionMat, false);
    addBox(4.65, 0.78, 13.32, 2.7, 0.14, 0.26, mullionMat, false);
    addBox(-0.15, 4.04, 13.32, 12.4, 0.14, 0.26, mullionMat, false);

    // ZONE DIVIDER ARCHWAY (z = +4.4): Brick Archway Pier & Overhead Timber Lintel cleanly separating Back Kitchen from Front Storefront Café!
    addBrickBox(0.26, 2.3, 4.4, 0.42, 4.6, 0.54, true);
    addBox(-0.22, 4.08, 4.4, 12.75, 0.36, 0.34, ceilingBeamMat, false);

    const rainGlassTex = getRainGlassTex();
    // Dynamic Window Glass (crystal clear in Morning/Daytime -> rain-beaded at Stormy Night!)
    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xd8ecff,
      map: rainGlassTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.windowGlassMat = glassMat;
    const rightWindowGlass = new THREE.Mesh(new THREE.PlaneGeometry(19.2, 3.26), glassMat);
    rightWindowGlass.rotation.y = -Math.PI / 2;
    rightWindowGlass.position.set(6.36, 2.41, 3.32);
    rightWindowGlass.renderOrder = 14;
    rightWindowGlass.userData.skipNormalOutline = true;
    const frontWindowGlass = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 3.26), glassMat);
    frontWindowGlass.position.set(-0.1, 2.41, 13.36);
    frontWindowGlass.renderOrder = 14;
    frontWindowGlass.userData.skipNormalOutline = true;
    this.group.add(rightWindowGlass, frontWindowGlass);
    physics.addStaticBox(6.4, 2.41, 3.32, 0.2, 3.26, 19.4);

    // Cozy Enclosed Dark-Stained Loft Timber Ceiling + Watertight Perimeter Cornice Beams (ZERO exterior sky leak along ceiling-wall corners!)
    addBox(0, 4.6, 3.3, 17.2, 0.44, 22.4, ceilingMat, true);
    for (const bz of [-4.6, -2.0, 0.8, 7.6, 10.8]) {
      addBox(-0.22, 4.34, bz, 13.4, 0.22, 0.24, ceilingBeamMat, false);
    }
    // Perimeter dark-walnut ceiling soffit crown beams sealing ALL 4 ceiling-wall edges 100% light-tight!
    addBox(6.18, 4.34, 3.3, 0.44, 0.34, 21.4, ceilingBeamMat, false);
    addBox(-6.54, 4.34, 3.3, 0.44, 0.34, 21.4, ceilingBeamMat, false);
    addBox(-0.18, 4.34, 13.18, 13.4, 0.34, 0.44, ceilingBeamMat, false);
    addBox(-0.18, 4.34, -6.78, 13.4, 0.34, 0.44, ceilingBeamMat, false);

    // Warm Wooden Prep Counters & Hand-Inked Raised-Panel Walnut Cabinetry (matte butcher-block roughness kills plastic glare!)
    const woodPbr = ProceduralPBR.woodCounter(3, 1);
    const woodMat = createStylizedMaterial({
      map: woodPbr.map,
      normalMap: woodPbr.normalMap,
      normalScale: 1.05,
      roughnessMap: woodPbr.roughnessMap,
      roughness: 0.86,
      metalness: 0.02,
      rimColor: 0xffcf77,
      rimStrength: 0.14,
    });
    const cabPbr = ProceduralPBR.walnutCabinet(3, 1);
    const baseCabinetMat = createStylizedMaterial({
      map: cabPbr.map,
      normalMap: cabPbr.normalMap,
      normalScale: 1.15,
      roughnessMap: cabPbr.roughnessMap,
      rimColor: 0xffc072,
      rimStrength: 0.15,
    });
    const cabinetTrimMat = createStylizedMaterial({
      color: 0xd8b494,
      map: cabPbr.map,
      normalMap: cabPbr.normalMap,
      normalScale: 1.15,
      roughnessMap: cabPbr.roughnessMap,
      rimColor: 0xffb35c,
      rimStrength: 0.14,
    });
    const darkWalnutMat = createStylizedMaterial({
      color: 0xb68a6a,
      map: getWalnutWoodTex(),
      roughness: 0.56,
      metalness: 0.04,
      rimColor: 0xffa852,
      rimStrength: 0.14,
    });
    const brassMat = createStylizedMaterial({
      color: 0xf4dc9c,
      map: getWeatheredBrassTex(),
      metalness: 0.84,
      envMapIntensity: 1.18,
      rimColor: 0xffe4a8,
      rimStrength: 0.28,
    });
    const brushedSteelTex = getBrushedSteelTex();
    const steelMat = createStylizedMaterial({
      color: 0xdce4ec,
      map: brushedSteelTex,
      roughness: 0.22,
      metalness: 0.86,
      rimColor: 0xf4f9ff,
      rimStrength: 0.28,
    });
    steelMat.envMapIntensity = 1.35;

    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTex(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const rectAOMat = new THREE.MeshBasicMaterial({
      map: getRectAOShadowTex(),
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    const addContactShadow = (x: number, y: number, z: number, sx: number, sz: number, opacity = 1.0) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        opacity < 0.99 ? contactShadowMat.clone() : contactShadowMat
      );
      if (opacity < 0.99) (m.material as THREE.MeshBasicMaterial).opacity = opacity;
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.userData.skipNormalOutline = true;
      this.group.add(m);
    };
    const addRectAOShadow = (x: number, y: number, z: number, sx: number, sz: number, opacity = 0.94) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        opacity < 0.93 ? rectAOMat.clone() : rectAOMat
      );
      if (opacity < 0.93) (m.material as THREE.MeshBasicMaterial).opacity = opacity;
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.userData.skipNormalOutline = true;
      this.group.add(m);
    };

    // Center Butcher-Block Prep Island with Flush Grounded Dark-Walnut Baseboard Plinth (solidly meeting y=0 at ALL 4 corners!), Paneled Walnut Drawers & Bold Floor AO!
    const toeKickMat = createStylizedMaterial({ color: 0x221209, roughness: 0.86, rimColor: 0x52301a, rimStrength: 0.05 });
    addBox(0, 0.055, -0.5, 5.24, 0.11, 1.7, toeKickMat, false);
    addBox(0, 0.535, -0.5, 5.2, 0.85, 1.66, baseCabinetMat, false);
    physics.addStaticBox(0, 0.48, -0.5, 5.2, 0.96, 1.66);
    addBox(0, 1.0, -0.5, 5.5, 0.12, 1.84, woodMat, true, false);
    // Bold rounded-rectangle Gaussian AO floor contact shadow hugging all 4 corners & edges onto the glossy checkerboard tile!
    addRectAOShadow(0, 0.015, -0.5, 6.28, 2.7, 0.96);
    // Deep crisp overhang shadow band directly beneath butcher-block countertop lip!
    for (const faceZ of [0.34, -1.34]) {
      const lipShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x120905, transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide })
      );
      lipShadow.position.set(0, 0.88, faceZ + (faceZ > 0 ? 0.018 : -0.018));
      lipShadow.userData.skipNormalOutline = true;
      this.group.add(lipShadow);

      for (const dx of [-1.88, -0.62, 0.62, 1.88]) {
        // Recessed cabinet door panel + upper drawer + curved antique cast-iron cup pull!
        addBox(dx, 0.36, faceZ, 1.08, 0.56, 0.04, cabinetTrimMat, false);
        addBox(dx, 0.78, faceZ, 1.08, 0.18, 0.04, cabinetTrimMat, false);
        const pull = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 7, 14, Math.PI), mullionMat);
        pull.rotation.z = Math.PI;
        pull.position.set(dx, 0.78, faceZ + (faceZ > 0 ? 0.032 : -0.032));
        this.group.add(pull);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), mullionMat);
        knob.position.set(dx + 0.42, 0.48, faceZ + (faceZ > 0 ? 0.04 : -0.04));
        this.group.add(knob);
      }
    }

    // REAL OPEN Back-Right Glass Storefront Entry Door + Sidelight + Transom Panes looking straight onto the rainy twilight street!
    const backDoorGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 3.54), glassMat);
    backDoorGlass.position.set(4.55, 1.84, -6.96);
    backDoorGlass.renderOrder = 14;
    backDoorGlass.userData.skipNormalOutline = true;
    this.group.add(backDoorGlass);
    // Deep recessed dark-walnut jambs, door stiles, transom rail & solid raised lower kick-panel
    for (const dx of [3.2, 4.18, 5.9]) {
      addBox(dx, 1.82, -6.92, 0.15, 3.64, 0.34, darkWalnutMat, false);
    }
    addBox(4.55, 3.58, -6.92, 2.84, 0.16, 0.36, darkWalnutMat, false); // Top head jamb
    addBox(4.55, 2.66, -6.92, 2.74, 0.12, 0.26, darkWalnutMat, false); // Transom divider
    addBox(3.69, 1.48, -6.92, 0.94, 0.08, 0.18, darkWalnutMat, false); // Sidelight mid muntin
    addBox(3.69, 0.44, -6.92, 0.94, 0.88, 0.22, baseCabinetMat, false); // Sidelight lower wainscot panel
    addBox(5.04, 0.48, -6.92, 1.62, 0.96, 0.22, baseCabinetMat, false); // Solid wood door lower kickboard
    addBox(5.04, 0.04, -6.88, 1.7, 0.06, 0.36, brassMat, false); // Brushed-brass floor threshold plate
    // Vertical antique-brass storefront push/pull door handle + brass door-closer bar
    addBox(4.36, 1.24, -6.76, 0.036, 0.34, 0.036, brassMat, false);
    addBox(4.36, 1.38, -6.82, 0.036, 0.036, 0.12, brassMat, false);
    addBox(4.36, 1.1, -6.82, 0.036, 0.036, 0.12, brassMat, false);
    // Small framed bakery vintage permit sign on brick pier between back door & right window (matches concept art cleanly!)
    addBox(6.02, 2.04, -6.72, 0.28, 0.36, 0.03, darkWalnutMat, false);
    addBox(6.02, 2.04, -6.7, 0.22, 0.3, 0.018, createStylizedMaterial({ color: 0xe6d4a8, roughness: 0.72 }), false);
    addBox(6.02, 2.1, -6.688, 0.14, 0.025, 0.01, darkWalnutMat, false);
    addBox(6.02, 2.02, -6.688, 0.16, 0.018, 0.01, darkWalnutMat, false);

    // Island Ceramic Utensil Crock with Sculpted Wooden Spoons & Spatula + Detailed Brushed-Stainless Commercial Chef's Gas Range!
    const crock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.095, 0.24, 14),
      createStylizedMaterial({ color: 0xe6dfd2, roughness: 0.34 })
    );
    crock.position.set(-0.62, 1.18, -1.05);
    this.group.add(crock);
    const utensilWoodMat = createStylizedMaterial({ color: 0xb98249, roughness: 0.56, rimColor: 0xffd59c, rimStrength: 0.14 });
    for (const [sx, sz, rz, kind] of [
      [-0.036, 0.01, 0.22, 'spoon'],
      [0.032, -0.012, -0.18, 'spatula'],
      [0.0, 0.022, 0.05, 'spoon'],
    ] as const) {
      const utGrp = new THREE.Group();
      utGrp.position.set(-0.62 + sx, 1.24, -1.05 + sz);
      utGrp.rotation.z = rz;
      const spHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.32, 8), utensilWoodMat);
      spHandle.position.y = 0.12;
      utGrp.add(spHandle);
      if (kind === 'spoon') {
        const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), utensilWoodMat);
        bowl.scale.set(0.82, 1.38, 0.34);
        bowl.position.y = 0.295;
        utGrp.add(bowl);
      } else {
        const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.115, 0.014), utensilWoodMat);
        paddle.position.y = 0.3;
        utGrp.add(paddle);
      }
      this.group.add(utGrp);
    }
    // Left-Wall Commercial Brushed-Stainless Double-Oven Chef's Range (satin matte-brushed backsplash eliminating overhead hotspot + riveted seams + side louver vents!)
    const darkOvenGlass = createStylizedMaterial({ color: 0x11151d, roughness: 0.08, metalness: 0.8, rimColor: 0x86a8cc, rimStrength: 0.28 });
    const redDialMat = createStylizedMaterial({ color: 0x9b2428, roughness: 0.28, metalness: 0.35, rimColor: 0xffb8b0, rimStrength: 0.22 });
    const rangeBacksplashMat = createStylizedMaterial({
      color: 0xbcc6d0,
      map: brushedSteelTex,
      roughness: 0.42,
      metalness: 0.68,
      rimColor: 0xe6f0fa,
      rimStrength: 0.18,
    });
    rangeBacksplashMat.envMapIntensity = 0.85;
    const rangeKick = addBox(-5.85, 0.06, -1.7, 1.32, 0.12, 2.42, mullionMat, false);
    rangeKick.userData.skipNormalOutline = true;
    addBox(-5.85, 0.56, -1.7, 1.4, 0.88, 2.5, steelMat, true);
    // Exposed +Z side-panel beveled trim frame & stamped industrial cooling louver vents!
    addBox(-5.85, 0.56, -0.445, 1.24, 0.72, 0.02, rangeBacksplashMat, false);
    for (let lv = 0; lv < 4; lv++) {
      addBox(-5.85, 0.34 + lv * 0.11, -0.432, 0.78, 0.022, 0.016, mullionMat, false);
    }
    addBox(-5.11, 0.91, -1.7, 0.1, 0.18, 2.48, steelMat, false);
    addBox(-6.48, 1.36, -1.7, 0.09, 0.72, 2.5, rangeBacksplashMat, false);
    for (const sz of [-2.45, -1.7, -0.95]) {
      addBox(-6.43, 1.36, sz, 0.016, 0.7, 0.018, mullionMat, false);
    }
    addBox(-6.34, 1.7, -1.7, 0.32, 0.045, 2.48, rangeBacksplashMat, false);
    addBox(-6.19, 1.74, -1.7, 0.025, 0.055, 2.46, rangeBacksplashMat, false);
    for (const [oz, oc, oh] of [[-2.35, 0x3b5834, 0.22], [-2.12, 0xc9963a, 0.14], [-1.1, 0x7c4828, 0.18], [-0.9, 0xe8dfd0, 0.13]] as const) {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, oh, 10), createStylizedMaterial({ color: oc, roughness: 0.26, metalness: 0.22 }));
      bottle.position.set(-6.32, 1.725 + oh * 0.5, oz);
      this.group.add(bottle);
    }
    for (const dz of [-2.28, -1.12]) {
      addBox(-5.13, 0.46, dz, 0.06, 0.62, 1.04, steelMat, false);
      addBox(-5.095, 0.46, dz, 0.03, 0.52, 0.92, mullionMat, false);
      addBox(-5.075, 0.46, dz, 0.02, 0.32, 0.72, darkOvenGlass, false);
      addBox(-5.062, 0.42, dz, 0.01, 0.014, 0.64, steelMat, false);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.84, 10), steelMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(-5.02, 0.71, dz);
      this.group.add(bar);
      for (const bz of [-0.36, 0.36]) {
        addBox(-5.07, 0.71, dz + bz, 0.09, 0.036, 0.036, mullionMat, false);
      }
    }
    for (let k = 0; k < 6; k++) {
      const kz = -2.65 + k * 0.38;
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.02, 12), steelMat);
      bezel.rotation.z = Math.PI / 2;
      bezel.position.set(-5.055, 0.91, kz);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.048, 12), redDialMat);
      knob.rotation.z = Math.PI / 2;
      knob.position.set(-5.035, 0.91, kz);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.056, 10), steelMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(-5.03, 0.91, kz);
      this.group.add(bezel, knob, cap);
    }
    addBox(-5.85, 1.005, -1.7, 1.18, 0.025, 2.34, mullionMat, false);
    for (const gz of [-2.42, -1.7, -0.98]) {
      for (const gx of [-6.12, -5.56]) {
        addBox(gx, 1.032, gz, 0.44, 0.024, 0.032, mullionMat, false);
        addBox(gx, 1.032, gz, 0.032, 0.024, 0.52, mullionMat, false);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.016, 6, 16), mullionMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(gx, 1.04, gz);
        const burnerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.026, 12), brassMat);
        burnerCap.position.set(gx, 1.038, gz);
        this.group.add(ring, burnerCap);
      }
    }

    // Varied Eclectic Bakery Pantry Props (plates, mason jars, ceramic crocks, copper mini-pots, amber vanilla bottles — ZERO cloned beige cans!)
    const ceramicPlateMat = createStylizedMaterial({ color: 0xebe4d6, roughness: 0.28, rimColor: 0xfff6e6, rimStrength: 0.14 });
    const glazedCrockMat = createStylizedMaterial({ color: 0x3b5868, roughness: 0.22, rimColor: 0xb8d4e6, rimStrength: 0.22 });
    const amberGlassMat = createStylizedMaterial({ color: 0x6b3a1c, roughness: 0.14, metalness: 0.12, rimColor: 0xffcf88, rimStrength: 0.28 });
    const copperPotMat = createStylizedMaterial({ color: 0xc26c3a, roughness: 0.26, metalness: 0.82, rimColor: 0xffd8aa, rimStrength: 0.26 });

    for (const [si, sy] of [[0, 2.15], [1, 2.86]] as const) {
      addBox(-6.28, sy, -3.45, 0.48, 0.07, 3.7, woodMat, false);
      for (const bz of [-4.8, -3.45, -2.1]) {
        addBox(-6.34, sy - 0.14, bz, 0.32, 0.22, 0.04, mullionMat, false);
      }
      for (let p = 0; p < (si === 0 ? 5 : 4); p++) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.024, 14), ceramicPlateMat);
        plate.position.set(-6.22, sy + 0.048 + p * 0.028, si === 0 ? -2.18 : -4.65);
        this.group.add(plate);
      }
      const bigCrock = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.24, 14), glazedCrockMat);
      bigCrock.position.set(-6.22, sy + 0.155, si === 0 ? -4.75 : -2.25);
      const miniCop = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.105, 0.13, 14), copperPotMat);
      miniCop.position.set(-6.22, sy + 0.1, si === 0 ? -3.95 : -3.25);
      const copHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 6), brassMat);
      copHandle.rotation.z = Math.PI / 2;
      copHandle.position.set(0.14, 0.02, 0.05);
      miniCop.add(copHandle);
      const jar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.088, 0.22, 12), ceramicPlateMat);
      jar1.position.set(-6.22, sy + 0.145, si === 0 ? -3.25 : -3.95);
      const jarLid1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.032, 12), brassMat);
      jarLid1.position.y = 0.12;
      jar1.add(jarLid1);
      const bot1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.26, 10), amberGlassMat);
      bot1.position.set(-6.22, sy + 0.165, si === 0 ? -2.78 : -2.75);
      const bot2 = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.21, 10), amberGlassMat);
      bot2.position.set(-6.24, sy + 0.14, si === 0 ? -2.6 : -2.58);
      this.group.add(bigCrock, miniCop, jar1, bot1, bot2);
    }

    // Island Tabletop Bakery Props (Visible Powdery-White Baker's Flour Clouds + High-Contrast Brushed Stainless Bowls + Creamy Swirled Batter + Natural Balloon Whisks in Large Bowls Only!)
    const flourPatchMat = new THREE.MeshBasicMaterial({
      color: 0xfffcf4,
      map: getFlourDustTex(),
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    for (const [fx, fz, fr, rot] of [
      [-1.74, -0.58, 0.86, 0.35],
      [-1.22, -0.18, 0.78, 1.65],
      [-2.14, -0.82, 0.68, 2.4],
      [-0.68, -0.44, 0.62, 0.9],
      [-1.55, 0.12, 0.58, 2.1],
    ]) {
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(fr * 2, fr * 1.75), flourPatchMat);
      fp.rotation.x = -Math.PI / 2;
      fp.rotation.z = rot;
      fp.position.set(fx, 1.066, fz);
      fp.userData.skipNormalOutline = true;
      this.group.add(fp);
    }
    addBox(-2.22, 1.075, -0.96, 0.52, 0.03, 0.36, woodMat, false);
    for (const [bx, bz] of [[-2.34, -0.92], [-2.18, -0.98], [-2.06, -0.91]]) {
      const bisc = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 7), createStylizedMaterial({ color: 0xebd6ad, roughness: 0.84, rimColor: 0xfff5de, rimStrength: 0.14 }));
      bisc.scale.set(1.12, 0.44, 0.95);
      bisc.position.set(bx, 1.105, bz);
      this.group.add(bisc);
    }
    const bowlPts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.11, 0),
      new THREE.Vector2(0.17, 0.05),
      new THREE.Vector2(0.22, 0.14),
      new THREE.Vector2(0.245, 0.21),
      new THREE.Vector2(0.26, 0.225),
      new THREE.Vector2(0.235, 0.225),
      new THREE.Vector2(0.21, 0.14),
      new THREE.Vector2(0.15, 0.05),
      new THREE.Vector2(0.001, 0.02),
    ];
    const paintedBowlTex = getPaintedSteelBowlTex();
    const bowlChromeMat = createStylizedMaterial({
      color: 0xffffff,
      map: paintedBowlTex,
      emissive: 0xd8e0e8,
      emissiveIntensity: 0.24,
      roughness: 0.12,
      metalness: 0.92,
      rimColor: 0xffffff,
      rimStrength: 0.44,
    });
    bowlChromeMat.emissiveMap = paintedBowlTex;
    bowlChromeMat.envMapIntensity = 1.75;
    const whiskWireMat = createStylizedMaterial({
      color: 0xe6edf4,
      metalness: 0.88,
      roughness: 0.14,
      emissive: 0x424a54,
      emissiveIntensity: 0.25,
      rimColor: 0xffffff,
      rimStrength: 0.3,
    });
    const batterSwirlMat = createStylizedMaterial({
      color: 0xffffff,
      map: getBatterSwirlTex(),
      roughness: 0.32,
      rimColor: 0xfff8de,
      rimStrength: 0.16,
    });

    const bowlGeo = new THREE.LatheGeometry(bowlPts, 28);
    // Concept-exact whisk placement: ONLY the two large bowls hold angled balloon whisks resting on their rims (small rear bowl stays clean with swirled batter!)
    for (const [bx, bz, sc, rotY, hasWhisk] of [
      [-1.02, -0.66, 1.18, 0.32, true],
      [1.06, -0.14, 1.15, -0.45, true],
      [-0.42, -1.06, 0.82, 0.8, false],
    ] as const) {
      const bGrp = new THREE.Group();
      bGrp.position.set(bx, 1.06, bz);
      bGrp.scale.setScalar(sc);
      bGrp.rotation.y = rotY;
      const bowl = new THREE.Mesh(bowlGeo, bowlChromeMat);
      const batter = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
        batterSwirlMat
      );
      batter.scale.set(1.0, 0.28, 1.0);
      batter.position.y = 0.178;
      bGrp.add(bowl, batter);
      if (hasWhisk) {
        const whiskGrp = new THREE.Group();
        whiskGrp.position.set(0.08, 0.228, 0);
        whiskGrp.rotation.z = -0.72;
        const whiskHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.28, 10), whiskWireMat);
        whiskHandle.position.y = 0.2;
        const whiskCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.018, 0.032, 10), whiskWireMat);
        whiskCollar.position.y = 0.055;
        whiskGrp.add(whiskHandle, whiskCollar);
        for (let w = 0; w < 6; w++) {
          const wireLoop = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0068, 6, 18), whiskWireMat);
          wireLoop.scale.set(0.8, 1.52, 1);
          wireLoop.position.y = -0.025;
          wireLoop.rotation.y = (w / 6) * Math.PI;
          wireLoop.userData.skipNormalOutline = true;
          whiskGrp.add(wireLoop);
        }
        bGrp.add(whiskGrp);
      }
      this.group.add(bGrp);
      addContactShadow(bx, 1.064, bz, 0.56 * sc, 0.56 * sc, 0.88);
    }
    const rollingPinMat = createStylizedMaterial({ color: 0xc9965c, roughness: 0.52, rimColor: 0xffe2b4, rimStrength: 0.16 });
    const pinGrp = new THREE.Group();
    pinGrp.position.set(-1.72, 1.11, -0.76);
    pinGrp.rotation.y = 0.48;
    const pinBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.38, 16), rollingPinMat);
    pinBarrel.rotation.z = Math.PI / 2;
    addInkOutline(pinBarrel, 1.045);
    const pinHandleL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.13, 10), darkWalnutMat);
    pinHandleL.rotation.z = Math.PI / 2;
    pinHandleL.position.x = -0.25;
    const pinHandleR = pinHandleL.clone();
    pinHandleR.position.x = 0.25;
    pinGrp.add(pinBarrel, pinHandleL, pinHandleR);
    this.group.add(pinGrp);
    addContactShadow(-1.72, 1.064, -0.76, 0.68, 0.2, 0.82);
    addContactShadow(-0.62, 1.064, -1.05, 0.34, 0.34, 0.8);
    addContactShadow(0, 1.064, -0.5, 0.85, 0.85, 0.84);
    addContactShadow(-1.68, 1.064, -0.22, 1.25, 0.96, 0.78);

    // Lowered Window Café Counter Bar (y = 0.94, revealing generous shimmering wet street above sill!) + Planted Wooden Barstools with Iron Foot Ferrules!
    addBox(5.72, 0.94, 0.0, 0.78, 0.095, 11.4, woodMat, true, false);
    for (const bz of [-4.2, -1.6, 1.2, 3.8]) {
      addBox(5.92, 0.72, bz, 0.42, 0.34, 0.055, mullionMat, false);
    }
    for (const sz of [-2.4, 0.42, 1.48, 2.8]) {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.235, 0.072, 16), woodMat);
      seat.position.set(4.7, 0.65, sz);
      this.group.add(seat);
      const rung = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.015, 6, 14), darkWalnutMat);
      rung.rotation.x = Math.PI / 2;
      rung.position.set(4.7, 0.22, sz);
      this.group.add(rung);
      for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.65, 8), darkWalnutMat);
        leg.position.set(4.7 + lx, 0.325, sz + lz);
        leg.rotation.z = lx > 0 ? 0.08 : -0.08;
        leg.rotation.x = lz > 0 ? -0.08 : 0.08;
        const footCap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.036, 8), mullionMat);
        footCap.position.set(4.7 + lx * 1.18, 0.018, sz + lz * 1.18);
        this.group.add(leg, footCap);
        addContactShadow(4.7 + lx * 1.18, 0.012, sz + lz * 1.18, 0.14, 0.14, 0.88);
      }
      addContactShadow(4.7, 0.011, sz, 0.62, 0.62, 0.88);
    }
    // Café sugar jar & salt/pepper shakers sitting on the right window bar (concept art detail!)
    for (const [jz, jh, jr, col] of [[-1.1, 0.16, 0.055, 0xd8e0e8], [-0.94, 0.12, 0.04, 0xe8e4dc], [-0.82, 0.12, 0.04, 0xe8e4dc]] as const) {
      const shaker = new THREE.Mesh(new THREE.CylinderGeometry(jr, jr * 0.95, jh, 10), createStylizedMaterial({ color: col, roughness: 0.25 }));
      shaker.position.set(5.6, 0.96 + jh * 0.5, jz);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(jr * 0.9, jr * 0.9, 0.024, 10), steelMat);
      cap.position.y = jh * 0.5 + 0.01;
      shaker.add(cap);
      this.group.add(shaker);
    }

    // Back Brick Wall Shelves (y = 2.28 & 2.98) & Rolling Sheet-Pan Speed Rack (height 1.76m with clean top crossbar — 30cm clear brick wall gap beneath lower shelf brackets, ZERO clipping!)
    for (const [si, sy] of [[0, 2.28], [1, 2.98]] as const) {
      addBox(1.68, sy, -6.52, 2.35, 0.075, 0.44, woodMat, false, false);
      for (const bx of [0.82, 2.52]) {
        addBox(bx, sy - 0.13, -6.58, 0.04, 0.2, 0.32, mullionMat, false);
      }
      const jarA = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.098, 0.24, 12), ceramicPlateMat);
      jarA.position.set(0.86, sy + 0.155, -6.5);
      const lidA = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.032, 12), brassMat);
      lidA.position.y = 0.13;
      jarA.add(lidA);
      const crockB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.105, 0.21, 14), glazedCrockMat);
      crockB.position.set(1.42, sy + 0.14, -6.5);
      const copPan = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.11, 0.12, 14), copperPotMat);
      copPan.position.set(1.94, sy + 0.095, -6.5);
      const bottleC = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.25, 10), amberGlassMat);
      bottleC.position.set(2.38, sy + 0.16, -6.5);
      const bottleD = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.2, 10), ceramicPlateMat);
      bottleD.position.set(2.56, sy + 0.135, -6.5);
      this.group.add(jarA, crockB, copPan, bottleC, bottleD);
      if (si === 1) {
        const wallSkillet = new THREE.Group();
        wallSkillet.position.set(0.18, 2.1, -6.68);
        const skPan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.045, 16), mullionMat);
        skPan.rotation.x = Math.PI / 2;
        const skHandle = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.28, 0.02), mullionMat);
        skHandle.position.y = 0.28;
        wallSkillet.add(skPan, skHandle);
        this.group.add(wallSkillet);
      }
    }
    const breadMatA = createStylizedMaterial({
      color: 0xffffff,
      map: getSpeedLoafTex(),
      roughness: 0.74,
      rimColor: 0xffd699,
      rimStrength: 0.16,
    });
    const breadMatB = createStylizedMaterial({
      color: 0xdcb486,
      map: getSpeedLoafTex(),
      roughness: 0.78,
      rimColor: 0xffdeb0,
      rimStrength: 0.14,
    });
    // Rolling speed rack: 1.76m tall with 4 caster wheels + clean top perimeter crossbar cleanly below lower shelf brackets (y=2.05)!
    for (const [px, pz] of [[0.62, -6.45], [1.52, -6.45], [0.62, -5.85], [1.52, -5.85]]) {
      addBox(px, 0.91, pz, 0.04, 1.7, 0.04, steelMat, false);
      const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.028, 10), mullionMat);
      caster.rotation.z = Math.PI / 2;
      caster.position.set(px, 0.04, pz);
      this.group.add(caster);
    }
    // Top tubular steel perimeter frame closing speed rack cleanly at y = 1.76m
    addBox(1.07, 1.76, -6.45, 0.94, 0.036, 0.038, steelMat, false);
    addBox(1.07, 1.76, -5.85, 0.94, 0.036, 0.038, steelMat, false);
    addBox(0.62, 1.76, -6.15, 0.038, 0.036, 0.64, steelMat, false);
    addBox(1.52, 1.76, -6.15, 0.038, 0.036, 0.64, steelMat, false);
    let loafIdx = 0;
    for (const ty of [0.34, 0.64, 0.94, 1.24, 1.54]) {
      addBox(1.07, ty, -6.15, 0.86, 0.026, 0.56, steelMat, false);
      for (const lx of [-0.22, 0.18]) {
        const isBatard = loafIdx % 3 === 1;
        const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 8), loafIdx % 2 === 0 ? breadMatA : breadMatB);
        const sVar = 0.9 + ((loafIdx * 7) % 5) * 0.05;
        loaf.scale.set((isBatard ? 1.55 : 1.15) * sVar, (isBatard ? 0.54 : 0.68) * sVar, (isBatard ? 0.78 : 0.96) * sVar);
        loaf.position.set(1.07 + lx + ((loafIdx % 2) * 0.028 - 0.014), ty + 0.06, -6.15 + ((loafIdx % 3) - 1) * 0.035);
        loaf.rotation.y = (loafIdx * 0.72) % Math.PI;
        this.group.add(loaf);
        loafIdx++;
      }
    }
    addRectAOShadow(1.07, 0.013, -6.15, 1.22, 0.92, 0.86);

    // Double Walnut & Glass Customer Entrance Doors at Front Street Wall (x = 1.8, z = 13.32) with Brass Push Handles & Overhead Shop Bell!
    for (const dx of [0.32, 1.8, 3.28]) {
      addBox(dx, 1.98, 13.3, 0.13, 3.96, 0.28, darkWalnutMat, false);
    }
    addBox(1.8, 2.86, 13.3, 3.04, 0.12, 0.24, darkWalnutMat, false); // Transom rail
    addBox(1.06, 0.46, 13.3, 1.38, 0.92, 0.18, baseCabinetMat, false); // Left door kickboard
    addBox(2.54, 0.46, 13.3, 1.38, 0.92, 0.18, baseCabinetMat, false); // Right door kickboard
    addBox(1.8, 0.03, 13.26, 3.05, 0.05, 0.34, brassMat, false); // Brass entrance threshold
    for (const hx of [1.62, 1.98]) {
      addBox(hx, 1.24, 13.14, 0.035, 0.38, 0.035, brassMat, false);
      addBox(hx, 1.4, 13.21, 0.035, 0.035, 0.12, brassMat, false);
      addBox(hx, 1.08, 13.21, 0.035, 0.035, 0.12, brassMat, false);
    }
    // Overhead brass entrance shopkeeper's chime bell!
    const shopBell = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.11, 12), brassMat);
    shopBell.position.set(1.8, 2.74, 13.12);
    this.group.add(shopBell);

    // =========================================================================
    // FRONT STOREFRONT ARTISAN PÂTISSERIE SLANTED DISPLAY SHOWCASE (-4.2, 0, 4.4)
    // Rotated 180° so slanted museum glass faces CUSTOMERS (+Z) and rear sliding
    // service doors face the BAKER (-Z), seamlessly joined to the Front Order Counter!
    // =========================================================================
    const caseX = -4.2;
    const caseZ = 4.4;
    const caseW = 4.24;
    const caseD = 1.22;
    const showcaseGrp = new THREE.Group();
    showcaseGrp.position.set(caseX, 0, caseZ);
    showcaseGrp.rotation.y = Math.PI; // Slanted glass faces +Z (front storefront customers!), service side faces -Z (baker!)
    this.group.add(showcaseGrp);

    const addCaseBox = (x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      showcaseGrp.add(m);
      return m;
    };

    // Paneled walnut base + dark recessed toe-kick + honed veined Calacatta marble showcase deck
    addCaseBox(0, 0.04, 0, caseW - 0.16, 0.08, caseD - 0.14, darkWalnutMat);
    addCaseBox(0, 0.54, 0, caseW, 0.92, caseD, baseCabinetMat);
    physics.addStaticBox(caseX, 0.54, caseZ, caseW, 0.92, caseD);
    for (const dx of [-1.42, 0.0, 1.42]) {
      addCaseBox(dx, 0.54, -caseD * 0.5 - 0.015, 1.18, 0.68, 0.035, cabinetTrimMat);
      addCaseBox(dx, 0.86, -caseD * 0.5 - 0.03, 0.24, 0.025, 0.025, brassMat);
    }
    const marbleDeckMat = createStylizedMaterial({
      color: 0xffffff,
      map: getMarbleTex(),
      roughness: 0.16,
      metalness: 0.08,
      rimColor: 0xfff8ec,
      rimStrength: 0.22,
    });
    addCaseBox(0, 1.04, 0, caseW + 0.12, 0.08, caseD + 0.1, marbleDeckMat);
    addRectAOShadow(caseX, 0.013, caseZ, caseW + 0.65, caseD + 0.65, 0.92);

    // Custom GLSL Fresnel + Studio Glare FrontSide Museum Showcase Glass
    const showcaseGlassMat = createDisplayGlassShaderMat(getDisplayCaseGlassTex());
    const shelfGlassMat = new THREE.MeshBasicMaterial({
      color: 0xd0ece6,
      transparent: true,
      opacity: 0.075,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const glassW = 4.08;
    const baseY = 1.08;
    const topY = 1.82;
    const hCase = topY - baseY; // 0.74m
    const frontBotZ = -0.56;
    const frontTopZ = -0.34;
    const backZ = 0.54;
    const slantDx = frontTopZ - frontBotZ; // 0.22
    const slantLen = Math.hypot(hCase, slantDx);
    const slantTilt = Math.atan2(slantDx, hCase);

    addCaseBox(0, baseY + 0.014, frontBotZ, glassW + 0.06, 0.028, 0.036, mullionMat);
    addCaseBox(0, topY, frontTopZ, glassW + 0.06, 0.036, 0.042, mullionMat);
    addCaseBox(0, topY, backZ, glassW + 0.06, 0.036, 0.042, mullionMat);
    addCaseBox(0, baseY + 0.014, backZ, glassW + 0.06, 0.028, 0.036, mullionMat);

    for (const mx of [-glassW * 0.5, -glassW * 0.165, glassW * 0.165, glassW * 0.5]) {
      const isOuter = Math.abs(mx) > glassW * 0.45;
      const frontPost = new THREE.Mesh(
        new THREE.BoxGeometry(isOuter ? 0.036 : 0.024, slantLen, isOuter ? 0.036 : 0.026),
        mullionMat
      );
      frontPost.position.set(mx, (baseY + topY) * 0.5, (frontBotZ + frontTopZ) * 0.5);
      frontPost.rotation.x = slantTilt;
      showcaseGrp.add(frontPost);

      const rearPost = new THREE.Mesh(
        new THREE.BoxGeometry(isOuter ? 0.036 : 0.022, hCase, isOuter ? 0.036 : 0.022),
        mullionMat
      );
      rearPost.position.set(mx, (baseY + topY) * 0.5, backZ);
      showcaseGrp.add(rearPost);

      if (isOuter) {
        addCaseBox(mx, topY, (frontTopZ + backZ) * 0.5, 0.036, 0.036, backZ - frontTopZ, mullionMat);
        addCaseBox(mx, baseY + 0.014, (frontBotZ + backZ) * 0.5, 0.036, 0.028, backZ - frontBotZ, mullionMat);
      }
    }

    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(glassW, slantLen), showcaseGlassMat);
    frontGlass.rotation.order = 'YXZ';
    frontGlass.rotation.y = Math.PI;
    frontGlass.rotation.x = -slantTilt;
    frontGlass.position.set(0, (baseY + topY) * 0.5, (frontBotZ + frontTopZ) * 0.5);
    frontGlass.renderOrder = 10;
    frontGlass.userData.skipNormalOutline = true;
    showcaseGrp.add(frontGlass);

    const topGlass = new THREE.Mesh(new THREE.PlaneGeometry(glassW, backZ - frontTopZ), showcaseGlassMat);
    topGlass.rotation.x = -Math.PI / 2;
    topGlass.position.set(0, topY, (frontTopZ + backZ) * 0.5);
    topGlass.renderOrder = 10;
    topGlass.userData.skipNormalOutline = true;
    showcaseGrp.add(topGlass);

    const sideDepth = backZ - frontBotZ;
    const sideShapeL = new THREE.Shape();
    sideShapeL.moveTo(0, 0);
    sideShapeL.lineTo(sideDepth, 0);
    sideShapeL.lineTo(sideDepth, hCase);
    sideShapeL.lineTo(slantDx, hCase);
    sideShapeL.closePath();
    const sgL = new THREE.Mesh(new THREE.ShapeGeometry(sideShapeL), showcaseGlassMat);
    sgL.rotation.y = -Math.PI / 2;
    sgL.position.set(-glassW * 0.5, baseY, frontBotZ);
    sgL.renderOrder = 10;
    sgL.userData.skipNormalOutline = true;

    const sideShapeR = new THREE.Shape();
    sideShapeR.moveTo(0, 0);
    sideShapeR.lineTo(sideDepth, 0);
    sideShapeR.lineTo(sideDepth - slantDx, hCase);
    sideShapeR.lineTo(0, hCase);
    sideShapeR.closePath();
    const sgR = new THREE.Mesh(new THREE.ShapeGeometry(sideShapeR), showcaseGlassMat);
    sgR.rotation.y = Math.PI / 2;
    sgR.position.set(glassW * 0.5, baseY, backZ);
    sgR.renderOrder = 10;
    sgR.userData.skipNormalOutline = true;
    showcaseGrp.add(sgL, sgR);

    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(glassW, hCase), showcaseGlassMat);
    rearGlass.position.set(0, (baseY + topY) * 0.5, backZ);
    rearGlass.renderOrder = 10;
    rearGlass.userData.skipNormalOutline = true;
    showcaseGrp.add(rearGlass);
    for (const px of [-0.14, 0.14]) {
      addCaseBox(px, baseY + 0.34, backZ + 0.02, 0.024, 0.12, 0.024, brassMat);
    }

    const midShelfY = baseY + 0.31;
    const shelfW = glassW - 0.06;
    const shelfD = 0.48;
    const shelfZ = 0.18;
    const midShelfTop = new THREE.Mesh(new THREE.PlaneGeometry(shelfW, shelfD), shelfGlassMat);
    midShelfTop.rotation.x = -Math.PI / 2;
    midShelfTop.position.set(0, midShelfY, shelfZ);
    midShelfTop.renderOrder = 8;
    midShelfTop.userData.skipNormalOutline = true;
    const glassEdgeMat = new THREE.MeshBasicMaterial({ color: 0x9cd6cc, transparent: true, opacity: 0.32, depthWrite: false });
    const shelfFrontEdge = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 0.01, 0.01), glassEdgeMat);
    shelfFrontEdge.position.set(0, midShelfY - 0.005, shelfZ - shelfD * 0.5);
    shelfFrontEdge.renderOrder = 9;
    shelfFrontEdge.userData.skipNormalOutline = true;
    const shelfSideEdgeL = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, shelfD), glassEdgeMat);
    shelfSideEdgeL.position.set(-shelfW * 0.5, midShelfY - 0.005, shelfZ);
    shelfSideEdgeL.userData.skipNormalOutline = true;
    const shelfSideEdgeR = shelfSideEdgeL.clone();
    shelfSideEdgeR.position.x = shelfW * 0.5;
    showcaseGrp.add(midShelfTop, shelfFrontEdge, shelfSideEdgeL, shelfSideEdgeR);
    for (const bx of [-1.96, -0.66, 0.66, 1.96]) {
      addCaseBox(bx, midShelfY - 0.018, shelfZ, 0.022, 0.022, shelfD + 0.04, steelMat);
      addCaseBox(bx, midShelfY - 0.065, backZ - 0.075, 0.02, 0.085, 0.14, steelMat);
      addCaseBox(bx, baseY + hCase * 0.5, backZ - 0.022, 0.026, hCase - 0.04, 0.024, steelMat);
    }
    addCaseBox(0, topY - 0.026, frontTopZ + 0.048, glassW - 0.04, 0.044, 0.068, mullionMat);
    const bayLight = new THREE.PointLight(0xffd284, 4.6, 6.2, 1.5);
    bayLight.position.set(caseX, topY - 0.1, caseZ + 0.06);
    this.group.add(bayLight);
    this.warmLights.push(bayLight);
    this.lights.push(bayLight);

    const pastries = ModelFactory.createPastryAssortment();
    pastries.position.set(0, baseY, 0);
    showcaseGrp.add(pastries);

    // FRONT CAFÉ ORDER COUNTER, CASH REGISTER, ESPRESSO MACHINE, BISTRO TABLES, CHAIRS, STANCHIONS, SIGNAGE & STEAM!
    this.frontCafeRig = buildFrontCafeAndHeroDetails(
      this.group,
      physics,
      { woodMat, baseCabinetMat, cabinetTrimMat, darkWalnutMat, brassMat, steelMat, mullionMat, copperPotMat, ceramicPlateMat },
      addRectAOShadow,
      addContactShadow
    );

    // 3 Living Articulated Stylized Neighborhood Bakery Customers (spawned during Part 2 Daytime Rush!)
    this.customers = [
      createCustomerCharacter('mrs_higgins'),
      createCustomerCharacter('officer_barnaby'),
      createCustomerCharacter('zoe_stargazer'),
    ];
    for (const c of this.customers) {
      c.group.position.set(1.8, 0, 12.6);
      this.group.add(c.group);
    }

    // Hanging Copper Pots & Pans Rack over the central island!
    const panRack = ModelFactory.createCopperPanRack();
    panRack.position.set(0, 3.45, -0.5);
    this.group.add(panRack);

    // Subtle Volumetric Warm Dust Shaft (hidden in floor mirror pass so zero ghost orbs reflect on tiles!)
    const shaft = ModelFactory.createVolumetricShaft(1.5, 3.3, 4.6, 0xffe4ad, 0.022);
    shaft.position.set(0, 2.3, -0.5);
    this.group.add(shaft);
    this.mirrorHiddenObjs.push(shaft);
    if (shaft.userData.animatedShaderMat) {
      this.animatedShaderMats.push(shaft.userData.animatedShaderMat);
    }

    // Delicate Golden Sunlit Diagonal Window Sunbeam Shafts + Crisp Floor/Island Sunlight Patches (visible ONLY during Morning & Daytime!)
    const sunPatchMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a6,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const [sbZ, sbColor] of [[-1.6, 0xffd288], [1.8, 0xffe4a8], [7.8, 0xffecc0]] as const) {
      const sunShaft = ModelFactory.createVolumetricShaft(0.85, 2.0, 5.8, sbColor, 0.02);
      sunShaft.position.set(3.5, 1.95, sbZ);
      sunShaft.rotation.z = -0.78;
      sunShaft.userData.skipNormalOutline = true;
      this.group.add(sunShaft);
      this.daySunbeamMeshes.push(sunShaft);
      this.mirrorHiddenObjs.push(sunShaft);
      if (sunShaft.userData.animatedShaderMat) {
        this.animatedShaderMats.push(sunShaft.userData.animatedShaderMat);
      }
      // Sunlit window light patch projected cleanly across the quarry tiles!
      const floorSun = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.5), sunPatchMat);
      floorSun.rotation.x = -Math.PI / 2;
      floorSun.position.set(2.9, 0.019, sbZ);
      floorSun.userData.skipNormalOutline = true;
      this.group.add(floorSun);
      this.daySunbeamMeshes.push(floorSun);
    }
    const islandSun = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.45), sunPatchMat);
    islandSun.rotation.x = -Math.PI / 2;
    islandSun.position.set(1.2, 1.066, -0.45);
    islandSun.userData.skipNormalOutline = true;
    this.group.add(islandSun);
    this.daySunbeamMeshes.push(islandSun);

    // Room-Wide Subtle Satin Floor Reflection + Uniform 1:1 Quarry Tile Surface (hides halos/shafts during Reflector pass — ZERO ghost arrows/wet-ice streaks!)
    const bakeryMirror = new Reflector(new THREE.PlaneGeometry(16, 22), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x2a221d,
      multisample: 0,
    });
    bakeryMirror.rotation.x = -Math.PI / 2;
    bakeryMirror.position.set(0, 0.0, 3.3);
    bakeryMirror.userData.skipNormalOutline = true;
    const origMirrorBeforeRender = bakeryMirror.onBeforeRender;
    bakeryMirror.onBeforeRender = (renderer, scn, cam, geometry, material, group) => {
      const prevVis: boolean[] = [];
      for (const obj of this.mirrorHiddenObjs) {
        prevVis.push(obj.visible);
        obj.visible = false;
      }
      if (this.chefAvatar) {
        this.chefAvatar.group.visible = true;
        this.chefAvatar.headGroup.visible = true;
      }
      try {
        origMirrorBeforeRender.call(bakeryMirror, renderer, scn, cam, geometry, material, group);
      } finally {
        for (let i = 0; i < this.mirrorHiddenObjs.length; i++) {
          this.mirrorHiddenObjs[i].visible = prevVis[i];
        }
        if (this.chefAvatar) {
          this.chefAvatar.group.visible = false;
          this.chefAvatar.headGroup.visible = false;
        }
      }
    };
    this.bakeryMirror = bakeryMirror;

    const mirrorTintMat = createStylizedMaterial({
      map: tilePbr.map,
      normalMap: tilePbr.normalMap,
      normalScale: 1.05,
      roughnessMap: tilePbr.roughnessMap,
      transparent: true,
      opacity: 0.88,
      rimColor: 0x6488b4,
      rimStrength: 0.08,
    });
    this.mirrorTintMat = mirrorTintMat;
    const mirrorTint = new THREE.Mesh(new THREE.PlaneGeometry(16, 22), mirrorTintMat);
    mirrorTint.rotation.x = -Math.PI / 2;
    mirrorTint.position.set(0, 0.008, 3.3);
    mirrorTint.receiveShadow = true;
    mirrorTint.userData.skipNormalOutline = true;
    this.group.add(bakeryMirror, mirrorTint);

    // Ultra-subtle muted kitchen flour dust motes (ZERO neon pink/yellow confetti sparkles!)
    const flourDust = ModelFactory.createAmbientParticles(
      65,
      new THREE.Vector3(-7, 0.6, -6),
      new THREE.Vector3(7, 3.8, 12.5),
      [0xd8ccb8, 0xbdb09c],
      0.032
    );
    this.group.add(flourDust);

    // =========================================================================
    // OUTSIDE CITY STREET, VARIED 3D TOWNHOUSES, FRONT AVENUE VISTA,
    // SCULPTED STREETLAMPS, VINTAGE SEDAN, DYNAMIC 3-PHASE SKY/RAIN & HOVERING UFO!
    // Covers Right Storefront (x > 6.4), Back-Right Door (z < -7) AND Front Entrance (z > 13.4)!
    // =========================================================================
    // Pre-generate all 3 procedural sky textures at load time so opening shop / night transition NEVER hitches mid-interaction!
    const morningSkyTex = getMorningSkyTex();
    const daytimeSkyTex = getDaytimeSkyTex();
    const rainySkyTex = getRainySkyTex();
    const initialSkyTex =
      this.timeOfDay === 'morning'
        ? morningSkyTex
        : this.timeOfDay === 'daytime'
          ? daytimeSkyTex
          : rainySkyTex;
    const skyMatRight = new THREE.MeshBasicMaterial({ map: initialSkyTex, depthWrite: false });
    const skyMatBack = new THREE.MeshBasicMaterial({ map: initialSkyTex, depthWrite: false });
    const skyMatFront = new THREE.MeshBasicMaterial({ map: initialSkyTex, depthWrite: false });
    this.skyMats.push(skyMatRight, skyMatBack, skyMatFront);

    const skyCurtainRight = new THREE.Mesh(new THREE.PlaneGeometry(76, 28), skyMatRight);
    skyCurtainRight.rotation.y = -Math.PI / 2;
    skyCurtainRight.position.set(35.0, 9.5, 4.0);
    skyCurtainRight.userData.skipNormalOutline = true;
    this.group.add(skyCurtainRight);

    const skyCurtainBack = new THREE.Mesh(new THREE.PlaneGeometry(54, 26), skyMatBack);
    skyCurtainBack.position.set(12.0, 9.5, -27.5);
    skyCurtainBack.userData.skipNormalOutline = true;
    this.group.add(skyCurtainBack);

    const skyCurtainFront = new THREE.Mesh(new THREE.PlaneGeometry(66, 26), skyMatFront);
    skyCurtainFront.rotation.y = Math.PI;
    skyCurtainFront.position.set(4.0, 9.5, 36.5);
    skyCurtainFront.userData.skipNormalOutline = true;
    this.group.add(skyCurtainFront);

    const streetY = 0.64;
    const wetStreetTex = getWetStreetTex();
    const dayStreetTex = getDayStreetTex();
    const streetMat = new THREE.MeshBasicMaterial({ map: wetStreetTex });
    this.exteriorTintMats.push(streetMat);
    this.dayNightMatSwaps.push({ mat: streetMat, dayTex: dayStreetTex, nightTex: wetStreetTex });
    const wetStreet = new THREE.Mesh(new THREE.PlaneGeometry(19, 68), streetMat);
    wetStreet.rotation.x = -Math.PI / 2;
    wetStreet.position.set(16.25, streetY, 4.0);
    wetStreet.userData.skipNormalOutline = true;
    this.group.add(wetStreet);

    // Cross-street outside back door (strictly z < -7.2) + front cross-street (strictly z > 13.7 — ZERO street plane poking inside bakery!)
    const backCrossStreet = new THREE.Mesh(new THREE.PlaneGeometry(18, 34), streetMat);
    backCrossStreet.rotation.x = -Math.PI / 2;
    backCrossStreet.rotation.z = Math.PI / 2;
    backCrossStreet.position.set(4.5, streetY - 0.01, -16.25);
    backCrossStreet.userData.skipNormalOutline = true;
    const frontCrossStreet = new THREE.Mesh(new THREE.PlaneGeometry(15, 36), streetMat);
    frontCrossStreet.rotation.x = -Math.PI / 2;
    frontCrossStreet.rotation.z = Math.PI / 2;
    frontCrossStreet.position.set(3.5, streetY - 0.01, 21.3);
    frontCrossStreet.userData.skipNormalOutline = true;
    this.group.add(backCrossStreet, frontCrossStreet);

    const curbMat = createStylizedMaterial({ color: 0x3b4858, roughness: 0.35, metalness: 0.2, rimColor: 0x8fb0d0, rimStrength: 0.25 });
    const nearCurb = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 58), curbMat);
    nearCurb.position.set(7.85, streetY + 0.05, 4.5);
    nearCurb.userData.skipNormalOutline = true;
    const farCurb = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 62), curbMat);
    farCurb.position.set(18.8, streetY + 0.05, 4.5);
    farCurb.userData.skipNormalOutline = true;
    const frontSidewalk = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, 2.8), curbMat);
    frontSidewalk.position.set(0.2, streetY + 0.05, 14.95);
    frontSidewalk.userData.skipNormalOutline = true;
    const backSidewalk = new THREE.Mesh(new THREE.BoxGeometry(26, 0.14, 2.8), curbMat);
    backSidewalk.position.set(4.5, streetY + 0.05, -14.8);
    backSidewalk.userData.skipNormalOutline = true;
    this.group.add(nearCurb, farCurb, frontSidewalk, backSidewalk);

    // Three Distinct Architectural Townhouse Facade Materials with TRUE Daytime Sunlit vs Rainy Night Texture Swaps!
    const nightWarmTex = getTownhouseWarmBrickTex();
    const nightCafeTex = getTownhouseCafeAwningTex();
    const nightDistTex = getTownhouseDistantSlateTex();
    const dayWarmTex = getDayTownhouseWarmTex();
    const dayCafeTex = getDayTownhouseCafeTex();
    const dayDistTex = getDayTownhouseDistTex();

    const bldWarmMat = new THREE.MeshBasicMaterial({ map: nightWarmTex });
    const bldCafeMat = new THREE.MeshBasicMaterial({ map: nightCafeTex });
    const bldDistMat = new THREE.MeshBasicMaterial({ map: nightDistTex });
    const bldSideMat = new THREE.MeshBasicMaterial({ map: getTownhouseSideBrickTex() });
    this.exteriorTintMats.push(bldWarmMat, bldCafeMat, bldDistMat, bldSideMat);
    this.dayNightMatSwaps.push(
      { mat: bldWarmMat, dayTex: dayWarmTex, nightTex: nightWarmTex },
      { mat: bldCafeMat, dayTex: dayCafeTex, nightTex: nightCafeTex },
      { mat: bldDistMat, dayTex: dayDistTex, nightTex: nightDistTex }
    );
    const corniceStoneMat = createStylizedMaterial({ color: 0x394352, roughness: 0.72, rimColor: 0x89a8c8, rimStrength: 0.28 });
    const awningGreenMat = createStylizedMaterial({ color: 0x1d4d42, roughness: 0.78, rimColor: 0x6ea89c, rimStrength: 0.24 });
    const awningStripeMat = createStylizedMaterial({ color: 0x13352e, roughness: 0.82 });
    const ironBalconyMat = createStylizedMaterial({ color: 0x12171f, metalness: 0.65, roughness: 0.42, rimColor: 0x6d92b8, rimStrength: 0.24 });

    const makeBldMats = (frontFace: 'negX' | 'posZ', mat: THREE.Material) =>
      frontFace === 'negX'
        ? [bldSideMat, mat, bldSideMat, bldSideMat, bldSideMat, bldSideMat]
        : [bldSideMat, bldSideMat, bldSideMat, bldSideMat, mat, bldSideMat];

    // Helper: 3D Sloped Striped Emerald Café Awning projecting over street sidewalk!
    const addProjectingAwning = (x: number, y: number, z: number, widthZ: number, projX = 1.45, rotY = 0) => {
      const ag = new THREE.Group();
      ag.position.set(x, y, z);
      ag.rotation.y = rotY;
      const slope = new THREE.Mesh(new THREE.BoxGeometry(projX, 0.08, widthZ), awningGreenMat);
      slope.position.set(-projX * 0.48, 0.0, 0);
      slope.rotation.z = 0.36;
      ag.add(slope);
      // Striped canvas ribs
      const count = Math.max(4, Math.floor(widthZ / 0.55));
      for (let i = 0; i < count; i += 2) {
        const sz = -widthZ * 0.5 + (i + 0.5) * (widthZ / count);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(projX + 0.01, 0.088, widthZ / count), awningStripeMat);
        stripe.position.set(-projX * 0.48, 0.002, sz);
        stripe.rotation.z = 0.36;
        ag.add(stripe);
      }
      // Front vertical scalloped valance apron + iron side support rods
      const valance = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, widthZ), awningGreenMat);
      valance.position.set(-projX * 0.94, -0.36, 0);
      ag.add(valance);
      for (const ez of [-widthZ * 0.46, widthZ * 0.46]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, projX, 6), ironBalconyMat);
        rod.rotation.z = Math.PI / 2;
        rod.position.set(-projX * 0.48, -0.22, ez);
        ag.add(rod);
      }
      ag.traverse((o) => {
        o.userData.skipNormalOutline = true;
      });
      this.group.add(ag);
    };

    // Helper: 3D Wrought-Iron Fire Escape Balcony mounted on townhouse facade!
    const addFireEscape = (x: number, y: number, z: number, wZ: number) => {
      const fg = new THREE.Group();
      fg.position.set(x, y, z);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, wZ), ironBalconyMat);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, wZ), ironBalconyMat);
      topRail.position.set(-0.36, 0.72, 0);
      const sideRailL = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.04), ironBalconyMat);
      sideRailL.position.set(0, 0.72, -wZ * 0.5);
      const sideRailR = sideRailL.clone();
      sideRailR.position.z = wZ * 0.5;
      fg.add(deck, topRail, sideRailL, sideRailR);
      const bars = Math.max(5, Math.floor(wZ / 0.22));
      for (let i = 0; i <= bars; i++) {
        const bz = -wZ * 0.5 + (i / bars) * wZ;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.72, 0.025), ironBalconyMat);
        bar.position.set(-0.36, 0.36, bz);
        fg.add(bar);
      }
      fg.traverse((o) => {
        o.userData.skipNormalOutline = true;
      });
      this.group.add(fg);
    };

    // 0. Far-Left Continuation Townhouse sealing the far-left storefront window bay (ZERO empty blue street-level void!)
    const bldFarLeft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 12.2, 7.6), makeBldMats('negX', bldCafeMat));
    bldFarLeft.position.set(22.8, streetY + 5.9, -18.4);
    bldFarLeft.traverse((o) => {
      o.userData.skipNormalOutline = true;
    });
    this.group.add(bldFarLeft);
    addProjectingAwning(20.0, streetY + 3.2, -18.4, 7.0, 1.15, 0);

    // 1. Hero Left-Center Brownstone Townhouse across the rainy street (matches left window bay of concept art!)
    const bldLeft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 11.4, 7.2), makeBldMats('negX', bldWarmMat));
    bldLeft.position.set(22.8, streetY + 5.5, -11.2);
    const bldLeftCornice = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.42, 7.5), corniceStoneMat);
    bldLeftCornice.position.set(0, 5.7, 0);
    const bldLeftChimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.35, 0.9), bldSideMat);
    bldLeftChimney.position.set(-0.6, 6.4, 1.6);
    bldLeft.add(bldLeftCornice, bldLeftChimney);
    bldLeft.traverse((o) => {
      o.userData.skipNormalOutline = true;
    });
    this.group.add(bldLeft);
    addProjectingAwning(20.0, streetY + 3.05, -11.2, 6.6, 1.05, 0);

    // 2. Hero Close Right Café Townhouse with 3D Sloped Emerald Awning & 3D Wrought-Iron Fire Escapes (matches right window bay!)
    const bldRight = new THREE.Mesh(new THREE.BoxGeometry(5.6, 12.6, 7.6), makeBldMats('negX', bldCafeMat));
    bldRight.position.set(21.6, streetY + 6.1, 3.2);
    const bldRightCornice = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.44, 7.9), corniceStoneMat);
    bldRightCornice.position.set(0, 6.3, 0);
    bldRight.add(bldRightCornice);
    bldRight.traverse((o) => {
      o.userData.skipNormalOutline = true;
    });
    this.group.add(bldRight);
    addProjectingAwning(18.8, streetY + 3.42, 3.2, 7.2, 1.48, 0);
    addFireEscape(18.6, streetY + 4.9, 1.35, 2.35);
    addFireEscape(18.6, streetY + 8.25, 1.35, 2.35);
    addFireEscape(18.6, streetY + 4.9, 5.1, 2.15);

    // 3. Far Right Continuation Townhouses (spanning cleanly past Front Café Windows z = +13.4!)
    const bldFarRight = new THREE.Mesh(new THREE.BoxGeometry(5.6, 11.8, 7.8), makeBldMats('negX', bldWarmMat));
    bldFarRight.position.set(22.0, streetY + 5.7, 11.0);
    const bldFrontCorner = new THREE.Mesh(new THREE.BoxGeometry(5.6, 12.2, 8.2), makeBldMats('negX', bldCafeMat));
    bldFrontCorner.position.set(22.0, streetY + 5.9, 19.0);
    for (const o of [bldFarRight, bldFrontCorner]) {
      o.traverse((c) => {
        c.userData.skipNormalOutline = true;
      });
      this.group.add(o);
    }
    addProjectingAwning(19.2, streetY + 3.15, 11.0, 7.0, 1.25, 0);
    addProjectingAwning(19.2, streetY + 3.25, 19.0, 7.2, 1.25, 0);

    // 3B. GRAND FRONT AVENUE TOWNHOUSES & BAKERY FRONT AWNING (100% continuous sealed city block visible through Front Windows!)
    const makeFrontBldMats = (mat: THREE.Material) => [bldSideMat, bldSideMat, bldSideMat, bldSideMat, bldSideMat, mat];
    const frontBldFarL = new THREE.Mesh(new THREE.BoxGeometry(9.0, 11.8, 5.0), makeFrontBldMats(bldCafeMat));
    frontBldFarL.position.set(-14.3, streetY + 5.7, 27.4);
    const frontBldL = new THREE.Mesh(new THREE.BoxGeometry(8.9, 11.4, 5.0), makeFrontBldMats(bldWarmMat));
    frontBldL.position.set(-5.7, streetY + 5.5, 27.6);
    const frontBldMid = new THREE.Mesh(new THREE.BoxGeometry(8.9, 12.2, 5.0), makeFrontBldMats(bldCafeMat));
    frontBldMid.position.set(2.8, streetY + 5.9, 27.2);
    const frontBldR = new THREE.Mesh(new THREE.BoxGeometry(8.9, 11.0, 5.0), makeFrontBldMats(bldWarmMat));
    frontBldR.position.set(11.3, streetY + 5.3, 27.8);
    const frontBldFarR = new THREE.Mesh(new THREE.BoxGeometry(9.0, 11.6, 5.0), makeFrontBldMats(bldCafeMat));
    frontBldFarR.position.set(19.7, streetY + 5.6, 27.4);
    for (const fb of [frontBldFarL, frontBldL, frontBldMid, frontBldR, frontBldFarR]) {
      fb.traverse((c) => {
        c.userData.skipNormalOutline = true;
      });
      this.group.add(fb);
    }
    // Striped emerald front awning projecting over Yum Yum's Bakery front sidewalk (z = 13.7 -> 15.1) + opposite café awning!
    addProjectingAwning(0.0, streetY + 3.42, 13.65, 12.4, 1.45, Math.PI / 2);
    addProjectingAwning(2.8, streetY + 3.15, 24.6, 7.6, 1.15, -Math.PI / 2);

    // 4. OPEN-SKY RECEDING BROOKLYN BROWNSTONE AVENUE directly behind Hovering UFO (varied textured rooflines — ZERO flat grey/lavender placeholder blocks!)
    const distAveLeft = new THREE.Mesh(new THREE.BoxGeometry(5.0, 6.2, 7.6), makeBldMats('negX', bldDistMat));
    distAveLeft.position.set(31.2, streetY + 2.9, -8.0);
    const distAveMid = new THREE.Mesh(new THREE.BoxGeometry(4.8, 5.2, 8.6), makeBldMats('negX', bldDistMat));
    distAveMid.position.set(33.2, streetY + 2.4, -3.4);
    const distAveGapSeal = new THREE.Mesh(new THREE.BoxGeometry(4.8, 5.8, 7.2), makeBldMats('negX', bldDistMat));
    distAveGapSeal.position.set(30.4, streetY + 2.7, -0.4);
    const distAveRight = new THREE.Mesh(new THREE.BoxGeometry(5.2, 11.4, 7.4), makeBldMats('negX', bldDistMat));
    distAveRight.position.set(29.8, streetY + 5.5, 4.2);

    // Sculpted Vintage Cream & Mint French Bakery Delivery Van parked cleanly in the front storefront window bay (100% clear of Mrs. Higgins' head silhouette in 04!)
    const frontVan = new THREE.Group();
    frontVan.position.set(-3.65, streetY + 0.02, 20.8);
    frontVan.rotation.y = Math.PI / 2 - 0.06;
    frontVan.scale.setScalar(0.86);
    const vanCreamMat = createStylizedMaterial({ color: 0xf4e8d2, roughness: 0.34, metalness: 0.25, rimColor: 0xffffff });
    const vanMintMat = createStylizedMaterial({ color: 0x327d6e, roughness: 0.36, metalness: 0.28, rimColor: 0xa6f2e2 });
    const vanGlassMat = createStylizedMaterial({ color: 0x4b779a, roughness: 0.1, metalness: 0.8 });
    const vanChromeMat = createStylizedMaterial({ color: 0xdbe6f2, roughness: 0.14, metalness: 0.88 });
    const vanDarkMat = createStylizedMaterial({ color: 0x161a22, roughness: 0.85 });
    const vanCargo = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.42, 2.48), vanCreamMat);
    vanCargo.position.set(0, 1.02, 0.56);
    const vanCab = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.24, 0.88), vanCreamMat);
    vanCab.position.set(0, 0.94, -1.06);
    const vanHood = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.68, 0.62), vanMintMat);
    vanHood.position.set(0, 0.66, -1.72);
    const vanStripe = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.44, 2.52), vanMintMat);
    vanStripe.position.set(0, 0.56, 0.56);
    const vanRoof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.14, 3.22), vanMintMat);
    vanRoof.position.set(0, 1.76, 0.22);
    const vanSideWin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.46, 0.68), vanGlassMat);
    vanSideWin.position.set(0, 1.22, -1.04);
    const vanSideBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(1.74, 0.68),
      new THREE.MeshBasicMaterial({ map: getVanLogoTex() })
    );
    vanSideBadge.rotation.y = Math.PI / 2;
    vanSideBadge.position.set(0.89, 1.18, 0.56);
    const vanSideBadgeL = vanSideBadge.clone();
    vanSideBadgeL.rotation.y = -Math.PI / 2;
    vanSideBadgeL.position.x = -0.89;
    frontVan.add(vanSideBadgeL);
    const vanBumperF = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 0.14), vanChromeMat);
    vanBumperF.position.set(0, 0.36, -2.06);
    const vanBumperR = vanBumperF.clone();
    vanBumperR.position.z = 1.84;
    frontVan.add(vanCargo, vanCab, vanHood, vanStripe, vanRoof, vanSideWin, vanSideBadge, vanBumperF, vanBumperR);
    for (const [wx, wz] of [[-0.86, -1.35], [0.86, -1.35], [-0.86, 1.08], [0.86, 1.08]]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 14), vanDarkMat);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(wx, 0.32, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 12), vanChromeMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, 0.32, wz);
      frontVan.add(wh, hub);
    }
    frontVan.traverse((o) => {
      o.userData.skipNormalOutline = true;
    });
    this.group.add(frontVan);
    const waterTower = new THREE.Group();
    waterTower.position.set(24.0, streetY + 11.2, -12.6);
    const wtTank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 1.2, 10), bldSideMat);
    wtTank.position.y = 1.1;
    const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.55, 10), bldSideMat);
    wtRoof.position.y = 1.95;
    for (const [lx, lz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.72, 6), bldSideMat);
      leg.position.set(lx, 0.32, lz);
      waterTower.add(leg);
    }
    waterTower.add(wtTank, wtRoof);
    for (const o of [distAveLeft, distAveMid, distAveGapSeal, distAveRight, waterTower]) {
      o.traverse((c) => {
        c.userData.skipNormalOutline = true;
      });
      this.group.add(o);
    }

    // 5. CONTINUOUS 100%-SEALED BACK-STREET TOWNHOUSES & LUSH BRANCHING STREET TREES visible through Back-Right Glass Door!
    const backBld1 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 11.6, 4.8), makeBldMats('posZ', bldCafeMat));
    backBld1.position.set(4.6, streetY + 5.6, -18.0);
    const backBld2 = new THREE.Mesh(new THREE.BoxGeometry(8.4, 12.8, 4.8), makeBldMats('posZ', bldWarmMat));
    backBld2.position.set(12.2, streetY + 6.2, -18.6);
    const backBld3 = new THREE.Mesh(new THREE.BoxGeometry(7.6, 11.0, 4.8), makeBldMats('posZ', bldCafeMat));
    backBld3.position.set(-2.6, streetY + 5.3, -18.4);
    const backBldCorner = new THREE.Mesh(new THREE.BoxGeometry(8.4, 11.4, 4.8), makeBldMats('posZ', bldWarmMat));
    backBldCorner.position.set(19.6, streetY + 5.5, -21.2);
    const backBldDeep = new THREE.Mesh(new THREE.BoxGeometry(12.0, 12.0, 4.8), makeBldMats('posZ', bldDistMat));
    backBldDeep.position.set(8.2, streetY + 5.8, -23.5);
    for (const bb of [backBld1, backBld2, backBld3, backBldCorner, backBldDeep]) {
      bb.traverse((c) => {
        c.userData.skipNormalOutline = true;
      });
      this.group.add(bb);
    }
    addProjectingAwning(4.6, streetY + 3.05, -15.6, 6.8, 1.05, Math.PI / 2);
    const treeBarkMat = createStylizedMaterial({ color: 0x34241a, roughness: 0.92 });
    const canopyMatA = createStylizedMaterial({ color: 0x2f6338, roughness: 0.78, rimColor: 0x9cd88a, rimStrength: 0.24 });
    const canopyMatB = createStylizedMaterial({ color: 0x427c44, roughness: 0.74, rimColor: 0xbce8a2, rimStrength: 0.28 });
    const canopyMatC = createStylizedMaterial({ color: 0x224c2c, roughness: 0.84, rimColor: 0x76b874, rimStrength: 0.18 });
    for (const [tx, tz, sc] of [[0.2, -14.2, 0.85], [8.8, -14.6, 1.06], [-4.8, 16.4, 0.92], [7.8, 16.6, 0.96]]) {
      const tg = new THREE.Group();
      tg.position.set(tx, streetY, tz);
      tg.scale.setScalar(sc);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 2.55, 8), treeBarkMat);
      trunk.position.y = 1.28;
      trunk.rotation.z = 0.04;
      tg.add(trunk);
      for (const [bx, by, bz, rz, rx, len] of [
        [-0.42, 2.45, 0.1, 0.58, 0.14, 1.25],
        [0.44, 2.55, -0.14, -0.54, -0.18, 1.28],
        [0.06, 2.85, 0.2, 0.14, 0.42, 1.1],
      ]) {
        const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.052, len, 6), treeBarkMat);
        limb.position.set(bx, by, bz);
        limb.rotation.set(rx, 0, rz);
        tg.add(limb);
      }
      // Lush layered 3D stylized toon-shaded tree foliage puffs (ZERO bare Y-sticks!)
      const puffs: [number, number, number, number, number][] = [
        [0.0, 3.65, 0.0, 1.15, 1],
        [-0.88, 3.15, 0.18, 0.88, 0],
        [0.92, 3.22, -0.15, 0.92, 0],
        [-0.38, 3.35, -0.65, 0.82, 2],
        [0.45, 3.4, 0.62, 0.85, 1],
        [-0.62, 3.72, 0.35, 0.76, 1],
        [0.58, 3.82, -0.3, 0.78, 1],
        [0.0, 2.88, 0.55, 0.72, 2],
        [0.0, 2.95, -0.58, 0.74, 2],
      ];
      for (const [px, py, pz, pr, matIdx] of puffs) {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(pr, 1),
          matIdx === 0 ? canopyMatA : matIdx === 1 ? canopyMatB : canopyMatC
        );
        puff.scale.set(1.12, 0.84, 1.08);
        puff.position.set(px, py, pz);
        tg.add(puff);
      }
      tg.traverse((c) => {
        c.userData.skipNormalOutline = true;
      });
      this.group.add(tg);
    }

    // Soft Atmospheric Rain-Mist Veil giving authentic depth separation to the receding avenue behind the UFO!
    const mistVeil = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 20),
      new THREE.MeshBasicMaterial({ color: 0x557594, transparent: true, opacity: 0.12, depthWrite: false })
    );
    mistVeil.rotation.y = -Math.PI / 2;
    mistVeil.position.set(25.2, 6.5, -2.5);
    mistVeil.renderOrder = 3;
    mistVeil.userData.skipNormalOutline = true;
    this.group.add(mistVeil);

    // 3D Layered Exterior Falling Rain Sheets (toggled automatically by Day/Night Cycle — hidden during sunny Morning & Daytime, pouring during Rainy Night!)
    const extRainTex = getExteriorRainCurtainTex();
    const extRainMat = new THREE.MeshBasicMaterial({
      color: 0xcbe4ff,
      map: extRainTex,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const [rx, rz] of [[11.4, 3.0], [17.2, 2.0]]) {
      const rPlane = new THREE.Mesh(new THREE.PlaneGeometry(52, 14), extRainMat);
      rPlane.rotation.y = -Math.PI / 2;
      rPlane.position.set(rx, 5.5, rz);
      rPlane.renderOrder = 9;
      rPlane.userData.skipNormalOutline = true;
      this.group.add(rPlane);
      this.extRainMeshes.push(rPlane);
    }
    const backRainPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 12), extRainMat);
    backRainPlane.position.set(5.0, 5.0, -11.0);
    backRainPlane.renderOrder = 9;
    backRainPlane.userData.skipNormalOutline = true;
    const frontRainPlane = new THREE.Mesh(new THREE.PlaneGeometry(26, 12), extRainMat);
    frontRainPlane.position.set(1.5, 5.0, 17.5);
    frontRainPlane.renderOrder = 9;
    frontRainPlane.userData.skipNormalOutline = true;
    this.group.add(backRainPlane, frontRainPlane);
    this.extRainMeshes.push(backRainPlane, frontRainPlane);

    // Helper: Classic Curved Cast-Iron Gooseneck City Streetlamp with Ornate Lantern & Warm Rain Halo!
    const lampHaloTex = getLampHaloTex();
    const buildStreetLamp = (x: number, z: number, yaw = 0, scale = 1.0) => {
      const lg = new THREE.Group();
      lg.position.set(x, streetY, z);
      lg.rotation.y = yaw;
      lg.scale.setScalar(scale);
      const basePed = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.65, 10), mullionMat);
      basePed.position.y = 0.32;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 3.6, 10), mullionMat);
      post.position.y = 2.1;
      const neckCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 3.85, 0),
        new THREE.Vector3(0, 4.42, -0.18),
        new THREE.Vector3(0, 4.54, -0.78),
        new THREE.Vector3(0, 4.32, -1.16),
      ]);
      const gooseneck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 14, 0.036, 8, false), mullionMat);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 12), mullionMat);
      hood.position.set(0, 4.28, -1.16);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff0c4 }));
      bulb.position.set(0, 4.14, -1.16);
      // Warm atmospheric rain-halo glow sprite around streetlamp!
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: lampHaloTex,
          color: 0xffd690,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.set(0, 4.14, -1.16);
      halo.scale.set(2.35, 2.35, 1);
      halo.renderOrder = 8;
      // Soft Fresnel-dissolved atmospheric rain mist beneath streetlamp (ZERO hard-edged beige triangle cone!)
      const lampMistMat = createVolumetricBeamMat(0xffd288, 0.085);
      const rainCone = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 1.45, 3.9, 20, 1, true), lampMistMat);
      rainCone.position.set(0, 2.08, -1.16);
      rainCone.renderOrder = 6;
      this.animatedShaderMats.push(lampMistMat);
      this.streetLampGlowObjs.push(halo, rainCone);
      lg.add(basePed, post, gooseneck, hood, bulb, halo, rainCone);
      lg.traverse((o) => {
        o.userData.skipNormalOutline = true;
      });
      this.group.add(lg);
    };
    // Hero right-side gooseneck streetlamp + back-street corner lamp + front sidewalk streetlamp!
    buildStreetLamp(17.5, -2.25, 0.16, 0.72);
    buildStreetLamp(6.2, -13.2, Math.PI * 0.45, 0.82);
    buildStreetLamp(5.8, 16.2, -Math.PI * 0.35, 0.78);

    // Sculpted Rain-Wet Vintage Parked Sedan angled in 3/4 view along far curb (angled windshields, recessed wheel arches, chrome mirrors & soft glows!)
    const parkedCar = new THREE.Group();
    parkedCar.position.set(18.0, streetY + 0.02, -3.4);
    parkedCar.rotation.y = 0.36;
    parkedCar.scale.setScalar(0.76);
    const carMat = createStylizedMaterial({
      color: 0x1d2d44,
      metalness: 0.78,
      roughness: 0.14,
      rimColor: 0xa4c8eb,
      rimStrength: 0.42,
    });
    const carGlassMat = createStylizedMaterial({
      color: 0x264464,
      metalness: 0.84,
      roughness: 0.06,
      rimColor: 0xc2e0ff,
      rimStrength: 0.45,
    });
    const tireMat = createStylizedMaterial({ color: 0x0e1014, roughness: 0.92 });
    const wheelWellMat = new THREE.MeshBasicMaterial({ color: 0x080a0e });
    const chromeCarMat = createStylizedMaterial({ color: 0xd0deec, metalness: 0.9, roughness: 0.12 });

    const carShape = new THREE.Shape();
    carShape.moveTo(-1.82, 0.24);
    carShape.lineTo(1.85, 0.24);
    carShape.quadraticCurveTo(1.9, 0.48, 1.78, 0.58);
    carShape.lineTo(1.14, 0.68);
    carShape.quadraticCurveTo(0.84, 1.04, 0.56, 1.1);
    carShape.lineTo(-0.5, 1.12);
    carShape.quadraticCurveTo(-0.92, 1.04, -1.24, 0.74);
    carShape.lineTo(-1.76, 0.64);
    carShape.quadraticCurveTo(-1.88, 0.52, -1.82, 0.24);
    carShape.closePath();
    const carBodyGeo = new THREE.ExtrudeGeometry(carShape, { depth: 1.48, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 });
    carBodyGeo.translate(0, 0, -0.74);
    const carBodyMesh = new THREE.Mesh(carBodyGeo, carMat);
    carBodyMesh.rotation.y = Math.PI / 2;
    parkedCar.add(carBodyMesh);

    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.3, 1.36), carGlassMat);
    sideWin.position.set(0, 0.87, 0.04);
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.44, 0.06), carGlassMat);
    frontWin.position.set(0, 0.88, -0.92);
    frontWin.rotation.x = -0.64;
    const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.42, 0.06), carGlassMat);
    rearWin.position.set(0, 0.88, 0.9);
    rearWin.rotation.x = 0.66;
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.11, 0.14), chromeCarMat);
    bumperF.position.set(0, 0.34, -1.88);
    const bumperR = bumperF.clone();
    bumperR.position.z = 1.88;
    const chromeTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 3.4), chromeCarMat);
    chromeTrimL.position.set(-0.79, 0.52, 0);
    const chromeTrimR = chromeTrimL.clone();
    chromeTrimR.position.x = 0.79;
    const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), chromeCarMat);
    mirrorL.position.set(-0.88, 0.76, -0.64);
    const mirrorR = mirrorL.clone();
    mirrorR.position.x = 0.88;
    parkedCar.add(sideWin, frontWin, rearWin, bumperF, bumperR, chromeTrimL, chromeTrimR, mirrorL, mirrorR);

    for (const [wx, wz] of [[-0.78, -1.12], [0.78, -1.12], [-0.78, 1.12], [0.78, 1.12]]) {
      const well = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.16, 14), wheelWellMat);
      well.rotation.z = Math.PI / 2;
      well.position.set(wx * 0.92, 0.34, wz);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 16), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.32, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12), chromeCarMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, 0.32, wz);
      parkedCar.add(well, wheel, hub);
    }
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff463e });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });
    for (const tx of [-0.54, 0.54]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.06), tailMat);
      tail.position.set(tx, 0.56, 1.9);
      const tailHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: lampHaloTex,
          color: 0xff3b30,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      tailHalo.position.set(tx, 0.56, 1.98);
      tailHalo.scale.set(0.85, 0.65, 1);
      tailHalo.renderOrder = 8;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), headMat);
      head.position.set(tx, 0.52, -1.88);
      const headHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: lampHaloTex,
          color: 0xffe4a0,
          transparent: true,
          opacity: 0.74,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      headHalo.position.set(tx, 0.52, -1.96);
      headHalo.scale.set(1.05, 0.85, 1);
      headHalo.renderOrder = 8;
      parkedCar.add(tail, tailHalo, head, headHalo);
    }
    // Soft golden headlight road glow pool & ruby wet taillight smear beneath sedan
    const headRoadGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 3.6),
      new THREE.MeshBasicMaterial({
        map: lampHaloTex,
        color: 0xffd888,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    headRoadGlow.rotation.x = -Math.PI / 2;
    headRoadGlow.position.set(0, 0.03, -3.2);
    const tailRoadGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 2.2),
      new THREE.MeshBasicMaterial({
        map: lampHaloTex,
        color: 0xff3c34,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    tailRoadGlow.rotation.x = -Math.PI / 2;
    tailRoadGlow.position.set(0, 0.03, 2.5);
    parkedCar.add(headRoadGlow, tailRoadGlow);

    const carShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 4.4),
      new THREE.MeshBasicMaterial({ map: getContactShadowTex(), transparent: true, opacity: 0.88, depthWrite: false })
    );
    carShadow.rotation.x = -Math.PI / 2;
    carShadow.position.set(0, 0.02, 0);
    parkedCar.add(carShadow);
    parkedCar.traverse((o) => {
      o.userData.skipNormalOutline = true;
    });
    this.group.add(parkedCar);

    // Localized Vivid Violet UFO Wet-Street Reflection Puddle directly underneath tractor beam (splashes purple reflection across wet street & sedan!)
    const ufoStreetPuddle = new THREE.Mesh(
      new THREE.PlaneGeometry(9.2, 7.6),
      new THREE.MeshBasicMaterial({
        map: lampHaloTex,
        color: 0xd07cff,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ufoStreetPuddle.rotation.x = -Math.PI / 2;
    ufoStreetPuddle.position.set(18.6, streetY + 0.028, -4.65);
    ufoStreetPuddle.userData.skipNormalOutline = true;
    this.ufoPuddleRef = ufoStreetPuddle;
    this.group.add(ufoStreetPuddle);

    // HERO HOVERING ALIEN SAUCER FRAMED CLEANLY INSIDE RIGHT WINDOW BAY (~18% rainy sky headroom, dramatic 14° pitch tilt & 12 distinct glowing cyan/magenta rim portholes!)
    const streetSaucer = new THREE.Group();
    streetSaucer.position.set(20.6, 5.42, -4.65);
    streetSaucer.scale.setScalar(0.78);
    streetSaucer.rotation.set(0.18, 0.0, 0.24);
    const saucerHullMat = createStylizedMaterial({
      color: 0x161c2e,
      metalness: 0.88,
      roughness: 0.18,
      rimColor: 0x8ea8f0,
      rimStrength: 0.32,
    });
    const saucerPts = [
      new THREE.Vector2(0.01, -0.3),
      new THREE.Vector2(0.92, -0.26),
      new THREE.Vector2(2.02, -0.13),
      new THREE.Vector2(2.68, -0.02),
      new THREE.Vector2(2.54, 0.09),
      new THREE.Vector2(1.78, 0.22),
      new THREE.Vector2(0.98, 0.31),
      new THREE.Vector2(0.01, 0.34),
    ];
    const sHull = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 36), saucerHullMat);
    const sDomeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.065, 8, 32), saucerHullMat);
    sDomeCollar.rotation.x = Math.PI / 2;
    sDomeCollar.position.y = 0.28;
    const sDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.78, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.44),
      createStylizedMaterial({
        color: 0x10283c,
        emissive: 0x24a8c8,
        emissiveIntensity: 0.26,
        metalness: 0.78,
        roughness: 0.08,
        rimColor: 0x9cf0ff,
        rimStrength: 0.55,
      })
    );
    sDome.scale.set(1.0, 0.56, 1.0);
    sDome.position.y = 0.24;
    const domeHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: lampHaloTex,
        color: 0x4ad8f2,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    domeHalo.position.y = 0.48;
    domeHalo.scale.set(2.4, 1.35, 1);
    domeHalo.renderOrder = 7;

    const sRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.42, 0.055, 10, 40),
      new THREE.MeshBasicMaterial({ color: 0xb64eff })
    );
    sRing.rotation.x = Math.PI / 2;
    sRing.position.y = -0.02;
    const rimLightMatCyan = new THREE.MeshBasicMaterial({ color: 0x8efcff });
    const rimLightMatMag = new THREE.MeshBasicMaterial({ color: 0xffa8ff });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const ox = Math.cos(a) * 2.48;
      const oz = Math.sin(a) * 2.48;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8), i % 2 === 0 ? rimLightMatCyan : rimLightMatMag);
      orb.position.set(ox, -0.06, oz);
      streetSaucer.add(orb);
      const orbHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: lampHaloTex,
          color: i % 2 === 0 ? 0x62f4ff : 0xe474ff,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      orbHalo.position.set(ox, -0.07, oz);
      orbHalo.scale.set(0.76, 0.76, 1);
      orbHalo.renderOrder = 7;
      streetSaucer.add(orbHalo);
    }
    const sCore = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.52, 0.14, 18), new THREE.MeshBasicMaterial({ color: 0xe6ffff }));
    sCore.position.y = -0.28;
    const beamEmitterHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: lampHaloTex,
        color: 0xb8f4ff,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    beamEmitterHalo.position.y = -0.4;
    beamEmitterHalo.scale.set(4.0, 2.4, 1);
    beamEmitterHalo.renderOrder = 7;

    // Concept-art luminous cyan-white inner core + sweeping additive violet outer mist cone!
    const beamMatWide = createVolumetricBeamMat(0x9b38f2, 0.26);
    const beamMatMid = createVolumetricBeamMat(0xc478ff, 0.3);
    const beamMatCore = createVolumetricBeamMat(0xd4ffff, 0.34);
    const sBeamWide = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 4.2, 9.6, 28, 1, true), beamMatWide);
    sBeamWide.position.y = -4.95;
    sBeamWide.renderOrder = 5;
    const sBeamOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 2.5, 9.4, 28, 1, true), beamMatMid);
    sBeamOuter.position.y = -4.85;
    sBeamOuter.renderOrder = 6;
    const sBeamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.98, 9.2, 24, 1, true), beamMatCore);
    sBeamCore.position.y = -4.75;
    sBeamCore.renderOrder = 6;
    this.animatedShaderMats.push(beamMatWide, beamMatMid, beamMatCore);
    streetSaucer.add(sHull, sDomeCollar, sDome, domeHalo, sRing, sCore, beamEmitterHalo, sBeamWide, sBeamOuter, sBeamCore);
    streetSaucer.traverse((o) => {
      o.userData.skipNormalOutline = true;
    });
    streetSaucer.visible = this.ufoShouldShow;
    this.streetSaucerRef = streetSaucer;
    this.group.add(streetSaucer);

    // Dynamic Daylight / Rainy Twilight Window Light Rig + Concept-Art Violet UFO Rim Spill!
    const twilightDir = new THREE.DirectionalLight(0x5a96dc, 0.72);
    twilightDir.position.set(10.5, 4.2, -1.2);
    const twilightFill = new THREE.PointLight(0x4e90dc, 9.8, 18.0, 1.32);
    twilightFill.position.set(5.3, 2.6, 1.5);
    const saucerRimFill = new THREE.PointLight(0xba58ff, 13.5, 17.5, 1.35);
    saucerRimFill.position.set(5.6, 2.75, -2.5);
    this.twilightDirRef = twilightDir;
    this.twilightFillRef = twilightFill;
    this.saucerRimFillRef = saucerRimFill;
    this.group.add(twilightDir, twilightFill, saucerRimFill);
    this.lights.push(twilightDir, twilightFill, saucerRimFill);

    // Chalkboard Menu raised cleanly ABOVE the 1.82m Pastry Display Showcase (bottom edge at y = 1.96m — ZERO menu text sliced!)
    const chalkFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.08, 2.86), darkWalnutMat);
    chalkFrame.position.set(-6.52, 2.98, 2.35);
    const chalk = new THREE.Mesh(
      new THREE.PlaneGeometry(2.74, 1.96),
      new THREE.MeshBasicMaterial({ map: ProceduralTextures.bakeryChalkboard() })
    );
    chalk.position.set(-6.47, 2.98, 2.35);
    chalk.rotation.y = Math.PI / 2;
    addBox(-6.34, 4.08, 2.35, 0.24, 0.06, 1.1, brassMat, false);
    const chalkLampGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.025, 0.96),
      new THREE.MeshBasicMaterial({ color: 0xffebb8 })
    );
    chalkLampGlow.position.set(-6.3, 4.04, 2.35);
    chalkLampGlow.userData.skipNormalOutline = true;
    this.group.add(chalkFrame, chalk, chalkLampGlow);

    // =========================================================================
    // HERO PROP #1: ARTICULATED BRICK HEARTH OVEN (-1.58, 0, -5.85 — back-left concept-art framing with rolling speed rack & shelves to its right!)
    // =========================================================================
    this.brickOvenProp = createBrickHearthOven();
    this.brickOvenProp.group.position.set(-1.58, 0, -5.85);
    this.brickOvenProp.group.scale.set(1.02, 1.13, 1.0);
    this.brickOvenProp.group.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh && m.material !== this.brickOvenProp!.emberLightMat) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    this.group.add(this.brickOvenProp.group);
    addRectAOShadow(-1.58, 0.013, -5.85, 3.85, 2.25, 0.92);
    physics.addStaticBox(-1.58, 1.3, -6.0, 3.0, 2.6, 1.7);
    physics.addStaticBox(-1.58, 3.3, -5.42, 0.7, 1.6, 0.7);

    this.ovenLight = new THREE.PointLight(0xff963a, 9.6, 14.5, 1.4);
    this.ovenLight.position.set(-1.58, 1.65, -4.35);
    this.group.add(this.ovenLight);
    this.lights.push(this.ovenLight);

    // Station 1: Galaxy Cookie Dough Prep (Left-front of center island: x = -1.68, z = -0.22 — angled naturally between hands!)
    this.cookieTrayOnCounter = this.createCookieTray(false);
    this.cookieTrayOnCounter.position.set(-1.68, 1.08, -0.2);
    this.cookieTrayOnCounter.scale.setScalar(1.16);
    this.cookieTrayOnCounter.rotation.y = 0.16;
    this.group.add(this.cookieTrayOnCounter);
    this.floatingProps.push(this.cookieTrayOnCounter);

    this.cookieTrayInOven = this.createCookieTray(true);
    this.cookieTrayInOven.position.set(-1.58, 1.25, -5.2);
    this.cookieTrayInOven.visible = false;
    this.group.add(this.cookieTrayInOven);

    // Station 2: Triple-Tier Velvet Cake Turntable (Center of island: x = 0, z = -0.5)
    this.cakeMesh = this.createVelvetCake();
    this.cakeMesh.position.set(0, 1.08, -0.5);
    this.group.add(this.cakeMesh);
    this.floatingProps.push(this.cakeMesh);

    // Station 3: Authentic Dessert-Sized Fluted White Porcelain French Crème Brûlée Ramekins (exact gameplay coords x = 1.75, 2.17, 2.59!) with Glossy Torched Amber Crust & Brass Spoon!
    const bruleeBoard = addBox(2.17, 1.072, -0.48, 1.12, 0.024, 0.46, darkWalnutMat, false);
    this.floatingProps.push(bruleeBoard);
    addContactShadow(2.17, 1.064, -0.48, 1.2, 0.54, 0.82);
    const ramPorcelainMat = createStylizedMaterial({ color: 0xf9f4eb, roughness: 0.16, metalness: 0.06, rimColor: 0xffffff, rimStrength: 0.28 });
    const ramRimMat = createStylizedMaterial({ color: 0xe6dcc9, roughness: 0.2 });
    const bruleeDishes: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const rGrp = new THREE.Group();
      rGrp.position.set(1.75 + i * 0.42, 1.086, -0.48 + (i === 1 ? -0.075 : 0.055));
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.062, 20), ramPorcelainMat);
      dish.position.y = 0.031;
      dish.userData.bruleeIdx = i;
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.093, 0.0085, 8, 20), ramRimMat);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = 0.062;
      for (let f = 0; f < 12; f++) {
        const a = (f / 12) * Math.PI * 2;
        const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.005, 0.05, 5), ramPorcelainMat);
        flute.position.set(Math.cos(a) * 0.088, 0.03, Math.sin(a) * 0.088);
        rGrp.add(flute);
      }
      const custard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.086, 0.086, 0.014, 18),
        createStylizedMaterial({ color: 0xc97626, roughness: 0.14, metalness: 0.08, rimColor: 0xffe09c, rimStrength: 0.28 })
      );
      custard.position.y = 0.057;
      custard.userData.bruleeIdx = i;
      rGrp.add(dish, lip, custard);
      this.group.add(rGrp);
      this.bruleeMeshes.push(custard);
      bruleeDishes.push(dish);
      this.floatingProps.push(rGrp);
    }
    this.bruleeMeshes.push(...bruleeDishes);
    // Delicate antique-brass dessert tasting spoon resting beside the ramekins
    const dessertSpoon = new THREE.Group();
    dessertSpoon.position.set(2.17, 1.089, -0.34);
    dessertSpoon.rotation.y = 0.18;
    const dsHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0055, 0.16, 8), brassMat);
    dsHandle.rotation.z = Math.PI / 2;
    const dsBowl = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), brassMat);
    dsBowl.scale.set(1.35, 0.28, 0.88);
    dsBowl.position.set(0.095, 0, 0);
    dessertSpoon.add(dsHandle, dsBowl);
    this.group.add(dessertSpoon);

    // =========================================================================
    // HERO PROP #2: CHERRY-RED STAND MIXER ON LEFT WALL COUNTER (-5.75, 1.06, -4.3)
    // =========================================================================
    addBox(-5.75, 0.05, -4.3, 1.28, 0.1, 2.08, toeKickMat, false);
    addBox(-5.75, 0.53, -4.3, 1.4, 0.86, 2.2, baseCabinetMat, false);
    physics.addStaticBox(-5.75, 0.48, -4.3, 1.4, 0.96, 2.2);
    addBox(-5.75, 1.0, -4.3, 1.52, 0.1, 2.32, woodMat, true);
    addRectAOShadow(-5.75, 0.013, -4.3, 1.9, 2.65, 0.9);
    this.standMixerProp = createStandMixer(false);
    this.standMixerProp.group.position.set(-5.6, 1.06, -4.15);
    this.standMixerProp.group.rotation.y = 0.55;
    this.group.add(this.standMixerProp.group);
    this.floatingProps.push(this.standMixerProp.group);

    // Rich Baker's Corner Counter Props between Red Stand Mixer & Recipe Book (flour canister, stacked steel prep bowls, maple cutting board + butter & copper saucepan!)
    const flourCanister = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.11, 0.26, 16), ceramicPlateMat);
    flourCanister.position.set(-5.65, 1.18, -5.05);
    const canLid = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.035, 16), rollingPinMat);
    canLid.position.y = 0.145;
    const canKnob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), rollingPinMat);
    canKnob.position.y = 0.175;
    flourCanister.add(canLid, canKnob);
    const stackedBowl1 = new THREE.Mesh(bowlGeo, bowlChromeMat);
    stackedBowl1.scale.setScalar(0.68);
    stackedBowl1.position.set(-5.25, 1.055, -5.68);
    const stackedBowl2 = new THREE.Mesh(bowlGeo, bowlChromeMat);
    stackedBowl2.scale.setScalar(0.56);
    stackedBowl2.position.set(-5.25, 1.105, -5.68);
    const sideCopper = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.125, 0.14, 16), copperPotMat);
    sideCopper.position.set(-3.88, 1.12, -5.85);
    const sideCopH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.028), brassMat);
    sideCopH.position.set(0.18, 0.04, 0.06);
    sideCopH.rotation.y = 0.35;
    sideCopper.add(sideCopH);
    const butterBoard = addBox(-5.6, 1.068, -3.38, 0.36, 0.026, 0.44, rollingPinMat, false);
    const butterStick = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.16), createStylizedMaterial({ color: 0xf7e5a0, roughness: 0.4 }));
    butterStick.position.set(-5.58, 1.105, -3.36);
    butterStick.rotation.y = 0.22;
    this.group.add(flourCanister, stackedBowl1, stackedBowl2, sideCopper, butterBoard, butterStick);

    // =========================================================================
    // HERO PROP #3: GRANDMOTHER'S OPEN RECIPE BOOK ON WOODEN BOOKSTAND (-4.5, 1.06, -5.85) — cozy authentic Earth bakery!
    // =========================================================================
    addBox(-4.5, 0.05, -5.85, 1.58, 0.1, 1.04, toeKickMat, false);
    addBox(-4.5, 0.53, -5.85, 1.7, 0.86, 1.15, baseCabinetMat, false);
    physics.addStaticBox(-4.5, 0.48, -5.85, 1.7, 0.96, 1.15);
    addBox(-4.5, 1.0, -5.85, 1.8, 0.1, 1.25, woodMat, true);
    addRectAOShadow(-4.5, 0.013, -5.85, 2.2, 1.55, 0.9);
    this.recipePedestalProp = createRecipePedestal(0, 0xffc86b);
    this.recipePedestalProp.group.visible = false;
    this.group.add(this.recipePedestalProp.group);
    // Warm handcrafted wooden cookbook stand & open parchment recipe book (floats during abduction!)
    const bookStand = new THREE.Group();
    bookStand.position.set(-4.5, 1.06, -5.85);
    bookStand.rotation.y = 0.35;
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.32), darkWalnutMat);
    const standBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.03), darkWalnutMat);
    standBack.position.set(0, 0.16, -0.06);
    standBack.rotation.x = -0.38;
    const coverMat = createStylizedMaterial({ color: 0x6b2620, roughness: 0.72, rimColor: 0xffd284 });
    const pageMat = createStylizedMaterial({ color: 0xf4e8ce, roughness: 0.85, rimColor: 0xfff8e6 });
    const bookCover = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.03), coverMat);
    bookCover.position.set(0, 0.17, -0.03);
    bookCover.rotation.x = -0.38;
    const pageL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.27, 0.025), pageMat);
    pageL.position.set(-0.1, 0.175, -0.005);
    pageL.rotation.set(-0.38, 0.12, 0);
    const pageR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.27, 0.025), pageMat);
    pageR.position.set(0.1, 0.175, -0.005);
    pageR.rotation.set(-0.38, -0.12, 0);
    bookStand.add(standBase, standBack, bookCover, pageL, pageR);
    this.group.add(bookStand);
    this.floatingProps.push(bookStand);

    // =========================================================================
    // THIRD-PERSON HUMAN CHEF AVATAR (Shadows + Mirror Reflection)
    // =========================================================================
    this.chefAvatar = ModelFactory.createChefBodyModel();
    this.chefAvatar.headGroup.visible = false;
    this.chefAvatar.group.visible = false;
    this.group.add(this.chefAvatar.group);

    // Smooth 48-Segment Vintage Spun-Brass Barn-Dome Hanging Pendant Lamps (FrontSide concave inner dome blocks ceiling-beam outline bleed 100% + radial warm incandescent glow!)
    const domePts = [
      new THREE.Vector2(0.455, 0.005),
      new THREE.Vector2(0.475, 0.0),
      new THREE.Vector2(0.46, 0.025),
      new THREE.Vector2(0.39, 0.1),
      new THREE.Vector2(0.28, 0.2),
      new THREE.Vector2(0.14, 0.27),
      new THREE.Vector2(0.082, 0.31),
      new THREE.Vector2(0.075, 0.4),
      new THREE.Vector2(0.04, 0.42),
    ];
    const domeGeo = new THREE.LatheGeometry(domePts, 48);
    // Reversed top-to-bottom profile = true FrontSide inward-facing normals (rendered by PostProcessing MeshNormalMaterial so ceiling beams NEVER bleed through as black lines!)
    const innerDomePts = [
      new THREE.Vector2(0.001, 0.265),
      new THREE.Vector2(0.13, 0.252),
      new THREE.Vector2(0.265, 0.188),
      new THREE.Vector2(0.375, 0.095),
      new THREE.Vector2(0.448, 0.014),
    ];
    const smoothInnerGeo = new THREE.LatheGeometry(innerDomePts, 48);
    const edisonBulbPts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.045, 0.012),
      new THREE.Vector2(0.074, 0.048),
      new THREE.Vector2(0.078, 0.092),
      new THREE.Vector2(0.056, 0.132),
      new THREE.Vector2(0.036, 0.165),
      new THREE.Vector2(0.032, 0.195),
    ];
    const edisonBulbGeo = new THREE.LatheGeometry(edisonBulbPts, 24);
    const spunBrassTex = getSpunBrassTex();
    const outerBrassMat = createStylizedMaterial({
      color: 0xffffff,
      map: spunBrassTex,
      emissive: 0xa8823c,
      emissiveIntensity: 0.36,
      metalness: 0.32,
      roughness: 0.34,
      rimColor: 0xd9bd7a,
      rimStrength: 0.18,
      side: THREE.FrontSide,
    });
    outerBrassMat.emissiveMap = spunBrassTex;
    outerBrassMat.envMapIntensity = 0.28;
    const innerGlowShadeMat = new THREE.MeshBasicMaterial({
      map: getPendantGlowTex(),
      side: THREE.FrontSide,
    });
    // 6 Visual Brass Barn-Dome Hanging Pendants (Kitchen + Service Showcase + Front Café), consolidated to 4 PointLights for peak GPU speed!
    const bulbPositions: [number, number, number, boolean][] = [
      [-1.75, 3.28, -2.55, true],
      [-3.1, 3.46, -4.35, true],
      [3.6, 3.65, 2.2, false],
      [-2.85, 3.38, 4.35, true], // Offset slightly right so pendant never blocks "YUM YUM'S" on the left-wall chalkboard in 03!
      [2.6, 3.45, 8.85, true], // Warm Front Café Bistro Dining Hall pendant light!
      [-3.2, 3.45, 9.45, false], // Matching left-side front café pendant fixture
    ];
    for (const [lx, ly, lz, hasPointLight] of bulbPositions) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.35, 10), mullionMat);
      rod.position.set(lx, ly + 0.85, lz);
      const lamp = new THREE.Mesh(domeGeo, outerBrassMat);
      lamp.position.set(lx, ly, lz);
      const lampInner = new THREE.Mesh(smoothInnerGeo, innerGlowShadeMat);
      lampInner.position.set(lx, ly, lz);
      const bulb = new THREE.Mesh(edisonBulbGeo, new THREE.MeshBasicMaterial({ color: 0xffdf80 }));
      bulb.position.set(lx, ly - 0.008, lz);
      const filamentCore = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffec }));
      filamentCore.position.set(lx, ly + 0.068, lz);
      filamentCore.userData.skipNormalOutline = true;
      const pendantHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: lampHaloTex,
          color: 0xffcb66,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      // Positioned cleanly BELOW the opaque brass dome rim so orange glow NEVER bleeds through top of metal shade!
      pendantHalo.position.set(lx, ly - 0.16, lz);
      pendantHalo.scale.set(1.02, 0.88, 1);
      pendantHalo.renderOrder = 6;
      pendantHalo.userData.skipNormalOutline = true;
      this.pendantHalos.push(pendantHalo);
      this.mirrorHiddenObjs.push(pendantHalo);
      const cone = ModelFactory.createVolumetricShaft(0.24, 1.18, 2.1, 0xefc87e, 0.022);
      cone.position.set(lx, ly - 1.0, lz);
      cone.userData.skipNormalOutline = true;
      this.mirrorHiddenObjs.push(cone);
      if (cone.userData.animatedShaderMat) this.animatedShaderMats.push(cone.userData.animatedShaderMat);
      this.group.add(rod, lamp, lampInner, bulb, filamentCore, pendantHalo, cone);
      if (hasPointLight) {
        const pt = new THREE.PointLight(0xe8be7c, 5.2, 13.5, 1.65);
        pt.position.set(lx, ly - 0.28, lz);
        this.group.add(pt);
        this.warmLights.push(pt);
        this.lights.push(pt);
      }
    }

    // Dynamic Daylight / Stormy Night Lighting Rig (configured immediately via setTimeOfDay!)
    const hemi = new THREE.HemisphereLight(0xa68666, 0x170d0a, 0.14);
    this.hemiLightRef = hemi;
    this.group.add(hemi);
    this.lights.push(hemi);

    const sun = new THREE.DirectionalLight(0xffb668, 0.62);
    sun.position.set(-4.2, 7.2, -2.8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1.0;
    sun.shadow.camera.far = 32.0;
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 15;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3.5;
    this.sunLightRef = sun;
    this.group.add(sun);
    this.lights.push(sun);

    this.setTimeOfDay(this.timeOfDay, true);

    // Hidden Abduction Saucer & Tractor Beams (activated after Batch 3!)
    this.buildAbductionAssets();

    // Register Interactive Baking Stations
    if (devRange) {
      this.buildDevWeaponArmory(physics);
      this.optimizeStaticBakeryMeshes();
      scene.add(this.group);
      this.callbacks.onSubtitle(
        'DEV ARMORY',
        'Peaceful Bakery Testing Range — zero aliens! Walk up to any glowing weapon stand [E] to pick up & test all 11 weapons, or hit the gold stand to unlock everything at once.',
        6.5
      );
      this.callbacks.onObjective(
        'DEV ARMORY: Walk up to any weapon stand [E] • Test Fire, ADS, Reload & Targets!',
        new THREE.Vector3(-0.7, 1.45, 0.22),
        'ALL 11 WEAPONS'
      );
    } else {
      this.interactables.push(
        {
          id: 'bake_cookies_prep',
          label: 'Scoop Galaxy Chocolate Chip Cookies',
          position: new THREE.Vector3(-2.1, 1.15, -0.5),
          radius: 2.5,
          active: true,
          onInteract: () => this.handleCookieMix(),
        },
        {
          id: 'bake_cookies_oven',
          label: 'Slide Cookies into Brick Oven',
          position: new THREE.Vector3(-1.58, 1.25, -4.8),
          radius: 3.1,
          active: false,
          onInteract: () => this.handleCookieOven(),
        },
        {
          id: 'bake_cake_start',
          label: 'Grab Piping Bag & Frost Velvet Cake',
          position: new THREE.Vector3(0, 1.35, -0.5),
          radius: 2.6,
          active: false,
          onInteract: () => this.handleCakeStart(),
        },
        {
          id: 'bake_brulee_start',
          label: 'Grab Crème Brûlée Torch & Caramelize',
          position: new THREE.Vector3(2.1, 1.2, -0.5),
          radius: 2.6,
          active: false,
          onInteract: () => this.handleBruleeStart(),
        },
        // PART 2: FRONT STOREFRONT CUSTOMER SERVICE INTERACTABLES
        {
          id: 'open_shop_bell',
          label: 'Ring Service Bell & Open Front Doors',
          position: new THREE.Vector3(-1.05, 1.25, 4.4),
          radius: 3.0,
          active: false,
          onInteract: () => this.handleOpenShop(),
        },
        {
          id: 'serve_take_order',
          label: 'Take Customer Order at Counter',
          position: new THREE.Vector3(-1.05, 1.25, 4.4),
          radius: 3.2,
          active: false,
          onInteract: () => this.handleTakeOrder(),
        },
        {
          id: 'serve_pack_pastry',
          label: 'Box Fresh Pastry from Display Case',
          position: new THREE.Vector3(-3.8, 1.25, 3.65),
          radius: 3.1,
          active: false,
          onInteract: () => this.handlePackPastry(),
        },
        {
          id: 'serve_hand_order',
          label: 'Hand Pastry Box to Customer',
          position: new THREE.Vector3(-1.05, 1.25, 4.4),
          radius: 3.2,
          active: false,
          onInteract: () => this.handleHandOrder(),
        },
        // PART 3: NIGHTTIME CLEANUP INTERACTABLES
        {
          id: 'cleanup_lock_door',
          label: 'Flip Sign to CLOSED & Lock Front Doors',
          position: new THREE.Vector3(1.8, 1.35, 12.45),
          radius: 3.2,
          active: false,
          onInteract: () => this.handleCleanupLockDoor(),
        },
        {
          id: 'cleanup_wipe_tables',
          label: 'Wipe Down Café Bistro Tables',
          position: new THREE.Vector3(3.65, 1.1, 7.6),
          radius: 3.4,
          active: false,
          onInteract: () => this.handleCleanupWipeTables(),
        },
        {
          id: 'cleanup_clean_kitchen',
          label: 'Wipe Prep Island & Secure Recipe Book',
          position: new THREE.Vector3(0.0, 1.2, -0.5),
          radius: 3.2,
          active: false,
          onInteract: () => this.handleCleanupCleanKitchen(),
        }
      );

      this.optimizeStaticBakeryMeshes();
      scene.add(this.group);

      this.callbacks.onZoneChange?.("PART 1 • 6:00 AM MORNING PREP");
      this.callbacks.onSubtitle(
        'CHEF',
        '6:00 AM sunrise at Yum Yum’s! Let’s bake three fresh batches in the kitchen before opening the storefront to customers.',
        5.5
      );
      this.callbacks.onObjective(
        'Morning Prep 1/3: Scoop Galaxy Cookies at the prep island [E]',
        new THREE.Vector3(-2.1, 1.5, -0.5),
        'COOKIE DOUGH'
      );
    }
  }

  private buildDevWeaponArmory(physics: PhysicsWorld): void {
    const standMat = createStylizedMaterial({ color: 0x26293a, metalness: 0.45, roughness: 0.32, rimColor: 0x7a90a8 });
    const brassRingMat = createStylizedMaterial({ color: 0xdca84e, metalness: 0.55, roughness: 0.25 });
    const rackWoodMat = createStylizedMaterial({ color: 0x7c4e28, roughness: 0.58, rimColor: 0xe6b576, rimStrength: 0.14 });

    // Dedicated East Armory Display Table so East-side weapon stands sit solidly grounded on wood!
    const eastTableBase = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.96, 4.2), standMat);
    eastTableBase.position.set(4.85, 0.48, -0.5);
    const eastTableTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 4.4), rackWoodMat);
    eastTableTop.position.set(4.85, 1.01, -0.5);
    addInkOutline(eastTableTop, 1.02);
    this.group.add(eastTableBase, eastTableTop);
    physics.addStaticBox(4.85, 0.53, -0.5, 0.96, 1.06, 4.4);

    // Arrange all 11 weapons cleanly on grounded Prep Island, West Range & East Armory Table!
    const weaponPlacements: [WeaponId, number, number, number][] = [
      // Prep Island (5 primary classics right in front of you! z = -1.12 behind cake/cookies)
      ['knife', -2.25, 1.06, -1.05],
      ['frosting', -1.12, 1.06, -1.05],
      ['torch', 0.0, 1.06, -1.05],
      ['shotgun', 1.12, 1.06, -1.05],
      ['waffle', 2.25, 1.06, -1.05],
      // West Stainless Range Counter (x = -5.55, y = 1.02)
      ['steam', -5.55, 1.02, -2.45],
      ['boomerang', -5.55, 1.02, -1.7],
      ['mixer', -5.55, 1.02, -0.95],
      // East Armory Table (x = 4.85, y = 1.06)
      ['cookie', 4.85, 1.06, -1.9],
      ['siphon', 4.85, 1.06, -0.5],
      ['rollingpin', 4.85, 1.06, 0.9],
    ];

    weaponPlacements.forEach(([weaponId, x, y, z], idx) => {
      const spec = WEAPON_SPECS[weaponId];
      const accent = spec.color;

      const plinth = new THREE.Group();
      plinth.position.set(x, y, z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.07, 14), standMat);
      base.position.y = 0.035;
      addInkOutline(base, 1.04);

      const glowRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.018, 8, 20),
        new THREE.MeshBasicMaterial({ color: accent })
      );
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.y = 0.075;

      const spinner = new THREE.Group();
      spinner.position.y = 0.32;
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        createStylizedMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.62, rimColor: 0xffffff })
      );
      addInkOutline(crystal, 1.06);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.19, 0.016, 8, 16),
        new THREE.MeshBasicMaterial({ color: accent })
      );
      halo.rotation.x = Math.PI * 0.35;
      spinner.add(crystal, halo);
      plinth.add(base, glowRing, spinner);
      this.group.add(plinth);
      this.devPedestalSpinners.push({ obj: spinner, baseY: 0.32, phase: idx * 0.65 });

      this.interactables.push({
        id: `dev_weapon_${weaponId}`,
        label: `Pick Up ${spec.name} [${spec.keyLabel}]`,
        position: new THREE.Vector3(x, y + 0.28, z),
        radius: 2.35,
        active: true,
        onInteract: () => {
          this.callbacks.onDevPickupWeapon?.(weaponId);
        },
      });
    });

    // Utility Station 1: GRAB ALL 11 WEAPONS (front-left of prep island)
    const allPlinth = new THREE.Group();
    allPlinth.position.set(-0.7, 1.06, 0.22);
    const allBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16), brassRingMat);
    allBase.position.y = 0.04;
    addInkOutline(allBase, 1.04);
    const allSpinner = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.16, 0),
      createStylizedMaterial({ color: 0xffae2b, emissive: 0xffae2b, emissiveIntensity: 0.72, rimColor: 0xffffff })
    );
    allSpinner.position.y = 0.36;
    addInkOutline(allSpinner, 1.06);
    allPlinth.add(allBase, allSpinner);
    this.group.add(allPlinth);
    this.devPedestalSpinners.push({ obj: allSpinner, baseY: 0.36, phase: 0 });
    this.interactables.push({
      id: 'dev_unlock_all',
      label: 'Unlock ALL 11 Weapons (1-9/0/- or SWAP)',
      position: new THREE.Vector3(-0.7, 1.36, 0.22),
      radius: 2.5,
      active: true,
      onInteract: () => {
        this.callbacks.onDevUnlockAll?.();
      },
    });

    // Utility Station 2: BARE CHEF HANDS (front-right of prep island)
    const barePlinth = new THREE.Group();
    barePlinth.position.set(0.7, 1.06, 0.22);
    const bareBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.07, 14), standMat);
    bareBase.position.y = 0.035;
    addInkOutline(bareBase, 1.04);
    const bareSpinner = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.13, 0),
      createStylizedMaterial({ color: 0xfff0dc, emissive: 0x2cf4e6, emissiveIntensity: 0.45, rimColor: 0xffffff })
    );
    bareSpinner.position.y = 0.32;
    addInkOutline(bareSpinner, 1.06);
    barePlinth.add(bareBase, bareSpinner);
    this.group.add(barePlinth);
    this.devPedestalSpinners.push({ obj: bareSpinner, baseY: 0.32, phase: 2.1 });
    this.interactables.push({
      id: 'dev_bare_hands',
      label: 'Holster Weapons (Test Bare Chef Hands)',
      position: new THREE.Vector3(0.7, 1.36, 0.22),
      radius: 2.5,
      active: true,
      onInteract: () => {
        this.callbacks.onDevEquipBareHands?.();
      },
    });

    // 3 Harmless Non-Hostile Cardboard Bullseye Practice Targets (never move or attack — pure shooting fun!)
    const targetCoords: [number, number, number][] = [
      [-3.3, 0, -4.35],
      [2.6, 0, -4.35],
      [4.9, 0, -4.15],
    ];
    const postMat = createStylizedMaterial({ color: 0x6b472b, roughness: 0.72 });
    const outerTargetMat = createStylizedMaterial({ color: 0xfff3de, roughness: 0.55 });
    const midTargetMat = createStylizedMaterial({ color: 0xff3b5c, roughness: 0.48 });
    const bullTargetMat = createStylizedMaterial({
      color: 0x2cf4e6,
      emissive: 0x2cf4e6,
      emissiveIntensity: 0.42,
      roughness: 0.35,
    });

    targetCoords.forEach(([tx, ty, tz], idx) => {
      const tg = new THREE.Group();
      tg.position.set(tx, ty, tz);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 12), postMat);
      foot.position.y = 0.04;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.35, 10), postMat);
      post.position.y = 0.72;

      const board = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.07, 20), outerTargetMat);
      board.rotation.x = Math.PI / 2;
      board.position.set(0, 1.48, 0);
      addInkOutline(board, 1.04);
      board.userData.devTargetIdx = idx;

      const ringMid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 18), midTargetMat);
      ringMid.rotation.x = Math.PI / 2;
      ringMid.position.set(0, 1.48, 0.005);
      ringMid.userData.devTargetIdx = idx;

      const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 14), bullTargetMat);
      bull.rotation.x = Math.PI / 2;
      bull.position.set(0, 1.48, 0.01);
      bull.userData.devTargetIdx = idx;

      tg.add(foot, post, board, ringMid, bull);
      this.group.add(tg);
      this.devTargetMeshes.push(board, ringMid, bull);
      this.devTargetRigs.push({ group: tg, hitWobble: 0, pos: new THREE.Vector3(tx, 1.48, tz) });
    });
  }

  public onDevTargetHit(idx: number): THREE.Vector3 | null {
    const rig = this.devTargetRigs[idx];
    if (!rig) return null;
    rig.hitWobble = 1.0;
    return rig.pos.clone();
  }

  public queryDevTargetsInRadius(center: THREE.Vector3, radius: number): THREE.Vector3[] {
    return this.queryDevTargetHitsInRadius(center, radius).map((h) => h.pos);
  }

  public queryDevTargetHitsInRadius(
    center: THREE.Vector3,
    radius: number
  ): Array<{ idx: number; pos: THREE.Vector3 }> {
    const hits: Array<{ idx: number; pos: THREE.Vector3 }> = [];
    for (let i = 0; i < this.devTargetRigs.length; i++) {
      const rig = this.devTargetRigs[i];
      if (rig.pos.distanceTo(center) <= radius + 0.55) {
        rig.hitWobble = 1.0;
        hits.push({ idx: i, pos: rig.pos.clone() });
      }
    }
    return hits;
  }

  private createCookieTray(baked: boolean): THREE.Group {
    const g = new THREE.Group();
    // Concept-matched criss-cross stainless wire cooling rack with corner feet!
    const wireMat = createStylizedMaterial({ color: 0x8e99a8, metalness: 0.84, roughness: 0.26, rimColor: 0xe6f0fa });
    const frameW = 0.94;
    const frameD = 0.68;
    // Outer wire perimeter
    for (const fz of [-frameD / 2, frameD / 2]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, frameW, 8), wireMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 0.032, fz);
      g.add(bar);
    }
    for (const fx of [-frameW / 2, frameW / 2]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, frameD, 8), wireMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(fx, 0.032, 0);
      g.add(bar);
    }
    // Criss-cross wire grid bars
    for (let i = -4; i <= 4; i++) {
      const wBar = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, frameD, 6), wireMat);
      wBar.rotation.x = Math.PI / 2;
      wBar.position.set(i * 0.105, 0.03, 0);
      g.add(wBar);
    }
    for (let j = -2; j <= 2; j++) {
      const lBar = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, frameW, 6), wireMat);
      lBar.rotation.z = Math.PI / 2;
      lBar.position.set(0, 0.026, j * 0.13);
      g.add(lBar);
    }
    // 4 tiny wire rack feet
    for (const [fx, fz] of [[-0.42, -0.3], [0.42, -0.3], [-0.42, 0.3], [0.42, 0.3]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6), wireMat);
      foot.position.set(fx, 0.015, fz);
      g.add(foot);
    }

    const doughMat = createStylizedMaterial({
      color: baked ? 0xb47338 : 0xc68948,
      emissive: baked ? 0x562506 : 0x000000,
      emissiveIntensity: baked ? 0.24 : 0,
      roughness: 0.82,
      rimColor: 0xebd09a,
      rimStrength: 0.14,
    });
    const toastedEdgeMat = createStylizedMaterial({
      color: 0x8e5222,
      roughness: 0.86,
      rimColor: 0xdca86c,
      rimStrength: 0.1,
    });
    const chipMat = createStylizedMaterial({ color: 0x26120c, roughness: 0.26, metalness: 0.08 });

    // 9 Flatter Crinkly Artisanal Golden-Brown Chocolate-Chunk Cookies (varied organic shape & melted flush chunks — NEVER puffy orange domes!)
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const ckGrp = new THREE.Group();
        const jx = ((r * 3 + c) % 2 === 0 ? 1 : -1) * 0.012;
        const jz = ((r + c) % 2 === 0 ? 1 : -1) * 0.01;
        ckGrp.position.set(-0.28 + c * 0.28 + jx, 0.044, -0.2 + r * 0.2 + jz);
        ckGrp.rotation.y = (r * 3 + c) * 0.85;
        const rimDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.112, 0.016, 14), toastedEdgeMat);
        rimDisk.position.y = 0.008;
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 8), doughMat);
        crown.scale.set(1.02, 0.22, 0.98);
        crown.position.y = 0.016;
        addInkOutline(rimDisk, 1.04);
        ckGrp.add(rimDisk, crown);
        for (const [cx, cz, cr] of [
          [-0.048, -0.022, 0.014],
          [0.042, -0.036, 0.012],
          [0.008, 0.012, 0.016],
          [-0.032, 0.044, 0.013],
          [0.052, 0.028, 0.011],
          [-0.008, -0.052, 0.01],
        ]) {
          const chip = new THREE.Mesh(new THREE.SphereGeometry(cr * 1.05, 8, 6), chipMat);
          chip.scale.set(1.18, 0.46, 1.06);
          chip.position.set(cx, 0.031, cz);
          chip.rotation.y = cx * 12;
          ckGrp.add(chip);
        }
        g.add(ckGrp);
      }
    }
    return g;
  }

  private createVelvetCake(): THREE.Group {
    const g = new THREE.Group();
    // Concept-matched sculpted glossy white porcelain cake pedestal (LatheGeometry!)
    const porcelainMat = createStylizedMaterial({
      color: 0xf7f3ec,
      roughness: 0.14,
      metalness: 0.08,
      rimColor: 0xfff2d6,
      rimStrength: 0.28,
    });
    const standPts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.17, 0),
      new THREE.Vector2(0.15, 0.035),
      new THREE.Vector2(0.055, 0.065),
      new THREE.Vector2(0.045, 0.145),
      new THREE.Vector2(0.075, 0.175),
      new THREE.Vector2(0.41, 0.205),
      new THREE.Vector2(0.43, 0.235),
      new THREE.Vector2(0.39, 0.24),
      new THREE.Vector2(0.001, 0.235),
    ];
    const stand = new THREE.Mesh(new THREE.LatheGeometry(standPts, 24), porcelainMat);
    addInkOutline(stand, 1.025);
    g.add(stand);

    // Concept-matched luminous pastel rose-pink matte buttercream 2-tier cake with continuous touching scalloped swags & rosette knots!
    const pinkFrostingMat = createStylizedMaterial({
      color: 0xf599b8,
      roughness: 0.56,
      rimColor: 0xffebf2,
      rimStrength: 0.16,
      halftoneStrength: 0.04,
      sssColor: 0xe884a4,
      sssStrength: 0.16,
    });
    const trimFrostingMat = createStylizedMaterial({
      color: 0xffc4d8,
      roughness: 0.5,
      rimColor: 0xffffff,
      rimStrength: 0.14,
      halftoneStrength: 0.03,
      sssColor: 0xf2a6bf,
      sssStrength: 0.14,
    });

    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.355, 0.24, 28), pinkFrostingMat);
    tier1.position.y = 0.355;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.245, 0.2, 24), pinkFrostingMat);
    tier2.position.y = 0.575;
    g.add(tier1, tier2);

    // Plush piped buttercream pearl shell borders around base & top rims of Tier 1 & Tier 2
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const bead1 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 7), trimFrostingMat);
      bead1.scale.set(1.2, 0.9, 1.2);
      bead1.position.set(Math.cos(a) * 0.354, 0.255, Math.sin(a) * 0.354);
      const top1 = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 7), trimFrostingMat);
      top1.scale.set(1.16, 0.95, 1.16);
      top1.position.set(Math.cos(a) * 0.335, 0.484, Math.sin(a) * 0.335);
      g.add(bead1, top1);
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const bead2 = new THREE.Mesh(new THREE.SphereGeometry(0.027, 8, 7), trimFrostingMat);
      bead2.scale.set(1.16, 0.9, 1.16);
      bead2.position.set(Math.cos(a) * 0.244, 0.492, Math.sin(a) * 0.244);
      const top2 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 7), trimFrostingMat);
      top2.scale.set(1.14, 1.08, 1.14);
      top2.position.set(Math.cos(a) * 0.222, 0.688, Math.sin(a) * 0.222);
      g.add(bead2, top2);
    }
    // Continuous touching buttercream scalloped garlands with piped rosette knots at EVERY meeting point!
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const swag1 = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.015, 7, 14, Math.PI), trimFrostingMat);
      swag1.position.set(Math.cos(a) * 0.352, 0.436, Math.sin(a) * 0.352);
      swag1.rotation.y = -a + Math.PI / 2;
      swag1.rotation.z = Math.PI;
      swag1.userData.skipNormalOutline = true;
      const ka = ((i + 0.5) / 10) * Math.PI * 2;
      const knot1 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 7), trimFrostingMat);
      knot1.position.set(Math.cos(ka) * 0.358, 0.436, Math.sin(ka) * 0.358);
      g.add(swag1, knot1);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const swag2 = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.013, 7, 14, Math.PI), trimFrostingMat);
      swag2.position.set(Math.cos(a) * 0.242, 0.634, Math.sin(a) * 0.242);
      swag2.rotation.y = -a + Math.PI / 2;
      swag2.rotation.z = Math.PI;
      swag2.userData.skipNormalOutline = true;
      const ka = ((i + 0.5) / 8) * Math.PI * 2;
      const knot2 = new THREE.Mesh(new THREE.SphereGeometry(0.02, 7, 7), trimFrostingMat);
      knot2.position.set(Math.cos(ka) * 0.248, 0.634, Math.sin(ka) * 0.248);
      g.add(swag2, knot2);
    }

    g.userData.isBakeryCake = true;
    return g;
  }

  private buildAbductionAssets(): void {
    // Giant alien tractor beam shafts crashing down through the skylight
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x3ef3ff,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    });
    const centerBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.6, 10, 18, 1, true), beamMat);
    centerBeam.position.set(0, 4.2, -0.5);
    centerBeam.visible = false;
    this.group.add(centerBeam);
    this.tractorBeams.push(centerBeam);

    // Alien Saucer hovering above skylight
    this.saucerGroup = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 6.2, 1.3, 24),
      createStylizedMaterial({ color: 0x26294a, emissive: 0x7b4dff, emissiveIntensity: 0.6, rimColor: 0x2cf4e6 })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.8, 0.22, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x7dff5b })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.4;
    this.saucerGroup.add(disc, ring);
    this.saucerGroup.position.set(0, 9.5, -0.5);
    this.saucerGroup.visible = false;
    this.group.add(this.saucerGroup);

    // Creepy-funny alien silhouettes pressing faces against the NEW front entrance glass & right window!
    const peekSpots: [number, number, number, number][] = [
      [-1.7, 1.9, 13.85, Math.PI],
      [1.8, 1.9, 13.85, Math.PI],
      [7.15, 1.9, 1.5, -Math.PI / 2],
    ];
    for (const [sx, sy, sz, rotY] of peekSpots) {
      const ag = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 0.85, 6, 12),
        createStylizedMaterial({ color: 0x1e3832, emissive: 0x2cf4e6, emissiveIntensity: 0.25 })
      );
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: 0x7dff5b }));
      eyeL.position.set(-0.11, 0.42, 0.28);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.11;
      ag.add(body, eyeL, eyeR);
      ag.position.set(sx, sy, sz);
      ag.rotation.y = rotY;
      ag.visible = false;
      this.group.add(ag);
      this.alienSilhouettes.push(ag);
    }
  }

  private optimizeStaticBakeryMeshes(): void {
    if (this.bakeryMirror) {
      wrapSmartReflector(this.bakeryMirror, 2, 1);
    }
    const excludeRoots: (THREE.Object3D | null | undefined)[] = [
      this.cakeMesh,
      ...this.bruleeMeshes,
      ...this.devTargetMeshes,
      ...this.devTargetRigs.map((r) => r.group),
      ...this.devPedestalSpinners.map((s) => s.obj),
      this.bakeryMirror,
      ...this.tractorBeams,
      ...this.floatingProps,
      ...this.alienSilhouettes,
      this.saucerGroup,
      this.cookieTrayOnCounter,
      this.cookieTrayInOven,
      ...this.daySunbeamMeshes,
      ...this.pendantHalos,
      ...this.mirrorHiddenObjs,
      ...this.extRainMeshes,
      this.streetSaucerRef,
      this.ufoPuddleRef,
      ...this.streetLampGlowObjs,
      this.frontCafeRig?.serviceBellMesh,
      this.frontCafeRig?.openClosedSignPivot,
      ...(this.frontCafeRig?.tableMessMeshes ?? []),
      ...this.customers.map((c) => c.group),
      // Exclude ONLY animated sub-pivots of StandMixer, BrickHearthOven & RecipePedestal so all ~110 static bricks/base/logs merge!
      this.standMixerProp?.headPivot,
      this.standMixerProp?.whiskPivot,
      this.brickOvenProp?.doorPivot,
      this.recipePedestalProp?.pageMesh,
      this.recipePedestalProp?.ringMesh,
      this.chefAvatar?.group,
    ];
    const mutableMaterials: (THREE.Material | null | undefined)[] = [
      ...this.skyMats,
      ...this.exteriorTintMats,
      ...this.dayNightMatSwaps.map((x) => x.mat),
      this.mirrorTintMat,
      this.windowGlassMat,
      this.brickOvenProp?.emberLightMat,
    ];
    optimizeStaticHierarchy(this.group, { excludeRoots, mutableMaterials });

    // Lossless rigid-bone batching on complex dynamic hero props (collapses ~110 cake swirls + ~85 cookie/chip meshes + UFO into ~3–5 draw calls each!)
    if (this.cakeMesh) optimizeRigidBone(this.cakeMesh);
    if (this.cookieTrayOnCounter) optimizeRigidBone(this.cookieTrayOnCounter);
    if (this.cookieTrayInOven) {
      const wasVis = this.cookieTrayInOven.visible;
      this.cookieTrayInOven.visible = true;
      optimizeRigidBone(this.cookieTrayInOven);
      this.cookieTrayInOven.visible = wasVis;
    }
    if (this.streetSaucerRef) {
      const wasVis = this.streetSaucerRef.visible;
      this.streetSaucerRef.visible = true;
      optimizeRigidBone(this.streetSaucerRef);
      this.streetSaucerRef.visible = wasVis;
    }
    if (this.saucerGroup) {
      const wasVis = this.saucerGroup.visible;
      this.saucerGroup.visible = true;
      optimizeRigidBone(this.saucerGroup);
      this.saucerGroup.visible = wasVis;
    }
    for (const fp of this.floatingProps) {
      if (fp !== this.cakeMesh && fp !== this.cookieTrayOnCounter && fp !== this.standMixerProp?.group) {
        const bruleeSet = new Set<THREE.Object3D>(this.bruleeMeshes);
        optimizeRigidBone(fp, this.bruleeMeshes, bruleeSet);
      }
    }
    for (const c of this.customers) {
      const wasVis = c.group.visible;
      c.group.visible = true;
      const excl = new Set<THREE.Object3D>([
        c.head,
        c.leftArm,
        c.rightArm,
        c.leftElbow,
        c.rightElbow,
        c.leftLeg,
        c.rightLeg,
        c.heldBox,
      ]);
      optimizeRigidBone(c.group, excl);
      optimizeRigidBone(c.head);
      optimizeRigidBone(c.leftArm, [c.leftElbow, c.heldBox]);
      optimizeRigidBone(c.rightArm, [c.rightElbow, c.heldBox]);
      optimizeRigidBone(c.leftElbow, [c.heldBox]);
      optimizeRigidBone(c.rightElbow, [c.heldBox]);
      optimizeRigidBone(c.leftLeg);
      optimizeRigidBone(c.rightLeg);
      c.group.visible = wasVis;
    }

    assignRenderLayers(this.group);
  }

  /** Returns textures and initially-hidden dynamic objects to pre-upload/compile at world load for zero interaction hitches. */
  public getPrecompileAssets(): { textures: THREE.Texture[]; hiddenObjects: THREE.Object3D[] } {
    const textures: THREE.Texture[] = [getMorningSkyTex(), getDaytimeSkyTex(), getRainySkyTex()];
    for (const sw of this.dayNightMatSwaps) {
      textures.push(sw.dayTex, sw.nightTex);
    }
    const hiddenObjects: THREE.Object3D[] = [
      ...this.tractorBeams,
      ...this.alienSilhouettes,
      ...this.extRainMeshes,
      ...this.daySunbeamMeshes,
      ...this.streetLampGlowObjs,
      ...this.customers.map((c) => c.group),
      ...(this.frontCafeRig?.tableMessMeshes ?? []),
    ];
    if (this.cookieTrayInOven) hiddenObjects.push(this.cookieTrayInOven);
    if (this.saucerGroup) hiddenObjects.push(this.saucerGroup);
    if (this.streetSaucerRef) hiddenObjects.push(this.streetSaucerRef);
    if (this.ufoPuddleRef) hiddenObjects.push(this.ufoPuddleRef);
    return { textures, hiddenObjects };
  }

  public setTimeOfDay(phase: BakeryTimeOfDay, instant = false): void {
    this.timeOfDay = phase;
    const skyTex =
      phase === 'morning'
        ? getMorningSkyTex()
        : phase === 'daytime'
          ? getDaytimeSkyTex()
          : getRainySkyTex();
    // Swapping one non-null CanvasTexture for another never needs mat.needsUpdate = true (avoids sync shader recompilation!)
    for (const mat of this.skyMats) {
      mat.map = skyTex;
    }

    const isNight = phase === 'night';
    const isMorning = phase === 'morning';

    // TRUE 3-PHASE EXTERIOR FACADE & STREET TEXTURE SWAP (Bright Sunlit Brownstones in Morning/Daytime vs Rainy Glowing-Window Night!)
    for (const sw of this.dayNightMatSwaps) {
      sw.mat.map = isNight ? sw.nightTex : sw.dayTex;
    }

    for (const rm of this.extRainMeshes) {
      rm.visible = isNight;
    }
    for (const sb of this.daySunbeamMeshes) {
      sb.visible = !isNight;
    }
    for (const obj of this.streetLampGlowObjs) {
      obj.visible = isNight;
    }
    if (this.mirrorTintMat) {
      this.mirrorTintMat.opacity = isNight ? 0.84 : 0.89;
    }
    for (const ph of this.pendantHalos) {
      (ph.material as THREE.SpriteMaterial).opacity = isNight ? 0.48 : isMorning ? 0.24 : 0.14;
    }
    if (this.windowGlassMat) {
      this.windowGlassMat.opacity = isNight ? 0.46 : isMorning ? 0.06 : 0.04;
      this.windowGlassMat.color.setHex(isNight ? 0xc0daf5 : isMorning ? 0xffe9c8 : 0xeef7ff);
    }
    for (const em of this.exteriorTintMats) {
      em.color.setHex(isNight ? 0xc4d4ec : isMorning ? 0xffe4be : 0xffffff);
    }

    if (this.hemiLightRef) {
      if (isMorning) {
        this.hemiLightRef.color.setHex(0xffe4c2);
        this.hemiLightRef.groundColor.setHex(0x523928);
        this.hemiLightRef.intensity = 0.88;
      } else if (!isNight) {
        this.hemiLightRef.color.setHex(0xd4eeff);
        this.hemiLightRef.groundColor.setHex(0x5c4838);
        this.hemiLightRef.intensity = 1.15;
      } else {
        // Dramatic concept-art moody dark corners & deep vaulted ceiling chiaroscuro at 9:45 PM Night!
        this.hemiLightRef.color.setHex(0x1c2842);
        this.hemiLightRef.groundColor.setHex(0x07080f);
        this.hemiLightRef.intensity = 0.04;
      }
    }

    if (this.sunLightRef) {
      if (isMorning) {
        this.sunLightRef.color.setHex(0xffcb78);
        this.sunLightRef.intensity = 1.68;
      } else if (!isNight) {
        this.sunLightRef.color.setHex(0xfff8eb);
        this.sunLightRef.intensity = 2.15;
      } else {
        this.sunLightRef.color.setHex(0xffa858);
        this.sunLightRef.intensity = 0.0;
      }
    }

    if (this.twilightDirRef) {
      if (isMorning) {
        this.twilightDirRef.color.setHex(0xffb464);
        this.twilightDirRef.intensity = 2.55;
      } else if (!isNight) {
        this.twilightDirRef.color.setHex(0xfff5e4);
        this.twilightDirRef.intensity = 2.35;
      } else {
        this.twilightDirRef.color.setHex(0x4288e0);
        this.twilightDirRef.intensity = 0.48;
      }
    }

    if (this.twilightFillRef) {
      if (isMorning) {
        this.twilightFillRef.color.setHex(0xffcf94);
        this.twilightFillRef.intensity = 6.8;
      } else if (!isNight) {
        this.twilightFillRef.color.setHex(0xdceeff);
        this.twilightFillRef.intensity = 8.8;
      } else {
        this.twilightFillRef.color.setHex(0x4898f0);
        this.twilightFillRef.intensity = 6.2;
      }
    }

    const warmLevel = isNight ? 1.95 : isMorning ? 2.6 : 1.45;
    for (const wl of this.warmLights) {
      wl.color.setHex(0xe8be7c);
      wl.intensity = warmLevel;
      wl.distance = isNight ? 8.0 : 13.5;
      wl.decay = isNight ? 2.05 : 1.65;
    }

    // UFO visibility & dramatic Violet-Magenta Interior Rim Spill (matches concept art!)
    if (!isNight) {
      this.ufoShouldShow = false;
      this.ufoRevealProgress = 0;
      if (this.streetSaucerRef) {
        this.streetSaucerRef.visible = false;
        this.streetSaucerRef.position.y = 13.5;
      }
      if (this.ufoPuddleRef) this.ufoPuddleRef.visible = false;
      if (this.saucerRimFillRef) this.saucerRimFillRef.intensity = 0;
    } else if (instant) {
      this.ufoShouldShow = true;
      this.ufoRevealProgress = 1;
      if (this.streetSaucerRef) {
        this.streetSaucerRef.visible = true;
        this.streetSaucerRef.position.y = 5.42;
      }
      if (this.ufoPuddleRef) this.ufoPuddleRef.visible = true;
      if (this.saucerRimFillRef) this.saucerRimFillRef.intensity = 16.5;
    }
  }

  /** Helper for visual QA renders: places Mrs. Higgins standing right at the front service counter with her wave & speech bubble active. */
  public debugShowcaseCustomer(): void {
    this.setTimeOfDay('daytime', true);
    this.shopIsOpen = true;
    if (this.frontCafeRig) {
      this.frontCafeRig.openClosedSignPivot.rotation.y = 0;
      for (const m of this.frontCafeRig.tableMessMeshes) m.visible = false;
    }
    const c0 = this.customers[0];
    if (c0) {
      c0.group.position.set(-1.05, 0, 5.88);
      c0.targetPos.set(-1.05, 0, 5.88);
      c0.group.rotation.y = Math.PI;
      c0.group.visible = true;
      c0.state = 'waiting_order';
      c0.heldBox.visible = false;
      c0.bubbleText = c0.orderLine;
      c0.bubbleActive = true;
    }
    const c1 = this.customers[1];
    if (c1) {
      // Offset cleanly right of the queue lane so Officer Barnaby never blocks Mrs. Higgins in overview shot 03!
      c1.group.position.set(1.75, 0, 7.65);
      c1.targetPos.set(1.75, 0, 7.65);
      c1.group.rotation.y = Math.PI * 0.82;
      c1.group.visible = true;
      c1.state = 'waiting_food';
      c1.heldBox.visible = false;
      c1.bubbleActive = false;
    }
  }

  /** Helper for visual QA renders: shows the Rainy 9:45 PM Night Cleanup state (empty café, CLOSED sign, cluttered bistro tables, pouring rain & hovering UFO!). */
  public debugShowcaseNightCleanup(): void {
    this.setTimeOfDay('night', true);
    this.shopIsOpen = false;
    for (const c of this.customers) {
      c.state = 'hidden';
      c.group.visible = false;
      c.bubbleActive = false;
    }
    this.bubbles = [];
    if (this.frontCafeRig) {
      this.frontCafeRig.openClosedSignPivot.rotation.y = Math.PI;
      for (const m of this.frontCafeRig.tableMessMeshes) m.visible = true;
    }
  }

  private handleCookieMix(): void {
    this.stage = 'cookies_oven';
    this.ovenDoorTargetAngle = 1.62;
    this.setInteractable('bake_cookies_prep', false);
    this.setInteractable('bake_cookies_oven', true);
    this.cookieTrayOnCounter.visible = false;
    this.callbacks.onBakingSuccess();
    this.callbacks.onToast('DOUGH SCOOPED! TO THE BRICK OVEN!');
    this.callbacks.onObjective(
      'Batch 1/3: Slide cookies into the Brick Oven [E]',
      new THREE.Vector3(0, 1.5, -5.2),
      'BRICK OVEN'
    );
  }

  private handleCookieOven(): void {
    this.stage = 'cake_frost';
    this.ovenDoorTargetAngle = 0.18;
    this.setInteractable('bake_cookies_oven', false);
    this.setInteractable('bake_cake_start', true);
    this.cookieTrayInOven.visible = true;
    this.callbacks.onBakingSuccess();
    this.callbacks.onToast('DING! GALAXY COOKIES PERFECTED!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Smells like pure heaven! Next up: grab the Piping Bag and frost the Triple-Tier Velvet Cake.',
      5
    );
    this.callbacks.onObjective(
      'Batch 2/3: Grab Piping Bag at the Velvet Cake [E]',
      new THREE.Vector3(0, 1.6, -0.5),
      'VELVET CAKE'
    );
  }

  private handleCakeStart(): void {
    this.setInteractable('bake_cake_start', false);
    this.callbacks.onUnlockTool('frosting');
    this.callbacks.onToast('PIPING BAG EQUIPPED! SHOOT FROSTING ONTO THE CAKE!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Aim at the Velvet Cake and fire 4 frosting swirls onto it! (Left-Click / FIRE)',
      5.5
    );
    this.callbacks.onObjective(
      'Batch 2/3: Pipe 4 Frosting Swirls onto the Velvet Cake (0/4)',
      new THREE.Vector3(0, 1.65, -0.5),
      'FROST CAKE'
    );
  }

  public onCakeHit(hitPoint: THREE.Vector3): void {
    if (this.stage !== 'cake_frost') return;
    if (!this.sharedDollopGeo) {
      this.sharedDollopGeo = new THREE.ConeGeometry(0.085, 0.14, 10);
      this.sharedDollopGeo.userData.sharedCached = true;
    }
    if (!this.sharedDollopMats) {
      const mPink = createStylizedMaterial({
        color: 0xff5da2,
        emissive: 0x3b0b22,
        emissiveIntensity: 0.25,
        rimColor: 0xffffff,
      });
      mPink.userData.sharedCached = true;
      const mCyan = createStylizedMaterial({
        color: 0x57f2e5,
        emissive: 0x3b0b22,
        emissiveIntensity: 0.25,
        rimColor: 0xffffff,
      });
      mCyan.userData.sharedCached = true;
      this.sharedDollopMats = [mPink, mCyan];
    }
    const dollop = new THREE.Mesh(
      this.sharedDollopGeo,
      this.sharedDollopMats[this.cakeDollops % 2]
    );
    addInkOutline(dollop, 1.05);
    assignRenderLayers(dollop);
    const localPos = this.cakeMesh.worldToLocal(hitPoint.clone());
    dollop.position.copy(localPos);
    this.cakeMesh.add(dollop);

    this.cakeDollops++;
    this.callbacks.onBakingSuccess();
    this.callbacks.onObjective(
      `Batch 2/3: Pipe Frosting Swirls onto the Velvet Cake (${Math.min(4, this.cakeDollops)}/4)`,
      new THREE.Vector3(0, 1.65, -0.5),
      'FROST CAKE'
    );

    if (this.cakeDollops >= 4) {
      this.stage = 'brulee_torch';
      this.setInteractable('bake_brulee_start', true);
      this.callbacks.onToast('VELVET CAKE DECORATED! GORGEOUS!');
      this.callbacks.onSubtitle(
        'CHEF',
        'Flawless swirls! One last batch — grab the Crème Brûlée Torch on the right side of the island.',
        5
      );
      this.callbacks.onObjective(
        'Batch 3/3: Grab Crème Brûlée Torch [E]',
        new THREE.Vector3(2.1, 1.5, -0.5),
        'CRÈME BRÛLÉE'
      );
    }
  }

  private handleBruleeStart(): void {
    this.setInteractable('bake_brulee_start', false);
    this.callbacks.onUnlockTool('torch');
    this.callbacks.onToast('CRÈME BRÛLÉE TORCH EQUIPPED! TORCH THE 3 RAMEKINS!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Fire the torch at the 3 Crème Brûlée ramekins until they caramelize golden-amber!',
      5.5
    );
    this.callbacks.onObjective(
      'Batch 3/3: Caramelize the 3 Crème Brûlée Ramekins (0/3)',
      new THREE.Vector3(2.1, 1.4, -0.5),
      'TORCH BRÛLÉE'
    );
  }

  public onBruleeHit(idx: number): void {
    if (this.stage !== 'brulee_torch' || this.bruleeTorched[idx]) return;
    this.bruleeTorched[idx] = true;
    const custard = this.bruleeMeshes[idx];
    if (custard) {
      const mat = custard.material as THREE.MeshStandardMaterial;
      mat.color.setHex(0xb85814);
      mat.emissive.setHex(0xff7b1c);
      mat.emissiveIntensity = 0.5;
    }
    const doneCount = this.bruleeTorched.filter(Boolean).length;
    this.callbacks.onBakingSuccess();
    this.callbacks.onObjective(
      `Batch 3/3: Caramelize Crème Brûlée Ramekins (${doneCount}/3)`,
      new THREE.Vector3(2.1, 1.4, -0.5),
      'TORCH BRÛLÉE'
    );

    if (doneCount >= 3) {
      this.stage = 'open_shop';
      this.setInteractable('open_shop_bell', true);
      this.callbacks.onToast('MORNING PREP COMPLETE! OPEN THE STOREFRONT!');
      this.callbacks.onSubtitle(
        'CHEF',
        'Every single batch is perfection! Head through the archway to the Front Counter and ring the brass bell to open for customers!',
        5.5
      );
      this.callbacks.onObjective(
        'Part 2 • Open Shop: Ring the Brass Bell at the Front Counter [E]',
        new THREE.Vector3(-1.05, 1.5, 4.4),
        'ORDER BELL'
      );
    }
  }

  // =========================================================================
  // PART 2: DAYTIME FRONT STOREFRONT & CUSTOMER ORDERS
  // =========================================================================
  private handleOpenShop(): void {
    this.stage = 'serve_customers';
    this.shopIsOpen = true;
    this.bellBounce = 1.0;
    this.activeCustomerIdx = 0;
    this.customerOrderStep = 'take';
    this.setInteractable('open_shop_bell', false);
    this.setTimeOfDay('daytime', true);
    this.callbacks.onBakingSuccess();
    this.callbacks.onZoneChange?.("PART 2 • 12:30 PM DAYTIME RUSH");
    this.callbacks.onToast('DING-A-LING! YUM YUM’S IS OPEN FOR BUSINESS!');
    this.callbacks.onComicPopup?.('OPEN!', new THREE.Vector3(-1.05, 1.9, 4.4), '#ffcf54');
    this.callbacks.onSubtitle(
      'CHEF',
      'Sunlight’s pouring in and the neighborhood regulars are already lining up! Let’s take their orders at the front counter.',
      5.2
    );
    this.spawnNextCustomer();
  }

  private spawnNextCustomer(): void {
    const c = this.customers[this.activeCustomerIdx];
    if (!c) {
      this.startNightCleanup();
      return;
    }
    this.customerOrderStep = 'take';
    c.group.position.set(1.8, 0, 12.1);
    c.group.rotation.y = Math.PI;
    c.targetPos.set(-1.05, 0, 5.88);
    c.heldBox.visible = false;
    c.state = 'walking_in';
    c.bubbleText = `${c.name}: Walking up...`;
    c.bubbleActive = true;

    // Enable taking the order immediately once they walk in (even while approaching so fast players never get stuck!)
    const takeInt = this.interactables.find((i) => i.id === 'serve_take_order');
    if (takeInt) {
      takeInt.label = `Take ${c.name}'s Order`;
      takeInt.active = true;
    }
    this.setInteractable('serve_pack_pastry', false);
    this.setInteractable('serve_hand_order', false);

    this.callbacks.onObjective(
      `Customer ${this.activeCustomerIdx + 1}/${this.customers.length}: Take ${c.name}'s order at the Front Counter [E]`,
      new THREE.Vector3(-1.05, 1.55, 4.4),
      'TAKE ORDER'
    );
  }

  private handleTakeOrder(): void {
    const c = this.customers[this.activeCustomerIdx];
    if (!c) return;
    // Snap smoothly if player took order right as customer approached counter
    if (c.state === 'walking_in') {
      c.group.position.copy(c.targetPos);
      c.group.rotation.y = Math.PI;
    }
    c.state = 'waiting_food';
    c.bubbleText = c.orderLine;
    c.bubbleActive = true;
    this.customerOrderStep = 'pack';
    this.bellBounce = 0.65;

    this.setInteractable('serve_take_order', false);
    const packInt = this.interactables.find((i) => i.id === 'serve_pack_pastry');
    if (packInt) {
      packInt.label = `Box ${c.orderItem} from Pastry Showcase`;
      packInt.active = true;
    }

    this.callbacks.onBakingSuccess();
    this.callbacks.onSubtitle(c.name.toUpperCase(), c.orderLine, 5.0);
    this.callbacks.onObjective(
      `Customer ${this.activeCustomerIdx + 1}/${this.customers.length}: Pack ${c.orderBoxLabel} from Display Case [E]`,
      new THREE.Vector3(-3.8, 1.45, 3.65),
      'DISPLAY CASE'
    );
  }

  private handlePackPastry(): void {
    const c = this.customers[this.activeCustomerIdx];
    if (!c) return;
    this.customerOrderStep = 'serve';
    this.setInteractable('serve_pack_pastry', false);
    const handInt = this.interactables.find((i) => i.id === 'serve_hand_order');
    if (handInt) {
      handInt.label = `Serve ${c.orderBoxLabel} to ${c.name}`;
      handInt.active = true;
    }
    this.callbacks.onBakingSuccess();
    this.callbacks.onToast(`PACKED ${c.orderBoxLabel}!`);
    this.callbacks.onObjective(
      `Customer ${this.activeCustomerIdx + 1}/${this.customers.length}: Hand ${c.orderBoxLabel} to ${c.name} [E]`,
      new THREE.Vector3(-1.05, 1.55, 4.4),
      'SERVE ORDER'
    );
  }

  private handleHandOrder(): void {
    const c = this.customers[this.activeCustomerIdx];
    if (!c) return;
    this.setInteractable('serve_hand_order', false);
    this.bellBounce = 0.9;
    this.totalTipsEarned += c.tipAmount;

    c.heldBox.visible = true;
    c.state = 'walking_out';
    c.targetPos.set(1.8, 0, 12.6);
    c.bubbleText = c.servedLine;
    c.bubbleActive = true;

    this.callbacks.onBakingSuccess();
    this.callbacks.onComicPopup?.(`+$${c.tipAmount} TIP!`, new THREE.Vector3(-1.05, 1.95, 5.2), '#7dff5b');
    this.callbacks.onToast(`${c.name.toUpperCase()} SERVED! +$${c.tipAmount} (TOTAL: $${this.totalTipsEarned})`);
    this.callbacks.onSubtitle(c.name.toUpperCase(), c.servedLine, 4.8);

    this.activeCustomerIdx++;
    if (this.activeCustomerIdx < this.customers.length) {
      this.spawnNextCustomer();
    } else {
      this.startNightCleanup();
    }
  }

  // =========================================================================
  // PART 3: NIGHTTIME CLEANUP -> UFO REVEAL -> ALIEN INVASION!
  // =========================================================================
  private startNightCleanup(): void {
    this.stage = 'cleanup_lock';
    this.setTimeOfDay('night', false);
    // Keep UFO hidden initially — it dramatically descends when wiping the café tables!
    this.ufoShouldShow = false;
    this.ufoRevealProgress = 0;
    if (this.streetSaucerRef) {
      this.streetSaucerRef.visible = false;
      this.streetSaucerRef.position.y = 13.5;
    }
    if (this.ufoPuddleRef) this.ufoPuddleRef.visible = false;
    if (this.saucerRimFillRef) this.saucerRimFillRef.intensity = 0;

    // Show after-hours coffee cups & crumbs on the front café bistro tables!
    if (this.frontCafeRig) {
      for (const m of this.frontCafeRig.tableMessMeshes) m.visible = true;
    }

    this.setInteractable('cleanup_lock_door', true);
    this.callbacks.onZoneChange?.("PART 3 • 9:45 PM NIGHT CLEANUP");
    this.callbacks.onToast('SOLD OUT! TIME FOR CLOSING CLEANUP!');
    this.callbacks.onSubtitle(
      'CHEF',
      `What a rush — $${this.totalTipsEarned} in the register and rain rolling in! Let’s flip the front door sign to CLOSED and lock up.`,
      6.0
    );
    this.callbacks.onObjective(
      'Night Cleanup 1/3: Flip sign to CLOSED & lock Front Doors [E]',
      new THREE.Vector3(1.8, 1.55, 12.6),
      'LOCK FRONT DOOR'
    );
  }

  private handleCleanupLockDoor(): void {
    this.stage = 'cleanup_tables';
    this.shopIsOpen = false;
    this.setInteractable('cleanup_lock_door', false);
    this.setInteractable('cleanup_wipe_tables', true);
    this.callbacks.onBakingSuccess();
    this.callbacks.onComicPopup?.('CLOSED!', new THREE.Vector3(1.8, 1.85, 12.7), '#ff6b8b');
    this.callbacks.onToast('FRONT DOORS LOCKED! SIGN FLIPPED TO CLOSED.');
    this.callbacks.onSubtitle(
      'CHEF',
      'Deadbolt’s set. Now let’s clear the mugs and wipe down the café bistro tables... huh, is that thunder outside?',
      5.5
    );
    this.callbacks.onObjective(
      'Night Cleanup 2/3: Wipe down the Café Bistro Tables [E]',
      new THREE.Vector3(3.65, 1.35, 7.6),
      'WIPE TABLES'
    );
  }

  private handleCleanupWipeTables(): void {
    this.stage = 'cleanup_kitchen';
    this.setInteractable('cleanup_wipe_tables', false);
    this.setInteractable('cleanup_clean_kitchen', true);
    if (this.frontCafeRig) {
      for (const m of this.frontCafeRig.tableMessMeshes) m.visible = false;
    }
    // DRAMATIC UFO REVEAL OUTSIDE THE RAINY STOREFRONT WINDOWS!
    this.ufoShouldShow = true;
    this.callbacks.onBakingSuccess();
    this.callbacks.onComicPopup?.('SPARKLING!', new THREE.Vector3(3.65, 1.4, 7.6), '#57f2e5');
    this.callbacks.onToast('TABLES WIPED... WAIT — WHAT IS THAT VIOLET LIGHT OUTSIDE?!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Wait a second... did the street just turn glowing purple?! Let me grab Grandmother’s Recipe Book back in the kitchen!',
      6.0
    );
    this.callbacks.onObjective(
      'Night Cleanup 3/3: Return to Kitchen & Secure Recipe Book [E]',
      new THREE.Vector3(0.0, 1.45, -0.5),
      'CLEAN KITCHEN'
    );
  }

  private handleCleanupCleanKitchen(): void {
    this.setInteractable('cleanup_clean_kitchen', false);
    this.callbacks.onBakingSuccess();
    this.triggerAbduction();
  }

  private triggerAbduction(): void {
    if (this.abductionTriggered) return;
    this.abductionTriggered = true;
    this.stage = 'abduction';
    this.abductionTimer = 0;

    for (const b of this.tractorBeams) b.visible = true;
    this.saucerGroup.visible = true;
    for (const a of this.alienSilhouettes) a.visible = true;

    this.callbacks.onAbductionStart();
    this.callbacks.onToast('WAIT... WHAT IS THAT NOISE?!');
    this.callbacks.onObjective('DEFEND YUM YUM’S BAKERY?!');
    this.callbacks.onSubtitle(
      'ALIEN TRANSMISSION',
      '<< SCANNERS LOCKED! THIS EARTHLING IS THE GREATEST BAKER IN THE GALAXY! SEIZE THE RECIPE BOOK AND STAND MIXER! >>',
      5.5
    );
  }

  private setInteractable(id: string, active: boolean): void {
    const found = this.interactables.find((i) => i.id === id);
    if (found) found.active = active;
  }

  public update(dt: number, playerPos?: THREE.Vector3, playerYaw?: number): { liftFactor: number; flashWhite: number } {
    this.animTime += dt;

    // Animate volumetric skylight FBM fog wisps & gentle scrolling rain on storefront glass
    for (const mat of this.animatedShaderMats) {
      mat.uniforms.uTime.value += dt;
    }
    if (cachedRainGlassTex) {
      cachedRainGlassTex.offset.y = (cachedRainGlassTex.offset.y + dt * 0.14) % 1;
    }
    if (cachedExteriorRainTex) {
      cachedExteriorRainTex.offset.y = (cachedExteriorRainTex.offset.y + dt * 1.15) % 1;
      cachedExteriorRainTex.offset.x = (cachedExteriorRainTex.offset.x - dt * 0.12 + 1) % 1;
    }

    // Flicker cozy brick oven fire, animate volumetric GLSL FBM fire + ember sparks & swing cast-iron hearth door smoothly
    const firePulse = Math.sin(this.animTime * 9.5) * 0.5 + Math.sin(this.animTime * 17.3) * 0.4;
    if (this.ovenLight) {
      this.ovenLight.intensity = (this.timeOfDay === 'night' ? 7.2 : 5.8) + firePulse;
    }
    if (this.brickOvenProp) {
      this.brickOvenProp.doorPivot.rotation.y = THREE.MathUtils.lerp(
        this.brickOvenProp.doorPivot.rotation.y,
        this.ovenDoorTargetAngle,
        Math.min(1, dt * 6.5)
      );
      this.brickOvenProp.updateFire(dt, this.animTime);
    }

    // Animate Front Café hero details (espresso/pot/cookie rising steam, service bell spring, flipping OPEN/CLOSED sign!)
    if (this.frontCafeRig) {
      this.bellBounce = Math.max(0, this.bellBounce - dt * 3.8);
      this.frontCafeRig.updateDetails(dt, this.animTime, this.bellBounce, this.shopIsOpen);
    }

    // Animate 3D Customers & sync floating 3D comic speech bubbles!
    const nextBubbles: WorldBubbleAnchor[] = [];
    for (const c of this.customers) {
      const arrived = updateCustomerRig(c, dt, this.animTime);
      if (arrived) {
        if (c.state === 'walking_in') {
          c.state = 'waiting_order';
          c.bubbleText = c.orderLine;
          c.bubbleActive = true;
        } else if (c.state === 'walking_out') {
          c.state = 'hidden';
          c.bubbleActive = false;
        }
      }
      if (c.state !== 'hidden' && c.bubbleActive && c.bubbleText) {
        nextBubbles.push({
          id: `cust_${c.id}`,
          position: new THREE.Vector3(c.group.position.x, 2.08, c.group.position.z),
          text: c.bubbleText,
          active: true,
        });
      }
    }
    this.bubbles = nextBubbles;

    // Dramatic Nighttime UFO descent outside the rainy storefront windows!
    if (this.ufoShouldShow && this.ufoRevealProgress < 1) {
      this.ufoRevealProgress = Math.min(1, this.ufoRevealProgress + dt * 0.65);
      const ease = 1 - Math.pow(1 - this.ufoRevealProgress, 3);
      if (this.streetSaucerRef) {
        this.streetSaucerRef.visible = true;
        this.streetSaucerRef.position.y = THREE.MathUtils.lerp(13.5, 5.42, ease);
      }
      if (this.ufoPuddleRef) {
        this.ufoPuddleRef.visible = this.ufoRevealProgress > 0.35;
      }
      if (this.saucerRimFillRef) {
        this.saucerRimFillRef.intensity = 16.5 * ease;
      }
    }
    if (this.streetSaucerRef && this.streetSaucerRef.visible) {
      this.streetSaucerRef.rotation.y += dt * 0.42;
      if (this.ufoRevealProgress >= 1) {
        this.streetSaucerRef.position.y = 5.42 + Math.sin(this.animTime * 1.6) * 0.12;
      }
    }

    // Spin Stand Mixer planetary whisk gently (and tilt head slightly during abduction)
    if (this.standMixerProp) {
      this.standMixerProp.whiskPivot.rotation.y += dt * (this.stage === 'abduction' ? 14.0 : 4.2);
      if (this.stage === 'abduction') {
        this.standMixerProp.headPivot.rotation.z = THREE.MathUtils.lerp(
          this.standMixerProp.headPivot.rotation.z,
          0.32,
          Math.min(1, dt * 4)
        );
      }
    }

    // Hover & spin Recipe Pedestal glowing page + containment ring
    if (this.recipePedestalProp) {
      this.recipePedestalProp.pageMesh.rotation.y += dt * 0.85;
      this.recipePedestalProp.pageMesh.position.y = 1.05 + Math.sin(this.animTime * 2.4) * 0.05;
      this.recipePedestalProp.ringMesh.rotation.z += dt * 1.4;
    }

    // Gently spin velvet cake turntable
    if (this.cakeMesh && this.stage !== 'abduction') {
      this.cakeMesh.rotation.y += dt * 0.55;
    }

    // Animate Dev Armory floating weapon plinths & target dummy spring wobble!
    for (const sp of this.devPedestalSpinners) {
      sp.obj.rotation.y += dt * 1.45;
      sp.obj.position.y = sp.baseY + Math.sin(this.animTime * 2.6 + sp.phase) * 0.045;
    }
    for (const tr of this.devTargetRigs) {
      if (tr.hitWobble > 0.001) {
        tr.hitWobble = Math.max(0, tr.hitWobble - dt * 2.4);
        tr.group.rotation.x = -Math.sin(tr.hitWobble * Math.PI * 3.5) * 0.34 * tr.hitWobble;
      } else {
        tr.group.rotation.x = 0;
      }
    }

    // Position & animate Third-Person Human Chef Avatar (kept hidden in main FPS pass; revealed ONLY during floor mirror Reflector render!)
    if (this.chefAvatar) {
      this.chefAvatar.group.visible = false;
      if (playerPos) {
        const yaw = playerYaw ?? 0;
        this.chefAvatar.group.position.set(
          playerPos.x + Math.sin(yaw) * 0.26,
          playerPos.y,
          playerPos.z + Math.cos(yaw) * 0.26
        );
        this.chefAvatar.group.rotation.y = yaw + Math.PI;

        let horizSpeed = 0;
        if (this.hasPrevPlayerPos && dt > 0.0001) {
          horizSpeed = Math.hypot(playerPos.x - this.prevPlayerPos.x, playerPos.z - this.prevPlayerPos.z) / dt;
        }
        this.prevPlayerPos.copy(playerPos);
        this.hasPrevPlayerPos = true;

        const [legL, armL, legR, armR] = this.chefAvatar.limbs;
        if (horizSpeed > 0.45 && this.stage !== 'abduction') {
          this.chefStridePhase += dt * Math.min(14, horizSpeed * 1.9);
          const swing = Math.sin(this.chefStridePhase) * Math.min(0.55, horizSpeed * 0.075);
          if (legL) legL.rotation.x = swing;
          if (legR) legR.rotation.x = -swing;
          if (armL) armL.rotation.x = -swing * 0.65;
          if (armR) armR.rotation.x = swing * 0.65;
        } else {
          for (const limb of [legL, armL, legR, armR]) {
            if (limb) limb.rotation.x = THREE.MathUtils.lerp(limb.rotation.x, 0, Math.min(1, dt * 10));
          }
        }
      } else {
        this.chefAvatar.group.visible = false;
      }
    }

    if (this.stage === 'abduction') {
      this.abductionTimer += dt;
      // Flicker bakery lights to spooky violet-green!
      const flicker = Math.sin(this.abductionTimer * 32) > 0 ? 1 : 0.15;
      for (const l of this.warmLights) {
        l.color.setHex(this.abductionTimer > 1.2 ? 0x7b4dff : 0xff4040);
        l.intensity = 3.2 * flicker;
      }

      // Spin saucer & beams
      this.saucerGroup.rotation.y += dt * 1.8;
      this.saucerGroup.position.y = Math.max(5.6, 9.5 - this.abductionTimer * 1.1);
      for (const b of this.tractorBeams) {
        b.rotation.y -= dt * 2.5;
      }

      // Float all your bakery gear & recipe book toward the skylight!
      for (const prop of this.floatingProps) {
        prop.position.y += dt * 0.95;
        prop.rotation.x += dt * 0.7;
        prop.rotation.z += dt * 0.5;
      }

      if (this.abductionTimer > 2.6 && this.abductionTimer < 3.0) {
        this.callbacks.onSubtitle(
          'CHEF',
          'HEY!! PUT DOWN MY GRANDMOTHER’S RECIPE BOOK!! AND THAT MIXER WAS $600!!',
          3.2
        );
      }

      if (this.abductionTimer >= 5.2) {
        this.stage = 'done';
        this.callbacks.onAbductionComplete();
        return { liftFactor: 0, flashWhite: 0 };
      }

      return {
        liftFactor: Math.max(0, (this.abductionTimer - 1.6) / 3.6),
        flashWhite: Math.max(0, (this.abductionTimer - 4.1) / 1.1),
      };
    }

    return { liftFactor: 0, flashWhite: 0 };
  }
}
